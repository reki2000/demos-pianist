'use strict';
/* 3D model, static curved J-bow brass body & bell mesh, movable pearl keys,
 * 10-finger kinematics with 3-ring skinned hands, and conical single-reed
 * synth voice for Eb Alto Saxophone.
 *
 * Coordinate conventions match RecitalGL (mirrors X):
 * +X = anatomical LEFT (upper LH pinky table / strap side),
 * -X = anatomical RIGHT (bell rests by right hip / RH pinky keys), -Z = audience. */
window.SaxEngine = (() => {
  const WH = window.WindHands;
  const { clamp, smooth, add, sub, mul, dot, cross, unit, rotAxis, FINGER_LEN, THUMB_LEN, ROOT, ARM_LEN, solveFinger, solveArm } = WH;

  // Instrument centerline anchors in standing performer frame
  const LIPS = [0, 1.520, -0.118];
  const BODY_TOP = [-0.028, 1.375, -0.252];
  const BOW_BOT = [-0.068, 0.915, -0.246];
  const TUBE_LEN = Math.hypot(...sub(BOW_BOT, BODY_TOP));

  // Tube-local orthonormal basis: U downward along bore, F toward +X (player left), N toward -Z (audience)
  const U = unit(sub(BOW_BOT, BODY_TOP));
  const F = unit(sub([1, 0, 0], mul(U, dot([1, 0, 0], U))));
  const N = unit(cross(F, U));
  const pt = (u, f = 0, n = 0) => add(BODY_TOP, add(mul(U, u), add(mul(F, f), mul(N, n))));
  const rTube = u => 0.0125 + 0.0185 * clamp(u / TUBE_LEN, 0, 1);

  // Key layout along bore [u, f, nOffFromSurface] on the audience-side (+N) or player-side (-N) face.
  const SAX_KEYS = {
    oct:  [0.090,  0.008, -1], // behind upper stack (-N)
    palm: [0.088,  0.016, +1],
    l1:   [0.108,  0.002, +1],
    l2:   [0.136,  0.002, +1],
    l3:   [0.164,  0.002, +1],
    lgs:  [0.184,  0.014, +1],
    lcs:  [0.194,  0.017, +1],
    lb:   [0.204,  0.016, +1],
    lbb:  [0.214,  0.012, +1],
    rth:  [0.268, -0.008, -1], // brass thumb hook behind lower stack (-N)
    r1:   [0.244, -0.002, +1],
    r2:   [0.272, -0.002, +1],
    r3:   [0.300, -0.002, +1],
    reb:  [0.324, -0.014, +1],
    rc:   [0.336, -0.012, +1],
  };

  function buildTubeMesh(samples, sides = 10, capStart = false, capEnd = false) {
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
        x = sub(prevX, mul(tan, dot(prevX, tan)));
        x = Math.hypot(...x) < 1e-6 ? unit(cross([0, 1, 0], tan)) : unit(x);
      }
      prevX = x;
      const y = unit(cross(tan, x));
      const ring = [];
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
    const normRings = normals.map(r => r.map(unit));
    const out = [];
    const pushV = (i, j) => { out.push(...rings[i][j], ...normRings[i][j]); };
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

  function buildSaxMeshes() {
    const parts = [], fallback = [];
    const emit = (pts, sides = 10, capS = false, capE = false) => {
      parts.push(...buildTubeMesh(pts, sides, capS, capE));
      fallback.push(pts);
    };

    // 1. Curved gooseneck (from mouthpiece socket at [0, 1.495, -0.188] down into BODY_TOP)
    const nkStart = add(LIPS, [-0.008, -0.022, -0.070]);
    const c1 = add(LIPS, [-0.015, -0.048, -0.155]);
    const c2 = add(BODY_TOP, [-0.002, 0.055, -0.025]);
    const neckPts = [];
    for (let i = 0; i <= 10; i++) {
      const u = i / 10, iu = 1 - u;
      const p = [0, 1, 2].map(k => iu ** 3 * nkStart[k] + 3 * iu ** 2 * u * c1[k] + 3 * iu * u ** 2 * c2[k] + u ** 3 * BODY_TOP[k]);
      neckPts.push([p, 0.0068 + 0.0057 * u]);
    }
    emit(neckPts, 10, true, false);

    // Neck-receiver collar ring around BODY_TOP
    emit([[add(BODY_TOP, mul(U, -0.006)), 0.0148], [add(BODY_TOP, mul(U, 0.006)), 0.0148]], 14, true, true);

    // 2. Main conical body tube (BODY_TOP -> BOW_BOT) + 180-deg J-bow + flaring upright bell
    const bodyBell = [];
    for (let i = 0; i <= 12; i++) {
      const s = (i / 12) * TUBE_LEN;
      bodyBell.push([pt(s, 0, 0), rTube(s)]);
    }
    // 180-deg U-bow: center shifted +0.054 along N (toward audience) and slightly toward -F (right hip)
    const bowR = 0.054, bowCenter = pt(TUBE_LEN, -0.004, bowR);
    for (let i = 1; i <= 14; i++) {
      const th = (i / 14) * Math.PI;
      const p = add(bowCenter, add(mul(N, -Math.cos(th) * bowR), add(mul(U, Math.sin(th) * bowR), mul(F, -0.006 * Math.sin(th)))));
      const r = 0.0310 + 0.0075 * (i / 14);
      bodyBell.push([p, r]);
    }
    // Upward bell section rising cleanly in front of the main body (~0.245 m vertical)
    const bellBase = add(bowCenter, add(mul(N, bowR), mul(F, -0.006)));
    const bellAxis = unit(add(mul(U, -0.96), add(mul(N, 0.24), mul(F, -0.14))));
    const BELL_LEN = 0.245;
    for (let i = 1; i <= 14; i++) {
      const w = i / 14;
      const p = add(bellBase, mul(bellAxis, w * BELL_LEN));
      const r = 0.0385 + 0.0215 * Math.pow(w, 2.2);
      bodyBell.push([p, r]);
    }
    const bellMouth = add(bellBase, mul(bellAxis, BELL_LEN));
    emit(bodyBell, 20, false, false);

    // Rolled brass bell rim torus (open hollow opening, identical to HornEngine)
    {
      const bX = unit(cross(Math.abs(bellAxis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], bellAxis));
      const bY = unit(cross(bellAxis, bX));
      const rimSteps = 20, rimSides = 8, rimR = 0.0595, tubeR = 0.0026;
      const ring = a => {
        const rad = add(mul(bX, Math.cos(a)), mul(bY, Math.sin(a)));
        const ctr = add(bellMouth, mul(rad, rimR));
        return Array.from({ length: rimSides }, (_, j) => {
          const b = (j / rimSides) * Math.PI * 2;
          const nr = add(mul(rad, Math.cos(b)), mul(bellAxis, Math.sin(b)));
          return [add(ctr, mul(nr, tubeR)), nr];
        });
      };
      const rings = Array.from({ length: rimSteps }, (_, i) => ring((i / rimSteps) * Math.PI * 2));
      for (let i = 0; i < rimSteps; i++) {
        const ni = (i + 1) % rimSteps;
        for (let j = 0; j < rimSides; j++) {
          const nj = (j + 1) % rimSides;
          const a = rings[i][j], b = rings[ni][j], c = rings[ni][nj], d = rings[i][nj];
          parts.push(...a[0], ...a[1], ...b[0], ...b[1], ...c[0], ...c[1]);
          parts.push(...a[0], ...a[1], ...c[0], ...c[1], ...d[0], ...d[1]);
        }
      }
    }

    // 3. Dark inward-facing inner bell throat cone (open top, capped deep inside bell)
    const throatPts = [];
    for (let i = 0; i <= 10; i++) {
      const w = i / 10;
      const sOff = 0.06 + w * (BELL_LEN - 0.06);
      const ww = sOff / BELL_LEN;
      const p = add(bellBase, mul(bellAxis, sOff));
      throatPts.push([p, Math.max(0.012, 0.0385 + 0.0215 * Math.pow(ww, 2.2) - 0.0028)]);
    }
    const throatRaw = buildTubeMesh(throatPts, 20, true, false);
    for (let i = 0; i < throatRaw.length; i += 18) {
      for (let k = 0; k < 6; k++) {
        const tmp = throatRaw[i + 6 + k];
        throatRaw[i + 6 + k] = throatRaw[i + 12 + k];
        throatRaw[i + 12 + k] = tmp;
      }
      for (let v = 0; v < 3; v++) for (let k = 3; k < 6; k++) throatRaw[i + v * 6 + k] *= -1;
    }
    const throatMesh = new Float32Array(throatRaw);

    // 4. Bell-to-body support brace and bow guard
    emit([[pt(0.320, -0.002, rTube(0.320)), 0.004], [add(bellBase, mul(bellAxis, 0.085)), 0.004]], 8, true, true);
    emit([[pt(0.415, -0.004, rTube(0.415)), 0.004], [add(bowCenter, add(mul(N, 0.020), mul(U, 0.048))), 0.004]], 8, true, true);

    return {
      brassMesh: new Float32Array(parts),
      throatMesh,
      fallback,
      bellMouth,
      neckStart: nkStart,
    };
  }
  const MESHES = buildSaxMeshes();

  function keyVector(fg) {
    return {
      oct: fg.oct ? 1 : 0,
      palm: fg.palm ? 1 : 0,
      l1: fg.l1 ? 1 : 0, l2: fg.l2 ? 1 : 0, l3: fg.l3 ? 1 : 0,
      lgs: fg.l4 === 'gs' ? 1 : 0, lcs: fg.l4 === 'cs' ? 1 : 0,
      lb: fg.l4 === 'b' ? 1 : 0, lbb: fg.l4 === 'bb' ? 1 : 0,
      r1: fg.r1 ? 1 : 0, r2: fg.r2 ? 1 : 0, r3: fg.r3 ? 1 : 0,
      reb: fg.r4 === 'eb' ? 1 : 0, rc: fg.r4 === 'c' ? 1 : 0,
      l4Hop: 0, r4Hop: 0,
    };
  }

  function geometryAt(keys) {
    const keyPos = (name, press = 0) => {
      const [u, f, side] = SAX_KEYS[name];
      const baseN = rTube(u) + 0.0055;
      return pt(u, f, side * (baseN - press * 0.0022));
    };
    const all = {};
    for (const name of Object.keys(SAX_KEYS)) all[name] = keyPos(name, keys[name] || 0);
    return { keys: all, mouthpieceTip: LIPS, bellMouth: MESHES.bellMouth };
  }

  function plan(song) {
    const notes = song.notes.map((n, i) => ({
      i, t0: n[0], t1: n[0] + n[1], dur: n[1], pitch: n[2], vel: n[3] || 84,
      fingering: window.SAX_DATA.saxFingering(n[2]),
      label: window.SAX_DATA.saxLabel(n[2]),
    }));
    const dt = 1 / 30, count = Math.ceil(song.duration / dt) + 1;
    let a = [0.2, 0, 0], b = a.slice(), hi = 0;
    const exprTrack = [];
    for (let i = 0; i < count; i++) {
      const time = i * dt;
      while (hi < notes.length && notes[hi].t0 <= time + 0.04) hi++;
      let energy = 0, accent = 0, pitch = 0;
      for (let j = hi - 1; j >= 0 && notes[j].t0 >= time - 1.5; j--) {
        const nt = notes[j];
        if (time >= nt.t0 && time <= nt.t1 + 0.08) {
          const v = nt.vel / 127;
          energy = Math.max(energy, v);
          pitch = clamp((nt.pitch - 64) / 16, -1, 1);
          accent = Math.max(accent, v * v * Math.exp(-Math.max(0, time - nt.t0) / 0.14));
        }
      }
      const tgt = [energy, accent, pitch], taus = [0.24, 0.12, 0.30];
      for (let k = 0; k < 3; k++) {
        const al = 1 - Math.exp(-dt / taus[k]);
        a[k] += (tgt[k] - a[k]) * al;
        b[k] += (a[k] - b[k]) * al;
      }
      exprTrack.push(b.slice());
    }
    return { kind: 'saxophone', song, notes, exprTrack, duration: song.duration };
  }

  function lowerBound(arr, t) {
    let lo = 0, hi = arr.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m].t0 < t) lo = m + 1; else hi = m; }
    return lo;
  }

  function expressionAt(P, t) {
    const tr = P.exprTrack, tc = Number.isFinite(t) ? t : 0;
    const x = clamp(tc * 30, 0, Math.max(0, tr.length - 1)), i = Math.floor(x), j = Math.min(i + 1, tr.length - 1);
    const f = smooth(x - i), [energy, accent, pitch] = tr[i].map((q, k) => q + (tr[j][k] - q) * f);
    const phrase = Math.sin(t * Math.PI * 2 / 6.2), answer = Math.sin(t * Math.PI * 2 / 10.6 + 0.6), breath = Math.sin(t * Math.PI * 2 / 5.2);
    const yaw = phrase * (0.048 + 0.042 * energy) + answer * 0.024;
    const roll = answer * (0.030 + 0.028 * energy) + pitch * 0.022;
    const lean = 0.018 + energy * 0.032 + accent * 0.018 - pitch * 0.030 + phrase * 0.016;
    const rotate = p => rotAxis(rotAxis(rotAxis(p, [0, 0, 1], roll), [1, 0, 0], -lean), [0, 1, 0], yaw);
    const pivot = [0, 0.98, 0], offset = [phrase * (0.008 + 0.010 * energy), breath * 0.004 + pitch * 0.004, -energy * 0.008];
    return { frame: { U: rotate([1, 0, 0]), V: rotate([0, 1, 0]), W: rotate([0, 0, 1]), O: sub(add(pivot, offset), rotate(pivot)) }, yaw, lean, roll, breath, energy, accent, pitch };
  }

  function keysAt(P, t) {
    const idx = lowerBound(P.notes, t + 1e-6) - 1;
    const cur = idx >= 0 ? P.notes[idx] : null;
    const nxt = idx + 1 < P.notes.length ? P.notes[idx + 1] : null;
    const sounding = cur && t >= cur.t0 && t <= cur.t1 ? cur : null;
    const curFg = (sounding || cur || nxt)?.fingering;
    const out = keyVector(curFg || {});
    if (nxt) {
      const gap = cur ? Math.max(0.01, nxt.t0 - cur.t0) : 0.25;
      const lead = Math.min(0.055, gap * 0.35);
      if (t >= nxt.t0 - lead && t < nxt.t0) {
        const u = smooth((t - (nxt.t0 - lead)) / Math.max(1e-4, lead));
        const dst = keyVector(nxt.fingering);
        for (const k of Object.keys(out)) {
          if (k === 'l4Hop' || k === 'r4Hop') continue;
          out[k] = out[k] + (dst[k] - out[k]) * u;
        }
        // 3-stage lift-move-press arc when switching between distinct pinky spatula keys
        if (curFg?.l4 && nxt.fingering?.l4 && curFg.l4 !== nxt.fingering.l4) out.l4Hop = 4 * u * (1 - u);
        if (curFg?.r4 && nxt.fingering?.r4 && curFg.r4 !== nxt.fingering.r4) out.r4Hop = 4 * u * (1 - u);
      }
    }
    return { keys: out, sounding, activeNote: sounding };
  }

  function buildHand(isRight, keys) {
    const liftN = 0.011, pressDepth = 0.0022, padOff = 0.0023;
    const wrist = isRight ? pt(0.285, -0.095, -0.016) : pt(0.145, 0.094, -0.020);
    const X = mul(U, -1); // radial (+X in hand space) points upward toward neck (index finger highest)
    const Y = unit(add(mul(F, isRight ? 0.78 : -0.78), mul(N, 0.62)));
    let Z = unit(cross(X, Y));
    if (!isRight && dot(cross(X, Y), Z) > 0) Z = mul(Z, -1);
    if (isRight && dot(cross(X, Y), Z) < 0) Z = mul(Z, -1);
    const hpt = p => add(wrist, add(mul(X, p[0]), add(mul(Y, p[1]), mul(Z, p[2]))));

    const pearlTgt = (spec, press, extraU = 0, extraF = 0, extraN = 0) => {
      const baseN = rTube(spec[0]) + 0.0055;
      return pt(spec[0] + extraU, spec[1] + extraF, baseN + (1 - press) * liftN - press * pressDepth + padOff + extraN);
    };

    let fingerTargets, thumbTarget, thumbHint;
    if (!isRight) {
      const l1 = SAX_KEYS.l1, plm = SAX_KEYS.palm;
      const wP = keys.palm;
      const l1Spec = [l1[0] + wP * (plm[0] - l1[0]), l1[1] + wP * (plm[1] - l1[1]), 1];
      const l1Press = clamp(keys.l1 + wP - keys.l1 * wP, 0, 1);

      const clKeys = ['lgs', 'lcs', 'lb', 'lbb'];
      const raw = clKeys.map(k => keys[k]), sum = raw[0] + raw[1] + raw[2] + raw[3];
      const norm = sum > 1e-6 ? 1 / Math.max(1, sum) : 0;
      const wRest = clamp(1 - sum, 0, 1);
      const l4Spec = [0, 1].map(j => wRest * SAX_KEYS.lcs[j] + clKeys.reduce((acc, k, idx) => acc + raw[idx] * norm * SAX_KEYS[k][j], 0));
      const l4P = clamp(sum, 0, 1);
      const l4HopN = keys.l4Hop * 0.008;

      fingerTargets = [
        { pt: pearlTgt(l1Spec, l1Press, 0, 0, wP * 0.0012), p: l1Press },
        { pt: pearlTgt(SAX_KEYS.l2, keys.l2), p: keys.l2 },
        { pt: pearlTgt(SAX_KEYS.l3, keys.l3), p: keys.l3 },
        { pt: pearlTgt(l4Spec, l4P, 0, 0, l4HopN), p: l4P },
      ];
      const ok = SAX_KEYS.oct;
      thumbTarget = pt(ok[0] - keys.oct * 0.008, ok[1], -(rTube(ok[0]) + 0.0112) + keys.oct * 0.0004);
      thumbHint = add(mul(F, 0.7), mul(N, -0.7));
    } else {
      const wEb = keys.reb, wC = keys.rc, sum = wEb + wC;
      const norm = sum > 1e-6 ? 1 / Math.max(1, sum) : 0;
      const wRest = clamp(1 - sum, 0, 1);
      const r4Spec = [0, 1].map(j => wRest * SAX_KEYS.reb[j] + (wEb * SAX_KEYS.reb[j] + wC * SAX_KEYS.rc[j]) * norm);
      const r4P = clamp(sum, 0, 1);
      const r4HopN = keys.r4Hop * 0.008;

      fingerTargets = [
        { pt: pearlTgt(SAX_KEYS.r1, keys.r1), p: keys.r1 },
        { pt: pearlTgt(SAX_KEYS.r2, keys.r2), p: keys.r2 },
        { pt: pearlTgt(SAX_KEYS.r3, keys.r3), p: keys.r3 },
        { pt: pearlTgt(r4Spec, r4P, 0, 0, r4HopN), p: r4P },
      ];
      const th = SAX_KEYS.rth;
      thumbTarget = pt(th[0] + 0.005, th[1] - 0.006, -(rTube(th[0]) + 0.0086));
      thumbHint = add(mul(F, -0.7), mul(N, -0.7));
    }

    const fingers = fingerTargets.map((fg, i) => {
      const res = solveFinger(hpt(ROOT[i]), fg.pt, FINGER_LEN[i], Z);
      return { points: res.points, angles: res.angles, error: res.error, target: fg.pt, press: fg.p, radii: WH.FINGER_RADII[i] };
    });
    const thumbRes = solveFinger(hpt(ROOT[4]), thumbTarget, THUMB_LEN, thumbHint);
    return {
      model: 'sax', wrist, palmPos: hpt([0, 0.035, 0]), basis: [X, Y, Z],
      fingers, thumb: thumbRes.points, thumbInfo: thumbRes, thumbTarget,
    };
  }

  function stateAt(P, t) {
    const tc = Number.isFinite(t) ? t : 0;
    const expression = expressionAt(P, tc);
    const { keys, sounding, activeNote } = keysAt(P, tc);
    const geom = geometryAt(keys);
    const handL = buildHand(false, keys);
    const handR = buildHand(true, keys);
    const shL = [0.180, 1.39, -0.015], shR = [-0.180, 1.39, -0.015];
    const armL = solveArm(shL, handL.wrist, [0.55, -1.0, 0.15]);
    const armR = solveArm(shR, handR.wrist, [-0.55, -1.0, 0.15]);
    const head = { pos: [0, 1.588, -0.012], pitch: 0.05, yaw: Math.PI, roll: 0 };
    return {
      kind: 'saxophone', time: tc, keys, geom, sounding, activeNote, expression, head,
      handL, handR, armL, armR,
      cameraSubjects: {
        left: handL.palmPos,
        right: handR.palmPos,
        bell: MESHES.bellMouth,
        mouthpiece: LIPS,
      },
    };
  }

  const brass = [0.90, 0.72, 0.28], brassBright = [0.97, 0.84, 0.42], pearl = [0.95, 0.94, 0.89],
    silver = [0.85, 0.87, 0.91], ebony = [0.032, 0.034, 0.042], reedCol = [0.84, 0.70, 0.36];
  const drawHands = WH.handDrawer();

  function drawSax(R, S) {
    const k = S.keys;
    // Neck strap from collar behind neck to strap ring behind sax body
    R.segment([0.045, 1.425, 0.012], [0.005, 1.415, -0.095], 0.006, ebony);
    R.segment([-0.045, 1.425, 0.012], [-0.005, 1.415, -0.095], 0.006, ebony);
    R.bone([0, 1.415, -0.095], pt(0.220, 0.004, -(rTube(0.220) + 0.004)), 0.0038, ebony);

    // Ebonite mouthpiece, gold ligature & cane reed
    R.segment(LIPS, MESHES.neckStart, 0.0072, ebony, 'limb', 0.25);
    const ligA = add(LIPS, mul(sub(MESHES.neckStart, LIPS), 0.55));
    const ligB = add(LIPS, mul(sub(MESHES.neckStart, LIPS), 0.74));
    R.segment(ligA, ligB, 0.0080, brassBright, 'limb', 0.90);
    R.bone(add(LIPS, [0, -0.004, -0.006]), ligA, 0.0022, reedCol);

    // Static brass J-bow & flared bell + recessed inner bell throat
    if (R.staticMesh) {
      R.staticMesh(MESHES.brassMesh, brassBright, null, 0.92);
      R.staticMesh(MESHES.throatMesh, [0.22, 0.16, 0.06], null, 0.25);
    } else {
      for (const pts of MESHES.fallback) {
        for (let i = 1; i < pts.length; i++) R.segment(pts[i - 1][0], pts[i][0], pts[i][1], brassBright, 'limb', 0.92);
      }
    }

    // Outer side key hinge rods (placed outside main key cups so fingers never graze rods)
    R.bone(pt(0.085, -0.022, rTube(0.085) + 0.002), pt(0.345, -0.024, rTube(0.345) + 0.002), 0.0018, brass);
    R.bone(pt(0.085,  0.024, rTube(0.085) + 0.002), pt(0.230,  0.026, rTube(0.230) + 0.002), 0.0018, brass);

    // Pearls & silver spatulas
    const mainNames = ['l1', 'l2', 'l3', 'r1', 'r2', 'r3'];
    for (const nm of mainNames) {
      const [u, f] = SAX_KEYS[nm], pr = k[nm] || 0;
      const pos = pt(u, f, rTube(u) + 0.0055 - pr * 0.0022);
      R.oriented('sphere', pos, [0.0078, 0.0020, 0.0078], pr > 0.5 ? [0.98, 0.84, 0.48] : pearl, 0.35, U, N, F);
    }
    for (const nm of ['lgs', 'lcs', 'lb', 'lbb', 'reb', 'rc']) {
      const [u, f] = SAX_KEYS[nm], pr = k[nm] || 0;
      const pos = pt(u, f, rTube(u) + 0.0055 - pr * 0.0022);
      R.oriented('sphere', pos, [0.0046, 0.0018, 0.0044], pr > 0.5 ? [0.98, 0.84, 0.48] : silver, 0.88, U, N, F);
    }
    // Octave key & thumb rest (back of body) + palm key
    const ok = SAX_KEYS.oct, th = SAX_KEYS.rth, plm = SAX_KEYS.palm;
    R.oriented('sphere', pt(ok[0], ok[1], -(rTube(ok[0]) + 0.0016)), [0.011, 0.0018, 0.010], ebony, 0.25, U, N, F);
    R.oriented('sphere', pt(ok[0] - 0.009, ok[1], -(rTube(ok[0]) + 0.0030) + k.oct * 0.0015), [0.006, 0.0018, 0.006], k.oct > 0.5 ? [0.98, 0.84, 0.48] : silver, 0.88, U, N, F);
    R.oriented('sphere', pt(plm[0], plm[1], rTube(plm[0]) + 0.0055 - k.palm * 0.0022), [0.0052, 0.0020, 0.0052], k.palm > 0.5 ? [0.98, 0.84, 0.48] : silver, 0.88, U, N, F);
    R.segment(pt(th[0] - 0.011, th[1] - 0.004, -(rTube(th[0]) + 0.001)), pt(th[0] - 0.011, th[1] - 0.004, -(rTube(th[0]) + 0.0185)), 0.0028, brass, 'limb', 0.90);
    R.oriented('sphere', pt(th[0] - 0.005, th[1] - 0.004, -(rTube(th[0]) + 0.0195)), [0.008, 0.0020, 0.007], brassBright, 0.90, U, N, F);
  }

  function draw(R, S, opts) {
    return WH.drawPlayer(R, S, opts, {
      female: false, gown: [0.048, 0.050, 0.062], ebony,
      hands: drawHands, instrument: drawSax,
    });
  }

  // Conical single-reed synth voice (cached PeriodicWave with integer harmonics 1..8)
  const saxWaves = new WeakMap();
  function getSaxWave(ctx) {
    if (!ctx.createPeriodicWave) return null;
    let w = saxWaves.get(ctx);
    if (!w) {
      const imag = new Float32Array([0, 1.0, 0.74, 0.54, 0.38, 0.24, 0.14, 0.08, 0.04]);
      w = ctx.createPeriodicWave(new Float32Array(imag.length), imag);
      saxWaves.set(ctx, w);
    }
    return w;
  }

  function playVoice(N, out, f, now, d, v, note) {
    const vNorm = clamp((note?.[3] ?? 86) / 127, 0.15, 1);
    const att = Math.min(0.026, d * 0.25), end = now + d + 0.095;
    const holdT = now + Math.max(att + 0.01, d - 0.02);
    const env = N.envelope(out, now, v, att, 0.88, [holdT, 0.76], end);
    const lp = N.filter(env, 'lowpass', Math.min(2600, f * 2.8), now, 1.5);
    lp.frequency.linearRampToValueAtTime(Math.min(4200, f * (3.8 + 2.4 * vNorm)), now + Math.min(0.045, d * 0.4));
    lp.frequency.setValueAtTime(Math.min(3400, f * 3.4), now + d);

    const wave = getSaxWave(N.ctx);
    const [osc] = N.oscillators(lp, now, end + 0.02, [[wave ? 'custom' : 'sawtooth', f], ['triangle', f * 0.9992, 0.28]]);
    if (wave && osc.setPeriodicWave) osc.setPeriodicWave(wave);

    if (d >= 0.32) {
      N.oscillators(osc.frequency, now, end + 0.02, [['sine', 5.2, f * 0.0055]]);
    }
    if (N.ctx.createBufferSource) {
      const bEnv = N.envelope(out, now, v * 0.24, 0.004, 0.8, null, now + 0.034);
      N.noise(N.filter(bEnv, 'bandpass', 2200, now, 2.0), now, now + 0.036);
    }
  }

  const Y = [0, 1, 0];
  const shot = (label, duration, at, offset, subject = null, width = 0.4, height = 0.4, arc = 0.22, push = 0.10, up = Y) =>
    ({ label, duration, at, offset, subject, width, height, arc, push, up });

  const cameraShots = [
    shot('Alto Saxophone · concert front', 7, [-0.02, 1.24, -0.25], [0.55, 0.16, -2.35], null, 1.4, 1.60),
    shot('Left hand · upper pearls & pinky table', 6, [-0.02, 1.26, -0.26], [0.54, 0.18, -0.62], 'left', 0.36, 0.36, 0.22, 0.10),
    shot('Right hand · lower stack & thumb hook', 6, [-0.05, 1.12, -0.26], [-0.58, 0.14, -0.64], 'right', 0.36, 0.36, -0.22, 0.10),
    shot('Both hands · brass keywork', 6, [-0.03, 1.20, -0.26], [0.56, 0.22, -0.80], 'hands', 0.72, 0.60, 0.22, 0.08),
    shot('Mouthpiece · gooseneck & neck strap', 5, [0, 1.50, -0.14], [0.68, 0.12, -0.82], 'mouthpiece', 0.56, 0.52, -0.20, 0.08),
    shot('Upward bell flare & J-bow', 5, [-0.10, 1.08, -0.34], [-0.46, 0.22, -0.88], 'bell', 0.56, 0.56, 0.22, 0.10),
    shot('Saxophonist · right three-quarter', 6, [-0.04, 1.24, -0.22], [-1.55, 0.22, -0.75], null, 1.20, 1.35, 0.24, 0.10),
    shot('Low U-bow · bell hero angle', 5, [-0.06, 0.98, -0.30], [0.40, -0.18, -0.92], null, 0.75, 0.70, -0.20, 0.10),
    shot('Over the saxophonist’s shoulder', 7, [-0.02, 1.32, -0.24], [0.64, 0.44, 0.76], 'hands', 0.88, 0.68, 0.22, 0.08),
    shot('Left profile · octave key & silhouette', 6, [-0.02, 1.28, -0.24], [1.55, 0.18, -0.45], null, 1.15, 1.35, -0.24, 0.10),
    shot('Stage · high reverse angle', 7, [0, 1.18, -0.18], [2.00, 1.10, 1.05], null, 1.60, 1.95, -0.24, -0.10),
    shot('Alto Saxophone · wide recital', 6, [-0.02, 1.22, -0.25], [-0.72, 0.22, -2.50], null, 1.45, 1.65, 0.20, 0.08),
  ];

  return {
    plan, stateAt, draw, playVoice, cameraShots, geometryAt,
    FINGER_LEN, THUMB_LEN, ARM_LEN, LIPS, BODY_TOP, BOW_BOT, SAX_KEYS,
    meshStats: () => ({ brassFloats: MESHES.brassMesh.length, throatFloats: MESHES.throatMesh.length }),
  };
})();
