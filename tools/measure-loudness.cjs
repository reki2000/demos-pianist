'use strict';
/* Measures each instrument's loudness in a real browser and writes the trims to
 * dist/loudness.js. K-weighted, 10 LU gated mean of the dry signal over several
 * places in every piece. Needs Playwright, and the network for the recordings.
 *   node tools/measure-loudness.cjs [instrument ...] [--dry] */
const fs = require('node:fs'), path = require('node:path'), { withBrowser } = require('../tests/test-support.cjs');
const only = process.argv.slice(2).filter(a => !a.startsWith('--')), TARGET = -23, file = path.join(__dirname, '..', 'dist/loudness.js');
withBrowser({ args: ['--autoplay-policy=no-user-gesture-required'] }, async ({ browser, url }) => {
  global.window = {}; require('../dist/loudness.js'); const table = { ...window.Loudness.TABLE };
  const run = async (id, recorded) => {
    const page = await browser.newPage({ viewport: { width: 200, height: 420 } });
    try {
      await page.addInitScript(() => localStorage.setItem('recital-settings', JSON.stringify({ volume: 0.7, venue: 'hall' })));
      await page.goto(url + 'index.html?instrument=' + id + (recorded ? '' : '&samples=off')); await page.evaluate(() => window.recitalReady);
      return await page.evaluate(async id => {
        for (const k in Loudness.TABLE) delete Loudness.TABLE[k];
        await Host.audio(); await Host.ctx.resume(); const ctx = Host.ctx, shelf = ctx.createBiquadFilter(), pass = ctx.createBiquadFilter(), k = ctx.createAnalyser();
        shelf.type = 'highshelf'; shelf.frequency.value = 1500; shelf.gain.value = 4; pass.type = 'highpass'; pass.frequency.value = 38; k.fftSize = 8192;
        Host.room.input.connect(shelf).connect(pass).connect(k); const blocks = [], d = new Float32Array(k.fftSize), dB = x => -0.691 + 10 * Math.log10(x);
        for (const song of Object.keys(Repertoire.PIECES[id]).slice(0, 6)) for (const at of [0.1, 0.45, 0.8]) {
          await multiShell.choose(id, song); const T = Host.active.transport; T.seek(T.song.duration * at); await T.play(); if (!T.playing) continue; await new Promise(r => setTimeout(r, 700));
          for (let i = 0; i < 24; i++) { k.getFloatTimeDomainData(d); blocks.push(d.reduce((s, v) => s + v * v, 0) / d.length); await new Promise(r => setTimeout(r, 180)); }
          T.pause();
        }
        const mean = a => a.reduce((s, v) => s + v, 0) / a.length, loud = blocks.filter(b => b > 1e-7), gate = dB(mean(loud)) - 10; return dB(mean(loud.filter(b => dB(b) > gate)));
      }, id);
    } finally { await page.close(); }
  };
  global.window = {}; require('../dist/loader.js'); const ids = only.length ? only : Object.keys(window.Loader.GROUPS);
  const jobs = ids.flatMap(id => [[id, 0], [id, 1]]), out = {};
  await Promise.all(Array.from({ length: 4 }, async () => { for (let j; (j = jobs.shift());) { const [id, k] = j, l = await run(id, k === 0); (out[id] ||= [])[k] = l; console.log(id, k ? 'synthesized' : 'recorded', l.toFixed(1), 'LUFS'); } }));
  if (process.argv.includes('--dry')) return;
  for (const id in out) table[id] = out[id].map(l => Number(Math.min(8, Math.max(0.12, 10 ** ((TARGET - l) / 20))).toFixed(3)));
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/\/\*TABLE\*\/[\s\S]*?\/\*END\*\//, () => '/*TABLE*/' + JSON.stringify(table).replace(/"(\w+)"/g, '$1') + '/*END*/'));
});
