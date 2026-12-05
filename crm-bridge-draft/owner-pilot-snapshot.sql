-- PROPOSAL ONLY. Do not execute on production without owner approval.
-- No changes to public, auth, rental, badminton or the main project's database.
begin;
set local lock_timeout='3s';
set local statement_timeout='20s';
create table abedin_crm_private.crm_dashboard_owner_links(
 main_user_id uuid primary key,
 crm_user_id uuid not null unique references abedin_crm.crm_members(user_id) on delete restrict,
 enabled boolean not null default false
);
alter table abedin_crm_private.crm_dashboard_owner_links enable row level security;
revoke all on abedin_crm_private.crm_dashboard_owner_links from public,anon,authenticated,service_role;
-- An explicit administrator-approved mapping is required. No automatic email linking.
-- No fixtures or real account identifiers in this migration.
create function abedin_crm.owner_pilot_snapshot(p_main_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare target uuid; payload jsonb;
begin
 select m.user_id into target
 from abedin_crm_private.crm_dashboard_owner_links l
 join abedin_crm.crm_members m on m.user_id=l.crm_user_id
 join auth.users u on u.id=m.user_id
 where l.main_user_id=p_main_user_id and l.enabled and m.active and m.role='owner'
 and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<now());
 if target is null then return null; end if;
 select jsonb_build_object(
  'owner', (select m.display_name from abedin_crm.crm_members m where m.user_id=target),
  'total', (select count(*) from abedin_crm.crm_leads),
  'stages', coalesce((select jsonb_object_agg(s.stage,s.n) from (select stage,count(*) n from abedin_crm.crm_leads group by stage) s),'{}'::jsonb),
  'leads', coalesce((select jsonb_agg(to_jsonb(r) order by r.updated_at desc,r.id) from (
   select id,name,car,source,stage,priority,due,updated_at
   from abedin_crm.crm_leads order by updated_at desc,id limit 100
  ) r),'[]'::jsonb)
 ) into payload;
 return payload;
end; $$;
-- This fixed RPC is the only new permission for the existing server role.
grant usage on schema abedin_crm to service_role;
revoke all on function abedin_crm.owner_pilot_snapshot(uuid) from public,anon,authenticated,service_role;
grant execute on function abedin_crm.owner_pilot_snapshot(uuid) to service_role;
commit;
