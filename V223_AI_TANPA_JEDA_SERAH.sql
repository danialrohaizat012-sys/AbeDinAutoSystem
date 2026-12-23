-- V223: AI WhatsApp terus aktif – serahan kepada staff tidak lagi menjeda AI.
-- (Perubahan kod dalam supabase/functions/wa-manager/index.ts, fungsi handover.)
-- Buka semula jeda sedia ada yang berpunca daripada serahan (tiada balasan staff dalam 12 jam lepas).
-- Jeda selepas staff sendiri membalas chat dikekalkan.
update wa_contacts c
   set ai_paused_until = null
 where c.ai_paused_until > now()
   and not exists (
     select 1 from wa_messages m
      where m.session = c.session and m.chat_id = c.chat_id
        and m.direction = 'out' and coalesce(m.auto, '') = ''
        and m.created_at > now() - interval '12 hours');

-- Jeda yang masih lebih 12 jam hanya boleh datang daripada serahan lama (24 jam), bukan jeda selepas staff membalas (12 jam).
update wa_contacts set ai_paused_until = null where ai_paused_until > now() + interval '12 hours';
