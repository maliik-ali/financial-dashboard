export function isSupabaseConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

export function emailAllowed(email: string | null | undefined) {
  const allow = process.env.ALLOWED_EMAIL?.trim().toLowerCase();
  if (!allow) return true;
  return (email ?? "").trim().toLowerCase() === allow;
}

export function supabasePublicEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase env vars are missing.");
  return { url, key };
}
