'use strict';
/* Standing electric guitarist and bassist (window.ElectricEngine) and the fusion
 * band's shared stage manners and gear (window.FusionStage).
 *
 * Seat coordinates match RecitalGL (which mirrors X): +X is the player's left,
 * -Z the audience. An instrument is described along (d, b, n): d from the bridge
 * towards the nut, b across the strings towards the lowest string, n out of the
 * face. Fingers are solved onto the very points the strings are drawn through. */
window.FusionStage = (() => {
  const { clamp, smooth, add, sub, mul, unit, cross, mix } = window.Kin;

  // Who plays the tune, per two bars: the busiest of saxophone, single-line
  // guitar and synth lead. The others turn to look as a solo starts.
  function build(song) {
    const beat = 60 / (song.bpm || 110), span = beat * 8, parts = song.parts || [], count = Math.max(1, Math.ceil(song.duration / span));
    const score = Array.from({ length: count }, () => parts.map(() => 0));
    parts.forEach((part, i) => {
      if (part.kind === 'drums' || part.kind === 'ebass') return;
      const notes = part.audioNotes || [];
      notes.forEach((n, j) => {
        if (part.kind === 'keys' && n[5] !== 1) return;
        if (part.kind === 'eguitar' && [notes[j - 1], notes[j + 1]].some(m => m && Math.abs(m[0] - n[0]) < 0.03)) return;
        const k = Math.floor((n[0] + beat * 0.5) / span); if (k < count) score[k][i]++;
      });
    });
    const starts = [];
    let current = -1;
    score.forEach((row, k) => {
      let best = current < 0 ? 0 : current;
      row.forEach((v, i) => { if (v > row[best] + 2) best = i; });
      if (row[best] >= 4 && best !== current) { current = best; starts.push({ t: k * span, part: best }); }
    });
    return { beat, starts, seats: parts.map(p => p.seat || {}) };
  }
  // Knee bend and head nod on the beat, and the turn towards a new soloist for
  // the player of part `index` (yaw is relative to facing the house).
  function groove(G, index, t) {
    const phase = 2 * Math.PI * t / G.beat, pulse = 0.5 + 0.5 * Math.cos(phase + index * 0.35);
    let yaw = 0;
    const me = G.seats[index] || {};
    let lo = 0, hi = G.starts.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (G.starts[m].t <= t) lo = m + 1; else hi = m; }
    for (let k = Math.max(0, lo - 2); k < lo; k++) {
      const s = G.starts[k], u = t - s.t, w = smooth(u / 0.8) * (1 - smooth((u - 2.8) / 1.0));
      if (w <= 0 || s.part === index) continue;
      const you = G.seats[s.part], dx = (you.x || 0) - (me.x || 0), dz = (you.z || 0) - (me.z || 0), c = Math.cos(me.yaw || 0), sn = Math.sin(me.yaw || 0);
      let a = Math.atan2(dx * c - dz * sn, dx * sn + dz * c) - Math.PI;
      a = Math.atan2(Math.sin(a), Math.cos(a));
      yaw += clamp(a, -1.0, 1.0) * w;
    }
    return { dip: 0.006 + 0.016 * pulse, nod: 0.075 * pulse, yaw, sway: Math.sin(phase / 4 + index) };
  }

  // ---- Amplifiers, monitor wedges and lamps (original designs, no lettering) --
  const tolex = [.030, .030, .034], grille = [.105, .100, .092], cone = [.070, .067, .063], trim = [.56, .50, .40], chrome = [.72, .73, .76], dark = [.016, .016, .018];
  function frameBox(R, at, yaw, p, s, color, metal = 0) {
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    R.piece('box', [at[0] + p[0] * c + p[2] * sn, at[1] + p[1], at[2] - p[0] * sn + p[2] * c], s, color, 0, yaw, 0, metal);
  }
  function amp(R, at, yaw, w, h, d, speakers, lamp) {
    const box = (p, s, color, metal) => frameBox(R, at, yaw, p, s, color, metal);
    box([0, h / 2 + .03, 0], [w, h, d], tolex);
    box([0, h * 0.42 + .03, -d / 2 - .004], [w - .05, h * 0.70, .008], grille);
    box([0, h * 0.87 + .03, -d / 2 - .006], [w - .05, h * 0.16, .012], trim, 0.5);
    for (let i = 0; i < 6; i++) box([-w * 0.3 + i * w * 0.085, h * 0.87 + .03, -d / 2 - .018], [.022, .022, .016], dark, 0.4);
    box([w * 0.34, h * 0.87 + .03, -d / 2 - .018], [.016, .016, .012], lamp, 0.9);
    box([0, h + .045, 0], [w * 0.36, .022, .040], dark);
    for (const s of [-1, 1]) box([s * w * 0.4, .015, 0], [.05, .03, d * 0.8], dark);
    // Each cone shows through the cloth as concentric discs, every one proud of the last.
    const c = Math.cos(yaw), sn = Math.sin(yaw), point = (x, y, z) => [at[0] + x * c + z * sn, at[1] + y, at[2] - x * sn + z * c];
    for (const [x, y, r] of speakers) {
      [[r, dark], [r * 0.86, cone], [r * 0.36, dark], [r * 0.24, cone]].forEach(([radius, color], i) => {
        R.segment(point(x * w, y * h + .03, -d / 2 - .007), point(x * w, y * h + .03, -d / 2 - .0095 - i * .0015), radius, color, 'column');
      });
    }
  }
  function wedge(R, x, z, yaw) {
    R.piece('box', [x, 0.075, z], [.42, .13, .24], tolex, 0, yaw, 0);
    R.piece('box', [x + Math.sin(yaw) * .025, 0.150, z + Math.cos(yaw) * .025], [.36, .025, .22], grille, -0.55, yaw, 0);
  }
  function gear(R, song) {
    const seat = id => (song.parts.find(p => p.id === id) || {}).seat || { x: 0, z: 0 };
    const g = seat('eguitar'), b = seat('ebass'), s = seat('sax'), k = seat('keys');
    amp(R, [g.x + 0.42, 0, g.z + 0.62], -0.35, 0.60, 0.50, 0.26, [[0, 0.42, 0.14]], [.95, .28, .10]);
    amp(R, [b.x + 0.20, 0, b.z + 0.72], -0.22, 0.62, 0.92, 0.36, [[0, 0.24, 0.17], [0, 0.62, 0.17]], [.25, .70, .95]);
    for (const [p, dx, dz] of [[s, 0.05, -0.62], [g, 0.02, -0.70], [b, 0.55, -0.45], [k, -0.45, -0.70]]) wedge(R, p.x + dx, p.z + dz, p.yaw || 0);
    // Warm stage lamps on a back bar.
    R.segment([-2.3, 2.55, 2.05], [2.3, 2.55, 2.05], 0.022, chrome, 'column', 0.8);
    for (const x of [-2.3, 2.3]) R.segment([x, 0, 2.05], [x, 2.55, 2.05], 0.022, chrome, 'column', 0.8);
    [[1.00, .45, .12], [.95, .20, .24], [1.00, .66, .20], [.80, .24, .55], [1.00, .52, .16], [.98, .30, .14]].forEach((color, i) => {
      const x = -1.85 + i * 0.74;
      R.segment([x, 2.54, 2.05], [x, 2.42, 1.98], 0.070, dark, 'column', 0.4);
      R.ball([x, 2.40, 1.96], [.058, .030, .058], color, 1);
    });
  }
  return { build, groove, gear };
})();

window.ElectricEngine = (() => {
  const WH = window.WindHands, K = window.Kin, Stage = window.FusionStage;
  const { clamp, smooth, add, sub, mul, dot, cross, unit } = K;
  const { FINGER_LEN, THUMB_LEN, ROOT, solveFinger, solveArm } = WH;
  const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

  const SPEC = {
    eguitar: { scale: 0.648, open: [40, 45, 50, 55, 59, 64], frets: 22, nutSp: 0.0072, bridgeSp: 0.0105, nutW: 0.043, heelW: 0.056, join: 0.225, angle: 20, origin: [-0.17, 0.99, -0.185], gauge: 0.00052, body: [.40, .045, .050], guard: [.90, .87, .78], lacquer: 0.3 },
    ebass: { scale: 0.864, open: [28, 33, 38, 43], frets: 21, nutSp: 0.0100, bridgeSp: 0.0190, nutW: 0.042, heelW: 0.064, join: 0.262, angle: 22, origin: [-0.27, 0.95, -0.188], gauge: 0.0009, body: [.055, .16, .22], guard: [.045, .045, .050], lacquer: 0.3 },
  };
  const OUTLINE = {
    eguitar: [[-.085, 0], [-.076, .095], [-.035, .150], [.040, .160], [.105, .128], [.165, .104], [.228, .122], [.305, .152], [.318, .134], [.262, .086], [.226, .040], [.224, -.040], [.242, -.072], [.272, -.108], [.256, -.122], [.190, -.114], [.128, -.120], [.066, -.166], [-.012, -.176], [-.068, -.125]],
    ebass: [[-.100, 0], [-.090, .105], [-.035, .162], [.060, .162], [.135, .120], [.215, .118], [.355, .156], [.368, .138], [.290, .076], [.262, .040], [.262, -.040], [.282, -.074], [.322, -.104], [.304, -.120], [.215, -.110], [.140, -.124], [.055, -.172], [-.045, -.174], [-.095, -.105]],
  };
  const BOARD = -0.0035, TOP = -0.014, BACK = -0.056, NECK_BACK = -0.0265;

  function frameOf(spec) {
    const a = spec.angle * Math.PI / 180, A = unit([Math.cos(a), Math.sin(a), spec.lean ?? -0.07]), n0 = [0, 0.14, -1], N = unit(sub(n0, mul(A, dot(n0, A)))), B = unit(cross(A, N)), O = spec.origin;
    const point = (d, b, n) => [O[0] + A[0] * d + B[0] * b + N[0] * n, O[1] + A[1] * d + B[1] * b + N[1] * n, O[2] + A[2] * d + B[2] * b + N[2] * n];
    return { A, B, N, O, point, F: { U: A, V: B, W: N, O } };
  }
  const fretAt = (spec, f) => spec.scale * Math.pow(2, -f / 12);
  const stringB = (spec, s, d) => ((spec.open.length - 1) / 2 - s) * (spec.bridgeSp + (spec.nutSp - spec.bridgeSp) * clamp(d / spec.scale, 0, 1));
  // Where the fingertip stops string s at fret f: just on the nut side of the fret.
  function stop(spec, s, f) {
    const at = fretAt(spec, f), gap = fretAt(spec, f - 1) - at, d = at + Math.min(0.012, gap * 0.34);
    return [d, stringB(spec, s, d), 0];
  }

  // ---- Fretting planner -----------------------------------------------------
  // Fret under each finger at position p: one finger per fret, except 1-2-4 low on the bass.
  const reach = (kind, p) => SPEC[kind].reach || (kind === 'ebass' ? (p < 5 ? 2 : 3) : 4); // a guitar chord may stretch one fret
  const fingerFret = (kind, p, i) => p + (kind === 'ebass' && p < 5 ? [0, 1, 1.6, 2][i] : i);
  const fingerFor = (kind, p, f) => (kind === 'ebass' && p < 5 ? [0, 1, 3][f - p] : Math.min(3, f - p));
  function voicing(spec, kind, pitches, p) {
    const span = reach(kind, p);
    let best = null;
    const used = new Set(), pick = [];
    (function assign(k, cost) {
      if (best && cost >= best.cost) return;
      if (k === pitches.length) {
        // One finger per stopped string, in order of fret: index nearest the nut.
        const notes = pick.map(n => ({ ...n, finger: -1 }));
        const stopped = notes.filter(n => n.f > 0).sort((a, b) => a.f - b.f || a.s - b.s);
        if (stopped.length > 4) return;
        stopped.forEach((n, i) => { n.finger = Math.max(i ? stopped[i - 1].finger + 1 : 0, fingerFor(kind, p, n.f)); });
        for (let i = stopped.length - 1, top = 3; i >= 0; i--, top--) { stopped[i].finger = Math.min(stopped[i].finger, top); top = stopped[i].finger; }
        best = { cost, notes };
        return;
      }
      for (let s = 0; s < spec.open.length; s++) {
        const f = pitches[k] - spec.open[s];
        if (used.has(s) || f < 0 || f > spec.frets || (f > 0 && spec.openOnly?.includes(s)) || (f > 0 && (f < p || f > p + span))) continue;
        used.add(s); pick.push({ s, f });
        assign(k + 1, cost + (f === 0 ? 0.35 : 0.02 * Math.abs(f - p - 1) + (f - p > 3 ? 0.4 : 0)));
        pick.pop(); used.delete(s);
      }
    })(0, 0);
    return best;
  }
  function onsets(notes) {
    const out = [];
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i], last = out.at(-1);
      if (last && n[0] - last.t < 0.03) { last.pitches.push(n[2]); last.end = Math.max(last.end, n[0] + n[1]); }
      else out.push({ t: n[0], end: n[0] + n[1], pitches: [n[2]], tone: n[5] || 0 });
    }
    return out;
  }
  function plan(kind, song) {
    const spec = SPEC[kind], events = onsets(song.notes), P = Math.min(spec.top || 19, spec.frets - 3), cache = new Map();
    const home = kind === 'ebass' || spec.low ? p => 0.03 * p : p => 0.03 * Math.abs(p - 7);
    let cost = new Float64Array(P + 1);
    const back = [], picks = [];
    events.forEach((e, k) => {
      const key = e.pitches.join();
      let row = cache.get(key);
      if (!row) {
        let pitches = e.pitches.slice().sort((a, b) => a - b);
        for (;;) {
          row = Array.from({ length: P + 1 }, (_, p) => (p ? voicing(spec, kind, pitches, p) : null));
          if (row.some(Boolean) || pitches.length === 1) break;
          pitches = pitches.slice(1); // unplayable chord: leave out the lowest note
        }
        cache.set(key, row);
      }
      const next = new Float64Array(P + 1).fill(Infinity), from = new Int8Array(P + 1), dt = k ? e.t - events[k - 1].t : 9;
      for (let p = 1; p <= P; p++) {
        if (!row[p]) continue;
        for (let q = 1; q <= P; q++) {
          const c = cost[q] + (k && p !== q ? 0.5 + Math.abs(p - q) * 0.10 / clamp(dt, 0.08, 1) : 0);
          if (c < next[p]) { next[p] = c; from[p] = q; }
        }
        next[p] += row[p].cost + home(p);
      }
      cost = next; back.push(from); picks.push(row);
    });
    let p = 1;
    for (let q = 2; q <= P; q++) if (cost[q] < cost[p] || !Number.isFinite(cost[p])) p = q;
    for (let k = events.length - 1; k >= 0; k--) {
      const e = events[k];
      e.p = p; e.notes = picks[k][p]?.notes || []; p = back[k][p] || p;
    }
    events.forEach((e, k) => {
      const next = events[k + 1], prev = events[k - 1], gap = prev ? e.t - prev.t : 1;
      e.until = next ? Math.min(e.end, next.t - Math.min(0.045, (next.t - e.t) * 0.3)) : e.end;
      e.lead = Math.min(0.10, gap * 0.45);                                   // fingers come down
      e.shift = Math.min(0.06 + Math.abs(e.p - (prev?.p ?? e.p)) * 0.022, gap * 0.85); // the hand moves
      e.dir = k % 2 ? -1 : 1;                                                // down / up stroke
      const strings = e.notes.map(n => n.s), low = Math.min(...strings), high = Math.max(...strings);
      e.first = e.dir > 0 ? low : high; e.last = e.dir > 0 ? high : low;
      e.sweep = Math.min(0.035, (high - low) * 0.011, next ? (next.t - e.t) * 0.3 : 1);
    });
    // A finger does not hold a fret, or reach for the next one, while the hand is far from it.
    events.forEach((e, k) => {
      const next = events[k + 1]; if (!next || Math.abs(next.p - e.p) < 2) return;
      e.until = Math.max(e.t + 0.01, Math.min(e.until, next.t - next.shift * 0.85)); next.lead = Math.min(next.lead, next.shift * 0.40);
    });
    const G = frameOf(spec);
    return { kind, spec, G, events, slapped: events.some(e => e.tone), meshes: null };
  }
  function indexAt(events, t) { // last event with .t <= t
    let lo = 0, hi = events.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (events[m].t <= t) lo = m + 1; else hi = m; }
    return lo - 1;
  }

  // ---- Hands ----------------------------------------------------------------
  // side +1: right hand, -1: left. Y runs to the fingers, Z out of the back of the hand.
  function buildHand(side, wrist, Y, Z, targets, thumbTarget, thumbHint) {
    const X = mul(cross(Y, Z), side);
    const at = p => [wrist[0] + X[0] * p[0] + Y[0] * p[1] + Z[0] * p[2], wrist[1] + X[1] * p[0] + Y[1] * p[1] + Z[1] * p[2], wrist[2] + X[2] * p[0] + Y[2] * p[1] + Z[2] * p[2]];
    const fingers = targets.map((target, i) => solveFinger(at(ROOT[i]), target, FINGER_LEN[i], Z, 26));
    const thumb = solveFinger(at(ROOT[4]), thumbTarget, THUMB_LEN, thumbHint || add(mul(X, 0.8), mul(Z, 0.3)), 26);
    return { wrist, basis: [X, Y, Z], fingers, thumb: thumb.points, thumbInfo: thumb };
  }
  const ortho = (z, y) => unit(sub(z, mul(y, dot(z, y))));

  function fretHand(P, t) {
    const { spec, G, events, kind } = P, k = indexAt(events, t), now = events[Math.max(0, k)], next = events[k + 1];
    // Position along the neck, eased into the next one before it sounds.
    let p = now.p, moving = 0;
    if (next && t > next.t - next.shift) { const u = smooth((t - next.t + next.shift) / next.shift); p = now.p + (next.p - now.p) * u; moving = u; }
    const press = [0, 0, 0, 0], held = [null, null, null, null];
    const touch = (e, amount) => {
      for (const n of e.notes) if (n.finger >= 0 && amount > press[n.finger]) { press[n.finger] = amount; held[n.finger] = { n, e }; }
    };
    if (k >= 0) touch(now, 1 - smooth((t - now.until) / 0.07));
    if (next && t > next.t - next.lead) touch(next, smooth((t - next.t + next.lead) / next.lead));
    // The string the hand is around, for the idle fingers.
    const meanS = e => (e.notes.length ? e.notes.reduce((a, n) => a + n.s, 0) / e.notes.length : (spec.open.length - 1) / 2);
    const s = meanS(now) + (meanS(next || now) - meanS(now)) * moving;
    const low = Math.floor(p + 1e-6), frac = p - low;
    const fretD = f => fretAt(spec, f) + Math.min(0.012, (fretAt(spec, f - 1) - fretAt(spec, f)) * 0.34);
    const fretOf = i => fingerFret(kind, low, i) * (1 - frac) + fingerFret(kind, low + 1, i) * frac;
    // Hand: knuckles under the neck and clear of it, palm facing it, index nearest the nut. From
    // there the fingers curl over the edge without the knuckles bending back.
    const centre = (fretD(fretOf(0)) + fretD(fretOf(3))) / 2;
    // Where the neck has run into the body the hand comes over the edge instead.
    const over = spec.over ? smooth((spec.body.at(-1)[0] + 0.055 - centre) / 0.06) : 0;
    const Y = unit(add(mul(G.B, 0.80 + 0.17 * over), mul(G.N, 0.60 - 0.50 * over))), Z = ortho(G.N, Y);
    const sb = stringB(spec, clamp(s, 0, spec.open.length - 1), centre);
    const knuckle = G.point(centre, -0.056 + sb * 0.45, 0.007 + 0.036 * over);
    const wrist = add(knuckle, mul(Y, -0.070));
    // Idle fingers keep the round shape of the hand, near their frets.
    const X = mul(cross(Y, Z), -1), idle = [0, 1, 2, 3].map(i => { const q = add(ROOT[i], [0, [0.050, 0.052, 0.050, 0.043][i], -0.034]); return add(add(add(wrist, mul(X, q[0])), mul(Y, q[1])), mul(Z, q[2])); });
    const contacts = [];
    const targets = [0, 1, 2, 3].map(i => {
      const d = fretD(fretOf(i)), hover = G.point(d, stringB(spec, clamp(s, 0, spec.open.length - 1), d) - 0.002, 0.012);
      const h = held[i];
      if (!h || press[i] <= 0) return lerp(hover, idle[i], 0.65);
      const c = stop(spec, h.n.s, h.n.f);
      // Vibrato on long notes, along the string.
      const age = t - h.e.t;
      if (h.e.end - h.e.t > 0.5 && h.e.notes.length === 1 && age > 0.18) c[0] += 0.0016 * Math.sin(2 * Math.PI * 5.6 * age) * smooth((age - 0.18) / 0.2);
      const contact = G.point(c[0], c[1], c[2]);
      if (press[i] > 0.999) contacts.push({ finger: i, string: h.n.s, fret: h.n.f, point: contact });
      return lerp(lerp(hover, idle[i], 0.65), contact, press[i]);
    });
    const thumbD = fretD(p + 0.7), thumbTarget = lerp(G.point(thumbD + 0.012, -0.010, spec.neckDepth ? -spec.neckDepth - 0.010 : NECK_BACK - 0.001), G.point(centre + 0.030, -0.052, 0.004), over);
    const thumbHint = add(mul(G.B, -0.8), mul(G.N, -0.4));
    let hand = buildHand(-1, wrist, Y, Z, targets, thumbTarget, thumbHint), lifted = 0;
    // A stretched chord: the hand gives way until the stopping fingers arrive.
    for (let it = 0; it < 6; it++) {
      let shift = [0, 0, 0], worst = 0;
      targets.forEach((target, i) => {
        const miss = sub(target, hand.fingers[i].points[3]), d = Math.hypot(...miss) * press[i];
        if (d > worst) worst = d;
        shift = add(shift, mul(miss, press[i] * 0.7));
      });
      const lift = Math.min(0.030 - lifted, window.WindHands.backBend(hand.fingers, Z)); lifted += lift; shift = add(shift, mul(Z, lift)); // no knuckle bends back
      if (worst < 0.001 && lift < 0.0005) break;
      hand = buildHand(-1, add(hand.wrist, shift), Y, Z, targets, thumbTarget, thumbHint);
    }
    return { hand, contacts, position: p };
  }

  const PICK_D = 0.108, pickD = spec => spec.pickD || PICK_D;
  // Keyframed pick: [time, b across the strings, lift].
  function pickAt(P, t) {
    const { spec, events } = P, k = indexAt(events, t), e = events[Math.max(0, k)], next = events[k + 1];
    const sb = s => stringB(spec, s, pickD(spec)), swing = 0.008;
    const startOf = x => [sb(x.first) + x.dir * swing, 0.004], endOf = x => [sb(x.last) - x.dir * swing, 0.003];
    if (next) {
      const lead = Math.min(0.06, (next.t - e.t) * 0.4);
      if (t >= next.t - lead) { const u = (t - next.t + lead) / lead, a = startOf(next); return [a[0] + (sb(next.first) - a[0]) * u * u, a[1] * (1 - u * u)]; }
    }
    if (k < 0) return startOf(e);
    const nextLead = next ? next.t - Math.min(0.06, (next.t - e.t) * 0.4) : Infinity;
    const strumEnd = Math.min(e.t + e.sweep, nextLead);
    if (t < strumEnd) return [sb(e.first) + (sb(e.last) - sb(e.first)) * (t - e.t) / e.sweep, 0];
    const follow = Math.min(0.05, Math.max(0.01, (nextLead - strumEnd) * 0.4));
    const b = endOf(e), u = clamp((t - strumEnd) / follow, 0, 1), from = [sb(e.last), 0];
    const after = [from[0] + (b[0] - from[0]) * (1 - (1 - u) * (1 - u)), b[1] * u];
    if (!next || t <= strumEnd + follow) return after;
    const v = smooth((t - strumEnd - follow) / Math.max(1e-3, nextLead - strumEnd - follow)), a = startOf(next);
    return [b[0] + (a[0] - b[0]) * v, b[1] + (a[1] - b[1]) * v];
  }
  // The pick sits between the pad of the thumb and the side of the curled index finger, its point
  // towards the strings. The forearm comes over the top of the body with the hand angled to the
  // neck; the wrist follows the strings slowly and the strokes come from turning it.
  const PINCH = [.050, .085, -.031];
  function pickHand(P, t) {
    const { G } = P, PICK_D = pickD(P.spec), [b, lift] = pickAt(P, t);
    let slow = 0; for (let i = -4; i <= 4; i++) slow += pickAt(P, t + i * 0.03)[0] * (5 - Math.abs(i)) / 25;
    const tip = G.point(PICK_D, b, lift), grip = G.point(PICK_D, b + 0.001, lift + 0.0145);
    let Y = unit(add(add(mul(G.B, -0.72), mul(G.A, 0.62)), mul(G.N, -0.10))), Z = ortho(unit(add(G.N, mul(G.B, 0.16))), Y), X = cross(Y, Z);
    const local = (o, p) => add(add(add(o, mul(X, p[0])), mul(Y, p[1])), mul(Z, p[2]));
    let wrist = sub(G.point(PICK_D, slow, 0.017), sub(local([0, 0, 0], PINCH), [0, 0, 0]));
    const from = sub(local(wrist, PINCH), wrist), to = sub(grip, wrist), axis = cross(from, to), sine = Math.hypot(...axis) / (Math.hypot(...from) * Math.hypot(...to));
    if (sine > 1e-6) { const k = unit(axis), a = Math.asin(clamp(sine, -1, 1)); [X, Y, Z] = [X, Y, Z].map(v => K.rotAxis(v, k, a)); }
    wrist = add(wrist, sub(grip, local(wrist, PINCH)));
    const at = (a, across, n) => add(grip, add(mul(G.A, a), add(mul(G.B, across), mul(G.N, n))));
    const targets = [at(0.007, -0.0048, 0.001), local(wrist, [.012, .106, -.034]), local(wrist, [-.007, .106, -.033]), local(wrist, [-.026, .096, -.031])];
    const hand = buildHand(1, wrist, Y, Z, targets, at(0.006, 0.0052, 0.003));
    return { hand, pick: { tip, grip, side: G.A }, contacts: [] };
  }
  // Slap: the hand hangs over the end of the fingerboard with the thumb along the strings. The
  // forearm turns: the side of the thumb falls on a low string and bounces off, and the index
  // finger, hooked under a string two higher, snaps it back against the frets as the hand turns away.
  const SLAP_D = 0.250, POP_D = 0.216, THUMB_AT = [.0808, .0610, -.0225];
  function slapHand(P, t) {
    const { spec, G, events } = P, k = indexAt(events, t), e = events[k], next = events[k + 1], rest = 0.34;
    const pops = x => x.tone === 2, sOf = x => (x.notes[0] ? x.notes[0].s : 1), anchor = x => sOf(x) - (pops(x) ? 2 : 0), lineB = (s, d) => ((spec.open.length - 1) / 2 - s) * (spec.bridgeSp + (spec.nutSp - spec.bridgeSp) * d / spec.scale);
    let over = anchor(e || next), roll = rest;
    if (e && next) {
      const gap = next.t - e.t, move = Math.min(0.16, gap * 0.75);
      if (t > next.t - move) over += (anchor(next) - over) * smooth((t - next.t + move) / move);
      const ends = [e, next].map(x => (pops(x) ? 0.16 : 0)), u = (t - e.t) / gap, high = Math.min(0.42, 0.14 + gap * 0.8) * (next.tone === 3 ? 0.7 : 1);
      // Long gaps: bounce up, wait there, and drop again.
      const stay = Math.min(0.5, 0.11 / gap), hump = u < stay ? Math.sin(u / stay * Math.PI / 2) : u > 1 - stay ? Math.sin((1 - u) / stay * Math.PI / 2) : 1;
      roll = ends[0] + (ends[1] - ends[0]) * smooth(u) + high * hump;
    } else if (next) roll = rest * clamp((next.t - t) / 0.09, 0, 1);
    else roll = rest * clamp((t - e.t) / 0.12, 0, 1);
    const Y = unit(add(add(mul(G.B, -0.82), mul(G.A, 0.54)), mul(G.N, -0.05))), Z0 = ortho(G.N, Y), X0 = cross(Y, Z0);
    const frame = (X, Z) => p => add(add(mul(X, p[0]), mul(Y, p[1])), mul(Z, p[2]));
    const flat = frame(X0, Z0), wrist = sub(G.point(SLAP_D + 0.010, lineB(over, SLAP_D), 0.0036), flat(THUMB_AT));
    const c = Math.cos(roll), n = Math.sin(roll), X = add(mul(X0, c), mul(Z0, n)), Z = sub(mul(Z0, c), mul(X0, n)), turned = frame(X, Z), hp = p => add(wrist, turned(p));
    // The hook of the index finger, waiting beside its string.
    const wait = sub(G.point(POP_D, lineB(over + 2, POP_D) - 0.004, 0.0125), wrist), idle = hp([dot(wait, X0), dot(wait, Y), dot(wait, Z0)]);
    const under = x => G.point(POP_D, stringB(spec, sOf(x), POP_D), -0.0045), contacts = [];
    let index = idle;
    if (e && pops(e)) {
      const age = t - e.t, snapped = add(under(e), add(mul(G.N, 0.030), mul(G.B, 0.004)));
      if (age < 0.045) index = lerp(under(e), snapped, 1 - (1 - age / 0.045) ** 2);
      else if (age < 0.17) index = lerp(snapped, idle, smooth((age - 0.045) / 0.125));
    }
    if (next && pops(next)) {
      const lead = Math.min(0.10, (next.t - (e?.t ?? next.t - 1)) * 0.7), u = clamp((t - next.t + lead) / (lead * 0.8), 0, 1), w = smooth(u);
      index = add(lerp(index, under(next), w), mul(G.B, -0.007 * Math.sin(Math.PI * w)));
    }
    if (e && t - e.t < 0.004) contacts.push(pops(e) ? { finger: 0, string: sOf(e), point: under(e) } : { finger: 4, string: sOf(e), point: G.point(SLAP_D, stringB(spec, sOf(e), SLAP_D), 0) });
    const hand = buildHand(1, wrist, Y, Z, [index, hp([.010, .104, -.034]), hp([-.009, .102, -.034]), hp([-.027, .092, -.032])], hp(THUMB_AT), add(mul(X, 0.4), mul(Z, 0.9)));
    return { hand, contacts };
  }
  // Fingerstyle: index and middle alternate, the thumb rests on the pickup.
  function pluckHand(P, t) {
    const { spec, G, events } = P, k = indexAt(events, t), e = events[Math.max(0, k)], next = events[k + 1];
    const D = 0.092, sOf = x => (x.notes[0] ? x.notes[0].s : 1), sb = s => stringB(spec, s, D);
    let drop = sb(sOf(e));
    if (next) { const move = Math.min(0.16, (next.t - e.t) * 0.7); if (t > next.t - move) drop += (sb(sOf(next)) - drop) * smooth((t - next.t + move) / move); }
    const Y = unit(add(add(mul(G.B, -0.86), mul(G.A, -0.34)), mul(G.N, -0.06))), Z = ortho(G.N, Y), X = cross(Y, Z);
    const anchor = G.point(0.140, 0.052, -0.002);
    // The thumb stays on the pickup; the wrist sinks as the higher strings are played.
    const down = (sb(0) - drop) * 0.45;
    const wrist = add(add(add(add(anchor, mul(X, -0.066)), mul(Y, -0.064)), mul(Z, 0.034)), mul(G.B, -down));
    const contacts = [];
    const targets = [0, 1].map(finger => {
      // Where this finger last played and where it plays next.
      let last = null, coming = null;
      for (let j = k; j >= 0 && j > k - 3; j--) if (j % 2 === finger) { last = events[j]; break; }
      for (let j = k + 1; j < events.length && j < k + 3; j++) if (j % 2 === finger) { coming = events[j]; break; }
      const on = x => G.point(D - finger * 0.016, sb(sOf(x)), 0);
      let target = add(G.point(D - finger * 0.016, drop, 0), add(mul(G.B, -0.008), mul(G.N, 0.009)));
      if (last) { // follow through towards the thumb, then release
        const age = t - last.t, through = add(on(last), add(mul(G.B, 0.008), mul(G.N, 0.001)));
        if (age < 0.035) target = lerp(on(last), through, age / 0.035);
        else if (age < 0.16) target = lerp(through, target, smooth((age - 0.035) / 0.125));
      }
      if (coming) {
        const lead = Math.min(0.09, (coming.t - (events[k]?.t ?? coming.t - 1)) * 0.6);
        if (t > coming.t - lead) target = lerp(target, on(coming), smooth((t - coming.t + lead) / lead));
      }
      if (last && t - last.t < 0.004) contacts.push({ finger, string: sOf(last), point: on(last) });
      return target;
    });
    const hp = p => add(add(add(wrist, mul(X, p[0])), mul(Y, p[1])), mul(Z, p[2]));
    const tips = [...targets, hp([-0.012, 0.118, -0.046]), hp([-0.030, 0.106, -0.042])];
    let hand = buildHand(1, wrist, Y, Z, tips, anchor);
    for (let it = 0, up = 0; it < 4; it++) { const lift = WH.backBend(hand.fingers, Z); if (lift < 0.0004 || (up += lift) > 0.025) break; hand = buildHand(1, add(hand.wrist, mul(Z, lift)), Y, Z, tips, anchor); }
    return { hand, contacts };
  }

  const SHOULDER_L = [0.180, 1.39, -0.015], SHOULDER_R = [-0.180, 1.39, -0.015];
  function stateAt(P, t, groove = { dip: 0, nod: 0, yaw: 0, sway: 0 }) {
    const tc = Number.isFinite(t) ? t : 0, left = fretHand(P, tc), right = P.spec.right ? P.spec.right(P, tc) : P.kind !== 'ebass' ? pickHand(P, tc) : P.slapped ? slapHand(P, tc) : pluckHand(P, tc);
    const armL = solveArm(SHOULDER_L, left.hand.wrist, P.spec.elbowL || [0.35, -1.0, 0.10]);
    const armR = solveArm(SHOULDER_R, right.hand.wrist, P.spec.elbowR || [-1.0, 0.20, -0.55]);
    // Eyes go to the neck unless someone starts a solo.
    const look = Math.min(1, Math.abs(groove.yaw) * 1.6);
    const head = { pos: [groove.sway * 0.008, 1.590, -0.016 - groove.nod * 0.10], pitch: 0.10 + groove.nod + 0.10 * (1 - look), yaw: Math.PI + groove.yaw + (1 - look) * 0.30, roll: groove.sway * 0.03 };
    const events = P.events, k = indexAt(events, tc), e = events[k];
    return {
      kind: P.kind, time: tc, plan: P, head, dip: groove.dip,
      handL: left.hand, handR: right.hand, armL, armR, pick: right.pick, bow: right.bow, contacts: [...left.contacts, ...right.contacts], position: left.position,
      sounding: e && tc < e.end ? e.notes : [],
      expression: { breath: 0, energy: 0, frame: { U: [1, 0, 0], V: [0, 1, 0], W: [0, 0, 1], O: [0, -groove.dip, 0] } },
      cameraSubjects: { left: left.hand.wrist, right: right.hand.wrist, hands: lerp(left.hand.wrist, right.hand.wrist, 0.5), neck: P.G.point(P.spec.scale * 0.6, 0, 0) },
    };
  }

  // ---- Instrument ------------------------------------------------------------
  // Flat triangles [position, normal] of a polygon (d, b) extruded from n0 to n1.
  function extrude(outline, n0, n1) {
    const pts = [];
    for (let i = 0; i < outline.length; i++) { // Catmull-Rom through the outline
      const [a, b, c, d] = [-1, 0, 1, 2].map(k => outline[(i + k + outline.length) % outline.length]);
      for (let j = 0; j < 4; j++) {
        const u = j / 4;
        pts.push([0, 1].map(x => 0.5 * (2 * b[x] + (c[x] - a[x]) * u + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * u * u + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * u * u * u)));
      }
    }
    const area = pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
    if (area < 0) pts.reverse();
    const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const left = pts.map((_, i) => i), tris = [];
    while (left.length > 2) { // ear clipping
      let cut = false;
      for (let i = 0; i < left.length && !cut; i++) {
        const ia = left[(i + left.length - 1) % left.length], ib = left[i], ic = left[(i + 1) % left.length], a = pts[ia], b = pts[ib], c = pts[ic];
        if (turn(a, b, c) <= 0) continue;
        if (left.some(j => j !== ia && j !== ib && j !== ic && turn(a, b, pts[j]) >= 0 && turn(b, c, pts[j]) >= 0 && turn(c, a, pts[j]) >= 0)) continue;
        tris.push([a, b, c]); left.splice(i, 1); cut = true;
      }
      if (!cut) break;
    }
    const data = [], put = (p, n, normal) => data.push(p[0], p[1], n, ...normal);
    for (const t of tris) { for (const p of t) put(p, n1, [0, 0, 1]); for (const p of t.slice().reverse()) put(p, n0, [0, 0, -1]); }
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length], d = [q[0] - p[0], q[1] - p[1]], l = Math.hypot(...d) || 1, normal = [d[1] / l, -d[0] / l, 0];
      put(p, n0, normal); put(q, n0, normal); put(q, n1, normal); put(p, n0, normal); put(q, n1, normal); put(p, n1, normal);
    });
    return new Float32Array(data);
  }
  const meshes = new Map();
  function meshesOf(kind) {
    let m = meshes.get(kind);
    if (m) return m;
    const spec = SPEC[kind], bass = kind === 'ebass', half = spec.nutW / 2, heel = spec.heelW / 2, L = spec.scale;
    const guard = bass ? [[.01, -.02], [.07, -.075], [.17, -.082], [.252, -.050], [.245, -.036], [.13, -.050], [.05, -.052]] : [[-.01, -.040], [.05, -.100], [.15, -.085], [.235, -.050], [.215, .050], [.245, .082], [.19, .086], [.14, .058], [.03, .060], [.015, -.010]];
    const flat = (quad, n0, n1) => { // straight-edged fretboard
      const data = [], put = (p, n, normal) => data.push(p[0], p[1], n, ...normal), [a, b, c, d] = quad;
      for (const p of [a, b, c, a, c, d]) put(p, n1, [0, 0, 1]);
      for (const p of [a, c, b, a, d, c]) put(p, n0, [0, 0, -1]);
      for (const [p, q, s] of [[a, b, 1], [d, c, -1]]) for (const [x, n] of [[p, n0], [q, n0], [q, n1], [p, n0], [q, n1], [p, n1]]) put(x, n, [0, s, 0]);
      return new Float32Array(data);
    };
    m = {
      body: extrude(OUTLINE[kind], BACK, TOP), guard: extrude(guard, TOP, TOP + .0025),
      head: window.StringHeads.electric({ nut: spec.open.map((_, i) => stringB(spec, i, L)), stringZ: -.0006 - BOARD, gauges: spec.open.map((_, i) => spec.gauge * (1.9 - 1.1 * i / (spec.open.length - 1))), bass, face: -.0105, back: -.0245, half, color: bass ? spec.body : maple, lacquer: bass ? spec.lacquer : 0.2 }),
      neck: window.StringHeads.loft([spec.join - .03, L], [heel, half].map(h => Array.from({ length: 17 }, (_, i) => { const a = Math.PI * i / 16; return [h * Math.cos(a), BOARD - .0050 + (NECK_BACK - BOARD + .0050) * Math.sin(a) ** .75]; }).concat([[-h, BOARD - .0012], [h, BOARD - .0012]]))), board: flat([[spec.join - .02, heel - .001], [L, half - .0005], [L, -half + .0005], [spec.join - .02, -heel + .001]], BOARD - .0012, BOARD - .0006),
    };
    meshes.set(kind, m);
    return m;
  }
  const chrome = [.74, .75, .78], steel = [.66, .65, .60], black = [.020, .020, .023], maple = [.62, .40, .18], rosewood = [.090, .045, .030], ivory = [.92, .90, .82], strap = [.12, .075, .045], cord = [.018, .018, .02];

  function drawInstrument(R, S) {
    const P = S.plan, { spec, G } = P, { point, A, B, N } = G, m = meshesOf(P.kind), bass = P.kind === 'ebass', L = spec.scale, count = spec.open.length;
    R.mesh(m.body, spec.body, G.F, spec.lacquer);
    R.mesh(m.guard, spec.guard, G.F, 0.2);
    R.mesh(m.neck, maple, G.F, 0.15);
    R.mesh(m.board, rosewood, G.F);
    window.StringHeads.draw(R, m.head, { U: A, V: B, W: N, O: point(L, 0, BOARD) });
    const block = (d, b, n, sd, sb, sn, color, metal = 0) => R.oriented('box', point(d, b, n), [sd, sb, sn], color, metal, A, B, N);
    // Frets and position dots.
    const widthAt = d => spec.heelW + (spec.nutW - spec.heelW) * clamp((d - spec.join) / (L - spec.join), 0, 1);
    for (let f = 1; f <= spec.frets; f++) { const d = fretAt(spec, f); block(d, 0, BOARD, .0022, widthAt(d) - .002, .0022, chrome, 0.9); }
    for (const f of [3, 5, 7, 9, 12, 15, 17, 19]) {
      const d = (fretAt(spec, f) + fretAt(spec, f - 1)) / 2;
      for (const b of f === 12 ? [-.010, .010] : [0]) R.oriented('sphere', point(d, b, BOARD - .0004), [.0032, .0032, .0006], ivory, 0.3, A, B, N);
    }
    // Strings and bridge.
    for (let s = 0; s < count; s++) {
      const gauge = spec.gauge * (1.9 - 1.1 * s / (count - 1));
      R.segment(point(0, stringB(spec, s, 0), -.0006), point(L, stringB(spec, s, L), -.0006), gauge, steel, 'column', 0.9);
      block(0, stringB(spec, s, 0), -.006, .012, spec.bridgeSp * 0.8, .010, chrome, 0.95);
    }
    block(-.008, 0, TOP + .002, .030, spec.bridgeSp * (count - 1) + .022, .005, chrome, 0.9);
    // Pickups, controls and the strap pins.
    for (const d of bass ? [.070, .140] : [.052, .165]) {
      const wide = spec.bridgeSp * (count - 1) + .018;
      block(d, 0, -.0095, bass ? .030 : .036, wide, .009, black, 0.3);
      for (let s = 0; s < count; s++) R.oriented('sphere', point(d, stringB(spec, s, d), -.0052), [.0032, .0032, .0012], chrome, 0.9, A, B, N);
    }
    for (let i = 0; i < 3; i++) R.oriented('sphere', point(-.012 + i * .034, -.112 - i * .006, TOP + .008), [.011, .011, .009], chrome, 0.85, A, B, N);
    // Strap: upper horn, over the left shoulder, down the back to the end pin.
    const path = window.Figure.strapPath(point(bass ? .345 : .292, .146, TOP - .02), point(bass ? -.098 : -.083, 0, BACK + .02), .194, .132);
    for (let i = 0; i + 1 < path.length; i++) ribbon(R, path[i], path[i + 1], .046, .005, strap);
    for (const end of [path[0], path.at(-1)]) R.ball(end, [.009, .009, .009], chrome, 0.9);
    // Cable from the jack to the floor behind the player.
    const jack = point(-.045, -.158, TOP - .022), floor = S.dip + .006;
    const cable = [jack, point(-.070, -.215, TOP - .03), [-0.36, 0.55, -0.10], [-0.38, floor, 0.02], [-0.24, floor, 0.30], [0.06, floor, 0.52]];
    for (let i = 0; i + 1 < cable.length; i++) R.segment(cable[i], cable[i + 1], .0042, cord, 'column');
    R.segment(point(-.040, -.150, TOP - .022), jack, .008, chrome, 'column', 0.9);
    if (S.pick) { // a teardrop pick between thumb and index
      const down = unit(sub(S.pick.tip, S.pick.grip)), side = ortho(S.pick.side, down), flat = cross(side, down);
      R.oriented('tail', add(S.pick.tip, mul(down, -.012)), [.0095, -.013, .006], [.92, .58, .14], 0.3, side, down, flat);
    }
  }
  function ribbon(R, a, b, width, thick, color) {
    const d = sub(b, a), length = Math.hypot(...d), Y = mul(d, 1 / (length || 1));
    let X = cross(Y, [0, 0, 1]); if (Math.hypot(...X) < 1e-4) X = [1, 0, 0]; X = unit(X);
    R.oriented('box', mul(add(a, b), 0.5), [width, length + .008, thick], color, 0, X, Y, cross(X, Y));
  }

  const drawHands = WH.handDrawer();
  const ebony = [.032, .034, .042];
  function draw(R, S, opts) {
    return WH.drawPlayer(R, S, opts, { female: false, gown: [0.048, 0.050, 0.062], ebony, hands: drawHands, instrument: drawInstrument });
  }
  return { SPEC, PICK_D, SLAP_D, POP_D, plan, stateAt, draw, stop, fretAt, stringB, pickAt, frameOf, buildHand, ortho, extrude, indexAt };
})();
