'use strict';
const assert = require('node:assert/strict'), { loadDist } = require('./test-support.cjs');
loadDist([
  'kin', 'bow-hand', 'hand-surface', 'violin-skin', 'violin-fingering', 'violin-songs', 'violin-model', 'violin-hand', 'violin-hand-frames', 'violin-motion',
  'cello-fingering', 'cello-model', 'cello-motion', 'cello-songs', 'cello-poses',
  'guitar-fingering', 'guitar-motion', 'guitar-hands', 'guitar-hand-frames', 'guitar-skin', 'guitar-model',
  'wind-hands', 'woodwind-fingering', 'woodwind-songs', 'woodwind-model',
  'ensemble-songs', 'quintet-songs', 'ensemble-model', 'ensemble-instrument',
  'brass-clarinet-songs', 'brass-clarinet-model', 'trombone-songs', 'trombone-model', 'horn-songs', 'horn-model', 'bassoon-songs', 'bassoon-model', 'tuba-songs', 'tuba-model',
  'new-instruments-audio', 'new-instruments',
], 'instruments');

const report = { quartetSongs: 0, ensembleSongs: 0, windquintetSongs: 0, brassquintetSongs: 0, maxPlayers: 0, drawPrimitives: {}, staticMeshes: {}, minSeatSpacingM: Infinity, minSpacingByKind: {}, audioChecks: 0 };

for (const [kind, inst, expectedPlayers] of [
  ['quartet', QUARTET_INSTRUMENT, 4],
  ['windquintet', WIND_QUINTET_INSTRUMENT, 5],
  ['brassquintet', BRASS_QUINTET_INSTRUMENT, 5],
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
    inst.draw(mockR, inst.stateAt(P, song.duration * 0.35));
    assert(prims > expectedPlayers * 25, `${song.id} emitted too few primitives (${prims})`);
    if (kind === 'windquintet' || kind === 'brassquintet') {
      assert(staticMeshes > 0, `${song.id} expected staticMesh calls for Horn/Tuba`);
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
    createStereoPanner: () => node(), createDynamicsCompressor: () => node(),
  };
}

for (const inst of [WIND_QUINTET_INSTRUMENT, BRASS_QUINTET_INSTRUMENT]) {
  const song = inst.songs[0], plan = inst.plan(song);
  for (const stopEarly of [false, true]) {
    const ctx = mockAudioContext(), voice = inst.createVoice(ctx), shared = ctx.nodes.length;
    song.parts.forEach((pt, idx) => {
      const sample = pt.audioNotes[0] || [0, 0.5, 60, 84];
      const note = [sample[0], sample[1], sample[2], sample[3], idx];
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

console.log(JSON.stringify(report, null, 2));
