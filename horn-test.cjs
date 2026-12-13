'use strict';
const assert = require('node:assert/strict');
const { loadDist } = require('./test-support.cjs');

loadDist([
  'instruments/kin', 'instruments/bow-hand', 'instruments/hand-surface', 'instruments/violin-skin',
  'instruments/wind-hands', 'instruments/brass-clarinet-songs', 'instruments/harp-bass-perc-songs',
  'instruments/trombone-songs', 'instruments/trombone-model',
  'instruments/horn-songs', 'instruments/horn-model',
  'instruments/new-instruments-audio', 'instruments/new-instruments', 'cinematic-camera',
]);

const HE = window.HornEngine;
const HD = window.HORN_DATA;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// 1. F/Bb double horn fingering & F-horn transposition checks
for (let m = 41; m <= 77; m++) {
  const f = HD.hornFingering(m);
  assert(f && typeof f.tb === 'number' && typeof f.v1 === 'number' && typeof f.v2 === 'number' && typeof f.v3 === 'number');
  if (m <= 60) assert.equal(f.tb, 0, `MIDI ${m} should use F side (tb=0)`);
  else assert.equal(f.tb, 1, `MIDI ${m} should use Bb thumb side (tb=1)`);
  const lbl = HD.hornLabel(m);
  assert(typeof lbl === 'string' && lbl.length > 0);
  if (m >= 61) assert(lbl.startsWith('T'), `MIDI ${m} label ${lbl} should start with T`);
  assert.equal(HD.concertToWrittenF(m), m + 7);
}

// 2. Kinematics, mouthpiece contact, bell hand placement, static mesh, skin & draw
const report = {
  songs: HD.songs.length,
  samples: 0,
  maxFingerBoneErrMm: 0,
  maxThumbBoneErrMm: 0,
  maxFingertipErrMm: 0,
  maxThumbTipErrMm: 0,
  maxArmErrMm: 0,
  mouthpieceGapMm: 0,
  bellHandOffsetMm: 0,
  skinChecks: 0,
  drawChecks: 0,
  meshStats: HE.meshStats(),
};

const K = Kin, palmarAlign = (fg, H, isR) => {
  const u0 = K.unit(K.sub(fg.points[1], fg.points[0])), u1 = K.unit(K.sub(fg.points[2], fg.points[1]));
  return K.dot(K.unit(K.cross(u0, u1)), K.mul(H.basis[0], isR ? -1 : 1));
};
const skinL = ViolinFingerSkin.create(false, true, true, true, 3);
const skinR = ViolinFingerSkin.create(false, true, false, true, 3);
skinL.thumb.skinBaseT = 0.90; skinR.thumb.skinBaseT = 0.90;
skinL.fingerSkinBaseT = 0.18; skinR.fingerSkinBaseT = 0.18;

assert(HD.songs.length >= 2, 'Expected at least 2 horn pieces');
for (const song of HD.songs) {
  assert(song.notes.length > 10 && song.duration > 5);
  assert.equal(song.writtenTranspose, 7);
  const P = HE.plan(song);
  const times = [0, song.duration * 0.25, song.duration * 0.5, song.duration * 0.75, song.duration];
  const count = Math.min(song.notes.length, 28);
  for (let i = 0; i < count; i++) {
    const n = song.notes[Math.floor(i * song.notes.length / count)];
    times.push(n[0] + n[1] * 0.5);
  }

  for (const t of times) {
    const S = HE.stateAt(P, t);
    const mpGap = dist(S.geom.mouthpieceTip, HE.LIPS) * 1000;
    report.mouthpieceGapMm = Math.max(report.mouthpieceGapMm, mpGap);
    assert(mpGap < 2.0, `${song.id} mouthpiece gap ${mpGap.toFixed(2)} mm`);

    const bellDist = dist(S.geom.bellHand, HE.BELL_CENTER) * 1000;
    report.bellHandOffsetMm = Math.max(report.bellHandOffsetMm, bellDist);
    assert(bellDist < 95, `${song.id} right hand outside bell flare (${bellDist.toFixed(1)} mm)`);

    for (const [isR, H, A] of [[false, S.handL, S.armL], [true, S.handR, S.armR]]) {
      assert.equal(H.fingers.length, 4);
      for (let f = 0; f < 4; f++) {
        const fg = H.fingers[f];
        for (let j = 0; j < 3; j++) {
          const err = Math.abs(dist(fg.points[j], fg.points[j + 1]) - HE.FINGER_LEN[f][j]);
          report.maxFingerBoneErrMm = Math.max(report.maxFingerBoneErrMm, err * 1000);
          assert(err < 1e-6, `${song.id} finger bone drift: ${err}`);
        }
        report.maxFingertipErrMm = Math.max(report.maxFingertipErrMm, fg.error * 1000);
        assert(fg.error < 0.002, `${song.id} ${isR ? 'R' : 'L'}F${f + 1} fingertip miss ${(fg.error * 1000).toFixed(2)} mm`);
        const al = palmarAlign(fg, H, isR), pipDeg = fg.angles[1] * 180 / Math.PI;
        assert(al > 0.45, `${song.id} ${isR ? 'R' : 'L'}F${f + 1} bend misaligned (${al.toFixed(2)})`);
        assert(pipDeg < 105, `${song.id} ${isR ? 'R' : 'L'}F${f + 1} PIP saturated (${pipDeg.toFixed(1)} deg)`);
      }
      for (let j = 0; j < 3; j++) {
        const err = Math.abs(dist(H.thumb[j], H.thumb[j + 1]) - HE.THUMB_LEN[j]);
        report.maxThumbBoneErrMm = Math.max(report.maxThumbBoneErrMm, err * 1000);
        assert(err < 1e-6, `${song.id} thumb bone drift: ${err}`);
      }
      report.maxThumbTipErrMm = Math.max(report.maxThumbTipErrMm, H.thumbInfo.error * 1000);
      assert(H.thumbInfo.error < 0.0025, `${song.id} ${isR ? 'R' : 'L'} thumb miss ${(H.thumbInfo.error * 1000).toFixed(2)} mm`);

      const armErr = Math.max(
        Math.abs(dist(A.shoulder, A.elbow) - HE.ARM_LEN[0]),
        Math.abs(dist(A.elbow, A.wrist) - HE.ARM_LEN[1]),
        A.error
      );
      report.maxArmErrMm = Math.max(report.maxArmErrMm, armErr * 1000);
      assert(armErr < 1e-5, `${song.id} ${isR ? 'R' : 'L'} arm IK error ${armErr}`);
    }

    ViolinFingerSkin.update(skinL, S.handL);
    ViolinFingerSkin.update(skinR, S.handR);
    assert(skinL.data.every(Number.isFinite) && skinR.data.every(Number.isFinite));
    report.skinChecks += 2;
    report.samples++;
  }

  // Seek determinism
  const d1 = HE.stateAt(P, song.duration * 0.41);
  const d2 = HE.stateAt(P, song.duration * 0.41);
  assert.deepEqual(d1.expression, d2.expression);
  assert.deepEqual(d1.keys, d2.keys);

  // Draw check (with and without staticMesh)
  for (const useStatic of [true, false]) {
    let faceOn = 0, faceOff = 0, pieces = 0, staticCalls = 0;
    const mockR = {
      setFaceDetail: v => { if (v) faceOn++; else faceOff++; },
      withTransform: (m, fn) => fn(),
      piece: () => { pieces++; },
      oriented: () => { pieces++; },
      segment: () => { pieces++; },
      ball: () => { pieces++; },
      bone: () => { pieces++; },
      dynamicMesh: () => { pieces++; },
      ...(useStatic ? {
        staticMesh: data => {
          assert(data.every(Number.isFinite));
          staticCalls++;
          pieces += 20;
        },
      } : {}),
    };
    HORN_INSTRUMENT.draw(mockR, HE.stateAt(P, song.duration * 0.3));
    assert.equal(faceOn, 1);
    assert.equal(faceOff, 1);
    assert(pieces > 40, `${song.id} draw emitted too few primitives (${pieces})`);
    if (useStatic) assert.equal(staticCalls, 2);
  }
  report.drawChecks++;
}

// 3. Audio lifecycle via NewInstrumentsAudio.registerVoice('horn', HornEngine.playVoice)
{
  const nodes = [];
  const param = (init = 0) => ({ value: init, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} });
  function node(source = false) {
    const n = {
      source, ended: false, connections: [], stops: 0,
      gain: param(1), frequency: param(440), detune: param(0), Q: param(1),
      connect(to) { this.connections.push(to); },
      disconnect() { this.connections = []; },
      start() {}, stop() { this.stops++; },
      end() { if (!this.ended) { this.ended = true; this.onended?.(); } },
    };
    nodes.push(n);
    return n;
  }
  const ctx = {
    nodes, currentTime: 0, sampleRate: 44100, destination: {},
    createGain: () => node(), createBiquadFilter: () => node(), createOscillator: () => node(true),
  };
  const voice = HORN_INSTRUMENT.createVoice(ctx, { volume: 0.7 });
  const sharedCount = nodes.length;
  for (let i = 0; i < 40; i++) voice.startNote(HD.songs[0], HD.songs[0].notes[i % HD.songs[0].notes.length], i * 0.1, 1);
  for (const n of nodes) if (n.source) n.end();
  assert.equal(voice.stats.activeVoices, 0);
  assert(nodes.slice(sharedCount).every(n => n.connections.length === 0));
  for (let i = 0; i < 10; i++) voice.startNote(HD.songs[1], HD.songs[1].notes[i], i * 0.1, 1);
  voice.stopAll();
  for (const n of nodes) if (n.source) n.end();
  assert.equal(voice.stats.activeVoices, 0);
  assert(nodes.slice(sharedCount).every(n => n.connections.length === 0));
}

// 4. Cinematic camera check
const hPlan = HE.plan(HD.songs[0]);
const hSubs = CinematicCamera.subjects('horn', HE.stateAt(hPlan, 1.0));
assert(hSubs.valves && hSubs.valves.every(Number.isFinite));
assert(hSubs.bellHand && hSubs.bellHand.every(Number.isFinite));
assert.equal(CinematicCamera.catalog.horn.length, 12);
for (let i = 0; i < 12; i++) {
  const shot = CinematicCamera.sample('horn', i * 6 + 1, hSubs, { aspect: 1.5 });
  assert([...shot.eye, ...shot.at, ...shot.up].every(Number.isFinite));
}

console.log(JSON.stringify(report, null, 2));
