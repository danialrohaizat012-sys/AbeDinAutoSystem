const C='abe-din-v277-1',IMG='ada-gambar-2';const AS=['/abe-din-otw.webp','/catalogue-hero-showroom.webp','/abe-din-logo.png','/icon-192.png'];self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(AS)).then(()=>self.skipWaiting())));self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C&&k!==IMG).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
/* V251: LAJU. Fail js/css ber-?v= dan library: terus dari simpanan telefon, dikemas kini di belakang (jika ?v= lupa dinaikkan, bukaan seterusnya dapat fail baharu).
   Halaman: tunggu rangkaian sekejap (400 ms); jika lambat, papar simpanan dahulu dan beritahu halaman bila ada versi baharu. */
const put=(k,x)=>{if(x.ok&&!x.redirected&&x.type==='basic'){const y=x.clone();return caches.open(C).then(c=>c.put(k,y)).catch(()=>{})}};
async function asset(e){const r=e.request,u=new URL(r.url),hit=await caches.match(r);
 if(hit&&u.pathname.startsWith('/js/vendor/'))return hit;
 const net=fetch(r).then(async x=>{await put(r,x);if(x.ok&&u.search){const c=await caches.open(C);for(const k of await c.keys(r,{ignoreSearch:true}))if(k.url!==r.url&&k.url.split('?')[0]===r.url.split('?')[0])await c.delete(k)}return x});
 if(hit){e.waitUntil(net.catch(()=>{}));return hit}
 return net}
async function page(e){const u=new URL(e.request.url),key=u.origin+u.pathname,c=await caches.open(C),hit=await c.match(key),old=hit&&hit.clone();let served=false;
 const net=fetch(e.request.url,{cache:'no-cache',credentials:'same-origin'}).then(async x=>{if(x.redirected)return Response.redirect(x.url,302);const y=x.clone();if(x.ok){const t=await y.text();if(served&&old&&await old.text()!==t){/* halaman mungkin belum sedia mendengar: ulang */const beri=async()=>(await self.clients.get(e.resultingClientId))?.postMessage({type:'ada-versi-baharu'});await beri();e.waitUntil((async()=>{for(const ms of [2000,4000]){await new Promise(r=>setTimeout(r,ms));await beri()}})())}
  await c.put(key,new Response(t,{headers:{'content-type':x.headers.get('content-type')||'text/html; charset=utf-8'}}))}return x});
 e.waitUntil(net.catch(()=>{}));
 if(!hit)return net.catch(()=>fetch(e.request)).catch(async()=>(await caches.match('/'))||Response.error());
 const slow=new Promise(r=>setTimeout(()=>r(null),400));
 const first=await Promise.race([net.catch(()=>null),slow]);if(first&&(first.ok||first.status===302||first.status===404))return first;served=true;return hit}
/* V252: gambar awam bersaiz kecil disimpan dalam telefon (nama fail unik, tak pernah berubah). Had 500 gambar; gambar asal yang besar tidak disimpan. */
const PIC=/^https:\/\/buzpdyvvoiqgbeventwm\.supabase\.co\/storage\/v1\/object\/public\/(gambar-kecil|testimoni)\//;
async function pic(e){const c=await caches.open(IMG),hit=await c.match(e.request.url);if(hit)return hit;
 let x;try{x=await fetch(e.request.url,{mode:'cors',credentials:'omit'})}catch(_){return fetch(e.request)}
 if(x.status===200){const y=x.clone();e.waitUntil(c.put(e.request.url,y).then(async()=>{const ks=await c.keys();if(ks.length>500)await Promise.all(ks.slice(0,60).map(k=>c.delete(k)))}).catch(()=>{}))}
 return x}
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method==='GET'&&PIC.test(e.request.url)){e.respondWith(pic(e));return}if(u.searchParams.has('semak-versi'))return;if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname==='/service-worker.js')return;
 const code=/\.(m?js|css)$/.test(u.pathname);
 if(code&&(u.searchParams.has('v')||u.pathname.startsWith('/js/vendor/'))){e.respondWith(asset(e));return}
 if(code){e.respondWith(fetch(e.request,{cache:'no-cache'}).then(x=>{put(e.request,x);return x}).catch(()=>caches.match(e.request)));return}
 if(e.request.mode==='navigate'){e.respondWith(page(e));return}
 e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(x=>{put(e.request,x);return x})))});
self.addEventListener('push',e=>{let d={};try{d=e.data?e.data.json():{}}catch(_){d={title:'Abe Din Auto',body:e.data?e.data.text():''}}
const page=d.page==='staff'?'settings':(d.page||'dashboard');
e.waitUntil(self.registration.showNotification(d.title||'Abe Din Auto',{body:d.body||'',icon:'/icon-192.png',badge:'/icon-192.png',tag:'ada-'+(d.id||Date.now()),renotify:true,vibrate:[80,40,80],data:{url:page==='ejen'?'/agent.html':page==='tiktok'?'/tiktok-leads.html':'/app.html?admin=1&page='+encodeURIComponent(page)}}))});
self.addEventListener('notificationclick',e=>{e.notification.close();const url=(e.notification.data&&e.notification.data.url)||'/app.html?admin=1';
e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(cs=>{if(url.startsWith('/tiktok')){for(const c of cs){if('focus' in c&&new URL(c.url).pathname.startsWith('/tiktok'))return c.focus()}return self.clients.openWindow(url)}const ag=url.startsWith('/agent');for(const c of cs){if(!('focus' in c))continue;const isAg=new URL(c.url).pathname.startsWith('/agent');if(ag!==isAg)continue;if(!ag)c.postMessage({type:'ada-open-page',url});else c.postMessage({type:'ada-agent-refresh'});return c.focus()}return self.clients.openWindow(url)}))});
