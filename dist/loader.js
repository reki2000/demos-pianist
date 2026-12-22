'use strict';
/* Loads an instrument's code and data when it is first chosen (window.Loader).
 *
 * index.html carries only what every performance needs; GROUPS lists the rest in
 * execution order. need(id) resolves when the instrument can be played. The
 * packed offline page inlines every group and sets RECITAL_PACKED. */
window.Loader = (() => {
  const I = name => 'instruments/' + name + '.js', many = (...names) => names.map(I);
  const NEW = many('new-instruments-audio', 'new-instruments');
  const VIOLIN = many('string-heads', 'violin-fingering', 'violin-songs', 'violin-model', 'violin-hand', 'violin-hand-frames', 'bow-hand', 'violin-motion', 'violin-audio', 'violin-instrument');
  const CELLO = many('string-heads', 'bow-hand', 'cello-fingering', 'cello-model', 'cello-motion', 'cello-poses', 'cello-audio', 'cello-songs', 'cello-instrument');
  const GUITAR = many('string-heads', 'bow-hand', 'guitar-songs', 'guitar-fingering', 'guitar-motion', 'guitar-hands', 'guitar-hand-frames', 'guitar-skin', 'guitar-model', 'guitar-audio', 'guitar-score', 'guitar-instrument', 'guitar-plans');
  const WOODWIND = many('bow-hand', 'wind-hands', 'wind-shapes', 'woodwind-fingering', 'woodwind-songs', 'woodwind-audio', 'woodwind-model', 'woodwind-instrument');
  const BC = many('bow-hand', 'wind-hands', 'wind-shapes', 'brass-clarinet-songs', 'brass-clarinet-model');
  const HBP = many('string-heads', 'wind-hands', 'stick-hands', 'bow-hand', 'harp-bass-perc-songs', 'harp-bass-perc-model');
  const one = id => many('bow-hand', 'wind-hands', 'wind-shapes', id + '-songs', id + '-model');
  const DRUMS = many('bow-hand', 'wind-hands', 'stick-hands', 'drums-songs', 'drums-model', 'drums-score');
  const ENSEMBLE = many('ensemble-model', 'new-instruments-audio', 'ensemble-instrument');
  const GROUPS = {
    piano: ['songs.js', 'motion.js', 'piano-skin.js', 'app.js'],
    guitar: GUITAR, violin: VIOLIN, cello: CELLO,
    viola: [...VIOLIN, I('ensemble-model'), I('viola-songs'), ...NEW],
    flute: WOODWIND, oboe: WOODWIND,
    clarinet: [...BC, ...NEW], trumpet: [...BC, ...NEW],
    bassoon: [...one('bassoon'), ...NEW], horn: [...one('horn'), ...NEW], trombone: [...one('trombone'), ...NEW], tuba: [...one('tuba'), ...NEW], saxophone: [...one('sax'), ...NEW],
    harp: [...HBP, ...NEW], bass: [...HBP, ...NEW], percussion: [...HBP, ...NEW], drums: [...DRUMS, ...NEW],
    quartet: [...VIOLIN, ...CELLO, I('ensemble-songs'), ...ENSEMBLE],
    windquintet: [...WOODWIND, ...BC, ...one('horn'), ...one('bassoon'), I('quintet-songs'), ...ENSEMBLE],
    brassquintet: [...BC, ...one('horn'), ...one('trombone'), ...one('tuba'), I('quintet-songs'), ...ENSEMBLE],
    jazzquartet: [...one('sax'), ...DRUMS, ...HBP, I('keys-model'), I('jazz-songs'), ...ENSEMBLE],
    fusion: [...one('sax'), ...DRUMS, ...many('string-heads', 'electric-model', 'keys-model', 'fusion-songs', 'fusion-audio'), ...ENSEMBLE],
    ensemble: [...VIOLIN, ...CELLO, ...GUITAR, ...WOODWIND, I('keys-model'), I('ensemble-songs'), ...ENSEMBLE],
  };
  for (const id in GROUPS) GROUPS[id] = [...new Set(GROUPS[id])];
  const files = new Map(), groups = new Map();
  function script(src) {
    if (!files.has(src)) files.set(src, new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src; s.async = false; // insertion order is execution order
      s.onload = () => resolve();
      s.onerror = () => { files.delete(src); s.remove(); reject(Error('Could not load ' + src + '. Check the connection and try again.')); };
      document.head.append(s);
    }));
    return files.get(src);
  }
  function need(id) {
    if (!GROUPS[id]) return Promise.reject(Error('Unknown instrument: ' + id));
    if (window.RECITAL_PACKED) { window.NewInstruments?.register(); return Promise.resolve(); }
    if (!groups.has(id)) groups.set(id, Promise.all(GROUPS[id].map(script)).then(() => { window.NewInstruments?.register(); }).catch(e => { groups.delete(id); throw e; }));
    return groups.get(id);
  }
  return { GROUPS, need, loaded: id => !!window.RECITAL_PACKED || groups.has(id), files: () => [...new Set(Object.values(GROUPS).flat())] };
})();
