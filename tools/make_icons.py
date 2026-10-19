#!/usr/bin/env python3
"""Draws the home-screen PNG icons (180, 192, 512 px) with the standard library.

The design matches icons/icon.svg: One, Two and Three standing as a staircase.
Icons are full-bleed squares because iPadOS rounds the corners itself.
Run: python3 tools/make_icons.py
"""

import math
import os
import struct
import zlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INK = (42, 36, 64)


def hex_rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def coverage(d, aa):
    """Signed distance (negative inside) to 0..1 coverage with a soft edge."""
    t = 0.5 - d / aa
    return 0.0 if t <= 0 else 1.0 if t >= 1 else t


def sd_round_rect(px, py, x, y, w, h, r):
    cx, cy = x + w / 2, y + h / 2
    qx, qy = abs(px - cx) - w / 2 + r, abs(py - cy) - h / 2 + r
    return math.hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - r


def sd_ellipse(px, py, cx, cy, rx, ry):
    k = math.hypot((px - cx) / rx, (py - cy) / ry)
    return (k - 1) * min(rx, ry)


class Canvas:
    def __init__(self, size):
        self.size = size
        self.s = size / 512
        self.px = [[(0, 0, 0)] * size for _ in range(size)]

    def background(self, top, bottom):
        a, b = hex_rgb(top), hex_rgb(bottom)
        for y in range(self.size):
            t = y / (self.size - 1)
            c = tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))
            self.px[y] = [c] * self.size

    def shape(self, sdf, bbox, color, alpha=1.0):
        """Blend a shape given its signed distance function in 512-unit space."""
        s = self.s
        x0, y0, x1, y1 = bbox
        aa = 1.0 / s  # one output pixel, in 512-unit space
        col = hex_rgb(color) if isinstance(color, str) else color
        for y in range(max(0, int(y0 * s) - 1), min(self.size, int(y1 * s) + 2)):
            row = self.px[y]
            py = (y + 0.5) / s
            for x in range(max(0, int(x0 * s) - 1), min(self.size, int(x1 * s) + 2)):
                c = coverage(sdf((x + 0.5) / s, py), aa) * alpha
                if c:
                    r, g, b = row[x]
                    row[x] = (round(r + (col[0] - r) * c), round(g + (col[1] - g) * c), round(b + (col[2] - b) * c))

    def png(self, path):
        raw = b"".join(b"\x00" + bytes(v for p in row for v in p) for row in self.px)
        def chunk(tag, data):
            return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        data = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", self.size, self.size, 8, 2, 0, 0, 0))
        data += chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
        with open(path, "wb") as fh:
            fh.write(data)


def block(c, x, y, fill, edge):
    c.shape(lambda px, py: sd_round_rect(px, py, x - 3, y - 3, 110, 110, 13), (x - 4, y - 4, x + 108, y + 108), edge)
    c.shape(lambda px, py: sd_round_rect(px, py, x + 3, y + 3, 98, 98, 8), (x, y, x + 104, y + 104), fill)
    c.shape(lambda px, py: sd_round_rect(px, py, x + 10, y + 10, 84, 30, 10), (x, y, x + 104, y + 44), (255, 255, 255), 0.18)


def face(c, x, y):
    for ex in (x + 34, x + 70):
        c.shape(lambda px, py, ex=ex: sd_ellipse(px, py, ex, y + 40, 17, 20), (ex - 18, y + 19, ex + 18, y + 61), INK)
        c.shape(lambda px, py, ex=ex: sd_ellipse(px, py, ex, y + 40, 13, 16), (ex - 14, y + 23, ex + 14, y + 57), (255, 255, 255))
        c.shape(lambda px, py, ex=ex: sd_ellipse(px, py, ex + 1, y + 44, 8, 8), (ex - 8, y + 35, ex + 10, y + 53), INK)
    # Smile: the lower part of a ring.
    cx, cy, rad = x + 52, y + 60, 16
    def smile(px, py):
        ring = abs(math.hypot(px - cx, py - cy) - rad) - 3.2
        return ring if py > cy + 4 else max(ring, (cy + 4) - py)
    c.shape(smile, (cx - 22, cy, cx + 22, cy + 22), INK)


def draw(size):
    c = Canvas(size)
    c.background("#8fd6ff", "#d9f3ff")
    c.shape(lambda px, py: sd_ellipse(px, py, 256, 476, 320, 92), (0, 380, 512, 512), "#a8e38f")
    red, orange, yellow = ("#ef4136", "#a82a22"), ("#f7931e", "#ad6512"), ("#fbcf1a", "#b39210")
    block(c, 86, 300, *red)
    block(c, 204, 300, *orange)
    block(c, 204, 186, *orange)
    block(c, 322, 300, *yellow)
    block(c, 322, 186, *yellow)
    block(c, 322, 72, *yellow)
    face(c, 86, 300)
    face(c, 204, 186)
    face(c, 322, 72)
    return c


def main():
    for size, name in ((180, "icon-180.png"), (192, "icon-192.png"), (512, "icon-512.png")):
        path = os.path.join(ROOT, "icons", name)
        draw(size).png(path)
        print(f"wrote {os.path.relpath(path, ROOT)}")


if __name__ == "__main__":
    main()
