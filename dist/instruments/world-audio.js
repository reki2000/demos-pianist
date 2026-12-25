'use strict';
/* Synthesized voices of the world collection: what sounds until a recording has arrived or
 * without a network, and always for the tabla. Registered with new-instruments-audio.js. */
(() => {
  const voice = window.NewInstrumentsAudio.registerVoice, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // Blown and bowed: a filtered wave that lasts as long as the note.
  const held = (wave, level, bright, attack, extra = []) => (N, out, f, now, d, v) => {
    const a = Math.min(attack, d * .3), end = now + d + .09, env = N.envelope(out, now, v, a, level, [now + Math.max(a + .01, d - .02), level * .88], end);
    N.oscillators(N.filter(env, 'lowpass', clamp(f * bright, 300, 9000), now, 1.1), now, end + .02, [[wave, f], ...extra.map(([w, k, g]) => [w, f * k, g])]);
  };
  // Plucked and struck: rings on after the note.
  const rung = (wave, level, bright, ring, extra = []) => (N, out, f, now, d, v) => {
    const end = now + clamp(ring * Math.sqrt(300 / f), .25, 4), env = N.envelope(out, now, v, .004, level, null, end), lp = N.filter(env, 'lowpass', clamp(f * bright, 500, 10000), now, .9);
    lp.frequency.exponentialRampToValueAtTime(clamp(f * 2, 250, 4000), now + (end - now) * .5);
    N.oscillators(lp, now, end + .02, [[wave, f], ...extra.map(([w, k, g]) => [w, f * k, g])]);
  };
  // A skin: a tone that falls a little, and the noise of the hand or stick.
  const skin = (N, out, now, v, f, ring, tone, noise, centre) => {
    const env = N.envelope(out, now, v, .003, tone, null, now + ring), [o] = N.oscillators(env, now, now + ring + .02, [['sine', f * 1.18], ['sine', f * 1.6, .25]]);
    o.frequency.exponentialRampToValueAtTime(f, now + .06);
    if (noise && N.ctx.createBufferSource) N.noise(N.filter(N.envelope(out, now, v * noise, .002, .9, null, now + .05), 'bandpass', centre, now, 1.2), now, now + .06);
  };
  const TABLA = { 36: [78, .55, 1.2, .1, 300], 38: [95, .12, .5, .8, 500], 60: [262, .9, .8, .25, 1800], 62: [294, .6, .8, .3, 2200], 64: [330, .10, .35, 1, 1500], 66: [392, .28, .6, .6, 2600] };
  const near = (table, p) => table[Object.keys(table).reduce((a, b) => Math.abs(b - p) < Math.abs(a - p) ? b : a)];
  voice('tabla', (N, out, f, now, d, v, note) => { const [hz, ring, tone, noise, c] = near(TABLA, note?.[2] ?? 60); skin(N, out, now, v, hz, ring, tone, noise, c); });
  voice('djembe', (N, out, f, now, d, v, note) => { const p = note?.[2] ?? 41; if (p < 39) skin(N, out, now, v, 72, .40, 1.3, .15, 300); else if (p < 45) skin(N, out, now, v, 210, .22, .8, .4, 900); else skin(N, out, now, v, 330, .12, .5, 1, 2600); });
  voice('taiko', (N, out, f, now, d, v, note) => { const p = note?.[2] ?? 40; if (p >= 50) skin(N, out, now, v, 700, .06, .4, 1, 2400); else skin(N, out, now, v, 55 + (p - 36) * 9, .7, 1.4, .3, 500); });
  const flute = held('sine', .85, 6, .05, [['triangle', 2, .16]]), reed = held('sawtooth', .45, 5, .03), bow = held('sawtooth', .5, 5, .05), pluck = rung('triangle', .8, 8, 1.4, [['sine', 2, .25]]), wire = rung('sawtooth', .42, 7, 1.6), bell = rung('sine', 1, 9, 1.8, [['sine', 4, .18]]);
  for (const k of ['piccolo', 'recorder', 'tinwhistle', 'shakuhachi', 'bansuri', 'dizi', 'panflute', 'quena']) voice(k, flute);
  for (const k of ['duduk', 'bagpipe', 'harmonica', 'accordion', 'alphorn', 'didgeridoo']) voice(k, reed);
  for (const k of ['gamba', 'erhu', 'morinkhuur']) voice(k, bow);
  for (const k of ['ukulele', 'lute', 'oud', 'koto', 'guzheng', 'gayageum', 'kora', 'charango', 'steelguitar']) voice(k, pluck);
  for (const k of ['mandolin', 'banjo', 'sitar', 'shamisen', 'pipa', 'balalaika', 'tanpura', 'harpsichord', 'dulcimer']) voice(k, wire);
  for (const k of ['celesta', 'vibraphone', 'steelpan', 'balafon', 'kalimba']) voice(k, bell);
  voice('organ', held('triangle', .5, 9, .03, [['sine', 2, .4], ['sine', 4, .2]]));
})();
