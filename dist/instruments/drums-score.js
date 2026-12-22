'use strict';
/* Dedicated scrolling percussion staff renderer for the Jazz Drum Kit.
 * Reads GM_MAP slots, notehead shapes (solid, x, xopen, diamond), stems
 * (hands up / feet down), 8th-note beat beaming, ledger line for Crash (49),
 * straight musical displayBeat positions, and gold sounding highlights. */
window.DrumsScore = (() => {
  const cache = new WeakMap();

  function prepare(song, plan) {
    const key = plan || song;
    if (cache.has(key)) return cache.get(key);
    const GM = window.DRUMS_DATA?.GM_MAP || {};
    const bpm = song.bpm || 132;
    const items = song.notes.map((n, i) => {
      const midi = n[2];
      const gm = GM[midi] || { code: String(midi), slot: 5, head: 'solid', stem: 'up' };
      const hit = song.hits?.[i] || plan?.notes?.[i];
      const displayBeat = hit?.displayBeat ?? +(n[0] * bpm / 60).toFixed(4);
      return {
        idx: i,
        t: n[0],
        dur: n[1],
        midi,
        displayBeat,
        gm,
      };
    });

    // Cluster simultaneous hits by straight displayBeat for aligned stems & code labels
    const clusters = [];
    for (const it of items) {
      const last = clusters[clusters.length - 1];
      if (last && Math.abs(last.beat - it.displayBeat) < 0.025) {
        last.items.push(it);
      } else {
        clusters.push({ beat: it.displayBeat, items: [it] });
      }
    }

    // Beam consecutive off-beat/8th up-stem clusters within the same beat cell
    const upBeams = [];
    let run = [];
    const flushRun = () => {
      if (run.length > 1) {
        const beam = { clusters: run.slice() };
        upBeams.push(beam);
        for (const cl of run) cl.upBeam = beam;
      }
      run = [];
    };

    for (const cl of clusters) {
      const hasUp = cl.items.some(it => it.gm.stem === 'up');
      const frac = cl.beat - Math.floor(cl.beat + 1e-6);
      const isEighthOrSub = frac > 0.02 || (clusters.some(o => Math.floor(o.beat + 1e-6) === Math.floor(cl.beat + 1e-6) && o !== cl && o.items.some(it => it.gm.stem === 'up')));
      cl.cell = Math.floor(cl.beat + 1e-6);
      if (!hasUp || !isEighthOrSub) { flushRun(); continue; }
      const prev = run[run.length - 1];
      if (prev && (prev.cell !== cl.cell || cl.beat - prev.beat > 0.65)) flushRun();
      run.push(cl);
    }
    flushRun();

    const out = { items, clusters, upBeams, labels: new Map() };
    cache.set(key, out);
    return out;
  }

  const views = new WeakMap(); // canvas -> geometry of the last render
  const codesOf = cl => [...new Set(cl.items.map(it => it.gm.code))].join('/');
  // Kit codes get a lane each, assigned once over the whole piece (so they do
  // not jump while scrolling) using the wider, sounding font: never overlapping.
  function labelLanes(c, data, pxBeat, lanes) {
    const key = pxBeat + '|' + lanes;
    let out = data.labels.get(key);
    if (out) return out;
    c.font = 'bold 9.5px Arial,sans-serif';
    const right = new Array(lanes).fill(-Infinity);
    out = data.clusters.map(cl => {
      const text = codesOf(cl), x = cl.beat * pxBeat;
      const width = typeof c.measureText === 'function' ? c.measureText(text).width : text.length * 6.0;
      const lane = right.findIndex(r => x - width / 2 - 2 >= r);
      if (lane < 0) return null;
      right[lane] = x + width / 2 + 2;
      return { text, lane };
    });
    data.labels.set(key, out);
    return out;
  }

  /* Song time (s) under the viewport x coordinate in the last render; null outside. */
  function timeAt(canvas, clientX) {
    const v = views.get(canvas); if (!v) return null;
    const rect = canvas.getBoundingClientRect();
    const x = (clientX - rect.left) * (rect.width ? v.width / rect.width : 1);
    if (!(x >= v.left && x <= v.width)) return null;
    return Math.max(0, Math.min(v.duration, (v.beat + (x - v.headX) / v.pxBeat) * 60 / v.bpm));
  }

  function render(canvas, cfg) {
    const c = canvas.getContext('2d');
    if (!c) return;
    const song = cfg.song, plan = cfg.plan, t = cfg.t || 0;
    const w = canvas.clientWidth || 900, h = canvas.clientHeight || 180;
    const d = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
      canvas.width = Math.round(w * d);
      canvas.height = Math.round(h * d);
    }
    c.setTransform(d, 0, 0, d, 0, 0);
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#17191c';
    c.fillRect(0, 0, w, h);

    const data = prepare(song, plan);
    const bpm = song.bpm || 132;
    const beat = t * bpm / 60;
    const pxBeat = w < 600 ? 42 : 50;
    const headX = Math.max(76, Math.min(w * 0.28, 250));
    const gap = 8;
    const top = Math.round(h / 2 - 2 * gap) - 2;
    const yOf = slot => top + (8 - slot) * gap * 0.5;
    const sig = song.signatures?.[0] || { numerator: 4, denominator: 4 };
    const barLen = sig.numerator * 4 / sig.denominator;
    views.set(canvas, { width: w, left: 84, headX, pxBeat, beat, bpm, duration: song.duration ?? Math.max(0, ...song.notes.map(n => n[0] + n[1])) });

    const line = (x1, y1, x2, y2, col, lw = 1) => {
      c.strokeStyle = col; c.lineWidth = lw;
      c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
    };

    // Five staff lines
    for (let i = 0; i < 5; i++) line(8, top + i * gap, w, top + i * gap, '#6c655b', 1);

    // Neutral percussion clef (two vertical gold bars across center lines)
    c.fillStyle = '#dfbe83';
    c.fillRect(16, top + gap * 0.85, 3.5, gap * 2.3);
    c.fillRect(23, top + gap * 0.85, 3.5, gap * 2.3);

    // Time signature + Swing label
    const timeX = 38;
    c.textBaseline = 'alphabetic';
    c.font = '16px Georgia,serif';
    c.fillText(String(sig.numerator), timeX, top + 13);
    c.fillText(String(sig.denominator), timeX, top + 29);
    if (song.swing) {
      c.fillStyle = '#a39a8c';
      c.font = '600 9px Arial,sans-serif';
      c.fillText('SWING', timeX + 14, top + 20);
    }

    // Playhead cursor line
    line(headX, top - 16, headX, top + 4 * gap + 18, 'rgba(223,190,131,0.38)', 1.5);
    c.fillStyle = '#dfbe83';
    c.beginPath();
    c.arc(headX, top - 18, 2.5, 0, Math.PI * 2);
    c.fill();

    // Barlines & measure numbers
    const startBeat = beat - (headX - (timeX + 46)) / pxBeat;
    const endBeat = beat + (w - headX) / pxBeat + 0.5;
    c.font = '10px Arial,sans-serif';
    for (let b = Math.ceil(startBeat / barLen) * barLen; b < endBeat; b += barLen) {
      const x = headX + (b - beat) * pxBeat;
      if (x < timeX + 46) continue;
      line(x, top, x, top + 4 * gap, '#49453e', 1);
      c.fillStyle = '#a39a8c';
      c.fillText(String(Math.round(b / barLen) + 1), x + 4, top - 28);
    }

    // Binary search visible clusters
    const cls = data.clusters;
    let lo = 0, hi = cls.length;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cls[m].beat < startBeat - 1) lo = m + 1; else hi = m; }

    const activeWin = 0.14;
    const isHitActive = it => t >= it.t && t < it.t + Math.max(it.dur, activeWin);

    // Draw beam groups first for clean joins
    const drawnBeams = new Set();
    for (let ci = lo; ci < cls.length && cls[ci].beat <= endBeat; ci++) {
      const cl = cls[ci];
      if (!cl.upBeam || drawnBeams.has(cl.upBeam)) continue;
      drawnBeams.add(cl.upBeam);
      const bCls = cl.upBeam.clusters;
      const x0 = headX + (bCls[0].beat - beat) * pxBeat + 4;
      const x1 = headX + (bCls[bCls.length - 1].beat - beat) * pxBeat + 4;
      if (x1 < timeX + 46 || x0 > w) continue;
      let maxSlot = -9;
      let beamGold = false;
      for (const bc of bCls) {
        for (const it of bc.items) if (it.gm.stem === 'up') {
          if (it.gm.slot > maxSlot) maxSlot = it.gm.slot;
          if (isHitActive(it)) beamGold = true;
        }
      }
      const beamY = Math.min(top - 10, yOf(maxSlot) - 18);
      line(Math.max(timeX + 44, x0), beamY, Math.min(w, x1), beamY, beamGold ? '#dfbe83' : '#d5cfc2', 3);
      cl.upBeam._beamY = beamY;
    }

    // Draw noteheads, ledger lines, stems & kit code labels
    // Codes sit below the lowest stem or notehead of the whole piece.
    const lowest = Math.max(4 * gap, ...data.items.map(it => yOf(it.gm.slot) - top + (it.gm.stem === 'down' ? 16 : 4)));
    const labelY = top + Math.max(4 * gap + 22, lowest + 11);
    const labels = labelLanes(c, data, pxBeat, Math.max(1, Math.min(4, Math.floor((h - 3 - labelY) / 11) + 1)));
    for (let ci = lo; ci < cls.length && cls[ci].beat <= endBeat; ci++) {
      const cl = cls[ci];
      const x = headX + (cl.beat - beat) * pxBeat;
      if (x < timeX + 46) continue;

      const ups = cl.items.filter(it => it.gm.stem === 'up');
      const downs = cl.items.filter(it => it.gm.stem === 'down');

      if (ups.length) {
        const minS = Math.min(...ups.map(it => it.gm.slot));
        const maxS = Math.max(...ups.map(it => it.gm.slot));
        const gold = ups.some(isHitActive);
        const yTopStem = cl.upBeam?._beamY ?? (yOf(maxS) - 20);
        line(x + 4, yOf(minS), x + 4, yTopStem, gold ? '#dfbe83' : '#b8b1a4', 1.2);
      }
      if (downs.length) {
        const minS = Math.min(...downs.map(it => it.gm.slot));
        const maxS = Math.max(...downs.map(it => it.gm.slot));
        const gold = downs.some(isHitActive);
        line(x - 4, yOf(maxS), x - 4, yOf(minS) + 16, gold ? '#dfbe83' : '#b8b1a4', 1.2);
      }

      for (const it of cl.items) {
        const y = yOf(it.gm.slot);
        const active = isHitActive(it);
        const col = active ? '#dfbe83' : '#ece6da';

        if (it.gm.ledger) {
          line(x - 7, y, x + 7, y, '#8f8779', 1.1);
        }

        if (it.gm.head === 'solid') {
          c.fillStyle = col;
          c.beginPath();
          c.ellipse(x, y, 4.5, 3.2, -0.32, 0, Math.PI * 2);
          c.fill();
        } else if (it.gm.head === 'diamond') {
          c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 1.4;
          c.beginPath();
          c.moveTo(x, y - 4.2); c.lineTo(x + 4.4, y); c.lineTo(x, y + 4.2); c.lineTo(x - 4.4, y);
          c.closePath();
          if (active) c.fill();
          c.stroke();
        } else {
          // 'x' or 'xopen'
          c.strokeStyle = col; c.lineWidth = 1.6;
          c.beginPath();
          c.moveTo(x - 3.8, y - 3.6); c.lineTo(x + 3.8, y + 3.6);
          c.moveTo(x - 3.8, y + 3.6); c.lineTo(x + 3.8, y - 3.6);
          c.stroke();
          if (it.gm.head === 'xopen') {
            c.strokeStyle = active ? '#dfbe83' : '#cfc8ba';
            c.lineWidth = 1.2;
            c.beginPath();
            c.arc(x, y - 8.5, 2.6, 0, Math.PI * 2);
            c.stroke();
          }
        }
      }

      const label = labels[ci];
      if (label) {
        const anyActive = cl.items.some(isHitActive);
        c.fillStyle = anyActive ? '#dfbe83' : '#9c9487';
        c.font = anyActive ? 'bold 9.5px Arial,sans-serif' : '9px Arial,sans-serif';
        c.textAlign = 'center';
        c.fillText(label.text, x, labelY + label.lane * 11);
        c.textAlign = 'left';
      }
    }
  }

  return { render, timeAt };
})();
