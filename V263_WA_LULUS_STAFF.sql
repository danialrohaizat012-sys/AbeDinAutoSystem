-- V263: Permohonan staff diluluskan (cuti, advance, tuntutan) -> WhatsApp automatik kepada staff daripada nombor owner (alert_phone).
-- Guna giliran wa_permohonan (V262). to_phone kosong = mesej kepada owner; berisi = mesej kepada staff.
-- Nombor diambil daripada profil HR (staff_hr.phone). Tiada nombor sah = tiada WhatsApp; notifikasi dalam sistem tetap dihantar.
alter table public.wa_permohonan add column if not exists to_phone text;
alter table public.wa_permohonan add column if not exists tries int not null default 0;

create or replace function public.wa_nombor_my(p text) returns text language sql immutable set search_path = public as $$
  select case when d ~ '^601\d{8,9}$' then d when d ~ '^01\d{8,9}$' then '6' || d when d ~ '^1\d{8,9}$' then '60' || d end
  from (select regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g') d) x;
$$;

create or replace function public.wa_lulus_trg() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb := to_jsonb(new); o jsonb := to_jsonb(old); v_name text; v_phone text; v_kind text; v_body text;
begin
  if tg_table_name = 'staff_advances' then
    if not (o->>'status' = 'requested' and r->>'status' = 'active') then return new; end if;
  elsif not (o->>'status' = 'pending' and r->>'status' = 'approved') then return new; end if;
  select p.full_name, public.wa_nombor_my(h.phone) into v_name, v_phone
    from public.profiles p left join public.staff_hr h on h.staff_id = p.id where p.id = (r->>'staff_id')::uuid;
  if v_phone is null then return new; end if;
  v_name := coalesce(initcap(nullif(trim(v_name), '')), 'staff');
  if tg_table_name = 'staff_leaves' then
    v_kind := 'cuti_lulus';
    v_body := E'✅ *Permohonan Cuti Diluluskan*\n\nSalam ' || v_name || E', permohonan cuti anda telah diluluskan.\n\nJenis: ' ||
      case r->>'kind' when 'annual' then 'Cuti Tahunan' when 'mc' then 'Cuti Sakit (MC)' when 'hosp' then 'Hospitalisasi' when 'unpaid' then 'Cuti Tanpa Gaji'
        when 'paternity' then 'Cuti Paterniti' when 'maternity' then 'Cuti Bersalin' when 'emergency' then 'Cuti Kecemasan' else 'Lain-lain' end ||
      E'\nTarikh: ' || to_char((r->>'date_from')::date, 'DD/MM/YYYY') ||
      case when r->>'date_to' <> r->>'date_from' then ' – ' || to_char((r->>'date_to')::date, 'DD/MM/YYYY') else '' end ||
      ' (' || trim_scale((r->>'days')::numeric)::text || ' hari)';
  elsif tg_table_name = 'staff_advances' then
    v_kind := 'advance_lulus';
    v_body := E'✅ *Permohonan Advance Diluluskan*\n\nSalam ' || v_name || E', permohonan advance anda telah diluluskan.\n\nJumlah: ' || public.notif_rm((r->>'amount')::numeric) ||
      E'\nPotongan gaji: ' || public.notif_rm((r->>'monthly')::numeric) || ' × ' || (r->>'months') || ' bulan, mula ' || to_char(to_date(r->>'start_month', 'YYYY-MM'), 'MM/YYYY');
  else
    v_kind := 'tuntutan_lulus';
    v_body := E'✅ *Permohonan Tuntutan Diluluskan*\n\nSalam ' || v_name || E', tuntutan anda telah diluluskan.\n\nJumlah: ' || public.notif_rm((r->>'amount')::numeric) ||
      E'\nKategori: ' || initcap(replace(r->>'category', '_', ' ')) || E'\nDibayar bersama gaji: ' || to_char(to_date(r->>'pay_month', 'YYYY-MM'), 'MM/YYYY');
  end if;
  v_body := v_body || coalesce(E'\nNota: ' || left(nullif(trim(r->>'review_note'), ''), 300), '') || E'\n\nTerima kasih.\n– Abe Din Auto';
  insert into public.wa_permohonan (kind, ref_id, body, to_phone) values (v_kind, new.id, v_body, v_phone)
    on conflict (kind, ref_id) do update set body = excluded.body, to_phone = excluded.to_phone, created_at = now(), locked_at = null, sent_at = null, tries = 0;
  perform net.http_post(
    url := 'https://buzpdyvvoiqgbeventwm.supabase.co/functions/v1/wa-manager?permohonan=' || (select hook_token from public.wa_settings where id = 1),
    headers := jsonb_build_object('content-type','application/json'), body := '{}'::jsonb, timeout_milliseconds := 30000);
  return new;
exception when others then
  raise warning 'wa_lulus_trg: %', sqlerrm;
  return new;
end $$;
revoke all on function public.wa_lulus_trg() from public, anon, authenticated;

drop trigger if exists wa_lulus_cuti on public.staff_leaves;
create trigger wa_lulus_cuti after update of status on public.staff_leaves for each row execute function public.wa_lulus_trg();
drop trigger if exists wa_lulus_advance on public.staff_advances;
create trigger wa_lulus_advance after update of status on public.staff_advances for each row execute function public.wa_lulus_trg();
drop trigger if exists wa_lulus_tuntutan on public.staff_claims;
create trigger wa_lulus_tuntutan after update of status on public.staff_claims for each row execute function public.wa_lulus_trg();

-- Mesej staff dicuba semula semakin jarang (2, 4, 6 ... minit) supaya nombor yang salah tidak dihentam berulang kali.
drop function if exists public.wa_permohonan_ambil();
create function public.wa_permohonan_ambil() returns table (id bigint, body text, to_phone text)
language sql security definer set search_path = public as $$
  update public.wa_permohonan p set locked_at = now(), tries = p.tries + 1
   where p.id in (select q.id from public.wa_permohonan q
      where q.sent_at is null and q.created_at > now() - interval '24 hours'
        and (q.locked_at is null or q.locked_at < now() - interval '2 minutes' * (case when q.to_phone is null then 1 else greatest(q.tries, 1) end))
      order by q.id limit 10 for update skip locked)
  returning p.id, p.body, p.to_phone;
$$;
revoke all on function public.wa_permohonan_ambil() from public, anon, authenticated;
grant execute on function public.wa_permohonan_ambil() to service_role;
