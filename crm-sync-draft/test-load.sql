-- Disposable synthetic fixture only. No production credentials or source data.
begin;
set local statement_timeout='30s';
insert into abedin_crm_private.crm_dashboard_owner_links(main_user_id,crm_user_id,enabled) values ('11111111-1111-4111-8111-111111111111','00000000-0000-4000-8000-000000000001',true);
set local role service_role;
do $$
declare u uuid:='11111111-1111-4111-8111-111111111111';run uuid:='88888888-8888-4888-8888-888888888888';rev text; p jsonb; r jsonb; started timestamptz; d text:=repeat('b',64);
begin
 rev:=abedin_crm.owner_sync_state_v4(u)->>'revision';
 select jsonb_build_object('create',jsonb_agg(jsonb_build_object(
  'payload',jsonb_build_object('name','Synthetic load '||n,'phone','+60117777'||lpad(n::text,4,'0'),'car','','source','TikTok','assigned_to',null,'stage','Lead baharu','budget',null,'due',null,'priority','Normal','note',''),
  'source_refs',jsonb_build_array(jsonb_build_object('source','TikTok','source_id',gen_random_uuid(),'consent','not_provided_by_source'))
 ) order by n),'attach','[]'::jsonb,'stock','[]'::jsonb) into p from generate_series(1,2000) n;
 started:=clock_timestamp();
 r:=abedin_crm.owner_sync_import_v4(u,run,d,rev,p);
 if (r->>'created')::int<>2000 or (r->>'references')::int<>2000 then raise exception 'Load count mismatch';end if;
 if jsonb_array_length(abedin_crm.owner_sync_state_v4(u)->'crmLeads')<>2000 then raise exception 'Load leads incomplete';end if;
 if abedin_crm.owner_sync_import_v4(u,run,d,rev,p)<>r then raise exception 'Retry mismatch';end if;
 raise notice 'PASS V4 2000 synthetic leads and idempotent retry in % seconds',extract(epoch from clock_timestamp()-started);
end $$;
reset role;
rollback;
