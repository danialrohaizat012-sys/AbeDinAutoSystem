begin;
insert into abedin_crm_private.crm_dashboard_owner_links(main_user_id,crm_user_id,enabled) values ('11111111-1111-4111-8111-111111111111','00000000-0000-4000-8000-000000000001',true),('22222222-2222-4222-8222-222222222222','00000000-0000-4000-8000-000000000002',true);
set local role service_role;
do $$
declare p jsonb:='{"name":"Fixture only","phone":"+60119999001","car":"Myvi","source":"TikTok","assigned_to":null,"stage":"Lead baharu","budget":35000,"due":"2027-01-01","priority":"Normal","note":"Synthetic"}'; r jsonb; l uuid; s jsonb;
begin
 if abedin_crm.owner_workspace_v3('22222222-2222-4222-8222-222222222222') is not null then raise exception 'Advisor allowed';end if;
 if abedin_crm.owner_workspace_v3('33333333-3333-4333-8333-333333333333') is not null then raise exception 'Unmapped allowed';end if;
 begin perform abedin_crm.owner_save_lead_v3('22222222-2222-4222-8222-222222222222',null,null,p);raise exception 'Unauthorized write';exception when insufficient_privilege then null;end;
 begin perform abedin_crm.owner_save_lead_v3('11111111-1111-4111-8111-111111111111',null,null,p||'{"version":999}');raise exception 'Mass assignment accepted';exception when invalid_parameter_value then null;end;
 r:=abedin_crm.owner_save_lead_v3('11111111-1111-4111-8111-111111111111',null,null,p);l:=(r->>'id')::uuid;
 if (r->>'version')::int<>1 then raise exception 'Wrong version';end if;
 begin perform abedin_crm.owner_save_lead_v3('11111111-1111-4111-8111-111111111111',null,null,p);raise exception 'Duplicate accepted';exception when unique_violation then null;end;
 r:=abedin_crm.owner_save_lead_v3('11111111-1111-4111-8111-111111111111',l,1,p||'{"stage":"Berminat"}');
 if (r->>'version')::int<>2 then raise exception 'Version not incremented';end if;
 begin perform abedin_crm.owner_save_lead_v3('11111111-1111-4111-8111-111111111111',l,1,p);raise exception 'Stale edit accepted';exception when serialization_failure then null;end;
 s:=abedin_crm.owner_workspace_v3('11111111-1111-4111-8111-111111111111');
 if (s->>'total')::int<>1 or s->'leads'->0->>'phone'<>'+60119999001' or (s->'leads'->0->>'budget')::numeric<>35000 then raise exception 'Full data incorrect';end if;
 s:=abedin_crm.owner_lead_history_v3('11111111-1111-4111-8111-111111111111',l);
 if jsonb_array_length(s)<>2 or exists(select 1 from jsonb_array_elements(s) e where e->>'actor_name'<>'CRM Test Owner') then raise exception 'Audit identity incorrect';end if;
 begin perform abedin_crm.owner_decide_v3('11111111-1111-4111-8111-111111111111',l,1,'approved');raise exception 'Stale decision accepted';exception when insufficient_privilege then null;end;
 r:=abedin_crm.owner_decide_v3('11111111-1111-4111-8111-111111111111',l,2,'approved');
 if r->>'status'<>'approved' then raise exception 'Decision failed';end if;
 begin perform abedin_crm.owner_decide_v3('11111111-1111-4111-8111-111111111111',l,2,'rejected');raise exception 'Duplicate decision accepted';exception when unique_violation then null;end;
 if has_table_privilege(current_user,'abedin_crm.crm_leads','SELECT') or has_table_privilege(current_user,'abedin_crm.crm_leads','INSERT') or has_table_privilege(current_user,'abedin_crm.crm_leads','UPDATE') then raise exception 'Broad access granted';end if;
 raise notice 'PASS V3: verified owner reads, create/edit, audit identity, dedup, optimistic lock, decisions, and no direct table access';
end $$;
reset role;
set local role authenticated;
do $$ begin
 begin perform abedin_crm.owner_workspace_v3('11111111-1111-4111-8111-111111111111');raise exception 'Authenticated RPC allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
set local role anon;
do $$ begin
 begin perform abedin_crm.owner_workspace_v3('11111111-1111-4111-8111-111111111111');raise exception 'Anon RPC allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
update abedin_crm_private.crm_dashboard_owner_links set enabled=false;
set local role service_role;
do $$ begin if abedin_crm.owner_workspace_v3('11111111-1111-4111-8111-111111111111') is not null then raise exception 'Disabled link allowed';end if;end $$;
reset role;
rollback;
select 'PASS V3: direct access and disabled mapping denied; disposable fixture rolled back' as result;
