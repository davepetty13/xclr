# Makes public/splash/*.png and public/apple-touch-icon.png (pip install cairocffi).
# Run again if the logo, the page colours or SPLASH_SIZES in lib/splash.ts change.
import os, re, cairocffi as cairo

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
hexc = lambda h: tuple(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))
BLACK, GREEN, EMBER = map(hexc, ("#050706", "#6fcf97", "#e0603a"))
PAGE = {"dark": hexc("#050706"), "light": hexc("#f8f6f0")}


def mark(c, x, y, k, alpha, lines, width):
    c.set_line_width(width * k)
    c.set_line_cap(cairo.LINE_CAP_ROUND)
    c.push_group()
    for (x1, y1, x2, y2), col in zip(lines, (GREEN, EMBER)):
        c.set_source_rgb(*col)
        c.move_to(x + x1 * k, y + y1 * k)
        c.line_to(x + x2 * k, y + y2 * k)
        c.stroke()
    c.pop_group_to_source()
    c.paint_with_alpha(alpha)


def tile(c, x, y, s, r):
    from math import pi
    c.new_sub_path()
    c.arc(x + s - r, y + r, r, -pi / 2, 0)
    c.arc(x + s - r, y + s - r, r, 0, pi / 2)
    c.arc(x + r, y + s - r, r, pi / 2, pi)
    c.arc(x + r, y + r, r, pi, 1.5 * pi)
    c.close_path()
    c.set_source_rgb(*BLACK)
    c.fill()


sizes = re.findall(r"\[(\d+), (\d+), (\d)\]", open(f"{ROOT}/lib/splash.ts").read())
os.makedirs(f"{ROOT}/public/splash", exist_ok=True)
for look, page in PAGE.items():
    for w, h, s in sizes:
        w, h, s = int(w), int(h), int(s)
        img = cairo.ImageSurface(cairo.FORMAT_RGB24, w * s, h * s)
        c = cairo.Context(img)
        c.set_source_rgb(*page)
        c.paint()
        k = 136 * s / 64
        x, y = (w * s - 64 * k) / 2, (h * s - 64 * k) / 2
        tile(c, x, y, 64 * k, 15 * k)
        mark(c, x, y, k, 0.18, ((19, 18, 45, 46), (45, 18, 19, 46)), 9)
        img.write_to_png(f"{ROOT}/public/splash/{look}-{w * s}x{h * s}.png")

img = cairo.ImageSurface(cairo.FORMAT_RGB24, 180, 180)
c = cairo.Context(img)
c.set_source_rgb(*BLACK)
c.paint()
mark(c, 30, 30, 120 / 64, 1, ((14, 14, 50, 50), (50, 14, 14, 50)), 11)
img.write_to_png(f"{ROOT}/public/apple-touch-icon.png")
