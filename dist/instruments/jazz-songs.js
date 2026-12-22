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
      // harmony per chord change, and [fromBar, toBar, part] of each solo
      chords: meta.chords.flatMap(([from, to, bars]) => Array.from({ length: to - from }, (_, i) => bars[i % bars.length].map((c, j, all) => ({ beat: (from + i) * 4 + j * 4 / all.length, name: c.name, core: c.core.map(x => (c.root + x) % 12) }))).flat()),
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

  const SHELL = { maj: [4, 11], min: [3, 10], dom: [4, 10], alt: [4, 10], dim: [3, 9], sus: [5, 10] };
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
    chords: [[0, 4, [...blBars.slice(8)]], [4, 128, blBars]],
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
    chords: [[4, 36, alBars], [36, 68, alBars], [68, 100, alBars], [100, 132, alBars], [132, 164, alBars]],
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

  window.ENSEMBLE_SONGS.jazzquartet = [blueLantern, afterTheLastTrain, snowOnThePlatform];
})();
