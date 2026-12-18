-- Abe Din Auto V206: gaji mingguan manual — satu rekod 'salary' setiap staff setiap hari bayaran.
-- Jika ada, ia menggantikan gaji asas mingguan; potongan kehadiran/lewat/OT minggu itu diabaikan.
alter table public.staff_commissions add column if not exists kind text not null default 'commission';
alter table public.staff_commissions drop constraint if exists staff_commissions_kind_check;
alter table public.staff_commissions add constraint staff_commissions_kind_check check (kind in ('commission','salary'));
create unique index if not exists staff_commissions_one_salary on public.staff_commissions (staff_id, pay_date) where kind = 'salary';
