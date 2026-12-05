-- V4 DRAFT ONLY. New objects in CRM schemas; no source project DDL.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
create table abedin_crm_private.sync_source_refs(
 source text not null check(source in ('TikTok','Katalog','Agen')),
 source_id uuid not null,
 crm_lead_id uuid not null references abedin_crm.crm_leads(id),
 evidence jsonb not null check(jsonb_typeof(evidence)='object' and octet_length(evidence::text)<=12000),
 synced_at timestamptz not null default now(),
 primary key(source,source_id)
);
create table abedin_crm_private.sync_stock(
 vehicle_id uuid primary key,model text not null check(length(model) between 1 and 100),
 price numeric not null check(price>0 and price<=10000000),published boolean not null,
 synced_at timestamptz not null default now()
);
create table abedin_crm_private.sync_runs(
 id uuid primary key, actor uuid not null references abedin_crm.crm_members(user_id),
 digest text not null check(digest ~ '^[0-9a-f]{64}$'), result jsonb not null,
 created_at timestamptz not null default now()
);
alter table abedin_crm_private.sync_source_refs enable row level security;
alter table abedin_crm_private.sync_stock enable row level security;
alter table abedin_crm_private.sync_runs enable row level security;
revoke all on abedin_crm_private.sync_source_refs,abedin_crm_private.sync_stock,abedin_crm_private.sync_runs from public,anon,authenticated,service_role;
-- Existing CRM phone constraint requires E.164; enforce exact database-wide uniqueness (including V3 manual edits).
-- No changes to existing CRM table or V3 RPC.
create function abedin_crm_private.sync_v4_state()
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
 'crmLeads',coalesce((select jsonb_agg(jsonb_build_object('id',id,'phone',phone,'version',version) order by id) from abedin_crm.crm_leads),'[]'::jsonb),
 'sourceRefs',coalesce((select jsonb_agg(jsonb_build_object('source',source,'source_id',source_id,'crm_lead_id',crm_lead_id) order by source,source_id) from abedin_crm_private.sync_source_refs),'[]'::jsonb),
 'staffLinks','[]'::jsonb,
 'stockRevision',(select md5(coalesce(jsonb_agg(jsonb_build_array(vehicle_id,model,price,published) order by vehicle_id)::text,'[]')) from abedin_crm_private.sync_stock),
 'runs',(select count(*) from abedin_crm_private.sync_runs)
 )
$$;
revoke all on function abedin_crm_private.sync_v4_state() from public,anon,authenticated,service_role;
create function abedin_crm.owner_sync_state_v4(p_main_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare s jsonb;
begin
 if abedin_crm_private.sso_v3_owner(p_main_user_id) is null then return null;end if;
 if (select count(*) from abedin_crm.crm_leads)>5000 or (select count(*) from abedin_crm_private.sync_source_refs)>10000 then raise exception 'CRM snapshot capacity exceeded' using errcode='22023';end if;
 s:=abedin_crm_private.sync_v4_state();
 return s||jsonb_build_object('revision',md5(s::text));
end $$;
create function abedin_crm.owner_sync_import_v4(p_main_user_id uuid,p_run_id uuid,p_digest text,p_revision text,p_plan jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare target uuid; g jsonb; r jsonb; v jsonb; saved jsonb; oldrun abedin_crm_private.sync_runs%rowtype;
 lid uuid; existing uuid; made int:=0; attached int:=0; stockn int:=0; n int:=0; keys text[]:=array[]::text[]; result jsonb; phone text;
begin
 target:=abedin_crm_private.sso_v3_owner(p_main_user_id);
 if target is null then raise exception 'CRM owner required' using errcode='42501';end if;
 if p_run_id is null or p_digest is null or p_digest !~ '^[0-9a-f]{64}$' or p_revision is null or p_plan is null or jsonb_typeof(p_plan)<>'object' or octet_length(p_plan::text)>6000000 then raise exception 'Bad import' using errcode='22023';end if;
 -- Serialize imports and manual lead writes for the revision check; no locks on source project.
 lock table abedin_crm.crm_leads,abedin_crm_private.sync_source_refs,abedin_crm_private.sync_stock,abedin_crm_private.sync_runs in share row exclusive mode;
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
   if g->'payload'->>'stage' not in ('Lead baharu','Dihubungi') or g->'payload'->>'source' not in ('TikTok','Katalog','Agen') or g->'payload'->>'phone' !~ '^\+[1-9][0-9]{7,14}$' or g->'payload'->>'assigned_to' is not null then raise exception 'Unsafe import fields' using errcode='22023';end if;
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
   select crm_lead_id into existing from abedin_crm_private.sync_source_refs where source=r->>'source' and source_id=(r->>'source_id')::uuid;
   if found and existing<>lid then raise exception 'Source identity conflict' using errcode='40001';end if;
   insert into abedin_crm_private.sync_source_refs(source,source_id,crm_lead_id,evidence) values(r->>'source',(r->>'source_id')::uuid,lid,r)
   on conflict(source,source_id) do update set evidence=excluded.evidence,synced_at=now() where abedin_crm_private.sync_source_refs.crm_lead_id=excluded.crm_lead_id;
  end loop;
 end loop;
 -- Replace projection only, never source inventory. Entire replacement rolls back if any row fails.
 delete from abedin_crm_private.sync_stock;
 for v in select value from jsonb_array_elements(p_plan->'stock') loop
  if v->>'available' is distinct from 'true' then raise exception 'Invalid stock' using errcode='22023';end if;
  insert into abedin_crm_private.sync_stock(vehicle_id,model,price,published) values((v->>'vehicle_id')::uuid,v->>'model',(v->>'price')::numeric,(v->>'published')::boolean);
  stockn:=stockn+1;
 end loop;
 result:=jsonb_build_object('run_id',p_run_id,'created',made,'existing',attached,'references',n,'stock',stockn);
 insert into abedin_crm_private.sync_runs(id,actor,digest,result) values(p_run_id,target,p_digest,result);
 return result;
end $$;
create function abedin_crm.owner_sync_status_v4(p_main_user_id uuid,p_run_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select r.result from abedin_crm_private.sync_runs r where r.id=p_run_id and r.actor=abedin_crm_private.sso_v3_owner(p_main_user_id)
$$;
revoke all on function abedin_crm.owner_sync_state_v4(uuid),abedin_crm.owner_sync_import_v4(uuid,uuid,text,text,jsonb),abedin_crm.owner_sync_status_v4(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function abedin_crm.owner_sync_state_v4(uuid),abedin_crm.owner_sync_import_v4(uuid,uuid,text,text,jsonb),abedin_crm.owner_sync_status_v4(uuid,uuid) to service_role;

-- Bounded browse: search all CRM rows, not just 100 newest. Stable UUID cursor, literal text search.
create function abedin_crm.owner_sync_browse_v4(p_main_user_id uuid,p_query text,p_after uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare q text; result jsonb;
begin
 if abedin_crm_private.sso_v3_owner(p_main_user_id) is null then return null;end if;
 if p_query is null or length(p_query)>100 then raise exception 'Invalid search' using errcode='22023';end if;
 q:=lower(trim(p_query));
 with hits as (
 select l.id,l.name,l.phone,l.car,l.source,l.stage,l.priority,l.due,l.updated_at,l.budget,l.note,l.assigned_to,l.version,
 coalesce(m.display_name,'Belum ditugaskan') as assigned
 from abedin_crm.crm_leads l left join abedin_crm.crm_members m on m.user_id=l.assigned_to
 where q='' or position(q in lower(l.name))>0 or position(q in lower(l.phone))>0 or position(q in lower(l.car))>0
 ), next_rows as (select * from hits where p_after is null or id>p_after order by id limit 51),
 shown as (select * from next_rows order by id limit 50)
 select jsonb_build_object('total',(select count(*) from hits),'leads',coalesce((select jsonb_agg(to_jsonb(s) order by id) from shown s),'[]'::jsonb),
 'next_cursor',case when (select count(*) from next_rows)>50 then (select id from shown order by id desc limit 1) else null end)
 into result;
 return result;
end $$;
create function abedin_crm.owner_sync_stock_v4(p_main_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if abedin_crm_private.sso_v3_owner(p_main_user_id) is null then return null;end if;
 return jsonb_build_object('stock',coalesce((select jsonb_agg(jsonb_build_object('vehicle_id',vehicle_id,'model',model,'price',price,'published',published,'available',true) order by model,vehicle_id) from abedin_crm_private.sync_stock),'[]'::jsonb),'synced_at',(select max(created_at) from abedin_crm_private.sync_runs));
end $$;
revoke all on function abedin_crm.owner_sync_browse_v4(uuid,text,uuid),abedin_crm.owner_sync_stock_v4(uuid) from public,anon,authenticated,service_role;
grant execute on function abedin_crm.owner_sync_browse_v4(uuid,text,uuid),abedin_crm.owner_sync_stock_v4(uuid) to service_role;

revoke execute on function abedin_crm.owner_sync_import_v4(uuid,uuid,text,text,jsonb) from service_role;
commit;
