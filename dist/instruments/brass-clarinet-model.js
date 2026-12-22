'use strict';
/* 3D models, valve/keywork animations, articulated hands, and standing
 * performers for Bb Concert Trumpet and Bb Boehm Clarinet. */
window.BrassClarinetEngine = (() => {
  const { clamp, smooth, add, sub, mul, dot, cross, unit, rotAxis, FINGER_LEN, THUMB_LEN, FINGER_RADII, FINGER_RADII_F, THUMB_RADII, THUMB_RADII_F, ROOT, ARM_LEN, resultant, solveFinger, solveArm } = window.WindHands;

  const LIPS = [0, 1.525, -0.120];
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
    if (P.kind === 'trumpet') {
      // Left hand grips valve casing from +L; Right hand fingers 1-3 sit atop pistons 1-3
      const buildH = isRight => {
        const wrist = isRight ? F.pt(0.248, -0.098, 0.036) : F.pt(0.194, 0.072, -0.052);
        const Y = isRight
          ? unit(add(mul(F.F, 0.80), mul(F.N, 0.60)))
          : unit(add(mul(F.U, 0.68), add(mul(F.F, -0.60), mul(F.N, 0.42))));
        const X = isRight ? mul(F.U, -1) : unit(sub(F.N, mul(Y, dot(F.N, Y))));
        let Z = unit(cross(X, Y));
        if (!isRight && dot(cross(X, Y), Z) > 0) Z = mul(Z, -1);
        if (isRight && dot(cross(X, Y), Z) < 0) Z = mul(Z, -1);
        const basis = [X, Y, Z];
        const hpt = p => add(wrist, add(mul(X, p[0]), add(mul(Y, p[1]), mul(Z, p[2]))));
        const targets = isRight
          ? [F.pt(0.215, 0, 0.0728 - keys.v1 * 0.014), F.pt(0.242, 0, 0.0728 - keys.v2 * 0.014), F.pt(0.269, 0, 0.0728 - keys.v3 * 0.014), F.pt(0.296, 0.000, 0.068)]
          : [F.pt(0.280, 0.004, -0.009), F.pt(0.2798, 0.002, -0.026), F.pt(0.2795, 0.003, -0.041), F.pt(0.278, 0.007, -0.052)];
        const thTgt = isRight ? F.pt(0.205, -0.0155, 0.022) : F.pt(0.215, 0.017, 0.016);
        const thumbHint = isRight ? add(mul(F.N, -0.7), mul(F.F, -0.7)) : add(mul(Z, 0.6), mul(F.N, 0.8));
        const fingers = targets.map((pt, i) => ({ ...solveFinger(hpt(ROOT[i]), pt, FINGER_LEN[i], Z), radii: FINGER_RADII[i] }));
        const th = solveFinger(hpt(ROOT[4]), thTgt, THUMB_LEN, thumbHint);
        return { model: 'brass', wrist, palmPos: hpt([0, 0.035, 0]), basis, fingers, thumb: th.points, thumbInfo: th };
      };
      handL = buildH(false); handR = buildH(true);
    } else {
      const K = CLARINET_KEYS;
      const keyPt = (spec, p) => F.pt(spec[0], spec[1], spec[2] + (1 - p) * 0.011 - p * 0.0025 + 0.0023);
      const buildH = isRight => {
        const wrist = isRight ? F.pt(0.432, -0.096, -0.026) : F.pt(0.258, 0.094, -0.030);
        const X = mul(F.U, -1);
        const Y = unit(add(mul(F.F, isRight ? 0.76 : -0.76), mul(F.N, 0.65)));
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
        const th = solveFinger(hpt(ROOT[4]), thTgt, THUMB_LEN, add(mul(F.F, isRight ? -0.8 : 0.8), mul(F.N, -0.6)));
        return { model: 'clarinet', wrist, palmPos: hpt([0, 0.035, 0]), basis, fingers, thumb: th.points, thumbInfo: th };
      };
      handL = buildH(false); handR = buildH(true);
    }

    const shL = [0.180, 1.39, -0.015], shR = [-0.180, 1.39, -0.015];
    const armL = solveArm(shL, handL.wrist, [0.55, -1.0, 0.15]);
    const armR = solveArm(shR, handR.wrist, [-0.55, -1.0, 0.15]);
    const head = { pos: [0, 1.592, -0.012], pitch: P.kind === 'trumpet' ? -0.04 : 0.14, yaw: Math.PI, roll: 0 };
    return { kind: P.kind, time: tc, frame: F, keys, expression, head, handL, handR, armL, armR };
  }

  const brass = [.86, .68, .28], brassBright = [.96, .80, .38], silver = [.84, .86, .90], ebony = [.032, .034, .042];

  const drawHands = window.WindHands.handDrawer();

  function drawTrumpet(R, S) {
    const F = S.frame, k = S.keys;
    // Mouthpiece + leadpipe + main tubing loop
    R.segment(F.pt(0.00), F.pt(0.055), 0.0085, silver, 'limb', .75);
    R.segment(F.pt(0.055), F.pt(0.365), 0.0068, brass, 'limb', .8);
    // Lower tuning slide loop
    R.segment(F.pt(0.115, 0, -0.058), F.pt(0.365, 0, -0.058), 0.0068, brass, 'limb', .8);
    R.segment(F.pt(0.365, 0, 0), F.pt(0.365, 0, -0.058), 0.0068, brass, 'limb', .8);
    R.segment(F.pt(0.115, 0, -0.058), F.pt(0.115, 0, 0.028), 0.0068, brass, 'limb', .8);
    // Upper bell pipe & flared brass bell!
    R.segment(F.pt(0.115, 0, 0.028), F.pt(0.415, 0, 0.028), 0.0095, brass, 'limb', .8);
    R.segment(F.pt(0.415, 0, 0.028), F.pt(0.495, 0, 0.028), 0.024, brassBright, 'limb', .8);
    R.oriented('sphere', F.pt(0.502, 0, 0.028), [0.012, 0.058, 0.058], brassBright, 0.92, F.U, F.N, F.F);
    R.oriented('sphere', F.pt(0.506, 0, 0.028), [0.004, 0.048, 0.048], [.22, .16, .06], 0.3, F.U, F.N, F.F);
    // 3 valve casings + animated pistons & pearl buttons
    const vx = [0.215, 0.242, 0.269], vp = [k.v1, k.v2, k.v3];
    for (let i = 0; i < 3; i++) {
      R.segment(F.pt(vx[i], 0, -0.048), F.pt(vx[i], 0, 0.046), 0.0105, brass, 'limb', .8);
      const top = 0.068 - vp[i] * 0.014;
      R.segment(F.pt(vx[i], 0, 0.044), F.pt(vx[i], 0, top), 0.0042, silver, 'limb', .75);
      R.oriented('sphere', F.pt(vx[i], 0, top + 0.002), [0.0085, 0.0025, 0.0085], vp[i] > 0.5 ? [.98, .86, .52] : [.95, .93, .88], 0.85, F.U, F.N, F.F);
    }
  }

  function drawClarinet(R, S) {
    const F = S.frame, K = CLARINET_KEYS, k = S.keys;
    // Mouthpiece + ligature + barrel + upper/lower grenadilla joints + flared bell
    R.segment(F.pt(0.00), F.pt(0.075), 0.0105, ebony, 'limb');
    R.oriented('sphere', F.pt(0.055), [0.008, 0.0125, 0.0125], silver, 0.9, F.U, F.N, F.F);
    R.segment(F.pt(0.075), F.pt(0.575), 0.0125, ebony, 'limb');
    R.segment(F.pt(0.575), F.pt(0.665), 0.024, ebony, 'limb');
    for (const [s, r] of [[0.080, 0.014], [0.145, 0.0145], [0.355, 0.0145], [0.575, 0.0165], [0.664, 0.032]]) {
      R.oriented('sphere', F.pt(s), [0.004, r, r], silver, 0.9, F.U, F.N, F.F);
    }
    R.bone(F.pt(0.18, 0.014, 0.005), F.pt(0.52, 0.015, 0.005), 0.0018, silver);
    R.bone(F.pt(0.18, -0.014, 0.005), F.pt(0.52, -0.015, 0.005), 0.0018, silver);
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
      female: S.kind === 'clarinet', gown: [.048, .072, .085], ebony,
      hands: drawHands, instrument: S.kind === 'trumpet' ? drawTrumpet : drawClarinet,
    });
  }

  return { plan, stateAt, draw };
})();
