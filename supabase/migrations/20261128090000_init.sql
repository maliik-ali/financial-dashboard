-- Monatsblatt schema, row level security, and category seed.
-- Project ref: nyfzjpqrghpukeohsqwi
-- URL: https://nyfzjpqrghpukeohsqwi.supabase.co
--
-- Run this whole file in the Supabase SQL editor, or with:
--   npx supabase link --project-ref nyfzjpqrghpukeohsqwi
--   npx supabase db push
--
-- Re-running is safe: tables are created only if missing, policies are replaced,
-- categories are upserted, and the signup trigger is replaced.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text not null default 'Malik Ali',
  created_at timestamptz not null default now()
);

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  iban text,
  currency text not null default 'EUR',
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

create table if not exists public.months (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  year integer not null,
  month integer not null check (month between 1 and 12),
  notes text,
  created_at timestamptz not null default now(),
  unique (user_id, year, month)
);

create table if not exists public.categories (
  slug text primary key,
  name text not null,
  section text not null,
  kind text not null check (kind in ('income', 'expense', 'transfer', 'cash')),
  is_recurring boolean not null default false,
  sort_order integer not null default 0
);

create table if not exists public.recurring_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  amount numeric(14, 2) not null check (amount >= 0),
  category_slug text not null references public.categories (slug),
  cadence text not null default 'monthly' check (cadence = 'monthly'),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.statements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  account_id uuid references public.accounts (id) on delete restrict,
  filename text not null,
  file_hash text,
  period_start date,
  period_end date,
  opening_balance numeric(14, 2),
  closing_balance numeric(14, 2),
  created_at timestamptz not null default now()
);

create table if not exists public.entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  month_id uuid references public.months (id) on delete set null,
  account_id uuid references public.accounts (id) on delete restrict,
  statement_id uuid references public.statements (id) on delete set null,
  category_slug text not null references public.categories (slug),
  occurred_on date not null,
  name text not null,
  counterparty text,
  description text,
  amount numeric(14, 2) not null check (amount <> 0),
  paid boolean not null default true,
  ignored boolean not null default false,
  needs_review boolean not null default false,
  source text not null default 'manual' check (source in ('statement', 'manual', 'csv', 'demo')),
  fingerprint text,
  merged_count integer not null default 1 check (merged_count >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.account_balances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  account_id uuid not null references public.accounts (id) on delete cascade,
  as_of date not null,
  balance numeric(14, 2) not null,
  source text not null default 'statement' check (source in ('statement', 'manual')),
  unique (account_id, as_of)
);

create table if not exists public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  year integer not null,
  monthly_limit numeric(14, 2) not null check (monthly_limit >= 0),
  unique (user_id, year)
);

create unique index if not exists entries_user_fingerprint_uidx
  on public.entries (user_id, fingerprint)
  where fingerprint is not null;

create index if not exists entries_user_occurred_idx on public.entries (user_id, occurred_on);
create index if not exists statements_user_hash_idx on public.statements (user_id, file_hash);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists entries_set_updated_at on public.entries;
create trigger entries_set_updated_at
before update on public.entries
for each row execute function public.set_updated_at();

insert into public.categories (slug, name, section, kind, is_recurring, sort_order)
values
  ('rent', 'Rent', 'Autodebit', 'expense', true, 10),
  ('garage', 'Garage', 'Autodebit', 'expense', true, 20),
  ('aok', 'AOK', 'Autodebit', 'expense', true, 30),
  ('vodafone', 'Vodafone', 'Autodebit', 'expense', true, 40),
  ('internet', 'Internet', 'Autodebit', 'expense', true, 50),
  ('pocket-money', 'Pocket Money', 'Autodebit', 'expense', true, 60),
  ('grocery', 'Grocery', 'Autodebit', 'expense', true, 70),
  ('one-time', 'One Time Bills/Payment', 'One Time Bills/Payment', 'expense', false, 80),
  ('shopping', 'Shopping', 'Shopping', 'expense', false, 90),
  ('business', 'Business Payments', 'Business Payments', 'expense', false, 100),
  ('car', 'Car', 'Car', 'expense', false, 110),
  ('tour', 'Tour/Outing', 'Tour/Outing', 'expense', false, 120),
  ('kindergeld', 'Kindergeld', 'Income', 'income', true, 200),
  ('kinderzuschlag', 'Kinderzuschlag', 'Income', 'income', true, 210),
  ('alg1', 'ALG 1', 'Income', 'income', true, 220),
  ('freelance', 'Freelance', 'Income', 'income', false, 230),
  ('other-income', 'Other income', 'Income', 'income', false, 240),
  ('transfer', 'Transfer', 'Transfer', 'transfer', false, 300),
  ('cash-unclassified', 'Cash (classify)', 'Cash', 'cash', false, 310),
  ('cash-savings', 'Cash savings', 'Cash', 'cash', false, 320),
  ('cash-spending', 'Cash spending', 'Cash', 'cash', false, 330)
on conflict (slug) do update set
  name = excluded.name,
  section = excluded.section,
  kind = excluded.kind,
  is_recurring = excluded.is_recurring,
  sort_order = excluded.sort_order;

-- Internet €39.99 and pocket money €50 are placeholders. Rent, garage, AOK, and Vodafone match the sheet.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'display_name', 'Malik Ali'))
  on conflict (id) do nothing;

  insert into public.accounts (user_id, name)
  values (new.id, 'Personal'), (new.id, 'Business'), (new.id, 'Savings')
  on conflict (user_id, name) do nothing;

  insert into public.recurring_items (user_id, name, amount, category_slug)
  select new.id, seed.name, seed.amount, seed.category_slug
  from (
    values
      ('Rent'::text, 1338.00::numeric, 'rent'::text),
      ('Garage', 90.00, 'garage'),
      ('AOK', 403.70, 'aok'),
      ('Vodafone', 44.99, 'vodafone'),
      ('Internet', 39.99, 'internet'),
      ('Pocket Money', 50.00, 'pocket-money')
  ) as seed(name, amount, category_slug)
  where not exists (
    select 1 from public.recurring_items existing where existing.user_id = new.id
  );

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.accounts enable row level security;
alter table public.months enable row level security;
alter table public.categories enable row level security;
alter table public.recurring_items enable row level security;
alter table public.statements enable row level security;
alter table public.entries enable row level security;
alter table public.account_balances enable row level security;
alter table public.budgets enable row level security;

drop policy if exists profiles_select on public.profiles;
drop policy if exists profiles_insert on public.profiles;
drop policy if exists profiles_update on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_insert on public.profiles for insert to authenticated with check (id = auth.uid());
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists accounts_all on public.accounts;
create policy accounts_all on public.accounts for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists months_all on public.months;
create policy months_all on public.months for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists categories_read on public.categories;
create policy categories_read on public.categories for select to authenticated using (true);

drop policy if exists recurring_all on public.recurring_items;
create policy recurring_all on public.recurring_items for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists statements_all on public.statements;
create policy statements_all on public.statements for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists entries_all on public.entries;
create policy entries_all on public.entries for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists balances_all on public.account_balances;
create policy balances_all on public.account_balances for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists budgets_all on public.budgets;
create policy budgets_all on public.budgets for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.accounts to authenticated;
grant select, insert, update, delete on public.months to authenticated;
grant select on public.categories to authenticated;
grant select, insert, update, delete on public.recurring_items to authenticated;
grant select, insert, update, delete on public.statements to authenticated;
grant select, insert, update, delete on public.entries to authenticated;
grant select, insert, update, delete on public.account_balances to authenticated;
grant select, insert, update, delete on public.budgets to authenticated;
