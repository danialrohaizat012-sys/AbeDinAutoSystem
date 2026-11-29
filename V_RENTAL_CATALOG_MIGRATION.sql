begin;
create table if not exists public.sewa_catalog (
 model text not null, kumpulan text not null,
 visible boolean not null default true,
 images jsonb not null default '[]'::jsonb check (jsonb_typeof(images)='array'),
 description text not null default '',
 primary key(model,kumpulan)
);
alter table public.sewa_catalog enable row level security;
revoke all on public.sewa_catalog from anon, authenticated;
grant select,insert,update,delete on public.sewa_catalog to authenticated;
create policy sewa_catalog_owner on public.sewa_catalog for all to authenticated using (public.sewa_role()='owner') with check (public.sewa_role()='owner');
create or replace function public.get_sewa_catalog() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(to_jsonb(m)||jsonb_build_object('images',coalesce(c.images,'[]'::jsonb),'description',coalesce(c.description,'')) order by m.kumpulan,m.model),'[]'::jsonb)
 from public.get_sewa_models() m left join public.sewa_catalog c on c.model=m.model and c.kumpulan=m.kumpulan
 where coalesce(c.visible,true);
$$;
revoke all on function public.get_sewa_catalog() from public;
grant execute on function public.get_sewa_catalog() to anon,authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('sewa-catalog-images','sewa-catalog-images',true,5242880,array['image/jpeg','image/png','image/webp']) on conflict(id) do nothing;
create policy sewa_catalog_images_owner_insert on storage.objects for insert to authenticated with check(bucket_id='sewa-catalog-images' and public.sewa_role()='owner');
create policy sewa_catalog_images_owner_select on storage.objects for select to authenticated using(bucket_id='sewa-catalog-images' and public.sewa_role()='owner');
create policy sewa_catalog_images_owner_delete on storage.objects for delete to authenticated using(bucket_id='sewa-catalog-images' and public.sewa_role()='owner');
commit;