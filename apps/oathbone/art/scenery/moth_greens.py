"""
The leaves of the moth woods, a picture of their own (`moth_greens.webp`), painted as `greens.py` paints its:

  blender --background --factory-startup --python apps/oathbone/art/scenery/moth_greens.py

Near hues of violet and teal, lighter at their tips; only what is called `glow` is strong. What grows from a stalk has its foot at the left
of its tile, its tip at the right; bunches hang from the top.
"""
import math
import os

import numpy as np

import greens
from greens import SIDE, TILE, Tile, between, colour

HERE = os.path.dirname(os.path.abspath(__file__))
PICTURE = os.path.join(HERE, 'moth_greens.webp')
NAMES = (
	('veil', 'veil_teal', 'veil_rose', 'veil_shade'),
	('night_fern', 'moon_fern', 'glow_leaf', 'glow_bell'),
	('beard', 'ivy', 'night_grass', 'bramble'),
	('glow_star', 'petal', 'briar_leaf', 'tuft'),
)
TILES = {
	name: ((column * TILE + 3) / SIDE, (row * TILE + 3) / SIDE, (TILE - 6) / SIDE, (TILE - 6) / SIDE)
	for row, names in enumerate(NAMES)
	for column, name in enumerate(names)
}
# (cards ask for a tile by its name, whichever picture it is on)
greens.TILES.update(TILES)


def veil(tile, low, high, tip, tone=1.0, leaves=74):
	"""Drooping leaves in a bunch, the outer ones pale"""
	low, high, tip = colour(low), colour(high), colour(tip)
	laid = []
	for k in range(leaves):
		away, angle = 0.36 * math.sqrt((k + 0.5) / leaves), k * 2.39996 + tile.any(-0.25, 0.25)
		laid.append((math.sin(angle) * away, math.cos(angle) * away, away / 0.36))
	for y, x, far in sorted(laid, reverse=True):
		way = math.atan2(0.5 + y * 1.6, x * 3.2) + tile.any(-0.35, 0.35)
		light = tone * (1.05 - 0.38 * (y + 0.36) + tile.any(-0.07, 0.07))
		hue = between(low, high, tile.any(0.1, 1))
		hue = between(hue, tip, max(0.0, far - 0.45) * tile.any(0.4, 1.3))
		size = 0.20 * tile.any(0.8, 1.2)
		tile.leaf(0.5 + x - math.cos(way) * size * 0.3, 0.45 + y - math.sin(way) * size * 0.3, way, size, 0.052, light, hue, point=0.8)


def fern(tile, low, high, tip):
	low, high, tip = colour(low), colour(high), colour(tip)
	for k in range(22, -1, -1):
		t = k / 23
		long = 0.42 * math.sin(math.pi * min(1.0, 0.2 + t * 0.78)) ** 0.8
		for way in (-1, 1):
			hue = between(between(low, high, tile.any(0, 1)), tip, t * 0.8)
			tile.leaf(0.03 + t * 0.9, 0.5, way * (1.2 - 0.5 * t), long, 0.030, 0.84 + 0.24 * t + (0.05 if way < 0 else -0.05), hue, veins=9)
	tile.stroke(0.02, 0.5, 0.0, 0.96, 0.012, 1.0, colour('#8f6a8f'))


def beard(tile):
	"""Lichen hanging in strands, its top at the left"""
	low, high = colour('#58608f'), colour('#a9c4c4')
	for k in range(11):
		y = 0.2 + 0.6 * k / 10
		reach = tile.any(0.5, 0.97)
		x, at = 0.0, 0.5 + (y - 0.5) * 0.6
		while x < reach:
			angle = (y - at) * 0.6 + tile.any(-0.1, 0.1)
			tile.stroke(x, at, angle, 0.07, 0.012, tile.any(0.85, 1.1), between(low, high, x / reach))
			for way in (-1, 1):
				tile.leaf(x, at, angle + way * tile.any(0.5, 0.9), tile.any(0.05, 0.09), 0.012, tile.any(0.8, 1.1), between(low, high, x / reach), veins=0)
			x += 0.045
			at += math.sin(angle) * 0.045


def ivy(tile):
	"""A stalk hanging, three-lobed leaves along it"""
	low, high = colour('#4a4a8c'), colour('#7fb0b0')
	x, y, angle = 0.0, 0.5, 0.0
	for k in range(22):
		tile.stroke(x, y, angle, 0.055, 0.016, 0.9, colour('#5a4066'))
		way = 1 if k % 2 else -1
		for lobe, long in ((-0.55, 0.12), (0.55, 0.12), (0.0, 0.19)):
			tile.leaf(
				x, y, angle + way * 1.0 + lobe, long * (1.15 - k / 34), 0.042, tile.any(0.82, 1.1), between(low, high, k / 22 * 0.7 + tile.any(0, 0.3)),
				point=0.4,
			)
		x += math.cos(angle) * 0.042
		y += math.sin(angle) * 0.042
		angle += math.sin(k * 0.6) * 0.14


def grass(tile):
	low, high = colour('#3f4a80'), colour('#8fb4bc')
	for k in range(30):
		y = tile.any(0.3, 0.7)
		tile.leaf(
			0.01, y, (y - 0.5) * 1.7 + tile.any(-0.12, 0.12), tile.any(0.55, 0.97), 0.016, tile.any(0.78, 1.1), between(low, high, tile.any(0, 1)), veins=0,
		)


def bramble(tile):
	stalk, tip = colour('#4c3058'), colour('#c98fb0')
	x, y, angle = 0.02, 0.5, 0.0
	for k in range(26):
		tile.stroke(x, y, angle, 0.05, 0.032 * (1 - k / 36), 0.95, stalk)
		way = 1 if k % 2 else -1
		tile.stroke(x, y, angle + way * 1.1, 0.09, 0.018, 1.05, tip)
		if k % 3 == 1:
			tile.leaf(x, y, angle - way * 0.9, 0.15, 0.042, tile.any(0.8, 1.05), between(colour('#54408a'), colour('#8a5a9a'), tile.any(0, 1)))
		x += math.cos(angle) * 0.036
		y += math.sin(angle) * 0.036
		angle += math.sin(k * 0.55) * 0.12


def glow_leaf(tile):
	"""Broad blades, a light in their ribs and at their tips"""
	low, high, light = colour('#2b5f86'), colour('#3f9aa0'), colour('#a8ffe6')
	for k in range(7):
		y = 0.2 + 0.6 * k / 6
		angle, long = (y - 0.5) * 1.7, 0.66 + 0.28 * math.sin(math.pi * k / 6)
		tile.leaf(0.02, 0.5, angle, long, 0.066, tile.any(0.88, 1.05), between(low, high, tile.any(0, 1)), veins=6)
		tile.stroke(0.02 + math.cos(angle) * 0.1, 0.5 + math.sin(angle) * 0.1, angle, long * 0.72, 0.011, 1.0, light)
		for spot in range(5):
			t = 0.35 + 0.12 * spot
			tile.leaf(
				0.02 + math.cos(angle) * long * t, 0.5 + math.sin(angle) * long * t, angle + (0.9 if spot % 2 else -0.9), 0.055, 0.010, 1.0, light, veins=0,
			)


def glow_bell(tile):
	"""Stalks bent over, bells of light along them"""
	green, light, deep = colour('#4a5a8c'), colour('#b9fff0'), colour('#4fc8c0')
	for k in range(6):
		y = 0.18 + 0.64 * k / 5
		x, at, angle = 0.01, 0.5 + (y - 0.5) * 0.3, (y - 0.5) * 1.1
		reach = tile.any(16, 21)
		for step in range(int(reach)):
			tile.stroke(x, at, angle, 0.05, 0.012, 0.95, green)
			if step > 6 and step % 2 == 0:
				for way in (-0.5, 0.0, 0.5):
					tile.leaf(
						x, at, angle + (1.3 if step % 4 else -1.3) + way, 0.085, 0.022, tile.any(0.95, 1.1), between(deep, light, tile.any(0.3, 1)), point=0.3,
						veins=0,
					)
			x += math.cos(angle) * 0.041
			at += math.sin(angle) * 0.041
			angle += 0.02 * (1 if y > 0.5 else -1)


def glow_star(tile):
	"""One blossom seen from above, its heart alight"""
	outer, inner, light = colour('#a45ad0'), colour('#f08ac8'), colour('#ffe9b0')
	for ring, (count, long, wide) in enumerate(((9, 0.46, 0.085), (9, 0.33, 0.07), (7, 0.2, 0.05))):
		for k in range(count):
			angle = k * math.tau / count + ring * 0.35
			tile.leaf(0.5, 0.5, angle, long, wide, tile.any(0.92, 1.08), between(outer, inner, ring / 2 + tile.any(-0.1, 0.2) if ring < 2 else 1), point=0.5)
	for k in range(16):
		tile.stroke(0.5, 0.5, k * math.tau / 16, 0.085, 0.016, 1.0, light)


def petal(tile):
	low, high = colour('#9a4a8c'), colour('#f2b8dc')
	for k in range(9):
		y = 0.24 + 0.52 * k / 8
		tile.leaf(0.02, 0.5, (y - 0.5) * 1.5, 0.94, 0.085, tile.any(0.9, 1.08), between(low, high, tile.any(0.2, 0.9)), point=0.35)


def briar_leaf(tile):
	veil(tile, '#3c3470', '#6a5a9c', '#9aa0c8', 0.95, 46)


def tuft(tile):
	"""Moss: short threads standing"""
	low, high = colour('#3f6a78'), colour('#9fc8a8')
	for k in range(90):
		y = tile.any(0.12, 0.88)
		tile.stroke(
			0.0, y, (y - 0.5) * 0.9 + tile.any(-0.3, 0.3), tile.any(0.25, 0.75) * (1 - abs(y - 0.5)), 0.014, tile.any(0.75, 1.1),
			between(low, high, tile.any(0, 1)),
		)


MAKERS = {
	'veil': lambda tile: veil(tile, '#463a86', '#8258ae', '#c9a6e2'),
	'veil_teal': lambda tile: veil(tile, '#345086', '#4a8ea4', '#a6dcd2'),
	'veil_rose': lambda tile: veil(tile, '#5c357e', '#a8599c', '#eab4d4'),
	'veil_shade': lambda tile: veil(tile, '#40397c', '#5e4c96', '#7a78b4', 0.74),
	'night_fern': lambda tile: fern(tile, '#3c4488', '#6a5cb0', '#b0a6e4'),
	'moon_fern': lambda tile: fern(tile, '#2f5c84', '#4596a0', '#a8e2cc'),
	'glow_leaf': glow_leaf, 'glow_bell': glow_bell, 'beard': beard, 'ivy': ivy, 'night_grass': grass, 'bramble': bramble,
	'glow_star': glow_star, 'petal': petal, 'briar_leaf': briar_leaf, 'tuft': tuft,
}


def paint():
	import bpy
	from paint import Canvas

	canvas = Canvas(SIDE, SIDE)
	kept = np.zeros_like(canvas.alpha, bool)
	for seed, (name, maker) in enumerate(MAKERS.items()):
		left, top, wide, _ = (round(v * SIDE * 2) for v in TILES[name])
		before = canvas.colour.copy(), canvas.alpha.copy()
		maker(Tile(canvas, name, seed + 11))
		# (nothing of it over the tiles beside it)
		inside = np.zeros_like(kept)
		inside[top : top + wide, left : left + wide] = True
		canvas.colour = np.where(inside[..., None], canvas.colour, before[0])
		canvas.alpha = np.where(inside, canvas.alpha, before[1])
	pixels = canvas.done()
	image = bpy.data.images.new('moth greens', SIDE, SIDE, alpha=True)
	image.colorspace_settings.name = 'Non-Color'
	image.alpha_mode = 'STRAIGHT'
	image.pixels.foreach_set(pixels[::-1].astype('f4').ravel())
	image.file_format = 'WEBP'
	image.save(filepath=PICTURE, quality=66)
	print('GREENS', os.path.getsize(PICTURE) // 1024, 'KB')


if __name__ == '__main__':
	paint()
