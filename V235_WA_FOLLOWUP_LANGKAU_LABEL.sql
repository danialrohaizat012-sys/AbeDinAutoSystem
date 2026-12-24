-- V235: Follow-up AI (auto & manual) langkau pelanggan yang ada label WhatsApp.
-- wa_followup_recent dipakai oleh kiraan manual dan trigger wa_campaign_recipients_followup_guard.
create or replace function public.wa_followup_recent(p_contact uuid, p_session text, p_campaign uuid default null::uuid)
returns text language sql stable security definer set search_path to 'public' as $function$
  select case
    when exists (select 1 from wa_contacts c where c.id = p_contact and cardinality(c.labels) > 0)
      then 'Pelanggan ada label WhatsApp'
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
$function$;
-- wa_auto_followup_candidates: tambah syarat tiada label (badan lain kekal)
do $$ declare d text := pg_get_functiondef('public.wa_auto_followup_candidates(text)'::regprocedure); begin
  if d !~ 'c\.labels' then
    if position('and c.opted_out = false' in d) = 0 then raise exception 'corak tidak dijumpai'; end if;
    execute replace(d, 'and c.opted_out = false', 'and c.opted_out = false' || chr(10) || '    and cardinality(c.labels) = 0');
  end if;
end $$;
