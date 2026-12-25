-- One-time AbeDin pilot. Service only, no chat bodies or phone numbers stored.
create table public.wa_hybrid_window (
  id int primary key check(id=1), starts timestamptz not null, enabled boolean not null default false,
  check(starts >= '2026-12-26 00:00+08' and starts < '2026-12-27 00:00+08')
);
create table public.wa_hybrid_pilot (
  slot int primary key check(slot between 1 and 100),
  contact_id uuid unique not null,
  enrolled timestamptz not null default clock_timestamp(),
  arm text not null check(arm in ('haiku','hybrid')),
  reserve_micro int not null check(reserve_micro between 0 and 220000),
  result text not null default 'reserved',
  sonnet_in int, sonnet_out int, sonnet_micro int,
  haiku_in int, haiku_out int, haiku_calls int default 0, unknown_calls int default 0,
  sent_model text, sent_at timestamptz,
  check(sonnet_micro >= 0)
);
alter table public.wa_hybrid_pilot enable row level security;
alter table public.wa_hybrid_window enable row level security;
revoke all on public.wa_hybrid_pilot, public.wa_hybrid_window from public,anon,authenticated;
grant select,insert,update on public.wa_hybrid_pilot, public.wa_hybrid_window to service_role;
create function public.wa_hybrid_claim(p_contact uuid, p_at timestamptz)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  t timestamptz;
  n int;
  spent bigint;
  used int;
  chosen text;
  num text;
begin
  select starts into t from public.wa_hybrid_window where id=1 and enabled for update;
  if t is null or clock_timestamp()<t or clock_timestamp()>=t+interval '168 hours'
     or p_at is null or p_at<t or p_at>clock_timestamp()+interval '1 minute' then return null; end if;
  select regexp_replace(regexp_replace(c.phone,'[^0-9]','','g'),'^0','60') into num
    from public.wa_contacts c join public.wa_sessions s using(session) join public.wa_session_ai a using(session)
    where c.id=p_contact and c.session='hq' and s.status='WORKING'
      and regexp_replace(s.phone,'[^0-9]','','g') ~ '^6?011[0-9]{4}6925$'
      and a.enabled and a.profile='bisnes' and c.first_in_at>=t and c.sold_at is null
      and not coalesce(c.opted_out,false) and (c.ai_paused_until is null or c.ai_paused_until<=clock_timestamp())
      and c.stage in ('baru','lead','berminat','nego') and c.chat_id not like '%@g.us';
  if num is null or num !~ '^601[0-9]{8,9}$' or exists (
    select from public.wa_hybrid_pilot p left join public.wa_contacts c on c.id=p.contact_id
    where p.contact_id=p_contact or regexp_replace(regexp_replace(c.phone,'[^0-9]','','g'),'^0','60')=num
  ) then return null; end if;
  select count(*),count(*) filter(where arm='hybrid'),coalesce(sum(coalesce(sonnet_micro,reserve_micro)),0)
    into n,used,spent from public.wa_hybrid_pilot;
  if n>=100 or (select count(*) from public.wa_hybrid_pilot where arm='hybrid' and result in ('error','invalid','timeout','unknown_usage'))>=3 then return null; end if;
  -- Randomized pairs keep both arms close in time and number.
  if n%2=0 then chosen:=case when random()<0.5 then 'hybrid' else 'haiku' end;
  else select case when arm='hybrid' then 'haiku' else 'hybrid' end into chosen from public.wa_hybrid_pilot where slot=n; end if;
  if chosen='hybrid' and (used>=50 or spent+220000>5000000) then return null; end if;
  insert into public.wa_hybrid_pilot(slot,contact_id,arm,reserve_micro)
   values(n+1,p_contact,chosen,case when chosen='hybrid' then 220000 else 0 end);
  return jsonb_build_object('slot',n+1,'arm',chosen,'until',t+interval '168 hours');
end $$;
revoke execute on function public.wa_hybrid_claim(uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.wa_hybrid_claim(uuid,timestamptz) to service_role;
create function public.wa_hybrid_report()
returns jsonb language sql stable security invoker set search_path='' as $$
with cohort as (
 select p.*,regexp_replace(regexp_replace(c.phone,'[^0-9]','','g'),'^0','60') as phone,c.stage,
 c.sold_at as crm_sold, c.session,c.chat_id
 from public.wa_hybrid_pilot p left join public.wa_contacts c on c.id=p.contact_id
), deals as (
 select regexp_replace(regexp_replace(c.phone,'[^0-9]','','g'),'^0','60') as phone, s.sold_at
 from public.sales s join public.customers c on c.id=s.customer_id
 where s.status='sold' and s.sold_at >= (select starts from public.wa_hybrid_window where id=1) and s.sold_at<=now()
), outcomes as (
 select c.*, (select min(d.sold_at) from deals d where d.phone=c.phone and d.sold_at>=c.enrolled) as sale,
 exists(select from public.wa_messages m where m.session=c.session and m.chat_id=c.chat_id
   and m.direction='in' and m.created_at>c.sent_at and m.created_at<c.sent_at+interval '24 hours') as replied
 from cohort c
), arms as (
 select arm,count(*) as assigned,count(sent_at) as sent,count(*) filter(where sent_model='sonnet') as sonnet_sent,
 count(*) filter(where result='draft') as sonnet_drafts,
 count(*) filter(where result in ('invalid','error','timeout','unknown_usage')) as sonnet_failures,
 count(*) filter(where arm='hybrid' and sonnet_micro is null) as sonnet_unpriced,
 round(coalesce(sum(sonnet_micro),0)/1e6,6) as sonnet_usd,
 round(sum(coalesce(sonnet_micro,reserve_micro))/1e6,6) as sonnet_with_reserves_usd,
 coalesce(sum(haiku_calls),0) as haiku_calls,
 coalesce(sum(unknown_calls),0) as haiku_unpriced,
 round(coalesce(sum(haiku_in*0.1+haiku_out*0.5),0)/1e6,6) as haiku_usd,
 count(*) filter(where result='reserved') as pending,
 count(*) filter(where phone is null) as unmatched_contacts,
 count(*) filter(where replied) as replied_24h,
 count(*) filter(where stage='booking') as booking_now,
 count(*) filter(where crm_sold>=enrolled) as crm_sold_since,
 count(*) filter(where enrolled<=now()-interval '7 days') as mature_7d,
 count(*) filter(where sale<enrolled+interval '7 days' and enrolled<=now()-interval '7 days') as sold_mature_7d,
 count(*) filter(where enrolled<=now()-interval '30 days') as mature_30d,
 count(*) filter(where sale<enrolled+interval '30 days' and enrolled<=now()-interval '30 days') as sold_mature_30d,
 count(*) filter(where sale<enrolled+interval '30 days') as sold_to_date_30d
 from outcomes group by arm
)
select jsonb_build_object('starts',starts,'ends',starts+interval '168 hours',
 'within_window',enabled and now()>=starts and now()<starts+interval '168 hours',
 'groups',coalesce((select jsonb_agg(to_jsonb(a) order by arm) from arms a),'[]'::jsonb))
 from public.wa_hybrid_window where id=1
$$;
revoke execute on function public.wa_hybrid_report() from public,anon,authenticated;
grant execute on function public.wa_hybrid_report() to service_role;
