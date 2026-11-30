create table public.sewa_testimonials (
 id uuid primary key default gen_random_uuid(),
 agreement_id uuid not null unique references public.sewa_agreements(id) on delete cascade,
 display_name text not null check(char_length(display_name) between 1 and 40),
 model text not null,
 rating smallint not null check(rating between 1 and 5),
 comment text not null check(char_length(comment) between 10 and 800),
 status text not null default 'pending' check(status in ('pending','approved','hidden')),
 created_at timestamptz not null default now()
);
alter table public.sewa_testimonials enable row level security;
revoke all on public.sewa_testimonials from public, anon, authenticated;
grant select on public.sewa_testimonials to authenticated;
grant update(status) on public.sewa_testimonials to authenticated;
create policy testimonials_owner_read on public.sewa_testimonials for select to authenticated using ((select public.sewa_role())='owner');
create policy testimonials_owner_update on public.sewa_testimonials for update to authenticated using ((select public.sewa_role())='owner') with check ((select public.sewa_role())='owner');
create function public.submit_sewa_testimonial(p_ref text,p_token uuid,p_name text,p_rating integer,p_comment text,p_consent boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_model text;
begin
 if p_consent is distinct from true or p_rating is null or p_rating not between 1 and 5 or char_length(btrim(coalesce(p_name,''))) not between 1 and 40 or char_length(btrim(coalesce(p_comment,''))) not between 10 and 800 then raise exception 'Sila lengkapkan ulasan dan persetujuan.'; end if;
 select a.id,a.model into v_id,v_model from rental_tracking_private.booking_keys k join public.sewa_agreements a on a.id=k.agreement_id
 where k.token_hash=pg_catalog.sha256(pg_catalog.convert_to(p_token::text,'UTF8')) and a.ref_no=upper(btrim(p_ref)) and a.status='selesai';
 if not found then raise exception 'Ulasan hanya untuk sewaan selesai dengan kod semakan sah.'; end if;
 insert into public.sewa_testimonials(agreement_id,display_name,model,rating,comment) values(v_id,btrim(p_name),v_model,p_rating,btrim(p_comment))
 on conflict(agreement_id) do nothing;
 return found;
end $$;
revoke all on function public.submit_sewa_testimonial(text,uuid,text,integer,text,boolean) from public,anon,authenticated;
grant execute on function public.submit_sewa_testimonial(text,uuid,text,integer,text,boolean) to anon,authenticated;
create function public.get_sewa_testimonials()
returns table(display_name text,model text,rating smallint,comment text,review_date date)
language sql stable security definer set search_path='' as $$
 select t.display_name,t.model,t.rating,t.comment,(t.created_at at time zone 'Asia/Kuala_Lumpur')::date
 from public.sewa_testimonials t where t.status='approved' order by t.created_at desc limit 30
$$;
revoke all on function public.get_sewa_testimonials() from public,anon,authenticated;
grant execute on function public.get_sewa_testimonials() to anon,authenticated;