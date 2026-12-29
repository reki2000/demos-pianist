// Fusion band: form length, ranges, playability, monophony, harmony, gaps,
// determinism, synth voices (mock AudioContext) and recorded-zone coverage.
const inRepo = (...p) => require('node:path').join(__dirname, '..', ...p);
const assert = require('assert'), fs = require('fs'), vm = require('vm');
const load = () => {
  const c = { window: {} }; vm.createContext(c);
  vm.runInContext(fs.readFileSync(inRepo('dist/instruments/fusion-songs.js'), 'utf8'), c);
  return JSON.parse(JSON.stringify(c.window.ENSEMBLE_SONGS.fusion));
};
const songs = load();
assert.deepStrictEqual(load(), songs, 'not deterministic');
assert(songs.length >= 3);

const RANGE = { sax: [49, 80], eguitar: [40, 86], ebass: [28, 55], keys: [36, 96] };
const STRINGS = [40, 45, 50, 55, 59, 64];
function playable(p, i = 0, used = 0, lo = 99, hi = -99) {
  if (i === p.length) return true;
  for (let s = 0; s < 6; s++) {
    const fret = p[i] - STRINGS[s];
    if (used & (1 << s) || fret < 0 || fret > 22) continue;
    const nlo = fret ? Math.min(lo, fret) : lo, nhi = fret ? Math.max(hi, fret) : hi;
    if (nhi - nlo <= 4 && playable(p, i + 1, used | (1 << s), nlo, nhi)) return true;
  }
  return false;
}
// Two hands, each at most four keys within a tenth.
function twoHands(keys) {
  const p = [...new Set(keys)].sort((a, b) => a - b), ok = h => h.length <= 4 && (!h.length || h.at(-1) - h[0] <= 16);
  return p.some((_, i) => ok(p.slice(0, i)) && ok(p.slice(i))) || ok(p);
}
const sounding = (notes, t) => notes.filter(n => n[0] <= t + 1e-6 && n[0] + n[1] > t + 0.012).map(n => n[2]);

for (const s of songs) {
  assert(s.duration >= 180 && s.duration <= 270, `${s.id}: ${s.duration}s`);
  assert.deepStrictEqual(s.parts.map(p => p.id), ['sax', 'eguitar', 'keys', 'ebass', 'drums']);
  for (let i = 0; i < s.parts.length; i++) for (let j = i + 1; j < s.parts.length; j++) {
    const a = s.parts[i].seat, b = s.parts[j].seat;
    assert(Math.hypot(a.x - b.x, a.z - b.z) >= 1.1, `${s.id}: ${s.parts[i].id} and ${s.parts[j].id} too close`);
  }
  let strong = 0, inChord = 0;
  const chordAt = beat => { let c = s.chords[0]; for (const x of s.chords) { if (x.beat > beat + 1e-6) break; c = x; } return c; };
  for (const [i, p] of s.parts.entries()) {
    const notes = p.audioNotes;
    assert(notes.length > 50, `${s.id} ${p.id}: too few notes`);
    assert.deepStrictEqual(p.song.notes, notes);
    notes.forEach((n, k) => {
      assert(n.slice(0, 4).every(Number.isFinite) && n[0] >= 0 && n[1] > 0 && n[3] >= 1 && n[3] <= 127 && n[0] + n[1] <= s.duration, `${s.id} ${p.id}: bad note ${n}`);
      if (k) assert(n[0] >= notes[k - 1][0], `${s.id} ${p.id}: unsorted`);
      if (RANGE[p.id]) assert(n[2] >= RANGE[p.id][0] && n[2] <= RANGE[p.id][1], `${s.id} ${p.id}: range ${n[2]}`);
      if (p.id === 'keys') assert([0, 1, 2].includes(n[5]), 'keys voice missing');
    });
    if (p.id === 'sax' || p.id === 'ebass') notes.forEach((n, k) => { if (k) assert(notes[k - 1][0] + notes[k - 1][1] <= n[0] + 1e-6, `${s.id} ${p.id}: overlap at ${n[0]}`); });
    if (p.id === 'eguitar') for (const n of notes) { const set = sounding(notes, n[0]).sort((a, b) => a - b); assert(set.length <= 4 && playable(set), `${s.id}: unplayable guitar ${set} at ${n[0]}`); }
    if (p.id === 'keys') {
      for (const n of notes) assert(twoHands(sounding(notes, n[0])), `${s.id}: keys ${sounding(notes, n[0]).sort()} at ${n[0]}`);
      const lead = notes.filter(n => n[5] === 1);
      lead.forEach((n, k) => { if (k) assert(lead[k - 1][0] + lead[k - 1][1] <= n[0] + 1e-6, `${s.id}: lead overlap at ${n[0]}`); });
    }
    // Melody notes on beats 1 and 3: single notes of sax and guitar, and the synth lead.
    const melody = p.id === 'sax' ? notes : p.id === 'keys' ? notes.filter(n => n[5] === 1) : p.id === 'eguitar' ? notes.filter(n => sounding(notes, n[0]).length === 1) : [];
    for (const n of melody) {
      const beat = Math.round(n[0] * s.bpm / 60 * 4) / 4;
      if (beat % s.signatures[0].numerator % 2 === 0 && Math.abs(n[0] - beat * 60 / s.bpm) < 0.02) { strong++; if (chordAt(beat).tones.includes(n[2] % 12)) inChord++; }
    }
    assert(s.notes.filter(n => n[4] === i).every(n => p.audioNotes[n[5]][0] === n[0] && p.audioNotes[n[5]][2] === n[2]), 'merged index');
  }
  const drums = s.parts[4];
  assert.strictEqual(drums.song.hits.length, drums.audioNotes.length);
  const last = {};
  drums.song.hits.forEach((h, k) => {
    const t = drums.audioNotes[k][0];
    assert(last[h.limb] === undefined || t - last[h.limb] >= 0.045, `${s.id}: limb ${h.limb} at ${t}`);
    last[h.limb] = t;
  });
  let end = 0;
  for (const n of s.notes) { assert(n[0] - end <= 2, `${s.id}: silent gap at ${n[0]}`); end = Math.max(end, n[0] + n[1]); }
  assert(s.duration - end <= 2);
  assert(strong > 50 && inChord / strong >= 0.6, `${s.id}: chord tones ${inChord}/${strong}`);
  // Solos: mostly the plain chord on strong beats, but with tensions and approaches.
  let solo = 0, plain = 0;
  for (const x of s.solos) {
    const notes = s.parts.find(p => p.id === x.part).audioNotes.filter(n => x.voice === null || n[5] === x.voice);
    for (const n of notes) {
      const beat = Math.round(n[0] * s.bpm / 60 * 4) / 4;
      if (beat < x.from || beat >= x.to || beat % s.signatures[0].numerator % 2 || Math.abs(n[0] - beat * 60 / s.bpm) >= 0.02) continue;
      if (notes.some(m => m !== n && Math.abs(m[0] - n[0]) < 0.01)) continue;
      solo++; if (chordAt(beat).core.includes(n[2] % 12)) plain++;
    }
  }
  assert(plain / solo >= 0.7 && plain / solo <= 0.88, `${s.id}: solo chord tones ${plain}/${solo}`);
  console.log(`${s.id}: solo chord tones on strong beats ${(100 * plain / solo).toFixed(0)}% (${plain}/${solo})`);
  console.log(`${s.id}: ${s.bars} bars, ${s.duration}s, ${s.notes.length} notes, chord tones on strong beats ${(100 * inChord / strong).toFixed(0)}%`);
}

// Synth voices: every node made for a note is disconnected once its sources end.
const made = [], sources = [];
const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
const node = () => {
  const n = { connect() {}, disconnect() { this.gone = true; }, gain: param(), frequency: param(), Q: param(), detune: param(), pan: param(), delayTime: param(), start() { sources.push(this); }, stop() {} };
  made.push(n); return n;
};
const ctx = { currentTime: 0, destination: {}, createGain: node, createOscillator: node, createBiquadFilter: node, createStereoPanner: node, createDelay: node, createWaveShaper: node };
const c = { window: {} }; vm.createContext(c);
vm.runInContext(fs.readFileSync(inRepo('dist/instruments/fusion-audio.js'), 'utf8'), c);
const voice = c.window.FusionAudio.create(ctx, ctx.destination);
for (const kind of c.window.FusionAudio.KINDS) assert(voice.start(kind, 60, 90, 0, 0.5, { pan: 0.3, gain: 0.8 }));
assert.strictEqual(voice.start('kazoo', 60, 90, 0, 1), false);
assert.strictEqual(voice.stats.liveNotes, c.window.FusionAudio.KINDS.length);
voice.stopAll();
for (const s of sources) s.onended();
assert.strictEqual(voice.stats.liveNotes, 0);
assert(made.slice(1).every(n => n.gone), 'nodes left connected');

// Recorded kinds: every eguitar / ebass / epiano note lies near a zone.
const cat = { window: {} }; vm.createContext(cat);
vm.runInContext(fs.readFileSync(inRepo('dist/sample-catalog.js'), 'utf8'), cat);
for (const s of songs) for (const p of s.parts) {
  const pick = { eguitar: () => 'eguitar', ebass: () => 'ebass', keys: n => n[5] === 0 ? 'epiano' : null }[p.id];
  if (!pick) continue;
  for (const n of p.audioNotes) {
    const kind = pick(n); if (!kind) continue;
    const roots = cat.window.SAMPLE_CATALOG.kinds[kind].layers.flat().map(z => z.r);
    assert(Math.min(...roots.map(r => Math.abs(r - n[2]))) <= 5, `${kind}: no zone near ${n[2]}`);
  }
}
console.log('fusion-music-test passed');
