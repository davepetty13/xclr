// three.js scene for the 3D exercise figure: builds the figure, the kit and the
// weights once, then `pose()` moves them to a solved pose each frame. Kept free
// of React so it can also render test sheets.

import type * as THREE_NS from "three";
import { musclePoints, type Move3D, type Solved, type V } from "@/lib/motion3d/solve";

type Three = typeof THREE_NS;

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

export function buildRig(T: Three, canvas: HTMLCanvasElement, move: Move3D): Rig {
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
  const kitL = m(new T.MeshStandardMaterial({ color: cssColor("--figure-kit", "#d3d4cd"), roughness: 0.85 }));
  const kitD = m(new T.MeshStandardMaterial({ color: cssColor("--figure-kit-dark", "#9fa59d"), roughness: 0.8 }));
  const pad = m(new T.MeshStandardMaterial({ color: cssColor("--figure-far", "#7d8a81"), roughness: 0.9 }));
  const prop = m(new T.MeshStandardMaterial({ color: cssColor("--figure-prop", "#e0603a"), roughness: 0.5 }));
  const steel = m(new T.MeshStandardMaterial({ color: 0x6b716d, roughness: 0.35, metalness: 0.6 }));
  const wall = m(new T.MeshStandardMaterial({ color: cssColor("--figure-kit", "#d3d4cd"), roughness: 0.9, transparent: true, opacity: 0.28, depthWrite: false }));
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
  const torso = mesh(unitSph, body);
  const pelvis = mesh(unitSph, body);
  const neck = mesh(unitCyl, body);
  const head = mesh(unitSph, body);
  const segs = Array.from({ length: 8 }, () => mesh(unitCyl, limb));
  const joints = Array.from({ length: 12 }, () => mesh(unitSph, limb));
  const feet = [mesh(unitBox, body), mesh(unitBox, body)];
  const glows = Array.from({ length: 12 }, () => mesh(unitSph, glow, false));
  glows.forEach((x) => (x.renderOrder = 2));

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
      const t = mesh(unitBox, kitD);
      const h = Math.max(2.1, k.from[1] + 0.15);
      t.scale.set(0.16, h, 0.16);
      // the column stands just behind the pulley (away from the figure)
      const away = Math.hypot(k.from[0], k.from[2]) || 1;
      t.position.set(k.from[0] + (k.from[0] / away) * 0.1, h / 2, k.from[2] + (k.from[2] / away) * 0.1);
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
  const bars = (move.kit ?? []).filter((k) => k.k === "bar" || k.k === "rope").map((k) => ({ k, m: mesh(unitCyl, k.k === "rope" ? kitD : steel) }));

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

  const pose = (s: Solved) => {
    // torso: an ellipsoid from hips to chest, wider at the shoulders
    const mid: V = [(s.hip[0] + s.chest[0]) / 2, (s.hip[1] + s.chest[1]) / 2, (s.hip[2] + s.chest[2]) / 2];
    const spine = Math.hypot(s.chest[0] - s.hip[0], s.chest[1] - s.hip[1], s.chest[2] - s.hip[2]);
    torso.position.set(mid[0] + s.up[0] * 0.03, mid[1] + s.up[1] * 0.03, mid[2] + s.up[2] * 0.03);
    basis(torso, s);
    torso.scale.set(0.19, spine * 0.62, 0.12);
    pelvis.position.set(s.hip[0], s.hip[1], s.hip[2]);
    basis(pelvis, s);
    pelvis.scale.set(0.16, 0.11, 0.115);
    between(neck, s.chest, s.neck, 0.045);
    head.position.set(s.head[0], s.head[1], s.head[2]);
    basis(head, s);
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
      f.position.set(a[0] + toe[0] * 0.07, a[1] + toe[1] * 0.07 - 0.035, a[2] + toe[2] * 0.07);
      f.scale.set(0.085, 0.05, 0.2);
      f.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(...toe));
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
    // weights
    if (move.kb && dbs[0]) {
      const h: V = [(s.hands[0][0] + s.hands[1][0]) / 2, (s.hands[0][1] + s.hands[1][1]) / 2, (s.hands[0][2] + s.hands[1][2]) / 2];
      dbs[0].position.set(h[0] + s.fwd[0] * 0.05, h[1] + s.fwd[1] * 0.05, h[2] + s.fwd[2] * 0.05);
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
        const axis = move.db === "lat" ? s.right : move.db === "neutral" ? nx : ([0, 1, 0] as V);
        d.quaternion.setFromUnitVectors(Y, new T.Vector3(...axis).normalize());
      });
    }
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
        if (i < targets.length) between(ln, k.from, targets[i], 0.007);
      });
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
      const o = f.k.offset ?? [0, 0, 0];
      f.m.position.set((pts[0][0] + pts[1][0]) / 2 + o[0], (pts[0][1] + pts[1][1]) / 2 + o[1], (pts[0][2] + pts[1][2]) / 2 + o[2]);
    }
    for (const b of bars) {
      const a = s.hands[0];
      const c = s.hands[1];
      if (b.k.k === "rope") {
        between(b.m, a, c, 0.022);
        continue;
      }
      const want = b.k.len ?? 1.2;
      const d: V = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const L = Math.hypot(d[0], d[1], d[2]) || 1;
      const ext = (want - L) / 2;
      const u: V = [d[0] / L, d[1] / L, d[2] / L];
      between(b.m, [a[0] - u[0] * ext, a[1] - u[1] * ext, a[2] - u[2] * ext], [c[0] + u[0] * ext, c[1] + u[1] * ext, c[2] + u[2] * ext], 0.016);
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

