'use strict';
/* Public-domain arrangements for Wind Quintet (Flute, Oboe, Bb Clarinet,
 * F Horn, Bassoon) and Brass Quintet (Trumpet I, Trumpet II, F Horn,
 * Tenor Trombone, BBb Tuba), appended to window.ENSEMBLE_SONGS.
 *
 * All pitches are stored at concert MIDI pitch so the WebAudio synth and visual
 * fingerings/slides agree directly.
 *
 * Source works (original abridged chamber arrangements from public-domain scores):
 *  - Franz Danzi, Wind Quintet in B-flat major, Op. 56 No. 1 (Offenbach: Andre, 1821)
 *  - Anton Reicha, Wind Quintet in E-flat major, Op. 88 No. 2 (Paris: Zetter, 1818)
 *  - Victor Ewald, Brass Quintet No. 1 in B-flat minor, Op. 5 (Moscow: Jurgenson, 1912)
 *  - Jean-Joseph Mouret, Premiere Suite de Symphonies, Rondeau (Paris, 1729)
 */
(() => {
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const midi = s => {
    const m = /^([A-G])([#b]?)(\d)$/.exec(s);
    return (Number(m[3]) + 1) * 12 + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  };
  const seq = (bpm, items, gate = 0.93) => {
    const spb = 60 / bpm, notes = [];
    let beat = 0;
    for (const [p, dur, vel = 84] of items) {
      if (p !== 'R') notes.push([+(beat * spb).toFixed(4), +(dur * spb * gate).toFixed(4), typeof p === 'number' ? p : midi(p), vel]);
      beat += dur;
    }
    return { notes, duration: +(beat * spb + 0.8).toFixed(3) };
  };

  function buildEnsemble(meta, partDefs) {
    const duration = Math.max(...partDefs.map(p => p.data.duration));
    const parts = partDefs.map(pd => ({
      id: pd.id, role: pd.role, kind: pd.kind, seat: pd.seat, pan: pd.pan,
      song: {
        id: `${meta.id}-${pd.id}`, title: `${meta.id}-${pd.id}`, bpm: meta.bpm, duration,
        notes: pd.data.notes, timeSignature: [meta.num, meta.den],
        keySignature: { fifths: meta.fifths },
        signatures: [{ beat: 0, numerator: meta.num, denominator: meta.den }],
        tempos: [{ time: 0, beat: 0, bpm: meta.bpm }],
      },
      audioNotes: pd.data.notes,
    }));
    const merged = [];
    parts.forEach((pt, idx) => { for (const n of pt.audioNotes) merged.push([n[0], n[1], n[2], n[3], idx]); });
    merged.sort((a, b) => a[0] - b[0] || a[4] - b[4]);
    return {
      id: meta.id, title: meta.title, composer: meta.composer, opus: meta.opus,
      bpm: meta.bpm, duration,
      signatures: [{ beat: 0, numerator: meta.num, denominator: meta.den }],
      keySignature: { fifths: meta.fifths },
      parts, notes: merged, scoreNotes: parts[0].audioNotes,
    };
  }

  const WIND_SEATS = {
    flute:    { x:  1.65, z: -0.30, yaw:  0.24, scale: 0.95, female: true,  gown: [.052, .062, .108] },
    oboe:     { x:  0.82, z:  0.35, yaw:  0.12, scale: 1.00, female: false },
    clarinet: { x:  0.00, z:  0.98, yaw:  0.00, scale: 0.96, female: true,  gown: [.048, .076, .086] },
    horn:     { x: -0.82, z:  0.35, yaw: -0.12, scale: 0.96, female: true,  gown: [.095, .045, .068] },
    bassoon:  { x: -1.65, z: -0.30, yaw: -0.24, scale: 0.96, female: true,  gown: [.075, .030, .082] },
  };
  const BRASS_SEATS = {
    tp1:      { x:  1.72, z: -0.32, yaw:  0.22, scale: 1.00, female: false },
    tp2:      { x:  0.86, z:  0.38, yaw:  0.10, scale: 0.96, female: true,  gown: [.058, .052, .102] },
    tuba:     { x:  0.00, z:  1.05, yaw:  0.00, scale: 1.00, female: false },
    horn:     { x: -0.86, z:  0.38, yaw: -0.10, scale: 0.96, female: true,  gown: [.095, .045, .068] },
    trombone: { x: -1.72, z: -0.32, yaw: -0.22, scale: 1.00, female: false },
  };

  // ---- 1. Franz Danzi — Wind Quintet Op. 56 No. 1 (Bb major, 4/4, bpm 112) ----
  const danziFl = seq(112, [
    ['Bb5',1,88],['D6',.5,84],['C6',.5,82],['Bb5',1,86],['F5',1,80],
    ['G5',.5,84],['A5',.5,86],['Bb5',.5,88],['G5',.5,84],['F5',2,82],
    ['Eb5',1,84],['G5',.5,86],['F5',.5,84],['Eb5',1,82],['D5',1,80],
    ['C5',1,78],['D5',.5,80],['Eb5',.5,82],['F5',1.5,86],['R',.5],
    ['R',2],['D6',.5,88],['C6',.5,84],['Bb5',.5,82],['A5',.5,80],
    ['G5',.5,84],['Bb5',.5,86],['Eb6',1,92],['D6',1,88],['C6',1,86],
    ['Bb5',1,84],['A5',.5,82],['G5',.5,80],['F5',1,84],['Eb5',1,80],
    ['D5',1,78],['F5',1,82],['Bb5',1.5,88],['R',.5],
    ['F5',1,80],['A5',1,84],['C6',1,88],['Eb6',1,92],
    ['D6',1.5,90],['C6',.5,84],['Bb5',1,86],['G5',1,82],
    ['F5',.5,80],['G5',.5,82],['A5',.5,84],['Bb5',.5,86],['C6',1,88],['F5',1,82],
    ['Bb5',1,88],['D6',1,92],['Bb5',1.5,90],['R',.5],
  ]);
  const danziOb = seq(112, [
    ['F5',2,82],['D5',2,78],
    ['Eb5',1,80],['G5',1,84],['D5',2,80],
    ['G4',1,76],['Bb4',1,78],['F4',1,74],['Bb4',1,78],
    ['A4',1.5,80],['G4',.5,76],['A4',1.5,82],['R',.5],
    ['F5',.5,86],['G5',.5,88],['A5',.5,90],['Bb5',.5,92],['F5',2,84],
    ['Eb5',1,82],['G5',1,86],['F5',1,84],['Eb5',1,80],
    ['D5',1,80],['F5',1,82],['D5',1,80],['C5',1,78],
    ['Bb4',1,80],['D5',1,82],['F5',1.5,86],['R',.5],
    ['C5',1,78],['F5',1,82],['A5',1,86],['C6',1,90],
    ['Bb5',1.5,88],['A5',.5,82],['G5',1,84],['Eb5',1,80],
    ['D5',.5,78],['Eb5',.5,80],['F5',.5,82],['G5',.5,84],['A5',1,86],['C5',1,78],
    ['D5',1,84],['F5',1,88],['D5',1.5,86],['R',.5],
  ]);
  const danziCl = seq(112, [
    ['D4',1,76],['F4',1,78],['Bb4',1,82],['D5',1,84],
    ['C5',1,80],['Bb4',1,78],['Bb4',2,80],
    ['G4',1,76],['Bb4',1,78],['F4',1,76],['F4',1,76],
    ['F4',2,78],['F4',1.5,80],['R',.5],
    ['Bb4',1,80],['D5',1,84],['Bb4',1,82],['F4',1,78],
    ['G4',1,78],['Bb4',1,82],['F4',1,78],['A4',1,80],
    ['Bb4',1,82],['C5',1,84],['D5',1,86],['G4',1,78],
    ['F4',1,78],['A4',1,80],['D5',1.5,86],['R',.5],
    ['A4',2,78],['C5',2,82],
    ['F4',1,78],['D5',1,84],['Bb4',1,80],['Eb4',1,76],
    ['D4',1,76],['F4',1,78],['Eb4',1,76],['A4',1,80],
    ['Bb4',1,84],['F4',1,80],['Bb4',1.5,86],['R',.5],
  ]);
  const danziHn = seq(112, [
    ['Bb3',2,78],['F3',2,74],
    ['Eb3',2,74],['Bb3',2,78],
    ['Eb3',2,74],['Bb3',1,76],['D4',1,80],
    ['C4',2,80],['F3',1.5,76],['R',.5],
    ['Bb3',2,80],['D4',2,82],
    ['G3',2,78],['A3',2,80],
    ['Bb3',2,82],['A3',1,78],['G3',1,76],
    ['F3',2,76],['Bb3',1.5,82],['R',.5],
    ['F3',2,76],['A3',2,80],
    ['Bb3',2,82],['Eb4',2,86],
    ['D4',1,84],['Bb3',1,80],['C4',1,82],['A3',1,78],
    ['Bb3',1,82],['F3',1,78],['Bb3',1.5,86],['R',.5],
  ]);
  const danziBn = seq(112, [
    ['Bb2',1,80],['F2',1,74],['Bb2',1,78],['D3',1,82],
    ['Eb3',1,80],['C3',1,76],['Bb2',2,80],
    ['Eb2',1,76],['G2',1,78],['Bb2',1,80],['F2',1,74],
    ['F3',1,82],['Eb3',.5,78],['D3',.5,76],['C3',1.5,80],['R',.5],
    ['Bb2',1,80],['D3',1,82],['F3',1,84],['Bb2',1,78],
    ['Eb3',1,82],['C3',1,78],['F3',1,84],['F2',1,76],
    ['G2',1,78],['A2',1,80],['Bb2',1,82],['Eb2',1,76],
    ['F2',1,76],['F2',1,78],['Bb2',1.5,84],['R',.5],
    ['F2',1,78],['C3',1,82],['F3',1,86],['A2',1,78],
    ['Bb2',1,82],['F2',1,76],['G2',1,78],['Eb2',1,74],
    ['F2',1,78],['D2',1,74],['Eb2',1,76],['F2',1,80],
    ['Bb2',1,84],['F2',1,78],['Bb1',1.5,86],['R',.5],
  ]);

  // ---- 2. Anton Reicha — Wind Quintet Op. 88 No. 2 (Eb major, 4/4, bpm 120) ----
  const reichaFl = seq(120, [
    ['Eb5',1,84],['G5',1,86],['Bb5',1,90],['Eb6',1,94],
    ['D6',1,90],['C6',1,86],['Bb5',2,88],
    ['Ab5',.5,84],['G5',.5,82],['F5',.5,80],['Eb5',.5,78],['D5',1,80],['F5',1,82],
    ['Eb5',2,86],['R',2],
    ['R',2],['Bb5',.5,86],['C6',.5,88],['D6',.5,90],['Eb6',.5,92],
    ['F6',1,94],['Eb6',.5,88],['D6',.5,86],['C6',1,86],['Bb5',1,84],
    ['Ab5',1,82],['G5',1,84],['F5',1,80],['Bb5',1,86],
    ['Eb5',2,88],['R',2],
    ['G5',1,84],['Eb5',1,80],['C5',1,78],['Eb5',1,82],
    ['Ab5',1,86],['F5',1,82],['D5',1,78],['F5',1,82],
    ['G5',.5,84],['Ab5',.5,86],['Bb5',.5,88],['C6',.5,90],['Bb5',1,88],['D5',1,82],
    ['Eb5',1,88],['Bb5',1,90],['Eb6',1.5,94],['R',.5],
  ]);
  const reichaOb = seq(120, [
    ['Bb4',2,80],['Eb5',2,84],
    ['F5',1,86],['Ab5',1,88],['G5',2,86],
    ['C5',1,80],['Eb5',1,82],['Bb4',1,80],['Ab4',1,78],
    ['G4',2,80],['Bb4',1.5,82],['R',.5],
    ['G5',1,86],['F5',.5,82],['Eb5',.5,80],['D5',1,80],['F5',1,82],
    ['Ab5',1,88],['G5',1,84],['Eb5',1,82],['G5',1,86],
    ['F5',1,84],['Eb5',1,80],['D5',1,80],['F5',1,84],
    ['Eb5',2,86],['R',2],
    ['Eb5',1,82],['Bb4',1,78],['Ab4',1,76],['C5',1,80],
    ['F5',1,84],['D5',1,80],['Bb4',1,76],['D5',1,80],
    ['Eb5',1,84],['G5',1,86],['F5',1,84],['Ab5',1,88],
    ['G5',1,86],['G5',1,86],['G5',1.5,90],['R',.5],
  ]);
  const reichaCl = seq(120, [
    ['G4',1,76],['Bb4',1,80],['G4',1,78],['Bb4',1,82],
    ['Ab4',1,78],['F4',1,76],['Eb4',2,80],
    ['F4',1,76],['C5',1,82],['Bb4',1,80],['D4',1,74],
    ['Eb4',1,78],['G4',1,80],['Bb4',1.5,84],['R',.5],
    ['Eb4',2,78],['G4',2,82],
    ['C5',2,86],['G4',2,80],
    ['C5',1,84],['Bb4',1,82],['Ab4',1,80],['D4',1,76],
    ['G4',2,82],['Bb4',1.5,84],['R',.5],
    ['Bb4',2,82],['Eb4',2,78],
    ['C5',2,84],['Bb4',2,82],
    ['Bb4',1,82],['Eb5',1,86],['D5',1,84],['F4',1,78],
    ['Eb4',1,82],['G4',1,84],['Eb5',1.5,88],['R',.5],
  ]);
  const reichaHn = seq(120, [
    ['Eb3',2,78],['G3',2,80],
    ['Bb3',2,82],['Eb4',2,86],
    ['C4',2,82],['Bb3',2,80],
    ['G3',2,78],['R',2],
    ['Bb3',2,82],['Bb3',2,80],
    ['Ab3',2,80],['Eb4',2,86],
    ['F3',2,76],['Bb3',2,82],
    ['Eb3',2,80],['G3',1.5,82],['R',.5],
    ['Eb3',2,78],['Ab3',2,82],
    ['F3',2,78],['Bb3',2,82],
    ['Eb4',2,86],['Bb3',2,82],
    ['G3',1,82],['Bb3',1,84],['Eb4',1.5,88],['R',.5],
  ]);
  const reichaBn = seq(120, [
    ['Eb2',1,80],['G2',1,82],['Bb2',1,84],['Eb3',1,86],
    ['F3',1,84],['Ab3',1,86],['G3',2,84],
    ['Ab2',1,78],['C3',1,82],['Bb2',1,80],['Bb1',1,76],
    ['Eb2',1,78],['Bb2',1,82],['Eb3',1.5,86],['R',.5],
    ['Eb3',1,82],['D3',1,80],['Bb2',1,78],['G2',1,76],
    ['Ab2',1,78],['C3',1,82],['Eb3',1,84],['G2',1,76],
    ['Ab2',1,78],['Eb2',1,74],['Bb2',1,80],['Bb1',1,76],
    ['Eb2',1,78],['G2',1,80],['Eb3',1.5,84],['R',.5],
    ['Eb2',1,78],['G2',1,80],['Ab2',1,82],['F2',1,76],
    ['Bb2',1,80],['D3',1,84],['Bb2',1,80],['Bb1',1,76],
    ['Eb2',1,78],['C3',1,82],['Bb2',1,80],['Bb1',1,78],
    ['Eb2',1,84],['Bb2',1,86],['Eb2',1.5,88],['R',.5],
  ]);

  // ---- 3. Victor Ewald — Brass Quintet Op. 5 No. 1 (Bb minor, 4/4, bpm 92) ----
  const ewaldTp1 = seq(92, [
    ['Bb4',1.5,86],['C5',.5,84],['Db5',1,88],['Eb5',1,90],
    ['F5',2,94],['Eb5',1,88],['Db5',1,86],
    ['C5',1.5,84],['Db5',.5,82],['Eb5',1,88],['C5',1,84],
    ['Db5',2,88],['Bb4',1.5,82],['R',.5],
    ['R',2],['F4',1,78],['Bb4',1,84],
    ['Db5',1.5,88],['C5',.5,84],['Bb4',1,84],['Ab4',1,82],
    ['Gb4',1,80],['Ab4',1,84],['Bb4',1,88],['C5',1,90],
    ['F4',2,82],['R',2],
    ['F5',1.5,94],['Gb5',.5,92],['Ab5',1,96],['F5',1,92],
    ['Eb5',1,88],['Db5',1,86],['C5',1,84],['F5',1,92],
    ['Db5',1,88],['Bb4',1,84],['C5',1,86],['A4',1,82],
    ['Bb4',1.5,90],['Db5',.5,88],['F5',1.5,96],['R',.5],
  ]);
  const ewaldTp2 = seq(92, [
    ['F4',2,80],['Bb4',2,84],
    ['Db5',2,88],['C5',1,82],['Bb4',1,80],
    ['A4',2,82],['C5',1,84],['A4',1,80],
    ['Bb4',2,84],['F4',1.5,78],['R',.5],
    ['Bb4',1.5,86],['C5',.5,84],['Db5',1,86],['Eb5',1,88],
    ['F4',2,78],['F4',2,78],
    ['Eb4',1,76],['F4',1,78],['Gb4',1,82],['Ab4',1,84],
    ['C5',2,86],['A4',1.5,82],['R',.5],
    ['Db5',2,88],['C5',2,86],
    ['Bb4',1,82],['Bb4',1,84],['A4',1,82],['C5',1,86],
    ['Bb4',1,84],['Gb4',1,80],['F4',1,80],['F4',1,82],
    ['F4',1.5,84],['Bb4',.5,88],['Db5',1.5,92],['R',.5],
  ]);
  const ewaldHn = seq(92, [
    ['Db4',2,80],['F4',2,84],
    ['Bb3',2,78],['Gb4',2,86],
    ['F4',2,84],['Eb4',1,80],['F4',1,82],
    ['F4',2,82],['Db4',1.5,78],['R',.5],
    ['F3',2,76],['Bb3',2,82],
    ['Bb3',2,80],['Db4',2,84],
    ['Bb3',2,80],['Eb4',2,86],
    ['A3',2,80],['C4',1.5,82],['R',.5],
    ['Bb3',2,82],['F4',2,88],
    ['Gb4',2,88],['F4',1,84],['Eb4',1,82],
    ['F4',2,86],['C4',2,82],
    ['Db4',1.5,86],['F4',.5,88],['Bb4',1.5,92],['R',.5],
  ]);
  const ewaldTb = seq(92, [
    ['Bb3',2,82],['F3',2,78],
    ['Bb3',1.5,86],['Ab3',.5,82],['Gb3',1,82],['Eb3',1,78],
    ['F3',2,82],['A3',2,84],
    ['Bb3',2,86],['Db3',1.5,78],['R',.5],
    ['Db3',2,78],['F3',2,82],
    ['Bb3',1.5,86],['Ab3',.5,82],['Gb3',1,82],['F3',1,80],
    ['Eb3',2,78],['Gb3',1,80],['Eb3',1,78],
    ['F3',2,82],['F3',1.5,80],['R',.5],
    ['Bb3',2,88],['Ab3',2,84],
    ['Gb3',2,82],['F3',2,82],
    ['Db3',1,80],['Eb3',1,82],['F3',2,84],
    ['Bb3',1.5,88],['F3',.5,84],['Bb3',1.5,92],['R',.5],
  ]);
  const ewaldTu = seq(92, [
    ['Bb2',2,86],['Bb1',2,80],
    ['Bb2',2,86],['Gb2',1,82],['Eb2',1,78],
    ['F2',2,82],['F2',2,82],
    ['Bb1',2,82],['R',2],
    ['Bb1',2,80],['Db2',2,84],
    ['Bb2',2,88],['F2',2,82],
    ['Eb2',2,80],['Eb2',2,82],
    ['F2',2,84],['F2',1.5,84],['R',.5],
    ['Bb2',2,90],['Ab2',2,86],
    ['Gb2',2,84],['F2',2,84],
    ['Gb2',1,84],['Eb2',1,80],['F2',2,86],
    ['Bb1',1.5,86],['F2',.5,88],['Bb1',1.5,94],['R',.5],
  ]);

  // ---- 4. J.-J. Mouret — Rondeau (D major, 4/4, bpm 116) ----
  const mouretTp1 = seq(116, [
    ['D5',1,94],['D5',1,90],['E5',.5,88],['F#5',.5,90],['G5',1,94],
    ['F#5',1,90],['E5',.5,86],['D5',.5,84],['E5',2,90],
    ['A5',1,96],['G5',.5,90],['F#5',.5,88],['E5',1,88],['F#5',.5,88],['G5',.5,90],
    ['F#5',1.5,92],['E5',.5,86],['D5',2,90],
    ['D5',1,90],['F#5',1,92],['A5',1,96],['D5',1,88],
    ['E5',1,88],['G5',1,92],['F#5',1,90],['E5',1,86],
    ['F#5',.5,88],['G5',.5,90],['A5',1,94],['G5',.5,88],['F#5',.5,86],['E5',1,86],
    ['D5',2,92],['R',2],
    ['D5',1,94],['D5',1,90],['E5',.5,88],['F#5',.5,90],['G5',1,94],
    ['F#5',1,90],['E5',.5,86],['D5',.5,84],['E5',2,90],
    ['A5',1,98],['G5',.5,92],['F#5',.5,90],['E5',1,90],['A5',1,98],
    ['F#5',1,94],['E5',1,90],['D5',1.5,96],['R',.5],
  ]);
  const mouretTp2 = seq(116, [
    ['D4',1,84],['F#4',1,86],['A4',1,88],['E5',1,90],
    ['D5',1,88],['A4',1,84],['A4',2,86],
    ['F#5',1,90],['E5',1,88],['C#5',1,86],['E5',1,88],
    ['D5',1,88],['C#5',1,84],['D5',2,88],
    ['F#4',1,82],['D5',1,86],['D5',1,86],['F#4',1,82],
    ['G4',1,82],['E5',1,88],['D5',1,86],['C#5',1,84],
    ['D5',1,86],['F#5',1,90],['E5',1,88],['C#5',1,84],
    ['D5',2,90],['R',2],
    ['D4',1,84],['F#4',1,86],['A4',1,88],['E5',1,90],
    ['D5',1,88],['A4',1,84],['A4',2,86],
    ['F#5',1,92],['E5',1,88],['C#5',1,86],['E5',1,90],
    ['D5',1,90],['C#5',1,86],['D5',1.5,92],['R',.5],
  ]);
  const mouretHn = seq(116, [
    ['A3',2,84],['A3',2,84],
    ['D4',2,88],['C#4',2,84],
    ['D4',2,88],['A3',1,82],['C#4',1,84],
    ['A3',2,84],['F#3',2,80],
    ['A3',2,84],['F#4',2,88],
    ['B3',2,84],['A3',2,82],
    ['D4',2,88],['A3',2,84],
    ['F#3',2,82],['R',2],
    ['A3',2,84],['A3',2,84],
    ['D4',2,88],['C#4',2,84],
    ['D4',2,88],['A3',2,84],
    ['A3',1,84],['G3',1,82],['F#3',1.5,86],['R',.5],
  ]);
  const mouretTb = seq(116, [
    ['D3',2,86],['C#3',2,82],
    ['D3',2,86],['A3',2,88],
    ['D3',1,84],['E3',1,84],['A3',2,88],
    ['D3',1,84],['A2',1,80],['D3',2,86],
    ['D3',2,86],['F#3',2,88],
    ['G3',2,88],['A3',2,88],
    ['D3',2,86],['A2',2,82],
    ['D3',2,86],['R',2],
    ['D3',2,86],['C#3',2,82],
    ['D3',2,86],['A3',2,88],
    ['D3',1,84],['B2',1,82],['A2',2,84],
    ['D3',1,86],['A2',1,84],['D3',1.5,90],['R',.5],
  ]);
  const mouretTu = seq(116, [
    ['D2',2,88],['A2',2,90],
    ['D2',2,88],['A1',2,84],
    ['D2',2,88],['A2',2,90],
    ['D2',1,86],['A1',1,82],['D2',2,88],
    ['D2',2,88],['D3',2,92],
    ['G2',2,88],['A2',2,90],
    ['D2',2,88],['A1',2,84],
    ['D2',2,88],['R',2],
    ['D2',2,88],['A2',2,90],
    ['D2',2,88],['A1',2,84],
    ['D2',1,86],['G2',1,88],['A2',2,90],
    ['D2',1,88],['A1',1,84],['D2',1.5,94],['R',.5],
  ]);

  const windquintet = [
    buildEnsemble({ id: 'danzi-op56-1', title: 'Wind Quintet No. 1 — I. Allegretto', composer: 'Franz Danzi', opus: 'Op. 56 No. 1 (arr. Woodwind Quintet)', bpm: 112, fifths: -2, num: 4, den: 4 }, [
      { id: 'flute',    role: 'Flute',    kind: 'flute',    seat: WIND_SEATS.flute,    pan: -0.60, data: danziFl },
      { id: 'oboe',     role: 'Oboe',     kind: 'oboe',     seat: WIND_SEATS.oboe,     pan: -0.28, data: danziOb },
      { id: 'clarinet', role: 'Clarinet', kind: 'clarinet', seat: WIND_SEATS.clarinet, pan:  0.00, data: danziCl },
      { id: 'horn',     role: 'Horn',     kind: 'horn',     seat: WIND_SEATS.horn,     pan:  0.32, data: danziHn },
      { id: 'bassoon',  role: 'Bassoon',  kind: 'bassoon',  seat: WIND_SEATS.bassoon,  pan:  0.60, data: danziBn },
    ]),
    buildEnsemble({ id: 'reicha-op88-2', title: 'Wind Quintet — Allegro moderato', composer: 'Anton Reicha', opus: 'Op. 88 No. 2 (arr. Woodwind Quintet)', bpm: 120, fifths: -3, num: 4, den: 4 }, [
      { id: 'flute',    role: 'Flute',    kind: 'flute',    seat: WIND_SEATS.flute,    pan: -0.60, data: reichaFl },
      { id: 'oboe',     role: 'Oboe',     kind: 'oboe',     seat: WIND_SEATS.oboe,     pan: -0.28, data: reichaOb },
      { id: 'clarinet', role: 'Clarinet', kind: 'clarinet', seat: WIND_SEATS.clarinet, pan:  0.00, data: reichaCl },
      { id: 'horn',     role: 'Horn',     kind: 'horn',     seat: WIND_SEATS.horn,     pan:  0.32, data: reichaHn },
      { id: 'bassoon',  role: 'Bassoon',  kind: 'bassoon',  seat: WIND_SEATS.bassoon,  pan:  0.60, data: reichaBn },
    ]),
  ];

  const brassquintet = [
    buildEnsemble({ id: 'ewald-op5-1', title: 'Brass Quintet No. 1 — I. Moderato', composer: 'Victor Ewald', opus: 'Op. 5 (arr. Brass Quintet)', bpm: 92, fifths: -5, num: 4, den: 4 }, [
      { id: 'tp1',      role: 'Trumpet I',  kind: 'trumpet',  seat: BRASS_SEATS.tp1,      pan: -0.62, data: ewaldTp1 },
      { id: 'tp2',      role: 'Trumpet II', kind: 'trumpet',  seat: BRASS_SEATS.tp2,      pan: -0.30, data: ewaldTp2 },
      { id: 'tuba',     role: 'Tuba',       kind: 'tuba',     seat: BRASS_SEATS.tuba,     pan:  0.00, data: ewaldTu },
      { id: 'horn',     role: 'Horn',       kind: 'horn',     seat: BRASS_SEATS.horn,     pan:  0.30, data: ewaldHn },
      { id: 'trombone', role: 'Trombone',   kind: 'trombone', seat: BRASS_SEATS.trombone, pan:  0.62, data: ewaldTb },
    ]),
    buildEnsemble({ id: 'mouret-rondeau', title: 'Rondeau (Fanfare)', composer: 'Jean-Joseph Mouret', opus: 'Suites de Symphonies No. 1 (arr. Brass Quintet)', bpm: 116, fifths: 2, num: 4, den: 4 }, [
      { id: 'tp1',      role: 'Trumpet I',  kind: 'trumpet',  seat: BRASS_SEATS.tp1,      pan: -0.62, data: mouretTp1 },
      { id: 'tp2',      role: 'Trumpet II', kind: 'trumpet',  seat: BRASS_SEATS.tp2,      pan: -0.30, data: mouretTp2 },
      { id: 'tuba',     role: 'Tuba',       kind: 'tuba',     seat: BRASS_SEATS.tuba,     pan:  0.00, data: mouretTu },
      { id: 'horn',     role: 'Horn',       kind: 'horn',     seat: BRASS_SEATS.horn,     pan:  0.30, data: mouretHn },
      { id: 'trombone', role: 'Trombone',   kind: 'trombone', seat: BRASS_SEATS.trombone, pan:  0.62, data: mouretTb },
    ]),
  ];

  Object.assign(window.ENSEMBLE_SONGS, { windquintet, brassquintet });
})();
