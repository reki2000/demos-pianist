'use strict';
/* Generic single-staff score strip for the string instruments whose
 * modules leave score drawing to the host (violin and cello — see their
 * INTERFACE.md). Guitar keeps its own engraved strip (guitar-score.js)
 * and the piano keeps PianoScore.
 *
 * One staff, scrolling with a fixed gold playhead, sounding notes in
 * gold — the same conventions as the piano score. Pitch spelling,
 * key signatures and flag counts reuse PianoScore's helpers so all
 * four instruments spell consistently. Clefs follow the module's
 * scoreConfig (violin: treble throughout; cello: bass/tenor/treble by
 * register, with clef-change glyphs inline). Fingering/bowing
 * annotations come from each module's scoreConfig.
 *
 * Like the piano score this is an automatic transcription from the
 * performance data, not a critical edition. */
window.StringScore = (() => {
const PS = window.PianoScore;
// Diatonic anchors (PianoScore.spellPitch: diatonic = octave*7+letter,
// C4 = 35). Bottom line of each clef, and the key-signature glyph
// positions in half steps below the top line.
const CLEFS = {
  treble: { bottom: 37, glyph: '𝄞', name: 'treble', sharps: [0, 3, -1, 2, 5, 1, 4], flats: [4, 1, 5, 2, 6, 3, 7] },  // E4..F5
  alto:   { bottom: 31, glyph: '𝄡', name: 'alto', sharps: [1, 4, 0, 3, 6, 2, 5], flats: [5, 2, 6, 3, 7, 4, 8] },     // F3..G4, C clef on 3rd line
  tenor:  { bottom: 29, glyph: '𝄡', name: 'tenor', sharps: [6, 2, 5, 1, 4, 0, 3], flats: [3, 0, 4, 1, 5, 2, 6] },    // D3..E4, C clef on 4th line
  bass:   { bottom: 25, glyph: '𝄢', name: 'bass', sharps: [2, 5, 1, 4, 7, 3, 6], flats: [6, 3, 7, 4, 8, 5, 9] },     // G2..A3
};
function keyGlyphs(fifths, clef) {
  const offsets = fifths < 0 ? CLEFS[clef].flats : CLEFS[clef].sharps;
  return Array.from({ length: Math.min(7, Math.abs(fifths || 0)) }, (_, i) => ({ symbol: fifths < 0 ? '♭' : '♯', halfSteps: offsets[i] }));
}
function drawClef(c, clef, x, top, gap, sc = 1, color = '#dfbe83') {
  c.save();
  c.translate(x, top + 2 * gap);
  c.scale(sc, sc);
  c.fillStyle = color;
  c.strokeStyle = color;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  if (clef === 'treble') {
    // G-clef: lower loop centered on G4 (+gap = +8), tall spire above staff, tail dot below
    c.beginPath();
    c.lineWidth = 2.0;
    c.moveTo(1.5, 9);
    c.bezierCurveTo(6.2, 8.5, 6.8, 2.5, 1.2, 2.0);
    c.bezierCurveTo(-5.5, 1.8, -6.5, 13.8, 0.8, 15.2);
    c.bezierCurveTo(7.2, 15.6, 8.2, 3.0, 0.6, -2.8);
    c.bezierCurveTo(-5.0, -7.2, -3.6, -21.5, 2.2, -26.5);
    c.bezierCurveTo(4.8, -28.5, 6.2, -24.5, 3.8, -19.5);
    c.bezierCurveTo(-1.0, -10.5, -1.2, 5.5, -0.4, 21.5);
    c.bezierCurveTo(0.0, 26.0, -5.2, 26.8, -6.2, 22.8);
    c.stroke();
    c.beginPath(); c.arc(-5.6, 22.0, 2.2, 0, Math.PI * 2); c.fill();
  } else if (clef === 'bass') {
    // F-clef: large head on F3 (-gap = -8), arch above top line, colon dots flanking F3 line
    c.beginPath(); c.arc(-3.5, -8, 3.2, 0, Math.PI * 2); c.fill();
    c.beginPath();
    c.lineWidth = 2.2;
    c.moveTo(-5.8, -9.5);
    c.bezierCurveTo(-5.5, -16.8, 6.2, -16.8, 6.8, -6.5);
    c.bezierCurveTo(7.2, 2.5, -1.5, 10.5, -7.2, 13.5);
    c.stroke();
    c.beginPath(); c.arc(10.5, -12, 1.6, 0, Math.PI * 2); c.arc(10.5, -4, 1.6, 0, Math.PI * 2); c.fill();
  } else {
    // C-clef: centred on C4 -- 4th line (tenor, -gap = -8) or middle line (alto)
    const yc = clef === 'alto' ? 0 : -8;
    c.fillRect(-7.5, yc - 16, 2.6, 32);
    c.fillRect(-3.6, yc - 16, 1.2, 32);
    c.lineWidth = 2.0;
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(-2.4, yc);
      c.bezierCurveTo(0.8, yc - 0.5 * s, 1.0, yc - 15.5 * s, 5.8, yc - 14.5 * s);
      c.bezierCurveTo(9.2, yc - 13.8 * s, 8.8, yc - 3.5 * s, 3.6, yc - 2.0 * s);
      c.stroke();
    }
  }
  c.restore();
}
// Clef per bar for songs whose clefFor() changes with register: dynamic
// programming over the bars, minimising ledger lines with a price on every
// change. A clef lasts at least two bars and only changes at a barline.
const CHANGE_COST = 6; // ledger lines a change must save, per change
function ledgerCount(dia, clef) {
  const bottom = CLEFS[clef].bottom;
  return dia > bottom + 8 ? Math.floor((dia - bottom - 8) / 2) : dia < bottom ? Math.floor((bottom - dia) / 2) : 0;
}
function planClefs(barNotes, clefs) {
  const bars = barNotes.length;
  // state = clef * 2 + (held for two bars or more ? 1 : 0)
  const states = clefs.length * 2, from = [];
  let score = new Array(states).fill(Infinity);
  const barCost = (b, clef) => barNotes[b].reduce((sum, n) => sum + ledgerCount(n.dia, clef) + (n.wanted === clef ? 0 : 1), 0); // ties and near-ties go to the module's own choice
  clefs.forEach((clef, k) => { score[k * 2] = barCost(0, clef); });
  for (let b = 1; b < bars; b++) {
    const next = new Array(states).fill(Infinity), back = new Array(states);
    const take = (to, src, value) => { if (value < next[to]) { next[to] = value; back[to] = src; } };
    clefs.forEach((clef, k) => {
      const cost = barCost(b, clef);
      take(k * 2 + 1, k * 2, score[k * 2] + cost);
      take(k * 2 + 1, k * 2 + 1, score[k * 2 + 1] + cost);
      clefs.forEach((_, j) => { if (j !== k) take(k * 2, j * 2 + 1, score[j * 2 + 1] + cost + CHANGE_COST); });
    });
    score = next; from.push(back);
  }
  let state = 0, best = Infinity;
  score.forEach((v, i) => { if ((bars < 2 || i % 2) && v < best) { best = v; state = i; } });
  const out = new Array(bars);
  for (let b = bars - 1; b >= 0; b--) { out[b] = clefs[state >> 1]; if (b) state = from[b - 1][state]; }
  return out;
}
const cache = new WeakMap(); // notes array -> { lo, hi, variants }
// Precompute per-note spelling with barline accidental resets, exactly
// like PianoScore.model (an accidental lasts for the rest of its bar),
// plus clefs and beams. Cached on the notes array: hosts may pass a fresh
// song wrapper object every frame.
function prepare(song, cfg) {
  const list = song.notes;
  let entry = cache.get(list);
  if (!entry) {
    let lo = Infinity, hi = -Infinity;
    for (const n of list) { if (n[2] < lo) lo = n[2]; if (n[2] > hi) hi = n[2]; }
    if (!list.length) lo = hi = 60;
    cache.set(list, entry = { lo, hi, variants: new Map() });
  }
  const sig0 = cfg.signature || { numerator: 4, denominator: 4 };
  const end = list.length ? list[list.length - 1][0] : 0, endBeat = cfg.beatAt(end);
  const endSig = cfg.signatureAt ? cfg.signatureAt(endBeat) : sig0;
  const key = [cfg.fifthsAt ? 'at' + cfg.fifthsAt(endBeat) : (cfg.fifths || 0), sig0.numerator, sig0.denominator,
    cfg.signatureAt ? 'at' + endSig.numerator + '/' + endSig.denominator : '', endBeat.toFixed(3),
    cfg.clefFor(entry.lo), cfg.clefFor((entry.lo + entry.hi) >> 1), cfg.clefFor(entry.hi)].join('|');
  if (entry.variants.has(key)) return entry.variants.get(key);
  const out = new Array(list.length);
  let measure = null, barAlter = new Map();
  for (let i = 0; i < list.length; i++) {
    const n = list[i], beat = cfg.beatAt(n[0]);
    const sig = cfg.signatureAt ? cfg.signatureAt(beat) : sig0;
    const barLen = sig.numerator * 4 / sig.denominator;
    const id = Math.floor((beat + 1e-6) / barLen);
    if (measure !== id) { measure = id; barAlter = new Map(); }
    const fifths = cfg.fifthsAt ? cfg.fifthsAt(beat) : (cfg.fifths || 0);
    const sp = PS.spellPitch(n[2], fifths);
    const initial = PS.keyAccidentals(fifths)[sp.letter];
    const prev = barAlter.has(sp.diatonic) ? barAlter.get(sp.diatonic) : initial;
    const accidental = sp.alteration === prev ? null : sp.alteration === 0 ? '♮' : sp.alteration > 0 ? '♯' : '♭';
    barAlter.set(sp.diatonic, sp.alteration);
    out[i] = { beat, bar: id, durBeats: Math.max(0.05, cfg.beatAt(n[0] + n[1]) - beat), dia: sp.diatonic, accidental };
  }
  // Build beams for the complete score, so scrolling does not split a group.
  const groups=[];
  for(let i=0;i<out.length;i++){
    const e=out[i],last=groups.at(-1);
    if(last&&Math.abs(e.beat-last.beat)<.045)last.items.push(i);
    else groups.push({beat:e.beat,items:[i]});
  }
  // Clefs: the module's choice, stabilised over bars when it uses several.
  const wanted = list.map(n => cfg.clefFor(n[2])), clefs = [...new Set(wanted)];
  let barClef = null, firstBar = 0;
  if (clefs.length > 1) {
    firstBar = Math.min(...out.map(e => e.bar));
    let lastBar = firstBar; for (const e of out) lastBar = Math.max(lastBar, e.bar);
    const barNotes = Array.from({ length: lastBar - firstBar + 1 }, () => []);
    for (const g of groups) for (const i of g.items) barNotes[out[g.items[0]].bar - firstBar].push({ dia: out[i].dia, wanted: wanted[i] });
    barClef = planClefs(barNotes, clefs);
  }
  const beams=[];let run=[];
  const finish=()=>{if(run.length>1){const beam={groups:run.slice()};beams.push(beam);for(const g of run)g.beam=beam;}run=[];};
  for(const g of groups){
    g.clef=barClef?barClef[out[g.items[0]].bar-firstBar]:wanted[g.items[0]];
    g.duration=Math.min(...g.items.map(i=>out[i].durBeats));g.flags=PS.flagCount(g.duration);
    const sig=cfg.signatureAt?cfg.signatureAt(g.beat):sig0,origin=sig.beat||0;
    const unit=sig.denominator===8&&sig.numerator%3===0?1.5:4/sig.denominator;
    g.cell=origin+':'+Math.floor((g.beat-origin+1e-5)/unit);
    const prev=run.at(-1),rhythm=prev?2**Math.round(Math.log2(prev.duration)):0;
    if(!g.flags){finish();continue;}
    if(prev&&(prev.cell!==g.cell||prev.clef!==g.clef||g.beat-prev.beat>rhythm+.08))finish();
    run.push(g);
  }
  finish();out.groups=groups;out.beams=beams;out.layouts=new Map();
  entry.variants.set(key, out);
  return out;
}
/* Engraving geometry of a whole staff, computed once per size: x = beat *
 * pxBeat, y relative to the top staff line. `boxes` are the ink rectangles
 * [x0, y0, x1, y1] that labels must avoid. */
function layoutStaff(data, gap, pxBeat) {
  const id = gap + '|' + pxBeat;
  if (data.layouts.has(id)) return data.layouts.get(id);
  const s = gap / 8, boxes = [];
  const box = (x0, y0, x1, y1) => boxes.push([Math.min(x0, x1), Math.min(y0, y1), Math.max(x0, x1), Math.max(y0, y1)]);
  const yOf = (dia, clef) => (CLEFS[clef].bottom + 8 - dia) * gap / 2;
  const beamUp = new Map(data.beams.map(b => {
    const ids = b.groups.flatMap(g => g.items);
    return [b, ids.reduce((v, i) => v + data[i].dia, 0) / ids.length < CLEFS[b.groups[0].clef].bottom + 4];
  }));
  let prevClef = null;
  const groups = data.groups.map(g => {
    const clef = g.clef, x = g.beat * pxBeat, bottom = CLEFS[clef].bottom;
    const items = g.items.map(i => ({ i, e: data[i], y: yOf(data[i].dia, clef) }));
    const meanDia = items.reduce((v, it) => v + it.e.dia, 0) / items.length;
    const up = g.beam ? beamUp.get(g.beam) : meanDia < bottom + 4;
    const L = { g, x, up, items, ledger: [], stem: null, flags: 0, change: prevClef !== null && clef !== prevClef };
    prevClef = clef;
    if (L.change) box(x - 34 * s, -13 * s, x - 18 * s, 38 * s);
    for (const it of items) {
      for (let dia = bottom + 10; dia <= it.e.dia; dia += 2) L.ledger.push({ i: it.i, y: yOf(dia, clef) });
      for (let dia = bottom - 2; dia >= it.e.dia; dia -= 2) L.ledger.push({ i: it.i, y: yOf(dia, clef) });
      box(x - 9 * s, it.y - 4.5 * s, x + 9 * s, it.y + 4.5 * s);
      if (it.e.accidental) box(x - 19 * s, it.y - 10 * s, x - 9 * s, it.y + 7 * s);
    }
    const ys = items.map(it => it.y), far = up ? Math.min(...ys) : Math.max(...ys);
    if (!g.beam && g.duration < 3.6) {
      L.stem = { x: x + (up ? 5 : -5) * s, y0: up ? Math.max(...ys) : Math.min(...ys), y1: far + (up ? -27 : 27) * s };
      L.flags = PS.flagCount(g.duration);
      box(L.stem.x - 1, L.stem.y0, L.stem.x + (L.flags ? 11 * s : 1), L.stem.y1);
    }
    return L;
  });
  const byGroup = new Map(groups.map(L => [L.g, L]));
  const beams = new Map(data.beams.map(beam => {
    const up = beamUp.get(beam), offset = (up ? 5 : -5) * s;
    const placed = beam.groups.map(g => { const L = byGroup.get(g); return { L, flags: g.flags, x: L.x + offset, ys: L.items.map(it => it.y) }; });
    const first = placed[0], last = placed.at(-1), centre = p => p.ys.reduce((v, y) => v + y, 0) / p.ys.length;
    const slope = Math.max(-.22, Math.min(.22, (centre(last) - centre(first)) / Math.max(1, last.x - first.x)));
    const intercept = up
      ? Math.min(...placed.map(p => Math.min(...p.ys) - 27 * s - slope * (p.x - first.x)))
      : Math.max(...placed.map(p => Math.max(...p.ys) + 27 * s - slope * (p.x - first.x)));
    const beamY = x => intercept + slope * (x - first.x), bars = [];
    const stems = placed.map(p => ({ L: p.L, x: p.x, y0: up ? Math.max(...p.ys) : Math.min(...p.ys), y1: beamY(p.x) }));
    const bar = (a, b, level) => {
      const dy = (up ? 1 : -1) * level * 5.2 * s, thick = (up ? 3.2 : -3.2) * s;
      bars.push([a, beamY(a) + dy, b, beamY(b) + dy, thick]);
      box(a, Math.min(beamY(a), beamY(b)) + dy + Math.min(0, thick), b, Math.max(beamY(a), beamY(b)) + dy + Math.max(0, thick));
    };
    bar(first.x, last.x, 0);
    for (let level = 1; level < Math.max(...placed.map(p => p.flags)); level++) for (let i = 0; i < placed.length; i++) {
      const p = placed[i], next = placed[i + 1], prev = placed[i - 1]; if (p.flags <= level) continue;
      if (next && next.flags > level) bar(p.x, next.x, level);
      else if (!prev || prev.flags <= level) { const direction = next ? 1 : -1, length = Math.min(8 * s, Math.abs((next || prev).x - p.x) * .4); bar(p.x, p.x + direction * length, level); }
    }
    for (const stem of stems) box(stem.x - 1, stem.y0, stem.x + 1, stem.y1);
    return [beam, { stems, bars }];
  }));
  let minY = -12.5 * s, maxY = 43 * s; // the clefs overhang the staff
  for (const b of boxes) { if (b[1] < minY) minY = b[1]; if (b[3] > maxY) maxY = b[3]; }
  const layout = { gap, groups, byGroup, beams, boxes, minY: Math.min(minY, -19), maxY, labels: new Map() };
  if (data.layouts.size > 12) data.layouts.clear();
  data.layouts.set(id, layout);
  return layout;
}
// Spatial buckets so each label only tests the ink near it.
function buckets() {
  const map = new Map(), W = 64;
  const each = (b, fn) => { for (let k = Math.floor(b[0] / W); k <= Math.floor(b[2] / W); k++) fn(k); };
  return {
    add(b) { each(b, k => { let l = map.get(k); if (!l) map.set(k, l = []); l.push(b); }); },
    hits(x0, x1) {
      const found = [];
      each([x0, 0, x1], k => { for (const b of map.get(k) || []) if (b[0] < x1 && b[2] > x0) found.push(b); });
      return found;
    },
  };
}
const LINE_PARTS = /\s+·\s+|\s+(?=\()/;
/* Place annotations below (dir 1) or above (dir -1) each group: clear of
 * all noteheads, stems and beams, in a second row when the first is taken,
 * dropped only when both are. Multi-part texts may stack their parts. */
function placeLabels(c, layout, texts, { font, lh, dir, yMin, yMax, edge }) {
  const ink = buckets(), used = buckets();
  layout.boxes.forEach(ink.add);
  c.font = font;
  const width = t => typeof c.measureText === 'function' ? c.measureText(t).width : t.length * 6;
  return layout.groups.map((L, gi) => {
    const text = texts[gi]; if (!text) return null;
    const parts = text.split(LINE_PARTS), forms = [[text]];
    // Short two-part fingerings close up ("A · 1" -> "A·1"); only long ones stack.
    if (parts.length > 2 || width(text) > 60) { if (parts.length > 1) forms.unshift(parts); }
    else if (/\s·\s/.test(text)) forms.push([text.replace(/\s+·\s+/g, '·')]);
    for (const lines of forms) {
      const w = Math.max(...lines.map(width)), x0 = L.x - w / 2 - 2, x1 = L.x + w / 2 + 2, height = lines.length * lh;
      let y = edge;
      for (const b of ink.hits(x0, x1)) y = dir > 0 ? Math.max(y, b[3] + 2) : Math.min(y, b[1] - 2);
      for (let row = 0; row < 2; row++) {
        const y0 = dir > 0 ? y : y - height, y1 = y0 + height;
        if (y0 < yMin || y1 > yMax) break;
        const taken = used.hits(x0, x1).filter(b => b[1] < y1 && b[3] > y0);
        if (!taken.length) {
          used.add([x0, y0, x1, y1]);
          return { x0, x1, y0, y1, lines };
        }
        y = dir > 0 ? Math.max(...taken.map(b => b[3])) + 1 : Math.min(...taken.map(b => b[1])) - 1;
      }
    }
    return null;
  });
}
/* Chord symbols of a band piece, in concert pitch like the staves: each change
 * once, over its beat. The songs write them as "Bb:dom" or "Bbmaj9/D". */
const SUFFIX = { maj: 'maj7', min: 'm7', dom: '7', alt: '7alt', hdim: 'm7♭5', dim: '°7', sus: '7sus4' };
const symbols = new WeakMap(); // song.chords -> [{ beat, text }]
function chordText(name) {
  const [root, quality] = name.split(':');
  return (quality ? root + SUFFIX[quality] : name).replace(/#/g, '♯').replace(/([A-G])b/g, '$1♭').replace(/b(?=\d)/g, '♭');
}
function chordSymbols(chords) {
  let out = symbols.get(chords);
  if (!out) symbols.set(chords, out = chords.map(ch => ({ beat: ch.beat, text: chordText(ch.name) })).filter((ch, i, all) => !i || ch.text !== all[i - 1].text));
  return out;
}
const CHORD_H = 20; // room for the row of symbols
// The chord in force stays at the left edge until the next one pushes it out.
function drawChords(c, chords, beat, headX, pxBeat, left, right, y) {
  const list = chordSymbols(chords);
  c.save(); c.beginPath(); c.rect(left, y - 14, Math.max(0, right - left), 20); c.clip();
  c.font = '600 13px Arial'; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  for (let i = 0; i < list.length; i++) {
    const at = list[i].beat, next = list[i + 1]?.beat ?? Infinity, own = headX + (at - beat) * pxBeat - 5, end = headX + (next - beat) * pxBeat - 5;
    if (end <= left) continue; if (own > right) break;
    const x = Math.max(own, Math.min(left + 2, end - c.measureText(list[i].text).width - 8));
    c.fillStyle = at <= beat + 1e-6 && beat < next ? '#ffcc70' : '#d8d0c1';
    c.fillText(list[i].text, x, y);
  }
  c.restore();
}
const views = new WeakMap(); // canvas -> geometry of the last render, for timeAt()
function canvasContext(canvas) {
  const c = canvas.getContext('2d'); if (!c) return null;
  const w = canvas.clientWidth || 900, h = canvas.clientHeight || 180;
  const d = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) { canvas.width = Math.round(w * d); canvas.height = Math.round(h * d); }
  c.setTransform(d, 0, 0, d, 0, 0);
  c.clearRect(0, 0, w, h); c.fillStyle = '#17191c'; c.fillRect(0, 0, w, h);
  return { c, w, h, d };
}
function stroke(c, x, y, x2, y2, color) { c.strokeStyle = color; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke(); }
function playhead(c, x, h) {
  c.fillStyle = '#dfbe83';
  c.fillRect(x - 0.75, 6, 1.5, h - 12);
  c.beginPath(); c.moveTo(x - 5, 2); c.lineTo(x + 5, 2); c.lineTo(x, 9); c.fill();
}
// Clef, key and time signature; returns where the time signature starts.
function drawHead(c, clef, fifths, sig, x, top, gap) {
  const s = gap / 8;
  c.fillStyle = '#dfbe83'; c.textBaseline = 'alphabetic';
  drawClef(c, clef, x + 12 * s, top, gap, s, '#dfbe83');
  c.font = `${Math.round(15 * s)}px Georgia,serif`;
  for (const [i, g] of keyGlyphs(fifths, clef).entries())
    c.fillText(g.symbol, x + (34 + i * 9) * s, top + g.halfSteps * gap / 2 + 6 * s);
  c.font = `${Math.round(17 * s)}px Georgia,serif`;
  const timeX = x + (34 + Math.max(1, Math.abs(fifths)) * 9 + 5) * s;
  c.fillText(String(sig.numerator), timeX, top + 12 * s); c.fillText(String(sig.denominator), timeX, top + 29 * s);
  return timeX;
}
function drawBars(c, barLen, beat, headX, pxBeat, w, left, spans, numberY) {
  const startBeat = beat - headX / pxBeat, endBeat = beat + (w - headX) / pxBeat;
  c.font = '10px Arial';
  for (let b = Math.max(0, Math.ceil(startBeat / barLen)) * barLen; b < endBeat; b += barLen) {
    const x = headX + (b - beat) * pxBeat; if (x < left) continue;
    stroke(c, x, spans[0], x, spans[1], '#49453e');
    c.fillStyle = '#a39a8c'; c.fillText(String(Math.round(b / barLen) + 1), x + 4, numberY);
  }
}
// Notes, stems, beams and clef changes of one laid-out staff.
function drawStaff(c, cfg, notes, layout, { ox, top, x0, x1 }) {
  const gap = layout.gap, s = gap / 8, t = cfg.t;
  const sounding = i => notes[i][0] <= t && notes[i][0] + notes[i][1] > t;
  const colorOf = i => sounding(i) ? '#ffcc70' : '#d8d0c1';
  const all = layout.groups;
  let lo = 0, hi = all.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (all[m].x + ox < x0 - 40) lo = m + 1; else hi = m; }
  const visibleBeams = new Set();
  let count = 0;
  for (let gi = lo; gi < all.length && all[gi].x + ox <= x1 + 40; gi++) {
    const L = all[gi], x = L.x + ox; count++;
    if (L.g.beam) visibleBeams.add(L.g.beam);
    if (L.change) drawClef(c, L.g.clef, x - 26 * s, top, gap, 0.72 * s, '#a39a8c'); // clef change marker before the group
    for (const l of L.ledger) stroke(c, x - 9 * s, top + l.y, x + 9 * s, top + l.y, colorOf(l.i));
    for (const it of L.items) if (it.e.accidental) { c.fillStyle = colorOf(it.i); c.font = `${Math.round(15 * s)}px Georgia,serif`; c.fillText(it.e.accidental, x - 18 * s, top + it.y + 5 * s); }
    const on = L.g.items.some(sounding);
    if (L.stem) {
      const sx = L.stem.x + ox, sy = top + L.stem.y1, dir = L.up ? 1 : -1;
      stroke(c, sx, top + L.stem.y0, sx, sy, on ? '#ffcc70' : '#d8d0c1');
      c.strokeStyle = on ? '#ffcc70' : '#d8d0c1'; c.lineWidth = 1.1;
      for (let f = 0; f < L.flags; f++) {
        const y = sy + dir * f * 5 * s;
        c.beginPath(); c.moveTo(sx, y);
        c.quadraticCurveTo(sx + 10 * s, y + dir * 10 * s, sx + 6 * s, y + dir * 16 * s); c.stroke();
      }
    }
    for (const it of L.items) {
      c.fillStyle = c.strokeStyle = colorOf(it.i);
      c.beginPath(); c.ellipse(x, top + it.y, 5.7 * s, 3.8 * s, -0.35, 0, Math.PI * 2);
      if (it.e.durBeats >= 1.8) { c.lineWidth = 1.6 * s; c.stroke(); } else c.fill();
    }
  }
  for (const beam of visibleBeams) {
    const b = layout.beams.get(beam);
    for (const stem of b.stems) stroke(c, stem.x + ox, top + stem.y0, stem.x + ox, top + stem.y1, stem.L.g.items.some(sounding) ? '#ffcc70' : '#d8d0c1');
    for (const [a, ya, z, yz, thick] of b.bars) {
      c.fillStyle = '#d8d0c1'; c.beginPath();
      c.moveTo(a + ox, top + ya); c.lineTo(z + ox, top + yz); c.lineTo(z + ox, top + yz + thick); c.lineTo(a + ox, top + ya + thick); c.fill();
    }
  }
  return { first: lo, groups: count, beams: visibleBeams.size };
}
// The clef in force at time t (the first clef before the music starts).
function clefAtTime(notes, data, t, fallback) {
  const groups = data.groups;
  let lo = 0, hi = groups.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (notes[groups[m].items[0]][0] <= t) lo = m + 1; else hi = m; }
  return groups.length ? groups[Math.max(0, lo - 1)].clef : fallback;
}
function remember(canvas, cfg, view) {
  const notes = cfg.staves ? cfg.staves.flatMap(st => st.notes.slice(-1)) : cfg.song.notes.slice(-1);
  const duration = cfg.song?.duration ?? Math.max(0, ...notes.map(n => n[0] + n[1]));
  views.set(canvas, { ...view, duration, beatAt: cfg.beatAt, timeAtBeat: cfg.timeAtBeat });
}
/* Song time (s) under the viewport x coordinate clientX in the last render
 * of this canvas; null outside the scrolling music. */
function timeAt(canvas, clientX) {
  const v = views.get(canvas); if (!v) return null;
  const rect = canvas.getBoundingClientRect();
  const x = (clientX - rect.left) * (rect.width ? v.width / rect.width : 1);
  if (!(x >= v.left && x <= v.width)) return null;
  const beat = v.beat + (x - v.headX) / v.pxBeat;
  if (beat <= v.beatAt(0)) return 0;
  if (beat >= v.beatAt(v.duration)) return v.duration;
  if (v.timeAtBeat) return v.timeAtBeat(beat);
  let lo = 0, hi = v.duration;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (v.beatAt(m) < beat) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
/* cfg: { song, t, beatAt(sec)->beat, timeAtBeat?(beat)->sec, clefFor(pitch)->clefName,
 * fifths | fifthsAt(beat), signature | signatureAt(beat),
 * annotation(i)->string (under the note), above(i)->string (over it),
 * chords?: [{ beat, name }] (a row of chord symbols over the music),
 * staves?: [{ label, notes, clefFor, fifths, highlight }] for a full score } */
function render(canvas, cfg) {
  if (cfg.staves) return renderScore(canvas, cfg);
  const surface = canvasContext(canvas); if (!surface) return;
  const { c, w, h } = surface;
  const song = cfg.song, t = cfg.t;
  const data = prepare(song, cfg);
  const beat = cfg.beatAt(t), pxBeat = w < 600 ? 40 : 46, headX = Math.max(70, Math.min(w * 0.30, 260));
  const fs = w < 600 ? 12 : 11, lh = fs + 1;
  const texts = fn => fn ? data.groups.map(g => fn(g.items[0]) || '') : null;
  const annotations = texts(cfg.annotation), marks = texts(cfg.above);
  const stacked = annotations ? Math.max(1, ...annotations.map(a => a.split(LINE_PARTS).length)) : 0; // lines of a stacked fingering
  const chordH = cfg.chords?.length ? CHORD_H : 0;
  const below = annotations ? (stacked > 2 ? stacked : 2) * lh + 3 : 0, over = marks ? 2 * lh : 0;
  // Largest staff that holds the whole pitch range; label room is given up last.
  let layout = null;
  for (const reserve of [1, 0]) {
    for (let gap = 8; gap >= 4.5 && !layout; gap -= 0.25) {
      const l = layoutStaff(data, gap, pxBeat);
      const hi = Math.min(l.minY, reserve ? -over - 3 : 0), lo = Math.max(l.maxY, reserve ? 4 * gap + below + 3 : 0);
      if (lo - hi + chordH <= h - 4) layout = l;
    }
    if (layout) break;
  }
  let fit = 1;
  if (!layout) { layout = layoutStaff(data, 4.5, pxBeat); fit = Math.min(1, (h - 4) / (layout.maxY - layout.minY + chordH)); }
  const gap = layout.gap, vw = w / fit, vh = h / fit;
  if (fit < 1) { c.setTransform(surface.d * fit, 0, 0, surface.d * fit, 0, 0); }
  const low = Math.max(layout.maxY, 4 * gap + below + 3), high = Math.min(layout.minY, -over - 3) - chordH;
  let top = Math.round(vh / 2 - 2 * gap) - 6; // top staff line
  top = Math.max(Math.min(top, vh - 2 - low), 2 - high);
  top = Math.max(Math.min(top, vh - 2 - layout.maxY), 2 - layout.minY + chordH);
  for (let i = 0; i < 5; i++) stroke(c, 8, top + i * gap, vw, top + i * gap, '#6c655b');
  // Key signature + current clef at the left, like the piano score.
  const fifths = cfg.fifthsAt ? cfg.fifthsAt(beat) : (cfg.fifths || 0);
  const curClef = clefAtTime(song.notes, data, t, cfg.clefFor(60));
  const sig = cfg.signatureAt ? cfg.signatureAt(beat) : (cfg.signature || { numerator: 4, denominator: 4 });
  const timeX = drawHead(c, curClef, fifths, sig, 8, top, gap);
  drawBars(c, sig.numerator * 4 / sig.denominator, beat, headX, pxBeat, vw, timeX + 26, [top, top + 4 * gap], top - 10);
  const left = timeX + 30, ox = headX - beat * pxBeat;
  c.save(); c.beginPath(); c.rect(left, 0, Math.max(0, vw - left), vh); c.clip();
  const drawn = drawStaff(c, cfg, song.notes, layout, { ox, top, x0: left, x1: vw });
  // Labels are laid out for the whole piece, so scrolling never moves them.
  const id = [top, vh, fs, annotations?.join('\u0001'), marks?.join('\u0001')].join('\u0002');
  let labels = layout.labels.get(id);
  if (!labels) {
    const font = `${fs}px Arial`;
    const barLen = sig.numerator * 4 / sig.denominator;
    // Bar numbers are ink too.
    const numbers = [];
    const lastX = layout.groups.length ? layout.groups.at(-1).x : 0;
    for (let k = 0; k * barLen * pxBeat <= lastX; k++) numbers.push([k * barLen * pxBeat + 3, -19, k * barLen * pxBeat + 24, -8]);
    const under = annotations ? placeLabels(c, layout, annotations, { font, lh, dir: 1, yMin: -top, yMax: vh - 1 - top, edge: 4 * gap + 3 }) : [];
    const above = marks ? placeLabels(c, { groups: layout.groups, boxes: layout.boxes.concat(numbers) }, marks, { font, lh, dir: -1, yMin: 1 - top, yMax: vh - top, edge: -3 }) : [];
    labels = { under, above };
    layout.labels.clear(); layout.labels.set(id, labels);
  }
  c.font = `${fs}px Arial`; c.textAlign = 'center'; c.textBaseline = 'top';
  for (const [list, color] of [[labels.under, '#ffcc70'], [labels.above, '#a39a8c']]) {
    c.fillStyle = color;
    for (let gi = Math.max(0, drawn.first - 4); gi < list.length; gi++) {
      const label = list[gi];
      if (layout.groups[gi].x + ox > vw + 100) break;
      if (label) label.lines.forEach((text, n) => c.fillText(text, (label.x0 + label.x1) / 2 + ox, top + label.y0 + n * lh));
    }
  }
  c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.restore();
  if (chordH) drawChords(c, cfg.chords, beat, headX, pxBeat, left, vw, top + Math.min(layout.minY, -over - 3) - 4);
  playhead(c, headX, vh);
  remember(canvas, cfg, { width: w, left: left * fit, headX: headX * fit, pxBeat: pxBeat * fit, beat });
  if (cfg.label) { c.fillStyle = '#a39a8c'; c.font = `${fs}px Arial`; c.textBaseline = 'top'; c.fillText(cfg.label, 8, 3); }
  canvas.setAttribute('aria-label', song.title + ': automatic transcription. Clef ' + CLEFS[curClef].name + '.');
  return { beat, clef: curClef, groups: drawn.groups, beams: drawn.beams };
}
// Full score: every staff of cfg.staves stacked, sharing barlines and playhead.
function renderScore(canvas, cfg) {
  const surface = canvasContext(canvas); if (!surface) return;
  const { c, w, h } = surface;
  const t = cfg.t, beat = cfg.beatAt(t), pxBeat = w < 600 ? 40 : 46;
  const staves = cfg.staves.map(st => {
    const song = { notes: st.notes };
    const own = { ...cfg, staves: null, song, clefFor: st.clefFor || cfg.clefFor || (() => 'treble'),
      fifths: st.fifths ?? cfg.fifths, fifthsAt: st.fifths === undefined ? cfg.fifthsAt : undefined };
    return { st, own, data: prepare(song, own), fifths: own.fifthsAt ? own.fifthsAt(beat) : (own.fifths || 0) };
  });
  // Staff size: the largest (6 down to 3) at which all ledger ranges stack.
  let gap = 6, total = 0;
  const chordH = cfg.chords?.length ? CHORD_H : 0;
  for (; ; gap -= 0.5) {
    total = 16 + chordH; // bar numbers, chord symbols
    for (const staff of staves) {
      staff.layout = layoutStaff(staff.data, gap, pxBeat);
      // layout.minY is at least the -19 kept for bar numbers, which only the first staff needs.
      staff.above = staff.layout.minY < -19 ? -staff.layout.minY : 13 * gap / 8;
      staff.below = staff.layout.maxY;
      total += staff.above + staff.below + 2;
    }
    if (total <= h - 4 || gap <= 3) break;
  }
  const fit = Math.min(1, (h - 4) / total), vw = w / fit, vh = h / fit;
  if (fit < 1) c.setTransform(surface.d * fit, 0, 0, surface.d * fit, 0, 0);
  const spare = Math.max(0, vh - 4 - total) / (staves.length + 1);
  let y = 18 + chordH + spare;
  for (const staff of staves) { staff.top = y + staff.above; y = staff.top + staff.below + 2 + spare; }
  const fontSize = gap < 4.5 ? 10 : 11;
  c.font = `${fontSize}px Arial`;
  const labelW = Math.max(0, ...staves.map(({ st }) => typeof c.measureText === 'function' ? c.measureText(st.label || '').width : (st.label || '').length * 6)) + 14;
  const headX = Math.max(labelW + 90, Math.min(vw * 0.30, 280));
  const sig = cfg.signatureAt ? cfg.signatureAt(beat) : (cfg.signature || { numerator: 4, denominator: 4 });
  const dimming = staves.some(({ st }) => st.highlight);
  const s = gap / 8, maxKeys = Math.max(1, ...staves.map(staff => Math.abs(staff.fifths)));
  const left = labelW + (34 + maxKeys * 9 + 5 + 22) * s;
  const ox = headX - beat * pxBeat;
  let groups = 0, beams = 0;
  for (const staff of staves) {
    const { top, layout, st, data, own } = staff;
    c.globalAlpha = dimming && !st.highlight ? 0.62 : 1;
    for (let i = 0; i < 5; i++) stroke(c, labelW, top + i * gap, vw, top + i * gap, '#6c655b');
    c.fillStyle = st.highlight ? '#dfbe83' : '#a39a8c'; c.font = `${fontSize}px Arial`; c.textBaseline = 'middle';
    c.fillText(st.label || '', 6, top + 2 * gap);
    drawHead(c, clefAtTime(st.notes, data, t, own.clefFor(60)), staff.fifths, sig, labelW, top, gap);
    c.save(); c.beginPath(); c.rect(left, 0, Math.max(0, vw - left), vh); c.clip();
    const drawn = drawStaff(c, own, st.notes, layout, { ox, top, x0: left, x1: vw });
    c.restore();
    groups += drawn.groups; beams += drawn.beams;
  }
  c.globalAlpha = 1;
  if (staves.length) {
    const first = staves[0].top, last = staves.at(-1).top + 4 * gap;
    stroke(c, labelW, first, labelW, last, '#6c655b');
    drawBars(c, sig.numerator * 4 / sig.denominator, beat, headX, pxBeat, vw, left, [first, last], Math.max(10, first - staves[0].above - 2));
    if (chordH) drawChords(c, cfg.chords, beat, headX, pxBeat, left, vw, first - staves[0].above - 15);
  }
  playhead(c, headX, vh);
  remember(canvas, cfg, { width: w, left: left * fit, headX: headX * fit, pxBeat: pxBeat * fit, beat });
  canvas.setAttribute('aria-label', (cfg.song?.title ? cfg.song.title + ': ' : '') + 'automatic transcription, full score of ' + staves.length + ' parts.');
  return { beat, groups, beams, staves: staves.length };
}
return { render, prepare, timeAt, keyGlyphs, CLEFS };
})();
