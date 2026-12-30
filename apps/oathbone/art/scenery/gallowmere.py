"""
Gallowmere, the black fortress on the border (chapter 4), in pieces that break: `<name>` whole, `<name>_broken` (split, a breach one can fight through or a
roof gone, still standing), `<name>_ruin`. Walls join along x every 6 m; towers stand over the ends of walls.
"""
import math
import random

import numpy as np

from farms import DARK
from ruin_stuffs import *
from ruin_stuffs import ASHES, BLACK, BOARDS, BURNT, HEMP, MIRE, RUST, WOOD
from shapes import TAU, Shape, ball, beam, box, cloth, curve, flat, hewn, hoop, joined, melded, rock, tube, turned, unit, vec
from parts import chain
from paints import Paint
from graves import candle

STEPS = ('', '_broken', '_ruin')
BLACK_WALL = Grim('grim_masonry', base='#56545c', dark='#33323b', pale='#7f7c84', wide=0.82, high=0.36, gap=0.026, mortar='#28262b', mould=0.12, streak=0.8, drain=0.15, foot=0.6)
BLACK_STONE = Grim('grim_stone', base='#5a5861', dark='#34333c', pale='#85828a', size=0.8, mould=0.12, streak=0.6, drain=0.15, foot=0.4)
BLACK_SLATE = Grim('grim_shingles', base='#4a4a54', dark='#2b2b34', pale='#74747e', wide=0.34, high=0.30, drain=0.1, mould=0.25, foot=0.0, streak=0.5)
DARK_DAUB = Grim('grim_plaster', base='#6d675f', dark='#3b3634', under='#4a3d33', gone=0.45, drain=0.3, foot=0.7, streak=0.9)
VELVET = Paint('cloth', base='#5a2430', wide=1.0, tall=1.0, torn=0.1, holes=0.05, dirt=0.5, hem='#8a6a3c')
SLIT = Paint('lamp', light='#e8a24a', edge='#9a5524')
STAINED = Paint('lamp', light='#b98ad0', edge='#4f3a78')


def which_step(name):
	return 1 if name.endswith('_broken') else 2 if name.endswith('_ruin') else 0


def spikes(made, places, long=0.75, thick=0.05, tilt=(0, -0.35, 1)):
	"""Iron points set along a wall's top"""
	way = unit(vec(*tilt))
	made.add([tube([vec(*at), vec(*at) + way * long * 0.45, vec(*at) + way * long], [thick, thick * 0.9, 0.004], 4) for at in places], BLACK)


def battered(start, end, thick, high, top, out=0.35, seed=0):
	"""A wall whose foot spreads: `stub` with its lowest third pushed out"""
	made = stub(start, end, thick, top, None, seed, 0.02)
	points = made.points.copy()
	middle = (np.array(start[:2], float) + np.array(end[:2], float)) / 2
	way = unit(vec(end[0] - start[0], end[1] - start[1], 0))
	side = vec(-way[1], way[0], 0)
	low = points[:, 2] < 0.05
	push = (points[:, :2] - middle) @ side[:2]
	points[low] += np.outer(np.sign(push[low]) * out, side)
	return Shape(points, made.faces, made.lies, sharp=32)


def gallow_wall(name):
	"""Six metres of the wall, 6.4 high, 1.7 thick, merlons and iron points on it, a walk behind them"""
	state = which_step(name)
	made = Bleak(name, dense=0.85, reach=0.6, picture=1024)
	r = made.r
	high = 5.4
	if state == 0:
		top = lambda s: high
	elif state == 1:
		bite = broken_top(high, high - 1.2, 501, 0.5)
		top = lambda s: min(high, max(1.1, bite(s) * 0.25 + abs(s - 3.2) ** 1.25 * 2.0 + 0.8))
	else:
		bite = broken_top(1.7, 0.35, 502, 0.5)
		top = lambda s: bite(s) + (1.4 if s > 5.2 else 0.9 if s < 0.6 else 0)
	made.add(battered((-3, 0), (3, 0), 1.6, high, top, 0.28, 500 + state), BLACK_WALL)
	# buttresses on its outer side, courses that stand out
	for x in (-2.55, 2.55) if state < 2 else (2.55,):
		tall = 4.4 if state < 2 else 2.6
		points = [(-0.36, 0), (0.36, 0), (0.30, tall * 0.62), (0.24, tall), (-0.24, tall), (-0.30, tall * 0.62)]
		made.add(flat(points, 0.75, 0.05).rough(0.03, 0.5, int(x * 9)).move(x, -1.0, 0), BLACK_WALL)
		made.add(hewn(0.7, 0.95, 0.16, 0.05).turn(18, 0, 0).move(x, -1.0, tall - 0.05), BLACK_STONE)
	spans = {0: ((-3, 3),), 1: ((-3, -1.35), (2.2, 3)), 2: ()}[state]
	for a, b in spans:
		made.add(hewn(b - a, 2.0, 0.24, 0.05).rough(0.02, 0.5, 5).move((a + b) / 2, 0, high - 0.12), BLACK_STONE)
		for x in np.arange(-2.5, 2.6, 1.0):
			if a + 0.2 < x < b - 0.2:
				made.add(hewn(0.62, 0.42, 1.05, 0.07).rough(0.03, 0.4, int(x * 7)).move(x, -0.78, high + 0.1), BLACK_WALL)
				made.add(flat([(-0.36, 0), (0.36, 0), (0, 0.30)], 0.5, 0.04).move(x, -0.78, high + 1.12), BLACK_STONE)
		for x in np.arange(-2.75, 2.8, 0.5):
			if a + 0.15 < x < b - 0.1:
				made.add(hewn(0.22, 0.36, 0.42, 0.05).move(x, -0.96, high - 0.5), BLACK_STONE)
		made.add(hewn(b - a, 0.18, 0.7, 0.04).move((a + b) / 2, 0.86, high + 0.1), BLACK_WALL)
	if state == 0:
		spikes(made, [(x, -1.05, high + 0.02) for x in np.arange(-2.5, 2.6, 1.0)], 1.35, 0.075, (0, -1, 0.42))
		# a course that stands out, loopholes under hoods, and between them the beam that every wall of this place has
		made.add(hewn(4.4, 0.3, 0.26, 0.05).rough(0.02, 0.5, 9).move(0, -0.92, 3.92), BLACK_STONE)
		for x in (-1.35, 1.35):
			made.add(hewn(0.2, 0.2, 1.25, 0.01).move(x, -0.96, 2.2), DARK)
			for side in (-1, 1):
				made.add(hewn(0.24, 0.34, 1.35, 0.04).rough(0.02, 0.4, int(x * 3) + side).move(x + side * 0.24, -0.98, 2.12), BLACK_STONE)
			made.add(hewn(0.96, 0.46, 0.24, 0.05).rough(0.02, 0.4, 4).move(x, -1.0, 3.42), BLACK_STONE)
			made.add(hewn(0.86, 0.44, 0.16, 0.04).move(x, -1.0, 2.0), BLACK_STONE)
		made.add(timber((0, -0.7, 4.62), (0, -2.35, 4.72), 0.2, 0.24, 505, 3, 0.03), WOOD)
		made.add(timber((0, -0.85, 3.75), (0, -1.75, 4.6), 0.15, 0.15, 506, 2, 0.02), WOOD)
		made.add(hewn(0.5, 0.24, 0.5, 0.04).move(0, -0.88, 4.48), BLACK_STONE)
		made.add([hoop(0.17, 0.03, (0, y, 4.70), 4, 10, tilt=(90, 0, 0)) for y in (-2.02, -2.08)], HEMP)
		made.add([tube([(0, -2.05, 4.58), (0.02, -2.05, 3.62)], 0.026, 5), tube([(0.02, -2.05, 3.72), (0.02, -2.05, 3.44)], 0.05, 6), hoop(0.2, 0.026, (0.02, -2.05, 3.24), 5, 12, tilt=(90, 0, 24))], HEMP)
	else:
		crack_side = 1 if state == 1 else -1
		count = 26 if state == 1 else 34
		made.add(heap(4.6 if state == 1 else 6.0, 4.4, 0.75 if state == 1 else 1.0, 503 + state, lumps=0.5).move(0.2, -0.5 * crack_side, 0), BLACK_STONE(size=0.4, foot=0.2))
		rubble(made, count, (-2.2, 2.6) if state == 1 else (-3.0, 3.0), (-2.6, 1.9), BLACK_STONE, (0.24, 0.85), 0.7 if state == 1 else 0.95, 3)
		for k in range(3 if state == 1 else 5):
			made.add(hewn(0.82, 0.55, 0.36, 0.06).rough(0.04, 0.4, k).turn(r.uniform(-30, 30), r.uniform(-30, 30), r.uniform(0, 180)).move(r.uniform(-1.8, 2), r.uniform(-1.9, 0.3), r.uniform(0.35, 0.7)), BLACK_WALL)
		made.add(timber((-0.8, -1.6, 0.25), (1.4, -0.3, 1.5), 0.2, 0.2, 504, 3, 0.03, jag=0.3), BURNT)
	weeds(made, [(r.uniform(-2.8, 2.8), r.choice((-1.35, 1.1)) + r.uniform(-0.1, 0.1)) for _ in range(6)], ('grey_grass', 'dead_ivy', 'grey_grass', 'dead_dock'), long=0.5)
	return made


def gallow_tower(name):
	"""`_1`: round, 14 high, a hat of slate and iron cages on it; `_2`: square and lower, 11 high, with a gallows out from its top"""
	state, which = which_step(name), int(name.split('_')[2])
	made = Bleak(name, dense=0.7, reach=0.9, picture=1024)
	r = made.r
	near = lambda u, a: abs((u - a + 0.5) % 1 - 0.5)
	if which == 1:
		high, foot = 10.2, 2.75
		rows = 14
		profile = [(foot + 0.45 * max(0, 1 - z / 1.6) - 0.05 * z / high, z) for z in np.linspace(0, high, rows + 1)]
		if state == 0:
			gone = None
		elif state == 1:
			gone = lambda u, v: v > 0.52 + 0.9 * near(u, 0.62) + 0.06 * math.sin(u * 40)
		else:
			gone = lambda u, v: v > 0.10 + 0.32 * max(0, 1 - near(u, 0.2) * 3.4) + 0.05 * math.sin(u * 34)
		made.add(shell(profile, 24, gone, 0.6, 510 + state, wobble=0.0), BLACK_WALL)
		if state < 2:
			for z in (3.4, 7.0) if state == 0 else (3.4,):
				made.add(turned([(foot - 0.05, z), (foot + 0.13, z + 0.05), (foot + 0.13, z + 0.22), (foot - 0.05, z + 0.3)], 24), BLACK_STONE)
		if state == 0:
			made.add(turned([(foot - 0.1, high - 0.75), (foot + 0.55, high - 0.05), (foot + 0.58, high + 0.18), (0.1, high + 0.2)], 24), BLACK_STONE)
			for k in range(12):
				angle = TAU * k / 12
				merlon = hewn(0.75, 0.36, 1.0, 0.06).rough(0.03, 0.4, k).turn(0, 0, math.degrees(angle) + 90)
				made.add(merlon.move(math.cos(angle) * (foot + 0.38), math.sin(angle) * (foot + 0.38), high + 0.12), BLACK_WALL)
			made.add(turned([(foot + 0.05, high + 0.9), (foot * 0.72, high + 2.0), (foot * 0.36, high + 3.4), (0.10, high + 4.9)], 16).rough(0.05, 0.7, 6), BLACK_SLATE)
			made.add(turned([(0.0, high + 0.85), (foot + 0.05, high + 0.9)], 16), DARK)
			made.add(tube([(0, 0, high + 4.7), (0.04, 0, high + 5.4), (0.0, 0, high + 6.3)], [0.09, 0.05, 0.006], 5), BLACK)
			for k, angle in enumerate((-2.1, -0.95)):
				x, y = math.cos(angle) * (foot + 0.5), math.sin(angle) * (foot + 0.5)
				tip = (x * 1.42, y * 1.42, high - 0.05)
				made.add(tube([(x * 0.9, y * 0.9, high - 0.1), tip], 0.06, 5), BLACK)
				made.add(chain(tip, (tip[0], tip[1], high - 0.9), 0, 0.16, 0.022), RUST)
				from war_dead import cage, dry_dead

				made.add([bar.move(tip[0], tip[1], high - 0.8) for bar in cage()], RUST)
				dry_dead(made, (tip[0], tip[1], high - 2.7), None, ('kiln', 'moth')[k], 30 * k, k)
			crow(made, (0.02, -2.8 - 0.35, high + 1.12), 20)
		lit = [(-1.35, 5.2), (-1.9, 8.2), (-0.8, 2.4), (0.3, 6.2)]
		for angle, z in lit:
			if state and z > (4.0 if state == 1 else 0.5):
				continue
			x, y = math.cos(angle) * (foot - 0.02), math.sin(angle) * (foot - 0.02)
			made.add(hewn(0.24, 0.12, 1.05, 0.02).turn(0, 0, math.degrees(angle) + 90).move(x, y, z), SLIT if state == 0 else DARK)
			for side in (-1, 1):
				made.add(hewn(0.17, 0.26, 1.3, 0.03).move(side * 0.22, 0, 0).turn(0, 0, math.degrees(angle) + 90).move(x, y, z - 0.1), BLACK_STONE)
	else:
		high, half = 8.4, 2.35
		if state == 0:
			tops = [lambda s: high] * 4
		elif state == 1:
			tops = [lambda s, t=broken_top(high, high * 0.75, 520): t(s) * (0.62 + 0.08 * s), lambda s: high * 0.97, lambda s: high, lambda s, t=broken_top(high * 0.9, high * 0.45, 521): t(s)]
		else:
			tops = [broken_top(1.6, 0.4, 522), lambda s, t=broken_top(3.4, 1.6, 523): t(s), lambda s, t=broken_top(4.4, 2.2, 524): t(s), broken_top(2.0, 0.5, 525)]
		corners = [(-half, -half), (half, -half), (half, half), (-half, half)]
		for k in range(4):
			made.add(battered(corners[k], corners[(k + 1) % 4], 0.8, high, tops[k], 0.0, 526 + k), BLACK_WALL)
			x, y = corners[k]
			reach = {0: high + 0.3, 1: (high * 0.7, high, high + 0.2, high * 0.62)[k], 2: (1.6, 2.6, 4.9, 2.4)[k]}[state]
			made.add(stub((x - 0.55, y), (x + 0.55, y), 1.1, lambda s, reach=reach: reach + (0.3 if s > 0.5 and state else 0), 2, 530 + k), BLACK_WALL)
		if state == 0:
			made.add(hewn(half * 2 + 1.5, half * 2 + 1.5, 0.3, 0.07).move(0, 0, high), BLACK_STONE)
			for k in range(4):
				for j in range(4):
					off = (j - 1.5) * 1.55
					spot = ((off, -half - 0.5), (half + 0.5, off), (off, half + 0.5), (-half - 0.5, off))[k]
					made.add(hewn(0.8 if k % 2 == 0 else 0.4, 0.4 if k % 2 == 0 else 0.8, 1.1, 0.06).rough(0.03, 0.4, k * 4 + j).move(spot[0], spot[1], high + 0.28), BLACK_WALL)
			# corbels under the platform, iron points out from it, a course round its middle, buttresses that spread at the foot
			for k in range(4):
				face = lambda shape, k=k: shape.turn(0, 0, 90 * k)
				for j in range(9):
					made.add(face(hewn(0.26, 0.62, 0.62, 0.06).rough(0.02, 0.4, k * 9 + j).move(-2.2 + 0.55 * j, -half - 0.62, high - 0.6)), BLACK_STONE)
				made.add(face(hewn(3.7, 0.34, 0.28, 0.05).rough(0.02, 0.5, k + 40).move(0, -half - 0.48, 4.35)), BLACK_STONE)
				for x in (-half + 0.05, half - 0.05):
					outline = [(-0.52, 0), (0.52, 0), (0.46, 3.0), (0.36, 6.3), (-0.36, 6.3), (-0.46, 3.0)]
					made.add(face(flat(outline, 0.9, 0.06).rough(0.03, 0.5, k * 3 + int(x)).move(x, -half - 0.62, 0)), BLACK_WALL)
					made.add(face(hewn(0.9, 1.05, 0.2, 0.05).turn(22, 0, 0).move(x, -half - 0.62, 6.2)), BLACK_STONE)
				ends = [(-1.55, -half - 0.9, high + 0.1), (0.0, -half - 0.9, high + 0.1), (1.55, -half - 0.9, high + 0.1)]
				if k:
					way = unit(vec(0, -1, 0.42))
					made.add([face(tube([vec(*at), vec(*at) + way * 0.6, vec(*at) + way * 1.35], [0.075, 0.068, 0.004], 4)) for at in ends], BLACK)
			# the gallows it is named for
			made.add(timber((0, -1.6, high + 0.3), (0, -1.55, high + 3.4), 0.28, 0.28, 540, 4, 0.04), WOOD)
			made.add(timber((0, 0.6, high + 0.3), (0, -1.5, high + 2.6), 0.2, 0.2, 541, 3, 0.03), WOOD)
			made.add(timber((0, -0.9, high + 3.2), (0, -4.7, high + 3.35), 0.24, 0.26, 542, 4, 0.04), WOOD)
			made.add(timber((0, -1.6, high + 2.1), (0, -2.7, high + 3.15), 0.16, 0.16, 543, 2, 0.02), WOOD)
			from war_dead import hanged, sway

			nodes = [hanged(made, 'hanged 1', (0, -3.3, high + 3.2), 0.8, 'poor', turn=20, seed=31), hanged(made, 'hanged 2', (0, -4.4, high + 3.24), 0.9, 'wind', turn=-35, seed=32)]
			sway(made, of=nodes)
			crow(made, (0, -2.6, high + 3.42), 100)
			for x, z in ((-0.9, 5.4), (0.9, 5.4), (0, 2.6)):
				made.add(hewn(0.26, 0.12, 1.1, 0.02).move(x, -half - 0.4, z), SLIT)
				for side in (-1, 1):
					made.add(hewn(0.17, 0.24, 1.35, 0.03).move(x + side * 0.24, -half - 0.42, z - 0.1), BLACK_STONE)
	if state:
		wide = 7.4 if state == 1 else 8.8
		made.add(heap(wide, wide * 0.92, 0.8 if state == 1 else 1.7, 545 + which + state, lumps=0.5).move(-0.6 if state == 1 else 0, -0.7, 0), BLACK_STONE(size=0.45, foot=0.2))
		rubble(made, 30 if state == 1 else 46, (-wide * 0.5, wide * 0.45), (-wide * 0.52, wide * 0.36), BLACK_STONE, (0.25, 0.95), 0.8 if state == 1 else 1.6, 4)
		for k in range(5 if state == 1 else 9):
			angle, long = r.uniform(0, math.pi), r.uniform(1.4, 3.2)
			x, y, z = r.uniform(-2, 1.8), r.uniform(-2.6, 1.2), r.uniform(0.6, 1.5)
			made.add(timber((x - math.cos(angle) * long / 2, y - math.sin(angle) * long / 2, z), (x + math.cos(angle) * long / 2, y + math.sin(angle) * long / 2, z + r.uniform(-0.2, 1.2)), 0.2, 0.2, 550 + k, 2, 0.03, jag=0.3, jag_start=0.2), BURNT)
		if state == 1:
			# floors inside, seen where the wall is open
			for z in (3.6, 6.4):
				made.add([beam((x, -1.7, z), (x, 1.9 - r.uniform(0, 1.5), z), 0.34, 0.08, jag=0.2, seed=int(x * 9 + z)) for x in np.arange(-1.6, 1.7, 0.38)], BOARDS)
		if which == 1 and state == 2:
			made.add(turned([(2.2, 0), (1.4, 1.5), (0.5, 3.2), (0.1, 3.9)], 14).rough(0.08, 0.6, 7).turn(98, 0, 38).move(1.2, -2.2, 1.5), BLACK_SLATE)
	weeds(made, spread(r, 7, 7.0, 7.0, hollow=0.85), ('grey_grass', 'dead_dock', 'grey_grass'), long=0.5)
	return made


def gallow_gate(name):
	"""9 m wide between its two half towers, 8 high: the way through is 3.4 wide. Whole, its leaves are nodes `left` and `right`: clip `open`"""
	state = which_step(name)
	made = Bleak(name, dense=0.75, reach=0.8, picture=1024)
	r = made.r
	high = 7.2
	for side in (-1, 1):
		x = side * 3.15
		profile = [(1.75 + 0.35 * max(0, 1 - z / 1.4), z) for z in np.linspace(0, high, 11)]
		if state == 0:
			gone = None
		elif state == 1:
			gone = (lambda u, v: v > 0.55 + 0.25 * math.sin(u * 6.28 + 1) + 0.05 * math.sin(u * 40)) if side > 0 else (lambda u, v: v > 0.93 + 0.06 * math.sin(u * 30))
		else:
			gone = lambda u, v, side=side: v > (0.24 if side > 0 else 0.42) + 0.14 * math.sin(u * 6.28 + side) + 0.05 * math.sin(u * 37)
		made.add(shell(profile, 18, gone, 0.5, 560 + side + state * 3).move(x, 0, 0), BLACK_WALL)
		if state == 0:
			made.add(turned([(1.7, high - 0.6), (2.12, high - 0.05), (2.14, high + 0.15), (0.1, high + 0.16)], 18).move(x, 0, 0), BLACK_STONE)
			for k in range(9):
				angle = TAU * k / 9 + 0.2
				made.add(hewn(0.62, 0.34, 0.95, 0.05).turn(0, 0, math.degrees(angle) + 90).move(x + math.cos(angle) * 1.95, math.sin(angle) * 1.95, high + 0.1), BLACK_WALL)
			made.add(hewn(0.24, 0.12, 1.0, 0.02).move(x, -1.78, 4.4), SLIT)
			for each in (-1, 1):
				made.add(hewn(0.16, 0.24, 1.25, 0.03).move(x + each * 0.22, -1.80, 4.3), BLACK_STONE)
	if state < 2:
		# the arch: wedges between the towers, the wall over it
		count = 11
		for k in range(count):
			if state == 1 and k in (6, 7):
				continue
			angle = math.pi * (k + 0.5) / count
			stone_ = hewn(0.62, 1.5, 0.56, 0.05).rough(0.02, 0.4, k).turn(0, 90 - math.degrees(angle), 0)
			made.add(stone_.move(math.cos(angle) * 1.95, 0, 3.3 + math.sin(angle) * 1.55), BLACK_STONE)
		over = (lambda s: 6.6 - 4.9) if state == 0 else (lambda s, t=broken_top(1.7, 0.8, 565): t(s) * (0.3 if 2.0 < s < 3.2 else 1))
		made.add(stub((-1.9, 0), (1.9, 0), 1.3, over, None, 566).move(0, 0, 4.9), BLACK_WALL)
		if state == 0:
			made.add(hewn(4.0, 1.7, 0.22, 0.05).move(0, 0, 6.5), BLACK_STONE)
			for x in (-1.2, 0, 1.2):
				made.add(hewn(0.62, 0.36, 0.95, 0.05).move(x, -0.72, 6.65), BLACK_WALL)
			# a noose over the way in, and the iron teeth of the grate
			made.add(tube([(0, -0.95, 6.5), (0, -1.5, 6.55)], 0.05, 5), BLACK)
			made.add([tube([(0, -1.45, 6.5), (0, -1.45, 5.55)], 0.03, 5), hoop(0.24, 0.035, (0, -1.45, 5.3), 5, 12, tilt=(90, 0, 0))], HEMP)
			made.add([tube([(x, -0.35, 4.9), (x, -0.35, 4.15 - 0.4 * (1 - abs(x) / 1.7)), (x, -0.35, 3.85 - 0.4 * (1 - abs(x) / 1.7))], [0.05, 0.05, 0.004], 4) for x in np.arange(-1.4, 1.5, 0.35)], BLACK)
	for side in (-1, 1):
		leaf = boards(1.68, 3.9, 5, 0.12, 570 + side, uneven=0.03)
		leaf += [beam((-0.78, -0.08, z), (0.78, -0.08, z), 0.07, 0.26, seed=int(z * 3)) for z in (0.6, 2.0, 3.3)]
		iron = [beam((-0.8, -0.13, z), (0.7, -0.13, z), 0.03, 0.12) for z in (0.6, 2.0, 3.3)] + [ball(0.05, 1).move(x, -0.14, z) for x in (-0.5, 0, 0.5) for z in (0.6, 2.0, 3.3)]
		if state == 0:
			node = made.node('left' if side < 0 else 'right', (side * 1.72, 0.15, 0))
			made.add([each.move(side * 0.86, 0.15, 0.03) for each in leaf], BOARDS(base='#4f4540', dark='#2a2527', pale='#75685e'), node=node)
			made.add([each.move(side * 0.86, 0.15, 0.03) for each in iron], BLACK, node=node)
		elif state == 1 and side < 0:
			made.add([each.turn(0, 0, 62).move(-1.45, 0.95, 0.03) for each in leaf], BURNT)
			made.add([each.turn(0, 0, 62).move(-1.45, 0.95, 0.03) for each in iron], RUST)
		else:
			made.add([each.turn(-86, 0, 18 * side).move(side * 0.7, 1.4 + side * 0.9, 0.12) for each in leaf], BURNT)
			made.add([each.turn(-86, 0, 18 * side).move(side * 0.7, 1.4 + side * 0.9, 0.12) for each in iron], RUST)
	if state == 0:
		made.clip('open', left=[(0, (0, 0, 0)), (1.2, (0, 0, -30)), (3.4, (0, 0, -100))], right=[(0, (0, 0, 0)), (1.2, (0, 0, 28)), (3.4, (0, 0, 98))])
	else:
		for x in (3.3, -3.6) if state == 1 else (3.2, -3.2):
			made.add(heap(4.4, 5.0, 0.8 if state == 1 else 1.3, 575 + int(x), lumps=0.5).move(x, -0.8, 0), BLACK_STONE(size=0.45, foot=0.2))
			rubble(made, 16 if state == 1 else 26, (x - 2.0, x + 2.0), (-3.0, 1.8), BLACK_STONE, (0.25, 0.85), 0.8 if state == 1 else 1.2, int(x * 3))
		if state == 2:
			rubble(made, 9, (-1.6, 1.6), (-1.8, 1.8), BLACK_STONE, (0.2, 0.5), 0.0, 9)
	weeds(made, [(r.uniform(-5, 5), r.choice((-2.4, 2.4)) + r.uniform(-0.3, 0.3)) for _ in range(8)], ('grey_grass', 'dead_dock'), long=0.5)
	return made


def gallow_hall(name):
	"""The long house inside, where forty beds stand: 13 by 7, walls 4.4, a steep roof of slate, small windows lit"""
	from farms import Home

	state = which_step(name)
	made = Bleak(name, dense=0.65, reach=0.9, picture=1024)
	home = Home(made, state, 12.6, 6.8, 4.4, 4.0, BLACK_WALL, BLACK_SLATE, 41, base=0.5, eaves=0.4, columns=20, rows=11, thick=0.08, sag=0.14, holes=([(0.6, 0.4, 0.22, 0.42), (0.15, 0.6, 0.10, 0.2)], [(0.35, 0.35, 0.22, 0.42)]))
	made.add(heap(15.0, 9.6, 0.10, 580), MIRE)
	home.foot()
	home.walls(0.2, 0.95, fallen=(0,))
	home.chimney(5.2, 0.0, 1.1, 0.7)
	home.chimney(-5.2, 0.0, 1.1, 0.7) if state < 2 else None
	home.opening(0, 0.0, 0.4, 1.7, 2.6, 'door')
	for x in (-4.6, -2.7, 2.7, 4.6):
		home.opening(0, x, 2.0, 0.65, 1.35, open_=True)
		home.opening(2, x, 2.0, 0.65, 1.35, open_=x > 0)
	home.opening(1, 0, 4.9, 0.8, 1.2)
	home.opening(3, 0, 4.9, 0.8, 1.2)
	home.rafters(13, 0.5)
	if state < 2:
		home.roof(0.3 if state == 0 else 1.0, 1)
		for x in (-3.8, 0, 3.8):
			made.add([hewn(0.6, 0.7, 2.6, 0.08).rough(0.03, 0.5, int(x)).move(x + 0.95 * s, -3.75, 0.0) for s in (-1, 1) if not (x == 0 and state)], BLACK_WALL)
	home.wreckage(18, 0.8, 24)
	if state == 2:
		for k in range(5):
			x = -4.6 + 2.2 * k
			made.add([each.turn(0, 0, made.r.uniform(-25, 25)).move(x, -0.8 + made.r.uniform(-0.5, 0.5), 0.85) for each in small_bed()], BURNT)
	home.yard(count=18)
	return made


def gallow_house(name):
	"""
	A house of the town under the fortress, its end to the street: `_1` black stone below and a floor of dark daub between timbers over it, `_2` narrower
	and higher, all of stone. `<name>_burning`, `<name>_ruin`
	"""
	from farms import Home

	state = 1 if name.endswith('_burning') else 2 if name.endswith('_ruin') else 0
	which = int(name.split('_')[2])
	made = Bleak(name, dense=0.8, reach=0.8, picture=1024)
	wide, deep, wall, rise = (6.8, 5.0, 4.5, 3.4) if which == 1 else (5.8, 4.6, 5.7, 3.7)
	skin = DARK_DAUB if which == 1 else BLACK_WALL
	home = Home(made, state, wide, deep, wall, rise, skin, BLACK_SLATE, 44 + which, base=0.35, eaves=0.4, columns=13, rows=10, thick=0.07, sag=0.12, gable='boards' if which == 2 else 'skin')
	made.add(heap(wide + 2.6, deep + 2.6, 0.10, 590 + which), MIRE)
	home.foot()
	home.walls(0.2, 0.9, fallen=(0,) if which == 1 else (3,))
	if which == 1:
		home.timbers(1.7)
		# the ground floor is of stone, a hand thicker than what stands on it
		corners = [(-wide / 2, -deep / 2), (wide / 2, -deep / 2), (wide / 2, deep / 2), (-wide / 2, deep / 2)]
		for k in range(4):
			top = (lambda s: 1.95) if state < 2 else broken_top(1.9, 0.6, 594 + k, 0.5)
			made.add(stub(corners[k], corners[(k + 1) % 4], 0.42, top, None, 598 + k, 0.02).move(0, 0, 0.3), BLACK_WALL)
	home.chimney(-wide / 2 + 0.8, 0.0, 1.0, 0.8)
	home.opening(0, 0.9, 0.3, 1.05, 1.75, 'door')
	home.opening(0, -1.4, 0.95, 0.65, 0.8, open_=True)
	for side in (0, 2):
		for x in (-1.6, 0.2, 1.9):
			home.opening(side, x, 2.85, 0.62, 0.95, open_=x > 0)
	for side in (1, 3):
		home.opening(side, 0.0, 2.9, 0.7, 0.95, open_=side == 1)
		home.opening(side, 0.0, wall + 0.75, 0.55, 0.75)
	if which == 2:
		home.opening(0, 0.2, 4.35, 0.55, 0.8, open_=True)
	home.rafters(8, 0.5)
	if state < 2:
		home.roof(0.25 if state == 0 else 0.9, 1)
	home.wreckage(12, 0.7, 16)
	home.yard(count=9)
	return made


def small_bed(long=1.35):
	return [beam((-0.3, y, 0.28), (0.3, y, 0.28), 0.07, 0.09) for y in (-long / 2, long / 2)] + [beam((x, -long / 2, 0.28), (x, long / 2, 0.28), 0.07, 0.09) for x in (-0.3, 0.3)] + [beam((x, y, 0), (x, y, 0.75 if y > 0 else 0.5), 0.07, 0.07) for x in (-0.3, 0.3) for y in (-long / 2, long / 2)] + [beam((-0.3, long / 2, 0.66), (0.3, long / 2, 0.66), 0.05, 0.14)]


def nursery_bed(name):
	"""A child's bed: 1 made, 2 left, its blanket on the floor; `nursery_beds`: four in a row, 6 m"""
	made = Bleak(name, dense=1.5, reach=0.2, picture=512)
	places = [(0, 0)] if name != 'nursery_beds' else [(-2.25 + 1.5 * k, 0) for k in range(4)]
	for k, (x, y) in enumerate(places):
		left = name.endswith('2') or k == 2
		made.add([each.move(x, y, 0) for each in small_bed()], BOARDS)
		made.add(hewn(0.56, 1.28, 0.12, 0.05).move(x, y, 0.30), Grim('grim_rags', base='#a49a86', dark='#6a6050', pale='#c8bea8', foot=0.0, blood=0.0, mould=0.0, streak=0.0))
		made.add(ball((0.2, 0.13, 0.07), 2, 0.1, k).move(x, y + 0.48, 0.48), Grim('grim_rags', base='#b0a690', dark='#7a705c', pale='#d0c6b0', foot=0.0, blood=0.0, mould=0.0, streak=0.0))
		tint = ('#6a5a62', '#586468', '#6d6250', '#5c5a66')[k]
		sheet_ = Paint('cloth', base=tint, wide=0.72, tall=0.95, torn=0.0, holes=0.0, dirt=0.6)
		if left:
			made.add(cloth(lambda u, v, x=x, y=y: (x + 0.15 + 0.6 * u, y - 0.5 + 0.5 * v, 0.5 * max(0, 1 - u * 1.6) + 0.04 + 0.03 * math.sin(u * 9 + v * 6)), 0.72, 0.95, 7, 5), sheet_)
		else:
			made.add(cloth(lambda u, v, x=x, y=y: (x + (u - 0.5) * 0.72, y - 0.66 + 0.98 * v, 0.46 - 0.6 * max(0, abs(u - 0.5) - 0.38) * 2 + 0.012 * math.sin(v * 9)), 0.72, 0.95, 8, 5), sheet_)
	return made


def gallow_chapel(name):
	"""Of black stone, 6.4 by 9, narrow and 11 high: a pointed door, windows of violet glass. A ruin keeps its front with the empty window"""
	from farms import Home

	state = which_step(name)
	made = Bleak(name, dense=0.7, reach=0.9, picture=1024)
	r = made.r
	# (`Home` lies along x, a chapel stands with its end to the front: turned)
	inner = Bleak(name, dense=0.7)
	home = Home(inner, state, 8.6, 5.6, 5.2, 4.6, BLACK_WALL, BLACK_SLATE, 43, base=0.5, eaves=0.3, columns=14, rows=11, thick=0.08, sag=0.06, holes=([(0.65, 0.4, 0.28, 0.42)], [(0.4, 0.3, 0.25, 0.42), (0.85, 0.7, 0.12, 0.2)]))
	home.foot()
	home.walls(0.3, 1.0, fallen=(2,))
	for x in (-2.6, 0, 2.6):
		for side, way in ((0, -1), (2, 1)):
			tall = 4.2 if state < 2 else r.uniform(1.6, 3.6)
			inner.add(flat([(-0.32, 0), (0.32, 0), (0.24, tall), (-0.24, tall)], 0.9, 0.05).move(x + 1.3, way * 3.15, 0), BLACK_WALL)
			if state < 2 or r.random() < 0.4:
				pane = flat([(-0.32, 0), (0.32, 0), (0.32, 1.7), (0, 2.25), (-0.32, 1.7)], 0.08).move(x, way * 2.86, 1.8)
				inner.add(pane, STAINED if state == 0 else DARK)
				inner.add([tube([(x + a, way * 2.95, 1.75), (x + a, way * 2.95, 3.5), (x, way * 2.95, 4.15)], 0.09, 5) for a in (-0.38, 0.38)], BLACK_STONE)
	home.rafters(9, 0.4)
	if state < 2:
		home.roof(0.2 if state == 0 else 0.8, 0)
	home.wreckage(12, 0.6, 18)
	for part in inner.parts:
		made.parts.append({**part, 'shape': part['shape'].turn(0, 0, -90)})
	# its front: higher than the roof, a pointed door in it, a round window over that, a bell
	front = -4.5
	half, top = 3.15, 11.0 if state < 2 else 8.6
	outline = [(-half, 0), (-0.95, 0), (-0.95, 2.4), (-0.55, 3.15), (0, 3.6), (0.55, 3.15), (0.95, 2.4), (0.95, 0), (half, 0), (half, 5.6), (1.5, 8.0), (0.62, 8.9), (0.62, top), (0, top + 0.8), (-0.62, top), (-0.62, 8.9), (-1.5, 8.0), (-half, 5.6)]
	if state == 2:
		outline = [(-half, 0), (-0.95, 0), (-0.95, 2.4), (-0.55, 3.15), (0, 3.6), (0.55, 3.15), (0.95, 2.4), (0.95, 0), (half, 0), (half - 0.1, 2.3), (half - 0.55, 2.7), (half - 0.6, 3.9), (1.6, 4.4), (1.5, 6.2), (0.9, 6.5), (0.75, 7.7), (0.1, 7.9), (-0.4, 8.6), (-0.9, 8.1), (-1.5, 8.0), (-half, 5.6)]
	made.add(facade(outline, 0.75).move(0, front, 0), BLACK_WALL)
	made.add([hewn(0.85, 0.95, 6.4 if state < 2 or side < 0 else 2.6, 0.08).rough(0.03, 0.6, side).move(side * half, front, 0) for side in (-1, 1)], BLACK_WALL)
	for side in (-1, 1):
		if state < 2 or side < 0:
			made.add(turned([(0.55, 0), (0.42, 0.25), (0.1, 1.7), (0.01, 2.1)], 6).move(side * half, front, 6.35), BLACK_STONE)
	arch = [(-1.08, 0), (-1.08, 2.4), (-0.66, 3.28), (0, 3.78), (0.66, 3.28), (1.08, 2.4), (1.08, 0)]
	made.add(tube([(x, front - 0.42, z) for x, z in arch], 0.15, 6), BLACK_STONE)
	made.add(hoop(0.92, 0.14, (0, front - 0.42, 5.7), 6, 18, tilt=(90, 0, 0)), BLACK_STONE)
	made.add(tube([(0, front - 0.36, 5.7), (0, front - 0.40, 5.7)], 0.85, 18), STAINED if state == 0 else DARK)
	if state < 2:
		made.add([beam((0, front - 0.45, 5.7), (math.cos(a) * 0.9, front - 0.45, 5.7 + math.sin(a) * 0.9), 0.07, 0.07) for a in np.linspace(0, TAU, 9)[:-1]], BLACK_STONE)
		made.add(flat([(-0.88, 0), (0.88, 0), (0.88, 2.4), (0.5, 3.05), (0, 3.45), (-0.5, 3.05), (-0.88, 2.4)], 0.1).move(0, front - 0.1, 0.05), BOARDS(base='#4f4540', dark='#2a2527', pale='#75685e') if state == 0 else DARK)
		made.add([beam((-0.85, front - 0.18, z), (0.85, front - 0.18, z), 0.05, 0.12) for z in (0.7, 1.9)], BLACK)
		if state == 0:
			made.add(turned([(0.36, 0), (0.30, 0.10), (0.22, 0.42), (0.08, 0.55), (0.0, 0.56)], 12).move(0, front, 9.55), Paint('brass', base='#7a6a4c', dark='#3f382c', pale='#a5946c'))
	for k, (wide, y, z) in enumerate(((2.8, front - 0.95, 0.30), (3.3, front - 1.35, 0.15))):
		made.add(hewn(wide, 0.6, z, 0.04).rough(0.02, 0.4, k).move(0, y, 0), BLACK_STONE)
	for k, (x, y) in enumerate(((-1.35, front - 0.75), (-1.2, front - 1.0), (1.3, front - 0.8), (1.45, front - 1.05), (1.15, front - 1.1))):
		candle(made, (x, y, 0.30), 0.12 + 0.05 * (k % 3), state == 0 and k % 2 == 0)
	if state:
		rubble(made, 16 if state == 1 else 30, (-3.6, 3.6), (-6.8, -4.9), BLACK_STONE, (0.2, 0.75), 0.2, 5)
	weeds(made, [(r.choice((-3.4, 3.4)) + r.uniform(-0.2, 0.2), r.uniform(-4, 4)) for _ in range(9)], ('grey_grass', 'dead_dock'), long=0.5)
	return made


def facade(outline, thick):
	"""A wall from its outline (x, z), hollow where the outline goes in: its courses go on over it all"""
	from mathutils import Vector
	from mathutils.geometry import tessellate_polygon

	triangles = tessellate_polygon([[Vector((x, z, 0)) for x, z in outline]])
	points, lies, faces = [], [], []
	area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(outline, outline[1:] + outline[:1]))
	for face, y in ((0, -thick / 2), (1, thick / 2)):
		first = len(points)
		points += [(x, y, z) for x, z in outline]
		lies += [(x + face * 30, z, 0) for x, z in outline]
		for a, b, c in triangles:
			ax, az = outline[a]
			bx, bz = outline[b]
			cx, cz = outline[c]
			turn = (bx - ax) * (cz - az) - (bz - az) * (cx - ax)
			order = (a, b, c) if (turn > 0) == (face == 0) else (a, c, b)
			faces.append(tuple(first + k for k in order))
	run = 0.0
	for (ax, az), (bx, bz) in zip(outline, outline[1:] + outline[:1]):
		long = math.hypot(bx - ax, bz - az)
		first = len(points)
		points += [(ax, -thick / 2, az), (bx, -thick / 2, bz), (bx, thick / 2, bz), (ax, thick / 2, az)]
		lies += [(60, run, 0), (60, run + long, 0), (60 + thick, run + long, 0), (60 + thick, run, 0)]
		faces.append((first, first + 3, first + 2, first + 1) if area > 0 else (first, first + 1, first + 2, first + 3))
		run += long
	return Shape(points, faces, lies, sharp=30)


def bone_stand(name):
	"""The stand in the chapel: velvet with a hollow worn into it by a bone, candles wet and out. `bone_stand` empty; `bone_stand_lit`"""
	made = Bleak(name, dense=1.8, reach=0.25, picture=512)
	made.add(melded([hewn(1.0, 0.8, 0.22, 0.06), hewn(0.62, 0.46, 0.95, 0.06).move(0, 0, 0.18), hewn(1.0, 0.72, 0.16, 0.05).move(0, 0, 1.08)], 0.035, 420, 1), BLACK_STONE(size=0.4))
	made.add(melded([ball((0.46, 0.28, 0.10), 3).move(0, 0, 1.27)], 0.03, 260, 2), Paint('cloth', base='#5f2634', wide=1.0, tall=1.0, torn=0.0, holes=0.0, dirt=0.3))
	made.add(ball((0.33, 0.07, 0.03), 2).turn(0, 0, 12).move(0, 0, 1.355), Paint('plain', base='#2f1620', dark='#25121a', pale='#3f1d29', size=0.2))
	made.add(cloth(lambda u, v: ((u - 0.5) * 0.7, -0.37 - 0.02 * math.sin(u * 16), 1.24 - 0.62 * v), 0.7, 0.62, 8, 4), VELVET(wide=0.7, tall=0.62))
	for k, (x, y) in enumerate(((-0.42, -0.25), (-0.44, 0.18), (0.42, -0.24), (0.43, 0.2))):
		candle(made, (x, y, 1.23), 0.07 + 0.04 * k, name.endswith('lit'))
	return made


THINGS = {
	**{f'gallow_wall{each}': gallow_wall for each in STEPS}, **{f'gallow_tower_1{each}': gallow_tower for each in STEPS}, **{f'gallow_tower_2{each}': gallow_tower for each in STEPS},
	**{f'gallow_gate{each}': gallow_gate for each in STEPS}, **{f'gallow_hall{each}': gallow_hall for each in STEPS},
	**{f'gallow_house_{k}{each}': gallow_house for k in (1, 2) for each in ('', '_burning', '_ruin')},
	**{f'gallow_chapel{each}': gallow_chapel for each in STEPS}, 'nursery_bed_1': nursery_bed, 'nursery_beds': nursery_bed,
	'bone_stand': bone_stand, 'bone_stand_lit': bone_stand,
}
