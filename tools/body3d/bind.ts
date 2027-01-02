// The pose the skins were sculpted in, as bones: [name, parent, x, y, z, qx, qy, qz, qw].
import { readFileSync } from "node:fs";
import { Rig } from "./rig";
const skel = JSON.parse(readFileSync(new URL("./skel.json", import.meta.url), "utf8"));
const fingers = Object.fromEntries(["r", "l"].flatMap((s) => [["index", 9], ["middle", 1], ["ring", -8], ["little", -17]].map(([f, a]) => [`${f}_01_${s}`, { abduction: a as number }])));
const BIND: any = { upper_arm_r: { abduction: 30 }, upper_arm_l: { abduction: 30 }, thigh_r: { abduction: 9 }, thigh_l: { abduction: 9 }, ...fingers };
const r5 = (x: number) => +x.toFixed(5);
console.log(JSON.stringify(Object.fromEntries(["m", "f"].map((w) => { const g = new Rig(skel[w]), q = g.solve(BIND); return [w, g.joints.map((j: any, i: number) => [j.name, j.parent, ...j.offset.toArray().map(r5), ...q[i].toArray().map(r5)])]; }))));
