import "server-only";

/** Server-only. Do not import this module from a client component. */
export function supabaseUrl() {
  return process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "";
}

export function isSupabaseConfigured() {
  return Boolean(supabaseUrl() && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/** Null when nothing is configured (demo mode). A message when the config is only half set. */
export function supabaseConfigError() {
  const url = supabaseUrl();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url && !key) return null;
  if (!url) return "Set SUPABASE_URL (server-only). The browser does not talk to Supabase.";
  if (!key) return "Set SUPABASE_SERVICE_ROLE_KEY. Do not use the anon key.";
  return null;
}
