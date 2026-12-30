"""
What the scenery is made of, seen from close: pictures that repeat, one set for all the models of the game, laid over each model's own by
the client (`GameView.world.surfaces`, `src/look/surfaces.ts`). A model's own picture keeps its light, soot, moss and the colour of each stone;
its grain, joints and pits are these.

Each is drawn here from noise that wraps round (nothing photographed, nothing downloaded), and written to `public/textures/surfaces/<name>.webp`:
two squares side by side, its colours on the left (only what differs from their mean counts), its height on the right (white high).

	<Blender's own python, or any with numpy> -I art/scenery/surfaces.py [<name> ...]		(ImageMagick's `magick` writes the pictures)

`close.py` says which paint is laid with which, and how large.
"""
import subprocess
import sys
from pathlib import Path

import numpy as np

# drawn twice as large as it is kept
SIZE, KEPT = 1024, 512
OUT = Path(__file__).resolve().parent.parent.parent / 'public' / 'textures' / 'surfaces'
Y, X = np.mgrid[0:SIZE, 0:SIZE] / SIZE


# ------------------------------------------------------------------ noise that wraps round


def smooth(t):
	return t * t * t * (t * (t * 6 - 15) + 10)


def noise(across, down, seed, x=X, y=Y):
	"""Gradient noise, -1 to 1 or so, `across` by `down` bumps to a picture"""
	r = np.random.default_rng(seed)
	angle = r.random((down, across)) * np.pi * 2
	gx, gy = np.cos(angle), np.sin(angle)
	u, v = (x % 1) * across, (y % 1) * down
	i, j = np.floor(u).astype(int), np.floor(v).astype(int)
	fu, fv = u - i, v - j

	def corner(di, dj):
		a, b = (i + di) % across, (j + dj) % down
		return gx[b, a] * (fu - di) + gy[b, a] * (fv - dj)

	su, sv = smooth(fu), smooth(fv)
	top = corner(0, 0) * (1 - su) + corner(1, 0) * su
	low = corner(0, 1) * (1 - su) + corner(1, 1) * su
	return (top * (1 - sv) + low * sv) * 1.5


def clouds(across, down, seed, octaves=4, rough=0.55, x=X, y=Y):
	total, much, whole = 0, 1, 0
	for k in range(octaves):
		if max(across, down) * 2 ** k > SIZE / 2:
			break
		total = total + noise(across * 2 ** k, down * 2 ** k, seed * 31 + k, x, y) * much
		whole += much
		much *= rough
	return total / whole


def span(value, low, high):
	t = np.clip((value - low) / (high - low), 0, 1)
	return t * t * (3 - 2 * t)


def cells(across, down, seed, x=X, y=Y, uneven=1.0):
	"""How far to the nearest of points strewn over a grid, how far to the edge between two (in cells), and a number of the nearest"""
	r = np.random.default_rng(seed)
	px, py, number = (r.random((down, across)) for _ in range(3))
	u, v = (x % 1) * across, (y % 1) * down
	i, j = np.floor(u).astype(int), np.floor(v).astype(int)
	near = np.full(u.shape, 9.0)
	second = np.full(u.shape, 9.0)
	which = np.zeros(u.shape)
	for dj in range(-1, 2):
		for di in range(-1, 2):
			a, b = (i + di) % across, (j + dj) % down
			far = np.hypot(i + di + 0.5 + (px[b, a] - 0.5) * uneven - u, j + dj + 0.5 + (py[b, a] - 0.5) * uneven - v)
			closer = far < near
			second = np.where(closer, near, np.minimum(second, far))
			which = np.where(closer, number[b, a], which)
			near = np.minimum(near, far)
	return near, second - near, which


def lean(height, much):
	"""The light on a height from the upper left, for a colour that shows its form where nothing else lights it"""
	dx, dy = np.roll(height, -2, 1) - np.roll(height, 2, 1), np.roll(height, -2, 0) - np.roll(height, 2, 0)
	return np.clip((dx * 0.5 + dy) * much, -0.3, 0.3)


def tinted(light, warm=0.0):
	"""A grey with warmth: over 0 towards straw, under 0 towards slate"""
	warm = np.broadcast_to(warm, light.shape)
	return np.stack([light * (1 + warm), light, light * (1 - warm)], -1)


# ------------------------------------------------------------------ the surfaces: (colours, height), about 0.5 and 0 to 1


def wood():
	"""Sawn and weathered, its grain across the picture: fibres, long checks, a few knots the grain runs round. 2 m by 1 m"""
	r = np.random.default_rng(5)
	bent = noise(3, 3, 1) * 0.012 + noise(6, 9, 2) * 0.004
	knots = np.zeros_like(X)
	for _ in range(5):
		cx, cy, size = r.random(), r.random(), r.uniform(0.010, 0.021)
		dx, dy = (X - cx + 0.5) % 1 - 0.5, (Y - cy + 0.5) % 1 - 0.5
		far = np.hypot(dx * 2 / size, dy / size)
		knots = np.maximum(knots, span(far, 1.25, 0.8))
		bent = bent + np.sign(dy) * size * 0.9 * np.exp(-((dx * 2 / size / 2.6) ** 2)) * np.exp(-np.abs(dy) / size / 1.6) * span(far, 0.4, 1.3)
	y = Y + bent
	broad = clouds(2, 14, 3, 3, y=y)
	bands = noise(2, 46, 4, y=y)
	fibre = noise(7, 190, 6, y=y) * 0.6 + noise(13, 330, 7, y=y) * 0.4
	fleck = span(noise(26, 150, 8, y=y), 0.42, 0.75)
	# checks: slits that open along the grain and close again
	dark = np.zeros_like(X)
	for k in range(64):
		cx, cy, long, wide = r.random(), r.random(), r.uniform(0.03, 0.10) if k > 12 else r.uniform(0.12, 0.30), r.uniform(0.0010, 0.0022) if k > 12 else r.uniform(0.0025, 0.0045)
		dx, dy = (X - cx + 0.5) % 1 - 0.5, (y - cy + 0.5) % 1 - 0.5
		open_ = wide * np.clip(1 - (dx / long) ** 2, 0, 1) * (0.7 + noise(40, 3, 200 + k) * 0.6)
		dark = np.maximum(dark, span(np.abs(dy), open_ * 1.3 + 0.0004, open_ * 0.5) * (open_ > 0.0002) * (0.9 if k <= 12 else 0.7))
	rings = np.sin((clouds(2, 14, 3, 1, y=y) * 9 + Y) * 40) * knots
	light = 0.52 * (1 + broad * 0.22 + bands * 0.30 + fibre * 0.36 - fleck * 0.22)
	light = light * (1 - dark * 0.66) * (1 - knots * 0.42 + rings * 0.10)
	height = 0.62 + bands * 0.22 + fibre * 0.20 - dark * 0.62 + knots * 0.12
	return tinted(light + lean(height, 0.35), bands * 0.05 + knots * 0.05 - dark * 0.03), height


def board():
	"""The same boards nailed at both ends, once across the picture: iron heads in their hollows, rust run along the grain. 1 m or so by 1 m"""
	colour, height = wood()
	# (half as long as the wood's picture, so the grain is drawn out to its measure)
	r = np.random.default_rng(15)
	light = np.ones_like(X)
	warm = np.zeros_like(X)
	for column in (0.045, 0.955):
		for k in range(9):
			cx, cy = column + r.uniform(-0.012, 0.012), (k + 0.5) / 9 + r.uniform(-0.022, 0.022)
			dx, dy = X - cx, (Y - cy + 0.5) % 1 - 0.5
			far = np.hypot(dx, dy)
			head, hollow = span(far, 0.0085, 0.0065), span(far, 0.017, 0.008)
			run = span(np.abs(dy + noise(20, 20, 300 + k) * 0.003), 0.008, 0.001) * span(np.abs(dx), 0.075, 0.0)
			light = light * (1 - run * 0.28) * (1 - hollow * 0.45)
			light = light * (1 - head) + (0.62 + span(dx + dy, 0.004, -0.008) * 0.45) * head
			warm = np.maximum(warm * (1 - head), np.maximum(run * 0.13, hollow * 0.08))
			height = height * (1 - head) + (0.52 - far * 12) * head - (hollow - head) * 0.16
	return colour * light[..., None] * np.stack([1 + warm, np.ones_like(X), 1 - warm], -1), height


def end():
	"""A cut end: rings about the middle, checks out of it. Half a metre"""
	dx, dy = X - 0.5, Y - 0.5
	far, turn = np.hypot(dx, dy), np.arctan2(dy, dx) / (2 * np.pi)
	bent = far + clouds(5, 5, 21) * 0.02
	rings = np.sin(bent * 190) * 0.5 + np.sin(bent * 71 + 1) * 0.5
	ray = np.zeros_like(X)
	r = np.random.default_rng(22)
	for _ in range(9):
		at, long = r.random(), r.uniform(0.12, 0.42)
		away = np.abs((turn - at + 0.5 + noise(9, 9, 23) * 0.012) % 1 - 0.5) * far * 6.28
		ray = np.maximum(ray, span(away, 0.007, 0.002) * span(far, long, long * 0.7))
	saw = noise(6, 120, 24, x=X + Y * 0.3)
	light = 0.5 * (1 + rings * 0.20 + saw * 0.15 + clouds(6, 6, 25) * 0.2) * (1 - ray * 0.7)
	return tinted(light, rings * 0.05), 0.6 + rings * 0.12 + saw * 0.08 - ray * 0.6


def course(across, down, half=True):
	"""Stones or bricks in courses as Blender's brick picture lays them: where in its brick a place is (-0.5 to 0.5), and a number of it"""
	row = np.floor(Y * down).astype(int)
	shifted = X * across + (0.5 * (row % 2 == 0) if half else 0)
	column = np.floor(shifted).astype(int) % across
	return shifted % 1 - 0.5, Y * down % 1 - 0.5, row, column


def laid(across, down, wide, high, gap, seed, chisel=0.0, round_=0.03):
	"""Laid stones `wide` by `high` metres with `gap` between: how much of each place is stone, its rise to its middle, and three numbers of it"""
	u, v, row, column = course(across, down)
	r = np.random.default_rng(seed)
	numbers = r.random((down, across, 5))[row, column]
	wander = clouds(26, 26, seed + 1, 3)
	u = u * wide + wander * gap * 0.75 + (numbers[..., 3] - 0.5) * gap * 0.6
	v = v * high + clouds(23, 29, seed + 2, 3) * gap * 0.75 + (numbers[..., 4] - 0.5) * gap * 0.5
	a, b = wide / 2 - gap / 2 - np.abs(u), high / 2 - gap / 2 - np.abs(v)
	corner = round_ * (0.6 + numbers[..., 0])
	inside = np.where((a < corner) & (b < corner), corner - np.hypot(corner - a, corner - b), np.minimum(a, b))
	return inside, u, v, numbers


def masonry():
	"""Dressed stones, four across and eight courses: 62 cm by 30, their edges worn round, tooled, pitted, the mortar deep"""
	gap = 0.024
	inside, u, v, n = laid(4, 8, 0.62, 0.30, gap, 31, round_=0.028)
	stone_ = span(inside, -0.004, 0.006)
	rise = span(inside, -0.005, 0.035)
	turn = (n[..., 0] - 0.5) * 1.6
	tool = np.sin(((u * np.cos(turn) + v * np.sin(turn)) * 260 + clouds(9, 9, 33) * 9)) * span(n[..., 1], 0.35, 0.75) * span(clouds(7, 7, 34), -0.25, 0.2)
	grit = clouds(70, 70, 35, 3, 0.7)
	broad = clouds(9, 9, 36, 4)
	pit = span(cells(46, 46, 37, X + clouds(23, 23, 43) * 0.02, Y)[0], 0.22, 0.08) * span(clouds(6, 6, 38), 0.12, 0.4)
	_, edge, _ = cells(5, 6, 39, X + clouds(9, 9, 40) * 0.05, Y + clouds(9, 9, 41) * 0.05)
	crack = span(edge, 0.030, 0.006) * span(n[..., 2], 0.62, 0.75)
	chip = span(clouds(17, 17, 42, 3) + (0.03 - np.minimum(inside, 0.03)) * 9, 0.42, 0.56)
	light = 0.55 * (1 + (n[..., 1] - 0.5) * 0.22 + broad * 0.30 + grit * 0.26 + tool * 0.08 - pit * 0.35 - crack * 0.6)
	light = light * (0.80 + 0.24 * rise) + span(inside, 0.030, 0.006) * span(inside, -0.004, 0.006) * 0.07
	mortar = 0.27 * (1 + grit * 0.6 + broad * 0.3)
	light = mortar * (1 - stone_) + light * stone_
	height = 0.10 + grit * 0.07 + stone_ * (0.30 + rise * 0.36 + (n[..., 2] - 0.5) * 0.16 + broad * 0.16 + tool * 0.035 - pit * 0.14 - crack * 0.24 - chip * 0.16)
	return tinted(light + lean(height, 0.55), (n[..., 0] - 0.5) * 0.07 * stone_), height


def brick():
	"""Bricks, six across and sixteen courses: 34 cm by 12"""
	inside, u, v, n = laid(6, 16, 0.34, 0.12, 0.014, 51, round_=0.010)
	brick_ = span(inside, -0.002, 0.004)
	rise = span(inside, -0.002, 0.016)
	grit = clouds(80, 80, 53, 3, 0.7)
	broad = clouds(11, 11, 54, 4)
	pit = span(cells(60, 60, 55)[0], 0.24, 0.10) * span(clouds(8, 8, 56), 0.0, 0.3)
	worn = span(clouds(9, 9, 57, 4) + (n[..., 2] - 0.5) * 0.5, 0.26, 0.42)
	light = 0.54 * (1 + (n[..., 1] - 0.5) * 0.30 + broad * 0.22 + grit * 0.24 - pit * 0.4 - worn * 0.22) * (0.80 + 0.22 * rise)
	light = 0.32 * (1 + grit * 0.5) * (1 - brick_) + light * brick_
	height = 0.12 + grit * 0.07 + brick_ * (0.36 + rise * 0.30 + (n[..., 0] - 0.5) * 0.16 + broad * 0.08 - pit * 0.18 - worn * 0.24)
	return tinted(light + lean(height, 0.5), (n[..., 0] - 0.5) * 0.10 * brick_), height


def stone():
	"""Weathered rock: breaks and beds, grit, pits, cracks that branch. 2 m"""
	x, y = X + clouds(4, 4, 61) * 0.06, Y + clouds(4, 4, 62) * 0.06
	broad = clouds(5, 5, 63, 5)
	_, edge, number = cells(7, 9, 64, x, y)
	_, small, _ = cells(19, 23, 65, x, y)
	facet = clouds(3, 3, 66) + number * 0.6
	grit = clouds(80, 80, 67, 3, 0.7)
	crack = span(edge, 0.05, 0.008) * span(clouds(5, 5, 68), -0.05, 0.22)
	fine = span(small, 0.035, 0.006) * span(clouds(7, 7, 69), 0.05, 0.3) * 0.6
	dark = np.maximum(crack, fine)
	pit = span(cells(40, 40, 70)[0], 0.28, 0.12) * span(clouds(6, 6, 71), 0.05, 0.3)
	height = 0.5 + broad * 0.34 + (number - 0.5) * 0.18 + grit * 0.08 - dark * 0.34 - pit * 0.12
	light = 0.5 * (1 + broad * 0.36 + (number - 0.5) * 0.16 + grit * 0.28 - dark * 0.62 - pit * 0.3)
	return tinted(light + lean(height, 0.5), facet * 0.03), height


def plaster():
	"""Lime over daub: the trowel's sweeps, hair cracks, pits, and where it broke off the daub with straw in it. 2 m"""
	x, y = X + clouds(5, 5, 81) * 0.05, Y + clouds(5, 5, 82) * 0.05
	sweep = noise(5, 34, 83, x=x + y * 0.4, y=y + np.sin(X * 6.2832) * 0.03)
	broad = clouds(4, 4, 84, 5)
	grit = clouds(90, 90, 85, 2, 0.7)
	_, edge, _ = cells(6, 6, 86, X + clouds(11, 11, 87) * 0.07, Y + clouds(11, 11, 88) * 0.07)
	crack = span(edge, 0.022, 0.004) * span(clouds(4, 4, 89), 0.0, 0.25)
	field = clouds(7, 7, 90, 5)
	gone = span(field, 0.30, 0.325)
	lip = span(field, 0.24, 0.30) * (1 - gone)
	straw = np.maximum(span(noise(16, 130, 91, x=X, y=Y + X), 0.35, 0.6), span(noise(120, 14, 92, x=X + Y, y=Y), 0.4, 0.65))
	pit = span(cells(29, 29, 93, X + clouds(15, 15, 95) * 0.02)[0], 0.16, 0.05) * span(clouds(7, 7, 94), 0.16, 0.4)
	light = 0.58 * (1 + sweep * 0.12 + broad * 0.16 + grit * 0.16 - crack * 0.6 - pit * 0.35 + lip * 0.12)
	light = light * (1 - gone) + 0.40 * (1 + grit * 0.5 + straw * 0.55 + broad * 0.3) * gone
	height = 0.66 + sweep * 0.08 + broad * 0.10 + grit * 0.04 - crack * 0.25 - pit * 0.12
	height = height * (1 - gone) + (0.28 + grit * 0.10 + straw * 0.12) * gone
	return tinted(light + lean(height, 0.5), gone * (0.06 + straw * 0.08)), height


def thatch():
	"""Straw in four courses, 42 cm each, down the picture: every stalk its own shade, the ends of a course ragged over the next. 1.68 m"""
	courses = 4
	light, height, warm = (np.zeros_like(X) for _ in range(3))
	below = np.full(X.shape, -9.0)
	for k in range(courses):
		# (each course a little deeper or shallower along the roof, its ends in tufts, no two alike)
		reach = noise(3, 1, 101 + k, y=Y * 0) * 0.16 + noise(17, 1, 111 + k, y=Y * 0) * 0.11 + noise(120, 2, 121 + k) * 0.10 + noise(260, 2, 126 + k) * 0.06
		along = (Y * courses - k - 0.5) % courses - courses / 2 + 0.5 + reach
		lay = X + noise(4, 4, 131 + k) * 0.010 + (along - 0.5) * noise(13, 4, 141 + k) * 0.016
		stalk = noise(230, 3, 151 + k, x=lay) * 0.6 + noise(420, 5, 161 + k, x=lay) * 0.55
		bundle = noise(30, 2, 171 + k, x=lay) * 0.6 + noise(9, 3, 181 + k, x=lay) * 0.5
		loose = span(noise(90, 5, 191 + k, x=lay + Y * 0.05), 0.42, 0.60)
		# (it goes on up under the course that hangs over it)
		here = (along > -0.6) & (along < 1) & (along > below)
		light = np.where(here, 0.5 * (1 + stalk * 0.50 + bundle * 0.24 + loose * 0.26 + span(along, 0.86, 1.0) * 0.10), light)
		height = np.where(here, 0.40 + stalk * 0.24 + bundle * 0.18 + loose * 0.12, height)
		warm = np.where(here, stalk * 0.05 + loose * 0.05 + bundle * 0.03, warm)
		below = np.where(here, along, below)
	# (under the ends of the course above it is dark)
	light = light * (1 - span(below, 0.17, -0.10) * 0.50)
	height = height * (0.5 + 0.5 * np.clip(below, 0, 1)) - span(below, 0.14, -0.10) * 0.10
	# (its light straws a little held back: from high above they made stripes)
	middle = light.mean()
	light = np.where(light > middle, middle + (light - middle) * 0.80, light)
	return tinted(light + lean(height, 0.2), warm), height


def shingles():
	"""Split boards or slates, eight across and eight courses down: 26 cm by 24, uneven at their foot, one over the other"""
	across, down = 8, 8
	r = np.random.default_rng(161)
	foot = np.zeros((down, across * 2))
	foot[:] = r.uniform(-0.09, 0.09, foot.shape)
	light, height, warm = np.zeros_like(X), np.zeros_like(X), np.zeros_like(X)
	shade = np.ones_like(X)
	top = np.full(X.shape, -9.0)
	for back in (1, 0):
		# (a course hangs a little into the next: that one is drawn first, then what hangs over it)
		row = np.floor(Y * down).astype(int)
		mine = (row - back) % down
		v = Y * down - row + back
		shifted = X * across + np.where(mine % 2 == 0, 0.5, 0)
		column = np.floor(shifted).astype(int) % across
		u = shifted % 1
		numbers = np.random.default_rng(162).random((down, across, 6))[mine, column]
		ragged = noise(60, 24, 163) * 0.05 + noise(150, 40, 164) * 0.03
		low = 1.0 + (numbers[..., 0] - 0.5) * 0.18 + 0.06 + ragged + (u - 0.5) * (numbers[..., 1] - 0.5) * 0.12
		side = np.minimum(u, 1 - u) + noise(30, 30, 165) * 0.012
		on = span(low - v, 0.0, 0.025) * span(side, 0.018 + numbers[..., 2] * 0.02, 0.036 + numbers[..., 2] * 0.02)
		grain = noise(140, 6, 166 + back, x=X + noise(9, 9, 167) * 0.01 + numbers[..., 3]) * 0.6 + noise(300, 9, 168 + back, x=X + numbers[..., 3]) * 0.4
		broad = clouds(9, 9, 169 + back, 4)
		# (split up from its foot, some of them)
		far = np.clip((v - 0.35 - numbers[..., 0] * 0.4) / 0.6, 0, 1)
		split = span(np.abs(u - 0.2 - numbers[..., 4] * 0.6 + noise(9, 30, 170 + back) * 0.03), 0.030 * far + 0.004, 0.012 * far) * (far > 0) * (numbers[..., 5] > 0.62)
		own = 0.5 * (1 + (numbers[..., 2] - 0.5) * 0.34 + grain * 0.34 + broad * 0.24 - split * 0.6 + span(low - v, 0.10, 0.02) * 0.16)
		rise = 0.20 + 0.50 * np.clip(v / 1.1, 0, 1) + (numbers[..., 4] - 0.5) * 0.14 + grain * 0.07 - split * 0.2
		if back == 0:
			# (its head lies in the shadow of the course that hangs over it)
			own = own * (1 - 0.55 * span(v, 0.24, 0.05))
			light = np.where(light > 0, light, 0)
			under_light, under_height, under_warm = 0.2 * np.ones_like(X), 0.05 * np.ones_like(X), np.zeros_like(X)
			fresh = under_light * (1 - on) + own * on
			tall = under_height * (1 - on) + rise * on
			tone = (numbers[..., 3] - 0.5) * 0.08 * on
			light = fresh * (1 - over) + over_light * over
			height = tall * (1 - over) + over_height * over
			warm = tone * (1 - over) + over_warm * over
		else:
			over, over_light, over_height, over_warm = on * (v < 1.6), own, rise, (numbers[..., 3] - 0.5) * 0.08
	return tinted(np.clip(light, 0.05, 1) + lean(height, 0.4), warm), height


def iron():
	"""Forged: hammer marks, scratches, pits where the rust sits. 1 m"""
	near, _, number = cells(17, 17, 181)
	dent = span(near, 0.0, 0.8) * 0.6 + (number - 0.5) * 0.3
	grit = clouds(90, 90, 182, 2, 0.7)
	scratch = span(noise(9, 260, 183, x=X, y=Y + X), 0.55, 0.8) + span(noise(200, 8, 184, x=X - Y, y=Y), 0.6, 0.85) * 0.7
	rust = span(clouds(8, 8, 185, 5), 0.10, 0.34)
	pit = span(cells(56, 56, 186)[0], 0.34, 0.12) * rust
	light = 0.5 * (1 + (dent - 0.3) * 0.28 + grit * 0.22 + scratch * 0.18 * (1 - rust) - rust * 0.12 + rust * grit * 0.5 - pit * 0.45)
	height = 0.5 + (dent - 0.3) * 0.5 + grit * 0.05 + rust * 0.08 - pit * 0.30
	return tinted(light + lean(height, 0.45), rust * 0.16), height


def weave():
	"""Coarse cloth: threads over and under, slubs, a pulled thread. 40 cm"""
	count = 64
	x, y = X + noise(5, 5, 191) * 0.005, Y + noise(5, 5, 192) * 0.005
	a, b = np.sin(x * count * np.pi) ** 2, np.sin(y * count * np.pi) ** 2
	over = (np.floor(x * count) + np.floor(y * count)) % 2
	warp = noise(count, 5, 193) * 0.5
	weft = noise(5, count, 194) * 0.5
	thread = np.where(over > 0.5, a * (0.8 + warp), b * (0.8 + weft))
	broad = clouds(6, 6, 195, 4)
	light = 0.5 * (0.66 + thread * 0.48 + broad * 0.22 + np.where(over > 0.5, warp, weft) * 0.3)
	return tinted(light), 0.3 + thread * 0.5 + broad * 0.12


def slanted(across, down, seed, slope, x=X, y=Y):
	"""Noise whose bumps run aslant: `slope` whole pictures down for each one across, so that it still wraps round"""
	return noise(across, down, seed, x, y + x * slope)


def silk():
	"""Threads wound round and round, along the picture, some layers crossing others, a few loose and shining. 70 cm"""
	bent = noise(3, 3, 201) * 0.02 + noise(7, 5, 202) * 0.006
	y = Y + bent
	light, height = np.full_like(X, 0.40), np.full_like(X, 0.25)
	for k, (slope, count) in enumerate(((0, 70), (1, 56), (-1, 60), (0, 84))):
		# a layer of threads, thick here and open there: the one beneath looks through
		thread = slanted(3, count, 203 + k, slope, y=y) * 0.65 + slanted(5, count * 2, 213 + k, slope, y=y) * 0.35
		there = span(clouds(3, 5, 223 + k, 3, y=y) + (0.35 if k == 0 else 0.02) + thread * 0.5, 0.02, 0.24)
		own = 0.50 + thread * 0.30 + 0.05 * (k - 1.5)
		light = light * (1 - there * 0.85) + own * there * 0.85
		height = height * (1 - there * 0.8) + (0.42 + k * 0.07 + thread * 0.32) * there * 0.8
	for k in range(26):
		r = np.random.default_rng(240 + k)
		slope, at, wide = int(r.integers(-1, 2)), r.random(), r.uniform(0.0012, 0.0024)
		line = y + X * slope + noise(3, 3, 260 + k) * 0.03
		off = np.abs((line - at + 0.5) % 1 - 0.5)
		on = span(off, wide * 1.6, wide * 0.6) * span(noise(3, 3, 290 + k), -0.25, 0.15)
		light, height = light * (1 - on) + 0.80 * on, np.maximum(height, on * 0.85)
	return tinted(light + lean(height, 0.3), (light - 0.5) * 0.04), height


def bark():
	"""A living trunk, its length across the picture: long ridges that part and meet again, deep furrows between, fine cracks over them. 1.4 m by 0.7"""
	y = Y + noise(3, 4, 301) * 0.030 + noise(7, 8, 302) * 0.012
	# (where one of these is nought runs a furrow: they wander along the trunk, meet and leave each other)
	first, second = noise(3, 13, 303, y=y) + noise(9, 34, 304, y=y) * 0.22, noise(4, 21, 305, y=y) + noise(13, 50, 306, y=y) * 0.25
	deep = span(np.abs(first), 0.20, 0.02) * span(noise(4, 6, 311), -0.45, -0.05)
	fine = span(np.abs(second), 0.14, 0.02) * span(noise(6, 9, 312), -0.10, 0.25)
	furrow = np.maximum(deep, fine * 0.6)
	strand = noise(6, 70, 307, y=y) * 0.6 + noise(14, 170, 308, y=y) * 0.4
	flake = span(noise(9, 30, 309, y=y) + strand * 0.3, 0.12, 0.20)
	broad = clouds(3, 6, 310, 3)
	light = 0.52 * (1 + strand * 0.40 + flake * 0.16 + broad * 0.20) * (1 - furrow * 0.62)
	height = 0.52 + np.clip(np.abs(first), 0, 0.5) * 0.36 + flake * 0.10 + strand * 0.14 - furrow * 0.40
	return tinted(light + lean(height, 0.4), broad * 0.05 - furrow * 0.04), height


def hide():
	"""A pelt, its hair lying down the picture: tufts of every length over each other, parted here and there. 80 cm"""
	x = X + noise(5, 4, 321) * 0.030 + noise(11, 8, 322) * 0.012
	hair = noise(170, 7, 323, x=x) * 0.55 + noise(330, 13, 324, x=x) * 0.45
	light, height = np.full_like(X, 0.36) + hair * 0.10, np.full_like(X, 0.25)
	r = np.random.default_rng(326)
	tufts = [(r.random(), k / 520, r.uniform(0.010, 0.022), r.uniform(0.10, 0.20), r.uniform(-0.25, 0.25), r.uniform(-0.09, 0.09)) for k in range(520)]
	# (from the last to the first, so that each lies over what is under it; those of the top edge once more, over the bottom's)
	for cx, cy, wide, long, sway, tone in [(a, b + 1, *rest) for a, b, *rest in tufts[:110]] + tufts[::-1]:
		dy = Y - cy if cy < 1 else Y - cy + 1
		dy = dy % 1 if cy < 1 else dy + (dy < 0) * 1.0
		t = dy / long
		if not (t < 1).any():
			continue
		dx = (x - cx - sway * dy + 0.5) % 1 - 0.5
		half = wide * np.sqrt(np.clip(1 - t, 0, 1)) * (1 + hair * 0.3)
		on = span(np.abs(dx), half, half * 0.55) * (t < 1) * span(t, 0.0, 0.18)
		own = 0.40 + tone + t * 0.20 + hair * 0.20 - (np.abs(dx) / np.maximum(half, 1e-4)) ** 2 * 0.08
		light = light * (1 - on) + own * on
		height = height * (1 - on) + (0.35 + t * 0.30 + hair * 0.16) * on
	return tinted(light, (light - 0.45) * 0.10), height


def felt():
	"""Wool beaten flat: short hairs every way, curled, matted into lumps, no thread in it, a pill here and there. 60 cm"""
	hairs, top = np.zeros_like(X), np.zeros_like(X)
	for k in range(9):
		# (hairs as the lines where a wandering noise is nought, each set of them its own way)
		bx, by = noise(7, 7, 341 + k) * 0.10 + noise(17, 17, 351 + k) * 0.035, noise(7, 7, 361 + k) * 0.10 + noise(17, 17, 371 + k) * 0.035
		line = noise(24, 24, 381 + k, x=X + bx, y=Y + by)
		on = span(np.abs(line), 0.085, 0.025) * span(noise(15, 15, 391 + k), -0.10, 0.20)
		own = 0.5 + 0.5 * noise(6, 6, 401 + k)
		hairs = hairs * (1 - on) + own * on
		top = np.maximum(top * 0.92, on)
	fuzz = noise(200, 200, 411) * 0.6 + noise(110, 110, 412) * 0.4
	matted = clouds(9, 9, 413, 5)
	near, _, number = cells(22, 22, 414)
	pill = span(near, 0.22, 0.08) * (number > 0.82)
	height = 0.38 + matted * 0.34 + top * 0.16 + fuzz * 0.08 + pill * 0.18
	return tinted(0.5 * (0.88 + hairs * 0.26 + fuzz * 0.16 + matted * 0.26 + pill * 0.12) + lean(height, 0.35), matted * 0.05), height


def bone():
	"""Old bone, its length across the picture: long hair cracks, pores that lie along, a place where its skin is gone and the comb shows. 60 cm"""
	y = Y + noise(3, 3, 401) * 0.02
	grain = noise(5, 60, 402, y=y) * 0.6 + noise(11, 140, 403, y=y) * 0.4
	broad = clouds(4, 5, 404, 4)
	near, _, number = cells(34, 80, 405, y=y)
	pore = span(near, 0.30, 0.12) * (number > 0.62) * span(clouds(4, 6, 406, 3), -0.10, 0.20)
	crack = np.zeros_like(X)
	for k in range(26):
		r = np.random.default_rng(410 + k)
		cx, cy, long, wide = r.random(), r.random(), r.uniform(0.10, 0.34), r.uniform(0.0014, 0.0032)
		dx = (X - cx + 0.5) % 1 - 0.5
		dy = (y + noise(9, 3, 440 + k) * 0.012 - cy + 0.5) % 1 - 0.5
		open_ = wide * np.clip(1 - (dx / long) ** 2, 0, 1)
		crack = np.maximum(crack, span(np.abs(dy), open_ * 1.4 + 0.0004, open_ * 0.5) * (open_ > 0.0002))
	gone = span(clouds(4, 4, 407, 4) + grain * 0.10, 0.33, 0.40)
	hole, wall, _ = cells(46, 58, 408, y=y)
	comb = span(wall, 0.10, 0.34)
	skin = 0.56 * (1 + grain * 0.14 + broad * 0.18) * (1 - pore * 0.42) * (1 - crack * 0.66)
	light = skin * (1 - gone) + 0.56 * (1 - comb * 0.55) * gone
	height = (0.70 + grain * 0.06 + broad * 0.10 - pore * 0.22 - crack * 0.50) * (1 - gone) + (0.56 - comb * 0.34) * gone
	return tinted(light + lean(height, 0.3), 0.03 * broad - pore * 0.02 + gone * 0.05), height


def slag():
	"""Bricks cast of slag, four across and eight courses down: glassy, blistered, run at their edges, thin black joints. As masonry is laid"""
	across, down = 4, 8
	y = Y + noise(9, 5, 461) * 0.004
	row = np.floor(y * down).astype(int) % down
	shifted = X * across + np.where(row % 2 == 0, 0.5, 0) + noise(6, 9, 462) * 0.02
	column = np.floor(shifted).astype(int) % across
	numbers = np.random.default_rng(463).random((down, across, 4))[row, column]
	u, v = shifted % 1, (y * down) % 1
	side = np.minimum(np.minimum(u, 1 - u) * down / across * 1.02, np.minimum(v, 1 - v)) + noise(26, 26, 464) * 0.014
	on = span(side, 0.030, 0.095)
	round_ = span(side, 0.03, 0.30)
	flow = clouds(5, 9, 465, 4, x=X + numbers[..., 0] + noise(5, 5, 466) * 0.05, y=y + noise(6, 6, 467) * 0.05)
	swirl = np.sin(flow * 16 + numbers[..., 1] * 6) * 0.5 + 0.5
	near, _, number = cells(30, 30, 468)
	size = 0.16 + number * 0.22
	blister = np.sqrt(np.clip(1 - (near / size) ** 2, 0, 1)) * (number > 0.45)
	burst = span(near, size * 0.62, size * 0.45) * (number > 0.80)
	light = 0.5 * (0.86 + (numbers[..., 2] - 0.5) * 0.34 + swirl * 0.24 + blister * 0.22 - burst * 0.62)
	light = light * (0.30 + 0.70 * on)
	height = (0.40 + round_ * 0.26 + (numbers[..., 3] - 0.5) * 0.10 + flow * 0.08 + blister * 0.16 - burst * 0.30) * on + 0.10 * (1 - on)
	return tinted(np.clip(light + lean(height, 0.55), 0.04, 1), (swirl - 0.5) * 0.10 - blister * 0.03), height


def reef():
	"""Reef and coral: a crust of cups of many sizes with ribs round them, between them pitted lime, weed in the hollows. 1 m"""
	crust = clouds(9, 9, 481, 5)
	light, height = 0.44 * (1 + crust * 0.40), 0.30 + crust * 0.24
	pit = span(cells(60, 60, 482)[0], 0.34, 0.16)
	light, height = light * (1 - pit * 0.36), height - pit * 0.12
	for k, (count, share) in enumerate(((26, 0.30), (13, 0.42), (7, 0.30))):
		r = np.random.default_rng(483 + k)
		px, py, number = (r.random((count, count)) for _ in range(3))
		i, j = np.floor(X * count).astype(int), np.floor(Y * count).astype(int)
		fx, fy = X * count - i - 0.5 - (px[j, i] - 0.5) * 0.3, Y * count - j - 0.5 - (py[j, i] - 0.5) * 0.3
		size = 0.20 + number[j, i] * 0.13
		far = np.hypot(fx, fy) / size + noise(count * 4, count * 4, 487 + k) * 0.06
		there = (r.random((count, count)) < share)[j, i]
		rib = np.sin(np.arctan2(fy, fx) * (9 + k * 5)) * 0.5 + 0.5
		wall, cup = span(far, 1.10, 0.86) * there, span(far, 0.66, 0.46) * there
		own = 0.52 + (number[j, i] - 0.5) * 0.12 + (rib - 0.5) * 0.14 * span(far, 0.3, 0.7) - cup * 0.26
		light = light * (1 - wall) + own * wall
		height = height * (1 - wall) + (0.62 + rib * 0.10 - cup * 0.36 + span(far, 0.5, 0.85) * 0.12) * wall
	weed = span(0.42 - height + crust * 0.2, 0.02, 0.20)
	light = light * (1 - weed * 0.30)
	return tinted(light + lean(height, 0.25), 0.05 - weed * 0.14), height


def horn():
	"""Horn, its length across the picture: growth rings, uneven and lapped, long fibres over them, a polish. 50 cm"""
	x = X + noise(3, 7, 501) * 0.018 + noise(6, 20, 502) * 0.005
	ring = x * 11 + noise(5, 2, 503, x=x) * 0.35
	part = ring % 1
	step = np.floor(ring).astype(int) % 11
	number = np.random.default_rng(504).random(11)[step]
	lip = span(part, 0.72, 0.92) * span(part, 1.0, 0.97)
	fibre = noise(5, 110, 505) * 0.6 + noise(9, 240, 506) * 0.4
	broad = clouds(3, 5, 507, 3)
	light = 0.5 * (0.94 + (number - 0.5) * 0.24 + fibre * 0.20 + broad * 0.22 + lip * 0.30 - span(part, 0.10, 0.0) * 0.36)
	height = 0.46 + part * 0.22 + lip * 0.16 + fibre * 0.07 + broad * 0.08
	return tinted(light, broad * 0.06 + (number - 0.5) * 0.05), height


def earth():
	"""Trodden earth: clods of every size pressed into each other, crumbs between them, small stones, straw trodden in. 1.5 m"""
	broad = clouds(4, 4, 523, 5)
	height, own = 0.22 + broad * 0.20, np.zeros_like(X)
	for k, (count, share, tall) in enumerate(((8, 0.55, 0.34), (17, 0.55, 0.26), (37, 0.60, 0.17), (75, 0.5, 0.09))):
		x, y = X + clouds(count * 2, count * 2, 521 + k, 3) * 0.55 / count, Y + clouds(count * 2, count * 2, 541 + k, 3) * 0.55 / count
		near, edge, number = cells(count, count, 524 + k, x, y)
		lump = span(edge, 0.0, 0.35) * span(near, 0.80, 0.15) * (number < share)
		rise = height + lump * tall * (0.5 + number / share * 0.7)
		own = np.where(rise > height + 0.02, own * 0.4 + (number / share - 0.5) * 0.30 * lump, own)
		height = rise
	x, y = X + clouds(60, 60, 551, 2) * 0.012, Y + clouds(60, 60, 552, 2) * 0.012
	near, _, number = cells(24, 24, 530, x, y)
	size = 0.10 + (number - 0.80) * 1.3
	stone_ = span(near, size, size * 0.72) * (number > 0.80)
	grit = noise(150, 150, 532) * 0.6 + noise(75, 75, 533) * 0.4
	straw, r = np.zeros_like(X), np.random.default_rng(531)
	for _ in range(60):
		cx, cy, turn, long, bow, bright = r.random(), r.random(), r.uniform(0, 6.28), r.uniform(0.012, 0.05), r.uniform(-6, 6), r.uniform(0.4, 1)
		dx, dy = (X - cx + 0.5) % 1 - 0.5, (Y - cy + 0.5) % 1 - 0.5
		along, away = dx * np.cos(turn) + dy * np.sin(turn), dy * np.cos(turn) - dx * np.sin(turn)
		straw = np.maximum(straw, span(np.abs(away + along ** 2 * bow), 0.0022, 0.0008) * span(np.abs(along), long, long * 0.8) * bright)
	low = span(height, 0.52, 0.16)
	light = 0.50 * (1 + own + broad * 0.20 + grit * 0.22) * (1 - low * 0.42)
	light = light * (1 - stone_) + 0.56 * (0.8 + (number - 0.9) * 2.2 + grit * 0.12) * stone_
	height = np.maximum(height + grit * 0.05, stone_ * (0.50 + (size - near) * 1.2))
	light, height = light * (1 - straw * 0.7) + 0.66 * straw * 0.7, height + straw * 0.05
	return tinted(light + lean(height, 0.30), 0.02 + straw * 0.10 - stone_ * 0.05), height


SURFACES = {each.__name__: each for each in (wood, board, end, masonry, brick, stone, plaster, thatch, shingles, iron, weave, silk, bark, hide, felt, bone, slag, reef, horn, earth)}


def halved(picture):
	return (picture[::2, ::2] + picture[1::2, ::2] + picture[::2, 1::2] + picture[1::2, 1::2]) / 4


def write(name):
	colour, height = SURFACES[name]()
	colour = colour / colour.mean((0, 1)) * 0.5
	both = np.concatenate([halved(colour), np.repeat(halved(np.clip(height, 0, 1))[..., None], 3, -1)], 1)
	raw = (np.clip(both, 0, 1) * 255 + 0.5).astype(np.uint8).tobytes()
	OUT.mkdir(parents=True, exist_ok=True)
	path = OUT / f'{name}.webp'
	subprocess.run(['magick', '-size', f'{KEPT * 2}x{KEPT}', '-depth', '8', 'rgb:-', '-quality', '86', str(path)], input=raw, check=True)
	print(f'{name}: {path.stat().st_size // 1024} KB, light from {np.percentile(colour, 1) * 2:.2f} to {np.percentile(colour, 99) * 2:.2f} of its mean')


if __name__ == '__main__':
	for each in sys.argv[1:] or SURFACES:
		write(each)
