const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const app=fs.readFileSync('app.html','utf8');const guard=app.slice(app.indexOf('function canPage('),app.indexOf('\n\nlet reportYear='));const render=app.slice(app.indexOf('var smartCrmDispose=null;'),app.indexOf('function renderCloud('));
const code=fs.readFileSync('crm/dashboard-owner-v3.mjs','utf8'),origin='https://abedinauto.my',endpoint='https://abqrgiebeoyzowvxeggj.supabase.co/functions/v1/crm-owner-workspace-v3',uid='11111111-1111-4111-8111-111111111111',crmuid='22222222-2222-4222-8222-222222222222',id='33333333-3333-4333-8333-333333333333';
test('V3 owner UI: empty workspace, create, full profile, history, versioned edit and approval; synthetic data only',async()=>{
 const browser=await chromium.launch({headless:true});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 let leads=[],decisions=[],writes=[],reads=0;
 await page.route(origin+'/**',r=>r.fulfill({contentType:r.request().url().includes('.mjs')?'application/javascript':'text/html',body:r.request().url().includes('.mjs')?code:'<!doctype html><meta name="viewport" content="width=device-width"><section id="ada-cloud-panel"><main id="ada-cloud-view"></main></section>'}));
 await page.route(endpoint+'*',async r=>{
 const req=r.request(),headers={'access-control-allow-origin':origin,'access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':'authorization, apikey, content-type'};
 if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
 let result;
 if(req.method()==='POST'){
 const p=req.postDataJSON();writes.push(p);
 if(p.action==='save_lead'){const version=leads.length?2:1;leads=[{...p.payload,id,version,assigned:'Fixture Advisor',updated_at:'2026-12-05T00:00:00Z'}];result={saved:{id,version}}}
 else if(p.action==='decide'){assert.equal(p.expected_version,2);decisions=[{id,lead_id:id,lead_version:2,status:p.status,decision_day:new Date().toISOString().slice(0,10)}];result={saved:{id,status:p.status}}}
 else throw Error('Unexpected write');
 }else{reads++;result=req.url().includes('action=history')?{history:[{happened_at:'2026-12-05',actor_name:'Fixture Owner',action:'create',new_stage:'Lead baharu'}]}:{snapshot:{owner:'Fixture Owner',total:leads.length,stages:leads.length?{[leads[0].stage]:1}:{},leads,members:[{user_id:crmuid,display_name:'Fixture Advisor',role:'advisor',active:true,can_edit:true}],decisions}}}
 return r.fulfill({contentType:'application/json',headers,body:JSON.stringify(result)});
 });
 await page.goto(origin);
 await page.addScriptTag({content:"let profile={id:'"+uid+"',role:'owner',enabled:true};let current='smartcrm';const el=id=>document.getElementById(id);const token='e30.'+btoa(JSON.stringify({iss:'https://buzpdyvvoiqgbeventwm.supabase.co/auth/v1',sub:profile.id,role:'authenticated',iat:Math.floor(Date.now()/1000)-5,exp:Math.floor(Date.now()/1000)+3000})).replace(/=+$/,'')+'.synthetic';const client={auth:{getSession:async()=>({data:{session:{user:{id:profile.id},access_token:token}}})}};"+guard+render+";window.testRender=renderSmartCrmPilot;window.disposeCRM=clearSmartCrmPilot;window.testStaff=()=>{profile={id:'staff',role:'operations',enabled:true};renderSmartCrmPilot()};"});
 await page.evaluate(()=>window.testRender());
 await page.getByText('SSO berjaya · Fixture Owner · 0 lead').waitFor();assert.equal(writes.length,0);
 await page.getByRole('button',{name:'+ Lead baharu',exact:true}).click();
 const d=page.locator('dialog');
 await d.getByLabel('Nama pelanggan',{exact:true}).fill('Pelanggan ujian');
 await d.getByLabel('Telefon (+60…)',{exact:true}).fill('+60119999001');
 await d.getByLabel('Model diminati',{exact:true}).fill('Myvi');
 await d.getByLabel('Bajet RM',{exact:true}).fill('35000');
 await d.getByLabel('Sales advisor',{exact:true}).selectOption(crmuid);
 await d.getByRole('button',{name:'Simpan lead'}).click();
 await page.getByText('SSO berjaya · Fixture Owner · 1 lead').waitFor();assert.equal(writes.length,1);assert.equal(writes[0].lead_id,null);assert.equal(writes[0].payload.budget,35000);
 await page.locator('.lead').first().click();await d.getByText('Customer 360 · Profil pelanggan').waitFor();await d.getByText('Fixture Owner · create',{exact:false}).waitFor();assert.equal(await d.getByLabel('Telefon (+60…)',{exact:true}).inputValue(),'+60119999001');
 await d.getByLabel('Status',{exact:true}).selectOption('Berminat');await d.getByRole('button',{name:'Simpan lead'}).click();
 await page.getByText('SSO berjaya · Fixture Owner · 1 lead').waitFor();assert.equal(writes.length,2);assert.equal(writes[1].expected_version,1);
 await page.getByRole('button',{name:'Owner Assistant',exact:true}).click();await page.getByRole('button',{name:'Lulus cadangan',exact:true}).click();
 await page.waitForFunction(()=>document.getElementById('ada-smartcrm-host').shadowRoot.textContent.includes('approved'));assert.equal(writes.length,3);
 assert.equal(writes[2].expected_version,2);assert.ok(reads>=4);
 await page.evaluate(()=>window.disposeCRM());assert.equal(await page.locator('dialog').count(),0);await page.evaluate(()=>window.testStaff());assert.equal(await page.locator('#ada-smartcrm-host').count(),0);
 }finally{await browser.close()}
});
