'use strict';
const assert = require('node:assert/strict');
const {loadDist} = require('./test-support.cjs');
loadDist(['instruments/kin','instruments/bow-hand','instruments/hand-surface','instruments/violin-skin',
  'instruments/wind-hands','instruments/tuba-songs','instruments/tuba-model','instruments/new-instruments-audio','cinematic-camera']);
const E=window.TubaEngine,D=window.TUBA_DATA,K=window.Kin;
const dist=(a,b)=>Math.hypot(...K.sub(a,b));
const report={songs:[],pitches:0,valvePatterns:[],samples:0,maxFingerBoneErrMm:0,maxThumbBoneErrMm:0,
  maxFingertipErrMm:0,maxThumbTipErrMm:0,maxArmErrMm:0,maxMouthpieceErrMm:0,skinChecks:0,drawChecks:0,
  meshVertices:0,cameraChecks:0,maxCameraProjection:0,audioChecks:0,remainingNoteNodes:0,remainingConnections:0};
for(let midi=28;midi<=65;midi++) {
  const f=D.fingering(midi),label=D.label(midi);
  assert.deepEqual(Object.keys(f),['v1','v2','v3','v4']);
  assert(/^(0|[1-4]+)$/.test(label));
  assert.equal(label,[1,2,3,4].filter(i=>f['v'+i]).join('')||'0');
  for(const v of Object.values(f))assert(v===0||v===1);
  report.pitches++;
}
const low={28:'24',29:'4',30:'23',31:'12',32:'1',33:'2',34:'0',35:'24',36:'4'};
for(const [m,label]of Object.entries(low))assert.equal(D.label(+m),label);
report.valvePatterns=[...new Set(Array.from({length:38},(_,i)=>D.label(28+i)))];
assert(report.valvePatterns.some(s=>s.includes('4')));
const skins=[ViolinFingerSkin.create(false,true,true,true,3),ViolinFingerSkin.create(false,true,false,true,3)];
skins[0].thumb.skinBaseT=.90;skins[1].thumb.skinBaseT=.90;skins[0].fingerSkinBaseT=.18;skins[1].fingerSkinBaseT=.18;
function checkState(S) {
  const contact=dist(S.geom.mouthpieceTip,E.LIPS);
  const faceLips=[S.head.pos[0],S.head.pos[1]-.074*.107/.148,S.head.pos[2]-.113*.090/.128];
  report.maxMouthpieceErrMm=Math.max(report.maxMouthpieceErrMm,contact*1000,dist(faceLips,E.LIPS)*1000);
  assert(contact<.002);assert(dist(faceLips,E.LIPS)<.002);
  assert(S.handR.palmPos[0]<0&&S.handL.palmPos[0]>0);
  assert(S.geom.bellMouth[0]>0);
  for(const [side,H,A,targets]of [[0,S.handL,S.armL,S.geom.leftTargets],[1,S.handR,S.armR,S.geom.rightTargets]]) {
    assert(Math.abs(K.dot(K.cross(H.basis[0],H.basis[1]),H.basis[2])-(side===0?-1:1))<1e-10);
    for(let f=0;f<4;f++) {
      const fg=H.fingers[f];
      for(let j=0;j<3;j++) {
        const err=Math.abs(dist(fg.points[j],fg.points[j+1])-E.FINGER_LEN[f][j]);
        report.maxFingerBoneErrMm=Math.max(report.maxFingerBoneErrMm,err*1000);assert(err<1e-6);
      }
      const tip=dist(fg.points[3],targets[f]);
      report.maxFingertipErrMm=Math.max(report.maxFingertipErrMm,tip*1000);
      assert(tip<.002,`side ${side} finger ${f+1}: ${tip*1000} mm`);
      assert.equal(fg.target,targets[f]);
      const u0=K.unit(K.sub(fg.points[1],fg.points[0])),u1=K.unit(K.sub(fg.points[2],fg.points[1]));
      const al=K.dot(K.unit(K.cross(u0,u1)),K.mul(H.basis[0],side===1?-1:1));
      assert(al>.45,`side ${side} finger ${f+1}: bend misaligned (${al})`);
      assert(fg.angles[1]*180/Math.PI<105,`side ${side} finger ${f+1}: PIP saturated`);
    }
    for(let j=0;j<3;j++) {
      const err=Math.abs(dist(H.thumb[j],H.thumb[j+1])-E.THUMB_LEN[j]);
      report.maxThumbBoneErrMm=Math.max(report.maxThumbBoneErrMm,err*1000);assert(err<1e-6);
    }
    const thumb=dist(H.thumb[3],targets[4]);
    report.maxThumbTipErrMm=Math.max(report.maxThumbTipErrMm,thumb*1000);assert(thumb<.0025,`thumb ${side}: ${thumb*1000}`);
    const arm=Math.max(A.error,Math.abs(dist(A.shoulder,A.elbow)-E.ARM_LEN[0]),Math.abs(dist(A.elbow,A.wrist)-E.ARM_LEN[1]),dist(A.wrist,H.wrist));
    report.maxArmErrMm=Math.max(report.maxArmErrMm,arm*1000);assert(arm<1e-5);
    const data=ViolinFingerSkin.update(skins[side],H);assert(data.every(Number.isFinite));report.skinChecks++;
  }
  for(const p of Object.values(S.cameraSubjects))assert(p.length===3&&p.every(Number.isFinite));
  report.samples++;
}
function drawCheck(S,staticMesh) {
  let on=0,off=0,pieces=0,frames=0;
  const mesh=(data)=>{assert(data instanceof Float32Array);assert(data.every(Number.isFinite));pieces++;};
  const R={setFaceDetail(v){if(v)on++;else off++;},withTransform(F,fn){frames++;fn();},
    piece(){pieces++;},oriented(){pieces++;},segment(){pieces++;},ball(){pieces++;},bone(){pieces++;},dynamicMesh(k,data){mesh(data);}};
  if(staticMesh)R.staticMesh=(data,color,F,metal)=>{mesh(data);assert(metal===.92||metal===.94);report.meshVertices=Math.max(report.meshVertices,data.length/6);};
  E.draw(R,S);
  assert.equal(on,1);assert.equal(off,1);assert.equal(frames,2);assert(pieces>40);report.drawChecks++;
  // Same proxy surface as ensemble-model.js placedRenderer; deliberately no staticMesh.
  let inFrame=false,emitted=0;
  const proxy={...R,staticMesh:undefined,withTransform(F,fn){assert(!inFrame);inFrame=true;try{fn();}finally{inFrame=false;}}};
  for(const key of ['piece','oriented','segment','ball','bone','dynamicMesh'])proxy[key]=(...args)=>{assert(inFrame,'Unplaced ensemble primitive');emitted++;return R[key](...args);};
  E.draw(proxy,S);assert(emitted>40);report.drawChecks++;
}
assert.equal(D.songs.length,2);
for(const [i,song] of D.songs.entries()) {
  assert(song.duration>=75&&song.duration<=90,`Duration ${song.id}: ${song.duration}`);
  assert.equal(song.keySignature.fifths,[-2,-3][i]);
  assert.deepEqual(song.signatures,[{beat:0,numerator:[2,4][i],denominator:4}]);
  assert.equal(song.clef,'bass');
  let end=0;
  for(const n of song.notes){assert(n.length===4&&n.every(Number.isFinite));assert(n[0]>=end-1e-4);assert(n[1]>0&&n[2]>=28&&n[2]<=65&&n[3]>0&&n[3]<=127);end=n[0]+n[1];}
  assert(end<=song.duration);
  report.songs.push({id:song.id,notes:song.notes.length,duration:song.duration});
  const P=E.plan(song);
  for(let t=0;t<=song.duration;t+=.25)checkState(E.stateAt(P,t));
  for(const nt of P.notes)for(const dt of [-.04,0,.02,nt.dur*.5,nt.dur-.001,nt.dur+.02])checkState(E.stateAt(P,nt.t0+dt));
  const sought=E.stateAt(P,song.duration*.37);
  E.stateAt(P,song.duration*.95);E.stateAt(P,0);
  assert.deepEqual(E.stateAt(P,song.duration*.37),sought);
  checkState(E.stateAt(P,NaN));checkState(E.stateAt(P,-2));
  drawCheck(sought,false);drawCheck(sought,true);
}
// Include every binary valve combination, not only those in these arrangements.
const cal={duration:16,notes:Array.from({length:16},(_,i)=>[i,.8,28+i,90])};
const CP=E.plan(cal);
for(let mask=0;mask<16;mask++) {
  CP.notes[mask].valves=Object.fromEntries([1,2,3,4].map(i=>['v'+i,(mask>>(i-1))&1]));
  checkState(E.stateAt(CP,mask+.2));
}
// Short inter-note gaps (< 90 ms) must still reach target valve positions cleanly without snapping at onset.
const shortGap=E.plan({duration:2,notes:[[0,.97,46,90],[1,.97,45,90]]}); // Bb2(0) -> A2(12) across 30ms gap
const preOnset=E.stateAt(shortGap,.9999), atOnset=E.stateAt(shortGap,1.0);
for(const v of ['v1','v2','v3','v4'])assert(Math.abs(preOnset.valves[v]-atOnset.valves[v])<1e-3,`Short-gap snap on ${v}`);

function mockAudioContext() {
  const nodes=[];
  const param=(value=0)=>({value,events:[],setValueAtTime(v,t){this.value=v;this.events.push([v,t]);},
    linearRampToValueAtTime(v,t){this.events.push([v,t]);},exponentialRampToValueAtTime(v,t){this.events.push([v,t]);},
    cancelScheduledValues(){},setTargetAtTime(){}});
  const node=(source=false)=>{
    const n={source,ended:false,connections:[],gain:param(1),frequency:param(440),detune:param(),Q:param(1),
      connect(to){this.connections.push(to);},disconnect(){this.connections=[];},start(t){this.startAt=t;},stop(t){this.stopAt=t;},
      end(){if(!this.ended){this.ended=true;this.onended?.();}}};
    nodes.push(n);return n;
  };
  return {nodes,currentTime:0,sampleRate:44100,destination:{},createGain:()=>node(),createBiquadFilter:()=>node(),createOscillator:()=>node(true)};
}
NewInstrumentsAudio.registerVoice('tuba',E.playVoice);
for(const stopEarly of [false,true]) {
  const ctx=mockAudioContext(),voice=NewInstrumentsAudio.createVoice('tuba',ctx),shared=ctx.nodes.length;
  for(const midi of [28,36,46,58,65])voice.startNote(D.songs[0],[0,.8,midi,100],.1,1);
  const owned=ctx.nodes.slice(shared),sources=owned.filter(n=>n.source);
  assert.equal(sources.length,20);
  assert(sources.some(n=>n.type==='sawtooth')&&sources.some(n=>n.type==='triangle'));
  for(const n of owned)for(const p of ['gain','frequency','Q'])assert(n[p].events.every(e=>e.every(Number.isFinite)));
  for(const n of sources)assert(n.stopAt>n.startAt);
  if(stopEarly)voice.stopAll();else for(const n of sources)n.end();
  assert.equal(voice.stats.activeVoices,0);
  assert(owned.every(n=>n.connections.length===0));
  if(stopEarly)for(const n of sources)n.end();
  voice.stopAll();voice.master.disconnect();
  report.remainingNoteNodes+=voice.stats.activeVoices;
  report.remainingConnections+=ctx.nodes.reduce((n,x)=>n+x.connections.length,0);
  assert.equal(report.remainingConnections,0);report.audioChecks++;
}

CinematicCamera.catalog.tuba=E.cameraShots;
assert.equal(E.cameraShots.length,12);
assert(E.cameraShots.some(s=>s.offset[0]<-.4)&&E.cameraShots.some(s=>s.offset[0]>.4)&&E.cameraShots.some(s=>s.offset[2]>0));
function box(c,r){return [-1,1].flatMap(x=>[-1,1].flatMap(y=>[-1,1].map(z=>K.add(c,[x*r[0],y*r[1],z*r[2]]))));}
const pose=E.stateAt(E.plan(D.songs[0]),12),subjects=CinematicCamera.subjects('tuba',pose);
const transformed=p=>K.add(pose.expression.frame.O,K.add(K.mul(pose.expression.frame.U,p[0]),K.add(K.mul(pose.expression.frame.V,p[1]),K.mul(pose.expression.frame.W,p[2]))));
const subjectPoints=s=>{
  if(s.subject==='valves')return pose.geom.valves.flatMap(p=>box(p,[.012,.012,.015]));
  if(s.subject==='left')return box(pose.handL.palmPos,[.06,.10,.04]);
  if(s.subject==='bellMouth')return box(pose.geom.bellMouth,[.214,.012,.214]);
  if(s.label.includes('portrait'))return box([0,1.245,-.04],[.09,.15,.12]);
  if(s.label.includes('Bottom'))return box([0,.70,-.27],[.29,.22,.12]);
  if(s.label.includes('Coils'))return box([0,.99,-.27],[.30,.44,.24]);
  return box([.02,.74,-.06],[.42,.74,.42]);
};
let elapsed=0;
for(let i=0;i<E.cameraShots.length;i++) {
  const s=E.cameraShots[i];assert(s.duration>=5&&s.duration<=7);assert(s.arc!==0&&s.push!==0);
  const first=CinematicCamera.sample('tuba',elapsed+.001,subjects,{aspect:1.5});
  const last=CinematicCamera.sample('tuba',elapsed+s.duration-.001,subjects,{aspect:1.5});
  assert(dist(first.eye,last.eye)>.01);
  for(const aspect of Array.from({length:38},(_,i)=>.55+i*.05))for(const phase of [.001,.25,.5,.75,.999]) {
    const shot=CinematicCamera.sample('tuba',elapsed+s.duration*phase,subjects,{aspect});assert.equal(shot.index,i);
    assert([...shot.eye,...shot.at,...shot.up].every(Number.isFinite));
    const forward=K.unit(K.sub(shot.at,shot.eye)),right=K.unit(K.cross(forward,shot.up)),up=K.cross(right,forward);
    for(const p of subjectPoints(s).map(transformed)) {
      const v=K.sub(p,shot.eye),depth=K.dot(v,forward);assert(depth>0);
      const proj=Math.max(Math.abs(K.dot(v,right))/(depth*Math.tan(.57/2)*aspect),Math.abs(K.dot(v,up))/(depth*Math.tan(.57/2)));
      report.maxCameraProjection=Math.max(report.maxCameraProjection,proj);
      assert(proj<1,`Shot ${i+1} aspect ${aspect}: subject outside view (${proj})`);
    }
    report.cameraChecks++;
  }
  elapsed+=s.duration;
}
console.log(JSON.stringify(report,null,2));
