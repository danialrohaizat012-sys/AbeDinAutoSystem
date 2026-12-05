begin;
insert into abedin_crm_private.crm_dashboard_owner_links(main_user_id,crm_user_id,enabled) values
 ('11111111-1111-4111-8111-111111111111','00000000-0000-4000-8000-000000000001',true),
 ('22222222-2222-4222-8222-222222222222','00000000-0000-4000-8000-000000000002',true);
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
insert into abedin_crm.crm_leads(name,phone,source,note) select 'Synthetic '||n,'+60110000'||lpad(n::text,3,'0'),'Lain-lain','Never expose note' from generate_series(1,101) n;
do $$ begin
 begin perform abedin_crm.owner_pilot_snapshot('11111111-1111-4111-8111-111111111111');raise exception 'Authenticated caller can invoke privileged RPC';exception when insufficient_privilege then null;end;
end $$;
reset role;
set local role anon;
do $$ begin
 begin perform abedin_crm.owner_pilot_snapshot('11111111-1111-4111-8111-111111111111');raise exception 'Anon can invoke privileged RPC';exception when insufficient_privilege then null;end;
end $$;
reset role;
set local role service_role;
do $$ declare s jsonb;begin
 if has_table_privilege(current_user,'abedin_crm.crm_leads','SELECT') or has_table_privilege(current_user,'abedin_crm.crm_leads','INSERT') or has_table_privilege(current_user,'abedin_crm.crm_members','SELECT') or has_table_privilege(current_user,(select c.oid from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='abedin_crm_private' and c.relname='crm_dashboard_owner_links'),'SELECT') then raise exception 'Bridge role received broad table access';end if;
 s:=abedin_crm.owner_pilot_snapshot('11111111-1111-4111-8111-111111111111');
 if s is null or s->>'owner'<>'CRM Test Owner' or (s->>'total')::integer<>101 or jsonb_array_length(s->'leads')<>100 or (s->'stages'->>'Lead baharu')::integer<>101 then raise exception 'Wrong snapshot, aggregate or bound';end if;
 if exists(select 1 from jsonb_array_elements(s->'leads') a where a ?| array['phone','note','budget','assigned_to']) then raise exception 'Unexpected sensitive fields';end if;
 if abedin_crm.owner_pilot_snapshot('22222222-2222-4222-8222-222222222222') is not null or abedin_crm.owner_pilot_snapshot('33333333-3333-4333-8333-333333333333') is not null then raise exception 'Advisor or unlinked identity allowed';end if;
 raise notice 'PASS: fixed RPC only, anonymous/authenticated denied, mapped owner only, minimized snapshot capped at 100';
end $$;
reset role;
update abedin_crm_private.crm_dashboard_owner_links set enabled=false where main_user_id='11111111-1111-4111-8111-111111111111';
set local role service_role;
do $$ begin if abedin_crm.owner_pilot_snapshot('11111111-1111-4111-8111-111111111111') is not null then raise exception 'Disabled link allowed';end if;end $$;
reset role;
update abedin_crm_private.crm_dashboard_owner_links set enabled=true where main_user_id='11111111-1111-4111-8111-111111111111';
update auth.users set banned_until=now()+interval '1 day' where id='00000000-0000-4000-8000-000000000001';
set local role service_role;
do $$ begin if abedin_crm.owner_pilot_snapshot('11111111-1111-4111-8111-111111111111') is not null then raise exception 'Banned CRM owner allowed';end if;end $$;
reset role;
update auth.users set banned_until=null where id='00000000-0000-4000-8000-000000000001';
delete from auth.users where id='00000000-0000-4000-8000-000000000001';
set local role service_role;
do $$ begin if abedin_crm.owner_pilot_snapshot('11111111-1111-4111-8111-111111111111') is not null then raise exception 'Deleted CRM owner allowed';end if;end $$;
reset role;
rollback;
select 'PASS: bridge RPC and revocation checks completed in disposable PostgreSQL' as result;
