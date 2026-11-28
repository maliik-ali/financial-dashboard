import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, accessToken, tokenMatches } from "@/lib/access";

export async function proxy(request: NextRequest) {
  const token = accessToken();
  if (!token) return NextResponse.next();

  const path = request.nextUrl.pathname;
  if (path === "/access") return NextResponse.next();

  const cookie = request.cookies.get(ACCESS_COOKIE)?.value ?? "";
  if (tokenMatches(cookie, token)) return NextResponse.next();

  if (path.startsWith("/api/")) {
    return NextResponse.json({ error: "Access token required." }, { status: 401 });
  }

  const url = request.nextUrl.clone();
  url.pathname = "/access";
  if (path !== "/") url.searchParams.set("next", path);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
