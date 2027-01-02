// three.js scene for the 3D exercise figure: builds the figure, the kit and the
// weights once, then `pose()` moves them to a solved pose each frame. Kept free
// of React so it can also render test sheets.

import type * as THREE_NS from "three";
import { musclePoints, type Move3D, type Solved, type V } from "@/lib/motion3d/solve";

type Three = typeof THREE_NS;

// Torso outline from hips (0) to shoulders (1): [t, half width, half depth].
const TORSO: [number, number, number][] = [
  [0, 0.12, 0.09], [0.08, 0.15, 0.105], [0.3, 0.138, 0.099], [0.5, 0.146, 0.104],
  [0.72, 0.172, 0.117], [0.88, 0.178, 0.113], [0.96, 0.14, 0.09], [1, 0.045, 0.045],
];
const RINGS = 30;
const SEG = 28;
function torsoAt(t: number): [number, number] {
  const i = Math.max(0, TORSO.findIndex((x, k) => k > 0 && t <= x[0]) - 1);
  const [t0, w0, d0] = TORSO[i];
  const [t1, w1, d1] = TORSO[i + 1];
  const u = (t - t0) / (t1 - t0);
  const k = u * u * (3 - 2 * u);
  return [w0 + (w1 - w0) * k, d0 + (d1 - d0) * k];
}

export function cssColor(name: string, fallback: string): string {
  if (typeof window === "undefined") return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

export type Rig = {
  scene: THREE_NS.Scene;
  camera: THREE_NS.PerspectiveCamera;
  renderer: THREE_NS.WebGLRenderer;
  pose: (s: Solved) => void;
  dispose: () => void;
};

// With `glass` the 3D body does the move and only the kit is drawn here, in colours
// for its black stage (the same in both looks).
export function buildRig(T: Three, canvas: HTMLCanvasElement, move: Move3D, glass?: THREE_NS.Object3D): Rig {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(30, 4 / 3, 0.1, 50);
  scene.add(new T.HemisphereLight(0xffffff, 0x8a9a90, 1.1));
  const sun = new T.DirectionalLight(0xffffff, 1.6);
  sun.position.set(1.6, 4, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -2;
  sun.shadow.camera.right = 2;
  sun.shadow.camera.top = 2.5;
  sun.shadow.camera.bottom = -1;
  scene.add(sun);

  const geos: THREE_NS.BufferGeometry[] = [];
  const mats: THREE_NS.Material[] = [];
  const g = <G extends THREE_NS.BufferGeometry>(x: G) => (geos.push(x), x);
  const m = <M extends THREE_NS.Material>(x: M) => (mats.push(x), x);
  const body = m(new T.MeshStandardMaterial({ color: cssColor("--figure", "#2a3a31"), roughness: 0.62 }));
  const limb = m(new T.MeshStandardMaterial({ color: cssColor("--figure-limb", "#3d5045"), roughness: 0.62 }));
  limb.color.lerp(new T.Color(cssColor("--figure-far", "#7d8a81")), 0.5); // limbs stand out from the body
  const kit = (name: string, fallback: string, dark: string) => (glass ? dark : cssColor(name, fallback));
  const kitL = m(new T.MeshStandardMaterial({ color: kit("--figure-kit", "#d3d4cd", "#56645d"), roughness: 0.85 }));
  const kitD = m(new T.MeshStandardMaterial({ color: kit("--figure-kit-dark", "#9fa59d", "#3d4843"), roughness: 0.8 }));
  const pad = m(new T.MeshStandardMaterial({ color: kit("--figure-far", "#7d8a81", "#4a5650"), roughness: 0.9 }));
  const prop = m(new T.MeshStandardMaterial({ color: kit("--figure-prop", "#e0603a", "#8b978f"), roughness: 0.5 }));
  const steel = m(new T.MeshStandardMaterial({ color: kit("--figure-steel", "#6b716d", "#c9d0cd"), roughness: 0.35, metalness: glass ? 0.2 : 0.6 }));
  const wall = m(new T.MeshStandardMaterial({ color: kit("--figure-kit", "#d3d4cd", "#8b978f"), roughness: 0.9, transparent: true, opacity: 0.28, depthWrite: false }));
  // plates are see-through so they never hide the lifter from the side
  const plate = m(new T.MeshStandardMaterial({ color: kit("--figure-prop", "#e0603a", "#7d8983"), roughness: 0.6, transparent: true, opacity: 0.42, depthWrite: false }));
  const glow = m(new T.MeshBasicMaterial({ color: cssColor("--figure-prop", "#e0603a"), transparent: true, opacity: 0.38, depthWrite: false }));

  const floor = new T.Mesh(g(new T.CircleGeometry(1.8, 48)), m(new T.ShadowMaterial({ opacity: 0.16 })));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const unitCyl = g(new T.CylinderGeometry(1, 1, 1, 18));
  const unitSph = g(new T.SphereGeometry(1, 22, 16));
  const unitBox = g(new T.BoxGeometry(1, 1, 1));
  const mesh = (geo: THREE_NS.BufferGeometry, mat: THREE_NS.Material, shadow = true) => {
    const x = new T.Mesh(geo, mat);
    x.castShadow = shadow;
    x.receiveShadow = shadow;
    scene.add(x);
    return x;
  };
  const tmpA = new T.Vector3();
  const tmpB = new T.Vector3();
  const Y = new T.Vector3(0, 1, 0);
  const between = (o: THREE_NS.Object3D, a: V, b: V, r: number) => {
    tmpA.set(a[0], a[1], a[2]);
    tmpB.set(b[0], b[1], b[2]);
    const d = tmpB.clone().sub(tmpA);
    const L = d.length() || 1e-4;
    o.position.copy(tmpA).add(tmpB).multiplyScalar(0.5);
    o.scale.set(r, L, r);
    o.quaternion.setFromUnitVectors(Y, d.multiplyScalar(1 / L));
  };
  const basis = (o: THREE_NS.Object3D, s: Solved) => {
    const mtx = new T.Matrix4().makeBasis(
      new T.Vector3(...s.right),
      new T.Vector3(...s.up),
      new T.Vector3(...s.fwd)
    );
    o.quaternion.setFromRotationMatrix(mtx);
  };

  // ---- figure
  const torsoGeo = g(new T.BufferGeometry());
  torsoGeo.setAttribute("position", new T.BufferAttribute(new Float32Array(RINGS * (SEG + 1) * 3), 3));
  const idx: number[] = [];
  for (let r = 0; r < RINGS - 1; r++)
    for (let q = 0; q < SEG; q++) {
      const a = r * (SEG + 1) + q;
      idx.push(a, a + SEG + 1, a + 1, a + 1, a + SEG + 1, a + SEG + 2);
    }
  torsoGeo.setIndex(idx);
  const torso = mesh(torsoGeo, m(new T.MeshStandardMaterial({ color: cssColor("--figure", "#2a3a31"), roughness: 0.62, side: T.DoubleSide })));
  torso.frustumCulled = false; // its shape changes every frame
  const towers: { mesh: THREE_NS.Mesh; mat: THREE_NS.MeshStandardMaterial; x: number; z: number }[] = [];
  const pelvis = mesh(unitSph, body);
  const neck = mesh(unitCyl, body);
  const head = mesh(unitSph, body);
  const segs = Array.from({ length: 8 }, () => mesh(unitCyl, limb));
  const joints = Array.from({ length: 12 }, () => mesh(unitSph, limb));
  const feet = [mesh(unitBox, body), mesh(unitBox, body)];
  const glows = Array.from({ length: 12 }, () => mesh(unitSph, glow, false));
  glows.forEach((x) => (x.renderOrder = 2));
  if (glass) {
    for (const x of [torso, pelvis, neck, head, ...segs, ...joints, ...feet, ...glows]) scene.remove(x);
    scene.add(glass);
    // A faint floor: a shadow can't show on black.
    const disc = new T.Mesh(g(new T.CircleGeometry(1.15, 64)), m(new T.MeshBasicMaterial({ color: "#0d1411" })));
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = -0.002;
    scene.add(disc);
  }

  // ---- kit (static)
  for (const k of move.kit ?? []) {
    if (k.k === "box") {
      const b = mesh(unitBox, k.see ? wall : k.tone === "dark" ? kitD : k.tone === "pad" ? pad : kitL, !k.see);
      b.scale.set(k.size[0], k.size[1], k.size[2]);
      b.position.set(k.at[0], k.at[1], k.at[2]);
      b.rotation.set(((k.rx ?? 0) * Math.PI) / 180, ((k.ry ?? 0) * Math.PI) / 180, 0);
    } else if (k.k === "mat") {
      const b = mesh(unitBox, kitL);
      b.scale.set(k.size?.[0] ?? 0.7, 0.015, k.size?.[1] ?? 1.8);
      b.position.set(k.at[0], 0.008, k.at[2]);
    } else if (k.k === "cable" && k.tower) {
      const tMat = m(new T.MeshStandardMaterial({ color: kit("--figure-kit-dark", "#9fa59d", "#3d4843"), roughness: 0.8, transparent: true }));
      const t = mesh(unitBox, tMat);
      const h = Math.max(2.1, k.from[1] + 0.15);
      t.scale.set(0.16, h, 0.16);
      // the column stands just behind the pulley (away from the figure)
      const away = Math.hypot(k.from[0], k.from[2]) || 1;
      t.position.set(k.from[0] + (k.from[0] / away) * 0.1, h / 2, k.from[2] + (k.from[2] / away) * 0.1);
      towers.push({ mesh: t, mat: tMat, x: t.position.x, z: t.position.z });
    }
  }
  const cables = (move.kit ?? []).flatMap((k) => (k.k === "cable" ? [{ k, lines: [mesh(unitCyl, steel, false), mesh(unitCyl, steel, false)] }] : []));
  const followers = (move.kit ?? []).flatMap((k) =>
    k.k === "follow" ? [{ k, m: mesh(unitBox, k.tone === "dark" ? kitD : k.tone === "pad" ? pad : kitL) }] : []
  );
  for (const f of followers) {
    f.m.scale.set(f.k.size[0], f.k.size[1], f.k.size[2]);
    f.m.rotation.set(((f.k.rx ?? 0) * Math.PI) / 180, 0, 0);
  }
  const bars = (move.kit ?? []).flatMap((k) =>
    k.k === "bar" || k.k === "vbar"
      ? [{ k, m: mesh(unitCyl, steel), plates: k.k === "bar" && k.plates ? [mesh(unitCyl, plate), mesh(unitCyl, plate)] : [] }]
      : []
  );
  // kettlebells: a round bell and its handle
  const bells = move.kettle
    ? Array.from({ length: move.kettle.in === "hands" ? 2 : 1 }, () => ({ bell: mesh(unitSph, prop), horns: [mesh(unitCyl, steel), mesh(unitCyl, steel)] }))
    : [];
  const hasRope = (move.kit ?? []).some((k) => k.k === "rope");
  const rope = hasRope ? [mesh(unitCyl, kitD), mesh(unitCyl, kitD)] : [];
  const grips = (move.kit ?? []).flatMap((k) =>
    k.k === "grip" ? [0, 1].map((i) => ({ k, i, bar: mesh(unitCyl, kitD), lever: k.pivot ? mesh(unitCyl, kitD) : null })) : []
  );

  // ---- weights in the hands
  const dbs: THREE_NS.Group[] = [];
  const nDb = move.kb ? 1 : move.db ? (move.dbHands && move.dbHands !== "both" ? 1 : 2) : 0;
  for (let i = 0; i < nDb; i++) {
    const grp = new T.Group();
    const handle = new T.Mesh(unitCyl, steel);
    handle.scale.set(0.016, move.kb ? 0.16 : 0.16, 0.016);
    grp.add(handle);
    for (const y of [-0.085, 0.085]) {
      const plate = new T.Mesh(unitCyl, prop);
      plate.scale.set(move.kb ? 0.075 : 0.05, 0.05, move.kb ? 0.075 : 0.05);
      plate.position.y = y;
      plate.castShadow = true;
      grp.add(plate);
    }
    scene.add(grp);
    dbs.push(grp);
  }

  const figure = (s: Solved) => {
    // torso: one smooth shape along the spine curve (the back can round or arch)
    const pos = torsoGeo.attributes.position as THREE_NS.BufferAttribute;
    for (let r = 0; r < RINGS; r++) {
      const t = r / (RINGS - 1); // 0 hips … 1 shoulders
      const [w, d] = torsoAt(t);
      const bow = 4 * t * (1 - t) * s.arch;
      const along = t * 1.06 - 0.02;
      for (let q = 0; q <= SEG; q++) {
        const an = (q / SEG) * Math.PI * 2;
        const cx = Math.cos(an) * w;
        const cz = Math.sin(an) * d - bow;
        const v = [0, 1, 2].map((a) => s.hip[a] + (s.chest[a] - s.hip[a]) * along + (s.right[a] + (s.rightTop[a] - s.right[a]) * t) * cx + (s.fwd[a] + (s.fwdTop[a] - s.fwd[a]) * t) * cz);
        pos.setXYZ(r * (SEG + 1) + q, v[0], v[1], v[2]);
      }
    }
    pos.needsUpdate = true;
    torsoGeo.computeVertexNormals();
    pelvis.position.set(s.hip[0], s.hip[1], s.hip[2]);
    basis(pelvis, s);
    pelvis.scale.set(0.16, 0.11, 0.115);
    between(neck, s.chest, s.head, 0.045);
    head.position.set(s.head[0], s.head[1], s.head[2]);
    basis(head, { ...s, right: s.rightTop, fwd: s.fwdTop });
    head.scale.set(0.095, 0.115, 0.105);
    let si = 0;
    let ji = 0;
    const seg = (a: V, b: V, r: number) => between(segs[si++], a, b, r);
    const jt = (a: V, r: number) => {
      const j = joints[ji++];
      j.position.set(a[0], a[1], a[2]);
      j.scale.setScalar(r);
    };
    for (const i of [0, 1] as const) {
      seg(s.shoulders[i], s.elbows[i], 0.046);
      seg(s.elbows[i], s.hands[i], 0.038);
      seg(s.hips[i], s.knees[i], 0.068);
      seg(s.knees[i], s.ankles[i], 0.05);
      jt(s.shoulders[i], 0.06);
      jt(s.elbows[i], 0.042);
      jt(s.hands[i], 0.042);
      jt(s.hips[i], 0.07);
      jt(s.knees[i], 0.056);
      jt(s.ankles[i], 0.046);
      const f = feet[i];
      const toe = s.toes[i];
      const a = s.ankles[i];
      // The sole sits on the far side of the ankle from the shin.
      const tz = new T.Vector3(...toe).normalize();
      const sole = new T.Vector3(a[0] - s.knees[i][0], a[1] - s.knees[i][1], a[2] - s.knees[i][2]);
      sole.addScaledVector(tz, -sole.dot(tz));
      if (sole.lengthSq() < 1e-6) sole.set(0, -1, 0);
      sole.normalize();
      const ty = sole.clone().negate();
      const tx = ty.clone().cross(tz);
      f.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(tx, ty, tz));
      f.position.set(a[0], a[1], a[2]).addScaledVector(tz, 0.07).addScaledVector(sole, 0.035);
      f.scale.set(0.085, 0.05, 0.2);
    }
    // muscle glow
    const pts = musclePoints(s, move.muscles);
    glows.forEach((gl, i) => {
      const p = pts[i];
      gl.visible = !!p;
      if (p) {
        gl.position.set(p.at[0], p.at[1], p.at[2]);
        gl.scale.setScalar(p.r);
      }
    });
  };

  const pose = (s: Solved) => {
    if (!glass) figure(s);
    // a cable tower between you and the figure turns see-through
    for (const t of towers) {
      const c = camera.position;
      const nearer = Math.hypot(t.x - c.x, t.z - c.z) < Math.hypot(s.hip[0] - c.x, s.hip[2] - c.z);
      const la = Math.atan2(t.x - c.x, t.z - c.z) - Math.atan2(s.hip[0] - c.x, s.hip[2] - c.z);
      const off = Math.abs(Math.atan2(Math.sin(la), Math.cos(la)));
      t.mat.opacity = nearer && off < 0.1 ? 0.12 : 1;
      t.mat.depthWrite = t.mat.opacity === 1;
      t.mesh.castShadow = t.mat.opacity === 1;
    }
    // weights
    if (move.kb && dbs[0]) {
      const h: V = [(s.hands[0][0] + s.hands[1][0]) / 2, (s.hands[0][1] + s.hands[1][1]) / 2, (s.hands[0][2] + s.hands[1][2]) / 2];
      const kf = move.kbFwd ?? 0.05;
      dbs[0].position.set(h[0] + s.fwdTop[0] * kf, h[1] + s.fwdTop[1] * kf, h[2] + s.fwdTop[2] * kf);
      dbs[0].quaternion.setFromUnitVectors(Y, new T.Vector3(...s.up));
    } else if (move.db) {
      const hands = move.dbHands === "left" ? [s.hands[1]] : move.dbHands === "right" ? [s.hands[0]] : s.hands;
      hands.forEach((h, i) => {
        const d = dbs[i];
        if (!d) return;
        d.position.set(h[0], h[1], h[2]);
        // neutral grip: handle across the forearm, in the plane the arm moves in
        const hi = move.dbHands === "left" ? 1 : i;
        const fa: V = [h[0] - s.elbows[hi][0], h[1] - s.elbows[hi][1], h[2] - s.elbows[hi][2]];
        const nx: V = [fa[1] * s.right[2] - fa[2] * s.right[1], fa[2] * s.right[0] - fa[0] * s.right[2], fa[0] * s.right[1] - fa[1] * s.right[0]];
        const axis = move.db === "lat" ? s.right : move.db === "neutral" ? nx : move.db === "fore" ? s.fwd : ([0, 1, 0] as V);
        d.quaternion.setFromUnitVectors(Y, new T.Vector3(...axis).normalize());
      });
    }
    // Racked: the bell lies on the outside of an upright forearm. With the
    // forearm hanging (the start of a clean) it hangs straight on from the hand.
    const rackDir = (h: V, el: V, sx: number): V => {
      const f: V = [h[0] - el[0], h[1] - el[1], h[2] - el[2]];
      const l = Math.hypot(f[0], f[1], f[2]) || 1;
      const w = Math.max(0, Math.min(1, (f[1] / l + 0.3) / 1.0));
      return [(f[0] / l) * (1 - w) + 0.75 * sx * w, (f[1] / l) * (1 - w) - 0.6 * w, (f[2] / l) * (1 - w) - 0.15 * w];
    };
    bells.forEach((bl, n) => {
      const ke = move.kettle!;
      const h: V = ke.in === "both" ? ([0, 1, 2].map((x) => (s.hands[0][x] + s.hands[1][x]) / 2) as V) : s.hands[n];
      const sx = n === 0 ? 1 : -1;
      const el: V = ke.in === "both" ? ([0, 1, 2].map((x) => (s.elbows[0][x] + s.elbows[1][x]) / 2) as V) : s.elbows[n];
      const raw: V =
        ke.hang === "arm" ? [h[0] - el[0], h[1] - el[1], h[2] - el[2]] : ke.hang === "down" ? [0, -1, 0] : ke.hang === "up" ? [0, 1, 0] : rackDir(h, el, sx);
      const rl = Math.hypot(raw[0], raw[1], raw[2]) || 1;
      const d: V = [raw[0] / rl, raw[1] / rl, raw[2] / rl];
      const c: V = [h[0] + d[0] * 0.13, h[1] + d[1] * 0.13, h[2] + d[2] * 0.13];
      bl.bell.position.set(c[0], c[1], c[2]);
      bl.bell.scale.setScalar(0.085);
      bl.horns.forEach((ho, i) => {
        const w = i === 0 ? 0.045 : -0.045;
        const side = Math.abs(d[0]) > 0.6 ? ([0, 0, 1] as V) : s.rightTop;
        between(ho, [h[0] + side[0] * w, h[1] + side[1] * w, h[2] + side[2] * w], [c[0] + side[0] * w, c[1] + side[1] * w, c[2] + side[2] * w], 0.012);
      });
    });
    for (const c of cables) {
      const k = c.k;
      const targets: V[] =
        k.to === "hands"
          ? [s.hands[0], s.hands[1]]
          : k.to === "right"
            ? [s.hands[0]]
            : k.to === "left"
              ? [s.hands[1]]
              : [[(s.hands[0][0] + s.hands[1][0]) / 2, (s.hands[0][1] + s.hands[1][1]) / 2, (s.hands[0][2] + s.hands[1][2]) / 2]];
      c.lines.forEach((ln, i) => {
        ln.visible = i < targets.length;
        if (i >= targets.length) return;
        if (!rope.length) {
          between(ln, k.from, targets[i], k.rod ? 0.018 : 0.007);
          return;
        }
        // Rope: the clip hangs on the cable line, one rope end runs to each hand.
        const mid = targets[i];
        const half = Math.hypot(s.hands[0][0] - mid[0], s.hands[0][1] - mid[1], s.hands[0][2] - mid[2]);
        const back = Math.sqrt(Math.max(0.01, 0.36 * 0.36 - half * half));
        const d: V = [k.from[0] - mid[0], k.from[1] - mid[1], k.from[2] - mid[2]];
        const L = Math.hypot(d[0], d[1], d[2]) || 1;
        const clip: V = [mid[0] + (d[0] / L) * back, mid[1] + (d[1] / L) * back, mid[2] + (d[2] / L) * back];
        between(ln, k.from, clip, 0.007);
        between(rope[0], clip, s.hands[0], 0.014);
        between(rope[1], clip, s.hands[1], 0.014);
      });
    }
    for (const g of grips) {
      const h = s.hands[g.i];
      const ax: V = g.k.axis === "up" ? [0, 1, 0] : s.right;
      between(g.bar, [h[0] - ax[0] * 0.09, h[1] - ax[1] * 0.09, h[2] - ax[2] * 0.09], [h[0] + ax[0] * 0.09, h[1] + ax[1] * 0.09, h[2] + ax[2] * 0.09], 0.018);
      if (g.lever && g.k.pivot) {
        const sx = g.i === 0 ? 1 : -1;
        between(g.lever, [h[0] + sx * 0.09, h[1], h[2]], [g.k.pivot[0] * sx, g.k.pivot[1], g.k.pivot[2]], 0.02);
      }
    }
    for (const f of followers) {
      const of = f.k.of;
      const pts: V[] =
        of === "feet" || of === "ankles"
          ? [s.ankles[0], s.ankles[1]]
          : of === "knees"
            ? [s.knees[0], s.knees[1]]
            : of === "hands"
              ? [s.hands[0], s.hands[1]]
              : [s.hip, s.hip];
      const o: V = f.k.offset ? [...f.k.offset] : [0, 0, 0];
      if (f.k.heel) for (const a of [0, 1, 2]) o[a] -= s.toes[0][a] * f.k.heel;
      f.m.position.set((pts[0][0] + pts[1][0]) / 2 + o[0], (pts[0][1] + pts[1][1]) / 2 + o[1], (pts[0][2] + pts[1][2]) / 2 + o[2]);
    }
    for (const b of bars) {
      const a = s.hands[0];
      const c = s.hands[1];
      if (b.k.k === "vbar") {
        between(b.m, a, c, 0.018);
        continue;
      }
      const want = b.k.len ?? 1.2;
      const d: V = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const L = Math.hypot(d[0], d[1], d[2]) || 1;
      const ext = (want - L) / 2;
      const u: V = [d[0] / L, d[1] / L, d[2] / L];
      between(b.m, [a[0] - u[0] * ext, a[1] - u[1] * ext, a[2] - u[2] * ext], [c[0] + u[0] * ext, c[1] + u[1] * ext, c[2] + u[2] * ext], 0.016);
      b.plates.forEach((pl, i) => {
        const o = i === 0 ? a : c;
        const sg = i === 0 ? -1 : 1;
        const e = ext - 0.09;
        const p = (x: number): V => [o[0] + sg * u[0] * x, o[1] + sg * u[1] * x, o[2] + sg * u[2] * x];
        between(pl, p(e - 0.025), p(e + 0.025), (b.k.k === "bar" && b.k.plates) || 0.2);
      });
    }
  };

  const dispose = () => {
    geos.forEach((x) => x.dispose());
    mats.forEach((x) => x.dispose());
    sun.shadow.map?.dispose();
    renderer.dispose();
    renderer.forceContextLoss(); // free the GPU context now (phones allow only a few)
  };
  return { scene, camera, renderer, pose, dispose };
}

