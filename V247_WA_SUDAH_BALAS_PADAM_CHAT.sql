-- V247: Inbox WhatsApp – tanda "Sudah balas" (dibalas di luar sistem) dan padam chat dari sistem.
-- Tanda manual = satu baris wa_messages auto='manual' (arah keluar), jadi Perlu balas, AI dan follow-up semuanya nampak chat ini sudah dijawab.
alter table public.wa_messages drop constraint if exists wa_messages_auto_check;
alter table public.wa_messages add constraint wa_messages_auto_check check (auto = any (array['reply','campaign','ai','bot','manual']));
alter table public.wa_contacts add column if not exists cleared_at timestamptz;

create or replace function public.wa_chat_mark_replied(p_contact uuid, p_on boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare c wa_contacts; l wa_messages;
begin
  if not wa_allowed() then raise exception 'Akses tidak dibenarkan.'; end if;
  select * into c from wa_contacts where id = p_contact for update;
  if not found then raise exception 'Chat tidak dijumpai.'; end if;
  select * into l from wa_messages where session = c.session and chat_id = c.chat_id order by created_at desc limit 1;
  if p_on then
    if l.direction = 'in' then
      insert into wa_messages (session, chat_id, direction, body, sent_by, auto, created_at)
      values (c.session, c.chat_id, 'out', '(Staff sudah balas secara manual)', auth.uid(), 'manual', greatest(now(), l.created_at + interval '1 millisecond'));
    end if;
    delete from wa_ai_giliran where session = c.session and chat_id = c.chat_id;
    update wa_contacts set unread = 0, tags = array_remove(tags, 'perlu-staff'),
      follow_up_at = case when follow_up_at <= now() then null else follow_up_at end where id = c.id;
  elsif l.auto = 'manual' then
    delete from wa_messages where id = l.id;
    select * into l from wa_messages where session = c.session and chat_id = c.chat_id order by created_at desc limit 1;
    update wa_contacts set last_dir = l.direction, last_preview = left(coalesce(l.body, ''), 140), last_msg_at = l.created_at where id = c.id;
  end if;
end $$;

-- Padam chat: semua mesej dibuang; kontak dikekalkan supaya "berhenti langganan", label, jualan dan sejarah follow-up tidak hilang.
create or replace function public.wa_chat_delete(p_contact uuid) returns integer
language plpgsql security definer set search_path = public as $$
declare c wa_contacts; n int;
begin
  if not wa_is_owner() then raise exception 'Hanya owner boleh padam chat.'; end if;
  select * into c from wa_contacts where id = p_contact for update;
  if not found then raise exception 'Chat tidak dijumpai.'; end if;
  update wa_contacts set cleared_at = clock_timestamp(), last_msg_at = null, last_in_at = null, last_preview = null, last_dir = null, unread = 0,
    follow_up_at = null, tags = array_remove(tags, 'perlu-staff'), ai_note = null, ai_temp = null, ai_kenal = null, ai_kenal_at = null, ai_kenal_n = null
    where id = c.id;
  delete from wa_ai_giliran where session = c.session and chat_id = c.chat_id;
  delete from wa_messages where session = c.session and chat_id = c.chat_id;
  get diagnostics n = row_count;
  return n;
end $$;

-- Sync tidak boleh menghidupkan semula mesej lama selepas chat dipadam; mesej baharu tetap masuk.
create or replace function public.wa_msg_skip_cleared() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from wa_contacts where session = new.session and chat_id = new.chat_id and cleared_at >= new.created_at) then return null; end if;
  return new;
end $$;
drop trigger if exists wa_msg_skip_cleared on public.wa_messages;
create trigger wa_msg_skip_cleared before insert on public.wa_messages for each row execute function public.wa_msg_skip_cleared();

revoke all on function public.wa_chat_mark_replied(uuid, boolean), public.wa_chat_delete(uuid), public.wa_msg_skip_cleared() from public, anon, authenticated;
grant execute on function public.wa_chat_mark_replied(uuid, boolean), public.wa_chat_delete(uuid) to authenticated;
