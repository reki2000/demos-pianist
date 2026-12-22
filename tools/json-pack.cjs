'use strict';
// Lossless packing for the generated data files in dist/ (piano motion in
// songs.js, violin/guitar hand frames, guitar plans).
//
// The files used to be plain JSON object literals. Most of their bytes were
// repeated object keys and long decimal numbers, so they are stored here as
// columns: arrays of objects become one column per key, fixed-width tuples
// become one column per slot, and every numeric column is written as scaled
// integers (value * 10^d, exactly as many decimals as the source had), delta
// or second-order coded and written as base64 VLQ text.
//
// unpack() rebuilds exactly the value the old JSON parsed to: the same keys in
// the same order and bit-identical numbers (an integer divided by an exact
// power of ten is the double nearest to the decimal, as JSON.parse gives).
// A column that cannot be scaled exactly keeps its numbers as written.
// pack() checks the round trip before returning, so a file is never written
// in a form that would read back differently.
//
// Each generated file carries its own copy of unpack(), so a file still loads
// alone (the tests run songs.js in a bare vm context with no atob or Buffer).

const MIN = 8;
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

// Browser- and vm-safe: no atob, Buffer, typed arrays or other globals.
function unpack(root) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', T = [];
  for (let i = 0; i < 64; i++) T[A.charCodeAt(i)] = i;
  const nums = q => {
    const n = q.n, s = q.s, o = new Array(n), P = q.d ? Math.pow(10, q.d) : 1, x = q.x || [];
    let p = 0;
    for (let i = 0; i < n; i++) {
      let v = 0, m = 1, c;
      do { c = T[s.charCodeAt(p++)]; v += (c & 31) * m; m *= 32; } while (c & 32);
      v = v % 2 ? -(v + 1) / 2 : v / 2;
      if (q.o === 1 && i) v += o[i - 1];
      else if (q.o === 2 && i) v += i > 1 ? 2 * o[i - 1] - o[i - 2] : o[0];
      o[i] = v;
    }
    if (q.d) for (let i = 0; i < n; i++) o[i] /= P;
    if (q.e) {
      // Values a few ulps off their decimal (0.1 + 0.2 style sums): step the
      // decoded double by that many units in its last place.
      const e = nums({ n, s: q.e }), f = new Float64Array(1), u = new Uint32Array(f.buffer);
      for (let i = 0; i < n; i++) if (e[i]) {
        f[0] = o[i]; const lo = u[0] + e[i], c = Math.floor(lo / 4294967296);
        u[0] = lo - c * 4294967296; u[1] += c; o[i] = f[0];
      }
    }
    for (let i = 0; i < x.length; i += 2) o[x[i]] = x[i + 1];
    return o;
  };
  const node = v => {
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map(node);
    switch (v.$) {
      case undefined: { const o = {}; for (const k in v) o[k] = node(v[k]); return o; }
      case 'o': { const o = {}; for (const k in v.v) o[k] = node(v.v[k]); return o; }
      case 'n': return nums(v);
      case 'b': return node(v.i).map(Boolean);
      case 's': return node(v.i).map(i => v.d[i]);
      case 'a': {
        const cols = v.c.map(node), o = new Array(v.n);
        for (let i = 0; i < v.n; i++) { const r = new Array(v.w); for (let j = 0; j < v.w; j++) r[j] = cols[j][i]; o[i] = r; }
        return o;
      }
      case 'v': {
        const lens = node(v.l), flat = node(v.f), o = new Array(lens.length);
        for (let i = 0, p = 0; i < lens.length; i++) { o[i] = flat.slice(p, p + lens[i]); p += lens[i]; }
        return o;
      }
      case 'r': {
        const lens = node(v.l), cols = v.c.map(node), at = cols.map(() => 0), o = new Array(lens.length);
        for (let i = 0; i < lens.length; i++) { const r = new Array(lens[i]); for (let j = 0; j < lens[i]; j++) r[j] = cols[j][at[j]++]; o[i] = r; }
        return o;
      }
      case 't': {
        const cols = v.c.map(node), at = cols.map(() => 0), shape = v.x ? node(v.x) : null, o = new Array(v.n);
        for (let i = 0; i < v.n; i++) {
          const r = {}, h = v.h[shape ? shape[i] : 0];
          for (let j = 0; j < h.length; j++) { const k = h[j]; r[v.k[k]] = cols[k][at[k]++]; }
          o[i] = r;
        }
        return o;
      }
    }
    throw new Error('unknown packed node ' + v.$);
  };
  return node(root);
}

const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const vlq = ints => {
  let s = '';
  for (const x of ints) {
    let v = x >= 0 ? 2 * x : -2 * x - 1;
    do { const c = v % 32; v = Math.floor(v / 32); s += B64[c | (v ? 32 : 0)]; } while (v);
  }
  return s;
};
const decimals = x => {
  const s = String(Math.abs(x));
  if (s.includes('e')) return -1;
  const i = s.indexOf('.');
  return i < 0 ? 0 : s.length - i - 1;
};

// Units in the last place from b to v (same sign, close), or null.
const F = new Float64Array(2), U = new Uint32Array(F.buffer);
const ulps = (v, b) => {
  if (v === b) return 0;
  if (!v || !b || (v < 0) !== (b < 0)) return null;
  F[0] = v; F[1] = b;
  const e = (U[1] - U[3]) * 4294967296 + (U[0] - U[2]);
  return Math.abs(e) <= 1 << 20 ? e : null;
};

// Integers at d decimals plus an ulp correction, or null when the column does
// not pay. Values that fit neither are kept as exceptions [i, value].
function numbers(a) {
  let best = null;
  for (let d = 0; d <= 9; d++) {
    const P = Math.pow(10, d), ints = new Array(a.length), err = new Array(a.length), x = [];
    let bad = false, anyErr = false;
    for (let i = 0; i < a.length; i++) {
      const v = a[i], k = Math.round(v * P), e = Number.isSafeInteger(k) && !Object.is(v, -0) ? ulps(v, d ? k / P : k) : null;
      if (e === null) { ints[i] = 0; err[i] = 0; x.push(i, v); if (x.length > a.length / 2) { bad = true; break; } }
      else { ints[i] = k; err[i] = e; if (e) anyErr = true; }
    }
    if (bad) continue;
    const es = anyErr ? vlq(err) : '', xs = x.length ? JSON.stringify(x).length : 0;
    for (const o of [0, 1, 2]) {
      const r = ints.map((v, i) => o === 0 || !i ? v : o === 1 || i === 1 ? v - ints[i - 1] : v - 2 * ints[i - 1] + ints[i - 2]);
      if (!r.every(Number.isSafeInteger)) continue;
      const s = vlq(r), size = s.length + es.length + xs;
      if (!best || size < best.size) {
        const q = { $: 'n', n: a.length, d, o, s };
        if (es) q.e = es;
        if (x.length) q.x = x;
        best = { q, size };
      }
    }
    if (!anyErr && !x.length) break; // exact at d: more decimals only add digits
  }
  if (!best || best.size >= JSON.stringify(a).length) return null;
  if (!best.q.d) delete best.q.d;
  if (!best.q.o) delete best.q.o;
  return best.q;
}

function encode(v) {
  if (v === null || typeof v !== 'object') return v;
  if (!Array.isArray(v)) {
    const o = {};
    for (const k of Object.keys(v)) o[k] = encode(v[k]);
    return '$' in v ? { $: 'o', v: o } : o;
  }
  const a = v;
  if (a.length >= MIN && a.every(x => typeof x === 'number')) return numbers(a) || a;
  if (a.length >= MIN && a.every(x => typeof x === 'boolean')) return { $: 'b', i: encode(a.map(Number)) };
  if (a.length >= MIN && a.every(x => typeof x === 'string')) {
    const d = [...new Set(a)];
    if (d.length <= a.length / 2) return { $: 's', d, i: encode(a.map(x => d.indexOf(x))) };
  }
  if (a.length >= 4 && a.every(plain)) {
    const keys = [], kix = new Map(), shapes = [], six = new Map(), shape = [];
    for (const r of a) {
      const ks = Object.keys(r);
      for (const k of ks) if (!kix.has(k)) { kix.set(k, keys.length); keys.push(k); }
      const id = ks.join('\u0000');
      if (!six.has(id)) { six.set(id, shapes.length); shapes.push(ks.map(k => kix.get(k))); }
      shape.push(six.get(id));
    }
    const c = keys.map(k => encode(a.filter(r => k in r).map(r => r[k])));
    const t = { $: 't', n: a.length, k: keys, h: shapes, c };
    if (shapes.length > 1) t.x = encode(shape);
    return t;
  }
  if (a.length >= 4 && a.every(Array.isArray)) {
    const w = a[0].length;
    if (w <= 64 && a.every(r => r.length === w)) {
      const c = [];
      for (let j = 0; j < w; j++) c.push(encode(a.map(r => r[j])));
      return { $: 'a', n: a.length, w, c };
    }
    const lens = a.map(r => r.length), m = Math.max(...lens);
    if (m <= 64) {
      const c = [];
      for (let j = 0; j < m; j++) c.push(encode(a.filter(r => r.length > j).map(r => r[j])));
      return { $: 'r', l: encode(lens), c };
    }
    return { $: 'v', l: encode(lens), f: encode(a.flat()) };
  }
  return a.map(encode);
}

function pack(value) {
  const packed = encode(value);
  const back = unpack(JSON.parse(JSON.stringify(packed)));
  if (JSON.stringify(back) !== JSON.stringify(value)) throw new Error('json-pack round trip differs');
  return packed;
}

// A whole generated file: `window.NAME=` the unpacked value, decoder inline.
function script(name, value, header = '', replacer) {
  if (replacer) value = JSON.parse(JSON.stringify(value, replacer));
  return "'use strict';\n" + header +
    '// Packed by tools/json-pack.cjs (lossless columns; the decoder follows inline).\n' +
    'window.' + name + '=(' + unpack.toString() + ')(' + JSON.stringify(pack(value)) + ');\n';
}

// Packs an old-style `window.NAME=<JSON>;` text (PianoMotion.serialize).
function repack(text, header = '') {
  const m = /^window\.(\w+)=([\s\S]*);\s*$/.exec(text);
  if (!m) throw new Error('repack expects window.NAME=<JSON>;');
  return script(m[1], JSON.parse(m[2]), header);
}

// Reads a generated `window.NAME=...` file in either form.
function load(file, name) {
  const fs = require('fs'), vm = require('vm'), box = { window: {} };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), box, { filename: file });
  return box.window[name];
}

module.exports = { pack, unpack, script, repack, load };
