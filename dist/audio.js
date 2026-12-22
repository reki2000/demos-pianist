'use strict';
window.PianoAudio=(()=>{
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
const manifest=window.PIANO_AUDIO_MANIFEST;
function layerMix(velocity){const layers=manifest.layers,v=clamp(velocity,1,127);if(v<=layers[0].center)return[{layer:layers[0],weight:1}];for(let i=1;i<layers.length;i++)if(v<layers[i].center){let u=smooth((v-layers[i-1].center)/(layers[i].center-layers[i-1].center));return[{layer:layers[i-1],weight:Math.cos(u*Math.PI/2)},{layer:layers[i],weight:Math.sin(u*Math.PI/2)}].filter(x=>x.weight>.00001);}return[{layer:layers.at(-1),weight:1}];}
function sampleFor(layer,pitch){return layer.samples.reduce((best,s)=>Math.abs(s.root-pitch)<Math.abs(best.root-pitch)?s:best);}
function notePlan(n){return layerMix(n[3]).map(x=>({...sampleFor(x.layer,n[2]),layer:x.layer.id,weight:x.weight,rate:2**((n[2]-sampleFor(x.layer,n[2]).root)/12)}));}
function pedalAt(song,t){let a=0,b=song.pedals.length;while(a<b){let m=(a+b)>>1;if(song.pedals[m][0]<=t)a=m+1;else b=m;}return a?song.pedals[a-1][1]/127:0;}
// Samples contain the natural decay. Acoustic release follows the next nearby\n// strike (not early hand repositioning); this envelope applies only the dampers,
// so long pedal tails are not faded a second time by an oscillator envelope.
function dampingEnvelope(song,n,speed,duration){let start=n[0]+.002*speed,keyEnd=PianoPedal.soundEnd(song,n),release=Math.max(start,keyEnd+.012*speed),horizon=n[0]+duration*speed,points=[{t:n[0],level:0},{t:start,level:1}],changes=[release,horizon];for(const p of song.pedals)if(p[0]>start&&p[0]<horizon)changes.push(p[0]);changes.sort((a,b)=>a-b);let level=1,time=start,stop=horizon;
 for(const t of changes){if(t<=time||t>horizon)continue;let depth=pedalAt(song,time),rate=time>=release-1e-8&&n[2]<91?(17+Math.max(0,n[2]-21)*.07)*Math.max(0,1-depth*2)**2:0,dt=(t-time)/speed;if(rate&&Math.log(level/.00001)/rate<=dt){stop=time+Math.log(level/.00001)/rate*speed;points.push({t:stop,level:.00001});break;}level*=Math.exp(-rate*dt);points.push({t,level});time=t;}
 // A short fade protects the end of a recording, including undamped treble.
 if(stop===horizon){let fade=Math.max(start,horizon-.030*speed),last=points.at(-1);while(points.length>1&&points.at(-1).t>=fade)points.pop();points.push({t:fade,level},{t:horizon,level:.00001});}
 return{points,keyEnd,end:keyEnd,stop};
}
function impulse(ctx,kind){let sr=ctx.sampleRate,duration=kind==='room'?1.35:.48,b=ctx.createBuffer(2,Math.round(sr*duration),sr),seed=0x9e3779b9,rand=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/4294967296*2-1;};
 for(let ch=0;ch<2;ch++){let a=b.getChannelData(ch),memory=0;if(kind==='room'){for(let i=Math.round(sr*.013);i<a.length;i++){let t=i/sr,noise=rand(),damping=.38-.18*t/duration;memory+=damping*(noise-memory);a[i]=memory*Math.exp(-6.908*t/1.15);}for(const [delay,amp]of [[.019,.20],[.034,.14],[.057,.085],[.079,.050]])a[Math.round(sr*(delay+ch*.0021))]+=amp;}else{for(let i=0;i<a.length;i++){let t=i/sr,y=0;for(let p=33;p<=93;p+=3){let hz=440*2**((p-69)/12),decay=.11+.18*(1-p/110);y+=Math.sin(2*Math.PI*hz*t+ch*.19)*Math.exp(-t/decay)*Math.min(1,t/.007)/(1+hz/900);}a[i]=y;}}
 let energy=Math.sqrt(a.reduce((s,x)=>s+x*x,0))||1;for(let i=0;i<a.length;i++)a[i]/=energy;
 }return b;
}
// Notes whose recording is not decoded yet (or recordings are off: offline,
// ?samples=off, the standalone file) play a plain piano tone in startNote: a
// few slightly stretched partials, brighter with velocity and longer-ringing
// in the bass, under the same damper envelope.
// `room:false` leaves out the piano's own room reverb (the host feeds a shared one);
// pedal resonance and mechanical noises stay.
function create(ctx,{volume=.7,destination=ctx.destination,room:ownRoom=true}={}){
 // Decoded zones live in the shared SampleBank (same loader as every other
 // instrument); `buffers` holds directly injected AudioBuffers (tests).
 const buffers=new Map(),zoneOf=id=>window.SampleBank.pianoZone(manifest.assets[id]),
  get=id=>{const b=buffers.get(id);if(b)return b.buffer?b:{buffer:b,onset:0};const a=manifest.assets[id];if(!a||!window.SampleBank)return null;const e=window.SampleBank.entry(ctx,a.src,zoneOf(id));return e||null;},
  lengthOf=(id,e)=>Math.max(.01,Math.min(manifest.assets[id]?.cap??1e9,e.buffer.duration-e.onset));
 const pedalNoises=[],voices=new Set(),auxiliary=new Set(),stats={instrument:manifest.name,recordedLayers:4,loadedSamples:0,attacks:[],limiterLatency:.006};
 const dry=ctx.createGain(),master=ctx.createGain(),limiter=ctx.createDynamicsCompressor(),transport=ctx.createGain();dry.gain.value=.94;master.gain.value=volume*.72;limiter.threshold.value=-2.5;limiter.knee.value=2;limiter.ratio.value=12;limiter.attack.value=.001;limiter.release.value=.09;dry.connect(transport);transport.connect(master);master.connect(limiter);limiter.connect(destination);
 const roomIR=ownRoom?impulse(ctx,'room'):null,resIR=impulse(ctx,'strings'),room=ownRoom?ctx.createConvolver():null,roomFilter=ownRoom?ctx.createBiquadFilter():null,roomWet=ownRoom?ctx.createGain():null,resonance=ctx.createConvolver(),resIn=ctx.createGain(),resOut=ctx.createGain(),resFilter=ctx.createBiquadFilter();if(ownRoom){room.normalize=false;room.buffer=roomIR;roomFilter.type='lowpass';roomFilter.frequency.value=5800;roomWet.gain.value=.095;roomFilter.connect(room);room.connect(roomWet);roomWet.connect(transport);}resonance.normalize=false;resonance.buffer=resIR;resIn.gain.value=0;resOut.gain.value=0;resFilter.type='highpass';resFilter.frequency.value=90;resIn.connect(resonance);resonance.connect(resFilter);resFilter.connect(resOut);resOut.connect(transport);
 // Load the song's zones from position `from` on (first use first); resolve
 // once the first `startWithin` seconds of music are ready, the rest keeps
 // loading while it plays. Notes still missing play synthTone.
 async function loadForSong(song,progress=()=>{},{from=0,speed=1,startWithin}={}){
  if(!window.SampleBank||!window.SampleBank.enabled){progress({loaded:0,total:0,disabled:true});return 0;}
  const req=[],notes=song.notes,i0=notes.findIndex(n=>n[0]>=from),order=i0<0?notes:notes.slice(i0).concat(notes.slice(0,i0));
  for(const n of order){const t=(n[0]>=from?n[0]-from:song.duration-from+n[0])/speed,plan=notePlan(n),main=plan.reduce((a,b)=>b.weight>a.weight?b:a);
   // The main (louder) layer first; the blend layer a few seconds later, it is optional (see startNote).
   for(const s of plan)req.push({src:manifest.assets[s.id].src,z:zoneOf(s.id),t:s===main?t:t+3});}
  for(const ids of Object.values(manifest.mechanical))for(const id of ids)req.push({src:manifest.assets[id].src,z:zoneOf(id),t:8}); // optional: missing noises are silent
  const r=await window.SampleBank.prepare(ctx,req,{startWithin,onProgress:p=>{stats.loadedSamples=p.all.loaded;progress(p);}});
  return r.total;}
 function route(gain,withResonance=true){gain.connect(dry);if(roomFilter)gain.connect(roomFilter);if(withResonance)gain.connect(resIn);}
 function noise(id,when,amp,rate=1){const e=get(id);if(!e)return;const a=manifest.assets[id],len=lengthOf(id,e)/rate,
 source=ctx.createBufferSource(),gain=ctx.createGain();source.buffer=e.buffer;source.playbackRate.value=rate;const g=amp*(a&&!buffers.has(id)?a.gain:1);
 gain.gain.setValueAtTime(g,when);gain.gain.setValueAtTime(g,when+Math.max(0,len-.04));gain.gain.linearRampToValueAtTime(0,when+len);source.connect(gain);route(gain,false);
 const item={source,gain};auxiliary.add(item);source.onended=()=>{auxiliary.delete(item);source.disconnect();gain.disconnect();};source.start(when,e.onset);source.stop(when+len);}
 function fadeVoice(v,when){let t=v.n[0]+(when-v.when)*v.speed,level=Math.max(1e-7,v.amp*PianoPedal.levelAt(v.profile,t)),gain=v.gain.gain;
 // Cancelling a future ramp also removes its decay BEFORE `when`. Preserve
 // that ramp so repeated strikes / voice stealing cannot jump in volume.
 if(typeof gain.cancelAndHoldAtTime==='function')gain.cancelAndHoldAtTime(when);
 else{gain.cancelScheduledValues(when);if(when>v.when+.002)gain.exponentialRampToValueAtTime(level,when);else gain.linearRampToValueAtTime(level,when);}
 gain.setValueAtTime(level,when);gain.linearRampToValueAtTime(0,when+.040);for(const source of v.sources)try{source.stop(when+.045);}catch{}v.stopAt=when+.045;}
 function startNote(song,n,when,speed=1){
 // Layers whose recording is decoded play; when only one of a blended pair is
 // ready it plays alone at equal power. With none, the synthesized tone plays.
 let plan=notePlan(n),entries=plan.map(s=>get(s.id));const have=plan.filter((s,i)=>entries[i]);
 if(have.length&&have.length<plan.length){const norm=Math.sqrt(have.reduce((t,s)=>t+s.weight*s.weight,0));entries=entries.filter(Boolean);plan=have.map(s=>({...s,weight:s.weight/norm}));}
 const recorded=have.length>0,
  tone=recorded?null:{ring:clamp(7*2**(-(n[2]-40)/22),.7,9)*1.4},
  duration=recorded?Math.max(...plan.map((s,i)=>lengthOf(s.id,entries[i])/s.rate)):tone.ring,profile=dampingEnvelope(song,n,speed,duration),gain=ctx.createGain(),amp=.85*(n[3]/127)**1.15,sources=[];
 gain.gain.setValueAtTime(0,when);gain.gain.linearRampToValueAtTime(amp,when+.002);for(const point of profile.points.slice(2))gain.gain.exponentialRampToValueAtTime(Math.max(1e-7,amp*point.level),when+(point.t-n[0])/speed);route(gain);
 const live=[...voices].filter(v=>v.stopAt>when+.050),same=live.filter(v=>v.n[2]===n[2]&&v.when<when-.000001).sort((a,b)=>a.when-b.when);for(const v of same.slice(0,Math.max(0,same.length-1)))fadeVoice(v,when);if(live.length>=128){let old=live.reduce((a,b)=>a.amp*Math.exp(-(when-a.when)/3)<b.amp*Math.exp(-(when-b.when)/3)?a:b);fadeVoice(old,when);}
 const voice={sources,gain,n,profile,when,speed,amp,stopAt:when+(profile.stop-n[0])/speed+.005,recorded};voices.add(voice);
 const stopAt=Math.max(when+.004,when+(profile.stop-n[0])/speed+.005),nodes=[];let active=0;
 const done=()=>{if(--active===0){voices.delete(voice);for(const x of nodes)try{x.disconnect();}catch{}gain.disconnect();}};
 if(recorded){plan.forEach((s,i)=>{const e=entries[i],source=ctx.createBufferSource(),balance=ctx.createGain(),a=manifest.assets[s.id];source.buffer=e.buffer;source.playbackRate.value=s.rate;balance.gain.value=s.weight*(a&&!buffers.has(s.id)?a.gain:1);source.connect(balance);balance.connect(gain);sources.push(source);nodes.push(source,balance);active++;source.onended=done;source.start(when,e.onset);source.stop(Math.min(when+lengthOf(s.id,e)/s.rate,stopAt));});}
 else{const f=440*2**((n[2]-69)/12),v=n[3]/127,parts=[];let norm=0;for(let k=1;k<=5&&f*k<16000;k++)norm+=(1/k**1.4)*(k===1?1:.35+.65*v);
  for(let k=1;k<=5&&f*k<16000;k++){const osc=ctx.createOscillator(),g=ctx.createGain(),a=.5*(1/k**1.4)*(k===1?1:.35+.65*v)/norm,decay=tone.ring/1.4/k**.8;osc.frequency.value=f*k*Math.sqrt(1+.0004*k*k);g.gain.setValueAtTime(a,when);g.gain.exponentialRampToValueAtTime(a*1e-3,when+Math.min(tone.ring,decay*6.9));osc.connect(g);g.connect(gain);sources.push(osc);nodes.push(osc,g);active++;osc.onended=done;osc.start(when);osc.stop(Math.min(when+tone.ring,stopAt));}}
 const releases=manifest.mechanical.keyRelease,register=clamp(Math.floor((n[2]-21)/24),0,releases.length-1),releaseTime=when+(profile.keyEnd-n[0])/speed;if(releaseTime>=when)noise(releases[register],releaseTime,.014*(n[3]/127)**.6,1+Math.sin(n[0]*17+n[2])*.008);
 stats.attacks.push({pitch:n[2],velocity:n[3],when,recorded,sources:plan.map(s=>({id:s.id,root:s.root,rate:s.rate,weight:s.weight,layer:s.layer}))});if(stats.attacks.length>512)stats.attacks.shift();return voice;
 }
 function startTransport(song,start,anchor,speed=1){const now=ctx.currentTime;pedalNoises.length=0;transport.gain.cancelScheduledValues(now);transport.gain.setValueAtTime(0,now);transport.gain.linearRampToValueAtTime(1,Math.max(now+.01,anchor));let depth=pedalAt(song,start);resIn.gain.cancelScheduledValues(now);resOut.gain.cancelScheduledValues(now);resIn.gain.setValueAtTime(depth,anchor);resOut.gain.setValueAtTime(.032*depth,anchor);
 for(let i=0;i<song.pedals.length;i++){let p=song.pedals[i];if(p[0]<=start)continue;let when=anchor+(p[0]-start)/speed,value=p[1]/127;resIn.gain.setValueAtTime(depth,when);resIn.gain.linearRampToValueAtTime(value,when+.015);resOut.gain.setValueAtTime(.032*depth,when);resOut.gain.linearRampToValueAtTime(.032*value,when+.045);if((depth>=.5)!==(value>=.5)){let ids=value>=.5?manifest.mechanical.pedalDown:manifest.mechanical.pedalUp;pedalNoises.push({id:ids[i%ids.length],when});}depth=value;}
 }
 // Pedal noises are scheduled like notes, a moment ahead, so a noise whose
 // recording arrives during the piece still sounds (pump() from the scheduler).
 function pump(){const now=ctx.currentTime;while(pedalNoises.length&&pedalNoises[0].when<now+.2){const e=pedalNoises.shift();if(e.when>=now-.01)noise(e.id,Math.max(now,e.when),.020);}}
 function stopAll(){const now=ctx.currentTime;pedalNoises.length=0;transport.gain.cancelScheduledValues(now);transport.gain.setValueAtTime(0,now);for(const v of voices){try{v.gain.gain.cancelScheduledValues(now);v.gain.gain.setValueAtTime(0,now);for(const source of v.sources)source.stop(now);}catch{}}voices.clear();for(const a of auxiliary)try{a.source.stop(now);}catch{}auxiliary.clear();resIn.gain.cancelScheduledValues(now);resIn.gain.setValueAtTime(0,now);resOut.gain.cancelScheduledValues(now);resOut.gain.setValueAtTime(0,now);if(room){room.buffer=null;room.buffer=roomIR;}resonance.buffer=null;resonance.buffer=resIR;}
 return{master,voices,stats,loadForSong,startNote,startTransport,stopAll,pump,latency:.006,buffers};
}
// Transport lookahead shared by app.js and shell.js: fire notes due within 180 ms, skip >10 ms late; returns next.
function scheduleAhead(ctx,notes,next,startPos,anchor,speed,fire){let t=startPos+(ctx.currentTime-anchor)*speed,horizon=t+.18*speed;while(next<notes.length&&notes[next][0]<horizon){let i=next++,when=anchor+(notes[i][0]-startPos)/speed;if(when>=ctx.currentTime-.01)fire(i,Math.max(ctx.currentTime,when))}return next}
return{create,layerMix,notePlan,sampleFor,dampingEnvelope,impulse,scheduleAhead};
})();
