'use strict';
/* Test runner.
 *   node tests/run.cjs              every Node test, in parallel (one per CPU)
 *   node tests/run.cjs --browser    the browser tests, up to four at a time
 *   node tests/run.cjs name ...     only these (with or without "-test.cjs")
 * Each test's JSON output is written under docs/verification/. */
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process');
const root = path.join(__dirname, '..'), verification = path.join(root, 'docs', 'verification');
// Reports that tools/pack-v8.py and the feature notes read; the rest go to <name>-verification.json.
const REPORTS = {
  'string-score-beams': 'string-notation-grips/beams.json', 'guitar-chord-grip': 'string-notation-grips/grips.json',
  repertoire: 'repertoire/music.json', 'camera-gestures': 'mobile-camera/gestures.json', 'cinematic-camera': 'cinematic/camera.json',
  verify: 'verification.json',
  'guitar-fingering-hand': 'guitar-finger-clearance/fingering.json', 'guitar-finger-clearance': 'guitar-finger-clearance/clearance.json',
  'guitar-hand': 'guitar-hands/verification.json', 'guitar-geometry': 'guitar-hands/geometry.json', 'guitar-skin': 'guitar-hands/skin.json',
  'guitar-continuity': 'guitar-hands/continuity.json',
  'violin-expression': 'string-player-proportions/motion.json', 'string-player-proportions': 'string-player-proportions/dimensions.json',
  'url-selection-browser': 'url-selection/browser.json', 'repertoire-browser': 'repertoire/browser.json',
};
// Needs the network (recordings from their publishers), so only runs when named.
const NETWORK = new Set(['sample-bank-browser']);
const args = process.argv.slice(2), browser = args.includes('--browser'), names = args.filter(a => !a.startsWith('--')).map(a => path.basename(a).replace(/(-test)?\.cjs$/, ''));
const isBrowser = name => /(-browser|^playback-soak)$/.test(name);
const all = fs.readdirSync(__dirname).filter(f => f.endsWith('-test.cjs')).map(f => f.slice(0, -'-test.cjs'.length));
const chosen = names.length
  ? names.map(n => browser && all.includes(n + '-browser') ? n + '-browser' : n === 'verify' || all.includes(n) ? n : (console.error('No such test: ' + n), process.exit(1)))
  : browser ? all.filter(n => isBrowser(n) && !NETWORK.has(n)) : ['verify', ...all.filter(n => !isBrowser(n))];
const file = name => path.join(__dirname, name === 'verify' ? 'verify.cjs' : name + '-test.cjs');

function run(name) {
  return new Promise(resolve => {
    const started = Date.now(), out = [], err = [];
    const child = spawn(process.execPath, [file(name)], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', d => out.push(d)); child.stderr.on('data', d => err.push(d));
    child.on('close', (code, signal) => {
      const ok = code === 0, seconds = ((Date.now() - started) / 1000).toFixed(1);
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} (${seconds} s)`);
      const stdout = Buffer.concat(out);
      if (ok && stdout.length) {
        const report = path.join(verification, REPORTS[name] || name + '-verification.json');
        fs.mkdirSync(path.dirname(report), { recursive: true }); fs.writeFileSync(report, stdout);
      }
      resolve(ok ? null : { name, text: `${signal ? 'signal ' + signal : 'exit ' + code}\n${Buffer.concat(err).toString().slice(-4000) || stdout.toString().slice(-4000)}` });
    });
  });
}

(async () => {
  // Browser tests play in real time and each keeps a few CPUs busy with software rendering.
  const cpus = os.availableParallelism?.() || os.cpus().length, workers = browser ? Math.max(1, Math.min(4, Math.floor(cpus / 4))) : cpus;
  // The longest first, so that none of them is left running alone at the end.
  const LONG = ['ensemble', 'violin-left-hand', 'guitar-skin', 'verify', 'players-motion', 'string-player-browser', 'playback-soak', 'app-browser', 'piano-hand-browser', 'guitar-hand-browser'];
  const rank = n => (LONG.indexOf(n) + 1) || LONG.length + 1, queue = [...chosen].sort((a, b) => rank(a) - rank(b)), failures = [];
  await Promise.all(Array.from({ length: workers }, async () => { while (queue.length) { const f = await run(queue.shift()); if (f) failures.push(f); } }));
  for (const f of failures) console.log(`\n--- ${f.name}: ${f.text}`);
  console.log(`\n${chosen.length - failures.length}/${chosen.length} passed`);
  process.exitCode = failures.length ? 1 : 0;
})();
