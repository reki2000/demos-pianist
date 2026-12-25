'use strict';
/* 3D models, valve/keywork animations, articulated hands, and standing
 * performers for Bb Concert Trumpet and Bb Boehm Clarinet. */
window.BrassClarinetEngine = (() => {
  const { clamp, smooth, add, sub, mul, dot, cross, unit, rotAxis, FINGER_LEN, THUMB_LEN, FINGER_RADII, FINGER_RADII_F, THUMB_RADII, THUMB_RADII_F, ROOT, ARM_LEN, resultant, solveFinger, solveArm } = window.WindHands;

  const WS = window.WindShapes;
  const LIPS = [0, 1.525, -0.112];
  function instrumentFrame(kind) {
    if (kind === 'trumpet') {
      // Extends straight forward toward audience (-Z) with slight downward angle (~8 deg)
      const U = unit([0, -0.14, -0.99]);
      const L = [1, 0, 0];
      const N = unit(cross(L, U)); // upward out of pistons
      return { kind, O: LIPS, U, F: L, N, pt: (s, l = 0, n = 0) => add(LIPS, add(mul(U, s), add(mul(L, l), mul(N, n)))) };
    }
    // Clarinet: ~42 deg downward-forward
    const U = unit([0, -0.743, -0.669]);
    const L = [1, 0, 0];
    const N = unit(cross(L, U));
    return { kind, O: LIPS, U, F: L, N, pt: (s, l = 0, n = 0) => add(LIPS, add(mul(U, s), add(mul(L, l), mul(N, n)))) };
  }

  const CLARINET_KEYS = {
    reg: [0.205, 0.000, -0.0165],
    th:  [0.228, 0.000, -0.0150],
    l1:  [0.232, 0.000,  0.0165],
    l2:  [0.264, 0.000,  0.0165],
    l3:  [0.296, 0.000,  0.0165],
    l4:  [0.326, 0.015,  0.0110],
    r1:  [0.390, 0.000,  0.0165],
    r2:  [0.422, 0.000,  0.0165],
    r3:  [0.454, 0.000,  0.0165],
    pk:  [0.484, -0.015, 0.0110],
    rth: [0.420, -0.002, -0.0190],
  };

  function plan(kind, song) {
    const D = window.BRASS_CLARINET_DATA;
    const notes = song.notes.map((n, i) => ({
      i, t0: n[0], dur: n[1], t1: n[0] + n[1], pitch: n[2], vel: n[3],
      fingering: kind === 'trumpet' ? D.trumpetFingering(n[2]) : D.clarinetFingering(n[2]),
      label: kind === 'trumpet' ? D.trumpetLabel(n[2]) : D.clarinetLabel(n[2]),
    }));
    const dt = 1 / 30, count = Math.ceil((song.duration + 0.5) / dt) + 1;
    const exprTrack = [];
    let a = [0, 0], b = [0, 0];
    for (let k = 0; k < count; k++) {
      const t = k * dt;
      let energy = 0, pitchNorm = 0;
      for (const nt of notes) {
        if (t >= nt.t0 && t <= nt.t1) { energy = Math.max(energy, nt.vel / 127); pitchNorm = clamp((nt.pitch - 64) / 20, -1, 1); break; }
      }
      const target = [energy, pitchNorm];
      for (let j = 0; j < 2; j++) { a[j] += (target[j] - a[j]) * (1 - Math.exp(-dt / 0.25)); b[j] += (a[j] - b[j]) * (1 - Math.exp(-dt / 0.25)); }
      exprTrack.push(b.slice());
    }
    return { kind, song, notes, exprTrack, duration: song.duration };
  }

  function stateAt(P, t) {
    const tc = Number.isFinite(t) ? t : 0;
    const F = instrumentFrame(P.kind);
    const tr = P.exprTrack;
    const x = clamp(tc * 30, 0, Math.max(0, tr.length - 1)), idx = Math.floor(x), jdx = Math.min(idx + 1, tr.length - 1);
    const frac = smooth(x - idx), [energy, pitchNorm] = tr[idx].map((q, k) => q + (tr[jdx][k] - q) * frac);
    const phrase = Math.sin(tc * Math.PI * 2 / 6.4), breath = Math.sin(tc * Math.PI * 2 / 5.2);
    const yaw = phrase * (0.04 + 0.04 * energy), roll = Math.sin(tc * Math.PI * 2 / 10.5) * 0.028;
    const lean = 0.02 + energy * 0.03 - pitchNorm * 0.035;
    const rotate = p => rotAxis(rotAxis(rotAxis(p, [0, 0, 1], roll), [1, 0, 0], -lean), [0, 1, 0], yaw);
    const pivot = [0, 0.98, 0], offset = [phrase * 0.010, breath * 0.004, -energy * 0.008];
    const expression = { frame: { U: rotate([1, 0, 0]), V: rotate([0, 1, 0]), W: rotate([0, 0, 1]), O: sub(add(pivot, offset), rotate(pivot)) }, breath, energy };

    // Active fingering with smooth transition
    let cur = null, nxt = null;
    for (let i = 0; i < P.notes.length; i++) {
      if (P.notes[i].t0 <= tc) cur = P.notes[i];
      else { nxt = P.notes[i]; break; }
    }
    const keys = P.kind === 'trumpet' ? { v1: 0, v2: 0, v3: 0 } : { reg: 0, th: 0, l1: 0, l2: 0, l3: 0, r1: 0, r2: 0, r3: 0, pk: 0 };
    if (cur) Object.assign(keys, cur.fingering);
    if (nxt) {
      const lead = 0.045;
      if (tc >= nxt.t0 - lead && tc < nxt.t0) {
        const u = smooth((tc - (nxt.t0 - lead)) / lead);
        for (const k of Object.keys(keys)) keys[k] = keys[k] + (nxt.fingering[k] - keys[k]) * u;
      }
    }

    let handL, handR;
    const inF = v => unit(add(mul(F.U, v[0]), add(mul(F.F, v[1]), mul(F.N, v[2]))));
    if (P.kind === 'trumpet') {
      // Left hand grips valve casing from +L; Right hand fingers 1-3 sit atop pistons 1-3
      const buildH = isRight => {
        const wrist = isRight ? F.pt(0.2619, -0.0998, -0.0019) : F.pt(0.2187, 0.0800, -0.0882);
        const Y = isRight
          ? inF([-0.0125, 0.5985, 0.8010])
          : inF([0.7507, -0.3854, 0.5366]);
        const X0 = isRight ? inF([-0.9885, -0.1280, 0.0803]) : inF([-0.4631, 0.2724, 0.8434]), X = unit(sub(X0, mul(Y, dot(X0, Y))));
        let Z = unit(cross(X, Y));
        if (!isRight && dot(cross(X, Y), Z) > 0) Z = mul(Z, -1);
        if (isRight && dot(cross(X, Y), Z) < 0) Z = mul(Z, -1);
        const basis = [X, Y, Z];
        const hpt = p => add(wrist, add(mul(X, p[0]), add(mul(Y, p[1]), mul(Z, p[2]))));
        const targets = isRight
          ? [F.pt(0.215, 0, 0.0728 - keys.v1 * 0.014), F.pt(0.242, 0, 0.0728 - keys.v2 * 0.014), F.pt(0.269, 0, 0.0728 - keys.v3 * 0.014), F.pt(0.296, 0.000, 0.068)]
          : [F.pt(0.2578, 0.0104, -0.0036), F.pt(0.2846, 0.0003, -0.0129), F.pt(0.2861, 0.0107, -0.0500), F.pt(0.2765, 0.0063, -0.0664)];
        const thTgt = isRight ? F.pt(0.205, -0.0155, 0.022) : F.pt(0.2162, 0.0166, -0.0034);
        const thumbHint = isRight ? add(mul(Z, 0.60), mul(X, 0.80)) : add(mul(Z, 0.60), mul(X, 0.80));
        const fingers = targets.map((pt, i) => ({ ...solveFinger(hpt(ROOT[i]), pt, FINGER_LEN[i], Z), radii: FINGER_RADII[i] }));
        const th = solveFinger(hpt(ROOT[4]), thTgt, THUMB_LEN, thumbHint);
        return { model: 'brass', wrist, palmPos: hpt([0, 0.035, 0]), basis, fingers, thumb: th.points, thumbInfo: th };
      };
      handL = buildH(false); handR = buildH(true);
    } else {
      const K = CLARINET_KEYS;
      const keyPt = (spec, p) => F.pt(spec[0], spec[1], spec[2] + (1 - p) * 0.011 - p * 0.0025 + 0.0023);
      const buildH = isRight => {
        const wrist = isRight ? F.pt(0.4189, -0.0860, -0.0668) : F.pt(0.2511, 0.0932, -0.0516);
        const X0 = inF(isRight ? [-0.9331, -0.1593, 0.3225] : [-0.9714, -0.0591, 0.2300]);
        const Y = inF(isRight ? [0.2398, 0.3927, 0.8879] : [0.2259, -0.5287, 0.8182]), X = unit(sub(X0, mul(Y, dot(X0, Y))));
        let Z = unit(cross(X, Y));
        if (!isRight && dot(cross(X, Y), Z) > 0) Z = mul(Z, -1);
        if (isRight && dot(cross(X, Y), Z) < 0) Z = mul(Z, -1);
        const basis = [X, Y, Z];
        const hpt = p => add(wrist, add(mul(X, p[0]), add(mul(Y, p[1]), mul(Z, p[2]))));
        const targets = isRight
          ? [keyPt(K.r1, keys.r1), keyPt(K.r2, keys.r2), keyPt(K.r3, keys.r3), keyPt(K.pk, keys.pk)]
          : [keyPt(K.l1, keys.l1), keyPt(K.l2, keys.l2), keyPt(K.l3, keys.l3), keyPt(K.l4, 0)];
        const active = clamp(keys.th + keys.reg - keys.th * keys.reg, 0, 1);
        const thS = K.th[0] + keys.reg * (0.214 - K.th[0] + keys.th * (0.2240 - 0.214));
        const thBaseN = K.th[2] + keys.reg * (-0.0154 - K.th[2]) + active * 0.0025 + keys.reg * keys.th * 0.0011;
        const thN = thBaseN - 0.0082 - (1 - active) * 0.005;
        const thTgt = isRight ? F.pt(K.rth[0], K.rth[1], K.rth[2]) : F.pt(thS, 0, thN);
        const fingers = targets.map((pt, i) => ({ ...solveFinger(hpt(ROOT[i]), pt, FINGER_LEN[i], Z), radii: FINGER_RADII_F[i] }));
        const th = solveFinger(hpt(ROOT[4]), thTgt, THUMB_LEN, add(mul(Z, isRight ? 0.93 : 0.99), mul(X, isRight ? 0.36 : -0.14)));
        return { model: 'clarinet', wrist, palmPos: hpt([0, 0.035, 0]), basis, fingers, thumb: th.points, thumbInfo: th };
      };
      handL = buildH(false); handR = buildH(true);
    }

    const shL = [0.180, 1.39, -0.015], shR = [-0.180, 1.39, -0.015];
    const armL = solveArm(shL, handL.wrist, [0.55, -1.0, 0.15]);
    const armR = solveArm(shR, handR.wrist, [-0.55, -1.0, 0.15]);
    const head = P.kind === 'trumpet' ? window.WindHands.embouchure(LIPS, false, { pitch: 0.02 }) : window.WindHands.embouchure(LIPS, true, { pitch: 0.10 }, 0.011);
    return { kind: P.kind, time: tc, frame: F, keys, expression, head, handL, handR, armL, armR };
  }

  const brass = [.86, .68, .28], brassBright = [.96, .80, .38], silver = [.66, .68, .72], ebony = [.032, .034, .042];

  const drawHands = window.WindHands.handDrawer();

  const on = (l = 0, n = 0) => s => [s, l, n], ring = (s, r, w = 0.0035) => WS.turned([[s - w, r], [s - w * 0.4, r + 0.0014], [s + w * 0.4, r + 0.0014], [s + w, r]], on());
  const pipe = (path, r, opts) => WS.tube(path, path.map(() => r), { sides: 14, ...opts });
  /* B flat trumpet: mouthpiece, leadpipe out to the tuning slide and back into the third
   * valve; from the first valve back towards the player, round the bell bow and out to the bell. */
  const TRUMPET = (() => {
    const lead = [[0.072, 0, 0], [0.36, 0, 0], ...WS.bow([0.372, 0, 0], [0.372, 0, -0.056], [1, 0, 0]), [0.30, 0, -0.056], [0.272, 0, -0.050]];
    const bell = [[0.213, 0, -0.040], [0.195, 0.004, -0.041], [0.165, 0.010, -0.041], ...WS.bow([0.120, 0.013, -0.041], [0.120, 0.013, 0.028], [-1, 0, 0]),
      ...Array.from({ length: 34 }, (_, i) => [0.128 + 0.367 * (1 - Math.pow(1 - (i + 1) / 34, 1.7)), 0.013, 0.028])];
    const third = [[0.279, 0.004, -0.024], [0.300, 0.007, -0.024], ...WS.bow([0.318, 0.009, -0.016], [0.318, 0.009, -0.038], [1, 0, 0], 8), [0.300, 0.007, -0.040], [0.279, 0.004, -0.040]];
    const casings = [0.215, 0.242, 0.269].map(s => WS.turned([[-0.056, 0.0040], [-0.055, 0.0098], [-0.049, 0.0112], [-0.044, 0.0104], [0.038, 0.0104], [0.040, 0.0114], [0.046, 0.0114], [0.049, 0.0080], [0.050, 0.0046]], n => [s, 0, n], { up: [1, 0, 0] }));
    return {
      mouth: WS.cup(on(), { rim: 0.0135, length: 0.084, shank: 0.0056 }),
      brass: WS.merge(pipe(lead, 0.0060), pipe(third, 0.0048), casings, WS.tube(bell, WS.bellRadii(bell, 0.0062, 0.0615, 0.0125), { sides: 32, open: 0.16, rim: 0.0022 })),
      fittings: WS.merge(ring(0.090, 0.0072, 0.012), ring(0.340, 0.0072, 0.010), WS.turned([[0.330, 0.0066], [0.332, 0.0078], [0.350, 0.0078], [0.352, 0.0066]], on(0, -0.056)),
        pipe([[0.160, 0, 0.004], [0.160, 0.013, 0.024]], 0.0026), pipe([[0.335, 0, 0.004], [0.335, 0.013, 0.022]], 0.0026), pipe([[0.352, 0, -0.004], [0.352, 0, -0.052]], 0.0026)),
    };
  })();
  function drawTrumpet(R, S) {
    const F = S.frame, k = S.keys, L = WS.local(F);
    WS.draw(R, TRUMPET.mouth, silver, L, 0.92); WS.draw(R, TRUMPET.brass, brassBright, L, 0.92); WS.draw(R, TRUMPET.fittings, silver, L, 0.9);
    [0.215, 0.242, 0.269].forEach((s, i) => {
      const down = [k.v1, k.v2, k.v3][i], top = 0.068 - down * 0.014;
      R.segment(F.pt(s, 0, 0.046), F.pt(s, 0, top), 0.0036, silver, 'column', .85);
      R.oriented('sphere', F.pt(s, 0, top + 0.001), [0.0088, 0.0030, 0.0088], down > 0.5 ? [.98, .86, .52] : [.95, .93, .88], 0.7, F.U, F.N, F.F);
    });
  }

  /* Boehm clarinet: beaked mouthpiece with its cane reed underneath, barrel, two joints, bell. */
  const CLARINET = (() => {
    const beak = [[0, 0.0014, 0.0062], [0.004, 0.0024, 0.0070], [0.030, 0.0092, 0.0104], [0.040, 0.0108, 0.0112], [0.066, 0.0118, 0.0120], [0.078, 0.0122, 0.0122]];
    const rods = [[0.150, 0.345, 0.0125, 0.0080], [0.150, 0.345, -0.0125, 0.0080], [0.365, 0.565, 0.0130, 0.0085], [0.365, 0.565, -0.0130, 0.0085]];
    return {
      mouth: WS.tube(beak.map(([s, t]) => [s, 0, t - 0.0108 + Math.max(0, t - 0.0108) * -1]), beak.map(([, t, w]) => [w, t]), { sides: 22 }),
      reed: WS.tube([[0.001, 0, -0.0109], [0.020, 0, -0.0113], [0.040, 0, -0.0116], [0.070, 0, -0.0120]], [[0.0060, 0.0005], [0.0064, 0.0011], [0.0064, 0.0018], [0.0060, 0.0024]], { sides: 12 }),
      ligature: WS.merge(WS.turned([[0.040, 0.0118], [0.0405, 0.0130], [0.046, 0.0130], [0.0465, 0.0120]], on()), WS.turned([[0.053, 0.0120], [0.0535, 0.0134], [0.060, 0.0134], [0.0605, 0.0120]], on())),
      wood: WS.turned([[0.076, 0.0128], [0.078, 0.0146], [0.110, 0.0156], [0.142, 0.0146], [0.146, 0.0134], [0.352, 0.0138], [0.366, 0.0144], [0.560, 0.0150], [0.578, 0.0160], [0.600, 0.0190], [0.625, 0.0245], [0.648, 0.0325], [0.664, 0.0390], [0.670, 0.0395]], on(), { sides: 28, open: 0.095, rim: 0.0020, wall: 0.0040 }),
      rings: WS.merge(ring(0.079, 0.0140), ring(0.141, 0.0142), ring(0.355, 0.0140), ring(0.577, 0.0158), ring(0.666, 0.0390, 0.0022)),
      keys: WS.merge(rods.map(([a, b, l, n]) => pipe([[a, l, n], [b, l, n]], 0.0017, { sides: 8 })),
        rods.flatMap(([a, b, l, n]) => [0, 0.33, 0.67, 1].map(u => pipe([[a + (b - a) * u, l * 0.7, n * 0.7], [a + (b - a) * u, l * 1.06, n * 1.06]], 0.0020, { sides: 8 })))),
    };
  })();
  function drawClarinet(R, S) {
    const F = S.frame, K = CLARINET_KEYS, k = S.keys, L = WS.local(F);
    WS.draw(R, CLARINET.mouth, ebony, L, 0.35); WS.draw(R, CLARINET.reed, [.82, .68, .40], L); WS.draw(R, CLARINET.ligature, silver, L, 0.9);
    WS.draw(R, CLARINET.wood, ebony, L, 0.25); WS.draw(R, CLARINET.rings, silver, L, 0.9); WS.draw(R, CLARINET.keys, silver, L, 0.9);
    for (const [s, l, r] of [[0.172, 0.005, 0.0050], [0.190, -0.005, 0.0050], [0.345, -0.006, 0.0058], [0.500, 0.005, 0.0070], [0.525, -0.005, 0.0078], [0.550, 0.004, 0.0082]]) R.oriented('sphere', F.pt(s, l, 0.0155), [r, 0.0020, r], silver, 0.85, F.U, F.N, F.F);
    const regPress = k.reg || 0;
    R.bone(F.pt(0.205, 0, K.reg[2] + 0.002), F.pt(0.226, 0, -0.0154 + regPress * 0.0025), 0.0020, regPress > 0.5 ? [.96, .84, .52] : silver);
    for (const [name, spec] of Object.entries(K)) {
      if (name === 'rth') continue;
      const press = k[name] || 0;
      const sign = name === 'reg' || name === 'th' ? 1 : -1;
      const pos = F.pt(spec[0], spec[1], spec[2] + sign * press * 0.0025);
      R.oriented('sphere', pos, [0.0072, 0.0022, 0.0072], press > 0.5 ? [.96, .84, .52] : silver, 0.85, F.U, F.N, F.F);
    }
  }

  function draw(R, S, opts) {
    return window.WindHands.drawPlayer(R, S, opts, {
      female: S.kind === 'clarinet', gown: [.048, .072, .085], ebony, blow: S.kind === 'trumpet' ? 0.0150 : 0.0110,
      hands: drawHands, instrument: S.kind === 'trumpet' ? drawTrumpet : drawClarinet,
    });
  }

  return { plan, stateAt, draw };
})();
