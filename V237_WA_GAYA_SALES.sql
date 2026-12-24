-- V237: tanda mesej keluar yang dihantar bot lain (AI WhatsApp Business: id CE + 18 hex; borang TikTok) supaya tidak dianggap staff
alter table public.wa_messages drop constraint if exists wa_messages_auto_check;
alter table public.wa_messages add constraint wa_messages_auto_check check (auto = any (array['reply','campaign','ai','bot']));
update public.wa_messages set auto = 'bot' where direction = 'out' and auto is null and sent_by is null
  and (waha_id ~ '(^|_)CE[0-9A-F]{18}$' or body ~* 'balas STOP\.?\s*$');
