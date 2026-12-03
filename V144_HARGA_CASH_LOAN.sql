-- V144: Harga cash & harga loan + maklumat loan dalam jualan
-- vehicles.asking_price = harga cash (sedia ada); vehicles.loan_price = harga loan (baru)
-- sales.price_type = 'cash' | 'loan'; sales.loan_lender / loan_tenure_months / loan_monthly untuk jualan loan
-- loan_lenders = senarai bank & syarikat kredit (senarai asal + tambah sendiri)

alter table public.vehicles add column if not exists loan_price numeric check (loan_price is null or loan_price >= 0);
alter table public.sales add column if not exists price_type text check (price_type is null or price_type in ('cash','loan'));
alter table public.sales add column if not exists loan_lender text;
alter table public.sales add column if not exists loan_tenure_months int check (loan_tenure_months is null or loan_tenure_months between 1 and 180);
alter table public.sales add column if not exists loan_monthly numeric check (loan_monthly is null or loan_monthly >= 0);

create table if not exists public.loan_lenders(
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 80),
  kind text not null check (kind in ('bank','kredit')),
  is_default boolean not null default false,
  sort int not null default 100,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create unique index if not exists loan_lenders_name_uq on public.loan_lenders (lower(trim(name)));
alter table public.loan_lenders enable row level security;
drop policy if exists loan_lenders_read on public.loan_lenders;
create policy loan_lenders_read on public.loan_lenders for select to authenticated
  using ((select public.current_staff_role()) is not null);
drop policy if exists loan_lenders_add on public.loan_lenders;
create policy loan_lenders_add on public.loan_lenders for insert to authenticated
  with check ((select public.current_staff_role()) in ('owner','sales_advisor') and is_default = false);
drop policy if exists loan_lenders_delete on public.loan_lenders;
create policy loan_lenders_delete on public.loan_lenders for delete to authenticated
  using ((select public.current_staff_role()) = 'owner' and is_default = false);
grant select, insert, delete on public.loan_lenders to authenticated;

insert into public.loan_lenders(name,kind,is_default,sort) values
 ('Maybank / Maybank Islamic','bank',true,1),('CIMB / CIMB Islamic','bank',true,2),('Public Bank / Public Islamic','bank',true,3),
 ('RHB / RHB Islamic','bank',true,4),('Hong Leong / Hong Leong Islamic','bank',true,5),('AmBank / AmBank Islamic','bank',true,6),
 ('Affin / Affin Islamic','bank',true,7),('Alliance / Alliance Islamic','bank',true,8),('Bank Islam','bank',true,9),
 ('Bank Muamalat','bank',true,10),('Bank Rakyat','bank',true,11),('BSN','bank',true,12),('Agrobank','bank',true,13),
 ('MBSB Bank','bank',true,14),('Al Rajhi Bank','bank',true,15),('Kuwait Finance House (KFH)','bank',true,16),
 ('Co-op Bank Pertama','bank',true,17),('OCBC / OCBC Al-Amin','bank',true,18),('UOB','bank',true,19),
 ('HSBC / HSBC Amanah','bank',true,20),('Standard Chartered / Standard Chartered Saadiq','bank',true,21),
 ('Chailease','kredit',true,1),('AEON Credit','kredit',true,2)
on conflict do nothing;

drop function if exists public.set_sale_price_type(uuid,text);
create or replace function public.set_sale_loan_details(p_sale_id uuid, p_price_type text, p_lender text, p_tenure_months int, p_monthly numeric)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_role text := public.ada_current_role()::text; v_n int;
begin
  if v_role is null or v_role not in ('owner','sales_advisor') then
    raise exception 'Tiada kebenaran untuk ubah maklumat harga jualan.';
  end if;
  if p_price_type not in ('cash','loan') then raise exception 'Jenis harga mesti cash atau loan.'; end if;
  if p_price_type = 'loan' and (coalesce(trim(p_lender),'') = '' or p_tenure_months is null) then
    raise exception 'Jualan loan perlu nama bank/syarikat kredit dan tempoh bayaran.';
  end if;
  -- Sales advisor hanya boleh tetapkan sekali (semasa cipta jualan); Owner boleh ubah bila-bila
  update public.sales set
    price_type = p_price_type,
    loan_lender = case when p_price_type = 'loan' then trim(p_lender) end,
    loan_tenure_months = case when p_price_type = 'loan' then p_tenure_months end,
    loan_monthly = case when p_price_type = 'loan' then p_monthly end
   where id = p_sale_id and (v_role = 'owner' or price_type is null);
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'Jualan tidak dijumpai atau maklumat harga sudah ditetapkan.'; end if;
end $$;
revoke all on function public.set_sale_loan_details(uuid,text,text,int,numeric) from public, anon;
grant execute on function public.set_sale_loan_details(uuid,text,text,int,numeric) to authenticated;
