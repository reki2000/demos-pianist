'use strict';
/* Level matching between instruments (window.Loudness).
 *
 * TABLE holds [recorded, synthesized] output gains that bring every instrument to
 * the same perceived loudness. tools/measure-loudness.cjs writes it. */
window.Loudness = (() => {
  const TABLE = /*TABLE*/{guitar:[1.753,0.535],piano:[1.878,1.145],violin:[2.241,1.447],cello:[3.767,0.474],flute:[4.99,0.866],viola:[5.263,1.064],clarinet:[3.071,0.996],oboe:[1.948,2.003],trumpet:[5.165,1.085],bassoon:[4.96,0.724],horn:[4.79,0.795],trombone:[2.818,0.871],tuba:[5.724,0.765],saxophone:[2.55,1.019],harp:[1.138,1.063],bass:[5.831,0.589],percussion:[3.714,0.904],drums:[2.882,1.983],quartet:[1.803,1.413],windquintet:[2.563,2.371],brassquintet:[2.446,1.352],jazzquartet:[2.776,3.057],fusion:[1.93,1.348],ensemble:[1.078,0.813]}/*END*/;
  const nodes = new WeakMap();
  // The output an engine plays into: its trim, then the shared room.
  function output(room, id, recorded) {
    const ctx = room.input.context, key = id + (recorded ? ':r' : ':s');
    if (!nodes.has(room)) nodes.set(room, new Map());
    const m = nodes.get(room);
    if (!m.has(key)) { const g = ctx.createGain(); g.gain.value = TABLE[id]?.[recorded ? 0 : 1] ?? 1; g.connect(room.input); m.set(key, g); }
    return m.get(key);
  }
  return { TABLE, output };
})();
