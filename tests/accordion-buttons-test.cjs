'use strict';
/* The accordionist's left hand plays the bass buttons that are drawn: every bass note and chord is
 * the right button, with one fingertip on it, and the button goes down under that finger. */
const assert = require('node:assert/strict'), { loadDist } = require('./test-support.cjs');
loadDist(['kin', 'bow-hand', 'hand-surface', 'figure', 'hand-mesh', 'wind-hands', 'stick-hands', 'keys-model', 'world-body', 'world-keys'], 'instruments');
window.WORLD_SONGS = window.WORLD_SONGS || {}; loadDist(['accordion'], 'instruments/world-songs');
const { sub, dot } = Kin, E = World.engine('accordion'), mesh = HandMesh.create();
const report = { presses: 0, tipOffMm: 0, tipErrorMm: 0, skinGapMm: 0, skinDeepMm: 0, panelDeepMm: 0, armMissMm: 0, stepMm: 0, fingers: [0, 0, 0, 0] }, most = (k, v) => { report[k] = Math.max(report[k], v * 1000); };
// What a button sounds, as pitch classes: columns are counterbass, bass, major, minor and seventh.
const sounds = ({ i, j }) => { const root = (i - E.BUTTON.C + 12) * 7 % 12; return (j === 1 ? [0] : j === 2 ? [0, 4, 7] : j === 3 ? [0, 3, 7] : [0, 4, 7, 10]).map(n => (root + n) % 12); };
for (const song of window.WORLD_SONGS.accordion) {
  const P = E.plan(song), left = song.notes.filter(n => n[4] ? n[4] === 2 : n[2] < 57);
  for (const e of P.bass) {
    const heard = new Set(left.filter(n => Math.abs(n[0] - e.t) < .03).map(n => n[2] % 12)), button = sounds(e);
    if (heard.size === 1) assert.deepEqual(button, [...heard], `${song.id} ${e.t}: wrong bass button`);
    else assert([...heard].filter(p => button.includes(p)).length >= Math.min(2, heard.size), `${song.id} ${e.t}: chord button does not fit ${[...heard]}`);
  }
  for (const e of P.bass.filter((_, k) => k % 3 === 0)) {
    const t = e.t + .003, S = E.stateAt(P, t), B = S.B, local = p => { const d = sub(p, B.O); return [dot(d, B.U), dot(d, B.V), dot(d, B.W)]; };
    const b = S.buttons.find(q => q.i === e.i && q.j === e.j); assert(b && b.press > .95, `${song.id} ${e.t}: the button is not down`);
    const spot = E.buttonAt(e.i, e.j), top = spot[0] - b.press * E.BUTTON.TRAVEL, finger = S.handL.fingers[e.f], tip = local(finger.points[3]);
    report.presses++; report.fingers[e.f]++; most('tipOffMm', Math.hypot(tip[1] - spot[1], tip[2] - spot[2])); most('tipErrorMm', finger.error || 0); most('armMissMm', S.armL.error || 0);
    HandMesh.update(mesh, S.handL); const V = mesh.positions; let low = Infinity, panel = Infinity;
    for (let v = 0; v < V.length; v += 3) { const p = local([V[v], V[v + 1], V[v + 2]]); if (Math.hypot(p[1] - spot[1], p[2] - spot[2]) < .005) low = Math.min(low, p[0]); if (Math.abs(p[1]) < .2 && Math.abs(p[2]) < .084) panel = Math.min(panel, p[0]); }
    most('skinGapMm', low - top); most('skinDeepMm', top - low); most('panelDeepMm', .096 - panel);
  }
  let last = null; for (let t = 0; t < Math.min(12, song.duration); t += 1 / 240) { const now = E.stateAt(P, t).handL.fingers.map(f => f.points[3]); if (last) now.forEach((p, i) => most('stepMm', Math.hypot(...sub(p, last[i])))); last = now; }
}
for (const k in report) if (typeof report[k] === 'number') report[k] = Number(report[k].toFixed(2));
console.log(JSON.stringify(report));
assert(report.presses > 300 && report.fingers.every(n => n > 10), 'All four fingers play');
assert(report.tipOffMm < 1 && report.tipErrorMm < 1, 'A fingertip is beside its button');
assert(report.skinGapMm < 4.5 && report.skinDeepMm < 2.5, 'A fingertip hovers over its button or sinks into it');
assert(report.panelDeepMm < .5, 'A finger goes through the bass panel');
assert(report.armMissMm < 1 && report.stepMm < 16, 'The left hand leaves its arm or jumps');
