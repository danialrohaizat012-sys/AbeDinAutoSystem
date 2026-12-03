-- V151: bila auto WAHA gagal kerana nombor tiada WhatsApp, lead terus "Tidak berminat"
-- dan giliran dilepaskan supaya nombor seterusnya dicuba pada minit berikut (tanpa rehat 30 min).
-- Logik utama dalam supabase/functions/tiktok-wa-auto/index.ts (BAD_NO).
create or replace function public.tiktok_auto_release()
returns void language sql security definer set search_path to 'public','app_private' as $$
  update app_private.waha_config set auto_next_at = now() where id = 1;
$$;
revoke all on function public.tiktok_auto_release() from public, anon, authenticated;
grant execute on function public.tiktok_auto_release() to service_role;
