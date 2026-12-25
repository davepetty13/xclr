"use client";

import { useState } from "react";

// One past session: the first three exercises, the rest behind "Show 4 more".
export function SessionSets({ rows }: { rows: { id: string; name: string; best: boolean; summary: string }[] }) {
  const [all, setAll] = useState(false);
  const shown = all || rows.length <= 4 ? rows : rows.slice(0, 3);
  return (
    <>
      <ul className="pt-2">
        {shown.map((r) => (
          <li key={r.id} className="flex items-baseline justify-between gap-4 py-1.5">
            <span className="min-w-0 text-sm text-ink">
              {r.name}
              {r.best ? <strong className="font-semibold text-green"> Best</strong> : null}
            </span>
            <span className="tnum max-w-[55%] shrink-0 text-right text-sm text-muted">{r.summary}</span>
          </li>
        ))}
      </ul>
      {rows.length > shown.length || (all && rows.length > 4) ? (
        <button type="button" aria-expanded={all} onClick={() => setAll((x) => !x)} className="btn-text mr-6 text-sm">
          {all ? "Show less" : `Show ${rows.length - shown.length} more`}
        </button>
      ) : null}
    </>
  );
}
