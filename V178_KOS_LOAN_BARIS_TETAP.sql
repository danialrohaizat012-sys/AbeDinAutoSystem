-- V178: Baris Kos Loan & Jualan boleh diurus Owner (tambah / ubah nama / default / padam).
-- Sales advisor & owner baca; hanya owner tulis. Tiada data sedia ada diubah atau dipadam.
create table if not exists public.vehicle_cost_presets(
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('insurans','roadtax','handling_aeon','ewp_aeon','advance_aeon','handling_bank','stamping_bank','gaza_auto','loan_reject','lain')),
  grp text not null default 'LAIN-LAIN' check (grp in ('AEON','BANK','LAIN-LAIN')),
  label text not null check (length(trim(label)) between 1 and 80),
  sub text check (sub is null or length(sub) <= 80),
  aliases text[] not null default '{}',
  default_amount numeric not null default 0 check (default_amount >= 0 and default_amount < 1000000),
  sort int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists vehicle_cost_presets_builtin_uq on public.vehicle_cost_presets(category) where category <> 'lain';
alter table public.vehicle_cost_presets enable row level security;
grant select, insert, update, delete on public.vehicle_cost_presets to authenticated;
create policy vcp_read on public.vehicle_cost_presets for select to authenticated
  using ((select public.current_staff_role())::text in ('owner','sales_advisor'));
create policy vcp_owner_write on public.vehicle_cost_presets for all to authenticated
  using ((select public.current_staff_role())::text = 'owner')
  with check ((select public.current_staff_role())::text = 'owner');
insert into public.vehicle_cost_presets(category,grp,label,sub,default_amount,sort) values
 ('handling_aeon','AEON','Handling fee AEON',null,0,10),
 ('ewp_aeon','AEON','EWP AEON','Waranti 1 tahun',0,20),
 ('advance_aeon','AEON','Advance payment AEON','Isi jika dikenakan',0,30),
 ('handling_bank','BANK','Handling fee bank',null,0,40),
 ('stamping_bank','BANK','Stamping bank',null,0,50),
 ('gaza_auto','LAIN-LAIN','Invois Gaza Auto','Ejen proses loan',0,60),
 ('insurans','LAIN-LAIN','Kos insurans',null,0,70),
 ('roadtax','LAIN-LAIN','Roadtax',null,0,80),
 ('loan_reject','LAIN-LAIN','Cas permohonan reject',null,0,90),
 ('lain','LAIN-LAIN','Minyak',null,50,100),
 ('lain','LAIN-LAIN','Hamper',null,30,110);
