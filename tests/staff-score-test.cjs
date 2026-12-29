'use strict';
/* Score strips: StringScore clefs, clef planning, labels, fitting, full score,
 * caching and timeAt; containment / label overlap for the piano and drum strips.
 * Canvas is a recording double that tracks transforms. Run: node tests/staff-score-test.cjs */
const assert = require('node:assert/strict');
const { loadDist } = require('./test-support.cjs');
loadDist(['songs', 'score', 'instruments/staff-score', 'instruments/guitar-score', 'instruments/drums-songs', 'instruments/drums-score']);

// ---- recording canvas
function canvas(width, height) {
  let m = [1, 0, 0, 1, 0, 0]; // scale x, -, -, scale y, translate x, y
  const stack = [], ink = [], texts = [], heads = [];
  const X = x => m[0] * x + m[4], Y = y => m[3] * y + m[5];
  const point = (x, y) => ink.push([X(x), Y(y)]);
  const ctx = {
    font: '10px x', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, clip: null,
    setTransform(a, b, c, d, e, f) { m = [a, b, c, d, e, f]; },
    save() { stack.push([m.slice(), this.textAlign, this.textBaseline, this.clip, this.font]); },
    restore() { [m, this.textAlign, this.textBaseline, this.clip, this.font] = stack.pop(); },
    translate(x, y) { m[4] += m[0] * x; m[5] += m[3] * y; },
    scale(x, y) { m[0] *= x; m[3] *= y; }, rotate() {},
    beginPath() {}, closePath() {}, stroke() {}, fill() {}, clearRect() {}, fillRect() {},
    rect(x, y, w) { this.pending = [X(x), X(x + w)]; },
    moveTo: point, lineTo: point,
    bezierCurveTo(a, b, c, d, x, y) { point(x, y); }, quadraticCurveTo(a, b, x, y) { point(x, y); }, arc: point,
    ellipse(x, y, rx, ry) { point(x, y - ry); point(x, y + ry); if (rx > 2.5) heads.push([X(x - rx), Y(y - ry), X(x + rx), Y(y + ry)]); },
    measureText(t) { return { width: t.length * parseFloat(this.font.match(/([\d.]+)px/)[1]) * 0.55 }; },
    fillText(text, x, y) {
      const px = parseFloat(this.font.match(/([\d.]+)px/)[1]), w = this.measureText(String(text)).width;
      const x0 = x - (this.textAlign === 'center' ? w / 2 : 0), top = this.textBaseline === 'top' ? y : this.textBaseline === 'middle' ? y - px / 2 : y - px * 0.8;
      texts.push({ text: String(text), x: X(x0), y: Y(top), x1: X(x0 + w), y1: Y(top + px), px, baseline: this.textBaseline });
    },
  };
  ctx.clip = () => {};
  const cv = {
    clientWidth: width, clientHeight: height, width: 0, height: 0, ctx, ink, texts, heads,
    getContext: () => ctx, setAttribute() {},
    getBoundingClientRect: () => ({ left: 100, top: 0, width, height }),
    reset() { ink.length = texts.length = heads.length = 0; },
  };
  return cv;
}
const inside = (cv, what) => {
  for (const [x, y] of cv.ink) if (x >= 0 && x <= cv.clientWidth) assert(y >= -0.01 && y <= cv.clientHeight + 0.01, `${what}: ink at y=${y.toFixed(1)} outside 0..${cv.clientHeight}`);
  for (const t of cv.texts) assert(t.y >= -3 && t.y1 <= cv.clientHeight + 3, `${what}: text ${t.text} at ${t.y.toFixed(1)}..${t.y1.toFixed(1)}`);
};
const overlap = (a, b) => a.x < b.x1 - 0.01 && b.x < a.x1 - 0.01 && a.y < b.y1 - 0.01 && b.y < a.y1 - 0.01;
const config = (notes, extra = {}) => ({ song: { title: 'T', notes }, t: 0, beatAt: s => s, clefFor: () => 'treble', ...extra });
const report = {};

// ---- 3a. clefs and key signatures
const { CLEFS, keyGlyphs } = StringScore;
assert.equal(CLEFS.alto.bottom, PianoScore.spellPitch(53).diatonic, 'alto bottom line is F3');
assert.equal(CLEFS.alto.bottom + 4, PianoScore.spellPitch(60).diatonic, 'alto middle line is middle C');
for (const [name, clef] of Object.entries(CLEFS)) for (const fifths of [7, -7]) {
  // Each glyph sits on the right letter: F C G D A E B (sharps) / B E A D G C F (flats).
  const letters = fifths > 0 ? [3, 0, 4, 1, 5, 2, 6] : [6, 2, 5, 1, 4, 0, 3];
  keyGlyphs(fifths, name).forEach((g, i) => assert.equal((((clef.bottom + 8 - g.halfSteps) % 7) + 7) % 7, letters[i], name + ' ' + fifths + ' glyph ' + i));
}
report.clefs = Object.keys(CLEFS);

// ---- 3b. clef planning
const celloClef = p => p >= 72 ? 'treble' : p >= 62 ? 'tenor' : 'bass';
const bars = list => list.flatMap((pitches, b) => pitches.map((p, i) => [b * 4 + i * 4 / pitches.length, 0.9, p, 80]));
const barClefs = data => { const m = new Map(); for (const g of data.groups) { const b = Math.floor((g.beat + 1e-6) / 4); if (!m.has(b)) m.set(b, new Set()); m.get(b).add(g.clef); } return [...m.values()].map(s => { assert.equal(s.size, 1, 'clef changed inside a bar'); return [...s][0]; }); };
const plan = pitches => { const cfg = config(bars(pitches), { clefFor: celloClef }); return barClefs(StringScore.prepare(cfg.song, cfg)); };
assert.deepEqual(plan([[43, 63, 45, 47], [43, 45, 47, 48], [50, 64, 43, 45]]), ['bass', 'bass', 'bass'], 'passing high notes keep the clef');
const climbed = plan([[48, 50, 52, 55], [48, 52, 55, 57], [69, 71, 69, 71], [69, 71, 67, 69], [48, 50, 52, 55], [48, 50, 43, 45]]);
assert.deepEqual(climbed, ['bass', 'bass', 'tenor', 'tenor', 'bass', 'bass']);
for (let seed = 1; seed < 30; seed++) {
  let r = seed; const rnd = () => (r = (r * 48271) % 2147483647) / 2147483647;
  const got = plan(Array.from({ length: 12 }, () => Array.from({ length: 4 }, () => 36 + Math.floor(rnd() * 45))));
  const runs = []; got.forEach((c, i) => { if (c !== got[i - 1]) runs.push(1); else runs[runs.length - 1]++; });
  assert(runs.every(n => n >= 2), 'clef held under two bars: ' + got);
}
report.clefPlan = climbed;

// ---- caching is keyed on the notes array
const cached = config(bars([[60, 62, 64, 65]]));
const first = StringScore.prepare(cached.song, cached);
assert.equal(StringScore.prepare({ ...cached.song }, { ...cached, beatAt: s => s, clefFor: () => 'treble' }), first, 'new wrapper object, same notes');
assert.notEqual(StringScore.prepare(cached.song, { ...cached, fifths: 2 }), first, 'different key signature');
assert.notEqual(StringScore.prepare(cached.song, { ...cached, clefFor: () => 'bass' }), first, 'different clef');
report.cache = true;

// ---- 3c. labels: never overlap each other or noteheads
const sax = ['C4 (C)', 'A5+8va', 'D4', 'F6+P'], bassoon = ['C4 · LH ●●○ · RH ○○○ · LT w', 'D3 · LH ●○○ · RH ○○○'];
const dense = Array.from({ length: 96 }, (_, i) => [i * 0.25, 0.22, 48 + (i * 7) % 36, 80]);
const spaced = Array.from({ length: 24 }, (_, i) => [i, 0.9, 55 + (i * 5) % 24, 80]);
let labelCount = 0;
for (const [notes, names] of [[dense, sax], [spaced, bassoon], [dense, bassoon]]) for (const [w, h] of [[900, 190], [390, 178], [390, 150]]) for (const t of [0, 3.3, 11]) {
  const cv = canvas(w, h);
  StringScore.render(cv, config(notes, { t, annotation: i => names[i % names.length], above: i => i % 2 ? '⊓' : '⊔' }));
  inside(cv, `labels ${w}x${h}`);
  const labels = cv.texts.filter(x => x.baseline === 'top');
  assert(labels.length > 2, 'labels drawn');
  labelCount += labels.length;
  for (let i = 0; i < labels.length; i++) {
    assert(labels[i].px >= (w < 600 ? 12 : 11), 'label font');
    for (let j = i + 1; j < labels.length; j++) assert(!overlap(labels[i], labels[j]), `labels overlap: ${labels[i].text} / ${labels[j].text}`);
    for (const [x, y, x1, y1] of cv.heads) assert(!overlap(labels[i], { x, y, x1, y1 }), 'label over a notehead: ' + JSON.stringify({ w, h, t, n: notes.length, names: names.length, l: labels[i], head: [x, y, x1, y1] }));
  }
}
// A lone multi-part fingering keeps every part.
const lone = canvas(900, 190);
StringScore.render(lone, config([[0, 1, 60, 80]], { annotation: () => bassoon[0] }));
assert.equal(lone.texts.filter(x => x.baseline === 'top').map(x => x.text).join(' · '), bassoon[0]);
report.labels = labelCount;

// ---- 3d. extreme ledger notes and beams stay inside
const extremes = [[0, .5, 103, 80], [.5, .5, 100, 80], [1, .5, 36, 80], [1.5, .5, 33, 80], [2, 2, 105, 80], [4, 2, 28, 80]];
for (const [w, h] of [[900, 190], [390, 150]]) for (const clef of ['treble', 'bass']) {
  const cv = canvas(w, h);
  const out = StringScore.render(cv, config(extremes, { clefFor: () => clef, annotation: () => 'G · 1' }));
  assert.equal(out.groups, extremes.length);
  inside(cv, `extremes ${clef} ${w}x${h}`);
}
report.extremesInside = true;

// ---- 3e. full score
const part = (base, n = 32) => Array.from({ length: n }, (_, i) => [i * 0.5, 0.45, base + (i % 5) * 2, 80]);
const staves = [
  { label: 'Violin I', notes: part(72), clefFor: () => 'treble' },
  { label: 'Violin II', notes: part(64), highlight: true },
  { label: 'Viola', notes: part(55), clefFor: () => 'alto', fifths: 1 },
  { label: 'Cello', notes: part(40), clefFor: () => 'bass' },
  { label: 'Tacet', notes: [] },
];
for (const [w, h, count] of [[1100, 340, 5], [390, 300, 5], [900, 200, 5]]) {
  const cv = canvas(w, h);
  const out = StringScore.render(cv, { staves, t: 2, beatAt: s => s, fifths: 0 });
  assert.equal(out.staves, count); assert(out.beams >= 8, 'beams per staff'); assert.equal(typeof out.beat, 'number');
  inside(cv, `full score ${w}x${h}`);
  for (const staff of staves) assert(cv.texts.some(x => x.text === staff.label), 'label ' + staff.label);
  assert.equal(cv.ctx.globalAlpha, 1);
}
report.fullScore = staves.length;

// ---- 3f. timeAt
const timed = canvas(900, 190), beatAt = s => s < 4 ? s : 4 + (s - 4) * 2;
StringScore.render(timed, config(part(60), { t: 5, beatAt }));
const headX = 100 + Math.min(900 * 0.30, 260);
assert(Math.abs(StringScore.timeAt(timed, headX) - 5) < 1e-6, 'playhead is now');
assert(Math.abs(StringScore.timeAt(timed, headX + 46) - 5.5) < 1e-6, 'one beat right at double tempo');
assert(Math.abs(StringScore.timeAt(timed, headX - 46 * 3) - 3) < 1e-6);
assert.equal(StringScore.timeAt(timed, 50), null); assert.equal(StringScore.timeAt(timed, 1100), null);
assert.equal(StringScore.timeAt(canvas(900, 190), 400), null, 'never rendered');
StringScore.render(timed, config(part(60), { t: 5, beatAt, timeAtBeat: () => 42 }));
assert.equal(StringScore.timeAt(timed, headX), 42);
StringScore.render(timed, { staves, t: 2, beatAt: s => s, fifths: 0 });
assert(Math.abs(StringScore.timeAt(timed, 100 + 270) - 2) < 1e-6);

const piano = SONGS.find(s => s.id === 'elise'), pc = canvas(900, 190);
PianoScore.render(pc, piano, 20);
const cursor = 100 + Math.min(900 * 0.32, 260);
assert(Math.abs(PianoScore.timeAt(pc, cursor) - 20) < 0.05, 'piano playhead');
assert(PianoScore.timeAt(pc, cursor + 120) > 20);
assert.equal(PianoScore.timeAt(pc, 105), null);
assert.equal(typeof PianoScore.timeAt(piano, 4), 'number', 'tempo-map form still works');

// ---- chord symbols of the jazz quartet and the fusion band: every change, readable, clear of notes and numbers
loadDist(['instruments/jazz-songs', 'instruments/fusion-songs']);
const chordNames = new Set(); let chordRows = 0;
for (const song of [...ENSEMBLE_SONGS.jazzquartet, ...ENSEMBLE_SONGS.fusion]) {
  assert.equal(song.chords[0].beat, 0, song.id + ' starts without a chord');
  const base = { t: 0, beatAt: s => s * song.bpm / 60, signature: song.signatures[0], fifths: song.keySignature.fifths, chords: song.chords };
  const staves = song.parts.filter(p => p.kind !== 'drums').map(p => ({ label: p.kind, notes: p.audioNotes, clefFor: () => /bass/.test(p.kind) ? 'bass' : 'treble' }));
  for (const [w, h] of [[900, 190], [390, 150]]) for (const view of [...staves.map(st => ({ song: { title: song.id, notes: st.notes }, clefFor: st.clefFor })), { song, staves }]) for (let k = 0; k < 9; k++) {
    const cv = canvas(w, view.staves ? h * 2 : h), t = song.duration * k / 8.5;
    StringScore.render(cv, { ...base, ...view, t }); inside(cv, `chords ${song.id} ${w}x${h}`);
    const row = cv.texts.filter(x => /^[A-G][♯♭]?([^0-9]|[0-9]|$)/.test(x.text) && x.px >= 6 && x.baseline === 'alphabetic');
    const force = song.chords.filter(ch => ch.beat <= base.beatAt(t) + 1e-6).at(-1);
    assert(row.length && force, song.id + ': no chord on the score'); chordRows++;
    for (const r of row) chordNames.add(r.text);
    for (let i = 0; i < row.length; i++) {
      if (i) assert(!overlap(row[i - 1], row[i]), `${song.id}: chords overlap: ${row[i - 1].text} / ${row[i].text}`);
      for (const other of cv.texts) if (!row.includes(other)) assert(!overlap(row[i], other), `${song.id}: ${row[i].text} over ${other.text}`);
      for (const [x, y, x1, y1] of cv.heads) if (x1 > 0 && x < w) assert(!overlap(row[i], { x, y, x1, y1 }), `${song.id}: ${row[i].text} over a notehead`);
    }
  }
}
for (const name of chordNames) assert(/^[A-G][♯♭]?(maj7|maj9|m7|m9|m11|m|7|13|9sus|13sus|7sus4|7alt|7♯9|m7♭5|°7)?(\/[A-G][♯♭]?)?$/.test(name), 'chord symbol ' + name);
report.chords = { names: chordNames.size, rows: chordRows };

const dc = canvas(900, 180), drums = DRUMS_DATA.songs[0];
DrumsScore.render(dc, { song: drums, t: 4 });
const dHead = 100 + Math.min(900 * 0.28, 250);
assert(Math.abs(DrumsScore.timeAt(dc, dHead) - 4) < 1e-6);
assert(Math.abs(DrumsScore.timeAt(dc, dHead + 50) - 4 - 60 / (drums.bpm || 132)) < 1e-6);
assert.equal(DrumsScore.timeAt(dc, 90), null);

const guitar = { bpm: 60, duration: 30, fingering: { assignments: [] }, notes: [] }, gc = canvas(900, 180);
gc.ctx.canvas = gc;
GuitarScore.drawStrip(gc.ctx, guitar, { events: [] }, 10, 900, 180);
assert(Math.abs(GuitarScore.timeAt(gc, 100 + 270) - 10) < 1e-6);
assert(Math.abs(GuitarScore.timeAt(gc, 100 + 316) - 11) < 1e-6);
assert.equal(GuitarScore.timeAt(gc, 110), null);
assert.equal(GuitarScore.timeAt(guitar, 5), 5, 'tempo-map form still works');
report.timeAt = true;

// ---- piano strip stays inside the panel for every piece
let windows = 0;
for (const song of SONGS) for (const [w, h] of [[900, 190], [390, 150]]) {
  const cv = canvas(w, h), end = Math.max(...song.notes.map(n => n[0]));
  for (let t = 0; t < end; t += 2.5) { cv.reset(); PianoScore.render(cv, song, t); inside(cv, `piano ${song.id} ${w}x${h} t=${t}`); windows++; }
}
report.pianoWindows = windows;

// ---- drum codes never overlap each other or noteheads
for (const song of DRUMS_DATA.songs) for (const [w, h] of [[900, 190], [390, 150]]) {
  const cv = canvas(w, h), codes = new Set(Object.values(DRUMS_DATA.GM_MAP).map(g => g.code));
  for (let t = 0; t < song.duration; t += 1.7) {
    cv.reset(); DrumsScore.render(cv, { song, t });
    inside(cv, `drums ${song.id} t=${t}`);
    const labels = cv.texts.filter(x => x.text.split('/').every(p => codes.has(p)));
    for (let i = 0; i < labels.length; i++) {
      for (let j = i + 1; j < labels.length; j++) assert(!overlap(labels[i], labels[j]), 'drum codes overlap');
      for (const [x, y, x1, y1] of cv.heads) assert(!overlap(labels[i], { x, y, x1, y1 }), 'drum code over a notehead');
    }
  }
}
report.drums = true;
console.log(JSON.stringify(report, null, 2));
