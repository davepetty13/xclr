// Movement check for the 3D demos: `npx tsx scripts/check-moves.ts`.
// Each move lists what must stay still, what must keep its bend, and what must
// stay upright, so the figure can never contradict its own instructions.
import { matchMove3D, MOVES_3D } from "../lib/motion3d/moves";
import { add, dot, keyAt, len, mul, norm, solveKey, sub, type Solved, type V } from "../lib/motion3d/solve";

type Joint = "shoulders" | "elbows" | "hands" | "hips" | "knees" | "ankles";
type Rule = {
  still?: Joint[]; // moves less than 2 cm
  bend?: { elbow?: [number, number]; knee?: [number, number] }; // joint angle stays in this range all rep (180 = straight)
  start?: { elbow?: [number, number]; knee?: [number, number] };
  end?: { elbow?: [number, number]; knee?: [number, number] };
  forearmUpright?: number; // forearm within N degrees of vertical all rep
  straightPath?: "hands" | "chest"; // moves straight up/down (under 5 cm sideways)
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
const CURL: Rule = { still: ["shoulders", "elbows", ...LEGS], start: { elbow: [155, 180] }, end: { elbow: [20, 75] } };
const EXT: Rule = { still: ["shoulders", "elbows", ...LEGS] };
const FEET: Rule = { still: ["ankles"] };
const PRESS = (up = 14): Rule => ({ still: ["shoulders", ...LEGS], forearmUpright: up, start: { elbow: [150, 180] }, end: { elbow: [45, 110] } });
const PLANKY: Rule = { still: ["hands", "ankles"], bend: { knee: [168, 180] } };
const PRESSOVER: Rule = { still: ["shoulders", ...LEGS], forearmUpright: 14, end: { elbow: [150, 180] } };
Object.assign(RULES, {
  "bodyweight-squat": { ...FEET, end: { knee: [55, 95] } },
  "back-squat": { ...FEET, straightPath: "hands", end: { knee: [55, 95] } },
  "front-squat": { ...FEET, end: { knee: [55, 95] } },
  "box-squat": { ...FEET, end: { knee: [55, 100] } },
  "sumo-squat": { ...FEET, end: { knee: [55, 100] } },
  "bulgarian-split-squat": { ...FEET, straightPath: "chest" },
  "goblet-split-squat": { ...FEET, straightPath: "chest" },
  "forward-lunge": {},
  "reverse-lunge": { ...FEET, side: 0 },
  "kettlebell-reverse-lunge": { ...FEET, side: 0 },
  "lateral-lunge": { ...FEET, bend: { knee: [160, 180] }, side: 1 },
  "step-up": { ...FEET, side: 0 },
  deadlift: { ...FEET, straightPath: "hands", bend: { elbow: [165, 180] } },
  "kettlebell-deadlift": { ...FEET, bend: { elbow: [145, 180] } },
  "kettlebell-rdl": { ...FEET, bend: { elbow: [140, 180], knee: [125, 175] } },
  "kettlebell-swing": { ...FEET, bend: { elbow: [165, 180] } },
  "good-morning": { ...FEET, bend: { knee: [125, 175] } },
  "single-leg-rdl": { ...FEET, bend: { elbow: [170, 180], knee: [140, 180] }, side: 0 },
  "glute-bridge": { ...FEET },
  "single-leg-glute-bridge": { ...FEET, side: 0 },
  "barbell-bench-press": { still: ["shoulders", ...LEGS], start: { elbow: [150, 180] }, end: { elbow: [50, 105] } },
  "dumbbell-bench-press": PRESS(),
  "incline-bench-press": { still: ["shoulders", ...LEGS], start: { elbow: [145, 180] }, end: { elbow: [40, 105] } },
  "floor-press": PRESS(),
  "kettlebell-floor-press": PRESS(),
  "dumbbell-fly": { still: ["shoulders", ...LEGS], bend: { elbow: [150, 172] } },
  "push-up": { ...PLANKY, end: { elbow: [40, 100] } },
  "knee-push-up": { still: ["hands", "knees"], end: { elbow: [35, 100] } },
  "incline-push-up": { ...PLANKY, end: { elbow: [25, 100] } },
  dips: { still: ["hands"], end: { elbow: [60, 110] } },
  "bench-dips": { still: ["hands", "ankles"], end: { elbow: [50, 115] } },
  "overhead-press": { still: ["shoulders", ...LEGS], end: { elbow: [155, 180] } },
  "kettlebell-overhead-press": { still: ["shoulders", ...LEGS], end: { elbow: [160, 180] }, side: 0 },
  "pull-up": { still: ["hands"], start: { elbow: [150, 180] }, end: { elbow: [35, 90] } },
  "chin-up": { still: ["hands"], start: { elbow: [150, 180] }, end: { elbow: [25, 80] } },
  "barbell-row": { still: ["shoulders", ...LEGS], start: { elbow: [145, 180] }, end: { elbow: [40, 105] } },
  "dumbbell-row": { still: ["shoulders", ...LEGS], forearmUpright: 12, end: { elbow: [60, 110] }, side: 0 },
  "kettlebell-row": { still: ["shoulders", ...LEGS], forearmUpright: 12, end: { elbow: [60, 110] }, side: 0 },
  "inverted-row": { ...PLANKY, start: { elbow: [150, 180] } },
  "straight-arm-pulldown": { still: ["shoulders", ...LEGS], bend: { elbow: [160, 178] } },
  shrug: { still: LEGS, bend: { elbow: [165, 180] } },
  "band-row": { still: ["shoulders", ...LEGS], start: { elbow: [155, 180] }, end: { elbow: [45, 120] } },
  "barbell-curl": CURL, "dumbbell-curl": CURL, "cable-curl": CURL, "preacher-curl": CURL,
  "dumbbell-overhead-extension": EXT, "skull-crusher": EXT, "triceps-kickback": EXT,
  "lateral-raise": { still: ["shoulders", ...LEGS], bend: { elbow: [150, 172] } },
  "front-raise": { still: ["shoulders", ...LEGS], bend: { elbow: [160, 178] } },
  "rear-delt-fly": { still: ["shoulders", ...LEGS], bend: { elbow: [150, 172] } },
  "upright-row": { still: ["shoulders", ...LEGS], end: { elbow: [40, 100] } },
  "leg-extension": { still: ["shoulders", "hips", "knees", "hands"], start: { knee: [75, 105] }, end: { knee: [165, 180] } },
  "lying-leg-curl": { still: ["shoulders", "hips", "knees", "hands"], start: { knee: [165, 180] }, end: { knee: [60, 105] } },
  "hip-abduction": { still: ["hips"], bend: { knee: [170, 180] }, side: 0 },
  "standing-calf-raise": { bend: { knee: [165, 180] } },
  plank: { still: ["elbows", "hands"], end: { knee: [168, 180] } },
  crunch: { still: LEGS },
  "sit-up": { still: LEGS },
  "hanging-leg-raise": { still: ["hands"], bend: { knee: [170, 180] } },
  "hanging-knee-raise": { still: ["hands"] },
  "lying-leg-raise": { still: ["shoulders", "hips"], bend: { knee: [170, 180] } },
  "russian-twist": { still: LEGS },
  "bird-dog": { still: ["shoulders", "hips"], bend: { elbow: [170, 180] } },
  "cable-crunch": { still: LEGS },
  "pallof-press": { still: ["shoulders", ...LEGS] },
  "hip-flexor-stretch": { still: ["knees"], side: 1 },
  "hamstring-stretch": { ...FEET, bend: { knee: [160, 180] }, side: 0 },
  "childs-pose": { still: ["knees", "ankles"] },
  "pistol-squat-assisted": { ...FEET, end: { knee: [50, 100] }, side: 0 },
  "jump-squat": {},
  "box-jump": {},
  "decline-push-up": { ...PLANKY, end: { elbow: [40, 100] } },
  "diamond-push-up": { ...PLANKY, end: { elbow: [30, 100] } },
  "pike-push-up": { still: ["hands", "ankles"], bend: { knee: [160, 180] } },
  "arnold-press": PRESSOVER,
  "landmine-press": { still: ["shoulders", ...LEGS], start: { elbow: [30, 90] }, end: { elbow: [145, 180] }, side: 0 },
  "band-pulldown": { still: ["shoulders", ...LEGS], start: { elbow: [160, 180] }, end: { elbow: [25, 80] } },
  "concentration-curl": { ...CURL, side: 0 },
  "prone-y-raise": { still: LEGS, bend: { elbow: [165, 180] } },
  "mountain-climber": { still: ["hands", "shoulders", "hips"] },
  "ab-wheel": { still: ["knees", "ankles"], bend: { elbow: [150, 180] } },
  "bicycle-crunch": { still: ["hips"] },
  "hollow-hold": { still: ["hips"], bend: { knee: [170, 180], elbow: [165, 180] } },
  "flutter-kicks": { still: ["shoulders", "hips"], bend: { knee: [170, 180] } },
  burpee: {},
  "jumping-jacks": {},
  "high-knees": {},
  "bear-crawl": { still: ["shoulders", "hips"] },
  "kettlebell-clean": { ...FEET },
  thruster: { ...FEET, start: { knee: [55, 95] }, end: { elbow: [165, 180] } },
  "rowing-machine": { still: ["ankles"] },
  "worlds-greatest-stretch": { still: ["ankles", "hips"] },
  "thoracic-rotation": { still: ["hips", "knees", "ankles"] },
} satisfies Record<string, Rule>);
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
  const miss = Math.max(...S.map((s) => s.miss)) * 100;
  if (miss > 1.5) fail(m.key, `a hand or foot falls ${miss.toFixed(1)} cm short of what it should touch`);
  if (new Set(m.tempo.map((p) => p.to)).size && Math.max(...m.tempo.map((p) => p.to)) > m.keys.length - 1) fail(m.key, "tempo goes past the last pose");
  // knees must bend forward, never backward (any foot well below the hips)
  const backward = S.some((s) =>
    [0, 1].some((i) => {
      const l = sub(s.ankles[i], s.hips[i]);
      const at = add(s.hips[i], mul(l, dot(sub(s.knees[i], s.hips[i]), l) / dot(l, l)));
      const off = sub(s.knees[i], at);
      return s.fwd[1] > -0.97 && l[1] < -0.35 && off[1] * 0.5 + off[2] < -0.02;
    })
  );
  if (backward) fail(m.key, "a knee bends backward");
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
      if (w > 5) fail(m.key, `${r.straightPath} drift ${w.toFixed(1)} cm sideways`);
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
const seen = new Map<string, string>();
for (const m of MOVES_3D)
  for (const a of Array.from(new Set([m.name.toLowerCase(), ...m.aliases]))) {
    if (seen.has(a)) fail(m.key, `name "${a}" also belongs to ${seen.get(a)}`);
    seen.set(a, m.key);
  }
// Names that once showed the wrong exercise.
const NAMES: Record<string, string | null> = {
  "Dumbbell calf raise": "standing-calf-raise", "Seated dumbbell lateral raise": "lateral-raise", "Band lateral raise": "lateral-raise",
  "Dumbbell chest fly": "dumbbell-fly", "Neutral-grip dumbbell bench press": "dumbbell-bench-press", "Reverse pec deck": "rear-delt-fly",
  "Captain's chair leg raise": "hanging-leg-raise", "Quadruped arm leg raise": "bird-dog", "Step-up with knee raise": "step-up",
  Squats: "bodyweight-squat", "Seated dumbbell overhead triceps extension": "dumbbell-overhead-extension", "Kettlebell Halo": null,
  "Decline dumbbell bench press": null, "Pec Deck / Cable Fly": "pec-deck",
};
for (const [n, want] of Object.entries(NAMES)) {
  const got = matchMove3D(n)?.move.key ?? null;
  if (got !== want) fail(n, `shows ${got}, want ${want}`);
}
console.log(bad ? `${bad} problem(s)` : `All ${MOVES_3D.filter((m) => !m.loop).length} moves pass`);
process.exit(bad ? 1 : 0);
