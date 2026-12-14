'use strict';
/* 3D models, live kinematics, and performers for:
 *  - Concert Grand Harp (47 color-coded strings + 7 pedals + female harpist)
 *  - Upright Double Bass (1.95 m upright bass + alternating French bow + left-hand shifts)
 *  - Concert Percussion (Rosewood Marimba with mallets + 4 Copper Timpani)
 */
window.HarpBassPercEngine = (() => {
  const WH = window.WindHands, { clamp, smooth, add, sub, mul, unit, dot, cross } = WH;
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
    if (!skins && window.ViolinFingerSkin) {
      skins = [window.ViolinFingerSkin.create(false, true, true, true), window.ViolinFingerSkin.create(false, true, false, true)];
      for (const sk of skins) { sk.thumb.radii = thumbRadii; sk.thumb.skinBaseT = 0.65; }
      map.set(R, skins);
    }
    return skins;
  }
  const FB_R = 0.034;
  function bassGeom(y, strF) {
    const uFB = clamp((y - 0.82) / 0.96, 0, 1);
    const fb = [0.19 - 0.01 * uFB, y, -0.33 + 0.11 * uFB];
    const uS = clamp((y - 0.68) / 1.10, 0, 1);
    const vx = (strF - 1.5) * 0.018;
    const str = [0.20 + vx + (0.18 + vx * 0.7 - (0.20 + vx)) * uS, y, -0.395 + 0.135 * uS];
    return { fb, str };
  }

  // 5-digit left hand stopping the Double Bass ebony fingerboard cleanly outside FB & strings.
  function buildBassLeftHand(stopY, activeStr) {
    const sF = clamp(activeStr >= 0 ? activeStr : 1, 0, 3);
    const pivot = (3 - sF) / 3;
    const g = bassGeom(stopY, sF);
    const wrist = [g.fb[0] + 0.110 - pivot * 0.010, stopY - 0.018, g.str[2] + 0.045 - pivot * 0.022];
    const Y = unit([-0.80 - pivot * 0.08, 0.14, -0.58 + pivot * 0.10]);
    const X = unit(sub([0, 1, 0], mul(Y, dot([0, 1, 0], Y))));
    let Z = unit(cross(X, Y));
    if (dot(cross(X, Y), Z) > 0) Z = mul(Z, -1);
    const basis = [X, Y, Z], hpt = p => add(wrist, add(mul(X, p[0]), add(mul(Y, p[1]), mul(Z, p[2]))));
    const hint = unit(add(mul(Y, 0.25), mul(Z, 0.968)));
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
    const thTgt = [g.fb[0] + 0.030 + pivot * 0.012, stopY + 0.008, g.fb[2] + FB_R + 0.009 - pivot * 0.016];
    const fingers = targets.map((pt, i) => {
      const r = solveFingerFull(hpt(HARP_ROOT[i]), pt, HARP_FL[i], hint, 22);
      return { points: r.points, angles: r.angles, error: r.error, radii: HARP_FR_M[i] };
    });
    const thR = solveFingerFull(hpt(HARP_ROOT[4]), thTgt, HARP_TL, unit(add(mul(X, 0.35), mul(Z, 0.94))), 22);
    return { model: 'bass-lh', wrist, palmPos: hpt([0, 0.035, 0]), basis, fingers, thumb: thR.points, thumbInfo: thR };
  }
  // 5-digit right hand French bow grip wrapping around the Double Bass bow frog.
  function buildBassRightHand(frog, bowDir) {
    const X = unit(bowDir);
    const Y = unit([0.15, -0.58, -0.80]);
    let Z = unit(cross(X, Y));
    if (dot(cross(X, Y), Z) < 0) Z = mul(Z, -1);
    const wrist = add(frog, [-0.048, 0.046, 0.056]);
    const basis = [X, Y, Z], hpt = p => add(wrist, add(mul(X, p[0]), add(mul(Y, p[1]), mul(Z, p[2]))));
    const hint = [0.15, 0.75, 0.60];
    const targets = [
      add(frog, add(mul(X, 0.052), [0, -0.010, -0.010])),
      add(frog, add(mul(X, 0.034), [0, -0.013, -0.010])),
      add(frog, add(mul(X, 0.016), [0, -0.013, -0.010])),
      add(frog, add(mul(X, -0.002), [0, -0.004, -0.006])),
    ];
    const thTgt = add(frog, add(mul(X, 0.018), [0, -0.018, 0.008]));
    const fingers = targets.map((pt, i) => ({ points: solveHarpFinger(hpt(HARP_ROOT[i]), pt, HARP_FL[i], hint), radii: HARP_FR_M[i] }));
    return { model: 'bass-rh', wrist, palmPos: hpt([0, 0.035, 0]), basis, fingers, thumb: solveHarpFinger(hpt(HARP_ROOT[4]), thTgt, HARP_TL, [-0.2, -0.8, 0.5]) };
  }
  // 5-digit right hand jazz pizzicato grip (thumb anchored beside -X fingerboard edge, alternating I/M pluck).
  function buildBassPizzRightHand(strF, w0, w1) {
    const sF = clamp(strF >= 0 ? strF : 1, 0, 3);
    const vx = (sF - 1.5) * 0.018;
    const g0 = bassGeom(0.916, sF), g1 = bassGeom(0.895, sF), gTh = bassGeom(0.936, sF);
    const Y = unit([0.96, -0.06, -0.27]);
    const X = unit(sub([0.06, 0.995, -0.05], mul(Y, dot([0.06, 0.995, -0.05], Y))));
    let Z = unit(cross(X, Y));
    if (dot(cross(X, Y), Z) < 0) Z = mul(Z, -1);
    const basis = [X, Y, Z];
    const wrist = [0.088 + vx * 0.42, 0.896, -0.391];
    const hpt = p => add(wrist, add(mul(X, p[0]), add(mul(Y, p[1]), mul(Z, p[2]))));
    const hint = unit(add(mul(Y, 0.65), mul(Z, 0.76)));
    const targets = [
      [g0.str[0], 0.916, g0.str[2] - 0.020 + (0.020 - 0.0044) * w0],
      [g1.str[0], 0.895, g1.str[2] - 0.020 + (0.020 - 0.0050 + (sF / 3) * 0.0006) * w1],
      hpt([-0.024, 0.088, -0.022]),
      hpt([-0.038, 0.080, -0.018]),
    ];
    const fingers = targets.map((pt, i) => {
      const r = solveFingerFull(hpt(HARP_ROOT[i]), pt, HARP_FL[i], hint, 22);
      return { points: r.points, angles: r.angles, error: r.error, radii: HARP_FR_M[i] };
    });
    const thRad = FB_R + 0.0054;
    const thTgt = [gTh.fb[0] - thRad * 0.82, 0.936, gTh.fb[2] - thRad * 0.57];
    const thR = solveFingerFull(hpt(HARP_ROOT[4]), thTgt, HARP_TL, unit(add(mul(X, 0.55), mul(Z, 0.83))), 22);
    return {
      model: 'bass-pizz-rh', wrist, palmPos: hpt([0, 0.035, 0]), basis, fingers,
      thumb: thR.points, thumbInfo: thR, pluckTarget: w1 > w0 ? targets[1] : targets[0], thumbAnchor: thTgt,
    };
  }
  // Matched-grip 5-digit hand wrapping around a mallet shaft (wrist -> shaftDir).
  function buildMalletHand(isRight, wrist, tip) {
    const side = isRight ? -1 : 1;
    const Y = unit(sub(tip, wrist));                         // distal (+Y) along mallet shaft
    const X = unit(cross(Y, [0, 1, 0]));                     // radial across back of hand
    const rad = dot(X, [side, 0, 0]) < 0 ? mul(X, -1) : X;   // +X toward thumb/inner side
    let Z = unit(cross(rad, Y));
    if (!isRight && dot(cross(rad, Y), Z) > 0) Z = mul(Z, -1);
    if (isRight && dot(cross(rad, Y), Z) < 0) Z = mul(Z, -1);
    const basis = [rad, Y, Z];
    const hpt = p => add(wrist, add(mul(rad, p[0]), add(mul(Y, p[1]), mul(Z, p[2]))));
    // Shaft passes through palm center at [0, s, -0.014]; fingers curl underneath & around it
    const grip = (s, d) => hpt([0.002 * side, s, -0.014 - d]);
    const hint = add(mul(Z, -0.8), mul(rad, -0.4));
    const targets = [
      grip(0.088, 0.004), grip(0.072, 0.005), grip(0.056, 0.005), grip(0.042, 0.004),
    ];
    const thTgt = hpt([0.006, 0.092, -0.004]); // thumb along top/inner fulcrum of shaft
    const fingers = targets.map((pt, i) => ({ points: solveHarpFinger(hpt(HARP_ROOT[i]), pt, HARP_FL[i], hint), radii: HARP_FR_M[i] }));
    return { model: 'mallet', wrist, palmPos: hpt([0, 0.036, 0]), basis, fingers, thumb: solveHarpFinger(hpt(HARP_ROOT[4]), thTgt, HARP_TL, add(mul(Z, 0.7), mul(rad, 0.5))), gripPt: hpt([0, 0.055, -0.014]) };
  }
  function buildHarpHand(isRight, cy, cz, pluckPhase) {
    const side = isRight ? -1 : 1;
    const wrist = [side * 0.12 - 0.04, cy - 0.02, cz + 0.09];
    const X = [0, 1, 0], Y = unit([-side * 0.42, 0.05, -0.90]);
    let Z = unit(cross(X, Y));
    if (!isRight && dot(cross(X, Y), Z) > 0) Z = mul(Z, -1);
    if (isRight && dot(cross(X, Y), Z) < 0) Z = mul(Z, -1);
    const basis = [X, Y, Z], hpt = p => add(wrist, add(mul(X, p[0]), add(mul(Y, p[1]), mul(Z, p[2]))));
    const curl = Math.sin(pluckPhase) * 0.014, hint = [side * 0.85, 0.35, 0.35];
    const targets = [
      [-0.04 + side * (0.008 + curl), cy + 0.015, cz - 0.010],
      [-0.04 + side * (0.008 - curl * 0.5), cy - 0.008, cz - 0.028],
      [-0.04 + side * (0.010 + curl * 0.4), cy - 0.028, cz - 0.044],
      [-0.04 + side * 0.032, cy - 0.045, cz - 0.020],
    ];
    const thTgt = [-0.04 + side * (0.006 - curl * 0.6), cy + 0.042, cz + 0.012];
    const fingers = targets.map((pt, i) => ({ points: solveHarpFinger(hpt(HARP_ROOT[i]), pt, HARP_FL[i], hint), radii: HARP_FR_F[i] }));
    return { model: 'harp', wrist, palmPos: hpt([0, 0.035, 0]), basis, fingers, thumb: solveHarpFinger(hpt(HARP_ROOT[4]), thTgt, HARP_TL, [side * 0.5, 0.85, 0.2]) };
  }

  // ---- PLAN ----
  function plan(kind, song) {
    const notes = song.notes.map((n, i) => ({ i, t0: n[0], dur: n[1], t1: n[0] + n[1], pitch: n[2], vel: n[3] }));
    // For Double Bass: assign alternating down-bow / up-bow strokes per note
    const seq = [];
    if (kind === 'bass') {
      let prevEnd = null, prevFrac = 0.22, dir = 1;
      for (let i = 0; i < notes.length; i++) {
        const nt = notes[i];
        const longRest = prevEnd != null && nt.t0 - prevEnd >= 0.9;
        dir = (i === 0 || longRest) ? 1 : -dir;
        const travel = clamp(0.18 + 0.45 * Math.sqrt(Math.min(nt.dur / 1.8, 1)), 0.18, 0.62);
        const from = longRest ? 0.20 : prevFrac;
        const to = clamp(from + dir * travel, 0.16, 0.84);
        nt.bowFrom = from; nt.bowTo = to; nt.dir = dir;
        // Map E1(28), A1(33), D2(38), G2(43)
        const opens = [28, 33, 38, 43];
        let s = 0;
        for (let k = 0; k < 4; k++) if (nt.pitch >= opens[k]) s = k;
        nt.string = s; nt.semi = Math.max(0, nt.pitch - opens[s]);
        prevEnd = nt.t1; prevFrac = to;
        if (!seq.length || nt.t0 - seq[seq.length - 1].t0 >= 0.005) seq.push({ ...nt, seqIdx: seq.length });
        else if (nt.pitch < seq[seq.length - 1].pitch) seq[seq.length - 1] = { ...nt, seqIdx: seq[seq.length - 1].seqIdx };
      }
    }
    return { kind, song, notes, seq, duration: song.duration, percKind: song.percKind || 'marimba', technique: song.technique || 'arco' };
  }

  function stateAt(P, t) {
    const tc = Number.isFinite(t) ? t : 0;
    const active = P.notes.filter(n => tc >= n.t0 && tc <= n.t1);
    let last = P.notes[0] || null;
    for (const n of P.notes) { if (n.t0 <= tc) last = n; else break; }
    const st = { kind: P.kind, percKind: P.percKind, technique: P.technique || 'arco', time: tc, active, last, notes: P.notes };
    if (P.kind === 'bass') {
      const seq = (P.seq && P.seq.length) ? P.seq : P.notes;
      let lo = 0, hi = seq.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (seq[m].t0 <= tc + 1e-7) lo = m + 1; else hi = m; }
      const prev = lo > 0 ? seq[lo - 1] : null;
      const next = lo < seq.length ? seq[lo] : null;
      const nt = (prev && tc <= prev.t1) ? prev : (active[0] || prev || next);
      st.leadNote = nt;
      const baseY = n => st.technique === 'pizz'
        ? clamp(1.74 - 1.06 * (1 - Math.pow(2, -(n?.semi || 0) / 12)), 1.06, 1.72)
        : clamp(1.66 - (n?.semi || 0) * 0.042, 1.12, 1.68);
      const yFrom = baseY(prev || next);
      const yTo = baseY(next || prev);
      const sFrom = prev ? (prev.string ?? 1) : (next?.string ?? 1);
      const sTo = next ? (next.string ?? 1) : sFrom;
      let shiftU = 0;
      if (prev && next) {
        const gap = Math.max(0.02, next.t0 - prev.t0);
        const shiftWin = Math.min(0.14, Math.max(0.045, gap * 0.45));
        if (tc >= next.t0 - shiftWin) shiftU = smooth(clamp((tc - (next.t0 - shiftWin)) / shiftWin, 0, 1));
      }
      const vibEnv = prev && prev.dur >= 0.4 && (prev.semi || 0) > 0
        ? smooth(clamp((tc - prev.t0) / 0.06, 0, 1)) * smooth(clamp((prev.t1 - tc) / 0.06, 0, 1)) * (1 - shiftU)
        : 0;
      const vib = Math.sin(tc * Math.PI * 2 * 4.6) * 0.009 * vibEnv;
      const stopY = clamp(yFrom + (yTo - yFrom) * shiftU + vib, st.technique === 'pizz' ? 1.06 : 1.12, 1.72);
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
        const contact = [0.20, 0.74, -0.39], bowDir = [0.98, -0.14, 0.08], bowLen = 0.68;
        st.handR = buildBassRightHand(sub(contact, mul(bowDir, bowF * bowLen)), bowDir);
      }
      st.cameraSubjects = {
        left: st.handL.palmPos,
        right: st.handR.palmPos,
        pizz: [0.19, 0.91, -0.36],
        body: [0.20, 0.88, -0.22],
      };
    }
    return st;
  }

  // ---- 1. CONCERT GRAND HARP ----
  function drawHarp(R, S) {
    const gown = [.085, .042, .088];
    // Harp sits directly in front of the seated female harpist, angled slightly toward right shoulder
    const pillarBot = [-0.04, 0.08, -0.78], pillarTop = [-0.04, 1.82, -0.82];
    const baseBack = [-0.04, 0.10, -0.14], neckBack = [-0.04, 1.32, -0.10];
    // Pedestal + 7 brass pedals
    R.box([-0.04, 0.05, -0.46], [0.34, 0.10, 0.72], gold, 0.6);
    for (let i = -3; i <= 3; i++) R.box([-0.04 + i * 0.042, 0.06, -0.08], [0.020, 0.012, 0.075], goldBright, 0.85);
    // Fluted golden pillar + crown
    R.segment(pillarBot, pillarTop, 0.036, gold, 'limb');
    R.ball(pillarTop, [.055, .070, .055], goldBright, 0.85);
    // Tapered spruce soundboard
    R.segment(baseBack, neckBack, 0.078, spruce, 'limb');
    R.segment(add(baseBack, [0, 0.02, -0.05]), add(neckBack, [0, 0.02, -0.03]), 0.055, maple, 'limb');
    // Curved harmonic neck (arch from pillarTop to neckBack)
    const neckPts = [];
    for (let i = 0; i <= 12; i++) {
      const u = i / 12;
      const z = -0.82 + u * 0.72;
      const y = 1.80 * (1 - u) + 1.32 * u - Math.sin(u * Math.PI) * 0.14;
      neckPts.push([-0.04, y, z]);
      if (i > 0) R.segment(neckPts[i - 1], neckPts[i], 0.026, gold, 'limb');
    }
    // 32 visible strings (diatonic C2..G6) with red C & blue F color coding + gold active pluck!
    const activeSet = new Set(S.active.map(n => n.pitch));
    let lhZ = -0.52, lhY = 0.96, rhZ = -0.32, rhY = 1.06;
    const lhPts = [], rhPts = [];
    for (let i = 0; i < 32; i++) {
      const u = (i + 1) / 33;
      const zTop = -0.80 + u * 0.68;
      const yTop = 1.78 * (1 - u) + 1.32 * u - Math.sin(u * Math.PI) * 0.14;
      const zBot = -0.70 + u * 0.56;
      const yBot = 0.16 + u * 1.12;
      const pitch = 36 + Math.round(i * 1.75);
      const hot = [...activeSet].some(p => Math.abs(p - pitch) <= 1);
      const pc = pitch % 12;
      const col = hot ? goldBright : pc === 0 ? redStr : pc === 5 ? blueStr : ivory;
      R.bone([-0.04, yBot, zBot], [-0.04, yTop, zTop], hot ? 0.0028 : 0.0014, col);
      if (hot) {
        const py = (yBot + yTop) * 0.48, pz = (zBot + zTop) * 0.50;
        if (pitch < 60) lhPts.push([py, pz]); else rhPts.push([py, pz]);
      }
    }
    if (lhPts.length) { lhY = lhPts.reduce((a, b) => a + b[0], 0) / lhPts.length; lhZ = lhPts.reduce((a, b) => a + b[1], 0) / lhPts.length; }
    if (rhPts.length) { rhY = rhPts.reduce((a, b) => a + b[0], 0) / rhPts.length; rhZ = rhPts.reduce((a, b) => a + b[1], 0) / rhPts.length; }

    // Seated female harpist in concert gown with articulated 5-digit hands!
    R.box([0, 0.47, 0.24], [0.44, 0.045, 0.36], ebony);
    for (const sx of [-0.18, 0.18]) for (const sz of [0.10, 0.38]) R.segment([sx, 0.45, sz], [sx, 0, sz], 0.018, ebony);
    for (const s of [-1, 1]) {
      R.segment([s * 0.11, 0.52, 0.20], [s * 0.15, 0.46, -0.14], 0.064, gown);
      R.segment([s * 0.15, 0.46, -0.14], [s * 0.14, 0.05, -0.10], 0.052, gown);
      R.piece('shoe', [s * 0.14, 0.032, -0.16], [.044, .030, .122], ebony, 0, Math.PI, 0);
    }
    const sway = Math.sin(S.time * 1.1) * 0.018;
    R.piece('torso', [sway * 0.5, 0.62, 0.20], [.148, .100, .108], gown);
    R.piece('jacket', [sway, 0.89, 0.16], [.164, .252, .114], gown, 0.10, 0, 0);
    const headC = [0.02 + sway, 1.28, 0.09];
    R.segment([sway, 1.12, 0.13], [headC[0], headC[1] - 0.04, headC[2]], 0.030, skin);
    drawHead(R, headC, 0.18, Math.PI - 0.08, true);

    // Full 5-digit closed-skin harp hands (hoisted solver, 0 per-frame allocations)
    const handL = buildHarpHand(false, lhY, lhZ, S.time * 7.5);
    const handR = buildHarpHand(true, rhY, rhZ, S.time * 7.5 + 1.8);
    const shL = [0.162 + sway, 1.12, 0.12], shR = [-0.162 + sway, 1.12, 0.12];
    R.segment([0.075 + sway, 1.11, 0.13], shL, 0.040, gown);
    R.segment([-0.075 + sway, 1.11, 0.13], shR, 0.040, gown);
    const armL = solveArm2(shL, handL.wrist, 0.275, 0.255, [0.85, -0.45, 0.2]);
    const armR = solveArm2(shR, handR.wrist, 0.275, 0.255, [-0.85, -0.45, 0.2]);
    window.BowHand.drawArm(R, armL, handL, { suit: gown, skin, shirt: gown });
    window.BowHand.drawArm(R, armR, handR, { suit: gown, skin, shirt: gown });
    const skins = getSkinPair(harpSkins, R, HARP_TR_F);
    if (skins && R.dynamicMesh) {
      R.dynamicMesh('harp-hand-0', window.ViolinFingerSkin.update(skins[0], handL), skin);
      R.dynamicMesh('harp-hand-1', window.ViolinFingerSkin.update(skins[1], handR), skin);
    }
  }

  // ---- 2. UPRIGHT DOUBLE BASS ----
  function drawBass(R, S) {
    const isPizz = S.technique === 'pizz';
    // Towering upright contrabass (~1.95 m tall) leaning against bassist's left hip
    const base = [0.22, 0.02, -0.26], top = [0.18, 1.90, -0.19];
    R.segment(base, [0.21, 0.24, -0.25], 0.008, [.78, .80, .82], 'limb'); // endpin
    // Carved spruce/maple body (lower bout, waist, upper bout)
    R.piece('torso', [0.21, 0.58, -0.24], [.33, .28, .13], maple);
    R.piece('torso', [0.20, 0.88, -0.22], [.24, .18, .12], maple);
    R.piece('torso', [0.19, 1.10, -0.20], [.28, .20, .12], maple);
    // Bridge, tailpiece, ebony fingerboard, scroll
    R.box([0.20, 0.68, -0.37], [0.16, 0.02, 0.05], spruce);
    R.segment([0.21, 0.28, -0.35], [0.20, 0.62, -0.37], 0.028, ebony, 'limb');
    R.segment([0.19, 0.82, -0.33], [0.18, 1.78, -0.22], 0.034, ebony, 'limb');
    R.segment([0.18, 1.75, -0.22], top, 0.022, maple, 'limb');
    R.ball(top, [.042, .055, .048], maple);
    const lead = S.leadNote || S.active[0] || S.last;
    const activeStr = (lead && S.time >= lead.t0 && S.time <= lead.t1) ? lead.string : -1;
    const nt = lead;
    for (let i = 0; i < 4; i++) {
      const vx = (i - 1.5) * 0.018;
      const hot = i === activeStr;
      if (isPizz) {
        const pTail = [0.20 + vx, 0.32, -0.365];
        const pBr = [0.20 + vx, 0.68, -0.395];
        const pTop = [0.18 + vx * 0.7, 1.78, -0.260];
        const dtStr = nt ? S.time - nt.t0 : 99;
        const col = hot ? goldBright : [.76, .78, .80];
        const rad = hot ? 0.0038 : 0.0024;
        R.segment(pTail, pBr, rad, col, 'limb');
        const vibAmp = (hot && dtStr >= 0 && dtStr <= 0.25) ? 0.0085 * Math.exp(-dtStr / 0.08) * Math.sin(dtStr * 95) : 0;
        if (Math.abs(vibAmp) > 0.0002) {
          const gp = bassGeom(0.90, i).str;
          const pPluck = [gp[0] + vibAmp, 0.90, gp[2]];
          R.segment(pBr, pPluck, rad, col, 'limb');
          R.segment(pPluck, pTop, rad, col, 'limb');
        } else {
          R.segment(pBr, pTop, rad, col, 'limb');
        }
      } else {
        R.bone([0.20 + vx, 0.32, -0.37], [0.18 + vx * 0.7, 1.78, -0.25], hot ? 0.0038 : 0.0024, hot ? goldBright : [.76, .78, .80]);
      }
    }
    // Bow (arco only; skip stick, frog & hair in pizzicato mode)
    let bowF = 0.45, semi = 2;
    if (nt) {
      const u = clamp((S.time - nt.t0) / Math.max(0.04, nt.dur), 0, 1);
      bowF = nt.bowFrom + (nt.bowTo - nt.bowFrom) * u;
      semi = nt.semi || 0;
    }
    const contact = [0.20, 0.74, -0.39], bowDir = [0.98, -0.14, 0.08], bowLen = 0.68;
    const frog = sub(contact, mul(bowDir, bowF * bowLen)), tip = add(contact, mul(bowDir, (1 - bowF) * bowLen));
    if (!isPizz) {
      R.bone(frog, tip, 0.0045, rosewood);
      R.bone(add(frog, [0, -0.014, 0]), add(tip, [0, -0.008, 0]), 0.0022, ivory);
    }
    // Standing bassist
    for (const s of [-1, 1]) {
      const hip = [s * 0.095 - 0.04, 0.96, 0.06], knee = [s * 0.11 - 0.04, 0.51, 0.02], ankle = [s * 0.12 - 0.04, 0.072, 0.04];
      R.segment(hip, knee, 0.064, suit); R.segment(knee, ankle, 0.046, suit);
      R.piece('shoe', [ankle[0], 0.036, -0.035], [.054, .038, .136], ebony, 0, Math.PI, 0);
    }
    R.piece('torso', [-0.04, 0.95, 0.06], [.166, .105, .114], suit);
    R.piece('jacket', [-0.04, 1.18, 0.05], [.196, .258, .134], suit, 0.05, isPizz ? -0.24 : -0.12, 0);
    const headC = [-0.02, 1.59, 0.00];
    R.segment([-0.04, 1.43, 0.03], [headC[0], headC[1] - 0.04, headC[2]], 0.038, skin);
    R.segment([-0.04, 1.43, 0.03], [-0.03, 1.46, 0.02], 0.042, shirt);
    drawHead(R, headC, 0.16, Math.PI - 0.18, false);
    const bassVib = nt && nt.dur >= 0.4 && semi > 0 ? Math.sin(S.time * Math.PI * 2 * 4.6) * 0.009 : 0;
    const stopY = isPizz
      ? clamp(1.74 - 1.06 * (1 - Math.pow(2, -semi / 12)) + bassVib, 1.06, 1.72)
      : clamp(1.66 - semi * 0.042 + bassVib, 1.12, 1.68);
    const strF = S.strF ?? (activeStr >= 0 ? activeStr : (nt?.string ?? 1));
    const handL = S.handL || buildBassLeftHand(stopY, strF);
    const dtPluck = nt ? S.time - nt.t0 : 99;
    const wFb = dtPluck >= -0.06 && dtPluck <= 0.12 ? 1 : 0;
    const handR = S.handR || (isPizz ? buildBassPizzRightHand(strF, (nt?.i & 1) === 0 ? wFb : 0, (nt?.i & 1) === 1 ? wFb : 0) : buildBassRightHand(frog, bowDir));
    const shL = [0.15, 1.39, 0.02], shR = isPizz ? [-0.10, 1.34, -0.11] : [-0.20, 1.39, 0.02];
    R.segment([0.05, 1.38, 0.04], shL, 0.046, suit);
    R.segment(isPizz ? [-0.08, 1.37, -0.02] : [-0.11, 1.38, 0.04], shR, 0.046, suit);
    const armL = solveArm2(shL, handL.wrist, 0.285, 0.265, [0.9, -0.3, 0.2]);
    const armR = solveArm2(shR, handR.wrist, 0.295, 0.275, isPizz ? [-0.85, -0.45, -0.1] : [-0.8, -0.5, 0.2]);
    window.BowHand.drawArm(R, armL, handL, { suit, skin, shirt });
    window.BowHand.drawArm(R, armR, handR, { suit, skin, shirt });
    const skins = getSkinPair(bassSkins, R, HARP_TR_M);
    if (skins && R.dynamicMesh) {
      R.dynamicMesh('bass-hand-0', window.ViolinFingerSkin.update(skins[0], handL), skin);
      R.dynamicMesh('bass-hand-1', window.ViolinFingerSkin.update(skins[1], handR), skin);
    }
  }

  // ---- 3. CONCERT PERCUSSION (MARIMBA / TIMPANI) ----
  function drawPercussion(R, S) {
    const isTimp = S.percKind === 'timpani';
    let lhTgt = [0.24, 0.98, -0.46], rhTgt = [-0.24, 0.98, -0.46];
    let lhLift = 0.09, rhLift = 0.09;

    if (!isTimp) {
      // Concert Rosewood Marimba (frame + brass resonators + natural & accidental bars)
      R.box([0, 0.85, -0.50], [1.72, 0.06, 0.62], ebony);
      for (const sx of [-0.78, 0.78]) for (const sz of [-0.74, -0.26]) R.segment([sx, 0.84, sz], [sx, 0.02, sz], 0.022, ebony);
      const activeP = new Set(S.active.map(n => n.pitch));
      const barPos = p => [clamp(((66 - p) / 28) * 0.74, -0.76, 0.76), 0.90, [1, 3, 6, 8, 10].includes(p % 12) ? -0.60 : -0.42];
      for (let p = 48; p <= 84; p++) {
        const [bx, by, bz] = barPos(p);
        const isSharp = [1, 3, 6, 8, 10].includes(p % 12);
        const hot = activeP.has(p);
        R.box([bx, by + (isSharp ? 0.026 : 0), bz], [0.036, 0.018, isSharp ? 0.16 : 0.24], hot ? goldBright : rosewood);
        if (!isSharp) {
          const resLen = 0.18 + (84 - p) * 0.011;
          R.segment([bx, by - 0.03, bz], [bx, by - 0.03 - resLen, bz], 0.015, gold, 'limb');
        }
      }
      // Mallet strike trajectories
      const nt = S.active[0] || S.last;
      if (nt) {
        const bp = barPos(nt.pitch);
        const phase = clamp((S.time - nt.t0) / Math.max(0.05, Math.min(0.22, nt.dur)), 0, 1);
        const bounce = Math.sin(phase * Math.PI) * 0.10;
        if (nt.i % 2 === 0) { lhTgt = [bp[0], bp[1] + 0.02, bp[2]]; lhLift = 0.01 + bounce; }
        else { rhTgt = [bp[0], bp[1] + 0.02, bp[2]]; rhLift = 0.01 + bounce; }
      }
    } else {
      // 4 Gleaming Copper Concert Timpani arranged in a natural playable arc
      const drums = [
        { x:  0.64, z: -0.34, r: 0.28, p: 41 }, // F2 (32")
        { x:  0.22, z: -0.58, r: 0.26, p: 45 }, // A2 (29")
        { x: -0.22, z: -0.58, r: 0.24, p: 48 }, // C3 (26")
        { x: -0.64, z: -0.34, r: 0.22, p: 53 }, // F3 (23")
      ];
      const activeP = new Set(S.active.map(n => n.pitch));
      const drumFor = p => drums.reduce((best, d) => Math.abs(d.p - p) < Math.abs(best.p - p) ? d : best, drums[0]);
      for (const d of drums) {
        const hot = [...activeP].some(p => drumFor(p) === d);
        // Copper kettle bowl (top at y=0.85, strictly below the flat drumhead!)
        R.ball([d.x, 0.56, d.z], [d.r, 0.29, d.r], copper, 0.85);
        // Steel counterhoop rim + flat taut drumhead on top (y=0.865)
        R.oriented('sphere', [d.x, 0.855, d.z], [d.r * 1.03, 0.014, d.r * 1.03], [.22, .23, .26], 0.7, [1, 0, 0], [0, 1, 0], [0, 0, 1]);
        R.oriented('sphere', [d.x, 0.866, d.z], [d.r * 0.97, 0.007, d.r * 0.97], hot ? goldBright : drumHead, 0.08, [1, 0, 0], [0, 1, 0], [0, 0, 1]);
        for (let k = 0; k < 6; k++) {
          const a = k * Math.PI / 3;
          R.ball([d.x + Math.cos(a) * d.r * 1.04, 0.862, d.z + Math.sin(a) * d.r * 1.04], [.010, .016, .010], [.75, .77, .80], 0.8);
        }
        for (let k = 0; k < 3; k++) {
          const a = k * Math.PI * 2 / 3;
          R.segment([d.x + Math.cos(a) * d.r * 0.85, 0.72, d.z + Math.sin(a) * d.r * 0.85], [d.x + Math.cos(a) * d.r * 0.7, 0.02, d.z + Math.sin(a) * d.r * 0.7], 0.014, ebony);
        }
      }
      lhTgt = [0.24, 0.90, -0.50]; rhTgt = [-0.24, 0.90, -0.50];
      const nt = S.active[0] || S.last;
      if (nt) {
        const d = drumFor(nt.pitch);
        const phase = clamp((S.time - nt.t0) / Math.max(0.05, Math.min(0.24, nt.dur)), 0, 1);
        const bounce = Math.sin(phase * Math.PI) * 0.14;
        // Left hand strikes left drums (d.x >= 0), right hand strikes right drums (d.x < 0)
        if (d.x >= 0) { lhTgt = [d.x - 0.04, 0.88, d.z + 0.06]; lhLift = 0.01 + bounce; }
        else { rhTgt = [d.x + 0.04, 0.88, d.z + 0.06]; rhLift = 0.01 + bounce; }
      }
    }

    // Standing percussionist
    for (const s of [-1, 1]) {
      const hip = [s * 0.095, 0.96, 0.10], knee = [s * 0.105, 0.51, 0.08], ankle = [s * 0.11, 0.072, 0.10];
      R.segment(hip, knee, 0.064, suit); R.segment(knee, ankle, 0.046, suit);
      R.piece('shoe', [ankle[0], 0.036, 0.02], [.054, .038, .136], ebony, 0, Math.PI, 0);
    }
    R.piece('torso', [0, 0.95, 0.10], [.166, .105, .114], suit);
    R.piece('jacket', [0, 1.18, 0.09], [.196, .258, .134], suit, 0.08, 0, 0);
    const headC = [0, 1.57, 0.03];
    R.segment([0, 1.43, 0.07], [headC[0], headC[1] - 0.04, headC[2]], 0.038, skin);
    R.segment([0, 1.43, 0.07], [0, 1.46, 0.06], 0.042, shirt);
    drawHead(R, headC, 0.28, Math.PI, false);

    // Arms + articulated 5-digit closed-skin hands gripping the birch mallets
    const wristL = [lhTgt[0] + 0.04, lhTgt[1] + 0.12 + lhLift, lhTgt[2] + 0.28];
    const wristR = [rhTgt[0] - 0.04, rhTgt[1] + 0.12 + rhLift, rhTgt[2] + 0.28];
    const tipL = [lhTgt[0], lhTgt[1] + lhLift, lhTgt[2]];
    const tipR = [rhTgt[0], rhTgt[1] + rhLift, rhTgt[2]];
    const handL = buildMalletHand(false, wristL, tipL);
    const handR = buildMalletHand(true, wristR, tipR);
    const shL = [0.185, 1.38, 0.06], shR = [-0.185, 1.38, 0.06];
    R.segment([0.085, 1.37, 0.08], shL, 0.046, suit);
    R.segment([-0.085, 1.37, 0.08], shR, 0.046, suit);
    const armL = solveArm2(shL, wristL, 0.275, 0.255, [0.7, -0.8, 0.2]);
    const armR = solveArm2(shR, wristR, 0.275, 0.255, [-0.7, -0.8, 0.2]);
    window.BowHand.drawArm(R, armL, handL, { suit, skin, shirt });
    window.BowHand.drawArm(R, armR, handR, { suit, skin, shirt });
    const skins = getSkinPair(percSkins, R, HARP_TR_M);
    if (skins && R.dynamicMesh) {
      R.dynamicMesh('perc-hand-0', window.ViolinFingerSkin.update(skins[0], handL), skin);
      R.dynamicMesh('perc-hand-1', window.ViolinFingerSkin.update(skins[1], handR), skin);
    }
    // Birch mallet shafts extending cleanly through the grip + yarn/felt mallet heads
    const buttL = sub(handL.gripPt, mul(unit(sub(tipL, handL.gripPt)), 0.09));
    const buttR = sub(handR.gripPt, mul(unit(sub(tipR, handR.gripPt)), 0.09));
    R.bone(buttL, tipL, 0.0042, spruce); R.ball(tipL, [.018, .018, .018], isTimp ? ivory : [.78, .22, .22]);
    R.bone(buttR, tipR, 0.0042, spruce); R.ball(tipR, [.018, .018, .018], isTimp ? ivory : [.78, .22, .22]);
  }

  function draw(R, S) {
    if (S.kind === 'harp') return drawHarp(R, S);
    if (S.kind === 'bass') return drawBass(R, S);
    return drawPercussion(R, S);
  }

  return { plan, stateAt, draw };
})();
