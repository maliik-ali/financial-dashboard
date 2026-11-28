import { round2 } from "@/lib/money";

export function makeFingerprint(parts: { account: string; date: string; amount: number; party: string }) {
  const party = parts.party.toLowerCase().replace(/\s+/g, " ").trim().slice(0, 80);
  return [parts.account.toLowerCase().trim(), parts.date, round2(parts.amount).toFixed(2), party].join("|");
}

export function withUniqueFingerprints<T extends { fingerprint: string }>(rows: T[]): T[] {
  const seen = new Map<string, number>();
  return rows.map((row) => {
    const count = seen.get(row.fingerprint) ?? 0;
    seen.set(row.fingerprint, count + 1);
    if (count === 0) return row;
    return { ...row, fingerprint: `${row.fingerprint}#${count + 1}` };
  });
}
