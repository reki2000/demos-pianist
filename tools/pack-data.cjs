'use strict';
// Repacks the generated data files in dist/ with tools/json-pack.cjs (lossless) and
// the cello pose cache with tools/pack-cello-poses.cjs. Safe to run again: files
// already packed read back to the same values and are written unchanged.
// The generators (precompute-*.cjs, refine-*.cjs, tools/build-repertoire.cjs,
// tools/add-songs.cjs) write the packed form themselves; this is for files
// produced before that, or by hand.
// Run: node tools/pack-data.cjs
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const J = require('./json-pack.cjs');
const D = f => path.join(__dirname, '..', 'dist', f);
const FILES = [
  ['songs.js', 'SONGS'],
  ['instruments/violin-songs.js', 'VIOLIN_SONGS'],
  ['instruments/violin-hand-frames.js', 'VIOLIN_HAND_FRAMES'],
  ['instruments/guitar-songs.js', 'GUITAR_SONGS'],
  ['instruments/guitar-hand-frames.js', 'GUITAR_HAND_FRAMES'],
  ['instruments/guitar-plans.js', 'GUITAR_PLAN_CACHE'],
];
const report = [], stamps = {};
const sha16 = f => crypto.createHash('sha256').update(fs.readFileSync(D(f))).digest('hex').slice(0, 16);
for (const [file, name] of FILES) {
  const text = fs.readFileSync(D(file), 'utf8'), value = J.load(D(file), name);
  if (name === 'GUITAR_SONGS') stamps.guitarSongs = { before: sha16(file) };
  let header = text.slice(0, text.indexOf('window.' + name)).replace(/^'use strict';\n/, '')
    .replace(/^\/\/ Packed by (?:tools\/)?json-pack\.cjs.*\n/m, '');
  // guitar-plans.js names the sha256 of the files its plans were built from;
  // repacking guitar-songs.js changes its bytes but not its songs.
  if (name === 'GUITAR_PLAN_CACHE') {
    const sha = f => crypto.createHash('sha256').update(fs.readFileSync(D('instruments/' + f))).digest('hex').slice(0, 16);
    const songs = /guitar-songs\.js ([0-9a-f]{16})/.exec(header)[1], wasPacked = /Packed by (?:tools\/)?json-pack/.test(fs.readFileSync(D('instruments/guitar-songs.js'), 'utf8').slice(0, 400));
    if (!stamps.guitarSongs) throw new Error('guitar-songs.js stamp unknown');
    if (songs !== stamps.guitarSongs.before) throw new Error('guitar-plans.js was stale before repacking; rerun tools/precompute-guitar-plans.cjs');
    if (!wasPacked) throw new Error('guitar-songs.js should be packed first');
    header = header.replace(/(guitar-songs\.js) [0-9a-f]{16}/, (_, f) => f + ' ' + sha(f));
  }
  const out = J.script(name, value, header);
  fs.writeFileSync(D(file), out);
  report.push({ file, before: text.length, after: out.length });
}
console.log(JSON.stringify(report, null, 1));
require('./pack-cello-poses.cjs');
