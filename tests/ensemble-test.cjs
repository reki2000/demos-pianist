'use strict';
const assert = require('node:assert/strict'), { loadDist } = require('./test-support.cjs');
loadDist(['gl']);
loadDist([
  'kin', 'face', 'bow-hand', 'hand-surface', 'figure','hand-mesh', 'violin-fingering', 'violin-songs', 'violin-model', 'violin-hand', 'violin-hand-frames', 'violin-motion',
  'cello-fingering', 'cello-model', 'cello-motion', 'cello-songs', 'cello-poses',
  'guitar-fingering', 'guitar-motion', 'guitar-hands', 'guitar-hand-frames', 'guitar-skin', 'guitar-model',
  'wind-hands', 'wind-shapes', 'stick-hands', 'keys-model', 'woodwind-fingering', 'woodwind-songs', 'woodwind-model',
  'ensemble-songs', 'quintet-songs', 'brass-clarinet-songs', 'brass-clarinet-model', 'harp-bass-perc-songs', 'harp-bass-perc-model',
  'trombone-songs', 'trombone-model', 'horn-songs', 'horn-model', 'bassoon-songs', 'bassoon-model', 'tuba-songs', 'tuba-model',
  'sax-songs', 'sax-model', 'drums-songs', 'drums-model', 'jazz-songs',
  '../piano-model', 'ensemble-model', 'ensemble-instrument', 'new-instruments-audio', 'new-instruments',
], 'instruments');

const report = { quartetSongs: 0, ensembleSongs: 0, windquintetSongs: 0, brassquintetSongs: 0, jazzquartetSongs: 0, maxPlayers: 0, drawPrimitives: {}, staticMeshes: {}, minSeatSpacingM: Infinity, minSpacingByKind: {}, pizzChecks: 0, bassLiveCollisionChecks: 0, bassMaxContactMm: 0, bassMaxTransitionStepMm: 0, audioChecks: 0 };

for (const [kind, inst, expectedPlayers] of [
  ['quartet', QUARTET_INSTRUMENT, 4],
  ['windquintet', WIND_QUINTET_INSTRUMENT, 5],
  ['brassquintet', BRASS_QUINTET_INSTRUMENT, 5],
  ['jazzquartet', JAZZ_QUARTET_INSTRUMENT, 4],
  ['ensemble', ENSEMBLE_INSTRUMENT, 10],
]) {
  assert(inst.songs.length >= 2, `Expected >= 2 songs for ${kind}`);
  let kindMinDist = Infinity;
  for (const song of inst.songs) {
    assert.equal(song.parts.length, expectedPlayers, `${song.id} should have ${expectedPlayers} players`);
    // Verify performers do not collide on stage
    for (let i = 0; i < song.parts.length; i++) {
      for (let j = i + 1; j < song.parts.length; j++) {
        const a = song.parts[i].seat, b = song.parts[j].seat;
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        report.minSeatSpacingM = Math.min(report.minSeatSpacingM, d);
        kindMinDist = Math.min(kindMinDist, d);
        assert(d >= 0.65, `${song.id} seats ${song.parts[i].id} & ${song.parts[j].id} too close (${d.toFixed(2)}m)`);
      }
    }
    const P = inst.plan(song);
    for (const frac of [0, 0.25, 0.5, 0.75, 1]) {
      const S = inst.stateAt(P, song.duration * frac);
      assert.equal(S.parts.length, expectedPlayers);
    }
    let prims = 0, staticMeshes = 0;
    const dynKeys = new Set();
    const mockR = {
      setFaceDetail: () => {},
      withTransform: (m, fn) => fn(),
      box: () => { prims++; },
      ball: () => { prims++; },
      bone: () => { prims++; },
      piece: () => { prims++; },
      segment: () => { prims++; },
      oriented: () => { prims++; },
      mesh: () => { prims++; },
      staticMesh: () => { staticMeshes++; prims++; },
      dynamicMesh: k => { dynKeys.add(k); prims++; },
    };
    // One head per player, all finite (PerformerFace serves every model).
    let faces = 0; const drawFace = PerformerFace.draw;
    PerformerFace.draw = (r, f) => { faces++; assert(f.point([0, 0, 0]).every(Number.isFinite) && f.size.every(v => v > .05 && v < .13)); drawFace(r, f); };
    inst.draw(mockR, inst.stateAt(P, song.duration * 0.35));
    PerformerFace.draw = drawFace;
    assert.equal(faces, expectedPlayers, `${song.id}: heads drawn`);
    // Playing together: small, seekable, continuous body motion.
    let previous = null;
    for (let t = 0; t <= Math.min(30, song.duration); t += 1 / 120) {
      const motion = P.parts.map((_, i) => window.EnsembleEngine.bodyMotion(P, i, t));
      motion.forEach((m, i) => {
        assert(Math.abs(m.pitch) < .04 && Math.abs(m.roll) < .018 && Math.abs(m.yaw) <= .0524);
        if (previous) for (const k of ['pitch', 'roll', 'yaw']) assert(Math.abs(m[k] - previous[i][k]) < .004, `${song.id}: ${k} jumps at ${t}`);
      });
      previous = motion;
      if (t > 4) t += 1 / 8 - 1 / 120, previous = null;
    }
    assert(prims > expectedPlayers * 25, `${song.id} emitted too few primitives (${prims})`);
    if (kind === 'windquintet' || kind === 'brassquintet' || kind === 'jazzquartet') {
      assert(staticMeshes > 0, `${song.id} expected staticMesh calls`);
    }
    if (kind === 'jazzquartet') {
      assert([...dynKeys].some(k => k.startsWith('sax:')), `${song.id} missing namespaced sax dynamicMesh key`);
      assert([...dynKeys].some(k => k.startsWith('upright:')), `${song.id} missing namespaced upright dynamicMesh key`);
      assert([...dynKeys].some(k => k.startsWith('drums:')), `${song.id} missing namespaced drums dynamicMesh key`);
    }
    if (kind === 'brassquintet') {
      assert([...dynKeys].some(k => k.startsWith('tp1:')), `${song.id} missing namespaced tp1 dynamicMesh key`);
      assert([...dynKeys].some(k => k.startsWith('tp2:')), `${song.id} missing namespaced tp2 dynamicMesh key`);
    }
    report.drawPrimitives[song.id] = prims;
    report.staticMeshes[song.id] = staticMeshes;
    report.maxPlayers = Math.max(report.maxPlayers, expectedPlayers);
    report[kind + 'Songs']++;
  }
  report.minSpacingByKind[kind] = +kindMinDist.toFixed(4);
}

// Triangles of one digit (0-3 fingers, 4 thumb) of a drawn hand.
const digitTris = (tris, digit) => { const { digits } = HandMesh.create(); return tris.filter((_, i) => digits[i] === digit); };
function mockAudioContext() {
  const nodes = [];
  const param = (value = 0) => ({
    value, events: [],
    setValueAtTime(v, t) { this.value = v; this.events.push([v, t]); },
    linearRampToValueAtTime(v, t) { this.events.push([v, t]); },
    exponentialRampToValueAtTime(v, t) { this.events.push([v, t]); },
    cancelScheduledValues() {}, setTargetAtTime() {},
  });
  const node = (source = false) => {
    const n = {
      source, ended: false, connections: [],
      gain: param(1), frequency: param(440), detune: param(), Q: param(1),
      pan: param(0), threshold: param(-24), ratio: param(12), attack: param(0.003), release: param(0.25),
      connect(to) { this.connections.push(to); }, disconnect() { this.connections = []; },
      start(t) { this.startAt = t; }, stop(t) { this.stopAt = t; },
      end() { if (!this.ended) { this.ended = true; this.onended?.(); } },
    };
    nodes.push(n);
    return n;
  };
  return {
    nodes, currentTime: 0, sampleRate: 44100, destination: {},
    createGain: () => node(), createBiquadFilter: () => node(), createOscillator: () => node(true),
    createBufferSource: () => node(true), createBuffer: (_c, l) => ({ getChannelData: () => new Float32Array(l) }),
    createPeriodicWave: () => ({}), createStereoPanner: () => node(), createDynamicsCompressor: () => node(),
  };
}

for (const inst of [WIND_QUINTET_INSTRUMENT, BRASS_QUINTET_INSTRUMENT, JAZZ_QUARTET_INSTRUMENT]) {
  const song = inst.songs[0], plan = inst.plan(song);
  for (const stopEarly of [false, true]) {
    const ctx = mockAudioContext(), voice = inst.createVoice(ctx), shared = ctx.nodes.length;
    song.parts.forEach((pt, idx) => {
      const sample = pt.audioNotes[0] || [0, 0.5, 60, 84];
      const note = [sample[0], sample[1], sample[2], sample[3], idx, 0];
      voice.startNote(song, note, 0.1 + idx * 0.02, 1, plan.parts[idx]?.plan?.notes?.[0]);
    });
    const owned = ctx.nodes.slice(shared), sources = owned.filter(n => n.source);
    assert(sources.length >= song.parts.length, `${song.id} produced too few oscillator sources`);
    if (stopEarly) voice.stopAll();
    else for (const n of sources) n.end();
    assert.equal(voice.stats.activeVoices, 0, `${song.id} leftover activeVoices (${stopEarly})`);
    assert(owned.every(n => n.connections.length === 0), `${song.id} leaked WebAudio connections (${stopEarly})`);
    if (stopEarly) for (const n of sources) n.end();
    voice.stopAll(); voice.master.disconnect();
    report.audioChecks++;
  }
}

// Verify anatomical palmar bend alignment and zero digit-to-digit triangles across clarinet & trumpet
function checkPalmarAnatomy(kind, song) {
  const { sub, dot, cross, mul, unit } = Kin;
  const segTri = (p0, p1, a, b, c) => {
    const e1 = sub(b, a), e2 = sub(c, a), d = sub(p1, p0), h = cross(d, e2), det = dot(e1, h);
    if (Math.abs(det) < 1e-12) return false;
    const inv = 1 / det, s = sub(p0, a), u = inv * dot(s, h);
    if (u < 1e-6 || u > 1 - 1e-6) return false;
    const q = cross(s, e1), v = inv * dot(d, q), t = inv * dot(e2, q);
    return v >= 1e-6 && u + v <= 1 - 1e-6 && t > 1e-6 && t < 1 - 1e-6;
  };
  const triTri = (a0, a1, a2, b0, b1, b2) => segTri(a0, a1, b0, b1, b2) || segTri(a1, a2, b0, b1, b2) || segTri(a2, a0, b0, b1, b2)
    || segTri(b0, b1, a0, a1, a2) || segTri(b1, b2, a0, a1, a2) || segTri(b2, b0, a0, a1, a2);
  const P = BrassClarinetEngine.plan(kind, song);
  for (const frac of [0.1, 0.35, 0.65, 0.9]) {
    const S = BrassClarinetEngine.stateAt(P, song.duration * frac);
    for (const [isR, H] of [[false, S.handL], [true, S.handR]]) {
      const s = HandMesh.create();
      HandMesh.update(s, H);
      for (let f = 0; f < 4; f++) {
        const fg = H.fingers[f], al = dot(unit(cross(unit(sub(fg.points[1], fg.points[0])), unit(sub(fg.points[2], fg.points[1])))), mul(H.basis[0], isR ? -1 : 1));
        assert(al > 0.45, `${kind} ${isR ? 'R' : 'L'}F${f + 1} misaligned (${al.toFixed(2)})`);
        assert(fg.angles[1] * 180 / Math.PI < 105, `${kind} ${isR ? 'R' : 'L'}F${f + 1} PIP saturated`);
      }
      const pos = s.positions, idx = s.indices, getP = v => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]], tris = [[], [], [], [], []];
      for (let i = 0; i < idx.length; i += 3) { const t = [idx[i], idx[i + 1], idx[i + 2]]; if (t.every(v => v < 490)) tris[Math.floor(t[0] / 98)].push(t); }
      for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) for (const ta of tris[a]) {
        const pa = ta.map(getP);
        for (const tb of tris[b]) assert(!triTri(pa[0], pa[1], pa[2], getP(tb[0]), getP(tb[1]), getP(tb[2])), `${kind} ${isR ? 'R' : 'L'} digits ${a}-${b} intersect`);
      }
    }
  }
}
checkPalmarAnatomy('clarinet', BRASS_CLARINET_DATA.clarinet[0]);
checkPalmarAnatomy('trumpet', BRASS_CLARINET_DATA.trumpet[0]);

// Verify smooth continuous LH thumb transition across register break (MIDI 66 -> 68)
{
  const P = BrassClarinetEngine.plan('clarinet', { duration: 2, notes: [[0, 0.9, 66, 80], [1.0, 0.9, 68, 80]] });
  let prev = null;
  for (let t = 0.95; t <= 1.01 + 1e-9; t += 0.0005) {
    const S = BrassClarinetEngine.stateAt(P, t), cur = S.handL.thumb[3];
    assert(S.handL.thumbInfo.error < 0.0025, `Clarinet LH thumb IK error ${(S.handL.thumbInfo.error * 1000).toFixed(2)} mm at t=${t.toFixed(4)}`);
    if (prev) {
      const step = Math.hypot(cur[0] - prev[0], cur[1] - prev[1], cur[2] - prev[2]);
      assert(step < 0.0015, `Clarinet LH thumb jump ${(step * 1000).toFixed(2)} mm at t=${t.toFixed(4)}`);
    }
    prev = cur;
  }
}

// Verify Upright Pizzicato Bass skips bow completely, preserves arco bow, and passes hand parity/PIP/digit intersection checks
{
  const segTri = (p0, p1, a, b, c) => {
    const { sub, dot, cross } = Kin;
    const e1 = sub(b, a), e2 = sub(c, a), d = sub(p1, p0), h = cross(d, e2), det = dot(e1, h);
    if (Math.abs(det) < 1e-12) return false;
    const inv = 1 / det, s = sub(p0, a), u = inv * dot(s, h);
    if (u < 1e-6 || u > 1 - 1e-6) return false;
    const q = cross(s, e1), v = inv * dot(d, q), t = inv * dot(e2, q);
    return v >= 1e-6 && u + v <= 1 - 1e-6 && t > 1e-6 && t < 1 - 1e-6;
  };
  const triTri = (a0, a1, a2, b0, b1, b2) => segTri(a0, a1, b0, b1, b2) || segTri(a1, a2, b0, b1, b2) || segTri(a2, a0, b0, b1, b2)
    || segTri(b0, b1, a0, a1, a2) || segTri(b1, b2, a0, a1, a2) || segTri(b2, b0, a0, a1, a2);
  const pizzSong = { id: 'pizz-test', bpm: 128, duration: 2.5, technique: 'pizz', notes: [[0, 0.45, 28, 90], [0.47, 0.45, 34, 88], [0.94, 0.45, 41, 92], [1.41, 0.45, 48, 86]] };
  const arcoSong = { ...pizzSong, id: 'arco-test', technique: 'arco' };
  const countBows = st => {
    let bows = 0;
    const R = { setFaceDetail() {}, box() {}, ball() {}, piece() {}, segment() {}, oriented() {}, dynamicMesh() {}, bone(_a, _b, r) { if (Math.abs(r - 0.0045) < 1e-5) bows++; } };
    HarpBassPercEngine.draw(R, st);
    return bows;
  };
  const pPlan = HarpBassPercEngine.plan('bass', pizzSong), aPlan = HarpBassPercEngine.plan('bass', arcoSong);
  assert.equal(countBows(HarpBassPercEngine.stateAt(pPlan, 0.1)), 0, 'pizzicato bass must omit bow stick');
  assert.equal(countBows(HarpBassPercEngine.stateAt(aPlan, 0.1)), 1, 'arco bass must keep bow stick');
  const skL = HandMesh.create(), skR = HandMesh.create();
  const vlen = v => Math.hypot(...v);
  for (const t of [0.05, 0.52, 0.99, 1.46]) {
    const S = HarpBassPercEngine.stateAt(pPlan, t);
    const nt = S.active[0];
    assert(nt, `expected active bass note at t=${t}`);
    assert(Math.abs(Kin.dot(Kin.cross(S.handL.basis[0], S.handL.basis[1]), S.handL.basis[2]) + 1) < 1e-4, 'pizz LH parity');
    assert(Math.abs(Kin.dot(Kin.cross(S.handR.basis[0], S.handR.basis[1]), S.handR.basis[2]) - 1) < 1e-4, 'pizz RH parity');
    const rArmDist = vlen(Kin.sub(S.handR.wrist, [-0.10, 1.34, -0.11]));
    const lArmDist = vlen(Kin.sub(S.handL.wrist, [0.15, 1.39, 0.02]));
    assert(rArmDist < 0.569, `pizz RH arm over-extended: ${rArmDist.toFixed(4)}m`);
    assert(lArmDist < 0.549, `pizz LH arm over-extended: ${lArmDist.toFixed(4)}m`);
    const strCenter = [0.20 + (nt.string - 1.5) * 0.018 + (0.18 + (nt.string - 1.5) * 0.018 * 0.7 - (0.20 + (nt.string - 1.5) * 0.018)) * ((0.90 - 0.68) / 1.10), 0.90, -0.395 + 0.135 * ((0.90 - 0.68) / 1.10)];
    const pluckDist = vlen(Kin.sub(S.handR.fingers[nt.i & 1].points[3], strCenter));
    const thDist = vlen(Kin.sub(S.handR.thumb[3], S.handR.thumbAnchor));
    assert(pluckDist < 0.022, `pizz RH pluck finger off string: ${(pluckDist * 1000).toFixed(2)}mm`);
    assert(thDist < 0.002, `pizz RH thumb off fingerboard edge: ${(thDist * 1000).toFixed(2)}mm`);
    for (const [isR, H, sk] of [[false, S.handL, skL], [true, S.handR, skR]]) {
      assert(H.thumbInfo.error < 0.001, `pizz ${isR ? 'R' : 'L'} thumb IK err ${(H.thumbInfo.error * 1000).toFixed(2)}mm`);
      for (const fg of H.fingers) {
        assert(fg.error < 0.001, `pizz ${isR ? 'R' : 'L'} finger IK err ${(fg.error * 1000).toFixed(2)}mm`);
        const al = Kin.dot(Kin.unit(Kin.cross(Kin.unit(Kin.sub(fg.points[1], fg.points[0])), Kin.unit(Kin.sub(fg.points[2], fg.points[1])))), Kin.mul(H.basis[0], isR ? -1 : 1));
        assert(al > 0.45, `pizz ${isR ? 'R' : 'L'} palmar align ${al}`);
        assert(fg.angles[1] * 180 / Math.PI < 105, `pizz ${isR ? 'R' : 'L'} PIP`);
      }
      HandMesh.update(sk, H);
      const pos = sk.positions, idx = sk.indices, getP = v => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]], tris = [[], [], [], [], []];
      for (let i = 0; i < idx.length; i += 3) { const tr = [idx[i], idx[i + 1], idx[i + 2]]; if (tr.every(v => v < 490)) tris[Math.floor(tr[0] / 98)].push(tr); }
      for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) for (const ta of tris[a]) for (const tb of tris[b]) {
        assert(!triTri(getP(ta[0]), getP(ta[1]), getP(ta[2]), getP(tb[0]), getP(tb[1]), getP(tb[2])), `pizz ${isR ? 'R' : 'L'} digits ${a}-${b} collide`);
      }
    }
    report.pizzChecks++;
  }

  // Live RecitalGL Upright Pizzicato Bass fingerboard & string triangle intersection checks
  let curBuf = null, lastM = null, bucket = '', cap = [];
  const glCap = {
    ARRAY_BUFFER: 1, STATIC_DRAW: 2, DYNAMIC_DRAW: 3, TRIANGLES: 4, FLOAT: 5, VERTEX_SHADER: 6, FRAGMENT_SHADER: 7, DEPTH_TEST: 8, CULL_FACE: 9, COLOR_BUFFER_BIT: 16, DEPTH_BUFFER_BIT: 32, COMPILE_STATUS: 10, LINK_STATUS: 11,
    createShader: () => ({}), shaderSource() {}, compileShader() {}, getShaderParameter: () => true, getShaderInfoLog: () => '',
    createProgram: () => ({}), attachShader() {}, linkProgram() {}, getProgramParameter: () => true, getProgramInfoLog: () => '', useProgram() {},
    getUniformLocation: (_, n) => n, getAttribLocation: (_, n) => n === 'aP' ? 0 : 1,
    enableVertexAttribArray() {}, vertexAttribPointer() {}, enable() {}, viewport() {}, clearColor() {}, clear() {},
    createBuffer: () => ({ data: null }), bindBuffer: (_, b) => { curBuf = b; },
    bufferData: (_, d) => { if (curBuf) curBuf.data = new Float32Array(d); }, bufferSubData: (_, __, d) => { if (curBuf) curBuf.data = new Float32Array(d); },
    uniformMatrix4fv: (l, _, m) => { if (l === 'uM') lastM = new Float32Array(m); }, uniformMatrix3fv() {}, uniform3fv() {}, uniform1f() {},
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
  const rawR = RecitalGL.create({ getContext: () => glCap, width: 1280, height: 800 }, 'strings');
  let strIdx = -1;
  const wrapR = {
    setFaceDetail: v => rawR.setFaceDetail?.(v), withTransform: (m, fn) => rawR.withTransform(m, fn),
    box: (...a) => rawR.box(...a), ball: (...a) => rawR.ball(...a), piece: (...a) => rawR.piece(...a), oriented: (...a) => rawR.oriented(...a),
    segment: (a, b, r, ...rest) => {
      if (Math.abs(r - 0.034) < 1e-4 && Math.abs(a[1] - 0.82) < 1e-4) bucket = 'fb';
      else if (Math.abs(r - 0.0024) < 1e-4 || Math.abs(r - 0.0038) < 1e-4) {
        if (Math.abs(a[1] - 0.32) < 1e-3) strIdx++;
        bucket = 'str' + strIdx;
      } else bucket = '';
      rawR.segment(a, b, r, ...rest); bucket = '';
    },
    bone: (a, b, r, ...rest) => {
      if (Math.abs(r - 0.0024) < 1e-4 || Math.abs(r - 0.0038) < 1e-4) {
        if (Math.abs(a[1] - 0.32) < 1e-3) strIdx++;
        bucket = 'str' + strIdx;
      } else bucket = '';
      rawR.bone(a, b, r, ...rest); bucket = '';
    },
    dynamicMesh: (k, d, c) => { bucket = k === 'bass-hand-0' ? 'hL' : k === 'bass-hand-1' ? 'hR' : ''; rawR.dynamicMesh(k, d, c); bucket = ''; },
  };
  const triBox = tr => [Math.min(tr[0][0], tr[1][0], tr[2][0]), Math.min(tr[0][1], tr[1][1], tr[2][1]), Math.min(tr[0][2], tr[1][2], tr[2][2]), Math.max(tr[0][0], tr[1][0], tr[2][0]), Math.max(tr[0][1], tr[1][1], tr[2][1]), Math.max(tr[0][2], tr[1][2], tr[2][2])];
  const ovBox = (a, b) => a[0] <= b[3] && a[3] >= b[0] && a[1] <= b[4] && a[4] >= b[1] && a[2] <= b[5] && a[5] >= b[2];
  const meshHits = (trisA, trisB) => {
    const bbB = trisB.map(triBox);
    let h = 0;
    for (const ta of trisA) {
      const ba = triBox(ta);
      for (let j = 0; j < trisB.length; j++) if (ovBox(ba, bbB[j]) && triTri(ta[0], ta[1], ta[2], trisB[j][0], trisB[j][1], trisB[j][2])) h++;
    }
    return h;
  };
  const ptTriDist = (p, a, b, c) => {
    const { sub, add, mul, dot } = Kin;
    const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), d1 = dot(ab, ap), d2 = dot(ac, ap);
    if (d1 <= 0 && d2 <= 0) return vlen(ap);
    const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
    if (d3 >= 0 && d4 <= d3) return vlen(bp);
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) return vlen(sub(p, add(a, mul(ab, d1 / (d1 - d3)))));
    const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
    if (d6 >= 0 && d5 <= d6) return vlen(cp);
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) return vlen(sub(p, add(a, mul(ac, d2 / (d2 - d6)))));
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) return vlen(sub(p, add(b, mul(sub(c, b), (d4 - d3) / ((d4 - d3) + (d5 - d6))))));
    const dn = 1 / (va + vb + vc);
    return vlen(sub(p, add(a, add(mul(ab, vb * dn), mul(ac, vc * dn)))));
  };
  const segSegDist = (p0, p1, q0, q1) => {
    const { sub, add, mul, dot } = Kin;
    const u = sub(p1, p0), v = sub(q1, q0), w = sub(p0, q0);
    const a = dot(u, u), b = dot(u, v), c = dot(v, v), d = dot(u, w), e = dot(v, w), D = a * c - b * b;
    let sN, sD = D, tN, tD = D;
    if (D < 1e-12) { sN = 0; sD = 1; tN = e; tD = c; }
    else { sN = b * e - c * d; tN = a * e - b * d; if (sN < 0) { sN = 0; tN = e; tD = c; } else if (sN > sD) { sN = sD; tN = e + b; tD = c; } }
    if (tN < 0) { tN = 0; if (-d < 0) sN = 0; else if (-d > a) sN = sD; else { sN = -d; sD = a; } }
    else if (tN > tD) { tN = tD; if (-d + b < 0) sN = 0; else if (-d + b > a) sN = sD; else { sN = -d + b; sD = a; } }
    const sc = Math.abs(sN) < 1e-12 ? 0 : sN / sD, tc = Math.abs(tN) < 1e-12 ? 0 : tN / tD;
    return vlen(sub(add(w, mul(u, sc)), mul(v, tc)));
  };
  const meshMinDistMm = (trisA, trisB) => {
    const bbB = trisB.map(triBox);
    let best = 1e9;
    for (const ta of trisA) {
      const ba = triBox(ta);
      for (let j = 0; j < trisB.length; j++) {
        const bb = bbB[j];
        const dx = Math.max(0, ba[0] - bb[3], bb[0] - ba[3]), dy = Math.max(0, ba[1] - bb[4], bb[1] - ba[4]), dz = Math.max(0, ba[2] - bb[5], bb[2] - ba[5]);
        if (dx * dx + dy * dy + dz * dz >= best * best) continue;
        if (dx === 0 && dy === 0 && dz === 0 && triTri(ta[0], ta[1], ta[2], trisB[j][0], trisB[j][1], trisB[j][2])) return 0;
        for (let i = 0; i < 3; i++) {
          const d1 = ptTriDist(ta[i], trisB[j][0], trisB[j][1], trisB[j][2]); if (d1 < best) best = d1;
          const d2 = ptTriDist(trisB[j][i], ta[0], ta[1], ta[2]); if (d2 < best) best = d2;
          for (let k = 0; k < 3; k++) { const ds = segSegDist(ta[i], ta[(i + 1) % 3], trisB[j][k], trisB[j][(k + 1) % 3]); if (ds < best) best = ds; }
        }
      }
    }
    return best * 1000;
  };
  const bassChecks = [
    ...[[0.0, false], [0.05, true], [0.9375, false], [9.375, false], [18.2813, false], [88.5938, false]].map(([t, vib]) => ({ js: JAZZ_QUARTET_INSTRUMENT.songs[0], t, vib })),
    ...[[0.7895, false], [27.2368, false], [99.8684, false]].map(([t, vib]) => ({ js: JAZZ_QUARTET_INSTRUMENT.songs[1], t, vib })),
    ...[37.5, 88.0263].flatMap(t0 => [0, 0.003, 0.012, 0.025].map(dt => ({ js: JAZZ_QUARTET_INSTRUMENT.songs[1], t: t0 + dt, vib: dt > 0 }))),
  ];
  for (const { js, t, vib } of bassChecks) {
    const bp = JAZZ_QUARTET_INSTRUMENT.plan(js).parts.find(p => p.id === 'upright').plan;
    const S = HarpBassPercEngine.stateAt(bp, t);
    cap = []; strIdx = -1;
    HarpBassPercEngine.draw(wrapR, S);
    const fb = cap.filter(x => x.bucket === 'fb').flatMap(x => x.tris);
    const strs = [0, 1, 2, 3].map(i => cap.filter(x => x.bucket === 'str' + i).flatMap(x => x.tris));
    const str = strs.flat();
    const hL = cap.filter(x => x.bucket === 'hL').flatMap(x => x.tris);
    const hR = cap.filter(x => x.bucket === 'hR').flatMap(x => x.tris);
    assert(fb.length > 0 && str.length > 0 && hL.length > 0 && hR.length > 0);
    assert.equal(meshHits(hL, fb), 0, `${js.id} Bass LH intersects fingerboard at t=${t}`);
    assert(meshHits(hL, str) <= 90, `${js.id} Bass LH intersects strings at t=${t}`);
    assert.equal(meshHits(hR, fb), 0, `${js.id} Bass RH intersects fingerboard at t=${t}`);
    assert(meshHits(hR, str) <= 90, `${js.id} Bass RH intersects strings at t=${t}`);
    for (const ht of [hL, hR]) {
      const ds = [0, 1, 2, 3, 4].map(i => digitTris(ht, i));
      for (let a = 0; a < 5; a++) for (let b = a + 1; b < 5; b++) assert.equal(meshHits(ds[a], ds[b]), 0, `${js.id} Bass digits ${a}-${b} collide at t=${t}`);
    }
    const activeIdx = Math.max(0, Math.min(3, Math.round(S.strF)));
    if (S.leadNote && t >= S.leadNote.t0 && t <= S.leadNote.t1) assert.equal(S.leadNote.string, activeIdx, `${js.id} lead/string mismatch at t=${t}`);
    const lhStrMm = meshMinDistMm(hL, strs[activeIdx]);
    const rhThFbMm = meshMinDistMm(digitTris(hR, 4), fb);
    assert(lhStrMm >= 0.10 && lhStrMm <= 2.50, `${js.id} Bass LH-to-string out of range (${lhStrMm.toFixed(2)}mm) at t=${t}`);
    assert(rhThFbMm >= 0.10 && rhThFbMm <= 9.00, `${js.id} Bass RH thumb-to-FB out of range (${rhThFbMm.toFixed(2)}mm) at t=${t}`);
    report.bassMaxContactMm = Math.max(report.bassMaxContactMm, lhStrMm, rhThFbMm);
    if (!vib && (S.w0 > 0.95 || S.w1 > 0.95)) {
      const rhStrMm = meshMinDistMm(hR, strs[activeIdx]);
      assert(rhStrMm <= 2.50, `${js.id} Bass RH-to-string out of range (${rhStrMm.toFixed(2)}mm) at t=${t}`);
      report.bassMaxContactMm = Math.max(report.bassMaxContactMm, rhStrMm);
    }
    report.bassLiveCollisionChecks++;
  }

  // Zero overlapping bass notes & full 0.1 ms bass transition continuity across both Jazz Quartet songs
  for (const js of JAZZ_QUARTET_INSTRUMENT.songs) {
    const bp = JAZZ_QUARTET_INSTRUMENT.plan(js).parts.find(p => p.id === 'upright').plan;
    for (let i = 1; i < bp.notes.length; i++) {
      assert(bp.notes[i].t0 >= bp.notes[i - 1].t1 - 1e-4, `${js.id} overlapping bass notes at idx ${i}: ${bp.notes[i - 1].t1.toFixed(4)} > ${bp.notes[i].t0.toFixed(4)}`);
    }
    for (const nt of bp.notes) {
      const a = Math.max(0, nt.t0 - 0.15), b = Math.min(js.duration, nt.t0 + 0.15);
      let pL = null, pR = null;
      for (let tt = a; tt <= b; tt += 0.0001) {
        const S = HarpBassPercEngine.stateAt(bp, tt);
        if (pL) {
          const stepMm = Math.max(vlen(Kin.sub(S.handL.wrist, pL)), vlen(Kin.sub(S.handR.wrist, pR))) * 1000;
          report.bassMaxTransitionStepMm = Math.max(report.bassMaxTransitionStepMm, stepMm);
          assert(stepMm < 2.0, `${js.id} bass wrist jump ${stepMm.toFixed(2)}mm at t=${tt.toFixed(4)}`);
        }
        pL = S.handL.wrist; pR = S.handR.wrist;
      }
    }
  }
}

console.log(JSON.stringify(report, null, 2));
