-- V132: TikTok Lead – auto susulan WAHA dari server + pautan selepas pelanggan balas
-- * Mesej pertama/susulan TANPA pautan (elak ban). Pautan www.abedinauto.my dihantar sekali sahaja
--   selepas pelanggan membalas (jenis ayat 'link').
-- * Edge Function tiktok-wa-auto dipanggil pg_cron setiap 5 minit; hantar paling banyak 1 mesej setiap kali,
--   ikut had harian, jarak minimum, waktu operasi (Sabtu–Khamis 9 pg–6 ptg, Jumaat tutup).

alter table public.tiktok_wa_sends add column if not exists kind text;
alter table public.tiktok_wa_sends add column if not exists auto boolean not null default false;
alter table public.tiktok_leads add column if not exists link_sent_at timestamptz;

alter table public.tiktok_wa_templates drop constraint if exists tiktok_wa_templates_kind_check;
alter table public.tiktok_wa_templates add constraint tiktok_wa_templates_kind_check check (kind in ('first','followup','link'));

alter table app_private.waha_config add column if not exists auto_enabled boolean not null default false;
alter table app_private.waha_config add column if not exists auto_max_followups int not null default 2;
alter table app_private.waha_config add column if not exists auto_link_enabled boolean not null default true;

-- Tetapan auto (service_role sahaja)
create or replace function public.tiktok_auto_config()
returns jsonb language sql stable security definer set search_path = public, app_private as $$
  select jsonb_build_object('base_url', base_url, 'session', session, 'api_key', api_key, 'enabled', enabled,
    'daily_limit', daily_limit, 'min_gap_sec', min_gap_sec, 'auto_enabled', auto_enabled,
    'auto_max_followups', auto_max_followups, 'auto_link_enabled', auto_link_enabled,
    'owner_id', (select id from public.profiles where role::text = 'owner' and enabled order by id limit 1))
  from app_private.waha_config where id = 1
$$;
revoke all on function public.tiktok_auto_config() from public, anon, authenticated;
grant execute on function public.tiktok_auto_config() to service_role;

-- Kerja seterusnya: 'link' (pelanggan dah balas, pautan belum dihantar) dahulu, kemudian 'followup'
create or replace function public.tiktok_auto_next(p_max_followups int, p_link boolean)
returns table(lead_id uuid, name text, phone text, job text)
language sql stable security definer set search_path = '' as $$
  (select l.id, l.name, l.phone, 'link'::text
     from public.tiktok_leads l
    where p_link
      and l.replied_at is not null and l.link_sent_at is null
      and l.replied_at <= now() - interval '2 minutes'
      and l.replied_at >= now() - interval '3 days'
      and l.status not in ('closed','not_interested','unreachable')
      and l.phone ~ '^\+601\d{8,9}$'
    order by l.replied_at limit 1)
  union all
  (select l.id, l.name, l.phone, 'followup'::text
     from public.tiktok_leads l
     join lateral (select h.next_followup_at from public.tiktok_lead_followups h
                    where h.lead_id = l.id order by h.created_at desc, h.id desc limit 1) f on true
    where l.status in ('contacted','interested')
      and l.replied_at is null
      and f.next_followup_at is not null and f.next_followup_at <= now()
      and l.phone ~ '^\+601\d{8,9}$'
      and exists (select 1 from public.tiktok_wa_sends s where s.lead_id = l.id and s.status in ('opened','sent'))
      and (select count(*) from public.tiktok_wa_sends s where s.lead_id = l.id and s.kind = 'followup' and s.auto and s.status = 'sent') < p_max_followups
      and not exists (select 1 from public.tiktok_wa_sends s where s.lead_id = l.id and s.channel = 'waha' and s.status = 'sent'
                       and s.created_at > now() - interval '44 hours')
    order by f.next_followup_at limit 1)
  limit 1
$$;
revoke all on function public.tiktok_auto_next(int, boolean) from public, anon, authenticated;
grant execute on function public.tiktok_auto_next(int, boolean) to service_role;

-- Owner hidup/matikan auto susulan (untuk UI kemudian)
create or replace function public.tiktok_auto_set(p_enabled boolean)
returns boolean language plpgsql security definer set search_path = public, app_private as $$
begin
  if public.current_staff_role()::text <> 'owner' then raise exception 'Hanya owner'; end if;
  update app_private.waha_config set auto_enabled = p_enabled, updated_at = now() where id = 1;
  return p_enabled;
end $$;
revoke all on function public.tiktok_auto_set(boolean) from public, anon;
grant execute on function public.tiktok_auto_set(boolean) to authenticated;

create or replace function public.tiktok_auto_status()
returns jsonb language sql stable security definer set search_path = public, app_private as $$
  select jsonb_build_object('auto_enabled', auto_enabled, 'auto_max_followups', auto_max_followups, 'auto_link_enabled', auto_link_enabled)
  from app_private.waha_config where id = 1 and public.current_staff_role()::text = 'owner'
$$;
revoke all on function public.tiktok_auto_status() from public, anon;
grant execute on function public.tiktok_auto_status() to authenticated;

-- Jadual: setiap 5 minit (function sendiri semak waktu operasi & had)
create extension if not exists pg_cron;
select cron.unschedule(jobid) from cron.job where jobname = 'tiktok-wa-auto';
select cron.schedule('tiktok-wa-auto', '*/5 * * * *', $c$
  select net.http_post(
    url := 'https://buzpdyvvoiqgbeventwm.supabase.co/functions/v1/tiktok-wa-auto',
    headers := jsonb_build_object('content-type','application/json','x-auto-token',(select hook_token from app_private.waha_config where id = 1)),
    body := '{}'::jsonb, timeout_milliseconds := 60000)
  where (select auto_enabled and enabled from app_private.waha_config where id = 1)
$c$);
