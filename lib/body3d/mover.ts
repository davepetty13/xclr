// The 3D body doing an exercise. Its poses are worked out ahead of time from our
// own moves (tools/body3d/bake.ts), one small file per move and figure, so the
// phone only plays them back. Nothing here decides how a move is done.
import type * as THREE_NS from "three";
import type { Figure } from "@/lib/figure";
import type { Part } from "@/lib/muscle-parts";
import type { Move3D, Muscle, Solved, V } from "@/lib/motion3d/solve";
import { frag, bodyFile, paintHeat, readBody, vert, type Three } from "@/lib/body3d/skin";

export const MUSCLE_PART: Record<Muscle, Part> = {
  delts: "Shoulders", chest: "Chest", lats: "Back", upperback: "Back", biceps: "Biceps", triceps: "Triceps",
  core: "Core", glutes: "Glutes", quads: "Quads", hams: "Hamstrings", calves: "Calves",
};
const PER_KEY = 10; // poses between two keys (STEPS in bake.ts)
const LOOP = 24; // poses in one round of a looping move

export type Mover = {
  root: THREE_NS.Group;
  pose: (pos: number) => Solved; // pos: along the keys, or 0…1 round a loop
  dispose: () => void;
};

export async function loadMover(T: Three, figure: Figure, move: Move3D): Promise<Mover> {
  const [skin, clip] = await Promise.all([bodyFile(`${figure}-move-v1`), bodyFile(`moves-v1/${move.key}-${figure}`)]);
  const hn = new DataView(clip).getUint32(0, true);
  const c = JSON.parse(new TextDecoder().decode(new Uint8Array(clip, 4, hn))) as { n: number; k: number; moving: number[]; still: number[]; at: V[] };
  const nums = new Int16Array(clip, 4 + hn);

  const { geometry, at, part, share, bones: list } = readBody(T, skin);
  paintHeat(at.array as Uint8Array, part, share, move.muscles.map((m) => MUSCLE_PART[m]), []);
  const index = new Map(list.map((b, i) => [b[0] as string, i]));
  const bones = list.map((b) => {
    const x = new T.Bone();
    x.position.set(b[2] as number, b[3] as number, b[4] as number);
    x.quaternion.set(b[5] as number, b[6] as number, b[7] as number, b[8] as number);
    return x;
  });
  bones[index.get("head")!].scale.setScalar(0.93); // the head was sculpted a little smaller
  const root = new T.Group();
  list.forEach((b, i) => ((b[1] as number) < 0 ? root : bones[b[1] as number]).add(bones[i]));
  root.updateMatrixWorld(true);
  const mat = new T.ShaderMaterial({ vertexShader: vert(true), fragmentShader: frag(true) });
  const mesh = new T.SkinnedMesh(geometry, mat);
  mesh.frustumCulled = false;
  mesh.bind(new T.Skeleton(bones), new T.Matrix4());
  root.add(mesh);
  root.scale.setScalar(c.k);

  for (const b of bones) b.quaternion.identity();
  c.still.forEach((j, i) => bones[j].quaternion.set(nums[i * 4] / 32767, nums[i * 4 + 1] / 32767, nums[i * 4 + 2] / 32767, nums[i * 4 + 3] / 32767).normalize());
  const from = c.still.length * 4;
  const w = (n: string): THREE_NS.Vector3 => bones[index.get(n)!].getWorldPosition(new T.Vector3());
  const arr = (x: THREE_NS.Vector3): V => [x.x, x.y, x.z];
  const two = (n: string): [THREE_NS.Vector3, THREE_NS.Vector3] => [w(`${n}_l`), w(`${n}_r`)];

  const pose = (pos: number): Solved => {
    const t = move.loop ? (((pos % 1) + 1) % 1) * LOOP : Math.max(0, Math.min(c.n - 1, pos * PER_KEY));
    const a = Math.min(c.n - 1, Math.floor(t));
    const b = move.loop ? (a + 1) % c.n : Math.min(c.n - 1, a + 1);
    const f = t - a;
    c.moving.forEach((j, i) => {
      const o = from + i * 4 * c.n;
      const at4 = (k: number) => nums[o + k * c.n + a] * (1 - f) + nums[o + k * c.n + b] * f;
      // a loop's last pose may sit on the other side of the sphere from its first
      const d = move.loop && b === 0 ? [0, 1, 2, 3].reduce((s, k) => s + nums[o + k * c.n + a] * nums[o + k * c.n + b], 0) : 1;
      const g = (k: number) => (d < 0 ? nums[o + k * c.n + a] * (1 - f) - nums[o + k * c.n + b] * f : at4(k));
      bones[j].quaternion.set(g(0), g(1), g(2), g(3)).normalize();
    });
    root.position.set(c.at[a][0] * (1 - f) + c.at[b][0] * f, c.at[a][1] * (1 - f) + c.at[b][1] * f, c.at[a][2] * (1 - f) + c.at[b][2] * f);
    root.updateMatrixWorld(true);

    // Where its joints ended up, so weights, bars and cables go to the real hands.
    const sh = two("upper_arm");
    const hp = two("thigh");
    const hip = hp[0].clone().add(hp[1]).multiplyScalar(0.5);
    const mid = sh[0].clone().add(sh[1]).multiplyScalar(0.5);
    const up = mid.clone().sub(hip).normalize();
    const flat = (x: THREE_NS.Vector3) => x.addScaledVector(up, -x.dot(up)).normalize();
    const right = flat(hp[0].clone().sub(hp[1]));
    const rightTop = flat(sh[0].clone().sub(sh[1]));
    const hand = two("hand");
    const k1 = two("middle_01");
    const ix = two("index_01");
    const li = two("little_01");
    const palm = (i: 0 | 1) => {
      const n = ix[i].clone().sub(li[i]).cross(k1[i].clone().sub(hand[i])).normalize();
      return arr(k1[i].clone().lerp(hand[i], 0.3).addScaledVector(n, i === 0 ? -0.025 : 0.025));
    };
    const pair = (n: string): [V, V] => two(n).map(arr) as [V, V];
    const foot = two("foot");
    const toes = two("toes");
    const head = w("head").addScaledVector(up, 0.08);
    return {
      hip: arr(hip),
      chest: arr(mid.clone().addScaledVector(up, 0.03)),
      neck: arr(mid.clone().addScaledVector(up, 0.1)),
      head: arr(head),
      shoulders: [arr(sh[0]), arr(sh[1])],
      elbows: pair("forearm"),
      hands: [palm(0), palm(1)],
      hips: [arr(hp[0]), arr(hp[1])],
      knees: pair("shin"),
      ankles: [arr(foot[0]), arr(foot[1])],
      toes: [0, 1].map((i) => arr(toes[i].clone().sub(foot[i]).normalize())) as [V, V],
      arch: 0,
      miss: 0,
      right: arr(right),
      up: arr(up),
      fwd: arr(right.clone().cross(up)),
      rightTop: arr(rightTop),
      fwdTop: arr(rightTop.clone().cross(up)),
    };
  };
  return {
    root,
    pose,
    dispose: () => {
      geometry.dispose();
      mat.dispose();
      mesh.skeleton.dispose();
    },
  };
}
