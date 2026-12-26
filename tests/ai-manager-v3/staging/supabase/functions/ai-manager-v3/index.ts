import {makeLocalAdapters} from './adapter.mjs';
import {makeHandler} from './handler.mjs';
const env=(k:string)=>Deno.env.get(k)||'';
// Even if someone mistakenly deploys this package to a hosted project, it refuses to boot.
if(env('AI_V3_ENV')!=='local-synthetic')throw Error('LOCAL_STAGING_ONLY');
const adapters=makeLocalAdapters({supabaseUrl:env('SUPABASE_URL'),publishableKey:env('SUPABASE_ANON_KEY'),serviceKey:env('SUPABASE_SERVICE_ROLE_KEY'),session:env('AI_V3_BUSINESS_SESSION')});
Deno.serve(makeHandler({...adapters,enabled:false,callClaude:()=>{throw Error('NO_LIVE_AI')},origin:env('AI_V3_ORIGIN'),approvalSecret:env('AI_V3_APPROVAL_SECRET')}));
