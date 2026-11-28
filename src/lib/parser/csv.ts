import { categoryBySlug, CATEGORIES } from "@/lib/categories";
import { parseFlexibleAmount, round2 } from "@/lib/money";

export type CsvRow = {
  occurredOn: string;
  name: string;
  amount: number;
  paid: boolean;
  categorySlug: string;
  accountName: string;
  section: string;
};

export type CsvParseResult = {
  rows: CsvRow[];
  warnings: string[];
};

const MONTH_INDEX: Record<string, number> = {
  jan: 1,
  january: 1,
  januar: 1,
  feb: 2,
  february: 2,
  februar: 2,
  mar: 3,
  march: 3,
  mär: 3,
  maerz: 3,
  märz: 3,
  apr: 4,
  april: 4,
  may: 5,
  mai: 5,
  jun: 6,
  june: 6,
  juni: 6,
  jul: 7,
  july: 7,
  juli: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  okt: 10,
  oktober: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
  dez: 12,
  dezember: 12,
};

const SECTION_ALIASES: Record<string, string> = {
  autodebit: "Autodebit",
  "auto debit": "Autodebit",
  "one time bills/payment": "One Time Bills/Payment",
  "one time bills": "One Time Bills/Payment",
  "one-time": "One Time Bills/Payment",
  "one time": "One Time Bills/Payment",
  shopping: "Shopping",
  "business payments": "Business Payments",
  business: "Business Payments",
  car: "Car",
  "tour/outing": "Tour/Outing",
  tour: "Tour/Outing",
  income: "Income",
  grocery: "Grocery",
  groceries: "Grocery",
  cash: "Cash",
};

function detectDelimiter(text: string) {
  const line = text.split(/\r?\n/).find((row) => row.trim()) ?? "";
  const commas = (line.match(/,/g) ?? []).length;
  const semis = (line.match(/;/g) ?? []).length;
  return semis > commas ? ";" : ",";
}

export function splitCsv(text: string): string[][] {
  const delimiter = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const source = text.replace(/^\uFEFF/, "");
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (quoted) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else quoted = false;
      } else cell += char;
      continue;
    }
    if (char === '"') {
      quoted = true;
      continue;
    }
    if (char === delimiter) {
      row.push(cell.trim());
      cell = "";
      continue;
    }
    if (char === "\n" || char === "\r") {
      if (char === "\r" && source[index + 1] === "\n") index += 1;
      row.push(cell.trim());
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
      cell = "";
      continue;
    }
    cell += char;
  }
  row.push(cell.trim());
  if (row.some((value) => value !== "")) rows.push(row);
  return rows;
}

function parsePaid(raw: string | undefined) {
  const value = (raw ?? "").trim().toLowerCase();
  if (!value) return true;
  if (["true", "yes", "y", "1", "paid", "bezahlt"].includes(value)) return true;
  if (["false", "no", "n", "0", "unpaid", "offen", "planned"].includes(value)) return false;
  return true;
}

function pad(month: number) {
  return String(month).padStart(2, "0");
}

function parseWhen(raw: string, fallbackMonth: string | undefined): { occurredOn: string } | null {
  const value = raw.trim();
  const iso = value.match(/^(\d{4})-(\d{2})(?:-(\d{2}))?$/);
  if (iso) {
    const day = iso[3] ?? "01";
    return { occurredOn: `${iso[1]}-${iso[2]}-${day}` };
  }
  const german = value.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  if (german) return { occurredOn: `${german[3]}-${german[2]}-${german[1]}` };
  const monthYear = value.match(/^(\d{1,2})[./](\d{4})$/);
  if (monthYear) return { occurredOn: `${monthYear[2]}-${pad(Number(monthYear[1]))}-01` };
  const named = MONTH_INDEX[value.toLowerCase()];
  const year = fallbackMonth?.slice(0, 4);
  if (named && year) return { occurredOn: `${year}-${pad(named)}-01` };
  if (/^\d{4}-\d{2}$/.test(fallbackMonth ?? "")) return { occurredOn: `${fallbackMonth}-01` };
  return null;
}

function normalizeSection(raw: string) {
  const key = raw.trim().toLowerCase().replace(/\s+/g, " ");
  return SECTION_ALIASES[key] ?? null;
}

function groceryName(name: string) {
  const key = name.trim().toLowerCase();
  if (key === "pathan" || key.includes("khan")) return "Pathan";
  if (key === "outing" || /restaurant|imbiss|cafe|café/.test(key)) return "Outing";
  if (["edeka", "lidl", "aldi", "rewe", "müller", "muller", "netto", "penny", "kaufland"].some((brand) => key.includes(brand))) {
    return "Edeka";
  }
  if (key === "grocery") return "Grocery";
  return name.trim();
}

function slugFor(section: string, name: string): { slug: string; name: string } | null {
  const key = name.trim().toLowerCase();
  if (section === "Grocery" || ["edeka", "pathan", "outing", "lidl", "aldi", "rewe", "khan"].includes(key)) {
    return { slug: "grocery", name: groceryName(name) };
  }
  if (section === "Income") {
    if (key.includes("kindergeld")) return { slug: "kindergeld", name: "Kindergeld" };
    if (key.includes("kinderzuschlag")) return { slug: "kinderzuschlag", name: "Kinderzuschlag" };
    if (key === "alg 1" || key === "alg1" || key.includes("arbeitslosengeld") || key === "alg") return { slug: "alg1", name: "ALG 1" };
    if (["freelance", "paypal", "payoneer", "toptal", "upwork"].includes(key)) return { slug: "freelance", name: "Freelance" };
    return { slug: "freelance", name: name.trim() || "Freelance" };
  }
  if (section === "Autodebit") {
    if (/^rent$|miete/.test(key)) return { slug: "rent", name: "Rent" };
    if (/garage|stellplatz/.test(key)) return { slug: "garage", name: "Garage" };
    if (key === "aok" || key.includes("kranken")) return { slug: "aok", name: "AOK" };
    if (key.includes("vodafone")) return { slug: "vodafone", name: "Vodafone" };
    if (key.includes("internet") || key.includes("telekom")) return { slug: "internet", name: "Internet" };
    if (key.includes("pocket") || key.includes("taschengeld")) return { slug: "pocket-money", name: "Pocket Money" };
    if (key === "grocery") return { slug: "grocery", name: "Grocery" };
  }
  const bySection = CATEGORIES.find((category) => category.section.toLowerCase() === section.toLowerCase() && category.slug !== "grocery");
  if (section === "Cash") {
    if (key.includes("saving")) return { slug: "cash-savings", name: name.trim() || "Cash savings" };
    if (key.includes("spend")) return { slug: "cash-spending", name: name.trim() || "Cash spending" };
    return { slug: "cash-unclassified", name: name.trim() || "Cash withdrawal" };
  }
  if (bySection) return { slug: bySection.slug, name: name.trim() || bySection.name };
  return null;
}

function signedAmount(section: string, amount: number, slug: string) {
  const category = categoryBySlug(slug);
  const absolute = Math.abs(amount);
  if (category?.kind === "income" || section === "Income") return round2(absolute);
  if (category?.kind === "transfer") return round2(amount);
  return round2(-absolute);
}

function isHeader(row: string[]) {
  const cells = row.map((cell) => cell.toLowerCase());
  return cells.includes("amount") && (cells.includes("name") || cells.includes("section") || cells.includes("month"));
}

function columnIndex(header: string[], names: string[]) {
  return header.findIndex((cell) => names.includes(cell.toLowerCase().trim()));
}

export function parseExpensesCsv(text: string, options?: { defaultMonth?: string; defaultAccount?: string }): CsvParseResult {
  const table = splitCsv(text);
  const warnings: string[] = [];
  const defaultAccount = options?.defaultAccount?.trim() || "Personal";
  const defaultMonth = options?.defaultMonth;
  if (table.length === 0) return { rows: [], warnings: ["The CSV is empty."] };

  const structured = isHeader(table[0]);
  const drafts: (CsvRow & { rollup: boolean })[] = [];

  if (structured) {
    const header = table[0];
    const nameIndex = columnIndex(header, ["name", "item"]);
    const amountIndex = columnIndex(header, ["amount", "betrag"]);
    const sectionIndex = columnIndex(header, ["section", "category"]);
    const paidIndex = columnIndex(header, ["paid", "status"]);
    const accountIndex = columnIndex(header, ["account", "space"]);
    const whenIndex = columnIndex(header, ["date", "month"]);
    if (nameIndex < 0 || amountIndex < 0) return { rows: [], warnings: ["CSV needs name and amount columns."] };
    for (const row of table.slice(1)) {
      const name = row[nameIndex] ?? "";
      const amount = parseFlexibleAmount(row[amountIndex] ?? "");
      if (!name || amount === null) continue;
      const section = normalizeSection(row[sectionIndex] ?? "") ?? "One Time Bills/Payment";
      const mapped = slugFor(section, name);
      if (!mapped) {
        warnings.push(`Skipped “${name}” because the section was not recognized.`);
        continue;
      }
      const when = parseWhen(row[whenIndex] ?? "", defaultMonth);
      if (!when) {
        warnings.push(`Skipped “${name}” because the month or date was missing.`);
        continue;
      }
      drafts.push({
        occurredOn: when.occurredOn,
        name: mapped.name,
        amount: signedAmount(section, amount, mapped.slug),
        paid: parsePaid(row[paidIndex]),
        categorySlug: mapped.slug,
        accountName: (row[accountIndex] ?? "").trim() || defaultAccount,
        section,
        rollup: section === "Autodebit" && name.trim().toLowerCase() === "grocery",
      });
    }
  } else {
    let section = "One Time Bills/Payment";
    for (const row of table) {
      const cells = row.filter((cell) => cell !== "");
      if (cells.length === 1) {
        const next = normalizeSection(cells[0]);
        if (next) {
          section = next;
          continue;
        }
      }
      const [name, amountRaw, paidRaw] = row;
      const amount = parseFlexibleAmount(amountRaw ?? "");
      if (!name || amount === null) continue;
      const mapped = slugFor(section, name);
      if (!mapped) continue;
      if (!defaultMonth || !/^\d{4}-\d{2}$/.test(defaultMonth)) {
        warnings.push("Choose a month before importing a sheet-style CSV.");
        return { rows: [], warnings };
      }
      drafts.push({
        occurredOn: `${defaultMonth}-01`,
        name: mapped.name,
        amount: signedAmount(section, amount, mapped.slug),
        paid: parsePaid(paidRaw),
        categorySlug: mapped.slug,
        accountName: defaultAccount,
        section,
        rollup: section === "Autodebit" && name.trim().toLowerCase() === "grocery",
      });
    }
  }

  const hasItemizedGrocery = drafts.some((row) => row.categorySlug === "grocery" && !row.rollup);
  const rows = drafts.filter((row) => {
    if (row.rollup && hasItemizedGrocery) return false;
    return true;
  });
  if (hasItemizedGrocery && drafts.some((row) => row.rollup)) {
    warnings.push("Skipped the Autodebit Grocery total because itemized Edeka, Pathan, or Outing lines are present.");
  }
  return {
    rows: rows.map((row) => ({
      occurredOn: row.occurredOn,
      name: row.name,
      amount: row.amount,
      paid: row.paid,
      categorySlug: row.categorySlug,
      accountName: row.accountName,
      section: row.section,
    })),
    warnings,
  };
}
