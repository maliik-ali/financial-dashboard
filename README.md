# Monatsblatt

Personal finance dashboard for Malik Ali. Upload German N26 Kontoauszug PDFs, review categories using the Monthly Expenses 2026 sheet conventions, and see income, expenses, and savings by month.

The interface uses [WerkUI](https://www.werkui.com/) (MIT, Malik Ali). WerkUI is not published as an npm package, so the components and tokens this app needs are vendored under `src/components/werkui`, `src/components/ui`, and `src/app/globals.css`, with attribution in each file. Charts use Recharts and the WerkUI chart colors.

Supabase project: [`nyfzjpqrghpukeohsqwi`](https://supabase.com/dashboard/project/nyfzjpqrghpukeohsqwi) · `https://nyfzjpqrghpukeohsqwi.supabase.co`

Without env vars the app runs in demo mode on a fictional 2026 year so you can click through it. Nothing in the repo is a real bank statement.

## What you can do

- Upload one or more N26 statement PDFs (Personal, Business, Savings). Text is extracted on the server, transactions are categorized, and a review screen lets you change the category, ignore a row, or skip duplicates before saving.
- Paste statement text when a PDF has no text layer, or try **Parse sample statement** (synthetic, not a real account).
- Browse, add, edit, and delete entries for a month, in the sheet sections: Income, Autodebit (including itemized Grocery), One Time Bills/Payment, Shopping, Business Payments, Car, Tour/Outing.
- See a month dashboard and a year overview: income, expenses, savings, category donut, grocery trend, income vs expenses, subscriptions, still-to-pay, budget left versus average monthly spend, and statement balances.
- Import history from a CSV export of the Google Sheet.
- No in-app account. Vercel Deployment Protection is the gate. The server uses the Supabase service role; the browser never calls Supabase.

Categorization follows the sheet:

- Familienkasse credits of €1,987 are split into Kindergeld €1,036 and Kinderzuschlag €951.
- Lidl, Aldi, Müller, and Rewe are grocery lines named Edeka. Khan Supermarkt is Pathan. Restaurants are Outing.
- Rent, garage, AOK, Vodafone, internet, and pocket money are Autodebit. Grok / xAI and Stripe fees are Business Payments. Diesel, parking, and EasyPark are Car.
- Transfers between your own N26 spaces (An/Von Savings, Business, Personal) are not income or expenses.
- ATM withdrawals are flagged so you can mark them cash savings or cash spending.
- Same-day charges at the same merchant are merged.

## Local demo

```bash
npm install
npm run dev
```

Open http://localhost:3000. With no Supabase env vars it opens the fictional demo year. No keys required.

```bash
npm test
npm run lint
npm run build
```

## 1. Supabase

The project already exists: [nyfzjpqrghpukeohsqwi](https://supabase.com/dashboard/project/nyfzjpqrghpukeohsqwi).

### Run the migration

SQL editor: open [the SQL editor](https://supabase.com/dashboard/project/nyfzjpqrghpukeohsqwi/sql/new) and run these files in order:

1. `supabase/migrations/20261128090000_init.sql` (already applied on this project)
2. `supabase/migrations/20261128093000_harden_functions.sql` (already applied; safe to run again)
3. `supabase/migrations/20261128100000_rls_initplan_and_fk_indexes.sql`
4. `supabase/migrations/20261128110000_single_owner.sql`
5. `supabase/migrations/20261128120000_sheet_categories.sql` (sheet names and November amounts)

Or with the CLI:

```bash
npx supabase login
npx supabase link --project-ref nyfzjpqrghpukeohsqwi
npx supabase db push
```

The first migration creates `profiles`, `accounts`, `months`, `categories`, `recurring_items`, `statements`, `entries`, `account_balances`, and `budgets`. It enables RLS, grants the `authenticated` role, seeds categories, and adds a signup trigger that creates Personal, Business, and Savings plus the autodebit subscriptions.

`harden_functions` pins `set_updated_at` to `search_path = public` and revokes `EXECUTE` on `handle_new_user`. The following file rewrites policies to `(select auth.uid())` and adds foreign-key indexes. `20261128110000_single_owner.sql` is the one that matters for this app: it drops the signup trigger and `handle_new_user`, drops `user_id`, drops every anon/authenticated policy, leaves RLS enabled, and seeds Personal, Business, Savings plus the autodebit rows. All four files are safe to run again. `supabase db push` applies only the ones not yet recorded.

There is no in-app sign-in. The browser never calls Supabase. Route handlers on the server use the service role, which bypasses RLS. With RLS on and no policies, the anon key cannot read the tables even if it leaks.

### Keys

[Project Settings → API](https://supabase.com/dashboard/project/nyfzjpqrghpukeohsqwi/settings/api): copy the service role secret. Do not put the anon key in this app.

Copy `.env.example` to `.env.local`:

| Env | Value |
| --- | --- |
| `SUPABASE_URL` | `https://nyfzjpqrghpukeohsqwi.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role secret, server only |
| `APP_ACCESS_TOKEN` | optional; leave empty |

`NEXT_PUBLIC_SUPABASE_URL` is accepted only as a server-side fallback. Prefer `SUPABASE_URL` so the URL is not a public env var. Never prefix the service role key with `NEXT_PUBLIC_`.

Without those two variables, `npm run dev` opens a fictional demo year in the browser and does not call Supabase. With them, the dashboard reads and writes the database through server route handlers.

If `APP_ACCESS_TOKEN` is set, every request must present it in an httpOnly cookie. Open `/access` and enter the token. Leave it unset when Vercel Deployment Protection is enough.

Internet (€39.99) and pocket money (€50) in the recurring list are placeholders. Rent €1,338, garage €90, AOK €403.70, and Vodafone €44.99 match the sheet. Edit them under Recurring.

## 2. Vercel

1. Push this repo to GitHub (`maliik-ali/financial-dashboard`).
2. In Vercel, **Add New Project** and import that GitHub repo. Framework preset: Next.js.
3. Turn on Deployment Protection (Vercel Authentication / SSO) for the project so only you can open the deployment.
4. Environment variables (Production, and Preview if you use it). These are the only ones the app needs:
   - `SUPABASE_URL` = `https://nyfzjpqrghpukeohsqwi.supabase.co`
   - `SUPABASE_SERVICE_ROLE_KEY` = service role secret (sensitive, server-only)
   - `APP_ACCESS_TOKEN` = optional; omit it unless you want the extra cookie gate
5. Do not set `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Do not mark the service role key as exposed to the browser.
6. Deploy. There is no `/login` and no Supabase redirect URL to configure.

## CSV import

Header row (comma or semicolon):

```text
month,section,name,amount,paid,account
2026-01,Autodebit,Rent,1338,TRUE,Personal
2026-01,Income,Kindergeld,1036,TRUE,Personal
2026-01,Grocery,Edeka,80.20,TRUE,Personal
```

Or a sheet-style file for one month (pick the month in the form). Section titles are their own rows: `Autodebit`, `One Time Bills/Payment`, `Shopping`, `Business Payments`, `Car`, `Tour/Outing`, `Income`, `Grocery`. Each item is `name,amount,paid`. Amounts can be `1338`, `1.338,00`, or `70,50`. If grocery lines such as Edeka, Pathan, or Outing are present, the Autodebit row named Grocery (the sum) is skipped so it is not counted twice.

## Not included

- The live Supabase project was not migrated from this environment (no API keys are available here). You run the SQL once.
- Scanned PDFs are not OCR'd. Paste the text instead.
- There is no live Google Sheets connection, only CSV upload.
- Very unusual PDF text order can miss rows. The review screen and the paste box are there for that. The parser is tested against row-oriented, block, and column-major synthetic N26 text in `src/lib/parser/n26.test.ts`.
