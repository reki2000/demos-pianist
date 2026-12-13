'use strict';
/* Seated concert tuba: planning +X is anatomical left, -X right, -Z front.
 * All moving contacts are defined by geometryAt; expression is a rigid frame
 * shared by the instrument, head and arms, including ensemble placement. */
window.TubaEngine = (() => {
  const WH = window.WindHands;
  const { add, sub, mul, dot, unit, cross, clamp, smooth, rotAxis, solveArm, solveFinger,
    FINGER_LEN, THUMB_LEN, FINGER_RADII, THUMB_RADII, ROOT, ARM_LEN } = WH;
  const LIPS = [0,1.225,-.100];
  const brass = [.88,.69,.25], bright = [.98,.82,.36], silver = [.85,.87,.91], dark = [.19,.12,.035];
  const { suit, skin, shirt } = WH, ebony = [.028,.030,.037];
  const drawHands = WH.handDrawer();
  const FRAME = { O:[0,0,0], U:[1,0,0], V:[0,1,0], W:[0,0,1], pt:(x,y,z) => [x,y,z] };
  function instrumentFrame() { return FRAME; }
  function geometryAt(F, valves = {}) {
    const buttons = Array.from({length:4}, (_,i) => F.pt(-.163-i*.018, .817+(i===1?.004:i===3?-.003:0), -.350+.012*clamp(valves['v'+(i+1)]||0,0,1)));
    const thumbRing = F.pt(-.132,.898,-.354);
    const leftTargets = [F.pt(.260,.864,-.2795),F.pt(.260,.844,-.2785),F.pt(.261,.824,-.278),F.pt(.264,.804,-.278),F.pt(.277,.878,-.2305)];
    return { valves:buttons, v1:buttons[0],v2:buttons[1],v3:buttons[2],v4:buttons[3], thumbRing,
      leftGrip:F.pt(.266,.835,-.285), leftTargets, rightTargets:[...buttons.map(b => [b[0], b[1], b[2] - .0038]), thumbRing],
      mouthpieceTip:F.pt(...LIPS), bellMouth:F.pt(.205,1.405,-.285) };
  }
  function hand(right, geom) {
    const wrist = right ? [-.218,.934,-.355] : [.313,.835,-.184];
    let X, Y, Z;
    if (right) {
      Y = unit([.24, -.94, -.24]);
      X = unit(sub([1, 0, 0], mul(Y, dot([1, 0, 0], Y))));
      Z = unit(cross(X, Y));
    } else {
      Y = unit([-.34, -.05, -.94]);
      X = unit(sub([0, 1, 0], mul(Y, dot([0, 1, 0], Y))));
      Z = unit(cross(X, Y));
      if (dot(cross(X, Y), Z) > 0) Z = mul(Z, -1);
    }
    const basis = [X,Y,Z], pt = p => add(wrist,add(mul(X,p[0]),add(mul(Y,p[1]),mul(Z,p[2]))));
    const targets = right ? geom.rightTargets : geom.leftTargets;
    const fingers = targets.slice(0,4).map((p,i) => ({...solveFinger(pt(ROOT[i]),p,FINGER_LEN[i],right ? [.25, 0, -1] : Z),radii:FINGER_RADII[i]}));
    const thumbInfo = {...solveFinger(pt(ROOT[4]),targets[4],THUMB_LEN,right ? [.2, .2, -1] : add(mul(Z,.8),mul(X,.6))),radii:THUMB_RADII};
    return { model:'brass',wrist,palmPos:pt([0,.035,0]),basis,fingers,thumb:thumbInfo.points,thumbInfo };
  }
  function plan(song) {
    const notes = song.notes.map((n,i) => ({i,t0:n[0],dur:n[1],t1:n[0]+n[1],pitch:n[2],vel:n[3],valves:window.TUBA_DATA.fingering(n[2]),label:window.TUBA_DATA.label(n[2])}));
    return {kind:'tuba',song,notes,duration:song.duration};
  }
  function stateAt(P,t) {
    const tc = Number.isFinite(t)?Math.max(0,t):0;
    let lo=0,hi=P.notes.length;
    while(lo<hi) { const m=(lo+hi)>>1; if(P.notes[m].t0<=tc)lo=m+1;else hi=m; }
    const prev=P.notes[lo-1], next=P.notes[lo], activeNote=prev&&tc<prev.t1?prev:null;
    const from=prev?.valves||{v1:0,v2:0,v3:0,v4:0};
    const target=activeNote?from:next?.valves||from;
    const start=prev?Math.min(prev.t1,next?.t0??Infinity):0;
    const t0=Math.max(start,(next?.t0??start)-.09), span=(next?.t0??start)-t0;
    const u=activeNote?1:span>1e-6?smooth((tc-t0)/span):1;
    const valves=Object.fromEntries([1,2,3,4].map(i=>['v'+i,from['v'+i]+(target['v'+i]-from['v'+i])*u]));
    const energy=activeNote?activeNote.vel/127:0, breath=Math.sin(tc*2*Math.PI/5.7);
    const yaw=.018*Math.sin(tc*.65), roll=.009*Math.sin(tc*.43), pivot=[0,.57,.08];
    const rotate=p=>rotAxis(rotAxis(p,[0,0,1],roll),[0,1,0],yaw);
    const expression={energy,breath,frame:{U:rotate([1,0,0]),V:rotate([0,1,0]),W:rotate([0,0,1]),O:sub(add(pivot,[0,breath*.002,0]),rotate(pivot))}};
    const F=instrumentFrame(), geom=geometryAt(F,valves), handL=hand(false,geom), handR=hand(true,geom);
    const armL=solveArm([.18,1.09,.02],handL.wrist,[.7,-.5,.2]);
    const armR=solveArm([-.18,1.09,.02],handR.wrist,[-.75,.15,.10]);
    return {kind:'tuba',time:tc,frame:F,valves,activeNote,expression,geom,handL,handR,armL,armR,
      head:{pos:[0,1.278,-.0205],pitch:0,yaw:Math.PI,roll:0},
      cameraSubjects:{left:handL.palmPos,right:handR.palmPos,valves:mul(geom.valves.reduce((a,p)=>add(a,p),[0,0,0]),.25),bellMouth:geom.bellMouth}};
  }

  // Precompute conical tube meshes once. Each ring stores position + normal;
  // normals include the conical slope, and triangle winding points outward.
  const tubeSegments=[];
  function tube(path,radii,sides=16,closed=false) {
    const rings=[],normals=[],data=[],n=path.length;
    let prevA=null;
    for(let i=0;i<n;i++) {
      const i0=closed?(i-1+n)%n:Math.max(0,i-1),i1=closed?(i+1)%n:Math.min(i+1,n-1);
      const tangent=unit(sub(path[i1],path[i0]));
      let A;
      if(!prevA)A=unit(cross(tangent,Math.abs(tangent[2])>.9?[0,1,0]:[0,0,1]));
      else{const p=sub(prevA,mul(tangent,dot(prevA,tangent)));A=Math.hypot(...p)<1e-6?unit(cross(tangent,[0,1,0])):unit(p);}
      prevA=A;const B=cross(tangent,A);
      const slope=(radii[i1]-radii[i0])/Math.max(1e-8,Math.hypot(...sub(path[i1],path[i0])));
      rings[i]=[];normals[i]=[];
      for(let j=0;j<sides;j++) {
        const theta=j/sides*Math.PI*2, radial=add(mul(A,Math.cos(theta)),mul(B,Math.sin(theta)));
        rings[i][j]=add(path[i],mul(radial,radii[i]));
        normals[i][j]=unit(sub(radial,mul(tangent,slope)));
      }
      if(i)tubeSegments.push([path[i-1],path[i],(radii[i-1]+radii[i])*.5]);
    }
    const vertex=(i,j)=>data.push(...rings[i][j],...normals[i][j]);
    const limit=closed?n:n-1;
    for(let i=0;i<limit;i++){const ni=(i+1)%n;for(let j=0;j<sides;j++) {
      const k=(j+1)%sides;
      vertex(i,j);vertex(i,k);vertex(ni,j);
      vertex(i,k);vertex(ni,k);vertex(ni,j);
    }}
    return new Float32Array(data);
  }
  const merge=meshes=>{const data=new Float32Array(meshes.reduce((n,m)=>n+m.length,0));let at=0;for(const m of meshes){data.set(m,at);at+=m.length;}return data;};
  // Wide oval wraps with a powerful bottom bow and a progressively wider bore.
  const coils=[];
  for(let loop=0;loop<3;loop++) {
    const path=[],r=[];
    for(let i=0;i<=96;i++) {
      const a=.20+i/96*Math.PI*2;
      path.push([Math.cos(a)*(.234-loop*.047),.825+Math.sin(a)*(.286-loop*.047),-.245-loop*.036]);
      r.push((.037-loop*.008)*(1+.16*i/96));
    }
    coils.push(tube(path,r));
  }
  const leadPath=[];
  // Cubic leadpipe with a horizontal mouthpiece tangent at the lips.
  const control=[LIPS,[0,1.225,-.26],[-.30,1.18,-.33],[-.20,.90,-.31]];
  for(let i=0;i<=40;i++) {
    const u=i/40,a=1-u;
    leadPath.push([0,1,2].map(k=>a*a*a*control[0][k]+3*a*a*u*control[1][k]+3*a*u*u*control[2][k]+u*u*u*control[3][k]));
  }
  coils.push(tube(leadPath,leadPath.map((_,i)=>.0065+.003*i/40)));
  const fixedGeom=geometryAt(FRAME);
  for(const tip of fixedGeom.valves) {
    const i=fixedGeom.valves.indexOf(tip),x=tip[0],y=tip[1];
    coils.push(tube([[x,y,-.255],[x,y,-.320]],[.0125,.0125]));
    const tuning=[[x,y+.016,-.28],[x,1.01+i*.025,-.28],[x+.025,1.01+i*.025,-.28],[x+.025,y-.02,-.28]];
    coils.push(tube(tuning,tuning.map(()=>.006)));
  }
  const ring=[];
  for(let i=0;i<=32;i++) {
    const a=i/32*Math.PI*2;
    ring.push(add(fixedGeom.thumbRing,[.002+.014*Math.cos(a),.002+.014*Math.sin(a),.006]));
  }
  coils.push(tube(ring,ring.map(()=>.0025)));
  const bodySegments=tubeSegments.slice(),bodyMesh=merge(coils);
  tubeSegments.length=0;
  const mouthMesh=tube([fixedGeom.mouthpieceTip,add(fixedGeom.mouthpieceTip,[0,0,-.025])],[.011,.011]);
  const mouthSegments=tubeSegments.slice();
  tubeSegments.length=0;
  const bellPath=[],bellR=[];
  for(let i=0;i<=40;i++) {
    const u=i/40;
    bellPath.push([.205,.69+.715*u,-.285]);
    bellR.push(.033+.014*u+.163*Math.pow(u,5));
  }
  const outer=tube(bellPath,bellR,48);
  const inner=tube(bellPath.slice(25),bellR.slice(25).map(r=>r-.0025),48);
  // Interior must face inward, including reversed winding.
  for(let i=0;i<inner.length;i+=18) {
    for(let k=0;k<6;k++){const v=inner[i+6+k];inner[i+6+k]=inner[i+12+k];inner[i+12+k]=v;}
    for(let j=0;j<3;j++)for(let k=3;k<6;k++)inner[i+j*6+k]*=-1;
  }
  const rim=[];
  for(let i=0;i<64;i++) {
    const a=i/64*Math.PI*2;
    rim.push(add(fixedGeom.bellMouth,[.210*Math.cos(a),0,.210*Math.sin(a)]));
  }
  const rimMesh=tube(rim,rim.map(()=>.0035),12,true),bellSegments=tubeSegments.slice();
  const bellMesh=merge([outer,inner,rimMesh]);
  function drawInstrument(R,S) {
    if(R.staticMesh) {
      R.staticMesh(bodyMesh,brass,null,.92);
      R.staticMesh(bellMesh,bright,null,.94);
      R.staticMesh(mouthMesh,silver,null,.92);
    } else {
      for(const [a,b,r] of bodySegments)R.segment(a,b,r,brass,'limb',.92);
      for(const [a,b,r] of bellSegments)R.segment(a,b,r,bright,'limb',.94);
      for(const [a,b,r] of mouthSegments)R.segment(a,b,r,silver,'limb',.92);
      R.oriented('sphere',add(S.geom.bellMouth,[0,-.005,0]),[.198,.003,.198],dark,.35,[1,0,0],[0,1,0],[0,0,1]);
    }
    // Only the piston stems/buttons deform; all fixed plumbing is cached above.
    S.geom.valves.forEach(tip=>{
      R.segment([tip[0],tip[1],-.320],tip,.004,silver,'limb',.92);
      R.oriented('sphere',tip,[.0082,.0082,.0035],silver,.90,[1,0,0],[0,1,0],[0,0,1]);
    });
  }
  function draw(R,S,opts) {
    // Even the chair/legs use an explicit frame: placedRenderer only installs
    // the ensemble seat transform inside withTransform callbacks.
    R.withTransform(null,()=>{
      R.piece('box',[0,.465,.10],[.43,.045,.38],ebony);
      R.piece('box',[0,.79,.275],[.40,.28,.025],ebony);
      for(const x of [-.18,.18])for(const z of [-.04,.25])R.segment([x,.45,z],[x,.02,z+.03],.017,ebony);
      for(const s of [-1,1]) {
        const hip=[s*.10,.55,.10],knee=[s*.18,.49,-.24],ankle=[s*.18,.07,-.22];
        R.segment(hip,knee,.065,suit);R.segment(knee,ankle,.046,suit);
        R.piece('joint',knee,[.052,.052,.052],suit);
        R.piece('shoe',[s*.18,.035,-.30],[.054,.035,.13],ebony,0,Math.PI,0);
      }
    });
    R.withTransform(S.expression.frame,()=>{
      R.piece('torso',[0,.59,.08],[.166,.10,.114],suit);
      R.piece('jacket',[0,.87,.055],[.194,.25,.13],suit);
      R.piece('box',[0,1.005,-.075],[.07,.10,.009],shirt);
      for(const s of [-1,1])R.piece('joint',[s*.020,1.102,-.086],[.023,.012,.009],ebony);
      R.segment([0,1.115,.01],[0,1.232,-.0205],.034,skin);
      R.segment([0,1.113,.01],[0,1.14,.003],.040,shirt);
      R.segment([.08,1.09,.02],S.armL.shoulder,.046,suit);
      R.segment([-.08,1.09,.02],S.armR.shoulder,.046,suit);
      WH.drawHead(R,S.head,false,WH.hairC,{brows:true,ears:true});
      WH.drawArm(R,S.armL,S.handL,{suit,skin,shirt});
      WH.drawArm(R,S.armR,S.handR,{suit,skin,shirt});
      drawInstrument(R,S);drawHands(R,S,false);
    });
  }
  function playVoice(N,out,f,now,d,v,note,planNote,isEnsemble) {
    const pressure=clamp((note?.[3]??86)/127,.15,1),att=Math.min(.065,d*.3),end=now+d+.15;
    const env=N.envelope(out,now,v,att,isEnsemble?.94:1.05,[now+Math.max(att,d-.02),.88],end);
    const lp=N.filter(env,'lowpass',Math.min(1150,f*4.5)*(.58+.42*pressure),now,.8);
    lp.frequency.linearRampToValueAtTime(Math.min(1150,f*4.5),now+att);
    N.oscillators(lp,now,end+.02,[['sawtooth',f,.56],['triangle',f,.85],['sine',f*2,.22],['sine',f*3,.09*pressure]]);
  }
  // Thirty percent framing margin covers depth, expression and oblique views.
  const shot=(label,duration,at,offset,subject,width,height,arc=.22,push=.08)=>({label,duration,at,offset,subject,width:width*1.3,height:height*1.3,arc,push,up:[0,1,0]});
  const cameraShots=[
    shot('Concert chair · full front',7,[0,.74,-.12],[-.65,.18,-2.8],null,1.3,1.65),
    shot('Four pistons · right fingers',6,[-.19,.83,-.33],[-.70,.22,-.72],'valves',.42,.42),
    shot('Bell · low golden flare',5,[.205,1.405,-.285],[.65,-.38,-.85],'bellMouth',.65,.62),
    shot('Left hand · supporting branch',6,[.29,.84,-.24],[.72,.20,-.68],'left',.44,.46),
    shot('Mouthpiece · seated portrait',5,[0,1.22,-.10],[-.9,.14,-.9],null,.72,.65),
    shot('Coils · overhead angle',7,[0,.95,-.25],[.60,1.05,-.90],null,1.1,1.05),
    shot('Right profile · four valve reach',6,[-.1,.85,-.20],[-1.6,.24,-.45],null,1.35,1.8),
    shot('Bell interior · high detail',5,[.205,1.405,-.285],[.55,.65,-.65],'bellMouth',.62,.62),
    shot('Over the seated shoulder',7,[0,.78,-.20],[-.70,.65,.95],null,1.45,1.9),
    shot('Bottom bow · low front',6,[0,.64,-.25],[.65,-.18,-1.35],null,1.05,1.05),
    shot('Full performer · left profile',6,[0,.75,-.12],[1.8,.20,-.45],null,1.25,1.6),
    shot('Concert chair · reverse hall',7,[0,.74,-.12],[1.25,.7,1.65],null,1.35,1.7),
  ];
  return {plan,stateAt,draw,playVoice,cameraShots,instrumentFrame,geometryAt,LIPS,FINGER_LEN,THUMB_LEN,ARM_LEN};
})();
