// Runs the Edge Function against a fake Meta + Supabase to check access, saving and alerts.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,copyFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const dir=mkdtempSync(join(tmpdir(),'ads-fn-'));
copyFileSync('supabase/functions/ada-meta-ads-read/smart.js',join(dir,'smart.js'));
writeFileSync(join(dir,'package.json'),'{"type":"module"}');
writeFileSync(join(dir,'index.js'),readFileSync('supabase/functions/ada-meta-ads-read/index.ts','utf8').replace('class BridgeError extends Error { code; constructor','class BridgeError extends Error { constructor'));
let handler;
globalThis.Deno={env:{get:k=>({SUPABASE_URL:'https://sb.test',SUPABASE_ANON_KEY:'anon',SUPABASE_SERVICE_ROLE_KEY:'svc',META_ACCESS_TOKEN:'meta'})[k]},serve:f=>{handler=f}};
await import(pathToFileURL(join(dir,'index.js')));

const denied=new Set(),writes=[],sent=[],metaMethods=new Set();let stored=[],seen=[];
globalThis.fetch=async(input,init={})=>{
 const u=new URL(input),ok=j=>new Response(JSON.stringify(j),{status:200});
 if(u.host==='graph.facebook.com'){
  metaMethods.add(init.method||'GET');
  const id=u.pathname.split('/')[2].replace('act_','');
  if(denied.has(id))return new Response(JSON.stringify({error:{code:200}}),{status:403});
  if(!u.pathname.endsWith('/insights'))return ok({account_id:id,currency:'MYR',timezone_offset_hours_utc:8});
  const range=JSON.parse(u.searchParams.get('time_range'));
  const current=Date.parse(range.until)>Date.now()-3*86400000;
  if(u.searchParams.get('time_increment')==='1')return ok({data:[{account_id:id,account_currency:'MYR',date_start:range.until,spend:'30',impressions:'1000',actions:[{action_type:'link_click',value:'7'}]}]});
  const row={account_id:id,account_currency:'MYR',spend:current?'200':'100',actions:[{action_type:'onsite_conversion.messaging_conversation_started_7d',value:'10'}]};
  if(u.searchParams.get('level')==='campaign')Object.assign(row,{campaign_id:'c'+id,campaign_name:'K '+id,objective:'OUTCOME_ENGAGEMENT'});
  return ok({data:[row]});
 }
 const p=u.pathname;
 if(p==='/auth/v1/user')return init.headers.Authorization==='Bearer owner'?ok({id:'u1'}):new Response('{}',{status:401});
 if(p==='/rest/v1/profiles')return ok([{role:'owner',enabled:true}]);
 if(p==='/rest/v1/rpc/ada_ads_cron_ok')return ok(JSON.parse(init.body).p_token==='right');
 if(p==='/rest/v1/rpc/notif_owners'){sent.push(JSON.parse(init.body));return new Response(null,{status:204})}
 if(p==='/rest/v1/app_notifications')return ok(seen);
 if(p==='/rest/v1/ada_facebook_ads_snapshots'){
  if(init.method==='POST'){writes.push(JSON.parse(init.body));return new Response('',{status:201})}
  return ok(stored);
 }
 throw Error('unexpected '+p);
};
const call=async(body,headers={})=>{const r=await handler(new Request('https://fn.test',{method:'POST',headers:{Authorization:'Bearer owner',...headers},body:JSON.stringify(body)}));return {status:r.status,j:await r.json()}};
const reset=()=>{denied.clear();writes.length=0;sent.length=0;stored=[];seen=[]};

test('wrong cron token is rejected',async()=>{reset();const r=await call({},{'x-auto-token':'nope'});assert.equal(r.status,401);assert.equal(writes.length,0)});
test('anonymous caller is rejected',async()=>{reset();const r=await call({action:'sync',period:'today'},{Authorization:'Bearer anon'});assert.equal(r.status,401)});
test('sync stores previous campaign figures',async()=>{reset();const r=await call({action:'sync',period:'last_7_days'});assert.equal(r.j.saved,true);assert.equal(writes[0].campaigns[0].prev_cost,100)});
test('a failed account without earlier figures is stored blank, not zero',async()=>{reset();denied.add('120031142079794');const r=await call({action:'sync',period:'last_7_days'});assert.equal(r.j.saved,true);assert.equal(writes[0].accounts[1].cost,null);assert.match(writes[0].source,/1\/2 akaun/)});
test('earlier figures are never overwritten by a failed account',async()=>{reset();denied.add('120031142079794');stored=[{accounts:[{profile:'Abe Din',cost:5}]}];const r=await call({action:'sync',period:'last_7_days'});assert.equal(r.j.saved,false);assert.equal(writes.length,0)});
test('dry run neither writes nor notifies',async()=>{reset();const r=await call({dry_run:true},{'x-auto-token':'right'});assert.equal(writes.length+sent.length,0);assert.ok(r.j.alerts>0)});
test('daily run saves all periods and notifies once',async()=>{reset();let r=await call({},{'x-auto-token':'right'});assert.equal(writes.length,5);assert.equal(sent.length,1);assert.equal(r.j.notify,'SENT');seen=[{id:1}];r=await call({},{'x-auto-token':'right'});assert.equal(r.j.notify,'ALREADY_SENT');assert.equal(sent.length,1)});
test('daily run reports a broken token',async()=>{reset();['1467167280235999','120031142079794'].forEach(i=>denied.add(i));await call({},{'x-auto-token':'right'});assert.equal(writes.length,0);assert.match(sent[0].p_ref,/^ads-fail-/)});
test('only the two connected accounts are used',async()=>{reset();const r=await call({action:'check'});assert.deepEqual(r.j.access.map(a=>a.name),['Mohd Asri Ab Rahim','Abe Din'])});
test('Meta is only ever read',()=>assert.deepEqual([...metaMethods],['GET']));
test('hourly refresh saves today with a 7-day list and sends nothing',async()=>{reset();const r=await call({refresh:'today'},{'x-auto-token':'right'});assert.equal(r.j.saved,true);assert.equal(writes.length,1);assert.equal(sent.length,0);const d=writes[0].daily;assert.equal(d.length,7);assert.deepEqual([d[6].spend,d[6].clicks,d[6].chats,d[6].impressions],[60,14,null,2000]);assert.equal(d[0].spend,null)});
test('a partial day list is never stored',async()=>{reset();denied.add('120031142079794');await call({refresh:'today'},{'x-auto-token':'right'});assert.equal('daily' in writes[0],false)});
