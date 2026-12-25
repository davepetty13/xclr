import type { Look } from "@/lib/look";

// The still picture an iPhone shows in the first moment, before any page is
// there (it can't move; the drawing logo takes over from it). One file per
// screen size, made by scripts/make-splash.py. [width, height, scale] in points.
export const SPLASH_SIZES = [
  [440, 956, 3],
  [430, 932, 3],
  [428, 926, 3],
  [420, 912, 3],
  [414, 896, 3],
  [414, 896, 2],
  [402, 874, 3],
  [393, 852, 3],
  [390, 844, 3],
  [375, 812, 3],
  [414, 736, 3],
  [375, 667, 2],
  [320, 568, 2],
] as const;

export function startupImages(look: Look): { url: string; media: string }[] {
  return SPLASH_SIZES.flatMap(([w, h, s]) => {
    const size = `screen and (device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${s}) and (orientation: portrait)`;
    const file = (l: "dark" | "light") => `/splash/${l}-${w * s}x${h * s}.png`;
    return look === "auto"
      ? [
          { url: file("dark"), media: `${size} and (prefers-color-scheme: dark)` },
          { url: file("light"), media: `${size} and (prefers-color-scheme: light)` },
        ]
      : [{ url: file(look), media: size }];
  });
}
