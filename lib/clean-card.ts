// The clean share card (v4.1): a title, a small body with the muscles trained
// (or the day's rings), and one short line per exercise. Made to sit on a photo
// without hiding it; also draws on the dark and paper backgrounds. Same rules
// as lib/share-cards.ts: drawn on the phone, only real numbers, no upload.
import { PICTURE_SHAPE, type BodyPicture } from "@/lib/body3d/picture";
import type { Part } from "@/lib/muscle-parts";
import { CARD_H, CARD_W, CLEAN_DARK, CLEAN_PAPER, CLEAN_SHADE, MARK_EMBER, MARK_GREEN, MARK_SQUARE, type CleanTheme } from "@/lib/share-card-theme";

export type CleanLayout = "list" | "big" | "small";
export type CleanPos = "top" | "bottom";
export type CleanCard = {
  title: string;
  sub: string; // "7 exercises · 23 sets"
  date: string; // "Dec 26"
  big: { value: string; label: string } | null;
  rows: { lead: string; text: string; value: string | null }[]; // "4×" + name + best set, or "Protein" + "96 g"
  kind: "workout" | "day";
  muscles: Part[];
  rings: { pct: number; color: "green" | "amber" | "ember" }[];
};
export type CleanOptions = {
  layout: CleanLayout;
  pos: CleanPos;
  gym: string | null;
  numbers: boolean;
  photo: boolean;
  paper: boolean;
  fonts: { display: string; sans: string };
  body: BodyPicture | null; // the 3D body; null = the plain figure
};

type Ctx = CanvasRenderingContext2D;
const X = 100;
const R = CARD_W - 92;
const ROW = 56;
const HEAD = 164;
const MAX_ROWS = 14;
// Instagram's own bars cover about 250 px at the top and 300 at the bottom.
const SAFE_TOP = 232;
const SAFE_BOTTOM = 300;

function cut(c: Ctx, s: string, w: number): string {
  if (c.measureText(s).width <= w) return s;
  const chars = Array.from(s);
  while (chars.length > 1 && c.measureText(`${chars.join("").trimEnd()}…`).width > w) chars.pop();
  return `${chars.join("").trimEnd()}…`;
}

function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
  c.fill();
}

// The mark on the app's own black, green and ember strokes.
function mark(c: Ctx, x: number, y: number, s: number) {
  const k = s / 64;
  c.fillStyle = MARK_SQUARE;
  rr(c, x, y, s, s, 15 * k);
  c.save();
  c.shadowColor = "transparent";
  c.lineCap = "round";
  c.lineWidth = 9 * k;
  for (const [x1, x2, col] of [
    [19, 45, MARK_GREEN],
    [45, 19, MARK_EMBER],
  ] as const) {
    c.strokeStyle = col;
    c.beginPath();
    c.moveTo(x + x1 * k, y + 18 * k);
    c.lineTo(x + x2 * k, y + 46 * k);
    c.stroke();
  }
  c.restore();
}

// Backup for the 3D body: one small figure from simple shapes, 100 × 196 units.
type Pt = [number, number] | [number, number, number, number];
function body(c: Ctx, x: number, y: number, h: number, back: boolean, on: Set<Part>, t: CleanTheme) {
  const k = h / 196;
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  const col = (n: Part | "") => (c.fillStyle = n && on.has(n) ? t.hot : t.body);
  const oval = (n: Part | "", dx: number, cy: number, rx: number, ry: number, a = 0) => {
    col(n);
    for (const m of [1, -1]) {
      c.beginPath();
      c.ellipse(50 + m * dx, cy, rx, ry, -m * a, 0, Math.PI * 2);
      c.fill();
    }
  };
  const shape = (n: Part | "", pts: Pt[]) => {
    col(n);
    for (const m of [1, -1]) {
      c.beginPath();
      pts.forEach((q, i) => {
        if (i === 0) c.moveTo(50 + m * q[0], q[1]);
        else if (q.length === 2) c.lineTo(50 + m * q[0], q[1]);
        else c.quadraticCurveTo(50 + m * q[0], q[1], 50 + m * q[2], q[3]);
      });
      c.closePath();
      c.fill();
    }
  };
  col("");
  c.beginPath();
  c.ellipse(50, 13, 8.5, 10.5, 0, 0, Math.PI * 2);
  c.fill();
  oval("Shoulders", 24.5, 42, 8.6, 9.4, 0.3);
  oval(back ? "Triceps" : "Biceps", 28.5, 62, 5.6, 11.5, 0.16);
  oval("", 32.5, 86, 4.6, 12.5, 0.12);
  if (back) {
    shape("Back", [[1, 25], [6, 26], [16, 34], [12, 44], [1, 60]]);
    shape("Back", [[14, 46], [21, 46], [23, 58, 16, 76], [1, 86], [1, 63]]);
    shape("", [[1, 89], [15, 80], [17, 92], [1, 96]]);
    oval("Glutes", 9.5, 104, 9, 9.5);
    oval("Hamstrings", 11, 133, 8.2, 19, 0.04);
  } else {
    shape("", [[1, 25], [5, 26], [15, 33], [1, 35]]);
    shape("Chest", [[1, 38], [15, 36], [20, 40, 19, 51], [10, 60, 1, 55]]);
    col("Core");
    for (const row of [60, 70, 80]) for (const cx of [40.6, 51]) rr(c, cx, row, 8.4, 8.4, 2.4);
    shape("Core", [[11.5, 62], [19, 56], [19, 74, 16, 90], [11.5, 88]]);
    shape("", [[1, 92], [16, 93], [17, 102], [1, 108]]);
    oval("Quads", 10.5, 128, 8.8, 23, 0.05);
  }
  oval(back ? "Calves" : "", 12, 171, 6, 17, 0.02);
  c.restore();
}

function rings(c: Ctx, cx: number, cy: number, list: CleanCard["rings"], t: CleanTheme) {
  c.lineWidth = 14;
  c.lineCap = "round";
  list.forEach((r, i) => {
    const rad = 66 - i * 20;
    c.strokeStyle = t.track;
    c.beginPath();
    c.arc(cx, cy, rad, 0, Math.PI * 2);
    c.stroke();
    const p = Math.min(1, Math.max(0, r.pct));
    if (p <= 0) return;
    c.strokeStyle = r.color === "green" ? t.green : r.color === "amber" ? t.amber : t.hot;
    c.beginPath();
    c.arc(cx, cy, rad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
    c.stroke();
  });
}

// How bright the picture is behind a box, 0–1.
function brightness(c: Ctx, x: number, y: number, w: number, h: number): number {
  try {
    const small = document.createElement("canvas");
    small.width = small.height = 24;
    const q = small.getContext("2d");
    if (!q) return 0.6;
    q.drawImage(c.canvas, x, y, w, h, 0, 0, 24, 24);
    const px = q.getImageData(0, 0, 24, 24).data;
    let sum = 0;
    for (let i = 0; i < px.length; i += 4) sum += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
    return sum / (576 * 255);
  } catch {
    return 0.6; // can't read it: shade as if it were bright
  }
}

// Expects the background already painted. Works in the card's own pixels.
export function drawClean(c: Ctx, d: CleanCard, o: CleanOptions) {
  const t = o.paper ? CLEAN_PAPER : CLEAN_DARK;
  const F = o.fonts.display;
  const T = o.fonts.sans;
  const small = o.layout === "small";
  const big = o.layout === "big" && d.big != null;
  const all = small ? [] : d.rows;
  const shown = all.length > MAX_ROWS ? all.slice(0, MAX_ROWS - 1) : all;
  const extra = all.length - shown.length;
  const lines = shown.length + (extra ? 1 : 0);
  const height = HEAD + (lines ? 34 + lines * ROW : 0) + 46 + 60;
  let y = o.pos === "top" ? SAFE_TOP : CARD_H - SAFE_BOTTOM - height;

  c.save();
  if (o.photo) {
    // Darken only as much as this photo needs, and only behind the words.
    const a = Math.min(0.5, Math.max(0, (brightness(c, X, y, R - X, height) - 0.18) * 0.95));
    const g = c.createLinearGradient(0, y - 190, 0, y + height + 190);
    g.addColorStop(0, CLEAN_SHADE(0));
    g.addColorStop(0.2, CLEAN_SHADE(a));
    g.addColorStop(0.8, CLEAN_SHADE(a));
    g.addColorStop(1, CLEAN_SHADE(0));
    c.fillStyle = g;
    c.fillRect(0, y - 190, CARD_W, height + 380);
    c.shadowColor = t.shadow;
    c.shadowBlur = 10;
    c.shadowOffsetY = 2;
  }
  c.textBaseline = "alphabetic";
  c.textAlign = "left";

  // Head: a picture or the big number, then title + one line.
  let tx = X;
  if (big && d.big) {
    c.fillStyle = t.text;
    c.font = `700 176px ${F}`;
    c.fillText(d.big.value, X - 8, y + 146);
    tx = X + c.measureText(d.big.value).width + 26;
  } else if (d.kind === "workout") {
    // Nothing recognised → no figure, rather than a body with nothing lit.
    if (d.muscles.length && o.body) {
      const h = 224; // taller than the words beside it, so the muscles can be read
      const w = h * PICTURE_SHAPE;
      c.imageSmoothingQuality = "high";
      const both = () => {
        c.drawImage(o.body!.front, X - 30, y - 36, w, h);
        c.drawImage(o.body!.back, X - 30 + w * 0.94, y - 36, w, h);
      };
      both();
      if (!o.paper) {
        // A second pass of light only: the glowing edge has to read at this size.
        c.save();
        c.shadowColor = "transparent";
        c.globalCompositeOperation = "lighter";
        c.globalAlpha = 0.2;
        both();
        c.restore();
      }
      tx = X + 246;
    } else if (d.muscles.length) {
      const on = new Set(d.muscles);
      body(c, X - 14, y, HEAD, false, on, t);
      body(c, X + 68, y, HEAD, true, on, t);
      tx = X + 178;
    }
  } else if (d.rings.length) {
    rings(c, X + 74, y + 82, d.rings, t);
    tx = X + 178;
  }
  c.fillStyle = t.text;
  let size = 56;
  c.font = `700 ${size}px ${F}`;
  while (size > 38 && c.measureText(d.title).width > R - tx) c.font = `700 ${--size}px ${F}`;
  c.fillText(cut(c, d.title, R - tx), tx, y + 76);
  c.font = `500 38px ${T}`;
  const sub = big && d.big ? [d.big.label, o.gym].filter(Boolean).join(" · ") : small ? [o.gym, d.sub].filter(Boolean).join(" · ") : o.gym || (d.kind === "day" ? d.date : d.sub);
  c.fillText(cut(c, sub, R - tx), tx, y + 130);
  y += HEAD;

  if (lines) {
    y += 34;
    const day = d.kind === "day";
    for (const r of shown) {
      y += ROW;
      const by = y - 16;
      if (day) {
        c.fillStyle = t.text;
        c.font = `500 38px ${T}`;
        c.fillText(r.lead, X, by);
        c.font = `700 38px ${T}`;
        c.fillText(cut(c, r.text, R - X - 178), X + 178, by);
        continue;
      }
      c.font = `700 38px ${T}`;
      c.fillStyle = t.green;
      c.fillText(r.lead, X, by);
      const indent = Math.max(68, c.measureText(r.lead).width + 18);
      let right = R;
      if (o.numbers && r.value) {
        c.fillStyle = t.text;
        c.font = `500 34px ${T}`;
        const v = cut(c, r.value, 380);
        c.textAlign = "right";
        c.fillText(v, R, by);
        c.textAlign = "left";
        right = R - c.measureText(v).width - 28;
      }
      c.fillStyle = t.text;
      c.font = `600 38px ${T}`;
      c.fillText(cut(c, r.text, right - X - indent), X + indent, by);
    }
    if (extra) {
      y += ROW;
      c.fillStyle = t.text;
      c.font = `500 36px ${T}`;
      c.fillText(`and ${extra} more`, X, y - 16);
    }
  }

  y += 46;
  mark(c, X, y, 60);
  c.fillStyle = t.text;
  c.font = `700 42px ${F}`;
  c.fillText("Xclr", X + 80, y + 45);
  c.textAlign = "right";
  c.font = `500 36px ${T}`;
  c.fillText(d.date, R, y + 43);
  c.restore();
}
