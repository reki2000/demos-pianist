'use strict';
const path=require('node:path'),assert=require('node:assert/strict'),{withBrowser}=require('./test-support.cjs');
const out=path.join(__dirname,'..','docs/verification/violin-expression');
withBrowser({args:['--autoplay-policy=no-user-gesture-required']},async({browser,url})=>{
 const page=await browser.newPage({viewport:{width:1100,height:900}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.goto(url+'?samples=off');await page.evaluate(async()=>{await window.recitalReady;await multiShell.choose('violin');});
 await page.evaluate(()=>{const draw=ViolinModel.draw;ViolinModel.draw=(R,S)=>{window.violinSnapshot={time:S.time,model:S.handL.model,expression:S.expression,parent:typeof R.withTransform==='function',buffers:R.dynamicStats(),gl:R.gl.getError()};return draw(R,S);};});
 const poses=[];
 for(const [song,time]of [['air',13.75],['czardas',216.1],['meditation',205],['bach-preludio',81.85]]){
  await page.evaluate(async({song,time})=>{await multiShell.choose('violin',song);multiShell.seek(time);},{song,time});
  await page.waitForFunction(t=>window.violinSnapshot&&Math.abs(violinSnapshot.time-t)<.01,time);
  for(const camera of ['hands','portrait']){await page.locator(`[data-camera="${camera}"]`).click();await page.waitForTimeout(500);if(process.env.SCREENSHOTS)await page.locator('#scene').screenshot({path:path.join(out,`${song}-${camera}.png`)});}
  const pose=await page.evaluate(()=>violinSnapshot);assert.equal(pose.model,'natural');assert(pose.parent);assert.equal(pose.gl,0);poses.push({song,time,expression:pose.expression});
 }
 await page.evaluate(async()=>{await multiShell.chooseSong('meditation');multiShell.seek(30);multiShell.play();});await page.waitForTimeout(1200);
 const first=await page.evaluate(()=>violinSnapshot);await page.waitForTimeout(10000);const last=await page.evaluate(()=>({...violinSnapshot,solves:ViolinMotion.NH.stats().solves}));
 assert(last.time-first.time>7);assert.equal(last.buffers.buffers,first.buffers.buffers);assert(last.buffers.uploads>first.buffers.uploads);assert.equal(last.solves,0);assert.equal(last.gl,0);
 assert(Math.abs(last.expression.yaw-first.expression.yaw)+Math.abs(last.expression.roll-first.expression.roll)>.005);assert.deepEqual(errors,[]);
 console.log(JSON.stringify({poses,playback:{firstTime:first.time,lastTime:last.time,dynamicBuffers:last.buffers.buffers,runtimeFits:last.solves},pageErrors:errors,auditoryCheck:false},null,2));
 });
