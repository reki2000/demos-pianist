'use strict';
/* F/Bb Double Horn fingering chart (F side tb=0 for concert F2..C4,
 * Bb thumb trigger tb=1 for concert C#4..F5) and public-domain
 * classical horn repertoire stored at concert pitch with modern F
 * transposition metadata (+7 semitones).
 *
 * Source editions:
 *  - W. A. Mozart, Horn Concerto No. 3 in Eb major, K. 447 (Breitkopf & Härtel)
 *  - W. A. Mozart, Horn Concerto No. 4 in Eb major, K. 495 (Breitkopf & Härtel)
 * Note: Classical Eb horn parts are performed here on a modern F/Bb double horn
 * and displayed in standard modern F horn transposition (P5 above concert pitch). */
window.HORN_DATA = (() => {
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  function midi(name) {
    const m = /^([A-G])([#b]?)(\d)$/.exec(name);
    return (Number(m[3]) + 1) * 12 + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  }
  function seq(bpm, items, gate = 0.93) {
    const spb = 60 / bpm, notes = [];
    let beat = 0;
    for (const it of items) {
      const [n, dur, vel = 84] = it;
      if (n !== 'R') notes.push([+(beat * spb).toFixed(4), +(dur * spb * gate).toFixed(4), typeof n === 'number' ? n : midi(n), vel]);
      beat += dur;
    }
    return { notes, duration: +(beat * spb + 0.8).toFixed(3) };
  }

  // Concert MIDI -> [tb, v1, v2, v3] (F/Bb double horn)
  const FINGERING = {
    35: [0, 1, 1, 1], 36: [0, 1, 0, 1], 37: [0, 0, 1, 1], 38: [0, 1, 1, 0], 39: [0, 1, 0, 0], 40: [0, 0, 1, 0], 41: [0, 0, 0, 0],
    42: [0, 1, 1, 1], 43: [0, 1, 0, 1], 44: [0, 0, 1, 1], 45: [0, 1, 1, 0], 46: [0, 1, 0, 0], 47: [0, 0, 1, 0], 48: [0, 0, 0, 0],
    49: [0, 0, 1, 1], 50: [0, 1, 1, 0], 51: [0, 1, 0, 0], 52: [0, 0, 1, 0], 53: [0, 0, 0, 0],
    54: [0, 1, 1, 0], 55: [0, 1, 0, 0], 56: [0, 0, 1, 0], 57: [0, 0, 0, 0],
    58: [0, 1, 0, 0], 59: [0, 0, 1, 0], 60: [0, 0, 0, 0],
    61: [1, 0, 1, 0], 62: [1, 0, 0, 0],
    63: [1, 1, 0, 0], 64: [1, 0, 1, 0], 65: [1, 0, 0, 0],
    66: [1, 0, 1, 1], 67: [1, 1, 1, 0], 68: [1, 1, 0, 0], 69: [1, 0, 1, 0], 70: [1, 0, 0, 0],
    71: [1, 0, 1, 0], 72: [1, 0, 0, 0],
    73: [1, 0, 1, 0], 74: [1, 0, 0, 0],
    75: [1, 1, 0, 0], 76: [1, 0, 1, 0], 77: [1, 0, 0, 0],
  };

  function hornFingering(concertMidi) {
    let p = Math.round(concertMidi);
    while (p < 41) p += 12;
    while (p > 77) p -= 12;
    const f = FINGERING[p] || [0, 0, 0, 0];
    return { tb: f[0], v1: f[1], v2: f[2], v3: f[3] };
  }

  function hornLabel(concertMidi) {
    const f = hornFingering(concertMidi);
    const vs = (f.v1 ? '1' : '') + (f.v2 ? '2' : '') + (f.v3 ? '3' : '') || '0';
    return (f.tb ? 'T' : '') + vs;
  }

  const concertToWrittenF = concertMidi => Math.round(concertMidi) + 7;

  // 1. W. A. Mozart — Horn Concerto No. 3, K. 447 — II. Romanze (Larghetto, concert Ab major -> Eb in F)
  const romanzeData = seq(62, [
    ['Eb4', 1.0, 80], ['Ab3', 1.5, 78], ['Bb3', 0.5, 76], ['C4', 1.0, 82],
    ['Eb4', 1.5, 86], ['Db4', 0.5, 82], ['C4', 1.0, 80], ['Bb3', 1.0, 76],
    ['C4', 1.0, 82], ['Db4', 0.5, 82], ['Eb4', 0.5, 84], ['F4', 1.0, 88], ['Db4', 1.0, 84],
    ['C4', 1.5, 84], ['Bb3', 0.5, 78], ['Ab3', 1.5, 78], ['R', 0.5],
    // Cantabile continuation & modulation to dominant Eb
    ['Eb4', 1.0, 84], ['G4', 1.5, 90], ['F4', 0.5, 86], ['Eb4', 1.0, 84],
    ['D4', 1.0, 82], ['Eb4', 0.5, 84], ['F4', 0.5, 86], ['G4', 1.5, 92], ['Eb4', 0.5, 84],
    ['C4', 1.0, 82], ['D4', 0.5, 84], ['Eb4', 0.5, 86], ['F4', 1.0, 88], ['D4', 1.0, 82],
    ['Eb4', 2.0, 88], ['Bb3', 1.5, 78], ['R', 0.5],
    // Middle expressive section dipping into F-side warm low-mid register
    ['C4', 1.0, 84], ['Ab3', 1.0, 80], ['F3', 1.5, 78], ['G3', 0.5, 80],
    ['Ab3', 1.0, 82], ['Bb3', 1.0, 84], ['C4', 1.5, 86], ['Bb3', 0.5, 82],
    ['Ab3', 1.0, 80], ['G3', 1.0, 78], ['F3', 1.0, 78], ['Eb3', 1.0, 76],
    ['Bb3', 1.5, 84], ['Eb4', 0.5, 88], ['Db4', 1.0, 84], ['Bb3', 1.0, 80],
    // Recapitulation of Romanze theme & soaring Bb4/Ab4 peak
    ['Eb4', 1.0, 84], ['Ab3', 1.5, 80], ['Bb3', 0.5, 78], ['C4', 1.0, 84],
    ['Eb4', 1.5, 88], ['F4', 0.5, 88], ['G4', 1.0, 92], ['Ab4', 1.0, 96],
    ['Bb4', 1.0, 98], ['Ab4', 0.5, 92], ['G4', 0.5, 90], ['F4', 1.0, 88], ['Eb4', 1.0, 86],
    ['Db4', 0.5, 84], ['C4', 0.5, 82], ['Bb3', 1.0, 80], ['Eb4', 1.0, 84], ['Ab3', 2.5, 86],
  ]);

  // 2. W. A. Mozart — Horn Concerto No. 4, K. 495 — III. Rondo (Allegro vivace, concert Eb major -> Bb in F)
  const rondoData = seq(108, [
    // Classic 6/8 hunting horn refrain
    ['Bb3', 0.5, 86], ['Eb4', 1.0, 92], ['Eb4', 0.5, 86], ['Eb4', 1.0, 90], ['Eb4', 0.5, 86], ['G4', 0.5, 92], ['Eb4', 0.5, 88],
    ['Bb3', 1.5, 86], ['Bb3', 1.0, 84], ['G3', 0.5, 82],
    ['Ab3', 1.0, 84], ['C4', 0.5, 88], ['Bb3', 1.0, 86], ['Ab3', 0.5, 82],
    ['G3', 1.5, 84], ['Eb3', 1.0, 80], ['Bb3', 0.5, 84],
    ['Eb4', 1.0, 92], ['Eb4', 0.5, 88], ['Eb4', 1.0, 90], ['Eb4', 0.5, 86], ['G4', 0.5, 94], ['Eb4', 0.5, 88],
    ['F4', 1.5, 92], ['D4', 1.0, 88], ['Bb3', 0.5, 84],
    ['Eb4', 0.5, 90], ['G4', 0.5, 94], ['Bb4', 0.5, 98], ['Ab4', 0.5, 92], ['G4', 0.5, 90], ['F4', 0.5, 88],
    ['Eb4', 2.0, 92], ['R', 1.0],
    // Secondary Bb-major hunting episode
    ['F4', 1.0, 90], ['D4', 0.5, 86], ['Bb3', 1.0, 84], ['F3', 0.5, 80],
    ['G3', 0.5, 82], ['A3', 0.5, 84], ['Bb3', 0.5, 86], ['C4', 0.5, 88], ['D4', 0.5, 90], ['Eb4', 0.5, 92],
    ['F4', 1.0, 94], ['G4', 0.5, 96], ['F4', 1.0, 92], ['D4', 0.5, 88],
    ['C4', 1.5, 86], ['Bb3', 1.0, 84], ['R', 0.5],
    // Low horn pedal & harmonic arpeggio fanfare
    ['Eb3', 1.0, 84], ['G3', 0.5, 86], ['Bb3', 1.0, 88], ['Eb4', 0.5, 92],
    ['G4', 1.0, 96], ['Eb4', 0.5, 90], ['Bb3', 1.0, 88], ['Bb2', 0.5, 84],
    ['Eb3', 0.5, 84], ['G3', 0.5, 86], ['Bb3', 0.5, 88], ['Eb4', 0.5, 92], ['G4', 0.5, 96], ['Bb4', 0.5, 100],
    ['Ab4', 1.0, 94], ['F4', 0.5, 90], ['D4', 1.0, 88], ['Bb3', 0.5, 84],
    // Final triumphant refrain
    ['Eb4', 1.0, 94], ['Eb4', 0.5, 88], ['Eb4', 1.0, 92], ['Eb4', 0.5, 88], ['G4', 0.5, 96], ['Eb4', 0.5, 90],
    ['Bb3', 1.0, 88], ['Eb4', 0.5, 92], ['G4', 0.5, 96], ['Bb4', 1.0, 100],
    ['Eb4', 2.5, 98],
  ]);

  const makeSong = (id, title, composer, opus, bpm, fifths, writtenFifths, num, den, d) => ({
    id, title, composer, opus, bpm, duration: d.duration, notes: d.notes,
    signatures: [{ beat: 0, numerator: num, denominator: den }],
    keySignature: { fifths },
    writtenTranspose: 7,
    writtenFifths,
  });

  const songs = [
    makeSong('mozart-horn-romanze', 'Horn Concerto No. 3 — Romanze', 'Wolfgang Amadeus Mozart', 'K. 447 — II. Larghetto (F Horn Score)', 62, -4, -3, 4, 4, romanzeData),
    makeSong('mozart-horn-rondo', 'Horn Concerto No. 4 — Rondo', 'Wolfgang Amadeus Mozart', 'K. 495 — III. Allegro vivace (F Horn Score)', 108, -3, -2, 6, 8, rondoData),
  ];

  return { songs, hornFingering, hornLabel, concertToWrittenF };
})();
