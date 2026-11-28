"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSyncExternalStore, useState } from "react";
import { categoryBySlug } from "@/lib/categories";
import { makeFingerprint } from "@/lib/fingerprint";
import { formatEUR } from "@/lib/money";
import { REVIEW_STORAGE_KEY, commitPayload, type ReviewBatch, type ReviewRow } from "@/lib/review";
import { useFinance } from "@/components/finance-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/controls";

const reviewListeners = new Set<() => void>();

function readReviewRaw() {
  return sessionStorage.getItem(REVIEW_STORAGE_KEY);
}

function writeReviewRaw(value: string | null) {
  if (value === null) sessionStorage.removeItem(REVIEW_STORAGE_KEY);
  else sessionStorage.setItem(REVIEW_STORAGE_KEY, value);
  reviewListeners.forEach((listener) => listener());
}

function subscribeReview(listener: () => void) {
  reviewListeners.add(listener);
  return () => reviewListeners.delete(listener);
}

function parseBatch(raw: string | null): ReviewBatch | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as ReviewBatch;
  } catch {
    return null;
  }
}

export function ReviewView() {
  const { data, commitStatements } = useFinance();
  const router = useRouter();
  const raw = useSyncExternalStore(subscribeReview, readReviewRaw, () => null);
  const stored = parseBatch(raw);
  const [draft, setDraft] = useState<ReviewBatch | null>(null);
  const batch = draft ?? stored;
  const [error, setError] = useState<string | null>(null);
  const [allowDuplicateFile, setAllowDuplicateFile] = useState(false);
  const [saving, setSaving] = useState(false);

  function update(localId: string, patch: Partial<ReviewRow>) {
    if (!batch) return;
    const next = {
      ...batch,
      rows: batch.rows.map((row) => {
        if (row.localId !== localId) return row;
        const merged = { ...row, ...patch };
        const fingerprint = makeFingerprint({
          account: merged.accountName,
          date: merged.date,
          amount: merged.amount,
          party: merged.counterparty || merged.name,
        });
        const duplicate = data.entries.some((entry) => entry.fingerprint === fingerprint);
        return { ...merged, fingerprint, duplicate, include: duplicate ? false : merged.include };
      }),
    };
    setDraft(next);
    writeReviewRaw(JSON.stringify(next));
  }

  if (!batch || batch.rows.length === 0) {
    return (
      <div>
        <h1 className="text-2xl font-semibold">Nothing to review</h1>
        <Link href="/upload" className="mt-3 inline-block text-sm text-primary">
          Upload a statement
        </Link>
      </div>
    );
  }

  const included = batch.rows.filter((row) => row.include && !row.duplicate).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Review</h1>
          <p className="text-sm text-muted-foreground">Confirm the category, uncheck rows you do not want, and mark anything that should stay out of the totals.</p>
        </div>
        <Button
          type="button"
          disabled={saving || included === 0}
          onClick={async () => {
            setSaving(true);
            setError(null);
            try {
              const message = await commitStatements(commitPayload(batch, allowDuplicateFile));
              writeReviewRaw(null);
              setDraft(null);
              const month = batch.rows[0]?.date.slice(0, 7) ?? "";
              router.push(`/entries?month=${month}`);
              void message;
            } catch (cause) {
              const message = cause instanceof Error ? cause.message : "Could not save.";
              setError(message);
              if (message.includes("already imported")) setAllowDuplicateFile(true);
            } finally {
              setSaving(false);
            }
          }}
        >
          Save {included} rows
        </Button>
      </div>
      {batch.statements.flatMap((statement) => statement.warnings).map((warning) => (
        <p key={warning} className="rounded-xl border border-chart-2/40 bg-chart-2/10 px-4 py-2 text-sm">
          {warning}
        </p>
      ))}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {allowDuplicateFile ? (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={allowDuplicateFile} onChange={(event) => setAllowDuplicateFile(event.target.checked)} />
          Import this file again anyway
        </label>
      ) : null}
      <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="text-left text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Save</th>
              <th className="px-3 py-2 font-medium">Date</th>
              <th className="px-3 py-2 font-medium">Name</th>
              <th className="px-3 py-2 font-medium">Category</th>
              <th className="px-3 py-2 font-medium">Amount</th>
              <th className="px-3 py-2 font-medium">Flags</th>
            </tr>
          </thead>
          <tbody>
            {batch.rows.map((row) => (
              <tr key={row.localId} className={row.needsReview ? "border-t bg-accent/40" : "border-t"}>
                <td className="px-3 py-2">
                  <input
                    type="checkbox"
                    checked={row.include && !row.duplicate}
                    disabled={row.duplicate}
                    aria-label={`Save ${row.name}`}
                    onChange={(event) => update(row.localId, { include: event.target.checked })}
                  />
                </td>
                <td className="px-3 py-2 whitespace-nowrap">
                  {row.date}
                  <div className="text-xs text-muted-foreground">{row.accountName}</div>
                </td>
                <td className="px-3 py-2">
                  <input className={inputClass + " w-full"} value={row.name} onChange={(event) => update(row.localId, { name: event.target.value })} />
                  <div className="mt-1 text-xs text-muted-foreground">{row.counterparty}</div>
                </td>
                <td className="px-3 py-2">
                  <select
                    className={inputClass}
                    value={row.categorySlug}
                    onChange={(event) => {
                      const slug = event.target.value;
                      const category = categoryBySlug(slug, data.categories);
                      let amount = row.amount;
                      if (category?.kind === "income") amount = Math.abs(amount);
                      else if (category?.kind === "expense" || category?.kind === "cash") amount = -Math.abs(amount);
                      update(row.localId, { categorySlug: slug, amount, needsReview: false });
                    }}
                  >
                    {[...data.categories].sort((a, b) => a.sortOrder - b.sortOrder).map((category) => (
                      <option key={category.slug} value={category.slug}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                  <label className="mt-1 flex items-center gap-2 text-xs">
                    <input type="checkbox" checked={row.ignored} onChange={(event) => update(row.localId, { ignored: event.target.checked })} />
                    Ignore in totals
                  </label>
                </td>
                <td className="px-3 py-2 whitespace-nowrap tabular-nums">{formatEUR(row.amount)}</td>
                <td className="px-3 py-2">
                  <div className="flex flex-wrap gap-1">
                    {row.duplicate ? <Badge variant="secondary">Duplicate</Badge> : null}
                    {row.flags.includes("merged") ? <Badge variant="outline">Merged {row.mergedCount}</Badge> : null}
                    {row.flags.includes("split") ? <Badge variant="outline">Split</Badge> : null}
                    {row.flags.includes("cash") ? <Badge>Cash</Badge> : null}
                    {row.flags.includes("transfer") ? <Badge variant="outline">Transfer</Badge> : null}
                    {row.needsReview ? <Badge variant="destructive">Check</Badge> : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
