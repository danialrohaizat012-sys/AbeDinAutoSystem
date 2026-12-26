-- REVIEW ONLY until owner explicitly approves execution on primary buzpdyvvoiqgbeventwm.
-- Creates NEW objects only. Do not use existing synthetic staging migrations. No stock/CRM/WA changes.
begin;
create schema ada_ai_v3_private;
revoke all on schema ada_ai_v3_private from public,anon,authenticated;
grant usage on schema ada_ai_v3_private to service_role;
create function ada_ai_v3_private.phone(raw text) returns text language sql immutable security invoker set search_path='' as $$
 select case when raw is null or raw !~ '^[+0-9() .-]{8,25}$' then null else
 case when clean ~ '^00601[0-9]{8,9}$' then substring(clean from 3)
 when clean ~ '^601[0-9]{8,9}$' then clean
 when clean ~ '^01[0-9]{8,9}$' then '6'||clean else null end end
 from (select regexp_replace(raw,'[^0-9]','','g') clean) p;
$$;
revoke all on function ada_ai_v3_private.phone(text) from public,anon,authenticated;

create function ada_ai_v3_private.model(raw text) returns text language sql immutable security invoker set search_path='' as $$
 select coalesce((select m from unnest(array['axia','myvi','bezza','alza','viva','kelisa','kenari','saga','persona','iriz','exora','x50','x70','city','jazz','vios','avanza','innova','rush','grand livina']) with ordinality as t(m,n) where lower(coalesce(raw,'')) ~ ('(^|[^a-z0-9])'||m||'([^a-z0-9]|$)') order by n limit 1),'unknown');
$$;
revoke all on function ada_ai_v3_private.model(text) from public,anon,authenticated;
-- SECURITY DEFINER required because service_role cannot SELECT existing protected CRM tables.
-- Fixed columns/filters, no dynamic SQL, no writes, service_role only, Owner + CRM linked member check.
create function public.ada_ai_v3_owner_snapshot(p_owner uuid) returns jsonb
language sql stable security definer set search_path='' set statement_timeout='10s' as $$
 with allowed_owner as materialized (
  select p.id from public.profiles p
  join auth.users main_user on main_user.id=p.id
  join abedin_crm_private.crm_dashboard_owner_links l on l.main_user_id=p.id
  join abedin_crm.crm_members m on m.user_id=l.crm_user_id
  join auth.users crm_user on crm_user.id=m.user_id
  where p.role::text='owner' and p.enabled is true and l.enabled and m.active and m.role='owner'
  and main_user.email_confirmed_at is not null and (main_user.banned_until is null or main_user.banned_until<now())
  and crm_user.email_confirmed_at is not null and (crm_user.banned_until is null or crm_user.banned_until<now())
 ), business_sessions as materialized (
  select s.session,right(regexp_replace(s.phone,'[^0-9]','','g'),4) as suffix
  from public.wa_sessions s where right(regexp_replace(s.phone,'[^0-9]','','g'),4) in ('6925','2216')
  and coalesce(s.label,'') not ilike '%personal%'
 ), authorized as materialized (
  select 1 from allowed_owner where id=p_owner and (select count(*) from allowed_owner)=1 and (select count(*) from business_sessions where suffix='6925')=1
 ), business_contacts as materialized (
  select w.id,w.session,w.chat_id,w.last_in_at,w.last_msg_at,w.stage,w.ai_temp,w.opted_out,w.sold_at,ada_ai_v3_private.phone(w.phone) as phone_norm
  from public.wa_contacts w join business_sessions s on s.session=w.session where exists(select 1 from authorized)
 ), crm as materialized (
  select l.id,l.version,ada_ai_v3_private.model(l.car) as car,l.budget,l.assigned_to is not null as assigned,l.stage,l.updated_at,ada_ai_v3_private.phone(l.phone) as phone_norm
  from abedin_crm.crm_leads l where exists(select 1 from authorized) and l.stage in ('Lead baharu','Dihubungi')
 ), lead_candidate as materialized (
  select distinct on (w.phone_norm) l.id,l.version,l.car,l.budget,l.assigned,l.stage as crm_stage,w.stage as wa_stage,w.last_in_at,w.last_msg_at,
  case when w.ai_temp in ('panas','suam','sejuk') then w.ai_temp else 'unknown' end as temperature,
  false as opted_out,false as sold,true as eligible
  from crm l join business_contacts w on l.phone_norm=w.phone_norm and w.session in (select session from business_sessions where suffix='6925')
  where w.phone_norm is not null and w.opted_out is false and w.sold_at is null
  and w.last_in_at>=now()-interval '30 days' and w.last_in_at<=now() and w.stage in ('baru','berminat','nego','dokumen')
  and not exists(select 1 from business_contacts b where b.phone_norm=w.phone_norm and (b.opted_out is distinct from false or b.sold_at is not null))
  and not exists(select 1 from business_contacts b join public.wa_messages msg on msg.session=b.session and msg.chat_id=b.chat_id
   where b.phone_norm=w.phone_norm and msg.direction='in' and trim(msg.body)~*'^(stop|unsubscribe|berhenti|jangan hubungi|jangan mesej|tak nak dihubungi)[.! ]*$')
  order by w.phone_norm,l.updated_at desc nulls last,w.last_msg_at desc nulls last,l.id,w.id
 )
 select case when not exists(select 1 from authorized) then null else jsonb_build_object(
 'vehicles',coalesce((select jsonb_agg(to_jsonb(vv)) from (
  select v.id,v.vehicle_id as ref,ada_ai_v3_private.model(v.model) as model,v.model_year as year,v.status::text as status,v.catalogue_status,v.is_published,
  v.withdrawn_at is not null as withdrawn,v.created_at,v.acquisition_type,v.purchase_cost,v.asking_price,
  v.cost_transfer,v.cost_puspakom,v.cost_transport,v.cost_agent_commission,
  (select coalesce(sum(c.amount),0) from public.vehicle_cost_items c where c.vehicle_id=v.id) as item_cost,
  repair.kos as repair_cost,repair.status as repair_status,
  (exists(select 1 from public.vehicle_cost_items c where c.vehicle_id=v.id and (c.amount is null or c.amount<0
   or coalesce(c.label,'')~*'(repair|baiki|pemeriksaan|puspakom|transport|tukar nama|komisen)'
   or coalesce(c.category,'')~*'(repair|baiki|pemeriksaan|puspakom|transport|tukar nama|komisen)'))
   or exists(select 1 from public.vehicle_cost_items c where c.vehicle_id=v.id group by c.category,c.label,c.amount,c.cost_date having count(*)>1)
   or exists(select 1 from public.checklist_inspections i where i.vehicle_id=v.id::text and i.status is distinct from 'lulus' and i.updated_at>repair.updated_at)) as cost_conflict,
  exists(select 1 from public.sales sa where sa.vehicle_id=v.id and sa.status is distinct from 'cancelled') as sale_conflict
  from public.vehicles v left join lateral (
    select c.kos,c.status,c.updated_at from public.checklist_inspections c where c.vehicle_id=v.id::text
    order by (c.status='lulus') desc nulls last,c.updated_at desc nulls last,c.id limit 1
  ) repair on true
  where v.status::text='available' and v.withdrawn_at is null order by v.created_at asc nulls last,v.id limit 201
 ) vv),'[]'::jsonb),
 'soldModels',coalesce((select jsonb_agg(to_jsonb(d)) from (
  select ada_ai_v3_private.model(v.model) as model,count(distinct v.id)::int as "sold30" from public.sales sa join public.vehicles v on v.id=sa.vehicle_id
  where sa.status='sold' and sa.sold_at>=now()-interval '30 days' group by 1 order by count(distinct v.id) desc limit 100
 ) d),'[]'::jsonb),
 'leads',coalesce((select jsonb_agg(to_jsonb(ll)) from (
  select * from lead_candidate order by
  (case wa_stage when 'nego' then 50 when 'dokumen' then 40 when 'berminat' then 30 else 10 end
  +case temperature when 'panas' then 10 when 'suam' then 4 else 0 end
  +(30-floor(extract(epoch from (now()-last_in_at))/86400))/3.0) desc,id limit 100
 ) ll),'[]'::jsonb)) end;
$$;
revoke all on function public.ada_ai_v3_owner_snapshot(uuid) from public,anon,authenticated;
grant execute on function public.ada_ai_v3_owner_snapshot(uuid) to service_role;
-- Atomic isolated ledger: remains empty during deterministic release. 20 reservations maximum, 7 days after first real pilot reserve.
create table ada_ai_v3_private.budget(pilot text primary key check(pilot='v3-owner-pilot'),started_at timestamptz not null default now(),reserved_cents int not null default 0 check(reserved_cents between 0 and 500));
alter table ada_ai_v3_private.budget enable row level security;
revoke all on ada_ai_v3_private.budget from public,anon,authenticated;
grant select,insert,update on ada_ai_v3_private.budget to service_role;
create function public.ada_ai_v3_owner_reserve(p_owner uuid) returns boolean language plpgsql security invoker set search_path='' as $$
declare n int;
begin
 if (select count(*) from public.profiles where role::text='owner' and enabled is true)<>1 or not exists(select 1 from public.profiles where id=p_owner and role::text='owner' and enabled is true) then return false;end if;
 insert into ada_ai_v3_private.budget(pilot) values('v3-owner-pilot') on conflict do nothing;
 update ada_ai_v3_private.budget set reserved_cents=reserved_cents+25 where pilot='v3-owner-pilot' and reserved_cents<=475 and started_at>now()-interval '7 days' returning reserved_cents into n;
 return n is not null;
end;$$;
revoke all on function public.ada_ai_v3_owner_reserve(uuid) from public,anon,authenticated;
grant execute on function public.ada_ai_v3_owner_reserve(uuid) to service_role;
commit;
