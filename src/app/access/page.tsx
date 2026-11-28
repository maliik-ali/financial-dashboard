import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AccessForm } from "@/app/access/form";
import { ACCESS_COOKIE, accessToken, tokenMatches } from "@/lib/access";

export const dynamic = "force-dynamic";

export default async function AccessPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const token = accessToken();
  if (!token) redirect("/dashboard");
  const jar = await cookies();
  const cookie = jar.get(ACCESS_COOKIE)?.value ?? "";
  if (tokenMatches(cookie, token)) redirect("/dashboard");
  const params = await searchParams;
  return <AccessForm next={params.next ?? "/dashboard"} />;
}
