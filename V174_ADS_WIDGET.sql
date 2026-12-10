-- Read-only iPhone widget: the owner creates a key, the widget reads 7-day totals with it.
create table if not exists public.ada_ads_widget_key (
  id boolean primary key default true check (id),
  key_hash text not null,
  created_at timestamptz not null default now()
);
alter table public.ada_ads_widget_key enable row level security;
revoke all on public.ada_ads_widget_key from anon, authenticated;

create or replace function public.ada_ads_widget_new_key() returns text
language plpgsql security definer set search_path = '' as $$
declare k text;
begin
  if not exists (select 1 from public.profiles p
                  where p.id = auth.uid() and p.role::text = 'owner' and p.enabled is true) then
    raise exception 'OWNER_ONLY';
  end if;
  k := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.ada_ads_widget_key (id, key_hash)
  values (true, encode(extensions.digest(k, 'sha256'), 'hex'))
  on conflict (id) do update set key_hash = excluded.key_hash, created_at = now();
  return k;
end $$;
revoke all on function public.ada_ads_widget_new_key() from public, anon;
grant execute on function public.ada_ads_widget_new_key() to authenticated;

create or replace function public.ada_ads_widget(p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'start_date', s.start_date, 'end_date', s.end_date, 'fetched_at', s.fetched_at,
    'accounts', (select jsonb_agg(jsonb_build_object('name', a->>'profile',
                   'spend', (a->>'cost')::numeric, 'chats', (a->>'new_messaging_conversations_7d')::numeric))
                   from jsonb_array_elements(s.accounts) a),
    'previous', (select jsonb_agg(jsonb_build_object('name', a->>'profile',
                   'spend', (a->>'cost')::numeric, 'chats', (a->>'new_messaging_conversations_7d')::numeric))
                   from jsonb_array_elements(s.previous_accounts) a),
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
