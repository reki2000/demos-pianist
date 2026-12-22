'use strict';
/* Synthesized voices for the fusion band (window.FusionAudio): the fallback for
 * the recorded eguitar / ebass / epiano kinds, and the synth lead and pad,
 * which are synthesizers on stage too.
 *
 *   const v = FusionAudio.create(ctx, destination);
 *   v.start(kind, midi, velocity, when, duration, { pan, gain });
 *   v.stopAll(); v.setVolume(x); v.stats.liveNotes
 *
 * kinds: 'eguitar', 'ebass' (fingers) and its 'slap', 'pop' and 'dead' notes, 'epiano', 'lead', 'pad'. Every node of a note is
 * disconnected when its last source ends. */
window.FusionAudio = (() => {
  const KINDS = ['eguitar', 'ebass', 'slap', 'pop', 'dead', 'epiano', 'lead', 'pad'];
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function driveCurve(amount, n = 1024) {
    const a = new Float32Array(n);
    for (let i = 0; i < n; i++) a[i] = Math.tanh((i / (n - 1) * 2 - 1) * amount) / Math.tanh(amount);
    return a;
  }

  function create(ctx, destination, { volume = 0.7 } = {}) {
    const master = ctx.createGain(); master.gain.value = volume * 0.55;
    master.connect(destination || ctx.destination);
    const live = new Set(), curve = driveCurve(2.2);

    function start(kind, midi, velocity, when, duration, { pan = 0, gain = 1 } = {}) {
      if (!KINDS.includes(kind)) return false;
      const now = Math.max(ctx.currentTime, when), d = Math.max(0.05, duration), f = mtof(midi);
      const v = (velocity / 127) * 0.32 * gain;
      const nodes = [], sources = [];
      let pending = 0;
      const own = n => { nodes.push(n); return n; };
      const note = { nodes, sources, env: own(ctx.createGain()), start: now };
      let out = master;
      if (pan && ctx.createStereoPanner) { out = own(ctx.createStereoPanner()); out.pan.setValueAtTime(clamp(pan, -0.85, 0.85), now); out.connect(master); }
      const env = note.env;
      env.gain.value = 0;
      const gainNode = (value, to) => { const g = own(ctx.createGain()); g.gain.value = value; g.connect(to); return g; };
      const filter = (type, freq, q, to) => { const n = own(ctx.createBiquadFilter()); n.type = type; n.frequency.value = freq; n.Q.value = q; n.connect(to); return n; };
      const osc = (type, freq, to, stopAt, detune = 0) => {
        const o = own(ctx.createOscillator()); o.type = type; o.frequency.setValueAtTime(freq, now);
        if (detune) o.detune.value = detune;
        o.connect(to); o.start(now); o.stop(stopAt); sources.push(o); pending++;
        o.onended = () => { if (--pending <= 0) finish(note); };
        return o;
      };
      // attack to the peak, decay towards `sustain`, release from the note's end
      const shape = (peak, attack, decayTc, sustain, release) => {
        const g = env.gain, off = now + d;
        g.setValueAtTime(0, now);
        g.linearRampToValueAtTime(peak, now + attack);
        if (decayTc) g.setTargetAtTime(peak * sustain, now + attack, decayTc);
        g.setTargetAtTime(0, Math.max(off, now + attack), release / 4);
        return Math.max(off, now + attack) + release * 2;
      };

      if (kind === 'eguitar') {
        // saws into soft drive and a cabinet lowpass, with one short echo
        const stop = shape(v * 0.55, 0.004, 0.55, 0.2, 0.09);
        const cab = filter('lowpass', 4500, 0.7, out);
        env.connect(cab);
        const echo = own(ctx.createDelay(0.5)); echo.delayTime.value = 0.23; echo.connect(gainNode(0.16, out)); cab.connect(echo);
        const chorus = own(ctx.createDelay(0.05)); chorus.delayTime.value = 0.014; chorus.connect(gainNode(0.35, out)); cab.connect(chorus);
        const lfo = own(ctx.createOscillator()), depth = gainNode(0.0018, chorus.delayTime);
        lfo.frequency.value = 0.8; lfo.connect(depth); lfo.start(now); lfo.stop(stop + 0.3); sources.push(lfo); pending++;
        lfo.onended = () => { if (--pending <= 0) finish(note); };
        const drive = own(ctx.createWaveShaper()); drive.curve = curve; drive.connect(env);
        const tone = filter('lowpass', Math.min(6000, f * 9), 1, drive);
        tone.frequency.setTargetAtTime(Math.max(700, f * 2.5), now, 0.18);
        osc('sawtooth', f, gainNode(0.6, tone), stop);
        osc('square', f, gainNode(0.18, tone), stop, 5);
      } else if (kind === 'ebass') {
        const stop = shape(v * 1.15, 0.006, 0.4, 0.45, 0.08);
        env.connect(out);
        const tone = filter('lowpass', Math.min(2600, f * 14), 1.2, env);
        tone.frequency.setTargetAtTime(Math.max(220, f * 4), now, 0.09);
        osc('sawtooth', f, gainNode(0.45, tone), stop);
        osc('sine', f, gainNode(0.8, env), stop);
      } else if (kind === 'slap' || kind === 'pop' || kind === 'dead') {
        // a bright, quickly darkening string and the knock of the thumb or of the string on the frets
        const dead = kind === 'dead', pop = kind === 'pop', stop = shape(v * (dead ? 0.7 : 1.1), 0.002, dead ? 0.03 : 0.3, dead ? 0.02 : 0.35, 0.06);
        env.connect(out);
        const tone = filter('lowpass', dead ? 900 : Math.min(9000, f * (pop ? 60 : 45)), 1.4, env);
        tone.frequency.setTargetAtTime(Math.max(pop ? 700 : 350, f * 6), now + 0.01, 0.07);
        osc('sawtooth', f, gainNode(dead ? 0.15 : 0.5, tone), stop);
        if (!dead) osc('sine', f, gainNode(pop ? 0.35 : 0.75, env), stop);
        const knock = own(ctx.createGain()); knock.gain.setValueAtTime(pop ? 0.35 : 0.6, now); knock.gain.setTargetAtTime(0, now + 0.004, 0.012); knock.connect(env);
        const thump = osc('triangle', pop ? 1900 : 420, knock, stop); thump.frequency.setTargetAtTime(pop ? 900 : 110, now, 0.012);
      } else if (kind === 'epiano') {
        // 1:1 FM body and a fast-decaying 1:14 tine
        const stop = shape(v, 0.005, 0.8, 0.25, 0.18);
        env.connect(out);
        const car = osc('sine', f, env, stop);
        const body = gainNode(f * 1.1 * (velocity / 127), car.frequency);
        body.gain.setTargetAtTime(f * 0.25, now, 0.4);
        osc('sine', f, body, stop);
        const tine = own(ctx.createGain()); tine.gain.value = 0.16 * (velocity / 127); tine.connect(env);
        tine.gain.setTargetAtTime(0, now, 0.05);
        osc('sine', Math.min(f * 14, 12000), tine, stop);
      } else if (kind === 'lead') {
        const stop = shape(v * 0.5, 0.012, 0.3, 0.75, 0.1);
        env.connect(out);
        const tone = filter('lowpass', Math.min(9000, f * 8), 2, env);
        tone.frequency.setTargetAtTime(Math.min(5000, Math.max(900, f * 3.5)), now, 0.22);
        const a = osc('sawtooth', f, tone, stop, -7), b = osc('sawtooth', f, tone, stop, 7);
        const vib = own(ctx.createGain()); vib.gain.setValueAtTime(0, now); vib.gain.setTargetAtTime(14, now + 0.25, 0.15);
        vib.connect(a.detune); vib.connect(b.detune);
        osc('sine', 5.6, vib, stop);
      } else { // pad
        const stop = shape(v * 0.3, Math.min(0.35, d * 0.4), 0, 1, 0.5);
        env.connect(out);
        const tone = filter('lowpass', Math.min(3200, f * 4), 0.5, env);
        osc('sawtooth', f, tone, stop, -9); osc('sawtooth', f, tone, stop, 9);
        osc('triangle', f, gainNode(0.6, env), stop);
      }
      live.add(note);
      return true;
    }

    function finish(note) {
      if (!live.delete(note)) return;
      for (const n of note.nodes) { try { n.disconnect(); } catch {} }
    }

    function stopAll() {
      const now = ctx.currentTime;
      for (const note of [...live]) {
        const g = note.env.gain;
        try {
          g.cancelScheduledValues(now);
          if (note.start > now) g.setValueAtTime(0, now); else g.setTargetAtTime(0, now, 0.008);
        } catch {}
        for (const s of note.sources) { try { s.stop(note.start > now ? now : now + 0.04); } catch {} }
      }
    }

    return {
      master, start, stopAll,
      setVolume(x) { master.gain.setTargetAtTime(x * 0.55, ctx.currentTime, 0.03); },
      get stats() { return { liveNotes: live.size }; },
    };
  }

  return { create, KINDS };
})();
