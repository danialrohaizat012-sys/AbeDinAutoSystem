-- Fixed SELECT only. Run with a dedicated source read-only role, in one read-only transaction.
-- No service key, no public RPC, no source mutation. Role/connection not provisioned by this draft.
with sizes as (
 select (select count(*) from public.tiktok_leads) t,(select count(*) from public.catalogue_direct_inquiries) c,
 (select count(*) from public.agent_leads) a,(select count(*) from public.vehicles) v,
 (select count(*) from public.sales) s,(select count(*) from public.tiktok_lead_followups) f,
 (select count(*) from public.tiktok_sale_links) l
)
select case when t+c+a>5000 or v>1000 or s>5000 or f>10000 or l>5000 then jsonb_build_object('complete',false) else jsonb_build_object(
 'complete',true,
 'tiktok',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,name,phone,status,assigned_to,created_at from public.tiktok_leads) x),'[]'::jsonb),
 'catalogue',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,customer_name,customer_phone,vehicle_id,status,consent_confirmed,created_at from public.catalogue_direct_inquiries) x),'[]'::jsonb),
 'agents',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,customer_name,customer_phone,vehicle_id,status,consent_confirmed,created_at,agent_id,linked_sale_id from public.agent_leads) x),'[]'::jsonb),
 'vehicles',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,make,model,model_year,asking_price,promo_price,status,catalogue_status,withdrawn_at,is_published from public.vehicles) x),'[]'::jsonb),
 'sales',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,vehicle_id,customer_id,status,sold_at from public.sales where id in(select sale_id from public.tiktok_sale_links union select linked_sale_id from public.agent_leads where linked_sale_id is not null)) x),'[]'::jsonb),
 'customers',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select id,phone from public.customers where id in(select customer_id from public.sales where id in(select sale_id from public.tiktok_sale_links union select linked_sale_id from public.agent_leads where linked_sale_id is not null))) x),'[]'::jsonb),
 'followups',coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (select distinct on (lead_id) id,lead_id,created_at,next_followup_at from public.tiktok_lead_followups order by lead_id,created_at desc,id desc) x),'[]'::jsonb),
 'saleLinks',coalesce((select jsonb_agg(to_jsonb(x) order by x.sale_id) from (select sale_id,lead_id,confirmed_at from public.tiktok_sale_links) x),'[]'::jsonb)
 ) end as snapshot from sizes;
