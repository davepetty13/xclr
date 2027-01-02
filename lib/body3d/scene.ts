// The 3D body for the muscle map: almost black, its edges lit green to gold to
// orange, and a soft light inside the muscles that were trained.
//
// The body (public/body/*.bin) is adapted from human-muscle-rig © 2026 Robin
// Neubauer, CC BY 4.0, itself adapted from BodyParts3D © The Database Center for
// Life Science, CC BY 4.0. We reshaped, smoothed and posed it. The credit must
// stay on the "Your 3D body" page.
//
// File: [u32 header length][JSON header][u16 x,y,z …][pad][u16 triangles …]
// [i8 normal][i8 soft normal][i8 hollow][u8 ×3 part][u8 ×3 share], gzipped.
// The version is in the file name, so phones keep it for good.
import type { Figure } from "@/lib/figure";
import type { Part } from "@/lib/muscle-parts";
import { FILE_PARTS, frag, bodyFile, paintHeat, readBody, vert, type Three } from "@/lib/body3d/skin";

// Where the camera looks for each muscle: height in metres, and the side it's on.
const SPOT: Record<Part, [number, number]> = {
  Shoulders: [1.28, 0.25], Chest: [1.2, 0], Back: [1.15, Math.PI], Biceps: [1.12, 0.2], Triceps: [1.15, Math.PI],
  Core: [1.0, 0], Glutes: [0.84, Math.PI], Quads: [0.64, 0], Hamstrings: [0.62, Math.PI], Calves: [0.34, Math.PI],
};
const turnDiff = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export type BodyScene = {
  load: (f: Figure) => Promise<void>;
  heat: (today: Part[], earlier: Part[]) => void;
  focus: (p: Part | null) => void;
  turnTo: (yaw: number) => void;
  drag: (dx: number | null) => void; // null: start a drag
  partAt: (x: number, y: number) => Part | null; // −1…1 across the canvas
  resize: () => void;
  redraw: () => void;
  dispose: () => void;
};

export function buildBody(T: Three, canvas: HTMLCanvasElement, opts: { still: () => boolean; onYaw: (side: "front" | "back" | null) => void }): BodyScene {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2.5, window.devicePixelRatio || 1));
  renderer.setClearColor(0, 0);
  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(30, 1, 0.1, 30);
  const mat = new T.ShaderMaterial({ vertexShader: vert(false), fragmentShader: frag(false) });
  const ray = new T.Raycaster();
  type Loaded = { mesh: import("three").Mesh; at: import("three").BufferAttribute; part: Uint8Array; share: Uint8Array };
  const bodies = new Map<Figure, Loaded>();
  let who: Figure | null = null;
  let want: Figure | null = null; // the last one asked for: a slow download must not win over it
  let hot: Part[] = [];
  let warm: Part[] = [];
  let part: Part | null = null;
  const now = { az: 0, d: 5, y: 0.85 };
  const to = { az: 0, d: 5, y: 0.85 };
  let grab = 0;
  let raf = 0;
  let last = 0;
  let gone = false;

  // Draws only while something moves.
  const wake = () => {
    if (!raf && !gone) {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  };
  const tick = (t: number) => {
    raf = 0;
    if (!who) return;
    const k = opts.still() ? 1 : 1 - Math.exp(-Math.max(1, Math.min(60, t - last)) / 130);
    last = t;
    now.az += (to.az - now.az) * k;
    now.d += (to.d - now.d) * k;
    now.y += (to.y - now.y) * k;
    cam.position.set(Math.sin(now.az) * now.d, now.y + 0.05 * now.d, 0.02 + Math.cos(now.az) * now.d);
    cam.lookAt(0, now.y, 0.02);
    cam.updateMatrixWorld();
    renderer.render(scene, cam);
    if (Math.abs(to.az - now.az) + Math.abs(to.d - now.d) + Math.abs(to.y - now.y) > 0.0005) raf = requestAnimationFrame(tick);
  };
  const fit = (h: number, w: number) => Math.max(h, w / cam.aspect) / 2 / Math.tan(Math.PI / 12);
  const aim = () => {
    const f = who === "woman";
    to.y = part ? SPOT[part][0] * (f ? 0.93 : 1) : f ? 0.79 : 0.85;
    to.d = part ? fit(0.8, 0.74) : fit(f ? 1.75 : 1.88, 1.06);
  };
  const side = () => opts.onYaw(Math.abs(turnDiff(to.az, 0)) < 0.3 ? "front" : Math.abs(turnDiff(to.az, Math.PI)) < 0.3 ? "back" : null);
  const turnTo = (yaw: number) => {
    to.az = now.az + turnDiff(yaw, now.az); // the short way round
    side();
    wake();
  };
  const paint = (b: Loaded) => {
    paintHeat(b.at.array as Uint8Array, b.part, b.share, hot, warm);
    b.at.needsUpdate = true;
  };

  return {
    async load(f) {
      want = f;
      if (!bodies.has(f)) {
        const buf = await bodyFile(`${f}-v1`);
        if (gone) return;
        if (!bodies.has(f)) {
          const { geometry, at, part, share } = readBody(T, buf);
          const mesh = new T.Mesh(geometry, mat);
          const b: Loaded = { mesh, at, part, share };
          bodies.set(f, b);
          scene.add(mesh);
        }
      }
      if (want !== f) return;
      const first = who == null;
      who = f;
      bodies.forEach((b, k) => (b.mesh.visible = k === f));
      paint(bodies.get(f)!);
      aim();
      if (first) Object.assign(now, to);
      wake();
    },
    heat(today, earlier) {
      hot = today;
      warm = earlier;
      const b = who && bodies.get(who);
      if (b) paint(b);
      wake();
    },
    focus(p) {
      part = p;
      aim();
      turnTo(p ? SPOT[p][1] : 0);
    },
    turnTo,
    drag(dx) {
      if (dx == null) {
        grab = now.az;
        return;
      }
      to.az = now.az = grab - dx * 0.011;
      side();
      wake();
    },
    partAt(x, y) {
      const b = who && bodies.get(who);
      if (!b) return null;
      ray.setFromCamera(new T.Vector2(x, y), cam);
      const v = ray.intersectObject(b.mesh, false)[0]?.face?.a;
      if (v == null) return null;
      let best = 60;
      let p = 0;
      for (let k = 0; k < 3; k++)
        if (b.part[v * 3 + k] && b.share[v * 3 + k] > best) {
          best = b.share[v * 3 + k];
          p = b.part[v * 3 + k];
        }
      return p ? FILE_PARTS[p - 1] : null;
    },
    resize() {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
      aim();
      now.d = to.d;
      now.y = to.y;
      // setSize clears the canvas: draw now, not a frame later.
      if (who) {
        cancelAnimationFrame(raf);
        last = performance.now();
        tick(last);
      }
    },
    redraw: wake,
    dispose() {
      gone = true;
      cancelAnimationFrame(raf);
      bodies.forEach((b) => b.mesh.geometry.dispose());
      mat.dispose();
      renderer.dispose();
      renderer.forceContextLoss(); // free the GPU context now (phones allow only a few)
    },
  };
}
