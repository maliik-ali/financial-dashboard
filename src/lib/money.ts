export function round2(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatEUR(value: number) {
  return new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(round2(value));
}

export function formatDate(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return iso;
  return new Intl.DateTimeFormat("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function formatMonth(ym: string) {
  const [year, month] = ym.split("-").map(Number);
  if (!year || !month) return ym;
  return new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, 1)));
}

export function shortMonth(ym: string) {
  const [year, month] = ym.split("-").map(Number);
  if (!year || !month) return ym;
  return new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" }).format(
    new Date(Date.UTC(year, month - 1, 1)),
  );
}

export function germanDateToIso(raw: string) {
  const match = raw.match(/(\d{2})\.(\d{2})\.(\d{4})/);
  if (!match) return null;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

export function currentYearMonth(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

export function shiftMonth(ym: string, delta: number) {
  const [year, month] = ym.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function monthEnd(ym: string) {
  const [year, month] = ym.split("-").map(Number);
  const date = new Date(Date.UTC(year, month, 0));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

export type ParsedAmount = {
  value: number;
  explicitSign: boolean;
  raw: string;
  index: number;
};

const AMOUNT_RE = /([+-])?\s*((?:\d{1,3}(?:\.\d{3})+)|\d+),(\d{2})(\s*-)?/g;

export function findLastAmount(text: string): ParsedAmount | null {
  const re = new RegExp(AMOUNT_RE.source, "g");
  let match: RegExpExecArray | null;
  let last: ParsedAmount | null = null;
  while ((match = re.exec(text))) {
    const sign = match[1];
    const trailingMinus = Boolean(match[4]);
    const whole = match[2].replace(/\./g, "");
    const value = Number(`${whole}.${match[3]}`);
    if (!Number.isFinite(value)) continue;
    const explicitSign = Boolean(sign) || trailingMinus;
    const signed = sign === "-" || trailingMinus ? -value : value;
    last = { value: round2(signed), explicitSign, raw: match[0], index: match.index };
  }
  return last;
}

/** German or plain decimal amounts from sheets: 1.338,00 / 1338.50 / 70,50 / 1.338. */
export function parseFlexibleAmount(raw: string): number | null {
  let source = raw.trim().replace(/€/g, "").replace(/EUR/gi, "").trim();
  if (!source) return null;
  let negative = false;
  if (/^\(.*\)$/.test(source)) {
    negative = true;
    source = source.slice(1, -1).trim();
  }
  if (source.endsWith("-")) {
    negative = true;
    source = source.slice(0, -1).trim();
  }
  if (source.startsWith("+")) source = source.slice(1).trim();
  if (source.startsWith("-")) {
    negative = true;
    source = source.slice(1).trim();
  }
  source = source.replace(/\s/g, "");
  if (!source) return null;
  if (source.includes(",")) source = source.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(source)) source = source.replace(/\./g, "");
  const value = Number(source);
  if (!Number.isFinite(value)) return null;
  return round2(negative ? -value : value);
}
