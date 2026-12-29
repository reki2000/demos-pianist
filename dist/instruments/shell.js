'use strict';
/* The engine behind every instrument except the piano (window.multiShell).
 *
 * It turns an adapter (adapters.js) and a song into poses, sound and score, and
 * hands transport, clock, camera state and page controls to Host. Recorded
 * notes come from SampleBank; a note whose recording is not decoded falls back
 * to the instrument's synthesized voice.
 *
 * Ensembles additionally have a mixer (gain, mute, solo per part), a camera per
 * player, a camera that follows the leading part, and a full score. */
(() => {
const H = window.Host, { lerp, sub, cross, unit } = window.Kin, { getPlan, noteName } = window.InstrumentTools, ADAPTERS = window.INSTRUMENTS;
const { lowerBound } = H;
const cinematic = Object.fromEntries(Object.keys(ADAPTERS).map(id => [id, window.CinematicCamera.create(id)]));
const voices = {}, samplers = {};     // synthesized and recorded voices, one per instrument
const memory = {};                    // per instrument { songId, position }
let active = null, song = null, plan = null, leads = [];
let hatsRecorded = true;              // hi-hat strokes stay on one engine so closed hats can choke open ones
let eye = [1.8, 2.25, -2.35], target = [0, 1.28, -0.74], lastSig = '', shotLabel = '', scoreMode = 'part';

// ---- Sound ---------------------------------------------------------------
const isEnsemble = a => a.family === 'ensemble', WORLD = Object.fromEntries([...Object.keys(window.WorldStage?.SOLO || {}), 'steelguitar', 'charango', 'tanpura', 'quena'].map(k => [k, true]));
function sampleNote(adapter, s, n) {
  if (isEnsemble(adapter)) {
    const pt = s.parts && s.parts[n[4]];
    const voice = pt?.kind === 'keys' ? ['epiano', 'lead', 'pad'][pt.audioNotes[n[5]]?.[5] || 0] : null; // synth voices have no recording
    const tone = pt?.kind === 'ebass' ? [null, 'slap', 'pop', 'dead'][pt.audioNotes[n[5]]?.[5] || 0] : null; // slapped notes: tone plus the thumb's thump
    return pt ? { kind: voice || (WORLD[pt.kind] ? window.WorldStage.sound(pt.kind, n[2], pt.audioNotes[n[5]]?.[4]) : null) || (tone === 'dead' ? 'bassthump' : pt.technique === 'pizz' ? 'basspizz' : pt.kind), tone, layer: tone === 'slap' || tone === 'pop' ? 'bassthump' : null, pan: pt.pan || 0, depth: Math.max(0, Math.min(1, ((pt.seat?.z || 0) + 0.3) / 2.6)) } : null;
  }
  if (adapter.id === 'percussion') return { kind: s.percKind || 'marimba' };
  return { kind: WORLD[adapter.id] ? window.WorldStage.sound(adapter.id, n[2], n[4]) || 'none' : adapter.id };
}
const isHat = (info, n) => info.kind === 'drums' && (n[2] === 42 || n[2] === 44 || n[2] === 46);
// Notes from `from` on (then the beginning, for a later restart), each with
// `t`: seconds of playback until it is first needed.
function sampleRequests(adapter, s, from, rate = 1) {
  const notes = s.notes, start = lowerBound(notes, from), out = [];
  for (let k = 0; k < notes.length; k++) {
    const n = notes[(start + k) % notes.length], info = sampleNote(adapter, s, n), at = n[0];
    // Hi-hats load up front: closed strokes must choke open ones on the same engine.
    if (!info) continue;
    const t = isHat(info, n) ? 0 : (at >= from ? at - from : s.duration - from + at) / rate;
    for (const kind of [info.kind, info.layer]) if (kind) out.push({ kind, midi: n[2], vel: n[3], t });
  }
  return out;
}
const START_WITHIN = 3; // playback starts once these seconds are covered; the rest loads while it plays

// ---- Ensemble mixer ------------------------------------------------------
let mix = [];
const partGain = i => { const m = mix[i]; if (!m) return 1; if (m.mute) return 0; if (mix.some(x => x.solo) && !m.solo) return 0; return m.gain * (H.camera.mode === 'part' && H.camera.focus != null && H.camera.focus !== i ? 0.6 : 1); };
const parts = () => (active && isEnsemble(active) && song?.parts ? song.parts.map((p, i) => ({ index: i, id: p.id, role: p.role || p.kind, kind: p.kind, ...mix[i] })) : []);
function setMix(i, change) { Object.assign(mix[i], change); H.touch(); H.emit('mix'); }

const player = {
  async prepare(ctx, s, from, speed, status) {
    const a = active, label = a.label.toLowerCase(), out = recorded => window.Loudness.output(H.room, a.id, recorded);
    if (!voices[a.id]) voices[a.id] = a.createVoice(ctx, H.settings.volume, out(false));
    hatsRecorded = true;
    if (!window.SampleBank?.enabled) return;
    if (!samplers[a.id]) samplers[a.id] = window.SampleBank.createVoice(ctx, { volume: H.settings.volume, ensemble: isEnsemble(a), destination: out(true) });
    status('Loading recorded ' + label + '…'); this.volume(H.settings.volume);
    await window.SampleBank.prepare(ctx, sampleRequests(a, s, from, speed), { startWithin: START_WITHIN, onProgress: p => { if (p.total) status('Loading recorded ' + label + ' · ' + (p.loaded + p.failed) + ' / ' + p.total); } });
    hatsRecorded = s.notes.every(n => { const info = sampleNote(a, s, n); return !info || !isHat(info, n) || window.SampleBank.ready(ctx, info.kind, n[2], n[3]); });
  },
  note(s, i, when, speed) {
    const n = s.notes[i], smp = samplers[active.id], info = smp && sampleNote(active, s, n), gain = isEnsemble(active) ? partGain(n[4]) : 1;
    if (gain <= 0.001) return;
    if (info && (hatsRecorded || !isHat(info, n)) && smp.startNote(info.kind, n[2], n[3], when, Math.max(0.05, n[1] / speed), { pan: info.pan, depth: info.depth, gain: gain * (window.WorldStage?.TRIM[active.id]?.[n[4]] || 1), tone: info.tone, glissTo: plan?.notes?.[i]?.glissTo })) {
      if (info.layer) smp.startNote(info.layer, n[2], n[3], when, 0.1, { pan: info.pan, depth: info.depth, gain: gain * (info.tone === 'pop' ? 0.6 : 1) });
      return;
    }
    active.startNote(voices[active.id], gain === 1 ? s : quieter(s, i, gain), i, when, speed, plan);
  },
  hush() { if (!active) return; if (voices[active.id]) active.stopVoice(voices[active.id]); samplers[active.id]?.stopAll(); },
  volume(v) { if (!active) return; if (voices[active.id]) active.setVolume(voices[active.id], v); samplers[active.id]?.setVolume(v); },
};
// The synthesized fallback has no per-note gain: play a softer copy of the note.
function quieter(s, i, gain) { const n = s.notes[i].slice(); n[3] = Math.max(1, Math.round(n[3] * Math.sqrt(gain))); return { ...s, notes: { [i]: n } }; }
const transport = H.transport(player);

// ---- Leading part --------------------------------------------------------
// Four-bar windows: the part that is highest, busiest and loudest leads.
function findLeads(s) {
  if (!s.parts) return [];
  const sig = s.signatures?.[0] || { numerator: 4, denominator: 4 }, span = 4 * sig.numerator * 4 / sig.denominator * 60 / s.bpm, out = [];
  for (let t = 0; t < s.duration; t += span) {
    const score = s.parts.map(() => ({ n: 0, pitch: 0, vel: 0 }));
    for (let i = lowerBound(s.notes, t); i < s.notes.length && s.notes[i][0] < t + span; i++) { const n = s.notes[i], x = score[n[4]]; if (x) { x.n++; x.pitch += n[2]; x.vel += n[3]; } }
    let best = out.at(-1)?.part ?? 0, top = -Infinity;
    score.forEach((x, i) => { if (!x.n || s.parts[i].kind === 'drums') return; const v = x.pitch / x.n / 7 + x.vel / x.n / 14 + Math.min(6, x.n / 4) * 0.5 + (i === best ? 0.6 : 0); if (v > top) { top = v; best = i; } });
    out.push({ t, part: best });
  }
  return out;
}
const leadAt = t => { let p = 0; for (const x of leads) { if (x.t > t + 0.4) break; p = x.part; } return p; };

// ---- Cameras -------------------------------------------------------------
const aspect = () => { const c = H.$('scene'); return (c.clientWidth || 1440) / (c.clientHeight || 700); };
const LOW_SEATS = new Set(['cello', 'guitar', 'tuba', 'harp', 'drums', 'piano', 'banjo', 'gamba', 'erhu', 'pipa', 'guzheng', 'harpsichord', 'accordion', 'kora', 'balafon', 'djembe', 'koto', 'shamisen', 'sitar', 'tanpura', 'tabla']);
function playerShot(i) {
  const p = song.parts[i], s = p.seat || {}, yaw = s.yaw || 0, k = s.scale || 1, low = LOW_SEATS.has(p.kind), back = (s.z || 0) > 0.7;
  const far = (p.kind === 'piano' || p.kind === 'drums' ? 2.5 : p.kind === 'bass' || p.kind === 'cello' ? 2.0 : 1.75) * Math.max(1, 0.92 / aspect());
  const angle = yaw + ((s.x || 0) > 0 ? 0.32 : -0.32), f = [-Math.sin(angle), 0, -Math.cos(angle)];
  const at = [s.x || 0, (low ? 0.92 : 1.20) * k, s.z || 0];
  return { eye: [at[0] + f[0] * far, at[1] + (back ? 0.62 : 0.34), at[2] + f[2] * far], at, label: p.role || p.kind };
}
// Stays with one player but keeps changing the angle; the others may not stand in the way.
const following = window.CinematicCamera.follow(), GIRTH = { piano: 0.95, drums: 0.75, keys: 0.6, harp: 0.5, bass: 0.6, cello: 0.5, harpsichord: 0.9, koto: 0.8, guzheng: 0.8, dulcimer: 0.6, balafon: 0.6 };
function followShot(i, t, pose) {
  const p = song.parts[i], s = p.seat || {}, k = s.scale || 1, c = Math.cos(s.yaw || 0), n = Math.sin(s.yaw || 0), turn = v => [c * v[0] + n * v[2], v[1], c * v[2] - n * v[0]];
  const place = q => { const v = turn(q); return [v[0] * k + (s.x || 0), v[1] * k, v[2] * k + (s.z || 0)]; };
  const clear = (e, a) => e[1] > 0.12 && e[2] < 4 && song.parts.every((o, j) => {
    if (j === i) return true;
    const q = o.seat || {}, dx = a[0] - e[0], dz = a[2] - e[2], u = Math.max(0, Math.min(1, ((q.x || 0) - e[0]) * dx / (dx * dx + dz * dz || 1) + ((q.z || 0) - e[2]) * dz / (dx * dx + dz * dz || 1)));
    return u > 0.92 || e[1] + (a[1] - e[1]) * u > 1.85 || Math.hypot(e[0] + dx * u - (q.x || 0), e[2] + dz * u - (q.z || 0)) > (GIRTH[o.kind] || 0.42);
  });
  const state = pose?.parts?.[i]?.state, shot = following.at(p.kind, t, window.CinematicCamera.subjects(p.kind, state), { key: song.id + ':' + i, aspect: aspect(), place, turn, clear, reducedMotion: !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches });
  return shot && { ...shot, label: (p.role || p.kind) + ' · ' + shot.label.replace(/^[^·]* · /, '') };
}
// How far a stage shot has to step back for every seat to stay in the picture.
function groupFit(shot) {
  const o = sub(shot.eye, shot.at), d = Math.hypot(...o), f = o.map(v => -v / d), r = unit(cross([0, 1, 0], f)), half = 0.293 * aspect() * 0.94;
  let k = 1;
  for (const p of song.parts) { const s = p.seat || {}, q = sub([s.x || 0, 1, s.z || 0], shot.at), side = Math.abs(q[0] * r[0] + q[2] * r[2]) + 0.55, ahead = q[0] * f[0] + q[1] * f[1] + q[2] * f[2]; k = Math.max(k, (side / half - ahead) / d); }
  return Math.min(k, 2.2);
}
// Interpolates around the subject rather than through it.
function glide(e0, a0, e1, a1, u) {
  const at = lerp(a0, a1, u), o0 = sub(e0, a0), o1 = sub(e1, a1), l0 = Math.hypot(...o0), l1 = Math.hypot(...o1);
  if (l0 < 1e-6 || l1 < 1e-6) return [lerp(e0, e1, u), at];
  let dir = o0.map((v, i) => v / l0 + (o1[i] / l1 - v / l0) * u);
  if (Math.hypot(...dir) < 0.25) { const side = unit(cross(Math.abs(o0[1] / l0) > 0.9 ? [0, 0, 1] : [0, 1, 0], o0)); dir = Math.hypot(...side) > 1e-6 ? side : [1, 0, 0]; }
  const r = l0 + (l1 - l0) * u, n = Math.hypot(...dir);
  return [at.map((v, i) => v + dir[i] / n * r), at];
}
function resolveCamera(t, dt, pose) {
  const S = active.shots, C = H.camera, mode = C.mode; let up = [0, 1, 0];
  if (mode === 'orbit') {
    if (C.manual) { eye = C.manual.eye; target = C.manual.at; up = C.manual.up.slice(); }
    shotLabel = 'Drag to rotate · pinch or scroll to zoom · two fingers to pan';
  } else if (mode === 'auto') {
    const shot = cinematic[active.id].at(t, window.CinematicCamera.subjects(active.id, pose), { key: song.id, aspect: aspect(), reducedMotion: !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches });
    eye = shot.eye.slice(); target = shot.at; up = shot.up; shotLabel = shot.label; eye[2] = Math.min(eye[2], 4.0);
  } else {
    let shot;
    if (song.parts && (mode === 'part' || mode === 'lead')) {
      const i = mode === 'part' ? Math.min(C.focus ?? 0, song.parts.length - 1) : leadAt(t); shot = followShot(i, t, pose);
      if (shot) { eye = shot.eye; target = shot.at; shotLabel = shot.label; C.last = { eye: eye.slice(), at: target.slice(), up: shot.up }; return C.last; }
      shot = playerShot(i);
    }
    else { const entry = S[mode === 'pedal' ? 'detail' : mode] || S.auto[0]; shot = typeof entry === 'function' ? entry(pose) : entry; }
    // Portrait screens step back so the subject keeps its width.
    const wide = mode !== 'wide' ? 1 : isEnsemble(active) ? groupFit(shot) : Math.max(1, Math.min(1.25, 1.05 / aspect()));
    [eye, target] = glide(eye, target, shot.at.map((v, i) => v + (shot.eye[i] - v) * wide), shot.at, 1 - Math.exp(-dt * 3));
    shotLabel = shot.label;
  }
  C.last = { eye: eye.slice(), at: target.slice(), up };
  return C.last;
}

// ---- Frame ---------------------------------------------------------------
const CAST = { guitar: 1, violin: 2, viola: 5, cello: 3, flute: 7, oboe: 0, clarinet: 4, bassoon: 9, saxophone: 6, trumpet: 10, horn: 11, trombone: 8, tuba: 12, harp: 13, bass: 14, percussion: 15, drums: 16, ...Object.fromEntries(Object.keys(window.WorldStage?.SOLO || {}).map((id, i) => [id, (i * 5 + 3) % 17])) };
// While the clock stands still (paused, or only the camera moves) one pose serves every frame.
let still = { plan: null, t: -1, mode: '', pose: null };
function poseAt(t) {
  const mode = H.camera.mode === 'auto' ? 'auto' : '';
  if (still.plan === plan && still.t === t && still.mode === mode) return still.pose;
  const pose = active.id === 'cello' ? (mode ? window.CelloMotion.poseCached(song, t) : null) : isEnsemble(active) || active.trackPose !== false ? active.pose(plan, t) : null;
  still = { plan, t, mode, pose }; return pose;
}
function frame(now, dt) {
  if (!active || !song) return false;
  const t = transport.time(), R = H.renderer, ensemble = isEnsemble(active);
  const cello = active.id === 'cello', pose = poseAt(t);
  const cam = resolveCamera(t, dt, pose), canvas = H.$('scene');
  const sig = transport.playing ? '' : [active.id, song.id, t.toFixed(3), H.venue, H.camera.mode, H.camera.focus, canvas.clientWidth, canvas.clientHeight, ...cam.eye.map(v => v.toFixed(3)), ...cam.at.map(v => v.toFixed(3))].join();
  if (sig && sig === lastSig) return false;
  lastSig = sig;
  R.setWorldScale(1); R.begin(cam.eye, cam.at, cam.up);
  window.Venue.draw(R, H.venue);
  const F = window.PerformerFace;
  const paint = () => { if (cello) active.draw(R, plan, t, song); else if (pose && active.id !== 'guitar') active.I().draw(R, pose); else active.draw(R, plan, t); };
  if (ensemble) paint(); else F.withCast(R, CAST[active.id] || 0, paint);
}
function drawScore(canvas) {
  const t = transport.time();
  if (!isEnsemble(active)) return active.drawScore(canvas, song, plan, t);
  const shared = { song, t, beatAt: s => s * song.bpm / 60, timeAtBeat: b => b * 60 / song.bpm, signature: song.signatures[0], fifths: song.keySignature.fifths, chords: song.chords };
  const pitched = song.parts.filter(p => p.kind !== 'drums'), shown = shownPart();
  if (scoreMode === 'full') return window.StringScore.render(canvas, { ...shared, staves: pitched.map(p => ({ label: shortRole(p), notes: p.audioNotes, clefFor: () => clefOf(p), fifths: song.keySignature.fifths, highlight: song.parts.indexOf(p) === shown })) });
  const p = song.parts[shown].kind === 'drums' ? pitched[0] : song.parts[shown];
  return window.StringScore.render(canvas, { ...shared, song: partSong(p), clefFor: () => clefOf(p), label: p.role || p.kind });
}
const partSongs = new WeakMap();
const partSong = p => { if (!partSongs.has(p)) partSongs.set(p, { ...song, title: song.title + ', ' + (p.role || p.kind), notes: p.audioNotes }); return partSongs.get(p); };
// These bands pass the lead around, so the single staff follows it.
const SOLOING = ['jazzquartet', 'fusion', ...Object.keys(window.WorldStage?.BANDS || {})];
const shownPart = () => (H.camera.mode === 'part' && H.camera.focus != null ? Math.min(H.camera.focus, song.parts.length - 1) : H.camera.mode === 'lead' || SOLOING.includes(active.id) ? leadAt(transport.time()) : Math.max(0, song.parts.findIndex(p => p.audioNotes === song.scoreNotes)));
const clefs = new WeakMap();
function clefOf(p) { if (!clefs.has(p)) { const v = p.audioNotes.map(n => n[2]).sort((a, b) => a - b), mid = v[v.length >> 1] ?? 60; clefs.set(p, p.kind === 'viola' ? 'alto' : mid < 58 ? 'bass' : 'treble'); } return clefs.get(p); }
const shortRole = p => (p.role || p.kind).replace(/^(Grand|Classical|Alto|French|Upright|Tenor) /, '').replace(/ \(.*\)/, '').replace('Violin', 'Vn').replace('Trumpet', 'Tpt').slice(0, 11);

function noteText() {
  const t = transport.time(), act = [];
  if (!transport.playing && !(t > 0)) return '';
  for (let i = lowerBound(song.notes, t) - 1; i >= 0 && song.notes[i][0] > t - 8; i--) { const n = song.notes[i]; if (n[0] <= t && n[0] + n[1] > t) act.push(n[2]); }
  return act.length ? [...new Set(act.sort((a, b) => a - b))].map(active.formatNote || noteName).join(' · ') : 'Rest';
}

// ---- Selection -----------------------------------------------------------
function select(id, at = 0) {
  const s = active.songs().find(x => x.id === id) || active.songs()[0];
  song = s; plan = getPlan(active, s); leads = findLeads(s); mix = (s.parts || []).map(() => ({ gain: 1, mute: false, solo: false }));
  lastSig = ''; if (H.camera.mode === 'part' && !(s.parts?.length > H.camera.focus)) H.setCamera('auto');
  H.setVenue(window.Venue.forSong(active.id, s));
  return transport.load(s, at);
}
function open(id, songId) {
  if (active) memory[active.id] = { songId: song.id, position: transport.time() };
  transport.pause(); player.hush();
  active = ADAPTERS[id]; const mem = memory[id];
  if (!['auto', 'wide', 'orbit'].includes(H.camera.mode)) H.setCamera('auto');
  if (H.camera.mode === 'orbit') H.setCamera('auto');
  H.camera.min = 0.15; H.camera.max = 25; scoreMode = 'part';
  H.activate('shell');
  select(songId || mem?.songId || active.songs()[0].id, !songId && mem ? mem.position : 0);
}
const BUTTONS = { auto: 'Cinematic', hands: 'Hands', portrait: 'Player', pedal: 'Detail', wide: 'Stage', orbit: 'Free' };
H.register('shell', {
  transport, frame, drawScore, parts, setMix, select, songs: () => active.songs(),
  scoreTime: (cv, x) => (isEnsemble(active) ? window.StringScore.timeAt(cv, x) : active.scoreTime(cv, x)),
  get scoreMode() { return scoreMode; }, setScoreMode(m) { scoreMode = m; lastSig = ''; H.touch(); H.emit('score'); },
  leadPart: () => leadAt(transport.time()),
  hud: () => ({ shot: shotLabel, notes: noteText() }),
  info: () => ({ instrument: active.id, label: active.label, song, performer: active.performerLabel, detail: active.detailLabel, hint: active.scoreHint, ensemble: isEnsemble(active),
    cameras: isEnsemble(active) ? { auto: 'Cinematic', lead: 'Follow lead', wide: 'Stage', orbit: 'Free' } : { ...BUTTONS, ...(active.buttonLabels || {}), pedal: active.buttonLabels?.pedal || active.detailLabel[0] + active.detailLabel.slice(1).toLowerCase() } }),
});

// Reports each wrist's side of the TORSO sagittal plane plus the front-view
// screen order: the bow/pluck hand belongs on the viewer's left.
function debugSides() {
  if (!active) return null;
  const t = transport.time(), pose = active.id === 'cello' ? (window.CelloMotion.poseCached(song, t) || window.CelloMotion.pose(song, t)) : active.pose(plan, t);
  const w = active.wrists(pose), mid = w.shB.map((v, i) => (v + w.shF[i]) / 2), side = p => mid[0] - p[0]; // anatomical right = planning -X
  const G = window.RecitalGL, vp = G.multiply(G.perspective(aspect()), G.look(G.toWorld([0, 1.25, -3.1]), G.toWorld([0, 1.0, -0.1]), G.toWorld([0, 1, 0])));
  const x = p => { const q = [...G.toWorld(p), 1], v = [0, 0, 0, 0]; for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) v[i] += vp[k * 4 + i] * q[k]; return (v[0] / v[3] + 1) / 2; };
  return { bowSide: side(w.bow), finSide: side(w.fin), bowScreenX: x(w.bow), finScreenX: x(w.fin), t };
}
window.Shell = { open, adapters: ADAPTERS, debugSides, seatPoint: i => { const s = song.parts[i].seat || {}; return [s.x || 0, (LOW_SEATS.has(song.parts[i].kind) ? 1.0 : 1.35) * (s.scale || 1), s.z || 0]; },
  debug: () => active && ({ instrument: active.id, song: song.id, time: transport.time(), playing: transport.playing, camMode: H.camera.mode, recordedNotes: samplers[active.id]?.stats.started || 0 }) };
})();
