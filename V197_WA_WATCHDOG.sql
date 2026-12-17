-- V197: watchdog sambungan WhatsApp (sudah dijalankan sebagai migration v197_wa_watchdog)
alter table public.wa_sessions add column if not exists down_since timestamptz, add column if not exists alerted_at timestamptz;
alter table public.wa_settings add column if not exists alert_phone text default '60146081909';
-- RPC owner: wa_alert_phone_set(p_phone); wa_settings_get kini pulangkan alert_phone.
-- pg_cron 'wa-watchdog' (*/3 * * * *) -> wa-manager?watch=<hook_token>:
--   STOPPED/FAILED -> cuba start semula; terputus > 5 minit -> amaran WhatsApp ke alert_phone (ulang setiap 6 jam), mesej pulih bila WORKING.
