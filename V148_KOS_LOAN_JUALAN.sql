-- V148: Kos Loan & Jualan dalam costing kereta
-- (insurans, handling fee AEON/bank, EWP AEON, advance payment AEON, stamping bank,
--  invois Gaza Auto, cas permohonan reject, lain-lain). Ditolak dari untung kereta.
create table if not exists public.vehicle_cost_items(
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  category text not null check (category in ('insurans','handling_aeon','ewp_aeon','advance_aeon','handling_bank','stamping_bank','gaza_auto','loan_reject','lain')),
  label text check (label is null or length(label) <= 80),
  amount numeric not null check (amount > 0 and amount < 1000000),
  cost_date date not null default current_date,
  notes text check (notes is null or length(notes) <= 300),
  image_path text,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists vehicle_cost_items_vehicle_idx on public.vehicle_cost_items(vehicle_id);
alter table public.vehicle_cost_items enable row level security;
grant select, insert, delete on public.vehicle_cost_items to authenticated;
drop policy if exists vci_read on public.vehicle_cost_items;
create policy vci_read on public.vehicle_cost_items for select to authenticated
  using ((select public.current_staff_role())::text in ('owner','sales_advisor'));
drop policy if exists vci_add on public.vehicle_cost_items;
create policy vci_add on public.vehicle_cost_items for insert to authenticated
  with check ((select public.current_staff_role())::text in ('owner','sales_advisor') and created_by = auth.uid());
drop policy if exists vci_delete on public.vehicle_cost_items;
create policy vci_delete on public.vehicle_cost_items for delete to authenticated
  using ((select public.current_staff_role())::text = 'owner' or created_by = auth.uid());
