(()=>{'use strict';
function tempoAt(s,t){let a=s.scoreMetadata.tempos,l=0,r=a.length;while(l<r){let m=(l+r)>>1;if(a[m].time<=t)l=m+1;else r=m}return a[Math.max(0,l-1)]}
function beatAt(s,t){let p=tempoAt(s,t);return p.beat+(t-p.time)*p.bpm/60}
function timeAt(s,b){let a=s.scoreMetadata.tempos,p=a[0];for(const q of a){if(q.beat>b)break;p=q}return p.time+(b-p.beat)*60/p.bpm}
const cache=new WeakMap(),sharpSteps=[0,0,1,1,2,3,3,4,4,5,5,6],flatSteps=[0,1,1,2,2,3,4,4,5,5,6,6];
function signatureAt(s,beat){let sig={beat:0,numerator:4,denominator:4};for(let q of s.scoreMetadata.timeSignatures)if(q.beat<=beat) sig=q;return sig}
function keyAt(s,beat){let key={beat:0,fifths:0};for(const q of s.scoreMetadata.keySignatures||[])if(q.beat<=beat)key=q;return key}
const sharpOrder=[3,0,4,1,5,2,6],flatOrder=[6,2,5,1,4,0,3]; // F C G D A E B / B E A D G C F
function keyAccidentals(fifths=0){
 const altered=Array(7).fill(0),order=fifths<0?flatOrder:sharpOrder;
 for(let i=0;i<Math.min(7,Math.abs(fifths));i++)altered[order[i]]=fifths<0?-1:1;
 return altered;
}
function spellPitch(p,fifths=0){
 const pc=((p%12)+12)%12,naturals=[0,2,4,5,7,9,11],defaults=keyAccidentals(fifths),
  preferred=(fifths<0?flatSteps:sharpSteps)[pc];
 let best=null;
 for(let letter=0;letter<7;letter++){
  let alteration=pc-naturals[letter];if(alteration>6)alteration-=12;if(alteration< -6)alteration+=12;
  if(Math.abs(alteration)>1)continue;
  const octave=(p-naturals[letter]-alteration)/12,
   cost=(alteration===defaults[letter]?0:10)+(alteration===0?0:.02)+
    ((fifths<0?alteration>0:alteration<0)?.2:0)+(letter===preferred?0:.1);
  if(!best||cost<best.cost)best={diatonic:octave*7+letter,letter,octave,alteration,cost};
 }
 return{diatonic:best.diatonic,letter:best.letter,octave:best.octave,alteration:best.alteration};
}
function keyGlyphs(fifths,bass=false){
 const sharpTreble=[0,3,-1,2,5,1,4],flatTreble=[4,1,5,2,6,3,7];
 const sharpBass=[2,5,1,4,7,3,6],flatBass=[6,3,7,4,8,5,9];
 const offsets=fifths<0?(bass?flatBass:flatTreble):(bass?sharpBass:sharpTreble);
 return Array.from({length:Math.min(7,Math.abs(fifths||0))},(_,i)=>({symbol:fifths<0?'♭':'♯',halfSteps:offsets[i]}));
}
function flagCount(duration){return duration<.21?3:duration<.42?2:duration<.85?1:0}
function model(s){if(cache.has(s))return cache.get(s);let m=s.notes.map(n=>({n,beat:beatAt(s,n[6]??n[0]),duration:Math.max(.125,beatAt(s,(n[6]??n[0])+(n[7]??n[1]))-beatAt(s,n[6]??n[0]))})).sort((a,b)=>a.beat-b.beat||a.n[2]-b.n[2]),lanes=Array.from({length:4},()=>[]),beams=[],clusters=[];
 for(const e of m){let lane=(e.n[2]<60?0:2)+e.n[4],arr=lanes[lane],last=arr.at(-1);if(last&&Math.abs(e.beat-last.beat)<.045)last.notes.push(e);else{last={beat:e.beat,notes:[e],lane};arr.push(last);clusters.push(last)}e.cluster=last;}
 // A chord whose tones straddle the middle-C lane split is still one chord:
 // fold the smaller same-hand cluster at the same beat into its partner so
 // the tones share a stem, flags and any beam: a broken-chord figure
 // whose tones straddle the lane split is one chord, however uneven
 // the measured note lengths are (the long side is usually pedal
 // ring, so the merged chord takes the shorter side's value below).
 // Only the pitch rule still separates them: nearest tones more than
 // an octave apart keep separate flags (the same rule breaks beams).
 // Ornaments first: a lone note crushed .01-.05 beats before the
 // next note of the same hand, where that note is a main position
 // (not itself part of a fast run) and the pair is not an octave
 // doubling, is a grace note -- it borrows its time from the note it
 // decorates, so it neither folds into a chord nor takes a full
 // rhythmic position. Print sets these small, with a slashed stem.
 {const sorted=[...clusters].sort((a,b)=>a.beat-b.beat);
  for(const hand of [0,1]){const hc=sorted.filter(c=>c.notes[0].n[4]===hand);
   for(let i=0;i+1<hc.length;i++){const a=hc[i],b=hc[i+1],d=b.beat-a.beat;
    if(d<=.01||d>=.05||a.notes.length!==1||b.notes.length!==1)continue;
    const after=hc[i+2];if(after&&after.beat-b.beat<.05)continue;
    if(b.notes.some(e=>Math.abs(e.n[2]-a.notes[0].n[2])===12))continue;
    a.grace=true;for(const e of a.notes)e.grace=true}}}
 for(let hand=0;hand<2;hand++){const pair=[lanes[hand],lanes[hand+2]];
  for(let li=0;li<2;li++){const arr=pair[li],other=pair[1-li];
   for(let i=arr.length-1;i>=0;i--){const cl=arr[i],partner=other.find(o=>Math.abs(o.beat-cl.beat)<.045);if(!partner||cl.grace||partner.grace)continue;
    const dA=Math.max(...cl.notes.map(e=>e.duration)),dB=Math.max(...partner.notes.map(e=>e.duration));
    const psA=cl.notes.map(e=>e.n[2]),psB=partner.notes.map(e=>e.n[2]),gapAB=Math.max(...psA)<Math.min(...psB)?Math.min(...psB)-Math.max(...psA):Math.max(...psB)<Math.min(...psA)?Math.min(...psA)-Math.max(...psB):0;
    if(gapAB>12)continue;
    const home=(hand===0)===(li===0),winner=cl.notes.length!==partner.notes.length?(cl.notes.length>partner.notes.length?cl:partner):(home?cl:partner),loser=winner===cl?partner:cl;
    winner.notes.push(...loser.notes);for(const e of loser.notes)e.cluster=winner;
    winner.valueDur=Math.min(dA,dB);
    const la=loser===cl?arr:other;la.splice(la.indexOf(loser),1);clusters.splice(clusters.indexOf(loser),1);
   }
  }
 }
 // A chord spread in slices is one chord: three or more clusters
 // of one hand follow within .095 beats, every slice after the
 // first carries two or more tones, and every tone is still
 // ringing when the next slice sounds (its measured length is
 // at least six times the gap -- pedal ring, not a measured
 // short value). The slices are one harmony delivered as a
 // spread gesture, so they merge into a single chord at the
 // first slice's beat, and render draws the arpeggio wave in
 // front of it -- the standard notation for a rolled chord.
 // Single-note arpeggio lines (the measured 64th-note runs in
 // hero and turkish) are a melodic texture, not chord slices,
 // and stay as written. This runs after the fold above, so a
 // spread whose root folded into its first slice merges from
 // the folded shape.
 {const sorted=[...clusters].sort((a,b)=>a.beat-b.beat);
  for(const hand of [0,1]){const hc=sorted.filter(c=>c.notes[0].n[4]===hand);let chain=[];
   const flush=()=>{if(chain.length>=3&&chain.slice(1).every(cl=>cl.notes.length>=2)&&chain.every((cl,i)=>i+1>=chain.length||Math.min(...cl.notes.map(e=>e.duration))>=6*(chain[i+1].beat-cl.beat))){const head=chain[0];head.spread=true;
     for(const cl of chain.slice(1)){for(const e of cl.notes){e.cluster=head;head.notes.push(e)}const la=lanes[cl.lane];la.splice(la.indexOf(cl),1);clusters.splice(clusters.indexOf(cl),1)}
     for(const e of head.notes)e.spread=true}
    chain=[]};
   for(let i=0;i<hc.length;i++){if(i+1<hc.length){const g=hc[i+1].beat-hc[i].beat;if(g>.01&&g<=.095){if(!chain.length)chain.push(hc[i]);chain.push(hc[i+1]);continue}}flush()}
   flush()}}
 // Beams are formed per hand, not per pitch lane. The lanes split a
 // hand at middle C -- an artifact from when the staff itself was
 // chosen by pitch -- so a melodic figure that crosses middle C (an
 // ascending F-C-Eb-A, say) was torn in two: its low first note beamed
 // forward to the next low-lane notes, past the rest of the figure.
 // On one staff a hand's flagged run is one gesture; the pitch-gap
 // rule below still breaks the beam between distant notes.
 for(const pair of [[lanes[0],lanes[2]],[lanes[1],lanes[3]]]){const lane=[...pair[0],...pair[1]].sort((a,b)=>a.beat-b.beat);let group=[];const finish=()=>{if(group.length>1){let beam={clusters:group.slice()};beams.push(beam);for(const cl of group){cl.beam=beam;for(const e of cl.notes)e.beam=beam}}group=[]};
  for(let i=0;i<lane.length;i++){let cl=lane[i],next=lane[i+1],duration=cl.valueDur??Math.max(...cl.notes.map(e=>e.duration)),delta=next?next.beat-cl.beat:Infinity;
   // MIDI note-offs are often shorter than the written rhythmic value.
   if(delta<1.6&&duration>=delta*.64&&duration<=delta*1.10)duration=delta;
   cl.value=duration;cl.flags=flagCount(duration);for(const e of cl.notes)e.flags=cl.flags;cl.lo=Math.min(...cl.notes.map(e=>e.n[2]));cl.hi=Math.max(...cl.notes.map(e=>e.n[2]));
   let sig=signatureAt(s,cl.beat),unit=sig.denominator===8&&sig.numerator%3===0?1.5:4/sig.denominator,cell=Math.floor((cl.beat-sig.beat+.035)/unit),key=sig.beat+':'+cell,prev=group.at(-1);
   if(!cl.flags){finish();continue}if(prev&&(prev.cell!==key||cl.beat-prev.beat>Math.max(.62,prev.rhythm*1.4)||(cl.lo>prev.hi?cl.lo-prev.hi:prev.lo>cl.hi?prev.lo-cl.hi:0)>12))finish();cl.cell=key;cl.rhythm=duration;group.push(cl);
  }finish();
 }
 // A key signature applies to every octave; a bar's accidentals override it
 // for the same written pitch only until the next barline or key change.
 let measure=null,barAlterations=new Map();
 for(const e of m){
  const key=keyAt(s,e.beat),sig=signatureAt(s,e.beat),bar=sig.numerator*4/sig.denominator,
   measureId=sig.beat+':'+Math.floor((e.beat-sig.beat+1e-6)/bar)+':'+key.beat+':'+key.fifths;
  if(measure!==measureId){measure=measureId;barAlterations=new Map();}
  const written=spellPitch(e.n[2],key.fifths),id=written.diatonic;
  const initial=keyAccidentals(key.fifths)[written.letter],previous=barAlterations.has(id)?barAlterations.get(id):initial;
  e.spelling={...written,accidental:written.alteration===previous?null:written.alteration===0?'♮':written.alteration>0?'♯':'♭'};
  barAlterations.set(id,written.alteration);
 }
 // These staff relationships and sounding spans do not change while playing.
 // Build them once rather than allocating and sorting the whole piece per frame.
 m.nextOnStaff=new Map();const lastByHand=[null,null];
 for(const cl of clusters){const hand=cl.notes[0].n[4];if(lastByHand[hand])m.nextOnStaff.set(lastByHand[hand],cl);lastByHand[hand]=cl}
 m.soundingSpans=[0,1].map(hand=>{
  const spans=[];for(const cl of clusters){const es=cl.notes.filter(e=>e.n[4]===hand);if(es.length)spans.push([cl.beat,cl.beat+Math.max(...es.map(e=>e.duration))])}
  spans.sort((a,b)=>a[0]-b[0]);const merged=[];
  for(const sp of spans){const last=merged.at(-1);if(last&&sp[0]<=last[1]+.02)last[1]=Math.max(last[1],sp[1]);else merged.push([...sp])}
  return merged;
 });
 for(const cl of clusters)cl.performedRoll=cl.notes.some(e=>e.n[6]!==undefined);
 m.beams=beams;m.clusters=clusters;cache.set(s,m);return m}
// Horizontal scale that follows the music's density. Real engraving
// gives crowded bars more width; a scrolling score can do the same with
// a precomputed space map: around any onset gap of g beats (per staff),
// the scale asks for NEED/g px per beat so noteheads (9.6px) keep a
// minimum gap, clamped to [base, base*2.2] and smoothed so the scroll
// speed changes gently. Sparse music keeps the base scale untouched.
const spaceCache=new WeakMap();
function spaceMap(s,base){let per=spaceCache.get(s);if(!per){per=new Map();spaceCache.set(s,per)}
 if(per.has(base))return per.get(base);
 let m=model(s),q=1/16,lastBeat=0;
 for(const cl of m.clusters)lastBeat=Math.max(lastBeat,cl.beat+1);
 let n=Math.ceil(lastBeat/q)+128,req=new Float32Array(n);
 for(const bass of [true,false]){let onsets=m.clusters.filter(cl=>cl.notes.some(e=>(e.n[4]===1)===bass)).map(cl=>cl.beat).sort((a,b)=>a-b);
  for(let i=1;i<onsets.length;i++){let g=onsets[i]-onsets[i-1];if(g<=.02||g>=.6)continue;let need=12.4/g,
    a=Math.max(0,Math.floor((onsets[i-1]-.5)/q)),b=Math.min(n-1,Math.ceil((onsets[i]+.5)/q));
   for(let k=a;k<=b;k++)if(need>req[k])req[k]=need}}
 let pxs=new Float32Array(n);for(let i=0;i<n;i++)pxs[i]=Math.min(base*2.2,Math.max(base,req[i]));
 for(let pass=0;pass<2;pass++){let pre=new Float32Array(n+1);for(let i=0;i<n;i++)pre[i+1]=pre[i]+pxs[i];
  let out=new Float32Array(n),R=6;for(let i=0;i<n;i++){let a=Math.max(0,i-R),b=Math.min(n,i+R+1);out[i]=(pre[b]-pre[a])/(b-a)}pxs=out}
 let X=new Float32Array(n+1);for(let i=0;i<n;i++)X[i+1]=X[i]+pxs[i]*q;
 let at=beat=>{let f=Math.min(n-1e-6,Math.max(0,beat/q)),i=Math.floor(f);return X[i]+(X[i+1]-X[i])*(f-i)},
  beatAt=x=>{x=Math.min(X[n]-1e-6,Math.max(0,x));let lo=0,hi=n;while(lo<hi){let mid=(lo+hi)>>1;if(X[mid]<=x)lo=mid+1;else hi=mid}let i=Math.max(1,lo)-1;return(i+(x-X[i])/Math.max(1e-9,X[i+1]-X[i]))*q};
 let sm={at,beatAt};per.set(base,sm);return sm}
// Temporary clef changes in the lower staff, the published piano
// score's own answer to left-hand passages that climb out of the bass
// staff: rather than shifting those chords an octave under an 8va mark,
// the lower staff itself switches to the treble clef until the hand
// settles back down. A cluster turns the staff to treble when its top
// tone would need a fourth ledger line in bass clef, and back to bass
// once the top tone is within one ledger line of the bass staff;
// clusters between the two thresholds keep the current clef, so the
// clef never flickers on borderline chords. starts holds the first
// cluster of each run in the new clef, where render draws the small
// change-of-clef glyph.
const clefCache=new WeakMap();
function clefsOf(s){let hit=clefCache.get(s);if(hit)return hit;
 let m=model(s),clefOf=new Map(),starts=new Set(),cur='bass',prev='bass';
 let lhs=m.clusters.filter(cl=>cl.notes[0].n[4]===1).sort((a,b)=>a.beat-b.beat);
 for(const cl of lhs){let mx=Math.max(...cl.notes.map(e=>e.spelling.diatonic));
  if(mx>40)cur='treble';else if(mx<=36)cur='bass';
  clefOf.set(cl,cur);if(cur!==prev)starts.add(cl);prev=cur}
 let out={clefOf,starts};clefCache.set(s,out);return out}
// Vertical ink range of the whole piece, relative to the top staff line, with
// the same geometry render() draws: ledger-line heads, accidentals, 8va/8vb
// labels, stems and beams. render() shifts (and if need be scales) the strip
// by it, so nothing is cut off at the panel edges.
const extentCache=new WeakMap();
function extentsOf(s,px){let per=extentCache.get(s);if(!per)extentCache.set(s,per=new Map());let hit=per.get(px);if(hit)return hit;
 let m=model(s),{clefOf}=clefsOf(s),lo=-24,hi=132;// bar numbers and playhead; fingering row under the lower staff
 let add=(a,b=a)=>{lo=Math.min(lo,a);hi=Math.max(hi,b)};
 // Stems and beams follow render(): the natural direction, unless that would
 // run into the other staff's ink, when render() turns it away (up on the upper
 // staff, down on the lower one).
 const at=new Map(),sm=spaceMap(s,px),ink=[new Map(),new Map()],items=[];
 const near=(x0,x1,fn)=>{for(let k=Math.floor(x0/128);k<=Math.floor(x1/128);k++)fn(k)};
 const mark=(hand,b)=>near(b[0],b[1],k=>{let l=ink[hand].get(k);if(!l)ink[hand].set(k,l=[]);l.push(b)});
 const hits=(hand,[x0,x1,top,bot])=>{let found=false;near(x0,x1,k=>{found||=(ink[hand].get(k)||[]).some(b=>x0<b[1]&&b[0]<x1&&top<b[3]&&b[2]<bot)});return found};
 for(const cl of m.clusters){const hand=cl.notes[0].n[4],base=hand?72:0,ref=hand?(clefOf.get(cl)==='treble'?37:25):37,
   whole=!hand&&Math.min(...cl.notes.map(e=>e.spelling.diatonic))<30?-1:0,x=sm.at(cl.beat);
  const ys=cl.notes.map(e=>{let y=base+28-(e.spelling.diatonic-ref)*3.5,shift=whole||(hand?0:y<base-38?1:y>base+66?-1:0);y+=24.5*shift;
   add(y-(e.spelling.accidental?10:4),y+(e.spelling.accidental?9:4));if(shift>0)add(y-18);else if(shift<0)add(y+18);return y});
  for(const y of ys)mark(hand,[x-4.8,x+4.8,y-3.5,y+3.5]);
  at.set(cl,{x,ys,base,flags:cl.flags,centre:ys.reduce((a,y)=>a+(base+28-y)/3.5+ref,0)/ys.length});
  if(!cl.beam&&cl.value<3.6)items.push({hand,up:upOf([{ys,base}]),box(up){const edge=up?Math.min(...ys):Math.max(...ys);let tip=edge+(up?-24.5:24.5);
   if(up&&edge>base+14)tip=Math.min(tip,base+14);if(!up&&edge<base+14)tip=Math.max(tip,base+14);
   const stem=x+(up?4:-4),span=cl.flags?16+5*(cl.flags-1):0;return[stem,cl.flags?stem+8:stem+.1,up?tip:tip-span,up?tip+span:tip]}})
 }
 for(const beam of m.beams){const p=beam.clusters.map(cl=>at.get(cl));if(p.some(q=>!q))continue;
  const first=p[0],last=p.at(-1),steps=Math.round(last.centre-first.centre),rise=[0,.25,.5,.75,1,1.25,1.5][Math.min(6,Math.abs(steps))]*7,
   slope=steps===0?0:-Math.sign(steps)*rise/Math.max(1,last.x-first.x),thick=(Math.max(...p.map(g=>g.flags))-1)*5.25+3.5;
  items.push({hand:beam.clusters[0].notes[0].n[4],up:upOf(p),box(up){
   let cut=up?Infinity:-Infinity;for(const g of p){const v=(up?Math.min(...g.ys)-28:Math.max(...g.ys)+28)-slope*(g.x-first.x);cut=up?Math.min(cut,v):Math.max(cut,v)}
   for(const g of p){const edge=up?Math.min(...g.ys):Math.max(...g.ys),len=up?edge-(cut+slope*(g.x-first.x)):cut+slope*(g.x-first.x)-edge;if(len<17.5)cut+=up?len-17.5:17.5-len}
   cut=(up?Math.floor(cut/1.75):Math.ceil(cut/1.75))*1.75;
   const yA=cut,yB=cut+slope*(last.x-first.x),off=up?4:-4;
   return[first.x+off,last.x+off+.1,up?Math.min(yA,yB):Math.min(yA,yB)-thick,up?Math.max(yA,yB)+thick:Math.max(yA,yB)]}})
 }
 for(const it of items){it.ink=it.box(it.up);mark(it.hand,it.ink)}
 for(const it of items){const unsafe=it.hand===0?!it.up:it.up,b=unsafe&&hits(1-it.hand,it.ink)?it.box(it.hand===0):it.ink;add(b[2],b[3])}
 hit={lo:lo-4,hi:hi+4};per.set(px,hit);return hit}
function upOf(parts){let ys=parts.flatMap(p=>p.ys.map(y=>y-p.base-14)),above=ys.filter(y=>y<0).length,below=ys.length-above;
 if(above!==below)return below>above;return ys.reduce((a,y)=>Math.abs(y)>Math.abs(a)?y:a)>0}
const views=new WeakMap(); // canvas -> geometry of the last render
// timeAt(song, beat) reads the tempo map; timeAt(canvas, clientX) gives the song
// time under that x position in the canvas' last render (null if outside).
function scoreTimeAt(a,b){if(!a||typeof a.getContext!=='function')return timeAt(a,b);
 const v=views.get(a);if(!v)return null;const rect=a.getBoundingClientRect(),x=(b-rect.left)*(rect.width?v.width/rect.width:1);
 if(!(x>=v.left&&x<=v.width))return null;const beat=v.sm.beatAt(v.Xc+x/v.fit-v.cursor);
 return Math.max(0,Math.min(v.duration,timeAt(v.song,beat)))}
function render(canvas,s,t){let c=canvas.getContext('2d');if(!c)return;let w=canvas.clientWidth||900,h=canvas.clientHeight||180,d=Math.min(window.devicePixelRatio||1,2);if(canvas.width!==w*d||canvas.height!==h*d){canvas.width=w*d;canvas.height=h*d}c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h);c.fillStyle='#17191c';c.fillRect(0,0,w,h);
const fullWidth=w,ext=extentsOf(s,w<600?49:66),fit=Math.min(1,(h-4)/(ext.hi-ext.lo));w/=fit;h/=fit;
const ty=Math.max(2-(42+ext.lo),Math.min(0,h-2-(42+ext.hi)));
if(fit!==1||ty)c.setTransform(d*fit,0,0,d*fit,0,d*fit*ty);
let current=beatAt(s,t),px=w<600?49:66,key=keyAt(s,current),keyCount=Math.min(7,Math.abs(key.fifths||0)),
 keyStart=40,timeX=keyStart+Math.max(1,keyCount)*9+5,left=timeX+23,
 cursor=Math.max(left+20,Math.min(w*.32,260)),top=42,gap=7,staff2=top+72;
let line=(x,y,x2,y2,color='#6c655b',lw=1)=>{c.strokeStyle=color;c.lineWidth=lw;c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.stroke()};
for(let base of [top,staff2])for(let i=0;i<5;i++)line(8,base+i*gap,w,base+i*gap);c.fillStyle='#dfbe83';c.font='34px Bravura,Georgia,serif';c.fillText('𝄞',10,top+30);c.fillText('𝄢',10,staff2+25);
let signature=signatureAt(s,current);
c.font='21px Bravura,Georgia,serif';for(const [bass,base] of [[false,top],[true,staff2]])
 for(const [i,g] of keyGlyphs(key.fifths,bass).entries())c.fillText(g.symbol,keyStart+i*9,base+g.halfSteps*gap/2+6);
c.font='17px Georgia,serif';for(let base of [top,staff2]){c.fillText(signature.numerator,timeX,base+12);c.fillText(signature.denominator,timeX,base+29)}
let sm=spaceMap(s,px),Xc=sm.at(current),xPos=b=>cursor+(sm.at(b)-Xc);
let bar=signature.numerator*4/signature.denominator,start=sm.beatAt(Xc-(cursor-left)),end=sm.beatAt(Xc+(w-cursor));
for(let b=signature.beat+Math.ceil((start-signature.beat)/bar)*bar;b<end;b+=bar){let x=xPos(b);line(x,top,x,staff2+28,'#49453e');c.font='10px Arial';c.fillStyle='#a39a8c';c.fillText(String(Math.round((b-signature.beat)/bar)+1),x+4,top-10)}
let list=model(s),l=0,r=list.length;while(l<r){let m=(l+r)>>1;if(list[m].beat<start-.5)l=m+1;else r=m}
let active=s.notes.filter(n=>n[0]<=t&&n[0]+n[1]>t).map(n=>n[2]),glyphs=new Map();c.save();c.beginPath();c.rect(left,-ty,w-left,h);c.clip();
// Note geometry. Each hand is written on its own staff (right hand on
// the treble staff, left hand on the bass staff), the way piano music is
// usually laid out. On the upper staff a chord that would need a fourth
// ledger line below is written an octave closer under an 8vb mark -- the
// whole chord shifts, so its shape survives -- and a lone note more than
// five ledger lines out shifts by itself. The lower staff never shifts:
// high left-hand passages change the lower staff's own clef instead
// (see clefsOf), so left-hand notes always sit at their written pitch.
// A shift is one diatonic octave (7 staff steps = 24.5px), so heads land
// where an octave-away head would sit.
let clefMap=clefsOf(s);
let geom=e=>{let hand=e.n[4],base=hand?staff2:top,ref=hand?(clefMap.clefOf.get(e.cluster)==='treble'?37:25):37,
 y0=base+28-(e.spelling.diatonic-ref)*gap/2,pn=0;
 if(!hand){if(y0<base-38)pn=1;else if(y0>base+66)pn=-1}
 return{ax:xPos(e.cluster&&e.cluster.spread?e.cluster.beat:e.beat),y0,base,ref,dia0:e.spelling.diatonic,pn,on:e.n[0]<=t&&e.n[0]+e.n[1]>t}};
let clShift=cl=>{let dias=cl.notes.map(e=>e.spelling.diatonic);
 return cl.notes[0].n[4]?0:(Math.min(...dias)<30?-1:0)};
let place=(e,cl)=>{let g=geom(e),s=(cl?clShift(cl):0)||g.pn;
 return{ax:g.ax,y:g.y0+24.5*s,base:g.base,ref:g.ref,dia:g.dia0-7*s,shift:s,on:g.on}};
let vis=[];for(let i=l;i<list.length&&list[i].beat<=end+.4;i++)vis.push(list[i]);
let G=new Map();for(const e of vis){let g=place(e,e.cluster);g.color=g.on?'#ffcc70':'#d8d0c1';g.hx=g.ax;G.set(e,g)}
let groups=[];for(const e of vis){let lastG=groups.at(-1);if(lastG&&lastG.cl===e.cluster)lastG.items.push(e);else groups.push({cl:e.cluster,items:[e]})}
// Stem direction: a beamed group goes by majority, then by the note
// farthest from the middle line; a single cluster by its farthest note.
// Equidistant ties go down.
let dirOf=tones=>{let above=tones.filter(g=>g.y<g.base+14).length,below=tones.length-above;
 if(below>above)return true;if(above>below)return false;
 let far=tones.reduce((a,g)=>Math.abs(g.y-g.base-14)>Math.abs(a.y-a.base-14)?g:a);return far.y>far.base+14};
let beamUp=new Map(),visibleBeams=new Set(vis.map(e=>e.beam).filter(Boolean));
for(const beam of visibleBeams){let tones=[];for(const cl of beam.clusters)for(const e of cl.notes){let g=G.get(e);if(g)tones.push(g)}if(tones.length)beamUp.set(beam,dirOf(tones))}
// Cross-staff flag rule: when a beamed group's or a flagged cluster's
// flag ink would overlap the other staff -- its beams, flags or
// noteheads -- the direction is forced instead: the upper staff's flags
// point up, the lower staff's point down. Extents use the same geometry
// the beam pass below draws with, so the test sees what the reader
// will see. Flips only ever move ink away from the other staff, so one
// pass over the initial layout settles every conflict.
let beamPos=beam=>beam.clusters.map(cl=>{let tones=cl.notes.map(e=>{let g=G.get(e)||place(e,cl);return{x:g.ax,y:g.y,base:g.base,dia:g.dia}});
 return{cl,x:tones[0].x,base:tones[0].base,ys:tones.map(g=>g.y),centre:tones.reduce((a,g)=>a+g.dia,0)/tones.length}});
let beamBox=(beam,up)=>{let positions=beamPos(beam),first=positions[0],last=positions.at(-1),
 dSteps=Math.round(last.centre-first.centre),rise=[0,.25,.5,.75,1,1.25,1.5][Math.min(6,Math.abs(dSteps))]*gap,
 slope=dSteps===0?0:-Math.sign(dSteps)*rise/Math.max(1,last.x-first.x),stemOffset=up?4:-4;
 let intercept=up?Infinity:-Infinity;
 for(const g of positions){let edge=up?Math.min(...g.ys):Math.max(...g.ys),candidate=edge+(up?-28:28)-slope*(g.x-first.x);intercept=up?Math.min(intercept,candidate):Math.max(intercept,candidate)}
 for(const g of positions){let edge=up?Math.min(...g.ys):Math.max(...g.ys),len=up?edge-(intercept+slope*(g.x-first.x)):intercept+slope*(g.x-first.x)-edge;if(len<17.5)intercept+=up?len-17.5:17.5-len}
 intercept=(up?Math.floor(intercept/1.75):Math.ceil(intercept/1.75))*1.75;
 let beamY=x=>intercept+slope*(x-first.x-stemOffset),sp=(Math.max(...beam.clusters.map(c=>c.flags))-1)*5.25+3.5,
  yA=beamY(first.x+stemOffset),yB=beamY(last.x+stemOffset);
 return{x0:Math.min(first.x+stemOffset,last.x+stemOffset),x1:Math.max(first.x+stemOffset,last.x+stemOffset),top:up?Math.min(yA,yB):Math.min(yA,yB)-sp,bot:up?Math.max(yA,yB)+sp:Math.max(yA,yB)}};
let flagBox=(grp,up)=>{let items=grp.items.map(e=>G.get(e)),ys=items.map(g=>g.y),base=items[0].base,x=items[0].ax,
 stemX=x+(up?4:-4),edge=up?Math.min(...ys):Math.max(...ys),tip=edge+(up?-24.5:24.5),fl=grp.cl.flags,span=fl?16+5*(fl-1):0;
 if(up&&edge>base+14)tip=Math.min(tip,base+14);if(!up&&edge<base+14)tip=Math.max(tip,base+14);
 return{x0:stemX,x1:fl?stemX+8:stemX,top:up?tip:tip-span,bot:up?tip+span:tip}};
let clusterDir=new Map(),flagItems=[];
for(const beam of visibleBeams){if(!beamUp.has(beam))continue;let up=beamUp.get(beam);
 flagItems.push({staff:beam.clusters[0].notes[0].n[4],box:beamBox(beam,up),up,beam})}
for(const grp of groups){let cl=grp.cl;if(cl.beam)continue;let up=dirOf(grp.items.map(e=>G.get(e)));clusterDir.set(cl,up);
 flagItems.push({staff:cl.notes[0].n[4],box:flagBox(grp,up),up,cl})}
let headsByStaff=[[],[]];for(const e of vis)headsByStaff[G.get(e).base===staff2?1:0].push(G.get(e));
const xOv=(a,b)=>a.x0<b.x1&&b.x0<a.x1,yOv=(a,b)=>a.top<b.bot&&b.top<a.bot;
for(const it of flagItems){let unsafe=it.staff===0?!it.up:it.up;if(!unsafe)continue;
 let hit=flagItems.some(jt=>jt.staff!==it.staff&&xOv(it.box,jt.box)&&yOv(it.box,jt.box))||
  headsByStaff[1-it.staff].some(g=>xOv(it.box,{x0:g.ax-4.8,x1:g.ax+4.8})&&yOv(it.box,{top:g.y-3.5,bot:g.y+3.5}));
 if(!hit)continue;let nu=it.staff===0;
 if(it.beam)beamUp.set(it.beam,nu);else clusterDir.set(it.cl,nu);it.up=nu}
for(const beam of visibleBeams)if(beamUp.has(beam))for(const cl of beam.clusters)clusterDir.set(cl,beamUp.get(beam));
let nextOnStaff=list.nextOnStaff;
let layout=new Map();
for(const grp of groups){let cl=grp.cl,up=clusterDir.get(cl)??(cl.beam&&beamUp.has(cl.beam)?beamUp.get(cl.beam):dirOf(grp.items.map(e=>G.get(e))));layout.set(cl,up);
 let subs=new Map();for(const e of grp.items){let g=G.get(e);if(!subs.has(g.base))subs.set(g.base,[]);subs.get(g.base).push(e)}
 for(const [base,items] of subs){
  // Seconds in a chord: heads alternate sides of the stem, displaced by a
  // head width, phased so the note on the stem's own side stays put (the
  // bottom note for stem-up, the top note for stem-down).
  let sorted=[...items].sort((a,b)=>G.get(a).dia-G.get(b).dia),chain=[];
  let flush=()=>{chain.forEach((e,i)=>{let side=up?i%2:(chain.length-1-i)%2;if(side)G.get(e).hx=G.get(e).ax+(up?8.5:-8.5)});chain=[]};
  for(const e of sorted){if(chain.length&&G.get(e).dia-G.get(chain.at(-1)).dia!==1)flush();chain.push(e)}flush();
  // Accidentals zig-zag into columns: the highest accidental sits closest
  // to the heads, then the lowest, then the next-highest; a column is
  // reused only for an accidental a seventh or more away.
  let accs=items.filter(e=>e.spelling.accidental);
  if(accs.length){let asc=[...accs].sort((a,b)=>a.spelling.diatonic-b.spelling.diatonic),order=[],i0=0,i1=asc.length-1,hi=true;
   while(i0<=i1){order.push(hi?asc[i1--]:asc[i0++]);hi=!hi}
   let cols=[],minLeft=Math.min(...items.map(e=>G.get(e).hx))-4.8;
   for(const e of order){let dia=e.spelling.diatonic,ci=cols.findIndex(col=>col.every(d2=>Math.abs(d2-dia)>=6));if(ci<0){cols.push([]);ci=cols.length-1}cols[ci].push(dia);
    G.get(e).accX=minLeft-1.5-ci*10-(e.spelling.accidental==='♯'?8.5:6.5)}}
 }}
// Rests: where a whole staff is silent for whole beats, draw the rest the
// beat calls for (never across the half-bar; a full silent bar takes a
// whole rest centred in the bar).
for(const [bass,base] of [[false,top],[true,staff2]]){
 let merged=list.soundingSpans[bass?1:0];
 c.fillStyle='#a39a8c';
 let restHalf=cx=>{c.fillRect(cx-4,base+9.5,8,4.5)},restWhole=cx=>{c.fillRect(cx-4,base+7,8,4.5)},
  restBeat=(u,unit)=>{let cx=xPos(u+unit/2);if(cx<left+8||cx>w-4)return;
   if(unit===2)restHalf(cx);else{c.font='20px Bravura,Georgia,serif';c.fillText(unit===.5?'𝄾':'𝄽',cx-5,base+20);if(unit===1.5){c.beginPath();c.ellipse(cx+6.5,base+10.5,1.6,1.6,0,0,Math.PI*2);c.fill()}}};
 for(let i=1;i<merged.length;i++){let g0=merged[i-1][1],g1=merged[i][0];if(g1-g0<.95||g1<start||g0>end)continue;
  let sig=signatureAt(s,g0+.01),barLen=sig.numerator*4/sig.denominator,unit=sig.denominator===8&&sig.numerator%3===0?1.5:4/sig.denominator,pos=g0;
  while(pos<g1-.05){let barStart=sig.beat+Math.floor((pos-sig.beat+1e-6)/barLen)*barLen;
   if(Math.abs(pos-barStart)<.08&&g1-pos>=barLen-.08){let cx=xPos(barStart+barLen/2);if(cx>=left+8&&cx<=w-4)restWhole(cx);pos+=barLen;continue}
   let u=sig.beat+Math.ceil((pos-sig.beat-.08)/unit)*unit;
   if(u+unit>g1+.08)break;
   if(unit===1&&barLen>=3){let idx=Math.round(((u-sig.beat)%barLen+barLen)%barLen);if((idx===0||(barLen===4&&idx===2))&&u+2<=g1+.08){let cx=xPos(u+1);if(cx>=left+8&&cx<=w-4)restHalf(cx);u+=2;pos=u;continue}}
   restBeat(u,unit);pos=u+unit}
 }}
// Heads, ledger lines, accidentals, octave labels and augmentation dots,
// cluster by cluster (a chord's parts are laid out together, above).
let dotted=v=>[3,1.5,.75].some(dv=>Math.abs(v-dv)<.06);
for(const grp of groups){let cl=grp.cl,subs=new Map();for(const e of grp.items){let g=G.get(e);if(!subs.has(g.base))subs.set(g.base,[]);subs.get(g.base).push(e)}
 // A change of the lower staff's clef is announced by a small clef
 // glyph just before the first cluster written in the new clef.
 if(clefMap.starts.has(cl)){let cc=clefMap.clefOf.get(cl);c.fillStyle='#dfbe83';c.font='22px Bravura,Georgia,serif';c.fillText(cc==='treble'?'𝄞':'𝄢',Math.min(...grp.items.map(e=>G.get(e).ax))-13,staff2+(cc==='treble'?22:17))}
 for(const [base,items] of subs){let color=items.some(e=>G.get(e).on)?'#ffcc70':'#d8d0c1',xs=items.map(e=>G.get(e).hx),xLo=Math.min(...xs)-7.1,xHi=Math.max(...xs)+7.1,
   minY=Math.min(...items.map(e=>G.get(e).y)),maxY=Math.max(...items.map(e=>G.get(e).y));
  // A spread chord carries the arpeggio wave in front of it: a
  // vertical wavy line spanning the chord, left of any accidentals.
  if(cl.spread||cl.performedRoll){let wx=Math.min(...items.map(e=>{let g=G.get(e);return g.accX!==undefined?g.accX:g.hx-4.8}))-6.5;
   c.strokeStyle=color;c.lineWidth=1.2;c.beginPath();
   for(let y=minY-4;y<=maxY+4;y+=1.75){let wxx=wx+2*Math.sin((y-minY+4)/7*Math.PI*2);if(y<=minY-3.9)c.moveTo(wxx,y);else c.lineTo(wxx,y)}
   c.stroke()}
  // Ledger lines are a little heavier than staff lines and reach a third
  // of a space past the outermost heads, displaced ones included.
  for(let yy=base-7;yy>=minY-1;yy-=7)line(xLo,yy,xHi,yy,color,1.3);for(let yy=base+35;yy<=maxY+1;yy+=7)line(xLo,yy,xHi,yy,color,1.3);
  for(const e of items){let g=G.get(e);
   if(g.accX!==undefined){c.fillStyle=g.color;c.font='15px Bravura,Georgia,serif';c.fillText(e.spelling.accidental,g.accX,g.y+5)}
   c.fillStyle=g.color;c.strokeStyle=g.color;c.beginPath();c.ellipse(g.hx,g.y,e.grace?3.3:4.8,e.grace?2.4:3.5,-.35,0,Math.PI*2);if(e.duration>=1.8){c.lineWidth=1.6;c.stroke()}else c.fill();
   glyphs.set(e,{x:g.hx,ax:g.ax,y:g.y,base:g.base,color:g.color,on:g.on,dia:g.dia,ref:g.ref})}
  let shifted=items.filter(e=>G.get(e).shift);
  if(shifted.length){let g0=G.get(shifted[0]);c.fillStyle=g0.color;c.font='9px Arial';
   if(g0.shift>0)c.fillText('8va',g0.ax-8,Math.max(9-ty,Math.min(...shifted.map(e=>G.get(e).y))-9));
   else c.fillText('8vb',g0.ax-8,Math.min(h-ty-3,Math.max(...shifted.map(e=>G.get(e).y))+15))}
  // A dot goes in the space to the right of the head -- for a head on a
  // line, the space above that line -- and tones sharing a space (a
  // second apart) share one dot.
  if(dotted(cl.value)&&!cl.grace){let dotYs=new Set(),maxRight=Math.max(...xs)+4.8;
   for(const e of items){let g=G.get(e),onLine=(((g.dia-g.ref)%2)+2)%2===0;dotYs.add(onLine?g.y-3.5:g.y)}
   c.fillStyle=color;for(const dy of dotYs){c.beginPath();c.ellipse(maxRight+4.5,dy,1.6,1.6,0,0,Math.PI*2);c.fill()}}
 }}
let beamCount=0;
for(const beam of visibleBeams){let visible=beam.clusters.some(cl=>cl.notes.some(e=>glyphs.has(e)));if(!visible)continue;
 const positions=beam.clusters.map(cl=>{let tones=cl.notes.map(e=>glyphs.get(e)||(()=>{let g=place(e,cl);return{x:g.ax,ax:g.ax,y:g.y,base:g.base,dia:g.dia}})());
  return{cl,x:tones[0].ax,base:tones[0].base,ys:tones.map(g=>g.y),centre:tones.reduce((a,g)=>a+g.dia,0)/tones.length}}),
 // Beam slope follows the pitch interval between the first and last
 // clusters, quantised to quarter spaces (a second earns 0.25, up to 1.5
 // for a seventh or more; an even contour stays flat).
 up=beamUp.get(beam)??(positions.reduce((sum,g)=>sum+g.ys[0]-g.base,0)/positions.length>14),first=positions[0],last=positions.at(-1),
 dSteps=Math.round(last.centre-first.centre),rise=[0,.25,.5,.75,1,1.25,1.5][Math.min(6,Math.abs(dSteps))]*gap,
 slope=dSteps===0?0:-Math.sign(dSteps)*rise/Math.max(1,last.x-first.x),stemOffset=up?4:-4;
 let intercept=up?Infinity:-Infinity;for(const g of positions){let edge=up?Math.min(...g.ys):Math.max(...g.ys),candidate=edge+(up?-28:28)-slope*(g.x-first.x);intercept=up?Math.min(intercept,candidate):Math.max(intercept,candidate)}
 // No stem in a beam is shorter than 2.5 spaces, and the beam's ends snap
 // to a quarter-space grid so they sit cleanly against the staff lines.
 for(const g of positions){let edge=up?Math.min(...g.ys):Math.max(...g.ys),len=up?edge-(intercept+slope*(g.x-first.x)):intercept+slope*(g.x-first.x)-edge;if(len<17.5)intercept+=up?len-17.5:17.5-len}
 intercept=(up?Math.floor(intercept/1.75):Math.ceil(intercept/1.75))*1.75;
 let beamY=x=>intercept+slope*(x-first.x-stemOffset),drawBeam=(a,b,level)=>{let offset=(up?1:-1)*level*5.25;c.fillStyle='#d8d0c1';c.beginPath();c.moveTo(a,beamY(a)+offset);c.lineTo(b,beamY(b)+offset);c.lineTo(b,beamY(b)+offset+(up?3.5:-3.5));c.lineTo(a,beamY(a)+offset+(up?3.5:-3.5));c.fill()};
 for(const g of positions){let x=g.x+stemOffset;for(const y of g.ys)line(x,y,x,beamY(x),g.cl.notes.some(e=>glyphs.get(e)?.on)?'#ffcc70':'#d8d0c1')}
 drawBeam(first.x+stemOffset,last.x+stemOffset,0);
 for(let level=1;level<3;level++)for(let i=0;i<positions.length;i++){let g=positions[i];if(g.cl.flags<=level)continue;let next=positions[i+1],prev=positions[i-1];if(next&&next.cl.flags>level)drawBeam(g.x+stemOffset,next.x+stemOffset,level);else if(!prev||prev.cl.flags<=level){let direction=next?1:-1,length=Math.min(9,Math.abs((next||prev)?.x-g.x||20)*.4);drawBeam(g.x+stemOffset,g.x+stemOffset+direction*length,level)}}beamCount++;
}
// Unbeamed clusters get one shared stem and one set of flags per cluster.
// The stem runs 3.5 spaces from the tip-side head, extended so its tip
// still reaches the middle line when the chord sits far outside the
// staff, and flags always sweep to the right of the stem.
for(const cl of list.clusters){if(cl.beam||!(cl.value<3.6))continue;let gs=cl.notes.map(e=>glyphs.get(e)).filter(Boolean);if(!gs.length)continue;let base=gs[0].base,x=gs[0].ax,ys=gs.map(g=>g.y),up=layout.get(cl)??(ys.reduce((a,b)=>a+b,0)/ys.length>base+14),stemX=x+(up?4:-4),edge=up?Math.min(...ys):Math.max(...ys),tip=edge+(up?-24.5:24.5),sweep=10,endS=6;
if(up&&edge>base+14)tip=Math.min(tip,base+14);if(!up&&edge<base+14)tip=Math.max(tip,base+14);
let color=cl.notes.some(e=>glyphs.get(e)?.on)?'#ffcc70':'#d8d0c1';
for(const y of ys)line(stemX,y,stemX,tip,color);
if(cl.flags){let nx=nextOnStaff.get(cl),ng=nx?nx.notes.map(e=>glyphs.get(e)).filter(Boolean):[];
 // A flag never reaches into the next cluster on its staff: when the
 // next onset is close, the flag's sweep shrinks to fit the room
 // before the next head, accidental or stem that it would cross.
 if(ng.length){let nUp=layout.get(nx)??(ng.reduce((a,g)=>a+g.y,0)/ng.length>ng[0].base+14),nYs=ng.map(g=>g.y),nBase=ng[0].base,
   nEdge=nUp?Math.min(...nYs):Math.max(...nYs),nTip=nEdge+(nUp?-24.5:24.5);
  if(nx.beam)nTip=nEdge+(nUp?-28:28);
  if(nUp&&nEdge>nBase+14)nTip=Math.min(nTip,nBase+14);if(!nUp&&nEdge<nBase+14)nTip=Math.max(nTip,nBase+14);
  let fTop=up?tip:tip-(16+5*(cl.flags-1)),fBot=up?tip+16+5*(cl.flags-1):tip,limit=Infinity,
   hTop=Math.min(...nYs)-3.5,hBot=Math.max(...nYs)+3.5;
  if(fTop<hBot&&hTop<fBot)limit=Math.min(limit,Math.min(...ng.map(g=>g.x))-6.3);
  let nStemX=ng[0].ax+(nUp?4:-4),sTop=Math.min(nEdge,nTip),sBot=Math.max(nEdge,nTip);
  if(fTop<sBot&&sTop<fBot)limit=Math.min(limit,nStemX-1.5);
  for(const e of nx.notes){let ga=G.get(e);if(ga&&ga.accX!==undefined&&fTop<ga.y+7.5&&ga.y-7.5<fBot)limit=Math.min(limit,ga.accX-1)}
  if(limit<Infinity){let k=Math.max(.3,Math.min(1,(limit-stemX)/7));sweep=10*k;endS=6*k}}
 c.strokeStyle=color;for(let f=0;f<cl.flags;f++){c.beginPath();c.moveTo(stemX,tip+(up?f*5:-f*5));c.quadraticCurveTo(stemX+sweep,tip+(up?10:-10)+(up?f*5:-f*5),stemX+endS,tip+(up?16:-16)+(up?f*5:-f*5));c.stroke()}
  if(cl.grace){c.beginPath();c.moveTo(stemX-3,tip+(up?16:-16));c.lineTo(stemX+4.5,tip+(up?4:-4));c.stroke()}}}
let activeFingerings=[];c.font='10px Arial';c.fillStyle='#ffcc70';
for(const cl of list.clusters){let sounding=cl.notes.filter(e=>glyphs.get(e)?.on);if(!sounding.length)continue;let g=glyphs.get(sounding[0]),hand=sounding[0].n[4],digits=sounding.map(e=>hand?5-e.n[5]:e.n[5]+1);c.fillText((hand?'L':'R')+digits.join('·'),(g.ax??g.x)-5,g.base+45+hand*12);for(let j=0;j<sounding.length;j++)activeFingerings.push({hand,pitch:sounding[j].n[2],digit:digits[j]});}
c.restore();line(cursor,23,cursor,staff2+38,'#dfbe83');c.fillStyle='#dfbe83';c.beginPath();c.moveTo(cursor-5,20);c.lineTo(cursor+5,20);c.lineTo(cursor,27);c.fill();canvas.setAttribute('aria-label',s.title+': automatic transcription. Sounding MIDI pitches '+active.join(', ')+'. Fingering '+activeFingerings.map(f=>(f.hand?'L':'R')+f.digit).join(', '));views.set(canvas,{song:s,sm,Xc,cursor,fit,width:fullWidth,left:left*fit,duration:s.duration??Math.max(0,...s.notes.map(n=>n[0]+n[1]))});window.recitalScoreDebug={time:t,beat:current,activeNotes:active,activeFingerings,beamGroups:beamCount};
}
window.PianoScore={beatAt,timeAt:scoreTimeAt,model,render,flagCount,signatureAt,keyAt,keyAccidentals,keyGlyphs,spellPitch,spaceMap,clefsOf};})();
