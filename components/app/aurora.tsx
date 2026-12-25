"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { LOOK_COOKIE, type Look } from "@/lib/look";

// The glow itself: drifts green → gold → orange and back. `tone` is the colour
// it starts on, and the one it keeps with Reduce Motion.
export function Glow({ tone, className = "" }: { tone: "green" | "ember"; className?: string }) {
  return (
    <div className={`aurora ${className}`} data-tone={tone} aria-hidden="true">
      {["g", "y", "o"].map((c) => (
        <i key={c} className={c}>
          <span />
          <span />
        </i>
      ))}
    </div>
  );
}

// At the top of every screen; Train starts on orange, the rest on green.
// Plus the solid strip behind the phone's clock once you scroll.
export function Aurora() {
  const path = usePathname() ?? "/";
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [path]);
  const chat = path.startsWith("/chat"); // its header stays put and carries the glow
  const ownHeader = chat || path.startsWith("/guide");
  return (
    <>
      {ownHeader ? null : path.startsWith("/workout") ? <Glow key="ember" tone="ember" /> : <Glow key="green" tone="green" />}
      {chat ? null : <div className="clock-strip" data-on={scrolled} aria-hidden="true" />}
    </>
  );
}

// New phone, or the look was changed elsewhere: bring this phone in line with
// the saved choice (the server only knows the cookie on the first frame).
export function LookSync({ look }: { look: Look | null }) {
  useEffect(() => {
    if (!look || document.documentElement.dataset.theme === look) return;
    document.documentElement.dataset.theme = look;
    document.cookie = `${LOOK_COOKIE}=${look}; path=/; max-age=31536000; samesite=lax`;
  }, [look]);
  return null;
}
