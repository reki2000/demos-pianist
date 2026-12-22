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

module.exports={createServer,withBrowser,loadDist,glStub};
