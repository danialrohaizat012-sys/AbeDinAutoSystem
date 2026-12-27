-- V271: Suis "Boleh book / Tak boleh book" bagi setiap kereta sewa.
-- Kereta masih dipaparkan di website, tetapi tempahan baharu disekat di pangkalan data.
begin;
alter table public.sewa_catalog add column if not exists boleh_book boolean not null default true;

drop function if exists public.get_sewa_models();
create function public.get_sewa_models()
 returns table(model text, kumpulan text, harga_hari numeric, harga_jam numeric, deposit numeric, pakej jsonb, harga_separuh numeric, boleh_book boolean)
 language sql stable security definer set search_path to 'public'
as $$
  select x.model, x.kumpulan, x.harga_hari_customer, x.harga_jam_customer, x.deposit,
         coalesce((select jsonb_agg(jsonb_build_object('hari', (e->>'hari')::int, 'harga', (e->>'customer')::numeric) order by (e->>'hari')::int)
                   from jsonb_array_elements(x.pakej) e
                   where (e->>'hari') ~ '^\d+$' and coalesce((e->>'customer')::numeric, 0) > 0), '[]'::jsonb),
         x.harga_separuh_customer,
         coalesce(c.boleh_book, true)
  from (
    select distinct on (k.model, coalesce(nullif(btrim(k.kumpulan), ''), 'Lain-lain'))
           k.model, coalesce(nullif(btrim(k.kumpulan), ''), 'Lain-lain') as kumpulan,
           k.harga_hari_customer, k.harga_jam_customer, k.deposit, k.pakej, k.harga_separuh_customer
    from public.sewa_kereta k
    where k.status = 'aktif'
    order by k.model, coalesce(nullif(btrim(k.kumpulan), ''), 'Lain-lain'), k.harga_hari_customer
  ) x
  left join public.sewa_catalog c on c.model = x.model and c.kumpulan = x.kumpulan
  order by 2, 1;
$$;
revoke all on function public.get_sewa_models() from public;
grant execute on function public.get_sewa_models() to anon, authenticated, service_role;
-- get_sewa_catalog() memulangkan to_jsonb(get_sewa_models), jadi boleh_book disertakan automatik.

create or replace function public.sewa_sekat_tak_boleh_book() returns trigger
 language plpgsql security definer set search_path to ''
as $$
begin
  if exists (
    select 1 from public.sewa_catalog c
    where not c.boleh_book
      and upper(btrim(c.model)) = upper(btrim(new.model))
      and (new.kereta_id is null or exists (
        select 1 from public.sewa_kereta k where k.id = new.kereta_id
          and coalesce(nullif(btrim(k.kumpulan), ''), 'Lain-lain') = c.kumpulan))
  ) then
    raise exception 'Maaf, % tidak boleh ditempah buat masa ini. Sila pilih kereta lain.', btrim(new.model);
  end if;
  return new;
end $$;
revoke all on function public.sewa_sekat_tak_boleh_book() from public, anon, authenticated;
drop trigger if exists sewa_sekat_tak_boleh_book_trg on public.sewa_agreements;
create trigger sewa_sekat_tak_boleh_book_trg before insert on public.sewa_agreements
  for each row execute function public.sewa_sekat_tak_boleh_book();
commit;
notify pgrst, 'reload schema';
