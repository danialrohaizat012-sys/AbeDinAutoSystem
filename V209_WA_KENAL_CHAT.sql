-- V209: Profil setiap chat WhatsApp (AI belajar sejarah penuh setiap chat: hubungan, panggilan, gaya, isu)
alter table public.wa_contacts add column if not exists ai_kenal text;
alter table public.wa_contacts add column if not exists ai_kenal_at timestamptz;
alter table public.wa_contacts add column if not exists ai_kenal_n integer;
