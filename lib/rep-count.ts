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

export type Load = "upper" | "legs" | "jump" | "run" | "heavy";
export type CountMove = {
  key: string; // the 3D move with the same key shows how to stand
  name: string;
  group: "Arms and shoulders" | "Legs" | "Floor" | "Cardio";
  gear: "Dumbbells" | "No equipment";
  stand: string; // one line: where you stand
  cam: "front" | "angle" | "side";
  loads: Load[]; // what an injury note can rule out
  value: (p: Pose) => number | null;
  range: number; // how far a normal rep moves that number
  lift: "out" | "back"; // which half is the hard half
  body: "upper" | "all" | "arm" | "leg" | "side"; // what must be in the picture (arm, leg, side: one side of you is enough)
  upright?: boolean; // standing upright move: bending over (picking weights up) never counts
  least?: number; // never count less than this (walking bends the knees too)
  endLying?: boolean; // a rep only counts back down on the floor, so standing up isn't one
  lying?: boolean; // floor move: sitting or standing up at the end never counts
};

const FACE = "Face the camera, about 2 metres away.";
const ANGLE = "Turn a little to one side, about 2 metres away.";
const SIDE = "Side to the camera, about 2.5 metres away. Phone low, near the floor.";

export const COUNT_MOVES: CountMove[] = [
  { key: "lateral-raise", name: "Dumbbell lateral raise", group: "Arms and shoulders", gear: "Dumbbells", stand: FACE, cam: "front", loads: ["upper"], value: armOut("both"), range: 70, lift: "out", body: "upper", upright: true },
  { key: "front-raise", name: "Dumbbell front raise", group: "Arms and shoulders", gear: "Dumbbells", stand: ANGLE, cam: "angle", loads: ["upper"], value: armOut("both"), range: 70, lift: "out", body: "arm", upright: true },
  { key: "seated-db-shoulder-press", name: "Dumbbell shoulder press", group: "Arms and shoulders", gear: "Dumbbells", stand: FACE, cam: "front", loads: ["upper"], value: handsUp, range: 70, lift: "out", body: "upper", upright: true },
  { key: "dumbbell-curl", name: "Dumbbell curl", group: "Arms and shoulders", gear: "Dumbbells", stand: `${ANGLE} Both arms together.`, cam: "angle", loads: ["upper"], value: elbow("both"), range: 100, lift: "out", body: "arm", upright: true },
  { key: "db-hammer-curl", name: "Dumbbell hammer curl", group: "Arms and shoulders", gear: "Dumbbells", stand: `${ANGLE} Both arms together.`, cam: "angle", loads: ["upper"], value: elbow("both"), range: 100, lift: "out", body: "arm", upright: true },
  // Overhead triceps is left out: behind the head the camera loses the hands (10 counted for 6 in testing).
  { key: "dumbbell-row", name: "One-arm dumbbell row", group: "Arms and shoulders", gear: "Dumbbells", stand: "Side to the camera, the working arm on the camera's side. About 2 metres away.", cam: "side", loads: ["upper", "heavy"], value: elbow("clear"), range: 65, lift: "out", body: "arm" },
  { key: "bodyweight-squat", name: "Bodyweight squat", group: "Legs", gear: "No equipment", stand: ANGLE, cam: "angle", loads: ["legs"], value: knee("both"), range: 85, lift: "back", body: "all" },
  { key: "goblet-squat", name: "Goblet squat", group: "Legs", gear: "Dumbbells", stand: ANGLE, cam: "angle", loads: ["legs", "heavy"], value: knee("both"), range: 85, lift: "back", body: "all" },
  { key: "reverse-lunge", name: "Reverse lunge", group: "Legs", gear: "No equipment", stand: "Side to the camera, about 2 metres away.", cam: "side", loads: ["legs"], value: knee("max"), range: 75, lift: "back", body: "leg", least: 62 },
  { key: "push-up", name: "Push-up", group: "Floor", gear: "No equipment", stand: SIDE, cam: "side", loads: ["upper"], value: elbow("clear"), range: 70, lift: "back", body: "arm", lying: true },
  { key: "knee-push-up", name: "Knee push-up", group: "Floor", gear: "No equipment", stand: SIDE, cam: "side", loads: ["upper"], value: elbow("clear"), range: 70, lift: "back", body: "arm", lying: true },
  { key: "floor-press", name: "Dumbbell floor press", group: "Floor", gear: "Dumbbells", stand: SIDE, cam: "side", loads: ["upper"], value: elbow("clear"), range: 70, lift: "back", body: "arm", lying: true },
  { key: "glute-bridge", name: "Glute bridge", group: "Floor", gear: "No equipment", stand: SIDE, cam: "side", loads: ["legs"], value: hipOpen("clear"), range: 45, lift: "out", body: "side", lying: true },
  { key: "sit-up", name: "Sit-up", group: "Floor", gear: "No equipment", stand: SIDE, cam: "side", loads: ["legs", "heavy"], value: hipBend("clear"), range: 80, lift: "out", body: "side", endLying: true },
  { key: "lying-leg-raise", name: "Lying leg raise", group: "Floor", gear: "No equipment", stand: SIDE, cam: "side", loads: ["legs"], value: hipBend("clear"), range: 65, lift: "out", body: "side", lying: true },
  { key: "jumping-jacks", name: "Jumping jacks", group: "Cardio", gear: "No equipment", stand: FACE, cam: "front", loads: ["legs", "jump", "run"], value: armOut("both"), range: 110, lift: "out", body: "all" },
  { key: "high-knees", name: "High knees", group: "Cardio", gear: "No equipment", stand: `Side to the camera, about 2 metres away. Left and right together count as one.`, cam: "side", loads: ["legs", "jump", "run"], value: hipBend("clear"), range: 65, lift: "out", body: "leg" },
  { key: "burpee", name: "Burpee", group: "Cardio", gear: "No equipment", stand: "Side to the camera, about 3 metres away.", cam: "side", loads: ["legs", "jump", "upper"], value: chestLow, range: 26, lift: "back", body: "side" },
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
  const inside = (j: Joint) => vis(j) > 0.5 && j.x > 0.01 && j.x < 0.99 && j.y > 0.01 && j.y < 0.99;
  const all = m.body !== "upper" && m.body !== "all" ? [0, 1].some((i) => groups.every((g) => inside(p.img[g[i]]))) : groups.every((g) => g.every((i) => inside(p.img[i])));
  if (!all) return "out";
  return size(p) < 0.09 ? "far" : "ok";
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

  // Returns true when this picture finished a rep.
  push(p: Pose, t: number): boolean {
    const l = lean(p);
    const standing = this.start && this.move.group !== "Floor" && this.move.key !== "burpee";
    const near = standing && (size(p) > size(this.start!) * 1.35 || Math.abs(hipX(p) - hipX(this.start!)) > 0.28);
    if ((this.move.upright && l > 35) || (this.move.lying && l < 40) || near) {
      this.reset(); // picking up or putting down the weights, getting up, walking to the phone
      return false;
    }
    const v0 = this.move.value(p);
    if (v0 == null) return false;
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
      if (this.move.lift === "back" && v > this.move.range * 0.85) {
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
    const is = IS[this.move.key];
    if (!is) return true;
    const range = this.high - this.low;
    const top = this.track.filter((s) => s.v > this.high - range * 0.2);
    const low = this.track.filter((s) => s.v < this.low + range * 0.3);
    if (!top.length || !low.length) return true; // too few pictures to say
    return is(middle(top.map((s) => s.look)), middle(low.map((s) => s.look)));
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
