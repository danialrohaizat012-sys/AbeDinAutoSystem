// V4 DRAFT. All IO injected. Never expose source/CRM keys or customer rows to preview clients.
import {buildSyncPlan} from './planner.mjs';
const MAIN='https://buzpdyvvoiqgbeventwm.supabase.co',ORIGIN='https://abedinauto.my';
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const digestOk=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const out=(status,data,origin)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin',...(origin===ORIGIN?{'Access-Control-Allow-Origin':ORIGIN}:{})}});
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
async function hash(value){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(canonical(value))));return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('')}
export async function readOnlySource(db){
 // db must implement a server-only read-only transaction, fixed SQL, no interpolated user parameters.
 return db.readOnly(async tx=>{
  const rows=await tx.query(SOURCE_SQL);
  if(!Array.isArray(rows)||rows.length!==1||rows[0].snapshot?.complete!==true)throw Object.assign(Error('SOURCE_INCOMPLETE'),{code:'SOURCE_INCOMPLETE'});
  return rows[0].snapshot;
 });
}
const SOURCE_SQL="-- Fixed SELECT only. Run with a dedicated source read-only role, in one read-only transaction.\n-- No service key, no public RPC, no source mutation. Role/connection not provisioned by this draft.\nwith sizes as (\n select (select count(*) from public.tiktok_leads) t,(select count(*) from public.catalogue_direct_inquiries) c,\n (select count(*) from public.agent_leads) a,(select count(*) from public.vehicles) v,\n (select count(*) from public.sales) s,(select count(*) from public.tiktok_lead_followups) f,\n (select count(*) from public.tiktok_sale_links) l\n)\nselect case when t+c+a>5000 or v>1000 or s>5000 or f>10000 or l>5000 then jsonb_build_object('complete',false) else jsonb_build_object(\n 'complete',true,\n 'tiktok',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,name,phone,status,assigned_to,created_at from public.tiktok_leads) x),'[]'::jsonb),\n 'catalogue',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,customer_name,customer_phone,vehicle_id,status,consent_confirmed,created_at from public.catalogue_direct_inquiries) x),'[]'::jsonb),\n 'agents',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,customer_name,customer_phone,vehicle_id,status,consent_confirmed,created_at,agent_id,linked_sale_id from public.agent_leads) x),'[]'::jsonb),\n 'vehicles',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,make,model,model_year,asking_price,promo_price,status,catalogue_status,withdrawn_at,is_published from public.vehicles) x),'[]'::jsonb),\n 'sales',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,vehicle_id,customer_id,status,sold_at from public.sales where id in(select sale_id from public.tiktok_sale_links union select linked_sale_id from public.agent_leads where linked_sale_id is not null)) x),'[]'::jsonb),\n 'customers',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,phone from public.customers where id in(select customer_id from public.sales where id in(select sale_id from public.tiktok_sale_links union select linked_sale_id from public.agent_leads where linked_sale_id is not null))) x),'[]'::jsonb),\n 'followups',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select distinct on (lead_id) id,lead_id,created_at,next_followup_at from public.tiktok_lead_followups order by lead_id,created_at desc,id desc) x),'[]'::jsonb),\n 'saleLinks',coalesce((select jsonb_agg(to_jsonb(x) order by x.sale_id) from (select sale_id,lead_id,confirmed_at from public.tiktok_sale_links) x),'[]'::jsonb)\n ) end as snapshot from sizes;\n";
export function makeSyncHandler({mainKey,readSource,rpc,fetcher=fetch,clock=()=>Math.floor(Date.now()/1000),newId=()=>crypto.randomUUID()}){
 return async req=>{
  const origin=req.headers.get('Origin');
  if(origin!==ORIGIN)return out(403,{code:'ORIGIN_DENIED'},origin);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type','Cache-Control':'no-store','Vary':'Origin'}});
  if(req.method!=='POST'||new URL(req.url).search)return out(405,{code:'METHOD_DENIED'},origin);
  if(!mainKey?.startsWith('sb_publishable_')||typeof readSource!=='function'||typeof rpc!=='function')return out(503,{code:'NOT_CONFIGURED'},origin);
  const auth=req.headers.get('Authorization')||'';
  if(auth.length>8192||!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(auth))return out(401,{code:'AUTH_REQUIRED'},origin);
  let c;try{const b=auth.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');c=JSON.parse(atob(b.padEnd(Math.ceil(b.length/4)*4,'=')))}catch{return out(401,{code:'INVALID_SESSION'},origin)}
  const now=clock();
  if(c.iss!==MAIN+'/auth/v1'||!uuid(c.sub)||!uuid(c.session_id)||c.role!=='authenticated'||c.is_anonymous===true||!Number.isFinite(c.exp)||!Number.isFinite(c.iat)||c.exp<=now||c.iat>now+30||now-c.iat>300)return out(401,{code:'INVALID_SESSION'},origin);
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('Content-Type')||''))return out(415,{code:'CONTENT_TYPE_DENIED'},origin);
  let body;try{
   const r=req.body?.getReader();if(!r)throw Error();const bytes=[];let n=0;
   while(true){const {done,value}=await r.read();if(done)break;n+=value.length;if(n>2048){await r.cancel();return out(413,{code:'TOO_LARGE'},origin)}bytes.push(value)}
   const b=new Uint8Array(n);let i=0;for(const chunk of bytes){b.set(chunk,i);i+=chunk.length}
   body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));
  }catch{return out(400,{code:'BAD_REQUEST'},origin)}
  const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
  if(!(exact(body,['action'])&&['preview','stock'].includes(body.action))&&!(exact(body,['action','query','after'])&&body.action==='browse'&&typeof body.query==='string'&&body.query.length<=100&&(body.after===null||uuid(body.after)))&&!(exact(body,['action','run_id','digest'])&&body.action==='confirm'&&uuid(body.run_id)&&digestOk(body.digest))&&!(exact(body,['action','run_id'])&&body.action==='status'&&uuid(body.run_id)))return out(400,{code:'BAD_REQUEST'},origin);
  try{
   const headers={apikey:mainKey,Authorization:auth,Accept:'application/json'};
   const read=path=>fetcher(MAIN+path,{method:'GET',headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000)});
   const r=await read('/auth/v1/user');if(!r.ok)return out(401,{code:'INVALID_SESSION'},origin);
   const user=await r.json();if(user.id!==c.sub||!user.email_confirmed_at||user.is_anonymous===true||(user.banned_until&&Date.parse(user.banned_until)>now*1000))return out(403,{code:'IDENTITY_DENIED'},origin);
   const pr=await read('/rest/v1/profiles?select=id,role,enabled&id=eq.'+encodeURIComponent(user.id)+'&limit=2');
   if(!pr.ok)return out(403,{code:'OWNER_REQUIRED'},origin);
   const profiles=await pr.json();if(!Array.isArray(profiles)||profiles.length!==1||profiles[0].id!==user.id||profiles[0].role!=='owner'||profiles[0].enabled!==true)return out(403,{code:'OWNER_REQUIRED'},origin);
   const id=user.id;
   if(body.action==='browse'||body.action==='stock'){
    const result=body.action==='browse'?await rpc('owner_sync_browse_v4',{p_main_user_id:id,p_query:body.query,p_after:body.after}):await rpc('owner_sync_stock_v4',{p_main_user_id:id});
    if(!result)return out(403,{code:'OWNER_NOT_LINKED'},origin);
    return out(200,{result},origin);
   }
   const state=await rpc('owner_sync_state_v4',{p_main_user_id:id});if(!state)return out(403,{code:'OWNER_NOT_LINKED'},origin);
   if(body.action==='status'){const result=await rpc('owner_sync_status_v4',{p_main_user_id:id,p_run_id:body.run_id});return out(200,{result:result||null},origin)}
   // Confirmation replay is checked before reading source again; DB enforces owner/run/digest.
   if(body.action==='confirm'){
    const result=await rpc('owner_sync_status_v4',{p_main_user_id:id,p_run_id:body.run_id});if(result)return out(200,{result},origin);
   }
   const snapshot=await readSource({authorization:auth});if(snapshot?.complete!==true)return out(409,{code:'SOURCE_INCOMPLETE'},origin);
   const plan=buildSyncPlan({...snapshot,crmLeads:state.crmLeads,sourceRefs:state.sourceRefs,staffLinks:state.staffLinks,staffDirectory:state.staffDirectory||[]});
   // Not-interested / won evidence retained but excluded from new actionable lead import pending review.
   const held=plan.create.filter(g=>g.source_refs.some(x=>['not_interested','won'].includes(x.source_status)));
   plan.create=plan.create.filter(g=>!held.includes(g));
   plan.counts.new_leads=plan.create.length;plan.counts.held_contacts=held.length;
   plan.counts.crm_assigned=plan.create.filter(g=>g.payload.assigned_to).length;
   plan.counts.source_staff_only=plan.create.filter(g=>!g.payload.assigned_to&&g.source_refs.some(r=>(state.staffDirectory||[]).some(d=>d.main_user_id===r.source_staff_id))).length;
   const revision=state.revision;
   if(typeof revision!=='string'||!/^[0-9a-f]{32}$/.test(revision))throw Error('Invalid revision');
   const digest=await hash({id,revision,snapshot,plan});
   if(body.action==='preview'){
    const reasons={};for(const r of plan.review)reasons[r.code]=(reasons[r.code]||0)+1;
    return out(200,{preview:{run_id:newId(),digest,counts:plan.counts,reasons,source_counts:{TikTok:snapshot.tiktok.length,Katalog:snapshot.catalogue.length,Agen:snapshot.agents.length},read_only:true,import_enabled:true}},origin);
   }
   if(body.digest!==digest)return out(409,{code:'PREVIEW_CHANGED'},origin);
   // All data recomputed server-side; client can supply no plan, phone, SQL or table.
   const result=await rpc('owner_sync_import_v4',{p_main_user_id:id,p_run_id:body.run_id,p_digest:digest,p_revision:revision,p_plan:{create:plan.create,attach:plan.attach,stock:plan.stock}});
   if(!result)throw Error('No result');
   return out(200,{result},origin);
  }catch(e){const code=['40001','23505'].includes(e?.code)?'PREVIEW_CHANGED':e?.code==='SOURCE_INCOMPLETE'?'SOURCE_INCOMPLETE':'SYNC_UNAVAILABLE';return out(code==='SYNC_UNAVAILABLE'?502:409,{code},origin)}
 };
}
