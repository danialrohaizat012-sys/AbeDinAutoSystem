// V4 server-to-server source gateway; no source database login or source key in CRM.
const MAIN='https://buzpdyvvoiqgbeventwm.supabase.co';
const PATH='/functions/v1/crm-v4-source-reader';
const uuid=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const enc=new TextEncoder();
const secretOk=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const bytes=s=>Uint8Array.from(s.match(/../g),x=>parseInt(x,16));
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const signed=(timestamp,auth)=>enc.encode('GET\n'+PATH+'\n'+timestamp+'\n'+auth);
const hmac=secret=>crypto.subtle.importKey('raw',bytes(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
const response=(status,body)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const authOk=a=>typeof a==='string'&&a.length<=8192&&/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(a);
function parseClaims(auth){try{const b=auth.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');return JSON.parse(atob(b.padEnd(Math.ceil(b.length/4)*4,'=')))}catch{return null}}
export function makeSourceClient({secret,mainKey,fetcher=fetch,clock=()=>Math.floor(Date.now()/1000)}){
 if(!secretOk(secret)||!mainKey?.startsWith('sb_publishable_'))throw Error('Source gateway not configured');
 return async({authorization})=>{
  if(!authOk(authorization))throw Error('Invalid source session');
  const ts=String(clock()),sig=hex(await crypto.subtle.sign('HMAC',await hmac(secret),signed(ts,authorization)));
  const r=await fetcher(MAIN+PATH,{method:'GET',headers:{apikey:mainKey,Authorization:authorization,'X-CRM-Timestamp':ts,'X-CRM-Signature':sig},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(25000)});
  if(!r.ok)throw Error('Source gateway unavailable');
  const data=await r.json();if(data?.snapshot?.complete!==true)throw Object.assign(Error('Incomplete source'),{code:'SOURCE_INCOMPLETE'});
  return data.snapshot;
 };
}
export function makeSourceGateway({secret,mainKey,sourceServerKey,fetcher=fetch,clock=()=>Math.floor(Date.now()/1000)}){
 return async req=>{
  if(!secretOk(secret)||!mainKey?.startsWith('sb_publishable_')||!sourceServerKey)return response(503,{code:'NOT_CONFIGURED'});
  if(req.headers.has('Origin')||req.method!=='GET'||![PATH,'/crm-v4-source-reader'].includes(new URL(req.url).pathname)||new URL(req.url).search)return response(403,{code:'REQUEST_DENIED'});
  const auth=req.headers.get('Authorization'),ts=req.headers.get('X-CRM-Timestamp')||'',sig=req.headers.get('X-CRM-Signature')||'',now=clock();
  if(!authOk(auth)||!/^\d{10}$/.test(ts)||Math.abs(now-Number(ts))>60||!/^[0-9a-f]{64}$/.test(sig))return response(401,{code:'GATEWAY_DENIED'});
  try{
   if(!await crypto.subtle.verify('HMAC',await hmac(secret),bytes(sig),signed(ts,auth)))return response(401,{code:'GATEWAY_DENIED'});
   const c=parseClaims(auth);
   if(!c||c.iss!==MAIN+'/auth/v1'||c.role!=='authenticated'||!uuid(c.sub)||!uuid(c.session_id)||c.is_anonymous===true||!Number.isFinite(c.iat)||!Number.isFinite(c.exp)||c.iat>now+30||now-c.iat>300||c.exp<=now)return response(401,{code:'INVALID_SESSION'});
   const headers={apikey:mainKey,Authorization:auth,Accept:'application/json'};
   const read=path=>fetcher(MAIN+path,{method:'GET',headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000)});
   const userRes=await read('/auth/v1/user');if(!userRes.ok)return response(401,{code:'INVALID_SESSION'});
   const u=await userRes.json();
   if(u.id!==c.sub||!u.email_confirmed_at||u.is_anonymous===true||(u.banned_until&&Date.parse(u.banned_until)>now*1000))return response(403,{code:'IDENTITY_DENIED'});
   const profRes=await read('/rest/v1/profiles?select=id,role,enabled&id=eq.'+encodeURIComponent(u.id)+'&limit=2');
   if(!profRes.ok)return response(403,{code:'OWNER_REQUIRED'});
   const p=await profRes.json();
   if(!Array.isArray(p)||p.length!==1||p[0].id!==u.id||p[0].role!=='owner'||p[0].enabled!==true)return response(403,{code:'OWNER_REQUIRED'});
   // Service credential stays within source Edge Function. Fixed SQL RPC executes as NOLOGIN reader, with RLS enabled.
   const rpcHeaders={apikey:sourceServerKey,'Content-Type':'application/json','Content-Profile':'public','Accept-Profile':'public'};
   if(!sourceServerKey.startsWith('sb_secret_'))rpcHeaders.Authorization='Bearer '+sourceServerKey;
   const rpc=await fetcher(MAIN+'/rest/v1/rpc/crm_v4_source_snapshot',{method:'POST',headers:rpcHeaders,body:'{}',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(20000)});
   if(!rpc.ok)return response(502,{code:'SOURCE_UNAVAILABLE'});
   const snapshot=await rpc.json();if(snapshot?.complete!==true)return response(409,{code:'SOURCE_INCOMPLETE'});
   return response(200,{snapshot});
  }catch{return response(502,{code:'SOURCE_UNAVAILABLE'})}
 };
}
