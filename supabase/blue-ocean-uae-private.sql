-- Golden Visa (UAE) and UAE Services: restricted to Jean-Paul's own accounts only.
-- Other Knowledge Hub staff (consultants and admins alike) no longer see these applications, requests,
-- documents, partners or events. Run in Blue Ocean's Supabase SQL Editor. Safe to run again.

-- 1. Who may open them (confirmed email addresses only)
create table if not exists public.bov_uae_private_access (email text primary key);
alter table public.bov_uae_private_access enable row level security;   -- no policies: not readable from the website
insert into public.bov_uae_private_access (email) values
  ('jnguegan@gmail.com'), ('jeanpaul@globalmgm.co.uk'), ('info@blueoceanventures.co')
on conflict do nothing;

create or replace function public.bov_uae_access() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from auth.users u join public.bov_uae_private_access a on a.email = lower(u.email)
     where u.id = auth.uid() and u.email_confirmed_at is not null);
$$;
revoke all on function public.bov_uae_access() from public, anon;
grant execute on function public.bov_uae_access() to authenticated;

-- 2. Golden Visa staff rules
drop policy if exists bov_gv_app_staff_select on public.bov_gv_applications;
create policy bov_gv_app_staff_select on public.bov_gv_applications for select to authenticated using (public.bov_uae_access());
drop policy if exists bov_gv_app_staff_update on public.bov_gv_applications;
create policy bov_gv_app_staff_update on public.bov_gv_applications for update to authenticated using (public.bov_uae_access()) with check (public.bov_uae_access());
drop policy if exists bov_gv_ev_staff_select on public.bov_gv_events;
create policy bov_gv_ev_staff_select on public.bov_gv_events for select to authenticated using (public.bov_uae_access());
drop policy if exists bov_gv_ev_staff_insert on public.bov_gv_events;
create policy bov_gv_ev_staff_insert on public.bov_gv_events for insert to authenticated with check (public.bov_uae_access());
drop policy if exists bov_gv_storage_staff_select on storage.objects;
create policy bov_gv_storage_staff_select on storage.objects for select to authenticated using (bucket_id = 'golden-visa' and public.bov_uae_access());
drop policy if exists bov_gv_storage_staff_insert on storage.objects;
create policy bov_gv_storage_staff_insert on storage.objects for insert to authenticated with check (bucket_id = 'golden-visa' and public.bov_uae_access());

-- 3. UAE Services staff rules (clients' own rules on their requests and documents are unchanged)
drop policy if exists bov_uae_req_staff_select on public.bov_uae_requests;
create policy bov_uae_req_staff_select on public.bov_uae_requests for select to authenticated using (public.bov_uae_access());
drop policy if exists bov_uae_req_staff_update on public.bov_uae_requests;
create policy bov_uae_req_staff_update on public.bov_uae_requests for update to authenticated using (public.bov_uae_access()) with check (public.bov_uae_access());
drop policy if exists bov_uae_doc_staff_all on public.bov_uae_documents;
create policy bov_uae_doc_staff_all on public.bov_uae_documents for all to authenticated using (public.bov_uae_access()) with check (public.bov_uae_access());
drop policy if exists bov_uae_ev_staff_select on public.bov_uae_events;
create policy bov_uae_ev_staff_select on public.bov_uae_events for select to authenticated using (public.bov_uae_access());
drop policy if exists bov_uae_ev_staff_insert on public.bov_uae_events;
create policy bov_uae_ev_staff_insert on public.bov_uae_events for insert to authenticated with check (public.bov_uae_access());
drop policy if exists bov_uae_storage_staff_select on storage.objects;
create policy bov_uae_storage_staff_select on storage.objects for select to authenticated using (bucket_id = 'uae-services' and public.bov_uae_access());

-- 4. UAE partners (ISEZA etc.): only you see and manage them
drop policy if exists bov_partners_staff_select on public.bov_partners;
create policy bov_partners_staff_select on public.bov_partners for select to authenticated using (public.bov_uae_access());
drop policy if exists bov_partners_admin_insert on public.bov_partners;
create policy bov_partners_admin_insert on public.bov_partners for insert to authenticated with check (public.bov_uae_access());
drop policy if exists bov_partners_admin_update on public.bov_partners;
create policy bov_partners_admin_update on public.bov_partners for update to authenticated using (public.bov_uae_access()) with check (public.bov_uae_access());
drop policy if exists bov_partners_admin_delete on public.bov_partners;
create policy bov_partners_admin_delete on public.bov_partners for delete to authenticated using (public.bov_uae_access());
