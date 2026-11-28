import { buildDemoLedger } from "@/lib/demo/seed";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { requireUser } from "@/lib/server/auth";
import { LedgerError, loadLedger } from "@/lib/server/ledger";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return Response.json({ mode: "demo", email: null, data: buildDemoLedger() });
  }
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  try {
    const data = await loadLedger(auth.supabase, auth.user.id);
    return Response.json({ mode: "live", email: auth.user.email, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load the ledger.";
    const status = error instanceof LedgerError ? error.status : 500;
    return Response.json({ error: message }, { status });
  }
}
