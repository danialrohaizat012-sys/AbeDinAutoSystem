-- Abe Din Auto V177: pautan rahsia invois / resit servis untuk pelanggan (servis-dokumen.html?t=token).
-- Setiap kerja servis ada share_token rawak; staf yang boleh baca service_jobs boleh ambil token (RLS sedia ada).
alter table public.service_jobs add column if not exists share_token uuid not null default gen_random_uuid();
create unique index if not exists service_jobs_share_token_uidx on public.service_jobs(share_token);

create or replace function public.get_service_doc(p_token uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(j) - 'created_by' - 'customer_id' - 'notes' - 'share_token' - 'id'
  from public.service_jobs j
  where p_token is not null and j.share_token = p_token and j.status <> 'batal'
  limit 1
$$;
revoke all on function public.get_service_doc(uuid) from public;
grant execute on function public.get_service_doc(uuid) to anon, authenticated;
