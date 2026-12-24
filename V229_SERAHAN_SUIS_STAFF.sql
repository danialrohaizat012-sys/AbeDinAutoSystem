-- V229: Semakan Serahan ikut suis ON/OFF di halaman Staff (profiles.permissions->'serahan').
-- Lalai (tiada tetapan) = AKTIF untuk semua staff. Owner sentiasa boleh.
create or replace function public.serahan_role() returns text
language sql stable security definer set search_path = public as $$
  select p.role::text from public.profiles p
  where p.id = auth.uid() and p.enabled is true
    and p.role::text in ('owner','operations','sales_advisor')
    and (p.role::text = 'owner' or coalesce((p.permissions->>'serahan')::boolean, true))
$$;
revoke all on function public.serahan_role() from public, anon;
grant execute on function public.serahan_role() to authenticated;
