begin;
insert into abedin_crm_private.crm_dashboard_owner_links(main_user_id,crm_user_id,enabled) values ('11111111-1111-4111-8111-111111111111','00000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
insert into abedin_crm.crm_leads(name,phone,source) select 'Page fixture '||n,'+60110000'||lpad(n::text,3,'0'),'TikTok' from generate_series(1,121) n;
reset role;
set local role service_role;
do $$ declare u uuid:='11111111-1111-4111-8111-111111111111';a jsonb;b jsonb;c jsonb;
begin
 a:=abedin_crm.owner_sync_browse_v4(u,'',null);
 b:=abedin_crm.owner_sync_browse_v4(u,'',(a->>'next_cursor')::uuid);
 c:=abedin_crm.owner_sync_browse_v4(u,'',(b->>'next_cursor')::uuid);
 if (a->>'total')::int<>121 or jsonb_array_length(a->'leads')<>50 or jsonb_array_length(b->'leads')<>50 or jsonb_array_length(c->'leads')<>21 or c->>'next_cursor' is not null then raise exception 'Paging failed';end if;
 if (select count(distinct x->>'id') from jsonb_array_elements((a->'leads')||(b->'leads')||(c->'leads')) x)<>121 then raise exception 'Duplicate or missing page';end if;
 raise notice 'PASS V4 121 leads returned over 3 distinct pages';
end $$;
reset role;
rollback;
