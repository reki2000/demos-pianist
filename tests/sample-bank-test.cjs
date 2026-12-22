'use strict';
// Recorded-instrument sampler (dist/sample-bank.js + dist/sample-catalog.js):
// catalog coverage of every song note, pinned external sources, Range/WAV
// patching, decode-once loading, fallback, playback graph cleanup, hi-hat choke,
// long-note looping and the offline switch. No network: fetch is stubbed.
const inRepo = (...p) => require('node:path').join(__dirname, '..', ...p);
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const { loadDist } = require('./test-support.cjs');
global.document = { getElementById: () => null };
loadDist(['audio-manifest', 'sample-catalog', 'sample-bank']);
loadDist(['guitar-songs', 'violin-songs', 'cello-songs', 'woodwind-songs', 'ensemble-songs', 'quintet-songs', 'drums-songs', 'jazz-songs',
  'brass-clarinet-songs', 'harp-bass-perc-songs', 'trombone-songs', 'horn-songs', 'bassoon-songs', 'tuba-songs', 'sax-songs'], 'instruments');
const C = window.SAMPLE_CATALOG, SB = window.SampleBank;
const report = { kinds: {}, sources: {} };

// ---- 1. pinned, CORS-friendly sources; nothing bundled -------------------
for (const [key, s] of Object.entries(C.sources)) {
  assert(s.urls.length >= 2, key + ': needs a mirror');
  assert.match(s.urls[0], /^https:\/\/cdn\.jsdelivr\.net\/gh\/[\w.-]+\/[\w.-]+@[0-9a-f]{40}\/$/, key + ': jsDelivr pinned to a commit');
  assert.match(s.urls[1], /^https:\/\/raw\.githubusercontent\.com\/[\w.-]+\/[\w.-]+\/[0-9a-f]{40}\/$/, key + ': raw mirror pinned to a commit');
  assert.equal(s.urls[0].match(/[0-9a-f]{40}/)[0], s.urls[1].match(/[0-9a-f]{40}/)[0], key + ': mirrors serve the same commit');
  assert(s.license && s.licenseUrl && s.name, key + ': attribution');
  report.sources[key] = s.license;
}
for (const [kind, K] of Object.entries(C.kinds)) {
  assert(C.sources[K.src], kind + ': unknown source');
  assert.equal(K.vel.length, K.layers.length, kind + ': velocity table');
  assert.equal(K.vel.at(-1), 127, kind + ': velocity table ends at 127');
  assert(K.vel.every((v, i) => !i || v > K.vel[i - 1]), kind + ': velocity table ascending');
  for (const L of K.layers) for (const z of L) {
    assert(!fs.existsSync(inRepo('dist', z.p)), kind + ': recording must not be bundled: ' + z.p);
    assert(z.s >= 0 && z.l > z.s, kind + ': onset inside the recording');
    if (z.b) assert(z.p.endsWith('.wav') && z.b > 44, kind + ': Range only for WAV');
  }
}

// ---- 2. every note of every song has a recording within a few semitones ----
const solo = { guitar: window.GUITAR_SONGS, violin: window.VIOLIN_SONGS, cello: window.CELLO_SONGS, ...window.WOODWIND_SONGS,
  ...window.BRASS_CLARINET_DATA, ...window.HARP_BASS_PERC_SONGS, trombone: window.TROMBONE_DATA.songs, horn: window.HORN_DATA.songs,
  bassoon: window.BASSOON_DATA.songs, tuba: window.TUBA_DATA.songs, saxophone: window.SAX_DATA.songs, drums: window.DRUMS_DATA.songs };
const notes = [];
for (const [k, list] of Object.entries(solo)) if (Array.isArray(list)) for (const s of list) if (s.notes) for (const n of s.notes) notes.push([k === 'percussion' ? (s.percKind || 'marimba') : k, n]);
for (const list of Object.values(window.ENSEMBLE_SONGS)) for (const s of list) for (const n of s.notes) {
  const pt = s.parts[n[4]]; notes.push([pt.technique === 'pizz' ? 'basspizz' : pt.kind, n]);
}
for (const [kind, n] of notes) {
  const k = SB.kindFor(kind, n[2]);
  assert(k, `no recording for ${kind} ${n[2]}`);
  const K = SB._kinds()[k], z = SB._zonesFor(K, n[2], n[3])[0];
  const shift = z.r === undefined ? 0 : Math.abs(n[2] - z.r);
  const r = report.kinds[kind] ||= { notes: 0, maxShift: 0 };
  r.notes++; r.maxShift = Math.max(r.maxShift, +shift.toFixed(2));
}
for (const [kind, r] of Object.entries(report.kinds)) assert(r.maxShift <= 5, `${kind}: transposed ${r.maxShift} semitones`);

// ---- 3. loading, playback and cleanup with a stub AudioContext + fetch ----
function wav(seconds, rate = 8000) {
  const frames = Math.round(seconds * rate), b = Buffer.alloc(44 + frames * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + frames * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(frames * 2, 40);
  for (let i = 0; i < frames; i++) b.writeInt16LE(Math.round(8000 * Math.sin(i / 7)), 44 + i * 2);
  return b;
}
function context() {
  const nodes = [], ctx = { nodes, currentTime: 0, sampleRate: 8000, destination: {}, decoded: [] };
  const param = () => ({ value: 0, events: [], setValueAtTime(v, t) { this.events.push(['set', v, t]); }, linearRampToValueAtTime(v, t) { this.events.push(['lin', v, t]); },
    exponentialRampToValueAtTime(v, t) { this.events.push(['exp', v, t]); }, setTargetAtTime(v, t) { this.events.push(['target', v, t]); },
    setValueCurveAtTime(c, t, d) { this.events.push(['curve', c[0], t, d]); }, cancelScheduledValues() {}, cancelAndHoldAtTime() {} });
  const node = (source = false) => { const n = { source, connections: [], started: [], stops: [], gain: param(), pan: param(), playbackRate: param(),
    threshold: param(), ratio: param(), attack: param(), release: param(),
    connect(to) { this.connections.push(to); }, disconnect() { this.connections = []; },
    start(t, off) { this.started.push([t, off]); }, stop(t) { this.stops.push(t); }, end() { this.onended?.(); } }; nodes.push(n); return n; };
  Object.assign(ctx, {
    createGain: () => node(), createStereoPanner: () => node(), createDynamicsCompressor: () => node(), createBufferSource: () => node(true),
    decodeAudioData(buf) {
      const b = Buffer.from(buf); ctx.decoded.push(b.length);
      const isWav = b.toString('ascii', 0, 4) === 'RIFF';
      if (isWav) assert.equal(b.readUInt32LE(40), b.length - 44, 'patched data size matches the Range prefix');
      const dur = isWav ? (b.length - 44) / 2 / 8000 : 2.5, x = new Float32Array(Math.round(dur * 8000)).fill(.5);
      return Promise.resolve({ duration: dur, sampleRate: 8000, getChannelData: () => x });
    },
  });
  return ctx;
}
// The stub serves 6 s WAV files: point the catalog's Range sizes at them so
// prefixes come back complete (a short response is treated as a failure).
for (const K of Object.values(window.SAMPLE_CATALOG.kinds)) for (const L of K.layers) for (const z of L)
  if (z.b) { z.b = 44 + 6 * 8000 * 2; z.l = 6 - (z.s || 0); }
const fetched = [];
let gate = null, shortOnce = false; // test hooks: hold a download / truncate one response
global.fetch = window.fetch = async (url, opts) => {
  fetched.push({ url, range: opts?.headers?.Range });
  if (gate && url.includes(gate.match)) await gate.promise;
  if (shortOnce && url.includes('cdn.jsdelivr.net') && opts?.headers?.Range) { shortOnce = false; return { ok: true, status: 206, arrayBuffer: async () => wav(1).buffer.slice(0) }; }
  if (url.includes('cdn.jsdelivr.net') && fetched.length === 1) return { ok: false, status: 503 }; // first try: mirror fallback
  const m = /bytes=0-(\d+)/.exec(opts?.headers?.Range || ''), full = url.endsWith('.wav') ? wav(6) : Buffer.alloc(4000, 1);
  const body = m ? full.subarray(0, +m[1] + 1) : full;
  return { ok: true, status: m ? 206 : 200, arrayBuffer: async () => body.buffer.slice(body.byteOffset, body.byteOffset + body.length) };
};
global.location = window.location = { protocol: 'https:', search: '' };
(async () => {
  const ctx = context();
  const v = SB.createVoice(ctx, { volume: 0.7 });
  assert.equal(v.startNote('violin', 69, 100, 0, 1), false, 'unprepared note falls back');
  const reqs = [{ kind: 'violin', midi: 69, vel: 100 }, { kind: 'violin', midi: 69, vel: 100 }, { kind: 'violin', midi: 76, vel: 40 }];
  const progress = [];
  const res = await SB.prepare(ctx, reqs, { onProgress: p => progress.push(p.loaded) });
  assert.deepEqual([res.loaded, res.total, res.failed], [2, 2, 0], 'zones are deduplicated and loaded once');
  assert(progress.at(-1) === 2);
  assert(fetched.some(f => f.url.startsWith('https://raw.githubusercontent.com/')), 'mirror used after a CDN error');
  assert(fetched.every(f => f.range), 'sustained WAV zones fetched with Range');
  await SB.prepare(ctx, reqs);
  assert.equal(ctx.decoded.length, 2, 'decoded once per context');
  assert(SB.ready(ctx, 'violin', 69, 100) && !SB.ready(ctx, 'violin', 90, 100));

  // short note: one source, ends -> graph disconnected
  let before = ctx.nodes.length;
  assert.equal(v.startNote('violin', 69, 100, 0, 0.5), true);
  let made = ctx.nodes.slice(before), srcs = made.filter(n => n.source);
  assert.equal(srcs.length, 1); assert.equal(v.stats.liveNotes, 1);
  srcs[0].end(); assert.equal(v.stats.liveNotes, 0); assert(made.every(n => n.connections.length === 0), 'ended note disconnected');

  // long note (2× the fetched window): crossfaded loop segments, all cleaned up
  before = ctx.nodes.length;
  v.startNote('violin', 69, 100, 0, 9);
  made = ctx.nodes.slice(before); srcs = made.filter(n => n.source);
  assert(srcs.length >= 3, 'long note loops');
  assert(srcs.slice(1).every(s => s.started[0][1] > srcs[0].started[0][1]), 'loop segments start inside the sustain');
  assert(made.some(n => n.gain.events.some(e => e[0] === 'curve')), 'segments crossfade');
  const lastStop = Math.max(...srcs.map(s => s.stops.at(-1)));
  assert(lastStop >= 9 && lastStop < 10, 'loop ends with the note release');
  for (const s of srcs) s.end(); assert.equal(v.stats.liveNotes, 0);

  // stopAll fades and stops everything in flight
  v.startNote('violin', 69, 100, 0, 2); v.startNote('violin', 76, 40, 0, 2);
  v.stopAll(); for (const n of ctx.nodes.filter(n => n.source && !n.stops.length)) assert.fail('source not stopped');
  // a note scheduled 30 ms ahead and stopped before it starts never sounds
  before = ctx.nodes.length; v.startNote('violin', 69, 100, 0.03, 1);
  const pre = ctx.nodes.slice(before), preSrc = pre.find(n => n.source), preEnv = pre.find(n => n.gain.events.some(e => e[0] === 'lin'));
  assert.equal(preEnv.gain.value, 0, 'envelope starts silent');
  v.stopAll();
  assert(preSrc.stops.at(-1) <= ctx.currentTime && preEnv.gain.value === 0 && !preEnv.gain.events.slice(-1).some(e => e[0] === 'lin' && e[1] > 0), 'scheduled note silenced, not faded from full level');

  // drums: kit gain, round robin, open hi-hat choked by a closed stroke
  await SB.prepare(ctx, [{ kind: 'drums', midi: 46, vel: 100 }, { kind: 'drums', midi: 42, vel: 100 }, { kind: 'drums', midi: 36, vel: 110 }]);
  before = ctx.nodes.length; v.startNote('drums', 46, 100, 1, 0.5);
  const open = ctx.nodes.slice(before).find(n => n.source);
  v.startNote('drums', 42, 100, 1.2, 0.1);
  assert(open.stops.some(t => t <= 1.3), 'closed hi-hat chokes the open hat');
  before = ctx.nodes.length; v.startNote('drums', 36, 110, 2, 0.1);
  assert.equal(ctx.nodes.slice(before).filter(n => n.source).length, 2, 'kick stacks overhead and close mic');

  // trombone glissando bends the playback rate
  await SB.prepare(ctx, [{ kind: 'trombone', midi: 50, vel: 90 }]);
  before = ctx.nodes.length; v.startNote('trombone', 50, 90, 3, 1, { glissTo: 55 });
  const tb = ctx.nodes.slice(before).find(n => n.source);
  assert(tb.playbackRate.events.some(e => e[0] === 'exp' && Math.abs(e[1] / tb.playbackRate.events[0][1] - 2 ** (5 / 12)) < 1e-6), 'glissando ramps a fourth');
  // ordinary notes carry glissTo: null in the trombone plans: no bend at all
  before = ctx.nodes.length; v.startNote('trombone', 50, 90, 3.5, 1, { glissTo: null });
  assert(!ctx.nodes.slice(before).some(n => n.playbackRate.events.some(e => e[0] === 'exp')), 'glissTo null does not bend');
  // a long glissando never loops (one source, one ramp)
  before = ctx.nodes.length; v.startNote('trombone', 50, 90, 4, 12, { glissTo: 55 });
  assert.equal(ctx.nodes.slice(before).filter(n => n.source).length, 1, 'long glissando plays one source');

  // ensemble voice: per-note pan into the compressed bus
  const ev = SB.createVoice(ctx, { volume: 0.7, ensemble: true });
  before = ctx.nodes.length; ev.startNote('trombone', 50, 90, 4, 0.5, { pan: -0.4 });
  assert(ctx.nodes.slice(before).some(n => n.pan.events.some(e => e[1] === -0.4)), 'ensemble note panned');

  // offline switch
  window.location = global.location = { protocol: 'https:', search: '?samples=off' };
  assert.equal(SB.enabled, false); assert.equal(v.startNote('violin', 69, 100, 5, 1), false, 'samples=off falls back to synthesis');
  assert.equal((await SB.prepare(ctx, reqs)).disabled, true);
  window.location = global.location = { protocol: 'file:', search: '' };
  assert.equal(SB.enabled, false, 'file: pages stay offline');
  window.location = global.location = { protocol: 'https:', search: '' };
  window.SAMPLE_BANK_DISABLED = true; assert.equal(SB.enabled, false, 'standalone flag'); delete window.SAMPLE_BANK_DISABLED;

  // preparing another piece releases zones it does not use
  assert(SB.ready(ctx, 'trombone', 50, 90));
  await SB.prepare(ctx, [{ kind: 'violin', midi: 69, vel: 100 }]);
  assert.equal(SB._bank(ctx).buffers.size, 1, 'unused decoded zones released');
  assert(SB.ready(ctx, 'violin', 69, 100) && !SB.ready(ctx, 'trombone', 50, 90));

  // a piece change while downloading: the old piece's zone is not cached
  let release; gate = { match: 'Cello', promise: new Promise(r => { release = r; }) };
  const old = SB.prepare(ctx, [{ kind: 'violin', midi: 69, vel: 100 }, { kind: 'cello', midi: 48, vel: 100 }], { timeoutMs: 50 });
  await new Promise(r => setTimeout(r, 5));
  const fresh = SB.prepare(ctx, [{ kind: 'violin', midi: 69, vel: 100 }]);
  release(); gate = null; await old; await fresh; await new Promise(r => setTimeout(r, 20));
  assert(!SB.ready(ctx, 'cello', 48, 100) && SB._bank(ctx).buffers.size === 1, 'stale download dropped');
  // counts are right when everything is already cached
  { const r = await SB.prepare(ctx, [{ kind: 'violin', midi: 69, vel: 100 }]); assert.deepEqual([r.loaded, r.total, r.failed], [1, 1, 0]); }
  // a truncated Range response is rejected and the mirror is used
  shortOnce = true; const n0 = fetched.length;
  const r2 = await SB.prepare(ctx, [{ kind: 'viola', midi: 60, vel: 100 }]);
  assert.deepEqual([r2.loaded, r2.failed], [1, 0]);
  assert(fetched.slice(n0).some(f => f.url.startsWith('https://raw.githubusercontent.com/')), 'short response retried on the mirror');

  report.fetches = fetched.length;
  console.log(JSON.stringify(report, null, 1));
})().catch(e => { console.error(e); process.exitCode = 1; });
