const PRIMARY='https://buzpdyvvoiqgbeventwm.supabase.co';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function checkPrimary(url){if(new URL(url).origin!==PRIMARY||!['', '/'].includes(new URL(url).pathname)||new URL(url).search||new URL(url).hash||new URL(url).username||new URL(url).password)throw Error('PRIMARY_REQUIRED');return PRIMARY}
async function boundedJson(r,limit){
 if(!r.ok)throw Error('UPSTREAM_HTTP');
 const len=r.headers.get('content-length');if(len!==null&&(!/^\d+$/.test(len)||Number(len)>limit))throw Error('UPSTREAM_LIMIT');
 if(!r.body)throw Error('EMPTY_UPSTREAM');const rd=r.body.getReader();let size=0,parts=[];
 try{for(;;){const x=await rd.read();if(x.done)break;size+=x.value.byteLength;if(size>limit){await rd.cancel();throw Error('UPSTREAM_LIMIT')}parts.push(x.value)}}finally{rd.releaseLock()}
 const bytes=new Uint8Array(size);let off=0;for(const a of parts){bytes.set(a,off);off+=a.length}return JSON.parse(new TextDecoder().decode(bytes));
}
function claims(auth){try{const token=auth.slice(7),p=token.split('.')[1].replaceAll('-','+').replaceAll('_','/');return JSON.parse(atob(p.padEnd(Math.ceil(p.length/4)*4,'=')))}catch{return null}}
export function makePrimaryAdapters({supabaseUrl,publishableKey,serviceKey,allowedOwner=null,fetcher=fetch,clock=()=>Math.floor(Date.now()/1000)}){
 const main=checkPrimary(supabaseUrl);if(!publishableKey||!serviceKey||allowedOwner!==null&&!UUID.test(allowedOwner||''))throw Error('CONFIG_REQUIRED');
 const get=async(url,init)=>boundedJson(await fetcher(url,{...init,redirect:'error',signal:AbortSignal.timeout(10000),cache:'no-store'}),250000);
 const verifyOwner=async(auth)=>{
  try{
   const c=claims(auth),now=clock();
   if(!c||c.iss!==main+'/auth/v1'||!UUID.test(c.sub||'')||(allowedOwner!==null&&c.sub!==allowedOwner)||c.role!=='authenticated'||!UUID.test(c.session_id||'')||c.is_anonymous===true||!Number.isFinite(c.exp)||!Number.isFinite(c.iat)||c.exp<=now||c.iat>now+30||now-c.iat>300)return null;
   // JWT decode is only a prefilter; auth server verifies actual signature and profile role.
   const headers={apikey:publishableKey,Authorization:auth};const u=await get(main+'/auth/v1/user',{headers});
   if(u.id!==c.sub||u.is_anonymous===true||!u.email_confirmed_at||(u.banned_until&&Date.parse(u.banned_until)>now*1000))return null;
   const p=await get(main+'/rest/v1/profiles?select=id,role,enabled&id=eq.'+encodeURIComponent(u.id)+'&limit=2',{headers});
   return Array.isArray(p)&&p.length===1&&p[0].id===u.id&&p[0].role==='owner'&&p[0].enabled===true?p[0]:null;
  }catch{return null}
 };
 const rpc=(name,body)=>get(main+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:serviceKey,...(serviceKey.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+serviceKey}),'Content-Type':'application/json'},body:JSON.stringify(body)});
 return {verifyOwner,loadSnapshot:id=>UUID.test(id||'')&&(allowedOwner===null||id===allowedOwner)?rpc('ada_ai_v3_owner_snapshot',{p_owner:id}):null,reserveBudget:async id=>UUID.test(id||'')&&(allowedOwner===null||id===allowedOwner)&&(await rpc('ada_ai_v3_owner_reserve',{p_owner:id}))===true};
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

export function createClaudeAdapter({enabled=false,workspaceCapVerified=false,priceVerified=false,model,apiKey,fetcher=fetch}){
 // Production defaults to deterministic reports. Separate explicit activation, verified dedicated cap, pinned known model and pricing all required.
 if(!enabled||!workspaceCapVerified||!priceVerified)return {enabled:false,callClaude:()=>{throw Error('CLAUDE_DISABLED')}};
 if(!MODELS.includes(model)||typeof apiKey!=='string'||apiKey.length<20||apiKey.length>512)throw Error('CLAUDE_CONFIG');
 const headers={'x-api-key':apiKey,'anthropic-version':'2023-06-01','Content-Type':'application/json'};
 const call=async(path,body)=>boundedJson(await fetcher('https://api.anthropic.com/v1/'+path,{method:'POST',headers,body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(15000),cache:'no-store'}),16000);
 return {enabled:true,callClaude:async data=>{
  const input={model,system:SYSTEM,messages:[{role:'user',content:validateFeatures(data)}]};
  if(new TextEncoder().encode(JSON.stringify(input)).length>6500)throw Error('INPUT_LIMIT');
  // Budget reservation precedes this adapter. Token count is a second gate, no retries/tools/extended thinking.
  const count=await call('messages/count_tokens',input);
  if(!Number.isInteger(count.input_tokens)||count.input_tokens<0||count.input_tokens>8000)throw Error('TOKENS_LIMIT');
  const r=await call('messages',{...input,max_tokens:512,temperature:0});
  if(r.stop_reason!=='end_turn'||!Array.isArray(r.content)||r.content.length!==1||r.content[0].type!=='text'||typeof r.content[0].text!=='string'||r.content[0].text.length>5000)throw Error('BAD_AI');
  return JSON.parse(r.content[0].text);
 }};
}
