-- V132: Betulkan V131. tiktok_touch_contact() baca new.status pada tiktok_lead_followups
-- (jadual itu tiada kolum status) -> ralat "record new has no field status".
-- Trigger auto-followup pada tiktok_wa_sends masukkan followup, jadi SETIAP tekan WhatsApp
-- gagal direkod dan status lead kekal Baharu.
create or replace function public.tiktok_touch_contact()
 returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if tg_table_name = 'tiktok_wa_sends' then
    if (to_jsonb(new)->>'status') not in ('opened','sent') then return new; end if;
  end if;
  update public.tiktok_leads set last_contact_at = greatest(coalesce(last_contact_at, new.created_at), new.created_at)
   where id = new.lead_id;
  return new;
end $$;
