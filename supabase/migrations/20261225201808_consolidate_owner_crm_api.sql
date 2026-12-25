-- Main project only. Expose fixed CRM operations, keep the private schema out of PostgREST.
-- The service endpoints still verify the signed-in owner and CRM account link.
create function public.ada_crm_owner_decide_v3(p_main_user_id uuid, p_lead_id uuid, p_expected_version integer, p_status text) returns jsonb
language sql volatile security invoker set search_path = '' as $crm$
  select abedin_crm.owner_decide_v3(p_main_user_id, p_lead_id, p_expected_version, p_status);
$crm$;
revoke all on function public.ada_crm_owner_decide_v3(uuid, uuid, integer, text) from public, anon, authenticated;
grant execute on function public.ada_crm_owner_decide_v3(uuid, uuid, integer, text) to service_role;

create function public.ada_crm_owner_lead_history_v3(p_main_user_id uuid, p_lead_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $crm$
  select abedin_crm.owner_lead_history_v3(p_main_user_id, p_lead_id);
$crm$;
revoke all on function public.ada_crm_owner_lead_history_v3(uuid, uuid) from public, anon, authenticated;
grant execute on function public.ada_crm_owner_lead_history_v3(uuid, uuid) to service_role;

create function public.ada_crm_owner_pilot_snapshot(p_main_user_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $crm$
  select abedin_crm.owner_pilot_snapshot(p_main_user_id);
$crm$;
revoke all on function public.ada_crm_owner_pilot_snapshot(uuid) from public, anon, authenticated;
grant execute on function public.ada_crm_owner_pilot_snapshot(uuid) to service_role;

create function public.ada_crm_owner_save_lead_v3(p_main_user_id uuid, p_lead_id uuid, p_expected_version integer, p_payload jsonb) returns jsonb
language sql volatile security invoker set search_path = '' as $crm$
  select abedin_crm.owner_save_lead_v3(p_main_user_id, p_lead_id, p_expected_version, p_payload);
$crm$;
revoke all on function public.ada_crm_owner_save_lead_v3(uuid, uuid, integer, jsonb) from public, anon, authenticated;
grant execute on function public.ada_crm_owner_save_lead_v3(uuid, uuid, integer, jsonb) to service_role;

create function public.ada_crm_owner_sync_browse_v4(p_main_user_id uuid, p_query text, p_after uuid) returns jsonb
language sql stable security invoker set search_path = '' as $crm$
  select abedin_crm.owner_sync_browse_v4(p_main_user_id, p_query, p_after);
$crm$;
revoke all on function public.ada_crm_owner_sync_browse_v4(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.ada_crm_owner_sync_browse_v4(uuid, text, uuid) to service_role;

create function public.ada_crm_owner_sync_import_v4(p_main_user_id uuid, p_run_id uuid, p_digest text, p_revision text, p_plan jsonb) returns jsonb
language sql volatile security invoker set search_path = '' as $crm$
  select abedin_crm.owner_sync_import_v4(p_main_user_id, p_run_id, p_digest, p_revision, p_plan);
$crm$;
revoke all on function public.ada_crm_owner_sync_import_v4(uuid, uuid, text, text, jsonb) from public, anon, authenticated;
grant execute on function public.ada_crm_owner_sync_import_v4(uuid, uuid, text, text, jsonb) to service_role;

create function public.ada_crm_owner_sync_state_v4(p_main_user_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $crm$
  select abedin_crm.owner_sync_state_v4(p_main_user_id);
$crm$;
revoke all on function public.ada_crm_owner_sync_state_v4(uuid) from public, anon, authenticated;
grant execute on function public.ada_crm_owner_sync_state_v4(uuid) to service_role;

create function public.ada_crm_owner_sync_status_v4(p_main_user_id uuid, p_run_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $crm$
  select abedin_crm.owner_sync_status_v4(p_main_user_id, p_run_id);
$crm$;
revoke all on function public.ada_crm_owner_sync_status_v4(uuid, uuid) from public, anon, authenticated;
grant execute on function public.ada_crm_owner_sync_status_v4(uuid, uuid) to service_role;

create function public.ada_crm_owner_sync_stock_v4(p_main_user_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $crm$
  select abedin_crm.owner_sync_stock_v4(p_main_user_id);
$crm$;
revoke all on function public.ada_crm_owner_sync_stock_v4(uuid) from public, anon, authenticated;
grant execute on function public.ada_crm_owner_sync_stock_v4(uuid) to service_role;

create function public.ada_crm_owner_workspace_v3(p_main_user_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $crm$
  select abedin_crm.owner_workspace_v3(p_main_user_id);
$crm$;
revoke all on function public.ada_crm_owner_workspace_v3(uuid) from public, anon, authenticated;
grant execute on function public.ada_crm_owner_workspace_v3(uuid) to service_role;

create view public.ada_crm_members with (security_invoker = true, security_barrier = true) as
  select user_id,display_name,role,active,can_edit from abedin_crm.crm_members
  where exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.enabled is true and p.role='owner')
    and exists (select 1 from abedin_crm.crm_members m where m.user_id=(select auth.uid()) and m.active and m.role='owner');
revoke all on public.ada_crm_members from public, anon, authenticated;
grant select on public.ada_crm_members to authenticated;

create view public.ada_crm_leads with (security_invoker = true, security_barrier = true) as
  select id,name,phone,car,source,assigned_to,stage,budget,due,priority,note,version,updated_at from abedin_crm.crm_leads
  where exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.enabled is true and p.role='owner')
    and exists (select 1 from abedin_crm.crm_members m where m.user_id=(select auth.uid()) and m.active and m.role='owner');
revoke all on public.ada_crm_leads from public, anon, authenticated;
grant select on public.ada_crm_leads to authenticated;

create view public.ada_crm_audit with (security_invoker = true, security_barrier = true) as
  select lead_id,actor,action,old_stage,new_stage,happened_at from abedin_crm.crm_audit
  where exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.enabled is true and p.role='owner')
    and exists (select 1 from abedin_crm.crm_members m where m.user_id=(select auth.uid()) and m.active and m.role='owner');
revoke all on public.ada_crm_audit from public, anon, authenticated;
grant select on public.ada_crm_audit to authenticated;

create view public.ada_crm_owner_decisions with (security_invoker = true, security_barrier = true) as
  select id,lead_id,lead_version,decision_day,status,actor,created_at from abedin_crm.crm_owner_decisions
  where exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.enabled is true and p.role='owner')
    and exists (select 1 from abedin_crm.crm_members m where m.user_id=(select auth.uid()) and m.active and m.role='owner');
revoke all on public.ada_crm_owner_decisions from public, anon, authenticated;
grant select on public.ada_crm_owner_decisions to authenticated;

notify pgrst, 'reload schema';
