-- Bora de Açaí: tabelas compartilhadas do PDV
-- Execute uma única vez no Supabase > SQL Editor > New query.

create extension if not exists pgcrypto;

create table if not exists public.cash_sessions (
  id uuid primary key default gen_random_uuid(),
  opened_by uuid not null references auth.users(id),
  opened_by_name text not null,
  opening_amount numeric(12,2) not null default 0 check (opening_amount >= 0),
  opened_at timestamptz not null default now(),
  status text not null default 'open' check (status in ('open','closed')),
  closed_by uuid references auth.users(id),
  closed_by_name text,
  closed_at timestamptz,
  expected_amount numeric(12,2),
  counted_amount numeric(12,2),
  difference numeric(12,2),
  total_sales numeric(12,2),
  sales_count integer
);

create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  cash_id uuid not null references public.cash_sessions(id),
  user_id uuid not null references auth.users(id),
  employee_name text not null,
  total numeric(12,2) not null check (total > 0),
  payment_method text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.cash_movements (
  id uuid primary key default gen_random_uuid(),
  cash_id uuid not null references public.cash_sessions(id),
  user_id uuid not null references auth.users(id),
  employee_name text not null,
  movement_type text not null check (movement_type in ('Entrada','Sangria')),
  amount numeric(12,2) not null check (amount > 0),
  description text not null,
  created_at timestamptz not null default now()
);

create index if not exists sales_cash_id_idx on public.sales(cash_id);
create index if not exists cash_movements_cash_id_idx on public.cash_movements(cash_id);
create index if not exists cash_sessions_status_idx on public.cash_sessions(status);
create unique index if not exists only_one_open_cash on public.cash_sessions ((status)) where status = 'open';

alter table public.profiles enable row level security;
alter table public.cash_sessions enable row level security;
alter table public.sales enable row level security;
alter table public.cash_movements enable row level security;

create or replace function public.bora_is_admin()
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and active = true
  );
$$;

grant execute on function public.bora_is_admin() to authenticated;

drop policy if exists "profiles read self or admin" on public.profiles;
create policy "profiles read self or admin" on public.profiles
for select to authenticated using (id = auth.uid() or public.bora_is_admin());

drop policy if exists "profiles admin update" on public.profiles;
create policy "profiles admin update" on public.profiles
for update to authenticated using (public.bora_is_admin()) with check (public.bora_is_admin());

drop policy if exists "cash read authenticated" on public.cash_sessions;
create policy "cash read authenticated" on public.cash_sessions
for select to authenticated using (true);

drop policy if exists "cash open authenticated" on public.cash_sessions;
create policy "cash open authenticated" on public.cash_sessions
for insert to authenticated with check (opened_by = auth.uid());

drop policy if exists "cash close admin" on public.cash_sessions;
create policy "cash close admin" on public.cash_sessions
for update to authenticated using (public.bora_is_admin()) with check (public.bora_is_admin());

drop policy if exists "sales read authenticated" on public.sales;
create policy "sales read authenticated" on public.sales
for select to authenticated using (true);

drop policy if exists "sales insert self" on public.sales;
create policy "sales insert self" on public.sales
for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "movements read authenticated" on public.cash_movements;
create policy "movements read authenticated" on public.cash_movements
for select to authenticated using (true);

drop policy if exists "movements insert self" on public.cash_movements;
create policy "movements insert self" on public.cash_movements
for insert to authenticated with check (user_id = auth.uid());
