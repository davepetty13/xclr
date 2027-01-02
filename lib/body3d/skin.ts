// The look of the 3D body: almost black, its edges lit green to gold to orange,
// and a soft light inside the muscles that matter. Shared by the muscle map and
// the exercise demos. Credit and licence: see scene.ts.
import type { Part } from "@/lib/muscle-parts";

export type Three = typeof import("three");
// Part numbers inside the files; 0 is none. Inner thighs: no exercise in the
// library reports them, so they stay dark.
export const FILE_PARTS: (Part | null)[] = ["Shoulders", "Chest", "Back", "Biceps", "Triceps", "Core", "Glutes", "Quads", null, "Hamstrings", "Calves"];

// `skin`: the body moves with its bones.
export const vert = (skin: boolean) => `
#include <common>
${skin ? "#include <skinning_pars_vertex>" : ""}
attribute float cav; attribute vec3 soft; attribute vec2 heat;
varying vec3 vN, vS, vV, vB; varying float vCav; varying vec2 vHeat;
void main(){ vCav = cav; vHeat = heat; vB = position;
  vec3 objectNormal = normal, s2 = soft, transformed = position;
  ${skin ? `#include <skinbase_vertex>
  #include <skinnormal_vertex>
  s2 = (bindMatrixInverse * (skinMatrix * (bindMatrix * vec4(soft, 0.)))).xyz;
  #include <skinning_vertex>` : ""}
  vN = normalize(normalMatrix * objectNormal); vS = normalize(normalMatrix * s2);
  vec4 mv = modelViewMatrix * vec4(transformed, 1.); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
// `skin`: where a joint stretches the skin, its stored direction can be wrong, which
// showed as pale patches. There, use the direction of the surface as drawn.
export const frag = (skin: boolean) => `
varying vec3 vN, vS, vV, vB; varying float vCav; varying vec2 vHeat;
// Light inside the body: brightest in the middle of the muscle, gone before its edge.
vec3 ember(float i){ return mix(mix(vec3(.22, .018, .002), vec3(.86, .13, .018), smoothstep(0., .5, i)), vec3(1., .44, .085), smoothstep(.42, 1., i) * .85); }
vec3 edge(float t){ vec3 g = vec3(.20, .78, .47), y = vec3(.91, .72, .30), o = vec3(.95, .45, .26); return t < .5 ? mix(o, y, smoothstep(.05, .5, t)) : mix(y, g, smoothstep(.5, .8, t)); }
void main(){
  vec3 V = normalize(vV), S = normalize(vS), N = normalize(mix(normalize(vN), S, .45));
  ${skin ? `vec3 G = normalize(cross(dFdx(vV), dFdy(vV))); G *= sign(dot(G, V));
  float bad = smoothstep(.75, .25, dot(N, G)); N = normalize(mix(N, G, bad)); S = normalize(mix(S, G, smoothstep(.6, .1, dot(S, G))));` : ""}
  float nv = clamp(dot(N, V), 0., 1.), crease = mix(.42, 1., smoothstep(-.24, .18, vCav));
  vec3 K = normalize(vec3(.45, .85, .6)); float spec = pow(clamp(dot(N, normalize(K + V)), 0., 1.), 42.);
  float sk = clamp(dot(S, K) * .5 + .5, 0., 1.), sf = clamp(dot(S, V), 0., 1.);
  float sum = clamp(vHeat.x + vHeat.y, 0., 1.), day = vHeat.x / max(.001, vHeat.x + vHeat.y);
  float i = pow(smoothstep(.03, .97, sum), 1.6) * mix(.46, 1., day);
  float core = i * mix(.34, 1.02, sf * sf) * mix(.74, 1.08, sk) * mix(.84, 1.04, crease);
  vec3 lit = (ember(core) * mix(.50, 1.08, core) + vec3(1., .55, .22) * pow(sf, 6.) * i * i * .07) * smoothstep(0., .5, i);
  lit *= mix(mix(.34, .92, smoothstep(.42, 1., crease)), 1., day); // earlier days: deeper, with the muscle lines still showing
  vec3 a = edge(clamp(vB.y / 1.75, 0., 1.) + .07 * sin(vB.y * 3.));
  vec3 c = a * (pow(1. - nv, 3.2) * ${skin ? "mix(1.05, .25, bad)" : "1.05"} + .004) + a * (1. - crease) * .035 + vec3(spec * .07);
  c = c * (1. - smoothstep(.10, .80, i) * .94) + lit;
  c = c / (1. + max(0., max(c.r, max(c.g, c.b)) - .82) * .7); gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`;

// How strongly each point of the skin glows: today (bright) and earlier (deeper).
export function paintHeat(out: Uint8Array, part: Uint8Array, share: Uint8Array, hot: Part[], warm: Part[]) {
  const H = [0, ...FILE_PARTS.map((p) => (p && hot.includes(p) ? 1 : 0))];
  const W = [0, ...FILE_PARTS.map((p) => (p && warm.includes(p) ? 1 : 0))];
  for (let i = 0; i < out.length / 2; i++) {
    for (const [o, on] of [[0, H], [1, W]] as const) {
      let all = 0;
      let top = 0;
      for (let k = 0; k < 3; k++) {
        const v = on[part[i * 3 + k]] * share[i * 3 + k];
        all += v;
        top = Math.max(top, v);
      }
      out[i * 2 + o] = Math.min(255, all * 0.35 + top * 0.65);
    }
  }
}

// One download per file per visit (the browser also keeps it: the version is in the name).
const files = new Map<string, Promise<ArrayBuffer>>();
export function bodyFile(path: string): Promise<ArrayBuffer> {
  let p = files.get(path);
  if (!p) {
    p = fetch(`/body/${path}.bin`, typeof AbortSignal.timeout === "function" ? { signal: AbortSignal.timeout(60000) } : undefined).then(async (r) => {
      if (!r.ok) throw new Error(`body ${r.status}`);
      const raw = await r.arrayBuffer();
      if (new Uint8Array(raw)[0] !== 31) return raw; // already unpacked on the way
      return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    });
    p.catch(() => files.delete(path)); // a failed download can be tried again
    files.set(path, p);
  }
  return p;
}

// Reads a body file: where the points are, and the parts that follow.
export function readBody(T: Three, buf: ArrayBuffer) {
  const n = new DataView(buf).getUint32(0, true);
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as { v: number; t: number; lo: number[]; hi: number[]; bones?: (string | number)[][] };
  let o = 4 + n;
  const q = new Uint16Array(buf, o, h.v * 3);
  const pos = new Float32Array(h.v * 3);
  for (let i = 0; i < pos.length; i++) pos[i] = h.lo[i % 3] + (q[i] / 65535) * (h.hi[i % 3] - h.lo[i % 3]);
  o += Math.ceil((h.v * 6) / 4) * 4;
  const tri = new Uint16Array(buf, o, h.t * 3);
  o += h.t * 6;
  const u8 = (size: number) => {
    const a = new Uint8Array(buf, o, h.v * size);
    o += h.v * size;
    return a;
  };
  const i8 = (size: number) => {
    const a = u8(size);
    return new T.BufferAttribute(new Int8Array(a.buffer, a.byteOffset, a.length), size, true);
  };
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(pos, 3));
  g.setAttribute("normal", i8(3));
  g.setAttribute("soft", i8(3));
  g.setAttribute("cav", i8(1));
  const at = new T.BufferAttribute(new Uint8Array(h.v * 2), 2, true);
  g.setAttribute("heat", at);
  g.setIndex(new T.BufferAttribute(tri, 1));
  const part = u8(3);
  const share = u8(3);
  if (h.bones) {
    g.setAttribute("skinIndex", new T.BufferAttribute(u8(4), 4));
    g.setAttribute("skinWeight", new T.BufferAttribute(u8(4), 4, true));
  }
  return { geometry: g, at, part, share, bones: h.bones ?? [] };
}
