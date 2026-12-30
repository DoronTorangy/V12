"""What grows: leaves as cards of the shared picture (`greens.py`), and the trunks, roots and boughs they hang from"""
import math

from greens import TILES
from shapes import TAU, curve, tube, unit, vec


def spray(thing, at, way, long, wide, tile, droop=0.5, fold=0.12, roll=0.0, steps=3, soft=None, node=None):
	"""A card grown from its foot `at` along `way`, bent down to its tip and folded along its middle: a frond, a tuft, a flower's stalk"""
	at, way = vec(*at), unit(vec(*way))
	side = unit(beside(way))
	up = unit(cross(side, way))
	side, up = side * math.cos(roll) + up * math.sin(roll), up * math.cos(roll) - side * math.sin(roll)
	grid = []
	for k in range(steps + 1):
		t = k / steps
		middle = at + way * long * t * (1 - 0.18 * droop * t) - vec(0, 0, 1) * long * droop * 0.55 * t * t
		for across in (-1, 0, 1):
			grid.append(middle + side * across * wide / 2 - up * abs(across) * wide * fold)
	thing.card(grid, 3, TILES[tile], soft=up * 0.6 + vec(0, 0, 0.6) if soft is None else soft, node=node)


def beside(way):
	side = cross(way, vec(0, 0, 1))
	return vec(1, 0, 0) if abs(side).sum() < 1e-3 else side


def cross(a, b):
	return vec(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def bunch(thing, at, way, size, tile, dome=0.25, roll=0.0, node=None, soft=None):
	"""A card of leaves facing `way`, bent back at its edges: many of them are a crown"""
	at, way = vec(*at), unit(vec(*way))
	side = unit(beside(way))
	down = cross(way, side)
	if down[2] > 0:
		side, down = -side, -down
	side, down = side * math.cos(roll) + down * math.sin(roll), down * math.cos(roll) - side * math.sin(roll)
	grid = [
		at + side * x * size / 2 + down * y * size / 2 + way * size * dome * (0.5 - 0.6 * (x * x + y * y))
		for x in (-1, 0, 1)
		for y in (-1, 0, 1)
	]
	thing.card(grid, 3, TILES[tile], soft=way if soft is None else soft, node=node)


def pad(thing, r, at, radius, high, tile, shade, count=16, size=None, node=None):
	"""A flat cloud of leaves round `at`, as pines by the sea and trees of the plains carry them: lit above, dark beneath"""
	size = size or radius * 0.95
	for k in range(count):
		far = math.sqrt((k + 0.5) / count)
		angle = k * 2.39996 + r.uniform(-0.3, 0.3)
		x, y = math.cos(angle) * far, math.sin(angle) * far
		place = vec(at[0] + x * radius * 0.8, at[1] + y * radius * 0.8, at[2] + high * (1 - far * far) * 0.7 + r.uniform(-0.05, 0.05) * radius)
		bunch(thing, place, (x * 0.9, y * 0.9, 1.15 - far * 0.55), size * r.uniform(0.85, 1.15), tile, roll=r.uniform(-0.6, 0.6), node=node, soft=(x, y, 1.0))
	for k in range(count // 3):
		angle = k * TAU / (count // 3) + r.uniform(-0.3, 0.3)
		place = vec(at[0] + math.cos(angle) * radius * 0.5, at[1] + math.sin(angle) * radius * 0.5, at[2] - high * 0.12)
		bunch(thing, place, (math.cos(angle) * 0.7, math.sin(angle) * 0.7, 0.75), size * 1.1, shade, roll=r.uniform(-1, 1), node=node, soft=(math.cos(angle), math.sin(angle), 0.2))


def tuft(thing, r, at, count, long, wide, tile, lean=0.5, droop=0.5, steps=3, spread=0.12, node=None):
	"""Blades or stalks standing out of one place all round"""
	for k in range(count):
		angle = TAU * k / count + r.uniform(-0.35, 0.35)
		out = lean * r.uniform(0.4, 1.3)
		foot = vec(*at) + vec(math.cos(angle), math.sin(angle), 0) * spread * r.uniform(0.2, 1)
		size = r.uniform(0.75, 1.15)
		spray(thing, foot, (math.cos(angle) * out, math.sin(angle) * out, 1), long * size, wide * size, tile, droop * r.uniform(0.6, 1.3), roll=r.uniform(-0.5, 0.5), steps=steps, soft=(math.cos(angle) * 0.5, math.sin(angle) * 0.5, 1), node=node)


def roots(r, radius, count, reach, thick, high=0.8, start=0.0, wander=0.25, sides=6, drop=0.12):
	"""Roots from the foot of a trunk out over the ground, each a tube that thins into it"""
	made = []
	for k in range(count):
		angle = start + TAU * k / count + r.uniform(-0.25, 0.25)
		long = reach * r.uniform(0.7, 1.2)
		path = []
		for step in range(6):
			t = step / 5
			angle += r.uniform(-wander, wander) * t
			far = radius * 0.35 + long * t
			path.append((math.cos(angle) * far, math.sin(angle) * far, high * (1 - t) ** 2.2 - drop * t))
		size = thick * r.uniform(0.75, 1.2)
		made.append(tube(curve(path, 2), [size * (1 - 0.8 * (k_ / 10)) for k_ in range(11)], sides))
	return made
