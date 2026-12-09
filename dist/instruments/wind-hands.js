'use strict';
/* Shared vector maths and articulated hand / arm kinematics for the wind
 * players: woodwind-model.js (flute, oboe) and brass-clarinet-model.js
 * (trumpet, clarinet). */
window.WindHands = (() => {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const smooth = v => { v = clamp(v, 0, 1); return v * v * v * (v * (v * 6 - 15) + 10); };
  const add = (a, b) => a.map((v, i) => v + b[i]);
  const sub = (a, b) => a.map((v, i) => v - b[i]);
  const mul = (a, s) => a.map(v => v * s);
  const dot = (a, b) => a.reduce((r, v, i) => r + v * b[i], 0);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = a => mul(a, 1 / (Math.hypot(...a) || 1));

  function rotAxis(v, k, a) {
    const c = Math.cos(a), s = Math.sin(a), d = dot(k, v), cr = cross(k, v);
    return [v[0] * c + cr[0] * s + k[0] * d * (1 - c), v[1] * c + cr[1] * s + k[1] * d * (1 - c), v[2] * c + cr[2] * s + k[2] * d * (1 - c)];
  }

  // Compact realistic adult hand bones + sleeker female/male finger radii.
  const FINGER_LEN = [[.0368, .0224, .016], [.0416, .0256, .0176], [.0384, .024, .0168], [.0304, .0192, .0136]];
  const THUMB_LEN = [.034, .026, .018];
  const FINGER_RADII = [[.0070, .0064, .0055], [.0075, .0070, .0059], [.0072, .0066, .0055], [.0062, .0056, .0048]];
  const FINGER_RADII_F = [[.0065, .0060, .0051], [.0070, .0065, .0055], [.0067, .0062, .0051], [.0058, .0052, .0045]];
  const THUMB_RADII = [.0092, .0078, .0064];
  const THUMB_RADII_F = [.0086, .0073, .0060];
  const ROOT = [[.027, .070, 0], [.009, .074, 0], [-.009, .072, 0], [-.027, .066, 0], [.020, .020, -.010]];
  const ARM_LEN = [0.275, 0.255];

  const resultant = (L, q) => [L[0] + L[1] * Math.cos(q) + L[2] * Math.cos(1.67 * q), L[1] * Math.sin(q) + L[2] * Math.sin(1.67 * q)];
  function solveFinger(base, target, L, hint, iterations = 18) {
    const v = sub(target, base), dist = Math.hypot(...v);
    const maxD = L[0] + L[1] + L[2] - 1e-6, minD = Math.hypot(...resultant(L, 2.0));
    const reach = clamp(dist, minD, maxD), X = unit(v);
    let Y = sub(hint, mul(X, dot(hint, X)));
    if (Math.hypot(...Y) < 1e-6) Y = cross(X, [0, 1, 0]);
    Y = unit(Y);
    let lo = 0, hi = 2.0;
    for (let i = 0; i < iterations; i++) { const q = (lo + hi) / 2; if (Math.hypot(...resultant(L, q)) > reach) lo = q; else hi = q; }
    const q = (lo + hi) / 2, [a, b] = resultant(L, q), ang = Math.atan2(b, a), pts = [base];
    for (let j = 0; j < 3; j++) {
      const th = ang - (j === 0 ? 0 : j === 1 ? q : 1.67 * q);
      pts.push(add(pts[j], add(mul(X, L[j] * Math.cos(th)), mul(Y, L[j] * Math.sin(th)))));
    }
    return { points: pts, lengths: L, error: Math.hypot(...sub(pts[3], target)), target };
  }

  function solveArm(S, W, hint, [L1, L2] = ARM_LEN, minReach = 0.04, slack = 1e-5) {
    const v = sub(W, S), dist = Math.hypot(...v), dir = unit(v);
    const d = clamp(dist, minReach, L1 + L2 - slack);
    const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
    let bend = sub(hint, mul(dir, dot(hint, dir)));
    if (Math.hypot(...bend) < 1e-6) bend = cross(dir, [0, 0, 1]);
    bend = unit(bend);
    const E = add(add(S, mul(dir, a)), mul(bend, Math.sqrt(Math.max(0, L1 * L1 - a * a))));
    return { shoulder: S, elbow: E, wrist: W, lengths: [L1, L2], error: Math.abs(dist - d) };
  }

  // ---- Instrument frames anchored at the performer's lips ----

  return { clamp, smooth, add, sub, mul, dot, cross, unit, rotAxis, FINGER_LEN, THUMB_LEN, FINGER_RADII, FINGER_RADII_F, THUMB_RADII, THUMB_RADII_F, ROOT, ARM_LEN, resultant, solveFinger, solveArm };
})();
