"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ClipboardCheck, FileSpreadsheet, Menu, Upload, X, type LucideIcon } from "lucide-react";
import { useState, type CSSProperties, type ReactNode } from "react";
import { useFinance } from "@/components/finance-provider";
import { GradientText } from "@/components/werkui/gradient-text";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; design?: string; lucide?: LucideIcon };

/** Icons come from the Elegant Figma frame (public/design). Lucide only where the frame has no equivalent. */
const LINKS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", design: "/design/icon-home.svg" },
  { href: "/upload", label: "Upload", lucide: Upload },
  { href: "/entries", label: "Entries", design: "/design/icon-pages.svg" },
  { href: "/recurring", label: "Recurring", design: "/design/icon-calendar.svg" },
  { href: "/year", label: "Year", design: "/design/icon-application.svg" },
  { href: "/review", label: "Review", lucide: ClipboardCheck },
  { href: "/import", label: "CSV import", lucide: FileSpreadsheet },
];

const TITLES = Object.fromEntries(LINKS.map((link) => [link.href, link.label]));

function active(pathname: string, href: string) {
  if (href === "/upload" && pathname.startsWith("/review")) return true;
  return pathname === href;
}

/** A design icon drawn as a mask so it takes the text colour (active white, inactive grey). */
function MaskIcon({ src }: { src: string }) {
  const style: CSSProperties = {
    WebkitMaskImage: `url(${src})`,
    maskImage: `url(${src})`,
    WebkitMaskRepeat: "no-repeat",
    maskRepeat: "no-repeat",
    WebkitMaskPosition: "center",
    maskPosition: "center",
    WebkitMaskSize: "contain",
    maskSize: "contain",
    backgroundColor: "currentColor",
  };
  return <span aria-hidden className="block size-[18px] shrink-0" style={style} />;
}

function Nav({ suffix, pathname, onNavigate }: { suffix: string; pathname: string; onNavigate?: () => void }) {
  return (
    <nav aria-label="Sections" className="flex flex-col gap-[15px]">
      {LINKS.map((link) => {
        const Lucide = link.lucide;
        const isActive = active(pathname, link.href);
        return (
          <Link
            key={link.href}
            href={`${link.href}${suffix}`}
            onClick={onNavigate}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "flex h-[45px] w-[178px] items-center gap-[10px] rounded-[8px] px-[10px] font-medium text-[16px] transition-colors",
              isActive ? "bg-[#ff8e29] text-white" : "text-[#6f757e] hover:text-[#ff8e29]",
            )}
          >
            {link.design ? <MaskIcon src={link.design} /> : Lucide ? <Lucide className="size-[18px] shrink-0" aria-hidden /> : null}
            <span className="font-['IBM_Plex_Sans'] leading-none">{link.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function Brand() {
  return (
    <Link href="/dashboard" className="flex items-center gap-[5px]">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/design/icon-logo.svg" alt="" width={50} height={50} className="size-[50px]" />
      <span className="font-['IBM_Plex_Sans'] text-[20px] leading-none">
        <GradientText>Monatsblatt</GradientText>
      </span>
    </Link>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const month = params.get("month");
  const suffix = month ? `?month=${month}` : "";
  const { mode, notice, clearNotice, resetDemo } = useFinance();
  const [open, setOpen] = useState(false);
  const title = Object.entries(TITLES).find(([href]) => active(pathname, href))?.[1] ?? "";

  const demo =
    mode === "demo" ? (
      <button type="button" onClick={resetDemo} className="text-left text-xs text-[#6f757e] underline-offset-4 hover:underline" title="Fictional sample data. Click to reset.">
        Sample data · reset
      </button>
    ) : null;

  return (
    <div className="min-h-screen bg-[#fff4ea] text-[#050f24]">
      {/* Desktop sidebar, positioned as in the Elegant frame: 30px from the edges, 218px wide */}
      <aside className="fixed bottom-[30px] left-[30px] top-[30px] z-20 hidden w-[218px] flex-col overflow-hidden rounded-[20px] bg-white px-0 py-0 shadow-[0_0_4px_0_rgb(255_142_41/0.1)] md:flex">
        <div className="px-[24px] pt-[50px]">
          <Brand />
        </div>
        <div className="mt-[60px] px-[20px]">
          <Nav suffix={suffix} pathname={pathname} />
        </div>
        <div className="mt-auto flex flex-col gap-[10px] px-[20px] pb-[30px]">{demo}</div>
      </aside>

      {/* Mobile top bar + drawer */}
      <header className="sticky top-0 z-20 flex items-center justify-between bg-white px-4 py-3 shadow-[0_0_4px_0_rgb(255_142_41/0.1)] md:hidden">
        <Brand />
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls="mobile-nav"
          aria-label={open ? "Close menu" : "Open menu"}
          className="grid size-9 place-items-center rounded-xl text-[#050f24] hover:bg-[#ffe7d1]"
        >
          {open ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
        </button>
      </header>
      {open ? (
        <div id="mobile-nav" className="fixed inset-x-0 bottom-0 top-[57px] z-30 flex flex-col gap-6 overflow-y-auto bg-white px-4 py-5 md:hidden">
          <Nav suffix={suffix} pathname={pathname} onNavigate={() => setOpen(false)} />
          {demo}
        </div>
      ) : null}

      <main className="flex min-w-0 flex-col gap-[25px] px-4 pb-16 pt-6 md:ml-[278px] md:pr-[30px] md:pt-[30px]">
        {/* Top row: page title, search, user (as in the frame) */}
        <div className="hidden items-center gap-[50px] md:flex">
          <h1 className="font-['IBM_Plex_Sans'] text-[20.25px] font-medium">{title}</h1>
          <label className="relative block h-[45px] w-[330px]">
            <span className="sr-only">Search</span>
            <input
              type="search"
              placeholder="Search..."
              className="h-full w-full rounded-[30px] border border-[#e1e1e1] bg-white pl-[19px] pr-[44px] font-['Poppins'] text-[14px] text-[#050f24] placeholder:text-[#6f757e] focus:outline-none focus:ring-2 focus:ring-[#ff8e29]/40"
            />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/design/icon-search.svg" alt="" width={16} height={16} className="pointer-events-none absolute right-[19px] top-1/2 size-4 -translate-y-1/2" />
          </label>
          <div className="ml-auto flex items-center gap-[15px]">
            <span className="grid size-[45px] place-items-center rounded-full bg-[#ff8e29] font-['IBM_Plex_Sans'] text-[16px] font-medium text-white">MA</span>
            <span className="font-['Poppins'] text-[14px]">Malik Ali</span>
          </div>
        </div>

        {notice ? (
          <p className="flex items-center justify-between gap-3 rounded-[20px] bg-white px-4 py-2 text-sm shadow-[0_0_4px_0_rgb(255_142_41/0.1)]">
            {notice}
            <button type="button" onClick={clearNotice} className="text-[#6f757e]">
              Dismiss
            </button>
          </p>
        ) : null}
        <div className="w-full">{children}</div>
      </main>
    </div>
  );
}
