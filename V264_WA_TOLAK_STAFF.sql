-- V264: Permohonan staff DITOLAK juga dihantar WhatsApp (dengan sebab, jika diisi). Keputusan yang diubah (lulus <-> tolak) dihantar semula.
create or replace function public.wa_lulus_trg() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb := to_jsonb(new); o jsonb := to_jsonb(old); v_name text; v_phone text; v_kind text; v_body text; v_st text; v_lulus boolean; v_kata text;
begin
  v_st := r->>'status';
  if v_st = o->>'status' then return new; end if;
  if v_st = 'rejected' and o->>'status' in ('requested', 'pending', 'approved', 'active') then v_lulus := false;
  elsif v_st = (case tg_table_name when 'staff_advances' then 'active' else 'approved' end) and o->>'status' in ('requested', 'pending', 'rejected') then v_lulus := true;
  else return new; end if;
  v_kata := case when v_lulus then 'telah diluluskan' else 'tidak diluluskan' end;
  select p.full_name, public.wa_nombor_my(h.phone) into v_name, v_phone
    from public.profiles p left join public.staff_hr h on h.staff_id = p.id where p.id = (r->>'staff_id')::uuid;
  if v_phone is null then return new; end if;
  v_name := coalesce(initcap(nullif(trim(v_name), '')), 'staff');
  if tg_table_name = 'staff_leaves' then
    v_kind := 'cuti' || case when v_lulus then '_lulus' else '_tolak' end;
    v_body := case when v_lulus then '✅ *Permohonan Cuti Diluluskan*' else '❌ *Permohonan Cuti Ditolak*' end || E'\n\nSalam ' || v_name || E', permohonan cuti anda ' || v_kata || E'.\n\nJenis: ' ||
      case r->>'kind' when 'annual' then 'Cuti Tahunan' when 'mc' then 'Cuti Sakit (MC)' when 'hosp' then 'Hospitalisasi' when 'unpaid' then 'Cuti Tanpa Gaji'
        when 'paternity' then 'Cuti Paterniti' when 'maternity' then 'Cuti Bersalin' when 'emergency' then 'Cuti Kecemasan' else 'Lain-lain' end ||
      E'\nTarikh: ' || to_char((r->>'date_from')::date, 'DD/MM/YYYY') ||
      case when r->>'date_to' <> r->>'date_from' then ' – ' || to_char((r->>'date_to')::date, 'DD/MM/YYYY') else '' end ||
      ' (' || trim_scale((r->>'days')::numeric)::text || ' hari)';
  elsif tg_table_name = 'staff_advances' then
    v_kind := 'advance' || case when v_lulus then '_lulus' else '_tolak' end;
    v_body := case when v_lulus then '✅ *Permohonan Advance Diluluskan*' else '❌ *Permohonan Advance Ditolak*' end || E'\n\nSalam ' || v_name || E', permohonan advance anda ' || v_kata || E'.\n\nJumlah: ' || public.notif_rm((r->>'amount')::numeric) ||
      case when v_lulus then E'\nPotongan gaji: ' || public.notif_rm((r->>'monthly')::numeric) || ' × ' || (r->>'months') || ' bulan, mula ' || to_char(to_date(r->>'start_month', 'YYYY-MM'), 'MM/YYYY') else '' end;
  else
    v_kind := 'tuntutan' || case when v_lulus then '_lulus' else '_tolak' end;
    v_body := case when v_lulus then '✅ *Permohonan Tuntutan Diluluskan*' else '❌ *Permohonan Tuntutan Ditolak*' end || E'\n\nSalam ' || v_name || E', tuntutan anda ' || v_kata || E'.\n\nJumlah: ' || public.notif_rm((r->>'amount')::numeric) ||
      E'\nKategori: ' || initcap(replace(r->>'category', '_', ' ')) || case when v_lulus then E'\nDibayar bersama gaji: ' || to_char(to_date(r->>'pay_month', 'YYYY-MM'), 'MM/YYYY') else '' end;
  end if;
  v_body := v_body || coalesce(case when v_lulus then E'\nNota: ' else E'\nSebab: ' end || left(nullif(trim(case when v_lulus and r->>'review_note' is not distinct from o->>'review_note' then null else r->>'review_note' end), ''), 300), '') || case when v_lulus then '' else E'\n\nJika ada pertanyaan, sila berbincang dengan bos.' end || E'\n\nTerima kasih.\n– Abe Din Auto';
  delete from public.wa_permohonan where ref_id = new.id and to_phone is not null and sent_at is null; -- keputusan lama belum dihantar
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
