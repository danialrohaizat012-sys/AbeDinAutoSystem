-- V251: Dashboard/Kempen WhatsApp imbas semua mesej setiap kali dibuka (~700 ms). Dengan index: ~20 ms.
create index if not exists wa_messages_created on public.wa_messages (created_at desc) include (direction, session, chat_id);
create index if not exists wa_messages_auto_created on public.wa_messages (auto, created_at desc) where auto is not null;
