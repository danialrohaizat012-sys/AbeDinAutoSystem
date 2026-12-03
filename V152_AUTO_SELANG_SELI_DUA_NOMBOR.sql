-- V152: auto WAHA boleh selang-seli antara dua nombor kedai (default 011-5636 6925, tester 011-1102 2216)
-- Kolum waha_config.auto_rotate + RPC tiktok_auto_rotate_set(p_on) (Owner sahaja).
-- tiktok_auto_config & tiktok_auto_status kini memulangkan 'auto_rotate'.
-- Logik pilih nombor dalam supabase/functions/tiktok-wa-auto/index.ts.
alter table app_private.waha_config add column if not exists auto_rotate boolean not null default false;
create or replace function public.tiktok_auto_rotate_set(p_on boolean)
returns jsonb language plpgsql security definer set search_path to 'public','app_private' as $$
begin
  if coalesce(public.current_staff_role()::text, '') <> 'owner' then raise exception 'Hanya owner boleh ubah nombor penghantar auto'; end if;
  update app_private.waha_config set auto_rotate = coalesce(p_on, false), updated_at = now() where id = 1;
  return public.tiktok_auto_status();
end $$;
revoke all on function public.tiktok_auto_rotate_set(boolean) from public, anon;
grant execute on function public.tiktok_auto_rotate_set(boolean) to authenticated;
