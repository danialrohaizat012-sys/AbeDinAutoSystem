const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const origin='https://abedinauto.my',crm='https://abqrgiebeoyzowvxeggj.supabase.co/functions/v1/',uid='11111111-1111-4111-8111-111111111111',lead='22222222-2222-4222-8222-222222222222',cursor='33333333-3333-4333-8333-333333333333';
const modules=new Map(['dashboard-owner-v4.mjs','sync-center-v4.mjs','sync-browse-v4.mjs'].map(n=>['/crm/'+n,fs.readFileSync('crm/'+n,'utf8')]));
test('V4 workspace keeps seven original tabs and adds manual sync and full lead/stock browsing',async()=>{
 const browser=await chromium.launch({headless:true});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const calls=[];
 await page.route(origin+'/**',r=>{const path=new URL(r.request().url()).pathname;return r.fulfill({contentType:modules.has(path)?'application/javascript':'text/html',body:modules.get(path)||'<!doctype html><meta name="viewport" content="width=device-width"><div id="host"></div>'})});
 await page.route(crm+'**',async r=>{const h={'access-control-allow-origin':origin,'access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':'authorization, apikey, content-type'};
 if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:h});
 let body;const url=r.request().url();
 if(url.includes('crm-owner-workspace-v3'))body=url.includes('action=history')?{history:[]}:{snapshot:{owner:'Fixture Owner',total:121,stages:{'Lead baharu':121},leads:[],members:[],decisions:[]}};
 else{const op=r.request().postDataJSON();calls.push(op);
 if(op.action==='browse')body={result:{total:121,leads:[{id:lead,name:op.after?'Fixture next':'Fixture customer',phone:'+60119999001',car:'Myvi',stage:'Lead baharu',source:'TikTok',priority:'Normal',version:1}],next_cursor:op.after?null:cursor}};
 else if(op.action==='stock')body={result:{stock:[{vehicle_id:lead,model:'Myvi',price:30000,published:true,available:true}],synced_at:'2026-12-05T00:00:00Z'}};
 else throw Error('Unexpected automatic sync');
 }
 return r.fulfill({contentType:'application/json',headers:h,body:JSON.stringify(body)})});
 await page.goto(origin);
 await page.evaluate(async uid=>{const m=await import('/crm/dashboard-owner-v4.mjs');const token='e30.'+btoa(JSON.stringify({iss:'https://buzpdyvvoiqgbeventwm.supabase.co/auth/v1',sub:uid,role:'authenticated',iat:Math.floor(Date.now()/1000)-5,exp:Math.floor(Date.now()/1000)+3000})).replace(/=+$/,'')+'.synthetic';window.dispose=m.mountOwnerPilot(document.getElementById('host'),{client:{auth:{getSession:async()=>({data:{session:{user:{id:uid},access_token:token}}})}},ownerId:uid,stillOwner:()=>true})},uid);
 await page.getByText('SSO berjaya · Fixture Owner · 121 lead').waitFor();assert.equal(await page.locator('[data-view]').count(),9);assert.equal(calls.length,0);
 await page.getByRole('button',{name:'Penyelarasan Data',exact:true}).click();await page.getByRole('button',{name:'Semak & preview'}).waitFor();assert.equal(calls.length,0);
 await page.getByRole('button',{name:'Semua Lead',exact:true}).click();await page.getByLabel('Cari semua lead CRM').fill('Myvi');await page.getByRole('button',{name:'Cari',exact:true}).click();await page.getByText('Fixture customer',{exact:true}).waitFor();assert.deepEqual(calls[0],{action:'browse',query:'Myvi',after:null});
 await page.getByRole('button',{name:'Profil',exact:true}).click();await page.getByText('Customer 360 · Profil pelanggan').waitFor();assert.equal(await page.getByLabel('Nama pelanggan',{exact:true}).inputValue(),'Fixture customer');await page.getByRole('button',{name:'Tutup',exact:true}).click();
 await page.getByRole('button',{name:'Halaman seterusnya'}).click();await page.getByText('Fixture next',{exact:true}).waitFor();assert.equal(calls[1].after,cursor);
 await page.getByRole('button',{name:'Lihat stok terselaras'}).click();await page.getByText('Stok terselaras (1)',{exact:true}).waitFor();assert.equal(calls[2].action,'stock');
 await page.evaluate(()=>window.dispose());assert.equal(await page.locator('[data-view]').count(),0);
 }finally{await browser.close()}
});
