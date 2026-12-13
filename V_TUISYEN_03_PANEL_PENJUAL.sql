-- Sistem Tuisyen — panel penjual (pemilik platform)

alter table public.tu_pusat add column if not exists status text not null default 'aktif' check (status in ('aktif','gantung'));
alter table public.tu_pusat add column if not exists langganan_tamat date;
alter table public.tu_pusat add column if not exists harga_bulanan numeric(10,2);
alter table public.tu_pusat add column if not exists catatan_admin text;

create table if not exists public.tu_platform_admin (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text,
  dicipta timestamptz not null default now()
);
alter table public.tu_platform_admin enable row level security;

create table if not exists public.tu_langganan_bayaran (
  id uuid primary key default gen_random_uuid(),
  pusat_id uuid not null references public.tu_pusat(id) on delete cascade,
  amaun numeric(10,2) not null check (amaun > 0),
  bulan int not null check (bulan between 1 and 36),
  pakej text not null,
  dari date not null,
  hingga date not null,
  cara text,
  catatan text,
  dicipta_oleh uuid default auth.uid(),
  dicipta timestamptz not null default now()
);
alter table public.tu_langganan_bayaran enable row level security;

-- Pemilik pusat hanya boleh ubah maklumat pusat sendiri, bukan pakej / status / tarikh langganan
revoke update on public.tu_pusat from authenticated, anon;
grant update (nama, telefon, alamat, mod_bayaran, maklumat_bayaran) on public.tu_pusat to authenticated;

-- Pusat digantung: semua peranan hilang akses
create or replace function public.tu_peranan(p uuid) returns text
language sql stable security definer set search_path = public as $$
  select a.peranan from tu_ahli a join tu_pusat s on s.id = a.pusat_id
  where a.pusat_id = p and a.user_id = auth.uid() and a.aktif and s.status = 'aktif' limit 1
$$;

create or replace function public.tu_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from tu_platform_admin where user_id = auth.uid())
$$;

create or replace function public.tu_saya_status() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'admin', public.tu_is_admin(),
    'digantung', coalesce((select json_agg(s.nama) from tu_ahli a join tu_pusat s on s.id = a.pusat_id
                           where a.user_id = auth.uid() and a.aktif and s.status = 'gantung'), '[]'::json))
$$;

create or replace function public.tu_admin_senarai() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.tu_is_admin() then raise exception 'Tiada akses'; end if;
  return coalesce((select json_agg(x order by x.dicipta desc) from (
    select p.id, p.nama, p.slug, p.telefon, p.dicipta, p.pakej, p.tamat_percubaan, p.langganan_tamat,
           p.harga_bulanan, p.status, p.catatan_admin,
           (select json_build_object('nama', a.nama, 'email', a.email, 'tel', a.tel) from tu_ahli a
             where a.pusat_id = p.id and a.peranan = 'pemilik' order by a.dicipta limit 1) as pemilik,
           (select count(*) from tu_pelajar s where s.pusat_id = p.id and s.aktif) as pelajar,
           (select count(*) from tu_ahli a where a.pusat_id = p.id and a.peranan = 'guru' and a.aktif) as guru,
           (select count(*) from tu_ahli a where a.pusat_id = p.id and a.peranan = 'ibubapa') as ibubapa,
           (select count(*) from tu_kelas k where k.pusat_id = p.id and k.aktif) as kelas,
           greatest((select max(dicipta) from tu_bayaran b where b.pusat_id = p.id),
                    (select max(tarikh)::timestamptz from tu_kehadiran h where h.pusat_id = p.id),
                    (select max(dicipta) from tu_pelajar s where s.pusat_id = p.id)) as aktiviti,
           (select coalesce(sum(amaun),0) from tu_langganan_bayaran l where l.pusat_id = p.id) as jumlah_bayar
    from tu_pusat p) x), '[]'::json);
end $$;

create or replace function public.tu_admin_kemas(p_pusat uuid, p_pakej text, p_harga numeric, p_tamat_percubaan date, p_langganan_tamat date, p_status text, p_catatan text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.tu_is_admin() then raise exception 'Tiada akses'; end if;
  if p_pakej not in ('percubaan','asas','pro','premium') then raise exception 'Pakej tidak sah'; end if;
  if p_status not in ('aktif','gantung') then raise exception 'Status tidak sah'; end if;
  update tu_pusat set pakej = p_pakej, harga_bulanan = p_harga, tamat_percubaan = p_tamat_percubaan,
    langganan_tamat = p_langganan_tamat, status = p_status, catatan_admin = nullif(trim(p_catatan), '')
  where id = p_pusat;
  if not found then raise exception 'Pusat tidak dijumpai'; end if;
end $$;

create or replace function public.tu_admin_bayar(p_pusat uuid, p_amaun numeric, p_bulan int, p_pakej text, p_cara text, p_catatan text)
returns date language plpgsql security definer set search_path = public as $$
declare v_dari date; v_hingga date; v_lama date;
begin
  if not public.tu_is_admin() then raise exception 'Tiada akses'; end if;
  if p_pakej not in ('asas','pro','premium') then raise exception 'Pakej tidak sah'; end if;
  select langganan_tamat into v_lama from tu_pusat where id = p_pusat;
  if not found then raise exception 'Pusat tidak dijumpai'; end if;
  v_dari := greatest(current_date, coalesce(v_lama + 1, current_date));
  v_hingga := (v_dari + make_interval(months => p_bulan))::date - 1;
  insert into tu_langganan_bayaran (pusat_id, amaun, bulan, pakej, dari, hingga, cara, catatan)
  values (p_pusat, p_amaun, p_bulan, p_pakej, v_dari, v_hingga, left(p_cara, 60), left(p_catatan, 300));
  update tu_pusat set pakej = p_pakej, langganan_tamat = v_hingga, status = 'aktif',
    harga_bulanan = coalesce(harga_bulanan, round(p_amaun / p_bulan, 2))
  where id = p_pusat;
  return v_hingga;
end $$;

create or replace function public.tu_admin_bayaran(p_pusat uuid) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.tu_is_admin() then raise exception 'Tiada akses'; end if;
  return coalesce((select json_agg(l order by l.dicipta desc) from tu_langganan_bayaran l where l.pusat_id = p_pusat), '[]'::json);
end $$;

create or replace function public.tu_admin_padam_bayar(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.tu_is_admin() then raise exception 'Tiada akses'; end if;
  delete from tu_langganan_bayaran where id = p_id;
end $$;

revoke all on function public.tu_is_admin() from public, anon;
revoke all on function public.tu_saya_status() from public, anon;
revoke all on function public.tu_admin_senarai() from public, anon;
revoke all on function public.tu_admin_kemas(uuid,text,numeric,date,date,text,text) from public, anon;
revoke all on function public.tu_admin_bayar(uuid,numeric,int,text,text,text) from public, anon;
revoke all on function public.tu_admin_bayaran(uuid) from public, anon;
revoke all on function public.tu_admin_padam_bayar(uuid) from public, anon;
grant execute on function public.tu_is_admin(), public.tu_saya_status(), public.tu_admin_senarai(),
  public.tu_admin_kemas(uuid,text,numeric,date,date,text,text), public.tu_admin_bayar(uuid,numeric,int,text,text,text),
  public.tu_admin_bayaran(uuid), public.tu_admin_padam_bayar(uuid) to authenticated;

-- Admin pertama: akaun yang mendaftar pusat pertama (pemilik sistem)
insert into public.tu_platform_admin (user_id, email)
select id, email from auth.users where lower(email) = 'gongbatu@gmail.com'
on conflict do nothing;
