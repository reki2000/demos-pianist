'use strict';
/* Players who strike with a stick in each hand: drum kit, marimba, timpani (window.StickHands).
 *
 * assign()  shares the strokes between two hands so that neither has to rush or cross.
 * path()    moves the tip from stroke to stroke in one unhurried curve that uses all
 *           the time there is, and leaves early when there is plenty.
 * hold()    matched grip, palm down: elbow beside the body, forearm, hand and stick
 *           almost in line, the stick held between the thumb and the first joint of the
 *           index finger while the other fingers close loosely under it.
 * assignPairs(), pairPath() and holdPair() do the same for the marimbist's four mallets, two
 * crossed in each hand (Burton grip): tips [outer, inner], the outer one towards the elbow side.
 * Frame: +X is the player's left, -X the right, -Z away from the player. */
window.StickHands = (() => {
  const K = window.Kin, WH = window.WindHands, { add, sub, mul, dot, cross, unit, lerp, clamp } = K;
  const ease = u => { u = clamp(u, 0, 1); return u * u * u * (10 - 15 * u + 6 * u * u); };
  const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2], (a[1] - b[1]) * 0.7);

  /* strokes: [{ t, hand?: 'RH' | 'LH', at(hand) -> point }] in time order. Returns the hand of each. */
  function assign(strokes, rest) {
    const HANDS = ['RH', 'LH'], WIDTH = 14;
    let beam = [{ cost: 0, last: { RH: { t: -1, p: rest.RH }, LH: { t: -1, p: rest.LH } }, prev: null, hand: null }];
    for (const s of strokes) {
      const next = [];
      for (const b of beam) for (const h of HANDS) {
        const o = h === 'RH' ? 'LH' : 'RH', p = s.at(h), from = b.last[h], other = b.last[o], dt = Math.max(0.004, s.t - from.t);
        const speed = flat(p, from.p) / dt;
        let cost = Math.min(400, (speed / 1.3) ** 2) + (dt < 0.105 ? 260 * (0.105 - dt) / 0.105 + 3 : 0);
        const near = Math.exp(-(s.t - other.t) / 0.5), cross = h === 'RH' ? p[0] - other.p[0] : other.p[0] - p[0];
        cost += near * Math.max(0, cross + 0.02) * 14; // the right hand stays on the right
        if (s.hand && s.hand !== h) cost += 5;
        if (!s.hand && b.hand === h && dt < 0.4) cost += 0.5; // otherwise the hands alternate
        next.push({ cost: b.cost + cost, last: { ...b.last, [h]: { t: s.t, p } }, prev: b, hand: h });
      }
      next.sort((a, b) => a.cost - b.cost); beam = next.slice(0, WIDTH);
    }
    const out = []; for (let b = beam[0]; b.prev; b = b.prev) out.push(b.hand);
    return out.reverse();
  }

  /* The strokes a hand can really reach, of those given to it: where a chord or a flourish asks for
   * more than two sticks can do, the louder stroke stays and the hand does not jump. */
  function playable(events, top = 2.3) {
    const out = [], reach = (a, b) => b.t - a.t > 0.075 && flat(a.p, b.p) / (b.t - a.t) < top;
    for (const e of events) {
      const q = out[out.length - 1];
      if (!q || reach(q, e)) out.push(e);
      else if (e.v > q.v * 1.15 && (out.length < 2 || reach(out[out.length - 2], e))) out[out.length - 1] = e;
    }
    return out;
  }

  /* events of one hand: [{ t, p, v (0..1) }]; idle: where it waits. Height of a full stroke: h.
   * Returns { p: point on the surface below the tip, lift, near: events around t }. */
  function path(events, t, idle, h = 0.13) {
    let lo = 0, hi = events.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (events[m].t <= t) lo = m + 1; else hi = m; }
    const a = events[lo - 1], b = events[lo], HOVER = h * 0.45;
    if (!a && !b) return { p: idle, lift: HOVER, a, b, u: 0 };
    const full = e => h * (0.45 + 0.55 * clamp(e.v, 0, 1));
    if (!a || !b) { // before the first and after the last stroke
      const e = a || b, d = a ? t - e.t : e.t - t, travel = 0.55 + flat(e.p, idle) * 0.9, up = full(e);
      const lift = a ? (d < 0.12 ? up * 0.8 * Math.sin(d / 0.12 * Math.PI / 2) : HOVER + (up * 0.8 - HOVER) * (1 - ease((d - 0.12) / 0.5)))
        : (d < 0.11 ? up * (1 - (1 - d / 0.11) ** 2) : HOVER + (up - HOVER) * (1 - ease((d - 0.11) / 0.35)));
      return { p: lerp(e.p, idle, ease((d - 0.10) / travel)), lift, a, b, u: a ? 0 : 1 };
    }
    const T = b.t - a.t, x = t - a.t, dist = flat(a.p, b.p);
    // Travel: leave after the rebound, arrive a little early; with time to spare, move calmly and wait there.
    const out = Math.min(0.030, T * 0.10), arrive = T - Math.min(0.060, T * 0.16), need = 0.32 + dist * 1.1, span = Math.min(arrive - out, need);
    const start = Math.min(out + Math.max(0, (arrive - out - span) * 0.35), arrive - span), u = ease((x - start) / span);
    const p = lerp(a.p, b.p, u);
    let lift;
    const room = clamp(T / 0.30, 0.30, 1), top = full(b) * room, back = full(a) * 0.72 * room;
    if (T < 0.42) { // one continuous swing: up to the middle, down with the wrist
      const m = 0.52, y = x / T, H = Math.max(top, back * 0.8);
      lift = y < m ? H * Math.sin(y / m * Math.PI / 2) : H * Math.cos((y - m) / (1 - m) * Math.PI / 2) ** 0.85;
    } else {
      const up = 0.10, down = 0.16;
      if (x < up) lift = back * Math.sin(x / up * Math.PI / 2);
      else if (x < T - down) lift = HOVER + (back - HOVER) * (1 - ease((x - up) / Math.min(0.4, T - down - up)));
      else { const y = (x - T + down) / down; lift = y < 0.5 ? HOVER + (top - HOVER) * K.smooth(y / 0.5) : top * (1 - ((y - 0.5) / 0.5) ** 2); }
    }
    lift += Math.sin(Math.PI * u) * Math.min(0.05, dist * 0.10) + Math.max(0, a.p[1] + (b.p[1] - a.p[1]) * u - p[1]);
    return { p, lift, a, b, u };
  }

  /* right: which hand; P: point on the surface; lift: height of the tip above it;
   * shoulder; elbow: where the elbow likes to hang; o: { reach: fulcrum to tip, length, radius, slope } */
  function hold(right, P, lift, shoulder, elbow, { reach = 0.27, length = 0.405, radius = 0.0072, slope = 0.15, armLength = WH.ARM_LEN } = {}) {
    const inward = right ? 1 : -1, heading = h => [inward * Math.sin(h), 0, -Math.cos(h)];
    // h: heading of the forearm (0 = straight ahead, positive = inwards); the stick points further inwards.
    const angle = h => 0.58 - 0.26 * clamp((h - 0.10) / 0.7, 0, 1);
    let h = 0.1;
    for (let i = 0; i < 14; i++) {
      const a = angle(h), W = sub(sub(P, mul(heading(h + a), reach)), mul(heading(h), 0.085)), d = sub(W, elbow);
      h += (clamp(Math.atan2(inward * d[0], Math.max(0.10, -d[2])), -0.55, 1.15) - h) * 0.38;
    }
    const a = angle(h), away = heading(h + a), s = Math.sin(slope);
    const G = add(sub(P, mul(away, reach * Math.cos(slope))), [0, reach * s + lift * 0.42, 0]); // fulcrum
    const D = unit(sub(add(P, [0, lift, 0]), G)), tip = lift < 1e-6 ? P : add(G, mul(D, reach));
    const Z = unit(sub([-inward * 0.24, 1, 0], mul(D, dot([-inward * 0.24, 1, 0], D)))); const S = mul(cross(D, Z), inward); // towards the thumb
    const X = add(mul(S, Math.cos(a)), mul(D, Math.sin(a))), Y = add(mul(S, -Math.sin(a)), mul(D, Math.cos(a)));
    // Where the stick runs in the hand: through the fulcrum f, out under the heel of the little finger.
    const f = [0.0245, 0.0880, -0.0215 - radius], along = [Math.sin(a), Math.cos(a), 0], across = [Math.cos(a), -Math.sin(a), 0];
    const wrist = sub(G, add(mul(X, f[0]), add(mul(Y, f[1]), mul(Z, f[2])))), pt = p => add(wrist, add(mul(X, p[0]), add(mul(Y, p[1]), mul(Z, p[2]))));
    const onStick = x => { const k = Math.max(-0.060, (x - f[0]) / along[0]); return [x, f[1] + along[1] * k, f[2]]; };
    const under = radius + 0.0062;
    const seats = [ // finger ends below the shaft, the last two only resting in the palm
      add(onStick(0.0275), [0, -0.0060, -under - 0.0015]), add(onStick(0.0070), [0, 0.0080, -under + 0.0052]), add(onStick(-0.0112), [0, 0.0060, -under + 0.0066]), [-0.0310, 0.0400, -0.0330],
    ];
    const hint = unit(add(mul(Y, 0.75), mul(Z, 0.66)));
    const fingers = seats.map((p, i) => ({ ...WH.solveFinger(pt(WH.ROOT[i]), pt(p), WH.FINGER_LEN[i], hint, 20), radii: WH.FINGER_RADII[i] }));
    const pad = pt(add(add(f, mul(along, -0.006)), add(mul(across, radius + 0.0040), [0, 0, -0.0010])));
    const thumbInfo = WH.solveFinger(pt(WH.ROOT[4]), pad, WH.THUMB_LEN, unit(add(mul(X, 0.85), mul(Z, 0.30))), 20);
    const arm = WH.solveArm(shoulder, wrist, sub(elbow, lerp(shoulder, wrist, 0.5)), armLength, 0.05, 0.002);
    return {
      hand: { model: 'stick', wrist, palmPos: pt([0, 0.035, 0]), basis: [X, Y, Z], fingers, thumb: thumbInfo.points, thumbInfo, thumbTarget: pad },
      arm, stick: { butt: add(G, mul(D, reach - length)), tip, grip: G, dir: D },
    };
  }
  // ---- Two mallets in each hand ----
  const NEAR = 0.052, WIDE = 0.36, side = h => (h === 'RH' ? -1 : 1);
  /* strokes: [{ t, p, v }] in time order, y0/z0: where an idle head hangs.
   * Returns per hand [{ t, tips: [outer, inner], hit: [v, v] }]. */
  function assignPairs(strokes, rest, home) {
    let beam = [{ cost: 0, prev: null, RH: { t: -1, tips: rest.RH, hits: [-9, -9] }, LH: { t: -1, tips: rest.LH, hits: [-9, -9] } }];
    for (const s of strokes) {
      const next = [];
      for (const b of beam) for (const h of ['RH', 'LH']) for (const m of [0, 1]) {
        const from = b[h], o = side(h), other = b[h === 'RH' ? 'LH' : 'RH'], chord = s.t - from.t < 0.030, dt = Math.max(0.03, s.t - from.t);
        if (chord && s.t - from.hits[m] < 0.030) continue;
        const tips = from.tips.slice(); tips[m] = s.p;
        const k = 1 - m, sign = m === 0 ? -o : o, gap = clamp((from.tips[k][0] - s.p[0]) * sign, NEAR, WIDE), x = s.p[0] + sign * gap; // the partner keeps its place if the hand still spans it
        const shift = Math.abs(x - from.tips[k][0]);
        if (chord && shift > 0.002) continue;
        if (!chord) tips[k] = home(x);
        let cost = chord ? 0 : Math.min(400, ((flat(s.p, from.tips[m]) * 0.5 + shift) / dt / 0.8) ** 2) + Math.max(0, gap - 0.24) * 12;
        if (s.t - from.hits[m] < 0.13) cost += 6 + 200 * Math.max(0, 0.10 - (s.t - from.hits[m]));
        if (!chord && dt < 0.09) cost += 3;
        if (dt < 0.35 && !chord) cost += 0.35;
        cost += 60 * Math.max(0, (tips[1][0] - other.tips[1][0]) * -o + 0.035); // the hands do not cross
        const hits = from.hits.slice(); hits[m] = s.t;
        next.push({ ...b, cost: b.cost + cost, prev: b, [h]: { t: s.t, tips, hits }, hand: h, m, s });
      }
      if (!next.length) continue;
      next.sort((a, b) => a.cost - b.cost); beam = next.slice(0, 36);
    }
    const out = { RH: [], LH: [] }, chain = []; for (let b = beam[0]; b.prev; b = b.prev) chain.push(b);
    for (const b of chain.reverse()) {
      const list = out[b.hand], q = list[list.length - 1], hit = [0, 0]; hit[b.m] = b.s.v;
      if (q && b.s.t - q.t < 0.030) { q.tips = b[b.hand].tips; q.hit[b.m] = b.s.v; } else list.push({ t: b.s.t, tips: b[b.hand].tips, hit });
    }
    const mid = e => ({ t: e.t, v: Math.max(...e.hit), p: lerp(e.tips[0], e.tips[1], 0.5), e });
    for (const h in out) out[h] = playable(out[h].map(mid)).map(x => x.e);
    return out;
  }
  function pairPath(events, t, idle, h = 0.11) {
    return [0, 1].map(m => {
      const q = path(events.map ? views(events)[m] : [], t, idle[m], h), low = e => (e && !e.v ? 0.034 : 0), T = q.a && q.b ? (t - q.a.t) / (q.b.t - q.a.t) : 0;
      const ground = q.a && q.b ? low(q.a) + (low(q.b) - low(q.a)) * ease(T) : low(q.a || q.b) * (1 - q.u * 0);
      return { p: q.p, lift: ground + q.lift * (1 - ground * 12) };
    });
  }
  const cache = new WeakMap();
  function views(events) {
    if (!cache.has(events)) cache.set(events, [0, 1].map(m => events.map(e => ({ t: e.t, p: e.tips[m], v: e.hit[m] }))));
    return cache.get(events);
  }
  function holdPair(right, tips, lifts, shoulder, elbow, { reach = 0.335, butt = 0.055, radius = 0.0040, slope = 0.17 } = {}) {
    const inward = right ? 1 : -1, heading = h => [inward * Math.sin(h), 0, -Math.cos(h)], M = lerp(tips[0], tips[1], 0.5), w = Math.hypot(tips[0][0] - tips[1][0], tips[0][2] - tips[1][2]) / 2, L = Math.sqrt(reach * reach - w * w);
    let h = 0.1;
    for (let i = 0; i < 14; i++) { const d = sub(sub(M, mul(heading(h), L + 0.045)), elbow); h += (clamp(Math.atan2(inward * d[0], Math.max(0.10, -d[2])), -0.55, 1.0) - h) * 0.38; }
    const up = (lifts[0] + lifts[1]) / 2, C = add(sub(M, mul(heading(h), L * Math.cos(slope))), [0, reach * Math.sin(slope) + up * 0.45, 0]); // where the shafts cross
    const ends = tips.map((p, i) => add(p, [0, lifts[i], 0])), aim = unit(sub(lerp(ends[0], ends[1], 0.5), C)), dirs = ends.map(e => unit(sub(e, C)));
    const Y = aim, Z = unit(sub([-inward * 0.16, 1, 0], mul(Y, dot([-inward * 0.16, 1, 0], Y)))), X = mul(cross(Y, Z), inward);
    const c = [0.0170, 0.0470, -0.0275], wrist = sub(C, add(mul(X, c[0]), add(mul(Y, c[1]), mul(Z, c[2])))), pt = p => add(wrist, add(mul(X, p[0]), add(mul(Y, p[1]), mul(Z, p[2]))));
    const local = d => [dot(d, X), dot(d, Y), dot(d, Z)], [out, inn] = dirs.map(local), on = (d, k) => add(c, mul(d, k)), r = radius;
    const hint = unit(add(mul(Y, 0.75), mul(Z, 0.66)));
    const seats = [
      add(on(inn, 0.056), [-(r + 0.0062), 0, -0.0060]),  // the index lies between the shafts and spreads them
      add(on(out, 0.032), [-0.0010, 0, -(r + 0.0068)]),   // the middle finger closes around the outer one
      [-0.0060, 0.0480, -0.0275 - r - 0.0072], [-0.0230, 0.0420, -0.0340],
    ];
    const fingers = seats.map((p, i) => ({ ...WH.solveFinger(pt(WH.ROOT[i]), pt(p), WH.FINGER_LEN[i], hint, 20), radii: WH.FINGER_RADII[i] }));
    const pad = pt(add(on(inn, 0.034), [r + 0.0062, -0.002, -0.0008])), thumbInfo = WH.solveFinger(pt(WH.ROOT[4]), pad, WH.THUMB_LEN, unit(add(mul(X, 0.85), mul(Z, 0.30))), 20);
    return {
      hand: { model: 'mallets', wrist, palmPos: pt([0, 0.035, 0]), basis: [X, Y, Z], fingers, thumb: thumbInfo.points, thumbInfo, thumbTarget: pad },
      arm: WH.solveArm(shoulder, wrist, sub(elbow, lerp(shoulder, wrist, 0.5)), WH.ARM_LEN, 0.05, 0.002),
      sticks: ends.map((e, i) => { const n = mul(Z, i ? 0.0030 : -0.0030); return { butt: add(sub(C, mul(dirs[i], butt)), n), tip: e, grip: C, dir: dirs[i] }; }),
    };
  }
  return { assignPairs, pairPath, holdPair, ease, assign, playable, path, hold };
})();
