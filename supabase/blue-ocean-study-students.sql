-- Blue Ocean Ventures · Study in Austria: student profiles, documents, matching and reports.
-- Students fill in their profile and upload documents in the Client Dashboard, see a free preview
-- (counts only), request the €100 report ("payment to be arranged"); staff mark it paid and release
-- the report, which is stored as a snapshot the student can read. Safe to run more than once.
-- Requires blue-ocean-study-austria.sql.

create table if not exists public.bov_at_students (
 id uuid primary key default gen_random_uuid(),
 reference text unique not null default ('STU-' || to_char(now(),'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,5))),
 user_id uuid unique not null references auth.users(id) on delete cascade,
 email text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 language text not null default 'en',
 full_name text, phone text, nationality text, date_of_birth date,
 certificate_country text,              -- ISO code of the country that issued the school certificate
 certificate_type text,                 -- attestat | lyceum | college | ib | other
 school_years int,                      -- 10, 11 or 12
 certificate_year int,
 grade_average text,
 national_exam text,                    -- EGE / UNT / NMT … results as written
 uni_years numeric not null default 0,  -- completed years of university study
 uni_field text,
 degree_level text not null default 'none' check (degree_level in ('none','bachelor','master','doctorate')),
 degree_field text,
 german_level text not null default 'none' check (german_level in ('none','A1','A2','B1','B2','C1','C2')),
 english_level text not null default 'none' check (english_level in ('none','A1','A2','B1','B2','C1','C2')),
 language_certificates text,
 prep_ok boolean not null default true, -- willing to attend the University Preparation Programme
 target_level text check (target_level in ('bachelor','master','phd')),
 target_fields text[] not null default '{}',
 preferred_cities text[] not null default '{}',
 start_semester text,
 interests text,
 notes text,
 status text not null default 'draft' check (status in ('draft','submitted','payment_pending','paid','released','closed')),
 requested_at timestamptz, paid_at timestamptz, released_at timestamptz,
 report jsonb
);

-- Private staff notes (never visible to the student).
create table if not exists public.bov_at_student_staff (
 student_id uuid primary key references public.bov_at_students(id) on delete cascade,
 staff_notes text,
 payment_note text,
 updated_at timestamptz not null default now()
);

create table if not exists public.bov_at_student_docs (
 id uuid primary key default gen_random_uuid(),
 student_id uuid not null references public.bov_at_students(id) on delete cascade,
 user_id uuid not null default auth.uid(),
 kind text not null check (kind in ('certificate','transcript','national_exam','degree','degree_transcript','cv','language_certificate','passport','other')),
 file_name text, storage_path text not null,
 created_at timestamptz not null default now()
);
create index if not exists bov_at_student_docs_idx on public.bov_at_student_docs(student_id);

-- Students may only change their own profile fields and move draft → submitted → payment_pending.
create or replace function public.bov_at_students_guard() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if coalesce(public.bov_hub_access(), false) then return new; end if;
  new.id := old.id; new.reference := old.reference; new.user_id := old.user_id; new.created_at := old.created_at;
  new.paid_at := old.paid_at; new.released_at := old.released_at; new.report := old.report;
  if old.status in ('paid','released','closed') then new.status := old.status;
  elsif new.status not in ('draft','submitted','payment_pending') then new.status := old.status; end if;
  if new.status = 'payment_pending' and old.status <> 'payment_pending' then new.requested_at := now(); else new.requested_at := old.requested_at; end if;
  return new;
end $$;
drop trigger if exists bov_at_students_guard_trg on public.bov_at_students;
create trigger bov_at_students_guard_trg before update on public.bov_at_students for each row execute function public.bov_at_students_guard();

alter table public.bov_at_students enable row level security;
alter table public.bov_at_student_docs enable row level security;
alter table public.bov_at_student_staff enable row level security;
revoke all on public.bov_at_student_staff from public, anon, authenticated;
grant select, insert, update on public.bov_at_student_staff to authenticated;
grant all on public.bov_at_student_staff to service_role;
drop policy if exists bov_at_staff_notes on public.bov_at_student_staff;
create policy bov_at_staff_notes on public.bov_at_student_staff for all to authenticated using (public.bov_hub_access()) with check (public.bov_hub_access());
revoke all on public.bov_at_students, public.bov_at_student_docs from public, anon, authenticated;
grant select, insert, update on public.bov_at_students to authenticated;
grant select, insert, delete on public.bov_at_student_docs to authenticated;
grant all on public.bov_at_students, public.bov_at_student_docs to service_role;

drop policy if exists bov_at_stu_own_select on public.bov_at_students;
create policy bov_at_stu_own_select on public.bov_at_students for select to authenticated using (user_id = auth.uid() or public.bov_hub_access());
drop policy if exists bov_at_stu_own_insert on public.bov_at_students;
create policy bov_at_stu_own_insert on public.bov_at_students for insert to authenticated with check (user_id = auth.uid() and status in ('draft','submitted') and report is null and paid_at is null);
drop policy if exists bov_at_stu_own_update on public.bov_at_students;
create policy bov_at_stu_own_update on public.bov_at_students for update to authenticated using (user_id = auth.uid() or public.bov_hub_access()) with check (user_id = auth.uid() or public.bov_hub_access());
drop policy if exists bov_at_doc_own_select on public.bov_at_student_docs;
create policy bov_at_doc_own_select on public.bov_at_student_docs for select to authenticated using (user_id = auth.uid() or public.bov_hub_access());
drop policy if exists bov_at_doc_own_insert on public.bov_at_student_docs;
create policy bov_at_doc_own_insert on public.bov_at_student_docs for insert to authenticated with check (user_id = auth.uid() and exists (select 1 from public.bov_at_students s where s.id = student_id and s.user_id = auth.uid()));
drop policy if exists bov_at_doc_own_delete on public.bov_at_student_docs;
create policy bov_at_doc_own_delete on public.bov_at_student_docs for delete to authenticated using (user_id = auth.uid());

-- Private bucket: each student uploads into a folder named after their user id.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('study-austria', 'study-austria', false, 10485760, array['image/jpeg','image/png','image/webp','image/heic','application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/msword'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists bov_at_storage_own_insert on storage.objects;
create policy bov_at_storage_own_insert on storage.objects for insert to authenticated with check (bucket_id = 'study-austria' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists bov_at_storage_own_select on storage.objects;
create policy bov_at_storage_own_select on storage.objects for select to authenticated using (bucket_id = 'study-austria' and ((storage.foldername(name))[1] = auth.uid()::text or public.bov_hub_access()));
drop policy if exists bov_at_storage_own_delete on storage.objects;
create policy bov_at_storage_own_delete on storage.objects for delete to authenticated using (bucket_id = 'study-austria' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- grades (entered by the student from the transcript, checked by staff) ----------
alter table public.bov_at_students add column if not exists grades jsonb not null default '{}'::jsonb;   -- {"math":5,"physics":4,…}; missing = not studied
alter table public.bov_at_students add column if not exists grade_scale int not null default 5;          -- 5, 10, 12 or 100
alter table public.bov_at_students add column if not exists grades_verified boolean not null default false;

-- ---------- matching ----------
create or replace function public.bov_at_lang_rank(l text) returns int language sql immutable as $$
  select case l when 'A1' then 1 when 'A2' then 2 when 'B1' then 3 when 'B2' then 4 when 'C1' then 5 when 'C2' then 6 else 0 end $$;

drop function if exists public.bov_at_field_subjects(text);
-- Subjects a programme field expects in the final school years; "a|b" = either subject.
create or replace function public.bov_at_field_subjects(f text) returns text[] language sql immutable as $$
  select case f
    when 'Engineering Sciences' then array['math', 'physics|informatics']
    when 'Natural Sciences' then array['math', 'physics|chemistry|biology']
    when 'Medicine/Healthcare' then array['biology', 'chemistry']
    when 'Social and Economic Sciences' then array['math', 'native_language|foreign_language']
    when 'Law' then array['native_language', 'history']
    when 'Humanities' then array['native_language|foreign_language', 'history|geography']
    when 'Theological Studies' then array['native_language|history']
    else array[]::text[] end $$;
-- Groups the student has not studied (no grade entered), named by their first subject.
create or replace function public.bov_at_missing(g jsonb, f text) returns text[] language sql immutable as $$
  select coalesce(array_agg(split_part(grp, '|', 1)), '{}') from unnest(public.bov_at_field_subjects(f)) grp
  where not exists (select 1 from unnest(string_to_array(grp, '|')) t where coalesce(g->>t, '') ~ '^[0-9]+(\.[0-9]+)?$' and (g->>t)::numeric > 0) $$;
-- Key subjects studied with a grade below 70 % of the scale.
create or replace function public.bov_at_weak(g jsonb, f text, sc numeric) returns text[] language sql immutable as $$
  select coalesce(array_agg(t || ' ' || (g->>t) || '/' || sc), '{}') from unnest(public.bov_at_field_subjects(f)) grp, unnest(string_to_array(grp, '|')) t
  where coalesce(g->>t, '') ~ '^[0-9]+(\.[0-9]+)?$' and (g->>t)::numeric > 0 and (g->>t)::numeric / sc < 0.7 $$;

drop function if exists public.bov_at_match(uuid);
-- Programmes for a student with a result per programme. Staff: any student; students: their own.
create or replace function public.bov_at_match(p_student uuid)
returns table(programme_id uuid, title text, programme text, level text, degree text, field_group text, institution text, institution_type text,
              location text, languages text[], language_group text, entrance_exam text, student_info_url text, curriculum_url text,
              tier text, notes text[])
language plpgsql stable security definer set search_path = public as $$
declare s public.bov_at_students; r public.bov_at_country_rules; de int; en int; cis boolean; base int; sc numeric; avg_pct numeric;
begin
  select * into s from public.bov_at_students where id = p_student;
  if s.id is null then return; end if;
  if not (coalesce(public.bov_hub_access(), false) or s.user_id = auth.uid()) then raise exception 'not allowed'; end if;
  select * into r from public.bov_at_country_rules where country_code = upper(coalesce(s.certificate_country,''));
  de := public.bov_at_lang_rank(s.german_level); en := public.bov_at_lang_rank(s.english_level);
  cis := r.country_code is not null;
  base := case when s.target_level <> 'bachelor' then 0
               when s.uni_years >= coalesce(r.study_years_waiver, 1) then 0
               when coalesce(s.school_years, 11) >= 12 then 0
               when coalesce(s.school_years, 11) <= 10 then coalesce(r.supplementary_exams_10y, 4)
               else coalesce(r.supplementary_exams_11y, case when cis then 2 else 0 end) end;
  sc := greatest(coalesce(s.grade_scale, 5), 1);
  select avg((v)::numeric / sc) into avg_pct from jsonb_each_text(s.grades) g(k, v) where v ~ '^[0-9]+(\.[0-9]+)?$' and (v)::numeric > 0;
  return query
  with p as (
    select a.* from public.bov_at_programmes a
    where a.active
      and (case s.target_level when 'bachelor' then a.level in ('bachelor','diploma') when 'master' then a.level = 'master' when 'phd' then a.level = 'phd' else false end)
      and (cardinality(s.target_fields) = 0 or a.field_group = any(s.target_fields))
      and (case s.target_level when 'master' then s.degree_level in ('bachelor','master','doctorate') when 'phd' then s.degree_level in ('master','doctorate') else true end)
      and (case a.language_group when 'english' then en >= 4 when 'mixed' then en >= 4 or de >= 5 or s.prep_ok when 'german' then de >= 5 or s.prep_ok else false end)
      and not (coalesce(a.programme, a.title) ~* '(^|\s)(human|zahn)medizin$')
  ), q as (
    select p.*,
      case when s.target_level = 'bachelor' then public.bov_at_missing(s.grades, p.field_group) else '{}'::text[] end as missing,
      case when s.target_level = 'bachelor' then public.bov_at_weak(s.grades, p.field_group, sc) else '{}'::text[] end as weak
    from p
  )
  select q.id, q.title, q.programme, q.level, q.degree, q.field_group, q.institution, q.institution_type, q.location, q.languages, q.language_group,
         q.entrance_exam, q.student_info_url, q.curriculum_url,
         case
           when base + cardinality(q.missing) > 4 then 'not_possible'
           when q.entrance_exam is not null and (cardinality(q.weak) > 0 or coalesce(avg_pct, 1) < 0.7) then 'unlikely'
           when q.entrance_exam is null and base = 0 and cardinality(q.missing) = 0 and cardinality(q.weak) = 0
                and (s.target_level <> 'bachelor' or cis)
                and (q.language_group = 'english' or (q.language_group = 'mixed' and en >= 4) or de >= 5) then 'strong'
           else 'conditional' end,
         array_remove(array[
           case when base > 0 then base || ' supplementary exam(s) required for certificates from your country (University Preparation Programme)' end,
           case when cardinality(q.missing) > 0 then 'Subject not in your certificate: ' || array_to_string(q.missing, ', ') || ' → +' || cardinality(q.missing) || ' supplementary exam(s)' end,
           case when base + cardinality(q.missing) > 4 then 'More than 4 supplementary exams would be needed — not possible under Austrian law' end,
           case when s.target_level = 'bachelor' and not cis then 'The university checks your school-leaving certificate individually' end,
           case when q.language_group in ('german','mixed') and de < 2 and not (q.language_group = 'mixed' and en >= 4) then 'First reach German level A2 (language course) to join the University Preparation Programme' end,
           case when q.language_group in ('german','mixed') and de < 5 and not (q.language_group = 'mixed' and en >= 4) then 'German exam (EPD) in the University Preparation Programme, up to 4 semesters' end,
           case when cardinality(q.weak) > 0 then 'Weak grade in a key subject: ' || array_to_string(q.weak, ', ') end,
           case when q.entrance_exam is not null then q.entrance_exam end,
           case when s.target_level in ('master','phd') then 'The university checks that your previous degree is in a relevant field' end
         ], null)
  from q
  order by case when q.location = any(s.preferred_cities) then 0 else 1 end, q.field_group, q.title;
end $$;
revoke all on function public.bov_at_match(uuid) from public, anon;
grant execute on function public.bov_at_match(uuid) to authenticated;

-- Free preview: only after the certificate (and transcript) are uploaded and grades entered. Counts only.
create or replace function public.bov_at_my_preview() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare st public.bov_at_students; out jsonb;
begin
  select * into st from public.bov_at_students where user_id = auth.uid();
  if st.id is null then return jsonb_build_object('needs', 'profile'); end if;
  if not exists (select 1 from public.bov_at_student_docs d where d.student_id = st.id and d.kind in ('certificate','degree')) then return jsonb_build_object('needs', 'certificate'); end if;
  if st.target_level = 'bachelor' and not exists (select 1 from public.bov_at_student_docs d where d.student_id = st.id and d.kind = 'transcript') then return jsonb_build_object('needs', 'transcript'); end if;
  if st.target_level = 'bachelor' and (select count(*) from jsonb_each(st.grades)) < 3 then return jsonb_build_object('needs', 'grades'); end if;
  with m as (select * from public.bov_at_match(st.id))
  select jsonb_build_object(
    'total', count(*) filter (where tier <> 'not_possible'),
    'institutions', count(distinct institution) filter (where tier <> 'not_possible'),
    'strong', count(*) filter (where tier = 'strong'),
    'conditional', count(*) filter (where tier = 'conditional'),
    'unlikely', count(*) filter (where tier = 'unlikely'),
    'not_possible', count(*) filter (where tier = 'not_possible'),
    'by_field', coalesce((select jsonb_object_agg(f, n) from (select field_group f, count(*) n from m where tier <> 'not_possible' group by 1) x), '{}'::jsonb),
    'by_city', coalesce((select jsonb_object_agg(c, n) from (select location c, count(*) n from m where tier <> 'not_possible' group by 1) y), '{}'::jsonb))
  into out from m;
  return out;
end $$;
revoke all on function public.bov_at_my_preview() from public, anon;
grant execute on function public.bov_at_my_preview() to authenticated;

-- Staff: freeze the matches into the student's report and release it (programmes that are not possible are left out).
create or replace function public.bov_at_release_report(p_student uuid, p_note text default null, p_exclude uuid[] default '{}') returns jsonb
language plpgsql security definer set search_path = public as $$
declare s public.bov_at_students; r public.bov_at_country_rules; rep jsonb;
begin
  if not coalesce(public.bov_hub_access(), false) then raise exception 'Staff only'; end if;
  select * into s from public.bov_at_students where id = p_student;
  if s.id is null then raise exception 'Student not found'; end if;
  select * into r from public.bov_at_country_rules where country_code = upper(coalesce(s.certificate_country,''));
  select jsonb_build_object(
    'generated_at', now(), 'reference', s.reference, 'note', p_note, 'target_level', s.target_level,
    'country_rule', case when r.country_code is null then null else jsonb_build_object('country', r.country, 'certificate', r.certificate_names, 'national_exam', r.entrance_test, 'legalisation', r.legalisation, 'summary', r.rule_summary) end,
    'programmes', coalesce(jsonb_agg(jsonb_build_object('title', m.title, 'programme', m.programme, 'level', m.level, 'degree', m.degree, 'field', m.field_group,
        'institution', m.institution, 'institution_type', m.institution_type, 'location', m.location, 'languages', m.languages, 'entrance', m.entrance_exam,
        'apply_url', m.student_info_url, 'curriculum_url', m.curriculum_url, 'tier', m.tier, 'notes', m.notes)
        order by case m.tier when 'strong' then 1 when 'conditional' then 2 else 3 end, m.field_group, m.title), '[]'::jsonb))
  into rep from public.bov_at_match(p_student) m where m.tier <> 'not_possible' and not (m.programme_id = any(p_exclude));
  update public.bov_at_students set report = rep, status = 'released', released_at = now(), paid_at = coalesce(paid_at, now()) where id = p_student;
  return jsonb_build_object('programmes', jsonb_array_length(rep->'programmes'));
end $$;
revoke all on function public.bov_at_release_report(uuid, text, uuid[]) from public, anon;
grant execute on function public.bov_at_release_report(uuid, text, uuid[]) to authenticated;

select 'Study students ready' as result;
