import type { Category } from "@/lib/categories";

export type EntrySource = "statement" | "manual" | "csv" | "demo";

export type Entry = {
  id: string;
  occurredOn: string;
  name: string;
  counterparty: string | null;
  description: string | null;
  amount: number;
  paid: boolean;
  ignored: boolean;
  needsReview: boolean;
  categorySlug: string;
  accountName: string;
  source: EntrySource;
  fingerprint: string | null;
  mergedCount: number;
  statementId: string | null;
};

export type Account = {
  id: string;
  name: string;
  iban: string | null;
};

export type Balance = {
  accountName: string;
  asOf: string;
  balance: number;
};

export type RecurringItem = {
  id: string;
  name: string;
  amount: number | null;
  categorySlug: string;
  active: boolean;
  cadence: "monthly";
};

export type StatementMeta = {
  id: string;
  filename: string;
  fileHash: string | null;
  accountName: string;
  periodStart: string | null;
  periodEnd: string | null;
  openingBalance: number | null;
  closingBalance: number | null;
  createdAt: string;
};

export type Budget = {
  year: number;
  monthlyLimit: number;
};

export type LedgerData = {
  categories: Category[];
  accounts: Account[];
  entries: Entry[];
  recurring: RecurringItem[];
  statements: StatementMeta[];
  budgets: Budget[];
  balances: Balance[];
};

export type SpaceBalance = {
  accountName: string;
  asOf: string;
  balance: number;
};

export type StatementCommit = {
  filename: string;
  fileHash: string | null;
  accountName: string;
  iban: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  openingBalance: number | null;
  closingBalance: number | null;
  /** Closings for every N26 space in one PDF (Personal, Business, Savings). */
  spaceBalances?: SpaceBalance[];
  allowDuplicateFile?: boolean;
  entries: EntryInput[];
};

export type EntryInput = {
  occurredOn: string;
  name: string;
  counterparty?: string | null;
  description?: string | null;
  amount: number;
  paid: boolean;
  ignored: boolean;
  needsReview: boolean;
  categorySlug: string;
  accountName: string;
  source: EntrySource;
  fingerprint?: string | null;
  mergedCount?: number;
  statementId?: string | null;
};
