import { makeFingerprint } from "@/lib/fingerprint";
import type { ParsedStatement, ParsedTransaction } from "@/lib/parser/n26";
import type { EntryInput } from "@/lib/types";

export const REVIEW_STORAGE_KEY = "monatsblatt-review-v1";

export type ReviewStatement = {
  filename: string;
  fileHash: string | null;
  accountName: string;
  iban: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  openingBalance: number | null;
  closingBalance: number | null;
  spaceBalances: { accountName: string; asOf: string; balance: number }[];
  warnings: string[];
};

export type ReviewRow = ParsedTransaction & {
  localId: string;
  statementIndex: number;
  include: boolean;
  duplicate: boolean;
  ignored: boolean;
};

export type ReviewBatch = {
  statements: ReviewStatement[];
  rows: ReviewRow[];
};

export function statementFromParsed(parsed: ParsedStatement, filename: string, fileHash: string | null): ReviewStatement {
  return {
    filename,
    fileHash,
    accountName: parsed.accountName,
    iban: parsed.iban,
    periodStart: parsed.periodStart,
    periodEnd: parsed.periodEnd,
    openingBalance: parsed.openingBalance,
    closingBalance: parsed.closingBalance,
    spaceBalances: parsed.spaceBalances ?? [],
    warnings: parsed.warnings,
  };
}

export function buildReviewBatch(
  parts: { statement: ReviewStatement; transactions: ParsedTransaction[] }[],
  existing: Iterable<string | null>,
): ReviewBatch {
  const known = new Set([...existing].filter((fingerprint): fingerprint is string => Boolean(fingerprint)));
  const rows: ReviewRow[] = [];
  parts.forEach((part, statementIndex) => {
    for (const transaction of part.transactions) {
      const duplicate = known.has(transaction.fingerprint);
      known.add(transaction.fingerprint);
      rows.push({
        ...transaction,
        localId: crypto.randomUUID(),
        statementIndex,
        include: !duplicate,
        duplicate,
        ignored: false,
      });
    }
  });
  return { statements: parts.map((part) => part.statement), rows };
}

export function commitPayload(batch: ReviewBatch, allowDuplicateFile = false) {
  return batch.statements.map((statement, index) => ({
    ...statement,
    allowDuplicateFile,
    entries: batch.rows
      .filter((row) => row.statementIndex === index && row.include && !row.duplicate)
      .map((row) => toEntry(row, statement.accountName)),
  }));
}

export function toEntry(row: ReviewRow, fallbackAccount: string): EntryInput {
  const accountName = row.accountName || fallbackAccount;
  return {
    occurredOn: row.date,
    name: row.name.trim() || "Untitled",
    counterparty: row.counterparty,
    description: row.description,
    amount: row.amount,
    paid: row.paid,
    ignored: row.ignored,
    needsReview: row.needsReview,
    categorySlug: row.categorySlug,
    accountName,
    source: "statement",
    mergedCount: row.mergedCount,
    fingerprint: makeFingerprint({
      account: accountName,
      date: row.date,
      amount: row.amount,
      party: row.counterparty || row.name,
    }),
  };
}
