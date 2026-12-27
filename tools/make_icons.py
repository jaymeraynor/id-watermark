#!/usr/bin/env python3
"""產生 PWA 圖示（純標準函式庫）。用法：python3 tools/make_icons.py"""
import struct, zlib, os

def png(size, pixel):
    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            raw += bytes(pixel(x / size, y / size))
    def chunk(t, d):
        c = struct.pack('>I', len(d)) + t + d
        return c + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(bytes(raw), 9)) + chunk(b'IEND', b''))

def pixel(u, v):
    bg = (29, 78, 216)
    # 白色證件卡（置於 maskable 安全區內）
    if 0.22 <= u <= 0.78 and 0.30 <= v <= 0.70:
        # 斜向紅色浮水印條紋
        if int(((u + v) * 14)) % 3 == 0:
            return (212, 0, 0)
        # 左側頭像區塊
        if 0.27 <= u <= 0.40 and 0.38 <= v <= 0.58:
            return (160, 170, 190)
        # 文字線
        if 0.45 <= u <= 0.72 and (0.40 <= v <= 0.43 or 0.48 <= v <= 0.51 or 0.56 <= v <= 0.59):
            return (190, 196, 210)
        return (255, 255, 255)
    return bg

os.makedirs('icons', exist_ok=True)
for s in (192, 512):
    with open(f'icons/icon-{s}.png', 'wb') as f:
        f.write(png(s, pixel))
    print('wrote', s)
