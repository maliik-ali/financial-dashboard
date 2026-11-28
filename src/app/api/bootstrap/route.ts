import { buildDemoLedger } from "@/lib/demo/seed";
import { isSupabaseConfigured, supabaseConfigError } from "@/lib/supabase/env";
import { createServiceClient } from "@/lib/supabase/server";
import { LedgerError, loadLedger } from "@/lib/server/ledger";

export const dynamic = "force-dynamic";

export async function GET() {
  const configError = supabaseConfigError();
  if (configError) return Response.json({ error: configError }, { status: 500 });
  if (!isSupabaseConfigured()) {
    return Response.json({ mode: "demo", email: null, data: buildDemoLedger() });
  }
  try {
    const data = await loadLedger(createServiceClient());
    return Response.json({ mode: "live", email: null, data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load the ledger.";
    const status = error instanceof LedgerError ? error.status : 500;
    return Response.json({ error: message }, { status });
  }
}
