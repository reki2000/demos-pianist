'use strict';
/* What the players of the world's instruments share (window.World).
 *
 * World.register(kind, { plan, stateAt, draw }) adds a player; the solo adapters and the
 * ensembles look it up with World.engine(kind).
 *
 * Every pose is solved for a standing body (shoulders at 1.39 m). A seated, kneeling or
 * cross-legged player is the same body lowered by DROP metres, with other legs: in the
 * coordinates of the pose the floor is then at y = DROP. World.settle() writes that into
 * the state and gives the camera points in stage coordinates.
 * +X is the player's left, -Z the audience. */
window.World = (() => {
  const K = window.Kin, WH = window.WindHands, { add, sub, mul, dot, cross, unit, clamp, lerp, smooth } = K;
  const engines = new Map();
  const ebony = [.032, .034, .042], suit = [.048, .050, .062];
  const DROP = { stand: 0, chair: 0.34, kneel: 0.66, cross: 0.76 };

  // ---- Legs ------------------------------------------------------------------
  const THIGH = 0.400, SHIN = 0.405;
  function sit(R, dress, { spread = 0.13, forward = 0.36, seat = true, tuck = 0 }) {
    const color = dress.trousers || (dress.female ? dress.gown : suit), robe = dress.female && !dress.trousers;
    for (const s of [-1, 1]) {
      const hip = [s * 0.088, 0.545, 0.035], knee = [s * spread, 0.505, 0.035 - Math.sqrt(Math.max(0.01, THIGH * THIGH - (spread - 0.088) ** 2 - 0.0016))], ankle = [s * (spread + 0.005), 0.075, knee[2] + 0.02 + tuck];
      window.Figure.lap(R, hip, knee, ankle, color, robe);
      R.piece('shoe', [s * (spread + 0.008), 0.036, ankle[2] - 0.075], [.052, .037, .130], ebony, 0, Math.PI, 0);
    }
    if (robe && spread <= .16) { // the gown hangs from both knees at once
      const z = 0.035 - forward - .035; R.piece('coat', [0, .275, z + .02], [spread + .115, .262, .118], color); R.piece('cushion', [0, .515, z / 2 + .02], [spread + .055, .062, .225], color);
    }
    if (seat) {
      R.piece('cushion', [0, 0.448, 0.075], [.205, .028, .185], [.115, .060, .050], 0, 0, 0);
      for (const x of [-.165, .165]) for (const z of [-.075, .225]) R.segment([x, 0.43, z], [x * 1.08, 0, z], .015, ebony, 'column', .2);
    }
  }
  const mat = (R, color, w = .40, d = .40, z = 0) => R.piece('cushion', [0, .024, z], [w, .026, d], color);
  function kneel(R, dress) { // seiza: the shins under the thighs, sitting on the heels
    const color = dress.trousers || (dress.female ? dress.gown : suit);
    mat(R, [.23, .10, .13], .34, .36, -.06);
    for (const s of [-1, 1]) {
      const hip = [s * .085, .225, .045], knee = [s * .098, .128, -.340], ankle = [s * .080, .092, .075];
      R.segment(hip, knee, .076, color, 'bodyLimb'); R.ball(knee, [.070, .066, .070], color); R.segment(knee, ankle, .054, color, 'bodyLimb');
      R.piece('shoe', [s * .070, .078, .135], [.040, .030, .095], [.80, .78, .73], 0, 0, 0); // white socks
    }
    if (dress.female) R.piece('cushion', [0, .165, -.13], [.165, .080, .215], color); // the skirt over both thighs
  }
  function cross_(R, dress) {
    const color = dress.trousers || (dress.female ? dress.gown : suit);
    mat(R, [.12, .16, .22], .44, .36, -.10);
    for (const s of [-1, 1]) {
      const hip = [s * .085, .135, .030], knee = [s * .330, .135, -.255], ankle = [s * -.075, .098, -.300 - (s > 0 ? .055 : 0)];
      R.segment(hip, knee, .072, color, 'bodyLimb'); R.ball(knee, [.064, .062, .064], color); R.segment(knee, ankle, .052, color, 'bodyLimb');
      R.piece('shoe', add(ankle, [s * -.070, -.020, -.010]), [.036, .034, .090], [.10, .085, .075], 0, s * -Math.PI / 2, 0);
    }
  }
  function stand(R, dress) {
    if (dress.female && !dress.trousers) {
      R.piece('skirt', [0, 0.515, 0.008], [.235, .515, .185], dress.gown);
      for (const s of [-1, 1]) R.piece('shoe', [s * 0.085, 0.032, -0.105], [.046, .032, .120], ebony, 0, Math.PI, 0);
    } else window.Figure.standing(R, p => p, dress.trousers || suit, dress.shoe || ebony, { dip: 0, female: dress.female, dress: { ...dress, coat: dress.top || suit, style: dress.style || (dress.top ? (dress.open ? 'open' : 'shirt') : 'suit') } });
  }
  const legs = { chair: sit, kneel, cross: cross_ };

  // ---- The state of a player --------------------------------------------------
  // o: { posture, time, look (yaw), nod, sway (bool: body and instrument move together), pivot }
  function settle(st, o = {}) {
    const posture = o.posture || 'stand', drop = o.drop ?? DROP[posture], t = o.time ?? st.time ?? 0;
    const a = o.sway === false ? 0 : 0.012 * Math.sin(t * 1.05), b = o.sway === false ? 0 : 0.008 * Math.sin(t * 0.63 + 1);
    // Small turn about the hips.
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    const U = [ca, sa, 0], V = [-sa * cb, ca * cb, sb], W = [sa * sb, -ca * sb, cb], hip = [0, .92, .01];
    const O = add(add(sub(hip, add(add(mul(U, hip[0]), mul(V, hip[1])), mul(W, hip[2]))), [0, -drop, 0]), o.shift || [0, 0, 0]);
    st.expression = { breath: Math.sin(t * 1.5), energy: st.expression?.energy || 0, frame: { U, V, W, O } };
    st.shift = o.shift || null; st.posture = posture; st.drop = drop; st.legs = o.legs;
    st.head ||= { pos: [0, 1.590, -0.016], pitch: 0.10, yaw: Math.PI, roll: 0 };
    if (!o.fixedHead) st.head = { ...st.head, pitch: st.head.pitch + 0.018 * Math.sin(t * 0.8), yaw: st.head.yaw + 0.03 * Math.sin(t * 0.37) };
    const place = p => add(O, add(add(mul(U, p[0]), mul(V, p[1])), mul(W, p[2]))), c = {};
    const subjects = { ...st.cameraSubjects, left: st.handL?.wrist, right: st.handR?.wrist, face: st.head.pos };
    if (subjects.left && subjects.right) subjects.hands = lerp(subjects.left, subjects.right, .5);
    for (const k in subjects) if (subjects[k]) c[k] = place(subjects[k]);
    st.cameraSubjects = c;
    return st;
  }
  // A soloist at a keyboard is seen from the side: the player and the instrument, turned about the
  // vertical through the seat. In an ensemble the seat does this (engine.turn is only for the solo).
  const compose = (A, B) => { const v = p => add(add(mul(A.U, p[0]), mul(A.V, p[1])), mul(A.W, p[2])); return { U: v(B.U), V: v(B.V), W: v(B.W), O: add(A.O, v(B.O)) }; };
  function turned(R, F, fn) {
    const R2 = { ...R, withTransform: (inner, f) => R.withTransform(inner ? compose(F, inner) : F, f) };
    return R.withTransform(F, () => fn(R2));
  }
  const turnFrame = (a, at = [0, 0, 0]) => { const c = Math.cos(a), s = Math.sin(a), U = [c, 0, -s], W = [s, 0, c]; return { U, V: [0, 1, 0], W, O: at }; };
  const inFrame = (F, p) => add(F.O, add(add(mul(F.U, p[0]), mul(F.V, p[1])), mul(F.W, p[2])));
  const drawHands = WH.handDrawer();
  // o: { instrument(R, S): moves with the body; floor(R, S): stands on the floor; attire }
  function draw(R, S, opts, o = {}) {
    if (o.floor) o.floor(R, S);
    const female = opts?.female ?? o.female ?? false, dress = { ...o.attire, ...(opts || {}) };
    if (!female && dress.style && !dress.top) { dress.top = o.attire?.gown; dress.trousers = [.060, .058, .064]; if (dress.style === 'qipao') dress.style = 'tang'; }
    return WH.drawPlayer(R, S, { ...dress, female }, {
      female, gown: o.attire?.gown || [.10, .035, .060], ebony, hands: drawHands, instrument: o.instrument || (() => {}), blow: o.blow, necklace: false,
      lower: o.lower || (S.posture !== 'stand' ? (R2, d) => legs[S.posture](R2, d, S.legs || {})
        : S.shift ? (R2, d) => R2.withTransform({ U: [1, 0, 0], V: [0, 1, 0], W: [0, 0, 1], O: S.shift }, () => stand(R2, d)) : null),
    });
  }

  // ---- Hands -------------------------------------------------------------------
  // side +1 right, -1 left; Y points along the fingers, Z out of the back of the hand.
  const hand = (...a) => {
    const [side, wrist, Y, Z, targets, thumb, hint] = a, X = mul(cross(Y, Z), side), at = p => add(wrist, add(add(mul(X, p[0]), mul(Y, p[1])), mul(Z, p[2])));
    const fingers = targets.map((q, i) => WH.solveFinger(at(WH.ROOT[i]), q, WH.FINGER_LEN[i], Z, 24));
    const th = WH.solveFinger(at(WH.ROOT[4]), thumb, WH.THUMB_LEN, hint || add(mul(X, .8), mul(Z, .3)), 24);
    return { wrist, basis: [X, Y, Z], fingers, thumb: th.points, thumbInfo: th };
  };
  const frame = (side, wrist, Y, Z) => { const X = mul(cross(Y, Z), side); return p => add(wrist, add(add(mul(X, p[0]), mul(Y, p[1])), mul(Z, p[2]))); };
  const ortho = (z, y) => unit(sub(z, mul(y, dot(z, y))));
  // The hand gives way until the fingers with a weight reach their targets.
  function reachHand(side, wrist, Y, Z, targets, weights, thumb, hint, rounds = 7) {
    let H = hand(side, wrist, Y, Z, targets, thumb, hint), lifted = 0;
    for (let it = 0; it < rounds; it++) {
      let shift = [0, 0, 0], worst = 0;
      targets.forEach((q, i) => { const w = weights[i]; if (!(w > 0)) return; const miss = sub(q, H.fingers[i].points[3]); worst = Math.max(worst, Math.hypot(...miss) * w); shift = add(shift, mul(miss, w * .6)); });
      if (weights[4] > 0) { const miss = sub(thumb, H.thumb[3]); worst = Math.max(worst, Math.hypot(...miss) * weights[4]); shift = add(shift, mul(miss, weights[4] * .6)); }
      const lift = Math.min(.030 - lifted, WH.backBend(H.fingers, Z)); lifted += lift; shift = add(shift, mul(Z, lift));
      if (worst < .0008 && lift < .0004) break;
      H = hand(side, add(H.wrist, shift), Y, Z, targets, thumb, hint);
    }
    return H;
  }
  // Half-closed hand around a bar: fist(side, centre of the grip, axis towards the thumb, back of the hand).
  // Seen along the bar, each finger closes as far round it as it can without passing through; the grip
  // is the same wherever the bar is, so it is found once for each thickness.
  function wrap(root, L, hint, c, x, r, from, to) {
    let best = null;
    for (let i = 0; i <= 28; i++) {
      const w = wrapAt(root, L, hint, c, x, r, to + (from - to) * i / 28);
      if (!best || w.cost < best.cost - 2e-4) best = w;
      if (w.cost < 3e-4) break;
    }
    return best.tip;
  }
  function wrapAt(root, L, hint, c, x, r, q) {
    const away = r + .0072, tip = [x, c[1] + Math.cos(q) * away, c[2] + Math.sin(q) * away], f = WH.solveFinger(root, tip, L, hint, 24), pts = f.points; let clear = 1;
    for (let j = 0; j < 3; j++) for (let k = 0; k <= 6; k++) { const p = lerp(pts[j], pts[j + 1], k / 6); clear = Math.min(clear, Math.hypot(p[1] - c[1], p[2] - c[2])); }
    const miss = Math.hypot(...sub(pts[3], tip));
    return { tip, cost: Math.max(0, away - .0012 - clear) + miss * 2 };
  }
  const grips = new Map();
  function gripOf(r) {
    const key = r.toFixed(4); if (grips.has(key)) return grips.get(key);
    const c = [0, .066, -(.026 + r * .5)], D = Math.PI / 180, X = [.024, .007, -.010, -.027];
    // The four fingers close side by side: one angle for all, the shorter ones a little less far round.
    let tips = null, least = 9;
    for (let q = -115; q <= 0; q += 4) {
      const all = X.map((x, i) => wrapAt(WH.ROOT[i], WH.FINGER_LEN[i], [0, 0, 1], c, x + .002, r, (q + [5, 0, 4, 14][i]) * D)), cost = all.reduce((s, w) => s + w.cost, 0) + (q + 115) * 1e-5;
      if (cost < least) { least = cost; tips = all.map(w => w.tip); }
    }
    const g = { tips, thumb: wrap(WH.ROOT[4], WH.THUMB_LEN, [.5, 0, .6], c, .036, r, -180 * D, -80 * D) }; grips.set(key, g); return g;
  }
  function fist(side, centre, axis, back, r = .012) {
    const X = unit(axis), Z = ortho(back, X), Y = mul(cross(Z, X), side); // so that X = side * Y x Z
    const wrist = add(centre, add(mul(Y, -.066), add(mul(X, -.002), mul(Z, .026 + r * .5)))), at = frame(side, wrist, Y, Z), g = gripOf(r);
    return hand(side, wrist, Y, Z, g.tips.map(at), at(g.thumb), add(mul(X, .5), mul(Z, .6)));
  }
  // A hand lying palm down, relaxed: wrist at p.
  function rest(side, p, Y = [side * .25, -.18, -.95]) {
    const y = unit(Y), z = ortho([0, 1, 0], y), at = frame(side, p, y, z);
    return hand(side, p, y, z, [[.026, .140, -.022], [.008, .150, -.022], [-.011, .144, -.022], [-.030, .126, -.022]].map(at), at([.056, .072, -.022]));
  }
  // Where a hand is between the places it plays from: list [{ t, p }], moving no earlier than it must.
  function track(list, t, reach = .9) {
    const k = indexAt(list, t), a = list[Math.max(0, k)], b = list[k + 1]; if (!a) return null; if (k < 0 || !b) return a.p;
    const d = Math.hypot(...sub(b.p, a.p)), gap = b.t - a.t, move = Math.min(.10 + d * reach, gap * .85), u = smooth((t - b.t + move) / move);
    return add(lerp(a.p, b.p, u), [0, Math.sin(Math.PI * u) * Math.min(.03, d * .12), 0]);
  }
  const SHOULDER = { L: [0.180, 1.39, -0.015], R: [-0.180, 1.39, -0.015] };
  // The collar bone gives a little when a hand is far away.
  function arm(side, wrist, hint, shoulder = side > 0 ? SHOULDER.R : SHOULDER.L) {
    const v = sub(wrist, shoulder), d = Math.hypot(...v), give = Math.min(.135, Math.max(0, d - .520));
    return WH.solveArm(give ? add(shoulder, mul(v, give / d)) : shoulder, wrist, hint || [side * -1, -.6, .2]);
  }

  // ---- Notes -------------------------------------------------------------------
  function indexAt(list, t, key = 't') { let lo = 0, hi = list.length; while (lo < hi) { const m = (lo + hi) >> 1; if (list[m][key] <= t) lo = m + 1; else hi = m; } return lo - 1; }
  // Notes that start together: [{ t, end, pitches, notes }]
  function onsets(notes, slack = .03) {
    const out = [];
    for (const n of notes) { const last = out.at(-1); if (last && n[0] - last.t < slack) { last.pitches.push(n[2]); last.notes.push(n); last.end = Math.max(last.end, n[0] + n[1]); } else out.push({ t: n[0], end: n[0] + n[1], pitches: [n[2]], notes: [n], v: n[3] / 127 }); }
    return out;
  }

  // ---- Shapes ------------------------------------------------------------------
  const memo = new Map();
  const once = (key, make) => { if (!memo.has(key)) memo.set(key, make()); return memo.get(key); };
  const loft = (xs, rings) => window.StringHeads.loft(xs, rings);
  // Surface turned about +Y from [radius, height] pairs.
  function lathe(profile, sides = 40) {
    const n = profile.length, data = [], v = (i, j) => {
      const a = j / sides * Math.PI * 2, p = profile[Math.max(0, i - 1)], q = profile[Math.min(n - 1, i + 1)], nr = q[1] - p[1], ny = p[0] - q[0], l = Math.hypot(nr, ny) || 1;
      data.push(profile[i][0] * Math.cos(a), profile[i][1], profile[i][0] * Math.sin(a), nr / l * Math.cos(a), ny / l, nr / l * Math.sin(a));
    };
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]) v(a, b);
    return new Float32Array(data);
  }
  // A frame whose V runs from a to b (for lathe meshes), scaled by k across.
  function along(a, b, k = 1, length = 1) { const V = unit(sub(b, a)); let U = cross(V, [0, 0, 1]); if (Math.hypot(...U) < 1e-3) U = [1, 0, 0]; U = unit(U); const W = cross(U, V); return { U: mul(U, k), V: mul(V, length), W: mul(W, k), O: a }; }
  const mesh = (R, data, color, F, metal = 0) => R.mesh?.(data, color, F, metal);

  function register(kind, engine) { engines.set(kind, engine); }
  // The fallback used by ensemble-model.js and the solo adapters.
  return { register, engine: k => engines.get(k), has: k => engines.has(k), DROP, settle, draw, turned, turnFrame, inFrame, sit, hand, frame, reachHand, fist, rest, track, arm, SHOULDER, ortho, indexAt, onsets, once, loft, lathe, along, mesh, ebony, suit };
})();
