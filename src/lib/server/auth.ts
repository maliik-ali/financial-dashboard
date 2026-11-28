import { emailAllowed, isSupabaseConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { ensureDefaults, LedgerError } from "@/lib/server/ledger";

export async function requireUser() {
  if (!isSupabaseConfigured()) {
    return {
      ok: false as const,
      response: Response.json({ error: "Supabase is not configured.", demo: true }, { status: 400 }),
    };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return { ok: false as const, response: Response.json({ error: "Sign in required." }, { status: 401 }) };
  }
  if (!emailAllowed(data.user.email)) {
    return {
      ok: false as const,
      response: Response.json({ error: "This email is not allowed to use this ledger." }, { status: 403 }),
    };
  }
  try {
    await ensureDefaults(supabase, data.user);
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Could not prepare the ledger.";
    const status = cause instanceof LedgerError ? cause.status : 500;
    return { ok: false as const, response: Response.json({ error: message }, { status }) };
  }
  return { ok: true as const, supabase, user: data.user };
}
