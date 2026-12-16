-- V186: Modul WhatsApp Manager (sesi & QR, inbox, kempen berjadual, auto-reply)
-- Tulis dilakukan oleh edge function wa-manager / wa-webhook (service role). Pelayar hanya BACA melalui RLS.
create table if not exists public.wa_sessions (
  session text primary key check (session ~ '^[a-z0-9_-]{1,32}$'),
  label text not null,
  phone text,
  status text not null default 'STOPPED',
  checked_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.wa_contacts (
  id uuid primary key default gen_random_uuid(),
  session text not null references public.wa_sessions(session) on delete cascade,
  chat_id text not null,
  phone text,
  name text,
  assigned_to uuid references public.profiles(id) on delete set null,
  opted_out boolean not null default false,
  unread int not null default 0,
  last_in_at timestamptz,
  last_msg_at timestamptz,
  created_at timestamptz not null default now(),
  unique (session, chat_id)
);
create table if not exists public.wa_messages (
  id uuid primary key default gen_random_uuid(),
  session text not null,
  chat_id text not null,
  direction text not null check (direction in ('in','out')),
  body text,
  waha_id text,
  sent_by uuid,
  auto text check (auto in ('reply','campaign')),
  created_at timestamptz not null default now()
);
create unique index if not exists wa_messages_waha_id on public.wa_messages(session, waha_id) where waha_id is not null;
create index if not exists wa_messages_chat on public.wa_messages(session, chat_id, created_at desc);
create table if not exists public.wa_autoreplies (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  keywords text[] not null default '{}',
  reply text not null,
  only_outside_hours boolean not null default false,
  session text references public.wa_sessions(session) on delete cascade,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.wa_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  session text not null references public.wa_sessions(session),
  templates text[] not null check (cardinality(templates) between 1 and 60),
  status text not null default 'draft' check (status in ('draft','running','paused','done')),
  batch_size int not null default 5 check (batch_size between 1 and 20),
  rest_min int not null default 30 check (rest_min between 0 and 240),
  gap_min int not null default 5 check (gap_min between 1 and 60),
  gap_max int not null default 15 check (gap_max between 1 and 120),
  sent_in_batch int not null default 0,
  rest_until timestamptz,
  next_at timestamptz,
  created_by uuid,
  approved_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.wa_campaign_recipients (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.wa_campaigns(id) on delete cascade,
  contact_id uuid not null references public.wa_contacts(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','sent','failed','skipped')),
  error text,
  sent_at timestamptz,
  unique (campaign_id, contact_id)
);
create table if not exists public.wa_settings (
  id int primary key default 1 check (id = 1),
  hook_token text not null default encode(gen_random_bytes(24),'hex'),
  open_days int[] not null default '{0,1,2,3,4,6}',
  open_start time not null default '09:00',
  open_end time not null default '18:00'
);
insert into public.wa_settings(id) values (1) on conflict do nothing;

create or replace function public.wa_allowed() returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles p where p.id = auth.uid() and p.enabled = true
    and (p.role = 'owner' or coalesce(p.permissions->>'wa','false') = 'true'))
$$;
create or replace function public.wa_is_owner() returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.profiles p where p.id = auth.uid() and p.enabled = true and p.role = 'owner')
$$;
create or replace function public.wa_settings_get() returns jsonb language sql stable security definer set search_path = public as $$
  select case when public.wa_is_owner() then jsonb_build_object('open_days',open_days,'open_start',open_start,'open_end',open_end) end from public.wa_settings where id = 1
$$;
create or replace function public.wa_hook_url_token() returns text language sql stable security definer set search_path = public as $$
  select case when public.wa_is_owner() then hook_token end from public.wa_settings where id = 1
$$;
create or replace function public.wa_hook_check(p_token text) returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.wa_settings where id = 1 and hook_token = p_token)
$$;
revoke all on function public.wa_hook_check(text) from public, anon, authenticated;
grant execute on function public.wa_hook_check(text) to service_role;
create or replace function public.wa_settings_set(p_days int[], p_start time, p_end time) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.wa_is_owner() then raise exception 'Hanya Owner.'; end if;
  update public.wa_settings set open_days = p_days, open_start = p_start, open_end = p_end where id = 1;
end $$;

do $$ declare t text; begin
  foreach t in array array['wa_sessions','wa_contacts','wa_messages','wa_autoreplies','wa_campaigns','wa_campaign_recipients','wa_settings'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
revoke all on public.wa_settings from anon, authenticated;
do $$ declare t text; begin
  foreach t in array array['wa_sessions','wa_contacts','wa_messages','wa_autoreplies','wa_campaigns','wa_campaign_recipients'] loop
    execute format('drop policy if exists %I on public.%I', t||'_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.wa_allowed())', t||'_read', t);
  end loop;
end $$;
grant select on public.wa_sessions, public.wa_contacts, public.wa_messages, public.wa_autoreplies, public.wa_campaigns, public.wa_campaign_recipients to authenticated;
grant execute on function public.wa_settings_get(), public.wa_hook_url_token(), public.wa_settings_set(int[],time,time), public.wa_allowed() to authenticated;
