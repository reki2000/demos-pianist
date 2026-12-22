// Jazz quartet: complete performances of 3:00-4:30, ranges, monophony, no gaps,
// determinism, and solos that mix chord tones with tensions and approaches.
const inRepo = (...p) => require('node:path').join(__dirname, '..', ...p);
const assert = require('assert'), fs = require('fs'), vm = require('vm');
const load = () => {
  const c = { window: {} }; vm.createContext(c);
  for (const f of ['drums-songs', 'jazz-songs']) vm.runInContext(fs.readFileSync(inRepo(`dist/instruments/${f}.js`), 'utf8'), c);
  return JSON.parse(JSON.stringify({ quartet: c.window.ENSEMBLE_SONGS.jazzquartet, drums: c.window.DRUMS_DATA.songs }));
};
const all = load();
assert.deepStrictEqual(load(), all, 'not deterministic');
const songs = all.quartet;
// The slow pieces: tempo, length, and a lead that leaves space.
const rate = notes => new Set(notes.map(n => n[0])).size / (notes.at(-1)[0] - notes[0][0]);
const ballad = songs.find(s => s.id === 'snow-on-the-platform'), tide = all.drums.find(s => s.id === 'low-tide');
assert(ballad.bpm >= 58 && ballad.bpm <= 64 && ballad.duration >= 210 && ballad.duration <= 270, `ballad ${ballad.bpm} BPM ${ballad.duration}s`);
assert(tide.bpm >= 52 && tide.bpm <= 66 && tide.duration >= 135 && tide.duration <= 180, `drum piece ${tide.bpm} BPM ${tide.duration}s`);
const solo = ballad.parts[1].audioNotes.filter(n => n[0] >= 36 * 240 / ballad.bpm && n[0] < 52 * 240 / ballad.bpm && n[2] >= 65);
for (const [name, notes] of [['ballad sax', ballad.parts[0].audioNotes], ['ballad piano solo', solo], ['low-tide', tide.notes]]) {
  assert(rate(notes) < 2, `${name}: ${rate(notes).toFixed(2)} onsets/s`);
  console.log(`${name}: ${rate(notes).toFixed(2)} onsets/s`);
}
console.log(`low-tide: ${tide.duration}s, ${tide.notes.length} strokes`);
for (const s of songs) {
  assert(s.duration >= 180 && s.duration <= 270, `${s.id}: ${s.duration}s`);
  const [sax, piano, bass] = s.parts.map(p => p.audioNotes);
  for (const [name, notes, lo, hi] of [['sax', sax, 49, 81], ['piano', piano, 36, 96], ['bass', bass, 28, 55]]) {
    notes.forEach((n, i) => {
      assert(n.every(Number.isFinite) && n[1] > 0 && n[2] >= lo && n[2] <= hi, `${s.id} ${name}: ${n}`);
      if (i && name !== 'piano') assert(notes[i - 1][0] + notes[i - 1][1] <= n[0] + 1e-3, `${s.id} ${name}: overlap at ${n[0]}`);
    });
  }
  let end = 0;
  for (const n of s.notes) { assert(n[0] - end <= 2, `${s.id}: gap at ${n[0]}`); end = Math.max(end, n[0] + n[1]); }
  assert(s.duration - end <= 2);
  const chordAt = beat => { let c = s.chords[0]; for (const x of s.chords) { if (x.beat > beat + 1e-6) break; c = x; } return c; };
  const ratios = s.solos.map(([from, to, part]) => {
    const notes = s.parts[part].audioNotes;
    let strong = 0, core = 0, long = 0;
    for (const n of notes) {
      const beat = Math.round(n[0] * s.bpm / 60 * 4) / 4;
      if (beat < from * 4 || beat >= to * 4 || beat % 2 || notes.some(m => m !== n && Math.abs(m[0] - n[0]) < 0.01)) continue;
      strong++; if (chordAt(beat).core.includes(n[2] % 12)) core++;
    }
    for (let i = 1; i < notes.length; i++) if (notes[i][0] >= from * 240 / s.bpm && notes[i][0] < to * 240 / s.bpm && notes[i][0] - notes[i - 1][0] - notes[i - 1][1] >= 0.5) long++;
    const ratio = core / strong;
    assert(strong >= 8 && ratio >= 0.45 && ratio <= 0.9, `${s.id} bars ${from}-${to}: chord tones ${core}/${strong}`);
    if (part === 0) assert(long >= 4, `${s.id}: the sax solo never breathes`);
    return Math.round(ratio * 100);
  });
  console.log(`${s.id}: ${s.duration}s, ${s.notes.length} notes, solo chord tones on strong beats ${ratios.join('% / ')}%`);
}
console.log('jazz-music-test passed');
