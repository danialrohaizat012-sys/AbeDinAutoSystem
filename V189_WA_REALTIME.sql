-- V189: Realtime untuk wa_messages & wa_contacts supaya inbox WhatsApp kemas kini serta-merta
-- (dijalankan pada Supabase 16 Dis 2026 melalui migration v189_wa_realtime)
alter publication supabase_realtime add table public.wa_messages;
alter publication supabase_realtime add table public.wa_contacts;
alter table public.wa_messages replica identity full;
alter table public.wa_contacts replica identity full;
