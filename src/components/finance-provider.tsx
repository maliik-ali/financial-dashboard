"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { CATEGORIES } from "@/lib/categories";
import { buildDemoLedger } from "@/lib/demo/seed";
import { round2 } from "@/lib/money";
import type { Balance, Entry, EntryInput, LedgerData, StatementCommit, StatementMeta } from "@/lib/types";

type Mode = "demo" | "live";

type FinanceContextValue = {
  mode: Mode;
  email: string | null;
  data: LedgerData;
  loading: boolean;
  error: string | null;
  notice: string | null;
  clearNotice: () => void;
  saveEntries: (entries: EntryInput[]) => Promise<string>;
  updateEntry: (id: string, patch: Partial<EntryInput>) => Promise<void>;
  deleteEntry: (id: string) => Promise<void>;
  commitStatements: (statements: StatementCommit[]) => Promise<string>;
  importCsv: (text: string, defaultMonth: string, defaultAccount: string) => Promise<string>;
  saveRecurring: (item: { id?: string; name: string; amount: number | null; categorySlug: string; active: boolean }) => Promise<void>;
  deleteRecurring: (id: string) => Promise<void>;
  saveBudget: (year: number, monthlyLimit: number) => Promise<void>;
  saveBalance: (accountName: string, asOf: string, balance: number) => Promise<void>;
  seedDemo: () => Promise<void>;
  resetDemo: () => void;
};

const FinanceContext = createContext<FinanceContextValue | null>(null);
const STORAGE = "monatsblatt-demo-v1";

function emptyLedger(): LedgerData {
  return { categories: CATEGORIES, accounts: [], entries: [], recurring: [], statements: [], budgets: [], balances: [] };
}

function readSaved(): LedgerData | null {
  try {
    const raw = localStorage.getItem(STORAGE);
    if (!raw) return null;
    const data = JSON.parse(raw) as LedgerData;
    if (!Array.isArray(data.entries) || !Array.isArray(data.accounts)) return null;
    return { ...data, categories: CATEGORIES };
  } catch {
    return null;
  }
}

function entryFromInput(input: EntryInput): Entry {
  return {
    id: crypto.randomUUID(),
    occurredOn: input.occurredOn,
    name: input.name.trim(),
    counterparty: input.counterparty ?? null,
    description: input.description ?? null,
    amount: round2(input.amount),
    paid: input.paid,
    ignored: input.ignored,
    needsReview: input.needsReview,
    categorySlug: input.categorySlug,
    accountName: input.accountName.trim() || "Personal",
    source: input.source,
    fingerprint: input.fingerprint ?? null,
    mergedCount: input.mergedCount ?? 1,
    statementId: input.statementId ?? null,
  };
}

function withAccounts(data: LedgerData, names: string[]) {
  const accounts = [...data.accounts];
  for (const name of names) {
    const trimmed = name.trim();
    if (trimmed && !accounts.some((account) => account.name === trimmed)) {
      accounts.push({ id: crypto.randomUUID(), name: trimmed, iban: null });
    }
  }
  return accounts;
}

function mergeBalances(current: Balance[], next: Balance[]) {
  const balances = [...current];
  for (const balance of next) {
    const index = balances.findIndex((item) => item.accountName === balance.accountName && item.asOf === balance.asOf);
    if (index >= 0) balances[index] = balance;
    else balances.push(balance);
  }
  return balances;
}

export function FinanceProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode>("demo");
  const [email, setEmail] = useState<string | null>(null);
  const [data, setData] = useState<LedgerData>(emptyLedger);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    (async () => {
      try {
        const response = await fetch("/api/bootstrap");
        const body = await response.json();
        if (cancel) return;
        if (!response.ok) {
          setError(body.error ?? "Could not load the ledger.");
          setLoading(false);
          return;
        }
        if (body.mode === "demo") {
          setMode("demo");
          setData(readSaved() ?? body.data);
        } else {
          setMode("live");
          setEmail(body.email ?? null);
          setData(body.data);
        }
        setLoading(false);
      } catch {
        if (!cancel) {
          setError("Could not load the ledger.");
          setLoading(false);
        }
      }
    })();
    return () => {
      cancel = true;
    };
  }, []);

  useEffect(() => {
    if (!loading && mode === "demo") localStorage.setItem(STORAGE, JSON.stringify(data));
  }, [data, loading, mode]);

  const live = useCallback(async (body: Record<string, unknown>) => {
    const response = await fetch("/api/ledger", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await response.json();
    if (!response.ok) throw new Error(json.error ?? "Request failed.");
    setData(json.data);
    if (json.notice) setNotice(json.notice);
    return json.notice as string;
  }, []);

  const value = useMemo<FinanceContextValue>(() => {
    return {
      mode,
      email,
      data,
      loading,
      error,
      notice,
      clearNotice: () => setNotice(null),
      async saveEntries(entries) {
        if (mode === "demo") {
          const known = new Set(data.entries.map((entry) => entry.fingerprint).filter(Boolean));
          const next = [...data.entries];
          let inserted = 0;
          let skipped = 0;
          for (const input of entries) {
            if (input.fingerprint && known.has(input.fingerprint)) {
              skipped += 1;
              continue;
            }
            if (input.fingerprint) known.add(input.fingerprint);
            next.push(entryFromInput(input));
            inserted += 1;
          }
          setData({ ...data, entries: next, accounts: withAccounts(data, entries.map((entry) => entry.accountName)) });
          const message = `Saved ${inserted} entries${skipped ? `, skipped ${skipped} duplicates` : ""}.`;
          setNotice(message);
          return message;
        }
        return live({ action: "create-entries", entries });
      },
      async updateEntry(id, patch) {
        if (mode === "demo") {
          setData({
            ...data,
            entries: data.entries.map((entry) =>
              entry.id === id
                ? {
                    ...entry,
                    ...patch,
                    name: patch.name?.trim() ?? entry.name,
                    amount: patch.amount !== undefined ? round2(patch.amount) : entry.amount,
                    counterparty: patch.counterparty !== undefined ? patch.counterparty : entry.counterparty,
                    description: patch.description !== undefined ? patch.description : entry.description,
                    accountName: patch.accountName?.trim() || entry.accountName,
                  }
                : entry,
            ),
            accounts: patch.accountName ? withAccounts(data, [patch.accountName]) : data.accounts,
          });
          setNotice("Entry updated.");
          return;
        }
        await live({ action: "update-entry", id, patch });
      },
      async deleteEntry(id) {
        if (mode === "demo") {
          setData({ ...data, entries: data.entries.filter((entry) => entry.id !== id) });
          setNotice("Entry deleted.");
          return;
        }
        await live({ action: "delete-entry", id });
      },
      async commitStatements(statements) {
        if (mode === "demo") {
          const inputs = statements.flatMap((statement) => statement.entries);
          const known = new Set(data.entries.map((entry) => entry.fingerprint).filter(Boolean));
          const next = [...data.entries];
          let inserted = 0;
          let skipped = 0;
          for (const input of inputs) {
            if (input.fingerprint && known.has(input.fingerprint)) {
              skipped += 1;
              continue;
            }
            if (input.fingerprint) known.add(input.fingerprint);
            next.push(entryFromInput(input));
            inserted += 1;
          }
          const statementsMeta: StatementMeta[] = statements.map((statement) => ({
            id: crypto.randomUUID(),
            filename: statement.filename,
            fileHash: statement.fileHash,
            accountName: statement.accountName,
            periodStart: statement.periodStart,
            periodEnd: statement.periodEnd,
            openingBalance: statement.openingBalance,
            closingBalance: statement.closingBalance,
            createdAt: new Date().toISOString(),
          }));
          const balances: Balance[] = statements.flatMap((statement) => {
            if (statement.spaceBalances && statement.spaceBalances.length > 0) return statement.spaceBalances;
            if (statement.periodEnd && statement.closingBalance !== null) {
              return [{ accountName: statement.accountName, asOf: statement.periodEnd, balance: statement.closingBalance }];
            }
            return [];
          });
          setData({
            ...data,
            entries: next,
            accounts: withAccounts(data, [
              ...statements.map((statement) => statement.accountName),
              ...statements.flatMap((statement) => (statement.spaceBalances ?? []).map((space) => space.accountName)),
            ]),
            statements: [...statementsMeta, ...data.statements],
            balances: mergeBalances(data.balances, balances),
          });
          const message = `Saved ${inserted} transactions${skipped ? `, skipped ${skipped} duplicates` : ""}.`;
          setNotice(message);
          return message;
        }
        return live({ action: "commit-statements", statements });
      },
      async importCsv(text, defaultMonth, defaultAccount) {
        if (mode === "live") return live({ action: "import-csv", text, defaultMonth, defaultAccount });
        const { parseExpensesCsv } = await import("@/lib/parser/csv");
        const { makeFingerprint, withUniqueFingerprints } = await import("@/lib/fingerprint");
        const parsed = parseExpensesCsv(text, { defaultMonth, defaultAccount });
        if (parsed.rows.length === 0) throw new Error(parsed.warnings[0] ?? "Nothing to import.");
        const entries = withUniqueFingerprints(
          parsed.rows.map((row) => ({
            occurredOn: row.occurredOn,
            name: row.name,
            counterparty: null,
            description: null,
            amount: row.amount,
            paid: row.paid,
            ignored: false,
            needsReview: false,
            categorySlug: row.categorySlug,
            accountName: row.accountName,
            source: "csv" as const,
            mergedCount: 1,
            fingerprint: makeFingerprint({ account: row.accountName, date: row.occurredOn, amount: row.amount, party: row.name }),
          })),
        );
        const known = new Set(data.entries.map((entry) => entry.fingerprint).filter(Boolean));
        const next = [...data.entries];
        let inserted = 0;
        let skipped = 0;
        for (const input of entries) {
          if (known.has(input.fingerprint)) {
            skipped += 1;
            continue;
          }
          known.add(input.fingerprint);
          next.push(entryFromInput(input));
          inserted += 1;
        }
        setData({ ...data, entries: next, accounts: withAccounts(data, entries.map((entry) => entry.accountName)) });
        const message = `Imported ${inserted} rows${skipped ? `, skipped ${skipped} duplicates` : ""}.`;
        setNotice(message);
        return message;
      },
      async saveRecurring(item) {
        if (mode === "demo") {
          const recurring = item.id
            ? data.recurring.map((row) => (row.id === item.id ? { ...row, ...item, amount: item.amount === null ? null : round2(item.amount), cadence: "monthly" as const } : row))
            : [...data.recurring, { ...item, id: crypto.randomUUID(), cadence: "monthly" as const, amount: item.amount === null ? null : round2(item.amount) }];
          setData({ ...data, recurring });
          setNotice("Recurring item saved.");
          return;
        }
        await live({ action: "save-recurring", item });
      },
      async deleteRecurring(id) {
        if (mode === "demo") {
          setData({ ...data, recurring: data.recurring.filter((item) => item.id !== id) });
          setNotice("Recurring item deleted.");
          return;
        }
        await live({ action: "delete-recurring", id });
      },
      async saveBudget(year, monthlyLimit) {
        if (mode === "demo") {
          const budgets = data.budgets.filter((budget) => budget.year !== year);
          budgets.push({ year, monthlyLimit: round2(monthlyLimit) });
          setData({ ...data, budgets });
          setNotice("Budget saved.");
          return;
        }
        await live({ action: "save-budget", year, monthlyLimit });
      },
      async saveBalance(accountName, asOf, balance) {
        if (mode === "demo") {
          setData({
            ...data,
            accounts: withAccounts(data, [accountName]),
            balances: mergeBalances(data.balances, [{ accountName, asOf, balance: round2(balance) }]),
          });
          setNotice("Balance saved.");
          return;
        }
        await live({ action: "save-balance", accountName, asOf, balance });
      },
      async seedDemo() {
        if (mode === "demo") {
          setData(buildDemoLedger());
          setNotice("Sample year restored.");
          return;
        }
        await live({ action: "seed-demo" });
      },
      resetDemo() {
        localStorage.removeItem(STORAGE);
        setData(buildDemoLedger());
        setNotice("Sample year restored.");
      },
    };
  }, [data, email, error, live, loading, mode, notice]);

  if (loading) {
    return <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">Loading ledger…</div>;
  }
  if (error) {
    return (
      <div className="mx-auto grid min-h-screen max-w-lg place-items-center p-6">
        <div className="rounded-xl border bg-card p-6 text-card-foreground shadow-sm">
          <h1 className="text-lg font-medium">Ledger unavailable</h1>
          <p className="mt-2 text-sm text-muted-foreground">{error}</p>
          <a href="/dashboard" className="mt-4 inline-block text-sm text-primary">
            Try again
          </a>
        </div>
      </div>
    );
  }

  return <FinanceContext.Provider value={value}>{children}</FinanceContext.Provider>;
}

export function useFinance() {
  const context = useContext(FinanceContext);
  if (!context) throw new Error("useFinance must be used inside FinanceProvider");
  return context;
}
