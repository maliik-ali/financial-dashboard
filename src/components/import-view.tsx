"use client";

import { useState } from "react";
import { parseExpensesCsv } from "@/lib/parser/csv";
import { formatEUR } from "@/lib/money";
import { useFinance } from "@/components/finance-provider";
import { useMonth } from "@/components/month-switcher";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/controls";

const EXAMPLE = `month,section,name,amount,paid,account
2026-01,Autodebit,Rent,1338,TRUE,Personal
2026-01,Income,Kindergeld,1036,TRUE,Personal
2026-01,Grocery,Edeka,80.20,TRUE,Personal
2026-01,Grocery,Pathan,40,TRUE,Personal
2026-01,One Time Bills/Payment,GEZ,18.36,FALSE,Personal`;

export function ImportView() {
  const { importCsv } = useFinance();
  const { month } = useMonth();
  const [text, setText] = useState("");
  const [defaultMonth, setDefaultMonth] = useState(month);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const preview = text.trim() ? parseExpensesCsv(text, { defaultMonth }) : null;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Import CSV</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Export each tab of Monthly Expenses 2026, or one file with columns month, section, name, amount, paid, account. A sheet-style file uses section headers (Autodebit, Income, Grocery) and needs the month below. German <span className="font-mono">1.338,00</span> amounts and semicolon separators are accepted. The Autodebit Grocery total is skipped when Edeka, Pathan, or Outing lines are present.
        </p>
      </div>
      <label className="text-sm text-muted-foreground">
        Month for sheet-style files
        <input className={`${inputClass} mt-1 block`} type="month" value={defaultMonth} onChange={(event) => setDefaultMonth(event.target.value)} />
      </label>
      <input
        type="file"
        accept=".csv,text/csv"
        onChange={async (event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          setText(await file.text());
        }}
      />
      <textarea className="min-h-48 rounded-xl border bg-card p-3 font-mono text-xs" value={text} onChange={(event) => setText(event.target.value)} placeholder={EXAMPLE} />
      <div className="flex gap-2">
        <Button
          type="button"
          disabled={busy || !preview?.rows.length}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              await importCsv(text, defaultMonth, "Personal");
              setText("");
            } catch (cause) {
              setError(cause instanceof Error ? cause.message : "Import failed.");
            } finally {
              setBusy(false);
            }
          }}
        >
          Import {preview?.rows.length ?? 0} rows
        </Button>
        <Button type="button" variant="outline" onClick={() => setText(EXAMPLE)}>
          Load example
        </Button>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {preview?.warnings.map((warning) => (
        <p key={warning} className="text-sm text-muted-foreground">
          {warning}
        </p>
      ))}
      {preview && preview.rows.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Date</th>
                <th className="px-3 py-2 font-medium">Name</th>
                <th className="px-3 py-2 font-medium">Category</th>
                <th className="px-3 py-2 font-medium">Amount</th>
                <th className="px-3 py-2 font-medium">Paid</th>
              </tr>
            </thead>
            <tbody>
              {preview.rows.slice(0, 40).map((row, index) => (
                <tr key={`${row.name}-${index}`} className="border-t">
                  <td className="px-3 py-2">{row.occurredOn}</td>
                  <td className="px-3 py-2">{row.name}</td>
                  <td className="px-3 py-2">{row.categorySlug}</td>
                  <td className="px-3 py-2 tabular-nums">{formatEUR(row.amount)}</td>
                  <td className="px-3 py-2">{row.paid ? "Yes" : "No"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
