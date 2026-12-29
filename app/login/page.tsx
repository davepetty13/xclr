"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { OpenInBrowser } from "@/components/auth/open-in-browser";
import { inAppBrowser, type InApp } from "@/lib/in-app-browser";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const [busy, setBusy] = useState(false);
  const [inApp, setInApp] = useState<InApp | null>(null);
  useEffect(() => setInApp(inAppBrowser(navigator.userAgent)), []);

  const signInWithGoogle = async () => {
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (error) setBusy(false);
  };

  if (inApp) return <OpenInBrowser where={inApp} />;
  return (
    <main className="flex min-h-[calc(100dvh-env(safe-area-inset-top))] items-center justify-center px-[22px]">
      <div className="w-full max-w-sm">
        <p className="text-base text-muted">
          Welcome to
        </p>
        <h1 className="mt-1 font-display text-hero font-bold tracking-[-0.02em] text-ink">
          Xclr
        </h1>
        <p className="mt-3 text-base text-muted">
          Your health, one place. Food, workouts and sleep, with a coach who
          remembers.
        </p>
        <button
          onClick={signInWithGoogle}
          disabled={busy}
          className="btn-primary btn-lg mt-8 w-full"
        >
          {busy ? "Redirecting…" : "Continue with Google"}
        </button>
        <p className="mt-4 text-center text-xs text-muted">
          New here?{" "}
          <Link href="/guide" className="inline-flex min-h-[44px] items-center font-semibold text-ink underline">
            How to get started
          </Link>
        </p>
      </div>
    </main>
  );
}
