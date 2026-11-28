import { createHash } from "node:crypto";
import { parseN26Statement } from "@/lib/parser/n26";
import { extractPdfText } from "@/lib/pdf";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { requireUser } from "@/lib/server/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (isSupabaseConfigured()) {
    const auth = await requireUser();
    if (!auth.ok) return auth.response;
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return Response.json({ error: "Choose a PDF statement." }, { status: 400 });
  if (file.size > 12 * 1024 * 1024) return Response.json({ error: "PDF is larger than 12 MB." }, { status: 400 });
  if (file.type && file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
    return Response.json({ error: "Upload a PDF, or paste the statement text instead." }, { status: 400 });
  }

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const text = await extractPdfText(bytes);
    if (!text.trim()) {
      return Response.json(
        { error: "No text found in this PDF. N26 statements are usually text-based. If this one is a scan, paste the text instead." },
        { status: 422 },
      );
    }
    const parsed = parseN26Statement(text, { filename: file.name });
    const fileHash = createHash("sha256").update(bytes).digest("hex");
    return Response.json({ filename: file.name, fileHash, parsed });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not read that PDF.";
    return Response.json({ error: message }, { status: 422 });
  }
}
