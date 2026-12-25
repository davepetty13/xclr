"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { LOOK_COOKIE, type Look } from "@/lib/look";

// The glow at the top of every screen: ember on Train, green everywhere else,
// never both. Plus the solid strip behind the phone's clock once you scroll.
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
      {ownHeader ? null : (
      <div className="aurora" data-tone={path.startsWith("/workout") ? "ember" : "green"} aria-hidden="true">
        <span />
        <span />
      </div>
      )}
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
