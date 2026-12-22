'use strict';
const assert=require('node:assert/strict'),{withBrowser}=require('./test-support.cjs');
withBrowser({},async({browser,url})=>{
 const context=await browser.newContext({viewport:{width:950,height:750}}),errors=[],report={instruments:[],invalidLinks:[],pageErrors:errors};
 context.on('page',p=>p.on('pageerror',e=>errors.push(String(e))));
 await context.addInitScript(()=>{window.initialSelectionHistoryLength=history.length;window.selectionAudioContexts=0;const C=window.AudioContext;if(C)window.AudioContext=class extends C{constructor(...args){super(...args);selectionAudioContexts++;}};});
 const page=await context.newPage(),base=url+'?samples=off',link=query=>url+'?samples=off&'+query;
 const ready=p=>p.evaluate(()=>window.recitalReady);
 const openChooser=async(p,from='#pickInstrument')=>{if(!await p.locator('#chooser').isVisible())await p.locator(from).click();};
 const read=async p=>{await openChooser(p,'#pickSong');const v=await p.evaluate(()=>({state:multiShell.getState(),instrument:document.querySelector('#instruments [data-instrument].selected')?.dataset.instrument,song:document.querySelector('#songs .song.active')?.dataset.song,url:location.href,history:history.length,initialHistory:initialSelectionHistoryLength,audioContexts:selectionAudioContexts}));await p.locator('#closeChooser').click();return v;};
 // `quiet`: arrivals by link or reload must not play; choosing a piece in the panel does.
 async function check(p,id,song,quiet=false){await p.waitForFunction(({id,song})=>{const s=window.multiShell&&multiShell.getState();return s&&s.instrument===id&&s.song===song&&!s.loading;},{id,song});const v=await read(p),u=new URL(v.url);assert.equal(v.instrument,id);assert.equal(v.song,song);assert.equal(u.searchParams.get('instrument'),id);assert.equal(u.searchParams.get('song'),song);if(quiet){assert.equal(v.state.playing,false);assert.equal(v.audioContexts,0,'Restoring a selection started audio');}return v;}
 async function pickInstrument(p,id){await openChooser(p);await p.locator(`#instruments [data-instrument="${id}"]`).click();await p.waitForFunction(id=>multiShell.getState().instrument===id,id);}
 async function pickSong(p,index){await openChooser(p,'#pickSong');const button=p.locator('#songs .song').nth(index),song=await button.getAttribute('data-song');await button.click();await p.waitForFunction(song=>multiShell.getState().song===song,song);return song;}
 let v;
 if(!process.argv.includes('--standalone-only')){
 await page.goto(base);await ready(page);v=await read(page);const firstPiano=v.state.song;await check(page,'piano',firstPiano,true);assert.equal(v.history,v.initialHistory,'Initial normalization pushed a history entry');
 for(const id of ['piano','guitar','violin','cello']){
  await pickInstrument(page,id);const song=await pickSong(page,1);await page.waitForFunction(()=>multiShell.getState().playing);v=await check(page,id,song);const length=v.history;
  // Re-selecting the current instrument or song must not flood history.
  await pickInstrument(page,id);await pickSong(page,1);assert.equal((await read(page)).history,length);
  await page.reload();await ready(page);const restored=await check(page,id,song,true);assert.equal(restored.history,length);assert.equal(restored.history,restored.initialHistory);
  const copy=await context.newPage();await copy.goto(restored.url);await ready(copy);const shared=await check(copy,id,song,true);assert.equal(shared.history,shared.initialHistory,'Deep-link restoration added an intermediate selection');await copy.close();
  report.instruments.push({instrument:id,song,reload:true,copiedURL:true,noAutoplay:true});
 }
 const before=await read(page);await pickInstrument(page,'violin');const middle=await read(page);await pickSong(page,1);const after=await read(page),historyLength=after.history;
 await page.goBack();await check(page,middle.state.instrument,middle.state.song);assert.equal((await read(page)).history,historyLength);
 await page.goBack();await check(page,before.state.instrument,before.state.song);
 await page.goForward();await check(page,middle.state.instrument,middle.state.song);await page.goForward();await check(page,after.state.instrument,after.state.song);report.backForward=true;
 await page.goto(link('instrument=cello&song=swan&campaign=keep%20me#notes'));await ready(page);await check(page,'cello','swan',true);await pickInstrument(page,'guitar');v=await read(page);let u=new URL(v.url);assert.equal(u.searchParams.get('campaign'),'keep me');assert.equal(u.hash,'#notes');await page.reload();await ready(page);await check(page,'guitar',v.state.song,true);report.otherParametersAndFragmentPreserved=true;
 for(const [query,id,song]of [['instrument=missing&song=missing','piano',firstPiano],['instrument=__proto__&song=constructor','piano',firstPiano],['instrument=violin&song=missing','violin','air'],['instrument=cello&song=air','cello','prelude']]){
  await page.goto(link(query));await ready(page);const corrected=await check(page,id,song,true);assert.equal(corrected.history,corrected.initialHistory);report.invalidLinks.push({query,instrument:id,song});
 }
 // Changes through the script API reach the address bar too.
 await page.evaluate(async()=>{await multiShell.chooseInstrument('piano');await multiShell.chooseSong(SONGS[2].id);});v=await read(page);await check(page,'piano',v.state.song);report.programmaticPianoSelection=true;
 }
 if(process.argv.includes('--standalone')||process.argv.includes('--standalone-only')){await page.goto(url+'standalone.html?instrument=cello&song=swan');await ready(page);await check(page,'cello','swan',true);await pickInstrument(page,'violin');await pickSong(page,1);v=await read(page);await page.reload();await ready(page);await check(page,'violin',v.state.song,true);report.standaloneHTMLReload=true;report.standaloneURLScheme='http:';report.fileURLTested=false;}
 assert.deepEqual(errors,[]);console.log(JSON.stringify(report,null,2));
 });
