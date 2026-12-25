'use strict';
/* Instrument adapters (window.INSTRUMENTS): one uniform interface over the
 * instrument modules for shell.js.
 *
 * { id, family, label, performerLabel, detailLabel, buttonLabels, scoreHint, shots,
 *   songs(), plan(song), pose(plan,t), draw(R,plan,t,song), wrists(pose),
 *   createVoice(ctx,volume,destination), startNote(...), stopVoice(v), setVolume(v,x),
 *   drawScore(canvas,song,plan,t), scoreTime(canvas,x) }
 *
 * Modules are looked up when used, because loader.js fetches them on demand.
 * Guitar fingering plans are expensive (a beam search, seconds per song):
 * guitar-plans.js ships them and beforePlan() injects them. */
(() => {
const noteName = n => ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'][n % 12] + (Math.floor(n / 12) - 1);
// ------------------------------------------------------------------
// Adapters: normalize each module's INTERFACE entry point.
// ------------------------------------------------------------------
const plans = new Map();       // 'inst:song' -> motion plan
function getPlan(inst, song) {
  const key = inst.id + ':' + song.id;
  if (!plans.has(key)) { inst.beforePlan && inst.beforePlan(song); plans.set(key, inst.plan(song)); }
  return plans.get(key);
}
function makeAdapter(o) {
  const I = () => window[o.global];
  return {
    id: o.id, family: o.family || 'other', trackPose: o.trackPose !== false,
    label: o.label, performerLabel: o.performerLabel, collection: o.collection,
    detailLabel: o.detailLabel, buttonLabels: o.buttonLabels || null, scoreHint: o.scoreHint, formatNote: o.formatNote, I,
    songs: () => I().songs, plan: s => I().plan(s), pose: (p, t) => I().stateAt(p, t),
    draw(R, p, t) { const st = I().stateAt(p, t); I().draw(R, st); return st; },
    wrists: o.wrists || (() => ({})),
    createVoice: (ctx, vol, destination) => I().createVoice(ctx, { volume: vol, destination }),
    startNote(v, song, i, when, speed, plan) {
      if (o.noteOnly) v.startNote(song.notes[i], when, speed);
      else v.startNote(song, song.notes[i], when, speed, plan?.notes?.[i]);
    },
    stopVoice: v => v.stopAll(), setVolume: (v, x) => v.setVolume(x),
    drawScore(cv, song, plan, t) {
      if (o.drawScore) return o.drawScore(cv, song, plan, t);
      const cfg = I().scoreConfig;
      window.StringScore.render(cv, {
        song: song.scoreNotes ? { ...song, notes: song.scoreNotes } : song, t,
        beatAt: s => s * song.bpm / 60,
        signature: song.signatures[0], fifths: song.keySignature.fifths,
        clefFor: o.clefFor ? (() => o.clefFor(song)) : () => (cfg?.clef || 'treble'),
        ...(cfg?.annotation ? { annotation: i => cfg.annotation(plan.notes[i]) } : {}),
      });
    },
    scoreTime: o.scoreTime || ((cv, x) => window.StringScore.timeAt(cv, x)), shots: o.shots,
  };
}
const windWrists = st => ({ bow: st.armR.wrist, fin: st.armL.wrist, shB: st.armR.shoulder, shF: st.armL.shoulder });
const transposedScores = new WeakMap();
function drawTransposedScore(cv, song, plan, t, annotationFn) {
  let scoreSong = song;
  if (song.writtenTranspose) {
    scoreSong = transposedScores.get(song);
    if (!scoreSong) {
      const tr = song.writtenTranspose;
      scoreSong = { ...song, notes: (song.scoreNotes || song.notes).map(([s, d, p, v]) => [s, d, p + tr, v]) };
      transposedScores.set(song, scoreSong);
    }
  }
  window.StringScore.render(cv, {
    song: scoreSong, t,
    beatAt: s => s * song.bpm / 60,
    signature: song.signatures[0],
    fifths: song.writtenFifths ?? song.keySignature.fifths,
    clefFor: () => 'treble',
    ...(annotationFn ? { annotation: i => annotationFn(plan.notes[i]) } : {}),
  });
}
const ADAPTERS = {
  guitar: {
    id: 'guitar', family: 'strings', trackPose: true, label: 'Guitar', performerLabel: 'GUITARIST', collection: 'THE GUITAR COLLECTION',
    detailLabel: 'SOUNDHOLE',
    scoreHint: 'Gold notes are sounding · LH finger and (string) below, RH finger above · written 8vb as printed guitar music',
    I: () => window.GUITAR_INSTRUMENT,
    songs: () => window.GUITAR_INSTRUMENT.songs,
    beforePlan(song) { // inject the precomputed fingering cache
      if (!song.fingering && window.GUITAR_PLAN_CACHE && window.GUITAR_PLAN_CACHE[song.id])
        song.fingering = window.GUITAR_PLAN_CACHE[song.id];
    },
    plan: song => window.GUITAR_INSTRUMENT.planMotion(song),
    pose: (plan, t) => window.GUITAR_INSTRUMENT.pose(plan, t),
    prevPose: null, prevTime: null, prevPlan: null,
    draw(R, plan, t) {
      let pose = window.GUITAR_INSTRUMENT.pose(plan, t);
      if (this.prevPlan === plan && this.prevPose && this.prevTime != null) {
        const dt = t - this.prevTime;
        if (dt > 0 && dt < 0.12 && window.GuitarMotion?.soften) pose = window.GuitarMotion.soften(this.prevPose, pose, dt);
      }
      this.prevPose = pose; this.prevTime = t; this.prevPlan = plan;
      window.GUITAR_INSTRUMENT.buildPerformer(R, pose, t);
      return pose;
    },
    wrists: pose => ({ bow: pose.wristR, fin: pose.wristL, shB: pose.arms[1].shoulder, shF: pose.arms[0].shoulder }),
    createVoice: (ctx, vol, destination) => window.GUITAR_INSTRUMENT.createVoice(ctx, { volume: vol, destination }),
    startNote(voice, song, i, when) {
      const n = song.notes[i], a = song.fingering.assignments[i];
      voice.startNote({ pitch: n[2], velocity: n[3], string: a.string, fret: a.fret }, when);
    },
    stopVoice: v => v.stopAll(),
    setVolume: (v, x) => v.setVolume(x),
    drawScore(cv, song, plan, t) { // the module expects a sized, scaled canvas
      const dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
      window.GUITAR_INSTRUMENT.drawScore(c, song, plan, t, cv.clientWidth, cv.clientHeight);
    },
    scoreTime: (cv, x) => window.GuitarScore.timeAt(cv, x),
    shots: {
      auto: [{ eye: [1.7, 1.9, -2.2], at: [0.1, 1.15, -0.3], label: '01 / Front' }],
      hands: pose => ({ eye: [pose.palm[0] - 0.18, pose.palm[1] + 0.34, pose.palm[2] - 0.52], at: pose.palm, label: 'Left hand on the neck' }),
      portrait: { eye: [1.15, 1.95, -1.5], at: [0.05, 1.35, -0.1], label: 'Head · torso · wrists' },
      detail: { eye: [-0.75, 1.5, -1.25], at: [0.02, 1.05, -0.28], label: 'Right hand over the soundhole' },
      wide: { eye: [-2.9, 2.3, -3.4], at: [0, 1.0, 0], label: '01 / Stage' },
    },
  },
  violin: {
    id: 'violin', family: 'strings', trackPose: true, label: 'Violin', performerLabel: 'VIOLINIST', collection: 'THE VIOLIN COLLECTION',
    detailLabel: 'BOW',
    scoreHint: 'Gold notes are sounding · string · finger below the note, bow mark above',
    I: () => window.VIOLIN_INSTRUMENT,
    songs: () => window.VIOLIN_INSTRUMENT.songs,
    plan: song => window.VIOLIN_INSTRUMENT.plan(song),
    pose: (plan, t) => window.VIOLIN_INSTRUMENT.stateAt(plan, t),
    draw(R, plan, t) { const st = window.VIOLIN_INSTRUMENT.stateAt(plan, t); window.VIOLIN_INSTRUMENT.draw(R, st); return st; },
    wrists: st => ({ bow: st.armR.wrist, fin: st.armL.wrist, shB: st.armR.shoulder, shF: st.armL.shoulder }),
    createVoice: (ctx, vol, destination) => window.VIOLIN_INSTRUMENT.createVoice(ctx, { volume: vol, destination }),
    startNote(voice, song, i, when, speed, plan) { voice.startNote(song, song.notes[i], when, speed, plan.notes[i]); },
    stopVoice: v => v.stopAll(),
    setVolume: (v, x) => v.master && v.master.gain.setTargetAtTime(x * 0.9, v.master.context.currentTime, 0.03),
    drawScore(cv, song, plan, t) {
      const cfg = window.VIOLIN_INSTRUMENT.scoreConfig;
      window.StringScore.render(cv, {
        song, t, beatAt: s => window.PianoScore.beatAt(song, s),
        signatureAt: b => window.PianoScore.signatureAt(song, b), fifthsAt: b => window.PianoScore.keyAt(song, b).fifths,
        clefFor: () => 'treble',
        annotation: i => cfg.annotation(plan.notes[i]), above: i => cfg.bowMark(plan.notes[i]),
      });
    },
    shots: {
      auto: [{ eye: [0.55, 1.62, -3.05], at: [0.05, 1.22, -0.15], label: '01 / Front' }],
      hands: { eye: [1.00, 1.74, -1.02], at: [0.27, 1.42, -0.34], label: 'Hands on the fingerboard' },
      portrait: { eye: [-0.80, 1.80, -1.30], at: [0.10, 1.46, -0.20], label: 'Head · torso · wrists' },
      detail: { eye: [-1.30, 1.58, -1.20], at: [-0.12, 1.40, -0.28], label: 'Bow at the frog' },
      wide: { eye: [2.6, 2.2, -3.4], at: [0, 1.05, 0], label: '01 / Stage' },
    },
  },
  cello: {
    id: 'cello', family: 'strings', trackPose: true, label: 'Cello', performerLabel: 'CELLIST', collection: 'THE CELLO COLLECTION',
    detailLabel: 'BOW',
    scoreHint: 'Gold notes are sounding · string · finger below the note · the clef follows the register (bass / tenor / treble)',
    I: () => window.CELLO_INSTRUMENT,
    songs: () => window.CELLO_INSTRUMENT.songs,
    plan: song => window.CELLO_INSTRUMENT.planMotion(song),
    performer: null, // built on first use
    pose: (plan, t, song) => window.CelloMotion.pose(song, t),
    draw(R, plan, t, song) {
      if (!this.performer) this.performer = window.CELLO_INSTRUMENT.buildPerformer(R);
      return this.performer.draw(song, t);
    },
    wrists: pose => ({ bow: pose.rightArm.wrist, fin: pose.leftArm.wrist, shB: pose.rightArm.shoulder, shF: pose.leftArm.shoulder }),
    createVoice: (ctx, vol, destination) => window.CELLO_INSTRUMENT.createVoice(ctx, destination || ctx.destination),
    startNote(voice, song, i, when, speed) {
      const n = song.notes[i];
      voice.noteOn({ pitch: n[2], velocity: n[3], time: when, duration: n[1] / speed });
    },
    stopVoice: v => v.allNotesOff(),
    setVolume: (v, x) => v.setVolume(x),
    drawScore(cv, song, plan, t) {
      const cfg = window.CELLO_INSTRUMENT.scoreConfig;
      // Meters/keys of these specific editions (BWV 1007 movements are
      // in G major; the module's Swan is the D-major WIMA edition).
      const meta = {
        prelude: { fifths: 1, signature: { numerator: 4, denominator: 4 } },
        gigue: { fifths: 1, signature: { numerator: 6, denominator: 8 } },
        menuet: { fifths: 1, signature: { numerator: 3, denominator: 4 } },
        swan: { fifths: 2, signature: { numerator: 4, denominator: 4 } },
      }[song.id] || { fifths: 0, signature: { numerator: 4, denominator: 4 } };
      window.StringScore.render(cv, {
        song, t, beatAt: s => s / song.celloOptions.secPerBeat,
        signature: meta.signature, fifths: meta.fifths,
        clefFor: p => cfg.clefFor(p),
        annotation: i => cfg.fingeringLabel(song.cello.notes[i]),
      });
    },
    shots: {
      auto: [{ eye: [-2.3, 1.65, -3.3], at: [0, 0.92, -0.10], label: '01 / Stage' }],
      hands: { eye: [1.30, 1.60, -1.25], at: [0.30, 1.08, -0.20], label: 'Left hand on the fingerboard' },
      portrait: { eye: [-0.80, 1.50, -1.70], at: [0, 1.10, 0.0], label: 'Head · torso · wrists' },
      detail: { eye: [-1.50, 1.10, -1.50], at: [-0.02, 0.90, -0.30], label: 'Bow at the strings' },
      wide: { eye: [-2.3, 1.65, -3.3], at: [0, 0.92, -0.10], label: '01 / Stage' },
    },
  },
  viola: makeAdapter({
    id: 'viola', family: 'strings', label: 'Viola', performerLabel: 'VIOLIST', collection: 'THE VIOLA COLLECTION', detailLabel: 'BOW', global: 'VIOLA_INSTRUMENT', wrists: windWrists,
    clefFor: () => 'alto',
    scoreHint: 'Gold notes are sounding · Solo Viola (C3–G3–D4–A4) · natural left hand & alternating bow',
    shots: {
      auto: [{ eye: [0.55, 1.56, -2.95], at: [0.05, 1.18, -0.15], label: '01 / Front' }],
      hands: { eye: [1.00, 1.74, -1.02], at: [0.27, 1.42, -0.34], label: 'Hands on the fingerboard' },
      portrait: { eye: [-0.80, 1.80, -1.30], at: [0.10, 1.46, -0.20], label: 'Head · torso · wrists' },
      detail: { eye: [-1.30, 1.58, -1.20], at: [-0.12, 1.40, -0.28], label: 'Bow at the frog' },
      wide: { eye: [2.6, 2.2, -3.4], at: [0, 1.05, 0], label: '01 / Stage' },
    },
  }),
  flute: makeAdapter({
    id: 'flute', family: 'woodwinds', label: 'Flute', performerLabel: 'FLUTIST', collection: 'THE FLUTE COLLECTION', detailLabel: 'KEYS', global: 'FLUTE_INSTRUMENT', noteOnly: true, wrists: windWrists,
    scoreHint: 'Gold notes are sounding · Boehm fingering below (T = thumb, 1–3 = fingers, + = G#, Eb/C/C# = footjoint)',
    shots: {
      auto: [{ eye: [-0.45, 1.56, -2.85], at: [-0.12, 1.18, -0.10], label: '01 / Front' }],
      hands: { eye: [-0.30, 1.72, -0.78], at: [-0.28, 1.46, -0.16], label: 'Both hands on the Boehm keys' },
      portrait: { eye: [-0.85, 1.66, -1.15], at: [-0.08, 1.48, -0.10], label: 'Head · embouchure · torso' },
      detail: { eye: [-0.35, 1.62, -0.62], at: [-0.32, 1.45, -0.17], label: 'Keywork close-up' },
      wide: { eye: [-2.1, 1.95, -3.2], at: [-0.05, 1.05, 0], label: '01 / Stage' },
    },
  }),
  oboe: makeAdapter({
    id: 'oboe', family: 'woodwinds', label: 'Oboe', performerLabel: 'OBOIST', collection: 'THE OBOE COLLECTION', detailLabel: 'KEYS', global: 'OBOE_INSTRUMENT', noteOnly: true, wrists: windWrists,
    scoreHint: 'Gold notes are sounding · Conservatoire fingering below (¹/² = octave keys, ½ = half-hole, 1–3 = fingers)',
    shots: {
      auto: [{ eye: [0.55, 1.54, -2.85], at: [0, 1.16, -0.15], label: '01 / Front' }],
      hands: { eye: [0.36, 1.50, -0.82], at: [0, 1.24, -0.32], label: 'Both hands on the oboe keys' },
      portrait: { eye: [-0.85, 1.62, -1.15], at: [0, 1.44, -0.14], label: 'Head · reed · torso' },
      detail: { eye: [0.22, 1.38, -0.74], at: [0, 1.22, -0.33], label: 'Keywork close-up' },
      wide: { eye: [2.2, 1.95, -3.2], at: [0, 1.05, 0], label: '01 / Stage' },
    },
  }),
  clarinet: makeAdapter({
    id: 'clarinet', family: 'woodwinds', label: 'Clarinet', performerLabel: 'CLARINETIST', collection: 'THE CLARINET COLLECTION', detailLabel: 'KEYS', global: 'CLARINET_INSTRUMENT', wrists: windWrists,
    scoreHint: 'Gold notes are sounding · Boehm clarinet fingering below (R = register key, T = thumb, 1–3 = fingers)',
    shots: {
      auto: [{ eye: [0.55, 1.20, -2.59], at: [0, 1.02, -0.24], label: '01 / Clarinet' }],
      hands: { eye: [0.36, 1.44, -0.95], at: [0, 1.22, -0.34], label: 'Clarinet keywork' },
      portrait: { eye: [-0.85, 1.56, -1.15], at: [0, 1.42, -0.14], label: 'Clarinetist portrait' },
      detail: { eye: [0.25, 1.32, -0.82], at: [0, 1.18, -0.36], label: 'Keys & bell' },
      wide: { eye: [1.8, 1.65, -2.8], at: [0, 1.02, -0.20], label: '01 / Stage' },
    },
  }),
  saxophone: makeAdapter({
    id: 'saxophone', family: 'woodwinds', label: 'Saxophone', performerLabel: 'SAXOPHONIST', collection: 'THE SAXOPHONE COLLECTION', detailLabel: 'BELL', buttonLabels: { portrait: 'Neck & Reed', pedal: 'Bell' }, global: 'SAX_INSTRUMENT', wrists: windWrists,
    scoreHint: 'Gold notes are sounding · E♭ Alto Saxophone · written in treble clef (+M6) · fingering below',
    drawScore: (cv, song, plan, t) => drawTransposedScore(cv, song, plan, t, window.SAX_INSTRUMENT.scoreConfig.annotation),
    shots: {
      auto: [{ eye: [0.55, 1.40, -2.60], at: [-0.02, 1.24, -0.25], label: '01 / Alto Saxophone' }],
      hands: pose => {
        const m = pose?.cameraSubjects ? [
          (pose.cameraSubjects.left[0] + pose.cameraSubjects.right[0]) * 0.5,
          (pose.cameraSubjects.left[1] + pose.cameraSubjects.right[1]) * 0.5,
          (pose.cameraSubjects.left[2] + pose.cameraSubjects.right[2]) * 0.5,
        ] : [-0.03, 1.20, -0.26];
        return { eye: [m[0] + 0.56, m[1] + 0.22, m[2] - 0.80], at: m, label: 'Both hands on pearl keys' };
      },
      portrait: { eye: [0.68, 1.62, -0.96], at: [0, 1.50, -0.14], label: 'Neck, mouthpiece & embouchure' },
      detail: { eye: [-0.56, 1.30, -1.22], at: [-0.10, 1.08, -0.34], label: 'J-bow & brass bell' },
      wide: { eye: [-0.72, 1.44, -2.75], at: [-0.02, 1.22, -0.25], label: '01 / Stage' },
    },
  }),
  trumpet: makeAdapter({
    id: 'trumpet', family: 'brass', label: 'Trumpet', performerLabel: 'TRUMPETER', collection: 'THE TRUMPET COLLECTION', detailLabel: 'VALVES', global: 'TRUMPET_INSTRUMENT', wrists: windWrists,
    scoreHint: 'Gold notes are sounding · 3-valve piston fingering below (0 = open, 1/2/3 = valves)',
    shots: {
      auto: [{ eye: [-0.68, 1.31, -2.56], at: [0, 1.15, -0.26], label: '01 / Trumpet' }],
      hands: { eye: [-0.55, 1.68, -0.88], at: [0, 1.48, -0.36], label: '3-Valve pistons' },
      portrait: { eye: [0.85, 1.56, -1.10], at: [0, 1.46, -0.24], label: 'Trumpeter portrait' },
      detail: { eye: [-0.48, 1.58, -0.95], at: [0, 1.48, -0.44], label: 'Bell & pistons' },
      wide: { eye: [-1.8, 1.65, -2.8], at: [0, 1.10, -0.24], label: '01 / Stage' },
    },
  }),
  trombone: makeAdapter({
    id: 'trombone', family: 'brass', label: 'Trombone', performerLabel: 'TROMBONIST', collection: 'THE TROMBONE COLLECTION', detailLabel: 'SLIDE', global: 'TROMBONE_INSTRUMENT', wrists: windWrists,
    clefFor: () => 'bass',
    scoreHint: 'Gold notes are sounding · B♭ Tenor Trombone · slide positions 1–7 below',
    shots: {
      auto: [{ eye: [-1.45, 1.57, -0.70], at: [-0.03, 1.43, -0.45], label: '01 / Trombone' }],
      hands: pose => {
        const g = pose?.cameraSubjects?.slideGrip || [-0.04, 1.43, -0.40];
        return { eye: [g[0] - 0.62, g[1] + 0.18, g[2] - 0.58], at: g, label: 'Right hand on slide' };
      },
      portrait: { eye: [0.85, 1.68, -1.09], at: [0, 1.54, -0.14], label: 'Trombonist portrait' },
      detail: { eye: [-0.55, 1.58, -1.83], at: [-0.03, 1.38, -0.78], label: 'Outer slide & bell' },
      wide: { eye: [-1.95, 1.68, -2.85], at: [0, 1.12, -0.32], label: '01 / Stage' },
    },
  }),
  horn: makeAdapter({
    id: 'horn', family: 'brass', label: 'Horn', performerLabel: 'HORNIST', collection: 'THE FRENCH HORN COLLECTION', detailLabel: 'BELL', global: 'HORN_INSTRUMENT', wrists: windWrists,
    scoreHint: 'Gold notes are sounding · F/B♭ Double Horn · written in F (P5 above concert) · T = B♭ thumb trigger',
    drawScore: (cv, song, plan, t) => drawTransposedScore(cv, song, plan, t, window.HORN_INSTRUMENT.scoreConfig.annotation),
    shots: {
      auto: [{ eye: [0.65, 1.36, -2.61], at: [0, 1.18, -0.26], label: '01 / French Horn' }],
      hands: pose => {
        const v = pose?.cameraSubjects?.valves || [0.06, 1.28, -0.32];
        return { eye: [v[0] + 0.58, v[1] + 0.22, v[2] - 0.52], at: v, label: 'LH rotary valves & B♭ trigger' };
      },
      portrait: { eye: [0.85, 1.70, -1.09], at: [0, 1.54, -0.14], label: 'Hornist portrait' },
      detail: { eye: [-0.92, 1.06, 0.34], at: [-0.17, 1.15, -0.24], label: 'RH cupped inside bell' },
      wide: { eye: [-0.80, 1.42, -2.81], at: [0, 1.18, -0.26], label: '01 / Stage' },
    },
  }),
  bassoon: makeAdapter({
    id: 'bassoon', family: 'woodwinds', label: 'Bassoon', performerLabel: 'BASSOONIST', collection: 'THE BASSOON COLLECTION', detailLabel: 'KEYS', global: 'BASSOON_INSTRUMENT', wrists: windWrists,
    clefFor: () => 'bass',
    scoreHint: 'Gold notes are sounding · Heckel Bassoon (B♭1–C5) · LT+holes | RT+holes (+ = pinky)',
    shots: {
      auto: [{ eye: [-0.55, 1.25, -3.00], at: [0, 1.10, -0.30], label: '01 / Bassoon' }],
      hands: pose => {
        const m = pose?.cameraSubjects?.hands || [-0.01, 1.12, -0.26];
        return { eye: [m[0] - 0.80, m[1] + 0.30, m[2] - 1.10], at: m, label: 'LH wing & RH boot joints' };
      },
      portrait: { eye: [0.58, 1.64, -0.94], at: [0, 1.52, -0.14], label: 'Bocal & double reed' },
      detail: { eye: [-0.59, 1.28, -0.16], at: [0.03, 1.24, -0.22], label: 'Back thumb whisper & flick keys' },
      wide: { eye: [1.20, 1.35, -3.25], at: [0, 1.00, -0.25], label: '01 / Stage' },
    },
  }),
  tuba: makeAdapter({
    id: 'tuba', family: 'brass', label: 'Tuba', performerLabel: 'TUBIST', collection: 'THE TUBA COLLECTION', detailLabel: 'VALVES', global: 'TUBA_INSTRUMENT', wrists: windWrists,
    clefFor: () => 'bass',
    scoreHint: 'Gold notes are sounding · 4-Valve BB♭ Concert Tuba · piston combinations 0–24 below',
    shots: {
      auto: [{ eye: [-0.65, 0.92, -2.92], at: [0, 0.74, -0.12], label: '01 / Tuba' }],
      hands: pose => {
        const v = pose?.cameraSubjects?.valves || [-0.19, 0.82, -0.35];
        return { eye: [v[0] - 0.70, v[1] + 0.22, v[2] - 0.72], at: v, label: 'Four pistons' };
      },
      portrait: { eye: [-0.90, 1.36, -1.00], at: [0, 1.22, -0.10], label: 'Tubist embouchure' },
      detail: { eye: [0.85, 1.02, -1.14], at: [0.205, 1.405, -0.285], label: 'Bell flare' },
      wide: { eye: [-1.60, 1.09, -2.95], at: [0, 0.85, -0.20], label: '01 / Stage' },
    },
  }),
  harp: makeAdapter({
    id: 'harp', family: 'strings', trackPose: false, label: 'Harp', performerLabel: 'HARPIST', collection: 'THE HARP COLLECTION', detailLabel: 'STRINGS', global: 'HARP_INSTRUMENT',
    scoreHint: 'Gold notes are sounding · 47-string Concert Grand Harp (red = C, blue = F)',
    shots: {
      auto: [{ eye: [-1.15, 1.02, -3.03], at: [0, 0.82, -0.38], label: '01 / Concert Harp' }],
      hands: { eye: [-0.95, 1.20, -1.12], at: [-0.04, 1.02, -0.44], label: 'Hands on strings' },
      portrait: { eye: [-0.85, 1.42, -1.05], at: [0, 1.24, 0.02], label: 'Harpist portrait' },
      detail: { eye: [-0.85, 0.62, -1.45], at: [-0.04, 0.35, -0.35], label: '7 Pedals & base' },
      wide: { eye: [-1.8, 1.35, -3.3], at: [0, 0.86, -0.38], label: '01 / Stage' },
    },
  }),
  bass: makeAdapter({
    id: 'bass', family: 'strings', trackPose: false, label: 'Bass', performerLabel: 'BASSIST', collection: 'THE DOUBLE BASS COLLECTION', detailLabel: 'BOW', global: 'BASS_INSTRUMENT',
    scoreHint: 'Gold notes are sounding · Upright Double Bass (E1–A1–D2–G2) · alternating French bow',
    shots: {
      auto: [{ eye: [-0.65, 1.06, -3.05], at: [0.12, 0.88, -0.20], label: '01 / Double Bass' }],
      hands: { eye: [0.85, 1.60, -1.25], at: [0.19, 1.42, -0.24], label: 'Left hand shifts' },
      portrait: { eye: [-0.85, 1.72, -1.10], at: [0, 1.54, -0.05], label: 'Bassist portrait' },
      detail: { eye: [-0.65, 0.92, -1.55], at: [0.20, 0.74, -0.39], label: 'French bow' },
      wide: { eye: [-1.8, 1.45, -3.4], at: [0.10, 0.90, -0.20], label: '01 / Stage' },
    },
  }),
  percussion: makeAdapter({
    id: 'percussion', family: 'percussion', trackPose: false, label: 'Percussion', performerLabel: 'PERCUSSIONIST', collection: 'CONCERT PERCUSSION', detailLabel: 'MALLETS', global: 'PERCUSSION_INSTRUMENT',
    clefFor: song => song.percKind === 'timpani' ? 'bass' : 'treble',
    scoreHint: 'Gold notes are sounding · Rosewood Marimba & 4 Copper Timpani',
    shots: {
      auto: [{ eye: [0, 1.24, -3.21], at: [0, 0.82, -0.46], label: '01 / Percussion' }],
      hands: { eye: [0.35, 2.05, -1.85], at: [0, 0.92, -0.50], label: 'Mallets overhead' },
      portrait: { eye: [0.85, 1.48, -1.70], at: [0, 1.22, -0.25], label: 'Percussionist' },
      detail: { eye: [-0.45, 1.32, -1.65], at: [0, 0.94, -0.48], label: 'Mallet detail' },
      wide: { eye: [-1.8, 1.65, -3.3], at: [0, 0.86, -0.46], label: '01 / Stage' },
    },
  }),
  drums: makeAdapter({
    id: 'drums', family: 'percussion', trackPose: true, label: 'Jazz Drums', performerLabel: 'DRUMMER', collection: 'THE JAZZ DRUM COLLECTION', detailLabel: 'PEDALS', buttonLabels: { portrait: 'Drummer', pedal: 'Pedals' }, global: 'DRUMS_INSTRUMENT', wrists: windWrists,
    formatNote: p => window.DRUMS_DATA?.formatNote(p) || noteName(p),
    drawScore: (cv, song, plan, t) => window.DrumsScore.render(cv, { song, plan, t }),
    scoreTime: (cv, x) => window.DrumsScore.timeAt(cv, x),
    scoreHint: 'Gold hits are sounding · Jazz Drum Kit (Ride · HH · Snare · Toms · Kick) · × cymbals · ● drums · ○ open HH',
    shots: {
      auto: [{ eye: [0.45, 1.18, -3.00], at: [0, 0.72, -0.35], label: '01 / Jazz Kit' }],
      hands: pose => {
        const h = pose?.cameraSubjects?.hands || [0.02, 0.92, -0.32];
        return { eye: [h[0] - 0.14, h[1] + 0.34, h[2] - 0.88], at: h, label: 'Matched grip & sticks' };
      },
      portrait: { eye: [-1.15, 1.48, -1.45], at: [0, 1.12, -0.04], label: 'Drummer portrait' },
      detail: { eye: [0.58, 0.42, 0.54], at: [-0.02, 0.18, -0.34], label: 'Kick beater & hi-hat pedal' },
      wide: { eye: [-1.45, 1.42, -3.15], at: [0, 0.76, -0.32], label: '01 / Stage' },
    },
  }),
  quartet: makeAdapter({
    id: 'quartet', family: 'ensemble', trackPose: false, label: 'Quartet', performerLabel: 'QUARTET', collection: 'STRING QUARTET (4 PLAYERS)', detailLabel: 'STRINGS', global: 'QUARTET_INSTRUMENT',
    scoreHint: 'Gold notes are sounding · String Quartet (Vn I · Vn II · Viola · Cello)',
    shots: {
      auto: [{ eye: [0, 1.14, -4.90], at: [0, 0.78, -0.05], label: '01 / Quartet' }],
      hands: { eye: [1.50, 1.50, -2.05], at: [0.75, 1.22, -0.10], label: 'Violin I & II bows' },
      portrait: { eye: [-1.45, 1.30, -2.15], at: [-0.82, 1.02, -0.05], label: 'Viola & Cello' },
      detail: { eye: [0.35, 2.55, -3.75], at: [0, 0.95, 0], label: 'Quartet semicircle' },
      wide: { eye: [0, 1.25, -5.05], at: [0, 0.82, -0.05], label: '01 / Hall' },
    },
  }),
  windquintet: makeAdapter({
    id: 'windquintet', family: 'ensemble', trackPose: false, label: 'Wind Quintet', performerLabel: 'QUINTET', collection: 'WOODWIND QUINTET (5 PLAYERS)', detailLabel: 'WINDS', global: 'WIND_QUINTET_INSTRUMENT',
    scoreHint: 'Gold notes are sounding · Woodwind Quintet (Flute · Oboe · Clarinet · Horn · Bassoon)',
    shots: {
      auto: [{ eye: [0, 1.38, -6.45], at: [0, 0.92, 0.12], label: '01 / Wind Quintet' }],
      hands: { eye: [1.55, 1.56, -2.15], at: [1.10, 1.26, 0.02], label: 'Flute & Oboe' },
      portrait: { eye: [-1.55, 1.56, -2.15], at: [-1.15, 1.24, 0.02], label: 'Horn & Bassoon' },
      detail: { eye: [0.35, 3.15, -5.45], at: [0, 1.00, 0.18], label: 'Quintet semicircle' },
      wide: { eye: [0, 1.46, -6.70], at: [0, 0.94, 0.12], label: '01 / Hall' },
    },
  }),
  brassquintet: makeAdapter({
    id: 'brassquintet', family: 'ensemble', trackPose: false, label: 'Brass Quintet', performerLabel: 'BRASS', collection: 'BRASS QUINTET (5 PLAYERS)', detailLabel: 'BRASS', global: 'BRASS_QUINTET_INSTRUMENT',
    scoreHint: 'Gold notes are sounding · Brass Quintet (2 Trumpets · F Horn · Trombone · BB♭ Tuba)',
    shots: {
      auto: [{ eye: [0, 1.40, -6.65], at: [0, 0.94, 0.14], label: '01 / Brass Quintet' }],
      hands: { eye: [1.65, 1.58, -2.20], at: [1.22, 1.32, 0.02], label: 'Trumpet I & II' },
      portrait: { eye: [-1.65, 1.54, -2.20], at: [-1.25, 1.28, 0.02], label: 'Horn & Trombone' },
      detail: { eye: [0.35, 2.75, -4.25], at: [0, 0.98, 0.22], label: 'Tuba & Brass arc' },
      wide: { eye: [0, 1.48, -6.90], at: [0, 0.96, 0.14], label: '01 / Hall' },
    },
  }),
  jazzquartet: makeAdapter({
    id: 'jazzquartet', family: 'ensemble', trackPose: true, label: 'Jazz Quartet', performerLabel: 'QUARTET', collection: 'JAZZ QUARTET (4 PLAYERS)', detailLabel: 'RHYTHM', buttonLabels: { hands: 'Sax & Piano', portrait: 'Bass Pizz', pedal: 'Rhythm' }, global: 'JAZZ_QUARTET_INSTRUMENT',
    drawScore: (cv, song, plan, t) => drawTransposedScore(cv, song, plan, t, null),
    scoreHint: 'Gold notes are sounding · Jazz Quartet (Alto Sax · Grand Piano · Upright Pizz Bass · Jazz Drums) · the staff follows the lead, at concert pitch',
    shots: {
      auto: [{ eye: [0.22, 1.54, -5.70], at: [0.30, 0.92, 0.35], label: '01 / Jazz Quartet' }],
      hands: { eye: [-0.35, 3.45, -3.40], at: [0.42, 0.90, 0.12], label: 'Alto Sax & Grand Piano' },
      portrait: { eye: [0.15, 1.12, -1.10], at: [0.54, 0.98, 0.14], label: 'Upright Bass pizzicato' },
      detail: { eye: [-4.00, 1.68, -0.55], at: [-0.42, 0.90, 0.58], label: 'Bass & Drums rhythm section' },
      wide: { eye: [-0.25, 1.66, -5.85], at: [0.25, 0.94, 0.40], label: '01 / Jazz Club Stage' },
    },
  }),
  fusion: makeAdapter({
    id: 'fusion', family: 'ensemble', trackPose: true, label: 'Fusion Band', performerLabel: 'BAND', collection: 'FUSION BAND (5 PLAYERS)', detailLabel: 'RHYTHM', buttonLabels: { hands: 'Guitar & Bass', portrait: 'Keyboards', pedal: 'Drums' }, global: 'FUSION_INSTRUMENT',
    drawScore: (cv, song, plan, t) => drawTransposedScore(cv, song, plan, t, null),
    scoreHint: 'Gold notes are sounding · Fusion Band (Alto Sax · Electric Guitar · Keyboards · Electric Bass · Drums) · the staff follows the lead, at concert pitch',
    shots: {
      auto: [{ eye: [0.10, 1.70, -5.60], at: [-0.05, 0.98, 0.35], label: '01 / Fusion Band' }],
      hands: { eye: [-0.20, 1.55, -2.55], at: [-1.00, 1.08, 0.00], label: 'Electric guitar & bass' },
      portrait: { eye: [0.65, 2.05, -0.95], at: [1.50, 1.05, 0.55], label: 'Two-tier keyboards' },
      detail: { eye: [-0.60, 1.90, -0.55], at: [0.00, 0.80, 1.10], label: 'Drum kit' },
      wide: { eye: [-0.20, 1.85, -5.90], at: [0, 0.98, 0.45], label: '01 / Club Stage' },
    },
  }),
  ensemble: makeAdapter({
    id: 'ensemble', family: 'ensemble', trackPose: false, label: 'Ensemble', performerLabel: 'DECET', collection: 'ALL-STAR DECET (10 PLAYERS)', detailLabel: 'WINDS', global: 'ENSEMBLE_INSTRUMENT',
    scoreHint: 'Gold notes are sounding · 10-Player All-Star Decet (Fl · Ob · Gt · Pf · 4 Vn · 2 Vc)',
    shots: {
      auto: [{ eye: [0, 1.26, -6.80], at: [0, 0.68, 0.45], label: '01 / All-Star Decet' }],
      hands: { eye: [1.55, 1.60, -2.55], at: [1.05, 1.22, 0.15], label: '4-Violin section' },
      portrait: { eye: [0.25, 1.52, -0.75], at: [0, 1.28, 1.32], label: 'Flute & Oboe soloists' },
      detail: { eye: [-1.55, 1.35, -2.55], at: [-1.15, 0.95, -0.32], label: 'Cellos & Guitar' },
      wide: { eye: [0, 1.38, -7.00], at: [0, 0.72, 0.45], label: '01 / Grand Stage' },
    },
  }),
};
window.INSTRUMENTS = ADAPTERS;
window.InstrumentTools = { getPlan, noteName, makeAdapter, windWrists }; // world.js adds its own
})();
