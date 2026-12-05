-- V171: langkah "Hantar claim" sebelum "Claim diterima" (jualan loan). Owner sahaja.
alter table public.sales add column if not exists claim_submitted_on date;
alter table public.sales add column if not exists claim_submitted_by uuid;

create or replace function public.set_sale_claim_submitted(p_sale_id uuid, p_submitted boolean, p_date date)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_role text := public.ada_current_role()::text; v_n int;
begin
  if v_role is null or v_role <> 'owner' then
    raise exception 'Hanya Owner boleh tanda claim dihantar.';
  end if;
  update public.sales set
    claim_submitted_on = case when p_submitted then coalesce(p_date, (now() at time zone 'Asia/Kuala_Lumpur')::date) end,
    claim_submitted_by = case when p_submitted then auth.uid() end
   where id = p_sale_id and price_type = 'loan' and claim_received_on is null;
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'Jualan loan tidak dijumpai atau claim sudah diterima.'; end if;
end $$;
revoke all on function public.set_sale_claim_submitted(uuid,boolean,date) from public, anon;
grant execute on function public.set_sale_claim_submitted(uuid,boolean,date) to authenticated;

-- Log setiap perubahan status claim (siapa, bila, apa). Direkod oleh trigger; tiada sesiapa boleh ubah dari app.
create table if not exists public.sale_claim_logs (
  id bigint generated always as identity primary key,
  sale_id uuid not null,
  action text not null,
  claim_date date,
  actor_id uuid,
  actor_name text,
  created_at timestamptz not null default now()
);
create index if not exists sale_claim_logs_sale_idx on public.sale_claim_logs (sale_id, created_at desc);
alter table public.sale_claim_logs enable row level security;
revoke all on public.sale_claim_logs from anon, authenticated;
grant select on public.sale_claim_logs to authenticated;
drop policy if exists sale_claim_logs_owner_read on public.sale_claim_logs;
create policy sale_claim_logs_owner_read on public.sale_claim_logs for select to authenticated
  using (public.ada_current_role()::text = 'owner');

create or replace function public.log_sale_claim_change()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_name text;
begin
  select full_name into v_name from public.profiles where id = auth.uid();
  if new.claim_submitted_on is distinct from old.claim_submitted_on then
    insert into public.sale_claim_logs (sale_id, action, claim_date, actor_id, actor_name)
    values (new.id, case when new.claim_submitted_on is null then 'batal_hantar' else 'hantar' end,
            coalesce(new.claim_submitted_on, old.claim_submitted_on), auth.uid(), v_name);
  end if;
  if new.claim_received_on is distinct from old.claim_received_on then
    insert into public.sale_claim_logs (sale_id, action, claim_date, actor_id, actor_name)
    values (new.id, case when new.claim_received_on is null then 'batal_terima' else 'terima' end,
            coalesce(new.claim_received_on, old.claim_received_on), auth.uid(), v_name);
  end if;
  return new;
end $$;
revoke all on function public.log_sale_claim_change() from public, anon, authenticated;
drop trigger if exists trg_sale_claim_log on public.sales;
create trigger trg_sale_claim_log after update of claim_submitted_on, claim_received_on on public.sales
  for each row execute function public.log_sale_claim_change();
