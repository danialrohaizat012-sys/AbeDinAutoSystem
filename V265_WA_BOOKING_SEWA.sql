-- V265: Booking kereta sewa baharu (borang pelanggan / agen) -> WhatsApp automatik kepada owner (wa_settings.alert_phone).
-- Guna giliran wa_permohonan (V262): cuba semula sehingga 24 jam jika WhatsApp terputus. No KP, lesen dan alamat tidak dihantar.
create or replace function public.wa_sewa_trg() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_body text; v_tel text := public.wa_nombor_my(new.telefon);
begin
  v_body := E'🚗 *Booking Kereta Sewa Baharu*\n\nNo Rujukan: ' || new.ref_no || E'\nNama: ' || new.nama || E'\nTelefon: ' || new.telefon ||
    coalesce(E'\nAgen: ' || new.nama_agen || coalesce(' (' || new.telefon_agen || ')', ''), '') ||
    E'\n\nKereta: ' || new.model || coalesce(' (' || new.no_pendaftaran || ')', '') ||
    E'\nJenis: ' || case new.jenis_sewa when 'chauffeur' then 'Chauffeur' else 'Pandu Sendiri' end ||
    E'\nAmbil: ' || to_char(new.ambil_tarikh, 'DD/MM/YYYY') || ' ' || to_char(new.ambil_masa, 'HH24:MI') || ', ' || new.ambil_lokasi ||
    E'\nPulang: ' || to_char(new.pulang_tarikh, 'DD/MM/YYYY') || ' ' || to_char(new.pulang_masa, 'HH24:MI') || ', ' || new.pulang_lokasi ||
    coalesce(E'\nTujuan: ' || nullif(trim(new.tujuan_sewa), ''), '') ||
    coalesce(E'\nPilihan bayaran: ' || case new.pilihan_bayaran when 'penuh' then 'Bayar Penuh' when 'deposit' then 'Deposit Dahulu' end, '') ||
    case when new.harga_jual_agen is not null then E'\nHarga agen kepada pelanggan: ' || public.notif_rm(new.harga_jual_agen) else '' end ||
    coalesce(E'\nCatatan: ' || left(nullif(trim(new.remark), ''), 300), '') ||
    case when new.tandatangan is null then E'\nTandatangan: belum (pelanggan tandatangan melalui pautan)' else '' end ||
    coalesce(E'\n\nWhatsApp pelanggan:\nhttps://wa.me/' || v_tel, '') ||
    E'\n\nSemak booking:\nwww.abedinauto.my/app.html?admin=1&page=sewa';
  insert into public.wa_permohonan (kind, ref_id, body) values ('sewa', new.id, v_body) on conflict do nothing;
  perform net.http_post(
    url := 'https://buzpdyvvoiqgbeventwm.supabase.co/functions/v1/wa-manager?permohonan=' || (select hook_token from public.wa_settings where id = 1),
    headers := jsonb_build_object('content-type','application/json'), body := '{}'::jsonb, timeout_milliseconds := 30000);
  return new;
exception when others then
  raise warning 'wa_sewa_trg: %', sqlerrm;
  return new;
end $$;
revoke all on function public.wa_sewa_trg() from public, anon, authenticated;
drop trigger if exists wa_booking_sewa on public.sewa_agreements;
create trigger wa_booking_sewa after insert on public.sewa_agreements for each row execute function public.wa_sewa_trg();
