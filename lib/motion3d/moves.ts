// 3D exercise demos (v3.22, stage 1: the moves in the current programs).
// Metres, y up, the figure faces +z, its right is +x. Each move: 2–3 key
// poses, a one-rep tempo with a plain cue per phase, the kit, the muscles to
// light up, and the how-to text. Checked frame by frame on test sheets.

import type { Kit, Key, Move3D, Phase, V } from "./solve";

// ---------------------------------------------------------------- reference poses
const HIP: V = [0, 0.93, 0];
const CHEST: V = [0, 1.42, -0.01];
const FOOT: V = [0.12, 0.08, 0];
const ARMS_DOWN: V = [0.21, 0.76, 0.03];

const S_HIP: V = [0, 0.56, -0.02]; // seated on a 45 cm bench
const S_CHEST: V = [0, 1.05, -0.07];
const S_FOOT: V = [0.17, 0.08, 0.44];

const stand = (o: Partial<Key> = {}): Key => ({ hip: HIP, chest: CHEST, hand: ARMS_DOWN, foot: FOOT, ...o });
const seated = (o: Partial<Key> = {}): Key => ({ hip: S_HIP, chest: S_CHEST, hand: [0.22, 0.6, 0.05], foot: S_FOOT, ...o });

// ---------------------------------------------------------------- kit
const seat = (z = 0, y = 0.45): Kit[] => [
  { k: "box", size: [0.42, 0.07, 0.44], at: [0, y, z], tone: "pad" },
  { k: "box", size: [0.08, y - 0.04, 0.08], at: [0, (y - 0.04) / 2, z], tone: "dark" },
];
const backPad = (z = -0.27, tilt = 0, h = 0.8, y = 0.92): Kit => ({ k: "box", size: [0.4, h, 0.07], at: [0, y, z], rx: tilt, tone: "pad" });

// ---------------------------------------------------------------- tempo
type Cues = { go: string; top: string; back: string; start: string };
function rep(c: Cues, labels: [string, string, string, string] = ["UP", "TOP", "DOWN", "START"], ms: [number, number, number, number] = [1000, 500, 2000, 600]): Phase[] {
  return [
    { label: labels[0], to: 1, ms: ms[0], cue: c.go },
    { label: labels[1], to: 1, ms: ms[1], cue: c.top },
    { label: labels[2], to: 0, ms: ms[2], cue: c.back },
    { label: labels[3], to: 0, ms: ms[3], cue: c.start },
  ];
}
function hold(c: { into: string; hold: string; out: string; rest: string }, holdMs = 6000): Phase[] {
  return [
    { label: "INTO IT", to: 1, ms: 1400, cue: c.into },
    { label: "HOLD", to: 1, ms: holdMs, cue: c.hold },
    { label: "EASE OUT", to: 0, ms: 1400, cue: c.out },
    { label: "RELAX", to: 0, ms: 1200, cue: c.rest },
  ];
}

// ---------------------------------------------------------------- walking / running
function gait(run: boolean) {
  return (t: number): Key => {
    const a = t * Math.PI * 2;
    const stride = run ? 0.42 : 0.3;
    const lift = run ? 0.22 : 0.08;
    const lean = run ? 0.1 : 0.02;
    const bob = run ? 0.03 * Math.abs(Math.sin(a * 2)) : 0.015 * Math.cos(a * 2);
    const hip: V = [0, (run ? 0.9 : 0.92) + bob, 0];
    const chest: V = [0, hip[1] + 0.48, lean];
    const leg = (ph: number): V => {
      const s = Math.sin(a + ph);
      const swing = Math.cos(a + ph) > 0; // moving forward = foot off the ground
      const y = 0.08 + (swing ? lift * Math.max(0, Math.cos(a + ph)) * (run ? 1 : 0.7) : 0);
      return [0.11, y, stride * s];
    };
    const arm = (ph: number): V => {
      const s = Math.sin(a + ph);
      return run ? [0.2, 1.1 + 0.05 * s, 0.12 + 0.16 * s] : [0.21, 0.8, 0.04 + 0.17 * s];
    };
    const fR = leg(0);
    const fL = leg(Math.PI);
    const hR = arm(Math.PI);
    const hL = arm(0);
    return {
      hip,
      chest,
      foot: [fR, [-fL[0], fL[1], fL[2]]],
      hand: [hR, [-hL[0], hL[1], hL[2]]],
      elbow: run ? [0.2, -1, -1] : [0.1, -1, -0.5],
      knee: [0, 0, 1],
    };
  };
}

export const MOVES_3D: Move3D[] = [
  // ── Shoulders ───────────────────────────────────────────────────────────
  {
    key: "seated-db-shoulder-press",
    name: "Seated dumbbell shoulder press",
    aliases: ["seated dumbbell shoulder press", "dumbbell shoulder press", "seated db press", "db shoulder press", "seated overhead press", "dumbbell overhead press", "seated dumbbell press"],
    view: "angle",
    keys: [
      seated({ hand: [0.4, 1.19, 0.04], elbow: [0.6, -1, 0.3] }),
      seated({ hand: [0.12, 1.57, 0.0], elbow: [1, 0, 0.1] }),
    ],
    tempo: rep({
      go: "Breathe out and press straight up. The weights come a little closer together over your head.",
      top: "Arms almost straight — don't lock the elbows. Ribs down, back stays on the pad.",
      back: "Lower slowly for 2 seconds, breathing in. Elbows go out and a little forward.",
      start: "Weights at ear height, palms forward, elbows just below your shoulders.",
    }, ["PRESS", "TOP", "LOWER", "START"]),
    db: "lat",
    kit: [...seat(), backPad(-0.25, 0, 0.85, 0.9)],
    muscles: ["delts", "triceps"],
    setup: [
      "Set the bench upright (or one notch back). Sit with your back flat on the pad, feet flat and a bit wider than your hips.",
      "Rest the dumbbells on your thighs, then kick them up one at a time to your shoulders.",
      "Start with the weights at ear height, palms facing forward, elbows slightly in front of your body.",
    ],
    mistakes: ["Back arching off the pad — brace your stomach and lighten the weight", "Elbows flaring straight out to the sides — bring them a little forward", "Weights crashing together at the top — stop a fist apart"],
    breathe: "Out as you press up, in as you lower.",
  },
  {
    key: "cable-lateral-raise",
    oneSided: true,
    name: "Cable lateral raise",
    aliases: ["cable lateral raise", "single arm cable lateral raise", "single-arm cable lateral raise", "cable side raise"],
    view: "front",
    keys: [
      stand({ hand: [[0.1, 0.82, 0.12], [-0.38, 1.12, 0.05]], elbow: [[0.6, -1, -0.2], [-0.2, -1, 0]] }),
      stand({ hand: [[0.66, 1.3, 0.08], [-0.38, 1.12, 0.05]], elbow: [[0.3, -1, -0.3], [-0.2, -1, 0]] }),
    ],
    tempo: rep({
      go: "Lead with your elbow and raise your arm out to the side, slight bend in the elbow.",
      top: "Stop at shoulder height. Shoulder stays down, away from your ear.",
      back: "Lower slowly for 2 seconds, keeping tension on the cable.",
      start: "Handle in front of your hips, standing side-on to the machine.",
    }, ["RAISE", "TOP", "LOWER", "START"]),
    kit: [{ k: "cable", from: [-0.42, 0.12, 0.1], to: "right", tower: true }],
    muscles: ["delts"],
    setup: [
      "Set the pulley at the bottom. Stand side-on to the machine and take the handle with the hand furthest from it.",
      "Hold the machine with your other hand. Feet hip-width, slight bend in the knees.",
      "Start with the handle in front of your hips and a soft bend in your elbow.",
    ],
    mistakes: ["Swinging your body to lift — lighter weight, slower", "Shrugging up to your ears — keep the shoulder down", "Going above shoulder height — stop at the shoulder"],
    breathe: "Out as you raise, in as you lower.",
  },
  {
    key: "cable-face-pull",
    name: "Cable face pull",
    aliases: ["cable face pull", "face pull", "rope face pull", "face pulls"],
    view: "angle",
    keys: [
      stand({ hand: [0.08, 1.5, 0.56], elbow: [1, -0.2, 0] }),
      stand({ hand: [0.27, 1.56, -0.02], elbow: [1, 0.3, -0.5] }),
    ],
    tempo: rep({
      go: "Pull the rope toward your face, splitting the ends apart. Elbows high.",
      top: "Hands beside your ears, squeeze your shoulder blades together.",
      back: "Let the arms go forward slowly for 2 seconds.",
      start: "Arms straight toward the machine, rope at face height.",
    }, ["PULL", "SQUEEZE", "RETURN", "START"]),
    kit: [{ k: "cable", from: [0, 1.6, 0.95], to: "mid", tower: true }, { k: "rope", at: "hands" }],
    muscles: ["delts", "upperback"],
    setup: [
      "Set the pulley at face height with the rope. Hold the ends with thumbs pointing back toward you.",
      "Step back until your arms are straight and there's tension. Feet hip-width, stand tall.",
    ],
    mistakes: ["Leaning back to pull — step closer and stand tall", "Elbows dropping down — keep them at shoulder height", "Pulling to your chest — aim for your forehead"],
    breathe: "Out as you pull, in as you return.",
  },

  // ── Chest ───────────────────────────────────────────────────────────────
  {
    key: "machine-chest-press",
    name: "Machine chest press",
    aliases: ["machine chest press", "chest press machine", "seated chest press", "chest press"],
    view: "angle",
    keys: [
      seated({ hand: [0.26, 1.0, 0.14], elbow: [1, -0.5, -0.4] }),
      seated({ hand: [0.21, 1.02, 0.58], elbow: [1, -0.6, 0] }),
    ],
    tempo: rep({
      go: "Breathe out and push the handles forward until your arms are almost straight.",
      top: "Don't lock your elbows. Shoulders stay back against the pad.",
      back: "Let the handles come back slowly for 2 seconds.",
      start: "Handles beside your chest, elbows a little below your shoulders.",
    }, ["PUSH", "SQUEEZE", "RETURN", "START"]),
    kit: [...seat(), backPad(-0.25, 0, 0.85, 0.9), { k: "box", size: [0.05, 0.9, 0.05], at: [0.5, 0.75, 0.3], tone: "dark" }, { k: "box", size: [0.05, 0.9, 0.05], at: [-0.5, 0.75, 0.3], tone: "dark" }, { k: "follow", of: "hands", size: [0.6, 0.03, 0.03], tone: "dark" }],
    muscles: ["chest", "triceps", "delts"],
    setup: [
      "Set the seat so the handles line up with the middle of your chest.",
      "Sit with your back and head on the pad, feet flat.",
      "Grip the handles; elbows a little lower than your shoulders.",
    ],
    mistakes: ["Shoulders rolling forward off the pad — keep them pinned back", "Elbows flared up at shoulder height — lower them a little", "Letting the stack slam — control the way back"],
    breathe: "Out as you push, in as you return.",
  },
  {
    key: "incline-db-press",
    name: "Incline dumbbell press",
    aliases: ["incline dumbbell press", "incline db press", "incline dumbbell bench press", "incline press"],
    view: "side",
    keys: [
      { hip: [0, 0.6, -0.08], chest: [0, 0.86, -0.5], hand: [0.29, 0.98, -0.36], foot: [0.2, 0.08, 0.42], elbow: [0.8, -1, 0] },
      { hip: [0, 0.6, -0.08], chest: [0, 0.86, -0.5], hand: [0.12, 1.38, -0.32], foot: [0.2, 0.08, 0.42], elbow: [1, 0, 0] },
    ],
    tempo: rep({
      go: "Breathe out and press up over your upper chest, weights coming a little closer.",
      top: "Arms almost straight, weights over your shoulders.",
      back: "Lower slowly for 2 seconds to the sides of your upper chest.",
      start: "Weights at chest level, elbows about 45° from your body.",
    }, ["PRESS", "TOP", "LOWER", "START"]),
    db: "lat",
    kit: [...seat(0, 0.45), { k: "box", size: [0.38, 0.07, 0.72], at: [0, 0.63, -0.38], rx: 32, tone: "pad" }],
    muscles: ["chest", "delts", "triceps"],
    setup: [
      "Set the bench to about 30°. Sit with the dumbbells on your thighs.",
      "Lie back and bring the weights to your chest as you go. Feet flat on the floor.",
      "Start with the weights beside your upper chest, palms facing your feet.",
      "To finish, bring the weights to your chest, then rock up to sitting with them on your thighs. Don't drop them out to the sides.",
    ],
    mistakes: ["Bench too steep (it turns into a shoulder press) — about 30°", "Elbows straight out to the sides — angle them down a little", "Bouncing at the bottom — pause, then press"],
    breathe: "Out as you press, in as you lower.",
    lookAt: [0, 0.8, -0.2],
  },
  {
    key: "pec-deck",
    name: "Pec deck / cable fly",
    aliases: ["pec deck", "pec deck / cable fly", "cable fly", "machine fly", "pec deck fly", "cable chest fly", "cable crossover"],
    view: "angle",
    keys: [
      seated({ hand: [0.58, 1.12, -0.02], elbow: [0.6, -0.6, -0.6] }),
      seated({ hand: [0.09, 1.12, 0.42], elbow: [0.9, -0.6, -0.2] }),
    ],
    tempo: rep({
      go: "Bring your arms together in front of your chest, like hugging a tree.",
      top: "Hands meet in front of your chest. Squeeze your chest for a second.",
      back: "Open your arms slowly for 2 seconds until you feel a stretch.",
      start: "Arms open wide at chest height, soft bend in the elbows.",
    }, ["SQUEEZE", "HOLD", "OPEN", "START"]),
    kit: [...seat(), backPad(-0.25, 0, 0.85, 0.9), { k: "follow", of: "hands", size: [0.04, 0.24, 0.04], offset: [0, -0.02, 0], tone: "dark" }],
    muscles: ["chest", "delts"],
    setup: [
      "Set the seat so the handles are at chest height. Sit with your back on the pad.",
      "Take the handles with a soft bend in your elbows — keep that bend the whole set.",
      "(Cables: pulleys at chest height, step forward into a split stance, same soft-elbow hug.)",
    ],
    mistakes: ["Straightening and bending the elbows (pressing) — keep the bend fixed", "Shoulders lifting — keep them down and back", "Going too far back on the stretch — only to a comfortable stretch"],
    breathe: "Out as you squeeze in, in as you open.",
  },

  // ── Back ────────────────────────────────────────────────────────────────
  {
    key: "chest-supported-db-row",
    name: "Chest-supported dumbbell row",
    aliases: ["chest-supported dumbbell row", "chest supported dumbbell row", "incline dumbbell row", "chest supported row", "seal row", "incline bench row"],
    view: "side",
    keys: [
      { hip: [0, 0.74, -0.44], chest: [0, 1.06, -0.06], hand: [0.22, 0.48, 0.0], foot: [0.16, 0.08, -0.82], elbow: [0.3, 0, -1], knee: [0, -0.3, 1] },
      { hip: [0, 0.74, -0.44], chest: [0, 1.06, -0.06], hand: [0.22, 0.83, -0.22], foot: [0.16, 0.08, -0.82], elbow: [0.3, 0, -1], knee: [0, -0.3, 1] },
    ],
    tempo: rep({
      go: "Pull the weights up toward your hips, elbows going back past your body.",
      top: "Squeeze your shoulder blades together for a second.",
      back: "Lower slowly for 2 seconds until your arms are straight.",
      start: "Chest on the pad, arms hanging straight down, palms facing each other.",
    }, ["PULL", "SQUEEZE", "LOWER", "START"]),
    db: "neutral",
    kit: [{ k: "box", size: [0.36, 0.07, 0.78], at: [0, 0.82, -0.25], rx: -37, tone: "pad" }, { k: "box", size: [0.08, 0.55, 0.08], at: [0, 0.27, -0.3], tone: "dark" }],
    muscles: ["lats", "upperback", "biceps"],
    setup: [
      "Set a bench to about 30–45°. Lie face down with your chest on the pad and your chin just over the top.",
      "Feet on the floor behind you. Let the dumbbells hang straight down, palms facing each other.",
    ],
    mistakes: ["Lifting your chest off the pad to swing — keep it glued down", "Shrugging up to your ears — pull with the elbows", "Cutting the stretch short — let your arms go fully straight"],
    breathe: "Out as you pull, in as you lower.",
    lookAt: [0, 0.75, -0.25],
  },
  {
    key: "lat-pulldown",
    name: "Lat pulldown",
    aliases: ["lat pulldown", "lat pull-down", "wide grip lat pulldown", "cable pulldown", "pulldown"],
    view: "angle",
    keys: [
      seated({ chest: [0, 1.05, -0.09], hand: [0.42, 1.64, 0.06], elbow: [1, 0, -0.2], foot: [0.17, 0.08, 0.38] }),
      seated({ chest: [0, 1.04, -0.12], hand: [0.42, 1.17, 0.1], elbow: [0.6, -1, -0.6], foot: [0.17, 0.08, 0.38] }),
    ],
    tempo: rep({
      go: "Pull the bar down to your upper chest, driving your elbows down toward your hips.",
      top: "Bar at your upper chest. Squeeze your back for a second.",
      back: "Let the bar go up slowly for 2 seconds until your arms are straight.",
      start: "Arms straight up, hands wider than your shoulders. Lean back just a little.",
    }, ["PULL", "SQUEEZE", "RETURN", "START"]),
    kit: [...seat(), { k: "box", size: [0.4, 0.08, 0.1], at: [0, 0.72, 0.24], tone: "pad" }, { k: "cable", from: [0, 2.3, 0.08], to: "mid", tower: false }, { k: "bar", between: "hands", len: 1.15 }],
    muscles: ["lats", "biceps"],
    setup: [
      "Set the knee pad so your thighs are snug under it. Feet flat.",
      "Stand up, take the bar with hands a bit wider than your shoulders, and sit down with it.",
      "Arms straight, chest up, lean back just slightly.",
    ],
    mistakes: ["Leaning way back to yank it down — lighter, stay almost upright", "Pulling behind your neck — always to the front", "Letting the weight jerk your arms up — control it"],
    breathe: "Out as you pull, in as you let it up.",
    lookAt: [0, 1.05, 0],
    zoom: 1.1,
  },
  {
    key: "seated-cable-row",
    name: "Seated cable row",
    aliases: ["seated cable row", "seated cable row (neutral grip)", "cable row", "low row", "seated row"],
    view: "side",
    keys: [
      { hip: [0, 0.48, -0.05], chest: [0, 0.97, 0.02], hand: [0.08, 0.82, 0.6], foot: [0.14, 0.32, 0.72], elbow: [0.5, -1, 0], knee: [0, 0.2, 1] },
      { hip: [0, 0.48, -0.05], chest: [0, 0.97, -0.04], hand: [0.12, 0.82, 0.1], foot: [0.14, 0.32, 0.72], elbow: [0.3, -0.2, -1], knee: [0, 0.2, 1] },
    ],
    tempo: rep({
      go: "Pull the handle to your upper stomach, elbows sliding back along your sides.",
      top: "Chest up, squeeze your shoulder blades together.",
      back: "Let your arms go forward slowly for 2 seconds. Body stays upright.",
      start: "Sit tall, knees soft, arms straight in front of you.",
    }, ["PULL", "SQUEEZE", "RETURN", "START"]),
    kit: [...seat(-0.02, 0.38), { k: "box", size: [0.42, 0.3, 0.05], at: [0, 0.3, 0.8], rx: -15, tone: "dark" }, { k: "cable", from: [0, 0.75, 1.25], to: "mid", tower: true }, { k: "rope", at: "hands" }],
    muscles: ["lats", "upperback", "biceps"],
    setup: [
      "Sit on the bench with your feet on the foot plates, knees slightly bent.",
      "Grab the handle and sit up tall so there's tension on the cable.",
    ],
    mistakes: ["Rocking back and forth to move the weight — stay still from the hips", "Rounding your back on the way forward — chest stays up", "Shrugging — pull with the elbows"],
    breathe: "Out as you pull, in as you return.",
    lookAt: [0, 0.75, 0.3],
  },
  {
    key: "assisted-pull-up",
    name: "Assisted pull-up",
    aliases: ["assisted pull-up", "assisted pull up", "machine assisted pull-up"],
    view: "angle",
    keys: [
      { hip: [0, 1.1, 0.02], chest: [0, 1.58, 0], hand: [0.4, 2.12, 0.02], foot: [0.11, 0.84, -0.36], elbow: [1, 0, -0.2], knee: [0, -0.4, 1] },
      { hip: [0, 1.54, 0.04], chest: [0, 2.01, -0.03], hand: [0.4, 2.12, 0.02], foot: [0.11, 1.28, -0.34], elbow: [0.5, -1, -0.5], knee: [0, -0.4, 1] },
    ],
    tempo: rep({
      go: "Pull your chest up toward the bar, elbows driving down to your sides.",
      top: "Chin over the bar. Shoulders down, away from your ears.",
      back: "Lower slowly for 2 seconds until your arms are straight.",
      start: "Hang with straight arms, knees on the pad.",
    }, ["PULL", "TOP", "LOWER", "START"]),
    kit: [{ k: "box", size: [1.3, 0.04, 0.04], at: [0, 2.12, 0.02], tone: "dark" }, { k: "follow", of: "knees", size: [0.4, 0.06, 0.3], offset: [0, -0.07, 0], tone: "pad" }],
    muscles: ["lats", "biceps", "upperback"],
    setup: [
      "Set the assist weight (more weight = more help). Step up and kneel on the pad.",
      "Grip the bar a little wider than your shoulders, palms facing away.",
    ],
    mistakes: ["Kicking or swinging — keep your body still", "Half reps — go all the way down to straight arms", "Neck craning to reach the bar — pull your chest up instead"],
    breathe: "Out as you pull, in as you lower.",
    lookAt: [0, 1.45, 0],
    zoom: 1.2,
  },

  // ── Arms ────────────────────────────────────────────────────────────────
  {
    key: "db-hammer-curl",
    name: "Dumbbell hammer curl",
    aliases: ["dumbbell hammer curl", "hammer curl", "db hammer curl", "hammer curls"],
    view: "angle",
    keys: [
      stand({ hand: [0.21, 0.78, 0.04], elbow: [0, -1, -0.6] }),
      stand({ hand: [0.2, 1.22, 0.2], elbow: [0, -1, -0.8] }),
    ],
    tempo: rep({
      go: "Curl the weights up, thumbs pointing up the whole time.",
      top: "Squeeze at the top. Elbows stay at your sides.",
      back: "Lower slowly for 2 seconds until your arms are straight.",
      start: "Stand tall, weights at your sides, palms facing in.",
    }, ["CURL", "SQUEEZE", "LOWER", "START"]),
    db: "neutral",
    muscles: ["biceps"],
    setup: ["Stand tall with a dumbbell in each hand at your sides, palms facing your legs.", "Elbows tucked in against your sides."],
    mistakes: ["Swinging your body — lighter weight", "Elbows drifting forward — keep them pinned", "Half reps — let the arms go fully straight"],
    breathe: "Out as you curl, in as you lower.",
  },
  {
    key: "incline-db-curl",
    name: "Incline dumbbell curl",
    aliases: ["incline dumbbell curl", "incline db curl", "incline curl", "seated incline curl"],
    view: "side",
    keys: [
      { hip: [0, 0.58, -0.08], chest: [0, 1.0, -0.33], hand: [0.25, 0.6, -0.3], foot: [0.18, 0.08, 0.42], elbow: [0, -1, -0.4] },
      { hip: [0, 0.58, -0.08], chest: [0, 1.0, -0.33], hand: [0.24, 1.0, -0.12], foot: [0.18, 0.08, 0.42], elbow: [0, -1, -0.6] },
    ],
    tempo: rep({
      go: "Curl up without moving your upper arms — they stay hanging back.",
      top: "Squeeze your biceps at the top.",
      back: "Lower slowly for 2 seconds to a full stretch.",
      start: "Lean back on the bench, arms hanging straight down behind your body, palms forward.",
    }, ["CURL", "SQUEEZE", "LOWER", "START"]),
    db: "lat",
    kit: [...seat(0, 0.45), { k: "box", size: [0.36, 0.07, 0.8], at: [0, 0.8, -0.32], rx: 58, tone: "pad" }],
    muscles: ["biceps"],
    setup: [
      "Set a bench to about 45–60°. Sit back with your back and head on the pad.",
      "Let your arms hang straight down, palms facing forward.",
    ],
    mistakes: ["Elbows swinging forward — upper arms stay still", "Shoulders lifting off the pad — keep your back and shoulders on the bench", "Going too heavy — this one is hard, start light"],
    breathe: "Out as you curl, in as you lower.",
    lookAt: [0, 0.75, -0.1],
  },
  {
    key: "rope-triceps-pushdown",
    name: "Rope triceps pushdown",
    aliases: ["rope triceps pushdown", "triceps pushdown", "rope pushdown", "cable pushdown", "tricep pushdown"],
    view: "side",
    keys: [
      stand({ chest: [0, 1.41, 0.06], hand: [0.08, 1.2, 0.26], elbow: [0.2, -1, -1] }),
      stand({ chest: [0, 1.41, 0.06], hand: [0.15, 0.86, 0.17], elbow: [0.2, 0, -1] }),
    ],
    tempo: rep({
      go: "Push the rope down until your arms are straight, spreading the ends apart.",
      top: "Arms straight, squeeze the backs of your arms.",
      back: "Let your hands come back up slowly for 2 seconds.",
      start: "Elbows pinned at your sides, hands at chest height.",
    }, ["PUSH", "SQUEEZE", "RETURN", "START"]),
    kit: [{ k: "cable", from: [0, 2.1, 0.42], to: "mid", tower: true }, { k: "rope", at: "hands" }],
    muscles: ["triceps"],
    setup: ["Set the pulley high with the rope. Stand close, feet hip-width, lean forward slightly.", "Elbows tucked at your sides — they don't move."],
    mistakes: ["Elbows drifting forward — pin them to your sides", "Leaning over the rope to push with your body", "Hands flying up past your chest — stop at chest height"],
    breathe: "Out as you push down, in as you return.",
  },
  {
    key: "overhead-cable-triceps",
    name: "Overhead cable triceps extension",
    aliases: ["overhead cable triceps extension", "overhead triceps extension", "cable overhead extension", "overhead rope extension"],
    view: "side",
    keys: [
      { hip: [0, 0.92, 0], chest: [0, 1.38, 0.14], hand: [0.08, 1.48, -0.1], foot: [[0.12, 0.08, 0.28], [-0.12, 0.08, -0.32]], elbow: [0.3, 1, 0.3] },
      { hip: [0, 0.92, 0], chest: [0, 1.38, 0.14], hand: [0.1, 1.78, 0.42], foot: [[0.12, 0.08, 0.28], [-0.12, 0.08, -0.32]], elbow: [0.3, 1, -0.2] },
    ],
    tempo: rep({
      go: "Straighten your arms up and forward. Only the forearms move.",
      top: "Arms straight past your head, squeeze.",
      back: "Bend your elbows slowly for 2 seconds, hands back behind your head.",
      start: "Facing away from the machine, rope behind your head, elbows pointing forward.",
    }, ["EXTEND", "SQUEEZE", "RETURN", "START"]),
    kit: [{ k: "cable", from: [0, 1.3, -0.75], to: "mid", tower: true }, { k: "rope", at: "hands" }],
    muscles: ["triceps"],
    setup: [
      "Set the pulley at about chest height with the rope. Turn your back to the machine, rope over your head.",
      "Step forward into a split stance, lean forward a little, elbows pointing forward beside your head.",
    ],
    mistakes: ["Elbows flaring wide — keep them close to your head", "Arching your lower back — brace and lean from the hips", "Moving the upper arms — only the forearms move"],
    breathe: "Out as you extend, in as you return.",
    lookAt: [0, 1.15, 0],
  },

  // ── Legs ────────────────────────────────────────────────────────────────
  {
    key: "goblet-squat",
    name: "Goblet squat",
    aliases: ["dumbbell goblet squat", "goblet squat", "kettlebell goblet squat", "db goblet squat"],
    view: "angle",
    keys: [
      stand({ foot: [0.16, 0.08, 0], hand: [0.09, 1.24, 0.2], elbow: [0.1, -1, 0.2], toe: [0.25, 0, 1] }),
      { hip: [0, 0.52, -0.2], chest: [0, 0.98, -0.02], foot: [0.16, 0.08, 0], hand: [0.09, 0.84, 0.2], elbow: [0.2, -1, 0.3], knee: [0.45, 0, 1], toe: [0.25, 0, 1] },
    ],
    tempo: rep({
      go: "Sit down slowly for 2–3 seconds, knees following your toes, chest up. Breathe in.",
      top: "At the bottom: elbows inside your knees, heels flat.",
      back: "Push the floor away and stand up tall. Breathe out.",
      start: "Standing tall, weight at your chest. Squeeze your glutes.",
    }, ["DOWN", "BOTTOM", "UP", "TOP"], [2200, 500, 1000, 600]),
    kb: true,
    muscles: ["quads", "glutes"],
    setup: [
      "Hold one dumbbell upright against your chest, hands cupping the top end.",
      "Feet shoulder-width, toes turned out a little.",
    ],
    mistakes: ["Knees caving in — push them out over your toes", "Heels lifting — sit back more, feet a bit wider", "Back rounding at the bottom — go only as deep as you can stay flat"],
    breathe: "In as you go down, out as you stand up.",
  },
  {
    key: "smith-squat",
    name: "Smith machine squat",
    aliases: ["hack squat or smith machine squat", "smith machine squat", "hack squat", "smith squat", "machine squat"],
    view: "angle",
    keys: [
      stand({ foot: [0.17, 0.08, 0.1], hand: [0.42, 1.4, -0.07], elbow: [0.4, -1, -0.5], toe: [0.2, 0, 1] }),
      { hip: [0, 0.55, -0.12], chest: [0, 1.0, 0.02], foot: [0.17, 0.08, 0.1], hand: [0.42, 0.98, -0.05], elbow: [0.4, -1, -0.5], knee: [0.35, 0, 1], toe: [0.2, 0, 1] },
    ],
    tempo: rep({
      go: "Bend your knees and hips slowly for 2–3 seconds. Breathe in.",
      top: "At the bottom: thighs about parallel, heels flat, chest up.",
      back: "Drive up through your whole foot until you're standing. Breathe out.",
      start: "Stand tall, knees not locked.",
    }, ["DOWN", "BOTTOM", "UP", "TOP"], [2200, 500, 1000, 600]),
    kit: [{ k: "bar", between: "hands", len: 1.5 }, { k: "box", size: [0.06, 2.1, 0.06], at: [0.8, 1.05, -0.06], tone: "dark" }, { k: "box", size: [0.06, 2.1, 0.06], at: [-0.8, 1.05, -0.06], tone: "dark" }],
    muscles: ["quads", "glutes"],
    setup: [
      "Set the safety stops just below the lowest point you'll squat to.",
      "Bar on your upper back (not your neck). Feet shoulder-width, a little in front of the bar.",
      "Turn the bar to unhook it and stand tall. When you finish, turn it back onto the hooks.",
      "(Hack squat: shoulders under the pads, back flat on the pad, release the side handles.)",
    ],
    mistakes: ["Knees caving in — push them out", "Heels lifting — feet further forward", "Bouncing out of the bottom — control it"],
    breathe: "In as you go down, out as you stand.",
  },
  {
    key: "db-rdl",
    name: "Dumbbell Romanian deadlift",
    aliases: ["dumbbell romanian deadlift", "db romanian deadlift", "romanian deadlift", "dumbbell rdl", "db rdl", "rdl"],
    view: "side",
    keys: [
      stand({ hand: [0.15, 0.8, 0.08], elbow: [0.2, -1, -0.3], foot: [0.11, 0.08, 0] }),
      { hip: [0, 0.84, -0.34], chest: [0, 1.1, 0.12], hand: [0.15, 0.48, 0.1], foot: [0.11, 0.08, 0], elbow: [0.2, -1, -0.3], knee: [0, 0, 1] },
    ],
    tempo: rep({
      go: "Push your hips back slowly for 2–3 seconds, weights sliding down your legs. Back flat.",
      top: "Weights just below your knees, back flat, you feel a stretch behind your thighs.",
      back: "Push your hips forward to stand up, squeezing your glutes.",
      start: "Stand tall, weights against your thighs.",
    }, ["HIPS BACK", "BOTTOM", "STAND", "TOP"], [2500, 500, 1000, 600]),
    db: "lat",
    muscles: ["hams", "glutes"],
    setup: ["Stand with feet hip-width, dumbbells in front of your thighs, palms facing you.", "Soft bend in the knees — that bend stays the same."],
    mistakes: ["Rounding your back — stop where it stays flat", "Squatting down instead of pushing hips back", "Weights drifting away from your legs — keep them close"],
    breathe: "In as you lower, out as you stand.",
  },
  {
    key: "leg-press",
    name: "Leg press",
    aliases: ["leg press", "45 degree leg press", "machine leg press", "seated leg press"],
    view: "side",
    keys: [
      { hip: [0, 0.55, -0.15], chest: [0, 0.86, -0.53], hand: [0.3, 0.55, -0.1], foot: [0.15, 1.18, 0.52], elbow: [0.4, -1, 0], knee: [0, 0.5, 1], toe: [0, 0.7, 0.7] },
      { hip: [0, 0.55, -0.15], chest: [0, 0.86, -0.53], hand: [0.3, 0.55, -0.1], foot: [0.15, 0.95, 0.24], elbow: [0.4, -1, 0], knee: [0, 0.5, 1], toe: [0, 0.7, 0.7] },
    ],
    tempo: rep({
      go: "Bend your knees slowly for 2–3 seconds toward your chest.",
      top: "Knees bent about 90°, lower back flat on the pad.",
      back: "Push the platform away through your whole foot until your legs are almost straight.",
      start: "Legs almost straight — don't lock your knees.",
    }, ["LOWER", "BOTTOM", "PUSH", "TOP"], [2300, 500, 1000, 400]),
    kit: [{ k: "box", size: [0.45, 0.07, 0.5], at: [0, 0.44, -0.12], rx: 10, tone: "pad" }, { k: "box", size: [0.45, 0.07, 0.62], at: [0, 0.66, -0.47], rx: 52, tone: "pad" }, { k: "follow", of: "feet", size: [0.6, 0.6, 0.05], offset: [0, 0.05, 0.08], rx: -45, tone: "dark" }],
    muscles: ["quads", "glutes"],
    setup: [
      "Sit with your back flat on the pad. Feet shoulder-width in the middle of the platform.",
      "Push the platform up, then release the safety handles.",
      "When you finish, push to the top and lock the safety handles back in before you take your feet off.",
    ],
    mistakes: ["Lower back lifting off the pad at the bottom — don't go as deep", "Locking your knees at the top", "Heels coming off the platform — feet a bit higher"],
    breathe: "In as you lower, out as you push.",
    lookAt: [0, 0.75, 0],
  },
  {
    key: "seated-leg-curl",
    name: "Seated leg curl",
    aliases: ["seated leg curl", "leg curl", "seated hamstring curl", "hamstring curl"],
    view: "side",
    keys: [
      seated({ hand: [0.26, 0.62, 0.02], foot: [0.14, 0.52, 0.86], knee: [0, 1, 0.2] }),
      seated({ hand: [0.26, 0.62, 0.02], foot: [0.14, 0.18, 0.28], knee: [0, 1, 0.2] }),
    ],
    tempo: rep({
      go: "Bend your knees to pull the pad down and under the seat.",
      top: "Squeeze the backs of your thighs for a second.",
      back: "Let the pad go up slowly for 2 seconds.",
      start: "Legs almost straight, pad just above your heels.",
    }, ["CURL", "SQUEEZE", "RETURN", "START"]),
    kit: [...seat(), backPad(-0.25, -8, 0.8, 0.88), { k: "follow", of: "ankles", size: [0.42, 0.08, 0.08], offset: [0, 0.07, 0], tone: "pad" }, { k: "box", size: [0.42, 0.08, 0.1], at: [0, 0.68, 0.3], tone: "pad" }],
    muscles: ["hams"],
    setup: ["Set the back pad so your knees line up with the machine's pivot.", "Lower pad just above your heels; thigh pad snug on your thighs."],
    mistakes: ["Hips lifting off the seat — tighten the thigh pad", "Letting the weight snap back — control it", "Pointing your toes — keep them pulled up"],
    breathe: "Out as you curl, in as you return.",
    lookAt: [0, 0.6, 0.2],
  },
  {
    key: "seated-calf-raise",
    name: "Seated calf raise",
    aliases: ["seated calf raise", "seated calf raises", "machine seated calf raise"],
    view: "side",
    keys: [
      seated({ hand: [0.2, 0.62, 0.32], foot: [0.14, 0.2, 0.42], toe: [0, 0.4, 1] }),
      seated({ hand: [0.2, 0.62, 0.32], foot: [0.14, 0.3, 0.44], toe: [0, -0.55, 1] }),
    ],
    tempo: rep({
      go: "Push up onto the balls of your feet as high as you can.",
      top: "Hold the top for a second.",
      back: "Lower slowly for 2 seconds until your heels drop below the step.",
      start: "Heels down, feel the stretch in your calves.",
    }, ["RAISE", "HOLD", "LOWER", "STRETCH"]),
    kit: [...seat(), { k: "box", size: [0.42, 0.12, 0.12], at: [0, 0.14, 0.48], tone: "dark" }, { k: "follow", of: "knees", size: [0.42, 0.07, 0.12], offset: [0, 0.08, -0.04], tone: "pad" }],
    muscles: ["calves"],
    setup: ["Sit with the pad on your lower thighs and the balls of your feet on the step.", "Release the safety and let your heels drop."],
    mistakes: ["Bouncing at the bottom — pause in the stretch", "Half reps — all the way up and down", "Rolling to the outside of your feet — press through the big toe"],
    breathe: "Out as you raise, in as you lower.",
    lookAt: [0, 0.45, 0.2],
  },
  {
    key: "single-leg-calf-raise",
    oneSided: true,
    name: "Standing single-leg calf raise",
    aliases: ["standing single-leg calf raise", "single leg calf raise", "single-leg calf raise", "standing calf raise", "calf raise", "calf raises"],
    view: "side",
    keys: [
      stand({ hip: [0, 1.03, 0], chest: [0, 1.52, -0.01], foot: [[0.1, 0.2, 0], [-0.08, 0.56, -0.25]], hand: [[0.22, 0.86, 0.03], [-0.3, 1.34, 0.55]], knee: [[0, 0, 1], [0, 0, 1]], elbow: [[0, -1, 0], [-0.3, -1, 0]], toe: [[0, 0.35, 1], [0, -0.5, -1]] }),
      stand({ hip: [0, 1.11, 0], chest: [0, 1.6, -0.01], foot: [[0.1, 0.28, 0.02], [-0.08, 0.64, -0.25]], hand: [[0.22, 0.94, 0.03], [-0.3, 1.36, 0.55]], knee: [[0, 0, 1], [0, 0, 1]], elbow: [[0, -1, 0], [-0.3, -1, 0]], toe: [[0, -0.5, 1], [0, -0.5, -1]] }),
    ],
    tempo: rep({
      go: "Push up onto the ball of your foot as high as you can.",
      top: "Hold the top for a second, balanced.",
      back: "Lower slowly for 2 seconds, heel dropping below the step.",
      start: "Heel down for a stretch, hand on the wall for balance.",
    }, ["RAISE", "HOLD", "LOWER", "STRETCH"]),
    kit: [{ k: "box", size: [0.4, 0.12, 0.3], at: [0, 0.06, 0.22], tone: "dark" }, { k: "box", size: [1.2, 1.9, 0.05], at: [0, 0.95, 0.6], see: true }],
    muscles: ["calves"],
    setup: ["Stand on a step on the ball of one foot, heel hanging off. Other foot hooked behind.", "One hand on the wall for balance (hold a dumbbell in the other if it's easy)."],
    mistakes: ["Bouncing — slow down and pause at the bottom", "Bending the knee to push — keep the leg straight", "Leaning on the wall — it's only for balance"],
    breathe: "Out as you raise, in as you lower.",
    lookAt: [0, 0.95, 0.1],
    zoom: 1.08,
  },
  {
    key: "split-squat",
    oneSided: true,
    name: "Split squat",
    aliases: ["split squat (rear foot on floor, dumbbells)", "split squat", "dumbbell split squat", "static lunge", "lunge"],
    view: "side",
    keys: [
      { hip: [0, 0.9, -0.05], chest: [0, 1.39, -0.05], foot: [[0.12, 0.08, 0.36], [-0.12, 0.1, -0.5]], hand: [0.22, 0.72, -0.04], elbow: [0, -1, -0.2], knee: [[0, 0, 1], [0, 0, 1]], toe: [[0, 0, 1], [0, -0.7, 0.7]] },
      { hip: [0, 0.53, -0.08], chest: [0, 1.02, -0.06], foot: [[0.12, 0.08, 0.36], [-0.12, 0.1, -0.5]], hand: [0.22, 0.36, -0.06], elbow: [0, -1, -0.2], knee: [[0, 0, 1], [0, 0, 1]], toe: [[0, 0, 1], [0, -0.7, 0.7]] },
    ],
    tempo: rep({
      go: "Drop your back knee straight down for 2 seconds. Breathe in.",
      top: "Back knee just above the floor, front shin about vertical.",
      back: "Push through your front heel and stand back up. Breathe out.",
      start: "Tall, weight mostly on the front leg.",
    }, ["DOWN", "BOTTOM", "UP", "TOP"], [2000, 500, 1000, 400]),
    db: "neutral",
    muscles: ["quads", "glutes"],
    setup: ["Take a long step: one foot forward, the back foot on its toes.", "Dumbbells at your sides, stand tall. Do all reps, then switch legs."],
    mistakes: ["Front knee caving in — keep it over your toes", "Leaning forward — stay tall", "Stance too short (front heel lifts) — take a longer step"],
    breathe: "In as you go down, out as you push up.",
  },
  {
    key: "hip-thrust",
    name: "Hip thrust / glute bridge",
    aliases: ["hip thrust machine or glute bridge", "hip thrust", "glute bridge", "barbell hip thrust", "hip thrust machine"],
    view: "side",
    keys: [
      { hip: [0, 0.28, 0.08], chest: [0, 0.5, -0.36], head: [0, 0.6, -0.55], foot: [0.16, 0.08, 0.52], hand: [0.26, 0.36, 0.1], elbow: [0.5, 1, 0], knee: [0.15, 0, 1] },
      { hip: [0, 0.54, 0.12], chest: [0, 0.52, -0.37], head: [0, 0.66, -0.55], foot: [0.16, 0.08, 0.52], hand: [0.26, 0.62, 0.13], elbow: [0.5, 1, 0], knee: [0.15, 0, 1] },
    ],
    tempo: rep({
      go: "Drive through your heels and push your hips up until your body is a straight line.",
      top: "Squeeze your glutes hard for a second. Chin tucked.",
      back: "Lower your hips slowly for 2 seconds.",
      start: "Upper back on the bench, feet flat, hips low.",
    }, ["DRIVE", "SQUEEZE", "LOWER", "START"]),
    kit: [{ k: "box", size: [1.0, 0.42, 0.32], at: [0, 0.21, -0.52], tone: "pad" }, { k: "bar", between: "hands", len: 1.4 }],
    muscles: ["glutes", "hams"],
    setup: [
      "Sit on the floor with your upper back against a bench edge. (On the machine: back on the pad, belt over your hips.)",
      "Feet flat, about hip-width, close enough that your shins are vertical at the top.",
    ],
    mistakes: ["Arching your lower back at the top — tuck your ribs and squeeze glutes", "Pushing through your toes — drive through the heels", "Head thrown back — chin tucked, eyes forward"],
    breathe: "Out as you drive up, in as you lower.",
    lookAt: [0, 0.4, 0],
  },

  // ── Core / mobility ─────────────────────────────────────────────────────
  {
    key: "dead-bug",
    name: "Dead bug",
    aliases: ["dead bug", "dead bugs", "deadbug"],
    view: "side",
    keys: [
      // reach: right arm back + left leg out
      { hip: [0, 0.12, 0.05], chest: [0, 0.13, -0.44], head: [0, 0.14, -0.66], hand: [[0.18, 0.18, -0.97], [-0.18, 0.67, -0.43]], foot: [[0.09, 0.56, 0.47], [-0.09, 0.16, 0.9]], elbow: [[0, 0, 1], [0, 0, 1]], knee: [[0, 0, 1], [0, 0, 1]] },
      // start: arms up, knees over hips
      { hip: [0, 0.12, 0.05], chest: [0, 0.13, -0.44], head: [0, 0.14, -0.66], hand: [0.18, 0.67, -0.43], foot: [0.09, 0.56, 0.47], elbow: [0, 0, 1], knee: [0, 0, 1] },
      // reach: left arm back + right leg out
      { hip: [0, 0.12, 0.05], chest: [0, 0.13, -0.44], head: [0, 0.14, -0.66], hand: [[0.18, 0.67, -0.43], [-0.18, 0.18, -0.97]], foot: [[0.09, 0.16, 0.9], [-0.09, 0.56, 0.47]], elbow: [[0, 0, 1], [0, 0, 1]], knee: [[0, 0, 1], [0, 0, 1]] },
    ],
    tempo: [
      { label: "REACH", to: 0, ms: 1600, cue: "Slowly reach one arm back and the opposite leg out, low back pressed into the floor." },
      { label: "HOLD", to: 0, ms: 600, cue: "Hold — back stays flat, don't let it arch." },
      { label: "BACK", to: 1, ms: 1200, cue: "Bring them back to the start." },
      { label: "REACH", to: 2, ms: 1600, cue: "Now the other side: other arm back, other leg out." },
      { label: "HOLD", to: 2, ms: 600, cue: "Hold — breathe out, ribs down." },
      { label: "BACK", to: 1, ms: 1200, cue: "Back to the start. That's one rep each side." },
    ],
    kit: [{ k: "mat", at: [0, 0, -0.05], size: [0.7, 1.9] }],
    muscles: ["core"],
    setup: ["Lie on your back. Arms straight up toward the ceiling.", "Lift your legs so your knees are over your hips, bent 90°.", "Press your lower back into the floor."],
    mistakes: ["Lower back lifting off the floor — don't reach as far", "Moving fast — slow and controlled", "Holding your breath — breathe out as you reach"],
    breathe: "Out as you reach, in as you come back.",
    lookAt: [0, 0.3, 0],
    zoom: 1.05,
  },
  {
    key: "side-plank",
    oneSided: true,
    name: "Side plank",
    aliases: ["side plank", "side planks", "side plank hold"],
    view: "front",
    keys: [
      { hip: [0, 0.2, 0], chest: [-0.47, 0.5, 0], right: [0, 1, 0.05], hand: [[0, 0.5, 0.08], [-0.5, 0.06, 0.26]], foot: [[0.84, 0.15, 0.02], [0.84, 0.07, -0.04]], elbow: [[0, 0.3, 1], [-1, 0, -0.3]], knee: [[0, 0, 1], [0, 0, 1]], toe: [[0, 0, 1], [0, 0, 1]] },
      { hip: [0, 0.42, 0], chest: [-0.47, 0.53, 0], right: [0, 1, 0.05], hand: [[0, 0.68, 0.08], [-0.5, 0.06, 0.26]], foot: [[0.84, 0.15, 0.02], [0.84, 0.07, -0.04]], elbow: [[0, 0.3, 1], [-1, 0, -0.3]], knee: [[0, 0, 1], [0, 0, 1]], toe: [[0, 0, 1], [0, 0, 1]] },
    ],
    tempo: hold({
      into: "Lift your hips until your body is a straight line from head to feet.",
      hold: "Hold. Hips high, don't let them sag. Breathe normally.",
      out: "Lower your hips gently.",
      rest: "Rest. Then do the other side.",
    }),
    timed: true,
    kit: [{ k: "mat", at: [0.15, 0, 0], size: [1.9, 0.7] }],
    muscles: ["core", "glutes"],
    setup: ["Lie on your side, elbow under your shoulder, legs straight and stacked.", "Top hand on your hip."],
    mistakes: ["Hips sagging — lift them, or bend your knees to make it easier", "Elbow not under the shoulder — move it", "Rolling forward — chest faces straight ahead"],
    breathe: "Breathe slowly the whole hold — don't hold your breath.",
    lookAt: [0.15, 0.35, 0],
  },
  {
    key: "cat-cow",
    name: "Cat-cow",
    aliases: ["cat-cow + hip flexor stretch", "cat-cow", "cat cow", "cat camel"],
    view: "side",
    keys: [
      { hip: [0, 0.52, -0.27], chest: [0, 0.63, 0.2], head: [0, 0.42, 0.42], hand: [0.18, 0.07, 0.24], foot: [0.1, 0.06, -0.72], elbow: [0, 0, -1], knee: [0, 0, 1], toe: [0, 0, -1] },
      { hip: [0, 0.52, -0.27], chest: [0, 0.56, 0.22], head: [0, 0.74, 0.45], hand: [0.18, 0.07, 0.24], foot: [0.1, 0.06, -0.72], elbow: [0, 0, -1], knee: [0, 0, 1], toe: [0, 0, -1] },
    ],
    tempo: [
      { label: "CAT", to: 0, ms: 2000, cue: "Round your back up toward the ceiling, chin to chest. Breathe out." },
      { label: "HOLD", to: 0, ms: 800, cue: "Hold the round for a moment." },
      { label: "COW", to: 1, ms: 2000, cue: "Let your belly drop, chest forward, look up gently. Breathe in." },
      { label: "HOLD", to: 1, ms: 800, cue: "Hold, then go back to the round." },
    ],
    kit: [{ k: "mat", at: [0, 0, -0.2], size: [0.7, 1.6] }],
    muscles: ["core"],
    timed: true,
    setup: [
      "On hands and knees: hands under shoulders, knees under hips.",
      "Move slowly with your breathing.",
      "(Hip flexor stretch, not shown: kneel on one knee, other foot in front, tuck your hips and shift forward gently until you feel the front of the hip stretch.)",
    ],
    mistakes: ["Rushing — slow, with your breath", "Forcing the range — only what's comfortable", "Bending the elbows — arms stay straight"],
    breathe: "Out as you round up, in as you drop.",
    lookAt: [0, 0.4, 0],
  },
  {
    key: "calf-stretch",
    oneSided: true,
    name: "Wall calf stretch",
    aliases: ["post-run calf & plantar stretch", "foot & calf mobility (arch rolling, calf stretch)", "calf stretch", "wall calf stretch", "plantar stretch", "foot & calf mobility"],
    view: "side",
    keys: [
      { hip: [0, 0.92, -0.08], chest: [0, 1.4, 0.04], foot: [[0.12, 0.08, 0.28], [-0.12, 0.08, -0.48]], hand: [0.22, 1.35, 0.55], elbow: [0.3, -1, -0.3], knee: [[0, 0, 1], [0, 0, 1]] },
      { hip: [0, 0.86, 0.04], chest: [0, 1.33, 0.2], foot: [[0.12, 0.08, 0.28], [-0.12, 0.08, -0.48]], hand: [0.22, 1.35, 0.55], elbow: [0.3, -1, -0.3], knee: [[0, 0, 1], [0, 0, 1]] },
    ],
    tempo: hold({
      into: "Lean into the wall, back leg straight, back heel pressed down.",
      hold: "Hold the stretch in your back calf. Gentle, no bouncing.",
      out: "Ease off.",
      rest: "Relax. Then switch legs (bend the back knee a little to stretch lower down).",
    }, 20000),
    timed: true,
    kit: [{ k: "box", size: [1.4, 2.0, 0.05], at: [0, 1.0, 0.62], see: true }],
    muscles: ["calves"],
    setup: [
      "Hands on a wall at shoulder height. Step one foot back, toes pointing forward.",
      "Back leg straight, heel on the floor.",
      "(Arch rolling, not shown: sit, roll a ball slowly under the arch of your foot with gentle pressure.)",
    ],
    mistakes: ["Back heel lifting — step in a little", "Toes turned out — point them straight ahead", "Bouncing — hold still"],
    breathe: "Slow breaths, relax a little more each time you breathe out.",
    lookAt: [0, 0.8, 0.1],
  },
  {
    key: "walk",
    name: "Easy walk",
    aliases: ["easy walk", "walk", "walking", "brisk walk", "incline walk"],
    view: "side",
    keys: [stand()],
    tempo: [{ label: "WALK", to: 0, ms: 1200, cue: "Easy pace: you can talk in full sentences. Tall posture, relaxed arms." }],
    loop: gait(false),
    loopMs: 1150,
    timed: true,
    muscles: ["quads", "calves"],
    setup: ["Comfortable shoes, flat route. Start slow for the first few minutes."],
    mistakes: ["Looking down at your feet — eyes ahead", "Over-striding — small, quick steps"],
    breathe: "Easy breathing; you should be able to chat.",
  },
  {
    key: "run",
    name: "Easy run",
    aliases: ["easy zone 2 run", "steady run", "easy run", "run", "running", "jog", "zone 2 run"],
    view: "side",
    keys: [stand()],
    tempo: [{ label: "RUN", to: 0, ms: 720, cue: "Easy effort (zone 2): you could still talk in short sentences. Light, quick steps." }],
    loop: gait(true),
    loopMs: 720,
    timed: true,
    muscles: ["quads", "hams", "calves"],
    setup: ["Warm up with 5 minutes of walking.", "Land under your body, not out in front."],
    mistakes: ["Going too fast — slow down until you can talk", "Heavy heel strikes far in front — shorter steps"],
    breathe: "Relaxed, steady breathing. If you can't talk, slow down.",
  },
];

// Exact names and aliases first ("exact"); then a loose match on the main
// words of multi-word aliases (longest alias wins). Loose matches show
// "Shown: …" and don't offer Follow along.
export function matchMove3D(name: string): { move: Move3D; exact: boolean } | null {
  const n = name.toLowerCase().replace(/\s+/g, " ").trim();
  if (!n) return null;
  for (const m of MOVES_3D) if (m.name.toLowerCase() === n || m.aliases.includes(n)) return { move: m, exact: true };
  const STOP = ["the", "and", "with", "machine", "dumbbell", "cable", "seated", "standing"];
  const words = (s: string) => s.replace(/[^a-z0-9 ]+/g, " ").split(" ").filter((w) => w.length > 2 && !STOP.includes(w));
  const nw = new Set(words(n));
  let best: { m: Move3D; hits: number } | null = null;
  for (const m of MOVES_3D) {
    for (const a of [m.name.toLowerCase(), ...m.aliases]) {
      const aw = words(a);
      if (aw.length < 2) continue; // one word ("row", "fly", "walk") matches too much
      if (aw.every((w) => nw.has(w)) && (!best || aw.length > best.hits)) best = { m, hits: aw.length };
    }
  }
  return best ? { move: best.m, exact: false } : null;
}
