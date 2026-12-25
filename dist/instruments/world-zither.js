'use strict';
/* Plucked strings without a neck to stop: koto, guzheng and gayageum lie across the
 * player's front, their strings along X (the lowest farthest away); the kora stands
 * against the player with two ranks of strings. The right hand plucks near the fixed
 * bridge; the left presses the strings beyond the movable bridges and joins in when a
 * chord is wider than one hand. */
(() => {
  const W = window.World, K = window.Kin, { add, sub, mul, dot, cross, unit, clamp, lerp, smooth } = K;
  const gut = [.90, .84, .66], white = [.92, .90, .84], ebony = [.045, .035, .032], gold = [.76, .60, .28];
  // near/far: z of the first and last string; right: x of the fixed bridge; slope: how far the left end sinks.
  const SPECS = {
    koto: { strings: 13, posture: 'kneel', y: .985, near: -.300, far: -.505, pitch: .30, right: -.420, length: 1.52, slope: 0, wood: [.40, .20, .085], arch: .030, wide: .125, deep: .046, bridges: [.115, .74], bridge: .050, stand: 'low', picks: white },
    guzheng: { strings: 21, posture: 'chair', y: 1.045, near: -.275, far: -.560, pitch: .12, right: -.430, length: 1.40, slope: 0, wood: [.13, .055, .035], arch: .028, wide: .170, deep: .060, bridges: [.10, .80], bridge: .046, stand: 'trestle', picks: [.55, .33, .12], legs: { spread: .12 } },
    gayageum: { strings: 12, posture: 'cross', y: 1.078, near: -.255, far: -.425, right: -.330, length: 1.28, slope: .060, wood: [.52, .30, .13], arch: .026, wide: .110, deep: .040, bridges: [.13, .72], bridge: .052, stand: 'none', left: true },
  };
  const stringZ = (S, i) => S.near + (S.far - S.near) * (S.strings - 1 - i) / (S.strings - 1); // string 0 is the lowest
  const topY = (S, x, z) => { const c = (S.near + S.far) / 2, u = (z - c) / S.wide; return S.y - S.arch * u * u - S.slope * (x - S.right) / S.length; };
  const bridgeX = (S, i) => S.right + S.length * (S.bridges[0] + (S.bridges[1] - S.bridges[0]) * Math.pow(1 - i / (S.strings - 1), 1.25));
  function stringAt(S, i, x) { // height of the string over the board
    const z = stringZ(S, i), bx = bridgeX(S, i), end = S.right + S.length - .06, h = x <= bx ? .012 + (S.bridge - .012) * (x - S.right) / (bx - S.right) : S.bridge * clamp((end - x) / (end - bx), 0, 1) + .004;
    return [x, topY(S, x, z) + h, z];
  }
  /* Both hands lie level over the strings with arched fingers. NAT: where relaxed fingertips are
   * in the hand (index..little, thumb); events keep the place of the wrist, chosen so that the
   * playing digits meet their strings close to there. */
  const PLUCK = .105, LEFT_PLUCK = .46, NAT = [[.029, .110, -.052], [.010, .119, -.055], [-.0095, .115, -.054], [-.029, .100, -.047], [.045, .064, -.060]];
  // The hand's axes for a wrist at x: the left hand turns outwards with the forearm; pitch is how far the hands sink on a low instrument.
  function axes(spec, side, x) { const yaw = side > 0 ? .36 : -.32 + .50 * clamp((x - .12) / .36, 0, 1), Y = unit([yaw, -.03 - (spec.pitch || 0), -.95]); return { Y, Z: W.ortho([0, 1, 0], Y) }; }
  const natural = (spec, i) => (i < 4 ? add(NAT[i], [0, 0, (spec.pitch || 0) * .040]) : NAT[4]);
  const inHand = (spec, side, wrist, p) => { const { Y, Z } = axes(spec, side, wrist[0]); return W.frame(side, wrist, Y, Z)(p); };
  function under(spec, side, p, digit) { let w = p; for (let i = 0; i < 4; i++) w = add(w, sub(p, inHand(spec, side, w, natural(spec, digit)))); return w; }
  const SPAN = .072; // from the string of the thumb to that of the farthest finger
  // digits for a chord, nearest string first, and the wrist that serves them
  const digitsFor = (list, spec, single = 4) => (list.length === 1 ? [single] : list.length === 2 ? [4, stringZ(spec, list[0].s) - stringZ(spec, list[1].s) > .034 ? 1 : 0] : [4, 0, 1]);
  function serve(spec, side, notes) { // -> where the wrist is; each finger meets its string straight before the knuckle
    const w = notes.map(n => under(spec, side, n.p, n.finger)); let wrist = w.map(v => mul(v, 1 / w.length)).reduce(add);
    if (notes.length === 1 && notes[0].finger === 0) wrist = add(wrist, [0, 0, -.026]); // a lone index finger bends towards the thumb's string
    // A finger never has to fold back behind its own knuckle.
    const { Y } = axes(spec, side, wrist[0]), back = Math.max(0, ...notes.filter(n => n.finger < 4).map(n => { return .086 - (wrist[2] - n.p[2]) / -Y[2] + .3 * Math.abs(Y[0]) * .02; }));
    wrist = add(wrist, [0, 0, back]);
    for (const n of notes) { const q = natural(spec, n.finger), a = inHand(spec, side, wrist, q), b = inHand(spec, side, wrist, add(q, [0, -.02, 0])), x = a[0] + (b[0] - a[0]) * (n.p[2] - a[2]) / (b[2] - a[2]); n.p = stringAt(spec, n.s, x); }
    return wrist;
  }
  // The wrist rises a little where the strings near the bridges are higher than the one that is played.
  const clear = (spec, side, wrist) => add(wrist, [0, clamp(Math.max(...[0, 1, 2, 3].map(i => { const p = inHand(spec, side, wrist, natural(spec, i)); return overStrings(spec, p, .010)[1] - p[1]; })), 0, .012), 0]);
  function tune(spec, song) { // a string for each pitch the piece uses most; the others are pressed up from the string below
    if (song.tuning) return song.tuning.slice().sort((a, b) => a - b);
    const count = new Map(); for (const n of song.notes) count.set(n[2], (count.get(n[2]) || 0) + 1);
    let list = [...count.keys()].sort((a, b) => a - b);
    while (list.length > spec.strings) { let drop = 1; for (let i = 1; i < list.length; i++) if (list[i] - list[i - 1] <= 3 && (count.get(list[i]) < count.get(list[drop]) || list[drop] - list[drop - 1] > 3)) drop = i; list.splice(drop, 1); }
    return list;
  }
  function plan(spec, song) {
    const open = tune(spec, song), base = Math.max(0, Math.floor((spec.strings - open.length) / 2)), R = [], Lh = [], press = [];
    const place = p => { let i = open.length - 1; while (i > 0 && open[i] > p) i--; return { s: i + base, bend: p - open[i] }; };
    const events = W.onsets(song.notes);
    let last = -1;
    for (const e of events) {
      const at = e.pitches.map(place).sort((a, b) => b.s - a.s).filter((x, i, l) => !i || x.s !== l[i - 1].s), top = at[0], mine = [], other = [], z = x => stringZ(spec, x.s);
      for (const x of at) (mine.length < 3 && z(top) - z(x) < SPAN ? mine : other).push(x);
      // One string: the thumb, or the index finger when the same string repeats quickly; two: thumb and a finger.
      const digits = digitsFor(mine, spec, last === 4 && R.length && e.t - R.at(-1).t < .17 ? 0 : 4);
      last = digits[0]; const hit = (list, x0, f) => list.map((x, i) => ({ finger: f[i], s: x.s, p: stringAt(spec, x.s, x0) }));
      const r = hit(mine, spec.right + PLUCK, digits); R.push({ t: e.t, end: e.end, p: serve(spec, 1, r), notes: r });
      if (other.length) { const use = other.slice(0, 3).filter(x => z(other[0]) - z(x) < SPAN), l = hit(use, spec.right + LEFT_PLUCK, digitsFor(use, spec, 0)); Lh.push({ t: e.t, end: e.end, pluck: true, p: serve(spec, -1, l), notes: l }); }
      else if (bridgeX(spec, top.s) < .40) { const x0 = Math.min(bridgeX(spec, top.s) + .16, .50), // as far as the arm goes
         len = e.end - e.t, on = stringAt(spec, top.s, x0); Lh.push({ t: e.t, end: e.end, p: clear(spec, -1, under(spec, -1, on, 1)), on, s: top.s, bend: top.bend, vibrato: len > .7 && !top.bend, soft: true }); }
      press.push({ t: e.t, end: e.end, strings: at.map(x => x.s) });
    }
    // The left hand does not run after every note of a fast passage: it follows the ones it presses or that last.
    const plucks = Lh.filter(e => e.pluck), busy = e => plucks.some(q => Math.abs(q.t - e.t) < (e.bend ? .3 : .55)), left = []; if (!Lh.length) { const on = stringAt(spec, spec.strings >> 1, .24); Lh.push({ t: 0, end: 0, p: clear(spec, -1, under(spec, -1, on, 1)) }); } for (const e of Lh) { if (!e.pluck && busy(e)) continue; const q = left.at(-1); if (e.pluck || e.bend || e.vibrato || !q || e.t - q.t > .6) left.push(e); }
    return { spec, song, open, base, right: R, left, press };
  }
  const flick = (p, up, back) => add(p, add([0, up, 0], [0, 0, back]));
  function pluckTargets(list, t, at, hover, spec) { // where each digit of a plucking hand is
    const k = W.indexAt(list, t), out = hover.slice(), w = [0, 0, 0, 0, 0];
    for (const [e, coming] of [[list[k], false], [list[k + 1], true]]) if (e?.notes) for (const n of e.notes) {
      const thumb = n.finger === 4, dir = thumb ? -.010 : .012; // the thumb pushes away from the player, the fingers pull towards them
      let p, u;
      if (coming) { const gap = e.t - (list[k]?.t ?? e.t - 1), lead = Math.min(.09, gap * .55); u = smooth((t - e.t + lead) / lead); p = n.p; }
      else { const age = t - e.t; u = age < .03 ? 1 : 1 - smooth((age - .03) / .12); p = lerp(n.p, flick(n.p, .010, dir), Math.min(1, age / .03)); }
      u *= 1 - smooth((Math.hypot(n.p[0] - hover[n.finger][0], n.p[2] - hover[n.finger][2]) - .040) / .030);
      if (u > w[n.finger]) { w[n.finger] = u; out[n.finger] = lerp(hover[n.finger], p, u); }
    }
    return { targets: out, w };
  }
  function overStrings(spec, p, gap) { // the same place, as high above the strings as asked
    const u = clamp((spec.near - p[2]) / (spec.near - spec.far), 0, 1) * (spec.strings - 1), i = Math.min(spec.strings - 2, Math.floor(spec.strings - 1 - u)), f = clamp(spec.strings - 1 - u - i, 0, 1);
    return [p[0], lerp(stringAt(spec, i, p[0]), stringAt(spec, i + 1, p[0]), f)[1] + gap, p[2]];
  }
  const IDLE = [.012, .012, .013, .015, .010];
  function stateAt(P, t) {
    const { spec } = P, wr = W.track(P.right, t), wl = W.track(P.left, t);
    const hands = [[1, wr, P.right], [-1, wl, P.left]].map(([side, wrist, list]) => {
      const { Y, Z } = axes(spec, side, wrist[0]), at = W.frame(side, wrist, Y, Z), hover = NAT.map((_, i) => overStrings(spec, at(natural(spec, i)), IDLE[i])), q = pluckTargets(list, t, at, hover, spec);
      if (side < 0) { // index, middle and ring finger side by side on the string beyond the bridge
        const k = W.indexAt(list, t); for (const [e, coming] of [[list[Math.max(0, k)], k < 0], [list[k + 1], true]]) {
          if (!e?.on) continue; const age = t - e.t, u = coming ? smooth((age + .10) / .10) : (list[k + 1] ? smooth((list[k + 1].t - t) / .10) : 1), held = e.bend || e.vibrato ? smooth(age / .06) * (1 - smooth((t - e.end) / .12)) : 0;
          const deep = e.bend ? .011 * Math.min(1.4, e.bend * .6) * held : e.vibrato ? .0030 * (1 + Math.sin((age - .2) * 34)) * smooth((age - .2) / .2) * held : 0;
          const near = 1 - smooth((Math.hypot(q.targets[1][0] - e.on[0], q.targets[1][2] - e.on[2]) - .015) / .030); // not before the hand is there
          for (const i of [0, 1, 2]) q.targets[i] = lerp(q.targets[i], [q.targets[i][0], e.on[1] + .003 - deep + (1 - held) * .005, e.on[2]], u * near);
        }
      }
      const X = mul(cross(Y, Z), side), tips = q.targets.slice(0, 4).map((p, i) => { // no finger leaves its lane or folds behind its knuckle
        const d = sub(p, wrist), n = natural(spec, i); return at([clamp(dot(d, X), n[0] - .012, n[0] + .012), Math.max(dot(d, Y), n[1] - .028), Math.min(dot(d, Z), n[2] + .016)]);
      });
      return W.reachHand(side, wrist, Y, Z, tips, q.w.map(v => v * .8), q.targets[4], [side * .6, .5, 0], 4);
    }), [handR, handL] = hands, pr = inHand(spec, 1, wr, NAT[4]);
    const S = { kind: spec.kind, time: t, handL, handR, armL: W.arm(-1, handL.wrist, [.85, -.75, .25]), armR: W.arm(1, handR.wrist, [-.85, -.75, .25]), plan: P };
    const k = W.indexAt(P.press, t), hot = P.press[k]; S.hot = hot && t < hot.end + .25 ? hot.strings : []; S.struck = hot?.t || 0;
    S.head = { pos: [0, 1.578, -.050], pitch: .34, yaw: Math.PI + clamp(-pr[0] * -.10, -.1, .1), roll: 0 };
    S.cameraSubjects = { body: [spec.right + .45, spec.y, (spec.near + spec.far) / 2], strings: pr };
    return W.settle(S, { posture: spec.posture, legs: spec.legs, time: t, sway: false });
  }
  function drawBoard(kind) {
    return (R, S) => {
      const { spec, base, open } = S.plan, x0 = spec.right - .085, x1 = spec.right + spec.length + .060, c = (spec.near + spec.far) / 2, floor = S.drop;
      const board = W.once('zither:' + kind, () => { const xs = Array.from({ length: 13 }, (_, i) => x0 + (x1 - x0) * i / 12); return W.loft(xs, xs.map((x, k) => { const w = spec.wide * (k ? 1 : .97), n = 12, ring = Array.from({ length: n + 1 }, (_, j) => { const u = 1 - 2 * j / n; return [topY(spec, x, c + u * spec.wide), c + u * w]; }); return [...ring, [topY(spec, x, c) - spec.deep - spec.arch, c - w], [topY(spec, x, c) - spec.deep - spec.arch, c + w]]; })); });
      const O = [0, 0, 0], F = { U: [1, 0, 0], V: [0, 1, 0], W: [0, 0, 1], O }; W.mesh(R, board, spec.wood, F, .25);
      const slab = (x, w, color, h = .006) => { let last = null; for (let j = 0; j <= 8; j++) { const z = c + (1 - j / 4) * spec.wide * .97, p = [x, topY(spec, x, z) + h, z]; if (last) R.segment(last, p, w, color, 'column', .15); last = p; } };
      slab(spec.right, .0045, white, .008); slab(spec.right + spec.length - .055, .0050, white, .004); slab(x0 + .012, .006, mul(spec.wood, .6), .001); slab(x1 - .012, .006, mul(spec.wood, .6), .001);
      for (let i = 0; i < spec.strings; i++) {
        const live = S.hot.includes(i), bx = bridgeX(spec, i), b = stringAt(spec, i, bx), a = stringAt(spec, i, spec.right), e = stringAt(spec, i, spec.right + spec.length - .055), wob = live ? .0014 * Math.sin(S.time * 170 + i) * Math.exp(-(S.time - S.struck) * 2.2) : 0, color = kind === 'guzheng' && (i % 5 === 0) ? [.16, .42, .22] : gut, g = .00085;
        if (wob) { const m = add(lerp(a, b, .45), [0, wob, 0]); R.bone(a, m, g, color, .3); R.bone(m, b, g, color, .3); } else R.bone(a, b, g, color, .3); R.bone(b, e, g, color, .3); R.bone(a, [spec.right - .05, topY(spec, spec.right - .05, a[2]) + .001, a[2]], g, color, .3);
        const g0 = topY(spec, bx, b[2]); R.segment([bx, g0, b[2] + .016], [bx, b[1] - .003, b[2]], .0030, kind === 'gayageum' ? [.55, .33, .14] : white, 'column'); R.segment([bx, g0, b[2] - .016], [bx, b[1] - .003, b[2]], .0030, kind === 'gayageum' ? [.55, .33, .14] : white, 'column'); R.ball([bx, b[1] - .003, b[2]], [.0048, .0040, .0036], kind === 'gayageum' ? [.55, .33, .14] : white);
      }
      const under = x => topY(spec, x, c) - spec.deep - spec.arch;
      if (spec.stand === 'low') for (const x of [x0 + .115, x1 - .25]) for (const s of [-1, 1]) R.segment([x, under(x), c + s * .085], [x, floor, c + s * .105], .013, ebony, 'column', .2);
      if (spec.stand === 'low') for (const x of [x0 + .115, x1 - .25]) R.box([x, under(x) - .015, c], [.036, .030, .245], ebony, .2);
      if (spec.stand === 'trestle') for (const x of [x0 + .15, x1 - .26]) { for (const s of [-1, 1]) R.segment([x, under(x), c + s * .11], [x, floor + .01, c - s * .15], .014, ebony, 'column', .2); R.box([x, under(x) - .012, c], [.04, .024, .33], ebony, .2); R.box([x, floor + .012, c], [.05, .024, .40], ebony, .2); }
      if (spec.stand === 'none') R.piece('cushion', [x1 - .10, (under(x1 - .1) + floor) / 2, c], [.06, (under(x1 - .1) - floor) / 2, .10], [.35, .10, .12]);
      if (spec.picks) for (const f of [S.handR.thumb, ...S.handR.fingers.slice(0, 2).map(x => x.points)]) { const e = f[3], v = unit(sub(e, f[2])); R.segment(add(e, mul(v, -.012)), add(e, mul(v, .0015)), .0080, spec.picks, 'fingertip', .15); }
    };
  }
  const DRESS = { koto: { female: true, attire: { style: 'kimono', accent: [.70, .56, .22], trim: [.20, .34, .24], gown: [.35, .085, .145], top: [.35, .085, .145], trousers: [.35, .085, .145] } }, guzheng: { female: true, attire: { style: 'qipao', gown: [.17, .33, .30] } }, gayageum: { female: true, attire: { style: 'hanbok', trim: [.52, .10, .16], gown: [.72, .48, .52], top: [.75, .66, .42], trousers: [.62, .16, .22] } } };
  for (const kind in SPECS) {
    const spec = SPECS[kind]; spec.kind = kind; const paint = drawBoard(kind);
    W.register(kind, { spec, range: kind === 'guzheng' ? [38, 86] : kind === 'koto' ? [48, 81] : [43, 75], pitches: { koto: [50, 55, 57, 58, 62, 63, 67, 69, 70, 74, 75, 79], guzheng: [50, 52, 54, 57, 59, 62, 64, 66, 69, 71, 74, 76, 78], gayageum: [43, 48, 50, 55, 57, 60, 62, 65, 67, 69, 72, 74] }[kind], plan: song => plan(spec, song), stateAt, draw: (R, S, opts) => W.draw(R, S, opts, { ...DRESS[kind], instrument: paint }) });
  }

  // ---- Kora --------------------------------------------------------------------
  const G = { face: [0, 1.070, -.285], r: .205, posts: .066, grip: [1.262, -.236] };
  const koraString = (side, i) => { // i = 0 the lowest; thumbs reach the strings nearest the player
    const u = i / 10, b = [side * .022, 1.050 + .0 * i, -.150 - u * .105], top = [side * .010, 1.38 + u * .40, -.315 + u * .012];
    const y = 1.262, v = (y - b[1]) / (top[1] - b[1]); return { bridge: b, top, pluck: lerp(b, top, v) };
  };
  function planKora(song) {
    const pitches = [...new Set(song.notes.map(n => n[2]))].sort((a, b) => a - b), at = new Map();
    // The scale runs from side to side, as on the instrument; the four lowest strings lie on the left.
    const count = [0, 0]; pitches.forEach((p, i) => { const h = i < 4 && pitches.length > 14 ? 0 : i % 2; at.set(p, { h, i: count[h]++ }); });
    const lift = count.map(n => Math.max(0, Math.floor((11 - n) / 2))); for (const v of at.values()) v.i = Math.min(10, v.i + lift[v.h]);
    const digits = [[[], []], [[], []]]; // hand -> [thumb, index]
    for (const e of W.onsets(song.notes)) for (const p of e.pitches) { const v = at.get(p); let d = v.i < 6 ? 0 : 1; if (digits[v.h][d].at(-1)?.t > e.t - .09) d = 1 - d; if (digits[v.h][d].at(-1)?.t > e.t - .05) continue; digits[v.h][d].push({ t: e.t, end: e.end, i: v.i }); }
    return { song, digits };
  }
  function koraAt(P, t) {
    const hot = [], build = (h) => { // h: 0 left, 1 right
      const side = h ? 1 : -1, x = side * -1, axis = unit([0, .96, .26]), back = unit([x, .05, -.25]), centre = [x * G.posts, G.grip[0], G.grip[1]];
      const F = W.fist(side, centre, axis, back, .0125), [X, Y, Z] = F.basis, at = W.frame(side, F.wrist, Y, Z);
      const rests = [at([.050, .070, -.056]), at([.031, .098, -.062])], w = [0, 0];
      const tips = rests.map((rest, d) => {
        const list = P.digits[h][d], k = W.indexAt(list, t), a = list[k], b = list[k + 1], on = e => koraString(x, e.i).pluck; let p = rest;
        if (a) { const age = t - a.t, away = add(on(a), [x * -.008, .004, d ? .010 : -.010]); if (t < a.end + .2) hot.push([x, a.i, a.t]); if (age < .03) { p = lerp(on(a), away, age / .03); w[d] = 1; } else if (age < .16) { p = lerp(away, rest, smooth((age - .03) / .13)); w[d] = 1 - smooth((age - .03) / .13); } }
        if (b) { const lead = Math.min(.09, (b.t - (a?.t ?? b.t - 1)) * .6); if (t > b.t - lead) { const u = smooth((t - b.t + lead) / lead); p = lerp(p, on(b), u); w[d] = Math.max(w[d], u); } }
        return p;
      });
      // The index finger keeps its lane and reaches ahead of its knuckle.
      const d = sub(tips[1], F.wrist); tips[1] = at([clamp(dot(d, X), .018, .044), Math.max(dot(d, Y), .090), Math.min(dot(d, Z), -.020)]);
      const hold = F.fingers.map(f => f.points[3]); return W.reachHand(side, F.wrist, Y, Z, [tips[1], hold[1], hold[2], hold[3]], [w[1] * .7, 0, 0, 0, w[0] * .7], tips[0], add(mul(X, .5), mul(Z, .5)), 4);
    };
    const handL = build(0), handR = build(1), S = { kind: 'kora', time: t, handL, handR, armL: W.arm(-1, handL.wrist, [.8, -.9, .5]), armR: W.arm(1, handR.wrist, [-.8, -.9, .5]), hot, plan: P };
    S.head = { pos: [0, 1.584, -.036], pitch: .24, yaw: Math.PI + .12, roll: .02 }; S.cameraSubjects = { body: [0, 1.10, -.38], strings: [0, 1.25, -.22] };
    return W.settle(S, { posture: 'chair', legs: { spread: .20 }, time: t });
  }
  function drawKora(R, S) {
    const wood = [.42, .17, .06], calabash = [.70, .44, .17], hide = [.86, .76, .58], f = G.face;
    const gourd = W.once('kora', () => W.lathe([[.0, 0], [.06, .004], [.12, .022], [.165, .055], [.195, .105], [.205, .155], [.203, .185]].map(([r, h]) => [r, h])));
    W.mesh(R, gourd, calabash, { U: [1, 0, 0], V: [0, -.10, .995], W: [0, -.995, -.10], O: add(f, [0, .0185, -.1845]) }, .3);
    R.segment(add(f, [0, 0, -.006]), add(f, [0, 0, .004]), G.r + .002, hide, 'column', .05);
    for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283; R.ball(add(f, [Math.cos(a) * .200, Math.sin(a) * .200, .002]), [.0050, .0050, .0040], gold, .9); }
    R.segment([0, .800, -.285], [0, 1.900, -.330], .0155, wood, 'column', .25);
    for (const s of [-1, 1]) { R.segment([s * G.posts, .900, -.270], [s * G.posts, 1.350, -.222], .0085, wood, 'column', .2); R.segment([s * .135, .93, -.276], [s * -.135, .93, -.276], .006, wood, 'column'); }
    R.oriented('box', [0, 1.045, -.215], [.026, .020, .150], [.52, .26, .10], .1, [1, 0, 0], [0, 1, 0], [0, 0, 1]);
    for (const s of [-1, 1]) for (let i = 0; i < 11; i++) {
      const q = koraString(s, i), live = S.hot.find(h => h[0] === s && h[1] === i), w = live ? .0014 * Math.sin(S.time * 160 + i) * Math.exp(-(S.time - live[2]) * 2.4) : 0, m = add(q.pluck, [w, 0, 0]);
      R.bone(q.bridge, m, .0008, i % 4 ? white : [.70, .14, .10]); R.bone(m, q.top, .0008, i % 4 ? white : [.70, .14, .10]); R.bone(q.bridge, [0, .880, -.268], .0007, white); if (s > 0) for (const o of [-.004, .004]) R.segment(add(q.top, [-.010, o, 0]), add(q.top, [-.010, o + .003, 0]), .0185, [.36, .20, .10], 'column');
    }
  }
  W.register('kora', { pitches: [41, 48, 50, 52, 53, 55, 57, 58, 60, 62, 64, 65, 67, 69, 70, 72, 74, 76, 77, 79, 81], range: [41, 81], plan: planKora, stateAt: koraAt, draw: (R, S, opts) => W.draw(R, S, opts, { attire: { style: 'tunic', trim: [.82, .66, .28], top: [.18, .30, .50], trousers: [.18, .30, .50], open: [.80, .66, .32] }, instrument: drawKora }) });
})();
