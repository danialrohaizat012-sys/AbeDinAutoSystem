-- V272: chat yang dibaca di WhatsApp (telefon) turut hilang nombor "belum baca" dalam sistem.
create index if not exists wa_messages_masuk_id on public.wa_messages (session, split_part(waha_id, '_', 3)) where direction = 'in' and waha_id is not null;
create or replace function public.wa_dah_baca(p_session text, p_ids text[]) returns integer
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  -- mesej yang masuk SELEPAS mesej yang dibaca kekal dikira belum baca
  with m as (select chat_id, max(created_at) as at from wa_messages
    where session = p_session and direction = 'in' and waha_id is not null and split_part(waha_id, '_', 3) = any(p_ids) group by chat_id),
  k as (select c.id, least(c.unread, (select count(*) from wa_messages x where x.session = p_session and x.chat_id = m.chat_id and x.direction = 'in' and x.created_at > m.at))::int as baki
    from m join wa_contacts c on c.session = p_session and c.chat_id = m.chat_id where c.unread > 0)
  update wa_contacts c set unread = k.baki from k where c.id = k.id and c.unread <> k.baki;
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.wa_dah_baca(text, text[]) from public, anon, authenticated;
grant execute on function public.wa_dah_baca(text, text[]) to service_role;
