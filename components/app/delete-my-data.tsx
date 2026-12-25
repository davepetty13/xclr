"use client";

import { useEffect, useRef, useState } from "react";
import { RowText } from "@/components/app/ui";
import { deleteMyData } from "@/app/(app)/profile/actions";

// Profile → Your data → "Delete my data and leave Xclr", with an in-app typed
// confirm. Everything goes: logs, program, photos, Watch data, the account.
// `endpoint` (the paused-member /leave page) posts to that route handler
// instead of calling the server action — middleware lets a paused person
// reach only that one route, never a server action.
export function DeleteMyData({ endpoint }: { endpoint?: string } = {}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const openerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  function close() {
    setOpen(false);
    setText("");
    setError(null);
    setTimeout(() => openerRef.current?.focus(), 0);
  }

  async function run() {
    if (busy || text.trim() !== "DELETE") return;
    setBusy(true);
    setError(null);
    try {
      const r: { ok: true } | { ok: false; error: string } = endpoint
        ? await fetch(endpoint, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ confirm: text }),
          }).then(async (res) => {
            const j = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
            return j?.ok ? { ok: true as const } : { ok: false as const, error: j?.error || "That didn't go through. Try again." };
          })
        : await deleteMyData(text);
      if (!r.ok) {
        setError(r.error);
        setBusy(false);
        return;
      }
      window.location.assign("/login");
    } catch {
      setError("That didn't go through. Check your connection and try again.");
      setBusy(false);
    }
  }

  return (
    <div>
      {!open ? (
        <button ref={openerRef} type="button" onClick={() => setOpen(true)} aria-expanded={open} className="row">
          <RowText tone="danger" title="Delete my data" hint="Removes everything you've logged and your account" />
        </button>
      ) : null}
      {open ? (
        <div role="group" aria-labelledby="del-h" className="panel my-2 flex flex-col gap-3 p-4">
          <p id="del-h" className="text-sm font-semibold text-ink">
            Delete my data and leave Xclr? Food, workouts, weight, sleep, Watch data, photos and coach chats are
            deleted for good. This can&apos;t be undone. Download your data first if you want a copy.
          </p>
          <label className="flex flex-col gap-1 text-xs font-semibold text-muted">
            Type DELETE to confirm
            <input
              ref={inputRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              className="field bg-card font-semibold"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={close} disabled={busy} className="btn-secondary !px-2">
              Keep my data
            </button>
            <button
              type="button"
              onClick={() => void run()}
              disabled={busy || text.trim() !== "DELETE"}
              className="btn-primary !px-2"
            >
              {busy ? "Deleting…" : "Delete and leave"}
            </button>
          </div>
          {error ? (
            <p role="alert" className="text-xs font-semibold text-ember-text">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
