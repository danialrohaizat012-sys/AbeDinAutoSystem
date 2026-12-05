-- Synthetic reproduction of relevant public rental/badminton access boundaries.
-- Disposable container ONLY. Not a production migration.
create table public.profiles(id uuid primary key references auth.users(id) on delete cascade, role text not null default 'staf', enabled boolean not null default false);
create function public.handle_new_user_profile() returns trigger language plpgsql security definer set search_path='public' as $$ begin insert into public.profiles(id) values(new.id) on conflict do nothing; return new; end $$;
create trigger on_auth_user_created_profile after insert on auth.users for each row execute function public.handle_new_user_profile();
insert into public.profiles(id,role,enabled) select id,case when id='00000000-0000-4000-8000-000000000001' then 'owner' else 'staf' end,id in ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000004') from auth.users;
create function public.sewa_role() returns text language sql stable security definer set search_path='public' as $$ select p.role from public.profiles p where p.id=auth.uid() and p.enabled is true $$;
create table public.sewa_agreements(id int primary key, note text);
create table public.bm_draws(id int primary key, title text);
insert into public.sewa_agreements values(1,'Synthetic rental agreement');
insert into public.bm_draws values(1,'Synthetic public draw');
alter table public.profiles enable row level security;
alter table public.sewa_agreements enable row level security;
alter table public.bm_draws enable row level security;
grant usage on schema public to anon,authenticated;
grant select on public.profiles to authenticated;
grant select,update on public.sewa_agreements to authenticated;
grant select on public.bm_draws to anon,authenticated;
create policy profiles_select on public.profiles for select to authenticated using(id=auth.uid() or public.sewa_role()='owner');
create policy rental_read on public.sewa_agreements for select to authenticated using(public.sewa_role() is not null);
create policy rental_update on public.sewa_agreements for update to authenticated using(public.sewa_role() is not null) with check(public.sewa_role() is not null);
create policy bm_d_read on public.bm_draws for select to anon,authenticated using(true);
