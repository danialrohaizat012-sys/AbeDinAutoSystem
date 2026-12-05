-- V12 regression using synthetic rows and a reproduction of selected original policies.
-- Every CRM write in this test is rolled back.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
insert into abedin_crm.crm_leads(name,phone,source,assigned_to) values('Synthetic V12 lead','+60100000009','Lain-lain','00000000-0000-4000-8000-000000000002');
do $$ begin
 if not exists(select 1 from public.sewa_agreements where id=1) then raise exception 'Existing rental owner access regressed'; end if;
 if not exists(select 1 from abedin_crm.crm_leads where phone='+60100000009') then raise exception 'CRM owner access failed'; end if;
 raise notice 'PASS dual authorized owner retains both permitted accesses';
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
do $$ declare n int; begin
 if not exists(select 1 from abedin_crm.crm_leads where phone='+60100000009') then raise exception 'CRM advisor cannot see own lead'; end if;
 if exists(select 1 from public.sewa_agreements) then raise exception 'CRM membership granted rental access'; end if;
 update public.sewa_agreements set note='Forbidden' where id=1; get diagnostics n=row_count;
 if n<>0 then raise exception 'CRM membership granted rental write'; end if;
 update abedin_crm.crm_leads set note='Synthetic CRM update' where phone='+60100000009'; get diagnostics n=row_count;
 if n<>1 then raise exception 'CRM advisor edit failed'; end if;
 if not exists(select 1 from public.bm_draws where id=1) then raise exception 'Existing intentionally public draw unavailable'; end if;
 begin update public.bm_draws set title='Forbidden' where id=1; raise exception 'CRM membership granted badminton write'; exception when insufficient_privilege then null; end;
 raise notice 'PASS CRM-only advisor denied private rental reads and writes and badminton writes';
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',true);
do $$ declare n int; begin
 if not exists(select 1 from public.sewa_agreements where id=1) then raise exception 'Rental-only access regressed'; end if;
 if exists(select 1 from abedin_crm.crm_members) or exists(select 1 from abedin_crm.crm_leads) or exists(select 1 from abedin_crm.crm_audit) or exists(select 1 from abedin_crm.crm_owner_decisions) then raise exception 'Rental membership granted CRM read'; end if;
 update abedin_crm.crm_leads set note='Forbidden'; get diagnostics n=row_count; if n<>0 then raise exception 'Rental membership granted CRM edit'; end if;
 begin insert into abedin_crm.crm_leads(name,phone,source) values ('Forbidden','+60100000010','Lain-lain'); raise exception 'Rental membership granted CRM insert'; exception when insufficient_privilege then null; end;
 raise notice 'PASS rental-only identity denied CRM data and writes';
end $$;
reset role;
set local role anon;
do $$ begin
 if not exists(select 1 from public.bm_draws where id=1) then raise exception 'Public badminton read regressed'; end if;
 begin perform 1 from abedin_crm.crm_leads; raise exception 'Anonymous CRM access'; exception when insufficient_privilege then null; end;
 raise notice 'PASS public badminton access unchanged; anonymous CRM blocked';
end $$;
reset role;
do $$ begin
 if (select count(*) from public.profiles)<>4 then raise exception 'CRM created or removed original profiles'; end if;
 if (select note from public.sewa_agreements where id=1) is distinct from 'Synthetic rental agreement' then raise exception 'Original rental row changed'; end if;
 if (select title from public.bm_draws where id=1) is distinct from 'Synthetic public draw' then raise exception 'Original badminton row changed'; end if;
 if exists(select 1 from pg_constraint c join pg_class t on t.oid=c.conrelid join pg_namespace s on s.oid=t.relnamespace join pg_class f on f.oid=c.confrelid join pg_namespace fs on fs.oid=f.relnamespace where c.contype='f' and s.nspname in ('abedin_crm','abedin_crm_private') and fs.nspname not in ('abedin_crm','abedin_crm_private')) then raise exception 'CRM foreign key to outside schema'; end if;
 raise notice 'PASS no external CRM foreign keys or original fixture changes';
end $$;
rollback;
select 'V12 cross-module fixture checks passed' as result;
