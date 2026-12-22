'use strict';
/* Jazz Drum Kit GM percussion mapping, swing rhythm builder, and original
 * solo jazz drum compositions (Midnight Ride, Four-Way Conversation & Low Tide). */
window.DRUMS_DATA = (() => {
  const GM_MAP = {
    36: { midi: 36, name: 'Kick',      code: 'BD', target: 'kick',     defaultLimb: 'RF', slot: 1,  head: 'solid',   stem: 'down' },
    38: { midi: 38, name: 'Snare',     code: 'SD', target: 'snare',    defaultLimb: 'LH', slot: 5,  head: 'solid',   stem: 'up' },
    41: { midi: 41, name: 'Floor Tom', code: 'FT', target: 'tomF',     defaultLimb: 'RH', slot: 3,  head: 'solid',   stem: 'up' },
    42: { midi: 42, name: 'Closed HH', code: 'HH', target: 'hh',       defaultLimb: 'RH', slot: 9,  head: 'x',       stem: 'up' },
    44: { midi: 44, name: 'Pedal HH',  code: 'PH', target: 'hhPedal',  defaultLimb: 'LF', slot: -1, head: 'x',       stem: 'down' },
    46: { midi: 46, name: 'Open HH',   code: 'OH', target: 'hh',       defaultLimb: 'RH', slot: 9,  head: 'xopen',   stem: 'up' },
    48: { midi: 48, name: 'High Tom',  code: 'HT', target: 'tomH',     defaultLimb: 'LH', slot: 7,  head: 'solid',   stem: 'up' },
    49: { midi: 49, name: 'Crash',     code: 'CR', target: 'crash',    defaultLimb: 'LH', slot: 10, head: 'x',       stem: 'up', ledger: true },
    51: { midi: 51, name: 'Ride',      code: 'RD', target: 'ride',     defaultLimb: 'RH', slot: 8,  head: 'x',       stem: 'up' },
    53: { midi: 53, name: 'Ride Bell', code: 'RB', target: 'rideBell', defaultLimb: 'RH', slot: 8,  head: 'diamond', stem: 'up' },
  };

  function formatNote(midi) {
    return GM_MAP[midi]?.name || String(midi);
  }

  // Convert straight musical beat to swung beat (swing 0.62 on offbeat 8ths;
  // quarters, 16ths and triplets stay on exact subdivisions).
  function swingBeat(beat, swing = 0.62) {
    const fl = Math.floor(beat + 1e-6);
    const frac = beat - fl;
    return Math.abs(frac - 0.5) < 0.02 ? fl + swing : beat;
  }

  function buildSong({ id, title, composer, opus, bpm, swing = 0.62, totalBars = 32, compose }) {
    const spb = 60 / bpm;
    const raw = [];
    const add = (bar, beatInBar, midi, vel = 88, durBeats = 0.45, limb = null) => {
      const g = GM_MAP[midi];
      if (!g) throw new Error(`Unknown drum GM pitch: ${midi}`);
      const displayBeat = bar * 4 + beatInBar;
      const t = +(swingBeat(displayBeat, swing) * spb).toFixed(4);
      const dur = +(durBeats * spb).toFixed(4);
      const chosenLimb = limb || g.defaultLimb;
      const target = g.target;
      raw.push({ t, dur, midi, vel, limb: chosenLimb, target, displayBeat: +displayBeat.toFixed(4) });
    };

    compose(add);

    raw.sort((a, b) => a.t - b.t || a.midi - b.midi);

    const lastLimbTime = { RH: -99, LH: -99, RF: -99, LF: -99 };
    const notes = [];
    const hits = [];
    for (const h of raw) {
      // a foot already playing this stroke (feathered time under a written figure)
      if ((h.limb === 'RF' || h.limb === 'LF') && h.t - lastLimbTime[h.limb] < 0.045) continue;
      if (h.t - lastLimbTime[h.limb] < 0.045) {
        throw new Error(`Limb conflict in ${id}: ${h.limb} at t=${h.t} (prev=${lastLimbTime[h.limb]}, midi=${h.midi})`);
      }
      lastLimbTime[h.limb] = h.t;
      notes.push([h.t, h.dur, h.midi, h.vel]);
      hits.push({ limb: h.limb, target: h.target, displayBeat: h.displayBeat, midi: h.midi });
    }

    const duration = +(totalBars * 4 * spb + 1.4).toFixed(3);
    return {
      id,
      title,
      composer,
      opus,
      bpm,
      swing,
      duration,
      signatures: [{ beat: 0, numerator: 4, denominator: 4 }],
      keySignature: { fifths: 0 },
      notes,
      hits,
    };
  }

  // Shared jazz pattern helpers
  function rideBar(add, bar, bellOn = false) {
    // Classic "spang-a-lang": 0, 1, 1.5, 2, 3, 3.5
    const r = bellOn ? 53 : 51;
    add(bar, 0,   r,  94, 0.85);
    add(bar, 1,   51, 86, 0.45);
    add(bar, 1.5, 51, 78, 0.45);
    add(bar, 2,   r,  92, 0.85);
    add(bar, 3,   51, 86, 0.45);
    add(bar, 3.5, 51, 80, 0.45);
    // Pedal HH chick on beats 2 & 4 (bar beat 1 and 3)
    add(bar, 1, 44, 78, 0.25);
    add(bar, 3, 44, 80, 0.25);
  }

  function hhBar(add, bar, openBeat = null, chokeByPedal = false) {
    const beats = [0, 1, 1.5, 2, 3, 3.5];
    for (const b of beats) {
      if (openBeat !== null && Math.abs(b - openBeat) < 0.01) {
        add(bar, b, 46, 92, 0.75);
      } else {
        add(bar, b, 42, b % 1 === 0 ? 84 : 74, 0.28);
      }
    }
    if (chokeByPedal && openBeat !== null) {
      add(bar, Math.min(3.5, Math.floor(openBeat) + 1), 44, 84, 0.22);
    } else if (!chokeByPedal) {
      add(bar, 1, 44, 72, 0.22);
      add(bar, 3, 44, 72, 0.22);
    }
  }

  /* Written bars: "beat code" tokens. Each code is one drum on one limb, so the
   * arms never cross: LH snare s, high tom h, crash c; RH high tom H, floor tom
   * f, ride r, bell b, closed hat x, open hat o; RF kick k; LF hat pedal p.
   * A trailing ! accents, a trailing . ghosts. Bars are separated by |. */
  const CODES = { s: [38, 'LH', 86], h: [48, 'LH', 88], c: [49, 'LH', 104], H: [48, 'RH', 88], f: [41, 'RH', 90], r: [51, 'RH', 82], b: [53, 'RH', 90], x: [42, 'RH', 76], o: [46, 'RH', 90], k: [36, 'RF', 84], p: [44, 'LF', 74] };
  function play(add, bar, text, { gain = 0, only = null } = {}) {
    text.split('|').forEach((line, i) => {
      for (const token of line.trim().split(/\s+/)) {
        const m = /^([\d./]+)([a-zA-Z])([!.]?)$/.exec(token);
        const [num, den] = m[1].split('/').map(Number), beat = den ? num / den : num;
        const [midi, limb, vel] = CODES[m[2]];
        if (only && !only.includes(m[2])) continue;
        add(bar + i, beat, midi, Math.max(30, Math.min(118, vel + gain + (m[3] === '!' ? 14 : m[3] === '.' ? -34 : 0))), midi === 46 ? 0.72 : midi === 49 ? 2 : 0.35, limb);
      }
    });
  }
  // Time under a solo: hat foot on 2 and 4, kick feathered.
  const feet = (add, bar, bars, gain = 0) => { for (let i = 0; i < bars; i++) play(add, bar + i, '0k. 1p 2k. 3p', { gain }); };
  // Ride time with comping chosen from `comps`.
  const timeBars = (add, bar, bars, comps, bell = false, gain = 0) => {
    for (let i = 0; i < bars; i++) { rideBar(add, bar + i, bell); add(bar + i, 0, 36, 70 + gain, 0.35); play(add, bar + i, comps[i % comps.length], { gain }); }
  };
  const hatBars = (add, bar, bars, comps) => {
    for (let i = 0; i < bars; i++) {
      if (i % 4 === 2) hhBar(add, bar + i, 1.5, true); else if (i % 4 === 3) hhBar(add, bar + i, 3.5, false); else hhBar(add, bar + i);
      play(add, bar + i, comps[i % comps.length]);
    }
  };
  const ending = (add, bar) => {
    add(bar, 0, 49, 114, 2.8, 'LH'); add(bar, 0, 53, 108, 2.4, 'RH'); add(bar, 0, 36, 112, 0.5, 'RF'); add(bar, 0, 44, 86, 0.3, 'LF');
  };

  // Piece 1: Midnight Ride (132 BPM, 80 bars). The theme is a two-bar snare
  // call with its answer; it is developed, carried round the toms, traded
  // against time, set against three-beat and half-time pulses, and brought home.
  const midnightRide = buildSong({
    id: 'midnight-ride',
    title: 'Midnight Ride',
    composer: 'Fnesemu Jazz Trio',
    opus: 'Drum solo · theme, toms, trades, climax · 132 BPM',
    bpm: 132,
    swing: 0.62,
    totalBars: 80,
    compose(add) {
      const theme = '0s! .5s. 1.5s! 2.5s 3s. | .5s! 1s. 2s! 3.5s!';
      const answer = '0s! 1/1s. 1.5s. 2s! 3s 3.5s | .5s 1.5s! 2.5s. 3s!';
      // 0-7 the groove is set up on the hats
      play(add, 0, '0c');
      hatBars(add, 0, 8, ['0k 2k 2.5s.', '0k 2k 2.5s', '0k 1.5s. 2k', '0k 2k 3s']);
      // 8-23 theme on the snare, then varied
      for (let i = 0; i < 8; i += 4) { play(add, 8 + i, theme); play(add, 10 + i, i ? answer : theme, { gain: i }); }
      feet(add, 8, 8);
      play(add, 16, '.5s! 1s. 2s! 3s 3.5s. | 1s! 1.5s. 2.5s! 3s.');
      play(add, 18, '0s! .5s. 1s. 1.5s! 2.5s 3.5s! | 0s. .5s! 1.5s. 2s! 3s!');
      play(add, 20, theme, { gain: 8 }); play(add, 22, '0s! 1/3s. 2/3s. 1s! 2s. 7/3s. 8/3s! | 0s! 1s! 2s 2.5s 3s! 3.5s!');
      feet(add, 16, 8, 4);
      for (const bar of [11, 15, 19]) play(add, bar, '1.5k 2.5k');
      // 24-39 the same theme round the kit
      play(add, 24, '0s! .5s. 1.5h! 2.5s 3s. | .5f! 1h. 2s! 3.5f!');
      play(add, 26, '0h! .5h. 1.5f! 2.5h 3s. | .5s! 1h. 2f! 3.5s!');
      play(add, 28, '0s! .5h 1f 1.5s! 2.5h 3f | .5s 1h 1.5f 2s! 3.5f!');
      play(add, 30, '0h 1/1h 1.5s! 2f 3f! | 0s 1/3s 2/3h 1h 4/3h 5/3f 2f! 3s 3.5f!');
      play(add, 32, '0c 0k! .5s. 1.5h! 2.5f 3s. | .5h 1s. 2f! 3.5h!');
      play(add, 34, '0f! .5f. 1.5s! 2.5s 3h. | .5h! 1f. 2h! 3s 3.5f!');
      play(add, 36, '0s! .5s 1h! 1.5h 2f! 2.5f 3s! 3.5h | 0f 1s! 1.5s 2h 2.5h 3f! 3.5f');
      play(add, 38, '0h .5f 1s 1.5h 2f 2.5s 3h 3.5f | 0s! 1/3s 2/3s 1h! 4/3h 5/3h 2f! 7/3f 8/3f 3s! 3.5k!');
      feet(add, 24, 16, 2);
      // 40-55 trading fours with the time
      for (const [bar, solo] of [[40, '0s! .5h 1f 2s! 2.5s 3.5h | 0f! 1h 1.5s 2.5f 3s! | 0h! .5h 1.5f! 2h 3s 3.5s | 0f .5s 1h 1.5f 2s! 3f! 3.5k!'],
        [48, '0f! .75s 1.5h 2.25f 3s! | .25s .75s 1.5h 2h 2.5f 3.5s! | 0s 1/3h 2/3f 1s 4/3h 5/3f 2s 7/3h 8/3f 3s! | 0c 0k! 1.5s 2.5h 3f! 3.5f']]) {
        timeBars(add, bar, 4, ['1s. 2.5s', '1.5s 3s.', '2.5s', '.5s. 3.5s!'], bar > 44);
        play(add, bar + 4, solo); feet(add, bar + 4, 4, 6);
      }
      // 56-63 metric contrast: three-beat groups over four, then half time
      for (let beat = 0, i = 0; beat < 16; beat += 1.5, i++) {
        const figure = [['s!', 's.'], ['h!', 's.'], ['f!', 's.']][i % 3];
        for (const [k, dt] of [[0, 0], [1, 0.5]]) if (beat + dt < 16) play(add, 56 + Math.floor((beat + dt) / 4), `${(beat + dt) % 4}${figure[k]}`, { gain: i });
      }
      feet(add, 56, 4, 8);
      for (let i = 60; i < 64; i++) {
        play(add, i, '0b! 1r 2b! 3r 0k! 2s! 1p 3p');
        play(add, i, i % 2 ? '1.5s. 3s. 3.5k' : '1k. 2.5s. 3.5s.');
      }
      // 64-75 climax on ride and bell
      play(add, 64, '0c'); play(add, 68, '0c');
      timeBars(add, 64, 4, ['1.5s 2.5k', '1s. 2k 3s!', '.5s 2.5s!', '1.5s 3.5s!'], true, 6);
      timeBars(add, 68, 4, ['1.5s 2k 8/3s 3.5k', '.5s. 1s! 2.5s 3.5s!', '1.5s! 2.5k 3s.', '2s! 7/3s 8/3s 3.5s!'], true, 12);
      play(add, 72, '0s! .5s 1h! 1.5h 2f! 2.5f 3h 3.5s | 0s! .5h 1f 1.5s! 2h 2.5f 3s! 3.5h | 0f! .5f 1s! 1.5s 2h! 2.5h 3f! 3.5f | 0s! 1/3s 2/3s 1h 4/3h 5/3h 2f 7/3f 8/3f 3s! 3.5s!', { gain: 12 });
      feet(add, 72, 4, 14);
      // 76-79 the theme once more, and the button
      play(add, 76, theme, { gain: 10 }); feet(add, 76, 2, 6);
      play(add, 78, '0s! .5h 1f! 2s 2.5k! | 0s! .5s 1h 1.5f 2k!', { gain: 12 });
      ending(add, 79.75);
    },
  });

  // Piece 2: Four-Way Conversation (164 BPM, 96 bars): four limbs as four
  // voices. The snare states a question, kick and hats answer it, the toms
  // join, then fours, cross-rhythm, half time and a shout to finish.
  const fourWay = buildSong({
    id: 'four-way-conversation',
    title: 'Four-Way Conversation',
    composer: 'Fnesemu Jazz Trio',
    opus: 'Drum solo · independence, toms, trades, climax · 164 BPM',
    bpm: 164,
    swing: 0.62,
    totalBars: 96,
    compose(add) {
      const ask = '0s! 1s 1.5s! 3s. | .5s 2s! 2.5s.';
      // 0-15 time, with the left hand and right foot talking
      play(add, 0, '0c'); timeBars(add, 0, 8, ['0k 1.5s 3k', '.5s 2k 2.5s', '1.5s 2.5k', '.5s. 1s 3k 3.5s']);
      hatBars(add, 8, 8, ['0k 1.5s 2.5k 3s', '0k 1s. 2.5s', '0k 1.5s 3.5k', '0k 2s 2.5k']);
      // 16-31 the question on the snare, answered by kick and hats
      for (let i = 0; i < 16; i += 4) {
        play(add, 16 + i, ask, { gain: i / 2 }); feet(add, 16 + i, 2);
        play(add, 18 + i, i % 8 ? '0k! .5k 1.5x! 2p 3k 3.5x | 0x .5k 1.5k 2o! 3p' : '0k! 1.5k 2.5x! 3k | .5x 1k 2o! 3p');
      }
      // 32-47 the toms join the conversation
      play(add, 32, '0c 0k! 1s! 1.5h! 3f. | .5f 2h! 2.5s.');
      play(add, 34, '0h! 1h 1.5f! 3s. | .5s 2f! 2.5h.');
      play(add, 36, '0s! .5h 1f 2s! 2.5h 3f | 0h! 1s 1.5f 2.5h 3.5s!');
      play(add, 38, '0f! 1f 1.5h! 2.5s 3h | 0s .5s 1h 1.5h 2f 2.5f 3s! 3.5h');
      play(add, 40, '0h! 1.5s 2h 3f! | .5s 1h 2.5f 3.5s!');
      play(add, 42, '0s! 1/3h 2/3f 2s! 7/3h 8/3f | 0f 1/3h 2/3s 1f! 2s! 3h! 3.5f!');
      play(add, 44, '0f! .5s 1h 1.5f 2s! 2.5h 3f 3.5s | 0h .5f 1s 1.5h 2f 2.5s 3h 3.5f');
      play(add, 46, '0s! .5s 1h! 1.5h 2f! 2.5f 3s! 3.5s | 0h 1f 2s! 2.5k! 3s! 3.5k!');
      feet(add, 32, 16, 4);
      // 48-63 fours: time, then the drums alone, twice
      for (const [bar, solo] of [[48, '0b! .5h 1f 1.5s 2b 2.5h 3f | 0h! .75s 1.5f 2.25h 3s! | 0s .5s 1h 2f! 2.5s 3.5h | 0f! 1h! 2s! 2.5s 3f! 3.5k!'],
        [56, '0s! 1/3s 2/3s 1h 4/3h 5/3h 2f! 3s! | 0h .75h 1.5f 2.25f 3s 3.5s | 0f! .5s 1.5h! 2f 3h 3.5s | 0c 0k! 1.5s 2h 2.5f 3s! 3.5h']]) {
        timeBars(add, bar, 4, ['1s. 2.5s', '1.5s 3s', '.5s 2.5k', '3.5s!'], bar > 52);
        play(add, bar + 4, solo); feet(add, bar + 4, 4, 8);
      }
      // 64-71 three against four
      for (let beat = 0, i = 0; beat < 32; beat += 1.5, i++) {
        const figure = [['s!', 's.'], ['f!', 's.'], ['h!', 's.']][Math.floor(i / 2) % 3];
        for (const [k, dt] of [[0, 0], [1, 0.5]]) if (beat + dt < 32) play(add, 64 + Math.floor((beat + dt) / 4), `${(beat + dt) % 4}${figure[k]}`, { gain: Math.round(i / 2) });
      }
      feet(add, 64, 8, 6);
      // 72-79 half time on the bell, a breath before the climb
      for (let i = 72; i < 80; i++) play(add, i, i % 2 ? '0b! 1r 2b! 3r 0k 2s! 1.5s. 3.5k 1p 3p' : '0b! 1r 2b! 3r 0k! 2s! 3s. 1p 3p', { gain: (i - 72) });
      // 80-91 climax
      play(add, 80, '0c'); play(add, 84, '0c');
      timeBars(add, 80, 8, ['1s 2k 2.5s', '.5s 1.5k 3s!', '1.5s 2k 3.5s', '1s! 2.5s! 3k'], true, 12);
      play(add, 88, '0s! .5h 1f 1.5s! 2h 2.5f 3s! 3.5h | 0h! .5h 1s 1.5s 2f! 2.5f 3h! 3.5h | 0s! 1h! 2f! 2.5s 3h 3.5f | 0s! 1/3s 2/3s 1h 4/3h 5/3h 2f 7/3f 8/3f 3s! 3.5s!', { gain: 12 });
      feet(add, 88, 4, 14);
      // 92-95 the question once more, and the answer together
      play(add, 92, ask, { gain: 12 }); feet(add, 92, 2, 8);
      play(add, 94, '0h! 1f! 2s! 2.5k! | 0s! .5s 1f! 2k!', { gain: 14 });
      ending(add, 95.75);
    },
  });

  // Piece 3: Low Tide (12/8, dotted quarter = 56, 36 bars). Each beat is three
  // pulses, written as thirds. Soft and sparse: cymbal swells, toms answering
  // one another, a slow build in the middle and a long fade.
  const lowTide = buildSong({
    id: 'low-tide',
    title: 'Low Tide',
    composer: 'Fnesemu Jazz Trio',
    opus: 'Slow drum piece in 12/8 · soft cymbals and toms · ♩. = 56',
    bpm: 56,
    swing: 2 / 3,
    totalBars: 36,
    compose(add) {
      const soft = (bar, text, gain = -28) => play(add, bar, text, { gain });
      const hat = (bar, bars, gain = -30) => { for (let i = 0; i < bars; i++) soft(bar + i, '1p 3p', gain); };
      // 0-3 cymbals alone
      soft(0, '0c 2b', -46); soft(1, '1r 8/3r 3r', -34); soft(2, '0b 2r 11/3r', -34); soft(3, '1r 2b 10/3f 11/3f', -32);
      // 4-11 the floor tom speaks, the high tom answers
      const call = '0f 0k 2/3f. 2r | 1h 5/3h. 2b 3s.';
      const reply = '0r 1f 5/3f. 2f | 0b 2/3h. 1h 3r 11/3s.';
      soft(4, call); soft(6, reply); soft(8, call, -24); soft(10, '0r 2/3s. 1h 2f 8/3h. | 0f 1r 2h 7/3h. 8/3f 3f!');
      hat(4, 8);
      // 12-19 a slow pulse on the ride, toms moving under it
      const under = ['0k 1s. 8/3h. 3s.', '2/3h. 1s. 2k 3h', '0k 1s. 5/3h 2h 3s.', '1s. 7/3h. 8/3h 3s. 11/3s.'];
      for (let i = 12; i < 20; i++) { soft(i, '0r 2/3r. 1r 2b 8/3r. 3r', -30 + (i - 12)); soft(i, under[i % 4], -28 + (i - 12) * 2); soft(i, '1p 3p', -28); }
      // 20-27 the swell: rolling triplets across the drums
      soft(20, '0c 0k 1/3s. 2/3h. 1f 2b 7/3h 8/3f', -18);
      soft(21, '0f 1/3f. 2/3h 1s 2b 3h 10/3h 11/3f', -16);
      soft(22, '0h 1/3h. 2/3s 1h 4/3h 5/3f 2b 3k', -14);
      soft(23, '0s 1/3h 2/3f 1s. 4/3h 5/3f 2r 3s 10/3h 11/3f', -12);
      soft(24, '0c 0k 2/3s. 1h 2b 8/3h. 3f', -6);
      soft(25, '0f 1r 4/3h 5/3h 2f 2k 3s 10/3h 11/3f', -8);
      soft(26, '0b 2/3h 1f 2s 7/3h 8/3f 3k', -12);
      soft(27, '0r 1f 2h 3f', -20);
      hat(20, 8, -24);
      // 28-35 the call again, thinner each time, out on the cymbal
      soft(28, call, -30); soft(30, reply, -34); hat(28, 6, -36);
      soft(32, '0b 2f 8/3h.', -34); soft(33, '1r 3f.', -36); soft(34, '0h 2f 2k', -38);
      add(34, 3, 46, 40, 1, 'RH'); add(35, 0, 44, 44, 0.3, 'LF');
      add(35, 1, 49, 50, 3, 'LH'); add(35, 1, 36, 46, 0.5, 'RF'); add(35, 1, 42, 30, 0.3, 'RH');
    },
  });

  return { GM_MAP, formatNote, songs: [midnightRide, fourWay, lowTide] };
})();
