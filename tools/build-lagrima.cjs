'use strict';
/* Adds Tárrega's "Lágrima" to dist/instruments/guitar-songs.js. The other
 * pieces are not changed; running it again replaces only this one.
 *   node tools/build-lagrima.cjs
 * Source: data/repertoire-sources/full/lagrima.mid, a two-guitar layout of the
 * solo (see data/repertoire-sources/README.md). Both staves together are the
 * solo; a pitch struck on both at once is kept once, with the longer value.
 * The MIDI plays each section once, so the form is written out here:
 * A A B B A (bars 1-8 twice, 9-16 twice, then bars 1-8 to "Fine").
 * Tempo, dynamics and the small broadenings at section ends are ours. */
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const { readMidi } = require('./midi.cjs');
const root = path.join(__dirname, '..'), file = path.join(root, 'dist/instruments/guitar-songs.js');
const sandbox = {}; sandbox.window = sandbox; vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox);

const midi = readMidi(fs.readFileSync(path.join(root, 'data/repertoire-sources/full/lagrima.mid')));
const written = new Map();
for (const [staff, track] of midi.tracks.filter(t => t.notes.length).entries())
  for (const n of track.notes) {
    const key = n.beat + ':' + n.pitch, old = written.get(key);
    if (!old || n.length > old.length) written.set(key, { beat: n.beat, length: n.length, pitch: n.pitch, melody: staff === 0 });
  }
const BAR = 3, SECTION = 8 * BAR, BPM = 68;
const FORM = [0, 0, 1, 1, 0]; // A A B B A
/* Quarter-note tempo across one section: the last bar broadens; the final one more. */
const passes = FORM.map((section, i) => ({ section, from: i * SECTION, last: i === FORM.length - 1 }));
const tempos = [];
for (const p of passes) {
  const steps = [[0, p.section ? 66 : BPM], [SECTION - BAR, p.last ? 56 : 62], [SECTION - 2, p.last ? 46 : 58]];
  for (const [at, bpm] of steps) tempos.push({ beat: p.from + at, bpm });
}
let clock = 0;
tempos.forEach((t, i) => { if (i) clock += (t.beat - tempos[i - 1].beat) * 60 / tempos[i - 1].bpm; t.time = clock; });
const seconds = beat => { const t = tempos.findLast(t => t.beat <= beat); return t.time + (beat - t.beat) * 60 / t.bpm; };
const round = x => Math.round(x * 1e5) / 1e5;
const notes = [];
for (const [i, p] of passes.entries())
  for (const n of written.values()) {
    const at = n.beat - p.section * SECTION; if (at < 0 || at >= SECTION) continue;
    const beat = p.from + at, bass = !n.melody && n.pitch < 55, phrase = at % (4 * BAR) / (4 * BAR);
    // A singing top line over soft inner voices; each repeat a shade quieter; four-bar swell.
    let v = n.melody ? 84 : bass ? 70 : 54;
    if (at % BAR === 0) v += 4;
    v += Math.round(7 * Math.sin(Math.PI * phrase)) - (i === 1 || i === 3 ? 8 : 0) - (p.last ? 6 : 0);
    notes.push([round(seconds(beat)), round(seconds(beat + n.length) - seconds(beat)), n.pitch, v]);
  }
notes.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
const song = {
  id: 'lagrima', title: 'Lágrima', composer: 'Tárrega', opus: 'Prelude · Andante',
  strumWindow: 0.035, keyFifths: 4,
  signatures: [{ beat: 0, numerator: 3, denominator: 4 }],
  tempos: tempos.map(t => ({ time: round(t.time), beat: t.beat, bpm: t.bpm })),
  duration: round(seconds(FORM.length * SECTION) + 2),
  notes,
};
const songs = sandbox.GUITAR_SONGS.filter(s => s.id !== song.id); songs.push(song);
fs.writeFileSync(file, require('./json-pack.cjs').script('GUITAR_SONGS', JSON.parse(JSON.stringify(songs)),
  '// Alhambra fingering references: tools/build-repertoire.cjs and data/repertoire-sources/.\n'));
console.log(JSON.stringify({ id: song.id, notes: notes.length, duration: song.duration }));
