-- ============================================================
-- InAI — Solution Assignment System Migration
-- Run in Supabase Studio → SQL Editor
-- ============================================================

-- ── solution_assignments ──────────────────────────────────────
-- Links a solution (from the catalog) to a specific client,
-- storing billing terms and status.
create table if not exists public.solution_assignments (
  id                uuid    primary key default gen_random_uuid(),
  solution_id       uuid    not null references public.solutions(id)  on delete cascade,
  client_id         uuid    not null references public.profiles(id)   on delete cascade,
  project_id        uuid    references public.projects(id)            on delete set null,
  billing_cycle     text    not null default 'monthly'
                            check (billing_cycle in ('monthly', 'annual', 'one_time')),
  price_amd         numeric(12,2) not null default 0,
  status            text    not null default 'active'
                            check (status in ('active', 'paused', 'cancelled')),
  start_date        date    not null default current_date,
  next_billing_date date,
  notes             text,
  created_at        timestamptz default now()
);

alter table public.solution_assignments enable row level security;

create policy "admins manage assignments"
  on public.solution_assignments for all
  using (exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  ));

create policy "clients read own assignments"
  on public.solution_assignments for select
  using (client_id = auth.uid());

-- ── Extend invoices ───────────────────────────────────────────
-- Add assignment linkage, stored solution name (historical),
-- and due date. Also allow 'overdue' and 'draft' statuses.

alter table public.invoices
  add column if not exists assignment_id  uuid references public.solution_assignments(id) on delete set null,
  add column if not exists solution_name  text,
  add column if not exists due_date       date;

-- Widen the status check constraint (drop + recreate)
alter table public.invoices
  drop constraint if exists invoices_status_check;

alter table public.invoices
  add constraint invoices_status_check
  check (status in ('draft', 'sent', 'pending_review', 'paid', 'overdue'));

-- ── Extend projects ───────────────────────────────────────────
-- Link projects back to their originating assignment and
-- optionally to a specific developer.

alter table public.projects
  add column if not exists assignment_id uuid references public.solution_assignments(id) on delete set null,
  add column if not exists developer_id  uuid references public.profiles(id)            on delete set null,
  add column if not exists deadline      date;

-- ── RLS policies for extended tables ─────────────────────────
-- invoices: clients can read their own; admins have full access
do $$ begin
  if not exists (
    select 1 from pg_policies
    where tablename = 'invoices' and policyname = 'admins manage invoices'
  ) then
    create policy "admins manage invoices"
      on public.invoices for all
      using (exists (
        select 1 from public.profiles
        where id = auth.uid() and role = 'admin'
      ));
  end if;
end $$;

do $$ begin
  if not exists (
    select 1 from pg_policies
    where tablename = 'invoices' and policyname = 'clients read own invoices'
  ) then
    create policy "clients read own invoices"
      on public.invoices for select
      using (client_id = auth.uid());
  end if;
end $$;

-- projects: developers can read projects assigned to them
do $$ begin
  if not exists (
    select 1 from pg_policies
    where tablename = 'projects' and policyname = 'developers read assigned projects'
  ) then
    create policy "developers read assigned projects"
      on public.projects for select
      using (developer_id = auth.uid());
  end if;
end $$;

do $$ begin
  if not exists (
    select 1 from pg_policies
    where tablename = 'projects' and policyname = 'admins manage projects'
  ) then
    create policy "admins manage projects"
      on public.projects for all
      using (exists (
        select 1 from public.profiles
        where id = auth.uid() and role = 'admin'
      ));
  end if;
end $$;
