'use strict';
/* 3D model, 7-position slide kinematics, articulated 5-digit hands, and
 * standing performer for Bb Tenor Trombone.
 *
 * Coordinate conventions match the host renderer (RecitalGL mirrors X):
 * planning +X = anatomical LEFT (bell section over left shoulder),
 * planning -X = anatomical RIGHT (outer slide & right hand), -Z = audience. */
window.TromboneEngine = (() => {
  const WH = window.WindHands;
  const { clamp, smooth, add, sub, mul, dot, cross, unit, rotAxis, FINGER_LEN, THUMB_LEN, FINGER_RADII, THUMB_RADII, ROOT, ARM_LEN, solveFinger, solveArm } = WH;

  const LIPS = [0, 1.525, -0.120];
  // Non-uniform 7-position slide grip coordinates along bore U (meters from lips).
  // Progressive increments match real acoustic ratios while guaranteeing full arm reach at pos 7.
  const SLIDE_GRIP_S = [0.115, 0.165, 0.218, 0.274, 0.333, 0.396, 0.463];
  const SLIDE_L = -0.032; // Slide plane offset to anatomical right (-X)
  const UPPER_N = 0.000;
  const LOWER_N = -0.066;
  const BRACE_N = -0.033;
  const BOW_OFFSET_S = 0.500; // Outer slide U-bow ahead of grip brace

  function instrumentFrame() {
    const U = unit([0, -0.15, -0.989]);
    const F = [1, 0, 0];
    const N = unit(cross(F, U));
    return { kind: 'trombone', O: LIPS, U, F, N, pt: (s, l = 0, n = 0) => add(LIPS, add(mul(U, s), add(mul(F, l), mul(N, n)))) };
  }

  function slidePosToS(pos) {
    const p = clamp(pos, 1, 7) - 1;
    const i = Math.min(5, Math.floor(p));
    return SLIDE_GRIP_S[i] + (SLIDE_GRIP_S[i + 1] - SLIDE_GRIP_S[i]) * (p - i);
  }

  // Single source of truth for slide contact points & instrument landmarks.
  function geometryAt(F, slideS) {
    const slideGrip = F.pt(slideS, SLIDE_L, BRACE_N);
    const slideTip = F.pt(slideS + BOW_OFFSET_S, SLIDE_L, BRACE_N);
    const bellMouth = F.pt(0.46, 0.068, 0.028);
    const leftTargets = [
      F.pt(0.060, -0.026, 0.004),
      F.pt(0.080, -0.030, -0.014),
      F.pt(0.097, -0.030, -0.026),
      F.pt(0.112, -0.022, -0.034),
      F.pt(0.068, 0.024, 0.018),
    ];
    const rightTargets = [
      F.pt(slideS + 0.010, SLIDE_L + 0.006, -0.008),
      F.pt(slideS + 0.010, SLIDE_L + 0.006, -0.024),
      F.pt(slideS + 0.008, SLIDE_L + 0.004, -0.042),
      F.pt(slideS + 0.003, SLIDE_L + 0.002, -0.056),
      F.pt(slideS - 0.012, SLIDE_L - 0.002, -0.012),
    ];
    return { slideGrip, slideTip, bellMouth, leftTargets, rightTargets };
  }

  function plan(song) {
    const planned = window.TROMBONE_DATA.planPositions(song);
    const notes = song.notes.map((n, i) => {
      const p = planned[i];
      const slideS = slidePosToS(p.pos);
      const glissToSlideS = p.glissToPos != null ? slidePosToS(p.glissToPos) : null;
      return {
        i, t0: n[0], dur: n[1], t1: n[0] + n[1], pitch: n[2], vel: n[3],
        pos: p.pos, partial: p.partial, alternate: p.alternate, slideS,
        glissTo: p.glissTo, glissToPos: p.glissToPos, glissToSlideS,
        label: p.label,
      };
    });
    for (let i = 0; i < notes.length; i++) {
      const prevEnd = i > 0 ? notes[i - 1].t1 : Math.max(0, notes[i].t0 - 0.14);
      const gap = Math.max(0, notes[i].t0 - prevEnd);
      notes[i].prepStart = notes[i].t0 - Math.min(0.14, gap);
    }

    const dt = 1 / 30, count = Math.ceil((song.duration + 0.5) / dt) + 1;
    const exprTrack = [];
    let a = [0, 0], b = [0, 0];
    for (let k = 0; k < count; k++) {
      const t = k * dt;
      let energy = 0, pitchNorm = 0;
      for (const nt of notes) {
        if (t >= nt.t0 && t <= nt.t1) {
          energy = Math.max(energy, nt.vel / 127);
          pitchNorm = clamp((nt.pitch - 55) / 18, -1, 1);
          break;
        }
      }
      const target = [energy, pitchNorm];
      for (let j = 0; j < 2; j++) {
        a[j] += (target[j] - a[j]) * (1 - Math.exp(-dt / 0.25));
        b[j] += (a[j] - b[j]) * (1 - Math.exp(-dt / 0.25));
      }
      exprTrack.push(b.slice());
    }
    return { kind: 'trombone', song, notes, exprTrack, duration: song.duration };
  }

  function lowerBound(arr, t) {
    let lo = 0, hi = arr.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m].t0 < t) lo = m + 1; else hi = m; }
    return lo;
  }

  function slideStateAt(P, tc) {
    const notes = P.notes;
    if (!notes.length) return { slideS: SLIDE_GRIP_S[0], pos: 1, activeNote: null };
    const idx = lowerBound(notes, tc + 1e-6) - 1;
    const cur = idx >= 0 ? notes[idx] : null;
    const nxt = idx + 1 < notes.length ? notes[idx + 1] : null;

    if (cur && tc <= cur.t1) {
      if (cur.glissToSlideS != null) {
        const gStart = cur.t0 + Math.min(cur.dur * 0.25, 0.06);
        const u = smooth((tc - gStart) / Math.max(0.03, cur.t1 - gStart));
        return {
          slideS: cur.slideS + (cur.glissToSlideS - cur.slideS) * u,
          pos: cur.pos + (cur.glissToPos - cur.pos) * u,
          activeNote: cur,
        };
      }
      return { slideS: cur.slideS, pos: cur.pos, activeNote: cur };
    }

    const fromS = cur ? (cur.glissToSlideS ?? cur.slideS) : notes[0].slideS;
    const fromPos = cur ? (cur.glissToPos ?? cur.pos) : notes[0].pos;
    if (nxt && tc >= nxt.prepStart && tc < nxt.t0) {
      const span = nxt.t0 - nxt.prepStart;
      const u = span > 1e-6 ? smooth((tc - nxt.prepStart) / span) : 1;
      return {
        slideS: fromS + (nxt.slideS - fromS) * u,
        pos: fromPos + (nxt.pos - fromPos) * u,
        activeNote: null,
      };
    }
    return { slideS: fromS, pos: fromPos, activeNote: null };
  }

  function buildLeftHand(F, geom) {
    const wrist = F.pt(0.088, 0.066, -0.050);
    const X = mul(F.U, -1);
    const Y = unit(add(mul(F.F, -0.68), mul(F.N, 0.73)));
    let Z = unit(cross(X, Y));
    if (dot(cross(X, Y), Z) > 0) Z = mul(Z, -1);
    const basis = [X, Y, Z];
    const hpt = p => add(wrist, add(mul(X, p[0]), add(mul(Y, p[1]), mul(Z, p[2]))));
    const bend = add(mul(F.N, -0.45), mul(F.F, -0.85));
    const fingers = geom.leftTargets.slice(0, 4).map((pt, i) => ({
      ...solveFinger(hpt(ROOT[i]), pt, FINGER_LEN[i], bend),
      radii: FINGER_RADII[i],
    }));
    const thumbInfo = solveFinger(hpt(ROOT[4]), geom.leftTargets[4], THUMB_LEN, add(mul(F.N, 0.8), mul(F.F, -0.5)));
    return { model: 'brass', wrist, palmPos: hpt([0, 0.035, 0]), basis, fingers, thumb: thumbInfo.points, thumbInfo };
  }

  function buildRightHand(F, slideS, geom) {
    const wrist = F.pt(slideS - 0.068, -0.106, -0.042);
    const Y = unit(add(mul(F.U, 0.74), add(mul(F.F, 0.64), mul(F.N, 0.20))));
    const X = unit(sub(F.N, mul(Y, dot(F.N, Y))));
    let Z = unit(cross(X, Y));
    if (dot(cross(X, Y), Z) < 0) Z = mul(Z, -1);
    const basis = [X, Y, Z];
    const hpt = p => add(wrist, add(mul(X, p[0]), add(mul(Y, p[1]), mul(Z, p[2]))));
    const bend = add(mul(F.U, 0.45), mul(F.F, 0.88));
    const fingers = geom.rightTargets.slice(0, 4).map((pt, i) => ({
      ...solveFinger(hpt(ROOT[i]), pt, FINGER_LEN[i], bend),
      radii: FINGER_RADII[i],
    }));
    const thumbInfo = solveFinger(hpt(ROOT[4]), geom.rightTargets[4], THUMB_LEN, add(mul(F.U, -0.5), mul(F.F, 0.85)));
    return { model: 'brass', wrist, palmPos: hpt([0, 0.035, 0]), basis, fingers, thumb: thumbInfo.points, thumbInfo };
  }

  function stateAt(P, t) {
    const tc = Number.isFinite(t) ? t : 0;
    const F = instrumentFrame();
    const tr = P.exprTrack;
    const x = clamp(tc * 30, 0, Math.max(0, tr.length - 1)), idx = Math.floor(x), jdx = Math.min(idx + 1, tr.length - 1);
    const frac = smooth(x - idx), [energy, pitchNorm] = tr[idx].map((q, k) => q + (tr[jdx][k] - q) * frac);
    const phrase = Math.sin(tc * Math.PI * 2 / 6.8), breath = Math.sin(tc * Math.PI * 2 / 5.4);
    const yaw = phrase * (0.032 + 0.032 * energy), roll = Math.sin(tc * Math.PI * 2 / 11.0) * 0.022;
    const lean = 0.018 + energy * 0.025 - pitchNorm * 0.028;
    const rotate = p => rotAxis(rotAxis(rotAxis(p, [0, 0, 1], roll), [1, 0, 0], -lean), [0, 1, 0], yaw);
    const pivot = [0, 0.98, 0], offset = [phrase * 0.008, breath * 0.004, -energy * 0.006];
    const expression = { frame: { U: rotate([1, 0, 0]), V: rotate([0, 1, 0]), W: rotate([0, 0, 1]), O: sub(add(pivot, offset), rotate(pivot)) }, breath, energy };

    const { slideS, pos, activeNote } = slideStateAt(P, tc);
    const geom = geometryAt(F, slideS);
    const handL = buildLeftHand(F, geom);
    const handR = buildRightHand(F, slideS, geom);

    const shL = [0.180, 1.39, -0.015], shR = [-0.180, 1.39, -0.015];
    const armL = solveArm(shL, handL.wrist, [0.55, -1.0, 0.15]);
    const armR = solveArm(shR, handR.wrist, [-0.55, -1.0, 0.15]);
    const head = { pos: [0, 1.592, -0.012], pitch: -0.03, yaw: Math.PI, roll: 0 };

    return {
      kind: 'trombone', time: tc, frame: F, slideS, pos, activeNote,
      expression, head, handL, handR, armL, armR, geom,
      cameraSubjects: { left: handL.palmPos, right: handR.palmPos, slideGrip: geom.slideGrip, bellMouth: geom.bellMouth },
    };
  }

  const brass = [0.88, 0.70, 0.28], brassBright = [0.97, 0.82, 0.38], silver = [0.85, 0.87, 0.91], ebony = [0.032, 0.034, 0.042];
  const drawHands = WH.handDrawer();

  function buildTube(samples, sides = 24, capStart = false, capEnd = false) {
    const rings = [], n = samples.length;
    let prevX = null;
    for (let i = 0; i < n; i++) {
      const [p, r] = samples[i];
      const tan = i === 0 ? unit(sub(samples[1][0], p))
        : i === n - 1 ? unit(sub(p, samples[n - 2][0]))
          : unit(sub(samples[i + 1][0], samples[i - 1][0]));
      let x;
      if (!prevX) x = unit(cross(Math.abs(tan[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], tan));
      else {
        const pr = sub(prevX, mul(tan, dot(prevX, tan)));
        x = Math.hypot(...pr) < 1e-6 ? unit(cross([0, 1, 0], tan)) : unit(pr);
      }
      prevX = x;
      const y = unit(cross(tan, x)), ring = [];
      for (let j = 0; j < sides; j++) {
        const a = (j * Math.PI * 2) / sides;
        ring.push(add(p, add(mul(x, Math.cos(a) * r), mul(y, Math.sin(a) * r))));
      }
      rings.push(ring);
    }
    const normals = rings.map(r => r.map(() => [0, 0, 0]));
    const accum = (i, j, v) => { for (let k = 0; k < 3; k++) normals[i][j][k] += v[k]; };
    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides;
        const a = rings[i][j], b = rings[i + 1][j], c = rings[i + 1][k], d = rings[i][k];
        const f = cross(sub(c, a), sub(b, a)), g = cross(sub(d, a), sub(c, a));
        for (const [ri, rj] of [[i, j], [i + 1, j], [i + 1, k]]) accum(ri, rj, f);
        for (const [ri, rj] of [[i, j], [i + 1, k], [i, k]]) accum(ri, rj, g);
      }
    }
    const normRings = normals.map(r => r.map(unit)), out = [];
    const pushV = (i, j) => out.push(...rings[i][j], ...normRings[i][j]);
    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides;
        pushV(i, j); pushV(i + 1, j); pushV(i + 1, k);
        pushV(i, j); pushV(i + 1, k); pushV(i, k);
      }
    }
    if (capStart) {
      const c0 = samples[0][0], n0 = unit(sub(c0, samples[1][0]));
      for (let j = 0; j < sides; j++) { const k = (j + 1) % sides; out.push(...c0, ...n0, ...rings[0][k], ...n0, ...rings[0][j], ...n0); }
    }
    if (capEnd) {
      const c1 = samples[n - 1][0], n1 = unit(sub(c1, samples[n - 2][0]));
      for (let j = 0; j < sides; j++) { const k = (j + 1) % sides; out.push(...c1, ...n1, ...rings[n - 1][j], ...n1, ...rings[n - 1][k], ...n1); }
    }
    return out;
  }

  function buildStaticMeshes() {
    const F = instrumentFrame();
    const bellPts = [], innerPts = [];
    for (let i = 0; i <= 22; i++) {
      const u = i / 22, s = 0.18 + u * 0.288;
      const r = 0.011 + 0.089 * Math.pow(u, 3.1);
      bellPts.push([F.pt(s, 0.068, 0.028), r]);
      if (i >= 8) innerPts.push([F.pt(s, 0.068, 0.028), Math.max(0.009, r - 0.0028)]);
    }
    const outerParts = buildTube(bellPts, 32, true, false);
    // Rolled brass bell rim torus around bell exit
    const bellC = F.pt(0.468, 0.068, 0.028), rimSteps = 32, rimSides = 8, rimR = 0.0985, tubeR = 0.0030;
    const rimRings = Array.from({ length: rimSteps }, (_, i) => {
      const a = (i / rimSteps) * Math.PI * 2;
      const rad = add(mul(F.F, Math.cos(a)), mul(F.N, Math.sin(a)));
      const ctr = add(bellC, mul(rad, rimR));
      return Array.from({ length: rimSides }, (_, j) => {
        const b = (j / rimSides) * Math.PI * 2;
        const nr = add(mul(rad, Math.cos(b)), mul(F.U, Math.sin(b)));
        return [add(ctr, mul(nr, tubeR)), nr];
      });
    });
    for (let i = 0; i < rimSteps; i++) {
      const ni = (i + 1) % rimSteps;
      for (let j = 0; j < rimSides; j++) {
        const nj = (j + 1) % rimSides;
        const a = rimRings[i][j], b = rimRings[ni][j], c = rimRings[ni][nj], d = rimRings[i][nj];
        outerParts.push(...a[0], ...a[1], ...b[0], ...b[1], ...c[0], ...c[1]);
        outerParts.push(...a[0], ...a[1], ...c[0], ...c[1], ...d[0], ...d[1]);
      }
    }
    const innerRaw = buildTube(innerPts, 32, true, false);
    for (let i = 0; i < innerRaw.length; i += 18) {
      for (let k = 0; k < 6; k++) { const tmp = innerRaw[i + 6 + k]; innerRaw[i + 6 + k] = innerRaw[i + 12 + k]; innerRaw[i + 12 + k] = tmp; }
      for (let v = 0; v < 3; v++) for (let k = 3; k < 6; k++) innerRaw[i + v * 6 + k] *= -1;
    }
    const bowPts = (sArc, l, nTop, nBot, r, dir) => {
      const midN = (nTop + nBot) * 0.5, radN = Math.abs(nTop - nBot) * 0.5;
      return Array.from({ length: 17 }, (_, i) => {
        const a = -Math.PI * 0.5 + Math.PI * (i / 16);
        return [F.pt(sArc + dir * Math.cos(a) * radN, l, midN + Math.sin(a) * radN), r];
      });
    };
    return {
      bellOuter: new Float32Array(outerParts),
      bellInner: new Float32Array(innerRaw),
      tuningBow: new Float32Array(buildTube(bowPts(-0.22, 0.043, 0.028, -0.020, 0.0082, -1), 16, true, true)),
      slideBow: new Float32Array(buildTube(bowPts(0, SLIDE_L, UPPER_N, LOWER_N, 0.0084, 1), 16, true, true)),
    };
  }
  const STATIC_MESHES = buildStaticMeshes();

  function drawBow(R, F, sArc, l, nTop, nBot, r, col, metal, dir = 1) {
    const midN = (nTop + nBot) * 0.5, radN = Math.abs(nTop - nBot) * 0.5;
    const steps = 16;
    for (let i = 0; i < steps; i++) {
      const a0 = -Math.PI * 0.5 + Math.PI * (i / steps);
      const a1 = -Math.PI * 0.5 + Math.PI * ((i + 1) / steps);
      const p0 = F.pt(sArc + dir * Math.cos(a0) * radN, l, midN + Math.sin(a0) * radN);
      const p1 = F.pt(sArc + dir * Math.cos(a1) * radN, l, midN + Math.sin(a1) * radN);
      R.segment(p0, p1, r, col, 'limb', metal);
    }
  }

  function drawTrombone(R, S) {
    const F = S.frame, sGrip = S.slideS, sBow = sGrip + BOW_OFFSET_S;
    // Mouthpiece + leadpipe receiver
    R.segment(F.pt(0.00), F.pt(0.045, SLIDE_L * 0.4, 0), 0.011, silver, 'limb', 0.92);
    R.segment(F.pt(0.045, SLIDE_L * 0.4, 0), F.pt(0.075, SLIDE_L, UPPER_N), 0.0085, brass, 'limb', 0.90);

    // Fixed inner slide tubes (silver nickel-chrome) + inner slide grip brace
    R.segment(F.pt(0.070, SLIDE_L, UPPER_N), F.pt(0.555, SLIDE_L, UPPER_N), 0.0062, silver, 'limb', 0.88);
    R.segment(F.pt(0.070, SLIDE_L, LOWER_N), F.pt(0.555, SLIDE_L, LOWER_N), 0.0062, silver, 'limb', 0.88);
    R.segment(F.pt(0.078, SLIDE_L, UPPER_N), F.pt(0.078, SLIDE_L, LOWER_N), 0.0052, brass, 'limb', 0.88);

    // Bell-to-slide cross brace & receiver collar
    R.segment(F.pt(0.068, SLIDE_L, 0.002), F.pt(0.068, 0.068, 0.028), 0.0055, brass, 'limb', 0.88);
    R.segment(F.pt(0.088, 0.025, 0.012), F.pt(0.088, 0.068, 0.028), 0.0045, brass, 'limb', 0.88);

    // Bell section over anatomical left (+X) shoulder with tuning slide bow & counterweight
    R.segment(F.pt(0.068, SLIDE_L, LOWER_N), F.pt(-0.22, 0.018, -0.020), 0.0078, brass, 'limb', 0.90);
    R.segment(F.pt(-0.22, 0.018, -0.020), F.pt(-0.22, 0.068, 0.028), 0.0082, brass, 'limb', 0.90);
    if (R.staticMesh) {
      R.staticMesh(STATIC_MESHES.tuningBow, brass, null, 0.90);
    } else {
      drawBow(R, F, -0.22, 0.043, 0.030, -0.016, 0.0082, brass, 0.90, -1);
    }
    R.oriented('sphere', F.pt(-0.20, 0.045, 0.008), [0.022, 0.022, 0.007], brassBright, 0.92, F.U, F.N, F.F);

    // Gradually flaring brass bell tube + hollow bell flare & interior throat
    R.segment(F.pt(-0.22, 0.068, 0.028), F.pt(0.185, 0.068, 0.028), 0.0108, brass, 'limb', 0.90);
    if (R.staticMesh) {
      R.staticMesh(STATIC_MESHES.bellOuter, brassBright, null, 0.93);
      R.staticMesh(STATIC_MESHES.bellInner, [0.20, 0.14, 0.05], null, 0.25);
    } else {
      R.segment(F.pt(0.18, 0.068, 0.028), F.pt(0.36, 0.068, 0.028), 0.018, brass, 'limb', 0.90);
      R.segment(F.pt(0.36, 0.068, 0.028), F.pt(0.455, 0.068, 0.028), 0.038, brassBright, 'limb', 0.92);
      R.oriented('sphere', F.pt(0.460, 0.068, 0.028), [0.016, 0.098, 0.098], brassBright, 0.94, F.U, F.N, F.F);
      R.oriented('sphere', F.pt(0.473, 0.068, 0.028), [0.004, 0.084, 0.084], [0.20, 0.14, 0.05], 0.25, F.U, F.N, F.F);
    }

    // Moving outer slide assembly (parameterized by sGrip): tubes, grip brace, smooth U-bow & water key
    R.segment(F.pt(sGrip - 0.012, SLIDE_L, UPPER_N), F.pt(sBow, SLIDE_L, UPPER_N), 0.0082, brass, 'limb', 0.92);
    R.segment(F.pt(sGrip - 0.012, SLIDE_L, LOWER_N), F.pt(sBow, SLIDE_L, LOWER_N), 0.0082, brass, 'limb', 0.92);
    R.segment(F.pt(sGrip, SLIDE_L, UPPER_N), F.pt(sGrip, SLIDE_L, LOWER_N), 0.0062, brassBright, 'limb', 0.92);
    R.oriented('sphere', F.pt(sGrip - 0.012, SLIDE_L, UPPER_N), [0.008, 0.0105, 0.0105], silver, 0.90, F.U, F.N, F.F);
    R.oriented('sphere', F.pt(sGrip - 0.012, SLIDE_L, LOWER_N), [0.008, 0.0105, 0.0105], silver, 0.90, F.U, F.N, F.F);
    if (R.staticMesh) {
      R.staticMesh(STATIC_MESHES.slideBow, brassBright, { U: [1, 0, 0], V: [0, 1, 0], W: [0, 0, 1], O: mul(F.U, sBow) }, 0.92);
    } else {
      drawBow(R, F, sBow, SLIDE_L, UPPER_N, LOWER_N, 0.0084, brassBright, 0.92, 1);
    }
    R.bone(F.pt(sBow + 0.014, SLIDE_L, LOWER_N - 0.004), F.pt(sBow - 0.018, SLIDE_L, LOWER_N - 0.014), 0.0022, silver);
  }

  function draw(R, S, opts) {
    return WH.drawPlayer(R, S, opts, {
      female: false, gown: [0.048, 0.050, 0.062], ebony,
      hands: drawHands, instrument: drawTrombone,
    });
  }

  return {
    plan, stateAt, draw,
    SLIDE_GRIP_S, SLIDE_L, BRACE_N, FINGER_LEN, THUMB_LEN, ARM_LEN,
    instrumentFrame, geometryAt,
  };
})();
