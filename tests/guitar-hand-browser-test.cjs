'use strict';
// Requires Playwright and Chromium. Real-time guitar playback, including GPU reuse.
const assert=require('node:assert/strict'),{withBrowser}=require('./test-support.cjs');
withBrowser({args:['--autoplay-policy=no-user-gesture-required']},async({browser,url})=>{
 const page=await browser.newPage({viewport:{width:900,height:700}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.addInitScript(()=>{window.skinRenderers=[];window.gpuBuffers=0;const create=WebGLRenderingContext.prototype.createBuffer;WebGLRenderingContext.prototype.createBuffer=function(){gpuBuffers++;return create.call(this);};Object.defineProperty(window,'RecitalGL',{configurable:true,set(api){const original=api.create;api.create=(...args)=>{const R=original(...args);skinRenderers.push(R);return R;};Object.defineProperty(window,'RecitalGL',{value:api,writable:true,configurable:true});}});});
 await page.goto(url+'?samples=off');await page.evaluate(()=>window.recitalReady);await page.evaluate(async()=>{await multiShell.choose('guitar','granada');multiShell.seek(0);});assert.equal(await page.evaluate(()=>multiShell.getState().instrument),'guitar');await page.waitForTimeout(1500);
 assert(await page.evaluate(()=>GUITAR_SONGS.every(song=>{song.fingering=GUITAR_PLAN_CACHE[song.id];return GuitarHands.available(GuitarMotion.plan(song));})), 'Missing or stale guitar hand trajectories');
 const sample=()=>page.evaluate(()=>({state:multiShell.getState(),buffers:gpuBuffers,renderers:skinRenderers.filter(r=>r.dynamicStats).map(r=>({...r.dynamicStats(),gl:r.gl.getError()})),solves:GuitarHands.stats().fits}));
 await page.evaluate(()=>multiShell.play());const observations=[await sample()];assert(observations[0].renderers.some(r=>r.buffers>0),'Guitar renderer was not captured');
 for(let i=0;i<15;i++){await page.waitForTimeout(5000);const s=await sample();assert(s.state.playing,JSON.stringify(s.state));assert.equal(s.buffers,observations[0].buffers,'GPU buffers accumulated');assert.equal(s.solves,0);assert(s.renderers.every((r,i)=>r.gl===0&&r.buffers===observations[0].renderers[i].buffers),'Renderer buffers accumulated');observations.push(s);}
 assert(observations.at(-1).state.time>=60);assert(observations.at(-1).renderers.some(r=>r.uploads>100));await page.evaluate(()=>multiShell.pause());
 for(const song of ['asturias','recuerdos','sevilla','capricho','andaluza','granada']){await page.evaluate(async id=>{await multiShell.chooseSong(id);multiShell.seek(20);},song);assert.equal((await sample()).state.song,song);await page.waitForTimeout(300);assert.equal((await sample()).buffers,observations[0].buffers);}
 for(const id of ['piano','violin','cello','guitar']){await page.evaluate(id=>multiShell.chooseInstrument(id),id);await page.waitForTimeout(300);assert.equal((await sample()).state.instrument,id);assert((await sample()).renderers.every(r=>r.gl===0));}
 assert.deepEqual(errors,[]);console.log(JSON.stringify({realTimeSeconds:75,observations,afterSwitches:await sample(),pageErrors:errors,auditoryCheck:false},null,2));
 });
