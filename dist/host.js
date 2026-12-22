'use strict';
/* The performance host (window.Host): one audio context, one output clock, one
 * transport implementation, one frame loop and one set of page controls for
 * every instrument.
 *
 * An engine (app.js: piano; instruments/shell.js: everything else) owns its songs,
 * poses and drawing, and registers here:
 *   transport            created with Host.transport(player)
 *   frame(now, dt)       draw one frame; returns false when nothing changed
 *   songs(), select(id)  its repertoire
 *   info()               { instrument, label, song, performer, detail, hint, cameras }
 *   scoreTime(canvas,x)  song time under a click on the score
 *   parts?()             ensemble members, for the mixer and the per-player cameras */
window.Host = (() => {
  const $ = id => document.getElementById(id), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const fmt = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  const lowerBound = (arr, t) => { let a = 0, b = arr.length; while (a < b) { const m = (a + b) >> 1; if (arr[m][0] < t) a = m + 1; else b = m; } return a; };
  const listeners = new Set();
  const emit = what => { for (const f of listeners) f(what); };

  // ---- Settings kept between visits --------------------------------------
  const KEY = 'recital-settings';
  let stored = {};
  try { stored = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* private mode */ }
  const settings = { volume: 0.7, speed: 1, venue: 'auto', autoplay: false, favourites: [], ...stored };
  if (!(settings.volume >= 0 && settings.volume <= 1)) settings.volume = 0.7;
  if (![0.5, 0.75, 1, 1.25].includes(settings.speed)) settings.speed = 1;
  if (!Array.isArray(settings.favourites)) settings.favourites = [];
  function save(changes) { Object.assign(settings, changes); try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private mode */ } }

  // ---- Audio --------------------------------------------------------------
  // Playback needs steady audio buffers; poses follow the output clock.
  let ctx = null, room = null, sleep = 0, venue = 'hall';
  async function audio() {
    clearTimeout(sleep);
    if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 44100, latencyHint: 'playback' }); room = window.Room.create(ctx); }
    room.setVenue(venue, window.Venue.get(venue).room);
    await ctx.resume();
    return ctx;
  }
  // Let the reverb ring out, then release the audio device.
  function rest() { clearTimeout(sleep); sleep = setTimeout(() => { if (ctx && !active?.transport.playing && !active?.transport.loading) ctx.suspend().catch(() => {}); }, 4000); }
  function setVenue(id) { if (id === venue) return; venue = id; room?.setVenue(id, window.Venue.get(id).room); }

  // The heard position is the audio clock minus the output latency. On slow
  // tablets the timestamp APIs jitter by tens of milliseconds per call (and
  // sometimes drop out to a differently-biased fallback or wander), which made
  // the rendered position vibrate. So the latency is estimated from those
  // readings but tracked like a PLL: fast acquisition for the first two seconds,
  // then a slow time constant and a hard cap of 25 ms/s on how fast the estimate
  // may move, because a device's true output latency is constant unless the
  // audio route changes.
  let latencyEst = null, latencyStamp = 0;
  function heard(anchor) {
    if (!ctx) return 0;
    const now = performance.now() / 1000; let est = null;
    if (ctx.getOutputTimestamp) { const s = ctx.getOutputTimestamp(); if (s && s.performanceTime > 0) { const h = s.contextTime + (now - s.performanceTime / 1000); if (Number.isFinite(h)) est = clamp(ctx.currentTime - h, 0, 0.5); } }
    // A dropped timestamp keeps the previous estimate; the plain latency
    // properties only bootstrap, so the two biases never alternate per frame.
    if (est === null && latencyEst === null) est = clamp(ctx.outputLatency || ctx.baseLatency || 0, 0, 0.5);
    if (est !== null) {
      if (latencyEst === null) latencyEst = est;
      else { const dt = Math.min(0.25, Math.max(0, now - latencyStamp)), step = (est - latencyEst) * (1 - Math.exp(-dt / (ctx.currentTime - anchor < 2 ? 0.6 : 3.5))); latencyEst += clamp(step, -0.025 * dt, 0.025 * dt); }
      latencyStamp = now;
    }
    return ctx.currentTime - (latencyEst || 0);
  }

  /* player: prepare(ctx, song, from, speed, status) loads what is needed to start;
   * begin(song, startPos, anchor, speed)? ; note(song, i, when, speed) ; tick()? ;
   * hush() ; volume(v) ; latency? (seconds added by the engine's own processing). */
  function transport(player) {
    let song = null, position = 0, playing = false, loading = false, status = '', token = 0, anchor = 0, startPos = 0, next = 0, timer = 0, shown = 0;
    function time() {
      if (!playing) return position;
      // Estimator noise can stall the shown position, never reverse it.
      let t = clamp(startPos + (heard(anchor) - anchor - (player.latency || 0)) * settings.speed, 0, song.duration);
      if (t < shown && shown - t < 1) t = shown; else shown = t;
      return t;
    }
    function schedule() {
      if (!playing) return;
      next = window.PianoAudio.scheduleAhead(ctx, song.notes, next, startPos, anchor, settings.speed, (i, when) => player.note(song, i, when, settings.speed));
      player.tick?.();
      if (time() >= song.duration) { pause(); position = song.duration; emit('ended'); }
    }
    async function play() {
      if (!song || playing || loading) return;
      // Pending from here on: pause/seek/select bump the token and every await
      // re-checks it, so a cancelled start never plays later.
      const mine = ++token, piece = song, stale = () => mine !== token || song !== piece;
      loading = true; status = 'Starting…'; emit('state');
      try {
        const c = await audio(); if (stale()) return;
        player.volume(settings.volume, c);
        await player.prepare(c, piece, position >= piece.duration - 0.1 ? 0 : position, settings.speed, s => { if (!stale() && loading) { status = s; emit('status'); } });
        if (stale()) return;
        if (position >= piece.duration - 0.1) position = 0;
        startPos = shown = position; anchor = c.currentTime + 0.08; next = lowerBound(piece.notes, position);
        player.begin?.(piece, startPos, anchor, settings.speed);
        playing = true; loading = false; status = ''; timer = setInterval(schedule, 25); schedule(); emit('state');
      } catch (e) {
        if (stale()) return;
        loading = false; status = e.message || String(e); console.error(e); emit('state');
      }
    }
    function pause() {
      const was = playing || loading;
      if (playing) position = time();
      token++; playing = loading = false; status = ''; clearInterval(timer);
      if (was) { player.hush(); rest(); emit('state'); }
    }
    function seek(t) { const resume = playing || loading; pause(); position = clamp(t, 0, song?.duration || 0); emit('seek'); if (resume) play(); }
    function load(piece, at = 0) { const resume = playing || loading; pause(); song = piece; position = clamp(at, 0, piece.duration); emit('song'); return resume; }
    return { play, pause, seek, load, time, toggle: () => (playing || loading ? pause() : play()),
      respeed() { const resume = playing || loading, t = time(); pause(); position = t; if (resume) play(); },
      volume: v => ctx && player.volume(v, ctx),
      get song() { return song; }, get playing() { return playing; }, get loading() { return loading; }, get status() { return status; } };
  }

  // ---- Engines ------------------------------------------------------------
  const engines = {}; let active = null;
  function register(name, engine) { engines[name] = engine; }
  function activate(name) { if (active === engines[name]) return; active?.transport.pause(); active?.leave?.(); active = engines[name]; active.enter?.(); emit('engine'); }

  // ---- Camera -------------------------------------------------------------
  const camera = { mode: 'auto', manual: null, last: null, focus: null, min: 0.15, max: 25 };
  function setCamera(mode, focus = null) { gestures?.cancel(); camera.mode = mode; camera.focus = focus; camera.manual = null; dirty = true; emit('camera'); }
  let gestures = null;

  // ---- Frames -------------------------------------------------------------
  let renderer = null, dirty = true, failed = null, lastDraw = 0;
  function getRenderer() { return renderer || (renderer = window.RecitalGL.create($('scene'))); }
  function frame(now) {
    requestAnimationFrame(frame);
    if (!active || failed || document.hidden) return;
    const R = getRenderer(), playing = active.transport.playing;
    if (!dirty && !R.due(now)) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastDraw) / 1000)); lastDraw = now; dirty = false;
    if (active.frame(now, dt) === false) return;
    R.end(); if (playing) R.pace(now); emit('frame');
  }
  function start() {
    $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); active?.transport.pause(); failed = 'Rendering was interrupted. Please reload the page.'; emit('state'); });
    try { getRenderer(); } catch (e) { failed = e.message; emit('state'); return; }
    gestures = window.CameraGestures.bind($('scene'), { enabled: () => !!active, isOrbit: () => camera.mode === 'orbit', camera: () => camera.mode === 'orbit' && camera.manual || camera.last,
      get minDistance() { return camera.min; }, get maxDistance() { return camera.max; }, change: c => { camera.manual = c; dirty = true; if (camera.mode !== 'orbit') { camera.mode = 'orbit'; emit('camera'); } } });
    requestAnimationFrame(frame);
  }
  return { $, clamp, fmt, lowerBound, settings, save, transport, register, activate, engines, start, camera, setCamera, setVenue, emit, audio,
    on: f => { listeners.add(f); return () => listeners.delete(f); }, touch: () => { dirty = true; },
    get active() { return active; }, get ctx() { return ctx; }, get room() { return room; }, get renderer() { return getRenderer(); }, get failed() { return failed; }, get venue() { return venue; } };
})();
