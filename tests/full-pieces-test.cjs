'use strict';
/* Every rebuilt piece is a whole movement: it matches what repertoire-full.cjs
 * makes from the sources, ends at its final bar, keeps range and (winds)
 * monophony, never goes silent for long, and its player poses all the way. */
const assert = require('node:assert/strict');
const { loadDist } = require('./test-support.cjs');
const { build, RANGE } = require('../tools/repertoire-full.cjs');
loadDist(['gl']);
loadDist([
  'kin', 'string-heads', 'bow-hand', 'hand-surface', 'figure','hand-mesh', 'violin-fingering', 'violin-songs', 'violin-model', 'violin-hand', 'violin-hand-frames', 'violin-motion',
  'wind-hands', 'wind-shapes', 'stick-hands', 'keys-model', 'woodwind-fingering', 'woodwind-songs', 'woodwind-model', 'woodwind-instrument',
  'brass-clarinet-songs', 'brass-clarinet-model', 'harp-bass-perc-songs', 'harp-bass-perc-model',
  'trombone-songs', 'trombone-model', 'horn-songs', 'horn-model', 'bassoon-songs', 'bassoon-model', 'tuba-songs', 'tuba-model',
  'ensemble-songs', 'sax-songs', 'sax-model', 'drums-songs', 'drums-model', 'quintet-songs',
  'ensemble-model', 'new-instruments-audio', 'ensemble-instrument', 'viola-songs', 'new-instruments',
], 'instruments');
NewInstruments.register();

// id: [bars in the source edition, quarter-note beats per bar]
const BARS = {
  'bach-partita-bourree': [70, 2],
  'faure-pavane': [42, 4],
  'quantz-capriccio': [42, 4],
  'mozart-andante-k315': [98, 2],
  'handel-larghetto': [44, 3],
  'devienne-rondeau': [178, 2],
  'rameau-tambourin': [62, 4],
  'mozart-clarinet-larghetto': [85, 3],
  'mozart-clarinet-quintet': [197, 4],
  'cavallini-caprice': [26, 4],
  'brandenburg-allegro-assai': [139, 2],
  'tenth-regiment': [104, 3],
  'bach-gounod-ave-maria': [36, 4],
  'neapolitan-dance': [54, 2],
  'mozart-horn-romanze': [79, 4],
  'mozart-horn-rondo': [213, 3],
  'strauss-nocturno': [93, 4],
  'mozart-bassoon-andante': [52, 4],
  'mozart-bassoon-rondo': [150, 3],
  'carmen-entracte': [90, 2],
  'saint-saens-romance': [93, 3],
  'bach-courante-1007': [42, 3],
  'washington-post': [152, 3],
  'mussorgsky-bydlo': [61, 2],
  'bach-bourrees-tuba': [52, 4],
  'mountain-king': [88, 4],
  'old-castle': [106, 3],
  'joplin-solace': [148, 2],
  'rialto-ripples': [108, 4],
  'harp-gnossienne': [82, 4],
  'harp-aeolian': [50, 4],
  'eccles-largo': [16, 4],
  'eccles-courante': [44, 3],
  'bass-bach-gigue': [108, 1.5],
  'marimba-invention': [52, 1.5],
  'marimba-bach-prelude3': [88, 3],
  'brahms-lullaby': [36, 3],
  'unhatched-chicks': [103, 2],
  'faure-apres-un-reve': [47, 3],
  'kegelstatt-menuetto': [158, 3],
  'rameau-sauvages': [80, 4],
  'winds-pavane': [42, 4],
  'anitras-dance': [93, 3],
  'art-of-fugue-9': [130, 4],
  'beethoven-equale': [50, 4],
  'pezel-sonata': [35, 4],
  'stars-and-stripes': [212, 4],
  'dvorak-american-lento': [97, 3],
  'dvorak-american-finale': [382, 2],
  'ases-death': [45, 4],
};

const INSTRUMENTS = {
  flute: FLUTE_INSTRUMENT, oboe: OBOE_INSTRUMENT, clarinet: CLARINET_INSTRUMENT, trumpet: TRUMPET_INSTRUMENT, horn: HORN_INSTRUMENT,
  bassoon: BASSOON_INSTRUMENT, trombone: TROMBONE_INSTRUMENT, tuba: TUBA_INSTRUMENT, saxophone: SAX_INSTRUMENT,
  harp: HARP_INSTRUMENT, bass: BASS_INSTRUMENT, percussion: PERCUSSION_INSTRUMENT, viola: VIOLA_INSTRUMENT,
  windquintet: WIND_QUINTET_INSTRUMENT, brassquintet: BRASS_QUINTET_INSTRUMENT,
};
const MONO = new Set(['flute', 'oboe', 'clarinet', 'trumpet', 'horn', 'bassoon', 'trombone', 'tuba', 'saxophone']);
const rangeOf = { saxophone: RANGE.sax, percussion: RANGE.marimba };
const PART_RANGE = { tp1: RANGE.trumpet, tp2: RANGE.trumpet };

function finite(value, where, seen = new Set(), depth = 0) {
  if (typeof value === 'number') return assert(!Number.isNaN(value), 'NaN at ' + where);
  if (!value || typeof value !== 'object' || depth > 6 || seen.has(value)) return;
  seen.add(value);
  if (ArrayBuffer.isView(value)) { for (const v of value) assert(!Number.isNaN(v), 'NaN at ' + where); return; }
  for (const k in value) if (!['song', 'plan', 'notes'].includes(k)) finite(value[k], where + '.' + k, seen, depth + 1);
}

// The data files hold exactly what the sources produce.
const built = build(), flat = d => (Array.isArray(d) ? d : Object.values(d).flat());
const expected = new Map(Object.values(built).flatMap(flat).map(s => [s.id || s.meta.id, s]));

const report = [];
const seenIds = new Set();
const EARLIER = new Set(['harp-prelude', 'harp-arabesque', 'eine-kleine', 'decet-canon', 'decet-brandenburg']); // not built by repertoire-full.cjs
for (const [kind, instrument] of Object.entries(INSTRUMENTS)) {
  assert(instrument.songs.length >= 2, kind + ' needs two pieces');
  for (const song of instrument.songs) {
    const source = expected.get(song.id);
    if (!source && EARLIER.has(song.id)) continue;
    assert(source, kind + ':' + song.id + ' is not built from a source');
    seenIds.add(song.id);
    const parts = song.parts ? song.parts.map(p => ({ id: p.id, notes: p.audioNotes })) : [{ id: kind, notes: song.notes }];
    const sourceNotes = source.parts ? source.parts.map(p => p.notes) : [source.notes];
    parts.forEach((p, i) => assert.deepEqual(p.notes, sourceNotes[i], song.id + ': stale data, run node tools/repertoire-full.cjs'));

    const all = parts.flatMap(p => p.notes).sort((a, b) => a[0] - b[0]);
    assert(song.duration >= 60, `${song.id} is only ${song.duration}s`);
    let end = 0, gap = 0;
    for (const n of all) { gap = Math.max(gap, n[0] - end); end = Math.max(end, n[0] + n[1]); }
    assert(gap <= 8, `${song.id} is silent for ${gap.toFixed(1)}s`);
    assert(end <= song.duration + 1e-6);
    assert(BARS[song.id], 'no bar count for ' + song.id);
    const [bars, beats] = BARS[song.id], bar = beats * 60 / song.bpm;
    assert(end > (bars - 1) * bar - 1e-3 && end <= bars * bar + 1e-3, `${song.id} ends at bar ${(end / bar).toFixed(2)}, expected ${bars}`);
    for (const p of parts) {
      const [lo, hi] = PART_RANGE[p.id] || rangeOf[p.id] || RANGE[p.id] || rangeOf[kind] || RANGE[kind];
      let last = 0;
      for (const n of p.notes) {
        assert(n.length >= 4 && n.every(Number.isFinite) && n[1] > 0 && n[3] > 0 && n[3] <= 127, song.id + ' bad note ' + n);
        assert(n[2] >= lo && n[2] <= hi, `${song.id} ${p.id} pitch ${n[2]} outside ${lo}..${hi}`);
        if (MONO.has(kind) || song.parts) { assert(n[0] >= last - 2e-4, `${song.id} ${p.id} overlaps at ${n[0]}`); last = n[0] + n[1]; }
      }
    }
    const plan = instrument.plan(song);
    for (let i = 0; i < 200; i++) {
      const t = song.duration * i / 199;
      finite(instrument.stateAt(plan, t), song.id + '@' + t.toFixed(2));
    }
    report.push([kind, song.id, Math.round(song.duration)]);
  }
}
// Quartet and decet movements: the same data check; ensemble-test poses their players.
for (const song of [...ENSEMBLE_SONGS.quartet, ...ENSEMBLE_SONGS.ensemble]) {
  const source = expected.get(song.id); if (!source) { assert(EARLIER.has(song.id), song.id); continue; }
  seenIds.add(song.id);
  song.parts.forEach((p, i) => assert.deepEqual(p.audioNotes, source.parts[i].notes, song.id + ': stale data, run node tools/repertoire-full.cjs'));
}
assert.deepEqual([...expected.keys()].filter(id => !seenIds.has(id)), [], 'built pieces that no instrument offers');
console.log(JSON.stringify({ pieces: report.length, seconds: report }));
