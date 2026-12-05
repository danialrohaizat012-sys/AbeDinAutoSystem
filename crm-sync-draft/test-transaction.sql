begin;
insert into abedin_crm_private.crm_dashboard_owner_links(main_user_id,crm_user_id,enabled) values ('11111111-1111-4111-8111-111111111111','00000000-0000-4000-8000-000000000001',true);
set local role service_role;
do $$
declare u uuid:='11111111-1111-4111-8111-111111111111';run uuid:='22222222-2222-4222-8222-222222222222';rev text; p jsonb; r jsonb; l uuid; d text:=repeat('a',64);
begin
 rev:=abedin_crm.owner_sync_state_v4(u)->>'revision';
 p:='{"create":[{"payload":{"name":"Fixture","phone":"+60119999001","car":"Myvi","source":"TikTok","assigned_to":null,"stage":"Lead baharu","budget":null,"due":null,"priority":"Normal","note":""},"source_refs":[{"source":"TikTok","source_id":"33333333-3333-4333-8333-333333333333","consent":"not_provided_by_source"},{"source":"Katalog","source_id":"44444444-4444-4444-8444-444444444444","consent":"confirmed"}]}],"attach":[],"stock":[{"vehicle_id":"55555555-5555-4555-8555-555555555555","model":"Myvi","price":30000,"published":true,"available":true}]}';
 if abedin_crm.owner_sync_state_v4('99999999-9999-4999-8999-999999999999') is not null then raise exception 'Unmapped read';end if;
 begin perform abedin_crm.owner_sync_import_v4('99999999-9999-4999-8999-999999999999',run,d,rev,p);raise exception 'Unmapped write';exception when insufficient_privilege then null;end;
 begin perform abedin_crm.owner_sync_import_v4(u,run,d,rev,p||'{"stock":[{"vehicle_id":"55555555-5555-4555-8555-555555555555","model":"Myvi","price":-1,"published":true,"available":true}]}');raise exception 'Invalid stock accepted';exception when check_violation then null;end;
 if jsonb_array_length(abedin_crm.owner_sync_state_v4(u)->'crmLeads')<>0 then raise exception 'Partial import';end if;
 r:=abedin_crm.owner_sync_import_v4(u,run,d,rev,p);
 if (r->>'created')::int<>1 or (r->>'references')::int<>2 or (r->>'stock')::int<>1 then raise exception 'Bad result';end if;
 if abedin_crm.owner_sync_import_v4(u,run,d,rev,p)<>r then raise exception 'Replay not idempotent';end if;
 if abedin_crm.owner_sync_status_v4(u,run)<>r then raise exception 'Missing status';end if;
 begin perform abedin_crm.owner_sync_import_v4(u,'66666666-6666-4666-8666-666666666666',d,rev,p);raise exception 'Stale preview accepted';exception when serialization_failure then null;end;
 l:=(abedin_crm.owner_sync_state_v4(u)->'crmLeads'->0->>'id')::uuid;
 if jsonb_array_length(abedin_crm.owner_lead_history_v3(u,l))<>1 then raise exception 'Audit absent';end if;
 rev:=abedin_crm.owner_sync_state_v4(u)->>'revision';
 p:=jsonb_build_object('create','[]'::jsonb,'attach',jsonb_build_array(jsonb_build_object('crm_lead_id',l,'expected_version',1,'source_refs',p->'create'->0->'source_refs')),'stock',p->'stock');
 r:=abedin_crm.owner_sync_import_v4(u,'77777777-7777-4777-8777-777777777777',d,rev,p);
 if (r->>'created')::int<>0 or (r->>'existing')::int<>1 or jsonb_array_length(abedin_crm.owner_sync_state_v4(u)->'crmLeads')<>1 or jsonb_array_length(abedin_crm.owner_lead_history_v3(u,l))<>1 then raise exception 'Repeat modified lead';end if;
 if has_table_privilege(current_user,(select c.oid from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='abedin_crm_private' and c.relname='sync_source_refs'),'SELECT') then raise exception 'Broad access';end if;
 if (abedin_crm.owner_sync_browse_v4(u,'Fixture',null)->>'total')::int<>1 or jsonb_array_length(abedin_crm.owner_sync_browse_v4(u,'60119999001',null)->'leads')<>1 then raise exception 'Full database browse failed';end if;
 if jsonb_array_length(abedin_crm.owner_sync_stock_v4(u)->'stock')<>1 then raise exception 'Stock projection missing';end if;
 if abedin_crm.owner_sync_browse_v4('99999999-9999-4999-8999-999999999999','',null) is not null then raise exception 'Unmapped browse';end if;
 raise notice 'PASS V4 atomic rollback, dedup, retry, stale revision, audit, owner-only and browse/stock';
end $$;
reset role;
set local role authenticated;
do $$ begin
 begin perform abedin_crm.owner_sync_state_v4('11111111-1111-4111-8111-111111111111');raise exception 'Direct client access';exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
