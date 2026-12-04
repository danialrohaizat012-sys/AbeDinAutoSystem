-- V167: Staff signature is immutable until Owner grants one replacement.
-- Apply with the matching UI release. Existing document snapshots are untouched.
begin;
alter table public.hr_my_signatures add column if not exists redraw_allowed boolean not null default false;
-- Only validated RPCs may write through the browser. Existing SELECT policies remain.
revoke insert, update, delete, truncate on public.hr_my_signatures from public, anon, authenticated;
revoke insert (user_id,image,updated_at,redraw_allowed), update (user_id,image,updated_at,redraw_allowed)
on public.hr_my_signatures from public, anon, authenticated;
drop policy if exists my_sig_insert on public.hr_my_signatures;
drop policy if exists my_sig_update on public.hr_my_signatures;
create or replace function public.hr_save_my_signature(p_image text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  caller_role text := public.att_role();
  out_row public.hr_my_signatures%rowtype;
begin
  if uid is null or caller_role is null then
    raise exception 'Akaun tidak aktif.' using errcode='42501';
  end if;
  if p_image is null or length(p_image) not between 200 and 400000
     or p_image !~ '^data:image/png;base64,[A-Za-z0-9+/=]+$' then
    raise exception 'Format tandatangan tidak sah.' using errcode='22023';
  end if;
  -- ON CONFLICT locks the existing row and rechecks permission under concurrency.
  insert into public.hr_my_signatures as s(user_id,image,updated_at,redraw_allowed)
    values(uid,p_image,clock_timestamp(),false)
    on conflict(user_id) do update set image=excluded.image,
      updated_at=clock_timestamp(), redraw_allowed=false
    where caller_role='owner' or s.redraw_allowed is true
    returning * into out_row;
  if not found then
    raise exception 'Tandatangan dikunci. Minta kebenaran Owner.' using errcode='42501';
  end if;
  return jsonb_build_object('image',out_row.image,'updated_at',out_row.updated_at,'redraw_allowed',false);
end $$;
revoke all on function public.hr_save_my_signature(text) from public, anon, authenticated;
grant execute on function public.hr_save_my_signature(text) to authenticated;

create or replace function public.hr_set_signature_redraw(p_staff uuid,p_allowed boolean)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or public.att_role() is distinct from 'owner' then
    raise exception 'Owner sahaja.' using errcode='42501';
  end if;
  if p_staff is null or p_allowed is null or not exists (
    select 1 from public.profiles p where p.id=p_staff and p.role::text <> 'owner' and p.enabled is true
  ) then raise exception 'Staff aktif diperlukan.' using errcode='22023'; end if;
  update public.hr_my_signatures set redraw_allowed=p_allowed where user_id=p_staff;
  if not found then raise exception 'Staff belum daftar tandatangan.'; end if;
  return p_allowed;
end $$;
revoke all on function public.hr_set_signature_redraw(uuid,boolean) from public, anon, authenticated;
grant execute on function public.hr_set_signature_redraw(uuid,boolean) to authenticated;
commit;
