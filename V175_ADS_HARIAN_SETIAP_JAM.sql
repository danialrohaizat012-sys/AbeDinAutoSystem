-- Day-by-day figures (kept on the 'today' row) and an hourly refresh of them.
alter table public.ada_facebook_ads_snapshots
  add column if not exists daily jsonb check (daily is null or jsonb_typeof(daily) = 'array');

create or replace function public.ada_ads_widget(p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'start_date', s.start_date, 'end_date', s.end_date, 'fetched_at', s.fetched_at,
    'accounts', (select jsonb_agg(jsonb_build_object('name', a->>'profile',
                   'spend', (a->>'cost')::numeric, 'clicks', (a->>'action_link_click')::numeric, 'chats', (a->>'new_messaging_conversations_7d')::numeric))
                   from jsonb_array_elements(s.accounts) a),
    'previous', (select jsonb_agg(jsonb_build_object('name', a->>'profile',
                   'spend', (a->>'cost')::numeric, 'clicks', (a->>'action_link_click')::numeric, 'chats', (a->>'new_messaging_conversations_7d')::numeric))
                   from jsonb_array_elements(s.previous_accounts) a),
    'daily', (select t.daily from public.ada_facebook_ads_snapshots t where t.period = 'today'),
    'daily_fetched_at', (select t.fetched_at from public.ada_facebook_ads_snapshots t where t.period = 'today'),
    'alert', (select jsonb_build_object('title', n.title, 'body', n.body)
                from public.app_notifications n
               where n.kind = 'ads_alert'
                 and (n.created_at at time zone 'Asia/Kuala_Lumpur')::date = (now() at time zone 'Asia/Kuala_Lumpur')::date
               order by n.created_at desc limit 1))
  from public.ada_facebook_ads_snapshots s
  where s.period = 'last_7_days'
    and exists (select 1 from public.ada_ads_widget_key w
                 where w.key_hash = encode(extensions.digest(p_key, 'sha256'), 'hex'));
$$;
revoke all on function public.ada_ads_widget(text) from public;
grant execute on function public.ada_ads_widget(text) to anon, authenticated;

-- Same request as the morning job, but only today's figures. Minute 5 of every hour.
select cron.schedule('ada-ads-jam', '5 * * * *',
  replace(command, '''{}''::jsonb', '''{"refresh":"today"}''::jsonb'))
  from cron.job where jobname = 'ada-ads-harian';
