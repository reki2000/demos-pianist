'use strict';
const assert = require('node:assert/strict');
const { loadDist } = require('./test-support.cjs');

loadDist([
  'gl', 'cinematic-camera',
  'instruments/kin', 'instruments/bow-hand', 'instruments/hand-surface', 'instruments/figure','instruments/hand-mesh', 
  'instruments/wind-hands', 'instruments/wind-shapes', 'instruments/stick-hands', 'instruments/face', 'instruments/bassoon-songs', 'instruments/bassoon-model',
  'instruments/new-instruments-audio',
]);

const BE = window.BassoonEngine;
const BD = window.BASSOON_DATA;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// 1. Fingering chart: every semitone Bb1..C5 has all ten digits and a label
const usedLeftThumb = new Set(), usedRightThumb = new Set();
for (let m = 34; m <= 72; m++) {
  const f = BD.fingering(m);
  assert(f && f.lh.length === 3 && f.rh.length === 3, `Missing hole pattern for MIDI ${m}`);
  assert([f.l1, f.l2, f.l3, f.l4, f.r1, f.r2, f.r3, f.r4].every(v => v === 0 || v === 1), `Bad finger flags for MIDI ${m}`);
  assert(f.lt === null || ['w', 'a', 'c', 'd', 'D', 'C', 'B', 'Bb'].includes(f.lt), `Bad left thumb key ${f.lt}`);
  assert(f.rt === null || ['e', 'f#', 'ab', 'bb'].includes(f.rt), `Bad right thumb key ${f.rt}`);
  const label = BD.label(m);
  assert(typeof label === 'string' && label.length > 0 && label.startsWith(BD.noteName(m)), `Missing label for MIDI ${m}`);
  if (f.lt) usedLeftThumb.add(f.lt);
  if (f.rt) usedRightThumb.add(f.rt);
}
assert.equal(BD.fingering(34).lt, 'Bb');
assert.equal(BD.fingering(36).lt, 'C');
assert.equal(BD.fingering(60).lt, 'w');
assert.equal(BD.fingering(65).lt, 'a');
assert.equal(BD.fingering(69).lt, 'c');
assert.equal(BD.fingering(72).lt, 'd');
assert.equal(BD.fingering(52).rt, 'e');
assert.equal(BD.fingering(58).rt, 'bb');
assert(usedLeftThumb.size >= 6, `Left thumb must switch among many keys (${[...usedLeftThumb]})`);
assert.deepEqual([...usedRightThumb].sort(), ['ab', 'bb', 'e', 'f#']);

// 2. Lips contact, geometry landmarks, kinematics, closed skin, draw and seek determinism
const report = {
  songs: BD.songs.map(s => ({ id: s.id, notes: s.notes.length, seconds: s.duration })),
  leftThumbKeys: [...usedLeftThumb].sort(),
  rightThumbKeys: [...usedRightThumb].sort(),
  samples: 0,
  maxReedLipErrMm: 0,
  maxFingerBoneErrMm: 0,
  maxThumbBoneErrMm: 0,
  maxFingertipErrMm: 0,
  maxThumbTipErrMm: 0,
  maxArmErrMm: 0,
  skinChecks: 0,
  drawChecks: 0,
  pieces: [],
};

const K = Kin, palmarAlign = (fg, H, isR) => {
  const u0 = K.unit(K.sub(fg.points[1], fg.points[0])), u1 = K.unit(K.sub(fg.points[2], fg.points[1]));
  return K.dot(K.unit(K.cross(u0, u1)), K.mul(H.basis[0], isR ? -1 : 1));
};
const skinL = HandMesh.create();
const skinR = HandMesh.create();
const seenThumbs = { L: new Set(), R: new Set() };

function checkState(songId, S) {
  const reedErr = dist(S.geom.bocalTip, BE.LIPS);
  report.maxReedLipErrMm = Math.max(report.maxReedLipErrMm, reedErr * 1000);
  assert(reedErr < 0.002, `${songId} reed tip is ${(reedErr * 1000).toFixed(2)} mm from the lips`);
  assert(S.geom.bellTop.every(Number.isFinite) && S.geom.bellTop[1] > S.geom.bocalSocket[1] - 0.2);
  for (const [isR, H, A] of [[false, S.handL, S.armL], [true, S.handR, S.armR]]) {
    assert.equal(H.fingers.length, 4);
    for (let f = 0; f < 4; f++) {
      const fg = H.fingers[f];
      for (let j = 0; j < 3; j++) {
        const err = Math.abs(dist(fg.points[j], fg.points[j + 1]) - BE.FINGER_LEN[f][j]);
        report.maxFingerBoneErrMm = Math.max(report.maxFingerBoneErrMm, err * 1000);
        assert(err < 1e-6, `${songId} finger bone drift: ${err}`);
      }
      report.maxFingertipErrMm = Math.max(report.maxFingertipErrMm, fg.error * 1000);
      assert(fg.error < 0.002, `${songId} t=${S.time.toFixed(3)} ${isR ? 'R' : 'L'}F${f + 1} fingertip miss ${(fg.error * 1000).toFixed(2)} mm`);
      const al = palmarAlign(fg, H, isR), pipDeg = fg.angles[1] * 180 / Math.PI;
      assert(al > 0.45, `${songId} t=${S.time.toFixed(3)} ${isR ? 'R' : 'L'}F${f + 1} bend misaligned (${al.toFixed(2)})`);
      assert(pipDeg < 105, `${songId} t=${S.time.toFixed(3)} ${isR ? 'R' : 'L'}F${f + 1} PIP saturated (${pipDeg.toFixed(1)} deg)`);
    }
    for (let j = 0; j < 3; j++) {
      const err = Math.abs(dist(H.thumb[j], H.thumb[j + 1]) - BE.THUMB_LEN[j]);
      report.maxThumbBoneErrMm = Math.max(report.maxThumbBoneErrMm, err * 1000);
      assert(err < 1e-6, `${songId} thumb bone drift: ${err}`);
    }
    report.maxThumbTipErrMm = Math.max(report.maxThumbTipErrMm, H.thumbInfo.error * 1000);
    assert(H.thumbInfo.error < 0.0025, `${songId} t=${S.time.toFixed(3)} ${isR ? 'R' : 'L'} thumb miss ${(H.thumbInfo.error * 1000).toFixed(2)} mm`);
    const armErr = Math.max(
      Math.abs(dist(A.shoulder, A.elbow) - BE.ARM_LEN[0]),
      Math.abs(dist(A.elbow, A.wrist) - BE.ARM_LEN[1]),
      A.error,
    );
    report.maxArmErrMm = Math.max(report.maxArmErrMm, armErr * 1000);
    assert(armErr < 1e-5, `${songId} t=${S.time.toFixed(3)} ${isR ? 'R' : 'L'} arm IK error ${armErr}`);
  }
  HandMesh.update(skinL, S.handL);
  HandMesh.update(skinR, S.handR);
  assert(skinL.data.every(Number.isFinite) && skinR.data.every(Number.isFinite), `${songId} skin has non-finite values`);
  report.skinChecks += 2;
  report.samples++;
}

assert.equal(BD.songs.length, 3); // K. 191, all three movements
const ranges = { 'carmen-entracte': [100, 110], 'mozart-bassoon-andante': [200, 215], 'mozart-bassoon-rondo': [220, 232] };
const shapes = { 'carmen-entracte': [-2, 2], 'mozart-bassoon-andante': [-1, 4], 'mozart-bassoon-rondo': [-2, 3] }; // [fifths, beats per bar]
for (const song of BD.songs) {
  const [lo, hi] = ranges[song.id];
  assert(song.duration >= lo && song.duration <= hi, `${song.id} duration ${song.duration}`);
  assert(song.notes.every(n => n[2] >= 34 && n[2] <= 72), `${song.id} leaves the Bb1..C5 range`);
  assert.deepEqual(song.keySignature, { fifths: shapes[song.id][0] });
  assert.equal(song.signatures[0].numerator, shapes[song.id][1]);
  const P = BE.plan(song);

  // Dense sweep (every 40 ms), plus every note start, middle and end
  for (let t = 0; t <= song.duration; t += 0.04) checkState(song.id, BE.stateAt(P, t));
  for (const nt of P.notes) for (const u of [0, 0.5, 0.999]) {
    const S = BE.stateAt(P, nt.t0 + nt.dur * u);
    checkState(song.id, S);
    if (u === 0.5) { seenThumbs.L.add(nt.fingering.lt); seenThumbs.R.add(nt.fingering.rt); }
  }
  // Seek determinism: stateless in time
  const t0 = song.duration * 0.37, d1 = BE.stateAt(P, t0);
  BE.stateAt(P, song.duration * 0.81);
  const d2 = BE.stateAt(P, t0);
  assert.deepEqual(d1.expression, d2.expression);
  assert.deepEqual(d1.geom, d2.geom);
  assert.deepEqual(d1.handL.fingers.map(f => f.points), d2.handL.fingers.map(f => f.points));
  assert.deepEqual(d1.cameraSubjects, d2.cameraSubjects);

  // Held keys follow the plan: the thumb tip contacts the lever of the sounding note
  for (const nt of P.notes.slice(0, 40)) {
    const S = BE.stateAt(P, nt.t0 + nt.dur * 0.5);
    const fg = nt.fingering;
    if (fg.lt) assert(dist(S.handL.thumb[3], S.geom.leftThumb) < 0.0025);
    if (fg.rt) assert(dist(S.handR.thumb[3], S.geom.rightThumb) < 0.0025);
  }

  // Draw: face detail on/off pair and enough primitives, also inside an ensemble transform
  for (const wrapped of [false, true]) {
    let faceOn = 0, faceOff = 0, pieces = 0, transforms = 0;
    const count = () => { pieces++; };
    const mockR = {
      setFaceDetail: v => { if (v) faceOn++; else faceOff++; },
      withTransform: (m, fn) => { transforms++; return fn(); },
      piece: count, oriented: count, segment: count, ball: count, bone: count, dynamicMesh: count,
    };
    const S = BE.stateAt(P, song.duration * 0.3);
    if (wrapped) mockR.withTransform({ U: [1, 0, 0], V: [0, 1, 0], W: [0, 0, 1], O: [0, 0, 0] }, () => BE.draw(mockR, S, {}));
    else BE.draw(mockR, S, {});
    assert.equal(faceOn, 1, `${song.id} draw must enable face detail once`);
    assert.equal(faceOff, 1, `${song.id} draw must disable face detail once`);
    assert(pieces > 40, `${song.id} draw emitted too few primitives (${pieces})`);
    assert(transforms >= 1);
    report.drawChecks++;
    if (!wrapped) report.pieces.push(pieces);
  }
}
assert(seenThumbs.L.size >= 5 && seenThumbs.R.size >= 3, 'Songs must exercise several thumb keys on both hands');

// 3. Audio: registered voice, natural end and stopAll leave no live nodes or connections
function mockAudioContext() {
  const nodes = [];
  const param = (init = 0) => ({
    value: init, setValueAtTime(v) { this.value = v; }, linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {},
  });
  function node(source = false) {
    const n = {
      source, ended: false, connections: [], stops: 0, type: '',
      gain: param(1), frequency: param(440), detune: param(0), Q: param(1),
      connect(to) { this.connections.push(to); },
      disconnect() { this.connections = []; },
      start() {},
      stop() { this.stops++; },
      end() { if (!this.ended) { this.ended = true; this.onended?.(); } },
    };
    nodes.push(n);
    return n;
  }
  return {
    nodes, currentTime: 0, sampleRate: 44100, destination: {},
    createGain: () => node(), createBiquadFilter: () => node(), createOscillator: () => node(true),
  };
}

NewInstrumentsAudio.registerVoice('bassoon', BE.playVoice);
{
  const ctx = mockAudioContext();
  const voice = NewInstrumentsAudio.createVoice('bassoon', ctx, { volume: 0.7 });
  const shared = ctx.nodes.length;
  const song = BD.songs[0];
  voice.startNote(song, song.notes[0], 0.1, 1, null);
  const oscs = ctx.nodes.slice(shared).filter(n => n.source);
  const types = new Set(oscs.map(n => n.type));
  assert(types.has('sawtooth') && types.has('triangle'), 'Reed source must mix sawtooth and triangle');
  const filters = ctx.nodes.filter(n => n.type === 'bandpass');
  const centres = filters.map(n => n.frequency.value);
  assert(centres.some(f => f > 400 && f < 600) && centres.some(f => f > 1000 && f < 1400), `Missing dual formants (${centres})`);
  assert(voice.stats.activeVoices >= 2);
  for (const n of oscs) n.end();                      // natural end
  assert.equal(voice.stats.activeVoices, 0, 'Voices left active after natural end');
  assert(ctx.nodes.slice(shared).every(n => n.connections.length === 0), 'Natural end leaked connections');

  const before = ctx.nodes.length;
  voice.startNote(song, song.notes[1], 1.0, 1, null);
  voice.startNote(song, song.notes[2], 1.2, 1, null);
  assert(voice.stats.activeVoices >= 4);
  voice.stopAll();
  assert(ctx.nodes.slice(before).every(n => !n.source || n.stops >= 1), 'stopAll must stop every oscillator');
  for (const n of ctx.nodes) if (n.source) n.end();
  assert.equal(voice.stats.activeVoices, 0, 'Voices left active after stopAll');
  assert(ctx.nodes.slice(shared).every(n => n.connections.length === 0), 'stopAll leaked connections');
}

// 4. Cinematic catalog: 12 shots, full aspect-ratio range, subjects stay in the viewport
CinematicCamera.catalog.bassoon = BE.cameraShots;
{
  const shots = CinematicCamera.catalog.bassoon;
  assert.equal(shots.length, 12);
  assert(shots.some(s => s.offset[0] < -0.4) && shots.some(s => s.offset[0] > 0.4) && shots.some(s => s.offset[2] > 0));
  const P = BE.plan(BD.songs[0]);
  const pose = BE.stateAt(P, P.notes[20].t0 + 0.05);
  const subjects = CinematicCamera.subjects('bassoon', pose);
  for (const k of ['left', 'right', 'hands', 'leftThumb', 'bocalTip']) assert(subjects[k] && subjects[k].every(Number.isFinite), `Missing camera subject ${k}`);
  assert(dist(subjects.bocalTip, BE.LIPS) < 0.002);
  const before = JSON.stringify(subjects);
  let start = 0, frames = 0;
  for (let i = 0; i < shots.length; i++) {
    const s = shots[i];
    assert(s.duration >= 5 && s.duration <= 7);
    for (const aspect of [0.55, 0.9, 1.5, 2.4]) for (const p of [0.001, 0.5, 0.999]) {
      const q = CinematicCamera.sample('bassoon', start + s.duration * p, subjects, { aspect });
      assert.equal(q.index, i);
      assert([...q.eye, ...q.at, ...q.up].every(Number.isFinite));
      assert(dist(q.eye, q.at) >= 0.55 - 1e-9);
      const direction = q.eye.map((v, j) => (v - q.at[j]) / dist(q.eye, q.at));
      assert(Math.abs(direction.reduce((v, x, j) => v + x * q.up[j], 0)) < 0.999, 'Degenerate camera up vector');
      const vp = RecitalGL.multiply(RecitalGL.perspective(aspect), RecitalGL.look(RecitalGL.toWorld(q.eye), RecitalGL.toWorld(q.at), RecitalGL.toWorld(q.up)));
      const targets = s.subject === 'hands' ? [subjects.left, subjects.right] : [q.at];
      for (const point of targets) {
        const a = [...RecitalGL.toWorld(point), 1], v = [0, 0, 0, 0];
        for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) v[r] += vp[c * 4 + r] * a[c];
        assert(v[3] > 0 && Math.abs(v[0] / v[3]) < 1 && Math.abs(v[1] / v[3]) < 1, `Shot ${i + 1} subject outside the viewport at aspect ${aspect}`);
      }
      frames++;
    }
    const a = CinematicCamera.sample('bassoon', start + 0.2, subjects), b = CinematicCamera.sample('bassoon', start + s.duration - 0.2, subjects);
    assert(dist(a.eye, b.eye) > 0.015, 'Shot has no camera movement');
    start += s.duration;
  }
  assert.equal(CinematicCamera.sample('bassoon', start, subjects).index, 0, 'Shot cycle does not repeat');
  assert.equal(JSON.stringify(subjects), before, 'Camera moved input subject points');
  report.camera = { shots: shots.length, cycleSeconds: start, projectedFrames: frames };
}

report.maxReedLipErrMm = +report.maxReedLipErrMm.toFixed(6);
console.log(JSON.stringify(report, null, 2));
