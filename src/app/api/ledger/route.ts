import { parseExpensesCsv } from "@/lib/parser/csv";
import { makeFingerprint, withUniqueFingerprints } from "@/lib/fingerprint";
import { isSupabaseConfigured, supabaseConfigError } from "@/lib/supabase/env";
import { createServiceClient } from "@/lib/supabase/server";
import {
  commitStatements,
  deleteEntry,
  deleteRecurring,
  insertEntries,
  LedgerError,
  loadLedger,
  saveBalance,
  saveBudget,
  saveRecurring,
  seedDemoYear,
  updateEntry,
} from "@/lib/server/ledger";
import type { EntryInput, StatementCommit } from "@/lib/types";

export const dynamic = "force-dynamic";

function fail(error: unknown) {
  const message = error instanceof Error ? error.message : "Request failed.";
  const status = error instanceof LedgerError ? error.status : 400;
  const code = error instanceof LedgerError ? error.code : undefined;
  return Response.json({ error: message, code }, { status });
}

export async function POST(request: Request) {
  const configError = supabaseConfigError();
  if (configError) return Response.json({ error: configError }, { status: 500 });
  if (!isSupabaseConfigured()) {
    return Response.json({ error: "Supabase is not configured.", demo: true }, { status: 400 });
  }
  const supabase = createServiceClient();
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ error: "Invalid JSON." }, { status: 400 });
  }

  try {
    let notice = "Saved.";
    switch (body.action) {
      case "create-entries": {
        const entries = body.entries as EntryInput[];
        if (!Array.isArray(entries)) throw new LedgerError("Entries are missing.");
        const result = await insertEntries(supabase, entries);
        notice = `Saved ${result.inserted} entries${result.skipped ? `, skipped ${result.skipped} duplicates` : ""}.`;
        break;
      }
      case "update-entry": {
        const id = String(body.id ?? "");
        if (!id) throw new LedgerError("Entry is missing.");
        await updateEntry(supabase, id, (body.patch ?? {}) as Partial<EntryInput>);
        notice = "Entry updated.";
        break;
      }
      case "delete-entry": {
        await deleteEntry(supabase, String(body.id ?? ""));
        notice = "Entry deleted.";
        break;
      }
      case "commit-statements": {
        const statements = body.statements as StatementCommit[];
        if (!Array.isArray(statements)) throw new LedgerError("Statements are missing.");
        const result = await commitStatements(supabase, statements);
        notice = `Saved ${result.inserted} transactions${result.skipped ? `, skipped ${result.skipped} duplicates` : ""}.`;
        break;
      }
      case "import-csv": {
        const text = String(body.text ?? "");
        const parsed = parseExpensesCsv(text, {
          defaultMonth: typeof body.defaultMonth === "string" ? body.defaultMonth : undefined,
          defaultAccount: typeof body.defaultAccount === "string" ? body.defaultAccount : undefined,
        });
        if (parsed.rows.length === 0) throw new LedgerError(parsed.warnings[0] ?? "Nothing to import.");
        const fingerprinted = withUniqueFingerprints(
          parsed.rows.map((row) => ({
            ...row,
            counterparty: null,
            description: null,
            ignored: false,
            needsReview: false,
            source: "csv" as const,
            mergedCount: 1,
            fingerprint: makeFingerprint({
              account: row.accountName,
              date: row.occurredOn,
              amount: row.amount,
              party: row.name,
            }),
          })),
        );
        const result = await insertEntries(supabase, fingerprinted);
        notice = `Imported ${result.inserted} rows${result.skipped ? `, skipped ${result.skipped} duplicates` : ""}.`;
        break;
      }
      case "save-recurring": {
        const item = body.item as { id?: string; name: string; amount: number | null; categorySlug: string; active: boolean };
        await saveRecurring(supabase, item);
        notice = "Recurring item saved.";
        break;
      }
      case "delete-recurring": {
        await deleteRecurring(supabase, String(body.id ?? ""));
        notice = "Recurring item deleted.";
        break;
      }
      case "save-budget": {
        await saveBudget(supabase, Number(body.year), Number(body.monthlyLimit));
        notice = "Budget saved.";
        break;
      }
      case "save-balance": {
        await saveBalance(supabase, String(body.accountName ?? ""), String(body.asOf ?? ""), Number(body.balance));
        notice = "Balance saved.";
        break;
      }
      case "seed-demo": {
        const count = await seedDemoYear(supabase);
        notice = `Loaded ${count} fictional sample rows.`;
        break;
      }
      default:
        throw new LedgerError("Unknown action.");
    }
    const data = await loadLedger(supabase);
    return Response.json({ ok: true, data, notice });
  } catch (error) {
    return fail(error);
  }
}
