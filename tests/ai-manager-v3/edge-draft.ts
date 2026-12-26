// DRAFT ONLY: copy into a separate Edge Function after approved staging tests. No automatic deploy.
import {makeHandler} from './handler.mjs';
const MAIN='https://buzpdyvvoiqgbeventwm.supabase.co';
const env=(k:string)=>Deno.env.get(k)||'';
const pub=env('SUPABASE_ANON_KEY'),service=env('SUPABASE_SERVICE_ROLE_KEY'),session=env('AI_V3_BUSINESS_SESSION');
const api=env('AI_V3_ANTHROPIC_API_KEY'),model=env('AI_V3_MODEL');
// Default OFF. Set AI_V3_PRICE_VERIFIED only after confirming model current input <=$10/MTok and output <=$50/MTok.
const enabled=env('AI_V3_PILOT_ENABLED')==='true'&&env('AI_V3_PRICE_VERIFIED')==='true'&&!!api&&/^claude-(haiku|sonnet)-[a-z0-9-]+$/.test(model);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function get(url:string,init:RequestInit){const r=await fetch(url,{...init,redirect:'error',signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('UPSTREAM');return r.json()}
async function verifyOwner(auth:string){
 if(!pub||!service||!session)return null;
 try{const headers={apikey:pub,Authorization:auth};const u=await get(MAIN+'/auth/v1/user',{headers});
 if(!uuid.test(u.id||'')||u.is_anonymous||!u.email_confirmed_at||(u.banned_until&&Date.parse(u.banned_until)>Date.now()))return null;
 const p=await get(MAIN+'/rest/v1/profiles?select=id,role,enabled&id=eq.'+encodeURIComponent(u.id)+'&limit=2',{headers});return p.length===1&&p[0].id===u.id?p[0]:null;
 }catch{return null}
}
const rpc=(name:string,body:unknown)=>get(MAIN+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:service,...(service.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+service}),'Content-Type':'application/json'},body:JSON.stringify(body)});
async function callClaude(data:unknown){
 const payload=JSON.stringify(data);if(new TextEncoder().encode(payload).length>5000)throw Error('INPUT_LIMIT');
 const input={model,max_tokens:512,temperature:0,system:'Return only a JSON array of objects with exactly ref and action. For stock S references choose review_price, confirm_readiness, prioritize_sale or review_costs. For lead L references choose review_history, confirm_inventory, check_interest or ask_staff. Do not add facts, invent references or request additional data. No tool calls.',messages:[{role:'user',content:payload}]};
 // Bound full serialized request too; ledger conservatively reserves $0.25 each, <=20 calls.
 if(new TextEncoder().encode(JSON.stringify(input)).length>6500)throw Error('INPUT_LIMIT');
 const r=await get('https://api.anthropic.com/v1/messages',{method:'POST',headers:{'x-api-key':api,'anthropic-version':'2023-06-01','Content-Type':'application/json'},body:JSON.stringify(input)});
 if(r.stop_reason!=='end_turn'||!Array.isArray(r.content)||r.content.length!==1||r.content[0].type!=='text'||r.content[0].text.length>5000)throw Error('BAD_AI');
 return JSON.parse(r.content[0].text);
}
Deno.serve(makeHandler({verifyOwner,loadSnapshot:(id:string)=>rpc('ada_ai_v3_snapshot',{p_owner:id,p_session:session}),reserveBudget:async(id:string)=>(await rpc('ada_ai_v3_reserve',{p_owner:id}))===true,callClaude,enabled,origin:env('AI_V3_ALLOWED_ORIGIN')}));
