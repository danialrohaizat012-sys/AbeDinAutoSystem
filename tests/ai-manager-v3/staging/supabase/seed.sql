-- Synthetic records only. Fixed internal IDs are not real customers or cars.
insert into public.wa_sessions values('v3-synthetic-business'),('v3-synthetic-other');
insert into public.vehicles values
 ('00000000-0000-4000-8000-000000000001','ADA-9001','Axia',2016,'available','available',true,null,now()-interval '61 days','direct',12000,15800,100,50,100,0),
 ('00000000-0000-4000-8000-000000000002','ADA-9002','Axia',2016,'available','sold',true,null,now()-interval '62 days','direct',12000,15800,100,50,100,0),
 ('00000000-0000-4000-8000-000000000003','ADA-9003','Axia',2016,'available','available',true,null,now()-interval '63 days','direct',12000,15800,100,50,100,0),
 ('00000000-0000-4000-8000-000000000004','ADA-9004','Myvi',2016,'available','available',false,null,now()-interval '20 days','direct',12000,15800,100,50,100,0),
 ('00000000-0000-4000-8000-000000000005','ADA-9005','Axia',2016,'sold','sold',true,null,now()-interval '31 days','direct',12000,15800,100,50,100,0);
insert into public.sales values
 ('00000000-0000-4000-8000-000000001003','00000000-0000-4000-8000-000000000003','reserved',null),
 ('00000000-0000-4000-8000-000000001005','00000000-0000-4000-8000-000000000005','sold',now()-interval '2 days');
insert into public.checklist_inspections values
 ('mock-001','00000000-0000-4000-8000-000000000001',750,'lulus',now()-interval '1 day'),
 ('mock-004','00000000-0000-4000-8000-000000000004',100,'draf',now()-interval '1 day');
insert into public.vehicle_cost_items values('00000000-0000-4000-8000-000000002001','00000000-0000-4000-8000-000000000001','lain','mock admin',50,current_date);
insert into public.wa_contacts values
 ('00000000-0000-4000-8000-000000003001','v3-synthetic-business','mock-1','+601100000001',false,null,now()-interval '1 day',now()-interval '1 day','berminat','panas'),
 ('00000000-0000-4000-8000-000000003002','v3-synthetic-business','mock-2','01100000002',false,null,now()-interval '1 day',now()-interval '1 day','berminat','panas'),
 ('00000000-0000-4000-8000-000000003003','v3-synthetic-other','mock-2-other','+601100000002',true,null,now()-interval '1 day',now()-interval '1 day','baru','sejuk'),
 ('00000000-0000-4000-8000-000000003004','v3-synthetic-business','mock-3','01100000003',false,null,now()-interval '1 day',now()-interval '1 day','nego','panas');
insert into public.wa_messages values('00000000-0000-4000-8000-000000004001','v3-synthetic-business','mock-3','in','STOP',now()-interval '1 day');
insert into abedin_crm.crm_leads values
 ('00000000-0000-4000-8000-000000005001',1,'Axia',16000,null,'Lead baharu','011 0000 0001',now()),
 ('00000000-0000-4000-8000-000000005002',1,'Axia',16000,null,'Lead baharu','601100000002',now()),
 ('00000000-0000-4000-8000-000000005003',1,'Axia',16000,null,'Lead baharu','601100000003',now());
-- Additional synthetic duplicate/overlap and new pending repair checks.
insert into public.vehicles values
 ('00000000-0000-4000-8000-000000000006','ADA-9006','Myvi',2016,'available','available',true,null,now()-interval '10 days','direct',12000,15800,100,50,100,0),
 ('00000000-0000-4000-8000-000000000007','ADA-9007','Myvi',2016,'available','available',true,null,now()-interval '8 days','direct',12000,15800,100,50,100,0);
insert into public.checklist_inspections values
 ('mock-006','00000000-0000-4000-8000-000000000006',750,'lulus',now()-interval '1 day'),
 ('mock-007-approved','00000000-0000-4000-8000-000000000007',750,'lulus',now()-interval '3 days'),
 ('mock-007-pending','00000000-0000-4000-8000-000000000007',1000,'hantar',now()-interval '1 day');
insert into public.vehicle_cost_items values
 ('00000000-0000-4000-8000-000000002006','00000000-0000-4000-8000-000000000006','lain','mock duplicate',50,current_date),
 ('00000000-0000-4000-8000-000000002007','00000000-0000-4000-8000-000000000006','lain','mock duplicate',50,current_date);
