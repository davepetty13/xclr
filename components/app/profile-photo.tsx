"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { useFocusTrap } from "@/components/app/a11y";
import { Avatar } from "@/components/app/avatar";
import { choosePhoto, uploadPhoto } from "@/app/(app)/profile/photo-actions";

type Choice = "google" | "upload" | "none";
const EDGE = 256;

// A 256 px square from the middle of the picture. Drawing it again drops the
// location and everything else hidden in the file.
async function toSquare(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("decode"));
      i.src = url;
    });
    const n = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = EDGE;
    const ctx = canvas.getContext("2d");
    if (!n || !ctx) throw new Error("empty");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, EDGE, EDGE);
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, (img.naturalWidth - n) / 2, (img.naturalHeight - n) / 2, n, n, 0, 0, EDGE, EDGE);
    const data = canvas.toDataURL("image/jpeg", 0.82);
    if (!data.startsWith("data:image/jpeg;base64,")) throw new Error("encode");
    return data.slice("data:image/jpeg;base64,".length);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Top of You: the picture, the name, and "Change photo".
export function ProfilePhoto({ name, choice, src, google }: { name: string; choice: Choice; src: string | null; google: string | null }) {
  const router = useRouter();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const btnRef = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  useFocusTrap(boxRef, open);

  const close = () => {
    setOpen(false);
    setMsg(null);
    btnRef.current?.focus();
  };
  useEffect(() => {
    if (!open) return;
    boxRef.current?.focus();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = old;
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const run = (job: () => Promise<{ ok: true } | { ok: false; error: string }>) =>
    start(async () => {
      setMsg(null);
      const r = await job().catch(() => ({ ok: false as const, error: "Couldn't save that. Check your connection and try again." }));
      if (!r.ok) return setMsg(r.error);
      setMsg("Saved.");
      router.refresh();
    });

  const pick = (c: Choice) => {
    if (busy) return;
    if (c === "upload") return fileRef.current?.click();
    if (c !== choice) run(() => choosePhoto(c));
  };

  const options: { c: Choice; title: string; hint: string; src: string | null; letter: string }[] = [
    ...(google ? [{ c: "google" as const, title: "Google photo", hint: choice === "upload" ? "Your uploaded photo is erased." : "From your Gmail.", src: google, letter: name }] : []),
    { c: "upload", title: choice === "upload" ? "My photo" : "Upload a photo", hint: choice === "upload" ? "Tap to pick a different one." : "From your camera or photo library.", src: choice === "upload" ? src : null, letter: "+" },
    { c: "none", title: "Just my initial", hint: choice === "upload" ? "Your uploaded photo is erased." : "No photo.", src: null, letter: name },
  ];
  // No photo on their Gmail: the default already is the letter.
  const using: Choice = choice === "google" && !google ? "none" : choice;

  return (
    <>
      <button ref={btnRef} type="button" onClick={() => setOpen(true)} className="flex w-full items-center gap-4 text-left">
        <Avatar src={src} name={name} className="h-[84px] w-[84px] rounded-card text-3xl" />
        <span className="min-w-0">
          <span className="block break-words font-display text-xl font-bold tracking-[-0.02em] text-ink">{name || "You"}</span>
          <span className="block text-sm font-semibold text-green">Change photo</span>
        </span>
      </button>
      {open
        ? createPortal(
            <>
              <div aria-hidden="true" onClick={close} className="fixed inset-0 z-40 bg-scrim" />
              <div
                ref={boxRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                tabIndex={-1}
                className="pop fixed inset-x-0 bottom-0 z-40 mx-auto flex max-h-[90dvh] max-w-md flex-col overflow-y-auto rounded-b-none px-[22px] pb-[calc(20px+env(safe-area-inset-bottom))] pt-5 outline-none"
              >
                <h2 id={titleId} className="pb-2 font-display text-lg font-bold text-ink">
                  Your photo
                </h2>
                <div className="rows">
                  {options.map((o) => (
                    <button key={o.c} type="button" aria-pressed={using === o.c} aria-disabled={busy} onClick={() => pick(o.c)} className="row w-full gap-3.5 text-left">
                      <Avatar src={o.src} name={o.letter} className="h-10 w-10 rounded-control text-base" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-base font-semibold text-ink">{o.title}</span>
                        <span className="block text-xs text-muted">{o.hint}</span>
                      </span>
                      {using === o.c ? <span className="shrink-0 text-sm font-semibold text-green">Using</span> : null}
                    </button>
                  ))}
                </div>
                <p className="pt-3 text-xs text-muted">Your friends on Xclr can&apos;t see it. If you upload one, only a small copy is kept, until you change or remove it.</p>
                <p role="status" className="min-h-[24px] pt-1 text-sm text-ink">
                  {busy ? "Saving…" : msg}
                </p>
                <button type="button" onClick={close} className="btn-secondary mt-2 w-full">
                  Done
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  tabIndex={-1}
                  aria-label="Pick a photo"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = "";
                    if (!f) return;
                    run(async () => {
                      let img: string;
                      try {
                        img = await toSquare(f);
                      } catch {
                        return { ok: false, error: "Couldn't open that picture. Try another one." };
                      }
                      return uploadPhoto(img);
                    });
                  }}
                />
              </div>
            </>,
            document.body
          )
        : null}
    </>
  );
}
