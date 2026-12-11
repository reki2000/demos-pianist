'use strict';
/* Heckel-system bassoon fingering chart (concert pitch = written pitch, Bb1..C5)
 * and public-domain concerto repertoire for window.BassoonEngine.
 *
 * Fingering record, all ten digits:
 *   lh[0..2]  left index/middle/ring on the wing-joint tone holes (1 = closed)
 *   lp        left little-finger key (null, 'G#', 'C#', 'Eb')
 *   rh[0..2]  right index/middle/ring on the boot-joint tone holes
 *   rp        right little-finger key (null, 'C#', 'Eb', 'E', 'F#')
 *   lt        left thumb key: whisper 'w', flick keys 'a' / 'c' / 'd', low keys 'D' / 'C' / 'B' / 'Bb'
 *   rt        right thumb "pancake" key: 'e', 'f#', 'ab', 'bb'
 * The chart is a simplified teaching chart: it covers every semitone with the
 * correct family of thumb keys, not every alternate fingering.
 *
 * Source editions of the repertoire (Note format: [timeSec, durSec, midiPitch, velocity]):
 *  - W. A. Mozart, Bassoon Concerto in B-flat major K. 191 (186e), I. Allegro:
 *    Breitkopf & Haertel, Wolfgang Amadeus Mozart's Werke, Serie 12 (Leipzig 1881), public domain.
 *    The solo line is a condensed reduction of the exposition and development themes.
 *  - A. Vivaldi, Bassoon Concerto in E minor RV 484, I. Allegro poco:
 *    Ricordi Malipiero edition (Vivaldi, Opera strumentale, public-domain source), solo line reduced.
 */
window.BASSOON_DATA = (() => {
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const LOW = 34, HIGH = 72;
  const midi = name => {
    const m = /^([A-G])([#b]?)(\d)$/.exec(name);
    return (Number(m[3]) + 1) * 12 + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  };
  const noteName = m => NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);

  // ---- Fingering chart ----
  // [LH holes, RH holes, left pinky, right pinky, left thumb] for the low and middle chart (MIDI 34..52).
  const LOW_CHART = {
    34: ['111', '111', null, null, 'Bb'], 35: ['111', '111', null, null, 'B'], 36: ['111', '111', null, null, 'C'],
    37: ['111', '111', null, 'C#', null], 38: ['111', '111', null, null, 'D'], 39: ['111', '111', null, 'Eb', null],
    40: ['111', '111', null, 'E', null], 41: ['111', '111', null, null, null], 42: ['111', '110', null, 'F#', null],
    43: ['111', '110', null, null, null], 44: ['111', '100', 'G#', null, null], 45: ['111', '100', null, null, null],
    46: ['111', '010', null, null, null], 47: ['111', '000', null, null, null], 48: ['110', '000', null, null, null],
    49: ['110', '000', 'C#', null, null], 50: ['100', '000', null, null, null], 51: ['100', '000', 'Eb', null, null],
    52: ['000', '000', null, null, null],
  };
  const bits = s => [...s].map(c => (c === '1' ? 1 : 0));
  const rightThumb = m => {
    if (m < 42 || m > 72) return null;
    const pc = m % 12;
    return pc === 4 ? 'e' : pc === 6 ? 'f#' : pc === 8 ? 'ab' : pc === 10 ? 'bb' : null;
  };
  const leftThumb = m => {
    if (m <= 52) return LOW_CHART[m][4];
    if (m >= 55 && m <= 63) return 'w';
    if (m >= 64 && m <= 67) return 'a';
    if (m >= 68 && m <= 70) return 'c';
    if (m >= 71) return 'd';
    return null;
  };
  // Fork-and-register rule: above E3 the hole pattern repeats the pattern an octave lower,
  // and the thumbs select the register with the whisper / flick keys.
  const base = m => (m <= 52 ? LOW_CHART[m] : base(m - 12));
  const clampPitch = m => Math.max(LOW, Math.min(HIGH, Math.round(m)));

  function fingering(concertMidi) {
    const m = clampPitch(concertMidi), b = base(m);
    const lh = bits(b[0]), rh = bits(b[1]), lp = b[2], rp = b[3];
    const lt = leftThumb(m), rt = m <= 41 ? null : rightThumb(m);
    return {
      pitch: m, lh, rh, lp, rp, lt, rt,
      l1: lh[0], l2: lh[1], l3: lh[2], l4: lp ? 1 : 0,
      r1: rh[0], r2: rh[1], r3: rh[2], r4: rp ? 1 : 0,
    };
  }

  function label(concertMidi) {
    const f = fingering(concertMidi), hole = a => a.map(v => (v ? '●' : '○')).join('');
    const parts = [noteName(f.pitch), 'LH ' + hole(f.lh) + (f.lp ? '+' + f.lp : ''), 'RH ' + hole(f.rh) + (f.rp ? '+' + f.rp : '')];
    if (f.lt) parts.push('LT ' + f.lt);
    if (f.rt) parts.push('RT ' + f.rt);
    return parts.join(' · ');
  }

  // ---- Repertoire helpers ----
  function seq(bpm, items, gate = 0.94) {
    const spb = 60 / bpm, notes = [];
    let beat = 0;
    for (const it of items) {
      const [n, dur, vel = 86] = it;
      if (n !== 'R') notes.push([+(beat * spb).toFixed(4), +(dur * spb * gate).toFixed(4), typeof n === 'number' ? n : midi(n), vel]);
      beat += dur;
    }
    return { notes, duration: +(beat * spb + 0.8).toFixed(3), beats: beat };
  }
  // Diatonic scale degrees as MIDI: degree 0 is the tonic given as `tonic`, offsets repeat per octave.
  const scale = (tonic, offs) => i => tonic + 12 * Math.floor(i / 7) + offs[((i % 7) + 7) % 7];
  const bb = scale(58, [0, 2, 4, 5, 7, 9, 11]);       // B-flat major, 0 = Bb3
  const em = scale(52, [0, 2, 3, 5, 7, 8, 10]);       // E natural minor, 0 = E3
  // Items given as [degree, beats, vel]; `deg` maps the degree to MIDI.
  const line = (deg, items) => items.map(([d, b, v]) => (d === 'R' ? ['R', b] : [typeof d === 'string' ? d : deg(d), b, v]));
  // A one-bar figure repeated on successive degrees: pattern items are [degreeOffset, beats].
  const sequence = (deg, pattern, starts, vel = 84) => starts.flatMap((s, k) => pattern.map(([o, b], j) => [deg(s + o), b, vel + (j === 0 ? 6 : 0) + (k % 2 ? 2 : 0)]));
  // Even running notes over a degree path.
  const run = (deg, from, to, each, vel = 84) => {
    const out = [], step = to >= from ? 1 : -1;
    for (let d = from, k = 0; step > 0 ? d <= to : d >= to; d += step, k++) out.push([deg(d), each, vel + (k % 4 === 0 ? 6 : 0)]);
    return out;
  };
  const arp = (deg, roots, each, vel = 84) => roots.flatMap((r, k) => [0, 2, 4, 2].map((o, j) => [deg(r + o), each, vel + (j === 0 ? 6 : 0) + (k % 2 ? 2 : 0)]));

  // ---- 1. Mozart, Bassoon Concerto K. 191, I. Allegro (B-flat major, 4/4) ----
  const mozartTheme = line(bb, [
    [0, 1, 92], [2, 0.5, 86], [4, 0.5, 88], [7, 1, 96], [6, 0.5, 86], [5, 0.5, 84],         // bar 1
    [4, 1, 90], [3, 0.5, 84], [2, 0.5, 84], [1, 2, 88],                                       // bar 2
    [0, 1, 92], [2, 0.5, 86], [4, 0.5, 88], [7, 1, 96], [8, 1, 98],                           // bar 3
    [7, 1.5, 94], [6, 0.5, 86], [7, 2, 92],                                                   // bar 4
    [5, 1, 90], [7, 1, 94], [3, 1, 84], [5, 1, 88],                                           // bar 5
    [4, 1, 88], [6, 1, 92], [2, 1, 82], [4, 1, 86],                                           // bar 6
    [3, 0.5, 84], [4, 0.5, 86], [5, 0.5, 88], [6, 0.5, 90], [7, 0.5, 92], [8, 0.5, 96], [7, 0.5, 90], [6, 0.5, 86],   // bar 7
    [7, 3, 96], ['R', 1],                                                                     // bar 8
  ]);
  const mozartAnswer = line(bb, [
    [7, 1, 90], [5, 0.5, 84], [4, 0.5, 84], [5, 1, 88], [3, 0.5, 82], [2, 0.5, 82],
    [4, 1, 86], [2, 0.5, 82], [1, 0.5, 80], [2, 2, 86],
    [7, 1, 92], [5, 0.5, 84], [4, 0.5, 84], [5, 1, 88], [7, 1, 92],
    [8, 1.5, 98], [7, 0.5, 90], [6, 2, 90],
    [5, 1, 88], [4, 1, 86], [3, 1, 84], [2, 1, 84],
    [1, 1, 82], [2, 1, 84], [3, 1, 86], [4, 1, 88],
    [5, 0.5, 88], [4, 0.5, 84], [5, 0.5, 88], [6, 0.5, 90], [7, 1, 94], [0, 1, 86],
    [0, 3, 90], ['R', 1],
  ]);
  const mozart = seq(126, [
    ...mozartTheme,                                                           // 8 bars
    ...mozartAnswer,                                                          // 8 bars
    // Episode: running sixteenths that climb and fall through the register (8 bars)
    ...run(bb, 0, 7, 0.25, 82), ...run(bb, 7, 0, 0.25, 82),                   // bar 17
    ...run(bb, 1, 8, 0.25, 84), ...run(bb, 8, 1, 0.25, 84),                   // bar 18
    ...run(bb, 2, 8, 0.5, 86), ...run(bb, 8, 1, 0.5, 86),                 // bar 19, bar 20 (halved)
    ...run(bb, 0, 7, 0.25, 82), ...run(bb, 7, 0, 0.25, 82),                   // bar 21
    ...run(bb, 3, 8, 0.5, 88), ...[[bb(8), 1, 94]],                           // bar 22 (3+1)
    ['R', 1],
    // Low-register arpeggios (6 bars): shows the thumb keys of the lowest octave
    ...arp(bb, [-14, -12, -10, -8], 0.25, 84),                                // 16 sixteenths = 4 beats
    ...arp(bb, [-9, -7, -5, -3], 0.25, 84),
    ...arp(bb, [-7, -5, -3, -1], 0.25, 86),
    ...arp(bb, [-5, -3, -1, 1], 0.25, 88),
    ['Bb2', 1, 88], ['D3', 1, 86], ['F3', 1, 88], ['Bb3', 1, 94],
    ['F3', 2, 84], ['Bb2', 2, 90],
    // Lyrical second theme in the tenor register (8 bars)
    ...line(bb, [
      [4, 2, 82], [5, 1, 80], [6, 1, 80], [7, 3, 88], [6, 1, 80],
      [5, 1.5, 84], [4, 0.5, 78], [3, 1, 80], [2, 1, 78], [4, 2, 84], [2, 2, 80],
      [4, 2, 82], [5, 1, 80], [6, 1, 80], [8, 3, 94], [7, 1, 84],
      [6, 1.5, 88], [5, 0.5, 80], [4, 1, 82], [3, 1, 80], [2, 4, 86],
      [3, 1, 80], [4, 1, 82], [5, 1, 84], [6, 1, 88], [7, 2, 90], [6, 1, 84], [5, 1, 80],
      [4, 1, 82], [2, 1, 78], [3, 1, 80], [1, 1, 76], [2, 2, 82], [0, 2, 78],
      [-2, 1, 80], [0, 1, 84], [2, 1, 86], [4, 1, 88], [5, 1, 90], [4, 1, 84], [3, 1, 80], [2, 1, 78],
      [0, 4, 88],
    ]),
    // Recapitulation: the first four bars of the opening theme, then the cadence
    ...mozartTheme.slice(0, 18),
    ...sequence(bb, [[0, 0.5], [2, 0.5], [4, 0.5], [2, 0.5]], [0, 1, 2, 3], 86),   // bar of cadential arpeggios
    ['Bb3', 1, 94], ['F3', 1, 86], ['Bb2', 2, 96],
  ]);

  // ---- 2. Vivaldi, Bassoon Concerto RV 484, I. Allegro poco (E minor, 4/4) ----
  const vivaldiTheme = line(em, [
    [0, 1, 90], [2, 0.5, 84], [4, 0.5, 86], [7, 1.5, 94], [6, 0.5, 84], [5, 1, 86], [4, 1, 84],  // 2 bars (opening arpeggio)
    [3, 1, 84], [4, 0.5, 86], [5, 0.5, 88], [6, 2, 90], [4, 2, 86],
    [2, 1, 82], [3, 0.5, 84], [4, 0.5, 86], [5, 1, 88], [3, 1, 84], [1, 1, 80], [0, 1, 80],
    [1, 1, 82], [2, 1, 84], [3, 1, 86], [4, 1, 88], [0, 4, 92],
  ]);
  const vivaldi = seq(112, [
    ...vivaldiTheme,                                                                  // 8 bars
    // Descending sequence of the head motive (8 bars)
    ...sequence(em, [[7, 1], [6, 0.5], [5, 0.5], [4, 1], [3, 1]], [0, -1, -2, -3], 88),
    ...sequence(em, [[7, 0.5], [5, 0.5], [6, 0.5], [4, 0.5], [5, 0.5], [3, 0.5], [4, 0.5], [2, 0.5]], [0, -1, -2, -3], 84),
    // Passage work: sixteenth runs and arpeggios (8 bars)
    ...run(em, -7, 0, 0.25, 80), ...run(em, 0, 7, 0.25, 82),
    ...run(em, 1, 8, 0.25, 82), ...run(em, 8, 1, 0.25, 84),
    ...arp(em, [0, 1, 2, 3], 0.25, 84), ...arp(em, [4, 3, 2, 1], 0.25, 86),
    ...arp(em, [-7, -6, -5, -4], 0.25, 84), ...arp(em, [-3, -2, -1, 0], 0.25, 88),
    // Cantabile middle section in the tenor register (8 bars)
    ...line(em, [
      [4, 2, 80], [5, 1, 78], [6, 1, 78], [7, 3, 86], [6, 1, 78],
      [5, 1.5, 82], [4, 0.5, 76], [3, 1, 78], [2, 1, 76], [4, 4, 84],
      [2, 2, 78], [3, 1, 76], [4, 1, 78], [5, 3, 86], [4, 1, 78],
      [3, 1.5, 80], [2, 0.5, 74], [1, 1, 76], [0, 1, 74], [2, 2, 82], [-1, 2, 78],
      [0, 1, 78], [2, 1, 80], [4, 1, 82], [7, 1, 90], [6, 1, 84], [5, 1, 82], [4, 1, 80], [3, 1, 78],
      [2, 1, 78], [3, 1, 80], [4, 2, 84], [-1, 2, 76], [0, 2, 82],
      [-3, 1, 78], [-1, 1, 80], [0, 1, 82], [2, 1, 84], [1, 1, 80], [2, 1, 84], [3, 1, 86], [4, 1, 88],
      [5, 4, 90],
    ]),
    // Final statement of the theme and cadence
    ...vivaldiTheme,
    ['E3', 1, 92], ['B2', 1, 84], ['E2', 2, 96],
  ]);

  function makeSong(id, title, composer, opus, bpm, fifths, num, den, d) {
    return {
      id, title, composer, opus, bpm, duration: d.duration, notes: d.notes,
      signatures: [{ beat: 0, numerator: num, denominator: den }],
      keySignature: { fifths },
    };
  }
  const songs = [
    makeSong('mozart-bassoon', 'Bassoon Concerto in B-flat major — I. Allegro', 'Wolfgang Amadeus Mozart', 'K. 191 — Solo Bassoon', 126, -2, 4, 4, mozart),
    makeSong('vivaldi-bassoon', 'Bassoon Concerto in E minor — I. Allegro poco', 'Antonio Vivaldi', 'RV 484 — Solo Bassoon', 112, 1, 4, 4, vivaldi),
  ];

  return { songs, fingering, label, noteName, LOW, HIGH };
})();
