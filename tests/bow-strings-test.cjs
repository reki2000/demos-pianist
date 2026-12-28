'use strict';
/* The bow of every bowed instrument sounds the string it is on and passes through no other:
 * the hair lies on the played string, clears its neighbours, and slides over them in between.
 * The arm that carries it keeps its shoulder in the body. */
const assert = require('node:assert/strict'), { loadDist } = require('./test-support.cjs');
loadDist(['kin', 'string-heads', 'face', 'bow-hand', 'hand-surface', 'figure', 'hand-mesh', 'violin-fingering', 'violin-songs', 'viola-songs', 'violin-model', 'violin-hand', 'violin-motion',
  'cello-fingering', 'cello-model', 'cello-motion', 'cello-songs', 'cello-poses', 'wind-hands', 'wind-shapes', 'stick-hands', 'harp-bass-perc-songs', 'harp-bass-perc-model',
  'electric-model', 'world-body', 'world-lute', 'world-bowed'], 'instruments');
window.WORLD_SONGS = window.WORLD_SONGS || {}; loadDist(['gamba', 'erhu', 'morinkhuur'], 'instruments/world-songs');
const { add, sub, mul, dot, unit, cross } = Kin, HAIR = .0006, report = {};

// How far the hair stands over a string (its line a-b, its radius), where the two cross.
function over(bow, [a, b], radius) {
  const side = unit(cross(bow.up, bow.axis)), da = dot(sub(a, bow.contact), side), db = dot(sub(b, bow.contact), side), p = add(a, mul(sub(b, a), da / (da - db)));
  return { height: -dot(sub(p, bow.contact), bow.up), x: dot(sub(p, bow.contact), bow.axis), radius };
}
function check(name, bow, strings, radii, { between = false, arm } = {}) {
  const r = report[name] ||= { samples: 0, settled: 0, maxGapMm: 0, minClearanceMm: Infinity, deepestMm: 0, maxShoulderReachMm: 0, maxArmMissMm: 0 };
  const all = strings.map((s, i) => over(bow, s, radii[i])), k = Math.round(bow.string), settled = Math.abs(bow.string - k) < .001; r.samples++;
  if (between) {
    const gaps = all.map(q => Math.abs(q.height) - q.radius - HAIR / 2); assert(all[0].height * all[1].height < 0, name + ': the hair does not run between the strings');
    r.deepestMm = Math.max(r.deepestMm, -Math.min(...gaps) * 1000);
    if (settled) { r.settled++; r.maxGapMm = Math.max(r.maxGapMm, Math.abs(gaps[k]) * 1000); r.minClearanceMm = Math.min(r.minClearanceMm, gaps[1 - k] * 1000); }
  } else {
    const gaps = all.map(q => q.height - q.radius - HAIR / 2); r.deepestMm = Math.max(r.deepestMm, -Math.min(...gaps) * 1000);
    if (settled) { r.settled++; r.maxGapMm = Math.max(r.maxGapMm, Math.abs(gaps[k]) * 1000); gaps.forEach((g, i) => { if (i !== k) r.minClearanceMm = Math.min(r.minClearanceMm, g * 1000); }); }
  }
  r.maxShoulderReachMm = Math.max(r.maxShoulderReachMm, (arm.shoulderReach || 0) * 1000); r.maxArmMissMm = Math.max(r.maxArmMissMm, (arm.error || 0) * 1000);
}
const times = (song, n = 600) => Array.from({ length: n }, (_, i) => song.duration * (i + .37) / n);

const VM = ViolinModel, G = VM.GEOM, F0 = VM.frame();
const violinStrings = [0, 1, 2, 3].map(i => [F0.point(0, G.vStr(i, 0), G.wOf(i, 0)), F0.stringPoint(i, 0)]);
for (const [name, songs] of [['violin', VIOLIN_SONGS], ['viola', window.VIOLA_SONGS || window.VIOLA_DATA || []]]) for (const song of songs) {
  const P = ViolinMotion.plan(song); for (const t of times(song)) { const S = ViolinMotion.atLegacy(P, t); check(name, { ...S.bow, up: S.bow.down }, violinStrings, G.STRING_R, { arm: S.armR }); }
}
const CM = CelloModel, celloStrings = [0, 1, 2, 3].map(s => [CM.nutPoint(s), CM.bridgePoint(s)]);
for (const song of CELLO_SONGS) for (const t of times(song)) { const p = CelloMotion.poseCached(song, t); check('cello', { ...p.bow, axis: p.bow.dir }, celloStrings, [0, 1, 2, 3].map(() => CM.STRING_R), { arm: p.rightArm }); }
const HB = HarpBassPercEngine, bassStrings = [0, 1, 2, 3].map(s => [HB.bassStringAt(.68, s), HB.bassStringAt(1.78, s)]);
for (const song of (window.HARP_BASS_PERC_DATA || window.HARP_BASS_PERC_SONGS).bass) { const P = HB.plan('bass', song); for (const t of times(song)) { const S = HB.stateAt(P, t); check('bass', S.bow, bassStrings, [0, 1, 2, 3].map(() => HB.BASS_STRING_R), { arm: S.armR }); } }
// Bowed or plucked, both arms of the bassist hang from the shoulders of the drawn coat.
for (const technique of ['arco', 'pizz']) {
  const P = HB.plan('bass', { id: technique, duration: 4, technique, notes: [[0, .9, 28, 90], [1, .9, 34, 88], [2, .9, 41, 92], [3, .9, 48, 86]] });
  for (let t = .1; t < 4; t += .1) {
    const S = HB.stateAt(P, t), { at } = HB.BASS_BODY, side = [Math.cos(HB.BASS_BODY.yaw), 0, -Math.sin(HB.BASS_BODY.yaw)];
    for (const [k, arm] of [[1, S.armL], [-1, S.armR]]) { const d = sub(arm.shoulder, at), x = dot(d, side) * k, z = Math.hypot(...sub([d[0], 0, d[2]], mul(side, x * k))); assert(x > .11 && x < .21 && z < .07 && d[1] > .13 && d[1] < .24, `${technique} ${t.toFixed(1)}: a bass shoulder is off the body ${[x, z, d[1]].map(v => v.toFixed(3))}`); }
  }
}
for (const kind of ['gamba', 'erhu', 'morinkhuur']) {
  const E = World.engine(kind);
  for (const song of window.WORLD_SONGS[kind]) {
    const P = E.plan(song), n = E.spec.open.length, strings = E.spec.open.map((_, s) => [E.stringAt(P, s, 0), E.stringAt(P, s, E.spec.scale)]);
    for (const t of times(song)) { const S = E.stateAt(P, t), b = S.bow; check(kind, { ...b, axis: b.T, up: b.out }, strings, E.spec.open.map((_, s) => E.stringRadius(s)), { between: kind === 'erhu', arm: S.armR }); }
  }
}
for (const r of Object.values(report)) for (const k in r) r[k] = Number(r[k].toFixed(2));
if (process.argv.includes('--report')) console.log(JSON.stringify(report, null, 1));
assert.equal(Object.keys(report).length, 7, 'Every bowed instrument is checked');
for (const [name, r] of Object.entries(report)) {
  assert(r.settled > r.samples * .5, name + ': the bow is rarely settled on a string');
  assert(r.maxGapMm < .15, name + ': the hair misses its string');
  assert(r.deepestMm < .15, name + ': the hair passes through a string');
  assert(r.minClearanceMm > .7, name + ': the hair touches a second string');
  assert(r.maxShoulderReachMm < 70 && r.maxArmMissMm < 5, name + ': the bow is out of the arm\'s reach');
}
if (!process.argv.includes('--report')) console.log(JSON.stringify(report));
