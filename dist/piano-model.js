'use strict';
/* The concert grand's case, lid, plate and strings (window.PianoModel).
 * Units and axes are those of motion.js: +X is the treble side, the tail points
 * to +Z, the white keys' top is near y = 1. */
window.PianoModel = (() => {
  const Z0 = -0.32, BEND = 0.72, TAIL = 2.12, Z1 = 2.72, L = -1.14, W = 1.14, CX = -0.51, RX = 0.63;
  const round = z => Math.sqrt(Math.max(0, 1 - ((z - TAIL) / (Z1 - TAIL)) ** 2));
  // Bass side: straight. Treble side: the bentside's S-curve into the round tail.
  const left = z => (z <= TAIL ? L : CX - RX * round(z));
  const right = z => { if (z <= BEND) return W; if (z >= TAIL) return CX + RX * round(z); const t = (z - BEND) / (TAIL - BEND); return W + (CX + RX - W) * (t * t * (3 - 2 * t) * 0.72 + t * 0.28); };
  const STATIONS = [...Array.from({ length: 5 }, (_, i) => Z0 + (BEND - Z0) * i / 5), ...Array.from({ length: 22 }, (_, i) => BEND + (TAIL - BEND) * i / 22), ...Array.from({ length: 19 }, (_, i) => TAIL + (Z1 - TAIL) * Math.sin(Math.PI / 2 * i / 18))];
  const outline = inset => { const a = [], b = []; for (const z of STATIONS) { const mid = (left(z) + right(z)) / 2, k = Math.max(0.02, right(z) - left(z) - 2 * inset) / Math.max(0.02, right(z) - left(z)); const zz = Z0 + inset + (z - Z0) * (Z1 - Z0 - 2 * inset) / (Z1 - Z0); a.push([mid + (left(z) - mid) * k, zz]); b.push([mid + (right(z) - mid) * k, zz]); } return [a, b]; };
  function emit(out, p, n) { out.push(...p, ...n); }
  function quad(out, a, b, c, d, n) { for (const p of [a, b, c, a, c, d]) emit(out, p, n); }
  function cap(out, inset, y, up) { const [a, b] = outline(inset), n = [0, up, 0]; for (let i = 0; i < a.length - 1; i++) quad(out, [a[i][0], y, a[i][1]], [b[i][0], y, b[i][1]], [b[i + 1][0], y, b[i + 1][1]], [a[i + 1][0], y, a[i + 1][1]], n); }
  function wall(out, inset, y0, y1, side) {
    const [a, b] = outline(inset), loop = [...b, ...a.slice().reverse()], n = loop.length;
    const normal = i => { const p = loop[(i + n - 1) % n], q = loop[(i + 1) % n], dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz) || 1; return [dz / l * side, 0, -dx / l * side]; };
    const sharp = i => i === 0 || i === n - 1; // the square front corners stay crisp
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, p = loop[i], q = loop[j]; const dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz); if (l < 1e-6) continue; const f = [dz / l * side, 0, -dx / l * side], na = sharp(i) ? f : normal(i), nb = sharp(j) ? f : normal(j);
      for (const [v, y, m] of [[p, y0, na], [q, y0, nb], [q, y1, nb], [p, y0, na], [q, y1, nb], [p, y1, na]]) emit(out, [v[0], y, v[1]], m); }
  }
  function ring(out, i0, i1, y) { const A = outline(i0), B = outline(i1); for (let s = 0; s < 2; s++) for (let i = 0; i < A[s].length - 1; i++) quad(out, [A[s][i][0], y, A[s][i][1]], [B[s][i][0], y, B[s][i][1]], [B[s][i + 1][0], y, B[s][i + 1][1]], [A[s][i + 1][0], y, A[s][i + 1][1]], [0, 1, 0]); quad(out, [A[0][0][0], y, A[0][0][1]], [A[1][0][0], y, A[1][0][1]], [B[1][0][0], y, B[1][0][1]], [B[0][0][0], y, B[0][0][1]], [0, 1, 0]); }
  const build = fn => { const out = []; fn(out); return new Float32Array(out); };
  const caseMesh = build(o => { wall(o, 0, 0.785, 1.105, 1); wall(o, 0.05, 0.95, 1.105, -1); ring(o, 0, 0.05, 1.105); cap(o, 0, 0.785, -1); });
  const plateMesh = build(o => cap(o, 0.05, 0.985, 1));
  const lidMesh = build(o => { wall(o, -0.012, 0, 0.034, 1); cap(o, -0.012, 0.034, 1); cap(o, -0.012, 0, -1); });
  const deg = Math.PI / 180, open = 37 * deg, HINGE = [L, 1.112, 0];
  // Local lid coordinates have the hinge at x = 0.
  const LID = { U: [Math.cos(open), Math.sin(open), 0], V: [-Math.sin(open), Math.cos(open), 0], W: [0, 0, 1], O: [HINGE[0] - L * Math.cos(open), HINGE[1] - L * Math.sin(open), 0] };
  const onLid = (x, y, z) => [LID.O[0] + LID.U[0] * x + LID.V[0] * y, LID.O[1] + LID.U[1] * x + LID.V[1] * y, z];
  const ebony = [0.022, 0.024, 0.030], brass = [0.66, 0.48, 0.20], bronze = [0.56, 0.40, 0.17];
  function drawBody(R) {
    R.mesh(caseMesh, ebony, undefined, 0.95); R.mesh(plateMesh, [0.33, 0.205, 0.095], undefined, 0.25); R.mesh(lidMesh, ebony, LID, 0.95);
    // Iron plate, strings by register, dampers.
    R.box([-0.02, 0.998, 0.02], [2.12, 0.02, 0.36], bronze, 0.55);
    for (const x of [-0.72, -0.22, 0.28, 0.66]) { const z = Math.min(2.3, 0.95 * (1 - x) + 0.65); R.segment([x, 1.012, 0.1], [x * 0.72 - 0.17, 1.012, z], 0.020, bronze, 'bodyLimb', 0.55); }
    for (let i = 0; i < 66; i++) { const u = i / 65, x = -0.98 + 1.96 * u, z = 2.30 - 1.80 * Math.pow(u, 0.62), bend = Math.min(right(Math.min(z, 2.6)) - 0.12, x * 0.80 - 0.10); R.bone([x, 1.022, -0.06], [bend, 1.022, z], 0.0021, u < 0.24 ? [0.62, 0.38, 0.20] : [0.70, 0.70, 0.72], 0.7); }
    for (let i = 0; i < 58; i++) R.box([-0.94 + i * 0.0325, 1.044, 0.02], [0.017, 0.044, 0.075], [0.05, 0.05, 0.055], 0.2);
    // Lid prop and hinges.
    R.segment([0.98, 1.10, 0.62], onLid(0.72, -0.004, 0.62), 0.016, ebony, 'bodyLimb', 0.7);
    for (const z of [0.1, 1.0, 1.9]) R.box([L, 1.112, z], [0.030, 0.022, 0.16], brass, 0.8);
    for (const p of [[-0.92, 0.02], [0.92, 0.02], [-0.42, 2.28]]) { // tapered legs, ferrules, casters
      R.piece('box', [p[0], 0.74, p[1]], [0.20, 0.10, 0.20], ebony, 0, 0, 0, 0.8); R.segment([p[0], 0.72, p[1]], [p[0], 0.13, p[1]], 0.062, ebony, 'forearm', 0.8);
      R.piece('column', [p[0], 0.115, p[1]], [0.040, 0.026, 0.040], brass, 0, 0, 0, 0.85); R.ball([p[0], 0.05, p[1]], [0.026, 0.05, 0.05], brass, 0.85);
    }
    R.box([0, 0.965, -0.49], [2.28, 0.075, 0.34], ebony, 0.9); R.box([0, 1.085, -0.300], [2.04, 0.105, 0.09], ebony, 0.9); R.box([0, 1.045, -0.350], [1.986, 0.012, 0.012], [0.42, 0.027, 0.024]);
    for (const s of [-1, 1]) { R.piece('cushion', [s * 1.09, 1.045, -0.49], [0.052, 0.080, 0.175], ebony, 0, 0, 0, 0.9); }
    R.piece('box', [0, 1.34, -0.13], [0.78, 0.40, 0.022], ebony, -0.22, 0, 0, 0.9); R.box([0, 1.145, -0.19], [0.80, 0.022, 0.09], ebony, 0.9); R.box([0, 1.161, -0.225], [0.80, 0.012, 0.012], brass, 0.8);
    for (const s of [-1, 1]) R.piece('box', [s * 0.13, 1.345, -0.150], [0.245, 0.33, 0.004], [0.90, 0.88, 0.81], -0.22, s * 0.05, 0); // open score
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) R.piece('box', [s * 0.13, 1.455 - i * 0.045, -0.128 - i * 0.0101 - 0.0015], [0.20, 0.004, 0.003], [0.35, 0.34, 0.33], -0.22, s * 0.05, 0);
    for (const s of [-1, 1]) R.segment([s * 0.075, 0.80, -0.07], [s * 0.055, 0.12, -0.20], 0.016, ebony, 'bodyLimb', 0.7);
    R.box([0, 0.095, -0.215], [0.36, 0.055, 0.12], ebony, 0.8);
  }
  return { drawBody };
})();
