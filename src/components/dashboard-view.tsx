"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { balanceAsOf, summarizeYear } from "@/lib/finance/aggregate";
import { buildMonthOverview, type MonthOverview, type SectionLine } from "@/lib/finance/month-overview";
import { formatEUR, formatMonth, monthEnd, shiftMonth, shortMonth } from "@/lib/money";
import { BarChartCard } from "@/components/werkui/bar-chart-card";
import { GradientText } from "@/components/werkui/gradient-text";
import { useFinance } from "@/components/finance-provider";
import { MonthSwitcher, useMonth } from "@/components/month-switcher";
import { IncomeLines, NeedsInput, Subscriptions } from "@/components/month-overview";
import { SheetMonth } from "@/components/sheet-month";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/controls";
import { cn } from "@/lib/utils";

/** Card style from the Elegant frame: white, 20px radius, soft orange shadow. */
const card = "rounded-[20px] bg-white p-5 shadow-[0_0_4px_0_rgb(255_142_41/0.1)] md:p-[25px]";

/** Sheet categories in the order of the Monthly Expenses sheet. Shown even when a month has €0. */
const CATEGORY_CARDS = [
  "Autodebit",
  "Grocery",
  "One Time Bills/Payment",
  "Shopping",
  "Business Payments",
  "Berlin Apt Payments",
  "Car",
  "Tour/Outing",
  "Cash",
] as const;

/** Frame palette: green, blue, red, orange, light orange, dark, grey. */
const PALETTE = ["#ff8e29", "#27d095", "#67cadf", "#f54f5f", "#ffb069", "#ffc794", "#050f24", "#6f757e", "#ffe7d1"];

function tick(value: number) {
  const absolute = Math.abs(value);
  const label = absolute >= 1000 ? `${Math.round(absolute / 100) / 10}k` : String(absolute);
  if (value > 0) return `+${label}`;
  if (value < 0) return `−${label}`;
  return "0";
}

type CategoryRow = { title: string; amount: number; lines: SectionLine[] };

function categoryRows(overview: MonthOverview): CategoryRow[] {
  return CATEGORY_CARDS.map((title) => {
    if (title === "Grocery") {
      return {
        title,
        amount: overview.grocery.total,
        lines: overview.grocery.stores.map((store) => ({ name: store.store, amount: store.amount, paid: true, count: store.count })),
      };
    }
    const section = overview.sections.find((item) => item.section === title);
    if (title === "Autodebit") {
      // The overview folds grocery into Autodebit; the Grocery row shows it separately.
      const lines = (section?.lines ?? []).filter((line) => line.name !== "Grocery");
      return { title, amount: Math.round(((section?.amount ?? 0) - overview.grocery.total) * 100) / 100, lines };
    }
    return { title, amount: section?.amount ?? 0, lines: section?.lines ?? [] };
  });
}

function percentChange(current: number, previous: number | null) {
  if (previous === null || previous === 0) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 100);
}

/** One of the three stat tiles at the top of the frame. */
function StatTile({
  title,
  value,
  change,
  color,
  icon,
  period,
  invert,
}: {
  title: string;
  value: string;
  change: number | null;
  color: string;
  icon: ReactNode;
  period: string;
  /** For expenses: a rise is bad, so the colour flips. */
  invert?: boolean;
}) {
  const up = change !== null && change >= 0;
  const good = invert ? !up : up;
  return (
    <div className="relative h-[110px] overflow-hidden rounded-[20px] bg-white shadow-[0_0_4px_0_rgb(255_142_41/0.1)]">
      <div className="absolute left-[20px] top-[20px] flex h-[70px] w-[calc(100%-40px)] items-center gap-[20px]">
        <div className="grid size-[70px] shrink-0 place-items-center rounded-[10px]" style={{ backgroundColor: color }}>
          {icon}
        </div>
        <div className="flex min-w-0 flex-col gap-[5px]">
          <p className="font-['IBM_Plex_Sans'] text-[16px] font-medium">{title}</p>
          <p className="truncate font-['Poppins'] text-[14px] text-[#6f757e] tabular-nums">{value}</p>
          {change === null ? (
            <p className="font-['Poppins'] text-[12px] text-[#6f757e]">No previous month</p>
          ) : (
            <p className={cn("flex items-center gap-[8px] font-['Poppins'] text-[12px]", good ? "text-[#ff8e29]" : "text-[#f54f5f]")}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/design/icon-increase.svg" alt="" width={18} height={18} className={cn("size-[18px]", !up && "rotate-180")} />
              {change >= 0 ? "+" : ""}
              {change}% {period}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function DesignIcon({ src, alt = "" }: { src: string; alt?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} width={32} height={32} className="size-8" />;
}

function SpendingDonut({ rows }: { rows: CategoryRow[] }) {
  const data = rows.filter((row) => row.amount > 0).map((row, index) => ({ name: row.title, value: row.amount, color: PALETTE[index % PALETTE.length] }));
  const total = data.reduce((sum, item) => sum + item.value, 0);
  return (
    <section className={card} aria-labelledby="donut-title">
      <div className="flex items-center justify-between">
        <h2 id="donut-title" className="font-['IBM_Plex_Sans'] text-[16px] font-medium">
          Where it went
        </h2>
      </div>
      {data.length === 0 ? (
        <p className="mt-6 text-sm text-[#6f757e]">Nothing spent this month.</p>
      ) : (
        <>
          <div className="relative mx-auto mt-4 h-[220px] w-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data} dataKey="value" nameKey="name" innerRadius={70} outerRadius={100} paddingAngle={2} stroke="none">
                  {data.map((item) => (
                    <Cell key={item.name} fill={item.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(value) => formatEUR(Number(value))} />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
              <div>
                <p className="font-['IBM_Plex_Sans'] text-[22.78px] font-bold tabular-nums">{formatEUR(total)}</p>
                <p className="font-['Poppins'] text-[12px] text-[#6f757e]">spent</p>
              </div>
            </div>
          </div>
          <ul className="mt-4 space-y-3">
            {data.map((item) => (
              <li key={item.name} className="flex items-center justify-between gap-3 font-['Poppins'] text-[14px]">
                <span className="flex min-w-0 items-center gap-2 text-[#6f757e]">
                  <span className="size-[10px] shrink-0 rounded-full" style={{ backgroundColor: item.color }} />
                  <span className="truncate">{item.name}</span>
                </span>
                <span className="shrink-0 tabular-nums">{total > 0 ? `${Math.round((item.value / total) * 100)}%` : "0%"}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function CategoriesTable({ rows }: { rows: CategoryRow[] }) {
  return (
    <section className={card} aria-labelledby="categories-title">
      <h2 id="categories-title" className="font-['IBM_Plex_Sans'] text-[20.25px] font-medium">
        Categories
      </h2>
      <div className="mt-5 overflow-x-auto">
        <table className="w-full min-w-[480px] border-separate border-spacing-0 font-['Poppins'] text-[14px]">
          <thead>
            <tr className="font-['IBM_Plex_Sans'] text-[16px] font-medium text-[#050f24]">
              <th scope="col" className="border-b border-[#e1e1e1] pb-3 text-left font-medium">
                Category
              </th>
              <th scope="col" className="border-b border-[#e1e1e1] pb-3 text-right font-medium">
                Items
              </th>
              <th scope="col" className="border-b border-[#e1e1e1] pb-3 text-right font-medium">
                Amount
              </th>
              <th scope="col" className="border-b border-[#e1e1e1] pb-3 text-right font-medium">
                Share
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const total = rows.reduce((sum, item) => sum + item.amount, 0);
              return (
                <tr key={row.title} className="text-[#6f757e]">
                  <td className="border-b border-[#f0e6dc] py-3 text-[#050f24]">{row.title}</td>
                  <td className="border-b border-[#f0e6dc] py-3 text-right tabular-nums">{row.lines.length}</td>
                  <td className="border-b border-[#f0e6dc] py-3 text-right tabular-nums">{row.amount > 0 ? formatEUR(row.amount) : "—"}</td>
                  <td className="border-b border-[#f0e6dc] py-3 text-right tabular-nums">{row.amount > 0 && total > 0 ? `${Math.round((row.amount / total) * 100)}%` : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function DashboardView() {
  const { data, saveBalance, seedDemo, loading, error } = useFinance();
  const { month } = useMonth();
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  if (loading) return <p className="text-sm text-[#6f757e]">Loading…</p>;
  if (error) {
    return (
      <div className={card}>
        <h1 className="font-heading text-xl font-medium">The ledger could not be loaded</h1>
        <p className="mt-2 text-sm text-[#6f757e]">{error}</p>
        <p className="mt-2 text-sm text-[#6f757e]">Check SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the Vercel environment.</p>
      </div>
    );
  }

  const overview = buildMonthOverview(data.entries, data.categories, data.recurring, month);
  const previous = data.entries.length > 0 ? buildMonthOverview(data.entries, data.categories, data.recurring, shiftMonth(month, -1)) : null;
  const hasPrevious = previous?.hasData ?? false;
  const rows = categoryRows(overview);
  const year = Number(month.slice(0, 4));
  const yearly = summarizeYear(data.entries, data.categories, year);

  return (
    <div className="flex flex-col gap-[30px]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-['Poppins'] text-[14px] text-[#6f757e]">Dashboard</p>
          <h2 className="font-['IBM_Plex_Sans'] text-[24px] font-medium">
            <GradientText>{formatMonth(month)}</GradientText>
          </h2>
        </div>
        <MonthSwitcher month={month} />
      </div>

      {data.entries.length === 0 ? (
        <div className={card}>
          <h2 className="font-heading text-lg font-medium">No entries yet</h2>
          <p className="mt-2 max-w-xl text-sm text-[#6f757e]">
            Upload a monthly bank statement to fill this page. Until then nothing is invented: every figure here comes from a saved entry.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/upload" className="inline-flex h-9 items-center rounded-full bg-[#ff8e29] px-4 text-sm font-medium text-white">
              Upload statement
            </Link>
            <Button type="button" variant="outline" onClick={() => seedDemo()}>
              Preview with a fictional sample year
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="grid gap-[30px] md:grid-cols-3">
            <StatTile
              title={overview.saved < 0 ? "Overspent" : "Savings"}
              value={formatEUR(overview.saved)}
              change={hasPrevious ? percentChange(overview.saved, previous!.saved) : null}
              color="#27d095"
              icon={<DesignIcon src="/design/icon-sale.svg" />}
              period="last month"
            />
            <StatTile
              title="Income"
              value={formatEUR(overview.income)}
              change={hasPrevious ? percentChange(overview.income, previous!.income) : null}
              color="#67cadf"
              icon={<DesignIcon src="/design/icon-dollar.svg" />}
              period="last month"
            />
            <StatTile
              title="Expenses"
              value={formatEUR(overview.spent)}
              change={hasPrevious ? percentChange(overview.spent, previous!.spent) : null}
              color="#f54f5f"
              icon={<DesignIcon src="/design/icon-customer.svg" />}
              period="last month"
              invert
            />
          </div>

          <NeedsInput overview={overview} />

          <div className="grid gap-[30px] xl:grid-cols-[2fr_1fr]">
            <BarChartCard
              title={`${year}: income and expenses by month`}
              aboveLabel="Income"
              belowLabel="Expenses"
              step={1000}
              formatTick={tick}
              data={yearly.months.map((item) => ({ label: shortMonth(item.month), above: item.income, below: item.expenses }))}
              action={
                <Link href={`/year?year=${year}`} className="text-sm text-[#ff8e29]">
                  Year overview
                </Link>
              }
            />
            <SpendingDonut rows={rows} />
          </div>

          <div className="grid gap-[30px] xl:grid-cols-[2fr_1fr]">
            <CategoriesTable rows={rows} />
            <div className="flex flex-col gap-[30px]">
              <IncomeLines overview={overview} />
              <Subscriptions overview={overview} />
            </div>
          </div>

          <section className={card} aria-labelledby="balances-label">
            <h2 id="balances-label" className="font-['IBM_Plex_Sans'] text-[16px] font-medium">
              Account balances from statements
            </h2>
            <ul className="mt-3 grid gap-4 md:grid-cols-3">
              {data.accounts.length === 0 ? <li className="text-sm text-[#6f757e]">Balances appear after the first statement is saved.</li> : null}
              {data.accounts.map((account) => {
                const balance = balanceAsOf(data.balances, account.name, month);
                return (
                  <li key={account.id} className="text-sm">
                    <p className="text-[#6f757e]">{account.name}</p>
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

          <details className={card}>
            <summary className="cursor-pointer font-['IBM_Plex_Sans'] text-[16px] font-medium">Sheet detail (same blocks as Monthly Expenses)</summary>
            <div className="mt-4">
              <SheetMonth entries={data.entries} categories={data.categories} month={month} />
            </div>
          </details>
        </>
      )}
    </div>
  );
}
