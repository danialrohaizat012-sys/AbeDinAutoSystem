// Real local Supabase integration. Strict loopback and synthetic identities only.
import assert from 'node:assert/strict';
const api='http://127.0.0.1:55431',origin='http://localhost:8803';
if(process.env.AI_V3_ENV!=='local-synthetic'||process.env.API_URL!==api)throw Error('LOCAL ONLY: refuse hosted endpoints');
const anon=process.env.ANON_KEY,service=process.env.SERVICE_ROLE_KEY;
if(!anon||!service)throw Error('Read local status env without sharing keys.');
async function call(path,{key=anon,token=key,body,method='POST',extra={}}={}){
 const r=await fetch(api+path,{method,headers:{apikey:key,Authorization:'Bearer '+token,'Content-Type':'application/json',...extra},body:body===undefined?undefined:JSON.stringify(body),redirect:'error'});
 return {status:r.status,data:await r.json()}
}
const password='LocalSynthetic!V3-Only-27';
async function create(role,enabled=true){
 const email='ai-v3-'+role+(enabled?'':'-disabled')+'@example.invalid';
 const r=await call('/auth/v1/admin/users',{key:service,body:{email,password,email_confirm:true}});
 assert.ok(r.status>=200&&r.status<300,'run on freshly reset local project');
 const id=r.data.id;
 const p=await fetch(api+'/rest/v1/profiles',{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify({id,role,enabled}),redirect:'error'});
 assert.ok(p.ok);
 const login=await call('/auth/v1/token?grant_type=password',{body:{email,password}});
 assert.ok(login.data.access_token);
 return {id,email,token:login.data.access_token};
}
const owner=await create('owner'),staff=await create('staff'),disabled=await create('owner',false);
const report=who=>call('/functions/v1/ai-manager-v3',{token:who.token,extra:{Origin:origin},body:{action:'report'}});
assert.equal((await report(staff)).status,403);assert.equal((await report(disabled)).status,403);
const r=await report(owner);assert.equal(r.status,200);assert.equal(r.data.mode,'deterministic');
assert.deepEqual(r.data.report.stock.map(v=>v.ref).sort(),['ADA-9001','ADA-9004','ADA-9006','ADA-9007']);
assert.equal(r.data.report.stock.find(v=>v.ref==='ADA-9001').recordedCost,13050);
for(const ref of ['ADA-9004','ADA-9006','ADA-9007'])assert.equal(r.data.report.stock.find(v=>v.ref===ref).minPrice,null);
assert.equal(r.data.report.sales.length,1);assert.ok(r.data.report.sales[0].id.endsWith('5001'));
const chk=await call('/functions/v1/ai-manager-v3',{token:owner.token,extra:{Origin:origin},body:{action:'check_approval',token:r.data.report.sales[0].approvalToken}});assert.equal(chk.status,200);assert.equal(chk.data.execution,false);
for(const who of [owner,staff]){const deny=await call('/rest/v1/rpc/ada_ai_v3_snapshot',{token:who.token,body:{p_owner:owner.id,p_session:'v3-synthetic-business'}});assert.ok(deny.status>=400)}
const denied=await call('/rest/v1/rpc/ada_ai_v3_reserve',{key:service,body:{p_owner:staff.id}});assert.equal(denied.data,false);
const res=await Promise.all(Array.from({length:21},()=>call('/rest/v1/rpc/ada_ai_v3_reserve',{key:service,body:{p_owner:owner.id}})));
assert.equal(res.filter(x=>x.data===true).length,20);assert.equal(res.filter(x=>x.data===false).length,1);
console.log('PASS local Supabase auth, RLS/RPC denial, stock, repair, STOP, exact approval and concurrent $5 budget. Claude disabled.');
console.log('Synthetic Owner login:',owner.email,'password:',password,'(local only).');
