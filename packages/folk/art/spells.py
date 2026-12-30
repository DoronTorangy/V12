"""
The pictures the abilities are made of, painted in code: a slash, a wave's crest, ink, cracks, a moth.

    Blender --background --factory-startup --python spells.py                    all of them
    Blender --background --factory-startup --python spells.py -- ink splash      those named

They go to `public/textures/folk`, a square to a picture, or a page of squares for one that moves (`Flipbook.upright`:
read from the top left). Nearly all are painted in greys and coloured by the effect that uses them (`src/effects`), dark
in the body, light at the edge. The alpha is not only where a thing is but in what order it goes: an effect that is
eaten away (`erode`) loses the faint parts first, so what should be left at the end is the strongest.

A painter is given the places of its square: `u` and `v` go from 0 to 1 (right, up), `x` and `y` from -1 to 1, `r` and
`a` are how far from the middle and which way round. It gives back the greys (or a colour) and the alpha.
"""
import math
import os
import sys

import bpy
import numpy as np

SIDE = 256
FINE = SIDE * 2
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../public/textures/folk')

TURN = math.tau


class Place:
	"""The places of a square, as a painter reads them"""

	def __init__(self):
		line = (np.arange(FINE) + 0.5) / FINE
		self.u, down = np.meshgrid(line, line)
		self.v = 1 - down
		self.x = self.u * 2 - 1
		self.y = self.v * 2 - 1
		self.r = np.hypot(self.x, self.y)
		self.a = np.arctan2(self.y, self.x)


P = Place()

# ---- the brushes


def step(low, high, value):
	"""0 under `low`, 1 over `high`, smooth between (the other way round where `low` is the greater)"""
	t = np.clip((value - low) / (high - low), 0, 1)
	return t * t * (3 - 2 * t)


def line(distance, width):
	"""A soft line where a distance is nothing"""
	return np.exp(-((distance / width) ** 2))


def random_grid(seed, wide, high):
	return np.random.default_rng(seed).random((high, wide))


def cloud(u, v, across, up, seed=0, octaves=4, rough=0.55):
	"""Clouds from 0 to 1 that meet themselves at the edges: `across` and `up` lumps in a square"""
	total = np.zeros_like(u)
	most = 0.0
	strength = 1.0
	for octave in range(octaves):
		wide = across * 2**octave
		high = up * 2**octave
		grid = random_grid(seed * 101 + octave, wide, high)
		px = (u % 1) * wide
		py = (v % 1) * high
		column = np.floor(px).astype(int)
		row = np.floor(py).astype(int)
		fx = step(0, 1, px - column)
		fy = step(0, 1, py - row)
		right = (column + 1) % wide
		above = (row + 1) % high
		column = column % wide
		row = row % high
		low = grid[row, column] * (1 - fx) + grid[row, right] * fx
		top = grid[above, column] * (1 - fx) + grid[above, right] * fx
		total += (low * (1 - fy) + top * fy) * strength
		most += strength
		strength *= rough
	return np.clip((total / most - 0.5) * 1.5 + 0.5, 0, 1)


def cells(u, v, across, up, seed=0):
	"""Cells that meet themselves at the edges: how far the nearest middle is, the next one, and which cell it is"""
	first, second, name, _, _ = cells_about(u, v, across, up, seed)
	return first, second, name


def cells_about(u, v, across, up, seed=0):
	"""The same, and the way to the middle of the cell, for what is painted in each"""
	points = np.random.default_rng(seed).random((up, across, 2))
	names = np.random.default_rng(seed + 1).random((up, across))
	px = (u % 1) * across
	py = (v % 1) * up
	column = np.floor(px).astype(int)
	row = np.floor(py).astype(int)
	first = np.full(u.shape, 9.0)
	second = np.full(u.shape, 9.0)
	name = np.zeros(u.shape)
	to_x = np.zeros(u.shape)
	to_y = np.zeros(u.shape)
	for dy in (-2, -1, 0, 1, 2):
		for dx in (-2, -1, 0, 1, 2):
			c = (column + dx) % across
			r = (row + dy) % up
			ox = column + dx + points[r, c, 0] - px
			oy = row + dy + points[r, c, 1] - py
			d = np.hypot(ox, oy)
			nearer = d < first
			second = np.where(nearer, first, np.minimum(second, d))
			name = np.where(nearer, names[r, c], name)
			to_x = np.where(nearer, ox, to_x)
			to_y = np.where(nearer, oy, to_y)
			first = np.where(nearer, d, first)
	return first, second, name, to_x, to_y


def segment(x, y, ax, ay, bx, by):
	"""How far a place is from a line between two points, and how far along it"""
	dx = bx - ax
	dy = by - ay
	along = np.clip(((x - ax) * dx + (y - ay) * dy) / max(dx * dx + dy * dy, 1e-9), 0, 1)
	return np.hypot(x - ax - dx * along, y - ay - dy * along), along


def stroke(x, y, points, wide, thin):
	"""A tapering stroke through points: how much of it is there, from its middle (1) to its edge (0)"""
	most = np.zeros_like(x)
	many = len(points) - 1
	for i in range(many):
		(ax, ay), (bx, by) = points[i], points[i + 1]
		d, along = segment(x, y, ax, ay, bx, by)
		width = wide + (thin - wide) * (i + along) / many
		most = np.maximum(most, np.clip(1 - d / np.maximum(width, 1e-4), 0, 1))
	return most


def polygon(x, y, points):
	"""How far outside a convex shape a place is (under 0: inside)"""
	middle = np.mean(points, axis=0)
	most = np.full(x.shape, -9.0)
	for (ax, ay), (bx, by) in zip(points, points[1:] + points[:1]):
		nx, ny = by - ay, ax - bx
		length = math.hypot(nx, ny)
		nx, ny = nx / length, ny / length
		if (middle[0] - ax) * nx + (middle[1] - ay) * ny > 0:
			nx, ny = -nx, -ny
		most = np.maximum(most, (x - ax) * nx + (y - ay) * ny)
	return most


def curl(points, many=40):
	"""A smooth way through points"""
	points = [np.array(p, float) for p in points]
	points = [2 * points[0] - points[1], *points, 2 * points[-1] - points[-2]]
	way = []
	for i in range(1, len(points) - 2):
		a, b, c, d = points[i - 1 : i + 3]
		for t in np.arange(many) / many:
			way.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3)))
	way.append(tuple(points[-2]))
	return way


def lit_from_above(height, strength=1.0):
	"""The light on a relief, from the top left, about 0.5"""
	down, across = np.gradient(height, 2 / FINE)
	return np.clip(0.5 + (down * 0.8 + across * -0.45) * 0.16 * strength, 0, 1)


# ---- rings and walls: they run round, so they meet themselves at the left and right


def shockwave():
	"""A shock: a hard bright lip outside, streaks torn off behind it"""
	lip = 0.86 + 0.035 * (cloud(P.u, P.v * 0, 9, 1, 3) - 0.5) * 2
	streaks = cloud(P.u, P.v * 0.35, 40, 2, 5, 3)
	behind = np.clip(P.v / lip, 0, 1) ** 2.6 * (P.v < lip)
	edge = line(P.v - lip, 0.028) * 1.0
	tail = behind * step(0.3, 0.75, streaks + behind * 0.35)
	return np.clip(0.72 + 0.2 * streaks * behind + edge, 0, 1), np.clip(edge + tail * 0.55, 0, 1) * step(1, 0.95, P.v)


def ripplering():
	"""Water thrown outward over the ground: a rolling lip of foam, and the thin sheet of it behind, drawn out by its run"""
	lip = 0.8 + 0.12 * (cloud(P.u, P.v * 0, 6, 1, 11, 2) - 0.5)
	fingers = 0.12 * step(0.35, 0.9, cloud(P.u, P.v * 0.2, 18, 1, 12, 2))
	edge = lip + fingers
	inside = step(edge + 0.012, edge - 0.012, P.v)
	runs = cloud(P.u + 0.02 * np.sin(P.v * 7), P.v * 0.3, 30, 2, 13, 3)
	# (foam torn into lace: thick at the lip, a few shreds left behind it)
	lace = cloud(P.u + 0.03 * runs, P.v, 13, 6, 14, 4)
	behind = np.clip((edge - P.v) / 0.62, 0, 1)
	foam = inside * step(0.3 + 0.9 * behind, 0.42 + 0.95 * behind, lace + 0.25)
	body = inside * (1 - behind) ** 0.8
	value = np.maximum(0.45 + 0.35 * runs, foam)
	return np.clip(value, 0, 1), np.clip(np.maximum(body * (0.4 + 0.35 * runs), foam * (1 - behind**2)), 0, 1) * step(0, 0.1, P.v)


def wavecrest():
	"""The face of a wave: dark at its foot, streaks drawn up it, foam curling over its top and thrown off in drops"""
	top = 0.74 + 0.1 * np.sin(P.u * TURN) * 0.4 + 0.12 * (cloud(P.u, P.v * 0, 6, 1, 21) - 0.5)
	fingers = 0.16 * step(0.45, 0.85, cloud(P.u + 0.04 * np.sin(P.v * 9), P.v * 0, 22, 1, 22, 2))
	edge = top + fingers
	streaks = cloud(P.u + 0.05 * np.sin(P.v * 5 + P.u * TURN), P.v * 0.4, 26, 2, 23, 3)
	body = step(edge + 0.01, edge - 0.015, P.v)
	foam = body * step(top - 0.2, top - 0.02, P.v + 0.12 * (streaks - 0.5))
	lace = step(0.52, 0.68, cloud(P.u, P.v, 14, 7, 24)) * step(0.2, 0.7, P.v) * body
	drops = step(0.2, 0.12, cells(P.u, P.v, 26, 13, 25)[0]) * step(edge + 0.22, edge + 0.02, P.v) * (P.v > edge)
	value = 0.34 + 0.3 * P.v + 0.34 * (streaks - 0.4) + 0.2 * lace
	value = np.maximum(value * body, np.maximum(foam * (0.86 + 0.14 * streaks), drops))
	foot = step(0, 0.1, P.v + 0.06 * (streaks - 0.5))
	seen = 0.25 + 0.75 * step(0.0, 0.75, P.v + 0.4 * (streaks - 0.5))
	return value, np.maximum(body * foot * seen, drops * 0.9)


def flames_at(phase):
	"""A wall of flame at a moment: tongues that lean, split and let go of their tips"""
	rise = phase
	bend = 0.05 * np.sin(P.v * 7 - rise * TURN) * P.v
	u = P.u + bend
	slow = cloud(u, P.v * 0.5 - rise, 5, 2, 31, 3)
	fast = cloud(u, P.v - rise * 2, 11, 4, 32, 3)
	field = slow * 0.62 + fast * 0.38
	tongue = field * 1.18 - P.v * 0.92 + 0.12
	shape = step(0.1, 0.2, tongue)
	heart = step(0.3, 0.62, tongue)
	edge = line(tongue - 0.2, 0.06)
	return np.clip(0.66 + 0.34 * heart + 0.2 * edge * (1 - heart), 0, 1), shape * (0.35 + 0.65 * step(0.12, 0.55, tongue)) * step(0, 0.04, P.v)


def wind():
	"""Lines of wind: long thin strokes, each thick at its head"""
	value = np.zeros_like(P.u)
	random = np.random.default_rng(41)
	for _ in range(26):
		at = random.random()
		height = random.random() * 0.9 + 0.05
		long = 0.18 + 0.4 * random.random()
		thick = 0.004 + 0.016 * random.random() ** 2
		along = ((P.u - at) % 1) / long
		here = np.where(along < 1, along**1.4 * step(1, 0.96, along), 0)
		sway = 0.012 * np.sin(along * 5 + at * 20)
		value = np.maximum(value, here * line(P.v - height - sway, thick * (0.35 + 0.65 * along)))
	return np.clip(0.7 + 0.3 * value, 0, 1), np.clip(value * 1.15, 0, 1) * step(0, 0.05, P.v) * step(1, 0.95, P.v)


def stormveil():
	"""A sheet of storm cloud, torn into streaks that trail as it turns: thin on its near side, frayed on its far one"""
	# (every streak leans back from the middle outwards)
	u = P.u + 0.35 * P.v
	bend = 0.09 * (cloud(u, P.v, 3, 3, 45, 3) - 0.5)
	lumps = cloud(u + bend, P.v + bend * 2, 3, 7, 46, 5)
	holes = cloud(u - bend, P.v, 2, 3, 47, 3)
	across = step(0.02, 0.62, P.v) * step(1, 0.8, P.v + 0.22 * (lumps - 0.5))
	torn = step(0.3, 0.58, lumps * 0.65 + holes * 0.35) * across * 0.85
	light = lit_from_above(cloud(u + bend, P.v + bend * 2, 3, 7, 46, 2), 1.1)
	return np.clip(0.3 + 0.62 * light + 0.3 * (lumps - 0.4), 0, 1), np.clip(torn, 0, 1)


def beams():
	"""Light standing up out of the ground: shafts of it, brighter at the foot"""
	shafts = cloud(P.u, P.v * 0, 18, 1, 51, 3) ** 1.6
	fine = cloud(P.u, P.v * 0, 64, 1, 52, 2)
	fade = (1 - P.v) ** 1.5
	reach = step(0, 0.35, shafts * 1.3 - P.v * 0.8)
	foot = line(P.v, 0.05)
	return np.clip(0.55 + 0.45 * shafts + foot, 0, 1), np.clip(fade * reach * (0.35 + 0.8 * shafts * (0.6 + 0.4 * fine)) + foot * 0.6, 0, 1)


def porcelain():
	"""Glazed ware that has been through a fire: smoked, crazed all over, its blue flowers nearly gone, broken off along the top (one square is its whole height)"""
	first, second, name = cells(P.u, P.v, 5, 4, 65)
	seam = second - first
	plate = step(0.02, 0.06, seam)
	rim = line(seam - 0.08, 0.035)
	near, _, kind, to_x, to_y = cells_about(P.u, P.v, 3, 3, 64)
	petals = np.cos(np.arctan2(to_y, to_x) * 6 + kind * TURN)
	flower = step(0.03, -0.03, near - 0.2 - 0.07 * petals) * step(0.05, 0.09, near)
	ring = line(near - 0.36, 0.02)
	# (what is left of the painting: worn off in patches)
	left = step(0.42, 0.66, cloud(P.u, P.v, 4, 4, 71, 3))
	paint = np.clip(flower + ring, 0, 1) * left * 0.6
	# (its craze: a net of hairs, gone brown)
	one, two, _ = cells(P.u, P.v, 17, 14, 73)
	craze = line(two - one, 0.05) * (0.35 + 0.65 * cloud(P.u, P.v, 6, 5, 74, 2))
	soot = step(0.36, 0.78, cloud(P.u, P.v, 3, 3, 72, 4) + 0.22 * P.v)
	gloss = lit_from_above(cloud(P.u, P.v, 5, 4, 62, 2) * 0.8 + plate * 0.05)
	light = np.clip(0.70 + 0.10 * (name - 0.5) + 0.22 * (gloss - 0.5) + 0.16 * rim, 0, 1)
	color = light[..., None] * np.array([0.90, 0.83, 0.74])
	color = color * (1 - paint[..., None] * (1 - np.array([0.34, 0.42, 0.58])))
	color = color * (1 - 0.55 * craze[..., None] * (1 - np.array([0.42, 0.28, 0.20])))
	color = color * (1 - 0.62 * soot[..., None])
	# (each plate broken off at a height of its own)
	edge = 0.72 + 0.34 * (name - 0.5) + 0.07 * (cloud(P.u, P.v, 12, 10, 75, 2) - 0.5)
	whole = step(edge + 0.012, edge - 0.012, P.v) * step(0.0, 0.02, P.v)
	return color, plate * whole * np.clip(0.62 + 0.25 * name + 0.15 * rim + 0.15 * soot, 0, 1)


def goldseams():
	"""Cracks mended in gold: thin where they run, thick where they meet"""
	bent_u = P.u + 0.03 * (cloud(P.u, P.v, 6, 6, 63) - 0.5)
	bent_v = P.v + 0.03 * (cloud(P.u, P.v, 6, 6, 64) - 0.5)
	first, second, _ = cells(bent_u, bent_v, 5, 4, 65)
	width = 0.02 + 0.05 * cloud(P.u, P.v, 5, 5, 66) ** 2
	seam = step(width, width * 0.35, second - first)
	halo = np.exp(-((second - first) / 0.1)) * 0.28
	return np.clip(0.6 + 0.4 * seam, 0, 1), np.clip(seam + halo, 0, 1)


# ---- strips: they run along


def slash():
	"""One stroke of a broad brush: hard and white at its outer edge, dry bristles inside, thin at its beginning"""
	bristles = cloud(P.u * 0.25, P.v, 3, 40, 71, 3)
	rough = cloud(P.u, P.v, 6, 14, 72)
	begun = step(0, 0.55, P.u) * step(1, 0.95, P.u)
	depth = 0.25 + 0.7 * step(0, 0.8, P.u)
	body = np.clip(1 - (0.9 - P.v) / depth, 0, 1) * step(0.95, 0.9, P.v)
	torn = body**0.9 * (0.3 + 1.1 * step(0.32, 0.62, bristles + body * 0.3)) - 0.3 * rough * (1 - body)
	edge = line(P.v - 0.87, 0.045) * begun
	return np.clip(0.26 + 0.34 * bristles + 0.3 * body**2 + edge, 0, 1), np.clip(torn * begun * 0.85 + edge, 0, 1)


def tail():
	"""What a thing that flies leaves behind it: thick and torn at its head (the right), threads at its end"""
	middle = np.abs(P.y + 0.12 * np.sin(P.u * 9) * (1 - P.u))
	wide = 0.12 + 0.8 * P.u**1.3
	threads = cloud(P.u * 0.4, P.v, 4, 22, 81, 3)
	body = np.clip(1 - middle / wide, 0, 1)
	order = np.clip(body**0.8 * (0.35 + 0.8 * threads) * step(0, 0.5, P.u) + 0.35 * body**3 * P.u, 0, 1)
	return np.clip(0.55 + 0.6 * body**1.5 * (0.6 + 0.4 * threads), 0, 1), order * step(1, 0.94, P.u)


def volley():
	"""Three arrows of a shower, heads up the picture the way it flies, the air torn white behind each"""
	value = np.zeros_like(P.x)
	alpha = np.zeros_like(P.x)
	for x, head, long in ((-0.62, 0.42, 0.82), (0.02, 0.94, 0.9), (0.6, 0.1, 0.8)):
		foot = head - long
		off = np.abs(P.x - x)
		up = (P.y - foot) / long
		there = (up > 0) & (up < 1)
		shaft = step(0.036, 0.022, off) * there
		blade = step(0.0, -0.012, off - 0.085 * np.clip((1 - up) / 0.16, 0, 1) * (up > 0.84)) * (up > 0.84) * there
		vane = step(0.0, -0.012, off - 0.075 * step(0.3, 0.2, up) * step(0, 0.06, up)) * there
		torn = step(0.05, 0, off) * step(foot - 0.95, foot + 0.2, P.y) * (P.y < foot + 0.2) * 0.55
		value = np.maximum.reduce([value, 0.78 * shaft, 0.95 * blade, vane * (0.8 + 0.2 * np.sin(up * 160)), torn / 0.55])
		alpha = np.maximum.reduce([alpha, shaft, blade, vane, torn])
	return value, alpha


def furrow():
	"""Ground ploughed open: a dark trench, clods pushed up along both its lips"""
	wander = 0.1 * (cloud(P.u, P.v * 0, 5, 1, 91) - 0.5)
	off = np.abs(P.y + wander)
	lumps = cloud(P.u, P.v, 18, 9, 92)
	trench = step(0.42 + 0.12 * lumps, 0.24, off)
	lips = line(off - 0.52 - 0.08 * lumps, 0.16) * step(0.3, 0.6, lumps)
	relief = lit_from_above(lumps * 0.35 + lips * 0.3 - trench * 0.4, 0.8)
	value = np.clip(relief * (1 - 0.72 * trench) + 0.1 * lips, 0, 1)
	return value, np.clip(trench * 0.9 + lips * 0.95, 0, 1) * step(0, 0.08, P.u) * step(1, 0.92, P.u)


def rope():
	"""Tarred rope, laid of three strands"""
	twist = (P.u * 6 + P.v * 0.9) % 1
	strand = np.sin(twist * math.pi) ** 0.7
	across = np.clip(1 - (P.y / 0.62) ** 2, 0, 1)
	fibre = cloud(P.u * 1 + P.v * 0.15, P.v, 40, 8, 101, 2)
	value = (0.25 + 0.6 * strand) * (0.45 + 0.55 * across**0.6) * (0.8 + 0.3 * fibre) + 0.22 * line(P.y - 0.25, 0.14) * strand
	edge = 0.55 + 0.1 * strand
	return np.clip(value, 0, 1), step(edge + 0.03, edge - 0.03, np.abs(P.y))


def chain():
	"""An anchor's chain: a link seen flat, a link seen on edge"""
	flat = np.zeros_like(P.u)
	value = np.zeros_like(P.u)
	for middle in (0.25, 1.25, -0.75):
		dx = np.maximum(np.abs(P.u - middle) - 0.17, 0) * 2.6
		ring = np.abs(np.hypot(dx, P.y * 0.62) - 0.36)
		link = step(0.15, 0.11, ring)
		value = np.where(link > 0.5, 0.3 + 0.55 * np.clip(1 - ring / 0.15, 0, 1) ** 0.7 + 0.2 * step(-0.2, 0.6, P.y), value)
		flat = np.maximum(flat, link)
	for middle in (0.75, -0.25):
		dx = np.maximum(np.abs(P.u - middle) - 0.27, 0) * 2.6
		bar = np.hypot(dx, P.y * 0.9)
		link = step(0.2, 0.16, bar)
		value = np.where(link > 0.5, 0.28 + 0.6 * np.clip(1 - np.abs(P.y - 0.05) / 0.2, 0, 1), value)
		flat = np.maximum(flat, link)
	return np.clip(value, 0, 1), flat


def silk():
	"""Threads of silk drawn tight, wound about each other, a drop of light here and there"""
	value = np.zeros_like(P.u)
	for k in range(5):
		turn = (P.u * (1 + k % 2) + k / 5) * TURN
		height = 0.38 * np.sin(turn)
		near = 0.6 + 0.4 * np.cos(turn)
		value = np.maximum(value, line(P.y - height, 0.05 + 0.03 * near) * (0.45 + 0.55 * near))
	drops = line(np.hypot((P.u - 0.31) * 3, P.y - 0.36), 0.1) + line(np.hypot((P.u - 0.78) * 3, P.y + 0.35), 0.08)
	return np.clip(0.55 + 0.45 * value + drops, 0, 1), np.clip(value + drops * 0.8, 0, 1)


def lightning_at(seed):
	"""A bolt from side to side: a white core that kinks, branches that die out, a sheath of light"""
	random = np.random.default_rng(110 + seed)

	def broken(ax, ay, bx, by, rough, depth):
		if depth == 0:
			return [(ax, ay)]
		push = (random.random() - 0.5) * rough
		mx, my = (ax + bx) / 2 + push * 0.12, (ay + by) / 2 + push
		return broken(ax, ay, mx, my, rough * 0.56, depth - 1) + broken(mx, my, bx, by, rough * 0.56, depth - 1)

	main = broken(-1.02, 0, 1.02, 0, 0.75, 5) + [(1.02, 0)]
	core = stroke(P.x, P.y, main, 0.035, 0.035)
	glow = stroke(P.x, P.y, main, 0.2, 0.2)
	for _ in range(5):
		start = main[random.integers(3, len(main) - 6)]
		up = 1 if random.random() > 0.5 else -1
		reach = 0.25 + 0.3 * random.random()
		branch = broken(start[0], start[1], start[0] + reach, start[1] + up * reach * 1.3, 0.3, 3)
		core = np.maximum(core, stroke(P.x, P.y, branch, 0.024, 0.004))
		glow = np.maximum(glow, stroke(P.x, P.y, branch, 0.12, 0.02) * 0.8)
	return np.clip(0.45 + core * 1.6, 0, 1), np.clip(np.sqrt(core) * 1.1 + glow**2 * 0.38, 0, 1) * step(1, 0.9, np.abs(P.y))


# ---- marks on the ground


def cracks_from(seed, arms):
	"""Cracks running out from the middle: how much of one is at each place, and how deep it still is there"""
	random = np.random.default_rng(seed)
	crack = np.zeros_like(P.x)

	def run(x, y, way, wide, long, depth):
		nonlocal crack
		points = [(x, y)]
		steps = 7
		for i in range(steps):
			way += (random.random() - 0.5) * 0.85
			x += math.cos(way) * long / steps
			y += math.sin(way) * long / steps
			points.append((x, y))
			if depth and i in (1, 3, 4) and random.random() < 0.75:
				run(x, y, way + (0.7 if random.random() > 0.5 else -0.7), wide * 0.55, long * 0.42, depth - 1)
		crack = np.maximum(crack, stroke(P.x, P.y, points, wide, 0.004))

	for arm in range(arms):
		way = (arm + 0.6 * random.random()) / arms * TURN
		run(math.cos(way) * 0.05, math.sin(way) * 0.05, way, 0.07, 0.72 + 0.22 * random.random(), 2)
	return crack


def cracks():
	"""Broken ground, dark: cracks, the plates between them tipped"""
	crack = cracks_from(121, 9)
	open_ = step(0.05, 0.45, crack)
	ground = lit_from_above(cloud(P.u, P.v, 9, 9, 122) * 0.3 - open_ * 0.3, 0.9)
	lip = step(0, 0.06, crack) * (1 - open_)
	middle = step(0.42, 0.0, P.r + 0.2 * (cloud(P.u, P.v, 7, 7, 123) - 0.5))
	return np.clip(ground * (1 - 0.9 * open_) * (0.35 + 0.65 * lip), 0, 1), np.clip(open_ * 0.95 + lip * 0.4 + middle * 0.45, 0, 1)


def molten():
	"""What glows in those cracks, the hottest nearest the middle (laid over `cracks`)"""
	crack = cracks_from(121, 9)
	heat = np.clip(1.12 - P.r, 0, 1)
	core = step(0.3, 0.75, crack)
	halo = step(0, 0.5, crack) * 0.4
	return np.clip(0.6 + 0.5 * core * heat, 0, 1), np.clip((core + halo) * (0.25 + 0.75 * heat), 0, 1)


def web():
	"""A web laid on the ground: thirteen threads out, a spiral between them that sags"""
	arms = 13
	spread = np.random.default_rng(131).random(arms) * 0.3
	ways = (np.arange(arms) + spread) / arms * TURN
	thread = np.zeros_like(P.x)
	turned = (P.a - ways[0]) % TURN
	ordered = np.sort((ways - ways[0]) % TURN)
	for way in ways:
		d, _ = segment(P.x, P.y, 0, 0, math.cos(way) * 0.96, math.sin(way) * 0.96)
		thread = np.maximum(thread, line(d, 0.011))
	at = np.searchsorted(ordered, turned.ravel()).reshape(turned.shape)
	low = ordered[np.clip(at - 1, 0, arms - 1)]
	high = np.append(ordered, TURN)[np.clip(at, 0, arms)]
	between = np.clip((turned - low) / np.maximum(high - low, 1e-6), 0, 1)
	sag = P.r / (1 - 0.16 * np.sin(between * math.pi))
	for ring in range(1, 9):
		thread = np.maximum(thread, line(sag - (ring / 9) ** 0.9 * 0.93 - 0.02 * np.sin(ring * 7), 0.0085) * 0.85)
	dew = step(0.5, 0.95, cloud(P.u, P.v, 40, 40, 132, 1)) * thread
	return np.clip(0.65 + 0.35 * dew, 0, 1), np.clip(thread * (0.72 + 0.4 * dew), 0, 1)


def ring_of(radius, width):
	return line(P.r - radius, width)


def sigil(inside, rim=0.93):
	"""A sign drawn on the ground in light: two circles round what is `inside`, the hand that drew it seen in the line"""
	hand = 0.75 + 0.35 * cloud(P.u, P.v, 12, 12, 141)
	rings = np.maximum(ring_of(rim, 0.013), ring_of(rim - 0.07, 0.007) * 0.8)
	drawn = np.clip(np.maximum(rings, inside) * hand, 0, 1)
	halo = np.exp(-np.abs(P.r - rim) / 0.05) * 0.16 * (P.r < rim + 0.03)
	return np.clip(0.6 + 0.4 * drawn, 0, 1), np.clip(drawn + halo, 0, 1) * step(1, 0.985, P.r)


def folded(times):
	"""The square folded round its middle so many times: a place in a wedge, along it and across it"""
	wedge = TURN / times
	turned = (P.a + wedge / 2) % wedge - wedge / 2
	return P.r * np.cos(turned), P.r * np.sin(turned)


def sigil_tide():
	"""The sea's: waves chasing each other round a shell"""
	along, across = folded(8)
	hook = np.hypot(along - 0.68, across - 0.03)
	wave = np.maximum(line(hook - 0.13, 0.014) * (across > -0.06), line(np.hypot(along - 0.7, across - 0.07) - 0.055, 0.012))
	shell = np.zeros_like(P.x)
	for rib in range(7):
		way = math.pi / 2 + (rib - 3) * 0.3
		d, _ = segment(P.x, P.y + 0.26, 0, 0, math.cos(way) * 0.62, math.sin(way) * 0.62)
		shell = np.maximum(shell, line(d, 0.012))
	fan = np.hypot(P.x, P.y + 0.26)
	scallop = 0.62 + 0.03 * np.abs(np.sin((P.a) * 10))
	shell = np.maximum(shell, line(fan - scallop, 0.015)) * (np.abs(np.arctan2(P.x, P.y + 0.26)) < 0.98)
	return sigil(np.maximum(np.maximum(wave, shell * (P.r < 0.5)), ring_of(0.48, 0.008)))


def sigil_kiln():
	"""The kiln's: a sun of tiles, a flame in every second one"""
	along, across = folded(12)
	tile = np.maximum(np.abs(along - 0.66) / 0.13, np.abs(across) / (0.17 * along))
	tiles = line(tile - 0.86, 0.07)
	flame = polygon(along, across, [(0.6, -0.035), (0.6, 0.035), (0.74, 0)])
	star = np.minimum(np.maximum(np.abs(P.x), np.abs(P.y)), np.maximum(np.abs(P.x + P.y), np.abs(P.x - P.y)) * 0.7071)
	stars = np.maximum(line(star - 0.34, 0.012), line(star - 0.26, 0.007))
	return sigil(np.maximum(np.maximum(tiles, line(flame, 0.012)), stars))


def sigil_wind():
	"""The high grass's: feathers round a ram's two horns"""
	along, across = folded(10)
	quill = line(across, 0.007) * (along > 0.52) * (along < 0.83)
	vane = line(np.abs(across) - 0.075 * np.sin(np.clip((along - 0.54) / 0.27, 0, 1) * math.pi) ** 0.7, 0.01) * (along > 0.53) * (along < 0.82)
	way = curl([(0.04, 0.2), (0.24, 0.32), (0.4, 0.1), (0.3, -0.2), (0.13, -0.12), (0.2, 0.05)])
	horns = stroke(np.abs(P.x), P.y, way, 0.07, 0.012)
	horns = line(horns - 0.35, 0.18) * (horns > 0.02)
	return sigil(np.maximum(np.maximum(quill, vane), horns))


def moth_shape(open_, x, y):
	"""A moth from above, its wings so far open: its body, its wings, and how dark they are drawn"""
	x = np.abs(x) / max(open_, 0.12)
	fore = polygon(x, y, [(0.02, 0.12), (0.62, 0.62), (0.9, 0.5), (0.74, 0.08), (0.3, -0.08)]) - 0.06
	hind = np.hypot((x - 0.36) / 1.15, (y + 0.28) / 1.0) - 0.3
	tail_ = polygon(x, y, [(0.3, -0.4), (0.52, -0.42), (0.5, -0.84), (0.44, -0.86)]) - 0.03
	wings = np.minimum(np.minimum(fore, hind), tail_)
	eye = np.hypot(x - 0.58, y - 0.34)
	veins = line(np.sin(np.arctan2(y + 0.1, x) * 9), 0.22) * 0.4
	body = np.hypot(x * max(open_, 0.12) / 0.075, (y + 0.02) / 0.36) - 1
	return body, wings, eye, veins


def sigil_moth():
	"""The moth woods': a moth in a ring of moons"""
	_, wings, eye, veins = moth_shape(1, P.x / 0.56, P.y / 0.56 - 0.12)
	outline = line(wings, 0.03) + line(eye - 0.12, 0.03) * (wings < 0) + veins * 0.5 * (wings < -0.02)
	along, across = folded(8)
	moon = np.hypot(along - 0.75, across)
	bite = np.hypot(along - 0.75, across - 0.04)
	moons = step(0.075, 0.065, moon) * step(0.055, 0.065, bite)
	return sigil(np.maximum(outline, moons), 0.95)


def sigil_mask():
	"""The dusk court's: one mask looking out of a wheel of blades"""
	along, across = folded(16)
	blade = polygon(along, across, [(0.62, 0), (0.7, -0.03), (0.87, 0), (0.7, 0.03)])
	x, y = P.x / 0.52, P.y / 0.52
	face = np.hypot(x / 0.72, (y - 0.02) / np.where(y > 0, 0.72, 0.98)) - 1
	eye = np.hypot((np.abs(x) - 0.3 - (y - 0.1) * 0.25) / 0.2, (y - 0.12) / 0.085) - 1
	horn = stroke(np.abs(x), y, curl([(0.4, 0.55), (0.62, 0.85), (0.5, 1.1)]), 0.12, 0.01)
	drawn = np.maximum(line(face, 0.035), step(0.05, -0.05, eye))
	return sigil(np.maximum(np.maximum(drawn, step(0, 0.15, horn)), line(blade, 0.01)), 0.95)


def suckers():
	"""Where an arm lay: rings of suckers, large to small, in a curl"""
	way = curl([(-0.8, -0.35), (-0.3, -0.62), (0.35, -0.5), (0.62, 0.02), (0.36, 0.48), (-0.1, 0.42), (-0.2, 0.08), (0.08, -0.05)], 12)
	mark = np.zeros_like(P.x)
	travelled = 0.0
	last = way[0]
	many = len(way)
	for i, point in enumerate(way):
		travelled += math.hypot(point[0] - last[0], point[1] - last[1])
		last = point
		size = 0.125 * (1 - i / many * 0.72)
		if travelled < size * 1.75:
			continue
		travelled = 0.0
		d = np.hypot(P.x - point[0], P.y - point[1])
		mark = np.maximum(mark, np.maximum(line(d - size * 0.72, size * 0.17), line(d, size * 0.2) * 0.7))
	return 0.5 + 0.5 * mark, mark


def hoof():
	"""A cloven print pressed into the ground"""
	x = np.abs(P.x)
	half = np.hypot((x - 0.34 - 0.1 * (P.y > 0) * P.y) / 0.27, (P.y - 0.02) / 0.72) - 1
	deep = step(0.06, -0.12, half)
	relief = lit_from_above(-deep * 0.5, 0.9)
	return np.clip(relief * (1 - 0.55 * deep), 0, 1), np.clip(deep * 0.92 + line(half, 0.12) * 0.4, 0, 1)


# ---- things in the air


def splash_at(phase):
	"""Water thrown up in a crown, from the blow to the last drops: its foot at the bottom of the square"""
	rise = math.sin(min(phase * 1.4, 1) * math.pi * 0.5)
	fall = max(0.0, phase - 0.4) / 0.6
	random = np.random.default_rng(151)
	bend = 0.05 * (cloud(P.u, P.v, 5, 5, 152) - 0.5)
	x = P.x + bend
	y = P.v + bend
	# how much water there is at a place: round lumps that run into each other
	water = np.zeros_like(P.x)

	def lump(at_x, at_y, size, long=1.0):
		return np.exp(-(((x - at_x) / size) ** 2 + ((y - at_y) / (size * 0.5 * long)) ** 2))

	for i in range(11):
		lean = (i - 5) / 5 + (random.random() - 0.5) * 0.14
		height = (0.4 + 0.52 * random.random()) * (1 - 0.3 * abs(lean)) * rise
		wide = (0.1 + 0.05 * random.random()) * (1 - 0.5 * fall)
		sag = fall * (0.2 + 0.25 * random.random())
		for t in np.linspace(0, 1, 9):
			out = lean * (0.26 + 0.52 * t**1.5 * (0.6 + 0.4 * phase))
			up = height * t * (2 - t) - sag * t
			water += 0.62 * lump(out, up, wide * (1 - 0.6 * t), 1.9)
		# (its tip lets go, and what let go flies on)
		loose = height + 0.1 * phase - fall * 0.34
		water += 0.95 * lump(lean * (0.74 + 0.16 * phase), loose, 0.05 * (1.1 - fall * 0.5), 1.5) * (phase > 0.15)
		water += 0.9 * lump(lean * (0.6 + 0.35 * phase) + 0.05, loose + 0.13 * rise, 0.034, 1.3) * (phase > 0.25)
	# (thin places open as it comes down)
	holes = cloud(P.u + 0.04 * np.sin(P.v * 9), P.v * 0.5, 9, 4, 153, 3)
	water = water * (1 - 0.9 * step(0.75 - 0.5 * fall, 0.95 - 0.35 * fall, holes) * step(0, 0.3, phase))
	inside = step(0.36, 0.5, water)
	lip = inside * step(1.0, 0.45, water)
	# (drawn up out of its foot, and out to both sides)
	way = np.arctan2(P.v + 0.35, P.x) / math.pi
	streaks = cloud(way, P.v * 0.3, 46, 2, 154, 3)
	value = 0.42 + 0.34 * y + 0.34 * (streaks - 0.4) + 0.5 * lip * step(0, 0.25, y)
	order = inside * (0.35 + 0.35 * np.clip(water - 0.4, 0, 1) + 0.3 * streaks)
	return np.clip(value, 0, 1), order * step(0, 0.04, P.v)


def lumps_of(seed, many, spread, big, small):
	"""A heap of round lumps: the height of the heap, and how far outside of it a place is"""
	random = np.random.default_rng(seed)
	height = np.full(P.x.shape, -1.0)
	for i in range(many):
		way = random.random() * TURN
		out = spread * math.sqrt(random.random())
		size = big + (small - big) * (out / max(spread, 1e-6)) + 0.05 * random.random()
		cx, cy = math.cos(way) * out, math.sin(way) * out
		d = np.hypot(P.x - cx, P.y - cy) / size
		height = np.maximum(height, np.where(d < 1, np.sqrt(np.clip(1 - d * d, 0, 1)) * size, -d + 0.999 - 1))
	return height


def billow(seed):
	"""A puff of dust or smoke: soft lumps lit from above, worn thin at its edge, the middle going last"""
	height = lumps_of(160 + seed, 30, 0.44, 0.4, 0.16)
	wisps = cloud(P.u, P.v, 5, 5, 170 + seed, 4)
	light = lit_from_above(height + wisps * 0.1, 1.5)
	value = 0.68 + 0.26 * light + 0.12 * P.v + 0.14 * (wisps - 0.5)
	worn = step(0.98, 0.35, P.r + 0.5 * (wisps - 0.5))
	order = step(-0.05, 0.3, height + 0.35 * (wisps - 0.5)) * worn * (0.3 + 0.7 * np.clip(height * 1.6 + wisps * 0.4, 0, 1))
	return np.clip(value, 0, 1), np.clip(order, 0, 1)


def heated(heat):
	"""The colours of a fire by how hot it is, from soot to white"""
	stops = [0, 0.18, 0.36, 0.56, 0.78, 1]
	colors = np.array([(0.2, 0.17, 0.18), (0.36, 0.16, 0.13), (0.78, 0.2, 0.06), (1, 0.46, 0.07), (1, 0.8, 0.26), (1, 0.98, 0.85)])
	return np.stack([np.interp(heat, stops, colors[:, channel]) for channel in range(3)], axis=-1)


def fireball(i):
	"""A burst of powder: lumps of fire that swell, go out from their outsides in, and are smoke in the end"""
	t = i / 7
	reach = 0.5 + 0.42 * (1 - (1 - t) ** 2.5)
	x = P.x / reach
	y = (P.y - 0.08 * t) / reach
	round_ = np.hypot(x, y)
	# (the lumps are bigger towards its middle, as on a ball, and turn outwards as it swells)
	ball = np.arcsin(np.clip(round_, 0, 1)) / np.maximum(round_, 1e-6) * 0.2
	near, second, name = cells(0.5 + x * ball, 0.5 + y * ball + 0.05 * t, 6, 6, 91)
	rough = cloud(P.u, P.v - 0.1 * t, 6, 6, 92, 4)
	lump = np.clip(1 - near * 1.15, 0, 1)
	height = np.sqrt(np.clip(1 - round_**2, 0, 1)) * 0.6 + lump * 0.3 + rough * 0.12
	inside = 0.86 + 0.18 * lump + 0.2 * (rough - 0.5) - round_
	# (fire shows in the clefts between the lumps longest; each lump goes dark at a time of its own)
	heat = 1.2 - 1.5 * t + 0.55 * np.clip(near - 0.25, 0, 1) - 0.3 * round_ * (1 - t) + 0.3 * (name - 0.5) + 0.3 * (rough - 0.5)
	light = 1 + (lit_from_above(height, 1.6) - 0.5) * (0.35 + 0.9 * t)
	color = np.clip(heated(np.clip(heat, 0, 1)) * light[..., None], 0, 1)
	worn = step(1.15 * t - 0.45, 1.15 * t - 0.2, rough * 0.6 + height * 0.5)
	return color, step(0, 0.07, inside) * worn * (1 - 0.35 * t)


def wool(seed):
	"""A tuft of storm cloud: torn, drawn out into curls at its edge, seen through nearly everywhere"""
	random = np.random.default_rng(180 + seed)
	x, y = P.x, P.y
	# (whirls that wind the cloud up round them: what makes the curls)
	for _ in range(5):
		way, out = random.random() * TURN, 0.2 + 0.4 * random.random()
		dx, dy = x - math.cos(way) * out, y - math.sin(way) * out
		turn = np.exp(-(dx * dx + dy * dy) / 0.07) * random.choice((-2.6, 2.6))
		x = x + dx * (np.cos(turn) - 1) - dy * np.sin(turn)
		y = y + dx * np.sin(turn) + dy * (np.cos(turn) - 1)
	lumps = cloud(x * 0.5 + 0.5, y * 0.5 + 0.5, 3, 5, 181 + seed, 5)
	body = step(0.95, 0.15, np.hypot(P.x, P.y * 1.25) + 0.7 * (0.5 - lumps))
	torn = step(0.34, 0.8, lumps) * body
	light = lit_from_above(lumps, 0.7)
	return np.clip(0.5 + 0.5 * light + 0.12 * P.y, 0, 1), np.clip(torn * 0.75, 0, 1)


def ink(seed):
	"""Ink thrown on water: a blot, thick fingers curling out of it, beads shaken off"""
	random = np.random.default_rng(190 + seed)
	x = P.x + 0.16 * (cloud(P.u, P.v, 4, 4, 191 + seed) - 0.5)
	y = P.y + 0.16 * (cloud(P.u, P.v, 4, 4, 291 + seed) - 0.5)
	ink_ = np.clip(1.25 - np.hypot(x, y) / 0.44, 0, 1) ** 0.5
	for i in range(8):
		way = (i + random.random() * 0.8) / 8 * TURN
		long = 0.52 + 0.36 * random.random()
		bend = (random.random() - 0.35) * 2.2
		points = []
		for t in np.linspace(0.2, 1, 7):
			turned = way + bend * t * t
			points.append((math.cos(turned) * long * t, math.sin(turned) * long * t))
		ink_ = np.maximum(ink_, stroke(x, y, points, 0.24, 0.045) ** 0.55)
		tip = points[-1]
		ink_ = np.maximum(ink_, np.clip(1 - np.hypot(x - tip[0], y - tip[1]) / (0.06 + 0.05 * random.random()), 0, 1) ** 0.5)
	inside = step(0.12, 0.22, ink_)
	sheen = lit_from_above(ink_ * 0.4 + 0.1 * cloud(P.u, P.v, 7, 7, 391 + seed), 2)
	value = 0.3 + 0.55 * step(0.5, 0.75, sheen) + 0.7 * line(ink_ - 0.2, 0.09)
	return np.clip(value, 0, 1), inside * (0.35 + 0.65 * ink_)


def drop():
	"""A drop of something wet, falling: heavy at its foot, a light in it"""
	height = (P.y + 0.9) / 1.8
	wide = 0.42 * np.sqrt(np.clip(height, 0, 1)) * np.clip(1 - height, 0, 1) ** 0.85 * 2.1
	d = np.abs(P.x) - wide
	inside = step(0.02, -0.03, d) * (height > 0) * (height < 1)
	light = line(np.hypot((P.x + 0.12) * 1.6, P.y + 0.42), 0.13)
	return np.clip(0.42 + 0.4 * line(d, 0.07) + light, 0, 1), inside


def kite():
	"""A small kite, its tail behind it: it points up"""
	paper = polygon(P.x, P.y - 0.24, [(0, 0.72), (0.5, 0.12), (0, -0.62), (-0.5, 0.12)])
	inside = step(0.01, -0.01, paper)
	bars = np.maximum(line(P.x, 0.02), line(P.y - 0.36, 0.018)) * inside
	halves = np.where((P.x > 0) == (P.y > 0.36), 0.95, 0.62)
	tail_ = stroke(P.x, P.y, curl([(0, -0.36), (0.12, -0.55), (-0.1, -0.74), (0.05, -0.96)]), 0.03, 0.015)
	bows = np.zeros_like(P.x)
	for bx, by in ((0.1, -0.56), (-0.08, -0.75)):
		aside = np.abs(P.x - bx)
		bows = np.maximum(bows, step(0.02, -0.02, aside - 0.13) * step(0.02, -0.02, np.abs(P.y - by) - aside * 0.7))
	return np.clip(halves * inside - 0.45 * bars + tail_ + bows * 0.8, 0, 1), np.clip(inside + step(0, 0.4, tail_) + bows, 0, 1)


def moth_at(open_):
	"""A moth beating its wings, seen from above: it flies up the square"""
	body, wings, eye, veins = moth_shape(open_, P.x, P.y)
	inside = step(0.02, -0.02, np.minimum(wings, body))
	rim = line(wings + 0.03, 0.035)
	value = 0.42 + 0.35 * rim - 0.2 * veins + 0.4 * line(eye - 0.11, 0.035) - 0.3 * step(0.09, 0.05, eye) + 0.2 * P.r
	value = np.where(body < 0, 0.85, value)
	return np.clip(value, 0, 1), inside


def burst():
	"""A bang: a star with a ragged number of points, hot in the middle"""
	points = 11
	reach = np.random.default_rng(201).random(points) * 0.42 + 0.55
	at = ((P.a / TURN) % 1) * points
	arm = np.floor(at).astype(int) % points
	across = np.abs(at - np.floor(at) - 0.5) * 2
	edge = 0.24 + (reach[arm] - 0.24) * (1 - across) ** 1.7
	inside = np.clip(1 - P.r / edge, 0, 1)
	return np.clip(0.5 + 0.9 * inside, 0, 1), step(0, 0.16, inside) * np.clip(0.45 + 0.9 * inside, 0, 1)


def confetti(kind):
	"""A bit of coloured paper: square, torn, a streamer, a star"""
	if kind == 0:
		inside = step(0.02, -0.02, polygon(P.x, P.y, [(-0.62, -0.5), (0.5, -0.66), (0.64, 0.48), (-0.5, 0.64)]))
	elif kind == 1:
		inside = step(0.02, -0.02, polygon(P.x, P.y, [(-0.7, -0.4), (0.62, -0.62), (0.2, 0.7)]))
	elif kind == 2:
		inside = step(0.02, -0.02, np.abs(P.x - 0.34 * np.sin(P.y * 6)) - 0.16) * (np.abs(P.y) < 0.9)
	else:
		reach = 0.45 + 0.4 * np.cos(P.a * 5 - math.pi / 2)
		inside = step(0.03, -0.03, P.r - reach)
	fold = 0.72 + 0.28 * step(-0.1, 0.1, P.x * 0.7 + P.y + 0.25 * np.sin(P.y * 6))
	return fold, inside


def horn_note(kind):
	"""A horn's note as the herders cut it in bone: one ram's horn curled up, or a pair of them"""

	def curled(x, y):
		points = []
		for t in np.linspace(0, 1, 60):
			way = -0.5 + t * TURN * 1.35
			out = 0.78 * (1 - t) ** 0.75 + 0.08
			points.append((math.cos(way) * out, math.sin(way) * out))
		return step(0, 0.3, stroke(x, y, points, 0.2, 0.06)), 0.72 + 0.28 * step(-0.3, 0.3, np.sin(np.arctan2(y, x) * 11 + np.hypot(x, y) * 9))

	if kind % 2 == 0:
		mark, notches = curled(P.x, P.y)
		return notches, mark
	mirrored = (np.abs(P.x) - 0.5) * 2
	mark, notches = curled(mirrored, P.y * 2)
	return notches, mark


def pool():
	"""A patch of something that lies on the ground: even in its middle, its edge run out unevenly and a little lighter"""
	wander = 0.09 * (cloud(P.u, P.v, 5, 5, 401) - 0.5) + 0.03 * (cloud(P.u, P.v, 16, 16, 402) - 0.5)
	out = P.r + wander
	swirls = cloud(P.u + 0.06 * np.sin(P.r * 9 + P.a), P.v + 0.06 * np.cos(P.r * 9 + P.a), 6, 6, 403, 3)
	lip = line(out - 0.86, 0.05)
	return np.clip(0.62 + 0.3 * (swirls - 0.4) + 0.5 * lip, 0, 1), step(0.93, 0.84, out) * (0.8 + 0.2 * step(0.2, 0.8, out))


def lantern():
	"""A paper lantern, lit: ribs, a cap, a tassel"""
	x, y = P.x, P.y - 0.1
	bag = np.hypot(x / 0.5, y / 0.6) - 1
	inside = step(0.03, -0.03, bag)
	ribs = line(np.sin(y * 17), 0.35) * inside * 0.3
	glow = np.exp(-((x / 0.36) ** 2 + (y / 0.42) ** 2))
	cap = (np.abs(x) < 0.24) * (np.abs(np.abs(y) - 0.62) < 0.05)
	tassel = stroke(P.x, P.y, [(0, -0.55), (0, -0.92)], 0.07, 0.03) > 0.1
	halo = np.exp(-np.clip(np.hypot(P.x, P.y - 0.1) - 0.5, 0, 9) / 0.12) * 0.35 * step(1, 0.8, P.r)
	return np.clip(0.42 + 0.65 * glow - ribs - 0.4 * cap - 0.3 * tassel, 0, 1), np.clip(np.maximum(inside, np.maximum(cap, tassel)) + halo, 0, 1)


def feathered_wing():
	"""A wing of flame spread, its shoulder at the bottom left: three rows of feathers off its arm, each ending in fire"""
	value = np.zeros_like(P.x)
	alpha = np.zeros_like(P.x)
	arm = curl([(-0.9, -0.88), (-0.82, -0.36), (-0.6, 0.1), (-0.26, 0.42)], 12)
	flicker = cloud(P.u, P.v, 7, 7, 221)
	x = P.x + 0.05 * (flicker - 0.5)
	y = P.y + 0.05 * (flicker - 0.5)
	for row, (many, long, wide) in enumerate(((9, 0.98, 0.13), (8, 0.58, 0.115), (7, 0.3, 0.1))):
		for i in range(many):
			share = i / (many - 1)
			root = arm[int(share * (len(arm) - 1))]
			way = -0.42 + 1.22 * share**1.25
			reach = long * (0.62 + 0.38 * share)
			points = []
			for t in np.linspace(0, 1, 8):
				turned = way + 0.3 * t * t
				points.append((root[0] + math.cos(turned) * reach * t, root[1] + math.sin(turned) * reach * t))
			feather = np.zeros_like(P.x)
			for (ax, ay), (bx, by), t in zip(points[:-1], points[1:], np.linspace(0, 1, 7)):
				d, along = segment(x, y, ax, ay, bx, by)
				here = (t * 7 + along) / 7.6
				width = wide * np.sin(np.clip(0.12 + here * 0.88, 0, 1) * math.pi) ** 0.6 + 0.004
				feather = np.maximum(feather, np.clip(1 - d / width, 0, 1))
			there = step(0.02, 0.12, feather)
			shade = 0.34 + 0.13 * row + 0.55 * step(0.72, 0.98, feather) + 0.3 * line(feather - 0.1, 0.07)
			value = np.where(there > 0.4, shade, value)
			tip = np.clip(np.hypot(x - root[0], y - root[1]) / reach, 0, 1)
			alpha = np.maximum(alpha, there * (1 - 0.6 * tip * (1 - flicker * 0.5)))
	bone = step(0.1, 0.5, stroke(x, y, arm, 0.1, 0.05))
	return np.clip(np.maximum(value, bone * 0.95), 0, 1), np.clip(np.maximum(alpha, bone), 0, 1)


# ---- signs of a state, worn over the head


def sign_star():
	"""Stunned: a fat star, bevelled"""
	at = (P.a - math.pi / 2) % (TURN / 5)
	at = np.minimum(at, TURN / 5 - at)
	x, y = P.r * np.cos(at), P.r * np.sin(at)
	tip = (0.88, 0.0)
	notch = (0.4 * math.cos(TURN / 10), 0.4 * math.sin(TURN / 10))
	d = (x - tip[0]) * (notch[1] - tip[1]) - (y - tip[1]) * (notch[0] - tip[0])
	d = d / math.hypot(notch[0] - tip[0], notch[1] - tip[1])
	inside = step(0.02, -0.02, d)
	return np.clip(0.55 + 0.35 * (((P.a - math.pi / 2) % (TURN / 5)) < TURN / 10) + 0.4 * line(d + 0.05, 0.04), 0, 1), inside


def sign_dream():
	"""Asleep: a curl of smoke closing on itself"""
	way = []
	for t in np.linspace(0, 1, 60):
		turn = 0.6 + t * 9.2
		out = 0.78 * (1 - t) ** 0.8 + 0.05
		way.append((math.cos(turn) * out, math.sin(turn) * out))
	curl_ = stroke(P.x, P.y, way, 0.06, 0.12)
	return np.clip(0.5 + 0.6 * curl_, 0, 1), step(0, 0.35, curl_)


def sign_dread():
	"""Afraid: a face with hollow eyes, its mouth open"""
	face = np.hypot(P.x / (0.62 - 0.12 * (P.y < 0) * -P.y), (P.y - 0.02) / 0.86) - 1
	eyes = np.hypot((np.abs(P.x) - 0.25) / 0.16, (P.y - 0.2 + np.abs(P.x) * 0.3) / 0.2) - 1
	mouth = np.hypot(P.x / 0.17, (P.y + 0.42) / 0.26) - 1
	hollow = np.minimum(eyes, mouth)
	inside = step(0.04, -0.04, face)
	return np.clip(0.7 + 0.3 * line(face, 0.12) + 0.15 * P.y, 0, 1), inside * step(-0.06, 0.06, hollow)


def sign_shackle():
	"""Held: a ring of iron, its pin through it"""
	bow = np.abs(np.hypot(P.x, np.maximum(P.y - 0.1, 0)) - 0.5)
	bow = np.where(P.y < -0.42, 9, bow)
	pin = np.maximum(np.abs(P.y + 0.5) - 0.13, np.abs(P.x) - 0.82)
	d = np.minimum(bow - 0.15, pin)
	return np.clip(0.45 + 0.5 * line(d + 0.06, 0.05) + 0.2 * P.y, 0, 1), step(0.02, -0.02, d)


# ---- what is written: a name, how many across and down, and the painter of each frame

SINGLE = {
	'shockwave': shockwave,
	'pool': pool,
	'ripplering': ripplering,
	'wavecrest': wavecrest,
	'wind': wind,
	'stormveil': stormveil,
	'beams': beams,
	'porcelain': porcelain,
	'goldseams': goldseams,
	'slash': slash,
	'tail': tail,
	'volley': volley,
	'furrow': furrow,
	'rope': rope,
	'chain': chain,
	'silk': silk,
	'cracks': cracks,
	'molten': molten,
	'web': web,
	'sigil_tide': sigil_tide,
	'sigil_kiln': sigil_kiln,
	'sigil_wind': sigil_wind,
	'sigil_moth': sigil_moth,
	'sigil_mask': sigil_mask,
	'suckers': suckers,
	'hoof': hoof,
	'drop': drop,
	'kite': kite,
	'burst': burst,
	'lantern': lantern,
	'firewing': feathered_wing,
	'sign_star': sign_star,
	'sign_dream': sign_dream,
	'sign_dread': sign_dread,
	'sign_shackle': sign_shackle,
}
PAGES = {
	'flames': (4, 2, lambda i: flames_at(i / 8)),
	'splash': (4, 2, lambda i: splash_at((i + 0.6) / 8)),
	'lightning': (2, 2, lightning_at),
	'billow': (2, 2, billow),
	'fireball': (4, 2, fireball),
	'wool': (2, 2, wool),
	'ink': (2, 2, ink),
	'moth': (2, 2, lambda i: moth_at((1, 0.62, 0.22, 0.66)[i])),
	'confetti': (2, 2, confetti),
	'horn_note': (2, 1, horn_note),
}


def shrunk(plane):
	"""From the fine square the painters paint on to the one that is kept"""
	return plane.reshape(SIDE, 2, SIDE, 2).mean((1, 3))


def write(name, columns, rows, painter):
	page = np.ones((SIDE * rows, SIDE * columns, 4), 'f4')
	for i in range(columns * rows):
		value, alpha = painter(i)
		row, column = divmod(i, columns)
		square = page[row * SIDE : (row + 1) * SIDE, column * SIDE : (column + 1) * SIDE]
		# (a grey is the same three times)
		color = value if np.ndim(value) == 3 else np.stack([value * np.ones(P.x.shape)] * 3, axis=-1)
		for channel in range(3):
			square[..., channel] = shrunk(np.clip(color[..., channel], 0, 1))
		square[..., 3] = shrunk(np.clip(alpha, 0, 1) * np.ones(P.x.shape))
	image = bpy.data.images.new(name, SIDE * columns, SIDE * rows, alpha=True)
	image.colorspace_settings.name = 'sRGB'
	image.alpha_mode = 'STRAIGHT'
	# (a picture of Blender's runs up from its foot)
	image.pixels = page[::-1].ravel().tolist()
	image.filepath_raw = os.path.join(OUT, name + '.png')
	image.file_format = 'PNG'
	image.save()


asked = sys.argv[sys.argv.index('--') + 1 :] if '--' in sys.argv else []
os.makedirs(OUT, exist_ok=True)
for name, painter in SINGLE.items():
	if not asked or name in asked:
		write(name, 1, 1, lambda _, painter=painter: painter())
for name, (columns, rows, painter) in PAGES.items():
	if not asked or name in asked:
		write(name, columns, rows, painter)
