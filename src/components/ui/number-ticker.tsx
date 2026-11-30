"use client";

/**
 * NumberTicker, after Magic UI (MIT) © Magic UI.
 * https://magicui.design/docs/components/number-ticker
 * Adapted: formats as EUR with de-DE grouping and respects reduced motion.
 */
import { useEffect, useRef } from "react";
import { useInView, useMotionValue, useReducedMotion, useSpring } from "motion/react";
import { cn } from "@/lib/utils";

type Props = {
  value: number;
  className?: string;
  delay?: number;
  /** Intl options; defaults to whole-euro-free currency with cents. */
  format?: Intl.NumberFormatOptions;
};

export function NumberTicker({ value, className, delay = 0, format }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  const motionValue = useMotionValue(reduced ? value : 0);
  const spring = useSpring(motionValue, { damping: 40, stiffness: 220 });
  const inView = useInView(ref, { once: true, margin: "0px" });
  const options: Intl.NumberFormatOptions = format ?? { style: "currency", currency: "EUR" };

  useEffect(() => {
    if (reduced) {
      motionValue.set(value);
      return;
    }
    if (!inView) return;
    const timer = setTimeout(() => motionValue.set(value), delay * 1000);
    // Land exactly on the real figure even if the spring has not fully settled.
    const settle = setTimeout(() => {
      if (ref.current) ref.current.textContent = new Intl.NumberFormat("de-DE", options).format(value);
    }, delay * 1000 + 1400);
    return () => {
      clearTimeout(timer);
      clearTimeout(settle);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView, value, delay, motionValue, reduced]);

  useEffect(
    () =>
      spring.on("change", (latest) => {
        if (ref.current) ref.current.textContent = new Intl.NumberFormat("de-DE", options).format(latest);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [spring],
  );

  return (
    <span ref={ref} className={cn("tabular-nums tracking-tight", className)}>
      {new Intl.NumberFormat("de-DE", options).format(reduced ? value : 0)}
    </span>
  );
}
