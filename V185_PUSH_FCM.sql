-- Abe Din Auto V185: Notifikasi push untuk app Android (Firebase Cloud Messaging).
-- Token FCM disimpan dalam push_subscriptions sebagai endpoint "fcm:<token>" (p256dh/auth = 'fcm'),
-- jadi trigger push_on_notification (V82) dan Edge Function send-push terus menghantarnya.
-- Selamat dijalankan semula.
create or replace function public.push_subscribe_fcm(p_token text, p_ua text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or not exists (select 1 from public.profiles where id = auth.uid() and coalesce(enabled,true)) then
    raise exception 'Akaun tidak aktif.';
  end if;
  if coalesce(length(p_token), 0) not between 20 and 4096 or p_token ~ '\s' then raise exception 'Token peranti tidak sah.'; end if;
  insert into public.push_subscriptions(user_id, endpoint, p256dh, auth, ua)
  values (auth.uid(), 'fcm:' || p_token, 'fcm', 'fcm', left(p_ua, 200))
  on conflict (endpoint) do update set user_id = excluded.user_id, ua = excluded.ua, created_at = now();
end $$;
revoke all on function public.push_subscribe_fcm(text, text) from public, anon;
grant execute on function public.push_subscribe_fcm(text, text) to authenticated;
