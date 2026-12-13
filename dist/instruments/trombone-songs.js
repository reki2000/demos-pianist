'use strict';
/* Harmonic partials, 7-position slide chart, DP slide planner, and
 * public-domain classical repertoire for Bb Tenor Trombone.
 * Source editions:
 *  - Alexandre Guilmant, Morceau Symphonique Op. 88 (public domain, Paris 1902)
 *  - W. A. Mozart, Requiem in D minor K. 626 — Tuba Mirum (public domain, Breitkopf & Härtel)
 * Note format: [timeSec, durSec, midiPitch, velocity]. */
window.TROMBONE_DATA = (() => {
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function midi(name) {
    const m = /^([A-G])([#b]?)(\d)$/.exec(name);
    return (Number(m[3]) + 1) * 12 + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  }
  function seq(bpm, items, gate = 0.93) {
    const spb = 60 / bpm, notes = [];
    let beat = 0;
    for (const it of items) {
      const [n, dur, vel = 86] = it;
      if (n !== 'R') notes.push([+(beat * spb).toFixed(4), +(dur * spb * gate).toFixed(4), typeof n === 'number' ? n : midi(n), vel]);
      beat += dur;
    }
    return { notes, duration: +(beat * spb + 0.8).toFixed(3) };
  }

  // Authentic Bb tenor trombone slide table (positions 1..7 across partials 2..10).
  // Partial roots (1st position concert pitches): Bb2(46), F3(53), Bb3(58), D4(62),
  // F4(65), Ab4(68, flat 7th partial), Bb4(70), C5(72), D5(74).
  const PARTIAL_ROOTS = [
    [2, 46, false], [3, 53, false], [4, 58, false], [5, 62, false],
    [6, 65, false], [7, 68, true],  [8, 70, false], [9, 72, false], [10, 74, false],
  ];
  const POS_BY_PITCH = new Map();
  for (let p = 40; p <= 74; p++) POS_BY_PITCH.set(p, []);
  for (const [partial, root, flatPartial] of PARTIAL_ROOTS) {
    for (let pos = 1; pos <= 7; pos++) {
      const pitch = root - (pos - 1);
      if (pitch < 40 || pitch > 74) continue;
      if (partial === 7 && pos > 3) continue; // lower 7th-partial positions duplicate 6th partial
      if (partial === 9 && pos > 3) continue;
      if (partial === 10 && pos > 2) continue;
      POS_BY_PITCH.get(pitch).push({ pos, partial, flatPartial });
    }
  }
  // Mark primary (standard first-choice) position per pitch: shortest non-flat position.
  for (const [, list] of POS_BY_PITCH) {
    list.sort((a, b) => (a.flatPartial !== b.flatPartial ? (a.flatPartial ? 1 : -1) : a.pos - b.pos));
    for (let i = 0; i < list.length; i++) list[i].primary = i === 0;
  }

  function candidates(concertMidi) {
    let p = Math.round(concertMidi);
    while (p < 40) p += 12;
    while (p > 74) p -= 12;
    return POS_BY_PITCH.get(p) || [{ pos: 1, partial: 4, flatPartial: false, primary: true }];
  }

  // Dynamic programming over note sequence to pick idiomatic positions & alternates.
  function planPositions(song) {
    const raw = song.notes || [];
    if (!raw.length) return [];
    const glissMap = new Map();
    if (Array.isArray(song.glissandi)) {
      for (const g of song.glissandi) glissMap.set(g.index, g);
    }
    const candList = raw.map((n, i) => {
      const list = candidates(n[2]);
      const ov = song.posOverrides?.[i];
      if (ov != null) {
        const hit = list.find(c => c.pos === ov);
        return hit ? [hit] : [{ pos: ov, partial: list[0].partial, flatPartial: false, primary: false }];
      }
      return list;
    });

    const N = raw.length;
    const dp = Array.from({ length: N }, (_, i) => new Float64Array(candList[i].length));
    const back = Array.from({ length: N }, (_, i) => new Int32Array(candList[i].length));
    for (let k = 0; k < candList[0].length; k++) {
      const c = candList[0][k];
      dp[0][k] = c.primary ? 0 : (c.flatPartial ? 3.8 : 0.95);
    }
    for (let i = 1; i < N; i++) {
      const dt = Math.max(0.02, raw[i][0] - (raw[i - 1][0] + raw[i - 1][1]));
      const speedWeight = dt < 0.12 ? 0.55 : dt < 0.30 ? 0.35 : 0.18;
      for (let k = 0; k < candList[i].length; k++) {
        const c = candList[i][k];
        const baseCost = c.primary ? 0 : (c.flatPartial ? 3.8 : 0.95);
        let best = Infinity, bestJ = 0;
        for (let j = 0; j < candList[i - 1].length; j++) {
          const prev = candList[i - 1][j];
          const prevPos = glissMap.has(i - 1) ? glissMap.get(i - 1).toPos : prev.pos;
          const stepCost = Math.abs(c.pos - prevPos) * speedWeight;
          const total = dp[i - 1][j] + baseCost + stepCost;
          if (total < best) { best = total; bestJ = j; }
        }
        dp[i][k] = best;
        back[i][k] = bestJ;
      }
    }
    let idx = 0;
    for (let k = 1; k < candList[N - 1].length; k++) if (dp[N - 1][k] < dp[N - 1][idx]) idx = k;
    const chosen = new Array(N);
    for (let i = N - 1; i >= 0; i--) {
      chosen[i] = candList[i][idx];
      idx = back[i][idx];
    }
    return chosen.map((c, i) => {
      const g = glissMap.get(i);
      return {
        pos: c.pos,
        partial: c.partial,
        alternate: !c.primary,
        glissTo: g ? (typeof g.toPitch === 'string' ? midi(g.toPitch) : g.toPitch) : null,
        glissToPos: g ? g.toPos : null,
        label: g ? `${c.pos}→${g.toPos}` : `${c.pos}${c.primary ? '' : 'ᵃ'}`,
      };
    });
  }

  // 1. Alexandre Guilmant — Morceau Symphonique, Op. 88 (Eb major, solo tenor trombone)
  const guilmantData = seq(76, [
    // Opening Andante sostenuto — noble declamation & singing phrase
    ['Eb3', 1.5, 92], ['Bb3', 0.5, 88], ['G3', 1.0, 90], ['Eb3', 1.0, 86],
    ['Ab3', 1.5, 92], ['G3', 0.5, 86], ['F3', 1.0, 84], ['Bb2', 1.0, 82],
    ['Eb3', 0.5, 86], ['F3', 0.5, 88], ['G3', 0.5, 90], ['Ab3', 0.5, 92], ['Bb3', 1.0, 94], ['Eb4', 1.0, 96],
    ['D4', 0.75, 92], ['C4', 0.25, 86], ['Bb3', 1.0, 88], ['G3', 2.0, 84],
    ['R', 0.5],
    // Lyrical second phrase exploring mid-upper register & alternate positions
    ['Bb3', 0.5, 84], ['C4', 0.5, 86], ['D4', 0.5, 88], ['Eb4', 0.5, 90], ['F4', 1.0, 94], ['G4', 1.0, 96],
    ['Ab4', 1.0, 98], ['G4', 0.5, 92], ['F4', 0.5, 90], ['Eb4', 1.0, 90], ['D4', 1.0, 88],
    ['C4', 0.5, 86], ['D4', 0.5, 88], ['Eb4', 0.5, 90], ['C4', 0.5, 86], ['Bb3', 1.0, 88], ['G3', 1.0, 84],
    ['F3', 1.5, 86], ['Eb3', 0.5, 82], ['D3', 1.0, 82], ['Bb2', 1.0, 84],
    // Expressive minor-mode episode dipping into low positions 5-7
    ['C3', 1.0, 86], ['Eb3', 0.5, 88], ['G3', 0.5, 90], ['C4', 1.0, 92], ['B3', 1.0, 90],
    ['C4', 0.5, 90], ['G3', 0.5, 86], ['Ab3', 0.5, 86], ['F3', 0.5, 84], ['G3', 1.0, 86], ['D3', 1.0, 82],
    ['Eb3', 0.5, 84], ['D3', 0.5, 82], ['C3', 0.5, 82], ['B2', 0.5, 82], ['C3', 1.0, 86], ['G2', 1.0, 84],
    ['Ab2', 1.0, 86], ['F2', 1.0, 86], ['E2', 1.0, 88], ['F2', 0.5, 86], ['Bb2', 0.5, 90],
    // Allegro moderato — energetic technical arpeggios & heroic climax
    ['Eb3', 0.5, 92], ['G3', 0.5, 92], ['Bb3', 0.5, 94], ['Eb4', 0.5, 96], ['G4', 0.5, 98], ['Eb4', 0.5, 92], ['Bb3', 0.5, 90], ['G3', 0.5, 88],
    ['Ab3', 0.5, 90], ['C4', 0.5, 92], ['Eb4', 0.5, 94], ['Ab4', 0.5, 98], ['G4', 0.5, 96], ['F4', 0.5, 94], ['Eb4', 0.5, 92], ['D4', 0.5, 90],
    ['C4', 0.5, 90], ['D4', 0.5, 90], ['Eb4', 0.5, 92], ['F4', 0.5, 94], ['G4', 0.5, 96], ['Ab4', 0.5, 98], ['Bb4', 1.0, 102],
    ['Ab4', 0.5, 96], ['G4', 0.5, 94], ['F4', 0.5, 92], ['Eb4', 0.5, 90], ['D4', 0.5, 90], ['C4', 0.5, 88], ['Bb3', 0.5, 88], ['Ab3', 0.5, 86],
    ['G3', 0.5, 88], ['Bb3', 0.5, 90], ['Eb4', 0.5, 94], ['Bb3', 0.5, 90], ['G3', 0.5, 88], ['Eb3', 0.5, 86], ['Bb2', 1.0, 90],
    // Closing cadence
    ['Eb3', 0.5, 92], ['F3', 0.5, 94], ['G3', 0.5, 96], ['Bb3', 0.5, 98], ['Eb4', 1.0, 100], ['G4', 1.0, 102],
    ['Eb4', 1.0, 98], ['Bb3', 1.0, 96], ['Eb3', 2.5, 102],
  ]);

  // 2. W. A. Mozart — Requiem K. 626, Tuba Mirum (Bb major, solo tenor trombone)
  const mozartData = seq(64, [
    // Iconic solo opening arpeggio
    ['Bb2', 2.0, 92], ['D3', 1.0, 90], ['F3', 1.0, 92],
    ['Bb3', 2.0, 96], ['D4', 2.0, 98],
    ['F4', 2.5, 100], ['G4', 0.5, 94], ['F4', 0.5, 92], ['Eb4', 0.5, 90],
    ['D4', 1.0, 92], ['C4', 1.0, 88], ['Bb3', 2.0, 88],
    ['R', 0.5],
    // Second answering phrase
    ['Bb3', 1.5, 88], ['C4', 0.5, 86], ['D4', 1.0, 90], ['F3', 1.0, 86],
    ['G3', 1.5, 88], ['A3', 0.5, 88], ['Bb3', 1.0, 90], ['Eb3', 1.0, 84],
    ['F3', 1.0, 86], ['G3', 0.5, 86], ['A3', 0.5, 88], ['Bb3', 1.0, 90], ['C4', 1.0, 90],
    ['D4', 1.5, 94], ['C4', 0.5, 88], ['Bb3', 2.0, 88],
    // Solemn descent & lyrical legato
    ['G3', 1.5, 88], ['Eb3', 0.5, 84], ['C3', 1.0, 84], ['A2', 1.0, 84],
    ['Bb2', 1.0, 86], ['D3', 1.0, 88], ['G3', 1.0, 90], ['F#3', 1.0, 88],
    ['G3', 1.0, 90], ['E3', 1.0, 86], ['F3', 1.5, 88], ['Eb3', 0.5, 84],
    ['D3', 1.0, 84], ['C3', 1.0, 82], ['Bb2', 2.0, 86],
    ['R', 0.5],
    // Culminating call
    ['F3', 1.0, 88], ['Bb3', 1.0, 92], ['D4', 1.0, 94], ['F4', 1.0, 98],
    ['Eb4', 1.0, 94], ['D4', 0.5, 90], ['C4', 0.5, 88], ['D4', 1.0, 92], ['Bb3', 1.0, 88],
    ['G3', 1.0, 88], ['Eb3', 1.0, 84], ['F3', 1.0, 86], ['F2', 1.0, 88],
    ['Bb2', 3.0, 94],
  ]);

  function makeSong(id, title, composer, opus, bpm, fifths, num, den, d, extra = {}) {
    return {
      id, title, composer, opus, bpm, duration: d.duration, notes: d.notes,
      signatures: [{ beat: 0, numerator: num, denominator: den }],
      keySignature: { fifths },
      ...extra,
    };
  }

  const songs = [
    makeSong('guilmant-morceau', 'Morceau Symphonique', 'Alexandre Guilmant', 'Op. 88 — Solo Tenor Trombone', 76, -3, 4, 4, guilmantData),
    makeSong('mozart-tuba-mirum', 'Requiem — Tuba Mirum', 'Wolfgang Amadeus Mozart', 'K. 626 — Solo Trombone', 64, -2, 4, 4, mozartData),
  ];

  // Deterministic 7-position + explicit glissando test song for automated verification.
  const calData = seq(80, [
    ['Bb2', 0.75, 90], ['A2', 0.75, 90], ['Ab2', 0.75, 90], ['G2', 0.75, 90],
    ['F#2', 0.75, 90], ['F2', 0.75, 90], ['E2', 0.75, 90],
    ['F3', 0.75, 90], ['E3', 0.75, 90], ['Eb3', 0.75, 90], ['D3', 0.75, 90],
    ['Db3', 0.75, 90], ['C3', 0.75, 90], ['B2', 0.75, 90],
    ['Bb3', 1.25, 96], ['E3', 1.0, 90],
  ], 0.88);
  const calibrationSong = makeSong('trombone-calibration', '7-Position Calibration', 'Test', 'Pos 1–7 + Gliss', 80, -2, 4, 4, calData, {
    posOverrides: { 0: 1, 1: 2, 2: 3, 3: 4, 4: 5, 5: 6, 6: 7, 7: 1, 8: 2, 9: 3, 10: 4, 11: 5, 12: 6, 13: 7, 14: 1, 15: 7 },
    glissandi: [{ index: 14, toPitch: 'E3', toPos: 7 }],
  });

  return { songs, calibrationSong, candidates, planPositions };
})();
