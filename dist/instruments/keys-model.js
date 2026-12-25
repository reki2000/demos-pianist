'use strict';
/* Standing keyboard player at a two-tier X stand (window.KeysEngine): a 73-key
 * electric piano below, a tilted 61-key synthesizer above. Seat coordinates
 * mirror X in RecitalGL, so +X is the player's left (the bass end).
 * makeKeysEngine({ ... }) gives the same two hands for another keyboard (the stage grand).
 * Note voices (n[5]): 0 electric piano (lower), 1 lead, 2 pad (upper). */
window.makeKeysEngine = grand => {
  const WH = window.WindHands, K = window.Kin;
  const { clamp, smooth, add, sub, mul, dot, cross, unit } = K;
  const { FINGER_LEN, ROOT, solveFinger, solveArm } = WH, THUMB_LEN = [.030, .023, .018]; // the solo pianist's hand (motion.js)

  const { WHITE = 0.0235, BLACK = 0.0137, LENGTH = 0.140, BLACK_LENGTH = 0.090, BLACK_TOP = 0.011 } = grand || {}, TILT = 8 * Math.PI / 180;
  const isBlack = m => [1, 3, 6, 8, 10].includes(m % 12);
  const whiteIndex = m => Math.floor(m / 12) * 7 + [0, 0.5, 1, 1.5, 2, 3, 3.5, 4, 4.5, 5, 5.5, 6][m % 12];
  function keyboard(low, high, centreMidi, centreX, near, frame) {
    const x = midi => centreX - (whiteIndex(midi) - whiteIndex(centreMidi)) * WHITE;
    return { low, high, x, near, ...frame };
  }
  // v: distance from the player's edge of the keys into the instrument; h: above the key tops.
  const point = (kb, x, v, h) => [x, kb.y + v * Math.sin(kb.tilt) + h * Math.cos(kb.tilt), kb.near - v * Math.cos(kb.tilt) + h * Math.sin(kb.tilt)];
  const LOWER = grand ? keyboard(21, 108, 60, grand.middleC, grand.near, { y: grand.top, tilt: 0 }) : keyboard(28, 100, 58, 0.00, -0.205, { y: 0.950, tilt: 0 });
  const UPPER = grand ? LOWER : keyboard(36, 96, 76, -0.03, -0.318, { y: 1.082, tilt: TILT });
  const boards = [LOWER, UPPER];
  const boardOf = voice => (voice ? UPPER : LOWER);
  const fold = (m, kb) => { while (m < kb.low) m += 12; while (m > kb.high) m -= 12; return m; };

  // Where a finger meets key `midi`, pressed down by `press` 0..1: the fingers close to the black
  // keys, the shorter thumb near the edge; `deep`: the hand is further in, for a black key beside it.
  function contact(kb, midi, press, thumb = false, deep = false) {
    const black = isBlack(midi), front = LENGTH - BLACK_LENGTH, v = black ? front + (thumb ? 0.010 : 0.016) : front * (thumb ? (deep ? 0.55 : 0.30) : deep ? 1.25 : 0.90), sink = 0.008 * press * (black ? 0.075 : 0.105) / (LENGTH - v + 0.001);
    return point(kb, kb.x(midi), v, (black ? BLACK_TOP : 0) + 0.0055 - Math.min(0.008, sink)) /* the bone ends a pad's thickness above the key */;
  }

  // ---- Planner ---------------------------------------------------------------
  // Natural places of thumb..little finger along the keys, in white keys from the middle.
  const REST = [-2.1, -1, 0, 1, 2.1];
  function events(notes, side) { // side +1 right (thumb lowest), -1 left
    const out = [];
    for (const n of notes) {
      const last = out.at(-1);
      if (last && n.t - last.t < 0.03 && n.voice === last.voice) { if (!last.notes.some(m => m.midi === n.midi)) last.notes.push(n); last.end = Math.max(last.end, n.t + n.d); }
      else if (last && n.t - last.t < 0.03) { if (n.voice && !last.voice) out[out.length - 1] = { t: last.t, end: n.t + n.d, voice: n.voice, notes: [n] }; }
      else out.push({ t: n.t, end: n.t + n.d, voice: n.voice, notes: [n] });
    }
    let anchor = null, voice = -1;
    for (const e of out) {
      const kb = boardOf(e.voice);
      e.notes.sort((a, b) => a.midi - b.midi);
      if (e.notes.length > 5) e.notes.length = 5;
      // Position of each note in white keys, counted towards the little finger.
      const u = e.notes.map(n => side * whiteIndex(n.midi));
      const order = side > 0 ? u.map((_, i) => i) : u.map((_, i) => u.length - 1 - i);
      const sorted = order.map(i => u[i]), mean = sorted.reduce((a, b) => a + b, 0) / sorted.length;
      let a = anchor;
      if (e.voice !== voice || a === null) a = mean;
      else if (sorted.length > 1) a = mean;
      else a = clamp(a, mean - 2, mean + 2);
      // Strictly rising fingers closest to the natural places (black keys avoid thumb and little).
      let best = null;
      (function choose(k, from, chosen, cost) {
        if (best && cost >= best.cost) return;
        if (k === sorted.length) { best = { cost, chosen: chosen.slice() }; return; }
        for (let f = from; f <= 5 - (sorted.length - k); f++) {
          const miss = sorted[k] - a - REST[f], black = isBlack(e.notes[order[k]].midi) && (f === 0 || f === 4) ? 0.6 : 0;
          chosen.push(f); choose(k + 1, f + 1, chosen, cost + miss * miss + black); chosen.pop();
        }
      })(0, 0, [], 0);
      e.fingers = best.chosen.map((f, k) => ({ finger: f, midi: e.notes[order[k]].midi }));
      // The hand goes where those fingers need it.
      a = best.chosen.reduce((s, f, k) => s + sorted[k] - REST[f], 0) / sorted.length;
      anchor = a; voice = e.voice;
      e.x = kb.x(60) - (side * a - whiteIndex(60)) * WHITE;
    }
    out.forEach((e, k) => {
      const next = out[k + 1], prev = out[k - 1], gap = prev ? e.t - prev.t : 1;
      e.until = next ? Math.min(e.end, next.t - Math.min(0.04, (next.t - e.t) * 0.3)) : e.end;
      e.lead = Math.min(0.07, gap * 0.4);
      const far = prev ? Math.abs(e.x - prev.x) + (e.voice && !prev.voice || !e.voice && prev.voice ? 0.18 : 0) : 0;
      e.move = Math.min(0.07 + far * 0.8, gap * 0.9);
      if (far > 0.05) { e.lead = Math.min(e.lead, e.move * 0.35); prev.until = Math.min(prev.until, Math.max(prev.t + gap * 0.12, e.t - e.move * 0.8)); } // a leap: the keys are let go first, the pedal or the ear holds them
    });
    return out;
  }
  function plan(song) {
    const all = song.notes.map(n => { const voice = n[5] || 0, kb = boardOf(voice); return { t: n[0], d: n[1], midi: fold(n[2], kb), voice }; });
    all.sort((a, b) => a.t - b.t || a.midi - b.midi);
    // Which hand plays what: the lead takes the right, the pad the left; the
    // electric piano uses whatever is not busy upstairs, split at middle C.
    const hands = [[], []], upper = [all.filter(n => n.voice === 1), all.filter(n => n.voice === 2)];
    const cursor = [0, 0];
    const busy = (h, t) => { const list = upper[h]; while (cursor[h] < list.length && list[cursor[h]].t + list[cursor[h]].d < t - 0.12) cursor[h]++; return cursor[h] < list.length && list[cursor[h]].t < t + 0.25; };
    for (const n of all) {
      if (n.voice) { hands[n.voice === 1 ? 0 : 1].push(n); continue; }
      const right = busy(0, n.t), left = busy(1, n.t);
      if (right && left) continue;
      hands[right ? 1 : left ? 0 : n.midi >= 60 ? 0 : 1].push(n);
    }
    const bySound = boards.map(() => ({}));
    for (const n of all) (bySound[n.voice ? 1 : 0][n.midi] ||= []).push(n);
    const played = [events(hands[0], 1), events(hands[1], -1)];
    const grips = new Map(); // the same grip comes back many times in a piece
    played.forEach((list, h) => list.forEach(e => {
      const key = [h, e.voice ? 1 : 0, e.x.toFixed(4), ...e.fingers.map(f => f.finger + ':' + f.midi)].join(); let g = grips.get(key);
      if (!g) { const off = fit(h ? -1 : 1, e); grips.set(key, g = { off, x: e.x, deep: e.deep, use: new Set(e.fingers.map(f => f.finger)) }); }
      e.fingers = e.fingers.filter(f => g.use.has(f.finger)); e.off = g.off; e.x = g.x; e.deep = g.deep;
    }));
    return { kind: 'keys', hands: played, keys: bySound };
  }
  function indexAt(list, t) {
    let lo = 0, hi = list.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (list[m].t <= t) lo = m + 1; else hi = m; }
    return lo - 1;
  }
  // How far each sounding key is down.
  function pressed(P, t) {
    return P.keys.map(board => {
      const out = new Map();
      for (const midi in board) {
        const list = board[midi], n = list[indexAt(list, t + 0.012)];
        if (!n) continue;
        const v = smooth((t - n.t + 0.012) / 0.012) * (1 - smooth((t - n.t - n.d) / 0.05));
        if (v > 0) out.set(+midi, v);
      }
      return out;
    });
  }

  // ---- Hands -----------------------------------------------------------------
  // Wrist above the player's edge of the manual the hand is on (high 0..1: between them).
  function handFrame(side, x, high, off) { // off[3]: the hand turned towards its little finger
    const mix = (a, b) => a.map((v, i) => v + (b[i] - v) * high);
    const wrist = add(mix(point(LOWER, x, -0.066, 0.053), point(UPPER, x, -0.060, 0.052)), off);
    const turn = off[3] || 0, Y = unit(mix([side * -Math.sin(turn), -0.10, -Math.cos(turn)], [side * -Math.sin(turn), -0.02, -Math.cos(turn)])), Z = unit(sub([0, 1, 0], mul(Y, Y[1]))), X = mul(cross(Y, Z), side);
    const hp = p => [wrist[0] + X[0] * p[0] + Y[0] * p[1] + Z[0] * p[2], wrist[1] + X[1] * p[0] + Y[1] * p[1] + Z[1] * p[2], wrist[2] + X[2] * p[0] + Y[2] * p[1] + Z[2] * p[2]];
    return { wrist, X, Y, Z, hp };
  }
  // Wide or black-key chords: shift the hand until every finger reaches its key.
  function fit(side, e) {
    e.deep = e.fingers.some(f => f.finger && isBlack(f.midi));
    const off = [0, 0, 0, 0], kb = boardOf(e.voice), aside = f => (f.finger === 4 ? 0.046 : 0.034);
    let worst = 0, wide = null;
    for (let it = 0; it < 130; it++) {
      const H = handFrame(side, e.x, e.voice ? 1 : 0, off), was = off.slice();
      worst = 0; wide = null; let turn = 0;
      for (const f of e.fingers) {
        const root = H.hp(ROOT[f.finger ? f.finger - 1 : 4]), v = sub(contact(kb, f.midi, 1, !f.finger, e.deep), root), d = Math.hypot(...v);
        const L = f.finger ? FINGER_LEN[f.finger - 1] : THUMB_LEN, max = L[0] + L[1] + L[2] - 0.0015, min = 0.036;
        // Keys far to one side turn the hand; past that the stretch is too wide.
        if (f.finger) { const across = -dot(v, H.X); turn += across; if (Math.abs(across) > aside(f) && (!wide || Math.abs(across) > wide)) wide = Math.abs(across); }
        // A finger points forwards; one whose key lies under the knuckle would have to fold double.
        const ahead = dot(v, H.Y); if (f.finger && ahead < 0.036 && it < 90) for (let i = 0; i < 3; i++) off[i] -= H.Y[i] * (0.036 - ahead) * 0.25;
        // and one hardly lower than its knuckle would have to bend backwards.
        const down = -dot(v, H.Z); if (f.finger && down < 0.034 && it < 90) { off[1] += (0.034 - down) * 0.25; if (d > 0.088) for (let i = 0; i < 3; i++) off[i] += H.Y[i] * (d - 0.088) * 0.2; }
        const excess = d > max ? d - max : d < min ? d - min : 0;
        if (!excess) continue;
        worst = Math.max(worst, Math.abs(excess));
        for (let i = 0; i < 3; i++) off[i] += v[i] / d * excess * 0.6;
      }
      off[1] = Math.max(off[1], -0.036);
      off[3] = clamp(off[3] + (it < 90 ? turn * 0.25 : 0), -0.30, 0.42);
      if (worst < 0.0005 && (it > 40 || off.every((v, i) => Math.abs(v - was[i]) < 1e-5))) break;
      if (it < 89 && off.every((v, i) => Math.abs(v - was[i]) < 1e-6)) it = 89; // settled: now only the reach counts
    }
    // Fingers of a chord whose keys lie right under their knuckles let the others play.
    if (e.fingers.length > 1) {
      const H = handFrame(side, e.x, e.voice ? 1 : 0, off), bent = e.fingers.find(f => f.finger && dot(sub(contact(kb, f.midi, 1, false, e.deep), H.hp(ROOT[f.finger - 1])), H.Y) < 0.018);
      if (bent) { e.fingers = e.fingers.filter(f => f !== bent); return fit(side, e); }
    }
    // Wider than the hand: the outermost key is left to the pedal.
    if ((worst > 0.0022 || wide) && e.fingers.length > 1) {
      const mean = e.fingers.reduce((a, f) => a + kb.x(f.midi), 0) / e.fingers.length, far = f => Math.abs(kb.x(f.midi) - mean);
      const ends = [e.fingers.reduce((a, f) => (f.finger < a.finger ? f : a)), e.fingers.reduce((a, f) => (f.finger > a.finger ? f : a))];
      const out = far(ends[0]) >= far(ends[1]) - 1e-9 ? ends[0] : ends[1];
      e.fingers = e.fingers.filter(f => f !== out);
      e.x = e.fingers.reduce((a, f) => a + kb.x(f.midi) + side * REST[f.finger] * WHITE, 0) / e.fingers.length;
      return fit(side, e);
    }
    return off;
  }
  function buildHand(side, list, t) {
    const k = indexAt(list, t), now = list[Math.max(0, k)], next = list[k + 1];
    const rest = { x: side > 0 ? -0.17 : 0.17, voice: 0 };
    let x = now ? now.x : rest.x, high = now && now.voice ? 1 : 0, arc = 0, off = now ? now.off : [0, 0, 0, 0];
    if (next && t > next.t - next.move) {
      const u = smooth((t - next.t + next.move) / next.move);
      arc = Math.sin(Math.PI * u) * Math.min(0.03, 0.006 + Math.abs(next.x - x) * 0.08);
      x += (next.x - x) * u; high += ((next.voice ? 1 : 0) - high) * u;
      off = off.map((v, i) => v + (next.off[i] - v) * u);
    }
    const press = [0, 0, 0, 0, 0], held = [null, null, null, null, null];
    const touch = (e, amount) => { for (const f of e.fingers) if (amount > press[f.finger]) { press[f.finger] = amount; held[f.finger] = { midi: f.midi, voice: e.voice, deep: e.deep }; } };
    if (k >= 0) touch(now, 1 - smooth((t - now.until) / 0.06));
    if (next && t > next.t - next.lead) touch(next, smooth((t - next.t + next.lead) / next.lead));
    const { wrist, X, Y, Z, hp } = handFrame(side, x, high, [off[0], off[1] + arc, off[2], off[3]]);
    // Idle fingers hover over the keys (thumb first).
    const hover = [[0.050, 0.068, -0.030], [0.025, 0.128, -0.032], [0.003, 0.140, -0.032], [-0.020, 0.134, -0.033], [-0.043, 0.116, -0.034]].map(hp);
    const contacts = [];
    const targets = hover.map((h, f) => {
      if (!held[f] || press[f] <= 0) return h;
      const point_ = contact(boardOf(held[f].voice), held[f].midi, press[f], !f, held[f].deep);
      if (press[f] > 0.999) contacts.push({ finger: f, midi: held[f].midi, voice: held[f].voice, point: point_ });
      const lift = [point_[0], point_[1] + 0.012 * (1 - press[f]), point_[2]], u = smooth(press[f] * 1.6);
      return h.map((v, i) => v + (lift[i] - v) * u);
    });
    const fingers = [1, 2, 3, 4].map(f => solveFinger(hp(ROOT[f - 1]), targets[f], FINGER_LEN[f - 1], Z, 26));
    const thumb = solveFinger(hp(ROOT[4]), targets[0], THUMB_LEN, add(mul(X, 0.7), mul(Z, 0.5)), 26);
    return { hand: { wrist, basis: [X, Y, Z], fingers, thumb: thumb.points, thumbInfo: thumb }, contacts: contacts.map(c => ({ ...c, side })) };
  }

  // Both hands alone, for a seated player.
  const handsAt = (P, t) => ({ handR: buildHand(1, P.hands[0], t).hand, handL: buildHand(-1, P.hands[1], t).hand });

  const SHOULDER_L = [0.180, 1.39, -0.015], SHOULDER_R = [-0.180, 1.39, -0.015];
  // The instrument stands on the floor: hands are solved in floor coordinates and
  // the sinking upper body is given them raised by the knee bend.
  function stateAt(P, t, groove = { dip: 0, nod: 0, yaw: 0, sway: 0 }) {
    const tc = Number.isFinite(t) ? t : 0, dip = groove.dip, up = p => [p[0], p[1] + dip, p[2]];
    const right = buildHand(1, P.hands[0], tc), left = buildHand(-1, P.hands[1], tc);
    const raise = h => ({ ...h, wrist: up(h.wrist), fingers: h.fingers.map(f => ({ ...f, points: f.points.map(up) })), thumb: h.thumb.map(up) });
    const handR = raise(right.hand), handL = raise(left.hand);
    // A far key draws the shoulder forward (the collar bone gives a few centimetres).
    const reached = (S, W) => { const v = sub(W, S), d = Math.hypot(...v), give = d - 0.522; return give > 0 ? add(S, mul(v, give / d)) : S; };
    const armL = solveArm(reached(SHOULDER_L, handL.wrist), handL.wrist, [1.0, -0.6, 0.35]), armR = solveArm(reached(SHOULDER_R, handR.wrist), handR.wrist, [-1.0, -0.6, 0.35]);
    const look = Math.min(1, Math.abs(groove.yaw) * 1.6);
    const head = { pos: [groove.sway * 0.010, 1.590, -0.016 - groove.nod * 0.12], pitch: 0.07 + groove.nod + 0.16 * (1 - look), yaw: Math.PI + groove.yaw, roll: groove.sway * 0.035 };
    return {
      kind: 'keys', time: tc, head, dip, handL, handR, armL, armR, pressed: pressed(P, tc), contacts: [...right.contacts, ...left.contacts],
      expression: { breath: 0, energy: 0, frame: { U: [1, 0, 0], V: [0, 1, 0], W: [0, 0, 1], O: [0, -dip, 0] } },
      cameraSubjects: { left: left.hand.wrist, right: right.hand.wrist, keys: [0, 1.02, -0.29] },
    };
  }

  // ---- The rig ----------------------------------------------------------------
  const ivory = [.90, .88, .83], ivoryDown = [.78, .80, .86], ebony = [.028, .028, .033], ebonyDown = [.14, .15, .22],
    shellLow = [.30, .060, .055], shellUp = [.075, .080, .095], metal = [.55, .56, .60], stand = [.045, .046, .052], glow = [.35, .85, .95], wheel = [.16, .16, .18];
  function drawKeyboard(R, kb, down, color) {
    const U = [1, 0, 0], V = [0, Math.cos(kb.tilt), Math.sin(kb.tilt)], W = [0, -Math.sin(kb.tilt), Math.cos(kb.tilt)]; // W points to the player
    const block = (x, v, h, sx, sh, sv, c, m = 0) => R.oriented('box', point(kb, x, v, h), [sx, sh, sv], c, m, U, V, W);
    for (let midi = kb.low; midi <= kb.high; midi++) {
      const d = down?.get(midi) || 0, black = isBlack(midi), dip = d * 0.006;
      if (black) block(kb.x(midi), LENGTH - BLACK_LENGTH / 2, 0.006 - dip, BLACK, 0.012, BLACK_LENGTH, d > 0.3 ? ebonyDown : ebony, 0.25);
      else block(kb.x(midi), LENGTH / 2, -0.008 - dip, WHITE - 0.0012, 0.016, LENGTH, d > 0.3 ? ivoryDown : ivory, 0.15);
    }
    // Case: bed, rear panel, cheek blocks, front lip.
    const left = kb.x(kb.low) + WHITE / 2 + 0.002, right = kb.x(kb.high) - WHITE / 2 - 0.002, centre = (left + right) / 2, width = left - right;
    const cheek = 0.085, total = width + cheek * 2;
    block(centre, (LENGTH + 0.10) / 2, -0.046, total, 0.050, LENGTH + 0.10, color, 0.25);
    block(centre, LENGTH + 0.055, -0.004, total, 0.040, 0.100, color, 0.25);
    for (const [x, s] of [[left, 1], [right, -1]]) block(x + s * cheek / 2, LENGTH / 2, -0.010, cheek, 0.032, LENGTH + 0.012, color, 0.25);
    block(centre, -0.006, -0.036, total, 0.030, 0.012, metal, 0.8);
    // Lit display, knobs and the two wheels at the bass end.
    block(centre - 0.02, LENGTH + 0.055, 0.018, 0.085, 0.004, 0.048, glow, 0.95);
    for (let i = 0; i < 8; i++) R.ball(point(kb, centre + (i < 4 ? 0.075 + i * 0.045 : -0.125 - (i - 4) * 0.045), LENGTH + 0.055, 0.026), [.0095, .0095, .0095], metal, 0.85);
    for (let i = 0; i < 2; i++) {
      const x = left + 0.024 + i * 0.034;
      block(x, 0.070, 0.006, 0.022, 0.003, 0.070, ebony);
      R.oriented('sphere', point(kb, x, 0.060 + i * 0.012, 0.010), [.007, .014, .026], wheel, 0.4, U, V, W);
    }
    return { left: left + cheek, right: right - cheek };
  }
  function drawRig(R, S) {
    const low = drawKeyboard(R, LOWER, S.pressed[0], shellLow);
    drawKeyboard(R, UPPER, S.pressed[1], shellUp);
    // X stand under the lower manual, with arms up to the upper one.
    const tube = (a, b, r = 0.016) => R.segment(a, b, r, stand, 'column', 0.6);
    for (const z of [-0.245, -0.385]) {
      tube([0.34, 0.02, z], [-0.34, 0.875, z]); tube([-0.34, 0.02, z], [0.34, 0.875, z]);
      R.ball([0, 0.447, z], [.024, .024, .024], metal, 0.8);
    }
    for (const x of [0.34, -0.34]) { tube([x, 0.022, -0.16], [x, 0.022, -0.47], 0.020); tube([x, 0.875, -0.22], [x, 0.875, -0.45], 0.018); }
    for (const x of [low.left - 0.09, low.right + 0.09]) {
      tube([x, 0.880, -0.405], [x, 1.040, -0.445], 0.013);
      tube([x, 1.040, -0.445], point(UPPER, x, 0.02, -0.075), 0.012);
    }
    // Sustain pedal and leads.
    R.box([-0.11, 0.016, -0.235], [0.085, 0.026, 0.12], ebony, 0.3);
    R.box([-0.11, 0.034, -0.222], [0.060, 0.010, 0.085], metal, 0.9);
    for (const x of [0.30, -0.22]) R.segment([x, 0.90, -0.46], [x * 0.9, 0.012, -0.52], 0.005, ebony, 'column');
  }

  const drawHands = WH.handDrawer();
  function draw(R, S, opts) {
    return WH.drawPlayer(R, S, opts, { female: true, gown: [0.085, 0.030, 0.055], ebony: [.032, .034, .042], hands: drawHands, instrument: () => {} });
  }
  return { THUMB_LEN, plan, stateAt, handsAt, draw, drawRig, contact, LOWER, UPPER, pressed };
};
window.KeysEngine = window.makeKeysEngine();
