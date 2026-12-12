-- V180: Kadar faedah setiap bank / syarikat kredit + tetapan kalkulator ansuran katalog awam.
-- 1) loan_lenders.rate = kadar faedah rata (flat) % setahun. Owner set dalam "Urus senarai"; Kalkulator Loan isi automatik.
-- 2) catalogue_loan_settings = kadar, deposit dan tempoh lalai untuk kalkulator "Kira Ansuran" di katalog awam.
--    Dibaca oleh semua (termasuk pelawat tanpa log masuk); hanya Owner boleh ubah.

alter table public.loan_lenders add column if not exists rate numeric
  check (rate is null or (rate >= 0 and rate <= 30));

create table if not exists public.catalogue_loan_settings(
  id boolean primary key default true check (id),
  rate numeric not null default 3.5 check (rate >= 0 and rate <= 30),
  deposit_pct numeric not null default 10 check (deposit_pct >= 0 and deposit_pct <= 90),
  tenure_years int not null default 9 check (tenure_years between 1 and 9),
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid()
);
insert into public.catalogue_loan_settings(id) values (true) on conflict (id) do nothing;

alter table public.catalogue_loan_settings enable row level security;
drop policy if exists catalogue_loan_settings_read on public.catalogue_loan_settings;
create policy catalogue_loan_settings_read on public.catalogue_loan_settings for select to anon, authenticated using (true);
drop policy if exists catalogue_loan_settings_update on public.catalogue_loan_settings;
create policy catalogue_loan_settings_update on public.catalogue_loan_settings for update to authenticated
  using ((select public.current_staff_role()) = 'owner'::public.staff_role)
  with check ((select public.current_staff_role()) = 'owner'::public.staff_role);
grant select on public.catalogue_loan_settings to anon, authenticated;
grant update (rate, deposit_pct, tenure_years, updated_at, updated_by) on public.catalogue_loan_settings to authenticated;

-- 3) Harga loan & kapasiti enjin untuk kalkulator katalog awam (hanya kereta yang dipublish).
create or replace function public.get_public_vehicle_calc(p_vehicle_id text)
returns table(loan_price numeric, engine_cc numeric)
language sql stable security definer set search_path = public as $$
  select v.loan_price, case when (v.details->>'engine_cc') ~ '^[0-9]+(\.[0-9]+)?$' then (v.details->>'engine_cc')::numeric end
  from public.vehicles v
  where v.is_published = true and v.vehicle_id = p_vehicle_id
  limit 1;
$$;
revoke all on function public.get_public_vehicle_calc(text) from public;
grant execute on function public.get_public_vehicle_calc(text) to anon, authenticated;
