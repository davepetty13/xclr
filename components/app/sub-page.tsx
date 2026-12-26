import type { ReactNode } from "react";
import { BackLink } from "@/components/app/back-link";

// A page one level down: back arrow, title, content.
export function SubPage({
  title,
  hint,
  back = "/profile",
  backLabel = "Back",
  children,
}: {
  title: string;
  hint?: string;
  back?: string;
  backLabel?: string;
  children: ReactNode;
}) {
  return (
    <main className="flex flex-col gap-4 px-[22px] pb-8 pt-3.5">
      <header className="flex min-h-[44px] items-center gap-1">
        <BackLink fallback={back} label={backLabel} />
        <div className="min-w-0">
          <h1 className="break-words font-display text-2xl font-bold tracking-[-0.02em] text-ink">{title}</h1>
          {hint ? <p className="text-xs text-muted">{hint}</p> : null}
        </div>
      </header>
      {children}
    </main>
  );
}

// Three or four small numbers in a row, no boxes.
export function StatRow({ label, items }: { label: string; items: { k: string; v: ReactNode; of?: string }[] }) {
  return (
    <dl aria-label={label} className="flex flex-wrap justify-between gap-x-5 gap-y-3">
      {items.map((x) => (
        <div key={x.k} className="flex flex-col-reverse">
          <dt className="text-xs text-muted">{x.k}</dt>
          <dd className="tnum whitespace-nowrap font-display text-lg font-bold text-ink">
            {x.v}
            {x.of ? <span className="font-sans text-xs font-normal text-muted">{x.of}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}
