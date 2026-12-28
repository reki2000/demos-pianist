'use strict';
/* The heads of the string instruments (window.StringHeads): pegbox, scroll and pegs of
 * the violin family, the geared scroll of the double bass, the slotted head of the
 * classical guitar and the six/four-in-line heads of the electric instruments, each
 * with its strings running from the nut onto the pegs that wind them.
 *
 * Local coordinates in metres: x from the nut away from the body, y across the strings
 * towards the LOWEST string, z out of the fingerboard (0 = its surface at the nut).
 * Everything is baked once into one mesh per material; draw() costs a handful of calls.
 *
 *   const head = StringHeads.violin({ nut: [y0..y3], stringZ, gauges });
 *   StringHeads.draw(R, head, { U, V, W, O });        // V points to the lowest string */
window.StringHeads = (() => {
  const { add, sub, mul, dot, cross, unit, clamp } = window.Kin;
  const TAU = Math.PI * 2, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  // Monotone-ish cubic through [x, value] knots.
  const curve = knots => x => {
    let i = 0; while (i < knots.length - 2 && x > knots[i + 1][0]) i++;
    const [x0, a] = knots[i], [x1, b] = knots[i + 1], h = x1 - x0, t = clamp((x - x0) / h, 0, 1);
    const slope = k => { const p = knots[Math.max(0, k - 1)], q = knots[Math.min(knots.length - 1, k + 1)]; return (q[1] - p[1]) / (q[0] - p[0]); };
    return (2 * t ** 3 - 3 * t * t + 1) * a + (t ** 3 - 2 * t * t + t) * h * slope(i) + (3 * t * t - 2 * t ** 3) * b + (t ** 3 - t * t) * h * slope(i + 1);
  };

  // ---- Mesh building ---------------------------------------------------------
  // `place` maps points of a tilted head into the local frame; `turn` its normals.
  function builder(place = p => p, turn = n => n) {
    const data = [], put = (p, n) => data.push(...place(p), ...turn(n));
    const tri = (a, b, c, na, nb = na, nc = na) => { put(a, na); put(b, nb); put(c, nc); };
    const quad = (a, b, c, d, na, nb = na, nc = na, nd = na) => { tri(a, b, c, na, nb, nc); tri(a, c, d, na, nc, nd); };
    // Rows of points; smooth normals turned to the side of `out(point, i, j)`.
    function sheet(P, out, { closed = false } = {}) {
      const rows = P.length, cols = P[0].length, wrap = j => (closed ? (j + cols) % cols : clamp(j, 0, cols - 1));
      const N = P.map((row, i) => row.map((p, j) => {
        const n = cross(sub(P[Math.min(rows - 1, i + 1)][j], P[Math.max(0, i - 1)][j]), sub(row[wrap(j + 1)], row[wrap(j - 1)])), o = out(p, i, j), l = Math.hypot(...n);
        return l < 1e-14 ? unit(o) : mul(n, (dot(n, o) < 0 ? -1 : 1) / l);
      }));
      for (let i = 0; i + 1 < rows; i++) for (let j = 0; j < (closed ? cols : cols - 1); j++) { const k = wrap(j + 1); quad(P[i][j], P[i + 1][j], P[i + 1][k], P[i][k], N[i][j], N[i + 1][j], N[i + 1][k], N[i][k]); }
    }
    // Closed sections [[y, z]...] at stations xs; edges sharper than ~40 degrees stay sharp.
    function loft(xs, sections, { caps = true } = {}) {
      const count = sections[0].length, area = s => s.reduce((a, p, j) => { const q = s[(j + 1) % count]; return a + p[0] * q[1] - q[0] * p[1]; }, 0);
      const P = sections.map((s, i) => s.map(([y, z]) => [xs[i], y, z])), sign = Math.sign(area(sections[0])) || 1;
      const face = P.map((row, i) => row.map((p, j) => {
        const q = row[(j + 1) % count], e = sub(q, p), k = i ? i - 1 : i, l = i ? i : i + 1, m = Math.min(P.length - 1, i + 1);
        const along = sub(add(P[m][j], P[m][(j + 1) % count]), add(P[k][j], P[k][(j + 1) % count]));
        const o = [0, e[2] * sign, -e[1] * sign], n = cross(l === i ? along : along, e), len = Math.hypot(...n);
        return len < 1e-14 ? (Math.hypot(...o) > 1e-9 ? unit(o) : [0, 0, 1]) : mul(n, (dot(n, o) < 0 ? -1 : 1) / len);
      }));
      const corner = (i, j, other) => { const a = face[i][j], b = face[i][(other + count) % count]; return dot(a, b) > .76 ? unit(add(a, b)) : a; };
      for (let i = 0; i + 1 < P.length; i++) for (let j = 0; j < count; j++) {
        const k = (j + 1) % count;
        quad(P[i][j], P[i + 1][j], P[i + 1][k], P[i][k], corner(i, j, j - 1), corner(i + 1, j, j - 1), corner(i + 1, j, j + 1), corner(i, j, j + 1));
      }
      if (caps) for (const [i, s] of [[0, -1], [P.length - 1, 1]]) {
        const c = mul(P[i].reduce(add), 1 / count);
        for (let j = 0; j < count; j++) tri(c, P[i][j], P[i][(j + 1) % count], [s, 0, 0]);
      }
    }
    const basis = d => { const a = unit(d), b = unit(cross(a, Math.abs(a[1]) > .8 ? [1, 0, 0] : [0, 1, 0])); return [a, b, cross(a, b)]; };
    // Turned part: profile [[distance, radius]...] along an axis.
    function lathe(from, axis, profile, sides = 16) {
      const [a, b, c] = basis(axis);
      for (let i = 0; i + 1 < profile.length; i++) {
        const [h0, r0] = profile[i], [h1, r1] = profile[i + 1], l = Math.hypot(h1 - h0, r1 - r0) || 1, na = -(r1 - r0) / l, nr = (h1 - h0) / l;
        const at = (h, r, w) => add(from, add(mul(a, h), add(mul(b, Math.cos(w) * r), mul(c, Math.sin(w) * r)))), nn = w => add(mul(a, na), add(mul(b, Math.cos(w) * nr), mul(c, Math.sin(w) * nr)));
        for (let j = 0; j < sides; j++) { const w = TAU * j / sides, x = TAU * (j + 1) / sides; quad(at(h0, r0, w), at(h1, r1, w), at(h1, r1, x), at(h0, r0, x), nn(w), nn(w), nn(x), nn(x)); }
      }
    }
    const rod = (a, b, r, r2 = r, sides = 14) => { const l = Math.hypot(...sub(b, a)); lathe(a, sub(b, a), [[0, 0], [0, r], [l, r2], [l, 0]], sides); };
    // Round wire through points.
    function wire(points, r, sides = 6) {
      let side = null;
      const rows = points.map((p, i) => {
        const d = unit(sub(points[Math.min(points.length - 1, i + 1)], points[Math.max(0, i - 1)]));
        side = side ? unit(sub(side, mul(d, dot(side, d)))) : basis(d)[1];
        const up = cross(d, side);
        return Array.from({ length: sides }, (_, j) => add(p, add(mul(side, Math.cos(TAU * j / sides) * r), mul(up, Math.sin(TAU * j / sides) * r))));
      });
      sheet(rows, (p, i) => sub(p, points[i]), { closed: true });
    }
    function ball(c, [a, b, d], X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], squash = 2, rows = 10, cols = 18) {
      const pow = v => Math.sign(v) * Math.abs(v) ** (2 / squash);
      sheet(Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: cols }, (_, j) => {
        const u = Math.PI * (i / rows - .5), w = TAU * j / cols;
        return add(c, add(mul(X, a * pow(Math.cos(u)) * pow(Math.cos(w))), add(mul(Y, b * pow(Math.cos(u)) * pow(Math.sin(w))), mul(Z, d * Math.sin(u)))));
      })), p => sub(p, c), { closed: true });
    }
    const block = (c, [a, b, d]) => loft([c[0] - a / 2, c[0] + a / 2], [0, 1].map(() => [[c[1] - b / 2, c[2] - d / 2], [c[1] + b / 2, c[2] - d / 2], [c[1] + b / 2, c[2] + d / 2], [c[1] - b / 2, c[2] + d / 2]]));
    return { data, tri, quad, sheet, loft, lathe, rod, wire, ball, block };
  }
  const bake = (parts, extra = {}) => ({ parts: parts.filter(p => p[0].data.length).map(([b, color, metal = 0]) => ({ mesh: new Float32Array(b.data), color, metal })), ...extra });
  function draw(R, head, frame) { if (R.mesh) for (const p of head.parts) R.mesh(p.mesh, p.color, frame, p.metal); }

  // A string from the nut over `via` points, wound `turns` times onto a shaft along `axis`
  // (centre c, radius r), arriving on the side `top` and winding on towards `advance`.
  function wound(path, c, axis, top, r, gauge, turns, advance) {
    const from = path[path.length - 1], R0 = r + gauge, side = cross(axis, top);
    // Tangent point as seen from the last fixed point, in the plane across the shaft.
    const d = sub(from, c), a = dot(d, side), b = dot(d, top), l = Math.max(R0 * 1.0001, Math.hypot(a, b)), base = Math.atan2(a, b), open = Math.acos(clamp(R0 / l, -1, 1));
    const pick = [base - open, base + open].map(w => [w, Math.cos(w)]).sort((p, q) => q[1] - p[1])[0][0], sense = Math.sign(Math.sin(pick - base)) || 1;
    const out = path.slice(), steps = Math.ceil(turns * 12);
    for (let i = 0; i <= steps; i++) { const w = pick + sense * TAU * i / 12; out.push(add(add(c, mul(axis, advance * gauge * 2.15 * i / 12)), add(mul(top, Math.cos(w) * R0), mul(side, Math.sin(w) * R0)))); }
    return out;
  }

  // ---- Violin family ---------------------------------------------------------
  // Measures of a full-size violin in millimetres; lengths grow by `size`, widths by `wide`.
  const PEGS = [[16, 0, 1], [46, 1, 1], [59, 2, -1], [30.5, 3, -1]]; // [distance from the nut, string, side]: G E D A going up
  function violin({ nut, stringZ, gauges, size = 1, wide = size, geared = false, wood = [.23, .095, .038], pegColor = [.026, .023, .024], silk = [.24, .07, .10], steel = [.62, .61, .58] }) {
    const S = size / 1000, Y = wide / 1000, W = builder(), E = builder(), T = builder(), M = builder(), B = builder();
    const front = curve([[0, -4.5], [14, -7], [35, -12], [55, -16], [90, -19]]), back = curve([[0, -21], [4, -26], [10, -30], [22, -34], [42, -38.8], [62, -42], [84, -43.4]]);
    const outer = curve([[0, 11.6], [8, 12.3], [40, 10.8], [74, 7.6], [90, 6]]), inner = curve([[0, 8.1], [40, 6.9], [70, 4.6]]);
    const floor = x => back(x) + 6.5;
    const wallTop = (x, s) => [[s * inner(x), front(x)], [s * (inner(x) + .8), front(x) + .7], [s * (outer(x) - 1), front(x) + .7], [s * outer(x), front(x) - .6]];
    // Two flutes and a spine down the back.
    const rear = x => Array.from({ length: 17 }, (_, i) => { const v = 1 - i / 8, k = clamp((x - 6) / 14, 0, 1); return [v * (outer(x) - .7), back(x) + k * 1.7 * Math.sin(Math.PI * Math.abs(v)) ** .8 + (1 - k) * 5 * v * v]; });
    const scaled = s => s.map(([y, z]) => [y * Y, z * S]);
    const solid = x => scaled([...wallTop(x, 1).slice().reverse().slice(0, 3).reverse(), [outer(x), back(x) + 3], ...rear(x), [-outer(x), back(x) + 3], ...wallTop(x, -1).slice(1).reverse()]);
    const hollow = x => scaled([[inner(x), floor(x)], ...wallTop(x, 1), [outer(x), back(x) + 3], ...rear(x), [-outer(x), back(x) + 3], ...wallTop(x, -1).reverse(), [-inner(x), floor(x)]]);
    const range = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);
    const solids = (a, b, n) => { const xs = range(a, b, n); W.loft(xs.map(x => x * S), xs.map(solid)); };
    solids(0, 5, 3); solids(69, 84, 4);
    { const xs = range(5, 69, 16); W.loft(xs.map(x => x * S), xs.map(hollow), { caps: false }); }

    // The volute: every turn steps out from the one around it, to the eye.
    const cx = 88, cz = -24, turns = 2.62, start = -.10, radius = q => 19.6 * Math.exp(-.545 * q), half = curve([[-.1, 7.9], [.25, 6.7], [.5, 6.3], [1, 9.2], [1.5, 12.4], [2, 15.4], [2.62, 18.4]]), eye = 3.9, eyeHalf = 21;
    const at = (q, r, y) => [(cx + Math.sin(q * TAU) * r) * S, y * Y, (cz - Math.cos(q * TAU) * r) * S], centre = y => [cx * S, y, cz * S], radial = p => sub(p, centre(p[1]));
    const steps = 96, qs = range(start, turns, steps), first = qs.filter(q => q <= start + 1 + 1e-6);
    const flute = (q, v) => 1.3 * clamp(1 - (q - .25) * 1.2, .25, 1) * Math.sin(Math.PI * Math.abs(v)) ** .8;
    W.sheet(first.map(q => range(-1, 1, 14).map(v => at(q, radius(q) - flute(q, v), v * (half(q) - .8)))), radial);
    for (const s of [-1, 1]) {
      const bevel = q => [at(q, radius(q), s * (half(q) - .8)), at(q, radius(q) - .9, s * half(q))];
      W.sheet(qs.map(bevel), (p, i) => add(mul(unit(radial(p)), 1), [0, s, 0]));
      const later = qs.filter(q => q >= start + 1 - 1e-6);
      W.sheet(later.map(q => [at(q, radius(q), s * (half(q - 1) - .4)), at(q, radius(q), s * (half(q) - .8))]), radial);
      W.sheet(qs.map(q => { const r1 = q + 1 <= turns ? radius(q + 1) - .6 : eye - .4; return range(0, 1, 4).map(u => at(q, radius(q) - .9 + (r1 - radius(q) + .9) * u, s * (half(q) - .7 * Math.sin(Math.PI * u)))); }), () => [0, s, 0]);
      W.lathe(centre(s * 14 * Y), [0, s, 0], [[0, eye * S], [(eyeHalf - 14.8) * Y, eye * S], [(eyeHalf - 14.2) * Y, (eye - .8) * S], [(eyeHalf - 14) * Y, 0]], 20);
    }

    // Nut: strings leave its front edge in shallow grooves.
    const nutHalf = 11.7 * Y, top = stringZ - Math.max(...gauges) * .3;
    E.loft([-5 * S, -1 * S, 0], [.8, 1, .6].map(k => [[nutHalf, -4.6 * S], [nutHalf, (top) * .5 * k], [nutHalf * .8, top * k], [-nutHalf * .8, top * k], [-nutHalf, top * .5 * k], [-nutHalf, -4.6 * S]]));

    // Pegs, or the plates, worms and wheels of a double bass.
    const windings = [];
    PEGS.forEach(([x, s, side], k) => {
      const z = front(x) + (floor(x) - front(x)) * .47, r = 3.2 * S * (geared ? .92 : 1), o = outer(x) * Y, i = inner(x) * Y, c = [x * S, 0, z * S];
      const along = v => [c[0], side * v, c[2]], dir = [0, side, 0];
      if (!geared) {
        E.lathe(along(-o - .7 * S), dir, [[0, 0], [0, r * .9], [2 * o + 11 * S, r * 1.2], [2 * o + 11 * S, r * 1.42], [2 * o + 12.4 * S, r * 1.5], [2 * o + 13.4 * S, r * 1.2], [2 * o + 14 * S, r * 1.38], [2 * o + 15.4 * S, r * 1.38], [2 * o + 16.4 * S, r * .98], [2 * o + 20 * S, r * .92]], 18);
        // Thumb piece: a flat, slightly hollowed oval, each left at its own angle by the last tuning.
        const w = [.5, -.35, .9, .15][k], X = [Math.cos(w), 0, Math.sin(w)], Z = [-Math.sin(w), 0, Math.cos(w)], mid = along(o + 28.5 * S);
        E.sheet(Array.from({ length: 13 }, (_, a) => Array.from({ length: 24 }, (_, b) => {
          const u = Math.PI * (a / 12 - .5), v = TAU * b / 24, cu = Math.cos(u), h = Math.sin(v), wide = 11.4 * (1 + .16 * h) * cu ** .55 * Math.cos(v), tall = 10.4 * cu ** .55 * h, hollowing = 1 - .30 * cu ** 6;
          return add(mid, add(mul(X, wide * S), add(mul(dir, tall * S), mul(Z, 4.0 * Math.sin(u) * hollowing * S))));
        })), p => sub(p, mid), { closed: true });
        E.lathe(add(mid, mul(dir, 10 * S)), dir, [[0, 1.8 * S], [1.6 * S, 1.8 * S], [2.6 * S, 1.1 * S], [2.8 * S, 0]], 10);
      } else {
        M.rod(along(-o + .5 * S), along(o + 2.4 * S), r, r, 18);
        const wheel = along(o + 1.4 * S), tooth = 28;
        B.lathe(wheel, dir, [[0, 0], [0, 6.6 * S], [1.5 * S, 6.6 * S], [1.5 * S, 2.4 * S], [2.3 * S, 2.2 * S], [2.3 * S, 0]], tooth);
        for (let j = 0; j < tooth; j++) { const w = TAU * j / tooth; B.ball(add(wheel, [Math.cos(w) * 6.6 * S, side * .75 * S, Math.sin(w) * 6.6 * S]), [.55 * S, .7 * S, .55 * S], undefined, undefined, undefined, 2, 4, 6); }
        // Worm beside the wheel, on a post that runs out behind the pegbox to the key.
        const post = add(wheel, [7.6 * S, side * .8 * S, 0]), end = [post[0], post[1], (back(x) - 11) * S];
        M.rod(add(post, [0, 0, 6.5 * S]), end, 1.05 * S, 1.05 * S, 12);
        M.wire(Array.from({ length: 60 }, (_, j) => { const w = j / 10 * TAU; return add(post, [Math.cos(w) * 1.25 * S, Math.sin(w) * 1.25 * S, (4.2 - j * .14) * S]); }), .38 * S, 5);
        for (const v of [5.4, -5.4]) B.block(add(post, [0, -side * .4 * S, v * S]), [3.4 * S, 2.6 * S, 1.4 * S]);
        const flat = .3 + k * .7, kx = [Math.cos(flat), Math.sin(flat), 0], ky = [-Math.sin(flat), Math.cos(flat), 0];
        for (const v of [-1, 1]) M.ball(add(end, add(mul(kx, v * 3.4 * S), [0, 0, -2 * S])), [3.9 * S, .75 * S, 3.0 * S], kx, ky);
      }
      const g = gauges[s], count = geared ? 4 : 5, wall = side * (i - 1.2 * S - g), advance = -side;
      const yc = wall + advance * 0, path = [[0, nut[s], stringZ], [0.4 * S, nut[s], stringZ - .05 * S]];
      windings.push({ s, c: [c[0], yc, c[2]], r, path: wound(path, [c[0], yc, c[2]], [0, 1, 0], [0, 0, 1], r, g, count, advance) });
      // Silk from a little past the nut to the peg; bare metal before it.
      const line = windings[k].path, bare = mix(line[1], line[2], .16);
      M.wire([line[0], line[1], bare], g, 7); T.wire([bare, ...line.slice(2)], g * 1.12, 6);
    });
    // Brass plates under the wheels.
    if (geared) for (const side of [-1, 1]) for (const [x] of PEGS.filter(p => p[2] === side)) {
      const xs = [x - 9, x + 12], y = v => outer(v) * Y;
      B.loft(xs.map(v => v * S), xs.map(v => { const z = front(x) + (floor(x) - front(x)) * .47; return [[side * (y(v) - .4 * S), (z - 8) * S], [side * (y(v) + .7 * S), (z - 8) * S], [side * (y(v) + .7 * S), (z + 8) * S], [side * (y(v) - .4 * S), (z + 8) * S]]; }));
    }
    return bake([[W, wood, .22], [E, pegColor, .30], [T, silk, .08], [M, steel, .85], [B, [.62, .45, .18], .75]], { windings, length: (cx + 19.6) * S });
  }

  // ---- Classical guitar: slotted head, three rollers a side ------------------------
  function classical({ nut, stringZ, gauges, half = .026, tilt = 14, neckBack = -.021 }) {
    const a = tilt * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), z0 = -.004;
    const place = ([x, y, z]) => [x * ca + (z - z0) * sa, y, z0 - x * sa + (z - z0) * ca], turn = ([x, y, z]) => [x * ca + z * sa, y, -x * sa + z * ca];
    const W = builder(place, turn), F = builder(place, turn), B = builder(place, turn), I = builder(place, turn), N = builder(), G = builder(), P = builder();
    const width = curve([[0, half], [10, .0268], [24, .0305], [40, .0325], [150, .0365], [170, .0362], [182, .031], [189, .020], [192, .009]].map(([x, y]) => [x / 1000, y]));
    const face = z0, thick = .020, rear = x => face - thick + clamp(1 - x / .02, 0, 1) * Math.max(0, thick + neckBack - face);
    const rect = (y0, y1, x, z1 = face, z2 = rear(x)) => [[y0, z2], [y1, z2], [y1, z1], [y0, z1]];
    const range = (p, q, n) => Array.from({ length: n + 1 }, (_, i) => p + (q - p) * i / n);
    const slot = [.036, .150], in0 = .0085, in1 = x => width(x) - .0105, full = (p, q, n) => { const xs = range(p, q, n); W.loft(xs, xs.map(x => rect(-width(x), width(x), x))); F.loft(xs, xs.map(x => rect(-width(x) + .0003, width(x) - .0003, x, face + .0014, face))); };
    full(0, slot[0], 8); full(slot[1], .192, 14);
    const xs = range(slot[0], slot[1], 10);
    for (const [y0, y1] of [[() => -in0, () => in0], [in1, width], [x => -width(x), x => -in1(x)]]) {
      W.loft(xs, xs.map(x => rect(y0(x), y1(x), x)), { caps: false }); F.loft(xs, xs.map(x => rect(y0(x), y1(x), x, face + .0014, face)), { caps: false });
    }
    // Rounded slot ends.
    for (const s of [-1, 1]) for (const [x, d] of [[slot[0], 1], [slot[1], -1]]) for (const e of [in0, in1(x)]) W.lathe([x + d * .0002, s * e, rear(x)], [0, 0, 1], [[0, .0028], [thick + .0010, .0028]], 12);
    const rollers = [.056, .092, .128], z = face - .0095, r = .0050, windings = [], back = p => [(p[0] * ca) - (p[2] - z0) * sa, p[1], z0 + p[0] * sa + (p[2] - z0) * ca];
    for (const side of [1, -1]) {
      const y = width(.092) + .0008;
      B.loft([.040, .146], [0, 1].map(k => { const w = width(k ? .146 : .040); return [[side * (w - .0005), z - .0065], [side * (w + .0014), z - .0065], [side * (w + .0014), z + .0065], [side * (w - .0005), z + .0065]]; }));
      rollers.forEach((x, k) => {
        const s = side > 0 ? k : 5 - k, w = width(x) + .0014, c = [x, 0, z], dir = [0, side, 0];
        I.rod([x, side * (in0 - .001), z], [x, side * (in1(x) + .001), z], r, r, 18);
        B.rod([x, side * (w - .004), z], [x, side * (w + .0040), z], .0022, .0022, 12);
        B.lathe([x, side * (w + .0006), z], dir, [[0, 0], [0, .0068], [.0022, .0068], [.0022, .0030], [.0034, .0026], [.0034, 0]], 22);
        // Worm and button: the shaft runs along the side of the head and out behind it.
        const wx = x + .0088, wy = side * (w + .0020), end = face - thick - .008;
        B.rod([wx, wy, z + .0085], [wx, wy, end], .0013, .0013, 10); B.rod([wx, wy, z - .0040], [wx, wy, z + .0040], .0025, .0025, 12);
        for (const v of [.0062, -.0062]) B.block([wx, wy, z + v], [.0055, .0046, .0024]);
        I.ball([wx, wy, end - .0075], [.0078, .0042, .0085], undefined, undefined, undefined, 2.4);
        const g = gauges[s], from = back([0, nut[s], stringZ]), start = side * Math.max(in0 + .002, Math.min(in1(x) - .004, Math.abs(nut[s]) * .55 + .007)), advance = side * (Math.abs(start) > (in0 + in1(x)) / 2 ? -1 : 1);
        const path = wound([from], [x, start, z], [0, 1, 0], [0, 0, 1], r, g, 3.5, advance);
        windings.push({ s, c: place([x, start, z]), r, path: path.map(place) });
        (s < 3 ? G : P).wire(path.map(place), g, 7);
      });
    }
    N.loft([-.0003, .0050], [0, 1].map(k => { const h = stringZ + .0004 - k * .0012; return [[half, -.005], [half, h - .0015], [half - .002, h], [-half + .002, h], [-half, h - .0015], [-half, -.005]]; }));
    return bake([[W, [.17, .085, .042], .18], [F, [.130, .052, .034], .3], [B, [.70, .53, .24], .8], [I, [.90, .87, .78], .2], [N, [.88, .85, .78], .1], [G, [.62, .50, .30], .7], [P, [.86, .87, .88], .25]], { windings, length: .19 });
  }

  // ---- Electric guitar and bass: tuners in line, each post straight ahead of its groove ----
  function electric({ nut, stringZ, gauges, bass = false, face, back, half, color, lacquer = .2, start = 0 }) {
    const n = nut.length, k = bass ? 1.42 : 1, first = bass ? .046 : .034, pitch = bass ? .043 : .0252, posts = nut.map((y, s) => [first + pitch * s, y]);
    const W = builder(), M = builder(), G = builder(), I = builder();
    const [p0, p1] = [posts[0], posts[n - 1]], edge = .0115 * k, d = unit([p1[0] - p0[0], p1[1] - p0[1], 0]), out = [-d[1], d[0], 0], side = t => add([p0[0], p0[1], 0], add(mul(d, t), mul(out, edge)));
    const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), e0 = side(-.012 * k), e1 = side(len + .012 * k), low = p1[1];
    const outline = [[0, half], [.007, half + .0012], [e0[0] - .006, e0[1] + .0002], [e0[0] + .004, e0[1]], ...[.25, .5, .75].map(t => side(len * t).slice(0, 2)), [e1[0], e1[1]], [e1[0] + .012 * k, low + .003], [e1[0] + .014 * k, low - .012 * k], [e1[0] + .002, low - .023 * k], [p1[0] - .012 * k, low - .026 * k], [p1[0] - .032 * k, low - .019 * k], [p1[0] - .052 * k, low - .0095 * k], [.034, -half - .0035], [.012, -half - .0010], [0, -half]];
    // Upper and lower contour as functions of x make a clean loft.
    const pts = []; for (let i = 0; i < outline.length - 1; i++) { const [a, b, c, e] = [-1, 0, 1, 2].map(j => outline[clamp(i + j, 0, outline.length - 1)]); for (let j = 0; j < 8; j++) { const u = j / 8; pts.push([0, 1].map(x => .5 * (2 * b[x] + (c[x] - a[x]) * u + (2 * a[x] - 5 * b[x] + 4 * c[x] - e[x]) * u * u + (3 * b[x] - a[x] - 3 * c[x] + e[x]) * u ** 3))); } }
    pts.push(outline[outline.length - 1]);
    const tip = pts.reduce((m, p, i) => (p[0] > pts[m][0] ? i : m), 0), upper = pts.slice(0, tip + 1), lower = pts.slice(tip).reverse(), end = pts[tip][0];
    const read = list => x => { for (let i = 0; i + 1 < list.length; i++) if (x <= list[i + 1][0] && list[i + 1][0] > list[i][0]) { const [a, b] = [list[i], list[i + 1]]; return a[1] + (b[1] - a[1]) * clamp((x - a[0]) / (b[0] - a[0]), 0, 1); } return list[list.length - 1][1]; };
    const hi = read(upper), lo = read(lower), xs = Array.from({ length: 61 }, (_, i) => end * Math.sin(i / 60 * Math.PI / 2));
    const rise = x => { const u = clamp(1 - x / .016, 0, 1); return u * u * (3 - 2 * u); };  // the face drops from the fingerboard in a short curve
    W.loft(xs.map(x => x + start), xs.map(x => { const z1 = face + (-.0012 - face) * rise(x), a = lo(x), b = Math.max(a + 1e-4, hi(x)), c = Math.min(.0012, (b - a) * .3); return [[a, back + c], [a + c, back], [b - c, back], [b, back + c], [b, z1 - c], [b - c, z1], [a + c, z1], [a, z1 - c]]; }));
    const windings = [], r = bass ? .0052 : .0031, tall = bass ? .0125 : .0098, coil = face + (bass ? .0072 : .0060), tree = bass ? [2, 3] : [4, 5], treeX = bass ? .070 : .066;
    posts.forEach(([x, y], s) => {
      const at = (dx, dy, z) => [start + x + dx, y + dy, z], g = gauges[s];
      M.lathe(at(0, 0, face), [0, 0, 1], [[0, r * 1.9], [.0012, r * 1.9], [.0020, r * 1.5], [.0022, r * 1.02], [coil - face, r * .9], [tall - .0022, r], [tall - .0004, r * 1.04], [tall, r * .8], [tall, r * .32], [tall - .0015, r * .3], [tall - .0015, 0]], 18);
      // Closed gear box behind, shaft and button past the edge.
      const reach = edge / Math.max(.3, out[1]) + .010 * k, zb = back - .0050 * k;
      M.ball(at(0, .001, zb + .0008), [.0072 * k, .0082 * k, .0056 * k], undefined, undefined, undefined, 3.2);
      M.block(at(0, -.0005, back - .0006), [.0165 * k, .021 * k, .0014]);
      M.rod(at(0, 0, zb), at(0, reach, zb), .0021 * k, .0017 * k, 12);
      M.lathe(at(0, reach - .003, zb), [0, 1, 0], [[0, .0017 * k], [.0004, .0032 * k], [.0016, .0032 * k], [.0024, .0017 * k]], 12);
      M.ball(at(0, reach + .0072 * k, zb), bass ? [.0150, .0100, .0026] : [.0092, .0078, .0033], undefined, undefined, undefined, 2.5);
      const from = [start, y, stringZ], path = [from];
      if (tree.includes(s)) path.push([start + treeX, y, face + .0034]);
      const w = wound(path, at(0, 0, coil), [0, 0, 1], [0, 1, 0], r, g, 3, -1);
      windings.push({ s, c: at(0, 0, coil), r, path: w }); G.wire(w, g, 6);
    });
    { // String tree: a small bar on a screw holding the thin strings down towards the face.
      const [a, b] = tree.map(s => nut[s]), y = (a + b) / 2, w = Math.abs(a - b) / 2 + .0030;
      M.rod([start + treeX, y, face], [start + treeX, y, face + .0060], .0021, .0021, 12);
      M.ball([start + treeX, y, face + .0048], [.0030, w, .0013], undefined, undefined, undefined, 3);
    }
    I.loft([start - .0028, start + .0005], [0, 1].map(() => [[half - .0003, -.0040], [half - .0003, stringZ], [-half + .0003, stringZ], [-half + .0003, -.0040]]));
    return bake([[W, color, lacquer], [M, [.74, .75, .78], .95], [G, [.68, .67, .63], .9], [I, [.92, .90, .82], .2]], { windings, length: end, posts });
  }
  const loft = (xs, sections) => { const b = builder(); b.loft(xs, sections); return new Float32Array(b.data); };
  // A bridge whose top edge follows `crown`, [v, w] from +v to -v. It is made of boxes, which every
  // instrument on the stage draws together, so it costs no draw call. depth: its two faces along U.
  function bridge(R, F, crown, depth, foot, color) {
    const at = (u, v, w) => F.O.map((o, i) => o + F.U[i] * u + F.V[i] * v + F.W[i] * w), mid = (depth[0] + depth[1]) / 2, thick = depth[1] - depth[0];
    const low = Math.min(...crown.map(p => p[1])), high = Math.max(...crown.map(p => p[1])), body = low - .0010, deep = high - low + .0030;
    R.oriented('box', at(mid, 0, body / 2), [thick, body, foot], color, 0, F.U, F.W, F.V);
    for (let i = 0; i + 1 < crown.length; i++) {
      const [a, b] = [crown[i], crown[i + 1]], v = b[0] - a[0], w = b[1] - a[1], l = Math.hypot(v, w), along = F.V.map((x, k) => (x * v + F.W[k] * w) / l), out = F.W.map((x, k) => (-x * v + F.V[k] * w) / l);
      R.oriented('box', at(mid, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2).map((x, k) => x - out[k] * deep / 2), [thick, deep, l], color, 0, F.U, out, along);
    }
  }
  return { bridge, draw, loft, violin, classical, electric };
})();
