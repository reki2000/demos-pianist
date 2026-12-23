'use strict';
// The common hand (hand-mesh.js), kept out of the fingerboard, neck and body.
window.GuitarHandSkin=(()=>{
 const states=new WeakMap(),G=window.GuitarMotion;
 function create(hand){return HandMesh.create();}
 function conform(p){
  for(let i=0;i<p.length;i+=3){
   let x=p[i]-G.NUT[0],y=p[i+1]-G.NUT[1],z=p[i+2]-G.NUT[2],d=-(x*G.u[0]+y*G.u[1]+z*G.u[2]),v=x*G.w[0]+y*G.w[1]+z*G.w[2],h=x*G.n[0]+y*G.n[1]+z*G.n[2];
   if(h>=-.012){
    const board=d>=0&&d<=G.BOARD_END&&Math.abs(v)<G.fretboardHalfWidth(d),body=d>=G.BODY_SPEC.start&&d<=G.BODY_SPEC.end&&Math.abs(v)<window.GuitarModel.bodyWidth(d);
    const top=Math.max(body?window.GuitarModel.BODY_SPEC.top+.0002:-Infinity,board ? .0015 : -Infinity),lift=Math.max(0,top-h);
    if(lift){p[i]+=G.n[0]*lift;p[i+1]+=G.n[1]*lift;p[i+2]+=G.n[2]*lift;h+=lift;}
   }
   for(let pass=0;pass<3&&h<-.012&&d>G.BODY_SPEC.start&&d<G.BODY_SPEC.end;pass++){ // heel of a hand reaching over the shoulder of the body
    const B=window.GuitarModel.BODY_SPEC,side=window.GuitarModel.bodyWidth(d)-Math.abs(v),up=B.top-h,out=d-B.start;
    if(side>0&&h>B.back){
     const m=Math.min(side,up,out)+.0002,A=side<=up&&side<=out?G.w:up<=out?G.n:G.u,sg=A===G.w&&v<0?-m:m;
     for(let k=0;k<3;k++)p[i+k]+=A[k]*sg;
     if(A===G.w)v+=sg;else if(A===G.n)h+=m;else d-=m;
    }
   }
   if(d>=-.05&&d<=G.NECK_END){
    const nd=G.neckDistance(d,v,h);
    if(nd<0){
     const a=G.neckSection(d),ny=h-a.centre,gx=v/(a.width*a.width),gy=ny/(a.depth*a.depth),gl=Math.hypot(gx,gy)||1,push=-nd+.0002;
     p[i]+=(G.w[0]*gx+G.n[0]*gy)/gl*push;p[i+1]+=(G.w[1]*gx+G.n[1]*gy)/gl*push;p[i+2]+=(G.w[2]*gx+G.n[2]*gy)/gl*push;
     v+=gx/gl*push;h+=gy/gl*push;
     const edge=G.fretboardHalfWidth(d)-Math.abs(v); // the shaft can push into the edge of the fingerboard
     if(d>=0&&edge>0&&h>-.0065&&h<0){const m=(v<0?-1:1)*(edge+.0002);for(let k=0;k<3;k++)p[i+k]+=G.w[k]*m;}
    }
   }
  }
 }
 function update(state,hand){
  return HandMesh.update(state,hand,conform);
 }
 function draw(R,hands,color){let pair=states.get(R);if(!pair){pair=[create(0),create(1)];states.set(R,pair);}for(let h=0;h<2;h++)HandMesh.draw(R,'guitar-hand-'+h,pair[h],hands[h],color,conform);}
 return {create,update,draw};
})();
