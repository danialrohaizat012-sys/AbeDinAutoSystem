# tiktok-wa-hook

Fungsi ini dideploy terus di Supabase (versi 25, 16 Dis 2026) dan sebelum ini tiada salinan dalam repo.

Perubahan V190: selepas token disahkan, setiap acara `message`, `message.any` dan `session.status` diteruskan
(tanpa menunggu, melalui `EdgeRuntime.waitUntil`) ke `wa-manager?hook=<wa_settings.hook_token>` supaya Inbox
modul WhatsApp menerima chat secara live. Logik TikTok Lead (tiktok_record_reply, tiktok_hook_log) tidak berubah.
