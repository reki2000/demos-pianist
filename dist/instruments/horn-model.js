'use strict';
/* 3D model, static coiled brass wrap & flared bell mesh, LH rotary valves +
 * Bb thumb trigger, RH cupped inside bell, and standing player for F/Bb Double Horn.
 *
 * Coordinate conventions match the host renderer (RecitalGL mirrors X):
 * planning +X = anatomical LEFT (valve cluster & thumb trigger),
 * planning -X = anatomical RIGHT (flared bell & cupped right hand), -Z = audience. */
window.HornEngine = (() => {
  const WH = window.WindHands;
  const { clamp, smooth, add, sub, mul, dot, cross, unit, rotAxis, FINGER_LEN, THUMB_LEN, FINGER_RADII_F, THUMB_RADII_F, ROOT, ARM_LEN, solveFinger, solveArm } = WH;

  const WS = window.WindShapes;
  const LIPS = [0, 1.525, -0.112];
  const COIL_C = [-0.032, 1.268, -0.330];
  const COIL_R = 0.145;
  const CN = unit([-0.36, 0.24, -0.90]);
  const CU = unit(cross([0, 1, 0], CN)); // points toward anatomical right (-X)
  const CV = unit(cross(CN, CU));         // points upward (+Y)

  const coilPt = (theta, r = COIL_R, offN = 0) => add(
    COIL_C,
    add(mul(CU, Math.cos(theta) * r), add(mul(CV, Math.sin(theta) * r), mul(CN, offN)))
  );

  /* Double horn: funnel mouthpiece, leadpipe into the round body, two circles of tubing with
   * their slides, and the branch that widens round the outside into the great bell. */
  function buildHornMeshes() {
    const pipe = (path, r, opts) => WS.tube(path, path.map(() => r), { sides: 14, ...opts });
    const arc = (a, b, r, off, steps = 24) => Array.from({ length: steps + 1 }, (_, i) => coilPt(a + (b - a) * i / steps, typeof r === 'function' ? r(i / steps) : r, typeof off === 'function' ? off(i / steps) : off));
    const dir = unit([0.10, -0.42, -0.90]), start = add(LIPS, mul(dir, 0.060));
    const lead = WS.curve([start, add(LIPS, mul(dir, 0.100)), add(coilPt(2.05, COIL_R + 0.012, 0.022), [0, 0.010, 0.004]), coilPt(2.45, COIL_R + 0.004, 0.018), coilPt(2.90, COIL_R, 0.015), coilPt(3.40, COIL_R - 0.004, 0.012)], 8);
    // Slides: a pair of legs that leave the circle and turn back on each other
    const slide = (th, r, off, len, gap) => { const a = coilPt(th - gap, r, off), b = coilPt(th + gap, r, off), d = unit(sub(COIL_C, coilPt(th, r, 0))), e = p => add(p, mul(d, len)); return [a, e(a), ...WS.bow(e(a), e(b), d, 10), b]; };
    // The branch and the bell; its last arc turns back past the player's right side.
    const bell = [...arc(1.75, 5.05, u => COIL_R + 0.010 - 0.010 * u, u => -0.022 + 0.007 * u, 40).slice(0, -1),
      ...Array.from({ length: 29 }, (_, i) => { const u = i / 28; return coilPt(5.05 + u * 1.18, COIL_R + u * 0.055, -0.015 - u * 0.145); })];
    const n = bell.length;
    return {
      mouth: WS.cup(s => add(LIPS, mul(dir, s)), { rim: 0.0125, length: 0.066, shank: 0.0042 }),
      body: WS.merge(pipe(lead, 0.0062), pipe(arc(3.2, 3.2 + Math.PI * 2, u => COIL_R - 0.006 - 0.022 * u, u => 0.012 - 0.010 * u, 44), 0.0066), pipe(arc(0.4, 0.4 + Math.PI * 2, 0.106, -0.014, 40), 0.0066),
        [[0.75, 0.104, -0.026, 0.050, 0.13], [1.55, 0.104, -0.030, 0.044, 0.13], [2.25, 0.104, 0.004, 0.036, 0.12], [4.35, 0.104, -0.026, 0.055, 0.13], [5.15, 0.104, -0.004, 0.046, 0.13]].map(a => pipe(slide(...a), 0.0058)),
        WS.tube(bell, WS.bellRadii(bell, u => 0.0072 + 0.004 * u, 0.147, 0.030, 0.85), { sides: 44, open: 0.24, rim: 0.0030 })),
      bellCenter: bell[n - 1], bellDir: unit(sub(bell[n - 1], bell[n - 2])),
    };
  }

  const MESHES = buildHornMeshes();
  const BELL_CENTER = MESHES.bellCenter;
  const BELL_DIR = MESHES.bellDir;
  const BELL_UP = unit(sub([0, 1, 0], mul(BELL_DIR, BELL_DIR[1])));
  const BELL_SIDE = unit(cross(BELL_UP, BELL_DIR));

  // Right-hand cupped frame inside bell flare (shared by geometryAt and buildRightHand)
  const WRIST_R = add(BELL_CENTER, add(mul(BELL_DIR, 0.018), add(mul(BELL_UP, -0.005), mul(BELL_SIDE, -0.0635))));
  const BELL_YR = unit(add(mul(BELL_DIR, -0.94), add(mul(BELL_SIDE, 0.30), mul(BELL_UP, 0.16))));
  const BELL_XR = unit(sub(BELL_UP, mul(BELL_YR, dot(BELL_UP, BELL_YR))));
  const _bellZR0 = unit(cross(BELL_XR, BELL_YR));
  const BELL_ZR = dot(cross(BELL_XR, BELL_YR), _bellZR0) < 0 ? mul(_bellZR0, -1) : _bellZR0;
  const bellPt = p => add(WRIST_R, add(mul(BELL_XR, p[0]), add(mul(BELL_YR, p[1]), mul(BELL_ZR, p[2]))));

  // Rotary valve spatulas (anatomical left +X side of hoop) + Bb thumb trigger
  const VALVE_BASE = [
    coilPt(2.90, 0.088, 0.044),
    coilPt(3.15, 0.088, 0.044),
    coilPt(3.40, 0.088, 0.044),
  ];
  const VALVE_PK = coilPt(3.65, 0.088, 0.046); // pinky hook
  const TRIGGER_BASE = coilPt(2.82, 0.126, -0.008);

  function geometryAt(keys) {
    const k = keys || { tb: 0, v1: 0, v2: 0, v3: 0 };
    const pressDir = mul(CN, -1);
    const v1 = add(VALVE_BASE[0], mul(pressDir, k.v1 * 0.010));
    const v2 = add(VALVE_BASE[1], mul(pressDir, k.v2 * 0.010));
    const v3 = add(VALVE_BASE[2], mul(pressDir, k.v3 * 0.010));
    const trigger = add(TRIGGER_BASE, mul(CU, -k.tb * 0.008));
    const valvesCenter = mul(add(v1, add(v2, v3)), 1 / 3);
    const leftTargets = [
      add(v1, mul(CN, 0.0028)),
      add(v2, mul(CN, 0.0028)),
      add(v3, mul(CN, 0.0028)),
      add(VALVE_PK, mul(CN, 0.0038)),
      add(trigger, add(mul(CU, -0.009), mul(CN, -0.004))),
    ];

    // Right hand cupped gracefully inside the flared bell rim (radius ~0.144 m)
    const bellHand = bellPt([0, 0.065, -0.010]);
    const rightTargets = [
      bellPt([0.025, 0.132, -0.022]),
      bellPt([0.009, 0.142, -0.025]),
      bellPt([-0.009, 0.136, -0.023]),
      bellPt([-0.025, 0.120, -0.020]),
      bellPt([0.034, 0.088, -0.019]),
    ];
    return {
      mouthpieceTip: LIPS.slice(),
      valves: [v1, v2, v3],
      pinkyHook: VALVE_PK,
      trigger,
      valvesCenter,
      bellHand,
      bellMouth: BELL_CENTER.slice(),
      leftTargets,
      rightTargets,
    };
  }

  function plan(song) {
    const D = window.HORN_DATA;
    const notes = song.notes.map((n, i) => ({
      i, t0: n[0], dur: n[1], t1: n[0] + n[1], pitch: n[2], vel: n[3],
      fingering: D.hornFingering(n[2]),
      label: D.hornLabel(n[2]),
    }));
    const dt = 1 / 30, count = Math.ceil((song.duration + 0.5) / dt) + 1;
    const exprTrack = [];
    let a = [0, 0], b = [0, 0];
    for (let k = 0; k < count; k++) {
      const t = k * dt;
      let energy = 0, pitchNorm = 0;
      for (const nt of notes) {
        if (t >= nt.t0 && t <= nt.t1) {
          energy = Math.max(energy, nt.vel / 127);
          pitchNorm = clamp((nt.pitch - 58) / 16, -1, 1);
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
    return { kind: 'horn', song, notes, exprTrack, duration: song.duration };
  }

  function keysAt(P, tc) {
    let cur = null, nxt = null;
    for (let i = 0; i < P.notes.length; i++) {
      if (P.notes[i].t0 <= tc) cur = P.notes[i];
      else { nxt = P.notes[i]; break; }
    }
    const keys = { tb: 0, v1: 0, v2: 0, v3: 0 };
    if (cur) Object.assign(keys, cur.fingering);
    if (nxt) {
      const gap = cur ? Math.max(0.01, nxt.t0 - cur.t0) : 0.25;
      const lead = Math.min(0.045, gap * 0.4);
      if (tc >= nxt.t0 - lead && tc < nxt.t0) {
        const u = smooth((tc - (nxt.t0 - lead)) / lead);
        for (const k of Object.keys(keys)) keys[k] += (nxt.fingering[k] - keys[k]) * u;
      }
    }
    return keys;
  }

  function buildLeftHand(geom) {
    const vc = mul(add(VALVE_BASE[0], add(VALVE_BASE[1], VALVE_BASE[2])), 1 / 3);
    const wrist = add(vc, add(mul(CU, -0.102), add(mul(CV, -0.010), mul(CN, -0.012))));
    const Y = unit(add(mul(CU, 0.82), mul(CN, 0.57)));
    const row = unit(sub(VALVE_BASE[0], VALVE_BASE[2]));
    const X = unit(sub(row, mul(Y, dot(row, Y))));
    let Z = unit(cross(X, Y));
    if (dot(cross(X, Y), Z) > 0) Z = mul(Z, -1);
    const basis = [X, Y, Z];
    const hpt = p => add(wrist, add(mul(X, p[0]), add(mul(Y, p[1]), mul(Z, p[2]))));
    const fingers = geom.leftTargets.slice(0, 4).map((pt, i) => ({
      ...solveFinger(hpt(ROOT[i]), pt, FINGER_LEN[i], Z),
      radii: FINGER_RADII_F[i],
    }));
    const thumbInfo = solveFinger(hpt(ROOT[4]), geom.leftTargets[4], THUMB_LEN, add(mul(CU, -0.7), mul(CN, -0.7)));
    return { model: 'horn', wrist, palmPos: hpt([0, 0.035, 0]), basis, fingers, thumb: thumbInfo.points, thumbInfo };
  }

  function buildRightHand(geom) {
    const basis = [BELL_XR, BELL_YR, BELL_ZR];
    const fingers = geom.rightTargets.slice(0, 4).map((pt, i) => ({
      ...solveFinger(bellPt(ROOT[i]), pt, FINGER_LEN[i], BELL_ZR),
      radii: FINGER_RADII_F[i],
    }));
    const thumbInfo = solveFinger(bellPt(ROOT[4]), geom.rightTargets[4], THUMB_LEN, add(mul(BELL_ZR, 0.7), mul(BELL_XR, 0.7)));
    return { model: 'horn', wrist: WRIST_R, palmPos: bellPt([0, 0.035, 0]), basis, fingers, thumb: thumbInfo.points, thumbInfo };
  }

  function stateAt(P, t) {
    const tc = Number.isFinite(t) ? t : 0;
    const tr = P.exprTrack;
    const x = clamp(tc * 30, 0, Math.max(0, tr.length - 1)), idx = Math.floor(x), jdx = Math.min(idx + 1, tr.length - 1);
    const frac = smooth(x - idx), [energy, pitchNorm] = tr[idx].map((q, k) => q + (tr[jdx][k] - q) * frac);
    const phrase = Math.sin(tc * Math.PI * 2 / 7.2), breath = Math.sin(tc * Math.PI * 2 / 5.5);
    const yaw = phrase * (0.035 + 0.030 * energy), roll = Math.sin(tc * Math.PI * 2 / 11.4) * 0.025;
    const lean = 0.015 + energy * 0.024 - pitchNorm * 0.025;
    const rotate = p => rotAxis(rotAxis(rotAxis(p, [0, 0, 1], roll), [1, 0, 0], -lean), [0, 1, 0], yaw);
    const pivot = [0, 0.98, 0], offset = [phrase * 0.008, breath * 0.004, -energy * 0.006];
    const expression = { frame: { U: rotate([1, 0, 0]), V: rotate([0, 1, 0]), W: rotate([0, 0, 1]), O: sub(add(pivot, offset), rotate(pivot)) }, breath, energy };

    const keys = keysAt(P, tc);
    const geom = geometryAt(keys);
    const handL = buildLeftHand(geom);
    const handR = buildRightHand(geom);

    const shL = [0.180, 1.39, -0.015], shR = [-0.180, 1.39, -0.015];
    const armL = solveArm(shL, handL.wrist, [0.55, -1.0, 0.15]);
    const armR = solveArm(shR, handR.wrist, [-0.55, -1.0, 0.15]);
    const head = WH.embouchure(LIPS, true, { pitch: 0.06 });

    return {
      kind: 'horn', time: tc, keys, expression, head, handL, handR, armL, armR, geom,
      cameraSubjects: { left: handL.palmPos, right: handR.palmPos, valves: geom.valvesCenter, bellHand: geom.bellHand },
    };
  }

  const brass = [0.88, 0.70, 0.28], brassBright = [0.97, 0.83, 0.40], silver = [0.68, 0.70, 0.74], ebony = [0.032, 0.034, 0.042];
  const drawHands = WH.handDrawer();

  function drawHorn(R, S) {
    const k = S.keys, g = S.geom;
    WS.draw(R, MESHES.mouth, silver, null, 0.92);
    WS.draw(R, MESHES.body, brassBright, null, 0.92);

    // 3 rotary valve casings + animated spatulas + Bb thumb trigger
    const pressDir = mul(CN, -1), vp = [k.v1, k.v2, k.v3];
    for (let i = 0; i < 3; i++) {
      const rotC = add(VALVE_BASE[i], add(mul(CU, 0.026), mul(CN, -0.018)));
      R.oriented('column', rotC, [0.0155, 0.0110, 0.0155], brass, 0.90, CU, CN, CV);
      R.oriented('column', add(rotC, mul(CN, 0.0115)), [0.0125, 0.0014, 0.0125], silver, 0.90, CU, CN, CV);
      R.bone(rotC, g.valves[i], 0.0025, silver);
      R.oriented('sphere', g.valves[i], [0.006, 0.009, 0.0025], vp[i] > 0.5 ? [0.98, 0.86, 0.52] : silver, 0.85, CV, CU, CN);
    }
    R.segment(VALVE_PK, add(VALVE_PK, mul(CU, 0.022)), 0.0035, brass, 'limb', 0.90);
    R.bone(add(TRIGGER_BASE, mul(CN, 0.018)), g.trigger, 0.0030, silver);
    R.oriented('sphere', g.trigger, [0.008, 0.005, 0.003], k.tb > 0.5 ? [0.98, 0.86, 0.52] : silver, 0.85, CV, CN, CU);
  }

  function draw(R, S, opts) {
    return WH.drawPlayer(R, S, opts, {
      female: true, gown: [0.095, 0.045, 0.068], ebony, blow: 0.0140,
      hands: drawHands, instrument: drawHorn,
    });
  }

  function playVoice(N, out, f, now, d, v, note) {
    const vNorm = clamp((note?.[3] ?? 84) / 127, 0.15, 1);
    const att = Math.min(0.044, d * 0.25);
    const holdT = now + Math.max(att + 0.01, d - 0.02);
    const end = now + d + 0.115;
    const env = N.envelope(out, now, v, att, 0.90, [holdT, 0.78], end);
    const lp = N.filter(env, 'lowpass', Math.min(1800, f * 2.1), now, 1.7);
    lp.frequency.linearRampToValueAtTime(Math.min(3100, f * (2.5 + 2.6 * vNorm)), now + Math.min(0.065, d * 0.45));
    lp.frequency.setValueAtTime(Math.min(2400, f * 2.8), now + d);
    N.oscillators(lp, now, end + 0.02, [['sawtooth', f], ['triangle', f, 0.55], ['triangle', f * 2, 0.12]]);
  }

  const Y = [0, 1, 0];
  const shot = (label, duration, at, offset, subject = null, width = 0.4, height = 0.4, arc = 0.22, push = 0.10, up = Y) =>
    ({ label, duration, at, offset, subject, width, height, arc, push, up });

  const cameraShots = [
    shot('French Horn · concert front', 7, [0, 1.18, -0.26], [0.65, 0.18, -2.35], null, 1.4, 1.60),
    shot('Left shoulder · rotary valves', 6, [0.06, 1.28, -0.32], [0.58, 0.24, -0.52], 'valves', 0.36, 0.36, 0.22, 0.10),
    shot('Rear bell flare · right hand inside', 6, [-0.17, 1.15, -0.24], [-0.75, -0.09, 0.58], 'bellHand', 0.44, 0.42, -0.22, 0.10),
    shot('Double horn coil · front detail', 6, [-0.03, 1.24, -0.33], [-0.45, 0.16, -0.82], 'hands', 0.65, 0.55, 0.22, 0.08),
    shot('Thumb trigger · Bb valve side', 5, [0.06, 1.28, -0.32], [0.52, 0.16, 0.48], 'left', 0.36, 0.36, -0.22, 0.10),
    shot('Hornist · embouchure & portrait', 5, [0, 1.54, -0.14], [0.85, 0.16, -0.95], null, 0.72, 0.72, 0.22, -0.08),
    shot('Hornist · right three-quarter & bell', 6, [-0.12, 1.24, -0.22], [-1.55, 0.22, -0.65], null, 1.15, 1.30, 0.24, 0.10),
    shot('Bell mouth · low hero angle', 5, [-0.16, 1.15, -0.24], [-0.42, -0.26, -0.78], 'bellHand', 0.52, 0.48, -0.22, 0.10),
    shot('Over the hornist’s shoulder', 7, [0, 1.32, -0.26], [0.62, 0.52, 0.75], 'hands', 0.85, 0.65, 0.22, 0.08),
    shot('Left profile · valve cluster', 6, [0.05, 1.30, -0.24], [1.55, 0.18, -0.45], null, 1.10, 1.25, -0.24, 0.10),
    shot('Stage · high reverse angle', 7, [0, 1.18, -0.18], [2.05, 1.10, 1.05], null, 1.60, 1.95, -0.24, -0.10),
    shot('French Horn · wide recital angle', 6, [0, 1.18, -0.26], [-0.80, 0.24, -2.55], null, 1.45, 1.65, 0.20, 0.08),
  ];

  return {
    plan, stateAt, draw, playVoice, cameraShots,
    FINGER_LEN, THUMB_LEN, ARM_LEN, LIPS, BELL_CENTER,
    geometryAt, meshStats: () => ({ coilFloats: MESHES.body.mesh.length, throatFloats: MESHES.body.throat.length }),
  };
})();
