'use strict';
/* Web Audio synthesizers for Trumpet, Clarinet, Viola, Concert Harp, Double
 * Bass, Rosewood Marimba and Concert Timpani (window.NewInstrumentsAudio), and
 * the spatialized String Quartet / All-Star Decet parts (window.EnsembleAudio:
 * each part passes a StereoPannerNode at its stage X into a compressed bus).
 * Every voice is oscillators -> optional filter -> gain envelope. */
(() => {
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

  function engine(ctx, out, level) {
    const master = ctx.createGain(), active = new Set();
    master.gain.value = level; master.connect(out);
    const track = (node, stopAt) => { active.add(node); try { node.stop(stopAt); } catch {} node.onended = () => active.delete(node); };
    // Envelope: 0 -> v*peak after att, optional hold [time, level], exponential release ending at end.
    function envelope(dest, now, v, att, peak, hold, end) {
      const env = ctx.createGain(), g = env.gain;
      env.connect(dest);
      g.setValueAtTime(0.0001, now); g.linearRampToValueAtTime(v * peak, now + att);
      if (hold) g.setValueAtTime(v * hold[1], hold[0]);
      g.exponentialRampToValueAtTime(0.0001, end);
      return env;
    }
    // Oscillators [type, frequency, gain (number or (GainNode) => void), stop override], all started at now.
    function oscillators(dest, now, stopAt, list) {
      return list.map(([type, freq, gain, stop]) => {
        const o = ctx.createOscillator();
        o.type = type; o.frequency.setValueAtTime(freq, now);
        let to = dest;
        if (gain !== undefined) { to = ctx.createGain(); if (typeof gain === 'function') gain(to.gain); else to.gain.value = gain; to.connect(dest); }
        o.connect(to); o.start(now); track(o, stop ?? stopAt);
        return o;
      });
    }
    function filter(dest, type, freq, now, Q) {
      const f = ctx.createBiquadFilter();
      f.type = type; f.frequency.setValueAtTime(freq, now);
      if (Q !== undefined) f.Q.value = Q;
      f.connect(dest);
      return f;
    }
    // Bowed string: detuned sawtooth + triangle through a lowpass, vibrato on the sawtooth.
    function bowed(dest, f, now, d, v, { cut, Q, rate, att, rel, peak, sustain, holdMin }) {
      const env = envelope(dest, now, v, att, peak, [now + Math.max(holdMin, d - 0.02), sustain], now + d + rel), end = now + d + rel + 0.02;
      const [osc] = oscillators(filter(env, 'lowpass', cut, now, Q), now, end, [['sawtooth', f], ['triangle', f * 1.0018, 0.45]]);
      oscillators(osc.frequency, now, end, [['sine', rate, f * 0.004]]);
    }
    // Plucked or struck string: fundamental + octave through a closing lowpass.
    function plucked(dest, f, now, v, type, octave, open, close, closeAt, peak, decay) {
      const lp = filter(envelope(dest, now, v, 0.008, peak, null, now + decay), 'lowpass', open, now);
      lp.frequency.exponentialRampToValueAtTime(close, now + closeAt);
      oscillators(lp, now, now + decay + 0.03, [[type, f], ['sine', f * 2, octave]]);
    }
    const stopAll = () => { const now = ctx.currentTime; for (const n of active) { try { n.stop(now + 0.01); } catch {} } active.clear(); };
    return { master, track, envelope, oscillators, filter, bowed, plucked, stopAll };
  }

  window.NewInstrumentsAudio = {
    createVoice(kind, ctx, opts = {}) {
      const E = engine(ctx, ctx.destination, (opts.volume ?? 0.7) * 0.75), { envelope, oscillators, filter } = E;
      function startNote(song, note, when, speed) {
        const f = mtof(note[2]), now = Math.max(ctx.currentTime, when);
        const d = Math.max(0.05, note[1] / (speed || 1)), v = (note[3] / 127) * 0.42, out = E.master;
        const effKind = kind === 'percussion' ? (song.percKind || 'marimba') : kind;
        if (effKind === 'viola') E.bowed(out, f, now, d, v, { cut: Math.min(2400, f * 4.6), Q: 1.7, rate: 5.2, att: 0.048, rel: 0.12, peak: 0.82, sustain: 0.72, holdMin: 0.05 });
        else if (effKind === 'trumpet') {
          const lp = filter(envelope(out, now, v, 0.032, 0.9, [now + Math.max(0.04, d - 0.02), 0.78], now + d + 0.09), 'lowpass', f * 2.2, now, 2.4);
          lp.frequency.linearRampToValueAtTime(Math.min(5200, f * 6.5), now + 0.045);
          lp.frequency.setValueAtTime(Math.min(4400, f * 5.2), now + d);
          oscillators(lp, now, now + d + 0.11, [['sawtooth', f], ['triangle', f * 2, 0.22]]);
        } else if (effKind === 'clarinet') {
          const env = envelope(out, now, v, 0.04, 0.68, [now + Math.max(0.05, d - 0.02), 0.62], now + d + 0.08);
          oscillators(filter(env, 'lowpass', Math.min(2800, f * 4.2), now, 1.4), now, now + d + 0.10, [['square', f]]);
        } else if (effKind === 'harp') E.plucked(out, f, now, v, 'triangle', 0.25, Math.min(5500, f * 8), Math.max(450, f * 2.2), 1.1, 0.95, Math.max(0.9, d + 0.8));
        else if (effKind === 'bass') {
          const env = envelope(out, now, v, 0.055, 0.95, [now + Math.max(0.06, d - 0.02), 0.85], now + d + 0.14);
          oscillators(filter(env, 'lowpass', Math.min(950, f * 5.0), now, 1.8), now, now + d + 0.16, [['sawtooth', f], ['triangle', f]]);
        } else if (effKind === 'marimba') {
          const decay = Math.max(0.38, Math.min(0.9, 1.4 - (note[2] - 48) * 0.02));
          oscillators(envelope(out, now, v, 0.005, 1.1, null, now + decay), now, now + decay + 0.02,
            [['sine', f], ['sine', f * 4, g => { g.setValueAtTime(0.32, now); g.exponentialRampToValueAtTime(0.001, now + 0.07); }, now + 0.09]]);
        } else {
          // Timpani: pitched kettle fundamental + 1.5x overtone + quick pitch drop
          const decay = Math.max(0.85, d + 0.6);
          const [kettle] = oscillators(envelope(out, now, v, 0.006, 1.35, null, now + decay), now, now + decay + 0.03,
            [['sine', f * 1.04], ['triangle', f * 1.5, g => { g.setValueAtTime(0.35, now); g.exponentialRampToValueAtTime(0.001, now + 0.28); }, now + 0.30]]);
          kettle.frequency.exponentialRampToValueAtTime(f, now + 0.055);
        }
      }
      return { master: E.master, startNote, setVolume(x) { E.master.gain.setTargetAtTime(x * 0.75, ctx.currentTime, 0.03); }, stopAll: E.stopAll };
    },
  };

  window.EnsembleAudio = {
    createVoice(ctx, opts = {}) {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 3.5; comp.attack.value = 0.008; comp.release.value = 0.15;
      comp.connect(ctx.destination);
      const E = engine(ctx, comp, (opts.volume ?? 0.7) * 0.55), { envelope, oscillators, filter } = E;
      function playNote(kind, panVal, pitch, vel, when, dur) {
        const f = mtof(pitch), now = Math.max(ctx.currentTime, when);
        const d = Math.max(0.05, dur), v = (vel / 127) * 0.32;
        let out = E.master;
        if (ctx.createStereoPanner) { out = ctx.createStereoPanner(); out.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, panVal || 0)), now); out.connect(E.master); }
        if (kind === 'violin' || kind === 'viola' || kind === 'cello') {
          const scale = kind === 'cello' ? 0.85 : 0.62;
          E.bowed(out, f, now, d, v, { cut: kind === 'cello' ? Math.min(1800, f * 4.5) : kind === 'viola' ? Math.min(2600, f * 4.8) : Math.min(3400, f * 5.2), Q: 1.6, rate: kind === 'cello' ? 4.8 : 5.4,
            att: Math.min(0.055, d * 0.25), rel: Math.min(0.12, d * 0.3 + 0.05), peak: scale, sustain: scale * 0.88, holdMin: Math.min(0.055, d * 0.25) });
        } else if (kind === 'flute') {
          oscillators(envelope(out, now, v, Math.min(0.05, d * 0.25), 0.78, null, now + d + 0.09), now, now + d + 0.11, [['sine', f], ['triangle', f * 2, 0.18]]);
        } else if (kind === 'oboe') {
          const env = envelope(out, now, v, Math.min(0.04, d * 0.2), 1.15, null, now + d + 0.08);
          const [osc] = oscillators(filter(env, 'bandpass', 1120, now, 2.4), now, now + d + 0.10, [['sawtooth', f]]);
          osc.connect(filter(env, 'bandpass', 2650, now, 3.0));
        } else {
          // Guitar / piano: plucked/hammered harmonic decay
          const piano = kind === 'piano';
          E.plucked(out, f, now, v, piano ? 'sawtooth' : 'triangle', piano ? 0.30 : 0.16, Math.min(4000, f * 6), Math.max(350, f * 1.8), Math.min(0.9, d + 0.4), 0.85, piano ? Math.max(0.45, d + 0.35) : Math.max(0.35, d + 0.25));
        }
      }
      return {
        master: E.master,
        startNote(song, note, when, speed) { const pt = song.parts[note[4]]; if (pt) playNote(pt.kind, pt.pan, note[2], note[3], when, note[1] / (speed || 1)); },
        setVolume(x) { E.master.gain.setTargetAtTime(x * 0.55, ctx.currentTime, 0.03); },
        stopAll: E.stopAll,
      };
    },
  };
})();
