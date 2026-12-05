// Server-only adapters; never use a source service key or send customer rows to the browser.
const CRM='https://abqrgiebeoyzowvxeggj.supabase.co';
const permitted=new Set(['owner_sync_state_v4','owner_sync_import_v4','owner_sync_status_v4','owner_sync_browse_v4','owner_sync_stock_v4']);
const sourceTables=['tiktok_leads','catalogue_direct_inquiries','agent_leads','vehicles','sales','customers','tiktok_lead_followups','tiktok_sale_links'];
const roleSQL="select current_user as role,current_setting('transaction_read_only') as read_only, r.rolsuper,r.rolcreaterole,r.rolcreatedb, (select bool_or(has_table_privilege(current_user,c.oid,'INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER') or has_any_column_privilege(current_user,c.oid,'INSERT,UPDATE')) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ("+sourceTables.map(x=>"'"+x+"'").join(',')+")) as writable from pg_roles r where r.rolname=current_user";
export function makeReadOnlyDatabase({pool,expectedRole='crm_sync_reader'}){
 if(!pool||typeof pool.begin!=='function'||expectedRole!=='crm_sync_reader')throw Error('Source reader not configured');
 return {readOnly:fn=>pool.begin('read only',async tx=>{
  await tx.unsafe("set local statement_timeout='15s'");
  // Fail rather than silently export RLS-filtered records.
  await tx.unsafe("set local row_security=off");
  const rows=await tx.unsafe(roleSQL),r=rows[0];
  if(rows.length!==1||r.role!==expectedRole||r.read_only!=='on'||r.rolsuper!==false||r.rolcreaterole!==false||r.rolcreatedb!==false||r.writable!==false)throw Error('SOURCE_ROLE_DENIED');
  return fn({query:sql=>tx.unsafe(sql)});
 })};
}
export function makeCrmRpc({key,fetcher=fetch}){
 if(!key||typeof key!=='string')throw Error('CRM server key missing');
 return async(name,args)=>{
  if(!permitted.has(name))throw Error('RPC not allowed');
  const headers={apikey:key,'Content-Type':'application/json','Content-Profile':'abedin_crm','Accept-Profile':'abedin_crm'};
  if(!key.startsWith('sb_secret_'))headers.Authorization='Bearer '+key;
  const r=await fetcher(CRM+'/rest/v1/rpc/'+name,{method:'POST',headers,body:JSON.stringify(args),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)});
  const data=await r.json().catch(()=>null);
  if(!r.ok)throw Object.assign(Error('CRM operation failed'),{code:data?.code});
  return data;
 };
}
