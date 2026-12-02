-- V143: Jarak rawak antara mesej auto WAHA TikTok Lead (owner set di dashboard → 5. Jarak antara mesej).
-- Dijalankan pada Supabase 2 Dis 2026 (migration v143_tiktok_auto_jarak_rawak).
-- * waha_config.auto_gap_min (lalai 5), auto_gap_max (lalai 15) minit, auto_next_at (masa hantar seterusnya)
-- * tiktok_auto_claim(): tuntut giliran secara atomik + pilih masa rawak seterusnya (service_role)
-- * tiktok_auto_gap_set(p_min, p_max): owner sahaja
-- * tiktok_auto_config()/tiktok_auto_status(): tambah auto_gap_min, auto_gap_max, auto_next_at/next_at
-- * Selepas Edge Function baru dideploy: jadual cron 'tiktok-wa-auto' ditukar ke setiap minit:
--     select cron.alter_job((select jobid from cron.job where jobname = 'tiktok-wa-auto'), schedule := '* * * * *');
alter table app_private.waha_config add column if not exists auto_gap_min int not null default 5;
alter table app_private.waha_config add column if not exists auto_gap_max int not null default 15;
alter table app_private.waha_config add column if not exists auto_next_at timestamptz;

create or replace function public.tiktok_auto_claim()
returns timestamptz language sql volatile security definer set search_path = public, app_private as $$
  update app_private.waha_config
     set auto_next_at = now() + make_interval(secs => (greatest(1, auto_gap_min) * 60
                         + random() * greatest(0, auto_gap_max - auto_gap_min) * 60)::numeric(10,0)::double precision)
   where id = 1 and (auto_next_at is null or auto_next_at <= now())
  returning auto_next_at
$$;
revoke all on function public.tiktok_auto_claim() from public, anon, authenticated;
grant execute on function public.tiktok_auto_claim() to service_role;

create or replace function public.tiktok_auto_gap_set(p_min integer, p_max integer)
returns jsonb language plpgsql security definer set search_path = public, app_private as $$
begin
  if coalesce(public.current_staff_role()::text, '') <> 'owner' then raise exception 'Hanya owner boleh ubah jarak masa'; end if;
  if p_min is null or p_max is null or p_min < 1 or p_max > 180 or p_min > p_max then raise exception 'Jarak masa mesti 1–180 minit, dan minimum tidak melebihi maksimum'; end if;
  update app_private.waha_config set auto_gap_min = p_min, auto_gap_max = p_max,
    auto_next_at = case when auto_next_at > now() + make_interval(mins => p_max) then now() + make_interval(mins => p_max) else auto_next_at end,
    updated_at = now() where id = 1;
  return public.tiktok_auto_status();
end $$;
revoke all on function public.tiktok_auto_gap_set(integer, integer) from public, anon;
grant execute on function public.tiktok_auto_gap_set(integer, integer) to authenticated;
-- (tiktok_auto_config / tiktok_auto_status dikemas kini dalam migration yang sama – lihat Supabase.)
