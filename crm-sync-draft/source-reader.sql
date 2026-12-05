-- Source project only. No row writes; dedicated NOLOGIN role, explicit column grants and role-only SELECT policies. Tested in rollback transaction on this source project.
begin;set local lock_timeout='2s';set local statement_timeout='20s';
create role crm_sync_reader nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant crm_sync_reader to postgres with inherit false, set true;
grant usage on schema public to crm_sync_reader;
grant select (id,name,phone,status,assigned_to,created_at) on public.tiktok_leads to crm_sync_reader;
create policy crm_v4_reader_select on public.tiktok_leads for select to crm_sync_reader using (true);
grant select (id,customer_name,customer_phone,vehicle_id,status,consent_confirmed,created_at) on public.catalogue_direct_inquiries to crm_sync_reader;
create policy crm_v4_reader_select on public.catalogue_direct_inquiries for select to crm_sync_reader using (true);
grant select (id,customer_name,customer_phone,vehicle_id,status,consent_confirmed,created_at,agent_id,linked_sale_id) on public.agent_leads to crm_sync_reader;
create policy crm_v4_reader_select on public.agent_leads for select to crm_sync_reader using (true);
grant select (id,make,model,model_year,asking_price,promo_price,status,catalogue_status,withdrawn_at,is_published) on public.vehicles to crm_sync_reader;
create policy crm_v4_reader_select on public.vehicles for select to crm_sync_reader using (true);
grant select (id,vehicle_id,customer_id,status,sold_at) on public.sales to crm_sync_reader;
create policy crm_v4_reader_select on public.sales for select to crm_sync_reader using (id in (select sale_id from public.tiktok_sale_links union select linked_sale_id from public.agent_leads where linked_sale_id is not null));
grant select (id,phone) on public.customers to crm_sync_reader;
create policy crm_v4_reader_select on public.customers for select to crm_sync_reader using (id in (select customer_id from public.sales));
grant select (id,lead_id,created_at,next_followup_at) on public.tiktok_lead_followups to crm_sync_reader;
create policy crm_v4_reader_select on public.tiktok_lead_followups for select to crm_sync_reader using (true);
grant select (sale_id,lead_id,confirmed_at) on public.tiktok_sale_links to crm_sync_reader;
create policy crm_v4_reader_select on public.tiktok_sale_links for select to crm_sync_reader using (true);
grant create on schema public to crm_sync_reader;
set local role crm_sync_reader;
create function public.crm_v4_source_snapshot() returns jsonb language sql stable security definer set search_path='' set row_security=on as $source$
-- Fixed SELECT only. Run with a dedicated source read-only role, in one read-only transaction.
-- No service key, no public RPC, no source mutation. Role/connection not provisioned by this draft.
with sizes as (
 select (select count(*) from public.tiktok_leads) t,(select count(*) from public.catalogue_direct_inquiries) c,
 (select count(*) from public.agent_leads) a,(select count(*) from public.vehicles) v,
 (select count(*) from public.sales) s,(select count(*) from public.tiktok_lead_followups) f,
 (select count(*) from public.tiktok_sale_links) l
)
select case when t+c+a>5000 or v>1000 or s>5000 or f>10000 or l>5000 then jsonb_build_object('complete',false) else jsonb_build_object(
 'complete',true,
 'tiktok',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,name,phone,status,assigned_to,created_at from public.tiktok_leads) x),'[]'::jsonb),
 'catalogue',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,customer_name,customer_phone,vehicle_id,status,consent_confirmed,created_at from public.catalogue_direct_inquiries) x),'[]'::jsonb),
 'agents',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,customer_name,customer_phone,vehicle_id,status,consent_confirmed,created_at,agent_id,linked_sale_id from public.agent_leads) x),'[]'::jsonb),
 'vehicles',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,make,model,model_year,asking_price,promo_price,status,catalogue_status,withdrawn_at,is_published from public.vehicles) x),'[]'::jsonb),
 'sales',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,vehicle_id,customer_id,status,sold_at from public.sales where id in(select sale_id from public.tiktok_sale_links union select linked_sale_id from public.agent_leads where linked_sale_id is not null)) x),'[]'::jsonb),
 'customers',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,phone from public.customers where id in(select customer_id from public.sales where id in(select sale_id from public.tiktok_sale_links union select linked_sale_id from public.agent_leads where linked_sale_id is not null))) x),'[]'::jsonb),
 'followups',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select distinct on (lead_id) id,lead_id,created_at,next_followup_at from public.tiktok_lead_followups order by lead_id,created_at desc,id desc) x),'[]'::jsonb),
 'saleLinks',coalesce((select jsonb_agg(to_jsonb(x) order by x.sale_id) from (select sale_id,lead_id,confirmed_at from public.tiktok_sale_links) x),'[]'::jsonb)
 ) end as snapshot from sizes;

$source$;
revoke all on function public.crm_v4_source_snapshot() from public,anon,authenticated,service_role;
grant execute on function public.crm_v4_source_snapshot() to service_role,postgres;
reset role;
revoke create on schema public from crm_sync_reader;
do $check$
declare s jsonb;
begin
 if has_function_privilege('anon','public.crm_v4_source_snapshot()','EXECUTE') or has_function_privilege('authenticated','public.crm_v4_source_snapshot()','EXECUTE') or not has_function_privilege('service_role','public.crm_v4_source_snapshot()','EXECUTE') then raise exception 'Bad RPC grants';end if;
 if exists(select 1 from pg_roles where rolname='crm_sync_reader' and (rolcanlogin or rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or rolreplication)) then raise exception 'Unsafe role';end if;
 if pg_has_role('authenticator','crm_sync_reader','MEMBER') or pg_has_role('authenticated','crm_sync_reader','MEMBER') or pg_has_role('anon','crm_sync_reader','MEMBER') or pg_has_role('service_role','crm_sync_reader','MEMBER') then raise exception 'Unsafe role membership';end if;
 if exists(select 1 from pg_class c join pg_namespace ns on ns.oid=c.relnamespace where ns.nspname='public' and c.relname in ('tiktok_leads','catalogue_direct_inquiries','agent_leads','vehicles','sales','customers','tiktok_lead_followups','tiktok_sale_links') and (has_table_privilege('crm_sync_reader',c.oid,'INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER') or has_any_column_privilege('crm_sync_reader',c.oid,'INSERT,UPDATE') or has_table_privilege('crm_sync_reader',c.oid,'SELECT') or not c.relrowsecurity)) then raise exception 'Unsafe source access';end if;
 if has_schema_privilege('crm_sync_reader','public','CREATE') or has_schema_privilege('crm_sync_reader','auth','USAGE') or has_schema_privilege('crm_sync_reader','storage','USAGE') then raise exception 'Unsafe schema access';end if;
 s:=public.crm_v4_source_snapshot();
 if s->>'complete' is distinct from 'true' then raise exception 'Incomplete snapshot';end if;
 if jsonb_array_length(s->'tiktok')<>(select count(*) from public.tiktok_leads) or jsonb_array_length(s->'catalogue')<>(select count(*) from public.catalogue_direct_inquiries) or jsonb_array_length(s->'agents')<>(select count(*) from public.agent_leads) or jsonb_array_length(s->'vehicles')<>(select count(*) from public.vehicles) then raise exception 'Snapshot count differs';end if;
 if jsonb_array_length(s->'followups')<>(select count(distinct lead_id) from public.tiktok_lead_followups) or jsonb_array_length(s->'saleLinks')<>(select count(*) from public.tiktok_sale_links) then raise exception 'Followup/link count differs';end if;
end $check$;
commit;