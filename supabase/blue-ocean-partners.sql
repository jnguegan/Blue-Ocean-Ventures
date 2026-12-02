-- Blue Ocean Ventures · UAE service partners (Golden Visa now; company setup and real estate later).
-- Staff choose which partner receives each referral. Partner names and emails stay private (staff only).
-- Safe to run more than once.

create table if not exists public.bov_partners (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 120),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  contact_name text,
  services text[] not null default '{golden_visa}',
  active boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.bov_partners_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists bov_partners_touch on public.bov_partners;
create trigger bov_partners_touch before update on public.bov_partners for each row execute function public.bov_partners_touch();

alter table public.bov_partners enable row level security;
grant select, insert, update, delete on public.bov_partners to authenticated;
grant all on public.bov_partners to service_role;

drop policy if exists bov_partners_staff_select on public.bov_partners;
create policy bov_partners_staff_select on public.bov_partners for select to authenticated using (public.bov_hub_access());
drop policy if exists bov_partners_admin_insert on public.bov_partners;
create policy bov_partners_admin_insert on public.bov_partners for insert to authenticated with check (public.bov_hub_admin());
drop policy if exists bov_partners_admin_update on public.bov_partners;
create policy bov_partners_admin_update on public.bov_partners for update to authenticated using (public.bov_hub_admin()) with check (public.bov_hub_admin());
drop policy if exists bov_partners_admin_delete on public.bov_partners;
create policy bov_partners_admin_delete on public.bov_partners for delete to authenticated using (public.bov_hub_admin());

-- Which partner each Golden Visa application went to (name kept as a snapshot for the history).
alter table public.bov_gv_applications add column if not exists partner_id uuid references public.bov_partners(id) on delete set null;
alter table public.bov_gv_applications add column if not exists partner_name text;
create index if not exists bov_gv_applications_partner_idx on public.bov_gv_applications (partner_id);

select 'Partners ready' as result;
