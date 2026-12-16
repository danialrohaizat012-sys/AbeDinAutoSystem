-- V190: peta LID -> nombor telefon (enjin GOWS hantar pengirim sebagai @lid). Service role sahaja.
-- (dijalankan pada Supabase 16 Dis 2026 melalui migration v190_wa_lids)
create table if not exists public.wa_lids (lid text primary key, phone text not null, updated_at timestamptz not null default now());
alter table public.wa_lids enable row level security;
revoke all on public.wa_lids from anon, authenticated;
-- Juga: tiktok-wa-hook (v25) kini meneruskan setiap acara WAHA ke wa-manager?hook=... supaya Inbox WhatsApp live.
