-- V133: Dokumen sokongan permohonan (IC, lesen, penyata bank, slip gaji) + scan AI borang awam.
-- Dokumen dilekatkan pada rekod buyer_applications (lajur documents) dan disimpan dalam bucket peribadi permohonan-docs.
-- Akses dokumen = staff yang sama yang boleh lihat permohonan (owner, operations, sales_advisor); hanya owner boleh padam.
-- Muat naik awam hanya melalui Edge Function permohonan-docs (URL muat naik bertoken, dikeluarkan selepas pengesahan).
begin;

alter table public.buyer_applications
  add column if not exists documents jsonb not null default '[]'::jsonb;
alter table public.buyer_applications drop constraint if exists buyer_applications_documents_array;
alter table public.buyer_applications
  add constraint buyer_applications_documents_array
  check (jsonb_typeof(documents) = 'array' and length(documents::text) <= 20000);

-- Bucket peribadi: gambar / PDF sahaja, maksimum 8 MB sefail.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('permohonan-docs', 'permohonan-docs', false, 8388608,
        array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists permohonan_docs_staff_select on storage.objects;
create policy permohonan_docs_staff_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'permohonan-docs' and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.enabled is true
        and p.role in ('owner','operations','sales_advisor')
    )
  );

drop policy if exists permohonan_docs_owner_delete on storage.objects;
create policy permohonan_docs_owner_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'permohonan-docs' and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.enabled is true and p.role = 'owner'
    )
  );

-- Had kadar untuk fungsi awam (scan AI, muat naik dokumen). Hanya service_role boleh panggil.
create table if not exists app_private.permohonan_rate (
  id bigserial primary key,
  kind text not null,
  ip_hash text not null,
  at timestamptz not null default now()
);
create index if not exists permohonan_rate_kind_at_idx on app_private.permohonan_rate (kind, at desc);
create index if not exists permohonan_rate_ip_idx on app_private.permohonan_rate (kind, ip_hash, at desc);
alter table app_private.permohonan_rate enable row level security;

create or replace function public.permohonan_rate_ok(
  p_kind text, p_ip text, p_ip_limit int, p_ip_minutes int, p_global_limit int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare n_ip int; n_all int;
begin
  delete from app_private.permohonan_rate where at < now() - interval '2 days';
  select count(*) into n_ip from app_private.permohonan_rate
    where kind = p_kind and ip_hash = p_ip and at > now() - make_interval(mins => p_ip_minutes);
  select count(*) into n_all from app_private.permohonan_rate
    where kind = p_kind and at > now() - interval '24 hours';
  if n_ip >= p_ip_limit or n_all >= p_global_limit then return false; end if;
  insert into app_private.permohonan_rate (kind, ip_hash) values (p_kind, p_ip);
  return true;
end $$;
revoke all on function public.permohonan_rate_ok(text, text, int, int, int) from public, anon, authenticated;
grant execute on function public.permohonan_rate_ok(text, text, int, int, int) to service_role;

commit;
