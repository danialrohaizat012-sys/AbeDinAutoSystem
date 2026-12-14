-- V182: Testimoni pelanggan untuk slideshow katalog awam.
-- Jadual catalogue_testimonials: dibaca semua (hanya yang visible); hanya Owner boleh tambah / ubah / padam.
-- Bucket "testimoni": awam boleh lihat gambar; hanya Owner boleh muat naik / ubah / padam.

create table if not exists public.catalogue_testimonials(
  id uuid primary key default gen_random_uuid(),
  image_path text not null check (length(image_path) between 3 and 300),
  caption text check (caption is null or length(caption) <= 120),
  sort_order int not null default 0,
  visible boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create index if not exists catalogue_testimonials_order on public.catalogue_testimonials(sort_order, created_at);

alter table public.catalogue_testimonials enable row level security;
create policy catalogue_testimonials_read on public.catalogue_testimonials for select to anon, authenticated using (visible);
create policy catalogue_testimonials_owner on public.catalogue_testimonials for all to authenticated
  using ((select public.current_staff_role()) = 'owner'::public.staff_role)
  with check ((select public.current_staff_role()) = 'owner'::public.staff_role);
grant select on public.catalogue_testimonials to anon, authenticated;
grant insert, update, delete on public.catalogue_testimonials to authenticated;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('testimoni', 'testimoni', true, 3145728, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy testimoni_owner_select on storage.objects for select to authenticated
  using (bucket_id = 'testimoni' and (select public.current_staff_role()) = 'owner'::public.staff_role);
create policy testimoni_owner_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'testimoni' and (select public.current_staff_role()) = 'owner'::public.staff_role);
create policy testimoni_owner_update on storage.objects for update to authenticated
  using (bucket_id = 'testimoni' and (select public.current_staff_role()) = 'owner'::public.staff_role)
  with check (bucket_id = 'testimoni' and (select public.current_staff_role()) = 'owner'::public.staff_role);
create policy testimoni_owner_delete on storage.objects for delete to authenticated
  using (bucket_id = 'testimoni' and (select public.current_staff_role()) = 'owner'::public.staff_role);
