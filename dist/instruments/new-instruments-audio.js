'use strict';
/* Shared Web Audio synthesizers for solo instruments (window.NewInstrumentsAudio)
 * and spatialized ensembles (window.EnsembleAudio: StereoPannerNode per stage X
 * into a compressed bus). Every voice routes oscillators -> optional filter ->
 * gain envelope and disconnects all per-note nodes on completion or stopAll(). */
(() => {
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const customVoices = Object.create(null);
  const noiseBuffers = new WeakMap();

  function getNoiseBuffer(ctx) {
    let buf = noiseBuffers.get(ctx);
    if (buf) return buf;
    const sr = ctx.sampleRate || 44100, len = Math.max(1024, sr);
    buf = ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    let seed = 0x1234567;
    for (let i = 0; i < len; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = (seed / 0xffffffff) * 2 - 1;
    }
    noiseBuffers.set(ctx, buf);
    return buf;
  }

  function engine(ctx, out, level) {
    const master = ctx.createGain(), active = new Set(), noteCleanups = new Set();
    const state = Object.create(null), stopHooks = new Set();
    master.gain.value = level; master.connect(out);

    function beginNote() {
      const owned = [], noteHooks = [];
      let pending = 0, cleaned = false;
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        noteCleanups.delete(cleanup);
        for (const h of noteHooks) { if (stopHooks.delete(h)) { try { h(); } catch {} } }
        for (const n of owned) { try { n.disconnect(); } catch {} }
      };
      noteCleanups.add(cleanup);
      const own = n => { owned.push(n); return n; };
      const onStop = fn => { stopHooks.add(fn); noteHooks.push(fn); return fn; };
      const track = (osc, stopAt) => {
        active.add(osc);
        pending++;
        try { osc.stop(stopAt); } catch {}
        osc.onended = () => {
          active.delete(osc);
          try { osc.disconnect(); } catch {}
          if (--pending <= 0) cleanup();
        };
      };
      const noise = (dest, now, stopAt, gain, rate = 1) => {
        if (!ctx.createBufferSource) return null;
        const src = own(ctx.createBufferSource());
        if (ctx.createBuffer) src.buffer = getNoiseBuffer(ctx);
        src.loop = true;
        if (src.playbackRate) src.playbackRate.setValueAtTime(rate, now);
        let to = dest;
        if (gain !== undefined) {
          to = own(ctx.createGain());
          if (typeof gain === 'function') gain(to.gain);
          else to.gain.value = gain;
          to.connect(dest);
        }
        src.connect(to); src.start(now); track(src, stopAt);
        return src;
      };
      // Envelope: 0 -> v*peak after att, optional hold [time, level], exponential release ending at end.
      const envelope = (dest, now, v, att, peak, hold, end) => {
        const env = own(ctx.createGain()), g = env.gain;
        env.connect(dest);
        g.setValueAtTime(0.0001, now); g.linearRampToValueAtTime(v * peak, now + att);
        if (hold) g.setValueAtTime(v * hold[1], hold[0]);
        g.exponentialRampToValueAtTime(0.0001, end);
        return env;
      };
      // Oscillators [type name or PeriodicWave, frequency, gain (number or (GainNode) => void), stop override], all started at now.
      const oscillators = (dest, now, stopAt, list) => list.map(([type, freq, gain, stop]) => {
        const o = own(ctx.createOscillator());
        // 'custom' cannot be assigned to type (InvalidStateError): pass the wave itself.
        if (typeof type === 'string') o.type = type; else o.setPeriodicWave?.(type);
        o.frequency.setValueAtTime(freq, now);
        let to = dest;
        if (gain !== undefined) {
          to = own(ctx.createGain());
          if (typeof gain === 'function') gain(to.gain);
          else to.gain.value = gain;
          to.connect(dest);
        }
        o.connect(to); o.start(now); track(o, stop ?? stopAt);
        return o;
      });
      const filter = (dest, type, freq, now, Q) => {
        const f = own(ctx.createBiquadFilter());
        f.type = type; f.frequency.setValueAtTime(freq, now);
        if (Q !== undefined) f.Q.value = Q;
        f.connect(dest);
        return f;
      };
      const panner = (dest, panVal, now) => {
        if (!ctx.createStereoPanner) return dest;
        const p = own(ctx.createStereoPanner());
        p.pan.setValueAtTime(clamp(panVal || 0, -0.85, 0.85), now);
        p.connect(dest);
        return p;
      };
      const bowed = (dest, f, now, d, v, { cut, Q, rate, att, rel, peak, sustain, holdMin }) => {
        const env = envelope(dest, now, v, att, peak, [now + Math.max(holdMin, d - 0.02), sustain], now + d + rel), end = now + d + rel + 0.02;
        const [osc] = oscillators(filter(env, 'lowpass', cut, now, Q), now, end, [['sawtooth', f], ['triangle', f * 1.0018, 0.45]]);
        oscillators(osc.frequency, now, end, [['sine', rate, f * 0.004]]);
      };
      const plucked = (dest, f, now, v, type, octave, open, close, closeAt, peak, decay) => {
        const lp = filter(envelope(dest, now, v, 0.008, peak, null, now + decay), 'lowpass', open, now);
        lp.frequency.exponentialRampToValueAtTime(close, now + closeAt);
        oscillators(lp, now, now + decay + 0.03, [[type, f], ['sine', f * 2, octave]]);
      };
      return { ctx, state, onStop, track, own, envelope, oscillators, filter, noise, panner, bowed, plucked, cleanup };
    }

    const stopAll = () => {
      const now = ctx.currentTime;
      for (const hook of [...stopHooks]) { try { hook(now); } catch {} }
      stopHooks.clear();
      for (const n of active) { try { n.stop(now + 0.01); } catch {} }
      active.clear();
      for (const cleanup of [...noteCleanups]) cleanup();
    };
    return { master, beginNote, stopAll, get stats() { return { activeVoices: active.size }; } };
  }

  function playVoice(E, kind, out, f, now, d, v, note, planNote, isEnsemble = false) {
    const N = E.beginNote(), { envelope, oscillators, filter } = N;
    if (customVoices[kind]) { customVoices[kind](N, out, f, now, d, v, note, planNote, isEnsemble); return N; }
    if (kind === 'violin' || kind === 'viola' || kind === 'cello') {
      if (!isEnsemble && kind === 'viola') {
        N.bowed(out, f, now, d, v, { cut: Math.min(2400, f * 4.6), Q: 1.7, rate: 5.2, att: 0.048, rel: 0.12, peak: 0.82, sustain: 0.72, holdMin: 0.05 });
      } else {
        const scale = kind === 'cello' ? 0.85 : 0.62;
        N.bowed(out, f, now, d, v, {
          cut: kind === 'cello' ? Math.min(1800, f * 4.5) : kind === 'viola' ? Math.min(2600, f * 4.8) : Math.min(3400, f * 5.2),
          Q: 1.6, rate: kind === 'cello' ? 4.8 : 5.4,
          att: Math.min(0.055, d * 0.25), rel: Math.min(0.12, d * 0.3 + 0.05), peak: scale, sustain: scale * 0.88, holdMin: Math.min(0.055, d * 0.25),
        });
      }
    } else if (kind === 'flute') {
      oscillators(envelope(out, now, v, Math.min(0.05, d * 0.25), 0.78, null, now + d + 0.09), now, now + d + 0.11, [['sine', f], ['triangle', f * 2, 0.18]]);
    } else if (kind === 'oboe') {
      const env = envelope(out, now, v, Math.min(0.04, d * 0.2), 1.15, null, now + d + 0.08);
      const [osc] = oscillators(filter(env, 'bandpass', 1120, now, 2.4), now, now + d + 0.10, [['sawtooth', f]]);
      osc.connect(filter(env, 'bandpass', 2650, now, 3.0));
    } else if (kind === 'trumpet') {
      const lp = filter(envelope(out, now, v, 0.032, 0.9, [now + Math.max(0.04, d - 0.02), 0.78], now + d + 0.09), 'lowpass', f * 2.2, now, 2.4);
      lp.frequency.linearRampToValueAtTime(Math.min(5200, f * 6.5), now + 0.045);
      lp.frequency.setValueAtTime(Math.min(4400, f * 5.2), now + d);
      oscillators(lp, now, now + d + 0.11, [['sawtooth', f], ['triangle', f * 2, 0.22]]);
    } else if (kind === 'trombone') {
      const vNorm = clamp((note?.[3] ?? 84) / 127, 0.15, 1);
      const att = Math.min(0.032, d * 0.25);
      const holdT = now + Math.max(att + 0.01, d - 0.015);
      const end = now + d + 0.095;
      const env = envelope(out, now, v, att, 0.92, [holdT, 0.80], end);
      const lp = filter(env, 'lowpass', Math.min(2200, f * 1.85), now, 1.9);
      lp.frequency.linearRampToValueAtTime(Math.min(3400, f * (3.8 + 2.2 * vNorm)), now + Math.min(0.055, d * 0.4));
      lp.frequency.setValueAtTime(Math.min(2600, f * 3.4), now + d);
      const bases = [f, f, f * 2];
      const oscs = oscillators(lp, now, end + 0.02, [['sawtooth', bases[0]], ['triangle', bases[1], 0.38], ['triangle', bases[2], 0.18]]);
      if (planNote && Number.isFinite(planNote.glissTo) && planNote.glissTo !== note?.[2]) {
        const ratio = mtof(planNote.glissTo) / f;
        const gStart = now + Math.min(d * 0.25, 0.06);
        const gEnd = Math.max(gStart + 0.03, now + d);
        oscs.forEach((o, i) => {
          const base = bases[i];
          o.frequency.setValueAtTime(base, gStart);
          o.frequency.exponentialRampToValueAtTime(base * ratio, gEnd);
        });
      }
    } else if (kind === 'clarinet') {
      const env = envelope(out, now, v, 0.04, 0.68, [now + Math.max(0.05, d - 0.02), 0.62], now + d + 0.08);
      oscillators(filter(env, 'lowpass', Math.min(2800, f * 4.2), now, 1.4), now, now + d + 0.10, [['square', f]]);
    } else if (kind === 'harp') {
      N.plucked(out, f, now, v, 'triangle', 0.25, Math.min(5500, f * 8), Math.max(450, f * 2.2), 1.1, 0.95, Math.max(0.9, d + 0.8));
    } else if (kind === 'basspizz') {
      const decay = Math.min(1.1, d + 0.45), end = now + decay;
      const env = envelope(out, now, v, 0.007, 1.05, null, end);
      const lp = filter(env, 'lowpass', Math.min(1800, f * 6.5), now, 1.1);
      lp.frequency.exponentialRampToValueAtTime(Math.max(240, f * 2.0), now + Math.min(0.18, decay * 0.6));
      oscillators(lp, now, end + 0.02, [['triangle', f], ['sine', f * 2, 0.38], ['sine', f * 3, 0.14]]);
      if (N.ctx.createBufferSource) {
        const pEnv = envelope(out, now, v * 0.32, 0.002, 0.85, null, now + 0.018);
        N.noise(filter(pEnv, 'bandpass', Math.min(2200, Math.max(400, f * 5)), now, 1.8), now, now + 0.022);
      }
    } else if (kind === 'bass') {
      const env = envelope(out, now, v, 0.055, 0.95, [now + Math.max(0.06, d - 0.02), 0.85], now + d + 0.14);
      oscillators(filter(env, 'lowpass', Math.min(950, f * 5.0), now, 1.8), now, now + d + 0.16, [['sawtooth', f], ['triangle', f]]);
    } else if (kind === 'marimba') {
      const decay = Math.max(0.38, Math.min(0.9, 1.4 - ((note?.[2] ?? 60) - 48) * 0.02));
      oscillators(envelope(out, now, v, 0.005, 1.1, null, now + decay), now, now + decay + 0.02,
        [['sine', f], ['sine', f * 4, g => { g.setValueAtTime(0.32, now); g.exponentialRampToValueAtTime(0.001, now + 0.07); }, now + 0.09]]);
    } else if (kind === 'timpani') {
      const decay = Math.max(0.85, d + 0.6);
      const [kettle] = oscillators(envelope(out, now, v, 0.006, 1.35, null, now + decay), now, now + decay + 0.03,
        [['sine', f * 1.04], ['triangle', f * 1.5, g => { g.setValueAtTime(0.35, now); g.exponentialRampToValueAtTime(0.001, now + 0.28); }, now + 0.30]]);
      kettle.frequency.exponentialRampToValueAtTime(f, now + 0.055);
    } else {
      const piano = kind === 'piano';
      N.plucked(out, f, now, v, piano ? 'sawtooth' : 'triangle', piano ? 0.30 : 0.16, Math.min(4000, f * 6), Math.max(350, f * 1.8), Math.min(0.9, d + 0.4), 0.85, piano ? Math.max(0.45, d + 0.35) : Math.max(0.35, d + 0.25));
    }
    return N;
  }

  window.NewInstrumentsAudio = {
    registerVoice(kind, fn) { customVoices[kind] = fn; },
    createVoice(kind, ctx, opts = {}) {
      const E = engine(ctx, opts.destination || ctx.destination, (opts.volume ?? 0.7) * 0.75);
      function startNote(song, note, when, speed, planNote) {
        const f = mtof(note[2]), now = Math.max(ctx.currentTime, when);
        const d = Math.max(0.05, note[1] / (speed || 1)), v = (note[3] / 127) * 0.42;
        const effKind = kind === 'percussion' ? (song.percKind || 'marimba') : kind;
        playVoice(E, effKind, E.master, f, now, d, v, note, planNote, false);
      }
      return {
        master: E.master,
        startNote,
        setVolume(x) { E.master.gain.setTargetAtTime(x * 0.75, ctx.currentTime, 0.03); },
        stopAll: E.stopAll,
        get stats() { return E.stats; },
      };
    },
  };

  window.EnsembleAudio = {
    createVoice(ctx, opts = {}) {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 3.5; comp.attack.value = 0.008; comp.release.value = 0.15;
      comp.connect(opts.destination || ctx.destination);
      const E = engine(ctx, comp, (opts.volume ?? 0.7) * 0.55);
      return {
        master: E.master,
        startNote(song, note, when, speed, planNote) {
          const pt = song.parts[note[4]];
          if (!pt) return;
          const f = mtof(note[2]), now = Math.max(ctx.currentTime, when);
          const d = Math.max(0.05, note[1] / (speed || 1)), v = (note[3] / 127) * 0.32;
          const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
          if (pan) { pan.pan.setValueAtTime(clamp(pt.pan || 0, -0.85, 0.85), now); pan.connect(E.master); }
          const effKind = pt.technique === 'pizz' ? 'basspizz' : pt.kind;
          const N = playVoice(E, effKind, pan || E.master, f, now, d, v, note, planNote, true);
          if (pan) N.own(pan);
        },
        setVolume(x) { E.master.gain.setTargetAtTime(x * 0.55, ctx.currentTime, 0.03); },
        stopAll: E.stopAll,
        get stats() { return E.stats; },
      };
    },
  };
})();
