import type { SupabaseClient, User } from "@supabase/supabase-js";
import { CATEGORIES, DEFAULT_RECURRING, isKnownSlug, type Category } from "@/lib/categories";
import { buildDemoLedger } from "@/lib/demo/seed";
import { round2 } from "@/lib/money";
import type { Account, Balance, Budget, Entry, EntryInput, EntrySource, LedgerData, RecurringItem, StatementMeta } from "@/lib/types";

export class LedgerError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status = 400, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export function validateEntry(input: EntryInput) {
  if (!DATE.test(input.occurredOn)) return "Date must be YYYY-MM-DD.";
  if (!input.name?.trim()) return "Name is required.";
  if (!Number.isFinite(input.amount) || input.amount === 0) return "Amount cannot be zero.";
  if (!isKnownSlug(input.categorySlug)) return `Unknown category “${input.categorySlug}”.`;
  if (!input.accountName?.trim()) return "Account is required.";
  if (!["statement", "manual", "csv", "demo"].includes(input.source)) return "Unknown source.";
  return null;
}

async function upsertAccount(supabase: SupabaseClient, userId: string, name: string, iban?: string | null) {
  const trimmed = name.trim() || "Personal";
  const existing = await supabase.from("accounts").select("id, iban").eq("user_id", userId).eq("name", trimmed).maybeSingle();
  if (existing.error) throw new LedgerError(existing.error.message);
  if (existing.data) {
    if (iban && !existing.data.iban) {
      await supabase.from("accounts").update({ iban }).eq("id", existing.data.id);
    }
    return existing.data.id as string;
  }
  const inserted = await supabase.from("accounts").insert({ user_id: userId, name: trimmed, iban: iban ?? null }).select("id").single();
  if (inserted.error) throw new LedgerError(inserted.error.message);
  return inserted.data.id as string;
}

async function upsertMonth(supabase: SupabaseClient, userId: string, iso: string) {
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  const result = await supabase
    .from("months")
    .upsert({ user_id: userId, year, month }, { onConflict: "user_id,year,month" })
    .select("id")
    .single();
  if (result.error) throw new LedgerError(result.error.message);
  return result.data.id as string;
}

async function existingFingerprints(supabase: SupabaseClient, userId: string, fingerprints: string[]) {
  const found = new Set<string>();
  const unique = [...new Set(fingerprints)];
  for (let index = 0; index < unique.length; index += 100) {
    const slice = unique.slice(index, index + 100);
    const result = await supabase.from("entries").select("fingerprint").eq("user_id", userId).in("fingerprint", slice);
    if (result.error) throw new LedgerError(result.error.message);
    for (const row of result.data ?? []) {
      if (row.fingerprint) found.add(row.fingerprint as string);
    }
  }
  return found;
}

export async function ensureDefaults(supabase: SupabaseClient, user: Pick<User, "id" | "email">) {
  const categories = await supabase.from("categories").select("slug").limit(1);
  if (categories.error) {
    throw new LedgerError(
      `Database is not ready (${categories.error.message}). Run supabase/migrations/20261128090000_init.sql in the Supabase SQL editor.`,
    );
  }
  if (!categories.data?.length) {
    throw new LedgerError("Categories are not seeded. Run the SQL migration.");
  }

  const profile = await supabase.from("profiles").select("id").eq("id", user.id).maybeSingle();
  if (profile.error) throw new LedgerError(profile.error.message);
  if (!profile.data) {
    const inserted = await supabase.from("profiles").insert({
      id: user.id,
      email: user.email,
      display_name: "Malik Ali",
    });
    if (inserted.error) throw new LedgerError(inserted.error.message);
  }

  const accounts = await supabase.from("accounts").select("id").eq("user_id", user.id).limit(1);
  if (accounts.error) throw new LedgerError(accounts.error.message);
  if (!accounts.data?.length) {
    const inserted = await supabase.from("accounts").insert([
      { user_id: user.id, name: "Personal" },
      { user_id: user.id, name: "Business" },
      { user_id: user.id, name: "Savings" },
    ]);
    if (inserted.error) throw new LedgerError(inserted.error.message);
  }

  const recurring = await supabase.from("recurring_items").select("id", { count: "exact", head: true }).eq("user_id", user.id);
  if (recurring.error) throw new LedgerError(recurring.error.message);
  if (!recurring.count) {
    const inserted = await supabase.from("recurring_items").insert(
      DEFAULT_RECURRING.map((item) => ({
        user_id: user.id,
        name: item.name,
        amount: item.amount,
        category_slug: item.categorySlug,
        cadence: "monthly",
        active: true,
      })),
    );
    if (inserted.error) throw new LedgerError(inserted.error.message);
  }
}

function mapCategory(row: { slug: string; name: string; section: string; kind: Category["kind"]; is_recurring: boolean; sort_order: number }): Category {
  return {
    slug: row.slug,
    name: row.name,
    section: row.section,
    kind: row.kind,
    isRecurring: row.is_recurring,
    sortOrder: row.sort_order,
  };
}

export async function loadLedger(supabase: SupabaseClient, userId: string): Promise<LedgerData> {
  const [categories, accounts, entries, recurring, statements, budgets, balances] = await Promise.all([
    supabase.from("categories").select("*").order("sort_order"),
    supabase.from("accounts").select("*").eq("user_id", userId).order("name"),
    supabase.from("entries").select("*").eq("user_id", userId).order("occurred_on"),
    supabase.from("recurring_items").select("*").eq("user_id", userId).order("name"),
    supabase.from("statements").select("*").eq("user_id", userId).order("created_at", { ascending: false }),
    supabase.from("budgets").select("*").eq("user_id", userId),
    supabase.from("account_balances").select("*").eq("user_id", userId).order("as_of"),
  ]);
  for (const result of [categories, accounts, entries, recurring, statements, budgets, balances]) {
    if (result.error) throw new LedgerError(result.error.message);
  }

  const accountName = new Map((accounts.data ?? []).map((account) => [account.id as string, account.name as string]));
  const mappedAccounts: Account[] = (accounts.data ?? []).map((account) => ({
    id: account.id as string,
    name: account.name as string,
    iban: (account.iban as string | null) ?? null,
  }));
  const mappedEntries: Entry[] = (entries.data ?? []).map((row) => ({
    id: row.id as string,
    occurredOn: String(row.occurred_on).slice(0, 10),
    name: row.name as string,
    counterparty: (row.counterparty as string | null) ?? null,
    description: (row.description as string | null) ?? null,
    amount: Number(row.amount),
    paid: Boolean(row.paid),
    ignored: Boolean(row.ignored),
    needsReview: Boolean(row.needs_review),
    categorySlug: row.category_slug as string,
    accountName: accountName.get(row.account_id as string) ?? "Personal",
    source: row.source as EntrySource,
    fingerprint: (row.fingerprint as string | null) ?? null,
    mergedCount: Number(row.merged_count ?? 1),
    statementId: (row.statement_id as string | null) ?? null,
  }));
  const mappedRecurring: RecurringItem[] = (recurring.data ?? []).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    amount: Number(row.amount),
    categorySlug: row.category_slug as string,
    active: Boolean(row.active),
    cadence: "monthly",
  }));
  const mappedStatements: StatementMeta[] = (statements.data ?? []).map((row) => ({
    id: row.id as string,
    filename: row.filename as string,
    fileHash: (row.file_hash as string | null) ?? null,
    accountName: accountName.get(row.account_id as string) ?? "Personal",
    periodStart: row.period_start ? String(row.period_start).slice(0, 10) : null,
    periodEnd: row.period_end ? String(row.period_end).slice(0, 10) : null,
    openingBalance: row.opening_balance === null ? null : Number(row.opening_balance),
    closingBalance: row.closing_balance === null ? null : Number(row.closing_balance),
    createdAt: row.created_at as string,
  }));
  const mappedBudgets: Budget[] = (budgets.data ?? []).map((row) => ({
    year: Number(row.year),
    monthlyLimit: Number(row.monthly_limit),
  }));
  const mappedBalances: Balance[] = (balances.data ?? []).map((row) => ({
    accountName: accountName.get(row.account_id as string) ?? "Personal",
    asOf: String(row.as_of).slice(0, 10),
    balance: Number(row.balance),
  }));

  return {
    categories: (categories.data ?? []).map((row) => mapCategory(row as Parameters<typeof mapCategory>[0])),
    accounts: mappedAccounts,
    entries: mappedEntries,
    recurring: mappedRecurring,
    statements: mappedStatements,
    budgets: mappedBudgets,
    balances: mappedBalances,
  };
}

export async function insertEntries(
  supabase: SupabaseClient,
  userId: string,
  inputs: EntryInput[],
  statementId: string | null = null,
) {
  for (const input of inputs) {
    const problem = validateEntry(input);
    if (problem) throw new LedgerError(problem);
  }
  const existing = await existingFingerprints(
    supabase,
    userId,
    inputs.map((input) => input.fingerprint).filter((fingerprint): fingerprint is string => Boolean(fingerprint)),
  );
  const fresh = inputs.filter((input) => !input.fingerprint || !existing.has(input.fingerprint));
  const skipped = inputs.length - fresh.length;
  if (fresh.length === 0) return { inserted: 0, skipped };

  const accountIds = new Map<string, string>();
  const monthIds = new Map<string, string>();
  const rows = [];
  for (const input of fresh) {
    const accountKey = input.accountName.trim();
    if (!accountIds.has(accountKey)) accountIds.set(accountKey, await upsertAccount(supabase, userId, accountKey));
    const monthKey = input.occurredOn.slice(0, 7);
    if (!monthIds.has(monthKey)) monthIds.set(monthKey, await upsertMonth(supabase, userId, input.occurredOn));
    rows.push({
      user_id: userId,
      month_id: monthIds.get(monthKey),
      account_id: accountIds.get(accountKey),
      statement_id: input.statementId ?? statementId,
      category_slug: input.categorySlug,
      occurred_on: input.occurredOn,
      name: input.name.trim(),
      counterparty: input.counterparty?.trim() || null,
      description: input.description?.trim() || null,
      amount: round2(input.amount),
      paid: input.paid,
      ignored: input.ignored,
      needs_review: input.needsReview,
      source: input.source,
      fingerprint: input.fingerprint || null,
      merged_count: input.mergedCount ?? 1,
    });
  }
  const inserted = await supabase.from("entries").insert(rows);
  if (inserted.error) throw new LedgerError(inserted.error.message);
  return { inserted: rows.length, skipped };
}

export type StatementCommit = {
  filename: string;
  fileHash: string | null;
  accountName: string;
  iban: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  openingBalance: number | null;
  closingBalance: number | null;
  allowDuplicateFile?: boolean;
  entries: EntryInput[];
};

export async function commitStatements(supabase: SupabaseClient, userId: string, statements: StatementCommit[]) {
  let inserted = 0;
  let skipped = 0;
  for (const statement of statements) {
    if (statement.fileHash && !statement.allowDuplicateFile) {
      const existing = await supabase
        .from("statements")
        .select("id")
        .eq("user_id", userId)
        .eq("file_hash", statement.fileHash)
        .limit(1);
      if (existing.error) throw new LedgerError(existing.error.message);
      if (existing.data?.length) {
        throw new LedgerError("This PDF was already imported.", 409, "duplicate-file");
      }
    }
    const accountId = await upsertAccount(supabase, userId, statement.accountName, statement.iban);
    const saved = await supabase
      .from("statements")
      .insert({
        user_id: userId,
        account_id: accountId,
        filename: statement.filename || "statement.pdf",
        file_hash: statement.fileHash,
        period_start: statement.periodStart,
        period_end: statement.periodEnd,
        opening_balance: statement.openingBalance,
        closing_balance: statement.closingBalance,
      })
      .select("id")
      .single();
    if (saved.error) throw new LedgerError(saved.error.message);
    if (statement.periodEnd && statement.closingBalance !== null) {
      const balance = await supabase.from("account_balances").upsert(
        {
          user_id: userId,
          account_id: accountId,
          as_of: statement.periodEnd,
          balance: statement.closingBalance,
          source: "statement",
        },
        { onConflict: "account_id,as_of" },
      );
      if (balance.error) throw new LedgerError(balance.error.message);
    }
    const result = await insertEntries(supabase, userId, statement.entries, saved.data.id as string);
    inserted += result.inserted;
    skipped += result.skipped;
  }
  return { inserted, skipped };
}

export async function updateEntry(supabase: SupabaseClient, userId: string, id: string, patch: Partial<EntryInput>) {
  const payload: Record<string, unknown> = {};
  if (patch.occurredOn) {
    if (!DATE.test(patch.occurredOn)) throw new LedgerError("Date must be YYYY-MM-DD.");
    payload.occurred_on = patch.occurredOn;
    payload.month_id = await upsertMonth(supabase, userId, patch.occurredOn);
  }
  if (patch.name !== undefined) payload.name = patch.name.trim();
  if (patch.counterparty !== undefined) payload.counterparty = patch.counterparty?.trim() || null;
  if (patch.description !== undefined) payload.description = patch.description?.trim() || null;
  if (patch.amount !== undefined) {
    if (!Number.isFinite(patch.amount) || patch.amount === 0) throw new LedgerError("Amount cannot be zero.");
    payload.amount = round2(patch.amount);
  }
  if (patch.paid !== undefined) payload.paid = patch.paid;
  if (patch.ignored !== undefined) payload.ignored = patch.ignored;
  if (patch.needsReview !== undefined) payload.needs_review = patch.needsReview;
  if (patch.categorySlug) {
    if (!isKnownSlug(patch.categorySlug)) throw new LedgerError("Unknown category.");
    payload.category_slug = patch.categorySlug;
  }
  if (patch.accountName) payload.account_id = await upsertAccount(supabase, userId, patch.accountName);
  const result = await supabase.from("entries").update(payload).eq("id", id).eq("user_id", userId);
  if (result.error) throw new LedgerError(result.error.message);
}

export async function deleteEntry(supabase: SupabaseClient, userId: string, id: string) {
  const result = await supabase.from("entries").delete().eq("id", id).eq("user_id", userId);
  if (result.error) throw new LedgerError(result.error.message);
}

export async function saveRecurring(
  supabase: SupabaseClient,
  userId: string,
  item: { id?: string; name: string; amount: number; categorySlug: string; active: boolean },
) {
  if (!item.name.trim()) throw new LedgerError("Name is required.");
  if (!Number.isFinite(item.amount) || item.amount < 0) throw new LedgerError("Amount must be zero or more.");
  if (!isKnownSlug(item.categorySlug)) throw new LedgerError("Unknown category.");
  const payload = {
    user_id: userId,
    name: item.name.trim(),
    amount: round2(item.amount),
    category_slug: item.categorySlug,
    active: item.active,
    cadence: "monthly",
  };
  const result = item.id
    ? await supabase.from("recurring_items").update(payload).eq("id", item.id).eq("user_id", userId)
    : await supabase.from("recurring_items").insert(payload);
  if (result.error) throw new LedgerError(result.error.message);
}

export async function deleteRecurring(supabase: SupabaseClient, userId: string, id: string) {
  const result = await supabase.from("recurring_items").delete().eq("id", id).eq("user_id", userId);
  if (result.error) throw new LedgerError(result.error.message);
}

export async function saveBudget(supabase: SupabaseClient, userId: string, year: number, monthlyLimit: number) {
  if (!Number.isInteger(year) || year < 2000 || year > 2100) throw new LedgerError("Choose a year.");
  if (!Number.isFinite(monthlyLimit) || monthlyLimit < 0) throw new LedgerError("Budget must be zero or more.");
  const result = await supabase.from("budgets").upsert(
    { user_id: userId, year, monthly_limit: round2(monthlyLimit) },
    { onConflict: "user_id,year" },
  );
  if (result.error) throw new LedgerError(result.error.message);
}

export async function saveBalance(supabase: SupabaseClient, userId: string, accountName: string, asOf: string, balance: number) {
  if (!DATE.test(asOf)) throw new LedgerError("Date must be YYYY-MM-DD.");
  if (!Number.isFinite(balance)) throw new LedgerError("Balance must be a number.");
  const accountId = await upsertAccount(supabase, userId, accountName);
  const result = await supabase.from("account_balances").upsert(
    { user_id: userId, account_id: accountId, as_of: asOf, balance: round2(balance), source: "manual" },
    { onConflict: "account_id,as_of" },
  );
  if (result.error) throw new LedgerError(result.error.message);
}

export async function seedDemoYear(supabase: SupabaseClient, userId: string) {
  const existing = await supabase.from("entries").select("id", { count: "exact", head: true }).eq("user_id", userId);
  if (existing.error) throw new LedgerError(existing.error.message);
  if (existing.count) throw new LedgerError("Sample year loads only into an empty ledger.", 409);
  const demo = buildDemoLedger();
  await insertEntries(
    supabase,
    userId,
    demo.entries.map((entry) => ({ ...entry, source: "demo" as const })),
  );
  for (const balance of demo.balances) {
    await saveBalance(supabase, userId, balance.accountName, balance.asOf, balance.balance);
  }
  for (const budget of demo.budgets) {
    await saveBudget(supabase, userId, budget.year, budget.monthlyLimit);
  }
  return demo.entries.length;
}

export function fallbackCategories() {
  return CATEGORIES;
}
