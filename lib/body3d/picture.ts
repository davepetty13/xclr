// Two stills of the 3D body (front and back) for the share card, drawn once on
// the phone. Same body, light and muscle parts as the muscle map. Credit and
// licence: see scene.ts.
import type { Figure } from "@/lib/figure";
import type { Part } from "@/lib/muscle-parts";
import { bodyFile, frag, paintHeat, readBody, vert } from "@/lib/body3d/skin";

export type BodyPicture = { front: HTMLCanvasElement; back: HTMLCanvasElement };
// Shape of one still, width over height (arms a little out).
export const PICTURE_SHAPE = 0.6;
const TALL = 840; // about four times the size on the card, so it shrinks smoothly

async function draw(figure: Figure, parts: Part[]): Promise<BodyPicture> {
  const [T, buf] = await Promise.all([import("three"), bodyFile(`${figure}-v1`)]);
  const wide = Math.round(TALL * PICTURE_SHAPE);
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  const { geometry, at, part, share } = readBody(T, buf);
  const mat = new T.ShaderMaterial({ vertexShader: vert(false), fragmentShader: frag(false) });
  try {
    renderer.setPixelRatio(1);
    renderer.setSize(wide, TALL, false);
    renderer.setClearColor(0, 0);
    paintHeat(at.array as Uint8Array, part, share, parts, []);
    at.needsUpdate = true;
    const scene = new T.Scene();
    scene.add(new T.Mesh(geometry, mat));
    const cam = new T.PerspectiveCamera(30, PICTURE_SHAPE, 0.1, 30);
    const woman = figure === "woman";
    const y = woman ? 0.79 : 0.85;
    const d = (woman ? 1.72 : 1.84) / 2 / Math.tan(Math.PI / 12);
    const still = (side: 1 | -1) => {
      cam.position.set(0, y + 0.05 * d, 0.02 + side * d);
      cam.lookAt(0, y, 0.02);
      renderer.render(scene, cam);
      const c = document.createElement("canvas");
      c.width = wide;
      c.height = TALL;
      const q = c.getContext("2d");
      if (!q) throw new Error("no canvas");
      q.drawImage(renderer.domElement, 0, 0); // straight after drawing, while the picture is still there
      return c;
    };
    return { front: still(1), back: still(-1) };
  } finally {
    geometry.dispose();
    mat.dispose();
    renderer.dispose();
    renderer.forceContextLoss(); // free the GPU context now (phones allow only a few)
  }
}

// Null when it can't be drawn (weak signal, no 3D): the card uses its plain
// figure. Gives up after 10 seconds so the Share button never hangs; the
// download carries on for next time.
export async function bodyPicture(figure: Figure, parts: Part[]): Promise<BodyPicture | null> {
  if (typeof DecompressionStream !== "function") return null;
  let timer = 0;
  const late = new Promise<null>((done) => {
    timer = window.setTimeout(() => done(null), 10_000);
  });
  try {
    return await Promise.race([draw(figure, parts), late]);
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}
