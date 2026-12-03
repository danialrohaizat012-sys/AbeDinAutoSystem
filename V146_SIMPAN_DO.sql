-- V146: Simpan butiran serahan DO (borang DO PDF) supaya boleh disambung kemudian
alter table public.sales add column if not exists do_handover jsonb;
create or replace function public.save_do_handover(p_sale_id uuid, p_handover jsonb)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_n int;
begin
  if public.ada_current_role() is null or public.ada_current_role()::text not in ('owner','sales_advisor') then
    raise exception 'Tiada kebenaran untuk simpan butiran DO.';
  end if;
  if p_handover is null or jsonb_typeof(p_handover) <> 'object' or length(p_handover::text) > 4000 then
    raise exception 'Butiran DO tidak sah.';
  end if;
  update public.sales set do_handover = p_handover || jsonb_build_object('saved_at', now(), 'saved_by', auth.uid())
   where id = p_sale_id;
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'Jualan tidak dijumpai.'; end if;
end $$;
revoke all on function public.save_do_handover(uuid,jsonb) from public, anon;
grant execute on function public.save_do_handover(uuid,jsonb) to authenticated;
