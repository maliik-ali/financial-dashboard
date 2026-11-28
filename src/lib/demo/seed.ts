import { CATEGORIES, DEFAULT_RECURRING } from "@/lib/categories";
import { round2 } from "@/lib/money";
import type { Entry, LedgerData } from "@/lib/types";

function iso(month: number, day: number) {
  return `2026-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Fictional 2026 household so the dashboard can be reviewed before a real
 * statement is imported. Amounts follow Malik's category rules, not a real statement.
 */
export function buildDemoLedger(): LedgerData {
  const entries: Entry[] = [];
  let sequence = 1;
  const add = (input: Omit<Entry, "id" | "source" | "fingerprint" | "mergedCount" | "statementId" | "ignored" | "needsReview" | "paid" | "counterparty" | "description"> & Partial<Entry>) => {
    entries.push({
      id: `demo-e-${String(sequence).padStart(4, "0")}`,
      source: "demo",
      fingerprint: null,
      mergedCount: 1,
      statementId: null,
      ignored: false,
      needsReview: false,
      paid: true,
      counterparty: null,
      description: null,
      ...input,
      amount: round2(input.amount),
    });
    sequence += 1;
  };

  const grocery = [318, 292, 346, 371, 389, 424, 461, 438, 357, 344, 408];
  const diesel = [64, 59, 72, 68, 75, 81, 88, 79, 70, 74, 69];
  const freelance: Record<number, { amount: number; name: string }> = {
    3: { amount: 2400, name: "LSAT Project" },
    6: { amount: 1800, name: "LSAT Project" },
    9: { amount: 3200, name: "Consulting" },
    11: { amount: 900, name: "LSAT Project" },
  };

  for (let month = 1; month <= 11; month += 1) {
    add({ occurredOn: iso(month, 2), name: "Rent", amount: -1338, categorySlug: "rent", accountName: "Personal", counterparty: "Demo Landlord" });
    add({ occurredOn: iso(month, 2), name: "Garage", amount: -90, categorySlug: "garage", accountName: "Personal", counterparty: "Demo Garage" });
    add({ occurredOn: iso(month, 3), name: "AOK", amount: -403.7, categorySlug: "aok", accountName: "Personal", counterparty: "AOK (sample)" });
    add({ occurredOn: iso(month, 3), name: "Vodafone", amount: -44.99, categorySlug: "vodafone", accountName: "Personal", counterparty: "Vodafone (sample)" });
    add({ occurredOn: iso(month, 4), name: "Internet", amount: -39.99, categorySlug: "internet", accountName: "Personal", counterparty: "Demo Netz GmbH" });
    add({ occurredOn: iso(month, 5), name: "Pocket Money", amount: -50, categorySlug: "pocket-money", accountName: "Personal", counterparty: "Pocket money" });

    const total = grocery[month - 1];
    const edeka = round2(total * 0.58);
    const pathan = round2(total * 0.27);
    const outing = round2(total - edeka - pathan);
    add({
      occurredOn: iso(month, 7),
      name: "Edeka",
      amount: -edeka,
      categorySlug: "grocery",
      accountName: "Personal",
      counterparty: month % 2 === 0 ? "Rewe (sample)" : "Lidl (sample)",
    });
    add({ occurredOn: iso(month, 9), name: "Pathan", amount: -pathan, categorySlug: "grocery", accountName: "Personal", counterparty: "Khan Supermarkt (sample)" });
    add({ occurredOn: iso(month, 17), name: "Outing", amount: -outing, categorySlug: "grocery", accountName: "Personal", counterparty: "Sample Imbiss" });

    add({ occurredOn: iso(month, 12), name: "Diesel", amount: -diesel[month - 1], categorySlug: "car", accountName: "Personal", counterparty: "Shell (sample)" });
    add({ occurredOn: iso(month, 14), name: "Parking", amount: -5.5, categorySlug: "car", accountName: "Personal", counterparty: "EasyPark (sample)" });
    add({ occurredOn: iso(month, 11), name: "Grok xAI", amount: -30, categorySlug: "business", accountName: "Business", counterparty: "xAI (sample)" });

    add({ occurredOn: iso(month, 3), name: "Kindergeld", amount: 1036, categorySlug: "kindergeld", accountName: "Personal", counterparty: "Familienkasse (sample)" });
    add({ occurredOn: iso(month, 3), name: "Kinderzuschlag", amount: 951, categorySlug: "kinderzuschlag", accountName: "Personal", counterparty: "Familienkasse (sample)" });
    add({ occurredOn: iso(month, 18), name: "ALG 1", amount: 1284.6, categorySlug: "alg1", accountName: "Personal", counterparty: "Agentur für Arbeit (sample)" });

    const project = freelance[month];
    if (project) {
      add({ occurredOn: iso(month, 20), name: project.name, amount: project.amount, categorySlug: "freelance", accountName: "Business", counterparty: "Payoneer (sample)" });
      add({ occurredOn: iso(month, 20), name: "Stripe fees", amount: -4.2, categorySlug: "business", accountName: "Business", counterparty: "Stripe (sample)" });
    }
  }

  add({ occurredOn: iso(3, 15), name: "Transfer", amount: -500, categorySlug: "transfer", accountName: "Personal", counterparty: "N26 Savings" });
  add({ occurredOn: iso(3, 15), name: "Transfer", amount: 500, categorySlug: "transfer", accountName: "Savings", counterparty: "N26 Personal" });
  add({ occurredOn: iso(7, 15), name: "Transfer", amount: -300, categorySlug: "transfer", accountName: "Personal", counterparty: "N26 Savings" });
  add({ occurredOn: iso(7, 15), name: "Transfer", amount: 300, categorySlug: "transfer", accountName: "Savings", counterparty: "N26 Personal" });
  add({ occurredOn: iso(7, 22), name: "Weekend trip", amount: -120, categorySlug: "tour", accountName: "Personal", counterparty: "Deutsche Bahn (sample)" });
  add({ occurredOn: iso(8, 8), name: "Train ticket", amount: -78, categorySlug: "tour", accountName: "Personal", counterparty: "Deutsche Bahn (sample)" });
  add({ occurredOn: iso(5, 21), name: "Sample repair", amount: -36, categorySlug: "one-time", accountName: "Personal", counterparty: "Demo Handwerk" });
  for (const month of [2, 4, 6, 8, 10]) {
    add({ occurredOn: iso(month, 19), name: "Amazon", amount: -(28 + month), categorySlug: "shopping", accountName: "Personal", counterparty: "Amazon (sample)" });
  }
  add({
    occurredOn: iso(10, 21),
    name: "Cash withdrawal",
    amount: -180,
    categorySlug: "cash-unclassified",
    accountName: "Personal",
    counterparty: "ATM (sample)",
    needsReview: true,
    description: "Classify as cash savings or cash spending.",
  });
  add({ occurredOn: iso(11, 18), name: "Winter coat", amount: -89, categorySlug: "shopping", accountName: "Personal", counterparty: "Sample shop", paid: false });
  add({ occurredOn: iso(11, 27), name: "GEZ", amount: -18.36, categorySlug: "one-time", accountName: "Personal", counterparty: "Rundfunk (sample)", paid: false });

  return {
    categories: CATEGORIES,
    accounts: [
      { id: "demo-a-personal", name: "Personal", iban: "DE00 0000 0000 0000 0000 00" },
      { id: "demo-a-business", name: "Business", iban: null },
      { id: "demo-a-savings", name: "Savings", iban: null },
    ],
    entries,
    recurring: DEFAULT_RECURRING.map((item, index) => ({
      id: `demo-r-${index + 1}`,
      name: item.name,
      amount: item.amount,
      categorySlug: item.categorySlug,
      active: true,
      cadence: "monthly" as const,
    })),
    statements: [
      {
        id: "demo-s-1",
        filename: "n26-personal-2026-11-sample.pdf",
        fileHash: null,
        accountName: "Personal",
        periodStart: "2026-11-01",
        periodEnd: "2026-11-30",
        openingBalance: 2100,
        closingBalance: 2486.13,
        createdAt: "2026-11-28T09:00:00.000Z",
      },
    ],
    budgets: [{ year: 2026, monthlyLimit: 3200 }],
    balances: [
      { accountName: "Personal", asOf: "2026-11-30", balance: 2486.13 },
      { accountName: "Business", asOf: "2026-11-30", balance: 740.2 },
      { accountName: "Savings", asOf: "2026-11-30", balance: 11200 },
    ],
  };
}
