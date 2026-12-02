-- Study in Austria: admission rules for Moldova, Georgia and Turkmenistan
-- + 12 years of school now counts as complete (no supplementary exams for missing school years).
-- Austria publishes no country-specific recommendation for these three; the general ENIC NARIC Austria rule applies:
-- a certificate that gives university access at home is accepted; shorter schooling than 12 years can be offset
-- with up to 4 supplementary exams; each university decides.

insert into public.bov_at_country_rules(country_code, country, certificate_names, entrance_test, school_years_note, supplementary_exams_11y, supplementary_exams_10y, study_years_waiver, legalisation, rule_summary, source_title, source_url, source_date) values
 ('MD','Moldova','Diplomă de bacalaureat (after the lyceum, grades 10–12)','Bacalaureat exam results (on the diploma)','12 years of school (lyceum); an 11-year general-school certificate gives no university access in Moldova',2,4,1,'apostille',
  'Only the Diplomă de bacalaureat counts (it gives university access in Moldova). After 12 years with the bacalaureat: usually no supplementary exams for school length; the university may still require exams for missing subjects. Each university decides.',
  'Empfehlung zur Beurteilung des Hochschulzugangs mit ausländischen Qualifikationen (BMFWF / ENIC NARIC Austria); no country-specific recommendation published','https://www.bmfwf.gv.at/dam/jcr:f7b69de9-7e3c-4e89-9b9b-6c12391a8a03/Ausl%C3%A4ndische%20Qualifikationen,%20Hochschulzugang_EN.pdf','April 2026'),
 ('GE','Georgia','სრული ზოგადი განათლების ატესტატი (sruli zogadi ganatlebis atestati — certificate of full general education)','Unified National Examinations (UNE / ერთიანი ეროვნული გამოცდები) — required','12 years of school',2,4,1,'apostille',
  'The certificate counts only together with passed Unified National Examinations, because in Georgia university access requires them (TU Wien lists this explicitly). After 12 years: usually no supplementary exams for school length. Each university decides.',
  'Empfehlung zur Beurteilung des Hochschulzugangs mit ausländischen Qualifikationen (BMFWF / ENIC NARIC Austria); no country-specific recommendation published; TU Wien: Internationales Reifezeugnis','https://www.tuwien.at/studium/zulassung/bachelorstudien/internationales-reifezeugnis','April 2026'),
 ('TM','Turkmenistan','Orta bilim hakynda şahadatnama (certificate of general secondary education)','University entrance exam in Turkmenistan (check with the university)','12 years of school since the 2013 reform (cohorts finishing from 2025); earlier graduates: 10 years',2,4,1,'full diplomatic legalisation',
  'After 12 years of school: usually no supplementary exams for school length. Older 10-year certificates: up to 4 supplementary exams, or none after 1–2 years of university study. Documents need full diplomatic legalisation. Each university decides.',
  'Empfehlung zur Beurteilung des Hochschulzugangs mit ausländischen Qualifikationen (BMFWF / ENIC NARIC Austria); no country-specific recommendation published','https://www.bmfwf.gv.at/dam/jcr:f7b69de9-7e3c-4e89-9b9b-6c12391a8a03/Ausl%C3%A4ndische%20Qualifikationen,%20Hochschulzugang_EN.pdf','April 2026')
on conflict (country_code) do update set country=excluded.country, certificate_names=excluded.certificate_names, entrance_test=excluded.entrance_test,
  school_years_note=excluded.school_years_note, supplementary_exams_11y=excluded.supplementary_exams_11y, supplementary_exams_10y=excluded.supplementary_exams_10y,
  study_years_waiver=excluded.study_years_waiver, legalisation=excluded.legalisation, rule_summary=excluded.rule_summary,
  source_title=excluded.source_title, source_url=excluded.source_url, source_date=excluded.source_date, updated_at=now();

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

select country_code, country, supplementary_exams_11y, legalisation from public.bov_at_country_rules order by country;
