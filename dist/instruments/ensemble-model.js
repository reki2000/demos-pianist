'use strict';
/* Multi-performer 3D stage renderer for String Quartet (4 players) and
 * All-Star Decet (10 players). Reuses the real Violin, Cello, Guitar,
 * Flute, and Oboe engines via composed seat transforms (R.withTransform)
 * plus a stage Grand Piano & animated Pianist for the decet. */
window.EnsembleEngine = (() => {
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const lerp3 = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  const norm3 = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function makeSeat(seat) {
    const c = Math.cos(seat.yaw || 0), s = Math.sin(seat.yaw || 0), sc = seat.scale || 1;
    return {
      U: [c * sc, 0, -s * sc],
      V: [0, sc, 0],
      W: [s * sc, 0, c * sc],
      O: [seat.x || 0, 0, seat.z || 0],
    };
  }

  function xformVec(A, v) {
    return [
      A.U[0] * v[0] + A.V[0] * v[1] + A.W[0] * v[2],
      A.U[1] * v[0] + A.V[1] * v[1] + A.W[1] * v[2],
      A.U[2] * v[0] + A.V[2] * v[1] + A.W[2] * v[2],
    ];
  }

  function composeFrame(A, B) {
    return {
      U: xformVec(A, B.U),
      V: xformVec(A, B.V),
      W: xformVec(A, B.W),
      O: add(A.O, xformVec(A, B.O)),
    };
  }

  // Proxy renderer that composes any inner withTransform (e.g. upper-body expression)
  // onto the performer's stage seat frame without mutating the renderer.
  // Cached per (R, partId) so WeakMap hand-skin caches hit 100% every frame (0 allocations!).
  const proxyCache = new WeakMap();
  function placedRenderer(R, partId, seatFrame) {
    let byId = proxyCache.get(R);
    if (!byId) { byId = new Map(); proxyCache.set(R, byId); }
    let R2 = byId.get(partId);
    if (!R2) {
      R2 = {
        box: R.box, ball: R.ball, bone: R.bone, piece: R.piece, segment: R.segment,
        oriented: R.oriented, mesh: R.mesh, staticMesh: R.staticMesh,
        dynamicMesh: R.dynamicMesh ? (k, d, c, i) => R.dynamicMesh(partId + ':' + k, d, c, i) : undefined, indexed: R.indexed, near: R.near,
        setFaceDetail: R.setFaceDetail,
        withTransform(inner, fn) {
          return R.withTransform(inner ? composeFrame(R2._seat, inner) : R2._seat, fn);
        },
      };
      byId.set(partId, R2);
    }
    R2._seat = seatFrame;
    return R2;
  }

  // ---- Stage Grand Piano + Animated Pianist (for the 10-player Decet) ----
  const ebony = [.032, .034, .042], ivory = [.92, .90, .84], gold = [.76, .60, .28],
    suit = [.048, .050, .062], skin = [.74, .55, .43],
    shirt = [.86, .85, .82], hair = [.07, .055, .048];

  // The solo piano's case (PianoModel, its units: +X treble, tail +Z, key tops 1.035)
  // turned to face the other way and scaled so the key tops sit at 0.72 m.
  const PK = 0.70, PIANO_FRAME = { U: [-PK, 0, 0], V: [0, PK, 0], W: [0, 0, -PK], O: [0, 0, -0.68] };
  const KEYS = (() => { // the same 88-key layout as motion.js
    const keys = []; let white = 0;
    for (let midi = 21; midi <= 108; midi++) {
      const black = [1, 3, 6, 8, 10].includes(midi % 12);
      keys.push({ midi, black, x: black ? (white - 26) * .038 : (white++ - 25.5) * .038 });
    }
    return keys;
  })();
  const KEY_TOP = 1.035, KEY_REAR = -.36, WHITE_LEN = .239, BLACK_LEN = .154;

  function drawStagePiano(R, activePitches) {
    const active = new Set(activePitches);
    const body = () => {
      window.PianoModel?.drawBody(R);
      for (const k of KEYS) {
        const down = active.has(k.midi), len = k.black ? BLACK_LEN : WHITE_LEN;
        R.box([k.x, KEY_TOP - (k.black ? 0 : .012) - (down ? .012 : 0), k.black ? KEY_REAR - len / 2 : KEY_REAR - len / 2],
          [k.black ? .022 : .036, k.black ? .024 : .024, len], down ? gold : k.black ? ebony : ivory, down ? .6 : .2);
      }
    };
    if (R.withTransform) R.withTransform(PIANO_FRAME, body);
    // Bench
    R.box([0, 0.48, 0.24], [0.68, 0.05, 0.34], ebony, .3);
    for (const sx of [-0.28, 0.28]) for (const sz of [0.12, 0.36]) R.segment([sx, 0.46, sz], [sx, 0.0, sz], 0.018, ebony);
  }

  // The keyboard player's hands on the grand's keys, in seat coordinates.
  let grandHands = null;
  const grand = () => grandHands ||= window.makeKeysEngine({ WHITE: .038 * PK, BLACK: .022 * PK, LENGTH: WHITE_LEN * PK, BLACK_LENGTH: BLACK_LEN * PK, BLACK_TOP: .012 * PK, middleC: 2.5 * .038 * PK, near: -0.68 - (KEY_REAR - WHITE_LEN) * PK, top: KEY_TOP * PK });
  function pianistAt(plan, t) {
    const { handL, handR } = grand().handsAt(plan.hands, t), sway = Math.sin(t * 1.1) * 0.025;
    const arm = (H, s) => { const sh = [s * 0.18 + sway, 1.11, 0.12]; return window.WindHands.solveArm(sh, H.wrist, [s * 1.0, -0.9, 0.25]); };
    return { active: plan.song.notes.filter(n => t >= n[0] && t <= n[0] + n[1]).map(n => n[2]), sway, handL, handR, armL: arm(handL, 1), armR: arm(handR, -1), cameraSubjects: { left: handL.wrist, right: handR.wrist, hands: lerp3(handL.wrist, handR.wrist, 0.5) } };
  }
  const pianistHands = new WeakMap();
  function drawPianist(R, S, t, opts) {
    const female = !!opts?.female;
    const attire = female ? (opts?.gown || [.115, .042, .055]) : suit;
    const hairCol = female ? [.115, .068, .046] : hair;
    const swayX = S.sway, nod = 0.24 + Math.sin(t * 1.6) * 0.035;
    for (const s of [-1, 1]) {
      const hip = [s * 0.10, 0.54, 0.20], knee = [s * 0.12, 0.50, -0.14], ankle = [s * 0.11, 0.06, -0.24];
      window.Figure.lap(R, hip, knee, ankle, attire, female);
      R.piece('shoe', [s * 0.11, 0.035, -0.32], [.050, .034, .128], ebony, 0, Math.PI, 0);
    }
    R.piece('torso', [swayX * 0.5, 0.62, 0.20], [female ? .128 : .140, .105, female ? .102 : .110], attire);
    window.Figure.coat(R, [swayX, 0.89, 0.16], [female ? .175 : .196, .255, female ? .122 : .132], attire, 0.12, 0, -swayX * 0.8, { style: female ? 'gown' : 'suit', shirt });
    const headC = [swayX * 1.2, 1.28, 0.08];
    window.Figure.neck(R, [swayX, 1.13, 0.158], { pos: headC, pitch: nod }, { female, attire, shirt, skin });
    window.WindHands.drawHead(R, { pos: headC, pitch: nod, yaw: Math.PI, roll: 0 }, female, hairCol);
    for (const A of [S.armL, S.armR]) R.segment([Math.sign(A.shoulder[0] - swayX) * 0.08 + swayX, 1.085, 0.14], A.shoulder, 0.043, attire, 'bodyLimb');
    const key = R.base || R, meshes = pianistHands.get(key) || [window.HandMesh.create(), window.HandMesh.create()]; pianistHands.set(key, meshes);
    [[S.armL, S.handL], [S.armR, S.handR]].forEach(([A, H], i) => {
      window.BowHand.sleeve(R, A, H, { suit: attire, skin, shirt: female ? attire : shirt });
      if (R.dynamicMesh) window.HandMesh.draw(R, 'pianist-hand-' + i, meshes[i], H, skin);
    });
  }

  // Concert music stand: low, nearly flat and a little to the outside, so that
  // faces, hands and instruments stay visible from the front.
  function drawStand(R, x, z, yaw, seated) {
    const c = Math.cos(yaw), s = Math.sin(yaw), out = Math.sign(x) * 0.16;
    const px = x - s * 0.76 + out, pz = z - c * 0.76, y = seated ? 0.72 : 0.92;
    R.segment([px, 0.02, pz], [px, y - 0.02, pz], 0.007, ebony);
    R.ball([px, 0.015, pz], [0.11, 0.014, 0.11], ebony);
    R.piece('box', [px, y, pz], [0.357, 0.24, 0.012], ebony, -0.95, yaw, 0);
    R.piece('box', [px + s * 0.006, y + 0.009, pz + c * 0.006], [0.306, 0.20, 0.005], ivory, -0.95, yaw, 0);
  }

  // Clothes of the bands that do not wear concert dress, by ensemble and part.
  const plain = (top, trousers, style = 'shirt', more = {}) => ({ top, trousers, style, ...more }), denim = [.10, .13, .21], black = [.045, .044, .050], cream = [.80, .76, .66];
  const WARDROBE = { fusion: {
    sax: { top: [.045, .055, .110], trousers: [.040, .040, .046] },
    eguitar: { top: [.170, .085, .050], trousers: [.055, .070, .120], open: [.070, .072, .080] },
    keys: { top: [.180, .040, .070], trousers: [.032, .032, .038] },
    drums: { top: [.075, .078, .090], trousers: [.040, .040, .046], style: 'shirt', tie: 'none' },
    ebass: { top: [.050, .085, .072], trousers: [.090, .082, .068] },
  },
  dixieland: Object.fromEntries(['trumpet', 'clarinet', 'trombone', 'banjo', 'tuba', 'drums'].map(k => [k, { ...plain([.44, .07, .07], black, 'vest', { tie: 'bow', open: cream }), female: k === 'clarinet' }])),
  tango: { bass: { tie: 'long' }, accordion: { top: black, trousers: black, style: 'suit', tie: 'long', accent: [.50, .05, .07] } },
  klezmer: { clarinet: plain([.085, .080, .085], black, 'vest', { tie: 'none', open: cream }), accordion: plain([.14, .11, .085], black, 'vest', { tie: 'none', open: cream }), bass: plain([.10, .10, .12], black, 'vest', { tie: 'none', open: cream }) },
  bluegrass: { violin: plain([.40, .12, .10], denim), mandolin: plain([.13, .26, .20], denim), banjo: plain([.34, .22, .11], denim, 'vest', { tie: 'none', open: cream }), steelguitar: plain([.20, .29, .42], denim), bass: plain([.42, .34, .18], denim) },
  celtic: { violin: plain([.36, .13, .10], denim), accordion: plain([.17, .28, .20], [.10, .09, .08]), steelguitar: plain([.30, .28, .24], denim) },
  andean: { panflute: plain([.42, .09, .11], black, 'vest', { trim: [.84, .56, .14], open: cream }), quena: plain([.12, .22, .38], black, 'vest', { trim: [.84, .56, .14], open: cream }), charango: plain([.42, .09, .11], black, 'vest', { trim: [.84, .56, .14], open: cream }), steelguitar: plain([.12, .22, .38], black, 'vest', { trim: [.84, .56, .14], open: cream }) },
  };

  // ---- Playing together: a shared sway and a cue into every 4-bar phrase ----
  const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const DEG = Math.PI / 180;
  function timing(song) {
    const sig = (song.signatures || [])[0];
    const num = sig?.numerator ?? song.timeSignature?.[0] ?? 4, den = sig?.denominator ?? song.timeSignature?.[1] ?? 4;
    const beat = 60 / (song.bpm || 90), bar = beat * num * 4 / den;
    return { beat, bar, phrase: bar * 4 };
  }
  // The leader of each phrase: the part holding the highest note at its start.
  function leaders(song, T) {
    const count = Math.max(1, Math.ceil(song.duration / T.phrase)), top = new Array(count).fill(-1), who = new Array(count).fill(0);
    for (const n of song.notes) {
      const k0 = Math.max(0, Math.ceil((n[0] - T.beat * .5) / T.phrase));
      for (let k = k0; k < count && k * T.phrase < n[0] + n[1]; k++) if (n[2] > top[k]) { top[k] = n[2]; who[k] = n[4] || 0; }
    }
    return who;
  }
  // 0 -> 1 during the preceding beat -> 0 just after the downbeat (u = time from the downbeat).
  const lift = (u, beat) => (u < -.3 * beat ? smooth((u + beat) / (.7 * beat)) : 1 - smooth((u + .3 * beat) / (.55 * beat)));
  const turn = (u, beat) => smooth((u + beat) / beat) * (1 - smooth(u / (1.5 * beat)));
  // Small rigid motion of player i at time t: a function of t only, with continuous velocity.
  function bodyMotion(P, i, t) {
    const { beat, bar } = P.timing, T = P.timing.phrase;
    const phase = ((i * 7) % 5) * .13, swing = Math.PI * t / bar + phase;
    let pitch = .35 * DEG * Math.sin(2 * swing + i), roll = .9 * DEG * Math.sin(swing), yaw = 0;
    const delay = ((i * 7) % 5) * .015;
    for (let k = Math.max(0, Math.floor(t / T) - 1), end = Math.floor(t / T) + 1; k <= end; k++) {
      if (k >= P.leaders.length) continue;
      const lead = P.leaders[k], me = i === lead, at = Math.max(k * T, .3 * beat), u = t - at - (me ? 0 : delay);
      pitch += 1.2 * DEG * (me ? 1 : .4 + .05 * ((i * 3) % 5)) * lift(u, beat);
      if (!me) {
        const a = P.parts[i].seat, b = P.parts[lead]?.seat;
        if (!b) continue;
        const y = a.yaw || 0, side = ((b.x || 0) - (a.x || 0)) * Math.cos(y) - ((b.z || 0) - (a.z || 0)) * Math.sin(y);
        yaw -= 3 * DEG * clamp(side / 1.2, -1, 1) * turn(u, beat);
      }
    }
    return { pitch, roll, yaw };
  }
  // Frame of that motion about the seat's floor point (yaw, then pitch, then roll).
  function motionFrame({ pitch, roll, yaw }) {
    const cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll), cy = Math.cos(yaw), sy = Math.sin(yaw);
    const rot = ([x, y, z]) => {
      const x1 = x * cr - y * sr, y1 = x * sr + y * cr, y2 = y1 * cp - z * sp, z2 = y1 * sp + z * cp;
      return [x1 * cy + z2 * sy, y2, z2 * cy - x1 * sy];
    };
    return { U: rot([1, 0, 0]), V: rot([0, 1, 0]), W: rot([0, 0, 1]), O: [0, 0, 0] };
  }

  // The search for a guitar fingering takes seconds; guitar-plans.js ships the results.
  const fingered = (song, key) => { const F = window.GUITAR_PLAN_CACHE?.[key]; if (!song.fingering && F) song.fingering = F; return song; };
  function plan(kind, song) {
    const parts = song.parts.map(pt => {
      let partPlan = null;
      if (pt.kind === 'violin' || pt.kind === 'viola') partPlan = window.ViolinMotion.plan(pt.song);
      else if (pt.kind === 'cello') { window.CelloMotion.plan(pt.song); partPlan = pt.song; }
      else if (pt.kind === 'guitar') { fingered(pt.song, 'ensemble:' + song.id); partPlan = window.GuitarMotion.plan(pt.song); }
      else if (pt.kind === 'flute' || pt.kind === 'oboe') partPlan = window.WoodwindEngine.plan(pt.kind, pt.song);
      else if (pt.kind === 'clarinet' || pt.kind === 'trumpet') partPlan = window.BrassClarinetEngine.plan(pt.kind, pt.song);
      else if (pt.kind === 'horn') partPlan = window.HornEngine.plan(pt.song);
      else if (pt.kind === 'bassoon') partPlan = window.BassoonEngine.plan(pt.song);
      else if (pt.kind === 'trombone') partPlan = window.TromboneEngine.plan(pt.song);
      else if (pt.kind === 'tuba') partPlan = window.TubaEngine.plan(pt.song);
      else if (pt.kind === 'saxophone' && window.SaxEngine) partPlan = window.SaxEngine.plan(pt.song);
      else if (pt.kind === 'drums' && window.DrumsEngine) partPlan = window.DrumsEngine.plan(pt.song);
      else if (pt.kind === 'bass' && window.HarpBassPercEngine) partPlan = window.HarpBassPercEngine.plan('bass', { ...pt.song, technique: pt.technique || 'arco' });
      else if (pt.kind === 'piano') partPlan = { song: pt.song, hands: grand().plan({ notes: pt.song.notes.map(n => [n[0], n[1], n[2], n[3]]) }) };
      else if (pt.kind === 'eguitar' || pt.kind === 'ebass') partPlan = window.ElectricEngine.plan(pt.kind, pt.song);
      else if (pt.kind === 'keys') partPlan = window.KeysEngine.plan(pt.song);
      else if (window.World?.has(pt.kind)) partPlan = window.World.engine(pt.kind).plan(pt.tuning ? { ...pt.song, tuning: pt.tuning } : pt.song);
      return { ...pt, plan: partPlan, seatFrame: makeSeat(pt.seat) };
    });
    const notes = song.notes.map(n => (Number.isInteger(n[5]) ? parts[n[4]]?.plan?.notes?.[n[5]] || null : null));
    const T = timing(song);
    const stage = kind === 'fusion' ? window.FusionStage.build(song) : null;
    return { kind, song, parts, notes, duration: song.duration, timing: T, leaders: leaders(song, T), stage };
  }

  // ---- Natural Left-Hand Atlases (zero-LM reuse of precompiled solo hands!) ----
  // Ensemble songs use the EXACT SAME HandMesh left hands
  // as solo Violin & solo Cello, matched by (string, finger/semitone) at 0 ms!
  let violinAtlas = null, celloAtlas = null, guitarAtlas = null;
  function getGuitarAtlas() {
    if (guitarAtlas) return guitarAtlas;
    guitarAtlas = [];
    if (!window.GUITAR_SONGS || !window.GuitarMotion || !window.GuitarHands) return guitarAtlas;
    const s = window.GUITAR_SONGS[0];
    if (!s) return guitarAtlas;
    const P = window.GuitarMotion.plan(fingered(s, s.id));
    for (let i = 0; i < 40; i++) {
      const p = window.GuitarMotion.pose(P, (s.duration * 0.85 * i) / 40 + 0.5);
      if (p?.hands?.[0] && p?.hands?.[1]) {
        guitarAtlas.push({ palmX: p.palm[0], hands: p.hands, wristL: p.wristL, elbowL: p.elbowL, wristR: p.wristR, elbowR: p.elbowR });
      }
    }
    return guitarAtlas;
  }
  function lookupGuitarHand(palmX) {
    const atlas = getGuitarAtlas();
    if (!atlas.length) return null;
    let best = atlas[0], bestD = Infinity;
    for (const e of atlas) { const d = Math.abs(e.palmX - palmX); if (d < bestD) { bestD = d; best = e; } }
    return best;
  }
  function getViolinAtlas() {
    if (violinAtlas) return violinAtlas;
    violinAtlas = [];
    if (!window.VIOLIN_SONGS || !window.ViolinMotion) return violinAtlas;
    for (const songId of ['air', 'bach-preludio']) {
      const s = window.VIOLIN_SONGS.find(x => x.id === songId);
      if (!s) continue;
      const P = window.ViolinMotion.plan(s);
      if (!window.ViolinMotion.NH?.available(P)) continue;
      const seen = new Set();
      for (const nt of P.notes) {
        const key = `${nt.string}:${nt.finger}:${Math.round(nt.distMm / 12)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const st = window.ViolinMotion.at(P, nt.t0 + Math.min(0.08, nt.dur * 0.5));
        if (st?.handL?.model === 'natural') {
          violinAtlas.push({ string: nt.string, finger: nt.finger, distMm: nt.distMm, handL: st.handL, armL: st.armL });
        }
        if (violinAtlas.length >= 64) break;
      }
    }
    return violinAtlas;
  }
  function lookupViolinHand(string, finger, distMm) {
    const atlas = getViolinAtlas();
    if (!atlas.length) return null;
    let best = atlas[0], bestScore = Infinity;
    for (const e of atlas) {
      const sc = Math.abs(e.string - string) * 40 + (e.finger === finger ? 0 : 25) + Math.abs(e.distMm - distMm);
      if (sc < bestScore) { bestScore = sc; best = e; }
    }
    return best;
  }
  function getCelloAtlas() {
    if (celloAtlas) return celloAtlas;
    celloAtlas = [];
    if (!window.CELLO_SONGS || !window.CelloMotion) return celloAtlas;
    const s = window.CELLO_SONGS[0];
    if (!s) return celloAtlas;
    if (!s.cello) window.CelloMotion.plan(s);
    const seen = new Set();
    for (let i = 0; i < s.notes.length; i++) {
      const n = s.notes[i], r = s.cello.notes[i];
      const key = `${r.string}:${r.semitone}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const p = window.CelloMotion.poseCached(s, n[0] + Math.min(0.06, n[1] * 0.5));
      if (p?.hand?.model === 'natural') {
        celloAtlas.push({ string: r.string, semitone: r.semitone, fingers: p.fingers, thumb: p.thumb, hand: p.hand, leftArm: p.leftArm });
      }
      if (celloAtlas.length >= 48) break;
    }
    return celloAtlas;
  }
  function lookupCelloHand(string, semitone) {
    const atlas = getCelloAtlas();
    if (!atlas.length) return null;
    let best = atlas[0], bestScore = Infinity;
    for (const e of atlas) {
      const sc = Math.abs(e.string - string) * 12 + Math.abs(e.semitone - semitone) * 3;
      if (sc < bestScore) { bestScore = sc; best = e; }
    }
    return best;
  }

  // Left hands travel from one grip of the atlas to the next: they leave early enough to
  // move at the speed of an arm and settle just before the note.
  function blend(a, b, u) {
    if (a === b || a == null || b == null) return u < 0.5 ? a : b;
    if (typeof a === 'number') return typeof b === 'number' ? a + (b - a) * u : a;
    if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length ? a.map((v, i) => blend(v, b[i], u)) : u < 0.5 ? a : b;
    if (typeof a !== 'object' || typeof b !== 'object') return u < 0.5 ? a : b;
    const o = {}; for (const k in a) o[k] = blend(a[k], b[k], u); return o;
  }
  const grips = new WeakMap();
  function gripAt(plan, notes, t, look, wrist) { // notes: [{ t0, ... }] in time order
    let keys = grips.get(plan);
    if (!keys) {
      keys = [];
      for (const n of notes) { const g = look(n), last = keys[keys.length - 1]; if (!g || last && (last.g === g || n.t0 - last.t < 0.05)) continue; keys.push({ t: n.t0, g }); }
      grips.set(plan, keys);
    }
    if (!keys.length) return look({});
    let i = 0, hi = keys.length; while (i < hi) { const m = (i + hi) >> 1; if (keys[m].t <= t) i = m + 1; else hi = m; }
    const a = keys[Math.max(0, i - 1)], b = keys[i]; if (!b || a === b) return a.g;
    const gap = b.t - a.t, d = Math.hypot(...sub(wrist(a.g), wrist(b.g))), T = Math.min(gap * 0.8, 0.09 + d * 1.0), end = b.t - Math.min(0.015, gap * 0.1), x = clamp((t - end + T) / T, 0, 1);
    return x <= 0 ? a.g : x >= 1 ? b.g : blend(a.g, b.g, x * x * x * (10 - 15 * x + 6 * x * x));
  }

  function stateAt(P, t) {
    const partStates = P.parts.map((pt, index) => {
      let st = null;
      if (pt.kind === 'violin' || pt.kind === 'viola') {
        st = window.ViolinMotion.atLegacy(pt.plan, t);
        const match = gripAt(pt.plan, pt.plan.notes, t, n => lookupViolinHand(n.string ?? 2, n.finger || 1, n.finger ? n.distMm : 60), g => g.handL.wrist);
        if (match) { st.handL = match.handL; st.armL = match.armL; }
      } else if (pt.kind === 'cello') {
        const song = pt.song, tr = song.cello?.tracks, M = window.CelloModel, CM = window.CelloMotion;
        const bowF = tr ? 0.5 + (tr.bow(t) - 0.5) * 0.66 : 0.45;
        const sFloat = tr ? tr.string(t) : 1;
        const s0 = clamp(Math.floor(sFloat), 0, 3), s1 = clamp(s0 + 1, 0, 3), sf = sFloat - s0;
        const contact = lerp3(M.bowContact(s0), M.bowContact(s1), sf);
        const dir = norm3(lerp3(M.bowDir(s0), M.bowDir(s1), sf));
        const frog = sub(contact, mul(dir, bowF * M.BOW_LENGTH));
        const tip = add(contact, mul(dir, (1 - bowF) * M.BOW_LENGTH));
        const stickFrog = add(frog, mul(M.n, 0.020)), stickTip = add(tip, mul(M.n, 0.020));
        const wristR = add(stickFrog, add(mul(dir, -0.010), [0, 0.012, 0]));
        const shR = CM.SKELETON.SHOULDER_R;
        const elbowR = CM._ik.solveElbow(shR, wristR, [-0.55, -1, 0.15]);
        const sounding = [];
        for (let i = 0; i < song.notes.length; i++) {
          const n = song.notes[i];
          if (n[0] <= t && n[0] + n[1] > t) { sounding.push(song.cello.notes[i].string); break; }
        }
        const nat = gripAt(song, grips.has(song) ? [] : song.notes.map((n, i) => ({ t0: n[0], r: song.cello.notes[i] })), t, n => lookupCelloHand(n.r?.string ?? 1, n.r?.semitone ?? 2), g => g.leftArm.wrist);
        const sway = { lean: 0.035 + 0.012 * Math.sin(t * 0.45), turn: 0.05 * Math.sin(t * 0.23 + 1.2), breath: 0.006 * Math.sin(t * 2 * Math.PI * 0.22) };
        st = CM.withBowHand({
          leftArm: nat.leftArm, rightArm: { shoulder: shR, elbow: elbowR, wrist: wristR },
          fingers: nat.fingers, thumb: nat.thumb, hand: nat.hand,
          bow: { frog, tip, contact, string: sFloat, frac: bowF, stickFrog, stickTip },
          sway, sounding,
        });
      } else if (pt.kind === 'guitar') {
        // Full pose() + precompiled solo GuitarHandSkin atlas so ensemble guitar hands match solo!
        st = window.GuitarMotion.pose(pt.plan, t);
        if (!st.hands) {
          const gm = lookupGuitarHand(st.palm[0]);
          if (gm) { st.hands = gm.hands; st.wristL = gm.wristL; st.elbowL = gm.elbowL; st.wristR = gm.wristR; st.elbowR = gm.elbowR; }
        }
      } else if (pt.kind === 'flute' || pt.kind === 'oboe') {
        st = window.WoodwindEngine.stateAt(pt.plan, t);
      } else if (pt.kind === 'clarinet' || pt.kind === 'trumpet') {
        st = window.BrassClarinetEngine.stateAt(pt.plan, t);
      } else if (pt.kind === 'horn') {
        st = window.HornEngine.stateAt(pt.plan, t);
      } else if (pt.kind === 'bassoon') {
        st = window.BassoonEngine.stateAt(pt.plan, t);
      } else if (pt.kind === 'trombone') {
        st = window.TromboneEngine.stateAt(pt.plan, t);
      } else if (pt.kind === 'tuba') {
        st = window.TubaEngine.stateAt(pt.plan, t);
      } else if (pt.kind === 'saxophone' && window.SaxEngine) {
        st = window.SaxEngine.stateAt(pt.plan, t);
      } else if (pt.kind === 'drums' && window.DrumsEngine) {
        st = window.DrumsEngine.stateAt(pt.plan, t);
      } else if (pt.kind === 'bass' && window.HarpBassPercEngine) {
        st = window.HarpBassPercEngine.stateAt(pt.plan, t);
      } else if (pt.kind === 'piano') {
        st = pianistAt(pt.plan, t);
      } else if (pt.kind === 'eguitar' || pt.kind === 'ebass') {
        st = window.ElectricEngine.stateAt(pt.plan, t, window.FusionStage.groove(P.stage, index, t));
      } else if (pt.kind === 'keys') {
        st = window.KeysEngine.stateAt(pt.plan, t, window.FusionStage.groove(P.stage, index, t));
      } else if (window.World?.has(pt.kind)) {
        st = window.World.engine(pt.kind).stateAt(pt.plan, t);
      }
      // The fusion band moves on the beat: the saxophonist bends at the knees (the
      // mouthpiece keeps the head still), the drummer nods and turns to a soloist.
      if (P.stage && pt.kind === 'saxophone') {
        const g = window.FusionStage.groove(P.stage, index, t), f = st.expression?.frame || { U: [1, 0, 0], V: [0, 1, 0], W: [0, 0, 1], O: [0, 0, 0] };
        st = { ...st, dip: g.dip, expression: { ...st.expression, frame: { ...f, O: [f.O[0], f.O[1] - g.dip, f.O[2]] } } };
      } else if (P.stage && pt.kind === 'drums') {
        const g = window.FusionStage.groove(P.stage, index, t);
        st = { ...st, head: { ...st.head, yaw: st.head.yaw + g.yaw * 0.8, pitch: st.head.pitch + g.nod * 0.8 } };
      }
      // The drum kit stays put; everyone else moves with the group.
      const motion = pt.kind === 'drums' || pt.kind === 'keys' || window.World?.engine(pt.kind)?.floorBound ? null : bodyMotion(P, index, t);
      return { part: pt, state: st, motion };
    });
    const cameraSubjects = {};
    for (const { part, state } of partStates) {
      cameraSubjects[part.id] = [part.seat.x || 0, 1.25, part.seat.z || 0];
      if (state?.cameraSubjects) {
        for (const [k, v] of Object.entries(state.cameraSubjects)) {
          if (Array.isArray(v) && v.length === 3) cameraSubjects[`${part.id}_${k}`] = add(part.seatFrame.O, xformVec(part.seatFrame, v));
        }
      }
    }
    return { kind: P.kind, time: t, parts: partStates, cameraSubjects, song: P.song };
  }

  function drawPart(R2, part, state, opts, t) {
    if (part.kind === 'violin' || part.kind === 'viola') {
      window.ViolinModel.draw(R2, state, opts);
    } else if (part.kind === 'cello') {
      window.CelloMotion.drawPose(R2, state, opts);
    } else if (part.kind === 'guitar') {
      window.GuitarModel.drawGuitar(R2, state, t);
      window.GuitarModel.drawPerformer(R2, state, t);
    } else if (part.kind === 'flute' || part.kind === 'oboe') {
      window.WoodwindEngine.draw(R2, state, opts);
    } else if (part.kind === 'clarinet' || part.kind === 'trumpet') {
      window.BrassClarinetEngine.draw(R2, state, opts);
    } else if (part.kind === 'horn') {
      window.HornEngine.draw(R2, state, opts);
    } else if (part.kind === 'bassoon') {
      window.BassoonEngine.draw(R2, state, opts);
    } else if (part.kind === 'trombone') {
      window.TromboneEngine.draw(R2, state, opts);
    } else if (part.kind === 'tuba') {
      window.TubaEngine.draw(R2, state, opts);
    } else if (part.kind === 'saxophone' && window.SaxEngine) {
      window.SaxEngine.draw(R2, state, opts);
    } else if (part.kind === 'drums' && window.DrumsEngine) {
      window.DrumsEngine.draw(R2, state, opts);
    } else if (part.kind === 'bass' && window.HarpBassPercEngine) {
      window.HarpBassPercEngine.draw(R2, { ...state, dress: opts });
    } else if (part.kind === 'piano') {
      drawPianist(R2, state, t, opts);
    } else if (part.kind === 'eguitar' || part.kind === 'ebass') {
      window.ElectricEngine.draw(R2, state, opts);
    } else if (part.kind === 'keys') {
      window.KeysEngine.draw(R2, state, opts);
    } else if (window.World?.has(part.kind)) {
      window.World.engine(part.kind).draw(R2, state, opts);
    }
  }

  function draw(R, S) {
    S.parts.forEach(({ part, state, motion }, index) => {
      const seat = part.seatFrame, F = motion ? composeFrame(seat, motionFrame(motion)) : seat;
      const female = !!part.seat.female, opts = { female, gown: part.seat.gown, time: S.time, ...WARDROBE[S.kind]?.[part.id] };
      // The instrument that stands on the floor does not move with its player.
      if (part.kind === 'piano') {
        const still = placedRenderer(R, part.id, seat);
        R.withTransform(seat, () => drawStagePiano(still, state.active));
      }
      if (part.kind === 'keys') {
        const still = placedRenderer(R, part.id, seat);
        R.withTransform(seat, () => window.KeysEngine.drawRig(still, state));
      }
      const R2 = placedRenderer(R, part.id, F);
      const render = () => R.withTransform(F, () => drawPart(R2, part, state, opts, S.time));
      // Each seat is cast as a different person.
      const face = window.PerformerFace;
      if (face) face.withCast(R, index + 1, render, female); else render();
      // Music stands (skip piano/guitar/tuba/drums or explicit stand:false to keep sightlines clear)
      if (part.stand !== false && !window.World?.has(part.kind) && part.kind !== 'piano' && part.kind !== 'guitar' && part.kind !== 'tuba' && part.kind !== 'drums') {
        const y = part.seat.yaw || 0, side = part.kind === 'trombone' ? 0.34 : 0;
        drawStand(R, part.seat.x + side * Math.cos(y), part.seat.z - side * Math.sin(y), y, part.kind === 'cello');
      }
    });
    if (S.kind === 'fusion') window.FusionStage.gear(R, S.song);
  }

  return { plan, stateAt, draw, bodyMotion, makeSeat, composeFrame, lookupViolinHand };
})();
