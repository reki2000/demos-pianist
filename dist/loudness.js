'use strict';
/* Level matching between instruments (window.Loudness).
 *
 * TABLE holds [recorded, synthesized] output gains that bring every instrument to
 * the same perceived loudness. tools/measure-loudness.cjs writes it. */
window.Loudness = (() => {
  const TABLE = /*TABLE*/{guitar:[1.753,0.535],piano:[1.878,1.145],violin:[2.241,1.447],cello:[3.767,0.474],flute:[4.99,0.866],viola:[5.263,1.064],clarinet:[3.071,0.996],oboe:[1.948,2.003],trumpet:[5.165,1.085],bassoon:[4.96,0.724],horn:[4.79,0.795],trombone:[2.818,0.871],tuba:[5.724,0.765],saxophone:[2.55,1.019],harp:[1.138,1.063],bass:[5.831,0.589],percussion:[3.714,0.904],drums:[2.882,1.983],quartet:[1.803,1.413],windquintet:[2.563,2.371],brassquintet:[2.446,1.352],jazzquartet:[2.776,3.057],fusion:[1.93,1.348],ensemble:[1.078,0.813],ukulele:[2.955,1.517],mandolin:[2.162,3.633],lute:[3.466,1.545],banjo:[1.923,2.814],oud:[3.268,1.325],sitar:[3.393,3.781],shamisen:[3.025,3.384],pipa:[2.472,2.534],balalaika:[2.653,2.86],koto:[3.096,2.089],guzheng:[3.663,1.304],gayageum:[2.768,1.792],kora:[5.092,2.012],gamba:[3.7,2.094],erhu:[3.949,2.152],morinkhuur:[5.825,2.17],harpsichord:[2.632,2.27],organ:[3.029,1.071],celesta:[2.801,0.985],accordion:[2.264,1.291],piccolo:[5.433,0.868],recorder:[2.278,0.932],tinwhistle:[2.176,0.893],shakuhachi:[4.996,0.921],bansuri:[8,0.927],dizi:[4.008,0.935],panflute:[5.199,0.931],duduk:[3.239,2.354],bagpipe:[3.356,1.878],harmonica:[2.84,1.98],didgeridoo:[6.555,3.285],alphorn:[3.241,2.388],vibraphone:[6.001,0.796],steelpan:[1.379,0.998],balafon:[5.194,1.022],kalimba:[2.003,1.214],dulcimer:[2.278,3.333],taiko:[2.177,0.922],djembe:[1.704,1.979],tabla:[1.513,1.474],pianotrio:[3.03,2.096],baroque:[1.91,1.795],dixieland:[2.581,1.377],tango:[2.556,1.906],klezmer:[3.141,1.747],bluegrass:[2.308,2.104],celtic:[2.431,1.761],andean:[2.629,1.797],sankyoku:[3,1.97],silkbamboo:[2.95,2.304],hindustani:[3.011,2.402],westafrican:[2.55,1.955]}/*END*/;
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
