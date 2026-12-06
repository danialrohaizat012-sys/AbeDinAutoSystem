const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const code=fs.readFileSync('crm/sync-center-v4.mjs','utf8'),origin='https://abedinauto.my',api='https://abqrgiebeoyzowvxeggj.supabase.co/functions/v1/crm-owner-sync-v4',uid='11111111-1111-4111-8111-111111111111',run='22222222-2222-4222-8222-222222222222';
test('V4 sync center requires preview and checkbox, shows aggregate only, confirms exact digest and status',async()=>{
 const browser=await chromium.launch({headless:true});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});let calls=[];
 await page.route(origin+'/**',r=>r.fulfill({contentType:r.request().url().includes('.mjs')?'application/javascript':'text/html',body:r.request().url().includes('.mjs')?code:'<!doctype html><meta name="viewport" content="width=device-width"><div id="host"></div>'}));
 await page.route(api,async r=>{const headers={'access-control-allow-origin':origin,'access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, apikey, content-type'};if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});const body=r.request().postDataJSON();calls.push(body);return r.fulfill({contentType:'application/json',headers,body:JSON.stringify(body.action==='preview'?{preview:{run_id:run,digest:'a'.repeat(64),read_only:true,import_enabled:true,counts:{unique_contacts:2,new_leads:1,existing_leads:1,held_contacts:0,stock:1,sale_candidates:0,review_items:1},source_counts:{TikTok:2,Katalog:1,Agen:0},reasons:{STAFF_UNMAPPED:1}}}:{result:{run_id:run,created:1,existing:1,references:3,stock:1}})})});
 await page.goto(origin);await page.evaluate(async uid=>{const m=await import('/crm/sync-center-v4.mjs');const token='e30.'+btoa(JSON.stringify({iss:'https://buzpdyvvoiqgbeventwm.supabase.co/auth/v1',sub:uid,role:'authenticated',iat:Math.floor(Date.now()/1000)-5,exp:Math.floor(Date.now()/1000)+3000})).replace(/=+$/,'')+'.synthetic';window.dispose=m.mountSyncCenter(document.getElementById('host'),{client:{auth:{getSession:async()=>({data:{session:{user:{id:uid},access_token:token}}})}},ownerId:uid,stillOwner:()=>true})},uid);
 assert.equal(calls.length,0);assert.equal(await page.getByRole('button',{name:'Sahkan import'}).isVisible(),false);
 await page.getByRole('button',{name:'Semak & preview'}).click();await page.getByText('Preview selesai. Semak jumlah sebelum sahkan.').waitFor();
 assert.equal(calls.length,1);assert.deepEqual(calls[0],{action:'preview'});assert.equal(await page.getByRole('button',{name:'Sahkan import'}).isDisabled(),true);
 await page.getByRole('checkbox').check();await page.getByRole('button',{name:'Sahkan import'}).click();await page.getByText('Transaksi berjaya. Tiada rekod asal diubah.').waitFor();
 assert.deepEqual(calls[1],{action:'confirm',run_id:run,digest:'a'.repeat(64)});
 await page.getByRole('button',{name:'Semak status import'}).click();await page.getByText('Transaksi berjaya. Tiada rekod asal diubah.').waitFor();assert.deepEqual(calls[2],{action:'status',run_id:run});
 await page.evaluate(()=>window.dispose());assert.equal(await page.getByRole('button',{name:'Semak & preview'}).count(),0);
 }finally{await browser.close()}
});
