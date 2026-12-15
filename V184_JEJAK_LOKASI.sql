-- Abe Din Auto V184: Jejak lokasi staff selepas punch masuk hingga punch balik.
-- Selamat dijalankan semula.
-- * Telefon staff hantar lokasi melalui track_ping() sahaja; server semak staff memang sedang bekerja
--   (punch terakhir hari ini bukan 'out'), masa diambil dari server, jarak ke lokasi tag dikira di server.
-- * Staff hanya nampak lokasi sendiri; Owner nampak semua.
-- * Owner dapat notifikasi bila staff mula berada di luar kawasan kerja.
-- * Rekod lebih 90 hari dipadam automatik.

alter table public.attendance_settings
  add column if not exists track_enabled      boolean not null default true,
  add column if not exists track_interval_min int     not null default 5,
  add column if not exists track_stale_min    int     not null default 15,
  add column if not exists track_notify_out   boolean not null default true;

do $$ begin
  alter table public.attendance_settings add constraint att_track_interval_chk check (track_interval_min between 1 and 60);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.attendance_settings add constraint att_track_stale_chk check (track_stale_min between 5 and 240);
exception when duplicate_object then null; end $$;

create table if not exists public.staff_location_pings (
  id            bigserial primary key,
  staff_id      uuid not null references public.profiles(id) on delete cascade,
  recorded_at   timestamptz not null default now(),
  lat           double precision not null check (lat between -90 and 90),
  lng           double precision not null check (lng between -180 and 180),
  accuracy_m    double precision,
  battery       int check (battery between 0 and 100),
  location_name text,
  distance_m    int,
  inside        boolean,
  source        text
);
create index if not exists staff_location_pings_staff_idx on public.staff_location_pings (staff_id, recorded_at desc);
create index if not exists staff_location_pings_time_idx  on public.staff_location_pings (recorded_at desc);

alter table public.staff_location_pings enable row level security;
drop policy if exists slp_read on public.staff_location_pings;
create policy slp_read on public.staff_location_pings for select to authenticated
  using (staff_id = auth.uid() or public.att_role() = 'owner');
revoke all on public.staff_location_pings from anon;
revoke insert, update, delete on public.staff_location_pings from authenticated;
grant select on public.staff_location_pings to authenticated;

-- Telefon staff hantar lokasi. Pulangkan status supaya telefon tahu bila perlu berhenti.
create or replace function public.track_ping(
  p_lat double precision, p_lng double precision, p_accuracy double precision,
  p_battery int default null, p_source text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid   uuid := auth.uid();
  v_set   public.attendance_settings;
  v_today date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
  v_last  text;
  v_prev  public.staff_location_pings;
  v_loc_name text; v_loc_r int; v_d double precision; v_inside boolean;
begin
  if public.att_role() is null then return jsonb_build_object('tracking', false, 'reason', 'not_staff'); end if;
  select * into v_set from public.attendance_settings where id = 1;
  if not coalesce(v_set.track_enabled, true) then return jsonb_build_object('tracking', false, 'reason', 'disabled'); end if;

  select kind into v_last from public.attendance_punches
   where staff_id = v_uid and (punched_at at time zone 'Asia/Kuala_Lumpur')::date = v_today
   order by punched_at desc limit 1;
  if v_last is null or v_last = 'out' then
    return jsonb_build_object('tracking', false, 'reason', 'not_clocked_in');
  end if;

  if p_lat is null or p_lng is null or abs(p_lat) > 90 or abs(p_lng) > 180 then
    raise exception 'Lokasi tidak sah.';
  end if;

  select * into v_prev from public.staff_location_pings where staff_id = v_uid order by recorded_at desc limit 1;
  -- elak banjir data: sekurang-kurangnya 45 saat antara rekod
  if v_prev.id is not null and v_prev.recorded_at > now() - interval '45 seconds' then
    return jsonb_build_object('tracking', true, 'skipped', true, 'interval_min', v_set.track_interval_min);
  end if;

  select l.name, l.radius_m, public.att_distance_m(p_lat, p_lng, l.lat, l.lng)
    into v_loc_name, v_loc_r, v_d
    from public.attendance_locations l where l.active
    order by public.att_distance_m(p_lat, p_lng, l.lat, l.lng) limit 1;
  if v_loc_name is not null then
    -- beri kelonggaran ketepatan GPS (maks 50 m) sebelum dianggap luar kawasan
    v_inside := v_d <= v_loc_r + least(coalesce(p_accuracy, 0), 50);
  end if;

  insert into public.staff_location_pings(staff_id, lat, lng, accuracy_m, battery, location_name, distance_m, inside, source)
  values (v_uid, p_lat, p_lng, p_accuracy, p_battery, v_loc_name, round(v_d), v_inside, left(p_source, 60));

  -- notifikasi Owner bila staff baru keluar kawasan
  if coalesce(v_set.track_notify_out, true) and v_inside is false
     and (v_prev.id is null or v_prev.inside is distinct from false
          or v_prev.recorded_at < now() - interval '2 hours') then
    perform public.notif_owners('jejak_luar',
      coalesce((select full_name from public.profiles where id = v_uid), 'Staff') || ' di luar kawasan kerja',
      round(v_d) || ' m dari ' || v_loc_name, 'kehadiran', v_uid::text, v_uid);
  end if;

  -- pembersihan sekali-sekala
  if random() < 0.01 then
    delete from public.staff_location_pings where recorded_at < now() - interval '90 days';
  end if;

  return jsonb_build_object('tracking', true, 'inside', v_inside, 'interval_min', v_set.track_interval_min);
end $$;
revoke all on function public.track_ping(double precision, double precision, double precision, int, text) from public;
grant execute on function public.track_ping(double precision, double precision, double precision, int, text) to authenticated;

-- Owner sahaja boleh ubah tetapan jejak (jadual attendance_settings sudah dilindungi RLS Owner).
