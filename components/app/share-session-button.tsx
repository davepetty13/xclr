"use client";

import { getSessionShare } from "@/app/(app)/workout/share-actions";
import { ShareLoadButton } from "@/components/app/share-load-button";

// "Share workout" for a workout already finished. The numbers are only read
// when it is tapped, so Train stays quick to open.
export function ShareSessionButton({ sessionId, name }: { sessionId: string; name: string }) {
  return (
    <ShareLoadButton load={() => getSessionShare(sessionId)} label="Share workout" ariaLabel={`Share workout: ${name}`} tab="session" className="btn-text shrink-0 text-sm" />
  );
}
