'use strict';
/* Builds the full-length repertoire from the freely licensed MIDI files in
 * data/repertoire-sources/full/ (see data/repertoire-sources/README.md). Each target file holds one
 * `/*FULL*\/ ... /*END FULL*\/` block that this script rewrites.
 *   node tools/repertoire-full.cjs && node tools/repertoire-catalog.cjs && node tests/full-pieces-test.cjs
 * Tempo maps are flattened to one bpm per movement; dynamics and articulation
 * are shaped here (the source MIDI has none). No pitches are composed: notes are
 * only selected, moved by octaves (or a stated transposition) and joined. */
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const { readMidi } = require('./midi.cjs');
const jsonPack = require('./json-pack.cjs');
const ROOT = path.join(__dirname, '..'), SRC = path.join(ROOT, 'data', 'repertoire-sources', 'full'), OUT = path.join(ROOT, 'dist', 'instruments');

const RANGE = { flute: [60, 96], oboe: [58, 91], clarinet: [50, 91], bassoon: [34, 72], trumpet: [52, 82], horn: [41, 77], trombone: [40, 70], tuba: [28, 65], sax: [49, 80], bass: [28, 62], viola: [48, 88], marimba: [45, 96],
  harp: [24, 103], violin: [55, 96], cello: [36, 74], guitar: [40, 79], piano: [28, 96] };
const midis = new Map();
function midi(name) {
  if (!midis.has(name)) midis.set(name, readMidi(fs.readFileSync(path.join(SRC, name + '.mid'))));
  return midis.get(name);
}
const sounding = m => m.tracks.filter(t => t.notes.length);
const track = (name, i = 0) => sounding(midi(name))[i].notes.map(n => ({ b: n.beat, l: n.length, p: n.pitch }));
const endOf = list => list.reduce((e, n) => Math.max(e, n.b + n.l), 0);
const slice = (list, from, to) => list.filter(n => n.b >= from - 1e-6 && n.b < to - 1e-6).map(n => ({ ...n, b: n.b - from, l: Math.min(n.l, to - n.b) }));
const move = (list, semis) => list.map(n => ({ ...n, p: n.p + semis }));
const at = (list, beats) => list.map(n => ({ ...n, b: n.b + beats }));

// Highest note at each onset, cut off by the next onset.
function top(list) {
  const by = new Map();
  for (const n of list) { const k = Math.round(n.b * 96); if (!by.has(k) || by.get(k).p < n.p) by.set(k, n); }
  const out = [...by.values()].sort((a, b) => a.b - b.b).map(n => ({ ...n }));
  for (let i = 0; i + 1 < out.length; i++) out[i].l = Math.min(out[i].l, out[i + 1].b - out[i].b);
  return out;
}
// Top voice of a keyboard or merged staff: a lower note that starts while a
// higher one is still held belongs to the accompaniment.
function skyline(list) {
  const out = [];
  for (const n of [...list].sort((a, b) => a.b - b.b || b.p - a.p)) {
    const last = out[out.length - 1];
    if (last && n.b < last.b + last.l - 1e-6 && (n.p <= last.p || n.b <= last.b + 1e-6)) continue;
    if (last) last.l = Math.min(last.l, n.b - last.b);
    out.push({ ...n });
  }
  return out;
}
const fold = (p, [lo, hi]) => { while (p < lo) p += 12; while (p > hi) p -= 12; return p; };
// One octave shift for a whole passage (the one needing fewest folds), then fold the rest.
function fit(list, range) {
  if (!list.length) return list;
  const out = k => list.filter(n => n.p + 12 * k < range[0] || n.p + 12 * k > range[1]).length;
  const k = [0, -1, 1, -2, 2].reduce((best, k) => (out(k) < out(best) ? k : best), 0);
  return list.map(n => ({ ...n, p: fold(n.p + 12 * k, range) }));
}
// Tutti rests longer than 8 s are given to the orchestra's leading line.
function fillTuttis(solo, orchestra, range, bpm, total) {
  const limit = 7.5 * bpm / 60, line = skyline(orchestra), out = [];
  let from = 0;
  for (const n of [...solo, { b: total, l: 0, end: true }]) {
    // The close of a movement is always played, however short the closing tutti.
    if (n.b - from > (n.end ? 2 : limit)) out.push(...fit(line.filter(m => m.b >= from - 1e-6 && m.b < n.b - (n.end ? 0 : 0.25)).map(m => ({ ...m, l: Math.min(m.l, n.b - m.b), tutti: true })), range));
    if (!n.end) out.push(n);
    from = Math.max(from, n.b + n.l);
  }
  return out;
}
// The two hands of a piano score, or every staff of a file, as one list without doublings.
const together = (...lists) => [...new Map(lists.flat().map(n => [Math.round(n.b * 96) + ':' + n.p, n])).values()];
// k-th note from the top (or, with k < 0, from the bottom) of every chord; where
// the chord has fewer notes the outermost one is doubled.
function layer(list, k) {
  const chords = new Map();
  for (const n of list) { const at = Math.round(n.b * 96); (chords.get(at) || chords.set(at, []).get(at)).push(n); }
  return top([...chords.values()].map(c => { c.sort((a, b) => b.p - a.p); return { ...(k >= 0 ? c[Math.min(k, c.length - 1)] : c[Math.max(0, c.length + k)]) }; }));
}
// At most two notes of a string part at once: the outer ones.
function stops(list) {
  const a = top(list), low = layer(list, -1), have = new Set(a.map(n => Math.round(n.b * 96) + ':' + n.p));
  return [...a, ...low.filter(n => !have.has(Math.round(n.b * 96) + ':' + n.p))];
}
const round = x => Math.round(x * 1e4) / 1e4;
// Phrase-shaped dynamics and articulation; returns host notes [sec, sec, midi, velocity].
function perform(list, bpm, bar, range) {
  const spb = 60 / bpm, sorted = [...list].sort((a, b) => a.b - b.b || a.p - b.p);
  const mean = sorted.reduce((s, n) => s + n.p, 0) / sorted.length, phrase = bar * 4, total = endOf(sorted);
  const nextSame = new Map(), later = new Array(sorted.length);
  for (let i = sorted.length - 1; i >= 0; i--) { later[i] = nextSame.get(sorted[i].p); nextSame.set(sorted[i].p, sorted[i].b); }
  return sorted.map((n, i) => {
    const inBar = n.b % bar, metric = inBar < 1e-3 ? 7 : Math.abs(inBar - bar / 2) < 1e-3 ? 3 : Number.isInteger(round(inBar)) ? 1 : -2;
    const arch = Math.sin(Math.PI * ((n.b % phrase) / phrase)) * 9 - 4;
    const contour = Math.max(-9, Math.min(9, (n.p - mean) * 0.7));
    const vel = Math.max(40, Math.min(118, Math.round(80 + metric + arch + contour - (n.tutti ? 8 : 0) - (total - n.b < bar ? 6 : 0))));
    const gap = later[i] !== undefined && later[i] - (n.b + n.l) < 1e-3 ? 0.82 : 0.95;
    const p = range ? fold(n.p, range) : n.p;
    // A very short grace note keeps an audible length only up to the next note.
    const next = sorted[i + 1], room = next && n.l <= next.b - n.b + 1e-6 && next.b > n.b ? (next.b - n.b) * spb - 2e-4 : Infinity;
    return [round(n.b * spb), round(Math.min(room, Math.max(0.03, n.l * spb * gap))), p, vel];
  });
}

const fifthsUp = (f, semis) => ((f + semis * 7) % 12 + 17) % 12 - 5;
function song(id, title, composer, opus, bpm, num, den, list, opts) {
  const bar = num * 4 / den, total = opts.total ?? endOf(list), notes = perform(list, bpm, bar, opts.range);
  return {
    id, title, composer, opus, bpm, duration: round(total * 60 / bpm + 1), notes,
    signatures: [{ beat: 0, numerator: num, denominator: den }],
    keySignature: { fifths: opts.fifths }, ...opts.extra,
  };
}
// A monophonic part of one source file, optionally transposed.
function solo(id, title, composer, opus, bpm, num, den, source, range, opts = {}) {
  const semis = opts.semis || 0, list = move(opts.list || top(track(source, opts.track || 0)), semis);
  return song(id, title, composer, opus, bpm, num, den, list, { range, fifths: fifthsUp(opts.fifths ?? midi(source).keySignatures[0].fifths, semis), total: opts.total ?? endOf(sounding(midi(source)).flatMap(t => t.notes.map(n => ({ b: n.beat, l: n.length })))), extra: opts.extra });
}
// A solo with accompaniment in the same file or in its own file.
function concerto(id, title, composer, opus, bpm, num, den, soloList, orchestra, total, range, fifths, extra) {
  return song(id, title, composer, opus, bpm, num, den, fillTuttis(soloList, orchestra, range, bpm, total), { range, fifths, total, extra });
}
const hornExtra = f => ({ writtenTranspose: 7, writtenFifths: fifthsUp(f, 7) });
function build() {
  const bach = 'Johann Sebastian Bach', mozart = 'Wolfgang Amadeus Mozart', handel = 'George Frideric Handel', beethoven = 'Ludwig van Beethoven';
  const R = RANGE;

  // ---- woodwinds ----
  const k315 = top(track('k315-flute'));
  const flute = [
    solo('bach-partita-bourree', 'Partita in A minor — Bourrée anglaise', bach, 'BWV 1013, IV · solo flute', 88, 2, 4, 'bwv1013-bourree', R.flute),
    solo('faure-pavane', 'Pavane', 'Gabriel Fauré', 'Op. 50 · flute part of an arrangement for flute and guitar', 66, 4, 4, 'op50-pavane', R.flute),
    solo('quantz-capriccio', 'Capriccio in D', 'Johann Joachim Quantz', 'Giedde collection I,17 · solo flute', 108, 4, 4, 'quantz-capriccio', R.flute),
    concerto('mozart-andante-k315', 'Andante in C for Flute and Orchestra', mozart, 'K. 315 · solo part; tuttis: first violin line', 46, 2, 4, k315, track('k315-violin1'), endOf(k315), R.flute, 0),
  ];
  const oboe = [
    solo('handel-larghetto', 'Sonata in F — Larghetto', handel, 'HWV 369, I · recorder sonata, solo line on oboe', 72, 3, 4, 'hwv369-1-larghetto', R.oboe),
    solo('devienne-rondeau', 'Oboe Sonata in F — Rondeau', 'François Devienne', 'Op. 70 No. 2 · oboe part', 126, 2, 4, 'devienne-op70-2', R.oboe),
    solo('rameau-tambourin', 'Tambourin', 'Jean-Philippe Rameau', 'Pièces de clavecin (1724) · upper voice on oboe', 176, 2, 2, 'tambourin', R.oboe, { list: skyline(track('tambourin')) }),
  ];

  // ---- clarinet: K. 581, complete clarinet part ----
  const k581 = (n, id, title, opus, bpm, num, den) => {
    const clar = top(track('k581-' + n)), orch = track('k581-' + n, 1), total = endOf(sounding(midi('k581-' + n)).flatMap(t => t.notes.map(x => ({ b: x.beat, l: x.length }))));
    return concerto(id, title, mozart, opus, bpm, num, den, clar, orch, total, R.clarinet, midi('k581-' + n).keySignatures[0].fifths);
  };
  const clarinet = [
    k581(2, 'mozart-clarinet-larghetto', 'Clarinet Quintet — Larghetto', 'K. 581, II · clarinet part', 50, 3, 4),
    k581(1, 'mozart-clarinet-quintet', 'Clarinet Quintet — Allegro', 'K. 581, I · clarinet part; tuttis: first violin line', 132, 4, 4),
    solo('cavallini-caprice', 'Caprice No. 8', 'Ernesto Cavallini', '30 Caprices · solo clarinet', 84, 4, 4, 'cavallini-8', R.clarinet, { semis: -2 }),
  ];

  // ---- trumpet ----
  const tromba = top(track('bwv1047-3'));
  const trumpet = [
    concerto('brandenburg-allegro-assai', 'Brandenburg Concerto No. 2 — Allegro assai', bach, 'BWV 1047, III · trumpet part (octave lower); tuttis: upper parts', 108, 2, 4, tromba, [1, 2, 3].flatMap(i => track('bwv1047-3', i)), endOf(track('bwv1047-3', 2)), R.trumpet, -1),
    // The cornet part is written for B-flat cornet: a tone above concert pitch.
    solo('tenth-regiment', 'Tenth Regiment March', 'R. B. Hall', 'Solo cornet part', 180, 6, 8, 'tenth-regiment-cornet', R.trumpet, { semis: -2 }),
    solo('bach-gounod-ave-maria', 'Ave Maria', 'Bach / Gounod', 'Meditation on the Prelude in C · transcribed for trumpet, from the entry of the melody', 58, 4, 4, 'ave-maria', R.trumpet, { list: top(slice(track('ave-maria'), 16, 160)), total: 143 }),
    solo('neapolitan-dance', 'Neapolitan Dance (Swan Lake)', 'Pyotr Ilyich Tchaikovsky', 'Op. 20, Act III · solo part', 88, 2, 4, 'neapolitan-dance', R.trumpet),
  ];

  // ---- horn ----
  const k447 = track('k447', 2), k447o = track('k447', 3), k495 = track('k495', 2), k495o = track('k495', 3);
  const mvt = (id, title, opus, bpm, num, den, s, o, from, to, fifths) =>
    concerto(id, title, mozart, opus, bpm, num, den, top(slice(s, from, to)), slice(o, from, to), to - from, R.horn, fifths, hornExtra(fifths));
  const horn = [
    mvt('mozart-horn-romanze', 'Horn Concerto No. 3 — Romanze', 'K. 447, II · solo part; tuttis: orchestral top line', 80, 4, 4, k447, k447o, 737, 1057, -4),
    mvt('mozart-horn-rondo', 'Horn Concerto No. 4 — Rondo', 'K. 495, III · solo part; tuttis: orchestral top line', 180, 6, 8, k495, k495o, 1147, endOf(k495o), -3),
    concerto('strauss-nocturno', 'Nocturno', 'Franz Strauss', 'Op. 7 · horn part; interludes: piano top line', 66, 4, 4, top(track('strauss-op7')), track('strauss-op7', 1), endOf(track('strauss-op7', 1)), R.horn, -5, hornExtra(-5)),
  ];

  // ---- bassoon: K. 191, all three movements ----
  const k191 = (n, id, title, opus, bpm, num, den) => {
    const m = 'k191-' + n;
    return concerto(id, title, mozart, opus, bpm, num, den, top(track(m, 2)), track(m, 5), endOf(track(m, 5)), R.bassoon, midi(m).keySignatures[0].fifths);
  };
  const bassoon = [
    k191(2, 'mozart-bassoon-andante', 'Bassoon Concerto in B-flat — Andante ma adagio', 'K. 191, II · solo part; tuttis: first violin line', 60, 4, 4),
    k191(3, 'mozart-bassoon-rondo', 'Bassoon Concerto in B-flat — Rondo', 'K. 191, III · solo part; tuttis: first violin line', 120, 3, 4),
    solo('carmen-entracte', 'Carmen — Entr’acte to Act II', 'Georges Bizet', '“Les dragons d’Alcala” · top line of the piano score, an octave lower', 104, 2, 4, 'carmen-act2', R.bassoon, { list: skyline(track('carmen-act2')), semis: -12 }),
  ];

  // ---- trombone and tuba ----
  const trombone = [
    concerto('saint-saens-romance', 'Romance', 'Camille Saint-Saëns', 'Op. 36 · horn part on trombone, down a fourth; interludes: piano top line', 58, 3, 4, move(top(track('op36-romance')), -5), move(track('op36-romance', 1), -5), endOf(track('op36-romance', 1)), R.trombone, 0),
    solo('bach-courante-1007', 'Cello Suite No. 1 — Courante', bach, 'BWV 1007 · arr. for trombone, up a fourth', 88, 3, 4, 'bwv1007-courante', R.trombone, { semis: 5 }),
    solo('washington-post', 'The Washington Post', 'John Philip Sousa', 'March (1889) · melody on trombone', 184, 6, 8, 'washington-post', R.trombone, { list: skyline(track('washington-post')), semis: -12 }),
  ];
  // Bydło: the melody is the upper staff; where it is doubled in octaves take the lower note.
  const upper = track('bydlo'), onsets = new Map();
  for (const n of upper) { const k = Math.round(n.b * 96); (onsets.get(k) || onsets.set(k, []).get(k)).push(n); }
  const melody = top([...onsets.values()].map(ns => {
    const high = ns.reduce((a, b) => (b.p > a.p ? b : a));
    return ns.reduce((low, n) => (n.p % 12 === high.p % 12 && n.p < low.p ? n : low), high);
  }));
  const tubaBass = { extra: { clef: 'bass' } };
  const tuba = [
    solo('mussorgsky-bydlo', 'Pictures at an Exhibition — Bydło', 'Modest Mussorgsky', 'No. 4 · melody of the piano original, arr. for tuba in G minor', 50, 2, 4, 'bydlo', R.tuba, { list: melody, semis: -1, fifths: 5, ...tubaBass }),
    solo('bach-bourrees-tuba', 'Cello Suite No. 3 — Bourrées I & II', bach, 'BWV 1009 · arr. for tuba, down a fourth', 132, 4, 4, 'bwv1009-bourrees', R.tuba, { semis: -5, ...tubaBass }),
    solo('mountain-king', 'In the Hall of the Mountain King', 'Edvard Grieg', 'Peer Gynt Suite No. 1, Op. 46 No. 4 · melody arr. for tuba, down a fourth', 152, 4, 4, 'op46-4', R.tuba, { list: skyline(track('op46-4')), semis: -5, ...tubaBass }),
  ];

  // ---- saxophone ----
  const alto = fifths => ({ extra: { writtenTranspose: 9, writtenFifths: fifthsUp(fifths, 9) } });
  const sax = [
    concerto('old-castle', 'Pictures at an Exhibition — The Old Castle', 'Modest Mussorgsky', 'No. 2 · top line of the piano original on alto saxophone, up a semitone; introduction: left hand', 84, 6, 8, move(skyline(track('old-castle')), 1), move(track('old-castle', 1), 1), endOf(track('old-castle', 1)), R.sax, 0, alto(0).extra),
    solo('joplin-solace', 'Solace', 'Scott Joplin', 'A Mexican Serenade (1909) · melody, arr. for alto saxophone', 66, 2, 4, 'solace', R.sax, { list: skyline(track('solace')), semis: -12, ...alto(-1) }),
    solo('rialto-ripples', 'Rialto Ripples', 'George Gershwin & Will Donaldson', 'Rag (1917) · melody, arr. for alto saxophone', 200, 2, 2, 'rialto-ripples', R.sax, { list: skyline(track('rialto-ripples')), ...alto(-1) }),
  ];

  // ---- bass, marimba, viola ----
  const bass = [
    solo('eccles-largo', 'Sonata in G minor — Largo', 'Henry Eccles', 'I · violin sonata on double bass, two octaves lower', 42, 4, 4, 'eccles-1', R.bass, { semis: -24 }),
    solo('eccles-courante', 'Sonata in G minor — Courante', 'Henry Eccles', 'II · violin sonata on double bass, two octaves lower', 126, 3, 4, 'eccles-2', R.bass, { semis: -24 }),
    solo('bass-bach-gigue', 'Cello Suite No. 3 — Gigue', bach, 'BWV 1009 · arr. for double bass in F', 80, 3, 8, 'bwv1009-gigue', R.bass, { semis: -7 }),
  ];
  const all = (name, semis) => move(together(...sounding(midi(name)).map((t, i) => track(name, i))), semis);
  const lullaby = all('op49-4', 0);
  const mallet = { extra: { percKind: 'marimba' } };
  const percussion = [
    song('marimba-invention', 'Invention No. 4 (Marimba)', bach, 'BWV 775 · both voices on marimba', 70, 3, 8, all('bwv775', 0), { range: R.marimba, fifths: -1, ...mallet }),
    song('marimba-bach-prelude3', 'Cello Suite No. 3 — Prelude', bach, 'BWV 1009 · arr. for marimba, octave higher', 80, 3, 4, all('bwv1009-prelude', 12), { range: R.marimba, fifths: 0, ...mallet }),
    song('brahms-lullaby', 'Lullaby', 'Johannes Brahms', 'Op. 49 No. 4 · two verses, voice and piano on marimba, up a fifth', 63, 3, 4, move([...lullaby, ...at(lullaby, 54)], 7), { range: R.marimba, fifths: -2, total: 108, ...mallet }),
    song('unhatched-chicks', 'Ballet of the Unhatched Chicks', 'Modest Mussorgsky', 'Pictures at an Exhibition, No. 5 · on marimba', 168, 2, 4, all('unhatched-chicks', 0), { range: R.marimba, fifths: -1, ...mallet }),
  ];
  const harp = [
    song('harp-gnossienne', 'Gnossienne No. 1', 'Erik Satie', 'Piano original on harp', 80, 4, 4, all('gnossienne-1', 0), { range: R.harp, fifths: -4 }),
    song('harp-aeolian', 'Étude “Aeolian Harp”', 'Frédéric Chopin', 'Op. 25 No. 1 · piano original on harp', 104, 4, 4, all('op25-1', 0), { range: R.harp, fifths: -4 }),
  ];
  const viola = [
    concerto('faure-apres-un-reve', 'Après un rêve', 'Gabriel Fauré', 'Op. 7 No. 1 · vocal line on viola', 58, 3, 4, top(track('op7-1')), track('op7-1', 1), endOf(track('op7-1', 1)), R.viola, -3),
    concerto('kegelstatt-menuetto', '“Kegelstatt” Trio — Menuetto', mozart, 'K. 498, II · viola part; rests: clarinet line', 132, 3, 4, top(track('k498-2', 1)), track('k498-2'), endOf(track('k498-2', 1)), R.viola, -2),
    solo('rameau-sauvages', 'Les Sauvages', 'Jean-Philippe Rameau', 'Nouvelles suites de pièces de clavecin · upper voice on viola, down a fifth', 208, 2, 2, 'sauvages', R.viola, { list: skyline(track('sauvages')), semis: -7 }),
  ];

  // ---- ensembles ----
  function ensemble(meta, total, seats) {
    const bar = (meta.num || 4) * 4 / (meta.den || 4);
    return {
      meta: { ...meta, num: meta.num || 4, den: meta.den || 4 }, duration: round(total * 60 / meta.bpm + 1),
      parts: seats.map(([part, list, range, octave = 0]) => ({ part, notes: perform(fit(move(list, octave * 12), R[range]), meta.bpm, bar, R[range]) })),
    };
  }
  const endAll = seats => endOf(seats.flatMap(x => x[1]));
  const group = (meta, seats) => ensemble(meta, endAll(seats), seats);
  const voices = name => [0, 1, 2, 3].map(i => top(track(name, i)));
  // Four-voice works, every note kept: the fifth player doubles one voice at the octave below, as an organ would.
  const winds = ([a, b, c, d]) => [['flute', a, 'flute'], ['oboe', b, 'oboe'], ['clarinet', a, 'clarinet', -1], ['horn', c, 'horn'], ['bassoon', d, 'bassoon']];
  const brass = ([a, b, c, d]) => [['tp1', a, 'trumpet'], ['tp2', b, 'trumpet'], ['horn', c, 'horn'], ['trombone', d, 'trombone'], ['tuba', d, 'tuba', -1]];

  // Pavane: flute and oboe share the melody phrase by phrase; the guitar's
  // quaver figure is dealt out to clarinet, horn and bassoon by its place in the half bar.
  const pav = top(track('op50-pavane')), figure = track('op50-pavane', 1);
  const phrase = n => Math.floor(n.b / 32) % 2;
  const place = n => Math.floor((n.b % 2) * 2 + 1e-6);
  const held = (list, l) => top(list.map(n => ({ ...n, l })));
  const pavane = [
    ['flute', pav.filter(n => !phrase(n) || n.b >= 128), 'flute'], ['oboe', pav.filter(n => phrase(n) || n.b >= 128), 'oboe', -1],
    ['clarinet', held(figure.filter(n => place(n) === 2), 1), 'clarinet'], ['horn', held(figure.filter(n => place(n) % 2), 1), 'horn'], ['bassoon', held(figure.filter(n => !place(n)), 2), 'bassoon'],
  ];
  const ani = i => track('op46-3', i);
  const anitra = [['flute', top(ani(0)), 'flute'], ['oboe', top(ani(1)), 'oboe'], ['clarinet', top(ani(2)), 'clarinet'], ['horn', top([...ani(3), ...ani(4)]), 'horn'], ['bassoon', layer([...ani(5), ...ani(6)], -1), 'bassoon', 1]];

  const pezel = [['tp1', layer(track('pezel-24'), 0), 'trumpet'], ['tp2', layer(track('pezel-24'), 1), 'trumpet'], ['horn', top(track('pezel-24', 1)), 'horn'], ['trombone', layer(track('pezel-24', 2), 0), 'trombone'], ['tuba', layer(track('pezel-24', 2), -1), 'tuba', -1]];
  const rh = track('stars-and-stripes'), lh = track('stars-and-stripes', 1);
  const sousa = [['tp1', layer(rh, 0), 'trumpet', -1], ['tp2', layer(rh, 1), 'trumpet', -1], ['horn', layer(lh, 0), 'horn'], ['trombone', layer(lh, 1), 'trombone'], ['tuba', layer(lh, -1), 'tuba']];
  const quintet = {
    windquintet: [
      group({ id: 'winds-pavane', title: 'Pavane', composer: 'Gabriel Fauré', opus: 'Op. 50 · arr. for wind quintet', bpm: 72, fifths: 3 }, pavane),
      group({ id: 'anitras-dance', title: 'Anitra’s Dance', composer: 'Edvard Grieg', opus: 'Peer Gynt Suite No. 1, Op. 46 No. 3 · strings, arr. for wind quintet', bpm: 160, fifths: 0, num: 3 }, anitra),
      group({ id: 'art-of-fugue-9', title: 'The Art of Fugue — Contrapunctus IX', composer: bach, opus: 'BWV 1080 · arr. for wind quintet', bpm: 200, fifths: -1, num: 2, den: 2 }, winds(voices('bwv1080-9'))),
    ],
    brassquintet: [
      group({ id: 'beethoven-equale', title: 'Equale No. 1', composer: beethoven, opus: 'WoO 30 No. 1 · arr. from four trombones for brass quintet', bpm: 100, fifths: -1, num: 2, den: 2 }, brass(voices('woo30-1'))),
      group({ id: 'pezel-sonata', title: 'Sonata No. 24', composer: 'Johann Christoph Pezel', opus: 'Hora decima (1670) · tower music', bpm: 100, fifths: -3, num: 2, den: 2 }, pezel),
      group({ id: 'stars-and-stripes', title: 'The Stars and Stripes Forever', composer: 'John Philip Sousa', opus: 'March (1896) · piano score, arr. for brass quintet', bpm: 240, fifths: -3, num: 2, den: 2 }, sousa),
    ],
  };

  const quartetOf = name => ['vn1', 'vn2', 'viola', 'cello'].map((part, i) => [part, stops(track(name, i)), i < 2 ? 'violin' : part]);
  const ase = [0, 1, 2, 3, 4].map(i => track('op46-2', i));
  const later = (list, from) => list.filter(n => n.b >= from);
  const strings = {
    quartet: [
      group({ id: 'dvorak-american-lento', title: '“American” Quartet — Lento', composer: 'Antonín Dvořák', opus: 'Op. 96, II', bpm: 58, fifths: -1, num: 6, den: 8 }, quartetOf('dvorak-op96-2')),
      group({ id: 'dvorak-american-finale', title: '“American” Quartet — Finale', composer: 'Antonín Dvořák', opus: 'Op. 96, IV', bpm: 152, fifths: -1, num: 2 }, quartetOf('dvorak-op96-4')),
    ],
    ensemble: [
      // Strings as written; flute and oboe join for the second, higher half, guitar and piano carry the inner and bass notes.
      group({ id: 'ases-death', title: 'Åse’s Death', composer: 'Edvard Grieg', opus: 'Peer Gynt Suite No. 1, Op. 46 No. 2 · strings, arr. for ten players', bpm: 50, fifths: 2 }, [
        ['vn1a', layer(ase[0], 0), 'violin'], ['vn1b', layer(ase[0], -1), 'violin'], ['vn2a', layer(ase[1], 0), 'violin'], ['vn2b', layer(ase[1], -1), 'violin'],
        ['vc1', layer(ase[3], 0), 'cello'], ['vc2', layer(ase[3], -1), 'cello'], ['guitar', stops(ase[2]), 'guitar'],
        ['flute', later(layer(ase[0], 0), 64), 'flute'], ['oboe', later(layer(ase[1], 0), 64), 'oboe'], ['piano', together(...ase.slice(1)), 'piano'],
      ]),
    ],
  };
  return {
    'woodwind-songs': { flute, oboe },
    'brass-clarinet-songs': { clarinet, trumpet },
    'horn-songs': horn, 'bassoon-songs': bassoon, 'trombone-songs': trombone, 'tuba-songs': tuba, 'sax-songs': sax,
    'harp-bass-perc-songs': { harp, bass, percussion },
    'viola-songs': viola, 'quintet-songs': quintet, 'ensemble-songs': strings,
  };
}

function write(file, data) {
  const target = path.join(OUT, file + '.js'), source = fs.readFileSync(target, 'utf8');
  const plain = JSON.stringify(data);
  const text = plain.length > 40000 ? '(' + jsonPack.unpack.toString() + ')(' + JSON.stringify(jsonPack.pack(JSON.parse(plain))) + ')' : plain;
  if (!/\/\*FULL\*\/[\s\S]*?\/\*END FULL\*\//.test(source)) throw new Error(file + ': no /*FULL*/ block');
  fs.writeFileSync(target, source.replace(/\/\*FULL\*\/[\s\S]*?\/\*END FULL\*\//, () => '/*FULL*/' + text + '/*END FULL*/'));
}

module.exports = { build, RANGE };
if (require.main === module) {
  const out = build();
  for (const [file, data] of Object.entries(out)) {
    write(file, data);
    const lists = Array.isArray(data) ? { [file]: data } : data;
    for (const list of Object.values(lists)) for (const s of list) {
      const id = s.id || s.meta.id, notes = s.notes || s.parts.flatMap(p => p.notes);
      console.log(file, id, Math.round(s.duration) + 's', notes.length, 'notes', Math.min(...notes.map(n => n[2])) + '-' + Math.max(...notes.map(n => n[2])));
    }
  }
}
