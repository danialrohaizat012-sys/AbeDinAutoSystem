-- V213: Semakan Serahan (semakan akhir sebelum kereta diserahkan kepada pelanggan).
-- Akses: owner, operations, sales_advisor. Padam: owner sahaja.
-- Jualan hanya boleh dibaca owner / sales advisor, jadi senarai jualan layak dibaca melalui RPC serahan_list() (SECURITY DEFINER).
-- Foto disimpan dalam bucket checklist-photos di bawah folder serahan/.
-- Laporan untuk pelanggan dibuka tanpa log masuk melalui get_delivery_doc(token) (token rawak).

create table if not exists public.delivery_checks(
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null unique references public.sales(id) on delete cascade,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  items jsonb not null default '{}'::jsonb,
  info jsonb not null default '{}'::jsonb,
  photos jsonb not null default '[]'::jsonb,
  customer_photo text,
  customer_signature jsonb,
  status text not null default 'draf' check (status in ('draf','diserahkan')),
  checked_by uuid,
  checked_by_name text,
  delivered_at timestamptz,
  share_token uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists delivery_checks_share_token on public.delivery_checks(share_token);
create index if not exists delivery_checks_status on public.delivery_checks(status, updated_at desc);

create or replace function public.serahan_role() returns text
language sql stable security definer set search_path = public as $$
  select p.role::text from public.profiles p
  where p.id = auth.uid() and p.enabled is true and p.role::text in ('owner','operations','sales_advisor')
$$;
revoke all on function public.serahan_role() from public, anon;
grant execute on function public.serahan_role() to authenticated;

-- Item wajib mesti "ok" sebelum boleh tanda Diserahkan. Senarai ini sama dengan REQUIRED dalam js/serahan.js.
create or replace function public.delivery_checks_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  req text[] := array['bayar','geran','tukar_nama','roadtax','insurans','kunci','spare','plat','amaran','aircond','lampu','elektrik','brek','tayar_bateri','cuci','kosmetik','minyak','hamper','servis_next']::text[];
  k text; aeon boolean; signed boolean;
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    new.checked_by := coalesce(new.checked_by, auth.uid());
    select coalesce(new.vehicle_id, s.vehicle_id) into new.vehicle_id from public.sales s where s.id = new.sale_id;
  end if;
  if new.status = 'diserahkan' and (tg_op = 'INSERT' or old.status is distinct from 'diserahkan') then
    select coalesce(s.loan_lender,'') ilike '%aeon%' into aeon from public.sales s where s.id = new.sale_id;
    if aeon then req := array_append(req, 'warranty'::text); end if;
    foreach k in array req loop
      if coalesce(new.items->k->>'v','') <> 'ok' then
        raise exception 'Item wajib belum lulus: %', k using errcode = 'P0001';
      end if;
    end loop;
    if (select count(*) from jsonb_array_elements_text(case when jsonb_typeof(new.photos)='array' then new.photos else '[]'::jsonb end) e where coalesce(e,'') <> '') < 4 then raise exception 'Perlu 4 foto kereta sebelum serah' using errcode = 'P0001'; end if;
    if coalesce(new.customer_photo,'') = '' then raise exception 'Perlu foto pelanggan dengan kereta' using errcode = 'P0001'; end if;
    if coalesce(new.info->>'odometer','') !~ '^[0-9]+$' then raise exception 'Perlu bacaan odometer' using errcode = 'P0001'; end if;
    select exists(select 1 from public.sale_customer_signature c where c.sale_id = new.sale_id) into signed;
    if new.customer_signature is null and not signed then raise exception 'Perlu tandatangan pelanggan' using errcode = 'P0001'; end if;
    new.delivered_at := coalesce(new.delivered_at, now());
    new.checked_by := auth.uid();
    select coalesce(p.full_name, new.checked_by_name) into new.checked_by_name from public.profiles p where p.id = auth.uid();
  end if;
  if new.status = 'draf' then new.delivered_at := null; end if;
  return new;
end $$;
create trigger delivery_checks_before before insert or update on public.delivery_checks
  for each row execute function public.delivery_checks_before();

alter table public.delivery_checks enable row level security;
create policy delivery_checks_rw on public.delivery_checks for all to authenticated
  using ((select public.serahan_role()) is not null)
  with check ((select public.serahan_role()) is not null);
create policy delivery_checks_owner_delete on public.delivery_checks as restrictive for delete to authenticated
  using ((select public.serahan_role()) = 'owner');
grant select, insert, update, delete on public.delivery_checks to authenticated;

-- Senarai jualan terjual untuk disemak (owner / operations / sales advisor).
create or replace function public.serahan_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if public.serahan_role() is null then raise exception 'Tiada akses' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(x order by x->>'sold_at' desc nulls last) from (
      select jsonb_build_object(
        'sale_id', s.id, 'sold_at', coalesce(s.sold_at, s.created_at), 'price_type', s.price_type, 'loan_lender', s.loan_lender,
        'vehicle', jsonb_build_object('id', v.id, 'plate', v.plate, 'make', v.make, 'model', v.model, 'model_year', v.model_year, 'mileage_km', v.mileage_km),
        'customer', jsonb_build_object('name', c.full_name, 'phone', c.phone),
        'do', jsonb_build_object('keys', s.do_handover->>'keys', 'mileage', s.do_handover->>'mileage', 'docs', coalesce(s.do_handover->'docs','[]'::jsonb), 'date', s.do_handover->>'date'),
        'signed', (sig.sale_id is not null), 'signature', sig.signature,
        'check', to_jsonb(d) - 'share_token' || jsonb_build_object('share_token', d.share_token)
      ) x
      from public.sales s
      join public.vehicles v on v.id = s.vehicle_id
      left join public.customers c on c.id = s.customer_id
      left join public.sale_customer_signature sig on sig.sale_id = s.id
      left join public.delivery_checks d on d.sale_id = s.id
      where s.status = 'sold' and (d.status is distinct from 'diserahkan' or d.delivered_at > now() - interval '120 days')
        and coalesce(s.sold_at, s.created_at) > now() - interval '365 days'
    ) q
  ), '[]'::jsonb);
end $$;
revoke all on function public.serahan_list() from public, anon;
grant execute on function public.serahan_list() to authenticated;

-- Laporan semakan untuk pelanggan (tanpa log masuk, perlu token rawak). Tiada foto, tiada no. telefon / IC.
create or replace function public.get_delivery_doc(p_token uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'plate', v.plate, 'make', v.make, 'model', v.model, 'model_year', v.model_year,
    'customer', split_part(coalesce(c.full_name,''),' ',1) || case when position(' ' in coalesce(c.full_name,''))>0 then ' ' || split_part(c.full_name,' ',2) else '' end,
    'items', d.items, 'info', d.info - 'notes_internal', 'status', d.status, 'delivered_at', d.delivered_at,
    'checked_by_name', d.checked_by_name, 'loan_lender', s.loan_lender, 'price_type', s.price_type
  )
  from public.delivery_checks d
  join public.sales s on s.id = d.sale_id
  join public.vehicles v on v.id = s.vehicle_id
  left join public.customers c on c.id = s.customer_id
  where d.share_token = p_token
$$;
revoke all on function public.get_delivery_doc(uuid) from public;
grant execute on function public.get_delivery_doc(uuid) to anon, authenticated;

-- Foto semakan serahan: folder serahan/ dalam bucket checklist-photos.
create policy serahan_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'checklist-photos' and name like 'serahan/%' and (select public.serahan_role()) is not null);
create policy serahan_photos_select on storage.objects for select to authenticated
  using (bucket_id = 'checklist-photos' and name like 'serahan/%' and (select public.serahan_role()) is not null);
create policy serahan_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'checklist-photos' and name like 'serahan/%' and (select public.serahan_role()) is not null);

-- V213b: senarai jualan layak ikut tempoh (lalai 14 hari) supaya jualan lama yang sudah diserahkan tidak bercampur.
-- Draf dan yang diserahkan dalam 120 hari sentiasa dipapar. Klien sentiasa panggil serahan_list(p_days).
create or replace function public.serahan_list(p_days int default 14) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if public.serahan_role() is null then raise exception 'Tiada akses' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(x order by x->>'sold_at' desc nulls last) from (
      select jsonb_build_object(
        'sale_id', s.id, 'sold_at', coalesce(s.sold_at, s.created_at), 'price_type', s.price_type, 'loan_lender', s.loan_lender,
        'vehicle', jsonb_build_object('id', v.id, 'plate', v.plate, 'make', v.make, 'model', v.model, 'model_year', v.model_year, 'mileage_km', v.mileage_km),
        'customer', jsonb_build_object('name', c.full_name, 'phone', c.phone),
        'do', jsonb_build_object('keys', s.do_handover->>'keys', 'mileage', s.do_handover->>'mileage', 'docs', coalesce(s.do_handover->'docs','[]'::jsonb), 'date', s.do_handover->>'date'),
        'signed', (sig.sale_id is not null), 'signature', sig.signature,
        'check', case when d.id is null then null else to_jsonb(d) end
      ) x
      from public.sales s
      join public.vehicles v on v.id = s.vehicle_id
      left join public.customers c on c.id = s.customer_id
      left join public.sale_customer_signature sig on sig.sale_id = s.id
      left join public.delivery_checks d on d.sale_id = s.id
      where s.status = 'sold' and (
        d.status = 'draf'
        or (d.status = 'diserahkan' and d.delivered_at > now() - interval '120 days')
        or (d.id is null and coalesce(s.sold_at, s.created_at) > now() - make_interval(days => greatest(1, least(coalesce(p_days,14), 400))))
      )
    ) q
  ), '[]'::jsonb);
end $$;
revoke all on function public.serahan_list(int) from public, anon;
grant execute on function public.serahan_list(int) to authenticated;

create or replace function public.serahan_list() returns jsonb
language sql stable security definer set search_path = public as $$ select public.serahan_list(14) $$;
revoke all on function public.serahan_list() from public, anon;
grant execute on function public.serahan_list() to authenticated;

-- V213d: foto dikira hanya slot yang berisi (slot kosong disimpan sebagai null).

-- V213e: laporan pelanggan tunjuk nama sebelum bin/binti sahaja.
create or replace function public.get_delivery_doc(p_token uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'plate', v.plate, 'make', v.make, 'model', v.model, 'model_year', v.model_year,
    'customer', btrim(regexp_replace(coalesce(c.full_name,''), '\s+(bin|binti|bt\.?|b\.|a/l|a/p)(\s.*)?$', '', 'i')),
    'items', d.items, 'info', d.info - 'notes_internal', 'status', d.status, 'delivered_at', d.delivered_at,
    'checked_by_name', d.checked_by_name, 'loan_lender', s.loan_lender, 'price_type', s.price_type
  )
  from public.delivery_checks d
  join public.sales s on s.id = d.sale_id
  join public.vehicles v on v.id = s.vehicle_id
  left join public.customers c on c.id = s.customer_id
  where d.share_token = p_token
$$;
revoke all on function public.get_delivery_doc(uuid) from public;
grant execute on function public.get_delivery_doc(uuid) to anon, authenticated;
