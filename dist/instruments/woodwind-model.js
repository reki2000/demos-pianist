'use strict';
/* 3D geometry, motion planning, Boehm flute / Conservatoire oboe keywork,
 * articulated 5-digit closed-skin hands, and expressive standing performer
 * for Concert Flute and Oboe.
 *
 * Coordinate conventions match the host renderer (RecitalGL mirrors X):
 * planning +X = anatomical LEFT, planning -X = anatomical RIGHT, -Z = audience. */
window.WoodwindEngine = (() => {
  const { clamp, smooth, add, sub, mul, dot, cross, unit, rotAxis, FINGER_LEN, THUMB_LEN, FINGER_RADII, FINGER_RADII_F, THUMB_RADII, THUMB_RADII_F, ROOT, ARM_LEN, resultant, solveFinger, solveArm } = window.WindHands;

  const WS = window.WindShapes;
  const LIPS = [0, 1.525, -0.112];
  function instrumentFrame(kind) {
    if (kind === 'flute') {
      // Extends horizontally to player's anatomical right (planning -X), slight natural droop.
      const U = unit([-0.986, -0.115, -0.118]);
      const F = unit(cross([0, 1, 0], U)); // toward audience (-Z)
      const N = unit(cross(U, F));         // upward out of keys (+Y)
      const pt = (s, f = 0, n = 0) => add(LIPS, add(mul(U, s), add(mul(F, f), mul(N, n))));
      return { kind, O: LIPS, U, F, N, pt };
    }
    // Oboe: extends downward & forward (~38 deg from vertical).
    const U = unit([0, -0.788, -0.616]);
    const L = [1, 0, 0];                   // anatomical left (+X)
    const N = unit(cross(L, U));           // front normal out of keywork
    const pt = (s, l = 0, n = 0) => add(LIPS, add(mul(U, s), add(mul(L, l), mul(N, n))));
    return { kind, O: LIPS, U, F: L, N, pt };
  }

  // Key cup positions in instrument-local (s along bore, lateral, normal).
  const FLUTE_KEYS = {
    th: [0.200, -0.013, -0.007],
    l1: [0.195, 0.000, 0.014],
    l2: [0.228, 0.000, 0.014],
    l3: [0.258, 0.000, 0.014],
    l4: [0.285, 0.014, 0.010],
    r1: [0.345, 0.000, 0.014],
    r2: [0.375, 0.000, 0.014],
    r3: [0.405, 0.000, 0.014],
    r4eb: [0.435, 0.008, 0.012],
    r4cs: [0.452, 0.009, 0.011],
    r4c:  [0.464, 0.009, 0.011],
    rth: [0.365, 0.004, -0.0150],
  };
  const OBOE_KEYS = {
    oct1: [0.205, 0.000, -0.0135],
    oct2: [0.209, 0.0108, 0.0142],
    l1: [0.215, 0.000, 0.0135],
    l2: [0.245, 0.000, 0.0135],
    l3: [0.275, 0.000, 0.0135],
    l4: [0.305, 0.015, 0.010],
    r1: [0.365, 0.000, 0.0165],
    r2: [0.395, 0.000, 0.0165],
    r3: [0.425, 0.000, 0.0165],
    r4eb: [0.455, -0.015, 0.011],
    r4c:  [0.468, -0.015, 0.011],
    r4cs: [0.478, -0.015, 0.011],
    rth: [0.395, -0.002, -0.0190],
  };

  function keyVector(kind, fingering) {
    if (!fingering) return { th: 0, l1: 0, l2: 0, l3: 0, l4: 0, r1: 0, r2: 0, r3: 0, r4eb: 0, r4c: 0, r4cs: 0, oct1: 0, oct2: 0, halfHole: 0 };
    if (kind === 'flute') {
      return {
        th: fingering.th ? 1 : 0, l1: fingering.l1 ? 1 : 0, l2: fingering.l2 ? 1 : 0, l3: fingering.l3 ? 1 : 0, l4: fingering.l4 ? 1 : 0,
        r1: fingering.r1 ? 1 : 0, r2: fingering.r2 ? 1 : 0, r3: fingering.r3 ? 1 : 0,
        r4eb: fingering.r4 === 'eb' ? 1 : 0, r4c: fingering.r4 === 'c' ? 1 : 0, r4cs: fingering.r4 === 'cs' ? 1 : 0,
        oct1: 0, oct2: 0, halfHole: 0,
      };
    }
    return {
      th: fingering.oct === 1 ? 1 : 0,
      oct1: fingering.oct === 1 ? 1 : 0, oct2: fingering.oct === 2 ? 1 : 0,
      l1: fingering.l1 > 0 ? 1 : 0, halfHole: fingering.l1 === 0.5 ? 1 : 0,
      l2: fingering.l2 ? 1 : 0, l3: fingering.l3 ? 1 : 0, l4: fingering.l4 ? 1 : 0,
      r1: fingering.r1 ? 1 : 0, r2: fingering.r2 ? 1 : 0, r3: fingering.r3 ? 1 : 0,
      r4eb: fingering.r4 === 'eb' ? 1 : 0, r4c: fingering.r4 === 'c' ? 1 : 0, r4cs: fingering.r4 === 'cs' ? 1 : 0,
    };
  }

  function plan(kind, song) {
    const notes = song.notes.map((n, i) => ({
      i, t0: n[0], t1: n[0] + n[1], dur: n[1], pitch: n[2], vel: n[3] || 80,
      fingering: window.WoodwindFingering.lookup(kind, n[2]),
      label: window.WoodwindFingering.label(kind, n[2]),
    }));
    // Precompute 30 Hz two-pole low-pass phrasing track (deterministic seeking).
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
          pitch = clamp((nt.pitch - 72) / 14, -1, 1);
          const age = Math.max(0, time - nt.t0);
          accent = Math.max(accent, v * v * Math.exp(-age / 0.14));
        }
      }
      const tgt = [energy, accent, pitch];
      const taus = [0.26, 0.12, 0.30];
      for (let k = 0; k < 3; k++) {
        const al = 1 - Math.exp(-dt / taus[k]);
        a[k] += (tgt[k] - a[k]) * al;
        b[k] += (a[k] - b[k]) * al;
      }
      exprTrack.push(b.slice());
    }
    return { kind, song, notes, exprTrack, duration: song.duration };
  }

  function lowerBound(arr, t) {
    let lo = 0, hi = arr.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m].t0 < t) lo = m + 1; else hi = m; }
    return lo;
  }

  function expressionAt(P, t) {
    const tr = P.exprTrack;
    const tc = Number.isFinite(t) ? t : 0;
    const x = clamp(tc * 30, 0, Math.max(0, tr.length - 1)), i = Math.floor(x), j = Math.min(i + 1, tr.length - 1);
    const f = smooth(x - i), [energy, accent, pitch] = tr[i].map((q, k) => q + (tr[j][k] - q) * f);
    const phrase = Math.sin(t * Math.PI * 2 / 6.6), answer = Math.sin(t * Math.PI * 2 / 11.2 + 0.7), breath = Math.sin(t * Math.PI * 2 / 5.4);
    const yaw = phrase * (0.045 + 0.045 * energy) + answer * 0.025;
    const roll = answer * (0.032 + 0.030 * energy) + pitch * 0.025;
    const lean = 0.02 + energy * 0.035 + accent * 0.020 - pitch * 0.035 + phrase * 0.018;
    const rotate = p => rotAxis(rotAxis(rotAxis(p, [0, 0, 1], roll), [1, 0, 0], -lean), [0, 1, 0], yaw);
    const pivot = [0, 0.98, 0], offset = [phrase * (0.008 + 0.010 * energy), breath * 0.004 + pitch * 0.005, -energy * 0.008];
    const frame = { U: rotate([1, 0, 0]), V: rotate([0, 1, 0]), W: rotate([0, 0, 1]), O: sub(add(pivot, offset), rotate(pivot)) };
    return { frame, yaw, lean, roll, breath, energy, accent, pitch };
  }

  function keysAt(P, t) {
    const idx = lowerBound(P.notes, t + 1e-6) - 1;
    const cur = idx >= 0 ? P.notes[idx] : null;
    const nxt = idx + 1 < P.notes.length ? P.notes[idx + 1] : null;
    const sounding = cur && t >= cur.t0 && t <= cur.t1 ? cur : null;
    const base = keyVector(P.kind, (sounding || cur || nxt)?.fingering);
    // Smooth finger transitions over ~55 ms (or compressed for rapid 16th-note runs).
    let out = { ...base };
    if (nxt) {
      const gap = cur ? Math.max(0.01, nxt.t0 - cur.t0) : 0.25;
      const lead = Math.min(0.055, gap * 0.35);
      if (t >= nxt.t0 - lead && t < nxt.t0) {
        const u = smooth((t - (nxt.t0 - lead)) / Math.max(1e-4, lead));
        const dst = keyVector(P.kind, nxt.fingering);
        for (const k of Object.keys(out)) out[k] = out[k] + (dst[k] - out[k]) * u;
      }
    }
    return { keys: out, sounding, activeNote: sounding };
  }

  function buildHand(F, isRight, keys) {
    const kind = F.kind;
    let wrist, X, Y, Z;
    const inF = v => add(mul(F.U, v[0]), add(mul(F.F, v[1]), mul(F.N, v[2])));
    if (kind === 'flute') {
      if (!isRight) {
        // Left hand: wrist below/player-side of tube, palm facing tube & audience, fingers arching over keys l1..l4.
        wrist = F.pt(0.2407, -0.0773, -0.0563);
        X = inF([-0.8773, -0.3396, 0.3392]);
        Y = inF([0.1830, 0.4168, 0.8904]); X = unit(sub(X, mul(Y, dot(X, Y))));
        Z = unit(cross(X, Y));
        // Left hand mirrored parity: ensure det = -1 so HandSurface mirrors cleanly
        if (dot(cross(X, Y), Z) > 0) Z = mul(Z, -1);
      } else {
        // Right hand: wrist on audience-side & below tube, fingers arching back onto r1..r4.
        wrist = F.pt(0.3908, 0.0881, -0.0646);
        X = inF([-0.9305, 0.2254, 0.2888]);
        Y = inF([0.1583, -0.4637, 0.8718]); X = unit(sub(X, mul(Y, dot(X, Y))));
        Z = unit(cross(X, Y));
        if (dot(cross(X, Y), Z) < 0) Z = mul(Z, -1);
      }
    } else {
      // Oboe: left hand approaches from +L (anatomical left), right hand from -L (anatomical right).
      if (!isRight) {
        wrist = F.pt(0.2458, 0.0828, -0.0746);
        X = inF([-0.9849, 0.0529, 0.1648]);
        Y = inF([0.1290, -0.4108, 0.9025]); X = unit(sub(X, mul(Y, dot(X, Y))));
        Z = unit(cross(X, Y));
        if (dot(cross(X, Y), Z) > 0) Z = mul(Z, -1);
      } else {
        wrist = F.pt(0.4090, -0.0923, -0.0624);
        X = inF([-0.9990, 0.0392, 0.0209]);
        Y = inF([0.0375, 0.4935, 0.8690]); X = unit(sub(X, mul(Y, dot(X, Y))));
        Z = unit(cross(X, Y));
        if (dot(cross(X, Y), Z) < 0) Z = mul(Z, -1);
      }
    }
    const basis = [X, Y, Z];
    const hpt = p => add(wrist, add(mul(X, p[0]), add(mul(Y, p[1]), mul(Z, p[2]))));
    const palmPos = hpt([0, 0.035, 0]);
    const K = kind === 'flute' ? FLUTE_KEYS : OBOE_KEYS;
    const liftN = 0.011, pressDepth = kind === 'flute' ? 0.0024 : 0.0025, padOff = kind === 'flute' ? 0.0026 : 0.0023;

    const keyPt = (spec, press, extraU = 0, lift = liftN, extraL = 0, extraN = 0) => F.pt(spec[0] + extraU, spec[1] + extraL, spec[2] + (1 - press) * lift - press * pressDepth + padOff + extraN);
    let fingerTargets, thumbTarget, bendHint, thumbHint;
    bendHint = Z;
    if (kind === 'flute') {
      if (!isRight) {
        fingerTargets = [
          { pt: keyPt(K.l1, keys.l1), p: keys.l1 },
          { pt: keyPt(K.l2, keys.l2), p: keys.l2 },
          { pt: keyPt(K.l3, keys.l3), p: keys.l3 },
          { pt: keyPt(K.l4, keys.l4, 0, 0.007, 0, 0.0012), p: keys.l4 },
        ];
        thumbTarget = F.pt(K.th[0], K.th[1] - 0.011 - (1 - keys.th) * 0.004, K.th[2] - 0.008 - (1 - keys.th) * 0.004);
        thumbHint = add(mul(Z, 0.75), mul(X, 0.66));
      } else {
        const wC = keys.r4c, wCs = keys.r4cs, wEb = clamp(1 - wC - wCs, 0, 1);
        const r4spec = [0, 1, 2].map(j => wEb * K.r4eb[j] + wC * K.r4c[j] + wCs * K.r4cs[j]);
        const r4p = clamp(keys.r4eb + keys.r4c + keys.r4cs, 0, 1);
        const r4ExtraN = 0.0014 * wC + 0.0008 * wCs;
        fingerTargets = [
          { pt: keyPt(K.r1, keys.r1), p: keys.r1 },
          { pt: keyPt(K.r2, keys.r2), p: keys.r2 },
          { pt: keyPt(K.r3, keys.r3), p: keys.r3 },
          { pt: keyPt(r4spec, r4p, 0, liftN, 0, r4ExtraN), p: r4p },
        ];
        thumbTarget = F.pt(K.rth[0], K.rth[1], K.rth[2]);
        thumbHint = add(mul(Z, 0.83), mul(X, 0.56));
      }
    } else {
      if (!isRight) {
        // Half-hole: roll LH1 downward (+0.0055 along U) to uncover top vent.
        const l1Shift = keys.halfHole * 0.0055 - keys.oct2 * 0.0040;
        const l1Lat = keys.oct2 * 0.0040;
        fingerTargets = [
          { pt: keyPt(K.l1, keys.l1, l1Shift, liftN, l1Lat), p: keys.l1 },
          { pt: keyPt(K.l2, keys.l2), p: keys.l2 },
          { pt: keyPt(K.l3, keys.l3), p: keys.l3 },
          { pt: keyPt(K.l4, keys.l4), p: keys.l4 },
        ];
        thumbTarget = F.pt(K.oct1[0], K.oct1[1] + (1 - keys.oct1) * 0.004, K.oct1[2] - 0.0115 - (1 - keys.oct1) * 0.004);
        thumbHint = add(mul(Z, 0.66), mul(X, -0.75));
      } else {
        const wC = keys.r4c, wCs = keys.r4cs, wEb = clamp(1 - wC - wCs, 0, 1);
        const r4spec = [0, 1, 2].map(j => wEb * K.r4eb[j] + wC * K.r4c[j] + wCs * K.r4cs[j]);
        const r4p = clamp(keys.r4eb + keys.r4c + keys.r4cs, 0, 1);
        const r4ExtraN = 0.0012 * wC + 0.0018 * wCs;
        fingerTargets = [
          { pt: keyPt(K.r1, keys.r1), p: keys.r1 },
          { pt: keyPt(K.r2, keys.r2), p: keys.r2 },
          { pt: keyPt(K.r3, keys.r3), p: keys.r3 },
          { pt: keyPt(r4spec, r4p, 0, liftN, 0, r4ExtraN), p: r4p },
        ];
        thumbTarget = F.pt(K.rth[0], K.rth[1], K.rth[2]);
        thumbHint = add(mul(Z, 0.39), mul(X, 0.92));
      }
    }

    const fr = kind === 'flute' ? FINGER_RADII_F : FINGER_RADII;
    const fingers = fingerTargets.map((t, i) => {
      const f = solveFinger(hpt(ROOT[i]), t.pt, FINGER_LEN[i], bendHint);
      return { ...f, radii: fr[i], press: t.p, contact: t.p > 0.5 };
    });
    const th = solveFinger(hpt(ROOT[4]), thumbTarget, THUMB_LEN, thumbHint);
    return { model: 'woodwind', wrist, palmPos, basis, fingers, thumb: th.points, thumbInfo: th };
  }

  function stateAt(P, t) {
    const F = instrumentFrame(P.kind);
    const expr = expressionAt(P, t);
    const { keys, sounding, activeNote } = keysAt(P, t);
    const handL = buildHand(F, false, keys);
    const handR = buildHand(F, true, keys);

    // Shoulders (anatomical left = +X, anatomical right = -X)
    const shL = [0.180, 1.39, -0.015], shR = [-0.180, 1.39, -0.015];
    const hintL = P.kind === 'flute' ? [0.35, -1.0, -0.15] : [0.55, -1.0, 0.10];
    const hintR = P.kind === 'flute' ? [-0.95, -0.65, 0.20] : [-0.55, -1.0, 0.10];
    const armL = solveArm(shL, handL.wrist, hintL);
    const armR = solveArm(shR, handR.wrist, hintR);

    // Head pose (balanced adult head, embouchure aligned to lips)
    // The lips stay on the lip plate or around the reed, whatever the head does.
    const head = P.kind === 'flute'
      ? window.WindHands.embouchure(add(F.O, [0, 0.0085, 0.0105]), true, { pitch: 0.08 + expr.accent * 0.04, yaw: Math.PI + 0.16, roll: -0.09 + expr.roll * 0.35 })
      : window.WindHands.embouchure(F.O, false, { pitch: 0.12 + expr.accent * 0.05 - expr.pitch * 0.04, yaw: Math.PI, roll: expr.roll * 0.35 }, 0.006);

    return {
      kind: P.kind, time: t, frame: F, expression: expr, keys,
      sounding: sounding ? [sounding] : [],
      activeNotes: activeNote ? [activeNote.pitch] : [],
      handL, handR, armL, armR, head,
    };
  }

  // ---- Drawing ----
  const silver = [.64, .66, .70], silverBright = [.70, .72, .76], ebony = [.038, .038, .045],
    cane = [.78, .64, .38], cork = [.52, .36, .20];

  const at = (l = 0, n = 0) => s => [s, l, n], ring = (s, r, w = 0.0035) => WS.turned([[s - w, r], [s - w * 0.4, r + 0.0014], [s + w * 0.4, r + 0.0014], [s + w, r]], at());
  // Rods with posts along the bore: [from, to, lateral, normal]
  const rods = list => WS.merge(list.map(([a, b, l, n, r = 0.0017]) => WS.tube([[a, l, n], [b, l, n]], [r, r], { sides: 8 })),
    list.flatMap(([a, b, l, n]) => [0, 0.33, 0.67, 1].map(u => a + (b - a) * u).map(s => WS.tube([[s, l * 0.55, n * 0.55], [s, l * 1.06, n * 1.06]], [0.0022, 0.0018], { sides: 8 }))));
  const FLUTE = {
    tube: WS.merge(WS.turned([[-0.166, 0.004], [-0.165, 0.0085], [-0.160, 0.0100], [-0.150, 0.0100], [-0.149, 0.0091], [0.06, 0.0095], [0.150, 0.0097], [0.505, 0.0097], [0.517, 0.0097]], at(), { open: 0.05, rim: 0.0012, wall: 0.0012 }),
      ring(0.110, 0.0098, 0.010), ring(0.440, 0.0099), ring(0.512, 0.0099)),
    keys: rods([[0.165, 0.425, 0.0095, 0.0088], [0.435, 0.500, 0.0095, 0.0088], [0.185, 0.300, -0.0110, 0.0060]]),
  };
  const OBOE = {
    // The reed: two flat blades of cane bound to a staple in the cork.
    reed: WS.tube([[0, 0, 0], [0.004, 0, 0], [0.016, 0, 0], [0.026, 0, 0]], [[0.0034, 0.0007], [0.0036, 0.0013], [0.0032, 0.0022], [0.0024, 0.0024]], { sides: 14 }),
    thread: WS.turned([[0.022, 0.0022], [0.024, 0.0028], [0.042, 0.0030], [0.044, 0.0024]], at()),
    cork: WS.turned([[0.043, 0.0030], [0.045, 0.0037], [0.070, 0.0044]], at()),
    wood: WS.turned([[0.066, 0.0050], [0.067, 0.0092], [0.072, 0.0098], [0.082, 0.0094], [0.086, 0.0080], [0.285, 0.0098], [0.300, 0.0112], [0.515, 0.0128], [0.530, 0.0135], [0.560, 0.0175], [0.590, 0.0215], [0.612, 0.0226], [0.622, 0.0210]], at(), { open: 0.07, rim: 0.0020, wall: 0.0045 }),
    rings: WS.merge(ring(0.068, 0.0085), ring(0.290, 0.0104), ring(0.516, 0.0130), ring(0.575, 0.0198, 0.0025)),
    keys: rods([[0.110, 0.285, 0.0105, 0.0070], [0.110, 0.285, -0.0105, 0.0070], [0.300, 0.500, 0.0125, 0.0080], [0.300, 0.500, -0.0125, 0.0080]]),
  };

  function drawFlute(R, S) {
    const F = S.frame, K = FLUTE_KEYS, k = S.keys, L = WS.local(F);
    WS.draw(R, FLUTE.tube, silver, L, 0.9); WS.draw(R, FLUTE.keys, silverBright, L, 0.9);
    // Lip plate curved around the head joint, with the blow hole in the middle
    R.oriented('sphere', F.pt(0, 0, 0.0040), [0.0170, 0.0082, 0.0125], silverBright, 0.9, F.U, F.N, F.F);
    R.oriented('sphere', F.pt(0, 0.0015, 0.0116), [0.0062, 0.0012, 0.0048], [0.02, 0.02, 0.025], 0, F.U, F.N, F.F);
    for (const s of [0.170, 0.315, 0.483]) R.oriented('sphere', F.pt(s, 0, 0.0125), [0.0080, 0.0022, 0.0080], silverBright, 0.85, F.U, F.N, F.F);
    for (const [name, spec] of Object.entries(K)) {
      if (name === 'rth') continue;
      const press = k[name] || 0;
      const pos = F.pt(spec[0], spec[1], spec[2] - press * 0.0024);
      const rad = name.startsWith('r4') || name === 'l4' ? 0.0062 : 0.0085;
      R.oriented('sphere', pos, [rad, 0.0025, rad], press > 0.5 ? [.96, .84, .52] : silverBright, 0.85, F.U, F.N, F.F);
    }
  }

  function drawOboe(R, S) {
    const F = S.frame, K = OBOE_KEYS, k = S.keys, L = WS.local(F);
    WS.draw(R, OBOE.reed, cane, L); WS.draw(R, OBOE.thread, [.46, .10, .09], L); WS.draw(R, OBOE.cork, cork, L);
    WS.draw(R, OBOE.wood, ebony, L, 0.25); WS.draw(R, OBOE.rings, silverBright, L, 0.9); WS.draw(R, OBOE.keys, silverBright, L, 0.9);
    for (const [s, l] of [[0.140, 0.006], [0.165, -0.006], [0.185, 0.005], [0.325, 0.005], [0.345, -0.005], [0.495, 0.004], [0.545, 0]]) R.oriented('sphere', F.pt(s, l, 0.0125 + (s > 0.29 ? 0.002 : 0) + (s > 0.54 ? 0.003 : 0)), [0.0062, 0.0020, 0.0062], silverBright, 0.85, F.U, F.N, F.F);
    for (const [name, spec] of Object.entries(K)) {
      if (name === 'rth') continue;
      const press = k[name] || 0;
      const pos = F.pt(spec[0], spec[1], spec[2] - press * 0.0025);
      const rad = name.startsWith('r4') || name === 'l4' || name.startsWith('oct') ? 0.0055 : 0.0075;
      const col = (name === 'l1' && k.halfHole > 0.5) ? [.98, .75, .42] : press > 0.5 ? [.96, .84, .52] : silverBright;
      R.oriented('sphere', pos, [rad, 0.0022, rad], col, 0.85, F.U, F.N, F.F);
    }
  }

  const drawHands = window.WindHands.handDrawer();
  function draw(R, S, opts) {
    return window.WindHands.drawPlayer(R, S, opts, {
      female: S.kind === 'flute', gown: S.kind === 'flute' ? [.052, .058, .105] : [.115, .042, .058], ebony,
      necklace: true, roll: true, ears: true, blow: S.kind === 'flute' ? 0 : 0.0050, hands: drawHands, instrument: S.kind === 'flute' ? drawFlute : drawOboe,
    });
  }

  return { plan, stateAt, draw, instrumentFrame, FLUTE_KEYS, OBOE_KEYS, FINGER_LEN, THUMB_LEN, ARM_LEN };
})();
