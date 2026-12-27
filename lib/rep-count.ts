// Rep counter (test, v4.3). Pure maths: body joints from the phone's camera go
// in, reps come out. No video, no network, nothing saved. Works on the 33 joints
// of Google's pose tracker (x/y in the picture 0–1, plus a 3D guess in metres).
//
// Every move is one number that goes up and comes back once per rep (an elbow
// bending, a knee bending, the arms rising). A rep counts when that number has
// gone far enough and come most of the way back. After two reps "far enough"
// is judged against your own range, not a textbook one.

export type Joint = { x: number; y: number; z: number; visibility?: number };
export type Pose = { img: Joint[]; world: Joint[]; aspect: number }; // aspect = picture width / height

const S = [11, 12], E = [13, 14], W = [15, 16], H = [23, 24], K = [25, 26], A = [27, 28];
export const LINES: [number, number][] = [[15, 13], [13, 11], [11, 12], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];

const vis = (j: Joint | undefined) => j?.visibility ?? 0;
type P3 = { x: number; y: number; z: number };
const sub = (a: P3, b: P3): P3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const len = (a: P3) => Math.hypot(a.x, a.y, a.z) || 1e-6;
function between(a: P3, b: P3): number {
  const c = (a.x * b.x + a.y * b.y + a.z * b.z) / (len(a) * len(b));
  return (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
}
const at = (w: Joint[], a: number, b: number, c: number) => between(sub(w[a], w[b]), sub(w[c], w[b])); // angle at b

// Seen from the side the flat picture is steadier than the tracker's depth guess.
const flat = (p: Pose, a: number, b: number, c: number) => {
  const v = (i: number, j: number): P3 => ({ x: (p.img[i].x - p.img[j].x) * p.aspect, y: p.img[i].y - p.img[j].y, z: 0 });
  return between(v(a, b), v(c, b));
};

// One value per side, joined the way the move needs it.
type Join = "both" | "clear" | "max"; // average · the side the camera sees best · whichever leg is working
function sides(p: Pose, need: number[][], join: Join, f: (i: 0 | 1) => number): number | null {
  const seen = ([0, 1] as const).map((i) => Math.min(...need.map((n) => vis(p.img[n[i]]))));
  if (Math.max(...seen) < 0.4) return null;
  if (join === "clear") return f(seen[0] >= seen[1] ? 0 : 1);
  if (join === "max") return Math.max(f(0), f(1));
  if (seen[0] < 0.4) return f(1);
  if (seen[1] < 0.4) return f(0);
  return (f(0) + f(1)) / 2;
}
const angle = (p: Pose, side: boolean, a: number, b: number, c: number) => (side ? flat(p, a, b, c) : at(p.world, a, b, c));
const elbow = (join: Join) => (p: Pose) => sides(p, [S, E, W], join, (i) => 180 - angle(p, join === "clear", S[i], E[i], W[i]));
const knee = (join: Join) => (p: Pose) => sides(p, [H, K, A], join, (i) => 180 - angle(p, join === "max", H[i], K[i], A[i]));
const hipBend = (join: Join) => (p: Pose) => sides(p, [S, H, K], join, (i) => 180 - angle(p, true, S[i], H[i], K[i]));
const hipOpen = (join: Join) => (p: Pose) => sides(p, [S, H, K], join, (i) => angle(p, true, S[i], H[i], K[i]));
const armOut = (join: Join) => (p: Pose) => sides(p, [S, E, H], join, (i) => at(p.world, H[i], S[i], E[i]));
// Hands above the shoulders, in body lengths (shoulder to hip).
const handsUp = (p: Pose) =>
  sides(p, [S, W, H], "both", (i) => {
    const t = Math.hypot((p.img[S[i]].x - p.img[H[i]].x) * p.aspect, p.img[S[i]].y - p.img[H[i]].y) || 1e-6;
    return ((p.img[S[i]].y - p.img[W[i]].y) / t) * 100;
  });
// How far the chest has come down, in metres of the person's own scale.
const chestLow = (p: Pose) => {
  if (Math.max(vis(p.img[11]), vis(p.img[12])) < 0.4) return null;
  return ((p.img[11].y + p.img[12].y) / 2) * 100;
};

// Arms opening and closing: hands apart, in body lengths.
const handsApart = (p: Pose) => (Math.min(vis(p.img[15]), vis(p.img[16])) < 0.3 ? null : (Math.hypot((p.img[15].x - p.img[16].x) * p.aspect, p.img[15].y - p.img[16].y) / (size(p) || 1e-6)) * 100);
// The whole body going up, like onto the toes.
const bodyUp = (p: Pose) => (Math.max(vis(p.img[23]), vis(p.img[24])) < 0.4 ? null : (-(p.img[11].y + p.img[12].y + p.img[23].y + p.img[24].y) / 4 / 0.25) * 100);
const kneesUp = (p: Pose) => (Math.max(vis(p.img[25]), vis(p.img[26])) < 0.4 ? null : (-(p.img[25].y + p.img[26].y) / 2 / 0.25) * 100);
const shoulders = (p: Pose) => (Math.max(vis(p.img[11]), vis(p.img[12])) < 0.4 ? null : (-(p.img[11].y + p.img[12].y) / 2 / 0.25) * 100);
const feetApart = (p: Pose) => (Math.min(vis(p.img[27]), vis(p.img[28])) < 0.3 ? null : (Math.hypot((p.img[27].x - p.img[28].x) * p.aspect, p.img[27].y - p.img[28].y) / (size(p) || 1e-6)) * 100);
const armFlat = (p: Pose) => sides(p, [S, E, H], "clear", (i) => flat(p, H[i], S[i], E[i]));
const armFlatMost = (p: Pose) => sides(p, [S, E, H], "max", (i) => flat(p, H[i], S[i], E[i]));
const handMost = (p: Pose) => sides(p, [S, W, H], "max", (i) => ((p.img[S[i]].y - p.img[W[i]].y) / (size(p) || 1e-6)) * 100);

// How far the hands are out in front, seen from the side.
const reach = (p: Pose) => sides(p, [S, W, H], "clear", (i) => (Math.abs((p.img[W[i]].x - p.img[S[i]].x) * p.aspect) / (size(p) || 1e-6)) * 100);

// What can be measured. Angles don't care where the phone is. body, kneesUp and
// shoulders are places in the picture, scaled by how big you look ("scaled").
export const SIGNALS = {
  elbow: elbow("clear"),
  knees: knee("both"),
  kneeMost: knee("max"),
  knee: (p: Pose) => sides(p, [H, K, A], "clear", (i) => 180 - flat(p, H[i], K[i], A[i])),
  hip: hipBend("clear"),
  arm: armFlat,
  armBoth: armOut("both"),
  reach,
  armMost: armFlatMost,
  hands: handsUp,
  handMost,
  handsApart,
  feetApart,
  body: bodyUp,
  kneesUp,
  shoulders,
};

export type Load = "upper" | "legs" | "jump" | "run" | "heavy";
export const GROUPS = ["Shoulders", "Chest", "Back", "Arms", "Legs", "Core", "Cardio"] as const;
export type Group = (typeof GROUPS)[number];
export type CountMove = {
  key: string; // the 3D move with the same key shows how to stand
  name: string;
  group: Group;
  gear: string;
  stand: string; // one line: where you stand
  cam: "front" | "angle" | "side";
  loads: Load[]; // what an injury note can rule out
  value: (p: Pose) => number | null;
  range: number; // how far a normal rep moves that number
  lift: "out" | "back"; // which half is the hard half
  body: "upper" | "all" | "arm" | "leg" | "side"; // what must be in the picture (arm, leg, side: one side of you is enough)
  pairs?: boolean; // left and right together are one rep
  scaled?: boolean; // a place in the picture, scaled by how big you look
  floor?: boolean; // done lying down or on hands: phone low
  roams?: boolean; // you travel during a rep, so moving about is fine
  upright?: boolean; // standing upright move: bending over (picking weights up) never counts
  like?: Like; // family check, for moves without one of their own
  least?: number; // never count less than this (walking bends the knees too)
  endLying?: boolean; // a rep only counts back down on the floor, so standing up isn't one
  lying?: boolean; // floor move: sitting or standing up at the end never counts
};

const FACE = "Face the camera, about 2 metres away.";
const ANGLE = "Turn a little to one side, about 2 metres away.";
const SIDE = "Side to the camera, about 2.5 metres away. Phone low, near the floor.";

const BESIDE = "Side to the camera, about 2 metres away.";
const minus = (f: (p: Pose) => number | null) => (p: Pose) => {
  const v = f(p);
  return v == null ? null : -v;
};

export const COUNT_MOVES: CountMove[] = [
  { key: "lateral-raise", name: "Dumbbell lateral raise", group: "Shoulders", gear: "Dumbbells", stand: FACE, cam: "front", loads: ["upper"], value: armOut("both"), range: 70, lift: "out", body: "upper", upright: true },
  { key: "front-raise", name: "Dumbbell front raise", group: "Shoulders", gear: "Dumbbells", stand: ANGLE, cam: "angle", loads: ["upper"], value: armOut("both"), range: 70, lift: "out", body: "arm", upright: true },
  { key: "seated-db-shoulder-press", name: "Dumbbell shoulder press", group: "Shoulders", gear: "Dumbbells", stand: FACE, cam: "front", loads: ["upper"], value: handsUp, range: 70, lift: "out", body: "upper", upright: true },
  { key: "dumbbell-curl", name: "Dumbbell curl", group: "Arms", gear: "Dumbbells", stand: `${ANGLE} Both arms together.`, cam: "angle", loads: ["upper"], value: elbow("both"), range: 100, lift: "out", body: "arm", upright: true },
  { key: "db-hammer-curl", name: "Dumbbell hammer curl", group: "Arms", gear: "Dumbbells", stand: `${ANGLE} Both arms together.`, cam: "angle", loads: ["upper"], value: elbow("both"), range: 100, lift: "out", body: "arm", upright: true },
  // Overhead triceps is left out: behind the head the camera loses the hands (10 counted for 6 in testing).
  { key: "dumbbell-row", name: "One-arm dumbbell row", group: "Back", gear: "Dumbbells", stand: "Side to the camera, the working arm on the camera's side. About 2 metres away.", cam: "side", loads: ["upper", "heavy"], value: minus(SIGNALS.arm), range: 72, lift: "out", body: "arm" },
  { key: "bodyweight-squat", name: "Bodyweight squat", group: "Legs", gear: "No equipment", stand: ANGLE, cam: "angle", loads: ["legs"], value: knee("both"), range: 85, lift: "back", body: "all" },
  { key: "goblet-squat", name: "Goblet squat", group: "Legs", gear: "Dumbbells", stand: ANGLE, cam: "angle", loads: ["legs", "heavy"], value: knee("both"), range: 85, lift: "back", body: "all" },
  { key: "reverse-lunge", name: "Reverse lunge", group: "Legs", gear: "No equipment", stand: "Side to the camera, about 2 metres away.", cam: "side", loads: ["legs"], value: knee("max"), range: 75, lift: "back", body: "leg", least: 62 },
  { key: "push-up", name: "Push-up", group: "Chest", floor: true, gear: "No equipment", stand: SIDE, cam: "side", loads: ["upper"], value: elbow("clear"), range: 70, lift: "back", body: "arm", lying: true },
  { key: "knee-push-up", name: "Knee push-up", group: "Chest", floor: true, gear: "No equipment", stand: SIDE, cam: "side", loads: ["upper"], value: elbow("clear"), range: 70, lift: "back", body: "arm", lying: true },
  { key: "floor-press", name: "Dumbbell floor press", group: "Chest", floor: true, gear: "Dumbbells", stand: SIDE, cam: "side", loads: ["upper"], value: elbow("clear"), range: 70, lift: "back", body: "arm", lying: true },
  { key: "glute-bridge", name: "Glute bridge", group: "Legs", floor: true, gear: "No equipment", stand: SIDE, cam: "side", loads: ["legs"], value: hipOpen("clear"), range: 45, lift: "out", body: "side", lying: true },
  { key: "sit-up", name: "Sit-up", group: "Core", floor: true, gear: "No equipment", stand: SIDE, cam: "side", loads: ["legs", "heavy"], value: hipBend("clear"), range: 80, lift: "out", body: "side", endLying: true },
  { key: "lying-leg-raise", name: "Lying leg raise", group: "Core", floor: true, gear: "No equipment", stand: SIDE, cam: "side", loads: ["legs"], value: hipBend("clear"), range: 65, lift: "out", body: "side", lying: true },
  { key: "jumping-jacks", name: "Jumping jacks", group: "Cardio", gear: "No equipment", stand: FACE, cam: "front", loads: ["legs", "jump", "run"], value: armOut("both"), range: 110, lift: "out", body: "all" },
  { key: "high-knees", name: "High knees", group: "Cardio", gear: "No equipment", stand: `Side to the camera, about 2 metres away. Left and right together count as one.`, pairs: true, cam: "side", loads: ["legs", "jump", "run"], value: hipBend("clear"), range: 65, lift: "out", body: "leg" },
  { key: "burpee", name: "Burpee", group: "Cardio", gear: "No equipment", stand: "Side to the camera, about 3 metres away.", cam: "side", loads: ["legs", "jump", "upper"], roams: true, value: chestLow, range: 26, lift: "back", body: "side" },
  // Added in v4.4. Each one was filmed with our 3D figure and counted by the real
  // tracker; the range is what a normal rep measured there.
  { key: "overhead-press", name: "Barbell overhead press", group: "Shoulders", gear: "Barbell", stand: FACE, cam: "front", loads: ["upper", "heavy"], value: SIGNALS.hands, range: 94, lift: "out", body: "upper", like: "press" },
  { key: "arnold-press", name: "Arnold press", group: "Shoulders", gear: "Dumbbells", stand: FACE, cam: "front", loads: ["upper"], value: SIGNALS.hands, range: 84, lift: "out", body: "upper", like: "press" },
  { key: "kettlebell-overhead-press", name: "Kettlebell overhead press", group: "Shoulders", gear: "Kettlebell", stand: `${FACE} One side at a time.`, cam: "front", loads: ["upper"], value: SIGNALS.handMost, range: 109, lift: "out", body: "upper", like: "still" },
  { key: "landmine-press", name: "Landmine press", group: "Shoulders", gear: "Barbell", stand: `${BESIDE} One side at a time, the working side nearest the camera.`, cam: "side", loads: ["upper"], value: SIGNALS.arm, range: 94, lift: "out", body: "arm" },
  { key: "cable-lateral-raise", name: "Cable lateral raise", group: "Shoulders", gear: "Cable", stand: `${FACE} One side at a time.`, cam: "front", loads: ["upper"], value: SIGNALS.armMost, range: 77, lift: "out", body: "upper", like: "still" },
  { key: "rear-delt-fly", name: "Rear-delt fly", group: "Shoulders", roams: true, gear: "Dumbbells", stand: FACE, cam: "front", loads: ["upper"], value: SIGNALS.armMost, range: 89, lift: "out", body: "upper" },
  { key: "upright-row", name: "Upright row", group: "Shoulders", gear: "Barbell", stand: FACE, cam: "front", loads: ["upper"], value: SIGNALS.hands, range: 68, lift: "out", body: "upper", like: "still" },
  { key: "cable-face-pull", name: "Cable face pull", group: "Shoulders", gear: "Cable", stand: BESIDE, cam: "side", loads: ["upper"], value: minus(SIGNALS.reach), range: 90, lift: "out", body: "arm", like: "still" },
  { key: "pike-push-up", name: "Pike push-up", group: "Shoulders", floor: true, gear: "No equipment", stand: SIDE, cam: "side", loads: ["upper"], value: minus(SIGNALS.shoulders), range: 40, lift: "back", body: "side", scaled: true },
  { key: "barbell-bench-press", name: "Barbell bench press", group: "Chest", floor: true, gear: "Barbell", stand: SIDE, cam: "side", loads: ["upper", "heavy"], value: SIGNALS.elbow, range: 139, lift: "back", body: "arm", like: "bench" },
  { key: "dumbbell-bench-press", name: "Dumbbell bench press", group: "Chest", floor: true, gear: "Dumbbells", stand: SIDE, cam: "side", loads: ["upper"], value: SIGNALS.elbow, range: 160, lift: "back", body: "arm", like: "bench" },
  { key: "incline-bench-press", name: "Incline barbell press", group: "Chest", floor: true, gear: "Barbell", stand: SIDE, cam: "side", loads: ["upper", "heavy"], value: SIGNALS.elbow, range: 144, lift: "back", body: "arm", like: "bench" },
  { key: "incline-db-press", name: "Incline dumbbell press", group: "Chest", floor: true, gear: "Dumbbells", stand: SIDE, cam: "side", loads: ["upper"], value: SIGNALS.hands, range: 80, lift: "out", body: "arm", like: "bench" },
  { key: "machine-chest-press", name: "Machine chest press", group: "Chest", gear: "Machine", stand: BESIDE, cam: "side", loads: ["upper"], value: SIGNALS.reach, range: 80, lift: "out", body: "arm", like: "still" },
  { key: "pec-deck", name: "Pec deck / cable fly", group: "Chest", gear: "Machine or cable", stand: FACE, cam: "front", loads: ["upper"], value: minus(SIGNALS.handsApart), range: 200, lift: "out", body: "upper" },
  { key: "incline-push-up", name: "Incline push-up", group: "Chest", floor: true, gear: "Bench", stand: SIDE, cam: "side", loads: ["upper"], value: SIGNALS.elbow, range: 77, lift: "back", body: "arm", like: "plank" },
  { key: "decline-push-up", name: "Decline push-up", group: "Chest", floor: true, gear: "Bench", stand: SIDE, cam: "side", loads: ["upper"], value: SIGNALS.elbow, range: 150, lift: "back", body: "arm", like: "plank" },
  { key: "diamond-push-up", name: "Diamond push-up", group: "Chest", floor: true, gear: "No equipment", stand: SIDE, cam: "side", loads: ["upper"], value: minus(SIGNALS.shoulders), range: 61, lift: "back", body: "side", scaled: true, like: "plank" },
  { key: "dips", name: "Dips", group: "Chest", gear: "Bars", stand: ANGLE, cam: "angle", loads: ["upper"], value: minus(SIGNALS.shoulders), range: 42, lift: "back", body: "side", scaled: true },
  { key: "bench-dips", name: "Bench dips", group: "Chest", gear: "Bench", stand: BESIDE, cam: "side", loads: ["upper"], value: minus(SIGNALS.shoulders), range: 40, lift: "back", body: "side", scaled: true },
  { key: "lat-pulldown", name: "Lat pulldown", group: "Back", gear: "Machine", stand: ANGLE, cam: "angle", loads: ["upper"], value: minus(SIGNALS.hands), range: 80, lift: "out", body: "upper", like: "pull" },
  { key: "band-pulldown", name: "Band pulldown", group: "Back", gear: "Band", stand: FACE, cam: "front", loads: ["upper"], value: minus(SIGNALS.hands), range: 99, lift: "out", body: "upper", like: "pull" },
  { key: "assisted-pull-up", name: "Assisted pull-up", group: "Back", gear: "Machine", stand: FACE, cam: "front", loads: ["upper"], value: SIGNALS.body, range: 42, lift: "out", body: "side", scaled: true, like: "hang" },
  { key: "pull-up", name: "Pull-up", group: "Back", gear: "Bar", stand: FACE, cam: "front", loads: ["upper"], value: SIGNALS.body, range: 41, lift: "out", body: "side", scaled: true, like: "hang" },
  { key: "chin-up", name: "Chin-up", group: "Back", gear: "Bar", stand: FACE, cam: "front", loads: ["upper"], value: SIGNALS.body, range: 49, lift: "out", body: "side", scaled: true, like: "hang" },
  { key: "seated-cable-row", name: "Seated cable row", group: "Back", gear: "Cable", stand: BESIDE, cam: "side", loads: ["upper"], value: minus(SIGNALS.arm), range: 81, lift: "out", body: "arm", like: "still" },
  { key: "band-row", name: "Standing band or cable row", group: "Back", gear: "Band", stand: BESIDE, cam: "side", loads: ["upper"], value: minus(SIGNALS.arm), range: 69, lift: "out", body: "arm", like: "still" },
  { key: "barbell-row", name: "Barbell row", group: "Back", gear: "Barbell", stand: BESIDE, cam: "side", loads: ["upper", "heavy"], value: SIGNALS.hands, range: 70, lift: "out", body: "arm", like: "bent" },
  { key: "chest-supported-db-row", name: "Chest-supported dumbbell row", group: "Back", gear: "Dumbbells and bench", stand: BESIDE, cam: "side", loads: ["upper"], value: SIGNALS.hands, range: 44, lift: "out", body: "arm", like: "still" },
  { key: "kettlebell-row", name: "One-arm kettlebell row", group: "Back", gear: "Kettlebell", stand: `${BESIDE} One side at a time, the working side nearest the camera.`, cam: "side", loads: ["upper", "heavy"], value: minus(SIGNALS.arm), range: 72, lift: "out", body: "arm", like: "bent" },
  { key: "inverted-row", name: "Inverted row", group: "Back", floor: true, gear: "Bar", stand: SIDE, cam: "side", loads: ["upper"], value: SIGNALS.shoulders, range: 67, lift: "out", body: "side", scaled: true },
  { key: "straight-arm-pulldown", name: "Straight-arm pulldown", group: "Back", gear: "Cable", stand: BESIDE, cam: "side", loads: ["upper"], value: minus(SIGNALS.arm), range: 103, lift: "out", body: "arm", like: "still" },
  { key: "barbell-curl", name: "Barbell curl", group: "Arms", gear: "Barbell", stand: ANGLE, cam: "angle", loads: ["upper"], value: SIGNALS.elbow, range: 107, lift: "out", body: "arm", like: "curl" },
  { key: "cable-curl", name: "Cable curl", group: "Arms", gear: "Cable", stand: BESIDE, cam: "side", loads: ["upper"], value: SIGNALS.elbow, range: 114, lift: "out", body: "arm", like: "curl" },
  { key: "incline-db-curl", name: "Incline dumbbell curl", group: "Arms", gear: "Dumbbells and bench", stand: BESIDE, cam: "side", loads: ["upper"], value: SIGNALS.elbow, range: 112, lift: "out", body: "arm", like: "still" },
  { key: "preacher-curl", name: "Preacher curl", group: "Arms", gear: "Bench", stand: BESIDE, cam: "side", loads: ["upper"], value: SIGNALS.elbow, range: 89, lift: "out", body: "arm", like: "still" },
  { key: "concentration-curl", name: "Concentration curl", group: "Arms", gear: "Dumbbells", stand: `${FACE} One side at a time.`, cam: "front", loads: ["upper"], value: SIGNALS.hands, range: 108, lift: "out", body: "upper", like: "still" },
  { key: "rope-triceps-pushdown", name: "Rope triceps pushdown", group: "Arms", gear: "Cable", stand: BESIDE, cam: "side", loads: ["upper"], value: minus(SIGNALS.elbow), range: 105, lift: "out", body: "arm", like: "down" },
  { key: "overhead-cable-triceps", name: "Overhead cable triceps extension", group: "Arms", gear: "Cable", stand: BESIDE, cam: "side", loads: ["upper"], value: minus(SIGNALS.elbow), range: 114, lift: "out", body: "arm", like: "still" },
  { key: "triceps-kickback", name: "Triceps kickback", group: "Arms", gear: "Dumbbells", stand: BESIDE, cam: "side", loads: ["upper"], value: minus(SIGNALS.elbow), range: 64, lift: "out", body: "arm", like: "still" },
  { key: "skull-crusher", name: "Skull crusher", group: "Arms", floor: true, gear: "Barbell", stand: SIDE, cam: "side", loads: ["upper"], value: SIGNALS.elbow, range: 87, lift: "back", body: "arm", like: "bench" },
  { key: "back-squat", name: "Barbell back squat", group: "Legs", gear: "Barbell", stand: ANGLE, cam: "angle", loads: ["legs", "heavy"], value: SIGNALS.knees, range: 84, lift: "back", body: "leg", like: "squat" },
  { key: "smith-squat", name: "Smith machine squat", group: "Legs", gear: "Machine", stand: ANGLE, cam: "angle", loads: ["legs"], value: SIGNALS.knees, range: 66, lift: "back", body: "leg", like: "squat" },
  { key: "front-squat", name: "Front squat", group: "Legs", gear: "Barbell", stand: BESIDE, cam: "side", loads: ["legs", "heavy"], value: SIGNALS.knee, range: 102, lift: "back", body: "leg", like: "squat" },
  { key: "box-squat", name: "Box squat", group: "Legs", gear: "Barbell", stand: BESIDE, cam: "side", loads: ["legs", "heavy"], value: SIGNALS.knee, range: 90, lift: "back", body: "leg", like: "squat" },
  { key: "sumo-squat", name: "Sumo squat", group: "Legs", gear: "No equipment", stand: FACE, cam: "front", loads: ["legs"], value: minus(SIGNALS.body), range: 58, lift: "back", body: "all", scaled: true, like: "squat" },
  { key: "jump-squat", name: "Jump squat", group: "Legs", roams: true, gear: "No equipment", stand: BESIDE, cam: "side", loads: ["legs", "jump", "run"], value: SIGNALS.body, range: 80, lift: "out", body: "side", scaled: true },
  { key: "pistol-squat-assisted", name: "Assisted pistol squat", group: "Legs", gear: "No equipment", stand: `${BESIDE} One side at a time, the working side nearest the camera.`, cam: "side", loads: ["legs"], value: minus(SIGNALS.body), range: 66, lift: "back", body: "side", scaled: true },
  { key: "split-squat", name: "Split squat", group: "Legs", gear: "No equipment or dumbbells", stand: `${BESIDE} One side at a time, the working side nearest the camera.`, cam: "side", loads: ["legs"], value: SIGNALS.kneeMost, range: 85, lift: "back", body: "leg", like: "lunge" },
  { key: "bulgarian-split-squat", name: "Bulgarian split squat", group: "Legs", gear: "Bench", stand: `${BESIDE} One side at a time, the working side nearest the camera.`, cam: "side", loads: ["legs"], value: minus(SIGNALS.body), range: 53, lift: "back", body: "side", scaled: true, like: "lunge" },
  { key: "goblet-split-squat", name: "Goblet split squat", group: "Legs", gear: "Kettlebell", stand: `${BESIDE} One side at a time, the working side nearest the camera.`, cam: "side", loads: ["legs"], value: SIGNALS.kneeMost, range: 77, lift: "back", body: "leg", like: "lunge" },
  { key: "forward-lunge", name: "Forward lunge", group: "Legs", roams: true, gear: "No equipment or dumbbells", stand: BESIDE, cam: "side", loads: ["legs"], value: SIGNALS.kneeMost, range: 94, lift: "back", body: "leg", like: "lunge" },
  { key: "kettlebell-reverse-lunge", name: "Kettlebell reverse lunge", group: "Legs", roams: true, gear: "Kettlebell", stand: BESIDE, cam: "side", loads: ["legs"], value: SIGNALS.kneeMost, range: 91, lift: "back", body: "leg", like: "lunge" },
  { key: "lateral-lunge", name: "Lateral lunge", group: "Legs", roams: true, gear: "No equipment", stand: FACE, cam: "front", loads: ["legs"], value: minus(SIGNALS.body), range: 51, lift: "back", body: "all", scaled: true, like: "lunge" },
  { key: "step-up", name: "Dumbbell step-up", group: "Legs", roams: true, gear: "Box or step", stand: BESIDE, cam: "side", loads: ["legs"], value: SIGNALS.body, range: 57, lift: "out", body: "side", scaled: true },
  { key: "db-rdl", name: "Dumbbell Romanian deadlift", group: "Legs", gear: "Dumbbells", stand: BESIDE, cam: "side", loads: ["legs", "heavy"], value: SIGNALS.hip, range: 120, lift: "back", body: "side", like: "hinge" },
  { key: "kettlebell-rdl", name: "Kettlebell Romanian deadlift", group: "Legs", gear: "Kettlebell", stand: BESIDE, cam: "side", loads: ["legs", "heavy"], value: SIGNALS.hip, range: 122, lift: "back", body: "side", like: "hinge" },
  { key: "kettlebell-deadlift", name: "Kettlebell deadlift", group: "Legs", roams: true, gear: "Kettlebell", stand: BESIDE, cam: "side", loads: ["legs", "heavy"], value: SIGNALS.shoulders, range: 104, lift: "out", body: "side", scaled: true, like: "hinge" },
  { key: "deadlift", name: "Barbell deadlift", group: "Legs", roams: true, gear: "Barbell", stand: BESIDE, cam: "side", loads: ["legs", "heavy"], value: SIGNALS.shoulders, range: 120, lift: "out", body: "side", scaled: true, like: "hinge" },
  { key: "good-morning", name: "Good morning", group: "Legs", gear: "Barbell", stand: BESIDE, cam: "side", loads: ["legs", "heavy"], value: SIGNALS.hip, range: 98, lift: "back", body: "side", like: "hinge" },
  { key: "single-leg-rdl", name: "Single-leg Romanian deadlift", group: "Legs", gear: "Dumbbells", stand: `${BESIDE} One side at a time, the working side nearest the camera.`, cam: "side", loads: ["legs", "heavy"], value: minus(SIGNALS.shoulders), range: 46, lift: "back", body: "side", scaled: true },
  { key: "kettlebell-swing", name: "Kettlebell swing", group: "Legs", gear: "Kettlebell", stand: BESIDE, cam: "side", loads: ["legs", "heavy"], value: minus(SIGNALS.hip), range: 150, lift: "out", body: "side", like: "hinge" },
  { key: "hip-thrust", name: "Hip thrust / glute bridge", group: "Legs", floor: true, gear: "Bench or machine", stand: SIDE, cam: "side", loads: ["legs", "heavy"], value: minus(SIGNALS.hip), range: 47, lift: "out", body: "side" },
  { key: "single-leg-glute-bridge", name: "Single-leg glute bridge", group: "Legs", floor: true, gear: "No equipment", stand: `${SIDE} One side at a time, the working side nearest the camera.`, cam: "side", loads: ["legs"], value: minus(SIGNALS.hip), range: 55, lift: "out", body: "side" },
  { key: "leg-press", name: "Leg press", group: "Legs", gear: "Machine", stand: BESIDE, cam: "side", loads: ["legs"], value: SIGNALS.knee, range: 92, lift: "back", body: "leg" },
  { key: "leg-extension", name: "Leg extension", group: "Legs", gear: "Machine", stand: BESIDE, cam: "side", loads: ["legs"], value: minus(SIGNALS.knee), range: 77, lift: "out", body: "leg" },
  { key: "seated-leg-curl", name: "Seated leg curl", group: "Legs", gear: "Machine", stand: BESIDE, cam: "side", loads: ["legs"], value: SIGNALS.knee, range: 75, lift: "out", body: "leg" },
  { key: "lying-leg-curl", name: "Lying leg curl", group: "Legs", floor: true, gear: "Machine", stand: SIDE, cam: "side", loads: ["legs"], value: SIGNALS.knee, range: 131, lift: "out", body: "leg" },
  { key: "standing-calf-raise", name: "Standing calf raise", group: "Legs", gear: "No equipment", stand: BESIDE, cam: "side", loads: ["legs"], value: SIGNALS.body, range: 15, lift: "out", body: "side", scaled: true, like: "tall" },
  { key: "single-leg-calf-raise", name: "Standing single-leg calf raise", group: "Legs", gear: "No equipment", stand: `${BESIDE} One side at a time, the working side nearest the camera.`, cam: "side", loads: ["legs"], value: SIGNALS.body, range: 15, lift: "out", body: "side", scaled: true, like: "tall" },
  { key: "seated-calf-raise", name: "Seated calf raise", group: "Legs", gear: "Machine", stand: BESIDE, cam: "side", loads: ["legs"], value: SIGNALS.kneesUp, range: 17, lift: "out", body: "leg", scaled: true },
  { key: "hip-abduction", name: "Standing hip abduction", group: "Legs", gear: "No equipment", stand: `${FACE} One side at a time.`, cam: "front", loads: ["legs"], value: SIGNALS.feetApart, range: 114, lift: "out", body: "all", like: "tall" },
  { key: "crunch", name: "Crunch", group: "Core", floor: true, gear: "No equipment", stand: SIDE, cam: "side", loads: [], value: SIGNALS.shoulders, range: 45, lift: "out", body: "side", scaled: true },
  { key: "hanging-knee-raise", name: "Hanging knee raise", group: "Core", roams: true, gear: "Bar", stand: BESIDE, cam: "side", loads: ["upper", "legs", "heavy"], value: SIGNALS.hip, range: 102, lift: "out", body: "side" },
  { key: "cable-crunch", name: "Cable crunch", group: "Core", gear: "Cable", stand: BESIDE, cam: "side", loads: [], value: SIGNALS.hip, range: 45, lift: "out", body: "side" },
  { key: "ab-wheel", name: "Ab wheel rollout", group: "Core", floor: true, gear: "Ab wheel", stand: SIDE, cam: "side", loads: ["upper", "heavy"], value: SIGNALS.hands, range: 85, lift: "out", body: "arm" },
  { key: "dead-bug", name: "Dead bug", group: "Core", floor: true, gear: "No equipment", stand: `${SIDE} Left and right together count as one.`, pairs: true, cam: "side", loads: ["legs"], value: minus(SIGNALS.hip), range: 74, lift: "out", body: "side" },
  { key: "bird-dog", name: "Bird dog", group: "Core", floor: true, gear: "No equipment", stand: `${SIDE} Left and right together count as one.`, pairs: true, cam: "side", loads: ["legs"], value: SIGNALS.arm, range: 69, lift: "out", body: "arm" },
  { key: "bicycle-crunch", name: "Bicycle crunch", group: "Core", floor: true, gear: "No equipment", stand: `${SIDE} Left and right together count as one.`, pairs: true, cam: "side", loads: ["legs"], value: SIGNALS.hip, range: 67, lift: "out", body: "side" },
  { key: "pallof-press", name: "Pallof press", group: "Core", gear: "Band or cable", stand: `${ANGLE} One side at a time.`, cam: "angle", loads: ["upper"], value: SIGNALS.reach, range: 60, lift: "out", body: "arm", like: "still" },
  { key: "mountain-climber", name: "Mountain climber", group: "Cardio", floor: true, gear: "No equipment", stand: `${SIDE} Left and right together count as one.`, pairs: true, cam: "side", loads: ["legs", "jump", "run"], value: SIGNALS.hip, range: 139, lift: "out", body: "side" },
  { key: "thruster", name: "Dumbbell thruster", group: "Cardio", gear: "Dumbbells", stand: ANGLE, cam: "angle", loads: ["upper", "legs", "heavy"], value: minus(SIGNALS.knees), range: 91, lift: "out", body: "leg" },
  { key: "box-jump", name: "Box jump", group: "Cardio", roams: true, gear: "Box", stand: BESIDE, cam: "side", loads: ["legs", "jump", "run"], value: SIGNALS.body, range: 98, lift: "out", body: "side", scaled: true },
];

// ---------------------------------------------------------------- the right move?

// What the body looks like at one moment. Lengths are in hundredths of your own
// back (shoulder to hip), so standing nearer or further changes nothing.
type Look = {
  lean: number; // back from upright, degrees
  arm: number; // upper arms away from the body
  elbow: number; // elbow bend
  knee: number; // knee bend, both legs
  oneKnee: number; // one knee bent more than the other
  hand: number; // hands above (+) or below (-) the shoulders
  ahead: number; // hands both to the same side of the shoulders: reaching forward
  apart: number; // hands to opposite sides: reaching out sideways
  arms: number; // how many arms are up
  feet: number; // feet apart
  hips: number; // hips above the lowest foot
  toes: number; // hips above the feet, on average: goes far down when the legs go up
};
export function look(p: Pose): Look {
  const w = p.world;
  const im = p.img;
  const t = (size(p) || 1e-6) / 100;
  const mean = (f: (i: 0 | 1) => number) => (f(0) + f(1)) / 2;
  const k = (i: 0 | 1) => 180 - at(w, H[i], K[i], A[i]);
  const up = (i: 0 | 1) => (im[S[i]].y - im[W[i]].y) / t;
  const out = (i: 0 | 1) => ((im[W[i]].x - im[S[i]].x) * p.aspect) / t;
  const hip = (im[23].y + im[24].y) / 2;
  return {
    lean: lean(p),
    arm: mean((i) => at(w, H[i], S[i], E[i])),
    elbow: mean((i) => 180 - at(w, S[i], E[i], W[i])),
    knee: mean(k),
    oneKnee: Math.abs(k(0) - k(1)),
    hand: mean(up),
    ahead: Math.abs(out(0) + out(1)) / 2,
    apart: Math.abs(out(0) - out(1)) / 2,
    arms: Number(up(0) > -55) + Number(up(1) > -55),
    feet: Math.hypot((im[27].x - im[28].x) * p.aspect, im[27].y - im[28].y) / t,
    hips: (Math.max(im[27].y, im[28].y) - hip) / t,
    toes: ((im[27].y + im[28].y) / 2 - hip) / t,
  };
}
const middle = (a: Look[]): Look => Object.fromEntries((Object.keys(a[0]) as (keyof Look)[]).map((k) => [k, median(a.map((x) => x[k]))])) as Look;

// Is this rep the move you picked? Only told apart by which body part goes where,
// with wide margins: it never says a rep was done well or badly.
// top = the far end of the rep, low = where it started.
type Check = (top: Look, low: Look) => boolean;
const steady: Check = (a, b) => a.knee - b.knee < 40 && a.oneKnee < 50; // not a squat, not a knee lift
const dropped: Check = (a, b) => a.hips < b.hips * 0.87;
const curl: Check = (a, b) => steady(a, b) && a.elbow > 60 && a.arm < 65 && a.hand < 15;
const squat: Check = (a, b) => dropped(a, b) && a.lean < 62 && a.oneKnee < 55;
const pushUp: Check = (a) => a.lean > 45 && a.hand < 8 && a.hips < 85;
// Seen on film, at the far end of a rep and at its start: back lean, elbow bend,
// hand height, knee bend. Lowest and highest of what the tracker saw and what the
// figure really did. Compared very loosely, only to spot a different move.
const SEEN: Record<string, [number[], number[]]> = {
  "overhead-press": [[0, 30, 80, 8, 0, 109, -3, 11], [1, 33, 111, 12, 0, 142, 13, 12]],
  "arnold-press": [[0, 24, 76, 11, 0, 121, -3, 10], [2, 26, 112, 79, 1, 133, 18, 79]],
  "kettlebell-overhead-press": [[0, 9, -19, 10, 0, 56, -54, 7], [0, 44, 0, 12, 2, 79, -51, 12]],
  "landmine-press": [[11, 4, -18, 23, 12, 68, -51, 23], [12, 38, 20, 26, 14, 85, -25, 26]],
  "cable-lateral-raise": [[0, 58, -31, 7, 0, 53, -85, 6], [1, 66, -7, 12, 1, 58, -45, 12]],
  "upright-row": [[0, 57, -29, 8, 0, 26, -106, 11], [1, 125, -27, 12, 1, 29, -90, 12]],
  "cable-face-pull": [[1, 27, -12, 9, 1, 9, -2, 11], [2, 118, 50, 12, 1, 24, 13, 12]],
  "pike-push-up": [[149, 51, -73, 9, 136, 2, -100, 11], [150, 71, -49, 20, 136, 39, -81, 15]],
  "barbell-bench-press": [[85, 119, 2, 89, 87, 34, 64, 87], [89, 134, 33, 97, 89, 46, 101, 97]],
  "dumbbell-bench-press": [[88, 109, 8, 86, 87, 18, 68, 90], [89, 124, 35, 97, 89, 27, 110, 97]],
  "incline-bench-press": [[53, 105, 11, 58, 55, 42, 56, 61], [58, 126, 28, 66, 58, 43, 98, 66]],
  "incline-db-press": [[56, 17, 80, 64, 58, 104, 0, 64], [58, 32, 109, 66, 58, 126, 20, 66]],
  "machine-chest-press": [[6, 24, -22, 74, 4, 49, -23, 72], [6, 35, -15, 79, 6, 114, -20, 79]],
  "pec-deck": [[0, 19, -11, 48, 0, 29, -8, 12], [1, 52, -4, 79, 1, 46, -7, 79]],
  "incline-push-up": [[68, 106, -31, 0, 56, 54, -85, 0], [68, 146, -24, 6, 56, 74, -73, 8]],
  "decline-push-up": [[104, 124, -34, 0, 89, 21, -106, 0], [105, 135, -15, 7, 91, 31, -93, 10]],
  "diamond-push-up": [[86, 72, -40, 0, 73, 22, -105, 0], [86, 128, -25, 10, 75, 39, -92, 11]],
  "dips": [[13, 31, -54, 41, 5, 17, -106, 15], [14, 118, -35, 68, 6, 33, -96, 68]],
  "bench-dips": [[6, 32, -62, 73, 7, 25, -106, 45], [9, 105, -31, 80, 9, 32, -44, 51]],
  "lat-pulldown": [[8, 103, -6, 74, 6, 26, 69, 58], [9, 115, 4, 87, 8, 33, 98, 87]],
  "band-pulldown": [[0, 113, -11, 83, 0, 16, 70, 80], [0, 148, 5, 90, 1, 42, 114, 90]],
  "assisted-pull-up": [[0, 83, 18, 17, 0, 17, 66, 16], [0, 108, 47, 116, 1, 44, 115, 116]],
  "pull-up": [[0, 86, 16, 10, 0, 22, 81, 8], [0, 108, 47, 13, 0, 24, 110, 13]],
  "chin-up": [[0, 108, 16, 10, 0, 25, 61, 7], [0, 130, 47, 13, 1, 49, 119, 13]],
  "seated-cable-row": [[1, 72, -50, 49, 5, 8, -24, 35], [3, 114, -47, 50, 8, 36, -21, 50]],
  "band-row": [[1, 67, -55, 12, 1, 15, -20, 11], [3, 97, -52, 12, 1, 62, -12, 12]],
  "barbell-row": [[47, 67, -53, 38, 49, 2, -111, 35], [51, 120, 2, 43, 51, 30, -100, 38]],
  "chest-supported-db-row": [[47, 36, -47, 49, 50, 6, -112, 50], [50, 102, -46, 57, 50, 28, -82, 57]],
  "kettlebell-row": [[75, 49, -86, 50, 75, 9, -112, 32], [76, 73, -30, 58, 76, 34, -67, 58]],
  "inverted-row": [[60, 130, -2, 0, 76, 26, 74, 0], [62, 131, 32, 7, 76, 38, 95, 9]],
  "straight-arm-pulldown": [[18, 11, -110, 22, 18, 11, 20, 24], [18, 25, -102, 27, 18, 24, 25, 27]],
  "barbell-curl": [[1, 101, -23, 12, 1, 19, -104, 9], [4, 128, -12, 13, 3, 34, -80, 12]],
  "cable-curl": [[1, 89, -29, 9, 1, 17, -105, 9], [2, 129, -17, 12, 2, 22, -99, 12]],
  "incline-db-curl": [[31, 103, -36, 64, 31, 12, -110, 60], [33, 136, -14, 70, 31, 30, -67, 70]],
  "preacher-curl": [[1, 96, -2, 76, 1, 8, -55, 78], [1, 105, 20, 79, 6, 41, -39, 79]],
  "concentration-curl": [[4, 66, -56, 70, 5, 20, -123, 80], [8, 125, -29, 80, 8, 66, -103, 84]],
  "rope-triceps-pushdown": [[6, 5, -110, 9, 7, 88, -43, 12], [7, 23, -95, 12, 7, 114, -33, 12]],
  "overhead-cable-triceps": [[15, 3, 52, 13, 15, 24, 35, 15], [17, 34, 95, 19, 17, 122, 48, 19]],
  "triceps-kickback": [[57, 7, -39, 38, 55, 57, -73, 38], [59, 18, -30, 49, 59, 78, -72, 64]],
  "skull-crusher": [[87, 69, 32, 83, 86, 4, 85, 84], [89, 92, 41, 97, 89, 20, 109, 97]],
  "back-squat": [[21, 47, -1, 89, 3, 78, -8, 9], [22, 121, 11, 113, 8, 123, -2, 11]],
  "smith-squat": [[11, 77, -9, 73, 0, 83, -14, 12], [12, 121, 3, 103, 3, 121, -4, 14]],
  "front-squat": [[14, 117, 1, 112, 1, 118, 2, 9], [16, 158, 9, 117, 2, 158, 13, 10]],
  "box-squat": [[23, 0, -13, 84, 1, 4, -110, 2], [24, 27, -4, 96, 1, 19, -94, 7]],
  "sumo-squat": [[0, 117, -38, 72, 0, 100, -27, 27], [2, 118, -36, 108, 1, 117, -26, 31]],
  "jump-squat": [[1, 8, -107, 11, 22, 23, -101, 93], [1, 19, -96, 23, 25, 32, -90, 100]],
  "pistol-squat-assisted": [[20, 20, 10, 55, 1, 37, -55, 12], [21, 30, 13, 88, 3, 41, -51, 13]],
  "split-squat": [[1, 5, -113, 90, 1, 5, -111, 19], [3, 21, -104, 98, 1, 17, -93, 25]],
  "bulgarian-split-squat": [[7, 4, -114, 55, 1, 4, -111, 41], [9, 22, -108, 102, 2, 19, -95, 54]],
  "goblet-split-squat": [[0, 55, -62, 64, 1, 64, -51, 21], [3, 124, -31, 97, 1, 124, -30, 23]],
  "forward-lunge": [[2, 4, -113, 85, 1, 4, -110, 6], [2, 20, -105, 100, 2, 18, -99, 12]],
  "kettlebell-reverse-lunge": [[0, 60, -58, 80, 1, 68, -50, 9], [3, 124, -31, 99, 1, 124, -28, 13]],
  "lateral-lunge": [[6, 106, -55, 36, 0, 108, -31, 23], [9, 117, -48, 60, 1, 117, -30, 25]],
  "step-up": [[0, 4, -107, 10, 4, 4, -112, 73], [0, 18, -95, 19, 8, 20, -104, 77]],
  "db-rdl": [[68, 2, -114, 34, 1, 2, -107, 9], [70, 22, -98, 35, 2, 18, -99, 14]],
  "kettlebell-rdl": [[63, 1, -110, 34, 1, 16, -100, 14], [70, 22, -102, 43, 4, 25, -99, 23]],
  "kettlebell-deadlift": [[1, 15, -102, 12, 66, 0, -111, 73], [5, 25, -101, 24, 67, 36, -76, 91]],
  "deadlift": [[1, 0, -107, 17, 66, 0, -114, 55], [7, 17, -93, 18, 174, 58, -25, 90]],
  "good-morning": [[55, 72, 1, 30, 1, 87, -8, 13], [65, 120, 22, 31, 2, 120, -2, 14]],
  "single-leg-rdl": [[73, 3, -112, 20, 2, 2, -110, 9], [74, 23, -96, 25, 3, 19, -95, 9]],
  "kettlebell-swing": [[1, 6, -19, 8, 43, 7, -99, 55], [5, 19, -6, 11, 55, 24, -76, 97]],
  "hip-thrust": [[90, 26, 0, 91, 64, 21, -27, 112], [92, 58, 31, 118, 70, 63, -15, 115]],
  "single-leg-glute-bridge": [[115, 8, -6, 24, 89, 8, -6, 59], [116, 15, 1, 50, 94, 17, -1, 77]],
  "leg-press": [[49, 20, -71, 94, 50, 19, -69, 25], [51, 35, -60, 101, 51, 35, -60, 28]],
  "leg-extension": [[6, 55, -86, 5, 6, 54, -85, 84], [6, 79, -84, 26, 7, 79, -84, 94]],
  "seated-leg-curl": [[6, 53, -94, 110, 6, 57, -89, 7], [6, 79, -84, 113, 8, 79, -84, 36]],
  "lying-leg-curl": [[89, 57, -37, 114, 89, 55, -37, 6], [89, 128, -24, 125, 89, 128, -28, 8]],
  "standing-calf-raise": [[1, 48, -35, 9, 1, 47, -18, 9], [2, 48, -35, 10, 2, 60, -16, 9]],
  "single-leg-calf-raise": [[0, 23, -76, 54, 1, 29, -67, 54], [1, 42, -37, 58, 1, 46, -20, 61]],
  "seated-calf-raise": [[6, 23, -82, 98, 6, 23, -81, 86], [8, 43, -81, 105, 7, 42, -78, 98]],
  "hip-abduction": [[0, 54, -72, 6, 0, 56, -72, 6], [1, 83, -67, 17, 1, 83, -63, 11]],
  "crunch": [[68, 90, 0, 113, 89, 69, -9, 113], [70, 117, 13, 117, 90, 117, 5, 117]],
  "hanging-knee-raise": [[1, 30, 75, 87, 5, 30, 2, 8], [1, 31, 105, 106, 8, 53, 104, 13]],
  "cable-crunch": [[63, 97, -1, 97, 21, 117, 14, 94], [64, 121, 0, 99, 22, 121, 36, 97]],
  "ab-wheel": [[84, 2, -51, 33, 74, 18, -108, 79], [87, 63, -26, 43, 75, 21, -100, 88]],
  "dead-bug": [[89, 1, 66, 47, 89, 1, 93, 74], [91, 23, 93, 56, 90, 24, 107, 76]],
  "bird-dog": [[79, 0, -63, 45, 79, 0, -102, 70], [80, 29, -48, 55, 79, 19, -93, 78]],
  "bicycle-crunch": [[68, 110, 8, 48, 67, 39, -18, 48], [70, 121, 17, 56, 69, 121, 15, 55]],
  "pallof-press": [[0, 36, -19, 23, 0, 56, -24, 23], [2, 62, -11, 29, 2, 121, -20, 29]],
  "mountain-climber": [[83, 19, -109, 62, 83, 17, -108, 76], [86, 39, -108, 75, 83, 39, -100, 77]],
  "thruster": [[1, 27, 78, 8, 12, 69, -1, 93], [1, 31, 111, 8, 12, 127, 23, 110]],
  "box-jump": [[2, 4, -107, 20, 26, 25, -97, 89], [3, 19, -93, 29, 29, 36, -80, 91]],
};
const ROOM = [32, 50, 60, 50];
const seenLike = (key: string, a: Look, b: Look): boolean => {
  const t = SEEN[key];
  if (!t) return true;
  const has = [a.lean, a.elbow, a.hand, a.knee, b.lean, b.elbow, b.hand, b.knee];
  return has.every((v, i) => v > t[0][i] - ROOM[i % 4] && v < t[1][i] + ROOM[i % 4]);
};

export type Like = "press" | "still" | "curl" | "down" | "pull" | "hang" | "bent" | "bench" | "plank" | "squat" | "lunge" | "hinge" | "tall";
const LIKE: Record<Like, Check> = {
  press: (a, b) => steady(a, b) && a.hand > 35,
  still: steady, // arms work, legs stay put
  curl,
  down: (a, b) => steady(a, b) && a.elbow < b.elbow - 25 && a.hand < 10,
  pull: (a, b) => steady(a, b) && b.hand > 20,
  hang: (a, b) => Math.max(a.hand, b.hand) > 15,
  bent: (a, b) => a.lean > 25 && a.knee - b.knee < 45,
  bench: (a, b) => a.lean > 25 && b.lean > 25 && Math.max(a.hand, b.hand) > 5,
  plank: (a) => a.lean > 30 && a.hand < 15,
  squat: (a, b) => dropped(a, b) && a.lean < 65 && a.oneKnee < 60,
  lunge: (a, b) => dropped(a, b) && a.lean < 55,
  hinge: (a, b) => Math.abs(a.lean - b.lean) > 22,
  tall: (a, b) => a.knee - b.knee < 40 && a.lean < 25 && b.lean < 25,
};
const IS: Record<string, Check> = {
  "lateral-raise": (a, b) => steady(a, b) && a.elbow < 80 && a.hand < 50 && (a.arms < 2 || a.apart > Math.max(40, a.ahead * 1.2)),
  "front-raise": (a, b) => steady(a, b) && a.elbow < 80 && a.hand < 50 && (a.arms < 2 || a.ahead > a.apart || a.apart < 40), // facing the camera, the hands barely leave the shoulders
  "seated-db-shoulder-press": (a, b) => steady(a, b) && a.hand > 35 && a.feet < b.feet + 30,
  "dumbbell-curl": curl,
  "db-hammer-curl": curl,
  "dumbbell-row": (a, b) => a.lean > 28 && a.hand < 12 && a.hips > 60 && a.knee - b.knee < 40,
  "bodyweight-squat": squat,
  "goblet-squat": squat,
  "reverse-lunge": (a, b) => dropped(a, b) && a.lean < 50 && a.feet > 55,
  "push-up": pushUp,
  "knee-push-up": pushUp,
  "floor-press": (a) => a.hand > 5,
  "glute-bridge": (a, b) => a.knee > 50 && b.lean > 62 && a.hips > b.hips + 12,
  "sit-up": (a, b) => a.lean < 68 && b.lean > 60 && a.hips < 70,
  "lying-leg-raise": (a, b) => a.lean > 60 && a.knee < 85 && a.toes < b.toes - 40,
  "jumping-jacks": (a, b) => a.hand > 15 && a.knee - b.knee < 40 && a.feet > b.feet + 15,
  "high-knees": (a, b) => a.lean < 40 && Math.max(a.oneKnee, b.oneKnee) > 25,
  burpee: (a, b) => Math.max(a.lean, b.lean) > 55 && Math.min(a.lean, b.lean) < 35 && Math.max(a.hips, b.hips) > 90,
};

// Which saved injury limits rule a move out (lib/injury.ts words).
const RULES: Record<string, Load> = { leg_work: "legs", jumping: "jump", running: "run", upper_body: "upper", heavy_lifting: "heavy" };
export function restingUntil(m: CountMove, limits: { avoid: string[]; until: string | null }[]): { until: string | null } | null {
  const hits = limits.filter((l) => l.avoid.some((a) => RULES[a] && m.loads.includes(RULES[a])));
  if (!hits.length) return null;
  if (hits.some((h) => h.until == null)) return { until: null };
  return { until: hits.map((h) => h.until as string).sort().at(-1) ?? null };
}

// ---------------------------------------------------------------- in the picture?

// Shoulder to hip in the picture: how big (how close) the body looks.
export function size(p: Pose): number {
  const one = (s: number, h: number) => Math.hypot((p.img[s].x - p.img[h].x) * p.aspect, p.img[s].y - p.img[h].y);
  return Math.max(one(11, 23), one(12, 24));
}

export type Fit = "none" | "far" | "out" | "ok";
export function fit(p: Pose | null, m: CountMove): Fit {
  if (!p) return "none";
  const groups = m.body === "upper" || m.body === "arm" ? [S, E, W, H] : m.body === "side" ? [S, H, K] : [S, H, K, A];
  // Hands and feet hide behind weights and machines: in the picture is enough.
  const sure = (i: number) => (W.includes(i) || A.includes(i) ? 0.1 : E.includes(i) || K.includes(i) ? 0.35 : 0.5);
  const inside = (i: number, j: Joint) => vis(j) > sure(i) && j.x > 0.01 && j.x < 0.99 && j.y > 0.01 && j.y < 0.99;
  const all = m.body !== "upper" && m.body !== "all" ? [0, 1].some((i) => groups.every((g) => inside(g[i], p.img[g[i]]))) : groups.every((g) => g.every((i) => inside(i, p.img[i])));
  if (!all) return "out";
  return size(p) < 0.09 && !m.roams ? "far" : "ok";
}

export function stillness(a: Pose, b: Pose): number {
  return Math.max(...[...S, ...W, ...H, ...K].map((i) => (Math.min(vis(a.img[i]), vis(b.img[i])) > 0.5 ? Math.hypot((a.img[i].x - b.img[i].x) * a.aspect, a.img[i].y - b.img[i].y) : 0)));
}

// ---------------------------------------------------------------- counting

export type Rep = { range: number; ms: number }; // how far it went · how long the hard half took
type Sample = { t: number; v: number; look: Look };
const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

export class RepCounter {
  reps: Rep[] = [];
  skipped = 0; // moved like a rep, but it was another move
  lastMove = 0; // when the body last did anything rep-sized
  private up = false;
  private low = Infinity;
  private high = -Infinity;
  private raw: number[] = [];
  private smooth: number | null = null;
  private lastT = 0;
  private doneAt = 0;
  private track: Sample[] = [];
  private fresh = true;
  private before: Look | null = null;
  private peak: number | null = null; // top of the last rep, when its start said little about its size
  // start: where you stood when the set began. Walking to the phone or away never counts.
  constructor(private move: CountMove, private start: Pose | null = null) {}

  // How far one of your reps goes: a normal one at first, then yours.
  private get usual(): number {
    return this.reps.length >= 2 ? median(this.reps.slice(-6).map((r) => r.range)) : this.move.range;
  }

  // Far enough to be a rep: half a normal one at first, then half of yours.
  private get far(): number {
    return Math.max(this.move.least ?? this.move.range * 0.35, Math.min(this.move.range, this.usual) * 0.55);
  }

  // The last rep went clearly less far than your own first three.
  get short(): boolean {
    return this.reps.length > 3 && this.reps[this.reps.length - 1].range < median(this.reps.slice(0, 3).map((r) => r.range)) * 0.85;
  }

  // Returns true when this picture finished a rep.
  push(p: Pose, t: number): boolean {
    const l = lean(p);
    const standing = this.start && !this.move.floor && !this.move.roams;
    const near = standing && (size(p) > size(this.start!) * 1.35 || Math.abs(hipX(p) - hipX(this.start!)) > 0.28);
    if ((this.move.upright && l > 35) || (this.move.lying && l < 40) || near) {
      this.reset(); // picking up or putting down the weights, getting up, walking to the phone
      return false;
    }
    const seen = this.move.value(p);
    if (seen == null) return false;
    const v0 = this.move.scaled && this.start ? (seen * 0.25) / (size(this.start) || 0.25) : seen;
    // One bad picture is ignored (middle of three), then a light smoothing.
    this.raw = [...this.raw, v0].slice(-3);
    const mid = median(this.raw);
    const dt = this.lastT ? t - this.lastT : 0;
    const k = this.smooth == null || dt > 500 ? 1 : 1 - Math.exp(-dt / 45);
    const v = (this.smooth = (this.smooth ?? mid) + (mid - (this.smooth ?? mid)) * k);
    this.lastT = t;
    // The smoothing above runs one picture behind, so the look does too.
    const now = look(p);
    this.track.push({ t, v, look: this.before ?? now });
    this.before = now;
    if (this.track.length > 600) this.track.splice(0, 200);

    // Floor press and push-ups can start at the bottom: that first press is a rep too.
    if (this.fresh) {
      this.fresh = false;
      // (Only for bends: a place in the picture says nothing about top or bottom.)
      if (this.move.lift === "back" && !this.move.scaled && !this.move.roams && v > this.move.range * 0.85) {
        this.up = true;
        this.high = v;
        this.low = v - this.move.range;
      }
    }

    if (!this.up) {
      if (v <= this.low) {
        this.low = v;
        // Coming all the way back shows how far that rep really went.
        const last = this.reps.at(-1);
        if (last && this.peak != null) last.range = Math.min(this.peak - v, this.reps.length > 2 ? this.usual * 1.4 : Infinity);
      }
      if (v - this.low > this.far) {
        this.up = true;
        this.high = v;
        this.lastMove = t;
      }
      return false;
    }
    if (v >= this.high) this.high = v;
    let range = this.high - this.low;
    // Much further than a rep: you also brought the weights up or down to start.
    // Then coming back by most of a usual rep is enough.
    const extra = range > this.usual * 1.4;
    if (this.high - v < (extra ? this.usual * 0.6 : range * 0.7)) return false;
    if (extra) range = this.usual;
    if (!this.right()) {
      this.skipped++;
      this.lastMove = t;
      this.up = false;
      this.low = v;
      this.high = -Infinity;
      this.track = this.track.slice(-3);
      return false;
    }
    if (this.move.endLying && l < 40) {
      this.reset();
      return false;
    }
    // Nobody finishes two reps this close together: it was one, seen badly.
    if (this.reps.length && t - this.doneAt < 420) {
      this.up = false;
      this.low = v;
      return false;
    }
    this.doneAt = t;
    this.peak = extra ? this.high : null;
    this.reps.push({ range, ms: this.hardHalf(range) });
    this.lastMove = t;
    this.up = false;
    this.low = v;
    this.high = -Infinity;
    this.track = this.track.slice(-3);
    return true;
  }

  // The rep just made, seen at its far end and at its start.
  private right(): boolean {
    const is = IS[this.move.key] ?? (this.move.like ? LIKE[this.move.like] : undefined);
    const range = this.high - this.low;
    const top = this.track.filter((s) => s.v > this.high - range * 0.2);
    const low = this.track.filter((s) => s.v < this.low + range * 0.3);
    if (!top.length || !low.length) return true; // too few pictures to say
    const a = middle(top.map((s) => s.look));
    const b = middle(low.map((s) => s.look));
    return (!is || is(a, b)) && seenLike(this.move.key, a, b);
  }

  private reset() {
    this.up = false;
    this.low = Infinity;
    this.high = -Infinity;
    this.smooth = null;
    this.raw = [];
    this.before = null;
    this.track = [];
  }

  // Time through the middle of the hard half (pauses at either end don't count).
  private hardHalf(range: number): number {
    const lo = this.high - range * (this.move.lift === "out" ? 0.8 : 0.55);
    const hi = this.high - range * 0.15;
    const top = this.track.reduce((b, s, i) => (s.v > this.track[b].v ? i : b), 0);
    if (this.move.lift === "out") {
      const before = this.track.slice(0, top + 1);
      const a = before.findLast((s) => s.v <= lo);
      const b = before.find((s) => s.v >= hi && (!a || s.t > a.t));
      return a && b ? b.t - a.t : 0;
    }
    const after = this.track.slice(top);
    const a = after.findLast((s) => s.v >= hi);
    const b = after.find((s) => s.v <= lo);
    return a && b ? b.t - a.t : 0;
  }
}

const hipX = (p: Pose) => (p.img[23].x + p.img[24].x) / 2;

// How far the back is from upright, in degrees.
export function lean(p: Pose): number {
  const dx = ((p.img[11].x + p.img[12].x) / 2 - (p.img[23].x + p.img[24].x) / 2) * p.aspect;
  const dy = (p.img[23].y + p.img[24].y) / 2 - (p.img[11].y + p.img[12].y) / 2;
  return Math.abs((Math.atan2(dx, dy) * 180) / Math.PI);
}

// You against you: the end of the set beside its start. Only what was measured,
// and only when there were enough pictures to be sure; otherwise nothing.
export function compare(reps: Rep[], fps: number): string | null {
  if (reps.length < 6 || fps < 1) return null;
  const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  const start = avg(reps.slice(0, 3).map((r) => r.ms));
  const timed = [...reps.slice(0, 3), ...reps.slice(-2)].every((r) => r.ms > 0) && start >= 5 * (1000 / fps);
  const slower = timed ? Math.round((avg(reps.slice(-2).map((r) => r.ms)) / start - 1) * 100) : null;
  const first = median(reps.slice(0, 3).map((r) => r.range));
  const later = reps.slice(3);
  const short = later.filter((r) => r.range < first * 0.85).length;
  const parts = [
    slower != null && slower >= 25 ? `your last 2 reps were about ${Math.round(slower / 5) * 5}% slower than your first 3` : null,
    short ? `${short} of your later reps ${short === 1 ? "was" : "were"} shorter than your first ones` : null,
  ].filter(Boolean);
  if (parts.length) {
    const s = parts.join(", and ");
    return `${s[0].toUpperCase()}${s.slice(1)}.`;
  }
  return slower != null && Math.abs(slower) < 12 && reps.every((r) => Math.abs(r.range / first - 1) < 0.15) ? "Same speed and range from start to finish." : null;
}
