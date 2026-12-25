import Link from "next/link";
import type { ReactNode } from "react";

// Small shared pieces of the v4.0 look. No state, usable from server and client.

export function Chevron({ dir = "right" }: { dir?: "right" | "left" | "down" }) {
  const d = dir === "right" ? "M9 6l6 6-6 6" : dir === "left" ? "M15 5l-7 7 7 7" : "M6 9l6 6 6-6";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
      <path d={d} />
    </svg>
  );
}

export function Check() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
      <path d="M5 13l4.5 4.5L19 7" />
    </svg>
  );
}

// The coach's mark.
export function Orb({ size = 28 }: { size?: number }) {
  return <span aria-hidden="true" className="orb" style={{ width: size, height: size }} />;
}

// One to three arcs, outside in. `label` says it in words; the picture itself
// is never the only way to know a number.
export function Ring({
  arcs,
  label,
  size = 104,
  width,
  children,
}: {
  arcs: { pct: number; color: "green" | "amber" | "ember" }[];
  label: string;
  size?: number;
  width?: number;
  children?: ReactNode;
}) {
  const w = width ?? (arcs.length === 1 ? 10 : 9);
  const gap = 3;
  return (
    <span className="relative block shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
        {arcs.map((a, i) => {
          const r = size / 2 - w / 2 - i * (w + gap);
          const c = 2 * Math.PI * r;
          const p = Math.min(1, Math.max(0, a.pct));
          return (
            <g key={i} fill="none" strokeWidth={w} transform={`rotate(-90 ${size / 2} ${size / 2})`}>
              <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--track)" />
              {p > 0 ? (
                <circle
                  cx={size / 2}
                  cy={size / 2}
                  r={r}
                  stroke={`var(--${a.color})`}
                  strokeLinecap="round"
                  strokeDasharray={`${(p * c).toFixed(1)} ${c.toFixed(1)}`}
                />
              ) : null}
            </g>
          );
        })}
      </svg>
      {children ? (
        <span aria-hidden="true" className="tnum absolute inset-0 grid place-items-center font-display text-lg font-bold text-ink">
          {children}
        </span>
      ) : null}
    </span>
  );
}

// Title of a group of rows.
export function GroupTitle({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h2 id={id} className="pb-1 pt-4 text-xs font-semibold text-muted">
      {children}
    </h2>
  );
}

export function RowText({ title, hint, tone }: { title: ReactNode; hint?: ReactNode; tone?: "danger" }) {
  return (
    <span className="min-w-0 flex-1">
      <span className={`block text-base font-semibold ${tone === "danger" ? "text-ember-text" : "text-ink"}`}>{title}</span>
      {hint ? <span className="block text-xs text-muted">{hint}</span> : null}
    </span>
  );
}

export function LinkRow({ href, title, hint }: { href: string; title: ReactNode; hint?: ReactNode }) {
  return (
    <Link href={href} className="row">
      <RowText title={title} hint={hint} />
      <span className="text-muted">
        <Chevron />
      </span>
    </Link>
  );
}
