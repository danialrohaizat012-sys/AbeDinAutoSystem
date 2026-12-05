// Read-only pilot. No token minting, password forwarding, arbitrary query or browser secret.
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
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...baseHeaders,'Access-Control-Allow-Origin':ORIGIN,'Access-Control-Allow-Methods':'GET, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey','Access-Control-Max-Age':'300'}});
  if(req.method!=='GET')return reply(405,{code:'READ_ONLY'},origin);
  if(new URL(req.url).search)return reply(400,{code:'QUERY_DENIED'},origin);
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
   const result=await request(CRM+'/rest/v1/rpc/owner_pilot_snapshot',{method:'POST',headers:crmHeaders,body:JSON.stringify({p_main_user_id:u.id})});
   if(!result.ok)return reply(502,{code:'CRM_UNAVAILABLE'},origin);
   const data=await result.json();
   if(data===null)return reply(403,{code:'OWNER_NOT_LINKED'},origin);
   if(!data||typeof data.owner!=='string'||!Number.isInteger(data.total)||!Array.isArray(data.leads)||data.leads.length>100)return reply(502,{code:'CRM_BAD_RESPONSE'},origin);
   return reply(200,{snapshot:data},origin);
  }catch{return reply(502,{code:'UPSTREAM_UNAVAILABLE'},origin)}
 }
}
