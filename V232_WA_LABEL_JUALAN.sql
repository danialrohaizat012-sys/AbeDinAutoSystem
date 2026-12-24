-- V232: WhatsApp Manager gaya Murpati – Label WhatsApp Business -> peringkat lead, peringkat tersuai,
-- panel jualan (nilai deal, terjual, nota), ringkasan "semasa anda tiada" dan sasaran bulanan.

-- 1) Peringkat pipeline (6 asal + peringkat tersuai yang dicipta dari label)
create table if not exists public.wa_stages (
  key text primary key check (key ~ '^[a-z0-9_]{1,40}$'),
  name text not null check (length(trim(name)) between 1 and 40),
  sort int not null default 100,
  builtin boolean not null default false,
  created_at timestamptz not null default now()
);
insert into public.wa_stages (key, name, sort, builtin) values
  ('baru','Baharu',10,true), ('berminat','Berminat',20,true), ('nego','Rundingan',30,true),
  ('booking','Tempah',40,true), ('beli','Beli',50,true), ('tak_jadi','Tak jadi',60,true)
on conflict (key) do nothing;
alter table public.wa_stages enable row level security;
drop policy if exists wa_stages_read on public.wa_stages;
create policy wa_stages_read on public.wa_stages for select to authenticated using (public.wa_allowed());
revoke all on public.wa_stages from anon, authenticated;
grant select on public.wa_stages to authenticated;

-- 2) Label dari WhatsApp Business (ikut nombor)
create table if not exists public.wa_labels (
  session text not null references public.wa_sessions(session) on delete cascade,
  label_id text not null,
  name text not null,
  color int,
  color_hex text,
  n_chats int not null default 0,
  enabled boolean not null default false,        -- owner tanda: label ini sebahagian daripada cara menjual
  stage text references public.wa_stages(key) on update cascade on delete set null, -- null + enabled = tag sahaja
  synced_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (session, label_id)
);
alter table public.wa_labels enable row level security;
drop policy if exists wa_labels_read on public.wa_labels;
create policy wa_labels_read on public.wa_labels for select to authenticated using (public.wa_allowed());
revoke all on public.wa_labels from anon, authenticated;
grant select on public.wa_labels to authenticated;

-- 3) Kontak: label, nilai deal, terjual, nota
alter table public.wa_contacts
  add column if not exists labels text[] not null default '{}',
  add column if not exists deal_value numeric(12,2) check (deal_value is null or deal_value >= 0),
  add column if not exists sold_at timestamptz,
  add column if not exists note text check (note is null or length(note) <= 4000);
create index if not exists wa_contacts_labels_gin on public.wa_contacts using gin (labels);
grant update (deal_value, sold_at, note, ai_temp) on public.wa_contacts to authenticated;
-- peringkat kini ikut jadual wa_stages (dahulu: senarai tetap 6 peringkat)
alter table public.wa_contacts drop constraint if exists wa_contacts_stage_check;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'wa_contacts_stage_fk') then
    alter table public.wa_contacts add constraint wa_contacts_stage_fk foreign key (stage) references public.wa_stages(key) on update cascade;
  end if;
end $$;
alter table public.wa_settings add column if not exists month_target numeric(12,2) check (month_target is null or month_target >= 0);

-- 4) Nama tag daripada nama label (huruf kecil, tanpa simbol)
create or replace function public.wa_label_tag(p_name text) returns text language sql immutable as $$
  select nullif(left(trim(both '-' from regexp_replace(lower(coalesce(p_name,'')), '[^a-z0-9]+', '-', 'g')), 30), '')
$$;

-- 5) Satu label ditambah/dibuang pada satu chat (dipanggil oleh webhook, service role sahaja)
create or replace function public.wa_label_set(p_session text, p_chat text, p_label text, p_add boolean)
returns void language plpgsql security definer set search_path = public as $$
declare l public.wa_labels; t text;
begin
  select * into l from wa_labels where session = p_session and label_id = p_label;
  if p_add then
    update wa_contacts set labels = array_append(array_remove(labels, p_label), p_label) where session = p_session and chat_id = p_chat;
    if l.label_id is not null and l.enabled then
      if l.stage is not null then
        update wa_contacts set stage = l.stage, sold_at = case when l.stage = 'beli' then coalesce(sold_at, now()) else sold_at end
          where session = p_session and chat_id = p_chat and stage is distinct from l.stage;
      else
        t := wa_label_tag(l.name);
        if t is not null then update wa_contacts set tags = array_append(tags, t) where session = p_session and chat_id = p_chat and not (t = any(tags)) and cardinality(tags) < 12; end if;
      end if;
    end if;
  else
    update wa_contacts set labels = array_remove(labels, p_label) where session = p_session and chat_id = p_chat;
  end if;
  if l.label_id is not null then
    update wa_labels set n_chats = (select count(*) from wa_contacts where session = p_session and p_label = any(labels)), updated_at = now()
      where session = p_session and label_id = p_label;
  end if;
end $$;

-- 6) Sync penuh satu label: senarai chat sebenar dari WAHA menggantikan keahlian label itu
create or replace function public.wa_label_replace(p_session text, p_label text, p_chats text[])
returns int language plpgsql security definer set search_path = public as $$
declare ids text[]; n int;
begin
  select coalesce(array_agg(distinct c), '{}') into ids from (
    select case
      when x ~ '@lid$' then coalesce((select phone || '@c.us' from wa_lids where lid = regexp_replace(x, ':\d+@', '@')), regexp_replace(x, ':\d+@', '@'))
      when x ~ '^\d{8,15}(:\d+)?@(c\.us|s\.whatsapp\.net)$' then regexp_replace(x, '^(\d+).*$', '\1') || '@c.us'
    end as c from unnest(coalesce(p_chats, '{}')) x) q where c is not null;
  update wa_contacts set labels = array_remove(labels, p_label) where session = p_session and p_label = any(labels) and not (chat_id = any(ids));
  update wa_contacts set labels = array_append(labels, p_label) where session = p_session and chat_id = any(ids) and not (p_label = any(labels));
  select count(*) into n from wa_contacts where session = p_session and p_label = any(labels);
  -- n_chats = bilangan chat pada telefon (termasuk chat yang belum ada dalam Inbox)
  update wa_labels set n_chats = greatest(n, cardinality(ids)), synced_at = now(), updated_at = now() where session = p_session and label_id = p_label;
  return n;
end $$;

-- 7) Guna padanan label -> peringkat/tag pada semua chat sedia ada (label paling jarang menang bila satu chat ada beberapa label)
create or replace function public.wa_labels_apply(p_session text)
returns int language plpgsql security definer set search_path = public as $$
declare l record; t text; n int; total int := 0;
begin
  for l in select * from wa_labels where session = p_session and enabled order by n_chats desc, name loop
    if l.stage is not null then
      update wa_contacts set stage = l.stage, sold_at = case when l.stage = 'beli' then coalesce(sold_at, now()) else sold_at end
        where session = p_session and l.label_id = any(labels) and stage is distinct from l.stage;
    else
      t := wa_label_tag(l.name);
      continue when t is null;
      update wa_contacts set tags = array_append(tags, t) where session = p_session and l.label_id = any(labels) and not (t = any(tags)) and cardinality(tags) < 12;
    end if;
    get diagnostics n = row_count; total := total + n;
  end loop;
  return total;
end $$;

-- 8) Label dipadam pada telefon
create or replace function public.wa_label_drop(p_session text, p_label text)
returns void language sql security definer set search_path = public as $$
  update wa_contacts set labels = array_remove(labels, p_label) where session = p_session and p_label = any(labels);
  delete from wa_labels where session = p_session and label_id = p_label;
$$;
revoke all on function public.wa_label_set(text,text,text,boolean), public.wa_label_replace(text,text,text[]), public.wa_labels_apply(text), public.wa_label_drop(text,text) from public, anon, authenticated;
grant execute on function public.wa_label_set(text,text,text,boolean), public.wa_label_replace(text,text,text[]), public.wa_labels_apply(text), public.wa_label_drop(text,text) to service_role;

-- 9) Ringkasan "semasa anda tiada" (nombor bisnes sahaja)
create or replace function public.wa_away_summary(p_since timestamptz)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare s timestamptz := greatest(coalesce(p_since, now() - interval '24 hours'), now() - interval '7 days'); out jsonb;
begin
  if not public.wa_allowed() then raise exception 'Akses tidak dibenarkan.'; end if;
  with biz as (
    select c.* from wa_contacts c
    where not exists (select 1 from wa_session_ai a where a.session = c.session and a.profile = 'peribadi')
      and c.chat_id !~ '@g\.us$' and not c.opted_out
  ), waiting as (
    select id, coalesce(nullif(name,''), phone, chat_id) as name, last_in_at from biz where last_dir = 'in' and last_in_at >= s
  )
  select jsonb_build_object(
    'since', s,
    'wrote', (select count(*) from biz where last_in_at >= s),
    'waiting', (select count(*) from biz where last_dir = 'in'),
    'new_customers', (select count(*) from biz where first_in_at >= s),
    'waiting_since', (select count(*) from waiting),
    'list', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'at', last_in_at) order by last_in_at) from (select * from waiting order by last_in_at limit 3) w), '[]'::jsonb)
  ) into out;
  return out;
end $$;

-- 10) Jualan bulan ini (ikut waktu Malaysia) + sasaran
create or replace function public.wa_month_sales()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m0 timestamptz := date_trunc('month', now() at time zone 'Asia/Kuala_Lumpur') at time zone 'Asia/Kuala_Lumpur'; out jsonb;
begin
  if not public.wa_allowed() then raise exception 'Akses tidak dibenarkan.'; end if;
  with biz as (
    select c.* from wa_contacts c
    where not exists (select 1 from wa_session_ai a where a.session = c.session and a.profile = 'peribadi')
  )
  select jsonb_build_object(
    'closed', coalesce((select sum(deal_value) from biz where sold_at >= m0), 0),
    'closed_n', (select count(*) from biz where sold_at >= m0),
    'open', coalesce((select sum(deal_value) from biz where sold_at is null and stage <> 'tak_jadi'), 0),
    'new_chats', (select count(*) from biz where first_in_at >= m0),
    'new_with_value', (select count(*) from biz where first_in_at >= m0 and deal_value > 0),
    'target', (select month_target from wa_settings where id = 1)
  ) into out;
  return out;
end $$;
create or replace function public.wa_month_target_set(p_target numeric)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.wa_is_owner() then raise exception 'Hanya Owner.'; end if;
  if p_target is not null and (p_target < 0 or p_target > 99999999) then raise exception 'Sasaran tidak sah.'; end if;
  update wa_settings set month_target = p_target where id = 1;
end $$;
revoke all on function public.wa_away_summary(timestamptz), public.wa_month_sales(), public.wa_month_target_set(numeric) from public, anon;
grant execute on function public.wa_away_summary(timestamptz), public.wa_month_sales(), public.wa_month_target_set(numeric) to authenticated;

-- 11) Realtime untuk label
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'wa_labels') then
    alter publication supabase_realtime add table public.wa_labels;
  end if;
exception when others then null; end $$;
