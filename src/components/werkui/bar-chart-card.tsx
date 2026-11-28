/**
 * Vendored from WerkUI (MIT) © 2026 Malik Ali.
 * https://github.com/maliik-ali/werkui/blob/main/src/registry/werkui/bar-chart-card.tsx
 * https://www.werkui.com/
 */
import * as React from "react";
import { cn } from "@/lib/utils";

export type BarChartDatum = { label: string; above: number; below: number };

export type BarChartCardProps = Omit<React.ComponentProps<"div">, "title"> & {
  title: React.ReactNode;
  action?: React.ReactNode;
  data: BarChartDatum[];
  aboveLabel: string;
  belowLabel: string;
  step?: number;
  formatTick?: (value: number) => string;
};

const defaultFormat = (value: number) => (value > 0 ? `+${value}` : `${value}`);

export function BarChartCard({
  title,
  action,
  data,
  aboveLabel,
  belowLabel,
  step = 100,
  formatTick = defaultFormat,
  className,
  ...props
}: BarChartCardProps) {
  const top = Math.max(step, Math.ceil(Math.max(0, ...data.map((datum) => datum.above)) / step) * step);
  const bottom = Math.max(step, Math.ceil(Math.max(0, ...data.map((datum) => datum.below)) / step) * step);
  const range = top + bottom;
  const pct = (value: number) => ((top - value) / range) * 100;
  const ticks: number[] = [];
  for (let value = top; value >= -bottom; value -= step) ticks.push(value);

  return (
    <div className={cn("min-w-0 rounded-xl border bg-card p-4 text-card-foreground shadow-sm", className)} {...props}>
      <div className="flex min-h-8 items-center justify-between gap-3">
        <h3 className="text-base font-medium">{title}</h3>
        {action}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-7 gap-y-2 text-sm">
        <li className="flex items-center gap-2.5">
          <span className="size-3.5 rounded-[3px] bg-chart-2" aria-hidden="true" />
          {belowLabel}
        </li>
        <li className="flex items-center gap-2.5">
          <span className="size-3.5 rounded-[3px] bg-chart-1" aria-hidden="true" />
          {aboveLabel}
        </li>
      </ul>
      <div className="mt-10 overflow-x-auto pb-1">
        <div className="flex min-w-[26rem] gap-4 sm:gap-6">
          <div className="relative h-[245px] w-10 shrink-0 text-sm text-muted-foreground" aria-hidden="true">
            {ticks.map((value) => (
              <span key={value} className="absolute right-0 -translate-y-1/2 leading-none tabular-nums" style={{ top: `${pct(value)}%` }}>
                {value === 0 ? "0" : formatTick(value)}
              </span>
            ))}
          </div>
          <div className="min-w-0 flex-1">
            <div className="relative h-[245px]">
              {ticks.map((value) => (
                <div key={value} className="absolute inset-x-0 border-t border-dashed border-border" style={{ top: `${pct(value)}%` }} aria-hidden="true" />
              ))}
              <div className="absolute inset-0 flex">
                {data.map((datum) => {
                  const total = datum.above + datum.below;
                  return (
                    <div
                      key={datum.label}
                      role="img"
                      aria-label={`${datum.label}: ${aboveLabel} ${datum.above}, ${belowLabel} ${datum.below}`}
                      title={`${datum.label}: ${aboveLabel} ${datum.above}, ${belowLabel} ${datum.below}`}
                      className="group relative flex-1"
                    >
                      {total > 0 ? (
                        <div
                          className="absolute left-1/2 flex w-3 -translate-x-1/2 flex-col overflow-hidden rounded-full transition-opacity group-hover:opacity-80"
                          style={{ top: `${pct(datum.above)}%`, height: `${(total / range) * 100}%` }}
                        >
                          <div className="bg-chart-1" style={{ flexGrow: datum.above }} />
                          <div className="bg-chart-2" style={{ flexGrow: datum.below }} />
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="mt-4 flex text-sm text-muted-foreground" aria-hidden="true">
              {data.map((datum) => (
                <span key={datum.label} className="flex-1 text-center">
                  {datum.label}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
