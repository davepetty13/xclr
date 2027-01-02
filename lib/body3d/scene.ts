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

type Three = typeof import("three");
// Part numbers inside the files; 0 is none. Inner thighs: no exercise in the
// library reports them, so they stay dark.
const FILE_PARTS: (Part | null)[] = ["Shoulders", "Chest", "Back", "Biceps", "Triceps", "Core", "Glutes", "Quads", null, "Hamstrings", "Calves"];

const VERT = `
attribute float cav; attribute vec3 soft; attribute vec2 heat;
varying vec3 vN, vS, vV, vB; varying float vCav; varying vec2 vHeat;
void main(){ vCav = cav; vHeat = heat; vB = position;
  vN = normalize(normalMatrix * normal); vS = normalize(normalMatrix * soft);
  vec4 mv = modelViewMatrix * vec4(position, 1.); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
const FRAG = `
varying vec3 vN, vS, vV, vB; varying float vCav; varying vec2 vHeat;
// Light inside the body: brightest in the middle of the muscle, gone before its edge.
vec3 ember(float i){ return mix(mix(vec3(.22, .018, .002), vec3(.86, .13, .018), smoothstep(0., .5, i)), vec3(1., .44, .085), smoothstep(.42, 1., i) * .85); }
vec3 edge(float t){ vec3 g = vec3(.20, .78, .47), y = vec3(.91, .72, .30), o = vec3(.95, .45, .26); return t < .5 ? mix(o, y, smoothstep(.05, .5, t)) : mix(y, g, smoothstep(.5, .8, t)); }
void main(){
  vec3 V = normalize(vV), S = normalize(vS), N = normalize(mix(normalize(vN), S, .45));
  float nv = clamp(dot(N, V), 0., 1.), crease = mix(.42, 1., smoothstep(-.24, .18, vCav));
  vec3 K = normalize(vec3(.45, .85, .6)); float spec = pow(clamp(dot(N, normalize(K + V)), 0., 1.), 42.);
  float sk = clamp(dot(S, K) * .5 + .5, 0., 1.), sf = clamp(dot(S, V), 0., 1.);
  float sum = clamp(vHeat.x + vHeat.y, 0., 1.), day = vHeat.x / max(.001, vHeat.x + vHeat.y);
  float i = pow(smoothstep(.03, .97, sum), 1.6) * mix(.46, 1., day);
  float core = i * mix(.34, 1.02, sf * sf) * mix(.74, 1.08, sk) * mix(.84, 1.04, crease);
  vec3 lit = (ember(core) * mix(.50, 1.08, core) + vec3(1., .55, .22) * pow(sf, 6.) * i * i * .07) * smoothstep(0., .5, i);
  lit *= mix(mix(.34, .92, smoothstep(.42, 1., crease)), 1., day); // earlier days: deeper, with the muscle lines still showing
  vec3 a = edge(clamp(vB.y / 1.75, 0., 1.) + .07 * sin(vB.y * 3.));
  vec3 c = a * (pow(1. - nv, 3.2) * 1.05 + .004) + a * (1. - crease) * .035 + vec3(spec * .07);
  c = c * (1. - smoothstep(.10, .80, i) * .94) + lit;
  c = c / (1. + max(0., max(c.r, max(c.g, c.b)) - .82) * .7); gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`;

// One download per figure per visit (the browser also keeps the file).
const files = new Map<Figure, Promise<ArrayBuffer>>();
function bodyFile(f: Figure): Promise<ArrayBuffer> {
  let p = files.get(f);
  if (!p) {
    p = fetch(`/body/${f}-v1.bin`).then(async (r) => {
      if (!r.ok) throw new Error(`body ${r.status}`);
      const raw = await r.arrayBuffer();
      if (new Uint8Array(raw)[0] !== 31) return raw; // already unpacked on the way
      return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    });
    p.catch(() => files.delete(f)); // a failed download can be tried again
    files.set(f, p);
  }
  return p;
}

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
  const mat = new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG });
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
    const H = [0, ...FILE_PARTS.map((p) => (p && hot.includes(p) ? 1 : 0))];
    const W = [0, ...FILE_PARTS.map((p) => (p && warm.includes(p) ? 1 : 0))];
    const out = b.at.array as Uint8Array;
    for (let i = 0; i < out.length / 2; i++) {
      for (const [o, on] of [[0, H], [1, W]] as const) {
        let all = 0;
        let top = 0;
        for (let k = 0; k < 3; k++) {
          const v = on[b.part[i * 3 + k]] * b.share[i * 3 + k];
          all += v;
          top = Math.max(top, v);
        }
        out[i * 2 + o] = Math.min(255, all * 0.35 + top * 0.65);
      }
    }
    b.at.needsUpdate = true;
  };

  return {
    async load(f) {
      want = f;
      if (!bodies.has(f)) {
        const buf = await bodyFile(f);
        if (gone) return;
        if (!bodies.has(f)) {
          const n = new DataView(buf).getUint32(0, true);
          const h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as { v: number; t: number; lo: number[]; hi: number[] };
          let o = 4 + n;
          const q = new Uint16Array(buf, o, h.v * 3);
          const pos = new Float32Array(h.v * 3);
          for (let i = 0; i < pos.length; i++) pos[i] = h.lo[i % 3] + (q[i] / 65535) * (h.hi[i % 3] - h.lo[i % 3]);
          o += Math.ceil((h.v * 6) / 4) * 4;
          const tri = new Uint16Array(buf, o, h.t * 3);
          o += h.t * 6;
          const i8 = (size: number) => {
            const a = new T.BufferAttribute(new Int8Array(buf, o, h.v * size), size, true);
            o += h.v * size;
            return a;
          };
          const g = new T.BufferGeometry();
          g.setAttribute("position", new T.BufferAttribute(pos, 3));
          g.setAttribute("normal", i8(3));
          g.setAttribute("soft", i8(3));
          g.setAttribute("cav", i8(1));
          const at = new T.BufferAttribute(new Uint8Array(h.v * 2), 2, true);
          g.setAttribute("heat", at);
          g.setIndex(new T.BufferAttribute(tri, 1));
          const mesh = new T.Mesh(g, mat);
          const b: Loaded = { mesh, at, part: new Uint8Array(buf, o, h.v * 3), share: new Uint8Array(buf, o + h.v * 3, h.v * 3) };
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
