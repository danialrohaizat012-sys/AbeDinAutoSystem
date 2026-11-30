-- V136: Staff (owner, operations, sales advisor) boleh menambah dokumen sokongan pada permohonan dari dashboard.
-- Memadam dokumen kekal untuk owner sahaja (polisi V133 permohonan_docs_owner_delete).
drop policy if exists permohonan_docs_staff_insert on storage.objects;
create policy permohonan_docs_staff_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'permohonan-docs' and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.enabled is true
        and p.role in ('owner','operations','sales_advisor')
    )
  );
