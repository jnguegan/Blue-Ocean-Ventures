-- Blue Ocean Ventures — UAE Golden Visa for Professional Athletes (applications + private documents).
-- Run once in the Supabase SQL Editor. Safe to run again.
-- Public applications arrive only through the Edge Function bov-golden-visa (service role).
-- Staff (bov_hub_access) read and manage applications in the Knowledge Hub.
begin;

create table if not exists public.bov_gv_applications (
 id uuid primary key default gen_random_uuid(),
 reference text unique not null default ('GV-' || to_char(now(),'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,5))),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 language text not null default 'en',
 submitted_by text not null default 'athlete' check (submitted_by in ('athlete','agent','staff')),
 agent_name text, agent_email text, agent_phone text,
 full_name text not null,
 email text not null,
 phone text,
 nationality text,
 date_of_birth date,
 country_of_residence text,
 sport text not null default 'Football',
 position text,
 current_club text,
 league text,
 league_level text check (league_level is null or league_level in ('top','second','third_lower','amateur','none')),
 contract_status text check (contract_status is null or contract_status in ('professional','semi_pro','free_agent','retired','none')),
 national_team text check (national_team is null or national_team in ('senior','youth','none')),
 national_team_caps int,
 international_competitions boolean not null default false,
 competitions_detail text,
 titles_awards text,
 years_professional int,
 profile_url text,
 family_members int not null default 0,
 family_detail text,
 notes text,
 passport_path text,
 photo_path text,
 cv_path text,
 extra_paths text[] not null default '{}',
 eligibility_score int not null default 0,
 eligibility_result text not null default 'review' check (eligibility_result in ('strong','review','unlikely')),
 eligibility_reasons text[] not null default '{}',
 status text not null default 'received' check (status in ('received','eligibility_checked','sent_to_partner','pre_approval','nomination_letter','travel','medical_biometrics','visa_issued','on_hold','declined','withdrawn')),
 partner_sent_at timestamptz,
 staff_notes text,
 consent_processing boolean not null default false,
 consent_partner boolean not null default false,
 source_ip_hash text
);
create index if not exists bov_gv_applications_created_idx on public.bov_gv_applications(created_at desc);
create index if not exists bov_gv_applications_status_idx on public.bov_gv_applications(status);

create table if not exists public.bov_gv_events (
 id bigint generated always as identity primary key,
 application_id uuid not null references public.bov_gv_applications(id) on delete cascade,
 created_at timestamptz not null default now(),
 actor uuid default auth.uid(),
 kind text not null,
 detail text
);
create index if not exists bov_gv_events_app_idx on public.bov_gv_events(application_id, created_at desc);

create or replace function public.bov_gv_touch() returns trigger language plpgsql as $$
begin new.updated_at := now();
 if tg_op = 'UPDATE' and new.status is distinct from old.status then
   insert into public.bov_gv_events(application_id, kind, detail) values (new.id, 'status', old.status || ' → ' || new.status);
 end if;
 return new; end $$;
drop trigger if exists bov_gv_touch_trg on public.bov_gv_applications;
create trigger bov_gv_touch_trg before update on public.bov_gv_applications for each row execute function public.bov_gv_touch();

alter table public.bov_gv_applications enable row level security;
alter table public.bov_gv_events enable row level security;
revoke all on public.bov_gv_applications from public, anon, authenticated;
revoke all on public.bov_gv_events from public, anon, authenticated;
grant select, update on public.bov_gv_applications to authenticated;
grant select, insert on public.bov_gv_events to authenticated;
grant all on public.bov_gv_applications to service_role;
grant all on public.bov_gv_events to service_role;

drop policy if exists bov_gv_app_staff_select on public.bov_gv_applications;
create policy bov_gv_app_staff_select on public.bov_gv_applications for select to authenticated using (public.bov_hub_access());
drop policy if exists bov_gv_app_staff_update on public.bov_gv_applications;
create policy bov_gv_app_staff_update on public.bov_gv_applications for update to authenticated using (public.bov_hub_access()) with check (public.bov_hub_access());
drop policy if exists bov_gv_ev_staff_select on public.bov_gv_events;
create policy bov_gv_ev_staff_select on public.bov_gv_events for select to authenticated using (public.bov_hub_access());
drop policy if exists bov_gv_ev_staff_insert on public.bov_gv_events;
create policy bov_gv_ev_staff_insert on public.bov_gv_events for insert to authenticated with check (public.bov_hub_access());

-- Private bucket for passports, photos and sports CVs (max 10 MB, images and PDF only)
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('golden-visa', 'golden-visa', false, 10485760, array['image/jpeg','image/png','image/webp','image/heic','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists bov_gv_storage_staff_select on storage.objects;
create policy bov_gv_storage_staff_select on storage.objects for select to authenticated using (bucket_id = 'golden-visa' and public.bov_hub_access());
drop policy if exists bov_gv_storage_staff_insert on storage.objects;
create policy bov_gv_storage_staff_insert on storage.objects for insert to authenticated with check (bucket_id = 'golden-visa' and public.bov_hub_access());

commit;
select 'Golden Visa storage ready' as result;
