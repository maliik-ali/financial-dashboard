import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { CATEGORIES } from "@/lib/categories";
import { isInternalTransfer } from "@/lib/categorize";
import { round2 } from "@/lib/money";
import { parseExpensesCsv } from "@/lib/parser/csv";
import { parseN26Statement } from "@/lib/parser/n26";
import { SAMPLE_BLOCK_STATEMENT, SAMPLE_COLUMNAR_STATEMENT, SAMPLE_PERSONAL_STATEMENT } from "@/lib/parser/sample";
import { summarizeMonth } from "@/lib/finance/aggregate";
import type { Entry } from "@/lib/types";

function bySlug(statement: ReturnType<typeof parseN26Statement>, slug: string) {
  return statement.transactions.filter((row) => row.categorySlug === slug);
}

describe("N26 statement parser", () => {
  const statement = parseN26Statement(SAMPLE_PERSONAL_STATEMENT, { filename: "personal-march.pdf" });

  it("reads the space, period, IBAN, and balances", () => {
    expect(statement.accountName).toBe("Personal");
    expect(statement.periodStart).toBe("2026-03-01");
    expect(statement.periodEnd).toBe("2026-03-31");
    expect(statement.iban).toBe("DE00 0000 0000 0000 0000 00");
    expect(statement.openingBalance).toBe(3200);
    expect(statement.closingBalance).toBe(6047.26);
    expect(statement.warnings).toEqual([]);
  });

  it("splits a Familienkasse credit of 1987 into Kindergeld and Kinderzuschlag", () => {
    const kindergeld = bySlug(statement, "kindergeld");
    const zuschlag = bySlug(statement, "kinderzuschlag");
    expect(kindergeld).toHaveLength(1);
    expect(zuschlag).toHaveLength(1);
    expect(kindergeld[0].amount).toBe(1036);
    expect(zuschlag[0].amount).toBe(951);
    expect(kindergeld[0].flags).toContain("split");
    expect(kindergeld[0].name).toBe("KinderGeld");
  });

  it("merges same-day Lidl charges and maps grocery shorthands", () => {
    const grocery = bySlug(statement, "grocery");
    const lidl = grocery.filter((row) => row.name === "Lidl");
    const aldi = grocery.filter((row) => row.name === "Aldi");
    expect(lidl.map((row) => row.amount)).toEqual([-24.52]);
    expect(lidl[0]?.mergedCount).toBe(2);
    expect(lidl[0]?.flags).toContain("merged");
    expect(aldi.map((row) => row.amount)).toEqual([-22.3]);
    expect(grocery.find((row) => row.name === "Pathan")?.amount).toBe(-31.8);
    expect(grocery.find((row) => row.name === "Outing")?.amount).toBe(-14.5);
  });

  it("maps autodebit, car, business, shopping, tour, ALG, and freelance", () => {
    expect(bySlug(statement, "rent")[0]).toMatchObject({ name: "Rent", amount: -1338 });
    expect(bySlug(statement, "garage")[0].amount).toBe(-90);
    expect(bySlug(statement, "aok")[0].amount).toBe(-403.7);
    expect(bySlug(statement, "vodafone")[0].amount).toBe(-44.99);
    expect(bySlug(statement, "internet")[0].name).toBe("Internet");
    expect(bySlug(statement, "car").map((row) => row.name).sort()).toEqual(["Diesel", "Parking"]);
    expect(bySlug(statement, "business").map((row) => row.name).sort()).toEqual(["Grok xAI", "Stripe fees"]);
    expect(bySlug(statement, "shopping")[0].name).toBe("Amazon");
    expect(bySlug(statement, "tour")[0].name).toContain("Bahn");
    expect(bySlug(statement, "alg1")[0]).toMatchObject({ name: "ALG 1", amount: 1200 });
    expect(bySlug(statement, "freelance")[0]).toMatchObject({ name: "LSAT Project", amount: 2400 });
  });

  it("keeps space transfers and ATM cash out of income and expenses", () => {
    const transfers = bySlug(statement, "transfer");
    expect(transfers.map((row) => row.amount).sort((a, b) => a - b)).toEqual([-500, 150]);
    expect(transfers.every((row) => row.flags.includes("transfer"))).toBe(true);
    const cash = bySlug(statement, "cash-unclassified");
    expect(cash).toHaveLength(1);
    expect(cash[0].needsReview).toBe(true);
    expect(cash[0].amount).toBe(-200);
    expect(isInternalTransfer("An Vermieter Lastschrift Mitgliedsbeitrag")).toBe(false);
    expect(isInternalTransfer("N26 An Savings Umbuchung")).toBe(true);
  });

  it("reconciles opening balance plus movements with the closing balance", () => {
    const movement = round2(statement.transactions.reduce((sum, row) => sum + row.amount, 0));
    expect(round2((statement.openingBalance ?? 0) + movement)).toBe(statement.closingBalance);
  });

  it("parses block layout and column-major text", () => {
    const block = parseN26Statement(SAMPLE_BLOCK_STATEMENT);
    expect(block.accountName).toBe("Business");
    expect(block.transactions.map((row) => [row.categorySlug, row.name, row.amount])).toEqual([
      ["freelance", "LSAT Project", 1800],
      ["business", "Stripe fees", -3.2],
    ]);
    const columnar = parseN26Statement(SAMPLE_COLUMNAR_STATEMENT);
    expect(columnar.transactions.map((row) => [row.name, row.amount])).toEqual([
      ["KinderGeld", 1036],
      ["Kinderzuschlag", 951],
      ["Rent", -1338],
      ["Lidl", -18.42],
    ]);
  });

  it("uses the filename when the header has no space name", () => {
    const text = SAMPLE_PERSONAL_STATEMENT.replace("Space: Personal", "Space: Main Account");
    expect(parseN26Statement(text).accountName).toBe("Personal");
    const savings = SAMPLE_PERSONAL_STATEMENT.replace("Space: Personal", "Kontoinhaber\nDemo");
    expect(parseN26Statement(savings, { filename: "N26-Savings-March.pdf" }).accountName).toBe("Savings");
  });
});

describe("sheet CSV import", () => {
  it("imports a sheet-style month and skips the grocery rollup", () => {
    const csv = `Autodebit
Rent,1338,TRUE
Garage,90,TRUE
Grocery,100,TRUE
One Time Bills/Payment
GEZ,18.36,FALSE
Grocery
Edeka,60,TRUE
Pathan,25,TRUE
Outing,15,TRUE
Income
Kindergeld,1036,TRUE
Kinderzuschlag,951,TRUE
ALG 1,1200,TRUE
LSAT Project,2400,TRUE
`;
    const result = parseExpensesCsv(csv, { defaultMonth: "2026-01" });
    expect(result.warnings.some((warning) => warning.includes("Skipped the Autodebit Grocery"))).toBe(true);
    expect(result.rows.some((row) => row.name === "Grocery" && row.amount === -100)).toBe(false);
    expect(result.rows.filter((row) => row.categorySlug === "grocery").map((row) => row.name).sort()).toEqual([
      "Edeka",
      "Outing",
      "Pathan",
    ]);
    expect(result.rows.find((row) => row.name === "GEZ")).toMatchObject({ amount: -18.36, paid: false });
    expect(result.rows.find((row) => row.name === "Kindergeld")?.amount).toBe(1036);
    expect(result.rows.find((row) => row.name === "LSAT Project")).toMatchObject({ categorySlug: "freelance", amount: 2400 });
  });

  it("reads a headered CSV with German amounts", () => {
    const csv = "month;section;name;amount;paid;account\n2026-02;Car;Diesel;70,50;TRUE;Personal\n2026-02;Income;Kindergeld;1.036,00;TRUE;Personal\n";
    const result = parseExpensesCsv(csv);
    expect(result.rows).toEqual([
      expect.objectContaining({ occurredOn: "2026-02-01", name: "Diesel", amount: -70.5, accountName: "Personal" }),
      expect.objectContaining({ occurredOn: "2026-02-01", name: "Kindergeld", amount: 1036, categorySlug: "kindergeld" }),
    ]);
  });
});

describe("month totals", () => {
  it("counts unpaid plans as expenses and leaves transfers and unclassified cash out", () => {
    const entries: Entry[] = [
      entry("income", "kindergeld", 100, true),
      entry("expense", "rent", -40, true),
      entry("expense", "one-time", -10, false),
      entry("transfer", "transfer", -25, true),
      entry("cash", "cash-unclassified", -15, true),
      entry("cash", "cash-spending", -5, true),
    ];
    const summary = summarizeMonth(entries, CATEGORIES, "2026-03");
    expect(summary.income).toBe(100);
    expect(summary.expenses).toBe(55);
    expect(summary.savings).toBe(45);
    expect(summary.unpaid).toHaveLength(1);
    expect(summary.cashToClassify).toHaveLength(1);
  });
});

function entry(kind: string, slug: string, amount: number, paid: boolean): Entry {
  void kind;
  return {
    id: slug + amount,
    occurredOn: "2026-03-02",
    name: slug,
    counterparty: null,
    description: null,
    amount,
    paid,
    ignored: false,
    needsReview: false,
    categorySlug: slug,
    accountName: "Personal",
    source: "manual",
    fingerprint: null,
    mergedCount: 1,
    statementId: null,
  };
}

const MODERN_SAMPLE = `Kontoauszug
01.11.2026 bis 30.11.2026
Demo Holder
Beschreibung Verbuchungsdatum Betrag
Edeka Markt
Mastercard • Lebensmittel
Wertstellung 01.11.2026
01.11.2026 -12,40€
Edeka Markt
Mastercard • Lebensmittel
Wertstellung 01.11.2026
01.11.2026 -3,10€
Lidl sagt Danke
Mastercard • Lebensmittel
Wertstellung 02.11.2026
02.11.2026 -8,00€
Von Savings
Wertstellung 02.11.2026 02.11.2026 +100,00€
GWG Gesellschaft für Wohnungs- und Gewerbebau
Lastschriften
Mietforderung v. 02.11.2026
Wertstellung 02.11.2026
02.11.2026 -1.639,66€
GWG Gesellschaft für Wohnungs- und Gewerbebau
Lastschriften
Mietforderung v. 02.11.2026
Wertstellung 02.11.2026
02.11.2026 -90,00€
ROLAND Rechtsschutz AG
Lastschriften
Wertstellung 02.11.2026
02.11.2026 -32,69€
Landesbank
Mastercard • Geldautomat
Wertstellung 03.11.2026
03.11.2026 -50,00€
Bundesagentur für Arbeit - Familienkasse
Gutschriften
INKL. KINDERZUSCHLAG 951EU
Wertstellung 12.11.2026
12.11.2026 +1.987,00€
Space: Savings
An Personal Account
Wertstellung 02.11.2026 02.11.2026 -100,00€
`;

describe("N26 2026 statement layout", () => {
  const statement = parseN26Statement(MODERN_SAMPLE);

  it("keeps rent and garage apart and names grocery stores", () => {
    expect(statement.periodStart).toBe("2026-11-01");
    expect(statement.transactions.find((row) => row.name === "Apartment Rent Stuttgart")?.amount).toBe(-1639.66);
    expect(statement.transactions.find((row) => row.name === "Garage Rent Stuttgart")?.amount).toBe(-90);
    expect(statement.transactions.find((row) => row.name === "Rolland Legal insurance")?.amount).toBe(-32.69);
    const edeka = statement.transactions.find((row) => row.name === "Edeka");
    expect(edeka?.amount).toBe(-15.5);
    expect(edeka?.mergedCount).toBe(2);
    expect(statement.transactions.find((row) => row.name === "Lidl")?.amount).toBe(-8);
    expect(statement.transactions.filter((row) => row.categorySlug === "transfer").map((row) => row.amount).sort((a, b) => a - b)).toEqual([-100, 100]);
    expect(statement.transactions.find((row) => row.categorySlug === "cash-unclassified")?.needsReview).toBe(true);
    expect(statement.transactions.find((row) => row.name === "KinderGeld")?.amount).toBe(1036);
    expect(statement.transactions.find((row) => row.name === "Kinderzuschlag")?.amount).toBe(951);
  });
});

describe("category seed", () => {
  it("is inserted by the Supabase migration", () => {
    const sql = readdirSync("supabase/migrations")
      .filter((name) => name.endsWith(".sql"))
      .map((name) => readFileSync(`supabase/migrations/${name}`, "utf8"))
      .join("\n");
    for (const category of CATEGORIES) {
      expect(sql).toContain(`'${category.slug}'`);
    }
    expect(sql).toContain("enable row level security");
    expect(sql).toContain("1338.00");
    expect(sql).toContain("nyfzjpqrghpukeohsqwi");
  });

  it("hardens functions and covers foreign keys idempotently", () => {
    const harden = readFileSync("supabase/migrations/20261128093000_harden_functions.sql", "utf8");
    expect(harden).toContain("alter function public.set_updated_at() set search_path = public");
    expect(harden).toContain("revoke execute on function public.handle_new_user() from public");
    expect(harden).toContain("revoke execute on function public.handle_new_user() from anon");
    expect(harden).toContain("revoke execute on function public.handle_new_user() from authenticated");

    const followUp = readFileSync("supabase/migrations/20261128100000_rls_initplan_and_fk_indexes.sql", "utf8");
    expect(followUp).toContain("(select auth.uid())");
    expect(followUp).toContain("create index if not exists entries_account_id_idx");
    expect(followUp).toContain("create index if not exists recurring_items_category_slug_idx");
    expect(followUp).toContain("create index if not exists account_balances_user_id_idx");

    const singleOwner = readFileSync("supabase/migrations/20261128110000_single_owner.sql", "utf8");
    expect(singleOwner).toContain("drop function if exists public.handle_new_user()");
    expect(singleOwner).toContain("drop trigger if exists on_auth_user_created on auth.users");
    expect(singleOwner).toContain("enable row level security");
    expect(singleOwner).toContain("revoke all on table public.entries from public, anon, authenticated");
    expect(singleOwner).toContain("('Personal'), ('Business'), ('Savings')");
    expect(singleOwner).not.toContain("create policy");
  });
});

describe("same-day merge scope", () => {
  const base = { bookingType: "Mastercard Zahlung", mergedCount: 1, accountName: "Personal" };
  it("merges grocery stores only", async () => {
    const { mergeSameDay } = await import("@/lib/categorize");
    const rows = mergeSameDay([
      { ...base, date: "2026-11-05", counterparty: "LIDL SAGT DANKE", description: "", amount: -12.5 },
      { ...base, date: "2026-11-05", counterparty: "LIDL SAGT DANKE", description: "", amount: -7.5 },
      { ...base, date: "2026-11-05", counterparty: "Amazon", description: "", amount: -20 },
      { ...base, date: "2026-11-05", counterparty: "Amazon", description: "", amount: -15 },
      { ...base, date: "2026-11-05", counterparty: "GWG Stuttgart", description: "Miete", amount: -1639.66 },
      { ...base, date: "2026-11-05", counterparty: "GWG Stuttgart", description: "Garage", amount: -90 },
    ]);
    expect(rows).toHaveLength(5);
    expect(rows[0]).toMatchObject({ amount: -20, mergedCount: 2 });
  });
});
