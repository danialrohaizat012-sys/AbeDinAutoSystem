// Staging-only adapter. No path to a hosted Supabase project or real Anthropic network.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOCAL=['localhost','127.0.0.1','kong','host.docker.internal'];
function localBase(raw){
 const u=new URL(raw);if(!LOCAL.includes(u.hostname)||u.protocol!=='http:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('LOCAL_SUPABASE_REQUIRED');return u.origin;
}
const MODELS=['claude-haiku-5-5','claude-sonnet-5-5'];
const SYSTEM='Return a JSON array. Each item has exactly ref and action. S refs: review_price, confirm_readiness, prioritize_sale or review_costs. L refs: review_history, confirm_inventory, check_interest or ask_staff. Do not invent facts, send messages, use tools or include extra properties.';
export function validateFeatures(data){
 if(!data||Object.keys(data).sort().join(',')!=='sales,stock'||!Array.isArray(data.stock)||data.stock.length>5||!Array.isArray(data.sales)||data.sales.length>10)throw Error('FEATURE_SHAPE');
 const exact=(v,k)=>v&&Object.keys(v).sort().join(',')===k;
 const validAge=x=>Number.isInteger(x)&&x>=0&&x<=50000;
 data.stock.forEach((x,i)=>{if(!exact(x,'days,listed,margin_band,ref')||x.ref!=='S'+i||!validAge(x.days)||typeof x.listed!=='boolean'||!['unknown','below','at_or_above'].includes(x.margin_band))throw Error('FEATURE_STOCK')});
 data.sales.forEach((x,i)=>{if(!exact(x,'assigned,days,matching_stock,ref,stage,temperature')||x.ref!=='L'+i||!validAge(x.days)||x.days>30||typeof x.assigned!=='boolean'||!Number.isInteger(x.matching_stock)||x.matching_stock<0||x.matching_stock>2||!['nego','dokumen','berminat','baru'].includes(x.stage)||!['panas','suam','sejuk','unknown'].includes(x.temperature))throw Error('FEATURE_LEAD')});
 const payload=JSON.stringify(data);if(new TextEncoder().encode(payload).length>5000)throw Error('FEATURE_LIMIT');return payload;
}
export function createClaudeContract({model,fetcher,apiKey='mock-only-key'}){
 if(!MODELS.includes(model)||typeof fetcher!=='function'||apiKey!=='mock-only-key')throw Error('MOCK_MODEL_ONLY');
 return async data=>{
  const body=JSON.stringify({model,max_tokens:512,temperature:0,system:SYSTEM,messages:[{role:'user',content:validateFeatures(data)}]});
  if(new TextEncoder().encode(body).length>6500)throw Error('REQUEST_LIMIT');
  // injected fetcher is mandatory and must be an offline mock; never called by local edge entry
  const r=await fetcher('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'Content-Type':'application/json','x-api-key':apiKey,'anthropic-version':'2023-06-01'},body,redirect:'error'});
  if(!r.ok)throw Error('AI_HTTP');
  const text=await r.text();if(new TextEncoder().encode(text).length>12000)throw Error('AI_LIMIT');
  const j=JSON.parse(text);if(j.stop_reason!=='end_turn'||!Array.isArray(j.content)||j.content.length!==1||j.content[0].type!=='text'||typeof j.content[0].text!=='string'||j.content[0].text.length>5000)throw Error('AI_RESPONSE');
  return JSON.parse(j.content[0].text);
 };
}
export function makeLocalAdapters({supabaseUrl,publishableKey,serviceKey,session,fetcher=fetch}){
 const main=localBase(supabaseUrl);if(!publishableKey||!serviceKey||!session||session!=='v3-synthetic-business')throw Error('LOCAL_CONFIG');
 const get=async(url,init)=>{const r=await fetcher(url,{...init,redirect:'error',signal:AbortSignal.timeout(8000),cache:'no-store'});if(!r.ok)throw Error('UPSTREAM');const text=await r.text();if(text.length>250000)throw Error('UPSTREAM_LIMIT');return JSON.parse(text)};
 const verifyOwner=async(auth)=>{
   try{
    const headers={apikey:publishableKey,Authorization:auth};
    const u=await get(main+'/auth/v1/user',{headers});
    if(!UUID.test(u.id||'')||u.is_anonymous===true||!u.email_confirmed_at||(u.banned_until&&Date.parse(u.banned_until)>Date.now()))return null;
    const p=await get(main+'/rest/v1/profiles?select=id,role,enabled&id=eq.'+encodeURIComponent(u.id)+'&limit=2',{headers});
    return Array.isArray(p)&&p.length===1&&p[0].id===u.id&&p[0].role==='owner'&&p[0].enabled===true?p[0]:null;
   }catch{return null}
 };
 const rpc=(name,body)=>get(main+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:serviceKey,...(serviceKey.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+serviceKey}),'Content-Type':'application/json'},body:JSON.stringify(body)});
 return {verifyOwner,loadSnapshot:id=>rpc('ada_ai_v3_snapshot',{p_owner:id,p_session:session}),reserveBudget:async id=>(await rpc('ada_ai_v3_reserve',{p_owner:id}))===true};
}
