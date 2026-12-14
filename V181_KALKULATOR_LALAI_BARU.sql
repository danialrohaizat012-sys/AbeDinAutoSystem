-- V181: Nilai lalai baharu kalkulator "Kira Ansuran" katalog awam: faedah 6%, deposit 0%, tempoh 9 tahun.
-- Tempoh sebenar di katalog ikut tahun kereta (2016+ = 9 tahun, turun 1 tahun setiap tahun lebih lama, min 5);
-- tempoh di sini hanya dipakai jika tahun kereta tiada.
alter table public.catalogue_loan_settings alter column rate set default 6;
alter table public.catalogue_loan_settings alter column deposit_pct set default 0;
update public.catalogue_loan_settings set rate = 6, deposit_pct = 0, tenure_years = 9, updated_at = now() where id = true;
