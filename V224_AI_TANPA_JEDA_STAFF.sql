-- V224: AI WhatsApp tidak lagi dijeda selepas staff/pemilik membalas (kod: afterStaffSend dalam wa-manager/index.ts).
-- Buka semula semua jeda yang masih aktif.
update wa_contacts set ai_paused_until = null where ai_paused_until > now();
