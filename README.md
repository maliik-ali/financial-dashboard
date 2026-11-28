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
- Sign in with email and password or a magic link. Row level security limits every table to the signed-in user.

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

Open http://localhost:3000 and choose **Open demo**. No Supabase keys required.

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

Or with the CLI:

```bash
npx supabase login
npx supabase link --project-ref nyfzjpqrghpukeohsqwi
npx supabase db push
```

The first migration creates `profiles`, `accounts`, `months`, `categories`, `recurring_items`, `statements`, `entries`, `account_balances`, and `budgets`. It enables RLS, grants the `authenticated` role, seeds categories, and adds a signup trigger that creates Personal, Business, and Savings plus the autodebit subscriptions.

`harden_functions` pins `set_updated_at` to `search_path = public` and revokes `EXECUTE` on `handle_new_user` from `public`, `anon`, and `authenticated`. The next file rewrites policies to `(select auth.uid())` and adds indexes on foreign keys that were not already indexed. All three files are safe to run again. `supabase db push` applies only the ones not yet recorded.

### Auth

In [Authentication → Providers](https://supabase.com/dashboard/project/nyfzjpqrghpukeohsqwi/auth/providers), enable Email.

In [Authentication → URL configuration](https://supabase.com/dashboard/project/nyfzjpqrghpukeohsqwi/auth/url-configuration):

- Site URL: `http://localhost:3000` while developing, then your Vercel URL.
- Redirect URLs: `http://localhost:3000/auth/callback` and `https://<your-vercel-domain>/auth/callback`.

For a single-user app, create your account from the sign-in page, then disable new sign-ups in the Email provider. You can also set `ALLOWED_EMAIL` to your address.

Optional: turn off “Confirm email” if you want password sign-up to land straight in the app. Magic links still use the callback URL.

### Keys

[Project Settings → API](https://supabase.com/dashboard/project/nyfzjpqrghpukeohsqwi/settings/api):

| Env | Where |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://nyfzjpqrghpukeohsqwi.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon public key |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role secret |

Copy `.env.example` to `.env.local` and fill those in. The service role key is not read by the app. Every request uses your session, so RLS applies. Do not prefix the service role key with `NEXT_PUBLIC_`.

Restart `npm run dev`, open `/login`, and create your account. An empty ledger can load the fictional sample year from the dashboard. That button refuses to run once you have real entries.

Internet (€39.99) and pocket money (€50) in the recurring list are placeholders. Rent €1,338, garage €90, AOK €403.70, and Vodafone €44.99 match the sheet. Edit them under Recurring.

## 2. Vercel

1. Push this repo to GitHub (`maliik-ali/financial-dashboard`).
2. In Vercel, **Add New Project** and import that GitHub repo. Framework preset: Next.js.
3. Environment variables (Production, and Preview if you want it):
   - `NEXT_PUBLIC_SUPABASE_URL` = `https://nyfzjpqrghpukeohsqwi.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (stored only as a server secret; the app does not use it today)
   - `ALLOWED_EMAIL` (optional)
4. Deploy.
5. Add the deployment origin to Supabase redirect URLs: `https://<project>.vercel.app/auth/callback`, and set the Site URL to that origin if this is the copy you will use.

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
