"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Sheet } from "@/app/(app)/workout/sheet";

// Change goal, as the same pop-up sheet as everywhere else (focus stays in it,
// Escape and the X close it).
export function GoalSheet({ children }: { children: ReactNode }) {
  const router = useRouter();
  return (
    <Sheet title="Change your goal" onClose={() => router.push("/goals")}>
      {children}
    </Sheet>
  );
}
