import {analyze,applyAdvice,approvalFingerprint} from './core.mjs';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const encoder=new TextEncoder(),decoder=new TextDecoder();
const enc=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const dec=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/').padEnd(Math.ceil(s.length/4)*4,'=')),x=>x.charCodeAt(0));
const ttl=15*60*1000;
async function readBody(req,limit=2048){
 const raw=req.headers.get('content-length');
 if(raw!==null&&(!/^\d+$/.test(raw)||Number(raw)>limit))throw Error('BODY_LIMIT');
 if(!req.body)return '';
 const reader=req.body.getReader();let size=0,chunks=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw Error('BODY_LIMIT')}chunks.push(value)}}finally{reader.releaseLock()}
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}return decoder.decode(bytes);
}
async function tokenKey(secret){if(typeof secret!=='string'||encoder.encode(secret).length<32)throw Error('SECRET_REQUIRED');return crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])}
async function seal(secret,data){const body=enc(encoder.encode(JSON.stringify(data)));const sig=await crypto.subtle.sign('HMAC',await tokenKey(secret),encoder.encode(body));return body+'.'+enc(new Uint8Array(sig))}
async function unseal(secret,token){
 if(typeof token!=='string'||token.length>1500||!/^[-_A-Za-z0-9]+\.[-_A-Za-z0-9]+$/.test(token))throw Error('TOKEN');
 const [body,sig]=token.split('.');if(!await crypto.subtle.verify('HMAC',await tokenKey(secret),dec(sig),encoder.encode(body)))throw Error('TOKEN');return JSON.parse(decoder.decode(dec(body)));
}
function target(l){return {id:l.id,version:l.version,action:l.action,stock:l.matches.map(v=>[v.id,v.price]).sort((a,b)=>a[0].localeCompare(b[0]))}}
export function makeHandler({verifyOwner,loadSnapshot,reserveBudget,callClaude,enabled=false,origin,approvalSecret,clock=()=>new Date().toISOString()}){
 return async req=>{
  const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin','X-Content-Type-Options':'nosniff'};
  const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers});
  if(!origin||req.headers.get('Origin')!==origin)return reply(403,{code:'ORIGIN_DENIED'});headers['Access-Control-Allow-Origin']=origin;
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, content-type, apikey'}});
  if(req.method!=='POST'||new URL(req.url).search)return reply(405,{code:'READ_ONLY'});
  const auth=req.headers.get('Authorization')||'';
  if(auth.length>8192||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth))return reply(401,{code:'AUTH_REQUIRED'});
  let payload;try{const b=await readBody(req);if(!b)payload={action:'report'};else{if(!(req.headers.get('Content-Type')||'').toLowerCase().startsWith('application/json'))return reply(415,{code:'TYPE_DENIED'});payload=JSON.parse(b)}}catch{return reply(400,{code:'BODY_DENIED'})}
  if(!payload||typeof payload!=='object'||Array.isArray(payload)||!['report','check_approval'].includes(payload.action))return reply(400,{code:'ACTION_DENIED'});
  if(payload.action==='report'&&Object.keys(payload).length!==1||payload.action==='check_approval'&&(Object.keys(payload).sort().join(',')!=='action,token'||typeof payload.token!=='string'||payload.token.length>1500))return reply(400,{code:'BODY_DENIED'});
  try{
   const owner=await verifyOwner(auth);if(!owner||!UUID.test(owner.id||'')||owner.enabled!==true||owner.role!=='owner')return reply(403,{code:'OWNER_REQUIRED'});
   const at=clock(),snapshot=await loadSnapshot(owner.id);if(!snapshot)return reply(403,{code:'OWNER_LINK_REQUIRED'});const report=analyze(snapshot,at);
   if(payload.action==='check_approval'){
    let a;try{a=await unseal(approvalSecret,payload.token)}catch{return reply(403,{code:'APPROVAL_INVALID'})}
    const lag=Date.parse(at)-Date.parse(a.at);
    if(a.owner!==owner.id||!Number.isFinite(lag)||lag<0||lag>ttl)return reply(409,{code:'APPROVAL_STALE'});
    const candidate=report.sales.find(l=>l.id===a.target.id);
    if(!candidate||candidate.version!==a.target.version||JSON.stringify(candidate.matches.map(v=>[v.id,v.price]).sort((a,b)=>a[0].localeCompare(b[0])))!==JSON.stringify(a.target.stock))return reply(409,{code:'APPROVAL_STALE'});
    // Still only validates exact draft; no persistence, assignment, sending or CRM writes.
    const fp=await approvalFingerprint({at:a.at,lead:{...candidate,action:a.target.action},ownerId:owner.id});
    if(fp!==a.fingerprint)return reply(409,{code:'APPROVAL_STALE'});
    return reply(200,{checked:true,execution:false,fingerprint:fp,leadId:candidate.id,version:candidate.version});
   }
   let advice=[],mode='deterministic',warning=null,out;
   if(enabled&&report.stock.length+report.sales.length){
    try{if(await reserveBudget(owner.id)){advice=await callClaude(report.promptData);out=applyAdvice(report,advice);mode='claude'}else warning='Had pilot tercapai; cadangan asas sahaja.'}catch{warning='Claude gagal; cadangan asas sahaja.'}
   }
   out??=applyAdvice(report,[]);
   out.warning+=' · Calon lead dari nombor bisnes 6925; semak sejarah dan status staf sebelum tindakan.';
   for(const l of out.sales){
    const fingerprint=await approvalFingerprint({at,lead:l,ownerId:owner.id});
    l.approvalToken=await seal(approvalSecret,{owner:owner.id,at,target:target(l),fingerprint});
   }
   return reply(200,{mode,warning,report:out});
  }catch{return reply(502,{code:'READ_UNAVAILABLE'})}
 };
}
