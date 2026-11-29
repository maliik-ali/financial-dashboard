"use client";

import type { ReactNode } from "react";
import { categoryBySlug, type Category } from "@/lib/categories";
import { countsAsExpense, countsAsIncome } from "@/lib/finance/aggregate";
import { formatEUR } from "@/lib/money";
import type { Entry } from "@/lib/types";
import { Badge } from "@/components/ui/badge";

const EXPENSE_SECTIONS = [
  "Autodebit",
  "One Time Bills/Payment",
  "Business Payments",
  "Berlin Apt Payments",
  "Shopping",
  "Car",
  "Tour/Outing",
] as const;

function money(rows: Entry[]) {
  return rows.reduce((sum, entry) => sum + Math.abs(entry.amount), 0);
}

export function SheetMonth({
  entries,
  categories,
  month,
  embedded = false,
}: {
  entries: Entry[];
  categories: Category[];
  month: string;
  embedded?: boolean;
}) {
  const rows = entries.filter((entry) => entry.occurredOn.startsWith(month) && !entry.ignored && entry.categorySlug !== "transfer");
  const inSection = (section: string) =>
    rows.filter((entry) => categoryBySlug(entry.categorySlug, categories)?.section === section);
  const autodebit = inSection("Autodebit").filter((entry) => entry.categorySlug !== "grocery");
  const grocery = rows.filter((entry) => entry.categorySlug === "grocery" && countsAsExpense(entry, categories));
  const groceryTotal = money(grocery);
  const income = rows.filter((entry) => countsAsIncome(entry, categories));
  const expenses = rows.filter((entry) => countsAsExpense(entry, categories));
  const incomeTotal = income.reduce((sum, entry) => sum + entry.amount, 0);
  const expenseTotal = money(expenses);
  const stores = [...new Set(grocery.map((entry) => entry.name))].sort();

  return (
    <section className={embedded ? "p-2 text-card-foreground" : "rounded-xl border bg-card p-4 text-card-foreground shadow-sm"}>
      {embedded ? null : <h2 className="text-base font-medium">Month sheet</h2>}
      <p className="mb-4 text-sm text-muted-foreground">Same blocks as Monthly Expenses: Autodebit, grocery by store, the other expense sections, income, and the summary.</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <SheetBlock title="Autodebit" total={money(autodebit) + groceryTotal}>
          {autodebit.map((entry) => (
            <Line key={entry.id} name={entry.name} amount={Math.abs(entry.amount)} paid={entry.paid} />
          ))}
          <Line name="Grocery" amount={groceryTotal} paid />
        </SheetBlock>
        <SheetBlock title="Grocery" total={groceryTotal}>
          {stores.map((store) => {
            const lines = grocery.filter((entry) => entry.name === store);
            return (
              <div key={store} className="mb-2">
                <p className="text-xs font-medium text-muted-foreground">{store}</p>
                {lines.map((entry) => (
                  <Line key={entry.id} name={entry.counterparty || store} amount={Math.abs(entry.amount)} paid={entry.paid} />
                ))}
              </div>
            );
          })}
        </SheetBlock>
        {EXPENSE_SECTIONS.filter((section) => section !== "Autodebit").map((section) => {
          const lines = inSection(section);
          if (lines.length === 0) return null;
          return (
            <SheetBlock key={section} title={section} total={money(lines)}>
              {lines.map((entry) => (
                <Line key={entry.id} name={entry.name} amount={Math.abs(entry.amount)} paid={entry.paid} />
              ))}
            </SheetBlock>
          );
        })}
        <SheetBlock title="Income" total={incomeTotal}>
          {income.map((entry) => (
            <Line key={entry.id} name={entry.name} amount={entry.amount} paid={entry.paid} />
          ))}
        </SheetBlock>
      </div>
      <div className="mt-4 grid gap-1 rounded-lg bg-muted/60 p-3 text-sm">
        <Summary label="Autodebit" amount={money(autodebit) + groceryTotal} />
        {EXPENSE_SECTIONS.filter((section) => section !== "Autodebit" && inSection(section).length > 0).map((section) => (
          <Summary key={section} label={section} amount={money(inSection(section))} />
        ))}
        <Summary label="Grand Total Expense" amount={expenseTotal} strong />
        <Summary label="Total Income" amount={incomeTotal} strong />
        <Summary label="Savings (income − expenses)" amount={incomeTotal - expenseTotal} strong />
      </div>
    </section>
  );
}

function SheetBlock({ title, total, children }: { title: string; total: number; children: ReactNode }) {
  return (
    <div className="rounded-lg border p-3">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="font-medium">{title}</h3>
        <span className="tabular-nums">{formatEUR(total)}</span>
      </div>
      <div className="space-y-1">{children}</div>
    </div>
  );
}

function Line({ name, amount, paid }: { name: string; amount: number; paid: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <span className="min-w-0 truncate">
        {name} {paid ? null : <Badge variant="destructive">Unpaid</Badge>}
      </span>
      <span className="shrink-0 tabular-nums">{formatEUR(amount)}</span>
    </div>
  );
}

function Summary({ label, amount, strong = false }: { label: string; amount: number; strong?: boolean }) {
  return (
    <div className={strong ? "flex justify-between gap-3 font-medium" : "flex justify-between gap-3 text-muted-foreground"}>
      <span>{label}</span>
      <span className="tabular-nums">{formatEUR(amount)}</span>
    </div>
  );
}
