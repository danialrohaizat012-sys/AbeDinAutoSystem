-- V211: AI dalam group WhatsApp – simpan mesej group (berasingan dari inbox/kempen); AI balas hanya bila reply/mention pemilik.
create table if not exists public.wa_group_msgs (
  id bigserial primary key,
  session text not null,
  group_id text not null,
  sender text,
  sender_name text,
  body text,
  from_me boolean not null default false,
  auto text,
  waha_id text,
  quoted_id text,
  created_at timestamptz not null default now()
);
create unique index if not exists wa_group_msgs_waha on public.wa_group_msgs(session, waha_id);
create index if not exists wa_group_msgs_chat on public.wa_group_msgs(session, group_id, created_at desc);
alter table public.wa_group_msgs enable row level security;
revoke all on public.wa_group_msgs from anon, authenticated;
alter table public.wa_sessions add column if not exists own_lid text;
