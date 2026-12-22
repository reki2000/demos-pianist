'use strict';
// Shared harness for the scripts in tests/.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),vm=require('node:vm');
const root=path.join(__dirname,'..'),dist=path.join(root,'dist'),types={'.js':'application/javascript','.html':'text/html','.css':'text/css','.mp3':'audio/mpeg'};
const send=(res,file)=>fs.readFile(file,(err,data)=>{if(err)return res.writeHead(404).end();res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(data);});

// Static server for dist/ (403 outside it); /standalone.html is the packed build/piano-recital.html.
const createServer=()=>http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;if(pathname==='/standalone.html')return send(res,path.join(root,'build','piano-recital.html'));
 const file=path.resolve(dist,'.'+pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(dist+path.sep))return res.writeHead(403).end();send(res,file);
});

// Serves dist/, launches Chromium with SwiftShader WebGL and runs test({browser,url}),
// then always closes both. Requires Playwright. CHROME overrides the executable;
// otherwise `chrome` if it exists, else Playwright's own Chromium. A failure sets exit code 1.
function withBrowser({args=[],chrome='/usr/bin/chromium'},test){
 const {chromium}=require('playwright'),server=createServer();
 (async()=>{let browser;await new Promise(r=>server.listen(0,'127.0.0.1',r));try{
  const executablePath=process.env.CHROME||(chrome&&fs.existsSync(chrome)?chrome:null);
  browser=await chromium.launch({...(executablePath?{executablePath}:{}),args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader',...args]});
  await test({browser,url:`http://127.0.0.1:${server.address().port}/`});
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;});
}

// Runs dist/<dir>/<name>.js scripts in this realm, with window===globalThis as in the page.
function loadDist(names,dir=''){global.window=globalThis;for(const n of names)vm.runInThisContext(fs.readFileSync(path.join(dist,dir,n+'.js'),'utf8'),{filename:n});}

// No-op WebGL context for RecitalGL.create({getContext:()=>gl}); overrides add probes.
const glStub=overrides=>({VERTEX_SHADER:1,FRAGMENT_SHADER:2,COMPILE_STATUS:3,LINK_STATUS:4,ARRAY_BUFFER:5,STATIC_DRAW:6,DYNAMIC_DRAW:9,FLOAT:7,TRIANGLES:8,
 createShader:()=>({}),shaderSource(){},compileShader(){},getShaderParameter:()=>true,createProgram:()=>({}),attachShader(){},linkProgram(){},getProgramParameter:()=>true,useProgram(){},
 getAttribLocation:()=>0,getUniformLocation:(_,n)=>n,createBuffer:()=>({}),bindBuffer(){},bufferData(){},bufferSubData(){},enableVertexAttribArray(){},vertexAttribPointer(){},
 uniformMatrix4fv(){},uniformMatrix3fv(){},uniform3fv(){},uniform1f(){},drawArrays(){},...overrides});

// Counts the pairs of triangles for which hit(a,b) holds, asking only about pairs whose boxes overlap.
function countHits(trisA,trisB,hit){
 if(!trisA.length||!trisB.length)return 0;
 const box=t=>{const b=new Float64Array(6);for(let k=0;k<3;k++){b[k]=Math.min(t[0][k],t[1][k],t[2][k]);b[k+3]=Math.max(t[0][k],t[1][k],t[2][k]);}return b;};
 const A=trisA.map(box),all=new Float64Array([Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity]);
 for(const b of A)for(let k=0;k<3;k++){if(b[k]<all[k])all[k]=b[k];if(b[k+3]>all[k+3])all[k+3]=b[k+3];}
 const apart=(a,b)=>a[0]>b[3]||a[3]<b[0]||a[1]>b[4]||a[4]<b[1]||a[2]>b[5]||a[5]<b[2];
 const near=[];for(const t of trisB){const b=box(t);if(!apart(b,all))near.push([b,t]);}
 near.sort((p,q)=>p[0][0]-q[0][0]);
 let hits=0;for(let i=0;i<A.length;i++){const a=A[i];for(const [b,t] of near){if(b[0]>a[3])break;if(!apart(a,b)&&hit(trisA[i],t))hits++;}}
 return hits;
}

// Largest movement (mm) of the points at(t) returns between samples 1 ms apart. Where that is not
// under `limit`, the millisecond is walked again in 0.1 ms steps, so only a real jump exceeds it.
function maxStepMm(at,from,to,limit){
 const step=(p,q)=>Math.max(...p.map((a,i)=>Math.hypot(a[0]-q[i][0],a[1]-q[i][1],a[2]-q[i][2])))*1000;
 let worst=0,last=at(from);
 for(let t=from;t<to;){const next=Math.min(to,t+.001),now=at(next);let d=step(last,now);
  if(d>=limit){d=0;let p=last;for(let i=1;i<=10;i++){const q=at(t+(next-t)*i/10);d=Math.max(d,step(p,q));p=q;}}
  worst=Math.max(worst,d);last=now;t=next;}
 return worst;
}

// Array.every(Number.isFinite) for large typed arrays, many times faster.
const allFinite=data=>{let sum=0;for(let i=0;i<data.length;i++)sum+=data[i]-data[i];return sum===0;};

module.exports={createServer,withBrowser,loadDist,glStub,countHits,maxStepMm,allFinite};
