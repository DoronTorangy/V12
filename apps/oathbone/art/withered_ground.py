"""
The two grounds of land that has died, made as the game's other grounds are (`ground.py`), each of two of ambientCG's
photographed materials (CC0) and of bones drawn here:

	deadLand     black earth broken into plates, veins grown over it like roots, bones coming up through the cracks
	deadAsh      what is left once nothing feeds it: the same plates under grey ash, a bone here and there

Run it as `ground.py`:

	<python with numpy> -I art/withered_ground.py <folder of the downloaded sets>

(`-I` leaves this folder out of Python's path, so it is put there first.)
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import numpy as np

from ground import OUT, SIZE, blur, colour, mix, read, smooth, spread, strokes, write


def photo(sets: Path, name: str, kind: str, channels: int) -> np.ndarray:
    pixels = read(sets / name / f"{name}_1K-JPG_{kind}.jpg", channels)
    return pixels if channels == 3 else pixels[..., 0]


def evened(light: np.ndarray) -> np.ndarray:
    """Without the large light and dark patches of the photograph, 0..1"""
    return spread(light - blur(light, SIZE / 12), 1, 99)


# --- bones ------------------------------------------------------------------------------------------------------------


def capsule(across: np.ndarray, down: np.ndarray, line: np.ndarray, width: np.ndarray) -> np.ndarray:
    """How high a round thing along a line of points stands at each pixel, 1 on its ridge and 0 at its side"""
    height = np.zeros_like(across)
    for i in range(len(line) - 1):
        (ax, ay), (bx, by) = line[i], line[i + 1]
        length = max((bx - ax) ** 2 + (by - ay) ** 2, 1e-6)
        along = np.clip(((across - ax) * (bx - ax) + (down - ay) * (by - ay)) / length, 0, 1)
        away = np.hypot(across - ax - along * (bx - ax), down - ay - along * (by - ay))
        wide = width[i] + (width[i + 1] - width[i]) * along
        height = np.maximum(height, np.sqrt(np.clip(1 - (away / wide) ** 2, 0, 1)))
    return height


def long_bone(dice: np.random.Generator, size: float) -> tuple[np.ndarray, np.ndarray]:
    """A shaft, a little bent, thick at both ends"""
    along = np.linspace(-1, 1, 9)
    line = np.stack([along * size, np.sin(along * 1.6) * size * dice.uniform(-0.08, 0.08)], axis=1)
    return line, size * (0.075 + 0.075 * np.abs(along) ** 5)


def rib(dice: np.random.Generator, size: float) -> tuple[np.ndarray, np.ndarray]:
    """An arc that thins to its end"""
    turn = np.linspace(0, dice.uniform(1.5, 2.3), 12)
    line = np.stack([np.cos(turn) * size, np.sin(turn) * size * 0.8], axis=1)
    return line, size * np.linspace(0.085, 0.03, 12)


def bones(seed: int, cages: int, single: int) -> np.ndarray:
    """Rib cages that lie on their side and bones on their own, strewn over a picture that repeats: their height"""
    dice = np.random.default_rng(seed)
    height = np.zeros((SIZE, SIZE), np.float32)

    def put(line: np.ndarray, width: np.ndarray, x: float, y: float, turn: float) -> None:
        c, s = np.cos(turn), np.sin(turn)
        placed = np.stack([line[:, 0] * c - line[:, 1] * s, line[:, 0] * s + line[:, 1] * c], axis=1)
        reach = int(np.abs(placed).max() + width.max() + 3)
        down, across = np.mgrid[-reach : reach + 1, -reach : reach + 1].astype(np.float32)
        rows = (np.arange(-reach, reach + 1) + int(y)) % SIZE
        columns = (np.arange(-reach, reach + 1) + int(x)) % SIZE
        place = np.ix_(rows, columns)
        height[place] = np.maximum(height[place], capsule(across, down, placed, width))

    for _ in range(cages):
        x, y, turn, size = dice.uniform(0, SIZE), dice.uniform(0, SIZE), dice.uniform(0, 6.28), dice.uniform(34, 52)
        count = int(dice.integers(5, 8))
        for i in range(count):
            along = (i - count / 2) * size * 0.42
            line, width = rib(dice, size * (1 - 0.09 * abs(i - count / 2)))
            put(line, width, x + np.cos(turn + 0.4) * along, y + np.sin(turn + 0.4) * along, turn + 1.9 + dice.uniform(-0.12, 0.12))
    for _ in range(single):
        line, width = (long_bone if dice.uniform() < 0.6 else rib)(dice, dice.uniform(20, 38))
        put(line, width, dice.uniform(0, SIZE), dice.uniform(0, SIZE), dice.uniform(0, 6.28))
    return height


# --- the grounds ------------------------------------------------------------------------------------------------------


def normals_of(height: np.ndarray, steep: float) -> np.ndarray:
    """How a surface of these heights faces (x right, y up the picture)"""
    right = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * steep
    down = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * steep
    faces = np.stack([-right, down, np.ones_like(height)], axis=2)
    return faces / np.linalg.norm(faces, axis=2, keepdims=True)


def make(sets: Path, name: str, earth: str, ramp: tuple[str, str, str], veins: float, dust: float, seed: int, cages: int, single: int) -> None:
    # the earth and what grew over it: a rock whose pale seams stand for veins
    grain = evened(photo(sets, earth, "Color", 3).mean(axis=2))
    seams = photo(sets, "Rock062", "Color", 3)
    seam = evened(seams[..., 0] - seams[..., 2] * 0.55)
    vein = smooth(0.62, 0.95, blur(seam, 1.2))
    # the plates it broke into: the bright cracks of a sheet of ice
    crack = smooth(0.5, 0.9, spread(evened(photo(sets, "Ice004", "Color", 3).mean(axis=2)), 5, 99))
    wide = np.clip(blur(crack, 7) * 1.6, 0, 1)
    height = 0.42 + 0.26 * (grain - 0.5) + 0.12 * (blur(grain, 9) - 0.5) - 0.4 * crack - 0.12 * wide + 0.34 * vein * veins
    # bones: half sunk, so that the earth's own lumps lie over parts of them
    lies = bones(seed, cages, single)
    earthy = blur(np.random.default_rng(seed).uniform(size=(SIZE, SIZE)).astype(np.float32), 11)
    crumbs = blur(np.random.default_rng(seed + 1).uniform(size=(SIZE, SIZE)).astype(np.float32), 4)
    sunk = lies * 0.62 - 0.3 * spread(earthy) - 0.24 * spread(crumbs) - 0.12 * grain
    bare = smooth(0.06, 0.16, sunk)
    height = np.clip(np.where(bare > 0, np.maximum(height, 0.48 + sunk * 0.8 * bare), height), 0, 1)

    light = np.clip(0.5 + (grain - 0.5) * 0.85 + (height - 0.45) * 0.5, 0, 1)
    shadow, middle, top = (np.broadcast_to(colour(code), (SIZE, SIZE, 3)) for code in ramp)
    picture = np.where(light[..., None] < 0.5, mix(shadow, middle, light * 2), mix(middle, top, light * 2 - 1))
    # (the veins are flesh gone black: a dull red in what light they catch)
    picture = mix(picture, np.broadcast_to(colour("#4b2a2b"), picture.shape), vein * veins * 0.75)
    picture = picture * (1 - 0.72 * crack - 0.25 * wide * (1 - crack))[..., None]
    picture = mix(picture, np.broadcast_to(colour(ramp[2]), picture.shape), dust * smooth(0.35, 0.75, spread(earthy)) * (1 - crack * 0.6))
    # dark where a bone goes into the earth, pale along its back
    around = np.clip(blur((lies > 0.15).astype(np.float32), 5) * 1.3, 0, 1) * (1 - bare)
    picture = picture * (1 - 0.45 * around)[..., None]
    ivory = mix(np.broadcast_to(colour("#2f2a25"), picture.shape), np.broadcast_to(colour("#7d7362"), picture.shape), np.clip(lies * 1.1 - 0.2 + (grain - 0.5) * 0.5, 0, 1))
    picture = mix(picture, ivory, bare)
    picture = strokes(picture.astype(np.float32), 2) * 0.7 + picture * 0.3

    faces = normals_of(blur(height.astype(np.float32), 0.8), 7.0)
    write(OUT / f"{name}.jpg", picture, "-quality", "90")
    write(OUT / f"{name}_h.jpg", height, "-resize", "512x512", "-quality", "88")
    write(OUT / f"{name}_n.png", np.round((faces * 0.5 + 0.5) * 63.75) / 63.75, "-define", "png:compression-level=9")
    print(name)


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    make(folder, "deadLand", "Ground110", ("#100e11", "#2e292a", "#5e5651"), veins=1.0, dust=0.12, seed=5, cages=2, single=11)
    make(folder, "deadAsh", "Ground110", ("#232225", "#4a4746", "#726c67"), veins=0.25, dust=0.4, seed=23, cages=1, single=7)
