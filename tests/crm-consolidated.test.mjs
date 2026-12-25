import assert from 'node:assert/strict';
import {makeHandler as v3} from '../supabase/functions/crm-owner-workspace-v3/core-v3.mjs';
import {makeHandler as pilot} from '../supabase/functions/crm-owner-pilot/core.mjs';
import {makeSyncHandler} from '../supabase/functions/crm-owner-sync-v4/sync-api.mjs';
import {makeCrmRpc} from '../supabase/functions/crm-owner-sync-v4/runtime-adapters.mjs';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
const origin='https://abedinauto.my', main='https://buzpdyvvoiqgbeventwm.supabase.co';
const id=crypto.randomUUID(), now=Math.floor(Date.now()/1000);
const token='mock.'+Buffer.from(JSON.stringify({iss:main+'/auth/v1',sub:id,session_id:crypto.randomUUID(),role:'authenticated',iat:now,exp:now+900})).toString('base64url')+'.mock';
let role, verified, calls;
const fetcher=async (url,{headers,body})=>{
 assert.equal(new URL(url).origin,main);
 if(url.endsWith('/auth/v1/user'))return Response.json({id,email_confirmed_at:'2026-01-01'},{status:verified?200:401});
 if(url.startsWith(main+'/rest/v1/profiles?'))return Response.json([{id,role,enabled:true}]);
 assert.equal(headers['Content-Profile'],'public');
 assert.equal(headers.apikey,'service-test');
 assert.equal(JSON.parse(body).p_main_user_id,id);
 calls.push(url);
 return Response.json({owner:'Test',members:[],leads:[],decisions:[],total:0,stock:[]});
};
const opts={fetcher,crmServerKey:'service-test',mainKey:'sb_publishable_test'};
for(const [handler,rpc,post] of [[v3(opts),'owner_workspace_v3'],[pilot(opts),'owner_pilot_snapshot'],[makeSyncHandler({...opts,rpc:makeCrmRpc({key:opts.crmServerKey,fetcher}),readSource:()=>{throw Error('unexpected source read')}}),'owner_sync_stock_v4',true]]){
 for(const [user,valid,allowed,status] of [['owner',true,false,403],['owner',false,true,401],['sales_advisor',true,true,403],['owner',true,true,200]]){
  role=user;verified=valid;calls=[];
  const res=await handler(new Request(main,{method:post?'POST':'GET',body:post?'{"action":"stock"}':undefined,headers:{origin:allowed?origin:'https://invalid.test',authorization:'Bearer '+token,'Content-Type':'application/json'}}));
  assert.equal(res.status,status,rpc+' '+user+' '+await res.text());
  assert.deepEqual(calls,status===200?[main+'/rest/v1/rpc/ada_crm_'+rpc]:[]);
 }
}
const html=readFileSync(new URL('../crm/index.html',import.meta.url),'utf8');
for(const m of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi))new Script(m[1]);
assert.ok(html.includes('readOnly:true') && html.includes('/rest/v1/ada_crm_'));
for(const file of ['dashboard-owner-v4.mjs','sync-center-v4.mjs']){
 const src=readFileSync(new URL('../crm/'+file,import.meta.url),'utf8');
 assert.ok(src.includes(main+'/functions/v1/crm-owner-'));
}
console.log('CRM consolidated routes, origin, failed verification, non-owner denial and read checks passed');