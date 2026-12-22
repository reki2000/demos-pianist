'use strict';
const assert = require('node:assert/strict');
const { loadDist } = require('./test-support.cjs');

loadDist([
  'instruments/kin', 'instruments/bow-hand', 'instruments/hand-surface', 'instruments/figure','instruments/hand-mesh', 
  'instruments/wind-hands', 'instruments/wind-shapes', 'instruments/stick-hands', 'instruments/face', 'instruments/brass-clarinet-songs', 'instruments/harp-bass-perc-songs',
  'instruments/trombone-songs', 'instruments/trombone-model',
  'instruments/new-instruments-audio', 'instruments/new-instruments', 'cinematic-camera',
]);

const TE = window.TromboneEngine;
const TD = window.TROMBONE_DATA;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

// 1. Harmonic partial / 7-position mapping checks
for (let m = 40; m <= 74; m++) {
  const cands = TD.candidates(m);
  assert(cands.length >= 1, `Missing trombone position candidates for MIDI ${m}`);
  for (const c of cands) {
    assert(c.pos >= 1 && c.pos <= 7, `Invalid trombone position ${c.pos} for MIDI ${m}`);
    assert(c.partial >= 2 && c.partial <= 10, `Invalid partial ${c.partial} for MIDI ${m}`);
  }
}

const calPlan = TE.plan(TD.calibrationSong);
const calPositions = new Set(calPlan.notes.map(n => n.pos));
for (let p = 1; p <= 7; p++) assert(calPositions.has(p), `calibrationSong must visit position ${p}`);
const glissNotes = calPlan.notes.filter(n => n.glissTo != null);
assert(glissNotes.length >= 1, 'calibrationSong must contain an explicit glissando');

// 2. Kinematics, Pos-7 reach, slide axis alignment, held-note stability, skin & draw
const report = {
  songs: TD.songs.length,
  calibrationPositionsVisited: [...calPositions].sort((a, b) => a - b),
  samples: 0,
  maxFingerBoneErrMm: 0,
  maxThumbBoneErrMm: 0,
  maxFingertipErrMm: 0,
  maxThumbTipErrMm: 0,
  maxArmErrMm: 0,
  maxSlideAxisErrMm: 0,
  maxHeldSlideDriftMm: 0,
  pos7ArmErrMm: 0,
  skinChecks: 0,
  drawChecks: 0,
};

const K = Kin, palmarAlign = (fg, H, isR) => {
  const u0 = K.unit(K.sub(fg.points[1], fg.points[0])), u1 = K.unit(K.sub(fg.points[2], fg.points[1]));
  return K.dot(K.unit(K.cross(u0, u1)), K.mul(H.basis[0], isR ? -1 : 1));
};
const skinL = HandMesh.create();
const skinR = HandMesh.create();
const F = TE.instrumentFrame();
const axisOrigin = F.pt(0, TE.SLIDE_L, TE.BRACE_N);

function checkState(songId, S) {
  for (const [isR, H, A] of [[false, S.handL, S.armL], [true, S.handR, S.armR]]) {
    assert.equal(H.fingers.length, 4);
    for (let f = 0; f < 4; f++) {
      const fg = H.fingers[f];
      for (let j = 0; j < 3; j++) {
        const err = Math.abs(dist(fg.points[j], fg.points[j + 1]) - TE.FINGER_LEN[f][j]);
        report.maxFingerBoneErrMm = Math.max(report.maxFingerBoneErrMm, err * 1000);
        assert(err < 1e-6, `${songId} finger bone drift: ${err}`);
      }
      report.maxFingertipErrMm = Math.max(report.maxFingertipErrMm, fg.error * 1000);
      assert(fg.error < 0.002, `${songId} ${isR ? 'R' : 'L'}F${f + 1} fingertip miss ${(fg.error * 1000).toFixed(2)} mm`);
      const al = palmarAlign(fg, H, isR), pipDeg = fg.angles[1] * 180 / Math.PI;
      assert(al > 0.45, `${songId} ${isR ? 'R' : 'L'}F${f + 1} bend misaligned (${al.toFixed(2)})`);
      assert(pipDeg < 105, `${songId} ${isR ? 'R' : 'L'}F${f + 1} PIP saturated (${pipDeg.toFixed(1)} deg)`);
    }
    for (let j = 0; j < 3; j++) {
      const err = Math.abs(dist(H.thumb[j], H.thumb[j + 1]) - TE.THUMB_LEN[j]);
      report.maxThumbBoneErrMm = Math.max(report.maxThumbBoneErrMm, err * 1000);
      assert(err < 1e-6, `${songId} thumb bone drift: ${err}`);
    }
    report.maxThumbTipErrMm = Math.max(report.maxThumbTipErrMm, H.thumbInfo.error * 1000);
    assert(H.thumbInfo.error < 0.0025, `${songId} ${isR ? 'R' : 'L'} thumb miss ${(H.thumbInfo.error * 1000).toFixed(2)} mm`);

    const armErr = Math.max(
      Math.abs(dist(A.shoulder, A.elbow) - TE.ARM_LEN[0]),
      Math.abs(dist(A.elbow, A.wrist) - TE.ARM_LEN[1]),
      A.error
    );
    report.maxArmErrMm = Math.max(report.maxArmErrMm, armErr * 1000);
    if (Math.abs(S.pos - 7) < 0.01 && isR) report.pos7ArmErrMm = Math.max(report.pos7ArmErrMm, armErr * 1000);
    assert(armErr < 1e-5, `${songId} ${isR ? 'R' : 'L'} arm IK error ${armErr} at pos ${S.pos}`);
  }

  // Slide grip must lie strictly on the slide axis.
  const v = [S.geom.slideGrip[0] - axisOrigin[0], S.geom.slideGrip[1] - axisOrigin[1], S.geom.slideGrip[2] - axisOrigin[2]];
  const proj = v[0] * F.U[0] + v[1] * F.U[1] + v[2] * F.U[2];
  const perpErr = Math.hypot(v[0] - proj * F.U[0], v[1] - proj * F.U[1], v[2] - proj * F.U[2]);
  report.maxSlideAxisErrMm = Math.max(report.maxSlideAxisErrMm, perpErr * 1000);
  assert(perpErr < 1e-6, `${songId} slideGrip off-axis by ${(perpErr * 1000).toFixed(3)} mm`);

  HandMesh.update(skinL, S.handL);
  HandMesh.update(skinR, S.handR);
  assert(skinL.data.every(Number.isFinite) && skinR.data.every(Number.isFinite));
  report.skinChecks += 2;
  report.samples++;
}

assert(TD.songs.length >= 2, 'Expected at least 2 trombone repertoire pieces');
for (const song of [TD.calibrationSong, ...TD.songs]) {
  assert(song.notes.length > 10 && song.duration > 5);
  const P = TE.plan(song);

  // Sample every note in calibrationSong, plus dense samples across repertoire songs
  const step = song === TD.calibrationSong ? 1 : Math.max(1, Math.floor(P.notes.length / 32));
  for (let i = 0; i < P.notes.length; i += step) {
    const nt = P.notes[i];
    if (nt.glissTo == null) {
      const next = P.notes[i + 1];
      if (next) assert(nt.t1 - next.prepStart <= nt.dur * 0.45 + 1e-9, `${song.id} note ${i} gives up too much of its hold`);
      for (const u of [0.05, 0.5, 0.95]) {
        if (next && nt.t0 + nt.dur * u >= next.prepStart) continue; // already on the way to the next position
        const S = TE.stateAt(P, nt.t0 + nt.dur * u);
        const drift = Math.abs(S.slideS - nt.slideS);
        report.maxHeldSlideDriftMm = Math.max(report.maxHeldSlideDriftMm, drift * 1000);
        assert(drift < 0.0005, `${song.id} note ${i} slide drifted ${(drift * 1000).toFixed(2)} mm during hold`);
        checkState(song.id, S);
      }
    } else {
      const sA = TE.stateAt(P, nt.t0 + nt.dur * 0.10).slideS;
      const sB = TE.stateAt(P, nt.t0 + nt.dur * 0.55).slideS;
      const sC = TE.stateAt(P, nt.t0 + nt.dur * 0.96).slideS;
      const dir = Math.sign(nt.glissToSlideS - nt.slideS);
      assert((sB - sA) * dir > 0 && (sC - sB) * dir >= 0, `${song.id} glissando slide must move monotonically`);
      checkState(song.id, TE.stateAt(P, nt.t0 + nt.dur * 0.55));
    }
  }
  for (const frac of [0, 0.25, 0.5, 0.75, 1]) checkState(song.id, TE.stateAt(P, song.duration * frac));

  // Determinism across seek
  const d1 = TE.stateAt(P, song.duration * 0.37);
  const d2 = TE.stateAt(P, song.duration * 0.37);
  assert.deepEqual(d1.expression, d2.expression);
  assert.equal(d1.slideS, d2.slideS);

  // Draw check (with and without staticMesh)
  for (const useStatic of [false, true]) {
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
          assert(data instanceof Float32Array && data.every(Number.isFinite));
          staticCalls++;
          pieces += 10;
        },
      } : {}),
    };
    TROMBONE_INSTRUMENT.draw(mockR, TE.stateAt(P, song.duration * 0.3));
    assert.equal(faceOn, 1, `${song.id} draw must enable face detail once`);
    assert.equal(faceOff, 1, `${song.id} draw must disable face detail once`);
    assert(pieces > 40, `${song.id} draw emitted too few primitives (${pieces})`);
    if (useStatic) assert(staticCalls >= 4);
  }
  report.drawChecks++;
}

// Short inter-note gap (< 10 ms) must reach target slide position continuously without snapping at onset.
const shortGapPlan = TE.plan({ duration: 2, notes: [[0, 0.995, 46, 90], [1.0, 0.99, 45, 90]] });
assert(Math.abs(TE.stateAt(shortGapPlan, 0.9999).slideS - TE.stateAt(shortGapPlan, 1.0).slideS) < 1e-4);

// 3. Audio pitch stability (normal vs explicit glissando) and AudioNode lifecycle
function mockAudioContext() {
  const nodes = [];
  const param = (init = 0) => {
    const p = {
      value: init,
      ramps: [],
      setValueAtTime(v, t = 0) { if (t <= 0) this.value = v; },
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime(v, t) { p.ramps.push({ v, t }); },
      cancelScheduledValues() {},
      setTargetAtTime() {},
    };
    return p;
  };
  function node(source = false) {
    const n = {
      source, ended: false, connections: [], stops: 0,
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
    createGain: () => node(),
    createBiquadFilter: () => node(),
    createOscillator: () => node(true),
  };
}

{
  const ctx = mockAudioContext();
  const voice = TROMBONE_INSTRUMENT.createVoice(ctx, { volume: 0.7 });
  const sharedCount = ctx.nodes.length;

  // Normal note: no pitch ramp!
  const normalNt = TD.calibrationSong.notes[0];
  voice.startNote(TD.calibrationSong, normalNt, 0.1, 1, calPlan.notes[0]);
  const normalOscs = ctx.nodes.slice(sharedCount).filter(n => n.source);
  assert(normalOscs.length >= 2);
  for (const osc of normalOscs) assert.equal(osc.frequency.ramps.length, 0, 'Normal trombone note must not glissando pitch');
  for (const n of normalOscs) n.end();
  assert.equal(voice.stats.activeVoices, 0);
  assert(ctx.nodes.slice(sharedCount).every(n => n.connections.length === 0), 'Normal note leaked connections');

  // Explicit glissando note: pitch ramps to glissTo even when scheduled in the future!
  const beforeGliss = ctx.nodes.length;
  const gIdx = glissNotes[0].i;
  voice.startNote(TD.calibrationSong, TD.calibrationSong.notes[gIdx], 1.0, 1, glissNotes[0]);
  const glissOscs = ctx.nodes.slice(beforeGliss).filter(n => n.source);
  const glissEndF = mtof(glissNotes[0].glissTo);
  assert(glissOscs[0].frequency.ramps.length === 1, 'Explicit glissando must ramp pitch');
  assert(Math.abs(glissOscs[0].frequency.ramps[0].v - glissEndF) < 0.05);
  assert(Math.abs(glissOscs[2].frequency.ramps[0].v - glissEndF * 2) < 0.10, 'Octave oscillator lost octave ratio');

  // Early stopAll disconnects everything
  voice.stopAll();
  for (const n of ctx.nodes) if (n.source) n.end();
  assert.equal(voice.stats.activeVoices, 0);
  assert(ctx.nodes.slice(sharedCount).every(n => n.connections.length === 0), 'stopAll leaked connections');
}

// 4. Cinematic camera subject tracking check
const samplePose = TE.stateAt(calPlan, calPlan.notes[6].t0 + 0.1);
const subs = CinematicCamera.subjects('trombone', samplePose);
assert(subs.slideGrip && subs.slideGrip.every(Number.isFinite));
assert(subs.bellMouth && subs.bellMouth.every(Number.isFinite));
assert.equal(CinematicCamera.catalog.trombone.length, 12);
for (let i = 0; i < 12; i++) {
  const shot = CinematicCamera.sample('trombone', i * 6 + 1, subs, { aspect: 1.5 });
  assert([...shot.eye, ...shot.at, ...shot.up].every(Number.isFinite));
}

console.log(JSON.stringify(report, null, 2));
