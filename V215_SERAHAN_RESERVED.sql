-- V215: Semakan Serahan juga memaparkan jualan Reserved (sebelum kereta keluar), disusun di atas.
-- Jualan Reserved tanpa semakan sentiasa dipapar; jualan Sold tanpa semakan ikut tempoh p_days.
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
    ) q
  ), '[]'::jsonb);
end $$;
