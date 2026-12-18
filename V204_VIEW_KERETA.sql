-- V204: Kiraan view katalog awam untuk setiap kereta (1 view / pengunjung / kereta / hari).
create table if not exists public.vehicle_public_views (
  vehicle_id text not null,
  visitor_id uuid not null,
  day date not null default ((now() at time zone 'Asia/Kuala_Lumpur')::date),
  created_at timestamptz not null default now(),
  primary key (vehicle_id, visitor_id, day)
);
create index if not exists vehicle_public_views_day_idx on public.vehicle_public_views(day);
alter table public.vehicle_public_views enable row level security;
revoke all on public.vehicle_public_views from public, anon, authenticated;

create or replace function public.register_vehicle_view(p_vehicle_id text, p_visitor_id uuid)
returns void language plpgsql security definer set search_path to 'public','pg_temp' as $$
begin
  if p_vehicle_id is null or length(p_vehicle_id) > 80 or p_visitor_id is null then return; end if;
  if not exists (select 1 from public.vehicles v where v.vehicle_id = p_vehicle_id) then return; end if;
  insert into public.vehicle_public_views(vehicle_id, visitor_id)
  values (p_vehicle_id, p_visitor_id) on conflict do nothing;
end $$;
revoke all on function public.register_vehicle_view(text, uuid) from public;
grant execute on function public.register_vehicle_view(text, uuid) to anon, authenticated;

create or replace function public.vehicle_view_stats()
returns table(vehicle_id text, viewers bigint, views bigint, today bigint)
language sql stable security definer set search_path to 'public','pg_temp' as $$
  select w.vehicle_id, count(distinct w.visitor_id), count(*),
         count(*) filter (where w.day = (now() at time zone 'Asia/Kuala_Lumpur')::date)
  from public.vehicle_public_views w
  where exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.enabled = true)
  group by w.vehicle_id
$$;
revoke all on function public.vehicle_view_stats() from public, anon;
grant execute on function public.vehicle_view_stats() to authenticated;
