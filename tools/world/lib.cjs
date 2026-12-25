'use strict';
/* Small music workshop for the instruments of the world: tunes in ABC notation or MIDI
 * files become "music" { notes, chords, len, bar, k }, arranged by plain functions and
 * turned into the note lists the players read. Beats are quarter notes throughout.
 *
 *   note  { b, l, p, v?, voice? }   beat, length, MIDI pitch
 *   chord { b, l, r, q, bass }      root pitch class, quality, bass pitch class */
const fs = require('node:fs'), path = require('node:path');
const { readMidi } = require('../midi.cjs');
const SRC = path.join(__dirname, '../../data/world-sources');
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const QUAL = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], dim: [0, 3, 6], dim7: [0, 3, 6, 9], sus: [0, 5, 7], 5: [0, 7], 9: [0, 4, 10, 14], m9: [0, 3, 10, 14] };
const MODE = { maj: 0, ion: 0, dor: -2, phr: -4, lyd: 1, mix: -1, aeo: -3, m: -3, min: -3, loc: -5 };

function key(K) {
  const m = /^([A-G])([#b]?)\s*([a-z]*)$/i.exec(K.trim()); if (!m) throw Error('key ' + K);
  const base = { F: -1, C: 0, G: 1, D: 2, A: 3, E: 4, B: 5 }[m[1].toUpperCase()] + (m[2] === '#' ? 7 : m[2] === 'b' ? -7 : 0);
  return base + (MODE[m[3].slice(0, 3).toLowerCase()] ?? MODE[m[3]] ?? 0);
}
const inKey = k => { const o = {}; 'FCGDAEB'.split('').forEach((n, i) => { o[n] = k > i ? 1 : -k > 6 - i ? -1 : 0; }); return o; };
const frac = s => { if (!s) return 1; const m = /^(\d*)(\/*)(\d*)$/.exec(s); return (m[1] ? +m[1] : 1) / (m[3] ? +m[3] : 2 ** m[2].length); };

/* tune('Am', '4/4', '1/8', body): repeats, endings, tuplets, broken rhythm, ties, chords and "Am" chord symbols. */
function tune(K, M, L, body) {
  const k = key(K), [mn, md] = M.split('/').map(Number), [ln, ld] = L.split('/').map(Number), unit = 4 * ln / ld, bar = mn * 4 / md;
  const raw = body.replace(/\{[^}]*\}/g, '').replace(/![^!]*!/g, '').replace(/^[A-Z]:.*$/gm, '').replace(/\\\n|`/g, '');
  const toks = raw.match(/"[^"]*"|\|:|:\|:?|::|\[[12]|\|[12](?=\D)|\|\]|\|\||\||\((\d)|\[[^\]"]+\][\d/]*|[_^=]?[A-Ga-g][,']*[\d/]*|z[\d/]*|[<>]+|-/g) || [];
  // Play order: one pass over the tokens with its repeats written out.
  const order = []; let start = 0, pass = 1;
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t === '|:' ) { start = i + 1; pass = 1; order.push('|'); }
    else if (/^(\[|\|)[12]$/.test(t)) {
      order.push('|');
      if (t[1] === '1' && pass === 2) { while (i < toks.length && !/^(\[|\|)2$/.test(toks[i])) i++; pass = 3; }
      else if (t[1] === '2' && pass === 1) throw Error('second ending without a first');
    } else if (t[0] === ':') {
      order.push('|');
      if (pass === 1) { pass = 2; i = start - 1; } else { pass = 1; start = i + 1; }
    } else order.push(t);
  }
  const notes = [], chords = [], sig = inKey(k); let b = 0, acc = {}, tup = 0, tupF = 1, tie = false, broken = 0, last = [];
  const pitch = t => {
    const m = /^([_^=]?)([A-Ga-g])([,']*)/.exec(t), L0 = m[2].toUpperCase(), oct = (m[2] === L0 ? 60 : 72) + 12 * ((m[3].match(/'/g) || []).length - (m[3].match(/,/g) || []).length);
    if (m[1]) acc[m[2] + m[3]] = m[1] === '^' ? 1 : m[1] === '_' ? -1 : 0;
    return oct + PC[L0] + (acc[m[2] + m[3]] ?? sig[L0]);
  };
  for (const t of order) {
    if (t[0] === '|') { acc = {}; continue; }
    if (t[0] === '"') { chords.push({ b, ...chord(t.slice(1, -1)) }); continue; }
    if (t[0] === '(') { tup = +t[1]; tupF = { 2: 1.5, 3: 2 / 3, 4: .75, 5: .4, 6: 1 / 3, 7: 2 / 7 }[tup]; continue; }
    if (t === '-') { tie = true; continue; }
    if (t[0] === '>' || t[0] === '<') { const d = last.l * (1 - 2 ** -t.length) * (t[0] === '>' ? 1 : -1); for (const n of last.ns) n.l += d; b += d; broken = -d; continue; }
    const chordNote = t[0] === '[', body2 = chordNote ? t.slice(1, t.indexOf(']')) : t, dur = chordNote ? t.slice(t.indexOf(']') + 1) : t.replace(/^[_^=]?[A-Ga-gz][,']*/, '');
    let l = frac(dur) * unit; if (tup) { l *= tupF; tup--; } l += broken; broken = 0;
    const ps = t[0] === 'z' ? [] : (body2.match(/[_^=]?[A-Ga-g][,']*[\d/]*/g) || []).map(pitch), ns = [];
    for (const p of ps) {
      const held = tie && notes.findLast(n => n.p === p && Math.abs(n.b + n.l - b) < 1e-6);
      if (held) { held.l += l; ns.push(held); } else { const n = { b, l, p }; notes.push(n); ns.push(n); }
    }
    tie = false; last = { ns, l }; b += l;
  }
  return finish({ notes, chords, len: b, bar, k, M: [mn, md] });
}
function chord(s) {
  const m = /^([A-G])([#b]?)([^/]*)(?:\/([A-G])([#b]?))?$/.exec(s.trim()); if (!m || !QUAL[m[3]]) throw Error('chord ' + s);
  const pc = (a, x) => (PC[a] + (x === '#' ? 1 : x === 'b' ? 11 : 0)) % 12, r = pc(m[1], m[2]);
  return { r, q: m[3], bass: m[4] ? pc(m[4], m[5]) : r };
}
function finish(m) {
  m.notes.sort((x, y) => x.b - y.b || x.p - y.p);
  m.len = Math.ceil((m.len - 1e-6) * 4) / 4;
  m.chords.forEach((c, i) => { c.l = (m.chords[i + 1]?.b ?? m.len) - c.b; }); m.chords = m.chords.filter(c => c.l > 1e-6);
  return m;
}
/* An upbeat of n beats: the tune is moved so that bar lines fall on whole bars. */
function pickup(m, n) { const shift = m.bar - n, o = clone(m); for (const x of [...o.notes, ...o.chords]) x.b += shift; o.len = Math.ceil((m.len + shift) / m.bar - 1e-6) * m.bar; return finish(o); }
/* Chord symbols for a tune that has none: "D | G A | D" with one entry per bar, shared equally. */
function harmony(m, text) { const o = clone(m); o.chords = []; text.split('|').map(s => s.trim()).filter(Boolean).forEach((s, i) => { const c = s.split(/\s+/); c.forEach((x, j) => o.chords.push({ b: (i + j / c.length) * m.bar, ...chord(x) })); }); o.len = Math.max(o.len, o.chords.length ? text.split('|').filter(s => s.trim()).length * m.bar : 0); return finish(o); }

/* midi('file.mid', { tracks, from, to, bar, k }): notes carry .tr, the index in `tracks`. */
function midi(file, { tracks, from = 0, to = Infinity, bar, k, M } = {}) {
  const d = readMidi(fs.readFileSync(path.join(SRC, file))), used = tracks || d.tracks.map((t, i) => t.notes.length ? i : -1).filter(i => i >= 0), notes = [];
  used.forEach((ti, tr) => { const seen = new Map(); for (const n of d.tracks[ti].notes) { if (n.beat < from - 1e-6 || n.beat >= to - 1e-6) continue; const id = n.beat.toFixed(4) + ':' + n.pitch, old = seen.get(id); if (old) { old.l = Math.max(old.l, n.length); continue; } const x = { b: n.beat - from, l: n.length, p: n.pitch, tr }; seen.set(id, x); notes.push(x); } });
  const ts = d.timeSignatures.findLast(t => t.beat <= from + 1e-6) || d.timeSignatures[0], sig = M || [ts.numerator, ts.denominator];
  return finish({ notes, chords: [], len: Math.min(to, Math.max(...notes.map(n => n.b + n.l)) + from) - from, bar: bar || sig[0] * 4 / sig[1], k: k ?? d.keySignatures[0].fifths, M: sig });
}

// ---- Shaping -----------------------------------------------------------------
const clone = m => ({ ...m, notes: m.notes.map(n => ({ ...n })), chords: m.chords.map(c => ({ ...c })) });
const mapN = (m, f) => { const o = clone(m); o.notes = o.notes.map(f).filter(Boolean); return finish(o); };
const tr = (m, s) => { const o = mapN(m, n => ({ ...n, p: n.p + s })); for (const c of o.chords) { c.r = (c.r + s + 120) % 12; c.bass = (c.bass + s + 120) % 12; } let k = m.k + 7 * s; k = ((k + 6) % 12 + 12) % 12 - 6; o.k = k; return o; };
const cat = (...ms) => { const o = { ...ms[0], notes: [], chords: [], len: 0 }; for (const m of ms) { for (const n of m.notes) o.notes.push({ ...n, b: n.b + o.len }); for (const c of m.chords) o.chords.push({ ...c, b: c.b + o.len }); o.len += m.len; } return finish(o); };
const rep = (m, n) => cat(...Array(n).fill(m));
const cut = (m, a, z) => finish({ ...m, notes: m.notes.filter(n => n.b >= a - 1e-6 && n.b < z - 1e-6).map(n => ({ ...n, b: n.b - a, l: Math.min(n.l, z - n.b) })), chords: m.chords.filter(c => c.b + c.l > a + 1e-6 && c.b < z - 1e-6).map(c => ({ ...c, b: Math.max(0, c.b - a) })), len: z - a });
const layer = (...ms) => finish({ ...clone(ms[0]), notes: ms.flatMap(m => m.notes.map(n => ({ ...n }))), len: Math.max(...ms.map(m => m.len)) });
const loud = (m, d) => mapN(m, n => ({ ...n, v: (n.v ?? 80) + d }));
const voice = (m, v) => mapN(m, n => ({ ...n, voice: v }));
const only = (m, t) => mapN(m, n => (Array.isArray(t) ? t.includes(n.tr) : n.tr === t) ? n : null);
const fold = (p, lo, hi) => { while (p < lo) p += 12; while (p > hi) p -= 12; return p; };
const fit = (m, lo, hi) => { const seen = new Set(); return mapN(m, n => { const p = fold(n.p, lo, hi), id = n.b.toFixed(3) + ':' + p; if (p < lo || seen.has(id)) return null; seen.add(id); return { ...n, p }; }); };
/* The highest line: what one voice can sing of a chordal part. */
const top = m => mapN(m, n => m.notes.some(o => o !== n && o.b <= n.b + 1e-6 && o.b + o.l > n.b + .02 && o.p > n.p) ? null : n);
/* Notes end where the next begins (one string, one breath). */
const legato = (m, max = 99) => { const o = clone(m), s = [...new Set(o.notes.map(n => n.b))].sort((a, b) => a - b); for (const n of o.notes) { const nx = s.find(b => b > n.b + 1e-6) ?? o.len; n.l = Math.min(max, nx - n.b); } return o; };
const mono = m => { const o = clone(m), by = new Map(); for (const n of o.notes) { const id = n.b.toFixed(4), x = by.get(id); if (!x || x.p < n.p) by.set(id, n); } o.notes = [...by.values()].sort((a, b) => a.b - b.b); o.notes.forEach((n, i) => { const nx = o.notes[i + 1]; if (nx && n.b + n.l > nx.b) n.l = nx.b - n.b; }); return o; };
const short = (m, f = .5) => mapN(m, n => ({ ...n, l: n.l * f }));

const scaleOf = m => { if (m.scale) return m.scale; const s = new Set(m.notes.map(n => n.p % 12)); return [...s].sort((a, b) => a - b); };
const step = (p, d, pcs) => { let q = p, k = Math.abs(d); while (k) { q += Math.sign(d); if (pcs.includes(((q % 12) + 12) % 12)) k--; } return q; };
/* Divisions: long notes broken into runs that walk to the next note through the scale. */
function divide(m, { unit = .5, min = 1, keep = 0, pcs = scaleOf(m) } = {}) {
  const src = mono(m), out = [];
  src.notes.forEach((n, i) => {
    const nx = src.notes[i + 1], k = Math.round(n.l / unit);
    if (n.l < min - 1e-6 || k < 2 || !nx || keep && (i % keep === keep - 1)) { out.push(n); return; }
    const near = pcs.map(pc => pc), dir = Math.sign(nx.p - n.p) || (i % 2 ? 1 : -1); let q = n.p; void near;
    const path0 = [n.p]; // a turn first when there is time, then steps that arrive next to the goal
    for (let j = 1; j < k; j++) { const left = k - j; const want = step(nx.p, -dir * left, pcs); q = left <= 3 && Math.abs(want - n.p) <= 9 ? want : j % 2 ? step(n.p, dir, pcs) : n.p; path0.push(q); }
    path0.forEach((p, j) => out.push({ ...n, b: n.b + j * n.l / k, l: n.l / k, p, v: (n.v ?? 80) - (j ? 8 : 0) }));
  });
  return finish({ ...src, notes: out });
}
/* Repeated strokes on every note longer than `min` (mandolin, pipa, balalaika, hammers, wheels of the koto). */
const tremolo = (m, unit = .125, min = 1) => finish({ ...clone(m), notes: m.notes.flatMap(n => { const k = Math.round(n.l / unit); return n.l < min - 1e-6 || k < 3 ? [n] : Array.from({ length: k }, (_, i) => ({ ...n, b: n.b + i * n.l / k, l: n.l / k, v: (n.v ?? 80) - (i ? 14 - Math.round(6 * i / k) : 0) })); }) });
/* A quick upper (or lower) neighbour before the notes that `when` picks. */
const grace = (m, when = (n, i) => n.l >= 1, { d = .09, up = 1, pcs = scaleOf(m) } = {}) => finish({ ...clone(m), notes: m.notes.flatMap((n, i) => when(n, i) && n.l > d * 2.5 ? [{ ...n, l: d, p: step(n.p, up, pcs), v: (n.v ?? 80) - 12 }, { ...n, b: n.b + d, l: n.l - d }] : [n]) });
/* A second voice a third (or sixth) below in the scale, taken from the chord where there is one. */
const below = (m, d = 2, pcs = scaleOf(m)) => mapN(m, n => ({ ...n, p: step(n.p, -d, pcs), v: (n.v ?? 80) - 12 }));
const above = (m, d = 2, pcs = scaleOf(m)) => below(m, -d, pcs);

// ---- Accompaniment from chord symbols ------------------------------------------
const chordAt = (m, b) => m.chords.findLast(c => c.b <= b + 1e-6) || m.chords[0];
function voicing(c, center, n = 3) { // the n chord tones nearest to the centre, low to high
  const pcs = QUAL[c.q].map(x => (c.r + x) % 12), all = []; for (let p = center - 14; p <= center + 14; p++) if (pcs.includes(((p % 12) + 12) % 12)) all.push(p);
  let best = null, score = 1e9; for (let i = 0; i + n <= all.length; i++) { const w = all.slice(i, i + n), mean = w.reduce((a, b) => a + b, 0) / n, s = Math.abs(mean - center) + (new Set(w.map(p => p % 12)).size < Math.min(n, pcs.length) ? 3 : 0); if (s < score) { score = s; best = w; } } return best;
}
/* Patterns: [beat, length, what]. R bass, F fifth in the bass, O bass an octave up, C chord,
 * c chord without its lowest note, digits = notes of the voicing from below. */
const STYLES = {
  waltz: [[0, 1, 'R'], [1, .6, 'C'], [2, .6, 'C']], waltzarp: [[0, 3, 'R'], [.5, .5, '1'], [1, .5, '2'], [1.5, .5, '3'], [2, .5, '2'], [2.5, .5, '1']],
  oompah: [[0, .9, 'R'], [1, .5, 'C'], [2, .9, 'F'], [3, .5, 'C']], polka: [[0, .5, 'R'], [.5, .4, 'C'], [1, .5, 'F'], [1.5, .4, 'C']],
  cut: [[0, .9, 'R'], [1, .4, 'C'], [2, .9, 'F'], [3, .4, 'C'], [3.5, .3, 'c']],
  arp4: [[0, 4, 'R'], [.5, .5, '1'], [1, .5, '2'], [1.5, .5, '3'], [2, .5, 'F'], [2.5, .5, '1'], [3, .5, '2'], [3.5, .5, '3']],
  arp2: [[0, 2, 'R'], [.5, .5, '1'], [1, .5, '2'], [1.5, .5, '3']],
  roll: [[0, .5, 'R'], [.25, .25, '1'], [.5, .25, '2'], [.75, .25, '3'], [1, .25, '1'], [1.25, .25, '2'], [1.5, .25, '3'], [1.75, .25, '2']],
  habanera: [[0, .75, 'R'], [.75, .25, 'C'], [1, .5, 'F'], [1.5, .4, 'C']], tango: [[0, .5, 'RC'], [1, .5, 'RC'], [2, .5, 'RC'], [3, .4, 'RC'], [3.5, .4, 'RC']],
  milonga: [[0, .75, 'R'], [.75, .25, 'C'], [1, .5, 'C'], [1.5, .5, 'F']], jig: [[0, 1, 'R'], [1, .4, 'C'], [1.5, 1, 'F'], [2.5, .4, 'C']],
  strum: [[0, 1, 'R'], [1, .5, 'C'], [1.5, .5, 'C'], [2.5, .5, 'C'], [3, .5, 'C'], [3.5, .4, 'c']], shuffle: [[0, .6, 'RC'], [1, .6, 'C'], [1.667, .3, 'C'], [2, .6, 'RC'], [3, .6, 'C'], [3.667, .3, 'C']],
  huayno: [[0, .5, 'R'], [.5, .25, 'C'], [.75, .25, 'C'], [1, .5, 'F'], [1.5, .25, 'C'], [1.75, .25, 'C']], calypso: [[0, 1, 'R'], [.5, .4, 'C'], [1.5, .4, 'C'], [2, .9, 'F'], [2.5, .4, 'C'], [3.5, .4, 'C']],
  pad: [[0, 99, 'RC']], hold: [[0, 99, 'C']], bass2: [[0, .9, 'R'], [2, .9, 'F']], bass1: [[0, 99, 'R']], walk: [[0, .9, 'R'], [1, .9, '1b'], [2, .9, 'F'], [3, .9, '3b']],
  chop: [[1, .3, 'C'], [3, .3, 'C']], chop2: [[.5, .3, 'C'], [1.5, .3, 'C']], drone: [[0, 99, 'RF']],
};
function accomp(m, style, { center = 60, n = 3, low = 40, v = 62, from = 0, to = m.len } = {}) {
  const pat = typeof style === 'string' ? STYLES[style] : style, span = m.bar, notes = []; if (!pat) throw Error('style ' + style);
  for (let b0 = Math.floor(from / span) * span; b0 < to - 1e-6; b0 += span) for (const [at, l, what] of pat) {
    if (at >= span - 1e-6) continue; const b = b0 + at; if (b < from - 1e-6 || b >= to - 1e-6) continue;
    const c = chordAt(m, b); if (!c || c.r == null) continue; const V = voicing(c, center, n), root = fold(c.bass + 36, low, low + 11), fifth = fold(c.r + QUAL[c.q][QUAL[c.q].length > 1 ? (c.q === '5' ? 1 : 2) : 0] + 36, low, low + 11);
    const changed = Math.abs(c.b - b) < 1e-6, len = Math.min(l, l > 50 ? Math.min(span - at, c.b + c.l - b) : l, to - b), add = (p, d = 0) => notes.push({ b, l: len, p, v: v + d });
    if (what.includes('R')) add(root, 8); if (what.includes('F')) add(changed && !what.includes('R') ? root : fifth, 4); if (what.includes('O')) add(root + 12, 2);
    if (what === '1b') add(fold(c.r + QUAL[c.q][1] + 36, low, low + 11), 2); else if (what === '3b') add(fold(c.r + (QUAL[c.q][3] ?? 9) + 36, low, low + 11), 2);
    else { if (what.includes('C')) V.forEach(p => add(p)); if (what.includes('c')) V.slice(1).forEach(p => add(p, -6)); for (const d of what.match(/^[1-4]$/) || []) add(V[Math.min(V.length - 1, d - 1)] ?? V[0]); }
    if (l > 50) for (const c2 of m.chords) if (c2.b > b + 1e-6 && c2.b < Math.min(b0 + span, to) - 1e-6) { const W = voicing(c2, center, n), l2 = Math.min(c2.l, b0 + span - c2.b); if (what.includes('R')) notes.push({ b: c2.b, l: l2, p: fold(c2.bass + 36, low, low + 11), v: v + 6 }); if (what.includes('C')) W.forEach(p => notes.push({ b: c2.b, l: l2, p, v })); }
  }
  return finish({ ...clone(m), notes });
}
/* Melody over an accompaniment on one instrument: the melody keeps the top and the player keeps enough fingers. */
function under(mel, acc, { gap = 3, max = 4 } = {}) {
  const M = clone(mel).notes.map(n => ({ ...n, lead: true })), out = [...M];
  for (const a of acc.notes) { const over = M.filter(n => n.b < a.b + Math.min(a.l, .5) - 1e-6 && n.b + n.l > a.b + 1e-6), roof = Math.min(...over.map(n => n.p), 127); if (a.p > roof - gap) continue; if (out.filter(n => Math.abs(n.b - a.b) < 1e-6).length >= max) continue; out.push({ ...a }); }
  return finish({ ...clone(mel), chords: mel.chords.length ? clone(mel).chords : clone(acc).chords, notes: out });
}
/* Struck patterns: one character per step, `map` gives [pitch, velocity]. Spaces and bars are for the eye. */
function strokes(text, map, unit = .25, M = [4, 4]) {
  const s = text.replace(/[\s|]/g, ''), notes = []; [...s].forEach((c, i) => { if (c === '.' || c === '-') return; for (const [p, v] of [].concat(map[c] ? (Array.isArray(map[c][0]) ? map[c] : [map[c]]) : (() => { throw Error('stroke ' + c); })())) notes.push({ b: i * unit, l: unit, p, v }); });
  return finish({ notes, chords: [], len: s.length * unit, bar: M[0] * 4 / M[1], k: 0, M });
}

// ---- Songs ---------------------------------------------------------------------
const r4 = x => Math.round(x * 1e4) / 1e4;
/* Tempo: a list of [beat, bpm]. `free` breathes in every phrase, `rit` broadens the end. */
function clock(m, { bpm, tempi = [], free = 0, rit = 1 }) {
  const list = [], jumps = [[0, bpm], ...tempi], at = b => jumps.findLast(j => j[0] <= b + 1e-6)[1], phrase = m.bar * 4;
  for (let b = 0; b < m.len; b += free ? .5 : m.len) list.push([b, at(b) * (1 - free * .5 * (1 - Math.cos(2 * Math.PI * (b % phrase) / phrase)) * (b % phrase > phrase / 2 ? 1.3 : .5))]);
  if (!free) for (const j of tempi) list.push(j);
  if (rit) for (const [d, f] of [[3, .90], [2, .80], [1, .66]]) { const b = m.len - d * Math.max(1, m.bar / 4); if (b > 0) list.push([b, at(b) * (1 - (1 - f) * rit)]); }
  list.sort((a, b) => a[0] - b[0]); const u = []; for (const e of list) { if (u.length && Math.abs(u.at(-1)[0] - e[0]) < 1e-6) u.pop(); if (!u.length || Math.abs(u.at(-1)[1] - e[1]) > .05) u.push(e); }
  let time = 0; const T = u.map(([b, q], i) => { if (i) time += (b - u[i - 1][0]) * 60 / u[i - 1][1]; return { time, beat: b, bpm: q }; });
  const sec = b => { let lo = T[0]; for (const e of T) if (e.beat <= b + 1e-9) lo = e; else break; return lo.time + (b - lo.beat) * 60 / lo.bpm; };
  return { T, sec };
}
/* Loudness: melody over accompaniment, first beats, four-bar swells, and the player's own unevenness (seeded). */
function play(m, { bpm, tempi, free, rit, level = 0, gate = .97, swing = 0 }) {
  const { T, sec } = clock(m, { bpm, tempi, free, rit }), phrase = m.bar * 4; let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - .5, swung = b => { if (!swing) return b; const f = b - Math.floor(b + 1e-6); return Math.abs(f - .5) < 1e-3 ? Math.floor(b) + .5 + swing : b; };
  const notes = m.notes.map(n => {
    const b = swung(n.b), t = sec(b), e = sec(Math.max(b + .03, swung(n.b + n.l) - (n.l > .3 ? 0 : 0))), first = Math.abs(n.b % m.bar) < 1e-3;
    const v = (n.v ?? 80) + (first ? 5 : 0) + 6 * Math.sin(Math.PI * (n.b % phrase) / phrase) - 3 + 5 * rnd() + level;
    const o = [r4(t), r4(Math.max(.05, (e - t) * gate)), n.p, Math.round(Math.min(118, Math.max(28, v)))]; if (n.voice) o.push(n.voice); return o;
  }).sort((a, b) => a[0] - b[0] || a[2] - b[2]);
  return { notes, T: T.map(e => ({ time: r4(e.time), beat: r4(e.beat), bpm: r4(e.bpm) })), end: sec(m.len) };
}
const meta = (m, o) => ({ id: o.id, title: o.title, composer: o.composer, opus: o.opus, bpm: o.bpm });
function solo(o, m) {
  const P = play(m, o), s = { ...meta(m, o), duration: r4(Math.max(P.end, ...P.notes.map(n => n[0] + n[1])) + 1.8), signatures: [{ beat: 0, numerator: m.M[0], denominator: m.M[1] }], tempos: P.T, keySignature: { fifths: o.k ?? m.k }, notes: P.notes };
  for (const x of ['tuning', 'venue']) if (o[x]) s[x] = o[x];
  s.edit = [o.mood, o.work || '']; return s;
}
/* parts: [{ id, role, kind, seat, pan, m, level?, gate?, technique? }]; the first one leads the printed score. */
function group(o, parts) {
  const whole = { ...parts[0].m, len: Math.max(...parts.map(p => p.m.len)) }; let duration = 0;
  const played = parts.map(p => { const m = { ...p.m, len: whole.len }, P = play(m, { ...o, level: p.level || 0, gate: p.gate || .97 }); duration = Math.max(duration, P.end, ...P.notes.map(n => n[0] + n[1])); return P; }); duration = r4(duration + 1.8);
  const head = { signatures: [{ beat: 0, numerator: whole.M[0], denominator: whole.M[1] }], tempos: played[0].T, keySignature: { fifths: o.k ?? whole.k } };
  const list = parts.map((p, i) => ({ id: p.id || p.kind, role: p.role, kind: p.kind, seat: p.seat, pan: p.pan ?? 0, ...(p.stand === false ? { stand: false } : {}), ...(p.technique ? { technique: p.technique } : {}), song: { id: o.id + '-' + (p.id || p.kind), title: o.title, bpm: o.bpm, duration, ...head, ...(p.tuning ? { tuning: p.tuning } : {}), notes: played[i].notes } }));
  return { ...meta(whole, o), duration, ...head, ...(o.venue ? { venue: o.venue } : {}), parts: list, edit: [o.mood, o.work || ''] };
}
module.exports = { tune, midi, chord, harmony, pickup, tr, cat, rep, cut, layer, loud, voice, only, fit, fold, top, legato, mono, short, divide, tremolo, grace, below, above, accomp, under, strokes, solo, group, scaleOf, step, mapN, clone, finish, voicing, chordAt, STYLES };
