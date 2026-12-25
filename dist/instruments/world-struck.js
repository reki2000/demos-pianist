'use strict';
/* Struck and hand-played instruments: vibraphone (four mallets), steelpan, balafon,
 * hammered dulcimer and taiko with sticks (stick-hands.js); djembe and tabla with the bare
 * hands; kalimba with the thumbs. Places are given in floor coordinates and raised by the
 * player's DROP into the coordinates of the pose. */
(() => {
  const W = window.World, SH = window.StickHands, K = window.Kin, { add, sub, mul, dot, cross, unit, clamp, lerp, smooth } = K;
  const chrome = [.78, .79, .82], brass = [.78, .61, .27], ebony = [.035, .034, .040], hide = [.87, .79, .63], cord = [.86, .82, .70], wood = [.45, .20, .075];
  const isSharp = m => [1, 3, 6, 8, 10].includes(m % 12), white = m => Math.floor(m / 12) * 7 + [0, .5, 1, 1.5, 2, 3, 3.5, 4, 4.5, 5, 5.5, 6][m % 12];
  const hitAt = (S, k) => { const h = S.plan.hits.get(k); if (!h) return 9; const i = W.indexAt(h, S.time); return i < 0 ? 9 : S.time - h[i].t; };
  const ring = (R, c, r, y, w, color, m = 0, n = 28) => { let last = null; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, p = [c[0] + Math.cos(a) * r, y, c[2] + Math.sin(a) * r]; if (last) R.bone(last, p, w, color, m); last = p; } };
  const up = (F, p) => add(F.O, add(add(mul(F.U, p[0]), mul(F.V, p[1])), mul(F.W, p[2])));

  // ---- Layouts: pitch -> { p: struck point on the surface } ------------------------
  const VIB = { low: 53, high: 89, step: .0520, y: .885 };
  const vib = m => { const w = white(m), len = .335 - (w - white(53)) * .0072; return { x: (white(71) - w) * VIB.step, len, y: VIB.y + (isSharp(m) ? .034 : 0), z: isSharp(m) ? -.560 - len * .18 : -.330 - .335 * .5 + (.335 - len) * .16 }; };
  // Steelpan: the notes run round the rim in fifths, their octaves on the inside.
  const PAN = { c: [0, .975, -.415], r: .285, deep: .112 };
  const pan = m => { const o = m < 72 ? 0 : m < 84 ? 1 : 2, a = Math.PI / 2 + ((m * 7) % 12) / 12 * Math.PI * 2 * -1, r = [.222, .132, .062][o]; return { a, o, r, x: PAN.c[0] - Math.cos(a) * r, y: panY(r), z: PAN.c[2] + Math.sin(a) * r }; };
  const panY = r => PAN.c[1] - PAN.deep * (1 - (r / PAN.r) ** 2);
  const DUL = { y: .705, z: -.150 }; // z: how far in front of the lap the first strings are
  const dulcimer = m => { const w = Math.round(white(m) * 2) / 2, i = w - white(50); if (i < 8) return { x: -.150 - .010 * i, z: DUL.z - .245 - i * .030, i, bank: 0 }; if (i < 15) return { x: .010 + .003 * i, z: DUL.z - .245 - (i - 8) * .032, i, bank: 1 }; return { x: .235 - .006 * (i - 15), z: DUL.z - .245 - (i - 15) * .032, i, bank: 2 }; };
  const TAIKO = { // pitch -> drum
    36: { c: [0, 0.830, -.560], r: .215, spot: [0, .07] }, 38: { c: [0, 0.830, -.560], r: .215, spot: [0, .170], rim: 1 }, 41: { c: [.500, 0.770, -.440], r: .205, spot: [-.06, .06] }, 45: { c: [-.480, 0.830, -.440], r: .165, spot: [.04, .05] }, 50: { c: [-.300, 0.990, -.690], r: .115, spot: [0, .03] }, 53: { c: [.300, 0.990, -.690], r: .105, spot: [0, .03] },
  };
  const taiko = m => TAIKO[m] || TAIKO[Object.keys(TAIKO).reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a))];
  const balaPitch = song => { const used = song.notes.map(n => n[2]); let lo = Math.min(...used), hi = Math.max(...used); const list = []; for (let m = lo - 6; m <= hi + 6; m++) if (!isSharp(((m - (song.tuning?.[0] || 0)) % 12 + 12) % 12)) list.push(m); while (list.length > 21) { if (lo - list[0] > list.at(-1) - hi) list.shift(); else list.pop(); } return list; };
  const HEAD = { vibraphone: .0150, steelpan: .0095, balafon: .0145, dulcimer: .0050, taiko: .0125 };

  const SPECS = {
    vibraphone: { posture: 'stand', pairs: true, range: [53, 89], hold: { reach: .335 }, spot: m => { const b = vib(m); return [b.x, b.y + .008, b.z + (isSharp(m) ? .035 : .010)]; }, walk: .75, idle: .16 },
    steelpan: { posture: 'stand', range: [60, 89], hold: { reach: .140, length: .225, radius: .0065, slope: .74 }, spot: m => { const b = pan(m); return [b.x, b.y + .002, b.z]; }, lift: .085, idle: .10 },
    balafon: { posture: 'kneel', range: [48, 84], pitches: [48, 50, 53, 55, 57, 60, 62, 65, 67, 69, 72, 74, 77, 79], hold: { reach: .250, length: .360, radius: .0085, slope: .20 }, bars: true, spot: (m, P) => { const i = P.bars.reduce((b, x, k) => (Math.abs(x - m) < Math.abs(P.bars[b] - m) ? k : b), 0); return [balaX(P, i), .275, -.545]; }, lift: .115, idle: .18, walk: .0 },
    dulcimer: { posture: 'chair', range: [50, 83], pitches: [50, 52, 54, 55, 57, 59, 61, 62, 64, 66, 67, 69, 71, 73, 74, 76, 78, 79, 81], hold: { reach: .175, length: .235, radius: .0040, slope: .24 }, spot: m => { const b = dulcimer(m); return [b.x, DUL.y + .012, b.z]; }, lift: .055, idle: .13 },
    taiko: { posture: 'stand', range: [36, 53], pitches: [36, 36, 36, 38, 41, 45, 50, 53], hold: { reach: .265, length: .385, radius: .0115, slope: .34 }, spot: m => { const d = taiko(m); return [d.c[0] + d.spot[0], d.c[1] + (d.rim ? .012 : 0), d.c[2] + d.spot[1] + (d.rim ? .030 : 0)]; }, lift: .230, idle: .17 },
  };
  const balaX = (P, i) => ((P.bars.length - 1) / 2 - i) * .0535;
  function plan(kind, song) {
    const sp = SPECS[kind], P = { kind, song, hits: new Map() }, drop = W.DROP[sp.posture], h = HEAD[kind];
    if (sp.bars) P.bars = balaPitch(song);
    const strokes = [];
    for (const n of song.notes) { const p = add(sp.spot(n[2], P), [0, drop + h, 0]); if (!P.hits.has(n[2])) P.hits.set(n[2], []); P.hits.get(n[2]).push({ t: n[0] }); // long notes roll on the pan and the drums
      const rolls = (kind === 'steelpan' && n[1] > .75) ? Math.floor(n[1] / .085) : 1; for (let k = 0; k < rolls; k++) strokes.push({ t: n[0] + k * n[1] / rolls, p, v: n[3] / 127 * (k ? .4 : 1), m: n[2], at: () => p }); }
    strokes.sort((a, b) => a.t - b.t || a.m - b.m);
    const count = Math.ceil(song.duration * 10) + 20, want = []; let sum = 0, a = 0;
    for (let k = 0; k < count; k++) { while (a < strokes.length && strokes[a].t <= k * .1 + .5) { sum += (strokes[a].p[0] - sum) * .10; a++; } want.push(clamp(sum * (sp.walk || 0), -.40, .40)); }
    for (const [from, to, d] of [[1, count, 1], [count - 2, -1, -1]]) for (let k = from; k !== to; k += d) want[k] = want[k - d] + (want[k] - want[k - d]) * .16;
    P.step = want; const y = sp.spot(kind === 'taiko' ? 36 : Math.round((sp.range[0] + sp.range[1]) / 2), P), rest = s => [s * sp.idle, y[1] + drop + h, y[2] + .02];
    if (sp.pairs) { const home = x => [x, VIB.y + h + .012, -.500]; P.home = { RH: [home(-.21), home(-.085)], LH: [home(.21), home(.085)] }; P.hands = SH.assignPairs(strokes, P.home, home); return P; }
    P.rest = { RH: rest(-1), LH: rest(1) }; const who = SH.assign(strokes, P.rest), hands = { RH: [], LH: [] }; strokes.forEach((s, i) => hands[who[i]].push(s)); for (const k in hands) hands[k] = SH.playable(hands[k], 2.6); P.hands = hands; return P;
  }
  function stateAt(P, t) {
    const sp = SPECS[P.kind], k = clamp(t * 10, 0, P.step.length - 1), i = Math.floor(k), x = P.step[i] + ((P.step[i + 1] ?? P.step[i]) - P.step[i]) * (k - i), to = p => sub(p, [x, 0, 0]);
    const side = right => {
      const s = right ? -1 : 1, id = right ? 'RH' : 'LH', shoulder = right ? W.SHOULDER.R : W.SHOULDER.L, elbow = [s * .262, 1.125, -.005];
      if (sp.pairs) { const q = SH.pairPath(P.hands[id], t, P.home[id].map(p => add(p, [x, 0, 0]))); return SH.holdPair(right, q.map(m => to(m.p)), q.map(m => m.lift), shoulder, elbow, sp.hold); }
      const q = SH.path(P.hands[id], t, add(P.rest[id], [x, 0, 0]), sp.lift), hold = from => SH.hold(right, to(q.p), q.lift, from, elbow, sp.hold), h = hold(shoulder);
      if (!(h.arm.error > .001)) return h; const v = unit(sub(h.arm.wrist, shoulder)); return hold(add(shoulder, mul(v, Math.min(.09, h.arm.error + .002)))); // the shoulder goes along
    };
    const L = side(false), R = side(true), sticks = [L, R].flatMap(h => h.sticks || [h.stick]), look = mul(sticks.map(m => m.tip).reduce(add), 1 / sticks.length);
    const S = { kind: P.kind, time: t, handL: L.hand, handR: R.hand, armL: L.arm, armR: R.arm, sticks, plan: P, shift: [x, 0, 0] };
    S.head = { pos: [clamp(look[0] * .06, -.02, .02), 1.585, -.034], pitch: .26, yaw: Math.PI - clamp(look[0] * .7, -.3, .3), roll: 0 }; S.cameraSubjects = { body: look, mallets: look };
    return W.settle(S, { posture: sp.posture, time: t, sway: false, shift: [x, 0, 0] });
  }
  const MALLET = { vibraphone: { head: [.10, .16, .36], shaft: [.74, .55, .28], r: .0040 }, steelpan: { head: [.10, .09, .10], shaft: [.72, .52, .26], r: .0055 }, balafon: { head: [.16, .11, .08], shaft: [.60, .38, .16], r: .0075 }, dulcimer: { head: [.40, .20, .09], shaft: [.40, .20, .09], r: .0032 }, taiko: { head: [.80, .62, .36], shaft: [.80, .62, .36], r: .0115 } };
  function sticks(R, S) {
    const m = MALLET[S.kind], h = HEAD[S.kind]; for (const s of S.sticks) { R.segment(s.butt, s.tip, m.r, m.shaft, 'column', .15);
      if (S.kind === 'taiko') R.ball(s.tip, [h, h, h], m.head, .15); else if (S.kind === 'dulcimer') { const d = unit(sub(s.tip, s.butt)), X = W.ortho([1, 0, 0], d); R.oriented('sphere', s.tip, [.0085, h, .0190], m.head, .2, X, cross(d, X), d); } else R.ball(s.tip, [h, h * .92, h], m.head, .05); }
  }
  // ---- Instruments ------------------------------------------------------------------
  function drawVibraphone(R, S) {
    const bar = [.50, .49, .45], motor = S.time * 4.2;
    for (let m = VIB.low; m <= VIB.high; m++) { const b = vib(m), age = hitAt(S, m), y = b.y - (age < .2 ? .0014 * Math.sin(age * 140) * Math.exp(-age * 14) : 0); R.box([b.x, y, b.z], [.0405, .0120, b.len], age < .35 ? mul(bar, 1.5) : bar, .85); for (const s of [-.28, .28]) R.segment([b.x, y + .006, b.z + s * b.len], [b.x, y + .010, b.z + s * b.len], .0030, [.85, .83, .74], 'column');
      const len = .52 * 2 ** (-(m - 53) / 24) + .05, zz = b.z; R.segment([b.x, b.y - .050, zz], [b.x, b.y - .050 - len, zz], .0190, [.76, .66, .42], 'column', .8); const a = motor + (isSharp(m) ? 1.57 : 0); R.oriented('box', [b.x, b.y - .047, zz], [.034, .002, Math.abs(Math.cos(a)) * .032 + .003], chrome, .8, [1, 0, 0], [0, 1, 0], [0, 0, 1]); }
    const L = vib(53), H = vib(89), rail = (z0, z1, y) => R.segment([L.x + .05, y, z0], [H.x - .05, y, z1], .0085, ebony, 'column', .3); rail(-.365, -.40, .866); rail(-.60, -.565, .866); rail(-.545, -.585, .900); rail(-.735, -.665, .900);
    for (const [x, z0, z1] of [[L.x + .085, -.30, -.80], [H.x - .085, -.36, -.72]]) { R.box([x, .860, (z0 + z1) / 2], [.045, .075, z0 - z1], ebony, .4); for (const z of [z0 - .02, z1 + .02]) { R.segment([x, .85, z], [x, .075, z], .016, chrome, 'column', .85); R.segment([x - .014, .040, z], [x + .014, .040, z], .038, ebony, 'column', .3); } R.segment([x, .20, z0 - .02], [x, .20, z1 + .02], .012, chrome, 'column', .85); }
    R.segment([L.x + .08, .20, -.55], [H.x - .08, .20, -.55], .012, chrome, 'column', .85); R.oriented('box', [0, .075, -.30], [.42, .012, .055], chrome, .85, [1, 0, 0], unit([0, 1, .25]), unit([0, -.25, 1])); R.segment([0, .08, -.32], [0, .20, -.55], .008, chrome, 'column', .85);
  }
  function drawPan(R, S) {
    const c = PAN.c, metal = [.36, .37, .40], bowl = W.once('pan', () => { const pr = []; for (let i = 0; i <= 18; i++) { const r = PAN.r * i / 18; pr.push([r, panY(r) - c[1]]); } return W.lathe(pr, 48); });
    W.mesh(R, bowl, metal, { U: [1, 0, 0], V: [0, 1, 0], W: [0, 0, 1], O: c }, .9); W.mesh(R, W.once('pan-in', () => { const pr = []; for (let i = 18; i >= 0; i--) { const r = PAN.r * i / 18; pr.push([r, panY(r) - c[1] + .0006]); } return W.lathe(pr, 48); }), metal, { U: [1, 0, 0], V: [0, 1, 0], W: [0, 0, 1], O: c }, .9);
    W.mesh(R, W.once('pan-skirt', () => W.lathe([[PAN.r, -.155], [PAN.r + .001, -.05], [PAN.r + .001, 0], [PAN.r - .001, .002]], 48)), [.42, .43, .46], { U: [1, 0, 0], V: [0, 1, 0], W: [0, 0, 1], O: c }, .85); ring(R, c, PAN.r + .003, c[1] + .001, .0075, chrome, .9, 36); ring(R, c, PAN.r + .001, c[1] - .155, .0040, chrome, .9, 36);
    for (let m = 60; m <= 89; m++) { const b = pan(m), age = hitAt(S, m), rx = [.052, .032, .021][b.o] * (b.o ? 1 : 1 - (m - 60) * .012), rz = [.040, .027, .018][b.o]; const T = [Math.sin(b.a), 0, Math.cos(b.a)], out = [-Math.cos(b.a), 2 * PAN.deep * b.r / PAN.r ** 2, Math.sin(b.a)], X = unit(T), Z = unit(out), Y = unit(cross(Z, X)); const N = Y[1] < 0 ? mul(Y, -1) : Y; R.oriented('sphere', [b.x, b.y + .0004, b.z], [rx, .0035 + (age < .3 ? .0008 : 0), rz], age < .3 ? [.98, .90, .62] : [.46, .47, .50], .8, X, N, cross(X, N)); let last = null; for (let i = 0; i <= 14; i++) { const q = i / 14 * 6.2832, x = Math.cos(q) * rx * 1.12, z = Math.sin(q) * rz * 1.14, p = add([b.x, b.y + .0018, b.z], add(mul(X, x), mul(Z, z))); if (last) R.bone(last, p, .0009, [.34, .35, .38], .5); last = p; } }
    // The pan hangs between two stands on the side away from the player, clear of the arms.
    const px = .272, pz = c[2] - .172, rim = s => [s * (PAN.r + .002) * .842, c[1] - .006, c[2] - (PAN.r + .002) * .54];
    for (const s of [-1, 1]) { for (const d of [-.17, .17]) R.segment([s * px, .02, pz + d], [s * px, c[1] + .05, pz], .0125, chrome, 'column', .85); R.bone([s * px, c[1] + .05, pz], rim(s), .003, ebony); R.ball([s * px, c[1] + .055, pz], [.017, .017, .017], ebony); }
    R.segment([px, .25, pz - .13], [-px, .25, pz - .13], .010, chrome, 'column', .85);
  }
  function drawBalafon(R, S) {
    const P = S.plan, n = P.bars.length, half = (n - 1) / 2 * .0535 + .050, z = -.580, z0 = z + .160, z1 = z - .160;
    for (const zz of [z0, z1]) { R.segment([half, .205, zz], [-half, .205, zz], .011, [.50, .30, .13], 'column', .1); for (const s of [-1, 1]) { R.segment([s * half, .020, zz], [s * half, .235, zz], .013, [.42, .24, .10], 'column', .1); } R.segment([half, .055, zz], [-half, .055, zz], .010, [.50, .30, .13], 'column', .1); }
    for (const s of [-1, 1]) for (const y of [.055, .205]) R.segment([s * half, y, z0], [s * half, y, z1], .010, [.50, .30, .13], 'column', .1);
    P.bars.forEach((m, i) => { const x = balaX(P, i), len = .400 - i * .0085, age = hitAt(S, m), y = .258 - (age < .12 ? .003 * Math.exp(-age * 30) : 0), r = .056 - i * .0016; R.piece('cushion', [x, y, z], [.0215, .0115, len / 2], age < .25 ? [.62, .32, .14] : i % 2 ? [.42, .19, .08] : [.46, .22, .09], 0, 0, 0, .25);
      const gz = z + (i % 2 ? .085 : -.085), gy = .218 - r; R.piece('sphere', [x, gy, gz], [r * .82, r, r * .82], i % 3 ? [.66, .42, .17] : [.58, .34, .13], 0, 0, 0, .25); R.segment([x, gy + r * .86, gz], [x, gy + r * 1.02, gz], r * .36, [.20, .10, .04], 'column'); R.segment([x + .0, gy, gz + r * .80], [x, gy, gz + r * .86], .008, [.90, .86, .74], 'column'); });
    for (const s of [-1, 1]) R.bone([half, .247, z + s * .105], [-half, .247, z + s * .095], .0036, [.76, .62, .38]);
  }
  function drawDulcimer(R, S) {
    const y = DUL.y, z0 = DUL.z - .215, z1 = DUL.z - .565, a = .490, b = .335, frame = W.once('dulcimer', () => { const o = [[a, z0], [b, z1], [-b, z1], [-a, z0]]; return W.loft([y - .070, y - .004], [o, o]); }), UP = { U: [0, 1, 0], V: [1, 0, 0], W: [0, 0, 1], O: [0, 0, 0] };
    W.mesh(R, frame, [.42, .17, .065], UP, .25); W.mesh(R, W.once('dulcimer-top', () => { const o = [[a - .055, z0 - .020], [b - .050, z1 + .020], [-b + .050, z1 + .020], [-a + .055, z0 - .020]]; return W.loft([y - .004, y - .002], [o, o]); }), [.72, .46, .20], UP, .15);
    for (const x of [-.205, .165]) { R.segment([x, y - .002, z0 - .03], [x * .90, y - .002, z1 + .03], .0120, ebony, 'column', .1); } for (const x of [.10, -.06]) { ring(R, [x, 0, DUL.z - .390], .034, y - .0010, .0035, [.24, .11, .05], .1, 18); R.segment([x, y - .003, DUL.z - .390], [x, y - .0012, DUL.z - .390], .032, [.09, .045, .025], 'column'); }
    const live = new Set(); for (const [m] of S.plan.hits) if (hitAt(S, m) < .30) { const d = dulcimer(m); live.add(d.bank + ':' + Math.round(d.bank === 0 ? d.i : d.i - (d.bank === 1 ? 8 : 15))); }
    for (let i = 0; i < 12; i++) for (const bank of [0, 1]) { const z = z0 - .030 - i * .0280 - (bank ? .013 : 0), u = (z - z0) / (z1 - z0), e = a + (b - a) * u - .025, bx = (bank ? .165 : -.205) * (1 - .1 * u), hot = live.has(bank + ':' + i) || (bank && live.has('2:' + i)), w = hot ? .0011 * Math.sin(S.time * 180 + i) : 0; for (const o of [-.0018, .0018]) { R.bone([e, y + .0005, z + o], [bx, y + .0105 + w, z + o], .0006, bank ? [.80, .80, .78] : brass, .75); R.bone([bx, y + .0105 + w, z + o], [-e, y + .0005, z + o], .0006, bank ? [.80, .80, .78] : brass, .75); R.segment([-e, y - .004, z + o * 2], [-e, y + .010, z + o * 2], .0022, chrome, 'column', .8); } R.ball([bx, y + .0085, z], [.0055, .0040, .0055], [.90, .88, .80]); }
    for (const s of [-1, 1]) { R.segment([s * .34, y - .06, z0 - .045], [s * .40, .01, z0 - .085], .013, wood, 'column', .2); R.segment([s * .28, y - .06, z1 + .035], [s * .34, .01, z1 - .095], .013, wood, 'column', .2); } R.segment([.312, .30, z1 - .044], [-.312, .30, z1 - .044], .010, wood, 'column', .2);
  }
  function barrel(R, c, r, h, color, tilt = [0, 1, 0], studs = true, ropes = false) { // drum whose upper head is centred on c
    const V = unit(tilt), X = unit(cross(V, [0, 0, 1])), Z = cross(X, V), at = (a, rr, y) => add(c, add(add(mul(X, Math.cos(a) * rr), mul(Z, Math.sin(a) * rr)), mul(V, y)));
    const prof = W.once('barrel' + r + h + ropes, () => W.lathe(Array.from({ length: 11 }, (_, i) => { const u = i / 10; return [r * (ropes ? 1 - .05 * Math.sin(Math.PI * u) : 1 + .17 * Math.sin(Math.PI * u)), -h * (1 - u)]; }), 40));
    W.mesh(R, prof, color, { U: X, V, W: Z, O: c }, .35); R.segment(add(c, mul(V, -.004)), add(c, mul(V, .002)), r * (ropes ? 1.10 : 1.0), hide, 'column', .05); R.segment(add(c, mul(V, -h - .002)), add(c, mul(V, -h + .004)), r * (ropes ? 1.10 : 1.0), hide, 'column', .05);
    if (studs) for (const y of [-.022, -h + .022]) for (let i = 0; i < 26; i++) { const p = at(i / 26 * 6.283, r * 1.035, y); R.ball(p, [.0065, .0065, .0065], [.10, .09, .09], .7); }
    if (ropes) for (let i = 0; i < 14; i++) { const q = i / 14 * 6.283, d = Math.PI / 14; R.bone(at(q, r * 1.09, -.004), at(q + d, r * 1.09, -h + .004), .0042, [.78, .30, .08]); R.bone(at(q + d, r * 1.09, -h + .004), at(q + 2 * d, r * 1.09, -.004), .0042, [.78, .30, .08]); }
    return at;
  }
  function drawTaiko(R, S) {
    const red = [.34, .075, .045], shake = m => { const a = hitAt(S, m); return a < .2 ? .003 * Math.sin(a * 120) * Math.exp(-a * 16) : 0; }, y = (m, k = 1) => [0, shake(m) * k, 0];
    const big = TAIKO[36]; barrel(R, add(big.c, y(36)), big.r, .560, red); ring(R, [0, 0, big.c[2]], .20, .160, .022, ebony, .2, 16); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .78, p = r => [Math.cos(a) * r, 0, big.c[2] + Math.sin(a) * r]; R.segment(add(p(.245), [0, .012, 0]), add(p(.205), [0, .33, 0]), .021, ebony, 'column', .2); }
    for (const [m, h, c] of [[41, .420, [.26, .10, .05]], [45, .370, [.12, .17, .20]]]) { const d = TAIKO[m]; barrel(R, add(d.c, y(m)), d.r, h, c, [0, 1, 0], false, true); for (let i = 0; i < 3; i++) { const a = i * 2.094 + .5, x = d.c[0] + Math.cos(a) * d.r * 1.12, z = d.c[2] + Math.sin(a) * d.r * 1.12; R.segment([x, .01, z], [x, d.c[1] - h * .65, z], .013, ebony, 'column', .3); } ring(R, d.c, d.r * 1.12, d.c[1] - h * .65, .008, ebony, .3, 18); }
    for (const [m, h] of [[50, .150], [53, .140]]) { const d = TAIKO[m], c = add(d.c, y(m, .5)); barrel(R, c, d.r, h, [.14, .06, .04], [0, 1, 0], false, true); for (let i = 0; i < 3; i++) { const a = i * 2.094 + .5; R.segment([d.c[0] + Math.cos(a) * .20, .01, d.c[2] + Math.sin(a) * .20], [d.c[0] + Math.cos(a) * d.r, d.c[1] - h, d.c[2] + Math.sin(a) * d.r], .011, ebony, 'column', .3); } }
  }
  const FLOOR = { vibraphone: drawVibraphone, steelpan: drawPan, balafon: drawBalafon, dulcimer: drawDulcimer, taiko: drawTaiko };
  const DRESS = { vibraphone: { attire: { style: 'open', top: [.12, .13, .16], trousers: [.055, .055, .065], open: [.70, .69, .66] } }, steelpan: { attire: { style: 'shirt', top: [.90, .50, .10], trousers: [.82, .78, .68] } }, balafon: { attire: { style: 'tunic', trim: [.80, .62, .22], top: [.45, .19, .06], trousers: [.33, .13, .045] } }, dulcimer: { female: true, attire: { gown: [.20, .14, .08] } }, taiko: { attire: { style: 'happi', top: [.055, .085, .20], trousers: [.88, .86, .82] } } };
  for (const kind in SPECS) { const sp = SPECS[kind]; W.register(kind, { range: sp.range, pitches: sp.pitches, floorBound: true, plan: song => plan(kind, song), stateAt, draw: (R, S, opts) => W.draw(R, S, opts, { ...DRESS[kind], floor: FLOOR[kind], instrument: sticks }) }); }

  // ---- Bare hands -----------------------------------------------------------------
  const T = W.DROP.cross;
  const HANDS = {
    // Djembe between the knees: bass in the middle, tone and slap at the edge.
    djembe: { posture: 'chair', strokes: { 36: [.055, 'flat'], 41: [.128, 'edge'], 48: [.150, 'slap'], 50: [.150, 'slap'] }, lift: .155 },
    tabla: { posture: 'cross', lift: .070 },
  };
  const DAYAN = { c: [-.145, .300, -.522], r: .072, V: unit([.14, .96, -.16]) }, BAYAN = { c: [.140, .292, -.515], r: .112, V: unit([-.08, .97, -.14]) }; // in front of the crossed legs, tilted away from the player
  // Tabla: which hand, where on the head and how. low sounds on the bayan (left), high ones on the dayan (right).
  const TABLA = { 36: { h: 'LH', at: [.000, -.020], w: 'heel' }, 38: { h: 'LH', at: [.000, .000], w: 'flat' }, 60: { h: 'RH', at: [.012, -.058], w: 'index' }, 62: { h: 'RH', at: [.006, -.034], w: 'index' }, 64: { h: 'RH', at: [.000, -.006], w: 'flat' }, 66: { h: 'RH', at: [.004, -.016], w: 'open' } };
  const nearest = (map, m) => map[m] || map[Object.keys(map).reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a))];
  function planHands(kind, song) {
    const sp = HANDS[kind], P = { kind, song, hits: new Map(), hands: { RH: [], LH: [] } }; let last = 'LH', lt = -9;
    for (const n of song.notes) { if (!P.hits.has(n[2])) P.hits.set(n[2], []); P.hits.get(n[2]).push({ t: n[0] }); }
    if (kind === 'tabla') for (const n of song.notes) { const s = nearest(TABLA, n[2]), D = s.h === 'RH' ? DAYAN : BAYAN, p = headPoint(D, s.at); P.hands[s.h].push({ t: n[0], p: add(p, [0, T, 0]), v: n[3] / 127, how: s.w }); }
    else { const strokes = song.notes.map(n => { const [r, how] = nearest(sp.strokes, n[2]); return { t: n[0], v: n[3] / 127, how, hand: undefined, at: h => { const s = h === 'RH' ? -1 : 1, a = 1.02 + r * .5; return add(djembePoint(s * r * Math.cos(a) * .95, r * Math.sin(a)), [0, W.DROP.chair, 0]); } }; }); const rest = { RH: strokeRest(-1), LH: strokeRest(1) }, who = SH.assign(strokes, rest); strokes.forEach((s, i) => P.hands[who[i]].push({ ...s, p: s.at(who[i]) })); P.rest = rest; }
    for (const h in P.hands) P.hands[h] = SH.playable(P.hands[h], 3);
    P.rest ||= { RH: add(headPoint(DAYAN, [0, .01]), [0, T + .01, 0]), LH: add(headPoint(BAYAN, [0, .01]), [0, T + .01, 0]) }; return P;
  }
  const headFrame = D => { const X = W.ortho([1, 0, 0], D.V); return { X, Z: cross(X, D.V) }; };
  const headPoint = (D, [x, z]) => { const F = headFrame(D); return add(D.c, add(mul(F.X, x), mul(F.Z, z))); };
  const DJ = { c: [0, .650, -.430], r: .165, V: unit([0, .968, -.25]) }, djembePoint = (x, z) => headPoint(DJ, [x, z]), strokeRest = s => add(djembePoint(s * .07, .10), [0, W.DROP.chair, 0]);
  function handsAt(P, t) {
    const sp = HANDS[P.kind], tabla = P.kind === 'tabla', out = {};
    for (const h of ['RH', 'LH']) {
      const side = h === 'RH' ? 1 : -1, s = -side, q = SH.path(P.hands[h], t, P.rest[h], sp.lift), D = tabla ? (side > 0 ? DAYAN : BAYAN) : DJ, how = (q.u > .5 ? q.b : q.a)?.how || 'flat', N = D.V;
      // The palm lies along the head at the stroke; raised, the hand opens from the wrist.
      const raise = clamp(q.lift / sp.lift, 0, 1), dir = tabla ? unit([side * .42, 0, -.90]) : unit([side * .34, 0, -.94]), flatY = W.ortho(dir, N), Y0 = unit(add(flatY, mul(N, .34 * raise - (how === 'heel' ? -.10 : 0)))), Z = W.ortho(N, Y0), X = mul(cross(Y0, Z), side);
      const len = how === 'flat' || how === 'heel' ? .118 : how === 'edge' ? .118 : how === 'slap' ? .140 : .160, tipH = tabla ? .010 : .012, wrist = add(q.p, add(add(mul(N, tipH + q.lift * .62 + (how === 'heel' ? .012 : .010) + (tabla ? .014 : 0)), mul(Y0, -len)), mul(X, tabla ? -.012 : -.004))), at = W.frame(side, wrist, Y0, Z);
      const curl = tabla && how === 'heel' ? .034 : .010, base = [[.026, .150, -.012], [.007, .160, -.012], [-.013, .153, -.012], [-.034, .134, -.012]];
      let targets = base.map((p, i) => at([p[0], p[1] - (tabla ? .012 : 0), p[2] - curl * .4 - (tabla ? .014 : 0)]));
      if (tabla && side > 0) { // the ring finger stays on the edge of the black spot, the index finger strikes
        const strike = how === 'index' || how === 'open', on = 1 - raise; targets = targets.map((p, i) => add(p, mul(N, strike ? (i === 0 ? .010 * raise - .002 * on : i === 1 ? .006 : -.004) : 0)));
      }
      if (tabla && side < 0 && how === 'heel') targets = targets.map((p, i) => add(p, mul(N, -.010 * (1 - raise))));
      if (tabla) targets = targets.map(p => add(p, mul(N, Math.max(0, .0075 - dot(sub(p, add(D.c, [0, T, 0])), N))))); // on the head, not in it
      const H = W.hand(side, wrist, Y0, Z, targets, at([.064, .062, -.014])); out[h] = H; out['a' + h] = W.arm(side, wrist, [s * .9, -.6, .35]);
    }
    const S = { kind: P.kind, time: t, handR: out.RH, handL: out.LH, armR: out.aRH, armL: out.aLH, plan: P };
    S.head = { pos: [0, 1.585, -.034], pitch: tabla ? .30 : .20, yaw: Math.PI, roll: 0 }; S.cameraSubjects = { body: add(tabla ? [0, .28, -.50] : DJ.c, [0, W.DROP[sp.posture], 0]) };
    return W.settle(S, { posture: sp.posture, time: t, sway: false, legs: tabla ? {} : { spread: .285 } });
  }
  function djembe(R, S) {
    const X = headFrame(DJ).X, V = DJ.V, Z = headFrame(DJ).Z, F = { U: X, V, W: Z, O: DJ.c }, r = DJ.r, at = (a, rr, y) => add(DJ.c, add(add(mul(X, Math.cos(a) * rr), mul(Z, Math.sin(a) * rr)), mul(V, y)));
    W.mesh(R, W.once('djembe', () => W.lathe([[.118, -.600], [.122, -.592], [.112, -.52], [.092, -.42], [.074, -.330], [.074, -.300], [.098, -.255], [.140, -.170], [.160, -.090], [.164, -.030], [.162, 0]], 44)), [.40, .175, .065], F, .3); R.segment(at(0, 0, -.004), at(0, 0, .0015), r - .002, hide, 'column', .05);
    for (const [y, k] of [[-.012, 1.035], [-.050, 1.045], [-.262, .66]]) { let last = null; for (let i = 0; i <= 30; i++) { const p = at(i / 30 * 6.283, r * k, y); if (last) R.bone(last, p, .0050, y < -.2 ? ebony : [.12, .12, .13], .5); last = p; } }
    for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283, d = Math.PI / 20; R.bone(at(a, r * 1.045, -.050), at(a + d, r * .985, -.150), .0028, [.86, .84, .76]); R.bone(at(a + d, r * .985, -.150), at(a + d * .9, r * .68, -.258), .0028, [.86, .84, .76]); R.bone(at(a + 2 * d, r * 1.045, -.050), at(a + d, r * .985, -.150), .0028, [.86, .84, .76]); }
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283 + 1.57; R.segment(at(a, .096, -.42), at(a + .15, .110, -.51), .005, [.62, .36, .15], 'column'); }
  }
  function tabla(R, S) {
    for (const [D, metal, h, color, k] of [[DAYAN, .15, .185, [.33, .15, .06], .80], [BAYAN, .85, .190, [.80, .79, .76], .72]]) {
      const F0 = headFrame(D), F = { U: F0.X, V: D.V, W: F0.Z, O: D.c }, r = D.r, at = (a, rr, y) => add(D.c, add(add(mul(F0.X, Math.cos(a) * rr), mul(F0.Z, Math.sin(a) * rr)), mul(D.V, y))), key = 'tabla' + r;
      W.mesh(R, W.once(key, () => W.lathe(D === DAYAN ? [[.050, -h], [.080, -h + .012], [.092, -h * .72], [.090, -h * .45], [.076, -.012], [r, 0]] : [[.040, -h], [.074, -h + .018], [.106, -h * .62], [.120, -h * .38], [.118, -.030], [r, 0]], 40)), color, F, metal);
      R.segment(at(0, 0, -.003), at(0, 0, .001), r, hide, 'column', .05); { let last = null; for (let i = 0; i <= 24; i++) { const p = at(i / 24 * 6.283, r * .90, .0012); if (last) R.oriented('box', lerp(last, p, .5), [Math.hypot(...sub(p, last)) + .002, .0012, r * .20], [.78, .67, .48], 0, unit(sub(p, last)), D.V, cross(unit(sub(p, last)), D.V)); last = p; } }
      const o = D === BAYAN ? [.016, -.020] : [0, 0], sp = add(D.c, add(mul(F0.X, o[0]), mul(F0.Z, o[1]))); R.segment(sp, add(sp, mul(D.V, .0024)), r * .43, [.045, .042, .045], 'column', .1);
      let last = null; for (let i = 0; i <= 32; i++) { const a = i / 32 * 6.283, p = at(a, r * 1.045, -.007 + (i % 2) * .004); if (last) R.bone(last, p, .0060, [.80, .70, .50]); last = p; } for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, d = .196; R.bone(at(a, r * 1.06, -.010), at(a + d, r * (D === DAYAN ? 1.29 : 1.12), -h * .45), .0026, [.84, .74, .54]); R.bone(at(a + d, r * (D === DAYAN ? 1.29 : 1.12), -h * .45), at(a + d * .6, r * .72, -h * .95), .0026, [.84, .74, .54]); if (D === DAYAN && i % 2) R.segment(at(a + d - .05, r * 1.36, -h * .42), at(a + d + .15, r * 1.36, -h * .42), .010, [.62, .40, .18], 'column', .1); }
      const y = D.c[1] - h - .012, base = [D.c[0] - D.V[0] * h, .096, D.c[2] - D.V[2] * h]; for (const [dy, rr, c] of [[-.030, .080, [.55, .07, .09]], [0, .076, [.55, .07, .09]], [.022, .070, [.72, .52, .16]]]) ring(R, [base[0], 0, base[2]], rr, base[1] + dy, .017, c, .05, 20);
    }
  }
  W.register('djembe', { range: [36, 48], pitches: [36, 41, 41, 48], floorBound: true, plan: song => planHands('djembe', song), stateAt: handsAt, draw: (R, S, opts) => W.draw(R, S, opts, { attire: { style: 'tunic', trim: [.82, .64, .20], top: [.50, .12, .07], trousers: [.10, .16, .12] }, floor: djembe }) });
  W.register('tabla', { range: [36, 66], pitches: [36, 38, 60, 62, 64, 66], floorBound: true, plan: song => planHands('tabla', song), stateAt: handsAt, draw: (R, S, opts) => W.draw(R, S, opts, { attire: { style: 'kurta', trim: [.70, .54, .22], top: [.24, .14, .33], trousers: [.80, .77, .70] }, floor: tabla }) });

  // ---- Kalimba ---------------------------------------------------------------------
  const KAL = (() => { return { U: [1, 0, 0], V: unit([0, .50, -.87]), W: unit([0, .87, .50]), O: [0, 1.120, -.330] }; })(); // V: along the tines to their fixed ends; W: out of the face
  function tine(P, m) { const i = P.scale.indexOf(m) < 0 ? P.scale.reduce((b, x, k) => (Math.abs(x - m) < Math.abs(P.scale[b] - m) ? k : b), 0) : P.scale.indexOf(m), side = i % 2 ? -1 : 1, slot = i === 0 ? 0 : Math.ceil(i / 2) * side; return { i, x: slot * .0074, end: -.030 + Math.abs(slot) * .0030, side: slot === 0 ? 1 : slot > 0 ? 1 : -1 }; }
  function planKalimba(song) {
    let list = [...new Set(song.notes.map(n => n[2]))].sort((a, b) => a - b); const P = { kind: 'kalimba', song, scale: list, hits: new Map(), thumbs: { RH: [], LH: [] } };
    for (let m = list.at(-1) + 1; list.length < 17 && m < 110; m++) if (!isSharp(m)) list.push(m);
    for (const n of song.notes) { if (!P.hits.has(n[2])) P.hits.set(n[2], []); P.hits.get(n[2]).push({ t: n[0] }); const q = tine(P, n[2]), h = q.side > 0 ? 'LH' : 'RH'; P.thumbs[h].push({ t: n[0], p: up(KAL, [q.x, q.end + .007, .0115]) }); }
    for (const h in P.thumbs) P.thumbs[h] = P.thumbs[h].filter((e, i, l) => !i || e.t - l[i - 1].t > .05); return P;
  }
  function kalimbaAt(P, t) {
    const out = {}; for (const h of ['RH', 'LH']) {
      const side = h === 'RH' ? 1 : -1, s = -side, list = P.thumbs[h], at = p => up(KAL, p), rest = at([s * .030, -.012, .026]), k = W.indexAt(list, t), a = list[k], b = list[k + 1]; let tip = rest;
      if (a) { const age = t - a.t, away = add(a.p, add(mul(KAL.V, -.012), mul(KAL.W, -.003))); tip = age < .035 ? lerp(a.p, away, age / .035) : age < .17 ? lerp(away, rest, smooth((age - .035) / .135)) : rest; }
      if (b) { const lead = Math.min(.10, (b.t - (a?.t ?? b.t - 1)) * .65); if (t > b.t - lead) { const u = smooth((t - b.t + lead) / lead); tip = add(lerp(tip, b.p, u), mul(KAL.W, .008 * Math.sin(Math.PI * u))); } }
      // The box rests on the fingers, the palms at its sides.
      const Y = unit(add(mul(KAL.V, .72), add(mul(KAL.W, -.62), [side * .30, 0, 0]))), Z = W.ortho(add([s * .92, 0, 0], mul(KAL.W, -.25)), Y), wrist = at([s * .098, -.080, .012]), back = -.036;
      out[h] = W.reachHand(side, wrist, Y, Z, [at([s * .046, .046, back]), at([s * .040, .022, back - .001]), at([s * .040, -.004, back - .001]), at([s * .038, -.029, back])], [.1, .1, .1, .1, .5], tip, add(mul(KAL.W, .9), [s * .4, 0, 0]), 5);
    }
    const S = { kind: 'kalimba', time: t, handR: out.RH, handL: out.LH, armR: W.arm(1, out.RH.wrist, [-.8, -.9, .15]), armL: W.arm(-1, out.LH.wrist, [.8, -.9, .15]), plan: P }; S.head = { pos: [0, 1.585, -.036], pitch: .32, yaw: Math.PI, roll: 0 }; S.cameraSubjects = { body: KAL.O };
    return W.settle(S, { posture: 'chair', time: t });
  }
  function drawKalimba(R, S) {
    const P = S.plan, F = KAL, at = p => up(F, p), b = (p, s, c, m = 0) => R.oriented('box', at(p), s, c, m, F.U, F.V, F.W), body = W.once('kalimba', () => { const o = []; for (let i = 0; i < 28; i++) { const a = i / 28 * 6.283, c = Math.cos(a), s = Math.sin(a), e = .28; o.push([Math.sign(c) * Math.abs(c) ** e * (.066 + .004 * s), Math.sign(s) * Math.abs(s) ** e * .088]); } return W.loft([-.030, -.028, .002, .004], [.95, 1, 1, .96].map(k => o.map(([x, y]) => [x * k, y * k]))); });
    W.mesh(R, body, [.50, .24, .09], { U: F.W, V: F.U, W: F.V, O: F.O }, .3); R.segment(at([0, -.050, .003]), at([0, -.050, .0048]), .0165, [.05, .03, .02], 'column'); b([0, .064, .008], [.128, .009, .010], [.34, .15, .06], .2); b([0, .040, .006], [.128, .006, .008], chrome, .8); R.segment(at([.064, .052, .0145]), at([-.064, .052, .0145]), .0022, chrome, 'column', .9);
    for (const m of P.scale) { const q = tine(P, m), age = hitAt(S, m), w = age < .4 ? .0016 * Math.sin(age * 160) * Math.exp(-age * 9) : 0, p0 = at([q.x, .072, .0120]), p1 = at([q.x, .020, .0130]), p2 = at([q.x, q.end, .0105 + w]); const seg = (a, c, wd) => { const d = unit(sub(c, a)), Zt = W.ortho(F.W, d); R.oriented('box', lerp(a, c, .5), [wd, Math.hypot(...sub(c, a)) + .001, .0012], age < .25 ? [.96, .90, .70] : [.76, .77, .80], .9, F.U, d, Zt); }; seg(p0, p1, .0048); seg(p1, p2, .0060); }
  }
  W.register('kalimba', { range: [60, 88], pitches: [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83, 84, 86, 88], plan: planKalimba, stateAt: kalimbaAt, draw: (R, S, opts) => W.draw(R, S, opts, { female: true, attire: { gown: [.12, .23, .25], top: [.12, .23, .25], trousers: [.34, .26, .18] }, instrument: drawKalimba }) });
})();
