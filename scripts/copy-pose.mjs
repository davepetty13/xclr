// Puts the rep counter's tracker files where the app can serve them (runs
// before dev and build). Served by Xclr itself, so no other company is called.
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
const from = "node_modules/@mediapipe/tasks-vision";
const { version } = JSON.parse(readFileSync(`${from}/package.json`, "utf8"));
if (version !== "0.10.35") throw new Error(`Rep counter: tasks-vision is ${version}, expected 0.10.35. Newer versions send usage data to Google; see public/pose/NOTICE.txt.`);
const to = `public/pose/wasm-${version}`;
mkdirSync(to, { recursive: true });
for (const f of ["vision_wasm_internal.js", "vision_wasm_internal.wasm", "vision_wasm_nosimd_internal.js", "vision_wasm_nosimd_internal.wasm"]) copyFileSync(`${from}/wasm/${f}`, `${to}/${f}`);
