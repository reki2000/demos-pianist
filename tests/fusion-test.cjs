'use strict';
// Fusion band models: planning cost, fretting and fingering contacts, constant
// bones, hand speed and standing feet over every song.
const assert=require('node:assert/strict');
const{loadDist}=require('./test-support.cjs');
loadDist(['kin','string-heads','figure','face','hand-mesh','bow-hand','wind-hands','wind-shapes','stick-hands','electric-model','keys-model','fusion-songs'],'instruments');
const E=window.ElectricEngine,Keys=window.KeysEngine,Stage=window.FusionStage,WH=window.WindHands;
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const finite=(o,path='state',seen=new Set())=>{
 if(typeof o==='number')return assert.ok(Number.isFinite(o)||path.endsWith('.seats'),'non-finite at '+path);
 if(!o||typeof o!=='object'||seen.has(o))return;seen.add(o);
 for(const k in o)if(k!=='plan')finite(o[k],path+'.'+k,seen);
};
function bones(S,label){
 for(const[hand,arm]of[[S.handL,S.armL],[S.handR,S.armR]]){
  hand.fingers.forEach((f,i)=>{for(let j=0;j<3;j++)assert.ok(Math.abs(dist(f.points[j],f.points[j+1])-WH.FINGER_LEN[i][j])<1e-6,label+' finger bone');});
  for(let j=0;j<3;j++)assert.ok(Math.abs(dist(hand.thumb[j],hand.thumb[j+1])-(label.includes(' keys')?KeysEngine:WH).THUMB_LEN[j])<1e-6,label+' thumb bone');
  assert.ok(Math.abs(dist(arm.shoulder,arm.elbow)-WH.ARM_LEN[0])<1e-6,label+' upper arm');
  assert.ok(Math.abs(dist(arm.elbow,arm.wrist)-WH.ARM_LEN[1])<2e-3,label+' forearm '+dist(arm.elbow,arm.wrist).toFixed(4));
  assert.ok(dist(arm.wrist,hand.wrist)<1e-9,label+' wrist');
 }
}
const segment=(a,b,p)=>{const d=b.map((v,i)=>v-a[i]),l=d.reduce((s,v)=>s+v*v,0),u=Math.max(0,Math.min(1,p.reduce((s,v,i)=>s+(v-a[i])*d[i],0)/l));return dist(p,a.map((v,i)=>v+d[i]*u));};
const worst={};
const note=(key,v)=>{worst[key]=Math.max(worst[key]||0,v);};
for(const song of window.ENSEMBLE_SONGS.fusion){
 const G=Stage.build(song);assert.ok(G.starts.length>2,song.id+': soloists found');
 for(const[index,part]of song.parts.entries()){
  if(!['eguitar','ebass','keys'].includes(part.kind))continue;
  const label=song.id+' '+part.id,keys=part.kind==='keys',engine=keys?Keys:E;
  const t0=performance.now(),P=keys?Keys.plan(part.song):E.plan(part.kind,part.song),ms=performance.now()-t0;
  note('planMs',ms);assert.ok(ms<300,label+' plan '+ms.toFixed(0)+' ms');
  const state=t=>engine.stateAt(P,t,Stage.groove(G,index,t));
  // Contacts at the sounding instant of every onset.
  if(keys){
   P.hands.forEach((events,h)=>events.forEach(e=>{
    const S=state(e.t+1e-4),hand=h?S.handL:S.handR,dip=S.dip;
    for(const f of e.fingers){
     const c=Keys.contact(e.voice?Keys.UPPER:Keys.LOWER,f.midi,1,!f.finger,e.deep),tip=f.finger?hand.fingers[f.finger-1].points[3]:hand.thumb[3];
     const miss=dist(tip,[c[0],c[1]+dip,c[2]]);note(label+' key mm',miss*1000);
    }
   }));
  }else{
   let dropped=0,total=0;
   P.events.forEach((e,k)=>{
    total+=e.pitches.length;dropped+=e.pitches.length-e.notes.length;
    assert.ok(e.notes.every(n=>P.spec.open[n.s]+n.f===e.pitches.find(p=>p===P.spec.open[n.s]+n.f)),label+' pitch on string');
    assert.equal(new Set(e.notes.map(n=>n.s)).size,e.notes.length,label+' one note per string');
    const S=state(e.t+1e-4);
    for(const n of e.notes){
     if(n.finger<0)continue;
     const c=E.stop(P.spec,n.s,n.f),point=P.G.point(...c);
     note(label+' fret mm',dist(S.handL.fingers[n.finger].points[3],point)*1000);
    }
    if(part.kind==='ebass'&&P.slapped&&e.notes.length){
     // Slap: the side of the thumb on its string. Pop: the index finger hooked under it.
     const s=e.notes[0].s,pop=e.tone===2,d=pop?E.POP_D:E.SLAP_D,point=P.G.point(d,E.stringB(P.spec,s,d),0);
     const gap=pop?dist(S.handR.fingers[0].points[3],point):segment(S.handR.thumb[2],S.handR.thumb[3],point);
     note(label+(pop?' pop radius':' slap radius'),gap*1000);assert.ok(gap<(pop?.0055:.0095),label+' '+(pop?'pop ':'slap ')+(gap*1000).toFixed(1)+' mm at '+e.t);
    }else if(part.kind==='ebass'&&e.notes.length){
     const finger=k%2,point=P.G.point(0.092-finger*0.016,E.stringB(P.spec,e.notes[0].s,0.092),0);
     note(label+' pluck mm',dist(S.handR.fingers[finger].points[3],point)*1000);
    }
    if(part.kind==='eguitar'){
     const rel=S.pick.tip.map((v,i)=>v-P.G.O[i]),dot=a=>rel.reduce((s,v,i)=>s+v*a[i],0);
     note(label+' pick mm',Math.hypot(dot(P.G.B)-E.stringB(P.spec,e.first,0.108),dot(P.G.N))*1000);
    }
   });
   assert.ok(dropped/total<0.01,label+' dropped '+dropped+'/'+total);
  }
  // The whole song at 60 frames per second.
  let last=null;
  for(let i=0;i<song.duration*60;i++){
   const t=i/60,S=state(t);
   if(i%7===0){finite(S);bones(S,label+' t='+t.toFixed(2));}
   const now=[S.handL.wrist,S.handR.wrist].map(w=>[w[0],w[1]-S.dip,w[2]]);
   if(last)now.forEach((w,h)=>note(label+' wrist '+'LR'[h]+' m/s',dist(w,last[h])*60));
   last=now;
  }
 }
}
console.log(Object.fromEntries(Object.entries(worst).map(([k,v])=>[k,+v.toFixed(2)])));
for(const[k,v]of Object.entries(worst)){
 if(k.endsWith(' mm'))assert.ok(v<3,k+' = '+v.toFixed(1));
 if(k.endsWith('m/s'))assert.ok(v<4,k+' = '+v.toFixed(1));
}
// Feet stay on the floor whatever the knees do.
for(const female of[false,true])for(const dip of[0,0.012,0.025]){
 const shoes=[],R={piece:(shape,p)=>{if(shape==='shoe')shoes.push(p[1]);},segment(){},ball(){}};
 window.Figure.standing(R,p=>p,[0,0,0],[0,0,0],{dip,female});
 assert.equal(shoes.length,2);for(const y of shoes)assert.ok(Math.abs(y-0.036)<1e-9,'shoe on the floor');
}
console.log('fusion models ok');
