'use strict';
/* Venues: the room around the players (window.Venue).
 *
 * Each venue is motionless scenery recorded once per renderer with R.batch()
 * plus a light preset for R.setLook() and an acoustic preset that room.js turns
 * into a reverb. Venue.forSong() picks the one that suits the piece; the page's
 * venue menu can override it.
 *
 * Coordinates are the planning space every performer uses: players sit around
 * the origin facing -Z, the audience is at -Z, the back wall at +Z. */
window.Venue = (() => {
  // Deterministic tone variation, so planks and stones do not look stamped.
  const noise = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const tone = (c, i, amount = 0.18) => { const k = 1 - amount / 2 + amount * noise(i); return c.map(v => v * k); };
  const glow = -1; // emissive "metal" value, see gl.js
  const BRASS = [0.70, 0.52, 0.24];

  function planks(R, wood, { width = 0.24, x = 9, z0 = -6.2, z1 = 5.4 } = {}) {
    for (let i = 0, z = z0; z < z1; i++, z += width) for (let k = 0; k < 4; k++) {
      const len = x / 2, cx = -x + len * (k + 0.5) + (i % 2 ? len * 0.28 : -len * 0.18);
      R.box([cx, -0.011, z + width / 2], [len - 0.008, 0.02, width - 0.008], tone(wood, i * 7 + k, 0.24), 0.10);
    }
    R.box([0, -0.05, -0.4], [2 * x + 4, 0.05, 13], wood.map(v => v * 0.30));
  }
  function seats(R, cloth, { rows = 7, z = -8.6, y = -0.9 } = {}) {
    for (let r = 0; r < rows; r++) for (let i = -9; i <= 9; i++) {
      if (Math.abs(i) === 4) continue;
      const px = i * 0.62 + (r % 2) * 0.12, pz = z - r * 0.95, py = y + r * 0.16;
      R.piece('cushion', [px, py + 0.52, pz - 0.18], [0.25, 0.34, 0.07], tone(cloth, r * 31 + i, 0.2), -0.12, 0, 0);
      R.piece('cushion', [px, py + 0.20, pz + 0.06], [0.24, 0.07, 0.24], tone(cloth, r * 17 + i, 0.2));
    }
    R.box([0, y - 0.25, z - 3], [16, 0.3, 9], [0.05, 0.035, 0.03]);
  }
  function arch(R, x, y, z, w, h, depth, color, steps = 14) {
    const r = w / 2;
    for (const s of [-1, 1]) R.box([x + s * r, y + h / 2, z], [depth, h, depth], color);
    for (let i = 0; i < steps; i++) {
      const a = Math.PI * i / steps, b = Math.PI * (i + 1) / steps, m = (a + b) / 2, len = 2 * r * Math.sin(Math.PI / steps / 2) + 0.05;
      R.piece('box', [x + r * Math.cos(m), y + h + r * Math.sin(m), z], [len, depth, depth], color, 0, 0, m + Math.PI / 2);
    }
  }

  // ---- Recital hall: warm timber shell with lit reflectors ----------------
  function hall(R) {
    const wood = [0.34, 0.205, 0.105], panel = [0.40, 0.255, 0.140];
    planks(R, wood);
    // Curved back wall of tilted timber panels, with light spilling between them.
    for (let i = -8; i <= 8; i++) {
      const a = i * 0.135, r = 6.6, px = r * Math.sin(a), pz = -1.3 + r * Math.cos(a);
      for (let k = 0; k < 3; k++) {
        const c = tone(panel, i * 5 + k, 0.22);
        R.piece('box', [px, 0.72 + k * 1.42, pz], [0.80, 1.36, 0.07], c, 0, a + ((i + k) % 2 ? 0.13 : -0.13), 0);
      }
      R.piece('box', [px, 2.1, pz + 0.16], [0.98, 4.6, 0.05], [0.115, 0.066, 0.036], 0, a, 0);
      R.piece('box', [6.62 * Math.sin(a + 0.0675), 2.1, -1.3 + 6.62 * Math.cos(a + 0.0675)], [0.022, 4.2, 0.02], [0.95, 0.66, 0.34], 0, a, 0, glow);
    }
    R.piece('box', [0, 4.42, 4.0], [9, 0.1, 2.4], [0.30, 0.185, 0.10], 0.22, 0, 0);
    // Side walls continue the shell towards the audience.
    for (const s of [-1, 1]) for (let k = 0; k < 6; k++)
      R.piece('box', [s * (6.4 + k * 0.16), 1.9, 1.6 - k * 1.45], [0.10, 4.6, 1.34], tone(panel.map(v => v * 0.82), k + s * 9, 0.2), 0, s * 0.16, 0);
    for (let k = 0; k < 4; k++) for (const s of [-1, 1]) { // ceiling reflectors
      R.piece('box', [s * 1.75, 4.35 - k * 0.08, 2.6 - k * 1.7], [3.1, 0.05, 1.35], [0.52, 0.38, 0.23], 0.16, 0, s * -0.10);
      R.ball([s * 1.75, 4.24 - k * 0.08, 2.6 - k * 1.7], [0.07, 0.02, 0.07], [1, 0.90, 0.70], glow);
    }
    R.box([0, -0.42, -6.28], [18, 0.8, 0.06], [0.20, 0.12, 0.065], 0.2);
    seats(R, [0.30, 0.055, 0.055]);
  }

  // ---- Salon: panelled drawing room with tall windows and a chandelier -----
  function salon(R) {
    const wall = [0.42, 0.46, 0.43], trim = [0.78, 0.74, 0.64], floor = [0.38, 0.245, 0.135];
    for (let i = -11; i <= 11; i++) for (let k = -8; k <= 7; k++) for (let n = 0; n < 4; n++) { // basket-weave parquet
      const turned = (i + k) & 1, o = (n - 1.5) * 0.2, x = i * 0.8 + (turned ? o : 0), z = k * 0.8 + (turned ? 0 : o);
      R.box([x, -0.011, z], turned ? [0.196, 0.02, 0.797] : [0.797, 0.02, 0.196], tone(floor, i * 41 + k * 7 + n * 3, 0.28), 0.12);
    }
    R.box([0, -0.05, -0.4], [18, 0.05, 13], floor.map(v => v * 0.4));
    R.piece('column', [0, 0.002, -0.2], [3.5, 0.004, 2.5], [0.30, 0.075, 0.07]); // carpet
    R.piece('column', [0, 0.004, -0.2], [3.2, 0.004, 2.25], [0.40, 0.30, 0.17]);
    R.piece('column', [0, 0.006, -0.2], [3.08, 0.004, 2.15], [0.26, 0.06, 0.065]);
    R.box([0, 2.1, 5.3], [15, 4.4, 0.1], wall);
    for (const s of [-1, 1]) R.box([s * 6.9, 2.1, 0], [0.1, 4.4, 11], wall.map(v => v * 0.86));
    for (const y of [0.09, 1.02, 3.98]) R.box([0, y, 5.22], [15, y === 0.09 ? 0.18 : 0.06, 0.08], trim, 0.05);
    for (const x of [-3.6, 0, 3.6]) { // windows at dusk, with drapes
      R.box([x, 2.3, 5.23], [1.24, 2.4, 0.03], [0.20, 0.30, 0.46], glow);
      R.box([x, 2.95, 5.21], [1.24, 1.1, 0.03], [0.30, 0.40, 0.56], glow);
      for (const s of [-1, 0, 1]) R.box([x + s * 0.62, 2.3, 5.18], [s ? 0.08 : 0.035, 2.5, 0.05], trim);
      for (const y of [1.08, 1.7, 2.3, 2.9, 3.52]) R.box([x, y, 5.18], [1.3, y === 1.08 || y === 3.52 ? 0.08 : 0.03, 0.05], trim);
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) R.piece('column', [x + s * (0.70 + i * 0.075), 1.92, 5.10 + (i % 2) * 0.045], [0.052, 1.86, 0.05], tone([0.42, 0.10, 0.10], i + x, 0.25));
      R.segment([x - 1.15, 3.80, 5.08], [x + 1.15, 3.80, 5.08], 0.025, BRASS, 'limb', 0.8);
    }
    for (const x of [-1.8, 1.8]) { // sconces and panels between the windows
      for (const [dx, dy, w, h] of [[0, 1.42, 0.94, 0.028], [0, 3.6, 0.94, 0.028], [-0.47, 2.51, 0.028, 2.2], [0.47, 2.51, 0.028, 2.2]]) R.box([x + dx, dy, 5.23], [w, h, 0.03], trim);
      R.piece('column', [x, 2.62, 5.21], [0.24, 0.02, 0.36], BRASS, Math.PI / 2, 0, 0, 0.75); R.piece('column', [x, 2.62, 5.19], [0.205, 0.02, 0.32], [0.40, 0.44, 0.48], Math.PI / 2, 0, 0, 0.7); // oval mirror
      for (const s of [-1, 0, 1]) { R.segment([x, 2.05, 5.2], [x + s * 0.12, 2.12, 5.05], 0.011, BRASS, 'limb', 0.8); R.box([x + s * 0.12, 2.17, 5.05], [0.024, 0.09, 0.024], [0.93, 0.90, 0.82]); R.ball([x + s * 0.12, 2.245, 5.05], [0.012, 0.032, 0.012], [1, 0.80, 0.46], glow); }
    }
    const cy = 3.25, cz = 1.6; // chandelier
    R.segment([0, 4.4, cz], [0, cy - 0.1, cz], 0.014, BRASS, 'limb', 0.8); R.ball([0, cy, cz], [0.09, 0.13, 0.09], BRASS, 0.8);
    for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, x = 0.52 * Math.cos(a), z = cz + 0.52 * Math.sin(a); R.segment([0, cy - 0.05, cz], [x, cy + 0.02, z], 0.011, BRASS, 'limb', 0.8); R.ball([x, cy + 0.12, z], [0.018, 0.055, 0.018], [1, 0.84, 0.54], glow); }
    R.box([0, 4.45, 0], [15, 0.08, 11], [0.50, 0.49, 0.45]);
    for (const s of [-1, 1]) { // side tables with flowers
      R.piece('column', [s * 4.9, 0.72, 4.2], [0.36, 0.02, 0.36], [0.24, 0.12, 0.065], 0, 0, 0, 0.5); R.segment([s * 4.9, 0.7, 4.2], [s * 4.9, 0.02, 4.2], 0.035, [0.24, 0.12, 0.065]);
      R.ball([s * 4.9, 0.86, 4.2], [0.09, 0.13, 0.09], [0.55, 0.62, 0.70], 0.4);
      for (let i = 0; i < 14; i++) R.ball([s * 4.9 + 0.17 * Math.sin(i * 2.4), 1.06 + 0.09 * noise(i), 4.2 + 0.17 * Math.cos(i * 2.4)], [0.05, 0.045, 0.05], i % 3 ? [0.75, 0.35, 0.36] : [0.86, 0.80, 0.68]);
    }
  }

  // ---- Jazz club: brick, low amber lamps and tables ------------------------
  function club(R) {
    const brick = [0.30, 0.125, 0.085];
    planks(R, [0.215, 0.125, 0.070], { width: 0.18, x: 8 });
    R.box([0, 1.9, 4.55], [15, 4.4, 0.06], [0.10, 0.065, 0.055]);
    for (let row = 0; row < 26; row++) for (let i = -13; i <= 13; i++) {
      const x = (i + (row % 2 ? 0.5 : 0)) * 0.46;
      R.box([x, 0.08 + row * 0.15, 4.5], [0.44, 0.13, 0.07 + 0.02 * noise(row * 53 + i)], tone(brick, row * 37 + i, 0.55));
    }
    for (const s of [-1, 1]) R.piece('box', [s * 6.2, 1.9, 0.4], [0.08, 4.4, 9], [0.115, 0.050, 0.050], 0, s * -0.08, 0);
    for (const s of [-1, 1]) for (let i = 0; i < 16; i++) R.piece('column', [s * (4.0 + i * 0.13), 1.95, 4.22 + (i % 2) * 0.06], [0.085, 2.0, 0.06], tone([0.27, 0.030, 0.045], i, 0.3)); // side curtains
    // A line-drawn neon horn over the band.
    const neon = [1, 0.46, 0.30], P = [[-0.62, 2.88], [-0.18, 2.90], [0.16, 2.96], [0.40, 3.10], [0.44, 2.62], [0.18, 2.76], [-0.18, 2.82], [-0.62, 2.84]];
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; R.segment([a[0], a[1], 4.36], [b[0], b[1], 4.36], 0.014, neon, 'limb', glow); }
    for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, b = (i + 1) * Math.PI / 12; R.segment([0.92 * Math.cos(a), 2.86 + 0.48 * Math.sin(a), 4.37], [0.92 * Math.cos(b), 2.86 + 0.48 * Math.sin(b), 4.37], 0.010, [0.35, 0.72, 0.95], 'limb', glow); }
    for (const x of [-3.0, -1.5, 1.5, 3.0]) { // pendant lamps
      R.segment([x, 4.2, 2.6], [x, 2.92, 2.6], 0.007, [0.05, 0.05, 0.05]); R.piece('joint', [x, 2.86, 2.6], [0.17, 0.10, 0.17], [0.11, 0.075, 0.05], 0, 0, 0, 0.5); R.ball([x, 2.78, 2.6], [0.055, 0.055, 0.055], [1, 0.76, 0.40], glow);
    }
    R.box([0, 4.25, 0], [15, 0.08, 11], [0.05, 0.035, 0.035]);
    for (const [x, z] of [[-3.6, -5.6], [-1.3, -7.4], [1.5, -7.2], [3.8, -5.7], [-4.9, -7.8], [5.0, -7.9]]) { // candle-lit tables
      R.piece('column', [x, 0.70, z], [0.40, 0.016, 0.40], [0.16, 0.085, 0.05], 0, 0, 0, 0.4); R.segment([x, 0.68, z], [x, 0, z], 0.03, [0.06, 0.05, 0.05]);
      R.piece('column', [x, 0.76, z], [0.035, 0.045, 0.035], [0.75, 0.32, 0.14], 0, 0, 0, glow); R.ball([x, 0.83, z], [0.010, 0.022, 0.010], [1, 0.86, 0.5], glow);
      for (const s of [-1, 1]) { R.piece('cushion', [x + s * 0.62, 0.45, z], [0.20, 0.04, 0.20], [0.20, 0.035, 0.04]); R.piece('cushion', [x + s * 0.82, 0.72, z], [0.04, 0.26, 0.19], [0.20, 0.035, 0.04]); R.segment([x + s * 0.62, 0.42, z], [x + s * 0.62, 0, z], 0.02, [0.06, 0.05, 0.05]); }
    }
  }

  // ---- Church: stone nave, pointed glass and candles -----------------------
  function church(R) {
    const stone = [0.44, 0.415, 0.375], dark = [0.25, 0.235, 0.215];
    for (let i = -9; i < 9; i++) for (let k = -9; k < 8; k++) R.box([i * 0.78 + 0.39, -0.013, k * 0.78], [0.765, 0.02, 0.765], tone((i + k) % 2 ? [0.36, 0.335, 0.30] : [0.215, 0.20, 0.185], i * 19 + k, 0.2), 0.12);
    R.box([0, -0.05, -0.4], [18, 0.05, 14], dark.map(v => v * 0.4));
    for (let row = 0; row < 9; row++) for (let i = -8; i <= 8; i++) R.box([(i + (row % 2 ? 0.5 : 0)) * 0.92, 0.27 + row * 0.55, 6.1], [0.905, 0.535, 0.12], tone(stone.map(v => v * 0.72), row * 23 + i, 0.2));
    for (const [x, w, h] of [[0, 1.30, 2.0], [-2.6, 0.86, 1.5], [2.6, 0.86, 1.5]]) { // stained glass
      arch(R, x, 1.3, 5.98, w + 0.16, h, 0.14, stone);
      const colors = [[0.16, 0.30, 0.72], [0.72, 0.17, 0.15], [0.86, 0.62, 0.20], [0.14, 0.50, 0.36], [0.44, 0.20, 0.58]], nx = Math.round(w / 0.2), ny = Math.round((h + w / 2) / 0.22);
      for (let i = 0; i < nx; i++) for (let k = 0; k < ny; k++) {
        const px = x - w / 2 + w * (i + 0.5) / nx, py = 1.32 + 0.22 * (k + 0.5), over = py - 1.3 - h;
        if (over > 0 && Math.hypot(px - x, over) > w / 2 - 0.05) continue;
        R.box([px, py, 5.99], [w / nx - 0.018, 0.202, 0.03], tone(colors[Math.floor(noise(i * 11 + k * 29 + x) * 5)], i + k * 7, 0.5), glow);
      }
    }
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { // clustered piers and nave arches
      const x = s * 4.6, z = 4.2 - k * 3.0;
      R.piece('column', [x, 0.16, z], [0.40, 0.16, 0.40], stone); R.piece('column', [x, 1.75, z], [0.25, 1.6, 0.25], tone(stone, k + s * 3, 0.1));
      for (let i = 0; i < 4; i++) R.piece('column', [x + 0.25 * Math.cos(i * Math.PI / 2), 1.75, z + 0.25 * Math.sin(i * Math.PI / 2)], [0.07, 1.6, 0.07], stone);
      R.piece('column', [x, 3.42, z], [0.36, 0.09, 0.36], stone);
      for (let i = 0; i < 9; i++) { const m = Math.PI * (i + 0.5) / 9; R.piece('box', [x, 3.45 + 1.35 * Math.sin(m), z - 1.5 + 1.5 * Math.cos(m)], [0.32, 0.22, 0.56], stone, -(m + Math.PI / 2), 0, 0); }
    }
    for (const s of [-1, 1]) R.box([s * 6.6, 2.4, -0.6], [0.1, 5, 13], dark);
    for (const [x, z] of [[-2.9, 3.9], [2.9, 3.9], [-3.6, 2.4], [3.6, 2.4]]) { // candle stands
      R.segment([x, 0.02, z], [x, 1.12, z], 0.018, BRASS, 'limb', 0.8); R.piece('column', [x, 0.02, z], [0.15, 0.02, 0.15], BRASS, 0, 0, 0, 0.8);
      for (const [dx, h] of [[-0.14, 0.13], [0, 0.19], [0.14, 0.13]]) { R.piece('column', [x + dx, 1.13 + h, z], [0.018, h, 0.018], [0.86, 0.82, 0.70]); R.ball([x + dx, 1.17 + 2 * h, z], [0.012, 0.030, 0.012], [1, 0.84, 0.46], glow); }
      R.segment([x - 0.15, 1.12, z], [x + 0.15, 1.12, z], 0.012, BRASS, 'limb', 0.8);
    }
    for (let r = 0; r < 5; r++) for (const s of [-1, 1]) { const z = -8.4 - r * 1.05; R.box([s * 2.3, 0.44, z], [3.3, 0.05, 0.40], [0.20, 0.115, 0.06]); R.box([s * 2.3, 0.70, z - 0.21], [3.3, 0.52, 0.045], [0.20, 0.115, 0.06]); }
  }

  const VENUES = {
    hall: { name: 'Recital hall', build: hall, look: { key: [0.98, 0.87, 0.71], sky: [0.35, 0.35, 0.38], ground: [0.25, 0.175, 0.12], rimAColor: [0.40, 0.50, 0.70], rimBColor: [0.70, 0.48, 0.26], fog: [0.055, 0.042, 0.034], clear: [0.040, 0.030, 0.025] }, room: { seconds: 1.9, predelay: 0.018, wet: 0.20, tone: 5200 } },
    salon: { name: 'Salon', build: salon, look: { key: [0.90, 0.80, 0.64], sky: [0.42, 0.42, 0.42], ground: [0.27, 0.205, 0.155], rimAColor: [0.42, 0.54, 0.80], rimBColor: [0.66, 0.50, 0.32], fog: [0.075, 0.075, 0.078], clear: [0.052, 0.052, 0.056], pool: [3.4, 9.5] }, room: { seconds: 0.95, predelay: 0.008, wet: 0.15, tone: 6200 } },
    club: { name: 'Jazz club', build: club, look: { key: [1.02, 0.80, 0.56], sky: [0.26, 0.22, 0.29], ground: [0.235, 0.135, 0.095], rimAColor: [0.62, 0.24, 0.50], rimBColor: [0.24, 0.48, 0.72], fog: [0.040, 0.022, 0.026], clear: [0.028, 0.016, 0.019], pool: [2.6, 7.4] }, room: { seconds: 0.62, predelay: 0.006, wet: 0.12, tone: 4600 } },
    church: { name: 'Church', build: church, look: { key: [0.92, 0.86, 0.76], sky: [0.36, 0.40, 0.47], ground: [0.235, 0.205, 0.175], rimAColor: [0.46, 0.56, 0.90], rimBColor: [0.72, 0.50, 0.28], fog: [0.052, 0.056, 0.070], clear: [0.036, 0.040, 0.050], pool: [3.0, 9.0] }, room: { seconds: 3.2, predelay: 0.030, wet: 0.27, tone: 4200 } },
  };
  let override = null;
  const CLUB_INSTRUMENTS = new Set(['saxophone', 'drums', 'jazzquartet', 'fusion']);
  function forSong(instrument, song) {
    if (override) return override;
    if (song?.venue) return song.venue;
    const who = song?.composer || '', what = song?.title || '';
    if (CLUB_INSTRUMENTS.has(instrument) || /Joplin|Gershwin|Ellington/.test(who) || /Saints Go Marching|Blues|Rag\b/.test(what)) return 'club';
    if (/Bach|Pachelbel|Purcell|Clarke|Gabrieli|Albinoni|Newton/.test(who) || /Amazing Grace|Ave Maria|Ave verum|Trumpet Voluntary/.test(what)) return 'church';
    if (['guitar', 'harp', 'flute', 'windquintet', 'quartet'].includes(instrument) || /Mozart|Haydn|Boccherini|Satie|Schumann/.test(who)) return 'salon';
    return 'hall';
  }
  const LIGHT = { keyPos: [1.8, 5.6, -2.6], keyAt: [0, 0.5, 0] };
  function draw(R, id) {
    const v = VENUES[id] || VENUES.hall;
    R.setLook?.({ ...LIGHT, ...v.look });
    if (R.batch) R.batch('venue:' + id, () => v.build(R)); else v.build(R);
  }
  return { list: Object.entries(VENUES).map(([id, v]) => ({ id, name: v.name })), get: id => VENUES[id] || VENUES.hall, forSong, draw,
    get override() { return override; }, set override(id) { override = VENUES[id] ? id : null; } };
})();
