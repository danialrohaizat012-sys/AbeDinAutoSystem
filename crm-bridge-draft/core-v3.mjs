// V3 DRAFT: owner-only workspace. Existing main Auth verification, fixed RPC allowlist, no browser secret.
const MAIN='https://buzpdyvvoiqgbeventwm.supabase.co';
const CRM='https://abqrgiebeoyzowvxeggj.supabase.co';
const ORIGIN='https://abedinauto.my';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const baseHeaders={'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','Pragma':'no-cache','Vary':'Origin','X-Content-Type-Options':'nosniff'};
function reply(status,body,origin){
 const headers={...baseHeaders};
 if(origin===ORIGIN)headers['Access-Control-Allow-Origin']=ORIGIN;
 return new Response(JSON.stringify(body),{status,headers});
}
function claims(token){
 try{const parts=token.split('.');if(parts.length!==3)return null;const b=parts[1].replace(/-/g,'+').replace(/_/g,'/');return JSON.parse(atob(b.padEnd(Math.ceil(b.length/4)*4,'=')))}catch{return null}
}
export function makeHandler({mainKey,crmServerKey,fetcher=fetch,clock=()=>Math.floor(Date.now()/1000)}){
 return async function handler(req){
  const origin=req.headers.get('Origin');
  if(origin!==ORIGIN)return reply(403,{code:'ORIGIN_DENIED'},origin);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...baseHeaders,'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Max-Age':'300'}});
  if(!['GET','POST'].includes(req.method))return reply(405,{code:'METHOD_DENIED'},origin);
  const url=new URL(req.url);
  const q=url.searchParams;
  if(req.method==='POST'&&url.search)return reply(400,{code:'QUERY_DENIED'},origin);
  if(req.method==='GET'&&url.search&&(!(q.size===2&&q.get('action')==='history'&&uuid.test(q.get('lead_id')||''))))return reply(400,{code:'QUERY_DENIED'},origin);
  if(!mainKey?.startsWith('sb_publishable_')||!crmServerKey)return reply(503,{code:'NOT_CONFIGURED'},origin);
  const auth=req.headers.get('Authorization')||'';
  if(!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth)||auth.length>8192)return reply(401,{code:'AUTH_REQUIRED'},origin);
  const token=auth.slice(7), c=claims(token), now=clock();
  // Claims are only a pre-filter, never proof of identity. Auth server verifies signature.
  if(!c||c.iss!==MAIN+'/auth/v1'||c.role!=='authenticated'||!uuid.test(c.sub||'')||!uuid.test(c.session_id||'')||!Number.isFinite(c.exp)||!Number.isFinite(c.iat)||c.exp<=now||c.iat>now+30||c.is_anonymous===true)return reply(401,{code:'INVALID_SESSION'},origin);
  if(now-c.iat>300)return reply(401,{code:'SESSION_NOT_FRESH'},origin);
  const mainHeaders={apikey:mainKey,Authorization:auth,Accept:'application/json'};
  const request=(url,init)=>fetcher(url,{...init,redirect:'error',signal:AbortSignal.timeout(8000),cache:'no-store'});
  try{
   const verified=await request(MAIN+'/auth/v1/user',{method:'GET',headers:mainHeaders});
   if(!verified.ok)return reply(401,{code:'INVALID_SESSION'},origin);
   const u=await verified.json();
   if(u.id!==c.sub||!u.email_confirmed_at||u.is_anonymous===true||(u.banned_until&&Date.parse(u.banned_until)>now*1000))return reply(403,{code:'IDENTITY_DENIED'},origin);
   const profile=await request(MAIN+'/rest/v1/profiles?select=id,role,enabled&id=eq.'+encodeURIComponent(u.id)+'&limit=2',{method:'GET',headers:mainHeaders});
   if(!profile.ok)return reply(403,{code:'PROFILE_DENIED'},origin);
   const p=await profile.json();
   if(!Array.isArray(p)||p.length!==1||p[0].id!==u.id||p[0].role!=='owner'||p[0].enabled!==true)return reply(403,{code:'OWNER_REQUIRED'},origin);
   // This key exists only in the CRM Edge Function; no main credentials forwarded to CRM.
   const crmHeaders={apikey:crmServerKey,'Content-Type':'application/json','Content-Profile':'abedin_crm','Accept-Profile':'abedin_crm'};
   if(!crmServerKey.startsWith('sb_secret_'))crmHeaders.Authorization='Bearer '+crmServerKey;
   let rpc='owner_workspace_v3',payload={p_main_user_id:u.id};
   if(req.method==='GET'&&q.has('action')){
    rpc='owner_lead_history_v3';payload.p_lead_id=q.get('lead_id');
   }else if(req.method==='POST'){
    if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('Content-Type')||''))return reply(415,{code:'CONTENT_TYPE_DENIED'},origin);
    const size=Number(req.headers.get('Content-Length')||0);
    if(!Number.isSafeInteger(size)||size<0||size>8192)return reply(413,{code:'PAYLOAD_TOO_LARGE'},origin);
    let body;try{
      const reader=req.body?.getReader();if(!reader)return reply(400,{code:'BAD_PAYLOAD'},origin);
      let total=0;const chunks=[];while(true){const {done,value}=await reader.read();if(done)break;total+=value.length;if(total>8192){await reader.cancel();return reply(413,{code:'PAYLOAD_TOO_LARGE'},origin)}chunks.push(value)}
      const bytes=new Uint8Array(total);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    }catch{return reply(400,{code:'BAD_PAYLOAD'},origin)}
    if(!body||typeof body!=='object'||Array.isArray(body))return reply(400,{code:'BAD_PAYLOAD'},origin);
    const exact=(obj,keys)=>Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
    const ver=n=>Number.isSafeInteger(n)&&n>=1&&n<=2147483647;
    if(body.action==='save_lead'){
     if(!exact(body,['action','lead_id','expected_version','payload'])||!((body.lead_id===null&&body.expected_version===null)||(uuid.test(body.lead_id||'')&&ver(body.expected_version))))return reply(400,{code:'BAD_PAYLOAD'},origin);
     const p=body.payload;
     const fields=['name','phone','car','source','assigned_to','stage','budget','due','priority','note'];
     if(!p||typeof p!=='object'||Array.isArray(p)||!exact(p,fields))return reply(400,{code:'BAD_PAYLOAD'},origin);
     if(typeof p.name!=='string'||!p.name.trim()||p.name.length>100||typeof p.phone!=='string'||!/^\+[1-9][0-9]{7,14}$/.test(p.phone)||typeof p.car!=='string'||p.car.length>100||typeof p.note!=='string'||p.note.length>500||!['TikTok','Facebook','Katalog','Agen','Walk-in','Lain-lain'].includes(p.source)||!['Lead baharu','Dihubungi','Berminat','Temujanji','Permohonan loan','Loan lulus / tunai','Booking','Jualan selesai','Tidak berjaya'].includes(p.stage)||!['Normal','Tinggi','Rendah'].includes(p.priority)||!(p.assigned_to===null||uuid.test(p.assigned_to||''))||!(p.budget===null||(typeof p.budget==='number'&&Number.isFinite(p.budget)&&p.budget>=0&&p.budget<=10000000))||!(p.due===null||(typeof p.due==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(p.due)))||(p.stage==='Tidak berjaya'&&!p.note.trim()))return reply(400,{code:'BAD_PAYLOAD'},origin);
     rpc='owner_save_lead_v3';Object.assign(payload,{p_lead_id:body.lead_id,p_expected_version:body.expected_version,p_payload:p});
    }else if(body.action==='decide'){
     if(!exact(body,['action','lead_id','expected_version','status'])||!uuid.test(body.lead_id||'')||!ver(body.expected_version)||!['approved','rejected'].includes(body.status))return reply(400,{code:'BAD_PAYLOAD'},origin);
     rpc='owner_decide_v3';Object.assign(payload,{p_lead_id:body.lead_id,p_expected_version:body.expected_version,p_status:body.status});
    }else return reply(400,{code:'ACTION_DENIED'},origin);
   }
   const result=await request(CRM+'/rest/v1/rpc/'+rpc,{method:'POST',headers:crmHeaders,body:JSON.stringify(payload)});
   if(!result.ok){
    let code;try{code=(await result.json()).code}catch{}
    if(code==='42501')return reply(403,{code:'OWNER_OR_RECORD_DENIED'},origin);
    if(['23505','40001'].includes(code))return reply(409,{code:'RECORD_CONFLICT'},origin);
    if(['22023','22P02','22007','22008','23514','23502','23503'].includes(code))return reply(400,{code:'BAD_PAYLOAD'},origin);
    return reply(502,{code:'CRM_UNAVAILABLE'},origin);
   }
   const data=await result.json();
   if(data===null)return reply(403,{code:'OWNER_NOT_LINKED'},origin);
   if(rpc==='owner_workspace_v3'){
    if(!data||typeof data.owner!=='string'||!Number.isSafeInteger(data.total)||data.total<0||!Array.isArray(data.leads)||data.leads.length>100||!Array.isArray(data.members)||data.members.length>200||!Array.isArray(data.decisions)||data.decisions.length>50)return reply(502,{code:'CRM_BAD_RESPONSE'},origin);
    return reply(200,{snapshot:data},origin);
   }
   if(rpc==='owner_lead_history_v3'){
    if(!Array.isArray(data)||data.length>30)return reply(502,{code:'CRM_BAD_RESPONSE'},origin);
    return reply(200,{history:data},origin);
   }
   if(!data||!uuid.test(data.id||''))return reply(502,{code:'CRM_BAD_RESPONSE'},origin);
   return reply(200,{saved:data},origin);
  }catch{return reply(502,{code:'UPSTREAM_UNAVAILABLE'},origin)}
 }
}
