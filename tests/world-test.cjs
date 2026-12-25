'use strict';
/* The world collection: every piece can be played by its player (finite poses, arms and
 * fingers that arrive, no leaps of the hands) and every note has a recording to sound it. */
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const dist = path.join(__dirname, '..', 'dist'), dist3 = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const run = (c, f) => vm.runInContext(fs.readFileSync(path.join(dist, f), 'utf8'), c, { filename: f });
const core = [...fs.readFileSync(path.join(dist, 'index.html'), 'utf8').matchAll(/<script src="([^"]+)"/g)].map(m => m[1]).filter(f => !['host.js', 'ui.js', 'instruments/shell.js'].includes(f));
function realm(id) { const c = { console, document: {}, devicePixelRatio: 1, performance: { now: () => 0 }, setTimeout, clearTimeout }; c.window = c; vm.createContext(c); for (const f of core) run(c, f); if (id) for (const f of c.Loader.GROUPS[id]) run(c, f); c.NewInstruments?.register(); return c; }
const finite = (v, where, d = 0) => { if (typeof v === 'number') assert(Number.isFinite(v), where); else if (v && typeof v === 'object' && d < 5) for (const k in v) if (k !== 'plan' && k !== 'part' && k !== 'song') finite(v[k], where + '.' + k, d + 1); };
const base = realm(), K = base.SAMPLE_CATALOG.kinds, S = base.WorldStage, report = {};
const covered = (kind, midi, voice) => { const k = S.sound(kind, midi, voice); if (!k) return kind === 'tabla'; const z = K[k + ':' + midi] || K[k] || k === 'piano' || k === 'drums' && K['drums:' + midi]; if (!z) return false; if (z === true || z.layers[0][0].r === undefined) return true; return Math.min(...z.layers.flat().map(q => Math.abs(q.r - midi))) <= 12.5; };
const FAST = 10; // metres a second a wrist may reach between two notes
for (const id of Object.keys(S.SOLO)) {
  const c = realm(id), I = c[id.toUpperCase() + '_INSTRUMENT'], R = report[id] = { arm: 0, finger: 0, speed: 0 }; let frames = 0, missed = 0;
  for (const song of I.songs) {
    for (const n of song.notes) assert(covered(id, n[2], n[4]), `${id}:${song.id} has no recording for ${n[2]}`);
    const P = I.plan(song); let last = null; const dt = 1 / 60;
    for (const at of [.3, .85]) { last = null; for (let i = 0; i < 40; i++) {
      const s = I.stateAt(P, song.duration * at + i * dt); if (i % 30 === 0) finite({ L: s.handL?.wrist, R: s.handR?.wrist, head: s.head, c: s.cameraSubjects }, id + ':' + song.id);
      for (const h of ['L', 'R']) { R.arm = Math.max(R.arm, s['arm' + h].error || 0); frames++; if ((s['hand' + h].fingers || []).some(f => f.error > .025)) missed++; if (last) R.speed = Math.max(R.speed, dist3(s['hand' + h].wrist, last[h]) / dt); }
      last = { L: s.handL.wrist, R: s.handR.wrist };
    } }
  }
  R.finger = missed / frames;
  for (const k in R) R[k] = Number(R[k].toFixed(3));
}
for (const id of Object.keys(S.BANDS)) {
  const c = realm(id), I = c[id.toUpperCase() + '_INSTRUMENT']; let parts = 0;
  for (const song of I.songs) {
    assert.deepEqual([...song.parts].map(p => [p.seat.x, p.seat.z]).sort().join(), S.BANDS[id][1].map(s => [s[1], s[2]]).sort().join(), id + ': the cameras look at other seats');
    for (const p of song.parts) for (const n of p.audioNotes) assert(covered(p.technique === 'pizz' ? 'basspizz' : p.kind, n[2], n[4]), `${id}:${song.id} ${p.role} has no recording for ${n[2]}`);
    const P = I.plan(song); parts = P.parts.length;
    for (const at of [.05, .5, .85]) for (const s of I.stateAt(P, song.duration * at).parts) { assert(s.state, id + ': nobody plays ' + s.part.kind); finite({ s: s.state.cameraSubjects, h: s.state.handL?.wrist }, id + ':' + s.part.role); }
  }
  report[id] = { parts, pieces: I.songs.length };
}
const bad = Object.entries(report).filter(([, r]) => r.arm > .012 || r.finger > .03 || r.speed > FAST);
assert(!bad.length, JSON.stringify(bad));
console.log(JSON.stringify(report));
