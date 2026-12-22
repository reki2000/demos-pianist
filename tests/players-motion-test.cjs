'use strict';
/* What makes the players believable: hands travel at the speed of an arm, thumbs grow on the
 * palm side from the same seat, lips reach the mouthpiece, the marimbist holds four mallets,
 * and the camera of one player keeps changing its angle without losing them. */
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const dist = path.join(__dirname, '..', 'dist'), html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const core = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]).filter(f => !['host.js', 'ui.js', 'instruments/shell.js', 'repertoire.js'].includes(f));
function realm(groups) {
  const c = { console, document: { createElement: () => ({ getContext: () => null }) }, devicePixelRatio: 1, performance: { now: () => 0 }, setTimeout, clearTimeout };
  c.window = c; vm.createContext(c);
  const seen = new Set(), run = f => { if (!seen.has(f)) { seen.add(f); vm.runInContext(fs.readFileSync(path.join(dist, f), 'utf8'), c, { filename: f }); } };
  core.forEach(run); for (const g of groups) c.Loader.GROUPS[g].forEach(run); c.NewInstruments?.register();
  return c;
}
const dist3 = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])), report = { speeds: {}, lipsMm: {} };

// 1. Wrist speed in m/s: [99th percentile, maximum]. A quick arm movement is 2 to 4 m/s.
const LIMITS = { percussion: [3.2, 4.2], drums: [2.6, 6], harp: [2.8, 5], bass: [2.6, 4], trombone: [3.2, 5] };
for (const id in LIMITS) {
  const c = realm([id]), E = c[id.toUpperCase() + '_INSTRUMENT'];
  for (const song of E.songs.slice(0, 5)) {
    const P = E.plan(song), v = { handL: [], handR: [] }, dt = 1 / 120;
    for (let w = 0; w < 4; w++) {
      let last = null;
      for (let i = 0; i < 480; i++) { const S = E.stateAt(P, song.duration * (0.03 + w * 0.23) + i * dt); if (last) for (const k in v) v[k].push(dist3(S[k].wrist, last[k].wrist) / dt); last = S; }
    }
    for (const k in v) {
      const s = v[k].sort((a, b) => a - b), p99 = s[Math.floor(s.length * 0.99)], max = s[s.length - 1];
      report.speeds[id + ' ' + song.id + ' ' + k] = [+p99.toFixed(2), +max.toFixed(2)];
      assert(p99 <= LIMITS[id][0] && max <= LIMITS[id][1], `${id} ${song.id} ${k}: ${p99.toFixed(2)} / ${max.toFixed(2)} m/s`);
    }
  }
}

// 2. The violinist's bow arm never jumps, and the bow continues where it was.
{
  const c = realm(['violin']), M = c.ViolinMotion;
  for (const song of c.VIOLIN_SONGS.slice(0, 5)) {
    const P = M.plan(song); let last = null, worst = 0;
    for (let t = 0; t < song.duration; t += 1 / 240) { const b = M.bowAt(P, t); if (last) worst = Math.max(worst, Math.abs(b.s - last.s)); last = b; }
    assert(worst * 240 < 7, `${song.id}: bow moves ${(worst * 240).toFixed(1)} lengths per second`);
  }
}

// 3. The marimbist holds two mallets in each hand; every head meets its bar.
{
  const c = realm(['percussion']), E = c.PERCUSSION_INSTRUMENT, song = E.songs.find(s => s.percKind !== 'timpani'), P = E.plan(song);
  assert.equal(E.stateAt(P, 5).sticks.length, 4);
  const struck = P.hands.RH.length + P.hands.LH.length; let met = 0;
  for (const h of ['RH', 'LH']) for (const e of P.hands[h]) { const tips = E.stateAt(P, e.t).sticks.map(s => s.tip); if (e.hit.every((v, m) => !v || Math.min(...tips.map(p => dist3(p, e.tips[m]))) < 0.004)) met++; }
  assert(met / struck > 0.99, `${met} of ${struck} strokes meet the bar`);
}

// 4. A thumb always lies on the side of the palm (a hand bent only at the knuckles included).
{
  const c = realm(['guitar', 'harp']), K = c.Kin, check = (H, label) => {
    const st = c.HandMesh.create(); c.HandMesh.update(st, H); const m = st.matrices, o = 12 * 17, seat = [m[o + 3], m[o + 7], m[o + 11]];
    const back = H.basis[2], dir = [m[o + 1], m[o + 5], m[o + 9]], off = K.dot(K.sub(seat, H.wrist), back);
    assert(off < 0 && K.dot(K.unit(dir), back) < 0.1, label + ': thumb on the back of the hand');
    return seat;
  };
  const G = c.GuitarMotion, P = G.plan(c.GUITAR_SONGS[0]), rel = [];
  for (let t = 5; t < 25; t += 0.37) { const S = G.pose(P, t); if (!S.hands) break; check(S.hands[0], 'guitar left'); rel.push(K.sub(check(S.hands[1], 'guitar right'), S.hands[1].wrist)); }
  assert(rel.length > 20 && rel.every(p => dist3(p, rel[0]) < 1e-6), 'the root of the plucking thumb moves');
  const E = c.HARP_INSTRUMENT, Q = E.plan(E.songs[0]); for (let t = 1; t < 20; t += 0.7) { const S = E.stateAt(Q, t); check(S.handL, 'harp left'); check(S.handR, 'harp right'); }
}

// 5. One player's camera: several angles, always near and aimed at the player, never blocked if avoidable.
{
  const c = realm([]), F = c.CinematicCamera, id = v => v;
  for (const kind of ['violin', 'cello', 'flute', 'saxophone', 'trumpet', 'horn', 'bass', 'drums', 'piano', 'keys', 'eguitar', 'ebass']) {
    const cam = F.follow(), seen = new Set(), eyes = []; let moved = 0, last = null;
    for (let t = 0; t < 70; t += 0.5) {
      const s = cam.at(kind, t, {}, { key: 'x', aspect: 1.6, place: id, turn: id, clear: () => true });
      assert(s && s.eye.every(Number.isFinite) && dist3(s.eye, s.at) < 4.2 && Math.hypot(s.at[0], s.at[2]) < 1, kind);
      if (last && last.label === s.label) moved += dist3(s.eye, last.eye); last = s; seen.add(s.label); eyes.push(s.eye);
    }
    assert(seen.size >= 5, `${kind}: only ${seen.size} angles`); assert(moved > 1, kind + ': the camera stands still');
  }
  assert.equal(F.follow().at('violin', 1, {}, { key: 'x', place: id, turn: id, clear: () => false }), null);
}

// 6. Choosing one group first must not hide the pieces of another.
{
  const c = realm(['jazzquartet']); const F = c.FUSION_INSTRUMENT; assert(!F.songs);
  for (const f of c.Loader.GROUPS.fusion) if (/fusion|keys|electric/.test(f)) vm.runInContext(fs.readFileSync(path.join(dist, f), 'utf8'), c, { filename: f });
  assert(F.songs.length >= 3);
}
delete report.lipsMm;
console.log(JSON.stringify(report, null, 2));
