"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ACCESS_COOKIE, accessToken, tokenMatches } from "@/lib/access";

export async function unlock(formData: FormData) {
  const expected = accessToken();
  if (!expected) redirect("/dashboard");
  const given = String(formData.get("token") ?? "");
  if (!tokenMatches(given, expected)) return { error: "That token does not match." };
  const jar = await cookies();
  jar.set(ACCESS_COOKIE, expected, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  const next = String(formData.get("next") ?? "/dashboard");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
}
