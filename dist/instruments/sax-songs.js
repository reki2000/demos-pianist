'use strict';
/* Eb Alto Saxophone fingering chart (written Bb3..F#6 -> concert Db3..A5,
 * MIDI 49..81, writtenTranspose +9) and solo public-domain Scott Joplin
 * arrangements stored at concert pitch. */
window.SAX_DATA = (() => {
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  function midi(name) {
    const m = /^([A-G])([#b]?)(\d)$/.exec(name);
    return (Number(m[3]) + 1) * 12 + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  }
  function noteLabel(m) {
    return NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
  }
  function seq(bpm, items, gate = 0.90) {
    const spb = 60 / bpm, notes = [];
    let beat = 0;
    for (const it of items) {
      const [n, dur, vel = 86] = it;
      if (n !== 'R') {
        const cMidi = typeof n === 'number' ? n : midi(n);
        notes.push([+(beat * spb).toFixed(4), +(dur * spb * gate).toFixed(4), cMidi, vel]);
      }
      beat += dur;
    }
    return { notes, duration: +(beat * spb + 0.8).toFixed(3) };
  }

  // Written MIDI (58..90 = Bb3..F#6) -> key booleans and pinky clusters
  const entry = (oct, l1, l2, l3, l4, r1, r2, r3, r4, palm = 0) => ({ oct, l1, l2, l3, l4, r1, r2, r3, r4, palm });
  const BASE = {
    58: entry(0, 1, 1, 1, 'bb', 1, 1, 1, 'c'),
    59: entry(0, 1, 1, 1, 'b',  1, 1, 1, 'c'),
    60: entry(0, 1, 1, 1, null, 1, 1, 1, 'c'),
    61: entry(0, 1, 1, 1, 'cs', 1, 1, 1, 'c'),
    62: entry(0, 1, 1, 1, null, 1, 1, 1, null),
    63: entry(0, 1, 1, 1, null, 1, 1, 1, 'eb'),
    64: entry(0, 1, 1, 1, null, 1, 1, 0, null),
    65: entry(0, 1, 1, 1, null, 1, 0, 0, null),
    66: entry(0, 1, 1, 1, null, 0, 1, 0, null),
    67: entry(0, 1, 1, 1, null, 0, 0, 0, null),
    68: entry(0, 1, 1, 1, 'gs', 0, 0, 0, null),
    69: entry(0, 1, 1, 0, null, 0, 0, 0, null),
    70: entry(0, 1, 0, 0, null, 1, 0, 0, null),
    71: entry(0, 1, 0, 0, null, 0, 0, 0, null),
    72: entry(0, 0, 1, 0, null, 0, 0, 0, null),
    73: entry(0, 0, 0, 0, null, 0, 0, 0, null),
  };
  const PALM = {
    86: entry(1, 0, 0, 0, null, 0, 0, 0, null, 1),
    87: entry(1, 0, 0, 0, null, 1, 0, 0, null, 1),
    88: entry(1, 1, 0, 0, null, 1, 0, 0, null, 1),
    89: entry(1, 1, 0, 0, null, 0, 0, 0, null, 1),
    90: entry(1, 1, 1, 0, null, 1, 0, 0, null, 1),
  };

  function saxFingering(concertMidi) {
    let c = Math.round(concertMidi);
    while (c < 49) c += 12;
    while (c > 81) c -= 12;
    const written = c + 9;
    let f;
    if (written <= 73) f = { ...BASE[written] };
    else if (written <= 85) f = { ...BASE[written - 12], oct: 1 };
    else f = { ...PALM[written] };
    const extra = f.palm ? '+P' : f.oct ? '+8va' : '';
    const pink = [f.l4 ? f.l4.toUpperCase() : '', f.r4 ? f.r4.toUpperCase() : ''].filter(Boolean).join('/');
    return {
      ...f,
      concert: c,
      written,
      label: noteLabel(written) + extra + (pink ? ` (${pink})` : ''),
    };
  }

  function saxLabel(concertMidi) {
    return saxFingering(concertMidi).label;
  }

  // 1. Scott Joplin — The Entertainer (1902), arranged in Concert Eb (Written C major)
  const entertainerSeq = seq(92, [
    // Intro pickup & figure across upper, middle, and low register in Concert Eb
    ['F5', 0.25, 84], ['G5', 0.25, 86], ['Eb5', 0.25, 86], ['C5', 0.50, 84], ['D5', 0.25, 86], ['Bb4', 0.50, 82],
    ['F4', 0.25, 82], ['G4', 0.25, 84], ['Eb4', 0.25, 84], ['C4', 0.50, 80], ['D4', 0.25, 82], ['Bb3', 0.50, 78],
    ['F3', 0.25, 78], ['G3', 0.25, 80], ['Eb3', 0.25, 80], ['D3', 0.25, 78], ['Db3', 0.25, 76], ['Bb3', 1.00, 82],
    // A strain (concert Eb) - pickup shifted into comfortable sax middle-upper register
    ['D4', 0.25, 80], ['Eb4', 0.25, 82], ['E4', 0.25, 84],
    ['F4', 0.25, 86], ['D5', 0.50, 90], ['E4', 0.25, 84], ['D5', 0.50, 90], ['F4', 0.25, 86], ['Eb5', 1.25, 92],
    ['Eb5', 0.25, 86], ['F5', 0.25, 88], ['F#5', 0.25, 88], ['G5', 0.25, 92], ['Eb5', 0.25, 88], ['F5', 0.25, 90], ['G5', 0.50, 92],
    ['D5', 0.25, 86], ['Eb5', 0.50, 90], ['C5', 0.25, 86], ['D5', 0.50, 88], ['Bb4', 0.75, 84],
    ['R', 0.25], ['D4', 0.25, 80], ['Eb4', 0.25, 82], ['E4', 0.25, 84],
    ['F4', 0.25, 86], ['D5', 0.50, 90], ['E4', 0.25, 84], ['D5', 0.50, 90], ['F4', 0.25, 86], ['Eb5', 1.25, 92],
    ['Bb4', 0.25, 82], ['A4', 0.25, 82], ['Bb4', 0.25, 84], ['C5', 0.25, 86], ['D5', 0.25, 88], ['G5', 0.50, 92],
    ['F5', 0.25, 88], ['Eb5', 0.25, 86], ['C5', 0.25, 84], ['D5', 0.50, 86], ['Bb4', 0.75, 82],
    // A strain repeat variant descending into low reed register
    ['D4', 0.25, 80], ['Eb4', 0.25, 82], ['E4', 0.25, 84],
    ['F4', 0.25, 86], ['D5', 0.50, 90], ['E4', 0.25, 84], ['D5', 0.50, 90], ['F4', 0.25, 86], ['Eb5', 1.25, 92],
    ['G5', 0.25, 92], ['F5', 0.25, 90], ['Eb5', 0.25, 88], ['D5', 0.25, 88], ['Bb4', 0.50, 86], ['G4', 0.50, 84],
    ['Eb4', 0.25, 82], ['F4', 0.25, 84], ['G4', 0.25, 86], ['Bb4', 0.50, 88], ['G4', 0.25, 84], ['F4', 0.50, 82], ['Eb4', 1.00, 86],
    // B strain (reaching high palm notes F5..A5 + low Eb3..Bb3)
    ['Eb4', 0.25, 82], ['G4', 0.25, 84], ['Bb4', 0.25, 86],
    ['Eb5', 0.50, 92], ['D5', 0.25, 90], ['Eb5', 0.25, 92], ['F5', 0.50, 94], ['G5', 0.25, 96], ['Ab5', 0.50, 96], ['A5', 0.50, 98],
    ['G5', 0.25, 92], ['F5', 0.50, 90], ['Eb5', 0.25, 88], ['C5', 0.50, 86], ['Bb4', 0.75, 84],
    ['R', 0.25], ['Bb3', 0.25, 80], ['C4', 0.25, 82], ['D4', 0.25, 84],
    ['Eb4', 0.25, 84], ['F4', 0.25, 86], ['G4', 0.25, 88], ['Bb4', 0.50, 90], ['Eb5', 0.50, 92], ['D5', 0.25, 90], ['C5', 0.50, 88],
    ['Bb4', 0.25, 86], ['G4', 0.25, 84], ['F4', 0.25, 82], ['Eb4', 0.25, 82], ['Db4', 0.25, 80], ['C4', 0.25, 80], ['Bb3', 0.75, 82],
    // Final return & flourish
    ['R', 0.25], ['D4', 0.25, 80], ['Eb4', 0.25, 82], ['E4', 0.25, 84],
    ['F4', 0.25, 86], ['D5', 0.50, 90], ['E4', 0.25, 84], ['D5', 0.50, 90], ['F4', 0.25, 86], ['Eb5', 1.00, 92],
    ['C5', 0.25, 88], ['Eb5', 0.25, 90], ['G5', 0.50, 94], ['F5', 0.25, 92], ['D5', 0.25, 88], ['Bb4', 0.25, 86],
    ['G4', 0.25, 84], ['F4', 0.25, 82], ['G4', 0.25, 84], ['Eb4', 0.50, 88], ['Eb5', 1.50, 96],
  ]);

  // 2. Scott Joplin — Maple Leaf Rag (1899), solo sax excerpt in Concert Ab (Written F major)
  const mapleLeafSeq = seq(108, [
    ['Ab4', 0.25, 86], ['C5', 0.25, 88], ['Eb5', 0.25, 90], ['Ab5', 0.50, 94],
    ['G5', 0.25, 90], ['Eb5', 0.25, 88], ['C5', 0.25, 86], ['Bb4', 0.50, 86],
    ['Ab4', 0.25, 84], ['G4', 0.25, 82], ['F4', 0.25, 82], ['Eb4', 0.50, 84],
    ['C4', 0.25, 80], ['Eb4', 0.25, 82], ['Ab4', 0.50, 86], ['F4', 0.50, 84],
    ['R', 0.25], ['Db4', 0.25, 80], ['F4', 0.25, 82], ['Ab4', 0.25, 84], ['Db5', 0.50, 88],
    ['C5', 0.25, 86], ['Ab4', 0.25, 84], ['F4', 0.25, 82], ['Eb4', 0.50, 84],
    ['G4', 0.25, 84], ['Bb4', 0.25, 86], ['Db5', 0.25, 88], ['G5', 0.50, 92],
    ['F5', 0.25, 88], ['Eb5', 0.25, 86], ['Db5', 0.25, 84], ['C5', 0.75, 86],
    // Low register stride figure (exercising Bb3/B3/C#4 written = Db3/D3/E3 concert)
    ['Ab3', 0.25, 82], ['Eb4', 0.25, 84], ['Ab4', 0.25, 86], ['C5', 0.50, 90],
    ['Ab4', 0.25, 86], ['Eb4', 0.25, 84], ['C4', 0.50, 82],
    ['Db3', 0.25, 80], ['D3', 0.25, 80], ['Eb3', 0.25, 82], ['E3', 0.25, 82], ['F3', 0.50, 84],
    ['Ab3', 0.25, 84], ['C4', 0.25, 86], ['Eb4', 0.50, 88], ['Ab4', 0.75, 90],
    // Trio fanfare ascending cleanly
    ['R', 0.25], ['F4', 0.25, 84], ['Ab4', 0.25, 86], ['Db5', 0.50, 90],
    ['Bb4', 0.25, 86], ['Db5', 0.25, 88], ['F5', 0.50, 92], ['Eb5', 0.25, 90], ['Db5', 0.50, 88],
    ['C5', 0.25, 86], ['Ab4', 0.25, 84], ['F4', 0.25, 82], ['Eb4', 0.50, 82],
    ['Db4', 0.25, 80], ['F4', 0.25, 82], ['Ab4', 0.25, 84], ['Db5', 0.50, 88],
    // Syncopated coda & arpeggio up to A5 (F#6 written palm)
    ['C5', 0.25, 88], ['Eb5', 0.25, 90], ['Ab5', 0.50, 94], ['G5', 0.25, 92], ['F5', 0.25, 90],
    ['Eb5', 0.25, 88], ['C5', 0.25, 86], ['Bb4', 0.25, 84], ['Ab4', 0.25, 84],
    ['G4', 0.25, 82], ['F4', 0.25, 82], ['Eb4', 0.25, 84], ['C4', 0.50, 86],
    ['Eb4', 0.25, 86], ['Ab4', 0.25, 88], ['C5', 0.25, 90], ['Eb5', 0.25, 92], ['Ab5', 1.50, 98],
  ]);

  const songs = [
    {
      id: 'joplin-entertainer-sax',
      title: 'The Entertainer — Alto Sax',
      composer: 'Scott Joplin',
      opus: 'Ragtime Two-Step (1902, Eb Alto Sax)',
      bpm: 92,
      duration: entertainerSeq.duration,
      notes: entertainerSeq.notes,
      signatures: [{ beat: 0, numerator: 4, denominator: 4 }],
      keySignature: { fifths: -3 },
      writtenTranspose: 9,
      writtenFifths: 0,
    },
    {
      id: 'joplin-maple-leaf-sax',
      title: 'Maple Leaf Rag — Alto Sax',
      composer: 'Scott Joplin',
      opus: 'Classic Ragtime (1899, Eb Alto Sax)',
      bpm: 108,
      duration: mapleLeafSeq.duration,
      notes: mapleLeafSeq.notes,
      signatures: [{ beat: 0, numerator: 4, denominator: 4 }],
      keySignature: { fifths: -4 },
      writtenTranspose: 9,
      writtenFifths: -1,
    },
  ];

  return { songs, saxFingering, saxLabel, midi };
})();
