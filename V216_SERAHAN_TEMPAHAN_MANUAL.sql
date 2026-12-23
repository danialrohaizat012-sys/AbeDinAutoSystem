-- V216: Semakan Serahan untuk kereta Reserved manual (tempahan di Inventori tanpa rekod jualan).
-- Semakan boleh dimulakan pada kereta (sale_id kosong), dan disambung sendiri ke jualan bila jualan dibuat.
-- Tanda Diserahkan tetap memerlukan rekod jualan. Tiada data dipadam: hanya syarat NOT NULL pada sale_id dilonggarkan.

alter table public.delivery_checks alter column sale_id drop not null;
create unique index if not exists delivery_checks_vehicle_tempahan on public.delivery_checks(vehicle_id) where sale_id is null;

-- Sambung semakan tempahan ke jualan baharu kereta yang sama.
create or replace function public.delivery_checks_link_sale() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.vehicle_id is not null and coalesce(new.status,'') <> 'cancelled'
     and not exists (select 1 from public.delivery_checks d where d.sale_id = new.id) then
    update public.delivery_checks set sale_id = new.id where vehicle_id = new.vehicle_id and sale_id is null;
  end if;
  return new;
end $$;
create trigger delivery_checks_link_sale after insert on public.sales
  for each row execute function public.delivery_checks_link_sale();

create or replace function public.delivery_checks_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  req text[] := array['bayar','geran','tukar_nama','b7','roadtax','insurans','kunci','spare','plat','amaran','aircond','lampu','elektrik','brek','tayar_bateri','cuci','kosmetik','minyak','hamper','minyak_wangi','servis_next']::text[];
  k text; aeon boolean; signed boolean; nm text;
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    new.checked_by := coalesce(new.checked_by, auth.uid());
    if new.sale_id is not null then
      select coalesce(new.vehicle_id, s.vehicle_id) into new.vehicle_id from public.sales s where s.id = new.sale_id;
    end if;
  end if;
  if new.sale_id is null and new.vehicle_id is null then raise exception 'Semakan perlu kereta atau jualan' using errcode = 'P0001'; end if;
  if auth.uid() is not null then
    select p.full_name into nm from public.profiles p where p.id = auth.uid();
    if coalesce(nm,'') <> '' and (tg_op = 'INSERT' or old.status is distinct from 'diserahkan' or new.status = 'draf') then
      new.checked_by := auth.uid(); new.checked_by_name := nm;
    end if;
  end if;
  if new.status = 'diserahkan' and (tg_op = 'INSERT' or old.status is distinct from 'diserahkan') then
    if new.sale_id is null then raise exception 'Perlu rekod jualan sebelum serah. Buat jualan di menu Jualan dahulu.' using errcode = 'P0001'; end if;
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
    if replace(coalesce(new.info->>'aircond_temp',''),',','.') !~ '^[0-9]+(\.[0-9]+)?$' then raise exception 'Perlu suhu aircond' using errcode = 'P0001'; end if;
    select exists(select 1 from public.sale_customer_signature c where c.sale_id = new.sale_id) into signed;
    if new.customer_signature is null and not signed then raise exception 'Perlu tandatangan pelanggan' using errcode = 'P0001'; end if;
    new.delivered_at := coalesce(new.delivered_at, now());
  end if;
  if new.status = 'draf' then new.delivered_at := null; end if;
  return new;
end $$;

create or replace function public.serahan_list(p_days int default 14) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if public.serahan_role() is null then raise exception 'Tiada akses' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(x order by (x->>'sale_status') = 'sold', x->>'sold_at' desc nulls last) from (
      select jsonb_build_object(
        'sale_id', s.id, 'sale_status', s.status, 'sold_at', coalesce(s.sold_at, s.created_at), 'price_type', s.price_type, 'loan_lender', s.loan_lender,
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
      where s.status in ('reserved','sold') and (
        d.status = 'draf'
        or (d.status = 'diserahkan' and d.delivered_at > now() - interval '120 days')
        or (d.id is null and s.status = 'reserved')
        or (d.id is null and coalesce(s.sold_at, s.created_at) > now() - make_interval(days => greatest(1, least(coalesce(p_days,14), 400))))
      )
      union all
      -- Kereta Reserved manual di Inventori (tempahan) yang belum ada jualan.
      select jsonb_build_object(
        'sale_id', null, 'sale_status', 'tempahan', 'sold_at', v.updated_at, 'price_type', null, 'loan_lender', null,
        'vehicle', jsonb_build_object('id', v.id, 'plate', v.plate, 'make', v.make, 'model', v.model, 'model_year', v.model_year, 'mileage_km', v.mileage_km),
        'customer', null, 'do', '{}'::jsonb, 'signed', false, 'signature', null,
        'check', case when d.id is null then null else to_jsonb(d) end
      )
      from public.vehicles v
      left join public.delivery_checks d on d.vehicle_id = v.id and d.sale_id is null
      where v.withdrawn_at is null and v.status::text = 'available' and v.catalogue_status = 'reserved'
        and not exists (select 1 from public.sales s where s.vehicle_id = v.id and s.status in ('reserved','sold'))
    ) q
  ), '[]'::jsonb);
end $$;
