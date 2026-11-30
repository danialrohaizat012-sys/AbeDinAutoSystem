-- V138: Tetapan hari & waktu auto susulan TikTok Lead (owner set dari halaman TikTok Lead → Mesej WhatsApp & WAHA)
alter table app_private.waha_config add column if not exists auto_days int[] not null default '{0,1,2,3,4,6}';
alter table app_private.waha_config add column if not exists auto_start time not null default '09:00';
alter table app_private.waha_config add column if not exists auto_end time not null default '18:00';
-- Fungsi tiktok_auto_config / tiktok_auto_status / tiktok_auto_settings_set dikemas kini untuk medan di atas
-- (sudah dijalankan pada projek Supabase pada 30 Nov 2026 melalui migration v133_tiktok_auto_jadual).
