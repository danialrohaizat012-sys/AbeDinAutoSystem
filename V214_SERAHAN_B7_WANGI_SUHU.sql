-- V214: Semakan Serahan - item wajib baharu: Borang Puspakom B7 (b7) dan minyak wangi (minyak_wangi); suhu angin aircond (info.aircond_temp) wajib.
-- Nama staff yang terakhir menyemak / menyimpan (checked_by_name) dikemas kini setiap kali disimpan sebelum diserahkan.
create or replace function public.delivery_checks_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  req text[] := array['bayar','geran','tukar_nama','b7','roadtax','insurans','kunci','spare','plat','amaran','aircond','lampu','elektrik','brek','tayar_bateri','cuci','kosmetik','minyak','hamper','minyak_wangi','servis_next']::text[];
  k text; aeon boolean; signed boolean; nm text;
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    new.checked_by := coalesce(new.checked_by, auth.uid());
    select coalesce(new.vehicle_id, s.vehicle_id) into new.vehicle_id from public.sales s where s.id = new.sale_id;
  end if;
  if auth.uid() is not null then
    select p.full_name into nm from public.profiles p where p.id = auth.uid();
    if coalesce(nm,'') <> '' and (tg_op = 'INSERT' or old.status is distinct from 'diserahkan' or new.status = 'draf') then
      new.checked_by := auth.uid(); new.checked_by_name := nm;
    end if;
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
    if replace(coalesce(new.info->>'aircond_temp',''),',','.') !~ '^[0-9]+(\.[0-9]+)?$' then raise exception 'Perlu suhu aircond' using errcode = 'P0001'; end if;
    select exists(select 1 from public.sale_customer_signature c where c.sale_id = new.sale_id) into signed;
    if new.customer_signature is null and not signed then raise exception 'Perlu tandatangan pelanggan' using errcode = 'P0001'; end if;
    new.delivered_at := coalesce(new.delivered_at, now());
  end if;
  if new.status = 'draf' then new.delivered_at := null; end if;
  return new;
end $$;
