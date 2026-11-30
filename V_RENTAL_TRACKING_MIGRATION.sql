-- Applied as rental_private_booking_tracking (20261130002932).
create schema if not exists rental_tracking_private;
revoke all on schema rental_tracking_private from public, anon, authenticated;
create table if not exists rental_tracking_private.booking_keys(
 agreement_id uuid primary key references public.sewa_agreements(id) on delete cascade,
 token_hash bytea not null unique,
 created_at timestamptz not null default now()
);
alter table rental_tracking_private.booking_keys enable row level security;
revoke all on table rental_tracking_private.booking_keys from public, anon, authenticated;

create or replace function public.submit_sewa_with_tracking(p jsonb, p_token uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_ref text; v_hash bytea;
begin
 if p_token is null or p_token::text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' then raise exception 'Kod semakan tidak sah.'; end if;
 v_id := (p->>'id')::uuid;
 v_hash := pg_catalog.sha256(pg_catalog.convert_to(p_token::text,'UTF8'));
 select a.ref_no into v_ref from public.sewa_agreements a join rental_tracking_private.booking_keys k on k.agreement_id=a.id where a.id=v_id and k.token_hash=v_hash;
 if found then return v_ref; end if;
 v_ref := public.submit_sewa(p);
 insert into rental_tracking_private.booking_keys(agreement_id, token_hash) values(v_id,v_hash);
 return v_ref;
end;
$$;
revoke all on function public.submit_sewa_with_tracking(jsonb,uuid) from public, anon, authenticated;
grant execute on function public.submit_sewa_with_tracking(jsonb,uuid) to anon, authenticated;

create or replace function public.get_sewa_booking_status(p_ref text,p_token uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
 select jsonb_build_object(
 'ref',a.ref_no,'status',a.status,'model',a.model,
 'ambil_tarikh',a.ambil_tarikh,'pulang_tarikh',a.pulang_tarikh,
 'payment',case when a.penuh_dibayar_at is not null then 'penuh' when a.deposit_dibayar_at is not null then 'deposit' else 'belum_disahkan' end,
 'deposit_returned',a.deposit_pulang_at is not null
 )
 from rental_tracking_private.booking_keys k join public.sewa_agreements a on a.id=k.agreement_id
 where p_token is not null and length(p_ref) between 1 and 40
 and k.token_hash=pg_catalog.sha256(pg_catalog.convert_to(p_token::text,'UTF8'))
 and a.ref_no=upper(btrim(p_ref))
 limit 1;
$$;
revoke all on function public.get_sewa_booking_status(text,uuid) from public, anon, authenticated;
grant execute on function public.get_sewa_booking_status(text,uuid) to anon, authenticated;
