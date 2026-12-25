'use strict';
/* Recorded-instrument loader and sampler for every instrument (window.SampleBank).
 *
 * Nothing is bundled: dist/sample-catalog.js (tools/build-sample-catalog.py) lists
 * zones in their publishers' repositories, pinned to a commit and served by
 * jsDelivr with raw.githubusercontent.com as a mirror. prepare() fetches and
 * decodes only the zones a song needs; sustained WAV zones are fetched with an
 * HTTP Range covering onset + catalog.sustainSeconds and loop a crossfaded
 * window for longer notes. The piano's zones (window.PIANO_AUDIO_MANIFEST,
 * Splendid Grand + Salamander noises, also external) load through the same
 * queue; the solo piano plays them with its own engine (audio.js) and the
 * ensemble piano with this sampler.
 *
 * Playback starts before everything is loaded: prepare({ startWithin }) settles
 * once the zones used in the first seconds are decoded, and the rest keeps
 * loading in first-use order while the music plays.
 *
 * The scheduler never waits on the network: startNote() returns false when a
 * zone is not decoded (or the bank is disabled), and the caller then plays its
 * existing synthesized voice. Disabled with ?samples=off, from file: pages and
 * when window.SAMPLE_BANK_DISABLED is set (the offline standalone build). */
(() => {
  const C = window.SAMPLE_CATALOG;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dbToGain = db => Math.pow(10, db / 20);
  const MAX_PARALLEL = 4, RETRIES = 2;

  function disabled() {
    if (window.SAMPLE_BANK_DISABLED || !C) return true;
    try {
      if (location.protocol === 'file:') return true;
      if (new URLSearchParams(location.search).get('samples') === 'off') return true;
    } catch { /* non-browser host */ }
    return typeof fetch !== 'function';
  }

  // The ensemble piano: the same Splendid Grand zones the solo piano plays.
  let pianoKind = null;
  function kinds() {
    if (!pianoKind && window.PIANO_AUDIO_MANIFEST) {
      const M = window.PIANO_AUDIO_MANIFEST;
      const sorted = [...M.layers].sort((a, b) => a.center - b.center);
      const layers = sorted.map(L => L.samples.map(s => ({ ...pianoZone(M.assets[s.id]), r: s.root, g: 20 * Math.log10(M.assets[s.id].gain) })));
      const vel = sorted.map((L, i) => i === sorted.length - 1 ? 127 : Math.round((L.center + sorted[i + 1].center) / 2));
      pianoKind = { src: 'splendid', mode: 'decay', rel: 0.35, damp: 0.45, gain: 0, vel, layers };
    }
    return pianoKind ? { ...C.kinds, piano: pianoKind } : C.kinds;
  }
  // A piano manifest asset as a loader zone.
  const pianoZone = a => ({ p: a.p, s: a.s, o: a.o, d: a.d, cap: a.cap });
  const sourceUrls = src => C.sources[src].urls;

  // Which catalog kind sounds this note (null: no recording for it).
  function kindFor(kind, midi) {
    if (kind === 'drums') kind = 'drums:' + midi;
    else if ((kind === 'djembe' || kind === 'taiko') && kinds()[kind + ':' + midi]) kind += ':' + midi; // one stroke, not one pitch
    return kinds()[kind] ? kind : null;
  }

  function layerIndex(K, vel) {
    for (let i = 0; i < K.vel.length; i++) if (vel <= K.vel[i]) return i;
    return K.vel.length - 1;
  }
  // Nearest zone by root; drums choose among round robins at play time. A
  // sparse velocity layer borrows a neighbouring layer's closer recording
  // rather than transposing far (each semitone of distance weighs like
  // two-thirds of a layer step).
  function nearest(L, midi) {
    let best = null, bd = Infinity;
    for (const z of L) { const d = Math.abs(z.r - midi) + (z.r > midi ? 0.01 : 0); if (d < bd) { bd = d; best = z; } }
    return [best, bd];
  }
  function zonesFor(K, midi, vel) {
    const li = layerIndex(K, vel);
    if (K.layers[li][0].r === undefined) return K.layers[li];
    let pick = null, cost = Infinity;
    K.layers.forEach((L, i) => {
      const [z, d] = nearest(L, midi), c = Math.max(0, d - 2) + Math.abs(i - li) * 1.5;
      if (c < cost) { cost = c; pick = z; }
    });
    return [pick];
  }
  const layerOf = (K, z) => K.layers.findIndex(L => L.includes(z));

  // ---------------------------------------------------------------- loading
  /* One bank per AudioContext. `wanted` is the latest piece's zone set and
   * `gen` its generation: an older prepare() stops queueing, and a download
   * that finishes after the piece changed is dropped instead of cached. The
   * parallel-fetch cap is shared by every prepare() on the context. */
  const banks = new WeakMap();
  function bank(ctx) {
    let b = banks.get(ctx);
    if (!b) { b = { buffers: new Map(), pending: new Map(), failed: new Set(), wanted: new Set(), gen: 0, running: 0, waiters: [] }; banks.set(ctx, b); }
    return b;
  }
  const zoneKey = (src, path) => src + ':' + path;
  function slot(B) {
    if (B.running < MAX_PARALLEL) { B.running++; return Promise.resolve(); }
    return new Promise(r => B.waiters.push(r));
  }
  function release(B) { const w = B.waiters.shift(); if (w) w(); else B.running--; }

  // A WAV prefix fetched with Range: rewrite the RIFF and data sizes to its
  // length (the PCM itself is untouched). Returns null for a malformed file.
  function patchWav(buf) {
    const v = new DataView(buf);
    if (v.byteLength < 44 || v.getUint32(0, false) !== 0x52494646 || v.getUint32(8, false) !== 0x57415645) return null; // RIFF / WAVE
    let i = 12, align = 0;
    while (i + 8 <= v.byteLength) {
      const id = v.getUint32(i, false), size = v.getUint32(i + 4, true);
      if (id === 0x666d7420 && i + 22 <= v.byteLength) align = v.getUint16(i + 20, true); // 'fmt '
      if (id === 0x64617461) { // 'data'
        if (!align) return null;
        let avail = v.byteLength - i - 8;
        avail -= avail % align;
        if (avail < size) { v.setUint32(i + 4, avail, true); v.setUint32(4, i + avail, true); return buf.slice(0, i + 8 + avail); }
        return buf;
      }
      i += 8 + size + (size & 1);
    }
    return null;
  }

  function decode(ctx, buf) {
    return new Promise((resolve, reject) => {
      const p = ctx.decodeAudioData(buf, resolve, reject);
      if (p && p.then) p.then(resolve, reject);
    });
  }

  /* Fetch + decode, trying the mirrors in turn. A short or malformed response
   * (fewer bytes than the Range asked for, a decoded length well under the
   * catalog's) counts as a failure, so the next mirror is tried. */
  const FETCH_TIMEOUT_MS = 15000; // a stalled request gives its slot back and the mirror is tried
  async function fetchDecode(ctx, src, z) {
    let lastErr, decodeFailures = 0;
    const urls = sourceUrls(src);
    // A lossy zone (z.o: the same take as OGG) falls back to the OGG when its
    // M4A does not decode on two hosts (a browser without that decoder).
    const paths = z.o ? [z.p, z.o] : [z.p];
    for (let attempt = 0; attempt <= RETRIES * urls.length; attempt++) {
      const path = paths[Math.min(paths.length - 1, decodeFailures >= 2 ? 1 : 0)];
      const url = urls[attempt % urls.length] + path.split('/').map(encodeURIComponent).join('/');
      const ac = typeof AbortController === 'function' ? new AbortController() : null, timer = ac && setTimeout(() => ac.abort(), FETCH_TIMEOUT_MS);
      let fetched = false;
      try {
        const res = await fetch(url, { mode: 'cors', credentials: 'omit', signal: ac?.signal, headers: z.b ? { Range: 'bytes=0-' + (z.b - 1) } : undefined });
        if (!res.ok && res.status !== 206) throw new Error(res.status + ' ' + url);
        let buf = await res.arrayBuffer();
        if (z.b) {
          if (buf.byteLength > z.b) buf = buf.slice(0, z.b); // server ignored Range
          if (buf.byteLength < z.b) throw new Error('short response ' + buf.byteLength + '/' + z.b + ' ' + url);
        }
        clearTimeout(timer); fetched = true;
        if (z.p.endsWith('.wav')) { buf = patchWav(buf); if (!buf) throw new Error('not a WAV file ' + url); }
        const buffer = await decode(ctx, buf);
        if (z.b && z.l && buffer.duration - (z.s || 0) < z.l * 0.9) throw new Error('truncated audio ' + buffer.duration.toFixed(2) + 's ' + url);
        return buffer;
      } catch (e) { clearTimeout(timer); if (fetched) decodeFailures++; lastErr = e; }
    }
    throw lastErr || new Error('fetch failed ' + z.p);
  }

  /* Keep only [onset, onset + cap] of a decoded zone: decoded PCM is large
   * (a 30 s stereo take is ~10 MB as Float32) and the engine never plays past cap. */
  function trimmed(ctx, e, cap) {
    const b = e.buffer, sr = b.sampleRate, from = Math.floor(e.onset * sr), n = Math.min(b.length - from, Math.ceil(cap * sr));
    if (!ctx.createBuffer || n <= 0 || n >= b.length - sr * 0.25) return e;
    const out = ctx.createBuffer(b.numberOfChannels, n, sr);
    for (let c = 0; c < b.numberOfChannels; c++) out.getChannelData(c).set(b.getChannelData(c).subarray(from, from + n));
    return { buffer: out, onset: 0 };
  }

  // Lossy zones (AAC) carry encoder priming that the lossless measurement did
  // not see: find the onset on the decoded data instead.
  function measuredOnset(buffer) {
    const x = buffer.getChannelData(0), n = Math.min(x.length, Math.floor(buffer.sampleRate * 1.2));
    let peak = 0;
    for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(x[i]));
    const th = peak * 0.05;
    for (let i = 0; i < n; i++) if (Math.abs(x[i]) > th) return Math.max(0, i / buffer.sampleRate - 0.003);
    return 0;
  }

  function loadZone(ctx, src, z) {
    const B = bank(ctx), key = zoneKey(src, z.p);
    if (B.buffers.has(key)) return Promise.resolve(B.buffers.get(key));
    if (B.pending.has(key)) return B.pending.get(key);
    if (B.failed.has(key)) return Promise.reject(new Error('failed earlier: ' + key));
    const task = (async () => {
      await slot(B);
      try {
        if (!B.wanted.has(key)) throw new Error('no longer needed: ' + key); // piece changed while queued
        const buffer = await fetchDecode(ctx, src, z);
        let entry = { buffer, onset: z.o ? Math.max(0, measuredOnset(buffer) + (z.d || 0)) : (z.s || 0) };
        if (z.cap) entry = trimmed(ctx, entry, z.cap);
        if (B.wanted.has(key)) B.buffers.set(key, entry); // re-checked: the piece may have changed meanwhile
        return entry;
      } finally { release(B); }
    })();
    B.pending.set(key, task);
    task.then(() => B.pending.delete(key), () => { B.pending.delete(key); if (B.wanted.has(key)) B.failed.add(key); });
    return task;
  }

  /* Zones needed, in first-use order. A request is a note {kind, midi, vel}
   * or a zone {src, z}; `t` (seconds from the start position, optional) marks
   * when it is first needed. */
  function plan(requests) {
    const K = kinds(), seen = new Map(), list = [];
    const add = (src, z, t) => {
      const key = zoneKey(src, z.p), had = seen.get(key);
      if (had) { had.t = Math.min(had.t, t); return; }
      const item = { src, z, key, t }; seen.set(key, item); list.push(item);
    };
    for (const r of requests) {
      const t = Number.isFinite(r.t) ? r.t : 0;
      if (r.z) { add(r.src, r.z, t); continue; }
      const kind = kindFor(r.kind, r.midi); if (!kind) continue;
      const E = K[kind];
      for (const z of zonesFor(E, r.midi, r.vel)) for (const part of [z, ...(z.x || [])]) add(E.src, part, t);
    }
    return list;
  }

  /* Fetch and decode what `requests` needs (the newest call wins), in
   * first-use order. Resolves, never rejects, with { loaded, total, failed }
   * for the zones needed before `startWithin` seconds (all zones when it is
   * not given) once they settled or `timeoutMs` passed. The rest keeps loading
   * in the background; onProgress keeps reporting until everything settled,
   * with `all` counting every zone. */
  function prepare(ctx, requests, { onProgress = () => {}, timeoutMs = 20000, startWithin } = {}) {
    if (disabled() || !ctx || !ctx.decodeAudioData) return Promise.resolve({ loaded: 0, total: 0, failed: 0, disabled: true });
    const all = plan(requests), B = bank(ctx), gen = ++B.gen;
    const list = Number.isFinite(startWithin) ? all.filter(x => x.t < startWithin) : all;
    // Keep only this piece's decoded zones (sounding notes hold their own buffer references).
    B.wanted = new Set(all.map(x => x.key));
    for (const key of B.buffers.keys()) if (!B.wanted.has(key)) B.buffers.delete(key);
    B.failed.clear(); // a new attempt may succeed (network back, mirror recovered)
    const tally = items => ({ loaded: items.filter(x => B.buffers.has(x.key)).length, total: items.length, failed: items.filter(x => B.failed.has(x.key)).length });
    const count = () => ({ ...tally(list), all: tally(all) });
    const needed = new Set(list.map(x => x.key));
    return new Promise(resolve => {
      let finished = false, settledNeeded = 0, settledAll = 0;
      const finish = () => { if (!finished) { finished = true; clearTimeout(timer); resolve(count()); } };
      const timer = setTimeout(finish, timeoutMs);
      onProgress(count());
      if (!list.length) finish();
      for (const { src, z, key } of all) {
        loadZone(ctx, src, z).catch(() => {}).finally(() => {
          settledAll++;
          if (gen !== B.gen) return finish(); // superseded: stop reporting
          if (needed.has(key) && ++settledNeeded === list.length) finish();
          onProgress(count());
        });
      }
    });
  }

  // A decoded zone ({ buffer, onset }) or undefined; for engines with their own voices (the solo piano).
  function entry(ctx, src, z) { return bank(ctx).buffers.get(zoneKey(src, z.p)); }

  function ready(ctx, kind, midi, vel) {
    const k = kindFor(kind, midi); if (!k || disabled()) return false;
    const E = kinds()[k], B = bank(ctx);
    return zonesFor(E, midi, vel).every(z => [z, ...(z.x || [])].every(p => B.buffers.has(zoneKey(E.src, p.p))));
  }

  // ---------------------------------------------------------------- playback
  function equalPowerCurve(fadeIn, n = 32) {
    const a = new Float32Array(n);
    for (let i = 0; i < n; i++) { const t = i / (n - 1); a[i] = fadeIn ? Math.sin(t * Math.PI / 2) : Math.cos(t * Math.PI / 2); }
    return a;
  }

  /* A voice: owns a master gain (and, for ensembles, a compressor), tracks
   * every scheduled source, and stops/disconnects them on end or stopAll(). */
  function createVoice(ctx, { volume = 0.7, ensemble = false, destination } = {}) {
    const scale = ensemble ? 0.55 : 0.75;
    const master = ctx.createGain(); master.gain.value = volume * scale;
    const sink = destination || ctx.destination;
    let out = sink;
    if (ensemble && ctx.createDynamicsCompressor) {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 3.5; comp.attack.value = 0.008; comp.release.value = 0.15;
      comp.connect(sink); out = comp;
    }
    master.connect(out);
    const live = new Set(), rr = new Map(), chokeable = new Set();
    let started = 0;

    function finish(note) {
      if (!live.delete(note)) return;
      chokeable.delete(note);
      for (const n of note.nodes) { try { n.disconnect(); } catch {} }
    }
    function track(note, src, stopAt) {
      note.nodes.push(src); note.pending++;
      try { src.stop(stopAt); } catch {}
      src.onended = () => { if (--note.pending <= 0) finish(note); };
    }
    function fadeOut(note, t, tc) {
      const g = note.env.gain;
      if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(t); else { g.cancelScheduledValues(t); }
      g.setTargetAtTime(0, t, tc);
      for (const s of note.sources) { try { s.stop(t + tc * 8); } catch {} }
    }

    /* opts: { pan, glissTo, speed, gain, depth }. `gain` multiplies the level; `tone` ('slap', 'pop') brightens a plucked bass;
     * `depth` (0..1) is distance: up to -3 dB and a lowpass down to ~7 kHz. Returns false when no decoded recording
     * covers the note, so the caller can fall back to its synthesized voice. */
    function startNote(kind, midi, vel, when, dur, opts = {}) {
      if (disabled()) return false;
      const k = kindFor(kind, midi); if (!k) return false;
      const K = kinds(), E = K[k], B = bank(ctx);
      let zones = zonesFor(E, midi, vel);
      if (zones.length > 1) { // drum round robin
        const i = (rr.get(k) || 0) % zones.length; rr.set(k, i + 1); zones = [zones[i]];
      }
      const z = zones[0];
      const parts = [z, ...(z.x || [])].map(p => ({ p, e: B.buffers.get(zoneKey(E.src, p.p)) }));
      if (parts.some(p => !p.e)) return false;

      const now = Math.max(ctx.currentTime, when);
      const L = layerOf(E, z), lo = L ? E.vel[L - 1] : 0, hi = E.vel[L];
      const span = E.layers.length === 1 ? 18 : 9;
      const within = clamp((vel - lo) / Math.max(1, hi - lo), 0, 1);
      // Velocity scaling inside a layer starts where the layer below ends (its
      // recorded level), so crossing a split never makes a harder note quieter.
      const below = L > 0 && E.lv ? clamp(E.lv[L - 1] - E.lv[L], -span, 0) : -span;
      const depth = clamp(opts.depth || 0, 0, 1);
      const level = dbToGain(E.gain + (z.g || 0) + below * (1 - within) - 3 * depth) * 0.42 * (opts.gain ?? 1);
      const rate = z.r === undefined ? 1 : Math.pow(2, (midi - z.r) / 12);
      const gliss = Number.isFinite(opts.glissTo) && opts.glissTo !== midi;
      const maxRate = gliss ? rate * Math.max(1, Math.pow(2, (opts.glissTo - midi) / 12)) : rate;
      const note = { nodes: [], sources: [], pending: 0, env: ctx.createGain(), end: Infinity, kind: k, start: now };
      note.env.gain.value = 0; // silent until its start time, even if stopAll() cancels the envelope
      let dest = master;
      if (opts.pan && ctx.createStereoPanner) {
        const p = ctx.createStereoPanner(); p.pan.setValueAtTime(clamp(opts.pan, -0.85, 0.85), now); p.connect(master); note.nodes.push(p); dest = p;
      }
      // Slapped and popped bass: the strings clatter on the frets. Brighter, scooped, and shorter-lived highs.
      if (opts.tone === 'slap' || opts.tone === 'pop') {
        const pop = opts.tone === 'pop';
        for (const [type, freq, q, db, settle] of [['highshelf', pop ? 1500 : 1900, 0.7, pop ? 11 : 10, 3], ['peaking', 480, 0.8, -7, -5], ['lowshelf', 95, 0.7, pop ? -4 : 2, 0]]) {
          const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
          f.gain.setValueAtTime(db, now); f.gain.setTargetAtTime(settle, now + 0.03, 0.16);
          f.connect(dest); note.nodes.push(f); dest = f;
        }
      }
      if (depth > 0) {
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
        lp.frequency.value = 20000 * Math.pow(7000 / 20000, depth); lp.Q.value = -3; // dB: no resonant peak
        lp.connect(dest); note.nodes.push(lp); dest = lp;
      }
      note.env.connect(dest); note.nodes.push(note.env);
      const g = note.env.gain;
      g.setValueAtTime(0, now); g.linearRampToValueAtTime(level, now + 0.004);

      // Hi-hat: closed / pedal strokes choke a ringing open hat.
      if (E.choke) {
        for (const other of chokeable) if (other !== note && other.end > now) fadeOut(other, now, 0.006);
        if (k === 'drums:46') chokeable.add(note);
      }

      const play = (part, offset, at, stopAt, gainNode, playRate) => {
        const src = ctx.createBufferSource(); src.buffer = part.e.buffer;
        src.playbackRate.setValueAtTime(playRate, at);
        let to = gainNode || note.env;
        if (part.p !== z) { const pg = ctx.createGain(); pg.gain.value = dbToGain(part.p.g || 0); pg.connect(note.env); note.nodes.push(pg); to = pg; }
        src.connect(to); src.start(at, offset);
        note.sources.push(src); track(note, src, stopAt);
        if (gliss) {
          const gStart = now + Math.min(dur * 0.25, 0.06), gEnd = Math.max(gStart + 0.03, now + dur);
          src.playbackRate.setValueAtTime(playRate, gStart);
          src.playbackRate.exponentialRampToValueAtTime(playRate * Math.pow(2, (opts.glissTo - midi) / 12), gEnd);
        }
        return src;
      };

      if (E.mode === 'sustain') {
        const main = parts[0], avail = (main.e.buffer.duration - main.e.onset) / maxRate; // output seconds
        const release = Math.min(E.rel, 0.08 + dur * 0.5);
        const end = now + dur;
        note.end = end + release;
        const loopable = (main.e.buffer.duration - 0.02 - main.e.onset) * 0.65 / rate > 0.36; // 3 crossfades per segment at least
        if (gliss || dur + release * 3 <= avail - 0.02 || !loopable) {
          play(main, main.e.onset, now, end + release * 4, null, rate);
        } else {
          // Loop a crossfaded sustain window: [loopStart, bufferEnd) in source time.
          const xf = 0.12, srcEnd = main.e.buffer.duration - 0.02;
          const loopStart = main.e.onset + (srcEnd - main.e.onset) * 0.35;
          const seg = (srcEnd - loopStart) / rate; // output seconds per loop segment
          let t = now, offset = main.e.onset, segLen = avail - 0.02, first = true;
          const hardStop = end + release * 4;
          while (t < hardStop && segLen > 2 * xf) {
            const sg = ctx.createGain(); sg.connect(note.env); note.nodes.push(sg);
            if (!first) sg.gain.setValueCurveAtTime(equalPowerCurve(true), t, xf); else sg.gain.value = 1;
            const fadeAt = t + segLen - xf;
            if (fadeAt < hardStop) sg.gain.setValueCurveAtTime(equalPowerCurve(false), fadeAt, xf);
            play(main, offset, t, Math.min(hardStop, t + segLen), sg, rate);
            first = false; t = fadeAt; offset = loopStart; segLen = seg;
          }
        }
        g.setValueAtTime(level, end);
        g.setTargetAtTime(0, end, release / 3);
      } else if (E.mode === 'decay') {
        const ring = parts[0].e.buffer.duration / rate;
        const damp = E.damp ?? 1;
        let stopAt = now + ring;
        if (damp < 1) {
          const off = now + Math.max(dur, 0.05) + E.rel * damp;
          if (off < stopAt) { g.setValueAtTime(level, off); g.setTargetAtTime(0, off, E.rel / 3); stopAt = Math.min(stopAt, off + E.rel * 3); }
        }
        note.end = stopAt;
        play(parts[0], parts[0].e.onset, now, stopAt, null, rate);
      } else { // oneshot (drums)
        let stopAt = now;
        for (const part of parts) {
          const s = part.p.s ?? part.e.onset;
          stopAt = Math.max(stopAt, now + part.e.buffer.duration - s);
        }
        note.end = stopAt;
        for (const part of parts) play(part, part.p === z ? part.e.onset : (part.p.s || 0), now, stopAt, null, 1);
      }
      live.add(note); started++;
      return true;
    }

    function stopAll() {
      const now = ctx.currentTime;
      for (const note of [...live]) {
        const g = note.env.gain;
        if (note.start > now) { // scheduled but not yet sounding: silence it outright
          try { g.cancelScheduledValues(0); g.value = 0; g.setValueAtTime(0, now); } catch {}
          for (const s of note.sources) { try { s.stop(now); } catch {} }
          continue;
        }
        try {
          if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(now); else { g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); }
          g.linearRampToValueAtTime(0, now + 0.03);
        } catch {}
        for (const s of note.sources) { try { s.stop(now + 0.04); } catch {} }
      }
      chokeable.clear();
    }
    return {
      master, startNote, stopAll,
      setVolume(x) { master.gain.setTargetAtTime(x * scale, ctx.currentTime, 0.03); },
      get stats() { return { liveNotes: live.size, started }; },
    };
  }

  function credits() {
    if (!C) return [];
    return Object.values(C.sources).map(s => ({ name: s.name, license: s.license, licenseUrl: s.licenseUrl, home: s.home }));
  }

  window.SampleBank = { get enabled() { return !disabled(); }, kindFor, plan, prepare, ready, entry, pianoZone, createVoice, credits, _bank: bank, _zonesFor: zonesFor, _kinds: kinds };
})();
