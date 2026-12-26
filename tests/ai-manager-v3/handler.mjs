import {analyze,applyAdvice} from './core.mjs';
// Dependency injection avoids touching production during tests. No endpoint performs writes or sends messages.
export function makeHandler({verifyOwner,loadSnapshot,reserveBudget,callClaude,enabled=false,origin,clock=()=>new Date().toISOString()}){
 return async req=>{
 const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin','X-Content-Type-Options':'nosniff'};
 const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers});
 if(!origin||req.headers.get('Origin')!==origin)return reply(403,{code:'ORIGIN_DENIED'});
 headers['Access-Control-Allow-Origin']=origin;
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, content-type, apikey'}});
 if(req.method!=='POST'||new URL(req.url).search)return reply(405,{code:'READ_ONLY'});
 const auth=req.headers.get('Authorization')||'';
 if(!/^Bearer [A-Za-z0-9_.-]{10,8192}$/.test(auth))return reply(401,{code:'AUTH_REQUIRED'});
 try{
 const owner=await verifyOwner(auth);
 if(!owner||owner.enabled!==true||owner.role!=='owner')return reply(403,{code:'OWNER_REQUIRED'});
 // No custom query or prompt body accepted.
 const body=await req.text();if(body!==''&&body!=='{}')return reply(400,{code:'BODY_DENIED'});
 const at=clock(),report=analyze(await loadSnapshot(owner.id),at);
 let advice=[],mode='deterministic',warning=null;
 if(enabled&&report.stock.length+report.sales.length){
  if(await reserveBudget(owner.id)){
   try{advice=await callClaude(report.promptData);const out=applyAdvice(report,advice);return reply(200,{mode:'claude',report:out})}
   catch{warning='Claude gagal; cadangan asas sahaja.'}
  }else warning='Had pilot tercapai; cadangan asas sahaja.';
 }
 return reply(200,{mode,warning,report:applyAdvice(report,[])});
 }catch{return reply(502,{code:'READ_UNAVAILABLE'})}
 };
}
