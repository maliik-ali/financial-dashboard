import { categoryBySlug, type Category } from "@/lib/categories";
import { countsAsExpense, countsAsIncome, inMonth } from "@/lib/finance/aggregate";
import { round2 } from "@/lib/money";
import type { Entry, RecurringItem } from "@/lib/types";

/** Expense sections in the order Malik's Monthly Expenses sheet lists them. */
export const SHEET_EXPENSE_SECTIONS = [
  "Autodebit",
  "One Time Bills/Payment",
  "Business Payments",
  "Berlin Apt Payments",
  "Shopping",
  "Car",
  "Tour/Outing",
  "Cash",
] as const;

export type SectionLine = { name: string; amount: number; paid: boolean; count: number };

export type SectionTotal = {
  section: string;
  amount: number;
  /** Share of total spent, 0..1 */
  share: number;
  unpaid: number;
  lines: SectionLine[];
};

export type StoreTotal = { store: string; amount: number; count: number };

export type SubscriptionStatus = "paid" | "planned" | "missing" | "needs-amount";

export type SubscriptionRow = {
  name: string;
  status: SubscriptionStatus;
  /** Amount from the statement/entry when present, else the recurring amount, else null. */
  amount: number | null;
  /** True when the row exists only as an entry (not in the recurring list). */
  unlisted: boolean;
};

export type SubscriptionSummary = {
  rows: SubscriptionRow[];
  total: number;
  paid: number;
  missing: number;
  needsAmount: number;
};

export type MonthOverview = {
  month: string;
  hasData: boolean;
  income: number;
  incomeLines: SectionLine[];
  spent: number;
  spentUnpaid: number;
  saved: number;
  sections: SectionTotal[];
  grocery: { total: number; stores: StoreTotal[] };
  subscriptions: SubscriptionSummary;
  cashToClassify: Entry[];
  needsReview: number;
};

function normalize(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9äöüß]+/g, " ").trim();
}

function groupLines(entries: Entry[], sign: 1 | -1 = 1): SectionLine[] {
  const map = new Map<string, SectionLine>();
  for (const entry of entries) {
    const key = entry.name.trim() || "Unnamed";
    const amount = sign === 1 ? Math.abs(entry.amount) : entry.amount;
    const current = map.get(key);
    if (current) {
      current.amount = round2(current.amount + amount);
      current.paid = current.paid && entry.paid;
      current.count += 1;
    } else {
      map.set(key, { name: key, amount: round2(amount), paid: entry.paid, count: 1 });
    }
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount);
}

export function summarizeSubscriptions(
  recurring: RecurringItem[],
  autodebitEntries: Entry[],
): SubscriptionSummary {
  const used = new Set<string>();
  const rows: SubscriptionRow[] = [];
  const byName = new Map<string, Entry[]>();
  for (const entry of autodebitEntries) {
    const key = normalize(entry.name);
    byName.set(key, [...(byName.get(key) ?? []), entry]);
  }

  for (const item of recurring.filter((candidate) => candidate.active)) {
    const key = normalize(item.name);
    const matches = byName.get(key) ?? [];
    if (matches.length > 0) {
      used.add(key);
      const amount = round2(matches.reduce((sum, entry) => sum + Math.abs(entry.amount), 0));
      const paid = matches.every((entry) => entry.paid);
      rows.push({ name: item.name, status: paid ? "paid" : "planned", amount, unlisted: false });
    } else if (item.amount === null) {
      rows.push({ name: item.name, status: "needs-amount", amount: null, unlisted: false });
    } else {
      rows.push({ name: item.name, status: "missing", amount: item.amount, unlisted: false });
    }
  }

  // Autodebit lines on the statement that are not in the recurring list yet.
  for (const [key, entries] of byName) {
    if (used.has(key)) continue;
    const amount = round2(entries.reduce((sum, entry) => sum + Math.abs(entry.amount), 0));
    rows.push({
      name: entries[0].name,
      status: entries.every((entry) => entry.paid) ? "paid" : "planned",
      amount,
      unlisted: true,
    });
  }

  const sum = (filter: (row: SubscriptionRow) => boolean) =>
    round2(rows.filter(filter).reduce((total, row) => total + (row.amount ?? 0), 0));

  return {
    rows,
    total: sum(() => true),
    paid: sum((row) => row.status === "paid"),
    missing: sum((row) => row.status === "missing" || row.status === "planned"),
    needsAmount: rows.filter((row) => row.status === "needs-amount").length,
  };
}

export function buildMonthOverview(
  entries: Entry[],
  categories: Category[],
  recurring: RecurringItem[],
  month: string,
): MonthOverview {
  const rows = entries.filter((entry) => inMonth(entry, month) && !entry.ignored);
  const expenseRows = rows.filter((entry) => countsAsExpense(entry, categories));
  const incomeRows = rows.filter((entry) => countsAsIncome(entry, categories));

  const sectionOf = (entry: Entry) => {
    const section = categoryBySlug(entry.categorySlug, categories)?.section ?? "One Time Bills/Payment";
    return section === "Grocery" ? "Autodebit" : section;
  };

  const spent = round2(expenseRows.reduce((sum, entry) => sum + Math.abs(entry.amount), 0));
  const income = round2(incomeRows.reduce((sum, entry) => sum + entry.amount, 0));

  const sections: SectionTotal[] = SHEET_EXPENSE_SECTIONS.map((section) => {
    const inSection = expenseRows.filter((entry) => sectionOf(entry) === section);
    const groceryRows = inSection.filter((entry) => entry.categorySlug === "grocery");
    const other = inSection.filter((entry) => entry.categorySlug !== "grocery");
    const lines = groupLines(other);
    if (groceryRows.length > 0) {
      // The sheet rolls grocery into Autodebit as a single "Grocery" line.
      const total = round2(groceryRows.reduce((sum, entry) => sum + Math.abs(entry.amount), 0));
      lines.push({ name: "Grocery", amount: total, paid: groceryRows.every((entry) => entry.paid), count: groceryRows.length });
      lines.sort((a, b) => b.amount - a.amount);
    }
    const amount = round2(inSection.reduce((sum, entry) => sum + Math.abs(entry.amount), 0));
    const unpaid = round2(inSection.filter((entry) => !entry.paid).reduce((sum, entry) => sum + Math.abs(entry.amount), 0));
    return { section, amount, share: spent > 0 ? amount / spent : 0, unpaid, lines };
  })
    .filter((section) => section.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const groceryRows = expenseRows.filter((entry) => entry.categorySlug === "grocery");
  const stores = new Map<string, StoreTotal>();
  for (const entry of groceryRows) {
    const store = entry.name.trim() || "Grocery";
    const current = stores.get(store) ?? { store, amount: 0, count: 0 };
    current.amount = round2(current.amount + Math.abs(entry.amount));
    current.count += 1;
    stores.set(store, current);
  }

  const autodebitEntries = expenseRows.filter(
    (entry) => sectionOf(entry) === "Autodebit" && entry.categorySlug !== "grocery",
  );

  return {
    month,
    hasData: rows.length > 0,
    income,
    incomeLines: groupLines(incomeRows, -1).map((line) => ({ ...line })),
    spent,
    spentUnpaid: round2(expenseRows.filter((entry) => !entry.paid).reduce((sum, entry) => sum + Math.abs(entry.amount), 0)),
    saved: round2(income - spent),
    sections,
    grocery: {
      total: round2(groceryRows.reduce((sum, entry) => sum + Math.abs(entry.amount), 0)),
      stores: [...stores.values()].sort((a, b) => b.amount - a.amount),
    },
    subscriptions: summarizeSubscriptions(recurring, autodebitEntries),
    cashToClassify: rows.filter((entry) => entry.categorySlug === "cash-unclassified"),
    needsReview: rows.filter((entry) => entry.needsReview).length,
  };
}
