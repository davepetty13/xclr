// Camera count beside the real count, kept on this phone only (never uploaded).
// Shown on the rep counter test page, so wrong counts can be fixed.
export type RepCheck = { move: string; camera: number; real: number; fps: number; slow: boolean; at: string; skipped?: number };
const KEY = "xclr-rep-test-v1";

export function readChecks(): RepCheck[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export function writeChecks(list: RepCheck[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 80)));
  } catch {
    // Private browsing: nothing to keep.
  }
}

export function saveCheck(c: Omit<RepCheck, "at">): RepCheck[] {
  const next = [{ ...c, at: new Date().toISOString() }, ...readChecks()].slice(0, 80);
  writeChecks(next);
  return next;
}
