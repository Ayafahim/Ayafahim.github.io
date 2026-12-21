"""Trace a black silhouette from a PNG into an outline for the site.

Usage:  python tools/trace_silhouette.py <image.png> <out.js> [exportName]

Uses only the Python standard library (no Pillow needed):
  1. decodes the PNG
  2. marks dark pixels as "inside" the silhouette
  3. keeps the biggest dark shape (ignores the frame/background)
  4. walks around its outer edge, pixel by pixel
  5. simplifies the edge a little so it stays smooth but exact
  6. writes the points (centred, y up) into a small JS module
"""
import json
import struct
import sys
import zlib
from collections import deque


def read_png(path):
    data = open(path, "rb").read()
    assert data[:8] == b"\x89PNG\r\n\x1a\n", "not a PNG"
    pos, idat, w = 8, b"", None
    while pos < len(data):
        n, kind = struct.unpack(">I4s", data[pos:pos + 8])
        chunk = data[pos + 8:pos + 8 + n]
        if kind == b"IHDR":
            w, h, depth, ctype, _, _, interlace = struct.unpack(">IIBBBBB", chunk)
            assert depth == 8 and interlace == 0, "only 8-bit, non-interlaced PNGs"
        elif kind == b"IDAT":
            idat += chunk
        pos += 12 + n
    bpp = {0: 1, 2: 3, 4: 2, 6: 4}[ctype]
    raw = zlib.decompress(idat)
    stride = w * bpp
    rows, prev, i = [], bytearray(stride), 0
    for _ in range(h):
        f = raw[i]; line = bytearray(raw[i + 1:i + 1 + stride]); i += 1 + stride
        for x in range(stride):
            a = line[x - bpp] if x >= bpp else 0
            b = prev[x]
            c = prev[x - bpp] if x >= bpp else 0
            if f == 1: line[x] = (line[x] + a) & 255
            elif f == 2: line[x] = (line[x] + b) & 255
            elif f == 3: line[x] = (line[x] + (a + b) // 2) & 255
            elif f == 4:
                p = a + b - c; pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                line[x] = (line[x] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        rows.append(line); prev = line
    def lum(x, y):
        px = rows[y][x * bpp:(x + 1) * bpp]
        if ctype in (0, 4): return px[0]
        return (px[0] * 299 + px[1] * 587 + px[2] * 114) // 1000
    return w, h, lum


def biggest_dark_blob(w, h, lum, threshold=90):
    dark = [[lum(x, y) < threshold for x in range(w)] for y in range(h)]
    seen = [[False] * w for _ in range(h)]
    best = []
    for sy in range(h):
        for sx in range(w):
            if not dark[sy][sx] or seen[sy][sx]: continue
            q, blob = deque([(sx, sy)]), []
            seen[sy][sx] = True
            while q:
                x, y = q.popleft(); blob.append((x, y))
                for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                    if 0 <= nx < w and 0 <= ny < h and dark[ny][nx] and not seen[ny][nx]:
                        seen[ny][nx] = True; q.append((nx, ny))
            if len(blob) > len(best): best = blob
    mask = [[False] * w for _ in range(h)]
    for x, y in best: mask[y][x] = True
    return mask


def trace_outline(mask, w, h):
    """Moore-neighbour tracing of the outer boundary."""
    inside = lambda x, y: 0 <= x < w and 0 <= y < h and mask[y][x]
    start = next((x, y) for y in range(h) for x in range(w) if mask[y][x])
    dirs = [(1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1)]
    path, cur, d = [start], start, 6
    for _ in range(w * h * 4):
        for k in range(8):
            nd = (d + 6 + k) % 8  # look left first, then turn clockwise
            nx, ny = cur[0] + dirs[nd][0], cur[1] + dirs[nd][1]
            if inside(nx, ny):
                cur, d = (nx, ny), nd
                break
        if cur == start: break
        path.append(cur)
    return path


def simplify(pts, eps):
    """Ramer-Douglas-Peucker, iterative."""
    keep = [False] * len(pts); keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        (ax, ay), (bx, by) = pts[a], pts[b]
        dx, dy = bx - ax, by - ay; L = (dx * dx + dy * dy) ** 0.5 or 1
        far, idx = 0, -1
        for i in range(a + 1, b):
            d = abs(dy * (pts[i][0] - ax) - dx * (pts[i][1] - ay)) / L
            if d > far: far, idx = d, i
        if far > eps:
            keep[idx] = True; stack += [(a, idx), (idx, b)]
    return [p for p, k in zip(pts, keep) if k]


def smooth(pts, passes=2):
    for _ in range(passes):
        n = len(pts)
        pts = [((pts[i - 1][0] + 2 * pts[i][0] + pts[(i + 1) % n][0]) / 4,
                (pts[i - 1][1] + 2 * pts[i][1] + pts[(i + 1) % n][1]) / 4) for i in range(n)]
    return pts


def main():
    src, out = sys.argv[1], sys.argv[2]
    name = sys.argv[3] if len(sys.argv) > 3 else "OUTLINE"
    w, h, lum = read_png(src)
    mask = biggest_dark_blob(w, h, lum)
    outline = smooth(trace_outline(mask, w, h), 2)
    outline = simplify(outline, 0.6)
    xs = [p[0] for p in outline]; ys = [p[1] for p in outline]
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    width = max(xs) - min(xs)
    # normalise: centred, width = 1, y pointing up
    norm = [[round((x - cx) / width, 4), round(-(y - cy) / width, 4)] for x, y in outline]
    with open(out, "w", encoding="utf-8") as f:
        f.write("// Generated by tools/trace_silhouette.py from a reference silhouette.\n")
        f.write("// Points are centred, 1 unit wide, y up, facing right.\n")
        f.write(f"export const {name} = {json.dumps(norm, separators=(',', ':'))};\n")
    print(f"image {w}x{h}, silhouette {len(outline)} points, aspect {round((max(ys) - min(ys)) / width, 3)}")


if __name__ == "__main__":
    main()
