-- V176: Jumlah loan diisi dalam seksyen "Maklumat Loan", bukan dalam Rekod Bayaran.
-- Rekod Bayaran = duit dari tangan pelanggan (deposit/cash/transfer) sahaja.
-- Sistem simpan loan sebagai satu baris bayaran khas ([Kaedah: Loan · <bank>]) supaya
-- status Sold, untung rugi dan resit lama terus berfungsi. Baris ini diurus oleh fungsi di bawah.

create or replace function public.is_loan_payment_note(p_notes text)
returns boolean language sql immutable as $$
  select coalesce(p_notes,'') ~* '^\[Kaedah:\s*(Loan|AEON|Pinjaman)'
$$;

create or replace function public.set_sale_loan_amount(p_sale_id uuid, p_amount numeric)
returns void language plpgsql security definer set search_path to 'public' as $$
declare
  v_role text := public.ada_current_role()::text;
  v_sale public.sales%rowtype;
  v_loan public.payments%rowtype;
  v_cust numeric;
  v_kind text;
  v_note text;
  v_plate text;
  v_ref text;
  v_kind_type text := (select format_type(atttypid, atttypmod) from pg_attribute where attrelid = 'public.payments'::regclass and attname = 'kind');
begin
  if v_role is null or v_role not in ('owner','sales_advisor') then
    raise exception 'Tiada kebenaran untuk ubah jumlah loan.';
  end if;
  select * into v_sale from public.sales where id = p_sale_id for update;
  if not found then raise exception 'Jualan tidak dijumpai.'; end if;
  if lower(v_sale.status::text) in ('cancelled','canceled','void') then raise exception 'Jualan ini telah dibatalkan.'; end if;

  select * into v_loan from public.payments
   where sale_id = p_sale_id and public.is_loan_payment_note(notes)
   order by confirmed_at desc limit 1;

  -- Sales advisor hanya boleh isi jumlah loan kali pertama (masa cipta jualan). Ubah selepas itu = Owner.
  if v_role <> 'owner' and v_loan.id is not null then
    raise exception 'Hanya Owner boleh ubah jumlah loan yang sudah direkod.';
  end if;

  if p_amount is null or p_amount <= 0 then
    if v_loan.id is not null then
      delete from public.payments where id = v_loan.id;
      insert into public.audit_logs(actor_id,action,entity,entity_id,details)
      values(auth.uid(),'loan_amount_removed','sale',p_sale_id::text,jsonb_build_object('old_amount',v_loan.amount));
    end if;
    perform public.sale_sync_status(p_sale_id);
    return;
  end if;

  if v_sale.price_type is distinct from 'loan' then
    raise exception 'Jumlah loan hanya untuk jualan berjenis Loan.';
  end if;

  select coalesce(sum(amount),0) into v_cust from public.payments
   where sale_id = p_sale_id and not public.is_loan_payment_note(notes) and id is distinct from v_loan.id;
  v_kind := case when v_cust + p_amount >= v_sale.agreed_price then 'full_payment' else 'deposit' end;
  v_note := '[Kaedah: Loan · ' || coalesce(nullif(replace(replace(trim(v_sale.loan_lender),'[',''),']',''),''),'Bank/Kredit') || ']';

  if v_loan.id is not null then
    execute format('update public.payments set amount = $1, kind = $2::%s, notes = $3 where id = $4', v_kind_type)
      using p_amount, v_kind, v_note, v_loan.id;
  else
    select upper(regexp_replace(coalesce(plate,'ADA'),'[^A-Za-z0-9]','','g')) into v_plate from public.vehicles where id = v_sale.vehicle_id;
    v_ref := 'LOAN-' || coalesce(nullif(v_plate,''),'ADA') || '-' || upper(substr(md5(gen_random_uuid()::text),1,6));
    execute format('insert into public.payments(sale_id,kind,amount,reference_no,confirmed_by,confirmed_at,notes)
                    values($1,$2::%s,$3,$4,$5,$6,$7)', v_kind_type)
      using p_sale_id, v_kind, p_amount, v_ref, auth.uid(), coalesce(v_sale.created_at, now()), v_note;
  end if;

  insert into public.audit_logs(actor_id,action,entity,entity_id,details)
  values(auth.uid(),'loan_amount_set','sale',p_sale_id::text,
         jsonb_build_object('amount',p_amount,'old_amount',v_loan.amount,'lender',v_sale.loan_lender));
  perform public.sale_sync_status(p_sale_id);
end $$;

revoke all on function public.set_sale_loan_amount(uuid,numeric) from public, anon;
grant execute on function public.set_sale_loan_amount(uuid,numeric) to authenticated;
