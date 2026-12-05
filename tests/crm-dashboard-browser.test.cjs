const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const app=fs.readFileSync('app.html','utf8');
const guard=app.slice(app.indexOf('function canPage('),app.indexOf('\n\nlet reportYear='));
const render=app.slice(app.indexOf('function renderSmartCrmPilot('),app.indexOf('function renderCloud('));
const route=app.slice(app.indexOf('const setRouteMode=mode=>{'),app.indexOf("window.visualViewport?.addEventListener('resize',syncAuthViewport);"));
const main='https://dashboard.invalid/';
test('actual CRM embed prevents parent storage access and preserves same owner frame',async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await page.route('https://dashboard.invalid/**',r=>{
   const url=new URL(r.request().url());
   if(url.pathname==='/crm/')return r.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width"><p id="result">pending</p><script>try{parent.localStorage.getItem("main-session-test");document.getElementById("result").textContent="ACCESS"}catch(e){document.getElementById("result").textContent="BLOCKED"}</script>'});
   return r.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width"><section id="ada-cloud-panel"><main id="ada-cloud-view"></main></section>'});
  });
  await page.goto(main);
  await page.addScriptTag({content:"let profile={id:'owner1',role:'owner',enabled:true};const el=id=>document.getElementById(id);const syncAuthViewport=()=>{};"+guard+render+route+";window.testRender=renderSmartCrmPilot;window.testRole=p=>{profile=p;renderSmartCrmPilot()};window.testRoute=setRouteMode;"});
  await page.evaluate(()=>{localStorage.setItem('main-session-test','SYNTHETIC');window.testRender()});
  const frame=page.frameLocator('#ada-smartcrm-host iframe');
  await frame.locator('#result').waitFor();
  assert.equal(await frame.locator('#result').textContent(),'BLOCKED');
  await page.evaluate(()=>{window.savedFrame=document.querySelector('iframe');window.testRender()});
  assert.equal(await page.evaluate(()=>window.savedFrame===document.querySelector('iframe')),true);
  const size=await page.locator('iframe').boundingBox();
  assert.ok(size&&size.width<=390&&size.height>=440);
  await page.evaluate(()=>window.testRole({id:'owner2',role:'owner',enabled:true}));
  assert.equal(await page.evaluate(()=>window.savedFrame===document.querySelector('iframe')),false);
  await page.evaluate(()=>window.testRoute('auth'));
  assert.equal(await page.locator('#ada-smartcrm-host').count(),0);
  await page.evaluate(()=>window.testRole({id:'staff',role:'operations',enabled:true,permissions:{smartcrm:true}}));
  assert.equal(await page.locator('iframe').count(),0);
 }finally{await browser.close()}
});
