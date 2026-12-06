-- Production CRM-only hotfix, 2026-12-06. No source records modified.
-- Safeupdate remains enabled. Tested in a rollback transaction with 2,000 mapped synthetic leads.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
CREATE OR REPLACE FUNCTION abedin_crm.owner_sync_import_v4(p_main_user_id uuid, p_run_id uuid, p_digest text, p_revision text, p_plan jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare target uuid; g jsonb; r jsonb; v jsonb; saved jsonb; oldrun abedin_crm_private.sync_runs%rowtype;
 lid uuid; existing uuid; made int:=0; attached int:=0; stockn int:=0; n int:=0; keys text[]:=array[]::text[]; result jsonb; phone text;
begin
 target:=abedin_crm_private.sso_v3_owner(p_main_user_id);
 if target is null then raise exception 'CRM owner required' using errcode='42501';end if;
 if p_run_id is null or p_digest is null or p_digest !~ '^[0-9a-f]{64}$' or p_revision is null or p_plan is null or jsonb_typeof(p_plan)<>'object' or octet_length(p_plan::text)>6000000 then raise exception 'Bad import' using errcode='22023';end if;
 -- Serialize imports and manual lead writes for the revision check; no locks on source project.
 lock table abedin_crm.crm_leads,abedin_crm_private.sync_source_refs,abedin_crm_private.sync_stock,abedin_crm_private.sync_runs,abedin_crm_private.sync_staff_directory in share row exclusive mode;
 select * into oldrun from abedin_crm_private.sync_runs where id=p_run_id;
 if found then
  if oldrun.actor<>target or oldrun.digest<>p_digest then raise exception 'Run conflict' using errcode='40001';end if;
  return oldrun.result;
 end if;
 if md5(abedin_crm_private.sync_v4_state()::text)<>p_revision then raise exception 'Preview changed' using errcode='40001';end if;
 if not (p_plan ?& array['create','attach','stock']) or jsonb_typeof(p_plan->'create')<>'array' or jsonb_typeof(p_plan->'attach')<>'array' or jsonb_typeof(p_plan->'stock')<>'array' then raise exception 'Bad plan' using errcode='22023';end if;
 if jsonb_array_length(p_plan->'create')+jsonb_array_length(p_plan->'attach')>5000 or jsonb_array_length(p_plan->'stock')>1000 then raise exception 'Batch limit' using errcode='22023';end if;
 for g in select value from jsonb_array_elements((p_plan->'create')||(p_plan->'attach')) loop
  if jsonb_typeof(g->'source_refs') is distinct from 'array' or jsonb_array_length(g->'source_refs')=0 then raise exception 'No provenance' using errcode='22023';end if;
  if g ? 'payload' then
   if g->'payload'->>'stage' not in ('Lead baharu','Dihubungi') or g->'payload'->>'source' not in ('TikTok','Katalog','Agen') or g->'payload'->>'phone' !~ '^\+[1-9][0-9]{7,14}$' then raise exception 'Unsafe import fields' using errcode='22023';end if;
   if g->'payload'->>'assigned_to' is not null and not exists (
    select 1 from abedin_crm_private.sync_staff_directory s join abedin_crm_private.crm_dashboard_owner_links l on l.main_user_id=s.main_user_id and l.enabled
    where s.source_role='owner' and l.crm_user_id=(g->'payload'->>'assigned_to')::uuid and abedin_crm_private.sso_v3_owner(s.main_user_id)=l.crm_user_id
    and exists(select 1 from jsonb_array_elements(g->'source_refs') x where x->>'source_staff_id'=s.main_user_id::text)
    and not exists(select 1 from jsonb_array_elements(g->'source_refs') x where x->>'source_staff_id' is not null and x->>'source_staff_id'<>s.main_user_id::text)
   ) then raise exception 'Unapproved or conflicting CRM assignee' using errcode='22023';end if;
   saved:=abedin_crm.owner_save_lead_v3(p_main_user_id,null,null,g->'payload');
   lid:=(saved->>'id')::uuid;made:=made+1;
  else
   lid:=(g->>'crm_lead_id')::uuid;
   if not exists(select 1 from abedin_crm.crm_leads where id=lid and version=(g->>'expected_version')::int) then raise exception 'Lead version conflict' using errcode='40001';end if;
   attached:=attached+1;
  end if;
  for r in select value from jsonb_array_elements(g->'source_refs') loop
   n:=n+1;if n>10000 then raise exception 'Reference limit' using errcode='22023';end if;
   if r->>'source' not in ('TikTok','Katalog','Agen') or (r->>'source'<>'TikTok' and r->>'consent' is distinct from 'confirmed') then raise exception 'Unverified source' using errcode='22023';end if;
   if r->>'source_staff_id' is not null and r->>'source'<>'TikTok' then raise exception 'Invalid source staff evidence' using errcode='22023';end if;
   if r->>'source_staff_id' is not null then perform (r->>'source_staff_id')::uuid;end if;
   select crm_lead_id into existing from abedin_crm_private.sync_source_refs where source=r->>'source' and source_id=(r->>'source_id')::uuid;
   if found and existing<>lid then raise exception 'Source identity conflict' using errcode='40001';end if;
   insert into abedin_crm_private.sync_source_refs(source,source_id,crm_lead_id,evidence) values(r->>'source',(r->>'source_id')::uuid,lid,r)
   on conflict(source,source_id) do update set evidence=excluded.evidence,synced_at=now() where abedin_crm_private.sync_source_refs.crm_lead_id=excluded.crm_lead_id;
  end loop;
 end loop;
 -- Reconcile only the CRM stock projection. Preserve database safe-update protection.
 if (select count(distinct x->>'vehicle_id') from jsonb_array_elements(p_plan->'stock') x)<>jsonb_array_length(p_plan->'stock') then raise exception 'Duplicate or missing stock ID' using errcode='22023'; end if;
 for v in select value from jsonb_array_elements(p_plan->'stock') loop
  if v->>'available' is distinct from 'true' then raise exception 'Invalid stock' using errcode='22023';end if;
  insert into abedin_crm_private.sync_stock(vehicle_id,model,price,published)
  values((v->>'vehicle_id')::uuid,v->>'model',(v->>'price')::numeric,(v->>'published')::boolean)
  on conflict(vehicle_id) do update set model=excluded.model,price=excluded.price,published=excluded.published,synced_at=now()
  where abedin_crm_private.sync_stock.vehicle_id=excluded.vehicle_id;
  stockn:=stockn+1;
 end loop;
 delete from abedin_crm_private.sync_stock s
 where not exists (select 1 from jsonb_array_elements(p_plan->'stock') x where (x->>'vehicle_id')::uuid=s.vehicle_id);
 result:=jsonb_build_object('run_id',p_run_id,'created',made,'existing',attached,'references',n,'stock',stockn);
 insert into abedin_crm_private.sync_runs(id,actor,digest,result) values(p_run_id,target,p_digest,result);
 return result;
end $function$
;
commit;
