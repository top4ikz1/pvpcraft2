"""Pixel dithers for the menus (materials.css): a solid side that breaks up into 4 px pixels and is gone at the other
end. White on clear, used as a mask, so any color works. Run: python tools/make_dither.py"""
from pathlib import Path
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / 'client' / 'public' / 'assets' / 'ui-tiles'
BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]
CELL = 4


def dither(w: int, h: int, at) -> Image.Image:
    im = Image.new('LA', (w, h), (255, 0))
    px = im.load()
    for y in range(h):
        for x in range(w):
            cx, cy = x // CELL, y // CELL
            if at(cx, cy) > (BAYER[cy % 4][cx % 4] + 0.5) / 16:
                px[x, y] = (255, 255)
    return im


if __name__ == '__main__':
    for name, w in (('dither-x', 160), ('dither-s', 80)):
        dither(w, 16, lambda cx, cy, n=w // CELL: 1 - (cx + 0.5) / n).save(OUT / f'{name}.png', optimize=True)
    dither(16, 48, lambda cx, cy: (cy + 0.5) / 12).save(OUT / 'dither-y.png', optimize=True)
