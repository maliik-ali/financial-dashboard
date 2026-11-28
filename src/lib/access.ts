import { timingSafeEqual } from "node:crypto";

export const ACCESS_COOKIE = "mb_access";

export function accessToken() {
  const token = process.env.APP_ACCESS_TOKEN?.trim();
  return token ? token : null;
}

export function tokenMatches(given: string, expected: string) {
  const left = Buffer.from(given);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}
