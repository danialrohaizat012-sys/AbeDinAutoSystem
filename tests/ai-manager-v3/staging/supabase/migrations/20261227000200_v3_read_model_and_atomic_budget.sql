-- Synthetic-local only. Same finance formula as app.html, no customer writes.
create function public.ada_ai_v3_phone(raw text) returns text language sql immutable security invoker set search_path='' as $$
 select case when raw is null or raw !~ '^[+0-9() .-]{8,25}$' then null else
 case when clean ~ '^00601[0-9]{8,9}$' then substring(clean from 3)
 when clean ~ '^601[0-9]{8,9}$' then clean
 when clean ~ '^01[0-9]{8,9}$' then '6'||clean else null end end
 from (select regexp_replace(raw,'[^0-9]','','g') clean) p;
$$;
revoke all on function public.ada_ai_v3_phone(text) from public,anon,authenticated;
grant execute on function public.ada_ai_v3_phone(text) to service_role;
create function public.ada_ai_v3_snapshot(p_owner uuid,p_session text) returns jsonb
language sql stable security invoker set search_path='' as $$
 select case when p_session is distinct from 'v3-synthetic-business' or not exists(select 1 from public.profiles p where p.id=p_owner and p.role='owner' and p.enabled is true)
 or not exists(select 1 from public.wa_sessions s where s.session=p_session)
 then null else jsonb_build_object(
 'vehicles',coalesce((select jsonb_agg(to_jsonb(vv)) from (
 select v.id,v.vehicle_id as ref,v.model,v.model_year as year,v.status,v.catalogue_status,v.is_published,
 v.withdrawn_at is not null as withdrawn,v.created_at,v.acquisition_type,v.purchase_cost,v.asking_price,
 v.cost_transfer,v.cost_puspakom,v.cost_transport,v.cost_agent_commission,
 (select coalesce(sum(c.amount),0) from public.vehicle_cost_items c where c.vehicle_id=v.id) as item_cost,
 repair.kos as repair_cost,repair.status as repair_status,
 (exists(select 1 from public.vehicle_cost_items c where c.vehicle_id=v.id and (c.amount is null or c.amount<0 or coalesce(c.label,'')~*'(repair|baiki|pemeriksaan|puspakom|transport|tukar nama|komisen)' or coalesce(c.category,'')~*'(repair|baiki|pemeriksaan|puspakom|transport|tukar nama|komisen)'))
 or exists(select 1 from public.vehicle_cost_items c where c.vehicle_id=v.id group by c.category,c.label,c.amount,c.cost_date having count(*)>1)
 or exists(select 1 from public.checklist_inspections i where i.vehicle_id=v.id::text and i.status is distinct from 'lulus' and i.updated_at>repair.updated_at)) as cost_conflict,
 exists(select 1 from public.sales s where s.vehicle_id=v.id and s.status is distinct from 'cancelled') as sale_conflict
 from public.vehicles v left join lateral (select c.kos,c.status,c.updated_at from public.checklist_inspections c where c.vehicle_id=v.id::text order by (c.status='lulus') desc nulls last,c.updated_at desc nulls last,c.id limit 1) repair on true
 where v.status='available' and v.withdrawn_at is null order by v.created_at asc nulls last,v.id limit 201
 ) vv),'[]'::jsonb),
 'soldModels',coalesce((select jsonb_agg(to_jsonb(d)) from (select v.model,count(distinct v.id)::int as "sold30" from public.sales s join public.vehicles v on v.id=s.vehicle_id where s.status='sold' and s.sold_at>=now()-interval '30 days' group by v.model order by count(distinct v.id) desc limit 100) d),'[]'::jsonb),
 'leads',coalesce((select jsonb_agg(to_jsonb(ll)) from (select * from (
 select distinct on (public.ada_ai_v3_phone(w.phone)) l.id,l.version,l.car,l.budget,l.assigned_to is not null as assigned,
 l.stage as crm_stage,w.stage as wa_stage,w.last_in_at,w.ai_temp as temperature,false as opted_out,false as sold,true as eligible
 from abedin_crm.crm_leads l join public.wa_contacts w on public.ada_ai_v3_phone(l.phone)=public.ada_ai_v3_phone(w.phone) and w.session=p_session
 where l.stage in ('Lead baharu','Dihubungi') and public.ada_ai_v3_phone(l.phone) is not null and w.opted_out is false and w.sold_at is null
 and w.last_in_at >= now()-interval '30 days' and w.stage in ('baru','berminat','nego','dokumen')
 and not exists(select 1 from public.wa_contacts b where public.ada_ai_v3_phone(b.phone)=public.ada_ai_v3_phone(w.phone) and (b.opted_out is distinct from false or b.sold_at is not null))
 and not exists(select 1 from public.wa_contacts b join public.wa_messages msg on msg.session=b.session and msg.chat_id=b.chat_id where public.ada_ai_v3_phone(b.phone)=public.ada_ai_v3_phone(w.phone) and msg.direction='in' and trim(msg.body) ~* '^(stop|unsubscribe|berhenti|jangan hubungi|jangan mesej|tak nak dihubungi)[.! ]*$')
 order by public.ada_ai_v3_phone(w.phone),l.updated_at desc nulls last,w.last_msg_at desc nulls last,l.id,w.id
 ) dedup order by last_in_at desc,id limit 100) ll),'[]'::jsonb)) end;
$$;
revoke all on function public.ada_ai_v3_snapshot(uuid,text) from public,anon,authenticated;
grant execute on function public.ada_ai_v3_snapshot(uuid,text) to service_role;
create table public.ada_ai_v3_pilot_budget(pilot text primary key check(pilot='v3-test'),started_at timestamptz not null default now(),reserved_cents int not null default 0 check(reserved_cents between 0 and 500));
alter table public.ada_ai_v3_pilot_budget enable row level security;
revoke all on public.ada_ai_v3_pilot_budget from public,anon,authenticated;
grant select,insert,update on public.ada_ai_v3_pilot_budget to service_role;
create function public.ada_ai_v3_reserve(p_owner uuid) returns boolean language plpgsql security invoker set search_path='' as $$
declare n int;
begin
 if not exists(select 1 from public.profiles where id=p_owner and role='owner' and enabled is true) then return false;end if;
 insert into public.ada_ai_v3_pilot_budget(pilot) values('v3-test') on conflict do nothing;
 update public.ada_ai_v3_pilot_budget set reserved_cents=reserved_cents+25 where pilot='v3-test' and reserved_cents<=475 and started_at>now()-interval '7 days' returning reserved_cents into n;
 return n is not null;
end;$$;
revoke all on function public.ada_ai_v3_reserve(uuid) from public,anon,authenticated;
grant execute on function public.ada_ai_v3_reserve(uuid) to service_role;
