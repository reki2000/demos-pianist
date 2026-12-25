'use strict';
/* Seated concert tuba: planning +X is anatomical left, -X right, -Z front.
 * All moving contacts are defined by geometryAt; expression is a rigid frame
 * shared by the instrument, head and arms, including ensemble placement. */
window.TubaEngine = (() => {
  const WH = window.WindHands, K = window.Kin;
  const { add, sub, mul, dot, unit, cross, clamp, smooth, rotAxis, solveArm, solveFinger,
    FINGER_LEN, THUMB_LEN, FINGER_RADII, THUMB_RADII, ROOT, ARM_LEN } = WH;
  const WS = window.WindShapes;
  const LIPS = [0,1.225,-.100], BELL = [.232,1.445,-.300];
  const brass = [.88,.69,.25], bright = [.98,.82,.36], silver = [.68,.70,.74];
  const { suit, skin, shirt } = WH, ebony = [.028,.030,.037];
  const drawHands = WH.handDrawer();
  const FRAME = { O:[0,0,0], U:[1,0,0], V:[0,1,0], W:[0,0,1], pt:(x,y,z) => [x,y,z] };
  function instrumentFrame() { return FRAME; }
  function geometryAt(F, valves = {}) {
    const buttons = Array.from({length:4}, (_,i) => F.pt(-.163-i*.018, .817+(i===1?.004:i===3?-.003:0), -.350+.012*clamp(valves['v'+(i+1)]||0,0,1)));
    const thumbRing = F.pt(-.132,.898,-.354);
    const leftTargets = [F.pt(.2467,.862,-.3240),F.pt(.2449,.842,-.3257),F.pt(.2467,.822,-.3233),F.pt(.2505,.804,-.3177),F.pt(.2251,.856,-.2371)];
    return { valves:buttons, v1:buttons[0],v2:buttons[1],v3:buttons[2],v4:buttons[3], thumbRing,
      leftGrip:F.pt(.266,.835,-.285), leftTargets, rightTargets:[...buttons.map(b => [b[0], b[1], b[2] - .0038]), thumbRing],
      mouthpieceTip:F.pt(...LIPS), bellMouth:F.pt(...BELL) };
  }
  function hand(right, geom) {
    const wrist = right ? [-0.2274, 0.9079, -0.3580] : [0.2886, 0.8274, -0.2002];
    let X, Y, Z;
    if (right) {
      Y = unit([0.3959, -0.8571, -0.3295]); X = unit([0.9110, 0.4117, 0.0236]);
    } else {
      Y = unit([-0.0704, -0.0690, -0.9951]); X = unit([0.1390, 0.9872, -0.0783]);
    }
    X = unit(sub(X, mul(Y, dot(X, Y)))); Z = mul(unit(cross(X, Y)), right ? 1 : -1);
    const basis = [X,Y,Z], pt = p => add(wrist,add(mul(X,p[0]),add(mul(Y,p[1]),mul(Z,p[2]))));
    const targets = right ? geom.rightTargets : geom.leftTargets;
    const fingers = targets.slice(0,4).map((p,i) => ({...solveFinger(pt(ROOT[i]),p,FINGER_LEN[i],Z),radii:FINGER_RADII[i]}));
    const thumbInfo = {...solveFinger(pt(ROOT[4]),targets[4],THUMB_LEN,add(mul(Z,right?-0.01:0.80),mul(X,right?-1.00:0.60))),radii:THUMB_RADII};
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
      head:WH.embouchure(LIPS,false,{pitch:.02}),
      cameraSubjects:{left:handL.palmPos,right:handR.palmPos,valves:mul(geom.valves.reduce((a,p)=>add(a,p),[0,0,0]),.25),bellMouth:geom.bellMouth}};
  }

  /* Upright piston tuba. The bell stack comes down on the player's left into the bottom bow, up
   * the right side, over the top bow and down again, always narrower, to the valves. */
  const fixedGeom=geometryAt(FRAME);
  const TUBA=(()=>{
    const pipe=(path,r,opts)=>WS.tube(path,path.map(()=>r),{sides:16,...opts});
    const straight=(a,b,steps=8)=>Array.from({length:steps},(_,i)=>K.lerp(a,b,i/steps));
    const bow=(a,b,y)=>WS.bow(a,b,[0,y,0],18), z=-.285;
    const wide=[ // valve side first, bell last
      ...straight([-.052,.760,z-.004],[-.052,.640,z-.004]),...bow([-.052,.640,z-.004],[.092,.640,z+.004],-1).slice(0,-1),
      ...straight([.092,.640,z+.004],[.092,.965,z+.004]),...bow([.092,.965,z+.004],[-.128,.965,z],1).slice(0,-1),
      ...straight([-.128,.965,z],[-.128,.655,z]),...bow([-.128,.655,z],[.205,.655,z],-1).slice(0,-1),
      ...Array.from({length:34},(_,i)=>{const u=1-Math.pow(1-i/33,1.5);return K.lerp([.205,.655,z],BELL,u).map((v,k)=>k===0?.205+.027*Math.max(0,u-.5)*2:v);})];
    const bore=u=>.0125+.0375*Math.pow(clamp(u/.74,0,1),1.15);
    const lead=WS.curve([[0,1.225,-.168],[-.030,1.222,-.215],[-.120,1.185,-.262],[-.178,1.080,-.285],[-.186,.960,-.285],[-.182,.850,-.285]],8);
    const parts=[WS.tube(wide,WS.bellRadii(wide,bore,.190,.050),{sides:44,open:.34,rim:.0042}),pipe(lead,.0072)],trim=[];
    fixedGeom.valves.forEach((tip,i)=>{
      const [x,y]=tip, len=[.105,.070,.135,.170][i], down=[x,y-.018,-.268], other=[x+.0005,y-.018,-.302];
      parts.push(WS.turned([[-.322,.0070],[-.321,.0125],[-.314,.0136],[-.308,.0124],[-.236,.0124],[-.230,.0136],[-.224,.0120],[-.223,.0050]],q=>[x,y,q],{up:[1,0,0]}));
      parts.push(pipe([down,[x,y-len,-.268],...WS.bow([x,y-len,-.268],[x,y-len,-.302],[0,-1,0],10),other],.0068));
      trim.push(WS.turned([[y-len+.004,.0076],[y-len+.006,.0086],[y-len+.018,.0086],[y-len+.020,.0076]],q=>[x,q,-.268]),WS.turned([[y-len+.004,.0076],[y-len+.006,.0086],[y-len+.018,.0086],[y-len+.020,.0076]],q=>[x,q,-.302]));
    });
    parts.push(pipe([[-.150,.817,-.286],[-.100,.812,-.286],[-.070,.790,-.288],[-.052,.758,-.289]],.0115));
    const ring=Array.from({length:33},(_,i)=>{const a=i/32*Math.PI*2;return add(fixedGeom.thumbRing,[.002+.014*Math.cos(a),.002+.014*Math.sin(a),.006]);});
    trim.push(pipe(ring,.0024,{cap:false}),pipe([[-.130,.887,-.347],[-.129,.878,-.334],[-.128,.876,-.300]],.0028));
    for(const [a,b] of [[[.150,1.02,z],[-.02,1.075,z]],[[.150,.80,z],[.108,.80,z]],[[-.128,.74,z],[-.056,.74,z]]])trim.push(pipe([a,b],.0042));
    for(const y of [1.10,.70])trim.push(WS.turned([[y-.008,.050],[y-.005,.0555],[y+.005,.0555],[y+.008,.050]],q=>[.205,q,z]));
    return {body:WS.merge(parts),trim:WS.merge(trim),mouth:WS.cup(q=>[0,1.225,-.100-q],{rim:.0205,length:.074,shank:.0074})};
  })();
  function drawInstrument(R,S) {
    WS.draw(R,TUBA.body,bright,null,.93);WS.draw(R,TUBA.trim,silver,null,.9);WS.draw(R,TUBA.mouth,silver,null,.92);
    // Only the piston stems and buttons move.
    S.geom.valves.forEach(tip=>{
      R.segment([tip[0],tip[1],-.320],tip,.004,silver,'column',.92);
      R.oriented('sphere',tip,[.0082,.0082,.0035],silver,.90,[1,0,0],[0,1,0],[0,0,1]);
    });
  }
  function draw(R,S,opts) {
    const top=opts?.top||suit,trousers=opts?.trousers||top,style=opts?.style,under=opts?.open||shirt,arms=window.Figure.sleeves({style,shirt:under})||top;
    // Even the chair/legs use an explicit frame: placedRenderer only installs
    // the ensemble seat transform inside withTransform callbacks.
    R.withTransform(null,()=>{
      R.piece('box',[0,.420,.10],[.43,.045,.38],ebony);
      R.piece('box',[0,.79,.275],[.40,.28,.025],ebony);
      for(const x of [-.18,.18])for(const z of [-.04,.25])R.segment([x,.405,z],[x,.02,z+.03],.017,ebony);
      for(const s of [-1,1]) {
        const hip=[s*.10,.55,.10],knee=[s*.26,.49,-.22],ankle=[s*.25,.07,-.20];
        window.Figure.leg(R,hip,knee,ankle,trousers);
        R.piece('shoe',[s*.25,.035,-.28],[.054,.035,.13],ebony,0,Math.PI,0);
      }
    });
    R.withTransform(S.expression.frame,()=>{
      R.piece('torso',[0,.59,.08],[.140,.10,.106],trousers);
      window.Figure.coat(R,[0,.87,.055],[.194,.25,.13],top,0,0,0,{style,shirt:under,tie:opts?.tie,accent:opts?.accent});
      window.Figure.neck(R,[0,1.115,.052],S.head,{attire:top,shirt:under,skin,style});
      R.segment([.08,1.08,.02],S.armL.shoulder,.045,arms,'bodyLimb');
      R.segment([-.08,1.08,.02],S.armR.shoulder,.045,arms,'bodyLimb');
      WH.drawHead(R,S.head,false,WH.hairC,{blow:.0205});
      WH.drawArm(R,S.armL,S.handL,{suit:arms,skin,shirt:under});
      WH.drawArm(R,S.armR,S.handR,{suit:arms,skin,shirt:under});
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
    shot('Bell · low golden flare',5,BELL,[.65,-.38,-.85],'bellMouth',.65,.62),
    shot('Left hand · supporting branch',6,[.29,.84,-.24],[.72,.20,-.68],'left',.44,.46),
    shot('Mouthpiece · seated portrait',5,[0,1.22,-.10],[-.9,.14,-.9],null,.72,.65),
    shot('Coils · overhead angle',7,[0,.95,-.25],[.60,1.05,-.90],null,1.1,1.05),
    shot('Right profile · four valve reach',6,[-.1,.85,-.20],[-1.6,.24,-.45],null,1.35,1.8),
    shot('Bell interior · high detail',5,BELL,[.55,.65,-.65],'bellMouth',.62,.62),
    shot('Over the seated shoulder',7,[0,.78,-.20],[-.70,.65,.95],null,1.45,1.9),
    shot('Bottom bow · low front',6,[0,.64,-.25],[.65,-.18,-1.35],null,1.05,1.05),
    shot('Full performer · left profile',6,[0,.75,-.12],[1.8,.20,-.45],null,1.25,1.6),
    shot('Concert chair · reverse hall',7,[0,.74,-.12],[1.25,.7,1.65],null,1.35,1.7),
  ];
  return {plan,stateAt,draw,playVoice,cameraShots,instrumentFrame,geometryAt,LIPS,FINGER_LEN,THUMB_LEN,ARM_LEN};
})();
