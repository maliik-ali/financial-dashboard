import type { RawTransaction } from "@/lib/categorize";
import { findLastAmount, germanDateToIso, round2 } from "@/lib/money";

export type ModernParse = {
  accountName: string;
  iban: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  openingBalance: number | null;
  closingBalance: number | null;
  spaceBalances: { accountName: string; asOf: string; balance: number }[];
  rows: RawTransaction[];
};

const AMOUNT_LINE = /^(\d{2}\.\d{2}\.\d{4})\s+([+-]?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})\s*€$/;
const WERT_WITH_AMOUNT = /^Wertstellung\s+\d{2}\.\d{2}\.\d{4}\s+(\d{2}\.\d{2}\.\d{4})\s+([+-]?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})\s*€$/i;

function isNoise(line: string) {
  return (
    /^wertstellung\b/i.test(line) ||
    /^(mastercard|lastschriften|gutschriften|belastungen)\b/i.test(line) ||
    /^iban:/i.test(line) ||
    /^bic:/i.test(line) ||
    /beschreibung\s+verbuchungsdatum/i.test(line) ||
    /vorl[aä]ufiger/i.test(line) ||
    /^kontoauszug$/i.test(line) ||
    /^erstellt am$/i.test(line) ||
    /^\d+\s*\/\s*\d+$/.test(line) ||
    /^space iban/i.test(line) ||
    /^datum ge[oö]ffnet/i.test(line) ||
    /zusammenfassung/i.test(line) ||
    /^anmerkung$/i.test(line) ||
    /^dein (alter|neuer) kontostand/i.test(line) ||
    /^(ausgehende|einkommende) transaktionen/i.test(line) ||
    /europaplatz/i.test(line) ||
    /ursprungsbetrag/i.test(line) ||
    /^\d{2}\.\d{2}\.\d{4}$/.test(line) ||
    /^\d{2}\.\d{2}\.\d{4}\s+bis\s+\d{2}\.\d{2}\.\d{4}$/i.test(line) ||
    /^beschreibung$/i.test(line) ||
    /•\s*bic:/i.test(line)
  );
}

function merchantFrom(lines: string[], holder: string) {
  const parts: string[] = [];
  for (const line of lines) {
    if (!line || isNoise(line)) continue;
    if (holder && line.toLowerCase() === holder.toLowerCase()) continue;
    if (/^space:/i.test(line)) continue;
    if (/\d{6,}/.test(line) && parts.length > 0) break;
    parts.push(line);
    if (parts.length === 2) break;
  }
  return parts.join(" ").replace(/\s+/g, " ").trim().slice(0, 48);
}

function purposeFrom(lines: string[]) {
  return lines
    .filter((line) => line && !isNoise(line) && !/^space:/i.test(line))
    .slice(2)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

/** N26 app statements from 2026: merchant block, then Wertstellung, then booking date and amount. */
export function parseModernN26(text: string): ModernParse | null {
  if (!/wertstellung/i.test(text) || !/kontoauszug/i.test(text)) return null;
  const lines = text
    .replace(/\u00a0|\u202f|\u2007/g, " ")
    .replace(/\u2212/g, "-")
    .split(/\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const holder = lines[0] ?? "";
  const period = text.match(/(\d{2}\.\d{2}\.\d{4})\s+bis\s+(\d{2}\.\d{2}\.\d{4})/i);
  const ibanMatch = text.match(/IBAN:\s*([A-Z]{2}[A-Z0-9 ]{10,42})/i);
  const iban = ibanMatch ? ibanMatch[1].replace(/\s+/g, "").replace(/(.{4})/g, "$1 ").trim() : null;

  let account = "Personal";
  let opening: number | null = null;
  let closing: number | null = null;
  const spaceBalances: ModernParse["spaceBalances"] = [];
  const rows: RawTransaction[] = [];
  let buffer: string[] = [];

  const push = (dateRaw: string, amountRaw: string) => {
    const date = germanDateToIso(dateRaw);
    const amount = findLastAmount(amountRaw)?.value;
    if (!date || amount === undefined || amount === 0) {
      buffer = [];
      return;
    }
    const counterparty = merchantFrom(buffer, holder) || "Unknown";
    const description = purposeFrom(buffer);
    rows.push({
      date,
      counterparty,
      description,
      bookingType: buffer.find((line) => /mastercard|lastschrift|gutschrift|belastung/i.test(line)) ?? "",
      amount: round2(amount),
      mergedCount: 1,
      accountName: account,
    });
    buffer = [];
  };

  for (const line of lines) {
    if (/^space:\s*business/i.test(line)) {
      account = "Business";
      buffer = [];
      continue;
    }
    if (/^space:\s*savings/i.test(line)) {
      account = "Savings";
      buffer = [];
      continue;
    }
    const newer = line.match(/Dein neuer Kontostand\s+([+-]?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})\s*€/i);
    if (newer) {
      const balance = findLastAmount(newer[1])?.value;
      if (balance !== undefined && period) {
        const asOf = germanDateToIso(period[2]);
        if (asOf) spaceBalances.push({ accountName: account, asOf, balance });
        if (closing === null) closing = balance;
      }
      continue;
    }
    const older = line.match(/Dein alter Kontostand\s+([+-]?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})\s*€/i);
    if (older && opening === null) {
      opening = findLastAmount(older[1])?.value ?? null;
      continue;
    }
    const inline = line.match(WERT_WITH_AMOUNT);
    if (inline) {
      push(inline[1], inline[2]);
      continue;
    }
    const amountLine = line.match(AMOUNT_LINE);
    if (amountLine) {
      push(amountLine[1], amountLine[2]);
      continue;
    }
    buffer.push(line);
  }

  if (rows.length === 0) return null;
  return {
    accountName: "Personal",
    iban,
    periodStart: period ? germanDateToIso(period[1]) : null,
    periodEnd: period ? germanDateToIso(period[2]) : null,
    openingBalance: opening,
    closingBalance: closing,
    spaceBalances,
    rows,
  };
}
