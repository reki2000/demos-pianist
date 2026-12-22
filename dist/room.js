'use strict';
/* The shared room (window.Room): every instrument plays into Room.create(ctx).input.
 *
 * direct sound + pre-delay -> convolver -> wet level -> limiter -> output.
 * The impulse response is synthesized from the venue's acoustic preset: a few
 * early reflections, then exponentially decaying noise whose treble dies first.
 * Loading a venue swaps the convolver under a short fade. */
window.Room = (() => {
  function impulse(ctx, { seconds, tone }) {
    const sr = ctx.sampleRate, n = Math.round(sr * seconds), b = ctx.createBuffer(2, n, sr);
    let seed = 0x2545f491;
    const rand = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 2147483648 - 1; };
    let energy = 0;
    const early = [0.011, 0.017, 0.023, 0.031, 0.041, 0.053];
    for (let ch = 0; ch < 2; ch++) {
      const a = b.getChannelData(ch); let low = 0, high = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr, x = t / seconds;
        const cut = Math.min(0.95, tone / sr * 6.283 * (0.95 * Math.exp(-2.6 * x) + 0.08)); // treble decays faster
        low += cut * (rand() - low); high += 0.02 * (low - high); // remove rumble
        a[i] = (low - high) * Math.exp(-6.908 * x) * Math.min(1, t / 0.030) * (1 - x);
      }
      early.forEach((t, k) => { const i = Math.round((t * (1 + 0.13 * seconds) + ch * 0.0017 * (k % 3)) * sr); if (i < n) a[i] += (k % 2 ? -1 : 1) * 0.42 * Math.pow(0.80, k); });
      for (let i = 0; i < n; i++) energy += a[i] * a[i];
    }
    const g = 1 / Math.sqrt(energy / 2 || 1);
    for (let ch = 0; ch < 2; ch++) { const a = b.getChannelData(ch); for (let i = 0; i < n; i++) a[i] *= g; }
    return b;
  }
  function create(ctx, destination = ctx.destination) {
    const input = ctx.createGain(), pre = ctx.createDelay(0.1), wet = ctx.createGain(), limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3; limiter.knee.value = 3; limiter.ratio.value = 12; limiter.attack.value = 0.003; limiter.release.value = 0.14;
    input.connect(limiter); input.connect(pre); wet.connect(limiter); limiter.connect(destination); wet.gain.value = 0;
    const cache = new Map(); let convolver = null, current = null, timer = 0;
    function setVenue(id, preset) {
      if (id === current) return;
      current = id; clearTimeout(timer);
      if (!cache.has(id)) cache.set(id, impulse(ctx, preset));
      const swap = () => {
        if (convolver) { pre.disconnect(); convolver.disconnect(); }
        convolver = ctx.createConvolver(); convolver.normalize = false; convolver.buffer = cache.get(id);
        pre.delayTime.value = preset.predelay; pre.connect(convolver); convolver.connect(wet);
        wet.gain.setTargetAtTime(preset.wet, ctx.currentTime, 0.05);
      };
      if (!convolver) swap(); else { wet.gain.setTargetAtTime(0, ctx.currentTime, 0.03); timer = setTimeout(swap, 140); }
    }
    return { input, setVenue, get venue() { return current; } };
  }
  return { create, impulse };
})();
