'use strict';
const assert=require('node:assert/strict'),{loadDist,glStub}=require('./test-support.cjs');
loadDist(['kin','bow-hand','violin-fingering','violin-songs','hand-surface','violin-skin','violin-model','violin-hand','violin-hand-frames','violin-motion','../gl'],'instruments');
const skin=ViolinFingerSkin.create(),refs=Object.values(skin),edges=new Map(),G=ViolinModel.GEOM,board={O:G.O0,U:G.U,V:G.V,W:G.W,top:G.wFB};
assert.equal(skin.indices.length/3,768);assert.equal(skin.positions.length/3,392);
for(let i=0;i<skin.indices.length;i+=3){const a=Array.from(skin.indices.slice(i,i+3));assert(a.every(v=>Math.floor(v/98)===Math.floor(a[0]/98)),'Finger components joined');for(let j=0;j<3;j++){const x=a[j],y=a[(j+1)%3],key=Math.min(x,y)+':'+Math.max(x,y);const e=edges.get(key)||{count:0,winding:0};e.count++;e.winding+=x<y?1:-1;edges.set(key,e);}}
for(const e of edges.values()){assert.equal(e.count,2,'Open/nonmanifold seam');assert.equal(e.winding,0,'Inconsistent winding');}
// Every finger is one connected closed surface with Euler characteristic 2.
for(let f=0;f<4;f++){const adjacency=Array.from({length:98},()=>new Set());let count=0;for(const [key] of edges){const [a,b]=key.split(':').map(Number);if(Math.floor(a/98)===f){adjacency[a%98].add(b%98);adjacency[b%98].add(a%98);count++;}}const visited=new Set([0]),queue=[0];for(const a of queue)for(const b of adjacency[a])if(!visited.has(b)){visited.add(b);queue.push(b);}assert.equal(visited.size,98);assert.equal(98-count+192,2);}
const hands=[];for(const song of VIOLIN_SONGS){const plan=ViolinMotion.plan(song);for(let i=0;i<=100;i++)hands.push(ViolinMotion.at(plan,song.duration*i/100).handL);}
for(const hand of hands){const before=JSON.stringify(hand);assert.equal(ViolinFingerSkin.update(skin,hand,board),skin.data);assert.equal(JSON.stringify(hand),before,'Skin changed skeleton');Object.values(skin).forEach((v,i)=>assert.equal(v,refs[i],'Per-update storage allocation'));assert(skin.data.every(Number.isFinite));for(let i=0;i<skin.normals.length;i+=3)assert(Math.abs(Math.hypot(...skin.normals.subarray(i,i+3))-1)<1e-8,'Invalid normal');}
let bound,buffers=0,allocations=0,updates=0,dynamicDraws=0,upload;
const gl=glStub({getUniformLocation:()=>0,createBuffer:()=>{buffers++;return{};},bindBuffer:(_,b)=>{bound=b;},bufferData:(_,data,usage)=>{if(usage===9){allocations++;bound.dynamic=true;upload=data;}},bufferSubData:(_,offset,data)=>{assert.equal(offset,0);assert.equal(data,upload);updates++;},drawArrays:()=>{if(bound.dynamic)dynamicDraws++;}});
const R=RecitalGL.create({getContext:()=>gl}),baseline=buffers,frames=4500,start=performance.now();
for(let i=0;i<frames;i++)ViolinModel.drawLeftHand(R,hands[i%hands.length]);
assert.equal(buffers-baseline,1);assert.equal(allocations,1);assert.equal(updates,frames-1);assert.equal(dynamicDraws,frames);assert.equal(R.dynamicStats().buffers,1);assert.equal(R.dynamicStats().uploads,frames);assert.equal(R.dynamicStats().bytes,frames*upload.byteLength);assert.equal(ViolinMotion.NH.stats().solves,0);
console.log(JSON.stringify({poses:hands.length,frames,componentSurface:{vertices:392,triangles:768,closedComponents:4},wholeHandTriangles:upload.length/18,uploadBytes:upload.byteLength,newGpuBuffers:buffers-baseline,gpuAllocations:allocations,bufferSubData:updates,dynamicDraws,cpuMilliseconds:performance.now()-start},null,2));
