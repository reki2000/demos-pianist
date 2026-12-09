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

  // ---- Shared concert-player figure (flute, oboe, clarinet, trumpet; head also harp/bass/percussion) ----
  const skin = [.74, .55, .43], skinLight = [.80, .62, .50], suit = [.048, .050, .062], shirt = [.86, .85, .82],
    hairC = [.07, .055, .048], hairF = [.115, .068, .046], lash = [.20, .12, .10], pearl = [.94, .90, .82];

  // Refined adult head & face. o.roll also rolls the face points (not only the head pieces);
  // o.brows / o.ears add eyebrows / ears.
  function drawHead(R, H, female, hairCol, o = {}) {
    const HS = female ? [.069, .099, .083] : [.076, .107, .090];
    const FS = [HS[0] / .112, HS[1] / .148, HS[2] / .128];
    const sc = p => [p[0] * FS[0], p[1] * FS[1], p[2] * FS[2]];
    const hp = o.roll ? p => {
      const q = sc(p);
      const cr = Math.cos(H.roll), sr = Math.sin(H.roll), px = q[0] * cr - q[1] * sr, py = q[0] * sr + q[1] * cr;
      const c = Math.cos(H.pitch), s = Math.sin(H.pitch), cy = Math.cos(H.yaw), sy = Math.sin(H.yaw);
      const y = py * c - q[2] * s, z = py * s + q[2] * c;
      return [H.pos[0] + px * cy + z * sy, H.pos[1] + y, H.pos[2] + z * cy - px * sy];
    } : p => {
      const q = sc(p), c = Math.cos(H.pitch), s = Math.sin(H.pitch), cy = Math.cos(H.yaw), sy = Math.sin(H.yaw);
      const y = q[1] * c - q[2] * s, z = q[1] * s + q[2] * c;
      return [H.pos[0] + q[0] * cy + z * sy, H.pos[1] + y, H.pos[2] + z * cy - q[0] * sy];
    };
    R.setFaceDetail?.(true);
    R.piece('head', H.pos, HS, skinLight, H.pitch, H.yaw, H.roll);
    R.piece('hair', hp([0, 0.004, 0]), sc([.120, .150, .135]), hairCol, H.pitch, H.yaw, H.roll);
    if (female) {
      R.ball(hp([0, -0.022, -0.135]), sc([.054, .052, .048]), hairCol);
      for (const x of [-1, 1]) {
        R.segment(hp([x * 0.098, 0.025, -0.020]), hp([x * 0.096, -0.135, -0.025]), 0.020, hairCol);
        R.ball(hp([x * 0.112, -0.036, -0.005]), [.0055, .0055, .0055], pearl, 0.7);
      }
    }
    R.piece('nose', hp([0, -0.012, 0.122]), sc([.015, .032, .019]), skinLight, H.pitch, H.yaw, H.roll);
    for (const x of [-1, 1]) {
      const ex = x * 0.04;
      R.segment(hp([ex - 0.017, 0.010, 0.113]), hp([ex, 0.005, 0.120]), 0.0018, lash);
      R.segment(hp([ex, 0.005, 0.120]), hp([ex + 0.017, 0.009, 0.114]), 0.0018, lash);
      if (o.brows) R.segment(hp([ex - 0.020, 0.042, 0.118]), hp([ex + 0.018, 0.045, 0.118]), 0.0022, hairCol);
      if (o.ears) R.piece('joint', hp([x * 0.109, -0.008, -0.008]), sc([.012, .03, .022]), skin, H.pitch, H.yaw, H.roll);
    }
    R.segment(hp([-0.018, -0.074, 0.113]), hp([0.018, -0.074, 0.113]), 0.0032, female ? [.74, .34, .36] : [.62, .38, .33]);
    R.setFaceDetail?.(false);
  }

  // Skinned hands; each model keeps its own skin pair per renderer.
  function handDrawer() {
    const handSkins = new WeakMap();
    return (R, S, female) => {
      let pair = handSkins.get(R);
      if (!pair) {
        pair = [window.ViolinFingerSkin.create(false, true, true, true), window.ViolinFingerSkin.create(false, true, false, true)];
        pair[0].thumb.skinBaseT = 0.65;
        pair[1].thumb.skinBaseT = 0.65;
        handSkins.set(R, pair);
      }
      const tr = female ? THUMB_RADII_F : THUMB_RADII;
      pair[0].thumb.radii = tr; pair[1].thumb.radii = tr;
      R.dynamicMesh(S.kind + '-hand-0', window.ViolinFingerSkin.update(pair[0], S.handL), skin);
      R.dynamicMesh(S.kind + '-hand-1', window.ViolinFingerSkin.update(pair[1], S.handR), skin);
    };
  }

  function drawUpperBody(R, S, female, gown, c) {
    const attire = female ? gown : suit;
    const hairCol = female ? hairF : hairC;
    const br = 1 + S.expression.breath * 0.012;
    R.piece('torso', [0, 0.95, 0.010], [female ? .146 : .164, .102, female ? .106 : .114], attire);
    R.piece('jacket', [0, 1.18, 0.012], [(female ? .166 : .194) * br, .254, (female ? .114 : .132) * br], attire, -0.02, 0, 0);
    // Clavicle-to-shoulder bridge so shoulders connect smoothly to the bodice/jacket
    R.segment([0.082, 1.385, 0.002], S.armL.shoulder, female ? 0.040 : 0.046, attire);
    R.segment([-0.082, 1.385, 0.002], S.armR.shoulder, female ? 0.040 : 0.046, attire);
    // Neck + white dress-shirt collar (or optional pearl necklace with a concert gown)
    const H = S.head;
    const neckBase = [0, 1.430, -0.006], neckTop = [H.pos[0], H.pos[1] - 0.045, H.pos[2]];
    if (female) {
      R.segment(neckBase, neckTop, 0.030, skin);
      if (c.necklace) for (let i = -3; i <= 3; i++) {
        const a = i * 0.28;
        R.ball([Math.sin(a) * 0.048, 1.422 - Math.cos(a) * 0.012, -0.046 * Math.cos(a)], [.0048, .0048, .0048], pearl, 0.6);
      }
    } else {
      const collarTop = neckBase.map((v, i) => v + (neckTop[i] - v) * 0.30);
      R.segment(neckBase, collarTop, 0.040, shirt);
      R.segment(neckBase, neckTop, 0.035, skin);
    }
    drawHead(R, H, female, hairCol, { brows: true, roll: c.roll, ears: c.ears });
    // Arms (shared BowHand.drawArm with unified .044 forearm!)
    window.BowHand.drawArm(R, S.armL, S.handL, { suit: attire, skin, shirt: female ? attire : shirt });
    window.BowHand.drawArm(R, S.armR, S.handR, { suit: attire, skin, shirt: female ? attire : shirt });
    c.hands(R, S, female);
    c.instrument(R, S);
  }

  // Full standing player. c: { female, gown } defaults (overridable by opts), ebony shoe colour,
  // necklace / roll / ears flags, hands (from handDrawer) and instrument(R, S).
  function drawPlayer(R, S, opts, c) {
    const female = opts?.female !== undefined ? !!opts.female : c.female;
    const gown = opts?.gown || c.gown;
    if (female) {
      R.piece('torso', [0, 0.52, 0.006], [.225, .44, .185], gown);
      R.piece('torso', [0, 0.16, 0.004], [.275, .14, .225], gown);
      for (const s of [-1, 1]) R.piece('shoe', [s * 0.095, 0.032, -0.068], [.046, .032, .126], c.ebony, 0, Math.PI, 0);
    } else {
      for (const s of [-1, 1]) {
        const hip = [s * 0.092, 0.96, 0], knee = [s * 0.100, 0.51, -0.012], ankle = [s * 0.105, 0.072, 0.008];
        R.segment(hip, knee, 0.064, suit);
        R.segment(knee, ankle, 0.046, suit);
        R.piece('joint', knee, [.052, .052, .052], suit);
        R.piece('shoe', [s * 0.105, 0.036, -0.070], [.054, .038, .136], c.ebony, 0, Math.PI, 0);
      }
    }
    if (S.expression && R.withTransform) return R.withTransform(S.expression.frame, () => drawUpperBody(R, S, female, gown, c));
    return drawUpperBody(R, S, female, gown, c);
  }

  return { clamp, smooth, add, sub, mul, dot, cross, unit, rotAxis, FINGER_LEN, THUMB_LEN, FINGER_RADII, FINGER_RADII_F, THUMB_RADII, THUMB_RADII_F, ROOT, ARM_LEN, resultant, solveFinger, solveArm, skin, skinLight, suit, shirt, hairC, hairF, lash, pearl, drawHead, handDrawer, drawPlayer };
})();
