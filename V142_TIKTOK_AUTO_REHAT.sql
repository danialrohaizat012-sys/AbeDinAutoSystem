-- V142: Rehat berkala auto WAHA TikTok Lead – hantar N mesej, kemudian rehat M minit (owner set di dashboard
-- TikTok Lead → Auto susulan WAHA → 4. Rehat). Dijalankan pada Supabase 2 Dis 2026 (migration v142_tiktok_auto_rehat).
-- * waha_config.auto_batch_size (lalai 5), waha_config.auto_rest_min (lalai 30; 0 = tiada rehat)
-- * tiktok_auto_rest_until(): bila rehat tamat (service_role sahaja; dipanggil Edge Function tiktok-wa-auto)
-- * tiktok_auto_config()/tiktok_auto_status() pulangkan auto_batch_size, auto_rest_min (+ rest_until dalam status)
-- * tiktok_auto_rest_set(p_batch, p_rest): owner sahaja

alter table app_private.waha_config add column if not exists auto_batch_size int not null default 5;
alter table app_private.waha_config add column if not exists auto_rest_min int not null default 30;

create or replace function public.tiktok_auto_rest_until()
returns timestamptz language sql stable security definer set search_path = public, app_private as $$
  with c as (select greatest(1, auto_batch_size) n, auto_rest_min r from app_private.waha_config where id = 1),
  t as (
    select s.created_at, lead(s.created_at) over (order by s.created_at desc) prev,
           row_number() over (order by s.created_at desc) rn
      from public.tiktok_wa_sends s
     where s.auto and s.status = 'sent' and s.channel = 'waha'
     order by s.created_at desc
     limit (select n from c))
  select case
    when (select r from c) <= 0 then null
    when (select count(*) from t) < (select n from c) then null
    when exists (select 1 from t where rn < (select n from c) and created_at - prev >= make_interval(mins => (select r from c))) then null
    else (select max(created_at) from t) + make_interval(mins => (select r from c)) end
$$;
revoke all on function public.tiktok_auto_rest_until() from public, anon, authenticated;
grant execute on function public.tiktok_auto_rest_until() to service_role;

create or replace function public.tiktok_auto_config()
returns jsonb language sql stable security definer set search_path = public, app_private as $$
  select jsonb_build_object('base_url', base_url, 'session', session, 'api_key', api_key, 'enabled', enabled,
    'daily_limit', daily_limit, 'min_gap_sec', min_gap_sec, 'auto_enabled', auto_enabled,
    'auto_max_followups', auto_max_followups, 'auto_link_enabled', auto_link_enabled, 'auto_mode', auto_mode,
    'auto_days', to_jsonb(auto_days), 'auto_start', to_char(auto_start, 'HH24:MI'), 'auto_end', to_char(auto_end, 'HH24:MI'),
    'auto_batch_size', auto_batch_size, 'auto_rest_min', auto_rest_min,
    'owner_id', (select id from public.profiles where role::text = 'owner' and enabled order by id limit 1))
  from app_private.waha_config where id = 1
$$;

create or replace function public.tiktok_auto_status()
returns jsonb language sql stable security definer set search_path = public, app_private as $$
  select jsonb_build_object('auto_enabled', auto_enabled, 'auto_max_followups', auto_max_followups, 'auto_link_enabled', auto_link_enabled,
    'auto_mode', auto_mode,
    'auto_days', to_jsonb(auto_days), 'auto_start', to_char(auto_start, 'HH24:MI'), 'auto_end', to_char(auto_end, 'HH24:MI'),
    'auto_batch_size', auto_batch_size, 'auto_rest_min', auto_rest_min,
    'rest_until', (select case when x > now() then x end from public.tiktok_auto_rest_until() x),
    'waha_enabled', enabled,
    'auto_sent_today', (select count(*) from public.tiktok_wa_sends s where s.auto and s.status = 'sent'
                         and s.created_at >= (date_trunc('day', now() at time zone 'Asia/Kuala_Lumpur') at time zone 'Asia/Kuala_Lumpur')))
  from app_private.waha_config where id = 1 and public.current_staff_role()::text = 'owner'
$$;

create or replace function public.tiktok_auto_rest_set(p_batch integer, p_rest integer)
returns jsonb language plpgsql security definer set search_path = public, app_private as $$
begin
  if coalesce(public.current_staff_role()::text, '') <> 'owner' then raise exception 'Hanya owner boleh ubah tetapan rehat'; end if;
  if p_batch is null or p_batch < 1 or p_batch > 50 then raise exception 'Bilangan mesej sebelum rehat mesti 1–50'; end if;
  if p_rest is null or p_rest < 0 or p_rest > 600 then raise exception 'Minit rehat mesti 0–600'; end if;
  update app_private.waha_config set auto_batch_size = p_batch, auto_rest_min = p_rest, updated_at = now() where id = 1;
  return public.tiktok_auto_status();
end $$;
revoke all on function public.tiktok_auto_rest_set(integer, integer) from public, anon;
grant execute on function public.tiktok_auto_rest_set(integer, integer) to authenticated;
