-- V166: Owner controls each staff member's self-edit access. Default locked.
-- Existing staff_hr RLS permits direct writes only to Owner; the existing RPC is the restricted self-service path.
begin;
alter table public.staff_hr add column if not exists self_edit_enabled boolean not null default false;
create or replace function public.staff_update_self(p jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  allowed boolean;
  caller_role text := public.att_role();
begin
  if auth.uid() is null or caller_role is null then raise exception 'Akaun tidak aktif.'; end if;
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'Format tidak sah.'; end if;
  if caller_role = 'owner' then
    insert into public.staff_hr (staff_id) values (auth.uid()) on conflict (staff_id) do nothing;
  end if;
  select self_edit_enabled into allowed from public.staff_hr where staff_id = auth.uid() for update;
  if caller_role <> 'owner' and allowed is distinct from true then
    raise exception 'Akses kemas kini dikunci oleh Owner.' using errcode = '42501';
  end if;
  update public.staff_hr set
    phone              = case when p ? 'phone'              then nullif(trim(p->>'phone'), '')              else phone end,
    email_alt          = case when p ? 'email_alt'          then nullif(trim(p->>'email_alt'), '')          else email_alt end,
    address            = case when p ? 'address'            then nullif(trim(p->>'address'), '')            else address end,
    mailing_address    = case when p ? 'mailing_address'    then nullif(trim(p->>'mailing_address'), '')    else mailing_address end,
    marital            = case when p ? 'marital'            then nullif(p->>'marital', '')                  else marital end,
    children           = case when p ? 'children'           then coalesce((p->>'children')::int, 0)         else children end,
    dependents         = case when p ? 'dependents'         then coalesce((p->>'dependents')::int, 0)       else dependents end,
    emergency_name     = case when p ? 'emergency_name'     then nullif(trim(p->>'emergency_name'), '')     else emergency_name end,
    emergency_relation = case when p ? 'emergency_relation' then nullif(trim(p->>'emergency_relation'), '') else emergency_relation end,
    emergency_phone    = case when p ? 'emergency_phone'    then nullif(trim(p->>'emergency_phone'), '')    else emergency_phone end,
    emergency_phone2   = case when p ? 'emergency_phone2'   then nullif(trim(p->>'emergency_phone2'), '')   else emergency_phone2 end,
    ic_no = case when p ? 'ic_no' then nullif(trim(p->>'ic_no'), '') else ic_no end,
    dob = case when p ? 'dob' then nullif(trim(p->>'dob'), '')::date else dob end,
    gender = case when p ? 'gender' then nullif(trim(p->>'gender'), '') else gender end,
    religion = case when p ? 'religion' then nullif(trim(p->>'religion'), '') else religion end,
    race = case when p ? 'race' then nullif(trim(p->>'race'), '') else race end,
    citizenship = case when p ? 'citizenship' then nullif(trim(p->>'citizenship'), '') else citizenship end,
    updated_at = now(), updated_by = auth.uid()
  where staff_id = auth.uid();
end $$;
revoke all on function public.staff_update_self(jsonb) from public, anon;
grant execute on function public.staff_update_self(jsonb) to authenticated;
commit;
