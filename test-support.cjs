'use strict';
// Shared harness for the top-level *test.cjs scripts (run from the repository root).
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const dist=path.join(__dirname,'dist'),types={'.js':'application/javascript','.html':'text/html','.css':'text/css','.mp3':'audio/mpeg'};
const send=(res,file)=>fs.readFile(file,(err,data)=>{if(err)return res.writeHead(404).end();res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(data);});

// Static server for dist/ (403 outside it); /standalone.html is the packed piano-recital.html.
const createServer=()=>http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;if(pathname==='/standalone.html')return send(res,path.join(__dirname,'piano-recital.html'));
 const file=path.resolve(dist,'.'+pathname.replace(/\/$/,'/index.html'));if(!file.startsWith(dist+path.sep))return res.writeHead(403).end();send(res,file);
});

// Serves dist/, launches Chromium with SwiftShader WebGL and runs test({browser,url}),
// then always closes both. Requires Playwright. CHROME overrides the executable;
// otherwise `chrome` (null: Playwright's own Chromium). A failure sets exit code 1.
function withBrowser({args=[],chrome='/usr/bin/chromium'},test){
 const {chromium}=require('playwright'),server=createServer();
 (async()=>{let browser;await new Promise(r=>server.listen(0,'127.0.0.1',r));try{
  const executablePath=process.env.CHROME||chrome;
  browser=await chromium.launch({...(executablePath?{executablePath}:{}),args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader',...args]});
  await test({browser,url:`http://127.0.0.1:${server.address().port}/`});
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;});
}

module.exports={createServer,withBrowser};
