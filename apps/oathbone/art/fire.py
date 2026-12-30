"""
The fire and the smoke of what burns (`src/look/witheringEffects.ts`), made here from numbers alone:

	air/fire.png      a fire as it goes, 8 across and 4 down, the last picture before the first: hot gas let rise and whirl and cool, so
	                  that it licks and tears as fire does. A yellow heart, orange, dark red where it goes out. In its own colours
	air/smoke.png     four thick billows, 2 by 2, their undersides dark: in grey, for the effect to colour

Run it with any Python that has numpy (Blender's own does), and ImageMagick beside it:

	<python with numpy> art/fire.py
"""

import subprocess
from pathlib import Path

import numpy as np

OUT = Path(__file__).resolve().parent.parent / "public" / "textures" / "air"

FRAMES = (8, 4)
WIDE = 128
HIGH = 192
PUFF = 256


def write(path: Path, pixels: np.ndarray) -> None:
    """Writes a picture of numbers 0..1, red, green, blue and how solid"""
    raw = (np.clip(pixels, 0, 1) * 255 + 0.5).astype(np.uint8).tobytes()
    size = f"{pixels.shape[1]}x{pixels.shape[0]}"
    subprocess.run(["magick", "-size", size, "-depth", "8", "rgba:-", str(path)], input=raw, check=True)


def smooth(low: float, high: float, value: np.ndarray) -> np.ndarray:
    share = np.clip((value - low) / (high - low), 0, 1)
    return share * share * (3 - 2 * share)


def noise(across: np.ndarray, down: np.ndarray, period: int, seed: int) -> np.ndarray:
    """A soft noise, 0..1, that comes again after `period` steps downward (and 64 across)"""
    lattice = np.random.default_rng(seed).random((period, 64)).astype(np.float32)
    x0 = np.floor(across).astype(int)
    y0 = np.floor(down).astype(int)
    fx = across - x0
    fy = down - y0
    fx = fx * fx * (3 - 2 * fx)
    fy = fy * fy * (3 - 2 * fy)
    x1 = (x0 + 1) % 64
    y1 = (y0 + 1) % period
    x0 = x0 % 64
    y0 = y0 % period
    top = lattice[y0, x0] * (1 - fx) + lattice[y0, x1] * fx
    low = lattice[y1, x0] * (1 - fx) + lattice[y1, x1] * fx
    return top * (1 - fy) + low * fy


def layered(across: np.ndarray, down: np.ndarray, period: int, seed: int, layers: int) -> np.ndarray:
    total = np.zeros_like(across)
    weight = 0.0
    for i in range(layers):
        share = 0.55**i
        total += share * noise(across * 2**i + 7 * i, down * 2**i, period * 2**i, seed + i)
        weight += share
    return total / weight


# --- fire -------------------------------------------------------------------------------------------------------------


def carried(field: np.ndarray, x: np.ndarray, y: np.ndarray) -> np.ndarray:
    """A field as it is at places between its cells"""
    high, wide = field.shape
    x = np.clip(x, 0, wide - 1.001)
    y = np.clip(y, 0, high - 1.001)
    i = x.astype(int)
    j = y.astype(int)
    a = x - i
    b = y - j
    low = field[j, i] * (1 - a) + field[j, i + 1] * a
    top = field[j + 1, i] * (1 - a) + field[j + 1, i + 1] * a
    return low * (1 - b) + top * b


def burn(seed: int, frames: int, foot: float, curl: float, rise: float, pull: float, cool: float) -> list[np.ndarray]:
    """
    Fire as it goes, a picture of heat after a picture: gas made hot along a `foot`, that rises by its heat (`rise`), turns in whirls
    (`curl`), is drawn in and up by the draught of its own (`pull`) and cools (`cool`). Its feet are down
    """
    wide, high, before, steps = 112, 120, 60, 3
    dice = np.random.default_rng(seed)
    along = np.zeros((high, wide))
    up = np.zeros((high, wide))
    heat = np.zeros((high, wide))
    y, x = np.mgrid[0:high, 0:wide].astype(float)
    across = (np.arange(wide) + 0.5) / wide * 2 - 1
    waves_x = np.fft.fftfreq(wide)[None, :] * 2 * np.pi
    waves_y = np.fft.fftfreq(2 * high)[:, None] * 2 * np.pi
    square = waves_x**2 + waves_y**2
    square[0, 0] = 1
    edge = smooth(0, 12, x) * smooth(wide - 1, wide - 13, x) * smooth(high - 1, high - 30, y)
    phase = dice.uniform(0, 2 * np.pi, (7, 2))
    pictures = []
    for step in range((before + frames) * steps):
        now = step * 0.055
        hot = np.zeros(wide)
        for k in range(7):
            middle = (k - 3) * foot * 0.3 + 0.06 * np.sin(now * 1.3 + phase[k, 0])
            strong = 0.5 + 0.6 * np.sin(now * (1.1 + 0.33 * ((k * 3) % 7)) + phase[k, 1])
            hot += max(strong, 0) * np.exp(-(((across - middle) / (foot * 0.23)) ** 2))
        heat = np.maximum(heat, np.clip(hot, 0, 1.12)[None, :] * np.exp(-(((y - 7) / 5) ** 2)))
        up += rise * heat
        # its small whirls kept, that a grid this coarse would lose
        turning = np.gradient(up, axis=1) - np.gradient(along, axis=0)
        to_x = np.gradient(np.abs(turning), axis=1)
        to_y = np.gradient(np.abs(turning), axis=0)
        length = np.hypot(to_x, to_y) + 1e-4
        along += curl * to_y / length * turning + dice.normal(0, 0.05, (1, wide)) * heat
        up -= curl * to_x / length * turning
        # no gas made or lost on the way
        flow_x = np.fft.fft2(np.concatenate([along, along[::-1]]))
        flow_y = np.fft.fft2(np.concatenate([up, -up[::-1]]))
        spring = (waves_x * flow_x + waves_y * flow_y) / square
        along = np.real(np.fft.ifft2(flow_x - waves_x * spring))[:high]
        up = np.real(np.fft.ifft2(flow_y - waves_y * spring))[:high]
        over = np.maximum(y - 7, 0)
        from_x = x - along + pull * (x - wide / 2) * (y > 7)
        from_y = y - up - 0.35 - pull * over
        heat = carried(heat, from_x, from_y)
        along, up = carried(along, from_x, from_y) * 0.88, carried(up, from_x, from_y) * 0.97
        heat = np.clip(heat - 0.0125 * cool * (0.55 + 0.9 * heat**2) - 0.004 * y / high, 0, None) * edge
        if step >= before * steps and step % steps == 0:
            pictures.append(heat.copy())
    return pictures


def fires(count: int) -> list[np.ndarray]:
    """The pictures of one fire, the last before the first: three that burn one behind the other, so that it has depth"""
    joins = 8
    rounds = []
    for seed, foot, curl, rise, pull, cool, turned in (
        (8, 0.62, 0.3, 0.34, 0.026, 0.95, False),
        (3, 0.55, 0.3, 0.26, 0.02, 1.15, True),
        (21, 0.7, 0.26, 0.24, 0.016, 1.2, False),
    ):
        going = burn(seed, count + joins, foot, curl, rise, pull, cool)
        # its first pictures come in over those that would follow its last
        for i in range(joins):
            share = (i + 0.5) / joins
            going[i] = going[i] * share + going[count + i] * (1 - share)
        rounds.append([picture[:, ::-1] if turned else picture for picture in going[:count]])
    made = []
    for back, middle, front in zip(*rounds):
        heat = np.maximum(np.maximum(back * 0.78, middle * 0.9), front)
        heat = heat + 0.22 * np.minimum(middle, back)
        # larger, and turned with its feet down
        rows, columns = np.mgrid[0:HIGH, 0:WIDE].astype(float)
        heat = carried(heat[::-1], (columns + 0.5) / WIDE * 112 - 0.5, (rows + 0.5) / HIGH * 120 - 0.5)
        y = 1 - (rows + 0.5) / HIGH
        stops = np.array([0.0, 0.14, 0.32, 0.6, 1.0])
        # (at its foot it is redder and thin: it comes out of what burns, and does not stand on it)
        shown = heat * (0.16 + 0.84 * smooth(0.04, 0.3, y))
        reds = np.interp(shown, stops, [0.16, 0.45, 0.92, 1.0, 1.0])
        greens = np.interp(shown, stops, [0.015, 0.07, 0.31, 0.68, 0.96])
        blues = np.interp(shown, stops, [0.01, 0.012, 0.02, 0.07, 0.36])
        far = np.abs((columns + 0.5) / WIDE * 2 - 1)
        solid = smooth(0.02, 0.4, heat) * smooth(0.0, 0.16, y - 0.12 * far**2) * 0.94
        made.append(np.stack([reds, greens, blues, solid], axis=-1))
    return made


# --- smoke ------------------------------------------------------------------------------------------------------------


def billow(seed: int) -> np.ndarray:
    """A heap of round puffs, lit from above, its edge torn"""
    dice = np.random.default_rng(seed)
    rows, columns = np.mgrid[0:PUFF, 0:PUFF].astype(np.float32)
    x = (columns + 0.5) / PUFF * 2 - 1
    y = (rows + 0.5) / PUFF * 2 - 1
    x = x + (layered(x * 3 + 20, y * 3 + 20, 64, seed, 4) - 0.5) * 0.34
    y = y + (layered(x * 3 + 40, y * 3 + 9, 64, seed + 50, 4) - 0.5) * 0.34
    height = np.zeros_like(x)
    light = np.full_like(x, 0.5)
    for i in range(26):
        turn = dice.uniform(0, 2 * np.pi)
        away = 0.44 * np.sqrt(dice.uniform(0, 1))
        size = dice.uniform(0.2, 0.36)
        dx = (x - np.cos(turn) * away) / size
        dy = (y - np.sin(turn) * away) / size
        ball = np.sqrt(np.clip(1 - dx * dx - dy * dy, 0, 1)) * size + (0.5 - away) * 0.3
        ball = np.where(dx * dx + dy * dy < 1, ball, 0)
        over = smooth(-0.03, 0.05, ball - height)
        light = light * (1 - over) + (0.62 - 0.3 * dy - 0.08 * dx) * over
        height = np.maximum(height, ball)
    fine = layered(x * 7 + 3, y * 7 + 31, 64, seed + 90, 4)
    grey = np.clip(light + (fine - 0.5) * 0.35, 0.18, 1)
    far = np.hypot(x, y)
    solid = smooth(0.02, 0.26, height + (fine - 0.5) * 0.12) * smooth(0.92, 0.5, far)
    return np.stack([grey, grey, grey, solid], axis=-1)


def sheet(pictures: list[np.ndarray], across: int) -> np.ndarray:
    rows = [np.concatenate(pictures[i : i + across], axis=1) for i in range(0, len(pictures), across)]
    return np.concatenate(rows, axis=0)


if __name__ == "__main__":
    count = FRAMES[0] * FRAMES[1]
    write(OUT / "fire.png", sheet(fires(count), FRAMES[0]))
    write(OUT / "smoke.png", sheet([billow(seed) for seed in (3, 14, 27, 41)], 2))
