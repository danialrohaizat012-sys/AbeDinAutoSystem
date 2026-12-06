const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const origin='https://abedinauto.my',crm='https://abqrgiebeoyzowvxeggj.supabase.co/functions/v1/',uid='11111111-1111-4111-8111-111111111111',run='22222222-2222-4222-8222-222222222222';
const modules=new Map(['dashboard-owner-v4.mjs','sync-center-v4.mjs','sync-browse-v4.mjs'].map(n=>['/crm/'+n,fs.readFileSync('crm/'+n,'utf8')]));
const app=fs.readFileSync('crm-sync-draft/release-app.html','utf8');
const guard=app.slice(app.indexOf('function canPage('),app.indexOf('\n\nlet reportYear='));
const render=app.slice(app.indexOf('var smartCrmDispose=null;'),app.indexOf('function renderCloud('));
test('exact release loader enables import only after fresh preview and explicit checkbox',async()=>{
 const browser=await chromium.launch({headless:true});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});const calls=[];
 await page.route(origin+'/**',r=>{const path=new URL(r.request().url()).pathname;return r.fulfill({contentType:modules.has(path)?'application/javascript':'text/html',body:modules.get(path)||'<!doctype html><meta name="viewport" content="width=device-width"><section id="ada-cloud-panel"><main id="ada-cloud-view"></main></section>'})});
 await page.route(crm+'**',async r=>{
 const h={'access-control-allow-origin':origin,'access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':'authorization, apikey, content-type'};
 if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers:h});
 let body;
 if(r.request().url().includes('crm-owner-workspace-v3'))body={snapshot:{owner:'Fixture Owner',total:0,stages:{},leads:[],members:[],decisions:[]}};
 else{const op=r.request().postDataJSON();calls.push(op);if(op.action==='confirm'){assert.equal(op.run_id,run);assert.equal(op.digest,'a'.repeat(64));body={result:{run_id:run,created:2,existing:0,references:2,stock:1}}}else{assert.equal(op.action,'preview');body={preview:{run_id:run,digest:'a'.repeat(64),read_only:true,import_enabled:true,counts:{crm_assigned:1,source_staff_only:1,unique_contacts:2,new_leads:2,existing_leads:0,held_contacts:0,stock:1,sale_candidates:0,review_items:0},source_counts:{TikTok:2,Katalog:0,Agen:0},reasons:{}}}}}
 return r.fulfill({contentType:'application/json',headers:h,body:JSON.stringify(body)})});
 await page.goto(origin);
 await page.addScriptTag({content:"let profile={id:'"+uid+"',role:'owner',enabled:true};let current='smartcrm';const el=id=>document.getElementById(id);const token='e30.'+btoa(JSON.stringify({iss:'https://buzpdyvvoiqgbeventwm.supabase.co/auth/v1',sub:profile.id,role:'authenticated',iat:Math.floor(Date.now()/1000)-5,exp:Math.floor(Date.now()/1000)+3000})).replace(/=+$/,'')+'.synthetic';const client={auth:{getSession:async()=>({data:{session:{user:{id:profile.id},access_token:token}}})}};"+guard+render+";window.testRender=renderSmartCrmPilot;window.testStaff=()=>{profile={id:'staff',role:'operations',enabled:true};renderSmartCrmPilot()};"});
 await page.evaluate(()=>window.testRender());
 await page.getByText('SSO berjaya · Fixture Owner · 0 lead').waitFor();assert.equal(await page.locator('[data-view]').count(),9);
 await page.getByRole('button',{name:'Penyelarasan Data',exact:true}).click();await page.getByRole('button',{name:'Semak & preview'}).click();
 await page.getByText('Staf asal sahaja (tanpa akses CRM)',{exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Sahkan import'}).isDisabled(),true);
 assert.deepEqual(calls,[{action:'preview'}]);
 await page.getByRole('checkbox').check();await page.getByRole('button',{name:'Sahkan import'}).click();
 await page.getByText('Transaksi berjaya. Tiada rekod asal diubah.').waitFor();
 assert.deepEqual(calls,[{action:'preview'},{action:'confirm',run_id:run,digest:'a'.repeat(64)}]);
 await page.evaluate(()=>window.testStaff());assert.equal(await page.locator('#ada-smartcrm-host').count(),0);
 }finally{await browser.close()}
});
