import test from 'node:test';import assert from 'node:assert/strict';import {makeSourceClient,makeSourceGateway} from '../crm-sync-draft/source-gateway.mjs';
const main='https://buzpdyvvoiqgbeventwm.supabase.co',uid='11111111-1111-4111-8111-111111111111',session='22222222-2222-4222-8222-222222222222',now=1800000000,secret='a'.repeat(64),pub='sb_publishable_fixture',service='sb_secret_fixture';
const authorization='Bearer e30.'+Buffer.from(JSON.stringify({iss:main+'/auth/v1',sub:uid,session_id:session,role:'authenticated',iat:now-10,exp:now+300})).toString('base64url')+'.synthetic';
function fixture(role='owner',valid=true){
 const calls=[];
 const gateway=makeSourceGateway({secret,mainKey:pub,sourceServerKey:service,clock:()=>now,fetcher:async(url,opts)=>{
  calls.push({url,opts});
  if(url===main+'/auth/v1/user')return Response.json({id:uid,email_confirmed_at:'2026-01-01'},{status:valid?200:401});
  if(url.startsWith(main+'/rest/v1/profiles?'))return Response.json([{id:uid,role,enabled:true}]);
  assert.equal(url,main+'/rest/v1/rpc/crm_v4_source_snapshot');assert.equal(opts.method,'POST');assert.equal(opts.body,'{}');assert.equal(opts.headers.apikey,service);assert.equal(opts.headers.Authorization,undefined);
  return Response.json({complete:true,tiktok:[]});
 }});
 const client=(options={})=>makeSourceClient({secret,mainKey:pub,clock:()=>now,fetcher:(url,opts)=>{
  assert.equal(url,main+'/functions/v1/crm-v4-source-reader');assert.equal(opts.method,'GET');assert.equal(opts.headers.apikey,pub);assert.equal(opts.headers.Origin,undefined);assert.notEqual(opts.headers['X-CRM-Signature'],secret);assert.ok(!JSON.stringify(opts.headers).includes(service));
  return gateway(new Request(url,opts));
 },...options});
 return {gateway,client,calls};
}
test('signed CRM request revalidates owner and reads fixed source RPC; no service key sent to CRM',async()=>{const f=fixture();assert.deepEqual(await f.client()({authorization}),{complete:true,tiktok:[]});assert.equal(f.calls.length,3);assert.equal(f.calls[0].opts.headers.Authorization,authorization);assert.equal(f.calls[1].opts.method,'GET')});
test('browser, wrong secret and stale signature denied before any source read',async()=>{const f=fixture();const url=main+'/functions/v1/crm-v4-source-reader';assert.equal((await f.gateway(new Request(url,{headers:{Origin:'https://abedinauto.my',Authorization:authorization}}))).status,403);await assert.rejects(()=>f.client({secret:'b'.repeat(64)})({authorization}));await assert.rejects(()=>f.client({clock:()=>now-61})({authorization}));assert.equal(f.calls.length,0)});
test('staff and forged identity denied before source RPC',async()=>{for(const f of [fixture('sales_advisor'),fixture('owner',false)]){await assert.rejects(()=>f.client()({authorization}));assert.ok(f.calls.length<=2);assert.ok(f.calls.every(x=>!x.url.includes('/rpc/')))}});
test('arbitrary query and methods denied, no CORS',async()=>{const f=fixture(),url=main+'/functions/v1/crm-v4-source-reader';for(const req of [new Request(url+'?table=auth.users'),new Request(url,{method:'POST',body:'{}'})]){const r=await f.gateway(req);assert.equal(r.status,403);assert.equal(r.headers.get('access-control-allow-origin'),null)}assert.equal(f.calls.length,0)});
test('unconfigured shared secret fails closed',async()=>{assert.throws(()=>makeSourceClient({secret:'short',mainKey:pub}));const r=await makeSourceGateway({mainKey:pub,sourceServerKey:service})(new Request(main+'/functions/v1/crm-v4-source-reader'));assert.equal(r.status,503)});

test('Supabase runtime function-local pathname accepted with the same signed external route',async()=>{const f=fixture();const c=makeSourceClient({secret,mainKey:pub,clock:()=>now,fetcher:(url,opts)=>f.gateway(new Request(main+'/crm-v4-source-reader',opts))});assert.deepEqual(await c({authorization}),{complete:true,tiktok:[]});assert.equal(f.calls.length,3)});
