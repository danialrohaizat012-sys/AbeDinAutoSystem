-- V233: Label WhatsApp ditarik & dipadankan AUTOMATIK (pg_cron setiap 30 minit + webhook label.*).
-- auto = true: sistem urus padanan sendiri; jadi false bila owner simpan padanan secara manual.
alter table public.wa_labels add column if not exists auto boolean not null default true;

-- Sync penuh satu label; chat yang BARU dapat label terus ikut peringkat label itu.
-- Chat yang sudah ada label tidak disentuh, supaya peringkat yang ditukar staff tidak ditimpa setiap sync.
create or replace function public.wa_label_replace(p_session text, p_label text, p_chats text[])
returns int language plpgsql security definer set search_path = public as $$
declare ids text[]; n int; x record;
begin
  select coalesce(array_agg(distinct c), '{}') into ids from (
    select case
      when x1 ~ '@lid$' then coalesce((select phone || '@c.us' from wa_lids where lid = regexp_replace(x1, ':\d+@', '@')), regexp_replace(x1, ':\d+@', '@'))
      when x1 ~ '^\d{8,15}(:\d+)?@(c\.us|s\.whatsapp\.net)$' then regexp_replace(x1, '^(\d+).*$', '\1') || '@c.us'
    end as c from unnest(coalesce(p_chats, '{}')) x1) q where c is not null;
  update wa_contacts set labels = array_remove(labels, p_label) where session = p_session and p_label = any(labels) and not (chat_id = any(ids));
  for x in select chat_id from wa_contacts where session = p_session and chat_id = any(ids) and not (p_label = any(labels)) loop
    perform wa_label_set(p_session, x.chat_id, p_label, true);
  end loop;
  select count(*) into n from wa_contacts where session = p_session and p_label = any(labels);
  update wa_labels set n_chats = greatest(n, cardinality(ids)), synced_at = now(), updated_at = now() where session = p_session and label_id = p_label;
  return n;
end $$;

-- Label yang belum dipadankan: guna peringkat senama, atau cipta peringkat baharu dengan nama label (nombor bisnes sahaja)
create or replace function public.wa_labels_auto(p_session text)
returns int language plpgsql security definer set search_path = public as $$
declare l record; k text; base text; i int; done text[] := '{}'; n int; total int := 0;
begin
  if exists (select 1 from wa_session_ai where session = p_session and profile = 'peribadi') then return 0; end if;
  perform pg_advisory_xact_lock(hashtext('wa_labels_auto'));
  for l in select * from wa_labels where session = p_session and auto and not enabled order by length(label_id), label_id loop
    select key into k from wa_stages where lower(trim(name)) = lower(trim(left(l.name, 40))) order by sort limit 1;
    if k is null then
      base := coalesce(nullif(trim(both '_' from left(regexp_replace(lower(l.name), '[^a-z0-9]+', '_', 'g'), 34)), ''), 'label');
      k := base; i := 1;
      while exists (select 1 from wa_stages where key = k) loop i := i + 1; k := base || '_' || i; end loop;
      insert into wa_stages (key, name, sort) values (k, trim(left(l.name, 40)), (select greatest(100, max(sort)) + 10 from wa_stages));
    end if;
    update wa_labels set enabled = true, stage = k, updated_at = now() where session = p_session and label_id = l.label_id;
    done := done || l.label_id;
  end loop;
  for l in select * from wa_labels where session = p_session and label_id = any(done) order by n_chats desc, name loop -- paling jarang menang
    update wa_contacts set stage = l.stage, sold_at = case when l.stage = 'beli' then coalesce(sold_at, now()) else sold_at end
      where session = p_session and l.label_id = any(labels) and stage is distinct from l.stage;
    get diagnostics n = row_count; total := total + n;
  end loop;
  return total;
end $$;
revoke all on function public.wa_label_replace(text,text,text[]), public.wa_labels_auto(text) from public, anon, authenticated;
grant execute on function public.wa_label_replace(text,text,text[]), public.wa_labels_auto(text) to service_role;

-- Jadual: tarik label setiap 30 minit
select cron.schedule('wa-labels-auto', '13,43 * * * *', $job$
  select net.http_post(
    url := 'https://buzpdyvvoiqgbeventwm.supabase.co/functions/v1/wa-manager?labels=' || (select hook_token from public.wa_settings where id = 1),
    headers := jsonb_build_object('content-type','application/json'),
    body := '{}'::jsonb, timeout_milliseconds := 150000)
$job$);
