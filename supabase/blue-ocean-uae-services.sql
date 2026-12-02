-- Blue Ocean Ventures · "Invest & Set Up in the UAE" requests
-- Company formation, foundations, bank accounts and real estate. Public form → staff review →
-- documents requested from the client (uploaded in the Client Dashboard) → referral to a chosen partner.
-- Clients see their own requests (matched on their verified account email) through bov_my_uae_requests().
-- Safe to run more than once. Requires blue-ocean-partners.sql.

create table if not exists public.bov_uae_requests (
 id uuid primary key default gen_random_uuid(),
 reference text unique not null default ('UAE-' || to_char(now(),'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,5))),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 language text not null default 'en',
 user_id uuid references auth.users(id) on delete set null,
 full_name text not null,
 email text not null,
 phone text,
 nationality text,
 country_of_residence text,
 applicant_type text not null default 'individual' check (applicant_type in ('individual','company')),
 company_name text,
 services text[] not null default '{}',
 details jsonb not null default '{}'::jsonb,
 timeline text,
 source_of_funds text,
 how_heard text,
 notes text,
 summary text,
 consent_processing boolean not null default false,
 consent_partner boolean not null default false,
 status text not null default 'received' check (status in ('received','under_review','documents_requested','documents_received','sent_to_partner','in_progress','completed','on_hold','declined','withdrawn')),
 partner_id uuid references public.bov_partners(id) on delete set null,
 partner_name text,
 partner_sent_at timestamptz,
 staff_notes text,
 source_ip_hash text
);
create index if not exists bov_uae_requests_created_idx on public.bov_uae_requests(created_at desc);
create index if not exists bov_uae_requests_email_idx on public.bov_uae_requests(lower(email));

create table if not exists public.bov_uae_documents (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.bov_uae_requests(id) on delete cascade,
 created_at timestamptz not null default now(),
 label text not null,
 note text,
 status text not null default 'requested' check (status in ('requested','uploaded','accepted','rejected')),
 storage_path text,
 file_name text,
 uploaded_at timestamptz,
 review_note text
);
create index if not exists bov_uae_documents_req_idx on public.bov_uae_documents(request_id, created_at);

create table if not exists public.bov_uae_events (
 id bigint generated always as identity primary key,
 request_id uuid not null references public.bov_uae_requests(id) on delete cascade,
 created_at timestamptz not null default now(),
 actor uuid default auth.uid(),
 kind text not null,
 detail text
);
create index if not exists bov_uae_events_req_idx on public.bov_uae_events(request_id, created_at desc);

create or replace function public.bov_uae_touch() returns trigger language plpgsql as $$
begin new.updated_at := now();
 if tg_op = 'UPDATE' and new.status is distinct from old.status then
   insert into public.bov_uae_events(request_id, kind, detail) values (new.id, 'status', old.status || ' → ' || new.status);
 end if;
 return new; end $$;
drop trigger if exists bov_uae_touch_trg on public.bov_uae_requests;
create trigger bov_uae_touch_trg before update on public.bov_uae_requests for each row execute function public.bov_uae_touch();

alter table public.bov_uae_requests enable row level security;
alter table public.bov_uae_documents enable row level security;
alter table public.bov_uae_events enable row level security;
revoke all on public.bov_uae_requests from public, anon, authenticated;
revoke all on public.bov_uae_documents from public, anon, authenticated;
revoke all on public.bov_uae_events from public, anon, authenticated;
grant select, update on public.bov_uae_requests to authenticated;
grant select, insert, update, delete on public.bov_uae_documents to authenticated;
grant select, insert on public.bov_uae_events to authenticated;
grant all on public.bov_uae_requests, public.bov_uae_documents, public.bov_uae_events to service_role;

-- Staff (Knowledge Hub) only. Clients never read these tables directly.
drop policy if exists bov_uae_req_staff_select on public.bov_uae_requests;
create policy bov_uae_req_staff_select on public.bov_uae_requests for select to authenticated using (public.bov_hub_access());
drop policy if exists bov_uae_req_staff_update on public.bov_uae_requests;
create policy bov_uae_req_staff_update on public.bov_uae_requests for update to authenticated using (public.bov_hub_access()) with check (public.bov_hub_access());
drop policy if exists bov_uae_doc_staff_all on public.bov_uae_documents;
create policy bov_uae_doc_staff_all on public.bov_uae_documents for all to authenticated using (public.bov_hub_access()) with check (public.bov_hub_access());
drop policy if exists bov_uae_ev_staff_select on public.bov_uae_events;
create policy bov_uae_ev_staff_select on public.bov_uae_events for select to authenticated using (public.bov_hub_access());
drop policy if exists bov_uae_ev_staff_insert on public.bov_uae_events;
create policy bov_uae_ev_staff_insert on public.bov_uae_events for insert to authenticated with check (public.bov_hub_access());

-- Client view: own requests (verified account email) with the documents asked of them.
-- Staff notes, partner details and internal fields are never returned.
create or replace function public.bov_my_uae_requests() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', r.id, 'reference', r.reference, 'created_at', r.created_at, 'status', r.status,
    'services', r.services, 'summary', r.summary, 'language', r.language,
    'documents', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'label', d.label, 'note', d.note, 'status', d.status,
        'file_name', d.file_name, 'uploaded_at', d.uploaded_at, 'review_note', d.review_note) order by d.created_at)
      from public.bov_uae_documents d where d.request_id = r.id), '[]'::jsonb)
  ) order by r.created_at desc), '[]'::jsonb)
  from public.bov_uae_requests r
  where auth.uid() is not null
    and (r.user_id = auth.uid()
      or lower(r.email) = lower((select u.email from auth.users u where u.id = auth.uid() and u.email_confirmed_at is not null)));
$$;
revoke all on function public.bov_my_uae_requests() from public, anon;
grant execute on function public.bov_my_uae_requests() to authenticated;

-- Private bucket for client documents (uploads go through the bov-uae-services function).
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('uae-services', 'uae-services', false, 10485760, array['image/jpeg','image/png','image/webp','image/heic','application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/msword'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists bov_uae_storage_staff_select on storage.objects;
create policy bov_uae_storage_staff_select on storage.objects for select to authenticated using (bucket_id = 'uae-services' and public.bov_hub_access());

select 'UAE services ready' as result;
