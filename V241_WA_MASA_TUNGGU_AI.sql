-- V241: owner tetapkan berapa lama AI tunggu sebelum jawab (15 saat – 120 minit). Lebih 60 saat -> giliran wa_ai_giliran + cron setiap minit.
alter table public.wa_settings add column if not exists ai_tunggu_saat int not null default 15 check (ai_tunggu_saat between 15 and 7200);
create table if not exists public.wa_ai_giliran (
  session text not null, chat_id text not null, msg_at timestamptz not null, due_at timestamptz not null,
  primary key (session, chat_id)
);
create index if not exists wa_ai_giliran_due on public.wa_ai_giliran (due_at);
alter table public.wa_ai_giliran enable row level security;
revoke all on public.wa_ai_giliran from anon, authenticated;
grant all on public.wa_ai_giliran to service_role;
create or replace function public.wa_ai_giliran_ambil(p_had int default 40) returns setof public.wa_ai_giliran
language sql security definer set search_path = public as $$
  delete from wa_ai_giliran g using (select session, chat_id from wa_ai_giliran where due_at <= now() + interval '50 seconds' order by due_at limit p_had for update skip locked) x
  where g.session = x.session and g.chat_id = x.chat_id returning g.*
$$;
revoke all on function public.wa_ai_giliran_ambil(int) from public, anon, authenticated;
grant execute on function public.wa_ai_giliran_ambil(int) to service_role;
create or replace function public.wa_ai_tunggu_get() returns int language sql stable security definer set search_path = public as $$
  select case when wa_is_owner() then (select ai_tunggu_saat from wa_settings where id = 1) end $$;
create or replace function public.wa_ai_tunggu_set(p_saat int) returns int language plpgsql security definer set search_path = public as $$
begin
  if not wa_is_owner() then raise exception 'Hanya owner.'; end if;
  if p_saat is null or p_saat < 15 or p_saat > 7200 then raise exception 'Pilih antara 15 saat dan 120 minit.'; end if;
  update wa_settings set ai_tunggu_saat = p_saat where id = 1;
  update wa_ai_giliran set due_at = msg_at + make_interval(secs => p_saat) where true; -- yang sedang menunggu ikut masa baharu
  return p_saat;
end $$;
revoke all on function public.wa_ai_tunggu_get(), public.wa_ai_tunggu_set(int) from public, anon;
grant execute on function public.wa_ai_tunggu_get(), public.wa_ai_tunggu_set(int) to authenticated;
select cron.schedule('wa-ai-giliran', '* * * * *', $job$
  select net.http_post(
    url := 'https://buzpdyvvoiqgbeventwm.supabase.co/functions/v1/wa-manager?giliran=' || (select hook_token from public.wa_settings where id = 1),
    headers := jsonb_build_object('content-type','application/json'),
    body := '{}'::jsonb, timeout_milliseconds := 60000)
  where exists (select 1 from public.wa_ai_giliran where due_at <= now() + interval '50 seconds')
$job$);
