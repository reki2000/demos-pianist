'use strict';
// Real-time playback regression, the only long one: the other browser tests play for about ten seconds.
// It requires Playwright + Chromium (or CHROME).
const assert = require('node:assert/strict');
const { withBrowser } = require('./test-support.cjs');
const seconds = Number(process.env.SOAK_SECONDS || 90);
assert(Number.isFinite(seconds) && seconds >= 75 && seconds <= 300);
withBrowser({ chrome: null, args: ['--autoplay-policy=no-user-gesture-required'] }, async ({ browser, url }) => {
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.addInitScript(() => {
    Object.defineProperty(window, 'PianoAudio', { configurable: true, set(api) {
      const create = api.create;
      api.create = (...args) => window.soakEngine = create(...args);
      Object.defineProperty(window, 'PianoAudio', { value: api, writable: true, configurable: true });
    } });
  });
  await page.goto(url + '?samples=off');
  await page.evaluate(() => window.recitalReady);
  await page.evaluate(() => recital.play());
  const observations = [], started = Date.now();
  while ((Date.now() - started) / 1000 < seconds) {
    await new Promise(resolve => setTimeout(resolve, 5000));
    const state = await page.evaluate(() => ({ ...recital.getState(),
      voices: soakEngine.voices.size, samples: soakEngine.buffers.size,
      attacks: soakEngine.stats.attacks.length, baseLatency: soakEngine.master.context.baseLatency,
    }));
    assert(state.playing, 'Playback stopped early');
    assert(state.voices <= 160, 'Sounding and retiring voices accumulated');
    assert.equal(state.samples, observations[0]?.samples ?? state.samples, 'Sample cache grew during one piece');
    assert(state.attacks <= 512, 'Debug history accumulated');
    observations.push(state);
  }
  assert(observations.at(-1).time >= 60, 'Did not reach the reported onset time');
  await page.evaluate(() => recital.pause());
  await page.waitForFunction(() => soakEngine.master.context.state === 'suspended');
  assert.equal(await page.evaluate(() => soakEngine.voices.size), 0);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ realTimePlayback: true, seconds, observations, pausedContextSuspended: true, auditoryCheck: false }, null, 2));
});
