'use strict';
/* Page controls: chooser, transport, cameras, players, mixer, score panel,
 * keyboard, media keys, shareable URL and programs. Everything goes through Host
 * and the active engine; window.multiShell is the script and test surface. */
(() => {
const H = window.Host, { $, fmt, settings } = H, Rep = window.Repertoire;
const icon = (() => { // 24x24 line drawings
  const P = {
    piano: 'M3 6h18v12H3zM8 6v12M12 6v12M16 6v12M6.8 6v7h2.4V6M10.8 6v7h2.4V6M14.8 6v7h2.4V6',
    violin: 'M14 10l6-6M18 2.8l3.2 3.2M13.6 10.4c2 2 1 3.200-.6 3.600-.4 3-1.400 5.200-4 6.400-3 1.200-5.600-1.400-4.400-4.400 1.200-2.600 3.400-3.600 6.400-4 .4-1.600 1.600-2.600 3.600-.600zM8 16l3-3',
    cello: 'M12 2v9M10.500 2h3M9 8.500c-1.600 1-1 3 .2 3.800-1.800 1-2.400 2.400-2.400 4 0 2.600 2 4 5.200 4s5.200-1.400 5.200-4c0-1.600-.6-3-2.400-4 1.200-.8 1.800-2.800.2-3.800-1.600-1-4.400-1-6 0zM12 20.300V23M9.500 16.500h5',
    guitar: 'M14 10l6-6M18.500 2.500l3 3M13.800 10.200c1.600 1.600.6 2.800-.4 3.800.6 2.600-.4 4.800-2.400 6-2.600 1.400-5 .6-6.400-.8s-2.200-3.800-.8-6.400c1.200-2 3.400-3 6-2.400 1-1 2.400-1.800 4-.2zM9 15m-1.800 0a1.800 1.800 0 103.600 0 1.800 1.800 0 10-3.600 0',
    harp: 'M6 21V5c0-2 2-3 3.500-1.500C12 6 15 7 19 5c0 6-4 12-9 16zM9 6v13M12 7.500v11M15 7v8',
    flute: 'M2 14L20 7l1.500 1.800L4 16zM8 12.500v-1.500M11 11.300V9.800M14 10.100V8.600M17 9V7.500',
    oboe: 'M12 2v4M11 6h2v11l2 4H9l2-4zM10 9h1M13 11h1M10 13h1M13 15h1',
    bassoon: 'M9 22V4c0-1.500 2-1.500 2 0v18zM11 8h3V3c0-1 1.500-1 1.500 0v3M14 8v13h-3M7.500 10H9M7.500 14H9',
    sax: 'M4 4h4c1 0 1.500.5 1.800 1.500l3 10.500c.6 2.600 4.700 2.200 4.700-.5V11h3v5c0 7-9.500 7.500-11 1L7 7H4M10.500 8.500h2M11.300 11.500h2',
    trumpet: 'M2 11h13c2 0 4-1.500 6-4v10c-2-2.500-4-4-6-4H2M7 7v8M10 7v8M13 7v8M6 15c0 3 8 3 8 0',
    horn: 'M12 13m-5 0a5 5 0 1010 0 5 5 0 10-10 0M12 13m-2.500 0a2.500 2.500 0 105 0 2.500 2.500 0 10-5 0M8 9L4 5M15 17.500l6 3.500-1-7.500',
    trombone: 'M2 9h16c1.500 0 2.500-1 3.500-3v9c-1-2-2-3-3.500-3M2 9v6h12v-3H6',
    tuba: 'M8 3h9c0 3-1.500 4-2 6v7c0 3-2 5-5 5s-5-2-5-5 2-4 4-4 3 1 3 3M10 9v3M13 9v4M4 9h4',
    marimba: 'M3 9h18l-3 5H6zM7 9l.8 5M11 9v5M15 9l-.6 5M7 17v4M17 17v4M8 2l3 4M16 2l-3 4',
    drums: 'M5 12h14v7H5zM5 14.500h14M12 6m-8 0a8 1.500 0 1016 0 8 1.500 0 10-16 0M12 7.500V12M8 19l-2 3M16 19l2 3',
  };
  Object.assign(P, {
    lute: 'M13.5 10.500l6-6M18 2.500l3.5 3.500M9 9.500c3-1.5 7 2.5 5.5 5.5-1 2.5-4 5.5-7 5.500S3 18.5 3 16s3.5-5.5 6-6.500zM9 15m-1.6 0a1.6 1.6 0 103.2 0 1.6 1.6 0 10-3.2 0',
    zither: 'M2 13l19-5 1 4.5-19 5zM6 12l.8 4.200M10 11l.8 4.200M14 10l.8 4.200M18 8.900l.8 4.200M5 17.500V21M20 13.500V18',
    kora: 'M12 2v12M12 17m-6 0a6 5 0 1012 0 6 5 0 10-12 0M9 12l3-7 3 7M8 9v4M16 9v4',
    pipe: 'M10.5 2h3l.5 17-2 3-2-3zM12 7h.01M12 10h.01M12 13h.01M12 16h.01',
    pan: 'M4 5v8M7 5v10M10 5v12M13 5v13M16 5v15M19 5v16M3 5h17M3 9h17',
    bag: 'M8 21l2-7c-4 0-6-2-5-4.500S11 7 14 9c2.5 1.5 1 5-4 5M12 8l1-6M14.5 8.500l3-6M6 9L3 5',
    squeeze: 'M3 5h4v14H3zM17 5h4v14h-4zM7 6l2 1.500L11 6l2 1.500L15 6l2 1.500M7 18l2-1.5 2 1.5 2-1.5 2 1.5 2-1.500M9 7.500v9M13 7.500v9',
    long: 'M3 4l14 13c1 1 2.5 1 4 .5 0 1.5-1 3-3 3.5-1.5 0-2.5-1-3.5-2L2 5zM6 5.500L4.5 7M10 9l-1.5 1.5',
    drum: 'M5 6c0-1.5 14-1.5 14 0s-14 1.5-14 0zM5 6l3 8-2 7h12l-2-7 3-8M7 11l3-3.500M17 11l-3-3.5',
    organ: 'M4 14V8M7 14V5M10 14V3M14 14V3M17 14V5M20 14V8M3 14h18v3H3zM5 17v4M19 17v4M9 20h6',
  });
  const art = { harpsichord: 'piano', celesta: 'piano', accordion: 'squeeze', gamba: 'cello', erhu: 'violin', morinkhuur: 'violin', mandolin: 'lute', ukulele: 'guitar', banjo: 'lute', oud: 'lute', sitar: 'lute', shamisen: 'lute', pipa: 'lute', balalaika: 'lute', koto: 'zither', guzheng: 'zither', gayageum: 'zither', dulcimer: 'zither', piccolo: 'flute', bansuri: 'flute', dizi: 'flute', recorder: 'pipe', tinwhistle: 'pipe', shakuhachi: 'pipe', duduk: 'pipe', panflute: 'pan', bagpipe: 'bag', harmonica: 'squeeze', didgeridoo: 'long', alphorn: 'long',
    vibraphone: 'marimba', balafon: 'marimba', kalimba: 'marimba', steelpan: 'drums', taiko: 'drum', djembe: 'drum', tabla: 'drum', viola: 'violin', bass: 'cello', clarinet: 'oboe', saxophone: 'sax', percussion: 'marimba' };
  return i => i.players > 1 ? '<svg viewBox="0 0 24 24">' + Array.from({ length: Math.min(5, i.players) }, (_, k, n = Math.min(5, i.players)) => { const a = Math.PI * (k + 0.5) / n, x = 12 - 8 * Math.cos(a), y = 17 - 9 * Math.sin(a); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.900"/><path d="M${(x - 3).toFixed(1)} ${(y + 6).toFixed(1)}c0-4.500 6-4.500 6 0"/>`; }).join('') + '</svg>'
    : '<svg viewBox="0 0 24 24"><path d="' + P[art[i.id] || i.id] + '"/></svg>';
})();
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const setText = (id, text) => { const e = $(id); if (e.textContent !== text) e.textContent = text; };
const info = () => H.active?.info(), T = () => H.active?.transport;
const instrumentOf = id => Rep.INSTRUMENTS.find(i => i.id === id);

// ---- Choosing an instrument and a piece ----------------------------------
let shown = 'piano', choice = 0, loadingName = '', loadError = '', program = null;
const current = () => { const i = info(); return i?.song ? { instrument: i.instrument, song: i.song.id } : null; };
async function choose(instrument, songId, { play = null, history = 'push', keepProgram = false } = {}) {
  if (!instrumentOf(instrument)) instrument = 'piano';
  const mine = ++choice, resume = play ?? !!(T()?.playing || T()?.loading);
  if (!keepProgram) program = null;
  shown = instrument; loadError = ''; T()?.pause();
  loadingName = window.Loader.loaded(instrument) ? '' : Rep.label(instrument); renderStatus(); renderChooser();
  try {
    await window.Loader.need(instrument);
    if (mine !== choice) return;
    loadingName = '';
    const songs = Rep.PIECES[instrument] || {}; if (songId && !Object.hasOwn(songs, songId)) songId = null;
    if (instrument === 'piano') { const e = H.engines.piano; H.activate('piano'); e.select(songId || e.info().song.id, songId ? 0 : e.transport.time()); }
    else if (songId && H.active === H.engines.shell && info().instrument === instrument) H.active.select(songId);
    else window.Shell.open(instrument, songId);
    syncURL(history); renderAll(); if (resume) T().play();
  } catch (e) { if (mine !== choice) return; loadingName = ''; loadError = e.message; console.error(e); renderStatus(); }
}
function step(by) {
  if (program) { const i = program.index + by; if (i >= 0 && i < program.items.length) return startProgram(program, i); program = null; if (by > 0) { renderAll(); return; } }
  const c = current(); if (!c) return; const ids = Object.keys(Rep.PIECES[c.instrument]), i = (ids.indexOf(c.song) + by + ids.length) % ids.length;
  return choose(c.instrument, ids[i]);
}
function startProgram(p, index = 0) { program = { ...p, index }; const [instrument, song] = p.items[index].split(':'); closeChooser(); return choose(instrument, song, { play: true, keepProgram: true }); }

// ---- Shareable URL -------------------------------------------------------
function syncURL(mode) {
  const c = current(); if (!c || !mode) return; const url = new URL(location.href);
  url.searchParams.set('instrument', c.instrument); url.searchParams.set('song', c.song);
  if (url.href !== location.href) history[mode === 'replace' ? 'replaceState' : 'pushState'](history.state, '', url.href);
}
const fromURL = () => { const q = new URL(location.href).searchParams, i = q.get('instrument'); return [instrumentOf(i) ? i : 'piano', q.get('song')]; };
window.addEventListener('popstate', () => { const [i, s] = fromURL(), c = current(); if (!c || c.instrument !== i || c.song !== s) choose(i, s, { history: 'replace' }); });

// ---- Chooser -------------------------------------------------------------
const filter = { text: '', chip: '' };
const CHIPS = [['', 'All'], ['favourite', '★ Favourites'], ...Rep.MOODS.map(m => [m, m[0].toUpperCase() + m.slice(1)]), ['short', 'Under 2 min'], ['long', 'Over 4 min']];
for (const [family, name] of Rep.FAMILIES) {
  const g = el('div', 'instrument-group'); g.dataset.family = family; g.append(el('span', 'family-label', name));
  for (const i of Rep.INSTRUMENTS.filter(x => x.family === family)) {
    const b = el('button'); b.dataset.instrument = i.id; b.innerHTML = '<span class="glyph" aria-hidden="true">' + icon(i) + '</span>'; b.append(el('span', '', i.label));
    if (i.players > 1) b.append(el('small', '', String(i.players) + ' players'));
    b.onclick = () => { filter.text = $('search').value = ''; choose(i.id); }; g.append(b);
  }
  $('instruments').append(g);
  const tab = el('button', '', name); tab.dataset.family = family; tab.onclick = () => $('instruments').scrollTo({ left: g.offsetLeft - 14, behavior: 'smooth' }); $('families').append(tab);
}
// On a narrow page the instruments are one long strip; the families above it jump along it and show where it is.
$('instruments').addEventListener('scroll', () => { const strip = $('instruments'); let at = null; for (const g of strip.children) if (g.offsetLeft <= strip.scrollLeft + strip.clientWidth * .4) at = g.dataset.family; for (const b of $('families').children) { const on = b.dataset.family === at; if (on && !b.classList.contains('selected')) $('families').scrollLeft = b.offsetLeft - 60; b.classList.toggle('selected', on); } }, { passive: true });
for (const [id, name] of CHIPS) { const b = el('button', '', name); b.dataset.chip = id; b.onclick = () => { filter.chip = id; renderChooser(); }; $('chips').append(b); }
$('search').oninput = e => { filter.text = e.target.value; renderChooser(); };
const key = p => p.instrument + ':' + p.id, starred = p => settings.favourites.includes(key(p));
function matches(p) {
  const c = filter.chip; if (c === 'favourite' ? !starred(p) : c === 'short' ? p.seconds >= 120 : c === 'long' ? p.seconds <= 240 : c && p.mood !== c) return false;
  const words = filter.text.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/\s+/).filter(Boolean), hay = (p.title + ' ' + p.composer + ' ' + Rep.label(p.instrument) + ' ' + p.id).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return words.every(w => hay.includes(w));
}
function pieceButton(p, number, everywhere) {
  const c = current(), on = c && c.instrument === p.instrument && c.song === p.id, row = el('div', 'song-row'), b = el('button', 'song' + (on ? ' active' : ''));
  b.dataset.song = p.id; b.dataset.in = p.instrument; b.setAttribute('aria-pressed', String(!!on));
  b.append(el('span', 'number', on ? '▥' : String(number).padStart(2, '0')));
  const t = el('span', 'song-title'); t.append(el('b', '', p.title), el('small', '', (everywhere ? Rep.label(p.instrument) + ' · ' : '') + p.composer)); b.append(t);
  if (p.note) b.append(el('span', 'tag', 'Excerpt'));
  b.append(el('span', 'song-time', fmt(p.seconds)));
  b.onclick = () => { closeChooser(); choose(p.instrument, p.id, { play: true }); };
  const star = el('button', 'star' + (starred(p) ? ' on' : ''), starred(p) ? '★' : '☆'); star.setAttribute('aria-label', 'Favourite ' + p.title); star.setAttribute('aria-pressed', String(starred(p)));
  star.onclick = () => { H.save({ favourites: starred(p) ? settings.favourites.filter(k => k !== key(p)) : [...settings.favourites, key(p)] }); renderChooser(); };
  row.append(b, star); return row;
}
function renderChooser() {
  document.querySelectorAll('#instruments button').forEach(b => { const on = b.dataset.instrument === shown; b.classList.toggle('selected', on); b.setAttribute('aria-pressed', String(on)); b.closest('.instrument-group').classList.toggle('active', !!b.closest('.instrument-group').querySelector('.selected')); });
  document.querySelectorAll('#chips button').forEach(b => { const on = b.dataset.chip === filter.chip; b.classList.toggle('selected', on); b.setAttribute('aria-pressed', String(on)); });
  // Text and favourites search every instrument; the other filters stay on the chosen one.
  const everywhere = !!filter.text.trim() || filter.chip === 'favourite', list = (everywhere ? Rep.all() : Rep.pieces(shown)).filter(matches);
  $('songs').replaceChildren(...(list.length ? list.map((p, i) => pieceButton(p, i + 1, everywhere)) : [el('p', 'empty', filter.chip === 'favourite' ? 'No favourites yet. Press ☆ next to a piece to add one.' : 'No piece matches. Choose “All” or clear the search.')]));
  const c = current(), also = c && c.instrument === shown && !everywhere ? Rep.versions(Rep.get(c.instrument, c.song)) : [];
  $('also').replaceChildren(...(also.length ? [el('span', '', 'Also hear it on'), ...also.map(p => { const b = el('button', '', Rep.label(p.instrument)); b.onclick = () => { closeChooser(); choose(p.instrument, p.id, { play: true }); }; return b; })] : []));
}
$('programs').append(el('h3', '', 'Programs'), ...Rep.PROGRAMS.map(p => { const b = el('button', 'program'), s = p.items.reduce((n, x) => { const [i, id] = x.split(':'); return n + (Rep.get(i, id)?.seconds || 0); }, 0); b.append(el('b', '', p.name), el('small', '', p.note), el('span', 'song-time', p.items.length + ' pieces · ' + Math.round(s / 60) + ' min')); b.onclick = () => startProgram(p); return b; }));
let opener = null;
function openChooser(from, focus) { opener = from; $('chooser').hidden = false; for (const id of ['pickInstrument', 'pickSong']) $(id).setAttribute('aria-expanded', 'true'); const c = current(); if (c) shown = c.instrument; renderChooser(); requestAnimationFrame(() => { document.querySelector('#instruments .selected')?.scrollIntoView({ block: 'nearest', inline: 'center' }); const t = document.querySelector(focus); t?.focus({ preventScroll: true }); t?.scrollIntoView({ block: 'nearest', inline: 'center' }); }); }
function closeChooser() { if ($('chooser').hidden) return; $('chooser').hidden = true; for (const id of ['pickInstrument', 'pickSong']) $(id).setAttribute('aria-expanded', 'false'); opener?.focus({ preventScroll: true }); }
const toggleChooser = (b, focus) => ($('chooser').hidden ? openChooser(b, focus) : closeChooser());
$('pickInstrument').onclick = () => toggleChooser($('pickInstrument'), '#instruments .selected');
$('pickSong').onclick = () => toggleChooser($('pickSong'), '#songs .active');
$('closeChooser').onclick = closeChooser;
document.addEventListener('pointerdown', e => { if (!$('chooser').hidden && !e.target.closest('#chooser,.picker')) closeChooser(); if (!$('mixerPanel').hidden && !e.target.closest('#mixerPanel,#mixer')) closeMixer(); });

// ---- Status, titles, transport -------------------------------------------
function renderStatus() {
  const t = T(), failed = H.failed || loadError, loading = loadingName ? 'Loading ' + loadingName + '…' : t?.loading ? t.status : '', at = t ? t.time() : 0;
  const message = failed || loading || t?.status || (program && !t?.playing && at === 0 ? '' : 'Press play to start');
  setText('status', message);
  // Gone as soon as the music starts, whatever is still loading behind it.
  $('start').classList.toggle('hidden', !failed && !loading && !!t && (t.playing || (!t.status && at > 0)));
  $('start').classList.toggle('busy', !!loading);
  const busy = !t || !!H.failed || !!loadingName; $('play').disabled = $('startButton').disabled = busy;
  const on = !!t?.playing, wait = !!t?.loading; $('play').textContent = on ? 'Ⅱ' : wait ? '…' : '▶'; $('play').setAttribute('aria-label', on ? 'Pause' : wait ? 'Loading (press to cancel)' : 'Play');
  $('play').title = (on ? 'Pause' : 'Play') + ' (Space)';
  document.body.classList.toggle('playing', on); wake(on);
  if (navigator.mediaSession) navigator.mediaSession.playbackState = on ? 'playing' : 'paused';
}
function renderSong() {
  const i = info(); if (!i?.song) return; const s = i.song;
  setText('title', s.title); setText('composer', s.composer); setText('opus', s.opus || ''); setText('duration', fmt(s.duration)); $('seek').max = s.duration;
  setText('instrumentCurrent', Rep.label(i.instrument)); $('pickIcon').innerHTML = icon(instrumentOf(i.instrument)); setText('scoreHint', i.hint || '');
  document.title = s.title + ' · ' + Rep.label(i.instrument) + ' — pianist';
  $('scene').setAttribute('aria-label', '3D animation: ' + Rep.label(i.instrument) + ' playing ' + s.title);
  if (navigator.mediaSession && window.MediaMetadata) navigator.mediaSession.metadata = new MediaMetadata({ title: s.title, artist: s.composer, album: Rep.label(i.instrument) + (program ? ' · ' + program.name : '') });
}
let lastSecond = -1, lastThumb = -1;
function renderTime() {
  const t = T(); if (!t?.song) return; const at = t.time(), sec = Math.floor(at);
  // Moving the slider costs a layout: five steps a second already move it by less than a pixel or two.
  if ((document.activeElement !== $('seek') || !dragging) && (lastSecond < 0 || Math.abs(at - lastThumb) >= 0.2)) $('seek').value = lastThumb = at;
  if (sec !== lastSecond) { lastSecond = sec; setText('time', fmt(at)); $('seek').setAttribute('aria-valuetext', fmt(at) + ' of ' + fmt(t.song.duration)); try { navigator.mediaSession?.setPositionState?.({ duration: t.song.duration, position: Math.min(at, t.song.duration), playbackRate: settings.speed }); } catch { /* unsupported */ } }
}
let dragging = false;
$('play').onclick = $('startButton').onclick = () => T()?.toggle();
$('restart').onclick = () => T()?.seek(0); $('next').onclick = () => step(1);
$('previous').onclick = () => (T()?.time() > 4 ? T().seek(0) : step(-1));
$('seek').onpointerdown = () => { dragging = true; }; window.addEventListener('pointerup', () => { dragging = false; });
$('seek').oninput = e => T()?.seek(Number(e.target.value));
$('speed').value = String(settings.speed); $('speed').onchange = e => { const t = T(), at = t?.time(), resume = t && (t.playing || t.loading); t?.pause(); H.save({ speed: Number(e.target.value) }); if (t) { t.seek(at); if (resume) t.play(); } };
function setVolume(v) { v = H.clamp(v, 0, 1); H.save({ volume: v }); $('volume').value = v; T()?.volume(v); }
$('volume').value = settings.volume; $('volume').oninput = e => setVolume(Number(e.target.value));
$('autoplay').checked = settings.autoplay; $('autoplay').onchange = e => H.save({ autoplay: e.target.checked });

// ---- Venue ---------------------------------------------------------------
for (const v of window.Venue.list) { const o = el('option', '', v.name); o.value = v.id; $('venue').append(o); }
// Phones keep the header for the two pickers; the venue moves into the chooser.
const phone = matchMedia('(max-width:700px)'), place = () => (phone.matches ? $('chooser').querySelector('.chooser-head h2').after(document.querySelector('.venue')) : document.querySelector('.tools').prepend(document.querySelector('.venue')));
phone.addEventListener?.('change', place); place();
$('venue').value = settings.venue; if (!$('venue').value) $('venue').value = 'auto';
window.Venue.override = $('venue').value;
$('venue').onchange = e => { H.save({ venue: e.target.value }); window.Venue.override = e.target.value; const i = info(); if (i?.song) H.setVenue(window.Venue.forSong(i.instrument, i.song)); H.touch(); };

// ---- Cameras, players and mixer ------------------------------------------
function renderCameras() {
  const i = info(); if (!i) return;
  $('cameras').replaceChildren(...Object.entries(i.cameras).map(([mode, name]) => { const b = el('button', H.camera.mode === mode ? 'selected' : '', name); b.dataset.camera = mode; b.setAttribute('aria-pressed', String(H.camera.mode === mode)); b.onclick = () => H.setCamera(mode); return b; }));
  const parts = H.active.parts?.() || []; $('players').classList.toggle('hidden', !parts.length); $('mixer').classList.toggle('hidden', !parts.length);
  $('players').replaceChildren(...parts.map(p => { const on = H.camera.mode === 'part' && H.camera.focus === p.index, b = el('button', on ? 'selected' : '', p.role); b.dataset.part = p.index; b.setAttribute('aria-pressed', String(on)); b.classList.toggle('muted', p.mute); b.onclick = () => H.setCamera(on ? 'auto' : 'part', on ? null : p.index); return b; }));
  if (!parts.length) closeMixer(); else if (!$('mixerPanel').hidden) renderMixer();
  $('scoreMode').classList.toggle('hidden', !parts.length); const full = H.active.scoreMode === 'full'; $('scoreMode').setAttribute('aria-pressed', String(full)); $('scoreMode').textContent = full ? 'Single part' : 'Full score'; $('player').classList.toggle('full-score', !!parts.length && full);
}
function renderMixer() {
  const head = el('div', 'mixer-head'); head.append(el('b', '', 'Mixer')); const x = el('button', 'icon', '✕'); x.setAttribute('aria-label', 'Close mixer'); x.onclick = closeMixer; head.append(x);
  $('mixerPanel').replaceChildren(head, ...(H.active.parts?.() || []).map(p => {
    const row = el('div', 'mixer-row'); row.append(el('span', '', p.role));
    const v = el('input'); v.type = 'range'; v.min = 0; v.max = 1.5; v.step = 0.05; v.value = p.gain; v.setAttribute('aria-label', p.role + ' level'); v.oninput = () => H.active.setMix(p.index, { gain: Number(v.value) });
    const make = (label, name, on, change) => { const b = el('button', on ? 'selected' : '', label); b.setAttribute('aria-label', name + ' ' + p.role); b.setAttribute('aria-pressed', String(on)); b.onclick = () => { H.active.setMix(p.index, change); renderCameras(); }; return b; };
    row.append(v, make('Mute', 'Mute', p.mute, { mute: !p.mute }), make('Solo', 'Solo', p.solo, { solo: !p.solo })); return row;
  }));
}
function closeMixer() { $('mixerPanel').hidden = true; $('mixer').setAttribute('aria-expanded', 'false'); }
$('mixer').onclick = () => { if ($('mixerPanel').hidden) { renderMixer(); $('mixerPanel').hidden = false; $('mixer').setAttribute('aria-expanded', 'true'); } else closeMixer(); };
// Tapping a player on stage follows that player.
let press = null;
$('scene').addEventListener('pointerdown', e => { press = { x: e.clientX, y: e.clientY, t: performance.now() }; });
$('scene').addEventListener('pointerup', e => {
  if (!press || Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8 || performance.now() - press.t > 500) return; press = null;
  const parts = H.active?.parts?.(); if (!parts?.length) return; const r = $('scene').getBoundingClientRect(); let best = null, d = Math.max(60, r.width * 0.07);
  for (const p of parts) { const q = H.renderer.project(window.Shell.seatPoint(p.index)); if (!q?.visible) continue; const k = Math.hypot(q.x * r.width - (e.clientX - r.left), q.y * r.height - (e.clientY - r.top)); if (k < d) { d = k; best = p.index; } }
  if (best != null) H.setCamera(H.camera.mode === 'part' && H.camera.focus === best ? 'auto' : 'part', best);
});
$('fullscreen').onclick = () => { const p = $('player'); if (document.fullscreenElement) document.exitFullscreen(); else if (p.requestFullscreen) p.requestFullscreen().catch(e => console.error(e)); else p.classList.toggle('faux-fullscreen'); };

// ---- Score ---------------------------------------------------------------
let scoreOpen = settings.score ?? !(matchMedia('(max-height:480px)').matches);
function setScoreOpen(open, remember = true) { scoreOpen = open; if (remember) H.save({ score: open }); $('player').classList.toggle('score-closed', !open); $('scoreToggle').textContent = open ? 'Hide' : 'Show'; $('scoreToggle').setAttribute('aria-expanded', String(open)); H.touch(); }
$('scoreToggle').onclick = () => setScoreOpen(!scoreOpen);
$('scoreMode').onclick = () => { H.active.setScoreMode?.(H.active.scoreMode === 'full' ? 'part' : 'full'); renderCameras(); drawScore(true); };
$('score').addEventListener('click', e => { const t = H.active?.scoreTime?.($('score'), e.clientX); if (Number.isFinite(t)) T().seek(t); });
let scoreFrame = 0, scoreKey = '';
function drawScore(force) {
  const cv = $('score'), t = T(); if (!scoreOpen || !cv.clientHeight || !t?.song) return;
  const k = [info().instrument, t.song.id, H.active.scoreMode, H.camera.mode, H.camera.focus, cv.clientWidth, cv.clientHeight, t.time().toFixed(3)].join();
  if (!force && k === scoreKey || t.playing && H.renderer.quality.interval < 25 && (scoreFrame++ & 1)) return;
  scoreKey = k; H.active.drawScore(cv);
}

// ---- Keyboard, media keys, wake lock -------------------------------------
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeChooser(); closeMixer(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey || $('helpDialog').open) return;
  const tag = document.activeElement?.tagName, field = tag === 'SELECT' || tag === 'INPUT', range = document.activeElement?.type === 'range';
  if (field && !(range && e.code === 'Space')) return; if (e.code === 'Space' && ['BUTTON', 'SUMMARY', 'A'].includes(tag)) return;
  const t = T(); if (!t) return;
  const act = { Space: () => t.toggle(), ArrowLeft: () => t.seek(t.time() - 5), ArrowRight: () => t.seek(t.time() + 5), ArrowUp: () => setVolume(settings.volume + 0.05), ArrowDown: () => setVolume(settings.volume - 0.05), Digit0: () => t.seek(0),
    KeyN: () => step(1), KeyP: () => step(-1), KeyS: () => setScoreOpen(!scoreOpen), KeyF: () => $('fullscreen').click(), KeyI: () => toggleChooser($('pickInstrument'), '#instruments .selected') }[e.code]
    || (/^Digit[1-6]$/.test(e.code) && (() => document.querySelectorAll('#cameras button')[Number(e.code[5]) - 1]?.click()));
  if (!act) return; if (!$('chooser').hidden && e.code !== 'KeyI') return; e.preventDefault(); act();
});
$('help').onclick = () => $('helpDialog').showModal();
if (navigator.mediaSession) for (const [name, f] of Object.entries({ play: () => T()?.play(), pause: () => T()?.pause(), previoustrack: () => step(-1), nexttrack: () => step(1), seekbackward: d => T()?.seek(T().time() - (d.seekOffset || 10)), seekforward: d => T()?.seek(T().time() + (d.seekOffset || 10)), seekto: d => T()?.seek(d.seekTime) })) try { navigator.mediaSession.setActionHandler(name, f); } catch { /* unsupported action */ }
let lock = null, wanted = false;
async function wake(on) { wanted = on; if (!navigator.wakeLock) return; if (!on) { lock?.release().catch(() => {}); lock = null; return; } if (lock || document.hidden) return; try { const l = await navigator.wakeLock.request('screen'); if (!wanted) l.release(); else { lock = l; l.addEventListener('release', () => { if (lock === l) lock = null; }); } } catch { /* denied or low battery */ } }
document.addEventListener('visibilitychange', () => { if (!document.hidden && wanted) wake(true); H.touch(); });
window.addEventListener('resize', () => H.touch());

// ---- Wiring ---------------------------------------------------------------
function renderAll() { renderSong(); renderCameras(); renderStatus(); lastSecond = -1; renderTime(); if (!$('chooser').hidden) renderChooser(); }
H.on(what => {
  if (what === 'frame') { renderTime(); drawScore(); const h = H.active.hud(); setText('shotText', h.shot || ''); setText('notes', h.notes || ''); window.__multiDebug = window.Shell?.debug() || window.__multiDebug; }
  else if (what === 'state' || what === 'status' || what === 'seek') { renderStatus(); lastSecond = -1; renderTime(); H.touch(); }
  else if (what === 'camera') renderCameras();
  else if (what === 'song') { if (info()?.song) renderAll(); }
  else if (what === 'ended') { renderStatus(); if (program) step(1); else if (settings.autoplay) { const c = current(), ids = Object.keys(Rep.PIECES[c.instrument]); choose(c.instrument, ids[(ids.indexOf(c.song) + 1) % ids.length], { play: true }); } }
});
if (document.modelContext?.registerTool) try { Promise.resolve(document.modelContext.registerTool({ name: 'select_recital_piece', description: 'Selects the instrument and piece to perform. If playing, switches to it.', inputSchema: { type: 'object', properties: { instrument: { type: 'string', enum: Rep.INSTRUMENTS.map(i => i.id) }, songId: { type: 'string', enum: [...new Set(Rep.all().map(p => p.id))] } }, required: ['songId'], additionalProperties: false }, annotations: { readOnlyHint: false, untrustedContentHint: false },
  execute: async input => { const p = Rep.all().find(p => p.id === input?.songId && (!input.instrument || p.instrument === input.instrument)); if (!p) throw Error('Please specify a listed songId'); await choose(p.instrument, p.id); return window.multiShell.getState(); } })).catch(console.warn); } catch (e) { console.warn(e); }

window.multiShell = {
  chooseInstrument: id => choose(id), chooseSong: id => choose(current().instrument, id), choose, step, startProgram,
  seek: t => T().seek(t), play: () => T().play(), pause: () => T().pause(),
  getState: () => ({ ...(current() || { instrument: null, song: null }), time: T()?.time() || 0, playing: !!T()?.playing, loading: !!T()?.loading || !!loadingName }),
  debugSides: () => (H.active === H.engines.shell ? window.Shell.debugSides() : null),
};
window.MULTI = { active: () => !!H.active && H.active === H.engines.shell, instrument: () => (window.MULTI.active() ? info().instrument : null) };
setScoreOpen(scoreOpen, false); H.start();
const [first, piece] = fromURL(); window.recitalReady = choose(first, piece, { play: false, history: 'replace' });
})();
