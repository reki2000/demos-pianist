'use strict';
/* Writes the solos of the jazz quartet's and the fusion band's fast set.
 *
 *   IMPROVISOR=/path/to/unzipped/improvisor1020 node tools/band/improvise.cjs [solo id …]
 *
 * The song files say what they want improvised (changes, range, model player,
 * bars); Impro-Visor (https://sourceforge.net/projects/impro-visor/, GPL)
 * plays many takes of each through ImproSolo.java, and the stretches
 * that sing best over the changes are joined and stored between the SOLOS markers of the song file.
 * Seeds are fixed. Needs a JDK (17 or later) and Xvfb; the result is committed, so the
 * page and the tests need neither. */
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm'), { execFileSync, spawn } = require('node:child_process');
const inst = path.join(__dirname, '..', '..', 'dist', 'instruments'), home = process.env.IMPROVISOR, only = new Set(process.argv.slice(2)), TAKES = Number(process.env.TAKES) || 40;
if (!home) { console.error('Set IMPROVISOR to the folder with improvisor.jar'); process.exit(1); }

const c = { window: { BAND_SOLO_REQUESTS: [] } }; vm.createContext(c);
for (const f of ['drums-songs.js', 'jazz-songs.js', 'fusion-songs.js']) vm.runInContext(fs.readFileSync(path.join(inst, f), 'utf8'), c, { filename: f });
const requests = JSON.parse(JSON.stringify(c.window.BAND_SOLO_REQUESTS)).filter(r => !only.size || only.has(r.id));
const seedOf = id => [...id].reduce((h, x) => (Math.imul(h, 31) + x.charCodeAt(0)) >>> 0, 7) % 1e6;

// With scale 0.5 the changes are given at half speed, and the eighths that come back are sixteenths here.
const sheet = r => { const times = Math.round(1 / r.scale), bars = r.chords.flatMap(b => times === 1 || b.length === 1 ? Array(times).fill(b.map(x => x.iv).join(' ')) : b.map(x => x.iv)); return bars.join(' | ') + ' |'; };
const jobs = requests.map(r => ({ bars: r.chords.length / r.scale, row: [r.id, r.grammar, r.low, r.high, seedOf(r.id), TAKES, r.meter, sheet(r)].join('\t') })).sort((a, b) => b.bars - a.bars);

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'improvise-')), jar = path.join(home, 'improvisor.jar');
execFileSync('javac', ['-nowarn', '-d', work, '-cp', jar, path.join(__dirname, 'ImproSolo.java')], { stdio: ['ignore', 'ignore', 'ignore'] });
// One generator per CPU, up to four; each gets a like amount of music.
const shards = Array.from({ length: Math.min(4, os.availableParallelism(), jobs.length) }, () => ({ bars: 0, rows: [] }));
for (const j of jobs) { const s = shards.sort((a, b) => a.bars - b.bars)[0]; s.bars += j.bars; s.rows.push(j.row); }
const play = rows => new Promise((resolve, reject) => {
  const child = spawn('xvfb-run', ['-a', 'java', '-Duser.home=' + work, '--add-opens', 'java.base/java.lang=ALL-UNNAMED', '-cp', jar + path.delimiter + work, 'ImproSolo', path.join(home, 'grammars')], { cwd: home, stdio: ['pipe', 'pipe', 'ignore'] });
  let text = ''; child.stdout.setEncoding('utf8').on('data', d => { text += d; }); child.stdin.end(rows.join('\n') + '\n');
  child.on('close', code => code ? reject(new Error('Impro-Visor stopped with ' + code)) : resolve(text));
});

/* Slots (120 to a beat) to twelfths of a beat; ornaments too quick for a hand at
 * this tempo go, wide leaps are folded into the octave, notes never overlap. */
function tidy(r, raw) {
  const total = r.chords.length * r.meter * 12, least = Math.max(3, Math.ceil(0.085 * r.bpm / 60 * 12)), line = [];
  for (const [slot, midi, len] of raw) {
    const at = Math.round(slot * r.scale / 10), n = [at, midi, Math.max(2, Math.round(len * r.scale / 10))], last = line.at(-1);
    if (at >= total - 2 || (last && at - last[0] < least)) continue;
    if (last) while (Math.abs(n[1] - last[1]) > 12) n[1] += n[1] > last[1] ? -12 : 12;
    if (n[1] < r.low || n[1] > r.high) continue;
    if (last) last[2] = Math.min(last[2], at - last[0]);
    line.push(n);
  }
  if (line.length) line.at(-1)[2] = Math.min(line.at(-1)[2], total - line.at(-1)[0]);
  return line;
}

function judge(r, line, { heat = 0.5, from = null } = {}) {
  const beatSec = 60 / r.bpm, seconds = r.chords.length * r.meter * beatSec, rate = line.length / seconds;
  const chordAt = beat => { const b = r.chords[Math.min(r.chords.length - 1, Math.floor(beat / r.meter))]; return b[Math.floor((beat % r.meter) / (r.meter / b.length))]; };
  let strong = 0, core = 0, sour = 0, leaps = 0, repeats = 0, rests = 0, longest = 0, turns = 0;
  line.forEach(([t, m, len], i) => {
    const beat = t / 12, ch = chordAt(beat), inBar = beat % r.meter, pc = m % 12, prev = line[i - 1], next = line[i + 1];
    if (r.meter === 4 ? inBar % 2 === 0 : r.meter === 3 ? inBar === 0 : inBar === 0 || inBar === 2 || inBar === 4) { strong++; if (ch.core.includes(pc)) core++; }
    if (len >= 9 && !ch.core.includes(pc) && !ch.scale.includes(pc)) sour++; // a wrong note only matters when it stays
    if (prev) { const d = Math.abs(m - prev[1]); if (d > 7) leaps++; if (!d) repeats++; const gap = (t - prev[0] - prev[2]) / 12 * beatSec; if (gap >= 0.45) rests++; longest = Math.max(longest, gap); if (next && (m - prev[1]) * (next[1] - m) < 0) turns++; }
  });
  const n = line.length || 1, lead = line.length ? line[0][0] / 12 : 99, last = line.at(-1) || [0, 0, 0], end = chordAt(last[0] / 12);
  const top = Math.max(...line.map(x => x[1])), peakAt = line.length ? line[line.findIndex(x => x[1] === top)][0] / 12 / (r.chords.length * r.meter) : 0;
  const goal = Math.min(7.2, Math.max(4.2, 4.6 + (r.bpm / r.scale - 200) / 80)) * (0.8 + 0.4 * heat);
  const cost = 14 * Math.abs(core / (strong || 1) - 0.78) + 1.4 * Math.abs(rate - goal) + 40 * sour / n + 12 * Math.max(0, leaps / n - 0.08) + 14 * repeats / n + 1.2 * Math.max(0, longest - 1.6)
    + 6 * Math.max(0, 0.13 - rests / seconds) + 0.3 * Math.max(0, lead - 2) + (end.core.includes(last[1] % 12) ? 0 : 1) + 6 * Math.max(0, turns / n - 0.55) + (peakAt > 0.4 && peakAt < 0.95 ? 0 : 0.5)
    + (from !== null && line.length ? 0.35 * Math.max(0, Math.abs(line[0][1] - from) - 4) : 0)
    + 0.25 * Math.abs(line.reduce((a, x) => a + x[1], 0) / n - (r.low + (r.high - r.low) * (0.42 + 0.28 * heat)));
  return { cost, notes: line.length, rate: +rate.toFixed(1), core: +(core / (strong || 1)).toFixed(2), sour, longest: +longest.toFixed(1), rests };
}

/* A solo is spliced from the best eight-bar stretches of all takes: each has to
 * follow from the note before it, and they grow denser and higher to the end. */
function splice(r, lines) {
  const count = Math.max(1, Math.round(r.chords.length / 8)), size = Math.ceil(r.chords.length / count), line = [];
  for (let k = 0; k < count; k++) {
    const a = k * size, b = Math.min(r.chords.length, a + size), t0 = a * r.meter * 12, t1 = b * r.meter * 12, part = { ...r, chords: r.chords.slice(a, b) };
    let best = null;
    for (const all of lines) {
      const cut = all.filter(n => n[0] >= t0 && n[0] < t1).map(([t, m, len]) => [t - t0, m, Math.min(len, t1 - t)]);
      const { cost } = judge(part, cut, { heat: count > 1 ? k / (count - 1) : 0.7, from: line.at(-1)?.[1] ?? null });
      if (cut.length > 3 && (!best || cost < best.cost)) best = { cost, cut };
    }
    line.push(...best.cut.map(([t, m, len]) => [t + t0, m, len]));
  }
  return line;
}

(async () => {
  // Its first start copies the vocabulary into the home folder: let that finish before the others read it.
  await play([]);
  const takes = {}, out = (await Promise.all(shards.map(s => play(s.rows)))).join('\n');
  fs.rmSync(work, { recursive: true, force: true });
  for (const row of out.split('\n')) { const [id, , notes] = row.split('\t'); if (notes) (takes[id] ||= []).push(notes.split(' ').map(x => x.split(':').map(Number))); }
  const chosen = {};
  for (const r of requests) {
    if (!takes[r.id]) throw new Error(r.id + ': no takes');
    const line = splice(r, takes[r.id].map(raw => tidy(r, raw))), { cost, ...report } = judge(r, line);
    (chosen[r.file] ||= {})[r.id] = line.map(n => n.join(':')).join(' ');
    console.log(r.id.padEnd(18), r.grammar.padEnd(20), JSON.stringify({ takes: takes[r.id].length, ...report, cost: +cost.toFixed(2) }));
  }
  for (const [file, solos] of Object.entries(chosen)) {
    const full = path.join(inst, file), source = fs.readFileSync(full, 'utf8'), kept = JSON.parse(/\/\*SOLOS\*\/([\s\S]*?)\/\*END\*\//.exec(source)[1]);
    const text = '{\n' + Object.entries({ ...kept, ...solos }).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n') + '\n  }';
    fs.writeFileSync(full, source.replace(/\/\*SOLOS\*\/[\s\S]*?\/\*END\*\//, () => '/*SOLOS*/' + text + '/*END*/'));
  }
})();
