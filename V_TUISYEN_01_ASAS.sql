-- Sistem Tuisyen (Tuition Centre Command Center) — jadual asas, berbilang pusat
-- Projek Supabase: abedinauto's Project (abqrgiebeoyzowvxeggj)

create or replace function public.tu_digits(t text) returns text
language sql immutable as $$
  select case when d like '60%' then substr(d, 2) else d end
  from (select regexp_replace(coalesce(t, ''), '\D', '', 'g') as d) x
$$;

create table if not exists public.tu_pusat (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  nama text not null,
  telefon text,
  alamat text,
  mod_bayaran text not null default 'manual' check (mod_bayaran in ('manual','simulasi','toyyibpay')),
  maklumat_bayaran text,
  pakej text not null default 'percubaan',
  tamat_percubaan date default (current_date + 14),
  dicipta timestamptz not null default now()
);

create table if not exists public.tu_ahli (
  id uuid primary key default gen_random_uuid(),
  pusat_id uuid not null references public.tu_pusat(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  peranan text not null check (peranan in ('pemilik','guru','ibubapa')),
  nama text not null,
  email text,
  tel text,
  aktif boolean not null default true,
  dicipta timestamptz not null default now(),
  unique (pusat_id, user_id)
);

create table if not exists public.tu_kelas (
  id uuid primary key default gen_random_uuid(),
  pusat_id uuid not null references public.tu_pusat(id) on delete cascade,
  nama text not null,
  hari int not null check (hari between 0 and 6),
  masa text,
  yuran numeric(10,2) not null default 0 check (yuran >= 0),
  guru_id uuid references public.tu_ahli(id) on delete set null,
  pautan_online text,
  aktif boolean not null default true,
  dicipta timestamptz not null default now()
);

create table if not exists public.tu_pelajar (
  id uuid primary key default gen_random_uuid(),
  pusat_id uuid not null references public.tu_pusat(id) on delete cascade,
  kelas_id uuid references public.tu_kelas(id) on delete set null,
  nama text not null,
  sekolah text,
  wali text not null,
  tel text not null,
  mula text not null check (mula ~ '^\d{4}-\d{2}$'),
  aktif boolean not null default true,
  dicipta timestamptz not null default now()
);

create table if not exists public.tu_bayaran (
  id uuid primary key default gen_random_uuid(),
  pusat_id uuid not null references public.tu_pusat(id) on delete cascade,
  pelajar_id uuid not null references public.tu_pelajar(id) on delete cascade,
  bulan text not null check (bulan ~ '^\d{4}-\d{2}$'),
  amaun numeric(10,2) not null check (amaun > 0),
  tarikh date not null default current_date,
  cara text not null default 'Tunai',
  no_resit text not null,
  rujukan text,
  dicipta_oleh uuid default auth.uid(),
  dicipta timestamptz not null default now()
);

create table if not exists public.tu_kehadiran (
  pusat_id uuid not null references public.tu_pusat(id) on delete cascade,
  kelas_id uuid not null references public.tu_kelas(id) on delete cascade,
  tarikh date not null,
  pelajar_id uuid not null references public.tu_pelajar(id) on delete cascade,
  status text not null check (status in ('H','T')),
  primary key (kelas_id, tarikh, pelajar_id)
);

create table if not exists public.tu_ujian (
  id uuid primary key default gen_random_uuid(),
  pusat_id uuid not null references public.tu_pusat(id) on delete cascade,
  kelas_id uuid not null references public.tu_kelas(id) on delete cascade,
  bulan text not null check (bulan ~ '^\d{4}-\d{2}$'),
  nama text not null,
  dicipta timestamptz not null default now()
);

create table if not exists public.tu_markah (
  ujian_id uuid not null references public.tu_ujian(id) on delete cascade,
  pelajar_id uuid not null references public.tu_pelajar(id) on delete cascade,
  pusat_id uuid not null references public.tu_pusat(id) on delete cascade,
  skor int not null check (skor between 0 and 100),
  primary key (ujian_id, pelajar_id)
);

create table if not exists public.tu_ulasan (
  pelajar_id uuid not null references public.tu_pelajar(id) on delete cascade,
  bulan text not null check (bulan ~ '^\d{4}-\d{2}$'),
  pusat_id uuid not null references public.tu_pusat(id) on delete cascade,
  teks text not null,
  dikemas timestamptz not null default now(),
  primary key (pelajar_id, bulan)
);

create table if not exists public.tu_pendaftaran (
  id uuid primary key default gen_random_uuid(),
  pusat_id uuid not null references public.tu_pusat(id) on delete cascade,
  nama text not null,
  sekolah text,
  kelas_id uuid references public.tu_kelas(id) on delete set null,
  wali text not null,
  tel text not null,
  emel text,
  catatan text,
  status text not null default 'baru' check (status in ('baru','lulus','tolak')),
  pelajar_id uuid references public.tu_pelajar(id) on delete set null,
  dicipta timestamptz not null default now()
);

create table if not exists public.tu_akses (
  pusat_id uuid not null references public.tu_pusat(id) on delete cascade,
  tel_digits text not null,
  kod text not null,
  digunakan_oleh uuid references auth.users(id) on delete set null,
  dicipta timestamptz not null default now(),
  primary key (pusat_id, tel_digits)
);

create index if not exists tu_ahli_user on public.tu_ahli(user_id);
create index if not exists tu_kelas_pusat on public.tu_kelas(pusat_id);
create index if not exists tu_pelajar_pusat on public.tu_pelajar(pusat_id);
create index if not exists tu_pelajar_tel on public.tu_pelajar(pusat_id, public.tu_digits(tel));
create index if not exists tu_bayaran_pusat on public.tu_bayaran(pusat_id, pelajar_id);
create index if not exists tu_kehadiran_pusat on public.tu_kehadiran(pusat_id, tarikh);
create index if not exists tu_ujian_pusat on public.tu_ujian(pusat_id, bulan);
create index if not exists tu_markah_pusat on public.tu_markah(pusat_id);
create index if not exists tu_pendaftaran_pusat on public.tu_pendaftaran(pusat_id, status);

-- ===== Fungsi peranan (security definer supaya RLS tidak berpusing) =====
create or replace function public.tu_peranan(p uuid) returns text
language sql stable security definer set search_path = public as $$
  select peranan from tu_ahli where pusat_id = p and user_id = auth.uid() and aktif limit 1
$$;

create or replace function public.tu_pemilik(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.tu_peranan(p) = 'pemilik', false)
$$;

create or replace function public.tu_staf(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.tu_peranan(p) in ('pemilik','guru'), false)
$$;

create or replace function public.tu_ahli_pusat(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.tu_peranan(p) is not null
$$;

-- pemilik, atau guru yang ditugaskan kepada kelas ini
create or replace function public.tu_boleh_kelas(k uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from tu_kelas c
    where c.id = k and (
      public.tu_pemilik(c.pusat_id)
      or exists (select 1 from tu_ahli a where a.id = c.guru_id and a.user_id = auth.uid() and a.aktif)
    )
  )
$$;

-- ibu bapa kepada pelajar ini (padan nombor telefon)
create or replace function public.tu_anak(s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from tu_pelajar p
    join tu_ahli a on a.pusat_id = p.pusat_id and a.user_id = auth.uid()
      and a.peranan = 'ibubapa' and a.aktif
    where p.id = s and public.tu_digits(p.tel) = a.tel
  )
$$;

-- ===== RLS =====
alter table public.tu_pusat enable row level security;
alter table public.tu_ahli enable row level security;
alter table public.tu_kelas enable row level security;
alter table public.tu_pelajar enable row level security;
alter table public.tu_bayaran enable row level security;
alter table public.tu_kehadiran enable row level security;
alter table public.tu_ujian enable row level security;
alter table public.tu_markah enable row level security;
alter table public.tu_ulasan enable row level security;
alter table public.tu_pendaftaran enable row level security;
alter table public.tu_akses enable row level security;

create policy tu_pusat_baca on public.tu_pusat for select to authenticated using (public.tu_ahli_pusat(id));
create policy tu_pusat_ubah on public.tu_pusat for update to authenticated using (public.tu_pemilik(id)) with check (public.tu_pemilik(id));

create policy tu_ahli_baca on public.tu_ahli for select to authenticated using (user_id = auth.uid() or public.tu_staf(pusat_id));
create policy tu_ahli_ubah on public.tu_ahli for update to authenticated using (public.tu_pemilik(pusat_id) and user_id <> auth.uid()) with check (public.tu_pemilik(pusat_id));
create policy tu_ahli_padam on public.tu_ahli for delete to authenticated using (public.tu_pemilik(pusat_id) and user_id <> auth.uid());

create policy tu_kelas_baca on public.tu_kelas for select to authenticated using (public.tu_ahli_pusat(pusat_id));
create policy tu_kelas_tulis on public.tu_kelas for all to authenticated using (public.tu_pemilik(pusat_id)) with check (public.tu_pemilik(pusat_id));

create policy tu_pelajar_baca on public.tu_pelajar for select to authenticated using (public.tu_staf(pusat_id) or public.tu_anak(id));
create policy tu_pelajar_tulis on public.tu_pelajar for all to authenticated using (public.tu_pemilik(pusat_id)) with check (public.tu_pemilik(pusat_id));

create policy tu_bayaran_baca on public.tu_bayaran for select to authenticated using (public.tu_pemilik(pusat_id) or public.tu_anak(pelajar_id));
create policy tu_bayaran_tulis on public.tu_bayaran for all to authenticated using (public.tu_pemilik(pusat_id)) with check (public.tu_pemilik(pusat_id));

create policy tu_kehadiran_baca on public.tu_kehadiran for select to authenticated using (public.tu_staf(pusat_id) or public.tu_anak(pelajar_id));
create policy tu_kehadiran_tulis on public.tu_kehadiran for all to authenticated using (public.tu_boleh_kelas(kelas_id)) with check (public.tu_boleh_kelas(kelas_id));

create policy tu_ujian_baca on public.tu_ujian for select to authenticated using (public.tu_ahli_pusat(pusat_id));
create policy tu_ujian_tulis on public.tu_ujian for all to authenticated using (public.tu_boleh_kelas(kelas_id)) with check (public.tu_boleh_kelas(kelas_id));

create policy tu_markah_baca on public.tu_markah for select to authenticated using (public.tu_staf(pusat_id) or public.tu_anak(pelajar_id));
create policy tu_markah_tulis on public.tu_markah for all to authenticated
  using (exists (select 1 from public.tu_ujian u where u.id = ujian_id and public.tu_boleh_kelas(u.kelas_id)))
  with check (exists (select 1 from public.tu_ujian u where u.id = ujian_id and u.pusat_id = tu_markah.pusat_id and public.tu_boleh_kelas(u.kelas_id)));

create policy tu_ulasan_baca on public.tu_ulasan for select to authenticated using (public.tu_staf(pusat_id) or public.tu_anak(pelajar_id));
create policy tu_ulasan_tulis on public.tu_ulasan for all to authenticated using (public.tu_staf(pusat_id)) with check (public.tu_staf(pusat_id));

create policy tu_pendaftaran_baca on public.tu_pendaftaran for select to authenticated using (public.tu_pemilik(pusat_id));
create policy tu_pendaftaran_ubah on public.tu_pendaftaran for update to authenticated using (public.tu_pemilik(pusat_id)) with check (public.tu_pemilik(pusat_id));
create policy tu_pendaftaran_padam on public.tu_pendaftaran for delete to authenticated using (public.tu_pemilik(pusat_id));

create policy tu_akses_baca on public.tu_akses for select to authenticated using (public.tu_pemilik(pusat_id));

-- ===== Kod akses ibu bapa dijana automatik untuk setiap nombor telefon =====
create or replace function public.tu_jana_akses() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into tu_akses (pusat_id, tel_digits, kod)
  values (new.pusat_id, public.tu_digits(new.tel), lpad((floor(random() * 1000000))::int::text, 6, '0'))
  on conflict do nothing;
  return new;
end $$;

drop trigger if exists tu_pelajar_akses on public.tu_pelajar;
create trigger tu_pelajar_akses after insert or update of tel on public.tu_pelajar
for each row execute function public.tu_jana_akses();

-- ===== RPC awam: borang pendaftaran =====
create or replace function public.tu_borang(p_slug text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'pusat', json_build_object('id', p.id, 'nama', p.nama, 'telefon', p.telefon),
    'kelas', coalesce((select json_agg(json_build_object('id', k.id, 'nama', k.nama, 'hari', k.hari, 'masa', k.masa, 'yuran', k.yuran) order by k.nama)
                       from tu_kelas k where k.pusat_id = p.id and k.aktif), '[]'::json))
  from tu_pusat p where p.slug = lower(p_slug)
$$;

create or replace function public.tu_hantar_daftar(p_slug text, p_nama text, p_sekolah text, p_kelas uuid, p_wali text, p_tel text, p_emel text, p_catatan text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_pusat uuid; v_id uuid;
begin
  select id into v_pusat from tu_pusat where slug = lower(p_slug);
  if v_pusat is null then raise exception 'Pusat tidak dijumpai'; end if;
  if length(trim(coalesce(p_nama,''))) < 2 or length(trim(coalesce(p_wali,''))) < 2 then raise exception 'Nama tidak lengkap'; end if;
  if length(public.tu_digits(p_tel)) < 9 or length(public.tu_digits(p_tel)) > 12 then raise exception 'Nombor telefon tidak sah'; end if;
  if p_kelas is not null and not exists (select 1 from tu_kelas where id = p_kelas and pusat_id = v_pusat) then raise exception 'Kelas tidak sah'; end if;
  if (select count(*) from tu_pendaftaran where pusat_id = v_pusat and status = 'baru' and public.tu_digits(tel) = public.tu_digits(p_tel)) >= 5 then
    raise exception 'Terlalu banyak permohonan daripada nombor ini';
  end if;
  insert into tu_pendaftaran (pusat_id, nama, sekolah, kelas_id, wali, tel, emel, catatan)
  values (v_pusat, left(trim(p_nama),120), left(trim(p_sekolah),160), p_kelas, left(trim(p_wali),120), left(trim(p_tel),20), left(trim(p_emel),120), left(trim(p_catatan),500))
  returning id into v_id;
  return v_id;
end $$;

-- ===== RPC ibu bapa: bayaran (mod simulasi sahaja buat masa ini) =====
create or replace function public.tu_ibubapa_bayar(p_pelajar uuid, p_baris jsonb, p_cara text, p_rujukan text)
returns text language plpgsql security definer set search_path = public as $$
declare v_pusat uuid; v_mod text; v_no text; r jsonb;
begin
  if not public.tu_anak(p_pelajar) then raise exception 'Tiada akses'; end if;
  select s.pusat_id, p.mod_bayaran into v_pusat, v_mod from tu_pelajar s join tu_pusat p on p.id = s.pusat_id where s.id = p_pelajar;
  if v_mod <> 'simulasi' then raise exception 'Bayaran online belum diaktifkan oleh pusat'; end if;
  v_no := 'R' || to_char(now(), 'YYMMDD') || upper(substr(md5(random()::text), 1, 4));
  for r in select * from jsonb_array_elements(p_baris) loop
    insert into tu_bayaran (pusat_id, pelajar_id, bulan, amaun, cara, no_resit, rujukan)
    values (v_pusat, p_pelajar, r->>'bulan', (r->>'amaun')::numeric, left(p_cara,60), v_no, left(p_rujukan,60));
  end loop;
  return v_no;
end $$;

revoke all on function public.tu_borang(text) from public;
revoke all on function public.tu_hantar_daftar(text,text,text,uuid,text,text,text,text) from public;
revoke all on function public.tu_ibubapa_bayar(uuid,jsonb,text,text) from public;
grant execute on function public.tu_borang(text) to anon, authenticated;
grant execute on function public.tu_hantar_daftar(text,text,text,uuid,text,text,text,text) to anon, authenticated;
grant execute on function public.tu_ibubapa_bayar(uuid,jsonb,text,text) to authenticated;

-- ===== tuisyen_02_keselamatan =====
alter function public.tu_digits(text) set search_path = public;
revoke all on function public.tu_peranan(uuid) from public, anon;
revoke all on function public.tu_pemilik(uuid) from public, anon;
revoke all on function public.tu_staf(uuid) from public, anon;
revoke all on function public.tu_ahli_pusat(uuid) from public, anon;
revoke all on function public.tu_boleh_kelas(uuid) from public, anon;
revoke all on function public.tu_anak(uuid) from public, anon;
grant execute on function public.tu_peranan(uuid), public.tu_pemilik(uuid), public.tu_staf(uuid), public.tu_ahli_pusat(uuid), public.tu_boleh_kelas(uuid), public.tu_anak(uuid) to authenticated;
revoke all on function public.tu_jana_akses() from public, anon, authenticated;
revoke execute on function public.tu_ibubapa_bayar(uuid,jsonb,text,text) from anon;
