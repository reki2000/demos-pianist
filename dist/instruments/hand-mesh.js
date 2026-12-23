'use strict';
/* The one hand every performer has (window.HandMesh).
 *
 * A rest hand is modelled once as a smooth union of bones, muscle pads and webs
 * in a canonical frame (wrist at the origin, X towards the index finger, Y along
 * the fingers, Z out of the back of the hand; metres), turned into a mesh with
 * surface nets and bound to 20 bones. update() only skins that mesh to the
 * joints of a motion module, so all players share one anatomy and differ only
 * in bone lengths and in the palette.
 *
 *   state = create()            storage of one hand
 *   update(state, hand, deform) -> interleaved [position, normal] triangles
 *   draw(R, key, state, hand, color, deform)  the same surface, drawn with shared vertices
 * hand: { wrist, armDir?, fingers: [index, middle, ring, little].points[4],
 *         thumb: points[4] or { points }, pads?: [thumb, index...] where the skin
 *         ends if the last joint is the centre of the pad: its radius or a point }
 * deform(positions) may push skin out of an instrument. Left and right hands are
 * told apart by the direction in which the fingers curl. */
window.HandMesh = (() => {
  const { add, sub, mul, dot, cross, unit, clamp } = window.Kin, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  // ---- Rest skeleton: [knuckle, splay, bone lengths] with a relaxed curl -----
  const FINGERS = [
    [[0.0265, 0.0725, 0.001], 0.12, [0.0368, 0.0224, 0.0160], 0.0082],
    [[0.0085, 0.0760, 0.003], 0.03, [0.0416, 0.0256, 0.0176], 0.0084],
    [[-0.0090, 0.0730, 0.002], -0.06, [0.0384, 0.0240, 0.0168], 0.0080],
    [[-0.0255, 0.0670, -0.002], -0.17, [0.0304, 0.0192, 0.0136], 0.0070],
  ];
  const FLEX = [0.20, 0.55, 0.85]; // radians below the plane of the palm at rest
  const THUMB = [[0.0180, 0.0170, -0.0080], [0.0440, 0.0400, -0.0190], [0.0640, 0.0560, -0.0260], [0.0770, 0.0680, -0.0290]];
  const CARPAL = [[0.0120, 0.004, 0], [0.0045, 0.003, 0.001], [-0.0040, 0.003, 0.001], [-0.0115, 0.004, 0]];
  const chain = ([root, splay, lengths]) => {
    const p = [root]; for (let j = 0; j < 3; j++) p.push(add(p[j], mul([Math.sin(splay) * Math.cos(FLEX[j]), Math.cos(splay) * Math.cos(FLEX[j]), -Math.sin(FLEX[j])], lengths[j]))); return p;
  };
  const CHAINS = FINGERS.map(chain);
  // Bones: 0 forearm, 1-4 palm rays, 5-16 finger phalanges, 17-19 thumb.
  const BONES = [[[0, -0.012, 0], [0, -0.05, 0]], ...CHAINS.map((c, i) => [CARPAL[i], c[0]]), ...CHAINS.flatMap(c => [0, 1, 2].map(j => [c[j], c[j + 1]])), ...[0, 1, 2].map(j => [THUMB[j], THUMB[j + 1]])];

  // ---- Rest surface ---------------------------------------------------------
  function field() {
    const caps = [], cap = (a, b, ra, rb = ra, k = 0.004) => { const d = sub(b, a); caps.push({ ax: a[0], ay: a[1], az: a[2], dx: d[0], dy: d[1], dz: d[2], l: dot(d, d), ra, rb: rb - ra, k }); };
    // The tip's centre line runs above the bone, so the pad meets what the bone's end touches.
    CHAINS.forEach((c, i) => {
      const r = FINGERS[i][3], end = unit(sub(c[3], c[2])), up = unit(sub([0, 0, 1], mul(end, end[2]))), tip = add(sub(c[3], mul(end, r * 0.74)), mul(up, r * 0.42));
      cap(CARPAL[i], mix(CARPAL[i], c[0], 0.55), 0.0125, 0.0118, 0.012); cap(mix(CARPAL[i], c[0], 0.5), c[0], 0.0118, r * 1.20, 0.010); // ray and knuckle
      cap(c[0], c[1], r * 1.12, r * 0.98, 0.005); cap(c[1], c[2], r * 0.98, r * 0.88, 0.003); cap(c[2], tip, r * 0.88, r * 0.74, 0.002);
      cap(add(mix(c[0], c[1], 0.12), [0, 0, -r * 0.45]), add(mix(c[0], c[1], 0.55), [0, 0, -r * 0.30]), r * 0.85, r * 0.75, 0.005); // pad under the proximal phalanx
    });
    for (let i = 0; i < 3; i++) for (const [t, z] of [[-0.05, 0], [0.16, -0.0015], [0.32, -0.003]]) { // webs between neighbours
      const p = add(mix(CHAINS[i][0], CHAINS[i][1], t), [0, 0, z]), q = add(mix(CHAINS[i + 1][0], CHAINS[i + 1][1], t), [0, 0, z]); cap(p, q, t > 0.2 ? 0.0045 : 0.0068, undefined, 0.006);
    }
    cap(THUMB[0], THUMB[1], 0.0130, 0.0104, 0.010); cap(THUMB[1], THUMB[2], 0.0102, 0.0092, 0.004);
    { const end = unit(sub(THUMB[3], THUMB[2])), up = unit(cross(cross(end, [0.55, -0.1, 0.8]), end)); cap(THUMB[2], add(sub(THUMB[3], mul(end, 0.0072)), mul(up, 0.0030)), 0.0092, 0.0074, 0.003); }
    cap([0.0130, 0.010, -0.0090], [0.0270, 0.0370, -0.0125], 0.0140, 0.0120, 0.012); // ball of the thumb
    cap([0.0080, 0.030, -0.0060], [0.0170, 0.0560, -0.0060], 0.0110, 0.0100, 0.012);
    for (const [t, u, r] of [[0.55, 0.45, 0.0085], [0.80, 0.62, 0.0070], [0.95, 0.76, 0.0052]]) cap(mix(THUMB[0], THUMB[1], t), mix(CARPAL[0], CHAINS[0][0], u), r, r * 1.15, 0.010); // web of the thumb
    cap([-0.0135, 0.008, -0.0060], [-0.0230, 0.0480, -0.0070], 0.0125, 0.0100, 0.012); // heel of the little finger
    cap([-0.0170, 0.060, -0.0050], [0.0200, 0.0650, -0.0045], 0.0088, 0.0092, 0.010); // pads below the knuckles
    for (const x of [-0.0095, 0.0095]) { cap([x, 0.008, -0.001], [x * 1.06, -0.044, -0.001], 0.0150, 0.0165, 0.010); }
    return p => {
      let d = 1;
      for (const c of caps) {
        const x = p[0] - c.ax, y = p[1] - c.ay, z = p[2] - c.az, u = (x * c.dx + y * c.dy + z * c.dz) / c.l, t = u < 0 ? 0 : u > 1 ? 1 : u;
        const ex = x - c.dx * t, ey = y - c.dy * t, ez = z - c.dz * t, e = Math.sqrt(ex * ex + ey * ey + ez * ez) - (c.ra + c.rb * t), gap = Math.abs(d - e);
        if (e < d) d = e;
        if (gap < c.k) { const h = (c.k - gap) / c.k; d -= h * h * c.k * 0.25; }
      }
      return d;
    };
  }
  function surfaceNet(f, lo, size, h) {
    const n = size.map(v => Math.ceil(v / h) + 1), id = (i, j, k) => i + n[0] * (j + n[1] * k), v = new Float32Array(n[0] * n[1] * n[2]);
    const at = (i, j, k) => [lo[0] + i * h, lo[1] + j * h, lo[2] + k * h];
    const B = 5, reach = h * B * 0.87 + 0.004; // blocks far from the surface need one sample
    for (let k = 0; k < n[2]; k += B) for (let j = 0; j < n[1]; j += B) for (let i = 0; i < n[0]; i += B) {
      const far = f(at(i + (B - 1) / 2, j + (B - 1) / 2, k + (B - 1) / 2)), skip = Math.abs(far) > reach;
      for (let c = k; c < Math.min(n[2], k + B); c++) for (let b = j; b < Math.min(n[1], j + B); b++) for (let a = i; a < Math.min(n[0], i + B); a++) v[id(a, b, c)] = skip ? far : f(at(a, b, c));
    }
    const cell = new Map(), P = [], tri = [], corners = Array.from({ length: 8 }, (_, c) => [c & 1, c >> 1 & 1, c >> 2]);
    const gradient = p => { const e = 5e-4; return unit([0, 1, 2].map(a => { const q = p.slice(), r = p.slice(); q[a] += e; r[a] -= e; return f(q) - f(r); })); };
    for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
      const c = corners.map(([a, b, d]) => v[id(i + a, j + b, k + d)]); if (c.every(x => x > 0) || c.every(x => x <= 0)) continue;
      const m = [0, 0, 0]; let q = 0;
      for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) { const b = a | bit; if (b === a || (c[a] > 0) === (c[b] > 0)) continue; const t = c[a] / (c[a] - c[b]); for (let x = 0; x < 3; x++) m[x] += corners[a][x] + (corners[b][x] - corners[a][x]) * t; q++; }
      let p = add(at(i, j, k), mul(m, h / q)); for (let s = 0; s < 2; s++) p = sub(p, mul(gradient(p), f(p)));
      cell.set(id(i, j, k), P.length); P.push(p);
    }
    const step = [1, n[0], n[0] * n[1]];
    for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) for (let a = 0; a < 3; a++) {
      const o = id(i, j, k), s = v[o] <= 0; if (s === (v[o + step[a]] <= 0)) continue;
      const b = step[(a + 1) % 3], c = step[(a + 2) % 3], q = [o - b - c, o - c, o, o - b].map(x => cell.get(x)); if (!s) q.reverse();
      tri.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
    return { P, tri };
  }
  // Up to four bones per vertex. Weights follow the nearest bones and are then
  // spread over the web of the thumb and the wrist, which must stretch, not tear.
  const INFLUENCES = 4;
  function bind(P, tri) {
    const near = (p, [a, b]) => { const d = sub(b, a), t = clamp(dot(sub(p, a), d) / dot(d, d), 0, 1); return Math.hypot(...sub(p, add(a, mul(d, t)))); };
    const N = P.length, B = BONES.length, WEB = [mix(THUMB[0], THUMB[1], 0.75), mix(CARPAL[0], CHAINS[0][0], 0.72)], links = P.map(() => new Set());
    for (let i = 0; i < tri.length; i += 3) for (let k = 0; k < 3; k++) { links[tri[i + k]].add(tri[i + (k + 1) % 3]); links[tri[i + (k + 1) % 3]].add(tri[i + k]); }
    let W = new Float32Array(N * B);
    P.forEach((p, i) => {
      const d = BONES.map((b, k) => near(p, b) - (k > 0 && k < 5 ? 0.0035 : k === 0 ? 0.004 : 0)), least = Math.min(...d), w = d.map(v => Math.exp(-((v - least) / 0.0034))), sum = w.reduce((a, b) => a + b);
      w.forEach((v, k) => { W[i * B + k] = v / sum; });
    });
    const spread = P.map(p => 0.7 * Math.max(clamp((0.030 - near(p, WEB)) / 0.012, 0, 1), clamp((0.022 - Math.abs(p[1])) / 0.012, 0, 0.6))), ring = links.map(s => [...s]);
    for (let pass = 0; pass < 24; pass++) {
      const next = W.slice();
      for (let i = 0; i < N; i++) if (spread[i] > 0) for (let k = 0; k < B; k++) { let m = 0; for (const j of ring[i]) m += W[j * B + k]; next[i * B + k] += spread[i] * (m / ring[i].length - W[i * B + k]); }
      W = next;
    }
    const index = new Uint8Array(N * INFLUENCES), weight = new Float32Array(N * INFLUENCES);
    for (let i = 0; i < N; i++) {
      const order = Array.from({ length: B }, (_, k) => [W[i * B + k], k]).sort((x, y) => y[0] - x[0]).slice(0, INFLUENCES), sum = order.reduce((a, o) => a + o[0], 0);
      order.forEach(([w, k], j) => { index[i * INFLUENCES + j] = k; weight[i * INFLUENCES + j] = w / sum; });
    }
    return { index, weight };
  }
  // Lateral axes at rest; a digit bends about its own.
  const lateral = (a, b, ref) => { const n = cross(a, b), s = Math.hypot(...n), side = dot(n, ref) < 0 ? -1 : 1, w = clamp(s * 6 - 0.4, 0, 1); return unit(add(mul(n, s > 1e-6 ? side * w / s : 0), mul(ref, 1 - w))); };
  function frame(out, o, a, b, X, s, restLength) {
    const d = sub(b, a), l = Math.hypot(...d) || 1e-6, Y = mul(d, 1 / l), x = unit(sub(X, mul(Y, dot(X, Y)))), z = mul(cross(x, Y), s), k = restLength ? l / restLength : 1;
    for (let i = 0; i < 3; i++) { out[o + i * 4] = x[i]; out[o + i * 4 + 1] = Y[i] * k; out[o + i * 4 + 2] = z[i]; out[o + i * 4 + 3] = a[i]; }
  }
  /* Fills one 3x4 matrix per bone (canonical bone space -> scene). */
  function pose(out, wrist, armDir, roots, chains, thumb, s, rest, pads) {
    // Some solvers end the last bone in the centre of the pad: go on to its skin.
    const tip = (c, L, r, o) => { if (r) frame(out, o, c[2], r.length ? r : add(c[3], mul(cross(L, unit(sub(c[3], c[2]))), -s * r)), L, s, length(o / 12)); };
    const mean = mul(roots.reduce(add), 0.25), Y = unit(sub(mean, wrist)), across = sub(roots[0], roots[3]), X = unit(sub(across, mul(Y, dot(across, Y)))), Z = mul(cross(X, Y), s);
    const length = k => rest && rest[k], at = p => add(add(add(wrist, mul(X, p[0])), mul(Y, p[1])), mul(Z, p[2]));
    frame(out, 0, wrist, add(wrist, mul(armDir || Y, -0.05)), mul(X, 1), -s, length(0));
    for (let f = 0; f < 4; f++) {
      const c = chains[f]; frame(out, 12 * (1 + f), at(CARPAL[f]), c[0], X, s, length(1 + f));
      const L = lateral(sub(c[1], c[0]), sub(c[2], c[1]), X);
      for (let j = 0; j < 3; j++) frame(out, 12 * (5 + f * 3 + j), c[j], c[j + 1], L, s, length(5 + f * 3 + j));
      if (pads) tip(c, L, pads[f + 1], 12 * (7 + f * 3));
    }
    // The string solvers root the thumb elsewhere in the palm. Seat it at the wrist like
    // everybody's and fold it again to the same end: the bone in the ball of the thumb only
    // sways a little about its joint, the two outer joints do the rest.
    const seat = at(THUMB[0]);
    if (Math.hypot(...sub(seat, thumb[0])) > 0.006) {
      const world = d => add(add(mul(X, d[0]), mul(Y, d[1])), mul(Z, d[2])), end = thumb[3], rest0 = unit(world(sub(THUMB[1], THUMB[0]))), aim = unit(sub(end, seat));
      const [la, lb, lc] = [0.0364, 0.0300, 0.0210], hint = world([0.80, 0.10, 0.45]);
      let sway = 0.30, base; // more only when the end is out of reach
      for (let i = 0; i < 8; i++) { base = add(seat, mul(unit(mix(rest0, aim, sway)), la)); const far = Math.hypot(...sub(end, base)) - (lb + lc) * 0.985; if (far <= 0) break; sway = Math.min(1, sway + 0.10); }
      const d = sub(end, base), D = Math.max(0.012, Math.hypot(...d)), k = Math.max(1, D / ((lb + lc) * 0.995)), a = lb * k, b = lc * k, e = mul(d, 1 / D), along = (a * a - b * b + D * D) / (2 * D);
      const side = unit(sub(hint, mul(e, dot(hint, e))));
      thumb = [seat, base, add(add(base, mul(e, along)), mul(side, Math.sqrt(Math.max(0, a * a - along * along)))), end];
    }
    const ref = unit(add(add(mul(X, 0.62), mul(Y, -0.45)), mul(Z, 0.64))), T = lateral(sub(thumb[2], thumb[1]), sub(thumb[3], thumb[2]), ref);
    for (let j = 0; j < 3; j++) frame(out, 12 * (17 + j), thumb[j], thumb[j + 1], j === 2 ? T : unit(mix(ref, T, j * 0.5)), s, length(17 + j));
    if (pads) tip(thumb, T, pads[0], 12 * 19);
    return out;
  }
  let model = null;
  function build() {
    const lengths = BONES.map(([a, b]) => Math.hypot(...sub(b, a))), { P, tri } = surfaceNet(field(), [-0.055, -0.066, -0.052], [0.156, 0.243, 0.089], 0.0048), { index, weight } = bind(P, tri);
    const M = pose(new Float64Array(240), [0, 0, 0], [0, 1, 0], CHAINS.map(c => c[0]), CHAINS, THUMB, 1, null), local = new Float32Array(P.length * INFLUENCES * 3);
    // Bone-local coordinates of each influence (the frames are orthonormal at rest).
    P.forEach((p, i) => { for (let j = 0; j < INFLUENCES; j++) { const o = index[i * INFLUENCES + j] * 12, d = [p[0] - M[o + 3], p[1] - M[o + 7], p[2] - M[o + 11]]; for (let k = 0; k < 3; k++) local[(i * INFLUENCES + j) * 3 + k] = d[0] * M[o + k] + d[1] * M[o + 4 + k] + d[2] * M[o + 8 + k]; } });
    // Digit of each triangle (0-3 index to little finger, 4 thumb, 5 hand), for audits.
    const digits = new Uint8Array(tri.length / 3).map((_, t) => { const b = Math.min(...[0, 1, 2].map(k => index[tri[t * 3 + k] * INFLUENCES])); return b >= 17 ? 4 : b >= 5 ? (b - 5) / 3 | 0 : 5; });
    // Skinning reads bones and weights in one run per vertex; influences below 0.0001 move it by microns.
    const start = new Uint16Array(P.length + 1), bone = [], share = [], at = [];
    for (let i = 0; i < P.length; i++) {
      let sum = 0; for (let j = 0; j < INFLUENCES; j++) if (weight[i * INFLUENCES + j] >= 1e-4) sum += weight[i * INFLUENCES + j];
      for (let j = 0; j < INFLUENCES; j++) { const e = i * INFLUENCES + j; if (weight[e] < 1e-4) continue; bone.push(index[e] * 12); share.push(weight[e] / sum); at.push(local[e * 3], local[e * 3 + 1], local[e * 3 + 2]); }
      start[i + 1] = bone.length;
    }
    return { digits, count: P.length, tri: new Uint16Array(tri), start, bone: new Uint8Array(bone), share: new Float64Array(share), at: new Float64Array(at), lengths };
  }
  function create() {
    model ||= build();
    return { positions: new Float64Array(model.count * 3), normals: new Float64Array(model.count * 3), data: new Float32Array(model.tri.length * 6), vertices: new Float32Array(model.count * 6), matrices: new Float64Array(240), curl: 0, indices: model.tri, digits: model.digits };
  }
  // Fills state.positions and state.normals.
  function skin(state, hand, deform) {
    const { count, tri, start, bone, share, at, lengths } = model, p = state.positions, n = state.normals, M = state.matrices, chains = hand.fingers.map(f => f.points), thumb = hand.thumb.points || hand.thumb, roots = chains.map(c => c[0]);
    // Knuckles bulge towards the back of the hand and the tips lie on the side of the
    // palm (also when a finger only bends at its root): that fixes left or right.
    if (Math.abs(state.curl) < 0.05) { const Z = unit(cross(sub(roots[0], roots[3]), sub(mul(roots.reduce(add), 0.25), hand.wrist))); for (const c of chains) state.curl += dot(add(sub(add(c[1], c[2]), add(c[0], c[3])), sub(c[0], c[3])), Z); }
    const s = state.curl < 0 ? -1 : 1;
    pose(M, hand.wrist, hand.armDir, roots, chains, thumb, s, lengths, hand.pads);
    for (let i = 0, e = 0, q = 0; i < count; i++) {
      let x = 0, y = 0, z = 0;
      for (const end = start[i + 1]; e < end; e++, q += 3) { const w = share[e], o = bone[e], a = at[q], b = at[q + 1], c = at[q + 2]; x += w * (M[o] * a + M[o + 1] * b + M[o + 2] * c + M[o + 3]); y += w * (M[o + 4] * a + M[o + 5] * b + M[o + 6] * c + M[o + 7]); z += w * (M[o + 8] * a + M[o + 9] * b + M[o + 10] * c + M[o + 11]); }
      p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z;
    }
    if (deform) deform(p);
    n.fill(0);
    for (let i = 0; i < tri.length; i += 3) {
      const a = tri[i] * 3, b = tri[i + 1] * 3, c = tri[i + 2] * 3, ax = p[a], ay = p[a + 1], az = p[a + 2], ux = p[b] - ax, uy = p[b + 1] - ay, uz = p[b + 2] - az, vx = p[c] - ax, vy = p[c + 1] - ay, vz = p[c + 2] - az;
      const x = s * (uy * vz - uz * vy), y = s * (uz * vx - ux * vz), z = s * (ux * vy - uy * vx);
      n[a] += x; n[a + 1] += y; n[a + 2] += z; n[b] += x; n[b + 1] += y; n[b + 2] += z; n[c] += x; n[c + 1] += y; n[c + 2] += z;
    }
    for (let i = 0; i < n.length; i += 3) { const x = n[i], y = n[i + 1], z = n[i + 2], l = Math.sqrt(x * x + y * y + z * z) || 1; n[i] = x / l; n[i + 1] = y / l; n[i + 2] = z / l; }
  }
  function update(state, hand, deform) {
    skin(state, hand, deform);
    const { positions: p, normals: n, data } = state, { tri } = model;
    for (let i = 0; i < tri.length; i++) { const a = tri[i] * 3, o = i * 6; data[o] = p[a]; data[o + 1] = p[a + 1]; data[o + 2] = p[a + 2]; data[o + 3] = n[a]; data[o + 4] = n[a + 1]; data[o + 5] = n[a + 2]; }
    return data;
  }
  // What the models call: skins the hand and hands it to the renderer, each vertex once if it can.
  function draw(R, key, state, hand, color, deform) {
    if (!R.indexed) return R.dynamicMesh(key, update(state, hand, deform), color);
    if (R.near && !R.near(hand.wrist, 2)) return; // so far outside the picture that not even its shadow falls into it
    skin(state, hand, deform);
    const { positions: p, normals: n, vertices: v } = state;
    for (let a = 0, o = 0; a < p.length; a += 3, o += 6) { v[o] = p[a]; v[o + 1] = p[a + 1]; v[o + 2] = p[a + 2]; v[o + 3] = n[a]; v[o + 4] = n[a + 1]; v[o + 5] = n[a + 2]; }
    R.dynamicMesh(key, v, color, state.indices);
  }
  return { create, update, draw, REST: { CHAINS, THUMB, CARPAL, BONES }, get size() { model ||= build(); return { vertices: model.count, triangles: model.tri.length / 3 }; } };
})();
