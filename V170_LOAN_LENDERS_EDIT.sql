-- V170: Owner boleh edit & padam semua nama dalam Senarai Bank & Syarikat Kredit (termasuk senarai asal).
-- Jualan menyimpan nama bank sebagai teks, jadi jualan lama tidak terjejas.
drop policy if exists loan_lenders_delete on public.loan_lenders;
create policy loan_lenders_delete on public.loan_lenders for delete
  using ((select public.current_staff_role()) = 'owner'::public.staff_role);
drop policy if exists loan_lenders_update on public.loan_lenders;
create policy loan_lenders_update on public.loan_lenders for update
  using ((select public.current_staff_role()) = 'owner'::public.staff_role)
  with check ((select public.current_staff_role()) = 'owner'::public.staff_role);
