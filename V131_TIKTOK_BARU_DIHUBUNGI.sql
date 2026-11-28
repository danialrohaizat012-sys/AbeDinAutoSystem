-- V131: TikTok Lead — rekod masa terakhir dihubungi (last_contact_at) untuk susunan "Baru dihubungi".
alter table public.tiktok_leads add column if not exists last_contact_at timestamptz;
create index if not exists tiktok_leads_last_contact_idx on public.tiktok_leads (last_contact_at desc nulls last);

create or replace function public.tiktok_touch_contact()
 returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if tg_table_name = 'tiktok_wa_sends' and new.status not in ('opened','sent') then return new; end if;
  update public.tiktok_leads set last_contact_at = greatest(coalesce(last_contact_at, new.created_at), new.created_at)
   where id = new.lead_id;
  return new;
end $$;

create or replace function public.tiktok_status_contact()
 returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if new.status is distinct from old.status and new.status <> 'new' then new.last_contact_at := now(); end if;
  return new;
end $$;

create trigger tiktok_wa_sends_touch_contact after insert on public.tiktok_wa_sends
  for each row execute function public.tiktok_touch_contact();
create trigger tiktok_followups_touch_contact after insert on public.tiktok_lead_followups
  for each row execute function public.tiktok_touch_contact();
create trigger tiktok_leads_status_contact before update of status on public.tiktok_leads
  for each row execute function public.tiktok_status_contact();

update public.tiktok_leads l set last_contact_at = x.t
from (select lead_id, max(created_at) t from (
        select lead_id, created_at from public.tiktok_wa_sends where status in ('opened','sent')
        union all select lead_id, created_at from public.tiktok_lead_followups) u group by lead_id) x
where x.lead_id = l.id and l.last_contact_at is null;
