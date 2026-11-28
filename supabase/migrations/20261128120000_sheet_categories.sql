-- Align categories and autodebit items with the Monthly Expenses sheet.
-- Amounts that the November 2026 statement does not show stay null.
-- Safe to re-run.

alter table public.recurring_items alter column amount drop not null;
alter table public.recurring_items drop constraint if exists recurring_items_amount_check;
alter table public.recurring_items
  add constraint recurring_items_amount_check check (amount is null or amount >= 0);

insert into public.categories (slug, name, section, kind, is_recurring, sort_order)
values
  ('autodebit', 'Autodebit', 'Autodebit', 'expense', true, 75),
  ('berlin-apt', 'Berlin Apt Payments', 'Berlin Apt Payments', 'expense', false, 105),
  ('salary', 'Salary', 'Income', 'income', true, 190),
  ('klarna', 'Klarna', 'Income', 'income', false, 195)
on conflict (slug) do update set
  name = excluded.name,
  section = excluded.section,
  kind = excluded.kind,
  is_recurring = excluded.is_recurring,
  sort_order = excluded.sort_order;

update public.categories set section = 'Grocery', name = 'Grocery' where slug = 'grocery';
update public.categories set name = 'KinderGeld' where slug = 'kindergeld';
update public.categories set name = 'VodaFone' where slug = 'vodafone';

delete from public.recurring_items
where name in ('Rent', 'Garage', 'AOK', 'Vodafone', 'Internet', 'Pocket Money');

insert into public.recurring_items (name, amount, category_slug)
select seed.name, seed.amount, seed.category_slug
from (
  values
    ('Apartment Rent Stuttgart'::text, 1639.66::numeric, 'rent'::text),
    ('Garage Rent Stuttgart', 90.00, 'garage'),
    ('AOK', 403.70, 'aok'),
    ('Rolland Legal insurance', 32.69, 'autodebit'),
    ('Vattenfall', 76.06, 'autodebit'),
    ('VodaFone', 44.99, 'vodafone'),
    ('Ottonova Insurance', null, 'autodebit'),
    ('O2 iPhone internet', null, 'internet'),
    ('Train Ticket Ali', null, 'autodebit'),
    ('Train Ticket Sam', null, 'autodebit'),
    ('Miral kinder garten', null, 'autodebit'),
    ('Sam Pocket Money', null, 'pocket-money'),
    ('Abid Mamu sapara', null, 'autodebit'),
    ('ARD Radio Bill', null, 'autodebit')
) as seed(name, amount, category_slug)
where not exists (
  select 1 from public.recurring_items existing where existing.name = seed.name
);
