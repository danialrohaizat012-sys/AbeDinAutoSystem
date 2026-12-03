-- V149: tanda claim loan diterima (jualan loan) + tarikh. Owner sahaja boleh tanda.
alter table public.sales add column if not exists claim_received_on date;
alter table public.sales add column if not exists claim_marked_by uuid;

create or replace function public.set_sale_claim_received(p_sale_id uuid, p_received boolean, p_date date)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_role text := public.ada_current_role()::text; v_n int;
begin
  if v_role is null or v_role <> 'owner' then
    raise exception 'Hanya Owner boleh tanda claim diterima.';
  end if;
  update public.sales set
    claim_received_on = case when p_received then coalesce(p_date, (now() at time zone 'Asia/Kuala_Lumpur')::date) end,
    claim_marked_by   = case when p_received then auth.uid() end
   where id = p_sale_id and price_type = 'loan';
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'Jualan loan tidak dijumpai.'; end if;
end $$;
revoke all on function public.set_sale_claim_received(uuid,boolean,date) from public, anon;
grant execute on function public.set_sale_claim_received(uuid,boolean,date) to authenticated;
