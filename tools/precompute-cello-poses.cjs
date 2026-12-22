'use strict';
// Rebuilds dist/instruments/cello-poses.js: the natural left-hand solver's pose
// at 30 Hz for every cello piece (about 15 ms per frame, one process per piece).
// Run after changing the cello pieces, BowHand.dimensions or the solver:
//   node tools/precompute-cello-poses.cjs && node tools/pack-cello-poses.cjs
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path'), { fork } = require('node:child_process');
const dir = path.join(__dirname, '..', 'dist/instruments'), STEP = 1 / 30; global.window = globalThis;
for (const n of ['kin', 'bow-hand', 'hand-surface', 'figure','hand-mesh', 'cello-fingering', 'cello-model', 'cello-motion', 'cello-songs']) vm.runInThisContext(fs.readFileSync(path.join(dir, n + '.js'), 'utf8'), { filename: n });
if (process.argv[2]) {
  const song = CELLO_SONGS.find(s => s.id === process.argv[2]), frames = Math.ceil(song.duration / STEP) + 1, numbers = [], strings = []; let schema;
  for (let i = 0; i < frames; i++) { const p = CelloMotion.packPose(CelloMotion.pose(song, Math.min(song.duration, i * STEP))); schema ||= p.schema; numbers.push(Float32Array.from(p.frame.n)); strings.push(p.frame.s); }
  const width = numbers[0].length, data = new Float32Array(width * frames); numbers.forEach((n, i) => { if (n.length !== width || n.some(v => !Number.isFinite(v))) throw Error(song.id + ': bad pose at frame ' + i); data.set(n, i * width); });
  process.send({ id: song.id, entry: { duration: song.duration, step: STEP, frames, width, schema, strings, data: Buffer.from(data.buffer).toString('base64') } });
} else {
  const box = { window: {} }; vm.runInNewContext(fs.readFileSync(path.join(dir, 'cello-poses.js'), 'utf8'), box);
  const old = box.window.CELLO_POSE_CACHE, solver = Object.keys(old.solvers)[0];
  Promise.all(CELLO_SONGS.map(s => new Promise((done, fail) => { const c = fork(__filename, [s.id]); let r; c.on('message', m => { r = m; }); c.on('exit', code => (code || !r ? fail(Error(s.id + ' failed')) : done(r))); }))).then(list => {
    const cache = { ...old, source: { ...old.source, thumbDistalLength: BowHand.dimensions.thumb[2] }, solvers: { [solver]: Object.fromEntries(list.map(r => [r.id, r.entry])) } };
    fs.writeFileSync(path.join(dir, 'cello-poses.js'), 'window.CELLO_POSE_CACHE=' + JSON.stringify(cache) + ';\n'); console.log(list.map(r => r.id + ':' + r.entry.frames).join(' '));
  });
}
