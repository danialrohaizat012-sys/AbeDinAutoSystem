-- V228: Follow-up manual dan automatik tidak bertindih.
-- Setiap pelanggan paling banyak satu follow-up AI dalam tempoh gap_days (lalai 7 hari) – auto atau manual.
-- Penerima kempen Follow-up AI (mode 'ai') yang baru dapat follow-up, atau masih menunggu dalam kempen lain,
-- terus ditanda 'skipped' semasa kempen dimulakan.

create or replace function public.wa_followup_recent(p_contact uuid, p_session text, p_campaign uuid default null)
returns text language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from wa_campaign_recipients r join wa_campaigns k on k.id = r.campaign_id
                 where r.contact_id = p_contact and k.mode = 'ai' and r.status = 'sent'
                   and r.sent_at > now() - make_interval(days => coalesce(
                     (select a.gap_days from wa_auto_followup a where a.session = p_session), 7)))
      then 'Sudah dapat follow-up dalam ' || coalesce((select a.gap_days from wa_auto_followup a where a.session = p_session), 7) || ' hari lepas'
    when exists (select 1 from wa_campaign_recipients r join wa_campaigns k on k.id = r.campaign_id
                 where r.contact_id = p_contact and r.status = 'pending' and k.status in ('running', 'paused')
                   and k.id is distinct from p_campaign)
      then 'Masih menunggu dalam kempen lain'
  end;
$$;
revoke all on function public.wa_followup_recent(uuid, text, uuid) from public, anon;

create or replace function public.wa_campaign_recipients_followup_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare k record; why text;
begin
  if new.status <> 'pending' then return new; end if;
  select mode, session into k from wa_campaigns where id = new.campaign_id;
  if k.mode is distinct from 'ai' then return new; end if;
  why := wa_followup_recent(new.contact_id, k.session, new.campaign_id);
  if why is not null then new.status := 'skipped'; new.error := why; end if;
  return new;
end $$;

create or replace trigger wa_campaign_recipients_followup_guard
  before insert on public.wa_campaign_recipients
  for each row execute function public.wa_campaign_recipients_followup_guard();

-- Bilangan sasaran sebenar untuk follow-up manual (paparan owner)
create or replace function public.wa_followup_manual_count(p_session text, p_stages text[], p_days int)
returns int language plpgsql stable security definer set search_path = public as $$
begin
  if not wa_allowed() then return null; end if;
  return (select count(*) from wa_contacts c
          where c.session = p_session and c.opted_out = false and c.last_in_at is not null
            and c.stage = any (case when coalesce(cardinality(p_stages), 0) = 0 then array['baru','berminat','nego','booking'] else p_stages end)
            and c.last_msg_at < now() - make_interval(days => greatest(0, coalesce(p_days, 0)))
            and wa_followup_recent(c.id, c.session) is null);
end $$;
revoke all on function public.wa_followup_manual_count(text, text[], int) from public, anon;
grant execute on function public.wa_followup_manual_count(text, text[], int) to authenticated;
