-- V179: Pautan resit awam turut memulangkan butiran serahan DO,
-- supaya pelanggan boleh lihat/muat turun Resit, Invois dan DO dari satu pautan WhatsApp.
create or replace function public.get_sale_receipt(p_token uuid)
returns jsonb language sql stable security definer set search_path to 'public' as $function$
  select jsonb_build_object(
    'sale', jsonb_build_object('id', s.id, 'agreed_price', s.agreed_price, 'status', s.status, 'created_at', s.created_at, 'sold_at', s.sold_at,
      'price_type', s.price_type, 'loan_lender', s.loan_lender, 'loan_tenure_months', s.loan_tenure_months, 'loan_monthly', s.loan_monthly,
      'do_handover', case when jsonb_typeof(s.do_handover) = 'object' then s.do_handover - 'saved_by' end),
    'vehicle', jsonb_build_object('model_year', v.model_year, 'make', v.make, 'model', v.model, 'plate', v.plate, 'vehicle_id', v.vehicle_id, 'mileage_km', v.mileage_km,
      'asking_price', v.asking_price, 'loan_price', v.loan_price,
      'details', jsonb_build_object('chassis_no', v.details->>'chassis_no', 'engine_no', v.details->>'engine_no', 'color', v.details->>'color')),
    'customer', jsonb_build_object('full_name', c.full_name, 'phone', c.phone, 'email', c.email,
      'ic_no', substring(coalesce(c.notes,'') from '(?i)No\.?\s*IC\s*:\s*([^\r\n]+)'),
      'address', substring(coalesce(c.notes,'') from '(?i)Alamat\s*:\s*([^\r\n]+)')),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('kind', p.kind, 'amount', p.amount, 'reference_no', p.reference_no, 'confirmed_at', p.confirmed_at, 'notes', p.notes) order by p.confirmed_at) from public.payments p where p.sale_id = s.id), '[]'::jsonb),
    'signature', (select jsonb_build_object('signature', g.signature, 'signed_at', g.signed_at, 'source', g.source) from public.sale_customer_signature g where g.sale_id = s.id))
  from public.sales s
  join public.vehicles v on v.id = s.vehicle_id
  left join public.customers c on c.id = s.customer_id
  where p_token is not null and s.share_token = p_token
    and lower(s.status::text) not in ('cancelled','canceled','void')
  limit 1
$function$;
revoke all on function public.get_sale_receipt(uuid) from public;
grant execute on function public.get_sale_receipt(uuid) to anon, authenticated;
