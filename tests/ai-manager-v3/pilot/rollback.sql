-- Review only. Disable/delete NEW V3 endpoint and withdraw standalone route before database rollback.
-- Export only its budget ledger for audit if nonzero, then separately confirm rollback.
begin;
drop function public.ada_ai_v3_owner_reserve(uuid);
drop function public.ada_ai_v3_owner_snapshot(uuid);
drop table ada_ai_v3_private.budget;
drop function ada_ai_v3_private.model(text);
drop function ada_ai_v3_private.phone(text);
drop schema ada_ai_v3_private;
commit;
