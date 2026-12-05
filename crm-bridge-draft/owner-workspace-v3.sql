-- V3 DRAFT. Install only after explicit approval to expand owner data and writes.
-- Existing pilot, Auth, main database, rental and badminton remain unchanged.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
create function abedin_crm_private.sso_v3_owner(p_main_user_id uuid)
returns uuid language sql stable security definer set search_path='' as $$
 select m.user_id from abedin_crm_private.crm_dashboard_owner_links l
 join abedin_crm.crm_members m on m.user_id=l.crm_user_id
 join auth.users u on u.id=m.user_id
 where l.main_user_id=p_main_user_id and l.enabled and m.active and m.role='owner'
 and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<now())
$$;
revoke all on function abedin_crm_private.sso_v3_owner(uuid) from public,anon,authenticated,service_role;
create function abedin_crm.owner_workspace_v3(p_main_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare target uuid; result jsonb;
begin
 target:=abedin_crm_private.sso_v3_owner(p_main_user_id);
 if target is null then return null; end if;
 select jsonb_build_object(
 'owner',(select display_name from abedin_crm.crm_members where user_id=target),
 'total',(select count(*) from abedin_crm.crm_leads),
 'stages',coalesce((select jsonb_object_agg(stage,n) from (select stage,count(*) n from abedin_crm.crm_leads group by stage) q),'{}'::jsonb),
 'members',coalesce((select jsonb_agg(to_jsonb(m) order by m.display_name,m.user_id) from (select user_id,display_name,role,active,can_edit from abedin_crm.crm_members order by display_name,user_id limit 200) m),'[]'::jsonb),
 'leads',coalesce((select jsonb_agg(to_jsonb(r) order by r.updated_at desc,r.id) from (
 select l.id,l.name,l.phone,l.car,l.source,l.stage,l.priority,l.due,l.updated_at,l.budget,l.note,l.assigned_to,l.version,
 coalesce(m.display_name,'Belum ditugaskan') as assigned
 from abedin_crm.crm_leads l left join abedin_crm.crm_members m on m.user_id=l.assigned_to
 order by l.updated_at desc,l.id limit 100) r),'[]'::jsonb),
 'decisions',coalesce((select jsonb_agg(to_jsonb(d) order by d.created_at desc,d.id) from (
 select id,lead_id,lead_version,decision_day,status,actor,created_at from abedin_crm.crm_owner_decisions order by created_at desc,id limit 50) d),'[]'::jsonb)
 ) into result;
 return result;
end $$;
create function abedin_crm.owner_lead_history_v3(p_main_user_id uuid,p_lead_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if abedin_crm_private.sso_v3_owner(p_main_user_id) is null then return null; end if;
 return coalesce((select jsonb_agg(to_jsonb(a) order by a.happened_at desc,a.id) from (
 select h.id,h.action,h.old_stage,h.new_stage,h.happened_at,m.display_name as actor_name
 from abedin_crm.crm_audit h join abedin_crm.crm_members m on m.user_id=h.actor
 where h.lead_id=p_lead_id order by h.happened_at desc,h.id limit 30) a),'[]'::jsonb);
end $$;
-- Explicit allowlist. No delete, dynamic SQL, role changes or arbitrary tables.
-- Existing audit trigger must record the approved CRM owner UUID, not the foreign project UUID.
create function abedin_crm.owner_save_lead_v3(p_main_user_id uuid,p_lead_id uuid,p_expected_version integer,p_payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare target uuid; saved abedin_crm.crm_leads%rowtype; a uuid; prev_sub text; prev_claims text;
begin
 target:=abedin_crm_private.sso_v3_owner(p_main_user_id);
 if target is null then raise exception 'CRM owner required' using errcode='42501';end if;
 if p_payload is null or jsonb_typeof(p_payload)<>'object' or (p_payload - array['name','phone','car','source','assigned_to','stage','budget','due','priority','note'])<>'{}'::jsonb
 or not (p_payload ?& array['name','phone','car','source','assigned_to','stage','budget','due','priority','note'])
 then raise exception 'Invalid CRM fields' using errcode='22023';end if;
 a:=nullif(p_payload->>'assigned_to','')::uuid;
 if a is not null and not exists(select 1 from abedin_crm.crm_members where user_id=a and active) then raise exception 'Inactive assignee' using errcode='22023';end if;
 if (p_lead_id is null)<>(p_expected_version is null) or (p_expected_version is not null and p_expected_version<1) then raise exception 'Invalid version' using errcode='22023';end if;
 prev_sub:=current_setting('request.jwt.claim.sub',true);prev_claims:=current_setting('request.jwt.claims',true);
 perform set_config('request.jwt.claim.sub',target::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',target,'role','authenticated')::text,true);
 if p_lead_id is null then
 insert into abedin_crm.crm_leads(name,phone,car,source,assigned_to,stage,budget,due,priority,note)
 values(trim(p_payload->>'name'),p_payload->>'phone',p_payload->>'car',p_payload->>'source',a,p_payload->>'stage',nullif(p_payload->>'budget','')::numeric,nullif(p_payload->>'due','')::date,p_payload->>'priority',p_payload->>'note') returning * into saved;
 else
 update abedin_crm.crm_leads set name=trim(p_payload->>'name'),phone=p_payload->>'phone',car=p_payload->>'car',source=p_payload->>'source',assigned_to=a,stage=p_payload->>'stage',budget=nullif(p_payload->>'budget','')::numeric,due=nullif(p_payload->>'due','')::date,priority=p_payload->>'priority',note=p_payload->>'note'
 where id=p_lead_id and version=p_expected_version returning * into saved;
 if not found then raise exception 'CRM record changed or missing' using errcode='40001';end if;
 end if;
 perform set_config('request.jwt.claim.sub',coalesce(prev_sub,''),true);
 perform set_config('request.jwt.claims',coalesce(prev_claims,''),true);
 return jsonb_build_object('id',saved.id,'version',saved.version);
end $$;
create function abedin_crm.owner_decide_v3(p_main_user_id uuid,p_lead_id uuid,p_expected_version integer,p_status text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare target uuid; saved abedin_crm.crm_owner_decisions%rowtype; prev_sub text;prev_claims text;
begin
 target:=abedin_crm_private.sso_v3_owner(p_main_user_id);
 if target is null then raise exception 'CRM owner required' using errcode='42501';end if;
 if p_status is null or p_status not in ('approved','rejected') or p_expected_version is null or p_expected_version<1 then raise exception 'Invalid decision' using errcode='22023';end if;
 prev_sub:=current_setting('request.jwt.claim.sub',true);prev_claims:=current_setting('request.jwt.claims',true);
 perform set_config('request.jwt.claim.sub',target::text,true);
 perform set_config('request.jwt.claims',jsonb_build_object('sub',target,'role','authenticated')::text,true);
 insert into abedin_crm.crm_owner_decisions(lead_id,lead_version,status,actor) values(p_lead_id,p_expected_version,p_status,target) returning * into saved;
 perform set_config('request.jwt.claim.sub',coalesce(prev_sub,''),true);
 perform set_config('request.jwt.claims',coalesce(prev_claims,''),true);
 return jsonb_build_object('id',saved.id,'status',saved.status);
end $$;
revoke all on function abedin_crm.owner_workspace_v3(uuid),abedin_crm.owner_lead_history_v3(uuid,uuid),abedin_crm.owner_save_lead_v3(uuid,uuid,integer,jsonb),abedin_crm.owner_decide_v3(uuid,uuid,integer,text) from public,anon,authenticated,service_role;
grant execute on function abedin_crm.owner_workspace_v3(uuid),abedin_crm.owner_lead_history_v3(uuid,uuid),abedin_crm.owner_save_lead_v3(uuid,uuid,integer,jsonb),abedin_crm.owner_decide_v3(uuid,uuid,integer,text) to service_role;
commit;
