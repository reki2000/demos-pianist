'use strict';
/* Host shell adapters for Trumpet, Clarinet, Harp, Double Bass, Percussion, and Solo Viola. */
(() => {
  const bc = (kind, label) => ({
    id: kind, label, songs: window.BRASS_CLARINET_DATA[kind],
    scoreConfig: { clef: 'treble', annotation: nt => nt?.label || '' },
    plan: song => window.BrassClarinetEngine.plan(kind, song),
    stateAt: (p, t) => window.BrassClarinetEngine.stateAt(p, t),
    draw: (R, st) => window.BrassClarinetEngine.draw(R, st),
    createVoice: (ctx, opts) => window.NewInstrumentsAudio.createVoice(kind, ctx, opts),
  });
  const hbp = (kind, label, clef) => ({
    id: kind, label, songs: window.HARP_BASS_PERC_SONGS[kind],
    scoreConfig: { clef },
    plan: song => window.HarpBassPercEngine.plan(kind, song),
    stateAt: (p, t) => window.HarpBassPercEngine.stateAt(p, t),
    draw: (R, st) => window.HarpBassPercEngine.draw(R, st),
    createVoice: (ctx, opts) => window.NewInstrumentsAudio.createVoice(kind, ctx, opts),
  });
  // Solo Viola: C-G-D-A tuning (visual fingering shifted +7 semitones onto ViolinModel,
  // reusing the zero-LM natural left-hand atlas and live 1-note alternating bowing).
  const VIOLA_SCALE = { U: [0.97, 0, 0], V: [0, 0.97, 0], W: [0, 0, 0.97], O: [0, 0, 0] };
  const VIOLA_OPTS = { female: true, gown: [.048, .062, .112] };
  window.VIOLA_INSTRUMENT = {
    id: 'viola', label: 'Viola',
    get songs() { return window.VIOLA_SONGS || []; },
    scoreConfig: { clef: 'tenor' },
    plan: song => window.ViolinMotion.plan({ ...song, notes: song.notes.map(([t, d, p, v]) => [t, d, p + 7, v]), slurs: [], harmonics: [], maxPosition: 6 }),
    stateAt(p, t) {
      const st = window.ViolinMotion.atLegacy(p, t);
      const act = st.sounding[0];
      const match = window.EnsembleEngine?.lookupViolinHand(act ? act.string : Math.round(st.bow.string), act ? act.finger : 1, st.debug.handDistMm || 60);
      if (match) { st.handL = match.handL; st.armL = match.armL; }
      return st;
    },
    draw: (R, st) => R.withTransform ? R.withTransform(VIOLA_SCALE, () => window.ViolinModel.draw(R, st, VIOLA_OPTS)) : window.ViolinModel.draw(R, st, VIOLA_OPTS),
    createVoice: (ctx, opts) => window.NewInstrumentsAudio.createVoice('viola', ctx, opts),
  };

  // Data and engines arrive with their loader group: register whatever is present.
  function register() {
  if (window.BRASS_CLARINET_DATA && window.BrassClarinetEngine) {
    window.TRUMPET_INSTRUMENT = bc('trumpet', 'Trumpet');
    window.CLARINET_INSTRUMENT = bc('clarinet', 'Clarinet');
  }
  if (window.HornEngine && window.HORN_DATA) {
    window.NewInstrumentsAudio.registerVoice('horn', window.HornEngine.playVoice);
    window.HORN_INSTRUMENT = {
      id: 'horn', label: 'Horn', songs: window.HORN_DATA.songs,
      scoreConfig: { clef: 'treble', annotation: nt => nt?.label || '' },
      plan: song => window.HornEngine.plan(song),
      stateAt: (p, t) => window.HornEngine.stateAt(p, t),
      draw: (R, st, opts) => window.HornEngine.draw(R, st, opts),
      createVoice: (ctx, opts) => window.NewInstrumentsAudio.createVoice('horn', ctx, opts),
    };
  }
  if (window.TromboneEngine && window.TROMBONE_DATA) {
    window.TROMBONE_INSTRUMENT = {
      id: 'trombone', label: 'Trombone', songs: window.TROMBONE_DATA.songs,
      scoreConfig: { clef: 'bass', annotation: nt => nt?.label || '' },
      plan: song => window.TromboneEngine.plan(song),
      stateAt: (p, t) => window.TromboneEngine.stateAt(p, t),
      draw: (R, st, opts) => window.TromboneEngine.draw(R, st, opts),
      createVoice: (ctx, opts) => window.NewInstrumentsAudio.createVoice('trombone', ctx, opts),
    };
  }
  if (window.BassoonEngine && window.BASSOON_DATA) {
    window.NewInstrumentsAudio.registerVoice('bassoon', window.BassoonEngine.playVoice);
    window.BASSOON_INSTRUMENT = {
      id: 'bassoon', label: 'Bassoon', songs: window.BASSOON_DATA.songs,
      scoreConfig: {
        clef: 'bass',
        annotation: nt => {
          const f = nt?.fingering;
          if (!f) return '';
          const lh = (f.lt || '') + ((f.l1 ? '1' : '') + (f.l2 ? '2' : '') + (f.l3 ? '3' : '') + (f.lp ? '+' : ''));
          const rh = (f.rt || '') + ((f.r1 ? '1' : '') + (f.r2 ? '2' : '') + (f.r3 ? '3' : '') + (f.rp ? '+' : ''));
          return `${lh || '○'}|${rh || '○'}`;
        },
      },
      plan: song => window.BassoonEngine.plan(song),
      stateAt: (p, t) => window.BassoonEngine.stateAt(p, t),
      draw: (R, st, opts) => window.BassoonEngine.draw(R, st, opts),
      createVoice: (ctx, opts) => window.NewInstrumentsAudio.createVoice('bassoon', ctx, opts),
    };
  }
  if (window.TubaEngine && window.TUBA_DATA) {
    window.NewInstrumentsAudio.registerVoice('tuba', window.TubaEngine.playVoice);
    window.TUBA_INSTRUMENT = {
      id: 'tuba', label: 'Tuba', songs: window.TUBA_DATA.songs,
      scoreConfig: { clef: 'bass', annotation: nt => nt?.label || '' },
      plan: song => window.TubaEngine.plan(song),
      stateAt: (p, t) => window.TubaEngine.stateAt(p, t),
      draw: (R, st, opts) => window.TubaEngine.draw(R, st, opts),
      createVoice: (ctx, opts) => window.NewInstrumentsAudio.createVoice('tuba', ctx, opts),
    };
  }
  if (window.SaxEngine && window.SAX_DATA) {
    window.NewInstrumentsAudio.registerVoice('saxophone', window.SaxEngine.playVoice);
    window.SAX_INSTRUMENT = {
      id: 'saxophone', label: 'Alto Sax', songs: window.SAX_DATA.songs,
      scoreConfig: { clef: 'treble', annotation: nt => nt?.label || '' },
      plan: song => window.SaxEngine.plan(song),
      stateAt: (p, t) => window.SaxEngine.stateAt(p, t),
      draw: (R, st, opts) => window.SaxEngine.draw(R, st, opts),
      createVoice: (ctx, opts) => window.NewInstrumentsAudio.createVoice('saxophone', ctx, opts),
    };
  }
  if (window.DrumsEngine && window.DRUMS_DATA) {
    window.NewInstrumentsAudio.registerVoice('drums', window.DrumsEngine.playVoice);
    window.DRUMS_INSTRUMENT = {
      id: 'drums', label: 'Jazz Drums', songs: window.DRUMS_DATA.songs,
      scoreConfig: { clef: 'percussion' },
      plan: song => window.DrumsEngine.plan(song),
      stateAt: (p, t) => window.DrumsEngine.stateAt(p, t),
      draw: (R, st, opts) => window.DrumsEngine.draw(R, st, opts),
      createVoice: (ctx, opts) => window.NewInstrumentsAudio.createVoice('drums', ctx, opts),
    };
  }
  if (window.HARP_BASS_PERC_SONGS && window.HarpBassPercEngine) {
    window.HARP_INSTRUMENT = hbp('harp', 'Concert Harp', 'treble');
    window.BASS_INSTRUMENT = hbp('bass', 'Double Bass', 'bass');
    window.PERCUSSION_INSTRUMENT = hbp('percussion', 'Percussion', 'treble');
  }
  }
  window.NewInstruments = { register };
  register();
})();
