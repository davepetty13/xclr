// 3D exercise demos, third set: push-up variations, core on the floor,
// conditioning, cardio machines and mobility. Same conventions as moves-a.

import { DOWN, L, NA, down, floorLie, mat, plankLine, straightBody, three } from "./moves-b";
import { gait, hold, rep, seat, seated, stand } from "./moves-a";
import type { Key, Kit, Limb, Move3D, Phase, V } from "./solve";

const mirror = (v: V): V => [-v[0], v[1], v[2]];
const swapV = <T,>(p: [T, T]): [T, T] => [p[1], p[0]];
// The same pose with right and left swapped.
const flip = (k: Key): Key => {
  const limb = (l: Limb | null): Limb | null => l && { a: mirror(l.a), b: mirror(l.b) };
  const pair = (p: [V, V]): [V, V] => swapV([mirror(p[0]), mirror(p[1])]);
  const pt = (p: Key["hand"] | undefined) => (p && Array.isArray(p[0]) ? pair(p as [V, V]) : p);
  const lm = (p: Key["arm"]) => (Array.isArray(p) ? (swapV([limb(p[0]), limb(p[1])]) as [Limb | null, Limb | null]) : p);
  return { ...k, hip: mirror(k.hip), chest: mirror(k.chest), hand: pt(k.hand)!, foot: pt(k.foot)!, elbow: pt(k.elbow), knee: pt(k.knee), toe: pt(k.toe), arm: lm(k.arm), leg: lm(k.leg), twist: k.twist ? -k.twist : k.twist };
};
// Pairs are raw world directions: [right, left].
const LL = (r: Limb, l: Limb): [Limb, Limb] => [r, { a: mirror(l.a), b: mirror(l.b) }];
const alternate = (a: string, b: string, cueA: string, cueB: string, ms: number): Phase[] => [
  { label: a, to: 1, ms, cue: cueA },
  { label: b, to: 0, ms, cue: cueB },
];

const pushTempo = down("Lower slowly for 2 seconds, body in one straight line.", "Chest just above the floor. Body still straight.", "Push the floor away.", "Arms almost straight.", ["DOWN", "BOTTOM", "PUSH", "TOP"]);

const treadmill: Kit[] = [
  { k: "box", size: [0.62, 0.06, 1.7], at: [0, -0.035, 0], tone: "dark" },
  { k: "box", size: [0.05, 1.1, 0.05], at: [0.36, 0.55, 0.72], tone: "dark" },
  { k: "box", size: [0.05, 1.1, 0.05], at: [-0.36, 0.55, 0.72], tone: "dark" },
  { k: "box", size: [0.78, 0.2, 0.05], at: [0, 1.16, 0.72], rx: -20, tone: "dark" },
];

// Crouch with both hands on the floor (burpee).
const HANDS: V = [0.2, 0.05, 0.1];

export const MOVES_C: Move3D[] = [
  // ── Legs ────────────────────────────────────────────────────────────────
  {
    key: "pistol-squat-assisted",
    name: "Assisted pistol squat",
    aliases: ["assisted pistol squat", "pistol squat", "pistol squats", "single leg squat", "single-leg squat", "assisted single leg squat"],
    view: "side",
    oneSided: true,
    keys: [
      { hip: [0, 0.94, -0.02], chest: [0, 1.43, 0], hand: [0.08, 1.12, 0.42], elbow: [0.4, -1, 0], foot: [[0.06, 0.08, 0], NA], leg: [null, L([-0.02, -1, 0.35])], toe: [[0, 0, 1], [0, 0.3, 1]] },
      { hip: [0, 0.5, -0.26], chest: [0, 0.96, -0.09], hand: [0.08, 1.0, 0.42], elbow: [0.4, -1, 0], foot: [[0.06, 0.08, 0], NA], leg: [null, L([-0.02, -0.25, 1])], toe: [[0, 0, 1], [0, 1, 0.3]] },
    ],
    tempo: down("Sit back and down slowly on one leg, other leg reaching forward.", "As low as you can control. Heel stays flat.", "Push through your heel to stand. Use your arms only as much as you need.", "Stand tall on one leg.", ["DOWN", "BOTTOM", "UP", "TOP"], [2400, 400, 1300, 600]),
    kit: [{ k: "box", size: [0.06, 1.7, 0.06], at: [0, 0.85, 0.46], tone: "dark" }],
    muscles: ["quads", "glutes"],
    setup: ["Hold a post, door frame or strap in front of you.", "Stand on one leg, the other foot just off the floor. Do all reps, then switch."],
    mistakes: ["Knee caving in — keep it over your toes", "Heel lifting — sit back more, hold on more", "Dropping the last part — only go as low as you control"],
    breathe: "In as you go down, out as you stand up.",
  },
  {
    key: "jump-squat",
    name: "Jump squat",
    aliases: ["jump squat", "jump squats", "squat jump", "squat jumps"],
    view: "side",
    keys: [
      { hip: [0, 0.6, -0.2], chest: [0, 1.04, 0.01], hand: NA, arm: L([0.15, -0.8, -0.6], [0, -1, -0.1]), foot: [0.15, 0.08, 0], toe: [0.2, 0, 1], knee: [0.3, 0, 1] },
      { hip: [0, 0.99, 0], chest: [0, 1.48, 0.02], hand: NA, arm: L([0.1, -1, 0.1], [0, -1, 0.2]), foot: [0.15, 0.14, 0], toe: [0.2, -0.5, 1], knee: [0.3, 0, 1] },
      { hip: [0, 1.17, 0], chest: [0, 1.66, 0.01], hand: NA, arm: L([0.1, -1, 0.15], [0, -1, 0.25]), foot: [0.15, 0.32, 0], toe: [0.2, -1, 0.6], knee: [0.3, 0, 1] },
    ],
    tempo: three([
      { label: "JUMP", to: 1, ms: 480, cue: "Push the floor away and jump straight up." },
      { label: "LAND", to: 0, ms: 620, cue: "Land softly on the balls of your feet, then heels, knees bending." },
      { label: "RESET", to: 0, ms: 500, cue: "Settle into the squat. Chest up." },
    ]),
    muscles: ["quads", "glutes", "calves"],
    setup: ["Feet shoulder-width, toes turned out a little. Warm up first.", "Sit into a half squat, arms back."],
    mistakes: ["Landing with stiff legs — bend your knees and land quietly", "Knees caving in on landing — push them out", "Doing it tired — stop when your jumps get lower"],
    breathe: "Out as you jump, in as you land.",
  },
  {
    key: "box-jump",
    name: "Box jump",
    aliases: ["box jump", "box jumps"],
    view: "side",
    cyclic: true,
    keys: [
      { hip: [0, 0.62, -0.2], chest: [0, 1.04, 0.05], hand: NA, arm: L([0.15, -0.7, -0.8], [0, -1, -0.2]), foot: [0.13, 0.08, 0], toe: [0, 0, 1] },
      { hip: [0, 1.0, 0.04], chest: [0, 1.47, 0.18], hand: NA, arm: L([0.1, -0.4, 1], [0, 0.1, 1]), foot: [0.13, 0.15, 0.0], toe: [0, -0.7, 1] },
      { hip: [0, 1.25, 0.28], chest: [0, 1.7, 0.47], hand: NA, arm: L([0.1, -0.2, 1], [0, 0.1, 1]), foot: [0.13, 0.7, 0.38], toe: [0, 0, 1] },
      { hip: [0, 1.06, 0.4], chest: [0, 1.49, 0.63], hand: NA, arm: L([0.1, -0.5, 1], [0, -0.2, 1]), foot: [0.13, 0.48, 0.55], toe: [0, 0, 1] },
      { hip: [0, 1.345, 0.54], chest: [0, 1.835, 0.54], hand: NA, arm: DOWN, foot: [0.13, 0.48, 0.55], toe: [0, 0, 1] },
      { hip: [0, 0.96, 0.14], chest: [0, 1.42, 0.31], hand: NA, arm: DOWN, foot: [[0.1, 0.48, 0.55], [-0.13, 0.16, 0]], toe: [[0, 0, 1], [0, -0.6, 1]] },
      { hip: [0, 0.94, 0], chest: [0, 1.43, 0], hand: NA, arm: DOWN, foot: [0.13, 0.08, 0], toe: [0, 0, 1] },
      { hip: [0, 0.62, -0.2], chest: [0, 1.04, 0.05], hand: NA, arm: L([0.15, -0.7, -0.8], [0, -1, -0.2]), foot: [0.13, 0.08, 0], toe: [0, 0, 1] },
    ],
    tempo: [
      { label: "JUMP", to: 3, ms: 850, cue: "Swing your arms and jump. Land softly in a half squat, whole feet on the box." },
      { label: "STAND", to: 4, ms: 800, cue: "Stand up tall on the box." },
      { label: "STEP DOWN", to: 6, ms: 1600, cue: "Step down one foot at a time. Don't jump down." },
      { label: "LOAD", to: 7, ms: 800, cue: "Sit back a little, arms behind you, ready to jump." },
    ],
    kit: [{ k: "box", size: [0.6, 0.4, 0.5], at: [0, 0.2, 0.6], tone: "pad" }],
    muscles: ["quads", "glutes", "calves"],
    setup: ["Pick a sturdy box you can clear easily. Start low.", "Stand a short step in front of it, feet hip-width."],
    mistakes: ["Box too high — you should land in a half squat, not a deep one", "Landing on your toes at the edge — whole feet on", "Jumping back down — step down"],
    breathe: "Out as you jump, breathe normally on top.",
  },

  // ── Push-up variations and pressing ─────────────────────────────────────
  {
    key: "decline-push-up",
    name: "Decline push-up",
    aliases: ["decline push-up", "decline push-ups", "decline push up", "decline push ups", "feet elevated push up", "feet elevated push ups"],
    view: "side",
    keys: [0.55, 0.2].map((y) => ({ ...straightBody(y, 0.52, -1.29, 1), hand: [0.3, 0.05, -0.06] as V, elbow: [0.7, -0.7, -1] as V, toe: [0, -1, 0.35] as V })),
    tempo: pushTempo,
    kit: [{ k: "box", size: [0.9, 0.36, 0.34], at: [0, 0.18, -1.32], tone: "pad" }],
    muscles: ["chest", "delts", "triceps"],
    setup: ["Feet up on a sturdy bench or box, hands on the floor a bit wider than your shoulders.", "Straight line from head to heels. Do normal push-ups first."],
    mistakes: ["Hips sagging — squeeze your glutes and stomach", "Elbows straight out to the sides — about 45° from your body", "Feet too high — knee height or lower"],
    breathe: "In as you lower, out as you push.",
  },
  {
    key: "diamond-push-up",
    name: "Diamond push-up",
    aliases: ["diamond push-up", "diamond push-ups", "diamond push up", "diamond push ups", "close grip push up", "close-grip push-up", "triangle push up"],
    view: "angle",
    keys: [0.56, 0.24].map((y) => plankLine(y, -1.29, { hand: [0.06, 0.05, -0.04], elbow: [1, 0.1, -0.9] })),
    tempo: pushTempo,
    kit: [mat(-0.5)],
    muscles: ["triceps", "chest", "core"],
    setup: ["Hands together under your chest, thumbs and first fingers touching.", "Straight line from head to heels. Knees down to make it easier."],
    mistakes: ["Elbows straight out to the sides — let them go back along your body", "Hips sagging — squeeze your glutes and stomach", "Wrist pain — move your hands a little apart"],
    breathe: "In as you lower, out as you push.",
  },
  {
    key: "pike-push-up",
    name: "Pike push-up",
    aliases: ["pike push-up", "pike push-ups", "pike push up", "pike push ups", "pike press"],
    view: "side",
    keys: [
      { hip: [0, 0.86, -0.45], chest: [0, 0.51, -0.107], hand: [0.27, 0.05, 0.12], elbow: [1, 0.3, 0.5], foot: [0.1, 0.15, -0.94], toe: [0, -1, 0.35], knee: [0, 1, -0.1] },
      { hip: [0, 0.79, -0.37], chest: [0, 0.37, -0.118], hand: [0.27, 0.05, 0.12], elbow: [1, 0.3, 0.5], foot: [0.1, 0.15, -0.94], toe: [0, -1, 0.35], knee: [0, 1, -0.1] },
    ],
    tempo: down("Bend your elbows and lower the top of your head toward the floor, for 2 seconds.", "Head just above the floor. Hips stay high.", "Push the floor away.", "Hips high, arms straight.", ["DOWN", "BOTTOM", "PUSH", "TOP"]),
    kit: [mat(-0.4)],
    muscles: ["delts", "triceps"],
    setup: ["Start in a push-up, then walk your feet in until your hips are high (an upside-down V).", "Hands a bit wider than your shoulders."],
    mistakes: ["Hips dropping (it becomes a push-up) — keep them high", "Dropping onto your head — slow and controlled", "Elbows straight out to the sides — bring them in a little"],
    breathe: "In as you lower, out as you push.",
  },
  {
    key: "arnold-press",
    name: "Arnold press",
    aliases: ["arnold press", "arnold presses", "arnold dumbbell press", "seated arnold press"],
    view: "angle",
    keys: [seated({ arm: L([0.05, -0.75, 0.75], [0, 1, 0]) }), seated({ arm: L([0.9, -0.1, 0.3], [0, 1, 0]) }), seated({ arm: L([0.25, 1, 0.05], [-0.1, 1, 0]) })],
    tempo: three(rep({ go: "Open your elbows out to the sides, then press up in one smooth move.", top: "Arms almost straight, palms facing forward.", back: "Lower slowly and bring your elbows back in front.", start: "Weights in front of your chest, palms facing you." }, ["TURN & PRESS", "TOP", "LOWER", "START"], [1600, 500, 2300, 600])),
    db: "lat",
    kit: [...seat(), { k: "box", size: [0.4, 0.8, 0.07], at: [0, 0.92, -0.27], tone: "pad" }],
    muscles: ["delts", "triceps"],
    setup: ["Sit tall, back on the pad, feet flat.", "Hold the dumbbells in front of your chest, palms facing you, elbows forward."],
    mistakes: ["Arching your back — ribs down, lighter weight", "Rushing the turn — turn and press smoothly together", "Banging the weights together at the top"],
    breathe: "Out as you press, in as you lower.",
  },
  {
    key: "landmine-press",
    name: "Landmine press",
    aliases: ["landmine press", "landmine shoulder press", "single arm landmine press", "single-arm landmine press"],
    view: "side",
    oneSided: true,
    keys: [
      [1.35, 0.3] as const,
      [1.66, 0.525] as const,
    ].map(([y, z]) => ({ hip: [0, 0.9, -0.02] as V, chest: [0, 1.38, 0.08] as V, hand: [[0.2, y, z], NA] as [V, V], arm: [null, L([-0.15, -1, 0], [-0.05, -1, 0.05])] as [null, Limb], elbow: [0.2, -1, 0] as V, foot: [[0.12, 0.08, -0.22], [-0.12, 0.08, 0.2]] as [V, V], toe: [0, 0, 1] as V })),
    tempo: rep({ go: "Press the end of the bar up and forward.", top: "Arm almost straight, reach a little.", back: "Lower slowly for 2 seconds to your shoulder.", start: "End of the bar at your shoulder, elbow down." }, ["PRESS", "TOP", "LOWER", "START"]),
    kit: [{ k: "cable", from: [0.2, 0.05, 1.75], to: "right", rod: true }],
    muscles: ["delts", "chest", "triceps"],
    setup: ["One end of a bar in a landmine holder or a corner. Hold the other end at your shoulder.", "Feet staggered, lean slightly toward the bar. Do all reps, then switch."],
    mistakes: ["Twisting or leaning to the side — keep your hips square", "Arching your back — ribs down", "Elbow flaring out — keep it under the bar"],
    breathe: "Out as you press, in as you lower.",
  },

  // ── Back and arms ───────────────────────────────────────────────────────
  {
    key: "band-pulldown",
    name: "Band pulldown",
    aliases: ["band pulldown", "band pulldowns", "resistance band pulldown", "band lat pulldown", "kneeling band pulldown"],
    view: "angle",
    keys: [0, 1].map((e) => ({ hip: [0, 0.5, 0] as V, chest: [0, 0.99, 0] as V, hand: NA, arm: e ? L([0.5, -0.85, -0.05], [0, 1, 0.15]) : L([0.25, 1, 0.12], [0.05, 1, 0.08]), foot: NA, leg: L([0, -1, 0], [0, 0, -1]), toe: [0, 0, -1] as V })),
    tempo: rep({ go: "Pull your elbows down to your sides.", top: "Squeeze your back. Chest up.", back: "Let the band pull your arms up slowly for 2 seconds.", start: "Arms long overhead, a little tension already." }, ["PULL", "SQUEEZE", "RETURN", "START"]),
    kit: [mat(-0.2), { k: "cable", from: [0, 2.15, 0.12], to: "hands" }],
    muscles: ["lats", "biceps"],
    setup: ["Fix the band high up (top of a closed door). Check it's secure.", "Kneel under it, an end in each hand, arms long."],
    mistakes: ["Leaning back to pull — stay tall", "Shoulders up at your ears — pull them down first", "Letting it snap back up — control it"],
    breathe: "Out as you pull, in as you return.",
  },
  {
    key: "concentration-curl",
    name: "Concentration curl",
    aliases: ["concentration curl", "concentration curls", "seated concentration curl"],
    view: "front",
    oneSided: true,
    keys: [0, 1].map((e) => ({ hip: [0, 0.56, -0.02] as V, chest: [0.05, 0.92, 0.3] as V, hand: [NA, [-0.27, 0.62, 0.36]] as [V, V], arm: [L([0.2, -1, 0.02], e ? [-0.4, 0.75, 0.5] : [-0.2, -1, 0.1]), null] as [Limb, null], elbow: [-1, -0.3, 0] as V, foot: [0.38, 0.08, 0.34] as V, toe: [0.5, 0, 1] as V, knee: [0.7, 0, 1] as V })),
    tempo: rep({ go: "Curl the weight up. Only your forearm moves.", top: "Squeeze hard at the top.", back: "Lower slowly for 2 seconds.", start: "Arm long, elbow against the inside of your thigh." }, ["CURL", "SQUEEZE", "LOWER", "START"]),
    db: "lat",
    dbHands: "right",
    kit: seat(),
    muscles: ["biceps"],
    setup: ["Sit with your knees wide and lean forward.", "Back of your upper arm against the inside of your thigh. Do all reps, then switch."],
    mistakes: ["Swinging your body — stay still, lighter weight", "Elbow coming off your thigh", "Half reps — let your arm go almost straight"],
    breathe: "Out as you curl, in as you lower.",
  },
  {
    key: "prone-y-raise",
    name: "Prone Y-raise",
    aliases: ["prone y-raise", "prone y raise", "y raise", "y raises", "y-raise", "superman y raise"],
    view: "angle",
    keys: [0, 1].map((e) => ({ hip: [0, 0.12, -0.25] as V, chest: [0, e ? 0.16 : 0.13, 0.238] as V, head: [0, e ? 0.18 : 0.14, 0.48] as V, hand: NA, arm: e ? L([0.55, 0.32, 1]) : L([0.55, -0.08, 1]), foot: NA, leg: L([0.05, -0.03, -1]), toe: [0, 0, -1] as V })),
    tempo: rep({ go: "Lift your straight arms, thumbs up, by squeezing your shoulder blades.", top: "Hold for a second. Head stays down.", back: "Lower slowly for 2 seconds.", start: "Face down, arms in a Y overhead." }, ["LIFT", "HOLD", "LOWER", "START"], [1000, 900, 2000, 500]),
    kit: [mat(0.05)],
    muscles: ["upperback", "delts"],
    setup: ["Lie face down, arms overhead in a Y shape, thumbs pointing up.", "Forehead just off the floor, look down. No weight needed."],
    mistakes: ["Lifting your head — keep looking at the floor", "Shrugging up to your ears — shoulders away from your ears", "Arching your lower back — only your arms and upper back lift"],
    breathe: "Out as you lift, in as you lower.",
  },

  // ── Core ────────────────────────────────────────────────────────────────
  {
    key: "mountain-climber",
    name: "Mountain climber",
    aliases: ["mountain climber", "mountain climbers"],
    view: "side",
    timed: true,
    keys: (() => {
      // hips level with the shoulders the whole time
      const body = { hip: [0, 0.5, -0.456] as V, chest: [0, 0.56, 0.03] as V, foot: NA };
      const back: Limb = L([0, -0.35, -0.8]);
      const tuck: Limb = L([0, -0.35, 1], [0, -0.35, -1]);
      const k: Key = { ...body, hand: [0.22, 0.05, 0.03], elbow: [0.5, 0, -1], leg: LL(tuck, back), toe: [0, -1, 0.35] };
      // passing: knees fold right up so the feet clear the floor
      const pass: Key = { ...k, leg: L([0, -0.98, 0.1], [0, 0.2, -1]) };
      return [k, pass, flip(k)];
    })(),
    tempo: three(alternate("SWITCH", "SWITCH", "Drive one knee toward your chest as the other leg goes back.", "And the other. Hips stay low, shoulders over your hands.", 480)),
    kit: [mat(-0.5)],
    muscles: ["core", "quads", "delts"],
    setup: ["Start at the top of a push-up, hands under your shoulders.", "Go slow first. Speed up only while your hips stay still."],
    mistakes: ["Hips bouncing up — keep them level", "Shoulders drifting back — keep them over your hands", "Holding your breath — short, quick breaths"],
    breathe: "Quick, steady breaths.",
  },
  {
    key: "ab-wheel",
    name: "Ab wheel rollout",
    aliases: ["ab wheel rollout", "ab wheel", "ab wheel rollouts", "ab roller", "rollout", "ab rollout", "barbell rollout"],
    view: "side",
    keys: [
      { th: 0, hz: 0.2, cy: 0.63 },
      { th: 32, hz: 0.71, cy: 0.5 },
      { th: 58, hz: 0.96, cy: 0.345 },
    ].map(({ th, hz, cy }) => {
      const a = (th * Math.PI) / 180;
      const knee: V = [0.09, 0.06, -0.35];
      const hip: V = [0, knee[1] + 0.44 * Math.cos(a), knee[2] + 0.44 * Math.sin(a)];
      const dy = cy - hip[1];
      return { hip, chest: [0, cy, hip[2] + Math.sqrt(0.49 * 0.49 - dy * dy)] as V, arch: 0.02, hand: [0.1, 0.1, hz] as V, elbow: [0.6, 0, -1] as V, foot: NA, leg: L([0, knee[1] - hip[1], knee[2] - hip[2]], [0, 0, -1]), toe: [0, 0, -1] as V };
    }),
    tempo: three(down("Roll forward slowly for 2–3 seconds. Hips and body move together.", "As far as you can with a flat back. Short is fine.", "Pull the wheel back with your stomach and lats.", "Kneeling, wheel under your shoulders.", ["ROLL OUT", "REACH", "PULL BACK", "START"], [2500, 300, 1700, 600])),
    kit: [mat(0.1), { k: "bar", between: "hands", len: 0.46, plates: 0.1 }],
    muscles: ["core", "lats"],
    setup: ["Kneel on something soft, hands on the wheel (or a light barbell) under your shoulders.", "Tuck your hips under and squeeze your stomach before you move."],
    mistakes: ["Lower back sagging — don't roll as far", "Bending at the hips — hips move forward with you", "Going too far too soon — short rollouts first"],
    breathe: "In as you roll out, out as you pull back.",
  },
  {
    key: "bicycle-crunch",
    name: "Bicycle crunch",
    aliases: ["bicycle crunch", "bicycle crunches", "bicycles", "bicycle kicks"],
    view: "angle",
    keys: (() => {
      const k: Key = floorLie({ chest: [0, 0.31, -0.4], arch: 0.05, twist: 26, arm: undefined, grip: [0.12, 0.23, -0.03], elbow: [1, 0.2, 0.2], leg: LL(L([0, 0.95, -0.15], [0, 0.05, 1]), L([0, 0.32, 1])), toe: undefined });
      return [k, flip(k)];
    })(),
    tempo: alternate("SWITCH", "SWITCH", "Turn your chest toward the bent knee while the other leg goes long.", "Slowly switch sides. Lower back stays down.", 1300),
    kit: [mat()],
    muscles: ["core"],
    setup: ["Lie on your back, fingertips lightly behind your ears, shoulder blades off the floor.", "Knees up, shins level with the floor."],
    mistakes: ["Pulling on your neck — hands only rest there", "Racing through it — slow is harder and better", "Only moving your elbows — turn your chest"],
    breathe: "Out on each turn.",
  },
  {
    key: "hollow-hold",
    name: "Hollow hold",
    aliases: ["hollow hold", "hollow body hold", "hollow body", "hollow holds"],
    view: "side",
    timed: true,
    keys: [floorLie({ leg: L([0, 0.02, 1]), arm: L([0.12, 0.05, -1]), toe: undefined }), floorLie({ chest: [0, 0.24, -0.425], arch: 0.045, leg: L([0, 0.3, 1]), arm: L([0.12, 0.42, -1]), toe: undefined })],
    tempo: hold({ into: "Press your lower back into the floor, then lift your shoulders and legs.", hold: "Hold. Lower back stays glued to the floor.", out: "Lower gently.", rest: "Rest." }),
    kit: [mat()],
    muscles: ["core"],
    setup: ["Lie on your back, arms overhead, legs straight.", "Too hard? Bend your knees or bring your arms to your sides."],
    mistakes: ["Lower back lifting off the floor — raise your legs higher", "Chin poking up — look at your knees", "Holding your breath — small breaths"],
    breathe: "Small, steady breaths.",
  },
  {
    key: "flutter-kicks",
    name: "Flutter kicks",
    aliases: ["flutter kicks", "flutter kick", "scissor kicks", "scissor kick"],
    view: "side",
    timed: true,
    keys: (() => {
      const k: Key = floorLie({ chest: [0, 0.2, -0.433], arch: 0.03, leg: LL(L([0, 0.42, 1]), L([0, 0.13, 1])), toe: undefined });
      return [k, flip(k)];
    })(),
    tempo: alternate("KICK", "KICK", "Small kicks from your hips, legs long.", "Keep switching. Lower back stays pressed down.", 420),
    kit: [mat()],
    muscles: ["core"],
    setup: ["Lie on your back, legs straight and just off the floor, arms by your sides.", "Press your lower back into the floor. Legs higher makes it easier."],
    mistakes: ["Lower back lifting — raise your legs a bit", "Kicking from your knees — move from your hips", "Big swings — keep the kicks small"],
    breathe: "Steady breaths. Don't hold it.",
  },

  // ── Conditioning ────────────────────────────────────────────────────────
  {
    key: "burpee",
    name: "Burpee",
    aliases: ["burpee", "burpees"],
    view: "side",
    keys: [
      { hip: [0, 0.4146, -0.419], chest: [0, 0.56, 0.049], hand: HANDS, elbow: [0.5, 0, -1], foot: [0.12, 0.15, -1.24], toe: [0, -1, 0.35] },
      { hip: [0, 0.6, -0.42], chest: [0, 0.6, 0.07], hand: HANDS, elbow: [0.5, 0, -1], foot: [0.13, 0.2, -0.78], toe: [0.05, -0.8, 0.6], knee: [0.3, 1, 0.3] },
      { hip: [0, 0.47, -0.42], chest: [0, 0.57, 0.06], hand: HANDS, elbow: [0.5, 0, -1], foot: [0.14, 0.13, -0.3], toe: [0.1, -0.4, 1], knee: [0.5, 1, 0.3] },
      { hip: [0, 0.87, -0.34], chest: [0, 1.345, -0.22], hand: [0.24, 1.02, -0.12], elbow: [0.4, 0, -1], foot: [0.13, 0.08, -0.28], toe: [0, 0, 1] },
      { hip: [0, 1.1, -0.28], chest: [0, 1.59, -0.28], hand: [0.22, 2.07, -0.24], elbow: [1, 0, 0.3], foot: [0.13, 0.24, -0.28], toe: [0, -1, 0.7] },
    ],
    tempo: [
      { label: "HANDS DOWN", to: 2, ms: 800, cue: "Squat down and put your hands on the floor." },
      { label: "FEET BACK", to: 0, ms: 600, cue: "Jump or step your feet back to a plank. Body straight." },
      { label: "FEET IN", to: 2, ms: 600, cue: "Jump or step your feet back in." },
      { label: "JUMP", to: 4, ms: 750, cue: "Stand up and jump, arms overhead." },
      { label: "LAND", to: 3, ms: 500, cue: "Land softly, knees bending." },
    ],
    kit: [mat(-0.5)],
    muscles: ["quads", "chest", "core"],
    setup: ["Stand with your feet hip-width and some space around you.", "Easier: step your feet back and in, and skip the jump."],
    mistakes: ["Hips sagging in the plank — squeeze your stomach", "Landing with stiff legs — land softly", "Going so fast it gets sloppy — steady pace"],
    breathe: "Breathe out as you jump. Never hold your breath.",
  },
  {
    key: "jumping-jacks",
    name: "Jumping jacks",
    aliases: ["jumping jacks", "jumping jack", "star jumps", "star jump"],
    view: "front",
    timed: true,
    keys: [
      stand({ arm: L([0.12, -1, 0.02], [0.05, -1, 0.05]), foot: [0.08, 0.08, 0], toe: [0.1, 0, 1] }),
      stand({ hip: [0, 0.97, 0], chest: [0, 1.46, 0], arm: L([1, 0.05, 0.02], [0.95, 0.2, 0.05]), foot: [0.23, 0.15, 0], toe: [0.15, -0.5, 1] }),
      stand({ hip: [0, 0.865, 0], chest: [0, 1.355, 0], arm: L([0.4, 1, 0], [0.15, 1, 0]), foot: [0.38, 0.08, 0], toe: [0.3, 0, 1], knee: [0.3, 0, 1] }),
    ],
    tempo: three(alternate("OUT", "IN", "Jump your feet out as your arms go overhead.", "Jump back in, arms down. Land softly.", 520)),
    muscles: ["calves", "delts"],
    setup: ["Stand tall, feet together, arms at your sides.", "Easier: step out one foot at a time, no jump."],
    mistakes: ["Landing on stiff legs — soft knees", "Flat, loud landings — stay on the balls of your feet", "Half arms — go all the way up"],
    breathe: "Steady rhythm, breathe normally.",
  },
  {
    key: "high-knees",
    name: "High knees",
    aliases: ["high knees", "high knee", "running in place", "high knee run"],
    view: "side",
    timed: true,
    keys: (() => {
      const up: Key = stand({ arm: LL(L([0.15, -0.85, -0.55], [-0.1, 0.25, 1]), L([0.05, -0.85, 0.55], [-0.15, 0.85, 0.6])), foot: [NA, [-0.09, 0.1, 0]], leg: [L([0, 0.05, 1], [0, -1, -0.1]), null], toe: [[0, 0, 1], [0, -0.2, 1]], knee: [0, 0, 1], hip: [0, 0.955, 0], chest: [0, 1.445, 0.02] });
      const mid: Key = stand({ arm: L([0.1, -1, 0], [-0.1, 0.4, 1]), foot: NA, leg: L([0, -0.85, 0.42], [0, -1, -0.45]), toe: [0, -0.3, 1], hip: [0, 0.965, 0], chest: [0, 1.455, 0.02] });
      const other = flip({ ...up, knee: undefined });
      return [{ ...up, foot: NA, leg: LL(L([0, 0.05, 1], [0, -1, -0.1]), L([0, -1, 0.02], [0, -1, -0.02])) }, mid, { ...other, foot: NA, leg: LL(L([0, -1, 0.02], [0, -1, -0.02]), L([0, 0.05, 1], [0, -1, -0.1])) }];
    })(),
    tempo: three(alternate("SWITCH", "SWITCH", "Drive one knee up to hip height, opposite arm forward.", "Quickly switch. Light on the balls of your feet.", 380)),
    muscles: ["quads", "core", "calves"],
    setup: ["Stand tall, feet hip-width, elbows bent.", "Easier: march on the spot instead of running."],
    mistakes: ["Leaning back as your knees come up — stay tall", "Stomping — land lightly", "Knees only coming halfway — aim for hip height"],
    breathe: "Quick, steady breaths.",
  },
  {
    key: "bear-crawl",
    name: "Bear crawl",
    aliases: ["bear crawl", "bear crawls"],
    view: "side",
    timed: true,
    cyclic: true,
    keys: (() => {
      const base = { hip: [0, 0.56, -0.3] as V, chest: [0, 0.575, 0.19] as V, elbow: [0.3, 0, -1] as V, toe: [0, -0.8, 0.6] as V, knee: [0.05, 0.1, 1] as V };
      const p = (rh: number, lh: number, rf: number, lf: number, rLift: number, lLift: number): Key => ({
        ...base,
        hand: [[0.19, 0.05 + rLift, 0.2 + rh], [-0.19, 0.05 + lLift, 0.2 + lh]],
        foot: [[0.12, 0.15 + lLift, -0.62 + rf], [-0.12, 0.15 + rLift, -0.62 + lf]],
      });
      // right hand moves with left foot, then left hand with right foot
      return [p(-0.1, 0.1, 0.08, -0.08, 0, 0), p(0, 0, 0, 0, 0.07, 0), p(0.1, -0.1, -0.08, 0.08, 0, 0), p(0, 0, 0, 0, 0, 0.07), p(-0.1, 0.1, 0.08, -0.08, 0, 0)];
    })(),
    tempo: [
      { label: "STEP", to: 2, ms: 900, cue: "Move one hand and the opposite foot together, small steps." },
      { label: "STEP", to: 4, ms: 900, cue: "Now the other hand and foot. Knees stay just off the floor." },
    ],
    muscles: ["core", "delts", "quads"],
    setup: ["On hands and toes, hands under shoulders, knees bent and just off the floor.", "Back flat like a table. Crawl forward a few steps, then back."],
    mistakes: ["Hips shooting up — keep your back flat and low", "Big steps — small and slow is harder", "Hips swinging side to side — imagine a cup on your back"],
    breathe: "Breathe steadily, don't hold it.",
  },
  {
    key: "kettlebell-clean",
    name: "Kettlebell clean",
    aliases: ["kettlebell clean", "kettlebell cleans", "kb clean", "single arm kettlebell clean"],
    view: "side",
    oneSided: true,
    keys: (() => {
      const foot: V = [0.2, 0.08, 0];
      const f = { foot, toe: [0.2, 0, 1] as V, knee: [0.3, 0.6, 1] as V, hand: NA };
      const free = (z: number) => L([-0.35, -1, z], [-0.1, -1, 0.05]);
      return [
        { ...f, hip: [0, 0.77, -0.32] as V, chest: [0, 1.04, 0.09] as V, arm: [L([-0.35, -0.85, -0.3], [-0.35, -0.8, -0.4]), free(-0.1)] as [Limb, Limb] },
        { ...f, hip: [0, 0.9, -0.1] as V, chest: [0, 1.36, 0.06] as V, arm: [L([-0.1, -1, -0.05], [-0.25, -0.75, 0.6]), free(0)] as [Limb, Limb] },
        stand({ ...f, hip: [0, 0.94, 0], arm: [L([0.12, -1, 0.3], [-0.3, 1, 0.15]), free(0)] }),
      ];
    })(),
    tempo: three(rep({ go: "Snap your hips forward. Keep the bell close, elbow at your side.", top: "Bell rests softly on your forearm at your shoulder. Stand tall.", back: "Let it fall close to your body and push your hips back.", start: "Hips back, back flat, bell between your thighs." }, ["CLEAN", "RACK", "LOWER", "LOAD"], [800, 700, 1100, 400])),
    kettle: { in: "right", hang: "rack" },
    muscles: ["glutes", "hams", "upperback"],
    setup: ["Kettlebell on the floor just in front of you. Feet shoulder-width.", "Hips back, grip it with one hand, swing it back between your legs to start. Do all reps, then switch."],
    mistakes: ["Bell banging your forearm — keep it close and slide your hand around the handle", "Curling it up with your arm — the power comes from your hips", "Swinging it out in front — imagine a wall in front of you"],
    breathe: "Sharp breath out as you snap your hips, in as it falls.",
  },
  {
    key: "thruster",
    name: "Dumbbell thruster",
    aliases: ["thruster", "thrusters", "dumbbell thruster", "dumbbell thrusters", "squat to press"],
    view: "angle",
    keys: [
      stand({ hip: [0, 0.52, -0.2], chest: [0, 0.98, -0.03], foot: [0.16, 0.08, 0], toe: [0.25, 0, 1], knee: [0.45, 0, 1], arm: L([0.15, -0.6, 0.8], [0, 1, 0]) }),
      stand({ foot: [0.16, 0.08, 0], toe: [0.25, 0, 1], knee: [0.45, 0, 1], arm: L([0.2, -0.75, 0.65], [0, 1, 0]) }),
      stand({ foot: [0.16, 0.08, 0], toe: [0.25, 0, 1], knee: [0.45, 0, 1], arm: L([0.15, 1, 0.05], [0, 1, 0]) }),
    ],
    tempo: three(rep({ go: "Drive up out of the squat and press the weights overhead in one move.", top: "Arms straight, stand tall.", back: "Bring the weights to your shoulders, then sit into the squat.", start: "Bottom of the squat, chest up, heels flat." }, ["DRIVE UP", "TOP", "DOWN", "BOTTOM"], [1300, 400, 1900, 400])),
    db: "neutral",
    muscles: ["quads", "glutes", "delts"],
    setup: ["Stand with dumbbells at your shoulders, palms facing each other.", "Feet shoulder-width, toes turned out a little."],
    mistakes: ["Pressing before you're standing — legs first, then arms", "Heels lifting in the squat — sit back more", "Leaning back as you press — ribs down"],
    breathe: "In as you go down, out as you drive up.",
  },
  {
    key: "farmer-carry",
    name: "Farmer carry",
    aliases: ["farmer carry", "farmer carries", "farmers carry", "farmer's carry", "farmer walk", "farmers walk", "farmer's walk", "dumbbell carry"],
    view: "angle",
    keys: [stand({ arm: DOWN })],
    tempo: [{ label: "WALK", to: 0, ms: 1200, cue: "Walk tall with small, steady steps. Weights still at your sides." }],
    loop: (t: number) => ({ ...gait(false)(t), arm: L([0.16, -1, 0], [0.03, -1, 0.04]) }),
    loopMs: 1250,
    timed: true,
    db: "neutral",
    muscles: ["upperback", "core"],
    setup: ["Pick up two heavy weights with a flat back, like a deadlift.", "Stand tall, shoulders back and down. Clear path ahead."],
    mistakes: ["Leaning or swaying — lighter weight, stand tall", "Shoulders pulled up — keep them down", "Big steps — keep them short"],
    breathe: "Short, steady breaths.",
  },

  // ── Cardio machines ─────────────────────────────────────────────────────
  {
    key: "treadmill-walk",
    name: "Treadmill walk",
    aliases: ["treadmill walk", "treadmill", "treadmill walking", "walking treadmill", "incline treadmill walk", "treadmill incline walk"],
    view: "side",
    keys: [stand()],
    tempo: [{ label: "WALK", to: 0, ms: 1200, cue: "Stand tall, swing your arms, eyes ahead. Let go of the rails." }],
    loop: gait(false),
    loopMs: 1150,
    timed: true,
    kit: treadmill,
    muscles: ["quads", "calves"],
    setup: ["Clip on the safety key. Start slow, then raise the speed or the incline."],
    mistakes: ["Holding the rails — let go, or slow down until you can", "Looking down at your feet — eyes ahead", "Over-striding — small, quick steps"],
    breathe: "Easy breathing; you should be able to chat.",
  },
  {
    key: "treadmill-run",
    name: "Treadmill run",
    aliases: ["treadmill run", "treadmill running", "treadmill jog"],
    view: "side",
    keys: [stand()],
    tempo: [{ label: "RUN", to: 0, ms: 720, cue: "Light, quick steps. Stay near the middle of the belt." }],
    loop: gait(true),
    loopMs: 720,
    timed: true,
    kit: treadmill,
    muscles: ["quads", "hams", "calves"],
    setup: ["Clip on the safety key. Warm up with 5 minutes of walking."],
    mistakes: ["Running right up against the front — stay in the middle", "Heavy heel strikes far in front — shorter steps", "Jumping off while it's moving — slow it down first"],
    breathe: "Relaxed, steady breathing.",
  },
  {
    key: "rowing-machine",
    name: "Rowing machine",
    aliases: ["rowing machine", "rower", "rowing", "row erg", "indoor rowing", "concept 2"],
    view: "side",
    timed: true,
    keys: [
      { hip: [0, 0.47, 0.06], chest: [0, 0.91, 0.275], hand: [0.14, 0.86, 0.79], elbow: [0.5, -1, 0], foot: [0.11, 0.26, 0.5], toe: [0, 0.8, 0.6], knee: [0.1, 1, 0.3] },
      { hip: [0, 0.47, -0.32], chest: [0, 0.95, -0.22], hand: [0.14, 0.86, 0.29], elbow: [0.5, -1, 0], foot: [0.11, 0.26, 0.5], toe: [0, 0.8, 0.6], knee: [0.1, 1, 0.3] },
      { hip: [0, 0.47, -0.32], chest: [0, 0.94, -0.46], hand: [0.14, 0.76, -0.24], elbow: [0.5, -0.4, -1], foot: [0.11, 0.26, 0.5], toe: [0, 0.8, 0.6], knee: [0.1, 1, 0.3] },
    ],
    tempo: [
      { label: "LEGS", to: 1, ms: 650, cue: "Push with your legs first. Arms stay straight." },
      { label: "PULL", to: 2, ms: 450, cue: "Lean back a little, then pull the handle to your ribs." },
      { label: "ARMS & BODY", to: 1, ms: 700, cue: "Arms straight first, then lean forward." },
      { label: "SLIDE IN", to: 0, ms: 1000, cue: "Now bend your knees and slide in slowly." },
    ],
    kit: [
      { k: "box", size: [0.1, 0.07, 1.7], at: [0, 0.31, -0.05], tone: "dark" },
      { k: "box", size: [0.3, 0.42, 0.42], at: [0, 0.42, 1.05], tone: "dark" },
      { k: "follow", of: "hip", size: [0.32, 0.05, 0.24], offset: [0, -0.1, 0], tone: "pad" },
      { k: "box", size: [0.42, 0.3, 0.03], at: [0, 0.26, 0.58], rx: 35, tone: "dark" },
      { k: "cable", from: [0, 0.58, 0.9], to: "mid" },
      { k: "bar", between: "hands", len: 0.42 },
    ],
    muscles: ["quads", "upperback", "lats"],
    setup: ["Strap your feet in over the widest part. Hold the handle loosely.", "Order going back: legs, body, arms. Coming in: arms, body, legs."],
    mistakes: ["Pulling with your arms first — legs push first", "Bending your knees before the handle passes them", "Rounding your back at the front — sit tall"],
    breathe: "Out as you drive back, in as you slide in.",
  },
  {
    key: "cycling",
    name: "Cycling",
    aliases: ["cycling", "stationary bike", "exercise bike", "spin bike", "bike", "indoor cycling", "stationary cycling"],
    view: "side",
    timed: true,
    keys: [stand()],
    tempo: [{ label: "PEDAL", to: 0, ms: 800, cue: "Smooth circles. Knees in line with your feet." }],
    loop: (t: number): Key => {
      const a = t * Math.PI * 2;
      const pedal = (ph: number, x: number): V => [x, 0.41 + 0.17 * Math.cos(a + ph), 0.2 + 0.17 * Math.sin(a + ph)];
      return { hip: [0, 1.02, -0.14], chest: [0, 1.4, 0.17], hand: [0.2, 1.12, 0.58], elbow: [0.5, -1, 0], foot: [pedal(0, 0.1), pedal(Math.PI, -0.1)], toe: [0, -0.15, 1], knee: [0, 0.4, 1] };
    },
    loopMs: 850,
    kit: [
      { k: "box", size: [0.2, 0.06, 0.26], at: [0, 0.9, -0.16], tone: "pad" },
      { k: "box", size: [0.05, 0.62, 0.05], at: [0, 0.6, -0.08], rx: 12, tone: "dark" },
      { k: "box", size: [0.05, 0.05, 0.9], at: [0, 0.32, 0.25], tone: "dark" },
      { k: "box", size: [0.05, 0.85, 0.05], at: [0, 0.7, 0.62], tone: "dark" },
      { k: "box", size: [0.46, 0.04, 0.04], at: [0, 1.1, 0.6], tone: "dark" },
      { k: "box", size: [0.4, 0.05, 0.06], at: [0, 0.025, -0.35], tone: "dark" },
      { k: "box", size: [0.4, 0.05, 0.06], at: [0, 0.025, 0.7], tone: "dark" },
      { k: "box", size: [0.05, 0.3, 0.05], at: [0, 0.17, -0.2], tone: "dark" },
      { k: "box", size: [0.05, 0.3, 0.05], at: [0, 0.17, 0.66], tone: "dark" },
    ],
    muscles: ["quads", "hams", "calves"],
    setup: ["Set the seat so your knee is slightly bent when the pedal is at the bottom.", "Back long, light hands on the bars."],
    mistakes: ["Seat too low — raise it until your knee is only slightly bent", "Rocking your hips — lower the seat a little", "Gripping the bars hard — relax your shoulders"],
    breathe: "Steady. Easy pace means you can still talk.",
  },

  // ── Mobility ────────────────────────────────────────────────────────────
  {
    key: "worlds-greatest-stretch",
    name: "World's greatest stretch",
    aliases: ["world's greatest stretch", "worlds greatest stretch", "world’s greatest stretch", "lunge with rotation", "spiderman lunge with rotation"],
    view: "front",
    oneSided: true,
    timed: true,
    keys: [0, 1].map((e) => ({ hip: [0, 0.43, -0.05] as V, chest: (e ? [-0.02, 0.68, 0.371] : [-0.02, 0.57, 0.419]) as V, twist: e ? 62 : 0, hand: [NA, [-0.16, 0.05, 0.44]] as [V, V], arm: [e ? L([0.45, 1, 0], [0.1, 1, 0]) : L([-0.12, -1, 0.05], [-0.4, -0.7, 0.4]), null] as [Limb, null], elbow: [-0.6, 0, -1] as V, foot: [[0.24, 0.08, 0.42], [-0.12, 0.15, -0.88]] as [V, V], toe: [[0, 0, 1], [0, -1, 0.4]] as [V, V], knee: [[0.15, 1, 0.1], [0, 0, 1]] as [V, V] })),
    tempo: hold({ into: "Turn your chest toward your front leg and reach that arm to the ceiling.", hold: "Hold and look at your top hand. Back leg stays long.", out: "Bring your hand back down inside your foot.", rest: "Reset, then again. Switch sides after your reps." }, 2500),
    kit: [mat(-0.2)],
    muscles: ["upperback", "quads", "hams"],
    setup: ["Take a big step forward into a long lunge, hands on the floor inside your front foot.", "Back leg straight. Drop the back knee to make it easier."],
    mistakes: ["Turning only your arm — turn your chest", "Front heel lifting — bring the foot forward a little", "Holding your breath — breathe out as you turn"],
    breathe: "Out as you open up, in as you come down.",
  },
  {
    key: "thoracic-rotation",
    name: "Thoracic rotation",
    aliases: ["thoracic rotation", "t-spine rotation", "quadruped thoracic rotation", "thoracic spine rotation"],
    view: "front",
    oneSided: true,
    keys: [
      { chest: [0, 0.615, 0.2] as V, twist: -4, hand: [0.1, 0.74, 0.37], elbow: [0.7, 0.1, 1] },
      { chest: [0, 0.7, 0.185] as V, twist: 48, hand: [0.1, 0.86, 0.32], elbow: [1, 0.2, -0.2] },
    ].map((k) => ({ hip: [0, 0.52, -0.27] as V, chest: k.chest, twist: k.twist, hand: [k.hand, [-0.15, 0.075, 0.2]] as [V, V], elbow: [k.elbow, [-0.4, 0, -1]] as [V, V], foot: NA, leg: L([0, -1, 0], [0, 0, -1]), toe: [0, 0, -1] as V })),
    tempo: rep({ go: "Turn your elbow up toward the ceiling. Follow it with your eyes.", top: "Pause. Hips haven't moved.", back: "Turn back down slowly, elbow toward the opposite arm.", start: "Elbow pointing down, breathe in." }, ["OPEN", "PAUSE", "CLOSE", "START"], [1500, 900, 1700, 500]),
    kit: [mat(-0.2)],
    muscles: ["upperback"],
    setup: ["On hands and knees, one hand lightly behind your head.", "Hips over your knees. Do all reps, then switch."],
    mistakes: ["Hips swaying to the side — keep them over your knees", "Moving only your elbow — turn your upper back", "Pulling on your neck — the hand only rests there"],
    breathe: "Out as you open, in as you close.",
  },
];
