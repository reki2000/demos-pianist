'use strict';
// Requires Playwright and Chromium. Real-time shell playback, including GPU reuse.
const assert=require('node:assert/strict'),{withBrowser}=require('./test-support.cjs');
withBrowser({args:['--autoplay-policy=no-user-gesture-required']},async({browser,url})=>{
 const page=await browser.newPage({viewport:{width:900,height:700}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.addInitScript(()=>{window.skinRenderers=[];window.gpuBuffers=0;const create=WebGLRenderingContext.prototype.createBuffer;WebGLRenderingContext.prototype.createBuffer=function(){gpuBuffers++;return create.call(this);};Object.defineProperty(window,'RecitalGL',{configurable:true,set(api){const original=api.create;api.create=(...args)=>{const R=original(...args);skinRenderers.push(R);return R;};Object.defineProperty(window,'RecitalGL',{value:api,writable:true,configurable:true});}});});
 // Use the 231-second Meditation: the 77-second Air can finish before
 // the 75-second test completes on slower software renderers.
 await page.goto(url+'?samples=off');await page.evaluate(()=>window.recitalReady);await page.evaluate(async()=>{await multiShell.choose('violin','meditation');multiShell.seek(0);});assert.equal(await page.evaluate(()=>multiShell.getState().instrument),'violin');await page.waitForTimeout(1500);
 const sample=()=>page.evaluate(()=>({state:multiShell.getState(),buffers:gpuBuffers,renderers:skinRenderers.filter(r=>r.dynamicStats).map(r=>({...r.dynamicStats(),gl:r.gl.getError()})),solves:ViolinMotion.NH.stats().solves}));
 await page.evaluate(()=>multiShell.play());const observations=[await sample()];assert(observations[0].renderers.some(r=>r.buffers>0),'Shell renderer was not captured');
 for(let i=0;i<15;i++){await page.waitForTimeout(5000);const s=await sample();assert(s.state.playing,JSON.stringify(s.state));assert.equal(s.buffers,observations[0].buffers,'GPU buffers accumulated');assert.equal(s.solves,0);assert(s.renderers.every((r,i)=>r.gl===0&&r.buffers===observations[0].renderers[i].buffers),'Renderer buffers accumulated');observations.push(s);}
 assert(observations.at(-1).state.time>=60);assert(observations.at(-1).renderers.some(r=>r.uploads>100));await page.evaluate(()=>multiShell.pause());
 // Each piece may bring its own venue (recorded once); a second round must add nothing.
 const tour=async()=>{for(const song of ['meditation','czardas','air']){await page.evaluate(async id=>{await multiShell.chooseSong(id);multiShell.seek(20);},song);await page.waitForTimeout(600);assert.equal((await sample()).state.song,song);}return (await sample()).buffers;};
 const held=await tour();assert.equal(await tour(),held,'GPU buffers accumulated on a second visit');
 for(const id of ['piano','guitar','cello','violin']){await page.evaluate(id=>multiShell.chooseInstrument(id),id);await page.waitForTimeout(300);assert.equal((await sample()).state.instrument,id);assert((await sample()).renderers.every(r=>r.gl===0));}
 assert.deepEqual(errors,[]);console.log(JSON.stringify({realTimeSeconds:75,observations,afterSwitches:await sample(),pageErrors:errors,auditoryCheck:false},null,2));
 });
