'use strict';
/* Plucked lutes: mandolin, ukulele, charango, banjo, lute, oud, sitar, tanpura, shamisen,
 * pipa and balalaika (window.WorldLute).
 *
 * Left hand, position planner and plectrum come from the electric guitar's engine
 * (electric-model.js), which works along (d, b, n): d from the bridge towards the nut,
 * b across the strings towards string 0, n out of the face. This file adds the
 * instruments themselves, a thumb-and-fingers right hand and the players' seats. */
window.WorldLute = (() => {
  const W = window.World, E = window.ElectricEngine, K = window.Kin, { add, sub, mul, dot, cross, unit, clamp, lerp, smooth } = K;
  const steel = [.70, .69, .66], gut = [.86, .80, .64], brass = [.76, .60, .28], chrome = [.74, .75, .78], ivory = [.90, .87, .78], black = [.028, .026, .026], ebony = [.050, .036, .030];

  // body: knots [d, half width, depth]; square: 2 = round bowl, more = flat back with ribs.
  // head: 'plate' (tuners in a flat head) or 'box' (side pegs), bent back by `bend` degrees.
  const COMMON = { nutSp: .0075, bridgeSp: .0095, low: true };
  const SPECS = {
    mandolin: { ...COMMON, scale: .350, open: [55, 62, 69, 76], frets: 20, courses: 2, nutSp: .0078, bridgeSp: .0105, nutW: .030, heelW: .040, join: .165, angle: 24, origin: [-.125, 1.080, -.190], gauge: .00034, pickD: .085,
      body: [[-.115, .012, .030], [-.105, .060, .044], [-.070, .108, .050], [-.010, .132, .052], [.050, .120, .050], [.105, .080, .046], [.150, .044, .040], [.172, .030, .034]], square: 3.2,
      color: [.46, .16, .05], face: [.70, .40, .15], hole: { at: .052, r: .022 }, guard: [.06, .028, .02], head: { type: 'plate', length: .150, width: .072, bend: 13, color: [.40, .13, .045] }, tail: 'metal', posture: 'stand' },
    ukulele: { ...COMMON, scale: .380, open: [67, 60, 64, 69], frets: 16, nutSp: .0092, bridgeSp: .0120, nutW: .036, heelW: .046, join: .150, angle: 22, origin: [-.140, 1.095, -.185], gauge: .00055, fingers: true, pickD: .105, string: gut,
      body: [[-.085, .020, .060], [-.078, .068, .062], [-.045, .100, .064], [.000, .104, .064], [.048, .080, .063], [.080, .067, .062], [.115, .074, .061], [.145, .074, .060], [.166, .040, .058]], square: 9,
      color: [.42, .19, .07], face: [.58, .31, .12], hole: { at: .082, r: .031 }, head: { type: 'plate', length: .135, width: .070, bend: 12, color: [.40, .18, .07] }, bridge: { w: .078, h: .006 }, posture: 'stand' },
    charango: { ...COMMON, scale: .370, open: [67, 72, 76, 69, 76], frets: 15, courses: 2, nutSp: .0088, bridgeSp: .0110, nutW: .046, heelW: .056, join: .140, angle: 24, origin: [-.130, 1.095, -.185], gauge: .00040, pickD: .090, string: gut,
      body: [[-.080, .018, .052], [-.072, .056, .074], [-.040, .086, .086], [.004, .088, .086], [.045, .064, .080], [.075, .056, .074], [.105, .062, .068], [.135, .056, .058], [.152, .034, .046]], square: 2.4,
      color: [.32, .15, .06], face: [.72, .47, .20], hole: { at: .072, r: .026 }, head: { type: 'plate', length: .175, width: .074, bend: 14, color: [.32, .15, .06] }, bridge: { w: .086, h: .006 }, posture: 'stand' },
    banjo: { ...COMMON, scale: .660, open: [67, 50, 55, 59, 62], openOnly: [0], frets: 22, nutSp: .0078, bridgeSp: .0100, nutW: .036, heelW: .052, join: .245, angle: 24, origin: [-.185, 1.085, -.205], gauge: .00036, fingers: true, picks: true, pickD: .070, low: false,
      drum: { r: .142, depth: .062, centre: .072, rim: chrome, skin: [.90, .88, .82], back: [.34, .15, .06] }, short: { s: 0, fret: 5 }, color: [.34, .15, .06], head: { type: 'plate', length: .165, width: .072, bend: 13, color: [.05, .040, .036] }, tail: 'metal', posture: 'chair' },
    lute: { ...COMMON, scale: .600, open: [43, 48, 53, 57, 62, 67], frets: 12, courses: 2, nutSp: .0083, bridgeSp: .0135, nutW: .056, heelW: .074, join: .250, angle: 22, origin: [-.185, 1.085, -.215], gauge: .00046, fingers: true, pickD: .070, string: gut,
      body: [[-.095, .020, .030], [-.086, .072, .070], [-.050, .124, .108], [.010, .152, .128], [.080, .148, .128], [.150, .118, .110], [.215, .076, .076], [.262, .040, .036]], square: 2,
      color: [.50, .25, .09], face: [.78, .58, .30], ribs: true, hole: { at: .115, r: .042, rose: true }, head: { type: 'box', length: .225, width: .058, bend: 82, color: [.13, .06, .035] }, bridge: { w: .150, h: .008 }, posture: 'chair', reach: 4 },
    oud: { ...COMMON, scale: .585, open: [36, 41, 45, 50, 55, 60], frets: 19, fretless: true, courses: 2, nutSp: .0068, bridgeSp: .0115, nutW: .040, heelW: .056, join: .195, angle: 18, origin: [-.205, 1.098, -.225], gauge: .00048, pickD: .080, string: gut,
      body: [[-.100, .024, .040], [-.090, .088, .090], [-.050, .150, .140], [.015, .180, .162], [.085, .166, .150], [.140, .116, .110], [.180, .062, .062], [.206, .032, .032]], square: 2,
      color: [.36, .17, .07], face: [.76, .52, .25], ribs: true, hole: { at: .100, r: .043, rose: true, small: true }, guard: [.13, .055, .03], head: { type: 'box', length: .200, width: .042, bend: 58, color: [.30, .13, .05] }, bridge: { w: .120, h: .009 }, posture: 'chair', plectrum: 'long', elbowR: [-1, .1, -.6] },
    sitar: { ...COMMON, scale: .880, open: [36, 43, 48, 53], frets: 24, top: 21, arched: true, nutSp: .0110, bridgeSp: .0120, nutW: .074, heelW: .086, join: .190, angle: 43, origin: [-.180, 1.088, -.245], elbowR: [-1, .1, -.6], gauge: .00042, pickD: .150,
      body: [[-.130, .020, .050], [-.118, .080, .100], [-.075, .132, .145], [-.010, .155, .165], [.060, .144, .152], [.120, .104, .115], [.170, .062, .075], [.200, .044, .045]], square: 2,
      color: [.44, .17, .05], face: [.66, .34, .12], neckDepth: .040, inlay: true, sympathetic: 11, gourd: .115, head: { type: 'box', length: .150, width: .062, bend: 6, color: [.42, .17, .06] }, bridge: { w: .072, h: .018, color: ivory }, posture: 'cross' },
    tanpura: { ...COMMON, scale: .900, open: [43, 48, 48, 36], openOnly: [0, 1, 2, 3], frets: 5, fretless: true, nutSp: .0120, bridgeSp: .0125, nutW: .070, heelW: .080, join: .215, angle: 80, origin: [-.165, 1.072, -.278], gauge: .00042, fingers: true, pickD: .420,
      body: [[-.130, .020, .050], [-.118, .085, .120], [-.075, .145, .190], [-.010, .172, .215], [.070, .158, .195], [.140, .108, .140], [.190, .062, .075], [.225, .042, .045]], square: 2,
      color: [.36, .12, .045], face: [.52, .24, .09], neckDepth: .040, inlay: true, head: { type: 'box', length: .150, width: .060, bend: 4, color: [.36, .13, .05] }, bridge: { w: .074, h: .018, color: ivory }, posture: 'cross', drone: true, elbowR: [-.9, -.9, .3] },
    shamisen: { ...COMMON, scale: .640, open: [50, 55, 62], frets: 24, top: 21, fretless: true, nutSp: .0092, bridgeSp: .0112, nutW: .026, heelW: .030, join: .125, angle: 36, origin: [-.170, 1.062, -.235], elbowR: [-.6, -.3, -1], gauge: .00055, pickD: .060, string: gut,
      dou: { w: .098, h: .102, depth: .092, wood: [.40, .15, .06], skin: [.92, .90, .84] }, color: [.36, .12, .05], neckDepth: .034, head: { type: 'box', length: .190, width: .028, bend: 14, color: [.36, .12, .05], open: true, big: true }, bridge: { w: .046, h: .012, color: ivory }, posture: 'kneel', plectrum: 'bachi' },
    pipa: { ...COMMON, scale: .700, open: [45, 50, 52, 57], frets: 30, top: 21, nutSp: .0100, bridgeSp: .0135, nutW: .036, heelW: .070, join: .330, angle: 70, origin: [-.060, 1.045, -.225], gauge: .00044, fingers: true, picks: true, pickD: .120, low: true,
      body: [[-.085, .030, .020], [-.078, .092, .030], [-.045, .138, .036], [.010, .152, .040], [.090, .142, .040], [.180, .110, .036], [.270, .070, .032], [.345, .038, .028]], square: 3,
      color: [.30, .10, .04], face: [.74, .53, .28], ladder: true, head: { type: 'box', length: .175, width: .040, bend: 28, color: [.24, .08, .035], flower: true }, bridge: { w: .078, h: .012, color: [.30, .14, .06] }, posture: 'chair', legs: { spread: .10 } },
    balalaika: { ...COMMON, scale: .435, open: [64, 64, 69], frets: 24, nutSp: .0088, bridgeSp: .0110, nutW: .026, heelW: .036, join: .205, angle: 26, origin: [-.210, 1.104, -.212], elbowR: [-1, .1, -.6], gauge: .00050, pickD: .110,
      body: [[-.095, .194, .020], [-.088, .196, .044], [-.050, .168, .058], [.010, .130, .062], [.080, .090, .056], [.150, .046, .044], [.212, .016, .028]], square: 3,
      color: [.52, .25, .08], face: [.80, .60, .32], hole: { at: .060, r: .016 }, guard: [.10, .045, .03], head: { type: 'plate', length: .115, width: .056, bend: 10, color: [.40, .17, .06] }, bridge: { w: .042, h: .008 }, posture: 'chair' },
    // The steel-string guitar of the bands and sessions: a dreadnought.
    steelguitar: { ...COMMON, scale: .645, open: [40, 45, 50, 55, 59, 64], frets: 20, nutSp: .0072, bridgeSp: .0105, nutW: .043, heelW: .056, join: .287, angle: 21, origin: [-.165, 1.045, -.215], gauge: .00050, pickD: .115,
      body: [[-.205, .040, .108], [-.196, .118, .114], [-.160, .175, .118], [-.095, .198, .118], [-.020, .186, .114], [.050, .150, .110], [.095, .136, .107], [.145, .141, .104], [.205, .146, .101], [.255, .128, .099], [.282, .070, .097]], square: 9,
      color: [.30, .13, .055], face: [.82, .62, .34], hole: { at: .165, r: .050 }, guard: [.10, .04, .025], head: { type: 'plate', length: .185, width: .074, bend: 14, color: [.11, .055, .035] }, bridge: { w: .150, h: .008, color: [.09, .05, .035] }, posture: 'stand' },
  };
  for (const k in SPECS) E.SPEC[k] = SPECS[k];
  for (const k of ['pipa', 'mandolin', 'ukulele', 'charango', 'balalaika', 'oud', 'lute']) SPECS[k].over = true;

  // ---- Right hand: thumb on the low strings, a finger for each of the high ones --------
  function fingersHand(P, t) {
    const { spec, G, events } = P, k = E.indexAt(events, t), D = spec.pickD, n = spec.open.length, top = n - 1;
    const sb = s => E.stringB(spec, s, D), digits = P.digits ||= assignDigits(P);
    const wrist = add(add(G.point(D, 0, 0), mul(G.B, .104 + sb(0) * .35)), mul(G.N, .047));
    const Y = unit(add(add(mul(G.B, -.93), mul(G.A, -.12)), mul(G.N, -.05))), Z = W.ortho(G.N, Y);
    const at = [0, 1, 2, 3, 4].map(f => { // f: index..little, 4 the thumb
      const s = f === 4 ? Math.max(0, Math.min(1, top - 3)) : clamp(top - 2 + f, 0, top), d = D + (f === 4 ? .034 : .012 - f * .013);
      return { d, rest: add(G.point(d, sb(s), 0), f === 4 ? add(mul(G.B, .010), mul(G.N, .010)) : add(mul(G.B, f === 3 ? -.014 : -.009), mul(G.N, .010 + (f === 3 ? .006 : 0)))) };
    });
    const contacts = [], targets = at.map((a, f) => {
      const on = s => G.point(a.d, sb(s), 0), dir = f === 4 ? -1 : 1; // fingers pull up towards the palm, the thumb pushes down
      const list = digits[f], i = W.indexAt(list, t), last = list[i], next = list[i + 1]; let p = a.rest;
      if (last) {
        const age = t - last.t, through = add(on(last.s), add(mul(G.B, dir * .009), mul(G.N, .004)));
        if (age < .004) contacts.push({ finger: f, string: last.s, point: on(last.s) });
        if (age < .03) p = lerp(on(last.s), through, age / .03); else if (age < .15) p = lerp(through, a.rest, smooth((age - .03) / .12));
      }
      if (next) { const lead = Math.min(.09, (next.t - (last?.t ?? next.t - 1)) * .6); if (t > next.t - lead) p = lerp(p, on(next.s), smooth((t - next.t + lead) / lead)); }
      return p;
    });
    if (n < 7) targets[3] = W.frame(1, wrist, Y, Z)([-.029, .106, -.036]); // the little finger stays out of it
    const hand = W.reachHand(1, wrist, Y, Z, targets.slice(0, 4), [.6, .6, .6, 0, .6], targets[4], add(mul(G.A, .5), mul(G.N, .7)));
    return { hand, contacts };
  }
  function assignDigits(P) {
    const n = P.spec.open.length, out = [[], [], [], [], []], last = [-9, -9, -9, -9, -9];
    for (const e of P.events) {
      const strings = [...new Set(e.notes.map(x => x.s))].sort((a, b) => a - b), used = new Set();
      strings.forEach((s, i) => {
        const fromTop = n - 1 - s, home = fromTop > 2 || P.spec.short?.s === s ? 4 : 2 - fromTop;
        let f = home;
        if (strings.length === 1 && f !== 4 && e.t - last[f] < .16) f = f === 0 ? 1 : f - 1; // quick repeats alternate
        while (used.has(f) && f < 4) f++;
        if (used.has(f)) return;
        used.add(f); last[f] = e.t; out[f].push({ t: e.t, s });
      });
    }
    return out;
  }
  // The bachi: its handle lies in the closed hand, little finger round the end, thumb along the top;
  // it runs back beside the strings so that a corner of the blade meets them.
  function bachiHand(P, t) {
    const { spec, G } = P, D = spec.pickD, [b, lift] = E.pickAt(P, t); let slow = 0; for (let i = -4; i <= 4; i++) slow += E.pickAt(P, t + i * .03)[0] * (5 - Math.abs(i)) / 25;
    const lean = unit(add(add(mul(G.A, -.93), mul(G.B, -.12)), mul(G.N, .30))), edge = (d, q, n, s) => { const w = W.ortho(mul(G.N, -1), s); return [sub(G.point(d, q, n), mul(w, .040)), w]; };
    const centre = add(edge(D, slow, .006, lean)[0], mul(lean, .128)), tip = G.point(D, b, lift); let s = lean, E0, w;
    for (let i = 0; i < 3; i++) { [E0, w] = edge(D, b, lift, s); s = unit(sub(centre, E0)); }
    const F = W.fist(1, centre, mul(s, -1), add(mul(G.N, .92), mul(G.B, .30)), .0105), on = (a, u, v) => add(add(E0, mul(s, a)), add(mul(G.B, u), mul(G.N, v)));
    const index = on(.088, -.010, -.014), [, Y, Z] = F.basis, hold = F.fingers.map(f => f.points[3]);
    const hand = E.buildHand(1, F.wrist, Y, Z, [index, hold[1], hold[2], hold[3]], on(.080, .013, .008), add(mul(G.B, .6), mul(G.N, .6)));
    return { hand, pick: { tip, grip: E0, s, w, side: G.A }, contacts: [] };
  }
  for (const k in SPECS) if (SPECS[k].fingers) SPECS[k].right = fingersHand;
  SPECS.shamisen.right = bachiHand;

  // ---- Instruments ---------------------------------------------------------------
  const knots = (list, k) => d => { // smooth curve through [d, w, depth]
    let i = 0; while (i < list.length - 2 && d > list[i + 1][0]) i++;
    const [x0] = list[i], [x1] = list[i + 1], h = x1 - x0, u = clamp((d - x0) / h, 0, 1), a = list[i][k], b = list[i + 1][k];
    const slope = j => { const p = list[Math.max(0, j - 1)], q = list[Math.min(list.length - 1, j + 1)]; return (q[k] - p[k]) / (q[0] - p[0]); };
    return (2 * u ** 3 - 3 * u * u + 1) * a + (u ** 3 - 2 * u * u + u) * h * slope(i) + (3 * u * u - 2 * u ** 3) * b + (u ** 3 - u * u) * h * slope(i + 1);
  };
  const TOP = -.0075;
  function bodyMeshes(kind, spec) {
    return W.once('lute:' + kind, () => {
      const L = spec.body, d0 = L[0][0], d1 = L.at(-1)[0], N = 34, w = knots(L, 1), z = knots(L, 2), xs = Array.from({ length: N + 1 }, (_, i) => d0 + (d1 - d0) * (.5 - .5 * Math.cos(Math.PI * i / N))), M = 26;
      const pow = (v, e) => Math.sign(v) * Math.abs(v) ** (2 / e);
      const bowl = xs.map(d => { const a = Math.max(.004, w(d)), b = Math.max(.004, z(d)); return Array.from({ length: M + 1 }, (_, j) => { const q = Math.PI * j / M; return [a * pow(Math.cos(q), spec.square), TOP - .0006 - b * pow(Math.sin(q), spec.square)]; }); });
      const face = xs.map(d => { const a = Math.max(.003, w(d) - .0014); return [[a, TOP - .002], [a, TOP], [-a, TOP], [-a, TOP - .002]]; });
      return { bowl: W.loft(xs, bowl), face: W.loft(xs, face), w, z };
    });
  }
  function neckMeshes(kind, spec) {
    return W.once('lute-neck:' + kind, () => {
      const deep = spec.neckDepth || .0225, half = d => (spec.heelW + (spec.nutW - spec.heelW) * clamp((d - spec.join) / (spec.scale - spec.join), 0, 1)) / 2, from = spec.join - .012;
      const xs = [from, (from + spec.scale) / 2, spec.scale + .004], top = -.0042;
      return {
        neck: W.loft(xs, xs.map(d => { const h = half(d); return Array.from({ length: 13 }, (_, i) => { const a = Math.PI * i / 12; return [h * Math.cos(a), top - .001 - deep * Math.sin(a) ** .7]; }); })),
        board: W.loft(xs, xs.map(d => { const h = half(d) - .0004; return [[h, top - .002], [h, top], [-h, top], [-h, top - .002]]; })), half,
      };
    });
  }
  // Pegs and the strings on their way to them. Returns the mesh-free parts to draw.
  function drawHead(R, spec, G) {
    const h = spec.head, n = spec.open.length, L = spec.scale, a = h.bend * Math.PI / 180, { A, B, N } = G, nut = G.point(L, 0, -.003);
    const D = add(mul(A, Math.cos(a)), mul(N, -Math.sin(a))), F = add(mul(N, Math.cos(a)), mul(A, Math.sin(a))); // along the head, out of its face
    const at = (x, b, f) => add(nut, add(add(mul(D, x), mul(B, b)), mul(F, f))), string = spec.string || steel;
    const each = spec.courses || 1, total = (spec.pegs || n) * each;
    if (h.type === 'plate') {
      const mid = h.length / 2, m = W.once('plate:' + h.length + ':' + h.width + spec.nutW, () => { const xs = [0, .020, .040, h.length * .8, h.length * .93, h.length]; return W.loft(xs, xs.map((x, i) => { const w = [spec.nutW / 2, spec.nutW / 2 + .003, h.width / 2, h.width / 2 - .002, h.width / 2 - .001, h.width / 2 - .012][i]; return [[w, -.0135], [w, -.0010], [-w, -.0010], [-w, -.0135]]; })); });
      W.mesh(R, m, h.color, { U: D, V: B, W: F, O: nut }, .15);
      R.oriented('box', at(mid, 0, .0000), [h.length * .72, h.width * .62, .0010], mul(h.color, .55), .3, D, B, F);
      const perSide = Math.ceil(total / 2);
      for (let i = 0; i < total; i++) {
        const s = Math.min(n - 1, Math.floor(i / each)), side = i < total / 2 ? 1 : -1, row = side > 0 ? i : total - 1 - i, x = .034 + (h.length - .056) * (row + .5) / perSide, b = side * (h.width / 2 - .017);
        const post = at(x, b, .009), from = G.point(L, E.stringB(spec, s, L) + (each > 1 ? (i % 2 - .5) * .0024 : 0), -.0004);
        R.segment(at(x, b, -.012), at(x, b, .012), .0030, chrome, 'column', .85);
        R.bone(from, post, spec.gauge * 1.1, string, .5);
        const out = side * (h.width / 2 + .013); R.segment(at(x, side * h.width / 2, -.008), at(x, out, -.008), .0020, chrome, 'column', .8);
        R.oriented('sphere', at(x, out + side * .004, -.008), [.0085, .0065, .0055], ivory, .25, D, B, F);
      }
      return;
    }
    // Pegbox: two cheeks and a floor, tapering; the pegs go right through it.
    const w = h.width / 2, end = w * (h.big ? 1.35 : .72), deep = h.big ? .030 : .024;
    const m = W.once('box:' + h.length + ':' + h.width + h.type + (h.big || ''), () => { const xs = [0, h.length * .5, h.length * .92, h.length]; return W.loft(xs, xs.map((x, i) => { const u = i / 3, q = w + (end - w) * u; return [[q, -deep * (1 - .25 * u)], [q, 0], [q - .005, .0005], [q - .005, -deep * .55], [-q + .005, -deep * .55], [-q + .005, .0005], [-q, 0], [-q, -deep * (1 - .25 * u)]]; })); });
    W.mesh(R, m, h.color, { U: D, V: B, W: F, O: nut }, .2);
    if (h.flower) for (let i = 0; i < 5; i++) { const q = i * Math.PI * 2 / 5; R.oriented('sphere', at(h.length + .012 + Math.cos(q) * .011, Math.sin(q) * .013, -.010), [.011, .011, .006], ivory, .2, D, B, F); }
    if (h.big) R.oriented('box', at(h.length + .012, 0, -.012), [.030, end * 2.5, .012], h.color, .2, D, B, F); // the 'shrimp tail' top
    for (let i = 0; i < total; i++) {
      const s = Math.min(n - 1, Math.floor(i / each)), side = i % 2 ? 1 : -1, x = .022 + (h.length - .042) * (total - 1 - i + .5) / total, q = w + (end - w) * x / h.length, big = h.big ? 2.1 : spec.arched ? 1.5 : 1;
      const from = G.point(L, E.stringB(spec, s, L) + (each > 1 ? (i % 2 - .5) * .0024 : 0), -.0004);
      R.segment(at(x, -side * q, -.008), at(x, side * (q + .016 * big), -.008), .0032 * (h.big ? 1.6 : 1), black, 'column', .2);
      R.oriented('sphere', at(x, side * (q + .024 * big), -.008), [.0075 * big ** .5, .0125 * big, .0045 * big ** .5], h.big ? ebony : [.12, .055, .035], .25, D, B, F);
      R.bone(from, at(x, -side * q * .2, -.006), spec.gauge * 1.1, string, .5);
    }
  }
  function drawInstrument(kind) {
    return (R, S) => {
      const P = S.plan, { spec, G } = P, { point, A, B, N } = G, L = spec.scale, n = spec.open.length, F = G.F, string = spec.string || steel;
      const block = (d, b, h, sd, sb, sn, c, m = 0) => R.oriented('box', point(d, b, h), [sd, sb, sn], c, m, A, B, N), disc = (d, b, h0, h1, r, c, m = 0) => R.segment(point(d, b, h0), point(d, b, h1), r, c, 'column', m);
      let back = -.05;
      if (spec.body) {
        const m = bodyMeshes(kind, spec); W.mesh(R, m.bowl, spec.color, F, .28); W.mesh(R, m.face, spec.face, F, .10); back = -spec.body[3][2];
        if (spec.ribs) for (let j = 1; j < 12; j++) { // seams between the ribs of the bowl
          const q = Math.PI * j / 12, L0 = spec.body[0][0], L1 = spec.body.at(-1)[0]; let last = null;
          for (let i = 0; i <= 12; i++) { const d = L0 + (L1 - L0) * (.5 - .5 * Math.cos(Math.PI * i / 12)), p = point(d, m.w(d) * Math.cos(q), TOP - .0004 - m.z(d) * Math.sin(q)); if (last) R.bone(last, p, .0011, mul(spec.color, .45)); last = p; }
        }
        // Binding round the soundboard.
        let prev = null; const e0 = spec.body[0][0], e1 = spec.body.at(-1)[0];
        for (const side of [1, -1]) { prev = null; for (let i = 0; i <= 26; i++) { const d = e0 + (e1 - e0) * (.5 - .5 * Math.cos(Math.PI * i / 26)), p = point(d, side * Math.max(.002, m.w(d) - .0008), TOP + .0002); if (prev) R.bone(prev, p, .0016, mul(spec.color, .5)); prev = p; } }
        if (spec.guard) { const g = spec.hole.at + spec.hole.r + .012; block(g + .004, 0, TOP + .0006, .040, .062, .0012, spec.guard, .3); }
        if (spec.hole) for (const [d, b, r] of spec.hole.small ? [[spec.hole.at, 0, spec.hole.r], [spec.hole.at - .078, .062, .020], [spec.hole.at - .078, -.062, .020]] : [[spec.hole.at, 0, spec.hole.r]]) {
          disc(d, b, TOP - .001, TOP + .0009, r, mul(spec.face, .35)); disc(d, b, TOP - .001, TOP + .0013, r * .90, spec.hole.rose ? mul(spec.face, .62) : [.018, .012, .010]);
          if (spec.hole.rose) for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; R.bone(point(d, b, TOP + .0016), point(d + Math.cos(a) * r * .86, b + Math.sin(a) * r * .86, TOP + .0016), .0016, [.05, .03, .02]); R.oriented('sphere', point(d + Math.cos(a + .39) * r * .55, b + Math.sin(a + .39) * r * .55, TOP + .0012), [r * .15, r * .15, .0012], [.05, .03, .02], 0, A, B, N); }
        }
      }
      if (spec.drum) { // the banjo's pot: resonator, rim, hoop with its hooks, skin
        const q = spec.drum; back = -q.depth; disc(q.centre, 0, TOP - q.depth, TOP - q.depth * .42, q.r + .024, q.back, .25); disc(q.centre, 0, TOP - q.depth * .5, TOP - .002, q.r, q.rim, .85); disc(q.centre, 0, TOP - .003, TOP + .0005, q.r - .003, q.skin);
        for (let i = 0; i < 24; i++) { const a0 = i * Math.PI / 12, a1 = a0 + Math.PI / 12, p = a => point(q.centre + Math.cos(a) * q.r, Math.sin(a) * q.r, TOP + .002); R.bone(p(a0), p(a1), .0034, q.rim, .9); if (i % 2) R.segment(point(q.centre + Math.cos(a0) * (q.r + .004), Math.sin(a0) * (q.r + .004), TOP), point(q.centre + Math.cos(a0) * (q.r + .004), Math.sin(a0) * (q.r + .004), TOP - q.depth * .5), .0020, q.rim, 'column', .9); }
      }
      if (spec.dou) { // the square drum of the shamisen
        const q = spec.dou; back = -q.depth; const m = W.once('dou', () => { const zs = [-q.depth, -q.depth + .004, -q.depth * .5, -.004, 0], g = [.95, .985, 1.02, .985, .95]; return W.loft(zs, zs.map((_, i) => Array.from({ length: 32 }, (_, j) => { const a = j * Math.PI / 16, c = Math.cos(a), s = Math.sin(a), e = .36; return [q.w * g[i] * Math.sign(c) * Math.abs(c) ** e, q.h * g[i] * Math.sign(s) * Math.abs(s) ** e]; }))); });
        const T = { U: N, V: A, W: B, O: point(.030, 0, TOP) }; W.mesh(R, m, q.wood, T, .3);
        R.oriented('box', point(.030, 0, TOP + .0006), [q.w * 1.80, q.h * 1.80, .0014], q.skin, .05, A, B, N); R.oriented('box', point(.030, 0, TOP - q.depth - .0006), [q.w * 1.80, q.h * 1.80, .0014], q.skin, .05, A, B, N);
        R.segment(point(.030, .104, TOP - .046), point(.030, .120, TOP - .046), .050, [.42, .10, .12], 'cushion'); // cover under the forearm
        R.segment(point(-.080, 0, TOP - .05), point(-.100, 0, TOP - .05), .006, ebony, 'column');
      }
      const m = neckMeshes(kind, spec); W.mesh(R, m.neck, spec.color, F, .2); W.mesh(R, m.board, spec.face && spec.fretless ? ebony : spec.arched ? mul(spec.color, .9) : ebony, F, .1);
      if (!spec.fretless) for (let f = 1; f <= spec.frets; f++) {
        const d = E.fretAt(spec, f), w = d > spec.join ? m.half(d) * 2 : spec.ladder ? .060 : spec.heelW;
        if (spec.arched) { let last = null; for (let i = -4; i <= 4; i++) { const p = point(d, i / 4 * w * .54, -.0012 - (i / 4) ** 2 * .010); if (last) R.bone(last, p, .0021, brass, .85); last = p; } }
        else if (spec.ladder) block(d, 0, d > spec.join ? -.0030 : -.0045, d > spec.join ? .010 : .006, w, d > spec.join ? .0050 : .0070, d > spec.join ? [.30, .13, .06] : [.80, .68, .42], .1);
        else block(d, 0, -.0034, kind === 'lute' ? .0016 : .0020, w - .001, .0020, kind === 'lute' ? gut : chrome, kind === 'lute' ? 0 : .9);
      }
      if (spec.inlay) for (const s of [-1, 1]) R.bone(point(spec.join, s * m.half(spec.join) * .96, -.0035), point(L, s * m.half(L) * .96, -.0035), .0022, ivory);
      if (!spec.fretless && !spec.arched && !spec.ladder && kind !== 'lute') for (const f of [3, 5, 7, 10, 12]) if (f <= spec.frets) R.oriented('sphere', point((E.fretAt(spec, f) + E.fretAt(spec, f - 1)) / 2, 0, -.0040), [.0026, .0026, .0005], ivory, .3, A, B, N);
      if (spec.gourd) { const c = point(L * .92, 0, -.040 - spec.gourd * .8); R.oriented('sphere', c, [spec.gourd, spec.gourd * .96, spec.gourd * .86], [.60, .34, .12], .25, A, B, N); disc(L * .92, 0, -.046, -.040, .040, spec.color); }
      // Bridge, strings, tailpiece.
      const b = spec.bridge || { w: spec.bridgeSp * (n - 1) + .030, h: .012, color: [.20, .10, .05] };
      block(0, 0, (TOP - .0012) / 2, b.h > .010 ? .010 : .014, b.w, Math.abs(TOP) - .0010, b.color || ebony, .1);
      const foot = spec.body ? spec.body[0][0] : spec.drum ? spec.drum.centre - spec.drum.r : -.072;
      for (let s = 0; s < n; s++) for (let c = 0; c < (spec.courses || 1); c++) {
        const off = spec.courses > 1 ? (c - .5) * .0026 : 0, g = spec.gauge * (1.7 - .8 * s / Math.max(1, n - 1)), end = spec.short?.s === s ? E.fretAt(spec, spec.short.fret) : L;
        const hot = S.sounding.some(x => x.s === s), ring = S.sounding.find(x => x.s === s), wobble = hot ? .0009 * Math.sin(S.time * 210) * Math.exp(-(S.time - S.struck) * 3) : 0;
        const p0 = point(0, E.stringB(spec, s, 0) + off, -.0004), p1 = point(end, E.stringB(spec, s, end) + off, -.0004);
        if (wobble) { const q = point(end * .4, E.stringB(spec, s, end * .4) + off + wobble, -.0004); R.bone(p0, q, g, string, .6); R.bone(q, p1, g, string, .6); } else R.bone(p0, p1, g, string, .6);
        if (spec.tail || spec.drum || spec.dou || spec.inlay) R.bone(p0, point(foot + .012, E.stringB(spec, s, 0) * .55 + off, TOP + .003), g, string, .6);
        if (end !== L) { R.segment(point(end, E.stringB(spec, s, end), -.004), point(end, E.stringB(spec, s, end) + .016, -.004), .0028, chrome, 'column', .8); R.ball(point(end, E.stringB(spec, s, end) + .021, -.004), [.007, .006, .006], ivory); }
      }
      for (let i = 0; i < (spec.sympathetic || 0); i++) { const v = (i / (spec.sympathetic - 1) - .5) * .046, d = .26 + i * .052; R.bone(point(.004, v * .8, -.005), point(d, v * 1.1, -.0036), .00022, steel, .7); R.segment(point(d, m.half(d), -.016), point(d, m.half(d) + .014, -.016), .0028, ebony, 'column'); }
      if (spec.tail) block(foot + .014, 0, TOP + .002, .030, spec.bridgeSp * n, .003, chrome, .9);
      block(L + .0015, 0, -.0025, .004, spec.nutW - .002, .0052, ivory, .1);
      drawHead(R, spec, G);
      if (kind === 'mandolin') strap(R, point(spec.join + .01, .02, back * .5), point(foot + .004, 0, back * .5));
      if (S.pick) drawPlectrum(R, S.pick, spec, S.handR);
      if (spec.picks) for (const f of [S.handR.thumb, ...S.handR.fingers.slice(0, spec.drone ? 0 : 3).map(x => x.points)]) { const e = f[3], v = unit(sub(e, f[2])); R.segment(add(e, mul(v, -.012)), add(e, mul(v, .001)), .0074, [.86, .80, .62], 'fingertip', .4); }
    };
  }
  /* Over the left shoulder and round the back; between the instrument and the player it lies on the cloth. */
  function strap(R, from, to) {
    const path = window.Figure.strapPath(from, to, .178, .124);
    for (let i = 0; i + 1 < path.length; i++) { const a = path[i], b = path[i + 1], d = sub(b, a), l = Math.hypot(...d), Y = mul(d, 1 / l), out = sub(mul(add(a, b), .5), [0, a[1], .012]), Z = W.ortho(out, Y); R.oriented('box', mul(add(a, b), .5), [.026, l + .008, .003], [.20, .075, .040], 0, cross(Y, Z), Y, Z); }
  }
  function drawPlectrum(R, pick, spec, H) {
    if (spec.plectrum === 'long') { // the risha comes out of the palm, along the curled fingers
      const palm = W.frame(1, H.wrist, H.basis[1], H.basis[2])([.006, .060, -.030]), u = unit(sub(pick.tip, palm)), l = Math.hypot(...sub(pick.tip, palm)), v = W.ortho(pick.side, u);
      R.oriented('box', add(palm, mul(u, l / 2)), [.0055, l, .0014], [.16, .07, .03], .3, v, u, cross(v, u)); return;
    }
    const down = unit(sub(pick.tip, pick.grip)), side = W.ortho(pick.side, down), flat = cross(side, down);
    if (spec.plectrum === 'bachi') { // a wide ivory blade on a square handle
      const blade = W.once('bachi', () => W.loft([0, .004, .070, .100, .185], [.0006, .0014, .0045, .0062, .0085].map((h, i) => { const w = [.040, .040, .019, .0095, .0100][i]; return [[w, -h], [w, h], [-w, h], [-w, -h]]; })));
      W.mesh(R, blade, [.90, .86, .74], { U: pick.s, V: pick.w, W: cross(pick.s, pick.w), O: pick.grip }, .2); return;
    }
    R.oriented('tail', add(pick.tip, mul(down, -.012)), [.0080, -.013, .005], [.16, .07, .03], .3, side, down, flat);
  }

  const DRESS = {
    steelguitar: { attire: { style: 'shirt', top: [.20, .27, .36], trousers: [.10, .12, .19] } },
    mandolin: { female: true, attire: { gown: [.070, .110, .090] } }, ukulele: { attire: { style: 'shirt', shoe: [.40, .33, .24], top: [.17, .33, .36], trousers: [.42, .35, .25] } }, charango: { attire: { style: 'vest', trim: [.80, .55, .12], top: [.42, .13, .09], trousers: [.10, .08, .07], open: [.72, .55, .22] } },
    banjo: { attire: { style: 'vest', tie: 'none', top: [.34, .10, .08], trousers: [.075, .095, .15] } }, lute: { female: true, attire: { gown: [.19, .075, .055] } }, oud: { attire: { style: 'open', top: [.10, .075, .055], trousers: [.055, .048, .044] } },
    sitar: { attire: { style: 'kurta', trim: [.72, .55, .22], top: [.60, .40, .17], trousers: [.72, .68, .58] } }, tanpura: { female: true, attire: { style: 'kurta', trim: [.70, .52, .18], gown: [.36, .055, .110], top: [.36, .055, .110], trousers: [.44, .12, .14] } },
    shamisen: { female: true, attire: { style: 'kimono', accent: [.62, .50, .24], trim: [.70, .16, .14], gown: [.13, .10, .23], top: [.13, .10, .23], trousers: [.13, .10, .23] } }, pipa: { female: true, attire: { style: 'qipao', gown: [.35, .055, .065] } }, balalaika: { attire: { style: 'kosovorotka', trim: [.78, .62, .22], top: [.52, .075, .060], trousers: [.050, .046, .052] } },
  };
  for (const kind in SPECS) {
    const spec = SPECS[kind], dress = DRESS[kind], paint = drawInstrument(kind);
    W.register(kind, {
      spec,
      plan: song => E.plan(kind, song),
      stateAt(P, t) {
        const S = E.stateAt(P, t), k = E.indexAt(P.events, S.time), e = P.events[k];
        S.struck = e ? e.t : 0; S.cameraSubjects = { neck: P.G.point(spec.scale * .6, 0, 0), body: P.G.point(.05, 0, 0) };
        const low = spec.posture !== 'stand' ? .06 : 0;
        S.head = { pos: [0, 1.590, -.022], pitch: .16 + low, yaw: Math.PI + .22, roll: .02 };
        if (kind === 'pipa') S.head = { pos: [-.030, 1.590, -.022], pitch: .12, yaw: Math.PI + .10, roll: .10 };
        if (spec.drone) { // the tanpura player's left hand lies on the knee
S.handL = W.rest(-1, [.285, .985, -.200]); S.armL = W.arm(-1, S.handL.wrist, [1, -.4, .3]); S.contacts = [];
        }
        return W.settle(S, { posture: spec.posture, legs: spec.legs, time: S.time });
      },
      draw: (R, S, opts) => W.draw(R, S, opts, { ...dress, instrument: paint }),
    });
  }
  return { SPECS, knots, assignDigits, drawHead, neckMeshes, bodyMeshes };
})();
