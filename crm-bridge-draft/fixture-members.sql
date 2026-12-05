-- ONLY disposable vanilla PostgreSQL test container.
insert into abedin_crm.crm_members(user_id,display_name,role,can_edit) values
('00000000-0000-4000-8000-000000000001','CRM Test Owner','owner',true),
('00000000-0000-4000-8000-000000000002','CRM Test Advisor A','advisor',true),
('00000000-0000-4000-8000-000000000003','CRM Test Advisor B','advisor',false);
