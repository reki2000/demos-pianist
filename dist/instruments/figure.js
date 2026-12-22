'use strict';
/* Proportions of the clothed body shared by every performer (window.Figure):
 * an adult of about 1.70 m and 7.5 heads. Instruments only say where the joints are. */
window.Figure = (() => {
  const { add, sub, mul, unit } = window.Kin;
  const THIGH = 0.074, KNEE = 0.066, SHIN = 0.060;
  /* One trouser leg. */
  function leg(R, hip, knee, ankle, color, k = 1) {
    R.segment(hip, knee, THIGH * k, color, 'bodyLimb');
    R.ball(knee, [KNEE * k, KNEE * k, KNEE * k], color);
    R.segment(knee, ankle, SHIN * k, color, 'bodyLimb');
  }
  /* Trousers and shoes of a standing player; at() places a point of a figure at the origin. */
  function standing(R, at, color, shoe, { dip = 0, female = false } = {}) {
    const k = female ? 0.92 : 1; // dip: the pelvis sinks, the knees bend and keep their bones
    for (const s of [-1, 1]) {
      const hip = [s * 0.080, 0.880 - dip, 0.006], ankle = [s * 0.104, 0.075, 0.010];
      const knee = dip ? window.Kin.arm(hip, ankle, 0.4008, 0.4058, [0, 0, -1], { min: 0, slack: 0 }).elbow : [s * 0.096, 0.480, -0.014];
      leg(R, at(hip), at(knee), at(ankle), color, k);
      R.piece('shoe', at([s * 0.106, 0.036, -0.066]), [.054, .038, .134], shoe, 0, Math.PI, 0);
    }
    R.piece('torso', at([0, 0.905 - dip, 0.012]), [.152 * k, .140, .116 * k], color); // seat and jacket hem
  }
  /* The neck leans forward out of the shoulders and carries the skull from below and
   * behind, so the jaw stays clear of it. head: {pos, pitch, yaw, roll} (yaw = Math.PI
   * looks to -Z); it nods about the top of the neck. Men wear a shirt collar. */
  function neck(R, base, head, { female = false, attire, shirt, skin }) {
    const { pos, pitch = 0, yaw = Math.PI, roll = 0 } = head, cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw), cr = Math.cos(roll), sr = Math.sin(roll);
    const y = -0.047, z = -0.040, y1 = y * cp - z * sp, z1 = y * sp + z * cp, x2 = z1 * sy;
    const top = add(pos, [x2 * cr - y1 * sr, x2 * sr + y1 * cr, z1 * cy]);
    const up = unit(sub(top, base)), on = d => add(base, mul(up, d)), r = female ? 0.0435 : 0.0505;
    R.segment(on(-0.075), on(0.018), female ? 0.074 : 0.088, attire, 'forearm');
    if (!female && shirt) R.segment(on(-0.004), on(0.033), r + 0.005, shirt, 'bodyLimb');
    R.segment(on(-0.02), top, r, skin, 'bodyLimb');
  }
  return { leg, standing, neck };
})();
