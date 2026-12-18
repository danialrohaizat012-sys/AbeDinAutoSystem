-- Abe Din Auto V205: gaji mingguan + hari bayaran + komisen staff.
-- staff_pay: pay_type 'weekly' (kadar = RM seminggu), pay_day (0=Ahad … 4=Khamis … 6=Sabtu),
--            commission_type / commission_rate sebagai kadar rujukan.
-- staff_commissions: komisen sebenar setiap minggu, dibayar pada tarikh pay_date.

alter table public.staff_pay drop constraint if exists staff_pay_pay_type_check;
alter table public.staff_pay add constraint staff_pay_pay_type_check
  check (pay_type = any (array['daily','hourly','monthly','weekly']));

alter table public.staff_pay add column if not exists pay_day smallint not null default 4;
alter table public.staff_pay drop constraint if exists staff_pay_pay_day_check;
alter table public.staff_pay add constraint staff_pay_pay_day_check check (pay_day between 0 and 6);

alter table public.staff_pay add column if not exists commission_type text not null default 'none';
alter table public.staff_pay drop constraint if exists staff_pay_commission_type_check;
alter table public.staff_pay add constraint staff_pay_commission_type_check
  check (commission_type in ('none','percent','per_unit','manual'));
alter table public.staff_pay add column if not exists commission_rate numeric(10,2) not null default 0;
alter table public.staff_pay drop constraint if exists staff_pay_commission_rate_check;
alter table public.staff_pay add constraint staff_pay_commission_rate_check check (commission_rate >= 0);

create table if not exists public.staff_commissions (
  id          uuid primary key default gen_random_uuid(),
  staff_id    uuid not null references public.profiles(id) on delete cascade,
  pay_date    date not null,                          -- hari bayaran (cth. Khamis)
  amount      numeric(10,2) not null check (amount >= 0),
  basis       numeric(12,2),                          -- jualan (RM) atau bilangan unit, jika ada
  note        text,
  created_by  uuid references public.profiles(id),
  created_at  timestamptz not null default now()
);
create index if not exists staff_commissions_staff_date on public.staff_commissions (staff_id, pay_date);

alter table public.staff_commissions enable row level security;
drop policy if exists staff_comm_read  on public.staff_commissions;
drop policy if exists staff_comm_owner on public.staff_commissions;
create policy staff_comm_read  on public.staff_commissions for select to authenticated
  using (staff_id = auth.uid() or public.att_role() = 'owner');
create policy staff_comm_owner on public.staff_commissions for all to authenticated
  using (public.att_role() = 'owner') with check (public.att_role() = 'owner');
