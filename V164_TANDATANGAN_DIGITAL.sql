-- V164: Tandatangan digital (lukisan) untuk Owner, HR dan staff.
-- 1) Setiap pengguna daftar SATU tandatangan (hr_my_signatures) dan guna semula pada semua dokumen.
-- 2) Slip gaji: tandatangan Owner, HR dan Staff disimpan sebagai salinan (snapshot) pada rekod gaji.
--    Owner & HR ditandatangani automatik semasa rekod gaji diluluskan (jika tandatangan sudah didaftar).
--    Staff menandatangani sendiri slipnya (satu ketikan) sebagai pengesahan penerimaan.
-- 3) Surat HR: tandatangan staff disalin automatik ke rekod pengesahan surat.

create table if not exists public.hr_my_signatures(
  user_id uuid primary key references public.profiles(id) on delete cascade,
  image text not null check (image ~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' and length(image) between 200 and 400000),
  updated_at timestamptz not null default now()
);
alter table public.hr_my_signatures enable row level security;
drop policy if exists my_sig_read on public.hr_my_signatures;
create policy my_sig_read on public.hr_my_signatures for select using (user_id = auth.uid() or public.att_role() = 'owner');
drop policy if exists my_sig_insert on public.hr_my_signatures;
create policy my_sig_insert on public.hr_my_signatures for insert with check (user_id = auth.uid() and public.att_role() is not null);
drop policy if exists my_sig_update on public.hr_my_signatures;
create policy my_sig_update on public.hr_my_signatures for update using (user_id = auth.uid()) with check (user_id = auth.uid());

create table if not exists public.payroll_record_signatures(
  record_id uuid not null references public.staff_payroll_records(id) on delete cascade,
  role text not null check (role in ('owner','hr','staff')),
  signer_id uuid not null references public.profiles(id),
  signer_name text not null,
  image text not null,
  signed_at timestamptz not null default now(),
  primary key(record_id, role)
);
alter table public.payroll_record_signatures enable row level security;
drop policy if exists prs_read on public.payroll_record_signatures;
create policy prs_read on public.payroll_record_signatures for select using (
  public.att_role() = 'owner' or signer_id = auth.uid()
  or exists(select 1 from public.staff_payroll_records r where r.id = record_id and r.staff_id = auth.uid()));

create or replace function public.payroll_sign(p_record uuid, p_role text)
returns public.payroll_record_signatures
language plpgsql security definer set search_path to '' as $$
declare v_uid uuid := auth.uid(); r public.staff_payroll_records%rowtype; v_img text; v_name text; v_out public.payroll_record_signatures%rowtype;
begin
  if v_uid is null or public.att_role() is null then raise exception 'Log masuk diperlukan' using errcode='42501'; end if;
  if p_role not in ('owner','hr','staff') then raise exception 'Peranan tidak sah'; end if;
  select * into r from public.staff_payroll_records where id = p_record;
  if not found then raise exception 'Rekod gaji tidak dijumpai'; end if;
  if exists(select 1 from public.staff_payroll_records x where x.supersedes_id = r.id) then raise exception 'Rekod ini sudah dipinda; tandatangan versi terkini'; end if;
  if p_role = 'owner' and public.att_role() is distinct from 'owner' then raise exception 'Owner sahaja' using errcode='42501'; end if;
  if p_role = 'hr' and (v_uid = r.staff_id or not exists(select 1 from public.hr_payroll_reviewers h where h.staff_id = v_uid and h.enabled)) then raise exception 'Penyemak HR aktif (bukan staff yang sama) diperlukan' using errcode='42501'; end if;
  if p_role = 'staff' and v_uid <> r.staff_id then raise exception 'Hanya staff berkenaan boleh menandatangani' using errcode='42501'; end if;
  select image into v_img from public.hr_my_signatures where user_id = v_uid;
  if v_img is null then raise exception 'Daftar tandatangan anda dahulu'; end if;
  select coalesce(full_name, 'Pengguna') into v_name from public.profiles where id = v_uid;
  insert into public.payroll_record_signatures(record_id, role, signer_id, signer_name, image)
  values (r.id, p_role, v_uid, v_name, v_img) on conflict (record_id, role) do nothing returning * into v_out;
  if v_out.record_id is null then raise exception 'Bahagian ini sudah ditandatangani'; end if;
  return v_out;
end $$;
revoke all on function public.payroll_sign(uuid, text) from public;
grant execute on function public.payroll_sign(uuid, text) to authenticated;

-- Senarai slip yang menunggu tandatangan HR (untuk penyemak HR aktif)
create or replace function public.payroll_hr_pending_signatures()
returns table(record_id uuid, staff_name text, pay_month date, net_sen bigint, revision int)
language plpgsql security definer set search_path to '' as $$
begin
  if auth.uid() is null or not exists(select 1 from public.hr_payroll_reviewers h where h.staff_id = auth.uid() and h.enabled) then raise exception 'Penyemak HR diperlukan' using errcode='42501'; end if;
  return query select r.id, coalesce(p.full_name, 'Staff'), r.pay_month, r.net_sen, r.revision
    from public.staff_payroll_records r join public.profiles p on p.id = r.staff_id
    where r.staff_id <> auth.uid()
      and not exists(select 1 from public.staff_payroll_records x where x.supersedes_id = r.id)
      and not exists(select 1 from public.payroll_record_signatures s where s.record_id = r.id and s.role = 'hr')
    order by r.pay_month desc, p.full_name limit 200;
end $$;
revoke all on function public.payroll_hr_pending_signatures() from public;
grant execute on function public.payroll_hr_pending_signatures() to authenticated;

-- Auto-tandatangan Owner (yang merekod) & HR (yang menghantar draf) semasa rekod gaji dicipta
create or replace function public.payroll_autosign_trg()
returns trigger language plpgsql security definer set search_path to '' as $$
declare v_hr uuid; v_img text;
begin
  select image into v_img from public.hr_my_signatures where user_id = new.recorded_by;
  if v_img is not null then
    insert into public.payroll_record_signatures(record_id, role, signer_id, signer_name, image)
    select new.id, 'owner', new.recorded_by, coalesce(p.full_name, 'Owner'), v_img from public.profiles p where p.id = new.recorded_by
    on conflict do nothing;
  end if;
  select s.submitted_by into v_hr from public.hr_payroll_submissions s
    where s.staff_id = new.staff_id and s.pay_month = new.pay_month and s.status = 'pending' and s.submitted_by <> new.staff_id
    order by s.submitted_at desc limit 1;
  if v_hr is not null and exists(select 1 from public.hr_payroll_reviewers h where h.staff_id = v_hr and h.enabled) then
    select image into v_img from public.hr_my_signatures where user_id = v_hr;
    if v_img is not null then
      insert into public.payroll_record_signatures(record_id, role, signer_id, signer_name, image)
      select new.id, 'hr', v_hr, coalesce(p.full_name, 'HR'), v_img from public.profiles p where p.id = v_hr
      on conflict do nothing;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists payroll_autosign on public.staff_payroll_records;
create trigger payroll_autosign after insert on public.staff_payroll_records for each row execute function public.payroll_autosign_trg();

-- Surat HR: salin tandatangan staff ke rekod pengesahan
alter table public.hr_letter_signatures add column if not exists signature_image text;
create or replace function public.hr_letter_sig_image_trg()
returns trigger language plpgsql security definer set search_path to '' as $$
begin
  new.signature_image := (select image from public.hr_my_signatures where user_id = new.signer_id);
  return new;
end $$;
drop trigger if exists hr_letter_sig_image on public.hr_letter_signatures;
create trigger hr_letter_sig_image before insert on public.hr_letter_signatures for each row execute function public.hr_letter_sig_image_trg();

-- Templat surat baharu: perlantikan & penamatan perkhidmatan
alter table public.hr_letters drop constraint if exists hr_letters_kind_check;
alter table public.hr_letters add constraint hr_letters_kind_check check (kind = any (array['offer','appointment','contract','confirmation','increment','show_cause','warning','termination','general']));

-- Surat perlantikan boleh diterima (acceptance) seperti tawaran & kontrak
create or replace function public.hr_signature_validate()
 returns trigger language plpgsql set search_path to '' as $function$
declare doc public.hr_letters%rowtype; account_name text;
begin
 if auth.uid() is null or public.att_role() is null or new.signer_id is distinct from auth.uid() then raise exception 'Authenticated active recipient required'; end if;
 select * into doc from public.hr_letters where id=new.letter_id and staff_id=auth.uid() and state='issued';
 if not found then raise exception 'Issued document for own account required'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(doc.series_id::text,0));
 if exists(select 1 from public.hr_letters where series_id=doc.series_id and state='issued' and revision>doc.revision) then raise exception 'Document superseded'; end if;
 select full_name into account_name from public.profiles where id=auth.uid() and enabled is true;
 if account_name is null or lower(btrim(new.typed_name)) is distinct from lower(btrim(account_name)) then raise exception 'Name must match account'; end if;
 if new.intent='acceptance' and doc.kind not in ('offer','contract','appointment') then raise exception 'Receipt only for this document'; end if;
 new.typed_name:=btrim(account_name);
 new.signed_at:=clock_timestamp();
 new.document_sha256:=encode(sha256(convert_to(jsonb_build_array(doc.id,doc.series_id,doc.revision,doc.staff_id,doc.kind,doc.subject,doc.recipient,doc.body,doc.effective_date)::text,'UTF8')),'hex');
 return new;
end; $function$;
