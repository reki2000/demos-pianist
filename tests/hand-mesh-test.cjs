'use strict';
// The common hand: one closed mesh, bound to every performer's joints.
const assert = require('node:assert/strict'), { loadDist, glStub } = require('./test-support.cjs');
loadDist(['kin', 'string-heads', 'face', 'bow-hand', 'hand-surface', 'figure','hand-mesh', 'violin-fingering', 'violin-songs', 'violin-model', 'violin-hand', 'violin-hand-frames', 'violin-motion', 'cello-fingering', 'cello-model', 'cello-motion', 'cello-songs', 'cello-poses', '../gl'], 'instruments');
const { sub, dot, cross } = Kin, G = ViolinModel.GEOM, board = { O: G.O0, U: G.U, V: G.V, W: G.W, top: G.wFB, neck: true };
const state = HandMesh.create(), refs = Object.values(state), report = { vertices: HandMesh.size.vertices, triangles: HandMesh.size.triangles };

// Topology: closed, consistently wound, one component, sphere-like.
{
  const edges = new Map(), parent = Array.from({ length: report.vertices }, (_, i) => i), find = i => parent[i] === i ? i : parent[i] = find(parent[i]);
  for (let i = 0; i < state.indices.length; i += 3) for (let j = 0; j < 3; j++) {
    const a = state.indices[i + j], b = state.indices[i + (j + 1) % 3], key = Math.min(a, b) + ':' + Math.max(a, b), e = edges.get(key) || [0, 0];
    e[0]++; e[1] += a < b ? 1 : -1; edges.set(key, e); parent[find(a)] = find(b);
  }
  for (const [n, w] of edges.values()) { assert.equal(n % 2, 0, 'Open seam'); assert.equal(w, 0, 'Inconsistent winding'); }
  assert.equal(new Set(parent.map((_, i) => find(i))).size, 1, 'Hand is in pieces');
  report.euler = report.vertices - edges.size + report.triangles; assert.equal(report.euler, 2);
}
// The rest hand has human proportions.
{
  const R = HandMesh.REST, length = c => [0, 1, 2].reduce((s, j) => s + Math.hypot(...sub(c[j + 1], c[j])), 0), middle = length(R.CHAINS[1]), palm = Math.hypot(...R.CHAINS[1][0]);
  report.fingerToPalm = middle / palm; assert(report.fingerToPalm > .95 && report.fingerToPalm < 1.2, 'Fingers too long for the palm');
  assert(Math.hypot(...sub(R.THUMB[3], R.THUMB[1])) / middle < .6, 'Thumb too long');
}
const triangleDistance = (p, a, b, c) => {
  let best = Infinity; for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6 - i; j++) { const u = i / 6, v = j / 6; best = Math.min(best, Math.hypot(...p.map((x, k) => x - a[k] - (b[k] - a[k]) * u - (c[k] - a[k]) * v))); } return best;
};
const distance = (data, target) => { let best = Infinity; for (let i = 0; i < data.length; i += 18) { const a = Array.from(data.subarray(i, i + 3)); if (Math.hypot(...sub(a, target)) < best + .008) best = Math.min(best, triangleDistance(target, a, Array.from(data.subarray(i + 6, i + 9)), Array.from(data.subarray(i + 12, i + 15)))); } return best; };
// Volume keeps its sign: neither a mirrored nor an inside-out hand may appear.
const outward = s => { let v = 0; const q = i => Array.from(s.positions.subarray(i * 3, i * 3 + 3)), o = q(0); for (let i = 0; i < s.indices.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => sub(q(s.indices[i + k]), o)); v += dot(a, cross(b, c)) / 6; } return v * (s.curl < 0 ? -1 : 1); };
const check = (name, hands, deform) => {
  const s = HandMesh.create(); let low = Infinity, high = 0;
  for (const H of hands) {
    const before = JSON.stringify(H); assert.equal(HandMesh.update(s, H, deform), s.data, 'Per-frame storage changed'); assert.equal(JSON.stringify(H), before, 'Skin changed the skeleton');
    assert(s.data.every(Number.isFinite)); for (let i = 0; i < s.normals.length; i += 3) assert(Math.abs(Math.hypot(s.normals[i], s.normals[i + 1], s.normals[i + 2]) - 1) < 1e-6);
    const v = outward(s) * 1e6; low = Math.min(low, v); high = Math.max(high, v);
  }
  assert(low > 200 && high < 620, name + ': hand volume ' + low + '..' + high + ' ml'); report[name] = { poses: hands.length, volumeMl: [low, high].map(Math.round) };
};
const left = [], right = [], cello = [], celloLeft = []; CelloMotion.setHandSolver('natural');
for (const song of VIOLIN_SONGS) { const P = ViolinMotion.plan(song); for (let i = 0; i <= 60; i++) { const S = ViolinMotion.at(P, song.duration * i / 60); left.push(S.handL); right.push(S.handR); } }
for (const song of CELLO_SONGS) for (let i = 0; i <= 60; i++) { const p = CelloMotion.poseCached(song, song.duration * i / 60); cello.push(p.bowHand); celloLeft.push(CelloMotion.surfaceHand(p)); }
check('violinLeft', left, p => HandSurface.conform(p, board)); check('violinRight', right); check('celloRight', cello); check('celloLeft', celloLeft, CelloMotion.conformHandSurface);
// The skin meets the researched contact points of both bow holds.
report.gripGapMm = 0;
for (const type of ['violin', 'cello']) {
  const H = BowHand.create(type, [0, 0, 0], [1, 0, 0], [0, 0, 1]), s = HandMesh.create(), data = HandMesh.update(s, H);
  for (const d of [H.thumb, ...H.fingers]) { const gap = distance(data, d.contact.target) * 1000; report.gripGapMm = Math.max(report.gripGapMm, gap); assert(gap < 4, type + '/' + d.name + ' misses its contact by ' + gap); }
}
// One buffer per hand, reused every frame.
let buffers = 0; const gl = glStub({ getUniformLocation: () => 0, createBuffer: () => { buffers++; return {}; } }), R = RecitalGL.create({ getContext: () => gl }), base = buffers;
for (let i = 0; i < 300; i++) { ViolinModel.drawLeftHand(R, left[i % left.length]); BowHand.draw(R, right[i % right.length], [.7, .5, .4], [.8, .6, .5]); }
assert.equal(buffers - base, 2); assert.equal(R.dynamicStats().buffers, 2);
assert(refs.every((v, i) => typeof v !== 'object' || v === Object.values(state)[i]));
// Renderers with index buffers get the same surface with each vertex once; hands far outside the picture are left out.
{ const s = HandMesh.create(), H = right[0], full = HandMesh.update(HandMesh.create(), H), got = []; let seen = true; const stub = { indexed: true, near: () => seen, dynamicMesh: (...a) => got.push(a) };
  HandMesh.draw(stub, 'hand', s, H, [1, 1, 1]); const [, vertices, , indices] = got[0]; assert.equal(vertices.length, HandMesh.size.vertices * 6);
  indices.forEach((v, i) => { for (let k = 0; k < 6; k++) assert.equal(vertices[v * 6 + k], full[i * 6 + k]); });
  seen = false; HandMesh.draw(stub, 'hand', s, H, [1, 1, 1]); assert.equal(got.length, 1); }
console.log(JSON.stringify(report));
