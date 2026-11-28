import { categorizeTransaction, mergeSameDay, type RawTransaction } from "@/lib/categorize";
import { makeFingerprint, withUniqueFingerprints } from "@/lib/fingerprint";
import { findLastAmount, germanDateToIso, round2 } from "@/lib/money";
import { parseModernN26 } from "@/lib/parser/n26-modern";

export type ParsedTransaction = {
  date: string;
  counterparty: string;
  description: string;
  amount: number;
  accountName: string;
  categorySlug: string;
  name: string;
  paid: boolean;
  needsReview: boolean;
  mergedCount: number;
  fingerprint: string;
  flags: string[];
};

export type ParsedStatement = {
  accountName: string;
  iban: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  openingBalance: number | null;
  closingBalance: number | null;
  warnings: string[];
  transactions: ParsedTransaction[];
  spaceBalances: { accountName: string; asOf: string; balance: number }[];
};

const BOOKING =
  /\b(SEPA-Lastschrift|Lastschrift|Überweisung|Uberweisung|Gutschrift|Kartenzahlung|Bargeldabhebung|Bargeldauszahlung|Abschluss|Direct Debit|Presentment|Umbuchung)\b/i;

function normalize(text: string) {
  return text
    .replace(/\u00a0|\u202f|\u2007/g, " ")
    .replace(/\u2212/g, "-")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");
}

function headerOf(text: string) {
  const index = text.search(/\b(Umsätze|Umsaetze|Buchungen|Transaktionen)\b/i);
  return index >= 0 ? text.slice(0, index) : text.slice(0, 1800);
}

function titleSpace(raw: string) {
  const value = raw.toLowerCase();
  if (value.startsWith("business")) return "Business";
  if (value.startsWith("savings")) return "Savings";
  return "Personal";
}

function detectAccount(header: string, filename?: string) {
  const labeled = header.match(
    /(?:Space|Kontoname|Kontobezeichnung)\s*[:\-]\s*(Personal|Business|Savings|Main(?:\s+Account)?)/i,
  );
  if (labeled) return titleSpace(labeled[1]);
  const file = filename?.toLowerCase() ?? "";
  if (/\bsavings\b/.test(file) || /\bsavings\b/i.test(header)) return "Savings";
  if (/\bbusiness\b/.test(file) || /\bbusiness\b/i.test(header)) return "Business";
  return "Personal";
}

function extractIban(header: string) {
  const match = header.match(/IBAN\s*[:\-]?\s*([A-Z]{2}[A-Z0-9 ]{10,42})/i);
  if (!match) return null;
  const compact = match[1].replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{8,30}$/.test(compact)) return null;
  return compact.replace(/(.{4})/g, "$1 ").trim();
}

function extractPeriod(header: string) {
  const match = header.match(/Zeitraum\s*:?\s*(\d{2}\.\d{2}\.\d{4})\s*[-–—]\s*(\d{2}\.\d{2}\.\d{4})/i);
  if (!match) return { periodStart: null, periodEnd: null };
  return { periodStart: germanDateToIso(match[1]), periodEnd: germanDateToIso(match[2]) };
}

function extractBalances(header: string) {
  const openingLabel = header.match(/Anfangssaldo[^0-9+-]{0,20}([+-]?\s*(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})/i);
  const closingLabel = header.match(/Endsaldo[^0-9+-]{0,20}([+-]?\s*(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})/i);
  if (openingLabel || closingLabel) {
    return {
      openingBalance: openingLabel ? (findLastAmount(openingLabel[1])?.value ?? null) : null,
      closingBalance: closingLabel ? (findLastAmount(closingLabel[1])?.value ?? null) : null,
    };
  }
  const found: { date: string; value: number }[] = [];
  const re =
    /Kontostand(?:\s+(?:zum|am))?\s*(\d{2}\.\d{2}\.\d{4})\s*:?\s*([+-]?\s*(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(header))) {
    const date = germanDateToIso(match[1]);
    const value = findLastAmount(match[2])?.value;
    if (date && value !== undefined) found.push({ date, value });
  }
  found.sort((a, b) => a.date.localeCompare(b.date));
  return {
    openingBalance: found[0]?.value ?? null,
    closingBalance: found.length > 1 ? found[found.length - 1].value : null,
  };
}

function isMetaLine(line: string) {
  return /kontostand|anfangssaldo|endsaldo|zeitraum|^\s*iban\b|kontoauszug|^\s*bic\b|^n26 bank\b|^seite\s+\d|^page\s+\d/i.test(
    line,
  );
}

function bodyLines(text: string) {
  const lines = normalize(text)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const index = lines.findIndex((line) => /^(umsätze|umsaetze|buchungen|transaktionen)\b/i.test(line));
  const body = index >= 0 ? lines.slice(index + 1) : lines;
  return body.filter((line) => !isMetaLine(line) && !/^buchungsdatum\b/i.test(line));
}

function applyImplicitSign(amount: number, explicit: boolean, context: string) {
  if (explicit) return amount;
  if (/lastschrift|kartenzahlung|bargeld|direct debit|abbuchung|\bfee/i.test(context)) return -Math.abs(amount);
  if (/gutschrift|eingehend|incoming|gehalt/i.test(context)) return Math.abs(amount);
  return amount;
}

function finalize(dateRaw: string, chunks: string[], accountName: string): RawTransaction | null {
  const text = chunks.join(" ").replace(/\s+/g, " ").trim();
  const amount = findLastAmount(text);
  if (!amount || amount.value === 0) return null;
  const rest = `${text.slice(0, amount.index)} ${text.slice(amount.index + amount.raw.length)}`
    .replace(/\b(EUR|€)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  const typeMatch = rest.match(BOOKING);
  const bookingType = typeMatch?.[1] ?? "";
  let counterparty = rest;
  let description = "";
  if (typeMatch && typeMatch.index !== undefined) {
    counterparty = rest.slice(0, typeMatch.index).trim();
    description = rest.slice(typeMatch.index + typeMatch[0].length).trim();
  }
  counterparty = counterparty.replace(/^[-–—|]+/, "").trim();
  const signed = applyImplicitSign(amount.value, amount.explicitSign, `${bookingType} ${counterparty} ${description}`);
  const date = germanDateToIso(dateRaw);
  if (!date) return null;
  return {
    date,
    counterparty: counterparty || description || "Unknown",
    description,
    bookingType,
    amount: round2(signed),
    mergedCount: 1,
    accountName,
  };
}

const DATE_START = /^(\d{2}\.\d{2}\.\d{4})(?:\s+(\d{2}\.\d{2}\.\d{4}))?(?:\s+(.*))?$/;

function parseRowOriented(lines: string[], accountName: string) {
  const blocks: { date: string; chunks: string[] }[] = [];
  let current: { date: string; chunks: string[] } | null = null;
  for (const line of lines) {
    const match = line.match(DATE_START);
    if (match) {
      if (current) blocks.push(current);
      current = { date: match[1], chunks: match[3] ? [match[3]] : [] };
      continue;
    }
    if (current) current.chunks.push(line);
  }
  if (current) blocks.push(current);
  return blocks
    .map((block) => finalize(block.date, block.chunks, accountName))
    .filter((row): row is RawTransaction => row !== null);
}

function parseInline(lines: string[], accountName: string) {
  const flat = lines.join(" ");
  const re =
    /(\d{2}\.\d{2}\.\d{4})(?:\s+\d{2}\.\d{2}\.\d{4})?\s+([\s\S]+?)\s+([+-]?\s*(?:(?:\d{1,3}(?:\.\d{3})+)|\d+),\d{2})(?:\s*(?:EUR|€))?/g;
  const rows: RawTransaction[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(flat))) {
    const row = finalize(match[1], [`${match[2]} ${match[3]}`], accountName);
    if (row) rows.push(row);
    if (match.index === re.lastIndex) re.lastIndex += 1;
  }
  return rows;
}

function isDateOnly(line: string) {
  return /^\d{2}\.\d{2}\.\d{4}(?:\s+\d{2}\.\d{2}\.\d{4})?$/.test(line);
}

function isAmountOnly(line: string) {
  return /^[+-]?\s*(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}\s*-?\s*(?:EUR|€)?$/i.test(line.trim());
}

function parseColumnar(lines: string[], accountName: string) {
  const dates: string[] = [];
  const amounts: string[] = [];
  const texts: string[] = [];
  for (const line of lines) {
    if (isDateOnly(line)) dates.push(line.split(/\s+/)[0]);
    else if (isAmountOnly(line)) amounts.push(line);
    else texts.push(line);
  }
  const count = dates.length;
  if (count < 1 || count !== amounts.length || texts.length % count !== 0) return [];
  const columns = texts.length / count;
  const rows: RawTransaction[] = [];
  for (let index = 0; index < count; index += 1) {
    const parts: string[] = [];
    for (let column = 0; column < columns; column += 1) parts.push(texts[column * count + index] ?? "");
    const row = finalize(dates[index], [parts.join(" "), amounts[index]], accountName);
    if (row) rows.push(row);
  }
  return rows;
}

function classifyRows(rows: RawTransaction[]): ParsedTransaction[] {
  const parsed = rows.flatMap((row) =>
    categorizeTransaction(row).map((leg) => ({
      date: row.date,
      counterparty: leg.counterparty,
      description: leg.description,
      amount: leg.amount,
      accountName: row.accountName,
      categorySlug: leg.categorySlug,
      name: leg.name,
      paid: true,
      needsReview: leg.needsReview,
      mergedCount: row.mergedCount,
      fingerprint: makeFingerprint({
        account: row.accountName,
        date: row.date,
        amount: leg.amount,
        party: leg.counterparty || leg.name,
      }),
      flags: row.mergedCount > 1 && !leg.flags.includes("merged") ? [...leg.flags, "merged"] : leg.flags,
    })),
  );
  return withUniqueFingerprints(parsed);
}

export function parseN26Statement(text: string, options?: { filename?: string }): ParsedStatement {
  const normalized = normalize(text);
  const modern = parseModernN26(normalized);
  if (modern && modern.rows.length > 0) {
    const transactions = classifyRows(mergeSameDay(modern.rows));
    return {
      accountName: modern.accountName,
      iban: modern.iban,
      periodStart: modern.periodStart,
      periodEnd: modern.periodEnd,
      openingBalance: modern.openingBalance,
      closingBalance: modern.closingBalance,
      warnings: transactions.length ? [] : ["No transactions were found."],
      transactions,
      spaceBalances: modern.spaceBalances,
    };
  }
  const header = headerOf(normalized);
  const accountName = detectAccount(header, options?.filename);
  const { periodStart, periodEnd } = extractPeriod(header);
  const { openingBalance, closingBalance } = extractBalances(header);
  const lines = bodyLines(normalized);

  const rowOriented = parseRowOriented(lines, accountName);
  const columnar = parseColumnar(lines, accountName);
  let raw = rowOriented;
  // Column-major PDF text yields one date per line, then each other column.
  // The row parser then keeps only the last date, so prefer the fuller columnar read.
  if (columnar.length > raw.length) raw = columnar;
  if (raw.length === 0) raw = parseInline(lines, accountName);
  raw = mergeSameDay(raw);

  const transactions = classifyRows(raw);
  const warnings: string[] = [];
  if (!/n26/i.test(normalized) || !/kontoauszug/i.test(normalized)) {
    warnings.push("This file does not look like an N26 Kontoauszug. Check every row before saving.");
  }
  if (transactions.length === 0) {
    warnings.push("No transactions were found. Paste the statement text if this PDF extracted in an unexpected order.");
  }
  if (openingBalance !== null && closingBalance !== null) {
    const movement = round2(transactions.reduce((sum, row) => sum + row.amount, 0));
    const expected = round2(openingBalance + movement);
    if (Math.abs(expected - closingBalance) > 0.05) {
      warnings.push(
        `Opening balance plus transactions is ${expected.toFixed(2)} EUR, but the statement closing balance is ${closingBalance.toFixed(2)} EUR.`,
      );
    }
  }

  return {
    accountName,
    iban: extractIban(header),
    periodStart,
    periodEnd,
    openingBalance,
    closingBalance,
    warnings,
    transactions,
    spaceBalances: [],
  };
}
