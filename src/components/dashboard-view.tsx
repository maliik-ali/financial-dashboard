"use client";

import Link from "next/link";
import { useState } from "react";
import { balanceAsOf, summarizeYear } from "@/lib/finance/aggregate";
import { buildMonthOverview } from "@/lib/finance/month-overview";
import { formatEUR, formatMonth, monthEnd, shortMonth } from "@/lib/money";
import { BarChartCard } from "@/components/werkui/bar-chart-card";
import { useFinance } from "@/components/finance-provider";
import { MonthSwitcher, useMonth } from "@/components/month-switcher";
import { IncomeLines, NeedsInput, SavedHero, Subscriptions, WhereItWent } from "@/components/month-overview";
import { SheetMonth } from "@/components/sheet-month";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/controls";

const panel = "rounded-[20px] bg-card p-5 shadow-[0_0_4px_0_rgb(255_142_41/0.12)] md:p-7";

function tick(value: number) {
  const absolute = Math.abs(value);
  const label = absolute >= 1000 ? `${Math.round(absolute / 100) / 10}k` : String(absolute);
  if (value > 0) return `+${label}`;
  if (value < 0) return `−${label}`;
  return "0";
}

export function DashboardView() {
  const { data, saveBalance, seedDemo, loading, error } = useFinance();
  const { month } = useMonth();
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  if (loading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (error) {
    return (
      <div className={panel}>
        <h1 className="font-heading text-xl font-medium">The ledger could not be loaded</h1>
        <p className="mt-2 text-sm text-muted-foreground">{error}</p>
        <p className="mt-2 text-sm text-muted-foreground">Check SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the Vercel environment.</p>
      </div>
    );
  }

  const overview = buildMonthOverview(data.entries, data.categories, data.recurring, month);
  const year = Number(month.slice(0, 4));
  const yearly = summarizeYear(data.entries, data.categories, year);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-2xl font-medium">{formatMonth(month)}</h1>
        <MonthSwitcher month={month} />
      </div>

      {data.entries.length === 0 ? (
        <div className={panel}>
          <h2 className="font-heading text-lg font-medium">No entries yet</h2>
          <p className="mt-2 max-w-xl text-sm text-muted-foreground">
            Upload an N26 Kontoauszug or import the Monthly Expenses sheet. Until then nothing is invented: every figure here comes from a saved entry.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/upload" className="inline-flex h-9 items-center rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground">
              Upload statement
            </Link>
            <Button type="button" variant="outline" onClick={() => seedDemo()}>
              Preview with a fictional sample year
            </Button>
          </div>
        </div>
      ) : (
        <>
          <SavedHero overview={overview} />
          <NeedsInput overview={overview} />
          <div className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
            <WhereItWent overview={overview} />
            <div className="flex flex-col gap-5">
              <Subscriptions overview={overview} />
              <IncomeLines overview={overview} />
            </div>
          </div>

          <BarChartCard
            title={`${year}: income and expenses by month`}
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

          <section className={panel} aria-labelledby="balances-label">
            <h2 id="balances-label" className="font-heading text-lg font-medium">
              Account balances from statements
            </h2>
            <ul className="mt-3 grid gap-4 md:grid-cols-3">
              {data.accounts.length === 0 ? <li className="text-sm text-muted-foreground">Balances appear after the first statement is saved.</li> : null}
              {data.accounts.map((account) => {
                const balance = balanceAsOf(data.balances, account.name, month);
                return (
                  <li key={account.id} className="text-sm">
                    <p className="text-muted-foreground">{account.name}</p>
                    <p className="font-heading text-xl tabular-nums">{balance ? formatEUR(balance.balance) : "No statement yet"}</p>
                    <form
                      className="mt-2 flex gap-2"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const value = Number(drafts[account.name]?.replace(",", "."));
                        if (Number.isFinite(value)) void saveBalance(account.name, monthEnd(month), value);
                      }}
                    >
                      <input
                        aria-label={`${account.name} balance`}
                        className={inputClass + " w-full"}
                        placeholder="Set balance"
                        inputMode="decimal"
                        value={drafts[account.name] ?? ""}
                        onChange={(event) => setDrafts((current) => ({ ...current, [account.name]: event.target.value }))}
                      />
                      <Button type="submit" size="sm" variant="outline">
                        Set
                      </Button>
                    </form>
                  </li>
                );
              })}
            </ul>
          </section>

          <details className="group rounded-[20px] bg-card p-5 shadow-[0_0_4px_0_rgb(255_142_41/0.12)] md:p-7">
            <summary className="cursor-pointer font-heading text-lg font-medium">Sheet detail (same blocks as Monthly Expenses)</summary>
            <div className="mt-4">
              <SheetMonth entries={data.entries} categories={data.categories} month={month} />
            </div>
          </details>
        </>
      )}
    </div>
  );
}
