'use strict';
/* Smooth pipework for the wind instruments (window.WindShapes).
 *
 * tube(path, radii, opts) sweeps a round or oval section along a path and, with
 * opts.open, turns the wall over a rolled rim and back down the bore, so an open
 * end is a real hole. Each mesh is [position, normal] triangles in the coordinates
 * of its path; draw() places it with an instrument frame. */
window.WindShapes = (() => {
  const { add, sub, mul, dot, cross, unit, lerp } = window.Kin;
  const DARK = [0.035, 0.028, 0.020];
  const pair = r => (Array.isArray(r) ? r : [r, r]);
  /* path: points; radii: one per point, r or [r across, r along up].
   * opts: sides; up: direction of the second radius; open: length of bore shown behind
   * the last point (a dark disc closes it there); rim: radius of the rolled edge;
   * wall: wall thickness; cap: close the start (default) */
  function tube(path, radii, { sides = 20, up = [0, 0, 1], open = 0, rim = 0, wall = 0.0012, cap = true } = {}) {
    const n = path.length, rings = []; let A = null, dist = [0];
    for (let i = 1; i < n; i++) dist.push(dist[i - 1] + Math.hypot(...sub(path[i], path[i - 1])));
    const frames = path.map((p, i) => {
      const T = unit(sub(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)])), v = A || up;
      let a = sub(v, mul(T, dot(v, T)));
      if (Math.hypot(...a) < 1e-4) a = cross(T, Math.abs(T[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0]);
      A = unit(a); return { p, T, A, B: unit(cross(T, A)) };
    });
    const slope = i => { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); return (pair(radii[b])[0] - pair(radii[a])[0]) / Math.max(1e-7, dist[b] - dist[a]); };
    const ring = (f, r, nr, nt) => { const [rb, ra] = pair(r); rings.push(Array.from({ length: sides }, (_, j) => {
      const t = j / sides * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
      const radial = unit(add(mul(f.A, c / Math.max(1e-6, ra)), mul(f.B, s / Math.max(1e-6, rb))));
      return [add(f.p, add(mul(f.A, c * ra), mul(f.B, s * rb))), unit(add(mul(radial, nr), mul(f.T, nt)))];
    })); };
    frames.forEach((f, i) => ring(f, radii[i], 1, -slope(i)));
    const caps = [];
    if (cap) caps.push([path[0], mul(frames[0].T, -1), 0]);
    let throat = null;
    if (open) {
      const f = frames[n - 1], R = pair(radii[n - 1]), end = rim || wall / 2;
      for (let k = 0; k <= 8; k++) { // over the rolled edge
        const a = -Math.PI * 0.5 + k / 8 * Math.PI * 1.5, out = Math.cos(a) * end, along = Math.sin(a) * end;
        ring({ ...f, p: add(f.p, mul(f.T, along)) }, R.map(r => r - end * 0.3 + out), Math.cos(a), Math.sin(a));
      }
      let last = n - 1;
      for (let i = n - 1; i >= 0 && dist[n - 1] - dist[i] <= open; i--) { ring(frames[i], pair(radii[i]).map(r => Math.max(0.0005, r - wall)), -1, slope(i)); last = i; }
      const g = frames[last], r = rings[rings.length - 1]; throat = [];
      for (let j = 0; j < sides; j++) throat.push(...g.p, ...g.T, ...r[j][0], ...g.T, ...r[(j + 1) % sides][0], ...g.T);
    } else caps.push([path[n - 1], frames[n - 1].T, rings.length - 1]);
    const data = [], put = v => data.push(...v[0], ...v[1]);
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides, a = rings[i][j], b = rings[i + 1][j], c = rings[i + 1][k], d = rings[i][k];
      put(a); put(b); put(c); put(a); put(c); put(d);
    }
    for (const [p, m, i] of caps) for (let j = 0; j < sides; j++) data.push(...p, ...m, ...rings[i][j][0], ...m, ...rings[i][(j + 1) % sides][0], ...m);
    return { mesh: new Float32Array(data), throat: throat && new Float32Array(throat), path, radii: radii.map(r => pair(r)[0]) };
  }
  /* Joins tubes of one colour into one mesh. */
  function merge(...parts) {
    const all = parts.flat(), sum = key => { const list = all.map(p => p[key]).filter(Boolean), out = new Float32Array(list.reduce((n, a) => n + a.length, 0)); let o = 0; for (const a of list) { out.set(a, o); o += a.length; } return out.length ? out : null; };
    return { mesh: sum('mesh'), throat: sum('throat'), parts: all };
  }
  /* Straight pipe turned on a lathe: profile [[distance along the axis, radius]...]. */
  const turned = (profile, at, opts) => tube(profile.map(p => at(p[0])), profile.map(p => p[1]), opts);
  /* Smooth curve through the points (Catmull-Rom with even steps). */
  function curve(points, steps = 8) {
    const out = [], P = i => points[Math.max(0, Math.min(points.length - 1, i))];
    for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < steps; k++) {
      const u = k / steps, a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
      out.push(b.map((v, j) => 0.5 * (2 * v + (c[j] - a[j]) * u + (2 * a[j] - 5 * v + 4 * c[j] - d[j]) * u * u + (3 * v - a[j] - 3 * c[j] + d[j]) * u * u * u)));
    }
    return [...out, points[points.length - 1]];
  }
  /* Half circle from a to b that bulges along dir: the bow of a slide. */
  function bow(a, b, dir, steps = 14) {
    const c = lerp(a, b, 0.5), h = sub(a, c), r = Math.hypot(...h), d = unit(dir);
    return Array.from({ length: steps + 1 }, (_, i) => { const t = i / steps * Math.PI; return add(c, add(mul(h, Math.cos(t)), mul(d, Math.sin(t) * r))); });
  }
  /* A brass bell widens like a power of the distance from its rim. */
  const flare = (rim, sharp, power = 0.7) => d => rim * Math.pow(sharp / (sharp + Math.max(0, d)), power);
  /* Radii of a path that ends in a bell, never narrower than the pipe before it. */
  function bellRadii(path, pipe, rim, sharp, power) {
    const f = flare(rim, sharp, power), n = path.length, back = Array(n).fill(0);
    for (let i = n - 2; i >= 0; i--) back[i] = back[i + 1] + Math.hypot(...sub(path[i + 1], path[i]));
    return path.map((_, i) => Math.max(typeof pipe === 'function' ? pipe(i / (n - 1)) : pipe, f(back[i])));
  }
  /* Cup mouthpiece of a brass instrument along +s from the rim at s = 0. */
  function cup(at, { rim, length, shank }) {
    const p = [[0.0004, rim * 0.72], [0, rim * 0.86], [0.0012, rim * 0.97], [0.0035, rim], [0.0065, rim * 0.96], [length * 0.22, rim * 0.90], [length * 0.34, rim * 0.66], [length * 0.45, shank * 1.05], [length * 0.55, shank * 0.92], [length, shank]];
    return turned(p, at, { sides: 22 });
  }
  /* placed in the coordinates [s, l, n] of an instrument frame */
  const local = F => ({ U: F.U, V: F.F, W: F.N, O: F.O });
  function draw(R, part, color, frame = null, metal = 0) {
    if (!R.staticMesh) { // renderers without meshes: segments along the centre lines
      const at = p => (frame ? add(frame.O, add(mul(frame.U, p[0]), add(mul(frame.V, p[1]), mul(frame.W, p[2])))) : p);
      for (const q of part.parts || [part]) for (let i = 1; i < q.path.length; i++) R.segment(at(q.path[i - 1]), at(q.path[i]), q.radii[i], color, 'limb', metal);
      return;
    }
    R.staticMesh(part.mesh, color, frame, metal);
    if (part.throat) R.staticMesh(part.throat, DARK, frame, 0);
  }
  return { tube, turned, merge, curve, bow, flare, bellRadii, cup, local, draw };
})();
