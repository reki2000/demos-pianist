'use strict';
/* Wind instruments of the world: pipes held downwards (recorder, tin whistle,
 * shakuhachi, duduk, the chanter of the bagpipe), pipes held across (piccolo, bansuri,
 * dizi), pan flute, harmonica, didgeridoo and alphorn. A pipe is described along its
 * axis from the mouth; the fingers close its holes from the top, as many as the note needs. */
(() => {
  const W = window.World, WH = window.WindHands, WS = window.WindShapes, K = window.Kin, { add, sub, mul, dot, cross, unit, clamp, lerp, smooth } = K;
  const LIPS = [0, 1.520, -.108], bamboo = [.62, .42, .17], boxwood = [.62, .38, .15], silver = [.80, .81, .84], gold = [.78, .60, .24], ebony = [.05, .038, .035], ivory = [.90, .87, .78];
  // holes: distance from the mouth, by hand. closed: how many are closed, by semitone over the lowest note.
  const SIX = [6, 5.5, 5, 4.5, 4, 3, 2.5, 2, 1.5, 1, .5, 0], SEVEN = [7, 6.5, 6, 5.5, 5, 4, 3.5, 3, 2.5, 2, 1.5, 1], FIVE = [5, 4.6, 4.3, 4, 3.6, 3, 2.6, 2, 1.7, 1.4, 1, .6], NINE = [7, 6.5, 6, 5.5, 5, 4, 3.5, 3, 2.5, 2, 1.5, 1];
  const SPECS = {
    recorder: { range: [65, 91], low: 65, closed: SEVEN, tilt: 42, holes: { L: [[.165, 0], [.190, 1], [.215, 2]], R: [[.262, 0], [.287, 1], [.312, 2], [.340, 3]] }, r: .0125, female: false,
      parts: [[[-.004, .0070], [.004, .0105], [.030, .0140], [.085, .0172], [.092, .0185], [.100, .0172], [.106, .0142], [.140, .0130], [.330, .0118], [.350, .0165], [.360, .0175], [.372, .0165], [.400, .0128], [.440, .0150], [.462, .0172], [.470, .0165]]], color: boxwood, window: .070, rings: [[.092, .0190], [.360, .0180], [.466, .0178]] },
    tinwhistle: { range: [74, 98], low: 74, closed: SIX, tilt: 44, holes: { L: [[.118, 0], [.137, 1], [.156, 2]], R: [[.182, 0], [.200, 1], [.219, 2]] }, r: .0072, parts: [[[.058, .0068], [.295, .0068]]], color: silver, metal: .85, head: { from: -.004, to: .064, r: .0095, color: [.10, .42, .20] }, window: .045 },
    shakuhachi: { range: [62, 93], low: 62, closed: FIVE, tilt: 40, holes: { L: [[.235, 0], [.300, 2]], R: [[.365, 0], [.425, 2]] }, r: .0165, parts: [[[-.010, .0168], [.000, .0172], [.090, .0165], [.094, .0185], [.099, .0165], [.200, .0160], [.204, .0180], [.209, .0160], [.330, .0165], [.334, .0190], [.339, .0168], [.430, .0185], [.434, .0225], [.439, .0195], [.500, .0240], [.505, .0290], [.545, .0320]]], color: [.55, .36, .14], rings: [[.094, .0187], [.204, .0183], [.334, .0193], [.434, .0228]], blownEdge: true },
    quena: { range: [67, 91], low: 67, closed: FIVE, tilt: 42, holes: { L: [[.180, 0], [.235, 2]], R: [[.295, 0], [.345, 2]] }, r: .0115, parts: [[[-.006, .0112], [.000, .0118], [.120, .0117], [.372, .0116], [.378, .0110]]], color: [.72, .54, .27], rings: [[.060, .0126], [.150, .0125], [.268, .0125], [.366, .0125]], blownEdge: true },
    duduk: { range: [62, 81], low: 62, closed: SEVEN, tilt: 38, holes: { L: [[.150, 0], [.174, 1], [.198, 2]], R: [[.246, 0], [.270, 1], [.294, 2], [.318, 3]] }, r: .0125, parts: [[[.098, .0105], [.102, .0150], [.112, .0155], [.120, .0125], [.385, .0125], [.392, .0150], [.400, .0150]]], color: [.44, .22, .08], reed: true },
    bagpipe: { range: [67, 81], low: 67, closed: NINE, tilt: 24, holes: { L: [[.085, 0], [.110, 1], [.135, 2]], R: [[.180, 0], [.205, 1], [.230, 2], [.256, 3]] }, r: .0105, at: [.045, 1.155, -.235], parts: [[[0, .0100], [.010, .0125], [.030, .0095], [.060, .0088], [.270, .0120], [.300, .0150], [.320, .0215], [.326, .0220]]], color: ebony, bag: true },
    piccolo: { range: [74, 108], low: 74, closed: SIX, across: true, U: [-.955, -.165, -.245], holes: { L: [[.085, 0], [.105, 1], [.123, 2]], R: [[.152, 0], [.169, 1], [.186, 2]] }, r: .0078, parts: [[[-.045, .0060], [-.043, .0082], [-.012, .0085], [.055, .0082], [.250, .0072], [.262, .0085], [.266, .0080]]], color: [.10, .055, .045], keys: true, female: true },
    bansuri: { range: [59, 86], low: 59, closed: SIX, across: true, U: [-.940, -.175, -.290], holes: { L: [[.210, 0], [.240, 1], [.270, 2]], R: [[.330, 0], [.360, 1], [.390, 2]] }, r: .0145, parts: [[[-.105, .0140], [-.100, .0150], [.560, .0145], [.565, .0140]]], color: bamboo, thread: [[-.090, 5], [-.030, 4], [.060, 4], [.165, 4], [.450, 4], [.545, 5]], threadColor: [.45, .06, .06] },
    dizi: { range: [69, 95], low: 69, closed: SIX, across: true, U: [-.940, -.165, -.300], holes: { L: [[.205, 0], [.231, 1], [.257, 2]], R: [[.306, 0], [.332, 1], [.358, 2]] }, r: .0122, parts: [[[-.150, .0118], [-.146, .0126], [.430, .0122], [.434, .0116]]], color: [.50, .28, .11], thread: [[-.148, 6], [-.10, 5], [-.04, 5], [.03, 4], [.125, 5], [.175, 4], [.282, 3], [.395, 5], [.425, 6]], threadColor: [.06, .05, .05], membrane: .100, tassel: true, female: true },
  };
  function plan(kind, song) {
    const sp = SPECS[kind], events = W.onsets(song.notes).map(e => { const n = e.notes.at(-1), s = n[2] - sp?.low, q = sp ? sp.closed[((s % 12) + 12) % 12] : 0; return { t: e.t, end: e.end, p: n[2], v: n[3] / 127, q }; });
    return { kind, song, events };
  }
  const press = P => (S, t) => { const k = W.indexAt(P.events, t), a = P.events[Math.max(0, k)], b = P.events[k + 1]; return { a, b, k, on: k >= 0 && t < a.end }; };
  // Closing (0..1) of hole i, counted from the mouth: whole numbers closed, a half one shaded.
  const shut = (q, i) => clamp(q - i, 0, 1) >= 1 ? 1 : clamp(q - i, 0, 1) * .75;
  function pipeFrame(sp) {
    if (sp.across) { const U = unit(sp.U), N = W.ortho([0, .90, .42], U); return { O: add(LIPS, [0, -.011, -.003 - sp.r]), U, N }; }
    const a = sp.tilt * Math.PI / 180; return { O: sp.at || LIPS, U: [0, -Math.cos(a), -Math.sin(a)], N: [0, Math.sin(a), -Math.cos(a)] };
  }
  function pipeAt(P, t) {
    const sp = SPECS[P.kind], F = P.frame ||= pipeFrame(sp), { a, b, k, on } = press(P)(0, t), { O, U, N } = F, n = Object.values(sp.holes).flat().length, at = (d, o = 0) => add(O, add(mul(U, d), mul(N, o)));
    const gap = b ? b.t - a.t : 1, move = Math.min(.055, gap * .5), u = b ? smooth((t - b.t + move) / move) : 0;
    const closed = i => shut(a.q, i) + ((b ? shut(b.q, i) : 0) - shut(a.q, i)) * u, contacts = [];
    let index = 0; const hands = {};
    for (const h of ['L', 'R']) {
      const side = h === 'L' ? -1 : 1, list = sp.holes[h], toward = mul(U, -1); // the index finger is nearest the mouth
      // The hand comes up from beside the pipe, the knuckles higher than the wrist: the fingers curl
      // down on the holes in one bow and none of them bends back.
      const across = sp.across ? mul(unit(cross(U, N)), side * (cross(U, N)[2] > 0 ? -1 : 1)) : [side, 0, 0], rise = sp.across ? (side < 0 ? .62 : .60) : .56;
      const Y = unit(add(mul(across, Math.cos(rise)), mul(N, Math.sin(rise)))), Z = W.ortho(N, Y);
      const mean = list.reduce((s, x) => s + x[0], 0) / list.length, meanX = list.reduce((s, x) => s + WH.ROOT[x[1]][0], 0) / list.length, knuckle = sp.r + .013;
      const wrist = add(add(add(at(mean, knuckle), mul(across, sp.across ? -.050 : -.056)), mul(Y, -.071)), mul(toward, -meanX)), hp = W.frame(side, wrist, Y, Z);
      const targets = [[.024, .128, -.030], [.008, .136, -.028], [-.010, .130, -.030], [-.028, .110, -.034]].map(hp), w = [0, 0, 0, 0, 0];
      for (const [d, f] of list) { const c = closed(index++), p = at(d, sp.r + .0055); targets[f] = add(p, mul(N, .015 * (1 - c))); w[f] = .5; if (c > .99) contacts.push({ hand: h, hole: index - 1, point: p }); }
      const idle = [0, 1, 2, 3].filter(f => !list.some(x => x[1] === f)); for (const f of idle) { const near = list.reduce((m, x) => (Math.abs(x[1] - f) < Math.abs(m[1] - f) ? x : m)), d = near[0] + (f - near[1]) * .021; targets[f] = at(d, sp.r + .010); w[f] = .15; }
      const under = sp.across ? .95 : .35, thumb = add(at(list[0][0] + (sp.across ? .018 : .012), -(sp.r + .0065) * Math.cos(under)), mul(across, -(sp.r + .0065) * Math.sin(under))); w[4] = .35; // on the near side, below
      hands[h] = W.reachHand(side, wrist, Y, Z, targets, w, thumb, add(mul(toward, .5), mul(N, -.6)), 6);
    }
    const breath = on ? 1 : 0, S = { kind: P.kind, time: t, handL: hands.L, handR: hands.R, contacts, plan: P, frame: F, sounding: on ? a.p : null };
    S.armL = W.arm(-1, hands.L.wrist, sp.across ? [.65, -.85, -.35] : sp.bag ? [1, -.25, .05] : [.75, -.85, .15]); S.armR = W.arm(1, hands.R.wrist, sp.across ? [-.55, -.90, .25] : [-.75, -.85, .15]);
    const pitch = sp.across ? .10 : sp.bag ? .02 : .13, mouth = sp.bag || sp.across ? LIPS : O, yaw = Math.PI + (sp.across ? .16 : 0);
    S.head = WH.embouchure(mouth, sp.female, { pitch, yaw, roll: sp.across ? -.05 : 0 }, sp.blownEdge ? 0 : .004); S.expression = { energy: breath * (a?.v || 0) * .5 };
    S.cameraSubjects = { body: at(.22), mouth };
    return W.settle(S, { posture: 'stand', time: t, fixedHead: true });
  }
  // Coordinates of a mesh turned along the axis.
  const localTube = (key, profile, opts) => W.once('wind:' + key, () => WS.turned(profile, d => [d, 0, 0], { sides: 22, up: [0, 0, 1], ...opts }));
  function drawPipe(R, S) {
    const sp = SPECS[S.kind], { O, U, N } = S.frame, B = cross(N, U), F = { U, V: B, W: N, O }, at = (d, n = 0, b = 0) => add(O, add(add(mul(U, d), mul(N, n)), mul(B, b)));
    sp.parts.forEach((p, i) => WS.draw(R, localTube(S.kind + i, p, { open: .05, wall: .0022 }), sp.color, F, sp.metal || .28));
    if (sp.head) { WS.draw(R, localTube(S.kind + 'h', [[sp.head.from, .0040], [sp.head.from + .010, .0068], [sp.head.from + .026, sp.head.r], [sp.head.to, sp.head.r], [sp.head.to + .004, sp.head.r - .001]]), sp.head.color, F, .3); }
    if (sp.window) R.oriented('box', at(sp.window, sp.head ? sp.head.r : .0165), [.010, .008, .0030], [.02, .015, .01], 0, U, B, N);
    if (sp.reed) { R.segment(at(-.004), at(.060), .0085, [.72, .55, .26], 'forearm', .1); R.oriented('box', at(.012), [.045, .022, .0070], [.74, .58, .28], .1, U, B, N); R.segment(at(.055), at(.100), .0078, [.70, .52, .24], 'column'); R.segment(at(.042), at(.050), .0098, [.36, .18, .08], 'column'); }
    for (const [d, r] of sp.rings || []) R.segment(at(d - .0022), at(d + .0022), r, S.kind === 'shakuhachi' ? [.46, .29, .11] : S.kind === 'quena' ? [.60, .12, .08] : ivory, 'column', .2);
    for (const [d, n] of sp.thread || []) R.segment(at(d - n * .0012), at(d + n * .0012), sp.r + .0009, sp.threadColor, 'column', .2);
    let i = 0; for (const h of ['L', 'R']) for (const [d] of sp.holes[h]) { if (sp.keys) { R.segment(at(d, sp.r), at(d, sp.r + .0035), .0058, silver, 'column', .9); } else R.segment(at(d, sp.r - .0015), at(d, sp.r + .0004), S.kind === 'bagpipe' ? .0034 : .0042, [.02, .015, .01], 'column'); i++; }
    if (sp.keys) { R.segment(at(.075, sp.r + .001, sp.r), at(.235, sp.r + .001, sp.r), .0016, silver, 'column', .9); R.segment(at(.058), at(.066), .0092, silver, 'column', .9); for (const d of [.215, .235]) R.segment(at(d, sp.r), at(d, sp.r + .004), .0052, silver, 'column', .9); }
    if (sp.across) { R.segment(at(0, sp.r - .002), at(0, sp.r + .0006), .0048, [.02, .015, .01], 'column'); if (sp.membrane) R.oriented('sphere', at(sp.membrane, sp.r), [.0055, .0045, .0010], ivory, .3, U, B, N); }
    if (sp.tassel) { const p = at(.415, -sp.r); R.bone(p, add(p, [0, -.05, 0]), .0014, [.72, .08, .08]); R.ball(add(p, [0, -.055, 0]), [.008, .008, .008], [.72, .08, .08], .2); R.segment(add(p, [0, -.060, 0]), add(p, [0, -.150, 0]), .0085, [.72, .08, .08], 'forearm'); }
    if (sp.bag) drawBag(R, S, at);
  }
  function drawBag(R, S, at) { // Great Highland pipes: bag under the left arm, three drones on the shoulder
    const tartan = [.13, .055, .075], c = [.216, 1.152, -.074], X = unit([-.42, .05, -.90]), Y = W.ortho([0, 1, 0], X), breath = 1 + .03 * Math.sin(S.time * 1.3);
    R.oriented('sphere', c, [.160, .080 * breath, .042 * breath], tartan, .05, X, Y, cross(X, Y)); R.segment(add(c, mul(X, .15)), at(.004), .026, tartan, 'forearm');
    for (let i = -3; i <= 3; i++) R.oriented('sphere', add(c, mul(X, i * .039)), [.0030, .0812 * breath * Math.sqrt(1 - (i * .039 / .160) ** 2), .0432 * breath * Math.sqrt(1 - (i * .039 / .160) ** 2)], i % 2 ? [.62, .50, .16] : [.08, .24, .16], .05, X, Y, cross(X, Y));
    const stick = (a, b, r, rings) => { const d = unit(sub(b, a)), l = Math.hypot(...sub(b, a)); R.segment(a, b, r, ebony, 'column', .35); for (const u of rings) { const p = add(a, mul(d, l * u)); R.segment(add(p, mul(d, -.010)), add(p, mul(d, .010)), r * 1.75, ivory, 'column', .3); R.segment(add(p, mul(d, .010)), add(p, mul(d, .016)), r * 1.45, silver, 'column', .85); } };
    stick(add(c, add(mul(X, .10), [0, .055, 0])), [0, 1.520, -.114], .0075, [.12, .85]);
    for (const [dx, len, z] of [[.055, .82, .035], [.135, .46, .010], [.195, .46, -.010]]) { const a = [.150, 1.205, -.165 + z * .3], b = add(a, mul(unit([dx + .04, 1, .37]), len)); stick(a, b, .0105, len > .6 ? [.10, .34, .40, .64, .70, .97] : [.16, .52, .62, .96]); const d = unit(sub(b, a)); R.segment(add(b, mul(d, -.05)), b, .0165, ebony, 'fingertip', .35); }
    R.segment([.203, 1.605, -.024], [.262, 1.600, -.034], .0022, [.62, .50, .16]);
  }

  // ---- Pan flute ----------------------------------------------------------------
  const white = p => Math.floor(p / 12) * 7 + [0, .5, 1, 1.5, 2, 3, 3.5, 4, 4.5, 5, 5.5, 6][p % 12];
  const PAN = { n: 22, step: .0158, low: white(67) };
  const panX = p => (white(p) - PAN.low - (PAN.n - 1) / 2) * PAN.step; // the high pipes lie to the player's left
  function slide(P, t, x) { const list = P.slide ||= P.events.map(e => ({ t: e.t, p: [x(e.p), 0, 0] })); const q = W.track(list, t, 1.0); return q ? q[0] : 0; }
  function panAt(P, t) {
    const dx = clamp(-slide(P, t, panX), -.20, .20), { a, on } = press(P)(0, t), O = add(LIPS, [dx, -.012, -.012]), half = PAN.n * PAN.step / 2;
    const place = (x, y, z) => add(O, [x, y, z]);
    // Each end between the fingers, flat on the front, and the thumb behind.
    const hold = (side, mid) => {
      const Y = unit([side, .18, .10]), Z = W.ortho([-side * .10, 0, -1], Y), x = q => side * (q - half), tips = [.038, .044, .040, .030].map((q, i) => place(x(q), mid + .027 - i * .018, -.0155 - .10 * 1.6 * (half - q) ** 2));
      return W.reachHand(side, place(x(-.072), mid - .012, -.052), Y, Z, tips, [.5, .5, .5, .4, .3], place(x(.020), mid + .022, .0145 - .16 * half * half), [0, .5, .8]);
    };
    const handL = hold(-1, -.052), handR = hold(1, -.105);
    const S = { kind: 'panflute', time: t, handL, handR, armL: W.arm(-1, handL.wrist, [.7, -.9, .1]), armR: W.arm(1, handR.wrist, [-.7, -.9, .1]), plan: P, O, sounding: on ? a.p : null };
    S.head = WH.embouchure(LIPS, true, { pitch: .10, yaw: Math.PI + dx * .5, roll: 0 }, 0); S.expression = { energy: on ? a.v * .5 : 0 }; S.cameraSubjects = { body: O, mouth: LIPS };
    return W.settle(S, { posture: 'stand', time: t, fixedHead: true });
  }
  function drawPan(R, S) {
    const O = S.O, half = PAN.n * PAN.step / 2, len = i => .058 + .175 * Math.pow(.905, i), curve = x => .10 * x * x; // slightly bowed towards the player
    for (let i = 0; i < PAN.n; i++) { const x = (i - (PAN.n - 1) / 2) * PAN.step, z = curve(x) * -1.6, top = add(O, [x, 0, z]), r = .0074, l = len(i); R.segment(top, add(top, [0, -l, 0]), r, i % 2 ? [.68, .46, .19] : [.62, .40, .15], 'column', .2); R.segment(add(top, [0, .0002, 0]), add(top, [0, .0008, 0]), r * .72, [.03, .02, .012], 'column'); }
    let last = null; for (let i = 0; i <= 10; i++) { const x = -half + 2 * half * i / 10, p = add(O, [x, -.034, curve(x) * -1.6 - .0085]); if (last) R.oriented('box', mul(add(last, p), .5), [Math.hypot(...sub(p, last)) + .002, .012, .004], [.30, .13, .05], .2, unit(sub(p, last)), [0, 1, 0], cross(unit(sub(p, last)), [0, 1, 0])); last = p; }
  }
  // ---- Harmonica ------------------------------------------------------------------
  const harpX = p => (clamp((p - 60) / 36, 0, 1) - .5) * .078; // ten holes, the low ones at the player's left on a harmonica held the usual way
  function harmonicaAt(P, t) {
    const dx = slide(P, t, harpX), { a, on } = press(P)(0, t), O = add(LIPS, [dx, -.006, -.010]), wah = on ? .5 + .5 * Math.sin((t - a.t) * (a.end - a.t > .5 ? 26 : 8)) : .3, at = (x, y, z) => add(O, [x, y, z]);
    const YL = unit([-.72, .30, -.34]), ZL = W.ortho([.35, .55, -.72], YL), wl = at(.114, -.042, -.020);
    const handL = W.reachHand(-1, wl, YL, ZL, [at(.012, .017, -.020), at(-.004, .014, -.042), at(-.004, -.006, -.054), at(.004, -.026, -.056)], [.6, .4, .3, .2, .6], at(.030, -.017, -.008), [.3, -.5, .5]);
    const YR = unit([.62, .42, -.40]), ZR = W.ortho([-.55, .20, -.80], YR), open = .020 * wah, wr = at(-.118 - open, -.070, -.034 - open * .4);
    const handR = W.reachHand(1, wr, YR, ZR, [at(-.026 - open, .006, -.052 - open), at(-.018 - open, -.012, -.066 - open), at(-.012 - open, -.030, -.070 - open), at(-.010 - open, -.048, -.066 - open)], [.3, .3, .3, .2, .5], at(-.046, -.014, -.010), [-.4, .2, .8]);
    const S = { kind: 'harmonica', time: t, handL, handR, armL: W.arm(-1, handL.wrist, [.55, -1, -.05]), armR: W.arm(1, handR.wrist, [-.55, -1, -.05]), plan: P, O, sounding: on ? a.p : null };
    S.head = WH.embouchure(LIPS, false, { pitch: .13, yaw: Math.PI, roll: .03 }, .003); S.expression = { energy: on ? a.v * .6 : 0 }; S.cameraSubjects = { body: O, mouth: LIPS };
    return W.settle(S, { posture: 'stand', time: t, fixedHead: true });
  }
  function drawHarmonica(R, S) {
    const O = S.O, b = (x, y, z, w, h, d, c, m = 0) => R.box(add(O, [x, y, z]), [w, h, d], c, m);
    b(0, 0, -.011, .102, .0075, .026, [.30, .13, .05], .2); for (const s of [-1, 1]) { R.piece('cushion', add(O, [0, s * .0075, -.012]), [.051, .0062, .0135], silver, 0, 0, 0, .85); } for (let i = 0; i < 10; i++) b(-.0405 + i * .009, 0, .0022, .0058, .0056, .001, [.02, .015, .012]);
  }
  // ---- Didgeridoo -------------------------------------------------------------------
  const DU = unit([-.06, -.545, -.83]), DN = W.ortho([0, 1, 0], DU);
  function didgeAt(P, t) {
    const O = LIPS, at = d => add(O, mul(DU, d)), { a, on } = press(P)(0, t), pulse = on ? Math.sin((t - a.t) * 18) * .001 : 0;
    const handL = W.fist(-1, at(.255), mul(DU, -1), unit([.80, -.35, -.2]), .024), handR = W.fist(1, at(.385), mul(DU, -1), unit([-.80, -.30, -.2]), .025);
    const S = { kind: 'didgeridoo', time: t, handL, handR, armL: W.arm(-1, handL.wrist, [.9, -.6, .1]), armR: W.arm(1, handR.wrist, [-.9, -.6, .1]), plan: P, sounding: on ? a.p : null };
    S.head = WH.embouchure(add(O, [0, pulse, 0]), false, { pitch: .14, yaw: Math.PI, roll: 0 }, .003); S.expression = { energy: on ? a.v * .7 : 0 }; S.cameraSubjects = { body: at(.45), mouth: O };
    return W.settle(S, { posture: 'cross', time: t, sway: false, fixedHead: true });
  }
  function drawDidge(R, S) {
    const F = { U: DU, V: cross(DN, DU), W: DN, O: LIPS }, prof = []; for (let i = 0; i <= 26; i++) { const u = i / 26; prof.push([u * 1.24, .0225 + .0045 * u + .022 * u ** 5 + .0011 * Math.sin(i * 2.4)]); }
    WS.draw(R, localTube('didge', [[-.004, .0190], ...prof.slice(1).map(p => p), [1.245, .050]], { open: .12, wall: .006 }), [.42, .20, .08], F, .25); const at = d => add(LIPS, mul(DU, d));
    R.segment(at(-.006), at(.010), .0250, [.20, .12, .05], 'column', .1); // beeswax
    for (const [d, w, c] of [[.52, .02, [.85, .78, .62]], [.56, .008, [.62, .12, .06]], [.60, .035, [.12, .08, .06]], [.68, .008, [.85, .78, .62]], [.80, .05, [.72, .42, .10]], [.92, .008, [.85, .78, .62]], [1.02, .035, [.62, .12, .06]]]) R.segment(at(d - w / 2), at(d + w / 2), .0288 + .022 * (d / 1.24) ** 5 + .003, c, 'column', .1);
    for (let i = 0; i < 24; i++) { const a = i * .78, d = .72 + (i % 3) * .02, r = .0310; R.ball(add(at(d), add(mul(F.V, Math.cos(a) * r), mul(F.W, Math.sin(a) * r))), [.0034, .0034, .0034], [.88, .82, .66]); }
  }
  // ---- Alphorn ----------------------------------------------------------------------
  const AU = unit([-.52, -.405, -.80]), AN = W.ortho([0, 1, 0], AU);
  function alphornAt(P, t) {
    const at = d => add(LIPS, mul(AU, d)), { a, on } = press(P)(0, t), handL = W.fist(-1, at(.300), mul(AU, -1), unit([.75, -.45, -.1]), .018), handR = W.fist(1, at(.520), mul(AU, -1), unit([-.65, -.60, .1]), .0195);
    const S = { kind: 'alphorn', time: t, handL, handR, armL: W.arm(-1, handL.wrist, [.8, -.8, .1]), armR: W.arm(1, handR.wrist, [-.8, -.8, .1]), plan: P, view: 1.5, sounding: on ? a.p : null };
    S.head = WH.embouchure(LIPS, false, { pitch: .06, yaw: Math.PI + .5, roll: 0 }, .002); S.expression = { energy: on ? a.v * .8 : 0 }; S.cameraSubjects = { body: at(1.2), mouth: LIPS, bell: at(3.2) };
    return W.settle(S, { posture: 'stand', time: t, sway: false, fixedHead: true });
  }
  function drawAlphorn(R, S) {
    const m = W.once('alphorn', () => { // straight to the floor, then the grown-round bell
      const pts = []; for (let i = 0; i <= 22; i++) pts.push([.040 + i * .134, 0, 0]); const L = pts.at(-1)[0];
      for (const [x, z] of [[.12, .004], [.22, .022], [.31, .060], [.385, .118], [.435, .190], [.460, .262]]) pts.push([L + x, 0, z]);
      const path = WS.curve(pts, 3), n = path.length, r = path.map((_, i) => { const u = i / (n - 1); return .0125 + .026 * u + (u > .84 ? .062 * ((u - .84) / .16) ** 2.1 : 0); });
      return { horn: WS.tube(path, r, { sides: 26, up: [0, 1, 0], open: .16, wall: .007 }), cup: WS.cup(d => [d - .006, 0, 0], { rim: .0135, length: .055, shank: .0065 }), path, r };
    });
    const V = cross(AN, AU), F = { U: AU, V, W: AN, O: LIPS }; WS.draw(R, m.horn, [.66, .43, .18], F, .22); WS.draw(R, m.cup, [.42, .20, .08], F, .3);
    const p = d => add(LIPS, mul(AU, d)); for (const d of [.16, .75, 1.35, 1.95, 2.50, 2.90]) R.segment(p(d), p(d + .045), .0145 + .0105 * d / 1.25 + .0010, [.34, .17, .07], 'column', .15);
    const foot = p(3.02); R.box([foot[0], .012, foot[2]], [.10, .024, .10], [.34, .17, .07], .1); R.segment([foot[0], .01, foot[2]], add(foot, [0, -.03, 0]), .012, [.34, .17, .07], 'column');
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, q = add(LIPS, add(mul(AU, 3.30), mul(AN, .075))), c = add(q, add(mul(V, Math.cos(a) * .022), mul(unit([.2, .9, .4]), Math.sin(a) * .022 + .02))); }
  }

  const DRESS = { recorder: { attire: { style: 'open', open: [.80, .78, .72], top: [.11, .13, .10], trousers: [.07, .065, .06] } }, tinwhistle: { attire: { style: 'vest', tie: 'none', top: [.09, .22, .13], trousers: [.10, .11, .14], open: [.80, .77, .68] } }, quena: { attire: { style: 'vest', trim: [.80, .52, .12], top: [.40, .10, .12], trousers: [.10, .09, .09], open: [.78, .62, .30] } }, shakuhachi: { attire: { style: 'kimono', accent: [.055, .055, .065], trim: [.60, .58, .50], top: [.095, .10, .14], trousers: [.28, .27, .26] } }, duduk: { attire: { style: 'vest', trim: [.68, .50, .18], top: [.30, .055, .060], trousers: [.050, .045, .045], open: [.72, .66, .52] } },
    bagpipe: { attire: { style: 'kilt', top: [.055, .10, .085], trousers: [.17, .06, .08], open: [.80, .79, .74] } }, piccolo: { female: true, attire: { gown: [.17, .07, .18] } }, bansuri: { attire: { style: 'kurta', trim: [.66, .36, .10], top: [.76, .66, .42], trousers: [.72, .70, .64] } }, dizi: { female: true, attire: { style: 'qipao', gown: [.52, .16, .12] } } };
  for (const kind in SPECS) W.register(kind, { range: SPECS[kind].range, plan: song => plan(kind, song), stateAt: pipeAt, draw: (R, S, opts) => W.draw(R, S, opts, { ...DRESS[kind], instrument: drawPipe, blow: false }) });
  const other = (kind, range, at, paint, dress, blow) => W.register(kind, { range, plan: song => plan(kind, song), stateAt: at, draw: (R, S, opts) => W.draw(R, S, opts, { ...dress, instrument: paint, blow }) });
  other('panflute', [67, 98], panAt, drawPan, { female: true, attire: { gown: [.46, .19, .055] } }, false);
  other('harmonica', [60, 96], harmonicaAt, drawHarmonica, { attire: { style: 'shirt', top: [.105, .15, .27], trousers: [.075, .080, .11] } }, false);
  other('didgeridoo', [38, 57], didgeAt, drawDidge, { attire: { style: 'shirt', top: [.46, .17, .055], trousers: [.16, .13, .10] } }, false);
  other('alphorn', [41, 77], alphornAt, drawAlphorn, { attire: { style: 'vest', tie: 'none', trim: [.52, .10, .09], top: [.075, .075, .095], trousers: [.085, .075, .070], open: [.84, .82, .76] } }, false);
})();
