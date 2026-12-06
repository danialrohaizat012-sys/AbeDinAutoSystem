-- V172: Sahkan bayaran/potongan advance ansuran bulanan + sejarah
create table if not exists public.staff_advance_payments (
  id           uuid primary key default gen_random_uuid(),
  advance_id   uuid not null references public.staff_advances(id) on delete cascade,
  staff_id     uuid not null references public.profiles(id) on delete cascade,
  month        text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  amount       numeric(10,2) not null check (amount > 0),
  paid_date    date not null default current_date,
  note         text,
  confirmed_by uuid,
  confirmed_by_name text,
  confirmed_at timestamptz not null default now(),
  unique (advance_id, month)
);
create index if not exists staff_advance_payments_idx on public.staff_advance_payments (staff_id, paid_date desc);
alter table public.staff_advance_payments enable row level security;
drop policy if exists staff_advance_payments_read on public.staff_advance_payments;
drop policy if exists staff_advance_payments_owner on public.staff_advance_payments;
create policy staff_advance_payments_read on public.staff_advance_payments for select to authenticated
  using (staff_id = auth.uid() or public.att_role() = 'owner');
create policy staff_advance_payments_owner on public.staff_advance_payments for all to authenticated
  using (public.att_role() = 'owner') with check (public.att_role() = 'owner');
revoke all on public.staff_advance_payments from anon;
grant select, insert, update, delete on public.staff_advance_payments to authenticated;
