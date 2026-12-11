'use strict';
/* Concert-pitch BBb four-piston bass tuba, bass clef; no transposition.
 * Public-domain sources: Mussorgsky, Pictures at an Exhibition, Bessel 1886
 * piano edition (ed. Rimsky-Korsakov), IV. Bydlo; Berlioz, Symphonie
 * fantastique Op.14, Brandus 1845 full score, V, Dies irae.
 * These are original abridged solo arrangements: Bydlo is transposed from
 * G-sharp minor to G minor and lowered for bass tuba. The Dies irae cantus
 * is rebared in 4/4, followed by octave and rhythmic diminution variations.
 * Accompaniment, orchestration and editorial additions are not reproduced.
 * Notes: [timeSec, durSec, concertMidi, velocity]. */
window.TUBA_DATA = (() => {
  // Standard non-compensating BBb chart. Valve 4 replaces 13 (five semitones),
  // and 24 replaces 123. Low-register combinations need normal slide/lip tuning.
  const chart = [
    '24','4','23','12','1','2','0','24','4','23','12','1', // E1..Eb2
    '2','0','23','12','1','2','0','12','1','2','0','1', // E2..Eb3
    '2','0','23','12','1','2','0','12','1','2','0','1','2','0', // E3..F4
  ];
  function label(concertMidi) {
    const m = Math.round(concertMidi);
    if (!Number.isFinite(m) || m < 28 || m > 65) throw new RangeError('Tuba range: MIDI 28..65');
    return chart[m - 28];
  }
  function fingering(concertMidi) {
    const s = label(concertMidi);
    return { v1: +s.includes('1'), v2: +s.includes('2'), v3: +s.includes('3'), v4: +s.includes('4') };
  }
  const pitch = s => {
    const m = /^([A-G])([b#]?)([1-4])$/.exec(s);
    return (Number(m[3]) + 1) * 12 + { C:0,D:2,E:4,F:5,G:7,A:9,B:11 }[m[1]] + (m[2] === 'b' ? -1 : m[2] === '#' ? 1 : 0);
  };
  function sequence(bpm, items) {
    let beat = 0;
    const notes = [];
    for (const [p, d, v = 86] of items) {
      if (p !== 'R') notes.push([+(beat * 60 / bpm).toFixed(5), +(d * 60 / bpm * .94).toFixed(5), typeof p === 'number' ? p : pitch(p), v]);
      beat += d;
    }
    return { notes, duration: +(beat * 60 / bpm + .8).toFixed(4) };
  }
  // The heavy opening cantilena, its rising answer and quiet return.
  const bydlo = sequence(48, [
    ['D3',1,82],['G3',1.5,86],['A3',.5,88],['Bb3',1,90],['A3',.5,87],['G3',.5,86],
    ['A3',1,89],['D3',1,84],['G3',1,88],['F3',.5,86],['Eb3',.5,84],['D3',2,82],
    ['D3',1,86],['G3',1.5,91],['A3',.5,93],['Bb3',1,96],['C4',.5,97],['D4',.5,99],
    ['C4',1,96],['Bb3',1,94],['A3',1,92],['G3',.5,90],['F#3',.5,88],['G3',2,92],
    ['R',1],['D3',1,94],['G3',1.5,101],['A3',.5,103],['Bb3',1,106],['A3',.5,102],['G3',.5,100],
    ['A3',1,103],['D3',1,97],['G3',1,101],['F3',.5,97],['Eb3',.5,94],['D3',2,92],
    ['Eb3',1,94],['G3',1,98],['Bb3',1,102],['D4',1,108],['C4',1,104],['Bb3',1,100],
    ['A3',1,96],['G3',.5,93],['F#3',.5,91],['G3',2,95],['R',1],
    ['D2',1,78],['G2',1.5,80],['A2',.5,81],['Bb2',1,82],['A2',.5,79],['G2',.5,77],
    ['A2',1,78],['D2',1,74],['G2',1,76],['F2',.5,73],['Eb2',.5,71],['D2',2,69],
    ['C2',1,68],['D2',1,70],['G2',2,72],['G1',2,62],
  ]);
  // Complete chant phrase in the bass register, then two solo variations.
  const cantus = [
    ['Eb2',2],['D2',2],['Eb2',2],['C2',2],['D2',2],['Bb1',2],['C2',2],['C2',2],
    ['Eb2',2],['Eb2',2],['F2',2],['Eb2',2],['D2',2],['C2',2],['Bb1',2],['D2',2],
    ['Eb2',2],['D2',3],['C2',1],['C2',4],
  ];
  const dies = sequence(72, [
    ...cantus.map(([p,d]) => [p,d,91]), ['R',2],
    ...cantus.map(([p,d],i) => [pitch(p)+12,d/2,96+(i%4)*2]), ['R',2],
    ...cantus.flatMap(([p,d],i) => [[pitch(p),d/4,98],[pitch(p)+12,d/4,103-i%3]]),
    ['G1',1,98],['Ab1',1,99],['A1',1,100],['Bb1',1,102],['B1',1,103],['C2',1,106],
    ['F1',1,100],['E1',1,98],['F1',1,102],['F#1',1,103],['G1',2,106],['C2',4,110],
  ]);
  function song(id,title,composer,opus,bpm,fifths,numerator,data) {
    return { id,title,composer,opus,bpm,...data,clef:'bass',keySignature:{fifths},signatures:[{beat:0,numerator,denominator:4}] };
  }
  const songs = [
    song('mussorgsky-bydlo','Pictures at an Exhibition — Bydło','Modest Mussorgsky','IV — abridged bass tuba solo in G minor',48,-2,2,bydlo),
    song('berlioz-dies-irae','Symphonie Fantastique — Dies Irae','Hector Berlioz','Op. 14, V — cantus and solo variations',72,-3,4,dies),
  ];
  return { songs, fingering, label };
})();
