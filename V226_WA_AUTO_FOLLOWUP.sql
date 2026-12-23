-- V226: Follow-up AI automatik (harian) untuk pelanggan yang senyap / kurang berminat.
-- Setiap hari pada jam yang ditetapkan, sistem cipta satu kempen "Follow-up Auto" (mode AI) untuk nombor bisnes.
-- Kempen dihantar oleh pusingan kempen sedia ada (wa-campaign-run): AI tulis mesej khas setiap orang,
-- langkau yang tidak sesuai, hantar berperingkat dalam waktu operasi sahaja.

create table if not exists public.wa_auto_followup (
  session      text primary key references public.wa_sessions(session) on delete cascade,
  enabled      boolean not null default false,
  stages       text[]  not null default '{berminat,nego,booking}',
  silent_days  int     not null default 3  check (silent_days between 1 and 60),
  max_age_days int     not null default 60 check (max_age_days between 7 and 365),
  daily_max    int     not null default 30 check (daily_max between 1 and 200),
  gap_days     int     not null default 7  check (gap_days between 1 and 60),
  max_tries    int     not null default 2  check (max_tries between 1 and 5),
  run_hour     int     not null default 10 check (run_hour between 9 and 16),
  goal         text,
  last_run     date,
  last_count   int,
  updated_at   timestamptz not null default now(),
  updated_by   uuid
);
alter table public.wa_auto_followup enable row level security;
create policy wa_auto_followup_read on public.wa_auto_followup for select using (wa_allowed());
create policy wa_auto_followup_ins on public.wa_auto_followup for insert with check (wa_is_owner());
create policy wa_auto_followup_upd on public.wa_auto_followup for update using (wa_is_owner()) with check (wa_is_owner());
grant select, insert, update on public.wa_auto_followup to authenticated;

-- Pelanggan layak untuk follow-up automatik bagi satu nombor
create or replace function public.wa_auto_followup_candidates(p_session text)
returns table (contact_id uuid, name text, stage text, ai_temp text, last_msg_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id, c.name, c.stage, c.ai_temp, c.last_msg_at
  from wa_auto_followup a
  join wa_contacts c on c.session = a.session
  where a.session = p_session
    and c.opted_out = false
    and c.last_in_at is not null
    and c.stage = any (a.stages)
    and c.stage not in ('beli', 'tak_jadi')
    and c.last_msg_at <  now() - make_interval(days => a.silent_days)
    and c.last_msg_at >  now() - make_interval(days => a.max_age_days)
    and not ('perlu-staff' = any (coalesce(c.tags, '{}')))
    -- mesej terakhir mesti daripada kedai (pelanggan yang senyap, bukan pelanggan yang belum dijawab)
    and (select m.direction from wa_messages m where m.session = c.session and m.chat_id = c.chat_id
         order by m.created_at desc limit 1) = 'out'
    -- tiada follow-up AI dalam tempoh gap_days
    and not exists (select 1 from wa_campaign_recipients r join wa_campaigns k on k.id = r.campaign_id
                    where r.contact_id = c.id and k.mode = 'ai' and r.status = 'sent'
                      and r.sent_at > now() - make_interval(days => a.gap_days))
    -- had follow-up tanpa balasan sejak mesej terakhir pelanggan
    and (select count(*) from wa_campaign_recipients r join wa_campaigns k on k.id = r.campaign_id
         where r.contact_id = c.id and k.mode = 'ai' and r.status = 'sent' and r.sent_at > c.last_in_at) < a.max_tries
    -- belum dalam kempen yang sedang berjalan
    and not exists (select 1 from wa_campaign_recipients r join wa_campaigns k on k.id = r.campaign_id
                    where r.contact_id = c.id and r.status = 'pending' and k.status in ('running', 'paused', 'draft'))
  order by case c.ai_temp when 'panas' then 0 when 'suam' then 1 when 'sejuk' then 3 else 2 end,
           case c.stage when 'booking' then 0 when 'nego' then 1 when 'berminat' then 2 else 3 end,
           c.last_msg_at desc
  limit 1000;
$$;
revoke all on function public.wa_auto_followup_candidates(text) from public, anon;

-- Bilangan layak (untuk paparan owner)
create or replace function public.wa_auto_followup_count(p_session text)
returns int language plpgsql stable security definer set search_path = public as $$
begin
  if not wa_allowed() then return null; end if;
  return (select count(*) from wa_auto_followup_candidates(p_session));
end $$;
revoke all on function public.wa_auto_followup_count(text) from public, anon;
grant execute on function public.wa_auto_followup_count(text) to authenticated;

-- Dijalankan oleh cron setiap jam: cipta kempen harian sekali sehari pada/selepas run_hour
create or replace function public.wa_auto_followup_run()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  a record; k uuid; n int; out jsonb := '[]'::jsonb;
  now_kl timestamp := now() at time zone 'Asia/Kuala_Lumpur';
begin
  for a in select * from wa_auto_followup where enabled loop
    if a.last_run = now_kl::date then continue; end if;
    if extract(hour from now_kl) < a.run_hour or extract(hour from now_kl) >= 17 then continue; end if;
    if extract(isodow from now_kl) = 5 then continue; end if; -- Jumaat kedai tutup
    if exists (select 1 from wa_session_ai s where s.session = a.session and s.profile = 'peribadi') then continue; end if;
    if exists (select 1 from wa_campaigns where session = a.session and mode = 'ai' and status = 'running'
                 and name like 'Follow-up Auto%') then continue; end if; -- kempen auto semalam masih berjalan
    insert into wa_campaigns (name, session, templates, status, mode, ai_goal, silent_days, stages,
                              batch_size, rest_min, gap_min, gap_max, approved_at, next_at)
    values ('Follow-up Auto ' || to_char(now_kl, 'DD/MM'), a.session, '{(AI auto)}', 'running', 'ai',
            nullif(trim(coalesce(a.goal, '')), ''), a.silent_days, a.stages,
            5, 20, 3, 7, now(), now() + interval '1 minute')
    returning id into k;
    insert into wa_campaign_recipients (campaign_id, contact_id)
      select k, x.contact_id from wa_auto_followup_candidates(a.session) x limit a.daily_max;
    get diagnostics n = row_count;
    if n = 0 then update wa_campaigns set status = 'done' where id = k; end if;
    update wa_auto_followup set last_run = now_kl::date, last_count = n where session = a.session;
    out := out || jsonb_build_object('session', a.session, 'recipients', n);
  end loop;
  return out;
end $$;
revoke all on function public.wa_auto_followup_run() from public, anon, authenticated;

-- Tetapan awal untuk nombor bisnes (DIMATIKAN sehingga owner hidupkan)
insert into public.wa_auto_followup (session)
select s.session from public.wa_session_ai s where s.profile = 'bisnes'
on conflict (session) do nothing;

-- Cron setiap jam (minit ke-3)
select cron.unschedule('wa-auto-followup') where exists (select 1 from cron.job where jobname = 'wa-auto-followup');
select cron.schedule('wa-auto-followup', '3 * * * *', $$select public.wa_auto_followup_run()$$);
