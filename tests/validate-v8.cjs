const inRepo = (...p) => require('node:path').join(__dirname, '..', ...p);
const fs=require('fs'),vm=require('vm'),assert=require('assert'),crypto=require('crypto');
const html=fs.readFileSync(inRepo('build/piano-recital-v8.html'),'utf8');
const entries=[...html.matchAll(/<script(?:\s+data-source="([^"]+)")?>([\s\S]*?)<\/script>/g)].map(m=>({name:m[1],code:m[2]}));
assert(entries.length>=9);assert(!/<script\s+src=|href="style.css"/.test(html));
const byName=new Map(),order=new Map();
for(const [i,{name,code}] of entries.entries()){
 new vm.Script(code,{filename:name||('inline-'+i+'.js')});
 if(name){assert(!byName.has(name),'Duplicate inline script: '+name);byName.set(name,code);order.set(name,i);}
}
for(const req of ['songs.js','instruments/kin.js','motion.js','pedal.js','audio-manifest.js','audio.js','sample-bank-offline','sample-catalog.js','sample-bank.js','instruments/trombone-songs.js','instruments/trombone-model.js','instruments/horn-songs.js','instruments/horn-model.js','instruments/bassoon-songs.js','instruments/bassoon-model.js','instruments/tuba-songs.js','instruments/tuba-model.js','instruments/sax-songs.js','instruments/sax-model.js','instruments/drums-songs.js','instruments/drums-model.js','instruments/drums-score.js','instruments/quintet-songs.js','instruments/jazz-songs.js','app.js','instruments/shell.js']){
 assert(byName.has(req),'Missing inline script: '+req);
}
for(const early of ['app.js','instruments/new-instruments.js','instruments/shell.js','packed']){
 assert(order.get(early)<order.get('ui.js'),`Script order violation: ${early} must precede ui.js`);
}
// Execute every packed non-DOM script in exact inline document order to catch dependency-order bugs.
const skipDom=new Set(['host.js','app.js','instruments/shell.js','ui.js']);
const c={window:null,document:{},devicePixelRatio:1,Math,Array,Object,Number,String,Map,Set,WeakMap,Float32Array,Infinity,isNaN,isFinite,console,performance:{now:()=>0}};
c.window=c;vm.createContext(c);
for(const [i,{name,code}] of entries.entries()){
 if(name&&skipDom.has(name))continue;
 vm.runInContext(code,c,{filename:name||('inline-'+i+'.js')});
}
c.NewInstruments.register();
for(const inst of ['TROMBONE_INSTRUMENT','HORN_INSTRUMENT','BASSOON_INSTRUMENT','TUBA_INSTRUMENT','SAX_INSTRUMENT','DRUMS_INSTRUMENT','WIND_QUINTET_INSTRUMENT','BRASS_QUINTET_INSTRUMENT','JAZZ_QUARTET_INSTRUMENT','QUARTET_INSTRUMENT','ENSEMBLE_INSTRUMENT']){
 assert(c[inst],'Missing registered global after packed startup: '+inst);
}
for(const instName of ['SAX_INSTRUMENT','DRUMS_INSTRUMENT','JAZZ_QUARTET_INSTRUMENT']){
 const inst=c[instName];assert(inst.songs.length>=2,'Expected >=2 songs on '+instName);
 for(const song of inst.songs){const p=inst.plan(song);assert(p);const st=inst.stateAt(p,song.duration*0.35);assert(st);}
}
// Offline by design: no recording is embedded, the sample bank is switched off
// and every instrument (the piano included) plays its synthesized voice.
const manifest=c.PIANO_AUDIO_MANIFEST;
assert.equal(c.PIANO_AUDIO_DATA,undefined,'no embedded recordings');
assert.equal(c.SAMPLE_BANK_DISABLED,true);assert(!/data:audio|(?:src|href)=["'][^"']*\.(?:mp3|ogg|m4a)/.test(html),'no recording embedded or linked'); // the sample catalogue only names files

assert(order.get('sample-bank-offline')<order.get('sample-bank.js'));
const hashes=JSON.parse(fs.readFileSync(inRepo('tests/piano-performance-hashes.json')));
for(const song of c.SONGS){assert.equal(crypto.createHash('sha256').update(JSON.stringify(song.notes)).digest('hex'),hashes[song.id].notes);for(const n of song.notes)for(const p of c.PianoAudio.notePlan(n))assert(manifest.assets[p.id]);}

console.log(JSON.stringify({inlineScriptSyntaxChecks:entries.length,executedStartupScripts:entries.length-skipDom.size,embeddedAudioBytes:0,offlineSynthesizedVoices:true,songs:c.SONGS.length,performedNoteHashesVerified:true,allNotesMapToCatalogZones:true,externalScriptOrStylesheetDependencies:0}));
