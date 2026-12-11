const fs=require('fs'),vm=require('vm'),assert=require('assert'),crypto=require('crypto');
const html=fs.readFileSync('piano-recital-v8.html','utf8');
const entries=[...html.matchAll(/<script(?:\s+data-source="([^"]+)")?>([\s\S]*?)<\/script>/g)].map(m=>({name:m[1],code:m[2]}));
assert(entries.length>=9);assert(!/<script\s+src=|href="style.css"/.test(html));
const byName=new Map();
for(const [i,{name,code}] of entries.entries()){
 new vm.Script(code,{filename:name||('inline-'+i+'.js')});
 if(name){assert(!byName.has(name),'Duplicate inline script: '+name);byName.set(name,code);}
}
const c={window:null};c.window=c;vm.createContext(c);
for(const req of ['songs.js','instruments/kin.js','motion.js','pedal.js','piano-audio-data','audio-manifest.js','audio.js']){
 assert(byName.has(req),'Missing inline script: '+req);
 vm.runInContext(byName.get(req),c,{filename:req});
}
for(const req of ['instruments/trombone-songs.js','instruments/trombone-model.js','instruments/horn-songs.js','instruments/horn-model.js','instruments/bassoon-songs.js','instruments/bassoon-model.js','instruments/tuba-songs.js','instruments/tuba-model.js','instruments/quintet-songs.js']){
 assert(byName.has(req),'Missing inline script: '+req);
}
const manifest=c.PIANO_AUDIO_MANIFEST,data=c.PIANO_AUDIO_DATA;
assert.equal(Object.keys(data).length,Object.keys(manifest.assets).length);
let bytes=0;
for(const [id,a] of Object.entries(manifest.assets)){
 const buffer=Buffer.from(data[id],'base64');assert.equal(buffer.length,a.bytes);
 assert.equal(crypto.createHash('sha256').update(buffer).digest('hex'),a.sha256);bytes+=buffer.length;
}
const hashes=JSON.parse(fs.readFileSync('piano-performance-hashes.json'));
for(const song of c.SONGS){assert.equal(crypto.createHash('sha256').update(JSON.stringify(song.notes)).digest('hex'),hashes[song.id].notes);for(const n of song.notes)for(const p of c.PianoAudio.notePlan(n))assert(data[p.id]);}

console.log(JSON.stringify({inlineScriptSyntaxChecks:entries.length,embeddedAssetsVerified:Object.keys(data).length,embeddedAudioBytes:bytes,songs:c.SONGS.length,performedNoteHashesVerified:true,allNotesHaveEmbeddedSamples:true,externalScriptOrStylesheetDependencies:0}));
