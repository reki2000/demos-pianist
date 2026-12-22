'use strict';
// Real-browser, real-network check of the recorded instruments (not part of CI:
// it depends on jsDelivr / raw.githubusercontent.com being reachable).
//  1. For every catalog kind, prepare a short phrase in an OfflineAudioContext,
//     render it and check: zones decode (WAV Range prefixes, float WAV, FLAC,
//     AAC), the output is audible, nothing clips, and the rendered pitch of a
//     sustained note matches the request.
//  2. Drive the page itself: ?instrument=violin / jazzquartet, press play, wait
//     for the recordings, and confirm notes are sounding from the sampler.
// Usage: node tests/sample-bank-browser-test.cjs [outDir]  (CHROME=... for a browser;
// with outDir, each kind's render is also written as a WAV for listening.)
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { withBrowser } = require('./test-support.cjs');
const outDir = process.argv[2];

withBrowser({ chrome: process.env.CHROME || null, args: ['--autoplay-policy=no-user-gesture-required'] }, async ({ browser, url }) => {
  const page = await browser.newPage();
  page.on('pageerror', e => console.error('pageerror', e));
  await page.goto(url + 'index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => window.SampleBank && window.SAMPLE_CATALOG);
  const kinds = await page.evaluate(() => Object.keys(window.SampleBank._kinds()));
  if (outDir) await page.evaluate(() => { window.__wantWav = true; });
  const report = { kinds: {}, page: {} };
  for (const kind of kinds) {
    const r = await page.evaluate(async kind => {
      const SB = window.SampleBank, K = SB._kinds()[kind];
      const drum = kind.startsWith('drums:'), midi = drum ? +kind.slice(6) : null;
      const roots = drum ? [] : K.layers.flat().map(z => z.r).sort((a, b) => a - b);
      const mid = drum ? midi : Math.round(roots[Math.floor(roots.length / 2)]);
      const notes = drum ? [[0, 0.4, midi, 70], [0.6, 0.4, midi, 120]]
        : [[0, 1.2, mid, 100], [1.4, 0.3, mid + 2, 60], [1.8, 0.3, mid - 3, 115], [2.3, 0.6, mid + 4, 85]];
      const base = drum ? 'drums' : kind;
      const ctx = new OfflineAudioContext(2, 44100 * 4, 44100);
      const t0 = performance.now();
      const prep = await SB.prepare(ctx, notes.map(n => ({ kind: base, midi: n[2], vel: n[3] })), { timeoutMs: 60000 });
      const loadMs = Math.round(performance.now() - t0);
      const v = SB.createVoice(ctx, { volume: 0.7 });
      const played = notes.map(n => v.startNote(base, n[2], n[3], n[0], n[1]));
      const buf = await ctx.startRendering();
      const L = buf.getChannelData(0), R = buf.getChannelData(1);
      let peak = 0, sum = 0;
      for (let i = 0; i < L.length; i++) { peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); sum += L[i] * L[i]; }
      // pitch of the first (sustained) note, 0.3-0.8 s, normalized difference
      let pitch = null;
      if (!drum && !['marimba', 'timpani'].includes(kind)) {
        const seg = L.slice(Math.round(0.3 * 44100), Math.round(0.8 * 44100)), f0 = 440 * 2 ** ((mid - 69) / 12);
        let best = Infinity, bt = 0;
        for (let tau = Math.floor(44100 / f0 / 1.08); tau <= Math.ceil(44100 / f0 * 1.08); tau++) {
          let d = 0, e = 0; for (let i = 0; i + tau < seg.length; i++) { d += (seg[i] - seg[i + tau]) ** 2; e += seg[i] ** 2 + seg[i + tau] ** 2; }
          if (d / e < best) { best = d / e; bt = tau; }
        }
        pitch = { want: mid, cents: Math.round(1200 * Math.log2(44100 / bt / f0)), d: +best.toFixed(3) };
      }
      let wav = null;
      if (window.__wantWav) {
        const n = L.length, b = new DataView(new ArrayBuffer(44 + n * 4)), w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
        w(0, 'RIFF'); b.setUint32(4, 36 + n * 4, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 2, true);
        b.setUint32(24, 44100, true); b.setUint32(28, 44100 * 4, true); b.setUint16(32, 4, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, n * 4, true);
        for (let i = 0; i < n; i++) { b.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); b.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true); }
        wav = Array.from(new Uint8Array(b.buffer));
      }
      return { prep, loadMs, played, peak: +peak.toFixed(3), rmsDb: +(10 * Math.log10(sum / L.length + 1e-12)).toFixed(1), pitch, wav };
    }, kind).catch(e => ({ error: String(e) }));
    if (r.wav && outDir) { fs.mkdirSync(outDir, { recursive: true }); fs.writeFileSync(path.join(outDir, kind.replace(':', '-') + '.wav'), Buffer.from(r.wav)); }
    delete r.wav;
    const problems = [];
    if (r.error) problems.push(r.error);
    else {
      if (r.prep.failed || r.prep.loaded !== r.prep.total) problems.push('load ' + JSON.stringify(r.prep));
      if (!r.played.every(Boolean)) problems.push('not played ' + r.played);
      if (r.peak < 0.01) problems.push('silent');
      if (r.peak >= 0.99) problems.push('clips');
      if (r.pitch && r.pitch.d < 0.3 && Math.abs(r.pitch.cents) > 35) problems.push('pitch ' + r.pitch.cents + ' cents');
    }
    report.kinds[kind] = { ...r, problems };
    console.error(kind.padEnd(10), problems.length ? 'FAIL ' + problems.join('; ') : 'ok', r.loadMs + 'ms', 'peak', r.peak, 'rms', r.rmsDb, r.pitch ? 'pitch ' + r.pitch.cents + 'c' : '');
  }

  // The page itself: play two instruments through the shell.
  // Solo viola pieces are loaded on demand (not in a songs file the
  // Node test loads): check their coverage here.
  await page.evaluate(() => window.Loader.need('viola'));
  report.violaCoverage = await page.evaluate(() => {
    const SB = window.SampleBank, K = SB._kinds().viola; let max = 0, notes = 0;
    for (const s of window.VIOLA_INSTRUMENT.songs) for (const n of s.notes) { const z = SB._zonesFor(K, n[2], n[3])[0]; max = Math.max(max, Math.abs(n[2] - z.r)); notes++; }
    return { notes, maxShift: +max.toFixed(2) };
  });
  console.error('viola coverage', report.violaCoverage);
  const pageProblems = [];
  if (!(report.violaCoverage.notes > 0 && report.violaCoverage.maxShift <= 5)) pageProblems.push('viola coverage');
  for (const inst of ['violin', 'viola', 'jazzquartet']) {
    const p = await browser.newPage(), errors = [];
    p.on('pageerror', e => { errors.push(String(e)); console.error('pageerror', e); });
    await p.goto(url + 'index.html?instrument=' + inst, { waitUntil: 'load' });
    await p.waitForFunction(() => !document.getElementById('play').disabled, null, { timeout: 60000 }).catch(() => {});
    await p.click('#play');
    const t0 = Date.now();
    await p.waitForFunction(() => window.__multiDebug && window.__multiDebug.playing, null, { timeout: 90000 });
    await p.waitForTimeout(3000); // recordings that arrive later must not bring the start button back
    assert(await p.evaluate(() => document.getElementById('start').classList.contains('hidden')), 'Start button stays while recordings load');
    const loadMs = Date.now() - t0;
    await p.waitForTimeout(3000);
    const st = await p.evaluate(() => ({ dbg: window.__multiDebug, notes: document.getElementById('notes').textContent }));
    report.page[inst] = { loadMs, time: st.dbg.time, notes: st.notes, recordedNotes: st.dbg.recordedNotes, errors };
    console.error('page', inst, 'started after', loadMs, 'ms; t=', st.dbg.time.toFixed(2), 'recorded notes', st.dbg.recordedNotes, st.notes);
    if (!(st.dbg.recordedNotes > 0)) pageProblems.push(inst + ': no recorded notes sounded');
    if (errors.length) pageProblems.push(inst + ': page errors');
    await p.close();
  }
  // Solo piano (app.js + audio.js) through the same loader: press start, wait
  // for playback, and check that the notes so far were played from recordings.
  {
    const p = await browser.newPage(), errors = [];
    p.on('pageerror', e => { errors.push(String(e)); console.error('pageerror', e); });
    await p.goto(url + 'index.html', { waitUntil: 'load' });
    await p.waitForFunction(() => !document.getElementById('startButton').disabled, null, { timeout: 60000 });
    const t0 = Date.now();
    await p.click('#startButton');
    await p.waitForFunction(() => window.recital && window.recital.getState().playing, null, { timeout: 90000 });
    const loadMs = Date.now() - t0;
    await p.waitForTimeout(4000);
    const st = await p.evaluate(() => { const a = window.recitalAudioDebug.attacks; return { attacks: a.length, recorded: a.filter(x => x.recorded).length, loaded: window.recitalAudioDebug.loadedSamples }; });
    report.page.piano = { loadMs, ...st, errors };
    console.error('page piano started after', loadMs, 'ms; attacks', st.attacks, 'recorded', st.recorded, 'zones decoded', st.loaded);
    if (!(st.attacks > 0 && st.recorded === st.attacks)) pageProblems.push('piano: notes not from recordings');
    if (errors.length) pageProblems.push('piano: page errors');
    await p.close();
  }
  const failed = Object.entries(report.kinds).filter(([, r]) => r.problems.length);
  console.log(JSON.stringify(report, null, 1));
  if (failed.length || pageProblems.length) { console.error('FAILED', failed.map(f => f[0]).concat(pageProblems).join(' ')); process.exitCode = 1; }
});
