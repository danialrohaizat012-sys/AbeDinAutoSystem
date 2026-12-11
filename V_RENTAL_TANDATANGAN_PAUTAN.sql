-- Sewa: customer tandatangan sendiri melalui pautan bila agen isi borang (projek Sewa: abqrgiebeoyzowvxeggj).
-- Agen hantar borang tanpa tandatangan -> pautan rahsia (token dijana di peranti, DB simpan hash sahaja)
-- -> customer buka tandatangan.html, baca perjanjian & T&C, tandatangan -> disimpan.
-- Perjanjian tidak boleh Disahkan / dikongsi selagi belum ditandatangani.

alter table public.sewa_agreements alter column tandatangan drop not null;
alter table public.sewa_agreements
  add column if not exists tandatangan_at timestamptz,
  add column if not exists tandatangan_cara text check (tandatangan_cara is null or tandatangan_cara in ('borang','pautan')),
  add column if not exists sign_token_hash bytea;
set local session_replication_role = replica; -- isi data lama tanpa trigger
update public.sewa_agreements set tandatangan_at = created_at, tandatangan_cara = 'borang'
 where tandatangan is not null and tandatangan_at is null;
set local session_replication_role = origin;

-- Paparan pelanggan (dikongsi oleh get_perjanjian & get_sewa_tandatangan)
create or replace function public.sewa_paparan_pelanggan(a public.sewa_agreements)
 returns jsonb language sql stable security definer set search_path to 'public'
as $function$
  select case when a.jenis_harga = 'agen' and a.harga_jual_agen is not null
    then b || jsonb_build_object('caj_sewa', a.harga_jual_agen, 'caj_hantar', null, 'tambahan_masa', null,
           'imbuhan_perlindungan', null, 'jumlah', a.harga_jual_agen,
           'melalui_agen', coalesce(a.nama_agen, 'Agen'), 'telefon_agen', a.telefon_agen,
           'deposit_dibayar_at', null, 'penuh_dibayar_at', null)
    else b end
  from (select to_jsonb(a) - 'docs' - 'share_token' - 'nota_staf' - 'updated_by' - 'kereta_id' - 'jenis_harga' - 'nama_agen'
                 - 'deposit_oleh' - 'penuh_oleh' - 'deposit_pulang_oleh' - 'deposit_resit' - 'penuh_resit'
                 - 'harga_jual_agen' - 'telefon_agen' - 'sign_token_hash' as b) x;
$function$;
revoke all on function public.sewa_paparan_pelanggan(public.sewa_agreements) from public, anon, authenticated;

create or replace function public.get_perjanjian(p_token uuid)
 returns jsonb language sql stable security definer set search_path to 'public'
as $function$
  select public.sewa_paparan_pelanggan(a) from public.sewa_agreements a
  where a.share_token = p_token and a.status in ('disahkan','selesai') and a.tandatangan is not null;
$function$;

create or replace function public.sewa_agreements_guard()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
declare
  r   text := public.sewa_role();
  nw  public.sewa_agreements := new;
begin
  -- Laluan khas: customer tandatangan melalui pautan (hanya dari submit_sewa_tandatangan)
  if current_setting('sewa.tandatangan_pelanggan', true) = 'ya' then
    if old.tandatangan is not null then raise exception 'Perjanjian ini sudah ditandatangani.'; end if;
    new := old;
    new.tandatangan := nw.tandatangan; new.tandatangan_at := now(); new.tandatangan_cara := 'pautan';
    new.sign_token_hash := null; new.updated_at := now();
    return new;
  end if;
  if r is null then raise exception 'Tiada akses modul Sewa.'; end if;
  if r <> 'owner' then
    new := old;
    new.status := nw.status;                 new.nota_staf := nw.nota_staf;
    new.kereta_id := nw.kereta_id;           new.jenis_harga := nw.jenis_harga;
    new.nama_agen := nw.nama_agen;           new.model := nw.model;
    new.harga_jual_agen := nw.harga_jual_agen; new.telefon_agen := nw.telefon_agen;
    new.kumpulan := nw.kumpulan;             new.no_pendaftaran := nw.no_pendaftaran;
    new.ambil_jarak := nw.ambil_jarak;       new.ambil_minyak := nw.ambil_minyak;
    new.pulang_jarak := nw.pulang_jarak;     new.pulang_minyak := nw.pulang_minyak;
    new.sewa_hari := nw.sewa_hari;           new.caj_sewa := nw.caj_sewa;
    new.caj_hantar := nw.caj_hantar;         new.tambahan_masa := nw.tambahan_masa;
    new.imbuhan_perlindungan := nw.imbuhan_perlindungan;
    new.jumlah := nw.jumlah;                 new.deposit := nw.deposit;
    new.aksesori := nw.aksesori;             new.remark_admin := nw.remark_admin;
    new.pilihan_bayaran := nw.pilihan_bayaran;
    new.deposit_dibayar_at := nw.deposit_dibayar_at; new.deposit_kaedah := nw.deposit_kaedah; new.deposit_oleh := nw.deposit_oleh;
    new.penuh_dibayar_at := nw.penuh_dibayar_at;     new.penuh_kaedah := nw.penuh_kaedah;     new.penuh_oleh := nw.penuh_oleh;
    new.deposit_resit := nw.deposit_resit; new.penuh_resit := nw.penuh_resit;
    new.deposit_pulang_at := nw.deposit_pulang_at;   new.deposit_pulang_oleh := nw.deposit_pulang_oleh;
  end if;
  new.share_token := coalesce(old.share_token, nw.share_token);
  new.id := old.id; new.ref_no := old.ref_no; new.created_at := old.created_at;
  new.tandatangan := old.tandatangan; new.terma_snapshot := old.terma_snapshot;
  new.tandatangan_at := old.tandatangan_at; new.tandatangan_cara := old.tandatangan_cara;
  if coalesce(current_setting('sewa.pautan_baru', true), '') <> 'ya' then new.sign_token_hash := old.sign_token_hash; end if;
  if new.tandatangan is null and new.status in ('disahkan','selesai') and new.status is distinct from old.status then
    raise exception 'Customer belum menandatangani perjanjian. Hantar pautan tandatangan kepada customer dahulu.';
  end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $function$;

create or replace function public.submit_sewa(p jsonb)
 returns text language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_kereta text; v_plat text;
  v_id uuid; v_ref text; v_jenis text := p->>'jenis_sewa'; v_docs jsonb := '{}'::jsonb; k text; v_path text; f text;
  v_agen boolean := coalesce((p->>'is_agen')::boolean, false);
  v_nama_agen text := nullif(left(btrim(coalesce(p->>'nama_agen', '')), 120), '');
  v_tel_agen text := nullif(left(btrim(coalesce(p->>'telefon_agen', '')), 30), '');
  v_harga_agen numeric;
  v_kemudian boolean := v_agen and coalesce((p->>'tandatangan_kemudian')::boolean, false);
  v_sig text; v_hash bytea;
begin
  begin v_id := (p->>'id')::uuid; exception when others then raise exception 'ID borang tidak sah.'; end;
  if exists (select 1 from public.sewa_agreements where id = v_id) then raise exception 'Borang ini sudah dihantar.'; end if;
  foreach f in array array['jenis_sewa','nama','email','telefon','no_kp','alamat','bandar','negeri','poskod',
    'negara','model','ambil_lokasi','ambil_tarikh','ambil_masa','pulang_lokasi','pulang_tarikh','pulang_masa'] loop
    if coalesce(btrim(p->>f), '') = '' then raise exception 'Sila lengkapkan medan: %', f; end if;
  end loop;
  if v_kemudian then
    if coalesce(p->>'sign_token', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then
      raise exception 'Pautan tandatangan tidak sah. Sila muat semula borang.'; end if;
    v_hash := pg_catalog.sha256(pg_catalog.convert_to(p->>'sign_token', 'UTF8'));
  else
    v_sig := p->>'tandatangan';
    if coalesce(btrim(v_sig), '') = '' then raise exception 'Sila lengkapkan medan: tandatangan'; end if;
  end if;
  if v_agen and v_nama_agen is null then raise exception 'Sila masukkan nama agen / syarikat.'; end if;
  if v_agen then
    begin v_harga_agen := round(nullif(btrim(coalesce(p->>'harga_jual_agen', '')), '')::numeric, 2);
    exception when others then raise exception 'Harga sewa agen tidak sah.'; end;
    if v_harga_agen is null or v_harga_agen <= 0 or v_harga_agen > 1000000 then
      raise exception 'Sila masukkan harga sewa yang anda caj kepada pelanggan.'; end if;
  end if;
  if (p->>'email') !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Alamat email tidak sah.'; end if;
  if coalesce((p->>'setuju')::boolean, false) is not true then raise exception 'Sila bersetuju dengan Terma dan Syarat.'; end if;
  if (p->>'ambil_tarikh')::date < (now() at time zone 'Asia/Kuala_Lumpur')::date - 1 then raise exception 'Tarikh mula sudah lepas.'; end if;
  if v_jenis = 'pandu_sendiri' then
    if coalesce(btrim(p->>'no_lesen'), '') = '' or coalesce(p->>'lesen_luput', '') = '' then
      raise exception 'No lesen dan tarikh luput wajib untuk Pandu Sendiri.'; end if;
    if (p->>'lesen_luput')::date < (p->>'pulang_tarikh')::date then raise exception 'Lesen memandu tamat sebelum tarikh pulang.'; end if;
  end if;
  for k in select jsonb_object_keys(coalesce(p->'docs', '{}'::jsonb)) loop
    if k not in ('lesen','kp','utiliti','gambar','resit') then continue; end if;
    v_path := p->'docs'->>k;
    if v_path is null or v_path not like 'sewa/' || v_id::text || '/%' then raise exception 'Dokumen % tidak sah.', k; end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'sewa-docs' and o.name = v_path) then
      raise exception 'Dokumen % tidak ditemui. Sila muat naik semula.', k; end if;
    v_docs := v_docs || jsonb_build_object(k, v_path);
  end loop;
  if not v_docs ? 'kp' then raise exception 'Sila muat naik salinan Kad Pengenalan / Passport.'; end if;
  if v_jenis = 'pandu_sendiri' and not v_docs ? 'lesen' then raise exception 'Sila muat naik salinan lesen memandu.'; end if;
  if exists (select 1 from public.sewa_kereta where status = 'aktif' and model = btrim(p->>'model')) then
    perform 1 from public.sewa_kereta where status = 'aktif' and model = btrim(p->>'model') for update;
    select k.id, k.no_pendaftaran into v_kereta, v_plat from public.sewa_kereta k
    where k.status = 'aktif' and k.model = btrim(p->>'model')
      and not exists (select 1 from public.sewa_agreements a where a.kereta_id = k.id
        and tsrange(a.ambil_tarikh + a.ambil_masa, a.pulang_tarikh + a.pulang_masa, '[)')
         && tsrange((p->>'ambil_tarikh')::date + (p->>'ambil_masa')::time, (p->>'pulang_tarikh')::date + (p->>'pulang_masa')::time, '[)'))
    order by k.id limit 1;
    if v_kereta is null then
      raise exception 'Maaf, % sudah ditempah pada tarikh dan masa ini. Sila rujuk kalendar dan pilih tarikh atau kereta lain.', btrim(p->>'model');
    end if;
  end if;
  v_ref := 'ACR' || to_char(now() at time zone 'Asia/Kuala_Lumpur', 'YYMM') || '-' || lpad(nextval('public.sewa_ref_seq')::text, 4, '0');
  insert into public.sewa_agreements (
    id, ref_no, jenis_sewa, nama, email, telefon, no_kp, alamat, bandar, negeri, poskod, negara,
    no_lesen, lesen_luput, model, kumpulan, ambil_lokasi, ambil_tarikh, ambil_masa,
    pulang_lokasi, pulang_tarikh, pulang_masa, remark, docs, tandatangan, tandatangan_at, tandatangan_cara, sign_token_hash,
    terma_snapshot, jenis_harga, nama_agen, harga_jual_agen, telefon_agen, pilihan_bayaran, kereta_id, no_pendaftaran)
  values (
    v_id, v_ref, v_jenis, btrim(p->>'nama'), lower(btrim(p->>'email')), btrim(p->>'telefon'),
    upper(btrim(p->>'no_kp')), btrim(p->>'alamat'), btrim(p->>'bandar'), btrim(p->>'negeri'),
    btrim(p->>'poskod'), btrim(p->>'negara'),
    nullif(upper(btrim(p->>'no_lesen')), ''), nullif(p->>'lesen_luput', '')::date,
    btrim(p->>'model'), nullif(btrim(p->>'kumpulan'), ''),
    btrim(p->>'ambil_lokasi'), (p->>'ambil_tarikh')::date, (p->>'ambil_masa')::time,
    btrim(p->>'pulang_lokasi'), (p->>'pulang_tarikh')::date, (p->>'pulang_masa')::time,
    nullif(btrim(p->>'remark'), ''), v_docs, v_sig,
    case when v_sig is not null then now() end, case when v_sig is not null then 'borang' end, v_hash,
    public.get_sewa_terma(),
    case when v_agen then 'agen' else 'customer' end, case when v_agen then v_nama_agen end,
    case when v_agen then v_harga_agen end, case when v_agen then v_tel_agen end,
    case when p->>'pilihan_bayaran' in ('deposit','penuh') then p->>'pilihan_bayaran' end, v_kereta, v_plat);
  return v_ref;
end $function$;

-- Halaman tandatangan customer: baca perjanjian (belum ditandatangani sahaja)
create or replace function public.get_sewa_tandatangan(p_ref text, p_token uuid)
 returns jsonb language sql stable security definer set search_path to 'public'
as $function$
  select public.sewa_paparan_pelanggan(a) from public.sewa_agreements a
  where p_token is not null and length(p_ref) between 1 and 40
    and a.ref_no = upper(btrim(p_ref)) and a.tandatangan is null and a.status <> 'batal'
    and a.sign_token_hash = pg_catalog.sha256(pg_catalog.convert_to(p_token::text, 'UTF8'))
  limit 1;
$function$;

create or replace function public.submit_sewa_tandatangan(p_ref text, p_token uuid, p_sig text, p_setuju boolean)
 returns text language plpgsql security definer set search_path to 'public'
as $function$
declare v_id uuid;
begin
  if p_setuju is not true then raise exception 'Sila bersetuju dengan Terma dan Syarat.'; end if;
  if coalesce(p_sig, '') not like 'data:image/png;base64,%' or length(p_sig) >= 250000 then raise exception 'Tandatangan tidak sah. Sila cuba lagi.'; end if;
  select a.id into v_id from public.sewa_agreements a
   where p_token is not null and a.ref_no = upper(btrim(coalesce(p_ref, ''))) and a.tandatangan is null and a.status <> 'batal'
     and a.sign_token_hash = pg_catalog.sha256(pg_catalog.convert_to(p_token::text, 'UTF8'))
   for update;
  if v_id is null then raise exception 'Pautan tandatangan tidak sah atau sudah digunakan.'; end if;
  perform set_config('sewa.tandatangan_pelanggan', 'ya', true);
  update public.sewa_agreements set tandatangan = p_sig where id = v_id;
  perform set_config('sewa.tandatangan_pelanggan', '', true);
  return upper(btrim(p_ref));
end $function$;

-- Dashboard: jana pautan tandatangan baharu (token dijana di peranti staff)
create or replace function public.sewa_pautan_tandatangan(p_id uuid, p_token uuid)
 returns text language plpgsql security definer set search_path to 'public'
as $function$
declare v_ref text; v_sig text;
begin
  if public.sewa_role() is null then raise exception 'Tiada akses modul Sewa.'; end if;
  if p_token is null or p_token::text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then raise exception 'Token tidak sah.'; end if;
  select ref_no, tandatangan into v_ref, v_sig from public.sewa_agreements where id = p_id;
  if not found then raise exception 'Perjanjian tidak ditemui.'; end if;
  if v_sig is not null then raise exception 'Perjanjian ini sudah ditandatangani.'; end if;
  perform set_config('sewa.pautan_baru', 'ya', true);
  update public.sewa_agreements set sign_token_hash = pg_catalog.sha256(pg_catalog.convert_to(p_token::text, 'UTF8')) where id = p_id;
  perform set_config('sewa.pautan_baru', '', true);
  return v_ref;
end $function$;

revoke all on function public.get_sewa_tandatangan(text, uuid) from public;
revoke all on function public.submit_sewa_tandatangan(text, uuid, text, boolean) from public;
revoke all on function public.sewa_pautan_tandatangan(uuid, uuid) from public, anon;
grant execute on function public.get_sewa_tandatangan(text, uuid) to anon, authenticated;
grant execute on function public.submit_sewa_tandatangan(text, uuid, text, boolean) to anon, authenticated;
grant execute on function public.sewa_pautan_tandatangan(uuid, uuid) to authenticated;
