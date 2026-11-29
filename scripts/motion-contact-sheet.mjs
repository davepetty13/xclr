// Visual QA for the exercise demos (not shipped): renders every motion in
// lib/motion/library.ts at its key poses (plus one in-between) into PNG
// contact sheets, and prints joint/floor problems found by bendProblems().
//
//   node scripts/motion-contact-sheet.mjs <out-dir> [filter]
//
// Transpiles lib/motion/*.ts with the project's TypeScript (no bundler) and
// screenshots a plain HTML page with Playwright's preinstalled Chromium.

import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = process.argv[2] || join(tmpdir(), "motion-sheets");
const filter = process.argv[3] ? new RegExp(process.argv[3], "i") : null;
mkdirSync(outDir, { recursive: true });

// 1. transpile lib/motion → CommonJS in a temp folder
const ts = require(join(root, "node_modules/typescript"));
const build = join(outDir, ".build");
mkdirSync(build, { recursive: true });
for (const f of readdirSync(join(root, "lib/motion")).filter((f) => f.endsWith(".ts"))) {
  const src = readFileSync(join(root, "lib/motion", f), "utf8");
  const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 } }).outputText;
  writeFileSync(join(build, f.replace(/\.ts$/, ".js")), js);
}
const rig = require(join(build, "rig.js"));
const { MOTIONS } = require(join(build, "library.js"));

// 2. tokens from globals.css
const css = readFileSync(join(root, "app/globals.css"), "utf8");
const rootBlock = (css.match(/:root\s*\{([\s\S]*?)\n\}/) || [])[1] || "";
const tokens = rootBlock.replace(/\/\*[\s\S]*?\*\//g, "");

// 3. frames: each key pose + halfway between key 0 and key 1
let problems = 0;
const cells = [];
for (const def of MOTIONS) {
  if (filter && !filter.test(def.key) && !filter.test(def.name)) continue;
  const kt = rig.keyTimes(def);
  const times = [kt[0]];
  if (kt.length > 1) times.push(rig.stillTime(def));
  for (let i = 1; i < kt.length; i++) times.push(kt[i]);
  if (times.length < 3) times.push((kt[0] + 0.5) % 1);
  const frames = times.slice(0, 6).map((t) => rig.svgDocument(def, t));
  const issues = rig.bendProblems(def);
  if (issues.length) {
    problems++;
    console.log(`! ${def.key}: ${issues.join("; ")}`);
  }
  cells.push(`<div class="cell${issues.length ? " bad" : ""}"><div class="lab"><b>${def.name}</b> <span>${def.key} · ${def.view || "side"} · ${def.equipment.join(", ")}</span>${issues.length ? `<em>${issues.join("; ")}</em>` : ""}</div><div class="frames">${frames.map((f) => `<div class="fr">${f}</div>`).join("")}</div></div>`);
}

const PER = 16;
const { chromium } = require("playwright");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const sheets = Math.ceil(cells.length / PER);
for (let s = 0; s < sheets; s++) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  :root{${tokens}}
  body{margin:0;padding:16px;background:var(--paper);font:13px system-ui,sans-serif;color:var(--ink)}
  .grid{display:grid;grid-template-columns:repeat(2,1fr);gap:12px}
  .cell{background:var(--card);border-radius:14px;padding:8px}
  .cell.bad{outline:3px solid var(--ember)}
  .lab span{color:var(--muted);font-size:11px} .lab em{display:block;color:var(--ember-text);font-size:11px}
  .frames{display:flex;gap:6px;margin-top:6px}
  .fr{flex:1;aspect-ratio:5/4;background:radial-gradient(70% 70% at 50% 35%,var(--card) 0,var(--figure-stage) 100%);border-radius:10px;overflow:hidden}
  .fr svg{width:100%;height:100%;display:block}
  </style></head><body><div class="grid">${cells.slice(s * PER, (s + 1) * PER).join("")}</div></body></html>`;
  await page.setContent(html);
  const file = join(outDir, `motion-sheet-${String(s + 1).padStart(2, "0")}.png`);
  await page.screenshot({ path: file, fullPage: true });
  console.log("wrote", file);
}
await browser.close();
console.log(`${cells.length} motions, ${problems} with problems`);
