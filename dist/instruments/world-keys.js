'use strict';
/* Harpsichord, pipe organ with pedals, celesta and accordion. The hands are those of the
 * keyboard engine (keys-model.js) on another keyboard; note voices (n[4]): 1 right hand,
 * 2 left hand, 3 pedals, otherwise split at middle C. */
(() => {
  const W = window.World, K = window.Kin, { add, sub, mul, dot, cross, unit, clamp, lerp, smooth } = K;
  const ivory = [.90, .87, .79], ebony = [.030, .028, .030], gold = [.78, .61, .27], tin = [.72, .74, .77];
  const isBlack = m => [1, 3, 6, 8, 10].includes(m % 12), white = m => Math.floor(m / 12) * 7 + [0, .5, 1, 1.5, 2, 3, 3.5, 4, 4.5, 5, 5.5, 6][m % 12];
  const KEY = { WHITE: .0235, BLACK: .0125, LENGTH: .135, BLACK_LENGTH: .085, BLACK_TOP: .011 };
  const DROP = W.DROP.chair, TOP = .725, NEAR = -.300; // key tops over the floor; the player's edge of the keys
  const SPECS = {
    harpsichord: { low: 29, high: 89, centre: 59, naturals: ebony, sharps: ivory },
    organ: { low: 36, high: 96, centre: 64, naturals: ivory, sharps: ebony, pedals: [36, 67] },
    celesta: { low: 60, high: 108, centre: 81, naturals: ivory, sharps: ebony },
  };
  const engines = {}, engineOf = k => engines[k] ||= window.makeKeysEngine({ ...KEY, middleC: (white(SPECS[k].centre) - white(60)) * KEY.WHITE, near: NEAR, top: TOP + DROP });
  const keyX = (k, m) => (white(SPECS[k].centre) - white(m)) * KEY.WHITE;
  function plan(kind, song) {
    const sp = SPECS[kind], manual = song.notes.filter(n => n[4] !== 3).map(n => [n[0], n[1], n[2], n[3], 0, n[4]]), P = engineOf(kind).plan({ notes: manual });
    const pedal = song.notes.filter(n => n[4] === 3).map(n => ({ t: n[0], end: n[0] + n[1], m: n[2] })), feet = [[], []]; // left, right
    let last = 0; for (const n of pedal) { const x = pedalX(n.m), f = x > .16 ? 0 : x < -.16 ? 1 : 1 - last; last = f; feet[f].push({ ...n, p: [x, 0, 0] }); }
    return { kind, song, hands: P, pedal, feet };
  }
  const pedalX = m => (white(51) - white(m)) * .0410;
  function stateAt(P, t) {
    const E = engineOf(P.kind), H = E.handsAt(P.hands, t), S = { kind: P.kind, time: t, ...H, plan: P, pressed: E.pressed(P.hands, t) };
    S.armL = W.arm(-1, H.handL.wrist, [.9, -.8, .3]); S.armR = W.arm(1, H.handR.wrist, [-.9, -.8, .3]);
    S.head = { pos: [0, 1.585, -.030], pitch: .20, yaw: Math.PI, roll: 0 };
    S.cameraSubjects = { keys: [0, TOP + DROP, NEAR - .06], body: SPECS[P.kind].pedals ? [0, DROP + .10, -.24] : [0, TOP + DROP, NEAR - .06] };
    if (SPECS[P.kind].pedals) { S.down = P.pedal.filter(n => t >= n.t && t < n.end).map(n => n.m); S.feet = P.feet.map((list, i) => { const rest = i ? -.13 : .13, p = list.length ? W.track(list, t, 1.1) : [rest, 0, 0], k = W.indexAt(list, t), on = list[k] && t < list[k].end; return { x: p[0], y: on ? 0 : .022 }; }); }
    const lean = clamp((H.handL.wrist[0] + H.handR.wrist[0]) * .12, -.05, .05);
    return W.settle(S, { posture: 'chair', time: t, sway: false, shift: null, lean });
  }
  function keyboard(R, S, kind, y = TOP, near = NEAR, live = true, naturals, sharps) {
    const sp = SPECS[kind], down = m => (live ? Math.max(S.pressed[0]?.get(m) || 0, S.pressed[1]?.get(m) || 0) : 0);
    for (let m = sp.low; m <= sp.high; m++) {
      const d = down(m), x = keyX(kind, m), dip = d * .006;
      if (isBlack(m)) R.box([x, y + .004 - dip, near - KEY.LENGTH + KEY.BLACK_LENGTH / 2], [KEY.BLACK, .014, KEY.BLACK_LENGTH], sharps || sp.sharps, .2); else R.box([x, y - .008 - dip, near - KEY.LENGTH / 2], [KEY.WHITE - .0013, .016, KEY.LENGTH], naturals || sp.naturals, .15);
    }
    return { left: keyX(kind, sp.low) + KEY.WHITE / 2, right: keyX(kind, sp.high) - KEY.WHITE / 2 };
  }
  const panel = (R, a, b, y0, y1, th, c, m = .1) => { const d = sub(b, a), l = Math.hypot(...d), U = mul(d, 1 / l); R.oriented('box', [(a[0] + b[0]) / 2, (y0 + y1) / 2, (a[2] + b[2]) / 2], [l + th * .9, y1 - y0, th], c, m, U, [0, 1, 0], cross(U, [0, 1, 0])); };
  const flat = (key, outline, y0, y1) => W.once(key, () => W.loft([y0, y1], [outline, outline].map(o => o.map(([x, z]) => [x, z]))));
  const UP = { U: [0, 1, 0], V: [1, 0, 0], W: [0, 0, 1], O: [0, 0, 0] };
  function harpsichord(R, S) {
    const green = [.075, .16, .125], inside = [.58, .19, .10], wood = [.44, .22, .09], L = .56, Rr = -.56, front = NEAR + .020, spine = -2.42, e = keyboard(R, S, 'harpsichord'), back = NEAR - KEY.LENGTH;
    keyboard(R, S, 'harpsichord', TOP + .062, NEAR - .112, false);
    // Outline: straight spine on the bass side, the bentside curving in on the treble side.
    const bent = []; for (let i = 0; i <= 14; i++) { const u = i / 14; bent.push([Rr + (L - .20 - Rr) * Math.pow(u, 1.0) * (.30 * u + .70 * u * u), -.72 + (spine + .72) * (1 - (1 - u) ** 1.25)]); }
    const outline = [[L, front], [L, spine], ...bent.slice().reverse(), [Rr, front]], y0 = .600, y1 = .850;
    for (let i = 0; i + 1 < outline.length; i++) { const a = outline[i], b = outline[i + 1]; panel(R, [a[0], 0, a[1]], [b[0], 0, b[1]], y0, y1, .014, green, .2); panel(R, [a[0], 0, a[1]], [b[0], 0, b[1]], y0 + .022, y0 + .028, .0158, gold, .7); panel(R, [a[0], 0, a[1]], [b[0], 0, b[1]], y1 - .028, y1 - .022, .0158, gold, .7); }
    const inner = [[L, back - .055], [L, spine], ...bent.slice().reverse(), [Rr, back - .055]]; // floor and soundboard
    W.mesh(R, flat('hpsi-bottom', outline, y0, y0 + .012), green, UP); W.mesh(R, flat('hpsi-board', inner, .790, .796), [.74, .53, .29], UP, .1);
    R.box([0, .790, back - .035], [1.10, .11, .016], wood, .2); R.box([0, .846, back - .045], [1.10, .012, .030], wood, .2); for (const x of [e.left + .030, e.right - .030]) R.box([x, TOP + .012, NEAR - .095], [.052, .075, .235], green, .2);
    R.box([0, TOP - .035, NEAR + .008], [1.11, .034, .018], wood, .2); R.box([0, TOP + .027, NEAR - .112 - .002], [1.02, .030, .010], wood, .2);
    // Strings, jack rail, nut and curved bridge.
    R.box([0, .845, back - .135], [1.09, .014, .042], inside, .2);
    let prev = null; for (let i = 0; i <= 20; i++) { const u = i / 20, x = -.50 + 1.0 * u, z = back - .30 - 1.42 * Math.pow(u, 1.75), p = [x, .806, z]; if (prev) R.segment(prev, p, .006, wood, 'column'); prev = p; }
    for (let m = 29; m <= 89; m += 1) { const u = (white(89) - white(m)) / (white(89) - white(29)), x = -.50 + u, z = back - .30 - 1.42 * Math.pow(u, 1.75), on = (S.pressed[0]?.get(m) || S.pressed[1]?.get(m)) ? .0009 * Math.sin(S.time * 200) : 0; R.bone([x, .818 + on, back - .06], [x, .814, z], .0007, m < 50 ? [.80, .60, .28] : [.80, .80, .78], .7); }
    const c = [-.02, .7975, -1.35]; R.segment([c[0], .797, c[2]], [c[0], .7985, c[2]], .050, [.12, .06, .03], 'column'); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; R.bone([c[0], .799, c[2]], [c[0] + Math.cos(a) * .048, .799, c[2] + Math.sin(a) * .048], .003, gold, .7); }
    // Lid, hinged on the spine, held by a stick on the bentside.
    const a = 1.02, V = [-Math.cos(a), Math.sin(a), 0], N = [Math.sin(a), Math.cos(a), 0], O = [L + .006, y1 + .004, 0], lid = [[0, -.52], [0, spine], ...bent.slice().reverse().map(([x, z]) => [L - x, z]), [L - Rr, -.52]];
    W.mesh(R, W.once('hpsi-lid', () => W.loft([0, .012], [lid, lid])), green, { U: N, V, W: [0, 0, 1], O }, .2); W.mesh(R, W.once('hpsi-lid-in', () => { const c = lid.map(([x, z]) => [x * .985 + .008, z + (z < -1.4 ? .012 : -.012)]); return W.loft([-.0015, 0], [c, c]); }), inside, { U: N, V, W: [0, 0, 1], O }, .1);
    R.segment([Rr + .02, y1, -.86], add(O, add(mul(V, .90), [0, 0, -.86])), .009, green, 'column', .2);
    for (const [x, z] of [[L - .06, -.42], [Rr + .06, -.42], [L - .06, -1.35], [-.12, -1.35], [L - .10, -2.24]]) { R.segment([x, 0, z], [x, y0, z], .024, green, 'column', .2); R.ball([x, .045, z], [.034, .040, .034], gold, .7); R.ball([x, .50, z], [.036, .030, .036], gold, .7); }
    R.box([0, .955, back - .10], [.46, .225, .010], wood, .2, .30); R.box([0, .960, back - .092], [.40, .19, .003], [.92, .90, .84], 0, .30); R.box([0, .845, back - .07], [.48, .014, .06], wood, .2);
  }
  function organ(R, S) {
    const oak = [.36, .19, .085], dark = [.24, .12, .055], e = keyboard(R, S, 'organ'); keyboard(R, S, 'organ', TOP + .072, NEAR - .122, false); keyboard(R, S, 'organ', TOP + .144, NEAR - .244, false);
    const w = 1.50, z = -.50; R.box([0, .52, z - .18], [w, 1.04, .30], oak, .15); R.box([0, TOP - .040, NEAR - .10], [w * .82, .045, .26], oak, .15);
    for (const s of [-1, 1]) { R.box([s * w * .5, .55, z + .02], [.045, 1.10, .62], oak, .15); R.box([s * .505, TOP + .085, NEAR - .20], [.055, .235, .40], dark, .15); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) R.segment([s * (.565 + c * .042), TOP + .02 + r * .055, NEAR - .315], [s * (.565 + c * .042), TOP + .02 + r * .055, NEAR - .280], .0125, ivory, 'column', .2); }
    R.box([0, 1.045, z - .10], [.62, .016, .20], oak, .1); R.box([0, 1.20, z - .17], [.52, .28, .012], dark, .1, .16); R.box([0, 1.205, z - .160], [.44, .24, .003], [.92, .90, .84], 0, .16);
    // Pedal board, and the bench over it.
    for (let m = 36; m <= 67; m++) { const on = S.down?.includes(m), x = pedalX(m), y = .050 - (on ? .018 : 0); if (isBlack(m)) R.box([x, y + .030, -.505], [.020, .040, .13], ebony, .2); else R.box([x, y, -.255], [.024, .022, .62], [.62, .40, .19], .15); }
    R.box([0, .015, -.25], [1.46, .03, .70], dark, .1); R.box([0, .480, .060], [.96, .035, .24], oak, .2); for (const s of [-1, 1]) R.box([s * .72, .235, .060], [.035, .47, .22], oak, .2); for (const s of [-1, 1]) R.box([s * .60, .470, .060], [.26, .025, .16], oak, .2);
    // The case and its front pipes stand behind the console.
    const cz = -1.62, H = 3.7; R.box([0, .62, cz], [3.3, 1.24, .70], oak, .12); R.box([0, 1.27, cz + .02], [3.42, .07, .78], dark, .15); R.box([0, 2.45, cz - .28], [3.2, 2.4, .10], [.10, .055, .035]);
    for (const x of [-1.64, -.56, .56, 1.64]) { R.box([x, 2.30, cz + .20], [.085, 2.05, .16], oak, .15); R.box([x, 3.36, cz + .20], [.16, .08, .22], dark, .2); }
    for (const [c, n, base, k] of [[-1.10, 7, 1.10, .13], [0, 9, 1.45, .14], [1.10, 7, 1.10, .13]]) for (let i = 0; i < n; i++) { const o = Math.abs(i - (n - 1) / 2), r = .062 - o * .0040, x = c + (i - (n - 1) / 2) * (n > 7 ? .112 : .134), h = base - o * k, z0 = cz + .26; R.segment([x, 1.31, z0], [x, 1.52, z0], r * .62, tin, 'tail', .75); R.segment([x, 1.50, z0], [x, 1.52 + h, z0], r, tin, 'column', .85); R.piece('sphere', [x, 1.575, z0 + r * .82], [r * .44, .034, r * .26], [.12, .12, .13], 0, 0, 0, .2); }
    for (const [c, w2, y] of [[-1.1, 1.06, 2.98], [0, 1.06, 3.38], [1.1, 1.06, 2.98]]) R.box([c, y + .06, cz + .22], [w2 + .06, .10, .26], oak, .15);
  }
  function celesta(R, S) {
    const wood = [.20, .085, .045], lit = [.32, .15, .07], e = keyboard(R, S, 'celesta'), w = e.left - e.right + .20, c = (e.left + e.right) / 2, z = NEAR - KEY.LENGTH;
    R.box([c, .60, z - .175], [w, .90, .30], wood, .3); R.box([c, 1.060, z - .165], [w + .05, .025, .36], wood, .35); R.box([c, .66, z - .02], [w, .05, .30], wood, .3); R.box([c, .80, z - .012], [w - .1, .13, .010], lit, .3);
    for (const s of [-1, 1]) { const x = c + s * (w / 2 - .035); R.box([x, .735, NEAR - .070], [.070, .095, .165], wood, .3); R.segment([x, .64, NEAR - .03], [x, .06, NEAR - .03], .024, wood, 'column', .3); R.box([x, .03, z - .17], [.06, .06, .32], wood, .3); R.segment([x, .03, z - .05], [x, .03, NEAR - .03], .020, wood, 'column', .3); }
    R.box([c, .604, NEAR - .10], [w - .06, .03, .20], wood, .3); for (let i = 0; i < 3; i++) R.box([c + (i - 1) * w * .30, .40, z - .022], [w * .26, .34, .008], lit, .3);
    R.box([c, 1.20, z - .10], [.46, .25, .010], wood, .3, .2); R.box([c, 1.205, z - .091], [.40, .21, .003], [.92, .90, .84], 0, .2); R.box([c, .055, NEAR - .232], [.06, .014, .13], gold, .8);
  }
  const lowerOrgan = (R, d) => (R2 => { const S = lowerOrgan.S, c = d.trousers || (d.female ? d.gown : W.suit); S.feet.forEach((f, i) => {
    const s = i ? -1 : 1, hip = [s * .088, .560, .030], toe = [f.x, .099 + f.y, -.400], ankle = [f.x, .167 + f.y, -.300], m = lerp(hip, ankle, .5), v = sub(ankle, hip), l = Math.hypot(...v), h = Math.sqrt(Math.max(.002, .400 ** 2 - l * l / 4)), dir = W.ortho([s * .25, .75, -.65], unit(v)), knee = add(m, mul(dir, h));
    R2.segment(hip, knee, .072, c, 'bodyLimb'); R2.ball(knee, [.065, .065, .065], c); R2.segment(knee, ankle, .054, c, 'bodyLimb'); R2.oriented('shoe', add(toe, [0, -.010, .030]), [.040, .032, .125], W.ebony, 0, [-1, 0, 0], unit([0, 1, .25]), unit([0, .25, -1])); }); })(R);
  const DRESS = { harpsichord: { female: true, attire: { gown: [.24, .13, .27] } }, organ: { attire: {} }, celesta: { female: true, attire: { gown: [.095, .135, .235] } } };
  for (const [kind, floor] of [['harpsichord', harpsichord], ['organ', organ], ['celesta', celesta]]) W.register(kind, {
    range: [SPECS[kind].low, SPECS[kind].high], turn: window.WorldStage?.TURN[kind], seat: window.WorldStage?.SEAT[kind], floorBound: true, plan: song => plan(kind, song), stateAt,
    draw(R, S, opts) { lowerOrgan.S = S; W.draw(R, S, opts, { ...DRESS[kind], floor, lower: kind === 'organ' ? lowerOrgan : undefined }); },
  });

  // ---- Accordion ------------------------------------------------------------------
  const ACC = { O: [-.215, 1.265, -.300], LOW: 53, HIGH: 89, C: 71 }; // middle of the right-hand keyboard: bass end up, keys facing forwards
  const AK = { WHITE: .0200, BLACK: .0105, LENGTH: .115, BLACK_LENGTH: .072, BLACK_TOP: .008 };
  const AF = (() => { const X = unit([.10, 1, .05]), Y = W.ortho([-.32, 0, -1], X); return { X, Y, Z: cross(X, Y), O: ACC.O }; })(); // local x: to the bass, y: out of the keys, z: towards the player's edge
  const accEngine = () => engines.accordion ||= window.makeKeysEngine({ ...AK, middleC: (white(ACC.C) - white(60)) * AK.WHITE, near: 0, top: 0 });
  const place = (F, p) => add(F.O, add(add(mul(F.X, p[0]), mul(F.Y, p[1])), mul(F.Z, p[2])));
  const turn = (F, v) => add(add(mul(F.X, v[0]), mul(F.Y, v[1])), mul(F.Z, v[2]));
  const openAt = t => .165 + .085 * Math.sin(t * .95) + .015 * Math.sin(t * 2.3);
  // The left end: hinged below, so that the bellows open more at the top.
  function bassFrame(t) { const a = .10 + openAt(t) * 1.15, c = Math.cos(a), s = Math.sin(a); return { a, U: [c, -s, 0], V: [s, c, 0], W: [0, 0, 1], O: [.010 + openAt(t) * .62, 1.255 - openAt(t) * .12, -.215] }; }
  // The 60 bass buttons: twelve rows a fifth apart, C in the middle and the sharp side up; from the
  // bellows to the palm a counterbass, the bass note, and its major, minor and seventh chords.
  const BUTTON = { ROW: .0190, COLUMN: .0190, SLANT: .0060, ROWS: 12, COLUMNS: 5, C: 6, TOP: .1065, TRAVEL: .0045, PAD: [.0020, .0022, .0062, .0052, .0028] }; // PAD: skin under the fingertip's centre, less where the finger is stretched or curled
  const buttonAt = (i, j) => [BUTTON.TOP, (i - 5.5) * BUTTON.ROW + (j - 1.5) * BUTTON.SLANT, -.066 + j * BUTTON.COLUMN];
  const CHORDS = [[2, [0, 4, 7]], [3, [0, 3, 7]], [4, [0, 4, 7, 10]]], row = pc => (pc * 7 + BUTTON.C) % 12;
  function stradella(pitches) {
    const low = Math.min(...pitches) % 12, set = new Set(pitches.map(p => p % 12)); if (set.size < 2) return { i: row(low), j: 1 };
    let best = null;
    for (const [j, notes] of CHORDS) for (let root = 0; root < 12; root++) {
      const has = notes.filter(n => set.has((root + n) % 12)).length, score = has * 2 - (set.size - has) * 2 - (notes.length - has) + (root === low ? .5 : 0);
      if (!best || score > best.score) best = { score, i: row(root), j };
    }
    return { i: best.i, j: best.j };
  }
  // The hand stays by a row: the ring finger has its bass and the middle finger its chords, the index
  // finger reaches a row up and the little finger a row down. The hand moves as little as it can.
  function fingerButtons(events) {
    let beam = null; const trail = [];
    events.forEach((e, k) => {
      const next = [];
      for (let h = 1; h < BUTTON.ROWS - 1; h++) {
        const d = e.i - h, f = (e.j < 2 ? 2 : 1) - d; if (Math.abs(d) > 1) continue;
        let from = null, cost = 0;
        if (beam) for (const b of beam) { const same = b.f === f && (b.e.i !== e.i || b.e.j !== e.j), gap = Math.max(.05, e.t - b.e.t), c = b.cost + Math.abs(h - b.h) * (1 + .5 / gap) + (same ? .15 / gap : 0); if (!from || c < cost) { from = b; cost = c; } }
        next.push({ e, h, f, from, cost: cost + Math.abs(d) * .4 });
      }
      beam = next; trail.push(next);
    });
    let b = beam?.reduce((x, y) => y.cost < x.cost ? y : x); for (; b; b = b.from) { b.e.h = b.h; b.e.f = b.f; }
    return events;
  }
  const HOME = [[1, 2], [0, 2], [0, 1], [-1, 1]]; // row from the hand's own, column
  // Where a fingertip is: over its home button, or on the way to, on or from the one it plays.
  function buttonTip(P, f, t, hand) {
    const list = P.tips[f], k = W.indexAt(list, t), a = list[k], b = list[k + 1], home = add(buttonAt(HOME[f][0], HOME[f][1]), [0, hand[0], hand[2]]); let p = home, press = 0;
    if (a) { p = lerp(p, buttonAt(a.i, a.j), 1 - smooth((t - a.off) / (a.back - a.off))); press = 1 - smooth((t - a.off) / .05); }
    if (b) { const from = Math.max(b.t - .13, a ? a.off : -9), u = smooth((t - from) / (b.t - .025 - from)); p = lerp(p, buttonAt(b.i, b.j), u); press = Math.max(press, smooth((t - b.t + .025) / .025)); }
    const on = b && t > b.t - .025 ? b : a;
    const pad = lerp([BUTTON.PAD[HOME[f][1]]], [BUTTON.PAD[on ? on.j : HOME[f][1]]], press)[0];
    return { p: add(p, [pad + .006 * (1 - press) - BUTTON.TRAVEL * press, 0, 0]), press, button: press > 0 ? on : null };
  }
  function planAccordion(song) {
    const right = song.notes.filter(n => (n[4] ? n[4] === 1 : n[2] >= 57)), left = song.notes.filter(n => (n[4] ? n[4] === 2 : n[2] < 57));
    const H = accEngine().plan({ notes: right.map(n => [n[0], n[1], n[2], n[3], 0, 1]) }), bass = fingerButtons(W.onsets(left).map(e => ({ t: e.t, end: e.end, off: Math.min(e.end, e.t + .30), ...stradella(e.pitches) })));
    const tips = [0, 1, 2, 3].map(f => bass.filter(e => e.f === f)); // a finger leaves its button in time for its next one
    for (const list of tips) list.forEach((e, i) => { const n = list[i + 1]; if (n) e.off = Math.min(e.off, n.t - Math.min(.09, (n.t - e.t) * .6)); });
    bass.forEach((e, i) => { const n = bass[i + 1]; if (n && n.h !== e.h) { e.off = Math.min(e.off, n.t - Math.min(.12, (n.t - e.t) * .6)); e.back = n.t - .01; } e.back = Math.min(e.back ?? 1e9, e.off + .11); }); // and is back with the hand when that has moved
    return { song, H, bass, tips, track: bass.map(e => ({ t: e.t, p: [e.h * BUTTON.ROW, 0, Math.max(0, e.j - 2) * BUTTON.COLUMN * .7] })) };
  }
  function accordionAt(P, t) {
    const E = accEngine(), h = E.handsAt(P.H, t).handR, map = p => place(AF, p), handR = { ...h, wrist: map(h.wrist), basis: h.basis.map(v => turn(AF, v)), fingers: h.fingers.map(f => ({ ...f, points: f.points.map(map) })), thumb: h.thumb.map(map) };
    const B = bassFrame(t), at = p => add(B.O, add(add(mul(B.U, p[0]), mul(B.V, p[1])), mul(B.W, p[2])));
    const hand = (P.track.length ? W.track(P.track, t, .8) : [BUTTON.C * BUTTON.ROW, 0, 0]), y = hand[0] - 5.5 * BUTTON.ROW, tips = [0, 1, 2, 3].map(f => buttonTip(P, f, t, hand));
    const Y = unit(add(mul(B.V, .10), mul(B.W, -1))), Z = W.ortho(B.U, Y), wrist = at([.156 + hand[1] * .3, y - .016, .052 + hand[2]]);
    const handL = W.reachHand(-1, wrist, Y, Z, tips.map(q => at(q.p)), tips.map(q => .5 + .5 * q.press).concat(0), at([.118, y + .058, -.012 + hand[2]]), add(mul(B.V, .6), mul(B.U, .7)));
    const S = { kind: 'accordion', time: t, handL, handR, armL: W.arm(-1, handL.wrist, [.8, -.9, .2]), armR: W.arm(1, handR.wrist, [-.9, -.8, .1]), plan: P, B, pressed: E.pressed(P.H, t)[1], buttons: tips.filter(q => q.button).map(q => ({ i: q.button.i, j: q.button.j, f: q.button.f, press: q.press })) };
    S.head = { pos: [0, 1.590, -.020], pitch: .16, yaw: Math.PI - .16, roll: -.03 }; S.cameraSubjects = { keys: ACC.O, body: [0, 1.25, -.26] };
    return W.settle(S, { posture: P.posture || 'chair', time: t, legs: { spread: .14 } });
  }
  function drawAccordion(R, S) {
    const red = [.42, .035, .045], pearl = [.88, .86, .82], chrome = [.78, .79, .82], B = S.B, F = AF, k = (x, y, z) => place(F, [x, y, z]), b = p => add(B.O, add(add(mul(B.U, p[0]), mul(B.V, p[1])), mul(B.W, p[2])));
    const block = (p, s, c, m = 0) => R.oriented('box', k(...p), s, c, m, F.X, F.Y, F.Z);
    for (let m = ACC.LOW; m <= ACC.HIGH; m++) { const x = (white(ACC.C) - white(m)) * AK.WHITE, d = S.pressed?.get(m) || 0; if (isBlack(m)) block([x, .003 - d * .005, -AK.LENGTH + AK.BLACK_LENGTH / 2], [AK.BLACK, .012, AK.BLACK_LENGTH], ebony, .3); else block([x, -.007 - d * .005, -AK.LENGTH / 2], [AK.WHITE - .0011, .013, AK.LENGTH], ivory, .2); }
    const len = 22 * AK.WHITE + .012; block([0, -.026, -.062], [len, .022, .128], red, .4); 
    // Treble case with its grille, in the player's upright coordinates.
    const c = [-.045, 1.255, -.215]; R.box(c, [.105, .405, .165], red, .45); R.piece('cushion', add(c, [0, 0, -.090]), [.050, .190, .016], chrome, 0, 0, 0, .85); for (let i = 0; i < 9; i++) R.box(add(c, [0, -.15 + i * .0375, -.1045]), [.072, .007, .004], red, .3); R.box(add(c, [0, .205, -.01]), [.106, .010, .150], chrome, .8);
    // Bellows: folds between the two ends.
    const n = 13, L = p => add([-.045 + .053, 1.255, -.215], p); for (let i = 0; i < n; i++) { const u = (i + .5) / n, a = B.a * u, Uu = [Math.cos(a), -Math.sin(a), 0], Vv = [Math.sin(a), Math.cos(a), 0], left = b([.008, 0, 0]), centre = lerp(L([0, 0, 0]), left, u), sp = Math.hypot(...sub(left, L([0, 0, 0]))) / n * (1.25), big = i % 2 ? 1 : .94; R.oriented('box', centre, [sp, .400 * big, .165 * big], i % 2 ? [.10, .025, .03] : [.72, .62, .40], .1, Uu, Vv, [0, 0, 1]); }
    R.oriented('box', b([.052, 0, 0]), [.088, .405, .168], red, .45, B.U, B.V, B.W); R.oriented('box', b([.052, .205, 0]), [.090, .010, .150], chrome, .8, B.U, B.V, B.W);
    for (let i = 0; i < BUTTON.ROWS; i++) for (let j = 0; j < BUTTON.COLUMNS; j++) {
      const down = Math.max(0, ...S.buttons.filter(q => q.i === i && q.j === j).map(q => q.press)) * BUTTON.TRAVEL;
      R.oriented('sphere', b(add(buttonAt(i, j), [-.0085 - down, 0, 0])), [.0085, .0058, .0058], j === 1 ? ebony : pearl, .3, B.U, B.V, B.W);
    }
    // Hand strap on the bass side, shoulder straps.
    const st = [[-.182, .092], [-.142, .160], [-.060, .186], [.060, .186], [.142, .160], [.182, .092]]; for (let i = 0; i + 1 < st.length; i++) { const p = b([st[i][1], st[i][0], .032]), q = b([st[i + 1][1], st[i + 1][0], .032]), d = unit(sub(q, p)), X = W.ortho(B.U, d); R.oriented('box', lerp(p, q, .5), [.004, Math.hypot(...sub(q, p)) + .004, .042], ebony, .1, X, d, cross(X, d)); }
    for (const s of [-1, 1]) { const x = s * .115, path = [[x * .75, 1.375, -.150], [x * .92, 1.418, -.090], [x, 1.442, -.045], [x * 1.04, 1.450, .004], [x * 1.04, 1.440, .050], [x, 1.408, .092], [x * .95, 1.350, .122], [x * .85, 1.270, .136]]; for (let i = 0; i + 1 < path.length; i++) { const p = path[i], q = path[i + 1], d = unit(sub(q, p)), X = W.ortho([1, 0, 0], d); R.oriented('box', lerp(p, q, .5), [.036, Math.hypot(...sub(q, p)) + .008, .006], ebony, .1, X, d, cross(X, d)); } }
  }
  W.register('accordion', { range: [53, 86], buttonAt, BUTTON, plan: planAccordion, stateAt: accordionAt, draw: (R, S, opts) => W.draw(R, S, opts, { attire: { style: 'vest', tie: 'none', top: [.80, .78, .72], trousers: [.085, .085, .10], open: null }, instrument: drawAccordion }) });
})();
