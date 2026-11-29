"use client";

import { useState } from "react";
import { categoryBySlug } from "@/lib/categories";
import { formatEUR } from "@/lib/money";
import { useFinance } from "@/components/finance-provider";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/controls";

export function RecurringView() {
  const { data, saveRecurring, deleteRecurring } = useFinance();
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [categorySlug, setCategorySlug] = useState("rent");
  const expenseItems = data.recurring.filter((item) => categoryBySlug(item.categorySlug, data.categories)?.kind === "expense" && item.active);
  const total = expenseItems.reduce((sum, item) => sum + (item.amount ?? 0), 0);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="text-sm text-muted-foreground">Subscriptions</p>
        <h1 className="mt-1 text-4xl font-semibold tracking-tight tabular-nums">{formatEUR(total)}</h1>
        <p className="mt-2 max-w-xl text-sm text-muted-foreground">
          A month, from the amounts already filled in. Blank ones still need a figure. Grocery stays on the overview, store by store, so it is not in this total.
        </p>
      </div>
      <ul className="divide-y rounded-xl border bg-card">
        {data.recurring.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
            <span className="min-w-32 font-medium">{item.name}</span>
            <span className="text-muted-foreground">{categoryBySlug(item.categorySlug, data.categories)?.name}</span>
            <input
              className={inputClass + " w-28"}
              defaultValue={item.amount === null ? "" : String(item.amount)}
              placeholder="Needs amount"
              aria-label={`${item.name} amount`}
              onBlur={(event) => {
                const value = Number(event.target.value);
                if (Number.isFinite(value) && value !== item.amount) {
                  void saveRecurring({ ...item, amount: value });
                }
              }}
            />
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={item.active}
                onChange={(event) => void saveRecurring({ ...item, active: event.target.checked })}
              />
              Active
            </label>
            <Button type="button" variant="ghost" size="sm" className="ml-auto" onClick={() => void deleteRecurring(item.id)}>
              Delete
            </Button>
          </li>
        ))}
      </ul>
      <form
        className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-4"
        onSubmit={(event) => {
          event.preventDefault();
          const value = Number(amount);
          if (!name.trim() || !Number.isFinite(value)) return;
          void saveRecurring({ name, amount: value, categorySlug, active: true });
          setName("");
          setAmount("");
        }}
      >
        <Field label="Name">
          <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} required />
        </Field>
        <Field label="Amount">
          <input className={inputClass} value={amount} onChange={(event) => setAmount(event.target.value)} required inputMode="decimal" />
        </Field>
        <Field label="Category">
          <select className={inputClass} value={categorySlug} onChange={(event) => setCategorySlug(event.target.value)}>
            {data.categories
              .filter((category) => category.kind === "expense")
              .map((category) => (
                <option key={category.slug} value={category.slug}>
                  {category.name}
                </option>
              ))}
          </select>
        </Field>
        <div className="flex items-end">
          <Button type="submit">Add</Button>
        </div>
      </form>
    </div>
  );
}
