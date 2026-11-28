-- Single-owner ledger. Malik is the only user, and the browser never uses the anon key.
-- The Next.js server uses the service role, which bypasses RLS.
-- RLS stays enabled with no policies for anon or authenticated, so those roles cannot read or write.
-- Safe to re-run.

drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.handle_new_user();

drop policy if exists profiles_select on public.profiles;
drop policy if exists profiles_insert on public.profiles;
drop policy if exists profiles_update on public.profiles;
drop policy if exists accounts_all on public.accounts;
drop policy if exists months_all on public.months;
drop policy if exists categories_read on public.categories;
drop policy if exists recurring_all on public.recurring_items;
drop policy if exists statements_all on public.statements;
drop policy if exists entries_all on public.entries;
drop policy if exists balances_all on public.account_balances;
drop policy if exists budgets_all on public.budgets;

drop table if exists public.profiles;

alter table public.accounts drop column if exists user_id;
alter table public.months drop column if exists user_id;
alter table public.recurring_items drop column if exists user_id;
alter table public.statements drop column if exists user_id;
alter table public.entries drop column if exists user_id;
alter table public.account_balances drop column if exists user_id;
alter table public.budgets drop column if exists user_id;

create unique index if not exists accounts_name_key on public.accounts (name);
create unique index if not exists months_year_month_key on public.months (year, month);
create unique index if not exists budgets_year_key on public.budgets (year);
create unique index if not exists entries_fingerprint_uidx on public.entries (fingerprint) where fingerprint is not null;
create index if not exists entries_occurred_on_idx on public.entries (occurred_on);
create index if not exists statements_file_hash_idx on public.statements (file_hash);

alter table public.accounts enable row level security;
alter table public.months enable row level security;
alter table public.categories enable row level security;
alter table public.recurring_items enable row level security;
alter table public.statements enable row level security;
alter table public.entries enable row level security;
alter table public.account_balances enable row level security;
alter table public.budgets enable row level security;

revoke all on table public.accounts from public, anon, authenticated;
revoke all on table public.months from public, anon, authenticated;
revoke all on table public.categories from public, anon, authenticated;
revoke all on table public.recurring_items from public, anon, authenticated;
revoke all on table public.statements from public, anon, authenticated;
revoke all on table public.entries from public, anon, authenticated;
revoke all on table public.account_balances from public, anon, authenticated;
revoke all on table public.budgets from public, anon, authenticated;

grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;

insert into public.accounts (name)
values ('Personal'), ('Business'), ('Savings')
on conflict (name) do nothing;

insert into public.recurring_items (name, amount, category_slug)
select seed.name, seed.amount, seed.category_slug
from (
  values
    ('Rent'::text, 1338.00::numeric, 'rent'::text),
    ('Garage', 90.00, 'garage'),
    ('AOK', 403.70, 'aok'),
    ('Vodafone', 44.99, 'vodafone'),
    ('Internet', 39.99, 'internet'),
    ('Pocket Money', 50.00, 'pocket-money')
) as seed(name, amount, category_slug)
where not exists (select 1 from public.recurring_items);
