import {makePrimaryAdapters} from './adapter.mjs';
import {makeHandler} from './handler.mjs';
const env=(k:string)=>Deno.env.get(k)||'';
// Explicit deterministic first release; no optional AI key or config secret read.
// Uses only Supabase-provided keys, not chatbot key. Future paid pilot needs a separate approved code deployment.
const origin='https://abedinauto.my',serviceKey=env('SUPABASE_SERVICE_ROLE_KEY');
if(!serviceKey)throw Error('SERVER_KEY_REQUIRED');
const adapter=makePrimaryAdapters({supabaseUrl:env('SUPABASE_URL'),publishableKey:env('SUPABASE_ANON_KEY'),serviceKey});
// Domain-separated HMAC material derived inside server; service key itself never leaves server or changes.
// Rotation invalidates pending tokens; exact approval mode remains read-only.
const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('abedin-ai-v3-owner-approval-v1\0'+serviceKey));
const approvalSecret=Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
Deno.serve(makeHandler({...adapter,origin,approvalSecret,enabled:false,callClaude:()=>{throw Error('CLAUDE_DISABLED')}}));
