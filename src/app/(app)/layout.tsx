import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { FinanceProvider } from "@/components/finance-provider";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <FinanceProvider>
      <AppShell>
        <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>{children}</Suspense>
      </AppShell>
    </FinanceProvider>
  );
}
