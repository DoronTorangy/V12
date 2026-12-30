"""
The picture every thing's leaves, blades and blossoms are cut from (`greens.webp`), painted here:

  blender --background --factory-startup --python apps/oathbone/art/scenery/greens.py

Sixteen tiles. What grows from a stalk has its foot at the left of its tile, its tip at the right; bunches hang from the top.
"""
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
WILDS = os.path.join(HERE, '..', '..', '..', '..', 'packages', 'assets', 'art')
if WILDS not in sys.path:
	sys.path.append(WILDS)

SIDE = 1024
TILE = SIDE // 4
NAMES = (
	('pine', 'pine_shade', 'fern', 'flat'),
	('kelp', 'sedge', 'moth', 'moth_shade'),
	('poppy', 'bell', 'yarrow', 'heather'),
	('glow', 'flat_shade', 'straw', 'thorn'),
)

# each tile's corner and size on the picture, a little inside its edges
TILES = {
	name: ((column * TILE + 3) / SIDE, (row * TILE + 3) / SIDE, (TILE - 6) / SIDE, (TILE - 6) / SIDE)
	for row, names in enumerate(NAMES)
	for column, name in enumerate(names)
}


def colour(code):
	return tuple(int(code[i : i + 2], 16) / 255 for i in (1, 3, 5))


def between(a, b, share):
	return tuple(x + (y - x) * share for x, y in zip(a, b))


class Tile:
	"""One tile being painted: places are shares of it"""

	def __init__(self, canvas, name, seed):
		self.canvas = canvas
		self.left, self.top = TILES[name][0] * SIDE, TILES[name][1] * SIDE
		self.side = TILES[name][2] * SIDE
		self.r = np.random.RandomState(seed)

	def leaf(self, x, y, angle, long, wide, tone, hue, **more):
		self.canvas.leaf(self.left + x * self.side, self.top + y * self.side, angle, long * self.side, wide * self.side, tone, hue, **more)

	def stroke(self, x, y, angle, long, wide, tone, hue):
		self.canvas.stroke(self.left + x * self.side, self.top + y * self.side, angle, long * self.side, wide * self.side, tone, hue)

	def any(self, a, b):
		return self.r.uniform(a, b)


def bunch(tile, leaves, long, wide, low, high, tone, spread=0.34):
	"""Leaves in a bunch, laid from the foot up like tiles, hanging"""
	laid = []
	for k in range(leaves):
		away, angle = spread * math.sqrt((k + 0.5) / leaves), k * 2.39996 + tile.any(-0.25, 0.25)
		laid.append((math.sin(angle) * away, math.cos(angle) * away))
	for y, x in sorted(laid, reverse=True):
		way = math.atan2(0.42 + y * 2.0, x * 3.6) + tile.any(-0.4, 0.4)
		light = 1.08 - 0.42 * (y + spread) + tile.any(-0.07, 0.07)
		size = long * tile.any(0.85, 1.15)
		tile.leaf(0.5 + x - math.cos(way) * size * 0.3, 0.46 + y - math.sin(way) * size * 0.3, way, size, wide, tone * light, between(low, high, tile.any(0, 1)))


def pine(tile, tone):
	"""Tufts of long needles, blown one way, each needle light at its tip"""
	low, high, tip = colour('#2f6a44'), colour('#6fa550'), colour('#cfe48a')
	for k in range(20):
		away, angle = 0.36 * math.sqrt((k + 0.5) / 20), k * 2.39996
		x, y = 0.48 + math.cos(angle) * away, 0.52 + math.sin(angle) * away * 0.8
		light = tone * (1.05 - 0.4 * (y - 0.2))
		for needle in range(17):
			way = -1.2 + 3.0 * needle / 16 - 0.6 + tile.any(-0.1, 0.1)
			long, bright = 0.17 * tile.any(0.8, 1.1), light * tile.any(0.8, 1.1)
			tile.stroke(x, y, way, long, 0.011, bright, between(low, high, needle / 16))
			tile.stroke(x + math.cos(way) * long * 0.6, y + math.sin(way) * long * 0.6, way, long * 0.4, 0.008, bright, tip)


def fern(tile):
	stalk = colour('#7a5a34')
	low, high = colour('#3d8a4a'), colour('#9fd05a')
	for k in range(20, -1, -1):
		t = k / 21
		long = 0.42 * math.sin(math.pi * min(1.0, 0.18 + t * 0.8)) ** 0.8
		for way in (-1, 1):
			angle = way * (1.15 - 0.45 * t)
			tile.leaf(0.03 + t * 0.9, 0.5, angle, long, 0.03, 0.86 + 0.22 * t + (0.05 if way < 0 else -0.05), between(low, high, t * 0.7 + tile.any(0, 0.3)), veins=9)
	tile.stroke(0.02, 0.5, 0.0, 0.96, 0.012, 1.0, stalk)


def flat(tile, low, high, tone):
	"""Small leaves in layers, as a tree of the plains has"""
	bunch(tile, 260, 0.13, 0.044, colour(low), colour(high), tone, 0.42)


def moth(tile, tone):
	low, high = colour('#4a3f9a'), colour('#b06ac8')
	bunch(tile, 46, 0.24, 0.075, low, high, tone, 0.34)


def kelp(tile):
	low, high = colour('#4a5a22'), colour('#a08a34')
	for k in range(7):
		y = 0.14 + 0.72 * k / 6
		tile.leaf(0.02, 0.5 + (y - 0.5) * 0.35, (y - 0.5) * 0.75, tile.any(0.75, 0.96), 0.055, tile.any(0.8, 1.08), between(low, high, tile.any(0, 1)), veins=14, point=0.5)


def sedge(tile):
	low, high = colour('#5c7a3a'), colour('#c0b85c')
	for k in range(34):
		y = tile.any(0.32, 0.68)
		tile.leaf(0.01, y, (y - 0.5) * 1.7 + tile.any(-0.12, 0.12), tile.any(0.55, 0.97), 0.013, tile.any(0.75, 1.1), between(low, high, tile.any(0, 1)), veins=0)


def straw(tile):
	low, high = colour('#a8823a'), colour('#efd486')
	for k in range(46):
		y = tile.any(0.3, 0.7)
		tile.leaf(0.01, y, (y - 0.5) * 1.9 + tile.any(-0.2, 0.2), tile.any(0.5, 0.97), 0.011, tile.any(0.72, 1.1), between(low, high, tile.any(0, 1)), veins=0)


def blossoms(tile, stalks, head, green=('#5a8a3a', '#a9c95a')):
	"""Stalks from the left, each with narrow leaves and a head painted by `head(x, y, size)`"""
	low, high = colour(green[0]), colour(green[1])
	ends = []
	for k in range(stalks):
		y = 0.16 + 0.68 * k / (stalks - 1)
		reach = 0.84 - 0.30 * (k * 0.618 % 1) + tile.any(-0.03, 0.03)
		start = 0.5 + (y - 0.5) * 0.3
		angle = math.atan2(y - start, reach)
		tile.stroke(0.01, start, angle, reach, 0.011, 0.9, low)
		for leaf in range(5):
			t = 0.08 + 0.14 * leaf
			tile.leaf(reach * t, start + (y - start) * t, angle + (1 if leaf % 2 else -1) * tile.any(0.4, 0.8), tile.any(0.14, 0.24), 0.016, tile.any(0.8, 1.05), between(low, high, tile.any(0, 1)), veins=0)
		ends.append((reach, y))
	for x, y in sorted(ends, reverse=True):
		head(x, y)


def poppy(tile):
	red, deep = colour('#ff6a48'), colour('#d8342a')

	def head(x, y):
		for k in range(6):
			angle = k * math.tau / 6 + tile.any(-0.1, 0.1)
			tile.leaf(x, y, angle, 0.135, 0.070, tile.any(0.88, 1.12), between(red, deep, tile.any(0, 0.6)), point=0.25)
		for k in range(8):
			tile.stroke(x, y, k * math.tau / 8, 0.035, 0.010, 1.0, colour('#2c1c24'))

	blossoms(tile, 7, head)


def bell(tile):
	pale, deep = colour('#c3d0ff'), colour('#6f7cf0')

	def head(x, y):
		for k in range(7):
			at = x - 0.055 * k
			for way in (-1, 1):
				tile.leaf(at, y, way * 0.95, 0.088, 0.036, tile.any(0.85, 1.12), between(pale, deep, tile.any(0, 1)), point=0.25, veins=0)

	blossoms(tile, 7, head)


def yarrow(tile):
	pale, deep = colour('#fff2a0'), colour('#ffc83c')

	def head(x, y):
		for k in range(26):
			angle, far = k * 2.39996, 0.075 * math.sqrt(k / 26)
			tile.leaf(x + math.cos(angle) * far * 0.6, y + math.sin(angle) * far * 1.4, angle, 0.046, 0.026, tile.any(0.82, 1.1), between(pale, deep, tile.any(0, 1)), veins=0)

	blossoms(tile, 8, head)


def heather(tile):
	pale, deep = colour('#ffc4ec'), colour('#d565b4')

	def head(x, y):
		for k in range(20):
			t = k / 20
			tile.leaf(x - 0.3 * (1 - t), y + tile.any(-0.012, 0.012), (1 if k % 2 else -1) * 0.8, 0.062 * (1.2 - t * 0.6), 0.026, tile.any(0.82, 1.12), between(pale, deep, tile.any(0, 1)), veins=0)

	blossoms(tile, 7, head, ('#5a6a3a', '#93a05a'))


def glow(tile):
	low, high = colour('#1f7f86'), colour('#8ff5e0')
	for k in range(9):
		y = 0.2 + 0.6 * k / 8
		tile.leaf(0.02, 0.5, (y - 0.5) * 1.8, 0.62 + 0.3 * math.sin(math.pi * k / 8), 0.05, tile.any(0.85, 1.05), between(low, high, tile.any(0.1, 0.9)), veins=6)


def thorn(tile):
	"""A bramble: a bent stalk with thorns and few leaves"""
	stalk, tip = colour('#4a3038'), colour('#a06a62')
	x, y, angle = 0.02, 0.5, 0.0
	for k in range(26):
		tile.stroke(x, y, angle, 0.05, 0.028 * (1 - k / 34), 0.95, stalk)
		way = 1 if k % 2 else -1
		tile.stroke(x, y, angle + way * 1.1, 0.085, 0.016, 1.05, tip)
		if k % 4 == 1:
			tile.leaf(x, y, angle - way * 0.9, 0.13, 0.034, tile.any(0.8, 1.05), between(colour('#5a6a30'), colour('#a5662e'), tile.any(0, 1)))
		x += math.cos(angle) * 0.036
		y += math.sin(angle) * 0.036
		angle += math.sin(k * 0.55) * 0.12


def paint():
	import bpy
	from paint import Canvas

	canvas = Canvas(SIDE, SIDE)
	makers = dict(
		pine=lambda tile: pine(tile, 1.0), pine_shade=lambda tile: pine(tile, 0.62), fern=fern, flat=lambda tile: flat(tile, '#8fa033', '#f2e06a', 1.12),
		flat_shade=lambda tile: flat(tile, '#3f6130', '#7f9440', 0.8), kelp=kelp, sedge=sedge, moth=lambda tile: moth(tile, 1.0), moth_shade=lambda tile: moth(tile, 0.62),
		poppy=poppy, bell=bell, yarrow=yarrow, heather=heather, glow=glow, straw=straw, thorn=thorn,
	)
	kept = np.zeros_like(canvas.alpha, bool)
	for seed, (name, maker) in enumerate(makers.items()):
		left, top, wide, _ = (round(v * SIDE * 2) for v in TILES[name])
		before = canvas.colour.copy(), canvas.alpha.copy()
		maker(Tile(canvas, name, seed + 3))
		# (nothing of it over the tiles beside it)
		inside = np.zeros_like(kept)
		inside[top : top + wide, left : left + wide] = True
		canvas.colour = np.where(inside[..., None], canvas.colour, before[0])
		canvas.alpha = np.where(inside, canvas.alpha, before[1])
	pixels = canvas.done()
	image = bpy.data.images.new('greens', SIDE, SIDE, alpha=True)
	image.colorspace_settings.name = 'Non-Color'
	image.alpha_mode = 'STRAIGHT'
	image.pixels.foreach_set(pixels[::-1].astype('f4').ravel())
	image.file_format = 'WEBP'
	path = os.path.join(HERE, 'greens.webp')
	image.save(filepath=path, quality=66)
	print('GREENS', os.path.getsize(path) // 1024, 'KB')


if __name__ == '__main__':
	paint()
