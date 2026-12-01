alter table public.tiktok_wa_sends add column if not exists sender_session text check (sender_session in ('default','tester'));
alter table public.tiktok_wa_sends add column if not exists consent_confirmed boolean;
