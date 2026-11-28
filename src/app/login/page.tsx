"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Field, inputClass } from "@/components/ui/controls";
import { ShimmerButton } from "@/components/werkui/shimmer-button";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const supabase = createBrowserSupabase();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"password" | "magic" | "signup">("password");
  const [message, setMessage] = useState<string | null>(params.get("error") === "forbidden" ? "This email is not allowed." : null);
  const [busy, setBusy] = useState(false);

  if (!supabase) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 px-6">
        <h1 className="text-2xl font-semibold">Demo mode</h1>
        <p className="text-sm text-muted-foreground">Supabase is not configured, so the ledger opens with fictional 2026 sample data.</p>
        <ShimmerButton href="/dashboard">Open demo</ShimmerButton>
      </div>
    );
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setMessage(null);
    const redirectTo = `${window.location.origin}/auth/callback`;
    try {
      if (mode === "magic") {
        const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectTo } });
        if (error) throw error;
        setMessage("Check your email for the sign-in link.");
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: redirectTo, data: { display_name: "Malik Ali" } },
        });
        if (error) throw error;
        if (data.session) router.push("/dashboard");
        else setMessage("Account created. Confirm the email if Supabase asks you to, then sign in.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.push("/dashboard");
        router.refresh();
      }
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6">
      <div>
        <Link href="/" className="text-sm text-muted-foreground">
          Monatsblatt
        </Link>
        <h1 className="mt-2 text-2xl font-semibold">Sign in</h1>
        <p className="mt-1 text-sm text-muted-foreground">Only your account can see the ledger. Turn off new sign-ups in Supabase after yours exists.</p>
      </div>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <Field label="Email">
          <input className={inputClass} type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
        </Field>
        {mode !== "magic" ? (
          <Field label="Password">
            <input className={inputClass} type="password" required minLength={6} autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} />
          </Field>
        ) : null}
        <Button type="submit" disabled={busy}>
          {mode === "magic" ? "Email me a link" : mode === "signup" ? "Create account" : "Sign in"}
        </Button>
      </form>
      <div className="flex flex-wrap gap-2 text-sm">
        <button type="button" className="text-primary" onClick={() => setMode("password")}>
          Password
        </button>
        <button type="button" className="text-primary" onClick={() => setMode("magic")}>
          Magic link
        </button>
        <button type="button" className="text-primary" onClick={() => setMode("signup")}>
          Create account
        </button>
      </div>
      {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center text-sm text-muted-foreground">Loading…</div>}>
      <LoginForm />
    </Suspense>
  );
}
