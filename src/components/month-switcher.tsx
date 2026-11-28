"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { availableMonths } from "@/lib/finance/aggregate";
import { shiftMonth } from "@/lib/money";
import { useFinance } from "@/components/finance-provider";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/controls";

export function useMonth() {
  const { data } = useFinance();
  const params = useSearchParams();
  const months = availableMonths(data.entries);
  const fallback = months.at(-1) ?? "2026-11";
  const requested = params.get("month");
  const month = requested && /^\d{4}-\d{2}$/.test(requested) ? requested : fallback;
  return { month, months };
}

export function MonthSwitcher({ month }: { month: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  function go(next: string) {
    const query = new URLSearchParams(params.toString());
    query.set("month", next);
    router.push(`${pathname}?${query.toString()}`);
  }

  return (
    <div className="flex items-center gap-2">
      <Button type="button" variant="outline" size="sm" onClick={() => go(shiftMonth(month, -1))} aria-label="Previous month">
        Prev
      </Button>
      <label className="sr-only" htmlFor="month">
        Month
      </label>
      <input id="month" type="month" value={month} onChange={(event) => event.target.value && go(event.target.value)} className={inputClass} />
      <Button type="button" variant="outline" size="sm" onClick={() => go(shiftMonth(month, 1))} aria-label="Next month">
        Next
      </Button>
    </div>
  );
}
