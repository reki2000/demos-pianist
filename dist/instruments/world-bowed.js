'use strict';
/* Upright bowed instruments held with the bow hand underneath: bass viola da gamba, erhu
 * and morin khuur. The left hand is the position planner of electric-model.js on an
 * upright neck; here are the bow, the underhand grip and the instruments. */
(() => {
  const W = window.World, E = window.ElectricEngine, L = window.WorldLute, K = window.Kin, { add, sub, mul, dot, cross, unit, clamp, lerp, smooth, mix } = K;
  const gut = [.86, .80, .64], steel = [.72, .71, .68], ebony = [.05, .035, .03], ivory = [.90, .87, .78], hair = [.90, .88, .80];
  const SPECS = {
    gamba: { scale: .690, open: [38, 43, 48, 52, 57, 62], frets: 24, realFrets: 7, nutSp: .0092, bridgeSp: .0155, nutW: .056, heelW: .078, join: .330, angle: 82, lean: .24, tilt: .08, origin: [.010, .850, -.350], gauge: .00085, low: true, bowD: .145, bow: .62, arch: [-.0046, .0012, .0040, .0040, .0012, -.0046], hold: .60, string: gut,
      body: [[-.245, .030, .090], [-.232, .110, .100], [-.180, .172, .106], [-.110, .184, .108], [-.045, .160, .108], [.000, .118, .106], [.050, .104, .105], [.105, .124, .104], [.165, .140, .100], [.225, .128, .092], [.290, .086, .076], [.345, .036, .046]], square: 9,
      color: [.42, .18, .06], face: [.68, .38, .14], neckDepth: .034, head: { type: 'box', length: .190, width: .050, bend: 14, color: [.40, .17, .06] }, bridge: { w: .105, h: .040 }, legs: { spread: .295, forward: .3 } },
    erhu: { scale: .400, open: [62, 69], frets: 24, fretless: true, nutSp: .0080, bridgeSp: .0110, nutW: .016, heelW: .016, join: .06, angle: 88, lean: .02, origin: [.105, 1.045, -.215], gauge: .00042, low: true, bowD: .052, bow: .66, between: .24, string: steel, legs: { spread: .115 }, air: .026 },
    morinkhuur: { scale: .590, open: [53, 58], frets: 24, fretless: true, nutSp: .0130, bridgeSp: .0170, nutW: .030, heelW: .034, join: .185, angle: 79, lean: .15, tilt: .24, origin: [.020, .925, -.350], gauge: .0016, low: true, bowD: .100, bow: .60, spread: .30, hold: .66, string: [.80, .78, .72], legs: { spread: .260 }, neckDepth: .030, color: [.34, .11, .05] },
  };
  // Height of string s over the plane of the strings: the gamba's bridge is arched, so that the
  // bow can play one string alone. The arch fades out at the nut.
  const lift = (spec, s, d) => (spec.arch ? spec.arch[s] * (1 - clamp(d / spec.scale, 0, 1)) : 0) - .0004, gaugeOf = (spec, s) => spec.gauge * (1.5 - .8 * s / Math.max(1, spec.open.length - 1));
  // The hair at a string level: { axis (frog to tip), up (hair to stick), contact }.
  const HAIR = .0006;
  function hairAt(P, level) {
    const { G, spec } = P, B = P.bowing ||= (() => {
      const points = spec.open.map((_, s) => G.point(spec.bowD, E.stringB(spec, s, spec.bowD), lift(spec, s, spec.bowD))), across = mul(G.B, Math.sign(G.B[0]));
      return { points, radii: spec.open.map((_, s) => gaugeOf(spec, s)), across, levels: K.bowLevels(points.map(p => [dot(p, across), dot(p, G.N)]), spec.spread) };
    })();
    if (!spec.between) return K.hairLine(B.points, B.radii, B.across, G.N, B.levels, level, HAIR);
    // Erhu: the hair runs between the two strings. It lies on the front of one and, drawn back a
    // little without turning, against the back of the other.
    const q = spec.between, axis = add(mul(B.across, Math.cos(q)), mul(G.N, -Math.sin(q))), up = add(mul(G.N, Math.cos(q)), mul(B.across, Math.sin(q)));
    const front = dot(sub(B.points[1], B.points[0]), B.across) > 0 ? 0 : 1, side = s => (s === front ? 1 : -1) * (B.radii[s] + HAIR / 2);
    return { axis, up, contact: lerp(add(B.points[0], mul(up, side(0))), add(B.points[1], mul(up, side(1))), clamp(level, 0, 1)) };
  }
  // The bow at time t: it changes direction on every onset, slowly on long notes.
  function bowAt(P, t) {
    const { events, spec } = P, k = E.indexAt(events, t), e = events[Math.max(0, k)], next = events[k + 1];
    if (!P.strokes) { // [from, to] of each stroke, as long as the note asks for
      const low = spec.hold ? .30 : .16; let at = .40; P.strokes = events.map((x, i) => {
        const len = Math.min(.62, (events[i + 1] ? events[i + 1].t - x.t : x.end - x.t) * .50 + .05), dir = i ? (P.lastDir = -P.lastDir) : (P.lastDir = 1); let to = at + dir * len;
        if (to > .92 || to < low) to = clamp(to, low, .92); if (Math.abs(to - at) < .04) to = at + (at < .5 ? .05 : -.05); const s = [at, to].map(v => v * (spec.hold || .9) / .9); at = to; return s;
      });
    }
    const s = P.strokes[Math.max(0, k)], T = next ? next.t - e.t : e.end - e.t, u = clamp((t - e.t) / Math.max(.05, T), 0, 1), f = k < 0 ? s[0] : s[0] + (s[1] - s[0]) * (u + .10 * Math.sin(Math.PI * 2 * u) / Math.PI * -.5);
    const sOf = x => (x.notes.length ? x.notes.reduce((a, n) => a + n.s, 0) / x.notes.length : 0); let str = sOf(e);
    if (next) { const m = Math.min(.12, T * .5); if (t > next.t - m) str += (sOf(next) - str) * smooth((t - next.t + m) / m); }
    return { f, str };
  }
  function bowHand(P, t) {
    const { G, spec } = P, { f, str } = bowAt(P, t), up = G.A, { axis: T, up: out, contact } = hairAt(P, str);
    const along = x => add(contact, mul(T, x)), frog = along(-f * spec.bow), tip = along((1 - f) * spec.bow), high = .020;
    const stick = p => add(p, mul(out, high)), G0 = add(stick(frog), mul(T, .027));
    // Underhand grip: the stick lies on the side of the index finger and is held by the thumb from
    // the near side, index and middle finger from the far side; the hand carries on from the forearm.
    const ideal = unit(add(add(mul(T, .56), mul(out, .80)), mul(up, -.12))), HOLD = [.040, .089, -.040];
    let Y = ideal, Z = W.ortho(mul(T, -1), Y), wrist = sub(G0, W.frame(1, [0, 0, 0], Y, Z)(HOLD));
    for (let i = 0; i < 5; i++) {
      const arm = W.arm(1, wrist, spec.elbowR), f = unit(sub(arm.wrist, arm.elbow)), a = Math.acos(clamp(dot(f, ideal), -1, 1)), side = W.ortho(ideal, f), b = Math.min(a, .50);
      Y = add(mul(f, Math.cos(b)), mul(side, Math.sin(b))); Z = W.ortho(add(mul(T, -.93), mul(up, -.30)), Y); wrist = sub(G0, W.frame(1, [0, 0, 0], Y, Z)(HOLD));
    }
    const at = W.frame(1, wrist, Y, Z), far = W.ortho(Y, T), X = mul(cross(Y, Z), 1), near = (a, e, x) => add(G0, add(add(mul(T, a), mul(far, e)), mul(X, x)));
    const hand = W.reachHand(1, wrist, Y, Z, [near(.010, .0095, -.002), near(.002, .0090, -.013), at([-.010, .104, -.050]), at([-.028, .092, -.046])], [.5, .4, 0, 0, .4], near(.004, -.0100, .002), add(mul(X, .7), mul(Z, .5)));
    return { hand, bow: { frog, tip, out, T, up, contact, string: str, stick: [stick(frog), stick(tip)] }, contacts: [] };
  }
  const box = (R, G, d, b, n, sd, sb, sn, c, m = 0) => R.oriented('box', G.point(d, b, n), [sd, sb, sn], c, m, G.A, G.B, G.N);
  function drawBow(R, S) {
    const b = S.bow; if (!b) return; const { frog, tip, out, T, up } = b, back = add(frog, mul(T, -.055)), wood = [.36, .15, .06];
    let last = add(back, mul(out, .020)); const len = Math.hypot(...sub(tip, frog)) + .055;
    for (let i = 1; i <= 10; i++) { const u = i / 10, p = add(add(back, mul(T, len * u)), mul(out, .020 + .022 * Math.sin(Math.PI * u) - .012 * u ** 6)); R.segment(last, p, .0040 - .0012 * u, wood, 'column', .2); last = p; }
    R.oriented('box', add(frog, mul(out, .009)), [.036, .010, .018], ebony, .3, T, up, cross(T, up)); R.oriented('box', mul(add(frog, tip), .5), [len - .06, .0085, HAIR], hair, 0, T, up, cross(T, up)); R.bone(tip, last, .0030, wood);
  }
  function strings(R, S, from, to, top) {
    const { spec, G } = S.plan, n = spec.open.length;
    for (let s = 0; s < n; s++) {
      const hot = S.sounding.find(x => x.s === s), w = hot ? .0010 * Math.sin(S.time * 190 + s) : 0, g = gaugeOf(spec, s), at = (d, x = 0) => G.point(d, E.stringB(spec, s, Math.max(0, d)) + x, lift(spec, s, d)), mid = hot?.f ? E.fretAt(spec, hot.f) * .5 : spec.scale * .4;
      R.bone(at(0), at(mid, w), g, spec.string, .5); R.bone(at(mid, w), at(spec.scale), g, spec.string, .5); if (from) R.bone(G.point(...from(s)), at(0), g, spec.string, .5); if (top) R.bone(at(spec.scale), G.point(...top(s)), g, spec.string, .5);
    }
  }
  const DRAW = {
    gamba(R, S) {
      const P = S.plan, { spec, G } = P, { point } = G, F = G.F, m = L.bodyMeshes('gamba', { ...spec }), nk = L.neckMeshes('gamba', spec), TOP = -.040, down = { ...F, O: add(F.O, mul(G.N, TOP + .0075)) };
      W.mesh(R, m.bowl, spec.color, down, .3); W.mesh(R, m.face, spec.face, down, .15);
      for (const s of [-1, 1]) { let last = null; for (let i = 0; i <= 10; i++) { const a = -1.9 + 3.8 * i / 10, p = point(.005 + Math.sin(a) * .036, s * (.074 - Math.cos(a) * .020), TOP + .0012); if (last) R.bone(last, p, .0032, [.03, .02, .015]); last = p; } } // C-holes
      for (const s of [-1, 1]) { let last = null; for (let i = 0; i <= 24; i++) { const d = -.243 + .585 * i / 24, p = point(d, s * Math.max(.002, m.w(d) - .006), TOP + .0004); if (last) R.bone(last, p, .0013, [.08, .035, .015]); last = p; } }
      const tilt = { ...F }; W.mesh(R, nk.neck, spec.color, tilt, .2); W.mesh(R, nk.board, ebony, tilt, .15); box(R, G, .24, 0, -.010, .20, .070, .010, ebony, .15);
      for (let f = 1; f <= spec.realFrets; f++) { const d = E.fretAt(spec, f); box(R, G, d, 0, -.0036, .0022, nk.half(d) * 2 - .001, .0018, gut); }
      W.mesh(R, W.once('gamba-bridge', () => { // its crown follows the strings
        const crown = spec.open.map((_, s) => [E.stringB(spec, s, 0), lift(spec, s, 0)]), ring = [[.050, TOP + .003], [.046, -.012], ...crown, [-.046, -.012], [-.050, TOP + .003]].reverse(); return W.loft([-.003, .003], [ring, ring]); }), [.62, .36, .14], F, .1); box(R, G, -.105, 0, -.022, .150, .050, .006, ebony, .3); R.segment(point(-.18, 0, -.024), point(-.246, 0, -.045), .004, ebony);
      strings(R, S, s => [-.035, E.stringB(spec, s, 0) * .6, -.018]); box(R, G, spec.scale + .0015, 0, -.002, .005, spec.nutW, .006, ivory); L.drawHead(R, spec, G); drawBow(R, S);
    },
    erhu(R, S) {
      const { spec, G } = S.plan, { point, A, B, N } = G, wood = [.16, .055, .035], back = -spec.air;
      const six = W.once('erhu', () => W.loft([0, .004, .060, .118, .126], [.046, .049, .043, .045, .049].map(r => Array.from({ length: 6 }, (_, j) => [r * Math.cos(j * Math.PI / 3), r * Math.sin(j * Math.PI / 3)]))));
      W.mesh(R, six, wood, { U: mul(N, -1), V: A, W: B, O: point(0, 0, -.010) }, .35); R.segment(point(0, 0, -.0108), point(0, 0, -.0095), .044, [.50, .46, .36], 'column', .1);
      for (let i = 0; i < 14; i++) { const a = i * 2.4, r = .010 + (i % 5) * .0068; R.oriented('sphere', point(Math.cos(a) * r, Math.sin(a) * r, -.0094), [.0050, .0036, .0005], [.20, .17, .12], 0, A, B, N); } // python skin
      R.segment(point(-.052, 0, back - .034), point(.600, 0, back - .010), .0082, wood, 'column', .35); R.segment(point(.600, 0, back - .010), point(.660, 0, back - .050), .0090, wood, 'column', .35);
      for (const [d, s] of [[.560, 0], [.505, 1]]) { R.segment(point(d, 0, back + .018), point(d, 0, back - .085), .0060, wood, 'column', .3); R.oriented('sphere', point(d, 0, back - .100), [.0135, .0135, .030], wood, .3, A, B, N); R.bone(point(spec.scale, E.stringB(spec, s, spec.scale), 0), point(d, 0, back + .014), .0005, steel, .6); }
      R.segment(point(spec.scale, 0, back - .016), point(spec.scale, 0, -.0005), .0022, [.55, .10, .08]); box(R, G, 0, 0, -.005, .006, .022, .009, [.62, .42, .20]);
      strings(R, S, s => [-.060, E.stringB(spec, s, 0) * .6, -.022]); drawBow(R, S);
    },
    morinkhuur(R, S) {
      const { spec, G } = S.plan, { point, A, B, N } = G, F = G.F, green = [.075, .22, .17], gold = [.78, .60, .24], nk = L.neckMeshes('morinkhuur', spec), TOP = -.030, down = { ...F, O: add(F.O, mul(N, TOP)) };
      const body = W.once('khuur', () => W.loft([-.115, -.112, .175, .178], [.130, .134, .100, .096].map(w => [[w, -.078], [w, -.003], [w - .003, 0], [-w + .003, 0], [-w, -.003], [-w, -.078]])));
      W.mesh(R, body, [.36, .12, .05], down, .3); const face = W.once('khuur-face', () => W.loft([-.104, .167], [.122, .089].map(w => [[w, .0002], [w, .0010], [-w, .0010], [-w, .0002]]))); W.mesh(R, face, green, down, .15);
      for (const s of [-1, 1]) { R.bone(point(-.098, s * .112, TOP + .0014), point(.158, s * .083, TOP + .0014), .0022, gold, .6); let last = null; for (let i = 0; i <= 12; i++) { const u = i / 12, p = point(.02 + .09 * u, s * (.062 - .016 * u + .010 * Math.sin(u * 6.28)), TOP + .0014); if (last) R.bone(last, p, .0036, [.02, .03, .025]); last = p; } }
      W.mesh(R, nk.neck, spec.color, F, .3); box(R, G, .22, 0, -.018, .06, .034, .020, spec.color, .2); box(R, G, 0, 0, TOP / 2, .008, .070, -TOP - .002, [.70, .48, .24]); box(R, G, spec.scale, 0, -.002, .008, .034, .008, [.70, .48, .24]);
      strings(R, S, s => [-.112, E.stringB(spec, s, 0) * .7, TOP + .006], s => [spec.scale + (s ? .050 : .085), (s ? -1 : 1) * .004, -.012]);
      box(R, G, spec.scale + .060, 0, -.016, .125, .030, .024, spec.color, .3);
      for (const [d, s] of [[.050, -1], [.085, 1]]) { R.segment(point(spec.scale + d, 0, -.014), point(spec.scale + d, s * .070, -.014), .0065, ebony, 'column', .2); R.oriented('sphere', point(spec.scale + d, s * .085, -.014), [.011, .024, .011], ebony, .3, A, B, N); }
      // The carved horse's head looks forwards over the player.
      const h = (d, n) => point(spec.scale + .120 + d, 0, n - .012), c = spec.color; R.segment(h(0, -.004), h(.060, -.020), .021, c, 'bodyLimb', .2); R.segment(h(.060, -.018), h(.044, .044), .0175, c, 'bodyLimb', .2); R.oriented('sphere', h(.042, .050), [.0135, .0125, .014], c, .2, A, B, N);
      for (const s of [-1, 1]) { R.segment(add(h(.074, -.016), mul(B, s * .010)), add(h(.100, -.018), mul(B, s * .013)), .0052, c, 'fingertip', .2); R.ball(add(h(.062, .008), mul(B, s * .0155)), [.0034, .0034, .0034], [.02, .015, .01], .6); }
      for (let i = 0; i < 7; i++) R.ball(h(.080 - i * .015, -.036 - i * .001), [.011, .007, .010], [.06, .035, .03]);
      drawBow(R, S);
    },
  };
  const DRESS = { gamba: { female: true, attire: { gown: [.055, .085, .15] } }, erhu: { female: true, attire: { style: 'qipao', gown: [.075, .165, .185] } }, morinkhuur: { attire: { style: 'tang', trim: [.76, .60, .22], top: [.075, .12, .30], trousers: [.060, .055, .060] } } };
  for (const kind in SPECS) {
    const spec = SPECS[kind]; E.SPEC[kind] = spec; spec.right = bowHand; spec.elbowR = [-1, -.45, .25]; spec.elbowL = [.9, -.75, .15];
    W.register(kind, {
      spec, stringAt: (P, s, d) => P.G.point(d, E.stringB(spec, s, d), lift(spec, s, d)), stringRadius: s => gaugeOf(spec, s), plan: song => E.plan(kind, song),
      stateAt(P, t) {
        const S = E.stateAt(P, t), nod = .03 * Math.sin(S.time * .9);
        S.armR = W.arm(1, S.handR.wrist, spec.elbowR); S.armL = W.arm(-1, S.handL.wrist, spec.elbowL);
        S.head = { pos: [-.012, 1.590, -.018], pitch: .14 + nod, yaw: Math.PI + (kind === 'gamba' ? .12 : .20), roll: kind === 'erhu' ? .06 : .04 };
        S.cameraSubjects = { neck: P.G.point(spec.scale * .6, 0, 0), body: P.G.point(.05, 0, 0), bow: S.bow.contact };
        return W.settle(S, { posture: 'chair', legs: spec.legs, time: S.time });
      },
      draw: (R, S, opts) => W.draw(R, S, opts, { ...DRESS[kind], instrument: DRAW[kind] }),
    });
  }
})();
