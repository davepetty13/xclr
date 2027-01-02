// 3D exercise figure — pose model and solver (pure math, no three.js), so it
// can be tested and reused by the renderer. Metres, y up, the figure faces +z
// by default, "right" is +x. A move is a few key poses (hips, chest, hands,
// feet); elbows and knees come from two-bone IK with a bend direction.

export type V = [number, number, number];
export type Pair = V | [V, V]; // one value (mirrored across the body) or [right, left]

// A limb set by its real bones: the direction of the upper bone (upper arm or
// thigh) and the lower bone (forearm or shin). World directions; for a single
// value x means "out from the body" and is mirrored. Between keys each bone
// turns through an arc, so a bone with the same direction in both keys stays
// perfectly still (a curl's upper arm) and nothing is guessed.
export type Limb = { a: V; b: V };
export type Limbs = Limb | [Limb | null, Limb | null]; // one (mirrored) or [right, left]; null = use hand/foot

export type Key = {
  arm?: Limbs; // free-moving arms (dumbbells, cables). Otherwise `hand` is a fixed grip (bar, wall, floor)
  leg?: Limbs; // free-moving legs (leg curl). Otherwise `foot` is planted
  grip?: V; // hands placed on the body: from the chest, x out / y along the spine / z forward
  shrug?: number; // shoulders lifted, metres
  twist?: number; // shoulders turned on the hips, degrees (+ = to the right)
  arch?: number; // spine curve in metres: + rounds the back, - arches it
  hip: V; // pelvis centre
  chest: V; // top of the spine, between the shoulders
  head?: V; // head centre (default: on from the chest, along the spine)
  hand: Pair; // wrist / grip point
  foot: Pair; // ankle
  elbow?: Pair; // direction the elbow bends toward (body frame: x = out, y = up, z = forward)
  knee?: Pair; // direction the knee points (body frame)
  toe?: Pair; // direction the foot points (world); default: forward
  right?: V; // the body's right-hand direction (default +x)
};

export type Muscle = "delts" | "chest" | "lats" | "upperback" | "biceps" | "triceps" | "core" | "glutes" | "quads" | "hams" | "calves";

export type Phase = {
  label: string; // "UP", "DOWN", "HOLD"…
  to: number; // position along the keys (0 = first key, 1 = second…)
  ms: number;
  cue: string; // what to do right now, plain words
};

export type Kit =
  | { k: "box"; size: V; at: V; rx?: number; ry?: number; tone?: "light" | "dark" | "pad"; see?: boolean } // see: see-through (walls)
  | { k: "cable"; from: V; to: "hands" | "right" | "left" | "mid"; tower?: boolean; rod?: boolean } // rod: drawn as a solid bar (landmine)
  | { k: "bar"; between: "hands"; len?: number; plates?: number } // barbell / pulldown bar held in both hands
  | { k: "rope"; at: "hands" } // rope attachment: from the cable's clip to each hand
  | { k: "vbar"; at: "hands" } // close-grip row handle
  | { k: "grip"; axis: "up" | "side"; pivot?: V } // a machine handle in each hand, with its lever
  | { k: "mat"; at: V; size?: [number, number] }
  // A pad or platform that moves with the body (leg press plate, leg-curl pad).
  | { k: "follow"; of: "feet" | "knees" | "ankles" | "hands" | "hip"; size: V; offset?: V; heel?: number; rx?: number; tone?: "light" | "dark" | "pad" }; // heel: metres behind the lower leg

export type Move3D = {
  key: string;
  name: string;
  aliases: string[];
  view: "front" | "angle" | "side" | "back";
  keys: Key[];
  tempo: Phase[]; // one rep, in order; starts at the last phase's position
  loop?: (t: number) => Key; // continuous moves (walking, running): t in [0, 1)
  loopMs?: number;
  db?: "lat" | "neutral" | "vertical" | "fore"; // dumbbells in both hands: bar across, fore-aft, or upright
  dbHands?: "both" | "right" | "left";
  kb?: boolean; // one weight held in both hands at the chest (goblet)
  kbFwd?: number; // how far in front of the hands it sits (default 5 cm)
  kettle?: { in: "both" | "right" | "hands"; hang: "arm" | "down" | "up" | "rack" }; // kettlebell(s) and where the bell sits
  cyclic?: boolean; // last key = first key: each rep carries on round (halo)
  kit?: Kit[];
  muscles: Muscle[];
  timed?: boolean; // holds / stretches / walks: follow-along counts time, not reps
  oneSided?: boolean; // done one side at a time ("each side" sets switch halfway)
  setup: string[]; // step 1 lines ("How to set up")
  mistakes: string[]; // "Stop and fix if…"
  breathe: string;
};

export const BONES = { upperArm: 0.28, foreArm: 0.26, thigh: 0.44, shin: 0.43, shoulder: 0.18, hipW: 0.09 };

// ---------------------------------------------------------------- vectors
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V): V => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const lerpV = (a: V, b: V, k: number): V => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

// Turn direction a into direction b along the shortest arc.
export function slerp(a: V, b: V, t: number): V {
  const A = norm(a);
  const B = norm(b);
  const w = Math.acos(Math.max(-1, Math.min(1, dot(A, B))));
  if (w < 1e-4) return A;
  const s = Math.sin(w);
  return norm(add(mul(A, Math.sin((1 - t) * w) / s), mul(B, Math.sin(t * w) / s)));
}
const flip = (v: V): V => [-v[0], v[1], v[2]];
function limbPair(l: Limbs | undefined): [Limb | null, Limb | null] {
  if (!l) return [null, null];
  if (Array.isArray(l)) return l;
  return [l, { a: flip(l.a), b: flip(l.b) }];
}
function chain(root: V, l: Limb, l1: number, l2: number): { mid: V; end: V } {
  const mid = add(root, mul(norm(l.a), l1));
  return { mid, end: add(mid, mul(norm(l.b), l2)) };
}
function blendLimbs(a: Limbs | undefined, b: Limbs | undefined, t: number): Limbs | undefined {
  if (!a || !b) return undefined;
  const A = limbPair(a);
  const B = limbPair(b);
  const one = (x: Limb | null, y: Limb | null) => (x && y ? { a: slerp(x.a, y.a, t), b: slerp(x.b, y.b, t) } : null);
  return [one(A[0], B[0]), one(A[1], B[1])];
}

const isPair = (p: Pair): p is [V, V] => Array.isArray(p[0]);
// [right, left]; a single value is mirrored across the body's centre plane.
function both(p: Pair, centre: V, right: V): [V, V] {
  if (isPair(p)) return p;
  const off = sub(p, centre);
  const along = dot(off, right);
  return [p, sub(p, mul(right, 2 * along))];
}
function bothDir(p: Pair | undefined, fallback: V): [V, V] {
  if (!p) return [fallback, [-fallback[0], fallback[1], fallback[2]]];
  if (isPair(p)) return p;
  return [p, [-p[0], p[1], p[2]]];
}

// Two-bone IK: the middle joint for a limb from `a` to target `t`, bending
// toward `pole` (a world direction). Out-of-reach targets are clamped.
export function ik(a: V, t: V, l1: number, l2: number, pole: V): { mid: V; end: V } {
  let d = sub(t, a);
  let L = len(d);
  const maxL = l1 + l2 - 1e-4;
  if (L > maxL) {
    d = mul(norm(d), maxL);
    L = maxL;
  }
  if (L < 1e-4) return { mid: add(a, mul(norm(pole), l1)), end: a };
  const dir = mul(d, 1 / L);
  const x = (l1 * l1 + L * L - l2 * l2) / (2 * L);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  let pv = sub(pole, mul(dir, dot(pole, dir)));
  if (len(pv) < 1e-6) pv = Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1];
  pv = norm(pv);
  return { mid: add(add(a, mul(dir, x)), mul(pv, h)), end: add(a, d) };
}

export type Solved = {
  hip: V;
  chest: V;
  neck: V;
  head: V;
  shoulders: [V, V];
  elbows: [V, V];
  hands: [V, V];
  hips: [V, V];
  knees: [V, V];
  ankles: [V, V];
  toes: [V, V]; // foot direction (unit)
  arch: number;
  miss: number; // how far a hand or foot falls short of what it should touch (checks)
  right: V;
  up: V; // spine direction
  fwd: V; // chest-forward direction
  rightTop: V; // the same at the shoulders (differs when twisted)
  fwdTop: V;
};

// Body frame → world: x along the body's right, y along the spine, z forward.
function toWorld(d: V, right: V, up: V, fwd: V): V {
  return add(add(mul(right, d[0]), mul(up, d[1])), mul(fwd, d[2]));
}

// A free leg's foot stays square to the shin.
function footOf(l: Limb): V {
  const s = norm(l.b);
  return norm([0, s[2], -s[1]]);
}

export function solveKey(k: Key): Solved {
  const right = norm(k.right ?? [1, 0, 0]);
  const up = norm(sub(k.chest, k.hip));
  let fwd = cross(right, up);
  fwd = len(fwd) < 1e-6 ? [0, 0, 1] : norm(fwd);
  const r2 = norm(cross(up, fwd)); // right made exactly perpendicular
  const tw = ((k.twist ?? 0) * Math.PI) / 180;
  const rT = norm(add(mul(r2, Math.cos(tw)), mul(fwd, -Math.sin(tw))));
  const fT = norm(add(mul(fwd, Math.cos(tw)), mul(r2, Math.sin(tw))));
  const lift = -0.03 + (k.shrug ?? 0);
  const head = k.head ?? add(add(k.chest, mul(up, 0.24)), mul(fT, 0.02));
  const neck = add(k.chest, mul(norm(sub(head, k.chest)), 0.07));
  const sR = add(add(k.chest, mul(rT, BONES.shoulder)), mul(up, lift));
  const sL = add(add(k.chest, mul(rT, -BONES.shoulder)), mul(up, lift));
  const hR = add(k.hip, mul(r2, BONES.hipW));
  const hL = add(k.hip, mul(r2, -BONES.hipW));
  const centre = k.chest;
  const onBody = (g: V, sx: number): V => add(k.chest, toWorld([g[0] * sx, g[1], g[2]], rT, up, fT));
  const [handR, handL] = k.grip ? [onBody(k.grip, 1), onBody(k.grip, -1)] : both(k.hand, centre, r2);
  const [footR, footL] = both(k.foot, k.hip, r2);
  const [eR, eL] = bothDir(k.elbow, [0.5, -1, -0.2]);
  const [kR, kL] = bothDir(k.knee, [0, 0, 1]);
  const [aR, aL] = limbPair(k.arm);
  const [gR, gL] = limbPair(k.leg);
  const armR = aR ? chain(sR, aR, BONES.upperArm, BONES.foreArm) : ik(sR, handR, BONES.upperArm, BONES.foreArm, toWorld(eR, rT, up, fT));
  const armL = aL ? chain(sL, aL, BONES.upperArm, BONES.foreArm) : ik(sL, handL, BONES.upperArm, BONES.foreArm, toWorld(eL, rT, up, fT));
  const legR = gR ? chain(hR, gR, BONES.thigh, BONES.shin) : ik(hR, footR, BONES.thigh, BONES.shin, toWorld(kR, r2, up, fwd));
  const legL = gL ? chain(hL, gL, BONES.thigh, BONES.shin) : ik(hL, footL, BONES.thigh, BONES.shin, toWorld(kL, r2, up, fwd));
  const flatFwd = norm([fwd[0], 0, fwd[2]]);
  const defToe: V = len([fwd[0], 0, fwd[2]]) > 0.2 ? flatFwd : [0, 1, 0];
  const [tR, tL] = k.toe ? (isPair(k.toe) ? k.toe : [k.toe, [-k.toe[0], k.toe[1], k.toe[2]] as V]) : [gR ? footOf(gR) : defToe, gL ? footOf(gL) : defToe];
  return {
    hip: k.hip,
    chest: k.chest,
    neck,
    head,
    shoulders: [sR, sL],
    elbows: [armR.mid, armL.mid],
    hands: [armR.end, armL.end],
    hips: [hR, hL],
    knees: [legR.mid, legL.mid],
    ankles: [legR.end, legL.end],
    toes: [norm(tR), norm(tL)],
    right: r2,
    up,
    fwd,
    rightTop: rT,
    fwdTop: fT,
    arch: k.arch ?? 0,
    miss: Math.max(
      aR ? 0 : len(sub(armR.end, handR)),
      aL ? 0 : len(sub(armL.end, handL)),
      gR ? 0 : len(sub(legR.end, footR)),
      gL ? 0 : len(sub(legL.end, footL))
    ),
  };
}

// ---------------------------------------------------------------- blending
function lerpPair(a: Pair, b: Pair, t: number, ca: V, cb: V, ra: V, rb: V): [V, V] {
  const A = both(a, ca, ra);
  const B = both(b, cb, rb);
  return [lerpV(A[0], B[0], t), lerpV(A[1], B[1], t)];
}
function lerpDir(a: Pair | undefined, b: Pair | undefined, t: number, fb: V): [V, V] {
  const A = bothDir(a, fb);
  const B = bothDir(b, fb);
  return [lerpV(A[0], B[0], t), lerpV(A[1], B[1], t)];
}
export function blend(a: Key, b: Key, t: number): Key {
  const ra = a.right ?? [1, 0, 0];
  const rb = b.right ?? [1, 0, 0];
  // The spine turns at the hips and keeps its length (a hinge, not a squash).
  const hip = lerpV(a.hip, b.hip, t);
  const sa = sub(a.chest, a.hip);
  const sb = sub(b.chest, b.hip);
  return {
    hip,
    chest: add(hip, mul(slerp(sa, sb, t), len(sa) + (len(sb) - len(sa)) * t)),
    arm: blendLimbs(a.arm, b.arm, t),
    leg: blendLimbs(a.leg, b.leg, t),
    grip: a.grip && b.grip ? lerpV(a.grip, b.grip, t) : undefined,
    shrug: (a.shrug ?? 0) + ((b.shrug ?? 0) - (a.shrug ?? 0)) * t,
    twist: (a.twist ?? 0) + ((b.twist ?? 0) - (a.twist ?? 0)) * t,
    arch: (a.arch ?? 0) + ((b.arch ?? 0) - (a.arch ?? 0)) * t,
    head: a.head && b.head ? lerpV(a.head, b.head, t) : undefined,
    hand: lerpPair(a.hand, b.hand, t, a.chest, b.chest, ra, rb),
    foot: lerpPair(a.foot, b.foot, t, a.hip, b.hip, ra, rb),
    elbow: lerpDir(a.elbow, b.elbow, t, [0.5, -1, -0.2]),
    knee: lerpDir(a.knee, b.knee, t, [0, 0, 1]),
    toe: a.toe || b.toe ? lerpDir(a.toe, b.toe, t, [0, 0, 1]) : undefined,
    right: lerpV(ra, rb, t),
  };
}

const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);

// Pose at position p along the keys (0..keys.length-1).
export function keyAt(m: Move3D, p: number): Key {
  const n = m.keys.length;
  if (n === 1) return m.keys[0];
  const c = Math.max(0, Math.min(n - 1, p));
  const i = Math.min(n - 2, Math.floor(c));
  return blend(m.keys[i], m.keys[i + 1], c - i);
}

export function repMs(m: Move3D): number {
  if (m.loop) return m.loopMs ?? 1200;
  return m.tempo.reduce((s, p) => s + p.ms, 0) || 1;
}

// Where the move is at `ms` into the set: the pose, which phase, which rep.
// `pos` is the same place along the keys (or 0…1 round a loop), for the glass body.
export function frameAt(m: Move3D, ms: number): { key: Key; phase: Phase; phaseIdx: number; rep: number; inPhase: number; pos: number } {
  const cyc = repMs(m);
  const rep = Math.floor(ms / cyc);
  let t = ((ms % cyc) + cyc) % cyc;
  if (m.loop) {
    const ph = m.tempo[0] ?? { label: "GO", to: 0, ms: cyc, cue: "" };
    return { key: m.loop(t / cyc), phase: ph, phaseIdx: 0, rep, inPhase: t / cyc, pos: t / cyc };
  }
  let from = m.cyclic ? 0 : (m.tempo[m.tempo.length - 1]?.to ?? 0);
  for (let i = 0; i < m.tempo.length; i++) {
    const ph = m.tempo[i];
    if (t < ph.ms || i === m.tempo.length - 1) {
      const k = Math.min(1, t / ph.ms);
      const p = from + (ph.to - from) * ease(k);
      return { key: keyAt(m, p), phase: ph, phaseIdx: i, rep, inPhase: k, pos: p };
    }
    t -= ph.ms;
    from = ph.to;
  }
  return { key: m.keys[0], phase: m.tempo[0], phaseIdx: 0, rep, inPhase: 0, pos: 0 };
}

// Where each highlighted muscle sits on a solved pose (for the glow marks).
export function musclePoints(s: Solved, muscles: Muscle[]): { at: V; r: number }[] {
  const out: { at: V; r: number }[] = [];
  const mid = (a: V, b: V, k = 0.5) => lerpV(a, b, k);
  for (const m of muscles) {
    for (const i of [0, 1] as const) {
      if (m === "delts") out.push({ at: s.shoulders[i], r: 0.07 });
      if (m === "biceps") out.push({ at: add(mid(s.shoulders[i], s.elbows[i], 0.55), mul(s.fwd, 0.03)), r: 0.055 });
      if (m === "triceps") out.push({ at: add(mid(s.shoulders[i], s.elbows[i], 0.55), mul(s.fwd, -0.03)), r: 0.055 });
      if (m === "chest") out.push({ at: add(mid(s.chest, s.shoulders[i], 0.55), add(mul(s.fwd, 0.08), mul(s.up, -0.07))), r: 0.075 });
      if (m === "lats") out.push({ at: add(mid(s.chest, s.hips[i], 0.35), add(mul(s.right, i === 0 ? 0.12 : -0.12), mul(s.fwd, -0.04))), r: 0.075 });
      if (m === "upperback") out.push({ at: add(mid(s.chest, s.shoulders[i], 0.5), add(mul(s.fwd, -0.08), mul(s.up, -0.05))), r: 0.07 });
      if (m === "glutes") out.push({ at: add(s.hips[i], add(mul(s.fwd, -0.09), mul(s.up, -0.03))), r: 0.08 });
      if (m === "quads") out.push({ at: mid(s.hips[i], s.knees[i], 0.5), r: 0.075 });
      if (m === "hams") out.push({ at: add(mid(s.hips[i], s.knees[i], 0.55), mul(s.fwd, -0.04)), r: 0.07 });
      if (m === "calves") out.push({ at: mid(s.knees[i], s.ankles[i], 0.35), r: 0.06 });
    }
    if (m === "core") out.push({ at: add(mid(s.hip, s.chest, 0.45), mul(s.fwd, 0.1 - s.arch)), r: 0.09 });
  }
  return out;
}

// Camera framing that always fits the whole figure, for every pose of the move.
export function framing(m: Move3D, aspect = 4 / 3): { look: V; dist: number } {
  const lo: V = [9, 0, 9];
  const hi: V = [-9, -9, -9];
  for (let i = 0; i <= 8; i++) {
    const s = solveKey(m.loop ? m.loop(i / 8) : keyAt(m, ((m.keys.length - 1) * i) / 8));
    for (const p of [s.head, s.chest, s.hip, ...s.elbows, ...s.hands, ...s.knees, ...s.ankles])
      for (const a of [0, 1, 2]) {
        lo[a] = Math.min(lo[a], p[a] - 0.12);
        hi[a] = Math.max(hi[a], p[a] + 0.12);
      }
  }
  if ((m.kit ?? []).some((k) => k.k === "follow" && k.of === "feet")) hi[1] += 0.28; // the foot platform
  lo[1] = Math.max(-0.02, lo[1]);
  if (lo[1] < 0.3) lo[1] = -0.02; // keep the floor in view
  const look: V = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  const halfH = (hi[1] - lo[1]) / 2;
  const halfW = Math.max(hi[0] - lo[0], hi[2] - lo[2]) / 2;
  const depth = Math.min(0.5, halfW);
  return { look, dist: Math.max(1.9, (Math.max(halfH, halfW / aspect) * 1.1) / Math.tan(Math.PI / 12) + depth) };
}

// Quick, timed cardio-style moves: no beep or highlight for every step.
export const isQuick = (m: Move3D) => !!m.timed && !m.loop && m.tempo.every((p) => p.ms <= 1000);
