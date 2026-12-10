-- Daily read-only Meta Ads check (08:35 MYT) with owner alerts.
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'ada_ads_cron_token') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'ada_ads_cron_token');
  end if;
end $$;

create or replace function public.ada_ads_cron_ok(p_token text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from vault.decrypted_secrets
                  where name = 'ada_ads_cron_token' and decrypted_secret = p_token);
$$;
revoke all on function public.ada_ads_cron_ok(text) from public, anon, authenticated;
grant execute on function public.ada_ads_cron_ok(text) to service_role;
