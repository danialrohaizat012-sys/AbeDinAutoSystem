const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const sw=fs.readFileSync(path.resolve(__dirname,'../service-worker.js'),'utf8');
test('service worker compiles',()=>{assert.doesNotThrow(()=>new Function(sw));});
test('versioned js/css (?v=) use network first, cache only as offline fallback',()=>{
 const branch=sw.match(/searchParams\.has\('v'\)\)\{([\s\S]*?)return\}/)?.[1]||'';
 assert.ok(branch,'versioned branch exists');
 assert.match(branch,/e\.respondWith\(fetch\(e\.request\)/,'must try network first');
 assert.match(branch,/\.catch\(\(\)=>caches\.match\(e\.request\)\)/,'must fall back to cache when offline');
 assert.doesNotMatch(branch,/c\.match\(e\.request\)\.then\(r=>r\|\|fetch/,'must not be cache-first');
});
test('old caches are cleared on activate',()=>{
 assert.match(sw,/caches\.keys\(\)\.then\(ks=>Promise\.all\(ks\.filter\(k=>k!==C\)\.map\(k=>caches\.delete\(k\)\)\)\)/);
 assert.match(sw,/skipWaiting\(\)/);assert.match(sw,/clients\.claim\(\)/);
});
