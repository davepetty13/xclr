"use client";

import { useEffect, useRef, useState } from "react";

// A picture, or the first letter of the name when there is none or it won't load.
export function Avatar({ src, name, className }: { src: string | null; name: string; className: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  const ref = useRef<HTMLImageElement>(null);
  // It may have failed before this code was ready to hear about it.
  useEffect(() => {
    const i = ref.current;
    if (src && i?.complete && i.naturalWidth === 0) setBroken(src);
  }, [src]);
  return (
    <span aria-hidden="true" className={`grid shrink-0 place-items-center overflow-hidden bg-segment font-display font-bold text-ink ${className}`}>
      {src && broken !== src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img ref={ref} src={src} alt="" referrerPolicy="no-referrer" onError={() => setBroken(src)} className="h-full w-full object-cover" />
      ) : (
        (name.trim()[0] ?? "Y").toUpperCase()
      )}
    </span>
  );
}
