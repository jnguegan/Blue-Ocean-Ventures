-- Blue Ocean Ventures · Study in Austria (Knowledge Hub first)
-- All Austrian degree programmes (collected from the ministry database studienwahl.at by the
-- bov-study-austria function), the country rules for school certificates, and the crawl queue.
-- Staff read everything; only the service role writes programmes and the queue.
-- Public aggregate counts (no institution names) come from bov_at_public_stats() for the landing page.
-- Safe to run more than once.

create table if not exists public.bov_at_programmes (
 id uuid primary key default gen_random_uuid(),
 source_url text not null,
 source_id text unique not null,      -- last URL segment, e.g. 319-english-and-american-studies-e-2-3-wien
 title text not null,
 programme text,
 level text,                 -- bachelor | master | phd | diploma | teacher_bachelor | teacher_master | other
 level_label text,           -- as published ("Bachelor's programme", …)
 degree text,                -- academic degree (BA, BSc, MSc …)
 field_group text,           -- e.g. Humanities, Engineering Sciences
 field_sub text,             -- e.g. Languages and Philological Cultural Studies
 institution text,
 institution_type text,      -- Universität | Fachhochschule | Privatuniversität | Privathochschule | Pädagogische Hochschule
 location text,
 duration_semesters int,
 ects int,
 languages text[] not null default '{}',
 language_group text,        -- german | english | mixed | other
 entrance_exam text,         -- as published, null when none
 supplementary_exams text,
 costs text,
 student_info_url text,
 curriculum_url text,
 summary text,
 raw jsonb not null default '{}'::jsonb,
 first_seen timestamptz not null default now(),
 last_seen timestamptz not null default now(),
 active boolean not null default true
);
create index if not exists bov_at_prog_level_idx on public.bov_at_programmes(level);
create index if not exists bov_at_prog_field_idx on public.bov_at_programmes(field_group);
create index if not exists bov_at_prog_inst_idx on public.bov_at_programmes(institution);

create table if not exists public.bov_at_crawl (
 url text primary key,
 kind text not null default 'list' check (kind in ('list','detail')),
 status text not null default 'todo' check (status in ('todo','done','error','skipped')),
 tries int not null default 0,
 last_error text,
 updated_at timestamptz not null default now()
);
create index if not exists bov_at_crawl_todo_idx on public.bov_at_crawl(status, kind);

-- Admission rules by country of the school certificate (Bachelor's level). Staff can edit.
create table if not exists public.bov_at_country_rules (
 country_code text primary key,      -- ISO 3166-1 alpha-2
 country text not null,
 certificate_names text,             -- local names of the school-leaving certificate
 entrance_test text,                 -- national exam to include (EGE, UNT, NMT …)
 school_years_note text,
 supplementary_exams_11y int,        -- supplementary exams expected after 11 school years
 supplementary_exams_10y int,
 study_years_waiver numeric,         -- years of university study that remove them
 legalisation text,                  -- apostille | full diplomatic | none
 rule_summary text,
 source_title text,
 source_url text,
 source_date text,
 updated_at timestamptz not null default now()
);

alter table public.bov_at_programmes enable row level security;
alter table public.bov_at_crawl enable row level security;
alter table public.bov_at_country_rules enable row level security;
revoke all on public.bov_at_programmes, public.bov_at_crawl, public.bov_at_country_rules from public, anon, authenticated;
grant select on public.bov_at_programmes, public.bov_at_crawl to authenticated;
grant select, insert, update, delete on public.bov_at_country_rules to authenticated;
grant all on public.bov_at_programmes, public.bov_at_crawl, public.bov_at_country_rules to service_role;

drop policy if exists bov_at_prog_staff on public.bov_at_programmes;
create policy bov_at_prog_staff on public.bov_at_programmes for select to authenticated using (public.bov_hub_access());
drop policy if exists bov_at_crawl_staff on public.bov_at_crawl;
create policy bov_at_crawl_staff on public.bov_at_crawl for select to authenticated using (public.bov_hub_access());
drop policy if exists bov_at_rules_staff_read on public.bov_at_country_rules;
create policy bov_at_rules_staff_read on public.bov_at_country_rules for select to authenticated using (public.bov_hub_access());
drop policy if exists bov_at_rules_admin_write on public.bov_at_country_rules;
create policy bov_at_rules_admin_write on public.bov_at_country_rules for all to authenticated using (public.bov_hub_admin()) with check (public.bov_hub_admin());

-- Public landing-page figures: counts only, never institution names or links.
create or replace function public.bov_at_public_stats() returns jsonb
language sql stable security definer set search_path = public as $$
  with p as (select * from public.bov_at_programmes where active and coalesce(level,'other') <> 'continuing')
  select jsonb_build_object(
    'total', (select count(*) from p),
    'institutions', (select count(distinct institution) from p),
    'english', (select count(*) from p where language_group in ('english','mixed')),
    'by_level', coalesce((select jsonb_object_agg(level, n) from (select coalesce(level,'other') level, count(*) n from p group by 1) x), '{}'::jsonb),
    'by_field', coalesce((select jsonb_object_agg(field_group, n) from (select coalesce(field_group,'Other') field_group, count(*) n from p group by 1) x), '{}'::jsonb),
    'by_language', coalesce((select jsonb_object_agg(language_group, n) from (select coalesce(language_group,'other') language_group, count(*) n from p group by 1) x), '{}'::jsonb),
    'by_type', coalesce((select jsonb_object_agg(institution_type, n) from (select coalesce(institution_type,'Other') institution_type, count(*) n from p group by 1) x), '{}'::jsonb),
    'field_level', coalesce((select jsonb_agg(jsonb_build_object('field', field_group, 'level', level, 'n', n)) from (select coalesce(field_group,'Other') field_group, coalesce(level,'other') level, count(*) n from p group by 1,2) x), '[]'::jsonb),
    'updated', (select max(last_seen) from p)
  );
$$;
revoke all on function public.bov_at_public_stats() from public;
grant execute on function public.bov_at_public_stats() to anon, authenticated;

-- Country rules: Austrian ministry recommendation (Russian Federation, applied to other CIS states), Oct 2025.
insert into public.bov_at_country_rules(country_code, country, certificate_names, entrance_test, school_years_note, supplementary_exams_11y, supplementary_exams_10y, study_years_waiver, legalisation, rule_summary, source_title, source_url, source_date) values
 ('RU','Russia','Аттестат о среднем общем образовании (attestat; since 1 Sept 2013)','EGE (ЕГЭ) results','11 years of school',2,4,1,'apostille','After 11 years of school: 2 supplementary exams; after 10 years: 4. Not required after 1–2 years of recognised university study (any subject). Each university decides.','Zulassungsempfehlung Russische Föderation (BMFWF / ENIC NARIC Austria)','https://oead.at/fileadmin/Dokumente/oead.at/OeAD_Hauptmenueseiten/Studieren_Forschen_Lehren/ENIC_NARIC_PDFs/Russische_Foederation_Zulassung.pdf','October 2025'),
 ('KZ','Kazakhstan','Жалпы орта бiлiм туралы аттестат / Аттестат об общем среднем образовании','UNT / ENT (ЕНТ) results','11 years of school (NIS Grade 12 certificate also exists)',2,4,1,'apostille','Treated like Russia (CIS recommendation): 2 supplementary exams after 11 years of school, none after 1–2 years of university study. Each university decides.','Zulassungsempfehlung Russische Föderation, point 6 (other CIS states)','https://oead.at/fileadmin/Dokumente/oead.at/OeAD_Hauptmenueseiten/Studieren_Forschen_Lehren/ENIC_NARIC_PDFs/Russische_Foederation_Zulassung.pdf','October 2025'),
 ('UZ','Uzbekistan','Umumiy oʻrta taʼlim toʻgʻrisida shahodatnoma / attestat; Akademik litsey diplomi; Kasb-hunar kolleji diplomi',null,'11 years of school (or lyceum / college)',2,4,1,'full diplomatic legalisation','Treated like Russia (CIS recommendation): 2 supplementary exams after 11 years of school, none after 1–2 years of university study. Each university decides.','Zulassungsempfehlung Russische Föderation, point 6 (other CIS states)','https://oead.at/fileadmin/Dokumente/oead.at/OeAD_Hauptmenueseiten/Studieren_Forschen_Lehren/ENIC_NARIC_PDFs/Russische_Foederation_Zulassung.pdf','October 2025'),
 ('KG','Kyrgyzstan','Аттестат о среднем общем образовании','ORT (ОРТ) results','11 years of school',2,4,1,'apostille','Treated like Russia (CIS recommendation). Each university decides.','Zulassungsempfehlung Russische Föderation, point 6 (other CIS states)','https://oead.at/fileadmin/Dokumente/oead.at/OeAD_Hauptmenueseiten/Studieren_Forschen_Lehren/ENIC_NARIC_PDFs/Russische_Foederation_Zulassung.pdf','October 2025'),
 ('TJ','Tajikistan','Шаҳодатнома (certificate of general secondary education)','National Testing Centre results','11 years of school',2,4,1,'check with the university','Treated like Russia (CIS recommendation). Each university decides.','Zulassungsempfehlung Russische Föderation, point 6 (other CIS states)','https://oead.at/fileadmin/Dokumente/oead.at/OeAD_Hauptmenueseiten/Studieren_Forschen_Lehren/ENIC_NARIC_PDFs/Russische_Foederation_Zulassung.pdf','October 2025'),
 ('BY','Belarus','Аттестат об общем среднем образовании','Centralised exam (ЦЭ/ЦТ) results','11 years of school',2,4,1,'apostille','Treated like Russia (CIS recommendation). Each university decides.','Zulassungsempfehlung Russische Föderation, point 6 (other CIS states)','https://oead.at/fileadmin/Dokumente/oead.at/OeAD_Hauptmenueseiten/Studieren_Forschen_Lehren/ENIC_NARIC_PDFs/Russische_Foederation_Zulassung.pdf','October 2025'),
 ('AM','Armenia','Միջնակարգ կրթության ատեստատ (General (full) secondary education certificate)','University entrance exam results','12 years of school',null,null,null,'apostille','Armenian certificate recognised for access under the Austria–Armenia memorandum; individual check by the university.','Österreich – Armenien: Anerkennung (ENIC NARIC Austria)','https://oead.at/fileadmin/Dokumente/oead.at/OeAD_Hauptmenueseiten/Studieren_Forschen_Lehren/ENIC_NARIC_PDFs/Armenien__Anerkennung_Okt_2025.pdf','October 2025'),
 ('AZ','Azerbaijan','Ümumi orta təhsil haqqında attestat','State Examination Centre (DİM) results','11 years of school',2,4,1,'apostille','Treated like Russia (CIS recommendation). Each university decides.','Zulassungsempfehlung Russische Föderation, point 6 (other CIS states)','https://oead.at/fileadmin/Dokumente/oead.at/OeAD_Hauptmenueseiten/Studieren_Forschen_Lehren/ENIC_NARIC_PDFs/Russische_Foederation_Zulassung.pdf','October 2025'),
 ('UA','Ukraine','Атестат про повну загальну середню освіту','NMT: at least 100 points in each of at least 4 subjects (University of Vienna)','11 years of school',2,null,1,'apostille','Ministry recommendation: 2 supplementary exams; some universities (e.g. University of Vienna) also require NMT results.','Ukraine, Zulassung (ENIC NARIC Austria); University of Vienna country-specific requirements','https://studieren.univie.ac.at/en/applying-for-a-programme/international-students/country-specific-requirements-for-admission','2022 / 2026')
on conflict (country_code) do nothing;

select 'Study in Austria ready' as result;
