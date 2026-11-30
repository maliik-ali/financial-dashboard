"use client";

import Link from "next/link";
import { AlertCircle, CheckCircle2, CircleDashed, Clock } from "lucide-react";
import { formatEUR, formatMonth } from "@/lib/money";
import type { MonthOverview, SubscriptionRow } from "@/lib/finance/month-overview";
import { NumberTicker } from "@/components/ui/number-ticker";
import { cn } from "@/lib/utils";

const panel = "rounded-[20px] bg-card p-5 shadow-[0_0_4px_0_rgb(255_142_41/0.12)] md:p-7";

export function SavedHero({ overview }: { overview: MonthOverview }) {
  const { saved, income, spent, spentUnpaid } = overview;
  const negative = saved < 0;
  const spentShare = income > 0 ? Math.min(100, (spent / income) * 100) : spent > 0 ? 100 : 0;

  return (
    <section className={cn(panel, "grid gap-6 md:grid-cols-[1.1fr_1fr] md:items-end")} aria-labelledby="saved-label">
      <div>
        <p id="saved-label" className="text-sm text-muted-foreground">
          {negative ? "Overspent in" : "Saved in"} {formatMonth(overview.month)}
        </p>
        <p className={cn("mt-1 font-heading text-5xl font-medium leading-none md:text-6xl", negative ? "text-destructive" : "text-foreground")}>
          <NumberTicker value={saved} />
        </p>
        <p className="mt-3 text-sm text-muted-foreground">
          <span className="tabular-nums">{formatEUR(income)}</span> came in, <span className="tabular-nums">{formatEUR(spent)}</span> went out.
        </p>
      </div>
      <div>
        <div className="flex items-baseline justify-between text-sm">
          <span className="font-medium">Spent</span>
          <span className="font-heading text-2xl tabular-nums">{formatEUR(spent)}</span>
        </div>
        <div className="mt-2 h-3 overflow-hidden rounded-full bg-muted" role="img" aria-label={`Spent ${Math.round(spentShare)} percent of income`}>
          <div className={cn("h-full rounded-full", negative ? "bg-destructive" : "bg-primary")} style={{ width: `${spentShare}%` }} />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {income > 0 ? `${Math.round(spentShare)}% of income` : "No income booked yet"}
          {spentUnpaid > 0 ? ` · ${formatEUR(spentUnpaid)} of it still unpaid` : ""}
        </p>
      </div>
    </section>
  );
}

export function NeedsInput({ overview }: { overview: MonthOverview }) {
  const items: string[] = [];
  for (const cash of overview.cashToClassify) {
    items.push(`Cash ${formatEUR(Math.abs(cash.amount))} on ${cash.occurredOn.slice(8)}.${cash.occurredOn.slice(5, 7)}. is not counted until you label it savings or spending.`);
  }
  if (overview.needsReview > 0) items.push(`${overview.needsReview} entr${overview.needsReview === 1 ? "y is" : "ies are"} waiting for review.`);
  if (overview.subscriptions.needsAmount > 0) {
    items.push(`${overview.subscriptions.needsAmount} autodebit${overview.subscriptions.needsAmount === 1 ? "" : "s"} have no amount yet.`);
  }
  if (items.length === 0) return null;
  return (
    <section className="flex gap-3 rounded-[20px] bg-accent px-5 py-4 text-sm text-accent-foreground" aria-label="Needs your input">
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <ul className="space-y-1">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
        <li>
          <Link href={`/entries?month=${overview.month}`} className="font-medium underline underline-offset-4">
            Open entries
          </Link>
        </li>
      </ul>
    </section>
  );
}

export function WhereItWent({ overview }: { overview: MonthOverview }) {
  const { sections, grocery } = overview;
  return (
    <section className={panel} aria-labelledby="where-label">
      <h2 id="where-label" className="font-heading text-lg font-medium">
        Where it went
      </h2>
      {sections.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No expenses in this month yet. Upload the N26 statement or add an entry.</p>
      ) : (
        <ol className="mt-4 space-y-5">
          {sections.map((section, index) => (
            <li key={section.section}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-medium">{section.section}</span>
                <span className="tabular-nums">{formatEUR(section.amount)}</span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                <div
                  className={cn("h-full rounded-full", index === 0 ? "bg-primary" : "bg-primary/45")}
                  style={{ width: `${Math.max(2, section.share * 100)}%` }}
                />
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                {Math.round(section.share * 100)}% ·{" "}
                {section.lines
                  .slice(0, 4)
                  .map((line) => `${line.name} ${formatEUR(line.amount)}`)
                  .join(" · ")}
                {section.lines.length > 4 ? ` · +${section.lines.length - 4} more` : ""}
              </p>
              {section.section === "Autodebit" && grocery.stores.length > 0 ? (
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Grocery by store: {grocery.stores.map((store) => `${store.store} ${formatEUR(store.amount)}`).join(" · ")}
                </p>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

const STATUS: Record<SubscriptionRow["status"], { label: string; icon: typeof CheckCircle2; tone: string }> = {
  paid: { label: "Paid", icon: CheckCircle2, tone: "text-secondary" },
  planned: { label: "Planned", icon: Clock, tone: "text-primary" },
  missing: { label: "Not on statement", icon: CircleDashed, tone: "text-primary" },
  "needs-amount": { label: "Needs amount", icon: AlertCircle, tone: "text-muted-foreground" },
};

export function Subscriptions({ overview }: { overview: MonthOverview }) {
  const { subscriptions } = overview;
  return (
    <section className={panel} aria-labelledby="subs-label">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="subs-label" className="font-heading text-lg font-medium">
          Subscriptions &amp; autodebits
        </h2>
        <span className="font-heading text-lg tabular-nums">{formatEUR(subscriptions.total)}</span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        <span className="text-secondary">{formatEUR(subscriptions.paid)} paid</span>
        {" · "}
        {formatEUR(subscriptions.missing)} still to come
        {subscriptions.needsAmount > 0 ? ` · ${subscriptions.needsAmount} need an amount` : ""}
      </p>
      {subscriptions.rows.length === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">No recurring items yet. Add them under Recurring.</p>
      ) : (
        <ul className="mt-3 divide-y">
          {subscriptions.rows.map((row) => {
            const meta = STATUS[row.status];
            const Icon = meta.icon;
            return (
              <li key={row.name} className="flex items-center gap-3 py-2.5 text-sm">
                <Icon className={cn("size-4 shrink-0", meta.tone)} aria-label={meta.label} />
                <span className="min-w-0 flex-1 truncate">
                  {row.name}
                  {row.unlisted ? <span className="ml-2 text-xs text-muted-foreground">not in list</span> : null}
                </span>
                <span className={cn("shrink-0 tabular-nums", row.amount === null && "text-muted-foreground")}>
                  {row.amount === null ? "Needs amount" : formatEUR(row.amount)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <Link href="/recurring" className="mt-3 inline-block text-sm text-primary underline-offset-4 hover:underline">
        Edit recurring list
      </Link>
    </section>
  );
}

export function IncomeLines({ overview }: { overview: MonthOverview }) {
  return (
    <section className={panel} aria-labelledby="income-label">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="income-label" className="font-heading text-lg font-medium">
          Income
        </h2>
        <span className="font-heading text-lg tabular-nums">{formatEUR(overview.income)}</span>
      </div>
      {overview.incomeLines.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">No income booked for this month.</p>
      ) : (
        <ul className="mt-3 divide-y">
          {overview.incomeLines.map((line) => (
            <li key={line.name} className="flex justify-between gap-3 py-2.5 text-sm">
              <span>{line.name}</span>
              <span className="tabular-nums">{formatEUR(line.amount)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
