'use strict';
/* Original Jazz Quartet repertoire (E♭ Alto Saxophone · Grand Piano ·
 * Upright Pizzicato Bass · Jazz Drum Kit) appended to window.ENSEMBLE_SONGS.
 *
 * Two original swing works in concert pitch:
 *  - Blue Lantern (B♭ Blues, 48 bars, 128 BPM)
 *  - After the Last Train (F Major 32-bar AABA × 2 w/ trading fours, 152 BPM)
 */
(() => {
  window.ENSEMBLE_SONGS = window.ENSEMBLE_SONGS || {};
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const midi = s => {
    if (typeof s === 'number') return s;
    const m = /^([A-G])([#b]?)(\d)$/.exec(s);
    return (Number(m[3]) + 1) * 12 + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  };

  function swingBeat(beat, swing = 0.62) {
    const fl = Math.floor(beat + 1e-6);
    const frac = beat - fl;
    return Math.abs(frac - 0.5) < 0.02 ? fl + swing : beat;
  }

  function makeTracks(bpm, swing = 0.62) {
    const spb = 60 / bpm;
    const GM = window.DRUMS_DATA?.GM_MAP || {};
    const sax = [], pf = [], bass = [], drm = [];

    const addSax = (bar, beat, pitch, durBeats, vel = 90) => {
      const m = midi(pitch);
      if (m < 49 || m > 81) throw new Error(`Alto Sax out of range: ${m} (${pitch})`);
      const b0 = bar * 4 + beat, b1 = b0 + durBeats * 0.92;
      const t0 = +(swingBeat(b0, swing) * spb).toFixed(4);
      const t1 = +(swingBeat(b1, swing) * spb).toFixed(4);
      sax.push([t0, +Math.max(0.06, t1 - t0).toFixed(4), m, vel]);
    };

    const addPf = (bar, beat, chord, durBeats = 0.75, vel = 78) => {
      const b0 = bar * 4 + beat, b1 = b0 + durBeats;
      const t0 = +(swingBeat(b0, swing) * spb).toFixed(4);
      const t1 = +(swingBeat(b1, swing) * spb).toFixed(4);
      const d = +Math.max(0.06, t1 - t0).toFixed(4);
      for (const p of chord) pf.push([t0, d, midi(p), vel]);
    };

    const addBass = (bar, beat, pitch, durBeats = 0.92, vel = 88) => {
      const m = midi(pitch);
      if (m < 28 || m > 55) throw new Error(`Upright Bass out of range: ${m} (${pitch})`);
      const b0 = bar * 4 + beat, b1 = b0 + durBeats;
      const t0 = +(swingBeat(b0, swing) * spb).toFixed(4);
      const t1 = +(swingBeat(b1, swing) * spb).toFixed(4);
      bass.push([t0, +Math.max(0.08, t1 - t0).toFixed(4), m, vel]);
    };

    const addDrum = (bar, beat, gmPitch, vel = 86, durBeats = 0.42, limb = null) => {
      const g = GM[gmPitch];
      if (!g) throw new Error(`Unknown drum GM pitch: ${gmPitch}`);
      const displayBeat = +(bar * 4 + beat).toFixed(4);
      const t = +(swingBeat(displayBeat, swing) * spb).toFixed(4);
      const dur = +(durBeats * spb).toFixed(4);
      drm.push({ t, dur, midi: gmPitch, vel, limb: limb || g.defaultLimb, target: g.target, displayBeat });
    };

    const walk = (bar, notes4, vel = 88) => {
      notes4.forEach((p, i) => addBass(bar, i, p, 0.92, i === 0 ? vel + 4 : vel));
    };

    const drumRideBar = (bar, openHHAt = null, useBell = false) => {
      const r = useBell ? 53 : 51;
      if (openHHAt === null) {
        addDrum(bar, 0,   r,  88, 0.85);
        addDrum(bar, 1,   51, 80, 0.42);
        addDrum(bar, 1.5, 51, 74, 0.42);
        addDrum(bar, 2,   r,  86, 0.85);
        addDrum(bar, 3,   51, 80, 0.42);
        addDrum(bar, 3.5, 51, 76, 0.42);
        addDrum(bar, 1,   44, 74, 0.25);
        addDrum(bar, 3,   44, 74, 0.25);
      } else {
        for (const b of [0, 1, 1.5, 2, 3, 3.5]) {
          addDrum(bar, b, Math.abs(b - openHHAt) < 0.01 ? 46 : 42, b % 1 === 0 ? 82 : 72, Math.abs(b - openHHAt) < 0.01 ? 0.72 : 0.28);
        }
        addDrum(bar, Math.min(3, Math.floor(openHHAt) + 1), 44, 78, 0.24);
      }
      addDrum(bar, 0, 36, 72, 0.35);
      addDrum(bar, 2, 36, 70, 0.35);
      if (bar % 2 === 1) addDrum(bar, 2.5, 38, 68, 0.30, 'LH');
    };

    const finalize = (totalBars) => {
      const duration = +(totalBars * 4 * spb + 1.4).toFixed(3);
      sax.sort((a, b) => a[0] - b[0]);
      pf.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
      bass.sort((a, b) => a[0] - b[0]);
      drm.sort((a, b) => a.t - b.t || a.midi - b.midi);
      const lastLimb = { RH: -99, LH: -99, RF: -99, LF: -99 };
      const drmNotes = [], drmHits = [];
      for (const h of drm) {
        if (h.t - lastLimb[h.limb] < 0.045) {
          throw new Error(`Jazz drum conflict: ${h.limb} at t=${h.t} (prev=${lastLimb[h.limb]})`);
        }
        lastLimb[h.limb] = h.t;
        drmNotes.push([h.t, h.dur, h.midi, h.vel]);
        drmHits.push({ limb: h.limb, target: h.target, displayBeat: h.displayBeat, midi: h.midi });
      }
      return { duration, sax, pf, bass, drmNotes, drmHits };
    };

    return { addSax, addPf, addBass, addDrum, walk, drumRideBar, finalize };
  }

  const JAZZ_SEATS = {
    sax:     { x: -0.22, z: -0.82, yaw: -0.10, scale: 1.00, female: false },
    piano:   { x:  1.25, z:  1.25, yaw: -0.65, scale: 0.95, female: true, gown: [.068, .042, .088] },
    upright: { x:  0.38, z:  0.45, yaw:  0.10, scale: 1.00, female: false },
    drums:   { x: -1.25, z:  0.88, yaw: -0.12, scale: 1.00, female: false },
  };

  function buildQuartet(meta, built) {
    const duration = built.duration;
    const mkSong = (id, notes, extra = {}) => ({
      id, title: id, bpm: meta.bpm, swing: 0.62, duration, notes,
      timeSignature: [4, 4], keySignature: { fifths: meta.fifths },
      signatures: [{ beat: 0, numerator: 4, denominator: 4 }],
      tempos: [{ time: 0, beat: 0, bpm: meta.bpm }],
      slurs: [], harmonics: [], maxPosition: 6,
      ...extra,
    });
    const parts = [
      {
        id: 'sax', role: 'Alto Saxophone', kind: 'saxophone', seat: JAZZ_SEATS.sax, pan: 0.38, stand: false,
        writtenTranspose: 9, writtenFifths: meta.fifths + 3,
        song: mkSong(`${meta.id}-sax`, built.sax), audioNotes: built.sax,
      },
      {
        id: 'piano', role: 'Grand Piano', kind: 'piano', seat: JAZZ_SEATS.piano, pan: -0.48, stand: false,
        song: mkSong(`${meta.id}-piano`, built.pf), audioNotes: built.pf,
      },
      {
        id: 'upright', role: 'Upright Bass (Pizz.)', kind: 'bass', technique: 'pizz', seat: JAZZ_SEATS.upright, pan: -0.15, stand: false,
        song: mkSong(`${meta.id}-upright`, built.bass, { technique: 'pizz' }), audioNotes: built.bass,
      },
      {
        id: 'drums', role: 'Jazz Drums', kind: 'drums', seat: JAZZ_SEATS.drums, pan: 0.28, stand: false,
        song: mkSong(`${meta.id}-drums`, built.drmNotes, { hits: built.drmHits }), audioNotes: built.drmNotes,
      },
    ];
    const merged = [];
    parts.forEach((pt, idx) => {
      pt.audioNotes.forEach((n, localIdx) => merged.push([n[0], n[1], n[2], n[3], idx, localIdx]));
    });
    merged.sort((a, b) => a[0] - b[0] || a[4] - b[4] || a[5] - b[5]);
    return {
      id: meta.id, title: meta.title, composer: meta.composer, opus: meta.opus,
      bpm: meta.bpm, swing: 0.62, duration,
      signatures: [{ beat: 0, numerator: 4, denominator: 4 }],
      keySignature: { fifths: meta.fifths },
      writtenTranspose: 9, writtenFifths: meta.fifths + 3,
      parts, notes: merged, scoreNotes: built.sax,
    };
  }

  // ---- 1. Blue Lantern (Bb Blues, 48 bars, 128 BPM) ----
  const bl = makeTracks(128, 0.62);
  // 12-bar Bb blues harmonic walking bass chorus generator
  const blWalk12 = (c0, final = false) => {
    bl.walk(c0 + 0,  ['Bb1', 'D2',  'F2',  'G2']);   // Bb7
    bl.walk(c0 + 1,  ['Eb2', 'G2',  'Bb2', 'G2']);   // Eb7
    bl.walk(c0 + 2,  ['Bb1', 'D2',  'F2',  'E2']);   // Bb7
    bl.walk(c0 + 3,  ['F2',  'D2',  'Bb1', 'B1']);   // Fm7 -> Bb7
    bl.walk(c0 + 4,  ['Eb2', 'G2',  'Bb2', 'C3']);   // Eb7
    bl.walk(c0 + 5,  ['Eb2', 'G2',  'Bb2', 'E2']);   // Edim7
    bl.walk(c0 + 6,  ['Bb1', 'D2',  'F2',  'Ab2']);  // Bb7
    bl.walk(c0 + 7,  ['G2',  'F2',  'D2',  'Db2']);  // G7alt
    bl.walk(c0 + 8,  ['C2',  'Eb2', 'G2',  'Bb2']);  // Cm7
    bl.walk(c0 + 9,  ['F2',  'A2',  'C3',  'Eb2']);  // F7
    bl.walk(c0 + 10, ['Bb1', 'D2',  'G2',  'E2']);   // Bb7 - G7
    if (final) bl.addBass(c0 + 11, 0, 'C2', 0.92, 86);
    else bl.walk(c0 + 11, ['C2',  'Eb2', 'F2',  'F#2']);  // Cm7 - F7
  };

  // Rootless Jazz Piano comping chords for a 12-bar Bb blues
  const blVoicings12 = [
    ['D4', 'Ab4', 'C5', 'G5'],  // 0 Bb13
    ['G3', 'Db4', 'F4', 'Bb4'], // 1 Eb9
    ['D4', 'Ab4', 'C5', 'F5'],  // 2 Bb13
    ['C4', 'Eb4', 'G4', 'Bb4'], // 3 Fm7 -> Bb9
    ['G3', 'Db4', 'F4', 'C5'],  // 4 Eb13
    ['G3', 'Db4', 'E4', 'Bb4'], // 5 Edim7
    ['D4', 'Ab4', 'C5', 'G5'],  // 6 Bb13
    ['F4', 'B4', 'Eb5', 'Ab5'], // 7 G7#9b13
    ['Eb4', 'G4', 'Bb4', 'D5'], // 8 Cm9
    ['Eb4', 'A4', 'C5', 'G5'],  // 9 F13
    ['D4', 'Ab4', 'C5', 'F5'],  // 10 Bb13
    ['Eb4', 'A4', 'D5', 'G5'],  // 11 F13
  ];

  // Chorus 1 (Bars 0..11) & Chorus 4 (Bars 36..47): Head Melody on Alto Sax (concert Bb)
  const blHeadChorus = (c0, final = false) => {
    blWalk12(c0, final);
    for (let i = 0; i < 12; i++) {
      if (final && i === 11) {
        bl.addDrum(c0 + 11, 0, 51, 90, 0.85, 'RH');
        bl.addDrum(c0 + 11, 0, 36, 86, 0.35, 'RF');
        bl.addPf(c0 + 11, 1.0, ['D4', 'Ab4', 'C5', 'F5', 'Bb5'], 2.5, 94);
      } else {
        bl.addPf(c0 + i, 1.5, blVoicings12[i], 0.85, 76);
        bl.addPf(c0 + i, 3.0, blVoicings12[i], 0.55, 72);
        if (i === 0) bl.addDrum(c0 + i, 0, 49, 98, 2.0, 'LH');
        bl.drumRideBar(c0 + i, i === 5 ? 1.5 : null, false);
      }
    }
    // Original blues motif (call & response phrasing)
    bl.addSax(c0 + 0, 0.5, 'F4', 0.5); bl.addSax(c0 + 0, 1.0, 'Bb4', 0.5); bl.addSax(c0 + 0, 1.5, 'Db5', 1.5);
    bl.addSax(c0 + 1, 0, 'Eb5', 0.5); bl.addSax(c0 + 1, 0.5, 'Db5', 0.5); bl.addSax(c0 + 1, 1.0, 'Bb4', 1.5);
    bl.addSax(c0 + 2, 1.5, 'F4', 0.5); bl.addSax(c0 + 2, 2.0, 'G4', 0.5); bl.addSax(c0 + 2, 2.5, 'Bb4', 1.2);

    bl.addSax(c0 + 4, 0.5, 'Bb4', 0.5); bl.addSax(c0 + 4, 1.0, 'Db5', 0.5); bl.addSax(c0 + 4, 1.5, 'Eb5', 1.5);
    bl.addSax(c0 + 5, 0, 'E5', 0.5); bl.addSax(c0 + 5, 0.5, 'Eb5', 0.5); bl.addSax(c0 + 5, 1.0, 'Db5', 1.0); bl.addSax(c0 + 5, 2.5, 'Bb4', 1.0);
    bl.addSax(c0 + 6, 1.0, 'F5', 0.5); bl.addSax(c0 + 6, 1.5, 'Db5', 0.5); bl.addSax(c0 + 6, 2.0, 'Bb4', 1.5);
    bl.addSax(c0 + 7, 2.5, 'G4', 0.5); bl.addSax(c0 + 7, 3.0, 'B4', 0.5); bl.addSax(c0 + 7, 3.5, 'D5', 0.5);

    bl.addSax(c0 + 8, 0, 'Eb5', 1.0); bl.addSax(c0 + 8, 1.5, 'C5', 0.5); bl.addSax(c0 + 8, 2.0, 'G4', 0.5); bl.addSax(c0 + 8, 2.5, 'Bb4', 1.0);
    bl.addSax(c0 + 9, 0.5, 'A4', 0.5); bl.addSax(c0 + 9, 1.0, 'C5', 0.5); bl.addSax(c0 + 9, 1.5, 'Eb5', 0.5); bl.addSax(c0 + 9, 2.0, 'D5', 0.5); bl.addSax(c0 + 9, 2.5, 'C5', 1.0);
    bl.addSax(c0 + 10, 0, 'Bb4', 2.0);
    if (final) {
      bl.addSax(c0 + 11, 0, 'F5', 0.5); bl.addSax(c0 + 11, 0.5, 'D5', 0.5); bl.addSax(c0 + 11, 1.0, 'Bb4', 2.5);
      bl.addBass(c0 + 11, 1.0, 'Bb1', 2.5, 96);
      bl.addDrum(c0 + 11, 1.0, 49, 108, 2.4, 'LH');
      bl.addDrum(c0 + 11, 1.0, 53, 102, 2.0, 'RH');
      bl.addDrum(c0 + 11, 1.0, 36, 104, 0.5, 'RF');
      bl.addDrum(c0 + 11, 1.0, 44, 84, 0.3, 'LF');
    } else {
      bl.addSax(c0 + 11, 1.5, 'F4', 0.5); bl.addSax(c0 + 11, 2.5, 'G4', 0.5); bl.addSax(c0 + 11, 3.0, 'A4', 0.8);
    }
  };
  blHeadChorus(0, false);

  // Chorus 2 (Bars 12..23): Virtuosic Alto Sax Solo over Ride Bell
  blWalk12(12);
  for (let i = 0; i < 12; i++) {
    bl.addPf(12 + i, 0.5, blVoicings12[i], 0.75, 78);
    bl.addPf(12 + i, 2.5, blVoicings12[i], 0.85, 80);
    bl.drumRideBar(12 + i, i === 7 ? 3.5 : null, i < 8);
    if (i === 11) {
      bl.addDrum(12 + 11, 1.5, 48, 86, 0.35, 'LH');
      bl.addDrum(12 + 11, 3.5, 38, 90, 0.35, 'LH');
    }
  }
  const saxSolo2 = [
    [0,0,'Bb4',.5],[0,.5,'C5',.5],[0,1,'D5',.5],[0,1.5,'F5',.5],[0,2,'G5',.5],[0,2.5,'F5',.5],[0,3,'Eb5',.5],[0,3.5,'D5',.5],
    [1,0,'Db5',1.],[1,1.5,'Bb4',.5],[1,2,'G4',1.],[2,0,'F4',.5],[2,1,'G4',.5],[2,1.5,'Bb4',.5],[2,2.5,'D5',1.2],
    [3,0,'C5',.5],[3,.5,'Bb4',.5],[3,1,'Ab4',.5],[3,1.5,'F4',.5],[3,2.5,'Eb4',.5],[3,3,'G4',.5],[3,3.5,'Bb4',.5],
    [4,0,'Db5',.5],[4,.5,'Eb5',.5],[4,1,'G5',1.],[4,2.5,'F5',.5],[4,3,'Eb5',.5],[4,3.5,'Db5',.5],
    [5,0,'E5',1.],[5,1.5,'Db5',.5],[5,2,'Bb4',1.],[6,0,'F5',.5],[6,.5,'Eb5',.5],[6,1,'D5',.5],[6,1.5,'C5',.5],[6,2,'Bb4',1.5],
    [7,1,'B4',.5],[7,1.5,'D5',.5],[7,2,'F5',.5],[7,2.5,'Ab5',1.],[8,0,'G5',.5],[8,.5,'Eb5',.5],[8,1,'C5',.5],[8,1.5,'Bb4',.5],[8,2.5,'G4',1.],
    [9,0,'A4',.5],[9,.5,'C5',.5],[9,1,'Eb5',.5],[9,1.5,'G5',.5],[9,2,'F5',.5],[9,2.5,'D5',.5],[9,3,'C5',.5],
    [10,0,'Bb4',1.5],[10,2,'F4',.5],[10,2.5,'Bb4',1.],[11,0,'D5',1.],[11,2,'F5',1.5],
  ];
  for (const [b, bt, p, dur] of saxSolo2) bl.addSax(12 + b, bt, p, dur, 94);

  // Chorus 3 (Bars 24..35): Piano Blues Solo over crossed Hi-Hat pocket + tom fills
  blWalk12(24);
  for (let i = 0; i < 12; i++) {
    bl.drumRideBar(24 + i, i % 4 === 2 ? 1.5 : null, false);
    if (i === 11) {
      bl.addDrum(24 + 11, 2.0, 48, 90, 0.35, 'LH');
      bl.addDrum(24 + 11, 2.5, 41, 92, 0.35, 'RH');
    }
  }
  const pfLead = [
    [0,0,'F5',.5],[0,.5,'G5',.5],[0,1,'Bb5',1.],[0,2.5,'Ab5',.5],[0,3,'F5',.5],
    [1,0,'Eb5',1.],[1,1.5,'Db5',.5],[1,2,'Bb4',1.],[2,0,'D5',.5],[2,1,'F5',.5],[2,1.5,'G5',1.],
    [3,0,'C5',1.],[3,1.5,'Bb4',.5],[3,2,'Ab4',1.],[4,0,'G4',.5],[4,.5,'Bb4',.5],[4,1,'Db5',.5],[4,1.5,'Eb5',1.],
    [5,0,'E5',1.],[5,1.5,'G5',.5],[5,2,'Eb5',1.],[6,0,'D5',.5],[6,.5,'F5',.5],[6,1,'Bb5',1.2],
    [7,0,'Ab5',.5],[7,.5,'F5',.5],[7,1.5,'D5',.5],[7,2.5,'B4',1.],[8,0,'C5',1.],[8,1.5,'Eb5',.5],[8,2,'G5',1.],
    [9,0,'F5',.5],[9,.5,'Eb5',.5],[9,1.5,'C5',.5],[9,2,'A4',1.],[10,0,'Bb4',1.5],[11,1,'F5',.5],[11,2,'D5',1.],
  ];
  for (const [b, bt, p, dur] of pfLead) {
    bl.addPf(24 + b, bt, [p], dur, 90);
    if (bt === 0 || bt === 1.5) bl.addPf(24 + b, bt, blVoicings12[b].slice(0, 2), 0.75, 72);
  }
  // Sax rests on Chorus 3 except gentle background riffs at cadence bars 34..35
  bl.addSax(34, 2.5, 'D4', 0.5, 76); bl.addSax(34, 3.0, 'F4', 0.5, 78); bl.addSax(35, 0, 'Ab4', 1.5, 80); bl.addSax(35, 2.0, 'G4', 1.5, 80);

  // Chorus 4 (Bars 36..47): Final Head & button ending
  blHeadChorus(36, true);

  const blueLantern = buildQuartet({
    id: 'blue-lantern',
    title: 'Blue Lantern',
    composer: 'Fnesemu Jazz Quartet',
    opus: '12-Bar Blues in B♭ · 4 Choruses · 128 BPM',
    bpm: 128,
    fifths: -2,
  }, bl.finalize(48));

  // ---- 2. After the Last Train (F Major, 32-bar AABA x 2, 152 BPM) ----
  const al = makeTracks(152, 0.62);
  const fChords8 = [
    ['E4', 'A4', 'D5', 'G5'],  // 0 Fmaj9
    ['E4', 'G4', 'B4', 'D5'],  // 1 G13 / C
    ['F4', 'A4', 'C5', 'E5'],  // 2 Dm9
    ['F4', 'A4', 'C5', 'Eb5'], // 3 G7alt / C7
    ['D4', 'G4', 'Bb4', 'E5'], // 4 Bbmaj9
    ['E4', 'G4', 'Bb4', 'Db5'],// 5 Bbm7 -> Eb9
    ['E4', 'A4', 'C5', 'G5'],  // 6 Fmaj9 - Dm7
    ['G4', 'B4', 'E5', 'A5'],  // 7 Gm9 - C13
  ];
  const fBridge8 = [
    ['G4', 'B4', 'D5', 'F#5'], // 16 Am7
    ['G4', 'C5', 'E5', 'A5'],  // 17 D9
    ['F4', 'A4', 'C5', 'E5'],  // 18 Gm9
    ['F4', 'Bb4', 'D5', 'G5'], // 19 C13
    ['A4', 'D5', 'F#5', 'B5'], // 20 Am7 - D7
    ['G4', 'C5', 'E5', 'G5'],  // 21 Gm7 - C7
    ['A4', 'D5', 'E5', 'G5'],  // 22 C9sus
    ['E4', 'Bb4', 'D5', 'G5'], // 23 C13
  ];
  const walkF_A = (b0, final = false) => {
    al.walk(b0 + 0, ['F1', 'A1', 'C2', 'D2']);
    al.walk(b0 + 1, ['G1', 'B1', 'D2', 'C2']);
    al.walk(b0 + 2, ['D2', 'F2', 'A2', 'G2']);
    al.walk(b0 + 3, ['G2', 'E2', 'C2', 'Bb1']);
    al.walk(b0 + 4, ['Bb1', 'D2', 'F2', 'G2']);
    al.walk(b0 + 5, ['Bb1', 'Db2', 'Eb2', 'G2']);
    al.walk(b0 + 6, ['A1', 'D2', 'G1', 'C2']);
    if (final) al.addBass(b0 + 7, 0, 'F2', 0.92, 86);
    else al.walk(b0 + 7, ['F2', 'D2', 'C2', 'E2']);
  };
  const walkF_B = (b0) => {
    al.walk(b0 + 0, ['A1', 'C2', 'E2', 'G2']);
    al.walk(b0 + 1, ['D2', 'F#2', 'A2', 'C2']);
    al.walk(b0 + 2, ['G1', 'Bb1', 'D2', 'F2']);
    al.walk(b0 + 3, ['C2', 'E2', 'G2', 'Bb2']);
    al.walk(b0 + 4, ['A1', 'E2', 'D2', 'A1']);
    al.walk(b0 + 5, ['G1', 'D2', 'C2', 'E2']);
    al.walk(b0 + 6, ['G2', 'F2', 'D2', 'C2']);
    al.walk(b0 + 7, ['C2', 'G2', 'E2', 'E1']);
  };

  // Chorus 1 (Bars 0..31): Up-tempo Head
  walkF_A(0); walkF_A(8); walkF_B(16); walkF_A(24);
  for (let b = 0; b < 32; b++) {
    const ch = (b >= 16 && b < 24) ? fBridge8[b - 16] : fChords8[b % 8];
    al.addPf(b, 0.5, ch, 0.65, 76);
    al.addPf(b, 2.5, ch, 0.75, 80);
    if (b === 0 || b === 16 || b === 24) al.addDrum(b, 0, 49, 100, 2.0, 'LH');
    al.drumRideBar(b, (b === 11 || b === 27) ? 1.5 : null, b >= 16 && b < 24);
  }
  const trainA = (b0) => {
    al.addSax(b0 + 0, 0, 'C5', 1.0); al.addSax(b0 + 0, 1.5, 'A4', 0.5); al.addSax(b0 + 0, 2.0, 'F4', 1.5);
    al.addSax(b0 + 1, 0.5, 'G4', 0.5); al.addSax(b0 + 1, 1.0, 'B4', 0.5); al.addSax(b0 + 1, 1.5, 'D5', 1.5);
    al.addSax(b0 + 2, 0, 'F5', 1.0); al.addSax(b0 + 2, 1.5, 'E5', 0.5); al.addSax(b0 + 2, 2.0, 'D5', 1.5);
    al.addSax(b0 + 3, 1.0, 'C5', 0.5); al.addSax(b0 + 3, 1.5, 'Bb4', 0.5); al.addSax(b0 + 3, 2.0, 'A4', 1.2);
    al.addSax(b0 + 4, 0, 'Bb4', 1.0); al.addSax(b0 + 4, 1.5, 'D5', 0.5); al.addSax(b0 + 4, 2.0, 'F5', 1.5);
    al.addSax(b0 + 5, 0.5, 'E5', 0.5); al.addSax(b0 + 5, 1.5, 'Db5', 0.5); al.addSax(b0 + 5, 2.0, 'C5', 1.5);
    al.addSax(b0 + 6, 0, 'A4', 1.5); al.addSax(b0 + 6, 2.0, 'G4', 1.5);
    al.addSax(b0 + 7, 1.5, 'A4', 0.5); al.addSax(b0 + 7, 2.5, 'C5', 1.0);
  };
  trainA(0); trainA(8); trainA(24);
  // Bridge melody (Bars 16..23)
  al.addSax(16, 0, 'E5', 1.5); al.addSax(16, 2.0, 'G5', 1.5);
  al.addSax(17, 0.5, 'F#5', 0.5); al.addSax(17, 1.5, 'D5', 0.5); al.addSax(17, 2.0, 'A4', 1.5);
  al.addSax(18, 0, 'Bb4', 1.5); al.addSax(18, 2.0, 'D5', 1.5);
  al.addSax(19, 0.5, 'E5', 0.5); al.addSax(19, 1.5, 'C5', 0.5); al.addSax(19, 2.0, 'G4', 1.5);
  al.addSax(20, 0, 'E5', 1.0); al.addSax(20, 1.5, 'F#5', 0.5); al.addSax(20, 2.0, 'A5', 1.5);
  al.addSax(21, 0, 'G5', 1.0); al.addSax(21, 1.5, 'E5', 0.5); al.addSax(21, 2.0, 'C5', 1.5);
  al.addSax(22, 0.5, 'D5', 0.5); al.addSax(22, 1.5, 'C5', 0.5); al.addSax(22, 2.0, 'A4', 1.5);
  al.addSax(23, 0, 'G4', 2.0); al.addSax(23, 2.5, 'C5', 1.0);

  // Chorus 2 (Bars 32..63): Trading Fours (Sax/Drums, Piano/Drums) & Final Shout
  walkF_A(32); walkF_A(40); walkF_B(48); walkF_A(56, true);
  for (let b = 32; b < 63; b++) {
    const ch = (b >= 48 && b < 56) ? fBridge8[b - 48] : fChords8[b % 8];
    const inDrumBreak = (b >= 36 && b < 40) || (b >= 44 && b < 48);
    if (!inDrumBreak) {
      al.addPf(b, 0.5, ch, 0.65, 78);
      al.addPf(b, 2.5, ch, 0.75, 82);
    }
    if (!inDrumBreak) {
      al.drumRideBar(b, b === 52 ? 3.5 : null, b >= 48 && b < 56);
    } else {
      // Energetic 4-bar Drum Solo breaks with Toms, Snare, Kick, Ride Bell & Crash
      al.addDrum(b, 0,   48, 94, 0.35, 'LH');
      al.addDrum(b, 0,   36, 94, 0.35, 'RF');
      al.addDrum(b, 0.5, 41, 92, 0.35, 'RH');
      al.addDrum(b, 1,   38, 96, 0.35, 'LH');
      al.addDrum(b, 1,   44, 82, 0.25, 'LF');
      al.addDrum(b, 1.5, 53, 94, 0.45, 'RH');
      al.addDrum(b, 2,   48, 92, 0.35, 'LH');
      al.addDrum(b, 2.5, 41, 94, 0.35, 'RH');
      al.addDrum(b, 3,   38, 98, 0.35, 'LH');
      al.addDrum(b, 3,   44, 84, 0.25, 'LF');
      al.addDrum(b, 3.5, 36, 96, 0.35, 'RF');
      if (b === 39 || b === 47) al.addDrum(b, 3.5, 49, 104, 1.5, 'LH');
    }
  }
  // Bars 32..35: Sax solo 4
  for (const [b, bt, p, d] of [
    [32,0,'A4',.5],[32,.5,'C5',.5],[32,1,'E5',.5],[32,1.5,'G5',.5],[32,2,'F5',.5],[32,2.5,'D5',.5],[32,3,'C5',.5],
    [33,0,'B4',1.],[33,1.5,'D5',.5],[33,2,'G5',1.],[34,0,'F5',.5],[34,.5,'E5',.5],[34,1,'D5',.5],[34,2,'A4',1.],[35,0,'C5',1.5],[35,2,'A4',1.],
  ]) al.addSax(b, bt, p, d, 94);
  // Bars 40..43: Piano solo 4
  for (const [b, bt, p, d] of [
    [40,0,'F5',.5],[40,.5,'G5',.5],[40,1,'A5',1.],[40,2.5,'G5',.5],[41,0,'E5',1.],[41,1.5,'D5',.5],[41,2,'B4',1.],
    [42,0,'Bb4',.5],[42,.5,'D5',.5],[42,1,'F5',.5],[42,2,'A5',1.],[43,0,'G5',1.5],[43,2,'E5',1.],
  ]) al.addPf(b, bt, [p], d, 92);
  // Bars 48..63: Final Bridge + Out Head + Big Button Finale
  al.addSax(48, 0, 'E5', 1.5); al.addSax(48, 2.0, 'G5', 1.5);
  al.addSax(49, 0.5, 'F#5', 0.5); al.addSax(49, 1.5, 'D5', 0.5); al.addSax(49, 2.0, 'A4', 1.5);
  al.addSax(50, 0, 'Bb4', 1.5); al.addSax(50, 2.0, 'D5', 1.5);
  al.addSax(51, 0.5, 'E5', 0.5); al.addSax(51, 1.5, 'C5', 0.5); al.addSax(51, 2.0, 'G4', 1.5);
  al.addSax(52, 0, 'E5', 1.0); al.addSax(52, 1.5, 'F#5', 0.5); al.addSax(52, 2.0, 'A5', 1.5);
  al.addSax(53, 0, 'G5', 1.0); al.addSax(53, 1.5, 'E5', 0.5); al.addSax(53, 2.0, 'C5', 1.5);
  al.addSax(54, 0.5, 'D5', 0.5); al.addSax(54, 1.5, 'C5', 0.5); al.addSax(54, 2.0, 'A4', 1.5);
  al.addSax(55, 0, 'G4', 2.0); al.addSax(55, 2.5, 'C5', 1.0);
  trainA(56);
  // Final Bar 63 accent
  al.addSax(63, 1.0, 'F5', 2.4, 102);
  al.addPf(63, 1.0, ['E4', 'A4', 'C5', 'G5', 'A5'], 2.4, 96);
  al.addBass(63, 1.0, 'F1', 2.4, 98);
  al.addDrum(63, 0, 51, 90, 0.85, 'RH');
  al.addDrum(63, 0, 36, 88, 0.35, 'RF');
  al.addDrum(63, 1.0, 49, 110, 2.4, 'LH');
  al.addDrum(63, 1.0, 53, 104, 2.0, 'RH');
  al.addDrum(63, 1.0, 36, 108, 0.5, 'RF');
  al.addDrum(63, 1.0, 44, 84, 0.3, 'LF');

  const afterTheLastTrain = buildQuartet({
    id: 'after-the-last-train',
    title: 'After the Last Train',
    composer: 'Fnesemu Jazz Quartet',
    opus: '32-Bar Standard in F × 2 · 152 BPM',
    bpm: 152,
    fifths: -1,
  }, al.finalize(64));

  window.ENSEMBLE_SONGS.jazzquartet = [blueLantern, afterTheLastTrain];
})();
