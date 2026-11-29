// The exercise demos: 2–4 key poses per move, drawn by lib/motion/rig.ts.
// Angles: 0 = down, 90 = forward (facing right), 180 = up, −90 = back.
// Standing figures stand on their heel at x = 0 (ankle ≈ [8, −7], hip ≈ [8, −133],
// shoulder ≈ [8, −203]). Lying on the back = head to the left (t = −90);
// face down = head to the right (t = 90). Front-view figures are centred on x = 0.
// Full list with groups: lib/motion/LIST.md.

import type { MotionDef, Pose, P } from "./rig";

const STAND: Pose = { t: 180, th: 0, sh: 0, ua: 4, fa: 10 };
const ARMS_FWD: Pose = { ua: 88, fa: 92 };

// Shared sub-poses
const squatBottom: Pose = { t: 145, th: 95, sh: -36 };
const quarter: Pose = { t: 160, th: 45, sh: -20 };

function crank(t: number, c: P, r: number, phase: number): P {
  const a = (t + phase) * Math.PI * 2;
  return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r];
}

export const MOTIONS: MotionDef[] = [
  // ── Squats ────────────────────────────────────────────────────────────────
  {
    key: "back-squat", name: "Barbell back squat", group: "Squats", equipment: ["barbell"],
    aliases: ["back squat", "barbell squat", "high bar squat", "low bar squat", "smith squat", "smith machine squat", "hack squat", "squat"],
    cues: ["Bar on your upper back", "Hips back and down", "Drive up through mid-foot"],
    anchor: "heel", armsRel: true, projected: true,
    keys: [
      { ...STAND, ua: -10, uaS: 0.6, fa: 150, faS: 0.55 },
      { t: 140, th: 96, sh: -36, ua: -10, uaS: 0.6, fa: 150, faS: 0.55 },
    ],
    props: [{ k: "bar", on: "back" }],
  },
  {
    key: "front-squat", name: "Front squat", group: "Squats", equipment: ["barbell"],
    aliases: ["barbell front squat"],
    cues: ["Elbows high", "Stay tall through the chest", "Knees travel forward over toes"],
    anchor: "heel", armsRel: true,
    keys: [
      { ...STAND, ua: 96, uaS: 0.7, fa: 250, faS: 0.4 },
      { t: 160, th: 98, sh: -44, ua: 96, uaS: 0.7, fa: 250, faS: 0.4 },
    ],
    props: [{ k: "bar", r: 20, on: "front" }],
  },
  {
    key: "goblet-squat", name: "Goblet squat", group: "Squats", equipment: ["kettlebell", "dumbbell"],
    aliases: ["kettlebell goblet squat", "dumbbell goblet squat", "db goblet squat"],
    cues: ["Chest up", "Sit between your heels", "Knees follow your toes"],
    anchor: "heel", armsRel: true,
    keys: [{ ...STAND, ua: 18, fa: 165 }, { ...squatBottom, ua: 18, fa: 165 }],
    props: [{ k: "kb", hand: "both" }],
  },
  {
    key: "box-squat", name: "Box squat", group: "Squats", equipment: ["box"],
    aliases: ["squat to box", "chair squat", "sit to stand", "squat to bench"],
    cues: ["Sit back until you touch the box", "Don't flop down", "Stand up without rocking"],
    anchor: "heel",
    keys: [{ ...STAND, ...ARMS_FWD }, { t: 140, th: 88, sh: -25, ...ARMS_FWD }],
    props: [{ k: "box", x1: -60, x2: -10, h: 44 }],
  },
  {
    key: "split-squat", name: "Split squat", group: "Squats", equipment: ["dumbbell"],
    aliases: ["static lunge", "dumbbell split squat"],
    cues: ["Long stance, back heel up", "Drop the back knee straight down", "Front shin stays fairly upright"],
    anchor: "heel",
    keys: [
      { t: 180, th: 28, sh: -5, ft: 90, footIKF: [-100, -26], ftF: 35, ua: 2, fa: 4 },
      { t: 178, th: 86, sh: -12, ft: 90, footIKF: [-100, -26], ftF: 35, ua: 2, fa: 4 },
    ],
    props: [{ k: "db", hand: "near" }],
  },
  {
    key: "bulgarian-split-squat", name: "Bulgarian split squat", group: "Squats", equipment: ["bench", "dumbbell"],
    aliases: ["rear foot elevated split squat", "rfess", "bulgarian squat"],
    cues: ["Back foot laces-down on the bench", "Drop straight down", "Push through the front heel"],
    anchor: "heel",
    keys: [
      { t: 178, th: 24, sh: -3, footIKF: [-108, -64], ftF: -100, ua: 2, fa: 4 },
      { t: 165, th: 88, sh: -12, footIKF: [-108, -64], ftF: -100, ua: 2, fa: 4 },
    ],
    props: [{ k: "bench", pad: [[-150, -48], [-90, -48]], legs: [-140, -100] }, { k: "db", hand: "near" }],
  },
  {
    key: "sumo-squat", name: "Sumo squat", group: "Squats", equipment: ["dumbbell", "kettlebell"], view: "front",
    aliases: ["plie squat", "wide squat", "sumo goblet squat"],
    cues: ["Wide stance, toes turned out", "Knees push out over toes", "Stay upright"],
    anchor: "hip",
    keys: [
      { footIK: [44, -7], ua: 14, fa: -14, at: [0, -124] },
      { footIK: [44, -7], ua: 14, fa: -14, at: [0, -78] },
    ],
    props: [{ k: "kb", hand: "both" }],
  },
  {
    key: "pistol-squat-assisted", name: "Assisted pistol squat", group: "Squats", equipment: ["bodyweight"],
    aliases: ["pistol squat", "single leg squat", "single-leg squat", "assisted single leg squat"],
    cues: ["Hold on lightly for balance", "Free leg reaches forward", "Lower slowly on one leg"],
    anchor: "heel",
    keys: [
      { t: 175, th: 0, sh: 0, thF: 30, shF: 18, handIK: [104, -120] },
      { t: 132, th: 100, sh: -40, thF: 84, shF: 84, handIK: [104, -100] },
    ],
    props: [{ k: "post", x: 112, top: -190, w: 9 }],
  },
  {
    key: "bodyweight-squat", name: "Bodyweight squat", group: "Squats", equipment: ["bodyweight"],
    aliases: ["air squat", "squat bodyweight", "squats"],
    cues: ["Arms forward for balance", "Hips back and down", "Heels stay down"],
    anchor: "heel",
    keys: [{ ...STAND }, { ...squatBottom, ...ARMS_FWD }],
  },
  {
    key: "jump-squat", name: "Jump squat", group: "Squats", equipment: ["bodyweight"],
    aliases: ["squat jump", "squat jumps"],
    cues: ["Quick dip, then explode up", "Land softly into the next squat", "Knees stay in line with toes"],
    anchor: "toe", at: [35, 0], dur: 1900, holds: [0.25, 0.05, 0.1],
    keys: [
      { ...squatBottom, t: 140, ua: -30, fa: -20 },
      { t: 178, th: -2, sh: -2, ft: 40, ua: 130, fa: 140, at: [35, -40] },
      { ...quarter, ua: 40, fa: 60 },
    ],
  },

  // ── Hinges ────────────────────────────────────────────────────────────────
  {
    key: "deadlift", name: "Deadlift", group: "Hinges", equipment: ["barbell"],
    aliases: ["conventional deadlift", "barbell deadlift", "trap bar deadlift", "hex bar deadlift"],
    cues: ["Bar over mid-foot, close to shins", "Flat back, chest proud", "Push the floor away, hips and shoulders rise together"],
    anchor: "heel",
    keys: [
      { t: 128, th: 62, sh: -14, handIK: [18, -30] },
      { t: 180, th: 0, sh: 0, handIK: [18, -112] },
    ],
    props: [{ k: "bar", r: 30 }],
  },
  {
    key: "romanian-deadlift", name: "Romanian deadlift", group: "Hinges", equipment: ["barbell"],
    aliases: ["rdl", "barbell rdl", "stiff leg deadlift", "stiff-legged deadlift"],
    cues: ["Soft knees, push hips back", "Bar slides down your thighs", "Stop when your hamstrings are tight"],
    anchor: "heel",
    keys: [
      { t: 180, th: 4, sh: -2, handIK: [22, -112] },
      { t: 112, th: 40, sh: -10, handIK: [30, -60] },
    ],
    props: [{ k: "bar", r: 26 }],
  },
  {
    key: "dumbbell-rdl", name: "Dumbbell Romanian deadlift", group: "Hinges", equipment: ["dumbbell"],
    aliases: ["db rdl", "dumbbell rdl", "dumbbell romanian deadlift", "dumbbell stiff leg deadlift", "dumbbell deadlift"],
    cues: ["Dumbbells close to your legs", "Hips back, back flat", "Squeeze your glutes to stand"],
    anchor: "heel",
    keys: [
      { t: 180, th: 4, sh: -2, handIK: [20, -110] },
      { t: 110, th: 40, sh: -10, handIK: [32, -52] },
    ],
    props: [{ k: "db", hand: "near" }],
  },
  {
    key: "kettlebell-swing", name: "Kettlebell swing", group: "Hinges", equipment: ["kettlebell"],
    aliases: ["kb swing", "russian swing", "two hand kettlebell swing"],
    cues: ["Hinge, don't squat", "Snap your hips forward", "Arms just guide the bell"],
    anchor: "heel", dur: 1600, holds: [0.1, 0.15],
    keys: [
      { t: 118, th: 38, sh: -12, ua: -22, fa: -26 },
      { t: 182, th: 0, sh: 0, ua: 92, fa: 94 },
    ],
    props: [{ k: "kb", swing: true }],
  },
  {
    key: "good-morning", name: "Good morning", group: "Hinges", equipment: ["barbell"],
    aliases: ["barbell good morning"],
    cues: ["Bar on your upper back", "Soft knees, hips back", "Back stays flat"],
    anchor: "heel", armsRel: true, projected: true,
    keys: [
      { ...STAND, ua: -10, uaS: 0.6, fa: 150, faS: 0.55 },
      { t: 102, th: 22, sh: -8, ua: -10, uaS: 0.6, fa: 150, faS: 0.55 },
    ],
    props: [{ k: "bar", on: "back", r: 24 }],
  },
  {
    key: "hip-thrust", name: "Hip thrust", group: "Hinges", equipment: ["barbell", "bench"],
    aliases: ["barbell hip thrust", "dumbbell hip thrust", "glute drive", "glute machine"],
    cues: ["Upper back on the bench", "Chin tucked, ribs down", "Squeeze your glutes at the top"],
    anchor: "shoulder", at: [0, -64], armsRel: true,
    keys: [
      { t: -125, footIK: [122, -7], ua: 8, fa: 20 },
      { t: -90, footIK: [122, -7], ua: 8, fa: 20 },
    ],
    props: [{ k: "bench", pad: [[-120, -50], [4, -50]], legs: [-100, -10] }, { k: "bar", on: "hip", r: 22 }],
  },
  {
    key: "glute-bridge", name: "Glute bridge", group: "Hinges", equipment: ["bodyweight", "mat"],
    aliases: ["bridge", "hip bridge"],
    cues: ["Feet flat, close to your hips", "Push through your heels", "Straight line shoulders to knees"],
    anchor: "shoulder", at: [0, -15],
    keys: [
      { t: -86, footIK: [112, -7], ua: 90, fa: 90 },
      { t: -54, footIK: [112, -7], ua: 90, fa: 90 },
    ],
    props: [{ k: "mat", x1: -110, x2: 150 }],
  },
  {
    key: "single-leg-glute-bridge", name: "Single-leg glute bridge", group: "Hinges", equipment: ["bodyweight", "mat"],
    aliases: ["one leg glute bridge", "single leg bridge"],
    cues: ["Free leg straight", "Hips stay level", "Drive through the planted heel"],
    anchor: "shoulder", at: [0, -15], feetRel: true,
    keys: [
      { t: -86, footIK: [112, -7], footIKF: null, thF: 115, shF: 115, ft: 90, ua: 90, fa: 90 },
      { t: -60, footIK: [112, -7], footIKF: null, thF: 120, shF: 120, ft: 90, ua: 90, fa: 90 },
    ],
    props: [{ k: "mat", x1: -110, x2: 150 }],
  },
  {
    key: "single-leg-rdl", name: "Single-leg Romanian deadlift", group: "Hinges", equipment: ["dumbbell"],
    aliases: ["single leg rdl", "single-leg rdl", "one leg rdl", "single leg deadlift"],
    cues: ["Back leg and torso move as one", "Hips stay square", "Slight bend in the standing knee"],
    anchor: "heel", feetRel: true,
    keys: [
      { t: 180, th: 3, sh: -3, ft: 90, thF: -8, shF: -42, ftF: 60, ua: 2, fa: 4 },
      { t: 98, th: 22, sh: -10, ft: 90, thF: -82, shF: -82, ftF: 0, ua: 6, fa: 6 },
    ],
    props: [{ k: "db", hand: "near" }],
  },

  // ── Lunges ────────────────────────────────────────────────────────────────
  {
    key: "forward-lunge", name: "Forward lunge", group: "Lunges", equipment: ["dumbbell", "bodyweight"],
    aliases: ["lunge", "lunges", "dumbbell lunge", "bodyweight lunge", "walking lunge", "walking lunges", "barbell lunge", "smith machine lunge"],
    cues: ["Big step forward", "Back knee drops toward the floor", "Push back up through the front heel"],
    anchor: "toeF", at: [35, 0], holds: [0.3, 0, 0.3, 0],
    keys: [
      { t: 180, thF: 0, shF: 0, ftF: 90, footIK: [8, -7], footIKF: null, ft: 90, ua: 2, fa: 4 },
      { t: 180, thF: -4, shF: -40, ftF: 62, footIK: [70, -40], footIKF: null, ft: 90, ua: 2, fa: 4 },
      { t: 178, thF: -5, shF: -103, ftF: 35, footIK: [150, -7], footIKF: null, ft: 90, ua: 2, fa: 4 },
      { t: 180, thF: -4, shF: -40, ftF: 62, footIK: [80, -36], footIKF: null, ft: 90, ua: 2, fa: 4 },
    ],
    props: [{ k: "db", hand: "near" }],
  },
  {
    key: "reverse-lunge", name: "Reverse lunge", group: "Lunges", equipment: ["bodyweight", "dumbbell"],
    aliases: ["reverse lunges", "step back lunge", "dumbbell reverse lunge"],
    cues: ["Step back, not out", "Front knee over mid-foot", "Push through the front foot to return"],
    anchor: "heel", holds: [0.3, 0, 0.3, 0],
    keys: [
      { t: 180, th: 0, sh: 0, footIKF: [8, -7], ftF: 90, ua: 2, fa: 4 },
      { t: 180, th: 40, sh: -8, footIKF: [-55, -38], ftF: 60, ua: 2, fa: 4 },
      { t: 176, th: 86, sh: -10, footIKF: [-108, -26], ftF: 35, ua: 2, fa: 4 },
      { t: 180, th: 40, sh: -8, footIKF: [-60, -34], ftF: 60, ua: 2, fa: 4 },
    ],
  },
  {
    key: "lateral-lunge", name: "Lateral lunge", group: "Lunges", equipment: ["bodyweight"], view: "front",
    aliases: ["side lunge", "cossack squat", "lateral lunges"],
    cues: ["Wide stance, toes forward", "Sit into one hip", "Other leg stays straight"],
    anchor: "hip",
    keys: [
      { footIK: [70, -7], footIKF: [-70, -7], ua: 12, fa: 4, at: [0, -110] },
      { footIK: [70, -7], footIKF: [-70, -7], ua: 30, fa: -60, at: [36, -90] },
    ],
  },
  {
    key: "step-up", name: "Step-up", group: "Lunges", equipment: ["box", "dumbbell"],
    aliases: ["step ups", "box step up", "dumbbell step up", "bench step up"],
    cues: ["Whole foot on the box", "Push through the top foot", "Control the way down"],
    anchor: "heel", at: [16, -50],
    keys: [
      { t: 172, th: 80, sh: -15, footIKF: [-44, -7], ftF: 90, ua: 2, fa: 4 },
      { t: 180, th: 0, sh: 0, footIKF: [4, -82], ftF: 100, ua: 2, fa: 4 },
    ],
    props: [{ k: "box", x1: -2, x2: 72, h: 50 }, { k: "db", hand: "near" }],
  },

  // ── Presses ───────────────────────────────────────────────────────────────
  {
    key: "barbell-bench-press", name: "Barbell bench press", group: "Presses", equipment: ["barbell", "bench"],
    aliases: ["bench press", "flat bench press", "barbell bench", "smith bench press", "smith machine bench press", "chest press barbell"],
    cues: ["Feet flat, shoulder blades pinched", "Lower to your lower chest", "Press up and slightly back"],
    anchor: "hip", at: [0, -76],
    keys: [
      { t: -90, footIK: [62, -7], handIK: [-68, -164] },
      { t: -90, footIK: [62, -7], handIK: [-46, -100] },
    ],
    props: [{ k: "bench", pad: [[-130, -60], [24, -60]], legs: [-110, 4] }, { k: "bar", r: 24 }],
  },
  {
    key: "incline-bench-press", name: "Incline bench press", group: "Presses", equipment: ["barbell", "bench"],
    aliases: ["incline press", "incline barbell press", "incline chest press", "incline bench", "incline machine press", "smith incline press"],
    cues: ["Bench at about 30°", "Lower to your upper chest", "Press straight up over your shoulders"],
    anchor: "hip", at: [0, -72],
    keys: [
      { t: -128, footIK: [72, -7], handIK: [-50, -218] },
      { t: -128, footIK: [72, -7], handIK: [-28, -152] },
    ],
    props: [{ k: "bench", pad: [[-104, -168], [-14, -58], [34, -58]], legs: [-30, 20] }, { k: "bar", r: 24 }],
  },
  {
    key: "incline-dumbbell-press", name: "Incline dumbbell press", group: "Presses", equipment: ["dumbbell", "bench"],
    aliases: ["incline db press", "incline dumbbell bench press"],
    cues: ["Bench at about 30°", "Dumbbells over your upper chest", "Press up and slightly together"],
    anchor: "hip", at: [0, -72],
    keys: [
      { t: -128, footIK: [72, -7], handIK: [-50, -218] },
      { t: -128, footIK: [72, -7], handIK: [-38, -146] },
    ],
    props: [{ k: "bench", pad: [[-104, -168], [-14, -58], [34, -58]], legs: [-30, 20] }, { k: "db" }],
  },
  {
    key: "dumbbell-bench-press", name: "Dumbbell bench press", group: "Presses", equipment: ["dumbbell", "bench"],
    aliases: ["db bench press", "dumbbell chest press", "flat dumbbell press", "db chest press"],
    cues: ["Dumbbells over your chest", "Lower until elbows are just below the bench", "Press up, don't clank them"],
    anchor: "hip", at: [0, -76],
    keys: [
      { t: -90, footIK: [62, -7], handIK: [-66, -164] },
      { t: -90, footIK: [62, -7], handIK: [-52, -98] },
    ],
    props: [{ k: "bench", pad: [[-130, -60], [24, -60]], legs: [-110, 4] }, { k: "db" }],
  },
  {
    key: "floor-press", name: "Dumbbell floor press", group: "Presses", equipment: ["dumbbell", "mat"],
    aliases: ["floor press", "db floor press", "dumbbell floor press", "band chest press"],
    cues: ["Knees bent, feet flat", "Lower until your upper arms touch the floor", "Press straight up"],
    anchor: "hip", at: [0, -15],
    keys: [
      { t: -90, footIK: [74, -7], handIK: [-66, -104] },
      { t: -90, footIK: [74, -7], handIK: [-40, -54] },
    ],
    props: [{ k: "mat", x1: -130, x2: 120 }, { k: "db" }],
  },
  {
    key: "push-up", name: "Push-up", group: "Presses", equipment: ["bodyweight"],
    aliases: ["push-ups", "push ups", "pushup", "pushups", "press up", "press-ups"],
    cues: ["Body in one straight line", "Elbows at about 45°", "Chest to just above the floor"],
    anchor: "toe", at: [0, 0],
    keys: [
      { t: 110, th: -70, sh: -70, ft: 20, handIK: [188, -4] },
      { t: 94, th: -86, sh: -86, ft: 20, handIK: [188, -4] },
    ],
  },
  {
    key: "knee-push-up", name: "Knee push-up", group: "Presses", equipment: ["bodyweight", "mat"],
    aliases: ["kneeling push up", "knee push ups", "modified push up", "push-ups (knees)"],
    cues: ["Knees down, hips in line", "Hands under your shoulders", "Lower your chest, not your hips"],
    anchor: "knee", at: [0, -8], feetRel: true,
    keys: [
      { t: 125, th: -55, sh: -150, handIK: [116, -4] },
      { t: 100, th: -80, sh: -150, handIK: [116, -4] },
    ],
    props: [{ k: "mat", x1: -70, x2: 150 }],
  },
  {
    key: "incline-push-up", name: "Incline push-up", group: "Presses", equipment: ["bodyweight", "bench"],
    aliases: ["incline push ups", "hands elevated push up", "push-ups on a chair", "wall push up"],
    cues: ["Hands on a bench or chair", "Body stays straight", "Chest to the edge"],
    anchor: "toe",
    keys: [
      { t: 128, th: -52, sh: -52, ft: 30, handIK: [176, -56] },
      { t: 116, th: -64, sh: -64, ft: 30, handIK: [176, -56] },
    ],
    props: [{ k: "box", x1: 150, x2: 210, h: 50 }],
  },
  {
    key: "decline-push-up", name: "Decline push-up", group: "Presses", equipment: ["bodyweight", "box"],
    aliases: ["feet elevated push up", "decline push ups"],
    cues: ["Feet up on a box or bench", "Keep your hips from sagging", "Lower your chest toward the floor"],
    anchor: "toe", at: [0, -48],
    keys: [
      { t: 96, th: -84, sh: -84, ft: 10, handIK: [192, -4] },
      { t: 80, th: -100, sh: -100, ft: 10, handIK: [192, -4] },
    ],
    props: [{ k: "box", x1: -40, x2: 14, h: 48 }],
  },
  {
    key: "diamond-push-up", name: "Diamond push-up", group: "Presses", equipment: ["bodyweight"],
    aliases: ["close grip push up", "triangle push up", "diamond push ups", "close-grip push-up"],
    cues: ["Hands together under your chest", "Elbows brush your ribs", "Body stays straight"],
    anchor: "toe",
    keys: [
      { t: 110, th: -70, sh: -70, ft: 20, handIK: [170, -4] },
      { t: 96, th: -84, sh: -84, ft: 20, handIK: [170, -4] },
    ],
  },
  {
    key: "pike-push-up", name: "Pike push-up", group: "Presses", equipment: ["bodyweight"],
    aliases: ["pike push ups", "pike press"],
    cues: ["Hips high, upside-down V", "Lower the top of your head toward the floor", "Press back up"],
    anchor: "toe",
    keys: [
      { t: 40, th: -42, sh: -42, ft: 20, handIK: [134, -4] },
      { t: 60, th: -34, sh: -34, ft: 20, handIK: [134, -4] },
    ],
  },
  {
    key: "overhead-press", name: "Overhead press", group: "Presses", equipment: ["barbell"],
    aliases: ["barbell overhead press", "military press", "ohp", "standing press", "barbell shoulder press", "smith shoulder press"],
    cues: ["Squeeze glutes, ribs down", "Move your head back, then through", "Lock out over your mid-foot"],
    anchor: "heel",
    keys: [
      { t: 182, h: 176, handIK: [26, -196] },
      { t: 180, handIK: [10, -292] },
    ],
    props: [{ k: "bar", r: 22 }],
  },
  {
    key: "dumbbell-shoulder-press", name: "Dumbbell shoulder press", group: "Presses", equipment: ["dumbbell"],
    aliases: ["db shoulder press", "standing dumbbell press", "dumbbell overhead press", "band overhead press", "shoulder press"],
    cues: ["Dumbbells at shoulder height", "Press straight up", "Don't arch your lower back"],
    anchor: "heel",
    keys: [
      { t: 180, handIK: [28, -210] },
      { t: 180, handIK: [12, -292] },
    ],
    props: [{ k: "db" }],
  },
  {
    key: "seated-dumbbell-shoulder-press", name: "Seated dumbbell shoulder press", group: "Presses", equipment: ["dumbbell", "bench"],
    aliases: ["seated shoulder press", "seated db shoulder press", "seated overhead press", "machine shoulder press", "shoulder press machine"],
    cues: ["Back against the pad", "Dumbbells at ear height", "Press up without shrugging"],
    anchor: "hip", at: [0, -72],
    keys: [
      { t: 184, th: 88, sh: -6, handIK: [18, -146] },
      { t: 184, th: 88, sh: -6, handIK: [2, -226] },
    ],
    props: [{ k: "bench", pad: [[-20, -58], [34, -58]], legs: [-10, 26] }, { k: "post", x: -24, top: -150, w: 10 }, { k: "db" }],
  },
  {
    key: "arnold-press", name: "Arnold press", group: "Presses", equipment: ["dumbbell", "bench"],
    aliases: ["arnold dumbbell press"],
    cues: ["Start palms facing you", "Turn your palms out as you press", "Reverse it on the way down"],
    anchor: "hip", at: [0, -72], projected: true,
    keys: [
      { t: 184, th: 88, sh: -6, ua: 22, fa: 172 },
      { t: 184, th: 88, sh: -6, ua: 80, uaS: 0.45, fa: 172 },
      { t: 184, th: 88, sh: -6, ua: 176, fa: 178 },
    ],
    props: [{ k: "bench", pad: [[-20, -58], [34, -58]], legs: [-10, 26] }, { k: "post", x: -24, top: -150, w: 10 }, { k: "db" }],
  },
  {
    key: "landmine-press", name: "Landmine press", group: "Presses", equipment: ["barbell"],
    aliases: ["landmine shoulder press", "single arm landmine press"],
    cues: ["Bar end at your shoulder", "Press up and forward", "Brace, don't lean back"],
    anchor: "heel",
    keys: [
      { t: 172, handIK: [34, -188], uaF: 0, faF: 0, handIKF: null },
      { t: 166, handIK: [100, -222], uaF: 0, faF: 0, handIKF: null },
    ],
    props: [{ k: "landmine", pivot: [170, -4] }],
  },
  {
    key: "dips", name: "Dips", group: "Presses", equipment: ["bodyweight"],
    aliases: ["parallel bar dips", "chest dips", "tricep dips", "triceps dips", "assisted dips", "dip"],
    cues: ["Start with arms locked", "Lower until shoulders are just below elbows", "Lean slightly forward"],
    anchor: "hand", at: [0, -200], feetRel: true,
    keys: [
      { t: 176, th: -10, sh: -60, ua: 2, fa: 2 },
      { t: 160, th: -6, sh: -70, ua: -122, fa: -4 },
    ],
    props: [{ k: "pullbar", at: [0, -200], stand: true }],
  },
  {
    key: "bench-dips", name: "Bench dips", group: "Presses", equipment: ["bench"],
    aliases: ["bench dip", "tricep bench dips"],
    cues: ["Hands on the bench edge", "Hips close to the bench", "Bend elbows straight back"],
    anchor: "hand", at: [0, -54],
    keys: [
      { t: 176, footIK: [132, -9], ft: 150, ua: -14, fa: -14 },
      { t: 176, footIK: [132, -9], ft: 150, ua: -108, fa: -10 },
    ],
    props: [{ k: "bench", pad: [[-90, -50], [6, -50]], legs: [-80, -4] }],
  },
  {
    key: "chair-dips", name: "Chair dips", group: "Presses", equipment: ["bodyweight"],
    aliases: ["chair dip"],
    cues: ["Sturdy chair against a wall", "Knees bent, feet flat", "Lower until elbows reach 90°"],
    anchor: "hand", at: [0, -54],
    keys: [
      { t: 178, footIK: [84, -7], ua: -14, fa: -14 },
      { t: 178, footIK: [84, -7], ua: -108, fa: -10 },
    ],
    props: [{ k: "box", x1: -60, x2: 6, h: 50 }, { k: "post", x: -56, top: -120, w: 8 }],
  },
  {
    key: "dumbbell-fly", name: "Dumbbell fly", group: "Presses", equipment: ["dumbbell", "bench"],
    aliases: ["db fly", "dumbbell flye", "chest fly", "dumbbell floor fly", "flat fly"],
    cues: ["Soft bend in the elbows", "Open wide like hugging a tree", "Stop when you feel a stretch"],
    anchor: "hip", at: [0, -76], projected: true,
    keys: [
      { t: -90, footIK: [62, -7], ua: 182, fa: 192 },
      { t: -90, footIK: [62, -7], ua: 165, uaS: 0.35, fa: 190, faS: 0.4 },
    ],
    props: [{ k: "bench", pad: [[-130, -60], [24, -60]], legs: [-110, 4] }, { k: "db" }],
  },
  {
    key: "cable-fly", name: "Cable fly", group: "Presses", equipment: ["cable"], view: "front",
    aliases: ["cable crossover", "cable chest fly", "standing cable fly", "cable flye"],
    cues: ["Slight forward lean", "Soft elbows, sweep hands together", "Squeeze, then open slowly"],
    anchor: "heel",
    keys: [
      { th: 6, sh: 6, ua: 105, fa: 98 },
      { th: 6, sh: 6, ua: 22, fa: -12 },
    ],
    props: [{ k: "cable", from: [150, -240] }, { k: "cable", from: [-150, -240], hand: "far", post: true }],
  },
  {
    key: "machine-fly", name: "Machine fly", group: "Presses", equipment: ["machine"], view: "front",
    aliases: ["pec deck", "pec dec", "machine chest fly", "butterfly machine"],
    cues: ["Elbows slightly bent", "Bring the handles together in front", "Open slowly to a stretch"],
    anchor: "hip", at: [0, -76],
    keys: [
      { th: 20, sh: -14, ua: 92, fa: 170 },
      { th: 20, sh: -14, ua: 60, uaS: 0.8, fa: 160 },
    ],
    props: [{ k: "post", x: 0, top: -230, w: 30 }, { k: "seat", at: [0, -66], w: 60 }],
  },
  {
    key: "machine-chest-press", name: "Machine chest press", group: "Presses", equipment: ["machine"],
    aliases: ["chest press machine", "seated chest press", "chest press", "hammer strength press"],
    cues: ["Handles at mid-chest", "Press straight out", "Don't let your shoulders roll forward"],
    anchor: "hip", at: [0, -72],
    keys: [
      { t: 186, th: 88, sh: -6, handIK: [24, -140] },
      { t: 186, th: 88, sh: -6, handIK: [94, -142] },
    ],
    props: [{ k: "bench", pad: [[-20, -58], [34, -58]], legs: [-10, 26] }, { k: "post", x: -26, top: -190, w: 12 }, { k: "lever", pivot: [70, -230], to: "hand", pad: false }],
  },

  // ── Pulls ─────────────────────────────────────────────────────────────────
  {
    key: "pull-up", name: "Pull-up", group: "Pulls", equipment: ["pullup_bar"],
    aliases: ["pull ups", "pullup", "pullups", "assisted pull-up", "assisted pull up", "wide grip pull up", "band assisted pull up"],
    cues: ["Start from a dead hang", "Pull your chest to the bar", "Lower all the way, slowly"],
    anchor: "hand", at: [0, -330], feetRel: true,
    keys: [
      { t: 178, th: 6, sh: -10, ua: 174, fa: 176 },
      { t: 190, th: 22, sh: -12, ua: 24, fa: 172 },
    ],
    props: [{ k: "pullbar", at: [0, -330] }],
  },
  {
    key: "chin-up", name: "Chin-up", group: "Pulls", equipment: ["pullup_bar"],
    aliases: ["chin ups", "chinup", "chinups", "underhand pull up"],
    cues: ["Palms facing you", "Elbows drive down to your ribs", "Chin over the bar"],
    anchor: "hand", at: [0, -330], feetRel: true,
    keys: [
      { t: 180, th: 10, sh: -40, ua: 176, fa: 178 },
      { t: 184, th: 16, sh: -50, ua: 12, fa: 168 },
    ],
    props: [{ k: "pullbar", at: [0, -330] }],
  },
  {
    key: "lat-pulldown", name: "Lat pulldown", group: "Pulls", equipment: ["cable", "machine"],
    aliases: ["lat pull down", "pulldown", "wide grip pulldown", "cable pulldown", "close grip pulldown"],
    cues: ["Thighs locked under the pad", "Pull the bar to your upper chest", "Elbows down and back"],
    anchor: "hip", at: [0, -72],
    keys: [
      { t: 184, th: 86, sh: -10, handIK: [6, -226] },
      { t: 194, th: 86, sh: -10, handIK: [4, -134] },
    ],
    props: [
      { k: "bench", pad: [[-24, -58], [30, -58]], legs: [-14, 20] },
      { k: "pad", at: [46, -92], r: 8 },
      { k: "cable", from: [6, -300], post: false },
      { k: "post", x: -40, top: -310, w: 12 },
      { k: "rail", from: [-40, -306], to: [10, -306] },
    ],
  },
  {
    key: "band-pulldown", name: "Band pulldown", group: "Pulls", equipment: ["band"],
    aliases: ["resistance band pulldown", "band lat pulldown", "kneeling band pulldown"],
    cues: ["Band anchored high", "Pull elbows down to your sides", "Slow on the way up"],
    anchor: "knee", at: [0, -8],
    keys: [
      { t: 176, th: 0, sh: -90, ft: -96, handIK: [26, -235] },
      { t: 182, th: 0, sh: -90, ft: -96, handIK: [24, -150] },
    ],
    props: [{ k: "band", from: [40, -320] }],
  },
  {
    key: "seated-cable-row", name: "Seated cable row", group: "Pulls", equipment: ["cable"],
    aliases: ["cable row", "seated row", "low row", "seated machine row", "machine row", "row machine"],
    cues: ["Sit tall, knees soft", "Pull the handle to your belly", "Squeeze shoulder blades, then reach"],
    anchor: "hip", at: [0, -30],
    keys: [
      { t: 156, footIK: [120, -40], ft: 120, handIK: [116, -96] },
      { t: 190, footIK: [120, -40], ft: 120, handIK: [36, -84] },
    ],
    props: [
      { k: "bench", pad: [[-40, -14], [170, -14]], legs: [-30, 160] },
      { k: "rail", from: [140, -30], to: [140, -70] },
      { k: "cable", from: [178, -70], post: false },
      { k: "post", x: 184, top: -120, w: 12 },
    ],
  },
  {
    key: "barbell-row", name: "Barbell row", group: "Pulls", equipment: ["barbell"],
    aliases: ["bent over row", "bent-over row", "barbell bent over row", "pendlay row", "t-bar row", "t bar row"],
    cues: ["Hinge to about 45°", "Pull the bar to your lower ribs", "Keep your back still"],
    anchor: "heel",
    keys: [
      { t: 112, th: 36, sh: -12, handIK: [32, -58] },
      { t: 112, th: 36, sh: -12, handIK: [10, -98] },
    ],
    props: [{ k: "bar", r: 20 }],
  },
  {
    key: "dumbbell-row", name: "Dumbbell row", group: "Pulls", equipment: ["dumbbell", "bench"],
    aliases: ["one arm dumbbell row", "single arm row", "db row", "one-arm row", "single-arm dumbbell row", "kroc row"],
    cues: ["Hand and knee on the bench", "Pull the dumbbell to your hip", "Don't twist your torso"],
    anchor: "kneeF", at: [-25, -63],
    keys: [
      { t: 96, thF: 0, shF: -90, ftF: -92, footIK: [-36, -7], footIKF: null, handIK: [50, -46], handIKF: [52, -60] },
      { t: 96, thF: 0, shF: -90, ftF: -92, footIK: [-36, -7], footIKF: null, handIK: [18, -116], handIKF: [52, -60] },
    ],
    props: [{ k: "bench", pad: [[-70, -55], [90, -55]], legs: [-60, 80] }, { k: "db", hand: "near" }],
  },
  {
    key: "chest-supported-row", name: "Chest-supported row", group: "Pulls", equipment: ["dumbbell", "bench"],
    aliases: ["chest supported row", "incline dumbbell row", "chest supported dumbbell row", "seal row", "incline row"],
    cues: ["Chest stays on the pad", "Pull elbows back past your ribs", "Lower all the way"],
    anchor: "hip", at: [0, -110],
    keys: [
      { t: 122, footIK: [-62, -17], ft: 70, handIK: [64, -62] },
      { t: 122, footIK: [-62, -17], ft: 70, handIK: [34, -130] },
    ],
    props: [{ k: "bench", pad: [[-6, -90], [72, -140]], legs: [6, 50] }, { k: "db" }],
  },
  {
    key: "inverted-row", name: "Inverted row", group: "Pulls", equipment: ["bodyweight"],
    aliases: ["table row", "bodyweight row", "australian pull up", "ring row", "trx row"],
    cues: ["Body straight, heels down", "Pull your chest to the bar", "Lower with control"],
    anchor: "heel",
    keys: [
      { t: -110, th: 70, sh: 70, ft: 170, handIK: [-191, -163] },
      { t: -126, th: 54, sh: 54, ft: 154, handIK: [-191, -163] },
    ],
    props: [{ k: "pullbar", at: [-191, -163], stand: true }],
  },
  {
    key: "face-pull", name: "Face pull", group: "Pulls", equipment: ["cable", "band"],
    aliases: ["cable face pull", "band face pull", "rope face pull"],
    cues: ["Rope at face height", "Pull to your eyes, elbows high", "Squeeze your upper back"],
    anchor: "heel",
    keys: [
      { t: 178, handIK: [94, -214] },
      { t: 184, handIK: [26, -226] },
    ],
    props: [{ k: "cable", from: [190, -226] }],
  },
  {
    key: "straight-arm-pulldown", name: "Straight-arm pulldown", group: "Pulls", equipment: ["cable"],
    aliases: ["straight arm pulldown", "straight-arm pushdown", "lat pushdown", "cable pullover"],
    cues: ["Hinge slightly, arms long", "Sweep the bar down to your thighs", "Keep elbows nearly straight"],
    anchor: "heel",
    keys: [
      { t: 160, th: 12, sh: -6, ua: 148, fa: 158 },
      { t: 160, th: 12, sh: -6, ua: 18, fa: 24 },
    ],
    props: [{ k: "cable", from: [150, -280] }],
  },
  {
    key: "shrug", name: "Shrug", group: "Pulls", equipment: ["dumbbell", "barbell"],
    aliases: ["shrugs", "dumbbell shrug", "barbell shrug", "trap shrug"],
    cues: ["Arms long and loose", "Lift shoulders straight to your ears", "Pause, then lower"],
    anchor: "heel",
    keys: [{ ...STAND, ua: 2, fa: 4 }, { ...STAND, ua: 2, fa: 4, shy: 14 }],
    props: [{ k: "db", hand: "near" }],
  },
  {
    key: "band-row", name: "Band row", group: "Pulls", equipment: ["band"],
    aliases: ["resistance band row", "standing band row", "cable standing row", "standing cable row"],
    cues: ["Band anchored at chest height", "Pull elbows back past your ribs", "Stand tall"],
    anchor: "heel",
    keys: [
      { t: 180, th: 10, sh: -8, handIK: [96, -156] },
      { t: 182, th: 10, sh: -8, handIK: [24, -140] },
    ],
    props: [{ k: "band", from: [190, -150] }],
  },

  // ── Arms ──────────────────────────────────────────────────────────────────
  {
    key: "barbell-curl", name: "Barbell curl", group: "Arms", equipment: ["barbell"],
    aliases: ["bb curl", "ez bar curl", "ez-bar curl", "standing barbell curl", "biceps curl barbell"],
    cues: ["Elbows stay at your sides", "Curl without swinging", "Lower all the way down"],
    anchor: "heel",
    keys: [{ ...STAND, ua: 4, fa: 6 }, { ...STAND, ua: 10, fa: 148 }],
    props: [{ k: "bar", r: 16 }],
  },
  {
    key: "dumbbell-curl", name: "Dumbbell curl", group: "Arms", equipment: ["dumbbell", "band"],
    aliases: ["db curl", "biceps curl", "bicep curl", "alternating dumbbell curl", "band curl", "incline dumbbell curl"],
    cues: ["Elbows pinned to your sides", "Squeeze at the top", "Lower slowly"],
    anchor: "heel",
    keys: [{ ...STAND, ua: 2, fa: 6 }, { ...STAND, ua: 6, fa: 150 }],
    props: [{ k: "db", hand: "near" }],
  },
  {
    key: "hammer-curl", name: "Hammer curl", group: "Arms", equipment: ["dumbbell"],
    aliases: ["hammer curls", "dumbbell hammer curl", "rope hammer curl", "cross body hammer curl"],
    cues: ["Thumbs up, palms facing in", "Elbows still", "Lower under control"],
    anchor: "heel",
    keys: [{ ...STAND, ua: 2, fa: 6 }, { ...STAND, ua: 8, fa: 148 }],
    props: [{ k: "db", hand: "near", long: true }],
  },
  {
    key: "cable-curl", name: "Cable curl", group: "Arms", equipment: ["cable"],
    aliases: ["cable bicep curl", "cable biceps curl", "rope curl"],
    cues: ["Step back so the cable pulls", "Elbows stay by your sides", "Squeeze at the top"],
    anchor: "heel",
    keys: [{ ...STAND, ua: 6, fa: 14 }, { ...STAND, ua: 8, fa: 146 }],
    props: [{ k: "cable", from: [110, -20] }],
  },
  {
    key: "preacher-curl", name: "Preacher curl", group: "Arms", equipment: ["dumbbell", "bench"],
    aliases: ["preacher curls", "machine curl", "ez bar preacher curl", "spider curl", "scott curl"],
    cues: ["Armpits snug on the pad", "Lower until arms are almost straight", "Curl without lifting your elbows"],
    anchor: "hip", at: [0, -72],
    keys: [
      { t: 168, th: 88, sh: -6, ua: 48, fa: 58, uaF: 48, faF: 58 },
      { t: 168, th: 88, sh: -6, ua: 48, fa: 186, uaF: 48, faF: 186 },
    ],
    props: [
      { k: "bench", pad: [[-24, -58], [30, -58]], legs: [-14, 20] },
      { k: "rail", from: [16, -122], to: [52, -94] },
      { k: "post", x: 36, top: -100, w: 8 },
      { k: "db", hand: "near" },
    ],
  },
  {
    key: "concentration-curl", name: "Concentration curl", group: "Arms", equipment: ["dumbbell", "bench"],
    aliases: ["concentration curls", "seated concentration curl"],
    cues: ["Elbow braced on your inner thigh", "Curl up toward your shoulder", "Lower all the way"],
    anchor: "hip", at: [0, -66],
    keys: [
      { t: 142, footIK: [64, -7], ua: 8, fa: 12 },
      { t: 142, footIK: [64, -7], ua: 8, fa: 150 },
    ],
    props: [{ k: "bench", pad: [[-40, -52], [20, -52]], legs: [-30, 10] }, { k: "db", hand: "near" }],
  },
  {
    key: "triceps-pushdown", name: "Triceps pushdown", group: "Arms", equipment: ["cable", "band"],
    aliases: ["tricep pushdown", "cable pushdown", "rope pushdown", "push-down", "pushdown", "band pushdown", "triceps push-down", "tricep extension cable"],
    cues: ["Elbows tucked at your sides", "Push down until arms are straight", "Only your forearms move"],
    anchor: "heel",
    keys: [
      { t: 172, th: 6, sh: -4, ua: 4, fa: 98 },
      { t: 172, th: 6, sh: -4, ua: 2, fa: 6 },
    ],
    props: [{ k: "cable", from: [70, -270] }],
  },
  {
    key: "overhead-cable-extension", name: "Overhead cable extension", group: "Arms", equipment: ["cable"],
    aliases: ["overhead triceps extension cable", "cable overhead extension", "overhead rope extension", "cable overhead tricep extension"],
    cues: ["Face away from the cable, lean forward", "Elbows point forward and stay put", "Straighten your arms fully"],
    anchor: "heel",
    keys: [
      { t: 152, th: 16, sh: -10, footIKF: [-50, -10], ftF: 70, ua: 150, fa: 292 },
      { t: 152, th: 16, sh: -10, footIKF: [-50, -10], ftF: 70, ua: 150, fa: 156 },
    ],
    props: [{ k: "cable", from: [-140, -200] }],
  },
  {
    key: "dumbbell-overhead-extension", name: "Dumbbell overhead triceps extension", group: "Arms", equipment: ["dumbbell"],
    aliases: ["overhead tricep extension", "dumbbell overhead extension", "dumbbell overhead triceps extension", "overhead triceps extension", "french press"],
    cues: ["Hold one dumbbell with both hands", "Elbows point up, close to your head", "Lower behind your head, then straighten"],
    anchor: "heel",
    keys: [
      { t: 180, ua: 172, fa: 312 },
      { t: 180, ua: 172, fa: 176 },
    ],
    props: [{ k: "db", hand: "near" }],
  },
  {
    key: "skull-crusher", name: "Skull crusher", group: "Arms", equipment: ["barbell", "bench"],
    aliases: ["skull crushers", "lying triceps extension", "lying tricep extension", "ez bar skull crusher", "dumbbell skull crusher"],
    cues: ["Upper arms angled slightly back", "Lower the bar toward your forehead", "Elbows stay still"],
    anchor: "hip", at: [0, -76],
    keys: [
      { t: -90, footIK: [62, -7], ua: 196, fa: 200 },
      { t: -90, footIK: [62, -7], ua: 196, fa: 326 },
    ],
    props: [{ k: "bench", pad: [[-130, -60], [24, -60]], legs: [-110, 4] }, { k: "bar", r: 16 }],
  },
  {
    key: "triceps-kickback", name: "Triceps kickback", group: "Arms", equipment: ["dumbbell", "cable"],
    aliases: ["kickback", "kickbacks", "dumbbell kickback", "cable kickback triceps", "tricep kickback"],
    cues: ["Hinge forward, upper arm by your side", "Straighten your arm back", "Pause, then bend"],
    anchor: "heel",
    keys: [
      { t: 108, th: 30, sh: -10, ua: -72, fa: 4 },
      { t: 108, th: 30, sh: -10, ua: -72, fa: -70 },
    ],
    props: [{ k: "db", hand: "near" }],
  },

  // ── Shoulders ─────────────────────────────────────────────────────────────
  {
    key: "lateral-raise", name: "Lateral raise", group: "Shoulders", equipment: ["dumbbell", "band"], view: "front",
    aliases: ["dumbbell lateral raise", "side raise", "side lateral raise", "lateral raises", "band lateral raise", "db lateral raise", "machine lateral raise"],
    cues: ["Slight bend in the elbows", "Lift out to shoulder height", "Lead with your elbows, not your hands"],
    anchor: "heel",
    keys: [
      { th: 3, sh: 3, ua: 8, fa: 14 },
      { th: 3, sh: 3, ua: 86, fa: 92 },
    ],
    props: [{ k: "db" }],
  },
  {
    key: "cable-lateral-raise", name: "Cable lateral raise", group: "Shoulders", equipment: ["cable"], view: "front",
    aliases: ["single arm cable lateral raise", "cable side raise"],
    cues: ["Cable crosses in front of you", "Raise out to shoulder height", "Lower slowly against the pull"],
    anchor: "heel",
    keys: [
      { th: 3, sh: 3, ua: -14, fa: -22, uaF: 40, faF: 120 },
      { th: 3, sh: 3, ua: 84, fa: 90, uaF: 40, faF: 120 },
    ],
    props: [{ k: "cable", from: [-90, -24] }, { k: "post", x: -96, top: -230, w: 12 }],
  },
  {
    key: "front-raise", name: "Front raise", group: "Shoulders", equipment: ["dumbbell", "plate", "cable"],
    aliases: ["dumbbell front raise", "plate front raise", "cable front raise", "front raises"],
    cues: ["Arms nearly straight", "Raise to eye height", "Don't swing your body"],
    anchor: "heel",
    keys: [{ ...STAND, ua: 6, fa: 10 }, { ...STAND, ua: 96, fa: 100 }],
    props: [{ k: "db", hand: "near" }],
  },
  {
    key: "rear-delt-fly", name: "Rear-delt fly", group: "Shoulders", equipment: ["dumbbell", "cable", "machine"],
    aliases: ["rear delt fly", "reverse fly", "bent over reverse fly", "dumbbell rear-delt fly", "reverse pec deck", "rear delt raise", "bent-over lateral raise"],
    cues: ["Hinge forward, back flat", "Lift arms out to the sides", "Squeeze between your shoulder blades"],
    anchor: "heel", projected: true,
    keys: [
      { t: 104, th: 30, sh: -10, ua: 2, fa: 8 },
      { t: 104, th: 30, sh: -10, ua: -20, uaS: 0.3, fa: -10, faS: 0.3 },
    ],
    props: [{ k: "db" }],
  },
  {
    key: "upright-row", name: "Upright row", group: "Shoulders", equipment: ["barbell", "dumbbell", "cable"],
    aliases: ["barbell upright row", "dumbbell upright row", "cable upright row"],
    cues: ["Hands about shoulder-width", "Pull up to chest height", "Elbows lead, higher than hands"],
    anchor: "heel",
    keys: [
      { ...STAND, handIK: [22, -114] },
      { ...STAND, handIK: [26, -184] },
    ],
    props: [{ k: "bar", r: 18 }],
  },
  {
    key: "prone-y-raise", name: "Prone Y-raise", group: "Shoulders", equipment: ["bodyweight", "mat"],
    aliases: ["y raise", "prone y raise", "y-raise", "superman y raise"],
    cues: ["Lie face down, arms in a Y", "Lift your arms, thumbs up", "Keep your neck long"],
    anchor: "hip", at: [0, -16],
    keys: [
      { t: 90, th: -90, sh: -90, ft: -80, ua: 94, fa: 94 },
      { t: 96, th: -90, sh: -90, ft: -80, ua: 112, fa: 112, h: 98 },
    ],
    props: [{ k: "mat", x1: -150, x2: 190 }],
  },

  // ── Leg machines ──────────────────────────────────────────────────────────
  {
    key: "leg-press", name: "Leg press", group: "Leg machines", equipment: ["machine"],
    aliases: ["machine leg press", "45 degree leg press", "seated leg press", "sled leg press"],
    cues: ["Lower back stays on the pad", "Lower until knees reach about 90°", "Push through your whole foot"],
    anchor: "hip", at: [0, -60],
    keys: [
      { t: -142, footIK: [46, -94], ft: -135, ua: 10, fa: 40 },
      { t: -142, footIK: [92, -138], ft: -135, ua: 10, fa: 40 },
    ],
    props: [
      { k: "rail", from: [62, -84], to: [168, -190] },
      { k: "bench", pad: [[-102, -150], [-16, -50], [26, -50]], legs: [-20, 16] },
      { k: "sled", to: "foot" },
    ],
  },
  {
    key: "leg-extension", name: "Leg extension", group: "Leg machines", equipment: ["machine"],
    aliases: ["leg extensions", "quad extension", "machine leg extension"],
    cues: ["Knees line up with the machine pivot", "Straighten your legs fully", "Lower slowly"],
    anchor: "hip", at: [0, -72], feetRel: true,
    keys: [
      { t: 176, th: 90, sh: -4, ua: 8, fa: 50 },
      { t: 176, th: 90, sh: 84, ua: 8, fa: 50 },
    ],
    props: [
      { k: "bench", pad: [[-24, -58], [56, -58]], legs: [-14, 46] },
      { k: "post", x: -30, top: -180, w: 12 },
      { k: "lever", pivot: [64, -72], to: "ankle" },
    ],
  },
  {
    key: "seated-leg-curl", name: "Seated leg curl", group: "Leg machines", equipment: ["machine"],
    aliases: ["seated ham curl", "seated hamstring curl", "leg curl", "hamstring curl", "machine leg curl"],
    cues: ["Pad just above your heels", "Curl your heels under the seat", "Return slowly"],
    anchor: "hip", at: [0, -72], feetRel: true,
    keys: [
      { t: 172, th: 90, sh: 84, ua: 8, fa: 50 },
      { t: 172, th: 90, sh: -26, ua: 8, fa: 50 },
    ],
    props: [
      { k: "bench", pad: [[-24, -58], [56, -58]], legs: [-14, 46] },
      { k: "post", x: -30, top: -180, w: 12 },
      { k: "pad", at: [44, -94], r: 8 },
      { k: "lever", pivot: [64, -72], to: "ankle" },
    ],
  },
  {
    key: "lying-leg-curl", name: "Lying leg curl", group: "Leg machines", equipment: ["machine"],
    aliases: ["lying hamstring curl", "prone leg curl", "lying ham curl"],
    cues: ["Hips pressed into the pad", "Curl your heels toward your glutes", "Lower all the way"],
    anchor: "hip", at: [0, -76], feetRel: true,
    keys: [
      { t: 92, th: -90, sh: -90, ua: 30, fa: 100 },
      { t: 92, th: -90, sh: -205, ua: 30, fa: 100 },
    ],
    props: [
      { k: "bench", pad: [[-120, -60], [110, -60]], legs: [-100, 90] },
      { k: "lever", pivot: [-66, -70], to: "ankle" },
    ],
  },
  {
    key: "standing-calf-raise", name: "Standing calf raise", group: "Leg machines", equipment: ["bodyweight", "dumbbell", "machine"],
    aliases: ["calf raise", "calf raises", "dumbbell calf raise", "single-leg calf raise", "machine calf raise", "smith calf raise"],
    cues: ["Rise as high as you can", "Pause at the top", "Lower your heels slowly"],
    anchor: "toe", at: [35, 0],
    keys: [
      { ...STAND, ft: 90, ua: 2, fa: 4 },
      { ...STAND, ft: 52, ua: 2, fa: 4 },
    ],
    props: [{ k: "db", hand: "near" }],
  },
  {
    key: "seated-calf-raise", name: "Seated calf raise", group: "Leg machines", equipment: ["machine", "dumbbell"],
    aliases: ["seated calf raises", "seated calf machine"],
    cues: ["Pad on top of your knees", "Push up onto the balls of your feet", "Stretch at the bottom"],
    anchor: "hip", at: [0, -72],
    keys: [
      { t: 176, footIK: [56, -7], ft: 94, ua: 40, fa: 60 },
      { t: 176, footIK: [65, -21], ft: 55, ua: 40, fa: 60 },
    ],
    props: [
      { k: "bench", pad: [[-24, -58], [30, -58]], legs: [-14, 20] },
      { k: "lever", pivot: [-40, -100], to: "knee" },
    ],
  },
  {
    key: "hip-abduction", name: "Hip abduction", group: "Leg machines", equipment: ["machine", "band", "cable"], view: "front",
    aliases: ["hip abductor", "abductor machine", "hip abduction machine", "standing hip abduction", "band hip abduction", "cable hip abduction", "side leg raise"],
    cues: ["Stand tall, hold on for balance", "Lift your leg out to the side", "Don't lean over"],
    anchor: "heelF", at: [-12, 0],
    keys: [
      { th: 2, sh: 2, thF: 2, shF: 2, ua: 10, fa: 0, uaF: 40, faF: 90 },
      { th: 36, sh: 36, thF: 2, shF: 2, ua: 10, fa: 0, uaF: 40, faF: 90 },
    ],
    props: [{ k: "post", x: -88, top: -200, w: 10 }],
  },

  // ── Core ──────────────────────────────────────────────────────────────────
  {
    key: "plank", name: "Plank", group: "Core", equipment: ["bodyweight", "mat"],
    aliases: ["forearm plank", "front plank", "elbow plank", "planks"],
    cues: ["Elbows under shoulders", "Squeeze glutes, ribs down", "Straight line, breathe steadily"],
    anchor: "toe", holds: [0.6, 0.6], dur: 4000,
    keys: [
      { t: 96, th: -84, sh: -84, ft: 18, ua: 0, fa: 90, h: 100 },
      { t: 97, th: -83, sh: -83, ft: 18, ua: 0, fa: 90, h: 100, arch: 1 },
    ],
    props: [{ k: "mat", x1: -20, x2: 270 }],
  },
  {
    key: "side-plank", name: "Side plank", group: "Core", equipment: ["bodyweight", "mat"], view: "front",
    aliases: ["side planks", "forearm side plank"],
    cues: ["Elbow under your shoulder", "Lift your hips into a straight line", "Don't let your hips sag"],
    anchor: "elbow", at: [76, -6],
    keys: [
      { t: 112, ua: 68, fa: 158, uaF: 30, faF: 10, th: 4, sh: 0, thF: -2, shF: 0 },
      { t: 98, ua: 82, fa: 172, uaF: 160, faF: 170, th: 4, sh: 0, thF: -2, shF: 0 },
    ],
    props: [{ k: "mat", x1: -180, x2: 120 }],
  },
  {
    key: "crunch", name: "Crunch", group: "Core", equipment: ["mat"],
    aliases: ["crunches", "ab crunch", "abdominal crunch", "decline crunch", "ab machine", "crunch machine"],
    cues: ["Lower back stays down", "Curl your ribs toward your hips", "Breathe out on the way up"],
    anchor: "hip", at: [0, -15], armsRel: true,
    keys: [
      { t: -90, footIK: [78, -7], ua: 12, fa: 14 },
      { t: -118, h: -128, footIK: [78, -7], ua: 14, fa: 16 },
    ],
    props: [{ k: "mat", x1: -120, x2: 120 }],
  },
  {
    key: "sit-up", name: "Sit-up", group: "Core", equipment: ["mat"],
    aliases: ["sit ups", "situp", "situps", "sit-ups"],
    cues: ["Feet anchored, knees bent", "Roll up one bit of spine at a time", "Lower slowly"],
    anchor: "hip", at: [0, -15], armsRel: true,
    keys: [
      { t: -92, footIK: [78, -7], ua: 40, fa: 175, uaS: 0.7, faS: 0.7 },
      { t: -194, footIK: [78, -7], ua: 40, fa: 175, uaS: 0.7, faS: 0.7, arch: 4 },
    ],
    props: [{ k: "mat", x1: -120, x2: 120 }],
  },
  {
    key: "hanging-leg-raise", name: "Hanging leg raise", group: "Core", equipment: ["pullup_bar"],
    aliases: ["hanging leg raises", "toes to bar", "captain's chair leg raise", "captains chair"],
    cues: ["Hang still, no swinging", "Raise straight legs to hip height", "Lower slowly"],
    anchor: "hand", at: [0, -330], feetRel: true,
    keys: [
      { t: 178, th: 4, sh: 4, ua: 176, fa: 176 },
      { t: 194, th: 92, sh: 92, ua: 168, fa: 170, arch: 3 },
    ],
    props: [{ k: "pullbar", at: [0, -330] }],
  },
  {
    key: "hanging-knee-raise", name: "Hanging knee raise", group: "Core", equipment: ["pullup_bar"],
    aliases: ["hanging knee raises", "knee raise", "knee raises"],
    cues: ["Hang from straight arms", "Bring knees up to your chest", "Lower without swinging"],
    anchor: "hand", at: [0, -330], feetRel: true,
    keys: [
      { t: 178, th: 4, sh: -2, ua: 176, fa: 176 },
      { t: 192, th: 112, sh: 6, ua: 170, fa: 172, arch: 4 },
    ],
    props: [{ k: "pullbar", at: [0, -330] }],
  },
  {
    key: "lying-leg-raise", name: "Lying leg raise", group: "Core", equipment: ["mat"],
    aliases: ["leg raises", "lying leg raises", "leg lift", "leg lifts"],
    cues: ["Lower back pressed down", "Legs straight, lift to vertical", "Lower slowly, don't drop"],
    anchor: "hip", at: [0, -15], feetRel: true,
    keys: [
      { t: -90, th: 96, sh: 96, ua: 92, fa: 92 },
      { t: -90, th: 176, sh: 176, ua: 92, fa: 92 },
    ],
    props: [{ k: "mat", x1: -130, x2: 150 }],
  },
  {
    key: "russian-twist", name: "Russian twist", group: "Core", equipment: ["plate", "dumbbell", "mat"],
    aliases: ["russian twists", "seated twist", "weighted russian twist"],
    cues: ["Lean back, chest up", "Turn your shoulders, not just your arms", "Touch the weight beside each hip"],
    anchor: "hip", at: [0, -14], feetRel: true, projected: true, holds: [0.1, 0.1, 0.1, 0.1], dur: 2400,
    keys: [
      { t: -146, th: 128, sh: 62, ua: 120, fa: 120 },
      { t: -150, th: 128, sh: 62, ua: 70, uaS: 0.7, fa: 70 },
      { t: -146, th: 128, sh: 62, ua: 120, fa: 120 },
      { t: -150, th: 128, sh: 62, ua: 160, uaS: 0.6, fa: 175, faS: 0.7 },
    ],
    props: [{ k: "mat", x1: -120, x2: 120 }, { k: "plate", r: 14 }],
  },
  {
    key: "dead-bug", name: "Dead bug", group: "Core", equipment: ["mat"],
    aliases: ["dead bugs", "deadbug"],
    cues: ["Lower back flat on the floor", "Reach opposite arm and leg out", "Move slowly, breathe out"],
    anchor: "hip", at: [0, -15], feetRel: true, farPhase: 0.5, farPhaseArms: 0.5, dur: 4000,
    keys: [
      { t: -90, th: 180, sh: 92, ua: 262, fa: 262 },
      { t: -90, th: 180, sh: 92, ua: 180, fa: 180 },
      { t: -90, th: 96, sh: 96, ua: 180, fa: 180 },
      { t: -90, th: 180, sh: 92, ua: 180, fa: 180 },
    ],
    props: [{ k: "mat", x1: -150, x2: 150 }],
  },
  {
    key: "bird-dog", name: "Bird dog", group: "Core", equipment: ["mat"],
    aliases: ["bird dogs", "birddog", "quadruped arm leg raise"],
    cues: ["Hands under shoulders, knees under hips", "Reach opposite arm and leg long", "Keep your hips level"],
    anchor: "hip", at: [0, -72], feetRel: true, farPhase: 0.5, farPhaseArms: 0.5, dur: 4000,
    keys: [
      { t: 104, th: 0, sh: -90, fp: 90, ua: 98, fa: 98 },
      { t: 104, th: 0, sh: -90, fp: 90, handIK: [72, -4] },
      { t: 104, th: -88, sh: -88, fp: 90, handIK: [72, -4] },
      { t: 104, th: 0, sh: -90, fp: 90, handIK: [72, -4] },
    ],
    props: [{ k: "mat", x1: -110, x2: 140 }],
  },
  {
    key: "mountain-climber", name: "Mountain climber", group: "Core", equipment: ["bodyweight"],
    aliases: ["mountain climbers"],
    cues: ["Hands under shoulders", "Drive knees toward your chest", "Keep your hips low"],
    anchor: "hand", at: [180, -4], farPhase: 0.5, dur: 900, holds: [0.05, 0.05],
    keys: [
      { t: 108, footIK: [0, -28], ft: 20, ua: 0, fa: 0 },
      { t: 108, footIK: [106, -42], ft: 40, ua: 0, fa: 0 },
    ],
  },
  {
    key: "ab-wheel", name: "Ab wheel rollout", group: "Core", equipment: ["ab_wheel"],
    aliases: ["ab wheel", "ab roller", "rollout", "ab rollout", "barbell rollout"],
    cues: ["Start on your knees", "Roll out with a flat back", "Pull back with your abs, not your hips"],
    anchor: "knee", at: [0, -8], feetRel: true,
    keys: [
      { t: 115, th: 20, sh: -135, handIK: [46, -16] },
      { t: 97, th: -55, sh: -165, handIK: [190, -16] },
    ],
    props: [{ k: "wheel" }],
  },
  {
    key: "cable-crunch", name: "Cable crunch", group: "Core", equipment: ["cable"],
    aliases: ["kneeling cable crunch", "rope crunch"],
    cues: ["Kneel, rope by your head", "Curl your ribs down toward your hips", "Hips stay still"],
    anchor: "knee", at: [0, -8], armsRel: true,
    keys: [
      { t: 168, th: 6, sh: -90, ft: -96, ua: 120, fa: 268 },
      { t: 112, th: 26, sh: -90, ft: -96, ua: 120, fa: 268, arch: 6 },
    ],
    props: [{ k: "cable", from: [60, -300] }],
  },
  {
    key: "pallof-press", name: "Pallof press", group: "Core", equipment: ["cable", "band"],
    aliases: ["pallof", "band pallof press", "anti-rotation press", "cable pallof press"],
    cues: ["Stand side-on to the cable", "Press straight out from your chest", "Don't let it twist you"],
    anchor: "heel",
    keys: [
      { t: 180, th: 12, sh: -10, handIK: [30, -150] },
      { t: 180, th: 12, sh: -10, handIK: [92, -152] },
    ],
    props: [{ k: "cable", from: [20, -152], post: false }],
  },
  {
    key: "bicycle-crunch", name: "Bicycle crunch", group: "Core", equipment: ["mat"],
    aliases: ["bicycle crunches", "bicycles", "bicycle kicks"],
    cues: ["Shoulders off the floor", "Elbow toward the opposite knee", "Fully straighten the other leg"],
    anchor: "hip", at: [0, -15], feetRel: true, farPhase: 0.5, dur: 1800, armsRel: true, projected: true,
    keys: [
      { t: -116, th: 148, sh: 72, ua: 150, uaS: 0.6, fa: 280, faS: 0.6 },
      { t: -116, th: 102, sh: 102, ua: 150, uaS: 0.6, fa: 280, faS: 0.6 },
    ],
    props: [{ k: "mat", x1: -130, x2: 150 }],
  },
  {
    key: "hollow-hold", name: "Hollow hold", group: "Core", equipment: ["mat"],
    aliases: ["hollow body hold", "hollow rock", "hollow body"],
    cues: ["Lower back glued to the floor", "Arms and legs long, just off the floor", "Breathe, don't hold your breath"],
    anchor: "hip", at: [0, -15], feetRel: true, holds: [0.5, 0.5], dur: 3600,
    keys: [
      { t: -110, th: 108, sh: 108, ua: 240, fa: 240, fp: 30 },
      { t: -112, th: 110, sh: 110, ua: 242, fa: 242, fp: 30 },
    ],
    props: [{ k: "mat", x1: -170, x2: 160 }],
  },
  {
    key: "flutter-kicks", name: "Flutter kicks", group: "Core", equipment: ["mat"],
    aliases: ["flutter kick", "scissor kicks"],
    cues: ["Lower back down", "Small quick kicks", "Legs straight, toes pointed"],
    anchor: "hip", at: [0, -15], feetRel: true, farPhase: 0.5, dur: 900, holds: [0.05, 0.05],
    keys: [
      { t: -96, th: 100, sh: 100, ua: 92, fa: 92, fp: 30 },
      { t: -96, th: 122, sh: 122, ua: 92, fa: 92, fp: 30 },
    ],
    props: [{ k: "mat", x1: -130, x2: 150 }],
  },

  // ── Conditioning / cardio ─────────────────────────────────────────────────
  {
    key: "burpee", name: "Burpee", group: "Conditioning", equipment: ["bodyweight"],
    aliases: ["burpees"],
    cues: ["Hands down, jump feet back", "Chest to the floor (or just a plank)", "Jump feet in, then jump up"],
    anchor: "toe", at: [35, 0], dur: 3600, holds: [0.15, 0.1, 0.15, 0.05, 0.05],
    keys: [
      { ...STAND },
      { t: 116, th: 104, sh: -42, handIK: [70, -4] },
      { t: 110, th: -70, sh: -70, ft: 20, handIK: [70, -4], at: [-112, 0] },
      { t: 116, th: 104, sh: -42, handIK: [70, -4] },
      { t: 180, th: -2, sh: -2, ft: 45, ua: 165, fa: 172, at: [35, -30] },
    ],
  },
  {
    key: "jumping-jacks", name: "Jumping jacks", group: "Conditioning", equipment: ["bodyweight"], view: "front",
    aliases: ["jumping jack", "star jumps"],
    cues: ["Land softly on the balls of your feet", "Arms all the way up", "Keep a steady rhythm"],
    anchor: "heel", dur: 1400, holds: [0.1, 0.1],
    keys: [
      { th: 2, sh: 0, ua: 8, fa: 12 },
      { th: 16, sh: 14, ua: 160, fa: 172, dy: -10 },
    ],
  },
  {
    key: "high-knees", name: "High knees", group: "Conditioning", equipment: ["bodyweight"],
    aliases: ["high knee", "running in place", "high knee run"],
    cues: ["Knees up to hip height", "Stay on the balls of your feet", "Pump your arms"],
    anchor: "hip", at: [0, -140], farPhase: 0.5, farPhaseArms: 0.5, dur: 760, holds: [0.05, 0.05],
    keys: [
      { t: 178, th: 92, sh: -10, ft: 60, ua: -40, fa: 50 },
      { t: 178, th: 0, sh: 0, ft: 70, ua: 40, fa: 120, dy: -4 },
    ],
  },
  {
    key: "jump-rope", name: "Jump rope", group: "Conditioning", equipment: ["jump_rope"],
    aliases: ["skipping", "skipping rope", "jumping rope", "skip rope"],
    cues: ["Small hops on the balls of your feet", "Turn the rope with your wrists", "Elbows close to your sides"],
    anchor: "toe", at: [35, 0], dur: 760, holds: [0.1, 0.1],
    keys: [
      { t: 180, th: 4, sh: -6, ft: 62, ua: -6, fa: 70 },
      { t: 180, th: 0, sh: -2, ft: 50, ua: -6, fa: 76, dy: -14 },
    ],
    props: [{ k: "rope" }],
  },
  {
    key: "box-jump", name: "Box jump", group: "Conditioning", equipment: ["box"],
    aliases: ["box jumps"],
    cues: ["Swing your arms and jump", "Land softly with bent knees", "Stand tall, then step down"],
    anchor: "toe", at: [35, 0], dur: 3200, holds: [0.2, 0.1, 0, 0.1, 0.25, 0],
    keys: [
      { ...STAND },
      { t: 128, th: 60, sh: -26, ua: -60, fa: -50 },
      { t: 150, th: 108, sh: -50, ft: 70, ua: 120, fa: 130, at: [92, -90] },
      { t: 140, th: 90, sh: -30, ua: 80, fa: 90, anchor: "heel", at: [72, -56] },
      { t: 180, th: 0, sh: 0, anchor: "heel", at: [72, -56] },
      { t: 176, th: 20, sh: -30, ft: 70, ua: 10, fa: 20, anchor: "heel", at: [30, -60] },
    ],
    props: [{ k: "box", x1: 56, x2: 130, h: 56 }],
  },
  {
    key: "bear-crawl", name: "Bear crawl", group: "Conditioning", equipment: ["bodyweight"],
    aliases: ["bear crawls", "bear plank"],
    cues: ["Knees an inch off the floor", "Move opposite hand and foot together", "Keep your back flat"],
    anchor: "hip", at: [0, -76], farPhase: 0.5, farPhaseArms: 0.5, dur: 1400, holds: [0.1, 0.05, 0.1, 0.05],
    keys: [
      { t: 104, footIK: [-40, -24], ft: 30, handIK: [72, -4] },
      { t: 104, footIK: [-30, -38], ft: 30, handIK: [84, -22] },
      { t: 104, footIK: [-40, -24], ft: 30, handIK: [72, -4] },
      { t: 104, footIK: [-40, -24], ft: 30, handIK: [72, -4] },
    ],
  },
  {
    key: "treadmill-walk", name: "Treadmill walk", group: "Conditioning", equipment: ["machine"],
    aliases: ["treadmill", "incline walk", "incline treadmill walk", "treadmill incline walk", "walking treadmill"],
    cues: ["Stand tall, don't hold the rails", "Heel down first, roll through", "Easy arm swing"],
    anchor: "hip", at: [0, -142], farPhase: 0.5, farPhaseArms: 0.5, dur: 1300, holds: [0, 0, 0, 0],
    keys: [
      { t: 180, th: 24, sh: 18, ft: 108, ua: -18, fa: -8, dy: 2 },
      { t: 180, th: 2, sh: 0, ft: 90, ua: -4, fa: 6, dy: -2 },
      { t: 180, th: -20, sh: -26, ft: 64, ua: 18, fa: 30, dy: 2 },
      { t: 180, th: 22, sh: -36, ft: 90, ua: 4, fa: 14, dy: -1 },
    ],
    props: [{ k: "treadmill", x1: -110, x2: 120 }],
  },
  {
    key: "walk", name: "Brisk walk", group: "Conditioning", equipment: ["bodyweight"],
    aliases: ["brisk walk", "walking", "walk", "power walk", "outdoor walk"],
    cues: ["Stand tall", "Quick, light steps", "Swing your arms"],
    anchor: "hip", at: [0, -137], farPhase: 0.5, farPhaseArms: 0.5, dur: 1200, holds: [0, 0, 0, 0],
    keys: [
      { t: 180, th: 26, sh: 20, ft: 108, ua: -22, fa: -6, dy: 2 },
      { t: 180, th: 2, sh: 0, ft: 90, ua: -4, fa: 10, dy: -2 },
      { t: 180, th: -22, sh: -28, ft: 64, ua: 22, fa: 44, dy: 2 },
      { t: 180, th: 24, sh: -38, ft: 90, ua: 4, fa: 20, dy: -1 },
    ],
  },
  {
    key: "treadmill-run", name: "Treadmill run", group: "Conditioning", equipment: ["machine"],
    aliases: ["running", "run", "jog", "jogging", "treadmill run", "treadmill jog", "sprint", "sprints"],
    cues: ["Slight forward lean", "Land under your hips", "Relaxed shoulders, elbows at 90°"],
    anchor: "hip", at: [0, -146], farPhase: 0.5, farPhaseArms: 0.5, dur: 760, holds: [0, 0, 0, 0],
    keys: [
      { t: 172, th: 30, sh: 6, ft: 96, ua: -40, fa: 48, dy: 3 },
      { t: 172, th: 0, sh: -14, ft: 80, ua: -10, fa: 80, dy: 5 },
      { t: 172, th: -30, sh: -60, ft: 50, ua: 30, fa: 116, dy: -6 },
      { t: 172, th: 52, sh: -70, ft: 70, ua: 0, fa: 90, dy: -8 },
    ],
    props: [{ k: "treadmill", x1: -120, x2: 130 }],
  },
  {
    key: "rowing-machine", name: "Rowing machine", group: "Conditioning", equipment: ["machine"],
    aliases: ["rower", "rowing", "row erg", "erg", "indoor rowing", "concept 2"],
    cues: ["Legs, then lean back, then arms", "Handle to your lower ribs", "Arms, body, then knees on the way back"],
    anchor: "hip", dur: 3000, holds: [0.1, 0, 0.15, 0],
    keys: [
      { t: 150, footIK: [100.7, -30.6], ft: 135, handIK: [168, -86], at: [48, -56] },
      { t: 178, footIK: [100.7, -30.6], ft: 135, handIK: [62, -92], at: [-23, -56] },
      { t: 202, footIK: [100.7, -30.6], ft: 135, handIK: [-6, -96], at: [-23, -56] },
      { t: 196, footIK: [100.7, -30.6], ft: 135, handIK: [56, -98], at: [-23, -56] },
    ],
    props: [
      { k: "rower", x1: -80, x2: 200, fly: [190, -64], y: -34 },
      { k: "seat", at: "hip", w: 36 },
      { k: "rail", from: [112, -12], to: [120, -40] },
      { k: "cable", from: [190, -64], post: false },
    ],
  },
  {
    key: "cycling", name: "Cycling", group: "Conditioning", equipment: ["machine"],
    aliases: ["stationary bike", "exercise bike", "spin bike", "bike", "spin class", "cycle", "assault bike", "air bike"],
    cues: ["Seat at hip height", "Push and pull in smooth circles", "Relax your upper body"],
    anchor: "hip", at: [-40, -122], dur: 1100, holds: [0, 0],
    keys: [
      { t: 142, footIK: [30, -50], footIKF: [30, -50], handIK: [74, -146] },
      { t: 142, footIK: [30, -50], footIKF: [30, -50], handIK: [74, -146] },
    ],
    dyn: (t, p) => {
      const c: P = [30, -42];
      return { ...p, footIK: crank(t, c, 24, 0), footIKF: crank(t, c, 24, 0.5), ft: 96 + Math.sin(t * Math.PI * 2) * 12, ftF: 96 - Math.sin(t * Math.PI * 2) * 12 };
    },
    props: [{ k: "bike", crank: [30, -42], seat: [-40, -108], bars: [80, -150] }],
  },
  {
    key: "battle-ropes", name: "Battle ropes", group: "Conditioning", equipment: ["machine"],
    aliases: ["battle rope", "battle rope waves", "rope waves"],
    cues: ["Half squat, chest up", "Fast alternating waves", "Keep breathing"],
    anchor: "heel", farPhaseArms: 0.5, dur: 700, holds: [0.05, 0.05],
    keys: [
      { t: 156, th: 52, sh: -22, ua: 40, fa: 96 },
      { t: 156, th: 52, sh: -22, ua: 24, fa: 52 },
    ],
    props: [{ k: "battle", to: [260, -4] }],
  },
  {
    key: "kettlebell-clean", name: "Kettlebell clean", group: "Conditioning", equipment: ["kettlebell"],
    aliases: ["kb clean", "kettlebell cleans", "dumbbell clean", "power clean", "hang clean"],
    cues: ["Hike the bell back", "Snap your hips, keep the bell close", "Catch it softly at your shoulder"],
    anchor: "heel", dur: 2200, holds: [0.1, 0, 0.3],
    keys: [
      { t: 118, th: 38, sh: -12, ua: -22, fa: -26, uaF: 4, faF: 10 },
      { t: 182, th: 0, sh: 0, ua: -50, fa: 60, uaF: 4, faF: 10 },
      { t: 180, th: 0, sh: 0, ua: 10, fa: 160, uaF: 4, faF: 10 },
    ],
    props: [{ k: "kb", swing: false }],
  },
  {
    key: "thruster", name: "Thruster", group: "Conditioning", equipment: ["barbell", "dumbbell"],
    aliases: ["thrusters", "dumbbell thruster", "barbell thruster", "squat to press"],
    cues: ["Front squat down", "Drive up hard", "Use the momentum to press overhead"],
    anchor: "heel", dur: 2600, holds: [0.2, 0.15, 0.2],
    keys: [
      { t: 180, handIK: [26, -196] },
      { t: 158, th: 98, sh: -42, handIK: [44, -126] },
      { t: 180, handIK: [10, -292] },
    ],
    props: [{ k: "bar", r: 22 }],
  },
  {
    key: "farmer-carry", name: "Farmer carry", group: "Conditioning", equipment: ["dumbbell", "kettlebell"],
    aliases: ["farmers carry", "farmer's carry", "farmer walk", "farmers walk", "suitcase carry"],
    cues: ["Heavy weights at your sides", "Stand tall, shoulders back", "Short, steady steps"],
    anchor: "hip", at: [0, -138], farPhase: 0.5, dur: 1300, holds: [0, 0, 0, 0],
    keys: [
      { t: 180, th: 20, sh: 14, ft: 104, ua: 0, fa: 2, dy: 2 },
      { t: 180, th: 2, sh: 0, ft: 90, ua: 0, fa: 2, dy: -2 },
      { t: 180, th: -16, sh: -22, ft: 66, ua: 0, fa: 2, dy: 2 },
      { t: 180, th: 18, sh: -30, ft: 90, ua: 0, fa: 2, dy: -1 },
    ],
    props: [{ k: "db", hand: "near" }],
  },

  // ── Mobility ──────────────────────────────────────────────────────────────
  {
    key: "cat-cow", name: "Cat-cow", group: "Mobility", equipment: ["mat"],
    aliases: ["cat cow", "cat camel", "cat-camel"],
    cues: ["Hands under shoulders, knees under hips", "Round your back up, chin down", "Then let your belly drop, look ahead"],
    anchor: "hip", at: [0, -72], feetRel: true, dur: 4000,
    keys: [
      { t: 104, th: 0, sh: -90, fp: 90, handIK: [72, -4], arch: 15, h: 55 },
      { t: 104, th: 0, sh: -90, fp: 90, handIK: [72, -4], arch: -12, h: 130 },
    ],
    props: [{ k: "mat", x1: -110, x2: 130 }],
  },
  {
    key: "hip-flexor-stretch", name: "Hip flexor stretch", group: "Mobility", equipment: ["mat"],
    aliases: ["kneeling hip flexor stretch", "half kneeling hip flexor stretch", "couch stretch", "lunge stretch"],
    cues: ["Back knee down, tuck your hips under", "Shift forward until the front of the hip stretches", "Reach the same-side arm up"],
    anchor: "kneeF", at: [-30, -8], dur: 4000, holds: [0.4, 0.8],
    keys: [
      { t: 180, thF: 0, shF: -90, ftF: -95, footIK: [44, -7], footIKF: null, ua: 4, fa: 10, uaF: 4, faF: 10 },
      { t: 182, thF: -26, shF: -90, ftF: -95, footIK: [44, -7], footIKF: null, ua: 4, fa: 10, uaF: 172, faF: 176 },
    ],
    props: [{ k: "mat", x1: -100, x2: 100 }],
  },
  {
    key: "hamstring-stretch", name: "Hamstring stretch", group: "Mobility", equipment: ["bodyweight"],
    aliases: ["standing hamstring stretch", "hamstring stretches", "toe touch"],
    cues: ["Front heel down, toes up", "Hinge from your hips, back flat", "Ease in, don't bounce"],
    anchor: "heelF", at: [0, 0], dur: 4000, holds: [0.4, 0.8],
    keys: [
      { t: 180, thF: 10, shF: -10, ftF: 90, footIK: [70, -10], footIKF: null, ft: 150, ua: 4, fa: 10 },
      { t: 122, thF: 18, shF: -16, ftF: 90, footIK: [70, -10], footIKF: null, ft: 150, ua: 30, fa: 34 },
    ],
  },
  {
    key: "childs-pose", name: "Child's pose", group: "Mobility", equipment: ["mat"],
    aliases: ["childs pose", "child pose", "balasana"],
    cues: ["Knees wide, big toes together", "Sit your hips back toward your heels", "Reach long and breathe"],
    anchor: "knee", at: [0, -8], feetRel: true, dur: 4400, holds: [0.4, 0.8],
    keys: [
      { t: 105, th: 0, sh: -90, fp: 90, handIK: [95, -4] },
      { t: 76, th: 66, sh: -91, fp: 90, handIK: [95, -4], h: 70, arch: 4 },
    ],
    props: [{ k: "mat", x1: -90, x2: 150 }],
  },
  {
    key: "worlds-greatest-stretch", name: "World's greatest stretch", group: "Mobility", equipment: ["bodyweight"],
    aliases: ["worlds greatest stretch", "world's greatest stretch", "lunge with rotation", "spiderman lunge with rotation"],
    cues: ["Long lunge, back knee up", "Hand down inside your front foot", "Rotate and reach the other arm to the sky"],
    anchor: "heel", dur: 4000, holds: [0.4, 0.6], projected: true,
    keys: [
      { t: 120, th: 98, sh: -16, footIKF: [-130, -24], ftF: 30, handIK: [52, -4], handIKF: [52, -4] },
      { t: 128, th: 98, sh: -16, footIKF: [-130, -24], ftF: 30, ua: 178, fa: 180, handIKF: [52, -4] },
    ],
  },
  {
    key: "thoracic-rotation", name: "Thoracic rotation", group: "Mobility", equipment: ["mat"],
    aliases: ["thread the needle", "t-spine rotation", "open book", "quadruped thoracic rotation", "thoracic spine rotation"],
    cues: ["On hands and knees", "Thread one arm under, then open it to the ceiling", "Follow your hand with your eyes"],
    anchor: "hip", at: [0, -72], feetRel: true, dur: 4000, projected: true,
    keys: [
      { t: 102, th: 0, sh: -90, fp: 90, ua: -40, uaS: 0.5, fa: -60, faS: 0.6, handIKF: [72, -4], h: 70 },
      { t: 104, th: 0, sh: -90, fp: 90, ua: 176, fa: 178, handIKF: [72, -4], h: 150 },
    ],
    props: [{ k: "mat", x1: -110, x2: 130 }],
  },
];

export const MOTION_BY_KEY: Record<string, MotionDef> = Object.fromEntries(MOTIONS.map((m) => [m.key, m]));
