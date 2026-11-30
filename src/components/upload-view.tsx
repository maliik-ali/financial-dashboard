"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { parseN26Statement } from "@/lib/parser/n26";
import { SAMPLE_PERSONAL_STATEMENT } from "@/lib/parser/sample";
import { REVIEW_STORAGE_KEY, buildReviewBatch, statementFromParsed, type ReviewBatch } from "@/lib/review";
import { useFinance } from "@/components/finance-provider";
import { Button } from "@/components/ui/button";
import { cardClass } from "@/components/ui/controls";

export function UploadView() {
  const { data } = useFinance();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");

  function stage(batch: ReviewBatch) {
    sessionStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(batch));
    router.push("/review");
  }

  function stageParsed(filename: string, fileHash: string | null, textValue: string) {
    const parsed = parseN26Statement(textValue, { filename });
    stage(
      buildReviewBatch(
        [{ statement: statementFromParsed(parsed, filename, fileHash), transactions: parsed.transactions }],
        data.entries.map((entry) => entry.fingerprint),
      ),
    );
  }

  async function onFiles(files: File[]) {
    setError(null);
    setBusy(true);
    try {
      const parts = [];
      for (const file of files) {
        const body = new FormData();
        body.set("file", file);
        const response = await fetch("/api/statements/parse", { method: "POST", body });
        const json = await response.json();
        if (!response.ok) throw new Error(json.error ?? "Could not read that PDF.");
        parts.push({
          statement: statementFromParsed(json.parsed, json.filename, json.fileHash),
          transactions: json.parsed.transactions,
        });
      }
      stage(buildReviewBatch(parts, data.entries.map((entry) => entry.fingerprint)));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="text-sm text-muted-foreground">Upload</p>
        <h1 className="font-heading text-2xl font-medium tracking-tight">Monthly bank statement</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Upload your N26 Kontoauszug PDF each month (Personal, Business or Savings). Transactions are parsed and categorized, then held for your review. Nothing is saved until you approve it. Uploading the same file again is flagged.
        </p>
      </div>
      <label className={`${cardClass} grid cursor-pointer place-items-center border-dashed px-6 py-16 text-center`}>
        <span className="font-medium">Drop N26 PDFs here</span>
        <span className="mt-1 text-sm text-muted-foreground">or choose files. Several spaces can go in together.</span>
        <input
          className="sr-only"
          type="file"
          accept="application/pdf,.pdf"
          multiple
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            if (files.length) void onFiles(files);
          }}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={busy} onClick={() => stageParsed("n26-personal-sample.txt", null, SAMPLE_PERSONAL_STATEMENT)}>
          Parse sample statement
        </Button>
      </div>
      <form
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!text.trim()) return;
          stageParsed("pasted-statement.txt", null, text);
        }}
      >
        <label className="text-sm text-muted-foreground" htmlFor="paste">
          Or paste statement text if a PDF has no text layer
        </label>
        <textarea id="paste" className="min-h-40 rounded-xl border bg-card p-3 text-sm" value={text} onChange={(event) => setText(event.target.value)} />
        <Button type="submit" variant="secondary" className="self-start">
          Review pasted text
        </Button>
      </form>
      {busy ? <p className="text-sm text-muted-foreground">Reading PDF…</p> : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {data.statements.length > 0 ? (
        <section>
          <h2 className="mb-2 text-base font-medium">Recent statements</h2>
          <ul className="space-y-2 text-sm">
            {data.statements.slice(0, 8).map((statement) => (
              <li key={statement.id} className="flex flex-wrap justify-between gap-2 rounded-lg border bg-card px-3 py-2">
                <span>{statement.filename}</span>
                <span className="text-muted-foreground">
                  {statement.accountName}
                  {statement.periodStart ? ` · ${statement.periodStart}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
