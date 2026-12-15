-- V183: benarkan "tiada" (tidak ambil PERKESO) pada staff_hr.socso_type
alter table public.staff_hr drop constraint if exists staff_hr_socso_type_check;
alter table public.staff_hr add constraint staff_hr_socso_type_check check (socso_type in ('tiada','jenis1','jenis2'));
