-- V236: AI belajar setiap jam; ilmu selamat terus dipakai (suis owner: wa_settings.knowledge_auto)
alter table public.wa_settings add column if not exists knowledge_auto boolean not null default true;
create or replace function public.wa_knowledge_auto_get() returns boolean language sql stable security definer set search_path = public as $$
  select case when wa_is_owner() then (select knowledge_auto from wa_settings where id = 1) end $$;
create or replace function public.wa_knowledge_auto_set(p_on boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not wa_is_owner() then raise exception 'Hanya owner.'; end if;
  update wa_settings set knowledge_auto = coalesce(p_on, false) where id = 1;
end $$;
revoke all on function public.wa_knowledge_auto_get(), public.wa_knowledge_auto_set(boolean) from public, anon;
grant execute on function public.wa_knowledge_auto_get(), public.wa_knowledge_auto_set(boolean) to authenticated;
-- setiap jam (kerja malam 11:07 kekal: ringkasan harian + kenal chat)
select cron.schedule('wa-knowledge-hourly', '37 * * * *', $job$
  select net.http_post(
    url := 'https://buzpdyvvoiqgbeventwm.supabase.co/functions/v1/wa-manager?jam=1&learn=' || (select hook_token from public.wa_settings where id = 1),
    headers := jsonb_build_object('content-type','application/json'),
    body := '{}'::jsonb, timeout_milliseconds := 150000)
$job$);
