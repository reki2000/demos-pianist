'use strict';
// Bow-local overhand grips. X: frog -> tip; Y: toward the wrist;
// Z: away from the hair. Cello pinky drapes; violin pinky balances on top.
window.BowHand = (() => {
  const K=window.Kin,{add,sub,mul,dot,cross,unit,clamp}=K;
  const spec={violin:{stick:.0029,halfWidth:.006,depth:.018,front:.022,back:-.026},cello:{stick:.006,halfWidth:.008,depth:.022,front:.025,back:-.030}};
  // Cello natural-hand proportions, shared by both instruments and hands.
  const dimensions={fingers:[[.0400,.0245,.0178],[.0445,.0275,.0192],[.0415,.0260,.0182],[.0330,.0208,.0148]],
    radii:[[.00845,.0078,.006825],[.0091,.00845,.00715],[.008775,.008125,.006825],[.007475,.006825,.00585]],
    thumb:[.0400,.0290,.0162],thumbRadii:[.009425,.008775,.007475],armScale:.92};
  function armLengths(type){return (type==='cello'?[.30,.28]:[.326,.283]).map(v=>v*dimensions.armScale);}
  function arm(type,shoulder,wrist,pole){
    const [upper,lower]=armLengths(type),d=sub(wrist,shoulder);
    // A small shoulder reach preserves the musical contact at full bow reach.
    // The arm bones retain their shortened lengths instead of stretching.
    const reach=Math.max(0,Math.hypot(...d)-(upper+lower-.003)),A=K.arm(add(shoulder,mul(unit(d),reach)),wrist,upper,lower,pole,{min:0,slack:.003});
    return {...A,wrist:[...wrist],requestedWrist:[...wrist],error:0,shoulderReach:reach};
  }

  // The arm as drawn, for every performer.
  // Only cloth: the hand mesh reaches back into the cuff along H.armDir.
  function sleeve(R,A,H,colors){
    R.ball(A.shoulder,[.046,.046,.046],colors.suit);
    R.segment(A.shoulder,A.elbow,.046,colors.suit,'sleeve');
    R.ball(A.elbow,[.044,.044,.044],colors.suit);
    drawForearm(R,A,H,colors);
  }
  function drawForearm(R,A,H,colors){
    const Y=unit(sub(A.wrist,A.elbow)),radial=H.basis?H.basis[0]:[1,0,0];let X=sub(radial,mul(Y,dot(radial,Y)));if(Math.hypot(...X)<1e-6)X=cross([0,0,1],Y);X=unit(X);
    const frame=[X,Y,cross(X,Y)],at=d=>sub(A.wrist,mul(Y,d)),part=(shape,a,b,width,depth,color)=>oriented(R,shape,mul(add(a,b),.5),[width,Math.hypot(...sub(b,a))*.5,depth],color,frame);
    H.armDir=Y;
    if(colors.wide){part('bell',A.elbow,at(.036),.0455,.0435,colors.suit);return;}
    part('forearm',A.elbow,at(.044),.0455,.0435,colors.suit);
    part('bodyLimb',at(.0455),at(.028),.0300,.0235,colors.shirt);
  }
  const two=(root,end,l1,l2,hint)=>K.arm(root,end,l1,l2,hint,{min:0,slack:0}).elbow;
  const chain=(root,end,lengths,hint)=>K.finger(root,end,lengths,hint,{iterations:32}).points;
  function canonical(type){
    const s=spec[type],contact=(kind,centre,target,radius)=>({kind,centre,target,radius});
    const digits=[];
    const thumbRadius=dimensions.thumbRadii[2],thumbEnd=[s.front+.004,0,-s.stick-thumbRadius];
    digits.push({name:'thumb',points:chain([.043,.057,.023],thumbEnd,dimensions.thumb,[1,0,-.2]),radii:dimensions.thumbRadii,skinBaseT:.95,contactIndex:3,
      contact:contact('underside',thumbEnd,[thumbEnd[0],0,-s.stick],thumbRadius)});
    // The index bears on its middle phalanx, rather than poking the stick.
    const r=dimensions.radii[0][2],angle=.25,indexSeat=[.057,-(s.stick+r)*Math.cos(angle),(s.stick+r)*Math.sin(angle)],indexRoot=[.048,.020,.040];
    const indexEnd=add(indexSeat,[0,0,-dimensions.fingers[0][2]]);
    digits.push({name:'index',points:[indexRoot,two(indexRoot,indexSeat,...dimensions.fingers[0].slice(0,2),[0,-1,.3]),indexSeat,indexEnd],radii:dimensions.radii[0],contactIndex:2,
      contact:contact('stick',indexSeat,[indexSeat[0],-s.stick*Math.cos(angle),s.stick*Math.sin(angle)],r)});
    for(const [name,a,z,lengths,radii] of [
      ['middle',s.front-.002,.041,dimensions.fingers[1],dimensions.radii[1]],
      ['ring',.001,.039,dimensions.fingers[2],dimensions.radii[2]],
    ]){
      const end=[a,-s.halfWidth-radii[2],-.011];
      digits.push({name,points:chain([a,.020,z],end,lengths,[0,-1,.2]),radii,contactIndex:3,
        contact:contact('frog',end,[a,-s.halfWidth,-.011],radii[2])});
    }
    const pr=dimensions.radii[3][2],pinkyEnd=type==='violin'?[-.018,0,s.stick+pr]:[-.021,-s.halfWidth-pr,-.006];
    digits.push({name:'pinky',points:chain([-.021,.034,.041],pinkyEnd,dimensions.fingers[3],[0,-1,.5]),radii:dimensions.radii[3],contactIndex:3,
      contact:contact(type==='violin'?'top':'frog',pinkyEnd,type==='violin'?[-.018,0,s.stick]:[-.021,-s.halfWidth,-.006],pr)});
    return {digits,palmPos:[.012,.045,.035],palmScale:[.043,.033,.013],wrist:[.005,.088,.030],thenar:[.036,.053,.025]};
  }
  // Solve the static grip once. Only a rigid transform is needed per frame.
  const grips={violin:canonical('violin'),cello:canonical('cello')};
  // Planning X is reflected by RecitalGL. This parity makes a physical
  // RIGHT hand: the wrist stays on the player's side of the frog.
  function frame(origin,axis,upHint){
    const x=unit(axis),z=unit(sub(upHint,mul(x,dot(upHint,x)))),y=unit(cross(x,z));
    return {basis:[x,y,z],point:p=>add(origin,add(mul(x,p[0]),add(mul(y,p[1]),mul(z,p[2]))))};
  }
  function frog(type,origin,axis,upHint){
    const s=spec[type],f=frame(origin,axis,upHint);
    return {basis:f.basis,centre:f.point([(s.front+s.back)/2,0,-s.depth/2]),halfScale:[(s.front-s.back)/2,s.halfWidth,s.depth/2],
      ferrule:f.point([s.front-.002,0,-s.depth*.65]),ferruleScale:[.003,s.halfWidth+.0005,s.depth*.30]};
  }
  function create(type,origin,axis,upHint){
    const f=frame(origin,axis,upHint),g=grips[type];
    const digits=g.digits.map(d=>({...d,points:d.points.map(f.point),contact:{...d.contact,centre:f.point(d.contact.centre),target:f.point(d.contact.target)}}));
    return {type,basis:f.basis,pads:g.digits.map(d=>d.contactIndex===3?f.point(d.contact.target):0),origin:[...origin],palmPos:f.point(g.palmPos),palmScale:g.palmScale,wrist:f.point(g.wrist),thenar:f.point(g.thenar),thenarCover:true,
      thumb:digits[0],fingers:digits.slice(1)};
  }
  function oriented(R,shape,centre,scale,color,basis){
    if(R.oriented)R.oriented(shape,centre,scale,color,0,...basis);
    else {const [x,y0,z]=basis,sign=dot(cross(x,y0),z)<0?-1:1,y=mul(y0,sign),size=[scale[0],scale[1]*sign,scale[2]];R.piece(shape,centre,size,color,Math.atan2(y[2],z[2]),Math.asin(clamp(-x[2],-1,1)),Math.atan2(x[1],x[0]));}
  }
  function drawFrog(R,f,ebony,metal){
    oriented(R,'box',f.centre,f.halfScale.map(v=>v*2),ebony,f.basis);
    oriented(R,'box',f.ferrule,f.ferruleScale.map(v=>v*2),metal,f.basis);
  }
  // Gown drape of a seated player's lower leg: the 'skirt' loft from the floor
  // (hem) to the knee, its top (.52 of the hem) exactly the knee's radius.
  function drape(R,knee,ankle,radius,color){
    const d=sub(knee,ankle),Y=unit(d),foot=sub(ankle,mul(Y,Math.max(0,(ankle[1]-.015)/Math.max(.2,Y[1]))));
    const X=unit(cross(Y,[0,0,1])),Z=cross(X,Y),r=radius/.53,half=Math.hypot(...sub(knee,foot))/2;
    oriented(R,'skirt',mul(add(knee,foot),.5),[r,half,r],color,[X,Y,Z]);
  }
  const distForOverlap=(a,b)=>Math.hypot(...sub(b,a))*.12;
  const skins=new WeakMap();
  function draw(R,H,skin,light){
    const round=(p,r,color)=>oriented(R,'rod',p,[r,r,r],color,H.basis);
    if(R.dynamicMesh&&window.HandMesh){
      let state=skins.get(R);if(!state)skins.set(R,state=window.HandMesh.create());
      window.HandMesh.draw(R,'bow-hand',state,H,skin);
    }else {
      oriented(R,'palm',H.palmPos,H.palmScale,skin,H.basis);
      oriented(R,'joint',H.wrist,[.022,.020,.019],skin,H.basis);
      oriented(R,'joint',H.thenar,[.017,.022,.014],skin,H.basis);
      for(const d of [H.thumb,...H.fingers]){
      for(let j=0;j<3;j++){
        const a=d.points[j],b=d.points[j+1],axis=unit(sub(b,a)),overlap=distForOverlap(a,b);
        R.segment(sub(a,mul(axis,overlap)),j===2?b:add(b,mul(axis,overlap)),d.radii[j],j===2?light:skin,'bodyLimb');
        if(j>0){const r=d.radii[j];round(d.points[j],r,skin);}
      }
      const r=d.radii[2];round(d.points[3],r,light);
      }
    }
  }
  return {dimensions,armLengths,arm,sleeve,drawForearm,drape,create,draw,frog,drawFrog,source:()=>JSON.stringify({spec,grips,dimensions})+[frame,armLengths,arm].map(f=>f.toString()).join('\n')};
})();
