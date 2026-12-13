'use strict';
/* Shared vector maths and articulated hand / arm kinematics for the wind
 * players: woodwind-model.js (flute, oboe) and brass-clarinet-model.js
 * (trumpet, clarinet). */
window.WindHands = (() => {
  const K = window.Kin, { clamp, smooth, add, sub, mul, dot, cross, unit, rotAxis } = K;

  // Compact realistic adult hand bones + sleeker female/male finger radii.
  const FINGER_LEN = [[.0368, .0224, .016], [.0416, .0256, .0176], [.0384, .024, .0168], [.0304, .0192, .0136]];
  const THUMB_LEN = [.034, .026, .018];
  const FINGER_RADII = [[.0070, .0064, .0055], [.0075, .0070, .0059], [.0072, .0066, .0055], [.0062, .0056, .0048]];
  const FINGER_RADII_F = [[.0065, .0060, .0051], [.0070, .0065, .0055], [.0067, .0062, .0051], [.0058, .0052, .0045]];
  const THUMB_RADII = [.0092, .0078, .0064];
  const THUMB_RADII_F = [.0086, .0073, .0060];
  const ROOT = [[.027, .070, 0], [.009, .074, 0], [-.009, .072, 0], [-.027, .066, 0], [.020, .020, -.010]];
  const ARM_LEN = [0.275, 0.255];

  // Wind/harp hands curl PIP q, DIP 1.67q over 0..2 rad.
  const resultant = (L, q) => K.resultant(L, q, 1.67);
  const solveFinger = (base, target, L, hint, iterations = 18) => K.finger(base, target, L, hint, { ratio: 1.67, qmax: 2.0, iterations, fallback: [0, 1, 0] });
  const solveArm = (S, W, hint, [L1, L2] = ARM_LEN, min = 0.04, slack = 1e-5) => K.arm(S, W, L1, L2, hint, { min, slack });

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

  // Forearm/arm helper for wind/brass players: continuous HandSurface wrist bridge meets inside shirt cuff.
  function oriented(R, shape, centre, scale, color, basis) {
    if (R.oriented) R.oriented(shape, centre, scale, color, 0, ...basis);
    else {
      const [x, y0, z] = basis, sign = dot(cross(x, y0), z) < 0 ? -1 : 1, y = mul(y0, sign);
      R.piece(shape, centre, [scale[0], scale[1] * sign, scale[2]], color, Math.atan2(y[2], z[2]), Math.asin(clamp(-x[2], -1, 1)), Math.atan2(x[1], x[0]));
    }
  }
  function drawArm(R, A, H, colors) {
    const { suit: sCol, shirt: cCol } = colors;
    const basis = H.basis || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    oriented(R, 'joint', A.shoulder, [.050, .050, .050], sCol, basis);
    R.segment(A.shoulder, A.elbow, .047, sCol, 'limb');
    oriented(R, 'joint', A.elbow, [.046, .046, .046], sCol, basis);
    const Y = unit(sub(A.wrist, A.elbow)), radial = H.basis ? H.basis[0] : [1, 0, 0];
    let X = sub(radial, mul(Y, dot(radial, Y)));
    if (Math.hypot(...X) < 1e-6) X = cross([0, 0, 1], Y);
    X = unit(X);
    const Z = cross(X, Y), cuff = sub(A.wrist, mul(Y, .050)), end = sub(A.wrist, mul(Y, .030));
    const part = (shape, a, b, w, d, col) => oriented(R, shape, mul(add(a, b), .5), [w, Math.hypot(...sub(b, a)) * .5, d], col, [X, Y, Z]);
    part('forearm', A.elbow, cuff, .044, .040, sCol);
    part('bodyLimb', end, cuff, .025, .016, cCol);
  }

  // Skinned hands; each model keeps its own skin pair per renderer.
  function handDrawer() {
    const handSkins = new WeakMap();
    return (R, S, female) => {
      let pair = handSkins.get(R);
      if (!pair) {
        pair = [window.ViolinFingerSkin.create(false, true, true, true, 3), window.ViolinFingerSkin.create(false, true, false, true, 3)];
        pair[0].thumb.skinBaseT = 0.90;
        pair[1].thumb.skinBaseT = 0.90;
        pair[0].fingerSkinBaseT = 0.18;
        pair[1].fingerSkinBaseT = 0.18;
        handSkins.set(R, pair);
      }
      const tr = female ? THUMB_RADII_F : THUMB_RADII;
      pair[0].thumb.radii = tr; pair[1].thumb.radii = tr;
      const hL = S.armL ? { ...S.handL, armDir: unit(sub(S.armL.wrist, S.armL.elbow)) } : S.handL;
      const hR = S.armR ? { ...S.handR, armDir: unit(sub(S.armR.wrist, S.armR.elbow)) } : S.handR;
      R.dynamicMesh(S.kind + '-hand-0', window.ViolinFingerSkin.update(pair[0], hL), skin);
      R.dynamicMesh(S.kind + '-hand-1', window.ViolinFingerSkin.update(pair[1], hR), skin);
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
    // Arms (continuous wrist bridge meets inside cuff)
    drawArm(R, S.armL, S.handL, { suit: attire, skin, shirt: female ? attire : shirt });
    drawArm(R, S.armR, S.handR, { suit: attire, skin, shirt: female ? attire : shirt });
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

  return { clamp, smooth, add, sub, mul, dot, cross, unit, rotAxis, FINGER_LEN, THUMB_LEN, FINGER_RADII, FINGER_RADII_F, THUMB_RADII, THUMB_RADII_F, ROOT, ARM_LEN, resultant, solveFinger, solveArm, skin, skinLight, suit, shirt, hairC, hairF, lash, pearl, drawHead, drawArm, handDrawer, drawPlayer };
})();
