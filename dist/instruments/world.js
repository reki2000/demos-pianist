'use strict';
/* The world collection's place in the app (window.WorldStage): adapters, camera shots and the
 * recordings its instruments use. The players themselves are in world-*.js, their music in
 * world-songs/ (written by tools/world/build.cjs); both arrive with loader.js.
 *
 * SOLO: id: [performer, name of the instrument's detail, posture, how much further back the
 * camera stands, line for the score]. BANDS: id: [collection, seats], a seat being
 * [role, x, z] on the stage; the parts of the songs have the same seats. */
window.WorldStage = (() => {
  const { makeAdapter, windWrists } = window.InstrumentTools, Cam = window.CinematicCamera;
  const SOLO = {
    mandolin: ['MANDOLINIST', 'SOUNDHOLE', 'stand', 1, 'Eight strings in four pairs · tremolo with the plectrum'],
    ukulele: ['UKULELE PLAYER', 'SOUNDHOLE', 'stand', 1, 'High G, C, E, A · played with the fingers'],
    banjo: ['BANJOIST', 'HEAD', 'chair', 1.1, 'Five strings · the short one is only plucked open'],
    lute: ['LUTENIST', 'ROSE', 'chair', 1.1, 'Six courses in Renaissance tuning'],
    oud: ['OUD PLAYER', 'ROSE', 'chair', 1.1, 'Fretless · plucked with a long plectrum'],
    sitar: ['SITARIST', 'GOURD', 'cross', 1.15, 'Arched frets · sympathetic strings below'],
    shamisen: ['SHAMISEN PLAYER', 'SKIN', 'kneel', 1.05, 'Three strings · struck with the bachi'],
    pipa: ['PIPA PLAYER', 'FRETS', 'chair', 1.05, 'Four strings · rolled with five fingers'],
    balalaika: ['BALALAIKA PLAYER', 'BODY', 'chair', 1, 'E, E, A · strummed with the index finger'],
    koto: ['KOTO PLAYER', 'BRIDGES', 'kneel', 1.25, 'Thirteen strings tuned to each piece by moving the bridges'],
    guzheng: ['GUZHENG PLAYER', 'BRIDGES', 'chair', 1.25, 'Twenty-one strings · pentatonic tuning'],
    gayageum: ['GAYAGEUM PLAYER', 'BRIDGES', 'cross', 1.2, 'Twelve silk strings · plucked with bare fingers'],
    kora: ['KORA PLAYER', 'CALABASH', 'chair', 1.05, 'Twenty-one strings · thumbs and index fingers'],
    gamba: ['GAMBIST', 'BODY', 'chair', 1.05, 'Seven strings, frets and an underhand bow'],
    erhu: ['ERHU PLAYER', 'SOUND BOX', 'chair', 1, 'Two strings · the bow hair runs between them'],
    morinkhuur: ['MORIN KHUUR PLAYER', 'SOUND BOX', 'chair', 1.05, 'The horsehead fiddle · nails against the strings'],
    harpsichord: ['HARPSICHORDIST', 'MANUALS', 'chair', 1.6, 'Plucked by quills · two manuals'],
    organ: ['ORGANIST', 'PEDALS', 'chair', 1.5, 'Two manuals and pedals'],
    celesta: ['CELESTA PLAYER', 'KEYBOARD', 'chair', 1.15, 'Hammers on steel plates · sounds an octave higher'],
    accordion: ['ACCORDIONIST', 'BELLOWS', 'chair', 1, 'Piano keys on the right, bass buttons on the left'],
    piccolo: ['PICCOLO PLAYER', 'KEYWORK', 'stand', 1, 'Sounds an octave above the flute'],
    recorder: ['RECORDER PLAYER', 'FINGER HOLES', 'stand', 1, 'Alto recorder in F'],
    tinwhistle: ['WHISTLE PLAYER', 'FINGER HOLES', 'stand', 1, 'Whistle in D · sounds an octave higher'],
    shakuhachi: ['SHAKUHACHI PLAYER', 'BELL', 'stand', 1, 'Five finger holes · blown over the edge'],
    bansuri: ['BANSURI PLAYER', 'FINGER HOLES', 'stand', 1, 'Bamboo flute with six finger holes'],
    dizi: ['DIZI PLAYER', 'FINGER HOLES', 'stand', 1, 'Bamboo flute with a buzzing membrane'],
    panflute: ['PANPIPE PLAYER', 'PIPES', 'stand', 1, 'One pipe for each note'],
    duduk: ['DUDUK PLAYER', 'REED', 'stand', 1, 'Apricot wood and a broad double reed'],
    bagpipe: ['PIPER', 'BAG', 'stand', 1.1, 'Nine notes over drones that never stop'],
    harmonica: ['HARMONICA PLAYER', 'REEDS', 'stand', 1, 'Blow and draw notes'],
    didgeridoo: ['DIDGERIDOO PLAYER', 'MOUTHPIECE', 'chair', 1.15, 'One fundamental, shaped by the mouth and circular breathing'],
    alphorn: ['ALPHORN PLAYER', 'BELL', 'stand', 1.6, 'Natural notes only · three and a half metres of spruce'],
    vibraphone: ['VIBRAPHONIST', 'BARS', 'stand', 1.15, 'Four mallets · motor and pedal'],
    steelpan: ['PANNIST', 'NOTE FIELDS', 'stand', 1.05, 'Tenor pan · every dent is a note'],
    balafon: ['BALAFON PLAYER', 'BARS', 'chair', 1.15, 'Wooden bars over gourds'],
    kalimba: ['KALIMBA PLAYER', 'TINES', 'stand', 1, 'Seventeen tines for two thumbs'],
    dulcimer: ['DULCIMER PLAYER', 'STRINGS', 'stand', 1.1, 'Struck strings · light wooden hammers'],
    taiko: ['TAIKO PLAYER', 'DRUM HEADS', 'stand', 1.35, 'Three drums · head and rim'],
    djembe: ['DJEMBE PLAYER', 'DRUM HEAD', 'chair', 1.05, 'Bass, tone and slap'],
    tabla: ['TABLA PLAYER', 'DRUM HEADS', 'cross', 1.05, 'Dayan and bayan · each syllable is a stroke'],
  };
  const BANDS = {
    pianotrio: ['PIANO TRIO (3 PLAYERS)', [['Violin', 1.02, -1.00], ['Cello', -.45, -.55], ['Piano', -.15, 1.15]]],
    baroque: ['BAROQUE ENSEMBLE (4 PLAYERS)', [['Recorder', .55, -.62], ['Violin', 1.45, -.46], ['Viola da gamba', -.75, -.42], ['Harpsichord', -.35, 1.0]]],
    dixieland: ['DIXIELAND BAND (6 PLAYERS)', [['Trumpet', 0, -.80], ['Clarinet', 1.0, -.42], ['Trombone', -1.10, -.42], ['Banjo', 1.75, .72], ['Tuba', -1.75, .80], ['Drums', 0, 1.10]]],
    tango: ['TANGO QUINTET (5 PLAYERS)', [['Accordion', -.55, -.72], ['Violin I', .50, -1.00], ['Violin II', 1.45, -.62], ['Piano', -.60, 1.35], ['Double bass', 1.75, .85]]],
    klezmer: ['KLEZMER BAND (5 PLAYERS)', [['Clarinet', 0, -.78], ['Violin', 1.05, -.42], ['Accordion', -1.05, -.45], ['Cimbalom', 1.55, .85], ['Double bass', -1.05, .85]]],
    bluegrass: ['BLUEGRASS BAND (5 PLAYERS)', [['Banjo', .32, -.72], ['Fiddle', 1.10, -.40], ['Mandolin', -.55, -.70], ['Guitar', -1.35, -.10], ['Double bass', .05, .75]]],
    celtic: ['IRISH SESSION (4 PLAYERS)', [['Tin whistle', .45, -.70], ['Fiddle', 1.30, -.30], ['Accordion', -.55, -.66], ['Guitar', -1.40, -.10]]],
    andean: ['ANDEAN GROUP (4 PLAYERS)', [['Panpipes', -.10, -.76], ['Quena', .85, -.55], ['Charango', -1.0, -.45], ['Guitar', 1.65, .05]]],
    sankyoku: ['SANKYOKU TRIO (3 PLAYERS)', [['Koto', -.10, -.50], ['Shakuhachi', 1.10, -.45], ['Shamisen', -1.25, -.40]]],
    silkbamboo: ['SILK AND BAMBOO (4 PLAYERS)', [['Erhu', -.55, -.62], ['Dizi', .55, -.70], ['Pipa', 1.45, -.20], ['Guzheng', -1.35, .35]]],
    hindustani: ['HINDUSTANI ENSEMBLE (4 PLAYERS)', [['Sitar', .55, -.62], ['Bansuri', -.42, -.70], ['Tabla', -1.35, -.28], ['Tanpura', 1.45, .15]]],
    westafrican: ['WEST AFRICAN ENSEMBLE (4 PLAYERS)', [['Kora', .75, -.62], ['Balafon', -.55, -.60], ['Djembe', .05, .55], ['Second djembe', -1.50, .15]]],
  };
  const DROP = { stand: 0, chair: .34, kneel: .66, cross: .76 }, label = id => window.Repertoire?.label(id) || id;

  // ---- Cameras ---------------------------------------------------------------
  const shot = (name, duration, at, offset, subject = null, width = .4, height = .4, arc = .24, push = .10) => ({ label: name, duration, at, offset, subject, width, height, arc, push, up: [0, 1, 0] });
  // Keyboard players sit side-on. Their hands are filmed from above, on the side towards the audience.
  const TURN = { organ: 2.15, celesta: 1.32, harpsichord: -1.32 }, SEAT = { organ: [.10, 0, .10], celesta: [.10, 0, .10], harpsichord: [-.95, 0, .20] };
  const turnedBy = (a, [x, y, z]) => { const c = Math.cos(a), s = Math.sin(a), u = x * Math.sign(a); return [c * u + s * z, y, c * z - s * u]; };
  const faceOf = id => { const y = 1.55 - DROP[SOLO[id][2]]; if (!TURN[id]) return [0, y, -.07]; const p = turnedBy(TURN[id], [0, y, -.07]); return p.map((v, i) => v + SEAT[id][i]); };
  function soloShots(id) {
    const [, detail, posture, k] = SOLO[id], d = DROP[posture], name = label(id), low = detail[0] + detail.slice(1).toLowerCase(), mid = 1.12 - d * .8, body = [0, mid, -.25], face = faceOf(id), far = v => v.map(x => x * k);
    const a = TURN[id], see = (offset, side) => (a ? turnedBy(a, side) : offset);
    return [
      shot(name + ' · concert front', 7, [0, 1.0 - d * .5, -.15], far([.60, .30, -2.5]), null, 1.35 * k, 1.7 - d * .7),
      shot('Both hands', 6, body, see([.42, .42, -.95], [.72, .66, .12]), 'hands', .70, .55, -.24),
      shot('Left hand', 6, body, see([.58, .30, -.62], [.62, .52, .04]), 'left', .36, .36),
      shot('Player · right profile', 5, face, see([-1.0, .16, -.80], [1.10, .14, -.42]), null, .68, .68, -.22, -.08),
      shot('Right hand', 6, body, see([-.58, .30, -.62], [.58, .62, .02]), 'right', .36, .36, -.24),
      shot(name + ' · from above', 7, body, see([.20, 1.05, -.85], [.46, 1.10, .02]), 'hands', .85, .65, .20, .08),
      shot('Player · right three-quarter', 6, [0, 1.12 - d * .7, -.15], far([-1.75, .30, -.95]), null, 1.1 * k, 1.35 - d * .4),
      shot(low + ' · close', 5, body, see([-.42, .10, -1.0], id === 'organ' ? [.92, .86, .34] : [.86, .46, .22]), 'body', .62, .55, -.22),
      shot('Over the shoulder', 7, body, see([.66, .72, .85], [.72, .86, .62]), 'hands', .85, .65, .20, .08),
      shot('Player · left three-quarter', 5, face, see([.95, .16, -.95], [1.05, .22, .30]), null, .72, .72, .22, .08),
      shot('Stage · high reverse angle', 7, [0, 1.0 - d * .6, -.12], far([2.1, 1.15, 1.25]), null, 1.6 * k, 1.8 - d * .5, -.22, -.10),
      shot(name + ' · wide view', 6, [0, 1.0 - d * .5, -.15], far([-.75, .35, -2.8]), null, 1.6 * k, 1.8 - d * .5, .18, .08),
    ];
  }
  function bandShots(id) {
    const seats = BANDS[id][1], name = label(id), xs = seats.map(s => s[1]), zs = seats.map(s => s[2]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2, w = Math.max(...xs) - Math.min(...xs) + 1.25, at = [cx, .95, cz];
    const low = ['sankyoku', 'hindustani'].includes(id) ? .75 : 1.08, one = (i, name2, seconds, dx, dy, dz, size = 1.15) => { const s = seats[i % seats.length]; return shot(s[0] + ' · ' + name2, seconds, [s[1], low, s[2]], [dx, dy, dz], null, size, size); };
    const side = i => (seats[i % seats.length][1] >= cx ? 1 : -1);
    return [
      shot(name + ' · stage front', 7, at, [.30, .75, -4.4], null, w, 1.9, .20, .08),
      one(0, 'front', 6, .35, .30, -1.70), one(1, 'three-quarter', 6, .85 * side(1), .32, -1.55),
      shot(name + ' · from the left', 6, at, [2.6, .85, -3.4], null, w * .92, 1.8, -.20, .08),
      one(2, 'three-quarter', 6, .85 * side(2), .32, -1.55), one(3, 'close', 6, .70 * side(3), .75, -1.70),
      shot(name + ' · overhead', 6, at, [-.30, 3.0, -3.6], null, w, 2.0, .18, .08),
      one(0, 'profile', 5, -1.35 * side(0), .25, -1.05), one(seats.length - 1, 'close', 6, .55 * side(seats.length - 1), .80, -1.75, 1.3),
      shot(name + ' · from the right', 6, at, [-2.6, .85, -3.4], null, w * .92, 1.8, .20, .08),
      shot(name + ' · from behind', 6, at, [-.70, 1.25, 3.4], null, w * .95, 1.8, .18, .08),
      shot(name + ' · wide hall view', 6, at, [-.45, .85, -5.6], null, w * 1.12, 2.1, .16, .06),
    ];
  }

  // ---- Recordings --------------------------------------------------------------
  /* Which recording sounds a note. Instruments without freely licensed recordings of their
   * own borrow the nearest relative's; the tabla is always synthesized. */
  const RELATIVE = { lute: 'guitar', oud: 'guitar', pipa: 'shamisen', balalaika: 'mandolin', charango: 'ukulele', tanpura: 'sitar', gayageum: 'koto', gamba: 'cello', morinkhuur: 'cello', bansuri: 'flute', dizi: 'flute', alphorn: 'horn' };
  // The recordings come at different levels: a gain for each part of a band, in the order of its songs' parts.
  const TRIM = {
    baroque: [1, 1.3, 1.4, 1], dixieland: [1.5, 1.8, 1.2, .5, 2, 1], tango: [1.2, 1.5, 1, .9, 1.5], klezmer: [1, 1, 1, .7, 1.4],
    bluegrass: [1.5, .9, .5, 1, 1.7], andean: [1.1, .5, 1.3, 1], celtic: [.65, 1.7, 1.1, 1], silkbamboo: [1.1, .8, 1, 2.2],
  };
  function sound(kind, midi, voice) {
    if (kind === 'tabla') return null;
    if (kind === 'accordion') return voice === 2 || !voice && midi < 57 ? 'accordionbass' : 'accordion';
    if (kind === 'organ' && voice === 3) return 'organpedal';
    if (kind === 'bagpipe' && voice === 3) return 'bagpipedrone';
    if (kind === 'didgeridoo' && midi > 49) return 'horn'; // the overblown toot
    return RELATIVE[kind] || kind;
  }

  // ---- Instruments ---------------------------------------------------------------
  // The drones of the bagpipe: long notes under the chanter, sounded but neither fingered nor written.
  function piped(s) {
    if (s.scoreNotes) return s;
    const drones = []; for (let t = 0; t < s.duration - 1; t += 8) for (const p of [45, 57]) drones.push([t, Math.min(8.2, s.duration - t), p, 62, 3]);
    return Object.assign(s, { scoreNotes: s.notes, notes: [...s.notes, ...drones].sort((a, b) => a[0] - b[0]) });
  }
  function solo(id) {
    const engine = () => window.World.engine(id), clefs = new WeakMap();
    let turn; // a keyboard player is seen from the side
    const frame = () => (turn ??= engine().turn ? window.World.turnFrame(engine().turn, engine().seat) : false);
    window[id.toUpperCase() + '_INSTRUMENT'] = {
      id, label: label(id), scoreConfig: { clef: 'treble' },
      get songs() { const list = window.WORLD_SONGS?.[id] || []; return id === 'bagpipe' ? list.map(piped) : list; },
      plan: song => engine().plan(song.scoreNotes ? { ...song, notes: song.scoreNotes } : song),
      stateAt(P, t) {
        const S = engine().stateAt(P, t), F = frame();
        if (F && S.cameraSubjects) { const c = {}; for (const k in S.cameraSubjects) c[k] = window.World.inFrame(F, S.cameraSubjects[k]); S.cameraSubjects = c; }
        return S;
      },
      draw(R, S, opts) { const F = frame(); return F ? window.World.turned(R, F, R2 => engine().draw(R2, S, opts)) : engine().draw(R, S, opts); },
      createVoice: (ctx, opts) => window.NewInstrumentsAudio.createVoice(id, ctx, opts),
    };
    const [performer, detail, posture, k, hint] = SOLO[id], d = DROP[posture], y = 1.02 - d * .55, title = label(id), low = detail[0] + detail.slice(1).toLowerCase();
    const near = (key, offset, name) => pose => { const at = pose?.cameraSubjects?.[key] || [0, 1.12 - d * .8, -.25]; return { eye: at.map((v, i) => v + offset[i]), at, label: name }; };
    Cam.catalog[id] = soloShots(id);
    return makeAdapter({
      id, family: window.Repertoire?.INSTRUMENTS.find(i => i.id === id)?.family || 'other', label: title, performerLabel: performer, collection: 'THE ' + title.toUpperCase() + ' COLLECTION', detailLabel: detail, global: id.toUpperCase() + '_INSTRUMENT', scoreHint: hint, wrists: windWrists,
      clefFor: song => { if (!clefs.has(song)) { const v = song.notes.map(n => n[2]).sort((a, b) => a - b); clefs.set(song, (v[v.length >> 1] ?? 60) < 58 ? 'bass' : 'treble'); } return clefs.get(song); },
      shots: {
        auto: [{ eye: [.55 * k, y + .30, -2.5 * k], at: [0, y, -.12], label: title }],
        hands: near('hands', TURN[id] ? turnedBy(TURN[id], [.78, .74, .10]) : [.35, .48, -1.0], 'Both hands'), portrait: TURN[id] ? { eye: turnedBy(TURN[id], [1.16, .10, -.42]).map((v, i) => v + faceOf(id)[i]), at: faceOf(id), label: 'Player' } : { eye: [-.72, 1.66 - d, -1.05], at: [0, 1.54 - d, -.08], label: 'Player' },
        detail: near('body', TURN[id] ? turnedBy(TURN[id], id === 'organ' ? [.92, .86, .34] : [.80, .46, .24]) : [-.30, .22, -.95], low), wide: { eye: [.75 * k, y + .45, -3.1 * k], at: [0, y - .05, -.10], label: title + ' · Stage' },
      },
    });
  }
  function band(id) {
    const [collection, seats] = BANDS[id], title = label(id), xs = seats.map(s => s[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, at = i => { const s = seats[i % seats.length]; return [s[1], 1.02, s[2]]; };
    const seat = (i, name) => ({ eye: [at(i)[0] * 1.15 + .25, 1.42, at(i)[2] - 2.0], at: at(i), label: name || seats[i % seats.length][0] });
    window[id.toUpperCase() + '_INSTRUMENT'] = {
      id, label: title, scoreConfig: { clef: 'treble' }, get songs() { return window.ENSEMBLE_SONGS?.[id] || []; },
      plan: song => window.EnsembleEngine.plan(id, song), stateAt: (P, t) => window.EnsembleEngine.stateAt(P, t), draw: (R, S) => window.EnsembleEngine.draw(R, S),
      createVoice: (ctx, opts) => window.EnsembleAudio.createVoice(ctx, opts),
    };
    Cam.catalog[id] = bandShots(id);
    return makeAdapter({
      id, family: 'ensemble', trackPose: false, label: title, performerLabel: 'ENSEMBLE', collection, detailLabel: seats.at(-1)[0].toUpperCase(), global: id.toUpperCase() + '_INSTRUMENT', scoreHint: seats.map(s => s[0]).join(' · '),
      shots: { auto: [{ eye: [cx + .2, 1.62, -4.9], at: [cx, .88, .15], label: title }], hands: seat(0), portrait: seat(1), detail: seat(seats.length - 1), wide: { eye: [cx, 1.72, -5.4], at: [cx, .86, .2], label: title + ' · Stage' } },
    });
  }
  for (const id in SOLO) window.INSTRUMENTS[id] = solo(id);
  for (const id in BANDS) window.INSTRUMENTS[id] = band(id);
  return { SOLO, BANDS, RELATIVE, TURN, SEAT, TRIM, sound };
})();
