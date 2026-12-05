const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright');
const html=fs.readFileSync('crm/sso-test.html','utf8'),js=fs.readFileSync('crm/sso-test-v1.js','utf8');
const origin='https://abedinauto.my',url=origin+'/crm/sso-test.html',key='sb-buzpdyvvoiqgbeventwm-auth-token',api='https://abqrgiebeoyzowvxeggj.supabase.co/functions/v1/crm-owner-pilot';
const jwt=(opts={})=>'e30.'+Buffer.from(JSON.stringify({iss:'https://buzpdyvvoiqgbeventwm.supabase.co/auth/v1',role:'authenticated',iat:Math.floor(Date.now()/1000)-10,exp:Math.floor(Date.now()/1000)+3000,...opts})).toString('base64url')+'.synthetic';
test('SSO pilot browser: no session, expired token, staff refusal, success, session change, no storage writes or data details',async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const page=await context.newPage();
  let calls=[],deny=false;
  await context.route(origin+'/**',r=>r.fulfill({contentType:r.request().url().includes('.js?')?'application/javascript':'text/html',body:r.request().url().includes('.js?')?js:html}));
  await context.route(api,async r=>{
   const req=r.request(),method=req.method();
   if(method==='OPTIONS')return r.fulfill({status:204,headers:{'access-control-allow-origin':origin,'access-control-allow-methods':'GET, OPTIONS','access-control-allow-headers':'authorization, apikey'}});
   calls.push({method,headers:req.headers(),body:req.postData()});
   return r.fulfill({status:deny?403:200,contentType:'application/json',headers:{'access-control-allow-origin':origin},body:JSON.stringify(deny?{code:'OWNER_REQUIRED'}:{snapshot:{owner:'Fixture Owner',total:1,stages:{},leads:[{name:'DO NOT SHOW',phone:'secret'}]}})});
  });
  await page.goto(url);
  const click=()=>page.locator('#test').click();
  const state=async s=>{await page.waitForFunction(s=>document.querySelector('#status').dataset.state===s,s);};
  await click();await state('error');assert.equal(calls.length,0);
  const set=async t=>page.evaluate(([k,t])=>localStorage.setItem(k,JSON.stringify({access_token:t,refresh_token:'DO_NOT_FORWARD'})),[key,t]);
  await set(jwt({iat:Math.floor(Date.now()/1000)-400}));await click();await state('error');assert.equal(calls.length,0);
  await set(jwt({iss:'https://abqrgiebeoyzowvxeggj.supabase.co/auth/v1'}));await click();await state('error');assert.equal(calls.length,0);
  const token=jwt();await set(token);const before=await page.evaluate(k=>localStorage.getItem(k),key);
  deny=true;await click();await state('error');assert.equal(await page.locator('#result').isVisible(),false);
  deny=false;await click();await state('success');assert.equal(await page.locator('#owner').textContent(),'Fixture Owner');assert.equal(await page.locator('#total').textContent(),'1');
  assert.equal(await page.getByText('DO NOT SHOW').count(),0);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),before);
  assert.equal(calls.length,2);
  for(const c of calls){assert.equal(c.method,'GET');assert.equal(c.body,null);assert.equal(c.headers.authorization,'Bearer '+token);assert.match(c.headers.apikey,/^sb_publishable_/);assert.ok(!JSON.stringify(c).includes('DO_NOT_FORWARD'))}
  const bounds=await page.locator('main').boundingBox();assert.ok(bounds.width<=390);
  await page.evaluate(k=>window.dispatchEvent(new StorageEvent('storage',{key:k})),key);
  await state('idle');assert.equal(await page.locator('#result').isVisible(),false);
  await context.close();
 }finally{await browser.close()}
});
test('static guard: one fixed endpoint, no password, refresh, write methods or token persistence',()=>{
 assert.match(js,/method:'GET'/);assert.match(js,/window\.top!==window\.self/);
 assert.doesNotMatch(js,/localStorage\.(setItem|removeItem|clear)|sessionStorage|refresh_token|signInWithPassword|auth\/v1\/token|console\./);
 assert.doesNotMatch(html,/<form|type="password"|<iframe|https?:\/\/[^;]*cdn/);
 assert.match(html,/connect-src https:\/\/abqrgiebeoyzowvxeggj\.supabase\.co/);
});
