"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { summarizeYear } from "@/lib/finance/aggregate";
import { formatEUR, shortMonth } from "@/lib/money";
import { YearBars } from "@/components/charts";
import { useFinance } from "@/components/finance-provider";
import { StatCard, StatCardGroup } from "@/components/werkui/stat-card";
import { inputClass } from "@/components/ui/controls";

export function YearView() {
  const { data } = useFinance();
  const params = useSearchParams();
  const router = useRouter();
  const fallback = data.entries.at(-1)?.occurredOn.slice(0, 4) ?? "2026";
  const requested = params.get("year");
  const year = requested && /^\d{4}$/.test(requested) ? Number(requested) : Number(fallback);
  const summary = summarizeYear(data.entries, data.categories, year);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">Year overview</p>
          <h1 className="text-2xl font-semibold tracking-tight">{year}</h1>
        </div>
        <label className="text-sm text-muted-foreground">
          Year
          <input
            className={`${inputClass} mt-1 block`}
            type="number"
            min={2000}
            max={2100}
            value={year}
            onChange={(event) => router.push(`/year?year=${event.target.value}`)}
          />
        </label>
      </div>
      <StatCardGroup>
        <StatCard label="Income" value={formatEUR(summary.income)} caption={`${year} total`} />
        <StatCard label="Expenses" value={formatEUR(summary.expenses)} caption="Transfers excluded" />
        <StatCard label="Savings" value={formatEUR(summary.savings)} caption="Income minus expenses" />
      </StatCardGroup>
      <section className="rounded-xl border bg-card p-4 text-card-foreground shadow-sm">
        <h2 className="mb-2 text-base font-medium">Income, expenses, and savings</h2>
        <YearBars
          data={summary.months.map((month) => ({
            label: shortMonth(month.month),
            Income: month.income,
            Expenses: month.expenses,
            Savings: month.savings,
          }))}
        />
      </section>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-sm">
          <thead className="text-left text-muted-foreground">
            <tr className="border-b">
              <th className="px-3 py-2 font-medium">Month</th>
              <th className="px-3 py-2 font-medium">Income</th>
              <th className="px-3 py-2 font-medium">Expenses</th>
              <th className="px-3 py-2 font-medium">Savings</th>
              <th className="px-3 py-2 font-medium">Grocery</th>
            </tr>
          </thead>
          <tbody>
            {summary.months.map((month) => (
              <tr key={month.month} className="border-b last:border-0">
                <td className="px-3 py-2">
                  <a className="text-primary" href={`/dashboard?month=${month.month}`}>
                    {shortMonth(month.month)}
                  </a>
                </td>
                <td className="px-3 py-2 tabular-nums">{formatEUR(month.income)}</td>
                <td className="px-3 py-2 tabular-nums">{formatEUR(month.expenses)}</td>
                <td className="px-3 py-2 tabular-nums">{formatEUR(month.savings)}</td>
                <td className="px-3 py-2 tabular-nums">{formatEUR(month.grocery)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
