-- V238: Kawalan Masa – jadual berasingan untuk promosi (follow-up, kempen, blaster) dan AI chat nombor perniagaan
alter table public.wa_settings
  add column if not exists promo_on boolean not null default true,
  add column if not exists promo_days int[] not null default '{0,1,2,3,4,5,6}',
  add column if not exists promo_start time not null default '09:00',
  add column if not exists promo_end time not null default '21:00',
  add column if not exists ai_days int[] not null default '{0,1,2,3,4,5,6}',
  add column if not exists ai_start time not null default '00:00',
  add column if not exists ai_end time not null default '24:00';

-- Dalam jadual? Waktu Malaysia; tamat < mula = melepasi tengah malam (hari ikut masa mula)
create or replace function public.wa_dalam_jadual(p_days int[], p_start time, p_end time, p_at timestamptz default now())
returns boolean language sql immutable set search_path = public as $$
  with t as (select (p_at at time zone 'Asia/Kuala_Lumpur')::time as jam, extract(dow from p_at at time zone 'Asia/Kuala_Lumpur')::int as hari)
  select case when p_start < p_end then hari = any(p_days) and jam >= p_start and jam < p_end
    else (hari = any(p_days) and jam >= p_start) or ((hari + 6) % 7 = any(p_days) and jam < p_end) end from t
$$;
create or replace function public.wa_waktu_buka(p_kind text) returns boolean language sql stable security definer set search_path = public as $$
  select case p_kind when 'promo' then promo_on and wa_dalam_jadual(promo_days, promo_start, promo_end)
    when 'ai' then ai_enabled and wa_dalam_jadual(ai_days, ai_start, ai_end) else false end from wa_settings where id = 1
$$;
revoke all on function public.wa_waktu_buka(text) from public, anon, authenticated;
grant execute on function public.wa_waktu_buka(text) to service_role;

create or replace function public.wa_masa_get() returns jsonb language sql stable security definer set search_path = public as $$
  select case when wa_is_owner() then jsonb_build_object(
    'promo', jsonb_build_object('on', promo_on, 'days', promo_days, 'start', to_char(promo_start, 'HH24:MI'), 'end', to_char(promo_end, 'HH24:MI'), 'buka', wa_waktu_buka('promo')),
    'ai', jsonb_build_object('on', ai_enabled, 'days', ai_days, 'start', to_char(ai_start, 'HH24:MI'), 'end', to_char(ai_end, 'HH24:MI'), 'buka', wa_waktu_buka('ai')),
    'menunggu', (select count(*) from wa_campaign_recipients r join wa_campaigns k on k.id = r.campaign_id where k.status = 'running' and r.status = 'pending')
  ) end from wa_settings where id = 1
$$;
create or replace function public.wa_masa_set(p_kind text, p_on boolean, p_days int[], p_start text, p_end text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare d int[]; s time; e time;
begin
  if not wa_is_owner() then raise exception 'Hanya owner.'; end if;
  if p_start !~ '^\d{2}:\d{2}$' or p_end !~ '^\d{2}:\d{2}$' then raise exception 'Masa tidak sah.'; end if;
  s := p_start::time; e := case when p_end = '00:00' then time '24:00' else p_end::time end;
  select coalesce(array_agg(distinct x order by x), '{}') into d from unnest(coalesce(p_days, '{}')) x where x between 0 and 6;
  if cardinality(d) = 0 then raise exception 'Pilih sekurang-kurangnya satu hari.'; end if;
  if s = e then raise exception 'Masa mula dan tamat tidak boleh sama.'; end if;
  if p_kind = 'promo' then
    if s > e then raise exception 'Masa tamat promosi mesti selepas masa mula.'; end if;
    update wa_settings set promo_on = coalesce(p_on, false), promo_days = d, promo_start = s, promo_end = e where id = 1;
  elsif p_kind = 'ai' then
    update wa_settings set ai_enabled = coalesce(p_on, false), ai_days = d, ai_start = s, ai_end = e where id = 1;
  else raise exception 'Jenis tidak sah.'; end if;
  return wa_masa_get();
end $$;
revoke all on function public.wa_masa_get(), public.wa_masa_set(text, boolean, int[], text, text) from public, anon;
grant execute on function public.wa_masa_get(), public.wa_masa_set(text, boolean, int[], text, text) to authenticated;
