// Movement check for the 3D demos: `npx tsx scripts/check-moves.ts`.
// Each move lists what must stay still, what must keep its bend, and what must
// stay upright, so the figure can never contradict its own instructions.
import { MOVES_3D } from "../lib/motion3d/moves";
import { keyAt, len, norm, dot, solveKey, sub, type Solved, type V } from "../lib/motion3d/solve";

type Joint = "shoulders" | "elbows" | "hands" | "hips" | "knees" | "ankles";
type Rule = {
  still?: Joint[]; // moves less than 2 cm
  bend?: { elbow?: [number, number]; knee?: [number, number] }; // joint angle stays in this range all rep (180 = straight)
  start?: { elbow?: [number, number]; knee?: [number, number] };
  end?: { elbow?: [number, number]; knee?: [number, number] };
  forearmUpright?: number; // forearm within N degrees of vertical all rep
  straightPath?: "hands" | "chest"; // moves straight up/down (under 3 cm sideways)
  side?: 0 | 1; // which side to check (0 right, 1 left)
};
const LEGS: Joint[] = ["hips", "knees", "ankles"];
const RULES: Record<string, Rule> = {
  "seated-db-shoulder-press": { still: ["shoulders", ...LEGS], forearmUpright: 12, start: { elbow: [60, 105] }, end: { elbow: [150, 176] } },
  "cable-lateral-raise": { still: ["shoulders", ...LEGS], bend: { elbow: [150, 172] } },
  "cable-face-pull": { still: ["shoulders", ...LEGS], start: { elbow: [165, 180] }, end: { elbow: [45, 95] } },
  "machine-chest-press": { still: ["shoulders", ...LEGS], start: { elbow: [55, 110] }, end: { elbow: [150, 176] } },
  "incline-db-press": { still: ["shoulders", ...LEGS], forearmUpright: 12, start: { elbow: [40, 100] }, end: { elbow: [150, 176] } },
  "pec-deck": { still: ["shoulders", ...LEGS], bend: { elbow: [140, 172] } },
  "chest-supported-db-row": { still: ["shoulders", ...LEGS], forearmUpright: 12, start: { elbow: [165, 180] }, end: { elbow: [60, 110] } },
  "lat-pulldown": { still: LEGS, straightPath: "hands", start: { elbow: [150, 180] }, end: { elbow: [40, 100] } },
  "seated-cable-row": { still: LEGS, start: { elbow: [160, 180] }, end: { elbow: [50, 110] } },
  "assisted-pull-up": { still: ["hands"], start: { elbow: [150, 180] }, end: { elbow: [35, 90] } },
  "db-hammer-curl": { still: ["shoulders", "elbows", ...LEGS], start: { elbow: [165, 180] }, end: { elbow: [25, 60] } },
  "incline-db-curl": { still: ["shoulders", "elbows", ...LEGS], start: { elbow: [165, 180] }, end: { elbow: [25, 65] } },
  "rope-triceps-pushdown": { still: ["shoulders", "elbows", ...LEGS], start: { elbow: [45, 90] }, end: { elbow: [170, 180] } },
  "overhead-cable-triceps": { still: ["shoulders", "elbows", ...LEGS], start: { elbow: [45, 90] }, end: { elbow: [165, 180] } },
  "goblet-squat": { still: ["ankles"], end: { knee: [55, 95] } },
  "smith-squat": { still: ["ankles"], straightPath: "hands", end: { knee: [55, 100] } },
  "db-rdl": { still: ["ankles"], bend: { knee: [135, 172], elbow: [165, 180] } },
  "leg-press": { still: ["shoulders", "hips", "hands"], start: { knee: [150, 174] }, end: { knee: [60, 95] } },
  "seated-leg-curl": { still: ["shoulders", "hips", "knees", "hands"], start: { knee: [165, 180] }, end: { knee: [60, 100] } },
  "seated-calf-raise": { still: ["shoulders", "hips"] },
  "single-leg-calf-raise": { bend: { knee: [165, 180] } },
  "split-squat": { still: ["ankles"], straightPath: "chest", end: { knee: [70, 105] } },
  "hip-thrust": { still: ["ankles"], end: { knee: [80, 105] } },
  "dead-bug": { bend: { elbow: [170, 180] } },
  "side-plank": { bend: { knee: [170, 180] }, still: ["elbows"], side: 1 },
  "cat-cow": { still: ["hands", "knees", "ankles", "shoulders"], bend: { elbow: [155, 180] } },
  "calf-stretch": { still: ["hands", "ankles"], bend: { knee: [165, 180] }, side: 1 },
};
const angle = (a: V, b: V, c: V) => (Math.acos(Math.max(-1, Math.min(1, dot(norm(sub(a, b)), norm(sub(c, b)))))) * 180) / Math.PI;
let bad = 0;
const fail = (k: string, m: string) => {
  bad++;
  console.log(`FAIL ${k}: ${m}`);
};
for (const m of MOVES_3D) {
  if (m.loop) continue;
  const r = RULES[m.key];
  if (!r) {
    fail(m.key, "no movement rule written");
    continue;
  }
  const sides = r.side != null ? [r.side] : m.key === "cable-lateral-raise" || m.key === "single-leg-calf-raise" ? [0] : [0, 1];
  const N = 40;
  const S: Solved[] = Array.from({ length: N + 1 }, (_, i) => solveKey(keyAt(m, ((m.keys.length - 1) * i) / N)));
  for (const i of sides) {
    for (const j of r.still ?? []) {
      const d = Math.max(...S.map((s) => len(sub(s[j][i], S[0][j][i])))) * 100;
      if (d > 2) fail(m.key, `${j} should stay still, moves ${d.toFixed(1)} cm`);
    }
    const el = S.map((s) => angle(s.shoulders[i], s.elbows[i], s.hands[i]));
    const kn = S.map((s) => angle(s.hips[i], s.knees[i], s.ankles[i]));
    const range = (n: string, v: number[], w?: [number, number]) => {
      if (w && (Math.min(...v) < w[0] - 0.5 || Math.max(...v) > w[1] + 0.5)) fail(m.key, `${n} ${Math.min(...v).toFixed(0)}–${Math.max(...v).toFixed(0)}°, want ${w[0]}–${w[1]}°`);
    };
    range("elbow bend", el, r.bend?.elbow);
    range("knee bend", kn, r.bend?.knee);
    range("elbow at start", [el[0]], r.start?.elbow);
    range("knee at start", [kn[0]], r.start?.knee);
    range("elbow at end", [el[N]], r.end?.elbow);
    range("knee at end", [m.key === "split-squat" ? kn[N] : kn[N]], i === 1 && m.key === "split-squat" ? [60, 110] : r.end?.knee);
    if (r.forearmUpright != null)
      for (const s of S) {
        const f = norm(sub(s.hands[i], s.elbows[i]));
        const a = (Math.acos(Math.min(1, Math.abs(f[1]))) * 180) / Math.PI;
        if (a > r.forearmUpright) {
          fail(m.key, `forearm leans ${a.toFixed(0)}°`);
          break;
        }
      }
    if (r.straightPath) {
      const p = S.map((s) => (r.straightPath === "hands" ? s.hands[i] : s.chest));
      const w = Math.max(...p.map((x) => Math.hypot(x[0] - p[0][0], x[2] - p[0][2]))) * 100;
      if (w > 6) fail(m.key, `${r.straightPath} drift ${w.toFixed(1)} cm sideways`);
    }
    // Nothing through the floor, and no hand or elbow inside the head or trunk.
    for (const s of S) {
      const low = Math.min(...[s.elbows[i], s.hands[i], s.knees[i], s.ankles[i]].map((x) => x[1]));
      if (low < 0.02) {
        fail(m.key, `a joint goes through the floor (${(low * 100).toFixed(0)} cm)`);
        break;
      }
    }
    for (const [n, get] of [["hand", (s: Solved) => s.hands[i]], ["elbow", (s: Solved) => s.elbows[i]]] as const) {
      const near = Math.min(...S.map((s) => len(sub(get(s), s.head))));
      if (near < 0.125) fail(m.key, `${n} goes into the head (${(near * 100).toFixed(0)} cm from its centre)`);
      let inTrunk = false;
      for (const s of S) {
        const rel = sub(get(s), s.hip);
        const L = len(sub(s.chest, s.hip));
        const y = dot(rel, s.up);
        if (y > 0 && y < L && Math.abs(dot(rel, s.right)) / 0.16 < 1 && (dot(rel, s.right) / 0.16) ** 2 + (dot(rel, s.fwd) / 0.11) ** 2 < 1) inTrunk = true;
      }
      if (inTrunk) fail(m.key, `${n} goes into the body`);
    }
  }
}
console.log(bad ? `${bad} problem(s)` : `All ${MOVES_3D.filter((m) => !m.loop).length} moves pass`);
process.exit(bad ? 1 : 0);
