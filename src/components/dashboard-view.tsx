"use client";

import { useState } from "react";
import Link from "next/link";
import { countsAsIncome, spendingPlaces, summarizeMonth, summarizeYear, balanceAsOf, averageMonthlyExpenses } from "@/lib/finance/aggregate";
import { categoryBySlug } from "@/lib/categories";
import { formatEUR, formatMonth, monthEnd, shiftMonth, shortMonth } from "@/lib/money";
import { BarChartCard } from "@/components/werkui/bar-chart-card";
import { useFinance } from "@/components/finance-provider";
import { MonthSwitcher, useMonth } from "@/components/month-switcher";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/controls";
import { SheetMonth } from "@/components/sheet-month";
import type { Entry, RecurringItem } from "@/lib/types";
import type { Category } from "@/lib/categories";

function tick(value: number) {
  const absolute = Math.abs(value);
  const label = absolute >= 1000 ? `${Math.round(absolute / 100) / 10}k` : String(absolute);
  if (value > 0) return `+${label}`;
  if (value < 0) return `−${label}`;
  return "0";
}

function chargeThisMonth(name: string, entries: Entry[], month: string) {
  const needle = name.trim().toLowerCase();
  return entries.find((entry) => entry.occurredOn.startsWith(month) && !entry.ignored && entry.name.trim().toLowerCase() === needle);
}

export function DashboardView() {
  const { data, saveBudget, saveBalance, seedDemo, mode } = useFinance();
  const { month } = useMonth();
  const summary = summarizeMonth(data.entries, data.categories, month);
  const places = spendingPlaces(data.entries, data.categories, month);
  const year = Number(month.slice(0, 4));
  const yearly = summarizeYear(data.entries, data.categories, year);
  const previous = summarizeMonth(data.entries, data.categories, shiftMonth(month, -1));
  const compared = previous.income > 0 || previous.expenses > 0;
  const average = averageMonthlyExpenses(data.entries, data.categories, year);
  const budget = data.budgets.find((item) => item.year === year)?.monthlyLimit ?? 0;
  const [limit, setLimit] = useState(String(budget || ""));
  const [balanceDrafts, setBalanceDrafts] = useState<Record<string, string>>({});

  const incomeLines = data.entries
    .filter((entry) => entry.occurredOn.startsWith(month) && countsAsIncome(entry, data.categories))
    .sort((a, b) => b.amount - a.amount);
  const subscriptions = data.recurring.filter(
    (item) => item.active && categoryBySlug(item.categorySlug, data.categories)?.kind === "expense",
  );
  const known = subscriptions.filter((item) => item.amount !== null);
  const missing = subscriptions.filter((item) => item.amount === null);
  const subscriptionTotal = known.reduce((sum, item) => sum + (item.amount ?? 0), 0);
  const keptShare = summary.income > 0 ? Math.round((summary.savings / summary.income) * 100) : null;
  const biggest = places[0];

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">This month</p>
          <h1 className="text-3xl font-semibold tracking-tight">{formatMonth(month)}</h1>
        </div>
        <MonthSwitcher month={month} />
      </div>

      {data.entries.length === 0 ? (
        <section className="rounded-3xl border bg-card p-8">
          <h2 className="text-xl font-semibold">Nothing to show yet</h2>
          <p className="mt-2 max-w-lg text-sm text-muted-foreground">
            Upload an N26 statement and this page will tell you what you saved, what you spent, where it went, and which subscriptions are still open.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button type="button" onClick={() => seedDemo()}>
              Load sample year
            </Button>
            <Link href="/upload" className="inline-flex h-8 items-center rounded-lg border px-2.5 text-sm">
              Upload statement
            </Link>
          </div>
        </section>
      ) : null}

      {summary.cashToClassify.length > 0 ? (
        <section className="rounded-2xl border border-chart-2/50 bg-chart-2/10 px-5 py-4 text-sm">
          <p className="font-medium">Cash still needs a label</p>
          <p className="mt-1 text-muted-foreground">These withdrawals are not in spent or saved until you say whether the cash was spent or kept.</p>
          <ul className="mt-3 space-y-1">
            {summary.cashToClassify.map((entry) => (
              <li key={entry.id} className="flex justify-between gap-3">
                <span>{entry.name}</span>
                <span className="tabular-nums">{formatEUR(Math.abs(entry.amount))}</span>
              </li>
            ))}
          </ul>
          <Link href={`/entries?month=${month}`} className="mt-3 inline-block text-sm font-medium">
            Label them in Entries
          </Link>
        </section>
      ) : null}

      <section className="overflow-hidden rounded-3xl border bg-card shadow-sm">
        <div className="grid lg:grid-cols-[1.35fr_0.85fr]">
          <div className="p-6 sm:p-8">
            <p className="text-sm font-medium text-muted-foreground">{summary.savings >= 0 ? "Saved this month" : "Short this month"}</p>
            <p
              className={
                summary.savings >= 0
                  ? "mt-3 text-5xl font-semibold tracking-tight text-[oklch(0.42_0.12_160)] tabular-nums sm:text-6xl dark:text-[oklch(0.82_0.14_160)]"
                  : "mt-3 text-5xl font-semibold tracking-tight text-destructive tabular-nums sm:text-6xl"
              }
            >
              {formatEUR(summary.savings)}
            </p>
            <p className="mt-4 max-w-md text-base text-foreground/80">
              {formatEUR(summary.income)} came in. {formatEUR(summary.expenses)} went out.
              {keptShare !== null && summary.savings >= 0 ? ` You kept ${keptShare}% of what came in.` : null}
            </p>
            {compared ? (
              <p className="mt-2 text-sm text-muted-foreground">
                {summary.savings === previous.savings
                  ? `Same as ${shortMonth(shiftMonth(month, -1))}.`
                  : summary.savings > previous.savings
                    ? `${formatEUR(summary.savings - previous.savings)} more kept than ${shortMonth(shiftMonth(month, -1))}.`
                    : `${formatEUR(previous.savings - summary.savings)} less kept than ${shortMonth(shiftMonth(month, -1))}.`}
              </p>
            ) : null}
            <SplitBar spent={summary.expenses} kept={Math.max(0, summary.savings)} income={summary.income} />
          </div>
          <div className="grid border-t sm:grid-cols-2 lg:grid-cols-1 lg:border-t-0 lg:border-l">
            <div className="p-6 sm:p-8">
              <p className="text-sm text-muted-foreground">Spent</p>
              <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{formatEUR(summary.expenses)}</p>
              <p className="mt-2 text-sm text-muted-foreground">
                {biggest ? `Most of it was ${biggest.section}.` : "No spending in this month."}
                {summary.unpaid.length > 0 ? ` ${summary.unpaid.length} still unpaid.` : null}
              </p>
            </div>
            <div className="border-t p-6 sm:border-t-0 sm:border-l sm:p-8 lg:border-t lg:border-l-0">
              <p className="text-sm text-muted-foreground">Came in</p>
              <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{formatEUR(summary.income)}</p>
              <ul className="mt-3 space-y-1.5 text-sm">
                {incomeLines.slice(0, 5).map((entry) => (
                  <li key={entry.id} className="flex justify-between gap-3">
                    <span className="truncate text-muted-foreground">{entry.name}</span>
                    <span className="shrink-0 tabular-nums">{formatEUR(entry.amount)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[1.35fr_0.85fr]">
        <section className="rounded-3xl border bg-card p-6 shadow-sm sm:p-8">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-semibold tracking-tight">Where it went</h2>
            <Link href={`/entries?month=${month}`} className="text-sm text-muted-foreground hover:text-foreground">
              All lines
            </Link>
          </div>
          {places.length === 0 ? <p className="mt-6 text-sm text-muted-foreground">No expenses in this month.</p> : null}
          <div className="mt-6 space-y-7">
            {places.map((place) => (
              <div key={place.section}>
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="font-medium">{place.section}</h3>
                  <span className="tabular-nums">{formatEUR(place.amount)}</span>
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-foreground/80"
                    style={{ width: `${summary.expenses > 0 ? Math.max(4, (place.amount / summary.expenses) * 100) : 0}%` }}
                  />
                </div>
                <ul className="mt-3 space-y-1.5">
                  {place.lines.map((line) => (
                    <li key={line.name} className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate text-muted-foreground">
                        {line.name}
                        {line.count > 1 ? <span className="text-muted-foreground/80"> · {line.count}</span> : null}
                        {line.unpaid ? <span className="text-destructive"> · unpaid</span> : null}
                      </span>
                      <span className="shrink-0 tabular-nums">{formatEUR(line.amount)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-3xl border bg-card p-6 shadow-sm sm:p-8">
          <h2 className="text-lg font-semibold tracking-tight">Subscriptions</h2>
          <p className="mt-2 text-4xl font-semibold tracking-tight tabular-nums">{formatEUR(subscriptionTotal)}</p>
          <p className="mt-1 text-sm text-muted-foreground">a month, from the amounts already filled in. Grocery is itemized under Where it went.</p>
          <ul className="mt-6 divide-y">
            {known.map((item) => (
              <SubscriptionRow key={item.id} item={item} entries={data.entries} categories={data.categories} month={month} />
            ))}
          </ul>
          {missing.length > 0 ? (
            <details className="mt-4">
              <summary className="cursor-pointer text-sm text-muted-foreground">{missing.length} still need an amount</summary>
              <ul className="mt-3 divide-y">
                {missing.map((item) => (
                  <SubscriptionRow key={item.id} item={item} entries={data.entries} categories={data.categories} month={month} />
                ))}
              </ul>
            </details>
          ) : null}
          {summary.unpaid.length > 0 ? (
            <div className="mt-6 rounded-2xl bg-muted/70 p-4">
              <p className="text-sm font-medium">Still open this month</p>
              <ul className="mt-2 space-y-1 text-sm">
                {summary.unpaid.map((entry) => (
                  <li key={entry.id} className="flex justify-between gap-3">
                    <span>{entry.name}</span>
                    <span className="tabular-nums">{formatEUR(Math.abs(entry.amount))}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <Link href="/recurring" className="mt-5 inline-block text-sm font-medium text-primary">
            Edit subscriptions
          </Link>
        </section>
      </div>

      <BarChartCard
        className="rounded-3xl p-6 shadow-sm sm:p-8"
        title={`${year}, month by month`}
        aboveLabel="Income"
        belowLabel="Expenses"
        step={1000}
        formatTick={tick}
        data={yearly.months.map((item) => ({ label: shortMonth(item.month), above: item.income, below: item.expenses }))}
        action={
          <Link href={`/year?year=${year}`} className="text-sm text-primary">
            Year
          </Link>
        }
      />

      <details className="rounded-3xl border bg-card shadow-sm">
        <summary className="cursor-pointer px-6 py-4 text-sm font-medium">Sheet lines for {formatMonth(month)}</summary>
        <div className="border-t px-2 py-2 sm:px-4">
          <SheetMonth entries={data.entries} categories={data.categories} month={month} embedded />
        </div>
      </details>

      <details className="rounded-3xl border bg-card shadow-sm">
        <summary className="cursor-pointer px-6 py-4 text-sm font-medium">Balances and monthly budget</summary>
        <div className="grid gap-6 border-t p-6 lg:grid-cols-2">
          <div>
            <p className="text-sm text-muted-foreground">
              Average month this year is {formatEUR(average)}.
              {budget > 0 ? ` Budget left this month: ${formatEUR(budget - summary.expenses)}.` : " No monthly budget yet."}
            </p>
            <form
              className="mt-3 flex flex-wrap items-end gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                const value = Number(limit);
                if (Number.isFinite(value) && value >= 0) void saveBudget(year, value);
              }}
            >
              <label className="text-sm text-muted-foreground">
                Budget for {year}
                <input className={`${inputClass} mt-1 block w-36`} inputMode="decimal" value={limit} onChange={(event) => setLimit(event.target.value)} />
              </label>
              <Button type="submit" variant="outline" size="sm">
                Save budget
              </Button>
            </form>
          </div>
          <ul className="space-y-3 text-sm">
            {data.accounts.map((account) => {
              const balance = balanceAsOf(data.balances, account.name, month);
              return (
                <li key={account.id}>
                  <div className="flex justify-between gap-3">
                    <span>{account.name}</span>
                    <span className="font-medium tabular-nums">{balance ? formatEUR(balance.balance) : "No statement yet"}</span>
                  </div>
                  <form
                    className="mt-1 flex gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const value = Number(balanceDrafts[account.name]);
                      if (Number.isFinite(value)) void saveBalance(account.name, monthEnd(month), value);
                    }}
                  >
                    <input
                      aria-label={`${account.name} balance`}
                      className={inputClass + " w-full"}
                      placeholder="Set balance"
                      value={balanceDrafts[account.name] ?? ""}
                      onChange={(event) => setBalanceDrafts((current) => ({ ...current, [account.name]: event.target.value }))}
                    />
                    <Button type="submit" size="sm" variant="outline">
                      Set
                    </Button>
                  </form>
                </li>
              );
            })}
          </ul>
          {mode === "demo" ? <p className="text-xs text-muted-foreground lg:col-span-2">Sample closing balances, not computed from the rows.</p> : null}
        </div>
      </details>
    </div>
  );
}

function SplitBar({ spent, kept, income }: { spent: number; kept: number; income: number }) {
  const base = Math.max(income, spent + kept, 1);
  const spentWidth = Math.min(100, (spent / base) * 100);
  const keptWidth = Math.min(100 - spentWidth, (kept / base) * 100);
  return (
    <div className="mt-8 max-w-lg">
      <div className="flex h-2.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={`Spent ${formatEUR(spent)}, kept ${formatEUR(kept)}`}>
        <div className="h-full bg-foreground/75" style={{ width: `${spentWidth}%` }} />
        <div className="h-full bg-[oklch(0.55_0.12_160)]" style={{ width: `${keptWidth}%` }} />
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted-foreground">
        <span>Spent</span>
        <span>Kept</span>
      </div>
    </div>
  );
}

function SubscriptionRow({
  item,
  entries,
  categories,
  month,
}: {
  item: RecurringItem;
  entries: Entry[];
  categories: Category[];
  month: string;
}) {
  const charge = chargeThisMonth(item.name, entries, month);
  const status = item.amount === null ? "Needs amount" : !charge ? "Not this month" : charge.paid ? "Paid" : "Unpaid";
  return (
    <li className="flex items-baseline justify-between gap-3 py-2.5 text-sm">
      <span className="min-w-0">
        <span className="block truncate font-medium">{item.name}</span>
        <span className={status === "Unpaid" || status === "Needs amount" ? "text-destructive" : "text-muted-foreground"}>{status}</span>
      </span>
      <span className="shrink-0 tabular-nums">{item.amount === null ? "—" : formatEUR(item.amount)}</span>
      <span className="sr-only">{categoryBySlug(item.categorySlug, categories)?.name}</span>
    </li>
  );
}
