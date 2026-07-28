-- ============================================================
-- InAI — full schema migration
-- Run this in Supabase Studio → SQL Editor
-- ============================================================

-- ── CRM ──────────────────────────────────────────────────────
create table if not exists public.crm_deals (
  id          uuid primary key default gen_random_uuid(),
  company     text not null,
  contact     text not null,
  value       numeric(12,2) not null default 0,
  stage       smallint not null default 0 check (stage between 0 and 3),
  tag         text,
  score       smallint default 50,
  created_at  timestamptz default now()
);
alter table public.crm_deals enable row level security;
-- allow admins to do everything; allow anyone authenticated to read
create policy "admins manage crm_deals"  on public.crm_deals for all    using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));
create policy "authenticated read deals" on public.crm_deals for select using (auth.role() = 'authenticated');

create table if not exists public.crm_contacts (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  company     text,
  email       text,
  role        text,
  status      text not null default 'warm' check (status in ('hot','warm','cold')),
  created_at  timestamptz default now()
);
alter table public.crm_contacts enable row level security;
create policy "admins manage crm_contacts"    on public.crm_contacts for all    using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));
create policy "authenticated read contacts"   on public.crm_contacts for select using (auth.role() = 'authenticated');

-- ── ERP ──────────────────────────────────────────────────────
create table if not exists public.erp_products (
  id          serial primary key,
  name        text not null,
  sku         text unique not null,
  stock       int not null default 0,
  reorder     int not null default 10,
  category    text,
  cost        numeric(10,2) default 0,
  price       numeric(10,2) default 0,
  created_at  timestamptz default now()
);
alter table public.erp_products enable row level security;
create policy "admins manage erp_products"   on public.erp_products for all    using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));
create policy "authenticated read products"  on public.erp_products for select using (auth.role() = 'authenticated');

create table if not exists public.erp_orders (
  id          uuid primary key default gen_random_uuid(),
  supplier    text not null,
  item        text not null,
  qty         int not null default 1,
  total       numeric(12,2) default 0,
  status      text not null default 'pending' check (status in ('pending','approved','delivered')),
  order_date  date default current_date,
  created_at  timestamptz default now()
);
alter table public.erp_orders enable row level security;
create policy "admins manage erp_orders"    on public.erp_orders for all    using (exists (select 1 from public.profiles where id = auth.uid() and role = 'admin'));
create policy "authenticated read orders"   on public.erp_orders for select using (auth.role() = 'authenticated');

-- ── Support / Chat ────────────────────────────────────────────
create table if not exists public.support_messages (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references auth.users(id) on delete cascade,
  role        text not null check (role in ('client','agent')),
  content     text not null,
  created_at  timestamptz default now()
);
alter table public.support_messages enable row level security;
create policy "users read own messages"   on public.support_messages for select using (auth.uid() = client_id);
create policy "users insert own messages" on public.support_messages for insert with check (auth.uid() = client_id and role = 'client');
-- service role inserts agent messages (no RLS restriction needed for service_role)

-- enable realtime on support_messages
alter publication supabase_realtime add table public.support_messages;

-- ── Seed CRM (sample data) ────────────────────────────────────
insert into public.crm_deals (company, contact, value, stage, tag, score) values
  ('Yerevan Retail Co.',  'Ani Hovhannisyan',   850,  1, 'Retail',     72),
  ('ArmLogistics LLC',    'Davit Mkrtchyan',    1200, 2, 'Logistics',  88),
  ('MedTech Armenia',     'Nune Petrosyan',      600, 0, 'Healthcare', 41),
  ('FinServ AM',          'Karen Baghdasaryan', 2100, 3, 'Finance',    95),
  ('TechHub Yerevan',     'Mariam Sargsyan',     450, 1, 'Tech',       63)
on conflict do nothing;

insert into public.crm_contacts (name, company, email, role, status) values
  ('Ani Hovhannisyan',   'Yerevan Retail',   'ani@retail.am',    'Decision Maker', 'warm'),
  ('Davit Mkrtchyan',    'ArmLogistics',     'davit@armlog.am',  'Champion',       'hot'),
  ('Nune Petrosyan',     'MedTech Armenia',  'nune@medtech.am',  'Evaluator',      'cold'),
  ('Karen Baghdasaryan', 'FinServ AM',       'karen@finserv.am', 'CEO',            'hot'),
  ('Mariam Sargsyan',    'TechHub Yerevan',  'm.s@techhub.am',   'CTO',            'warm')
on conflict do nothing;

-- ── Seed ERP (sample data) ────────────────────────────────────
insert into public.erp_products (name, sku, stock, reorder, category, cost, price) values
  ('Office Chair Pro',      'FURN-001', 24,  10, 'Furniture',   120, 280),
  ('Standing Desk 180cm',   'FURN-002', 8,   5,  'Furniture',   350, 750),
  ('Laptop Cooling Pad',    'TECH-015', 52,  20, 'Electronics', 18,  45),
  ('Wireless Keyboard',     'TECH-022', 3,   15, 'Electronics', 40,  95),
  ('A4 Paper (500 sheets)', 'STAT-003', 120, 50, 'Stationery',  4,   9)
on conflict (sku) do nothing;

insert into public.erp_orders (supplier, item, qty, total, status, order_date) values
  ('Office World AM',  'Wireless Keyboard',  30,  1200, 'approved',  '2026-03-24'),
  ('TechSupply Ltd',   'Laptop Cooling Pad', 50,  900,  'pending',   '2026-03-25'),
  ('FurniturePro AM',  'Office Chair Pro',   10,  1400, 'delivered', '2026-03-20'),
  ('PaperDirect LLC',  'A4 Paper',           200, 800,  'pending',   '2026-03-26')
on conflict do nothing;
