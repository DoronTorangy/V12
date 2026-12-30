"""
Inside the Cold Mountain (chapter 6), open above for the play camera: walls of great brick held by iron, warm for eleven days, and what is left as they
come down behind the children. `<name>` whole, `_broken`, `_ruin`. Walls join along x every 6 m. And the camp of the dead at the mountain's foot.
"""
import math

import numpy as np

from farms import DARK, FIRE
from gallowmere import facade, small_bed
from ruin_stuffs import _grim
from ruin_stuffs import *
from ruin_stuffs import ASHES, BLACK, BOARDS, BURNT, COALS, HEMP, LEATHER, MIRE, OLD_BONE, RAGS, RUST, WOOD
from shapes import TAU, Shape, ball, beam, box, cloth, curve, flat, hewn, hoop, joined, melded, rock, rope, tube, turned, unit, vec
from parts import barrel, chain, crate
from paints import KINDS, Paint, clay
from war import bone

KINDS['grim_clay'] = _grim(clay)
STEPS = ('', '_broken', '_ruin')
OXBRICK = Grim('grim_brick', base='#8f5442', dark='#5b352f', pale='#b67c5e', wide=0.62, high=0.24, mortar='#4a3c38', mould=0.0, drain=0.25, foot=0.3, streak=0.4)
CREAM_BRICK = Grim('grim_brick', base='#b3a184', dark='#7a6956', pale='#d6c7a8', wide=0.5, high=0.22, mortar='#574a42', mould=0.0, drain=0.2, foot=0.3, streak=0.4)
TILES = Grim('grim_masonry', base='#8a7365', dark='#584841', pale='#ad9584', wide=0.8, high=0.8, gap=0.02, mortar='#3f3533', mould=0.0, streak=0.0, foot=0.0, drain=0.25)
POT = Grim('grim_clay', base='#a5644a', dark='#66382d', pale='#cd8f6c', drain=0.2, mould=0.0, foot=0.2, streak=0.3)
BLUE_POT = Grim('grim_clay', base='#4f6d74', dark='#2f444c', pale='#7f9b9b', drain=0.2, mould=0.0, foot=0.2, streak=0.3)
HEAT = Paint('ember')
DAY = Paint('lamp', light='#dfe9ee', edge='#93a9b8')
GOLDEN = Paint('lamp', light='#f0a53e', edge='#9a4a16')
RING_GOLD = Paint('lamp', light='#ffd27a', edge='#a8691c')
ICE = Grim('grim_stone', base='#a9b4bd', dark='#6d7985', pale='#dfe6ea', size=0.6, mould=0.0, foot=0.0, streak=0.0, drain=0.1)


def which_step(name):
	return 1 if name.endswith('_broken') else 2 if name.endswith('_ruin') else 0


def pointed(half, spring, top, steps=7):
	"""An opening's edge from its left foot to its right: straight, then a pointed arch"""
	left = [(-half, 0.0), (-half, spring)]
	for k in range(1, steps):
		t = k / steps
		left.append((-half * math.cos(t * 1.57) ** 0.85, spring + (top - spring) * math.sin(t * 1.57) ** 1.15))
	return [*left, (0.0, top), *[(-x, z) for x, z in reversed(left)]]


def wall_with_window(wide, high, half, sill, spring, top, thick):
	"""A wall in two halves round a window, so that its outline needs no hole"""
	opening = [(x, sill + z) for x, z in pointed(half, spring, top)]
	middle = len(opening) // 2
	left = [(-wide / 2, 0), (0, 0), (0, sill), *opening[: middle + 1], (0, high), (-wide / 2, high)]
	right = [(0, 0), (wide / 2, 0), (wide / 2, high), (0, high), *opening[middle:], (0, sill)]
	return [facade(left, thick), facade(right, thick)]


def cold_wall(name):
	"""Six metres of a hall's wall, 7 high: iron straps, a stone foot, a rail of tiles"""
	state = which_step(name)
	made = Bleak(name, dense=0.8, reach=0.7, picture=1024)
	r = made.r
	high = 7.0
	if state == 0:
		made.add(stub((-3, 0), (3, 0), 0.8, lambda s: high, 6, 801, 0.015), OXBRICK)
		made.add(hewn(6, 1.15, 0.3, 0.05).move(0, 0, high - 0.05), CREAM_BRICK)
	elif state == 1:
		bite = broken_top(high, high * 0.62, 802, 0.5)
		made.add(stub((-3, 0), (3, 0), 0.8, lambda s: min(high, bite(s) * (0.55 + 0.16 * abs(s - 3.4))), None, 803), OXBRICK)
	else:
		bite = broken_top(1.9, 0.4, 804, 0.5)
		made.add(stub((-3, 0), (3, 0), 0.8, lambda s: bite(s) + 1.6 * max(0, 1 - s / 1.1), None, 805), OXBRICK)
	made.add(hewn(6, 1.1, 0.6, 0.07).rough(0.02, 0.5, 3), CREAM_BRICK)
	for x in (-1.95, 1.95):
		tall = high if state == 0 else (5.0 if x < 0 else 3.4) if state == 1 else (2.2 if x < 0 else 0)
		if tall:
			made.add(tube(curve([(x, -0.5, 0.55), (x, -0.49, tall * 0.5), (x + (0.0 if state == 0 else 0.25), -0.5 - (0.0 if state == 0 else 0.35), tall)], 3), 0.11, 6, flat=0.45), BLACK)
			made.add([ball(0.10, 1).move(x, -0.56, z) for z in np.arange(1.0, tall - 0.3, 1.1)], BLACK)
	if state < 2:
		# a blind arch between two piers, a clay pipe of the furnace that warms the wall
		half = 1.62
		arch = [(-half, 0.6), (-half, 3.4), *[(-half * math.cos(a), 3.4 + 1.9 * math.sin(a) ** 0.9) for a in np.linspace(0.25, math.pi - 0.25, 9)], (half, 3.4), (half, 0.6)]
		if state == 1:
			arch = arch[:7]
		made.add(tube([(x, -0.5, z) for x, z in arch], 0.20, 7, jag=0.3 if state else 0), CREAM_BRICK)
		for side in (-1, 1):
			tall = high - 0.1 if state == 0 else 4.4 if side < 0 else 2.9
			made.add(stub((side * 2.64 - 0.36, -0.42), (side * 2.64 + 0.36, -0.42), 0.62, lambda s, tall=tall: tall, 2, 807 + side, 0.01), OXBRICK)
			if state == 0:
				made.add([hewn(0.95, 0.86, 0.26, 0.05).move(side * 2.64, -0.46, z) for z in (0.55, 5.9)], CREAM_BRICK)
		if state == 0:
			pipe = curve([(-1.35, -0.72, 0.4), (-1.35, -0.72, 2.6), (-1.1, -0.72, 3.3), (0.0, -0.72, 3.55), (1.0, -0.72, 3.8), (1.25, -0.72, 4.6), (1.25, -0.72, 7.0)], 4)
			made.add(tube(pipe, 0.19, 9), POT)
			made.add([turned([(0.19, -0.1), (0.26, -0.09), (0.26, 0.09), (0.19, 0.1)], 10).move(-1.35, -0.72, z) for z in (0.9, 2.2)] + [turned([(0.19, -0.1), (0.26, -0.09), (0.26, 0.09), (0.19, 0.1)], 10).move(1.25, -0.72, z) for z in (4.9, 6.2)], BLACK)
		for k in range(11):
			x = -2.7 + 5.4 * k / 10
			if abs(abs(x) - 2.64) < 0.5:
				continue
			if state == 1 and 5 < k < 9:
				continue
			made.add(hewn(0.46, 0.1, 0.46, 0.02).turn(0, 45, 0).move(x, -0.43, 1.75), BLUE_POT if k % 2 else POT)
	if state:
		many = 26 if state == 1 else 40
		made.add(heap(5.6, 3.6, 0.7 if state == 1 else 1.1, 806 + state, lumps=0.5).move(0.4 if state == 1 else 0, -0.7, 0), OXBRICK(foot=0.2))
		rubble(made, many, (-2.7, 2.9), (-2.6, 1.2), OXBRICK(foot=0.2), (0.2, 0.75), 0.7 if state == 1 else 0.95, 1, 0.7)
		made.add(tube(curve([(0.5, -1.9, 0.3), (1.4, -1.2, 0.9), (2.4, -1.3, 0.5)], 3), 0.10, 6, flat=0.45), BLACK)
	return made


def cold_window(name):
	"""The high windows, the first to fall: 6 along x, 10 high, daylight through old glass in iron. `_lit`: by night, every furnace behind it burning"""
	state = which_step(name)
	made = Bleak(name, dense=0.7, reach=0.8, picture=1024)
	r = made.r
	high = 10.0
	half, sill, spring, top = 1.55, 2.6, 3.6, 5.9
	if state < 2:
		walls = wall_with_window(6, high if state == 0 else high - 1.2, half, sill, spring, top if state == 0 else top - 0.2, 0.85)
		made.add(walls, OXBRICK)
	else:
		bite = broken_top(3.2, 1.2, 811, 0.5)
		made.add(stub((-3, 0), (3, 0), 0.85, lambda s: min(bite(s) + 4.2 * max(0, 1 - s / 1.5) + 2.0 * max(0, 1 - (6 - s) / 1.2), 2.6 if 1.5 < s < 4.5 else 9), None, 812), OXBRICK)
	made.add(hewn(6, 1.15, 0.6, 0.07).rough(0.02, 0.5, 3), CREAM_BRICK)
	edge = [(x, z + sill) for x, z in pointed(half + 0.05, spring, top)]
	if state < 2:
		made.add(tube([(x, -0.44, z) for x, z in edge], 0.19, 7), CREAM_BRICK)
		made.add(hewn(half * 2 + 0.9, 1.3, 0.28, 0.05).move(0, 0, sill - 0.24), CREAM_BRICK)
		for x in (-0.78, 0, 0.78):
			tall = float(np.interp(abs(x), [0, 0.6, 1.2, half], [top, top * 0.86, top * 0.70, spring]))
			if state == 1 and x == 0:
				tall *= 0.4
			made.add(tube([(x, 0, sill), (x + (0.2 if state and x > 0 else 0), 0, sill + tall)], 0.05, 5), BLACK)
		for z in (1.1, 2.2, 3.3, 4.3):
			if state == 0 or z < 2.5:
				made.add(tube([(-half * (1 if z < 3.7 else 0.72), 0, sill + z), (half * (1 if z < 3.7 else 0.72), 0, sill + z)], 0.04, 5), BLACK)
		if state == 0:
			pane = flat([(x * 0.98, z) for x, z in edge], 0.05)
			made.add(pane, GOLDEN if name.endswith('_lit') else DAY)
		made.add(hewn(6, 1.2, 0.35, 0.05).move(0, 0, high), CREAM_BRICK) if state == 0 else None
	for x in (-2.6, 2.6):
		tall = 9.4 if state < 2 else 2.6
		made.add(hewn(0.7, 1.25, tall, 0.09).rough(0.02, 0.6, int(x)).move(x, -0.2, 0), CREAM_BRICK)
	if state:
		made.add(heap(5.8, 4.2, 0.6 if state == 1 else 1.2, 815 + state, lumps=0.5).move(0, -0.9, 0), OXBRICK(foot=0.2))
		rubble(made, 16 if state == 1 else 40, (-2.8, 2.8), (-3.2, 1.4), OXBRICK(foot=0.2), (0.2, 0.85), 0.6 if state == 1 else 1.1, 1, 0.7)
		shards = []
		for k in range(26):
			x, y = r.uniform(-2.4, 2.4), r.uniform(-3.4, -0.6)
			shards.append(flat([(0, 0), (r.uniform(0.2, 0.42), r.uniform(-0.05, 0.1)), (r.uniform(0.05, 0.3), r.uniform(0.25, 0.5))], 0.02).turn(r.uniform(50, 100), r.uniform(-30, 30), r.uniform(0, 360)).move(x, y, 0.35 + 0.4 * max(0, 1 - abs(x) / 2.5)))
		made.add(shards, ICE)
	return made


def cold_column(name):
	"""What holds a hall up, 8 high, brick bound with iron, a clay face with horns on each side of its head"""
	state = which_step(name)
	made = Bleak(name, dense=0.95, reach=0.6, picture=512 if state == 2 else 1024)
	r = made.r
	made.add(melded([hewn(2.0, 2.0, 0.55, 0.1), hewn(1.6, 1.6, 0.35, 0.08).move(0, 0, 0.5)], 0.07, 380, 1), CREAM_BRICK)
	tall = (6.4, 6.4, 1.9)[state]
	gone = None if state == 0 else (lambda u, v: (abs(u - 0.4) / 0.22) ** 2 + ((v - 0.58) / 0.16) ** 2 < 1) if state == 1 else (lambda u, v: v > 0.55 + 0.3 * math.sin(u * 6.3) + 0.06 * math.sin(u * 41))
	made.add(shell([(0.68, 0.8 + tall * k / 10) for k in range(11)], 16, gone, 0.3, 820 + state), OXBRICK)
	for z in (1.6, 3.6, 5.6):
		if z < tall:
			made.add(hoop(0.71, 0.09, (0, 0, z), 5, 16, flat=1.0), BLACK)
	if state < 2:
		made.add(turned([(0.68, 7.0), (0.95, 7.35), (1.2, 7.75), (1.25, 8.1), (0.2, 8.15)], 14), CREAM_BRICK)
		for k in range(4):
			if state == 1 and k == 1:
				continue
			angle = -math.pi / 2 + k * TAU / 4
			face = melded([ball((0.36, 0.22, 0.42), 2), ball((0.10, 0.14, 0.13), 1).move(0, -0.2, -0.04), ball((0.2, 0.14, 0.1), 1).move(0, -0.12, -0.26), ball((0.13, 0.12, 0.07), 1).move(-0.15, -0.16, 0.12), ball((0.13, 0.12, 0.07), 1).move(0.15, -0.16, 0.12)], 0.035, 420, 2)
			horns = [tube(curve([(side * 0.25, 0, 0.28), (side * 0.5, -0.05, 0.42), (side * 0.52, -0.16, 0.68)], 3), [0.10, 0.09, 0.075, 0.06, 0.045, 0.025, 0.006], 7) for side in (-1, 1)]
			for part in (face, *horns):
				made.add(part.turn(0, 0, 90 * k).move(math.cos(angle) * 0.95, math.sin(angle) * 0.95, 6.85), POT)
	if state:
		rubble(made, 16 if state == 1 else 26, (-1.8, 1.8), (-1.8, 1.8), OXBRICK(foot=0.2), (0.18, 0.6), 0.2 if state == 1 else 0.6, 1, 0.7)
	if state == 2:
		lying = shell([(0.68, 0.45 * k) for k in range(8)], 14, lambda u, v: v > 0.85 + 0.2 * math.sin(u * 6.3), 0.3, 825)
		made.add(lying.turn(88, 0, 34).move(0.9, -0.8, 0.62), OXBRICK)
		made.add(turned([(0.68, 0), (0.95, 0.35), (1.2, 0.75), (1.25, 1.1), (0.2, 1.15)], 14).turn(104, 0, 34).move(2.9, -3.6, 0.95), CREAM_BRICK)
	return made


def great_furnace(name):
	"""
	The great furnace, 9 wide and 9.5 high: a mouth with iron teeth and doors, a brow with horns over it, pipes to the mountain. Alight; `_out`: Oma has put
	it out; `_ruin`. Point `fire`
	"""
	state = 2 if name.endswith('_ruin') else 1 if name.endswith('_out') else 0
	made = Bleak(name, dense=0.6, reach=1.0, picture=2048 if state < 2 else 1024)
	r = made.r
	if state < 2:
		dome = [(4.3, 0), (4.35, 1.2), (4.2, 2.8), (3.7, 4.4), (2.9, 5.8), (1.9, 6.8), (1.45, 7.4), (1.35, 9.3)]
		# (its front is cut open for the mouth: u = 0.75 is the front)
		mouth = lambda u, v: (abs(u - 0.75) / 0.085) ** 2 + (max(0, v - 0.05) / 0.36) ** 2.4 < 1
		made.add(shell(dome, 30, mouth, 0.7, 830), OXBRICK(foot=0.2))
	else:
		dome = [(4.3, 0), (4.35, 1.2), (4.2, 2.8), (3.7, 4.4)]
		made.add(shell(dome, 28, lambda u, v: v > 0.55 + 0.4 * math.sin(u * 6.28 + 1.2) + 0.05 * math.sin(u * 40) or (abs(u - 0.75) / 0.09) ** 2 + (max(0, v - 0.05) / 0.8) ** 2 < 1, 0.7, 831), OXBRICK(foot=0.2, char=0.4, char_from=0))
	made.add(turned([(4.9, 0), (4.85, 0.5), (4.6, 0.62), (4.2, 0.65)], 28, seam=True), CREAM_BRICK)
	for z, size in ((1.9, 4.42), (3.6, 4.08), (5.2, 3.38)):
		if state < 2:
			ring = [(math.cos(a) * size, math.sin(a) * size, z) for a in np.linspace(-math.pi / 2 + 0.62, 1.5 * math.pi - 0.62, 26)]
			made.add(tube(ring, 0.12, 6, flat=0.6), BLACK)
			made.add([ball(0.13, 1).move(*(vec(*at) * (1.02, 1.02, 1))) for at in ring[::3]], BLACK)
	made.add(tube(curve([(-1.95, -4.25, 0.5), (-1.95, -4.2, 2.0), (-1.3, -4.1, 3.1), (0, -4.0, 3.5), (1.3, -4.1, 3.1), (1.95, -4.2, 2.0), (1.95, -4.25, 0.5)], 3), 0.42, 9), CREAM_BRICK if state < 2 else CREAM_BRICK(char=0.4, char_from=0)) if state < 2 else None
	# the fire in it, or its ash; iron teeth
	made.add(heap(6.0, 5.0, 1.1, 833, lumps=0.6).move(0, -1.6, 0.3), HEAT if state == 0 else ASHES)
	made.add(flat([(-1.8, 0.3), (1.8, 0.3), (1.7, 2.3), (0.9, 3.3), (-0.9, 3.3), (-1.7, 2.3)], 0.1).move(0, -2.6, 0), Paint('lava', size=1.2, base='#7c2f18', dark='#4a1a12', pale='#b5521f', low='#f0651a', high='#ffd980') if state == 0 else DARK) if state < 2 else None
	if state < 2:
		for k in range(7):
			x = -1.5 + 0.5 * k
			made.add(tube([(x, -4.35, 3.25 - 0.12 * (k - 3) ** 2), (x, -4.45, 2.6 - 0.10 * (k - 3) ** 2), (x, -4.4, 2.2 - 0.10 * (k - 3) ** 2)], [0.14, 0.11, 0.01], 6), BLACK)
			made.add(tube([(x, -4.55, 0.35), (x, -4.65, 0.85), (x, -4.6, 1.15)], [0.13, 0.10, 0.01], 6), BLACK)
		# a brow, two hollow eyes with fire behind them, horns
		for side in (-1, 1):
			made.add(melded([ball((0.95, 0.5, 0.36), 2).turn(0, -18 * side, 0).move(side * 1.35, -3.45, 5.15), ball((0.5, 0.45, 0.3), 2).turn(0, 20 * side, 0).move(side * 0.5, -3.65, 4.7)], 0.08, 260, 2), CREAM_BRICK)
			made.add(ball((0.52, 0.2, 0.3), 2).turn(0, -14 * side, 0).move(side * 1.25, -3.62, 4.62), HEAT if state == 0 else DARK)
			horn = tube(curve([(side * 2.2, -2.3, 5.6), (side * 3.8, -2.7, 6.3), (side * 4.4, -3.1, 7.7), (side * 3.7, -3.4, 8.9)], 4), [0.62, 0.6, 0.55, 0.5, 0.46, 0.42, 0.37, 0.32, 0.26, 0.19, 0.12, 0.06, 0.012], 11, ridges=0.05)
			made.add(horn, POT)
		for k, (a, z) in enumerate(((0.5, 5.4), (2.6, 5.4), (1.57, 6.2))):
			start = vec(math.cos(a) * 3.0, math.sin(a) * 3.0, z)
			made.add(tube(curve([start, start * (1.5, 1.5, 1) + vec(0, 0, 0.7), start * (1.55, 1.55, 1) + vec(0, 0, 3.6)], 3), 0.42, 10), POT)
			made.add([hoop(0.45, 0.07, tuple(start * (1.55, 1.55, 1) + vec(0, 0, up)), 5, 12) for up in (1.6, 3.4)], BLACK)
		for z in (7.6, 9.2):
			made.add(turned([(1.35, z), (1.62, z + 0.08), (1.62, z + 0.3), (1.3, z + 0.36)], 18), CREAM_BRICK)
	for side in (-1, 1):
		leaf = [flat([(0, 0), (1.75, 0), (1.75, 2.3), (1.1, 3.0), (0, 3.2)], 0.14, 0.02)]
		straps = [beam((0.05, -0.1, z), (1.7, -0.1, z), 0.05, 0.16) for z in (0.5, 1.5, 2.4)] + [ball(0.07, 1).move(x, -0.12, z) for x in (0.3, 0.9, 1.5) for z in (0.5, 1.5, 2.4)]
		place = (lambda s, side=side: s.turn(0, 0, -62 if side > 0 else 242).move(side * 2.35, -4.55, 0.35)) if state < 2 else (lambda s, side=side: s.turn(-84, 0, 30 * side).move(side * 1.8 - 0.8, -5.6, 0.35))
		made.add([place(each) for each in leaf], RUST)
		made.add([place(each) for each in straps], BLACK)
	made.point('fire', (0, -3.2, 1.6))
	if state == 2:
		made.add(heap(9.0, 8.0, 1.6, 835, lumps=0.6), OXBRICK(foot=0.2, char=0.3, char_from=0))
		rubble(made, 70, (-4.8, 4.8), (-5.6, 4.4), OXBRICK(foot=0.2), (0.25, 1.05), 1.5, 1, 0.7)
		made.add(tube(curve([(-2.6, -4.6, 0.5), (-1.2, -5.0, 1.3), (-0.4, -5.6, 1.4), (0.2, -5.9, 0.7)], 4), [0.62, 0.6, 0.55, 0.5, 0.46, 0.42, 0.37, 0.32, 0.26, 0.19, 0.12, 0.06, 0.012], 11, ridges=0.05), POT)
	return made


def mould_table(name):
	"""Fusewick's workshop: a table of moulds, a horse of clay without a head; `mould_rack` shelves with them, `_ruin` both fallen"""
	made = Bleak(name, dense=1.2, reach=0.4, picture=1024 if name.startswith('mould_rack') else 512)
	r = made.r
	ruined = name.endswith('_ruin')

	def pot(at, size, kind):
		profile = ([(0.10, 0), (0.17, 0.08), (0.18, 0.2), (0.10, 0.32), (0.12, 0.38)], [(0.13, 0), (0.15, 0.22), (0.13, 0.26)], [(0.06, 0), (0.16, 0.12), (0.17, 0.16)])[kind]
		made.add(turned([(a * size, b * size) for a, b in profile], 9).move(*at), r.choice((POT, POT, BLUE_POT)))

	if name.startswith('mould_table'):
		made.add([beam((-1.3, -0.45 + 0.3 * k, 0.88), (1.3, -0.45 + 0.3 * k, 0.88), 0.29, 0.09, seed=k) for k in range(4)], BOARDS)
		made.add([timber((x, y, 0), (x, y, 0.85), 0.13, 0.13, int(x * 9 + y * 5), 2) for x in (-1.15, 1.15) for y in (-0.4, 0.4)] + [timber((-1.15, 0, 0.3), (1.15, 0, 0.3), 0.1, 0.12, 5)], WOOD)
		for k in range(4):
			made.add(hewn(0.42, 0.3, 0.2, 0.03).move(-1.0 + 0.5 * k, 0.2, 0.93), CREAM_BRICK(wide=5, high=5))
			made.add(ball((0.14, 0.09, 0.05), 1).move(-1.0 + 0.5 * k, 0.2, 1.12), DARK)
		horse = melded([ball((0.2, 0.09, 0.1), 2).move(0, 0, 0.26), tube([(-0.14, 0, 0.3), (-0.22, 0, 0.42)], [0.06, 0.045], 6), *[tube([(x, y, 0.22), (x * 1.1, y, 0)], [0.04, 0.03], 5) for x in (-0.13, 0.13) for y in (-0.05, 0.05)]], 0.02, 300, 1)
		made.add(horse.move(0.75, -0.25, 0.93), POT)
		pot((-0.2, -0.25, 0.93), 0.8, 0)
		pot((0.2, -0.3, 0.93), 0.7, 2)
	else:
		tilt = (lambda s: s) if not ruined else (lambda s: s.turn(66, 0, 8).move(0, -0.4, 0.42))
		made.add([tilt(timber((x, y, 0), (x, y, 2.6), 0.12, 0.12, int(x * 7 + y * 3), 3)) for x in (-1.6, 0, 1.6) for y in (-0.28, 0.28)], WOOD)
		for z in (0.35, 1.0, 1.65, 2.3):
			made.add([tilt(beam((-1.7, y, z), (1.7, y, z), 0.27, 0.05, seed=int(z * 9))) for y in (-0.15, 0.14)], BOARDS)
			if not ruined:
				for k in range(7):
					if r.random() < 0.85:
						pot((-1.45 + 0.48 * k, r.uniform(-0.08, 0.08), z + 0.03), r.uniform(0.9, 1.25), r.randrange(3))
		if ruined:
			for k in range(12):
				pot((r.uniform(-1.8, 1.8), r.uniform(-2.4, -1.4), 0), r.uniform(0.8, 1.2), r.randrange(3))
			rubble(made, 40, (-1.9, 1.9), (-2.8, -0.4), POT, (0.07, 0.2), 0.0, 3, 0.3)
	return made


def nursery_table(name):
	"""The long table the children ate at, 5 m, bowls and bread on it; `_over`: thrown over"""
	over = name.endswith('_over')
	made = Bleak(name, dense=1.2, reach=0.4, picture=1024)
	r = made.r
	put_ = (lambda s: s) if not over else (lambda s: s.turn(-96, 0, 0).move(0, 0.4, 0.42))
	made.add([put_(beam((-2.5, -0.34 + 0.23 * k, 0.62), (2.5, -0.34 + 0.23 * k, 0.62), 0.22, 0.07, seed=k)) for k in range(4)], BOARDS)
	made.add([put_(timber((x, y, 0), (x * 0.98, y * 0.8, 0.6), 0.11, 0.11, int(x * 5 + y * 9), 2)) for x in (-2.2, 0, 2.2) for y in (-0.36, 0.36)], WOOD)
	for side in (-1, 1):
		if over and side < 0:
			made.add(timber((-2.3, -1.3, 0.16), (1.9, -1.7, 0.16), 0.26, 0.09, 9, 4), BOARDS)
			continue
		made.add(timber((-2.4, side * 0.78, 0.36), (2.4, side * 0.78, 0.36), 0.26, 0.08, side + 5, 4), BOARDS)
		made.add([timber((x, side * 0.78, 0), (x, side * 0.78, 0.33), 0.2, 0.08, int(x * 3), 1) for x in (-1.9, 1.9)], WOOD)
	for k in range(14):
		x, side = -2.2 + 4.4 * (k // 2) / 6, (-1, 1)[k % 2]
		at = (x + r.uniform(-0.08, 0.08), side * 0.22, 0.66) if not over else (x + r.uniform(-0.3, 0.3), -0.9 + r.uniform(-0.9, 0.3), 0.0)
		bowl = turned([(0.05, 0), (0.10, 0.03), (0.13, 0.09), (0.11, 0.085), (0.0, 0.05)], 9)
		made.add((bowl.turn(r.uniform(60, 130), 0, r.uniform(0, 360)).move(0, 0, 0.09) if over else bowl).move(*at), POT if k % 3 else BLUE_POT)
	bread = Paint('hide', base='#a87d4a', dark='#6b4a2c', pale='#d0a870')
	for k, x in enumerate((-1.2, 0.5)):
		made.add(ball((0.24, 0.13, 0.10), 2, 0.1, k).move(x, 0.0 if not over else -1.4, 0.74 if not over else 0.08), bread)
	kettle = [turned([(0.16, 0), (0.22, 0.08), (0.22, 0.22), (0.12, 0.32), (0.05, 0.35)], 11), tube(curve([(0.18, 0, 0.14), (0.32, 0, 0.2), (0.38, 0, 0.32)], 2), [0.04, 0.035, 0.03, 0.028, 0.025], 6), hoop(0.17, 0.018, (0, 0, 0.32), 5, 12, tilt=(90, 0, 0))]
	made.add([(each.turn(95, 0, 30) if over else each).move(*((1.6, 0.0, 0.66) if not over else (1.3, -2.0, 0.2))) for each in kettle], BLACK)
	return made


def clay_organ(name):
	"""What sings in the chapel: pipes of clay to 8 m in a half circle, wind of the furnace in them. `_ruin`"""
	ruined = name.endswith('_ruin')
	made = Bleak(name, dense=0.85, reach=0.6, picture=1024)
	r = made.r
	made.add(melded([hewn(6.4, 2.2, 1.2, 0.12), hewn(3.0, 1.0, 0.5, 0.08).move(0, -1.4, 0)], 0.09, 520, 1), CREAM_BRICK)
	for k in range(15):
		share = (k - 7) / 7
		x, y = share * 2.85, -0.35 + 0.75 * (1 - abs(share)) ** 0.8
		high = 2.4 + 5.2 * (1 - abs(share)) ** 0.9 * (1 if k % 2 else 0.86)
		size = 0.16 + 0.09 * (1 - abs(share))
		if ruined:
			high = r.uniform(0.5, 2.2) if k % 5 != 2 else 3.6
		pipe = [tube([(x, y, 1.1), (x, y, 1.45), (x, y, 1.6), (x + r.uniform(-0.03, 0.03), y, 1.6 + high)], [size * 0.4, size * 0.5, size, size * 1.06], 10, jag=0.35 if ruined else 0)]
		made.add(pipe, POT if k % 3 else BLUE_POT)
		made.add(hewn(size * 1.1, 0.06, 0.22, 0.01).move(x, y - size * 0.98, 1.75), DARK)
		if not ruined:
			made.add(turned([(size * 1.05, 0), (size * 1.45, 0.12), (size * 1.3, 0.16), (size * 0.8, 0.1)], 10).move(x, y, 1.6 + high), CREAM_BRICK)
	made.add([hoop(1, 0.05, steps=20, share=0.5).scale(3.0, 0.62, 1).turn(0, 0, 0).move(0, -0.45, z) for z in ((2.6, 4.0) if not ruined else (2.2,))], BLACK)
	made.add([hewn(0.16, 0.34, 0.05, 0.01).move(-1.0 + 0.2 * k, -1.65, 0.52) for k in range(11)], Paint('bone', base='#b0a68e', dark='#6e6250', pale='#d6ccb2'))
	if ruined:
		rubble(made, 50, (-3.2, 3.2), (-3.0, 0.2), POT, (0.1, 0.4), 0.3, 3, 0.4)
		for k in range(5):
			a = r.uniform(-0.6, 0.6)
			made.add(tube([(-2.4 + 1.1 * k, -1.8, 0.25), (-2.4 + 1.1 * k + math.sin(a) * 2, -1.8 - math.cos(a) * 1.9, 0.22)], [0.2, 0.22], 10, jag=0.3), POT)
	return made


def kiln_throne(name):
	"""Ashka's seat at the head of the main hall: steps, a back of fired clay with horns, 5 high; `_ruin` split"""
	ruined = name.endswith('_ruin')
	made = Bleak(name, dense=1.0, reach=0.6, picture=1024)
	for k in range(3):
		made.add(hewn(5.2 - 1.0 * k, 4.0 - 0.9 * k, 0.32, 0.05).rough(0.02, 0.5, k).move(0, 0.15 * k, 0.30 * k), TILES if k % 2 else CREAM_BRICK)
	back = facade([(-0.95, 0), (0.95, 0), (1.1, 2.0), (0.75, 3.1), (0, 3.7), (-0.75, 3.1), (-1.1, 2.0)], 0.42) if not ruined else facade([(-0.95, 0), (0.95, 0), (1.08, 1.7), (0.5, 1.5), (0.2, 2.2), (-0.3, 2.0), (-0.6, 2.9), (-1.05, 2.4)], 0.42)
	made.add(back.move(0, 0.9, 0.9), OXBRICK)
	made.add(hewn(1.7, 1.25, 0.62, 0.08).move(0, 0.25, 0.9), CREAM_BRICK)
	for side in (-1, 1):
		if ruined and side > 0:
			continue
		made.add(melded([hewn(0.36, 1.25, 1.15, 0.08).move(side * 0.98, 0.25, 0.9), ball((0.24, 0.28, 0.24), 2).move(side * 0.98, -0.35, 2.1)], 0.05, 240, 1), POT)
		made.add(tube(curve([(side * 0.95, 0.85, 3.3), (side * 1.9, 0.75, 3.7), (side * 2.15, 0.5, 4.7), (side * 1.7, 0.3, 5.3)], 4), [0.3, 0.3, 0.28, 0.26, 0.24, 0.22, 0.19, 0.16, 0.13, 0.10, 0.07, 0.04, 0.01], 9, ridges=0.05), POT)
	made.add(cloth(lambda u, v: ((u - 0.5) * 1.3, 0.62 - 1.1 * min(1, max(0, v - 0.45) / 0.35) - 0.03 * math.sin(u * 14), 3.2 - 1.68 * min(1, v / 0.45) - 0.6 * max(0, v - 0.8) / 0.2), 1.3, 3.2, 6, 12), torn('kiln', 1.3, 3.2, 0.3, 0.2))
	for x in (-0.55, 0, 0.55):
		if not ruined:
			made.add(ball((0.16, 0.06, 0.22), 2).move(x, 0.66, 3.1 + 0.3 * (x == 0)), HEAT)
	if ruined:
		rubble(made, 40, (-2.6, 2.6), (-2.4, 1.6), OXBRICK, (0.16, 0.6), 0.6, 3, 0.7)
		for part in made.parts[-40:]:
			part['shape'] = part['shape'].move(0, 0, 0.25)
	return made


def water_stairs(name):
	"""
	The old stairs down, 4 wide: from 0 at y = 3 down 4 m to y = -4, a wall of ice-cold water on one side. `_broken`: a piece out of its middle, a
	plank over it; `_ruin`: caved in
	"""
	state = which_step(name)
	made = Bleak(name, dense=0.8, reach=0.6, picture=1024, stands=False, foot=-4.0)
	r = made.r
	count = 16
	grey = Grim('grim_stone', base='#77706c', dark='#4a4546', pale='#9b938a', size=0.7, mould=0.25, foot=0.0, streak=0.0, drain=0.2)
	for k in range(count):
		z, y = -4.0 * (k + 1) / count, 2.8 - 6.6 * k / count
		if state == 1 and k in (7, 8, 9) or state == 2 and k > 4 and k < 14:
			continue
		for side in (-1, 1):
			if state and (k + side) % 5 == 0:
				continue
			made.add(hewn(1.98, 0.5, 0.62, 0.05).rough(0.025, 0.4, k * 2 + side).move(side * 1.0, y, z - 0.35), grey)
	for side in (-1, 1):
		outline = [(-3.8, -4.0), (3.0, -4.0), (3.0, 0.9), (2.2, 0.9), (-3.2, -2.6), (-3.8, -2.6)]
		if state == 2:
			outline = [(-3.8, -4.0), (3.0, -4.0), (3.0, 0.9), (2.0, 0.7), (1.2, -0.6), (0.4, -0.9), (0.1, -2.4), (-1.6, -2.7), (-2.2, -3.4), (-3.8, -3.2)]
		made.add(facade(outline, 0.5).turn(0, 0, 90).move(side * 2.25, 0, 0), OXBRICK(foot=0.0, mould=0.2))
	if state == 1:
		made.add([timber((x, 0.6, -1.55), (x + 0.1, -1.7, -2.85), 0.34, 0.08, int(x * 9), 3) for x in (-0.5, -0.1, 0.3)], BOARDS)
	if state:
		rubble(made, 24 if state == 1 else 60, (-1.9, 1.9), (-3.8, 1.8), OXBRICK, (0.2, 0.8), 0.0, 1, 0.7)
		for part in made.parts[-(24 if state == 1 else 60) :]:
			y = float(part['shape'].points[:, 1].mean())
			part['shape'] = part['shape'].move(0, 0, -4.0 + r.uniform(0, 0.4) + (0 if state == 1 else max(0, (y + 3.5) * 0.45)))
	for k in range(7):
		x, y = -1.95, 2.0 - 0.75 * k
		z = -4.0 * (2.8 - y) / 6.6
		made.add(tube([(x, y, z + 0.9), (x + 0.03, y, z + 0.45), (x + 0.02, y, z + 0.12)], [0.12, 0.07, 0.008], 6).rough(0.02, 0.1, k), ICE)
	return made


def cold_gate(name):
	"""The main gate of the mountain, 10 wide, 10 high, two leaves of iron (nodes `left`, `right`, clip `open`) with a bolt on the outside (-y); `_ruin`"""
	ruined = name.endswith('_ruin')
	made = Bleak(name, dense=0.55, reach=1.0, picture=2048 if not ruined else 1024)
	r = made.r
	outline = [(-5, 0), (-2.6, 0), (-2.6, 4.6), (-2.0, 6.0), (-1.0, 7.0), (0, 7.4), (1.0, 7.0), (2.0, 6.0), (2.6, 4.6), (2.6, 0), (5, 0), (5, 8.4), (3.0, 10.0), (-3.0, 10.0), (-5, 8.4)]
	if ruined:
		outline = [(-5, 0), (-2.6, 0), (-2.6, 4.6), (-2.2, 5.6), (-2.9, 6.3), (-3.2, 7.6), (-4.2, 7.9), (-5, 7.0)]
	made.add(facade(outline, 2.0), OXBRICK)
	if ruined:
		made.add(facade([(2.6, 0), (5, 0), (5, 2.9), (4.2, 3.6), (3.6, 2.6), (2.6, 2.1)], 2.0), OXBRICK)
	arch = [(-2.75, 0), (-2.75, 4.6), (-2.1, 6.1), (-1.05, 7.12), (0, 7.55), (1.05, 7.12), (2.1, 6.1), (2.75, 4.6), (2.75, 0)]
	if not ruined:
		made.add(tube([(x, -1.05, z) for x, z in arch], 0.34, 8), CREAM_BRICK)
		for side in (-1, 1):
			made.add(tube(curve([(side * 3.2, -1.0, 8.6), (side * 5.2, -1.5, 9.4), (side * 6.0, -2.0, 11.2), (side * 5.2, -2.3, 12.6)], 4), [0.7, 0.68, 0.64, 0.6, 0.55, 0.5, 0.44, 0.38, 0.31, 0.24, 0.16, 0.08, 0.015], 10, ridges=0.05), POT)
	for side in (-1, 1):
		shape = [(0, 0), (2.55, 0), (2.55, 7.35), (1.6, 6.9), (0.6, 6.0), (0, 4.6)]
		straps = [beam((0.1, -0.2, z), (2.5, -0.2, z), 0.08, 0.3) for z in (0.7, 2.2, 3.7, 5.2)] + [ball(0.13, 1).move(x, -0.24, z) for x in (0.4, 1.25, 2.1) for z in (0.7, 2.2, 3.7, 5.2)]
		leaf = [flat(shape, 0.3, 0.03), *straps]
		if side > 0:
			leaf = [Shape(each.points * (-1, 1, 1), [tuple(reversed(face)) for face in each.faces], each.lies) for each in leaf]
		if not ruined:
			node = made.node('left' if side < 0 else 'right', (side * 2.55, -0.2, 0))
			for k, each in enumerate(leaf):
				made.add(each.move(side * 2.55, -0.2, 0.02), RUST if k == 0 else BLACK, node=node)
		else:
			for k, each in enumerate(leaf):
				made.add(each.turn(86, 0, 16 * side).move(side * 1.2, -1.8 - 0.6 * side, 0.45), RUST if k == 0 else BLACK)
	if not ruined:
		made.node('bolt', (0, -0.75, 2.9))
		made.add([beam((-2.4, -0.72, 2.95), (2.4, -0.72, 2.95), 0.3, 0.42, chamfer=0.05)], BLACK, node='bolt')
		made.add([hewn(0.3, 0.5, 0.9, 0.05).move(x, -0.6, 2.5) for x in (-1.7, 1.7)], RUST)
		made.clip('open', left=[(0, (0, 0, 0)), (1.0, (0, 0, 0)), (4.0, (0, 0, -82))], right=[(0, (0, 0, 0)), (1.0, (0, 0, 0)), (4.0, (0, 0, 80))], bolt=[(0, (0, 0, 0), (0, 0, 0)), (1.0, (0, 0, 0), (0, 0, 7.5))])
	else:
		made.add(heap(9.6, 6.0, 1.3, 850, lumps=0.6).move(0.8, 0, 0), OXBRICK(foot=0.2))
		rubble(made, 60, (-3.6, 5.0), (-3.6, 2.8), OXBRICK, (0.3, 1.1), 1.2, 1, 0.7)
	return made


# ------------------------------------------------------------------ the camp at the foot of the mountain


def hide_tent(name):
	"""A tent of the dead: hides sewn together over ribs, a skull over its door"""
	which = int(name[-1])
	made = Bleak(name, dense=1.0, reach=0.6, picture=1024, sway={'cloth': (0.12, 0.0, 2.5)})
	r = made.r
	wide, high = ((2.1, 3.4), (2.7, 2.7))[which - 1]
	count = 9
	feet = [vec(math.cos(TAU * (k + 0.5) / count - math.pi / 2) * wide, math.sin(TAU * (k + 0.5) / count - math.pi / 2) * wide * 0.92, 0) for k in range(count)]
	tip = vec(0, 0.1, high)
	for k, foot_ in enumerate(feet):
		out = foot_ * 0.75 + vec(0, 0, high * 0.55)
		over = tip + (tip - out) * r.uniform(0.25, 0.5) + vec(0, 0, 0.2)
		made.add(tube(curve([foot_, out, tip, over], 3), [0.07, 0.075, 0.07, 0.065, 0.06, 0.055, 0.05, 0.045, 0.035, 0.012], 7), OLD_BONE)
	hides = [LEATHER, LEATHER(base='#6f5d50'), LEATHER(base='#57463c')]
	for k in range(count):
		if k == count - 1:
			continue
		a, b = feet[k], feet[k + 1]

		def place(u, v, a=a, b=b, k=k):
			low = a + (b - a) * u
			middle = low * 0.75 + vec(0, 0, high * 0.55)
			t = v
			at = low * (1 - t) ** 2 + 2 * middle * t * (1 - t) * 1.02 + tip * t**2
			sag = 0.10 * math.sin(math.pi * u) * math.sin(math.pi * min(1, t * 1.1)) + 0.02 * math.sin(u * 17 + v * 11 + k)
			return at * (1 - sag * 0.5, 1 - sag * 0.5, 1)

		points, lies, faces = [], [], []
		rows, columns = 9, 5
		for i in range(rows + 1):
			for j in range(columns + 1):
				at = place(j / columns, i / rows * 0.94 + (0.02 * math.sin(j * 2 + k) if i == 0 else 0))
				points.append(tuple(at))
				lies.append((j * 0.3 + k * 2, i * 0.4, 0))
		for i in range(rows):
			for j in range(columns):
				if (i, j) in ((2, 2), (3, 2)) and k == 4 or (i == 0 and (j + k) % 4 == 0):
					continue
				q = i * (columns + 1) + j
				faces.append((q, q + 1, q + columns + 2, q + columns + 1))
		skin = Shape(points, faces, lies, sharp=60)
		back = Shape([tuple(vec(*at) * (0.985, 0.985, 0.995)) for at in points], [tuple(reversed(face)) for face in faces], lies, sharp=60)
		made.add([skin, back], hides[k % 3])
		seam = [tuple(vec(*points[i * (columns + 1)]) * (1.01, 1.01, 1)) for i in range(rows + 1)]
		made.add(tube(seam, 0.022, 4), HEMP)
	skull_ = melded([ball((0.16, 0.19, 0.17), 2), ball((0.11, 0.12, 0.08), 2).move(0, -0.10, -0.15)], 0.03, 220, 1)
	made.add(skull_.move(0, feet[0][1] * 0.72, high * 0.62), OLD_BONE)
	made.add([ball((0.04, 0.03, 0.045), 1).move(side * 0.065, feet[0][1] * 0.72 - 0.17, high * 0.62) for side in (-1, 1)], DARK)
	for side in (-1, 1):
		made.add(tube(curve([(side * 0.12, feet[0][1] * 0.70, high * 0.68), (side * 0.42, feet[0][1] * 0.72, high * 0.74), (side * 0.52, feet[0][1] * 0.80, high * 0.90)], 3), [0.05, 0.05, 0.045, 0.04, 0.03, 0.018, 0.004], 6), OLD_BONE)
	weeds(made, spread(r, 8, wide * 2.3, wide * 2.2, hollow=0.9), ('grey_grass', 'dry_grass'), long=0.4)
	return made


def bone_post(name):
	"""The post in the middle of the camp: a tall bone, a crossbar with rags and small bones. At the point `hat` hangs the Oathbone, like a hat"""
	made = Bleak(name, dense=1.4, reach=0.35, picture=512)
	r = made.r
	made.add(melded([tube(curve([(0, 0, -0.1), (0.04, 0, 0.9), (-0.02, 0, 1.9), (0.02, 0, 2.7)], 3), [0.14, 0.10, 0.085, 0.08, 0.078, 0.078, 0.082, 0.09, 0.11, 0.13], 9), ball((0.17, 0.13, 0.12), 2).move(-0.08, 0, 2.75), ball((0.13, 0.12, 0.11), 2).move(0.12, 0, 2.72)], 0.03, 620, 2), OLD_BONE)
	made.add(tube(curve([(-0.75, -0.06, 2.2), (0, -0.1, 2.3), (0.78, -0.06, 2.42)], 3), [0.03, 0.04, 0.045, 0.05, 0.045, 0.04, 0.05], 7), OLD_BONE)
	made.add(lashing((0, -0.05, 2.3), 0.12, turns=4), HEMP)
	for k, x in enumerate((-0.62, -0.35, 0.34, 0.66)):
		long = r.uniform(0.35, 0.8)
		z = 2.3 + x * 0.14
		made.add(tube([(x, -0.07, z), (x + 0.02, -0.08, z - 0.25)], 0.01, 4), HEMP)
		made.add([s.scale(0.55).turn(0, 82, 20 * k).move(x, -0.08, z - 0.42) for s in (bone(0.55, 0.04),)], OLD_BONE) if k % 2 else made.add(cloth(lambda u, v, x=x, z=z, long=long: (x - 0.1 + 0.2 * u, -0.08 + 0.03 * math.sin(v * 6), z - long * v), 0.2, long, 2, 5), Paint('cloth', base='#5b4a45', wide=0.2, tall=long, torn=1.0, holes=0.8, dirt=0.9))
	made.point('hat', (0.02, -0.02, 2.86))
	rubble(made, 9, (-0.5, 0.5), (-0.5, 0.5), Grim('grim_stone', base='#6f6e6c'), (0.14, 0.32), 0.0, 1)
	return made


def bone_fence(name):
	"""A fence of ribs and thighs, 3 m along x, skulls on two of them"""
	made = Bleak(name, dense=1.2, reach=0.35, picture=512)
	r = made.r
	for k in range(10):
		x = -1.4 + 2.8 * k / 9
		high = r.uniform(1.0, 1.7)
		lean = r.uniform(-0.15, 0.15)
		made.add(tube(curve([(x, 0, -0.1), (x + lean * 0.4, -0.10, high * 0.5), (x + lean, 0.12, high)], 3), [0.055, 0.05, 0.045, 0.045, 0.04, 0.025, 0.006], 6), OLD_BONE)
		if k in (2, 7):
			skull_ = melded([ball((0.12, 0.14, 0.13), 2), ball((0.08, 0.09, 0.06), 1).move(0, -0.07, -0.11)], 0.03, 120, 1)
			made.add(skull_.move(x + lean, 0.08, high), OLD_BONE)
			made.add([ball((0.03, 0.02, 0.035), 1).move(x + lean + side * 0.05, -0.05, high + 0.01) for side in (-1, 1)], DARK)
	for z in (0.42, 0.95):
		made.add(tube(curve([(-1.5, -0.08, z), (-0.5, -0.12, z + 0.04), (0.5, -0.1, z - 0.05), (1.5, -0.08, z)], 2), 0.035, 6), OLD_BONE)
		made.add([joined(lashing((-1.4 + 2.8 * k / 9, -0.05, z), 0.06, turns=2, seed=k)) for k in range(0, 10, 3)], HEMP)
	weeds(made, [(r.uniform(-1.4, 1.4), r.uniform(-0.2, 0.2)) for _ in range(5)], long=0.4)
	return made


def furnace_grate(name):
	"""What lies behind an iron door, 1.4 wide: the bars, the ash under and on them, and a wedding ring that did not burn. (Seen from a hand's breadth.)"""
	made = Bleak(name, dense=5.0, reach=0.2, picture=1024)
	r = made.r
	made.add(heap(1.8, 1.3, 0.12, 841, lumps=0.5).move(0, 0, -0.06), ASHES)
	for k in range(7):
		y = -0.45 + 0.15 * k
		made.add(tube([(-0.8, y, 0.10), (0, y + 0.004, 0.09), (0.8, y, 0.10)], 0.028, 7), RUST if k % 3 == 1 else BLACK)
	made.add([ball((r.uniform(0.02, 0.05), r.uniform(0.02, 0.05), r.uniform(0.012, 0.025)), 1, 0.3, k).move(r.uniform(-0.6, 0.6), r.uniform(-0.4, 0.4), 0.12) for k in range(26)], ASHES)
	made.add(hoop(0.052, 0.0085, (0.03, -0.02, 0.0), 8, 28, flat=1.5).turn(16, 9, 0).move(0, 0, 0.136), RING_GOLD)
	return made


THINGS = {
	'furnace_grate': furnace_grate,
	**{f'cold_wall{each}': cold_wall for each in STEPS}, 'cold_window': cold_window, 'cold_window_lit': cold_window, 'cold_column': cold_column, 'cold_column_ruin': cold_column,
	'great_furnace': great_furnace, 'great_furnace_out': great_furnace, 'great_furnace_ruin': great_furnace,
	'mould_table': mould_table, 'mould_rack': mould_table, 'nursery_table': nursery_table,
	'clay_organ': clay_organ, 'kiln_throne': kiln_throne,
	**{f'water_stairs{each}': water_stairs for each in STEPS}, 'cold_gate': cold_gate, 'cold_gate_ruin': cold_gate,
	'hide_tent_1': hide_tent, 'bone_post': bone_post, 'bone_fence': bone_fence,
}
