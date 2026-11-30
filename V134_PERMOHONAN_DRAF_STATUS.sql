-- V134: Draf permohonan (sambung semula dengan No. telefon + PIN 6 digit) dan semak status permohonan.
-- Data draf / PIN hanya boleh dicapai melalui fungsi di bawah (jadual dalam app_private, tiada akses terus).
-- Perlindungan: PIN di-hash (bcrypt); 5 PIN salah = no. telefon dikunci 15 minit; draf luput selepas 30 hari.
-- Fungsi memulangkan {error: ...} (bukan raise) supaya kiraan PIN salah tidak dibatalkan oleh rollback.
begin;

create table if not exists app_private.permohonan_draf (
  phone       text primary key,                 -- format 60xxxxxxxxx
  pin_hash    text not null,
  details     jsonb not null default '{}'::jsonb,
  step        int  not null default 0,
  updated_at  timestamptz not null default now()
);
alter table app_private.permohonan_draf enable row level security;

create table if not exists app_private.permohonan_pin (
  application_id uuid primary key references public.buyer_applications(id) on delete cascade,
  phone          text not null,
  pin_hash       text not null
);
create index if not exists permohonan_pin_phone_idx on app_private.permohonan_pin (phone);
alter table app_private.permohonan_pin enable row level security;

create table if not exists app_private.permohonan_pin_cubaan (
  phone        text primary key,
  gagal        int not null default 0,
  kunci_hingga timestamptz
);
alter table app_private.permohonan_pin_cubaan enable row level security;

create or replace function app_private.phone_key(p text)
returns text language sql immutable set search_path = '' as $$
  select case
    when d ~ '^60[0-9]{8,10}$' then d
    when d ~ '^0[0-9]{8,10}$'  then '6' || d
    when d ~ '^1[0-9]{7,9}$'   then '60' || d
    else null end
  from (select regexp_replace(coalesce(p,''), '[^0-9]', '', 'g') as d) x
$$;

create or replace function app_private.pin_valid(p text)
returns boolean language sql immutable set search_path = '' as $$ select coalesce(p,'') ~ '^[0-9]{6}$' $$;

create or replace function app_private.pin_locked(p_phone text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from app_private.permohonan_pin_cubaan where phone = p_phone and kunci_hingga > now())
$$;

-- Rekod keputusan cubaan PIN.
create or replace function app_private.pin_record(p_phone text, p_ok boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_ok then delete from app_private.permohonan_pin_cubaan where phone = p_phone; return; end if;
  insert into app_private.permohonan_pin_cubaan as c (phone, gagal, kunci_hingga) values (p_phone, 1, null)
  on conflict (phone) do update set
    gagal = case when c.kunci_hingga is not null then 1 else c.gagal + 1 end,
    kunci_hingga = case when c.kunci_hingga is null and c.gagal + 1 >= 5 then now() + interval '15 minutes' else null end;
end $$;

create or replace function app_private.err(m text) returns jsonb language sql immutable set search_path = '' as $$ select jsonb_build_object('error', m) $$;

-- Simpan / kemas kini draf. Draf baharu: PIN ditetapkan. Draf sedia ada: PIN mesti sama.
create or replace function public.permohonan_draf_simpan(p_phone text, p_pin text, p_details jsonb, p_step int default 0)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare k text := app_private.phone_key(p_phone); r app_private.permohonan_draf; ok boolean;
        s int := greatest(0, least(coalesce(p_step, 0), 10));
begin
  if k is null then return app_private.err('No. telefon tidak sah.'); end if;
  if not app_private.pin_valid(p_pin) then return app_private.err('PIN mesti 6 digit.'); end if;
  if p_details is null or jsonb_typeof(p_details) <> 'object' or length(p_details::text) > 16000 then
    return app_private.err('Maklumat draf tidak sah.'); end if;
  if app_private.pin_locked(k) then return app_private.err('Terlalu banyak PIN salah. Cuba lagi selepas 15 minit.'); end if;
  delete from app_private.permohonan_draf where updated_at < now() - interval '30 days';
  select * into r from app_private.permohonan_draf where phone = k for update;
  if found then
    ok := extensions.crypt(p_pin, r.pin_hash) = r.pin_hash;
    perform app_private.pin_record(k, ok);
    if not ok then return app_private.err('Draf untuk no. telefon ini sudah wujud dengan PIN lain. Guna PIN asal, atau tekan "Sambung draf".'); end if;
    update app_private.permohonan_draf set details = p_details, step = s, updated_at = now() where phone = k;
  else
    if (select count(*) from app_private.permohonan_draf where updated_at > now() - interval '1 hour') >= 300 then
      return app_private.err('Sistem sibuk. Cuba lagi sebentar.'); end if;
    insert into app_private.permohonan_draf (phone, pin_hash, details, step)
    values (k, extensions.crypt(p_pin, extensions.gen_salt('bf', 8)), p_details, s);
  end if;
  return jsonb_build_object('ok', true, 'updated_at', now());
end $$;

-- Buka draf.
create or replace function public.permohonan_draf_buka(p_phone text, p_pin text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare k text := app_private.phone_key(p_phone); r app_private.permohonan_draf; ok boolean;
begin
  if k is null or not app_private.pin_valid(p_pin) then return app_private.err('Masukkan no. telefon dan PIN 6 digit.'); end if;
  if app_private.pin_locked(k) then return app_private.err('Terlalu banyak PIN salah. Cuba lagi selepas 15 minit.'); end if;
  select * into r from app_private.permohonan_draf where phone = k and updated_at > now() - interval '30 days';
  ok := found and extensions.crypt(p_pin, r.pin_hash) = r.pin_hash;
  perform app_private.pin_record(k, ok);
  if not ok then return app_private.err('Draf tidak dijumpai, atau no. telefon / PIN salah.'); end if;
  return jsonb_build_object('ok', true, 'details', r.details, 'step', r.step, 'updated_at', r.updated_at);
end $$;

-- Semak status: draf + permohonan yang dihantar dengan no. telefon & PIN ini.
create or replace function public.permohonan_status(p_phone text, p_pin text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare k text := app_private.phone_key(p_phone); d app_private.permohonan_draf; draf_ok boolean := false; apps jsonb;
begin
  if k is null or not app_private.pin_valid(p_pin) then return app_private.err('Masukkan no. telefon dan PIN 6 digit.'); end if;
  if app_private.pin_locked(k) then return app_private.err('Terlalu banyak PIN salah. Cuba lagi selepas 15 minit.'); end if;
  select * into d from app_private.permohonan_draf where phone = k and updated_at > now() - interval '30 days';
  draf_ok := found and extensions.crypt(p_pin, d.pin_hash) = d.pin_hash;
  select coalesce(jsonb_agg(jsonb_build_object(
           'ref', upper(left(a.id::text, 8)),
           'tarikh', a.created_at,
           'kereta', a.car_interest,
           'dokumen', jsonb_array_length(coalesce(a.documents, '[]'::jsonb)),
           'status', case when a.deleted_at is not null then 'ditutup'
                          when a.read_at is not null then 'disemak' else 'diterima' end)
         order by a.created_at desc), '[]'::jsonb)
    into apps
    from app_private.permohonan_pin p
    join public.buyer_applications a on a.id = p.application_id
   where p.phone = k and extensions.crypt(p_pin, p.pin_hash) = p.pin_hash;
  perform app_private.pin_record(k, draf_ok or jsonb_array_length(apps) > 0);
  if not (draf_ok or jsonb_array_length(apps) > 0) then
    return app_private.err('Tiada rekod untuk no. telefon dan PIN ini.'); end if;
  return jsonb_build_object('ok', true,
    'draf', case when draf_ok then jsonb_build_object('updated_at', d.updated_at, 'step', d.step) else null end,
    'permohonan', apps);
end $$;

-- Hantar permohonan dengan PIN (untuk semak status). Draf dipadam selepas berjaya.
create or replace function public.submit_buyer_application_v2(p_details jsonb, p_consent boolean, p_pin text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid; k text := app_private.phone_key(p_details->>'tel');
begin
  if not app_private.pin_valid(p_pin) then raise exception 'PIN mesti 6 digit.'; end if;
  if k is null then raise exception 'No. telefon tidak sah.'; end if;
  v_id := public.submit_buyer_application(p_details, p_consent);
  insert into app_private.permohonan_pin (application_id, phone, pin_hash)
  values (v_id, k, extensions.crypt(p_pin, extensions.gen_salt('bf', 8)));
  delete from app_private.permohonan_draf d where d.phone = k and extensions.crypt(p_pin, d.pin_hash) = d.pin_hash;
  return v_id;
end $$;

revoke all on function app_private.phone_key(text), app_private.pin_valid(text), app_private.pin_locked(text),
                       app_private.pin_record(text, boolean), app_private.err(text) from public, anon, authenticated;
revoke all on function public.permohonan_draf_simpan(text, text, jsonb, int), public.permohonan_draf_buka(text, text),
                       public.permohonan_status(text, text), public.submit_buyer_application_v2(jsonb, boolean, text) from public;
grant execute on function public.permohonan_draf_simpan(text, text, jsonb, int), public.permohonan_draf_buka(text, text),
                          public.permohonan_status(text, text), public.submit_buyer_application_v2(jsonb, boolean, text) to anon, authenticated;

commit;
