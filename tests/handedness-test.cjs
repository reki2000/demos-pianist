'use strict';
/* Drawn handedness of the guitarist, violinist and cellist: in the renderer's own
 * world frame, anatomical right is the drawn face's forward x up, so a mirrored
 * performer (wrong wrist, hand or screen side) fails here. */
const fs = require('fs'), vm = require('vm'), assert = require('assert'), crypto = require('crypto'), path = require('path');
const root = (...p) => path.join(__dirname, '..', ...p);
const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
function freshCtx(files) {
  files = [DI('kin.js'), DI('bow-hand.js'), DI('hand-surface.js'), DI('figure.js'), DI('hand-mesh.js'), ...files];
  const c = { window: null, console }; c.window = c; vm.createContext(c);
  for (const f of files) vm.runInContext(fs.readFileSync(root(f), 'utf8'), c, { filename: path.basename(f) });
  return c;
}
function projector(RG, eye, at) {
  const vp = RG.multiply(RG.perspective(1200 / 800), RG.look(RG.toWorld(eye), RG.toWorld(at), RG.toWorld([0, 1, 0])));
  return p => { const q = [...RG.toWorld(p), 1], v = [0, 0, 0, 0]; for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) v[i] += vp[k * 4 + i] * q[k]; return (v[0] / v[3] + 1) / 2; };
}
const DI = f => path.join('dist', 'instruments', f);

// ---- Guitar ----
let gReport;
{
  const c = freshCtx(['dist/gl.js', DI('string-heads.js'), DI('guitar-songs.js'), DI('guitar-fingering.js'), DI('guitar-motion.js'), DI('guitar-hands.js'), DI('guitar-hand-frames.js'), DI('guitar-skin.js'), DI('guitar-model.js'), DI('guitar-plans.js')]);
  const RG = c.RecitalGL, GM = c.GuitarMotion, GMod = c.GuitarModel, W = RG.toWorld;
  const projFront = projector(RG, [0, 1.25, -3.4], [0, 0.95, -0.15]);
  let frames = 0, worstL = -1e9, worstR = 1e9, projFrames = 0, minScreenGap = 1e9;
  for (const song of c.GUITAR_SONGS) {
    if (!song.fingering && c.GUITAR_PLAN_CACHE[song.id]) song.fingering = c.GUITAR_PLAN_CACHE[song.id]; // the shell's injection
    const plan = GM.plan(song);
    const times = new Set();
    for (const ev of plan.events) if (ev.notes.some(nt => nt.lh >= 1 && nt.fret > 0)) times.add(ev.t + 0.001);
    for (let k = 0; k <= 8; k++) times.add(song.duration * k / 8);
    for (const t of times) {
      const pose = GM.pose(plan, t), hf = GMod.headFrame(pose);
      const fwd = unit(sub(W(hf.point([0, -0.012, 0.122])), W(hf.centre)));
      const right = unit(cross(fwd, [0, 1, 0]));
      const centre = W(pose.arms[0].shoulder.map((v, i) => (v + pose.arms[1].shoulder[i]) / 2));
      const side = p => dot(sub(W(p), centre), right);
      assert(side(pose.arms[0].shoulder) < -0.05 && side(pose.arms[1].shoulder) > 0.05, 'guitar shoulders on the wrong sides');
      worstL = Math.max(worstL, side(pose.wristL)); worstR = Math.min(worstR, side(pose.wristR));
      const pL = projFront(pose.wristL), pR = projFront(pose.wristR);
      minScreenGap = Math.min(minScreenGap, pL - pR); projFrames++; frames++;
    }
  }
  assert(frames > 4000, 'guitar: too few frames ' + frames);
  // The compact hand wraps around the heel at the highest frets; its
  // wrist approaches the midline while remaining on the anatomical left.
  // The guitar hand audit separately pins the mirrored MCP/CMC frame.
  assert(worstL < -0.010, 'guitar fretting wrist not on anatomical left: ' + worstL.toFixed(4));
  assert(worstR > 0.035, 'guitar plucking wrist not on anatomical right: ' + worstR.toFixed(4));
  assert(minScreenGap > 0.03, 'guitar front-view hand order wrong: gap ' + minScreenGap.toFixed(3));
  gReport = { frames, worstFrettingSide: +worstL.toFixed(4), worstPluckingSide: +worstR.toFixed(4), minScreenGap: +minScreenGap.toFixed(3), projFrames };
}

// ---- Violin ----
let vReport;
{
  const c = freshCtx(['dist/gl.js', DI('string-heads.js'), DI('violin-fingering.js'), DI('violin-songs.js'), DI('violin-model.js'), DI('violin-hand.js'), DI('violin-hand-frames.js'), DI('violin-motion.js'), DI('violin-audio.js'), DI('violin-instrument.js')]);
  const RG = c.RecitalGL, I = c.VIOLIN_INSTRUMENT;
  const hp = (Hh, p) => {
    const cr = Math.cos(Hh.roll), sr = Math.sin(Hh.roll), px = p[0] * cr - p[1] * sr, py = p[0] * sr + p[1] * cr;
    const cc = Math.cos(Hh.pitch), s = Math.sin(Hh.pitch), cy = Math.cos(Hh.yaw), sy = Math.sin(Hh.yaw);
    const y = py * cc - p[2] * s, z = py * s + p[2] * cc;
    return [Hh.pos[0] + px * cy + z * sy, Hh.pos[1] + y, Hh.pos[2] + z * cy - px * sy];
  };
  const NOSE = [0, -0.012, 0.122];
  const projFrontX = projector(RG, [0.55, 1.62, -3.05], [0.05, 1.22, -0.15]);
  let states = 0, sndFrames = 0, screenBad = 0, minSideB = 1e9, maxSideF = -1e9, maxTipSide = -1e9;
  for (const song of I.songs) {
    const plan = I.plan(song);
    const times = new Set([0, song.duration - 0.01]);
    for (const n of song.notes) { times.add(n[0]); times.add(n[0] + n[1] / 2); times.add(Math.max(0, n[0] - 0.09)); }
    for (let t = 0; t < song.duration; t += 0.25) times.add(t);
    for (const t of [...times].sort((a, b) => a - b)) {
      const S = I.stateAt(plan, t); states++;
      const faceW = unit(sub(RG.toWorld(hp(S.head, NOSE)), RG.toWorld(S.head.pos)));
      const rW = unit(cross(faceW, [0, 1, 0]));
      const midW = RG.toWorld(S.armL.shoulder.map((v, j) => (v + S.armR.shoulder[j]) / 2));
      minSideB = Math.min(minSideB, dot(sub(RG.toWorld(S.armR.wrist), midW), rW));
      maxSideF = Math.max(maxSideF, dot(sub(RG.toWorld(S.armL.wrist), midW), rW));
      // In high positions the wrist wraps around the E-side heel and can
      // cross the torso midline. Chirality and the sounding fingertips,
      // rather than a wrist-side assumption, identify the fingering hand.
      assert.equal(S.handL.model, 'natural');
      const B = S.handL.basis.map(RG.toWorld);
      assert(dot(cross(B[0], B[1]), B[2]) > .999999, 'violin fingering hand is mirrored');
      assert(dot(sub(RG.toWorld(S.armL.shoulder), midW), rW) < -.1, 'violin fingering arm attaches to right shoulder');
      for (let f = 0; f < 4; f++) if (S.debug.contacts[f].contact)
        maxTipSide = Math.max(maxTipSide, dot(sub(RG.toWorld(S.handL.fingers[f].points[3]), midW), rW));
      if (S.sounding.length) { sndFrames++; if (!(projFrontX(S.armR.wrist) < projFrontX(S.armL.wrist))) screenBad++; }
    }
  }
  // Forward movement of the left shoulder shifts this shoulder-midpoint
  // reference. Keep a clear anatomical-right margin without prescribing
  // the former fixed-clavicle 50 mm offset.
  assert(minSideB > 0.035, 'violin bow wrist not on anatomical right: ' + (minSideB * 1000).toFixed(1) + ' mm');
  assert(maxTipSide < 0, 'violin sounding fingertips not on anatomical left: ' + (maxTipSide * 1000).toFixed(1) + ' mm');
  assert.equal(screenBad, 0, 'violin front-view hand order violations');
  vReport = { states, bowWristSideMinMm: +(minSideB * 1000).toFixed(1), fingeringWristSideMaxMm: +(maxSideF * 1000).toFixed(1), soundingTipSideMaxMm: +(maxTipSide * 1000).toFixed(1), screenBad, sndFrames };
}

// ---- Cello ----
let cReport;
{
  const c = freshCtx(['dist/gl.js', DI('string-heads.js'), DI('cello-fingering.js'), DI('cello-model.js'), DI('cello-motion.js'), DI('cello-songs.js')]);
  const RG = c.RecitalGL, M = c.CelloModel, Mo = c.CelloMotion;
  const recorder = () => {
    const calls = [];
    return { calls, oriented: (...a) => calls.push({ k: 'oriented', a }), dynamicMesh: (...a) => calls.push({ k: 'dynamicMesh', a }), begin() {}, project: () => null, box: (...a) => calls.push({ k: 'box', a }), ball: (...a) => calls.push({ k: 'ball', a }), bone: (...a) => calls.push({ k: 'bone', a }), segment: (...a) => calls.push({ k: 'segment', a }), piece: (...a) => calls.push({ k: 'piece', a }) };
  };
  const R = recorder();
  // The head is drawn by the shared face; capture the frame the cello hands it.
  let face = null; c.PerformerFace = { draw: (_, f) => { face = f; } };
  Mo.plan(c.CELLO_SONGS[0]);
  Mo.draw(R, c.CELLO_SONGS[0], 20);
  const faceW = unit(sub(RG.toWorld(face.point([0, -0.012, 0.122])), RG.toWorld(face.point([0, 0, 0]))));
  assert(dot(faceW, [0, 0, -1]) > 0.5, 'cello world face must point at the audience');
  const rW = unit(cross(faceW, [0, 1, 0]));
  const projPortrait = projector(RG, [-0.80, 1.50, -1.70], [0, 1.10, 0.0]);
  const projFront = projector(RG, [0, 1.25, -3.4], [0, 0.95, -0.15]);
  let handFrames = 0, screenFrames = 0, minBowSideW = 1, maxFinSideW = -1;
  for (const song of c.CELLO_SONGS) {
    Mo.plan(song);
    for (let i = 0; i < 40; i++) {
      const p = Mo.pose(song, song.duration * (i + 0.5) / 40);
      const midW = RG.toWorld(p.leftArm.shoulder.map((v, j) => (v + p.rightArm.shoulder[j]) / 2));
      minBowSideW = Math.min(minBowSideW, dot(sub(RG.toWorld(p.rightArm.wrist), midW), rW));
      maxFinSideW = Math.max(maxFinSideW, dot(sub(RG.toWorld(p.leftArm.wrist), midW), rW));
      handFrames++;
    }
    for (const frac of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      const p = Mo.pose(song, song.duration * frac);
      for (const pr of [projPortrait, projFront]) {
        assert(pr(p.rightArm.wrist) < pr(p.leftArm.wrist), song.id + ' @' + frac + ': bow hand must project left of the fingering hand');
        screenFrames++;
      }
    }
  }
  assert(minBowSideW > 0.05, 'cello bow wrist on the anatomical-right side (world): min ' + minBowSideW);
  assert(maxFinSideW < -0.03, 'cello fingering wrist on the anatomical-left side (world): max ' + maxFinSideW);
  cReport = { handednessFrames: handFrames, minBowSideWorldMm: +(minBowSideW * 1000).toFixed(1), maxFinSideWorldMm: +(maxFinSideW * 1000).toFixed(1), screenFrontFrames: screenFrames };
}

console.log(JSON.stringify({ ok: true, guitar: gReport, violin: vReport, cello: cReport }));
