'use strict';
/* Host shell adapters for String Quartet (4 players) and All-Star Decet (10 players). */
(() => {
  function makeEnsembleInstrument(kind, label) {
    return {
      id: kind,
      label,
      get songs() { return window.ENSEMBLE_SONGS[kind]; },
      scoreConfig: { clef: 'treble' },
      plan: song => window.EnsembleEngine.plan(kind, song),
      stateAt: (plan, t) => window.EnsembleEngine.stateAt(plan, t),
      draw: (R, state) => window.EnsembleEngine.draw(R, state),
      createVoice: (ctx, opts) => window.EnsembleAudio.createVoice(ctx, opts),
    };
  }
  window.QUARTET_INSTRUMENT = makeEnsembleInstrument('quartet', 'String Quartet');
  window.ENSEMBLE_INSTRUMENT = makeEnsembleInstrument('ensemble', 'Chamber Decet');
  window.WIND_QUINTET_INSTRUMENT = makeEnsembleInstrument('windquintet', 'Wind Quintet');
  window.BRASS_QUINTET_INSTRUMENT = makeEnsembleInstrument('brassquintet', 'Brass Quintet');
  // The fusion band: keyboard notes pick their voice from audioNotes[..][5].
  window.FUSION_INSTRUMENT = {
    ...makeEnsembleInstrument('fusion', 'Fusion Band'),
    get songs() { return window.ENSEMBLE_SONGS.fusion; }, // spreading froze it before the songs were loaded
    createVoice(ctx, { volume, destination } = {}) {
      const v = window.FusionAudio.create(ctx, destination, { volume });
      // Saxophone and drums (only heard here if their recordings fail) use the ensemble synth.
      const other = window.EnsembleAudio.createVoice(ctx, { volume, destination });
      return {
        startNote(song, note, when, speed, planNote) {
          const part = song.parts[note[4]];
          if (!part) return;
          const kind = part.kind === 'keys' ? ['epiano', 'lead', 'pad'][part.audioNotes[note[5]]?.[5] || 0] : part.kind === 'ebass' ? ['ebass', 'slap', 'pop', 'dead'][part.audioNotes[note[5]]?.[5] || 0] : part.kind;
          if (v.start(kind, note[2], note[3], when, note[1] / (speed || 1), { pan: part.pan || 0 }) === false) other.startNote(song, note, when, speed, planNote);
        },
        stopAll() { v.stopAll(); other.stopAll(); },
        setVolume(x) { v.setVolume(x); other.setVolume(x); },
      };
    },
  };
  window.JAZZ_QUARTET_INSTRUMENT = makeEnsembleInstrument('jazzquartet', 'Jazz Quartet');
})();
