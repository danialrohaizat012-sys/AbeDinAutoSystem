-- AbeDin Auto · Facebook Group Marketing V1
-- Staging setup proposal. Do not run on production until owner approves, and a test
-- database with the existing profiles schema has passed the RLS regression checks.
begin;
create table public.marketing_fb_groups (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  name text not null check (length(trim(name)) between 1 and 120),
  group_url text not null unique check (group_url ~ '^https://www\.facebook\.com/groups/[a-z0-9._-]{1,100}/$'),
  region text not null check (region in ('Kelantan','Terengganu','Pahang','Lembah Klang','Malaysia','Lain-lain')),
  rules_note text not null default '' check (length(rules_note)<=1000),
  active boolean not null default true,
  allows_promotional_posts boolean not null default false,
  rules_verified_at timestamptz,
  check (allows_promotional_posts = (rules_verified_at is not null)),
  check (split_part(group_url,'/',5) not in ('feed','discover','search','joins','create','your_groups','manage','notifications','category','categories','suggestions','invites','you','admin','groups','join','pending','recommendations'))
);
create table public.marketing_fb_queue (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  group_id uuid not null references public.marketing_fb_groups(id) on delete restrict,
  scheduled_at timestamptz not null,
  caption text not null check (length(trim(caption)) between 10 and 2500 and caption ~* '(^|[[:space:]])https://(www\.)?abedinauto\.my([/?#][^[:space:]]*)?($|[[:space:]])'),
  asset_url text check (asset_url is null or asset_url ~ '^https://drive\.google\.com/file/d/[A-Za-z0-9_-]{10,150}/view$'),
  topic text not null check (topic in ('checklist','bajet','katalog','panduuji')),
  owner_confirmed boolean not null default false check (owner_confirmed),
  status text not null default 'scheduled' check (status in ('scheduled','submitted','published','rejected','cancelled')),
  submitted_at timestamptz,
  published_at timestamptz,
  post_url text,
  status_note text not null default '' check (length(status_note)<=500),
  check (post_url is null or post_url ~ '^https://www\.facebook\.com/groups/[a-z0-9._-]{1,100}/(posts|permalink)/[A-Za-z0-9._-]{1,150}/$'),
  check ((status='published') = (published_at is not null)),
  check ((status='published') = (post_url is not null)),
  check (status not in ('submitted','published') or submitted_at is not null)
);
create index marketing_fb_queue_schedule on public.marketing_fb_queue(scheduled_at desc);
-- Enforce at most one pending/submitted/published item for the same group and MY date.
create unique index marketing_fb_queue_group_day_unique
  on public.marketing_fb_queue(group_id, ((scheduled_at at time zone 'Asia/Kuala_Lumpur')::date))
  where status not in ('cancelled','rejected');
create unique index marketing_fb_queue_group_caption_unique
  on public.marketing_fb_queue(group_id,md5(lower(regexp_replace(trim(caption),'[[:space:]]+',' ','g'))))
  where status not in ('cancelled','rejected');
alter table public.marketing_fb_groups enable row level security;
alter table public.marketing_fb_queue enable row level security;
revoke all on public.marketing_fb_groups, public.marketing_fb_queue from public, anon, authenticated;
grant select on public.marketing_fb_groups, public.marketing_fb_queue to authenticated;
-- Limit columns; IDs, ownership, group identity, and timestamps cannot be edited by clients.
grant insert(name,group_url,region,rules_note,active,allows_promotional_posts,rules_verified_at)
 on public.marketing_fb_groups to authenticated;
grant update(name,region,rules_note,active,allows_promotional_posts,rules_verified_at)
 on public.marketing_fb_groups to authenticated;
grant insert(group_id,scheduled_at,caption,asset_url,topic,owner_confirmed)
 on public.marketing_fb_queue to authenticated;
grant update(status,post_url,status_note) on public.marketing_fb_queue to authenticated;
-- Existing profiles SELECT policy permits reading one's own authoritative role.
-- No new SECURITY DEFINER functions or broad privileges.
create policy marketing_fb_groups_owner_read on public.marketing_fb_groups for select to authenticated
using (exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner' and p.enabled=true));
create policy marketing_fb_groups_owner_insert on public.marketing_fb_groups for insert to authenticated
with check (created_by=(select auth.uid()) and exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner' and p.enabled=true));
create policy marketing_fb_groups_owner_update on public.marketing_fb_groups for update to authenticated
using (exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner' and p.enabled=true))
with check (exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner' and p.enabled=true));
create policy marketing_fb_queue_owner_read on public.marketing_fb_queue for select to authenticated
using (exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner' and p.enabled=true));
create policy marketing_fb_queue_owner_insert on public.marketing_fb_queue for insert to authenticated
with check (created_by=(select auth.uid()) and status='scheduled' and scheduled_at>now()
 and owner_confirmed=true and exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner' and p.enabled=true)
 and exists (select 1 from public.marketing_fb_groups g where g.id=group_id and g.active and g.allows_promotional_posts and g.rules_verified_at is not null));
create policy marketing_fb_queue_owner_update on public.marketing_fb_queue for update to authenticated
using (exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner' and p.enabled=true))
with check (exists (select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='owner' and p.enabled=true));
-- State change is only bookkeeping; no network calls or actual Facebook publishing.
create function public.marketing_fb_queue_validate_transition() returns trigger
language plpgsql security invoker set search_path='' as $$
declare verified_group_url text;
begin
 if old.status in ('published','rejected','cancelled') then
   raise exception 'Rekod akhir tidak boleh diubah';
 end if;
 if not ((old.status='scheduled' and (new.status='cancelled' or (old.scheduled_at<=now() and new.status in ('submitted','published','rejected'))))
       or (old.status='submitted' and new.status in ('published','rejected','cancelled'))) then
   raise exception 'Peralihan status tidak sah';
 end if;
 select g.group_url into verified_group_url from public.marketing_fb_groups g
 where g.id=old.group_id and (old.status='submitted' or (g.active and g.allows_promotional_posts and g.rules_verified_at is not null));
 if new.status<>'cancelled' and verified_group_url is null then
   raise exception 'Group mesti disahkan dahulu';
 end if;
 if new.status='published' then
   if new.post_url is null or left(new.post_url,length(verified_group_url))<>verified_group_url then
     raise exception 'Pautan posting mesti berasal daripada group yang sama';
   end if;
   new.published_at=now();
   new.submitted_at=coalesce(old.submitted_at,now());
 elsif new.status='submitted' then
   new.submitted_at=now();
   new.post_url=null;
 else
   new.post_url=null;
 end if;
 new.updated_at=now();
 return new;
end;
$$;
revoke execute on function public.marketing_fb_queue_validate_transition() from public,anon,authenticated;
create trigger marketing_fb_queue_transition before update on public.marketing_fb_queue
 for each row execute function public.marketing_fb_queue_validate_transition();
commit;
