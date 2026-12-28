'use strict';
/* Shared vector maths and the analytic limb solvers of every performer
 * (piano, guitar, violin family, wind, harp, bass and percussion players).
 * Per-instrument constants (phalanx/arm lengths, DIP ratio, curl range,
 * reach limits) stay with the callers and are passed in.
 *
 * finger(): three phalanges with linked flexion (PIP q, DIP ratio*q) bend in
 * the plane of the reach direction and a bend hint; q is bisected so the
 * chain spans the distance to the target. arm(): two-bone limb whose elbow
 * is pushed along the hint. minimize(): bounded Levenberg-Marquardt used by
 * the offline hand-trajectory generators. */
window.Kin = (() => {
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, u) => a + (b - a) * u;
const smooth = v => { v = clamp(v, 0, 1); return v * v * v * (v * (v * 6 - 15) + 10); };
const smoothstep = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
const add = (a, b) => a.map((v, i) => v + b[i]), sub = (a, b) => a.map((v, i) => v - b[i]), mul = (a, s) => a.map(v => v * s);
const dot = (a, b) => a.reduce((r, v, i) => r + v * b[i], 0), unit = a => mul(a, 1 / (Math.hypot(...a) || 1));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// Rodrigues rotation of v about the unit axis k.
function rotAxis(v, k, a) {
  const c = Math.cos(a), s = Math.sin(a), d = dot(k, v), cr = cross(k, v);
  return v.map((x, i) => x * c + cr[i] * s + k[i] * d * (1 - c));
}
// Unit component of v perpendicular to the unit axis d (cross(d, fallback) if parallel).
function perp(v, d, fallback = [0, 0, 1]) {
  const p = sub(v, mul(d, dot(v, d)));
  return unit(Math.hypot(...p) < 1e-6 ? cross(d, fallback) : p);
}
const resultant = (L, q, ratio = 1.65) => [L[0] + L[1] * Math.cos(q) + L[2] * Math.cos(ratio * q), L[1] * Math.sin(q) + L[2] * Math.sin(ratio * q)];
// PIP flexion whose chain span equals reach (clamped to the curl range).
function curl(L, reach, ratio = 1.65, qmax = 1.82, iterations = 18, qmin = 0) {
  let lo = qmin, hi = qmax;
  for (let i = 0; i < iterations; i++) { const q = (lo + hi) / 2; if (Math.hypot(...resultant(L, q, ratio)) > reach) lo = q; else hi = q; }
  return (lo + hi) / 2;
}
function finger(base, target, L, hint, { ratio = 1.65, qmax = 1.82, iterations = 18, extraCurl = 0, swivel = 0, fallback } = {}) {
  const v = sub(target, base), X = unit(v);
  let Y = perp(hint, X, fallback);
  if (swivel) Y = add(mul(Y, Math.cos(swivel)), mul(cross(X, Y), Math.sin(swivel)));
  const q = clamp(curl(L, Math.hypot(...v), ratio, qmax, iterations) + extraCurl, 0, qmax), [a, b] = resultant(L, q, ratio), angle = Math.atan2(b, a), points = [base];
  for (let j = 0; j < 3; j++) { const t = angle - (j === 0 ? 0 : j === 1 ? q : ratio * q); points.push(add(points[j], add(mul(X, L[j] * Math.cos(t)), mul(Y, L[j] * Math.sin(t))))); }
  return { points, lengths: L, angles: [angle, q, (ratio - 1) * q], error: Math.hypot(...sub(points[3], target)), target };
}
// Two-bone limb S->W; the span is clamped to [min, L1+L2-slack]. With
// clampWrist the wrist is moved onto the reachable span (requestedWrist keeps W).
function arm(S, W, L1, L2, hint, { min = Math.abs(L1 - L2) + .001, slack = .002, clampWrist = false } = {}) {
  const v = sub(W, S), distance = Math.hypot(...v), dir = unit(v), d = clamp(distance, min, L1 + L2 - slack);
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), elbow = add(add(S, mul(dir, a)), mul(perp(hint, dir), Math.sqrt(Math.max(0, L1 * L1 - a * a))));
  return clampWrist ? { shoulder: S, elbow, wrist: add(S, mul(dir, d)), requestedWrist: W, lengths: [L1, L2], error: Math.abs(distance - d) }
    : { shoulder: S, elbow, wrist: W, lengths: [L1, L2], error: Math.abs(distance - d) };
}
// Cholesky solve of the symmetric positive definite n x n system A x = b.
function linear(A, b) {
  const n = b.length, L = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = A[i * n + j]; for (let k = 0; k < j; k++) s -= L[i * n + k] * L[j * n + k]; if (i === j) { if (s <= 1e-30) return null; L[i * n + i] = Math.sqrt(s); } else L[i * n + j] = s / L[j * n + j]; }
  const y = new Float64Array(n), x = new Float64Array(n);
  for (let i = 0; i < n; i++) { let s = b[i]; for (let j = 0; j < i; j++) s -= L[i * n + j] * y[j]; y[i] = s / L[i * n + i]; }
  for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let j = i + 1; j < n; j++) s -= L[j * n + i] * x[j]; x[i] = s / L[i * n + i]; }
  return x;
}
// Bounded Levenberg-Marquardt on the residual vector fn(x); the first three
// coordinates (positions) take finer finite-difference steps than angles.
function minimize(fn, initial, limits, { iterations = 40, lambda = .003, retries = 9, minGain = 1e-7 } = {}) {
  let x = limits.map((b, i) => clamp(initial[i] || 0, ...b)), r = fn(x), cost = dot(r, r);
  for (let it = 0; it < iterations; it++) {
    const n = x.length, m = r.length, J = new Float64Array(n * m), A = new Float64Array(n * n), g = new Float64Array(n);
    for (let j = 0; j < n; j++) { const y = x.slice(), h = n > 3 && j < 3 ? 2e-6 : 2e-5; y[j] += h; const rr = fn(y); for (let i = 0; i < m; i++) J[i * n + j] = (rr[i] - r[i]) / h; }
    for (let k = 0; k < m; k++) for (let i = 0; i < n; i++) { const v = J[k * n + i]; g[i] += v * r[k]; for (let j = 0; j <= i; j++) A[i * n + j] += v * J[k * n + j]; }
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) A[j * n + i] = A[i * n + j];
    let accepted = false;
    for (let retry = 0; retry < retries; retry++) {
      const B = A.slice(); for (let i = 0; i < n; i++) B[i * n + i] += lambda * (A[i * n + i] + 1e-6);
      const dx = linear(B, g); if (!dx) break;
      const y = x.map((v, i) => clamp(v - dx[i], ...limits[i])), rr = fn(y), cc = dot(rr, rr);
      if (cc < cost) { const gain = cost - cc; x = y; r = rr; cost = cc; lambda = Math.max(1e-8, lambda * .3); accepted = gain > minGain; break; }
      lambda *= 5;
    }
    if (!accepted) break;
  }
  return { x, cost };
}
// FNV-1a digest: cache stamps and input signatures of the generated hand tracks.
function digest(text) { let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return (h >>> 0).toString(16); }
/* Bowing. A straight bow can sound one string alone only where the strings stand on an arch.
 * bowLevels(): from the strings in the plane of the bow, [along the bow, height], the angle of
 * the bow for each: halfway between the planes it shares with the neighbours on either side.
 * `spread` is the angle between neighbouring levels where there are too few strings to tell. */
function bowLevels(points, spread = .2) {
  const planes = points.slice(1).map((p, i) => Math.atan((p[1] - points[i][1]) / (p[0] - points[i][0]))), last = planes.length - 1;
  return points.map((_, i) => i && i <= last ? (planes[i - 1] + planes[i]) / 2
    : i ? planes[last] + (last ? planes[last] - planes[last - 1] : -Math.sign(points[1][0] - points[0][0]) * spread) / 2
      : planes[0] - (last ? planes[1] - planes[0] : -Math.sign(points[1][0] - points[0][0]) * spread) / 2);
}
/* The line of the hair at a string level (2.5 is halfway from string 2 to string 3): it rests on
 * whichever string stands highest at that angle, so it never passes through one.
 * across: frog to tip at angle 0, out: away from the instrument; both perpendicular to the strings.
 * contact is the centre of the hair, half its thickness above the string. */
function hairLine(points, radii, across, out, angles, level, thickness = .0006) {
  const s = clamp(level, 0, points.length - 1), i = Math.min(points.length - 2, Math.floor(s)), u = s - i, a = mix(angles[i], angles[i + 1], u);
  const axis = add(mul(across, Math.cos(a)), mul(out, Math.sin(a))), up = sub(mul(out, Math.cos(a)), mul(across, Math.sin(a)));
  const base = lerp(points[i], points[i + 1], u), high = Math.max(...points.map((p, k) => dot(p, up) + radii[k])) + thickness / 2;
  return { axis, up, angle: a, contact: add(base, mul(up, high - dot(base, up))) };
}
const source = () => [rotAxis, perp, curl, finger, arm, linear, minimize].map(f => f.toString()).join('\n') + resultant.toString();
return { clamp, mix, smooth, smoothstep, add, sub, mul, dot, unit, cross, lerp, rotAxis, perp, resultant, curl, finger, arm, linear, minimize, digest, bowLevels, hairLine, source };
})();
