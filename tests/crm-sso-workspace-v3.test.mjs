import test from 'node:test';import assert from 'node:assert/strict';import {makeHandler} from '../crm-bridge-draft/core-v3.mjs';
const now=1800000000,main='https://buzpdyvvoiqgbeventwm.supabase.co',crm='https://abqrgiebeoyzowvxeggj.supabase.co',origin='https://abedinauto.my';
const uid='11111111-1111-4111-8111-111111111111',sid='22222222-2222-4222-8222-222222222222',lead='33333333-3333-4333-8333-333333333333';
const token='e30.'+Buffer.from(JSON.stringify({iss:main+'/auth/v1',sub:uid,session_id:sid,role:'authenticated',iat:now-10,exp:now+3500})).toString('base64url')+'.synthetic';
const payload={name:'Fixture',phone:'+60119999001',car:'Myvi',source:'TikTok',assigned_to:null,stage:'Lead baharu',budget:35000,due:null,priority:'Normal',note:''};
const create={action:'save_lead',lead_id:null,expected_version:null,payload};
function fixture({role='owner',verified=true,result={id:lead,version:1},status=200}={}){
 const calls=[];const handler=makeHandler({mainKey:'sb_publishable_fixture',crmServerKey:'sb_secret_fixture',clock:()=>now,fetcher:async(url,opts)=>{
 calls.push({url,opts});
 if(url===main+'/auth/v1/user')return Response.json({id:uid,email_confirmed_at:'2026-01-01'},{status:verified?200:401});
 if(url.startsWith(main+'/rest/v1/profiles?'))return Response.json([{id:uid,role,enabled:true}]);
 return Response.json(result,{status});
 }});
 const run=(body,query='',method=body===undefined?'GET':'POST')=>handler(new Request(crm+'/functions/v1/crm-owner-workspace-v3'+query,{method,headers:{Origin:origin,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)}));
 return {run,calls};
}
test('workspace and history are fixed read RPCs',async()=>{
 const f=fixture({result:{owner:'Fixture',total:0,leads:[],members:[],decisions:[]}});assert.equal((await f.run()).status,200);assert.equal(f.calls[2].url,crm+'/rest/v1/rpc/owner_workspace_v3');
 const h=fixture({result:[]});assert.equal((await h.run(undefined,'?action=history&lead_id='+lead)).status,200);assert.deepEqual(JSON.parse(h.calls[2].opts.body),{p_main_user_id:uid,p_lead_id:lead});
});
test('valid create supplies only verified owner UUID and allowlisted fields',async()=>{
 const f=fixture();assert.equal((await f.run(create)).status,200);assert.equal(f.calls[2].url,crm+'/rest/v1/rpc/owner_save_lead_v3');
 assert.deepEqual(JSON.parse(f.calls[2].opts.body),{p_main_user_id:uid,p_lead_id:null,p_expected_version:null,p_payload:payload});
 assert.equal(f.calls[2].opts.headers.Authorization,undefined);
});
test('unverified identity and staff never reach CRM',async()=>{for(const options of [{verified:false},{role:'sales_advisor'}]){const f=fixture(options);assert.notEqual((await f.run(create)).status,200);assert.ok(f.calls.length<=2)}});
test('invalid writes and arbitrary caller identity denied',async()=>{for(const body of [{...create,p_main_user_id:lead},{...create,payload:{...payload,version:999}},{...create,payload:{...payload,phone:'wrong'}},{...create,lead_id:lead},{action:'delete',lead_id:lead},{...create,payload:{...payload,note:'x'.repeat(9000)}}]){const f=fixture();assert.ok([400,413].includes((await f.run(body)).status));assert.equal(f.calls.length,2)}});
test('decision is explicit, versioned and not an external action',async()=>{const f=fixture();assert.equal((await f.run({action:'decide',lead_id:lead,expected_version:2,status:'approved'})).status,200);assert.equal(f.calls[2].url,crm+'/rest/v1/rpc/owner_decide_v3')});
test('conflict response sanitized, no raw database detail',async()=>{const f=fixture({result:{code:'23505',details:'secret'},status:409});const r=await f.run(create);assert.equal(r.status,409);assert.deepEqual(await r.json(),{code:'RECORD_CONFLICT'})});
