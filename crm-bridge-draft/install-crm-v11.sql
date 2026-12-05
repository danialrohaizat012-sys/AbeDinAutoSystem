-- V11 atomic CRM installation. DISPOSABLE STAGING FIRST.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';
-- V9: isolated CRM schemas only. Review and test locally before any shared-project installation.

create schema abedin_crm;
revoke all on schema abedin_crm from public, anon, authenticated;
grant usage on schema abedin_crm to authenticated;
create schema abedin_crm_private;
revoke all on schema abedin_crm_private from public, anon, authenticated;
grant usage on schema abedin_crm_private to authenticated;
create table abedin_crm.crm_members (
 user_id uuid primary key, -- no FK to shared Auth: never block existing account removal
 display_name text not null check (length(trim(display_name)) between 1 and 100),
 role text not null check (role in ('owner','advisor')),
 active boolean not null default true,
 can_edit boolean not null default false
);
create function abedin_crm_private.validate_member_identity() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if (TG_OP = 'INSERT' or new.active) and not exists (select 1 from auth.users u where u.id=new.user_id) then
   raise exception 'CRM membership requires existing Auth identity' using errcode='23503';
 end if;
 return new;
end; $$;
revoke all on function abedin_crm_private.validate_member_identity() from public,anon,authenticated;
create trigger crm_member_identity before insert or update on abedin_crm.crm_members
for each row execute function abedin_crm_private.validate_member_identity();
create table abedin_crm.crm_leads (
 id uuid primary key default gen_random_uuid(),
 name text not null check (length(trim(name)) between 1 and 100),
 phone text not null unique check (phone ~ '^\+[1-9][0-9]{7,14}$'),
 car text not null default '' check (length(car)<=100),
 source text not null check (source in ('TikTok','Facebook','Katalog','Agen','Walk-in','Lain-lain')),
 assigned_to uuid references abedin_crm.crm_members(user_id) on delete restrict,
 stage text not null default 'Lead baharu' check (stage in ('Lead baharu','Dihubungi','Berminat','Temujanji','Permohonan loan','Loan lulus / tunai','Booking','Jualan selesai','Tidak berjaya')),
 budget numeric(12,2) check (budget between 0 and 10000000),
 due date,
 priority text not null default 'Normal' check (priority in ('Normal','Tinggi','Rendah')),
 note text not null default '' check (length(note)<=500),
 version integer not null default 1,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check (stage <> 'Tidak berjaya' or length(trim(note)) > 0)
);
create table abedin_crm.crm_audit (
 id uuid primary key default gen_random_uuid(),
 lead_id uuid not null references abedin_crm.crm_leads(id) on delete restrict,
 actor uuid not null references abedin_crm.crm_members(user_id) on delete restrict,
 action text not null check (action in ('create','update')),
 old_stage text, new_stage text not null,
 happened_at timestamptz not null default now()
);
create index crm_leads_assignment_idx on abedin_crm.crm_leads(assigned_to);
create index crm_leads_due_idx on abedin_crm.crm_leads(due) where due is not null;
create index crm_audit_lead_idx on abedin_crm.crm_audit(lead_id,happened_at desc);
-- Private functions are deliberately outside the exposed API schema.
create function abedin_crm_private.is_owner() returns boolean language sql stable security definer set search_path='' as $$
 select exists (select 1 from abedin_crm.crm_members where user_id=(select auth.uid()) and active and exists (select 1 from auth.users u where u.id=(select auth.uid())) and role='owner');
$$;
create function abedin_crm_private.is_active() returns boolean language sql stable security definer set search_path='' as $$
 select exists (select 1 from abedin_crm.crm_members where user_id=(select auth.uid()) and active and exists (select 1 from auth.users u where u.id=(select auth.uid())));
$$;
create function abedin_crm_private.may_edit() returns boolean language sql stable security definer set search_path='' as $$
 select exists (select 1 from abedin_crm.crm_members where user_id=(select auth.uid()) and active and exists (select 1 from auth.users u where u.id=(select auth.uid())) and (role='owner' or can_edit));
$$;
revoke all on all functions in schema abedin_crm_private from public, anon, authenticated;
grant execute on function abedin_crm_private.is_owner(),abedin_crm_private.is_active(),abedin_crm_private.may_edit() to authenticated;
alter table abedin_crm.crm_members enable row level security;
alter table abedin_crm.crm_leads enable row level security;
alter table abedin_crm.crm_audit enable row level security;
revoke all on abedin_crm.crm_members,abedin_crm.crm_leads,abedin_crm.crm_audit from public,anon,authenticated;
grant select on abedin_crm.crm_members,abedin_crm.crm_leads,abedin_crm.crm_audit to authenticated;
grant update(display_name,active,can_edit) on abedin_crm.crm_members to authenticated;
grant insert(name,phone,car,source,assigned_to,stage,budget,due,priority,note),update(name,phone,car,source,assigned_to,stage,budget,due,priority,note) on abedin_crm.crm_leads to authenticated;
create policy crm_member_read on abedin_crm.crm_members for select to authenticated using ((select abedin_crm_private.is_owner()) or (user_id=(select auth.uid()) and (select abedin_crm_private.is_active())));
create policy crm_member_edit on abedin_crm.crm_members for update to authenticated using ((select abedin_crm_private.is_owner()) and role='advisor') with check ((select abedin_crm_private.is_owner()) and role='advisor');
create policy crm_lead_read on abedin_crm.crm_leads for select to authenticated using ((select abedin_crm_private.is_owner()) or ((select abedin_crm_private.is_active()) and assigned_to=(select auth.uid())));
create policy crm_lead_create on abedin_crm.crm_leads for insert to authenticated with check ((select abedin_crm_private.is_owner()) or ((select abedin_crm_private.may_edit()) and assigned_to=(select auth.uid())));
create policy crm_lead_edit on abedin_crm.crm_leads for update to authenticated using ((select abedin_crm_private.is_owner()) or ((select abedin_crm_private.may_edit()) and assigned_to=(select auth.uid()))) with check ((select abedin_crm_private.is_owner()) or ((select abedin_crm_private.may_edit()) and assigned_to=(select auth.uid())));
create policy crm_audit_read on abedin_crm.crm_audit for select to authenticated using (exists(select 1 from abedin_crm.crm_leads l where l.id=lead_id));
-- Audit is append-only for application users. Trigger runs with restricted search_path.
create function abedin_crm_private.stamp_lead() returns trigger language plpgsql set search_path='' as $$
begin new.version:=old.version+1; new.updated_at:=now(); return new; end;
$$;
create trigger crm_stamp before update on abedin_crm.crm_leads for each row execute function abedin_crm_private.stamp_lead();
create function abedin_crm_private.log_lead() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not abedin_crm_private.is_active() then raise exception 'CRM actor not authorized'; end if;
 insert into abedin_crm.crm_audit(lead_id,actor,action,old_stage,new_stage)
 values(new.id,auth.uid(),case when TG_OP='INSERT' then 'create' else 'update' end,case when TG_OP='UPDATE' then old.stage else null end,new.stage);
 return new;
end; $$;
revoke all on function abedin_crm_private.stamp_lead(),abedin_crm_private.log_lead() from public,anon,authenticated;
create trigger crm_log after insert or update on abedin_crm.crm_leads for each row execute function abedin_crm_private.log_lead();

-- insert into abedin_crm.crm_members(user_id,display_name,role,can_edit) values ('OWNER_UUID','Owner','owner',true);
-- insert into abedin_crm.crm_members(user_id,display_name,role,can_edit) values ('ADVISOR_UUID','Staff A','advisor',false);

-- V9: isolated CRM schemas only. Review and test locally before any shared-project installation.

create table abedin_crm.crm_owner_decisions (
 id uuid primary key default gen_random_uuid(),
 lead_id uuid not null references abedin_crm.crm_leads(id) on delete restrict,
 lead_version integer not null check (lead_version > 0),
 decision_day date not null default ((now() at time zone 'Asia/Kuala_Lumpur')::date),
 status text not null check (status in ('approved','rejected')),
 actor uuid not null default auth.uid() references abedin_crm.crm_members(user_id) on delete restrict,
 created_at timestamptz not null default now(),
 unique(lead_id,lead_version,decision_day)
);
alter table abedin_crm.crm_owner_decisions enable row level security;
revoke all on abedin_crm.crm_owner_decisions from public,anon,authenticated;
grant select on abedin_crm.crm_owner_decisions to authenticated;
grant insert(lead_id,lead_version,status) on abedin_crm.crm_owner_decisions to authenticated;
create policy crm_owner_decision_read on abedin_crm.crm_owner_decisions for select to authenticated using ((select abedin_crm_private.is_owner()));
create policy crm_owner_decision_insert on abedin_crm.crm_owner_decisions for insert to authenticated with check (
 (select abedin_crm_private.is_owner()) and actor=(select auth.uid())
 and exists (select 1 from abedin_crm.crm_leads l where l.id=lead_id and l.version=lead_version and l.stage not in ('Jualan selesai','Tidak berjaya'))
);
create index crm_decision_actor_idx on abedin_crm.crm_owner_decisions(actor);
create index crm_decision_history_idx on abedin_crm.crm_owner_decisions(created_at desc);

-- V9: isolated CRM schemas only. Review and test locally before any shared-project installation.

create function abedin_crm_private.validate_decision_version() returns trigger
language plpgsql security invoker set search_path='' as $$
declare locked_version integer; locked_stage text;
begin
  if not abedin_crm_private.is_owner() or new.actor is distinct from auth.uid() then
    raise exception 'CRM owner required' using errcode='42501';
  end if;
  select l.version,l.stage into locked_version,locked_stage
    from abedin_crm.crm_leads l where l.id=new.lead_id for update;
  if not found or locked_version is distinct from new.lead_version
    or locked_stage in ('Jualan selesai','Tidak berjaya') then
    raise exception 'CRM lead changed or closed' using errcode='42501';
  end if;
  return new;
end $$;
revoke all on function abedin_crm_private.validate_decision_version() from public,anon,authenticated;
create trigger crm_decision_version_guard before insert on abedin_crm.crm_owner_decisions
for each row execute function abedin_crm_private.validate_decision_version();

commit;
