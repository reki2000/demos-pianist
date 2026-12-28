'use strict';
/* Violin geometry + performer drawing for the violin instrument module.
 *
 * Coordinate conventions are the host's (shared with demos-pianist):
 * meters, +Y up, planning +X is the performer's anatomical left
 * (RecitalGL flips X for display). The performer stands at the origin
 * facing -Z; the violin neck points toward +X (performer's left).
 *
 * Violin local frame: point(u, v, w) = O + U*u + V*v + W*w, where
 *   u = meters along the strings from the bridge toward the scroll
 *       (nut at u = 0.328, body from u = -0.161 to u = +0.195),
 *   v = meters across the strings (E side positive at the bridge),
 *   w = meters out of the top plate (bridge top at w = 0.033).
 * A stopped note at distance d mm from the nut sits at u = 0.328 - d/1000.
 */
window.ViolinModel = (() => {
const { unit: norm, add, mul, cross, sub, dot } = window.Kin;

const STRING_LENGTH = 0.328;
const O0 = [0.105, 1.438, -0.205];                    // top plate under the bridge
const U = norm([0.616, -0.03, -0.788]);               // bridge -> scroll
const Wraw = [0.18, 0.95, -0.25];
const Wflat = norm(sub(Wraw, mul(U, Wraw.reduce((s, v, i) => s + v * U[i], 0))));
const Vflat = cross(Wflat, U), plateRoll = Math.PI / 6;
// A violin rests with the E-string edge lower, leaving room underneath
// for the left forearm as the hand moves around the neck heel.
const W = add(mul(Wflat, Math.cos(plateRoll)), mul(Vflat, Math.sin(plateRoll)));
const V = cross(W, U);                                // across the strings
const STRING_V_BRIDGE = [-0.0165, -0.0055, 0.0055, 0.0165]; // G D A E
const STRING_V_NUT = [-0.00825, -0.00275, 0.00275, 0.00825];
const STRING_V_TAIL = [-0.012, -0.004, 0.004, 0.012];
const STRING_R = [0.0010, 0.0009, 0.0008, 0.0007];
const BRIDGE_W = 0.0333;
// The bridge is arched (about 42 mm radius): the outer strings stand 2.5 mm lower than the
// inner ones, or the bow could not play one string alone. The arch fades out at the nut.
const STRING_ARCH = [-0.0015, 0.0010, 0.0010, -0.0015];
const wFB = u => 0.0235 - 0.0125 * (u / STRING_LENGTH);          // fingerboard top surface
const wStr = u => BRIDGE_W + (0.0155 - BRIDGE_W) * (u / STRING_LENGTH); // string line, bridge -> nut
const wOf = (i, u) => wStr(u) + STRING_ARCH[i] * (1 - u / STRING_LENGTH);
const vStr = (i, u) => STRING_V_BRIDGE[i] + (STRING_V_NUT[i] - STRING_V_BRIDGE[i]) * (u / STRING_LENGTH);
const BOW_CONTACT_U = 0.048; // bow hair meets the string ~48mm from the bridge

function frame(sway = [0, 0, 0]) {
  const O = add(O0, sway);
  const point = (u, v, w) => [O[0] + U[0] * u + V[0] * v + W[0] * w,
                              O[1] + U[1] * u + V[1] * v + W[1] * w,
                              O[2] + U[2] * u + V[2] * v + W[2] * w];
  // Point on string i: distMm from the nut (328 = open), lift = extra w (hover).
  const stringPoint = (i, distMm, lift = 0) => {
    const u = STRING_LENGTH - distMm / 1000;
    return point(u, vStr(i, u), wOf(i, u) + lift);
  };
  // Where a fingertip presses string i down to the fingerboard.
  const contactPoint = (i, distMm) => {
    const u = STRING_LENGTH - distMm / 1000;
    return point(u, vStr(i, u), wFB(u) + 0.0012);
  };
  // The hair at a string level (0 G .. 3 E): { axis: frog -> tip, up, contact }.
  const bowLine = level => window.Kin.hairLine([0, 1, 2, 3].map(i => point(BOW_CONTACT_U, vStr(i, BOW_CONTACT_U), wOf(i, BOW_CONTACT_U))),
    STRING_R, BOW_ACROSS, BOW_OUT, BOW_LEVELS, level, HAIR);
  return { O, U, V, W, point, stringPoint, contactPoint, bowLine };
}
// The bow crosses the strings at a right angle, its frog on the E side.
const HAIR = 0.0006, BOW_ACROSS = mul(V, -1), BOW_OUT = norm(cross(add(U, mul(W, (wStr(STRING_LENGTH) - BRIDGE_W) / STRING_LENGTH)), V)).map((v, i, a) => v * Math.sign(dot(a, W)));
const BOW_LEVELS = window.Kin.bowLevels([0, 1, 2, 3].map(i => [-vStr(i, BOW_CONTACT_U), wOf(i, BOW_CONTACT_U)]));

const skin = [.74, .55, .43], skinLight = [.80, .62, .50], suit = [.045, .047, .058],
  shirt = [.84, .83, .80], hairC = [.07, .055, .048], ebony = [.025, .029, .035],
  varnish = [.50, .19, .055], varnishDark = [.34, .115, .035], maple = [.72, .55, .33],
  fbWood = [.05, .04, .035], steel = [.72, .73, .76], steelHot = [.98, .85, .55],
  bowWood = [.23, .12, .06], bowHair = [.92, .90, .82];

// Measured bout/waist stations, tail -> neck. Shape-preserving C1 Hermite
// continuation of the arc-derived stations: only true extrema have zero
// tangents. Flattening every intermediate arc joint caused the wavy outline.
const BODY_SPEC = { length:.356, upper:.1675, middle:.1083, lower:.208,
  rib:.030, topArch:.0155, backArch:.0145, stop:.195, neck:.130,
  board:.270, string:.328, fHole:.075 };
const OUTLINE = [[-.161,.029],[-.072,.104],[-.009,.066],
  [.030,.05415],[.064,.070],[.100,.08375],[.195,.017]];
function bodyWidth(u) {
  let i=0; while(i<OUTLINE.length-2 && u>OUTLINE[i+1][0]) i++;
  const [a,x]=OUTLINE[i], [b,y]=OUTLINE[i+1];
  const secant=j=>(OUTLINE[j+1][1]-OUTLINE[j][1])/(OUTLINE[j+1][0]-OUTLINE[j][0]);
  const tangent=j=>{
    if(j===0)return secant(0);
    if(j===OUTLINE.length-1)return secant(j-1);
    const p=secant(j-1),q=secant(j);if(p*q<=0)return 0;
    const hp=OUTLINE[j][0]-OUTLINE[j-1][0],hq=OUTLINE[j+1][0]-OUTLINE[j][0];
    const wp=2*hq+hp,wq=hq+2*hp;return (wp+wq)/(wp/p+wq/q);
  };
  const h=b-a,t=Math.max(0,Math.min(1,(u-a)/h));
  return (2*t*t*t-3*t*t+1)*x+(t*t*t-2*t*t+t)*h*tangent(i)
    +(-2*t*t*t+3*t*t)*y+(t*t*t-t*t)*h*tangent(i+1);
}
function bodyTop(u,v) {
  const t=Math.max(0,Math.min(1,(u+.161)/.356));
  return -.0155+.0155*Math.sin(Math.PI*t)**.8 * Math.sqrt(Math.max(0,1-(v/bodyWidth(u))**2));
}
// The body mesh: local coordinates [u, v, w], uploaded once and placed by the frame.
const BODY_MESH = (() => {
  const lowT = -.161, highT = .195, widthOf = bodyWidth;
  const level = side => (side > 0 ? -.0155 : -.0455);
  const rise = (u, s, side) => (side > 0 ? .0155 : .0145) * (Math.max(0, bodyTop(u, s * bodyWidth(u)) + .0155) / .0155);
  // Plates are sampled from the planning surface itself, with normals from its
  // derivatives; a rounded lip turns each edge into the ribs (inset 0.9 mm), so
  // no normal is shared across a corner.
  const rings = [...new Set([...Array.from({ length: 48 }, (_, i) => -.161 + .356 * (0.5 * i / 47 + 0.5 * (0.5 - 0.5 * Math.cos(Math.PI * i / 47)))), ...OUTLINE.map(p => p[0])].map(x => +x.toFixed(6)))].sort((a, b) => a - b);
  const spread = (j, n) => Math.sin((j / n - 0.5) * Math.PI) * 1 + (2 * j / n - 1) * (1 - 1); // -1..1, denser at the edges
  const flat = [], put = (p, n) => flat.push({ p, n });
  const strip = (cols, at) => { // at(station, column 0..cols) -> { p, n }
    for (let i = 0; i + 1 < rings.length; i++) for (let j = 0; j < cols; j++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
      for (const q of [a, b, c, a, c, d]) put(q.p, q.n);
    }
  };
  const memo = fn => { const seen = new Map(); return (i, j) => { const key = i * 64 + j; let q = seen.get(key); if (!q) seen.set(key, q = fn(i, j)); return q; }; };
  const plate = (cols, side) => memo((i, j) => { // side +1 top, -1 back
    const t = rings[i], s = spread(j, cols), e = 1e-4;
    const at = (t, s) => [t, widthOf(t) * s, level(side) + side * rise(t, s, side)];
    const tc = Math.max(lowT + 2e-3, Math.min(highT - 2e-3, t)), sc = Math.max(-0.985, Math.min(0.985, s));
    const du = sub(at(tc + e, sc), at(tc - e, sc)), dv = sub(at(tc, sc + e), at(tc, sc - e));
    let n = norm(cross(du, dv)); if (n[2] * side < 0) n = mul(n, -1);
    return { p: at(t, s), n };
  });
  strip(14, plate(14, 1));
  strip(10, plate(10, -1));
  for (const x of [-1, 1]) {
    // Outline slope, for normals that follow the bouts.
    const out = i => { const t = rings[i], a = Math.max(lowT, t - 1e-3), b = Math.min(highT, t + 1e-3); return norm([-(widthOf(b) - widthOf(a)) / (b - a), x, 0]); };
    const edge = (i, dw, inset, tilt) => { const t = rings[i], o = out(i); return { p: [t, x * (widthOf(t) - inset), dw], n: norm([o[0], o[1], tilt]) }; };
    const top = i => level(1), under = i => level(-1);
    const lip = [i => edge(i, top(i), 0, 1.6), i => edge(i, top(i) - 0.0009, 0, 0), i => edge(i, top(i) - 0.0020, 0.0009, -0.5)];
    const heel = [i => edge(i, under(i) + 0.0020, 0.0009, 0.5), i => edge(i, under(i) + 0.0009, 0, 0), i => edge(i, under(i), 0, -1.6)];
    const chain = [...lip, ...heel];
    strip(chain.length - 1, (i, j) => (j === 2 || j === 3 ? { ...chain[j](i), n: out(i) } : chain[j](i)));
  }
  const data = [];
  for (const { p, n } of flat) data.push(...p, ...n);
  for (const i of [0, rings.length - 1]) { // flat end blocks
    const u = rings[i], w = widthOf(u), n = [i ? 1 : -1, 0, 0], centre = [u, 0, -.0305];
    const loop = [...Array.from({ length: 15 }, (_, j) => [u, w * spread(j, 14), -.0155 + rise(u, spread(j, 14), 1)]),
      ...Array.from({ length: 11 }, (_, j) => [u, w * spread(10 - j, 10), -.0455 - rise(u, spread(10 - j, 10), -1)])];
    for (let j = 0; j < loop.length; j++) for (const q of [centre, loop[j], loop[(j + 1) % loop.length]]) data.push(...q, ...n);
  }
  return new Float32Array(data);
})();
let HEAD = null, BOARD = null;
function drawViolin(R, F, activeStrings) {
  const { point } = F;
  if (R.mesh) R.mesh(BODY_MESH, varnish, F, 0.28);
  else R.oriented('box',point(.017,0,-.0305),[.356,.030,.1083],varnish,0,F.U,F.W,F.V); // diagnostic only
  // 75 mm projected f-hole paths follow the arch (dark inlay, not cutouts).
  for (const s of [-1, 1]) {
    const q=(u,v)=>point(u,s*v,bodyTop(u,s*v)+.0006);
    const pts=[q(-.0375,.044),q(-.030,.037),q(0,.0345),q(.030,.033),q(.0375,.026)];
    for(let i=0;i<4;i++) R.bone(pts[i],pts[i+1],.0018,[.04,.018,.008]);
  }
  // Fingerboard tapering to the 24 mm nut, and the rounded neck under it, joining the pegbox.
  BOARD ||= (() => {
    const us = Array.from({ length: 10 }, (_, i) => 0.058 + 0.030 * i), half = u => 0.0212 - 0.0095 * (u - 0.058) / 0.27, top = wFB;
    const board = us.map(u => { const h = half(u), w = top(u); return [[-h, w - 0.0064], [h, w - 0.0064], [h, w - 0.0012], [h - 0.0015, w - 0.0002], [h * 0.5, w], [-h * 0.5, w], [-h + 0.0015, w - 0.0002], [-h, w - 0.0012]]; });
    const un = us.filter(u => u > 0.19), neck = un.map(u => { const h = half(u) - 0.0002; return Array.from({ length: 17 }, (_, j) => { const a = Math.PI * j / 16; return [h * Math.cos(a), top(u) - 0.0062 - 0.0146 * Math.sin(a) ** 0.8]; }); });
    return { board: window.StringHeads.loft(us, board), neck: window.StringHeads.loft(un, neck) };
  })();
  if (R.mesh) { R.mesh(BOARD.board, fbWood, F, 0.1); R.mesh(BOARD.neck, varnishDark, F, 0.2); }
  R.oriented('sphere', point(0.195, 0, -0.018), [0.018, 0.024, 0.018], varnishDark, 0, F.U, F.W, F.V);
  // Nut, pegbox, scroll and pegs with the strings wound on them.
  HEAD ||= window.StringHeads.violin({ nut: STRING_V_NUT.map(v => -v), stringZ: wStr(0.328) - wFB(0.328), gauges: [0.00062, 0.00056, 0.00050, 0.00038] });
  window.StringHeads.draw(R, HEAD, { U: F.U, V: mul(F.V, -1), W: F.W, O: point(0.328, 0, wFB(0.328)) });
  // Bridge + tailpiece + chin rest.
  const crown = Array.from({ length: 9 }, (_, j) => { const v = 0.0205 - 0.041 * j / 8; return [v, BRIDGE_W + 0.0013 - v * v / 0.105]; });
  window.StringHeads.bridge(R, { U: F.U, V: F.V, W: F.W, O: point(0, 0, 0) }, crown, [-0.0021, 0.0016], 0.041, maple);
  R.oriented('box', point(-0.004, 0.020, 0.0015), [0.010, 0.0015, 0.006], maple, 0, F.U, F.W, F.V);
  R.oriented('box', point(-0.004, -0.020, 0.0015), [0.010, 0.0015, 0.006], maple, 0, F.U, F.W, F.V);
  const Utp = norm(add(F.U, mul(F.W, 0.10))), Wtp = cross(F.V, Utp);
  R.oriented('box', point(-0.106, 0, 0.0155), [0.085, 0.0076, 0.030], ebony, 0, Utp, Wtp, F.V);
  R.bone(point(-0.1485, 0, 0.012), point(-0.161, 0, -0.0155), 0.0028, ebony);
  R.oriented('sphere', point(-0.152, -0.030, 0.0245), [0.046, 0.0055, 0.031], ebony, 0, F.U, F.W, F.V);
  // Strings: tailpiece -> bridge -> nut -> pegbox. The sounding length of an
  // active string is drawn hot from its stop point (or the nut) to the bridge.
  for (let i = 0; i < 4; i++) {
    const hot = activeStrings.includes(i);
    R.bone(point(-0.145, STRING_V_TAIL[i], 0.021), point(0, STRING_V_BRIDGE[i], wOf(i, 0)), STRING_R[i], steel, 0.55);
    if (!hot) R.bone(point(0, STRING_V_BRIDGE[i], wOf(i, 0)), point(0.328, STRING_V_NUT[i], wStr(0.328)), STRING_R[i], steel, 0.55);
  }
}

function drawBow(R, bow) {
  R.bone(bow.frogStick, bow.tipStick, 0.0029, bowWood, 0.25);
  R.oriented('box', mul(add(bow.frogHair, bow.tipHair), 0.5), [Math.hypot(...sub(bow.tipHair, bow.frogHair)), 0.0085, HAIR], bowHair, 0, bow.axis, bow.side, bow.down);
  R.ball(bow.tipStick, [0.0045, 0.006, 0.004], [.85, .80, .70], 0.3);
  const frog = window.BowHand.frog('violin', bow.frogStick, bow.axis, bow.down);
  window.BowHand.drawFrog(R, frog, ebony, [.7,.7,.72]);
  R.bone(bow.frogStick.map((v,i)=>v-bow.axis[i]*.025), bow.frogStick.map((v,i)=>v-bow.axis[i]*.037), .0029, [.6,.6,.62]);
  R.ball(bow.frogStick.map((v, i) => v - bow.axis[i] * 0.037), [0.005, 0.005, 0.005], [.6, .6, .62], 0.8);
}

function drawPerformer(R, S, opts) {
  const sw = S.sway, up = S.upperSway || sw;
  const P = p => [p[0] + sw[0], p[1] + sw[1], p[2] + sw[2]];
  const P2 = p => [p[0] + up[0], p[1] + up[1], p[2] + up[2]];
  const female = !!opts?.female;
  const gown = opts?.gown || [.125, .040, .058];
  if (female && !opts?.trousers) {
    // One long skirt from the floor to the waist, under the swaying bodice.
    R.piece('skirt', P([0, 0.515, 0.008]), [.235, .515, .185], gown);
    for (const s of [-1, 1]) R.piece('shoe', P([s * 0.085, 0.032, -0.105]), [.046, .032, .120], ebony, 0, Math.PI, 0);
  } else {
    // Legs and shoes (standing — realistic ~7.8-head adult proportions).
    window.Figure.standing(R, P, opts?.trousers || suit, ebony, { female, dress: { ...opts, coat: opts?.top || suit } });
  }
  if(S.expression&&R.withTransform)return R.withTransform(S.expression.frame,()=>drawUpperBody(R,S,P2,up,opts));
  return drawUpperBody(R,S,P2,up,opts);
}
function drawUpperBody(R,S,P2,up,opts){
  const female = !!opts?.female;
  const attire = opts?.top || (female ? (opts?.gown || [.125, .040, .058]) : suit), style = opts?.style || (female ? 'gown' : 'suit'), under = opts?.open || shirt;
  const arms = window.Figure.sleeves({ style, shirt: under }) || attire, cuff = opts?.top || female ? arms : shirt;
  const hairCol = female ? [.115, .068, .046] : hairC;
  const pearl = [.94, .90, .82];
  // Torso: realistic proportions + clavicle/shoulder bridges so shoulders never detach.
  const root = P2([0, 1.19, 0.012]);
  const tucked = style === 'shirt' || style === 'vest';
  R.piece('torso', P2([0, tucked ? 1.01 : 0.95, 0.010]), [female ? .128 : .138, tucked ? .055 : .105, female ? .096 : .102], attire);
  window.Figure.coat(R, tucked ? root : add(root, [0, -.014, 0]), [ // the collar bone stays under the instrument
    (female ? .174 : .198) * (1 + S.breath * 0.01), tucked ? .242 : .256, (female ? .116 : .130) * (1 + S.breath * 0.01)], attire, S.lean, S.torsoYaw, S.torsoRoll, { ...opts, style, shirt: under });
  // Clavicle-to-shoulder bridges seamlessly connect torso to both shoulder sockets at any bow reach
  R.segment(P2([ 0.085, 1.352, 0.012]), add(S.armL.shoulder, [0, -.012, .004]), 0.036, arms, 'bodyLimb');
  R.segment(P2([-0.085, 1.375, 0.002]), S.armR.shoulder, 0.045, arms, 'bodyLimb');
  if (style === 'gown') {
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.28;
      R.ball(P2([Math.sin(a) * 0.048, 1.415 - Math.cos(a) * 0.012, -0.046 * Math.cos(a)]), [.0046, .0046, .0046], pearl, 0.6);
    }
  }
  // Neck + head, tilted down toward the violin, chin over the chin rest.
  const H = S.head;
  const hs = S.headSway || up;
  window.Figure.neck(R, [0.012 + hs[0], 1.425 + hs[1], 0.034 + hs[2]], H, { female, attire: arms, shirt: under, skin, style });
  const VHS = female ? [.069, .099, .083] : [.076, .107, .090], VFS = [VHS[0] / .112, VHS[1] / .148, VHS[2] / .128];
  // Head-local point, rotated like R.piece (pitch, yaw, then roll), so the chin stays on the rest.
  const hp = p => {
    const x = p[0] * VFS[0], y = p[1] * VFS[1], z = p[2] * VFS[2];
    const c = Math.cos(H.pitch), s = Math.sin(H.pitch), cy = Math.cos(H.yaw), sy = Math.sin(H.yaw), cr = Math.cos(H.roll), sr = Math.sin(H.roll);
    const y1 = y * c - z * s, z1 = y * s + z * c, x2 = x * cy + z1 * sy, z2 = z1 * cy - x * sy;
    return [H.pos[0] + x2 * cr - y1 * sr, H.pos[1] + x2 * sr + y1 * cr, H.pos[2] + z2];
  };
  window.PerformerFace?.draw(R, { point: hp, size: VHS, rot: [H.pitch, H.yaw, H.roll], skin: skinLight, hair: hairCol, female,
    effort: S.expression?.energy });
  // Wrist vibrato on sustained stopped notes: rock the whole left hand & wrist
  // smoothly along the string axis U while keeping the fingertip planted!
  const stopNote = S.sounding && S.sounding.find(a => a.finger > 0);
  let vibFrame = null;
  if (stopNote && R.withTransform) {
    const vibAng = Math.sin(S.time * Math.PI * 2 * 5.8) * 0.036;
    const pivot = S.frame.stringPoint(stopNote.string, stopNote.distMm);
    // Rotate about V (across fingerboard) so the palm & wrist rock along U (string axis)
    const c = Math.cos(vibAng), s = Math.sin(vibAng);
    const rotV = v => {
      const d = v[0] * V[0] + v[1] * V[1] + v[2] * V[2];
      const cr = [V[1] * v[2] - V[2] * v[1], V[2] * v[0] - V[0] * v[2], V[0] * v[1] - V[1] * v[0]];
      return [v[0] * c + cr[0] * s + V[0] * d * (1 - c), v[1] * c + cr[1] * s + V[1] * d * (1 - c), v[2] * c + cr[2] * s + V[2] * d * (1 - c)];
    };
    const rP = rotV(pivot);
    const vf = { U: rotV([1, 0, 0]), V: rotV([0, 1, 0]), W: rotV([0, 0, 1]), O: [pivot[0] - rP[0], pivot[1] - rP[1], pivot[2] - rP[2]] };
    if (S.expression && S.expression.frame) {
      const A = S.expression.frame;
      const xv = q => [A.U[0]*q[0]+A.V[0]*q[1]+A.W[0]*q[2], A.U[1]*q[0]+A.V[1]*q[1]+A.W[1]*q[2], A.U[2]*q[0]+A.V[2]*q[1]+A.W[2]*q[2]];
      vibFrame = { U: xv(vf.U), V: xv(vf.V), W: xv(vf.W), O: add(A.O, xv(vf.O)) };
    } else vibFrame = vf;
    vibFrame._local = vf;
  }
  // Right (bowing) arm + hand
  window.BowHand.sleeve(R, S.armR, S.handR, { suit: arms, skin, shirt: cuff });
  window.BowHand.draw(R, S.handR, skin, skinLight);
  // Left (fingering) arm + hand with whole-wrist vibrato rock
  if (vibFrame) {
    const lf = vibFrame._local;
    const rW = [lf.U[0] * S.armL.wrist[0] + lf.V[0] * S.armL.wrist[1] + lf.W[0] * S.armL.wrist[2] + lf.O[0],
                lf.U[1] * S.armL.wrist[0] + lf.V[1] * S.armL.wrist[1] + lf.W[1] * S.armL.wrist[2] + lf.O[1],
                lf.U[2] * S.armL.wrist[0] + lf.V[2] * S.armL.wrist[1] + lf.W[2] * S.armL.wrist[2] + lf.O[2]];
    window.BowHand.sleeve(R, { ...S.armL, wrist: rW }, S.handL, { suit: arms, skin, shirt: cuff });
    R.withTransform(vibFrame, () => drawLeftHand(R, S.handL));
  } else {
    window.BowHand.sleeve(R, S.armL, S.handL, { suit: arms, skin, shirt: cuff });
    drawLeftHand(R, S.handL);
  }
}

// The wrist is oval, with its broad axis across the palm. Circular sleeve
// and wrist bridges made the arm thicker than the hand and forced false
// collision-avoidance bends near the violin's upper bout.
function drawForearm(R,arm,hand){window.BowHand.drawForearm(R,arm,hand,{suit,skin,shirt});}

// Shared by the scene renderer and the actual-triangle clearance audit.
const fingerSkins=new WeakMap(),fingerBoard={O:O0,U,V,W,top:wFB,neck:true};
function drawLeftHand(R,H) {
  const natural=H.model==='natural';
  if(natural&&window.HandSurface&&R.dynamicMesh){
    let state=fingerSkins.get(R);if(!state){state=window.HandMesh.create();fingerSkins.set(R,state);}
    window.HandMesh.draw(R,'violin-left-fingers',state,H,skin,p=>window.HandSurface.conform(p,fingerBoard));return;
  }
  if(natural&&H.wrist)R.oriented('joint',H.wrist,[.022,.018,.016],skin,0,...H.basis);
  if(H.basis)R.oriented('palm',H.palmPos,[.038,.035,.013],skin,0,...H.basis);
  else R.piece('palm',H.palmPos,[.042,.013,.038],skin,H.pitch,H.yaw,H.roll);
  for(const f of H.fingers){
    for(let j=0;j<3;j++){
      R.segment(f.points[j],f.points[j+1],(natural?(j===2?.004:.65*(.0105-j*.0016)):(.0105-j*.0016)),skinLight,natural?(j===2?'fingertip':'bodyLimb'):'limb');
      if(natural)R.oriented('rod',f.points[j],j?[.0065,.00585,.0065]:[.008,.008,.0045],skinLight,0,...H.basis);
      else if(j>0)R.piece('joint',f.points[j],[.010,.009,.010],skinLight);
    }
    if(natural){
      const d=norm(sub(f.points[3],f.points[2])),pad=sub(f.points[3],mul(d,.0038)),delta=sub(pad,O0);
      const u=dot(delta,U),v=dot(delta,V),w=dot(delta,W),width=u<.210?.0225:.0165;
      // The soft pad flattens against the board while the fingertip's bone
      // and contact coordinates remain those of the shared FK skeleton.
      if(u>=.058&&u<=.328&&Math.abs(v)<width+.0038&&dot(sub(f.points[3],O0),W)>=wFB(u)-.0001){const floor=wFB(u)+.0021;if(w<floor){const lift=mul(W,floor-w);for(let i=0;i<3;i++)pad[i]+=lift[i];}}
      R.oriented('rod',pad,[.0038,.0038,.0020],skinLight,0,U,V,W);
    }
    else R.ball(f.points[3],[.0075,.0075,.0095],skinLight);
  }
  for(let j=0;j<H.thumb.length-1;j++)R.segment(H.thumb[j],H.thumb[j+1],natural?[.009,.007,.007][j]:.012,skin);
  if(natural)for(let j=0;j<4;j++){const r=[.010,.009,H.thumbPadRadius||.008,.007][j];R.oriented('rod',H.thumb[j],[r,r,r],skin,0,...H.basis);}
}

function draw(R, S, opts) {
  const instrument=()=>{
  drawViolin(R, S.frame, S.activeStrings);
  // Hot speaking lengths for sounding strings (stop point -> bridge).
  for (const a of S.sounding) {
    const from = a.finger > 0 ? S.frame.stringPoint(a.string, a.distMm) : S.frame.point(0.328, STRING_V_NUT[a.string], wStr(0.328));
    R.bone(from, S.frame.point(0, STRING_V_BRIDGE[a.string], wOf(a.string, 0)), STRING_R[a.string] + 0.0002, steelHot, 0.35);
  }
  drawBow(R, S.bow);
  };
  if(S.expression&&R.withTransform)R.withTransform(S.expression.frame,instrument);else instrument();
  drawPerformer(R, S, opts);
}

return {
  GEOM: { STRING_LENGTH, O0, U, V, W, STRING_V_BRIDGE, STRING_V_NUT, STRING_R, BRIDGE_W, STRING_ARCH, BOW_CONTACT_U, BOW_LEVELS, wFB, wStr, wOf, vStr },
  frame, draw, drawViolin, drawLeftHand, drawForearm, BODY_SPEC, OUTLINE, BODY_MESH, bodyWidth, bodyTop,
  palette: { skin, skinLight, suit, varnish },
};
})();
