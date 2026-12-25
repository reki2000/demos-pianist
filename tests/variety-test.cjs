'use strict';
/* Every instrument offers slow and fast music, and the repertoire does not
 * repeat itself: pace is measured from the notes (onsets per second of the
 * leading part), not from the tempo mark. */
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const dist = path.join(__dirname, '..', 'dist');
const GLOBAL = { saxophone: 'SAX', jazzquartet: 'JAZZ_QUARTET', windquintet: 'WIND_QUINTET', brassquintet: 'BRASS_QUINTET' };
const run = (c, f) => vm.runInContext(fs.readFileSync(path.join(dist, f), 'utf8'), c, { filename: f });
function realm() { const c = { console, document: {}, devicePixelRatio: 1, performance: { now: () => 0 }, setTimeout, clearTimeout }; c.window = c; vm.createContext(c); return c; }
const core = [...fs.readFileSync(path.join(dist, 'index.html'), 'utf8').matchAll(/<script src="([^"]+)"/g)].map(m => m[1]).filter(f => !['host.js', 'loader.js', 'ui.js', 'instruments/shell.js', 'repertoire.js'].includes(f));
const loader = realm(); run(loader, 'loader.js');
const book = realm(); run(book, 'repertoire.js');
const onsets = notes => new Set(notes.map(n => Math.round((n[0] ?? n.start ?? n.t) * 50))).size;
// An ensemble is judged by its first, leading part: accompaniment figures run through slow movements too.
const pace = s => onsets(s.parts ? s.parts[0].audioNotes || s.parts[0].notes || s.parts[0].song.notes : s.notes) / s.duration;
// Traditions that are improvised or passed on by ear: their pieces were written for this recital.
const OWN = new Set(['drums', 'jazzquartet', 'oud', 'sitar', 'kora', 'didgeridoo', 'alphorn', 'balafon', 'taiko', 'djembe', 'tabla', 'guzheng', 'duduk', 'tango', 'sankyoku', 'westafrican']);
const report = {};
for (const id of Object.keys(loader.Loader.GROUPS)) {
  const c = realm(); for (const f of core) run(c, f);
  for (const f of loader.Loader.GROUPS[id]) if (f !== 'app.js') run(c, f);
  c.NewInstruments?.register();
  const songs = id === 'piano' ? c.SONGS : c[(GLOBAL[id] || id.toUpperCase()) + '_INSTRUMENT'].songs;
  const p = songs.map(s => [s.id, +pace(s).toFixed(2)]).sort((a, b) => a[1] - b[1]);
  report[id] = Object.fromEntries(p);
  assert(songs.length >= 3, `${id} has only ${songs.length} pieces`);
  const slow = p[0][1], fast = p.at(-1)[1], moods = new Set(songs.map(s => book.Repertoire.get(id, s.id)?.mood));
  assert(fast >= 1.6 * slow, `${id}: ${slow} to ${fast} onsets a second is too uniform`);
  assert([...moods].some(m => m === 'calm' || m === 'lyrical'), id + ' has no slow or lyrical piece');
  assert([...moods].some(m => m === 'lively' || m === 'dramatic'), id + ' has no lively piece');
  const composers = new Set(songs.map(s => s.composer));
  if (!OWN.has(id)) assert(composers.size >= 2, `${id} plays only ${[...composers]}`);
}
const all = book.Repertoire.all(), works = new Map();
for (const p of all) if (p.work) works.set(p.work, (works.get(p.work) || 0) + 1);
for (const [work, n] of works) assert(n <= 2, `${work} is offered on ${n} instruments`);
const bach = all.filter(p => /Bach$/.test(p.composer)).length;
assert(bach <= all.length / 4, `${bach} of ${all.length} pieces are by Bach`);
console.log(JSON.stringify({ pieces: all.length, bach, report }));
