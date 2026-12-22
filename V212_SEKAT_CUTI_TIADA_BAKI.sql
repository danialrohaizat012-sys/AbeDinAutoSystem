-- V212: Staff tidak boleh mohon cuti jika baki jenis cuti itu 0 / tidak mencukupi. Owner masih boleh rekod.
-- Kiraan sama dengan leaveEntitle() dalam js/staff-profile.js. NULL = tiada had (Kecemasan, Lain-lain, Tanpa Gaji kosong).
create or replace function public.leave_quota(p_staff uuid, p_kind text)
returns numeric language plpgsql stable security definer set search_path to 'public' as $$
declare h public.staff_hr%rowtype; y numeric;
begin
  select * into h from public.staff_hr where staff_id = p_staff;
  y := coalesce(((now() at time zone 'Asia/Kuala_Lumpur')::date - h.join_date) / 365.25, 0);
  return case p_kind
    when 'annual' then coalesce(h.al_days, case when y < 2 then 8 when y < 5 then 12 else 16 end) + coalesce(h.al_extra, 0) + coalesce(h.al_carry, 0)
    when 'mc' then coalesce(h.mc_days, case when y < 2 then 14 when y < 5 then 18 else 22 end)
    when 'hosp' then coalesce(h.hosp_days, 60)
    when 'paternity' then case when h.gender = 'female' then 0 else coalesce(h.paternity_days, 7) end
    when 'maternity' then case when h.gender = 'male' then 0 else coalesce(h.maternity_days, 98) end
    when 'unpaid' then h.unpaid_days
    else null end;
end $$;
revoke all on function public.leave_quota(uuid, text) from public, anon, authenticated;

create or replace function public.guard_leave_quota()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare q numeric; used numeric;
begin
  if auth.uid() is null or public.att_role() = 'owner' then return new; end if;
  q := public.leave_quota(new.staff_id, new.kind);
  if q is null then return new; end if;
  perform pg_advisory_xact_lock(hashtext('leave:' || new.staff_id::text));
  select coalesce(sum(days), 0) into used from public.staff_leaves
   where staff_id = new.staff_id and kind = new.kind and status in ('approved', 'pending')
     and extract(year from date_from) = extract(year from new.date_from);
  if q - used <= 0 then raise exception 'Tiada baki untuk jenis cuti ini. Permohonan tidak boleh dihantar.'; end if;
  if new.days > q - used then raise exception 'Baki cuti hanya % hari. Kurangkan bilangan hari.', trim_scale(q - used); end if;
  return new;
end $$;
revoke all on function public.guard_leave_quota() from public, anon, authenticated;

drop trigger if exists guard_leave_quota_trg on public.staff_leaves;
create trigger guard_leave_quota_trg before insert on public.staff_leaves for each row execute function public.guard_leave_quota();
