"""Draws the pictures of the small flowers that stand in the grass (src/look/grass.ts), each a card with a few stems on it.

They are drawn pale: the game multiplies them by a flower's colour above and by the grass's below, so one picture gives
flowers of every colour. Drawn here from nothing, as SVG, and made into PNG by ImageMagick:

	python3 art/flowers.py
"""

import math
import random
import subprocess
from pathlib import Path

SIZE = 256
FOLDER = Path(__file__).parent.parent / "public/textures/plants"
STEM = "#8fae62"
LEAF = "#7d9f52"


def shade(light: float) -> str:
    """A grey as light as said, a little warm"""
    level = round(255 * min(light, 1))
    return f"rgb({level},{round(level * 0.985)},{round(level * 0.95)})"


def stem(foot: float, x: float, y: float, width: float = 5) -> str:
    bend = (foot + x) / 2 + (x - foot) * 0.35
    half = width / 2
    up = f"M{foot - half} {SIZE} Q{bend - half} {(SIZE + y) / 2} {x - half} {y}"
    down = f"L{x + half} {y} Q{bend + half} {(SIZE + y) / 2} {foot + half} {SIZE} Z"
    return f'<path d="{up} {down}" fill="{STEM}"/>'


def leaf(x: float, y: float, reach: float, rise: float) -> str:
    """A leaf from a stem, out to one side and up"""
    tip = f"{x + reach} {y - rise}"
    return f'<path d="M{x} {y} Q{x + reach * 0.35} {y - rise * 1.1} {tip} Q{x + reach * 0.6} {y - rise * 0.25} {x} {y}" fill="{LEAF}"/>'


def petal(x: float, y: float, turn: float, long: float, wide: float, flat: float, light: float) -> str:
    """A petal out from a heart, the whole flower tipped back by `flat` (1 looks straight at us)"""
    placed = f"translate({x} {y}) scale(1 {flat}) rotate({turn})"
    return f'<ellipse cx="{long * 0.62}" cy="0" rx="{long * 0.5}" ry="{wide}" transform="{placed}" fill="{shade(light)}"/>'


def daisy(x: float, y: float, size: float, dice: random.Random) -> str:
    """Many thin petals round a yellow heart"""
    count = 13
    flat = dice.uniform(0.5, 0.8)
    parts = []
    for i in range(count):
        turn = i / count * 360 + dice.uniform(-6, 6)
        light = 0.86 - 0.14 * math.sin(math.radians(turn)) + dice.uniform(-0.03, 0.03)
        parts.append(petal(x, y, turn, size, size * 0.17, flat, light))
    parts.append(f'<ellipse cx="{x}" cy="{y - 1}" rx="{size * 0.3}" ry="{size * 0.3 * flat}" fill="#e8a52c"/>')
    parts.append(f'<ellipse cx="{x - 2}" cy="{y - 4}" rx="{size * 0.16}" ry="{size * 0.14 * flat}" fill="#ffd766"/>')
    return "".join(parts)


def poppy(x: float, y: float, size: float, dice: random.Random) -> str:
    """Four broad petals in a bowl, a dark heart"""
    flat = dice.uniform(0.6, 0.8)
    parts = []
    for turn, light in [(-90, 0.78), (180, 0.9), (0, 0.86), (90, 1)]:
        parts.append(petal(x, y, turn + dice.uniform(-8, 8), size * 1.05, size * 0.58, flat, light))
    parts.append(f'<ellipse cx="{x}" cy="{y}" rx="{size * 0.2}" ry="{size * 0.18 * flat}" fill="#3b2a35"/>')
    return "".join(parts)


def spire(x: float, y: float, size: float, dice: random.Random) -> str:
    """Bells up a stem, large below and small above"""
    parts = []
    rows = 9
    for row in range(rows):
        up = row / (rows - 1)
        wide = size * (0.62 - 0.42 * up)
        for side in (-1, 1, 0):
            light = 0.74 + 0.2 * up + (0.08 if side == 0 else 0) + dice.uniform(-0.04, 0.04)
            across = x + side * wide * 0.75 + dice.uniform(-2, 2)
            height = y + size * 1.7 - up * size * 2.6 + (3 if side == 0 else 0)
            parts.append(f'<ellipse cx="{across}" cy="{height}" rx="{wide * 0.52}" ry="{size * 0.24}" fill="{shade(light)}"/>')
    return "".join(parts)


# a kind's head, how large it is, and its stems: where each stands, where its head is
KINDS = {
    "daisy": (daisy, 40, [(110, 74, 62), (140, 178, 48), (128, 132, 128)]),
    "poppy": (poppy, 40, [(118, 82, 74), (138, 176, 58)]),
    "spire": (spire, 30, [(108, 70, 96), (150, 186, 108), (128, 128, 58)]),
}


def draw(name: str) -> None:
    head, size, stems = KINDS[name]
    dice = random.Random(name)
    parts = []
    for foot, x, y in stems:
        parts.append(stem(foot, x, y))
        for side in (-1, 1):
            at = dice.uniform(0.25, 0.6)
            parts.append(leaf(foot + (x - foot) * at * 0.8, SIZE - (SIZE - y) * at, side * dice.uniform(24, 40), dice.uniform(20, 44)))
    for _, x, y in stems:
        parts.append(head(x, y, size * dice.uniform(0.85, 1.1), dice))
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{SIZE}" height="{SIZE}" viewBox="0 0 {SIZE} {SIZE}">{"".join(parts)}</svg>'
    FOLDER.mkdir(parents=True, exist_ok=True)
    subprocess.run(["magick", "-background", "none", "svg:-", str(FOLDER / f"{name}.png")], input=svg.encode(), check=True)


for each in KINDS:
    draw(each)
