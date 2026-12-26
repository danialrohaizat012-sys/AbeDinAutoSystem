import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import {chromium} from 'playwright';
import {makeHandler} from './supabase/functions/ai-manager-v3/handler.mjs';
const html=await fs.readFile(new URL('./preview.html',import.meta.url),'utf8');
const origin='http://localhost:8803',api='http://127.0.0.1:55431',uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),at='2026-12-26T17:00:00Z';
const fixture={vehicles:[{id:uid(1),ref:'ADA-9001',model:'Axia',year:2016,status:'available',catalogue_status:'available',withdrawn:false,created_at:'2026-10-01T00:00:00Z',acquisition_type:'direct',purchase_cost:12000,asking_price:15800,cost_transfer:100,cost_puspakom:50,cost_transport:100,cost_agent_commission:0,item_cost:50,repair_cost:750,repair_status:'lulus',cost_conflict:false,sale_conflict:false,is_published:true}],leads:[{id:uid(101),version:1,car:'Axia',budget:16000,crm_stage:'Lead baharu',wa_stage:'berminat',last_in_at:'2026-12-24T17:00:00Z',temperature:'panas',eligible:true,opted_out:false,sold:false,assigned:false}],soldModels:[{model:'Axia',sold30:19}]};
test('real Chromium 390px + 768px: mock Owner report, exact draft validation, staff denied',async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try{
 for(const width of [390,768]){
  const p=await browser.newPage({viewport:{width,height:844}});let external=0;
  const h=makeHandler({origin,approvalSecret:'mock-only-secret-of-32-bytes-long',clock:()=>at,verifyOwner:async auth=>auth==='Bearer owner.mock.token'?{id:uid(900),role:'owner',enabled:true}:{id:uid(901),role:'staff',enabled:true},loadSnapshot:async()=>fixture,reserveBudget:async()=>{throw Error('not allowed')},callClaude:async()=>{throw Error('not allowed')},enabled:false});
  await p.route('**/*',async route=>{
   const r=route.request(),url=r.url(),headers={'Content-Type':'application/json','Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization,apikey,content-type','Access-Control-Allow-Methods':'POST, OPTIONS'};
   if(url===origin+'/preview.html')return route.fulfill({status:200,contentType:'text/html',body:html});
   if(url.startsWith(api+'/')&&r.method()==='OPTIONS')return route.fulfill({status:204,headers});
   if(url===api+'/auth/v1/token?grant_type=password'){let body=JSON.parse(r.postData());return route.fulfill({status:200,headers,body:JSON.stringify({access_token:body.email.startsWith('owner')?'owner.mock.token':'staff.mock.token'})})}
   if(url===api+'/functions/v1/ai-manager-v3'){const res=await h(new Request(url,{method:r.method(),headers:{...r.headers(),Origin:origin},body:r.postData()}));return route.fulfill({status:res.status,headers,body:await res.text()})}
   external++;return route.abort();
  });
  await p.goto(origin+'/preview.html');await p.locator('#key').fill('synthetic-public');await p.locator('#email').fill('owner@example.invalid');await p.locator('#password').fill('mock-password');await p.getByRole('button',{name:'Buka laporan'}).click();await p.locator('#stock article').waitFor();assert.match(await p.locator('#stock').innerText(),/ADA-9001/);assert.match(await p.locator('#stock').innerText(),/13,050/);assert.match(await p.locator('#sales').innerText(),/Lead 000101/);
  await p.getByRole('button',{name:'Semak kelulusan draf'}).click();await p.getByText(/tiada tindakan dihantar/).waitFor();assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
  await p.locator('#email').fill('staff@example.invalid');await p.locator('#password').fill('mock-password');await p.getByRole('button',{name:'Buka laporan'}).click();await p.getByText(/OWNER_REQUIRED/).waitFor();assert.equal(await p.locator('#sales article').count(),0);assert.equal(external,0);await p.close();
 }
 }finally{await browser.close()}
});
