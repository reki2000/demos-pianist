'use strict';
/* The piano engine: songs, pianist, keyboard and pedals, played by PianoAudio.
 * Transport, clock, camera state and page controls belong to Host (host.js). */
(()=>{
const H=window.Host,$=H.$,mix=(a,b,t)=>a+(b-a)*t,lerp=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t)),{lowerBound}=H;
let song=SONGS[0],orbitAngle=-.8,orbitHeight=3.3,orbitRadius=6.8,eye=[1.8,2.25,-2.35],target=[0,1.28,-.74],shotLabel='',audioEngine=null,voices=new Set(),lastSig='';
let pedal=0,maxNoteDuration=8;const keyMap=PianoMotion.keyboard.map,keys=PianoMotion.keyboard.keys;
const skin=[.74,.55,.43],skinLight=[.80,.62,.50],suit=[.045,.047,.058],satin=[.075,.075,.085],shirt=[.84,.83,.80],hair=[.07,.055,.048],ebony=[.025,.029,.035],gold=[.63,.46,.2],ivory=[.86,.84,.76];
// Playback starts once the recordings for the first seconds are decoded; the rest load while it plays.
const START_WITHIN=3;
const player={
 async prepare(ctx,s,from,speed,status){if(!audioEngine){audioEngine=PianoAudio.create(ctx,{volume:H.settings.volume,destination:Loudness.output(H.room,'piano',!!window.SampleBank?.enabled),room:false});voices=audioEngine.voices;window.recitalAudioDebug=audioEngine.stats;}
  this.volume(H.settings.volume,ctx);status('Loading recorded piano…');await audioEngine.loadForSong(s,p=>{if(p.total)status('Loading recorded piano · '+(p.loaded+p.failed)+' / '+p.total);},{from,speed,startWithin:START_WITHIN});},
 begin:(s,startPos,anchor,speed)=>audioEngine.startTransport(s,startPos,anchor,speed),
 note:(s,i,when,speed)=>audioEngine.startNote(s,s.notes[i],when,speed),tick:()=>audioEngine.pump?.(),
 hush(){audioEngine?.stopAll();voices.clear();},volume(v,ctx){audioEngine?.master.gain.setTargetAtTime(v*.72,(ctx||H.ctx).currentTime,.03);},
 get latency(){return audioEngine?.latency||0;},
};
const transport=H.transport(player);
const noteName=window.InstrumentTools.noteName;
const cinematic=CinematicCamera.create('piano');
let lastPose=null,lastPoseSong=null,lastPoseTime=0;function softPose(t){let raw=PianoMotion.pose(song,t),p=lastPoseSong===song?PianoMotion.soften(lastPose,raw,t-lastPoseTime):raw;lastPose=p;lastPoseSong=song;lastPoseTime=t;return p}
let sounding=[];
function scene(t,delta){const playing=transport.playing;const R=H.renderer,K=PianoMotion.keyboard,pose=softPose(t);let shot,anim=t;const motion=matchMedia('(prefers-reduced-motion: reduce)').matches;
if(H.camera.mode==='auto'){shot=cinematic.at(anim,CinematicCamera.subjects('piano',pose),{key:song.id,aspect:$('scene').clientWidth/$('scene').clientHeight,reducedMotion:motion});eye=shot.eye;target=shot.at}
if(H.camera.mode==='hands'){let center=(pose.hands[0].palm.x+pose.hands[1].palm.x)/2,tips=pose.hands.flatMap(h=>h.fingers.map(f=>f.points[3][0])),width=Math.max(...tips)-Math.min(...tips)+.24,aspect=$('scene').clientWidth/$('scene').clientHeight,height=1.04+Math.max(1.45,Math.min(4.25,width/(.57*aspect)));eye=lerp(eye,[center,height,-.62],1-Math.exp(-delta*3));target=lerp(target,[center,1.04,-.56],1-Math.exp(-delta*3))/* above the keys, in front of the open lid and the music desk */}
if(H.camera.mode==='portrait'){eye=lerp(eye,[-1.90,2.30,-.18],1-Math.exp(-delta*3));target=lerp(target,[0,1.45,-1.00],1-Math.exp(-delta*3))}
if(H.camera.mode==='pedal'){eye=lerp(eye,[.67,.46,-1.23],1-Math.exp(-delta*3));target=lerp(target,[.12,.095,-.36],1-Math.exp(-delta*3))}
if(H.camera.mode==='wide'){eye=lerp(eye,[4,3.1,-4.3],1-Math.exp(-delta*3));target=lerp(target,[0,1,.1],1-Math.exp(-delta*3))}
if(H.camera.mode==='orbit'){eye=H.camera.manual?H.camera.manual.eye:[Math.sin(orbitAngle)*orbitRadius,orbitHeight,Math.cos(orbitAngle)*orbitRadius];target=H.camera.manual?H.camera.manual.at:[0,1,.2]}
const manual=H.camera.mode==='orbit'&&H.camera.manual,viewUp=manual?manual.up:H.camera.mode==='auto'?shot.up:H.camera.mode==='hands'?[0,0,1]:[0,1,0];
const renderEye=!manual&&H.camera.mode!=='auto'&&$('scene').clientWidth<650&&!['hands','pedal','portrait'].includes(H.camera.mode)?eye.map((v,i)=>i===1?v+.4:v*1.23):eye;
shotLabel=H.camera.mode==='auto'?shot.label:({hands:'Pianist view · bass left / treble right',portrait:'Head · torso · wrists',pedal:'06 / Damper pedal',wide:'01 / Stage',orbit:'Drag to rotate · pinch/scroll to zoom · two fingers to pan'})[H.camera.mode];H.camera.last={eye:renderEye.slice(),at:target.slice(),up:viewUp.slice()};R.begin(renderEye,target,viewUp);
for(const [id,key] of [['bassLabel',keys[0]],['trebleLabel',keys.at(-1)]]){let p=R.project?.([key.x,1.06,-.62]),visible=H.camera.mode==='hands'&&p?.visible;$(id).classList.toggle('hidden',!visible);if(visible){$(id).style.left=(p.x*100)+'%';$(id).style.top=(p.y*100)+'%';}}
window.Venue.draw(R,H.venue);R.batch('piano:body',()=>window.PianoModel.drawBody(R),true);
// Active key state uses MIDI note-off, independently of acoustic pedal sustain.
let index=lowerBound(song.notes,t+.0001),active=new Map();for(let i=index-1;i>=0&&song.notes[i][0]>t-maxNoteDuration;i--){let n=song.notes[i];if(n[0]<=t&&n[0]+n[1]>t)active.set(n[2],n)}
for(const k of keys){let press=pose.depressions.get(k.midi)||0,depth=K.travel*press;
 if(k.black)R.box([k.x,K.whiteTop+K.blackHeight-.025-depth,K.rear-K.blackLength/2],[K.blackWidth,.05,K.blackLength],press>.2?[.45,.29,.1]:[.025,.028,.032],.5);
 else R.box([k.x,K.whiteTop-.022-depth,K.rear-K.whiteLength/2],[K.whiteWidth,.044,K.whiteLength],press>.2?[.94,.73,.36]:ivory,.2)}
const pedalState=PianoPedal.state(song,t);pedal=pedalState.value;const pedalPosition=pedalState.position;
for(let x of [-.12,0,.12]){let depth=x===.12?pedalPosition:0,angle=-.105*depth;R.box([x,.079+.09*Math.sin(angle),-.26-.09*Math.cos(angle)],[.045,.024,.20],gold,.8,angle);R.bone([x,.08,-.265],[x,.18,-.17],.012,gold)}
$('pedalStatus').textContent=Math.abs(pedalPosition-pedal)>.035?(pedalPosition>pedal?'Pressing':'Releasing'):(pedalState.down?'Held':'Off');$('pedalFill').style.transform='scaleX('+pedalPosition+')';$('pedalHUD').classList.remove('hidden');$('pedalHUD').setAttribute('aria-label','Damper pedal '+(pedalState.down?'Held':'Off'));
// Fixed-proportion seated skeleton; phrase intensity drives lean and head focus.
// Artist bench: tufted leather cushion on slender ebony legs with brass feet.
R.piece('cushion',[0,.575,-1.22],[.37,.05,.25],[.03,.019,.017]);R.box([0,.515,-1.22],[.70,.05,.46],ebony,.7);for(let x of [-.30,.30])for(let z of [-1.03,-1.41]){R.segment([x,.49,z],[x*.96,.03,z+(z<-1.2?-.015:.015)],.022,ebony);R.ball([x*.96,.02,z+(z<-1.2?-.015:.015)],[.026,.02,.026],gold,.8)}
const B=pose.body,root=[B.x,B.y,B.z],bodyPoint=p=>{let cy=Math.cos(B.yaw),sy=Math.sin(B.yaw),cp=Math.cos(B.pitch),sp=Math.sin(B.pitch),x=p[0]*cy+p[2]*sy,z=p[2]*cy-p[0]*sy;let y=p[1]*cp-z*sp,c=Math.cos(B.roll),s=Math.sin(B.roll);return[root[0]+x*c-y*s,root[1]+x*s+y*c,root[2]+p[1]*sp+z*cp]};
// Tailcoat: suppressed waist, satin lapels framing the shirt front, white collar and black bow tie; tails drape over the bench.
R.piece('torso',root,[.26*(1+(B.breathPhase||0)*.008),.15,.185*(1+(B.breathPhase||0)*.008)],suit);R.piece('jacket',bodyPoint([0,.40,0]),[.315*(1+(B.breathPhase||0)*.01),.40,.175*(1+(B.breathPhase||0)*.01)],suit,B.pitch,B.yaw,B.roll);
R.piece('palm',bodyPoint([0,.57,.158]),[.058,.17,.02],shirt,B.pitch,B.yaw,B.roll);for(let x of [-1,1]){R.segment(bodyPoint([x*.105,.72,.128]),bodyPoint([x*.035,.41,.18]),.032,satin,'tail');R.ball(bodyPoint([x*.012,.48,.178]),[.007,.007,.004],ebony,.6)}R.ball(bodyPoint([0,.51,.179]),[.007,.007,.004],ebony,.6);
for(let x of [-1,1]){let top=bodyPoint([x*.075,.06,-.15]);R.segment(top,[B.x+x*.09,.635,-1.44],.07,suit,'tail');R.segment([B.x+x*.09,.635,-1.44],[B.x+x*.10,.36,-1.49],.065,suit,'tail')}

for(let x of [-1,1])R.piece('joint',bodyPoint([x*.026,.765,.085]),[.024,.016,.01],ebony,B.pitch,B.yaw,B.roll+x*1.35);R.ball(bodyPoint([0,.765,.090]),[.01,.011,.008],ebony,.4);
// Head: oval skull with balanced adult proportions (scaled to pianist worldScale).
const head=bodyPoint([0,1.02,.02]),headPitch=B.headPitch,headYaw=B.headYaw,headRoll=B.headRoll||0,PHS=[.126,.166,.142],PFS=[PHS[0]/.112,PHS[1]/.148,PHS[2]/.128],ps=p=>[p[0]*PFS[0],p[1]*PFS[1],p[2]*PFS[2]];
const headPoint=p=>{let q=ps(p),cr=Math.cos(headRoll),sr=Math.sin(headRoll),px=q[0]*cr-q[1]*sr,py=q[0]*sr+q[1]*cr,c=Math.cos(headPitch),s=Math.sin(headPitch),cy=Math.cos(headYaw),sy=Math.sin(headYaw),y=py*c-q[2]*s,z=py*s+q[2]*c;return[head[0]+px*cy+z*sy,head[1]+y,head[2]+z*cy-px*sy]};
{const base=bodyPoint([0,.72,-.045]),nape=headPoint([0,-.062,-.046]),on=u=>lerp(base,nape,u);R.segment(on(-.25),nape,.070,skin,'bodyLimb');R.segment(on(.02),on(.30),.077,shirt,'bodyLimb')}
window.PerformerFace.draw(R,{point:headPoint,size:PHS,rot:[headPitch,headYaw,headRoll],skin:skinLight,hair,effort:B.accent,lookDown:.75});
// Trousers and patent shoes; the right foot pivots on a fixed heel.
R.segment([B.x-.13,B.y-.01,B.z+.01],[-.20,.46,-.81],.084,suit);R.segment([B.x+.13,B.y-.01,B.z+.01],[.20,.46,-.81],.084,suit);R.piece('joint',[-.20,.46,-.81],[.070,.070,.070],suit);R.piece('joint',[.20,.46,-.81],[.070,.070,.070],suit);R.segment([-.20,.46,-.81],[-.20,.10,-.73],.056,suit);R.segment([.20,.46,-.81],[.12,.10,-.60],.056,suit);R.piece('shoe',[-.20,.065,-.65],[.06,.04,.145],ebony);let footAngle=-Math.asin((.055-.019*pedalPosition)/.255);R.piece('shoe',[.12,.06-.145*Math.sin(footAngle),-.65+.145*Math.cos(footAngle)],[.060,.040,.145],ebony,footAngle);
const armDebug=[];
for(let hand=0;hand<2;hand++){
 const H=pose.hands[hand],P=H.palm,palm=PianoMotion.handPoint(P,[0,0,0]),wrist=PianoMotion.handPoint(P,[0,0,-.035/PianoMotion.worldScale]),shoulder=bodyPoint([hand?-.30:.30,.64+(B.shoulders?.[hand]||0),-.015]),arm=PianoMotion.arm(shoulder,wrist,hand,H.gesture.force);armDebug.push(arm);
 R.piece('joint',shoulder.map((v,i)=>i===1?v-.01:v),[.066,.07,.066],suit);R.segment(shoulder,arm.elbow,.064,suit);R.segment(arm.elbow,arm.wrist,.05,suit);R.piece('joint',arm.elbow,[.054,.054,.054],suit);let forearmLength=Math.hypot(...arm.elbow.map((v,i)=>v-arm.wrist[i])),cuff=arm.wrist.map((v,i)=>v+(arm.elbow[i]-v)*.045/forearmLength);R.segment(arm.wrist,cuff,.036,shirt);R.ball(cuff.map((v,i)=>i===1?v+.03:v),[.006,.006,.006],gold,.9);PianoHandSkin.draw(R,H,hand,skinLight,arm);

}
sounding=[...active.keys()].sort((a,b)=>a-b);
window.recitalDebug={time:t,activeNotes:[...active.keys()],pedal,pedalPosition,pedalDown:pedalState.down,sustainedNotes:[...voices].filter(v=>t>=v.profile.keyEnd&&PianoPedal.levelAt(v.profile,t)>1e-4).map(v=>v.n[2]),camera:H.camera.mode,song:song.id,playing,hands:pose.hands,arms:armDebug,body:B,characterMesh:'smooth-tailcoat',keyDepressions:[...pose.depressions.entries()]};
}
function select(id,at=0){const chosen=SONGS.find(s=>s.id===id);if(!chosen)throw Error('Piece not found');song=chosen;maxNoteDuration=Math.max(...song.notes.map(n=>n[1]))+.01;PianoMotion.build(song);lastSig='';H.setVenue(window.Venue.forSong('piano',song));return transport.load(song,at);}
function frame(now,dt){const t=transport.time(),c=$('scene'),C=H.camera;
 // While paused, draw only when the time, size or (possibly still gliding) camera changed.
 const sig=transport.playing?'':[song.id,t.toFixed(3),H.venue,C.mode,c.clientWidth,c.clientHeight,...eye.map(v=>v.toFixed(3)),...target.map(v=>v.toFixed(3)),...(C.manual?[...C.manual.eye,...C.manual.at]:[])].join();
 if(sig&&sig===lastSig)return false;lastSig=sig;
 const F=window.PerformerFace;H.renderer.setWorldScale(PianoMotion.worldScale);F.withCast(H.renderer,0,()=>scene(t,dt));}
H.register('piano',{transport,frame,select,songs:()=>SONGS,
 enter(){H.camera.min=.15/PianoMotion.worldScale;H.camera.max=25/PianoMotion.worldScale;lastSig='';},
 leave(){for(const id of ['bassLabel','trebleLabel','pedalHUD'])$(id).classList.add('hidden');},
 drawScore:canvas=>PianoScore.render(canvas,song,transport.time()),scoreTime:(canvas,x)=>PianoScore.timeAt(canvas,x),
 hud:()=>({shot:shotLabel,notes:transport.playing||transport.time()>0?(sounding.length?sounding.map(noteName).join(' · '):'Rest'):''}),
 info:()=>({instrument:'piano',label:'Piano',song,performer:'PIANIST',hint:'Gold notes are sounding · fingering 1 = thumb to 5 = little finger',cameras:{auto:'Cinematic',hands:'Hands',portrait:'Pianist',pedal:'Pedal',wide:'Stage',orbit:'Free'}}),
});
select(SONGS[0].id);
// Test and script surface of the piano.
window.recital={choose:id=>{if(select(id))transport.play();},seek:transport.seek,play:transport.play,pause:transport.pause,getState:()=>({song:song.id,time:transport.time(),playing:transport.playing,loading:transport.loading,speed:H.settings.speed,duration:song.duration})};
})();
