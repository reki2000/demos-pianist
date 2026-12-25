'use strict';
/* The solo programmes of the world's instruments. Traditional tunes are arranged here,
 * public-domain works come from the MIDI files in data/world-sources (see its README),
 * and pieces credited to "Fnesemu Recital" were written for this recital. */
const W = require('./lib.cjs');
const { tune, midi, harmony, pickup, tr, cat, rep, cut, layer, loud, voice, only, fit, top, legato, mono, short, divide, tremolo, grace, below, above, accomp, under, strokes, solo, mapN } = W;
const FR = 'Fnesemu Recital', S = {};
const pick = (mel, style, o = {}, u = {}) => under(mel, accomp(mel, style, o), u);
// A bass line folded up under a tune, struck where both begin together.
const withBass = (m, lo, hi) => { const mel = only(m, 0), at = new Set(mel.notes.map(n => n.b.toFixed(3))); return under(mel, fit({ ...only(m, 1), notes: only(m, 1).notes.filter(n => at.has(n.b.toFixed(3)) && Math.abs(n.b % 1) < 1e-3).map(n => ({ ...n, v: 62 })) }, lo, hi), { gap: 3, max: 2 }); };

// ---- Plucked, with frets --------------------------------------------------------
S.mandolin = [
  solo({ id: 'gervasio', title: 'Sonata per camera (Gimo 144) — Allegro', composer: 'Giovanni Battista Gervasio', opus: 'Sonata per camera di mandolino e basso', bpm: 104, mood: 'lively' }, withBass(midi('gimo-144.mid'), 55, 67)),
  solo({ id: 'giuliano', title: 'Sonata in E — Largo', composer: 'Giuseppe Giuliano', opus: 'Sonata per mandolino e basso', bpm: 58, mood: 'calm', free: .12 }, tremolo(withBass(midi('giuliano-e-largo.mid'), 55, 67), .125, 1.5)),
  (() => {
    const a = tune('Bb', '3/4', '1/4', `"Bb"F F>B|"F7"B A2|E E>G|"Bb"G F2|"Bb"D G>F|"F7"F E2|"F7"E D C|"Bb"G F2|F F>B|"F7"B A2|E E>G|"Bb"G F2|D G>F|"F7"F E2|"F7"E D C|"Bb"G F2|"Bb"d c B|"Eb"A/G/ c2|"F7"c B G|"Bb"E/F/ B2|"Bb"d/B/ B/F/ F/D/|"F7"E/c/ c2|"F7"c G>A|"Bb"c B2|"Bb"d c B|"Eb"A/G/ c2|"F7"c B G|"Bb"E/F/ B2|d/B/ B/F/ F/D/|"F7"E/c/ c2|"F7"c d>c|"Bb"c B2`), t = tr(a, 4);
    return solo({ id: 'santa-lucia', title: 'Santa Lucia', composer: 'Teodoro Cottrau', opus: 'Neapolitan barcarole', bpm: 100, mood: 'lyrical', work: 'santalucia' }, cat(pick(t, 'waltz', { center: 64, low: 55, n: 2, v: 56 }, { max: 3 }), pick(tremolo(tr(t, 0), 1 / 6, 1), 'bass1', { low: 55, v: 58 }, { max: 2 })));
  })(),
];

S.ukulele = [
  (() => { // melody as sung, over a rolling strum
    const t = pickup(tune('F', '2/4', '1/4', `"F"C|"F"A/A/ G/G/|F2|A C|"F"F/F/ E|"Bb"D2|G D/D/|"C7"G/G/ F/F/|E2|G C|"C7"D/D/ E/E/|"F"F2|F F/G/|"F7"A2|"Bb"B D/F/|B2|"F"A F/G/|A2|"C7"G3/2 d/|B/B/ E/D/|C2|"F"F2|F`), 1), u = tr(t, 0);
    return solo({ id: 'pokarekare', title: 'Pōkarekare Ana', composer: 'Traditional (Aotearoa New Zealand)', opus: 'Māori love song, c. 1914', bpm: 72, mood: 'lyrical' }, cat(pick(tr(u, 0), 'arp2', { center: 64, low: 60 }), pick(tr(u, 0), 'arp2', { center: 65, low: 60 }), pick(tr(u, 7), 'roll', { center: 67, low: 60 }), pick(tr(u, 0), 'hold', { center: 65, low: 60 })));
  })(),
  (() => {
    const t = pickup(tune('C', '2/4', '1/8', `C/D/|:"C"EG G>A|GE C>D|EE DC|"G7"D3 C/D/|"C"EG G>A|GE C>D|EE "G7"DD|1"C"C3 C/D/:|2"C"C4|"F"F2 F2|AA2 A|"C"GG EC|"G7"D3 C/D/|"C"EG G>A|GE C>D|EE "G7"DD|"C"C4`), 1);
    return solo({ id: 'susanna', title: 'Oh! Susanna', composer: 'Stephen Foster', opus: '1848', bpm: 112, mood: 'lively', work: 'susanna' }, cat(pick(tr(t, 0), 'polka', { center: 64, low: 60 }), pick(tr(t, 7), 'polka', { center: 64, low: 60 }), pick(divide(tr(t, 7), { unit: .25, min: .5, keep: 3 }), 'bass1', { low: 60 }), pick(tr(t, 0), 'roll', { center: 64, low: 60 }), pick(tr(t, 7), 'polka', { center: 66, low: 60 })));
  })(),
  (() => {
    const a = tune('C', '4/4', '1/8', `"C"eg z e gz ag|"A7"^ce z c ez fe|"D7"d^f z d fz ag|"G7"=fd Bd g4|"C"eg z e gz ag|"C7"c'_b ag "F"a4|"Fm"_a2 fa "C"g2 e2|"D7"d2 "G7"g2 "C"c4`), b = tune('C', '4/4', '1/8', `"F"ac' z a c'z ba|"C"ge z e g4|"F"ac' z a "Fm"_ac' z a|"C"g2 e2 c4|"E7"^g2 b2 e2 g2|"A7"a2 ^c2 e2 a2|"D7"^f2 a2 d2 f2|"G7"g=f dB G4`);
    return solo({ id: 'porch', title: 'Porch Swing Rag', composer: FR, opus: 'Original', bpm: 148, mood: 'lively', swing: .12 }, cat(pick(a, 'cut', { center: 64, low: 60 }), pick(a, 'cut', { center: 66, low: 60 }), pick(b, 'cut', { center: 64, low: 60 }), pick(a, 'strum', { center: 66, low: 60 }), pick(divide(a, { unit: .5, min: 1 }), 'bass2', { low: 60 }), pick(b, 'strum', { center: 64, low: 60 }), pick(a, 'cut', { center: 67, low: 60 })));
  })(),
];

const DEVIL = tune('A', '4/4', '1/8', `|:"A"eaga eaga|eaga fedc|"Bm"dfBf dfBf|"E7"dfBf gfed|"A"eaga eaga|eaga fedc|"D"dfed "E7"cABG|"A"E2 A2 A4:||:"A"ceAe ceAe|ceAe fedc|"Bm"dfBf dfBf|"E7"dfBf afed|"A"ceAe ceAe|ceAe fedc|"D"dfed "E7"cABG|"A"E2 A2 A4:|`);
S.banjo = [
  (() => {
    const t = tune('A', '2/4', '1/16', `|:"A"a2aa e2c2|"D"d2f2 "A"eAB2|"A"c2cc B2A2|1"E7"e2fe "A"a2aa:|2"E7"e2fe "A"a4|:"A"c2cc B2A2|c2cc e2AB|c2cc B2A2|1"E7"e2fe "A"a2ab:|2"E7"E2FE "A"A4|`), g = tr(t, -2);
    return solo({ id: 'cripple-creek', title: 'Cripple Creek', composer: 'Traditional (Appalachia)', opus: 'Banjo tune', bpm: 104, mood: 'lively', work: 'cripplecreek' }, rep(cat(pick(g, 'roll', { center: 58, low: 50, v: 58 }), pick(g, 'roll', { center: 60, low: 50, v: 60 }), pick(divide(g, { unit: .25, min: .5 }), 'polka', { center: 57, low: 50 }), pick(g, 'polka', { center: 58, low: 50, v: 62 }), pick(g, 'roll', { center: 58, low: 50, v: 62 })), 2));
  })(),
  (() => {
    const a = tune('C', '4/4', '1/4', `"C"E2 D/C/ E/D/|"C"C c "F"A/c3/2|"C"G2 E C|"G7"D4|"C"E2 D/C/ E/D/|"C"C c "F"A/c3/2|"C"G E/C/ "G7"D3/2 D/|"C"C4`), b = tune('C', '4/4', '1/4', `"G7"B3/2 c/ d G|"C"G3/2 A/ G2|"F"c c A F|"C"A "G7"G2 z|"C"E2 D/C/ E/D/|"C"C c "F"A/c3/2|"C"G E/C/ "G7"D3/2 D/|"C"C4`), f = tr(a, 7), h = tr(b, 7);
    return solo({ id: 'old-folks', title: 'Old Folks at Home', composer: 'Stephen Foster', opus: '1851', bpm: 84, mood: 'lyrical' }, cat(pick(f, 'arp4', { center: 60, low: 50 }), pick(f, 'arp4', { center: 60, low: 50 }), pick(h, 'arp4', { center: 60, low: 50 }), pick(f, 'roll', { center: 60, low: 50, v: 54 }), pick(h, 'roll', { center: 60, low: 50, v: 54 })));
  })(),
  solo({ id: 'devils-dream', title: 'The Devil’s Dream', composer: 'Traditional (Ireland and New England)', opus: 'O’Neill’s Music of Ireland, No. 1564', bpm: 200, mood: 'lively' }, cat(pick(DEVIL, 'bass2', { low: 50 }, { max: 2 }), pick(tr(DEVIL, 0), 'oompah', { center: 58, low: 50, n: 2 }), pick(DEVIL, 'bass2', { low: 50, v: 70 }, { max: 2 }))),
];

S.lute = [
  solo({ id: 'milan-pavana', title: 'Pavana II', composer: 'Luis de Milán', opus: 'El Maestro (1536)', bpm: 132, mood: 'calm' }, rep(midi('milan-pavan2.mid'), 2)),
  solo({ id: 'bwv999', title: 'Prelude in D minor, BWV 999', composer: 'Johann Sebastian Bach', opus: 'For the lute', bpm: 96, mood: 'dramatic', work: 'bwv999' }, midi('Bach_Prelude_BWV999.mid')),
  (() => { const g = midi('Greensleaves.mid'); return solo({ id: 'greensleeves', title: 'Greensleeves', composer: 'Traditional (England)', opus: 'Lute setting, 16th century', bpm: 150, mood: 'lyrical', work: 'greensleeves' }, cat(g, mapN(g, n => ({ ...n, v: n.p > 63 ? 74 : 62 })))); })(),
];

// Maqam and raga pieces: a free opening, then the measured part with its own rhythm underneath.
S.oud = [
  (() => { // taqsim in Hijaz on D, then a slow dance
    const t = tune('Gm', '4/4', '1/8', `D,4 A,2 D2|^F3E D4|D2E^F G2FE|D6 z2|A,2D2 E^FGF|E2D2 E4|^FGAB A2G^F|G^FED D4|A3 B AG^FE|D2^F2 A4|c2BA B2AG|A6 z2|d3c BAG^F|G2A2 B2AG|^FGFE DEDC|D8`), d = tune('Gm', '6/8', '1/8', `"D"D^FG A2A|BAG A3|"Gm"BdB AG^F|"D"G^FE D3|"D"^FGA "Cm"c2B|"D"AG^F "Gm"G3|"Cm"cBA "Gm"BAG|"D"^FED D3`);
    const n = mapN(t, x => ({ ...x, p: x.p })), bass = m => mapN(m, x => Math.abs(x.b % 3) < .01 ? { ...x, p: 38, l: 1.4, v: 66 } : null);
    return solo({ id: 'courtyard', title: 'Courtyard at Dusk (Taqsim and Dance in Hijaz)', composer: FR, opus: 'Original, in maqam Hijaz', bpm: 69, tempi: [[64, 96]], mood: 'lyrical' }, { ...cat(grace(n, (x, i) => x.l >= 1.5), ...[d, d, divide(d, { unit: .25, min: .5, keep: 2 }), d].map(x => layer(tr(x, 0), bass(x)))), scale: null });
  })(),
  (() => { // samai: 10/8, with a returning refrain
    const p = x => tune('Dm', '10/8', '1/8', x), h1 = p(`D3E FE D2 z2|F3G AG F2 E2|G3F ED E2 F2|E3D ^CB, A,2 z2`), r = p(`A3B AG F2 E2|F3E DE FG A2|G3F ED ^C2 E2|D3A, D2 D2 z2`), h2 = p(`d3c BA G2 A2|c3B AG F2 G2|B3A GF E2 F2|A3G FE D2 z2`), h3 = p(`A2d2 c2B A z2|G2c2 B2A G z2|F2B2 A2G F z2|E2F2 G2^C E z2`);
    const beat = m => under(m, mapN({ ...m, notes: [0, 1.5, 2.5, 3.5, 4].flatMap(o => Array.from({ length: m.len / 5 }, (_, i) => ({ b: i * 5 + o, l: .4, p: o === 0 ? 38 : o === 2.5 ? 45 : 50, v: o === 0 ? 70 : 52 }))) }, x => x), { gap: 4, max: 2 });
    return solo({ id: 'samai', title: 'Samai of the Blue Tiles', composer: FR, opus: 'Original, in the ten-beat samai', bpm: 92, tempi: [[80, 92], [100, 132]], mood: 'calm' }, cat(...[h1, r, h2, r, h3].map(beat), beat(divide(h1, { unit: .5, min: 1 })), beat(r)));
  })(),
  (() => { // longa
    const p = x => tune('Dm', '2/4', '1/16', x), a = p(`"Dm"DEFG A2A2|"Gm"BAGF "A7"E2A2|"Dm"dcBA "Gm"GABG|"A7"AGFE "Dm"D4`), b = p(`"F"A2c2 cBAG|"C"G2B2 BAGF|"Dm"F2A2 AGFE|"A7"E^CDE "Dm"D4`), c = p(`"Dm"d2d2 dedc|"Gm"B2B2 BcBA|"C"G2G2 GAGF|"A7"EFGE A4|"Dm"defd "A7"^cdec|"Gm"dcBA BAGF|"A7"EFGE ^CDEC|"Dm"D2A,2 D4`);
    const k = (m, s = 'polka') => under(m, accomp(m, s, { center: 48, low: 38, n: 1, v: 60 }), { max: 2, gap: 4 });
    return solo({ id: 'longa', title: 'Longa for a Fast Horse', composer: FR, opus: 'Original', bpm: 126, mood: 'lively' }, cat(...[a, a, b, a, c, c, a, b, b, a, c, divide(c, { unit: .25, min: .5 }), a, a, b, b, c, a, a].map((m, i) => k(m, i % 3 === 2 ? 'habanera' : 'polka'))));
  })(),
];

const chik = (m, every = 2, ps = [36, 43], v = 46) => { // drone strokes in the gaps of the melody
  const o = W.clone(m); for (let b = every / 2; b < m.len; b += every) if (!m.notes.some(n => Math.abs(n.b - b) < .1)) for (const p of ps) o.notes.push({ b, l: .5, p, v }); return W.finish(o);
};
S.sitar = [
  (() => { // Yaman: Sa = C, sharp fourth; the evening raga, slowly, then a pulse
    const p = x => tune('Clyd', '4/4', '1/8', x), al = p(`B,3 D E4|D2 E2 D2 C2|B,2 A,2 B,2 D2|C8|E3 ^F G4|F2 E2 D2 E2|D3 B, D2 C2|B,2 D2 C4|E2 F2 A4|G2 F2 E4|F2 A2 B2 A2|G3 F E4|D2 F2 E2 D2|E2 D2 B,2 D2|C8|z8`), jor = p(`EFGF EDED|B,DEF EDCB,|A,B,DB, DEFE|DEDB, C2C2|EFAF AGFE|FAGF EFED|B,DED FEDB,|DB,CB, C2C2`), hi = p(`FABA GFEF|AcBA GFED|EFGA BAGF|EDFE DB,C2`);
    return solo({ id: 'yaman', title: 'Raga Yaman — Alap and Jor', composer: 'Traditional raga', opus: 'Realisation written for this recital', bpm: 50, tempi: [[64, 88], [128, 108]], mood: 'calm', rit: 1 }, cat(chik(grace(al, x => x.l >= 1, { up: -1 }), 4), chik(jor, 2), chik(jor, 1), chik(hi, 1), chik(jor, 1), chik(hi, 1), chik(jor, 1)));
  })(),
  (() => { // Bhairavi gat in sixteen beats with tans
    const p = x => tune('Cphr', '4/4', '1/8', x), gat = p(`G2 G_A G2 F2|E2 F2 G2 z2|F2 FG F2 E2|D2 E2 C2 z2`), ant = p(`G2 A2 B2 c2|c2 d2 c2 z2|B2 cB A2 G2|F2 E2 D2 C2`), tan = p(`CDEF GFED|EFGA BAGF|GABc dcBA|GFED C2C2`), tan2 = p(`cBAG FEDC|dcBA GFED|cBcB AGAG|FEFE DCC2`);
    return solo({ id: 'bhairavi', title: 'Raga Bhairavi — Gat in Teental', composer: 'Traditional raga', opus: 'Realisation written for this recital', bpm: 144, tempi: [[96, 168], [160, 192]], mood: 'lively' }, cat(...[gat, gat, ant, gat, tan, gat, ant, tan2, gat, tan, tan2, gat, divide(gat, { unit: .5, min: 1 }), tan, tan2, gat].map((m, i) => chik(m, i > 9 ? 1 : 2))));
  })(),
  (() => { // dhun: a light tune in six
    const a = tune('Fpent', '6/8', '1/8', `C2D FED|F3 A2G|F2D FDC|D3 C3|C2D FED|F2A c2A|G2F DFG|F3 F3`.replace(/E/g, 'F')), b = tune('F', '6/8', '1/8', `A2c d2c|A3 c3|d2c AGF|G3 A3|c2A GAG|F2D C2D|FGA GFD|F3 F3`);
    return solo({ id: 'boat-dhun', title: 'Boatman’s Dhun', composer: FR, opus: 'Original, in the manner of a Bengali river song', bpm: 96, mood: 'lyrical' }, cat(...[a, b, a, divide(a, { unit: .25, min: .5, keep: 2 }), b, divide(b, { unit: .25, min: .5, keep: 2 }), a].map(m => chik(tr(m, 0), 1.5, [48, 53]))));
  })(),
];

S.shamisen = [
  (() => { const m = midi('JPM016-SedoNoDanbatake.mid'); return solo({ id: 'sedo-no-danbatake', title: 'Sedo no Danbatake', composer: 'Traditional (Japan)', opus: 'Shamisen song, Meiji-era print', bpm: 116, mood: 'lyrical' }, cat(tr(m, 2), tr(m, 2))); })(),
  (() => { const m = midi('JPM007-O-Edo-Nihonbashi.mid', { bar: 2 }); return solo({ id: 'nihonbashi', title: 'O-Edo Nihonbashi', composer: 'Traditional (Japan)', opus: 'Song of the Tōkaidō road', bpm: 60, mood: 'calm' }, cat(tr(m, 5), chik(tr(m, 5), 2, [50], 50), tr(m, 5))); })(),
  (() => { // Tsugaru manner: open strings drumming, a tune in the cracks, faster and faster
    const p = x => tune('Dm', '2/4', '1/16', x), a = p(`D2DD A2DD|G2AG D2DD|c2Ac G2DD|AGFG D2D2`), b = p(`d2dc A2AG|A2cA G2GF|G2AG F2DF|GFDC D2D2`), c = p(`DdDd DcDc|DADA DGDG|DADG DFDG|AGFD CDD2`), d = p(`dcAc dcAG|AGFG AGFD|FGAG FGFD|CDFG D2D2`);
    const s = m => under(m, W.finish({ ...W.clone(m), notes: Array.from({ length: m.len }, (_, i) => ({ b: i, l: .5, p: i % 2 ? 57 : 50, v: i % 2 ? 54 : 74 })) }), { gap: 2, max: 2 });
    return solo({ id: 'snow-hands', title: 'Snow on Both Hands', composer: FR, opus: 'Original, in the Tsugaru manner', bpm: 84, tempi: [[32, 104], [64, 120], [128, 132]], mood: 'dramatic' }, cat(...[a, a, b, b, a, c, c, b, d, d, a, c, b, d, c, a, d, c, a, a].map(m => s(m))));
  })(),
];

const KANGDING = tune('F', '2/4', '1/16', `"Dm"A2c2 d2dc|"F"d2c>A G4|"Dm"A2c2 d2dc|"Dm"d2 A6|"Dm"A2c2 d2dc|"F"d2cA "C"G4|"F"c2A2 GAGF|"Gm"G2 D6|"Dm"D4 "C"G6 c2|"Dm"A6 GF|"Dm"D8|"F"c2A2 GAGF|"Gm"G2 D6`);
const MOLIHUA = tune('C', '4/4', '1/8', `"C"E2 EG Acc A|G2 GA G4|"C"E2 EG Acc A|"C"G2 GA G4|"C"G2 G2 G2 EG|"Am"A2 A2 "C"G4|"C"E2 DE "G"G2 ED|"C"C2 CD C4|"Am"ED CE "G"D3 E|"C"G2 Ac G4|"G"D2 EG "Am"DE CA,|"G"G,4 "Am"A,2 C2|"G"D3 E "Am"CD CA,|"G"G,4 z4`);
S.pipa = [
  (() => { const t = tr(KANGDING, 0); return solo({ id: 'kangding', title: 'Kangding Love Song', composer: 'Traditional (Sichuan)', opus: 'Folk song', bpm: 66, mood: 'lyrical', work: 'kangding' }, cat(pick(t, 'arp2', { center: 57, low: 45 }), pick(tremolo(t, .125, .75), 'bass1', { low: 45 }, { max: 2 }), pick(divide(t, { unit: .25, min: .5 }), 'arp2', { center: 57, low: 45 }), pick(tremolo(t, .125, 1), 'arp2', { center: 57, low: 45 }))); })(),
  (() => { // a battle picture: drums on the low strings, wheels, a gallop
    const p = x => tune('Am', '2/4', '1/16', x), call = p(`A,8|A,4 A,4|A,2A,2 A,2A,2|A,A,A,A, A,A,A,A,`), th = p(`"Am"E4 E2D2|C2D2 E4|"G"G2E2 D2C2|"Am"A,8|"Am"A4 A2G2|E2G2 A4|"G"c2A2 G2E2|"D5"D8`), gal = p(`"Am"EAAA EGGG|EAAA cAAG|"G"DGGG DEEE|"Am"CDEG A2A2|"Am"EAAA cAcA|"G"dcAG "Am"E2E2|"G"GEDE GEDC|"Am"A,CDE A,2A,2`), end = p(`A2A2 e2e2|dcAG AGED|CDEG AcAG|EDCD A,4`);
    return solo({ id: 'horsemen', title: 'Horsemen at the River Pass', composer: FR, opus: 'Original, after the martial style of the pipa', bpm: 80, tempi: [[8, 88], [40, 138], [104, 100], [120, 150]], mood: 'dramatic' }, cat(call, tremolo(pick(th, 'bass1', { low: 45, v: 70 }, { max: 2 }), .125, 1), pick(th, 'polka', { center: 52, low: 45, n: 2 }), gal, pick(gal, 'bass2', { low: 45 }, { max: 2 }), gal, gal, tremolo(pick(th, 'bass1', { low: 45 }, { max: 2 }), .125, .5), pick(gal, 'bass2', { low: 45 }), end, end, tremolo(p(`A,8|[A,E]8`), .125, 1)));
  })(),
  (() => {
    const p = x => tune('G', '4/4', '1/8', x), a = p(`"G"D2 G2 A2 BA|"Em"G2 E2 "D"D4|"C"E2 GE "G"D2 B,D|"Am"E4 "D"D4|"G"D2 G2 A2 Bd|"Em"B2 AG "D"A4|"C"G2 EG "D"A2 GE|"G"G8`), b = p(`"G"d2 dB "Em"e2 dB|"D"A2 BA "G"G4|"C"E2 GA "G"B2 AG|"D"A4 D4|"G"d2 ed "Em"B2 AG|"C"E2 GE "D"D4|"C"E2 GA "D"BA GE|"G"G8`);
    return solo({ id: 'moon-boats', title: 'Moonlit Boats', composer: FR, opus: 'Original, in the lyric style', bpm: 72, mood: 'calm' }, cat(pick(a, 'arp4', { center: 57, low: 45 }), pick(tremolo(b, .125, 2), 'bass2', { low: 45 }, { max: 2 }), pick(divide(a, { unit: .5, min: 1 }), 'arp4', { center: 57, low: 45 }), pick(tremolo(a, .125, 2), 'bass2', { low: 45 }, { max: 2 })));
  })(),
];

const KOROBEINIKI = tune('Am', '4/4', '1/8', `|:"E"e3 ^g b2 ge|"Am"a3 c' e'2 d'c'|"E"b3 c' d'2 e'2|"Am"c'2 a2 a4:||:"Dm"f'3 g' a'2 g'f'|"Am"e'3 f' e'2 d'c'|"E"b3 c' d'2 e'2|"Am"c'2 a2 a4:|`);
S.balalaika = [
  (() => { const t = tr(KOROBEINIKI, -12), hi = mapN(t, n => ({ ...n, p: n.p })); void hi; const f = fit(t, 64, 91); return solo({ id: 'korobeiniki', title: 'Korobeiniki', composer: 'Traditional (Russia)', opus: 'The Pedlars, 1861', bpm: 116, tempi: [[64, 138], [96, 160], [128, 176]], mood: 'lively', work: 'korobeiniki' }, cat(...[0, 1, 2, 3, 4].map(i => pick(i % 2 ? tremolo(f, .25, 1) : f, i < 1 ? 'bass2' : 'strum', { center: 66, low: 64, n: 2, v: 58 }, { max: 3, gap: 2 })))); })(),
  (() => {
    const a = tune('Em', '3/4', '1/8', `"Em"B4 e2|e3 d B2|"Am"c4 A2|"Em"B6|"Am"A4 c2|"Em"B3 A G2|"B7"^F4 G2|"Em"E6|"Em"B4 e2|"G"g3 f d2|"C"e4 c2|"G"d6|"Am"c4 e2|"Em"d2 B2 G2|"B7"A2 ^F2 ^D2|"Em"E6`), b = tune('Em', '3/4', '1/8', `"G"g4 f2|"D"f3 e d2|"C"e4 d2|"G"B6|"Am"c4 e2|"Em"B3 A G2|"B7"^F2 A2 c2|"Em"B6|"G"g4 b2|"D"a3 g f2|"C"g4 e2|"G"d6|"Am"c2 e2 a2|"Em"g2 e2 B2|"B7"A2 ^F2 ^D2|"Em"E6`);
    return solo({ id: 'samovar', title: 'Samovar Waltz', composer: FR, opus: 'Original', bpm: 116, mood: 'lyrical' }, cat(...[a, a, b, a].map(m => tr(m, 3)).map((m, i) => pick(i % 2 ? tremolo(m, .25, 1.5) : m, 'waltz', { center: 67, low: 64, n: 2, v: 54 }, { max: 3, gap: 2 }))));
  })(),
  (() => {
    const p = x => tune('Dm', '2/4', '1/16', x), a = p(`"Dm"a2a2 a2gf|"A7"e2g2 g4|"A7"g2g2 g2fe|"Dm"d2f2 f4|"Dm"a2a2 "D7"abc'a|"Gm"b2g2 "C"g2ab|"F"c'2a2 "A7"g2e2|"Dm"d2d2 d4`), b = p(`"F"c'2c'2 c'bab|"C"c'2g2 g4|"Gm"b2b2 bagf|"A7"a2e2 e4|"F"f2a2 c'2a2|"Gm"bagf "A7"e2a2|"Dm"fefg "A7"agfe|"Dm"d2d2 d4`);
    return solo({ id: 'troika', title: 'Three Horses, One Sleigh', composer: FR, opus: 'Original', bpm: 126, mood: 'lively' }, cat(...[a, a, b, b, a, a, b, b, a, a].map((m, i) => pick(i > 3 ? divide(m, { unit: .25, min: .5 }) : m, 'polka', { center: 66, low: 64, n: 2, v: 58 }, { max: 3, gap: 2 }))));
  })(),
];

// ---- Zithers and the kora -----------------------------------------------------------
const strings = (m, n) => { const c = new Map(); for (const x of m.notes) c.set(x.p, (c.get(x.p) || 0) + 1); return [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(e => e[0]).sort((a, b) => a - b); };
const zither = (n, o, m) => solo({ ...o, tuning: strings(m, n) }, m);
S.koto = [
  zither(13, { id: 'kurokami', title: 'Kurokami (Black Hair)', composer: 'Traditional (Japan)', opus: 'Jiuta, late 18th century', bpm: 92, mood: 'calm', work: 'kurokami' }, midi('JPM040-Kuro-Kami.mid')),
  (() => { const m = midi('JPM096-Echigo-Jishi-hiragana.mid'); return zither(13, { id: 'echigo-jishi', title: 'Echigo-jishi', composer: 'Traditional (Japan)', opus: 'The lion dancers of Echigo', bpm: 96, mood: 'lively', work: 'echigo' }, cat(m, layer(m, mapN(m, n => n.l >= 1 && Math.abs(n.b % 2) < .01 ? { ...n, p: W.step(n.p, -5, W.scaleOf(m)), v: 60 } : null)))); })(),
  (() => { // hirajoshi on D: slow, then a brook of quavers
    const p = x => tune('Bb', '4/4', '1/8', x), a = p(`D2 G2 A4|B2 AG A4|d3 _e d2 BA|G2 A2 D4|D2 _E2 G4|A2 BA G4|_E2 D2 B,2 A,2|D8`), run = p(`DGAB dBAG|A_EDB, A,B,D_E|GABd _edBA|GA_ED A,2D2|dBAG _EGAB|A_EGD _EB,DA,|G,A,B,D _EGAB|d_edB A2D2`);
    const oct = m => layer(m, mapN(m, n => Math.abs(n.b % 4) < .01 && n.p > 62 ? { ...n, p: n.p - 12, v: 62 } : null));
    return zither(13, { id: 'frost-bridge', title: 'Frost on the Bridge', composer: FR, opus: 'Original, in hirajōshi', bpm: 60, tempi: [[32, 112], [96, 126], [128, 66]], mood: 'dramatic' }, cat(oct(grace(a, (n, i) => n.l >= 2)), run, oct(run), run, oct(a)));
  })(),
];
const roll = (from, to, pcs, l) => { const n = []; let p = from; while (p <= to) { n.push(p); p = W.step(p, 1, pcs); } return n.map((q, i) => ({ b: i * l, l: l * 2, p: q, v: 46 + 18 * i / n.length })); };
const sweep = (m, at, from, to, l = .125) => { const o = W.clone(m), pcs = W.scaleOf(m); for (const b of at) { const r = roll(from, to, pcs, l), d = r.length * l; for (const x of r) o.notes.push({ ...x, b: Math.max(0, b - d) + x.b }); } return W.finish(o); };
S.guzheng = [
  (() => { const p = x => tune('G', '4/4', '1/8', x), t = cat(p(`"G"d4 B2 A2|"Em"G2 A2 B4|"C"e2 d2 "G"B2 d2|"D"A8|"Em"B2 d2 e2 g2|"G"d2 B2 A2 G2|"Am"E2 G2 "D"A2 B2|"G"G8`), p(`"C"e4 g2 e2|"G"d2 e2 d4|"Em"B2 A2 G2 E2|"D"D8|"G"G2 A2 B2 d2|"C"e2 g2 e2 d2|"D"B2 A2 "Em"G2 E2|"G"G8`)), t2 = t; return zither(21, { id: 'nine-bridges', title: 'Snow on Nine Bridges', composer: FR, opus: 'Original', bpm: 72, mood: 'lyrical' }, cat(sweep(pick(t2, 'arp4', { center: 59, low: 38 }), [16, 32], 50, 74), sweep(pick(divide(t2, { unit: .5, min: 1 }), 'arp4', { center: 57, low: 38 }), [16, 32], 50, 74), sweep(pick(tremolo(t2, .125, 2), 'arp4', { center: 59, low: 38 }), [16, 32], 50, 76))); })(),
  (() => {
    const p = x => tune('D', '4/4', '1/8', x), a = p(`"D"A4 B2 d2|"Bm"B2 AF "A"E4|"G"D2 EF "D"A2 FA|"Em"B4 "A"A4|"D"d4 e2 fe|"Bm"d2 BA "G"B4|"D"A2 FE "A"D2 EF|"D"D8`), b = p(`"D"fefd ABdf|"Bm"edBd "D"A4|"G"BABd "D"AFED|"A"EFAF E4|"D"fefa "Bm"fedB|"G"dBAB "D"d4|"Em"edBA "A"FAFE|"D"D8`);
    return zither(21, { id: 'lantern-river', title: 'Lanterns on the River', composer: FR, opus: 'Original', bpm: 76, tempi: [[64, 112], [128, 80]], mood: 'calm' }, cat(sweep(pick(tr(a, 0), 'arp4', { center: 55, low: 38 }), [16], 50, 76), sweep(pick(tremolo(a, .125, 2), 'arp4', { center: 55, low: 38 }), [16], 50, 76), pick(b, 'arp2', { center: 54, low: 38 }), sweep(pick(b, 'arp2', { center: 57, low: 38 }), [16, 32], 50, 78), sweep(pick(a, 'arp4', { center: 55, low: 38 }), [16], 45, 78)));
  })(),
  (() => { // a storm: running sixteenths against a pentatonic call
    const p = x => tune('G', '2/4', '1/16', x), a = p(`"G"d2BA GABd|"Em"edBA G2E2|"C"EGAG EDEG|"D"A2D2 A4|"G"dBAG "Em"BAGE|"C"GEDE "G"GABd|"Am"edBd "D"AGAB|"G"G2D2 G4`), b = p(`"Em"e2e2 geBe|dBAB e4|"C"e2d2 BABG|"D"A2A2 dBA2|"Em"gede BdAB|"G"GBAG "C"EGDE|"G"GABd "D"edBA|"G"G2D2 G4`);
    return zither(21, { id: 'spring-storm', title: 'Spring Storm', composer: FR, opus: 'Original', bpm: 108, tempi: [[48, 126]], mood: 'lively' }, cat(...[a, b, a, b, b, a, b, a, b, a].map((m, i) => sweep(pick(m, i % 2 ? 'arp2' : 'polka', { center: 52, low: 38, n: 2 }), i % 2 ? [8] : [16], 50, 79))));
  })(),
];

const ARIRANG = tune('F', '9/8', '1/8', `"F"C3 C2D (3CDC|"F"F3 F2G F2G|"F"A3 GAG F2D|"Dm"C3 C2D CDC|"F"F3 F2G F2G|"F"A2G F2D "C"C2D|"Bb"F3 F2G "F"F3|F6 z3|"F"c3 c3 c3|"F"c3 A3 "C"G3|"F"A3 G2A F2D|"Dm"C3 C2D CDC|"F"F3 F2G F2G|"F"A2G F2D "C"C2D|"Bb"F3 F2G "F"F3|F6 z3`.replace('(3CDC', 'C2D'));
S.gayageum = [
  (() => { const t = tr(ARIRANG, 0), low = m => layer(m, mapN(m, n => Math.abs(n.b % 4.5) < .01 && n.p > 60 ? { ...n, p: n.p - 12, l: 3, v: 64 } : null)); return zither(12, { id: 'arirang', title: 'Arirang', composer: 'Traditional (Korea)', opus: 'Folk song', bpm: 108, mood: 'lyrical', work: 'arirang' }, cat(low(t), low(divide(t, { unit: .5, min: 1.5, keep: 3 })), low(grace(t, n => n.l >= 1.5)))); })(),
  (() => { // a small sanjo: each part faster than the last
    const p = (M, x) => tune('Gm', M, '1/8', x), j = p('9/8', `G,3 D3 D2F|G3 F2D C3|D2F GFD C2D|G,3 G,3 z3|D3 G3 G2B|c3 B2G F3|G2F D2C D2C|G,3 G,3 z3`), jm = p('6/8', `G2F D2C|D2F G3|B2c B2G|F2D C3|D2F G2B|cBG F2D|C2D FDC|G,3 G,3`), h = p('2/4', `GGFD|CDFG|BcBG|FDCD|GBcB|GFDC|DFDC|G,2G,2`), hw = tune('Gm', '2/4', '1/16', `GFDF GFDC|DCDF GBGF|cBGB cBGF|DFDC G,2G,2`);
    const low = (m, e) => layer(m, mapN(m, n => Math.abs(n.b % e) < .01 && n.p > 60 ? { ...n, p: n.p - 12, l: 1, v: 60 } : null));
    const all = cat(low(j, 4.5), low(jm, 3), low(divide(jm, { unit: .5, min: 1, keep: 4 }), 3), ...[h, h, h].map(m => low(m, 2)), ...Array(6).fill(low(hw, 2)));
    return zither(12, { id: 'sanjo', title: 'Little Sanjo', composer: FR, opus: 'Original, from slow jinyang to racing hwimori', bpm: 58, tempi: [[36, 84], [84, 126], [132, 150]], mood: 'dramatic' }, { ...all, bar: 3, M: [6, 8] });
  })(),
  (() => { const a = tune('F', '6/8', '1/8', `"F"c3 A2c|d3 c3|"Dm"A2G F2D|"C"C3 D3|"F"F2G A2c|"Dm"d2c A3|"C"G2F D2C|"F"F6`), b = tune('F', '6/8', '1/8', `"Bb"d2d c2A|"F"c3 A3|"Dm"d2c A2G|"C"F2G A3|"F"c2A G2F|"Dm"D2F "C"G3|"Dm"A2G F2D|"F"F6`), low = m => layer(m, mapN(m, n => Math.abs(n.b % 3) < .01 && n.p > 64 ? { ...n, p: n.p - 12, l: 2, v: 60 } : null)); return zither(12, { id: 'crane-field', title: 'Cranes in the Rice Field', composer: FR, opus: 'Original', bpm: 100, mood: 'calm' }, cat(...[a, b, a, divide(b, { unit: .5, min: 1, keep: 3 }), a].map(low))); })(),
];

// Kora: thumbs hold the kumbengo (ground), the first fingers break away in birimintingo (runs).
const kora = (ground, tunes, times) => { const len = ground.len, g = mapN(ground, n => ({ ...n, v: (n.v ?? 70) - 8 })); return cat(...tunes.map((t, i) => { const m = t ? layer(rep(g, Math.ceil(t.len / len)), t) : rep(g, times || 2); return m; })); };
S.kora = [
  (() => {
    const p = x => tune('F', '4/4', '1/8', x), g = p(`F,2 C2 F,C A,C|B,,2 D2 F,D B,D|C,2 C2 G,C B,C|F,2 C2 A,C F,C`.replace('B,,2', 'B,2').replace('C,2', 'C2')), a = p(`c4 A2 F2|d2 c2 B4|G2 B2 d2 c2|A4 z4`), b = p(`f3 e dcAc|d3 c BAFA|gfed cBGB|AGFA c4`), c = p(`fedc AcdA|dcBA FGBF|edcB GBcG|cAFA c2f2`);
    return solo({ id: 'river-morning', title: 'Morning on the Gambia River', composer: FR, opus: 'Original, on a repeating kumbengo', bpm: 96, mood: 'lyrical' }, kora(g, [null, a, a, b, null, c, c, a, b, c, null]));
  })(),
  (() => {
    const p = x => tune('F', '6/8', '1/8', x), g = p(`F,2A, CFC|B,2D FDB,|C2E GEC|F,2C A,CF`), a = p(`A2c f2c|d2B F3|e2c G2B|A3 c3`), b = p(`fga gfe|dcB dBF|gfe cBG|FGA c2f`), c = p(`acf acf|bfd bfd|geb geB|fcA F3`);
    return solo({ id: 'wedding-road', title: 'The Wedding Road', composer: FR, opus: 'Original', bpm: 126, mood: 'lively' }, kora(g, [null, a, a, b, b, null, c, b, a, c, b, null, a, b]));
  })(),
  (() => {
    const p = x => tune('F', '4/4', '1/8', x), g = p(`D2 A,2 F2 A2|C2 G,2 E2 G2|B,2 F2 D2 B2|A,2 E2 C2 G2`), a = p(`d6 c2|c4 G4|f3 e d4|e2 c2 A4`), b = p(`f3 e dcAG|e3 d cBG2|d3 c BAF2|GABc A4`);
    return solo({ id: 'praise', title: 'Praise for a Quiet Man', composer: FR, opus: 'Original, in the manner of a griot’s praise song', bpm: 66, mood: 'calm' }, kora(g, [null, a, b, a, b, null]));
  })(),
];

// ---- Bowed ------------------------------------------------------------------------
S.gamba = [
  solo({ id: 'faronell', title: 'Faronell’s Division on a Ground (La Folia)', composer: 'Michel Farinel', opus: 'The Division Violin (1684)', bpm: 100, mood: 'dramatic' }, tr(midi('faronell.mid'), -12)),
  solo({ id: 'simon', title: 'Old Simon the King', composer: 'Anonymous (England)', opus: 'The Division Violin (1684)', bpm: 184, mood: 'lively' }, tr(midi('simon-the-king.mid'), -12)),
  (() => { const m = midi('kuhnel-6-3.mid'), a = only(m, 0), b = mapN(only(m, 1), n => ({ ...n, v: 62 })); return solo({ id: 'kuhnel', title: 'Sonata No. 6 — Slow movement', composer: 'August Kühnel', opus: 'Sonate ô partite (1698)', bpm: 96, mood: 'calm', free: .08 }, tr(under(a, b, { gap: 2, max: 2 }), -5)); })(),
];

const XIAOBAICAI = tune('Dm', '4/4', '1/4', `"Dm"A G G F|A G F D|"Bb"D G F D|"Am"C A, C D|"Dm"A3/2 G/ F G|A c A2|"Gm"G/F/ D "Am"F/D/ C|"Dm"D4`.replace(/\|A G F D/, '|A A/G/ F D'));
S.erhu = [
  (() => { const p = x => tune('G', '4/4', '1/8', x), a = p(`D4 E2 G2|B3 A G4|A3 B d2 BA|G2 E2 D4|D4 E2 GA|B2 d2 e4|d3 B A2 GA|G8`), b = p(`g4 e2 d2|e3 g d4|B2 d2 e2 dB|A6 z2|B3 d e2 g2|d2 BA G2 E2|D2 E2 G2 A2|G8`); return solo({ id: 'moon-spring', title: 'Lamp by the Second Bridge', composer: FR, opus: 'Original, slow song', bpm: 58, mood: 'calm', free: .1 }, cat(grace(tr(a, 0), n => n.l >= 1.5), grace(b, n => n.l >= 1.5), divide(a, { unit: .5, min: 1.5, keep: 2 }), grace(b, n => n.l >= 1.5), grace(a, n => n.l >= 1.5))); })(),
  (() => { const p = x => tune('F', '2/4', '1/16', x), a = p(`c2cd c2A2|F2FG F2D2|FGAc d2cA|G4 c4|c2cd c2A2|f2fd c2A2|GAcA GFDC|F4 F4`), b = p(`FFFF AAAA|cccc AAAA|dddd cccA|GGGG GAcA|ffff dddd|cccc AAAA|GAGF DFGA|F4 F4`), n = p(`f4- fdcd|f4 c4|d4- dcAc|d4 A4|c2A2 G2F2|D2F2 G2A2|cdcA GAGF|F8`); return solo({ id: 'grassland', title: 'Horses Let Loose', composer: FR, opus: 'Original', bpm: 138, mood: 'lively' }, cat(a, b, a, n, b, b, n, a, divide(a, { unit: .25, min: .5 }), b, n, b, a)); })(),
  solo({ id: 'kangding-erhu', title: 'Kangding Love Song', composer: 'Traditional (Sichuan)', opus: 'Folk song', bpm: 60, mood: 'lyrical', work: 'kangding' }, cat(grace(KANGDING, n => n.l >= .75), tr(KANGDING, 7), divide(KANGDING, { unit: .25, min: .75, keep: 2 }), grace(KANGDING, n => n.l >= .75))),
];

const LARGO = tune('Db', '4/4', '1/8', `F3 A A4|F3 E D4|E3 F A3 F|E8|F3 A A4|F3 E D4|E2 F2 E3 D|D8|B3 d d4|c2 A2 B4|B2 d2 c2 A2|B8|B3 d d4|c2 A2 B4|B2 d2 c2 A2|B8|F3 A A4|F3 E D4|E3 F A3 F|E8|F3 A A4|d3 e f4|e3 d e2 B2|d8`);
const KHUUR = [
  (() => { const p = x => tune('Bbpent', '4/4', '1/8', x), a = p(`F4 G2 B2|c6 B2|c2 dc B2 G2|F8|G4 B2 c2|d4 cB G2|F2 G2 B2 GF|B,8`), b = p(`d6 cd|f4 d4|c3 d cB G2|F8|G2 B2 c2 d2|f2 dc B2 G2|F3 G B2 G2|B8`); return solo({ id: 'long-song', title: 'Song of the Wide Sky', composer: FR, opus: 'Original, after the Mongolian long song', bpm: 56, mood: 'calm', free: .14 }, cat(...[a, b, a, b].map((m, i) => tr(grace(m, n => n.l >= 1, { d: .12 }), 0)))); })(),
  (() => { // a canter: open string against the tune
    const p = x => tune('F', '2/4', '1/16', x), a = p(`FCFG AFAc|d2cA G2F2|FCFG AGFD|C2F2 G4|FCFG AFAc|dcAG A2c2|GAGF DCDG|F2C2 F4`), b = p(`f2ff dcAc|d2dd cAGA|c2cc AGFG|A2AA G4|f2dc A2cA|GAGF DFGA|cAGF GFDC|F2C2 F4`), c = p(`FFCF FFCF|GGCG AACA|ccFc ddFd|ccAA G4`);
    return solo({ id: 'canter', title: 'The Brown Horse Canters', composer: FR, opus: 'Original, in the tatlaga manner', bpm: 132, mood: 'lively' }, cat(...[c, a, a, b, c, a, b, b, a, c, c, a, b, a]));
  })(),
];
S.morinkhuur = [KHUUR[0], KHUUR[1], solo({ id: 'largo', title: 'Largo, from the New World Symphony', composer: 'Antonín Dvořák', opus: 'Symphony No. 9 — theme', bpm: 54, mood: 'lyrical', free: .08 }, tr(cat(LARGO, cut(LARGO, 64, 96)), 0))];
// The largo is written an octave above the staff of a low fiddle; its B section already lies high.

// ---- Keyboards --------------------------------------------------------------------------
const hands = (m, r = [0], l = [1], p = []) => mapN(m, n => ({ ...n, voice: r.includes(n.tr) ? 1 : l.includes(n.tr) ? 2 : p.includes(n.tr) ? 3 : 1, v: r.includes(n.tr) ? 82 : 72 }));
S.harpsichord = [
  solo({ id: 'tendres-plaintes', title: 'Les Tendres Plaintes', composer: 'Jean-Philippe Rameau', opus: 'Pièces de clavecin (1724)', bpm: 80, mood: 'calm' }, hands(midi('plaintes.mid'))),
  solo({ id: 'scythes', title: 'La Marche des Scythes', composer: 'Joseph-Nicolas-Pancrace Royer', opus: 'Premier livre de pièces de clavecin (1746)', bpm: 176, mood: 'dramatic' }, hands(midi('royer-scythes.mid'))),
  solo({ id: 'k491', title: 'Sonata in D major, K. 491', composer: 'Domenico Scarlatti', opus: 'Allegro', bpm: 108, mood: 'lively' }, hands(midi('scarlatti-k491.mid'))),
];
S.organ = [
  solo({ id: 'bwv565', title: 'Toccata and Fugue in D minor, BWV 565', composer: 'Johann Sebastian Bach', opus: 'For the organ', bpm: 72, mood: 'dramatic', work: 'bwv565' }, hands(fit(midi('ToccataFugue.mid'), 36, 96), [0], [1], [2])),
  solo({ id: 'widor-adagio', title: 'Adagio, from Symphony No. 5', composer: 'Charles-Marie Widor', opus: 'Op. 42 No. 1', bpm: 50, mood: 'calm' }, (() => { const m = midi('5-adagio.mid'); return hands(m, [1], [2], [0]); })()),
  solo({ id: 'gigout-toccata', title: 'Toccata in B minor', composer: 'Eugène Gigout', opus: 'Dix pièces pour orgue', bpm: 118, mood: 'lively' }, (() => { const m = midi('Toccata.mid', { tracks: [3, 1, 5, 7] }); return hands(fit(m, 36, 96), [0, 1], [2], [3]); })()),
];
const SHCHEDRYK = (() => {
  const c = `B2AB G2`, A = `|${c}`, p = x => tune('Gm', '3/4', '1/8', x), sop = p(`B2AB G2${A.repeat(15)}|d2cd B2|d2cd B2|d2cd B2|d2cd B2|g2gg f_e|d2dd cB|c2cc dc|G2GG G2|D=E^FGAB|cd c2 B2|D=E^FGAB|cd c2 B2${A.repeat(4)}`), alt = tr(p(`z6|z6|z6|z6|G6|F6|_E6|D6|G6|F6|_E6|D6|G2GG G2|G2GG G2|G2GG G2|G2GG G2|B2AB G2|B2AB G2|B2AB G2|B2AB G2|G2GG G2|G2GG G2|G2GG G2|G2GG G2|D6|=E2^F2G2|D6|=E2^F2G2|D6|C6|F6|_E6`), 0);
  return { sop, alt };
})();
S.celesta = [
  solo({ id: 'old-french', title: 'Old French Song', composer: 'Pyotr Ilyich Tchaikovsky', opus: 'Album for the Young, Op. 39 No. 16', bpm: 66, mood: 'lyrical' }, (() => { const m = hands(fit(tr(midi('16OldFrenchSong.mid'), 12), 60, 108)); return cat(m, m); })()),
  solo({ id: 'shchedryk', title: 'Shchedryk (Carol of the Bells)', composer: 'Mykola Leontovych', opus: 'Ukrainian New Year’s song, 1916', bpm: 168, mood: 'lively' }, (() => { const { sop, alt } = SHCHEDRYK, one = layer(voice(tr(sop, 12), 1), voice(loud(alt, -14), 2)), two = layer(voice(mapN(sop, n => ({ ...n, p: n.p + 24 })), 1), voice(loud(tr(alt, 12), -10), 2), voice(loud(mapN(sop, n => Math.abs(n.b % 3) < .01 ? { ...n, l: 2 } : null), -10), 2)); return cat(one, two, one, tune('Gm', '3/4', '1/8', `[G,G]6-|[G,G]6-|[G,G]6`.replace(/G,/g, 'B'))); })()),
  solo({ id: 'gymnopedie-2', title: 'Gymnopédie No. 2', composer: 'Erik Satie', opus: 'Lent et triste', bpm: 72, mood: 'calm' }, hands(fit(tr(midi('gymnopedie_2.mid'), 12), 60, 108))),
];
const squeeze = m => mapN(hands(m), n => n.voice === 1 ? { ...n, p: W.fold(n.p, 53, 89) } : { ...n, p: W.fold(n.p, 36, 56), v: 62 }); // the bass buttons sound within one low octave and a half
S.accordion = [
  solo({ id: 'bethena', title: 'Bethena', composer: 'Scott Joplin', opus: 'A Concert Waltz (1905)', bpm: 150, mood: 'lyrical' }, squeeze(fit(midi('bethena.mid'), 27, 89))),
  solo({ id: 'thunder', title: 'Thunder and Lightning', composer: 'Johann Strauss II', opus: 'Unter Donner und Blitz, Polka schnell, Op. 324', bpm: 152, mood: 'lively' }, squeeze(fit(midi('blitz.mid'), 31, 89))),
  solo({ id: 'sa-taille', title: 'Sa taille', composer: 'Erik Satie', opus: 'Trois valses distinguées du précieux dégoûté', bpm: 138, mood: 'calm' }, squeeze(fit(midi('Sa_Taille.mid'), 24, 89))),
];

// ---- Winds ------------------------------------------------------------------------------
const QUANTZ = ['', '-1', '-2', '-3', '-4', '-5', '-7', '-8', '-9', '-10'].map(i => { const m = midi('quantz-minuetto' + i + '.mid'); return { ...m, len: 72 }; });
S.piccolo = [
  solo({ id: 'quantz-variations', title: 'Minuetto with Variations', composer: 'Johann Joachim Quantz', opus: 'Solfeggi and studies for the flute', bpm: 138, mood: 'calm' }, tr(cat(...QUANTZ.slice(0, 7), QUANTZ[0]), 12)),
  (() => { const y = tune('D', '2/4', '1/8', `|:d2 ef|df ec|d2 ef|d2 c2|d2 ef|gf ed|cA Bc|d2 d2:||:d2 BG|Bd =c2|A>B AG|FG A2|d2 BG|Bd =c2|AB cA|d2 d2:|`), g = pickup(tune('G', '2/4', '1/8', `g/f/|ed BG|AG E>F|GG GB|d2 Bg/f/|ed BG|AG E>G|FA DE/F/|G2 Gg/f/|ed BG|AG E>F|GG GB|d2 Bg/f/|ed BG|AG E>G|FA DE/F/|G2 Gd|Bd ef|gd BG/G/|Bd ef|g2 fg/f/|ed BG|A/B/A/G/ E>G|FA DE/F/|G2 Gd|Bd ef|gd BG/G/|Bd ef|g2 fg/f/|ed BG|A/B/A/G/ E>G|FA DE/F/|G2 G`), 1); return solo({ id: 'fife-set', title: 'Yankee Doodle and The Girl I Left Behind Me', composer: 'Traditional (fife tunes)', opus: 'From early American fife books', bpm: 116, mood: 'lively' }, tr(cat(y, divide(y, { unit: .25, min: .5, keep: 2 }), g, divide(g, { unit: .25, min: .5, keep: 3 }), y), 12)); })(),
  solo({ id: 'water-of-tyne', title: 'The Water of Tyne', composer: 'Traditional (Northumbria)', opus: 'Folk song', bpm: 46, mood: 'lyrical', free: .06 }, (() => { const m = mono(midi('wateroftyne.mid', { tracks: [1] })), u = tr(m, 12); return cat(u, grace(u, n => n.l >= .5), divide(u, { unit: .25, min: .5, keep: 2 }), u); })()),
];
S.recorder = [
  solo({ id: 'marcello-ciaccona', title: 'Ciaccona in F', composer: 'Benedetto Marcello', opus: 'Sonata Op. 2 No. 12', bpm: 144, mood: 'dramatic' }, fit(mono(midi('Ciaccona.mid', { tracks: [1] })), 65, 91)),
  solo({ id: 'hwv369-larghetto', title: 'Sonata in F, HWV 369 — Larghetto', composer: 'George Frideric Handel', opus: 'Op. 1 No. 11', bpm: 76, mood: 'calm' }, mono(midi('hwv369-1.mid', { tracks: [1] }))),
  solo({ id: 'hwv365-allegro', title: 'Sonata in C, HWV 365 — Allegro', composer: 'George Frideric Handel', opus: 'Op. 1 No. 7', bpm: 132, mood: 'lively' }, mono(midi('hwv365-2.mid', { tracks: [1] }))),
];
const SWALLOW = tune('Amix', '4/4', '1/8', `|:e2 (3cBA eAcA|cdef gedB|G2BG dGBG|cdef g2fg|e2 (3cBA eAcA|cdef g2fg|afge dB^GB|AcBG A4:||:eaag abag|e^def gedB|G2BG dGBG|cdef g2f^g|eaag abag|e^def g2f^g|afge dB^GB|AcBG A4:|`), MUNSTER = tune('Ador', '4/4', '1/8', `|:c2Ac B2GB|AGEF GEDG|EAAB cBcd|eaaf gfed|c2Ac B2GB|AGEF GEDG|EAAB cded|cABG A4:||:eaab ageg|agbg agef|g^fga gfef|gea^f gfed|eaab ageg|agbg ageg|g2ge a2ag|b2ba gfed:|`);
const reel = m => grace(m, (n, i) => n.l >= .99 && n.b % 2 < .01, { d: .08 });
const IRWIN = tune('D', '6/8', '1/8', `|:"D"d2c "G"Bcd|"D"A2G "Bm"FED|"G"G2E FGA|"A7"C2D E2c|"D"d2c "G"Bcd|"D"A2G "Bm"FED|"G"G2E FGA|"A7"D2C "D"D3:||:"D"d>ed d2d|"A7"e2e ecA|"D"A<ff "G"e2d|"G"dcB "A7"ABc|"D"d2c "G"Bcd|"D"A2G "Bm"FED|"G"G2E FGA|"A7"D2C "D"D3:|`);
S.tinwhistle = [
  solo({ id: 'swallows-tail', title: 'The Swallow’s Tail and The Star of Munster', composer: 'Traditional (Ireland)', opus: 'Reels, O’Neill’s Nos. 1268 and 1218', bpm: 196, mood: 'lively' }, cat(...[SWALLOW, SWALLOW, MUNSTER, MUNSTER].map(m => reel(fit(tr(m, 12), 74, 98))))),
  (() => { const a = tune('D', '3/4', '1/8', `A2B2 dB|d2e2f2|F2A2 ed|B4 dB|A2B2 dB|d2e2f2|F2A2 Bd|d4 df|g2f2 fe|f2a2 fe|d2e2 dB|A4 f2|a2 fedB|de f4|F2A2 Bd|d6`); return solo({ id: 'eileen-aroon', title: 'Eileen Aroon', composer: 'Traditional (Ireland)', opus: 'Slow air, O’Neill’s No. 392', bpm: 66, mood: 'lyrical', free: .12 }, cat(...[a, a].map((m, i) => grace(fit(tr(m, 12), 74, 98), (n, j) => n.l >= 1 && (j + i) % 2 === 0)), grace(fit(tr(divide(a, { unit: .5, min: 1.5, keep: 3 }), 12), 74, 98), n => n.l >= 2))); })(),
  solo({ id: 'carolans-concerto', title: 'O’Carolan’s Concerto', composer: 'Turlough O’Carolan', opus: 'O’Neill’s Music of Ireland, No. 633', bpm: 104, mood: 'lively' }, (() => { const m = tune('D', '2/4', '1/16', `|:d2dd d2cB|ABGA F2A2|E2A2 D2A2|Bcde dcBA|d2a2 fgaf|efge fgaf|gabg fdfa|gfed dcBA|BdBd gBgB|AdAd fAfA|GBGB efed|c2Bc A3G|FGAF EFGE|FGAF GABG|A2d2 fedc|d8:||:d2b2 agfe|d2a2 c2a2|B2gB ABcd|ecBA d2df|edcB caaa|Bggg Afff|edcB caaa|Bggg bgbg|afaf edcB|cABG AFGE|DAFA DAFA|GEBE GEBE|FAdc BAGF|EFGA Bcde|A2d2 fedc|d8:|`); return cat(...[m, m].map(x => fit(x, 74, 98))); })()),
];
S.shakuhachi = [
  solo({ id: 'kappore', title: 'Kappore', composer: 'Traditional (Japan)', opus: 'Song of the Sumiyoshi dancers', bpm: 100, mood: 'lively' }, (() => { const m = mono(midi('JPM024-Kappore.mid')); return cat(m, grace(m, n => n.l >= 1)); })()),
  (() => { const m = tune('Dm', '4/4', '1/8', `A4 A2 G2|A2 AG E4|B2 BB d2 BA|BA GG A4|B2 B3 d BA|BA GG A4|F3 F A2 FE|FE DD E4|F F2 F AA FE|FE DD E4|BB BB dd BA|BA GG A4|FF FF AF AE|FE DD E4|z A AA AA AG|AA AG DD E2|z D EF GA BA|B2 D2 ED B,2|A2 AG A4`); return solo({ id: 'toryanse', title: 'Tōryanse', composer: 'Traditional (Japan)', opus: 'Children’s song', bpm: 84, mood: 'lyrical', free: .06 }, cat(fit(tr(m, 5), 62, 93), grace(fit(tr(m, 5), 62, 93), n => n.l >= 1.5, { up: -1 }))); })(),
  (() => { const m = tune('Bb', '4/4', '1/8', `D8-|D4 _E2 D2|z2 G6|A3 _B A4|z2 d6-|d3 _e d2 A2|G3 A G2 _E2|D8|z4 G4|A2 _B2 d4|_e2 d_B A4|z2 _B2 A2 G2|A8|z2 g6-|g2 _e2 d4|_e3 d _B2 A2|z2 d4 _B2|A2 G2 _E4|z2 G2 _E2 D2|D8-|D8|z8`); return solo({ id: 'mist', title: 'Mountain in Mist', composer: FR, opus: 'Original, in the spirit of honkyoku', bpm: 44, mood: 'calm', free: .2 }, grace(m, (n, i) => n.l >= 2 && i % 2 === 0, { d: .16, up: -1 })); })(),
];
S.bansuri = [
  (() => { const p = x => tune('D', '4/4', '1/8', x), a = p(`D8|D2 E2 F4|E3 F E2 D2|B,4 D4|A,2 B,2 D4|E2 D2 F4|E2 D2 B,2 D2|D8|F4 A4|B2 A2 F4|A3 B A2 F2|E2 F2 D4|A2 B2 d4|B2 d2 A4|B2 A2 F2 E2|D8`), b = p(`d6 ed|B2 d2 A4|A2 Bd e2 dB|d8|f4 e2 d2|B2 dB A4|F2 A2 B2 AF|E2 F2 D4`); return solo({ id: 'bhupali', title: 'Raga Bhupali — Alap', composer: 'Traditional raga', opus: 'Realisation written for this recital', bpm: 52, mood: 'calm', free: .16 }, cat(grace(a, n => n.l >= 1.5, { d: .14, up: -1 }), grace(b, n => n.l >= 1.5, { d: .14 }), cut(a, 0, 32))); })(),
  (() => { const p = x => tune('D', '4/4', '1/8', x), a = p(`"D"D2 E2 FAA2|B2AF A4|d2BA B2AF|E2F2 E4|D2E2 FAAB|d2BA B4|A2FE FAFE|D4 D4`), b = p(`A2B2 d2d2|e2dB d4|f2ed e2dB|A2B2 A4|d2BA BAFE|F2AB d4|BAFE FEDB,|D4 D4`), t = p(`DEFA BAFE|FABd edBA|Bded BAFA|BAFE D2D2`); return solo({ id: 'cowherd', title: 'The Cowherd’s Noon', composer: FR, opus: 'Original dhun', bpm: 144, mood: 'lively' }, cat(...[a, a, b, a, t, t, b, divide(a, { unit: .5, min: 1 }), t, b, t, a].map(m => grace(m, n => n.l >= 1.9)))); })(),
  (() => { const p = x => tune('Fpent', '6/8', '1/8', x.replace(/E/g, 'D')), a = p(`F3 G2A|c3 A2G|F2G A2G|F6|D2F G2A|c2d c2A|G2A G2F|F6`), b = p(`c3 d2c|f3 d2c|A2c d2c|A6|G2A c2A|G2F D2C|D2F G2A|F6`); return solo({ id: 'river-lullaby', title: 'Lullaby for the Ferry', composer: FR, opus: 'Original', bpm: 84, mood: 'lyrical' }, cat(...[a, b, a, divide(b, { unit: .5, min: 1, keep: 3 }), a].map(m => grace(m, n => n.l >= 1.5, { up: -1 })))); })(),
];
S.dizi = [
  solo({ id: 'molihua-dizi', title: 'Mo Li Hua (Jasmine Flower)', composer: 'Traditional (Jiangsu)', opus: 'Folk song', bpm: 76, mood: 'lyrical', work: 'molihua' }, (() => { const t = tr(MOLIHUA, 14); return cat(grace(fit(t, 69, 95), n => n.l >= 1), fit(divide(t, { unit: .5, min: 1 }), 69, 95), grace(fit(t, 69, 95), n => n.l >= 1.5)); })()),
  (() => { const p = x => tune('D', '2/4', '1/16', x), a = p(`d2dB A2AB|d2ed B4|A2AF E2EF|A2BA F4|d2dB ABde|f2ed B2dB|ABAF EFAF|D4 D4`), b = p(`f2ff edef|a2fe d4|e2ee dBde|f2ed B4|dBde fefa|edBd ABAF|EFAB dBAF|D4 D4`); return solo({ id: 'partridge', title: 'Partridges in the Bamboo', composer: FR, opus: 'Original', bpm: 126, mood: 'lively' }, cat(...[a, a, b, a, divide(b, { unit: .25, min: .5 }), a, b, divide(a, { unit: .25, min: .5 }), b, a].map(m => tremolo(fit(tr(m, 12), 69, 95), .125, 1)))); })(),
  (() => { const p = x => tune('G', '4/4', '1/8', x), a = p(`d6 ed|B4 A2 G2|A3 B d2 e2|d8|g4 e2 d2|e2 dB A4|B2 AG E2 G2|G8`), b = p(`e3 g d4|B2 dB A4|G2 AB d2 ed|B8|e2 ge d2 Bd|A3 B G2 E2|D2 EG A2 BA|G8`); return solo({ id: 'autumn-pavilion', title: 'Autumn at the Pavilion', composer: FR, opus: 'Original', bpm: 63, mood: 'calm', free: .1 }, cat(...[a, b, a, b].map(m => grace(fit(m, 69, 95), n => n.l >= 1.5)))); })(),
];
const CONDOR = pickup(tune('Am', '4/4', '1/8', `E2|"Am"A^G AB "G7"cB cd|"C"e6 "G7"gg|"C"e6 "G7"ag|"C"e4 "E7"z edc|"Am"A6 c2|A6 E2|"Am"A^G AB "G7"cB cd|"C"e6 "G7"gg|"C"e6 "G7"ag|"C"e4 "E7"z edc|"Am"A6 c2|A6 e2|"F"a3 ^g ag ag|a6 c'a|"C"g4 "G7"z gag|"C"e6 c2|"F"a3 ^g ag ag|a6 c'a|"C"g4 "G7"z gag|"C"e4 "E7"z edc|"Am"A6 c2|A6`), 1);
const LONDONDERRY = pickup(tune('Eb', '4/4', '1/8', `DEF|"Eb"G3F Gc BG|"Ab"FE C2 z EGA|"Eb"B3c BG EG|"Bb7"F4 z DEF|"Eb"G3F Gc BG|"Ab"FE C=B, CDEF|"Eb"G3A "Bb7"GF EF|"Eb"E4 z Bcd|"Eb"e3d "Ab"dc BG|"Eb"BG E2 z Bcd|"Cm"e3d "Ab"dc BG|"Bb7"F4 z BBB|"Eb"g3f "Ab"fe ce|"Eb"BG E2 z DEF|"Eb"Gc BG "Bb7"FE CD|"Eb"E4-E`), 1.5);
S.panflute = [
  solo({ id: 'condor', title: 'El Cóndor Pasa', composer: 'Daniel Alomía Robles', opus: 'From the zarzuela, 1913', bpm: 80, tempi: [[192, 120]], mood: 'lyrical', work: 'condor' }, (() => { const t = fit(tr(CONDOR, 7), 67, 98), f = divide(t, { unit: .5, min: 1.5, keep: 2 }); return cat(grace(t, n => n.l >= 2, { d: .1, up: -1 }), t, f); })()),
  (() => { const p = x => tune('Em', '2/4', '1/16', x), a = p(`e2ge dBde|g2ag e4|e2ge dBAB|G2AG E4|B2dB e2ge|d2ed B4|ABde dBAG|E2E2 E4`), b = p(`g2ba g2eg|a2ba g4|e2ge d2Bd|e2ge d4|b2ag e2ge|d2ed B2AB|dedB AGAG|E2E2 E4`); return solo({ id: 'salt-road', title: 'Carnival on the Salt Road', composer: FR, opus: 'Original huayno', bpm: 112, mood: 'lively' }, cat(...[a, a, b, b, a, b, divide(a, { unit: .25, min: .5 }), b, a].map(m => fit(m, 67, 98)))); })(),
  solo({ id: 'londonderry', title: 'Londonderry Air', composer: 'Traditional (Ireland)', opus: 'Collected by Jane Ross, 1855', bpm: 58, mood: 'calm', free: .08, work: 'londonderry' }, (() => { const t = fit(tr(LONDONDERRY, 9), 67, 98); return cat(t, grace(t, n => n.l >= 1.5, { up: -1 })); })()),
];
S.duduk = [
  (() => { const p = x => tune('Cm', '4/4', '1/8', x), a = p(`G6 AG|F2 G2 _E4|F3 G AG F2|G8|G2 A2 c4|=B2 cB A2 G2|A2 GF G2 F_E|D8`), b = p(`d4 c2 =B2|c3 =B A4|G2 A2 =B2 cB|A2 G2 G4|A3 G F2 _E2|F2 GF _E2 D2|_E2 F2 G2 F_E|D8`); return solo({ id: 'apricot', title: 'Under the Apricot Tree', composer: FR, opus: 'Original lament', bpm: 50, mood: 'calm', free: .16 }, cat(...[a, b, a].map(m => grace(m, n => n.l >= 1.5, { d: .12 })))); })(),
  (() => { const p = x => tune('Gm', '6/8', '1/8', x), a = p(`D2E ^F2G|A2G ^F2E|D2E ^F2D|E6|^F2G A2B|c2B A2G|^F2G E2^F|D6`), b = p(`A3 c2B|A2G ^F3|G2A B2A|G2^F E3|A2B c2B|A2G ^F2E|D2E ^F2E|D6`); return solo({ id: 'round-dance', title: 'Round Dance at the Threshing Floor', composer: FR, opus: 'Original, in six', bpm: 132, mood: 'lively' }, cat(...[a, a, b, b, a, divide(b, { unit: .5, min: 1 }), a, divide(a, { unit: .5, min: 1 }), b, a].map(m => grace(m, n => n.l >= 1.4, { d: .1 })))); })(),
  (() => { const p = x => tune('Dm', '3/4', '1/8', x), a0 = p(`A4 GF|G4 FE|F3 E DE|D6|D2 F2 A2|c3 B AG|A6|A4 z2`), b = p(`d4 cB|c3 B A2|B3 A GF|A6|G3 A GF|E2 F2 G2|F3 E DE|D6`); const a = tr(a0, 2), b1 = tr(b, 2); return solo({ id: 'letter-home', title: 'A Letter Home', composer: FR, opus: 'Original song', bpm: 72, mood: 'lyrical', free: .1 }, cat(...[a, b1, a, b1].map(m => grace(m, n => n.l >= 1.5, { d: .12, up: -1 })))); })(),
];
// Highland pipes: the chanter never stops, so every repeated note is cut by a high-G or low-A grace note.
const pipes = m => { const l = legato(mono(m)), o = []; l.notes.forEach((n, i) => { const strong = Math.abs(n.b % 1) < .01, again = l.notes[i - 1]?.p === n.p; if ((strong || again) && n.l > .2 && i) o.push({ ...n, l: .06, p: n.p === 79 ? 81 : again && !strong ? 69 : 79 }, { ...n, b: n.b + .06, l: n.l - .06 }); else o.push(n); }); return W.finish({ ...l, notes: o }); };
const LADDIE = tune('G', '4/4', '1/8', `|:G2 GB A2 AB|G2 GB A2 AB|G2 g2 d2 cB|AB cA B2 G2:||:d2 de d2 de|dg fe d2 cB|d2 de d2 de|dg fe d2 cB|c2 ce B2 Bd|A2 AB c2 BA|G2 g2 d2 cB|AB cA B2 G2:|`);
const GARRY = tune('G', '6/8', '1/8', `|:edc BAG|B>cB Bgf|edc BAG|ABA Agf|edc BAG|B>cB B2c|def gdB|A>BA A3:||:d2B d2B|deB dgf|e2c e2c|efd e2f|g2a b2a|gfe edB|def gdB|A>BA A3:|`);
const pipeFit = m => mapN(m, n => { let p = n.p; while (p > 81) p -= 12; while (p < 67) p += 12; const ok = [67, 69, 71, 73, 74, 76, 78, 79, 81]; return { ...n, p: ok.reduce((a, b) => Math.abs(b - p) < Math.abs(a - p) ? b : a) }; });
S.bagpipe = [
  solo({ id: 'amazing-grace', title: 'Amazing Grace', composer: 'John Newton / Traditional', opus: 'Tune “New Britain”, set for the pipes', bpm: 60, mood: 'lyrical', work: 'amazinggrace' }, (() => { const m = pickup(tune('D', '3/4', '1/8', `A2|d4 fd|f4 e2|d4 B2|A4 A2|d4 fd|f4 e2|a4 f2|a3f af|d4 A2|B3d dB|A4 A2|d4 fd|f4 e2|d6|z4`), 1); return cat(...[m, m, m].map(x => pipes(pipeFit(x)))); })()),
  solo({ id: 'highland-laddie', title: 'New Highland Laddie', composer: 'Traditional (Scotland and Northumbria)', opus: 'Quickstep', bpm: 176, mood: 'lively' }, (() => { const m = tr(LADDIE, 7), q = mapN(m, n => ({ ...n, p: n.p > 81 ? n.p - 12 : n.p })); return cat(...[q, q, q].map(x => pipes(pipeFit(x)))); })()),
  solo({ id: 'garryowen', title: 'Garryowen', composer: 'Traditional (Ireland)', opus: 'Quickstep in six, O’Neill’s No. 971', bpm: 168, mood: 'lively' }, (() => { const m = mapN(tr(GARRY, 7), n => ({ ...n, p: n.p > 81 ? n.p - 12 : n.p })); return cat(...[m, m, m].map(x => pipes(pipeFit(x)))); })()),
];
const REDRIVER = pickup(tune('G', '4/4', '1/4', `D/G/|"G"B B/B/ B A/B/|"G"A G2 B/B/|"G"B G/B/ "G7"d c/B/|"D7"A3 d/c/|"G"B B/A/ G A/B/|"G7"d "C"c2 E/E/|"D7"D F/G/ A B/A/|"G"G2 z D/G/|"G"B B/B/ B A/B/|"G"A G2 B/B/|"G"B G/B/ "G7"d c/B/|"D7"A3 d/c/|"G"B B/A/ G A/B/|"G7"d "C"c2 E/E/|"D7"D F/G/ A B/A/|"G"G3`), 1);
S.harmonica = [
  solo({ id: 'red-river', title: 'Red River Valley', composer: 'Traditional (North America)', opus: 'Folk song', bpm: 84, mood: 'lyrical', work: 'redriver' }, (() => { const t = tr(REDRIVER, 5); return cat(under(t, accomp(t, 'hold', { center: 66, n: 2, low: 60, v: 48 }), { gap: 3, max: 3 }), under(tr(t, 0), below(t, 2, [0, 2, 4, 5, 7, 9, 11].map(x => (x) % 12)), { gap: 2, max: 2 }), t); })()),
  solo({ id: 'susanna-harp', title: 'Oh! Susanna', composer: 'Stephen Foster', opus: '1848', bpm: 108, mood: 'lively', work: 'susanna' }, (() => { const t = tr(pickup(tune('C', '2/4', '1/8', `C/D/|:"C"EG G>A|GE C>D|EE DC|"G7"D3 C/D/|"C"EG G>A|GE C>D|EE "G7"DD|1"C"C3 C/D/:|2"C"C4|"F"F2 F2|AA2 A|"C"GG EC|"G7"D3 C/D/|"C"EG G>A|GE C>D|EE "G7"DD|"C"C4`), 1), 12); return cat(under(t, accomp(t, 'polka', { center: 66, n: 2, low: 60, v: 52 }), { gap: 3, max: 3 }), divide(t, { unit: .25, min: .5, keep: 3 }), under(t, accomp(t, 'polka', { center: 67, n: 2, low: 60, v: 56 }), { gap: 3, max: 3 }), under(t, below(t, 2, [0, 2, 4, 5, 7, 9, 11]), { gap: 2, max: 2 })); })()),
  (() => { // twelve bars, with a train in the middle
    const p = x => tune('C', '4/4', '1/8', x), a = p(`"G7"g2 _b2 =bg z2|g_b g2 d4|g2 _b2 =bg z2|d2 g2 g4|"C7"c'2 _bg c'2 z2|_bg f2 g4|"G7"g2 _b2 =bg z2|d2 _bg g4|"D7"d'2 c'a d'4|"C7"c'2 _bg _b4|"G7"g2 _bg =b2 g2|"D7"d2 fd g4`), train = p(`[Gc]2 [Gc][Gc] [Gc]2 [Gc][Gc]|[Gc]2 [Gc][Gc] [Gc]2 [Gc][Gc]|[Bd][Bd][Bd][Bd] [Bd][Bd][Bd][Bd]|[Bd][Bd][Bd][Bd] [gb]4`), b = p(`"G7"d'2 d'_b g2 _bg|d'2 _bg f2 g2|d'2 d'_b g2 _bg|f2 fd g4|"C7"e'2 c'_b g2 _bc'|e'2 c'_b g4|"G7"d'2 _bg f2 gf|d2 fd g4|"D7"a2 c'a d'2 c'a|"C7"g2 _bg c'2 _bg|"G7"g2 fd f2 g2|"G7"g8`);
    return solo({ id: 'freight', title: 'Night Freight Blues', composer: FR, opus: 'Original blues', bpm: 104, mood: 'dramatic', swing: .15 }, cat(train, a, b, train, a, a, b, train));
  })(),
];
// Didgeridoo: one drone, its overblown "toot" (57), and the player's voice moving above it.
const DI = { D: [38, 86], d: [38, 66], o: [38, 54], u: [40, 72], w: [43, 74], T: [57, 92], y: [50, 78] };
const didge = (o, bars, unit = .25) => solo(o, strokes(bars.join(''), DI, unit));
const DA = 'D-odD-od|D-odu-od|', DB = 'D-w-d-od|D-uwd-od|', DC = 'D-odD-od|T---D-od|', DD_ = 'DoodDood|DoudDoTo|', DE = 'y-w-u-d-|D---o---|';
S.didgeridoo = [
  didge({ id: 'red-dust', title: 'Red Dust Walking', composer: FR, opus: 'Original pulse piece', bpm: 104, mood: 'lively' }, [...Array(4).fill(DA), ...Array(4).fill(DB), ...Array(4).fill(DC), ...Array(8).fill(DD_), ...Array(4).fill(DB), ...Array(4).fill(DE), ...Array(4).fill(DA), ...Array(4).fill(DC), ...Array(8).fill(DD_), ...Array(4).fill(DA)]),
  didge({ id: 'night-ground', title: 'Night Ground', composer: FR, opus: 'Original drone piece', bpm: 60, mood: 'calm' }, [...Array(2).fill('D-------|--------|u-------|D-------|'), ...Array(3).fill('D---w---|----u---|D-------|y---w---|'), ...Array(2).fill('D---T---|D-------|w---u---|D-------|'), ...Array(3).fill('D---w---|y---w-u-|D-------|--------|'), 'D-------|--------|'], .5),
  didge({ id: 'kangaroo', title: 'Three Jumps and a Rest', composer: FR, opus: 'Original animal study', bpm: 120, mood: 'lively' }, [...Array(6).fill('T-D-T-D-|T-D-o---|'), ...Array(6).fill('DodoDodo|w-u-D---|'), ...Array(4).fill('T-D-T-D-|T-D-o---|'), ...Array(6).fill('DoTodoTo|D-w-u-D-|'), ...Array(6).fill('DodoDodo|w-u-D---|'), ...Array(6).fill('T-D-T-D-|T-D-o---|')]),
];
// The alphorn has only the harmonics of its fundamental F: 41 53 60 65 69 72 75 77.
const alp = x => mapN(tune('F', x[0], '1/8', x[1]), n => { const ok = [41, 53, 60, 65, 69, 72, 75, 77]; return { ...n, p: ok.reduce((a, b) => Math.abs(b - n.p) < Math.abs(a - n.p) ? b : a) }; });
S.alphorn = [
  (() => { const a = alp(['4/4', `C8|F6 A2|c8-|c4 z4|A4 F4|C6 F2|F8-|F4 z4`]), b = alp(['4/4', `c4 A2 c2|f8|_e4 c4|A4 F4|c3 A F2 C2|F4 A4|c8-|c4 z4|f4 _e2 c2|A4 c4|F6 C2|F8`]); return solo({ id: 'evening-ranz', title: 'Evening Call to the Herd', composer: FR, opus: 'Original ranz des vaches', bpm: 60, mood: 'calm', free: .12 }, cat(a, b, a, b)); })(),
  (() => { const a = alp(['6/8', `F2A c2A|c2A F3|F2A c2f|c6|f2c A2c|f2c A2F|C2F A2F|F6`]), b = alp(['6/8', `ccc c2A|ccc c2f|_e2c A2c|F6|FFF F2A|c2A F2C|F2A c2A|F6`]); return solo({ id: 'cheese-dance', title: 'Dance for the First Cheese', composer: FR, opus: 'Original ländler', bpm: 144, mood: 'lively' }, cat(...[a, b, a, b, a, b, a])); })(),
  (() => { const a = alp(['3/4', `C2 F2 A2|c4 A2|F2 A2 c2|f6|_e4 c2|A4 F2|C2 F2 A2|F6`]), b = alp(['3/4', `f4 c2|_e4 c2|A2 c2 f2|c6|A4 F2|c4 A2|F2 C2 F2|F6`]), e = alp(['3/4', `C6-|C6|F6-|F6|c6-|c6`]); return solo({ id: 'two-valleys', title: 'Echo Between Two Valleys', composer: FR, opus: 'Original', bpm: 92, mood: 'lyrical' }, cat(a, loud(a, -26), b, loud(b, -26), e, a, loud(a, -26))); })(),
];

// ---- Struck ---------------------------------------------------------------------------------
const four = m => { const by = new Map(); for (const n of m.notes) { const k = n.b.toFixed(3); by.set(k, [...(by.get(k) || []), n]); } return W.finish({ ...m, notes: [...by.values()].flatMap(a => a.length <= 4 ? a : [a[0], ...a.slice(-3)]) }); };
S.vibraphone = [
  solo({ id: 'gymnopedie-3', title: 'Gymnopédie No. 3', composer: 'Erik Satie', opus: 'Lent et grave', bpm: 76, mood: 'calm' }, four(fit(tr(midi('gymnopedie_3.mid'), 3), 53, 89))),
  solo({ id: 'easy-winners', title: 'The Easy Winners', composer: 'Scott Joplin', opus: 'A Ragtime Two Step (1901)', bpm: 84, mood: 'lively' }, four(fit(midi('winners.mid'), 53, 89))),
  (() => { const p = x => tune('Eb', '4/4', '1/8', x), a = p(`"Fm7"c3 e g2 fe|"Bb7"f4 d4|"Ebmaj7"g3 f dB G2|"Cm7"B6 z2|"Fm7"A3 c e2 dc|"Bb7"d2 f2 a3 g|"Ebmaj7"g8|"C7"=e4 g4`), b = p(`"Abmaj7"g3 c' b2 ag|"Abm6"_c'4 a4|"Ebmaj7"b3 g fe d2|"C7"=e4 b4|"Fm7"a3 g f2 ec|"Bb7"d2 fa c'2 ba|"Ebmaj7"g8-|g4 z4`); return solo({ id: 'blue-hour', title: 'The Blue Hour, Four Mallets', composer: FR, opus: 'Original ballad', bpm: 72, mood: 'lyrical', swing: .1 }, cat(...[a, b, a, b].map((m, i) => four(under(i === 2 ? divide(m, { unit: .5, min: 1 }) : m, accomp(m, 'hold', { center: 61, n: 3, low: 53, v: 52 }), { gap: 2, max: 4 }))))); })(),
];
S.steelpan = [
  (() => { const p = x => tune('F', '4/4', '1/8', x), a = p(`"F"c2 fc A2 c2|"F"f2 ed c4|"C7"e2 gf e2 c2|"F"f2 c2 A4|"Bb"d2 fd B2 d2|"F"c2 fc A2 F2|"C7"G2 Bd c2 E2|"F"F8`), b = p(`"Bb"f2 fd z f d2|"F"c2 cA z c A2|"C7"e2 eg z e c2|"F"f2 ed c4|"Bb"d2 df z d f2|"F"a2 gf c2 A2|"Gm"B2 d2 "C7"e2 g2|"F"f8`); return solo({ id: 'harbour-calypso', title: 'Harbour Calypso', composer: FR, opus: 'Original', bpm: 176, mood: 'lively' }, cat(...[a, a, b, b, a, b, a, a].map((m, i) => under(i > 3 ? divide(m, { unit: .5, min: 1, keep: 3 }) : m, i % 2 ? below(m, 2, [5, 7, 9, 10, 0, 2, 4]) : accomp(m, 'bass2', { low: 60, v: 60 }), { gap: 2, max: 2 })))); })(),
  solo({ id: 'santa-lucia-pan', title: 'Santa Lucia', composer: 'Teodoro Cottrau', opus: 'Neapolitan barcarole', bpm: 104, mood: 'lyrical', work: 'santalucia' }, (() => { const a = tune('Bb', '3/4', '1/4', `F F>B|B A2|E E>G|G F2|D G>F|F E2|E D C|G F2|F F>B|B A2|E E>G|G F2|D G>F|F E2|E D C|G F2|d c B|A/G/ c2|c B G|E/F/ B2|d/B/ B/F/ F/D/|E/c/ c2|c G>A|c B2|d c B|A/G/ c2|c B G|E/F/ B2|d/B/ B/F/ F/D/|E/c/ c2|c d>c|c B2`), t = tr(a, 2), sc = [0, 2, 4, 5, 7, 9, 11]; return cat(tremolo(t, .125, 1.5), under(tremolo(tr(t, 10), .125, 1.5), tr(below(t, 2, sc), 10), { gap: 2, max: 2 })); })()),
  solo({ id: 'pineapple-rag', title: 'Pineapple Rag', composer: 'Scott Joplin', opus: '1908', bpm: 80, mood: 'lively', work: 'pineapple' }, (() => { const m = fit(midi('PineappleRag.mid'), 60, 89), by = new Map(); for (const n of m.notes) { const k = n.b.toFixed(3); by.set(k, [...(by.get(k) || []), n]); } return W.finish({ ...m, notes: [...by.values()].flatMap(a => { const r = a.filter(n => n.tr === 0), l = a.filter(n => n.tr === 1); return r.length ? [r.at(-1), ...(r.length > 1 && !l.length ? [r[0]] : l.length && l[0].p < r.at(-1).p - 2 ? [l[0]] : [])] : [l[0]]; }) }); })()),
];
const BAL = [48, 50, 53, 55, 57, 60, 62, 65, 67, 69, 72, 74, 77, 79];
const bal = m => mapN(m, n => ({ ...n, p: BAL.reduce((a, b) => Math.abs(b - n.p) < Math.abs(a - n.p) ? b : a) }));
const balafon = (o, ground, tunes) => solo(o, bal(cat(...tunes.map(t => { const g = rep(ground, Math.ceil((t || ground).len / ground.len) * (t ? 1 : 2)); return t ? layer(loud(g, -14), t) : loud(g, -4); }))));
S.balafon = [
  balafon({ id: 'market', title: 'Market Day', composer: FR, opus: 'Original, over a two-bar ground', bpm: 126, mood: 'lively' }, tune('F', '4/4', '1/8', `F,2C2 D C z C|G,2D2 C A, z C`), [null, ...['c2AG F2GA|c2dc AGFD', 'f2dc d2cA|cdfd cAG2', 'fdcA dcAG|cAGF GAc2', 'c2AG F2GA|c2dc AGFD', 'F2FF GGAc|d2dd ccAG', 'fgfd cdcA|GAcd f2f2', 'fdcA dcAG|cAGF GAc2'].flatMap(x => [tune('F', '4/4', '1/8', x), tune('F', '4/4', '1/8', x)]), null, tune('F', '4/4', '1/8', 'fgfd cdcA|GAcd f2f2'), tune('F', '4/4', '1/8', 'c2AG F2GA|c2dc AGF2'), tune('F', '4/4', '1/8', 'fdcA dcAG|cAGF F4')]),
  balafon({ id: 'rain-counting', title: 'Counting the First Rain', composer: FR, opus: 'Original', bpm: 80, mood: 'calm' }, tune('F', '6/8', '1/8', `F,2C D2C|A,2C G,2C`), [null, ...['c3 A3|G3 F3', 'c2d f3|d2c A3', 'A2G F2D|C3 F3', 'f3 d2c|A2c G3', 'cdc AGA|GFD C3', 'c3 A3|G2A F3'].flatMap(x => [tune('F', '6/8', '1/8', x), tune('F', '6/8', '1/8', x)]), null, tune('F', '6/8', '1/8', 'c3 A3|G3 F3'), null]),
  balafon({ id: 'masks', title: 'Dance of the Tall Masks', composer: FR, opus: 'Original in twelve', bpm: 152, mood: 'dramatic' }, tune('F', '12/8', '1/8', `D2A, DFD C2G, CDC|D2A, DFD F2D C2A,`), [null, ...['d2f d2A c2d c2G|A2d f2d c2A G3', 'fdA dAF dcG cGD|FAd fdA cAG D3', 'd3 d2f g2f d2c|A2c d2c A3 D3', 'gfd fdc dcA cAG|FGA cdf dcA D3', 'ddd fff ccc ddd|AAA ccc GGA D3', 'fdA dAF dcG cGD|FAd fdA cAG D3'].flatMap(x => [tune('F', '12/8', '1/8', x), tune('F', '12/8', '1/8', x)]), null, tune('F', '12/8', '1/8', 'd3 d2f g2f d2c|A2c d2c A3 D3')]),
];
S.kalimba = [
  (() => { // the canon's own variations over its ground, thumb by thumb
    const g = tune('C', '4/4', '1/4', `[Cc]2 G2|A2 E2|F2 C2|F2 G2`.replace('[Cc]', 'c')), v = ['e4 d4|c4 B4|A4 G4|A4 B4', 'c4 B4|A4 G4|F4 E4|F4 D4', 'cecg dBGB|AcAe BGEG|FAFc GEcG|FAfa gdBd', 'g2ef g2ef|gGAB cdef|e2cd e2EF|GAGF GcBc|A2cB A2GF|GFEF GABc|A2cB c2Bc|BAGA Bcde', 'g3 e d3 B|c3 e B3 G|A3 c G3 E|F3 A G3 B'];
    const parts = v.map(x => tune('C', '4/4', '1/8', x)); const low = m => rep(loud(g, -16), Math.ceil(m.len / g.len)); const all = [parts[0], parts[1], parts[4], parts[2], parts[2], parts[3], parts[3], parts[1], parts[0]].map(m => layer(low(m), m));
    return solo({ id: 'canon', title: 'Canon, for Thumbs', composer: 'Johann Pachelbel', opus: 'After the Canon in D', bpm: 84, mood: 'lyrical', work: 'canon' }, mapN(fit(cat(...all, tune('C', '4/4', '1/8', `[ceg]8`)), 60, 88), n => n));
  })(),
  solo({ id: 'scarborough', title: 'Scarborough Fair', composer: 'Traditional (England)', opus: 'Folk song', bpm: 104, mood: 'calm' }, (() => { const t = tune('Ddor', '3/4', '1/4', `"Dm"D2 D|A2 A|"C"E>FE|"Dm"D3|z A c|"F"d2 c|"Dm"A B "G"G|"Dm"A3|"Dm"z2 d|d2 d|"F"c2 A|A G F|"C"E C2|z3|"Dm"D2 A|"C"G2 F|"Dm"E D "C"C|"Dm"D3|z3`), u = tr(t, 12); const low = accomp(u, 'waltzarp', { center: 65, low: 60, v: 50 }); return mapN(cat(under(u, low, { max: 3 }), under(u, low, { max: 3 }), under(divide(u, { unit: .5, min: 1.5, keep: 3 }), low, { max: 3 })), n => ({ ...n, p: n.p === 70 ? 71 : n.p })); })()),
  (() => { const p = x => tune('C', '12/8', '1/8', x), g = p(`c2G E2G A2E C2E|F2A c2A G2D G2B`), v = ['g2e c2e a2g e2c|f2a c\'2a g2d b2g', 'gec ecG aec AGE|fcA cAF dBG dBG', "c'2g e2g c'2a e2c|a2f c2f b2g d2g", 'geg cec aea cec|faf cfc gdg BdB'].map(p); return solo({ id: 'tin-roof', title: 'Rain on a Tin Roof', composer: FR, opus: 'Original, in interlocking twelve', bpm: 156, mood: 'lively' }, cat(g, g, ...[0, 0, 1, 1, 2, 2, 3, 3, 1, 1, 0, 2].map(i => layer(loud(g, -16), v[i])), g)); })(),
];
const SOLDIER = tune('D', '4/4', '1/8', `|:"D"FAdA FAdA|FAdA "Em"G2FG|"D"FAdA FAdf|"A7"edcB A2FG|"D"FAdA FAdA|FAdf g2fg|"D"afdf "A7"gece|"D"d2d2 d4:||:"D"f2fg f2ed|"A7"efge c2A2|"D"f2fg f2ed|"A7"edcB A4|"D"f2fg f2ed|"G"efga b2ag|"D"afdf "A7"gece|"D"d2d2 d4:|`);
S.dulcimer = [
  solo({ id: 'soldiers-joy', title: 'Soldier’s Joy', composer: 'Traditional (Britain and America)', opus: 'Hornpipe', bpm: 192, mood: 'lively', work: 'soldiersjoy' }, cat(...['bass2', 'oompah'].map((s, i) => { const m = mapN(SOLDIER, n => ({ ...n })), f = fit(m, 50, 83); void i; return under(f, accomp(SOLDIER, s, { center: 57, low: 50, n: 1, v: 62 }), { max: 2, gap: 3 }); }))),
  solo({ id: 'planxty-irwin', title: 'Planxty Irwin', composer: 'Turlough O’Carolan', opus: 'O’Neill’s Music of Ireland, No. 677', bpm: 108, mood: 'lyrical', work: 'irwin' }, (() => { const t = tr(IRWIN, 0); return cat(under(fit(t, 50, 83), accomp(IRWIN, 'jig', { center: 57, low: 50, n: 1, v: 54 }), { max: 2 }), under(tremolo(fit(t, 50, 83), .25, 1), accomp(IRWIN, 'bass1', { low: 50, v: 58 }), { max: 2 })); })()),
  (() => { const p = x => tune('Bm', '3/4', '1/8', x), a = p(`"Bm"f4 ed|"G"B4 d2|"D"A3 B d2|"A"e6|"Bm"f3 g fe|"G"d2 B2 G2|"Em"E2 G2 B2|"F#m"c6|"Bm"f4 ed|"G"B4 d2|"D"A2 d2 f2|"A"e6|"G"g3 f ed|"D"f2 d2 A2|"Em"B2 "F#m"c2 A2|"Bm"B6`); return solo({ id: 'attic-window', title: 'Attic Window, Winter', composer: FR, opus: 'Original waltz', bpm: 80, mood: 'calm' }, cat(...[a, divide(a, { unit: .5, min: 1.5, keep: 3 }), tremolo(a, .25, 1.5)].map(m => under(fit(m, 50, 83), accomp(a, 'waltzarp', { center: 57, low: 50, n: 3, v: 50 }), { max: 2 })))); })(),
];
// Taiko: big drum (36), its rim (38), a low drum on the left (41), a high one on the right (45), the shime (50, 53).
const TK = { D: [36, 100], d: [36, 72], '^': [[36, 108], [50, 90]], k: [38, 78], L: [41, 92], l: [41, 68], H: [45, 92], h: [45, 68], s: [50, 78], t: [50, 58], S: [53, 88] };
const taiko = (o, bars, unit = .25, M) => solo(o, strokes(bars.flat(9).join(''), TK, unit, M)), x = (n, ...b) => Array(n).fill(b);
S.taiko = [
  taiko({ id: 'festival-float', title: 'Festival Float', composer: FR, opus: 'Original, in the matsuri manner', bpm: 116, mood: 'lively' }, [x(2, 's-tts-tts-tts-tt'), x(4, 'D-ttD-ttD-ttk-k-', 'D-ttD-ttD-D-k-tt'), x(4, 'D-dDd-D-D-dDk-k-', 'D-dDd-D-H-H-L-L-'), x(2, 's-tts-ttS-ttS-tt'), x(4, 'DdDdk-DdDdDdk-k-', 'H-hHL-lLH-hHL-lL'), x(4, 'D-ttD-ttD-ttk-k-', 'D-dDd-D-HHhhLLll'), x(2, 'D---D---D-D-DdDd'), x(4, 'DdDdHhHhLlLlDdDd', '^---k-k-^---k-k-'), 'D-D-DDDDDDDDDDDD', '^---------------']),
  taiko({ id: 'slow-tide', title: 'Slow Tide', composer: FR, opus: 'Original for the great drum', bpm: 60, mood: 'calm' }, [x(2, 'D-------d-------'), x(3, 'D-----d-D---d---', 'D---L---l-------'), x(3, 'D--dD---H---h---', 'L--lL---D-------'), x(2, 'd-d-d-d-D-D-D-D-', 'D---------------'), x(3, 'D-----d-D-d-L---', 'H-----h-L-l-D---'), 'D-------d-------', 'D---------------'], .5),
  taiko({ id: 'four-winds', title: 'Four Winds', composer: FR, opus: 'Original for the whole set', bpm: 132, mood: 'dramatic' }, [x(4, 'D--D--D-k-k-', 's-ts-ts-ts-t'), x(4, 'D--H--L--D-d', 'D--H--L-lL-l'), x(4, 'DddHhhLllDdd', 'S-tS-tS-tk-k'), x(4, 'D-dD-dL-lL-l', 'H-hH-hD-DDDD'), x(2, 'k--k--k-k-k-', 'k-kk-kk-kk-k'), x(4, 'D-DH-HL-LD-D', 'DddHhhLllSss'), x(4, 'DddLllHhhSss', 'D--k--D-DDDD'), x(4, 'D--D--D-k-k-', '^--^--^-^-^-'), '^-----------'], .25, [6, 8]),
];
const DJ = { B: [36, 100], b: [36, 72], T: [41, 92], t: [41, 66], S: [48, 100], s: [48, 72] };
const djembe = (o, bars, unit = .25, M) => solo(o, strokes(bars.flat(9).join(''), DJ, unit, M));
S.djembe = [
  djembe({ id: 'harvest', title: 'Harvest Call', composer: FR, opus: 'Original, over a dance rhythm in four', bpm: 116, mood: 'lively' }, ['T-TT-TT-T-T-T---', x(6, 'B--SB-TTB--SB-TT'), x(4, 'B-tsS-tsB-TTS-S-', 'B--SB-TTB--SB-TT'), x(4, 'TTtSSsTTtSSsTtSs', 'B-TTS-ttB-TTS-S-'), 'T-TT-TT-T-T-T---', x(6, 'B--SB-TTB-sSB-TT'), x(4, 'StsStsStsStsSsSs', 'B-ttTTttB-ttS-S-'), x(4, 'B-tsS-tsB-TTS-S-', 'B--SB-TTB--SB-TT'), 'TtTtTtTtTtTtTtTt', 'T-TT-TT-T-T-B---']),
  djembe({ id: 'moon-circle', title: 'Moon Circle', composer: FR, opus: 'Original, in twelve', bpm: 100, mood: 'dramatic' }, [x(4, 'B-tS-tB-TT-t'), x(4, 'B-TS-tB-TTst', 'B-tS-tB-TT-t'), x(4, 'TttSssTttSss', 'B--S--B-TS-T'), x(4, 'B-tS-tB-TT-t', 'SssTttBbbTtt'), x(4, 'STSTSTBTBTBT', 'B-tS-tB-TT-t'), x(4, 'B-TS-tB-TTst'), 'TTTTTTSSSSSS', 'B-----------'], .3333333, [4, 4]),
  djembe({ id: 'old-path', title: 'The Old Path', composer: FR, opus: 'Original, slow', bpm: 66, mood: 'calm' }, [x(2, 'B---t---S-t-B---'), x(4, 'B--tT---S-t-B-t-', 'B---t-t-S---b---'), x(3, 'B-ttS---B-ttT-T-', 'B--tT---S-t-B-t-'), x(3, 'b-t-s-t-b-ttS-t-', 'B---T-t-S---B---'), x(2, 'B---t---S-t-B---'), 'B---------------']),
];
const TB = { G: [36, 92], g: [36, 66], k: [38, 70], N: [60, 92], n: [60, 68], T: [62, 78], t: [64, 62], u: [66, 74], D: [[36, 92], [60, 92]], I: [[36, 84], [62, 80]], K: [[38, 80], [64, 70]] };
const tabla = (o, bars, unit = .5, M) => solo(o, strokes(bars.flat(9).join(''), TB, unit, M));
const TEEN = ['D-I-I-D-D-I-I-D-', 'D-T-T-N-N-I-I-D-'];
S.tabla = [
  tabla({ id: 'teental-kayda', title: 'Teental — Theka, Kayda and Tihai', composer: 'Traditional forms', opus: 'Sixteen beats; realisation written for this recital', bpm: 120, mood: 'lively', tempi: [[128, 138], [224, 160]] }, [x(2, TEEN), x(2, 'D-D-t-t-D-D-T-n-', 'N-N-t-t-D-D-I-n-'), x(2, 'DDttDDTnDDttDDTn', 'NNttNNTnDDttDDIn'), x(2, 'DttDDTnnDttDDTnn', 'NttNNTnnDttDDInn'), TEEN, x(4, 'DDttDDttDDDDttDD', 'NNttNNttDDDDttDD'), x(2, 'DtgkNtgkDtgkNtgk', 'NtukNtukDtgkNtgk'), 'DDttDDttD---DDtt', 'DDttD---DDttDDtt', 'D---------------']),
  tabla({ id: 'rupak', title: 'Rupak in Moonlight', composer: FR, opus: 'Original, in seven beats', bpm: 72, mood: 'calm' }, [x(4, 'T-T-n-I-n-I-n-'), x(3, 'T-Tnn-I-nnI-n-', 'T-T-n-I-n-I-n-'), x(3, 'TntnN-I-ntI-nt', 'T-TnnkIgn-Igtk'), x(2, 'TtntnkIgnkIgnk', 'T-T-n-I-n-I-n-'), x(3, 'T-Tnn-I-nnI-n-'), x(2, 'T-T-n-I-n-I-n-'), 'T-------------'], .5, [7, 4]),
  tabla({ id: 'keherwa', title: 'Keherwa for a Fast Train', composer: FR, opus: 'Original, in eight', bpm: 104, mood: 'dramatic', tempi: [[64, 116], [112, 132]] }, [x(8, 'G-nkN-gn'), x(8, 'GtnkNkgn', 'G-nkN-gn'), x(8, 'GgNtGgNt', 'GtnkNkgn'), x(6, 'DtktDtktNtktDtkt'), x(8, 'GtnkNkgn', 'GGNNtkNN'), x(4, 'DtktgkDt', 'ktgkDtkt'), 'D---D---', 'D-------'], .25, [2, 4]),
];
module.exports = { solos: S, tunes: { KANGDING, MOLIHUA, ARIRANG, CONDOR, LONDONDERRY, IRWIN, SWALLOW, MUNSTER, REDRIVER, SOLDIER, SHCHEDRYK, KOROBEINIKI, DEVIL }, FR, pick, squeeze, hands, TB, DJ, x };
