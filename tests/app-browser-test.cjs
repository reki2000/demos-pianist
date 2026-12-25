'use strict';
// End-to-end check of the page: every instrument loads, draws and sounds; chooser,
// links, keyboard, cameras, mixer, score and the phone layout work.
const assert = require('node:assert/strict'), { withBrowser } = require('./test-support.cjs');
withBrowser({ args: ['--autoplay-policy=no-user-gesture-required'] }, async ({ browser, url }) => {
  const errors = [], report = { instruments: {} };
  const open = async (options, query = '') => {
    const page = await (await browser.newContext(options)).newPage();
    page.on('pageerror', e => errors.push(String(e)));
    await page.addInitScript(() => {
      window.tap = []; const connect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (to, ...rest) { const r = connect.call(this, to, ...rest); if (to instanceof AudioDestinationNode) { const a = this.context.createAnalyser(); a.fftSize = 8192; connect.call(this, a); tap.push(a); } return r; };
      window.level = () => Math.max(0, ...tap.map(a => { const d = new Float32Array(a.fftSize); a.getFloatTimeDomainData(d); return Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length); }));
    });
    await page.goto(url + 'index.html?samples=off' + query); await page.evaluate(() => window.recitalReady); return page;
  };
  const page = await open({ viewport: { width: 1280, height: 800 } }), state = () => page.evaluate(() => multiShell.getState());
  // Only the chosen instrument is downloaded.
  assert.equal(await page.evaluate(() => [...document.scripts].some(s => /violin-songs|guitar-plans|cello-poses/.test(s.src))), false, 'Unused instruments were loaded');
  const ids = await page.evaluate(() => Repertoire.INSTRUMENTS.map(i => i.id));
  for (const id of ids) {
    await page.evaluate(id => multiShell.choose(id), id);
    assert.equal((await state()).instrument, id, id + ' did not open: ' + await page.locator('#status').textContent());
    await page.evaluate(() => multiShell.play()); let peak = 0, at = 0;
    for (let i = 0; i < 40; i++) { await page.waitForTimeout(250); peak = Math.max(peak, await page.evaluate(() => level())); at = (await state()).time; if (at > 1 && peak > 0.001) break; }
    assert(at > 0.5, id + ' did not advance'); assert(peak > 0.001, id + ' is silent: ' + peak); assert(peak < 0.7, id + ' is too loud: ' + peak);
    await page.evaluate(() => multiShell.pause());
    for (const song of await page.evaluate(id => Object.keys(Repertoire.PIECES[id]), id)) {
      await page.evaluate(([id, song]) => multiShell.choose(id, song), [id, song]); await page.evaluate(() => multiShell.seek(Host.active.transport.song.duration * 0.6)); await page.waitForTimeout(120);
    }
    const s = await page.evaluate(() => ({ gl: Host.renderer.gl.getError(), ...Host.renderer.stats }));
    assert.equal(s.gl, 0, id + ' WebGL error'); assert(s.draws < 95, id + ' uses ' + s.draws + ' draw calls'); report.instruments[id] = { draws: s.draws, peak: Number(peak.toFixed(4)) };
  }
  // Ensemble: chips, tapping a player, mixer, full score.
  await page.evaluate(() => multiShell.choose('quartet')); await page.locator('#players button').nth(1).click();
  assert.deepEqual(await page.evaluate(() => [Host.camera.mode, Host.camera.focus]), ['part', 1]);
  await page.locator('[data-camera="wide"]').click(); await page.waitForFunction(() => Host.renderer.project(Shell.seatPoint(0))?.visible); await page.waitForTimeout(1500);
  const point = await page.evaluate(() => { const p = Host.renderer.project(Shell.seatPoint(0)), r = document.getElementById('scene').getBoundingClientRect(); return [r.left + p.x * r.width, r.top + p.y * r.height]; });
  await page.mouse.click(...point); assert.deepEqual(await page.evaluate(() => [Host.camera.mode, Host.camera.focus]), ['part', 0], 'Tapping a player');
  await page.locator('#mixer').click(); await page.locator('#mixerPanel button[aria-label^="Solo"]').first().click(); assert.equal(await page.evaluate(() => Host.active.parts()[0].solo), true); await page.keyboard.press('Escape');
  await page.locator('#scoreMode').click(); assert.equal(await page.evaluate(() => Host.active.scoreMode), 'full');
  // Clicking the score seeks; keys control playback.
  await page.evaluate(() => multiShell.seek(10)); await page.waitForTimeout(300); const score = await page.locator('#score').boundingBox();
  await page.mouse.click(score.x + score.width * 0.8, score.y + score.height / 2); assert((await state()).time > 11, 'Score click did not seek forward');
  await page.evaluate(() => { document.activeElement.blur(); multiShell.seek(20); }); await page.keyboard.press('ArrowRight'); assert.equal(Math.round((await state()).time), 25); await page.keyboard.press('ArrowLeft'); assert.equal(Math.round((await state()).time), 20);
  await page.keyboard.press('Space'); await page.waitForFunction(() => multiShell.getState().playing); await page.keyboard.press('Space'); assert.equal((await state()).playing, false);
  // The start button leaves with the first note; the transport bar pauses.
  await page.keyboard.press('Space'); await page.waitForFunction(() => multiShell.getState().playing);
  assert(await page.evaluate(() => document.getElementById('start').classList.contains('hidden')), 'Start button stays while playing');
  assert.equal(await page.getAttribute('#play', 'aria-label'), 'Pause'); await page.click('#play'); assert.equal((await state()).playing, false);
  // Chooser: search across instruments, play, address bar, back.
  await page.locator('#pickSong').click(); await page.locator('#search').fill('czardas'); assert.equal(await page.locator('#songs .song').count(), 1); await page.locator('#songs .song').click();
  await page.waitForFunction(() => multiShell.getState().instrument === 'violin'); assert.match(page.url(), /instrument=violin&song=czardas/); assert.equal(await page.locator('#chooser').isVisible(), false);
  await page.goBack(); await page.waitForFunction(() => multiShell.getState().instrument === 'quartet');
  // A finished piece continues when asked to.
  await page.evaluate(() => { document.getElementById('autoplay').click(); return multiShell.choose('oboe'); }); const first = (await state()).song;
  await page.evaluate(() => { multiShell.seek(Host.active.transport.song.duration - 0.3); return multiShell.play(); }); await page.waitForFunction(s => multiShell.getState().song !== s && multiShell.getState().playing, first, { timeout: 20000 });
  // Phone: one screen, no sideways scrolling, thumb-sized controls, transport at the bottom.
  for (const [width, height] of [[390, 844], [360, 640], [844, 390]]) {
    const phone = await open({ viewport: { width, height }, hasTouch: true, isMobile: true }, '&instrument=quartet');
    const box = async id => phone.locator(id).boundingBox(), t = await box('.transport'), stage = await box('.stage'), play = await box('#play');
    assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), width, 'Sideways scrolling at ' + width); assert(stage.height >= height * 0.4, 'Stage too small at ' + width + 'x' + height + ': ' + stage.height);
    if (width < height) assert(Math.abs(t.y + t.height - height) < 1.5, 'Transport is not at the bottom'); assert(play.height >= 42 && play.width >= 42);
    await phone.locator('#pickInstrument').tap(); await phone.locator('#instruments [data-instrument="flute"]').tap(); await phone.waitForFunction(() => multiShell.getState().instrument === 'flute'); await phone.locator('#songs .song').first().tap(); assert.equal(await phone.locator('#chooser').isVisible(), false);
    await phone.context().close();
  }
  assert.deepEqual(errors, []); console.log(JSON.stringify(report));
});
