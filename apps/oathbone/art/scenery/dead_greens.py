"""
What still stands of the grass after four hundred years of war, a picture of its own (`dead_greens.webp`), painted as `greens.py` paints its:

  blender --background --factory-startup --python apps/oathbone/art/scenery/dead_greens.py

Drained: straw, grey and brown, never green. What grows from a stalk has its foot at the left of its tile, its tip at the right; bunches hang
from the top. It is saved at half its size: these are small things.
"""
import math
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
	sys.path.insert(0, HERE)

import greens  # noqa: E402
from greens import SIDE, TILE, Tile, between, colour  # noqa: E402

PICTURE = os.path.join(HERE, 'dead_greens.webp')
NAMES = (
	('dry_grass', 'grey_grass', 'dead_reed', 'dead_dock'),
	('twigs', 'bare_spray', 'dead_bramble', 'dead_ivy'),
	('litter', 'thatch_fray', 'burnt_straw', 'hanging_root'),
	('feather', 'thistle', 'withered', 'withered_shade'),
)
TILES = {
	name: ((column * TILE + 3) / SIDE, (row * TILE + 3) / SIDE, (TILE - 6) / SIDE, (TILE - 6) / SIDE)
	for row, names in enumerate(NAMES)
	for column, name in enumerate(names)
}
# (cards ask for a tile by its name, whichever picture it is on)
greens.TILES.update(TILES)


def blades(tile, low, high, tip, count=40, wide=0.013, open_=1.7, short=0.5):
	"""Dry blades, some broken over: their upper part hangs"""
	low, high, tip = colour(low), colour(high), colour(tip)
	for k in range(count):
		y = tile.any(0.32, 0.68)
		angle = (y - 0.5) * open_ + tile.any(-0.16, 0.16)
		long, light = tile.any(short, 0.95), tile.any(0.7, 1.08)
		hue = between(low, high, tile.any(0, 1))
		if k % 4 == 0:
			at = long * tile.any(0.45, 0.65)
			tile.stroke(0.01, y, angle, at * 1.25, wide * 0.8, light, hue)
			x1, y1 = 0.01 + math.cos(angle) * at, y + math.sin(angle) * at
			tile.leaf(x1, y1, angle + (1 if y > 0.5 else -1) * tile.any(0.7, 1.3), long * 0.4, wide, light, between(hue, tip, 0.5), veins=0)
		else:
			tile.leaf(0.01, y, angle, long, wide, light, between(hue, tip, tile.any(0, 0.6)), veins=0)


def reed(tile):
	stalk, head = colour('#8f7f58'), colour('#4d3a2c')
	blades(tile, '#6d6547', '#a3946a', '#c0b083', 16, 0.014, 1.1, 0.6)
	for k in range(7):
		y = 0.3 + 0.4 * k / 6
		angle = (y - 0.5) * 0.7 + tile.any(-0.05, 0.05)
		reach = tile.any(0.72, 0.92)
		start = 0.5 + (y - 0.5) * 0.7
		tile.stroke(0.01, start, angle, reach, 0.010, 0.95, stalk)
		x1, y1 = 0.01 + math.cos(angle) * reach * 0.8, start + math.sin(angle) * reach * 0.8
		if k % 3:
			for step in range(5):
				tile.stroke(x1 + 0.022 * step, y1, angle, 0.05, 0.030, tile.any(0.8, 1.1), head)


def dock(tile):
	"""Tall weeds gone to seed, rust brown"""
	stalk, seed, pale = colour('#6b4a38'), colour('#6a3a2a'), colour('#a5714c')
	for k in range(6):
		y = 0.22 + 0.56 * k / 5
		start = 0.5 + (y - 0.5) * 0.25
		reach = tile.any(0.6, 0.92)
		angle = math.atan2(y - start, reach)
		tile.stroke(0.01, start, angle, reach, 0.013, 0.9, stalk)
		for step in range(34):
			t = 0.35 + 0.62 * step / 33
			x1, y1 = 0.01 + math.cos(angle) * reach * t, start + math.sin(angle) * reach * t
			tile.leaf(x1, y1, angle + (1 if step % 2 else -1) * tile.any(0.5, 1.1), 0.065 * (1.3 - t), 0.017, tile.any(0.75, 1.15), between(seed, pale, tile.any(0, 1)), veins=0)
		for side in (-1, 1):
			tile.leaf(0.06, start, angle + side * tile.any(0.4, 0.9), tile.any(0.16, 0.26), 0.035, tile.any(0.7, 0.95), between(colour('#5c4a36'), pale, tile.any(0, 0.7)), veins=6)


def branching(tile, x, y, angle, long, wide, depth, bark, tip, crook=0.5):
	"""Bare wood that forks: each piece bent from the last"""
	pieces = 4
	for step in range(pieces):
		tile.stroke(x, y, angle, long / pieces * 1.35, wide * (1 - 0.12 * step), tile.any(0.8, 1.08), between(bark, tip, min(1.0, 0.25 * (4 - depth) + 0.05 * step)))
		x += math.cos(angle) * long / pieces
		y += math.sin(angle) * long / pieces
		angle += tile.any(-crook, crook) * 0.5
		if depth > 0 and (step > 0 or depth < 3):
			side = 1 if (step + depth) % 2 else -1
			branching(tile, x, y, angle + side * tile.any(0.45, 0.95), long * tile.any(0.42, 0.62), wide * 0.55, depth - 1, bark, tip, crook)


def twigs(tile):
	"""One bare bough from the left"""
	branching(tile, 0.02, 0.5, 0.0, 0.62, 0.022, 4, colour('#4a3d38'), colour('#8a7a6c'))


def bare_spray(tile):
	"""Thin shoots in a fan: a dead hedge, a dead bush"""
	for k in range(9):
		branching(tile, 0.01, 0.5 + 0.02 * (k - 4), -0.62 + 1.24 * k / 8, tile.any(0.42, 0.6), 0.012, 2, colour('#4d423d'), colour('#93836f'), 0.4)


def bramble(tile):
	stalk, thorn = colour('#3f3034'), colour('#8f6c62')
	for start, angle in ((0.44, -0.18), (0.56, 0.22)):
		x, y = 0.02, start
		for k in range(27):
			tile.stroke(x, y, angle, 0.05, 0.022 * (1 - k / 36), 0.95, stalk)
			tile.stroke(x, y, angle + (1 if k % 2 else -1) * 1.15, 0.07, 0.013, 1.0, thorn)
			x += math.cos(angle) * 0.035
			y += math.sin(angle) * 0.035
			angle += math.sin(k * 0.6 + start * 9) * 0.13


def ivy(tile):
	"""Dead ivy: a net of stalks, a few leaves curled up on it"""
	branching(tile, 0.02, 0.5, 0.0, 0.7, 0.016, 4, colour('#51443c'), colour('#7f705f'), 0.9)
	low, high = colour('#5a4a36'), colour('#94784e')
	for k in range(26):
		x, y = tile.any(0.15, 0.92), tile.any(0.14, 0.86)
		tile.leaf(x, y, tile.any(0, math.tau), tile.any(0.05, 0.08), 0.026, tile.any(0.7, 1.05), between(low, high, tile.any(0, 1)), veins=3)


def litter(tile):
	"""Fallen leaves lying: a patch seen from above"""
	low, high = colour('#4f3c2e'), colour('#9c7a4c')
	for k in range(90):
		far, angle = 0.43 * math.sqrt((90 - k) / 90), k * 2.39996
		x, y = 0.5 + math.cos(angle) * far, 0.5 + math.sin(angle) * far
		tile.leaf(x, y, tile.any(0, math.tau), tile.any(0.07, 0.12), 0.030, tile.any(0.65, 1.1), between(low, high, tile.any(0, 1)), veins=5)


def feather(tile):
	low, high = colour('#23232c'), colour('#5b6078')
	for x, y, angle, long in ((0.05, 0.3, 0.12, 0.85), (0.08, 0.62, -0.1, 0.8), (0.2, 0.85, -0.35, 0.6)):
		for step in range(44):
			t = 0.18 + 0.8 * step / 43
			size = 0.13 * math.sin(math.pi * min(1, 0.15 + t * 0.85)) ** 0.7
			for side in (-1, 1):
				tile.leaf(x + math.cos(angle) * long * t, y + math.sin(angle) * long * t, angle + side * 0.5, size, 0.013, tile.any(0.85, 1.1), between(low, high, tile.any(0, 0.7)), veins=0)
		tile.stroke(x, y, angle, long, 0.007, 1.1, colour('#a7a59c'))


def thistle(tile):
	stalk, head, down = colour('#6a5d48'), colour('#5a4438'), colour('#cfc3a8')
	for k in range(5):
		y = 0.2 + 0.6 * k / 4
		start = 0.5 + (y - 0.5) * 0.3
		reach = tile.any(0.6, 0.86)
		angle = math.atan2(y - start, reach)
		tile.stroke(0.01, start, angle, reach, 0.013, 0.9, stalk)
		for step in range(8):
			t = 0.08 + 0.1 * step
			tile.leaf(0.01 + reach * t, start + (y - start) * t, angle + (1 if step % 2 else -1) * tile.any(0.5, 0.9), tile.any(0.08, 0.15), 0.016, tile.any(0.7, 1), stalk, veins=0)
		for step in range(14):
			tile.stroke(reach, y, angle + tile.any(-0.9, 0.9), 0.085, 0.010, tile.any(0.8, 1.1), down if step % 2 else head)
		for step in range(7):
			tile.stroke(reach - 0.035, y, angle - 1.4 + 0.47 * step, 0.045, 0.020, 0.9, head)


def withered(tile, tone):
	"""The last leaves of a tree, hanging brown and few, twigs between them"""
	for k in range(6):
		branching(tile, 0.5, 0.42, math.tau * k / 6 + tile.any(-0.3, 0.3), 0.36, 0.011, 2, colour('#4a3d38'), colour('#7d6c5c'), 0.5)
	low, high = colour('#57402e'), colour('#a47a48')
	for k in range(44):
		far, angle = 0.4 * math.sqrt((k + 0.5) / 44), k * 2.39996
		x, y = 0.5 + math.cos(angle) * far, 0.44 + math.sin(angle) * far * 0.95
		tile.leaf(x, y, math.pi / 2 + tile.any(-0.6, 0.6), tile.any(0.08, 0.13), 0.026, tone * tile.any(0.7, 1.1), between(low, high, tile.any(0, 1)), veins=4)


def paint():
	import bpy
	from paint import Canvas

	canvas = Canvas(SIDE, SIDE)
	makers = dict(
		dry_grass=lambda tile: blades(tile, '#7d6b45', '#b9a26a', '#d8c792'),
		grey_grass=lambda tile: blades(tile, '#5f5a4c', '#8f8871', '#aca68f', 46, 0.011),
		dead_reed=reed, dead_dock=dock, twigs=twigs, bare_spray=bare_spray, dead_bramble=bramble, dead_ivy=ivy, litter=litter,
		thatch_fray=lambda tile: blades(tile, '#6a5a40', '#a08a5c', '#bba673', 90, 0.010, 0.55, 0.35),
		burnt_straw=lambda tile: blades(tile, '#241f20', '#4c3f38', '#7a6a5c', 80, 0.010, 0.7, 0.3),
		hanging_root=lambda tile: blades(tile, '#3e322c', '#6b5647', '#85705c', 34, 0.009, 0.6, 0.4),
		feather=feather, thistle=thistle, withered=lambda tile: withered(tile, 1.0), withered_shade=lambda tile: withered(tile, 0.62),
	)
	for seed, (name, maker) in enumerate(makers.items()):
		left, top, wide, _ = (round(v * SIDE * 2) for v in TILES[name])
		before = canvas.colour.copy(), canvas.alpha.copy()
		maker(Tile(canvas, name, seed + 3))
		# (nothing of it over the tiles beside it)
		inside = np.zeros_like(canvas.alpha, bool)
		inside[top : top + wide, left : left + wide] = True
		canvas.colour = np.where(inside[..., None], canvas.colour, before[0])
		canvas.alpha = np.where(inside, canvas.alpha, before[1])
	pixels = canvas.done()
	half = pixels.reshape(SIDE // 2, 2, SIDE // 2, 2, 4)
	weight = np.maximum(half[..., 3:], 1e-3)
	colours = (half[..., :3] * weight).sum((1, 3)) / weight.sum((1, 3))
	pixels = np.concatenate([colours, np.clip(half[..., 3:].mean((1, 3)) * 1.25, 0, 1)], -1)
	image = bpy.data.images.new('dead greens', SIDE // 2, SIDE // 2, alpha=True)
	image.colorspace_settings.name = 'Non-Color'
	image.alpha_mode = 'STRAIGHT'
	image.pixels.foreach_set(pixels[::-1].astype('f4').ravel())
	image.file_format = 'WEBP'
	image.save(filepath=PICTURE, quality=42)
	print('GREENS', os.path.getsize(PICTURE) // 1024, 'KB')


if __name__ == '__main__':
	paint()
