"""
Grounds of the war's own country, made from grounds the game has already (`art/ground.py`): the same strokes, laid on a ramp of drained colours.
Ploughed land has its furrows pressed into it, running up the picture.

	<python> -B art/ground_worn.py [<id> ...]

Writes public/textures/ground/<id>.jpg, _h.jpg and _n.png. Needs numpy and ImageMagick's `magick`
"""

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from ground import OUT, read, write  # noqa: E402

# id: made of, its ramp from dark to light, how much of the first picture's own light is kept, furrows across it, how much of its relief
WORN = {
    "stubble": ("goldGrass", ("#3a372e", "#6f6751", "#a0957a"), 0.95, 0, 0.8),
    "plough": ("tidalMud", ("#211d1a", "#453b32", "#6d6052"), 0.7, 8, 0.7),
    "wetFlags": ("saltFlags", ("#202429", "#484c50", "#7b7e7e"), 0.95, 0, 1.0),
    "mudWay": ("path", ("#1f1b19", "#40382f", "#6b6053"), 0.9, 0, 0.8),
    "fenMud": ("tidalMud", ("#22252a", "#3b3b37", "#5a5850"), 0.75, 0, 0.45),
    "wetPlanks": ("planks", ("#1b191a", "#3f3a36", "#6c655c"), 0.95, 0, 1.0),
    "poorGrass": ("meadow", ("#26271f", "#45453a", "#6c695a"), 0.95, 0, 0.8),
}


def colour(code: str) -> np.ndarray:
    return np.array([int(code[i : i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)


def ridges(size: int, furrows: int) -> tuple[np.ndarray, np.ndarray]:
    """How high the furrows stand over a picture so many pixels across, and how they slope"""
    across = np.arange(size, dtype=np.float32) / size
    up = across[:, None]
    # (each wanders a little, and meets itself where the picture repeats)
    along = across[None, :] + 0.006 * np.sin(up * 2 * np.pi * 2) + 0.004 * np.sin(up * 2 * np.pi * 5 + 1)
    turn = along * 2 * np.pi * furrows
    return 0.5 + 0.5 * np.cos(turn), -np.sin(turn)


def make(name: str) -> None:
    source, ramp, contrast, furrows, relief = WORN[name]
    light = read(OUT / f"{source}.jpg", 3) @ np.array([0.3, 0.59, 0.11], np.float32)
    low, high = np.percentile(light, (2, 98))
    light = np.clip((light - low) / (high - low), 0, 1)
    height = read(OUT / f"{source}_h.jpg", 1)[..., 0]
    normal = read(OUT / f"{source}_n.png", 3)
    normal[..., :2] = 0.5 + (normal[..., :2] - 0.5) * relief
    light = 0.5 + (light - 0.5) * contrast
    if furrows:
        light = np.clip(light * 0.55 + ridges(light.shape[0], furrows)[0] * 0.5 - 0.05, 0, 1)
        height = np.clip(height * 0.35 + ridges(height.shape[0], furrows)[0] * 0.6, 0, 1)
        normal[..., 0] = np.clip(normal[..., 0] - ridges(normal.shape[0], furrows)[1] * 0.22, 0, 1)
    dark, middle, pale = (colour(code) for code in ramp)
    share = light[..., None]
    picture = np.where(share < 0.5, dark + (middle - dark) * share * 2, middle + (pale - middle) * (share * 2 - 1))
    write(OUT / f"{name}.jpg", picture, "-quality", "88")
    write(OUT / f"{name}_h.jpg", height, "-quality", "85")
    write(OUT / f"{name}_n.png", normal)
    print(name, np.round(picture.mean((0, 1)), 2))


if __name__ == "__main__":
    for each in sys.argv[1:] or WORN:
        make(each)
