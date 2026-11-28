"use client";

import { useMemo, useState } from "react";
import { SECTIONS, categoryBySlug } from "@/lib/categories";
import { formatDate, formatEUR } from "@/lib/money";
import type { Entry, EntryInput } from "@/lib/types";
import { useFinance } from "@/components/finance-provider";
import { MonthSwitcher, useMonth } from "@/components/month-switcher";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Modal, inputClass } from "@/components/ui/controls";
import { parseFlexibleAmount } from "@/lib/money";

const EMPTY = {
  occurredOn: "",
  name: "",
  amount: "",
  categorySlug: "one-time",
  accountName: "Personal",
  paid: true,
  ignored: false,
  counterparty: "",
  description: "",
};

export function EntriesView() {
  const { data, saveEntries, updateEntry, deleteEntry } = useFinance();
  const { month } = useMonth();
  const [query, setQuery] = useState("");
  const [showTransfers, setShowTransfers] = useState(false);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [creating, setCreating] = useState(false);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return data.entries
      .filter((entry) => entry.occurredOn.startsWith(month))
      .filter((entry) => (showTransfers ? true : entry.categorySlug !== "transfer"))
      .filter((entry) => {
        if (!needle) return true;
        return `${entry.name} ${entry.counterparty ?? ""} ${entry.description ?? ""}`.toLowerCase().includes(needle);
      })
      .sort((a, b) => a.occurredOn.localeCompare(b.occurredOn) || a.name.localeCompare(b.name));
  }, [data.entries, month, query, showTransfers]);

  const grouped = SECTIONS.map((section) => ({
    section,
    rows: rows.filter((entry) => categoryBySlug(entry.categorySlug, data.categories)?.section === section),
  })).filter((group) => group.rows.length > 0);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Entries</h1>
          <p className="text-sm text-muted-foreground">Same sections as the month sheet. Grocery is one line per store. The month sheet also rolls those stores into the Autodebit Grocery line.</p>
        </div>
        <MonthSwitcher month={month} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input className={inputClass + " w-56"} placeholder="Search" value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search entries" />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={showTransfers} onChange={(event) => setShowTransfers(event.target.checked)} />
          Show transfers
        </label>
        <Button type="button" className="ml-auto" onClick={() => setCreating(true)}>
          Add entry
        </Button>
      </div>
      {grouped.length === 0 ? <p className="text-sm text-muted-foreground">Nothing in {month}.</p> : null}
      {grouped.map((group) => {
        const grocery = group.section === "Autodebit" ? group.rows.filter((entry) => entry.categorySlug === "grocery") : [];
        const head = group.section === "Autodebit" ? group.rows.filter((entry) => entry.categorySlug !== "grocery") : group.rows;
        const total = group.rows.filter((entry) => !entry.ignored).reduce((sum, entry) => sum + Math.abs(entry.amount), 0);
        return (
          <section key={group.section} className="overflow-hidden rounded-xl border bg-card">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <h2 className="font-medium">{group.section}</h2>
              <span className="text-sm tabular-nums text-muted-foreground">{formatEUR(total)}</span>
            </div>
            <EntryTable rows={head} categories={data.categories} onEdit={setEditing} onDelete={(id) => void deleteEntry(id)} onPaid={(entry, paid) => void updateEntry(entry.id, { paid })} />
            {grocery.length > 0 ? (
              <div className="border-t">
                <p className="px-4 py-2 text-sm text-muted-foreground">
                  Grocery {formatEUR(grocery.filter((entry) => !entry.ignored).reduce((sum, entry) => sum + Math.abs(entry.amount), 0))}
                </p>
                <EntryTable rows={grocery} categories={data.categories} onEdit={setEditing} onDelete={(id) => void deleteEntry(id)} onPaid={(entry, paid) => void updateEntry(entry.id, { paid })} />
              </div>
            ) : null}
          </section>
        );
      })}
      {creating ? (
        <EntryForm
          title="Add entry"
          month={month}
          accounts={data.accounts.map((account) => account.name)}
          categories={data.categories}
          initial={{ ...EMPTY, occurredOn: `${month}-01` }}
          onClose={() => setCreating(false)}
          onSave={async (input) => {
            await saveEntries([input]);
            setCreating(false);
          }}
        />
      ) : null}
      {editing ? (
        <EntryForm
          title="Edit entry"
          month={month}
          accounts={data.accounts.map((account) => account.name)}
          categories={data.categories}
          initial={{
            occurredOn: editing.occurredOn,
            name: editing.name,
            amount: String(Math.abs(editing.amount)),
            categorySlug: editing.categorySlug,
            accountName: editing.accountName,
            paid: editing.paid,
            ignored: editing.ignored,
            counterparty: editing.counterparty ?? "",
            description: editing.description ?? "",
            direction: editing.amount < 0 ? "out" : "in",
          }}
          onClose={() => setEditing(null)}
          onSave={async (input) => {
            await updateEntry(editing.id, input);
            setEditing(null);
          }}
        />
      ) : null}
    </div>
  );
}

function EntryTable({
  rows,
  onEdit,
  onDelete,
  onPaid,
}: {
  rows: Entry[];
  categories: { slug: string; name: string }[];
  onEdit: (entry: Entry) => void;
  onDelete: (id: string) => void;
  onPaid: (entry: Entry, paid: boolean) => void;
}) {
  if (rows.length === 0) return null;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-muted-foreground">
          <tr>
            <th className="px-3 py-2 font-medium">Date</th>
            <th className="px-3 py-2 font-medium">Name</th>
            <th className="px-3 py-2 font-medium">Account</th>
            <th className="px-3 py-2 font-medium">Amount</th>
            <th className="px-3 py-2 font-medium">Paid</th>
            <th className="px-3 py-2 font-medium" />
          </tr>
        </thead>
        <tbody>
          {rows.map((entry) => (
            <tr key={entry.id} className="border-t">
              <td className="px-3 py-2 whitespace-nowrap">{formatDate(entry.occurredOn)}</td>
              <td className="px-3 py-2">
                {entry.name}
                {entry.needsReview ? <Badge variant="outline" className="ml-2">Review</Badge> : null}
                {entry.ignored ? <Badge variant="secondary" className="ml-2">Ignored</Badge> : null}
                {!entry.paid ? <Badge variant="destructive" className="ml-2">Unpaid</Badge> : null}
              </td>
              <td className="px-3 py-2">{entry.accountName}</td>
              <td className="px-3 py-2 tabular-nums">{formatEUR(entry.amount)}</td>
              <td className="px-3 py-2">
                <input type="checkbox" checked={entry.paid} aria-label={`${entry.name} paid`} onChange={(event) => onPaid(entry, event.target.checked)} />
              </td>
              <td className="px-3 py-2 text-right whitespace-nowrap">
                <Button type="button" size="sm" variant="ghost" onClick={() => onEdit(entry)}>
                  Edit
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    if (window.confirm(`Delete ${entry.name}?`)) onDelete(entry.id);
                  }}
                >
                  Delete
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EntryForm({
  title,
  initial,
  accounts,
  categories,
  onClose,
  onSave,
}: {
  title: string;
  month: string;
  initial: typeof EMPTY & { direction?: "in" | "out" };
  accounts: string[];
  categories: { slug: string; name: string; kind: string; sortOrder: number }[];
  onClose: () => void;
  onSave: (input: EntryInput) => Promise<void>;
}) {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const sorted = [...categories].sort((a, b) => a.sortOrder - b.sortOrder);
  const accountOptions = accounts.length ? accounts : ["Personal", "Business", "Savings"];

  return (
    <Modal title={title} onClose={onClose}>
      <form
        className="grid gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          const parsed = parseFlexibleAmount(form.amount);
          if (parsed === null || parsed === 0) {
            setError("Enter an amount.");
            return;
          }
          const category = sorted.find((item) => item.slug === form.categorySlug);
          const absolute = Math.abs(parsed);
          let amount = absolute;
          if (category?.kind === "expense" || category?.kind === "cash") amount = -absolute;
          if (category?.kind === "transfer") amount = form.direction === "out" ? -absolute : absolute;
          try {
            await onSave({
              occurredOn: form.occurredOn,
              name: form.name,
              amount,
              categorySlug: form.categorySlug,
              accountName: form.accountName,
              paid: form.paid,
              ignored: form.ignored,
              needsReview: form.categorySlug === "cash-unclassified",
              counterparty: form.counterparty || null,
              description: form.description || null,
              source: "manual",
              mergedCount: 1,
              fingerprint: null,
            });
          } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Could not save.");
          }
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Date">
            <input className={inputClass} type="date" required value={form.occurredOn} onChange={(event) => setForm({ ...form, occurredOn: event.target.value })} />
          </Field>
          <Field label="Amount">
            <input className={inputClass} required inputMode="decimal" value={form.amount} onChange={(event) => setForm({ ...form, amount: event.target.value })} />
          </Field>
        </div>
        <Field label="Name">
          <input className={inputClass} required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Category">
            <select className={inputClass} value={form.categorySlug} onChange={(event) => setForm({ ...form, categorySlug: event.target.value })}>
              {sorted.map((category) => (
                <option key={category.slug} value={category.slug}>
                  {category.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Account">
            <select className={inputClass} value={form.accountName} onChange={(event) => setForm({ ...form, accountName: event.target.value })}>
              {accountOptions.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </Field>
        </div>
        {form.categorySlug === "transfer" ? (
          <Field label="Direction">
            <select className={inputClass} value={form.direction ?? "out"} onChange={(event) => setForm({ ...form, direction: event.target.value as "in" | "out" })}>
              <option value="out">Out</option>
              <option value="in">In</option>
            </select>
          </Field>
        ) : null}
        <Field label="Counterparty">
          <input className={inputClass} value={form.counterparty} onChange={(event) => setForm({ ...form, counterparty: event.target.value })} />
        </Field>
        <div className="flex gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={form.paid} onChange={(event) => setForm({ ...form, paid: event.target.checked })} /> Paid
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={form.ignored} onChange={(event) => setForm({ ...form, ignored: event.target.checked })} /> Ignore in totals
          </label>
        </div>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <Button type="submit">Save</Button>
      </form>
    </Modal>
  );
}
