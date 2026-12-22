'use strict';
/* Fusion band repertoire (alto sax · electric guitar · keyboards · electric
 * bass · drum kit) appended to window.ENSEMBLE_SONGS.fusion.
 *
 *  - Harbor Glass      original composition of this project, E major, 112 BPM
 *  - Copper Evening    original composition of this project, D minor, 92 BPM half-time shuffle
 *  - Bourrée in E minor  J. S. Bach (BWV 996, public domain), arranged for this band
 *
 * The songs are built from the charts below, deterministically (seeded timing
 * and velocity variation).
 *
 * Keyboard voices: in the keys part's audioNotes (= its song.notes), element 5
 * is 0 = electric piano (lower manual), 1 = synth lead, 2 = synth pad (upper
 * manual). Merged song.notes keep [t,d,midi,vel,partIndex,localIndex], so a
 * note's voice is song.parts[n[4]].audioNotes[n[5]][5]. */
(() => {
  window.ENSEMBLE_SONGS = window.ENSEMBLE_SONGS || {};

  const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const pcOf = s => (PC[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0) + 12) % 12;
  const midiOf = s => { const m = /^([A-G][#b]?)(\d)$/.exec(s); return (Number(m[2]) + 1) * 12 + PC[m[1][0]] + (m[1][1] === '#' ? 1 : m[1][1] === 'b' ? -1 : 0); };
  const mod = x => ((x % 12) + 12) % 12;
  const RANGE = { sax: [49, 80], eguitar: [40, 86], ebass: [28, 55], keys: [36, 96] };
  const fold = (m, [lo, hi]) => { while (m < lo) m += 12; while (m > hi) m -= 12; return m; };

  // ---- chords ---------------------------------------------------------------
  // tones: the chord's pitches (melody "ladder"); colour: what comping adds to the root.
  const QUALITY = {
    'maj9': { tones: [0, 2, 4, 7, 11], colour: [4, 11, 2] },
    'maj7': { tones: [0, 4, 7, 11], colour: [4, 7, 11] },
    'm9': { tones: [0, 2, 3, 7, 10], colour: [3, 10, 2] },
    'm11': { tones: [0, 3, 5, 7, 10], colour: [3, 10, 5] },
    'm7': { tones: [0, 3, 7, 10], colour: [3, 7, 10] },
    'm': { tones: [0, 3, 7], colour: [0, 3, 7] },
    'm7b5': { tones: [0, 3, 6, 10], colour: [3, 6, 10] },
    '13': { tones: [0, 2, 4, 7, 9, 10], colour: [4, 10, 9] },
    '13sus': { tones: [0, 2, 5, 7, 9, 10], colour: [5, 10, 9] },
    '9sus': { tones: [0, 2, 5, 7, 10], colour: [5, 10, 2] },
    '7#9': { tones: [0, 3, 4, 7, 10], colour: [4, 10, 3] },
    '7': { tones: [0, 4, 7, 10], colour: [4, 7, 10] },
    '': { tones: [0, 4, 7], colour: [0, 4, 7] },
  };
  function chord(name) {
    const [sym, slash] = name.split('/');
    const m = /^([A-G][#b]?)(.*)$/.exec(sym);
    const root = pcOf(m[1]), q = QUALITY[m[2]];
    if (!q) throw new Error('Unknown chord ' + name);
    const bass = slash ? pcOf(slash) : root;
    const tones = q.tones.map(i => mod(root + i));
    if (slash && !tones.includes(bass)) tones.push(bass);
    // for solos: the plain chord (1 3 5 7, sus: 1 4 5 7) and the colours over it
    const minor = q.tones.includes(3) && !q.tones.includes(4), sus = q.tones.includes(5) && !q.tones.includes(3) && !q.tones.includes(4);
    const has = i => q.tones.includes(i);
    const core = [0, sus ? 5 : minor ? 3 : has(4) ? 4 : 5, has(6) && !has(7) ? 6 : 7, has(10) ? 10 : has(11) ? 11 : 0].map(i => mod(root + i));
    const tension = (minor ? [2, 5] : m[2] === '7#9' ? [3, 8] : [2, 9]).map(i => mod(root + i));
    return { name, root, bass, tones, core, tension, colour: q.colour.map(i => mod(root + i)), fifth: mod(root + (m[2] === 'm7b5' ? 6 : 7)) };
  }
  // "Emaj9|D#m7b5 G#7#9" -> bars; two chords in a bar take two beats each.
  const bars = text => text.split('|').map(b => b.trim().split(/\s+/));

  // Guitar playability: distinct strings, fretted span of four frets at most.
  const STRINGS = [40, 45, 50, 55, 59, 64];
  function playable(pitches) {
    const p = [...pitches].sort((a, b) => a - b);
    const go = (i, used, lo, hi) => {
      if (i === p.length) return true;
      for (let s = 0; s < 6; s++) {
        const fret = p[i] - STRINGS[s];
        if (used & (1 << s) || fret < 0 || fret > 22) continue;
        const nlo = fret ? Math.min(lo, fret) : lo, nhi = fret ? Math.max(hi, fret) : hi;
        if (nhi - nlo <= 4 && go(i + 1, used | (1 << s), nlo, nhi)) return true;
      }
      return false;
    };
    return p.length <= 4 && go(0, 0, 99, -99);
  }

  // Close voicing of `pcs` whose centre is nearest `centre` (voice leading).
  function voicing(notes, centre, range, ok = () => true) {
    const pcs = [...notes].sort((a, b) => a - b);
    let best = null, cost = Infinity;
    for (let start = 0; start < pcs.length; start++) {
      for (let base = range[0]; base <= range[1]; base++) {
        if (mod(base) !== pcs[start]) continue;
        const v = [base];
        for (let k = 1; k < pcs.length; k++) { let m = v[k - 1] + 1; while (mod(m) !== pcs[(start + k) % pcs.length]) m++; v.push(m); }
        if (v.at(-1) > range[1] || !ok(v)) continue;
        const c = Math.abs(v.reduce((a, b) => a + b, 0) / v.length - centre);
        if (c < cost) { cost = c; best = v; }
      }
    }
    if (!best) throw new Error('No voicing for ' + pcs + ' in ' + range);
    return best;
  }

  // ---- the band -------------------------------------------------------------
  function band({ bpm, swing = 0.5, seed }) {
    const spb = 60 / bpm;
    let state = seed >>> 0;
    const rnd = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
    const events = { sax: [], eguitar: [], keys: [], ebass: [] }, solos = [], drums = [], chords = [], jitter = new Map();
    const sw = beat => { const f = beat - Math.floor(beat + 1e-6); return Math.abs(f - 0.5) < 0.02 ? Math.floor(beat + 1e-6) + swing : beat; };
    // One offset per part and written beat, so chords stay together.
    const offset = (part, beat) => { const k = part + ':' + beat.toFixed(3); if (!jitter.has(k)) jitter.set(k, (rnd() * 2 - 1) * 0.006); return jitter.get(k); };

    const chordAt = beat => { let c = chords[0]; for (const x of chords) { if (x.beat > beat + 1e-6) break; c = x; } return c; };
    const setChords = (bar, list) => list.forEach((names, i) => names.forEach((name, j) => chords.push({ beat: (bar + i) * 4 + j * 4 / names.length, ...chord(name) })));

    function add(part, beat, midi, len, vel, voice) {
      if (midi < RANGE[part][0] || midi > RANGE[part][1]) throw new Error(`${part} out of range: ${midi} at beat ${beat}`);
      const t0 = Math.max(0, sw(beat) * spb + offset(part + (voice ?? ''), beat)), t1 = sw(beat + len) * spb;
      const n = [+t0.toFixed(4), +Math.max(0.05, t1 - t0).toFixed(4), midi, Math.max(1, Math.min(127, Math.round(vel + (rnd() * 6 - 3))))];
      if (voice !== undefined) n.push(undefined, voice);
      events[part].push(n);
    }
    const hit = (beat, midi, vel, limb) => drums.push({ beat, midi, vel: Math.max(1, Math.min(127, Math.round(vel + (rnd() * 6 - 3)))), limb });

    // A written line: "B4/1 r/.5 D#5/.5 | ..." (beats; every bar adds up to 4).
    function line(part, bar, text, { vel = 92, shift = 0, voice, gate = 0.92 } = {}) {
      text.split('|').forEach((b, i) => {
        let beat = 0;
        for (const tok of b.trim().split(/\s+/)) {
          const [p, d] = tok.split('/'), len = Number(d);
          if (p !== 'r') add(part, (bar + i) * 4 + beat, midiOf(p) + shift, len * gate, vel + (beat % 2 === 0 ? 4 : 0), voice);
          beat += len;
        }
        if (Math.abs(beat - 4) > 1e-6) throw new Error(`Bar of ${beat} beats: ${b}`);
      });
    }
    // Chord-relative improvisation. A phrase is [beat, step, length, flag]:
    // step counts chord tones upward from `base`; flag 'a' plays the semitone
    // below (an approach into the next note).
    const ladder = (c, base, step, set = c.tones) => { let m = base; while (!set.includes(mod(m))) m++; for (let i = 0; i < step; i++) { do m++; while (!set.includes(mod(m))); } for (let i = 0; i > step; i--) { do m--; while (!set.includes(mod(m))); } return m; };
    const near = (want, set, avoid) => { for (let d = 0; d < 12; d++) for (const m of [want + d, want - d]) if (m !== avoid && set.includes(mod(m))) return m; return want; };
    // `loose` (solos) colours the line: tensions on some strong beats, enclosures
    // into long notes and, for the guitar, blue notes (without the bends).
    function phrase(part, bar, p, { base, up = 0, late = 0, vel = 90, voice, loose = false } = {}) {
      let prev = null, end = -1;
      p.forEach(([b, step, len, flag], i) => {
        const beat = bar * 4 + b + late, c = chordAt(beat), set = loose ? c.core : c.tones, strong = beat % 2 === 0;
        let midi;
        if (flag === 'a' && p[i + 1]) midi = ladder(chordAt(bar * 4 + p[i + 1][0] + late), base, p[i + 1][1] + up, set) - 1;
        else midi = ladder(c, base, step + up, set);
        if (loose && flag !== 'a') {
          if (strong && rnd() < 0.2) midi = near(midi, c.tension, prev);
          else if (!strong && part === 'eguitar' && rnd() < 0.25) midi = near(midi, [3, 6, 10].map(x => mod(c.root + x)), prev);
          else if (!strong && len <= 0.5 && rnd() < 0.3) midi = near(midi, c.tension, prev);
          if (len >= 0.75 && beat - end >= 0.5 && beat >= 0.5 && rnd() < 0.6) {
            add(part, beat - 0.5, fold(near(midi + 2, c.tones, midi), RANGE[part]), 0.22, vel - 8, voice);
            add(part, beat - 0.25, fold(midi - 1, RANGE[part]), 0.22, vel - 6, voice);
          }
        }
        add(part, beat, fold(midi, RANGE[part]), len * 0.9, vel + (b % 2 === 0 ? 6 : 0) + step, voice);
        prev = midi; end = beat + len;
      });
    }

    // Electric piano: left-hand shell, right-hand colour tones led by voice.
    let epCentre = 66, gtrCentre = 62;
    function ep(bar, rhythm, { vel = 66, shellOnly = false } = {}) {
      for (const [b, len] of rhythm) {
        const beat = bar * 4 + b, c = chordAt(beat);
        const root = fold(48 + c.bass, [43, 54]);
        add('keys', beat, root, len, vel - 4, 0);
        if (shellOnly) { add('keys', beat, fold(48 + c.colour[1], [root + 3, root + 14]), len, vel - 6, 0); continue; }
        const v = voicing(c.colour, epCentre, [57, 79]);
        epCentre = (v.reduce((a, x) => a + x, 0) / v.length + 66) / 2;
        for (const m of v) add('keys', beat, m, len, vel, 0);
      }
    }
    const pad = (bar, len = 4, vel = 48) => { const c = chordAt(bar * 4); for (const m of voicing(c.colour, 74, [67, 86])) add('keys', bar * 4, m, len - 0.1, vel, 2); };
    // Guitar comping: three-note shapes on the upper strings.
    function gtr(bar, rhythm, { vel = 68 } = {}) {
      for (const [b, len] of rhythm) {
        const beat = bar * 4 + b, v = voicing(chordAt(beat).colour, gtrCentre, [52, 76], playable);
        gtrCentre = (v.reduce((a, x) => a + x, 0) / v.length + 62) / 2;
        for (const m of v) add('eguitar', beat, m, len, vel, undefined);
      }
    }
    // Bass: patterns name chord degrees: R root, F fifth, O octave, A chromatic approach to the next root, G ghost.
    // A slapped song marks each note in n[5]: 1 thumb slap, 2 pop (the octaves), 3 dead slap. Its own dice, thrown
    // beside those of the fingered line it replaces (`instead`), leave the soloists' improvisations as they were.
    let slapState = seed ^ 0x5e3a;
    function slap(bar, pattern, { vel = 98, instead = pattern } = {}) {
      for (let i = 0; i < instead.length * 2; i++) rnd();
      const keep = state; state = slapState;
      bass(bar, pattern, { vel, slapped: true });
      slapState = state; state = keep;
    }
    function bass(bar, pattern, { vel = 92, slapped = false } = {}) {
      for (const [b, what, len] of pattern) {
        const beat = bar * 4 + b, c = chordAt(beat), low = slapped ? [28, 39] : [31, 42], root = fold(36 + c.bass, low); // the thumb likes the open E
        let m = root, v = vel;
        if (what === 'F') m = root + mod(c.fifth - c.bass);
        else if (what === 'O') { m = root + 12; v += 6; }
        else if (what === 'P') { const up = mod(c.colour[1] - c.bass); m = root + (up > 6 ? up : 12); v += 4; } // the seventh, or the octave again
        else if (what === '7') m = root + mod(c.colour[1] - c.bass);
        else if (what === 'A') { const next = chordAt(bar * 4 + 4) || c; m = fold(36 + next.bass, low) - 1; if (m < 28) m += 2; }
        else if (what === 'G') v = 46;
        add('ebass', beat, m, len, v + (b === 0 ? 6 : 0), slapped ? (what === 'G' ? 3 : what === 'O' || what === 'P' ? 2 : 1) : undefined);
      }
    }

    // ---- drums
    const HATS16 = [0, .25, .5, .75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5, 3.75];
    function groove(bar, kind, { kicks, crash = false, ride = false } = {}) {
      const at = bar * 4, cym = ride ? 51 : 42;
      if (kind === 'straight') {
        for (const b of HATS16) if (!(crash && b === 0)) hit(at + b, cym, b % 1 === 0 ? 76 : b % 0.5 === 0 ? 62 : 46, 'RH');
        hit(at + 1, 38, 96, 'LH'); hit(at + 3, 38, 98, 'LH');
        for (const b of [1.75, 2.25, 3.75]) hit(at + b, 38, 36, 'LH');
      } else if (kind === 'shuffle') {
        for (const b of [0, .5, 1, 1.5, 2, 2.5, 3, 3.5]) if (!(crash && b === 0)) hit(at + b, cym, b % 1 === 0 ? 76 : 56, 'RH');
        hit(at + 2, 38, 102, 'LH');
        for (const b of [.5, 1.5, 3.5]) hit(at + b, 38, 34, 'LH');
      } else if (kind === 'light') {
        for (const b of [0, .5, 1, 1.5, 2, 2.5, 3, 3.5]) hit(at + b, cym, b % 1 === 0 ? 66 : 48, 'RH');
        hit(at + 3, 38, 58, 'LH');
      }
      if (ride) { hit(at + 1, 44, 66, 'LF'); hit(at + 3, 44, 66, 'LF'); }
      for (const b of kicks) hit(at + b, 36, b === 0 ? 100 : 86, 'RF');
      if (crash) hit(at, 49, 102, 'RH');
    }
    // One-bar fill: groove on beats 1-2, then snare and toms on 16ths.
    function fill(bar, kind, kicks) {
      groove(bar, kind, { kicks: kicks.filter(b => b < 2) });
      for (let i = drums.length - 1; i >= 0 && drums[i].beat >= bar * 4 - 1e-6; i--) if (drums[i].beat >= bar * 4 + 2 - 1e-6 && drums[i].midi !== 36) drums.splice(i, 1);
      [38, 38, 48, 48, 41, 48, 41, 41].forEach((m, i) => hit(bar * 4 + 2 + i * 0.25, m, 70 + i * 5, i % 2 ? 'LH' : 'RH'));
      hit(bar * 4 + 3.5, 36, 88, 'RF');
    }
    // Band hits: everyone on the same rhythm, drums on kick and snare.
    function stabs(bar, rhythm, { crashAt = [], slapped = false } = {}) {
      for (const [b, len] of rhythm) {
        hit(bar * 4 + b, 36, 104, 'RF');
        if (crashAt.includes(b)) hit(bar * 4 + b, 49, 108, 'RH');
        hit(bar * 4 + b, 38, 100, 'LH');
        (slapped ? slap : bass)(bar, [[b, 'R', len]], { vel: 100 });
      }
    }

    function finish(meta, totalBars) {
      const duration = +(totalBars * 4 * spb + 1.6).toFixed(3);
      for (const part of Object.keys(events)) events[part].sort((a, b) => a[0] - b[0] || a[2] - b[2]);
      // While the other hand is on the upper manual (pad or lead), the electric
      // piano keeps only its left-hand shell (the two lowest notes).
      const upper = events.keys.filter(n => n[5]), piano = events.keys.filter(n => !n[5]);
      events.keys = events.keys.filter(n => {
        if (n[5] || !upper.some(u => u[0] < n[0] + n[1] - 0.02 && u[0] + u[1] > n[0] + 0.02)) return true;
        const chordNotes = piano.filter(m => Math.abs(m[0] - n[0]) < 0.02).map(m => m[2]).sort((a, b) => a - b);
        return n[2] === chordNotes[0] || (n[2] === chordNotes[1] && n[2] - chordNotes[0] <= 16);
      });
      // Monophonic lines never overlap; a repeated pitch is released before it is struck again.
      const trim = (list, same) => list.forEach((n, i) => {
        for (let j = i + 1; j < list.length && list[j][0] < n[0] + n[1] + 0.005; j++) {
          if (list[j][0] - n[0] < 0.02 || !same(n, list[j])) continue;
          n[1] = +(list[j][0] - n[0] - 0.005).toFixed(4); break;
        }
      });
      trim(events.sax, () => true); trim(events.ebass, () => true);
      trim(events.eguitar, () => true);
      trim(events.keys, (a, b) => a[2] === b[2] || (a[5] === 1 && b[5] === 1) || (a[5] === 0 && b[5] === 0) || (a[5] === 2 && b[5] === 2));
      drums.sort((a, b) => a.beat - b.beat || a.midi - b.midi);
      const last = {}, drumNotes = [], drumHits = [], targets = { 36: 'kick', 38: 'snare', 41: 'tomF', 42: 'hh', 44: 'hhPedal', 46: 'hh', 48: 'tomH', 49: 'crash', 51: 'ride', 53: 'rideBell' };
      for (const h of drums) {
        const t = Math.max(0, sw(h.beat) * spb + offset('drums' + h.limb, h.beat));
        if (last[h.limb] !== undefined && t - last[h.limb] < 0.045) continue;
        last[h.limb] = t;
        drumNotes.push([+t.toFixed(4), 0.18, h.midi, h.vel]);
        drumHits.push({ limb: h.limb, target: targets[h.midi], displayBeat: +h.beat.toFixed(4), midi: h.midi });
      }
      // Jitter can reorder simultaneous limbs: keep notes and hits sorted together.
      const order = drumNotes.map((_, i) => i).sort((a, b) => drumNotes[a][0] - drumNotes[b][0] || drumNotes[a][2] - drumNotes[b][2]);
      const sortedNotes = order.map(i => drumNotes[i]), sortedHits = order.map(i => drumHits[i]);
      const notesOf = { sax: events.sax, eguitar: events.eguitar, keys: events.keys, ebass: events.ebass, drums: sortedNotes };
      const mkSong = (id, notes, extra) => ({
        id, title: id, bpm, swing, duration, notes, timeSignature: [4, 4], keySignature: { fifths: meta.fifths },
        signatures: [{ beat: 0, numerator: 4, denominator: 4 }], tempos: [{ time: 0, beat: 0, bpm }],
        slurs: [], harmonics: [], maxPosition: 6, ...extra,
      });
      const parts = PARTS.map(p => ({
        ...p, stand: false, ...(meta.techniques?.[p.id] ? { technique: meta.techniques[p.id] } : {}),
        ...(p.writtenTranspose !== undefined ? { writtenFifths: meta.fifths + (p.writtenTranspose === 9 ? 3 : 0) } : {}),
        song: mkSong(`${meta.id}-${p.id}`, notesOf[p.id], p.id === 'drums' ? { hits: sortedHits } : {}),
        audioNotes: notesOf[p.id],
      }));
      const merged = [];
      parts.forEach((p, idx) => p.audioNotes.forEach((n, local) => merged.push([n[0], n[1], n[2], n[3], idx, local])));
      merged.sort((a, b) => a[0] - b[0] || a[4] - b[4] || a[5] - b[5]);
      return {
        ...meta, bpm, swing, duration, bars: totalBars,
        signatures: [{ beat: 0, numerator: 4, denominator: 4 }], keySignature: { fifths: meta.fifths },
        writtenTranspose: 9, writtenFifths: meta.fifths + 3,
        chords: chords.map(c => ({ beat: c.beat, name: c.name, tones: c.tones, core: c.core })),
        solos,
        parts, notes: merged, scoreNotes: events.sax,
      };
    }
    return { solos, setChords, chordAt, add, hit, line, phrase, ep, pad, gtr, bass, slap, groove, fill, stabs, finish };
  }

  const PARTS = [
    { id: 'sax', role: 'Alto Saxophone', kind: 'saxophone', pan: 0.2, writtenTranspose: 9, seat: { x: -0.45, z: -0.70, yaw: 0.10, scale: 1.00, female: false } },
    { id: 'eguitar', role: 'Electric Guitar', kind: 'eguitar', pan: -0.45, writtenTranspose: 12, seat: { x: 0.95, z: -0.45, yaw: -0.22, scale: 1.00, female: false } },
    { id: 'keys', role: 'Keyboards', kind: 'keys', pan: 0.55, seat: { x: -1.55, z: 0.70, yaw: 0.65, scale: 0.97, female: true } },
    { id: 'ebass', role: 'Electric Bass', kind: 'ebass', pan: -0.3, seat: { x: 1.95, z: 0.80, yaw: -0.35, scale: 1.00, female: false } },
    { id: 'drums', role: 'Drums', kind: 'drums', pan: 0, seat: { x: 0.00, z: 1.40, yaw: 0.00, scale: 1.00, female: false } },
  ];

  // Comping and bass figures shared by the charts.
  const EP_PUSH = [[0, 1.4], [1.5, 0.4], [2.5, 1.2]], EP_HOLD = [[0, 1.9], [2, 1.9]], EP_SKANK = [[0.5, 0.3], [1.75, 0.6], [3.5, 0.4]];
  const GTR_CHOP = [[0.5, 0.2], [1.5, 0.2], [2.75, 0.2], [3.5, 0.3]], GTR_ANSWER = [[1.75, 0.25], [2, 0.5], [3.25, 0.25]];
  // Phrases for the solos: a call, its answer, a climbing run, a long-note close.
  const CALL = [[0, 2, .5], [.5, 3, .5], [1, 4, .75], [1.75, 3, .25], [2, 2, 1], [4.5, 1, .25, 'a'], [4.75, 2, .25], [5, 4, 1.5]];
  const CLIMB = [[0, 0, .25], [.25, 1, .25], [.5, 2, .25], [.75, 3, .25], [1, 4, .5], [1.75, 2, .25], [2, 3, .25], [2.25, 4, .25], [2.5, 5, .25], [2.75, 6, .25], [3, 7, .75], [4, 6, .5], [4.75, 4, .25], [5, 5, .5], [5.5, 4, .25, 'a'], [5.75, 3, .25], [6, 4, 1]];
  const CRY = [[0, 6, 1.5], [1.75, 5, .25], [2, 6, .5], [2.75, 4, .25], [3, 5, .75], [4, 4, 2], [6.5, 2, .25, 'a'], [6.75, 3, .25], [7, 2, .75]];
  const SPARSE = [[1, 2, .25], [1.5, 2, .25], [2, 4, 1], [5, 3, .25], [5.5, 3, .25], [6, 1, 1.5]];
  const TRIPLETS = [[1, 1, 1 / 3], [4 / 3, 2, 1 / 3], [5 / 3, 3, 1 / 3], [2, 4, .5], [3.5, 2, .25], [3.75, 3, .25], [4, 5, .75], [5, 3, 1 / 3], [16 / 3, 2, 1 / 3], [17 / 3, 1, 1 / 3], [6, 2, 1]];
  // Three bars that spill over the barline, and a one-bar tag.
  const LONG = [[.75, 1, .25], [1, 2, .5], [1.5, 4, .75], [2.5, 3, .25], [2.75, 2, .25], [3, 3, 1.5], [5, 5, .5], [5.5, 4, .25], [5.75, 3, .25], [6, 4, .5], [7, 6, .75], [8, 5, 1.5], [10, 2, 1]];
  const TAG = [[.5, 3, .25], [.75, 4, .25], [1.5, 2, .5], [2, 3, 1.25]];
  // Eight-bar solo. Calm choruses: call, answer, a tag, a long line. Hot ones:
  // climb, triplets, cry, and the tag pushed off the beat.
  function solo8(b, part, bar, base, { voice, hot = false } = {}) {
    const o = { base, voice, loose: true };
    b.solos.push({ from: bar * 4, to: (bar + 8) * 4, part, voice: voice ?? null });
    if (hot) {
      b.phrase(part, bar, CLIMB, o);
      b.phrase(part, bar + 2, TRIPLETS, { ...o, up: 1 });
      b.phrase(part, bar + 4, CRY, { ...o, vel: 96 });
      b.phrase(part, bar + 6, TAG, { ...o, up: 2, late: 0.5 });
      b.phrase(part, bar + 7, TAG, { ...o, late: 0 });
    } else {
      b.phrase(part, bar, CALL, o);
      b.phrase(part, bar + 2, TAG, { ...o, up: 1, late: 1 });
      b.phrase(part, bar + 3, LONG, { ...o, vel: 92 });
      b.phrase(part, bar + 6, SPARSE, { ...o, up: 1 });
    }
  }

  // ---- 1. Harbor Glass -------------------------------------------------------
  function harborGlass() {
    const b = band({ bpm: 112, seed: 1121 });
    const INTRO = bars('Emaj9 | D/E | Cmaj9/E | B13sus');
    const A = bars('Emaj9 | D#m7b5 G#7#9 | C#m9 | Bm9 E13 | Amaj9 | G#m7 C#7#9 | F#m11 | B13sus');
    const B = bars('Gmaj9 | A/G | F#m9 | B7#9 | Cmaj9 | D/C | B13sus | B7#9');
    const KIME = bars('C#m9 | C9sus | Bm9 | A#m7b5 | Amaj9 | G#7#9 | F#m11 | B13sus');
    const CODA = bars('Emaj9 | D/E | Cmaj9/E | B13sus | Emaj9 | Emaj9');
    const form = [['intro', INTRO], ['intro2', INTRO], ['A1', A], ['A2', A], ['B', B], ['A3', A], ['saxA', A], ['saxB', B], ['gtrA', A], ['gtrB', B], ['synA', A], ['synB', B], ['kime', KIME], ['outB', B], ['outA', A], ['coda', CODA]];
    const at = {}; let bar = 0;
    for (const [name, chart] of form) { at[name] = bar; b.setChords(bar, chart); bar += chart.length; }
    const total = bar;

    const headA = 'r/.5 G#4/.5 B4/.5 D#5/.5 F#5/1 D#5/.5 B4/.5 | A4/1 r/.5 F#4/.25 A4/.25 C5/1 B4/1 | r/.5 E4/.25 G#4/.25 B4/.5 D#5/.5 E5/1.5 D#5/.5 | D5/.75 C#5/.25 B4/.5 F#4/.5 G#4/1.5 r/.5 | E5/1 C#5/.5 B4/.5 G#4/.75 B4/.25 C#5/1 | B4/.5 D#5/.5 F#5/1 F5/.75 G#5/.25 E5/1 | C#5/1.5 A4/.5 B4/.5 C#5/.5 E5/1 | E5/.5 C#5/.25 A4/.25 B4/2 r/1';
    const headB = 'B4/1.5 D5/.5 F#5/1 A5/.5 F#5/.5 | E5/1.5 C#5/.5 A4/2 | A4/.5 C#5/.5 E5/.5 G#5/.5 F#5/1.5 r/.5 | D#5/.5 D5/.5 D#5/.5 F#5/.5 A4/1 B4/1 | E5/1.5 G5/.5 B4/1 D5/1 | D5/.75 A4/.25 F#4/1 A4/.5 D5/.5 F#5/1 | E5/1 C#5/.5 B4/.5 E4/1 G#4/1 | D#4/.5 F#4/.5 A4/.5 B4/.5 D5/1.5 r/.5';

    for (const [name, chart] of form) {
      const s = at[name];
      chart.forEach((_, i) => {
        const n = s + i, last = i === chart.length - 1, crash = i === 0;
        const solo = /^(sax|gtr|syn)[AB]$/.test(name);
        if (name === 'kime') return;
        if (name === 'coda' && i >= 4) return;
        const kicks = i % 2 ? [0, 0.75, 2.25, 2.5] : [0, 1.5, 2.5];
        if (last) b.fill(n, 'straight', kicks);
        else b.groove(n, name.startsWith('intro') && s === 0 && i < 2 ? 'light' : 'straight', { kicks, crash, ride: /B$/.test(name) });
        const pattern = i % 2
          ? [[0, 'R', .5], [.75, 'O', .2], [1.5, 'G', .2], [2.25, 'R', .2], [2.5, 'F', .4], [3, '7', .4], [3.5, 'A', .4]]
          : [[0, 'R', .75], [1.5, 'R', .4], [2, 'G', .2], [2.5, 'O', .25], [2.75, '7', .2], [3.25, 'F', .25], [3.5, 'R', .4]];
        // Slapped in sixteenths: the thumb on the beat, pops with the snare, dead notes between.
        const funk = i % 4 === 3
          ? [[0, 'R', .4], [.75, 'R', .2], [1, 'O', .22], [1.5, 'G', .15], [1.75, 'P', .2], [2, 'R', .3], [2.5, 'G', .15], [2.75, 'R', .2], [3, 'O', .22], [3.25, 'G', .15], [3.5, 'A', .4]]
          : i % 2
            ? [[0, 'R', .45], [.75, 'G', .15], [1, 'O', .25], [1.5, 'R', .22], [1.75, 'P', .2], [2.25, 'R', .2], [2.5, 'F', .3], [3, 'O', .25], [3.5, 'A', .4]]
            : [[0, 'R', .6], [.75, 'G', .15], [1, 'O', .22], [1.5, 'R', .3], [2, 'G', .15], [2.25, 'R', .2], [2.5, '7', .3], [3, 'O', .25], [3.25, 'G', .15], [3.5, 'R', .4]];
        if (name === 'intro') b.slap(n, [[0, 'R', 3.5]], { vel: 84 }); else b.slap(n, funk, { instead: pattern });
        if (name.startsWith('intro')) {
          b.ep(n, EP_HOLD, { vel: 60 }); b.pad(n);
          if (name === 'intro2') b.phrase('eguitar', n, [[0, 4, .25], [.5, 2, .25], [.75, 3, .25], [1.5, 4, .25], [2, 5, .5], [2.75, 3, .25], [3.5, 2, .25]], { base: 59, vel: 70 });
        } else if (solo) {
          const who = name.slice(0, 3);
          b.ep(n, i % 2 ? EP_SKANK : EP_PUSH, { vel: 62, shellOnly: who === 'syn' });
          if (who !== 'gtr') b.gtr(n, i % 2 ? GTR_ANSWER : GTR_CHOP, { vel: 60 });
          else b.pad(n, 4, 42);
        } else {
          const synthLeads = name === 'B' || name === 'outB';
          b.ep(n, i % 2 ? EP_PUSH : EP_HOLD, { vel: 62, shellOnly: synthLeads });
          if (name === 'A1' || name === 'B' || name === 'outB') b.gtr(n, GTR_CHOP, { vel: 60 });
          if (name === 'coda') b.pad(n);
        }
      });
    }
    b.line('sax', at.A1, headA);
    b.line('eguitar', at.A2, headA, { vel: 90 });
    b.line('keys', at.B, headB, { voice: 1, vel: 86 });
    b.line('sax', at.A3, headA, { vel: 96 });
    b.line('eguitar', at.A3, headA, { vel: 84 });
    solo8(b, 'sax', at.saxA, 59); solo8(b, 'sax', at.saxB, 61, { hot: true });
    solo8(b, 'eguitar', at.gtrA, 57); solo8(b, 'eguitar', at.gtrB, 62, { hot: true });
    solo8(b, 'keys', at.synA, 64, { voice: 1 }); solo8(b, 'keys', at.synB, 66, { voice: 1, hot: true });

    // Kime: unison and harmonised hits, two bars of figure and answer.
    const HITS = [[0, .5], [.75, .25], [1.5, .75], [2.5, .25], [3, .25], [3.5, .4]];
    const RUN = [[0, 0, .25], [.25, 1, .25], [.5, 2, .25], [.75, 3, .25], [1, 4, .5], [1.5, 2, .5], [2, 4, .25], [2.25, 5, .25], [2.5, 6, .5], [3.5, 4, .4]];
    for (let i = 0; i < 8; i++) {
      const n = at.kime + i;
      if (i % 2 === 0) {
        b.stabs(n, HITS, { crashAt: [0, 3.5], slapped: true });
        for (const [beat, len] of HITS) { b.ep(n, [[beat, len]], { vel: 84 }); b.gtr(n, [[beat, len]], { vel: 82 }); b.phrase('sax', n, [[beat, 4 - Math.floor(beat), len]], { base: 59, vel: 100 }); }
      } else {
        b.groove(n, 'straight', { kicks: [0, 1.5, 2.5] });
        b.slap(n, [[0, 'R', .5], [.75, 'G', .15], [1, 'O', .25], [1.5, 'R', .4], [2.25, 'G', .15], [2.5, 'O', .4], [3, 'R', .3], [3.5, 'A', .4]], { instead: [0, 1, 2, 3] });
        b.phrase('sax', n, RUN, { base: 59, vel: 98 });
        b.phrase('eguitar', n, RUN, { base: 59, up: -1, vel: 90 });
        b.phrase('keys', n, RUN, { base: 59, up: 2, vel: 80, voice: 1 });
        b.ep(n, [[0, 1.9]], { vel: 60, shellOnly: true });
      }
    }
    b.line('keys', at.outB, headB, { voice: 1, vel: 90 });
    b.line('sax', at.outA, headA, { vel: 98 });
    b.line('eguitar', at.outA, headA, { vel: 86 });
    b.line('sax', at.coda, 'r/.5 G#4/.5 B4/.5 D#5/.5 F#5/2 | E5/1.5 D5/.5 A4/2 | G4/.5 B4/.5 D5/.5 E5/.5 G5/2 | F#5/1 E5/.5 C#5/.5 A4/1 B4/1');
    // Ending: a pick-up hit and a long Emaj9.
    const end = at.coda + 4;
    b.stabs(end, [[0, .5], [1.5, .5], [2.5, 1.4]], { crashAt: [0, 2.5], slapped: true });
    for (const beat of [0, 1.5]) { b.ep(end, [[beat, .5]], { vel: 82 }); b.gtr(end, [[beat, .5]], { vel: 80 }); }
    b.ep(end, [[2.5, 1.4]], { vel: 84 }); b.gtr(end, [[2.5, 1.4]], { vel: 78 });
    b.line('sax', end, 'B4/1.5 D#5/1 F#5/1.5', { vel: 100 });
    b.stabs(end + 1, [[0, 3.6]], { crashAt: [0], slapped: true });
    b.ep(end + 1, [[0, 3.8]], { vel: 76 }); b.pad(end + 1, 4, 56); b.gtr(end + 1, [[0, 3.8]], { vel: 70 });
    b.line('sax', end + 1, 'G#5/4', { vel: 96 });
    return b.finish({ id: 'harbor-glass', title: 'Harbor Glass', composer: 'Fnesemu Fusion Band', opus: 'Original composition of this project · 16-beat fusion in E with slap bass · 112 BPM', fifths: 4, techniques: { ebass: 'slap', eguitar: 'pick' } }, total);
  }

  // ---- 2. Copper Evening -----------------------------------------------------
  function copperEvening() {
    const b = band({ bpm: 92, swing: 0.64, seed: 9292 });
    const INTRO = bars('Dm9 | G13 | Dm9 | G13');
    const A = bars('Dm9 | G13 | Bbmaj9 | A7#9 | Dm9 | Fmaj9/G | Em7b5 | A7#9');
    const B = bars('Bbmaj9 | C/Bb | Am7 D7#9 | Gm9 | Ebmaj9 | Dm7 G13 | C13sus | A7#9');
    const KIME = bars('Dm9 | C#7#9 | Cm9 | B7#9 | Bbmaj9 | Am7 D7#9 | Gm9 | A7#9');
    const CODA = bars('Dm9 | G13 | Bbmaj9 | A7#9 | Dm9 | Dm9');
    const form = [['intro', INTRO], ['A1', A], ['A2', A], ['B', B], ['A3', A], ['saxA', A], ['gtrB', B], ['synA', A], ['kime', KIME], ['outB', B], ['outA', A], ['coda', CODA]];
    const at = {}; let bar = 0;
    for (const [name, chart] of form) { at[name] = bar; b.setChords(bar, chart); bar += chart.length; }
    const total = bar;

    const headA = 'r/1 A4/.5 C5/.5 E5/1.5 D5/.5 | B4/1.5 D5/.5 E5/1 r/1 | r/.5 F4/.5 A4/.5 D5/.5 F5/1.5 D5/.5 | E5/1 C5/.5 C#5/.5 G4/2 | r/1 F4/.5 A4/.5 C5/1 E5/1 | G5/1.5 F5/.5 E5/1 C5/1 | Bb4/1 D5/.5 E5/.5 G5/1.5 E5/.5 | C#5/2.5 r/1.5';
    const headB = 'D5/1.5 F5/.5 A5/2 | G5/1 E5/.5 C5/.5 E5/1.5 r/.5 | C5/.5 E5/.5 G5/1 F#5/1 C5/1 | Bb4/1.5 A4/.5 F5/1 D5/1 | G4/.5 Bb4/.5 D5/1 F5/1.5 D5/.5 | C5/1 A4/1 B4/1 E5/1 | F5/1.5 D5/.5 Bb4/1 G4/1 | A4/.5 C#5/.5 E5/.5 G5/.5 C6/1.5 r/.5';
    const bassLine = i => i % 2
      ? [[0, 'R', 1], [1.5, 'G', .25], [2, 'R', .4], [2.5, 'O', .3], [3, '7', .4], [3.5, 'A', .4]]
      : [[0, 'R', 1.4], [1.5, 'R', .3], [2.5, 'F', .4], [3, 'G', .25], [3.5, 'O', .35]];

    for (const [name, chart] of form) {
      const s = at[name];
      chart.forEach((_, i) => {
        const n = s + i, last = i === chart.length - 1;
        if (name === 'kime' || (name === 'coda' && i >= 4)) return;
        const kicks = i % 2 ? [0, 1.5, 3.5] : [0, 0.5, 2.5];
        if (last) b.fill(n, 'shuffle', kicks);
        else b.groove(n, name === 'intro' && i < 2 ? 'light' : 'shuffle', { kicks, crash: i === 0, ride: name.endsWith('B') || name === 'B' });
        b.bass(n, bassLine(i), { vel: name === 'intro' ? 80 : 90 });
        const synthLeads = name === 'B' || name === 'outB' || name === 'synA';
        b.ep(n, i % 2 ? EP_PUSH : EP_HOLD, { vel: 60, shellOnly: synthLeads });
        if (name === 'intro' || name === 'gtrB' || name === 'coda') b.pad(n, 4, 44);
        if (name === 'A1' || name === 'B' || name === 'saxA' || name === 'synA' || name === 'outB') b.gtr(n, i % 2 ? GTR_ANSWER : GTR_CHOP, { vel: 58 });
      });
    }
    b.line('sax', at.A1, headA);
    b.line('eguitar', at.A2, headA, { vel: 88 });
    b.line('keys', at.B, headB, { voice: 1, shift: 0, vel: 86 });
    b.line('sax', at.A3, headA, { vel: 96 });
    solo8(b, 'sax', at.saxA, 60); solo8(b, 'eguitar', at.gtrB, 58, { hot: true }); solo8(b, 'keys', at.synA, 65, { voice: 1 });

    const HITS = [[0, .5], [1.5, .4], [2, .75], [3.5, .4]];
    const TURN = [[0, 4, .5], [.5, 3, .5], [1, 2, .5], [1.5, 3, .5], [2, 4, .5], [2.5, 5, .5], [3, 6, 1]];
    for (let i = 0; i < 8; i++) {
      const n = at.kime + i;
      if (i % 2 === 0) {
        b.stabs(n, HITS, { crashAt: [0] });
        for (const [beat, len] of HITS) { b.ep(n, [[beat, len]], { vel: 82 }); b.gtr(n, [[beat, len]], { vel: 80 }); b.phrase('sax', n, [[beat, beat < 2 ? 4 : 3, len]], { base: 60, vel: 100 }); }
      } else {
        b.groove(n, 'shuffle', { kicks: [0, 1.5, 2.5] });
        b.bass(n, bassLine(i));
        b.phrase('sax', n, TURN, { base: 60, vel: 98 });
        b.phrase('eguitar', n, TURN, { base: 60, up: -1, vel: 90 });
        b.phrase('keys', n, TURN, { base: 60, up: 2, vel: 80, voice: 1 });
        b.ep(n, [[0, 1.9]], { vel: 60, shellOnly: true });
      }
    }
    b.line('keys', at.outB, headB, { voice: 1, vel: 90 });
    b.line('sax', at.outA, headA, { vel: 98 });
    b.line('eguitar', at.outA, headA, { vel: 84 });
    b.line('sax', at.coda, 'r/1 A4/.5 C5/.5 E5/2 | B4/1.5 D5/.5 E5/2 | r/.5 F4/.5 A4/.5 D5/.5 F5/2 | E5/1 C#5/1 G4/2');
    const end = at.coda + 4;
    b.stabs(end, [[0, .75], [2, 1.9]], { crashAt: [0] });
    for (const [beat, len] of [[0, .75], [2, 1.9]]) { b.ep(end, [[beat, len]], { vel: 80 }); b.gtr(end, [[beat, len]], { vel: 76 }); }
    b.line('sax', end, 'A4/2 C5/2', { vel: 98 });
    b.stabs(end + 1, [[0, 3.8]], { crashAt: [0] });
    b.ep(end + 1, [[0, 3.8]], { vel: 74 }); b.pad(end + 1, 4, 54); b.gtr(end + 1, [[0, 3.8]], { vel: 68 });
    b.line('sax', end + 1, 'E5/4', { vel: 92 });
    return b.finish({ id: 'copper-evening', title: 'Copper Evening', composer: 'Fnesemu Fusion Band', opus: 'Original composition of this project · half-time shuffle in D minor · 92 BPM', fifths: -1, techniques: { ebass: 'fingers', eguitar: 'pick' } }, total);
  }

  // ---- 3. Bach: Bourrée in E minor, BWV 996 ---------------------------------
  // Source: Mutopia Project, BachJS/BWV996/bourree (public domain, typeset by
  // Rudy Matela). Written "beat:midi:length"; A = beats 0-32, B = beats 32-96,
  // each starting with its one-beat pick-up.
  const BOURREE = '0:43:0.5 0:64:0.5 0.5:42:0.5 0.5:66:0.5 1:40:1 1:67:1 2:45:1 2:66:0.5 2.5:64:0.5 3:47:1 3:63:1 4:45:1 4:64:0.5 4.5:66:0.5 5:43:1 5:59:1 6:42:1 6:61:0.5 6.5:63:0.5 7:40:1 7:64:1 8:42:1 8:62:0.5 8.5:60:0.5 9:43:1 9:59:1 10:45:1 10:57:0.5 10.5:55:0.5 11:47:1 11:54:1 12:45:1 12:55:0.5 12.5:57:0.5 13:43:1 13:59:0.5 13.5:57:0.5 14:47:1 14:55:0.5 14.5:54:0.5 15:40:0.5 15:52:1 15.5:42:0.5 16:43:0.5 16:64:0.5 16.5:42:0.5 16.5:66:0.5 17:40:1 17:67:1 18:45:1 18:66:0.5 18.5:64:0.5 19:47:1 19:63:1 20:45:1 20:64:0.5 20.5:66:0.5 21:43:1 21:59:1 22:42:1 22:61:0.5 22.5:63:0.5 23:40:1 23:64:1 24:42:1 24:62:0.5 24.5:60:0.5 25:43:1 25:59:1 26:48:1 26:57:0.5 26.5:55:0.5 27:50:1 27:54:1.5 28:38:1 28.5:55:0.5 29:43:3 29:47:3 29:50:3 29:55:3 32:43:1 32:59:0.5 32.5:55:0.5 33:42:1 33:62:1 34:38:1 34:57:0.5 34.5:60:0.5 35:43:1 35:59:1 36:47:1 36:67:0.5 36.5:62:0.5 37:48:1 37:64:1 38:44:1 38:59:0.5 38.5:62:0.5 39:45:1 39:60:1 40:50:1 40:59:0.5 40.5:57:0.5 41:52:1 41:56:1 42:45:1 42:57:0.5 42.5:59:0.5 43:52:1 43:60:1 44:40:1 44:59:0.5 44.5:57:0.5 45:45:0.5 45:57:3 45.5:47:0.5 46:45:0.5 46.5:43:0.5 47:42:1 48:38:1 48:62:0.5 48.5:57:0.5 49:43:1 49:59:1 50:47:1 50:67:0.5 50.5:62:0.5 51:48:1 51:64:1 52:44:1 52:59:0.5 52.5:62:0.5 53:45:1 53:60:1 54:49:1 54:69:0.5 54.5:64:0.5 55:50:1 55:66:1 56:46:1 56:61:0.5 56.5:64:0.5 57:47:1 57:62:1 58:52:1 58:61:0.5 58.5:59:0.5 59:54:1 59:58:1.5 60:42:1 60.5:59:0.5 61:47:0.5 61:59:3 61.5:46:0.5 62:47:0.5 62.5:49:0.5 63:51:1 64:47:1 64:71:0.5 64.5:66:0.5 65:52:1 65:68:1 66:50:1 66:66:0.5 66.5:64:0.5 67:49:1 67:69:1 68:45:1 68:64:0.5 68.5:67:0.5 69:50:1 69:66:1 70:48:1 70:64:0.5 70.5:62:0.5 71:47:1 71:67:1 72:43:1 72:62:0.5 72.5:65:0.5 73:48:1 73:64:1 74:47:1 74:69:0.5 74.5:64:0.5 75:45:1 75:66:1 76:42:1 76:61:0.5 76.5:64:0.5 77:47:1.5 77:63:1 78:59:2 78.5:48:0.5 79:47:0.5 79.5:45:0.5 80:44:1 80:64:0.5 80.5:59:0.5 81:45:0.5 81:60:1 81.5:52:0.5 82:54:1 82:62:0.5 82.5:57:0.5 83:43:0.5 83:59:1 83.5:51:0.5 84:52:1 84:60:0.5 84.5:55:0.5 85:42:0.5 85:57:1 85.5:49:0.5 86:51:1 86:59:0.5 86.5:54:0.5 87:40:1 87:55:1 88:45:1 88:54:0.5 88.5:52:0.5 89:47:1 89:51:1 90:45:1 90:52:0.5 90.5:54:0.5 91:47:2 91:55:1 92:54:0.5 92.5:52:0.5 93:40:3 93:52:3';
  function bourree() {
    const b = band({ bpm: 138, seed: 9960 });
    const source = BOURREE.split(' ').map(x => x.split(':').map(Number));
    // The upper line: a note with nothing higher sounding when it starts.
    const top = source.filter(([t, p]) => !source.some(([u, q, l]) => q > p && u <= t + 1e-6 && u + l > t + 1e-6));
    const low = source.filter(n => !top.includes(n));
    const section = (list, from, to) => list.filter(n => n[0] >= from && n[0] < to);
    // Harmony read from Bach's two voices, one chord per half bar.
    const CANDIDATES = ['Em', 'Am7', 'B7', 'D', 'Gmaj7', 'Cmaj7', 'F#m7b5', 'G', 'C', 'Am', 'Bm', 'A', 'E7', 'F#7'].map(chord);
    const harmony = (from, length) => {
      const out = [];
      for (let bar = 0; bar < length / 4; bar++) {
        const names = [];
        for (let half = 0; half < 2; half++) {
          const lo = from + 1 + bar * 4 + half * 2, hi = lo + 2;
          let best = 'Em', score = -Infinity;
          for (const c of CANDIDATES) {
            let v = 0;
            for (const [t, p, l] of source) {
              const overlap = Math.min(hi, t + l) - Math.max(lo, t);
              if (overlap <= 0) continue;
              const weight = overlap * (Math.abs(t - lo) < 1e-6 ? 2 : 1) * (p < 55 ? 1.5 : 1);
              v += c.tones.includes(mod(p)) ? weight * (mod(p) === c.root && p < 55 ? 1.4 : 1) : -weight;
            }
            if (v > score + 1e-9) { score = v; best = c.name; }
          }
          names.push(best);
        }
        out.push(names);
      }
      return out;
    };
    const A = harmony(0, 32), B = harmony(32, 64), VAMP = bars('Em7 | A13 | Em7 | A13'), CODA = bars('Em7 | A13 | Cmaj7 B7 | Em7 | Em7 | Em7');
    const form = [['intro', VAMP], ['intro2', VAMP], ['A1', A], ['A2', A], ['B1', B], ['B2', B], ['break', VAMP], ['saxA', A], ['saxB', B], ['synA', A], ['synB', B], ['outA', A], ['outB', B], ['coda', CODA]];
    const at = {}; let bar = 0;
    for (const [name, chart] of form) { at[name] = bar; b.setChords(bar, chart); bar += chart.length; }
    const total = bar;
    const theme = (part, name, list, shift, vel, voice) => {
      const from = name.includes('B') ? 32 : 0, to = from ? 96 : 32;
      for (const [t, p, l] of section(list, from, to)) {
        const beat = at[name] * 4 - 1 + (t - from);
        // The last chord of a section would run into the next pick-up.
        b.add(part, beat, fold(p + shift, RANGE[part]), Math.min(l, to - 1 - t) * 0.9, vel + (t % 2 === 1 ? 6 : 0), voice);
      }
    };

    for (const [name, chart] of form) {
      const s = at[name];
      chart.forEach((_, i) => {
        const n = s + i, last = i === chart.length - 1 || i % 8 === 7;
        if (name === 'coda' && i >= 3) return;
        const kicks = i % 2 ? [0, 1.75, 2.5] : [0, 0.75, 2.5];
        if (last) b.fill(n, 'straight', kicks);
        else b.groove(n, name === 'intro' && i < 2 ? 'light' : 'straight', { kicks, crash: i === 0, ride: name.includes('B') });
        const pattern = i % 2 ? [[0, 'R', .6], [1, 'O', .25], [1.75, 'G', .2], [2, 'R', .5], [3, 'F', .4], [3.5, 'A', .4]] : [[0, 'R', .6], [.75, 'R', .2], [1.5, 'O', .25], [2, 'R', .5], [2.75, '7', .2], [3, 'F', .5]];
        b.bass(n, pattern, { vel: name === 'intro' ? 80 : 90 });
        const synth = name.startsWith('syn');
        b.ep(n, i % 2 ? EP_SKANK : EP_HOLD, { vel: 60, shellOnly: synth });
        if (name.startsWith('intro') || name === 'break') b.pad(n, 4, 44);
        if (name === 'intro2' || name === 'break' || name.startsWith('sax') || synth || name === 'A1' || name === 'B2') b.gtr(n, i % 2 ? GTR_ANSWER : GTR_CHOP, { vel: 60 });
      });
    }
    theme('sax', 'A1', top, 0, 90);
    theme('eguitar', 'A2', top, 12, 88);
    theme('sax', 'B1', top, 12, 92);
    theme('keys', 'B2', top, 12, 86, 1);
    b.phrase('sax', at.break + 2, CLIMB, { base: 59 });
    const eights = (part, name, count, base, voice) => { for (let k = 0; k < count; k++) solo8(b, part, at[name] + 8 * k, base + (k % 2) * 2, { voice, hot: k > 0 }); };
    eights('sax', 'saxA', 1, 59); eights('sax', 'saxB', 2, 59);
    eights('keys', 'synA', 1, 64, 1); eights('keys', 'synB', 2, 64, 1);
    // Head out: sax takes the upper line, guitar Bach's lower line.
    for (const name of ['outA', 'outB']) { theme('sax', name, top, 12, 98); theme('eguitar', name, low, 12, 86); }
    b.phrase('sax', at.coda, CALL, { base: 59, vel: 96 });
    const end = at.coda + 3;
    b.stabs(end, [[0, .5], [1.5, .5], [2.5, 1.4]], { crashAt: [0] });
    for (const [beat, len] of [[0, .5], [1.5, .5], [2.5, 1.4]]) { b.ep(end, [[beat, len]], { vel: 82 }); b.gtr(end, [[beat, len]], { vel: 78 }); }
    b.line('sax', end, 'G4/1.5 B4/1 D5/1.5', { vel: 98 });
    b.groove(end + 1, 'light', { kicks: [0], crash: false });
    b.ep(end + 1, [[0, 3.8]], { vel: 68 }); b.pad(end + 1, 4, 52); b.bass(end + 1, [[0, 'R', 3.6]]);
    b.line('sax', end + 1, 'E5/4', { vel: 92 });
    b.stabs(end + 2, [[0, 1]], { crashAt: [0] });
    b.ep(end + 2, [[0, 3.5]], { vel: 84 }); b.gtr(end + 2, [[0, 3.5]], { vel: 80 });
    b.line('sax', end + 2, 'B4/4', { vel: 100 });
    return b.finish({ id: 'bourree-bwv996', title: 'Bourrée in E minor', composer: 'Johann Sebastian Bach', opus: 'BWV 996 · arr. for fusion band with solo choruses · 138 BPM', fifths: 1, techniques: { ebass: 'fingers', eguitar: 'pick' } }, total);
  }

  window.ENSEMBLE_SONGS.fusion = [harborGlass(), copperEvening(), bourree()];
})();
