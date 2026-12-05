// Deploy only after separate approval of the restricted source reader and successful integration checks.
import postgres from 'npm:postgres@3.4.3';
import {makeSyncHandler,readOnlySource} from './sync-api.mjs';
import {makeReadOnlyDatabase,makeCrmRpc} from './runtime-adapters.mjs';
const dsn=Deno.env.get('CRM_V4_SOURCE_READONLY_DSN');
const mainKey=Deno.env.get('CRM_MAIN_PUBLISHABLE_KEY');
const crmServerKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
if(!dsn||!mainKey||!crmServerKey){
 Deno.serve(()=>new Response(JSON.stringify({code:'NOT_CONFIGURED'}),{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}}));
}else{
 // Do not log DSN, credentials, raw database errors or contact data.
 const pool=postgres(dsn,{ssl:'verify-full',prepare:false,max:1,connect_timeout:8,idle_timeout:20});
 const db=makeReadOnlyDatabase({pool});
 Deno.serve(makeSyncHandler({mainKey,readSource:()=>readOnlySource(db),rpc:makeCrmRpc({key:crmServerKey})}));
}
