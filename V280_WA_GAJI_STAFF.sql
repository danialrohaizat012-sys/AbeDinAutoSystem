-- V280: Gaji bulanan diluluskan (rekod baharu dalam staff_payroll_records) -> WhatsApp automatik kepada staff daripada nombor owner.
-- Guna giliran wa_permohonan (V262/V263): cuba semula oleh watchdog sehingga 24 jam; rekod gaji tidak pernah gagal kerana WhatsApp.
-- Mesej: gaji bersih, jumlah pendapatan, jumlah potongan + senarai potongan, tarikh bayaran (tarikh lulus) dan pautan slip gaji.
-- Pembetulan (revision > 1) dihantar sebagai "Slip Gaji Dikemaskini". Staff tanpa nombor WhatsApp sah -> owner dimaklumkan.
create or replace function public.wa_gaji_body(r public.staff_payroll_records, p_name text) returns text
language sql stable set search_path = public as $$
  select case when r.revision > 1 then '💰 *Slip Gaji Dikemaskini*' else '💰 *Gaji Telah Dibayar*' end ||
    E'\n\nSalam ' || coalesce(initcap(nullif(trim(p_name), '')), 'staff') || ', ' ||
    case when r.revision > 1 then 'slip gaji anda bagi bulan ' || b.bulan || ' telah dikemaskini.' else 'gaji anda bagi bulan ' || b.bulan || ' telah dibayar.' end ||
    E'\n\nGaji bersih: *' || public.notif_rm(r.net_sen / 100.0) || '*' ||
    E'\nJumlah pendapatan: ' || public.notif_rm(r.credits_sen / 100.0) ||
    E'\nJumlah potongan: ' || public.notif_rm(r.deductions_sen / 100.0) ||
    E'\nTarikh bayaran: ' || to_char(r.recorded_at at time zone 'Asia/Kuala_Lumpur', 'DD/MM/YYYY') ||
    coalesce(E'\n\nPotongan:\n' || (select string_agg('• ' || left(trim(x.item->>'label'), 60) || ': ' || public.notif_rm(-(x.item->>'amount_sen')::numeric / 100.0), E'\n' order by x.n)
      from (select item, n from jsonb_array_elements(r.lines) with ordinality as l(item, n) where (item->>'amount_sen')::numeric < 0 order by n limit 12) x), '') ||
    coalesce(E'\n\nSebab kemaskini: ' || left(nullif(trim(r.correction_reason), ''), 300), '') ||
    E'\n\nSlip gaji:\nwww.abedinauto.my/app.html?page=profil&tab=gaji&m=' || to_char(r.pay_month, 'YYYY-MM') ||
    E'\n\nTerima kasih.\n– Abe Din Auto'
  from (select (array['Januari','Februari','Mac','April','Mei','Jun','Julai','Ogos','September','Oktober','November','Disember'])[extract(month from r.pay_month)::int]
    || ' ' || extract(year from r.pay_month)::int as bulan) b;
$$;
revoke all on function public.wa_gaji_body(public.staff_payroll_records, text) from public, anon, authenticated;

create or replace function public.wa_gaji_trg() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_name text; v_phone text;
begin
  select p.full_name, public.wa_nombor_my(h.phone) into v_name, v_phone
    from public.profiles p left join public.staff_hr h on h.staff_id = p.id where p.id = new.staff_id;
  if v_phone is null then
    insert into public.wa_permohonan (kind, ref_id, body) values ('gaji_tiada_nombor', new.id,
      E'⚠️ *Notis Gaji Tidak Dihantar*\n\nStaff: ' || coalesce(nullif(trim(v_name), ''), 'Staff') ||
      E'\nBulan: ' || to_char(new.pay_month, 'MM/YYYY') ||
      E'\n\nNombor WhatsApp staff ini tiada atau tidak sah dalam profil HR, jadi notis gaji tidak dapat dihantar. Sila kemas kini nombor telefon staff:\nwww.abedinauto.my/app.html?admin=1&page=staf')
      on conflict do nothing;
  else
    insert into public.wa_permohonan (kind, ref_id, body, to_phone) values ('gaji', new.id, public.wa_gaji_body(new, v_name), v_phone)
      on conflict do nothing;
  end if;
  perform net.http_post(
    url := 'https://buzpdyvvoiqgbeventwm.supabase.co/functions/v1/wa-manager?permohonan=' || (select hook_token from public.wa_settings where id = 1),
    headers := jsonb_build_object('content-type','application/json'), body := '{}'::jsonb, timeout_milliseconds := 30000);
  return new;
exception when others then
  raise warning 'wa_gaji_trg: %', sqlerrm;
  return new;
end $$;
revoke all on function public.wa_gaji_trg() from public, anon, authenticated;

drop trigger if exists wa_gaji_dibayar on public.staff_payroll_records;
create trigger wa_gaji_dibayar after insert on public.staff_payroll_records for each row execute function public.wa_gaji_trg();
