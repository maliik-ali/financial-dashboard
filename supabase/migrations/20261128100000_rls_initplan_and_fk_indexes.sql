-- Supabase advisor follow-ups. Safe to re-run.
--
-- Policies call (select auth.uid()) so Postgres evaluates the user id once per
-- statement instead of once per row.
-- Foreign keys that are not already the leading column of an index get one.

drop policy if exists profiles_select on public.profiles;
drop policy if exists profiles_insert on public.profiles;
drop policy if exists profiles_update on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));
create policy profiles_insert on public.profiles
  for insert to authenticated
  with check (id = (select auth.uid()));
create policy profiles_update on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists accounts_all on public.accounts;
create policy accounts_all on public.accounts
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists months_all on public.months;
create policy months_all on public.months
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists recurring_all on public.recurring_items;
create policy recurring_all on public.recurring_items
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists statements_all on public.statements;
create policy statements_all on public.statements
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists entries_all on public.entries;
create policy entries_all on public.entries
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists balances_all on public.account_balances;
create policy balances_all on public.account_balances
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists budgets_all on public.budgets;
create policy budgets_all on public.budgets
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create index if not exists recurring_items_user_id_idx on public.recurring_items (user_id);
create index if not exists recurring_items_category_slug_idx on public.recurring_items (category_slug);
create index if not exists statements_account_id_idx on public.statements (account_id);
create index if not exists entries_month_id_idx on public.entries (month_id);
create index if not exists entries_account_id_idx on public.entries (account_id);
create index if not exists entries_statement_id_idx on public.entries (statement_id);
create index if not exists entries_category_slug_idx on public.entries (category_slug);
create index if not exists account_balances_user_id_idx on public.account_balances (user_id);
