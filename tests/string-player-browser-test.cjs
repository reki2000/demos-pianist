'use strict';
const path=require('node:path'),assert=require('node:assert/strict'),{withBrowser}=require('./test-support.cjs');
const out=path.join(__dirname,'..',process.env.STRING_PLAYER_VERIFICATION_DIR||'docs/verification/string-player-proportions');
withBrowser({args:['--autoplay-policy=no-user-gesture-required']},async({browser,url})=>{
 const page=await browser.newPage({viewport:{width:1100,height:900}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(url+'?samples=off');await page.evaluate(async()=>{await window.recitalReady;await multiShell.choose('cello');await multiShell.choose('violin');});
 await page.evaluate(()=>{window.stringViews={};const vd=ViolinModel.draw;ViolinModel.draw=(R,S)=>{stringViews.violin={time:S.time,buffers:R.dynamicStats(),gl:R.gl.getError(),fits:ViolinMotion.NH.stats().solves};return vd(R,S);};const cd=CelloMotion.draw;CelloMotion.draw=(R,song,t,...rest)=>{stringViews.cello={time:t,buffers:R.dynamicStats(),gl:R.gl.getError()};return cd(R,song,t,...rest);};});
 const poses=[];
 for(const [type,song,time]of [['violin','air',13.75],['violin','czardas',216.1],['cello','prelude',20],['cello','swan',60],['cello','gigue',33]]){
  await page.evaluate(async({type,song,time})=>{await multiShell.choose(type,song);multiShell.seek(time);},{type,song,time});
  await page.waitForFunction(({type,time})=>window.stringViews[type]&&Math.abs(stringViews[type].time-time)<.01,{type,time});
  for(const camera of process.env.SCREENSHOTS?['hands','portrait']:[]){await page.locator(`[data-camera="${camera}"]`).click();await page.waitForTimeout(400);await page.locator('#scene').screenshot({path:path.join(out,`${type}-${song}-${camera}.png`)});}
  const pose=await page.evaluate(type=>stringViews[type],type);assert.equal(pose.gl,0);poses.push({type,song,time});
 }
 const playback=[];
 for(const type of (process.argv.includes('--poses-only')?[]:['cello'])){
  await page.evaluate(async type=>{await multiShell.choose(type,type==='violin'?'meditation':'swan');multiShell.seek(0);multiShell.play();},type);await page.waitForTimeout(1000);
  const sample=()=>page.evaluate(type=>({...stringViews[type],playing:multiShell.getState().playing}),type),first=await sample(),observations=[];
  for(let i=0;i<4;i++){await page.waitForTimeout(2500);const v=await sample();assert(v.playing);assert.equal(v.buffers.buffers,first.buffers.buffers);assert.equal(v.gl,0);if(type==='violin')assert.equal(v.fits,0);observations.push(v);}
  assert(observations.at(-1).time-first.time>7);assert(observations.at(-1).buffers.uploads>first.buffers.uploads);await page.evaluate(()=>multiShell.pause());playback.push({type,seconds:10,first,observations});
 }
 assert.deepEqual(errors,[]);console.log(JSON.stringify({poses,playback,pageErrors:errors,auditoryCheck:false},null,2));

 });
