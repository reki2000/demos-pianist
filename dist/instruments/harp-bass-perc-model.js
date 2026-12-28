'use strict';
/* 3D models, live kinematics, and performers for:
 *  - Concert Grand Harp (47 color-coded strings + 7 pedals + female harpist)
 *  - Upright Double Bass (1.95 m upright bass + alternating French bow + left-hand shifts)
 *  - Concert Percussion (Rosewood Marimba with mallets + 4 Copper Timpani)
 */
window.HarpBassPercEngine = (() => {
  const WH = window.WindHands, { clamp, smooth, add, sub, mul, unit, dot, cross, rotAxis } = WH, { lerp } = window.Kin;
  // Upper arm / forearm lengths, elbow bend hint.
  const solveArm2 = (S, W, L1, L2, hint) => WH.solveArm(S, W, hint, [L1, L2], 0.05, 1e-4);

  const gold = [.82, .66, .28], goldBright = [.96, .80, .38], spruce = [.76, .58, .34], maple = [.52, .26, .11],
    rosewood = [.36, .16, .09], copper = [.76, .42, .22], drumHead = [.90, .86, .76],
    ebony = [.032, .034, .042], ivory = [.92, .90, .84], redStr = [.82, .18, .18], blueStr = [.18, .32, .78],
    { skin, suit, shirt, hairC: hairM, hairF } = WH;

  const drawHead = (R, pos, pitch, yaw, female) => WH.drawHead(R, { pos, pitch, yaw, roll: 0 }, female, female ? hairF : hairM);

  const { FINGER_LEN: HARP_FL, THUMB_LEN: HARP_TL, THUMB_RADII_F: HARP_TR_F, FINGER_RADII_F: HARP_FR_F, ROOT: HARP_ROOT } = WH;
  const HARP_TR_M = [.0090, .0076, .0063];
  const HARP_FR_M = [[.0069, .0063, .0054], [.0074, .0068, .0058], [.0070, .0065, .0054], [.0060, .0055, .0047]];
  const solveHarpFinger = (base, tgt, L, hint) => WH.solveFinger(base, tgt, L, hint, 14).points;
  const solveFingerFull = (base, tgt, L, hint, iter = 16) => WH.solveFinger(base, tgt, L, hint, iter);
  const harpSkins = new WeakMap();
  const bassSkins = new WeakMap();
  const percSkins = new WeakMap();
  function getSkinPair(map, R, thumbRadii = HARP_TR_M) {
    let skins = map.get(R);
    if (!skins && window.HandMesh) {
      skins = [window.HandMesh.create(), window.HandMesh.create()];
      map.set(R, skins);
    }
    return skins;
  }
  const FB_R = 0.034;
  // The strings stand on an arched bridge (E string first, the lowest), so that the bow can play one
  // alone; the arch fades out at the nut. Height over the plane of the strings, towards the audience.
  const BASS_ARCH = [-0.0035, 0.0012, 0.0030, 0.0019], BASS_STRING_R = 0.0018;
  const bassArchAt = s => { const i = clamp(Math.floor(s), 0, 2); return BASS_ARCH[i] + (BASS_ARCH[i + 1] - BASS_ARCH[i]) * (s - i); };
  const bassBridge = s => [0.20 + (s - 1.5) * 0.018, 0.68, -0.395 - BASS_ARCH[s]];
  function bassGeom(y, strF) {
    const uFB = clamp((y - 0.82) / 0.96, 0, 1);
    const fb = [0.19 - 0.01 * uFB, y, -0.33 + 0.11 * uFB];
    const uS = clamp((y - 0.68) / 1.10, 0, 1);
    const vx = (strF - 1.5) * 0.018;
    const str = [0.20 + vx + (0.18 + vx * 0.7 - (0.20 + vx)) * uS, y, -0.395 + 0.135 * uS - bassArchAt(clamp(strF, 0, 3)) * (1 - uS)];
    return { fb, str };
  }

  /* Left hand on the double bass. Along the neck the thumb stands behind it; from the heel on
   * (stops below about 1.40 m) the arm comes over the shoulder of the body and the thumb moves
   * out beside the strings: the thumb position. */
  const bassHigh = y => smooth(clamp((1.43 - y) / 0.10, 0, 1));
  const BASS_NECK = { at: [0.0934, -0.0559, 0.0407], swing: [-0.0236, -0.0091, -0.0056], Y: [-0.4081, 0.5442, -0.7330], X: [0.1471, 0.8316, 0.5355], thumb: [1, 0.016] };
  const BASS_OVER = { at: [0.0889, 0.0532, -0.0534], swing: [-0.0031, 0.0044, 0], Y: [-0.7919, -0.6056, -0.0783], X: [-0.5876, 0.7906, -0.1722], thumb: [0.937, 0.349] };
  const BASS_MID = { at: [0.0353, 0.0062, 0.0171], swing: [-0.0057, -0.0030, -0.0035], Y: [-0.2652, -0.0088, -0.1759], X: [0.3819, -0.2120, -0.0834], thumb: [0.8255, -0.6149] }; // added halfway between the two
  function buildBassLeftHand(stopY, activeStr) {
    const sF = clamp(activeStr >= 0 ? activeStr : 1, 0, 3), pivot = (3 - sF) / 3, w = bassHigh(stopY);
    const g = bassGeom(stopY, sF), mix = k => add(lerp(BASS_NECK[k], BASS_OVER[k], w), mul(BASS_MID[k], 4 * w * (1 - w)));
    const wrist = add(add(lerp([g.fb[0], stopY, g.str[2]], g.str, w), mix('at')), mul(mix('swing'), pivot));
    const Y = unit(mix('Y')), X0 = mix('X'), X = unit(sub(X0, mul(Y, dot(X0, Y)))), Z = mul(unit(cross(X, Y)), -1);
    const basis = [X, Y, Z], hpt = p => add(wrist, add(mul(X, p[0]), add(mul(Y, p[1]), mul(Z, p[2]))));
    const hint = Z;
    const ptAt = (dy, dx, dz) => {
      const gy = bassGeom(stopY + dy, sF);
      return [gy.str[0] + dx, stopY + dy, gy.str[2] + dz];
    };
    const topAdj = Math.max(0, (stopY - 1.60) / 0.12) * 0.0005;
    const dz = -0.00405 + topAdj;
    const targets = [
      ptAt(0.022, 0, dz),
      ptAt(0.002, -0.006, -0.0255),
      ptAt(-0.018, -0.004, -0.0275),
      ptAt(-0.036, 0.000, -0.0275),
    ];
    const thTgt = lerp([g.fb[0] + 0.022 + pivot * 0.009, stopY + 0.008, g.fb[2] + FB_R - 0.002 - pivot * 0.012], ptAt(0.058, 0.010, -0.014), w);
    if (w > 0 && w < 1) thTgt[0] += 0.030 * Math.sin(Math.PI * w); // round the edge of the neck
    const fingers = targets.map((pt, i) => {
      const r = solveFingerFull(hpt(HARP_ROOT[i]), pt, HARP_FL[i], hint, 22);
      return { points: r.points, angles: r.angles, error: r.error, target: pt, radii: HARP_FR_M[i] };
    });
    const [tx, tz] = mix('thumb'), thR = solveFingerFull(hpt(HARP_ROOT[4]), thTgt, HARP_TL, unit(add(mul(X, tx), mul(Z, tz))), 22);
    return { model: 'bass-lh', wrist, palmPos: hpt([0, 0.035, 0]), basis, fingers, thumb: thR.points, thumbInfo: thR };
  }
  // The bow, held like a cello bow: the hair crosses the strings 12 cm above the bridge.
  const BASS_BOW = { length: 0.68, stick: 0.020, hair: 0.0006, slant: 0.17, along: unit([-0.02, 1.10, 0.135]) };
  BASS_BOW.points = [0, 1, 2, 3].map(s => bassGeom(0.80, s).str);
  BASS_BOW.across = unit(sub([1, 0, 0], mul(BASS_BOW.along, BASS_BOW.along[0]))); BASS_BOW.out = unit(cross(BASS_BOW.along, BASS_BOW.across)); // to the player's left; to the audience
  BASS_BOW.levels = window.Kin.bowLevels(BASS_BOW.points.map(p => [dot(p, BASS_BOW.across), dot(p, BASS_BOW.out)]));
  function bassBow(level, f) { // f: the fraction of the bow on the frog side of the strings
    const B = BASS_BOW, { axis, up, contact } = window.Kin.hairLine(B.points, B.points.map(() => BASS_STRING_R), B.across, B.out, B.levels, level, B.hair);
    const dir = sub(mul(axis, Math.cos(B.slant)), mul(B.along, Math.sin(B.slant))); // the frog a little higher than the tip
    const frog = sub(contact, mul(dir, f * B.length)), tip = add(contact, mul(dir, (1 - f) * B.length));
    return { axis: dir, up, contact, frog, tip, string: level, stickFrog: add(frog, mul(up, B.stick)), stickTip: add(tip, mul(up, B.stick)) };
  }
  function drawBassBow(R, { axis, up, frog, tip, stickFrog, stickTip }) {
    R.bone(stickFrog, stickTip, 0.006, rosewood);
    R.oriented('box', lerp(frog, tip, 0.5), [BASS_BOW.length, 0.011, BASS_BOW.hair], ivory, 0, axis, unit(cross(up, axis)), up);
    window.BowHand.drawFrog(R, window.BowHand.frog('cello', stickFrog, axis, up), ebony, [.7, .7, .72]);
  }
  // The player's upper body turns the right shoulder towards the strings; the shoulder joints
  // reach a few centimetres in front of it, as shoulder blades allow, and no further.
  const BASS_BODY = { at: [-0.04, 1.18, 0.03], lean: -0.06, yaw: -0.28 };
  const bassShoulder = (side, forward) => { // side +1 left, -1 right
    const { at, lean, yaw } = BASS_BODY, x = side * 0.160, y = 0.185;
    return [at[0] + x * Math.cos(yaw), at[1] + y, at[2] + y * Math.sin(lean) - x * Math.sin(yaw) - forward];
  };
  function bassArms({ handL, handR, stopY, technique }) {
    const pizz = technique === 'pizz', w = bassHigh(stopY), lean = smooth(clamp((1.27 - stopY) / 0.13, 0, 1)); // the shoulder follows the hand down the string
    return {
      armL: solveArm2(add(bassShoulder(1, 0.040), [0.020, 0.020 + 0.030 * lean, -0.055 * lean]), handL.wrist, 0.285, 0.265, lerp([0.932, -0.347, -0.103], [0.394, 0.919, 0], w)),
      armR: solveArm2(bassShoulder(-1, 0.035), handR.wrist, 0.305, 0.285, pizz ? [-0.96, -0.10, 0.10] : [-0.96, -0.25, 0.08]),
    };
  }
  // 5-digit right hand jazz pizzicato grip (thumb anchored beside -X fingerboard edge, alternating I/M pluck).
  function buildBassPizzRightHand(strF, w0, w1) {
    const sF = clamp(strF >= 0 ? strF : 1, 0, 3);
    const vx = (sF - 1.5) * 0.018;
    const g0 = bassGeom(1.021, sF), g1 = bassGeom(1.000, sF), gTh = bassGeom(1.041, sF);
    const Y = unit([0.95, -0.16, -0.27]);
    const X = unit(sub([0.06, 0.995, -0.05], mul(Y, dot([0.06, 0.995, -0.05], Y))));
    let Z = unit(cross(X, Y));
    if (dot(cross(X, Y), Z) < 0) Z = mul(Z, -1);
    const basis = [X, Y, Z];
    const wrist = [0.088 + vx * 0.42, 1.003, -0.380];
    const hpt = p => add(wrist, add(mul(X, p[0]), add(mul(Y, p[1]), mul(Z, p[2]))));
    const hint = unit(add(mul(Y, 0.65), mul(Z, 0.76)));
    const targets = [
      [g0.str[0], 1.021, g0.str[2] - 0.020 + (0.020 - 0.0044) * w0],
      [g1.str[0], 1.000, g1.str[2] - 0.020 + (0.020 - 0.0050 + (sF / 3) * 0.0006) * w1],
      hpt([-0.024, 0.088, -0.022]),
      hpt([-0.038, 0.080, -0.018]),
    ];
    const fingers = targets.map((pt, i) => {
      const r = solveFingerFull(hpt(HARP_ROOT[i]), pt, HARP_FL[i], hint, 22);
      return { points: r.points, angles: r.angles, error: r.error, radii: HARP_FR_M[i] };
    });
    const thRad = FB_R + 0.0054;
    const thTgt = [gTh.fb[0] - thRad * 0.82, 1.041, gTh.fb[2] - thRad * 0.57];
    const thR = solveFingerFull(hpt(HARP_ROOT[4]), thTgt, HARP_TL, unit(add(mul(X, 0.55), mul(Z, 0.83))), 22);
    return {
      model: 'bass-pizz-rh', wrist, palmPos: hpt([0, 0.035, 0]), basis, fingers,
      thumb: thR.points, thumbInfo: thR, pluckTarget: w1 > w0 ? targets[1] : targets[0], thumbAnchor: thTgt,
    };
  }
  // ---- Harp: strings, placements of the hands, plucking fingers ----
  const HARP_Z = 0.07; // the harp stands this much nearer than its own origin
  function harpString(i) {
    const u = (i + 1) / 33, bow = Math.sin(u * Math.PI) * 0.14;
    return { top: [-0.04, 1.78 * (1 - u) + 1.32 * u - bow, -0.80 + u * 0.68 + HARP_Z], bot: [-0.04, 0.16 + u * 1.12, -0.70 + u * 0.56 + HARP_Z] };
  }
  const harpIndex = p => clamp((p - 36) / 1.75, 0, 31);
  const harpAt = (p, y) => { const s = harpString(harpIndex(p)), k = (y - s.bot[1]) / (s.top[1] - s.bot[1]); return [-0.04, y, s.bot[2] + (s.top[2] - s.bot[2]) * k]; };
  const SLOT_Y = [0.040, 0.014, -0.010, -0.032]; // thumb, index, middle, ring finger above the middle of the hand
  const HARP_EASE = [0.045, 0.005, -0.015, -0.035], HARP_SLOTS = { 2: [[0, 2], [0, 1], [1, 2], [0, 3]], 3: [[0, 1, 2], [0, 2, 3], [0, 1, 3], [1, 2, 3]], 4: [[0, 1, 2, 3]] };
  /* Fingers are placed on the strings of a chord or figure together; the hand moves only between placements. */
  function planHarp(notes) {
    const hands = { L: [], R: [] };
    const joined = (g, n) => { // the placement g with n added, if one hand can hold it
      if (!g || n.t0 - g.end >= 1.0) return null;
      const span = [...new Set([...g.pitches, n.pitch])].sort((a, b) => b - a); if (span.length > 4 || span[0] - span[span.length - 1] > 12) return null;
      const loose = n.t0 - g.end < 0.12 ? 1.15 : 1, easy = span.length === 1 || HARP_SLOTS[span.length].some(c => c.every((q, i) => !i || span[i - 1] - span[i] <= (c[i - 1] ? 4.6 * (q - c[i - 1]) : 7.5 + 2 * (q - 1)) * loose)); // thumb and index open widest
      return easy || n.t0 - g.end < 0.08 ? span : null;
    };
    const mean = g => g.pitches.reduce((a, b) => a + b) / g.pitches.length;
    for (const n of notes) {
      // Left below, right above; a run passes from hand to hand instead of chasing one hand along.
      const cost = id => {
        const g = hands[id][hands[id].length - 1], o = hands[id === 'L' ? 'R' : 'L'], other = o[o.length - 1], sign = id === 'L' ? 1 : -1;
        let c = Math.max(0, (n.pitch - 59.5) * sign) * 0.16;
        if (g && !joined(g, n)) c += Math.min(60, (Math.abs(n.pitch - mean(g)) * 0.014 / Math.max(0.04, n.t0 - g.end) / 0.8) ** 2) + 0.4;
        if (other && n.t0 - other.end < 0.8) c += Math.max(0, (n.pitch - mean(other)) * sign + 3) * 0.12;
        return c;
      };
      const list = hands[cost('L') <= cost('R') ? 'L' : 'R'], g = list[list.length - 1], span = joined(g, n);
      if (span) { g.pitches = span; g.end = n.t0; g.notes.push(n); } else list.push({ t: n.t0, end: n.t0, pitches: [n.pitch], notes: [n] });
    }
    // one hand cannot be in two places: the smaller group of such a chord goes without fingers
    for (const id in hands) for (let i = 1; i < hands[id].length; i++) {
      const a = hands[id][i - 1], b = hands[id][i];
      if (b.t - a.t < 0.02) { hands[id].splice(a.pitches.length < b.pitches.length ? i - 1 : i, 1); i--; }
    }
    for (const id in hands) for (const [i, g] of hands[id].entries()) {
      const k = g.pitches.length, mid = g.pitches.reduce((a, b) => a + b) / k;
      const s = harpString(harpIndex(mid)); g.y = clamp(s.bot[1] + (s.top[1] - s.bot[1]) * 0.44, 0.86, 1.20);
      const zs = g.pitches.map(p => harpAt(p, g.y)[2]), misfit = c => { const d = c.map((q, i) => zs[i] - HARP_EASE[q]), m = d.reduce((a, b) => a + b) / d.length; return d.reduce((a, b) => a + (b - m) ** 2, 0); };
      // a lone note above both neighbours is the thumb's, one below them the ring finger's: a shorter way for the arm
      const from = hands[id][i - 1], next = hands[id][i + 1], d = from && next && next.t - from.end < 0.4 ? [mid - mean(from), mid - mean(next)] : [0, 0], lone = Math.min(...d) > 5 ? 0 : Math.max(...d) < -5 ? 3 : 1;
      const slots = k === 1 ? [lone] : HARP_SLOTS[k].reduce((a, b) => (misfit(b) < misfit(a) - 1e-6 ? b : a)); // the fingers that lie nearest
      const own = slots.map((q, i) => [q, harpAt(g.pitches[i], g.y + SLOT_Y[q])[2]]);
      g.z = [0, 1, 2, 3].map(q => { // free fingers rest on the neighbouring strings
        const hit = own.find(o => o[0] === q); if (hit) return hit[1];
        const up = own.filter(o => o[0] < q).pop(), down = own.find(o => o[0] > q);
        if (up && down) return Math.min(up[1] - 0.012 * (q - up[0]), down[1] + 0.017 * (down[0] - q));
        return up ? up[1] - (q - up[0]) * 0.017 - (up[0] ? 0 : 0.012) : down[1] + (down[0] - q) * (q ? 0.017 : 0.028);
      });
      const reach = -0.545; g.z = g.z.map(z => Math.max(z, reach + (z - Math.min(...g.z))));
      g.fit = harpFit(g.z);
      g.plucks = [[], [], [], []]; for (const n of g.notes) g.plucks[slots[g.pitches.indexOf(n.pitch)]].push(n.t0);
    }
    return hands;
  }
  // The hand on a placement, for the left (the right is its mirror image); fits are offsets of the wrist and a rotation.
  const HARP_HAND = { at: [0.085, -0.010, 0.082], Y: [-0.36, 0.02, -0.93], X: [-0.22, 0.95, 0.17], pluck: [0.018, 0.004], little: [0.018, -0.020, 0.030], thumb: [0.88, 0.48] };
  function harpPose(fit, side, wrist0) {
    const rv = fit.slice(3), a = Math.hypot(...rv), spin = v => { const q = a > 1e-6 ? rotAxis(v, mul(rv, 1 / a), a) : v; return [side * q[0], q[1], q[2]]; };
    const Y = unit(spin(HARP_HAND.Y)), X0 = spin(HARP_HAND.X), X = unit(sub(X0, mul(Y, dot(X0, Y)))), Z = mul(cross(X, Y), -side);
    const wrist = add(wrist0, [side * (HARP_HAND.at[0] + fit[0]), HARP_HAND.at[1] + fit[1], HARP_HAND.at[2] + fit[2]]);
    return { X, Y, Z, wrist, hpt: p => add(wrist, add(mul(X, p[0]), add(mul(Y, p[1]), mul(Z, p[2])))) };
  }
  const harpFits = new Map();
  /* How the hand sits for a chord: the wrist and its turn that let every finger reach its string gently curved,
   * neither bent back at the knuckle nor folded up nor bent quite unlike its neighbours. */
  function harpFit(z) {
    const mid = (z[0] + z[1] + z[2] + z[3]) / 4, rel = z.map(v => Math.round((v - mid) * 400) / 400), key = rel.join(); if (harpFits.has(key)) return harpFits.get(key);
    const tips = rel.map((v, q) => [0.0075, SLOT_Y[q], v]); tips.push(add(tips[3], HARP_HAND.little));
    const over = (v, m) => Math.max(0, v - m) ** 2;
    const cost = fit => {
      const { X, Y, Z, hpt } = harpPose(fit, 1, [0, 0, 0]); let c = 0; const rise = [];
      for (let i = 0; i < 4; i++) {
        const base = hpt(HARP_ROOT[i]), tip = tips[i + 1], v = sub(tip, base), f = solveFingerFull(base, tip, HARP_FL[i], Z, 10), a = Math.asin(clamp(dot(unit(sub(f.points[1], base)), Z), -1, 1)) * 57.3; rise.push(a);
        c += (f.error * 4000) ** 2 + over(a, 4) * 0.3 + over(-a, 32) * 0.05 + over(26, dot(v, Y) * 1000) * 0.3 + over(Math.abs(dot(v, X)), dot(v, Y) * 0.8) * 3e5;
      }
      for (let i = 0; i < 4; i++) { const o = rise.filter((_, k) => k !== i); c += over(Math.max(Math.min(...o) - rise[i], rise[i] - Math.max(...o)), 26) * 0.15; }
      const base = hpt(HARP_ROOT[4]), t = solveFingerFull(base, tips[0], HARP_TL, unit(add(mul(X, HARP_HAND.thumb[0]), mul(Z, HARP_HAND.thumb[1]))), 10), up = Math.asin(clamp(dot(unit(sub(t.points[1], base)), Z), -1, 1)) * 57.3;
      c += (t.error * 4000) ** 2 + over(up, 5) * 0.2 + over(-up, 35) * 0.05 + over(0.2, t.angles[1]) * 200;
      return c + (fit[3] ** 2 + fit[4] ** 2 + fit[5] ** 2) * 12 + over(Math.abs(fit[3]), 0.3) * 80 + over(0.055, HARP_HAND.at[0] + fit[0]) * 1e6;
    };
    let fit = [0, 0, 0, 0, 0, 0], best = cost(fit), step = 1; const SIZE = [0.014, 0.014, 0.014, 0.2, 0.2, 0.2];
    for (let k = 0; k < 40 && step > 0.06; k++) {
      let better = false;
      for (let i = 0; i < 6; i++) for (const d of [step, -step]) { const next = fit.map((v, j) => (j === i ? v + d * SIZE[i] : v)), c = cost(next); if (c < best - 1e-4) { best = c; fit = next; better = true; break; } }
      if (!better) step *= 0.5;
    }
    harpFits.set(key, fit); return fit;
  }
  function harpHandAt(list, t, isRight) {
    const side = isRight ? -1 : 1, rest = { y: 1.02, z: [-0.30, -0.328, -0.345, -0.362], fit: [0, 0, 0, 0, 0, 0], plucks: [[], [], [], []] };
    let i = 0; while (i < list.length && list[i].t <= t) i++;
    // between two placements the hand leaves after its last string and settles before the next
    let a = list[i - 1] || list[0] || rest, b = list[i] || a, u = 0, w = 0; // u: fingers, w: arm
    if (a !== b) { const from = a.end + 0.05, to = b.t - Math.min(0.05, (b.t - a.end) * 0.2), dist = Math.hypot(a.y - b.y, a.z[1] - b.z[1]), T = Math.min(to - from, 0.35 + dist * 1.5); u = T > 0 ? smooth((t - (from + (to - from - T) * 0.6)) / T) : t > to ? 1 : 0;
      const W = Math.min(b.t - a.t, Math.max(T, 0.16 + dist * 1.3)); const x = clamp((t - Math.max(to, a.t + W) + W) / W, 0, 1); w = W < 0.12 ? smooth(x) * 0.6 + x * 0.4 : smooth(x); } // a hurried arm moves evenly
    const lift = Math.sin(Math.PI * u) * 0.022, y = a.y + (b.y - a.y) * w, z = a.z.map((v, q) => v + (b.z[q] - v) * u), mid = g => (g.z[0] + g.z[1] + g.z[2] + g.z[3]) / 4, cz = mid(a) + (mid(b) - mid(a)) * w;
    const away = [0, 1, 2, 3].map(q => { let w = 0; for (const g of [a, b]) for (const n of g.plucks[q]) { const d = t - n; if (d >= 0 && d < 0.55) w = Math.max(w, (d < 0.05 ? smooth(d / 0.05) : 1 - smooth((d - 0.05) / 0.50)) * (g === b && g !== a ? 1 : 1 - u)); } return w; });
    // wherever the arm still is, a finger stays within its own reach of the hand
    const own = (g, q) => g.z[q] - mid(g), at = [0, 1, 2, 3].map(q => { const rel = own(a, q) + (own(b, q) - own(a, q)) * u; return cz + clamp(z[q] - cz, rel - 0.005, rel + 0.005); });
    const W = HARP_HAND, fit = a.fit.map((v, k) => v + (b.fit[k] - v) * w), pose = harpPose(fit, side, [-0.04 + side * lift, y, cz]), { X, Y, Z } = pose;
    let wrist = pose.wrist; const hpt = p => add(wrist, add(mul(X, p[0]), add(mul(Y, p[1]), mul(Z, p[2]))));
    // pad on the string; plucking closes the finger into the palm, the thumb over the index
    const target = q => [-0.04 + side * (0.0075 + lift + away[q] * (q ? W.pluck[0] : 0.012)), y + SLOT_Y[q] + (q ? -0.004 : 0.006) * away[q], at[q] + away[q] * (q ? W.pluck[1] : -0.014)];
    const tips = [target(1), target(2), target(3), add(target(3), [side * W.little[0], W.little[1], W.little[2]])]; // the little finger does not play
    const reach = () => tips.map((p, q) => ({ ...solveFingerFull(hpt(HARP_ROOT[q]), p, HARP_FL[q], Z, 20), target: p, radii: HARP_FR_F[q] }));
    let fingers = reach();
    for (let k = 0; k < 4; k++) { const up = WH.backBend(fingers, Z); if (up < 2e-4) break; wrist = add(wrist, mul(Z, up)); fingers = reach(); } // out of the back of the hand
    const thumbInfo = { ...solveFingerFull(hpt(HARP_ROOT[4]), target(0), HARP_TL, unit(add(mul(X, W.thumb[0]), mul(Z, W.thumb[1]))), 20), target: target(0) };
    return { model: 'harp', wrist, palmPos: hpt([0, 0.035, 0]), basis: [X, Y, Z], fingers, thumb: thumbInfo.points, thumbInfo };
  }

  /* Which string for each bass note: open strings and near positions rather than leaps. */
  const bassY = semi => clamp(1.74 - 1.06 * (1 - Math.pow(2, -semi / 12)), 1.12, 1.72);
  function fingerBass(notes) {
    const OPEN = [28, 33, 38, 43]; let beam = [{ cost: 0, y: 1.60, t: -2, s: 1, prev: null }];
    for (const n of notes) {
      const next = [];
      for (const b of beam) for (let s = 0; s < 4; s++) {
        const semi = Math.max(0, n.pitch - OPEN[s]); if (n.pitch < OPEN[s] && s > 0 || semi > 14 && s < 3) continue;
        const open = semi === 0, y = open ? b.y : bassY(semi), gap = Math.max(0.05, n.t0 - b.t);
        next.push({ cost: b.cost + (Math.abs(y - b.y) / gap / 0.55) ** 2 + semi * 0.012 + Math.max(0, semi - 7) * 0.10 + (s !== b.s ? 0.04 : 0), y, t: n.t0, s, semi, prev: b });
      }
      next.sort((a, b) => a.cost - b.cost); beam = next.slice(0, 16);
    }
    let b = beam[0]; for (let i = notes.length - 1; i >= 0; i--, b = b.prev) { notes[i].string = b.s; notes[i].semi = b.semi; notes[i].handY = b.y; }
  }

  // ---- PLAN ----
  function plan(kind, song) {
    const notes = song.notes.map((n, i) => ({ i, t0: n[0], dur: n[1], t1: n[0] + n[1], pitch: n[2], vel: n[3] }));
    // For Double Bass: assign alternating down-bow / up-bow strokes per note
    const seq = [];
    if (kind === 'bass') {
      fingerBass(notes);
      let prevEnd = null, prevFrac = 0.50, dir = 1;
      for (let i = 0; i < notes.length; i++) {
        const nt = notes[i];
        const longRest = prevEnd != null && nt.t0 - prevEnd >= 0.9;
        dir = (i === 0 || longRest) ? 1 : -dir;
        const travel = clamp(0.03 + 0.56 * Math.sqrt(Math.min(nt.dur / 1.8, 1)), 0.08, 0.50);
        const from = longRest ? 0.50 : prevFrac;
        const to = clamp(from + dir * travel, 0.45, 0.90);
        nt.bowFrom = from; nt.bowTo = to; nt.dir = dir;
        prevEnd = nt.t1; prevFrac = to;
        if (!seq.length || nt.t0 - seq[seq.length - 1].t0 >= 0.005) seq.push({ ...nt, seqIdx: seq.length });
        else if (nt.pitch < seq[seq.length - 1].pitch) seq[seq.length - 1] = { ...nt, seqIdx: seq[seq.length - 1].seqIdx };
      }
    }
    if (kind === 'percussion') return planPercussion(song, notes);
    if (kind === 'harp') return { kind, song, notes, seq, harp: planHarp(notes), duration: song.duration, technique: 'harp' };
    return { kind, song, notes, seq, duration: song.duration, percKind: song.percKind || 'marimba', technique: song.technique || 'arco' };
  }

  // ---- Marimba and timpani: where things are and which hand plays what ----
  const isSharp = p => [1, 3, 6, 8, 10].includes(p % 12);
  const barPos = p => [clamp(((66 - p) / 28) * 0.74, -0.76, 0.76), isSharp(p) ? 0.926 : 0.90, isSharp(p) ? -0.60 : -0.42];
  const TIMPANI = [
    { x:  0.64, z: -0.34, r: 0.28, p: 41 }, // F2 (32")
    { x:  0.22, z: -0.58, r: 0.26, p: 45 }, // A2 (29")
    { x: -0.22, z: -0.58, r: 0.24, p: 48 }, // C3 (26")
    { x: -0.64, z: -0.34, r: 0.22, p: 53 }, // F3 (23")
  ];
  const drumFor = p => TIMPANI.reduce((best, d) => (Math.abs(d.p - p) < Math.abs(best.p - p) ? d : best), TIMPANI[0]);
  const MALLET = { marimba: { head: 0.0165, reach: 0.285, length: 0.415 }, timpani: { head: 0.0200, reach: 0.260, length: 0.385 } };
  const PERC_BODY = 0.205; // the player's shoulders over the feet, metres behind the instrument's origin
  function planPercussion(song, notes) {
    const timp = song.percKind === 'timpani', m = timp ? MALLET.timpani : MALLET.marimba;
    const spot = (pitch, hand) => {
      if (timp) { // a hand's breadth in from the rim nearest the player, the hands side by side
        const d = drumFor(pitch), n = Math.hypot(d.x, 0.55 + d.z * -1), to = [-d.x / n, (0.55 - d.z) / n], q = d.r * 0.62, w = hand === 'LH' ? 0.045 : -0.045;
        return [d.x + to[0] * q + to[1] * w, 0.867 + m.head, d.z + to[1] * q - to[0] * w];
      }
      const b = barPos(pitch); // near the middle of a natural, the player's end of a sharp
      return [b[0], b[1] + 0.009 + m.head, b[2] + (isSharp(pitch) ? 0.055 : 0.030)];
    };
    // The feet follow the music along the keyboard, slowly.
    const steps = (points, share) => {
      const count = Math.ceil(song.duration / 0.1) + 20, want = []; let sum = 0, weight = 1, a = 0;
      for (let k = 0; k < count; k++) { while (a < points.length && points[a][0] <= k * 0.1 + 0.6) { sum += points[a][1] - sum * 0.10; weight += 1 - weight * 0.10; a++; } want.push(clamp(sum / Math.max(1, weight) * share, -0.45, 0.45)); }
      const soft = arr => { const o = arr.slice(); for (const [from, to, d] of [[1, count, 1], [count - 2, -1, -1]]) for (let k = from; k !== to; k += d) o[k] = o[k - d] + (o[k] - o[k - d]) * 0.14; return o; };
      return soft(soft(want));
    };
    const strokes = [];
    for (const n of notes) { // long timpani notes are rolls
      const beats = timp && n.dur > 0.7 ? Math.floor(n.dur / 0.095) : 1;
      for (let k = 0; k < beats; k++) strokes.push({ t: n.t0 + k * n.dur / beats, pitch: n.pitch, v: (n.vel / 127) * (k ? 0.45 : 1), at: h => spot(n.pitch, h) });
    }
    strokes.sort((a, b) => a.t - b.t || a.pitch - b.pitch);
    const y = 0.90 + m.head, rest = { RH: [-0.17, y, timp ? -0.42 : -0.36], LH: [0.17, y, timp ? -0.42 : -0.36] };
    if (!timp) {
      const home = x => [x, y + 0.004, -0.385], pairs = { RH: [home(-0.20), home(-0.075)], LH: [home(0.20), home(0.075)] };
      const list = strokes.map(s => ({ t: s.t, p: s.at('RH'), v: s.v })), hands = window.StickHands.assignPairs(list, pairs, home);
      return { kind: 'percussion', song, notes, seq: [], pairs, hands, step: steps(list.map(s => [s.t, s.p[0]]), 0.9), duration: song.duration, percKind: 'marimba', technique: 'mallets' };
    }
    const who = window.StickHands.assign(strokes, rest), hands = { RH: [], LH: [] };
    strokes.forEach((s, i) => { hands[who[i]].push({ t: s.t, p: s.at(who[i]), v: s.v, pitch: s.pitch }); });
    for (const h in hands) hands[h] = window.StickHands.playable(hands[h]);
    return { kind: 'percussion', song, notes, seq: [], hands, rest, step: steps(strokes.map((q, i) => [q.t, q.at(who[i])[0]]), 0.35), duration: song.duration, percKind: song.percKind || 'marimba', technique: 'mallets' };
  }
  function percussionAt(P, t) {
    const SH = window.StickHands, timp = P.percKind === 'timpani', m = timp ? MALLET.timpani : MALLET.marimba;
    const k = clamp(t * 10, 0, P.step.length - 1), i = Math.floor(k), x = P.step[i] + ((P.step[i + 1] ?? P.step[i]) - P.step[i]) * (k - i);
    const side = right => {
      const s = right ? -1 : 1, id = right ? 'RH' : 'LH';
      if (P.pairs) {
        const q = SH.pairPath(P.hands[id], t, P.pairs[id].map(p => add(p, [x, 0, 0])));
        return SH.holdPair(right, q.map(m => m.p), q.map(m => m.lift), [x + s * 0.182, 1.385, PERC_BODY - 0.025], [x + s * 0.258, 1.125, PERC_BODY - 0.005]);
      }
      const q = SH.path(P.hands[id], t, add(P.rest[id], [x, 0, 0]), timp ? 0.17 : 0.13);
      const shoulder = [x + s * 0.182, 1.385, PERC_BODY - 0.025], elbow = [x + s * 0.258, 1.125, PERC_BODY - 0.005];
      return { ...SH.hold(right, q.p, q.lift, shoulder, elbow, { reach: m.reach, length: m.length, radius: 0.0044, slope: 0.17 }), lift: q.lift };
    };
    const L = side(false), R = side(true), sticks = [L, R].flatMap(h => h.sticks || [h.stick]), look = mul(sticks.map(m => m.tip).reduce(add), 1 / sticks.length);
    return { handL: L.hand, handR: R.hand, armL: L.arm, armR: R.arm, sticks, bodyX: x, look,
      cameraSubjects: { left: L.hand.palmPos, right: R.hand.palmPos, mallets: look } };
  }

  function stateAt(P, t) {
    const tc = Number.isFinite(t) ? t : 0;
    const active = P.notes.filter(n => tc >= n.t0 && tc <= n.t1);
    let last = P.notes[0] || null;
    for (const n of P.notes) { if (n.t0 <= tc) last = n; else break; }
    const st = { kind: P.kind, percKind: P.percKind, technique: P.technique || 'arco', time: tc, active, last, notes: P.notes };
    if (P.kind === 'harp') {
      st.handL = harpHandAt(P.harp.L, tc, false); st.handR = harpHandAt(P.harp.R, tc, true);
      st.cameraSubjects = { left: st.handL.palmPos, right: st.handR.palmPos, hands: lerp(st.handL.palmPos, st.handR.palmPos, 0.5) };
    }
    if (P.kind === 'percussion') Object.assign(st, percussionAt(P, tc));
    if (P.kind === 'bass') {
      const seq = (P.seq && P.seq.length) ? P.seq : P.notes;
      let lo = 0, hi = seq.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (seq[m].t0 <= tc + 1e-7) lo = m + 1; else hi = m; }
      const prev = lo > 0 ? seq[lo - 1] : null;
      const next = lo < seq.length ? seq[lo] : null;
      const nt = (prev && tc <= prev.t1) ? prev : (active[0] || prev || next);
      st.leadNote = nt;
      const baseY = n => n?.handY ?? 1.60;
      const yFrom = baseY(prev || next);
      const yTo = baseY(next || prev);
      const sFrom = prev ? (prev.string ?? 1) : (next?.string ?? 1);
      const sTo = next ? (next.string ?? 1) : sFrom;
      let shiftU = 0;
      if (prev && next) {
        const gap = Math.max(0.02, next.t0 - prev.t0);
        const shiftWin = Math.min(gap * 0.78, 0.10 + Math.abs(yTo - yFrom) * 1.1 + 0.02 * Math.abs(sTo - sFrom)); // a long shift starts early
        if (tc >= next.t0 - shiftWin) shiftU = smooth(clamp((tc - (next.t0 - shiftWin)) / shiftWin, 0, 1));
      }
      const vibEnv = prev && prev.dur >= 0.4 && (prev.semi || 0) > 0
        ? smooth(clamp((tc - prev.t0) / 0.06, 0, 1)) * smooth(clamp((prev.t1 - tc) / 0.06, 0, 1)) * (1 - shiftU)
        : 0;
      const vib = Math.sin(tc * Math.PI * 2 * 4.6) * 0.009 * vibEnv;
      const stopY = clamp(yFrom + (yTo - yFrom) * shiftU + vib, 1.12, 1.72);
      const strF = sFrom + (sTo - sFrom) * shiftU;
      st.stopY = stopY;
      st.strF = strF;
      st.handL = buildBassLeftHand(stopY, strF);
      if (st.technique === 'pizz') {
        let w0 = 0, w1 = 0;
        const loScan = Math.max(0, lo - 4), hiScan = Math.min(seq.length - 1, lo + 3);
        for (let idx = loScan; idx <= hiScan; idx++) {
          const n = seq[idx];
          if (tc >= n.t0 - 0.08 && tc <= n.t0 + 0.12) {
            const w = tc < n.t0
              ? smooth(clamp(1 - (n.t0 - tc) / 0.08, 0, 1))
              : Math.pow(clamp(1 - (tc - n.t0) / 0.12, 0, 1), 2.5);
            if (((n.seqIdx ?? n.i) & 1) === 0) w0 = Math.max(w0, w);
            else w1 = Math.max(w1, w);
          }
        }
        st.w0 = w0;
        st.w1 = w1;
        st.handR = buildBassPizzRightHand(strF, w0, w1);
      } else {
        const u = nt ? clamp((tc - nt.t0) / Math.max(0.04, nt.dur), 0, 1) : 0.45;
        const bowF = nt ? nt.bowFrom + (nt.bowTo - nt.bowFrom) * u : 0.45;
        // The bow changes level just before the note, whatever the left hand does.
        let level = prev ? prev.string : next ? next.string : 1;
        if (prev && next && next.string !== prev.string) { const w = Math.min(0.10 + 0.10 * Math.abs(next.string - prev.string), (next.t0 - prev.t0) * 0.92); level += (next.string - level) * smooth(clamp((tc - next.t0 + w) / w, 0, 1)); }
        st.bow = bassBow(level, bowF);
        st.handR = window.BowHand.create('cello', st.bow.stickFrog, st.bow.axis, st.bow.up);
      }
      Object.assign(st, bassArms(st));
      st.cameraSubjects = {
        left: st.handL.palmPos,
        right: st.handR.palmPos,
        pizz: [0.19, 1.01, -0.35],
        body: [0.20, 0.88, -0.22],
      };
    }
    return st;
  }

  // ---- 1. CONCERT GRAND HARP ----
  function drawHarp(R, S) {
    const gown = [.085, .042, .088];
    // Harp sits directly in front of the seated female harpist, angled slightly toward right shoulder
    const pillarBot = [-0.04, 0.08, -0.78 + HARP_Z], pillarTop = [-0.04, 1.82, -0.82 + HARP_Z];
    const baseBack = [-0.04, 0.10, -0.14 + HARP_Z], neckBack = [-0.04, 1.32, -0.10 + HARP_Z];
    // Pedestal + 7 brass pedals
    R.box([-0.04, 0.05, -0.505 + HARP_Z], [0.23, 0.10, 0.63], gold, 0.6);
    for (let i = -3; i <= 3; i++) R.box([-0.04 + i * 0.030, 0.06, -0.17 + HARP_Z], [0.020, 0.012, 0.075], goldBright, 0.85);
    // Fluted golden pillar + crown
    R.segment(pillarBot, pillarTop, 0.036, gold, 'column', 0.8);
    R.ball(pillarTop, [.055, .070, .055], goldBright, 0.85);
    // Tapered spruce soundboard
    R.segment(baseBack, neckBack, 0.078, spruce, 'limb');
    R.segment(add(baseBack, [0, 0.02, -0.05]), add(neckBack, [0, 0.02, -0.03]), 0.055, maple, 'limb');
    // Curved harmonic neck (arch from pillarTop to neckBack)
    const neckPts = [];
    for (let i = 0; i <= 12; i++) {
      const u = i / 12;
      const z = -0.82 + u * 0.72 + HARP_Z;
      const y = 1.80 * (1 - u) + 1.32 * u - Math.sin(u * Math.PI) * 0.14;
      neckPts.push([-0.04, y, z]);
      if (i > 0) R.segment(neckPts[i - 1], neckPts[i], 0.026, gold, 'bodyLimb', 0.8);
    }
    // 32 visible strings (diatonic C2..G6) with red C & blue F color coding + gold active pluck!
    const hotStrings = new Set(S.active.map(n => Math.round(harpIndex(n.pitch))));
    for (let i = 0; i < 32; i++) {
      const { top, bot } = harpString(i), pc = (36 + Math.round(i * 1.75)) % 12, hot = hotStrings.has(i);
      R.bone(bot, top, hot ? 0.0028 : 0.0014, hot ? goldBright : pc === 0 ? redStr : pc === 5 ? blueStr : ivory);
    }

    // Seated female harpist in concert gown with articulated 5-digit hands!
    R.box([0, 0.412, 0.24], [0.44, 0.045, 0.36], ebony);
    for (const sx of [-0.18, 0.18]) for (const sz of [0.10, 0.38]) R.segment([sx, 0.39, sz], [sx, 0, sz], 0.018, ebony);
    for (const s of [-1, 1]) {
      const hip = [s * 0.10, 0.52, 0.20], knee = [s * 0.235 - 0.03, 0.47, -0.10], ankle = [s * 0.235 - 0.03, 0.06, -0.08]; // either side of the soundboard
      window.Figure.lap(R, hip, knee, ankle, gown, true);
      R.piece('shoe', [s * 0.235 - 0.03, 0.032, -0.13], [.044, .030, .122], ebony, 0, Math.PI, 0);
    }
    const sway = Math.sin(S.time * 1.1) * 0.018;
    R.piece('torso', [sway * 0.5, 0.62, 0.20], [.122, .100, .096], gown);
    window.Figure.coat(R, [sway, 0.89, 0.16], [.164, .252, .114], gown, 0.10, 0, 0, { style: 'gown' });
    const headC = [0.045 + sway, 1.28, 0.09];
    window.Figure.neck(R, [sway, 1.12, 0.158], { pos: headC, pitch: 0.18, yaw: Math.PI - 0.08 }, { female: true, attire: gown, skin });
    drawHead(R, headC, 0.18, Math.PI - 0.08, true);

    const { handL, handR } = S;
    // the shoulders go a little way with a hand that reaches for the bass
    const go = H => clamp(-0.27 - H.wrist[2], 0, 0.20) * 0.55, shL = [0.162 + sway, 1.12, 0.12 - go(handL)], shR = [-0.162 + sway, 1.12, 0.12 - go(handR)];
    R.segment([0.075 + sway, 1.09, 0.13], shL, 0.045, gown, 'bodyLimb');
    R.segment([-0.075 + sway, 1.09, 0.13], shR, 0.045, gown, 'bodyLimb');
    const armL = solveArm2(shL, handL.wrist, 0.275, 0.255, [0.85, -0.45, 0.2]);
    const armR = solveArm2(shR, handR.wrist, 0.275, 0.255, [-0.85, -0.45, 0.2]);
    window.BowHand.sleeve(R, armL, handL, { suit: gown, skin, shirt: gown });
    window.BowHand.sleeve(R, armR, handR, { suit: gown, skin, shirt: gown });
    const skins = getSkinPair(harpSkins, R, HARP_TR_F);
    if (skins && R.dynamicMesh) {
      window.HandMesh.draw(R, 'harp-hand-0', skins[0], handL, skin);
      window.HandMesh.draw(R, 'harp-hand-1', skins[1], handR, skin);
    }
  }

  // ---- 2. UPRIGHT DOUBLE BASS ----
  // Body outline [height, half width]: lower bout, pointed C-bouts, upper bout, sloping shoulders.
  const BASS_OUTLINE = [[.300, .030], [.315, .135], [.36, .232], [.45, .305], [.55, .330], [.66, .303], [.735, .250], [.765, .212],
    [.80, .192], [.86, .190], [.92, .212], [.955, .258], [1.02, .268], [1.09, .258], [1.17, .214], [1.24, .146], [1.30, .072], [1.33, .030]];
  function bassHalfWidth(y) {
    const P = BASS_OUTLINE;
    let i = 0; while (i < P.length - 2 && y > P[i + 1][0]) i++;
    const slope = k => (P[Math.min(P.length - 1, k + 1)][1] - P[Math.max(0, k - 1)][1]) / (P[Math.min(P.length - 1, k + 1)][0] - P[Math.max(0, k - 1)][0]);
    const h = P[i + 1][0] - P[i][0], t = clamp((y - P[i][0]) / h, 0, 1), t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * P[i][1] + (t3 - 2 * t2 + t) * h * slope(i) + (-2 * t3 + 3 * t2) * P[i + 1][1] + (t3 - t2) * h * slope(i + 1);
  }
  // The body leans with the instrument; -Z is the carved top (towards the audience).
  const bassCentre = y => [.21 - .025 * (y - .55), y, -.24 + .077 * (y - .55)];
  const bassArch = (y, s) => Math.sqrt(Math.max(0, 1 - s * s)) * Math.sin(Math.PI * clamp((y - .28) / 1.07, 0, 1)) ** .5;
  // Point of the carved top (side -1) or back (side +1); s runs -1..1 across the width.
  function bassPlate(y, s, side, lift = 0) {
    const c = bassCentre(y), depth = side < 0 ? .092 + .040 * bassArch(y, s) : .082 + .024 * bassArch(y, s);
    return [c[0] + s * bassHalfWidth(y), y, c[2] + side * (depth + lift)];
  }
  const BASS_MESHES = (() => {
    const ys = Array.from({ length: 57 }, (_, i) => .30 + 1.03 * i / 56), across = 16;
    const surface = (rows, cols, at, flip) => {
      const V = Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => at(i, j)));
      const N = V.map((row, i) => row.map((v, j) => {
        const n = unit(cross(sub(V[Math.min(rows - 1, i + 1)][j], V[Math.max(0, i - 1)][j]), sub(row[Math.min(cols - 1, j + 1)], row[Math.max(0, j - 1)])));
        return flip ? n.map(x => -x) : n;
      }));
      const data = [];
      for (let i = 0; i < rows - 1; i++) for (let j = 0; j < cols - 1; j++)
        for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]) data.push(...V[a][b], ...N[a][b]);
      return data;
    };
    // Columns are denser towards the edges, where the arch turns down.
    const s = j => Math.sin((j / across - .5) * Math.PI);
    const top = surface(ys.length, across + 1, (i, j) => bassPlate(ys[i], s(j), -1), false);
    const back = surface(ys.length, across + 1, (i, j) => bassPlate(ys[i], s(j), 1), true);
    const ribs = [-1, 1].flatMap(x => surface(ys.length, 2, (i, j) => bassPlate(ys[i], x, j ? 1 : -1), x < 0));
    return { top: new Float32Array(top), back: new Float32Array(back.concat(ribs)) };
  })();
  function drawBassBody(R) {
    R.mesh?.(BASS_MESHES.top, [.58, .30, .10], undefined, 0.28);
    R.mesh?.(BASS_MESHES.back, maple, undefined, 0.24);
    const dark = [.07, .030, .014];
    // Purfling just inside both plate edges.
    for (const x of [-1, 1]) for (let i = 0; i < 44; i++) {
      const y = .325 + .975 * i / 44, y2 = .325 + .975 * (i + 1) / 44, s = v => x * (1 - .011 / Math.max(.03, bassHalfWidth(v)));
      R.bone(bassPlate(y, s(y), -1, .0012), bassPlate(y2, s(y2), -1, .0012), .0022, dark);
    }
    // f-holes: an S-curve with round eyes, following the arch.
    for (const x of [-1, 1]) {
      const path = Array.from({ length: 13 }, (_, i) => { const u = i / 12; return [.555 + .24 * u, x * (.150 - .085 * u + .022 * Math.sin(u * Math.PI * 2))]; });
      const at = ([y, dx]) => bassPlate(y, dx / bassHalfWidth(y), -1, .0015);
      for (let i = 0; i < 12; i++) R.bone(at(path[i]), at(path[i + 1]), .0042, dark);
      for (const p of [path[0], path[12]]) R.ball(at(p), [.010, .010, .003], dark);
    }
  }
  // Pegbox and scroll with worm gears; the frame follows the strings at the nut.
  let bassHead = null, bassBoard = null;
  function drawBassScroll(R) {
    const nut = [.18, 1.78, -.258], U = unit(sub(nut, [.20, .68, -.395])), W0 = [0, 0, -1], W = unit(sub(W0, mul(U, dot(W0, U))));
    let V = cross(W, U); if (V[0] > 0) V = mul(V, -1); // the E string is on the -x side
    bassHead ||= window.StringHeads.violin({ nut: [0, 1, 2, 3].map(i => (1.5 - i) * .0126), stringZ: .004, gauges: [.0017, .0015, .0013, .0011], size: 2.7, wide: 1.95, geared: true, wood: maple, silk: [.09, .10, .13] });
    window.StringHeads.draw(R, bassHead, { U, V, W, O: sub(nut, mul(W, .004)) });
    // Ebony fingerboard, falling away from the strings towards its end, on a maple neck.
    bassBoard ||= (() => {
      const half = x => .0226 - x * .0112, top = x => x * .009, back = x => -.052 - .006 * clamp(-x / .5, 0, 1), xs = Array.from({ length: 13 }, (_, i) => -.955 + i * .955 / 12), arc = (x, y) => top(x) - (y * y) / .14;
      const board = xs.map(x => { const h = half(x), y = [...Array(9)].map((_, i) => h * (i / 4 - 1)); return [...y.map(v => [v, arc(x, v)]), [h, arc(x, h) - .010], [-h, arc(x, h) - .010]]; });
      const xn = xs.filter(x => x > -.56), neck = xn.map(x => { const h = half(x) - .0005, z = arc(x, h) - .0098; return Array.from({ length: 17 }, (_, i) => { const a = Math.PI * i / 16; return [h * Math.cos(a), z + (back(x) - z) * Math.sin(a) ** .8]; }); });
      return { board: window.StringHeads.loft(xs, board), neck: window.StringHeads.loft(xn, neck) };
    })();
    if (R.mesh) { const F = { U, V, W, O: sub(nut, mul(W, .004)) }; R.mesh(bassBoard.board, ebony, F, .15); R.mesh(bassBoard.neck, maple, F, .22); }
  }
  function drawBass(R, S) {
    const isPizz = S.technique === 'pizz';
    // Towering upright contrabass (~1.95 m tall) leaning against bassist's left hip
    const base = [0.22, 0.02, -0.26];
    R.segment(base, [0.21, 0.31, -0.25], 0.008, [.78, .80, .82], 'column', .8); // endpin
    drawBassBody(R);
    // Bridge, tailpiece, ebony fingerboard, scroll
    R.box([0.20, 0.68, -0.37], [0.16, 0.02, 0.05], spruce);
    R.segment([0.21, 0.28, -0.35], [0.20, 0.62, -0.37], 0.028, ebony, 'limb');
    drawBassScroll(R);
    const lead = S.leadNote || S.active[0] || S.last;
    const activeStr = (lead && S.time >= lead.t0 && S.time <= lead.t1) ? lead.string : -1;
    const nt = lead;
    for (let i = 0; i < 4; i++) {
      const vx = (i - 1.5) * 0.018;
      const hot = i === activeStr;
      if (isPizz) {
        const pTail = [0.20 + vx, 0.32, -0.365];
        const pBr = bassBridge(i);
        const pTop = [0.18 + vx * 0.7, 1.78, -0.260];
        const dtStr = nt ? S.time - nt.t0 : 99;
        const col = hot ? goldBright : [.76, .78, .80];
        const rad = hot ? 0.0038 : 0.0024;
        R.segment(pTail, pBr, rad, col, 'limb');
        const vibAmp = (hot && dtStr >= 0 && dtStr <= 0.25) ? 0.0085 * Math.exp(-dtStr / 0.08) * Math.sin(dtStr * 95) : 0;
        if (Math.abs(vibAmp) > 0.0002) {
          const gp = bassGeom(1.005, i).str;
          const pPluck = [gp[0] + vibAmp, 1.005, gp[2]];
          R.segment(pBr, pPluck, rad, col, 'limb');
          R.segment(pPluck, pTop, rad, col, 'limb');
        } else {
          R.segment(pBr, pTop, rad, col, 'limb');
        }
      } else {
        const bridge = bassBridge(i), r = hot ? 0.0021 : BASS_STRING_R, col = hot ? goldBright : [.76, .78, .80];
        R.bone([0.20 + vx, 0.32, -0.365], bridge, r, col); R.bone(bridge, [0.18 + vx * 0.7, 1.78, -0.260], r, col);
      }
    }
    if (S.bow) drawBassBow(R, S.bow);
    // Standing bassist
    const wear = S.dress || {}, suit = wear.top || [.048, .050, .062], arms = window.Figure.sleeves({ ...wear, shirt: wear.open }) || suit, shirt = wear.top ? arms : [.86, .85, .82];
    window.Figure.standing(R, p => [p[0] - 0.04, p[1], p[2] + 0.045], wear.trousers || suit, ebony, { dress: { ...wear, coat: suit } });
    R.piece('torso', [-0.04, 1.00, 0.05], [.134, .060, .102], suit);
    window.Figure.coat(R, BASS_BODY.at, [.196, .258, .134], suit, BASS_BODY.lean, BASS_BODY.yaw, 0, { tie: isPizz ? 'long' : 'bow', ...wear, shirt: wear.open || (wear.top ? undefined : shirt) });
    const headC = [-0.02, 1.59, 0.00];
    window.Figure.neck(R, [-0.04, 1.43, 0.045], { pos: headC, pitch: 0.16, yaw: Math.PI - 0.18 }, { attire: arms, shirt: wear.open || shirt, skin, style: wear.style });
    drawHead(R, headC, 0.16, Math.PI - 0.18, false);
    const handL = S.handL;
    const handR = S.handR;
    const { armL, armR } = S;
    R.segment([0.05, 1.36, 0.035], armL.shoulder, 0.045, arms, 'bodyLimb');
    R.segment([-0.11, 1.35, 0.005], armR.shoulder, 0.045, arms, 'bodyLimb');
    window.BowHand.sleeve(R, armL, handL, { suit: arms, skin, shirt });
    window.BowHand.sleeve(R, armR, handR, { suit: arms, skin, shirt });
    const skins = getSkinPair(bassSkins, R, HARP_TR_M);
    if (skins && R.dynamicMesh) {
      window.HandMesh.draw(R, 'bass-hand-0', skins[0], handL, skin);
      window.HandMesh.draw(R, 'bass-hand-1', skins[1], handR, skin);
    }
  }

  // ---- 3. CONCERT PERCUSSION (MARIMBA / TIMPANI) ----
  // Surface of revolution about Y from [radius, height] rings (radius of the head = 1).
  function lathe(profile, sides = 48) {
    const n = profile.length, data = [];
    const vertex = (i, j) => {
      const a = j / sides * Math.PI * 2, p = profile[Math.max(0, i - 1)], q = profile[Math.min(n - 1, i + 1)];
      const nr = q[1] - p[1], ny = p[0] - q[0], l = Math.hypot(nr, ny) || 1;
      data.push(profile[i][0] * Math.cos(a), profile[i][1], profile[i][0] * Math.sin(a), nr / l * Math.cos(a), ny / l, nr / l * Math.sin(a));
    };
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < sides; j++) for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]) vertex(a, b);
    return new Float32Array(data);
  }
  // Heights in metres below the rim (y = 0).
  const KETTLE = lathe([[0, -.52], [.20, -.515], [.42, -.49], [.62, -.435], [.79, -.35], [.91, -.25], [.975, -.13], [1.0, -.02], [1.0, 0]]);
  const HOOP = lathe([[.995, -.022], [1.045, -.020], [1.055, -.004], [1.045, .012], [1.015, .016], [.975, .008]]);
  const SKIN_HEAD = lathe([[.975, .008], [.6, .011], [0, .012]]);
  function drawPercussion(R, S) {
    const isTimp = S.percKind === 'timpani';
    if (!isTimp) {
      // Concert Rosewood Marimba (frame + brass resonators + natural & accidental bars)
      for (const [z, w] of [[-0.31, 1.16], [-0.505, 1.13], [-0.665, 1.10]]) R.box([0, 0.865, z], [w, 0.034, 0.022], ebony, 0.2);
      for (const sx of [-0.58, 0.58]) R.box([sx, 0.855, -0.50], [0.045, 0.070, 0.50], ebony, 0.2);
      R.segment([-0.58, 0.30, -0.50], [0.58, 0.30, -0.50], 0.014, ebony, 'column');
      for (const sx of [-0.58, 0.58]) for (const sz of [-0.72, -0.28]) R.segment([sx, 0.84, sz], [sx, 0.02, sz], 0.022, ebony);
      const activeP = new Set(S.active.map(n => n.pitch));
      for (let p = 48; p <= 84; p++) {
        const [bx, by, bz] = barPos(p);
        const sharp = isSharp(p);
        const hot = activeP.has(p);
        R.box([bx, by, bz], [0.036, 0.018, sharp ? 0.16 : 0.24], hot ? goldBright : rosewood, 0.3);
        if (!sharp) {
          const resLen = 0.18 + (84 - p) * 0.011;
          R.segment([bx, by - 0.03, bz], [bx, by - 0.03 - resLen, bz], 0.015, gold, 'column', 0.8);
        }
      }
    } else {
      // 4 Gleaming Copper Concert Timpani arranged in a natural playable arc
      const activeP = new Set(S.active.map(n => n.pitch));
      for (const d of TIMPANI) {
        const hot = [...activeP].some(p => drumFor(p) === d);
        // Copper kettle bowl (top at y=0.85, strictly below the flat drumhead!)
        const frame = { U: [d.r, 0, 0], V: [0, 1, 0], W: [0, 0, d.r], O: [d.x, 0.855, d.z] };
        R.mesh?.(KETTLE, copper, frame, 0.8);
        // Steel counterhoop rim + flat taut drumhead on top (y=0.867)
        R.mesh?.(HOOP, [.62, .64, .68], frame, 0.75);
        R.mesh?.(SKIN_HEAD, hot ? goldBright : drumHead, frame, 0.08);
        for (let k = 0; k < 6; k++) {
          const a = k * Math.PI / 3;
          R.ball([d.x + Math.cos(a) * d.r * 1.04, 0.862, d.z + Math.sin(a) * d.r * 1.04], [.010, .016, .010], [.75, .77, .80], 0.8);
        }
        for (let k = 0; k < 3; k++) {
          const a = k * Math.PI * 2 / 3;
          R.segment([d.x + Math.cos(a) * d.r * 0.85, 0.72, d.z + Math.sin(a) * d.r * 0.85], [d.x + Math.cos(a) * d.r * 0.7, 0.02, d.z + Math.sin(a) * d.r * 0.7], 0.014, ebony);
        }
      }
    }

    // The percussionist stands behind the middle of what the two hands are playing.
    const x = S.bodyX, z = PERC_BODY, look = clamp((S.look[0] - x) * -0.5, -0.35, 0.35);
    window.Figure.standing(R, p => [p[0] + x, p[1], p[2] + z - 0.008], suit, ebony);
    R.piece('torso', [x, 0.95, z], [.134, .105, .102], suit);
    window.Figure.coat(R, [x, 1.18, z - 0.010], [.196, .258, .134], suit, 0.08, 0, 0, { shirt });
    const headC = [x, 1.585, z - 0.060];
    window.Figure.neck(R, [x, 1.43, z + 0.012], { pos: headC, pitch: 0.30, yaw: Math.PI + look }, { attire: suit, shirt, skin });
    WH.drawHead(R, { pos: headC, pitch: 0.30, yaw: Math.PI + look, roll: 0 }, false, hairM);
    for (const A of [S.armL, S.armR]) R.segment([x + Math.sign(A.shoulder[0] - x) * 0.085, 1.37, z - 0.012], A.shoulder, 0.045, suit, 'bodyLimb');
    window.BowHand.sleeve(R, S.armL, S.handL, { suit, skin, shirt });
    window.BowHand.sleeve(R, S.armR, S.handR, { suit, skin, shirt });
    const skins = getSkinPair(percSkins, R, HARP_TR_M);
    if (skins && R.dynamicMesh) {
      window.HandMesh.draw(R, 'perc-hand-0', skins[0], S.handL, skin);
      window.HandMesh.draw(R, 'perc-hand-1', skins[1], S.handR, skin);
    }
    // Birch shafts with wound yarn or felt heads
    const head = isTimp ? MALLET.timpani.head : MALLET.marimba.head;
    for (const m of S.sticks) { R.segment(m.butt, m.tip, isTimp ? 0.0044 : 0.0040, spruce, 'column'); R.ball(m.tip, [head, head, head], isTimp ? ivory : [.70, .20, .22]); }
  }

  function draw(R, S) {
    if (S.kind === 'harp') return drawHarp(R, S);
    if (S.kind === 'bass') return drawBass(R, S);
    return drawPercussion(R, S);
  }

  return { plan, stateAt, draw, BASS_BODY, BASS_STRING_R, bassStringAt: (y, s) => bassGeom(y, s).str };
})();
