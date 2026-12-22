'use strict';
// Shared indexed palm, finger sockets and wrist. Build connectivity once; the
// deformation only fills the existing position array before shared normals.
window.HandSurface=(()=>{
  const N=48,ROWS=8,LEFT_SCALE=[.038,.035,.013];
  // Compress only the soft palm against the actual sloped fingerboard boxes.
  // Contact targets, finger bones and wrist coordinates stay unchanged.
  const woodBoxes=new WeakMap();
  function conformUnion(p,board,start){
    const slope=-.0125/.328,den=Math.hypot(1,slope);let boxes=woodBoxes.get(board);
    if(!boxes){boxes=[[.058,.210,.0225,.0032,.0032],[.210,.328,.0165,.0032,.0032],[.198,.328,.0115,.008,.0115]].map(([lo,hi,width,depth,offset])=>{const u=(lo+hi)/2,w=board.top(u)-offset;return [(u+w*slope)/den,0,(w-u*slope)/den,(hi-lo)/2,width,depth];});woodBoxes.set(board,boxes);}
    const inside=(q,v,h,b)=>Math.abs(q-b[0])<b[3]&&Math.abs(v)<b[4]&&Math.abs(h-b[2])<b[5];
    for(let i=start;i<p.length;i+=3){
      const x=p[i]-board.O[0],y=p[i+1]-board.O[1],z=p[i+2]-board.O[2],u=x*board.U[0]+y*board.U[1]+z*board.U[2],v=x*board.V[0]+y*board.V[1]+z*board.V[2],w=x*board.W[0]+y*board.W[1]+z*board.W[2],q=(u+w*slope)/den,h=(w-u*slope)/den;
      if(!boxes.some(b=>inside(q,v,h,b)))continue;
      let best=Infinity,axis=0,move=0;
      // Find an external face of the UNION. Projecting overlapping boxes in
      // sequence can trap a vertex between the neck and fingerboard.
      for(const b of boxes)for(let a=0;a<3;a++)for(const sign of [-1,1]){
        const value=b[a]+sign*(b[a+3]+.0002),d=value-(a===0?q:a===1?v:h);if(Math.abs(d)>=best)continue;
        const cq=a===0?value:q,cv=a===1?value:v,ch=a===2?value:h;if(boxes.some(other=>inside(cq,cv,ch,other)))continue;
        best=Math.abs(d);axis=a;move=d;
      }
      for(let k=0;k<3;k++)p[i+k]+=axis===1?board.V[k]*move:axis===0?(board.U[k]+board.W[k]*slope)*move/den:(board.W[k]-board.U[k]*slope)*move/den;
    }
  }
  function conform(p,board,start=0){
    if(!board)return;
    if(board.neck)return conformUnion(p,board,start);
    const slope=-.0125/.328,den=Math.hypot(1,slope);
    for(let i=start;i<p.length;i+=3)for(let part=0;part<(board.neck?3:2);part++){
      const neck=part===2,lo=neck?.198:part?.210:.058,hi=part?.328:.210,width=neck?.0115:part?.0165:.0225,mid=(lo+hi)/2,half=neck?.008:.0032;
      const x=p[i]-board.O[0],y=p[i+1]-board.O[1],z=p[i+2]-board.O[2];
      const u=x*board.U[0]+y*board.U[1]+z*board.U[2]-mid,v=x*board.V[0]+y*board.V[1]+z*board.V[2],w=x*board.W[0]+y*board.W[1]+z*board.W[2]-(board.top(mid)-(neck?.0115:.0032));
      const q=(u+w*slope)/den,h=(w-u*slope)/den,du=(hi-lo)/2-Math.abs(q),dv=width-Math.abs(v),dw=half-Math.abs(h);
      if(du<=0||dv<=0||dw<=0)continue;
      let a=0,b=0,c=0;
      if(dv<=du&&dv<=dw)b=Math.sign(v||1)*(dv+.0002);
      else if(dw<=du){const lift=Math.sign(h||1)*(dw+.0002)/den;a=-slope*lift;c=lift;}
      else {const lift=Math.sign(q||1)*(du+.0002)/den;a=lift;c=slope*lift;}
      for(let k=0;k<3;k++)p[i+k]+=board.U[k]*a+board.V[k]*b+board.W[k]*c;
    }
  }
  return {conform};
})();
