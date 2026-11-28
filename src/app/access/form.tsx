"use client";

import { useState } from "react";
import { unlock } from "@/app/access/actions";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/controls";

export function AccessForm({ next }: { next: string }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 px-6">
      <h1 className="text-2xl font-semibold">Access token</h1>
      <p className="text-sm text-muted-foreground">This extra check is on because APP_ACCESS_TOKEN is set. Vercel Deployment Protection is still the main gate.</p>
      <form
        className="flex flex-col gap-3"
        action={async (formData) => {
          setBusy(true);
          setError(null);
          const result = await unlock(formData);
          if (result?.error) {
            setError(result.error);
            setBusy(false);
          }
        }}
      >
        <input type="hidden" name="next" value={next} />
        <Field label="Token">
          <input className={inputClass} name="token" type="password" required autoComplete="current-password" />
        </Field>
        <Button type="submit" disabled={busy}>
          Continue
        </Button>
      </form>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
