-- Cloud API only. No dependency on legacy messaging tables.
begin;
create table public.wa_cloud_consent (
 phone text primary key check(phone ~ '^\+601[0-9]{8,9}$'),
 opted_in_at timestamptz not null,
 evidence text not null check(length(trim(evidence)) between 5 and 500),
 recorded_by uuid not null,
 revoked_at timestamptz
);
create table public.wa_cloud_outbox (
 id uuid primary key default gen_random_uuid(),
 lead_id uuid not null references public.tiktok_leads(id) on delete restrict,
 phone text not null unique check(phone ~ '^\+601[0-9]{8,9}$'),
 template_name text not null, template_language text not null,
 actor_id uuid not null, created_at timestamptz not null default now(),
 state text not null default 'reserved' check(state in ('reserved','accepted','failed','unknown')),
 meta_id text unique
);
create table public.wa_cloud_inbound (
 meta_id text primary key, phone text not null, message_text text not null,
 received_at timestamptz not null, created_at timestamptz not null default now()
);
create table public.wa_cloud_delivery (
 meta_id text not null, status text not null check(status in ('sent','delivered','read','failed')),
 occurred_at timestamptz not null, primary key(meta_id,status,occurred_at)
);
create table public.wa_cloud_suppression (
 phone text primary key, created_at timestamptz not null default now()
);
alter table public.wa_cloud_consent enable row level security;
alter table public.wa_cloud_outbox enable row level security;
alter table public.wa_cloud_inbound enable row level security;
alter table public.wa_cloud_delivery enable row level security;
alter table public.wa_cloud_suppression enable row level security;
revoke all on public.wa_cloud_consent,public.wa_cloud_outbox,public.wa_cloud_inbound,public.wa_cloud_delivery,public.wa_cloud_suppression from public,anon,authenticated;
grant select,insert,update on public.wa_cloud_consent,public.wa_cloud_outbox,public.wa_cloud_inbound,public.wa_cloud_delivery,public.wa_cloud_suppression to service_role;
create function public.wa_cloud_reserve(p_lead uuid,p_actor uuid,p_template text,p_language text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare v_phone text; v_id uuid;
begin
 perform pg_advisory_xact_lock(72631041);
 if not exists(select 1 from public.profiles where id=p_actor and enabled=true and role='owner') then raise exception 'owner_required'; end if;
 select phone into v_phone from public.tiktok_leads where id=p_lead and status='new';
 if v_phone is null then raise exception 'new_lead_required'; end if;
 if not exists(select 1 from public.wa_cloud_consent where phone=v_phone and revoked_at is null and opted_in_at<=now()) or exists(select 1 from public.wa_cloud_suppression where phone=v_phone) then raise exception 'consent_required'; end if;
 if (select count(*) from public.wa_cloud_outbox where created_at >= (date_trunc('day',now() at time zone 'Asia/Kuala_Lumpur') at time zone 'Asia/Kuala_Lumpur')) >= 10 then raise exception 'pilot_limit'; end if;
 insert into public.wa_cloud_outbox(lead_id,phone,template_name,template_language,actor_id) values(p_lead,v_phone,p_template,p_language,p_actor) on conflict(phone) do nothing returning id into v_id;
 if v_id is null then raise exception 'duplicate_phone'; end if;
 return v_id;
end $$;
revoke all on function public.wa_cloud_reserve(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.wa_cloud_reserve(uuid,uuid,text,text) to service_role;
commit;
