"""
The game's ground pictures, made from ambientCG's photographed materials (CC0, https://ambientcg.com).

A photograph of gravel beside a painted figure looks like two games. So each set is brought to one world here:

	1. evened     the large light and dark patches of the photograph are taken out, so that no repeat shows from above
	2. painted    small noise is smoothed into strokes, with edges kept (a Kuwahara filter)
	3. graded     its lightness is laid on a ramp of three chosen colours: cool shadow, colour, warm light
	4. shaded     the hollows (its height and occlusion) go deeper and cooler, the tops warmer
	5. dressed    what the photograph has none of: petals, embers in the cracks, salt in the joints

Each ground gives four pictures into public/textures/ground:

	<id>.jpg      colour
	<id>_h.jpg    height, which the borders of two grounds blend by
	<id>_n.png    normals (x right, y up the picture)

Run it with a Python that has numpy (Blender's own does), and ImageMagick's `magick` to read and write pictures:

	<python> -I art/ground.py <folder of the downloaded sets> [<id> ...]

where the folder has one folder a set, named as ambientCG names it, with its 1K JPG pictures.
"""

import subprocess
import sys
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

SIZE = 1024
OUT = Path(__file__).resolve().parent.parent / "public" / "textures" / "ground"

# --- pictures ---------------------------------------------------------------------------------------------------------


def read(path: Path, channels: int) -> np.ndarray:
    """A picture as numbers 0..1, SIZE across; one that is not square is repeated until it is"""
    size = subprocess.run(["magick", "identify", "-format", "%w %h", str(path)], capture_output=True, check=True)
    width, height = (int(n) for n in size.stdout.split())
    kind = "rgb" if channels == 3 else "gray"
    raw = subprocess.run(["magick", str(path), "-depth", "8", f"{kind}:-"], capture_output=True, check=True).stdout
    pixels = np.frombuffer(raw, np.uint8).reshape(height, width, channels).astype(np.float32) / 255
    if width < height:
        pixels = np.tile(pixels, (1, round(height / width), 1))
    if height < width:
        pixels = np.tile(pixels, (round(width / height), 1, 1))
    return pixels[:SIZE, :SIZE]


def write(path: Path, pixels: np.ndarray, *options: str) -> None:
    """Writes a picture of numbers 0..1"""
    kind = "rgb" if pixels.ndim == 3 else "gray"
    raw = (np.clip(pixels, 0, 1) * 255 + 0.5).astype(np.uint8).tobytes()
    size = f"{pixels.shape[1]}x{pixels.shape[0]}"
    subprocess.run(["magick", "-size", size, "-depth", "8", f"{kind}:-", *options, str(path)], input=raw, check=True)


# --- filters, all of which wrap round the edges, as the pictures repeat ------------------------------------------------


def blur(pixels: np.ndarray, radius: float) -> np.ndarray:
    """A soft blur, made in the picture's waves: it wraps by itself, and is as quick for a wide one"""
    across = np.fft.fftfreq(pixels.shape[1])
    down = np.fft.fftfreq(pixels.shape[0])
    keep = np.exp(-2 * (np.pi * radius) ** 2 * (across[None, :] ** 2 + down[:, None] ** 2))
    if pixels.ndim == 3:
        keep = keep[..., None]
    waves = np.fft.fft2(pixels, axes=(0, 1))
    return np.fft.ifft2(waves * keep, axes=(0, 1)).real.astype(np.float32)


def box(pixels: np.ndarray, side: int) -> np.ndarray:
    """The mean of the square of `side` pixels that starts at each pixel"""
    summed = pixels
    for axis in (0, 1):
        total = np.zeros_like(summed)
        for step in range(side):
            total += np.roll(summed, -step, axis)
        summed = total / side
    return summed


def strokes(pixels: np.ndarray, radius: int) -> np.ndarray:
    """A Kuwahara filter: each pixel takes the mean of whichever square beside it is the calmest, as a brush would"""
    if radius < 1:
        return pixels
    side = radius + 1
    light = pixels.mean(axis=2)
    mean = box(pixels, side)
    spread = box(light * light, side) - box(light, side) ** 2
    best = np.full(light.shape, np.inf, np.float32)
    painted = np.zeros_like(pixels)
    for down in (0, radius):
        for right in (0, radius):
            here = np.roll(spread, (down, right), (0, 1))
            calmer = here < best
            best = np.where(calmer, here, best)
            painted = np.where(calmer[..., None], np.roll(mean, (down, right), (0, 1)), painted)
    return painted


def spread(values: np.ndarray, low: float = 2, high: float = 98) -> np.ndarray:
    """Values stretched to fill 0..1, but for the few that stand out"""
    bottom, top = np.percentile(values, (low, high))
    return np.clip((values - bottom) / max(top - bottom, 1e-4), 0, 1)


def smooth(low: float, high: float, values: np.ndarray) -> np.ndarray:
    along = np.clip((values - low) / (high - low), 0, 1)
    return along * along * (3 - 2 * along)


def mix(a: np.ndarray, b: np.ndarray, share: np.ndarray) -> np.ndarray:
    return a + (b - a) * share[..., None]


def colour(code: str) -> np.ndarray:
    """`#rrggbb` as numbers"""
    return np.array([int(code[i : i + 2], 16) for i in (1, 3, 5)], np.float32) / 255


# --- what is laid over a photograph ------------------------------------------------------------------------------------


def scattered(count: int, seed: int, length: tuple[float, float], breadth: float) -> tuple[np.ndarray, np.ndarray]:
    """Small leaf shapes strewn over the picture: how much of one is at each pixel, and a number of its own 0..1"""
    dice = np.random.default_rng(seed)
    cover = np.zeros((SIZE, SIZE), np.float32)
    number = np.zeros((SIZE, SIZE), np.float32)
    reach = int(length[1]) + 2
    down, right = np.mgrid[-reach : reach + 1, -reach : reach + 1].astype(np.float32)
    for _ in range(count):
        turn = dice.uniform(0, np.pi * 2)
        long = dice.uniform(*length)
        wide = long * breadth * dice.uniform(0.7, 1.2)
        along = (right * np.cos(turn) + down * np.sin(turn)) / long
        aside = (down * np.cos(turn) - right * np.sin(turn)) / wide
        leaf = smooth(1.15, 0.8, np.abs(aside) + along**2)
        rows = (np.arange(-reach, reach + 1) + dice.integers(SIZE)) % SIZE
        columns = (np.arange(-reach, reach + 1) + dice.integers(SIZE)) % SIZE
        place = np.ix_(rows, columns)
        cover[place] = np.maximum(cover[place], leaf)
        number[place] = np.where(leaf > 0.3, dice.uniform(), number[place])
    return cover, number


def petals(picture: np.ndarray, height: np.ndarray, _photo: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Fallen petals of the moth wood: rose, violet and pale"""
    cover, number = scattered(420, 7, (7, 13), 0.55)
    shades = [colour("#c77bd0"), colour("#8f6fe0"), colour("#e6b4dc"), colour("#6fd0c8")]
    shade = np.choose((number * 3.999).astype(int)[..., None], [np.broadcast_to(s, picture.shape) for s in shades])
    shade = shade * (0.75 + 0.35 * height[..., None])
    return mix(picture, shade, cover * 0.85), np.maximum(height, cover * 0.9)


def leaves(picture: np.ndarray, height: np.ndarray, _photo: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Last year's leaves"""
    cover, number = scattered(520, 11, (10, 19), 0.42)
    shades = [colour("#8a5a2c"), colour("#a9742f"), colour("#6e4a30"), colour("#7f7a35")]
    shade = np.choose((number * 3.999).astype(int)[..., None], [np.broadcast_to(s, picture.shape) for s in shades])
    shade = shade * (0.65 + 0.5 * height[..., None])
    return mix(picture, shade, cover * 0.8), np.maximum(height, cover * 0.85)


def embers(picture: np.ndarray, height: np.ndarray, photo: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """The fire under a cracked crust: the photograph's pale veins, lit from below"""
    light = photo.mean(axis=2)
    vein = smooth(0.45, 0.9, spread(light - blur(light, 14), 5, 99.3))
    around = np.clip(blur(vein, 9) * 2.2, 0, 1)
    glowing = mix(picture, np.broadcast_to(colour("#a32a12"), picture.shape), around * 0.75)
    glowing = mix(glowing, np.broadcast_to(colour("#ff9a2e"), picture.shape), vein)
    return glowing, height * (1 - 0.7 * vein)


def salt(picture: np.ndarray, height: np.ndarray, _photo: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Salt and sand blown into the joints"""
    joint = smooth(0.42, 0.18, blur(height, 1.5))
    return mix(picture, np.broadcast_to(colour("#cfc3a2"), picture.shape), joint * 0.7), height


# --- the grounds -------------------------------------------------------------------------------------------------------


@dataclass
class Ground:
    #: ambientCG's name of the set
    source: str
    #: its shadows, its colour, its lights
    ramp: tuple[str, str, str]
    #: how much of the photograph's own hues stay, 0..1
    own: float = 0.3
    #: how wide a brush paints it, in pixels
    brush: int = 3
    #: how much of the photograph's lights and darks stay about its middle
    contrast: float = 0.8
    #: how deep its hollows are shaded
    hollows: float = 0.5
    #: how strong its normals are
    relief: float = 1.0
    #: what is laid over it
    dress: list = field(default_factory=list)


GROUNDS: dict[str, Ground] = {
    # the salt coast
    "seaSand": Ground("Ground093C", ("#b08d62", "#dcc08d", "#f6e5b9"), own=0.2, contrast=0.7, relief=1.6),
    "wetSand": Ground("Ground055S", ("#6b5a49", "#92795a", "#b59d77"), own=0.1, contrast=0.6, relief=1.5),
    "shingle": Ground("Rocks022", ("#4d5662", "#98958c", "#e6dcc6"), own=0.45, brush=2, contrast=0.9),
    "tidalMud": Ground("Ground050", ("#46473f", "#71684f", "#9a8c68"), own=0.2, contrast=0.8, relief=1.4),
    "saltFlags": Ground("PavingStones070", ("#5d6570", "#a9a594", "#ddd5bd"), own=0.25, contrast=0.8, dress=[salt]),
    "planks": Ground("Planks012", ("#41352e", "#85705a", "#b9a383"), own=0.2, contrast=0.85, relief=1.3),
    # the high grass
    "meadow": Ground("Ground037", ("#3a5a2a", "#6d9434", "#a9bf52"), own=0.2, contrast=0.75, relief=1.2),
    "lushGrass": Ground("Grass001", ("#2c5230", "#4f8433", "#8db148"), own=0.15, contrast=0.85),
    "goldGrass": Ground("Grass004", ("#7d5f28", "#c19a3f", "#ecd077"), own=0.15, contrast=0.85),
    "path": Ground("Ground067", ("#5f4535", "#94704c", "#c6a273"), own=0.25, contrast=0.75, relief=1.2),
    # the moth wood
    "forestFloor": Ground("Ground023", ("#2f2a2e", "#5a4938", "#93744b"), own=0.35, contrast=0.85, dress=[leaves]),
    "moss": Ground("Ground068", ("#254238", "#4a7a3c", "#8cab4a"), own=0.1, contrast=0.8, relief=1.2),
    "nightSoil": Ground("Ground085", ("#2b2440", "#4d3f63", "#7e6a92"), own=0.15, contrast=0.8, dress=[petals]),
    # the kiln mountains
    "snow": Ground("Snow006", ("#a3b8d6", "#dbe6f2", "#fdfbf5"), own=0.05, contrast=0.6, hollows=0.3, relief=1.6),
    "troddenSnow": Ground("Snow014", ("#7486a3", "#bccbdc", "#eef0f0"), own=0.15, contrast=0.8, relief=1.6),
    "snowPatches": Ground("Snow015", ("#3c4148", "#8a93a0", "#f4f6f8"), own=0.1, contrast=1.0),
    "ice": Ground("Ice003", ("#2f6484", "#6fa9c2", "#e2f5fa"), own=0.15, contrast=0.9, hollows=0.1),
    "ash": Ground("Ground101", ("#57545e", "#8a8488", "#bdb3ab"), own=0.05, contrast=0.7, hollows=0.25, relief=1.8),
    "cinder": Ground("Gravel043", ("#262430", "#4b454d", "#85797a"), own=0.1, brush=2, contrast=0.9),
    "warmBasalt": Ground("Rock058", ("#1f1c28", "#3d3841", "#6a5f64"), own=0.1, contrast=0.8, dress=[embers]),
    "scree": Ground("Ground108", ("#3f3d45", "#77706a", "#b8ac99"), own=0.25, contrast=0.9),
    # the faces of cliffs
    "chalk": Ground("Rock050", ("#8595a5", "#d6d0bd", "#fbf4df"), own=0.1, contrast=0.85),
    "brownStrata": Ground("Rock051", ("#53382c", "#a0714b", "#dcb07c"), own=0.15, contrast=0.85),
    "basalt": Ground("Rock030", ("#26252f", "#504c56", "#8e8688"), own=0.15, contrast=0.9),
    "mossyRock": Ground("Rock063", ("#313a3a", "#6b7258", "#a8a97c"), own=0.4, contrast=0.85),
    "snowRock": Ground("Rock028", ("#39404f", "#747d8c", "#d3dae2"), own=0.1, contrast=0.9),
}


def make(name: str, ground: Ground, sets: Path) -> None:
    folder = sets / ground.source

    def picture(kind: str, channels: int, otherwise: float) -> np.ndarray:
        path = folder / f"{ground.source}_1K-JPG_{kind}.jpg"
        if path.exists():
            return read(path, channels)
        return np.full((SIZE, SIZE, channels), otherwise, np.float32)

    photo = picture("Color", 3, 0.5)
    height = spread(picture("Displacement", 1, 0.5)[..., 0], 0.5, 99.5)
    hollow = 1 - picture("AmbientOcclusion", 1, 1.0)[..., 0]

    # evened: what is lighter or darker over a quarter of the picture is not the ground's, but the day's
    wide = blur(photo, SIZE / 14)
    even = photo - (wide - wide.mean(axis=(0, 1))) * 0.8
    # painted
    paint = strokes(even, ground.brush)
    paint = paint * 0.8 + even * 0.2
    # graded: its lightness about the middle, laid on the ramp; its own hues let through by a share
    light = 0.5 + (spread(paint @ np.array([0.3, 0.59, 0.11], np.float32), 1, 99) - 0.5) * ground.contrast
    shadow, middle, top = (np.broadcast_to(colour(code), paint.shape) for code in ground.ramp)
    graded = np.where(light[..., None] < 0.5, mix(shadow, middle, light * 2), mix(middle, top, light * 2 - 1))
    hue = paint - paint.mean(axis=2, keepdims=True)
    hue = hue - hue.mean(axis=(0, 1))
    graded = graded + hue * ground.own * 1.6
    # shaded
    depth = np.clip(spread(hollow, 5, 99) * 0.6 + (1 - height) ** 2 * 0.4, 0, 1) * ground.hollows
    graded = graded * (1 - depth[..., None] * np.array([0.62, 0.52, 0.4], np.float32))
    # dressed
    for dress in ground.dress:
        graded, height = dress(graded, height, photo)

    normals = picture("NormalGL", 3, 0.5) * 2 - 1
    normals = strokes(normals, 1)
    normals[..., :2] *= ground.relief
    normals[..., 2] = np.maximum(normals[..., 2], 0.2)
    normals /= np.linalg.norm(normals, axis=2, keepdims=True)

    write(OUT / f"{name}.jpg", graded, "-quality", "90")
    write(OUT / f"{name}_h.jpg", height, "-resize", "512x512", "-quality", "88")
    # in 64 steps, which no eye tells from 256 and a file is half as large with
    write(OUT / f"{name}_n.png", np.round((normals * 0.5 + 0.5) * 63.75) / 63.75, "-define", "png:compression-level=9")
    print(name, "from", ground.source)


def main() -> None:
    sets = Path(sys.argv[1])
    wanted = sys.argv[2:] or list(GROUNDS)
    OUT.mkdir(parents=True, exist_ok=True)
    for name in wanted:
        make(name, GROUNDS[name], sets)


if __name__ == "__main__":
    main()
