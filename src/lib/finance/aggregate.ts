import { categoryBySlug, type Category, type Kind } from "@/lib/categories";
import { round2 } from "@/lib/money";
import type { Balance, Entry } from "@/lib/types";

export function kindOf(slug: string, categories: Category[]): Kind {
  return categoryBySlug(slug, categories)?.kind ?? "expense";
}

export function countsAsIncome(entry: Entry, categories: Category[]) {
  if (entry.ignored) return false;
  return kindOf(entry.categorySlug, categories) === "income" && entry.amount > 0;
}

export function countsAsExpense(entry: Entry, categories: Category[]) {
  if (entry.ignored) return false;
  const kind = kindOf(entry.categorySlug, categories);
  if (kind === "expense") return true;
  return entry.categorySlug === "cash-spending";
}

export function inMonth(entry: Entry, month: string) {
  return entry.occurredOn.startsWith(month);
}

export type CategoryTotal = { slug: string; name: string; section: string; amount: number };

export type MonthSummary = {
  month: string;
  income: number;
  expenses: number;
  savings: number;
  grocery: number;
  byCategory: CategoryTotal[];
  unpaid: Entry[];
  cashToClassify: Entry[];
};

export function summarizeMonth(entries: Entry[], categories: Category[], month: string): MonthSummary {
  const rows = entries.filter((entry) => inMonth(entry, month));
  const income = round2(rows.filter((entry) => countsAsIncome(entry, categories)).reduce((sum, entry) => sum + entry.amount, 0));
  const expenseRows = rows.filter((entry) => countsAsExpense(entry, categories));
  const expenses = round2(expenseRows.reduce((sum, entry) => sum + Math.abs(entry.amount), 0));
  const grocery = round2(
    expenseRows
      .filter((entry) => entry.categorySlug === "grocery")
      .reduce((sum, entry) => sum + Math.abs(entry.amount), 0),
  );
  const totals = new Map<string, number>();
  for (const entry of expenseRows) {
    totals.set(entry.categorySlug, round2((totals.get(entry.categorySlug) ?? 0) + Math.abs(entry.amount)));
  }
  const byCategory = [...totals.entries()]
    .map(([slug, amount]) => {
      const category = categoryBySlug(slug, categories);
      return { slug, name: category?.name ?? slug, section: category?.section ?? "Expenses", amount };
    })
    .sort((a, b) => b.amount - a.amount);
  return {
    month,
    income,
    expenses,
    savings: round2(income - expenses),
    grocery,
    byCategory,
    unpaid: rows.filter((entry) => countsAsExpense(entry, categories) && !entry.paid),
    cashToClassify: rows.filter((entry) => entry.categorySlug === "cash-unclassified" && !entry.ignored),
  };
}

export function monthsInRange(entries: Entry[], year: number) {
  const keys = entries
    .filter((entry) => entry.occurredOn.startsWith(`${year}-`) && !entry.ignored)
    .map((entry) => entry.occurredOn.slice(0, 7));
  if (keys.length === 0) {
    return Array.from({ length: 12 }, (_, index) => `${year}-${String(index + 1).padStart(2, "0")}`);
  }
  const last = Math.max(...keys.map((key) => Number(key.slice(5, 7))));
  return Array.from({ length: last }, (_, index) => `${year}-${String(index + 1).padStart(2, "0")}`);
}

export function summarizeYear(entries: Entry[], categories: Category[], year: number) {
  const months = monthsInRange(entries, year).map((month) => summarizeMonth(entries, categories, month));
  const income = round2(months.reduce((sum, month) => sum + month.income, 0));
  const expenses = round2(months.reduce((sum, month) => sum + month.expenses, 0));
  return { months, income, expenses, savings: round2(income - expenses) };
}

export function averageMonthlyExpenses(entries: Entry[], categories: Category[], year: number) {
  const months = summarizeYear(entries, categories, year).months.filter((month) => month.expenses > 0);
  if (months.length === 0) return 0;
  return round2(months.reduce((sum, month) => sum + month.expenses, 0) / months.length);
}

export function balanceAsOf(balances: Balance[], accountName: string, month: string) {
  const end = `${month}-31`;
  return balances
    .filter((balance) => balance.accountName === accountName && balance.asOf.slice(0, 7) <= month && balance.asOf <= end)
    .sort((a, b) => a.asOf.localeCompare(b.asOf))
    .at(-1) ?? null;
}

export function availableMonths(entries: Entry[]) {
  return [...new Set(entries.map((entry) => entry.occurredOn.slice(0, 7)))].sort();
}
