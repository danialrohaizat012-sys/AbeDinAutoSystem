-- V218: Semakan Serahan - video keseluruhan kereta (luar dan dalam), wajib sebelum Tanda Diserahkan.
-- Bucket peribadi serahan-video (maksimum 50 MB sefail, video sahaja). Akses: owner, operations, sales_advisor.
alter table public.delivery_checks add column if not exists video text;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('serahan-video', 'serahan-video', false, 52428800, array['video/mp4','video/quicktime','video/webm','video/x-m4v','video/3gpp'])
on conflict (id) do nothing;

create policy serahan_video_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'serahan-video' and (select public.serahan_role()) is not null);
create policy serahan_video_select on storage.objects for select to authenticated
  using (bucket_id = 'serahan-video' and (select public.serahan_role()) is not null);
create policy serahan_video_delete on storage.objects for delete to authenticated
  using (bucket_id = 'serahan-video' and (select public.serahan_role()) is not null);

create or replace function public.delivery_checks_before() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  req text[] := array['bayar','geran','tukar_nama','b7','roadtax','insurans','kunci','spare','plat','amaran','aircond','lampu','elektrik','brek','tayar_bateri','cuci','kosmetik','minyak','hamper','minyak_wangi','servis_next']::text[];
  k text; aeon boolean; nm text;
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
    if coalesce(new.video,'') = '' then raise exception 'Perlu video keseluruhan kereta' using errcode = 'P0001'; end if;
    if coalesce(new.info->>'odometer','') !~ '^[0-9]+$' then raise exception 'Perlu bacaan odometer' using errcode = 'P0001'; end if;
    if replace(coalesce(new.info->>'aircond_temp',''),',','.') !~ '^[0-9]+(\.[0-9]+)?$' then raise exception 'Perlu suhu aircond' using errcode = 'P0001'; end if;
    new.delivered_at := coalesce(new.delivered_at, now());
  end if;
  if new.status = 'draf' then new.delivered_at := null; end if;
  return new;
end $$;
