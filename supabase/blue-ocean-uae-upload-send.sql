-- Blue Ocean Ventures · UAE services: clients upload documents, then click "Send".
-- New document status "ready" = uploaded by the client but not sent yet (staff are emailed once per Send).
-- Safe to run more than once. Requires blue-ocean-uae-services.sql.
alter table public.bov_uae_documents drop constraint if exists bov_uae_documents_status_check;
alter table public.bov_uae_documents add constraint bov_uae_documents_status_check
  check (status in ('requested','ready','uploaded','accepted','rejected'));
select 'Upload and send ready' as result;
