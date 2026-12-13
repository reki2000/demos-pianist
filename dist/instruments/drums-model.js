'use strict';
/* Jazz Drum Kit 3D model, static revolved cymbal & shell meshes, 4-limb
 * deterministic strike & pedal kinematics with matched-grip 3-ring skinned
 * hands, and Pure Web Audio percussion synthesizer with scheduled Hi-Hat choke.
 *
 * Coordinate conventions match RecitalGL (mirrors X):
 * +X = anatomical LEFT (Hi-Hat, Snare, High Tom, Crash, LF pedal),
 * -X = anatomical RIGHT (Ride, Floor Tom, Kick offset, RF pedal), -Z = audience. */
window.DrumsEngine = (() => {
  const WH = window.WindHands;
  const K = window.Kin;
  const { clamp, smooth, add, sub, mul, dot, cross, unit, rotAxis, FINGER_LEN, THUMB_LEN, ROOT, ARM_LEN, solveFinger, solveArm } = WH;
  const slerp = (a, b, t) => a + (b - a) * t;

  const STICK_LEN = 0.405;
  const GRIP_DIST_FROM_TIP = 0.335;
  const TIP_RADIUS = 0.0060;
  const CYM_THICK = 0.0016;
  const L_THIGH = 0.42;
  const L_SHIN = 0.41;

  function makeTiltFrame(center, tiltX, tiltZ, rotY = 0) {
    const rot = p => rotAxis(rotAxis(rotAxis(p, [0, 1, 0], rotY), [0, 0, 1], tiltZ), [1, 0, 0], tiltX);
    return { U: rot([1, 0, 0]), V: rot([0, 1, 0]), W: rot([0, 0, 1]), O: center };
  }

  function applyLocalRot(baseFrame, axisLocal, angle) {
    const worldAxis = unit(add(mul(baseFrame.U, axisLocal[0]), add(mul(baseFrame.V, axisLocal[1]), mul(baseFrame.W, axisLocal[2]))));
    return {
      U: rotAxis(baseFrame.U, worldAxis, angle),
      V: rotAxis(baseFrame.V, worldAxis, angle),
      W: rotAxis(baseFrame.W, worldAxis, angle),
      O: baseFrame.O,
    };
  }

  function cymbalTopLocalY(r, rOuter, rBell, hBell, bowDrop) {
    let y;
    if (r <= rBell) {
      const u = r / rBell;
      y = hBell * (1 - u * u * 0.65);
    } else {
      const u = (r - rBell) / (rOuter - rBell);
      y = hBell * 0.35 - bowDrop * Math.pow(Math.max(0, u), 0.92);
    }
    return y + CYM_THICK * 0.5;
  }

  function drumStrikePoint(center, depth, tiltX, tiltZ, lx, lz) {
    const frame = makeTiltFrame(center, tiltX, tiltZ);
    const localY = depth * 0.5 - 0.002 + TIP_RADIUS;
    return add(frame.O, add(mul(frame.U, lx), add(mul(frame.V, localY), mul(frame.W, lz))));
  }

  function cymbalStrikePoint(center, tiltX, tiltZ, rOuter, rBell, hBell, bowDrop, lx, lz) {
    const frame = makeTiltFrame(center, tiltX, tiltZ);
    const r = Math.hypot(lx, lz);
    const dr = 0.002;
    const r0 = Math.max(0, r - dr), r1 = Math.min(rOuter, r + dr);
    const y0 = cymbalTopLocalY(r0, rOuter, rBell, hBell, bowDrop);
    const y1 = cymbalTopLocalY(r1, rOuter, rBell, hBell, bowDrop);
    const n2 = unit([y0 - y1, Math.max(1e-5, r1 - r0)]);
    const topY = cymbalTopLocalY(r, rOuter, rBell, hBell, bowDrop);
    const rx = r > 1e-6 ? (lx / r) * n2[0] : 0;
    const rz = r > 1e-6 ? (lz / r) * n2[0] : 0;
    const rTip = TIP_RADIUS + 0.0003;
    const p = [lx + rx * rTip, topY + n2[1] * rTip, lz + rz * rTip];
    return add(frame.O, add(mul(frame.U, p[0]), add(mul(frame.V, p[1]), mul(frame.W, p[2]))));
  }

  // Single-source kit geometry & strike targets in stage/drummer local coordinates.
  const KIT = {
    throne: { top: [0, 0.560, 0.060], r: 0.165, h: 0.070 },
    body: {
      hipL: [0.095, 0.570, 0.055],
      hipR: [-0.095, 0.570, 0.055],
      shL: [0.175, 1.070, 0.045],
      shR: [-0.175, 1.070, 0.045],
      head: [0, 1.255, 0.020],
    },
    kick: {
      center: [-0.080, 0.250, -0.640],
      r: 0.230,
      depth: 0.360,
      batterZ: -0.462,
      resoZ: -0.818,
      strike: [-0.080, 0.250, -0.444],
      normal: [0, 0, 1],
      beaterPivot: [-0.080, 0.075, -0.425],
      pedalToe: [-0.080, 0.015, -0.425],
      pedalHeel: [-0.125, 0.015, -0.205],
    },
    hh: {
      stand: [0.360, 0, -0.360],
      center: [0.360, 0.965, -0.360],
      r: 0.178,
      bellR: 0.048,
      bellH: 0.014,
      bowDrop: 0.010,
      yBottom: 0.965,
      yTopClosed: 0.969,
      liftRange: 0.024,
      strikeLocal: [-0.060, -0.020],
      strike: cymbalStrikePoint([0.360, 0.969, -0.360], 0, 0, 0.178, 0.048, 0.014, 0.010, -0.060, -0.020),
      normal: [0, 1, 0],
      pedalToe: [0.355, 0.015, -0.320],
      pedalHeel: [0.285, 0.015, -0.175],
    },
    snare: {
      center: [0.140, 0.720, -0.430],
      r: 0.178,
      depth: 0.140,
      tiltX: 0.14,
      tiltZ: 0,
      strikeLH: drumStrikePoint([0.140, 0.720, -0.430], 0.140, 0.14, 0, 0.015, 0.005),
      strikeRH: drumStrikePoint([0.140, 0.720, -0.430], 0.140, 0.14, 0, -0.040, -0.025),
      normal: [0, 0.990, 0.140],
    },
    tomH: {
      center: [0.095, 0.935, -0.610],
      r: 0.152,
      depth: 0.200,
      tiltX: 0.38,
      tiltZ: 0,
      strike: drumStrikePoint([0.095, 0.935, -0.610], 0.200, 0.38, 0, 0, 0.023),
      normal: [0, 0.928, 0.371],
    },
    tomF: {
      center: [-0.360, 0.670, -0.440],
      r: 0.178,
      depth: 0.360,
      tiltX: 0.10,
      tiltZ: -0.06,
      strike: drumStrikePoint([-0.360, 0.670, -0.440], 0.360, 0.10, -0.06, -0.011, -0.013),
      normal: [0.060, 0.993, 0.100],
    },
    ride: {
      stand: [-0.520, 0, -0.680],
      center: [-0.320, 1.040, -0.560],
      r: 0.254,
      bellR: 0.068,
      bellH: 0.025,
      bowDrop: 0.022,
      tiltX: 0.28,
      tiltZ: -0.06,
      strike: cymbalStrikePoint([-0.320, 1.040, -0.560], 0.28, -0.06, 0.254, 0.068, 0.025, 0.022, 0.075, 0.075),
      bellStrike: cymbalStrikePoint([-0.320, 1.040, -0.560], 0.28, -0.06, 0.254, 0.068, 0.025, 0.022, 0.010, 0.018),
      normal: [0.058, 0.960, 0.275],
    },
    crash: {
      stand: [0.520, 0, -0.680],
      center: [0.400, 1.210, -0.540],
      r: 0.203,
      bellR: 0.055,
      bellH: 0.020,
      bowDrop: 0.017,
      tiltX: 0.31,
      tiltZ: 0.08,
      strike: cymbalStrikePoint([0.400, 1.210, -0.540], 0.31, 0.08, 0.203, 0.055, 0.020, 0.017, -0.075, 0.075),
      normal: [-0.076, 0.950, 0.303],
    },
  };

  function targetPoint(target, limb, openness = 0) {
    if (target === 'kick') return KIT.kick.strike;
    if (target === 'hh' || target === 'hhPedal') {
      const open = target === 'hhPedal' ? 0 : openness;
      return cymbalStrikePoint(
        [KIT.hh.center[0], KIT.hh.yTopClosed + open * KIT.hh.liftRange, KIT.hh.center[2]],
        0.015 * open, 0, KIT.hh.r, KIT.hh.bellR, KIT.hh.bellH, KIT.hh.bowDrop,
        KIT.hh.strikeLocal[0], KIT.hh.strikeLocal[1]
      );
    }
    if (target === 'snare') return limb === 'RH' ? KIT.snare.strikeRH : KIT.snare.strikeLH;
    if (target === 'tomH') return KIT.tomH.strike;
    if (target === 'tomF') return KIT.tomF.strike;
    if (target === 'ride') return KIT.ride.strike;
    if (target === 'rideBell') return KIT.ride.bellStrike;
    if (target === 'crash') return KIT.crash.strike;
    return KIT.snare.strikeLH;
  }

  // ---- Static Revolved Geometry Builders ----
  function pushTri(out, a, b, c, na, nb, nc) {
    out.push(...a, ...na, ...b, ...nb, ...c, ...nc);
  }

  // Closed thin revolved shell around local Y axis from profile rings [r, y, nySign].
  // Profile runs top-center -> outer rim -> tiny rolled edge -> underside -> bottom-center.
  function buildCymbalMesh(rOuter, rBell, hBell, bowDrop = 0.018, segs = 32) {
    const topPts = [];
    const nTop = 8;
    for (let i = 0; i <= nTop; i++) {
      const f = i / nTop;
      const r = f * rOuter;
      topPts.push([r, cymbalTopLocalY(r, rOuter, rBell, hBell, bowDrop) - CYM_THICK * 0.5]);
    }
    const thick = CYM_THICK;
    const rings = [];
    for (let i = 0; i < topPts.length; i++) rings.push([topPts[i][0], topPts[i][1] + thick * 0.5]);
    rings.push([rOuter + 0.0007, topPts[topPts.length - 1][1]]);
    for (let i = topPts.length - 1; i >= 0; i--) rings.push([topPts[i][0], topPts[i][1] - thick * 0.5]);

    const nr = rings.length;
    const ringVerts = [], ringNorms = [];
    for (let i = 0; i < nr; i++) {
      const [r, y] = rings[i];
      const prev = rings[Math.max(0, i - 1)], next = rings[Math.min(nr - 1, i + 1)];
      let n2 = unit([-(next[1] - prev[1]), next[0] - prev[0]]);
      if (i === 0) n2 = [0, 1];
      if (i === nr - 1) n2 = [0, -1];
      const verts = [], norms = [];
      for (let j = 0; j < segs; j++) {
        const a = (j * Math.PI * 2) / segs, ca = Math.cos(a), sa = Math.sin(a);
        verts.push([r * ca, y, r * sa]);
        norms.push(unit([n2[0] * ca, n2[1], n2[0] * sa]));
      }
      ringVerts.push(verts);
      ringNorms.push(norms);
    }

    const out = [];
    for (let i = 0; i < nr - 1; i++) {
      for (let j = 0; j < segs; j++) {
        const k = (j + 1) % segs;
        const a = ringVerts[i][j], b = ringVerts[i + 1][j], c = ringVerts[i + 1][k], d = ringVerts[i][k];
        const na = ringNorms[i][j], nb = ringNorms[i + 1][j], nc = ringNorms[i + 1][k], nd = ringNorms[i][k];
        pushTri(out, a, b, c, na, nb, nc);
        pushTri(out, a, c, d, na, nc, nd);
      }
    }
    return new Float32Array(out);
  }

  // Hollow cylindrical drum shell + protruding chrome hoops + inset batter & resonant heads.
  function buildDrumMeshes(r, depth, segs = 28) {
    const shell = [], hoops = [], heads = [];
    const hh = depth * 0.5;
    const cylBand = (out, rOut, rIn, y0, y1) => {
      for (let j = 0; j < segs; j++) {
        const a0 = (j * Math.PI * 2) / segs, a1 = ((j + 1) * Math.PI * 2) / segs;
        const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        const n0 = [c0, 0, s0], n1 = [c1, 0, s1];
        pushTri(out, [rOut * c0, y0, rOut * s0], [rOut * c0, y1, rOut * s0], [rOut * c1, y1, rOut * s1], n0, n0, n1);
        pushTri(out, [rOut * c0, y0, rOut * s0], [rOut * c1, y1, rOut * s1], [rOut * c1, y0, rOut * s1], n0, n1, n1);
        if (rIn > 0) {
          const ni0 = [-c0, 0, -s0], ni1 = [-c1, 0, -s1];
          pushTri(out, [rIn * c0, y0, rIn * s0], [rIn * c1, y1, rIn * s1], [rIn * c0, y1, rIn * s0], ni0, ni1, ni0);
          pushTri(out, [rIn * c0, y0, rIn * s0], [rIn * c1, y0, rIn * s1], [rIn * c1, y1, rIn * s1], ni0, ni1, ni1);
          pushTri(out, [rIn * c0, y1, rIn * s0], [rOut * c1, y1, rOut * s1], [rOut * c0, y1, rOut * s0], [0, 1, 0], [0, 1, 0], [0, 1, 0]);
          pushTri(out, [rIn * c0, y1, rIn * s0], [rIn * c1, y1, rIn * s1], [rOut * c1, y1, rOut * s1], [0, 1, 0], [0, 1, 0], [0, 1, 0]);
        }
      }
    };
    cylBand(shell, r, r - 0.008, -hh + 0.008, hh - 0.008);
    // Chrome hoops (top & bottom)
    cylBand(hoops, r + 0.0065, r - 0.001, hh - 0.011, hh + 0.010);
    cylBand(hoops, r + 0.0065, r - 0.001, -hh - 0.010, -hh + 0.011);
    // Thin tension lugs around perimeter
    const lugCount = r > 0.2 ? 8 : 6;
    for (let i = 0; i < lugCount; i++) {
      const a = (i * Math.PI * 2) / lugCount;
      const ca = Math.cos(a), sa = Math.sin(a);
      const ux = -sa, uz = ca;
      const w = 0.005, ro = r + 0.004;
      for (const yL of [hh - 0.024, -hh + 0.024]) {
        const c = [ro * ca, yL, ro * sa];
        const p0 = [c[0] - ux * w, yL - 0.010, c[2] - uz * w];
        const p1 = [c[0] + ux * w, yL - 0.010, c[2] + uz * w];
        const p2 = [c[0] + ux * w, yL + 0.010, c[2] + uz * w];
        const p3 = [c[0] - ux * w, yL + 0.010, c[2] - uz * w];
        const n = [ca, 0, sa];
        pushTri(hoops, p0, p1, p2, n, n, n);
        pushTri(hoops, p0, p2, p3, n, n, n);
      }
    }
    // Coated top & bottom heads slightly recessed inside hoops
    for (const [yH, sy] of [[hh - 0.002, 1], [-hh + 0.002, -1]]) {
      const cen = [0, yH, 0], ny = [0, sy, 0];
      for (let j = 0; j < segs; j++) {
        const a0 = (j * Math.PI * 2) / segs, a1 = ((j + 1) * Math.PI * 2) / segs;
        const p0 = [r * 0.995 * Math.cos(a0), yH, r * 0.995 * Math.sin(a0)];
        const p1 = [r * 0.995 * Math.cos(a1), yH, r * 0.995 * Math.sin(a1)];
        if (sy > 0) pushTri(heads, cen, p1, p0, ny, ny, ny);
        else pushTri(heads, cen, p0, p1, ny, ny, ny);
      }
    }
    return {
      shell: new Float32Array(shell),
      hoops: new Float32Array(hoops),
      heads: new Float32Array(heads),
      fallback: { r, depth },
    };
  }

  const MESHES = {
    kick: buildDrumMeshes(KIT.kick.r, KIT.kick.depth, 32),
    snare: buildDrumMeshes(KIT.snare.r, KIT.snare.depth, 28),
    tomH: buildDrumMeshes(KIT.tomH.r, KIT.tomH.depth, 24),
    tomF: buildDrumMeshes(KIT.tomF.r, KIT.tomF.depth, 28),
    hhCym: buildCymbalMesh(KIT.hh.r, 0.048, 0.014, 0.010, 28),
    rideCym: buildCymbalMesh(KIT.ride.r, KIT.ride.bellR, 0.025, 0.022, 34),
    crashCym: buildCymbalMesh(KIT.crash.r, KIT.crash.bellR, 0.020, 0.017, 30),
  };

  // ---- Plan & Deterministic State Lookup ----
  function lowerBound(arr, t) {
    let lo = 0, hi = arr.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (arr[m].t < t) lo = m + 1; else hi = m; }
    return lo;
  }

  function plan(song) {
    const GM = window.DRUMS_DATA?.GM_MAP || {};
    const notes = song.notes.map((n, i) => {
      const [t, d, p, v] = n;
      const h = song.hits?.[i] || {};
      const g = GM[p] || {};
      return {
        t, d, p, v,
        limb: h.limb || g.defaultLimb || 'RH',
        target: h.target || g.target || 'snare',
        displayBeat: h.displayBeat ?? (t * (song.bpm || 120) / 60),
        midi: p,
        name: g.name || String(p),
        code: g.code || String(p),
      };
    });

    const tracks = { RH: [], LH: [], RF: [], LF: [] };
    const byTarget = { kick: [], snare: [], hh: [], hhPedal: [], tomH: [], tomF: [], ride: [], rideBell: [], crash: [] };
    const hhEvents = [];

    for (const nt of notes) {
      tracks[nt.limb].push(nt);
      if (byTarget[nt.target]) byTarget[nt.target].push(nt);
      if (nt.midi === 46) hhEvents.push({ t: nt.t, open: 1 });
      else if (nt.midi === 42 || nt.midi === 44) hhEvents.push({ t: nt.t, open: 0 });
    }

    // Track adjacent hand context on RH/LH so crossover collision guard stays stateless
    return { kind: 'drums', song, notes, tracks, byTarget, hhEvents, duration: song.duration };
  }

  // Stateless Hi-Hat openness 0 (closed) .. 1 (open): completes pedal travel cleanly at event onset t
  function hhOpennessAt(P, t) {
    const ev = P.hhEvents;
    if (!ev.length) return 0;
    const idx = lowerBound(ev, t + 1e-6) - 1;
    const curVal = idx >= 0 ? ev[idx].open : 0;
    const nxt = idx + 1 < ev.length ? ev[idx + 1] : null;
    if (nxt && nxt.open !== curVal) {
      const lead = Math.min(0.025, Math.max(0.005, idx >= 0 ? (nxt.t - ev[idx].t) * 0.5 : 0.025));
      if (t > nxt.t - lead) {
        return curVal + (nxt.open - curVal) * smooth((t - (nxt.t - lead)) / lead);
      }
    }
    return curVal;
  }

  // Deterministic cymbal/head wobble impulse envelope
  function impulseAt(arr, t, decay = 0.25) {
    if (!arr || !arr.length) return { amp: 0, dt: 99, vel: 0 };
    const idx = lowerBound(arr, t + 1e-6) - 1;
    if (idx < 0) return { amp: 0, dt: 99, vel: 0 };
    const e = arr[idx], dt = Math.max(0, t - e.t);
    if (dt > decay * 5) return { amp: 0, dt, vel: 0 };
    const vel = clamp((e.v || 88) / 127, 0.25, 1);
    return { amp: vel * Math.exp(-dt / decay), dt, vel };
  }

  function targetActivity(P, targetName, t, win = 0.42) {
    const tr = P.byTarget[targetName];
    if (!tr || !tr.length) return 0;
    const idx = lowerBound(tr, t + 1e-7) - 1;
    const prev = idx >= 0 ? tr[idx] : null;
    const next = idx + 1 < tr.length ? tr[idx + 1] : null;
    const nearPrev = prev ? smooth(clamp(1 - (t - prev.t) / win, 0, 1)) : 0;
    const nearNext = next ? smooth(clamp(1 - (next.t - t) / win, 0, 1)) : 0;
    return Math.max(nearPrev, nearNext);
  }

  // Stateless continuous 5-phase stick strike trajectory returning
  // { tip, contactDist, prevTarget, nextTarget, blend, target }.
  function stickTipAt(P, limb, t) {
    const tr = P.tracks[limb];
    const restTarget = limb === 'RH' ? 'ride' : 'snare';
    const restBase = limb === 'RH' ? add(KIT.ride.strike, [0, 0, 0.035]) : add(KIT.snare.strikeLH, [0, 0, 0.025]);
    if (!tr.length) {
      return {
        tip: add(restBase, [0, 0.095, 0]), contactDist: 0.095,
        prevTarget: restTarget, nextTarget: restTarget, blend: 0, target: restTarget,
      };
    }

    const idx = lowerBound(tr, t + 1e-7) - 1;
    const prev = idx >= 0 ? tr[idx] : null;
    const next = idx + 1 < tr.length ? tr[idx + 1] : null;

    const eventPos = ev => targetPoint(ev.target, limb, ev.target === 'hh' ? hhOpennessAt(P, ev.t) : 0);
    const prevPos = prev ? eventPos(prev) : restBase;
    const nextPos = next ? eventPos(next) : restBase;

    const oppHHAmt = limb === 'LH' ? targetActivity(P, 'hh', t, 0.85) : 0;
    const oppSnareAmt = limb === 'RH' ? Math.max(targetActivity(P, 'snare', t, 0.85), targetActivity(P, 'crash', t, 0.85)) : 0;
    const maxBack = slerp(0.115, 0.056, oppHHAmt);

    if (!prev && next) {
      const dt = next.t - t;
      const lead = 0.22;
      if (dt >= lead) {
        return {
          tip: add(nextPos, [0, 0.085, 0.020]), contactDist: 0.085,
          prevTarget: next.target, nextTarget: next.target, blend: 1, target: next.target,
        };
      }
      const u = 1 - dt / lead;
      const v1 = clamp((next.v || 88) / 127, 0.3, 1);
      const cock = Math.max(0.085, Math.min(maxBack, 0.060 + 0.048 * v1));
      const lift = u < 0.45
        ? slerp(0.085, cock, smooth(u / 0.45))
        : cock * (1 - Math.pow((u - 0.45) / 0.55, 2));
      const tip = add(add(nextPos, [0, 0, 0.020 * (1 - smooth(u))]), [0, lift, 0]);
      return {
        tip, contactDist: lift,
        prevTarget: next.target, nextTarget: next.target, blend: 1, target: next.target,
      };
    }

    if (prev && !next) {
      const tau = t - prev.t;
      const v0 = clamp((prev.v || 88) / 127, 0.3, 1);
      const hReb = Math.min(maxBack, 0.045 + 0.038 * v0);
      if (tau < 0.055) {
        const u = tau / 0.055;
        const h = hReb * Math.sin(u * Math.PI * 0.5);
        return {
          tip: add(prevPos, [0, h, 0]), contactDist: h,
          prevTarget: prev.target, nextTarget: restTarget, blend: 0, target: prev.target,
        };
      }
      const settleU = smooth(clamp((tau - 0.055) / 0.35, 0, 1));
      const h = slerp(hReb, 0.095, settleU);
      const p = K.lerp(prevPos, restBase, settleU);
      return {
        tip: add(p, [0, h, 0]), contactDist: h,
        prevTarget: prev.target, nextTarget: restTarget, blend: settleU, target: settleU < 0.5 ? prev.target : restTarget,
      };
    }

    const dt = Math.max(1e-4, next.t - prev.t);
    const tau = clamp(t - prev.t, 0, dt);
    const v0 = clamp((prev.v || 88) / 127, 0.3, 1);
    const v1 = clamp((next.v || 88) / 127, 0.3, 1);
    const u = tau / dt;
    const blend = smooth(clamp((u - 0.15) / 0.70, 0, 1));

    // Long rest between strokes: continuous piecewise-smooth rebound -> idle hover -> prep
    if (dt > 0.65) {
      const hhEnd = Math.max(prev.target === 'hh' ? 1 : 0, next.target === 'hh' ? 1 : 0);
      const idleH = Math.min(maxBack, slerp(0.082, 0.112, limb === 'RH' ? hhEnd : 0));
      const hReb = Math.min(maxBack, 0.045 + 0.035 * v0);
      const hPrep = Math.max(idleH, Math.min(maxBack, 0.062 + 0.048 * v1));
      const rebEnd = 0.06, prepStart = dt - 0.14;
      let lift;
      if (tau <= rebEnd) {
        lift = hReb * Math.sin((tau / rebEnd) * Math.PI * 0.5);
      } else if (tau <= prepStart) {
        const fMid = clamp((tau - rebEnd) / Math.max(1e-4, (prepStart - rebEnd) * 0.35), 0, 1);
        lift = slerp(hReb, idleH, smooth(fMid));
      } else {
        const fP = (tau - prepStart) / 0.14;
        lift = fP < 0.45
          ? slerp(idleH, hPrep, smooth(fP / 0.45))
          : hPrep * (1 - Math.pow((fP - 0.45) / 0.55, 2));
      }
      const fTrav = clamp((tau - rebEnd) / Math.max(1e-4, prepStart - rebEnd), 0, 1);
      const uXZ = smooth(fTrav);
      const uY = prevPos[1] - nextPos[1] > 0.15 ? smooth(clamp(fTrav / 0.45, 0, 1)) : uXZ;
      const px = K.lerp(prevPos, nextPos, uXZ);
      return {
        tip: [px[0], slerp(prevPos[1], nextPos[1], uY) + lift, px[2]], contactDist: lift,
        prevTarget: prev.target, nextTarget: next.target, blend, target: u < 0.5 ? prev.target : next.target,
      };
    }

    // Active rhythmic stroke phases: u in [0..1] across [prev.t .. next.t]
    const uReb = clamp(0.055 / dt, 0.12, 0.34);
    const uPrep = Math.max(uReb + 0.08, 1 - clamp(0.075 / dt, 0.22, 0.42));
    const hReb = Math.min(maxBack, (0.042 + 0.036 * v0) * clamp(dt / 0.22, 0.45, 1));
    const hPrep = Math.min(maxBack, (0.058 + 0.052 * v1) * clamp(dt / 0.24, 0.48, 1));
    const crossBoost = (limb === 'RH' ? 0.038 * oppSnareAmt * ((prev.target === 'hh' || next.target === 'hh') ? 1 : 0) : 0);
    const travDist = Math.hypot(...sub(nextPos, prevPos));
    const midLift = Math.max(hReb, hPrep) + Math.min(0.045, travDist * 0.08) + crossBoost;

    let lift;
    if (u <= uReb) {
      lift = hReb * Math.sin((u / uReb) * Math.PI * 0.5);
    } else if (u <= uPrep) {
      const f = (u - uReb) / Math.max(1e-4, uPrep - uReb);
      const baseH = hReb + (hPrep - hReb) * smooth(f);
      lift = baseH + Math.max(0, midLift - baseH) * Math.sin(f * Math.PI);
    } else {
      const f = (u - uPrep) / Math.max(1e-4, 1 - uPrep);
      lift = hPrep * (1 - f * f);
    }

    const travelU = smooth(clamp((u - uReb * 0.35) / Math.max(1e-4, uPrep - uReb * 0.35), 0, 1));
    const base = K.lerp(prevPos, nextPos, travelU);
    return {
      tip: add(base, [0, lift, 0]),
      contactDist: lift,
      prevTarget: prev.target,
      nextTarget: next.target,
      blend,
      target: u < 0.5 ? prev.target : next.target,
    };
  }

  function buttOffsetFor(isRight, target) {
    if (!isRight) {
      if (target === 'crash') return [0.035, 0.015, 0.400];
      if (target === 'tomH') return [0.055, 0.055, 0.394];
      return [0.055, 0.115, 0.382];
    }
    if (target === 'hh') return [-0.145, 0.035, 0.374];
    if (target === 'ride' || target === 'rideBell') return [-0.045, 0.005, 0.402];
    if (target === 'tomF') return [-0.025, 0.065, 0.398];
    return [-0.055, 0.085, 0.392];
  }

  // ---- Matched-Grip Hand + Stick + 2-Link Arm IK ----
  function buildStickAndHand(isRight, tipData, crossLift = 0, snareCap = 0) {
    const sh = isRight ? KIT.body.shR : KIT.body.shL;
    let buttOffset = K.lerp(buttOffsetFor(isRight, tipData.prevTarget), buttOffsetFor(isRight, tipData.nextTarget), tipData.blend);
    if (isRight) {
      const hhBlend = slerp(tipData.prevTarget === 'hh' ? 1 : 0, tipData.nextTarget === 'hh' ? 1 : 0, tipData.blend);
      buttOffset = add(buttOffset, [0, 0.036 * crossLift * hhBlend, 0]);
    } else {
      const snBlend = slerp(tipData.prevTarget === 'snare' ? 1 : 0, tipData.nextTarget === 'snare' ? 1 : 0, tipData.blend);
      buttOffset = add(buttOffset, mul([0.015, -0.026, 0.004], snareCap * snBlend));
    }

    const stickDir = unit(sub([0, 0, 0], buttOffset)); // normalized from butt -> tip
    const tipPos = tipData.tip;
    const buttPos = sub(tipPos, mul(stickDir, STICK_LEN));
    const gripFulcrum = sub(tipPos, mul(stickDir, GRIP_DIST_FROM_TIP));

    // Matched-grip basis:
    // +Y = forward along stick shaft (wrist -> knuckles)
    // +X = radial (thumb/index side pointing inward toward center & slightly upward)
    // +Z = dorsal back-of-hand (UP and slightly outward)
    // Parity rule for WindHands.handDrawer / HandSurface:
    //   LH (isRight=false): det([X, Y, Z]) === -1 -> Z = -unit(cross(X, Y))
    //   RH (isRight=true):  det([X, Y, Z]) === +1 -> Z = +unit(cross(X, Y))
    // Align Y directly with stickDir so stick shaft never tilts up into wrist/forearm rings
    const Y = unit(stickDir);
    const inwardSign = isRight ? 1 : -1;
    const rollOut = 0.42; // ~24 deg natural American/French matched-grip pronation
    const radHint = unit([inwardSign * Math.cos(rollOut), Math.sin(rollOut), 0]);
    let X = sub(radHint, mul(Y, dot(radHint, Y)));
    X = unit(X);
    let Z = unit(cross(X, Y));
    if (!isRight && dot(cross(X, Y), Z) > 0) Z = mul(Z, -1);
    if (isRight && dot(cross(X, Y), Z) < 0) Z = mul(Z, -1);
    if (Z[1] < 0) Z = mul(Z, -1);
    if (!isRight && dot(cross(X, Y), Z) > 0) X = mul(X, -1);
    if (isRight && dot(cross(X, Y), Z) < 0) X = mul(X, -1);

    // Seat stick tightly inside the palm/thumb-index web at local [sx=0.002, sy=0.068, sz=-0.0282]
    // so palmPos = gripFulcrum - 0.002*X - 0.033*Y + 0.0282*Z (zero dorsal cushion pop).
    const sx = 0.002, sy = 0.068, sz = -0.0282;
    const palmPos = add(add(gripFulcrum, mul(Z, -sz)), add(mul(Y, 0.035 - sy), mul(X, -sx)));
    const wrist = sub(palmPos, mul(Y, 0.035));
    const hhAmt = isRight ? slerp(tipData.prevTarget === 'hh' ? 1 : 0, tipData.nextTarget === 'hh' ? 1 : 0, tipData.blend) : 0;
    const elBase = clamp((tipPos[1] - 0.85) * 0.7 - 0.24, -0.35, -0.05);
    const elElev = slerp(elBase, -0.48, hhAmt);
    const armHint = isRight ? [-0.90, elElev, 0.14] : [0.90, elElev, 0.14];
    const arm = solveArm(sh, wrist, armHint, ARM_LEN, 0.05, 0.002);
    const hpt = p => add(wrist, add(mul(X, p[0]), add(mul(Y, p[1]), mul(Z, p[2]))));

    // Tight cylinder-derived wrap: Thumb pad + Index/Middle/Ring/Pinky wrap cleanly around handle (0 hits)
    const fingerSpecs = [
      { rx:  0.0188, ry: 0.082, rz: -0.0326, hy: 0.48, hz: 0.88 },
      { rx:  0.0025, ry: 0.118, rz: -0.0205, hy: 0.56, hz: 0.83 },
      { rx: -0.0108, ry: 0.102, rz: -0.0420, hy: 0.36, hz: 0.93 },
      { rx: -0.0270, ry: 0.086, rz: -0.0335, hy: 0.62, hz: 0.78 },
    ];
    const fingers = fingerSpecs.map((sp, i) => {
      const targetPt = hpt([sp.rx, sp.ry, sp.rz]);
      const fgHint = unit(add(mul(Y, sp.hy), mul(Z, sp.hz)));
      const res = solveFinger(hpt(ROOT[i]), targetPt, FINGER_LEN[i], fgHint, 22);
      return { points: res.points, angles: res.angles, error: res.error, target: targetPt, radii: WH.FINGER_RADII[i] };
    });

    const thumbTarget = hpt([sx + 0.0138 * 0.62, 0.056, sz + 0.0138 * 0.78]);
    const thumbHint = unit(add(mul(X, 0.65), add(mul(Y, 0.10), mul(Z, 0.75))));
    const thumbRes = solveFinger(hpt(ROOT[4]), thumbTarget, THUMB_LEN, thumbHint, 22);

    const hand = {
      model: 'drums',
      wrist,
      palmPos,
      basis: [X, Y, Z],
      fingers,
      thumb: thumbRes.points,
      thumbInfo: thumbRes,
      thumbTarget,
    };

    return {
      hand,
      arm,
      stick: { butt: buttPos, tip: tipPos, grip: gripFulcrum, dir: stickDir },
    };
  }

  // ---- Pedals, Shoes & 2-Link Leg IK ----
  function pedalAnglesAt(P, t, openness) {
    // RF Kick beater & footboard
    const kickImp = impulseAt(P.byTarget.kick, t, 0.065);
    const kickArr = P.byTarget.kick;
    let kickPhi = 0.42; // rest angle backward from batter head
    let kickPress = 0;
    if (kickArr.length) {
      const idx = lowerBound(kickArr, t + 1e-6);
      const cur = idx > 0 ? kickArr[idx - 1] : null;
      const nxt = idx < kickArr.length ? kickArr[idx] : null;
      if (nxt && nxt.t - t < 0.085) {
        const u = 1 - (nxt.t - t) / 0.085;
        kickPress = Math.max(kickPress, Math.pow(u, 1.6));
      }
      if (cur && t - cur.t < 0.095) {
        const f = (t - cur.t) / 0.095;
        kickPress = Math.max(kickPress, Math.cos(f * Math.PI * 0.5));
      }
      kickPhi = 0.42 * (1 - kickPress);
    }
    const rfBoardAngle = 0.38 - 0.25 * kickPress; // 22 deg down to 7 deg

    // LF Hi-Hat footboard driven by stateless openness + chick impulse
    const chickImp = impulseAt(P.byTarget.hhPedal, t, 0.055);
    const lfBoardAngle = 0.14 + 0.28 * openness - 0.05 * chickImp.amp;

    // Beater ball position swung by kickPhi backward (+Z, slightly downward arc)
    const pv = KIT.kick.beaterPivot;
    const armVec = sub(KIT.kick.strike, pv);
    const beaterCenter = add(pv, rotAxis(armVec, [1, 0, 0], kickPhi));

    return { kickPhi, kickPress, kickImp, rfBoardAngle, lfBoardAngle, beaterCenter };
  }

  function solveLeg(hip, ankle, isRight) {
    const hint = isRight ? [-0.22, 0.55, -0.80] : [0.22, 0.55, -0.80];
    return K.arm(hip, ankle, L_THIGH, L_SHIN, hint, { min: 0.10, slack: 0.002 });
  }

  function footPoseFromPedal(toe, heel, angleRad) {
    const axis = unit(sub(heel, toe)); // backward along footboard (+Z/slightly out)
    const rise = Math.sin(angleRad), run = Math.cos(angleRad);
    const boardDir = [axis[0] * run, rise, axis[2] * run];
    const boardNormal = unit(cross(cross(boardDir, [0, 1, 0]), boardDir));
    const nUp = boardNormal[1] >= 0 ? boardNormal : mul(boardNormal, -1);
    const midFoot = add(add(toe, mul(boardDir, 0.115)), mul(nUp, 0.036));
    const ankle = add(add(toe, mul(boardDir, 0.165)), mul(nUp, 0.068));
    return { midFoot, ankle, boardDir, nUp };
  }

  function stateAt(P, t) {
    const tc = Number.isFinite(t) ? t : 0;
    const openness = hhOpennessAt(P, tc);
    const tipR = stickTipAt(P, 'RH', tc);
    const tipL = stickTipAt(P, 'LH', tc);

    const rhCrossing = targetActivity(P, 'hh', tc, 0.85) * Math.max(targetActivity(P, 'snare', tc, 0.85), targetActivity(P, 'crash', tc, 0.85));
    const rBuilt = buildStickAndHand(true, tipR, rhCrossing, 0);
    const lBuilt = buildStickAndHand(false, tipL, 0, rhCrossing);

    const ped = pedalAnglesAt(P, tc, openness);
    const footR = footPoseFromPedal(KIT.kick.pedalToe, KIT.kick.pedalHeel, ped.rfBoardAngle);
    const footL = footPoseFromPedal(KIT.hh.pedalToe, KIT.hh.pedalHeel, ped.lfBoardAngle);
    const legR = solveLeg(KIT.body.hipR, footR.ankle, true);
    const legL = solveLeg(KIT.body.hipL, footL.ankle, false);

    // Subtle seated torso sway & groove head nod
    const spb = 60 / (P.song.bpm || 132);
    const beat = tc / spb;
    const energy = clamp((impulseAt(P.byTarget.snare, tc, 0.35).amp + impulseAt(P.byTarget.ride, tc, 0.35).amp + impulseAt(P.byTarget.kick, tc, 0.35).amp) * 0.45, 0, 1);
    const headBob = Math.sin(beat * Math.PI) * (0.045 + 0.035 * energy);
    const headYaw = Math.PI + Math.sin(tc * 0.7) * 0.12;
    const torsoTurn = Math.sin(tc * 0.6) * 0.035;
    const head = {
      pos: [Math.sin(tc * 0.7) * 0.012, KIT.body.head[1] - 0.008 * energy, KIT.body.head[2]],
      pitch: 0.16 + headBob,
      yaw: headYaw,
      roll: Math.cos(tc * 0.5) * 0.03,
    };

    // Deterministic cymbal wobbles
    const rideImp = impulseAt(P.byTarget.ride, tc, 0.42);
    const rideBellImp = impulseAt(P.byTarget.rideBell, tc, 0.38);
    const crashImp = impulseAt(P.byTarget.crash, tc, 0.65);
    const hhStickImp = impulseAt(P.byTarget.hh, tc, 0.22);
    const snareImp = impulseAt(P.byTarget.snare, tc, 0.08);
    const tomHImp = impulseAt(P.byTarget.tomH, tc, 0.10);
    const tomFImp = impulseAt(P.byTarget.tomF, tc, 0.11);

    const active = [];
    for (const nt of P.notes) {
      if (tc >= nt.t && tc <= nt.t + Math.max(nt.d, 0.12)) active.push(nt);
    }

    return {
      kind: 'drums',
      time: tc,
      openness,
      handL: lBuilt.hand,
      handR: rBuilt.hand,
      armL: lBuilt.arm,
      armR: rBuilt.arm,
      stickL: lBuilt.stick,
      stickR: rBuilt.stick,
      pedals: ped,
      footL,
      footR,
      legL,
      legR,
      head,
      torsoTurn,
      wobble: {
        ride: (rideImp.amp * 0.08 + rideBellImp.amp * 0.05) * Math.sin(rideImp.dt * 26),
        crash: crashImp.amp * 0.16 * Math.sin(crashImp.dt * 22),
        hh: hhStickImp.amp * 0.05 * Math.sin(hhStickImp.dt * 30),
        snare: snareImp.amp * 0.0025,
        tomH: tomHImp.amp * 0.003,
        tomF: tomFImp.amp * 0.003,
      },
      sounding: active,
      cameraSubjects: {
        left: lBuilt.hand.palmPos,
        right: rBuilt.hand.palmPos,
        hands: mul(add(lBuilt.hand.palmPos, rBuilt.hand.palmPos), 0.5),
        snare: KIT.snare.center,
        ride: KIT.ride.center,
        hihat: KIT.hh.center,
        kick: KIT.kick.center,
        pedals: [0.06, 0.14, -0.28],
        toms: [-0.14, 0.90, -0.44],
        kit: [0, 0.72, -0.35],
      },
    };
  }

  // ---- Rendering ----
  const walnut = [0.22, 0.095, 0.052], walnutRim = [0.32, 0.15, 0.08],
    chrome = [0.82, 0.85, 0.89], darkSteel = [0.16, 0.17, 0.20],
    headCoated = [0.91, 0.89, 0.84], headCreme = [0.94, 0.88, 0.74],
    bronze = [0.85, 0.66, 0.27], bronzeBell = [0.93, 0.76, 0.34],
    hickory = [0.84, 0.69, 0.44], ebony = [0.032, 0.034, 0.042],
    felt = [0.95, 0.94, 0.90], leather = [0.055, 0.048, 0.044];

  const drawHands = WH.handDrawer();

  function drawDrumUnit(R, mesh, frame, headColor, headOffsetY = 0) {
    if (R.staticMesh) {
      R.staticMesh(mesh.shell, walnut, frame, 0.22);
      R.staticMesh(mesh.hoops, chrome, frame, 0.92);
      const headFrame = headOffsetY ? { ...frame, O: add(frame.O, mul(frame.V, headOffsetY)) } : frame;
      R.staticMesh(mesh.heads, headColor, headFrame, 0.04);
    } else {
      const p0 = sub(frame.O, mul(frame.V, mesh.fallback.depth * 0.5));
      const p1 = add(frame.O, mul(frame.V, mesh.fallback.depth * 0.5));
      R.segment(p0, p1, mesh.fallback.r, walnut, 'limb', 0.22);
    }
  }

  function drawCymbalUnit(R, mesh, frame, r) {
    if (R.staticMesh) {
      R.staticMesh(mesh, bronze, frame, 0.90);
    } else {
      R.oriented('sphere', frame.O, [r, 0.008, r], bronze, 0.90, frame.U, frame.V, frame.W);
    }
    R.oriented('sphere', add(frame.O, mul(frame.V, 0.022)), [0.008, 0.006, 0.008], darkSteel, 0.6, frame.U, frame.V, frame.W);
  }

  function drawTripod(R, x, z, hTop, spread = 0.22) {
    R.segment([x, 0.26, z], [x, hTop, z], 0.0085, chrome, 'limb', 0.90);
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3 + 0.4;
      R.segment([x, 0.28, z], [x + Math.cos(a) * spread, 0.008, z + Math.sin(a) * spread], 0.006, chrome, 'limb', 0.90);
    }
  }

  function drawPedalUnit(R, toe, heel, angleRad) {
    const dir = unit(sub(heel, toe));
    const boardEnd = add(toe, [dir[0] * 0.23 * Math.cos(angleRad), 0.23 * Math.sin(angleRad), dir[2] * 0.23 * Math.cos(angleRad)]);
    const boardMid = mul(add(toe, boardEnd), 0.5);
    const boardW = unit(sub(boardEnd, toe));
    let boardU = unit(cross([0, 1, 0], boardW));
    let boardV = unit(cross(boardW, boardU));
    if (boardV[1] < 0) { boardU = mul(boardU, -1); boardV = unit(cross(boardW, boardU)); }
    // Base frame on floor
    R.segment(toe, heel, 0.010, darkSteel, 'limb', 0.65);
    R.box(add(toe, [0, 0.032, 0]), [0.055, 0.065, 0.020], chrome, 0.88);
    // Hinged footboard
    R.oriented('box', add(boardMid, [0, 0.006, 0]), [0.034, 0.005, 0.115], chrome, 0.85, boardU, boardV, boardW);
  }

  function drawKit(R, S) {
    const ped = S.pedals, wob = S.wobble;

    // 1. Kick drum (axis along Z: V points from resonant head to batter head [0, 0, 1])
    const kickFrame = { U: [1, 0, 0], V: [0, 0, 1], W: [0, -1, 0], O: KIT.kick.center };
    drawDrumUnit(R, MESHES.kick, kickFrame, headCreme);
    for (const sx of [-1, 1]) {
      R.segment([KIT.kick.center[0] + sx * 0.22, 0.18, -0.74], [KIT.kick.center[0] + sx * 0.29, 0.008, -0.84], 0.0065, chrome, 'limb', 0.90);
    }
    // Kick pedal & beater
    drawPedalUnit(R, KIT.kick.pedalToe, KIT.kick.pedalHeel, ped.rfBoardAngle);
    R.segment(KIT.kick.beaterPivot, ped.beaterCenter, 0.0042, chrome, 'limb', 0.92);
    R.ball(ped.beaterCenter, [0.020, 0.022, 0.018], felt, 0.05);

    // 2. Snare drum + basket stand
    drawTripod(R, KIT.snare.center[0], KIT.snare.center[2], 0.62, 0.21);
    const snareFrame = makeTiltFrame(KIT.snare.center, KIT.snare.tiltX, KIT.snare.tiltZ);
    drawDrumUnit(R, MESHES.snare, snareFrame, headCoated, -wob.snare);

    // 3. High Tom + rear mounting post from kick shell
    R.segment([-0.06, 0.47, -0.64], [0.06, 0.89, -0.64], 0.0085, chrome, 'limb', 0.90);
    const tomHFrame = makeTiltFrame(KIT.tomH.center, KIT.tomH.tiltX, KIT.tomH.tiltZ);
    drawDrumUnit(R, MESHES.tomH, tomHFrame, headCoated, -wob.tomH);

    // 4. Floor Tom + 3 chrome legs
    const tomFFrame = makeTiltFrame(KIT.tomF.center, KIT.tomF.tiltX, KIT.tomF.tiltZ);
    drawDrumUnit(R, MESHES.tomF, tomFFrame, headCoated, -wob.tomF);
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3 + 0.5;
      const lx = KIT.tomF.center[0] + Math.cos(a) * (KIT.tomF.r + 0.012);
      const lz = KIT.tomF.center[2] + Math.sin(a) * (KIT.tomF.r + 0.012);
      R.segment([lx, 0.66, lz], [lx, 0.006, lz], 0.0065, chrome, 'limb', 0.90);
    }

    // 5. Hi-Hat stand, pedal & paired bronze cymbals
    drawTripod(R, KIT.hh.stand[0], KIT.hh.stand[2], 0.96, 0.20);
    R.segment([KIT.hh.stand[0], 0.96, KIT.hh.stand[2]], [KIT.hh.stand[0], 1.045, KIT.hh.stand[2]], 0.003, chrome, 'limb', 0.92);
    drawPedalUnit(R, KIT.hh.pedalToe, KIT.hh.pedalHeel, ped.lfBoardAngle);
    const hhBot = makeTiltFrame([KIT.hh.center[0], KIT.hh.yBottom, KIT.hh.center[2]], 0, 0);
    const hhTopBase = makeTiltFrame([KIT.hh.center[0], KIT.hh.yTopClosed + S.openness * KIT.hh.liftRange, KIT.hh.center[2]], 0.015 * S.openness, 0);
    const hhTop = applyLocalRot(hhTopBase, [1, 0, 0], wob.hh);
    drawCymbalUnit(R, MESHES.hhCym, hhBot, KIT.hh.r);
    drawCymbalUnit(R, MESHES.hhCym, hhTop, KIT.hh.r);

    // 6. Ride cymbal & boom stand
    drawTripod(R, KIT.ride.stand[0], KIT.ride.stand[2], 0.92, 0.23);
    R.segment([KIT.ride.stand[0], 0.90, KIT.ride.stand[2]], add(KIT.ride.center, [0, 0.015, 0]), 0.006, chrome, 'limb', 0.90);
    const rideFrame = applyLocalRot(makeTiltFrame(KIT.ride.center, KIT.ride.tiltX, KIT.ride.tiltZ), [1, 0, -0.35], wob.ride);
    drawCymbalUnit(R, MESHES.rideCym, rideFrame, KIT.ride.r);

    // 7. Crash cymbal & boom stand
    drawTripod(R, KIT.crash.stand[0], KIT.crash.stand[2], 1.12, 0.22);
    R.segment([KIT.crash.stand[0], 1.10, KIT.crash.stand[2]], add(KIT.crash.center, [0, 0.015, 0]), 0.006, chrome, 'limb', 0.90);
    const crashFrame = applyLocalRot(makeTiltFrame(KIT.crash.center, KIT.crash.tiltX, KIT.crash.tiltZ), [1, 0, 0.3], wob.crash);
    drawCymbalUnit(R, MESHES.crashCym, crashFrame, KIT.crash.r);

    // 8. Drum throne
    R.segment([0, 0.08, 0.06], [0, 0.51, 0.06], 0.014, chrome, 'limb', 0.90);
    drawTripod(R, 0, 0.06, 0.26, 0.22);
    R.oriented('sphere', [0, 0.54, 0.06], [0.165, 0.042, 0.165], leather, 0.12, [1, 0, 0], [0, 1, 0], [0, 0, 1]);
  }

  function drawSticks(R, S) {
    for (const sk of [S.stickL, S.stickR]) {
      // Seamless tapered hickory drumstick: handle -> tapered shoulder -> overlapping neck -> aligned olive bead
      const shoulder = add(sk.butt, mul(sk.dir, STICK_LEN * 0.68));
      const midTaper = add(sk.butt, mul(sk.dir, STICK_LEN * 0.84));
      const neck = add(sk.butt, mul(sk.dir, STICK_LEN - 0.003));
      const U = unit(cross(Math.abs(sk.dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], sk.dir));
      const W = unit(cross(U, sk.dir));
      R.segment(sk.butt, shoulder, 0.0072, hickory, 'limb', 0.08);
      R.segment(shoulder, midTaper, 0.0056, hickory, 'limb', 0.08);
      R.segment(midTaper, neck, 0.0042, hickory, 'limb', 0.08);
      R.oriented('sphere', sk.tip, [TIP_RADIUS, 0.0074, TIP_RADIUS], hickory, 0.08, U, sk.dir, W);
    }
  }

  function drawBody(R, S, opts) {
    const female = opts?.female !== undefined ? !!opts.female : false;
    const hairCol = female ? WH.hairF : WH.hairC;
    const suit = WH.suit, shirt = WH.shirt, skin = WH.skin;

    // Seated pelvis + tilted torso + suit jacket + shoulders
    const turn = S.torsoTurn || 0;
    const ct = Math.cos(turn);
    R.piece('torso', [0, 0.61, 0.055], [0.155, 0.085, 0.115], suit);
    R.piece('jacket', [0, 0.87, 0.042], [0.185, 0.245, 0.125], suit, 0.06, turn, 0);

    // Legs (2-link IK from hip -> knee -> ankle) + formal shoes seated on pedals
    for (const [leg, foot] of [[S.legL, S.footL], [S.legR, S.footR]]) {
      R.segment(leg.shoulder, leg.elbow, 0.062, suit);
      R.piece('joint', leg.elbow, [0.052, 0.052, 0.052], suit);
      R.segment(leg.elbow, leg.wrist, 0.044, suit);
      const shoeZ = mul(foot.boardDir, -1);
      const shoeX = unit(cross(foot.nUp, shoeZ));
      R.oriented('shoe', foot.midFoot, [0.050, 0.036, 0.132], ebony, 0.12, shoeX, foot.nUp, shoeZ);
    }

    // Shoulders, clavicles, neck & collar
    R.segment([0.08 * ct, 1.06, 0.045], S.armL.shoulder, 0.045, suit);
    R.segment([-0.08 * ct, 1.06, 0.045], S.armR.shoulder, 0.045, suit);
    const neckBase = [0, 1.12, 0.035], neckTop = [S.head.pos[0], S.head.pos[1] - 0.045, S.head.pos[2]];
    const collarTop = neckBase.map((v, i) => v + (neckTop[i] - v) * 0.34);
    R.segment(neckBase, collarTop, 0.038, shirt);
    R.segment(neckBase, neckTop, 0.034, skin);

    WH.drawHead(R, S.head, female, hairCol, { brows: true, ears: true });
    WH.drawArm(R, S.armL, S.handL, { suit, skin, shirt });
    WH.drawArm(R, S.armR, S.handR, { suit, skin, shirt });
  }

  // Expose internal layers hook cleanly so tests can isolate hand & stick triangles
  const layers = {
    kit: (R, S) => drawKit(R, S),
    body: (R, S, opts) => drawBody(R, S, opts),
    sticks: (R, S) => drawSticks(R, S),
    hands: (R, S, female) => drawHands(R, S, female),
  };

  function draw(R, S, opts) {
    const female = opts?.female !== undefined ? !!opts.female : false;
    layers.kit(R, S);
    layers.body(R, S, opts);
    layers.sticks(R, S);
    layers.hands(R, S, female);
  }

  // ---- Pure Web Audio Jazz Drum Synth (all 10 GM pitches + scheduled HH choke) ----
  const METAL_RATIOS = [1.0, 1.483, 1.932, 2.546, 3.195, 4.108];

  function playMetallic(N, dest, fBase, now, dur, v) {
    const bp = N.filter(dest, 'bandpass', 5800, now, 0.7);
    const hp = N.filter(bp, 'highpass', 3200, now, 0.7);
    const oscs = METAL_RATIOS.map((r, i) => ['square', fBase * r, (0.20 / (1 + i * 0.4)) * v]);
    N.oscillators(hp, now, now + dur, oscs);
  }

  function playVoice(N, out, _f, now, _d, v, note) {
    const midi = note?.[2] ?? 38;
    const vel = clamp((note?.[3] ?? 88) / 127, 0.15, 1.0);
    const ctx = N.ctx;

    const registerChokeableHH = (gainNode, end) => {
      if (N.state.openHH && N.state.openHH.end > now) {
        const prevG = N.state.openHH.gain.gain;
        prevG.cancelScheduledValues(now);
        prevG.setValueAtTime(1, now);
        prevG.linearRampToValueAtTime(0.0001, now + 0.012);
      }
      const entry = { gain: gainNode, end };
      N.state.openHH = entry;
      N.onStop(() => { if (N.state.openHH === entry) N.state.openHH = null; });
    };

    const triggerChoke = () => {
      const activeHH = N.state.openHH;
      if (activeHH && now < activeHH.end) {
        const g = activeHH.gain.gain;
        g.cancelScheduledValues(now);
        g.setValueAtTime(1, now);
        g.linearRampToValueAtTime(0.0001, now + 0.012);
        N.state.openHH = null;
      }
    };

    if (midi === 36) {
      // Acoustic 18" Jazz Kick: warm pitch-swept sine + mallet transient
      const end = now + 0.34;
      const env = N.envelope(out, now, v * 1.15, 0.003, 1.0, [now + 0.025, 0.62], end);
      const [osc] = N.oscillators(env, now, end + 0.02, [['sine', 115, 0.95]]);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.085);
      if (ctx.createBufferSource) {
        const cEnv = N.envelope(out, now, v * 0.32 * vel, 0.001, 1.0, null, now + 0.024);
        N.noise(N.filter(cEnv, 'lowpass', 1800, now, 1.0), now, now + 0.028);
      }
      return;
    }

    if (midi === 38) {
      // Crisp Snare: resonant shell pitch drop + sizzling wire noise
      const end = now + 0.24;
      const bEnv = N.envelope(out, now, v * 0.55, 0.002, 0.9, [now + 0.015, 0.35], now + 0.14);
      const [osc] = N.oscillators(bEnv, now, now + 0.16, [['triangle', 195, 0.8]]);
      osc.frequency.exponentialRampToValueAtTime(148, now + 0.045);
      if (ctx.createBufferSource) {
        const nEnv = N.envelope(out, now, v * 0.85 * (0.6 + 0.4 * vel), 0.002, 1.0, [now + 0.025, 0.48], end);
        const bp = N.filter(nEnv, 'bandpass', 2400, now, 0.9);
        N.noise(N.filter(bp, 'highpass', 900, now, 0.7), now, end + 0.02);
      }
      return;
    }

    if (midi === 48 || midi === 41) {
      // 12" High Tom (48) / 14" Floor Tom (41)
      const fHi = midi === 48 ? 178 : 112, fLo = midi === 48 ? 124 : 76;
      const end = now + (midi === 48 ? 0.34 : 0.44);
      const env = N.envelope(out, now, v * 0.95, 0.002, 1.0, [now + 0.03, 0.55], end);
      const [osc] = N.oscillators(env, now, end + 0.02, [['sine', fHi, 0.9], ['triangle', fHi * 1.48, 0.18]]);
      osc.frequency.exponentialRampToValueAtTime(fLo, now + 0.09);
      if (ctx.createBufferSource) {
        const cEnv = N.envelope(out, now, v * 0.24 * vel, 0.001, 1.0, null, now + 0.022);
        N.noise(N.filter(cEnv, 'bandpass', midi === 48 ? 2200 : 1400, now, 1.4), now, now + 0.025);
      }
      return;
    }

    if (midi === 42 || midi === 44) {
      // Closed HH (42) / Pedal HH (44) + scheduled choke of any active Open HH (46)
      triggerChoke();
      const dur = midi === 42 ? 0.068 : 0.056;
      const end = now + dur;
      const env = N.envelope(out, now, v * (midi === 44 ? 0.52 : 0.62), 0.001, 0.95, null, end);
      playMetallic(N, env, 330, now, dur + 0.01, 0.65);
      if (ctx.createBufferSource) {
        N.noise(N.filter(env, 'highpass', midi === 44 ? 5400 : 6200, now, 1.1), now, end + 0.01);
      }
      return;
    }

    if (midi === 46) {
      // Open HH routed through chokeable GainNode
      const openDur = Math.max(0.55, (_d || 0.45) + 0.15);
      const end = now + openDur;
      const chokeGain = N.own(ctx.createGain());
      chokeGain.gain.setValueAtTime(1, now);
      chokeGain.connect(out);
      registerChokeableHH(chokeGain, end);

      const env = N.envelope(chokeGain, now, v * 0.68, 0.002, 0.9, [now + 0.08, 0.65], end);
      playMetallic(N, env, 326, now, openDur + 0.02, 0.72);
      if (ctx.createBufferSource) {
        N.noise(N.filter(env, 'highpass', 5800, now, 0.9), now, end + 0.02);
      }
      return;
    }

    if (midi === 51 || midi === 53) {
      // 20" Jazz Ride (51) / Ride Bell (53)
      const isBell = midi === 53;
      const end = now + (isBell ? 0.78 : 0.98);
      const env = N.envelope(out, now, v * (isBell ? 0.76 : 0.64), 0.002, 0.95, [now + 0.05, 0.50], end);
      playMetallic(N, env, isBell ? 420 : 290, now, end - now + 0.02, isBell ? 0.85 : 0.58);
      if (isBell) {
        const bEnv = N.envelope(out, now, v * 0.60, 0.001, 1.0, null, now + 0.45);
        N.oscillators(bEnv, now, now + 0.48, [['sine', 835, 0.55], ['sine', 1612, 0.35], ['sine', 2460, 0.20]]);
      } else {
        const ping = N.envelope(out, now, v * 0.28 * vel, 0.001, 1.0, null, now + 0.14);
        N.oscillators(ping, now, now + 0.16, [['sine', 3080, 0.65]]);
      }
      if (ctx.createBufferSource) {
        N.noise(N.filter(env, 'bandpass', isBell ? 6400 : 5200, now, 1.2), now, end + 0.02);
      }
      return;
    }

    // 49 Crash Cymbal
    const end = now + 1.35;
    const env = N.envelope(out, now, v * 0.76, 0.004, 1.0, [now + 0.10, 0.62], end);
    playMetallic(N, env, 265, now, 1.38, 0.78);
    if (ctx.createBufferSource) {
      N.noise(N.filter(env, 'highpass', 3600, now, 0.75), now, end + 0.02);
    }
  }

  // ---- Curated 12 Camera Shots ----
  const Y = [0, 1, 0];
  const shot = (label, duration, at, offset, subject = null, width = 0.7, height = 0.7, arc = 0.22, push = 0.10, up = Y) =>
    ({ label, duration, at, offset, subject, width, height, arc, push, up });

  const cameraShots = [
    shot('Jazz Kit · concert front', 7, [0, 0.72, -0.35], [0.45, 0.46, -2.65], 'kit', 1.60, 1.40),
    shot('Matched grip · both hands & sticks', 6, [0.02, 0.90, -0.28], [0.22, 0.42, -0.92], 'hands', 0.76, 0.56, 0.22, 0.08),
    shot('Crossover · hi-hat & snare', 6, [0.25, 0.88, -0.30], [0.68, 0.36, -0.82], 'hihat', 0.68, 0.58, 0.24, 0.10),
    shot('20″ Ride cymbal · bead & bell', 6, [-0.30, 1.04, -0.46], [-0.82, 0.34, -0.78], 'ride', 0.72, 0.58, -0.22, 0.10),
    shot('Left hand · coated snare & high tom', 5, [0.15, 0.80, -0.34], [0.58, 0.44, -0.86], 'snare', 0.62, 0.52, 0.20, 0.08),
    shot('Pedals · kick beater & hi-hat foot', 6, [0.06, 0.14, -0.28], [-0.85, 0.22, -0.95], 'pedals', 0.78, 0.52, 0.20, 0.08),
    shot('Drummer · right three-quarter', 6, [-0.05, 0.88, -0.24], [-1.75, 0.44, -1.35], null, 1.35, 1.25, 0.24, 0.10),
    shot('Toms & walnut 18″ kick shell', 6, [-0.14, 0.82, -0.44], [0.95, 0.42, -1.65], 'toms', 1.10, 0.95, -0.22, 0.08),
    shot('Drummer’s POV · overhead kit', 7, [0, 0.82, -0.34], [0.10, 1.05, 0.92], 'hands', 1.15, 0.95, 0.18, 0.08),
    shot('Stage left · crash & hi-hat pair', 6, [0.36, 1.02, -0.34], [1.65, 0.36, -1.05], null, 1.20, 1.10, -0.22, 0.10),
    shot('Low kick resonant head · hero angle', 5, [-0.08, 0.38, -0.58], [0.65, 0.18, -1.55], 'kick', 0.95, 0.78, 0.22, 0.08),
    shot('Jazz Kit · wide stage', 6, [0, 0.72, -0.35], [-0.75, 0.52, -2.85], 'kit', 1.70, 1.45, 0.20, 0.08),
  ];

  return {
    plan,
    stateAt,
    draw,
    playVoice,
    cameraShots,
    layers,
    targetPoint,
    hhOpennessAt,
    KIT,
    STICK_LEN,
    FINGER_LEN,
    THUMB_LEN,
    ARM_LEN,
  };
})();
