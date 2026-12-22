'use strict';
const inRepo = (...p) => require('node:path').join(__dirname, '..', ...p);
const assert=require('node:assert/strict'),{withBrowser}=require('./test-support.cjs');
const sub=(a,b)=>a.map((v,i)=>v-b[i]),distance=(a,b)=>Math.hypot(...sub(a,b)),length=a=>Math.hypot(...a);
withBrowser({},async({browser,url})=>{try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}),errors=[],report=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.addInitScript(()=>{let current;Object.defineProperty(window,'RecitalGL',{configurable:true,get:()=>current,set(api){current=api;const create=api.create;api.create=(...args)=>{const R=create(...args),begin=R.begin;R.begin=(eye,at,up=[0,1,0])=>{begin(eye,at,up);window.cameraView={eye:eye.slice(),at:at.slice(),up:up.slice()};window.cameraRenderer=R;};return R;};}});});
 await page.addInitScript(()=>{window.gestureEvents=[];for(const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,e=>{gestureEvents.push({type,id:e.pointerId,target:e.target.id,x:e.clientX,y:e.clientY});if(gestureEvents.length>40)gestureEvents.shift();},true);});
 await page.goto(url+'?samples=off');await page.evaluate(()=>window.recitalReady);await page.waitForFunction(()=>window.cameraView);const cdp=await page.context().newCDPSession(page);
 const read=()=>page.evaluate(()=>({...cameraView,mode:document.querySelector('[data-camera].selected')?.dataset.camera,label:document.getElementById('shotText').textContent,gl:cameraRenderer.gl.getError()}));
 const touch=(type,p)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p.map(([id,x,y])=>({id,x,y,radiusX:5,radiusY:5,force:1}))});
 for(const instrument of ['piano','guitar','violin','cello']){
  await page.evaluate(id=>multiShell.chooseInstrument(id),instrument);await page.locator('[data-camera="hands"]').click();await page.waitForTimeout(350);
  const box=await page.locator('#scene').boundingBox(),y=box.y+box.height*.60,x1=box.x+box.width*.34,x2=box.x+box.width*.66;
  await touch('touchStart',[[1,x1,y],[2,x2,y]]);await page.waitForTimeout(100);const start=await read();assert.equal(start.mode,'orbit');
  await touch('touchMove',[[1,x1+16,y+12],[2,x2+16,y+12]]);await page.waitForFunction(({at,d})=>Math.hypot(...cameraView.at.map((v,i)=>v-at[i]))>.0001&&Math.abs(Math.hypot(...cameraView.eye.map((v,i)=>v-cameraView.at[i]))-d)<.0001,{at:start.at,d:length(sub(start.eye,start.at))},{timeout:5000});const pan=await read();assert.match(pan.label,/^Drag to rotate/);assert(distance(sub(start.eye,start.at),sub(pan.eye,pan.at))<1e-8,instrument+': two fingers rotated the camera');assert(distance(start.at,pan.at)>.001,instrument+': two fingers did not pan');
  const projected=await page.evaluate(p=>cameraRenderer.project(p),start.at);assert(Math.abs(projected.x*box.width-box.width/2-16)<.2);assert(Math.abs(projected.y*box.height-box.height/2-12)<.2,'Pan moves opposite to the fingers');
  await touch('touchEnd',[]);await touch('touchStart',[[1,x1,y],[2,x2,y]]);await page.waitForTimeout(80);const beforeZoom=await read(),span=x2-x1;
  await touch('touchMove',[[1,x1-span*.125,y],[2,x2+span*.125,y]]);await page.waitForFunction(d=>Math.abs(Math.hypot(...cameraView.eye.map((v,i)=>v-cameraView.at[i]))/d-.8)<.003,length(sub(beforeZoom.eye,beforeZoom.at)),{timeout:5000});const zoom=await read(),ratio=length(sub(zoom.eye,zoom.at))/length(sub(beforeZoom.eye,beforeZoom.at));assert(Math.abs(ratio-.8)<.003,`${instrument}: pinch ratio ${ratio}; events ${JSON.stringify(await page.evaluate(()=>gestureEvents.slice(-18)))}`);assert.deepEqual(zoom.up,beforeZoom.up,'Pinch changed the up vector');
  await touch('touchEnd',[]);const released=await read();await page.waitForTimeout(150);assert(distance((await read()).eye,released.eye)<1e-8,'Camera snapped back after releasing fingers');
  await touch('touchStart',[[3,x1,y]]);await touch('touchMove',[[3,x1+18,y+5]]);await page.waitForFunction(eye=>Math.hypot(...cameraView.eye.map((v,i)=>v-eye[i]))>.0001,released.eye,{timeout:5000});const rotated=await read();assert(distance(rotated.eye,released.eye)>.001,instrument+': one-finger rotation stopped working');assert(distance(rotated.at,released.at)<1e-8);
  await touch('touchCancel',[]);await page.locator('[data-camera="wide"]').click();await page.waitForTimeout(150);assert.equal((await read()).mode,'wide');assert.equal((await read()).gl,0);
  report.push({instrument,panPixels:[16,12],pinchDistanceRatio:ratio,oneFingerRotation:true,presetReset:true,glErrors:0});
 }
 // Switch instruments with two contacts still down: the selected button must
 // match the one shared camera, with no drag left over after the release.
 const box=await page.locator('#scene').boundingBox(),y=box.y+box.height*.6;
 await touch('touchStart',[[1,box.x+110,y],[2,box.x+240,y]]);await page.evaluate(()=>multiShell.chooseInstrument('piano'));await touch('touchMove',[[1,box.x+90,y],[2,box.x+260,y]]);await touch('touchEnd',[]);await page.waitForTimeout(300);
 const switched=await read();assert.equal(switched.mode,await page.evaluate(()=>Host.camera.mode));await page.waitForTimeout(150);assert(distance((await read()).eye,switched.eye)<1e-8,'A drag survived the instrument switch');
 // Desktop mouse drag and wheel remain available in the free camera.
 await page.locator('[data-camera="orbit"]').click();await page.waitForTimeout(150);const desktopStart=await read();await page.mouse.move(box.x+140,y);await page.mouse.down();await page.mouse.move(box.x+180,y+15,{steps:4});await page.mouse.up();await page.waitForFunction(eye=>Math.hypot(...cameraView.eye.map((v,i)=>v-eye[i]))>.0001,desktopStart.eye,{timeout:5000});const mouse=await read();assert(distance(mouse.eye,desktopStart.eye)>.001);await page.mouse.move(box.x+box.width*.8,box.y+box.height*.3);await page.mouse.wheel(0,-120);await page.waitForFunction(d=>Math.hypot(...cameraView.eye.map((v,i)=>v-cameraView.at[i]))<d-.0001,length(sub(mouse.eye,mouse.at)));assert(length(sub((await read()).eye,(await read()).at))<length(sub(mouse.eye,mouse.at)));
 assert.deepEqual(errors,[]);assert.equal((await read()).gl,0);
 if(process.env.SCREENSHOTS)await page.screenshot({path:inRepo('docs/verification/mobile-camera/mobile.png'),fullPage:false});
 console.log(JSON.stringify({viewport:{width:390,height:844},instruments:report,interruptedInstrumentSwitch:true,desktopMouseAndWheel:true,pageErrors:errors},null,2));
 }catch(error){if(browser){const pages=browser.contexts().flatMap(c=>c.pages());if(pages[0])console.error(JSON.stringify(await pages[0].evaluate(()=>({events:window.gestureEvents,view:window.cameraView}))))}throw error;}});
