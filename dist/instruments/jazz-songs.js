'use strict';
/* Original Jazz Quartet repertoire (E♭ Alto Saxophone · Grand Piano ·
 * Upright Pizzicato Bass · Jazz Drum Kit) appended to window.ENSEMBLE_SONGS.
 *
 * Three original works in concert pitch, each a whole performance:
 *  - Blue Lantern (B♭ blues, 128 bars, 128 BPM)
 *  - After the Last Train (F major 32-bar AABA, 168 bars, 152 BPM)
 *  - Snow on the Platform (E♭ major ballad, 70 bars, 64 BPM)
 * Heads are written out; solos are motifs realised over the changes (seeded,
 * so every load builds the same notes).
 * After them, the fast set: five tunes between 212 and 288 BPM.
 */
window.ENSEMBLE_SONGS = window.ENSEMBLE_SONGS || {};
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

  function makeTracks(bpm, swing = 0.62, meter = 4) {
    const spb = 60 / bpm;
    const GM = window.DRUMS_DATA?.GM_MAP || {};
    const sax = [], pf = [], bass = [], drm = [];

    const addSax = (bar, beat, pitch, durBeats, vel = 90) => {
      const m = midi(pitch);
      if (m < 49 || m > 81) throw new Error(`Alto Sax out of range: ${m} (${pitch})`);
      const b0 = bar * meter + beat, b1 = b0 + durBeats * 0.92;
      const t0 = +(swingBeat(b0, swing) * spb).toFixed(4);
      const t1 = +(swingBeat(b1, swing) * spb).toFixed(4);
      sax.push([t0, +Math.max(0.06, t1 - t0).toFixed(4), m, vel]);
    };

    const addPf = (bar, beat, chord, durBeats = 0.75, vel = 78) => {
      const b0 = bar * meter + beat, b1 = b0 + durBeats;
      const t0 = +(swingBeat(b0, swing) * spb).toFixed(4);
      const t1 = +(swingBeat(b1, swing) * spb).toFixed(4);
      const d = +Math.max(0.06, t1 - t0).toFixed(4);
      for (const p of chord) pf.push([t0, d, midi(p), vel]);
    };

    const addBass = (bar, beat, pitch, durBeats = 0.92, vel = 88) => {
      const m = midi(pitch);
      if (m < 28 || m > 55) throw new Error(`Upright Bass out of range: ${m} (${pitch})`);
      const b0 = bar * meter + beat, b1 = b0 + durBeats;
      const t0 = +(swingBeat(b0, swing) * spb).toFixed(4);
      const t1 = +(swingBeat(b1, swing) * spb).toFixed(4);
      bass.push([t0, +Math.max(0.08, t1 - t0).toFixed(4), m, vel]);
    };

    const addDrum = (bar, beat, gmPitch, vel = 86, durBeats = 0.42, limb = null) => {
      const g = GM[gmPitch];
      if (!g) throw new Error(`Unknown drum GM pitch: ${gmPitch}`);
      const displayBeat = +(bar * meter + beat).toFixed(4);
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
      const duration = +(totalBars * meter * spb + 1.4).toFixed(3);
      sax.sort((a, b) => a[0] - b[0]);
      pf.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
      bass.sort((a, b) => a[0] - b[0]);
      drm.sort((a, b) => a.t - b.t || a.midi - b.midi);
      const lastLimb = { RH: -99, LH: -99, RF: -99, LF: -99 };
      const drmNotes = [], drmHits = [];
      // a comping snare gives way to a fill, crash or answer on the same hand
      const busy = h => drm.some(o => o !== h && o.limb === h.limb && Math.abs(o.t - h.t) < 0.045 && (o.midi !== 38 || o.vel > h.vel || (o.vel === h.vel && drm.indexOf(o) < drm.indexOf(h))));
      for (const h of drm.filter(h => h.midi !== 38 || !busy(h))) {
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
    const duration = built.duration, { meter = 4, swing = 0.62 } = meta;
    const mkSong = (id, notes, extra = {}) => ({
      id, title: id, bpm: meta.bpm, swing, duration, notes,
      timeSignature: [meter, 4], keySignature: { fifths: meta.fifths },
      signatures: [{ beat: 0, numerator: meter, denominator: 4 }],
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
      bpm: meta.bpm, swing, duration,
      signatures: [{ beat: 0, numerator: meter, denominator: 4 }],
      keySignature: { fifths: meta.fifths },
      writtenTranspose: 9, writtenFifths: meta.fifths + 3,
      parts, notes: merged, scoreNotes: built.sax,
      // harmony per chord change, and [fromBar, toBar, part] of each solo
      chords: meta.chords.flatMap(([from, to, bars]) => Array.from({ length: to - from }, (_, i) => bars[i % bars.length].map((c, j, all) => ({ beat: (from + i) * meter + j * meter / all.length, name: c.name, core: c.core.map(x => (c.root + x) % 12) }))).flat()),
      solos: meta.solos,
    };
  }

  // ---- Improvising helpers ----------------------------------------------------
  // Chord spelling for solos and walking bass: core tones (1 3 5 7), tensions, scale.
  const QUALITY = {
    maj: { core: [0, 4, 7, 11], tens: [2, 9], scale: [0, 2, 4, 5, 7, 9, 11] },
    min: { core: [0, 3, 7, 10], tens: [2, 5], scale: [0, 2, 3, 5, 7, 9, 10] },
    dom: { core: [0, 4, 7, 10], tens: [2, 9], scale: [0, 2, 4, 5, 7, 9, 10] },
    alt: { core: [0, 4, 7, 10], tens: [1, 3, 8], scale: [0, 1, 3, 4, 6, 8, 10] },
    hdim: { core: [0, 3, 6, 10], tens: [5, 8], scale: [0, 1, 3, 5, 6, 8, 10] },
    dim: { core: [0, 3, 6, 9], tens: [2, 5, 8, 11], scale: [0, 2, 3, 5, 6, 8, 9, 11] },
    sus: { core: [0, 5, 7, 10], tens: [2, 9], scale: [0, 2, 4, 5, 7, 9, 10] },
  };
  const chord = name => {
    const m = /^([A-G][#b]?):(\w+)$/.exec(name);
    return { name, root: midi(m[1] + '4') % 12, ...QUALITY[m[2]] };
  };
  // "Bb:dom|Fm... " -> bars; two chords in a bar take two beats each.
  const chart = text => text.split('|').map(b => b.trim().split(/\s+/).map(chord));
  const chordOn = (bars, beat) => { const b = bars[Math.floor(beat / 4) % bars.length]; return b[Math.floor((beat % 4) / (4 / b.length))]; };

  function seeded(seed) {
    let s = seed >>> 0;
    return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  }

  /* A motif is two bars of [beat, length, step, kind]: `step` is the wanted
   * interval from the previous note (the contour that stays recognisable as the
   * motif moves through the changes), `kind` what the note is over the chord:
   * c core tone, t tension, p scale, b blue note, u scale tone above the next
   * note and a semitone below it (together an enclosure). */
  const MOTIF = {
    call:    [[0.5, .5, 0, 'c'], [1, .5, 2, 'p'], [1.5, 1, 3, 'c'], [3, .5, -2, 'p'], [3.5, .5, -2, 'c'], [4, 1.5, -3, 't']],
    answer:  [[1, .5, 4, 'c'], [1.5, .5, 1, 'u'], [2, .5, -2, 'a'], [2.5, .5, 1, 'c'], [3.5, .5, 3, 'p'], [4, .5, 2, 't'], [4.5, .5, -2, 'p'], [5, 1, -3, 'c']],
    run:     [[0, .5, 0, 'c'], [.5, .5, 2, 'p'], [1, .5, 1, 'c'], [1.5, .5, 2, 'p'], [2, .5, 2, 't'], [2.5, .5, 2, 'p'], [3, .5, 2, 'c'], [3.5, .5, -1, 'p'], [4, .5, -2, 'c'], [4.5, .5, -2, 'p'], [5, .5, -1, 'u'], [5.5, .5, -2, 'a'], [6, 1, 1, 'c']],
    hold:    [[0, 2, 5, 't'], [2.5, .5, -2, 'p'], [3, 1, -2, 'c'], [5.5, .5, -3, 'p'], [6, 1.5, -1, 'c']],
    jab:     [[0.5, .25, 0, 'c'], [1.5, .5, 0, 'c'], [2.5, .25, 3, 't'], [3.5, .5, -3, 'c'], [5.5, .5, 2, 'b'], [6, .75, -1, 'c']],
    sweep:   [[.5, .5, -4, 'c'], [1, .5, 3, 'c'], [1.5, .5, 4, 'c'], [2, .5, 3, 'c'], [2.5, 1, 2, 't'], [4, .5, -2, 'p'], [4.5, .5, -2, 'u'], [5, .5, -2, 'a'], [5.5, 1.5, 1, 'c']],
    blues:   [[0, .5, 2, 'b'], [.5, .5, 1, 'c'], [1, 1, -4, 'c'], [2.5, .5, 3, 'b'], [3, .5, -1, 'p'], [3.5, 1.5, -3, 'c']],
    breathe: [[2, .5, 3, 't'], [2.5, .5, -2, 'p'], [3, 1.5, -2, 'c']],
  };

  // Realise `motif` from beat `at` (in quarter beats from the top of the form).
  // `from` is the register the line starts in; returns [beat, midi, length].
  function realise(bars, motif, at, from, [lo, hi], { invert = false, late = 0 } = {}) {
    const out = [];
    let prev = from;
    const pick = (want, set, root, avoid) => {
      let best = null;
      for (let d = 0; d < 12 && best === null; d++) for (const m of [want + d, want - d]) {
        if (m >= lo && m <= hi && m !== avoid && set.includes((m - root + 120) % 12)) { best = m; break; }
      }
      return best;
    };
    for (const [b, len, step, kind] of motif) {
      const beat = at + b + late, c = chordOn(bars, beat);
      let want = prev + (invert ? -step : step);
      if (want > hi - 2) want = prev - Math.abs(step) - 2;
      if (want < lo + 2) want = prev + Math.abs(step) + 2;
      const set = kind === 'c' ? c.core : kind === 't' ? c.tens : kind === 'b' ? [3, 6, 10] : c.scale;
      const m = pick(want, set, c.root, step === 0 ? null : prev);
      out.push({ beat, midi: m, len, kind });
      prev = m;
    }
    // approach notes are spelled from the note they lead into
    for (let i = out.length - 2; i >= 0; i--) {
      const next = out[i + 1].midi;
      if (out[i].kind === 'a') out[i].midi = Math.max(lo, next - 1);
      if (out[i].kind === 'u') { const c = chordOn(bars, out[i].beat); let m = next + 1; while (!c.scale.includes((m - c.root + 120) % 12)) m++; out[i].midi = Math.min(hi, m); }
    }
    return out;
  }

  /* One solo chorus: phrases [motif, two-bar slot, register, options]. */
  function chorus(bars, plan, range) {
    const notes = [];
    for (const [name, slot, from, opts] of plan) notes.push(...realise(bars, MOTIF[name], slot * 8, from, range, opts));
    return notes;
  }

  // Walking bass: root on a new chord, moving by step or chord tone, approaching the next root.
  function walker(al, rnd) {
    let prev = 34;
    const near = (pc, ref) => { let best = null; for (let m = 28; m <= 50; m++) if (m % 12 === pc && (best === null || Math.abs(m - ref) < Math.abs(best - ref))) best = m; return best; };
    return (bar, bars, i, vel = 86) => {
      const line = [];
      for (let beat = 0; beat < 4; beat++) {
        const c = chordOn(bars, i * 4 + beat), before = beat ? chordOn(bars, i * 4 + beat - 1) : null;
        const next = chordOn(bars, i * 4 + Math.floor(beat / 2) * 2 + 2 + (beat < 2 ? 0 : 0));
        let m;
        if (beat === 0 || before !== c && beat === 2) m = near(c.root, prev);
        else if (beat === 3 || (beat === 1 && next !== c)) { const target = near(chordOn(bars, i * 4 + beat + 1).root, prev); m = target + (rnd() < 0.65 ? (prev > target ? 1 : -1) : (prev > target ? 2 : 7)); }
        else {
          const up = prev < 34 ? 1 : prev > 45 ? -1 : (rnd() < 0.5 ? 1 : -1);
          m = prev + up;
          const set = beat === 2 ? c.core : c.scale;
          while (!set.includes((m - c.root + 120) % 12)) m += up;
        }
        while (m > 50) m -= 12;
        while (m < 28) m += 12;
        if (m === prev) m = m > 39 ? m - 12 : m + 12;
        line.push(m); prev = m;
        al.addBass(bar, beat, m, 0.92, vel + (beat === 0 ? 4 : 0) + Math.round(rnd() * 6 - 3));
      }
      return line;
    };
  }

  // ---- Band behaviour shared by both tunes ------------------------------------
  const COMP = [[[0.5, .65], [2.5, .75]], [[1.5, .85], [3, .55]], [[0, 1.2], [1.5, .4]], [[2.5, .5], [3.5, .5]], [[0.5, .4], [1.5, .4]], [[0, 2.5]]];
  function players(al, bars, voicings, rnd) {
    const walk = walker(al, rnd);
    // Piano comping; `answer` lists beats where the soloist breathes.
    const comp = (bar, i, { vel = 74, answer = [], sparse = false } = {}) => {
      const v = voicings(i);
      const gap = answer.find(b => b >= i * 4 && b < i * 4 + 4);
      if (gap !== undefined && !sparse) {
        al.addPf(bar, gap - i * 4, v, 0.5, vel + 8);
        al.addDrum(bar, gap - i * 4, 38, 62 + Math.round(rnd() * 16), 0.3, 'LH');
        return;
      }
      const cell = sparse ? [[0, 2.5]] : COMP[Math.floor(rnd() * COMP.length)];
      for (const [b, d] of cell) al.addPf(bar, b, v, d, vel + Math.round(rnd() * 8 - 4));
    };
    // Time keeping with its own dynamic level (0..1).
    const time = (bar, level, { top = false, bell = false, fill = false, open = null } = {}) => {
      const r = bell ? 53 : 51, v = x => Math.round(x * (0.72 + 0.32 * level));
      if (open !== null) al.drumRideBar(bar, open, bell);
      else {
        for (const [b, id, x, d] of [[0, r, 88, .85], [1, 51, 80, .42], [1.5, 51, 72, .42], [2, r, 86, .85], [3, 51, 80, .42], [3.5, 51, 74, .42]]) if (!(fill && b >= 2)) al.addDrum(bar, b, id, v(x), d);
        al.addDrum(bar, 1, 44, v(76), 0.25);
        al.addDrum(bar, 3, 44, v(78), 0.25);
        for (const b of [0, 1, 2, 3]) if (!(fill && b >= 2)) al.addDrum(bar, b, 36, v(b % 2 ? 44 : 54), 0.3);
      }
      if (top) al.addDrum(bar, 0, 49, v(104), 2.0, 'LH');
      if (fill) [[2, 38, 'LH'], [2.5, 48, 'LH'], [3, 41, 'RH'], [3.5, 38, 'LH']].forEach(([b, id, limb], k) => al.addDrum(bar, b, id, v(74 + k * 9), 0.35, limb));
      else if (open === null && !top && rnd() < 0.25 + 0.6 * level) al.addDrum(bar, [0.5, 1.5, 2.5, 3.5][Math.floor(rnd() * 4)], 38, v(50 + rnd() * 36), 0.3, 'LH');
    };
    return { walk, comp, time };
  }
  // Beats at which a solo line leaves room (a rest of a beat and a half or more).
  const breaths = line => line.slice(1).flatMap((n, i) => (n.beat - (line[i].beat + line[i].len) >= 1.5 ? [Math.ceil((line[i].beat + line[i].len) * 2) / 2 + 0.5] : []));

  const SHELL = { maj: [4, 11], min: [3, 10], dom: [4, 10], alt: [4, 10], hdim: [3, 10], dim: [3, 9], sus: [5, 10] };
  const shell = c => SHELL[Object.keys(QUALITY).find(k => QUALITY[k].core === c.core)].map(x => { let m = 52; while (m % 12 !== (c.root + x) % 12) m++; return m; });

  // Four bars of drums alone: each one a different idea, same hands as the kit is laid out for.
  const BREAKS = [
    [[0, 38, 'LH'], [.5, 38, 'LH'], [1.5, 48, 'LH'], [2, 41, 'RH'], [3, 38, 'LH'], [3.5, 41, 'RH']],
    [[0, 48, 'LH'], [0.5, 41, 'RH'], [1, 38, 'LH'], [1.5, 53, 'RH'], [2, 48, 'LH'], [2.5, 41, 'RH'], [3, 38, 'LH'], [3.5, 42, 'RH']],
    [[0, 38, 'LH'], [.75, 38, 'LH'], [1.5, 48, 'LH'], [2.25, 41, 'RH'], [3, 46, 'RH'], [3.5, 38, 'LH']],
    [[0, 41, 'RH'], [1 / 3, 38, 'LH'], [2 / 3, 48, 'LH'], [1, 41, 'RH'], [1.5, 38, 'LH'], [2, 48, 'LH'], [2.5, 48, 'LH'], [3, 41, 'RH'], [3.5, 38, 'LH']],
  ];
  function drumBreak(al, bar, four) {
    for (let k = 0; k < 4; k++) {
      for (const [b, id, limb] of BREAKS[(four + k) % BREAKS.length]) al.addDrum(bar + k, b, id, 80 + k * 6 + (b % 1 === 0 ? 8 : 0), 0.35, limb);
      for (const b of k % 2 ? [0, 2.75] : [0, 2]) al.addDrum(bar + k, b, 36, 90, 0.35, 'RF');
      al.addDrum(bar + k, 1, 44, 80, 0.25, 'LF'); al.addDrum(bar + k, 3, 44, 82, 0.25, 'LF');
    }
  }

  // ---- 1. Blue Lantern (B♭ blues, 128 BPM) ------------------------------------
  // Intro · head twice · 3 sax choruses · 2 piano choruses · bass chorus ·
  // trading fours · head out · coda.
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

  const blBars = chart('Bb:dom|Eb:dom|Bb:dom|Bb:dom|Eb:dom|E:dim|Bb:dom|G:alt|C:min|F:dom|Bb:dom G:alt|C:min F:dom');
  const blRnd = seeded(1281), blBand = players(bl, blBars, i => blVoicings12[i], blRnd);

  // The head melody (original blues motif).
  const blMelody = (c0, final) => {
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
    } else {
      bl.addSax(c0 + 11, 1.5, 'F4', 0.5); bl.addSax(c0 + 11, 2.5, 'G4', 0.5); bl.addSax(c0 + 11, 3.0, 'A4', 0.8);
    }
  };
  const blHead = (c0, level) => {
    blWalk12(c0);
    for (let i = 0; i < 12; i++) {
      bl.addPf(c0 + i, 1.5, blVoicings12[i], 0.85, 74);
      bl.addPf(c0 + i, 3.0, blVoicings12[i], 0.55, 70);
      blBand.time(c0 + i, level, { top: i === 0, fill: i === 11 });
    }
    blMelody(c0, false);
  };
  const blSax = (c0, plan, level, bell = false) => {
    const line = chorus(blBars, plan, [55, 80]);
    for (const n of line) bl.addSax(c0, n.beat, n.midi, n.len, Math.round(80 + 16 * level + (n.beat % 2 === 0 ? 4 : 0)));
    const gaps = breaths(line);
    for (let i = 0; i < 12; i++) {
      blBand.walk(c0 + i, blBars, i);
      blBand.comp(c0 + i, i, { vel: Math.round(66 + 16 * level), answer: gaps });
      blBand.time(c0 + i, level, { top: i === 0, bell: bell && i < 8, fill: i === 11, open: i === 7 ? 1.5 : null });
    }
  };
  const blPiano = (c0, plan, level) => {
    for (const n of chorus(blBars, plan, [62, 86])) bl.addPf(c0, n.beat, [n.midi], n.len, Math.round(82 + 14 * level));
    for (let i = 0; i < 12; i++) {
      blBand.walk(c0 + i, blBars, i);
      for (const b of i % 2 ? [1.5] : [0, 2.5]) bl.addPf(c0 + i, b, shell(chordOn(blBars, i * 4 + b)), 0.6, 62);
      blBand.time(c0 + i, level, { top: i === 0, fill: i === 11 });
    }
  };

  // Intro (4 bars): piano and bass set the blues up.
  for (let i = 0; i < 4; i++) {
    blBand.walk(i, blBars, i + 8, 80);
    bl.addPf(i, 0, blVoicings12[i + 8], 1.5, 66); bl.addPf(i, 2.5, blVoicings12[i + 8], 0.8, 70);
    bl.addDrum(i, 1, 44, 66, 0.25); bl.addDrum(i, 3, 44, 68, 0.25);
    for (const b of [0, 1, 1.5, 2, 3, 3.5]) bl.addDrum(i, b, 51, 52 + i * 8, 0.42);
  }
  blHead(4, 0.45);
  blHead(16, 0.6);
  // Sax: state the idea low, develop it, then take it to the top.
  blSax(28, [['call', 0, 65], ['call', 1, 68], ['blues', 2, 70], ['answer', 3, 67], ['breathe', 4, 72], ['hold', 5, 65]], 0.35);
  blSax(40, [['answer', 0, 68], ['run', 1, 65], ['call', 2, 72, { late: 0.5 }], ['sweep', 3, 70], ['jab', 4, 74], ['run', 5, 72, { invert: true }]], 0.65);
  blSax(52, [['jab', 0, 75], ['sweep', 1, 70], ['run', 2, 68], ['hold', 3, 74], ['run', 4, 72], ['blues', 5, 70]], 0.95, true);
  // Piano takes its motif from where the sax left off.
  blPiano(64, [['blues', 0, 74], ['call', 1, 70], ['answer', 2, 72], ['breathe', 3, 76], ['call', 4, 74, { invert: true }], ['hold', 5, 72]], 0.4);
  blPiano(76, [['run', 0, 68], ['sweep', 1, 76], ['jab', 2, 79], ['run', 3, 72], ['answer', 4, 77], ['blues', 5, 74]], 0.75);
  // Bass chorus: the band thins out to the hi-hat.
  for (const n of chorus(blBars, [['call', 0, 40], ['blues', 1, 43], ['answer', 2, 38], ['run', 3, 36], ['breathe', 4, 43], ['hold', 5, 41]], [29, 52])) bl.addBass(88, n.beat, n.midi, n.len * 0.95, 94);
  for (let i = 0; i < 12; i++) {
    blBand.comp(88 + i, i, { vel: 56, sparse: true });
    bl.addDrum(88 + i, 1, 44, 66, 0.25); bl.addDrum(88 + i, 3, 44, 68, 0.25);
    if (i % 4 === 3) bl.addDrum(88 + i, 3.5, 38, 52, 0.3, 'LH');
  }
  // Trading fours: sax, drums, piano.
  const fourSax = chorus(blBars, [['run', 0, 70], ['jab', 1, 74]], [55, 80]);
  for (const n of fourSax) bl.addSax(100, n.beat, n.midi, n.len, 94);
  drumBreak(bl, 104, 0);
  for (const n of realise(blBars, MOTIF.sweep, 32, 74, [62, 86])) bl.addPf(100, n.beat, [n.midi], n.len, 94);
  for (const n of realise(blBars, MOTIF.answer, 40, 76, [62, 86])) bl.addPf(100, n.beat, [n.midi], n.len, 94);
  for (const i of [0, 1, 2, 3, 8, 9, 10, 11]) {
    blBand.walk(100 + i, blBars, i);
    blBand.comp(100 + i, i, { vel: 74 });
    blBand.time(100 + i, 0.8, { top: i === 0 || i === 8, fill: i === 11 });
  }
  blHead(112, 0.7);
  // Coda (4 bars): the last phrase twice more, then the button.
  for (let i = 0; i < 3; i++) {
    const at = 124 + i;
    blBand.walk(at, blBars, i === 2 ? 11 : 9, 88);
    bl.addPf(at, 1.5, blVoicings12[i === 2 ? 11 : 9], 0.85, 76);
    blBand.time(at, 0.7 - i * 0.1, {});
  }
  bl.addSax(124, 0, 'Bb4', 2.0); bl.addSax(125, 0, 'Bb4', 2.0); bl.addSax(126, 0, 'F5', 0.5); bl.addSax(126, 0.5, 'D5', 0.5); bl.addSax(126, 1.0, 'Bb4', 2.5);
  bl.addSax(127, 1.0, 'D5', 2.4, 100);
  bl.addPf(127, 1.0, ['D4', 'Ab4', 'C5', 'F5', 'Bb5'], 2.5, 94);
  bl.addBass(127, 1.0, 'Bb1', 2.5, 96);
  bl.addDrum(127, 1.0, 49, 108, 2.4, 'LH'); bl.addDrum(127, 1.0, 53, 102, 2.0, 'RH');
  bl.addDrum(127, 1.0, 36, 104, 0.5, 'RF'); bl.addDrum(127, 1.0, 44, 84, 0.3, 'LF');

  const blueLantern = buildQuartet({
    id: 'blue-lantern',
    title: 'Blue Lantern',
    composer: 'Fnesemu Jazz Quartet',
    opus: '12-Bar Blues in B♭ · head, solos, trading fours · 128 BPM',
    bpm: 128,
    fifths: -2,
    chords: [[0, 4, blBars.slice(8)], [4, 124, blBars], [124, 128, [blBars[9], blBars[9], blBars[11], blBars[0]]]],
    solos: [[28, 64, 0], [64, 88, 1], [88, 100, 2]],
  }, bl.finalize(128));

  // ---- 2. After the Last Train (F major, 32-bar AABA, 152 BPM) ----------------
  // Intro · head · sax chorus · piano chorus · trading fours · head out · coda.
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
  const trainB = (b0) => {
  al.addSax(b0 + 0, 0, 'E5', 1.5); al.addSax(b0 + 0, 2.0, 'G5', 1.5);
  al.addSax(b0 + 1, 0.5, 'F#5', 0.5); al.addSax(b0 + 1, 1.5, 'D5', 0.5); al.addSax(b0 + 1, 2.0, 'A4', 1.5);
  al.addSax(b0 + 2, 0, 'Bb4', 1.5); al.addSax(b0 + 2, 2.0, 'D5', 1.5);
  al.addSax(b0 + 3, 0.5, 'E5', 0.5); al.addSax(b0 + 3, 1.5, 'C5', 0.5); al.addSax(b0 + 3, 2.0, 'G4', 1.5);
  al.addSax(b0 + 4, 0, 'E5', 1.0); al.addSax(b0 + 4, 1.5, 'F#5', 0.5); al.addSax(b0 + 4, 2.0, 'A5', 1.5);
  al.addSax(b0 + 5, 0, 'G5', 1.0); al.addSax(b0 + 5, 1.5, 'E5', 0.5); al.addSax(b0 + 5, 2.0, 'C5', 1.5);
  al.addSax(b0 + 6, 0.5, 'D5', 0.5); al.addSax(b0 + 6, 1.5, 'C5', 0.5); al.addSax(b0 + 6, 2.0, 'A4', 1.5);
  al.addSax(b0 + 7, 0, 'G4', 2.0); al.addSax(b0 + 7, 2.5, 'C5', 1.0);

  };
  const trA = 'F:maj|G:dom|D:min|C:dom|Bb:maj|Bb:min Eb:dom|F:maj D:min|G:min C:dom';
  const trB = 'A:min|D:dom|G:min|C:dom|A:min D:dom|G:min C:dom|C:sus|C:dom';
  const alBars = chart([trA, trA, trB, trA].join('|'));
  const voicing = i => (i >= 16 && i < 24 ? fBridge8[i - 16] : fChords8[i % 8]);
  const alRnd = seeded(1522), alBand = players(al, alBars, voicing, alRnd);

  const alHead = (c0, level) => {
    walkF_A(c0); walkF_A(c0 + 8); walkF_B(c0 + 16); walkF_A(c0 + 24);
    for (let i = 0; i < 32; i++) {
      al.addPf(c0 + i, 0.5, voicing(i), 0.65, 74);
      al.addPf(c0 + i, 2.5, voicing(i), 0.75, 78);
      alBand.time(c0 + i, level, { top: i % 8 === 0 && i !== 8, bell: i >= 16 && i < 24, fill: i % 8 === 7, open: i === 11 || i === 27 ? 1.5 : null });
    }
    trainA(c0); trainA(c0 + 8); trainB(c0 + 16); trainA(c0 + 24);
  };

  // Intro (4 bars): a pedal on C under the piano.
  for (let i = 0; i < 4; i++) {
    for (let b = 0; b < 4; b++) al.addBass(i, b, b === 3 && i === 3 ? 'E1' : 'C2', 0.92, 80);
    al.addPf(i, 0, fChords8[i % 2 ? 7 : 6], 1.6, 68); al.addPf(i, 2.5, fChords8[i % 2 ? 7 : 6], 0.8, 72);
    alBand.time(i, 0.2 + i * 0.1, { fill: i === 3 });
  }
  alHead(4, 0.55);

  // Sax chorus: two-bar slots 0..15 (A 0-3, A 4-7, bridge 8-11, A 12-15).
  const saxLine = chorus(alBars, [
    ['call', 0, 67], ['call', 1, 70], ['breathe', 2, 72], ['answer', 3, 65],
    ['call', 4, 69, { late: 0.5 }], ['run', 5, 66], ['sweep', 6, 70], ['hold', 7, 72],
    ['run', 8, 68], ['jab', 9, 74], ['run', 10, 72, { invert: true }], ['answer', 11, 76],
    ['sweep', 12, 70], ['run', 13, 72], ['blues', 14, 74], ['hold', 15, 67],
  ], [55, 80]);
  for (const n of saxLine) al.addSax(36, n.beat, n.midi, n.len, Math.round(82 + 14 * Math.sin(Math.PI * n.beat / 128) + (n.beat % 2 === 0 ? 3 : 0)));
  const alGaps = breaths(saxLine);
  for (let i = 0; i < 32; i++) {
    alBand.walk(36 + i, alBars, i);
    alBand.comp(36 + i, i, { vel: 74, answer: alGaps });
    alBand.time(36 + i, 0.3 + 0.7 * Math.sin(Math.PI * i / 40), { top: i % 8 === 0, bell: i >= 16 && i < 24, fill: i % 8 === 7 });
  }
  // Piano chorus, with left-hand shells under the line.
  for (const n of chorus(alBars, [
    ['hold', 0, 74], ['breathe', 1, 76], ['call', 2, 72], ['call', 3, 75],
    ['answer', 4, 70], ['sweep', 5, 74], ['run', 6, 68], ['breathe', 7, 76],
    ['jab', 8, 77], ['run', 9, 72], ['answer', 10, 79], ['run', 11, 80, { invert: true }],
    ['call', 12, 74, { invert: true }], ['sweep', 13, 72], ['run', 14, 70], ['hold', 15, 72],
  ], [62, 86])) al.addPf(68, n.beat, [n.midi], n.len, Math.round(84 + 12 * Math.sin(Math.PI * n.beat / 128)));
  for (let i = 0; i < 32; i++) {
    alBand.walk(68 + i, alBars, i);
    for (const b of i % 2 ? [1.5] : [0, 2.5]) al.addPf(68 + i, b, shell(chordOn(alBars, i * 4 + b)), 0.6, 62);
    alBand.time(68 + i, 0.35 + 0.5 * i / 32, { top: i % 16 === 0, fill: i % 8 === 7 });
  }
  // Trading fours: sax, drums, piano, drums, twice over the form.
  const trade = (name, slot, from, range) => realise(alBars, MOTIF[name], slot * 8, from, range);
  for (const [block, who] of [[0, 'sax'], [2, 'pf'], [4, 'sax'], [6, 'pf']]) {
    const slot = block * 2, sax = who === 'sax', range = sax ? [55, 80] : [62, 86];
    const line = [...trade(block < 4 ? 'run' : 'sweep', slot, sax ? 70 : 74, range), ...trade(block < 4 ? 'jab' : 'run', slot + 1, sax ? 74 : 78, range)];
    for (const n of line) { if (sax) al.addSax(100, n.beat, n.midi, n.len, 96); else al.addPf(100, n.beat, [n.midi], n.len, 96); }
    for (let k = 0; k < 4; k++) {
      const i = block * 4 + k;
      alBand.walk(100 + i, alBars, i);
      alBand.comp(100 + i, i, { vel: 76 });
      alBand.time(100 + i, 0.8, { top: k === 0, bell: block >= 4 });
    }
  }
  for (const block of [1, 3, 5, 7]) drumBreak(al, 100 + block * 4, (block - 1) / 2);

  alHead(132, 0.8);
  // Coda (4 bars): turnaround twice, then the button.
  al.walk(164, ['A1', 'D2', 'G1', 'C2']); al.walk(165, ['A1', 'D2', 'G1', 'C2']); al.walk(166, ['G1', 'Bb1', 'C2', 'E2']);
  for (let i = 0; i < 3; i++) {
    al.addPf(164 + i, 0.5, fChords8[i === 2 ? 7 : 6], 0.65, 78); al.addPf(164 + i, 2.5, fChords8[7], 0.75, 82);
    alBand.time(164 + i, 0.8 - i * 0.15, { fill: i === 2 });
  }
  al.addSax(164, 0, 'A4', 1.5); al.addSax(164, 2.0, 'G4', 1.5); al.addSax(165, 0, 'A4', 1.5); al.addSax(165, 2.0, 'G4', 1.5); al.addSax(166, 1.5, 'A4', 0.5); al.addSax(166, 2.5, 'C5', 1.0);
  al.addSax(167, 1.0, 'F5', 2.4, 102);
  al.addPf(167, 1.0, ['E4', 'A4', 'C5', 'G5', 'A5'], 2.4, 96);
  al.addBass(167, 1.0, 'F1', 2.4, 98);
  al.addDrum(167, 0, 51, 90, 0.85, 'RH');
  al.addDrum(167, 0, 36, 88, 0.35, 'RF');
  al.addDrum(167, 1.0, 49, 110, 2.4, 'LH');
  al.addDrum(167, 1.0, 53, 104, 2.0, 'RH');
  al.addDrum(167, 1.0, 36, 108, 0.5, 'RF');
  al.addDrum(167, 1.0, 44, 84, 0.3, 'LF');

  const afterTheLastTrain = buildQuartet({
    id: 'after-the-last-train',
    title: 'After the Last Train',
    composer: 'Fnesemu Jazz Quartet',
    opus: '32-Bar AABA in F · head, solos, trading fours · 152 BPM',
    bpm: 152,
    fifths: -1,
    chords: [[0, 4, chart('F:maj|C:dom')], [4, 36, alBars], [36, 68, alBars], [68, 100, alBars], [100, 132, alBars], [132, 164, alBars], [164, 168, [alBars[6], alBars[6], chart('G:min C:dom')[0], alBars[0]]]],
    solos: [[36, 68, 0], [68, 100, 1]],
  }, al.finalize(168));

  // ---- 3. Snow on the Platform (E♭ major ballad, AABA, 64 BPM) ----------------
  // Intro · head (bass in two, brush-soft time) · piano half chorus (AA) ·
  // sax returns at the bridge and last A · two-bar ending.
  const sn = makeTracks(64, 0.62);
  const snA = 'Eb:maj|C:min|F:min|Bb:dom|G:min C:alt|F:min Bb:dom';
  const snA1 = chart(`${snA}|Eb:maj C:min|F:min Bb:dom`);
  const snA2 = chart(`${snA}|Eb:maj|Eb:maj`);
  const snB = chart('Ab:maj|Db:dom|G:min|C:alt|F:min|Ab:min|Bb:sus|Bb:alt');
  // rootless voicings by chord name
  const snVoicing = {
    'Eb:maj': ['G3', 'Bb3', 'D4', 'F4'], 'C:min': ['Bb3', 'D4', 'Eb4', 'G4'], 'F:min': ['Ab3', 'C4', 'Eb4', 'G4'],
    'Bb:dom': ['Ab3', 'C4', 'D4', 'G4'], 'G:min': ['F3', 'A3', 'Bb3', 'D4'], 'C:alt': ['E3', 'Ab3', 'Bb3', 'Eb4'],
    'Ab:maj': ['G3', 'Bb3', 'C4', 'Eb4'], 'Db:dom': ['F3', 'Ab3', 'B3', 'Eb4'], 'Ab:min': ['Gb3', 'Bb3', 'B3', 'Eb4'],
    'Bb:sus': ['Ab3', 'C4', 'Eb4', 'F4'], 'Bb:alt': ['Ab3', 'B3', 'D4', 'Gb4'],
  };
  const snLow = c => { let m = 31; while (m % 12 !== c.root) m++; return m; };

  // Half-note bass in two, with a soft pickup now and then.
  const snBass = (bar, c1, c2, next, pickup) => {
    const a = snLow(c1);
    const fifth = a + 7 <= 48 ? a + 7 : a - 5;
    const b = c2 === c1 ? fifth : snLow(c2);
    sn.addBass(bar, 0, a, 1.9, 80);
    sn.addBass(bar, 2, b, pickup ? 1.55 : 1.9, 74);
    if (pickup) sn.addBass(bar, 11 / 3, snLow(next) + 1, 0.3, 62);
  };
  // Brushes stand-in: feather-light taps on 2 and 4, quiet ride, hat foot.
  const snTime = (bar, level, top = false) => {
    const v = x => Math.round(x * level);
    sn.addDrum(bar, 0, top ? 49 : 51, v(top ? 58 : 50), top ? 2.5 : 1.2, top ? 'LH' : 'RH');
    sn.addDrum(bar, 2, 51, v(44), 1.2);
    if (bar % 2) sn.addDrum(bar, 3 + 2 / 3, 51, v(34), 0.3);
    for (const b of [1, 3]) { sn.addDrum(bar, b, 38, v(38), 0.6, 'LH'); sn.addDrum(bar, b, 44, v(50), 0.25); }
    if (bar % 4 === 3) sn.addDrum(bar, 3 + 2 / 3, 38, v(32), 0.3, 'LH');
    sn.addDrum(bar, 0, 36, v(40), 0.4);
  };
  const snBand = (start, bars, level, { comp = true } = {}) => {
    bars.forEach((bar, i) => {
      const c1 = bar[0], c2 = bar[bar.length - 1], next = bars[(i + 1) % bars.length][0];
      snBass(start + i, c1, c2, next, i % 2 === 1);
      snTime(start + i, level, i % 8 === 0);
      if (!comp) return;
      if (c1.name !== c2.name) {
        sn.addPf(start + i, 0, snVoicing[c1.name], 1.8, Math.round(62 * level));
        sn.addPf(start + i, 2, snVoicing[c2.name], 1.8, Math.round(58 * level));
      } else if (i % 2) {
        sn.addPf(start + i, 0, snVoicing[c1.name], 1.4, Math.round(60 * level));
        sn.addPf(start + i, 2 + 2 / 3, snVoicing[c1.name], 1.1, Math.round(52 * level));
      } else sn.addPf(start + i, 0, snVoicing[c1.name], 3.6, Math.round(62 * level));
    });
  };

  // Melody: [beat within the eight bars, pitch, beats]. Late entries and long tails.
  const snTheme = [
    [0.5, 'G4', 0.5], [1, 'Bb4', 0.66], [1 + 2 / 3, 'D5', 2.2],
    [5, 'C5', 1], [6, 'Bb4', 1.8],
    [8 + 2 / 3, 'Ab4', 0.33], [9, 'C5', 1], [10, 'Eb5', 1.66], [11 + 2 / 3, 'D5', 0.33],
    [12, 'C5', 0.66], [12 + 2 / 3, 'Bb4', 2.6],
    [17, 'Bb4', 1], [18, 'Db5', 0.66], [18 + 2 / 3, 'C5', 1.8],
    [21, 'Ab4', 1], [22, 'F4', 0.66], [22 + 2 / 3, 'G4', 1.33],
  ];
  const snTurn = [[24.5, 'Bb4', 1.5], [26, 'Eb4', 1.33], [28 + 2 / 3, 'F4', 0.33], [29, 'Ab4', 1], [30, 'D4', 1.5]];
  const snHome = [[24.5, 'F4', 0.5], [25, 'Eb4', 5]];
  const snBridge = [
    [1, 'C5', 1], [2, 'Eb5', 0.66], [2 + 2 / 3, 'G5', 2.3], [5.5, 'F5', 0.5], [6, 'Eb5', 1.5],
    [8.5, 'D5', 0.5], [9, 'Bb4', 2], [12, 'Db5', 1], [13, 'E5', 1], [14, 'Eb5', 1.8],
    [17, 'C5', 0.66], [17 + 2 / 3, 'Eb5', 0.33], [18, 'G5', 1.8], [21, 'Eb5', 1], [22, 'B4', 1.8],
    [24 + 2 / 3, 'C5', 0.33], [25, 'Eb5', 2.6], [29, 'D5', 1], [30, 'B4', 0.66], [30 + 2 / 3, 'Bb4', 1.2],
  ];
  const snSing = (start, line, vel) => { for (const [b, p, d] of line) sn.addSax(start, b, p, d, vel + (d >= 1.8 ? 6 : 0)); };

  // Intro: the last line of the form, piano alone over bass and time.
  snBand(0, snA2.slice(4), 0.85);
  // Head: A A B A.
  snBand(4, snA1, 0.9); snSing(4, [...snTheme, ...snTurn], 72);
  snBand(12, snA2, 0.95); snSing(12, [...snTheme, ...snHome], 76);
  snBand(20, snB, 1.05); snSing(20, snBridge, 82);
  snBand(28, snA2, 0.92); snSing(28, [...snTheme, ...snHome], 72);
  // Piano half chorus (AA): single line over laid-back left-hand shells.
  const snSoloBars = [...snA1, ...snA2];
  const snPlan = [['breathe', 0, 70], ['call', 1, 72], ['hold', 2, 74], ['blues', 3, 76], ['call', 4, 72, { invert: true }], ['answer', 5, 70], ['breathe', 6, 76], ['hold', 7, 70]];
  // A ballad line settles on the chord: strong-beat notes move to the nearest chord tone.
  const snSettle = n => {
    if (n.beat % 2 || (n.kind === 't' && n.len >= 1.5)) return n.midi; // long colour tones stay
    const c = chordOn(snSoloBars, n.beat);
    return [0, 1, -1, 2, -2, 3, -3].map(d => n.midi + d).find(m => m >= 65 && m <= 84 && c.core.includes((m - c.root + 120) % 12));
  };
  for (const n of chorus(snSoloBars, snPlan, [65, 84])) sn.addPf(36, n.beat, [snSettle(n)], n.len, 76 + (n.beat % 2 === 0 ? 4 : 0));
  snBand(36, snSoloBars, 0.9, { comp: false });
  snSoloBars.forEach((bar, i) => bar.forEach((c, j) => sn.addPf(36 + i, j * 2 + 1 / 3, shell(c), bar.length > 1 ? 1.5 : 3.2, 52)));
  // Sax returns at the bridge and takes the last A home.
  snBand(52, snB, 1.0); snSing(52, snBridge.map(([b, p, d]) => [b, p, d]), 80);
  snBand(60, snA2, 0.88); snSing(60, [...snTheme, ...snHome], 70);
  // Ending: the opening figure once more, then one long chord.
  snBass(68, snB[6][0], snB[7][0], snA2[0][0], false);
  snTime(68, 0.8);
  sn.addPf(68, 0, snVoicing['Bb:sus'], 1.8, 56); sn.addPf(68, 2, snVoicing['Bb:alt'], 1.8, 52);
  sn.addSax(68, 0.5, 'G4', 0.5, 66); sn.addSax(68, 1, 'Bb4', 0.66, 66); sn.addSax(68, 1 + 2 / 3, 'C5', 2.2, 68);
  sn.addSax(69, 0, 'D5', 4.2, 70);
  sn.addPf(69, 0, ['G3', 'Bb3', 'D4', 'F4', 'Bb4'], 4.2, 58);
  sn.addBass(69, 0, 'Eb2', 4.2, 72);
  sn.addDrum(69, 0, 49, 52, 4, 'LH'); sn.addDrum(69, 0, 36, 40, 0.5, 'RF');

  const snowOnThePlatform = buildQuartet({
    id: 'snow-on-the-platform',
    title: 'Snow on the Platform',
    composer: 'Fnesemu Jazz Quartet',
    opus: 'Slow ballad in E♭ · head, piano half chorus, sax returns · 64 BPM',
    bpm: 64,
    fifths: -3,
    chords: [[0, 4, snA2.slice(4)], [4, 12, snA1], [12, 20, snA2], [20, 28, snB], [28, 36, snA2], [36, 52, snSoloBars], [52, 60, snB], [60, 68, snA2], [68, 69, [snB[6]]], [69, 70, [snA2[6]]]],
    solos: [[36, 52, 1]],
  }, sn.finalize(70));

  // ==== The fast set ===========================================================
  // Five up-tempo originals. Heads, changes and the rhythm section are written
  // here; the solo lines come from tools/band/improvise.cjs, which has
  // Impro-Visor (GPL, not shipped) improvise over these changes and keeps the
  // best of many takes. Notes are "at:midi:length" in twelfths of a beat.
  const SOLOS = /*SOLOS*/{
    "dash-sax": "0:69:18 18:65:6 24:67:2 30:65:6 36:67:6 42:63:6 48:67:6 54:63:6 60:67:6 66:63:6 72:69:6 78:60:6 84:63:6 90:60:6 96:64:4 104:62:16 144:60:6 150:62:6 156:63:6 162:67:6 168:69:18 186:65:12 198:68:12 210:70:6 216:68:6 222:66:6 228:64:6 234:63:18 312:71:18 330:75:6 336:69:6 342:67:6 348:63:36 414:61:6 420:63:4 428:67:4 438:55:6 444:58:4 452:63:4 460:63:4 480:69:18 498:67:6 504:65:6 510:67:6 516:70:6 522:71:6 528:72:6 534:69:6 540:65:6 546:63:6 552:67:6 558:69:6 564:73:6 570:77:6 576:70:18 594:72:6 600:74:18 618:73:6 624:75:6 630:79:6 636:70:6 642:74:6 648:72:6 654:70:3 660:64:6 666:63:6 708:65:6 714:63:6 720:62:6 726:58:3 732:65:6 738:62:6 744:65:18 762:69:3 774:66:3 780:60:6 786:58:6 792:60:18 810:62:3 816:67:6 822:68:6 828:66:6 834:62:6 840:60:12 852:57:12 864:55:12 876:65:4 884:66:4 894:64:6 936:71:18 954:74:6 960:72:4 968:79:4 978:78:6 984:70:6 990:72:6 1008:76:6 1014:72:6 1020:67:6 1026:64:6 1032:69:6 1038:67:18 1056:69:2 1062:65:6 1068:69:6 1074:65:6 1080:69:18 1098:65:18 1134:60:6 1140:62:4 1148:65:4 1170:64:6 1176:65:6 1182:63:18 1200:69:12 1212:63:6 1218:67:6 1278:63:6 1284:65:6 1290:63:6 1296:58:6 1302:63:6 1308:67:6 1314:63:6 1320:65:6 1326:60:6 1332:57:6 1338:65:6 1344:62:6 1350:58:6 1356:56:6 1362:65:6 1368:70:6 1374:72:6 1380:77:6 1386:74:12 1398:70:6 1404:74:2 1410:70:6 1416:73:18 1434:70:6 1440:72:6 1446:67:6 1452:63:6 1458:60:6 1464:66:6 1470:65:6 1476:62:6 1482:61:6 1518:57:6 1524:60:6 1530:58:6 1536:62:18 1554:65:3 1560:73:6 1566:70:6 1602:70:6 1608:75:18 1626:78:6 1632:77:6 1638:74:6 1644:72:6 1650:69:6 1656:74:12 1668:73:6 1674:71:6 1680:75:6 1686:72:6 1692:70:6 1698:71:6 1704:72:12 1716:69:4 1724:69:4 1734:65:6 1740:62:12 1788:58:6 1794:55:6 1800:64:4 1808:70:4 1818:69:6 1824:68:6 1830:69:6 1836:72:6 1842:73:6 1848:74:6 1854:71:6 1860:73:6 1866:71:6 1872:72:6 1878:67:6 1884:63:6 1890:58:6 1896:62:6 1902:60:18 1944:56:4 1952:60:4 1962:55:6 1968:57:6 1974:55:6 1980:63:6 1986:60:6 1992:63:18 2010:64:6 2016:62:6 2022:59:6 2028:65:6 2034:60:6 2040:64:6 2046:65:6 2052:67:6 2058:68:6 2064:72:18 2082:70:6 2088:72:2 2094:69:6 2100:72:6 2106:69:6 2112:68:6 2118:65:6 2124:63:12 2136:68:12 2208:72:6 2214:77:6 2220:74:6 2226:75:6 2232:76:6 2238:72:6 2244:69:6 2250:67:6 2256:69:6 2262:65:6 2268:62:6 2274:57:6 2280:65:6 2286:62:6 2292:60:6 2298:58:6 2310:59:6 2316:66:6 2322:60:6 2328:65:6 2334:66:6 2340:69:6 2346:70:6 2352:69:6 2358:72:6 2364:74:6 2370:76:6 2376:78:6 2382:74:6 2388:75:6 2394:74:6 2400:79:6 2406:77:6 2412:74:6 2418:75:6 2424:77:12 2436:74:4 2444:74:4 2454:71:6 2460:69:12 2472:74:12 2526:70:6 2532:73:6 2538:72:6 2544:73:4 2552:77:4 2562:73:6 2568:76:6 2574:79:6 2580:70:6 2586:72:6 2592:75:12 2658:71:6 2664:73:6 2670:75:6 2676:78:6 2682:69:6 2688:69:6 2694:65:6 2700:69:6 2706:65:6 2712:70:6 2718:63:6 2724:65:6 2730:63:6 2736:65:6 2742:62:6 2748:63:4 2756:70:4 2766:69:6 2772:65:6 2778:63:6 2784:65:4 2792:68:4 2802:65:6 2808:67:6 2814:70:6 2820:71:6 2826:75:6 2832:79:12 2880:74:6 2886:77:6 2892:80:6 2898:77:6 2904:80:6 2910:77:6 2916:74:6 2922:70:6 2928:74:6 2934:70:18 2976:69:6 2982:67:6 2988:63:6 2994:62:6 3000:60:4 3008:65:4 3018:67:6 3024:72:6 3030:70:6 3036:69:6 3042:65:6 3048:69:6 3054:66:3 3060:62:12",
    "dash-piano": "0:77:6 6:74:6 12:70:6 18:68:6 24:71:12 48:72:6 54:74:6 60:79:6 66:83:6 72:86:6 78:75:6 84:77:6 90:81:6 126:83:6 132:77:6 138:82:3 150:75:6 156:79:4 164:84:4 172:78:4 180:81:12 192:80:6 198:82:6 204:86:6 210:77:6 216:74:6 222:70:6 228:74:6 234:70:6 240:69:6 246:67:6 252:70:12 336:67:6 342:75:6 360:75:12 384:70:6 396:76:6 402:74:6 414:73:6 420:75:6 426:73:6 438:74:6 444:72:12 528:69:6 588:70:6 594:74:6 600:70:6 606:68:6 612:65:6 618:75:6 624:79:6 630:69:6 636:73:6 642:77:6 648:76:6 654:75:6 660:73:6 672:75:6 678:77:6 684:79:6 690:81:3 696:84:6 708:81:4 716:75:4 726:79:6 732:82:6 738:86:6 744:88:6 750:86:6 756:82:6 762:79:6 768:78:6 774:70:6 780:73:6 786:76:6 792:74:6 798:70:6 804:69:6 816:68:4 828:74:12 882:77:12 900:80:6 906:83:6 912:79:12 930:77:6 936:80:6 942:83:6 948:85:6 954:83:6 960:80:6 966:79:6 972:82:12 1014:76:6 1020:79:4 1028:84:4 1036:80:4 1044:79:12 1056:77:6 1062:75:6 1068:74:6 1074:72:6 1080:69:6 1086:72:6 1092:75:6 1098:77:6 1104:75:12 1116:80:12 1128:87:18 1146:81:6 1152:79:6 1170:76:6 1176:77:6 1206:67:6 1212:70:4 1220:79:4 1228:74:4 1236:75:12 1248:77:6 1254:76:6 1266:74:6 1278:73:6 1284:71:6 1290:70:6 1296:67:6 1302:70:6 1308:72:6 1314:75:6 1320:79:6 1326:75:6 1332:77:6 1338:74:6 1344:80:6 1350:76:6 1356:77:6 1362:80:6 1368:83:6 1374:86:6 1380:88:6 1392:87:6 1398:86:6 1404:79:12 1458:75:6 1464:77:6 1470:79:6 1476:80:6 1482:79:6 1488:77:6 1494:74:6 1500:72:6 1506:71:6 1512:69:6 1518:65:6 1524:64:6 1530:74:6",
    "dash-four-0": "0:69:12 12:70:6 18:65:6 24:67:18 42:65:6 48:67:6 54:65:6 60:67:4 68:72:4 78:69:6 84:65:6 90:63:6 96:64:6 102:62:6 108:59:6 114:57:18 168:63:6 174:66:6 180:69:6 186:72:6",
    "dash-four-1": "0:74:6 6:72:6 12:70:6 18:72:6 24:71:4 32:78:4 42:84:6 48:86:6 54:83:6 60:84:6 66:86:6 72:87:6 78:77:6 84:78:6 90:81:6 126:83:6 132:87:12 162:81:6 174:81:6 186:81:6",
    "dash-four-2": "24:69:4 32:73:4 42:68:6 48:69:18 66:66:6 72:69:18 90:66:6 96:70:6 102:67:6 108:65:6 114:62:6 120:65:6 126:67:6 132:71:6 138:73:6 144:71:6 150:73:6 156:74:6 162:77:6 168:79:18 186:74:6",
    "dash-four-3": "0:74:6 6:71:6 12:69:6 18:70:6 24:71:4 32:77:4 42:83:6 48:84:6 54:81:6 60:82:6 66:83:6 72:86:6 78:77:6 84:79:6 90:81:6 126:83:6 132:87:12 162:81:6 174:81:6 186:81:6",
    "salt-sax": "0:72:6 6:74:6 12:73:6 18:72:6 24:76:18 42:72:6 48:74:48 96:70:6 102:69:6 108:68:4 112:67:4 144:67:6 150:69:3 156:69:36 192:65:6 198:64:6 204:61:6 210:60:6 216:57:6 222:66:6 228:65:6 234:64:24 258:65:6 264:67:3 270:65:18 288:70:6 294:74:6 300:72:6 306:70:6 312:76:6 318:77:12 330:70:6 336:77:12 348:73:4 352:72:4 356:69:4 360:67:24 408:69:6 414:71:6 420:69:6 426:67:6 432:69:6 438:65:18 480:66:6 486:67:6 492:66:6 498:65:6 504:66:6 510:65:12 528:70:6 534:74:6 540:76:6 546:78:6 552:76:6 558:78:6 564:70:6 570:72:6 576:69:6 582:67:6 588:66:6 594:65:6 600:64:6 606:61:6 612:60:6 618:59:6 624:57:6 630:65:6 636:64:6 642:60:6 648:58:6 654:57:6 660:55:12 672:64:12 684:62:12 696:70:16 712:68:4 716:67:16 732:69:12 744:72:12 756:77:12 780:79:6 786:78:6 792:77:6 798:76:6 804:78:6 810:76:6 816:72:6 822:70:6 828:69:6 834:67:6 840:68:6 846:67:6 852:65:6 858:63:6 864:64:4 868:67:4 872:69:4 876:71:4 880:72:4 884:76:10 894:72:6 900:71:4 904:69:4 908:67:4 912:69:48 960:65:6 966:62:6 972:60:6 978:59:6 984:61:6 990:59:6 996:57:6 1002:56:6 1026:60:30 1056:62:6 1062:64:3 1068:66:36 1104:67:12 1116:69:3 1122:74:3 1128:73:24 1152:71:6 1158:67:6 1164:69:6 1170:71:6 1176:72:6 1182:74:6 1188:69:6 1194:65:6 1200:62:6 1206:61:6 1212:59:4 1216:60:4 1248:65:18 1266:66:6 1272:65:6 1278:64:6 1284:62:12 1296:67:18 1314:69:6 1320:67:6 1326:65:6 1332:64:18 1350:67:3 1356:67:36 1392:70:6 1398:74:6 1404:76:6 1410:79:6 1416:77:6 1422:79:6 1428:70:6 1434:74:22 1456:76:4 1460:79:4 1464:69:4 1468:70:4 1472:67:16 1488:64:12 1500:69:12 1512:65:12 1524:70:12",
    "salt-piano": "0:81:12 12:77:6 18:76:6 30:74:6 42:73:6 48:74:6 54:69:6 60:65:6 66:74:6 72:76:6 78:72:6 84:77:6 90:84:6 126:73:6 132:77:6 138:82:6 144:79:12 156:74:12 174:72:6 180:76:6 186:77:6 192:88:24 240:82:6 246:86:6 252:77:6 258:81:6 264:77:6 270:82:6 276:86:6 282:79:6 336:77:12 348:72:12 366:72:6 372:73:6 378:76:6 384:72:12 396:77:6 402:72:12 414:77:6 420:69:12 474:69:6 480:70:4 484:68:4 488:67:4 492:65:6 498:67:6 510:67:6 516:74:6 522:77:6 528:70:6 534:74:6 540:79:6 546:82:6 558:88:6 570:88:6 576:84:12 588:77:12 600:81:12 612:77:12 678:74:6 684:79:6 690:82:6 696:86:24 720:87:18 738:88:3 744:87:6 750:79:6 756:84:6 762:88:6 768:86:6 774:77:6 780:79:6 786:81:6 792:82:6 798:86:6 804:77:6 810:78:6 816:79:6 822:78:3 828:76:6 834:72:6 840:70:6 846:67:6 852:64:6 858:72:12 870:69:6 882:67:6 894:65:24 918:72:6 924:67:12 936:71:18 954:72:6 1008:74:6 1014:82:6 1020:79:6 1026:74:6 1032:71:6 1038:74:6 1044:79:6 1050:84:6 1056:81:6 1086:81:3 1092:76:6 1098:78:6 1104:82:6 1110:70:6 1116:72:6 1122:77:12 1134:82:12 1146:79:6 1170:81:6 1182:81:6 1194:79:18 1212:74:6 1218:69:6 1224:64:6 1230:69:6 1236:74:6 1242:79:6 1248:77:12 1260:74:12 1272:77:12 1284:74:12 1296:82:18 1314:79:6 1326:79:6 1338:78:6 1344:81:6 1350:83:3 1356:77:6 1362:79:6 1368:81:6 1374:83:6 1380:84:6 1386:86:6 1392:88:6 1398:76:6 1404:81:6 1410:86:12 1422:79:12 1434:76:6 1440:79:12 1452:76:6 1458:74:6 1470:72:6 1482:76:6 1488:75:18 1506:76:3 1512:64:6 1518:67:6 1524:72:6 1530:76:6 1536:77:6 1542:75:3 1548:72:6 1554:73:6 1584:72:12 1602:69:6 1608:65:6 1614:64:6 1620:74:6 1626:72:6 1632:74:12 1644:76:6 1650:74:12 1662:70:30 1692:67:6 1698:64:6 1704:72:6 1710:74:6 1716:76:6 1722:78:6 1728:79:2 1732:79:2 1740:81:6 1746:86:6 1752:77:6 1758:84:6 1770:79:6 1776:82:6 1782:84:3 1788:81:6 1794:82:6 1800:86:6 1806:88:6 1812:77:6 1818:79:6 1824:82:12 1836:79:6 1842:76:6 1848:74:6 1854:79:6 1860:82:6 1866:86:6 1872:87:18 1890:88:3 1896:87:6 1902:79:6 1908:84:6 1914:88:6 1920:86:24 1968:77:6 1974:81:6 1980:84:6 1986:85:6 1992:86:6 1998:77:6 2004:81:6 2010:83:6 2016:81:12 2028:82:6 2034:78:6 2040:84:12 2052:79:6 2058:81:6 2064:74:6 2070:77:6 2076:82:6 2082:86:6 2094:79:6 2106:79:6 2112:81:12 2124:83:6 2130:81:12 2142:77:18 2160:81:12 2172:82:6 2178:77:6 2190:74:6 2202:70:12 2214:72:12 2226:74:6 2232:70:12 2244:67:6 2250:66:6 2256:67:6 2262:69:6 2268:72:6 2274:74:6 2280:73:6 2286:77:6 2292:79:6 2298:81:6 2304:81:6 2310:83:6 2316:82:6 2322:86:6 2328:88:6 2334:79:6 2340:76:12 2352:72:12 2364:64:12 2382:64:6 2388:67:6 2394:69:30 2442:69:6 2448:65:6 2454:67:6 2460:69:6 2466:71:6 2472:72:6 2478:73:6 2484:74:6 2490:76:6 2496:74:6 2502:81:6 2508:77:6 2514:74:6 2520:81:6 2526:77:6 2532:76:6 2538:74:6 2544:86:6 2550:85:3 2556:82:6 2562:84:6 2592:86:6 2598:88:6 2604:79:6 2610:80:6 2616:81:6 2622:85:6 2628:86:6 2634:87:6 2640:84:6 2646:82:3 2652:80:6 2658:81:6 2688:77:6 2694:81:6 2700:84:6 2706:85:6 2712:86:6 2718:77:6 2724:81:6 2730:83:6 2736:84:6 2742:81:6 2748:77:6 2754:74:6 2760:76:6 2766:72:6 2772:77:6 2778:81:27 2805:74:3 2814:74:6 2820:79:6 2826:84:6 2832:86:6 2838:88:6 2844:82:6 2850:77:6 2856:72:6 2862:82:3 2868:76:6 2874:72:6 2880:76:6 2886:77:6 2892:81:6 2898:83:6 2904:84:6 2910:88:3 2916:83:6 2922:84:6 2928:86:12 2940:88:6 2946:86:12 2958:82:18 2982:76:6 2988:79:6 2994:81:6 3000:86:6 3006:78:6 3012:82:6 3018:86:6 3024:77:18 3042:73:6 3054:69:6 3066:67:6",
    "shift-sax": "0:70:6 6:74:6 12:77:6 18:75:6 24:72:6 30:75:3 36:68:6 60:77:6 66:75:6 78:74:6 84:72:6 144:71:3 150:68:3 156:63:3 162:69:3 168:69:3 174:68:3 180:65:3 186:61:3 192:61:48 240:65:12 252:61:6 258:57:6 264:56:6 270:57:6 276:58:6 288:56:3 294:63:3 300:56:3 306:60:3 312:60:3 318:56:3 324:63:3 330:60:3 372:65:12 390:68:3 396:74:4 400:77:4 404:80:4 408:77:6 414:75:6 420:71:6 426:66:6 432:67:12 444:64:6 450:63:6 456:60:6 462:58:6 468:56:6 504:60:6 510:63:3 516:60:6 522:58:6 576:62:18 594:60:6 600:58:6 606:60:18 624:56:6 630:65:6 636:68:6 642:70:6 648:72:6 654:70:6 660:68:6 696:72:6 702:75:3 708:72:6 714:70:6 756:68:12 780:65:6 786:64:6 792:61:6 798:60:6 804:58:6 810:57:6 816:56:6 822:60:6 828:58:6 834:56:6 840:55:6 846:56:6 852:57:6 858:58:6 864:56:6 870:64:6 876:75:6 882:74:24 906:72:6 912:75:6 918:76:6 924:77:6 930:75:6 936:74:6 942:75:3 948:72:6 960:71:6 996:74:6 1002:73:6 1008:72:6 1014:70:6 1020:68:4 1024:71:4 1028:73:4 1032:76:12 1044:75:6 1056:79:18 1074:77:6 1080:75:6 1086:77:18 1104:72:6 1110:70:6 1146:72:3 1152:72:6 1158:70:6 1164:68:6 1170:66:6 1176:65:6 1182:70:6 1212:70:6 1218:72:6 1224:75:6 1230:77:6 1236:79:6 1248:74:6 1254:76:6 1260:79:6 1266:78:6 1272:77:6 1278:80:6 1284:77:6 1290:72:6 1296:73:48 1344:77:6 1350:79:3 1356:73:6 1362:69:6 1368:68:6 1374:69:6 1380:70:6 1392:68:6 1398:61:6 1404:65:6 1410:70:6 1416:65:6 1440:64:6 1446:62:6 1452:65:6 1458:67:6 1470:63:6 1476:68:6 1482:64:6 1488:63:6 1494:55:6 1500:60:6 1506:65:6 1512:60:6 1536:61:2 1540:59:2 1548:58:2 1552:56:2 1560:68:6 1566:59:6 1572:62:6 1578:65:6 1584:64:12 1596:61:6 1602:63:6 1608:61:6 1614:58:6 1632:56:6 1638:60:6 1644:62:6 1650:65:6 1656:67:6 1662:63:6 1668:65:6 1674:67:6 1680:64:6 1686:55:6 1692:60:6 1698:64:6 1704:60:6 1728:56:6 1734:64:6 1740:67:6 1746:63:6 1752:68:6 1758:70:6 1764:63:6 1770:64:6 1776:68:12 1806:65:3 1812:60:6 1824:60:12 1836:62:6 1842:58:6 1848:62:6 1854:64:6 1860:67:6 1866:70:6 1884:69:6 1890:71:6 1896:72:6 1902:71:6 1908:69:6 1920:73:6 1926:75:6 1932:77:6 1938:79:6 1944:80:18 1962:77:6 1968:80:6 1974:69:6 1980:70:6 1986:72:6 1992:73:18 2010:70:6 2028:72:6 2034:74:6 2040:75:6 2046:74:6 2052:72:6 2058:70:6 2064:74:6 2070:70:6 2076:68:6 2082:66:6 2088:65:6 2094:60:6 2100:65:2 2104:65:2 2112:68:12 2124:65:6 2130:60:6 2136:59:6 2148:64:6 2154:65:6 2160:64:6 2166:61:6 2172:63:6 2178:66:6 2190:60:6 2196:68:6 2202:66:6 2208:67:6 2256:70:24 2280:68:18 2298:64:6",
    "shift-piano": "0:75:3 12:80:6 42:77:6 48:80:6 54:84:6 72:84:6 78:80:6 84:77:6 90:75:6 96:77:6 102:75:6 120:72:6 126:68:6 132:72:6 138:68:6 144:69:12 156:71:6 162:69:6 168:71:12 180:69:6 186:67:6 192:75:6 198:76:6 204:77:4 208:80:4 212:82:4 216:85:6 222:80:18 240:82:6 246:84:18 264:79:6 270:75:6 276:77:6 282:73:6 288:75:12 300:72:6 306:68:6 318:68:6 324:72:6 330:75:6 336:77:12 348:75:6 354:72:6 366:72:6 372:75:6 378:77:6 384:77:6 390:82:6 396:80:12 408:83:6 414:77:6 420:78:6 426:77:6 432:80:6 438:75:6 456:76:12 510:79:6 516:80:6 522:82:6 528:79:4 532:82:4 536:83:4 540:78:4 544:80:4 548:82:4 552:78:3 558:82:3 564:79:3 570:82:3 612:84:4 616:77:4 620:72:4 624:75:6 630:70:6 636:74:6 642:70:6 648:72:4 652:75:4 656:77:4 660:79:6 666:82:6 672:84:4 676:87:4 680:79:4 684:82:6 690:80:12 702:78:6 708:76:2 712:76:2 720:75:6 726:66:6 732:69:6 738:72:6 744:69:2 748:68:2 756:68:6 762:65:6 768:73:4 772:70:4 776:73:4 780:77:4 784:81:4 788:84:4 792:77:4 796:74:4 800:73:4 804:70:4 808:68:4 812:65:4 816:68:4 820:70:4 824:73:4 828:75:6 834:77:6 840:79:6 846:82:6 852:85:6 858:84:6 864:80:6 870:77:6 876:75:2 880:77:2 888:84:6 894:82:6 900:84:15 915:86:3 921:80:3 942:84:9 951:86:3 957:80:3 966:79:6 972:80:4 976:83:4 980:86:4 984:85:24 1038:87:6 1044:88:12 1056:77:18 1074:80:6 1086:77:6 1092:79:6 1098:82:6 1104:80:12 1116:75:18 1134:78:6 1140:80:6 1146:76:6 1152:77:6 1158:79:6 1164:80:6 1170:82:6 1176:83:6 1182:84:6 1188:87:6 1194:88:6 1200:77:6 1206:80:6 1212:84:6 1218:85:6 1224:87:6 1230:84:6 1236:80:6 1242:82:24 1266:80:24 1290:77:6 1296:80:6 1302:75:6 1308:78:6 1314:75:6 1320:77:4 1324:80:4 1328:81:4 1332:83:6 1338:84:6 1344:85:6 1350:80:6 1368:82:12 1422:85:6 1428:77:12 1440:80:6 1446:85:6 1458:84:6 1464:87:6 1470:84:6 1476:85:6 1482:87:6 1488:84:6 1494:79:6 1500:82:6 1506:86:6 1512:84:2 1516:84:2 1524:84:6 1530:80:6 1536:69:3 1548:73:6 1578:71:6 1620:72:4 1624:78:4 1628:72:4 1632:75:6 1638:80:6 1650:77:6 1656:80:6 1662:77:6 1668:78:6 1674:80:6 1680:76:4 1684:72:4 1688:76:4 1692:80:4 1696:85:4 1700:78:4 1704:82:4 1708:81:4 1712:80:4 1716:75:4 1720:72:4 1724:70:4",
    "shift-four-0": "0:68:6 30:63:3 36:70:6 42:72:6 48:68:6 54:63:6 60:65:6 66:68:6 72:70:6 78:68:6 84:72:6 90:74:6 96:72:6 102:68:6 144:65:6 150:56:6 156:59:6 162:61:6 168:63:6 174:61:6 180:63:6 186:65:6",
    "shift-four-1": "0:65:6 6:67:6 12:65:6 18:61:6 24:60:6 30:61:6 36:64:6 42:65:6 48:64:6 54:58:6 60:66:6 66:63:6 102:63:6 108:65:6 114:68:6 120:72:6 132:74:12 147:68:3 153:75:3 162:78:6 168:76:6 174:73:6 180:70:6 186:67:6",
    "shift-four-2": "6:70:3 12:67:6 18:62:6 24:61:6 30:55:6 36:61:12 48:71:6 54:69:6 60:68:6 66:66:6 72:65:6 78:69:6 120:75:12 132:74:12 144:75:6 150:76:6 156:77:6 162:79:6 168:80:18 186:75:6",
    "carousel-sax": "0:67:18 18:70:6 24:67:12 96:67:18 114:64:6 120:60:18 138:64:6 144:70:6 150:67:6 156:69:6 162:66:6 168:65:6 174:63:6 180:62:6 204:62:4 208:65:4 212:70:4 216:74:6 222:70:6 228:72:6 234:70:6 240:67:6 258:67:6 264:70:3 270:64:3 276:67:6 288:70:18 306:67:6 318:63:6 324:58:12 336:55:6 342:60:6 348:58:6 354:62:6 360:63:6 366:67:6 372:69:6 378:71:6 384:72:18 402:69:6 408:72:8 416:70:8 424:66:8 438:62:6 456:64:6 462:67:6 480:64:6 534:62:6 540:59:6 546:56:6 552:66:18 570:62:6 576:63:12 588:67:6 594:63:6 600:60:24 624:57:24 684:58:4 688:62:4 692:67:4 696:70:6 702:67:6 708:70:6 714:67:6 720:63:18 738:60:18 756:65:6 762:63:6 768:62:16 784:65:4 788:62:4 792:65:12 804:62:12 822:59:6 828:55:6 834:63:6 840:71:18 858:67:6 864:71:6 870:67:6 876:70:6 882:74:18 900:72:6 906:73:6 918:78:6 924:75:6 930:74:6 936:70:6 942:74:6 954:72:6 966:77:2 970:66:2 978:64:6 984:58:6 990:65:6 996:67:6 1002:70:6 1008:69:18 1026:72:6 1032:69:12 1098:65:3 1110:74:2 1114:71:2 1122:59:6 1128:65:6 1134:63:6 1140:65:6 1146:66:6 1152:62:12 1180:58:4 1184:62:4 1188:65:3 1194:73:3 1212:70:4 1216:74:4 1220:77:4 1224:69:6 1230:67:6 1236:70:6 1242:67:24 1266:64:18 1284:67:6 1290:64:6 1296:65:16 1312:67:4 1316:65:4 1320:67:12 1332:65:12 1344:62:6 1356:58:6 1362:60:6 1392:58:6 1398:67:6 1404:64:3 1410:58:6 1416:67:6 1422:64:3 1428:57:6 1434:64:6 1440:69:3 1446:63:3 1452:69:3 1458:65:3 1464:69:3 1470:65:3 1476:75:12 1488:74:24 1512:69:18 1530:67:6 1542:63:6 1548:62:6 1554:61:6 1566:59:6 1572:58:6 1578:66:6 1584:62:6 1590:67:18 1608:65:2 1614:70:2 1618:77:2 1623:76:6 1629:79:2 1644:77:3 1650:70:3 1656:78:3 1662:77:3 1668:73:2 1674:73:2 1678:73:2 1704:72:18 1722:69:6 1728:72:6 1734:75:18 1752:79:12 1782:76:6 1788:72:6 1794:69:6 1800:77:18 1818:74:24 1842:70:6 1848:67:18 1866:74:6 1872:78:3 1878:72:3 1884:78:3 1890:74:3 1896:71:3 1902:67:3 1908:78:12 1920:75:12 1932:74:6 1938:72:6 1944:70:6 1950:72:12 1962:70:24 1986:67:6 1992:63:18 2010:67:6 2034:67:6 2040:74:6 2046:70:6 2052:69:6 2058:65:6 2064:63:15 2079:60:3 2085:65:3 2091:68:3 2097:62:3 2124:62:3 2130:67:3 2136:74:3 2142:74:3 2148:70:2 2154:70:2 2158:70:2 2166:77:6 2172:75:6 2178:79:6 2184:69:6 2190:72:6 2196:74:6 2202:75:6 2208:78:6 2214:77:6 2220:78:6 2226:75:6 2232:74:6 2238:71:6 2244:70:6 2262:67:6 2268:65:6 2274:63:6 2286:62:6 2292:60:6 2298:58:6",
    "carousel-piano": "0:74:6 6:71:6 12:70:6 18:65:6 24:66:4 28:67:4 32:69:4 36:70:3 42:74:3 48:79:8 56:82:8 64:86:8 72:79:8 80:77:8 88:76:4 92:72:4 96:70:6 102:72:6 108:70:6 114:67:6 150:79:3 156:76:6 162:72:6 168:70:6 174:65:6 180:64:6 186:74:14 200:79:8 208:75:8 216:84:16 232:79:8 282:85:6 288:86:6 294:82:6 300:77:4 304:74:4 308:77:4 312:81:6 318:79:6 360:78:6 366:75:6 372:71:6 378:69:6 384:75:6 396:69:6 408:74:6 414:68:12 480:67:6 486:70:12 498:82:12 510:76:12 522:73:6 528:72:24 552:74:12 594:75:6 600:81:6 612:87:6 618:82:6 624:81:18 642:78:6 648:77:6 654:80:6 660:81:6 666:74:6 684:75:6 690:79:12 702:84:12 714:88:6 720:77:18 738:75:6 744:79:6 756:74:12 798:84:6 804:81:6 810:78:6 816:77:6 822:72:6 828:67:6 834:75:6 840:70:6 846:67:6 864:70:6 870:77:12 882:67:6 888:74:6 912:75:18 930:72:3 936:65:6 942:67:6 948:70:6 954:69:6 960:65:6 966:74:6 972:70:6 978:67:6 984:72:18 1002:70:6 1008:72:8 1016:77:8 1024:78:8 1032:79:8 1040:81:8 1048:77:8 1056:74:24 1110:74:6 1116:76:6 1122:75:6 1128:74:6 1134:77:6 1146:81:6 1152:77:8 1160:79:8 1168:78:8 1176:79:8 1184:86:8 1192:82:8 1200:86:12 1212:88:6 1218:85:6 1224:84:6 1230:79:6 1302:77:6 1308:81:6 1314:84:6 1320:81:6 1326:82:6 1332:86:6 1338:77:6 1344:79:8 1352:77:8 1360:74:4 1364:78:4 1368:81:8 1376:79:8 1384:76:4 1388:72:10 1398:76:6 1404:79:6 1410:81:6 1416:84:6 1422:80:6 1428:82:12 1440:82:6 1446:86:12 1458:82:6 1464:87:12 1476:82:6 1482:86:6 1488:87:18 1506:82:3 1512:76:6 1518:78:6 1524:81:6 1530:79:6 1536:84:8 1544:77:8 1552:84:8 1560:78:8 1568:84:8 1576:79:8 1584:77:12 1638:88:3 1644:81:6 1650:77:6 1656:72:6 1662:67:6 1668:75:6 1674:72:6 1680:69:6 1686:67:6 1692:66:6 1698:65:6 1704:68:4 1708:71:4 1712:72:4 1716:74:3 1722:79:3 1728:75:6 1734:79:6 1740:84:6 1746:77:6 1752:82:6 1758:84:6 1764:86:6 1770:80:6 1818:84:6 1824:82:6 1830:80:6 1836:79:6 1842:75:6 1848:77:4 1852:79:4 1856:81:4 1860:82:3 1866:85:3 1890:84:6 1896:86:6 1902:87:6 1908:84:6 1920:77:6 1926:74:6 1932:75:6 1938:78:6 1944:79:6 1950:82:6 1956:86:12 1968:84:6 1974:81:6 1980:77:6 1986:75:6 1992:73:6 1998:75:6 2016:79:8 2024:81:8 2032:79:8 2040:77:8 2048:75:12 2060:74:2 2064:75:6 2070:72:6 2076:69:6 2082:66:6 2088:65:6 2094:74:6 2100:75:6 2106:69:6 2112:65:12 2160:72:6 2166:75:6 2172:81:6 2178:82:6 2184:87:6 2190:79:6 2196:80:6 2202:81:6 2208:82:18 2226:78:6 2232:79:6 2238:82:6 2274:86:6 2280:78:6 2292:72:12",
    "blackout-sax": "0:64:24 24:59:12 42:55:6 48:59:12 60:57:12 72:59:12 120:61:12 138:57:6 144:62:6 150:64:6 156:66:6 162:64:6 168:67:6 174:64:6 180:59:6 186:57:6 192:59:6 198:57:6 204:55:6 210:59:6 216:55:6 222:62:6 228:59:6 234:57:6 240:59:12 288:62:12 300:66:24 360:67:6 366:78:6 372:77:6 378:76:6 408:79:3 417:76:3 426:71:6 432:67:6 438:69:6 450:66:6 456:71:6 462:67:6 468:63:6 474:59:6 480:62:6 486:64:18 504:62:6 510:61:6 516:59:6 522:62:6 546:67:6 552:63:12 564:67:6 570:71:6 576:69:24 600:66:6 606:64:6 624:62:6 636:66:12 648:64:12 660:66:12 672:71:12 684:67:12 696:71:12 720:76:6 732:76:6 738:73:6 744:74:6 750:76:6 756:78:6 762:74:6 768:65:18 828:62:6 834:65:30 864:64:6 882:62:6 888:58:6 906:55:6 930:58:6 936:62:12 948:64:12 960:69:6 966:72:6 972:76:6 978:78:6 984:76:6 990:74:6 996:77:6 1002:74:6 1008:70:6 1014:69:6 1020:66:6 1026:65:6 1032:64:6 1038:62:6 1044:60:6 1050:57:6 1056:58:6 1062:56:6 1068:66:6 1074:65:6 1080:67:12 1092:70:12 1104:67:6 1110:65:6 1116:62:6 1122:59:6 1128:65:12 1152:62:12 1164:59:6 1170:62:6 1176:59:12 1188:57:6 1194:60:6 1200:57:12 1212:66:6 1218:69:6 1224:65:6 1230:66:6 1236:64:6 1242:66:6 1248:69:6 1254:73:6 1260:75:6 1266:78:6 1272:76:6 1278:75:6 1284:76:6 1290:74:6 1296:71:12 1308:75:12 1320:74:12 1362:73:30 1392:71:18 1410:69:6 1416:71:6 1422:68:6 1428:67:6 1434:66:6 1458:71:6 1464:69:12 1476:74:6 1482:79:6 1488:76:8 1496:79:8 1504:77:8 1512:79:8 1520:76:8 1536:74:24 1560:71:6 1566:74:6 1584:71:6 1590:74:30 1632:75:6 1638:67:6 1644:72:6 1650:76:6 1656:74:6 1662:66:6 1668:71:6 1674:75:6 1680:74:6 1686:72:6 1692:71:6 1698:75:6 1704:79:6 1710:69:6 1716:73:6 1722:75:6 1728:76:6 1734:75:6 1740:74:6 1746:73:6 1752:71:6 1758:69:6 1764:66:6 1770:63:6 1776:71:6 1782:69:6 1788:71:6 1794:69:6 1800:68:6 1806:67:6 1812:64:6 1818:62:6 1824:59:12 1842:57:6 1848:58:12 1866:57:6 1920:62:12 1980:62:6 1986:64:6 1992:66:6 1998:67:6 2004:71:6 2010:73:30 2082:67:6 2088:71:12 2100:75:12 2112:74:6 2118:73:6 2124:74:6 2130:71:6 2136:67:6 2142:63:6 2148:73:6 2154:71:6 2160:67:6 2166:71:6 2172:73:6 2178:75:6 2184:71:6 2190:67:6 2196:63:6 2202:59:6 2208:55:12 2220:62:6 2226:59:6 2232:61:18 2250:59:6 2256:66:6 2262:63:6 2268:57:12 2280:59:12 2304:62:12 2316:65:6 2322:62:6 2328:66:6 2334:62:6 2340:64:6 2346:66:6 2352:62:6 2358:64:6 2364:67:6 2370:70:6 2376:66:6 2382:69:6 2388:72:6 2394:75:6 2400:79:6 2406:70:30 2484:72:6 2490:70:6 2496:74:12 2508:69:12 2520:74:6 2526:70:6 2532:64:6 2538:69:6 2544:76:6 2550:69:6 2556:76:6 2562:69:6 2568:74:18 2586:66:6 2592:67:6 2598:70:6 2604:74:6 2610:77:6 2616:69:6 2622:65:6 2628:66:6 2634:62:6 2640:58:6 2646:62:6 2652:60:6 2658:58:6 2664:55:6 2670:65:6 2676:70:6 2682:67:6 2688:64:6 2694:55:6 2706:62:6 2712:59:6 2718:63:6 2724:66:6 2730:67:6 2736:64:6 2742:59:6 2748:55:6 2754:62:6 2760:64:6 2766:67:6 2772:71:6 2778:67:6 2784:59:6 2790:62:6 2796:64:6 2802:67:6 2808:62:12 2820:67:6 2826:71:6 2832:74:6 2844:78:6 2850:74:6 2856:71:6 2868:76:6 2874:73:6 2880:75:6 2886:76:6 2892:78:6 2898:75:6 2904:71:6 2910:69:6 2916:66:6 2922:63:6 2928:66:12 2940:62:24 3024:71:3 3033:67:3 3042:61:6 3048:64:6 3054:61:6 3060:67:3 3069:62:3",
    "blackout-piano": "0:83:12 12:79:6 18:76:6 24:79:12 36:76:6 42:74:18 60:79:12 72:76:24 96:79:48 144:81:6 150:76:3 156:67:4 164:74:4 174:78:6 180:79:6 186:76:3 204:73:12 216:74:4 224:74:4 240:75:4 248:71:4 256:75:4 264:79:4 272:73:4 280:76:4 288:79:42 330:76:6 336:79:12 348:83:6 354:78:6 360:83:12 372:86:12 420:83:6 426:84:6 432:86:12 468:83:4 476:77:4 486:74:6 492:73:6 498:71:6 504:67:18 522:66:6 528:67:6 534:65:6 540:64:6 546:66:6 552:74:18 570:76:6 588:71:6 594:76:6 600:74:12 612:71:6 618:76:6 624:78:4 632:74:4 640:77:4 648:79:4 656:74:4 664:76:4 672:79:18 690:74:6 696:78:6 702:76:6 708:75:6 714:74:6 720:71:6 726:66:6 732:74:6 738:79:6 744:83:18 762:86:6 768:84:6 774:82:6 780:84:6 786:81:6 792:77:12 804:81:6 810:79:6 816:77:6 822:74:6 828:77:6 834:78:6 840:74:6 846:72:6 852:69:6 858:67:6 864:65:6 870:74:6 876:77:6 882:78:6 888:74:6 894:71:6 900:69:6 906:65:6 912:67:12 924:65:6 930:67:6 936:70:12 948:66:6 954:70:6 960:67:4 968:74:4 978:77:6 1014:76:6 1020:74:6 1026:75:6 1056:77:12 1068:74:6 1074:77:6 1080:79:12 1092:76:6 1098:79:6 1104:81:12 1128:81:6 1134:77:6 1140:73:6 1146:70:6 1152:76:4 1160:71:4 1168:71:4 1176:71:12 1218:74:6 1224:71:6 1230:67:6 1236:71:12 1248:67:12 1260:64:6 1266:74:6 1272:79:12 1284:76:6 1290:71:6 1296:74:12 1314:71:6 1320:69:6 1326:71:6 1332:74:12 1344:71:6 1350:67:6 1356:73:6 1362:71:6 1368:67:6 1374:71:6 1380:74:6 1386:76:6 1392:85:6 1398:83:6 1404:85:6 1410:81:6 1416:78:12 1428:81:6 1434:79:6 1440:83:12 1452:79:6 1458:78:6 1464:79:12 1494:67:6 1500:71:6 1506:74:6 1512:71:6 1518:67:6 1524:69:6 1530:71:6"
  }/*END*/;
  const IV = { maj: 'M7', min: 'm7', dom: '7', alt: '7alt', hdim: 'm7b5', dim: 'o7', sus: '7sus4' };

  // Rootless voicings, two inversions; the one nearest the last is played.
  const ROOTLESS = { maj: [4, 7, 11, 14], min: [3, 7, 10, 14], dom: [4, 9, 10, 14], alt: [4, 8, 10, 15], hdim: [3, 6, 10, 12], dim: [3, 6, 9, 12], sus: [5, 9, 10, 14] };
  const qualityOf = c => c.name.split(':')[1];

  function quick({ bpm, swing, meter = 4, seed }) {
    const tr = makeTracks(bpm, swing, meter), rnd = seeded(seed), song = [], solos = [], kit = [];
    const at = beat => { const b = song[Math.min(song.length - 1, Math.floor(beat / meter + 1e-6))]; return b[Math.min(b.length - 1, Math.floor((beat % meter) / (meter / b.length) + 1e-6))]; };
    const section = bars => { const start = song.length; song.push(...bars); return start; };
    // Strokes are collected first: where two want the same hand, the louder one is played.
    const hit = (bar, beat, midi, vel, limb, len = 0.35) => kit.push({ bar, beat, midi, vel: Math.max(12, Math.min(120, Math.round(vel + rnd() * 6 - 3))), limb, len });

    function line(who, bar, text, { vel = 92, gate = 1, shift = 0 } = {}) {
      text.split('|').forEach((b, i) => {
        let beat = 0;
        for (const tok of b.trim().split(/\s+/)) {
          const [p, d] = tok.split('/'), len = Number(d);
          if (p !== 'r') {
            const m = midi(p) + shift, v = vel + (beat % 1 ? 5 : 0) + Math.round(rnd() * 6 - 3); // bebop leans on the off-beats
            if (who === 'sax') tr.addSax(bar + i, beat, m, len * gate, v); else if (who === 'bass') tr.addBass(bar + i, beat, m, len * 0.92, v); else tr.addPf(bar + i, beat, [m], len * 0.9 * gate, v);
          }
          beat += len;
        }
        if (Math.abs(beat - meter) > 1e-6) throw new Error(`Bar of ${beat} beats: ${b}`);
      });
    }

    let last = [57, 60, 64, 67];
    function voicing(c, centre = 62) {
      const q = qualityOf(c), up = ROOTLESS[q].map(x => x + c.root), flip = [up[2] - 12, up[3] - 12, up[0], up[1]].sort((a, b) => a - b);
      let best = null, cost = Infinity;
      for (const v of [up, flip]) for (let o = 24; o <= 72; o += 12) {
        const w = v.map(x => x + o), mean = w.reduce((a, b) => a + b, 0) / 4, k = Math.abs(mean - centre) + Math.abs(mean - last.reduce((a, b) => a + b, 0) / 4) * 0.5;
        if (w[0] >= 50 && w[3] <= 79 && k < cost) { best = w; cost = k; }
      }
      return (last = best);
    }
    const chordHit = (bar, beat, len, vel, centre) => tr.addPf(bar, beat, voicing(at(bar * meter + beat + 0.01), centre), len, Math.round(vel + rnd() * 6 - 3));
    // Off-beat comping that anticipates the next change; never the same cell twice running.
    const CELLS = meter === 3
      ? [[[0, .9], [1.5, .4]], [[1.5, 1.2]], [[.5, .4], [2, .8]], [[0, .4], [1, .4]], []]
      : [[[.5, .4], [3.5, .4]], [[1.5, .4]], [[0, .4], [1.5, .8]], [[1, .4], [2.5, .8]], [[2.5, .4], [3.5, .4]], [[.5, .4], [1.5, .4], [3, .4]], [], [[0, 1.4], [2.5, .4]]];
    let cell = -1;
    function comp(bar, bars, { vel = 68, centre = 62 } = {}) {
      for (let i = 0; i < bars; i++) {
        let k; do k = Math.floor(rnd() * CELLS.length); while (k === cell || (cell >= 0 && !CELLS[cell].length && !CELLS[k].length)); cell = k;
        for (const [b, len] of CELLS[k]) chordHit(bar + i, b, len, vel + (b % 1 ? 4 : 0), centre);
      }
    }
    // Left hand under a piano solo: shells low and short.
    function left(bar, bars, vel = 60) {
      for (let i = 0; i < bars; i++) for (const b of meter === 3 ? (i % 2 ? [1.5] : [0]) : [[0.5], [1.5, 3.5], [0, 2.5], [2.5]][Math.floor(rnd() * 4)]) tr.addPf(bar + i, b, shell(at((bar + i) * meter + b + 0.01)), 0.55, Math.round(vel + rnd() * 8));
    }

    // Walking bass: a root (now and then another chord tone) on each change, then
    // scale steps towards a half-step approach of the next one.
    let low = 36;
    function walk(bar, bars, vel = 88) {
      const near = (pc, ref) => { let best = null; for (let m = 28; m <= 50; m++) if (m % 12 === pc && (best === null || Math.abs(m - ref) < Math.abs(best - ref))) best = m; return best; };
      for (let i = 0; i < bars; i++) {
        const b0 = (bar + i) * meter;
        for (let k = 0; k < meter; k++) {
          const c = at(b0 + k), first = k === 0 || at(b0 + k - 1) !== c, next = bar + i + 1 < song.length || k + 1 < meter ? at(b0 + k + 1) : c;
          let m;
          if (first) {
            const held = k === 0 && b0 > 0 && at(b0 - 1).name === c.name, pc = held ? c.core[[0, 2, 1, 3][Math.floor(rnd() * 4)]] : 0;
            m = near((c.root + pc) % 12, low + (low > 44 ? -3 : low < 33 ? 3 : 0));
          } else if (next !== c || k === meter - 1) {
            const target = near(next.root, low), side = low > target ? 1 : -1; m = target + side; if (m === low) m = target - side;
          } else {
            const goal = near(c.root, low) + (rnd() < 0.5 ? 7 : -5), dir = goal > low ? 1 : -1, set = k === 2 ? c.core : c.scale; m = low + dir;
            while (!set.includes((m - c.root + 120) % 12)) m += dir;
          }
          while (m > 50) m -= 12; while (m < 28) m += 12; if (m === low) m += m > 40 ? -12 : 12;
          tr.addBass(bar + i, k, m, 0.9, Math.round(vel + (k % 2 ? 4 : 0) + rnd() * 6 - 3)); low = m;
        }
      }
    }
    // Riff or samba bass from chord degrees: R root, F fifth, O octave.
    function bassRiff(bar, bars, cells, vel = 90) {
      for (let i = 0; i < bars; i++) for (const [b, what, len] of cells[i % cells.length]) {
        const c = at((bar + i) * meter + b + 0.01); let r = 28 + ((c.root - 28) % 12 + 12) % 12; if (r > 38) r -= 12; if (r < 28) r += 12;
        tr.addBass(bar + i, b, what === 'F' ? r + (c.core[2]) : what === 'O' ? r + 12 : r, len, Math.round(vel + (b ? 0 : 5) + rnd() * 4));
      }
    }

    // ---- drums: level 0..1
    const COMP_KIT = [[], [[1.5, 38]], [[2.5, 38], [3.5, 36]], [[.5, 38], [1.5, 36]], [[3.5, 38]], [[1.5, 38], [2.5, 38]], [[.5, 36], [2.5, 38], [3.5, 38]], [[1, 38], [1.5, 38], [3, 36]]];
    function swingTime(bar, bars, level, { bell = false, crash = true } = {}) {
      for (let i = 0; i < bars; i++) {
        const v = x => x * (0.7 + 0.35 * level), r = bell ? 53 : 51;
        if (meter === 3) {
          for (const b of [[0, 1, 1.5, 2], [0, 1, 2, 2.5], [0, .5, 1, 2]][Math.floor(rnd() * 3)]) hit(bar + i, b, b ? 51 : r, v(b % 1 ? 66 : b ? 76 : 88), 'RH');
          hit(bar + i, 1, 44, v(70), 'LF'); hit(bar + i, 0, 36, v(i % 2 ? 40 : 66), 'RF');
          if (rnd() < 0.3 + 0.5 * level) hit(bar + i, [1.5, 2.5, .5][Math.floor(rnd() * 3)], 38, v(56 + rnd() * 30), 'LH');
        } else {
          for (const b of rnd() < 0.72 ? [0, 1, 1.5, 2, 3, 3.5] : rnd() < 0.5 ? [0, 1, 2, 3, 3.5] : [0, .5, 1, 2, 2.5, 3]) hit(bar + i, b, b % 2 ? 51 : r, v(b % 1 ? 64 : b % 2 ? 84 : 78), 'RH', 0.5);
          for (const b of [1, 3]) hit(bar + i, b, 44, v(80), 'LF');
          for (const b of [0, 1, 2, 3]) hit(bar + i, b, 36, v(34), 'RF');
          for (const [b, id] of COMP_KIT[Math.floor(rnd() * (3 + 5 * level))]) hit(bar + i, b, id, v(58 + rnd() * 34), id === 36 ? 'RF' : 'LH');
        }
        if (crash && i === 0) hit(bar, 0, 49, 70 + 40 * level, 'LH', 2);
      }
    }
    const SAMBA_LH = [[.5, 38], [1.5, 38], [2, 38], [3, 38], [3.5, 38]], SAMBA_LH2 = [[0, 38], [1, 38], [1.5, 38], [2.5, 38], [3.5, 38]];
    function samba(bar, bars, level, { ride = false } = {}) {
      for (let i = 0; i < bars; i++) {
        const v = x => x * (0.7 + 0.35 * level);
        for (let b = 0; b < 4; b += 0.5) hit(bar + i, b, ride ? (b % 2 === 1.5 || b === 0 ? 53 : 51) : 42, v(b % 1 ? 74 : 60), 'RH', 0.3);
        for (const [b, x] of [[0, 64], [1.5, 58], [2, 92], [3.5, 60]]) hit(bar + i, b, 36, v(x), 'RF');
        for (const b of [1, 3]) hit(bar + i, b, 44, v(70), 'LF');
        for (const [b, id] of i % 2 ? SAMBA_LH2 : SAMBA_LH) hit(bar + i, b, id, v(b % 1 ? 78 : 50), 'LH');
        if (i === 0 && level > 0.5) hit(bar, 0, 49, 96, 'LH', 2);
      }
    }
    // Fills replace the last `beats` of a bar; three shapes.
    function fill(bar, shape = 0, beats = 2, vel = 88) {
      const from = meter - beats;
      for (let i = kit.length - 1; i >= 0; i--) if (kit[i].bar === bar && kit[i].beat >= from && kit[i].limb !== 'LF') kit.splice(i, 1);
      const seq = [[38, 38, 48, 41], [48, 41, 38, 41], [38, 41, 48, 38]][Math.floor(shape) % 3];
      for (let b = 0, k = 0; b < beats; b += 0.5, k++) { const id = seq[k % 4]; hit(bar, from + b, id, vel + k * 4, id === 41 ? 'RH' : 'LH'); if (k % 3 === 2) hit(bar, from + b, 36, 84, 'RF'); }
    }
    // Drums alone: phrases of question and answer around the kit.
    const ASK = [
      [[0, 38, 100], [1, 38, 70], [1.5, 38, 104], [2.5, 48, 92], [3, 41, 100]], [[.5, 38, 92], [1, 48, 84], [1.5, 41, 100], [2.5, 38, 96], [3.5, 36, 104]],
      [[0, 48, 90], [.5, 48, 76], [1, 41, 96], [1.5, 38, 84], [2, 48, 92], [2.5, 41, 100], [3, 38, 88], [3.5, 38, 104]], [[0, 49, 106], [0, 36, 106], [1.5, 49, 104], [1.5, 36, 104], [3, 38, 96], [3.5, 38, 100]],
      [[1 / 3, 38, 80], [2 / 3, 41, 90], [1, 48, 96], [4 / 3, 38, 80], [5 / 3, 41, 92], [2, 48, 98], [3, 36, 102], [3.5, 38, 108]], [[0, 38, 84], [.5, 41, 90], [1, 36, 100], [1.5, 38, 86], [2, 41, 92], [2.5, 36, 100], [3, 48, 96], [3.5, 41, 104]],
      [[0, 46, 94], [1, 38, 96], [2, 46, 92], [2.5, 38, 90], [3, 38, 100]], [[0, 41, 98], [.5, 38, 76], [1, 41, 96], [1.5, 48, 88], [2, 38, 102], [3, 49, 108], [3, 36, 108]],
    ];
    function drumsAlone(bar, bars, first = 0) {
      for (let i = 0; i < bars; i++) {
        for (const [b, id, vel] of ASK[(first + [0, 1, 0, 2, 4, 3, 5, 7][i % 8] + Math.floor(i / 8) * 3) % ASK.length]) if (b < meter) hit(bar + i, b, id, vel - 6 + 10 * i / bars, id === 36 ? 'RF' : id === 41 || id === 46 ? 'RH' : 'LH');
        for (const b of [1, 3]) if (b < meter) hit(bar + i, b, 44, 78, 'LF');
      }
    }
    // The whole band on one rhythm.
    function tutti(bar, rhythm, { vel = 98, sax = null, crash = [] } = {}) {
      rhythm.forEach(([b, len], k) => {
        const c = at(bar * meter + b + 0.01); let r = 28 + ((c.root - 28) % 12 + 12) % 12;
        chordHit(bar, b, len * 0.9, vel - 8, 66); tr.addBass(bar, b, r > 38 ? r - 12 : r, len * 0.9, vel);
        hit(bar, b, 36, vel + 4, 'RF'); if (crash.includes(k)) { hit(bar, b, 49, vel + 8, 'LH', 2); hit(bar, b, 53, vel, 'RH'); } else hit(bar, b, 38, vel, 'LH');
        if (sax) tr.addSax(bar, b, sax[k % sax.length], len, vel + 2);
      });
    }

    function solo(id, who, bar, bars, grammar, { low: lo = who === 'sax' ? 55 : 64, high = who === 'sax' ? 80 : 88, level = 0.6, scale = 1 } = {}) {
      solos.push([bar, bar + bars, who === 'sax' ? 0 : 1]);
      window.BAND_SOLO_REQUESTS?.push({ file: 'jazz-songs.js', id, grammar, low: lo, high, bpm, meter, scale, chords: song.slice(bar, bar + bars).map(b => b.map(c => ({ iv: Object.keys(NOTE).concat('Db', 'Eb', 'Gb', 'Ab', 'Bb').find(n => midi(n + '4') % 12 === c.root) + IV[qualityOf(c)], core: c.core.map(x => (c.root + x) % 12), scale: c.scale.concat(c.tens).map(x => (c.root + x) % 12) }))) });
      const notes = (SOLOS[id] || '').split(' ').filter(Boolean).map(x => x.split(':').map(Number)), end = bars * 12 * meter;
      notes.forEach(([t, m, len], i) => {
        const beat = t / 12, peak = i && i < notes.length - 1 && m > notes[i - 1][1] && m >= notes[i + 1][1], v = 76 + 18 * level + 8 * Math.sin(Math.PI * t / end) + (peak ? 7 : 0) + (t % 12 ? 2 : 0) + rnd() * 5;
        if (who === 'sax') tr.addSax(bar, beat, m, len / 12, Math.round(v)); else tr.addPf(bar, beat, [m], len / 12 * 0.92, Math.round(v));
      });
    }

    function finish(meta) {
      kit.sort((a, b) => b.vel - a.vel);
      const played = [], when = h => swingBeat(h.bar * meter + h.beat, swing) * 60 / bpm;
      for (const h of kit) { const t = when(h); if (!played.some(o => o.limb === h.limb && Math.abs(o.t - t) < 0.062)) { h.t = t; played.push(h); } }
      for (const h of played) tr.addDrum(h.bar, h.beat, h.midi, h.vel, h.len, h.limb);
      const built = tr.finalize(song.length);
      // One finger, one key: a repeated piano note is released before it is struck again.
      const held = {};
      built.pf = built.pf.filter(n => { const h = held[n[2]]; if (h && n[0] - h[0] < 0.03) return false; if (h && h[0] + h[1] > n[0] - 0.02) h[1] = +(n[0] - h[0] - 0.02).toFixed(4); held[n[2]] = n; return true; });
      // The chords make way for the tune: no comping note a half step from a held one.
      const long = built.sax.filter(n => n[1] >= 0.18);
      built.pf = built.pf.filter(n => !long.some(m => m[0] < n[0] + n[1] - 0.04 && m[0] + m[1] > n[0] + 0.04 && [1, -1, 13].includes(m[2] - n[2])));
      for (const list of [built.sax, built.bass]) list.forEach((n, i) => { const next = list[i + 1]; if (next && n[0] + n[1] > next[0] - 0.004) n[1] = +Math.max(0.03, next[0] - n[0] - 0.004).toFixed(4); });
      return buildQuartet({ composer: 'Fnesemu Jazz Quartet', ...meta, bpm, swing, meter, chords: [[0, song.length, song]], solos }, built);
    }
    return { ...tr, song, section, hit, line, comp, chordHit, left, walk, bassRiff, swingTime, samba, fill, drumsAlone, tutti, solo, finish };
  }
  
  // ---- 4. Dash for the Door (B♭, 32-bar AABA, 264 BPM) --------------------------
  function dashForTheDoor() {
    const b = quick({ bpm: 264, swing: 0.58, seed: 2640 });
    const A6 = 'Bb:maj G:alt|C:min F:dom|D:min G:alt|C:min F:dom|Bb:dom|Eb:maj E:dim';
    const FORM = chart([`${A6}|D:min G:alt|C:min F:dom`, `${A6}|C:min F:dom|Bb:maj`, 'D:dom|D:dom|G:dom|G:dom|C:dom|C:dom|F:dom|F:alt', `${A6}|C:min F:dom|Bb:maj`].join('|'));
    const body = 'r/.5 F4/.5 Bb4/.5 D5/.5 F5/.5 D5/.5 B4/.5 Ab4/.5 | G4/.5 C5/.5 Eb5/.5 G5/.5 A5/.5 F5/.5 Eb5/.5 C5/.5 | D5/1 r/.5 A4/.5 Bb4/.5 B4/.5 D5/.5 F5/.5 | Eb5/.5 D5/.5 C5/1 r/.5 Eb5/1 r/.5 | D5/.5 F5/.5 Ab5/1 r/.5 F5/.5 D5/.5 Bb4/.5 | G4/.5 Bb4/.5 Eb5/1 r/.5 E5/.5 G5/.5 E5/.5';
    const A1 = `${body} | F5/.5 D5/.5 A4/.5 F4/.5 G4/.5 B4/.5 Eb5/.5 D5/.5 | C5/1 r/.5 Bb4/.5 A4/.5 C5/.5 r/1`, A2 = `${body} | Eb5/.5 C5/.5 G4/.5 Bb4/.5 A4/.5 C5/.5 Eb5/.5 C5/.5 | Bb4/.5 r/1 Bb4/.5 r/2`;
    const BR = 'F#5/1.5 A5/.5 r/2 | r/.5 F#5/.5 E5/.5 D5/.5 C5/.5 A4/.5 F#4/.5 A4/.5 | B4/1.5 D5/.5 r/2 | r/.5 B4/.5 C5/.5 C#5/.5 D5/.5 F5/.5 E5/.5 D5/.5 | E5/1.5 G5/.5 r/2 | r/.5 E5/.5 D5/.5 C5/.5 Bb4/.5 G4/.5 E4/.5 G4/.5 | A4/1.5 C5/.5 r/2 | r/.5 A4/.5 C5/.5 Eb5/.5 Gb5/.5 F5/.5 Db5/.5 A4/.5';
    const head = (c0, level) => {
      b.line('sax', c0, [A1, A2, BR, A2].join('|'), { vel: 92 + 6 * level });
      for (const s of [0, 8, 24]) { b.walk(c0 + s, 7); b.swingTime(c0 + s, 7, level); b.comp(c0 + s, 7, { vel: 70 }); }
      b.walk(c0 + 7, 1); b.swingTime(c0 + 7, 1, level, { crash: false }); b.fill(c0 + 7, 0);
      for (const s of [15, 31]) { b.tutti(c0 + s, [[0, .5], [1.5, .5]], { crash: [1] }); b.fill(c0 + s, s % 3, 2, 92); }
      // The bridge answers itself: stabs, then the line over walking time.
      for (let i = 16; i < 24; i++) if (i % 2) { b.walk(c0 + i, 1); b.swingTime(c0 + i, 1, level, { crash: false, bell: true }); } else { b.tutti(c0 + i, [[0, 1.4], [1.5, .5]], { crash: [1] }); b.hit(c0 + i, 2.5, 38, 78, 'LH'); b.hit(c0 + i, 3, 41, 84, 'RH'); b.hit(c0 + i, 3.5, 38, 88, 'LH'); }
    };
    const band = (c0, n, level, who) => {
      b.walk(c0, n, 86 + 8 * level); for (let i = 0; i < n; i += 8) { b.swingTime(c0 + i, 8, level, { bell: i === 16 }); b.fill(c0 + i + 7, i / 8 + c0, level > 0.7 ? 2 : 1); }
      if (who === 'sax') b.comp(c0, n, { vel: 64 + 10 * level }); else b.left(c0, n);
    };
    // Eight bars of drums, then in.
    const intro = b.section(FORM.slice(8, 16)); b.drumsAlone(intro, 6, 2);
    b.tutti(intro + 6, [[0, .5], [1.5, .5], [2.5, .5]], { crash: [2] }); b.tutti(intro + 7, [[.5, .5], [1.5, .5]], { crash: [1] }); b.fill(intro + 7, 1);
    head(b.section(FORM), 0.6);
    const s1 = b.section([...FORM, ...FORM]); b.solo('dash-sax', 'sax', s1, 64, 'WardellGray', { level: 0.7 }); band(s1, 32, 0.55, 'sax'); band(s1 + 32, 32, 0.9, 'sax');
    const p1 = b.section(FORM); b.solo('dash-piano', 'piano', p1, 32, 'TommyFlanagan', { level: 0.6 }); band(p1, 32, 0.5, 'piano');
    const f = b.section(FORM);
    for (const k of [0, 1, 2, 3]) { const c0 = f + k * 8; b.solo('dash-four-' + k, k % 2 ? 'piano' : 'sax', c0, 4, k % 2 ? 'RedGarland' : 'WardellGray', { level: 0.95 }); band(c0, 4, 0.9, k % 2 ? 'piano' : 'sax'); b.drumsAlone(c0 + 4, 4, k * 3 + 1); }
    head(b.section(FORM), 0.95);
    const tag = b.section(chart('C:min F:dom|D:min G:alt|C:min F:dom|D:min G:alt|C:min F:dom|Bb:maj|Bb:maj'));
    b.line('sax', tag, 'Eb5/.5 C5/.5 G4/.5 Bb4/.5 A4/.5 C5/.5 Eb5/.5 C5/.5 | F5/.5 D5/.5 A4/.5 F4/.5 G4/.5 B4/.5 Eb5/.5 D5/.5 | Eb5/.5 C5/.5 G4/.5 Bb4/.5 A4/.5 C5/.5 Eb5/.5 C5/.5 | F5/.5 D5/.5 A4/.5 F4/.5 G4/.5 B4/.5 Eb5/.5 D5/.5 | C5/.5 Eb5/.5 G5/.5 Bb4/.5 A4/.5 C5/.5 Eb5/.5 G5/.5', { vel: 98 });
    b.walk(tag, 5, 94); b.swingTime(tag, 5, 0.95); b.comp(tag, 5, { vel: 76 }); b.fill(tag + 4, 2);
    b.tutti(tag + 5, [[0, .5], [1.5, .5]], { sax: ['F5', 'Bb4'], crash: [1], vel: 104 }); b.tutti(tag + 6, [[.5, 3]], { sax: ['D5'], crash: [0], vel: 106 });
    return b.finish({ id: 'dash-for-the-door', title: 'Dash for the Door', opus: 'Bebop in B♭ · 32-bar AABA, solos, fours with the drums · 264 BPM', fifths: -2 });
  }

  // ---- 5. Salt on the Rim (D minor, samba, 224 BPM) ------------------------------
  function saltOnTheRim() {
    const b = quick({ bpm: 224, swing: 0.5, seed: 2242 });
    const A = 'D:min|D:min|G:min|G:min C:dom|F:maj|Bb:maj|E:hdim|A:alt', B = 'G:min|C:dom|F:maj|F:maj|B:hdim|E:alt|A:sus|A:alt', FORM = chart([A, A, B, A].join('|'));
    const hA = 'A4/1 r/.5 D5/1 F5/.5 E5/1 | D5/.5 r/.5 A4/.5 D5/1.5 r/1 | Bb4/1 r/.5 D5/1 G5/.5 F5/1 | E5/.5 r/.5 D5/.5 C5/1.5 r/1 | A4/.5 C5/.5 E5/.5 C5/1 A4/.5 C5/1 | D5/.5 F5/.5 A5/1.5 F5/.5 D5/1 | E5/1 r/.5 D5/1 Bb4/.5 G4/1 | A4/.5 C#5/.5 F5/.5 E5/1.5 r/1';
    const hB = 'r/.5 G4/.5 Bb4/.5 D5/.5 F5/1.5 D5/.5 | E5/.5 D5/.5 Bb4/.5 G4/1.5 r/1 | r/.5 C5/.5 E5/.5 G5/.5 F5/1 E5/1 | r/.5 F5/.5 D5/.5 C5/.5 A4/1.5 r/.5 | r/.5 B4/.5 D5/.5 F5/.5 A5/1 G5/1 | G#5/.5 E5/.5 D5/.5 B4/.5 G4/1 E4/1 | D5/.5 r/.5 E5/.5 r/.5 G5/.5 r/.5 A5/1 | G5/.5 F5/.5 E5/.5 C#5/.5 Bb4/1 A4/1';
    const BASS = [[[0, 'R', 1.4], [1.5, 'F', .45], [2, 'F', 1.4], [3.5, 'R', .45]], [[0, 'R', 1.4], [1.5, 'O', .45], [2, 'F', 1.4], [3.5, 'R', .45]]];
    const PF = [[[0, .4], [1, .4], [2.5, .4], [3.5, .9]], [[1, .4], [1.5, .4], [3, .4]]];
    const piano = (c0, n, vel) => { for (let i = 0; i < n; i++) for (const [x, len] of PF[i % 2]) b.chordHit(c0 + i, x, len, vel + (x % 1 ? 5 : 0), 65); };
    const back = (c0, n, level, who) => {
      b.bassRiff(c0, n, BASS, 84 + 8 * level); for (let i = 0; i < n; i += 8) { b.samba(c0 + i, Math.min(8, n - i), level, { ride: level > 0.65 }); b.fill(c0 + Math.min(n, i + 8) - 1, i / 8, level > 0.7 ? 2 : 1); }
      if (who === 'piano') b.left(c0, n, 58); else piano(c0, n, 62 + 10 * level);
    };
    const intro = b.section(chart('D:min|E:hdim A:alt|D:min|E:hdim A:alt|D:min|E:hdim A:alt|D:min|A:alt'));
    b.samba(intro, 8, 0.35); b.bassRiff(intro + 2, 6, BASS, 80); piano(intro + 4, 4, 64); b.fill(intro + 7, 1);
    const head = (c0, level) => { b.line('sax', c0, [hA, hA, hB, hA].join('|'), { vel: 90 + 8 * level }); back(c0, 32, level, 'sax'); };
    head(b.section(FORM), 0.5);
    const s1 = b.section(FORM); b.solo('salt-sax', 'sax', s1, 32, 'CannonballAdderley', { level: 0.65 }); back(s1, 32, 0.65, 'sax');
    const p1 = b.section([...FORM, ...FORM]); b.solo('salt-piano', 'piano', p1, 64, 'KennyBarron', { level: 0.7 }); back(p1, 32, 0.5, 'piano'); back(p1 + 32, 32, 0.85, 'piano');
    // Batucada: the drums alone, then the bass walks back in underneath.
    const d = b.section(FORM.slice(0, 16)); b.samba(d, 16, 0.9); b.drumsAlone(d + 4, 4, 1); b.drumsAlone(d + 12, 3, 4); b.bassRiff(d + 8, 8, BASS, 92); b.fill(d + 15, 2, 4, 92);
    head(b.section(FORM), 0.95);
    const tag = b.section(chart('Bb:maj|A:alt|Bb:maj|A:alt|D:min|D:min'));
    for (const i of [0, 2]) { b.line('sax', tag + i, 'D5/.5 F5/.5 A5/1.5 F5/.5 D5/1 | C#5/.5 E5/.5 G5/.5 F5/1.5 r/1', { vel: 100 }); }
    back(tag, 4, 0.95, 'sax');
    b.tutti(tag + 4, [[0, .5], [1, .5], [2.5, .5], [3.5, .5]], { sax: ['D5', 'F5', 'A5', 'E5'], crash: [3], vel: 104 }); b.tutti(tag + 5, [[1, 2.5]], { sax: ['D5'], crash: [0], vel: 106 });
    return b.finish({ id: 'salt-on-the-rim', title: 'Salt on the Rim', opus: 'Samba in D minor · solos over the batucada · 224 BPM', fifths: -1 });
  }

  // ---- 6. Night Shift at the Foundry (F minor blues, 212 BPM) ----------------------
  function nightShift() {
    const b = quick({ bpm: 212, swing: 0.6, seed: 2123 });
    const FORM = chart('F:min|F:min|F:min|F:alt|Bb:min|Bb:min|F:min|F:min|Db:dom|C:alt|F:min|C:alt');
    const RIFF = 'F4/.5 Ab4/.5 r/.5 C5/.5 r/.5 B4/.5 Bb4/.5 Ab4/.5 | F4/.5 r/3.5 | F4/.5 Ab4/.5 r/.5 C5/.5 r/.5 Eb5/.5 C5/.5 Ab4/.5 | A4/.5 r/3.5 | Bb4/.5 Db5/.5 r/.5 F5/.5 r/.5 E5/.5 Eb5/.5 Db5/.5 | Bb4/.5 r/3.5 | C5/.5 Eb5/.5 r/.5 F5/.5 r/.5 Eb5/.5 C5/.5 Ab4/.5 | F4/.5 r/3.5 | Ab5/1.5 F5/.5 Db5/.5 B4/.5 Ab4/1 | G4/.5 Bb4/.5 Db5/.5 Eb5/.5 E5/1 C5/1 | F5/.5 r/.5 C5/.5 Ab4/.5 F4/1 r/1 | r/1.5 G4/.5 Bb4/.5 C5/.5 r/1';
    const ANSWER = [[1.5, .4], [2.5, .4], [3, .9]];
    const head = (c0, level) => {
      b.line('sax', c0, RIFF, { vel: 94 + 6 * level });
      for (let i = 0; i < 12; i++) {
        if (i < 8 && i % 2) { b.tutti(c0 + i, ANSWER, { crash: i === 7 ? [2] : [], vel: 92 + 6 * level }); b.hit(c0 + i, 1, 44, 80, 'LF'); }
        else { b.walk(c0 + i, 1, 90); b.swingTime(c0 + i, 1, level, { crash: i === 0 || i === 8 }); if (i >= 8) b.comp(c0 + i, 1, { vel: 74 }); }
      }
      b.fill(c0 + 11, c0, 2);
    };
    const band = (c0, level, who, { stops = false } = {}) => {
      // A stop-time chorus: one hit a bar for eight bars, the soloist alone between.
      if (stops) { for (let i = 0; i < 8; i++) { b.tutti(c0 + i, i % 4 === 3 ? [[0, .4], [2.5, .4], [3.5, .4]] : [[0, .4]], { vel: 96 }); b.hit(c0 + i, 1, 44, 76, 'LF'); b.hit(c0 + i, 3, 44, 76, 'LF'); } }
      const from = stops ? 8 : 0; b.walk(c0 + from, 12 - from, 86 + 8 * level); b.swingTime(c0 + from, 12 - from, level); b.fill(c0 + 11, c0 / 12, 2);
      if (who === 'sax') b.comp(c0 + from, 12 - from, { vel: 66 + 10 * level }); else b.left(c0 + from, 12 - from);
    };
    // Hammers: a pedal figure in bass and piano's left hand over the tom-toms.
    const intro = b.section(chart('F:min|F:min|F:min|F:min|F:min|F:min|F:min|C:alt'));
    for (let i = 0; i < 8; i++) {
      if (i < 7) b.line('bass', intro + i, i % 2 ? 'F2/.5 r/.5 F2/.5 Ab2/.5 r/.5 Bb2/.5 B2/.5 C3/.5' : 'F2/.5 r/.5 F2/.5 Ab2/.5 r/.5 G2/.5 F2/1', { vel: 90 });
      for (const [x, id, v] of [[0, 41, 92], [1, 38, 60], [1.5, 41, 84], [2.5, 48, 84], [3, 41, 90], [3.5, 38, 64]]) if (i < 7) b.hit(intro + i, x, id, v - 14 + 3 * i, id === 41 ? 'RH' : 'LH');
      for (const x of [1, 3]) b.hit(intro + i, x, 44, 74, 'LF'); if (i < 7) { b.hit(intro + i, 0, 36, 92, 'RF'); b.hit(intro + i, 2.5, 36, 80, 'RF'); }
      if (i >= 4 && i < 7) for (const [x, len] of [[1.5, .4], [3.5, .4]]) b.chordHit(intro + i, x, len, 76, 66);
    }
    b.tutti(intro + 7, [[0, .5], [1, .5], [2.5, .5]], { crash: [2] }); b.fill(intro + 7, 1, 1);
    head(b.section(FORM), 0.6); head(b.section(FORM), 0.75);
    const s = b.section([...FORM, ...FORM, ...FORM, ...FORM]); b.solo('shift-sax', 'sax', s, 48, 'JackieMcLean', { level: 0.75 }); band(s, 0.5, 'sax'); band(s + 12, 0.7, 'sax', { stops: true }); band(s + 24, 0.8, 'sax'); band(s + 36, 1, 'sax');
    const p = b.section([...FORM, ...FORM, ...FORM]); b.solo('shift-piano', 'piano', p, 36, 'RedGarland', { level: 0.65 }); band(p, 0.45, 'piano'); band(p + 12, 0.65, 'piano', { stops: true }); band(p + 24, 0.85, 'piano');
    const f = b.section([...FORM, ...FORM]);
    for (const k of [0, 1, 2]) { const c0 = f + 8 * k; b.solo('shift-four-' + k, 'sax', c0, 4, 'JackieMcLean', { level: 1 }); b.walk(c0, 4, 94); b.swingTime(c0, 4, 0.95); b.comp(c0, 4, { vel: 76 }); b.drumsAlone(c0 + 4, 4, k * 2); }
    head(b.section(FORM), 0.95); head(b.section(FORM), 1);
    const tag = b.section(chart('Db:dom|C:alt|Db:dom|C:alt|F:min|F:min'));
    b.line('sax', tag, 'Ab5/1.5 F5/.5 Db5/.5 B4/.5 Ab4/1 | G4/.5 Bb4/.5 Db5/.5 Eb5/.5 E5/1 C5/1 | Ab5/1.5 F5/.5 Db5/.5 B4/.5 Ab4/1 | G4/.5 Bb4/.5 Db5/.5 Eb5/.5 E5/1 G5/1', { vel: 100 });
    b.walk(tag, 4, 94); b.swingTime(tag, 4, 1); b.comp(tag, 4, { vel: 78 }); b.fill(tag + 3, 0);
    b.tutti(tag + 4, [[0, .5], [1.5, .4], [2.5, .4], [3, .9]], { sax: ['F5', 'Eb5', 'C5', 'Ab4'], vel: 102 }); b.tutti(tag + 5, [[.5, 3]], { sax: ['F4'], crash: [0], vel: 106 });
    return b.finish({ id: 'night-shift', title: 'Night Shift at the Foundry', opus: 'Hard-bop blues in F minor · call and response, stop-time choruses · 212 BPM', fifths: -4 });
  }

  // ---- 7. Carousel with No Brakes (G minor, 3/4, 228 BPM) --------------------------
  function carousel() {
    const b = quick({ bpm: 228, swing: 0.6, meter: 3, seed: 2283 });
    const A = 'G:min|G:min|C:dom|C:dom|G:min|G:min|C:dom|C:dom|Eb:maj|Eb:maj|A:hdim|D:alt|G:min|E:hdim|A:alt|D:alt', B = 'C:min|F:dom|Bb:maj|Eb:maj|A:hdim|D:alt|G:min|G:alt|C:min|F:dom|Bb:maj|Eb:maj|A:hdim|D:alt|G:min|D:alt', FORM = chart(A + '|' + B);
    const TUNE = 'D5/1.5 Bb4/.5 G4/1 | A4/.5 Bb4/.5 D5/2 | E5/1.5 C5/.5 Bb4/1 | G4/.5 Bb4/.5 C5/2 | D5/1.5 Bb4/.5 G4/1 | A4/.5 Bb4/.5 F5/2 | E5/.5 G5/.5 E5/.5 C5/.5 Bb4/1 | C5/2 r/1 | G5/1.5 F5/.5 D5/1 | Bb4/.5 D5/.5 G5/2 | Eb5/1.5 C5/.5 A4/1 | F#4/.5 A4/.5 C5/.5 Eb5/.5 D5/1 | Bb4/1 D5/1 G5/1 | G5/.5 E5/.5 D5/.5 Bb4/.5 G4/1 | C#5/.5 E5/.5 G5/.5 F5/.5 E5/1 | Eb5/1 D5/1 r/1 | r/.5 G4/.5 C5/.5 Eb5/.5 G5/1 | F5/1 r/.5 Eb5/.5 C5/.5 A4/.5 | r/.5 F4/.5 Bb4/.5 D5/.5 F5/1 | G5/1 r/.5 D5/.5 Bb4/.5 G4/.5 | r/.5 A4/.5 C5/.5 Eb5/.5 G5/1 | F#5/1 r/.5 Eb5/.5 C5/.5 A4/.5 | Bb4/1.5 D5/1.5 | B4/1.5 F5/1.5 | Eb5/1.5 D5/.5 C5/1 | A4/.5 C5/.5 Eb5/.5 G5/.5 F5/1 | D5/1.5 C5/.5 Bb4/1 | G4/.5 Bb4/.5 D5/.5 F5/.5 G5/1 | Eb5/1 C5/1 A4/1 | F#5/1 Eb5/1 C5/1 | Bb4/.5 D5/.5 G5/2 | r/3';
    const band = (c0, n, level, who) => {
      b.walk(c0, n, 84 + 8 * level); for (let i = 0; i < n; i += 8) { b.swingTime(c0 + i, Math.min(8, n - i), level, { bell: i >= 16 && level > 0.6 }); b.fill(c0 + Math.min(n, i + 8) - 1, i / 8 + c0, level > 0.7 ? 2 : 1); }
      if (who === 'sax') b.comp(c0, n, { vel: 66 + 8 * level }); else b.left(c0, n, 60);
    };
    // Intro: the organ-grinder's two-against-three in piano and bass.
    const intro = b.section(chart('G:min|G:min|C:dom|C:dom|G:min|G:min|C:dom|D:alt'));
    const two = (c0, n, vel) => { for (let i = 0; i < n; i++) { for (const x of [0, 1.5]) b.chordHit(c0 + i, x, 0.9, vel + (x ? 6 : 0), 67); } b.bassRiff(c0, n, [[[0, 'R', 1.4], [1.5, 'F', 1.4]], [[0, 'O', 1.4], [1.5, 'F', 1.4]]], vel + 16); };
    two(intro, 8, 66); b.swingTime(intro + 2, 6, 0.4, { crash: false }); b.fill(intro + 7, 0, 2);
    const head = (c0, level) => { b.line('sax', c0, TUNE, { vel: 88 + 8 * level }); two(c0, 8, 66 + 6 * level); for (const s of [0, 8, 16, 24]) { b.swingTime(c0 + s, 8, level); b.fill(c0 + s + 7, s / 8, s === 24 ? 3 : 1); } b.walk(c0 + 8, 24, 86); b.comp(c0 + 8, 24, { vel: 70 }); };
    head(b.section(FORM), 0.5);
    const s = b.section([...FORM, ...FORM]); b.solo('carousel-sax', 'sax', s, 64, 'JoeHenderson', { level: 0.7 }); band(s, 32, 0.55, 'sax'); band(s + 32, 32, 0.9, 'sax');
    const p = b.section([...FORM, ...FORM]); b.solo('carousel-piano', 'piano', p, 64, 'BillEvans', { level: 0.65 }); band(p, 32, 0.45, 'piano'); band(p + 32, 32, 0.8, 'piano');
    head(b.section(FORM), 0.9);
    const tag = b.section(chart('Eb:maj|D:alt|Eb:maj|D:alt|Eb:maj|D:alt|G:min|G:min'));
    b.line('sax', tag, 'G5/1.5 F5/.5 D5/1 | F#5/1 Eb5/1 C5/1 | G5/1.5 F5/.5 D5/1 | F#5/1 Eb5/1 C5/1 | Bb4/.5 D5/.5 F5/.5 G5/.5 A5/1 | F#5/1 Eb5/1 C5/1', { vel: 98 });
    band(tag, 6, 0.95, 'sax'); b.tutti(tag + 6, [[0, 1.2], [1.5, 1.2]], { sax: ['Bb4', 'D5'], vel: 100 }); b.tutti(tag + 7, [[0, 2.8]], { sax: ['G5'], crash: [0], vel: 104 });
    return b.finish({ id: 'carousel-no-brakes', title: 'Carousel with No Brakes', opus: 'Fast jazz waltz in G minor · two against three · 228 BPM', fifths: -2 });
  }

  // ---- 8. Blackout on Sixth (E dorian, 32-bar AABA, 288 BPM) -------------------------
  function blackout() {
    const b = quick({ bpm: 288, swing: 0.56, seed: 2885 });
    const E8 = Array(8).fill('E:min').join('|'), G8 = Array(8).fill('G:min').join('|'), FORM = chart([E8, E8, G8, E8].join('|'));
    const hA = 'E4/.5 G4/.5 A4/.5 B4/.5 D5/1 r/1 | r/.5 D5/.5 E5/.5 D5/.5 B4/.5 A4/.5 G4/1 | E4/.5 G4/.5 A4/.5 B4/.5 E5/1 r/1 | r/.5 F#5/.5 G5/.5 F#5/.5 E5/.5 D5/.5 B4/1 | E4/.5 G4/.5 A4/.5 B4/.5 D5/1 r/1 | r/.5 G5/.5 F#5/.5 D5/.5 E5/.5 B4/.5 A4/1 | B4/.5 r/1 B4/.5 r/1 A4/.5 B4/.5 | r/.5 D5/.5 E5/1 r/2';
    const hB = 'G5/3 F5/1 | D5/1 Bb4/3 | C5/3 D5/1 | F5/4 | G5/3 F5/1 | D5/1 Bb4/2 A4/1 | G4/.5 Bb4/.5 C5/.5 D5/.5 F5/.5 D5/.5 C5/.5 Bb4/.5 | D5/.5 F5/.5 G5/1 r/.5 G5/.5 F#5/1';
    // Quartal stacks slide in parallel, as modal pianists do.
    const quartal = (bar, beat, len, vel, step) => { const c = b.song[bar][0], r = 52 + ((c.root - 52) % 12 + 12) % 12; const set = c.scale.map(x => x + c.root), up = k => { let m = r - 1, n = -1; while (n < k) { m++; if (set.some(x => (m - x + 120) % 12 === 0)) n++; } return m; }; b.addPf(bar, beat, [up(step), up(step + 3), up(step + 6)], len, vel); };
    const CELLS = [[[0, 1.4, 0], [1.5, .9, 1]], [[.5, .4, 2], [2.5, .9, 1]], [[1.5, .4, 0], [3.5, .4, 1]], [[1, .4, 3], [2.5, .4, 2]], [[2.5, 1.3, 0]], []];
    const comp = (c0, n, vel) => { for (let i = 0; i < n; i++) for (const [x, len, step] of CELLS[(i * 5 + c0 * 3 + (i >> 2)) % CELLS.length]) quartal(c0 + i, x, len, vel + (x % 1 ? 4 : 0) + (i % 3), step); };
    const PEDAL = [[[0, 'R', .9], [1.5, 'R', .4], [2, 'F', .9], [3, 'O', .9]], [[0, 'R', .9], [1, 'F', .9], [2.5, 'O', .4], [3, 'F', .9]]];
    const band = (c0, n, level, who) => {
      for (let i = 0; i < n; i += 8) { if (level > 0.8 && i % 32 === 16) b.bassRiff(c0 + i, 8, PEDAL, 96); else b.walk(c0 + i, 8, 88 + 8 * level); b.swingTime(c0 + i, 8, level, { bell: i % 32 === 16 }); b.fill(c0 + i + 7, i / 8 + c0, level > 0.7 ? 3 : 1); }
      if (who === 'sax') comp(c0, n, 64 + 12 * level); else for (let i = 0; i < n; i += 2) { quartal(c0 + i, i % 4 ? 1.5 : 0, .8, 60, i % 8 ? 0 : 1); }
    };
    const intro = b.section(chart([E8, E8].join('|')));
    b.bassRiff(intro, 16, PEDAL, 88); b.swingTime(intro, 8, 0.3, { crash: false }); b.swingTime(intro + 8, 8, 0.6); comp(intro + 8, 7, 68); b.fill(intro + 7, 0, 1); b.fill(intro + 15, 1, 4);
    const head = (c0, level) => {
      b.line('sax', c0, [hA, hA, hB, hA].join('|'), { vel: 92 + 8 * level });
      for (const s of [0, 8, 24]) { b.line('piano', c0 + s, hA, { vel: 78, shift: 12 }); b.swingTime(c0 + s, 6, level); b.walk(c0 + s, 6, 92); b.tutti(c0 + s + 6, [[0, .4], [1.5, .4], [3, .4], [3.5, .4]], { vel: 96 }); b.tutti(c0 + s + 7, [[.5, .4], [1, .9]], { crash: [1], vel: 98 }); b.fill(c0 + s + 7, s / 8, 2); }
      b.bassRiff(c0 + 16, 8, PEDAL, 94); b.swingTime(c0 + 16, 8, level, { bell: true }); comp(c0 + 16, 8, 74); b.fill(c0 + 23, 2, 2);
    };
    head(b.section(FORM), 0.7);
    const s = b.section([...FORM, ...FORM]); b.solo('blackout-sax', 'sax', s, 64, 'KennyGarrett', { level: 0.85 }); band(s, 32, 0.6, 'sax'); band(s + 32, 32, 1, 'sax');
    const p = b.section(FORM); b.solo('blackout-piano', 'piano', p, 32, 'CedarWalton', { level: 0.75 }); band(p, 32, 0.7, 'piano');
    const d = b.section(FORM.slice(0, 16)); b.drumsAlone(d, 15, 3); b.tutti(d + 15, [[.5, .4], [1.5, .4], [2.5, .4]], { crash: [2], vel: 100 }); b.fill(d + 15, 1, 1);
    head(b.section(FORM), 1);
    const tag = b.section(chart([E8].join('|')));
    b.line('sax', tag, 'B4/.5 r/1 B4/.5 r/1 A4/.5 B4/.5 | r/.5 D5/.5 E5/1 r/2 | B4/.5 r/1 B4/.5 r/1 A4/.5 B4/.5 | r/.5 E5/.5 G5/1 r/2 | E4/.5 G4/.5 A4/.5 B4/.5 D5/.5 E5/.5 F#5/.5 G5/.5', { vel: 102 });
    for (const i of [0, 2]) { b.tutti(tag + i, [[0, .4], [1.5, .4], [3, .4], [3.5, .4]], { vel: 100 }); b.tutti(tag + i + 1, [[.5, .4], [1, .9]], { crash: [1], vel: 102 }); b.fill(tag + i + 1, i, 2); }
    b.walk(tag + 4, 1, 96); b.fill(tag + 4, 1, 4, 90); b.tutti(tag + 5, [[0, .4], [1.5, .4]], { sax: ['A5', 'E5'], crash: [1], vel: 106 }); b.drumsAlone(tag + 6, 1, 2); b.tutti(tag + 7, [[0, 3.6]], { sax: ['E5'], crash: [0], vel: 110 });
    return b.finish({ id: 'blackout-on-sixth', title: 'Blackout on Sixth', opus: 'Modal burner in E dorian · solos and an open drum break · 288 BPM', fifths: 2 });
  }

  window.ENSEMBLE_SONGS.jazzquartet = [blueLantern, afterTheLastTrain, snowOnThePlatform, dashForTheDoor(), saltOnTheRim(), nightShift(), carousel(), blackout()];
})();
