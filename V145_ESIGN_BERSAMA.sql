-- V145: Tandatangan digital bersama (Resit + Invois + DO)
-- Pelanggan tandatangan SEKALI (sama ada melalui pautan Resit/Invois atau E-Sign DO);
-- tandatangan yang sama dipaparkan pada Resit, Invois dan DO jualan itu.

create table if not exists public.sale_customer_signature(
  sale_id uuid primary key references public.sales(id) on delete cascade,
  signature jsonb not null,
  signed_at timestamptz not null default now(),
  source text not null check (source in ('do','invois')),
  consent text,
  created_at timestamptz not null default now()
);
alter table public.sale_customer_signature enable row level security;
revoke all on public.sale_customer_signature from public, anon, authenticated;
grant select on public.sale_customer_signature to authenticated;
grant select, insert, update on public.sale_customer_signature to service_role;
drop policy if exists sale_sig_staff_read on public.sale_customer_signature;
create policy sale_sig_staff_read on public.sale_customer_signature for select to authenticated
  using ((select public.current_staff_role())::text in ('owner','sales_advisor'));

-- Bila pelanggan tandatangan DO (E-Sign), simpan tandatangan sebagai tandatangan bersama jualan
create or replace function public.do_esign_share_signature()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.signed_at is not null and old.signed_at is null and new.signature is not null then
    insert into public.sale_customer_signature(sale_id, signature, signed_at, source, consent)
    values (new.sale_id, new.signature, new.signed_at, 'do', 'Ditandatangani melalui E-Sign DO')
    on conflict (sale_id) do nothing;
  end if;
  return new;
end $$;
drop trigger if exists do_esign_share_signature_trg on public.delivery_order_esign;
create trigger do_esign_share_signature_trg after update of signed_at on public.delivery_order_esign
  for each row execute function public.do_esign_share_signature();

-- Tandatangan DO lama yang sudah wujud -> isi ke jadual bersama
insert into public.sale_customer_signature(sale_id, signature, signed_at, source, consent)
select sale_id, signature, signed_at, 'do', 'Ditandatangani melalui E-Sign DO'
  from public.delivery_order_esign where signed_at is not null and signature is not null
on conflict (sale_id) do nothing;

-- Halaman awam resit.html: tambah maklumat invois & tandatangan
create or replace function public.get_sale_receipt(p_token uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'sale', jsonb_build_object('id', s.id, 'agreed_price', s.agreed_price, 'status', s.status, 'created_at', s.created_at, 'sold_at', s.sold_at,
      'price_type', s.price_type, 'loan_lender', s.loan_lender, 'loan_tenure_months', s.loan_tenure_months, 'loan_monthly', s.loan_monthly),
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
$$;
revoke all on function public.get_sale_receipt(uuid) from public;
grant execute on function public.get_sale_receipt(uuid) to anon, authenticated;
