'use strict';
/* Ensembles of the world collection. A piece is a list of sections (tunes with chord
 * symbols); every part has a function that says what it plays in each section. */
const W = require('./lib.cjs'), { tunes: T, FR, TB, DJ, x } = require('./solos.cjs');
const { tune, midi, pickup, tr, cat, rep, layer, loud, only, fit, mono, legato, short, divide, tremolo, grace, below, above, accomp, under, strokes, group, mapN, finish, clone } = W;
const E = {}, SC = k => [0, 2, 4, 5, 7, 9, 11].map(d => (((d + 7 * k) % 12) + 12) % 12);
const rest = m => ({ ...clone(m), notes: [] });
const seat = (x0, z, yaw, o = {}) => ({ x: x0, z, yaw, scale: 1, ...o });
const her = gown => ({ female: true, scale: .96, gown });
/* band(meta, sections, [{ kind, role, seat, pan, play: (m, i, n) => music | null }]) */
function band(o, sections, defs) {
  const parts = defs.map(d => { const m = cat(...sections.map((s, i) => d.play(s, i, sections.length) || rest(s)));
    return { id: d.id || d.kind, role: d.role, kind: d.kind, seat: d.seat, pan: d.pan ?? Math.max(-.7, Math.min(.7, d.seat.x * -.4)), stand: d.stand ?? false, technique: d.technique, level: d.level, gate: d.gate, tuning: d.tuning, m: d.lo ? fit(m, d.lo, d.hi) : m }; });
  return group(o, parts);
}
const lift = (m, lo, hi) => { let s = 0; const mean = m.notes.reduce((a, n) => a + n.p, 0) / m.notes.length, mid = (lo + hi) / 2; while (mean + s < mid - 6) s += 12; while (mean + s > mid + 6) s -= 12; return fit(tr(m, s), lo, hi); };
const acc = (style, o) => m => accomp(m, style, o);
const bassLine = (style = 'bass2', low = 33) => m => accomp(m, style, { low });
/* A second line for a fiddle or clarinet: long chord notes above, or thirds under the tune. */
const thirds = (m, lo, hi) => lift(below(mono(m), 2, SC(m.k)), lo, hi);
const counter = (m, center) => { const o = []; for (const c of m.chords) { const v = W.voicing(c, center, 3); const k = Math.max(1, Math.round(c.l / 2)); for (let i = 0; i < k; i++) o.push({ b: c.b + i * c.l / k, l: c.l / k, p: v[(i + Math.round(c.b)) % 3], v: 62 }); } return finish({ ...clone(m), notes: o }); };

// ---- Piano trio ------------------------------------------------------------------
const TRIO = { violin: seat(1.02, -1.00, .28, her([.30, .035, .055])), cello: seat(-.45, -.55, -.08, {}), piano: seat(-.15, 1.15, -.55, { scale: .95 }) };
const trio = (o, vn, vc, pf) => group(o, [{ kind: 'violin', role: 'Violin', seat: TRIO.violin, pan: -.4, m: vn }, { kind: 'cello', role: 'Cello', seat: TRIO.cello, pan: .35, m: vc }, { kind: 'piano', role: 'Piano', seat: TRIO.piano, pan: 0, m: pf, stand: false, level: -8 }]);
E.pianotrio = [
  (() => { const m = midi('Trio_op11_1.mid'); return trio({ id: 'gassenhauer-1', title: 'Trio in B-flat, Op. 11 — Allegro con brio', composer: 'Ludwig van Beethoven', opus: '“Gassenhauer” Trio, with violin', bpm: 152, mood: 'dramatic' }, fit(only(m, 0), 55, 93), fit(only(m, 1), 36, 76), only(m, [2, 3])); })(),
  (() => { const m = midi('Trio_op11_3.mid'); return trio({ id: 'gassenhauer-3', title: 'Trio in B-flat, Op. 11 — Theme and Variations', composer: 'Ludwig van Beethoven', opus: 'On “Pria ch’io l’impegno”', bpm: 138, mood: 'lively' }, fit(only(m, 0), 55, 93), fit(only(m, 1), 36, 76), only(m, [2, 3])); })(),
  (() => { const m = midi('dvorak-als-die-alte-mutter.mid'), v = mono(only(m, 0)), half = 72; return trio({ id: 'songs-my-mother', title: 'Songs My Mother Taught Me', composer: 'Antonín Dvořák', opus: 'Gypsy Songs, Op. 55 No. 4', bpm: 80, mood: 'calm', free: .06 }, mapN(v, n => n.b < half ? null : { ...n, v: 86 }), layer(mapN(v, n => n.b < half ? { ...n, p: n.p - 12, v: 84 } : { ...n, p: W.fold(n.p - 16, 43, 62), v: 60 })), loud(only(m, [1, 2]), -10)); })(),
];

// ---- Baroque chamber group -----------------------------------------------------------
const BQ = { recorder: seat(.55, -.62, .10, her([.10, .20, .24])), violin: seat(1.45, -.46, .38), gamba: seat(-.75, -.42, -.18, her([.30, .13, .05])), harpsichord: seat(-.35, 1.00, -1.05, {}) };
/* The right hand of the harpsichord: at every beat the triad of the key that agrees best with bass and tune. */
function realise(bass, voices, k, every = 1) {
  const sc = SC(k), o = [], at = (m, b) => m.notes.filter(n => n.b <= b + 1e-6 && n.b + n.l > b + 1e-3);
  for (let b = 0; b < bass.len; b += every) {
    const lo = at(bass, b), up = at(voices, b); if (!lo.length) continue; const have = [...lo, ...up].map(n => n.p % 12), root = lo[0].p % 12; let best = null, score = -9;
    for (const r of [...new Set([root, ...sc])]) { const i = sc.indexOf(r); if (i < 0) continue; const tri = [r, sc[(sc.indexOf(r) + 2 * 1) % 7], 0]; const s2 = [...sc].sort((a, c) => a - c), j = s2.indexOf(r); tri[1] = s2[(j + 2) % 7]; tri[2] = s2[(j + 4) % 7]; const s = have.reduce((a, h) => a + (tri.includes(h) ? 1 : -1.2), 0) + (r === root ? .8 : 0) + (tri[1] === root ? .3 : 0); if (s > score) { score = s; best = tri; } }
    const p = []; for (let q = 57; q <= 72 && p.length < 3; q++) if (best.includes(q % 12)) p.push(q); for (const q of p) o.push({ b, l: every * .9, p: q, v: 56 });
  }
  return finish({ ...clone(bass), notes: o });
}
const baroque = (o, a, b, low) => group(o, [{ kind: 'recorder', role: 'Alto Recorder', seat: BQ.recorder, pan: -.2, m: a }, { kind: 'violin', role: 'Violin', seat: BQ.violin, pan: -.55, m: b, level: -4 }, { kind: 'gamba', role: 'Viola da Gamba', seat: BQ.gamba, pan: .3, m: mono(low) }, { kind: 'harpsichord', role: 'Harpsichord', seat: BQ.harpsichord, pan: .1, stand: false, level: -10, m: layer(mapN(realise(low, layer(a, b), a.k, a.bar === 3 && o.bpm < 90 ? 1 : 1), n => ({ ...n, voice: 1 })), mapN(low, n => ({ ...n, voice: 2, v: 70 }))) }]);
const ballet = (o, f) => { const m = midi(f); return baroque(o, fit(mono(only(m, 0)), 65, 91), fit(mono(only(m, 1)), 55, 93), fit(mono(only(m, 2)), 38, 67)); };
E.baroque = [
  ballet({ id: 'village-1', title: 'Premier Balet de Village — I', composer: 'Joseph Bodin de Boismortier', opus: 'Op. 52 No. 1', bpm: 112, mood: 'lively' }, 'boismortier-01.mid'),
  ballet({ id: 'village-3', title: 'Premier Balet de Village — III', composer: 'Joseph Bodin de Boismortier', opus: 'Op. 52 No. 1', bpm: 116, mood: 'lively' }, 'boismortier-03.mid'),
  (() => { const m = midi('hwv365-3.mid'), a = mono(only(m, 0)), low = mono(only(m, 1)), v = realise(low, a, 0, 3), top2 = mono(tr(v, 12)); return baroque({ id: 'larghetto', title: 'Sonata in C, HWV 365 — Larghetto', composer: 'George Frideric Handel', opus: 'Op. 1 No. 7, with an added violin', bpm: 66, mood: 'calm' }, a, loud(fit(top2, 60, 79), -8), low); })(),
];

// ---- Dixieland --------------------------------------------------------------------------
const DX = { cornet: seat(0, -.80, 0), clarinet: seat(1.00, -.42, .25, her([.36, .05, .06])), trombone: seat(-1.10, -.42, -.28), banjo: seat(1.75, .72, .42), tuba: seat(-1.75, .80, -.40), drums: seat(0, 1.10, 0) };
const kit = (bars, unit = .5) => { const map = { K: [36, 84], S: [38, 80], s: [38, 58], R: [51, 72], H: [46, 60], h: [42, 60], C: [49, 92], B: [[36, 84], [51, 70]], N: [[38, 78], [51, 66]], b: [[36, 66], [42, 56]], n: [[38, 64], [42, 56]], t: [48, 80], g: [41, 84] }; return (m, last) => { const steps = m.bar / unit, n = Math.round(m.len / m.bar), seq = Array.from({ length: n }, (_, i) => i === n - 1 && last ? last : bars[i % bars.length]).join(''); void steps; return { ...strokes(seq, map, unit), bar: m.bar, M: m.M }; }; };
const dixie = (o, sections, solos) => band({ venue: 'club', ...o }, sections, [
  { kind: 'trumpet', role: 'Trumpet', seat: DX.cornet, play: (m, i, n) => solos[i] === 'cl' || solos[i] === 'tb' || solos[i] === 'bj' ? null : lift(mono(m), 55, 79) },
  { kind: 'clarinet', role: 'Clarinet', seat: DX.clarinet, play: (m, i) => solos[i] === 'cl' ? lift(divide(m, { unit: .5, min: 1, pcs: SC(m.k) }), 62, 88) : solos[i] === 'tb' ? null : i ? lift(above(divide(m, { unit: .5, min: 1.5, pcs: SC(m.k) }), 2, SC(m.k)), 64, 89) : null, level: -4 },
  { kind: 'trombone', role: 'Trombone', seat: DX.trombone, play: (m, i) => solos[i] === 'tb' ? lift(mono(m), 45, 67) : i ? counter(m, 55) : null, level: 2 },
  { kind: 'banjo', role: 'Banjo', seat: DX.banjo, play: (m, i) => solos[i] === 'bj' ? lift(under(divide(m, { unit: .5, min: 1, pcs: SC(m.k) }), accomp(m, 'oompah', { center: 57, low: 50 }), { max: 3 }), 50, 81) : accomp(m, [[0, .45, 'C'], [1, .45, 'C'], [2, .45, 'C'], [3, .45, 'C']], { center: 60, n: 3, v: 58 }), lo: 50, hi: 81 },
  { kind: 'tuba', role: 'Tuba', seat: DX.tuba, play: m => accomp(m, 'bass2', { low: 30, v: 78 }), lo: 28, hi: 55 },
  { kind: 'drums', role: 'Drums', seat: DX.drums, play: (m, i, n) => kit(['K.S.K.Ss', 'K.S.K.S.'])(m, i === n - 1 ? 'K.S.CCC.' : 'K.S.Kttg'), level: -6 },
]);
E.dixieland = [
  (() => { const t = tr(pickup(tune('C', '4/4', '1/4', `C E F|"C"G4-|G C E F|"C"G4-|G C E F|"C"G2 E2|"C"C2 E2|"G7"D4-|D E E D|"C"C3 C|"C7"E2 G G|"F"F4-|F2 E F|"C"G2 E2|"G7"C2 D2|"C"C4-|C`), 3), 5); return dixie({ id: 'saints', title: 'When the Saints Go Marching In', composer: 'Traditional (New Orleans)', opus: 'Street parade', bpm: 184, mood: 'lively', work: 'saints' }, [t, t, t, t, t, t], [0, 0, 'cl', 'tb', 'bj', 0]); })(),
  (() => { const m = midi('PineappleRag.mid', { from: 0, to: 296 }), r = only(m, 0), l = only(m, 1), dbl = f => ({ ...f, bar: 2, M: [2, 4] }), by = q => { const g = new Map(); for (const n of q.notes) { const k = n.b.toFixed(3); g.set(k, [...(g.get(k) || []), n]); } return [...g.values()]; };
    const mel = mono(r), low = finish({ ...clone(l), notes: by(l).map(a => a[0]).filter(n => Math.abs(n.b % 1) < .01).map(n => ({ ...n, l: .7 })) }), ch = finish({ ...clone(l), notes: by(l).filter(a => a.length > 1).flatMap(a => a.map(n => ({ ...n, l: .35 }))) }), inner = finish({ ...clone(r), notes: by(r).filter(a => a.length > 1).map(a => a.at(-2)) }), tb = finish({ ...clone(l), notes: by(l).filter((a, i) => a.length > 1 && Math.abs(a[0].b % 1 - .5) < .01).map(a => ({ ...a[0], l: .9 })) });
    const sec = Math.floor(m.len / 2);
    return group({ id: 'pineapple', title: 'Pineapple Rag', composer: 'Scott Joplin', opus: '1908, for the band', bpm: 88, mood: 'lively', work: 'pineapple', venue: 'club' }, [{ kind: 'trumpet', role: 'Trumpet', seat: DX.cornet, m: dbl(lift(mapN(mel, n => Math.floor(n.b / 32) % 3 === 2 ? null : n), 57, 82)), stand: false }, { kind: 'clarinet', role: 'Clarinet', seat: DX.clarinet, pan: -.4, m: dbl(mapN(fit(mel, 60, 89), n => Math.floor(n.b / 32) % 3 === 2 ? { ...n, v: 86 } : null).notes.length ? finish({ ...clone(mel), notes: [...mapN(fit(mel, 60, 89), n => Math.floor(n.b / 32) % 3 === 2 ? { ...n, v: 86 } : null).notes, ...fit(inner, 60, 84).notes.filter(n => Math.floor(n.b / 32) % 3 !== 2)] }) : inner), stand: false }, { kind: 'trombone', role: 'Trombone', seat: DX.trombone, pan: .4, m: dbl(fit(legato(mono(tb), 1), 43, 65)), stand: false }, { kind: 'banjo', role: 'Banjo', seat: DX.banjo, pan: -.6, m: dbl(fit(ch, 50, 74)), stand: false }, { kind: 'tuba', role: 'Tuba', seat: DX.tuba, pan: .6, m: dbl(fit(low, 28, 50)), stand: false }, { kind: 'drums', role: 'Drums', seat: DX.drums, m: kit(['K.S.', 'KsS.'])({ ...dbl(m), len: sec * 2 }, 'KSC.'), stand: false, level: -8 }]); })(),
  (() => { const a = tune('Bb', '4/4', '1/8', `"Bb"F2 _A=A c3 B|"Bb7"d2 _dc B4|"Eb7"_d2 cB G3 B|"Bb"=d6 z2|"F7"c2 _B=B c2 A2|"F7"F2 A2 c4|"Bb"d2 _d=d f2 d2|"F7"c8|"Bb"F2 _A=A c3 B|"Bb7"d2 fd B4|"Eb7"g2 fd _d2 c2|"Edim7"B4 G4|"Bb"F2 B2 d3 c|"G7"=B2 d2 f4|"C7"_e2 c2 "F7"A2 c2|"Bb"B8`); return dixie({ id: 'levee-moon', title: 'Levee Moon', composer: FR, opus: 'Original slow blues', bpm: 76, mood: 'calm', swing: .14 }, [a, a, a, a], [0, 'cl', 'tb', 0]); })(),
];

// ---- Tango quintet ---------------------------------------------------------------------------
const TG = { accordion: seat(-.55, -.72, -.10, {}), vn1: seat(.50, -1.00, .16, her([.42, .03, .05])), vn2: seat(1.45, -.62, .36), piano: seat(-.60, 1.35, -.50, { scale: .95 }), bass: seat(1.75, .85, .30) };
const tango = (o, sections, lead, style = 'tango') => band({ venue: 'club', ...o }, sections, [
  { kind: 'violin', id: 'vn1', role: 'Violin I', seat: TG.vn1, play: (m, i) => lead[i] === 'v' || lead[i] === 't' ? lift(mono(m), 62, 90) : counter(m, 74) },
  { kind: 'violin', id: 'vn2', role: 'Violin II', seat: TG.vn2, level: -8, play: (m, i) => lead[i] === 't' ? thirds(m, 57, 82) : counter(m, 67) },
  { kind: 'accordion', role: 'Accordion', seat: TG.accordion, play: (m, i) => { const R = lead[i] === 'a' ? lift(mono(m), 60, 86) : lead[i] === 't' ? short(accomp(m, style, { center: 67, n: 3, v: 62 }), .7) : accomp(m, 'hold', { center: 65, n: 3, v: 50 }); return layer(mapN(R, n => n.p < 57 ? null : { ...n, voice: 1 }), mapN(accomp(m, style, { center: 50, n: 2, low: 36, v: 50 }), n => n.p > 55 ? null : { ...n, voice: 2 })); } },
  { kind: 'piano', role: 'Piano', seat: TG.piano, level: -8, play: (m, i) => accomp(m, i % 3 === 2 ? 'arp4' : style, { center: 60, n: 3, low: 36, v: 66 }) },
  { kind: 'bass', role: 'Double Bass', technique: 'pizz', seat: TG.bass, play: m => accomp(m, style === 'milonga' || style === 'habanera' ? [[0, .7, 'R'], [.75, .2, 'R'], [1, .5, 'F'], [1.5, .4, 'R']] : [[0, .8, 'R'], [2, .8, 'F'], [3, .8, 'R']], { low: 29, v: 80 }), lo: 28, hi: 55 },
]);
E.tango = [
  (() => { const p = y => tune('Gm', '4/4', '1/8', y), a = p(`"Gm"d2 z B AG ^FG|"Gm"B4 G4|"D7"A2 z ^F D2 F2|"Gm"G6 z2|"Gm"d2 z B cd =ef|"Cm"g4 _e4|"D7"d2 c2 AB c^F|"Gm"G6 z2`), b = p(`"Cm"_e3 d c2 e2|"F7"c3 B A4|"Bb"d3 c B2 d2|"G7"=B3 A G4|"Cm"c2 _ed c2 G2|"Gm"B2 dc B2 G2|"D7"A2 ^FA c2 _ed|"Gm"d2 B2 G4`), c = tr(p(`"Gm"g6 fe|"Cm"_e4 d2 c2|"F7"f6 ed|"Bb"d4 c2 B2|"Cm"_e6 dc|"Gm"d4 B2 G2|"D7"A2 B2 c2 ^F2|"Gm"G8`), 0); return tango({ id: 'corner-lamp', title: 'Corner Lamp', composer: FR, opus: 'Original tango', bpm: 122, mood: 'dramatic' }, [a, a, b, a, c, b, a, a], ['a', 't', 'v', 'a', 'v', 'a', 't', 't']); })(),
  (() => { const p = y => tune('Dm', '2/4', '1/16', y), a = p(`"Dm"A2df a2gf|e2fd A4|"Gm"B2dg b2ag|"Dm"f2ge d4|"A7"^c2eg "Dm"f2ed|"Gm"g2fe d2B2|"A7"A2^ce g2fe|"Dm"d4 z4`), b = p(`"D"^f2fa f2ed|"D"A2d2 ^f4|"A7"e2eg e2d^c|A2^c2 e4|"A7"g2ga g2^fe|^c2e2 g4|"A7"a2ge ^c2A2|"D"d4 z4`); return tango({ id: 'river-milonga', title: 'Milonga of the Tin Houses', composer: FR, opus: 'Original milonga', bpm: 96, mood: 'lively' }, [a, a, b, b, a, a, b, a], ['a', 'v', 't', 'a', 'v', 'a', 't', 't'], 'milonga'); })(),
  (() => { const a = tune('Bb', '3/4', '1/4', `"Bb"F F>B|"F7"B A2|E E>G|"Bb"G F2|"Bb"D G>F|"F7"F E2|"F7"E D C|"Bb"G F2`), b = tune('Bb', '3/4', '1/4', `"Bb"d c B|"Eb"A/G/ c2|"F7"c B G|"Bb"E/F/ B2|"Bb"d/B/ B/F/ F/D/|"F7"E/c/ c2|"F7"c d>c|"Bb"c B2`); void a; void b; const p = y => tune('Em', '3/4', '1/8', y), c = p(`"Em"B4 e2|g3 f e2|"Am"c4 e2|"Em"B6|"Am"A2 c2 e2|"Em"g2 e2 B2|"F#7"^A2 c2 e2|"B7"^d6|"Em"B4 e2|"E7"^g3 f e2|"Am"a4 g2|"D7"f6|"G"d2 g2 b2|"C"a2 e2 c2|"B7"B2 A2 ^D2|"Em"E6`), d = p(`"G"b4 a2|"D7"a3 g f2|"C"g4 e2|"G"d6|"Am"c2 e2 a2|"Em"g2 e2 B2|"B7"f3 e ^d2|"Em"e6`); return tango({ id: 'vals-balcony', title: 'Vals for an Empty Balcony', composer: FR, opus: 'Original vals criollo', bpm: 144, mood: 'lyrical' }, [c, d, c, d, c], ['a', 'v', 'v', 't', 't'], 'waltz'); })(),
];

// ---- Klezmer ------------------------------------------------------------------------------------
const KZ = { clarinet: seat(0, -.78, 0), violin: seat(1.05, -.42, .26, her([.13, .26, .24])), accordion: seat(-1.05, -.45, -.25), dulcimer: seat(1.55, .85, .42, her([.42, .27, .10])), bass: seat(-1.05, .85, -.20) };
const klez = (o, sections, lead, style) => band(o, sections, [
  { kind: 'clarinet', role: 'Clarinet', seat: KZ.clarinet, play: (m, i) => lead[i] === 'v' ? counter(m, 67) : lift(grace(mono(m), n => n.l >= .9, { d: .1, pcs: SC(m.k) }), 60, 86) },
  { kind: 'violin', role: 'Violin', seat: KZ.violin, play: (m, i) => lead[i] === 'v' ? lift(mono(m), 60, 88) : lead[i] === 't' ? thirds(m, 57, 84) : accomp(m, m.bar === 4 ? 'chop' : style === 'waltz' ? [[1, .3, 'c'], [2, .3, 'c']] : 'chop2', { center: 65, n: 2, v: 56 }), lo: 55, hi: 90 },
  { kind: 'accordion', role: 'Accordion', seat: KZ.accordion, level: -4, play: (m, i) => layer(mapN(lead[i] === 't' ? lift(mono(m), 60, 86) : accomp(m, style, { center: 65, n: 3, v: 58 }), n => n.p < 57 ? null : { ...n, voice: 1 }), mapN(accomp(m, style, { center: 50, n: 2, low: 36, v: 54 }), n => n.p > 55 ? null : { ...n, voice: 2 })) },
  { kind: 'dulcimer', role: 'Cimbalom', seat: KZ.dulcimer, level: -6, play: (m, i) => lead[i] === 'v' ? lift(tremolo(counter(m, 69), .25, 1), 55, 81) : accomp(m, m.bar === 3 ? 'waltzarp' : 'arp2', { center: 64, n: 3, low: 50, v: 58 }), lo: 50, hi: 83 },
  { kind: 'bass', role: 'Double Bass', technique: 'pizz', seat: KZ.bass, play: m => accomp(m, m.bar === 3 ? 'bass1' : m.bar === 2 ? [[0, .8, 'R'], [1, .8, 'F']] : 'bass2', { low: 29, v: 80 }), lo: 28, hi: 55 },
]);
E.klezmer = [
  (() => { const p = y => tune('Gm', '4/4', '1/8', y), a = p(`"D"D2 D3 ^F _ED|^F2 F3 A GF|"Gm"G2 G3 B AG|"D"^F2 _E/D/E D4`), b = p(`"D"^F F2 _E DD D2|"Cm"_E E2 D CC C2|"Cm"C _E3/2 D/ C CC G2|"D"^F2 _E/D/E D4`.replace('_E3/2 D/ C CC', '_E3/2D/C C')), c = p(`"Gm"G4 G4|B2 B2 d2 d2`), d = p(`"Gm"GG B3/2A/ GB AG|GG B3/2A/ GB AG|"Cm"AA c3/2B/ Ac BA|AA c3/2B/ Ac BA|"D"A2 A2 d4|DD DD d4|"D"zD DD BA G^F|"Gm"G6 z2`); const A = cat(a, a, b, b, c, d); return klez({ id: 'hava-nagila', title: 'Hava Nagila', composer: 'Traditional (Hasidic nigun)', opus: 'Text by A. Z. Idelsohn, 1918', bpm: 116, tempi: [[64, 138], [128, 156]], mood: 'lively' }, [A, A, A], ['c', 'v', 't'], 'oompah'); })(),
  (() => { const p = y => tune('Dm', '3/4', '1/8', y), a = p(`"Dm"A4 ^GA|f4 e2|"Gm"d4 c2|"A7"B2 A4|"Dm"d4 ^cd|"Gm"g4 f2|"A7"e2 ^c2 e2|"Dm"d6|"F"a4 gf|"C7"g4 fe|"Gm"f4 ed|"A7"e4 A2|"Dm"d2 f2 a2|"Gm"b2 a2 g2|"A7"f2 e2 ^c2|"Dm"d6`); return klez({ id: 'grandmothers-waltz', title: 'Grandmother’s Kitchen Waltz', composer: FR, opus: 'Original', bpm: 108, mood: 'lyrical' }, [a, a, a, a], ['c', 'v', 'c', 't'], 'waltz'); })(),
  (() => { const p = y => tune('Gm', '2/4', '1/16', y), a = p(`"D"d2^fd _e2dc|d2A2 d4|"D"^f2af g2fe|"D"d2A2 d4|"Gm"g2bg "Cm"a2gf|"Gm"g2d2 B2d2|"Cm"cdec "D"A2^F2|"D"D4 D4`), b = p(`"Gm"g2g2 gfed|"Cm"_e2e2 edcB|"D"A2d2 cBA2|"Gm"B2G2 G4|"Gm"gabg "F"fgaf|"Eb"_efge "D"d2A2|"D"dcBA cBAG|"D"^F2A2 D4`); return klez({ id: 'broken-chair', title: 'Freylekhs for a Broken Chair', composer: FR, opus: 'Original wedding dance', bpm: 132, mood: 'lively' }, [a, a, b, b, a, a, b, b, a, a], ['c', 'c', 'v', 'v', 't', 'c', 'v', 't', 'c', 't'], 'polka'); })(),
];

// ---- Bluegrass -------------------------------------------------------------------------------------
const BG = { violin: seat(1.10, -.40, .26, her([.20, .28, .42])), mandolin: seat(-.55, -.70, -.12), banjo: seat(.32, -.72, .08), steelguitar: seat(-1.35, -.10, -.34), bass: seat(.05, .75, 0) };
const grass = (o, sections, lead, slow) => band(o, sections, [
  { kind: 'violin', role: 'Fiddle', seat: BG.violin, play: (m, i) => lead[i] === 'f' || lead[i] === 'a' ? lift(mono(m), 62, 90) : slow ? counter(m, 74) : null, lo: 55, hi: 93 },
  { kind: 'banjo', role: 'Banjo', seat: BG.banjo, level: -4, play: (m, i) => lead[i] === 'b' ? fit(under(lift(mono(m), 57, 81), accomp(m, 'roll', { center: 60, low: 50, v: 56 }), { max: 2 }), 50, 81) : accomp(m, slow ? 'arp4' : [[0, .5, 'R'], [.5, .5, '1'], [1, .5, '3'], [1.5, .5, '2'], [2, .5, 'F'], [2.5, .5, '3'], [3, .5, '1'], [3.5, .5, '2']], { center: 62, low: 50, v: 56 }), lo: 50, hi: 81 },
  { kind: 'mandolin', role: 'Mandolin', seat: BG.mandolin, play: (m, i) => lead[i] === 'm' ? lift(slow ? tremolo(mono(m), .125, 1) : mono(m), 60, 88) : lead[i] === 'a' ? thirds(m, 58, 86) : accomp(m, 'chop', { center: 68, n: 3, v: 62 }), lo: 55, hi: 90 },
  { kind: 'steelguitar', role: 'Guitar', seat: BG.steelguitar, level: -4, play: (m, i) => lead[i] === 'g' ? lift(mono(m), 52, 76) : accomp(m, 'cut', { center: 58, n: 3, low: 40, v: 62 }), lo: 40, hi: 78 },
  { kind: 'bass', role: 'Double Bass', technique: 'pizz', seat: BG.bass, play: m => accomp(m, 'bass2', { low: 29, v: 80 }), lo: 28, hi: 55 },
]);
E.bluegrass = [
  grass({ id: 'soldiers-joy-band', title: 'Soldier’s Joy', composer: 'Traditional (Britain and America)', opus: 'Fiddle tune', bpm: 212, mood: 'lively', work: 'soldiersjoy' }, [T.SOLDIER, T.SOLDIER, T.SOLDIER, T.SOLDIER], ['f', 'b', 'm', 'a']),
  grass({ id: 'red-river-band', title: 'Red River Valley', composer: 'Traditional (North America)', opus: 'Folk song', bpm: 92, mood: 'lyrical', work: 'redriver' }, [T.REDRIVER, T.REDRIVER, T.REDRIVER], ['m', 'f', 'a'], true),
  (() => { const p = y => tune('G', '4/4', '1/8', y), a = p(`"G"dB GB dg dB|gfed BAGB|"C"cege "G"dBGB|"D7"AGAB AF D2|"G"dBGB dgdB|gfed BAGB|"C"ceg2 "D7"fefd|"G"g2 G2 G4`), b = p(`"Em"efgf edBd|egbg e2 z2|"C"cegc' "G"bgdB|"D7"ABcd e2f2|"Em"efgf edBd|"Em"gfed BAGE|"C"cBAG "D7"FGAF|"G"G2 g2 G4`); return grass({ id: 'gravel-road', title: 'Gravel Road Breakdown', composer: FR, opus: 'Original', bpm: 232, mood: 'lively' }, [a, a, b, b, a, b, a, b, a], ['b', 'f', 'f', 'm', 'g', 'b', 'm', 'a', 'a']); })(),
];

// ---- Session of Irish music -----------------------------------------------------------------------------
const CS = { tinwhistle: seat(.45, -.70, .10, her([.10, .27, .18])), violin: seat(1.30, -.30, .34), accordion: seat(-.55, -.66, -.14, her([.38, .20, .07])), steelguitar: seat(-1.40, -.10, -.36) };
const session = (o, sections, lead, style) => band(o, sections, [
  { kind: 'tinwhistle', role: 'Tin Whistle', seat: CS.tinwhistle, level: -8, play: (m, i) => lead[i].includes('w') ? lift(grace(mono(m), (n, j) => n.l >= .99 && j % 2 === 0, { d: .08, pcs: SC(m.k) }), 74, 98) : null },
  { kind: 'violin', role: 'Fiddle', seat: CS.violin, play: (m, i) => lead[i].includes('f') ? lift(mono(m), 57, 88) : lead[i].includes('w') && !style.includes('cut') ? counter(m, 67) : null },
  { kind: 'accordion', role: 'Accordion', seat: CS.accordion, level: -4, play: (m, i) => layer(mapN(lead[i].includes('a') ? lift(mono(m), 60, 86) : accomp(m, 'hold', { center: 65, n: 2, v: 46 }), n => ({ ...n, voice: 1 })), mapN(accomp(m, 'bass1', { low: 36, v: 50 }), n => ({ ...n, voice: 2 }))) },
  { kind: 'steelguitar', role: 'Guitar', seat: CS.steelguitar, level: -4, play: m => accomp(m, style, { center: 57, n: 3, low: 38, v: 60 }), lo: 40, hi: 78 },
]);
const rock = (m, h) => W.harmony(m, h);
E.celtic = [
  (() => { const s = rock(fit(T.SWALLOW, 60, 88), `Am|Am|G|G|Am|Am|Am G|G Am|Am|Am|G|G|Am|Am|Am G|G Am|Am|Am|G|G|Am|Am|Am G|G Am|Am|Am|G|G|Am|Am|Am G|G Am`), u = rock(T.MUNSTER, `Am G|Am G|Am|Am G|Am G|Am G|Am|G Am|Am G|Am G|Am|Am G|Am G|Am G|Am|G Am|Am|G|G|Am G|Am|G|G|G|Am|G|G|Am G|Am|G|G|G`); return session({ id: 'reels', title: 'The Swallow’s Tail and The Star of Munster', composer: 'Traditional (Ireland)', opus: 'Reels', bpm: 204, mood: 'lively' }, [s, s, u, u, s], ['f', 'wfa', 'w', 'wfa', 'wfa'], 'cut'); })(),
  session({ id: 'planxty', title: 'Planxty Irwin', composer: 'Turlough O’Carolan', opus: 'Harp tune, early 18th century', bpm: 88, mood: 'calm', work: 'irwin' }, [T.IRWIN, T.IRWIN, T.IRWIN], ['w', 'f', 'wfa'], 'waltzarp'),
  (() => { const m = tune('Dmix', '6/8', '1/8', `|:F2D DED|DEF GFG|A3 cAG|ABd cAG|F2D DED|DEF GFG|AdB cde|d3 d3:||:f2d dcd|dfa agf|e2c cBc|edf gfe|f2d dcd|dfa agf|gfe cde|d3 d3:||:fdf ece|dcA cAG|F2D DED|DEF GFG|ABA cAG|AdB cde|fed cde|d3 d3:|`.replace(/F/g, '^F').replace(/\^F(?=[^|]*)/g, 'F')), h = 'D|D G|D C|D C|D|D G|D C|D'; return session({ id: 'banish-misfortune', title: 'Banish Misfortune', composer: 'Traditional (Ireland)', opus: 'Jig, O’Neill’s No. 776', bpm: 172, mood: 'lively' }, [rock(m, [...Array(2).fill(h), ...Array(2).fill('D|D|C|C|D|D|C|D'), ...Array(2).fill('D C|D C|D|D G|D C|D C|C|D')].join('|')), rock(m, [...Array(2).fill(h), ...Array(2).fill('D|D|C|C|D|D|C|D'), ...Array(2).fill('D C|D C|D|D G|D C|D C|C|D')].join('|'))], ['wf', 'wfa'], 'jig'); })(),
];

// ---- Andean -------------------------------------------------------------------------------------------------
const AN = { panflute: seat(-.10, -.76, 0, {}), quena: seat(.85, -.55, .20, her([.44, .10, .12])), charango: seat(-1.00, -.45, -.24), steelguitar: seat(1.65, .05, .40) };
const andes = (o, sections, lead, style) => band(o, sections, [
  { kind: 'panflute', role: 'Panpipes', seat: AN.panflute, play: (m, i) => lead[i].includes('p') ? lift(mono(m), 67, 96) : null },
  { kind: 'quena', role: 'Quena', seat: AN.quena, play: (m, i) => lead[i].includes('q') ? lift(grace(mono(m), n => n.l >= 1.5, { up: -1, pcs: SC(m.k) }), 67, 91) : lead[i].includes('p') ? thirds(m, 67, 91) : null, level: -2 },
  { kind: 'charango', role: 'Charango', seat: AN.charango, level: -4, play: (m, i) => lead[i].includes('c') ? lift(tremolo(mono(m), .125, 1), 67, 90) : accomp(m, style, { center: 74, n: 4, low: 67, v: 60 }), lo: 67, hi: 91 },
  { kind: 'steelguitar', role: 'Guitar', seat: AN.steelguitar, level: -2, play: m => accomp(m, m.bar === 2 ? 'polka' : 'oompah', { center: 57, n: 3, low: 40, v: 64 }), lo: 40, hi: 78 },
]);
E.andean = [
  andes({ id: 'condor-band', title: 'El Cóndor Pasa', composer: 'Daniel Alomía Robles', opus: 'From the zarzuela, 1913', bpm: 84, mood: 'lyrical', work: 'condor' }, [T.CONDOR, T.CONDOR], ['q', 'p'], 'strum'),
  (() => { const p = y => tune('Am', '2/4', '1/16', y), a = p(`"Am"a2c'a g2eg|a2ge a4|"C"g2ge c2de|"G"g2ed "Am"c4|"F"a2ga c'2ag|"C"e2ge g4|"G"d2eg "Am"edcA|"Am"A2A2 A4`), b = p(`"F"c'2c'a f2ac'|"C"c'2ag e4|"G"d'2d'b g2bd'|"C"c'2ge g4|"F"a2c'a "G"g2bg|"Am"e2ge c2de|"G"g2ed "E7"e2^g2|"Am"a2e2 a4`); return andes({ id: 'potato-market', title: 'Potato Market Huayno', composer: FR, opus: 'Original', bpm: 112, mood: 'lively' }, [a, a, b, b, a, a, b, a, a], ['p', 'q', 'pq', 'p', 'c', 'q', 'pq', 'c', 'pq'], 'huayno'); })(),
  (() => { const a = tune('Em', '6/8', '1/8', `"Em"E3 G2A|B6|"G"d3 B2A|G6|"C"E2G c2B|"G"B2A G3|"B7"^F2A B2^D|"Em"E6`), b = tune('Em', '6/8', '1/8', `"C"e3 g2e|"G"d3 B3|"C"e2g e2d|"G"B6|"Am"c2e d2c|"Em"B2G E3|"B7"^F2A B2^D|"Em"E6`); return andes({ id: 'cold-lake', title: 'Song for a Cold Lake', composer: FR, opus: 'Original yaraví', bpm: 76, mood: 'calm' }, [a, b, a, b, a], ['q', 'q', 'p', 'pq', 'q'], [[0, 1.5, 'C'], [1.5, 1.4, 'C']]); })(),
];

// ---- Sankyoku ---------------------------------------------------------------------------------------------------
const SK = { shakuhachi: seat(1.10, -.45, .26), koto: seat(-.10, -.50, 0, her([.40, .10, .16])), shamisen: seat(-1.25, -.40, -.26, her([.13, .17, .36])) };
const TIE = (a, b, c) => [{ kind: 'shakuhachi', role: 'Shakuhachi', seat: SK.shakuhachi, m: a, stand: false }, { kind: 'koto', role: 'Koto', seat: SK.koto, m: b, tuning: undefined, stand: false, level: 2 }, { kind: 'shamisen', role: 'Shamisen', seat: SK.shamisen, m: c, stand: false, level: -2 }];
const tuned = parts => { for (const p of parts) if (p.kind === 'koto') { const c = new Map(); for (const n of p.m.notes) c.set(n.p, (c.get(n.p) || 0) + 1); p.tuning = [...c].sort((a, b) => b[1] - a[1]).slice(0, 13).map(e => e[0]).sort((a, b) => a - b); } return parts; };
const breath = m => { const l = mono(m), o = []; for (const n of l.notes) { const q = o.at(-1); if (n.l < .6 && Math.abs(n.b % 1) > .01 && q) { q.l = n.b + n.l - q.b; continue; } o.push({ ...n }); } return finish({ ...l, notes: o }); };
E.sankyoku = [
  (() => { const m = midi('JPM040-Kuro-Kami.mid'), t = mono(m); return group({ id: 'kurokami-trio', title: 'Kurokami (Black Hair)', composer: 'Traditional (Japan)', opus: 'Jiuta, for three', bpm: 88, mood: 'calm', work: 'kurokami' }, tuned(TIE(fit(breath(t), 65, 91), fit(m, 48, 86), fit(tr(mapN(t, n => Math.abs(n.b % 1) < .01 ? n : null), -5 - 7), 50, 77)))); })(),
  (() => { const m = midi('JPM096-Echigo-Jishi-hiragana.mid'), t = mono(m), a = cat(t, t); return group({ id: 'echigo-trio', title: 'Echigo-jishi', composer: 'Traditional (Japan)', opus: 'The lion dancers of Echigo', bpm: 100, mood: 'lively', work: 'echigo' }, tuned(TIE(fit(tr(cat({ ...t, notes: [] }, breath(t)), 12), 65, 91), a, fit(tr(a, -12), 50, 77)))); })(),
  (() => { const s = tune('C', '4/4', '1/4', `A A B2|A A B2|A B c B|A B/A/ F2|E C E F|E E/C/ B,2|A B c B|A B/A/ F2|E C E F|E E/C/ B,2|A A B2|A A B2|E F B/A/ F|E4`), k = divide(s, { unit: .5, min: 1 }), low = mapN(s, n => Math.abs(n.b % 2) < .01 ? { ...n, p: W.fold(n.p - 12, 50, 65), v: 66 } : null); return group({ id: 'sakura', title: 'Sakura', composer: 'Traditional (Japan)', opus: 'Cherry blossoms, with variations', bpm: 76, mood: 'lyrical' }, tuned(TIE(cat(s, tr(s, 0), { ...s, notes: [] }, tr(s, 12)).notes.length ? fit(cat({ ...s, notes: [] }, s, { ...s, notes: [] }, tr(s, 12)), 62, 91) : s, cat(layer(s, low), layer(k, low), layer(divide(s, { unit: .25, min: 1 }), low), layer(k, low)), fit(cat({ ...s, notes: [] }, low, tr(k, 0), layer(low)), 50, 77)))); })(),
];

// ---- Silk and bamboo ------------------------------------------------------------------------------------------------
const SB = { dizi: seat(.55, -.70, .10, {}), erhu: seat(-.55, -.62, -.10, her([.40, .06, .08])), pipa: seat(1.45, -.20, .36, her([.10, .22, .30])), guzheng: seat(-1.35, .35, -.42, her([.16, .26, .20])) };
const PENTA = m => W.scaleOf(m);
const silk = (o, sections, lead) => band(o, sections, [
  { kind: 'dizi', role: 'Dizi', seat: SB.dizi, level: -6, play: (m, i) => lead[i].includes('d') ? lift(i % 2 ? divide(mono(m), { unit: .5, min: 1.5, keep: 3 }) : grace(mono(m), n => n.l >= 1.5), 69, 95) : null },
  { kind: 'erhu', role: 'Erhu', seat: SB.erhu, play: (m, i) => lead[i].includes('e') ? lift(grace(mono(m), n => n.l >= 1, { up: -1 }), 62, 86) : null },
  { kind: 'pipa', role: 'Pipa', seat: SB.pipa, level: -4, play: (m, i) => lead[i].includes('p') ? lift(tremolo(mono(m), .125, 1.5), 57, 81) : lift(short(divide(mapN(mono(m), n => ({ ...n, v: 58 })), { unit: .5, min: 1 }), .9), 50, 74), lo: 45, hi: 81 },
  { kind: 'guzheng', role: 'Guzheng', seat: SB.guzheng, level: -6, play: m => accomp(m, m.bar === 2 ? 'arp2' : 'arp4', { center: 60, low: 40, v: 60 }), lo: 38, hi: 86 },
]);
E.silkbamboo = [
  silk({ id: 'molihua-ensemble', title: 'Mo Li Hua (Jasmine Flower)', composer: 'Traditional (Jiangsu)', opus: 'Folk song', bpm: 80, mood: 'lyrical', work: 'molihua' }, [tr(T.MOLIHUA, 2), tr(T.MOLIHUA, 2), tr(T.MOLIHUA, 2)], ['e', 'd', 'dep']),
  (() => { const p = y => tune('D', '2/4', '1/16', y), a = p(`"D"d2ed B2dB|"D"A2BA F4|"G"B2dB "A"A2FE|"D"F2AF D4|"D"A2Bd "Bm"e2dB|"G"d2BA "Em"B4|"A"ABAF "Em"E2FA|"D"D4 D4`), b = p(`"D"f2ff "Bm"f2ed|"G"d2ed B4|"D"A2dA "Bm"BAFA|"Em"E2FA B4|"D"f2af "A"e2fe|"G"d2Bd "D"A4|"Em"BdBA "A"F2E2|"D"D4 D4`); return silk({ id: 'teahouse', title: 'Second Pot of Tea', composer: FR, opus: 'Original, in the sizhu manner', bpm: 104, mood: 'lively' }, [a, b, a, b, a, b, a, b, a], ['d', 'e', 'p', 'de', 'e', 'dp', 'p', 'de', 'dep']); })(),
  (() => { const p = y => tune('G', '4/4', '1/8', y), a = p(`"Em"E4 G2 A2|"Em"B6 dB|"C"A2 GA "D"D4|"Em"E8|"G"d4 e2 d2|"C"B2 AG "Am"A4|"C"G2 EG "D"A2 B2|"Em"E8`), b = p(`"G"g4 e2 d2|"Em"e2 dB "D"d4|"C"e2 g2 "G"d2 B2|"Am"A8|"Em"B2 d2 e2 dB|"C"A2 GE "G"G4|"Am"A2 BA "D"G2 D2|"Em"E8`); return silk({ id: 'rain-canal', title: 'Rain on the Canal', composer: FR, opus: 'Original', bpm: 66, mood: 'calm' }, [a, b, a, b], ['e', 'd', 'p', 'de']); })(),
];

// ---- Hindustani -----------------------------------------------------------------------------------------------------------
const HN = { sitar: seat(.55, -.62, .10), bansuri: seat(-.42, -.70, -.06, her([.52, .28, .06])), tabla: seat(-1.35, -.28, -.34), tanpura: seat(1.45, .15, .34, her([.42, .07, .20])) };
const theka = (m, pat, unit = .5) => ({ ...strokes(Array.from({ length: Math.ceil(m.len / (pat.length * unit)) }, () => pat).join('').slice(0, Math.round(m.len / unit)), TB, unit, m.M), len: m.len, bar: m.bar, M: m.M });
const drone = m => finish({ ...clone(m), notes: Array.from({ length: Math.floor(m.len / 4) }, (_, i) => [[43, 0], [48, 1], [48, 2], [36, 3]].map(([p, d]) => ({ b: i * 4 + d, l: 4, p, v: p === 36 ? 62 : 54 }))).flat() });
const hind = (o, sections, lead, pats) => band(o, sections, [
  { kind: 'sitar', role: 'Sitar', seat: HN.sitar, play: (m, i) => lead[i].includes('s') ? lift(grace(m, n => n.l >= 1.5, { up: -1 }), 43, 74) : null },
  { kind: 'bansuri', role: 'Bansuri', seat: HN.bansuri, play: (m, i) => lead[i].includes('b') ? lift(grace(m, n => n.l >= 1, { d: .12, up: -1 }), 60, 86) : null },
  { kind: 'tabla', role: 'Tabla', seat: HN.tabla, play: (m, i) => pats[i] ? theka(m, pats[i]) : null },
  { kind: 'tanpura', role: 'Tanpura', seat: HN.tanpura, level: -8, play: m => drone(m) },
]);
const TH = 'D-I-I-D-D-I-I-D-D-T-T-N-N-I-I-D-', TH2 = 'DDttDDTnDDttDDTnNNttNNTnDDttDDIn', KE = 'G-nkN-gn';
E.hindustani = [
  (() => { const p = y => tune('Clyd', '4/4', '1/8', y), al = p(`B,3 D E4|D2 B,2 C4|E2 F2 A2 G2|F2 E2 D4|G2 F2 E2 D2|B,2 D2 C4|C8|z8`), g = p(`G2 F2 E2 D2|E2 F2 G2 z2|A2 GF E2 D2|B,2 D2 C2 z2|E2 F2 A2 B2|c2 B2 A2 G2|F2 GF E2 D2|B,2 D2 C2 z2`), t = p(`B,DEF GFED|EFAB cBAG|FABd cBAF|GFED B,DC2|EFAF EFAF|GABA GFED|cBAG FEDB,|DEDB, C4`); return hind({ id: 'yaman-gat', title: 'Raga Yaman — Alap and Gat', composer: 'Traditional raga', opus: 'Realisation written for this recital', bpm: 60, tempi: [[32, 126], [160, 150]], mood: 'lyrical' }, [al, g, g, t, g, t, t, g], ['sb', 's', 'b', 's', 'sb', 'b', 's', 'sb'], [0, TH, TH, TH2, TH, TH2, TH2, TH]); })(),
  (() => { const p = y => tune('Cdor', '4/4', '1/8', y), a = p(`G2 GF _E2 F2|G2 B2 c4|B2 cB G2 F2|_E2 F2 D2 C2|G2 GF _E2 F2|G2 B2 c4|d2 cB G2 F2|_E2 D2 C4`), b = p(`c2 d_e d2 c2|B2 c2 G4|B2 cB AG F2|G8|c2 d_e f2 e2|d2 c2 B2 G2|F2 GF _E2 D2|C8`), t = p(`C_EFG FG B2|GBcd cBG2|c_ede dcBG|FGFE FEDC`.replace(/E/g, '_E').replace(/__E/g, '_E')); return hind({ id: 'monsoon', title: 'First Monsoon Cloud', composer: FR, opus: 'Original dhun', bpm: 144, mood: 'lively' }, [a, a, b, a, t, t, b, t, t, a], ['b', 's', 'b', 'sb', 's', 'b', 'sb', 's', 'b', 'sb'], Array(10).fill(KE.split('').join('-').replace(/-(?=-)/g, '-')).map((_, i) => i > 3 ? 'GtnkNkgn' : 'G-n-N-gn')); })(),
  (() => { const p = y => tune('Cphr', '4/4', '1/8', y), a = p(`C8|D3 E D2 C2|E2 F2 G4|F2 E2 D4|G4 A2 G2|F2 G2 E4|D2 E2 F2 E2|C8`), b = p(`G4 A2 B2|c6 B2|A2 B2 G4|F2 A2 G4|E2 G2 F2 E2|D2 F2 E2 D2|C2 D2 E2 D2|C8`); return hind({ id: 'last-lamp', title: 'Last Lamp of the Evening', composer: 'Traditional raga (Bhairavi)', opus: 'Realisation written for this recital', bpm: 60, mood: 'calm', free: .06 }, [a, b, a, b], ['b', 's', 'sb', 'sb'], [0, 0, 'D---I---N---T-n-', 'D---I---N---T-n-']); })(),
];

// ---- West African ----------------------------------------------------------------------------------------------------------
const WA = { kora: seat(.75, -.62, .14), balafon: seat(-.55, -.60, -.08), dj: seat(.05, .55, 0, her([.50, .30, .08])), dj2: seat(-1.50, .15, -.30) };
const loop = (m, g) => { const r = rep(g, Math.ceil(m.len / g.len)); return finish({ ...r, notes: r.notes.filter(n => n.b < m.len - 1e-6), len: m.len, bar: m.bar, M: m.M }); };
const drums2 = (m, pat, unit) => ({ ...strokes(Array.from({ length: Math.ceil(m.len / (pat.length * unit)) }, () => pat).join('').slice(0, Math.round(m.len / unit)), DJ, unit, m.M), len: m.len, bar: m.bar, M: m.M });
const PEN = [48, 50, 53, 55, 57, 60, 62, 65, 67, 69, 72, 74, 77, 79], near = m => mapN(m, n => ({ ...n, p: PEN.reduce((a, b) => Math.abs(b - n.p) < Math.abs(a - n.p) ? b : a) }));
const west = (o, sections, lead, g, bg, pat, unit) => band(o, sections, [
  { kind: 'kora', role: 'Kora', seat: WA.kora, play: (m, i) => lead[i].includes('k') ? layer(loud(loop(m, g), -12), lift(m, 60, 81)) : loop(m, g), lo: 41, hi: 81 },
  { kind: 'balafon', role: 'Balafon', seat: WA.balafon, play: (m, i) => lead[i] === '0' ? null : near(lead[i].includes('b') ? lift(mono(m), 60, 79) : loop(m, bg)) },
  { kind: 'djembe', id: 'djembe', role: 'Djembe', seat: WA.dj, level: -4, play: (m, i) => lead[i] === '0' ? null : drums2(m, pat[i % 2], unit) },
  { kind: 'djembe', id: 'djembe2', role: 'Second Djembe', seat: WA.dj2, level: -16, play: (m, i) => i < 2 ? null : drums2(m, pat[2], unit) },
]);
E.westafrican = [
  (() => { const p = y => tune('F', '4/4', '1/8', y), g = p(`F2 c2 A,2 F2|B,2 F2 D2 B2|C2 G2 E2 B2|F2 c2 A2 C2`), bg = p(`F2CF z CFA|F2DF z DFG|G2DG z GAG|F2CF z CFA`), a = p(`c4 A2 F2|d2 c2 A4|G2 A2 c2 d2|c4 z4`), b = p(`f2 dc A2 cA|d2 cA F2 GA|G2 Ac d2 cA|c2 AG F4`), z = p(`z8|z8|z8|z8`); return west({ id: 'homecoming', title: 'The Day Everyone Came Home', composer: FR, opus: 'Original', bpm: 112, mood: 'lively' }, [z, a, a, b, b, a, b, a, b, b, a], ['0', 'k', 'b', 'k', 'b', 'k', 'kb', 'b', 'k', 'b', 'kb'], g, bg, ['B--SB-TTB--SB-TT', 'B-tsS-tsB-TTS-S-', 'B---T-T-B---T-T-'], .25); })(),
  (() => { const p = y => tune('F', '6/8', '1/8', y), g = p(`F2C A,2C|D2A, F2A|C2G E2G|F2C A2F`), bg = p(`FCF AFC|FDF AFD|GDG cGD|FCF AFC`), a = p(`A3 c2A|F3 D3|G2A c2A|F3 z3`), b = p(`f3 d2c|A2c d3|c2A G2A|F3 C3`), z = p(`z6|z6|z6|z6`); return west({ id: 'cradle', title: 'Cradle Under the Mango Tree', composer: FR, opus: 'Original', bpm: 76, mood: 'calm' }, [z, a, b, a, b, a, b, a], ['0', 'k', 'k', 'b', 'kb', 'b', 'k', 'k'], g, bg, ['b--t--b-t--t', 'b--t-tb-t-t-', 'b-----b-----'], .25); })(),
  (() => { const p = y => tune('F', '12/8', '1/8', y), g = p(`D2A FAd C2G EGc|D2A FAd F2c A2C`), bg = p(`DFA dAF CGc GDG|DFA dAF GAG FDC`), a = p(`d2f d2A c2A G3|A2d f2d c2A D3`), b = p(`f3 g2f d2f c3|A2c d2c A2G D3`), c = p(`fdA fdA cAG cAG|dAF dAF GAc D3`), z = p(`z12|z12`); return west({ id: 'long-shadow', title: 'Long Shadow Dance', composer: FR, opus: 'Original in twelve', bpm: 168, mood: 'dramatic' }, [z, a, a, b, b, c, c, a, b, c, a, b, c, a], ['0', 'k', 'k', 'b', 'b', 'k', 'b', 'kb', 'kb', 'k', 'b', 'kb', 'b', 'kb'], g, bg, ['B-tS-tB-TT-t', 'B-TS-tB-TTst', 'B--T--B--T-T'], .5); })(),
];
module.exports = E;
