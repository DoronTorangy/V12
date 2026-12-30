"""
What the interface is made of: the stuffs of each people, and the way they are laid, worn and lit. The frames (`frames.py`), the loading
screens, the scroll and the trophies are all cut from these, so that they come out of one world.

A picture is a `Sheet`: for every pixel a colour, a height (in pixels, so that light and shadow fall right), how much it shines, whether it is
metal, what glows by itself, and whether anything is there at all. One lays stuffs on it inside a shape (`put`), presses into it (`sink`),
stains it, and has it lit (`lit`): the light always from the top left, what lies high throws its shadow over what lies low.

A shape is a distance: an array that is negative inside, zero on the edge and positive outside, in pixels (`rect`, `disc`, `line`, `ragged`).
A stuff is a function that paints the whole sheet and is kept only inside the shape (`planks`, `iron`, `rope`, `clay`, `hide`, `felt`, `bone`,
`silk`, `cloth`, `paper`, `flesh`, `slag`); `board(people, sheet)` and `sheet_of(people, sheet)` choose the right one.

The grain comes from the game's own surfaces (`public/textures/surfaces`, drawn by `art/scenery/surfaces.py`), the rest from noise. Nothing
photographed, nothing downloaded. Runs on any Python with numpy, Blender's own for one, and ImageMagick's `magick` to read and write:

	from stuffs import Sheet, rect, planks, iron, lit, save
"""
import subprocess
from dataclasses import dataclass
from functools import cache
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SURFACES = ROOT / 'public' / 'textures' / 'surfaces'
OUT = ROOT / 'public' / 'images' / 'ui'

PEOPLES = ('brinehold', 'coldforge', 'windhollow', 'mothveil', 'dreadmarrow', 'oak')

# ------------------------------------------------------------------ colours


def colour(code):
	"""`#rrggbb` as three numbers 0..1"""
	return np.array([int(code[i : i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)


def ramp(t, *codes):
	"""The colours of `codes` from dark to light, taken at `t` (0..1)"""
	stops = np.stack([colour(code) for code in codes])
	at = np.clip(t, 0, 1) * (len(codes) - 1)
	low = np.minimum(at.astype(int), len(codes) - 2)
	part = (at - low)[..., None]
	return stops[low] * (1 - part) + stops[low + 1] * part


def mix(a, b, much):
	much = np.asarray(much, np.float32)
	if np.ndim(a) == 3 or np.ndim(b) == 3:
		much = much[..., None] if much.ndim == 2 else much
	return a * (1 - much) + b * much


def smooth(t, low=0.0, high=1.0):
	"""0 below `low`, 1 above `high`, eased between; `low` may be the greater"""
	t = np.clip((t - low) / (high - low), 0, 1)
	return t * t * (3 - 2 * t)


# ------------------------------------------------------------------ noise


def _spline(size, cells):
	"""How much each of the grid's values counts at each of `size` pixels, `cells` pixels apart (a cubic B-spline)"""
	at = np.arange(size, dtype=np.float32) / cells
	first = np.floor(at).astype(int)
	t = at - first
	weights = np.stack([(1 - t) ** 3, 3 * t**3 - 6 * t**2 + 4, -3 * t**3 + 3 * t**2 + 3 * t + 1, t**3]) / 6
	table = np.zeros((size, first[-1] + 4), np.float32)
	for k in range(4):
		table[np.arange(size), first + k] = weights[k]
	return table


def noise(shape, cells, seed, octaves=4, rough=0.5):
	"""Clouds about -1 to 1, the largest `cells` pixels wide (one number, or across and down)"""
	high, wide = shape
	across, down = cells if isinstance(cells, tuple) else (cells, cells)
	total, much, whole = np.zeros(shape, np.float32), 1.0, 0.0
	for octave in range(octaves):
		if min(across, down) < 1.5:
			break
		columns, rows = _spline(wide, across), _spline(high, down)
		grid = np.random.default_rng(seed * 101 + octave).normal(size=(rows.shape[1], columns.shape[1])).astype(np.float32)
		total += rows @ grid @ columns.T * much
		whole += much * 0.55
		much *= rough
		across, down = across / 2, down / 2
	return total / whole


def places(shape):
	"""x and y of every pixel"""
	return np.meshgrid(np.arange(shape[1], dtype=np.float32), np.arange(shape[0], dtype=np.float32))


def cells(shape, size, seed, wander=0.0, x=None, y=None):
	"""Cells about `size` pixels wide: how far to the edge between two of them (0 on it), and a number 0..1 for each"""
	if x is None:
		x, y = places(shape)
	if wander:
		x = x + noise(shape, size * 0.7, seed + 7, 3) * wander
		y = y + noise(shape, size * 0.7, seed + 8, 3) * wander
	u, v = x / size, y / size
	i, j = np.floor(u).astype(int), np.floor(v).astype(int)
	rows, columns = int(j.max()) + 4, int(i.max()) + 4
	low_i, low_j = int(i.min()) - 2, int(j.min()) - 2
	r = np.random.default_rng(seed)
	points = r.random((rows - low_j, columns - low_i, 3)).astype(np.float32)
	near, next_, mark = np.full(shape, 9.0, np.float32), np.full(shape, 9.0, np.float32), np.zeros(shape, np.float32)
	for dj in (-1, 0, 1):
		for di in (-1, 0, 1):
			point = points[j + dj - low_j, i + di - low_i]
			far = np.hypot(i + di + 0.1 + point[..., 0] * 0.8 - u, j + dj + 0.1 + point[..., 1] * 0.8 - v)
			closer = far < near
			next_ = np.where(closer, near, np.minimum(next_, far))
			mark = np.where(closer, point[..., 2], mark)
			near = np.where(closer, far, near)
	return (next_ - near) * size, mark


def blur(field, radius):
	"""A soft blur that does not wrap: three boxes one after another"""
	side = max(1, int(round(radius)))
	for axis in (0, 1):
		pad = [(0, 0)] * field.ndim
		pad[axis] = (side + 1, side)
		for _ in range(3):
			total = np.cumsum(np.pad(field, pad, mode='edge'), axis=axis, dtype=np.float64)
			ends = [slice(None)] * field.ndim
			starts = [slice(None)] * field.ndim
			ends[axis], starts[axis] = slice(2 * side + 1, None), slice(None, -(2 * side + 1))
			field = ((total[tuple(ends)] - total[tuple(starts)]) / (2 * side + 1)).astype(np.float32)
	return field


# ------------------------------------------------------------------ the game's surfaces


def read(path):
	"""A picture as numbers 0..1, with its transparency"""
	size = subprocess.run(['magick', 'identify', '-format', '%w %h', str(path)], capture_output=True, check=True).stdout.split()
	raw = subprocess.run(['magick', str(path), '-depth', '8', 'rgba:-'], capture_output=True, check=True).stdout
	return np.frombuffer(raw, np.uint8).reshape(int(size[1]), int(size[0]), 4).astype(np.float32) / 255


@cache
def surface(name):
	"""One of the game's surfaces: its light and dark round 0 and its height round 0, both about -1..1"""
	both = read(SURFACES / f'{name}.webp')
	half = both.shape[1] // 2
	light, height = both[:, :half, :3].mean(2), both[:, half:, 0]
	return tuple((each - each.mean()) / (each.std() * 2 + 1e-4) for each in (light, height))


def grain(name, x, y, size):
	"""A surface laid at `x`, `y` (arrays in pixels), one picture of it `size` pixels wide: its light and its height"""
	out = []
	for each in surface(name):
		high, wide = each.shape
		u, v = (x / size % 1) * wide, (y / size % 1) * high
		i, j = np.floor(u).astype(int), np.floor(v).astype(int)
		fu, fv = u - i, v - j
		i, j, right, low = i % wide, j % high, (i + 1) % wide, (j + 1) % high
		out.append((each[j, i] * (1 - fu) + each[j, right] * fu) * (1 - fv) + (each[low, i] * (1 - fu) + each[low, right] * fu) * fv)
	return out


# ------------------------------------------------------------------ shapes: distances, negative inside


def rect(shape, x0, y0, x1, y1, round_=0.0):
	x, y = places(shape)
	dx, dy = np.abs(x + 0.5 - (x0 + x1) / 2) - (x1 - x0) / 2 + round_, np.abs(y + 0.5 - (y0 + y1) / 2) - (y1 - y0) / 2 + round_
	return np.hypot(np.maximum(dx, 0), np.maximum(dy, 0)) + np.minimum(np.maximum(dx, dy), 0) - round_


def disc(shape, x, y, radius):
	px, py = places(shape)
	return np.hypot(px + 0.5 - x, py + 0.5 - y) - radius


def line(shape, points, wide):
	"""A band `wide` pixels across along points: its distance, and how far along it each pixel lies"""
	px, py = places(shape)
	best, along, walked = np.full(shape, 1e6, np.float32), np.zeros(shape, np.float32), 0.0
	for (x0, y0), (x1, y1) in zip(points, points[1:]):
		dx, dy = x1 - x0, y1 - y0
		long = max(np.hypot(dx, dy), 1e-3)
		t = np.clip(((px - x0) * dx + (py - y0) * dy) / long**2, 0, 1)
		far = np.hypot(px - x0 - t * dx, py - y0 - t * dy)
		closer = far < best
		best, along = np.where(closer, far, best), np.where(closer, walked + t * long, along)
		walked += long
	return best - wide / 2, along


def poly(shape, points):
	"""A shape with corners at `points`"""
	px, py = places(shape)
	inside = np.zeros(shape, bool)
	far = np.full(shape, 1e6, np.float32)
	for (x0, y0), (x1, y1) in zip(points, points[1:] + points[:1]):
		dx, dy = x1 - x0, y1 - y0
		t = np.clip(((px - x0) * dx + (py - y0) * dy) / max(dx * dx + dy * dy, 1e-6), 0, 1)
		far = np.minimum(far, np.hypot(px - x0 - t * dx, py - y0 - t * dy))
		if y0 != y1:
			inside ^= ((y0 > py) != (y1 > py)) & (px < dx * (py - y0) / dy + x0)
	return np.where(inside, -far, far)


def ragged(d, seed, much=6.0, size=40.0, octaves=5):
	"""A shape with its edge bitten and torn: `much` pixels in and out"""
	return d + noise(d.shape, size, seed, octaves, 0.6) * much


def both(*shapes):
	"""What is inside all of them"""
	return np.maximum.reduce(shapes)


def any_of(*shapes):
	"""What is inside one of them at least"""
	return np.minimum.reduce(shapes)


def without(d, hole):
	return np.maximum(d, -hole)


# ------------------------------------------------------------------ the sheet


@dataclass
class Stuff:
	"""What is laid: its colour, its own relief in pixels, how much it shines (0..1) and how much of a metal it is"""

	colour: np.ndarray
	height: np.ndarray
	gloss: np.ndarray | float = 0.15
	metal: np.ndarray | float = 0.0


class Sheet:
	def __init__(self, wide, high):
		self.shape = (int(high), int(wide))
		self.colour = np.zeros((*self.shape, 3), np.float32)
		self.height = np.zeros(self.shape, np.float32)
		self.gloss = np.zeros(self.shape, np.float32)
		self.metal = np.zeros(self.shape, np.float32)
		self.glow = np.zeros((*self.shape, 3), np.float32)
		self.there = np.zeros(self.shape, np.float32)

	def put(self, stuff, d, z=0.0, edge=4.0, fall=None):
		"""Lays a stuff inside a shape at a height: its rim is rounded over `edge` pixels and falls by `fall` (as much when left out)"""
		inside = np.clip(0.5 - d, 0, 1)
		t = np.clip(-d / max(edge, 0.01), 0, 1)
		over = z - (edge if fall is None else fall) * (1 - np.sqrt(np.clip(1 - (1 - t) ** 2, 0, 1))) + stuff.height * smooth(t, 0, 0.6)
		self.colour = mix(self.colour, stuff.colour, inside)
		self.height = np.where(inside > 0.4, over, self.height).astype(np.float32)
		self.gloss = mix(self.gloss, stuff.gloss, inside).astype(np.float32)
		self.metal = mix(self.metal, stuff.metal, inside).astype(np.float32)
		self.glow = mix(self.glow, np.zeros(3, np.float32), inside)
		self.there = np.maximum(self.there, inside)
		return self

	def sink(self, d, deep, edge=4.0, dark=0.0):
		"""Presses a shape into what lies there; `dark` darkens its floor"""
		much = smooth(-d / max(edge, 0.01))
		self.height = self.height - much * deep
		if dark:
			self.colour = self.colour * (1 - much * dark)[..., None]
		return self

	def stain(self, code, much, gloss=None, thick=0.0):
		"""Colours what lies there: `much` 0..1 over the sheet"""
		much = np.clip(much, 0, 1).astype(np.float32)
		self.colour = mix(self.colour, colour(code) if isinstance(code, str) else code, much)
		if gloss is not None:
			self.gloss = mix(self.gloss, gloss, much)
		if thick:
			self.height = self.height + smooth(much, 0.1, 0.8) * thick
		return self

	def soak(self, code, much):
		"""The same as something thin that sinks in: what is under it shows through"""
		self.colour = mix(self.colour, self.colour * colour(code) * 2.1, np.clip(much, 0, 1).astype(np.float32))
		return self

	def shine(self, code, much):
		"""What glows by itself"""
		self.glow = self.glow + colour(code) * np.clip(much, 0, None)[..., None].astype(np.float32)
		return self


# ------------------------------------------------------------------ light

SUN = np.array([-0.52, -0.62, 0.59], np.float32)


def shifted(field, dx, dy):
	"""The field as seen `dx`, `dy` pixels away, its edge held"""
	high, wide = field.shape
	return field[np.clip(np.arange(high) + dy, 0, high - 1)][:, np.clip(np.arange(wide) + dx, 0, wide - 1)]


def shadows(height, reach=60, soft=0.35):
	"""How much of the sun reaches each pixel: none behind what stands between"""
	flat = np.hypot(SUN[0], SUN[1])
	dark, step = np.zeros_like(height), 1.5
	while step < reach:
		above = shifted(height, int(round(SUN[0] / flat * step)), int(round(SUN[1] / flat * step))) - height - step * SUN[2] / flat
		dark = np.maximum(dark, np.clip(above / (1.2 + step * soft), 0, 1))
		step *= 1.22
	return 1 - dark


def lit(sheet, sun=1.0, sky=0.5, ground=None, deep=1.0, warm='#fff0da', cool='#8fa0b8'):
	"""
	The sheet under its light, as a picture with transparency (`ground` False: no shadow of its own round it). `deep` is how dark hollows get
	"""
	h = np.where(sheet.there > 0.4, sheet.height, -6).astype(np.float32)
	gy, gx = np.gradient(h)
	size = np.sqrt(gx * gx + gy * gy + 1)
	nx, ny, nz = -gx / size, -gy / size, 1 / size
	facing = np.clip(nx * SUN[0] + ny * SUN[1] + nz * SUN[2], 0, 1)
	reach = shadows(h)
	hollow = np.ones_like(h)
	for radius, much in ((3, 0.30), (10, 0.5), (34, 0.55)):
		hollow *= np.exp(-deep * much * np.clip(blur(h, radius) - h, 0, None) / (radius * 0.45 + 1))
	# (what looks up the picture sees the sky, what looks down it the dark)
	open_ = np.clip(0.62 - ny * 0.45 - nx * 0.18, 0, 1.2) * hollow
	base = np.clip(sheet.colour, 0, 1) ** 2.2
	light = colour(warm) ** 2.2 * (facing * reach * 1.55 * sun)[..., None] + colour(cool) ** 2.2 * (open_ * sky * 1.5)[..., None]
	half = SUN + np.array([0, 0, 1], np.float32)
	half /= np.linalg.norm(half)
	glint = np.clip(nx * half[0] + ny * half[1] + nz * half[2], 0, 1)
	gloss = np.clip(sheet.gloss, 0, 1)
	sharp = 6 + gloss * 90
	spark = glint**sharp * gloss * (0.12 + gloss) * reach * 0.9 * sun
	# (metal throws back a sky that is bright above and dark below)
	mirror = smooth(-ny * 1.6 - nx * 0.9 + 0.15) * hollow * gloss
	own = mix(np.ones(3, np.float32), np.clip(base * 3.2, 0, 1.4), sheet.metal)
	seen = base * light * (1 - 0.45 * sheet.metal[..., None]) + own * (spark + mirror * sheet.metal * 0.32)[..., None]
	seen = seen + sheet.glow
	seen = seen / (1 + np.clip(seen.max(2, keepdims=True) - 0.75, 0, None) * 0.55)
	picture = np.clip(seen, 0, 1) ** (1 / 2.2)
	there = sheet.there
	if ground is not False:
		# its shadow on whatever it lies on, down and to the right
		cast = shifted(blur(there, 7), -5, -8) * 0.72
		whole = there + cast * (1 - there)
		picture = picture * (there / np.maximum(whole, 1e-4))[..., None]
		there = whole
	return np.concatenate([picture, there[..., None]], 2)


def save(picture, name, quality=86, folder=OUT, size=None):
	"""Writes a picture (three or four numbers a pixel) as WebP under `public/images/ui`; `size` '50%' makes it smaller"""
	path = Path(folder) / name
	path.parent.mkdir(parents=True, exist_ok=True)
	bytes_ = (np.clip(picture, 0, 1) * 255 + 0.5).astype(np.uint8)
	kind = 'rgba' if picture.shape[2] == 4 else 'rgb'
	options = ['-filter', 'Lanczos', '-resize', size] if size else []
	about = ['-define', 'webp:method=6', '-define', 'webp:alpha-quality=90', '-quality', str(quality)] if path.suffix == '.webp' else []
	command = ['magick', '-size', f'{picture.shape[1]}x{picture.shape[0]}', '-depth', '8', f'{kind}:-', *options, *about, str(path)]
	subprocess.run(command, input=bytes_.tobytes(), check=True)
	print(f'{path.relative_to(ROOT) if path.is_relative_to(ROOT) else path}  {path.stat().st_size // 1024} KB')


# ------------------------------------------------------------------ stuffs


def planks(shape, seed=1, wide=44, colours=('#0f0c0b', '#2a211b', '#4d4035'), upright=False, gap=3.0, wet=0.3, size=420, off=0.0, long=620):
	"""Boards beside each other, `wide` pixels each, their joints open; tarred ship's timber as it is"""
	x, y = places(shape)
	if upright:
		x, y = y, x
	y = y + off + noise(shape, 300, seed + 3, 2) * 1.5
	row = np.floor(y / wide).astype(int)
	r = np.random.default_rng(seed)
	many = r.random((abs(int(row.max())) + abs(int(row.min())) + 3, 4))
	own = many[row - row.min()]
	x = x + own[..., 0] * 4000
	to_edge = np.minimum(y % wide, wide - y % wide)
	butt = np.minimum((x % long), long - x % long)
	light, relief = grain('wood', x, y % wide + own[..., 1] * 700, size)
	fine = noise(shape, (90, 3) if not upright else (3, 90), seed + 1, 3)
	tone = 0.42 + light * 0.15 + fine * 0.10 + (own[..., 2] - 0.5) * 0.34 + noise(shape, 170, seed + 2, 4) * 0.13
	joint = smooth(np.minimum(to_edge, butt), 0, gap)
	tone = tone * (0.45 + 0.55 * smooth(np.minimum(to_edge, butt), 0, gap * 3.5)) + 0.10 * smooth(to_edge, gap * 2.2, gap) * smooth(noise(shape, 26, seed + 9, 3), 0.1, 0.9)
	# (each board is a little cupped, and stands a little higher or lower than the next)
	height = relief * 1.5 + fine * 0.6 + (own[..., 3] - 0.5) * 3 - (1 - joint) * 6 - ((y % wide) / wide - 0.5) ** 2 * 5
	return Stuff(ramp(tone, *colours), height.astype(np.float32), np.clip(wet + relief * 0.12, 0, 1))


def timber(shape, seed=1, colours=('#120e0c', '#33281f', '#5e4e3e'), upright=False, size=520, wet=0.2, off=0.0):
	"""One great beam: grain along it, long checks where it split as it dried"""
	x, y = places(shape)
	if upright:
		x, y = y, x
	bend = noise(shape, 260, seed + 1, 3) * 7
	light, relief = grain('wood', x + seed * 137, y + bend + off, size)
	fine = noise(shape, (140, 3) if not upright else (3, 140), seed + 2, 3)
	check = smooth(noise(shape, (240, 9) if not upright else (9, 240), seed + 5, 3), 0.95, 1.5)
	tone = 0.45 + light * 0.15 + fine * 0.11 + noise(shape, 150, seed + 4, 4) * 0.16 - check * 0.4
	return Stuff(ramp(tone, *colours), (relief * 1.6 + fine * 0.8 - check * 5).astype(np.float32), np.clip(wet + relief * 0.1, 0, 1))


def iron(shape, seed=1, rust=0.5, colours=('#15161a', '#30323a', '#55575f'), hammered=1.0):
	"""Forged iron: beaten, scratched bright at its edges, rust in clouds that eat into it"""
	beaten = noise(shape, 26, seed, 2)
	scratch = noise(shape, (60, 2), seed + 1, 2) * 0.5 + noise(shape, (2, 90), seed + 2, 2) * 0.4
	tone = 0.42 + beaten * 0.10 + scratch * 0.10 + noise(shape, 120, seed + 3, 4) * 0.12
	eaten = smooth(noise(shape, 70, seed + 4, 6, 0.62) + rust * 1.5 - 1.05, 0, 0.7)
	pits = np.clip(noise(shape, 5, seed + 5, 2), 0, None)
	flakes = noise(shape, 12, seed + 6, 4, 0.7)
	oxide = ramp(0.45 + flakes * 0.22 + noise(shape, 40, seed + 7, 3) * 0.12, '#1d0f0a', '#4f2614', '#7d4423', '#96613a')
	height = beaten * 1.5 * hammered + scratch * 0.35 - pits * 0.6 + eaten * (flakes * 1.3 - 0.8)
	return Stuff(mix(ramp(tone, *colours), oxide, eaten * 0.9), height.astype(np.float32), np.clip(0.62 - eaten * 0.5 + scratch * 0.12, 0.05, 1), 0.95 - eaten * 0.85)


def bronze(shape, seed=1):
	"""Sea bronze: dark, green where the water stood, brass left where hands or ropes rub"""
	base = iron(shape, seed, 0.15, ('#1a1a14', '#3d3926', '#6d6440'))
	green = smooth(noise(shape, 46, seed + 21, 6, 0.6) + 0.15, 0, 0.8)
	salts = ramp(0.45 + noise(shape, 9, seed + 22, 4, 0.7) * 0.25, '#0f2a28', '#235048', '#4f7f6e')
	return Stuff(mix(base.colour, salts, green * 0.85), base.height + green * noise(shape, 8, seed + 23, 3) * 1.1, base.gloss * (1 - green * 0.7), 0.9 - green * 0.75)


def rope(sheet, points, thick=16, seed=1, z=0.0, colours=('#17120e', '#43382b', '#75674f'), turn=1.5):
	"""A laid rope along points: three strands round each other"""
	d, along = line(sheet.shape, points, thick)
	x, y = places(sheet.shape)
	# (which side of it one is on, from how the distance turns)
	side = _side(sheet.shape, points) / (thick / 2)
	phase = (along / (thick * turn) - np.clip(side, -1, 1) * 0.42) % 1
	strand = np.sqrt(np.clip(1 - (phase * 2 - 1) ** 2, 0, 1))
	fibre = noise(sheet.shape, 3, seed, 2) * 0.12 + noise(sheet.shape, 40, seed + 1, 3) * 0.16
	round_ = np.sqrt(np.clip(1 - np.clip(side, -1, 1) ** 2, 0, 1))
	stuff = Stuff(ramp(0.1 + strand * 0.42 + fibre * 1.5 + noise(sheet.shape, 70, seed + 2, 4) * 0.16, *colours), (strand * thick * 0.16 + fibre * 2).astype(np.float32), 0.08)
	return sheet.put(stuff, d - strand * thick * 0.07, z + round_ * 0, thick * 0.5)


def _side(shape, points):
	px, py = places(shape)
	best, side = np.full(shape, 1e6, np.float32), np.zeros(shape, np.float32)
	for (x0, y0), (x1, y1) in zip(points, points[1:]):
		dx, dy = x1 - x0, y1 - y0
		long = max(np.hypot(dx, dy), 1e-3)
		t = np.clip(((px - x0) * dx + (py - y0) * dy) / long**2, 0, 1)
		far = np.hypot(px - x0 - t * dx, py - y0 - t * dy)
		closer = far < best
		best, side = np.where(closer, far, best), np.where(closer, ((px - x0) * dy - (py - y0) * dx) / long, side)
	return side


def clay(shape, seed=1, size=190, colours=('#1d1512', '#4a342a', '#7c5a47'), cracks=2.4):
	"""Fired clay, burnt unevenly: few large plates, cracks between them that run out and begin again. The cracks come beside it (`Stuff`, how cracked)"""
	far, own = cells(shape, size, seed, wander=size * 0.16)
	finer, _ = cells(shape, size * 0.45, seed + 1, wander=size * 0.1)
	breaks = smooth(noise(shape, size * 0.8, seed + 2, 3), -0.35, 0.25)
	crack = smooth(far, cracks * 1.8, cracks * 0.3) * breaks
	hair = smooth(finer, 1.8, 0.2) * smooth(noise(shape, size * 0.5, seed + 3, 3), 0.25, 0.7)
	light, relief = grain('plaster', *places(shape), 380)
	tone = 0.5 + (own - 0.5) * 0.22 + noise(shape, 200, seed + 4, 4) * 0.2 + light * 0.06 + noise(shape, 4, seed + 5, 2) * 0.05
	soot = smooth(noise(shape, 260, seed + 6, 4), 0.0, 0.9)
	painted = mix(ramp(tone, *colours), colour('#17120f'), soot * 0.62)
	painted = painted * (1 - np.clip(crack * 0.85 + hair * 0.5, 0, 0.92))[..., None]
	height = (own - 0.5) * 4 + relief * 0.8 + noise(shape, 30, seed + 7, 3) * 0.8 - crack * 8 - hair * 2
	return Stuff(painted, height.astype(np.float32), 0.16 + 0.1 * relief), crack


def slag(shape, seed=1):
	"""What runs out of a furnace and sets: black glass with blisters"""
	flow = noise(shape, 60, seed, 4, 0.55)
	blister, _ = cells(shape, 22, seed + 1, 4)
	tone = 0.35 + flow * 0.2 + noise(shape, 6, seed + 2, 2) * 0.06
	return Stuff(ramp(tone, '#0c0b0d', '#262327', '#48414a'), (flow * 5 + np.minimum(blister, 7) * 0.35).astype(np.float32), np.clip(0.55 + flow * 0.2, 0, 1), 0.25)


def hide(shape, seed=1, colours=('#2a1b12', '#5f4430', '#8d6e50'), size=300):
	"""A tanned hide: wrinkles, scars, darker toward where it was handled"""
	x, y = places(shape)
	pores, own = cells(shape, 9, seed, 3)
	folds = np.abs(noise(shape, (130, 70), seed + 1, 4, 0.6))
	tone = 0.5 + noise(shape, size, seed + 2, 5, 0.6) * 0.28 + (own - 0.5) * 0.04 - smooth(folds, 0.12, 0) * 0.16
	scar = smooth(np.abs(noise(shape, (220, 60), seed + 3, 2)), 0.02, 0.0) * smooth(noise(shape, 120, seed + 4, 2), 0.5, 0.9)
	height = np.minimum(pores, 3) * 0.13 + smooth(folds, 0, 0.3) * 2.6 + noise(shape, 90, seed + 5, 3) * 1.6 - scar * 2
	return Stuff(mix(ramp(tone, *colours), colour(colours[-1]) * 1.15, scar * 0.5), height.astype(np.float32), 0.2)


def felt(shape, seed=1, colours=('#2b2620', '#575046', '#81796a')):
	"""Pressed wool: no thread, only clouds and stray hairs"""
	light, relief = grain('felt', *places(shape), 260)
	hairs = smooth(np.abs(noise(shape, (26, 7), seed, 2)), 0.05, 0) * 0.5 + smooth(np.abs(noise(shape, (8, 24), seed + 1, 2)), 0.05, 0) * 0.5
	tone = 0.46 + light * 0.10 + noise(shape, 160, seed + 2, 5, 0.6) * 0.2 + hairs * 0.09
	return Stuff(ramp(tone, *colours), (relief * 1.2 + hairs * 0.8 + noise(shape, 60, seed + 3, 3) * 2).astype(np.float32), 0.02)


def bone(shape, seed=1, colours=('#5b4c38', '#a3937a', '#d6cbb2'), upright=False):
	"""Old bone or ivory: long hairline cracks, brown in its pores"""
	x, y = places(shape)
	light, relief = grain('bone', *((y, x) if upright else (x, y)), 330)
	split = smooth(np.abs(noise(shape, (12, 170) if upright else (170, 12), seed, 3)), 0.035, 0) * smooth(noise(shape, 90, seed + 1, 2), 0, 0.5)
	tone = 0.6 + light * 0.09 + noise(shape, 110, seed + 2, 5, 0.6) * 0.24 - split * 0.5
	return Stuff(ramp(tone, *colours), (relief * 0.8 - split * 2.4).astype(np.float32), 0.34)


def horn(shape, seed=1, upright=False):
	light, relief = grain('horn', *(places(shape)[::-1] if upright else places(shape)), 260)
	tone = 0.45 + light * 0.18 + noise(shape, 90, seed, 4) * 0.2
	return Stuff(ramp(tone, '#17110e', '#40332a', '#7f6b54'), (relief * 1.5).astype(np.float32), 0.45)


def silk(shape, seed=1, colours=('#5c5147', '#a2968a', '#d3c8b6'), folds=1.0, holes=True):
	"""Old spun silk, drawn tight: threads across each other, a shimmer in broad bands. Its holes come beside it (0..1)"""
	x, y = places(shape)
	light, relief = grain('silk', x, y, 420)
	lay = noise(shape, (340, 90), seed, 3)
	threads = noise(shape, (120, 2), seed + 1, 2) * 0.5 + noise(shape, (2, 60), seed + 2, 2) * 0.35
	tone = 0.52 + light * 0.10 + lay * 0.18 * folds + threads * 0.10 + noise(shape, 260, seed + 3, 3) * 0.12
	eaten = smooth(noise(shape, 30, seed + 4, 3) + noise(shape, 190, seed + 5, 2) * 0.9, 1.25, 1.45) if holes else np.zeros(shape, np.float32)
	return Stuff(ramp(tone, *colours), (lay * 4 * folds + threads * 0.7 + relief * 0.6).astype(np.float32), 0.26 + 0.12 * np.clip(lay, 0, 1)), eaten


def cloth(shape, seed=1, colours=('#13201f', '#2b4744', '#54736a'), folds=1.0, across=60):
	"""Woven cloth hanging: folds down it, threads both ways, bleached on the folds and dirty in them"""
	x, y = places(shape)
	light, relief = grain('weave', x, y, 210)
	fold = noise(shape, (across, across * 5), seed, 3, 0.5)
	tone = 0.42 + fold * 0.22 * folds + light * 0.09 + noise(shape, 80, seed + 1, 5, 0.6) * 0.15
	return Stuff(ramp(tone, *colours), (fold * across * 0.13 * folds + relief * 0.7).astype(np.float32), 0.05)


def paper(shape, seed=1, colours=('#5b4430', '#a58a63', '#cbb48c'), stains=1.0):
	"""Hide scraped thin or old rag paper, to write on: quiet in its middle, so that ink is read on it"""
	light, relief = grain('plaster', *places(shape), 520)
	cloud = noise(shape, 330, seed, 5, 0.55)
	fibre = noise(shape, (24, 3), seed + 1, 2) * 0.05 + noise(shape, 4, seed + 2, 2) * 0.03
	tone = 0.68 + cloud * 0.10 + fibre + light * 0.03
	ring = smooth(np.abs(noise(shape, 240, seed + 3, 3) - 0.35), 0.05, 0) * 0.16 * stains
	crease = smooth(np.abs(noise(shape, (500, 90), seed + 4, 2)), 0.012, 0) * smooth(noise(shape, 200, seed + 5, 2), 0, 0.6)
	return Stuff(ramp(tone - ring - crease * 0.08, *colours), (cloud * 2 + relief * 0.5 - crease * 1.6).astype(np.float32), 0.05)


def flesh(shape, seed=1):
	"""The demons' own: flayed hide stretched until it shines, sinew under it"""
	strands = noise(shape, (170, 9), seed, 4, 0.6)
	pull = noise(shape, 130, seed + 1, 4)
	tone = 0.42 + strands * 0.2 + pull * 0.2
	return Stuff(ramp(tone, '#160707', '#4a1512', '#7d3328', '#b07a62'), (strands * 3 + pull * 4).astype(np.float32), np.clip(0.34 + strands * 0.14, 0, 1))


# ------------------------------------------------------------------ what the peoples lay, by name

TIMBERS = {
	'brinehold': ('#0f0d0c', '#2a2320', '#51463c'),
	'coldforge': ('#120d0b', '#33241b', '#5a4030'),
	'windhollow': ('#3a332a', '#786c5b', '#aca08a'),
	'mothveil': ('#100b14', '#2c2030', '#544257'),
	'dreadmarrow': ('#0e0807', '#2b1713', '#553227'),
	'oak': ('#120d09', '#33261b', '#604a35'),
}


def board(people, shape, seed=1):
	"""What the people's great pieces are made of: planks, fired clay, hide, dark wood, flayed hide, oak"""
	if people == 'coldforge':
		return clay(shape, seed)[0]
	if people == 'windhollow':
		return hide(shape, seed)
	if people == 'dreadmarrow':
		return flesh(shape, seed)
	if people == 'mothveil':
		return timber(shape, seed, TIMBERS[people], wet=0.5)
	return planks(shape, seed, colours=TIMBERS[people])


def sheet_of(people, shape, seed=1):
	"""What the people write on: sailcloth, a clay tablet, scraped hide, silk, skin, paper"""
	if people == 'brinehold':
		return cloth(shape, seed, ('#5a5040', '#9c8f76', '#c4b897'), folds=0.35, across=190)
	if people == 'coldforge':
		return clay(shape, seed, 420, ('#5d4334', '#9c7a61', '#c2a184'), 1.6)[0]
	if people == 'windhollow':
		return hide(shape, seed, ('#7a5f42', '#b39570', '#d2ba94'), 420)
	if people == 'mothveil':
		return silk(shape, seed, ('#8c8172', '#c0b5a2', '#ddd3c0'), folds=0.5, holes=False)[0]
	if people == 'dreadmarrow':
		return hide(shape, seed, ('#5a2c22', '#93604a', '#b98d70'), 380)
	return paper(shape, seed)


# ------------------------------------------------------------------ what is fastened, and what time and war did


def bolt(sheet, x, y, radius, z=0.0, seed=1, rust=0.5):
	"""The head of a great nail, with its shadow and the rust that ran from it"""
	stuff = iron(sheet.shape, seed + int(x) % 97, rust)
	d = disc(sheet.shape, x, y, radius)
	return sheet.put(stuff, ragged(d, seed + int(x), radius * 0.08, radius), z + radius * 0.75, radius * 0.95, radius * 0.75)


def runs(shape, x, y, wide, long, seed=1):
	"""Where something ran down from a line or a point: 0..1, thinning out"""
	px, py = places(shape)
	streaks = noise(shape, (max(wide * 0.16, 3), long), seed, 2)
	here = smooth(np.abs(px - x + noise(shape, 30, seed + 1, 2) * 3), wide / 2, wide / 4)
	down = (py - y) / long
	return here * smooth(down, 0, 0.04) * smooth(down + streaks * 0.3, 1, 0.15)


def stitches(sheet, points, step=26, long=15, thick=5, z=0.0, seed=1, colours=('#5a4a36', '#a08c6c', '#cfbd98')):
	"""Sinew sewn across a seam: a stitch every `step` pixels, each a little askew, the hide drawn in at its holes"""
	r = np.random.default_rng(seed)
	stuff = bone(sheet.shape, seed, colours)
	walked = 0.0
	for (x0, y0), (x1, y1) in zip(points, points[1:]):
		whole = np.hypot(x1 - x0, y1 - y0)
		ux, uy = (x1 - x0) / whole, (y1 - y0) / whole
		at = (step - walked % step) % step
		while at < whole:
			cx, cy = x0 + ux * at, y0 + uy * at
			lean, half = r.normal() * 0.25 + 0.35, long / 2 * (1 + r.normal() * 0.12)
			ax, ay = -uy * half + ux * half * lean, ux * half + uy * half * lean
			for sign in (1, -1):
				sheet.sink(disc(sheet.shape, cx + ax * sign, cy + ay * sign, thick * 0.9), 5, thick, 0.55)
			d, _ = line(sheet.shape, [(cx - ax, cy - ay), (cx + ax, cy + ay)], thick)
			sheet.put(stuff, d, z + thick * 0.6, thick * 0.5)
			at += step * (1 + r.normal() * 0.07)
		walked += whole
	return sheet


def barnacles(sheet, many, seed=1, where=None, size=(5, 13), z=0.0):
	"""Barnacles in knots: grey cones with a dark mouth. `where` (0..1 over the sheet) says how likely they are"""
	r = np.random.default_rng(seed)
	high, wide = sheet.shape
	shell = bone(sheet.shape, seed, ('#2f2c28', '#5a564e', '#86816f'))
	put = 0
	for _ in range(many * 60):
		if put >= many:
			break
		x, y = r.random() * wide, r.random() * high
		if where is not None and where[int(y), int(x)] < r.random():
			continue
		put += 1
		radius = r.uniform(*size)
		x0, x1, y0, y1 = max(0, int(x - radius * 2)), min(wide, int(x + radius * 2)), max(0, int(y - radius * 2)), min(high, int(y + radius * 2))
		part = (slice(y0, y1), slice(x0, x1))
		px, py = np.meshgrid(np.arange(x0, x1) + 0.5 - x, np.arange(y0, y1) + 0.5 - y)
		ridge = np.cos(np.arctan2(py, px) * r.integers(6, 10) + r.random() * 6)
		far = np.hypot(px, py) / radius + ridge * 0.07
		inside, mouth = np.clip((1 - far) * radius, 0, 1), smooth(far, 0.42, 0.3)
		sheet.colour[part] = mix(sheet.colour[part], shell.colour[part] * (0.8 + ridge * 0.14)[..., None] * (1 - mouth * 0.85)[..., None], inside)
		top = z + radius * 0.8 * np.clip((1 - far) * 1.6, 0, 1) - mouth * radius * 0.9
		sheet.height[part] = np.where(inside > 0.5, _under(sheet, part) + top, sheet.height[part])
		sheet.gloss[part] = mix(sheet.gloss[part], 0.12, inside)
		sheet.metal[part] = sheet.metal[part] * (1 - inside)
	return sheet


def _under(sheet, part):
	return float(np.median(sheet.height[part])) if sheet.height[part].size else 0.0


def spatter(shape, x, y, reach, seed=1, many=90, fine=1.0):
	"""Blood thrown from a point: a torn middle, drops that grow fewer and smaller outward, each drawn out along its way (0..1)"""
	r = np.random.default_rng(seed)
	high, wide = shape
	px, py = places(shape)
	turn = np.arctan2(py - y, px - x)
	far = np.hypot(px - x, py - y) / reach
	spikes = sum(np.cos(turn * k + r.random() * 6.3) * r.uniform(0.3, 1) / k**0.5 for k in (3, 5, 9, 14, 23))
	out = smooth(far + noise(shape, reach * 0.35, seed, 4) * 0.10 - spikes * 0.045, 0.33 * fine, 0.27 * fine - 0.01).astype(np.float32)
	for _ in range(many):
		away = r.random() * 6.283
		distance = reach * (0.25 + r.beta(1.3, 2.6) * 0.95)
		cx, cy = x + np.cos(away) * distance, y + np.sin(away) * distance
		radius = max(0.8, reach * 0.045 * r.random() ** 2.4 * (1.3 - distance / reach) * 1.6)
		drawn = 1 + r.random() * 2.2 * distance / reach
		box = radius * drawn + 3
		x0, x1, y0, y1 = max(0, int(cx - box)), min(wide, int(cx + box)), max(0, int(cy - box)), min(high, int(cy + box))
		if x0 >= x1 or y0 >= y1:
			continue
		dx, dy = np.meshgrid(np.arange(x0, x1) + 0.5 - cx, np.arange(y0, y1) + 0.5 - cy)
		a, b = dx * np.cos(away) + dy * np.sin(away), -dx * np.sin(away) + dy * np.cos(away)
		part = (slice(y0, y1), slice(x0, x1))
		out[part] = np.maximum(out[part], np.clip((1 - np.hypot(a / drawn, b) / radius) * radius + 0.5, 0, 1))
	return out


def bleed(people, sheet, x, y, reach, seed=1, down=1.0):
	"""Blood on the sheet, by the people's way: thin in water, burnt on, soaked in, in a fine spatter"""
	if people == 'brinehold':
		thrown = spatter(sheet.shape, x, y, reach, seed, 110)
		drips = np.zeros(sheet.shape, np.float32)
		r = np.random.default_rng(seed)
		for k in range(9):
			long = reach * r.uniform(0.3, 1.5) * down
			drips = np.maximum(drips, runs(sheet.shape, x + r.normal() * reach * 0.24, y + r.random() * reach * 0.1, reach * r.uniform(0.03, 0.09), long, seed + k) * r.uniform(0.5, 1))
		# (water has been over it: thin in its middle, dark where it dried at its rim and in the joints)
		wash = np.clip(np.maximum(thrown, drips) * smooth(noise(sheet.shape, reach * 0.22, seed + 2, 5, 0.65), -1.1, 0.2), 0, 1)
		rim = np.clip(wash - blur(wash, 3), 0, 1) * 1.8
		return sheet.soak('#6e1c17', wash * 0.8).stain('#34100d', np.clip(rim * 0.7 + wash * 0.42, 0, 0.8), 0.5)
	if people == 'coldforge':
		burnt = spatter(sheet.shape, x, y, reach, seed, 60)
		crust = noise(sheet.shape, 7, seed + 3, 3, 0.7)
		return sheet.stain(ramp(0.35 + crust * 0.25, '#0f0705', '#2a100b', '#4a1d12'), burnt * 0.93, 0.3, 1.6)
	if people == 'windhollow':
		wet = blur(spatter(sheet.shape, x, y, reach, seed, 26), reach * 0.06)
		wide = smooth(wet + noise(sheet.shape, reach * 0.2, seed + 1, 5, 0.65) * 0.14, 0.2, 0.55)
		rim = np.clip(wide - blur(wide, 7), 0, 1)
		return sheet.soak('#6a1512', wide * 0.8).stain('#3c0d0b', wide * 0.55).stain('#2a0a09', rim * 0.8)
	if people == 'mothveil':
		fine = np.maximum(spatter(sheet.shape, x, y, reach, seed, 190, 0.35), spatter(sheet.shape, x + reach * 0.5, y - reach * 0.2, reach * 0.8, seed + 4, 120, 0.0))
		return sheet.stain('#430a0f', fine * 0.9, 0.3)
	wet = np.maximum(spatter(sheet.shape, x, y, reach, seed, 80), runs(sheet.shape, x, y, reach * 0.4, reach * 1.2 * down, seed + 1) * 0.9)
	return sheet.stain('#4a0c0a', wet * 0.86, 0.62, 1.2)


def scratches(sheet, many, seed=1, long=(40, 180), deep=1.6, light=0.25):
	"""Cuts and scratches: pale lips, a dark bottom"""
	r = np.random.default_rng(seed)
	high, wide = sheet.shape
	for _ in range(many):
		x, y, turn, size = r.random() * wide, r.random() * high, r.normal() * 0.5 + (0.6 if r.random() < 0.7 else 2.2), r.uniform(*long)
		d, along = line(sheet.shape, [(x, y), (x + np.cos(turn) * size, y + np.sin(turn) * size)], 1.0)
		thin = smooth(along, 0, size * 0.3) * smooth(along, size, size * 0.6)
		sheet.height -= smooth(d, 1.6, 0) * thin * deep
		lip = smooth(np.abs(d - 1.6), 1.2, 0) * thin * light
		sheet.colour = mix(sheet.colour, np.clip(sheet.colour * 1.9 + 0.06, 0, 1), lip)
	return sheet


def worn_edges(sheet, much=1.0, pale=0.16):
	"""Lightens what stands out, where hands and weather rub, and lets dirt lie in what is low"""
	high = np.clip(sheet.height - blur(sheet.height, 5), 0, 6) / 6
	low = np.clip(blur(sheet.height, 9) - sheet.height, 0, 10) / 10
	spots = smooth(noise(sheet.shape, 34, 77, 5, 0.6), -0.4, 0.6)
	sheet.colour = np.clip(sheet.colour * (1 + (high * 1.1 * spots * much)[..., None]) + (high * spots * pale * much)[..., None], 0, 1)
	sheet.colour = sheet.colour * (1 - low * 0.35 * much)[..., None]
	return sheet
