const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const app=fs.readFileSync('app.html','utf8'),code=fs.readFileSync('crm/dashboard-owner-v2.mjs','utf8');
const guard=app.slice(app.indexOf('function canPage('),app.indexOf('\n\nlet reportYear='));
const render=app.slice(app.indexOf('var smartCrmDispose=null;'),app.indexOf('function renderCloud('));
const route=app.slice(app.indexOf('const setRouteMode=mode=>{'),app.indexOf("window.visualViewport?.addEventListener('resize',syncAuthViewport);"));
const origin='https://abedinauto.my',api='https://abqrgiebeoyzowvxeggj.supabase.co/functions/v1/crm-owner-pilot',uid='11111111-1111-4111-8111-111111111111';
test('native owner CRM: stale session renewal, real loader, GET only, cleanup and staff denial',async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  let calls=0;
  await page.route(origin+'/**',r=>r.fulfill({contentType:r.request().url().includes('.mjs?')?'application/javascript':'text/html',body:r.request().url().includes('.mjs?')?code:'<!doctype html><meta name="viewport" content="width=device-width"><section id="ada-cloud-panel"><main id="ada-cloud-view"></main></section>'}));
  await page.route(api,r=>{
   const req=r.request();if(req.method()==='OPTIONS')return r.fulfill({status:204,headers:{'access-control-allow-origin':origin,'access-control-allow-methods':'GET, OPTIONS','access-control-allow-headers':'authorization, apikey'}});
   assert.equal(req.method(),'GET');assert.equal(req.postData(),null);calls++;
   return r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':origin},body:JSON.stringify({snapshot:{owner:'Fixture Owner',total:1,stages:{'Lead baharu':1},leads:[{name:'<img src=x onerror=alert(1)>',car:'Test car',stage:'Lead baharu',source:'TikTok',priority:'Normal'}]}})});
  });
  await page.goto(origin);
  await page.addScriptTag({content:"let profile={id:'"+uid+"',role:'owner',enabled:true};let current='smartcrm';const el=id=>document.getElementById(id);const syncAuthViewport=()=>{};let stale=true;window.renewed=0;const session=()=>({data:{session:{user:{id:profile.id},access_token:'e30.'+btoa(JSON.stringify({iss:'https://buzpdyvvoiqgbeventwm.supabase.co/auth/v1',sub:profile.id,role:'authenticated',iat:Math.floor(Date.now()/1000)-(stale?400:5),exp:Math.floor(Date.now()/1000)+3000})).replace(/=+$/,'')+'.synthetic'}}});const client={auth:{getSession:async()=>session(),refreshSession:async()=>{window.renewed++;stale=false;return session()}}};"+guard+render+route+";window.testRender=renderSmartCrmPilot;window.testRole=p=>{profile=p;renderSmartCrmPilot()};window.testRoute=setRouteMode;"});
  await page.evaluate(()=>window.testRender());
  await page.getByRole('button',{name:'Perbaharui sesi'}).waitFor();
  assert.equal(calls,0);
  await page.getByRole('button',{name:'Perbaharui sesi'}).click();
  await page.getByText('SSO berjaya · Fixture Owner · 1 lead').waitFor();
  assert.equal(calls,1);assert.equal(await page.evaluate(()=>window.renewed),1);
  assert.equal(await page.locator('[data-view]').count(),7);
  assert.equal(await page.locator('.lane').count(),9);
  await page.locator('.lead').first().click();await page.getByText('Customer 360 · Profil pelanggan').waitFor();await page.getByRole('button',{name:'Tutup',exact:true}).click();
  for(const name of ['Follow-up','Prestasi','Peluang jualan','WhatsApp CRM','Marketing ROI','Owner Assistant']){await page.getByRole('button',{name,exact:true}).click();assert.equal(calls,1);}
  await page.getByRole('button',{name:'Marketing ROI',exact:true}).click();await page.getByRole('button',{name:'Tambah kempen',exact:true}).click();await page.getByText('Isi semua nilai kempen.').waitFor();
  await page.getByRole('button',{name:'WhatsApp CRM',exact:true}).click();await page.getByLabel('Teks mesej untuk draf',{exact:true}).fill('harga');await page.getByRole('button',{name:'Cadang jawapan'}).click();await page.getByText('Terima kasih atas minat anda', {exact:false}).waitFor();
  await page.getByRole('button',{name:'Pipeline',exact:true}).click();
  assert.equal(await page.locator('#ada-smartcrm-host img').count(),0);
  await page.evaluate(()=>{window.old=document.querySelector('#ada-smartcrm-host');window.testRender()});
  assert.equal(await page.evaluate(()=>window.old===document.querySelector('#ada-smartcrm-host')),true);
  assert.equal(calls,1);
  await page.evaluate(()=>window.testRoute('auth'));assert.equal(await page.locator('#ada-smartcrm-host').count(),0);
  await page.evaluate(()=>window.testRole({id:'staff',role:'operations',enabled:true,permissions:{smartcrm:true}}));assert.equal(await page.locator('#ada-smartcrm-host').count(),0);
 }finally{await browser.close()}
});
