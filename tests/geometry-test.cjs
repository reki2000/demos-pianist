'use strict';
const inRepo = (...p) => require('node:path').join(__dirname, '..', ...p);
const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict'), crypto = require('node:crypto'), { glStub } = require('./test-support.cjs');
function inspect(source, profile) {
  let bound, matrix, normal, color;
  const draws = [], gl = glStub({ getAttribLocation: (_, n) => n === 'aP' ? 0 : 1, bindBuffer: (_, b) => { bound = b; }, bufferData: (_, data) => { bound.data = Array.from(data); }, uniformMatrix4fv: (n, _, m) => { if (n === 'uM') matrix = Array.from(m); }, uniformMatrix3fv: (_, __, m) => { normal = Array.from(m); }, uniform3fv: (n, v) => { if (n === 'uC') color = Array.from(v); }, drawArrays: (_, __, count) => draws.push({ vertices: bound.data, matrix, normal, color, triangles: count / 3 }) });
  const c = { window: {} }; vm.createContext(c); vm.runInContext(source, c);
  const R = c.window.RecitalGL.create({ getContext: () => gl }, profile);
  R.setFaceDetail?.(true);
  for (const name of ['head', 'hair', 'nose', 'joint']) R.piece(name, [.1, 1.7, .2], [.012, .03, .022], [.74, .55, .43], .2, .4, .1);
  for (const radius of [.0016, .002, .0028, .0032, .0037, .0042]) R.segment([0, 1.8, .1], [.02, 1.8, .12], radius, [.2, .12, .1]);
  R.ball([0, 1.7, 0], [.01, .01, .01], [.7, .5, .3]);
  const faceHash = crypto.createHash('sha256').update(JSON.stringify(draws)).digest('hex');
  draws.length = 0; R.setFaceDetail?.(false);
  for (const name of ['torso', 'jacket', 'palm', 'shoe', 'cushion']) R.piece(name, [0, 1, 0], [.1, .2, .1], [.1, .1, .1]);
  for (let i = 0; i < 100; i++) {
    R.segment([0, 0, 0], [0, .1, 0], .01, [.7, .5, .3]);
    R.bone([0, 0, 0], [0, .1, 0], .001, [.7, .5, .3]);
  }
  assert(draws.every(d => d.vertices.every(Number.isFinite)));
  return { faceHash, bodyTriangles: draws.reduce((sum, d) => sum + d.triangles, 0) };
}
function instrumentMesh(file, source) {
  const c = { window: {} }; vm.createContext(c);
  vm.runInContext(fs.readFileSync(inRepo('dist/instruments/kin.js'), 'utf8'), c);
  if (file.includes('cello')) vm.runInContext(fs.readFileSync(inRepo('dist/instruments/cello-fingering.js'), 'utf8'), c);
  vm.runInContext(source, c);
  const mesh = c.window[file.includes('cello') ? 'CelloModel' : 'ViolinModel'].BODY_MESH;
  const bounds = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (let i = 0; i < mesh.length; i += 6) for (let j = 0; j < 3; j++) {
    bounds[0][j] = Math.min(bounds[0][j], mesh[i + j]);
    bounds[1][j] = Math.max(bounds[1][j], mesh[i + j]);
  }
  assert(mesh.every(Number.isFinite));
  return { triangles: mesh.length / 18, bounds };
}
const modelFiles = ['dist/instruments/violin-model.js', 'dist/instruments/cello-model.js'];
// Renderer profiles of dist/gl.js: the piano default and the lighter 'strings' shell profile.
const files = ['dist/gl.js', 'dist/gl.js#strings'];
const profileOf = file => file.split('#')[1];
// One wind-player head through the real renderer: finite, the stated size, within budget.
function performerFace() {
  const c = { window: {} }; vm.createContext(c);
  for (const file of ['kin', 'wind-hands', 'face']) vm.runInContext(fs.readFileSync(inRepo('dist/instruments/' + file + '.js'), 'utf8'), c);
  const pieces = [], points = [], report = {};
  const R = { setFaceDetail() {}, piece: (...a) => pieces.push(a), segment: (a, b, r) => points.push(a, b, [r]), ball() {}, bone() {} };
  for (const female of [false, true]) {
    pieces.length = points.length = 0;
    c.window.WindHands.drawHead(R, { pos: [0, 1.59, 0], pitch: .1, yaw: Math.PI, roll: .05 }, female, [.07, .055, .048]);
    const heads = pieces.filter(p => p[0] === 'head');
    assert.equal(heads.length, 1);
    // PerformerFace enlarges a smaller head to adult height, keeping its proportions.
    const want = female ? [.069, .099, .083] : [.076, .107, .090], k = Math.max(1, (female ? c.window.PerformerFace.ADULT_F : c.window.PerformerFace.ADULT) / want[1]);
    heads[0][2].forEach((v, i) => assert(Math.abs(v - want[i] * k) < 1e-9, 'head size'));
    assert(points.concat(pieces.flatMap(p => [p[1], p[2]])).every(p => Array.from(p).every(Number.isFinite)));
    assert(points.concat(pieces.map(p => p[1])).filter(p => p.length === 3).every(p => Math.hypot(p[0], p[1] - 1.59, p[2]) < .18), 'face part far from the head');
    assert(pieces.length < 45 && points.length / 3 < 24, 'face primitive budget');
    report[female ? 'female' : 'male'] = { pieces: pieces.length, segments: points.length / 3 };
  }
  return report;
}
if (process.argv[2] === '--baseline') {
  // node tests/geometry-test.cjs --baseline /path/to/reviewed/pre-reduction/renderers
  assert(process.argv[3], 'Supply a reviewed baseline renderer directory');
  const baseline = Object.fromEntries(files.map(file => [file, inspect(fs.readFileSync(process.argv[3] + '/gl.js', 'utf8'), profileOf(file))]));
  for (const file of modelFiles) baseline[file] = instrumentMesh(file, fs.readFileSync(process.argv[3] + '/' + file.split('/').at(-1), 'utf8'));
  fs.writeFileSync(inRepo('tests/geometry-baseline.json'), JSON.stringify(baseline, null, 2) + '\n');
} else {
  const baseline = JSON.parse(fs.readFileSync(inRepo('tests/geometry-baseline.json'), 'utf8'));
  const report = {};
  for (const file of files) {
    const result = inspect(fs.readFileSync(inRepo('dist/gl.js'), 'utf8'), profileOf(file));
    assert.equal(result.faceHash, baseline[file].faceHash, file + ': face geometry, normals, transforms or colors changed');
    assert(result.bodyTriangles < baseline[file].bodyTriangles * .6, file + ': body budget regressed');
    report[file] = { faceUnchanged: true, before: baseline[file].bodyTriangles, after: result.bodyTriangles };
  }
  for (const file of modelFiles) {
    const result = instrumentMesh(file, fs.readFileSync(inRepo(file), 'utf8'));
    assert(result.triangles < baseline[file].triangles * .4, file + ': instrument budget regressed');
    for (let end = 0; end < 2; end++) for (let axis = 0; axis < 3; axis++)
      assert(Math.abs(result.bounds[end][axis] - baseline[file].bounds[end][axis]) < .002, file + ': body silhouette bounds changed');
    report[file] = { before: baseline[file].triangles, after: result.triangles, boundsPreservedWithinMm: 2 };
  }
  // Every performer's head comes from one place: each model calls it exactly once per player.
  for (const [file, call] of [['dist/app.js', 'PerformerFace.draw('], ['dist/instruments/guitar-model.js', 'PerformerFace?.draw('],
    ['dist/instruments/violin-model.js', 'PerformerFace?.draw('], ['dist/instruments/cello-motion.js', 'PerformerFace?.draw('],
    ['dist/instruments/wind-hands.js', 'PerformerFace?.draw('], ['dist/instruments/ensemble-model.js', 'WindHands.drawHead(']]) {
    const source = fs.readFileSync(inRepo(file), 'utf8');
    assert.equal(source.split(call).length - 1, 1, file + ': expected one head call');
    assert(!source.includes("R.piece('head'"), file + ': hand-written head left');
  }
  report.face = performerFace();
  console.log(JSON.stringify(report));
}
