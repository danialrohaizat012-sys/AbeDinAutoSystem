-- Abe Din Auto V176: Servis Kenderaan (invois + resit bayaran + servis seterusnya).
-- Dijalankan sekali sahaja (polisi dicipta tanpa drop). Perlu att_role() (V71).
-- Owner, Operations dan Sales Advisor aktif boleh urus kerja servis; padam hanya Owner.

create table if not exists public.service_counters (
  yr int primary key,
  n  int not null default 0
);
alter table public.service_counters enable row level security;
revoke all on public.service_counters from anon, authenticated;

create table if not exists public.service_jobs (
  id          uuid primary key default gen_random_uuid(),
  job_no      text unique,
  job_date    date not null default current_date,
  customer_id uuid references public.customers(id) on delete set null,
  cust_name   text not null default '',
  cust_phone  text,
  plate       text not null default '',
  make        text,
  model       text,
  chassis     text,
  engine_no   text,
  cc          text,
  odo_in      integer check (odo_in is null or odo_in >= 0),
  odo_next    integer check (odo_next is null or odo_next >= 0),
  next_date   date,
  next_notes  text,
  mechanic    text,
  diagnosis   text,
  items       jsonb not null default '[]'::jsonb,
  labour      jsonb not null default '[]'::jsonb,
  discount    numeric(12,2) not null default 0 check (discount >= 0),
  payments    jsonb not null default '[]'::jsonb,
  notes       text,
  status      text not null default 'dalam_proses' check (status in ('dalam_proses','siap','diambil','batal')),
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists service_jobs_date_idx on public.service_jobs (job_date desc, created_at desc);
create index if not exists service_jobs_plate_idx on public.service_jobs (upper(plate));
create index if not exists service_jobs_next_idx on public.service_jobs (next_date) where next_date is not null;

create or replace function public.service_jobs_before() returns trigger language plpgsql security definer set search_path = public as $$
declare v_yr int; v_n int;
begin
  if tg_op = 'INSERT' and (new.job_no is null or new.job_no = '') then
    v_yr := extract(year from coalesce(new.job_date, current_date))::int;
    insert into public.service_counters(yr, n) values (v_yr, 1)
      on conflict (yr) do update set n = public.service_counters.n + 1 returning n into v_n;
    new.job_no := 'SRV-' || v_yr || '-' || lpad(v_n::text, 4, '0');
  end if;
  if tg_op = 'UPDATE' then new.job_no := old.job_no; end if;
  new.plate := upper(regexp_replace(coalesce(new.plate, ''), '\s+', '', 'g'));
  new.updated_at := now();
  return new;
end $$;
create or replace trigger service_jobs_before before insert or update on public.service_jobs for each row execute function public.service_jobs_before();

alter table public.service_jobs enable row level security;
create policy service_jobs_rw on public.service_jobs for all to authenticated
  using (public.att_role() in ('owner','operations','sales_advisor'))
  with check (public.att_role() in ('owner','operations','sales_advisor'));
create policy service_jobs_del on public.service_jobs as restrictive for delete to authenticated
  using (public.att_role() = 'owner');
revoke all on public.service_jobs from anon;
grant select, insert, update, delete on public.service_jobs to authenticated;
