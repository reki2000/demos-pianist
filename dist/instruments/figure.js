'use strict';
/* Proportions and clothes shared by every performer (window.Figure): an adult of about
 * 1.70 m and 7.5 heads. Instruments only say where the joints are.
 *
 * coat() draws the upper garment. Its details (lapels, shirt front, tie, neckline, collar
 * bands, plackets, sashes) are patches lying on the surface of the 'jacket' shape of gl.js,
 * so they follow the chest however a player leans; each is built once and instanced. */
window.Figure = (() => {
  const { add, sub, mul, dot, cross, unit } = window.Kin;
  const THIGH = 0.076, KNEE = 0.066;
  const shade = (c, k) => c.map(v => Math.min(1, v * k + (k > 1 ? (k - 1) * .02 : 0)));
  const EBONY = [.022, .021, .022], WHITE = [.86, .85, .82], SKIN = [.74, .55, .43], LEATHER = [.075, .042, .026], BRASS = [.66, .50, .24];

  // ---- Trousers -------------------------------------------------------------
  function cloth(R, shape, a, b, r, color, hint = [0, .55, -1]) { // the crease of the leg looks forward, on a lap up
    const Y = unit(sub(b, a)), Z = unit(sub(hint, mul(Y, dot(hint, Y)))), half = Math.hypot(...sub(b, a)) / 2;
    if (R.oriented) R.oriented(shape, mul(add(a, b), .5), [r, half, r], color, 0, cross(Y, Z), Y, mul(Z, -1)); else R.segment(a, b, r, color, 'bodyLimb');
  }
  /* One trouser leg. */
  function leg(R, hip, knee, ankle, color, k = 1) {
    cloth(R, 'thigh', hip, knee, KNEE * k, color);
    R.ball(knee, [KNEE * k, KNEE * k, KNEE * k], color);
    cloth(R, 'shin', knee, add(ankle, mul(unit(sub(ankle, knee)), .022)), KNEE * k, color);
  }
  /* A seated player's leg: trousers, or a long gown falling from the knee to the floor. */
  function lap(R, hip, knee, ankle, color, robe) {
    if (!robe) return leg(R, hip, knee, ankle, color, 1.04);
    cloth(R, 'thigh', hip, knee, .068, color); R.ball(knee, [.068, .068, .068], color); window.BowHand.drape(R, knee, ankle, .072, color);
  }
  /* Trousers and shoes of a standing player; at() places a point of a figure at the origin.
   * dress: { style, coat (colour of the garment above), belt } */
  function standing(R, at, color, shoe, { dip = 0, female = false, dress = null } = {}) {
    const k = female ? 0.92 : 1, style = dress?.style || 'suit'; // dip: the pelvis sinks, the knees bend and keep their bones
    if (style === 'kilt') return kilt(R, at, dress, shoe);
    for (const s of [-1, 1]) {
      const hip = [s * 0.080, 0.880 - dip, 0.006], ankle = [s * 0.104, 0.075, 0.010];
      const knee = dip ? window.Kin.arm(hip, ankle, 0.4008, 0.4058, [0, 0, -1], { min: 0, slack: 0 }).elbow : [s * 0.096, 0.480, -0.014];
      leg(R, at(hip), at(knee), at(ankle), color, k);
      R.piece('shoe', at([s * 0.106, 0.036, -0.066]), [.052, .038, .138], shoe, 0, Math.PI, 0);
    }
    const top = dress?.coat || color, long = LONG[style] || 0, loose = long || !TUCKED.has(style), h2 = loose ? .86 : 1;
    R.piece('hips', at([0, 0.915 - dip, 0.012]), [.163 * k * h2, .116, .116 * k * h2], loose ? top : color);
    if (long || !TUCKED.has(style)) { // the skirt of the jacket, or the tail of a loose shirt
      const h = long || .115;
      R.piece('coat', at([0, 1.000 - h - dip * .5, 0.012]), [(.172 + (long ? .012 : 0)) * k, h, (.126 + (long ? .012 : 0)) * k], top);
    } else {
      R.piece('column', at([0, 1.012 - dip, 0.011]), [.1475 * k, .0165, .1085 * k], dress?.belt || LEATHER, 0, 0, 0, .15);
      R.box(at([0, 1.012 - dip, -.0985 - (female ? -.006 : 0)]), [.036, .028, .008], BRASS, .8);
    }
  }
  const TUCKED = new Set(['shirt', 'vest']), LONG = { kurta: .235, tunic: .225, tang: .150, happi: .16, kosovorotka: .17 };
  function kilt(R, at, dress, shoe) {
    const c = dress.tartan || [.10, .18, .12];
    R.piece('skirt', at([0, .745, .010]), [.205, .255, .165], c);
    for (let i = 0; i < 3; i++) R.piece('column', at([0, .54 + i * .09, .010]), [.2095 - i * .019, .004, .1690 - i * .0155], i % 2 ? [.62, .52, .18] : [.45, .07, .07]);
    R.piece('column', at([0, .985, .011]), [.146, .022, .108], EBONY); R.box(at([0, .985, -.099]), [.052, .038, .008], [.70, .70, .72], .9);
    R.piece('cushion', at([0, .800, -.128]), [.046, .058, .018], [.55, .50, .44]); for (const x of [-.02, 0, .02]) R.segment(at([x, .775, -.147]), at([x, .715, -.150]), .006, EBONY, 'rod');
    for (const s of [-1, 1]) {
      const knee = [s * .100, .480, -.014], ankle = [s * .104, .070, .010];
      R.segment(at([s * .092, .62, 0]), at(knee), .056, SKIN, 'bodyLimb'); R.ball(at(knee), [.052, .052, .054], SKIN);
      cloth(R, 'shin', at(add(knee, [0, -.03, 0])), at(ankle), .054, [.78, .75, .66]); R.piece('column', at([s * .1005, .425, -.010]), [.058, .022, .058], [.84, .81, .72]);
      R.piece('shoe', at([s * 0.106, 0.036, -0.066]), [.052, .038, .138], shoe, 0, Math.PI, 0);
    }
  }

  // ---- Patches on the chest ---------------------------------------------------
  // The rings of the 'jacket' shape in gl.js: [y, half width, half depth].
  const CHEST = [[-1, .62, .70], [-.95, .74, .80], [-.62, .72, .81], [-.35, .74, .83], [-.15, .79, .87], [.12, .87, .92], [.38, .95, .94], [.56, .995, .92], [.70, 1, .88], [.80, .95, .80], [.88, .80, .70], [.95, .56, .55], [1, .30, .36]];
  function ring(y) { let i = 0; while (i < CHEST.length - 2 && CHEST[i + 1][0] < y) i++; const a = CHEST[i], b = CHEST[i + 1], u = Math.max(0, Math.min(1, (y - a[0]) / (b[0] - a[0]))); return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; }
  const on = (x, y, lift) => { const [w, d] = ring(y), q = Math.max(-.985, Math.min(.985, x / w)); return [x * (1 + lift * Math.abs(q)), y, -(d * Math.sqrt(1 - q * q) + lift)]; };
  const at2 = (list, y) => { if (y >= list[0][0]) return list[0][1]; for (let i = 1; i < list.length; i++) if (y >= list[i][0]) { const a = list[i - 1], b = list[i]; return a[1] + (b[1] - a[1]) * (y - a[0]) / (b[0] - a[0]); } return list.at(-1)[1]; };
  const lie = p => { const [w, d] = ring(p[1]), k = (ring(Math.min(1, p[1] + .06))[1] - ring(p[1] - .06)[1]) / .12; return unit([p[0] / (w * w), -k / d, p[2] / (d * d)]); }; // normal of the chest under a point
  const tri = (out, a, b, c) => { for (const p of [a, b, c]) out.push(...p, ...lie(p)); };
  const quad = (out, a, b, c, d) => { tri(out, a, b, c); tri(out, a, c, d); };
  /* Cloth between two edges x(y), both lists of [y, x] from the top down. */
  function strip(out, left, right, lift, cols = 4) {
    const ys = [...new Set([...left, ...right, ...CHEST].map(p => p[0]))].filter(y => y <= left[0][0] && y >= left.at(-1)[0]).sort((a, b) => b - a), rows = [];
    for (let i = 0; i < ys.length; i++) { rows.push(ys[i]); if (i + 1 < ys.length && ys[i] - ys[i + 1] > .1) rows.push((ys[i] + ys[i + 1]) / 2); }
    const p = (y, k) => { const a = at2(left, y), b = at2(right, y); return on(a + (b - a) * k / cols, y, lift); };
    for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < cols; k++) quad(out, p(rows[i], k), p(rows[i], k + 1), p(rows[i + 1], k + 1), p(rows[i + 1], k));
  }
  function buttons(out, list, r = .022) { // small domes; the chest is 1.5 times as wide as deep
    for (const [x, y] of list) for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, b = a + Math.PI / 4, q = (t, k, l) => { const c = on(x + r * k * Math.cos(t), y + r * k * .76 * Math.sin(t), l); return c; }; tri(out, q(a, .6, .075), q(b, .6, .075), on(x, y, .08)); quad(out, q(a, 1, .035), q(b, 1, .035), q(b, .6, .075), q(a, .6, .075)); }
  }
  function sash(out, y0, y1, lift, n = 30) {
    const p = (j, y) => { const a = j / n * Math.PI * 2, [w, d] = ring(y); return [Math.cos(a) * (w + lift), y, Math.sin(a) * (d + lift)]; };
    for (let j = 0; j < n; j++) { const a = p(j, y0), b = p(j + 1, y0), c = p(j + 1, y1), d = p(j, y1), m = q => { const l = Math.hypot(q[0], q[2]); return [q[0] / l, 0, q[2] / l]; }; for (const q of [a, b, c, a, c, d]) out.push(...q, ...m(q)); }
  }
  const both = f => { const o = []; f(o, 1); f(o, -1); return o; }, flip = (l, s) => l.map(([y, x]) => [y, x * s]), one = f => { const o = []; f(o); return o; };
  const V = [[.985, .26], [.85, .27], [.55, .200], [.15, .095], [-.14, .008]], WIDE = [[.985, .26], [.8, .25], [.3, .23], [-.2, .13], [-.55, .008]];
  const SCOOP = [[.985, .30], [.90, .52], [.80, .50], [.70, .40], [.62, .24], [.585, .02]];
  const PARTS = {
    vee: () => one(o => strip(o, flip(V, -1), V, .012, 6)),
    // Lapel below the notch, collar above it; the roll of the cloth stands off the chest.
    lapels: () => both((o, s) => { strip(o, flip(V.filter(p => p[0] <= .56).concat([]).map((p, i) => (i ? p : [.56, .202])), s), flip([[.56, .55], [.40, .50], [.10, .28], [-.14, .035]], s), .042); strip(o, flip([[.975, .25], [.85, .265], [.60, .215]], s), flip([[.975, .37], [.80, .45], [.60, .43]], s), .046, 3); }),
    openLapels: () => both((o, s) => { strip(o, flip(WIDE.filter(p => p[0] <= .5).length ? [[.52, .235], [.3, .23], [-.2, .13], [-.55, .008]] : [], s), flip([[.52, .56], [.3, .46], [-.2, .27], [-.55, .03]], s), .042); strip(o, flip([[.975, .25], [.8, .25], [.57, .245]], s), flip([[.975, .37], [.80, .46], [.57, .45]], s), .046, 3); }),
    wide: () => one(o => strip(o, flip(WIDE, -1), WIDE, .012, 8)),
    closing: () => one(o => { strip(o, [[-.14, -.010], [-.99, -.006]], [[-.14, .008], [-.99, .030]], .018, 1); }),
    pockets: () => both((o, s) => { if (s > 0) strip(o, [[.40, .36], [.355, .36]], [[.40, .62], [.355, .62]], .03, 3); strip(o, [[-.70, s * .34], [-.78, s * .34]], [[-.70, s * .62], [-.78, s * .62]], .03, 3); }),
    square: () => one(o => strip(o, [[.455, .43], [.40, .40]], [[.455, .55], [.40, .58]], .022, 3)),
    jacketButtons: () => one(o => buttons(o, [[.045, -.20], [.045, -.48]], .030)),
    studs: () => one(o => buttons(o, [[0, .62], [0, .38], [0, .14]], .014)),
    // Points of a shirt collar, turned down.
    points: () => both((o, s) => { const a = on(s * .035, .985, .05), b = on(s * .27, .985, .055), c = on(s * .235, .86, .06), d = on(s * .125, .80, .055); quad(o, a, b, c, d); }),
    bow: () => both((o, s) => { const p = (x, y, l) => on(x, y, l); quad(o, p(s * .02, .955, .10), p(s * .17, .995, .10), p(s * .17, .875, .11), p(s * .02, .915, .11)); quad(o, p(-s * .025, .960, .125), p(s * .025, .960, .125), p(s * .025, .905, .125), p(-s * .025, .905, .125)); }),
    tie: () => one(o => { strip(o, [[.96, -.055], [.88, -.040]], [[.96, .055], [.88, .040]], .075, 2); strip(o, [[.87, -.034], [.2, -.068], [-.13, -.055]], [[.87, .034], [.2, .068], [-.13, .055]], .035, 2); }),
    placket: () => one(o => strip(o, [[.86, -.040], [-.99, -.042]], [[.86, .040], [-.99, .042]], .018, 2)),
    shirtButtons: () => one(o => buttons(o, [[0, .70], [0, .42], [0, .14], [0, -.14], [0, -.42], [0, -.70]], .014)),
    openNeck: () => one(o => strip(o, [[.985, -.15], [.88, -.10], [.72, -.005]], [[.985, .15], [.88, .10], [.72, .005]], .024, 4)),
    scoop: () => one(o => strip(o, flip(SCOOP, -1), SCOOP, .010, 10)),
    trim: () => both((o, s) => strip(o, flip(SCOOP, s), flip(SCOOP.map(([y, x]) => [Math.min(.985, y - (y < .8 ? .035 : 0)), x + .035]), s), .020, 1)),
    waist: () => one(o => sash(o, -.52, -.40, .022)),
    // Kimono: the wearer's left panel lies over the right one.
    throat: () => one(o => strip(o, [[.985, -.24], [.70, -.10], [.50, 0]], [[.985, .24], [.70, .12], [.50, .015]], .010, 4)),
    under: () => { const o = []; strip(o, [[.985, .19], [.44, -.02], [.10, -.16]], [[.985, .29], [.44, .07], [.10, -.07]], .030, 2); strip(o, [[.985, -.29], [.50, -.08]], [[.985, -.19], [.50, .02]], .022, 2); return o; },
    bands: () => { const o = []; strip(o, [[.985, .26], [.44, .045], [-.40, -.30]], [[.985, .42], [.44, .19], [-.40, -.15]], .045, 2); strip(o, [[.985, -.42], [.40, -.17]], [[.985, -.26], [.40, -.02]], .034, 2); return o; },
    obi: () => one(o => sash(o, -.95, -.30, .060)), cord: () => one(o => sash(o, -.62, -.56, .078)), belt: () => one(o => sash(o, -.78, -.66, .035)),
    mandarin: () => one(o => { const p = (a, y, l) => [Math.sin(a) * (.285 + l), y, -.02 - Math.cos(a) * (.40 + l * 1.3)]; for (let i = 0; i < 16; i++) { const a = .10 + i * (Math.PI * 2 - .20) / 16, b = a + (Math.PI * 2 - .20) / 16; quad(o, p(a, .955, .03), p(b, .955, .03), p(b, 1.075, 0), p(a, 1.075, 0)); } }),
    stand: () => one(o => { const p = (a, y, l) => [Math.sin(a) * (.285 + l), y, -.02 - Math.cos(a) * (.40 + l * 1.3)]; for (let i = 0; i < 14; i++) { const a = .75 + i * (Math.PI * 2 - 1.5) / 14, b = a + (Math.PI * 2 - 1.5) / 14; quad(o, p(a, .94, .05), p(b, .94, .05), p(b, 1.085, .02), p(a, 1.085, .02)); } }),
    halfPlacket: () => one(o => strip(o, [[.96, -.050], [.18, -.050]], [[.96, .050], [.18, .050]], .024, 2)),
    halfButtons: () => one(o => buttons(o, [[0, .82], [0, .62], [0, .42], [0, .24]], .015)),
    sidePlacket: () => one(o => strip(o, [[.96, .16], [.30, .16]], [[.96, .26], [.30, .26]], .024, 2)),
    frogs: () => one(o => { for (const y of [.80, .48, .16, -.16, -.48]) { strip(o, [[y + .022, -.13], [y - .022, -.13]], [[y + .022, .13], [y - .022, .13]], .030, 2); } }),
    slant: () => one(o => { const L = [[.93, .06], [.74, .30], [.56, .66]]; strip(o, L.map(([y, x]) => [y, x - .02]), L.map(([y, x]) => [y, x + .035]), .030, 1); }),
    yoke: () => one(o => { const n = 22, p = (i, k) => { const a = -1.25 + i * 2.5 / n; return on(Math.sin(a) * (.30 + k * .20), .93 - Math.cos(a) * (.16 + k * .20), .026); }; for (let i = 0; i < n; i++) quad(o, p(i, 0), p(i + 1, 0), p(i + 1, 1), p(i, 1)); strip(o, [[.58, -.07], [.12, -.07]], [[.58, .07], [.12, .07]], .026, 2); }),
    vneck: () => one(o => strip(o, flip(V.slice(0, 3).concat([[.20, .01]]), -1), V.slice(0, 3).concat([[.20, .01]]), .014, 6)),
    ribbon: () => one(o => { strip(o, [[.30, .02], [-.55, .06]], [[.30, .13], [-.55, .20]], .05, 2); strip(o, [[.30, -.06], [-.25, -.16]], [[.30, .04], [-.25, -.03]], .045, 2); quad(o, on(-.12, .36, .06), on(.20, .40, .06), on(.20, .26, .06), on(-.12, .28, .06)); }),
    tapes: () => both((o, s) => { strip(o, flip([[.96, .33], [.4, .34], [-.98, .40]], s), flip([[.96, .41], [.4, .42], [-.98, .47]], s), .026, 1); }),
    hem: () => one(o => { sash(o, -.97, -.88, .02); }),
  };
  const built = {};
  // 'a+b' is one mesh: patches of one colour are sewn together, each mesh being a draw call.
  const mesh = name => built[name] ||= new Float32Array(name.split('+').flatMap(n => [...PARTS[n]()]));
  /* Frame of R.piece(shape, p, s, color, rx, ry, rz); a player who faces +Z has front = 1. */
  function pose(p, s, rx, ry, rz, front) {
    const f = front ? -1 : 1, c = Math.cos(rx), n = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
    const turn = v => { const x = v[0] * cy + v[2] * sy, z = v[2] * cy - v[0] * sy; return [x * cz - v[1] * sz, x * sz + v[1] * cz, z]; };
    return { U: turn([s[0] * f, 0, 0]), V: turn([0, s[1] * c, s[1] * n]), W: turn([0, -s[2] * n * f, s[2] * c * f]), O: p };
  }
  const list = {
    suit: (c, o) => [[o.tie === 'long' ? 'vee+points' : 'vee+points+square', o.shirt || WHITE], ['lapels+pockets', shade(c, o.formal === false ? 1.12 : 1.5), .22],
      [o.tie === 'none' || o.tie === 'long' ? 'closing+jacketButtons' : 'closing+jacketButtons+bow+studs', EBONY, .3], ...(o.tie === 'none' ? [['openNeck', SKIN]] : o.tie === 'long' ? [['tie', o.accent || [.23, .035, .05], .15]] : [])],
    open: (c, o) => [['wide+placket+stand+points', o.shirt || WHITE], ['openNeck', SKIN], ['shirtButtons', shade(o.shirt || WHITE, .55), .3], ['openLapels+pockets', shade(c, 1.18)]],
    shirt: (c, o) => [['placket+stand+points', shade(c, 1.14)], ['openNeck', SKIN], ['shirtButtons', o.accent || shade(c, 2.2), .3]],
    vest: (c, o) => [[o.tie === 'none' ? 'vneck+points+stand' : 'vneck+points', o.shirt || WHITE], ...(o.tie === 'none' ? [['openNeck', SKIN]] : []), [o.tie === 'bow' ? 'bow+shirtButtons' : 'shirtButtons', o.accent || (o.tie === 'bow' ? EBONY : BRASS), .7], ...(o.trim ? [['tapes', o.trim]] : [])],
    gown: (c, o) => [['scoop', SKIN], ['trim+waist', o.accent || shade(c, 1.5), .25]],
    kimono: (c, o) => [['throat', SKIN], ['under', WHITE], ['bands', shade(c, 1.18)], ['obi', o.accent || [.62, .47, .20], .2], ['cord', o.trim || [.62, .10, .10]]],
    happi: (c, o) => [['throat', SKIN], ['bands', o.trim || [.84, .82, .76]], ['belt', o.accent || [.80, .78, .70]]],
    kurta: (c, o) => [['mandarin+halfPlacket', o.trim || shade(c, 1.15)], ['halfButtons', BRASS, .8]],
    tang: (c, o) => [['mandarin', shade(c, 1.35), .2], ['closing', shade(c, .5)], ['frogs', o.trim || BRASS, .4]],
    qipao: (c, o) => [['mandarin', shade(c, 1.35), .2], ['slant', o.trim || BRASS, .4], ['waist', shade(c, .8)]],
    kosovorotka: (c, o) => [['mandarin+sidePlacket+hem', o.trim || BRASS], ['belt', o.accent || [.75, .60, .22]]],
    tunic: (c, o) => [['yoke', o.trim || BRASS, .2], ['openNeck', SKIN]],
    hanbok: (c, o) => [['throat', WHITE], ['under', WHITE], ['ribbon', o.trim || [.62, .10, .16], .2]],
  };
  list.kilt = (c, o) => list.vest(c, { ...o, tie: o.tie || 'long' }).concat([['tie', o.accent || [.10, .18, .12]]]);
  /* The upper garment in place of R.piece('jacket', …). o: { style, shirt, tie: 'bow' | 'long' | 'none', accent, trim, front } */
  function coat(R, p, s, color, rx = 0, ry = 0, rz = 0, o = {}) {
    if (TUCKED.has(o.style) || o.style === 'kilt') { p = [p[0], p[1] + .012, p[2]]; s = [s[0], s[1] * .93, s[2]]; } // ends at the belt
    R.piece('jacket', p, s, color, rx, ry, rz);
    const style = list[o.style] ? o.style : 'suit'; if (!R.mesh) return;
    const F = pose(p, s, rx, ry, rz, o.front);
    for (const [name, c, gloss = 0] of list[style](color, o)) R.mesh(mesh(name), c, F, gloss);
  }
  const sleeves = o => ({ vest: o?.shirt || WHITE, kilt: o?.shirt || WHITE })[o?.style]; // colour of the sleeves where the coat has none
  const bare = style => ['gown', 'shirt', 'open', 'kimono', 'happi', 'tunic', 'hanbok'].includes(style); // the neck shows down to the garment

  /* The neck leans forward out of the shoulders and carries the skull from below and
   * behind, so the jaw stays clear of it. head: {pos, pitch, yaw, roll} (yaw = Math.PI
   * looks to -Z); it nods about the top of the neck. Men wear a shirt collar. */
  function neck(R, base, head, { female = false, attire, shirt, skin, style }) {
    const { pos, pitch = 0, yaw = Math.PI, roll = 0 } = head, cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw), cr = Math.cos(roll), sr = Math.sin(roll);
    const y = -0.047, z = -0.040, y1 = y * cp - z * sp, z1 = y * sp + z * cp, x2 = z1 * sy;
    const top = add(pos, [x2 * cr - y1 * sr, x2 * sr + y1 * cr, z1 * cy]);
    const up = unit(sub(top, base)), on = d => add(base, mul(up, d)), r = female ? 0.0435 : 0.0505;
    const open = bare(style || (female ? 'gown' : 'suit'));
    R.segment(on(-0.075), on(0.018), female ? 0.074 : 0.088, open ? skin : attire, 'forearm');
    if (!female && shirt && !['shirt', 'open', 'kimono', 'happi', 'tunic', 'hanbok', 'kurta', 'tang', 'qipao', 'kosovorotka', 'gown'].includes(style)) R.segment(on(-0.012), on(0.030), r + 0.005, shirt, 'bodyLimb');
    R.segment(on(-0.02), top, r, skin, 'bodyLimb');
  }
  /* The way of an instrument's strap from one pin over the left shoulder and round the back to the
   * other, lying on the coat (half width w, half depth d). */
  function strapPath(from, to, w, d) {
    const on = (a, y) => { const [u, v] = ring(y); return [Math.sin(a) * (w * u + .010 + Math.max(0, -y) * .035), 1.18 + .254 * y, .012 - Math.cos(a) * (d * v + .010 + Math.max(0, -y) * .035)]; }, clear = p => { const z = p[2] - .002; return p[0] > .02 && Math.abs(z) < .062 ? [p[0], Math.max(p[1], 1.379 + Math.sqrt(.062 ** 2 - z * z) + .004), p[2]] : p; }; // over the shoulder joint
    const way = [[.62, .74], [1.10, .93], [1.75, .955], [2.55, .72], [3.25, .30], [3.95, -.05], [4.55, -.30], [5.05, -.36]], out = [from];
    for (let i = 0; i < way.length; i++) for (let k = 0; k < (i + 1 < way.length ? 3 : 1); k++) { const b = way[i + 1] || way[i], u = k / 3; out.push(clear(on(way[i][0] + (b[0] - way[i][0]) * u, way[i][1] + (b[1] - way[i][1]) * u))); }
    return out.concat([to]);
  }
  return { strapPath, leg, lap, cloth, standing, neck, coat, sleeves };
})();
