-- V196: AI ikut nombor (sudah dijalankan di Supabase sebagai migration v196_wa_session_ai)
create table if not exists public.wa_session_ai (
  session text primary key references public.wa_sessions(session) on delete cascade,
  profile text not null default 'bisnes' check (profile in ('bisnes','peribadi')),
  enabled boolean not null default true,
  persona text, guide text, guide_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.wa_session_ai enable row level security;
-- polisi baca: wa_allowed(); tulis hanya melalui RPC owner:
--   wa_session_ai_set(p_session, p_profile, p_enabled, p_persona)
--   wa_session_guide_set(p_session, p_guide)
-- Nombor peribadi: AI gaya pemilik, tiada stok; tidak boleh Blaster / Follow-up AI; dikecualikan daripada "Belajar: Semua nombor".
