"""
Kinfall (chapter 8): the cliff over the northern sea where Windhollow has carried its dead for four hundred years. Pieces of the cliff with the wrapped dead
in their niches join along x, 10 wide and 12 high, their front (-y) out over the sea, their back flat for the land behind.
"""
import math
import random

import numpy as np

from farms import DARK
from ruin_stuffs import *
from ruin_stuffs import BOARDS, HEMP, OLD_BONE, RUST, SHROUD, TURF, WOOD
from shapes import TAU, Shape, ball, beam, cloth, curve, flat, hewn, hoop, joined, melded, rock, rope, tube, turned, unit, vec
from paints import Paint
from war import bone

CLIFF = Grim('grim_stone', base='#6d7077', dark='#3c4049', pale='#9a9a96', size=1.6, beds=0.9, cracks=1.0, mould=0.35, streak=0.8, foot=0.0, drain=0.15)
LEDGE = CLIFF(size=0.8, beds=0.5)
DYES = ('#a59c88', '#8f8a80', '#a08d78', '#8c8f88', '#b0a48c')


def wrapped(made, at, turn=0.0, seed=0, long=1.7, detail=True, node=None):
	"""One of the dead, wrapped, tied; a feather or a painted stone with some of them"""
	shape, ties = bundle(long, 0.25, seed, 4 if detail else 2)
	tint = DYES[seed % 5]
	shade = tuple(int(tint[k : k + 2], 16) / 160 for k in (1, 3, 5))
	made.add(shape.turn(0, 0, turn).move(*at), SHROUD, shade, node=node)
	made.add([each.turn(0, 0, turn).move(*at) for each in ties], HEMP, node=node)


def face(wide, high, seed, depth=1.6, ledges=()):
	"""A cliff's front: a sheet that steps in and out with its beds and is cut back over every ledge. Its back edge is at y = 0"""
	from mathutils import Vector, noise

	columns, rows = 30, 40
	points, lies, faces = [], [], []
	for i in range(rows + 1):
		z = high * i / rows
		for j in range(columns + 1):
			u = j / columns
			x = (u - 0.5) * wide
			# (its ends are the same for every piece: they join)
			edge = min(1.0, min(u, 1 - u) * 5)
			big = noise.noise(Vector((x * 0.28 + seed * 7 * edge, 0, z * 0.24 + 3))) * 1.1 * edge
			bed = math.floor(z * 1.4 + noise.noise(Vector((x * 0.2, 5, z * 0.1))) * 1.2)
			step_ = noise.noise(Vector((bed * 3.7, x * 0.35 + seed * edge, 1))) * 0.7
			small = noise.noise(Vector((x * 1.7, seed * edge, z * 1.7))) * 0.22
			y = -depth - big - step_ - small - 0.10 * (high - z) * 0.6
			for low, tall, a, b in ledges:
				if a < x < b and low - 0.05 <= z <= low + tall:
					y = -0.35 - 0.10 * math.sin(x * 3)
			points.append((x, y, z))
			lies.append((x, z, 0))
	for i in range(rows):
		for j in range(columns):
			a = i * (columns + 1) + j
			faces.append((a, a + 1, a + columns + 2, a + columns + 1))
	first = len(points)
	for j in range(columns + 1):
		x, y, z = points[rows * (columns + 1) + j]
		points.append((x, 0.6, z))
		lies.append((x, z + abs(y), 0))
	for j in range(columns):
		a = rows * (columns + 1) + j
		faces.append((a, a + 1, first + j + 1, first + j))
	return Shape(points, faces, lies, sharp=38)


SHELVES = {
	1: [(1.2, 0.85, -4.3, -1.0), (1.6, 0.9, 0.6, 4.2), (3.3, 0.85, -3.6, 0.9), (3.6, 0.8, 1.9, 4.5), (5.4, 0.85, -4.4, -1.6), (5.2, 0.9, -0.5, 3.4), (7.2, 0.8, -3.0, 0.4), (7.5, 0.85, 1.4, 4.4), (9.2, 0.85, -4.2, -0.8), (9.4, 0.8, 0.3, 3.6)],
	2: [(0.9, 0.85, -3.4, 0.0), (2.4, 0.85, 1.0, 4.4), (2.8, 0.8, -4.5, -1.2), (4.6, 0.9, -2.6, 1.0), (5.0, 0.8, 2.2, 4.6), (6.6, 0.85, -4.4, -1.4), (6.9, 0.85, 0.2, 3.6), (8.6, 0.85, -3.2, 0.6), (9.0, 0.8, 1.8, 4.5)],
	3: [(2.0, 2.5, -2.2, 2.2), (6.0, 0.85, -4.4, -1.0), (6.2, 0.85, 0.4, 4.2), (8.2, 0.85, -2.8, 1.0), (8.6, 0.8, 2.0, 4.5)],
}


def kin_cliff(name):
	"""`_1`, `_2` full of the dead; `_3` with a deep hollow in it 4.4 wide that one walks into. `_open`: the same with torn, empty wrappings, straps hanging out"""
	opened = name.endswith('_open')
	which = int(name.split('_')[2])
	made = Bleak(name, dense=0.55, reach=1.0, picture=2048 if which < 3 else 1024, stands=False)
	r = random.Random(f'cliff{which}')
	made.add(face(10.0, 12.0, which, ledges=SHELVES[which]), CLIFF)
	seed = 0
	for low, tall, a, b in SHELVES[which]:
		if tall > 1:
			made.add(rock((2.6, 1.2, 0.4), 950, 12, triangles=140).move((a + b) / 2, -1.6, low - 0.5), LEDGE)
			continue
		# the shelf itself stands out, worn by ropes
		shelf = [rock(((b - a) * 0.30, 0.95, 0.22), 940 + int(low * 9) + k, 12, triangles=90).move(a + (b - a) * (0.25 + 0.5 * k), -1.35, low - 0.26) for k in range(2)]
		made.add(shelf, LEDGE)
		x = a + 0.9
		while x < b - 0.6:
			for up in range(2 if tall > 0.82 and r.random() < 0.6 else 1):
				seed += 1
				if opened and seed % 3:
					# (empty: cloth over the edge, straps)
					long = r.uniform(0.7, 1.3)
					made.add(cloth(lambda u, v, x=x, low=low, long=long: (x - 0.3 + 0.6 * u + 0.04 * math.sin(v * 7), -1.7 - 0.55 * min(1, v * 2) - 0.05 * math.sin(u * 8), low + 0.12 - max(0, v - 0.45) * long), 0.6, long, 4, 6), Paint('cloth', base=DYES[seed % 5], wide=0.6, tall=long, torn=0.9, holes=0.7, dirt=1.0))
					continue
				wrapped(made, (x + r.uniform(-0.08, 0.08), -1.55 + r.uniform(-0.15, 0.12) + up * 0.12, low - 0.02 + up * 0.34), r.uniform(-7, 7) + (180 if r.random() < 0.4 else 0), seed + which * 40, r.uniform(1.5, 1.8), seed % 2 == 0)
			x += 1.72
		if r.random() < 0.8:
			at = (r.uniform(a, b), -2.0, low)
			made.add(tube([at, (at[0] + 0.05, at[1] - 0.35, low - r.uniform(1.0, 2.4))], 0.022, 4), HEMP)
			made.add(cloth(lambda u, v, at=at: (at[0] + 0.05 + 0.16 * u, at[1] - 0.2 - 0.15 * v, at[2] - 0.3 - 0.8 * v), 0.16, 0.8, 2, 5), torn('wind', 0.16, 0.8, 0.8, 0.4, sign=False))
	for k in range(9):
		twig(made, (r.uniform(-4.6, 4.6), -2.4, r.uniform(2, 11.6)), (0.1, -0.4, -1), r.uniform(0.6, 1.0), 'dead_ivy', roll=r.uniform(0, 3))
	weeds(made, [(r.uniform(-4.8, 4.8), r.uniform(-1.6, -0.2), 11.95) for _ in range(12)], ('grey_grass', 'dry_grass'), long=0.5)
	return made


def long_bridge(name):
	"""A bridge of rope over nothing: 14 along x, sagging 1.4, bones and hides on its posts. `_ruin`: cut, its half hanging down from +x"""
	cut = name.endswith('_ruin')
	made = Bleak(name, dense=0.9, reach=0.4, picture=1024, stands=False, foot=-8.0, sway={'cloth': (0.4, -1.0, 2.0)})
	r = random.Random('long bridge')
	sag = lambda x, much=1.4: -much * (1 - (x / 7) ** 2)
	if not cut:
		for k in range(44):
			x = -6.8 + 13.6 * k / 43
			if k in (9, 10, 23, 34):
				continue
			tilt = 0.10 if k in (15, 28) else 0.02
			made.add(beam((x, -0.75, 0.06 + sag(x) + r.uniform(-tilt, tilt)), (x + r.uniform(-0.05, 0.05), 0.75, 0.06 + sag(x) + r.uniform(-tilt, tilt)), 0.24, 0.05, jag=0.12 if k % 7 == 0 else 0, seed=k), BOARDS)
		xs = np.linspace(-7, 7, 15)
		for y in (-0.66, 0.66):
			made.add(tube([(x, y, 0.02 + sag(x)) for x in xs], 0.05, 6), HEMP)
			made.add(tube([(x, y * 1.35, 1.15 + sag(x, 1.25) + 0.03 * math.sin(x * 3)) for x in xs], 0.045, 6), HEMP)
			for k in range(19):
				x = -6.5 + 13 * k / 18
				made.add(tube([(x, y, sag(x)), (x + 0.15 * (-1) ** k, y * 1.35, 1.15 + sag(x, 1.25))], 0.018, 4), HEMP)
	else:
		for y in (-0.66, 0.66):
			path = curve([(6.9, y, 0.1), (6.3, y, -0.8), (6.0, y * 1.05, -3.5), (6.15, y * 0.9, -6.6)], 4)
			made.add(tube(path, 0.05, 6), HEMP)
			made.add(tube(curve([(6.95, y * 1.3, 1.1), (6.0, y * 1.35, -0.4), (5.6, y * 1.2, -3.0), (5.9, y * 1.1, -5.4)], 4), 0.045, 6), HEMP)
			made.add(tube(curve([(-7, y, 0.05), (-6.6, y, -0.9), (-6.7, y * 1.1, -1.9)], 3), 0.045, 5), HEMP)
		for k in range(22):
			if r.random() < 0.72:
				z = -0.6 - 5.9 * k / 21
				made.add(beam((6.2, -0.75, z + r.uniform(-0.12, 0.12)), (6.2 + r.uniform(-0.1, 0.1), 0.75, z + r.uniform(-0.12, 0.12)), 0.05, 0.24, seed=k), BOARDS)
	for x in (-7.1, 7.1):
		way = 1 if x > 0 else -1
		for y in (-0.92, 0.92):
			made.add(pole([(x + way * 0.15, y, -0.5), (x + way * 0.05, y, 1.0), (x - way * 0.05, y * 1.05, 2.5)], 0.17, int(x * 3 + y * 9), 8), WOOD)
			made.add([joined(lashing((x + way * 0.03, y, z), 0.19, turns=3, thick=0.03, seed=int(z * 10))) for z in (0.12, 1.12)], HEMP)
			skull_ = melded([ball((0.13, 0.15, 0.14), 2), ball((0.09, 0.14, 0.07), 1).move(0, -0.12, -0.10)], 0.03, 130, 1)
			made.add(skull_.turn(0, 0, 90 * way).move(x - way * 0.05, y * 1.05, 2.62), OLD_BONE)
			made.add(cloth(lambda u, v, x=x, y=y, way=way: (x - way * 0.1 + way * 0.5 * u, y * 1.12 + 0.05 * math.sin(u * 5 + v * 4), 2.2 - 1.1 * v), 0.5, 1.1, 4, 6), torn('wind', 0.5, 1.1, 0.8, 0.5, sign=False))
	return made


def kin_poles(name):
	"""Hides and bones on poles that rattle in the wind: `_1` three of them, `_2` one alone, `_3` a sledge that carried somebody up, left"""
	which = int(name[-1])
	made = Bleak(name, dense=1.1, reach=0.4, picture=512, sway={'cloth': (0.35, 0.8, 4.0)})
	r = made.r
	if which == 3:
		for y in (-0.42, 0.42):
			made.add(pole([(-1.3, y, 0.12), (0.5, y, 0.12), (1.3, y * 0.9, 0.35), (1.6, y * 0.8, 0.8)], 0.06, int(y * 9), 7), WOOD)
		made.add([pole([(x, -0.5, 0.2), (x, 0.5, 0.22)], 0.045, int(x * 9), 6) for x in (-1.1, -0.5, 0.1, 0.7)], WOOD)
		wrapped(made, (-0.25, 0, 0.24), 3, 7)
		made.add([tube(curve([(x, -0.45, 0.2), (x, 0, 0.72), (x, 0.45, 0.2)], 3), 0.02, 4) for x in (-0.7, 0.1)], HEMP)
		weeds(made, spread(r, 6, 3.2, 1.6, hollow=0.6), long=0.4)
		return made
	for k, (x, y, high) in enumerate(((-1.0, 0.2, 3.9), (0.2, -0.3, 4.6), (1.2, 0.35, 3.5)) if which == 1 else ((0, 0, 4.2),)):
		lean = r.uniform(-0.25, 0.25)
		made.add(pole([(x, y, -0.1), (x + lean * 0.4, y, high * 0.5), (x + lean, y, high)], 0.085, k + which * 5, 7), WOOD)
		bar = high * 0.84
		cx = x + lean * 0.8
		made.add(pole([(cx - 0.75, y - 0.05, bar - 0.08), (cx + 0.75, y - 0.05, bar + 0.08)], 0.04, k + 9, 6), WOOD)
		made.add(lashing((cx, y - 0.02, bar), 0.1, turns=3, seed=k), HEMP)
		tall = high * 0.42
		hide = Paint('cloth', base=('#6d5a4a', '#7d6d58', '#5c5048')[k], wide=1.1, tall=tall, torn=0.7, holes=0.5, dirt=0.9, stripe='#4a3a34', stripe_wide=0.6)
		made.add(cloth(lambda u, v, cx=cx, y=y, bar=bar, tall=tall: (cx - 0.55 + 1.1 * u * (1 - 0.15 * v), y - 0.1 - 0.09 * math.sin(v * 5 + u * 3) * v, bar - 0.05 - tall * v * (0.85 + 0.15 * math.sin(u * 7))), 1.1, tall, 5, 8), hide)
		for each in (-0.68, 0.66):
			long = r.uniform(0.5, 0.9)
			made.add(tube([(cx + each, y - 0.05, bar), (cx + each, y - 0.06, bar - long)], 0.012, 4), HEMP)
			made.add([part.scale(0.6).turn(0, 85, 30 * k).move(cx + each, y - 0.06, bar - long - 0.05) for part in (bone(0.55, 0.045),)], OLD_BONE)
		skull_ = melded([ball((0.12, 0.14, 0.13), 2), ball((0.08, 0.19, 0.07), 1).move(0, -0.17, -0.08)], 0.03, 130, 1)
		made.add(skull_.move(x + lean, y, high + 0.05), OLD_BONE)
		for side in (-1, 1):
			made.add(tube(curve([(x + lean + side * 0.1, y, high + 0.12), (x + lean + side * 0.4, y - 0.05, high + 0.3), (x + lean + side * 0.42, y - 0.1, high + 0.75)], 3), [0.045, 0.045, 0.04, 0.035, 0.028, 0.018, 0.004], 6), OLD_BONE)
		rubble(made, 6, (x - 0.35, x + 0.35), (y - 0.35, y + 0.35), LEDGE, (0.14, 0.3), 0.0, k)
	weeds(made, spread(r, 6, 3.0, 1.8, hollow=0.3), long=0.45)
	return made


def kin_lift(name):
	"""The old lift: a frame on the cliff's edge, 5 high, its arm out over the sea (-y), a wheel (node `wheel`), a platform on four ropes (node `platform`: clip `down`, 11 m)"""
	made = Bleak(name, dense=0.85, reach=0.5, picture=1024, stands=False, foot=-12.0)
	for x in (-1.5, 1.5):
		made.add(timber((x, 0.9, -0.2), (x, 0.7, 4.9), 0.3, 0.3, int(x * 9), 4, 0.03), WOOD)
		made.add(timber((x, 3.4, -0.1), (x, 0.8, 4.0), 0.24, 0.24, int(x * 9) + 1, 4, 0.03), WOOD)
		made.add(timber((x, 1.4, 4.9), (x * 0.9, -2.9, 5.3), 0.28, 0.3, int(x * 9) + 2, 4, 0.04), WOOD)
		made.add(timber((x, 0.6, 2.6), (x * 0.95, -1.4, 5.0), 0.2, 0.2, int(x * 9) + 3, 3, 0.03), WOOD)
	made.add([timber((-1.8, 0.75, 4.95), (1.8, 0.75, 4.95), 0.26, 0.28, 5, 3, 0.03), timber((-1.7, -2.6, 5.45), (1.7, -2.6, 5.45), 0.24, 0.24, 6, 3, 0.03), timber((-1.7, 3.3, 0.1), (1.7, 3.3, 0.1), 0.26, 0.26, 7, 3, 0.03)], WOOD)
	made.node('wheel', (0, 2.1, 1.7))
	spokes = [beam((0, 2.1, 1.7), (0, 2.1 + math.cos(a) * 1.35, 1.7 + math.sin(a) * 1.35), 0.09, 0.12) for a in np.linspace(0, TAU, 9)[:-1]]
	made.add([*spokes, *[hoop(1.3, 0.08, (x, 2.1, 1.7), 5, 18, tilt=(0, 90, 0)) for x in (-0.09, 0.09)]], WOOD, node='wheel')
	made.add(tube([(-0.9, 2.1, 1.7), (0.9, 2.1, 1.7)], 0.17, 9), WOOD, node='wheel')
	made.add([hoop(0.21, 0.035, (x, 2.1, 1.7), 5, 11, tilt=(0, 90 + 4 * (-1) ** k, 0)) for k, x in enumerate(np.arange(0.35, 0.85, 0.07))], HEMP, node='wheel')
	made.add([timber((x, 2.1, -0.1), (x, 2.1, 1.95), 0.22, 0.26, int(x * 20), 2) for x in (-1.05, 1.05)], WOOD)
	made.add(tube([(0.6, 2.1, 1.9), (0.3, 0.75, 5.15), (0, -2.6, 5.62)], 0.045, 5), HEMP)
	made.add([hoop(0.22, 0.05, (0, -2.6, 5.45), 5, 12, tilt=(0, 90, 0)), hoop(0.22, 0.05, (0.3, 0.75, 4.98), 5, 12, tilt=(0, 90, 0))], RUST)
	made.node('platform', (0, -2.7, 0.0))
	floor = [beam((-1.3, -3.7 + 0.28 * k, 0.0), (1.3, -3.7 + 0.28 * k, 0.0), 0.26, 0.07, seed=k, jag=0.1 if k == 2 else 0) for k in range(8)]
	made.add(floor, BOARDS, node='platform')
	made.add([timber((x, -3.85, -0.09), (x, -1.6, -0.09), 0.15, 0.14, int(x * 9) + 30, 2) for x in (-1.1, 1.1)], WOOD, node='platform')
	made.add([tube([(x, y, 0.0), (0, -2.7, 3.4)], 0.032, 5) for x in (-1.2, 1.2) for y in (-3.75, -1.65)] + [tube([(0, -2.7, 3.4), (0, -2.68, 5.4)], 0.045, 5)], HEMP, node='platform')
	wrapped(made, (-0.1, -3.2, 0.03), 4, 12, node='platform')
	made.clip('down', platform=[(0, (0, 0, 0), (0, 0, 0)), (9.0, (0, 0, 0), (0, 0, -11.0))], wheel=[(0, (0, 0, 0)), (3.0, (170, 0, 0)), (6.0, (340, 0, 0)), (9.0, (510, 0, 0))])
	rubble(made, 14, (-2.0, 2.0), (0.4, 3.6), LEDGE, (0.2, 0.5), 0.0, 2)
	return made


def kin_tomb(name):
	"""The tomb of the first of them: a barrow of slabs over a low door with steps down to it, horned skulls, 7 wide and 3.4 high; `_open`: its stone rolled aside"""
	opened = name.endswith('_open')
	made = Bleak(name, dense=0.85, reach=0.8, picture=1024)
	r = random.Random('kin tomb')
	made.add(heap(9.4, 8.2, 3.2, 960, triangles=700, lumps=0.5, edge=0.6).move(0, 1.6, -0.1), TURF)
	for side in (-1, 1):
		for k, (x, high) in enumerate(((1.15, 2.4), (2.1, 2.0), (3.0, 1.4))):
			made.add(rock((0.52, 0.36, high * 0.56), 961 + k + side * 9, 13, triangles=150, layers=0.3).move(side * x, -1.7 + 0.22 * k, high * 0.44 - 0.1), LEDGE)
	made.add(rock((1.85, 0.75, 0.36), 970, 14, triangles=220, layers=0.4).move(0, -1.6, 2.55), LEDGE)
	made.add(rock((1.2, 0.6, 0.28), 971, 12, triangles=140).move(0.1, -1.5, 2.95), LEDGE)
	made.add(hewn(1.6, 0.1, 2.3, 0.01).move(0, -1.35, 0), DARK)
	stone_ = turned([(0.0, 0), (1.0, 0.03), (1.06, 0.15), (1.0, 0.27), (0.0, 0.3)], 20).rough(0.04, 0.4, 8).turn(90, 0, 0)
	made.add(stone_.move(0 if not opened else 1.85, -1.78, 1.02), LEDGE)
	for k in range(3):
		at = 0 if not opened else 1.85
		made.add(hoop(0.75 - 0.24 * k, 0.03, (at, -2.09, 1.02), 5, 20, tilt=(90, 0, 0)), Grim('grim_stone', base='#8b8a86'))
	for k in range(4):
		made.add(hewn(2.2 - 0.1 * k, 0.5, 0.2, 0.05).rough(0.03, 0.4, k).move(0, -2.5 - 0.46 * k, -0.02), LEDGE)
	for side in (-1, 1):
		skull_ = melded([ball((0.2, 0.22, 0.2), 2), ball((0.13, 0.30, 0.11), 2).move(0, -0.28, -0.12)], 0.035, 240, 1)
		made.add(skull_.move(side * 1.35, -2.0, 2.75), OLD_BONE)
		for each in (-1, 1):
			made.add(tube(curve([(side * 1.35 + each * 0.16, -1.95, 2.88), (side * 1.35 + each * 0.65, -2.05, 3.1), (side * 1.35 + each * 0.75, -2.2, 3.7)], 4), [0.07, 0.07, 0.066, 0.06, 0.054, 0.045, 0.034, 0.02, 0.005], 7), OLD_BONE)
		made.add(pole([(side * 2.6, -2.5, -0.1), (side * 2.65, -2.5, 1.6), (side * 2.6, -2.45, 3.4)], 0.07, side + 4, 7), WOOD)
		made.add(cloth(lambda u, v, side=side: (side * 2.6 + side * 0.75 * u, -2.5 + 0.06 * math.sin(u * 6 + v * 3), 3.25 - 1.7 * v), 0.75, 1.7, 4, 8), torn('wind', 0.75, 1.7, 0.6, 0.4))
	weeds(made, [(r.uniform(-4, 4), r.uniform(-1.0, 5.0), 0.4) for _ in range(10)], ('grey_grass', 'dry_grass'), long=0.5)
	weeds(made, [(r.uniform(-4, 4), r.uniform(-3.6, -2.4)) for _ in range(8)], ('grey_grass', 'dry_grass'), long=0.45)
	return made


def kin_steps(name):
	"""The goat path: steps hewn in rock, 2 wide, climbing 3 m over 6 along -y to +y, a rope on iron pins"""
	made = Bleak(name, dense=0.9, reach=0.5, picture=512, stands=False, foot=-0.5)
	r = made.r
	for k in range(14):
		z, y = 3.0 * (k + 1) / 14, -2.9 + 6.0 * k / 14
		made.add(hewn(2.1 + r.uniform(-0.15, 0.15), 0.62, 0.42, 0.07).rough(0.05, 0.4, k).turn(0, r.uniform(-2, 2), r.uniform(-4, 4)).move(r.uniform(-0.08, 0.08), y, z - 0.42), LEDGE)
	for side in (-1, 1):
		for k in range(5):
			y = -2.6 + 1.3 * k
			made.add(rock((0.5, 0.8, 0.55), 980 + k + side * 7, 12, triangles=80).move(side * 1.35, y, 0.5 * (y + 2.9) - 0.2), LEDGE)
	pins = [vec(1.15, -2.7 + 1.85 * k, 0.5 * (0.2 + 1.85 * k)) for k in range(4)]
	made.add([tube([tuple(at), tuple(at + vec(0.03, 0, 1.15))], [0.035, 0.03], 5) for at in pins], RUST)
	made.add([rope(a + vec(0, 0, 1.08), b + vec(0, 0, 1.08), 0.14, 0.028, 5) for a, b in zip(pins, pins[1:])], HEMP)
	return made


def kin_bundles(name):
	"""The wrapped dead by themselves, for ledges: `_1` one, `_2` a stack of nine, `_3` a row standing against a wall, `_torn` one that got up"""
	made = Bleak(name, dense=1.3, reach=0.35, picture=512)
	kind = name.removeprefix('kin_bundles_')
	if kind == '1':
		wrapped(made, (0, 0, 0), 4, 21)
	elif kind == '2':
		for k, (y, z) in enumerate(((-0.8, 0), (-0.27, 0), (0.27, 0), (0.8, 0), (-0.52, 0.34), (0.02, 0.36), (0.54, 0.33), (-0.24, 0.68), (0.28, 0.67))):
			wrapped(made, (0.05 * (-1) ** k, y, z), 180 * (k % 2) + 4 * (-1) ** k, 30 + k, 1.72, k % 2 == 0)
	elif kind == '3':
		for k in range(6):
			shape, ties = bundle(1.72, 0.25, 50 + k, 3)
			place_ = lambda s, k=k: s.turn(0, 82, 0).turn(0, 0, 90).turn(0, 0, 6 * (-1) ** k).move(-1.35 + 0.54 * k, 0.05 * (k % 2), 0.86)
			tint = DYES[k % 5]
			made.add(place_(shape), SHROUD, tuple(int(tint[j : j + 2], 16) / 160 for j in (1, 3, 5)))
			made.add([place_(each) for each in ties], HEMP)
	else:
		for k in range(4):
			long = 0.9 + 0.3 * k
			made.add(cloth(lambda u, v, k=k, long=long: ((v - 0.5) * long * 1.3 + 0.1 * math.sin(u * 4), (u - 0.5) * 0.6 + 0.35 * math.sin(k * 2.2 + v * 2), 0.03 + 0.09 * abs(math.sin(v * 8 + k)) + 0.05 * math.sin(u * 7)), 0.6, long, 5, 9), Paint('cloth', base=DYES[k], wide=0.6, tall=long, torn=0.8, holes=0.7, dirt=1.0))
		made.add([tube(curve([(0.2 * k - 0.6, -0.4, 0.03), (0.2 * k - 0.3, 0.1, 0.10), (0.3 * k - 0.6, 0.5, 0.03)], 3), 0.02, 4) for k in range(4)], HEMP)
	return made


THINGS = {
	'kin_cliff_1': kin_cliff, 'kin_cliff_2': kin_cliff, 'kin_cliff_3': kin_cliff, 'kin_cliff_1_open': kin_cliff,
	'long_bridge': long_bridge, 'long_bridge_ruin': long_bridge, 'kin_poles_1': kin_poles, 'kin_poles_3': kin_poles, 'kin_lift': kin_lift,
	'kin_tomb': kin_tomb, 'kin_tomb_open': kin_tomb, 'kin_steps': kin_steps,
	'kin_bundles_1': kin_bundles, 'kin_bundles_2': kin_bundles, 'kin_bundles_3': kin_bundles, 'kin_bundles_torn': kin_bundles,
}
