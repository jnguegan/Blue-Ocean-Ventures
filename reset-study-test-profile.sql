-- Reset Jean-Paul's TEST student profile so the "fill in once, certificate first" flow can be tried from the start.
-- Keeps the uploaded documents; clears the grades, the request, the payment and the released report.
alter table public.bov_at_students disable trigger bov_at_students_guard_trg;

update public.bov_at_students
set status = 'draft',
    grades = '{}'::jsonb,
    report = null,
    requested_at = null,
    paid_at = null,
    released_at = null
where lower(email) = 'jnguegan@gmail.com';

alter table public.bov_at_students enable trigger bov_at_students_guard_trg;

select reference, status, grades from public.bov_at_students where lower(email) = 'jnguegan@gmail.com';
