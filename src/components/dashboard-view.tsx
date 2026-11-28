"use client";

import { useState } from "react";
import Link from "next/link";
import { averageMonthlyExpenses, balanceAsOf, summarizeMonth, summarizeYear } from "@/lib/finance/aggregate";
import { categoryBySlug } from "@/lib/categories";
import { formatEUR, formatMonth, monthEnd, shortMonth } from "@/lib/money";
import { BarChartCard } from "@/components/werkui/bar-chart-card";
import { StatCard, StatCardGroup } from "@/components/werkui/stat-card";
import { CategoryDonut, GroceryLine } from "@/components/charts";
import { useFinance } from "@/components/finance-provider";
import { MonthSwitcher, useMonth } from "@/components/month-switcher";
import { Button } from "@/components/ui/button";
import { cardClass, inputClass } from "@/components/ui/controls";
import { Badge } from "@/components/ui/badge";
import { SheetMonth } from "@/components/sheet-month";

function tick(value: number) {
  const absolute = Math.abs(value);
  const label = absolute >= 1000 ? `${Math.round(absolute / 100) / 10}k` : String(absolute);
  if (value > 0) return `+${label}`;
  if (value < 0) return `−${label}`;
  return "0";
}

export function DashboardView() {
  const { data, saveBudget, saveBalance, seedDemo, mode } = useFinance();
  const { month } = useMonth();
  const summary = summarizeMonth(data.entries, data.categories, month);
  const year = Number(month.slice(0, 4));
  const yearly = summarizeYear(data.entries, data.categories, year);
  const average = averageMonthlyExpenses(data.entries, data.categories, year);
  const budget = data.budgets.find((item) => item.year === year)?.monthlyLimit ?? 0;
  const left = budget - summary.expenses;
  const [limit, setLimit] = useState(String(budget || ""));
  const [balanceDrafts, setBalanceDrafts] = useState<Record<string, string>>({});
  const recurringTotal = data.recurring
    .filter((item) => item.active && categoryBySlug(item.categorySlug, data.categories)?.kind === "expense")
    .reduce((sum, item) => sum + (item.amount ?? 0), 0);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">Malik Ali</p>
          <h1 className="text-2xl font-semibold tracking-tight">{formatMonth(month)}</h1>
        </div>
        <MonthSwitcher month={month} />
      </div>

      {data.entries.length === 0 ? (
        <div className={cardClass + " p-6"}>
          <h2 className="font-medium">No entries yet</h2>
          <p className="mt-2 max-w-xl text-sm text-muted-foreground">
            Upload an N26 Kontoauszug or import the Monthly Expenses sheet. A fictional sample year shows how the dashboard reads once there is data.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="button" onClick={() => seedDemo()}>
              Load sample year
            </Button>
            <Link href="/upload" className="inline-flex h-8 items-center rounded-lg border px-2.5 text-sm">
              Upload statement
            </Link>
          </div>
        </div>
      ) : null}

      {summary.cashToClassify.length > 0 ? (
        <div className="rounded-xl border border-chart-2/40 bg-chart-2/10 px-4 py-3 text-sm">
          <p className="font-medium">Cash to classify</p>
          <ul className="mt-2 space-y-1">
            {summary.cashToClassify.map((entry) => (
              <li key={entry.id}>
                {entry.name} {formatEUR(entry.amount)} — mark it cash savings or cash spending in Entries.
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <SheetMonth entries={data.entries} categories={data.categories} month={month} />

      <StatCardGroup>
        <StatCard label="Income" value={formatEUR(summary.income)} caption="Paid in this month" />
        <StatCard label="Expenses" value={formatEUR(summary.expenses)} caption="Includes unpaid planned items" />
        <StatCard label="Savings" value={formatEUR(summary.savings)} caption="Income minus expenses" />
        <StatCard
          label="Budget left"
          value={formatEUR(left)}
          caption={`Avg spend ${formatEUR(average)} · limit ${formatEUR(budget)}`}
          progress={budget > 0 ? Math.max(0, Math.min(100, (left / budget) * 100)) : undefined}
        />
      </StatCardGroup>

      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const value = Number(limit);
          if (Number.isFinite(value) && value >= 0) void saveBudget(year, value);
        }}
      >
        <label className="text-sm text-muted-foreground">
          Monthly budget for {year}
          <input className={`${inputClass} mt-1 block w-36`} inputMode="decimal" value={limit} onChange={(event) => setLimit(event.target.value)} />
        </label>
        <Button type="submit" variant="outline" size="sm">
          Save budget
        </Button>
      </form>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className={cardClass + " p-4"}>
          <h2 className="text-base font-medium">Category breakdown</h2>
          <CategoryDonut data={summary.byCategory.map((category) => ({ name: category.name, value: category.amount }))} />
        </section>
        <section className={cardClass + " p-4"}>
          <h2 className="text-base font-medium">Grocery trend</h2>
          <p className="text-sm text-muted-foreground">Edeka, Pathan, and Outing, summed.</p>
          <GroceryLine data={yearly.months.map((item) => ({ label: shortMonth(item.month), Grocery: item.grocery }))} />
        </section>
      </div>

      <BarChartCard
        title={`${year} income and expenses`}
        aboveLabel="Income"
        belowLabel="Expenses"
        step={1000}
        formatTick={tick}
        data={yearly.months.map((item) => ({ label: shortMonth(item.month), above: item.income, below: item.expenses }))}
        action={
          <Link href={`/year?year=${year}`} className="text-sm text-primary">
            Year overview
          </Link>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <section className={cardClass + " p-4"}>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-medium">Subscriptions</h2>
            <span className="text-sm font-medium tabular-nums">{formatEUR(recurringTotal)}</span>
          </div>
          <ul className="mt-3 space-y-2 text-sm">
            {data.recurring
              .filter((item) => item.active && categoryBySlug(item.categorySlug, data.categories)?.kind === "expense")
              .map((item) => (
                <li key={item.id} className="flex justify-between gap-3">
                  <span>{item.name}</span>
                  <span className="tabular-nums">{item.amount === null ? "Needs amount" : formatEUR(item.amount)}</span>
                </li>
              ))}
          </ul>
          <Link href="/recurring" className="mt-3 inline-block text-sm text-primary">
            Edit recurring
          </Link>
        </section>
        <section className={cardClass + " p-4"}>
          <h2 className="text-base font-medium">Still to pay</h2>
          {summary.unpaid.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">Nothing planned and unpaid.</p> : null}
          <ul className="mt-3 space-y-2 text-sm">
            {summary.unpaid.map((entry) => (
              <li key={entry.id} className="flex items-center justify-between gap-3">
                <span>
                  {entry.name} <Badge variant="outline">Unpaid</Badge>
                </span>
                <span className="tabular-nums">{formatEUR(Math.abs(entry.amount))}</span>
              </li>
            ))}
          </ul>
        </section>
        <section className={cardClass + " p-4"}>
          <h2 className="text-base font-medium">Statement balances</h2>
          <ul className="mt-3 space-y-3 text-sm">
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
          {mode === "demo" ? <p className="mt-3 text-xs text-muted-foreground">Sample closing balances, not computed from the rows.</p> : null}
        </section>
      </div>
    </div>
  );
}
