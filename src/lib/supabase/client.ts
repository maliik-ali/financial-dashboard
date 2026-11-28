"use client";

import { createBrowserClient } from "@supabase/ssr";
import { isSupabaseConfigured, supabasePublicEnv } from "@/lib/supabase/env";

let browser: ReturnType<typeof createBrowserClient> | null = null;

export function createBrowserSupabase() {
  if (!isSupabaseConfigured()) return null;
  if (!browser) {
    const { url, key } = supabasePublicEnv();
    browser = createBrowserClient(url, key);
  }
  return browser;
}
