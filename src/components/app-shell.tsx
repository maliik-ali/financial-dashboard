"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { useFinance } from "@/components/finance-provider";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/dashboard", label: "Month" },
  { href: "/entries", label: "Entries" },
  { href: "/upload", label: "Upload" },
  { href: "/year", label: "Year" },
  { href: "/recurring", label: "Recurring" },
  { href: "/import", label: "CSV" },
];

function active(pathname: string, href: string) {
  if (href === "/upload" && pathname.startsWith("/review")) return true;
  return pathname === href;
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const month = params.get("month");
  const { mode, notice, clearNotice, resetDemo } = useFinance();
  const suffix = month ? `?month=${month}` : "";

  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 pt-5 md:px-8">
        <Link href="/dashboard" className="mr-auto font-heading text-lg font-medium md:mr-0">
          Monatsblatt
        </Link>
        <nav aria-label="Sections" className="order-last -mx-1 flex w-full gap-1 overflow-x-auto pb-1 md:order-none md:w-auto md:flex-1">
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={`${link.href}${suffix}`}
              aria-current={active(pathname, link.href) ? "page" : undefined}
              className={cn(
                "shrink-0 rounded-full px-3 py-1.5 text-sm",
                active(pathname, link.href) ? "bg-primary font-medium text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        {mode === "demo" ? (
          <button type="button" onClick={resetDemo} className="text-xs text-muted-foreground underline-offset-4 hover:underline" title="Fictional sample data. Click to reset.">
            Sample data
          </button>
        ) : null}
      </header>
      <main className="mx-auto flex max-w-5xl flex-col gap-4 px-4 pb-16 pt-6 md:px-8">
        {notice ? (
          <p className="flex items-center justify-between gap-3 rounded-[20px] bg-card px-4 py-2 text-sm shadow-[0_0_4px_0_rgb(255_142_41/0.12)]">
            {notice}
            <button type="button" onClick={clearNotice} className="text-muted-foreground">
              Dismiss
            </button>
          </p>
        ) : null}
        {children}
      </main>
    </div>
  );
}
