#!/usr/bin/env python3
"""Generate simple PNG icons for the Sh1tP0$t3r PWA without third-party libs."""

import struct
import zlib
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "public" / "icons"


def chunk(tag: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)


def write_png(path: Path, size: int) -> None:
    def pixel(x: int, y: int):
        nx = (x + 0.5) / size
        ny = (y + 0.5) / size
        # dark rounded square
        margin = 0.06
        radius = 0.18
        inside = True
        if nx < margin or ny < margin or nx > 1 - margin or ny > 1 - margin:
            inside = False
        else:
            cx = min(max(nx, margin + radius), 1 - margin - radius)
            cy = min(max(ny, margin + radius), 1 - margin - radius)
            if (nx - cx) ** 2 + (ny - cy) ** 2 > radius ** 2 and (
                nx < margin + radius or nx > 1 - margin - radius or ny < margin + radius or ny > 1 - margin - radius
            ):
                inside = False
        if not inside:
            return (0, 0, 0, 0)
        # background
        r, g, b = 8, 10, 16
        # neon ring
        dx, dy = nx - 0.5, ny - 0.5
        dist = (dx * dx + dy * dy) ** 0.5
        if 0.30 < dist < 0.36:
            r, g, b = 182, 255, 59
        # lock body
        if 0.38 < nx < 0.62 and 0.46 < ny < 0.70:
            r, g, b = 56, 176, 78
        # lock shackle
        if 0.40 < dist < 0.46 and ny < 0.50 and 0.38 < nx < 0.62:
            r, g, b = 182, 255, 59
        # keyhole
        if (nx - 0.5) ** 2 + (ny - 0.56) ** 2 < 0.018 ** 2:
            r, g, b = 8, 10, 16
        if 0.485 < nx < 0.515 and 0.56 < ny < 0.64:
            r, g, b = 8, 10, 16
        return (r, g, b, 255)

    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            raw.extend(pixel(x, y))
    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
    path.write_bytes(png)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    write_png(OUT / "icon-192.png", 192)
    write_png(OUT / "icon-512.png", 512)
    write_png(OUT / "apple-touch-icon.png", 180)
    print(f"wrote icons to {OUT}")


if __name__ == "__main__":
    main()
