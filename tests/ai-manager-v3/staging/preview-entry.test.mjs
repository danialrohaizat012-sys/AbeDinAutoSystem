import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import {makeHandler} from './supabase/functions/ai-manager-v3/handler.mjs';
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),at='2026-12-26T17:00:00Z';const fixture={vehicles:[{id:uid(1),ref:'ADA-9001',model:'Axia',year:2016,status:'available',catalogue_status:'available',withdrawn:false,created_at:'2026-10-01T00:00:00Z',acquisition_type:'direct',purchase_cost:12000,asking_price:15800,cost_transfer:100,cost_puspakom:50,cost_transport:100,cost_agent_commission:0,item_cost:50,repair_cost:750,repair_status:'lulus',cost_conflict:false,sale_conflict:false,is_published:true}],leads:[{id:uid(101),version:1,car:'Axia',budget:16000,crm_stage:'Lead baharu',wa_stage:'berminat',last_in_at:'2026-12-24T17:00:00Z',temperature:'panas',eligible:true,opted_out:false,sold:false,assigned:false}],soldModels:[{model:'Axia',sold30:19}]};

test('actual staging HTML entry script: DOM + Auth + Edge mocked, owner report and staff denied',async()=>{
 const html=await fs.readFile(new URL('./preview.html',import.meta.url),'utf8');const script=html.split('<script type="module">')[1].split('</script>')[0];
 const nodes={};const fake=tag=>({tag,children:[],append(e){this.children.push(e)},replaceChildren(){this.children=[]}});
 const doc={getElementById(id){return nodes[id]??=fake('div')},createElement:fake};const origin='http://localhost:8803';
 const h=makeHandler({origin,approvalSecret:'mock-only-secret-of-32-bytes-long',clock:()=>at,verifyOwner:async auth=>auth==='Bearer owner.mock.token'?{id:uid(900),role:'owner',enabled:true}:{id:uid(901),role:'staff',enabled:true},loadSnapshot:async()=>fixture,reserveBudget:async()=>{throw Error('no budget')},callClaude:async()=>{throw Error('no model')},enabled:false});
 const mockFetch=async(url,init)=>{if(url.endsWith('/auth/v1/token?grant_type=password'))return Response.json({access_token:JSON.parse(init.body).email.startsWith('owner')?'owner.mock.token':'staff.mock.token'});if(url.endsWith('/functions/v1/ai-manager-v3'))return h(new Request(url,{...init,headers:{...init.headers,Origin:origin}}));throw Error('Unexpected URL')};
 const prior=[globalThis.document,globalThis.location,globalThis.fetch];globalThis.document=doc;globalThis.location={origin};globalThis.fetch=mockFetch;
 try{
  await import('data:text/javascript,'+encodeURIComponent(script));const el=id=>doc.getElementById(id);
  el('key').value='synthetic-pub';el('email').value='owner@example.invalid';el('password').value='synthetic-pass';await el('login').onsubmit({preventDefault(){}});assert.equal(el('stock').children.length,1);assert.equal(el('sales').children.length,1);
  const button=el('sales').children[0].children.find(x=>x.tag==='button');await button.onclick();assert.equal(button.disabled,true);assert.match(el('sales').children[0].children.at(-1).textContent,/tiada tindakan dihantar/);
  el('email').value='staff@example.invalid';el('password').value='synthetic-pass';await el('login').onsubmit({preventDefault(){}});assert.match(el('status').textContent,/OWNER_REQUIRED/);assert.equal(el('sales').children.length,0);
 }finally{[globalThis.document,globalThis.location,globalThis.fetch]=prior}
});
