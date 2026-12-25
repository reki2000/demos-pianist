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

  const WS = window.WindShapes;
  const LIPS = [0, 1.525, -0.112];
  const BELL_L = 0.104, BELL_N = 0.030; // the bell passes the left cheek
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
    const bellMouth = F.pt(0.50, BELL_L, BELL_N);
    const leftTargets = [
      F.pt(0.0816, -0.0263,  0.0147),
      F.pt(0.0861, -0.0237, -0.0186),
      F.pt(0.0831, -0.0415, -0.0218),
      F.pt(0.0822, -0.0420, -0.0382),
      F.pt(0.0554,  0.0310, -0.0068),
    ];
    const rightTargets = [
      F.pt(slideS + 0.0080, SLIDE_L + 0.002, -0.0155),
      F.pt(slideS + 0.0066, SLIDE_L + 0.003, -0.0300),
      F.pt(slideS + 0.0066, SLIDE_L + 0.003, -0.0420),
      F.pt(slideS + 0.0066, SLIDE_L + 0.001, -0.0520),
      F.pt(slideS - 0.0125, SLIDE_L - 0.005, -0.0220),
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
    // The slide leaves early enough to travel at the speed of an arm: into the end of a
    // legato note when it must, calmly during a rest.
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i], p = notes[i - 1], from = p ? p.glissToSlideS ?? p.slideS : n.slideS, dist = Math.abs(n.slideS - from);
      const rest = p ? Math.max(0, n.t0 - p.t1) : 0.2, need = dist < 1e-6 ? 0 : 0.085 + dist * 0.42;
      const steal = p ? Math.min(0.45 * p.dur, p.glissTo != null ? 0 : 0.20) : 0;
      n.prepStart = n.t0 - Math.min(rest + steal, Math.max(need, Math.min(rest, 0.32)));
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

    if (cur && tc <= cur.t1 && !(nxt && tc >= nxt.prepStart)) {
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
        activeNote: cur && tc <= cur.t1 ? cur : null,
      };
    }
    return { slideS: fromS, pos: fromPos, activeNote: null };
  }

  const inF = (F, v) => unit(add(mul(F.U, v[0]), add(mul(F.F, v[1]), mul(F.N, v[2]))));
  function buildLeftHand(F, geom) {
    const wrist = F.pt(0.0783, 0.0424, -0.1055);
    const Y = inF(F, [0.3203, -0.4351, 0.8415]), X0 = inF(F, [-0.5495, 0.6383, 0.5392]), X = unit(sub(X0, mul(Y, dot(X0, Y))));
    let Z = unit(cross(X, Y));
    if (dot(cross(X, Y), Z) > 0) Z = mul(Z, -1);
    const basis = [X, Y, Z];
    const hpt = p => add(wrist, add(mul(X, p[0]), add(mul(Y, p[1]), mul(Z, p[2]))));
    const fingers = geom.leftTargets.slice(0, 4).map((pt, i) => ({
      ...solveFinger(hpt(ROOT[i]), pt, FINGER_LEN[i], Z),
      radii: FINGER_RADII[i],
    }));
    const thumbInfo = solveFinger(hpt(ROOT[4]), geom.leftTargets[4], THUMB_LEN, add(mul(Z, -0.56), mul(X, 0.83)));
    return { model: 'brass', wrist, palmPos: hpt([0, 0.035, 0]), basis, fingers, thumb: thumbInfo.points, thumbInfo };
  }

  function buildRightHand(F, slideS, geom) {
    const wrist = F.pt(slideS - 0.0245, -0.1151, -0.0843);
    const Y = inF(F, [0.5216, 0.6122, 0.5943]), X0 = inF(F, [-0.4514, -0.3930, 0.8011]), X = unit(sub(X0, mul(Y, dot(X0, Y))));
    let Z = unit(cross(X, Y));
    if (dot(cross(X, Y), Z) < 0) Z = mul(Z, -1);
    const basis = [X, Y, Z];
    const hpt = p => add(wrist, add(mul(X, p[0]), add(mul(Y, p[1]), mul(Z, p[2]))));
    const fingers = geom.rightTargets.slice(0, 4).map((pt, i) => ({
      ...solveFinger(hpt(ROOT[i]), pt, FINGER_LEN[i], Z),
      radii: FINGER_RADII[i],
    }));
    const thumbInfo = solveFinger(hpt(ROOT[4]), geom.rightTargets[4], THUMB_LEN, add(mul(Z, 0.74), mul(X, 0.67)));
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
    const head = WH.embouchure(LIPS, false, { pitch: 0.02 });

    return {
      kind: 'trombone', time: tc, frame: F, slideS, pos, activeNote,
      expression, head, handL, handR, armL, armR, geom,
      cameraSubjects: { left: handL.palmPos, right: handR.palmPos, slideGrip: geom.slideGrip, bellMouth: geom.bellMouth },
    };
  }

  const brass = [0.88, 0.70, 0.28], brassBright = [0.97, 0.82, 0.38], silver = [0.68, 0.70, 0.74], ebony = [0.032, 0.034, 0.042];
  const drawHands = WH.handDrawer();

  /* Tenor trombone. Slide plane at SLIDE_L, bell plane at BELL_L: the lower slide leg runs into
   * the gooseneck, back past the shoulder, round the main tuning slide and out to the bell. */
  const TROMBONE = (() => {
    const pipe = (path, r, opts) => WS.tube(path, path.map(() => r), { sides: 16, ...opts });
    const collar = (s, l, n, r, w = 0.008) => WS.turned([[s - w, r], [s - w * 0.6, r + 0.0018], [s + w * 0.6, r + 0.0018], [s + w, r]], x => [x, l, n]);
    const back = [...WS.curve([[0.066, SLIDE_L, LOWER_N], [0.030, SLIDE_L + 0.006, LOWER_N], [-0.040, 0.050, LOWER_N + 0.010], [-0.110, BELL_L - 0.006, -0.052], [-0.170, BELL_L, -0.050]], 6),
      ...WS.bow([-0.215, BELL_L, -0.050], [-0.215, BELL_L, BELL_N], [-1, 0, 0], 16)];
    const bell = Array.from({ length: 44 }, (_, i) => [-0.205 + 0.705 * (1 - Math.pow(1 - i / 43, 1.6)), BELL_L, BELL_N]);
    const brace = (a, b, r = 0.0036) => pipe([a, b], r, { sides: 10 });
    return {
      mouth: WS.cup(s => [s, SLIDE_L * Math.min(1, s / 0.078), 0], { rim: 0.0195, length: 0.080, shank: 0.0072 }),
      inner: WS.merge(pipe([[0.070, SLIDE_L, UPPER_N], [0.560, SLIDE_L, UPPER_N]], 0.0066), pipe([[0.062, SLIDE_L, LOWER_N], [0.560, SLIDE_L, LOWER_N]], 0.0066)),
      brass: WS.merge(pipe(back, 0.0085), WS.tube(bell, WS.bellRadii(bell, u => 0.0092 + 0.004 * u, 0.108, 0.020), { sides: 40, open: 0.26, rim: 0.0030 })),
      fittings: WS.merge(collar(0.080, SLIDE_L, UPPER_N, 0.0088, 0.012), collar(0.080, SLIDE_L, LOWER_N, 0.0088, 0.012), collar(-0.150, BELL_L, -0.051, 0.0092), collar(-0.150, BELL_L, BELL_N, 0.0098),
        brace([0.080, SLIDE_L, UPPER_N], [0.080, SLIDE_L, LOWER_N], 0.0050), brace([0.056, SLIDE_L, -0.060], [0.056, BELL_L, BELL_N]), brace([0.100, SLIDE_L, UPPER_N], [0.100, BELL_L, BELL_N]), brace([-0.180, BELL_L, -0.050], [-0.180, BELL_L, BELL_N])),
      // The outer slide, drawn from its grip brace at s = 0
      slide: WS.merge(pipe([[-0.012, SLIDE_L, UPPER_N], [BOW_OFFSET_S - 0.03, SLIDE_L, UPPER_N], ...WS.bow([BOW_OFFSET_S - 0.02, SLIDE_L, UPPER_N], [BOW_OFFSET_S - 0.02, SLIDE_L, LOWER_N], [1, 0, 0], 16), [BOW_OFFSET_S - 0.03, SLIDE_L, LOWER_N], [-0.012, SLIDE_L, LOWER_N]], 0.0082)),
      slideFittings: WS.merge(collar(-0.006, SLIDE_L, UPPER_N, 0.0088), collar(-0.006, SLIDE_L, LOWER_N, 0.0088), collar(BOW_OFFSET_S - 0.040, SLIDE_L, UPPER_N, 0.0086, 0.012), collar(BOW_OFFSET_S - 0.040, SLIDE_L, LOWER_N, 0.0086, 0.012),
        brace([0, SLIDE_L, UPPER_N], [0, SLIDE_L, LOWER_N], 0.0058), brace([BOW_OFFSET_S - 0.040, SLIDE_L, UPPER_N], [BOW_OFFSET_S - 0.040, SLIDE_L, LOWER_N])),
    };
  })();

  function drawTrombone(R, S) {
    const F = S.frame, L = WS.local(F), M = { ...L, O: F.pt(S.slideS) };
    WS.draw(R, TROMBONE.mouth, silver, L, 0.92); WS.draw(R, TROMBONE.inner, silver, L, 0.92);
    WS.draw(R, TROMBONE.brass, brassBright, L, 0.93); WS.draw(R, TROMBONE.fittings, silver, L, 0.9);
    WS.draw(R, TROMBONE.slide, brass, M, 0.92); WS.draw(R, TROMBONE.slideFittings, silver, M, 0.9);
  }

  function draw(R, S, opts) {
    return WH.drawPlayer(R, S, opts, {
      female: false, gown: [0.048, 0.050, 0.062], ebony, blow: 0.0200,
      hands: drawHands, instrument: drawTrombone,
    });
  }

  return {
    plan, stateAt, draw,
    SLIDE_GRIP_S, SLIDE_L, BRACE_N, FINGER_LEN, THUMB_LEN, ARM_LEN,
    instrumentFrame, geometryAt,
  };
})();
