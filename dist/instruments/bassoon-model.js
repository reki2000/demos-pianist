'use strict';
/* 3D model, ten-finger key kinematics, articulated hands, expressive standing
 * performer, double-reed synthesis and cinematic shots for the Heckel bassoon.
 *
 * Coordinate conventions match the host renderer (RecitalGL mirrors X):
 * planning +X = anatomical LEFT (the bell stands on this side), -X = anatomical
 * RIGHT, -Z = audience. The wing and boot joints form column A; the long joint
 * with the bell is column B, joined to A by the U-shaped boot. The tone holes
 * face the audience (+N); both hands reach around the instrument from the
 * player's side and the thumbs work the levers on the back (-N). */
window.BassoonEngine = (() => {
  const WH = window.WindHands;
  const { clamp, smooth, add, sub, mul, dot, cross, unit, rotAxis, FINGER_LEN, THUMB_LEN, FINGER_RADII_F, THUMB_RADII_F, ROOT, ARM_LEN, solveFinger, solveArm } = WH;
  const BD = window.BASSOON_DATA;

  const WS = window.WindShapes;
  const LIPS = [0, 1.525, -0.112];
  const O = [0, 1.37, -0.235];                       // top of the wing joint (bocal socket)
  const U = unit([-0.13, -0.965, -0.22]);            // bore direction: down the wing joint to the right hip
  const LAT = unit(sub([1, 0, 0], mul(U, U[0])));
  const N = unit(cross(LAT, U));                     // out of the tone holes, toward the audience
  const BELL_L = 0.060, BELL_N = 0.052;              // axis of column B in (l, n)
  const WING_END = 0.62, BOOT_END = 0.80, BELL_TOP = -0.43; // the bell rises past the head

  const rWing = s => 0.0135 + 0.0150 * clamp(s / WING_END, 0, 1);
  const rLong = s => (s > -0.10 ? 0.0170 + 0.0060 * clamp((s + 0.10) / 0.90, 0, 1) : 0.0170 + 0.0090 * Math.pow(clamp((-0.10 - s) / 0.30, 0, 1), 1.2));

  function instrumentFrame() {
    return { kind: 'bassoon', O, U, F: LAT, N, pt: (s, l = 0, n = 0) => add(O, add(mul(U, s), add(mul(LAT, l), mul(N, n)))) };
  }

  // Reed tip in instrument-local (s, l, n): exactly the lip contact point.
  const rel = sub(LIPS, O);
  const REED_TIP = [dot(rel, U), dot(rel, LAT), dot(rel, N)];

  // ---- Keywork layout (instrument-local s, l, n) ----
  const HOLE_S = { L: [0.090, 0.124, 0.158], R: [0.300, 0.336, 0.372] };
  const LP_KEYS = { 'G#': [0.184, 0.009], 'C#': [0.194, 0.010], 'Eb': [0.204, 0.009] };
  const RP_KEYS = { 'C#': [0.394, -0.010], 'Eb': [0.404, -0.012], 'E': [0.414, -0.012], 'F#': [0.424, -0.010] };
  const LT_KEYS = { w: 0.080, a: 0.098, c: 0.116, d: 0.134, D: 0.148, C: 0.162, B: 0.176, Bb: 0.190 };
  const RT_KEYS = { e: 0.312, 'f#': 0.332, ab: 0.352, bb: 0.372 };
  const THUMB_BACK = { L: [0.014, -0.011], R: [-0.014, -0.011] };   // (l, n) of the thumb levers
  const thumbBackN = s => -(rWing(s) + 0.0050);
  const REST = { L: [0.120, 0.020, thumbBackN(0.120)], R: [0.342, -0.020, thumbBackN(0.342)] };
  const LIFT = 0.0085, PINKY_LIFT = 0.0055, PRESS = 0.0022;

  const holeN = s => rWing(s) + 0.0020;

  // ---- Keys ----
  const ZERO_KEYS = () => ({ h: [0, 0, 0, 0, 0, 0], lp: 0, lpPos: [0.197, 0, 0], rp: 0, rpPos: [0.410, 0, 0], lt: 0, ltPos: REST.L.slice(), rt: 0, rtPos: REST.R.slice(), ltLift: 0, rtLift: 0 });

  function keyVector(fg) {
    const k = ZERO_KEYS();
    if (!fg) return k;
    for (let i = 0; i < 3; i++) { k.h[i] = fg.lh[i]; k.h[3 + i] = fg.rh[i]; }
    const lpl = fg.lp ? LP_KEYS[fg.lp] : LP_KEYS['C#'], rpl = fg.rp ? RP_KEYS[fg.rp] : RP_KEYS['E'];
    k.lp = fg.lp ? 1 : 0; k.lpPos = [lpl[0], lpl[1], rWing(lpl[0]) + 0.0065];
    k.rp = fg.rp ? 1 : 0; k.rpPos = [rpl[0], rpl[1], rWing(rpl[0]) + 0.0065];
    if (fg.lt) { k.lt = 1; k.ltPos = [LT_KEYS[fg.lt], THUMB_BACK.L[0], thumbBackN(LT_KEYS[fg.lt])]; }
    if (fg.rt) { k.rt = 1; k.rtPos = [RT_KEYS[fg.rt], THUMB_BACK.R[0], thumbBackN(RT_KEYS[fg.rt])]; }
    return k;
  }

  function blendKeys(a, b, u) {
    const m = (x, y) => x + (y - x) * u, mv = (x, y) => x.map((v, i) => m(v, y[i]));
    return {
      h: mv(a.h, b.h), lp: m(a.lp, b.lp), lpPos: mv(a.lpPos, b.lpPos), rp: m(a.rp, b.rp), rpPos: mv(a.rpPos, b.rpPos),
      lt: m(a.lt, b.lt), ltPos: mv(a.ltPos, b.ltPos), rt: m(a.rt, b.rt), rtPos: mv(a.rtPos, b.rtPos),
      ltLift: 0, rtLift: 0,
    };
  }

  // Single source of truth for every contact point and landmark; drawing and hand IK both read it.
  function geometryAt(F, keys) {
    const padHole = (s, press) => F.pt(s, 0, holeN(s) + 0.0020 + (1 - press) * LIFT);
    const padKey = (pos, press) => F.pt(pos[0], pos[1], pos[2] - press * PRESS + 0.0032 + (1 - press) * PINKY_LIFT);
    const left = [0, 1, 2].map(i => padHole(HOLE_S.L[i], keys.h[i]));
    left.push(padKey(keys.lpPos, keys.lp));
    const right = [0, 1, 2].map(i => padHole(HOLE_S.R[i], keys.h[3 + i]));
    right.push(padKey(keys.rpPos, keys.rp));
    // Thumbs reach the back levers from the player's side: pressing moves toward the tube (+N).
    const thumb = (pos, press, lift) => F.pt(pos[0], pos[1], pos[2] + press * PRESS - (1 - press) * 0.005 - 0.0090 - lift);
    const leftThumb = thumb(keys.ltPos, keys.lt, keys.ltLift), rightThumb = thumb(keys.rtPos, keys.rt, keys.rtLift);
    const bocalTip = F.pt(REED_TIP[0], REED_TIP[1], REED_TIP[2]);
    const bocalSocket = F.pt(0.008);
    const bellTop = F.pt(BELL_TOP, BELL_L, BELL_N);
    return { left, right, leftThumb, rightThumb, bocalTip, bocalSocket, bellTop, keys };
  }

  // ---- Plan / expression ----
  function plan(song) {
    const notes = song.notes.map((n, i) => ({
      i, t0: n[0], t1: n[0] + n[1], dur: n[1], pitch: n[2], vel: n[3] || 80,
      fingering: BD.fingering(n[2]), label: BD.label(n[2]),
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
          pitch = clamp((nt.pitch - 53) / 19, -1, 1);
          accent = Math.max(accent, v * v * Math.exp(-Math.max(0, time - nt.t0) / 0.14));
        }
      }
      const tgt = [energy, accent, pitch], taus = [0.28, 0.12, 0.32];
      for (let k = 0; k < 3; k++) {
        const al = 1 - Math.exp(-dt / taus[k]);
        a[k] += (tgt[k] - a[k]) * al;
        b[k] += (a[k] - b[k]) * al;
      }
      exprTrack.push(b.slice());
    }
    return { kind: 'bassoon', song, notes, exprTrack, duration: song.duration };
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
    const phrase = Math.sin(tc * Math.PI * 2 / 6.6), answer = Math.sin(tc * Math.PI * 2 / 11.2 + 0.7), breath = Math.sin(tc * Math.PI * 2 / 5.4);
    const yaw = phrase * (0.030 + 0.030 * energy) + answer * 0.018;
    const roll = answer * (0.022 + 0.020 * energy);
    const lean = 0.016 + energy * 0.026 + accent * 0.014 - pitch * 0.020 + phrase * 0.012;
    const rotate = p => rotAxis(rotAxis(rotAxis(p, [0, 0, 1], roll), [1, 0, 0], -lean), [0, 1, 0], yaw);
    const pivot = [0, 0.98, 0], offset = [phrase * (0.006 + 0.008 * energy), breath * 0.004 + pitch * 0.004, -energy * 0.006];
    const frame = { U: rotate([1, 0, 0]), V: rotate([0, 1, 0]), W: rotate([0, 0, 1]), O: sub(add(pivot, offset), rotate(pivot)) };
    return { frame, yaw, lean, roll, breath, energy, accent, pitch };
  }

  function keysAt(P, t) {
    const idx = lowerBound(P.notes, t + 1e-6) - 1;
    const cur = idx >= 0 ? P.notes[idx] : null;
    const nxt = idx + 1 < P.notes.length ? P.notes[idx + 1] : null;
    const sounding = cur && t >= cur.t0 && t <= cur.t1 ? cur : null;
    const held = sounding || cur || nxt;
    let keys = keyVector(held?.fingering);
    // Smooth finger transitions over ~60 ms (shorter for rapid runs); the thumbs lift between levers.
    if (nxt && nxt !== held) {
      const gap = cur ? Math.max(0.01, nxt.t0 - cur.t0) : 0.25;
      const lead = Math.min(0.06, gap * 0.4);
      if (t >= nxt.t0 - lead && t < nxt.t0) {
        const u = smooth((t - (nxt.t0 - lead)) / Math.max(1e-4, lead));
        keys = blendKeys(keys, keyVector(nxt.fingering), u);
        const arc = Math.sin(Math.PI * u) * 0.004;
        const ltChange = held.fingering.lt !== nxt.fingering.lt, rtChange = held.fingering.rt !== nxt.fingering.rt;
        keys.ltLift = ltChange ? arc : 0;
        keys.rtLift = rtChange ? arc : 0;
      }
    }
    return { keys, sounding, activeNote: sounding };
  }

  // ---- Hands ----
  // Wrist positions slide slightly with the thumb lever so the thumb stays within reach.
  function buildHand(F, isRight, geom) {
    const keys = geom.keys;
    const inF = v => unit(add(mul(F.U, v[0]), add(mul(F.F, v[1]), mul(F.N, v[2]))));
    let wrist, X, Y, Z;
    if (!isRight) {
      wrist = F.pt(0.1515 + 0.18 * (keys.ltPos[0] - 0.135), 0.0866, -0.0599);
      X = inF([-0.9850, 0.1504, 0.0843]);
      Y = inF([0.0048, -0.4648, 0.8854]);
      Z = unit(cross(X, Y));
      if (dot(cross(X, Y), Z) > 0) Z = mul(Z, -1);
    } else {
      wrist = F.pt(0.3530 + 0.12 * (keys.rtPos[0] - 0.342), -0.0905, -0.0461);
      X = inF([-0.9413, -0.1910, 0.2785]);
      Y = inF([0.1533, 0.4933, 0.8562]);
      Z = unit(cross(X, Y));
      if (dot(cross(X, Y), Z) < 0) Z = mul(Z, -1);
    }
    X = unit(sub(X, mul(Y, dot(X, Y))));
    const basis = [X, Y, Z];
    const hpt = p => add(wrist, add(mul(X, p[0]), add(mul(Y, p[1]), mul(Z, p[2]))));
    const targets = isRight ? geom.right : geom.left;
    const press = isRight ? [keys.h[3], keys.h[4], keys.h[5], keys.rp] : [keys.h[0], keys.h[1], keys.h[2], keys.lp];
    const bendHint = Z;
    const thumbHint = isRight ? add(mul(Z, 0.92), mul(X, 0.39)) : add(mul(Z, 0.81), mul(X, 0.58));
    const fingers = targets.map((pt, i) => {
      const f = solveFinger(hpt(ROOT[i]), pt, FINGER_LEN[i], bendHint);
      return { ...f, radii: FINGER_RADII_F[i], press: press[i], contact: press[i] > 0.5 };
    });
    const th = solveFinger(hpt(ROOT[4]), isRight ? geom.rightThumb : geom.leftThumb, THUMB_LEN, thumbHint);
    return { model: 'woodwind', wrist, palmPos: hpt([0, 0.035, 0]), basis, fingers, thumb: th.points, thumbInfo: th };
  }

  function stateAt(P, t) {
    const tc = Number.isFinite(t) ? t : 0;
    const F = instrumentFrame();
    const expr = expressionAt(P, tc);
    const { keys, sounding, activeNote } = keysAt(P, tc);
    const geom = geometryAt(F, keys);
    const handL = buildHand(F, false, geom);
    const handR = buildHand(F, true, geom);
    const shL = [0.180, 1.39, -0.015], shR = [-0.180, 1.39, -0.015];
    const armL = solveArm(shL, handL.wrist, [0.55, -1.0, 0.10]);
    const armR = solveArm(shR, handR.wrist, [-0.55, -1.0, 0.10]);
    const head = WH.embouchure(geom.bocalTip, true, { pitch: 0.08, yaw: Math.PI, roll: expr.roll * 0.3 }, 0.007);
    const mid = mul(add(handL.palmPos, handR.palmPos), 0.5);
    return {
      kind: 'bassoon', time: tc, frame: F, expression: expr, keys,
      sounding: sounding ? [sounding] : [],
      activeNotes: activeNote ? [activeNote.pitch] : [],
      activeNote, handL, handR, armL, armR, head, geom,
      cameraSubjects: {
        left: handL.palmPos, right: handR.palmPos, leftThumb: handL.thumb[3], bocalTip: geom.bocalTip,
        hands: mid, bellTop: geom.bellTop,
      },
    };
  }

  // ---- Drawing ----
  const wood = [0.40, 0.19, 0.085], woodDark = [0.30, 0.135, 0.055], maple = [0.62, 0.38, 0.17];
  const silver = [0.66, 0.68, 0.72], silverBright = [0.70, 0.72, 0.76], ivory = [0.94, 0.92, 0.84], cane = [0.80, 0.64, 0.36], ebony = [0.036, 0.036, 0.042];
  const drawHands = WH.handDrawer();

  /* Reed, S-shaped bocal, wing joint, boot with its two bores, long joint and bell. */
  const BASSOON = (() => {
    const col = (l, n) => s => [s, l, n], ring = (s, r, l = 0, n = 0, w = 0.004) => WS.turned([[s - w, r], [s - w * 0.5, r + 0.0016], [s + w * 0.5, r + 0.0016], [s + w, r]], col(l, n));
    const tip = REED_TIP, away = unit([dot([0, -0.10, -1], U), dot([0, -0.10, -1], LAT), dot([0, -0.10, -1], N)]), on = d => add(tip, mul(away, d));
    const bocal = WS.curve([on(0.050), on(0.075), add(on(0.112), [0.008, 0, 0]), [-0.085, 0.004, 0.012], [-0.045, 0, 0], [0.008, 0, 0]], 8);
    const long = Array.from({ length: 28 }, (_, i) => 0.62 + (-0.10 - 0.62) * i / 27), bell = Array.from({ length: 20 }, (_, i) => -0.10 + (BELL_TOP + 0.10) * (i + 1) / 20);
    const mid = [BELL_L / 2, BELL_N / 2], wide = Math.hypot(...mid), bootUp = [0, BELL_L, BELL_N];
    const boot = [[0.585, 0.88], [0.590, 0.97], [0.600, 1], [0.770, 1], [0.776, 0.97]];
    return {
      reed: WS.tube([on(0), on(0.006), on(0.018), on(0.030)], [[0.0068, 0.0010], [0.0072, 0.0020], [0.0050, 0.0034], [0.0034, 0.0034]], { sides: 16, up: [0, 0, 1] }),
      wire: WS.merge(WS.tube([on(0.020), on(0.022)], [0.0046, 0.0046], { sides: 12 }), WS.tube([on(0.027), on(0.029)], [0.0040, 0.0040], { sides: 12 })),
      binding: WS.tube([on(0.029), on(0.034), on(0.046), on(0.052)], [0.0034, 0.0046, 0.0044, 0.0026], { sides: 14 }),
      bocal: WS.tube(bocal, bocal.map((_, i) => 0.0025 + 0.0022 * i / (bocal.length - 1)), { sides: 12 }),
      wing: WS.turned([[0.000, 0.0110], [0.002, 0.0150], [0.012, 0.0152], [0.030, rWing(0.03)], [0.30, rWing(0.30)], [0.60, rWing(0.60)]], col(0, 0), { sides: 24 }),
      long: WS.turned(long.map(s => [s, rLong(s)]), col(BELL_L, BELL_N), { sides: 24 }),
      bell: WS.turned(bell.map(s => [s, rLong(s)]), col(BELL_L, BELL_N), { sides: 28, open: 0.10, rim: 0.0018, wall: 0.0060 }),
      ivory: WS.turned([[BELL_TOP + 0.030, 0.0262], [BELL_TOP + 0.028, 0.0282], [BELL_TOP + 0.006, 0.0286], [BELL_TOP + 0.003, 0.0268]], col(BELL_L, BELL_N), { sides: 28, cap: false }),
      boot: WS.tube(boot.map(([s]) => [s, ...mid]), boot.map(([, k]) => [0.0300 * k, (wide + 0.0285) * k]), { sides: 36, up: bootUp }),
      cap: WS.tube([[0.774, ...mid], [0.776, ...mid], [0.796, ...mid], [0.800, ...mid]], [[0.0290, wide + 0.0275], [0.0312, wide + 0.0298], [0.0312, wide + 0.0298], [0.0280, wide + 0.0265]], { sides: 36, up: bootUp }),
      rings: WS.merge(ring(0.004, 0.0150), ring(0.575, rWing(0.575)), ring(0.575, rLong(0.575), BELL_L, BELL_N), ring(-0.098, 0.0175, BELL_L, BELL_N), ring(0.24, rLong(0.24), BELL_L, BELL_N, 0.0025),
        WS.tube([[0.593, ...mid], [0.594, ...mid], [0.600, ...mid], [0.601, ...mid]], [[0.0298, wide + 0.0283], [0.0312, wide + 0.0297], [0.0312, wide + 0.0297], [0.0298, wide + 0.0283]], { sides: 36, up: bootUp })),
    };
  })();

  function drawBassoon(R, S) {
    const F = S.frame, k = S.keys, pt = F.pt, L = WS.local(F);
    const ax = [F.U, F.N, F.F];
    WS.draw(R, BASSOON.reed, cane, L); WS.draw(R, BASSOON.wire, [.72, .55, .25], L, 0.8); WS.draw(R, BASSOON.binding, [.48, .08, .08], L);
    WS.draw(R, BASSOON.bocal, silver, L, 0.9);
    WS.draw(R, BASSOON.wing, wood, L, 0.15); WS.draw(R, BASSOON.long, wood, L, 0.15); WS.draw(R, BASSOON.boot, woodDark, L, 0.15); WS.draw(R, BASSOON.bell, woodDark, L, 0.15);
    WS.draw(R, BASSOON.ivory, ivory, L, 0.15); WS.draw(R, BASSOON.cap, silver, L, 0.9); WS.draw(R, BASSOON.rings, silverBright, L, 0.9);

    // Keywork: key rods and posts along both columns, decorative key cups on the long joint
    for (const side of [-0.018, 0.018]) {
      R.bone(pt(0.02, side, rWing(0.02) + 0.002), pt(0.46, side, rWing(0.46) + 0.002), 0.0016, silverBright);
    }
    R.bone(pt(0.60, BELL_L - 0.012, BELL_N + rLong(0.6) + 0.003), pt(0.06, BELL_L - 0.012, BELL_N + rLong(0.06) + 0.003), 0.0016, silverBright);
    R.bone(pt(0.60, BELL_L + 0.012, BELL_N + rLong(0.6) + 0.003), pt(0.06, BELL_L + 0.012, BELL_N + rLong(0.06) + 0.003), 0.0016, silverBright);
    for (let i = 0; i < 9; i++) {
      const s = 0.10 + i * 0.058, side = i % 2 ? 0.010 : -0.010;
      R.oriented('sphere', pt(s, BELL_L + side, BELL_N + rLong(s) + 0.003), [0.0065, 0.0022, 0.0065], silverBright, 0.85, ...ax);
    }
    // Tone-hole rings on the wing / boot columns
    for (const [hand, hs] of [['L', HOLE_S.L], ['R', HOLE_S.R]]) {
      hs.forEach((s, i) => {
        const closed = k.h[(hand === 'L' ? 0 : 3) + i] > 0.5;
        R.oriented('sphere', pt(s, 0, holeN(s) - 0.0012), [0.0075, 0.0016, 0.0075], closed ? [0.97, 0.88, 0.62] : silverBright, 0.88, ...ax);
        R.oriented('sphere', pt(s, 0, holeN(s) - 0.0004), [0.0038, 0.0012, 0.0038], [0.02, 0.015, 0.012], 0, ...ax);
      });
    }
    // Little-finger keys
    for (const [name, [s, l]] of Object.entries(LP_KEYS)) {
      const on = S.keys.lp > 0.5 && Math.abs(k.lpPos[0] - s) < 1e-4;
      R.oriented('sphere', pt(s, l, rWing(s) + 0.0065 - (on ? PRESS : 0)), [0.0044, 0.0020, 0.0040], on ? [0.98, 0.84, 0.50] : silverBright, 0.85, ...ax);
    }
    for (const [name, [s, l]] of Object.entries(RP_KEYS)) {
      const on = k.rp > 0.5 && Math.abs(k.rpPos[0] - s) < 1e-4;
      R.oriented('sphere', pt(s, l, rWing(s) + 0.0065 - (on ? PRESS : 0)), [0.0044, 0.0020, 0.0040], on ? [0.98, 0.84, 0.50] : silverBright, 0.85, ...ax);
    }
    // Thumb levers on the back of the wing / boot joint
    for (const [name, s] of Object.entries(LT_KEYS)) {
      const on = k.lt > 0.5 && Math.abs(k.ltPos[0] - s) < 1e-4;
      const l = THUMB_BACK.L[0], n = thumbBackN(s) + (on ? PRESS : 0);
      R.bone(pt(s, 0.006, -rWing(s) + 0.002), pt(s, l, n), 0.0020, silverBright);
      R.oriented('sphere', pt(s, l, n), [0.0075, 0.0030, 0.0055], on ? [0.98, 0.84, 0.50] : silver, 0.85, ...ax);
    }
    for (const [name, s] of Object.entries(RT_KEYS)) {
      const on = k.rt > 0.5 && Math.abs(k.rtPos[0] - s) < 1e-4;
      const l = THUMB_BACK.R[0], n = thumbBackN(s) + (on ? PRESS : 0);
      R.bone(pt(s, -0.006, -rWing(s) + 0.002), pt(s, l, n), 0.0020, silverBright);
      R.oriented('sphere', pt(s, l, n), [0.0095, 0.0030, 0.0065], on ? [0.98, 0.84, 0.50] : silver, 0.85, ...ax);
    }
  }

  function draw(R, S, opts) {
    return WH.drawPlayer(R, S, opts, {
      female: true, gown: [0.075, 0.030, 0.082], ebony,
      necklace: true, roll: true, ears: true, blow: 0.0080, hands: drawHands, instrument: drawBassoon,
    });
  }

  // ---- Voice: reed buzz (sawtooth + triangle) through two vocal-tract formants ----
  function playVoice(Nn, out, f, now, d, v, note, planNote, isEnsemble) {
    const { envelope, oscillators, filter } = Nn;
    const low = f < 120, mid = f < 260;
    const f1 = low ? 440 : mid ? 480 : 540, f2 = low ? 1050 : mid ? 1150 : 1300;
    const att = Math.min(0.05, d * 0.28), end = now + d + 0.11;
    const env = envelope(out, now, v, att, 0.95, [now + Math.max(att + 0.01, d - 0.02), 0.80], end);
    const lp = filter(env, 'lowpass', Math.min(3400, Math.max(900, f * 8)), now, 0.9);
    const body = filter(lp, 'bandpass', f1, now, 1.2);
    const nasal = filter(lp, 'bandpass', f2, now, 1.8);
    const stop = end + 0.02;
    const oscs = oscillators(body, now, stop, [['sawtooth', f], ['triangle', f * 1.002, 0.55], ['triangle', f * 2, 0.16]]);
    for (const o of oscs) o.connect(nasal);
    oscs[0].connect(lp);   // unfiltered saw keeps the fundamental of the lowest notes audible
    if (d > 0.45) oscillators(oscs[0].frequency, now, stop, [['sine', 4.6, f * 0.0025]]);
  }

  // ---- Cinematic shots (CinematicCamera.catalog.bassoon) ----
  const shot = (label, duration, at, offset, subject = null, width = 0.4, height = 0.4, arc = 0.24, push = 0.10, up = [0, 1, 0]) =>
    ({ label, duration, at, offset, subject, width, height, arc, push, up });
  const cameraShots = [
    shot('Bassoon · concert front', 7, [0, 1.10, -0.30], [-0.55, 0.15, -2.70], null, 1.5, 1.9),
    shot('Left hand · wing joint holes', 6, [0.06, 1.22, -0.24], [-0.62, 0.18, -0.85], 'left', 0.50, 0.50, 0.22, 0.10),
    shot('Left thumb · whisper & flick keys', 6, [0.03, 1.24, -0.22], [-0.62, 0.04, 0.06], 'leftThumb', 0.42, 0.42, -0.24, 0.10),
    shot('Right hand · boot joint', 6, [-0.08, 1.02, -0.30], [-0.72, 0.16, -0.90], 'right', 0.55, 0.55, 0.24, 0.10),
    shot('Bocal & double reed · embouchure', 5, [0, 1.52, -0.14], [0.58, 0.12, -0.80], 'bocalTip', 0.55, 0.55, -0.22, 0.08),
    shot('Bell & ivory ring · low hero angle', 5, [0.05, 1.50, -0.25], [0.42, -0.50, -1.05], 'bellTop', 0.62, 0.62, 0.22, 0.10),
    shot('Both hands · three-quarter front', 7, [0.0, 1.12, -0.26], [-0.80, 0.30, -1.10], 'hands', 0.90, 1.00, 0.22, 0.08),
    shot('Boot U-turn · low angle', 6, [0.03, 0.78, -0.38], [0.90, -0.05, -1.00], null, 0.80, 0.80, 0.22, 0.08),
    shot('Bassoonist · left profile', 6, [0, 1.22, -0.20], [1.80, 0.20, -0.50], null, 1.2, 1.5, -0.24, 0.10),
    shot('Over the bassoonist’s shoulder', 7, [0, 1.15, -0.30], [-0.70, 0.50, 1.30], null, 1.0, 1.3, 0.22, 0.08),
    shot('Left thumb · back levers close-up', 5, [0.03, 1.22, -0.22], [-0.58, 0.08, 0.04], 'leftThumb', 0.40, 0.40, 0.24, 0.10),
    shot('Bassoonist · diagonal full figure', 6, [0, 1.00, -0.25], [1.20, 0.35, -3.00], null, 1.4, 1.9, 0.20, 0.08),
  ];

  return {
    plan, stateAt, draw, playVoice, cameraShots,
    instrumentFrame, geometryAt, keyVector,
    LIPS, FINGER_LEN, THUMB_LEN, ARM_LEN, HOLE_S, LT_KEYS, RT_KEYS, LP_KEYS, RP_KEYS,
  };
})();
