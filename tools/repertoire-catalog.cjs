'use strict';
/* Builds PIECES in dist/repertoire.js from the song files plus the editorial
 * table below (mood, shared work, excerpt). Run after changing any repertoire:
 *   node tools/repertoire-catalog.cjs          rewrite dist/repertoire.js
 *   node tools/repertoire-catalog.cjs --check  fail when it is out of date (CI) */
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path'), assert = require('node:assert/strict');
const dist = path.join(__dirname, '..', 'dist');
const EDIT = { // song id: [mood, work, excerpt]
  hero: ['dramatic'], elise: ['lyrical'], moon: ['calm'], clair: ['calm'], turkish: ['lively'], prelude: ['calm', 'bwv846'], rain: ['lyrical'], revolution: ['dramatic'], fantasy: ['dramatic'], lament: ['calm'],
  entertainer: ['lively', 'entertainer'], maple: ['lively', 'maple'], saints: ['lively', 'saints'], grace: ['calm'], gymnopedie: ['calm'], traumerei: ['lyrical'], liebestraum: ['lyrical'], cakewalk: ['lively'],
  asturias: ['dramatic'], lagrima: ['calm'], recuerdos: ['calm'], granada: ['lyrical'], sevilla: ['lively'], capricho: ['lyrical'], andaluza: ['dramatic'],
  air: ['calm'], czardas: ['dramatic'], meditation: ['lyrical'], 'bach-preludio': ['lively'],
  'cello:prelude': ['calm', 'bwv1007'], swan: ['lyrical'], gigue: ['lively'], menuet: ['lively', 'bwv1007-menuets'],
  'bach-partita-bourree': ['lively'], 'mozart-andante-k315': ['lyrical'], 'handel-larghetto': ['calm'], 
  'eine-kleine': ['lively'], 'decet-canon': ['calm', 'canon'], 'decet-brandenburg': ['lively'],
  'art-of-fugue-9': ['lively'], 'beethoven-equale': ['calm'], 
  'blue-lantern': ['lyrical'], 'after-the-last-train': ['lively'], 
  'brandenburg-allegro-assai': ['lively'], 'tenth-regiment': ['lively'], 'mozart-clarinet-larghetto': ['calm'], 'mozart-clarinet-quintet': ['lyrical'], 
  'mozart-horn-romanze': ['lyrical'], 'mozart-horn-rondo': ['lively'], 
  'mozart-bassoon-andante': ['calm'], 'mozart-bassoon-rondo': ['lively'],
  'bach-courante-1007': ['lively'],
  'mussorgsky-bydlo': ['calm'], 'bach-bourrees-tuba': ['lively', 'bwv1009-bourrees'], 
  'midnight-ride': ['lively'], 'four-way-conversation': ['dramatic'],
  'harp-prelude': ['calm', 'bwv846'], 'harp-arabesque': ['lyrical'], 'bass-bach-gigue': ['lively'],
  'harbor-glass': ['lively'], 'copper-evening': ['lyrical'], 'bourree-bwv996': ['lively', 'bwv996-bourree'],
  'faure-pavane': ['calm', 'pavane'], 'winds-pavane': ['calm', 'pavane'], 'quantz-capriccio': ['lively'], 'devienne-rondeau': ['lively'], 'rameau-tambourin': ['lively'], 'cavallini-caprice': ['dramatic'],
  'bach-gounod-ave-maria': ['calm'], 'neapolitan-dance': ['lively'], 'strauss-nocturno': ['calm'], 'carmen-entracte': ['lively'], 'saint-saens-romance': ['calm'], 'washington-post': ['lively'], 'mountain-king': ['dramatic'],
  'old-castle': ['calm'], 'joplin-solace': ['lyrical'], 'rialto-ripples': ['lively'], 'harp-gnossienne': ['calm'], 'harp-aeolian': ['dramatic'], 'eccles-largo': ['calm'], 'eccles-courante': ['lively'], 'brahms-lullaby': ['calm'], 'unhatched-chicks': ['lively'],
  'faure-apres-un-reve': ['calm'], 'kegelstatt-menuetto': ['lyrical'], 'rameau-sauvages': ['lively'], 'anitras-dance': ['lyrical'], 'pezel-sonata': ['lyrical'], 'stars-and-stripes': ['lively'],
  'dash-for-the-door': ['lively'], 'salt-on-the-rim': ['lively'], 'night-shift': ['lively'], 'carousel-no-brakes': ['lively'], 'blackout-on-sixth': ['dramatic'],
  'redline': ['dramatic'], 'paper-kites': ['lively'], 'odd-socks': ['lively'], 'last-bus': ['dramatic'], 'turbine': ['lively'],
  'snow-on-the-platform': ['calm'], 'low-tide': ['calm'], 'dvorak-american-lento': ['calm'], 'dvorak-american-finale': ['lively'], 'ases-death': ['calm'],
  'marimba-invention': ['lively'], 'marimba-bach-prelude3': ['dramatic'],
};
Object.assign(EDIT, JSON.parse(fs.readFileSync(path.join(__dirname, 'world', 'edit.json'), 'utf8'))); // written by tools/world/build.cjs
const GLOBALS = { violin: 'VIOLIN', viola: 'VIOLA', cello: 'CELLO', bass: 'BASS', guitar: 'GUITAR', harp: 'HARP', flute: 'FLUTE', oboe: 'OBOE', clarinet: 'CLARINET', bassoon: 'BASSOON', saxophone: 'SAX', trumpet: 'TRUMPET', horn: 'HORN', trombone: 'TROMBONE', tuba: 'TUBA', percussion: 'PERCUSSION', drums: 'DRUMS', quartet: 'QUARTET', windquintet: 'WIND_QUINTET', brassquintet: 'BRASS_QUINTET', jazzquartet: 'JAZZ_QUARTET', fusion: 'FUSION', ensemble: 'ENSEMBLE' };
function context() { const c = { console, document: {}, devicePixelRatio: 1, performance: { now: () => 0 }, setTimeout, clearTimeout }; c.window = c; vm.createContext(c); return c; }
const run = (c, file) => vm.runInContext(fs.readFileSync(path.join(dist, file), 'utf8'), c, { filename: file });
const core = [...fs.readFileSync(path.join(dist, 'index.html'), 'utf8').matchAll(/<script src="([^"]+)"/g)].map(m => m[1]).filter(f => !['host.js', 'loader.js', 'ui.js', 'instruments/shell.js', 'repertoire.js'].includes(f));
const groups = (() => { const c = context(); run(c, 'loader.js'); return c.Loader.GROUPS; })();
/* Every group runs in its own realm with only the core scripts, which also
 * proves that loader.js lists everything an instrument needs. */
function songsOf(id) {
  const c = context(); for (const f of core) run(c, f);
  for (const f of groups[id]) if (f !== 'app.js') run(c, f);
  c.NewInstruments?.register();
  const songs = id === 'piano' ? c.SONGS : c[(GLOBALS[id] || id.toUpperCase()) + '_INSTRUMENT']?.songs;
  assert(songs?.length, id + ': no songs after loading its group');
  return songs;
}
function build() {
  const out = {};
  for (const id of Object.keys(groups)) {
    out[id] = {};
    for (const s of songsOf(id)) {
      const e = EDIT[id + ':' + s.id] || EDIT[s.id]; assert(e, id + ':' + s.id + ' is missing from the editorial table in tools/repertoire-catalog.cjs');
      const row = [s.title, s.composer, Math.round(s.duration), e[0]]; if (e[1] || e[2]) row.push(e[1] || ''); if (e[2]) row.push('excerpt');
      out[id][s.id] = row;
    }
  }
  return out;
}
const pieces = build(), file = path.join(dist, 'repertoire.js'), source = fs.readFileSync(file, 'utf8');
const text = '{\n' + Object.entries(pieces).map(([id, songs]) => '    ' + id + ': {\n' + Object.entries(songs).map(([k, v]) => '      ' + JSON.stringify(k) + ': ' + JSON.stringify(v) + ',\n').join('') + '    },\n').join('') + '  }';
const next = source.replace(/\/\*PIECES\*\/[\s\S]*?\/\*END\*\//, () => '/*PIECES*/' + text + '/*END*/');
if (process.argv.includes('--check')) {
  assert.equal(source, next, 'dist/repertoire.js is out of date: run node tools/repertoire-catalog.cjs');
  const c = context(); run(c, 'repertoire.js');
  for (const p of c.Repertoire.PROGRAMS) for (const item of p.items) { const [i, s] = item.split(':'); assert(c.Repertoire.get(i, s), 'Program "' + p.name + '" names a missing piece: ' + item); }
  assert.deepEqual([...c.Repertoire.INSTRUMENTS].map(i => i.id).sort(), Object.keys(groups).sort());
} else fs.writeFileSync(file, next);
console.log(JSON.stringify({ instruments: Object.keys(pieces).length, pieces: Object.values(pieces).reduce((n, s) => n + Object.keys(s).length, 0), groupsLoadStandalone: true }));
