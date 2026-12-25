"use client";

import { useRouter } from "next/navigation";
import { Chevron } from "@/components/app/ui";

// The back arrow on pages one level down: goes where you came from, or to
// `fallback` when the page was opened on its own (a notification, a link).
export function BackLink({ fallback, label }: { fallback: string; label: string }) {
  const router = useRouter();
  return (
    <a
      href={fallback}
      aria-label={label}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        if (window.history.length > 1) router.back();
        else router.push(fallback);
      }}
      className="-ml-3 flex h-11 w-11 shrink-0 items-center justify-center text-ink"
    >
      <Chevron dir="left" />
    </a>
  );
}
