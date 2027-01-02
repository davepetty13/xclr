// Turns our exercise moves (lib/motion3d) into poses for the glass body, ahead of
// time. The app only plays the result, so what is checked here is what people see.
//   npx tsx tools/body3d/bake.ts [move-key …]
// Writes public/body/moves-v1/<move>-<man|woman>.bin
import * as THREE from "three";
import { gzipSync } from "node:zlib";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { Rig, type Angles } from "./rig";
import { GRIPS } from "./grips";
import { MOVES_3D } from "../../lib/motion3d/moves";
import { add, ik, keyAt, mul, norm, solveKey, sub, type Key, type Move3D, type Solved, type V } from "../../lib/motion3d/solve";

const ROOT = new URL("../../", import.meta.url).pathname;
const skel = JSON.parse(readFileSync(new URL("./skel.json", import.meta.url), "utf8"));
export const SCALE = { m: 1.06, f: 1.128 } as const; // both figures reach what the old one reached
export const STEPS = 10; // poses between two keys
const v = (a: V) => new THREE.Vector3(a[0], a[1], a[2]);
const deg = 180 / Math.PI;
const X = new THREE.Vector3(1, 0, 0);
type Side = "l" | "r";
type Plant = { n: THREE.Vector3; f: THREE.Vector3; w: number }; // palm faces n, fingers point f
const SIDES: Side[] = ["l", "r"]; // a move's first side is +x, this body's left

export class Poser {
  rig: Rig; J: (n: string) => any; id: (n: string) => number; q: THREE.Quaternion[] = []; at = new THREE.Vector3(); k: number;
  wr: THREE.Quaternion[] = []; wp: THREE.Vector3[] = [];
  constructor(who: "m" | "f") { this.rig = new Rig(skel[who]); this.k = SCALE[who]; this.id = (n) => this.rig.index.get(n)!; this.J = (n) => this.rig.joints[this.id(n)]; }
  // joints in metres of the move's world
  world() { this.wr = []; this.wp = []; for (const j of this.rig.joints) { if (j.parent < 0) { this.wr.push(this.q[j.index].clone()); this.wp.push(this.at.clone()); } else { this.wr.push(this.wr[j.parent].clone().multiply(this.q[j.index])); this.wp.push(j.offset.clone().multiplyScalar(this.k).applyQuaternion(this.wr[j.parent]).add(this.wp[j.parent])); } } }
  p(n: string) { return this.wp[this.id(n)].clone(); }
  palm(s: Side) { return this.p("middle_01_" + s).lerp(this.p("hand_" + s), 0.3).add(this.palmDir(s).multiplyScalar(0.025)); }
  across(s: Side) { return this.p("index_01_" + s).sub(this.p("little_01_" + s)).normalize(); }
  along(s: Side) { return this.p("middle_01_" + s).sub(this.p("hand_" + s)).normalize(); }
  // the palm as it would face with a straight wrist
  flatPalm(s: Side) { const m = this.wr[this.id("radius_" + s)].clone().multiply(this.wr[this.id("hand_" + s)].clone().invert()); return this.palmDir(s).applyQuaternion(m); }
  palmDir(s: Side) { const c = new THREE.Vector3().crossVectors(this.across(s), this.along(s)).normalize(); return s === "r" ? c : c.negate(); }

  pose(s: Solved, key: Key, hinge: (THREE.Vector3 | null)[], palms: (THREE.Vector3 | null)[], g: { curl?: number; wrist?: number; lift?: number; back?: number }, sup: number[], free: [boolean, boolean], plant: (Plant | null)[]) {
    const rig = this.rig, A: Angles = {};
    const up = v(s.up), left = v(s.right);
    const R = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(left, up, new THREE.Vector3().crossVectors(left, up)));
    const bend = THREE.MathUtils.clamp(((8 * s.arch) / 0.49) * deg, -35, 70), twist = key.twist ?? 0;
    A.root = rig.decompose(0, R);
    for (const n of ["spine_01", "spine_02", "spine_03", "spine_04", "spine_05"]) A[n] = { flexion: bend / 5, rotation: twist / 5 };
    A.pelvis = { flexion: -bend / 2 };
    for (const d of SIDES) { A["shoulder_" + d] = { elevation: (key.shrug ?? 0) * 330 }; A["scapula_" + d] = { elevation: (key.shrug ?? 0) * 200 }; }
    // the head: where the move puts it, or eased back toward looking ahead
    const top = R.clone();
    const want = v(s.head).sub(v(s.chest)).normalize().applyQuaternion(top.clone().invert());
    const nod = key.head ? Math.atan2(want.z, want.y) * deg - 5 : 0;
    for (const n of ["neck_01", "neck_02", "head"]) A[n] = { flexion: THREE.MathUtils.clamp(nod - bend / 2, -50, 45) / 3 };
    const quatOf = (n: string) => { let q = new THREE.Quaternion(); const line: string[] = []; for (let j = this.id(n); j >= 0; j = rig.joints[j].parent) line.unshift(rig.joints[j].name); const Q = rig.solve(A); for (const x of line) q = q.multiply(Q[this.id(x)]); return q; };
    const trunk = quatOf("spine_05"), hips = quatOf("pelvis");
    const limb = (topN: string, lowN: string, endN: string, base: THREE.Quaternion, a: V, b: V, c: V, hin: THREE.Vector3) => {
      const bi = base.clone().invert(), jt = this.J(topN), jl = this.J(lowN), je = this.J(endN);
      const b0 = jl.position.clone().sub(jt.position).normalize(), l0 = je.position.clone().sub(jl.position).normalize();
      const axis = jl.dof.find(([n]: [string]) => n === "flexion")[1].clone();
      const u = v(sub(b, a)).normalize().applyQuaternion(bi), w = v(sub(c, b)).normalize().applyQuaternion(bi);
      const ang = Math.acos(THREE.MathUtils.clamp(u.dot(w), -1, 1));
      const n = hin.clone().applyQuaternion(bi); n.addScaledVector(u, -n.dot(u)).normalize();
      const ax = axis.addScaledVector(b0, -axis.dot(b0)).normalize();
      const from = new THREE.Matrix4().makeBasis(b0, ax, new THREE.Vector3().crossVectors(b0, ax)), to = new THREE.Matrix4().makeBasis(u, n, new THREE.Vector3().crossVectors(u, n));
      const q = new THREE.Quaternion().setFromRotationMatrix(to.multiply(from.transpose()));
      // how much the joint must bend so the two bones make this angle
      let lo = -5, hi = 158; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2, d = l0.clone().applyAxisAngle(jl.dof.find(([x]: [string]) => x === "flexion")[1], m / deg); Math.acos(THREE.MathUtils.clamp(d.dot(b0), -1, 1)) < ang && (d.clone().sub(l0).lengthSq() >= 0) ? (lo = m) : (hi = m); }
      A[topN] = rig.decompose(this.id(topN), q); A[lowN] = { flexion: Math.max(0, lo) };
    };
    SIDES.forEach((d, i) => {
      limb("upper_arm_" + d, "forearm_" + d, "hand_" + d, trunk, s.shoulders[i], s.elbows[i], s.hands[i], hinge[i] ?? X);
      limb("thigh_" + d, "shin_" + d, "foot_" + d, hips, s.hips[i], s.knees[i], s.ankles[i], hinge[i + 2] ?? X);
      A["radius_" + d] = { supination: sup[i] }; A["hand_" + d] = { flexion: g.wrist ?? 0 };
      const c = (g.curl ?? 1) * (1 - (plant[i]?.w ?? 0)); for (const f of ["index", "middle", "ring", "little"]) { A[`${f}_01_${d}`] = { flexion: 12 + 52 * c }; A[`${f}_02_${d}`] = { flexion: 10 + 72 * c }; A[`${f}_03_${d}`] = { flexion: 6 + 42 * c }; }
      A["thumb_01_" + d] = { flexion: 22 * c }; A["thumb_02_" + d] = { flexion: 30 * c };
    });
    // feet: the toes where the move points them, the sole away from the shin
    this.q = rig.solve(A); this.at.set(0, 0, 0); this.world();
    const feet: THREE.Quaternion[] = [];
    SIDES.forEach((d, i) => {
      const toe = v(s.toes[i]).normalize();
      // lying down with no foot direction given: a foot on the floor is flat, toes away from the hips
      if (!free[i] && s.ankles[i][1] < 0.13 && toe.y > 0.9) toe.copy(v(sub(s.ankles[i], s.hip)).setY(0).normalize()); let u = v(sub(s.knees[i], s.ankles[i])).normalize();
      if (!free[i] && Math.abs(toe.y) < 0.05) u = new THREE.Vector3(0, 1, 0);
      u.addScaledVector(toe, -u.dot(toe)); if (u.lengthSq() < 1e-4) u.set(0, 1, 0).addScaledVector(toe, -toe.y); u.normalize();
      const F = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(u, toe), u, toe));
      const local = this.wr[this.id("shin_" + d)].clone().invert().multiply(F), a = rig.decompose(this.id("foot_" + d), local), most = a.dorsiflexion > 0 ? 52 : 72;
      const size = 2 * Math.acos(Math.min(1, Math.abs(local.w))) * deg; feet[i] = size > most ? new THREE.Quaternion().slerp(local.w < 0 ? new THREE.Quaternion(-local.x, -local.y, -local.z, -local.w) : local, most / size) : local; });
    SIDES.forEach((d, i) => this.q[this.id("foot_" + d)].copy(feet[i])); this.at.set(0, 0, 0); this.world();
    const mid = this.p("thigh_l").add(this.p("thigh_r")).multiplyScalar(0.5); this.at.copy(v(s.hip)).sub(mid).addScaledVector(up, g.lift ?? 0).addScaledVector(v(s.fwd), g.back ?? 0); this.world();
    // an open hand on the floor, a bench or a wall
    SIDES.forEach((d, i) => { const t = plant[i]; if (!t) return; const fr = (al: THREE.Vector3, pa: THREE.Vector3) => { const y = al.clone().normalize(), z = pa.clone().addScaledVector(y, -pa.dot(y)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z)); };
      const h = this.id("hand_" + d), turn = fr(t.f, t.n).multiply(fr(this.along(d), this.palmDir(d)).invert()); const want = turn.multiply(this.wr[h]), local = this.wr[this.id("radius_" + d)].clone().invert().multiply(want); if (local.w < 0) local.set(-local.x, -local.y, -local.z, -local.w); const size = 2 * Math.acos(Math.min(1, local.w)) * deg; this.q[h].slerp(local, t.w * Math.min(1, 88 / Math.max(1, size))); });
    if (plant[0] || plant[1]) this.world();
    // turn the forearm until the palm faces the right way
    SIDES.forEach((d, i) => { const t = plant[i] ? plant[i]!.f.clone().negate() : palms[i]; if (!t) return; const now = this.flatPalm(d), ax = this.p("hand_" + d).sub(this.p("forearm_" + d)).normalize(); const a = now.addScaledVector(ax, -now.dot(ax)).normalize(), b = t.clone().addScaledVector(ax, -t.dot(ax)); if (b.length() < 0.25) return; b.normalize(); const turn = Math.atan2(new THREE.Vector3().crossVectors(a, b).dot(ax), a.dot(b)) * deg; const axis = this.J("radius_" + d).dof[0][1].clone().applyQuaternion(this.wr[this.id("forearm_" + d)]); sup[i] = THREE.MathUtils.clamp(sup[i] + turn * Math.sign(axis.dot(ax)), -88, 92); });
  }
}

// This body's arms are longer than the old figure's, so a fixed hand would change
// how far the elbow bends. hang: the body moves to keep the bend (feet come along).
// floor: the same, feet stay. bar: the hands move, keeping their grip width.
const toward = (a: THREE.Vector3, b: THREE.Vector3) => a.angleTo(b) * deg;
const KEEP: Record<string, "hang" | "floor" | "bar"> = {
  "assisted-pull-up": "hang", "pull-up": "hang", "chin-up": "hang", "hanging-leg-raise": "hang", "hanging-knee-raise": "hang",
  "push-up": "floor", "knee-push-up": "floor", "decline-push-up": "floor", "diamond-push-up": "floor", "pike-push-up": "floor", "mountain-climber": "floor", "cat-cow": "floor", "bear-crawl": "floor", "inverted-row": "floor", "incline-push-up": "floor",
  "lat-pulldown": "bar", "seated-cable-row": "bar", "barbell-bench-press": "bar", "incline-bench-press": "bar", "overhead-press": "bar", "barbell-row": "bar", "landmine-press": "bar", "rowing-machine": "bar", "pallof-press": "bar", "ab-wheel": "bar", "childs-pose": "bar", "band-pulldown": "bar",
};

// Hands that rest open on something. floor: only while the hand is low. Side 0 is +x.
const REST: Record<string, { on: "floor" | "bench" | "wall"; side?: 0 | 1 }> = Object.fromEntries([
  ...["push-up", "knee-push-up", "decline-push-up", "diamond-push-up", "pike-push-up", "mountain-climber", "cat-cow", "childs-pose", "bear-crawl", "burpee", "bird-dog", "worlds-greatest-stretch", "thoracic-rotation"].map((k) => [k, { on: "floor" }]),
  ...["incline-push-up", "bench-dips"].map((k) => [k, { on: "bench" }]), ...["dumbbell-row", "kettlebell-row"].map((k) => [k, { on: "bench", side: 1 }]),
  ...["standing-calf-raise", "calf-stretch"].map((k) => [k, { on: "wall" }]), ["single-leg-calf-raise", { on: "wall", side: 1 }],
]);

const mirrorPair = (p: V | V[] | undefined, keys: number, pos: number, i: number): THREE.Vector3 | null => { if (!p) return null; let a: V; if (Array.isArray(p[0])) { const L = p as V[], t = L.length > 1 ? (pos / Math.max(1, keys - 1)) * (L.length - 1) : 0, n = Math.min(L.length - 1, Math.floor(t)), m = Math.min(L.length - 1, n + 1); a = add(mul(L[n], 1 - (t - n)), mul(L[m], t - n)); } else a = p as V; return new THREE.Vector3(i ? -a[0] : a[0], a[1], a[2]); };

export function bake(m: Move3D, who: "m" | "f") {
  const P = new Poser(who), g = GRIPS[m.key] ?? { curl: 0.12 };
  const n = m.loop ? 24 : Math.max(1, (m.keys.length - 1) * STEPS + 1), at = (i: number) => (m.loop ? i / 24 : i / STEPS);
  const keys = Array.from({ length: n }, (_, i) => (m.loop ? m.loop(at(i)) : keyAt(m, at(i)))), S = keys.map(solveKey);
  const isFree = (x: Key["arm"], i: number) => !!x && (Array.isArray(x) ? !!x[i] : true);
  // the plane each elbow and knee bends in; a straight limb borrows it from the nearest bent pose
  const planes = [0, 1, 2, 3].map((l) => { const raw = S.map((x) => { const [a, b, c] = l < 2 ? [x.shoulders[l], x.elbows[l], x.hands[l]] : [x.hips[l - 2], x.knees[l - 2], x.ankles[l - 2]]; const u = v(sub(b, a)).normalize(), w = v(sub(c, b)).normalize(), y = new THREE.Vector3().crossVectors(u, w); return { u, n: y.lengthSq() > 1e-6 ? y.normalize() : null, bend: u.angleTo(w) * deg }; });
    const most = Math.max(...raw.map((r) => r.bend)), firm = Math.min(45, most);
    return raw.map((r, i) => { let best = -1; raw.forEach((x, j) => { if (x.n && x.bend >= firm - 0.01 && x.bend > 8 && (best < 0 || Math.abs(j - i) < Math.abs(best - i))) best = j; });
      if (best < 0) { const s = S[i], h = v(s.right).multiplyScalar(l < 2 ? -1 : 1); h.addScaledVector(r.u, -h.dot(r.u)); return h.lengthSq() > 0.05 ? h.normalize() : v(s.up).multiplyScalar(-1); }
      const far = raw[best].n!.clone().applyQuaternion(new THREE.Quaternion().setFromUnitVectors(raw[best].u, r.u)); const k = r.n ? THREE.MathUtils.smoothstep(r.bend, 12, Math.max(20, firm)) : 0; return far.multiplyScalar(1 - k).addScaledVector(r.n ?? far, k).normalize(); }); });
  const sup: [number, number] = [-40, -40]; const out: { at: THREE.Vector3; q: THREE.Quaternion[] }[] = []; let miss = 0; const off = { turn: 0, foot: 0 }; const ext: { arm: [number, number][]; leg: [number, number][] } = { arm: [], leg: [] };
  for (let i = 0; i < n; i++) { const s = S[i], key = keys[i], fr: [boolean, boolean] = [isFree(key.leg, 0), isFree(key.leg, 1)], palms = SIDES.map((_, d) => mirrorPair(g.palm, m.keys.length, m.loop ? 0 : at(i), d)), hin = planes.map((p) => p[i]);
    const rest = REST[m.key], head = v(sub(s.chest, s.hip)).setY(0), ahead = head.length() > 0.2 ? head.normalize() : v(s.fwd).setY(0).normalize(), low = S.map((x) => x.hands);
    const plant = SIDES.map((_, j): Plant | null => { if (!rest || (rest.side != null && rest.side !== j)) return null; if (rest.on === "wall") return { n: new THREE.Vector3(0, 0, 1), f: new THREE.Vector3(0, 1, 0.01), w: 1 }; const w = rest.on === "bench" ? 1 : THREE.MathUtils.clamp((0.34 - low[i][j][1]) / 0.16, 0, 1); return w ? { n: new THREE.Vector3(0, -1, 0), f: m.key === "bench-dips" ? new THREE.Vector3(0, 0, 1) : ahead, w } : null; });
    let t: Solved = s; const keep = KEEP[m.key], shift = new THREE.Vector3(), footGoal = s.ankles.map(v), base = s.hands.map((h, j) => { const p = plant[j]; if (!p) return v(h); const q = v(h); if (rest!.on === "floor") q.y += (0.022 - q.y) * p.w; else q.addScaledVector(p.n, rest!.on === "wall" ? 0.03 : 0.015); return q; }), handGoal = base.map((x) => x.clone()), hOff = [new THREE.Vector3(), new THREE.Vector3()], fOff = [new THREE.Vector3(), new THREE.Vector3()];
    for (let it = 0; it < 14; it++) { P.pose(t, key, hin, palms, g, sup, fr, plant); const nx: any = { ...t, shoulders: [...t.shoulders], elbows: [...t.elbows], hands: [...t.hands], hips: [...t.hips], knees: [...t.knees], ankles: [...t.ankles] };
      if (keep) { const fix = new THREE.Vector3(); SIDES.forEach((d, j) => { const sh = P.p("upper_arm_" + d), el = P.p("forearm_" + d), old = v(sub(s.hands[j], s.shoulders[j])); const B = base[j]; const reach = (sh.distanceTo(el) + el.distanceTo(P.palm(d))) * 0.986 * Math.min(1, old.length() / 0.54), dx = B.x - sh.x, len = Math.sqrt(Math.max(0.0025, reach * reach - dx * dx)), dir = new THREE.Vector3(0, old.y, old.z).normalize(); const want = sh.clone().addScaledVector(dir, len); want.x = B.x; if (keep === "bar") { if (m.key === "ab-wheel" || m.key === "childs-pose") want.y = B.y; handGoal[j].copy(want); } else fix.add(B.clone().sub(want).multiplyScalar(0.5)); });
        if (keep !== "bar") { fix.x = 0; shift.addScaledVector(fix, 0.8).clampLength(0, 0.3); nx.hip = add(s.hip, [0, shift.y, shift.z]); if (keep === "hang") SIDES.forEach((_, j) => footGoal[j].copy(v(s.ankles[j])).add(shift)); } }
      SIDES.forEach((d, j) => { const T = (x: THREE.Vector3): V => [x.x, x.y, x.z];
        if (!isFree(key.arm, j)) { const sh = P.p("upper_arm_" + d), el = P.p("forearm_" + d), pa = P.palm(d); hOff[j].add(handGoal[j].clone().sub(pa).multiplyScalar(0.9)).clampLength(0, 0.25); const goal = handGoal[j].clone().add(hOff[j]); const r = ik(T(sh), T(goal), sh.distanceTo(el), el.distanceTo(pa), T(goal.clone().sub(sh).normalize().cross(planes[j][i]).normalize())); nx.shoulders[j] = T(sh); nx.elbows[j] = r.mid; nx.hands[j] = r.end; const nn = new THREE.Vector3().crossVectors(v(sub(r.mid, T(sh))), v(sub(r.end, r.mid))); if (nn.length() > 0.03) hin[j] = nn.normalize(); }
        if (!fr[j]) { const hp = P.p("thigh_" + d), kn = P.p("shin_" + d), fo = P.p("foot_" + d); fOff[j].add(footGoal[j].clone().sub(fo).multiplyScalar(0.9)).clampLength(0, 0.2); const goal = footGoal[j].clone().add(fOff[j]); const r = ik(T(hp), T(goal), hp.distanceTo(kn), kn.distanceTo(fo), T(goal.clone().sub(hp).normalize().cross(planes[j + 2][i]).normalize())); nx.hips[j] = T(hp); nx.knees[j] = r.mid; nx.ankles[j] = r.end; const nn = new THREE.Vector3().crossVectors(v(sub(r.mid, T(hp))), v(sub(r.end, r.mid))); if (nn.length() > 0.06) hin[j + 2] = nn.normalize(); } });
      if (it < 13) t = nx; }
    SIDES.forEach((d, j) => { if (!isFree(key.arm, j)) miss = Math.max(miss, P.palm(d).distanceTo(handGoal[j])); if (!fr[j]) miss = Math.max(miss, P.p("foot_" + d).distanceTo(footGoal[j])); });
    off.turn = Math.max(off.turn, toward(P.p("upper_arm_l").sub(P.p("upper_arm_r")), v(s.rightTop))); SIDES.forEach((d, j) => { off.foot = Math.max(off.foot, toward(P.p("toes_" + d).sub(P.p("foot_" + d)), v(s.toes[j])) ); });
    const L = (a: V, b: V) => v(sub(a, b)).length(), D = (a: string, b: string) => P.p(a).distanceTo(P.p(b));
    ext.arm.push([L(s.shoulders[0], s.hands[0]) / 0.54, P.p("upper_arm_l").distanceTo(P.palm("l")) / (D("upper_arm_l", "forearm_l") + P.p("forearm_l").distanceTo(P.palm("l")))]); ext.leg.push([L(s.hips[0], s.ankles[0]) / 0.87, D("thigh_l", "foot_l") / (D("thigh_l", "shin_l") + D("shin_l", "foot_l"))]);
    out.push({ at: P.at.clone(), q: P.q.map((x) => x.clone()) }); }
  if (m.cyclic) out[n - 1] = { at: out[0].at.clone(), q: out[0].q.map((x) => x.clone()) }; // the last key is the first one again
  // Safety net: a hand, forearm or foot that still turns too fast is eased over its neighbours.
  for (const j of P.rig.joints) if (/^(foot|hand|radius|forearm_ease|radius_ease|pectoral|latissimus|teres|triceps|biceps_arm|coraco)/.test(j.name)) for (let pass = 0; pass < 14; pass++) { const q = out.map((o) => o.q[j.index]); if (Math.max(0, ...q.slice(1).map((x, i) => x.angleTo(q[i]) * deg)) < 24) break; const nx = q.map((x, i) => (i && i < q.length - 1 ? q[i - 1].clone().slerp(q[i + 1], 0.5).slerp(x, 0.5) : x.clone())); nx.forEach((x, i) => out[i].q[j.index].copy(x)); }
  return { out, miss, off, ext, rig: P.rig, k: P.k };
}

export function pack(r: ReturnType<typeof bake>) {
  const n = r.out.length, J = r.rig.joints, moving: number[] = [], still: number[] = [];
  for (const j of J) { const a = r.out[0].q[j.index]; for (const o of r.out) { const b = o.q[j.index]; if (a.dot(b) < 0) b.set(-b.x, -b.y, -b.z, -b.w); } for (let i = 1; i < n; i++) { const p = r.out[i - 1].q[j.index], b = r.out[i].q[j.index]; if (p.dot(b) < 0) b.set(-b.x, -b.y, -b.z, -b.w); } (r.out.some((o) => 1 - Math.abs(o.q[j.index].dot(a)) > 1e-7) ? moving : still).push(j.index); }
  const head = Buffer.from(JSON.stringify({ n, k: r.k, moving, still: still.filter((j) => Math.abs(r.out[0].q[j].w) < 0.999999), at: r.out.map((o) => o.at.toArray().map((x) => +x.toFixed(4))) }));
  const h = JSON.parse(head.toString()), q = (x: THREE.Quaternion) => [x.x, x.y, x.z, x.w].map((c) => Math.round(c * 32767)), nums: number[] = []; for (const j of h.still) nums.push(...q(r.out[0].q[j])); for (const j of moving) for (const c of [0, 1, 2, 3]) for (const o of r.out) nums.push(q(o.q[j])[c]);
  const pad = (4 - ((4 + head.length) % 4)) % 4, len = Buffer.alloc(4); len.writeUInt32LE(head.length + pad);
  return gzipSync(Buffer.concat([len, head, Buffer.alloc(pad, 32), Buffer.from(Int16Array.from(nums).buffer)]), { level: 9 });
}

if (process.argv[2] === "--check") {
  // A joint that jumps between two neighbouring poses.
  for (const m of MOVES_3D) for (const w of ["m", "f"] as const) { const r = bake(m, w); let top = 0, nm = ""; for (let i = 1; i < r.out.length + (m.loop || m.cyclic ? 1 : 0); i++) for (const j of r.rig.joints) { const d = r.out[i - 1].q[j.index].angleTo(r.out[i % r.out.length].q[j.index]) * deg; if (d > top) { top = d; nm = `${j.name} at ${i}`; } } if (top > 26) console.log(m.key, w, "jump", top.toFixed(0), nm); }
  // How far each elbow and knee bends compared with the move as planned.
  const bent = (x: number) => 180 - 2 * Math.asin(Math.min(1, x)) * deg;
  for (const m of MOVES_3D) { const r = bake(m, "m"); const w = (a: [number, number][]) => a.reduce((b, [x, y]) => { const d = bent(y) - bent(x); return Math.abs(d) > Math.abs(b) ? d : b; }, 0); const A = w(r.ext.arm), G = w(r.ext.leg); if (r.off.turn > 14 || r.off.foot > 42) console.log(m.key.padEnd(28), "shoulders turned off by", r.off.turn.toFixed(0), "foot", r.off.foot.toFixed(0)); if (Math.abs(A) > 200 || Math.abs(G) > 14) console.log(m.key.padEnd(28), "arm", A.toFixed(0).padStart(4), "leg", G.toFixed(0).padStart(4), "| start", bent(r.ext.arm[0][0]).toFixed(0), "→", bent(r.ext.arm[0][1]).toFixed(0), "end", bent(r.ext.arm.at(-1)![0]).toFixed(0), "→", bent(r.ext.arm.at(-1)![1]).toFixed(0)); }
  process.exit(0);
}
const only = process.argv.slice(2); const dir = ROOT + "public/body/moves-v1/"; mkdirSync(dir, { recursive: true }); let total = 0;
for (const m of MOVES_3D) { if (only.length && !only.includes(m.key)) continue; for (const w of ["m", "f"] as const) { const r = bake(m, w), b = pack(r); total += b.length; writeFileSync(`${dir}${m.key}-${w === "m" ? "man" : "woman"}.bin`, b); if (r.miss > 0.03) console.log(m.key, w, "miss", r.miss.toFixed(3)); } }
console.log("bytes", total);
