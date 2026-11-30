import { describe, expect, it } from "vitest";
import { CATEGORIES } from "@/lib/categories";
import { buildMonthOverview } from "@/lib/finance/month-overview";
import { summarizeMonth } from "@/lib/finance/aggregate";
import type { Entry, RecurringItem } from "@/lib/types";

let id = 0;
function entry(partial: Partial<Entry> & Pick<Entry, "name" | "amount" | "categorySlug">): Entry {
  id += 1;
  return {
    id: `e${id}`,
    occurredOn: "2026-11-05",
    counterparty: null,
    description: null,
    paid: true,
    ignored: false,
    needsReview: false,
    accountName: "Personal",
    source: "manual",
    fingerprint: null,
    mergedCount: 1,
    statementId: null,
    ...partial,
  };
}

const recurring: RecurringItem[] = [
  { id: "r1", name: "Apartment Rent Stuttgart", amount: 1639.66, categorySlug: "rent", active: true, cadence: "monthly" },
  { id: "r2", name: "Garage Rent Stuttgart", amount: 90, categorySlug: "garage", active: true, cadence: "monthly" },
  { id: "r3", name: "Ottonova Insurance", amount: null, categorySlug: "autodebit", active: true, cadence: "monthly" },
  { id: "r4", name: "ARD Radio Bill", amount: 18.36, categorySlug: "autodebit", active: true, cadence: "monthly" },
];

const entries: Entry[] = [
  entry({ name: "Apartment Rent Stuttgart", amount: -1639.66, categorySlug: "rent" }),
  entry({ name: "Garage Rent Stuttgart", amount: -90, categorySlug: "garage" }),
  entry({ name: "Vattenfall", amount: -76.06, categorySlug: "autodebit" }),
  entry({ name: "Edeka", amount: -50, categorySlug: "grocery" }),
  entry({ name: "Edeka", amount: -25.5, categorySlug: "grocery" }),
  entry({ name: "Lidl", amount: -40, categorySlug: "grocery" }),
  entry({ name: "Diesel", amount: -60, categorySlug: "car" }),
  entry({ name: "Zara", amount: -30, categorySlug: "shopping", paid: false }),
  entry({ name: "Salary", amount: 2000, categorySlug: "salary" }),
  entry({ name: "KinderGeld", amount: 1036, categorySlug: "kindergeld" }),
  entry({ name: "Transfer", amount: -500, categorySlug: "transfer" }),
  entry({ name: "Cash withdrawal", amount: -100, categorySlug: "cash-unclassified", needsReview: true }),
  entry({ name: "Ignored", amount: -999, categorySlug: "one-time", ignored: true }),
  entry({ name: "Old", amount: -10, categorySlug: "one-time", occurredOn: "2026-10-05" }),
];

describe("buildMonthOverview", () => {
  const overview = buildMonthOverview(entries, CATEGORIES, recurring, "2026-11");

  it("matches the existing month summary for saved and spent", () => {
    const summary = summarizeMonth(entries, CATEGORIES, "2026-11");
    expect(overview.spent).toBe(summary.expenses);
    expect(overview.income).toBe(summary.income);
    expect(overview.saved).toBe(summary.savings);
    expect(overview.spent).toBe(2011.22);
    expect(overview.saved).toBe(1024.78);
  });

  it("section totals add up to the spent figure", () => {
    const sum = overview.sections.reduce((total, section) => total + section.amount, 0);
    expect(Math.round(sum * 100) / 100).toBe(overview.spent);
  });

  it("rolls grocery into Autodebit as one Grocery line and keeps stores separate", () => {
    const autodebit = overview.sections.find((section) => section.section === "Autodebit");
    expect(autodebit?.lines.find((line) => line.name === "Grocery")?.amount).toBe(115.5);
    expect(overview.grocery.stores.map((store) => store.store)).toEqual(["Edeka", "Lidl"]);
    expect(overview.grocery.stores[0].amount).toBe(75.5);
  });

  it("ranks sections by amount and keeps unpaid visible", () => {
    expect(overview.sections[0].section).toBe("Autodebit");
    expect(overview.spentUnpaid).toBe(30);
  });

  it("ignores transfers, ignored rows, other months and unclassified cash", () => {
    expect(overview.sections.some((section) => section.section === "Cash")).toBe(false);
    expect(overview.cashToClassify).toHaveLength(1);
    expect(overview.needsReview).toBe(1);
  });

  it("reports subscription status without inventing amounts", () => {
    const rows = Object.fromEntries(overview.subscriptions.rows.map((row) => [row.name, row]));
    expect(rows["Apartment Rent Stuttgart"].status).toBe("paid");
    expect(rows["Ottonova Insurance"]).toMatchObject({ status: "needs-amount", amount: null });
    expect(rows["ARD Radio Bill"]).toMatchObject({ status: "missing", amount: 18.36 });
    expect(rows["Vattenfall"]).toMatchObject({ status: "paid", unlisted: true });
    expect(overview.subscriptions.needsAmount).toBe(1);
    expect(overview.subscriptions.paid).toBe(1805.72);
    expect(overview.subscriptions.missing).toBe(18.36);
  });

  it("is empty and honest for a month without entries", () => {
    const empty = buildMonthOverview(entries, CATEGORIES, recurring, "2026-12");
    expect(empty.hasData).toBe(false);
    expect(empty.saved).toBe(0);
    expect(empty.sections).toEqual([]);
  });
});
