// A small 2D forward-kinematics rig for the exercise demos ("Show move").
// Pure module, no React, no DOM: poseToSvg(def, t) returns SVG markup, used by
// the in-app component and by scripts/motion-contact-sheet.mjs (visual QA).
// Imports are relative on purpose so the QA script can transpile it alone.
//
// Angles are absolute directions in degrees: 0 = straight down, 90 = forward
// (the way the figure faces, screen right), 180 = up, -90 = backward.
// dir(θ) = (sin θ, cos θ) in screen coordinates (y grows downward).
// The floor is y = 0; the figure stands on it at negative y.

export type P = [number, number];

export type AnchorName =
  | "heel" | "toe" | "ankle" | "knee" | "hip" | "shoulder" | "elbow" | "hand" | "head" | "back"
  | "heelF" | "toeF" | "ankleF" | "kneeF" | "elbowF" | "handF";

export type Pose = {
  t?: number; // torso: hip → shoulder direction (180 upright)
  h?: number; // neck/head direction (default: torso)
  th?: number; sh?: number; ft?: number; // near thigh, shin, foot (heel → toe)
  thF?: number; shF?: number; ftF?: number; // far leg (defaults to near)
  ua?: number; fa?: number; hd?: number; // near upper arm, forearm, wrist bend
  uaF?: number; faF?: number; // far arm (defaults to near)
  fp?: number; // feet-relative mode only: point the toes by this much
  uaS?: number; faS?: number; // arm foreshortening (limb swinging toward/away from the camera)
  shy?: number; // shoulder shrug (moves the arm roots up the torso)
  arch?: number; // spine: + rounds the back (cat), − arches it (cow)
  footIK?: P | null; footIKF?: P | null; // ankle targets (world)
  handIK?: P | null; handIKF?: P | null; // grip targets (world)
  dx?: number; dy?: number; // shift the anchor (jumps, steps)
  anchor?: AnchorName; at?: P; // per-key anchor override
};

type Full = {
  t: number; h: number;
  th: number; sh: number; ft: number | null;
  thF: number; shF: number; ftF: number | null;
  ua: number; fa: number; hd: number; uaF: number; faF: number;
  fp: number; uaS: number; faS: number; shy: number; arch: number;
  w: { footIK: number; footIKF: number; handIK: number; handIKF: number };
  footIK: P | null; footIKF: P | null; handIK: P | null; handIKF: P | null;
  dx: number; dy: number;
};

export type Prop =
  | { k: "db"; hand?: "near" | "far" | "both"; long?: boolean } // dumbbell (long = seen lengthwise, hammer grip)
  | { k: "kb"; hand?: "near" | "both"; swing?: boolean } // kettlebell
  | { k: "bar"; r?: number; on?: "hand" | "back" | "hip" | "front" } // barbell end-on (r = plate radius)
  | { k: "plate"; r?: number } // a single weight plate held in the hands
  | { k: "cable"; from: P; post?: boolean; hand?: "near" | "far" } // handle + line to a pulley
  | { k: "band"; from: P | "foot"; hand?: "near" | "far" } // band from the hands to an anchor
  | { k: "bench"; pad: P[]; legs?: number[] } // pad polyline (top surface), legs at x
  | { k: "box"; x1: number; x2: number; h: number }
  | { k: "pullbar"; at: P; stand?: boolean } // bar end-on (stand = dip bars on a post)
  | { k: "mat"; x1: number; x2: number }
  | { k: "rope" } // jump rope
  | { k: "wheel" } // ab wheel at the hands
  | { k: "landmine"; pivot: P }
  | { k: "battle"; to: P }
  | { k: "seat"; at: P | "hip"; w?: number } // machine / rower seat
  | { k: "post"; x: number; top: number; w?: number } // machine upright
  | { k: "lever"; pivot: P; to: "ankle" | "hand" | "knee" | "ankleF"; pad?: boolean }
  | { k: "sled"; to: "foot" } // leg-press footplate on the feet
  | { k: "rail"; from: P; to: P } // straight machine rail / frame line
  | { k: "treadmill"; x1: number; x2: number }
  | { k: "bike"; crank: P; seat: P; bars: P }
  | { k: "rower"; x1: number; x2: number; fly: P; y: number }
  | { k: "pad"; at: P; r?: number }; // fixed roller pad (preacher / ham curl)

export type Equip =
  | "bodyweight" | "dumbbell" | "kettlebell" | "barbell" | "cable" | "band"
  | "machine" | "bench" | "box" | "pullup_bar" | "mat" | "jump_rope" | "ab_wheel" | "plate";

export type MotionDef = {
  key: string;
  name: string;
  group: string; // LIST.md grouping
  aliases?: string[];
  equipment: Equip[];
  view?: "side" | "front";
  cues: string[];
  keys: Pose[];
  holds?: number[]; // per key, share of a beat spent still (default 0.35)
  dur?: number; // ms per loop (default 2800)
  anchor: AnchorName;
  at?: P;
  armsRel?: boolean; // arm angles relative to the torso
  feetRel?: boolean; // foot angle follows the shin (non-weight-bearing feet)
  farPhase?: number; // far leg runs this far behind in the cycle (0.5 = alternate)
  farPhaseArms?: number; // same for the far arm
  dyn?: (t: number, p: Full) => Full; // continuous motion (cranks, ropes)
  projected?: boolean; // arms drawn foreshortened: skip the elbow check
  props?: Prop[];
  noShadow?: boolean;
};

// ── geometry ─────────────────────────────────────────────────────────────────

const RAD = Math.PI / 180;
export const dir = (deg: number): P => [Math.sin(deg * RAD), Math.cos(deg * RAD)];
const add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1]];
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]];
const mul = (a: P, k: number): P => [a[0] * k, a[1] * k];
const len = (a: P) => Math.hypot(a[0], a[1]);
const angOf = (v: P) => Math.atan2(v[0], v[1]) / RAD;
const lerp = (a: number, b: number, e: number) => a + (b - a) * e;
const lerpP = (a: P, b: P, e: number): P => [lerp(a[0], b[0], e), lerp(a[1], b[1], e)];
export const wrap = (d: number) => {
  let x = ((d + 180) % 360 + 360) % 360 - 180;
  if (x === -180) x = 180;
  return x;
};

// Body proportions (world units ≈ px at 1×; a standing figure is ~245 tall).
export const L = {
  thigh: 64, shin: 62, torso: 70, neck: 11, upper: 44, fore: 40, hand: 9,
  heel: 8, toe: 27, sole: 7, hipW: 10, shoW: 20,
};

// ── keyframes → one pose ─────────────────────────────────────────────────────

const STAND: Full = {
  t: 180, h: 180, th: 0, sh: 0, ft: null, thF: 0, shF: 0, ftF: null,
  ua: 4, fa: 10, hd: 0, uaF: 4, faF: 10, fp: 0, uaS: 1, faS: 1, shy: 0, arch: 0,
  w: { footIK: 0, footIKF: 0, handIK: 0, handIKF: 0 },
  footIK: null, footIKF: null, handIK: null, handIKF: null, dx: 0, dy: 0,
};

// Front view: a far-side IK target defaults to the near one mirrored about x = 0.
function resolve(p: Pose, front: boolean, feetRel: boolean): Full {
  const t = p.t ?? STAND.t;
  const th = p.th ?? 0, sh = p.sh ?? 0, ua = p.ua ?? STAND.ua, fa = p.fa ?? STAND.fa;
  const m = (q: P | null | undefined): P | null => (q ? (front ? [-q[0], q[1]] : q) : null);
  const footIK = p.footIK ?? null;
  const footIKF = p.footIKF === undefined ? m(p.footIK) : p.footIKF;
  const handIK = p.handIK ?? null;
  const handIKF = p.handIKF === undefined ? m(p.handIK) : p.handIKF;
  return {
    t, h: p.h ?? t,
    // planted feet default to flat (90) so they blend smoothly into pointed toes
    th, sh, ft: p.ft ?? (feetRel || front ? null : 90),
    thF: p.thF ?? th, shF: p.shF ?? sh, ftF: p.ftF ?? p.ft ?? (feetRel || front ? null : 90),
    ua, fa, hd: p.hd ?? 0, uaF: p.uaF ?? ua, faF: p.faF ?? fa, fp: p.fp ?? 0,
    uaS: p.uaS ?? 1, faS: p.faS ?? 1, shy: p.shy ?? 0, arch: p.arch ?? 0,
    w: { footIK: footIK ? 1 : 0, footIKF: footIKF ? 1 : 0, handIK: handIK ? 1 : 0, handIKF: handIKF ? 1 : 0 },
    footIK, footIKF, handIK, handIKF,
    dx: p.dx ?? 0, dy: p.dy ?? 0,
  };
}

const NUM_KEYS = ["t", "h", "th", "sh", "thF", "shF", "ua", "fa", "hd", "uaF", "faF", "fp", "uaS", "faS", "shy", "arch", "dx", "dy"] as const;
const IK_KEYS = ["footIK", "footIKF", "handIK", "handIKF"] as const;

function mix(a: Full, b: Full, e: number): Full {
  const o = { ...a };
  for (const k of NUM_KEYS) o[k] = lerp(a[k], b[k], e);
  o.ft = a.ft != null && b.ft != null ? lerp(a.ft, b.ft, e) : a.ft ?? b.ft;
  o.ftF = a.ftF != null && b.ftF != null ? lerp(a.ftF, b.ftF, e) : a.ftF ?? b.ftF;
  o.w = { ...a.w };
  for (const k of IK_KEYS) {
    const x = a[k], y = b[k];
    o[k] = x && y ? lerpP(x, y, e) : x ?? y;
    o.w[k] = lerp(a.w[k], b.w[k], e); // IK fades in/out against the FK angles
  }
  return o;
}

// Eased in/out with a still hold on every key.
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

type Sampled = { pose: Full; a: number; b: number; e: number };

function sampleKeys(def: MotionDef, t: number): Sampled {
  const keys = def.keys;
  const n = keys.length;
  const front = def.view === "front";
  const resolve1 = (p: Pose) => resolve(p, front, !!def.feetRel);
  const holds = keys.map((_, i) => def.holds?.[i] ?? 0.35);
  const total = holds.reduce((s, h) => s + h + 1, 0); // each key: hold + 1 move
  let x = (((t % 1) + 1) % 1) * total;
  for (let i = 0; i < n; i++) {
    const A = resolve1(keys[i]);
    if (x < holds[i]) return { pose: A, a: i, b: i, e: 0 };
    x -= holds[i];
    if (x < 1 || i === n - 1) {
      const j = (i + 1) % n;
      const e = ease(Math.min(1, x));
      return { pose: mix(A, resolve1(keys[j]), e), a: i, b: j, e };
    }
    x -= 1;
  }
  return { pose: resolve1(keys[0]), a: 0, b: 0, e: 0 };
}

// Key positions on the 0..1 loop (start of each key's hold, middle of its hold).
export function keyTimes(def: MotionDef): number[] {
  const holds = def.keys.map((_, i) => def.holds?.[i] ?? 0.35);
  const total = holds.reduce((s, h) => s + h + 1, 0);
  let acc = 0;
  return holds.map((h) => {
    const at = (acc + h / 2) / total;
    acc += h + 1;
    return at;
  });
}

// ── solving ──────────────────────────────────────────────────────────────────

export type Joints = {
  view: "side" | "front";
  t: number; h: number; arch: number;
  hip: P; hipF: P; neck: P; sho: P; shoF: P; head: P;
  knee: P; ankle: P; heel: P; toe: P; ft: number; th: number; sh: number;
  kneeF: P; ankleF: P; heelF: P; toeF: P; ftF: number; thF: number; shF: number;
  elbow: P; wrist: P; hand: P; ua: number; fa: number; hdir: number;
  elbowF: P; wristF: P; handF: P; uaF: number; faF: number; hdirF: number;
  back: P;
};

// Two-bone IK from root r to target, choosing the bend that keeps the joint
// anatomical: knees flex backward (lower − upper ≤ 0), elbows forward (≥ 0).
function ik(r: P, target: P, a: number, b: number, kind: "leg" | "arm", mirror = false): [number, number] {
  const v = sub(target, r);
  const d = Math.min(a + b - 0.01, Math.max(Math.abs(a - b) + 0.01, len(v)));
  const phi = angOf(v);
  const cos = (a * a + d * d - b * b) / (2 * a * d);
  const alpha = Math.acos(Math.max(-1, Math.min(1, cos))) / RAD;
  const tip = add(r, mul(dir(phi), d));
  let best: [number, number] = [phi, phi];
  let bestScore = -Infinity;
  for (const s of [1, -1]) {
    const up = phi + s * alpha;
    const mid = add(r, mul(dir(up), a));
    const lo = angOf(sub(tip, mid));
    const flex = wrap(lo - up);
    const score = (kind === "leg" ? -flex : flex) * (mirror ? -1 : 1);
    if (score > bestScore) {
      bestScore = score;
      best = [up, lo];
    }
  }
  return best;
}

function legChain(hip: P, th: number, sh: number, ft: number | null, fp: number, feetRel: boolean) {
  const knee = add(hip, mul(dir(th), L.thigh));
  const ankle = add(knee, mul(dir(sh), L.shin));
  const f = ft ?? (feetRel ? sh + 90 - fp : 90);
  const down = dir(f - 90);
  const heel = add(add(ankle, mul(dir(f), -L.heel)), mul(down, L.sole));
  const toe = add(add(ankle, mul(dir(f), L.toe)), mul(down, L.sole));
  return { knee, ankle, heel, toe, ft: f };
}

function armChain(sho: P, ua: number, fa: number, hd: number, uaS = 1, faS = 1) {
  const elbow = add(sho, mul(dir(ua), L.upper * uaS));
  const wrist = add(elbow, mul(dir(fa), L.fore * faS));
  const hdir = fa + hd;
  const hand = add(wrist, mul(dir(hdir), L.hand * 0.75));
  return { elbow, wrist, hand, hdir };
}

function solveAt(def: MotionDef, p: Full, root: P): Joints {
  const view = def.view ?? "side";
  const u = dir(p.t);
  const side = view === "side";
  const perp: P = [-u[1], u[0]]; // near side in front view (screen right when upright)
  const hip = side ? root : add(root, mul(perp, L.hipW));
  const hipF = side ? root : add(root, mul(perp, -L.hipW));
  const neck = add(root, mul(u, L.torso));
  const shoC = add(neck, mul(u, p.shy));
  const sho = side ? shoC : add(shoC, mul(perp, L.shoW));
  const shoF = side ? shoC : add(shoC, mul(perp, -L.shoW));
  // Front view: limb angles are relative to the torso and mirrored for the far side.
  const rot = side ? 0 : p.t - 180;
  const nA = (x: number) => (side ? x : rot + x);
  const fA = (x: number) => (side ? x : rot - x);
  const armsRel = side && def.armsRel ? p.t - 180 : 0;
  const feetRel = !!def.feetRel;

  const blend = (fk: [number, number], tgt: P | null, w: number, solve: (q: P) => [number, number]): [number, number] => {
    if (!tgt || w <= 0) return fk;
    const s = solve(tgt);
    return w >= 1 ? s : [fk[0] + wrap(s[0] - fk[0]) * w, fk[1] + wrap(s[1] - fk[1]) * w];
  };
  const [th, sh] = blend([nA(p.th), nA(p.sh)], p.footIK, p.w.footIK, (q) => ik(hip, q, L.thigh, L.shin, "leg"));
  const [thF, shF] = blend([fA(p.thF), fA(p.shF)], p.footIKF, p.w.footIKF, (q) => ik(hipF, q, L.thigh, L.shin, "leg", !side));
  const legN = legChain(hip, th, sh, p.ft == null ? null : nA(p.ft), p.fp, feetRel || !side);
  const legF = legChain(hipF, thF, shF, p.ftF == null ? null : fA(p.ftF), p.fp, feetRel || !side);

  const gripLen = L.fore * p.faS + L.hand * 0.75;
  const upLen = L.upper * p.uaS;
  const [ua, fa] = blend([nA(p.ua + armsRel), nA(p.fa + armsRel)], p.handIK, p.w.handIK, (q) => ik(sho, q, upLen, gripLen, "arm"));
  const [uaF, faF] = blend([fA(p.uaF + armsRel), fA(p.faF + armsRel)], p.handIKF, p.w.handIKF, (q) => ik(shoF, q, upLen, gripLen, "arm", !side));
  const armN = armChain(sho, ua, fa, p.hd, p.uaS, p.faS);
  const armF = armChain(shoF, uaF, faF, side ? p.hd : -p.hd, p.uaS, p.faS);

  const hu = dir(p.h);
  const hn: P = [-hu[1], hu[0]];
  const head = add(add(neck, mul(hu, L.neck + 13)), side ? mul(hn, 3) : [0, 0]);
  const back = add(add(root, mul(u, L.torso * 0.55)), mul(perp, side ? -16 : 0));

  return {
    view, t: p.t, h: p.h, arch: p.arch, hip, hipF, neck, sho, shoF, head, back,
    knee: legN.knee, ankle: legN.ankle, heel: legN.heel, toe: legN.toe, ft: legN.ft, th, sh,
    kneeF: legF.knee, ankleF: legF.ankle, heelF: legF.heel, toeF: legF.toe, ftF: legF.ft, thF, shF,
    elbow: armN.elbow, wrist: armN.wrist, hand: armN.hand, ua, fa, hdir: armN.hdir,
    elbowF: armF.elbow, wristF: armF.wrist, handF: armF.hand, uaF, faF, hdirF: armF.hdir,
  };
}

function anchorPoint(j: Joints, a: AnchorName): P {
  switch (a) {
    case "heel": return j.heel;
    case "toe": return j.toe;
    case "ankle": return j.ankle;
    case "knee": return j.knee;
    case "hip": return j.hip;
    case "shoulder": return j.sho;
    case "elbow": return j.elbow;
    case "hand": return j.hand;
    case "head": return j.head;
    case "back": return j.back;
    case "heelF": return j.heelF;
    case "toeF": return j.toeF;
    case "ankleF": return j.ankleF;
    case "kneeF": return j.kneeF;
    case "elbowF": return j.elbowF;
    case "handF": return j.handF;
  }
}

// IK limbs need the root first, so place the body with FK limbs, then solve IK.
function placeRoot(def: MotionDef, p: Full, anchor: AnchorName, at: P): P {
  const noIK: Full = { ...p, w: { footIK: 0, footIKF: 0, handIK: 0, handIKF: 0 } };
  const j = solveAt(def, noIK, [0, 0]);
  const a = anchorPoint(j, anchor);
  return [at[0] - a[0] + p.dx, at[1] - a[1] + p.dy];
}

export function poseAt(def: MotionDef, t: number): { pose: Full; joints: Joints } {
  const s = sampleKeys(def, t);
  let pose = s.pose;
  if (def.farPhase || def.farPhaseArms) {
    const legs = def.farPhase ? sampleKeys(def, t + def.farPhase).pose : null;
    const arms = def.farPhaseArms ? sampleKeys(def, t + def.farPhaseArms).pose : null;
    pose = { ...pose };
    pose.w = { ...pose.w };
    if (legs) {
      pose.thF = legs.th; pose.shF = legs.sh; pose.ftF = legs.ft; pose.footIKF = legs.footIK; pose.w.footIKF = legs.w.footIK;
    }
    if (arms) {
      pose.uaF = arms.ua; pose.faF = arms.fa; pose.handIKF = arms.handIK; pose.w.handIKF = arms.w.handIK;
    }
  }
  if (def.dyn) pose = def.dyn(((t % 1) + 1) % 1, pose);
  const ka = def.keys[s.a], kb = def.keys[s.b];
  const ra = placeRoot(def, pose, ka.anchor ?? def.anchor, ka.at ?? def.at ?? [0, 0]);
  const rb = s.a === s.b ? ra : placeRoot(def, pose, kb.anchor ?? def.anchor, kb.at ?? def.at ?? [0, 0]);
  const root = lerpP(ra, rb, s.e);
  return { pose, joints: solveAt(def, pose, root) };
}

// ── drawing ──────────────────────────────────────────────────────────────────

const C = {
  body: "var(--figure)",
  limb: "var(--figure-limb)",
  far: "var(--figure-far)",
  prop: "var(--figure-prop)",
  propDark: "var(--figure-prop-dark)",
  kit: "var(--figure-kit)",
  kitDark: "var(--figure-kit-dark)",
  shadow: "var(--figure-shadow)",
};

const f1 = (n: number) => (Math.round(n * 10) / 10).toString();
const pt = (p: P) => `${f1(p[0])} ${f1(p[1])}`;

// Tapered limb from a to b with rounded ends; `bulge` swells one side
// (sign picks the side: + = the limb's front when it points down).
function limb(a: P, b: P, w1: number, w2: number, bulge: number, fill: string): string {
  const v = sub(b, a);
  const l = len(v) || 1;
  const u: P = [v[0] / l, v[1] / l];
  const n: P = [u[1], -u[0]];
  const bf = Math.max(0, bulge), bb = Math.max(0, -bulge);
  const a1 = add(a, mul(n, w1 / 2)), a2 = add(a, mul(n, -w1 / 2));
  const b1 = add(b, mul(n, w2 / 2)), b2 = add(b, mul(n, -w2 / 2));
  const c1 = add(add(a2, mul(u, l * 0.35)), mul(n, -bb - 1));
  const c2 = add(add(b2, mul(u, -l * 0.3)), mul(n, -bb * 0.6 - 0.5));
  const c3 = add(add(b1, mul(u, -l * 0.3)), mul(n, bf * 0.6 + 0.5));
  const c4 = add(add(a1, mul(u, l * 0.35)), mul(n, bf + 1));
  const capB = add(b, mul(u, w2 * 0.55));
  const capA = add(a, mul(u, -w1 * 0.55));
  return `<path d="M${pt(a2)} C${pt(c1)} ${pt(c2)} ${pt(b2)} Q${pt(capB)} ${pt(b1)} C${pt(c3)} ${pt(c4)} ${pt(a1)} Q${pt(capA)} ${pt(a2)} Z" fill="${fill}"/>`;
}

const circle = (c: P, r: number, fill: string, extra = "") =>
  `<circle cx="${f1(c[0])}" cy="${f1(c[1])}" r="${f1(r)}" fill="${fill}"${extra}/>`;

// Shape in a local frame: s along `u` from `o`, x along `n`.
function localPath(o: P, u: P, n: P, cmds: (string | [number, number])[]): string {
  return cmds
    .map((c) => (typeof c === "string" ? c : pt(add(add(o, mul(u, c[0])), mul(n, c[1])))))
    .join(" ");
}

function torsoSide(j: Joints, fill: string): string {
  const u = dir(j.t);
  const nf: P = [-u[1], u[0]]; // chest side
  const T = L.torso;
  const a = j.arch; // + rounds the back, − sags it
  const d = localPath(j.hip, u, nf, [
    "M", [-6, -15],
    "C", [12, -20 - a], [T - 22, -20 - a], [T - 4, -14],
    "Q", [T + 9, -2], [T + 1, 13],
    "C", [T - 12, 23 - a], [28, 21 - a], [2, 15],
    "Q", [-12, 2], [-6, -15], "Z",
  ]);
  const hu = dir(j.h);
  const hn: P = [-hu[1], hu[0]];
  const neck = localPath(j.neck, hu, hn, ["M", [-4, -5], "L", [L.neck + 4, -4], "L", [L.neck + 4, 6], "L", [-4, 6], "Z"]);
  const ang = -j.h + 180; // ellipse long axis along the head direction
  const head = `<ellipse cx="${f1(j.head[0])}" cy="${f1(j.head[1])}" rx="13" ry="15.5" transform="rotate(${f1(ang)} ${f1(j.head[0])} ${f1(j.head[1])})" fill="${fill}"/>`;
  const nose = circle(add(add(j.head, mul(hn, 12)), mul(hu, -1)), 3.6, fill);
  return `<path d="${d}" fill="${fill}"/><path d="${neck}" fill="${fill}"/>${head}${nose}`;
}

function torsoFront(j: Joints, fill: string): string {
  const u = dir(j.t);
  const n: P = [-u[1], u[0]];
  const T = L.torso;
  const d = localPath(j.hip.map((v, i) => (v + j.hipF[i]) / 2) as P, u, n, [
    "M", [-8, 0],
    "Q", [-8, 19], [4, 19],
    "C", [24, 16], [40, 20], [T - 6, 25],
    "Q", [T + 6, 25], [T + 4, 0],
    "Q", [T + 6, -25], [T - 6, -25],
    "C", [40, -20], [24, -16], [4, -19],
    "Q", [-8, -19], [-8, 0], "Z",
  ]);
  const hu = dir(j.h);
  const hn: P = [-hu[1], hu[0]];
  const neck = localPath(j.neck, hu, hn, ["M", [-2, -5.5], "L", [L.neck + 4, -5], "L", [L.neck + 4, 5], "L", [-2, 5.5], "Z"]);
  const ang = -j.h + 180;
  const head = `<ellipse cx="${f1(j.head[0])}" cy="${f1(j.head[1])}" rx="12.5" ry="15.5" transform="rotate(${f1(ang)} ${f1(j.head[0])} ${f1(j.head[1])})" fill="${fill}"/>`;
  return `<path d="${d}" fill="${fill}"/><path d="${neck}" fill="${fill}"/>${head}`;
}

function legSvg(hip: P, knee: P, ankle: P, heel: P, toe: P, ft: number, fill: string, front: boolean, mirror = 1): string {
  const out: string[] = [];
  out.push(limb(knee, ankle, 17, 10, front ? 3 * mirror : -6, fill));
  out.push(circle(knee, 8.5, fill));
  out.push(limb(hip, knee, 26, 17, front ? 3 * mirror : 8, fill));
  out.push(circle(hip, 12.5, fill));
  if (front) {
    const c = add(ankle, [0, 4]);
    out.push(`<path d="M${pt(add(c, [-6, -4]))} L${pt(add(c, [6, -4]))} Q${pt(add(c, [9, 4]))} ${pt(add(c, [4, 5]))} L${pt(add(c, [-4, 5]))} Q${pt(add(c, [-9, 4]))} ${pt(add(c, [-6, -4]))} Z" fill="${fill}"/>`);
  } else {
    const fu = dir(ft);
    const up: P = mul(dir(ft - 90), -1);
    const top1 = add(ankle, mul(fu, -L.heel + 1));
    const top2 = add(add(ankle, mul(fu, L.toe - 9)), mul(up, -2));
    out.push(`<path d="M${pt(top1)} L${pt(top2)} Q${pt(add(toe, mul(up, 4)))} ${pt(add(toe, mul(fu, 1)))} L${pt(heel)} Q${pt(add(heel, add(mul(fu, -4), mul(up, 4))))} ${pt(top1)} Z" fill="${fill}"/>`);
    out.push(circle(ankle, 5.5, fill));
  }
  return out.join("");
}

function armSvg(sho: P, elbow: P, wrist: P, hand: P, fill: string, front: boolean): string {
  return (
    limb(elbow, wrist, 12, 8.5, front ? 0 : 2.5, fill) +
    circle(elbow, 6.2, fill) +
    limb(sho, elbow, 15.5, 11.5, front ? 1 : 4, fill) +
    circle(sho, 8.5, fill) +
    circle(hand, 5.6, fill)
  );
}

const line = (a: P, b: P, color: string, w: number, extra = "") =>
  `<path d="M${pt(a)} L${pt(b)}" stroke="${color}" stroke-width="${w}" stroke-linecap="round" fill="none"${extra}/>`;

function dumbbell(c: P) {
  return circle(c, 9.5, C.prop) + circle(c, 4, C.propDark);
}

function kettlebell(g: P, toward: P) {
  // handle at the grip, bell hanging toward `toward` (unit vector)
  const n: P = [toward[1], -toward[0]];
  const bell = add(g, mul(toward, 15));
  const h1 = add(g, mul(n, -7)), h2 = add(g, mul(n, 7));
  const hc = add(g, mul(toward, -5));
  return `<path d="M${pt(add(h1, mul(toward, 6)))} Q${pt(hc)} ${pt(add(h2, mul(toward, 6)))}" stroke="${C.propDark}" stroke-width="4" fill="none" stroke-linecap="round"/>` +
    circle(bell, 11.5, C.prop);
}

function propBack(pr: Prop, j: Joints, t: number): string {
  switch (pr.k) {
    case "bench": {
      const pad = pr.pad;
      let s = "";
      for (const x of pr.legs ?? []) {
        // leg from under the pad to the floor
        let y = pad[0][1];
        for (let i = 0; i < pad.length - 1; i++) {
          const [a, b] = [pad[i], pad[i + 1]];
          if ((x - a[0]) * (x - b[0]) <= 0 && a[0] !== b[0]) y = a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
        }
        s += line([x, y + 6], [x, 0], C.kitDark, 4);
      }
      s += `<path d="M${pad.map(pt).join(" L")}" stroke="${C.kit}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round" fill="none" transform="translate(0 5)"/>`;
      return s;
    }
    case "box":
      return `<rect x="${f1(pr.x1)}" y="${f1(-pr.h)}" width="${f1(pr.x2 - pr.x1)}" height="${f1(pr.h)}" rx="4" fill="${C.kit}"/>` +
        line([pr.x1 + 6, -pr.h + 8], [pr.x2 - 6, -pr.h + 8], C.kitDark, 1.5, ' opacity="0.5"');
    case "mat":
      return `<rect x="${f1(pr.x1)}" y="-3" width="${f1(pr.x2 - pr.x1)}" height="4" rx="2" fill="${C.kit}"/>`;
    case "pullbar":
      return pr.stand
        ? line([pr.at[0], pr.at[1] + 4], [pr.at[0], 0], C.kitDark, 5) + line([pr.at[0] - 18, 0], [pr.at[0] + 18, 0], C.kitDark, 5) + circle(pr.at, 5.5, C.kitDark)
        : line(pr.at, [pr.at[0], pr.at[1] - 60], C.kitDark, 4) + circle(pr.at, 5, C.kitDark);
    case "post":
      return `<rect x="${f1(pr.x - (pr.w ?? 10) / 2)}" y="${f1(pr.top)}" width="${f1(pr.w ?? 10)}" height="${f1(-pr.top)}" rx="3" fill="${C.kit}"/>`;
    case "rail":
      return line(pr.from, pr.to, C.kit, 7);
    case "seat": {
      const c: P = pr.at === "hip" ? add(j.hip, [0, 15]) : pr.at;
      const w = pr.w ?? 34;
      return `<rect x="${f1(c[0] - w / 2)}" y="${f1(c[1])}" width="${f1(w)}" height="8" rx="4" fill="${C.kitDark}"/>`;
    }
    case "cable": {
      if (pr.post === false) return "";
      return `<rect x="${f1(pr.from[0] - 6)}" y="${f1(Math.min(pr.from[1], -250) - 10)}" width="12" height="${f1(-Math.min(pr.from[1], -250) + 10)}" rx="3" fill="${C.kit}"/>`;
    }
    case "treadmill": {
      const off = ((t * 8) % 1) * 18;
      return line([pr.x2 - 4, -10], [pr.x2 + 14, -118], C.kitDark, 5) + line([pr.x2 + 6, -118], [pr.x2 - 22, -118], C.kitDark, 5) +
        `<rect x="${f1(pr.x1)}" y="-9" width="${f1(pr.x2 - pr.x1)}" height="9" rx="4.5" fill="${C.kit}"/>` +
        line([pr.x1 + 6, -9], [pr.x2 - 6, -9], C.kitDark, 2, ` stroke-dasharray="8 10" stroke-dashoffset="${f1(off)}"`);
    }
    case "bike":
      return line(pr.crank, pr.seat, C.kitDark, 6) + line(pr.crank, [pr.bars[0] - 10, pr.bars[1] + 30], C.kitDark, 6) +
        line([pr.bars[0] - 10, pr.bars[1] + 30], pr.bars, C.kitDark, 5) + line([pr.crank[0] - 40, 0], [pr.crank[0] + 60, 0], C.kitDark, 6) +
        line(pr.crank, [pr.crank[0] - 10, 0], C.kitDark, 6) + line(pr.crank, [pr.crank[0] + 50, 0], C.kitDark, 6) +
        circle([pr.crank[0] + 48, pr.crank[1] - 6], 22, C.kit) +
        `<rect x="${f1(pr.seat[0] - 17)}" y="${f1(pr.seat[1] - 3)}" width="34" height="8" rx="4" fill="${C.kitDark}"/>`;
    case "rower":
      return line([pr.x1, pr.y], [pr.x2, pr.y], C.kit, 7) + line([pr.x1 + 4, pr.y], [pr.x1 + 4, 0], C.kitDark, 4) +
        line([pr.x2 - 6, pr.y], [pr.x2 - 6, 0], C.kitDark, 4) + circle(pr.fly, 20, C.kit) + circle(pr.fly, 6, C.kitDark);
    case "pad":
      return circle(pr.at, pr.r ?? 9, C.kitDark);
    default:
      return "";
  }
}

function propFront(pr: Prop, j: Joints, t: number): string {
  const side = j.view === "side";
  switch (pr.k) {
    case "db": {
      const h = pr.hand ?? "both";
      let s = "";
      const one = (g: P, hd: number) => {
        if (!pr.long) return dumbbell(g);
        const n = dir(hd + 90);
        const a = add(g, mul(n, -15)), b = add(g, mul(n, 15));
        return line(a, b, C.propDark, 4) + circle(a, 7.5, C.prop) + circle(b, 7.5, C.prop);
      };
      if (h === "far" || (h === "both" && !side)) s += one(j.handF, j.hdirF);
      if (h !== "far") s += one(j.hand, j.hdir);
      return s;
    }
    case "kb": {
      const g = pr.hand === "both" ? lerpP(j.hand, j.handF, 0.5) : j.hand;
      return kettlebell(g, pr.swing ? dir(j.hdir) : [0, 1]);
    }
    case "bar": {
      const r = pr.r ?? 28;
      const u = dir(j.t);
      const nf: P = [-u[1], u[0]];
      const c = pr.on === "back" ? add(add(j.neck, mul(nf, -13)), mul(u, -6)) : pr.on === "front" ? add(add(j.neck, mul(nf, 16)), mul(u, -4)) : pr.on === "hip" ? add(j.hip, mul(nf, 20)) : j.hand;
      return circle(c, r, C.prop) + circle(c, r * 0.32, C.propDark) + circle(c, 2.5, C.prop);
    }
    case "plate": {
      const r = pr.r ?? 18;
      const c = lerpP(j.hand, j.handF, 0.5);
      return circle(c, r, C.prop) + circle(c, r * 0.3, C.propDark);
    }
    case "cable": {
      const g = pr.hand === "far" ? j.handF : j.hand;
      return line(g, pr.from, C.propDark, 1.6) + circle(pr.from, 7, C.kitDark) + circle(g, 4.5, C.prop);
    }
    case "band": {
      const g = pr.hand === "far" ? j.handF : j.hand;
      const to = pr.from === "foot" ? add(j.toe, [-10, -3]) : pr.from;
      return line(g, to, C.prop, 3.5);
    }
    case "rope": {
      const phi = t * Math.PI * 2;
      const c = lerpP(j.hip, j.neck, 0.2);
      const R = 150;
      const apex = add(c, [Math.sin(phi) * 24, Math.cos(phi) * R * 0.95]);
      const g = j.hand;
      // a narrow loop from the hands round the apex and back
      const v = sub(apex, g);
      const n: P = mul([v[1], -v[0]], 0.22);
      const mid = lerpP(g, apex, 0.55);
      const a1 = add(mid, n), a2 = add(mid, mul(n, -1));
      return `<path d="M${pt(g)} Q${pt(add(a1, mul(v, 0.25)))} ${pt(apex)} Q${pt(add(a2, mul(v, 0.25)))} ${pt(g)}" stroke="${C.propDark}" stroke-width="2" fill="none"/>` + circle(g, 4, C.prop);
    }
    case "wheel":
      return circle(add(j.hand, [0, 3]), 12, C.prop) + circle(add(j.hand, [0, 3]), 4, C.propDark);
    case "landmine": {
      const v = sub(j.hand, pr.pivot);
      const u = mul(v, 1 / (len(v) || 1));
      const end = add(j.hand, mul(u, 10));
      return line(pr.pivot, end, C.kitDark, 4.5) + circle(add(j.hand, mul(u, -14)), 16, C.prop) + circle(add(j.hand, mul(u, -14)), 5, C.propDark);
    }
    case "battle": {
      const g = j.hand;
      const pts: string[] = [];
      const n = 24;
      for (let i = 0; i <= n; i++) {
        const s = i / n;
        const p = lerpP(g, pr.to, s);
        const amp = 14 * (1 - s) * Math.sin(s * Math.PI * 3 - t * Math.PI * 2 * 3);
        pts.push(pt(add(p, [0, amp])));
      }
      return `<path d="M${pts.join(" L")}" stroke="${C.propDark}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
    }
    case "lever": {
      const to = pr.to === "ankle" ? add(j.ankle, mul(dir(j.sh), -4)) : pr.to === "ankleF" ? j.ankleF : pr.to === "knee" ? j.knee : j.hand;
      return line(pr.pivot, to, C.kitDark, 6) + circle(pr.pivot, 6, C.kit) + (pr.pad === false ? "" : circle(to, 7.5, C.kitDark));
    }
    case "sled": {
      const fu = dir(j.ft);
      const up: P = mul(dir(j.ft - 90), -1);
      const a = add(add(j.heel, mul(up, -4)), mul(fu, -10)), b = add(add(j.toe, mul(up, -4)), mul(fu, 14));
      return line(a, b, C.kitDark, 7);
    }
    default:
      return "";
  }
}

const FRONT_PROPS = new Set(["db", "kb", "bar", "plate", "cable", "band", "rope", "wheel", "landmine", "battle", "lever", "sled"]);

export function drawFigure(def: MotionDef, j: Joints, t: number): string {
  const props = def.props ?? [];
  const parts: string[] = [];
  if (!def.noShadow) parts.push(shadow(j));
  for (const pr of props) if (!FRONT_PROPS.has(pr.k)) parts.push(propBack(pr, j, t));
  if (j.view === "side") {
    const dx: P = [-4, -1.5];
    const o = (p: P) => add(p, dx);
    parts.push(armSvg(o(j.shoF), o(j.elbowF), o(j.wristF), o(j.handF), C.far, false));
    parts.push(legSvg(o(j.hipF), o(j.kneeF), o(j.ankleF), o(j.heelF), o(j.toeF), j.ftF, C.far, false));
    parts.push(torsoSide(j, C.body));
    parts.push(legSvg(j.hip, j.knee, j.ankle, j.heel, j.toe, j.ft, C.body, false));
    for (const pr of props) if (pr.k === "lever" || pr.k === "sled") parts.push(propFront(pr, j, t));
    parts.push(armSvg(j.sho, j.elbow, j.wrist, j.hand, C.limb, false));
  } else {
    parts.push(legSvg(j.hipF, j.kneeF, j.ankleF, j.heelF, j.toeF, j.ftF, C.body, true, -1));
    parts.push(legSvg(j.hip, j.knee, j.ankle, j.heel, j.toe, j.ft, C.body, true, 1));
    parts.push(torsoFront(j, C.body));
    for (const pr of props) if (pr.k === "lever" || pr.k === "sled") parts.push(propFront(pr, j, t));
    parts.push(armSvg(j.shoF, j.elbowF, j.wristF, j.handF, C.limb, true));
    parts.push(armSvg(j.sho, j.elbow, j.wrist, j.hand, C.limb, true));
  }
  for (const pr of props) if (FRONT_PROPS.has(pr.k) && pr.k !== "lever" && pr.k !== "sled") parts.push(propFront(pr, j, t));
  return parts.join("");
}

function shadow(j: Joints): string {
  const pts = [j.heel, j.toe, j.heelF, j.toeF, j.hand, j.handF, j.hip, j.sho, j.head, j.knee, j.elbow];
  const low = pts.filter((p) => p[1] > -40);
  const xs = (low.length ? low : [j.heel, j.toe]).map((p) => p[0]);
  const minx = Math.min(...xs), maxx = Math.max(...xs);
  const cx = (minx + maxx) / 2;
  const rx = (maxx - minx) / 2 + 34;
  return `<ellipse cx="${f1(cx)}" cy="1.5" rx="${f1(rx)}" ry="7" fill="${C.shadow}" opacity="0.5"/>` +
    `<ellipse cx="${f1(cx)}" cy="1.5" rx="${f1(rx * 0.62)}" ry="4.5" fill="${C.shadow}" opacity="0.7"/>`;
}

// ── framing ──────────────────────────────────────────────────────────────────

export type Box = { x: number; y: number; w: number; h: number };
const boxCache = new WeakMap<MotionDef, Box>();

function jointPts(j: Joints): P[] {
  return [j.hip, j.hipF, j.neck, j.sho, j.shoF, j.head, j.knee, j.ankle, j.heel, j.toe, j.kneeF, j.ankleF, j.heelF, j.toeF,
    j.elbow, j.wrist, j.hand, j.elbowF, j.wristF, j.handF];
}

// One fixed frame per exercise (so nothing jumps), fitted to the whole loop.
export function frameBox(def: MotionDef): Box {
  const hit = boxCache.get(def);
  if (hit) return hit;
  let minx = Infinity, maxx = -Infinity, miny = Infinity, maxy = 8;
  const eat = (p: P, r = 0) => {
    minx = Math.min(minx, p[0] - r); maxx = Math.max(maxx, p[0] + r);
    miny = Math.min(miny, p[1] - r); maxy = Math.max(maxy, p[1] + r);
  };
  for (let i = 0; i < 32; i++) {
    const { joints } = poseAt(def, i / 32);
    for (const p of jointPts(joints)) eat(p, 16);
    eat(joints.head, 20);
  }
  for (const pr of def.props ?? []) {
    if (pr.k === "bench") pr.pad.forEach((p) => eat(p, 8));
    if (pr.k === "box") { eat([pr.x1, -pr.h]); eat([pr.x2, 0]); }
    if (pr.k === "mat") { eat([pr.x1, 0]); eat([pr.x2, 0]); }
    if (pr.k === "cable") eat(pr.from, 10);
    if (pr.k === "band" && pr.from !== "foot") eat(pr.from, 6);
    if (pr.k === "pullbar") eat(pr.at, 10);
    if (pr.k === "landmine") eat(pr.pivot, 6);
    if (pr.k === "battle") eat(pr.to, 6);
    if (pr.k === "treadmill") { eat([pr.x1, 0]); eat([pr.x2 + 16, -120]); }
    if (pr.k === "bike") { eat(pr.bars, 6); eat([pr.crank[0] - 42, 0]); eat([pr.crank[0] + 72, 0]); }
    if (pr.k === "rower") { eat([pr.x1, 0]); eat([pr.x2, 0]); eat(pr.fly, 22); }
    if (pr.k === "post") eat([pr.x, pr.top]);
    if (pr.k === "rail") { eat(pr.from, 4); eat(pr.to, 4); }
    if (pr.k === "seat" && pr.at !== "hip") eat(pr.at, 18);
    if (pr.k === "lever") eat(pr.pivot, 8);
  }
  for (let i = 0; i < 32; i++) {
    // held props extend past the hands
    const { joints } = poseAt(def, i / 32);
    for (const pr of def.props ?? []) {
      if (pr.k === "bar") eat(joints.hand, pr.r ?? 30);
      if (pr.k === "kb") eat(joints.hand, 30);
      if (pr.k === "rope") { eat([joints.hip[0], joints.hip[1] - 160]); eat([joints.hip[0] - 30, 4]); eat([joints.hip[0] + 30, 4]); }
    }
  }
  const pad = 14;
  minx -= pad; maxx += pad; miny -= pad; maxy += pad;
  // Fixed 5:4 frame, at least 300 wide, so figures share one scale where possible.
  let w = Math.max(300, maxx - minx);
  let h = Math.max(240, maxy - miny);
  if (w / h < 1.25) w = h * 1.25; else h = w / 1.25;
  const cx = (minx + maxx) / 2;
  const box: Box = { x: cx - w / 2, y: maxy - h + Math.min(10, (h - (maxy - miny)) / 2), w, h };
  // keep the floor near the bottom edge
  box.y = Math.min(box.y, miny);
  if (box.y + box.h < maxy) box.y = maxy - box.h;
  boxCache.set(def, box);
  return box;
}

export function viewBoxOf(def: MotionDef): string {
  const b = frameBox(def);
  return `${f1(b.x)} ${f1(b.y)} ${f1(b.w)} ${f1(b.h)}`;
}

// Inner SVG markup for one moment of the loop (t in 0..1).
export function poseToSvg(def: MotionDef, t: number): string {
  const { joints } = poseAt(def, t);
  return drawFigure(def, joints, t);
}

// A still frame for reduced motion: halfway into the first move.
export function stillTime(def: MotionDef): number {
  const kt = keyTimes(def);
  return kt.length > 1 ? (kt[0] + kt[1]) / 2 : 0;
}

// Whole <svg> element (QA script, server rendering).
export function svgDocument(def: MotionDef, t: number, label = `${def.name}, side view`): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBoxOf(def)}" role="img" aria-label="${label.replace(/"/g, "")}">${poseToSvg(def, t)}</svg>`;
}

// Joint sanity for QA: anatomical bends only.
export function bendProblems(def: MotionDef): string[] {
  const out: string[] = [];
  if ((def.view ?? "side") !== "side") return out;
  for (let i = 0; i < 24; i++) {
    const t = i / 24;
    const { joints: j } = poseAt(def, t);
    const k = wrap(j.sh - j.th), kF = wrap(j.shF - j.thF);
    const e = def.projected ? 0 : wrap(j.fa - j.ua), eF = def.projected ? 0 : wrap(j.faF - j.uaF);
    if (k > 4 || kF > 4) out.push(`knee bends forward at t=${t.toFixed(2)} (${k.toFixed(0)}/${kF.toFixed(0)})`);
    if (k < -165 || kF < -165) out.push(`knee over-bent at t=${t.toFixed(2)}`);
    if (e < -4 || eF < -4) out.push(`elbow hyperextends at t=${t.toFixed(2)} (${e.toFixed(0)}/${eF.toFixed(0)})`);
    if (e > 165 || eF > 165) out.push(`elbow over-bent at t=${t.toFixed(2)}`);
    const low = Math.max(j.heel[1], j.toe[1], j.heelF[1], j.toeF[1], j.hand[1] + 3, j.handF[1] + 3, j.knee[1] - 8, j.kneeF[1] - 8);
    if (low > 3) out.push(`below the floor at t=${t.toFixed(2)} (${low.toFixed(0)})`);
  }
  return Array.from(new Set(out.map((s) => s.replace(/ at t=[\d.]+.*$/, "")))).map(
    (s) => s + ` (${out.filter((o) => o.startsWith(s)).length}/24 frames)`
  );
}
