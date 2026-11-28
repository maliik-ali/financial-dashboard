"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useTheme } from "next-themes";
import { CalendarRange, FileSpreadsheet, LayoutDashboard, List, LogOut, Menu, Repeat, Upload, X } from "lucide-react";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { useFinance } from "@/components/finance-provider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/year", label: "Year", icon: CalendarRange },
  { href: "/entries", label: "Entries", icon: List },
  { href: "/upload", label: "Upload", icon: Upload },
  { href: "/import", label: "Import CSV", icon: FileSpreadsheet },
  { href: "/recurring", label: "Recurring", icon: Repeat },
];

function active(pathname: string, href: string) {
  if (href === "/upload" && pathname.startsWith("/review")) return true;
  return pathname === href;
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { mode, email, notice, clearNotice, resetDemo } = useFinance();
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);

  async function signOut() {
    const supabase = createBrowserSupabase();
    if (supabase) await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  const nav = (
    <nav aria-label="Ledger" className="flex flex-col gap-1">
      {LINKS.map((link) => {
        const Icon = link.icon;
        const on = active(pathname, link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            onClick={() => setOpen(false)}
            className={cn(
              "flex items-center gap-2 rounded-lg px-3 py-2 text-sm",
              on ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="size-4" />
            {link.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-muted/40 md:grid md:grid-cols-[240px_1fr]">
      <aside className="hidden border-r bg-card md:sticky md:top-0 md:flex md:h-screen md:flex-col md:gap-6 md:overflow-y-auto md:p-4">
        <Link href="/dashboard" className="flex items-center gap-2 px-2 font-semibold">
          <span className="grid size-8 place-items-center rounded-lg bg-primary text-sm text-primary-foreground">€</span>
          Monatsblatt
        </Link>
        {nav}
        <div className="mt-auto flex flex-col gap-2 px-2 text-xs text-muted-foreground">
          <p>{mode === "demo" ? "Demo ledger" : email}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
            Toggle theme
          </Button>
          {mode === "demo" ? (
            <Button type="button" variant="ghost" size="sm" onClick={resetDemo}>
              Reset sample year
            </Button>
          ) : (
            <Button type="button" variant="ghost" size="sm" onClick={signOut}>
              <LogOut className="size-4" /> Sign out
            </Button>
          )}
        </div>
      </aside>
      <div className="min-w-0">
        <div className="flex items-center gap-3 border-b bg-card px-4 py-3 md:hidden">
          <button type="button" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen((value) => !value)} className="grid size-9 place-items-center rounded-md">
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
          <span className="font-semibold">Monatsblatt</span>
        </div>
        {open ? <div className="border-b bg-card p-3 md:hidden">{nav}</div> : null}
        <div className="mx-auto flex max-w-6xl flex-col gap-4 p-4 md:p-8">
          {mode === "demo" ? (
            <p className="rounded-xl border border-accent bg-accent/60 px-4 py-2 text-sm text-accent-foreground">
              Sample year for 2026. Figures are fictional. Connect Supabase to keep your own statements.
            </p>
          ) : null}
          {notice ? (
            <p className="flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-2 text-sm">
              {notice}
              <button type="button" onClick={clearNotice} className="text-muted-foreground">
                Dismiss
              </button>
            </p>
          ) : null}
          {children}
        </div>
      </div>
    </div>
  );
}
