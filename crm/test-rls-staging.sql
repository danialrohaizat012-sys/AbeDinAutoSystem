-- V9: isolated CRM schemas only. Review and test locally before any shared-project installation.
-- DISPOSABLE LOCAL DATABASE ONLY. Never create auth fixtures on the shared live project.
-- Provision three test members first, with display names exactly as below:
-- CRM Test Owner (owner), CRM Test Advisor A (advisor, active=true, can_edit=true),
-- CRM Test Advisor B (advisor, active=true, can_edit=false).
-- Runs in transaction and rolls back; no real customer data should exist.
begin;
do $$ begin
 if (select count(*) from abedin_crm.crm_members where display_name in ('CRM Test Owner','CRM Test Advisor A','CRM Test Advisor B'))<>3 then raise exception 'Provision exactly 3 CRM test members first'; end if;
 if not exists(select 1 from abedin_crm.crm_members where display_name='CRM Test Owner' and role='owner' and active) or not exists(select 1 from abedin_crm.crm_members where display_name='CRM Test Advisor A' and role='advisor' and active and can_edit) or not exists(select 1 from abedin_crm.crm_members where display_name='CRM Test Advisor B' and role='advisor' and active and not can_edit) then raise exception 'Wrong test member permissions'; end if;
end $$;
select set_config('crmtest.owner',(select user_id::text from abedin_crm.crm_members where display_name='CRM Test Owner'),true);
select set_config('crmtest.a',(select user_id::text from abedin_crm.crm_members where display_name='CRM Test Advisor A'),true);
select set_config('crmtest.b',(select user_id::text from abedin_crm.crm_members where display_name='CRM Test Advisor B'),true);
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('crmtest.owner'),true);
insert into abedin_crm.crm_leads(name,phone,source,assigned_to) values ('V7 RLS fixture A','+60100000001','Lain-lain',current_setting('crmtest.a')::uuid),('V7 RLS fixture B','+60100000002','Lain-lain',current_setting('crmtest.b')::uuid);
select set_config('crmtest.lead_a',(select id::text from abedin_crm.crm_leads where phone='+60100000001'),true);
select set_config('crmtest.lead_b',(select id::text from abedin_crm.crm_leads where phone='+60100000002'),true);
insert into abedin_crm.crm_owner_decisions(lead_id,lead_version,status) values(current_setting('crmtest.lead_a')::uuid,1,'approved');
do $$ begin
 if not exists(select 1 from abedin_crm.crm_owner_decisions where lead_id=current_setting('crmtest.lead_a')::uuid and actor=auth.uid() and status='approved') then raise exception 'Owner decision not visible'; end if;
 begin insert into abedin_crm.crm_owner_decisions(lead_id,lead_version,status) values(current_setting('crmtest.lead_a')::uuid,1,'rejected'); raise exception 'Duplicate decision permitted'; exception when unique_violation then null; end;
end $$;
select set_config('request.jwt.claim.sub',current_setting('crmtest.a'),true);
do $$ declare n int; begin
 if not exists(select 1 from abedin_crm.crm_leads where id=current_setting('crmtest.lead_a')::uuid) then raise exception 'Advisor cannot see assigned lead'; end if;
 if exists(select 1 from abedin_crm.crm_leads where id=current_setting('crmtest.lead_b')::uuid) then raise exception 'Cross-advisor read'; end if;
 if exists(select 1 from abedin_crm.crm_owner_decisions) then raise exception 'Advisor can read decisions'; end if;
 update abedin_crm.crm_leads set note='Updated by advisor A' where id=current_setting('crmtest.lead_a')::uuid; get diagnostics n=row_count; if n<>1 then raise exception 'Assigned edit did not save'; end if;
 update abedin_crm.crm_leads set note='Forbidden' where id=current_setting('crmtest.lead_b')::uuid; get diagnostics n=row_count; if n<>0 then raise exception 'Cross-advisor edit'; end if;
 begin update abedin_crm.crm_leads set assigned_to=current_setting('crmtest.b')::uuid where id=current_setting('crmtest.lead_a')::uuid; raise exception 'Advisor reassignment allowed'; exception when insufficient_privilege then null; end;
 begin insert into abedin_crm.crm_owner_decisions(lead_id,lead_version,status) values(current_setting('crmtest.lead_a')::uuid,2,'approved'); raise exception 'Advisor decision allowed'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claim.sub',current_setting('crmtest.b'),true);
do $$ declare n int; begin
 if not exists(select 1 from abedin_crm.crm_leads where id=current_setting('crmtest.lead_b')::uuid) then raise exception 'Read-only advisor cannot read'; end if;
 update abedin_crm.crm_leads set note='Forbidden' where id=current_setting('crmtest.lead_b')::uuid; get diagnostics n=row_count; if n<>0 then raise exception 'Read-only edit allowed'; end if;
end $$;
select set_config('request.jwt.claim.sub',current_setting('crmtest.owner'),true);
do $$ begin
 if not exists(select 1 from abedin_crm.crm_leads where id=current_setting('crmtest.lead_a')::uuid and version=2 and note='Updated by advisor A') then raise exception 'Version / edit failed'; end if;
 begin insert into abedin_crm.crm_owner_decisions(lead_id,lead_version,status) values(current_setting('crmtest.lead_a')::uuid,1,'approved'); raise exception 'Stale version allowed'; exception when insufficient_privilege then null; end;
 begin update abedin_crm.crm_owner_decisions set status='rejected' where lead_id=current_setting('crmtest.lead_a')::uuid; raise exception 'Decision mutation allowed'; exception when insufficient_privilege then null; end;
end $$;
update abedin_crm.crm_members set active=false where user_id=current_setting('crmtest.a')::uuid;
select set_config('request.jwt.claim.sub',current_setting('crmtest.a'),true);
do $$ begin if exists(select 1 from abedin_crm.crm_leads) then raise exception 'Disabled advisor retains access'; end if; end $$;
reset role;
-- Existing Auth user with no CRM membership. No change to shared Auth.
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',true);
do $$ declare n int; begin
 if exists(select 1 from abedin_crm.crm_members) or exists(select 1 from abedin_crm.crm_leads) or exists(select 1 from abedin_crm.crm_audit) or exists(select 1 from abedin_crm.crm_owner_decisions) then raise exception 'Nonmember CRM read'; end if;
 update abedin_crm.crm_leads set note='Forbidden'; get diagnostics n=row_count; if n<>0 then raise exception 'Nonmember edit'; end if;
 begin insert into abedin_crm.crm_leads(name,phone,source) values ('Forbidden','+60100000003','Lain-lain'); raise exception 'Nonmember insert'; exception when insufficient_privilege then null; end;
end $$;
reset role;
-- V11: delete disposable Auth identity while CRM records remain, then simulate stale token.
-- Use advisor B (still active with lead assigned); deletion must not be blocked by CRM.
delete from auth.users where id=current_setting('crmtest.b')::uuid;
do $$ begin
 if exists(select 1 from auth.users where id=current_setting('crmtest.b')::uuid) then raise exception 'Auth identity deletion blocked'; end if;
 if not exists(select 1 from abedin_crm.crm_members where user_id=current_setting('crmtest.b')::uuid) then raise exception 'CRM history removed'; end if;
 begin insert into abedin_crm.crm_members(user_id,display_name,role) values ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','Missing user','advisor'); raise exception 'Missing identity accepted'; exception when foreign_key_violation then null; end;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub',current_setting('crmtest.b'),true);
do $$ begin
 if exists(select 1 from abedin_crm.crm_members) or exists(select 1 from abedin_crm.crm_leads) or exists(select 1 from abedin_crm.crm_audit) then raise exception 'Deleted Auth identity retains CRM access'; end if;
end $$;
reset role;
set local role anon;
do $$ begin begin perform 1 from abedin_crm.crm_leads; raise exception 'Anonymous access allowed'; exception when insufficient_privilege then null; end; end $$;
reset role;
rollback;
select 'V11 RLS checks passed; fixture transaction rolled back' as result;
