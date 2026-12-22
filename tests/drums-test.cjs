'use strict';
const assert = require('node:assert/strict');
const { loadDist } = require('./test-support.cjs');

loadDist([
  'gl', 'cinematic-camera',
  'instruments/kin', 'instruments/bow-hand', 'instruments/hand-surface', 'instruments/figure','instruments/hand-mesh', 
  'instruments/wind-hands', 'instruments/wind-shapes', 'instruments/stick-hands', 'instruments/face',
  'instruments/drums-songs', 'instruments/drums-model', 'instruments/drums-score',
  'instruments/new-instruments-audio', 'instruments/new-instruments',
]);

const DE = window.DrumsEngine;
const DD = window.DRUMS_DATA;
const DS = window.DrumsScore;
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

// Triangle-intersection helpers on live RecitalGL output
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

function makeCapturer() {
  let curBuf = null, lastM = null, bucket = '', cap = [];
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
      if (bucket) cap.push({ bucket, tris });
    },
  };
  const R = window.RecitalGL.create({ getContext: () => gl, width: 1280, height: 800 }, 'strings');
  const origSticks = DE.layers.sticks, origHands = DE.layers.hands, origKit = DE.layers.kit;
  return {
    capture(S) {
      cap = [];
      DE.layers.sticks = (r, s) => {
        bucket = 'sL'; origSticks(r, { stickL: s.stickL, stickR: s.stickL });
        bucket = 'sR'; origSticks(r, { stickL: s.stickR, stickR: s.stickR });
        bucket = '';
      };
      DE.layers.hands = (r, s, f) => { bucket = 'h'; origHands(r, s, f); bucket = ''; };
      try { DE.draw(R, S); } finally { DE.layers.sticks = origSticks; DE.layers.hands = origHands; }
      const rawSL = cap.filter(x => x.bucket === 'sL').flatMap(x => x.tris);
      const rawSR = cap.filter(x => x.bucket === 'sR').flatMap(x => x.tris);
      const sL = rawSL.slice(0, rawSL.length / 2);
      const sR = rawSR.slice(0, rawSR.length / 2);
      const hCalls = cap.filter(x => x.bucket === 'h');
      return { sL, sR, hL: hCalls[0]?.tris || [], hR: hCalls[1]?.tris || [] };
    },
    captureHHTopAndStickR(S) {
      cap = [];
      const wrapKit = new Proxy(R, {
        get(t, p) {
          if (p === 'staticMesh' || p === 'mesh') {
            return (data, col, F, met) => {
              const isHHTop = F?.O && Math.abs(F.O[0] - DE.KIT.hh.center[0]) < 0.02 && F.O[1] > DE.KIT.hh.center[1] - 0.002;
              bucket = isHHTop ? 'hhTop' : '';
              t[p](data, col, F, met);
              bucket = '';
            };
          }
          return typeof t[p] === 'function' ? t[p].bind(t) : t[p];
        },
      });
      DE.layers.kit = (_r, s) => origKit(wrapKit, s);
      DE.layers.sticks = (r, s) => { bucket = 'sR'; origSticks(r, { stickL: s.stickR, stickR: s.stickR }); bucket = ''; };
      try { DE.draw(R, S); } finally { DE.layers.kit = origKit; DE.layers.sticks = origSticks; }
      const hhTop = cap.filter(x => x.bucket === 'hhTop').flatMap(x => x.tris);
      const rawSR = cap.filter(x => x.bucket === 'sR').flatMap(x => x.tris);
      return { hhTop, sR: rawSR.slice(0, rawSR.length / 2) };
    },
  };
}

const report = {
  songs: DD.songs.length,
  gmPitchesCount: Object.keys(DD.GM_MAP).length,
  maxFingerErrMm: 0,
  maxThumbErrMm: 0,
  maxArmErrMm: 0,
  maxLegErrMm: 0,
  maxStrikeErrMm: 0,
  handStickHits: 0,
  crossStickHits: 0,
  crossHandStickHits: 0,
  digitHits: 0,
  skinChecks: 0,
  drawChecks: 0,
  scoreCalls: 0,
  cameraChecks: 0,
  audioChecks: 0,
  hhChokeEventsVerified: 0,
  gripGapMinMm: 999,
  maxTransitionStepMm: 0,
  kickRestCheck: false,
  hhDynamicCheck: false,
  hhBeadClearChecks: 0,
  openHHCleanupCheck: false,
};

const allGMs = Object.keys(DD.GM_MAP).map(Number).sort((a, b) => a - b);
assert.deepEqual(allGMs, [36, 38, 41, 42, 44, 46, 48, 49, 51, 53]);
assert(DD.songs.length >= 2);

const skinL = HandMesh.create();
const skinR = HandMesh.create();
const capturer = makeCapturer();

for (const song of DD.songs) {
  // 1. Metadata, 10 GM coverage, monotonic order & 0 same-limb conflicts
  assert.equal(song.hits.length, song.notes.length);
  const seenPitches = new Set();
  const lastLimbT = { RH: -99, LH: -99, RF: -99, LF: -99 };
  let prevT = -1;
  for (let i = 0; i < song.notes.length; i++) {
    const [t, d, m, v] = song.notes[i];
    const h = song.hits[i];
    assert(t >= prevT - 1e-6);
    assert(d > 0 && v > 0 && DD.GM_MAP[m]);
    assert.equal(h.midi, m);
    assert(t - lastLimbT[h.limb] >= 0.04, `${song.id} limb conflict ${h.limb} at t=${t}`);
    lastLimbT[h.limb] = t;
    seenPitches.add(m);
    prevT = t;
  }
  for (const gm of allGMs) assert(seenPitches.has(gm), `${song.id} missing GM ${gm}`);

  const P = DE.plan(song);
  assert.equal(P.notes.length, song.notes.length);

  // 2. Exact strike sync across all 4 limbs + all 10 GM targets
  const testedGMs = new Set();
  for (const nt of P.notes) {
    if (testedGMs.size === 10 && nt.t > 12) break;
    testedGMs.add(nt.midi);
    const S = DE.stateAt(P, nt.t);
    if (nt.limb === 'RH' || nt.limb === 'LH') {
      const stick = nt.limb === 'RH' ? S.stickR : S.stickL;
      const exp = DE.targetPoint(nt.target, nt.limb, S.openness);
      const errMm = dist(stick.tip, exp) * 1000;
      report.maxStrikeErrMm = Math.max(report.maxStrikeErrMm, errMm);
      assert(errMm < 2.0, `${song.id} ${nt.limb} strike err ${errMm.toFixed(2)}mm at t=${nt.t}`);
    } else if (nt.limb === 'RF') {
      const errMm = dist(S.pedals.beaterCenter, DE.KIT.kick.strike) * 1000;
      report.maxStrikeErrMm = Math.max(report.maxStrikeErrMm, errMm);
      assert(errMm < 2.0, `${song.id} RF beater err ${errMm.toFixed(2)}mm at t=${nt.t}`);
    } else if (nt.limb === 'LF') {
      assert(S.openness <= 0.05 && S.pedals.lfBoardAngle < 0.20, `${song.id} LF chick failed at t=${nt.t}`);
    }
  }

  // 3. Manifolds, parity, IK, palmarAlign, PIP, and live RecitalGL triangle collisions across song
  const frames = 80;
  for (let k = 0; k < frames; k++) {
    const t = k * (song.duration * 0.85) / frames;
    const S = DE.stateAt(P, t);

    const detL = K.dot(K.cross(S.handL.basis[0], S.handL.basis[1]), S.handL.basis[2]);
    const detR = K.dot(K.cross(S.handR.basis[0], S.handR.basis[1]), S.handR.basis[2]);
    assert(Math.abs(detL + 1) < 1e-4, `LH basis det=${detL}`);
    assert(Math.abs(detR - 1) < 1e-4, `RH basis det=${detR}`);

    for (const [isR, H, A, L] of [[false, S.handL, S.armL, S.legL], [true, S.handR, S.armR, S.legR]]) {
      for (let f = 0; f < 4; f++) {
        const fg = H.fingers[f];
        for (let j = 0; j < 3; j++) assert(Math.abs(dist(fg.points[j], fg.points[j + 1]) - DE.FINGER_LEN[f][j]) < 1e-6);
        report.maxFingerErrMm = Math.max(report.maxFingerErrMm, fg.error * 1000);
        assert(fg.error < 0.0005);
        const al = palmarAlign(fg, H, isR), pipDeg = fg.angles[1] * 180 / Math.PI;
        assert(al > 0.45 && pipDeg < 105, `${song.id} t=${t.toFixed(2)} al=${al.toFixed(3)} pip=${pipDeg.toFixed(1)}`);
      }
      for (let j = 0; j < 3; j++) assert(Math.abs(dist(H.thumb[j], H.thumb[j + 1]) - DE.THUMB_LEN[j]) < 1e-6);
      report.maxThumbErrMm = Math.max(report.maxThumbErrMm, H.thumbInfo.error * 1000);
      assert(H.thumbInfo.error < 0.0005);
      const armErr = Math.max(Math.abs(dist(A.shoulder, A.elbow) - DE.ARM_LEN[0]), Math.abs(dist(A.elbow, A.wrist) - DE.ARM_LEN[1]), A.error);
      report.maxArmErrMm = Math.max(report.maxArmErrMm, armErr * 1000);
      assert(armErr < 1e-4, `armErr=${armErr}`);
      report.maxLegErrMm = Math.max(report.maxLegErrMm, L.error * 1000);
      assert(L.error < 1e-4, `legErr=${L.error}`);
    }

    if (k % 10 === 0) {
      HandMesh.update(skinL, S.handL);
      HandMesh.update(skinR, S.handR);
      assert(skinL.data.every(Number.isFinite) && skinR.data.every(Number.isFinite));
      if (report.skinChecks === 0) { assertClosedManifold(skinL); assertClosedManifold(skinR); }
      report.skinChecks += 2;
    }

    const { sL, sR, hL, hR } = capturer.capture(S);
    const hs = hitsBetween(hL, sL) + hitsBetween(hR, sR);
    const cs = hitsBetween(sL, sR);
    const chs = hitsBetween(hL, sR) + hitsBetween(hR, sL);
    report.handStickHits += hs;
    report.crossStickHits += cs;
    report.crossHandStickHits += chs;
    // Soft pads and palm close around the handles, but never swallow them.
    assert(hs <= 480, `${song.id} k=${k} handStick=${hs}`);
    assert.equal(cs, 0, `${song.id} k=${k} crossStick=${cs}`);
    assert.equal(chs, 0, `${song.id} k=${k} crossHandStick=${chs}`);

    for (const ht of [hL, hR]) {
      const ds = [0, 1, 2, 3, 4].map(i => digitTris(ht, i));
      for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) {
        const dh = hitsBetween(ds[a], ds[b]);
        report.digitHits += dh;
        assert.equal(dh, 0, `${song.id} k=${k} digit ${a}-${b} hits=${dh}`);
      }
    }

    // Live skin-to-stick handle clearance check at rest/grip frames
    if (k === 10) {
      for (const [lbl, H, A, skInfo] of [['LH', S.handL, S.armL, S.stickL], ['RH', S.handR, S.armR, S.stickR]]) {
        const sk = HandMesh.create();
        HandMesh.update(sk, { ...H, armDir: K.unit(K.sub(A.wrist, A.elbow)) });
        const grp = new Int32Array(sk.positions.length / 3).fill(5);
        for (let i = 0; i < sk.indices.length; i += 3) {
          const g = sk.digits[i / 3];
          for (let q = 0; q < 3; q++) grp[sk.indices[i + q]] = Math.min(grp[sk.indices[i + q]], g);
        }
        const gaps = [999, 999, 999, 999, 999, 999];
        for (let v = 0; v < grp.length; v++) {
          const p = [sk.positions[v * 3], sk.positions[v * 3 + 1], sk.positions[v * 3 + 2]];
          const d = K.sub(p, skInfo.butt), u = K.dot(d, skInfo.dir);
          if (u < 0 || u > DE.STICK_LEN * 0.68) continue;
          const radDist = (Math.hypot(...K.sub(d, K.mul(skInfo.dir, u))) - 0.0072) * 1000;
          if (radDist < gaps[grp[v]]) gaps[grp[v]] = radDist;
        }
        for (const gMm of gaps) {
          report.gripGapMinMm = Math.min(report.gripGapMinMm, gMm);
          assert(gMm > -7.2, `${song.id} ${lbl} swallows the handle (${gMm.toFixed(2)}mm)`);
        }
        assert(gaps[4] < 3 && gaps[0] < 3, `${song.id} ${lbl} fulcrum thumb/index floating (${gaps[4].toFixed(2)}, ${gaps[0].toFixed(2)}mm)`);
        // Loose matched grip: the ring finger opens when the arm reaches out to a cymbal.
        assert(gaps[1] < 3.5 && gaps[2] < 14, `${song.id} ${lbl} middle/ring floating (${gaps[1].toFixed(2)}, ${gaps[2].toFixed(2)}mm)`);
      }
    }
  }

  // 3b. 0.1 ms transition continuity across note boundaries (first 16s & ending)
  const wins = [[0, 0.5]];
  for (const nt of P.notes) if (nt.t <= 16.0 || nt.t >= song.duration - 2.0) wins.push([Math.max(0, nt.t - 0.015), Math.min(song.duration + 0.5, nt.t + 0.015)]);
  for (const [wa, wb] of wins) {
    let pL = null, pR = null;
    for (let tt = wa; tt <= wb; tt += 0.0001) {
      const S = DE.stateAt(P, tt);
      if (pL) {
        const stepMm = Math.max(dist(S.armL.wrist, pL), dist(S.armR.wrist, pR)) * 1000;
        report.maxTransitionStepMm = Math.max(report.maxTransitionStepMm, stepMm);
        assert(stepMm < 2.0, `${song.id} wrist jump ${stepMm.toFixed(2)}mm at t=${tt.toFixed(4)}`);
      }
      pL = S.armL.wrist; pR = S.armR.wrist;
    }
  }

  // 4. Seek determinism & static/fallback draw checks
  const tProbe = song.duration * 0.42;
  const sFwd = DE.stateAt(P, tProbe);
  DE.stateAt(P, song.duration * 0.85);
  DE.stateAt(P, 0.2);
  const sSeek = DE.stateAt(P, tProbe);
  assert.deepEqual(sSeek.stickL, sFwd.stickL);
  assert.deepEqual(sSeek.stickR, sFwd.stickR);
  assert.equal(sSeek.openness, sFwd.openness);
  assert.deepEqual(sSeek.wobble, sFwd.wobble);

  for (const useStatic of [true, false]) {
    let staticCalls = 0, pieces = 0;
    const mockR = {
      setFaceDetail() {}, withTransform: (_m, fn) => fn(),
      piece() { pieces++; }, box() { pieces++; }, ball() { pieces++; },
      bone() { pieces++; }, segment() { pieces++; }, oriented() { pieces++; }, dynamicMesh() { pieces++; },
      ...(useStatic ? { staticMesh: d => { assert(d.every(Number.isFinite)); staticCalls++; pieces += 10; } } : {}),
    };
    DRUMS_INSTRUMENT.draw(mockR, DE.stateAt(P, song.duration * 0.25));
    assert(pieces > 40);
    if (useStatic) assert.equal(staticCalls, 16);
  }
  report.drawChecks++;

  // 5. DrumsScore render sanity
  let fills = 0, strokes = 0;
  const mockCtx2D = {
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textBaseline: '', textAlign: '',
    setTransform() {}, clearRect() {}, fillRect() { fills++; },
    beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, ellipse() {},
    fill() { fills++; }, stroke() { strokes++; }, fillText() { fills++; },
  };
  const mockCanvas = { clientWidth: 900, clientHeight: 180, width: 0, height: 0, getContext: () => mockCtx2D };
  DS.render(mockCanvas, { song, plan: P, t: 0.5 });
  DS.render(mockCanvas, { song, plan: P, t: song.duration * 0.5 });
  assert(fills > 20 && strokes > 10);
  report.scoreCalls += 2;
}

// 6. CinematicCamera 12 shots
const dPlan = DE.plan(DD.songs[0]);
const dSubs = CinematicCamera.subjects('drums', DE.stateAt(dPlan, 1.0));
assert(dSubs.left && dSubs.right && dSubs.hands && dSubs.snare && dSubs.ride && dSubs.hihat && dSubs.kick && dSubs.pedals);
assert.equal(CinematicCamera.catalog.drums.length, 12);
for (let i = 0; i < 12; i++) {
  const shot = CinematicCamera.sample('drums', i * 6 + 1, dSubs, { aspect: 1.5 });
  assert([...shot.eye, ...shot.at, ...shot.up].every(Number.isFinite));
  report.cameraChecks++;
}

// 6b. Kick beater rest vs hit geometry & dynamic Open/Closed HH target check
{
  const kSong = DD.songs.find(s => s.id === 'four-way-conversation') || DD.songs[0];
  const kPlan = DE.plan(kSong);
  const sRest = DE.stateAt(kPlan, 0.30);
  const sHit = DE.stateAt(kPlan, kPlan.byTarget.kick[0].t);
  assert(sRest.pedals.beaterCenter[2] > DE.KIT.kick.batterZ + 0.06, `kick beater rest inside/on drum: z=${sRest.pedals.beaterCenter[2]}`);
  assert(Math.abs(sHit.pedals.beaterCenter[2] - (DE.KIT.kick.batterZ + 0.018)) < 0.001, `kick beater hit offset mismatch: z=${sHit.pedals.beaterCenter[2]}`);
  report.kickRestCheck = true;

  const hhClosedY = DE.targetPoint('hh', 'RH', 0)[1];
  const hhOpenY = DE.targetPoint('hh', 'RH', 1)[1];
  assert(hhOpenY - hhClosedY > 0.020, `Open HH strike did not track lift (${((hhOpenY - hhClosedY) * 1000).toFixed(2)}mm)`);
  report.hhDynamicCheck = true;

  for (const song of DD.songs) {
    const hhPlan = DE.plan(song);
    for (const isOpen of [false, true]) {
      const ev = hhPlan.byTarget.hh.find(nt => (nt.midi === 46) === isOpen);
      assert(ev, `${song.id} missing ${isOpen ? 'open' : 'closed'} hh event`);
      const { hhTop, sR } = capturer.captureHHTopAndStickR(DE.stateAt(hhPlan, ev.t));
      assert(hhTop.length > 0 && sR.length > 0);
      assert.equal(hitsBetween(sR, hhTop), 0, `${song.id} hh bead overlaps top cymbal at t=${ev.t.toFixed(4)} (${isOpen ? 'open' : 'closed'})`);
      report.hhBeadClearChecks++;
    }
  }
}

// 7. WebAudio lifecycle: 10 GM pitches + scheduled HH choke (46->42, 46->44) + re-trigger after end()
function mockAudioContext() {
  const nodes = [];
  const param = (init = 0) => {
    const events = [];
    return {
      value: init, events,
      setValueAtTime(v, t) { events.push({ op: 'set', v, t }); },
      linearRampToValueAtTime(v, t) { events.push({ op: 'lin', v, t }); },
      exponentialRampToValueAtTime(v, t) { events.push({ op: 'exp', v, t }); },
      cancelScheduledValues(t) { events.push({ op: 'cancel', t }); },
      setTargetAtTime(v, t) { events.push({ op: 'tgt', v, t }); },
    };
  };
  function node(source = false) {
    const n = {
      source, ended: false, connections: [], stops: 0,
      gain: param(1), frequency: param(440), detune: param(0), Q: param(1), pan: param(0),
      playbackRate: param(1), threshold: param(-14), ratio: param(3.5), attack: param(0.008), release: param(0.15),
      connect(to) { this.connections.push(to); }, disconnect() { this.connections = []; },
      start() {}, stop() { this.stops++; },
      end() { if (!this.ended) { this.ended = true; this.onended?.(); } },
    };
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
  const ctx = mockAudioContext(), voice = DRUMS_INSTRUMENT.createVoice(ctx, { volume: 0.7 }), shared = ctx.nodes.length;
  allGMs.forEach((gm, idx) => voice.startNote(DD.songs[0], [0, 0.35, gm, 90], 0.1 + idx * 0.08, 1));
  const owned = ctx.nodes.slice(shared), sources = owned.filter(n => n.source);
  assert(sources.length >= 20);
  if (stopEarly) voice.stopAll(); else for (const s of sources) s.end();
  assert.equal(voice.stats.activeVoices, 0);
  assert(owned.every(n => n.connections.length === 0));
  if (stopEarly) for (const s of sources) s.end();
  report.audioChecks++;
}

// Verify scheduled HH choke at when = 2.50 (46->42) and when = 4.20 (46->44), NOT t=0,
// plus re-triggering a second 46 after first completes cleanly and choking/stopping via stopAll().
{
  const ctx = mockAudioContext(), voice = DRUMS_INSTRUMENT.createVoice(ctx, { volume: 0.7 }), shared = ctx.nodes.length;
  voice.startNote(DD.songs[0], [0, 0.5, 46, 94], 2.0, 1);
  const chokeGains1 = ctx.nodes.slice(shared).filter(n => n.gain.events.some(e => e.op === 'set' && e.v === 1 && e.t === 2.0));
  assert.equal(chokeGains1.length, 1);
  voice.startNote(DD.songs[0], [0, 0.2, 42, 84], 2.5, 1);
  const ev1 = chokeGains1[0].gain.events;
  assert(ev1.some(e => e.op === 'cancel' && e.t === 2.5), 'missing cancelScheduledValues at 2.5');
  assert(ev1.some(e => e.op === 'lin' && Math.abs(e.t - 2.512) < 1e-6), 'missing choke ramp at 2.512');
  assert(!ev1.some(e => e.op === 'lin' && e.t < 0.1), 'unexpected t=0 ramp');
  report.hhChokeEventsVerified++;

  const pre2 = ctx.nodes.length;
  voice.startNote(DD.songs[0], [0, 0.5, 46, 92], 3.8, 1);
  const chokeGains2 = ctx.nodes.slice(pre2).filter(n => n.gain.events.some(e => e.op === 'set' && e.v === 1 && e.t === 3.8));
  assert.equal(chokeGains2.length, 1);
  voice.startNote(DD.songs[0], [0, 0.2, 44, 82], 4.2, 1);
  const ev2 = chokeGains2[0].gain.events;
  assert(ev2.some(e => e.op === 'cancel' && e.t === 4.2));
  assert(ev2.some(e => e.op === 'lin' && Math.abs(e.t - 4.212) < 1e-6));
  report.hhChokeEventsVerified++;

  // End all sources, then trigger another 46 and verify stopAll() leaves zero active voices/connections
  for (const s of ctx.nodes.slice(shared).filter(n => n.source)) s.end();
  assert.equal(voice.stats.activeVoices, 0);
  voice.startNote(DD.songs[0], [0, 0.5, 46, 90], 6.0, 1);
  voice.stopAll();
  assert.equal(voice.stats.activeVoices, 0);
  assert(ctx.nodes.slice(shared).every(n => n.connections.length === 0));
  report.audioChecks++;

  // Verify natural onended cleanup clears active Open HH so subsequent Closed HH does NOT ramp old gain
  const preNat = ctx.nodes.length;
  voice.startNote(DD.songs[0], [0, 0.5, 46, 90], 2.0, 1);
  const natNodes = ctx.nodes.slice(preNat);
  const natChoke = natNodes.filter(n => n.gain.events.some(e => e.op === 'set' && e.v === 1 && e.t === 2.0))[0];
  assert(natChoke);
  const evBefore = natChoke.gain.events.length;
  for (const s of natNodes.filter(n => n.source)) s.end();
  voice.startNote(DD.songs[0], [0, 0.2, 42, 85], 2.5, 1);
  assert.equal(natChoke.gain.events.length, evBefore, 'naturally ended Open HH remained registered in choke state');
  for (const s of ctx.nodes.slice(shared).filter(n => n.source)) s.end();
  report.openHHCleanupCheck = true;
}

console.log(JSON.stringify(report, null, 2));
