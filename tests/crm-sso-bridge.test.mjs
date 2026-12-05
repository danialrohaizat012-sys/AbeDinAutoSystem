import test from 'node:test';
import assert from 'node:assert/strict';
import {makeHandler} from '../crm-bridge-draft/core.mjs';
const now=1800000000, main='https://buzpdyvvoiqgbeventwm.supabase.co', crm='https://abqrgiebeoyzowvxeggj.supabase.co', origin='https://abedinauto.my';
const uid='11111111-1111-4111-8111-111111111111', sid='22222222-2222-4222-8222-222222222222';
const jwt=(changes={})=>'e30.'+Buffer.from(JSON.stringify({iss:main+'/auth/v1',sub:uid,session_id:sid,role:'authenticated',iat:now-10,exp:now+3500,...changes})).toString('base64url')+'.synthetic';
const j=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
function fixture({user={id:uid,email_confirmed_at:'2026-01-01'},profile=[{id:uid,role:'owner',enabled:true}],snapshot={owner:'Fixture',total:0,stages:{},leads:[]},authStatus=200,profileStatus=200,crmStatus=200}={}){
 const calls=[];
 const h=makeHandler({mainKey:'sb_publishable_synthetic',crmServerKey:'sb_secret_synthetic',clock:()=>now,fetcher:async(url,init)=>{
 calls.push({url,init});
 if(url===main+'/auth/v1/user')return j(user,authStatus);
 if(url.startsWith(main+'/rest/v1/profiles?'))return j(profile,profileStatus);
 if(url===crm+'/rest/v1/rpc/owner_pilot_snapshot')return j(snapshot,crmStatus);
 throw Error('Unexpected network target');
 }});
 return {calls,run:(options={})=>h(new Request(crm+'/functions/v1/crm-owner-pilot'+(options.query||''),{method:options.method||'GET',headers:{Origin:options.origin??origin,Authorization:options.auth??'Bearer '+jwt(options.claims)}}))};
}
test('verified active owner receives only bounded CRM snapshot',async()=>{
 const f=fixture(), r=await f.run();assert.equal(r.status,200);assert.equal((await r.json()).snapshot.owner,'Fixture');assert.equal(f.calls.length,3);
 assert.equal(f.calls[2].init.headers.Authorization,undefined);
 assert.deepEqual(JSON.parse(f.calls[2].init.body),{p_main_user_id:uid});
 assert.equal(r.headers.get('cache-control'),'no-store');
});
test('wrong origin, writes and query parameters rejected before upstream',async()=>{
 for(const opts of [{origin:'https://evil.invalid'},{method:'POST'},{query:'?user=other'}]){const f=fixture();assert.notEqual((await f.run(opts)).status,200);assert.equal(f.calls.length,0)}
});
test('missing, wrong project, expired, old, anonymous and missing session claims denied',async()=>{
 for(const opts of [{auth:''},{claims:{iss:crm+'/auth/v1'}},{claims:{exp:now-1}},{claims:{iat:now-301}},{claims:{is_anonymous:true}},{claims:{session_id:null}}]){const f=fixture();assert.equal((await f.run(opts)).status,401);assert.equal(f.calls.length,0)}
});
test('forged JWT cannot pass actual Auth verification',async()=>{const f=fixture({authStatus:401});assert.equal((await f.run()).status,401);assert.equal(f.calls.length,1)});
test('mismatched authenticated subject blocked',async()=>{const f=fixture({user:{id:sid,email_confirmed_at:'2026-01-01'}});assert.equal((await f.run()).status,403);assert.equal(f.calls.length,1)});
test('staff, disabled owners and missing profiles rejected before CRM',async()=>{for(const p of [[{id:uid,role:'staff',enabled:true}],[{id:uid,role:'owner',enabled:false}],[]]){const f=fixture({profile:p});assert.equal((await f.run()).status,403);assert.equal(f.calls.length,2)}});
test('unlinked owner fails closed',async()=>{const f=fixture({snapshot:null});assert.equal((await f.run()).status,403)});
test('CRM failure does not disclose upstream response',async()=>{const f=fixture({snapshot:{secret:'dummy'},crmStatus:500});const r=await f.run();assert.equal(r.status,502);assert.deepEqual(await r.json(),{code:'CRM_UNAVAILABLE'})});
test('CORS preflight allows only dashboard origin',async()=>{const f=fixture();const r=await f.run({method:'OPTIONS'});assert.equal(r.status,204);assert.equal(r.headers.get('access-control-allow-origin'),origin);assert.equal(f.calls.length,0)});
test('snapshot over limit fails closed',async()=>{const f=fixture({snapshot:{owner:'Fixture',total:101,leads:Array(101).fill({})}});assert.equal((await f.run()).status,502)});
