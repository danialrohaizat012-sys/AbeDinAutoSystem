-- Abe Din Auto V141: penanda aras KPI kehadiran (Kehadiran -> Grafik -> Penanda aras KPI staf).
-- Staf membaca sasaran ini untuk "KPI Kehadiran Saya" di bawah halaman Punch. Selamat dijalankan semula.
alter table public.attendance_settings
  add column if not exists kpi_attend_pct integer not null default 95 check (kpi_attend_pct between 0 and 100),
  add column if not exists kpi_ontime_pct integer not null default 90 check (kpi_ontime_pct between 0 and 100),
  add column if not exists kpi_late_max   integer not null default 2  check (kpi_late_max >= 0),
  add column if not exists kpi_absent_max numeric(4,1) not null default 0 check (kpi_absent_max >= 0);
