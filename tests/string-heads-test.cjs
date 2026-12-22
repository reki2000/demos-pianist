'use strict';
/* Heads of the string instruments: clean meshes, pegs in the right order, and every string
 * running from its groove in the nut straight onto the peg that winds it. */
const assert = require('node:assert/strict'), { loadDist } = require('./test-support.cjs');
loadDist(['kin', 'string-heads'], 'instruments');
const H = window.StringHeads, { sub, dot } = window.Kin, len = v => Math.hypot(...v), report = {};
const spread = (n, gap) => Array.from({ length: n }, (_, i) => ((n - 1) / 2 - i) * gap);
const heads = {
  violin: [H.violin({ nut: spread(4, .0055), stringZ: .0045, gauges: [.0006, .0006, .0005, .0004] }), 4, .107],
  cello: [H.violin({ nut: spread(4, .011), stringZ: .0017, gauges: [.001, .0009, .0008, .0006], size: 1.88, wide: 1.42 }), 4, .202],
  bass: [H.violin({ nut: spread(4, .0126), stringZ: .004, gauges: [.0017, .0015, .0013, .0011], size: 2.7, wide: 1.95, geared: true }), 4, .29],
  classical: [H.classical({ nut: spread(6, .0084), stringZ: .005, gauges: [.0009, .0008, .0007, .0007, .0006, .0005] }), 6, .19],
  eguitar: [H.electric({ nut: spread(6, .0072), stringZ: .003, gauges: spread(6, 0).map(() => .0006), face: -.0105, back: -.0245, half: .0215, color: [1, 1, 1] }), 6, .18],
  ebass: [H.electric({ nut: spread(4, .01), stringZ: .003, gauges: spread(4, 0).map(() => .0012), bass: true, face: -.0105, back: -.0245, half: .021, color: [1, 1, 1] }), 4, .2],
};
for (const [name, [head, strings, length]] of Object.entries(heads)) {
  let triangles = 0, far = 0;
  for (const { mesh } of head.parts) {
    assert.equal(mesh.length % 18, 0); triangles += mesh.length / 18;
    for (let i = 0; i < mesh.length; i += 6) {
      for (let k = 0; k < 6; k++) assert(Number.isFinite(mesh[i + k]), name + ': not a number');
      assert(Math.abs(Math.hypot(mesh[i + 3], mesh[i + 4], mesh[i + 5]) - 1) < 1e-3, name + ': normal length'); far = Math.max(far, mesh[i]);
    }
  }
  assert(Math.abs(far - length) < .03, `${name} is ${(far * 1000).toFixed(0)} mm long`); assert(triangles < 26000, name + ': ' + triangles + ' triangles');
  assert.deepEqual(head.windings.map(w => w.s).sort(), Array.from({ length: strings }, (_, i) => i), name + ': one peg per string');
  for (const { s, c, r, path } of head.windings) {
    const fixed = path.findIndex((p, i) => i && len(sub(p, c)) < r + .012), coil = path.slice(-13), size = [0, 2, 4].map(i => len(sub(coil[i], coil[i + 6])) / 2); // half a turn apart
    assert(fixed > 0 && path.length > 30, name + ': wound several times');
    assert(Math.min(...size) >= r && Math.min(...size) < r + .0045, `${name} string ${s} floats off its peg`);
    // It leaves the last fixed point as a tangent: no kink where it meets the peg.
    const at = path.length - 1 - [...path].reverse().findIndex((p, i, a) => i + 1 < a.length && len(sub(p, a[i + 1])) > .012), a = path[at], line = sub(a, path[at - 1]), next = sub(path[at + 1], a);
    assert(dot(line, next) / len(line) / len(next) > .8, `${name} string ${s} bends sharply onto its peg`);
  }
  report[name] = { triangles, lengthMm: Math.round(far * 1000), drawCalls: head.parts.length };
}
// Going up from the nut: G E D A (C A G D on the cello) with the two low strings' pegs on the bass side.
const order = [...heads.violin[0].windings].sort((a, b) => a.c[0] - b.c[0]);
assert.deepEqual(order.map(w => w.s), [0, 3, 1, 2]); assert.deepEqual(order.map(w => Math.sign(w.c[1])), [1, -1, 1, -1]);
// Electric: each post straight ahead of its groove, the lowest string nearest the nut.
for (const e of [heads.eguitar[0], heads.ebass[0]]) e.posts.forEach(([x, y], i) => { assert(!i || x > e.posts[i - 1][0]); assert(!i || y < e.posts[i - 1][1]); });
console.log(JSON.stringify(report, null, 1));
