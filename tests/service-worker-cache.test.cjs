const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const sw=fs.readFileSync(path.resolve(__dirname,'../service-worker.js'),'utf8');
test('service worker compiles',()=>{assert.doesNotThrow(()=>new Function(sw));});
// V251: ?v= -> terus dari cache, tetapi SENTIASA dikemas kini di belakang; halaman -> rangkaian dahulu, cache jika lambat
function boot(net,store=new Map()){const H={},posted=[];const cache={match:async k=>store.get(k.url||k)?.clone(),put:async(k,v)=>{store.set(k.url||k,v)},keys:async()=>[...store.keys()].map(url=>({url})),delete:async k=>store.delete(k.url),addAll:async()=>{}};
 const caches={open:async()=>cache,match:cache.match,keys:async()=>[],delete:async()=>{}};
 const self={addEventListener:(n,f)=>H[n]=f,skipWaiting(){},clients:{claim(){},get:async()=>({postMessage:m=>posted.push(m)})}};
 const R=(b,t)=>{const x=new Response(b);Object.defineProperty(x,'type',{value:'basic'});return x};
 new Function('self','caches','fetch','location',sw)(self,caches,(q)=>net(q.url||q,R),{origin:'https://x.my'});
 const go=async(url,mode='no-cors')=>{const w=[];let p;H.fetch({request:{url,method:'GET',mode},resultingClientId:'c',respondWith:x=>p=x,waitUntil:x=>w.push(x)});const r=await p,t=await r.text();await Promise.all(w);return t};return {go,store,posted}}
test('versioned assets are instant from cache and refreshed behind',async()=>{let n=0;const s=boot(async(u,R)=>R('net'+(++n)));
 assert.equal(await s.go('https://x.my/js/a.js?v=1'),'net1');assert.equal(await s.go('https://x.my/js/a.js?v=1'),'net1');assert.equal(await s.go('https://x.my/js/a.js?v=1'),'net2');
 await s.go('https://x.my/js/a.js?v=2');assert.deepEqual([...s.store.keys()],['https://x.my/js/a.js?v=2'])});
test('pages: fast network wins, slow network shows cache then announces new version',async()=>{let d=0,b='A';const s=boot(async(u,R)=>{await new Promise(r=>setTimeout(r,d));return R(b)});
 assert.equal(await s.go('https://x.my/app.html?admin=1','navigate'),'A');b='B';assert.equal(await s.go('https://x.my/app.html','navigate'),'B');assert.equal(s.posted.length,0);
 d=700;b='C';assert.equal(await s.go('https://x.my/app.html','navigate'),'B');assert.equal(s.posted[0]?.type,'ada-versi-baharu');
 d=0;assert.equal(await s.go('https://x.my/app.html','navigate'),'C')});
test('offline page falls back to cache',async()=>{let off=false;const s=boot(async(u,R)=>{if(off)throw new TypeError('offline');return R('A')});await s.go('https://x.my/wa.html','navigate');off=true;assert.equal(await s.go('https://x.my/wa.html','navigate'),'A')});
test('old caches are cleared on activate',()=>{
 assert.match(sw,/caches\.keys\(\)\.then\(ks=>Promise\.all\(ks\.filter\(k=>k!==C&&k!==IMG\)\.map\(k=>caches\.delete\(k\)\)\)\)/);
 assert.match(sw,/skipWaiting\(\)/);assert.match(sw,/clients\.claim\(\)/);
});

test('small public photos are kept on the phone, originals are not',async()=>{let n=0;const s=boot(async(u,R)=>{n++;return R('g'+n)}),B='https://buzpdyvvoiqgbeventwm.supabase.co/storage/v1/';
 const k=B+'object/public/gambar-kecil/240/vehicle-images/a/b.jpg.webp';assert.equal(await s.go(k),'g1');assert.equal(await s.go(k),'g1');assert.equal(n,1);
 await assert.rejects(s.go(B+'object/public/vehicle-images/a/b.jpg'));});
test('no page uses the billed image transformation endpoint',()=>{for(const f of ['app.html','rental/index.html','agent.html','wa.html','service-worker.js']){const s=fs.readFileSync(path.resolve(__dirname,'..',f),'utf8');assert.doesNotMatch(s,/storage\/v1\/render\/image/,f);assert.doesNotMatch(s,/transform:\{width/,f)}});
