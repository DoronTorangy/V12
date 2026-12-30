"""Draws the small things of the air that the land's effects play (src/look/effects.ts), as sheets of square frames: a moth and
a dragonfly beating their wings, a petal turning over. Pale, since the game multiplies them by a colour. Drawn from
nothing, as SVG, and made into PNG by ImageMagick:

	python3 art/wings.py
"""

import subprocess
from pathlib import Path

SIZE = 128
FOLDER = Path(__file__).parent.parent / "public/textures/air"
# how far the wings are open, from frame to frame: down and up again
BEATS = [1, 0.62, 0.2, 0.62]


def moth(open_: float) -> str:
    """Seen from above, two pairs of rounded wings with an eye on each, a soft body"""
    wings = []
    for side in (-1, 1):
        wings.append(
            f'<g transform="translate(64 64) scale({side * open_} 1)">'
            '<path d="M2 2 C10 -40 48 -48 56 -30 C60 -12 34 6 2 6Z" fill="#fff"/>'
            '<path d="M2 4 C30 4 46 20 36 36 C24 46 6 30 2 10Z" fill="#dcdce4"/>'
            '<circle cx="38" cy="-24" r="6" fill="#8d8798"/><circle cx="38" cy="-24" r="2.6" fill="#fff"/>'
            '<path d="M14 -20 Q34 -10 52 -20" stroke="#b9b3c4" stroke-width="3" fill="none"/></g>'
        )
    return "".join(wings) + '<ellipse cx="64" cy="68" rx="5" ry="19" fill="#cbbfae"/><circle cx="64" cy="48" r="5" fill="#e8dfd2"/>'


def dragonfly(open_: float) -> str:
    """A long body, two pairs of narrow wings that only shiver"""
    lift = (1 - open_) * 16
    wings = []
    for side in (-1, 1):
        for base, tip in ((50, 34), (58, 66)):
            wings.append(f'<path d="M64 {base} Q{64 + side * 34} {tip - 12 + lift} {64 + side * 56} {tip + lift} Q{64 + side * 34} {tip + 10 + lift} 64 {base + 5}Z" fill="#e6f4ff" fill-opacity="0.75"/>')
    return "".join(wings) + '<path d="M61 44 L67 44 L66 118 L62 118Z" fill="#fff"/><circle cx="64" cy="42" r="7" fill="#fff"/><ellipse cx="64" cy="54" rx="6" ry="10" fill="#fff"/>'


def petal(open_: float) -> str:
    """One petal turning over: broad, then on its edge"""
    return f'<g transform="translate(64 64) scale({max(open_, 0.3)} 1)"><path d="M0 48 C-46 20 -40 -40 -8 -46 L0 -36 L8 -46 C40 -40 46 20 0 48Z" fill="#fff"/><path d="M0 44 C-10 10 -6 -16 0 -30 C6 -16 10 10 0 44Z" fill="#dccfd6"/></g>'


for name, picture in {"moth": moth, "dragonfly": dragonfly, "petal": petal}.items():
    frames = "".join(f'<g transform="translate({i * SIZE} 0)">{picture(beat)}</g>' for i, beat in enumerate(BEATS))
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{SIZE * len(BEATS)}" height="{SIZE}">{frames}</svg>'
    FOLDER.mkdir(parents=True, exist_ok=True)
    subprocess.run(["magick", "-background", "none", "svg:-", str(FOLDER / f"{name}.png")], input=svg.encode(), check=True)
