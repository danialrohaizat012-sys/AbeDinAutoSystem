-- Disposable PostgreSQL fixture only.
create role service_role nologin bypassrls;
alter table auth.users add column email_confirmed_at timestamptz default now();
alter table auth.users add column banned_until timestamptz;
