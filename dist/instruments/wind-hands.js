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
    hairC = [.07, .055, .048], hairF = [.115, .068, .046], pearl = [.94, .90, .82];

  // Half extents of a performer's head; authoring points use [.112,.148,.128].
  const HEAD_F = [.069, .099, .083], HEAD_M = [.076, .107, .090];
  // Head-local point -> scene, rotated in the order R.piece uses (pitch, yaw, roll).
  function headPoint(pos, size, pitch, yaw, roll = 0) {
    const k = [size[0] / .112, size[1] / .148, size[2] / .128];
    const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw), cr = Math.cos(roll), sr = Math.sin(roll);
    return p => {
      const x = p[0] * k[0], y = p[1] * k[1], z = p[2] * k[2];
      const y1 = y * cp - z * sp, z1 = y * sp + z * cp, x2 = x * cy + z1 * sy, z2 = z1 * cy - x * sy;
      return [pos[0] + x2 * cr - y1 * sr, pos[1] + x2 * sr + y1 * cr, pos[2] + z2];
    };
  }
  /* Puts the head where its lips meet the mouthpiece at p; the mouthpiece reaches
   * `inside` metres past them. The head turns about the lips, not the other way round. */
  function embouchure(p, female, { pitch = 0, yaw = Math.PI, roll = 0 }, inside = 0, below = 0) {
    const size = female ? HEAD_F : HEAD_M;
    const lips = headPoint([0, 0, 0], size, pitch, yaw, roll)([0, -0.074 + below / size[1] * 0.148, 0.116 + inside / size[2] * 0.128]);
    return { pos: sub(p, lips), pitch, yaw, roll };
  }
  // H = {pos, pitch, yaw, roll}; o = {effort, mouth}. The head itself is PerformerFace's.
  function drawHead(R, H, female, hairCol, o = {}) {
    const size = female ? HEAD_F : HEAD_M, roll = H.roll || 0;
    window.PerformerFace?.draw(R, { point: headPoint(H.pos, size, H.pitch, H.yaw, roll), size, rot: [H.pitch, H.yaw, roll],
      skin: skinLight, hair: hairCol, female, effort: o.effort, mouth: o.mouth, blow: o.blow });
  }
  function oriented(R, shape, centre, scale, color, basis) {
    if (R.oriented) R.oriented(shape, centre, scale, color, 0, ...basis);
    else {
      const [x, y0, z] = basis, sign = dot(cross(x, y0), z) < 0 ? -1 : 1, y = mul(y0, sign);
      R.piece(shape, centre, [scale[0], scale[1] * sign, scale[2]], color, Math.atan2(y[2], z[2]), Math.asin(clamp(-x[2], -1, 1)), Math.atan2(x[1], x[0]));
    }
  }
  const drawArm = (...a) => window.BowHand.sleeve(...a);

  // Skinned hands; each model keeps its own skin pair per renderer.
  function handDrawer() {
    const handSkins = new WeakMap();
    return (R, S, female) => {
      let pair = handSkins.get(R);
      if (!pair) {
        pair = [window.HandMesh.create(), window.HandMesh.create()];
        handSkins.set(R, pair);
      }
      const hL = S.armL ? { ...S.handL, armDir: unit(sub(S.armL.wrist, S.armL.elbow)) } : S.handL;
      const hR = S.armR ? { ...S.handR, armDir: unit(sub(S.armR.wrist, S.armR.elbow)) } : S.handR;
      R.dynamicMesh(S.kind + '-hand-0', window.HandMesh.update(pair[0], hL), skin);
      R.dynamicMesh(S.kind + '-hand-1', window.HandMesh.update(pair[1], hR), skin);
    };
  }

  // Casual clothes (bands): opts.top {colour of shirt or jacket}, opts.trousers, opts.open
  // (shirt showing under an open jacket). Without them the concert dress is unchanged.
  function drawUpperBody(R, S, female, gown, c, o) {
    const attire = o?.top || (female ? gown : suit);
    const hairCol = female ? hairF : hairC;
    const br = 1 + S.expression.breath * 0.012;
    R.piece('torso', [0, 0.95, 0.010], [female ? .122 : .134, .102, female ? .092 : .100], attire);
    R.piece('jacket', [0, 1.18, 0.012], [(female ? .166 : .194) * br, .254, (female ? .114 : .132) * br], attire, -0.02, 0, 0);
    // Clavicle-to-shoulder bridge so shoulders connect smoothly to the bodice/jacket
    R.segment([0.082, 1.375, 0.002], S.armL.shoulder, 0.045, attire, 'bodyLimb');
    R.segment([-0.082, 1.375, 0.002], S.armR.shoulder, 0.045, attire, 'bodyLimb');
    // Neck + white dress-shirt collar (or optional pearl necklace with a concert gown)
    const H = S.head;
    window.Figure.neck(R, [0, 1.430, 0.034], H, { female, attire, shirt: o?.top ? o.open : shirt, skin });
    if (o?.open) R.piece('jacket', [0, 1.23, -0.108], [.036, .17, .012], o.open, -0.06, 0, 0);
    if (female && c.necklace && !o?.top) for (let i = -3; i <= 3; i++) {
      const a = i * 0.28;
      R.ball([Math.sin(a) * 0.058, 1.424 - Math.cos(a) * 0.012, -0.056 * Math.cos(a)], [.0048, .0048, .0048], pearl, 0.6);
    }
    drawHead(R, H, female, hairCol, { effort: S.expression?.energy, blow: c.blow });
    // Arms (continuous wrist bridge meets inside cuff)
    drawArm(R, S.armL, S.handL, { suit: attire, skin, shirt: female || o?.top ? attire : shirt });
    drawArm(R, S.armR, S.handR, { suit: attire, skin, shirt: female || o?.top ? attire : shirt });
    c.hands(R, S, female);
    c.instrument(R, S);
  }

  // Full standing player. c: { female, gown } defaults (overridable by opts), ebony shoe colour,
  // necklace / roll / ears flags, hands (from handDrawer) and instrument(R, S).
  function drawPlayer(R, S, opts, c) {
    const female = opts?.female !== undefined ? !!opts.female : c.female;
    const gown = opts?.gown || c.gown;
    const trousers = opts?.trousers, dip = S.dip || 0;
    if (female && !trousers) {
      // One long skirt from the floor to the waist; its top (.52 of rx) meets the bodice.
      R.piece('skirt', [0, 0.515, 0.008], [.235, .515, .185], gown);
      for (const s of [-1, 1]) R.piece('shoe', [s * 0.085, 0.032, -0.105], [.046, .032, .120], c.ebony, 0, Math.PI, 0);
    } else {
      window.Figure.standing(R, p => p, trousers || suit, c.ebony, { dip, female });
    }
    const upper = () => drawUpperBody(R, S, female, gown, c, opts);
    if (S.expression && R.withTransform) return R.withTransform(S.expression.frame, upper);
    return upper();
  }

  return { clamp, smooth, add, sub, mul, dot, cross, unit, rotAxis, FINGER_LEN, THUMB_LEN, FINGER_RADII, FINGER_RADII_F, THUMB_RADII, THUMB_RADII_F, ROOT, ARM_LEN, resultant, solveFinger, solveArm, skin, skinLight, suit, shirt, hairC, hairF, pearl, headPoint, embouchure, HEAD_F, HEAD_M, drawHead, drawArm, handDrawer, drawPlayer };
})();
