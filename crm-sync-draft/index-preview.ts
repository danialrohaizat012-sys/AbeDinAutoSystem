// CRM project only. No database DSN, source service key or direct source database login.
import {makeSyncHandler} from './sync-preview-api.mjs';
import {makeCrmRpc} from './runtime-adapters.mjs';
import {makeSourceClient} from './source-gateway.mjs';
const secret=Deno.env.get('CRM_V4_GATEWAY_SECRET');
const mainKey=Deno.env.get('CRM_MAIN_PUBLISHABLE_KEY') ?? 'sb_publishable_zuuNipsMpalN_38SJwXpFA_MRzQ6eZ0';
const crmServerKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
if(!secret||!/^[0-9a-f]{64}$/.test(secret)||!crmServerKey){
 Deno.serve(()=>new Response(JSON.stringify({code:'NOT_CONFIGURED'}),{status:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}}));
}else{
 Deno.serve(makeSyncHandler({mainKey,readSource:makeSourceClient({secret,mainKey}),rpc:((base)=>(name,args)=>{if(name==='owner_sync_import_v4')throw Error('IMPORT_LOCKED');return base(name,args)})(makeCrmRpc({key:crmServerKey}))}));
}
