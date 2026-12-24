-- V230: Gabung projek Supabase "abedinauto's Project" (abqrgiebeoyzowvxeggj) ke projek utama.
-- Dipindahkan (skema, data, fungsi, polisi, trigger, 62 fail storan) melalui edge function sementara
-- tmp-migrate-export / tmp-migrate-import (lihat repo: tiada; dijalankan sekali pada 24/12/2026):
--   Sewa (sewa_*), rental_tracking_private, Badminton (bm_*), Tuisyen (tu_*), Belanja (transactions, settings),
--   Smart CRM (skema abedin_crm, abedin_crm_private).
-- Pertembungan nama: profiles (Sewa) -> public.sewa_profiles; get_public_settings (Sewa) -> get_sewa_public_settings.
-- ID pengguna Projek 2 ditukar kepada ID akaun yang sama (ikut emel) dalam projek utama.

-- Sewa kini guna login dashboard terus (tiada sewa-bridge). Peraturan peranan:
--   ada baris sewa_profiles -> ikut baris itu (role + enabled);
--   tiada baris -> staff dashboard aktif dapat 'staf' (owner dashboard dapat 'owner').
create or replace function public.sewa_role() returns text
language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from public.sewa_profiles s where s.id = auth.uid())
      then (select case when s.enabled then s.role::text end from public.sewa_profiles s where s.id = auth.uid())
    when exists (select 1 from public.profiles p where p.id = auth.uid() and p.enabled is true)
      then (select case when p.role::text = 'owner' then 'owner' else 'staf' end from public.profiles p where p.id = auth.uid())
  end
$$;
revoke all on function public.sewa_role() from public, anon;
grant execute on function public.sewa_role() to authenticated;

-- Senarai staff Sewa: masukkan staff dashboard aktif yang belum ada (sama seperti sewa-bridge dahulu)
insert into public.sewa_profiles (id, email, full_name, role, enabled)
select p.id, u.email, p.full_name, case when p.role::text = 'owner' then 'owner' else 'staf' end, true
from public.profiles p join auth.users u on u.id = p.id
where p.enabled is true
on conflict (id) do nothing;
