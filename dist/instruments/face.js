'use strict';
/* One face for every performer (window.PerformerFace): a composed player who
 * listens with closed eyes.
 *
 * draw(R, f)
 *   f.point(p)  authoring point (half head = [.112,.148,.128], +Z is the face) -> scene
 *   f.size      half extents of the head in scene units; heads below adult size are enlarged
 *   f.rot       [pitch, yaw, roll] of the head
 *   f.skin, f.hair   colours; f.female: side hair, bun and pearl earrings
 *   f.blow      half width of a mouthpiece between the lips (authoring units)
 *   f.effort    0..1 raises the brows; f.mouth false hides the lips; f.ears false the ears
 *   f.anchor    authoring point that stays put when the head is enlarged (default: the lips)
 * withCast(R, i, render, female) gives everything drawn by render the skin tone
 * and hair colour of player i. */
window.PerformerFace = (() => {
  const UNIT = [0.112, 0.148, 0.128], LIPS = [0, -0.074, 0.116], ADULT = 0.119, ADULT_F = 0.113; // half head heights, metres
  function draw(R, f) {
    const female = !!f.female, k = Math.max(1, (female ? ADULT_F : ADULT) / f.size[1]), o = f.anchor || LIPS;
    const point = k === 1 ? f.point : p => f.point(p.map((v, i) => o[i] + (v - o[i]) * k));
    const S = f.size.map((v, i) => v * k / UNIT[i]), size = p => p.map((v, i) => v * S[i]), thick = S[1] / 0.7;
    const [pitch, yaw, roll] = f.rot, lash = [0.20, 0.12, 0.10], effort = f.effort || 0;
    const put = (shape, p, s, c) => R.piece(shape, point(p), size(s), c, pitch, yaw, roll);
    R.setFaceDetail?.(true);
    put('head', [0, 0, 0], UNIT, f.skin);
    put('hair', [0, 0.003, 0], [0.118, 0.149, 0.134], f.hair);
    if (female) {
      put('sphere', [0, -0.022, -0.135], [0.054, 0.052, 0.048], f.hair);
      for (const x of [-1, 1]) {
        R.segment(point([x * 0.098, 0.025, -0.020]), point([x * 0.096, -0.135, -0.025]), 0.020 * thick, f.hair);
        R.ball(point([x * 0.112, -0.036, -0.005]), [0.0055, 0.0055, 0.0055].map(v => v * thick), [0.94, 0.90, 0.82], 0.7);
      }
    }
    put('nose', [0, -0.012, 0.122], [0.016, 0.034, 0.020], f.skin);
    for (const x of [-1, 1]) {
      const ex = x * 0.04, lid = 0.010 - effort * 0.002, brow = 0.041 + effort * 0.006;
      R.segment(point([ex - 0.017, lid, 0.113]), point([ex, lid - 0.005, 0.120]), 0.0018 * thick, lash);
      R.segment(point([ex, lid - 0.005, 0.120]), point([ex + 0.017, lid - 0.001, 0.114]), 0.0018 * thick, lash);
      R.segment(point([ex - 0.020, brow, 0.118]), point([ex + 0.018, brow + 0.003, 0.118]), 0.0024 * thick, f.hair);
      if (f.ears !== false) put('joint', [x * 0.109, -0.008, -0.008], [0.012, 0.030, 0.022], f.skin.map((v, i) => v * [0.925, 0.89, 0.86][i]));
    }
    const lip = female ? [0.74, 0.34, 0.36] : [0.62, 0.38, 0.33];
    if (f.blow) { // lips closed around a mouthpiece of that radius, cheeks and corners drawn in
      put('sphere', [0, -0.074, 0.1085], [f.blow + 0.009, f.blow * 0.45 + 0.0075, 0.0095], lip);
      for (const x of [-1, 1]) R.segment(point([x * (f.blow + 0.006), -0.074, 0.113]), point([x * (f.blow + 0.017), -0.077, 0.107]), 0.0028 * thick, lip);
    } else if (f.mouth !== false) R.segment(point([-0.019, -0.074, 0.113]), point([0.019, -0.074 + effort * 0.003, 0.113]), 0.0034 * thick, lip);
    R.setFaceDetail?.(false);
  }
  const SKINS = [[0.80, 0.62, 0.50], [0.86, 0.69, 0.57], [0.70, 0.50, 0.37], [0.77, 0.58, 0.44], [0.50, 0.34, 0.25], [0.83, 0.65, 0.51]];
  const HAIRS = [[0.07, 0.055, 0.048], [0.33, 0.205, 0.105], [0.05, 0.042, 0.042], [0.115, 0.068, 0.046], [0.035, 0.030, 0.030], [0.46, 0.44, 0.42], [0.24, 0.10, 0.055]];
  function cast(i) {
    const light = SKINS[(i * 5) % SKINS.length], hair = HAIRS[(i * 3) % HAIRS.length];
    return { skinLight: light, skin: light.map((v, k) => v * [0.925, 0.89, 0.86][k]), hair, hairF: hair };
  }
  const palettes = new Map();
  function withCast(R, i, render) {
    if (!palettes.has(i)) palettes.set(i, cast(i));
    return R.withPalette ? R.withPalette(palettes.get(i), render) : render();
  }
  return { draw, cast, withCast, ADULT, ADULT_F };
})();
