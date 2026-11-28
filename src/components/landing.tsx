import Link from "next/link";
import { buildDemoLedger } from "@/lib/demo/seed";
import { summarizeMonth } from "@/lib/finance/aggregate";
import { formatEUR } from "@/lib/money";
import { GradientText } from "@/components/werkui/gradient-text";
import { Navbar } from "@/components/werkui/navbar";
import { ShimmerButton } from "@/components/werkui/shimmer-button";
import { StatCard, StatCardGroup } from "@/components/werkui/stat-card";

export function Landing({ configured }: { configured: boolean }) {
  const summary = summarizeMonth(buildDemoLedger().entries, buildDemoLedger().categories, "2026-11");
  return (
    <div>
      <Navbar
        logo={<span className="font-semibold tracking-tight">Monatsblatt</span>}
        links={[{ href: "https://www.werkui.com/", label: "WerkUI" }]}
        actions={
          configured ? (
            <Link href="/login" className="text-sm font-medium text-primary">
              Sign in
            </Link>
          ) : (
            <ShimmerButton href="/dashboard">Open demo</ShimmerButton>
          )
        }
      />
      <main className="mx-auto flex max-w-6xl flex-col gap-10 px-6 py-16">
        <div className="max-w-3xl">
          <p className="text-sm text-muted-foreground">Malik Ali · EUR · N26</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
            The monthly sheet, with a <GradientText>ledger</GradientText> behind it.
          </h1>
          <p className="mt-4 text-lg text-muted-foreground">
            Upload N26 Kontoauszüge, review categories the way the 2026 workbook does, and see income, expenses, savings, groceries, and what is still to pay.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            {configured ? <ShimmerButton href="/login">Sign in</ShimmerButton> : <ShimmerButton href="/dashboard">Open the demo</ShimmerButton>}
            <a href="https://github.com/maliik-ali/werkui" className="inline-flex h-11 items-center text-sm text-muted-foreground">
              UI from WerkUI
            </a>
          </div>
        </div>
        <StatCardGroup>
          <StatCard label="Income" value={formatEUR(summary.income)} caption="Sample November" />
          <StatCard label="Expenses" value={formatEUR(summary.expenses)} caption="Sample November" />
          <StatCard label="Savings" value={formatEUR(summary.savings)} caption="Income minus expenses" />
        </StatCardGroup>
      </main>
    </div>
  );
}
