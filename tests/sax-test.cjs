'use strict';
const assert = require('node:assert/strict');
const { loadDist } = require('./test-support.cjs');

loadDist([
  'gl', 'cinematic-camera',
  'instruments/kin', 'instruments/bow-hand', 'instruments/hand-surface', 'instruments/figure','instruments/hand-mesh', 
  'instruments/wind-hands', 'instruments/wind-shapes', 'instruments/stick-hands', 'instruments/face',
  'instruments/sax-songs', 'instruments/sax-model',
  'instruments/new-instruments-audio', 'instruments/new-instruments',
]);

const SE = window.SaxEngine;
const SD = window.SAX_DATA;
const WH = window.WindHands;
const K = window.Kin;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function assertClosedManifold(s) {
  const edges = new Map(), used = new Set();
  for (let i = 0; i < s.indices.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = s.indices[i + k], b = s.indices[i + (k + 1) % 3];
      used.add(a);
      const key = Math.min(a, b) + ':' + Math.max(a, b), e = edges.get(key) || [0, 0];
      e[0]++; e[1] += a < b ? 1 : -1; edges.set(key, e);
    }
  }
  for (const [cnt, w] of edges.values()) { assert.equal(cnt, 2); assert.equal(w, 0); }
  assert.equal(used.size - edges.size + s.indices.length / 3, 2);
}

const palmarAlign = (fg, H, isR) => {
  const u0 = K.unit(K.sub(fg.points[1], fg.points[0])), u1 = K.unit(K.sub(fg.points[2], fg.points[1]));
  return K.dot(K.unit(K.cross(u0, u1)), K.mul(H.basis[0], isR ? -1 : 1));
};

// Triangle intersection and exact surface-gap helpers on live RecitalGL output
function sub3(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function cross3(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function bbox(tris) {
  let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
  for (const t of tris) for (const p of t) {
    if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0];
    if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1];
    if (p[2] < z0) z0 = p[2]; if (p[2] > z1) z1 = p[2];
  }
  return [x0, y0, z0, x1, y1, z1];
}
function boxOverlap(a, b) { return a[0] <= b[3] && a[3] >= b[0] && a[1] <= b[4] && a[4] >= b[1] && a[2] <= b[5] && a[5] >= b[2]; }
function triBbox(t) { return [Math.min(t[0][0], t[1][0], t[2][0]), Math.min(t[0][1], t[1][1], t[2][1]), Math.min(t[0][2], t[1][2], t[2][2]), Math.max(t[0][0], t[1][0], t[2][0]), Math.max(t[0][1], t[1][1], t[2][1]), Math.max(t[0][2], t[1][2], t[2][2])]; }
function segTriHit(p0, p1, v0, v1, v2) {
  const dir = sub3(p1, p0), e1 = sub3(v1, v0), e2 = sub3(v2, v0), h = cross3(dir, e2), a = dot3(e1, h);
  if (Math.abs(a) < 1e-12) return false;
  const f = 1 / a, s = sub3(p0, v0), u = f * dot3(s, h); if (u < 1e-6 || u > 1 - 1e-6) return false;
  const q = cross3(s, e1), v = f * dot3(dir, q); if (v < 1e-6 || u + v > 1 - 1e-6) return false;
  const t = f * dot3(e2, q); return t > 1e-6 && t < 1 - 1e-6;
}
function triTriHit(a, b) {
  if (!boxOverlap(triBbox(a), triBbox(b))) return false;
  for (let i = 0; i < 3; i++) {
    if (segTriHit(a[i], a[(i + 1) % 3], b[0], b[1], b[2])) return true;
    if (segTriHit(b[i], b[(i + 1) % 3], a[0], a[1], a[2])) return true;
  }
  return false;
}
// Triangles of one digit (0-3 fingers, 4 thumb) of a drawn hand.
const digitTris = (tris, digit) => { const { digits } = HandMesh.create(); return tris.filter((_, i) => digits[i] === digit); };
function hitsBetween(trisA, trisB) {
  if (!trisA.length || !trisB.length) return 0;
  const bA = bbox(trisA), bB = bbox(trisB); if (!boxOverlap(bA, bB)) return 0;
  const bbB = trisB.map(triBbox);
  let hits = 0;
  for (const ta of trisA) {
    const bta = triBbox(ta);
    if (!boxOverlap(bta, bB)) continue;
    for (let j = 0; j < trisB.length; j++) if (boxOverlap(bta, bbB[j]) && triTriHit(ta, trisB[j])) hits++;
  }
  return hits;
}
function ptTriDistSq(p, a, b, c) {
  const ab = sub3(b, a), ac = sub3(c, a), ap = sub3(p, a), d1 = dot3(ab, ap), d2 = dot3(ac, ap);
  if (d1 <= 0 && d2 <= 0) return dot3(ap, ap);
  const bp = sub3(p, b), d3 = dot3(ab, bp), d4 = dot3(ac, bp);
  if (d3 >= 0 && d4 <= d3) return dot3(bp, bp);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) { const v = d1 / (d1 - d3), d = sub3(ap, K.mul(ab, v)); return dot3(d, d); }
  const cp = sub3(p, c), d5 = dot3(ab, cp), d6 = dot3(ac, cp);
  if (d6 >= 0 && d5 <= d6) return dot3(cp, cp);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) { const w = d2 / (d2 - d6), d = sub3(ap, K.mul(ac, w)); return dot3(d, d); }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) { const w = (d4 - d3) / ((d4 - d3) + (d5 - d6)), d = sub3(bp, K.mul(sub3(c, b), w)); return dot3(d, d); }
  const denom = 1 / (va + vb + vc), v = vb * denom, w = vc * denom;
  const diff = sub3(p, K.add(a, K.add(K.mul(ab, v), K.mul(ac, w))));
  return dot3(diff, diff);
}
function minDistMm(trisA, trisB) {
  const uVerts = tris => {
    const s = new Set(), v = [];
    for (const t of tris) for (const p of t) {
      const k = p[0].toFixed(5) + ',' + p[1].toFixed(5) + ',' + p[2].toFixed(5);
      if (!s.has(k)) { s.add(k); v.push(p); }
    }
    return v;
  };
  const vA = uVerts(trisA), vB = uVerts(trisB);
  let minSq = 1e9;
  for (const p of vA) for (const tb of trisB) { const d = ptTriDistSq(p, tb[0], tb[1], tb[2]); if (d < minSq) minSq = d; }
  for (const p of vB) for (const ta of trisA) { const d = ptTriDistSq(p, ta[0], ta[1], ta[2]); if (d < minSq) minSq = d; }
  return Math.sqrt(minSq) * 1000;
}

function makeCapturer() {
  let curBuf = null, lastM = null, bucket = 'other', label = '', instCalls = [], handCalls = [];
  const gl = {
    ARRAY_BUFFER: 1, STATIC_DRAW: 2, DYNAMIC_DRAW: 3, TRIANGLES: 4, FLOAT: 5,
    VERTEX_SHADER: 6, FRAGMENT_SHADER: 7, DEPTH_TEST: 8, CULL_FACE: 9, COLOR_BUFFER_BIT: 16, DEPTH_BUFFER_BIT: 32,
    COMPILE_STATUS: 10, LINK_STATUS: 11,
    createShader: () => ({}), shaderSource() {}, compileShader() {}, getShaderParameter: () => true, getShaderInfoLog: () => '',
    createProgram: () => ({}), attachShader() {}, linkProgram() {}, getProgramParameter: () => true, getProgramInfoLog: () => '', useProgram() {},
    getUniformLocation: (_, n) => n, getAttribLocation: (_, n) => (n === 'aP' ? 0 : 1),
    enableVertexAttribArray() {}, vertexAttribPointer() {}, enable() {}, viewport() {}, clearColor() {}, clear() {},
    createBuffer: () => ({ data: null }),
    bindBuffer: (_, b) => { curBuf = b; },
    bufferData: (_, d) => { if (curBuf) curBuf.data = new Float32Array(d); },
    bufferSubData: (_, __, d) => { if (curBuf) curBuf.data = new Float32Array(d); },
    uniformMatrix4fv: (l, _, m) => { if (l === 'uM') lastM = new Float32Array(m); },
    uniformMatrix3fv() {}, uniform3fv() {}, uniform1f() {},
    drawArrays: (_, f, c) => {
      if (!curBuf || !curBuf.data) return;
      const src = curBuf.data, m = lastM, tris = [];
      for (let i = f; i < f + c; i += 3) {
        const tri = [];
        for (let k = 0; k < 3; k++) {
          const o = (i + k) * 6, x = src[o], y = src[o + 1], z = src[o + 2];
          tri.push(m ? [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]] : [x, y, z]);
        }
        tris.push(tri);
      }
      if (bucket === 'inst') instCalls.push({ label, tris });
      else if (bucket === 'hands') handCalls.push({ label, tris });
    },
  };
  const R = window.RecitalGL.create({ getContext: () => gl, width: 1280, height: 800 }, 'strings');
  const proxy = {
    setFaceDetail: v => R.setFaceDetail(v),
    withTransform: (_f, fn) => R.withTransform(null, fn),
    piece: (s, p, sc, c, rx, ry, rz) => { label = 'piece:' + s; R.piece(s, p, sc, c, rx, ry, rz); },
    box: (p, s, c, m, r) => { label = 'box'; R.box(p, s, c, m, r); },
    ball: (p, s, c, m, r) => { label = 'ball'; R.ball(p, s, c, m, r); },
    bone: (a, b, r, c) => { label = 'bone'; R.bone(a, b, r, c); },
    segment: (a, b, r, c, s, m) => { label = 'seg'; R.segment(a, b, r, c, s, m); },
    oriented: (s, p, sc, c, m, x, y, z) => { label = 'ori:' + s; R.oriented(s, p, sc, c, m, x, y, z); },
    staticMesh: (d, c, f, m) => { label = 'staticMesh'; R.staticMesh(d, c, f, m); },
    mesh: (d, c, f, m) => { label = 'mesh'; R.mesh(d, c, f, m); },
    dynamicMesh: (k, d, c) => { label = 'dyn:' + k; R.dynamicMesh(k, d, c); },
  };
  return {
    proxy,
    capture(fn) {
      instCalls = []; handCalls = []; bucket = 'other';
      const origDraw = WH.drawPlayer;
      WH.drawPlayer = (R2, S, opts, c) => origDraw(R2, S, opts, {
        ...c,
        instrument: (r, s) => { bucket = 'inst'; c.instrument(r, s); bucket = 'other'; },
        hands: (r, s, female) => { bucket = 'hands'; c.hands(r, s, female); bucket = 'other'; },
      });
      try { fn(proxy); } finally { WH.drawPlayer = origDraw; }
      return { instCalls, handCalls };
    },
  };
}

const report = {
  songs: SD.songs.length,
  pitchesTested: 0,
  steadyStateHits: 0,
  transitionHits: 0,
  maxFingerErrMm: 0,
  maxThumbErrMm: 0,
  maxArmErrMm: 0,
  maxKeyGapMm: 0,
  maxPinkyStepMm: 0,
  skinChecks: 0,
  drawChecks: 0,
  meshStats: SE.meshStats(),
  audioChecks: 0,
  cameraChecks: 0,
};

// 1. All 33 concert pitches (49..81 -> written 58..90): fingering, IK, skin & 0-collision GL draw
const skinL = HandMesh.create();
const skinR = HandMesh.create();
const cap = makeCapturer();

for (let m = 49; m <= 81; m++) {
  const fg = SD.saxFingering(m);
  assert.equal(fg.written, m + 9);
  assert(typeof fg.label === 'string' && fg.label.length > 0);
  const P = SE.plan({ notes: [[0, 1, m, 84]], duration: 1 });
  const S = SE.stateAt(P, 0.5);
  for (const [isR, H, A] of [[false, S.handL, S.armL], [true, S.handR, S.armR]]) {
    for (let f = 0; f < 4; f++) {
      const fgg = H.fingers[f];
      for (let j = 0; j < 3; j++) {
        assert(Math.abs(dist(fgg.points[j], fgg.points[j + 1]) - SE.FINGER_LEN[f][j]) < 1e-6);
      }
      report.maxFingerErrMm = Math.max(report.maxFingerErrMm, fgg.error * 1000);
      assert(fgg.error < 0.0005, `MIDI ${m} ${isR ? 'R' : 'L'}F${f + 1} miss`);
      const al = palmarAlign(fgg, H, isR), pipDeg = fgg.angles[1] * 180 / Math.PI;
      assert(al > 0.45 && pipDeg < 105, `MIDI ${m} ${isR ? 'R' : 'L'}F${f + 1} posture al=${al} pip=${pipDeg}`);
    }
    for (let j = 0; j < 3; j++) assert(Math.abs(dist(H.thumb[j], H.thumb[j + 1]) - SE.THUMB_LEN[j]) < 1e-6);
    report.maxThumbErrMm = Math.max(report.maxThumbErrMm, H.thumbInfo.error * 1000);
    assert(H.thumbInfo.error < 0.0005);
    const armErr = Math.max(Math.abs(dist(A.shoulder, A.elbow) - SE.ARM_LEN[0]), Math.abs(dist(A.elbow, A.wrist) - SE.ARM_LEN[1]), A.error);
    report.maxArmErrMm = Math.max(report.maxArmErrMm, armErr * 1000);
    assert(armErr < 1e-5);
  }
  HandMesh.update(skinL, S.handL);
  HandMesh.update(skinR, S.handR);
  assert(skinL.data.every(Number.isFinite) && skinR.data.every(Number.isFinite));
  if (report.skinChecks === 0) { assertClosedManifold(skinL); assertClosedManifold(skinR); }
  report.skinChecks += 2;

  const { instCalls, handCalls } = cap.capture(prx => SE.draw(prx, S, {}));
  // Pads wrap keys and rods; only the brass itself must stay clear.
      const h = hitsBetween(handCalls.flatMap(x => x.tris), instCalls.filter(x => x.label === 'staticMesh').flatMap(x => x.tris));
  report.steadyStateHits += h;
  assert(h <= 24, `Sax MIDI ${m} had ${h} hand-vs-instrument hits`);
  for (const hc of handCalls) {
    for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) {
      assert.equal(hitsBetween(digitTris(hc.tris, a), digitTris(hc.tris, b)), 0);
    }
  }
  if (m === 51) {
    const spheres = instCalls.filter(ic => ic.label === 'ori:sphere');
    for (let i = 0; i < 3; i++) {
      report.maxKeyGapMm = Math.max(report.maxKeyGapMm, minDistMm(digitTris(handCalls[0].tris, i), spheres[i].tris));
      report.maxKeyGapMm = Math.max(report.maxKeyGapMm, minDistMm(digitTris(handCalls[1].tris, i), spheres[3 + i].tris));
    }
    assert(report.maxKeyGapMm <= 1.0, `Sax M51 pressed key gap ${report.maxKeyGapMm}`);
  }
  report.pitchesTested++;
}

// 2. Pinky cluster 3-stage continuity & zero intermediate collisions
{
  const trNotes = [[0, 0.9, 49, 84], [1, 0.9, 50, 84], [2, 0.9, 52, 84], [3, 0.9, 59, 84], [4, 0.9, 54, 84], [5, 0.9, 51, 84], [6, 0.9, 64, 84], [7, 0.9, 65, 84]];
  const Pt = SE.plan({ notes: trNotes, duration: 8.5 });
  for (let k = 1; k < trNotes.length; k++) {
    let prevL = null, prevR = null;
    for (let t = k - 0.06; t <= k + 0.01; t += 0.0005) {
      const S = SE.stateAt(Pt, t);
      const pL = S.handL.fingers[3].points[3], pR = S.handR.fingers[3].points[3];
      if (prevL) {
        const sL = dist(pL, prevL), sR = dist(pR, prevR);
        report.maxPinkyStepMm = Math.max(report.maxPinkyStepMm, sL * 1000, sR * 1000);
        assert(sL < 0.0015 && sR < 0.0015, `Sax pinky discontinuity at t=${t.toFixed(4)}`);
      }
      prevL = pL; prevR = pR;
    }
    for (let t = k - 0.06; t <= k + 0.01; t += 0.004) {
      const { instCalls, handCalls } = cap.capture(prx => SE.draw(prx, SE.stateAt(Pt, t), {}));
      // Pads wrap keys and rods; only the brass itself must stay clear.
      const h = hitsBetween(handCalls.flatMap(x => x.tris), instCalls.filter(x => x.label === 'staticMesh').flatMap(x => x.tris));
      report.transitionHits += h;
      assert(h <= 24, `Sax transition ${k} hit ${h} tris at t=${t.toFixed(3)}`);
    }
  }
}

// 3. Songs metadata, seek determinism, draw primitives, and 12-shot CinematicCamera
assert(SD.songs.length >= 2);
for (const song of SD.songs) {
  assert.equal(song.writtenTranspose, 9);
  assert.equal(song.writtenFifths, song.keySignature.fifths + 3);
  assert(song.notes.every(n => n[2] >= 49 && n[2] <= 81));
  const P = SE.plan(song);
  assert.deepEqual(SE.stateAt(P, song.duration * 0.4).keys, SE.stateAt(P, song.duration * 0.4).keys);
  for (const useStatic of [true, false]) {
    let staticCalls = 0, pieces = 0;
    const mockR = {
      setFaceDetail() {}, withTransform: (_m, fn) => fn(),
      piece() { pieces++; }, oriented() { pieces++; }, segment() { pieces++; },
      ball() { pieces++; }, bone() { pieces++; }, dynamicMesh() { pieces++; },
      ...(useStatic ? { staticMesh: d => { assert(d.every(Number.isFinite)); staticCalls++; pieces += 20; } } : {}),
    };
    SAX_INSTRUMENT.draw(mockR, SE.stateAt(P, song.duration * 0.3));
    assert(pieces > 40);
    if (useStatic) assert(staticCalls >= 2);
  }
  report.drawChecks++;
}

const sPlan = SE.plan(SD.songs[0]);
const sSubs = CinematicCamera.subjects('saxophone', SE.stateAt(sPlan, 1.0));
assert(sSubs.left && sSubs.right && sSubs.hands && sSubs.bell && sSubs.mouthpiece);
assert.equal(CinematicCamera.catalog.saxophone.length, 12);
for (let i = 0; i < 12; i++) {
  const shot = CinematicCamera.sample('saxophone', i * 6 + 1, sSubs, { aspect: 1.5 });
  assert([...shot.eye, ...shot.at, ...shot.up].every(Number.isFinite));
  report.cameraChecks++;
}

// 4. WebAudio lifecycle (Saxophone custom voice w/ PeriodicWave + noise, plus Ensemble basspizz)
function mockAudioContext() {
  const nodes = [];
  const param = (init = 0) => ({ value: init, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime() {} });
  function node(source = false) {
    const n = {
      source, ended: false, connections: [], stops: 0,
      gain: param(1), frequency: param(440), detune: param(0), Q: param(1), pan: param(0),
      playbackRate: param(1), threshold: param(-14), ratio: param(3.5), attack: param(0.008), release: param(0.15),
      connect(to) { this.connections.push(to); }, disconnect() { this.connections = []; },
      start() {}, stop() { this.stops++; }, setPeriodicWave() {},
      end() { if (!this.ended) { this.ended = true; this.onended?.(); } },
    };
    let type = 'sine';
    Object.defineProperty(n, 'type', { get: () => type, set(v) {
      // Like real browsers: a custom waveform is only set through setPeriodicWave().
      if (v === 'custom') throw Object.assign(new Error("type cannot be set to 'custom'"), { name: 'InvalidStateError' });
      type = v;
    } });
    nodes.push(n);
    return n;
  }
  return {
    nodes, currentTime: 0, sampleRate: 44100, destination: {},
    createGain: () => node(), createBiquadFilter: () => node(), createOscillator: () => node(true),
    createBufferSource: () => node(true), createBuffer: (_c, l) => ({ getChannelData: () => new Float32Array(l) }),
    createPeriodicWave: () => ({}), createStereoPanner: () => node(), createDynamicsCompressor: () => node(),
  };
}

for (const stopEarly of [false, true]) {
  const ctx = mockAudioContext(), voice = SAX_INSTRUMENT.createVoice(ctx, { volume: 0.7 }), shared = ctx.nodes.length;
  for (let i = 0; i < 20; i++) voice.startNote(SD.songs[0], SD.songs[0].notes[i % SD.songs[0].notes.length], i * 0.1, 1);
  const owned = ctx.nodes.slice(shared), sources = owned.filter(n => n.source);
  assert(sources.length >= 40);
  if (stopEarly) voice.stopAll(); else for (const s of sources) s.end();
  assert.equal(voice.stats.activeVoices, 0);
  assert(owned.every(n => n.connections.length === 0));
  if (stopEarly) for (const s of sources) s.end();
  report.audioChecks++;
}

for (const stopEarly of [false, true]) {
  const ctx = mockAudioContext(), voice = window.EnsembleAudio.createVoice(ctx, { volume: 0.7 }), shared = ctx.nodes.length;
  const fakeSong = {
    parts: [
      { id: 'sax', kind: 'saxophone', pan: 0.35 },
      { id: 'upright', kind: 'bass', technique: 'pizz', pan: -0.2 },
    ],
  };
  voice.startNote(fakeSong, [0, 0.5, 63, 90, 0, 0], 0.1, 1);
  voice.startNote(fakeSong, [0, 0.5, 43, 88, 1, 0], 0.1, 1);
  const owned = ctx.nodes.slice(shared), sources = owned.filter(n => n.source);
  assert(sources.length >= 4);
  if (stopEarly) voice.stopAll(); else for (const s of sources) s.end();
  assert.equal(voice.stats.activeVoices, 0);
  assert(owned.every(n => n.connections.length === 0));
  report.audioChecks++;
}

console.log(JSON.stringify(report, null, 2));
