"""
The sea's side of the Low Fields (chapter 1): the black timber that holds it back, the sea gate, the gate house with its inside, the great
wheel, and Low Haven's mill. The dyke stands 6.4 over the fields: its face slants back 5.2, its crown is the ground's own
"""
import math

import numpy as np

from far import GROWN, crag, gabled, rampart, spire, tower
from kit import Thing
from paints import Paint
from parts import BLACK_IRON, IRON, LAMP, ROPE, barrel, chain, crate, door, lantern, roof_side, set_down, walled, window
from shapes import TAU, Shape, ball, beam, cloth, coil, curve, flat, hewn, hoop, rock, rope, tube, turned
from war import tent

BLACK = Paint('wood', base='#3d3632', dark='#1f1c1f', pale='#665a4f', grey=0.12, over={'salt': 0.25})
WET_BLACK = Paint('wood', base='#2c2a2b', dark='#151519', pale='#474342', grey=0.08, over={'weed': 1.6})
RUNS = Paint('plain', base='#12151a', size=0.25)
MENDED = Paint('wood', base='#756252', dark='#3c312d', pale='#a08a72', grey=0.55)
CUT = Paint('wood', base='#8d7459', dark='#4a3a30', pale='#b59a78', grey=0.3)
OLD = Paint('wood', base='#6d5a4a', dark='#352b29', pale='#9b8468', grey=0.6, cracks=1.0)
STONES = Paint('masonry', base='#77797a', dark='#41464f', pale='#a7a498', wide=0.9, high=0.46, gap=0.03, over={'weed': 0.9, 'moss': 0.25, 'lichen': 0.35})
DRY_STONES = Paint('masonry', base='#7d7b76', dark='#494b52', pale='#aaa496', wide=0.8, high=0.4, gap=0.028, over={'moss': 0.2, 'lichen': 0.3})
CAP = Paint('stone', base='#85837c', size=0.6, cracks=0.6, over={'moss': 0.25, 'lichen': 0.4})
SHINGLE = Paint('shingles', base='#5f5852', dark='#302c2e', pale='#8d8374', wide=0.34, high=0.3, over={'moss': 0.35})
SAIL = Paint('cloth', base='#a89c86', pale='#cfc5ad', torn=0.35, dirt=0.7)

CITY_ROCK = Paint('stone', base='#4d5057', dark='#2a2d36', pale='#74767a', size=0.8, beds=0.9)
CITY_WALL = Paint('masonry', base='#565a62', dark='#32353e', pale='#7d8084', wide=0.12, high=0.06, gap=0.005)
CITY_PLASTER = Paint('plaster', base='#5f6067', dark='#3a3c45', under='#3f3a3a', gone=0.25)
CITY_ROOF = Paint('shingles', base='#2f3843', dark='#1a2029', pale='#4d5762', wide=0.07, high=0.06)

FOOT, HIGH, BACK = 0.0, 6.4, 5.2
LONG = math.hypot(HIGH, BACK)


def slope(share, out=0.0):
	"""A place on the dyke's face: from its foot (0) to its crown (1), `out` metres off it"""
	return BACK * share - out * HIGH / LONG, HIGH * share + out * BACK / LONG


def stone_box(x0, x1, y0, y1, z0, z1, taper=0.0):
	"""A block of courses, laid round it and over its top: seen from every side"""
	points, lies, faces, run = [], [], [], 0.0
	corners = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
	middle = ((x0 + x1) / 2, (y0 + y1) / 2)
	top = [(x + (middle[0] - x) * taper, y + (middle[1] - y) * taper) for x, y in corners]
	for k in range(4):
		a, b, c, d = corners[k], corners[(k + 1) % 4], top[(k + 1) % 4], top[k]
		long = math.hypot(b[0] - a[0], b[1] - a[1])
		first = len(points)
		points += [(*a, z0), (*b, z0), (*c, z1), (*d, z1)]
		lies += [(run, z0, 0), (run + long, z0, 0), (run + long, z1, 0), (run, z1, 0)]
		faces.append((first, first + 1, first + 2, first + 3))
		run += long
	for z, ring in ((z1, top), (z0, corners[::-1])):
		first = len(points)
		points += [(x, y, z) for x, y in ring]
		lies += [(x + 30, y, 0) for x, y in ring]
		faces.append((first, first + 1, first + 2, first + 3))
	return Shape(points, faces, lies)


def boards(made, x0, x1, y, z0, z1, paint, thick=0.1, wide=0.3, node=None, gone=0.0, upright=False, tint=None):
	"""A wall of boards seen from both sides, a gap where one is `gone`"""
	r = made.r
	count = max(1, round((x1 - x0 if upright else z1 - z0) / wide))
	for k in range(count):
		if r.random() < gone:
			continue
		shake = r.uniform(-0.015, 0.015)
		if upright:
			x = x0 + (x1 - x0) * (k + 0.5) / count
			made.add(beam((x, y + shake, z0), (x + shake, y + shake, z1 + r.uniform(-0.05, 0.05)), (x1 - x0) / count * 0.97, thick), paint, tint, node=node)
		else:
			z = z0 + (z1 - z0) * (k + 0.5) / count
			made.add(beam((x0, y + shake, z), (x1, y + shake, z + shake), thick, (z1 - z0) / count * 0.97), paint, tint, node=node)


# ------------------------------------------------------------------ the dyke


def dyke_face(name):
	"""Four metres of its landward side: planks on slanting beams between piles. 2 is mended, 3 weeps and is shored up"""
	kind = int(name[-1])
	made = Thing(name, dense=0.9, reach=0.7, picture=1024, foot=-1.2)
	r = made.r
	rows = 15
	for k in range(rows):
		a, b = (k + 0.04) / rows, (k + 0.96) / rows
		middle = (a + b) / 2
		cuts = sorted([-2.0, 2.0, r.uniform(-1.2, 1.2)])
		for x0, x1 in zip(cuts, cuts[1:]):
			y, z = slope(middle, r.uniform(-0.05, 0.07))
			paint = WET_BLACK if k < 5 else BLACK
			if kind == 2 and r.random() < 0.3:
				paint, (y, z) = MENDED, slope(middle, 0.12)
			if kind == 3 and 5 <= k <= 6 and x0 < 0 < x1:
				continue
			made.add(beam((x0 + 0.01, y, z), (x1 - 0.01, y, z + r.uniform(-0.03, 0.03)), LONG / rows * 0.98, 0.13, roll=math.degrees(math.atan2(HIGH, BACK))), paint)
	# what has stood on it for years: dark runs from the seams down, and slime where they end
	for k in range(9 if kind == 3 else 6):
		x, top_, long_ = r.uniform(-1.85, 1.85), r.uniform(0.45, 0.98), r.uniform(0.16, 0.42)
		wide = r.uniform(0.08, 0.3)
		points = []
		for j in range(6):
			share, narrow = top_ - long_ * j / 5, (0.35 + 0.65 * min(j, 2) / 2) * (1 - 0.75 * max(0, j - 3) / 2)
			y, z = slope(share, 0.155)
			points += [(x - wide / 2 * narrow, y, z), (x + wide / 2 * narrow, y, z)]
		made.add(Shape(points, [(2 * j + 2, 2 * j + 3, 2 * j + 1, 2 * j) for j in range(5)]), RUNS)
	# the earth under it, where a plank is gone
	dark = [slope(0.0, -0.14), slope(1.0, -0.14)]
	made.add(Shape([(-2, *dark[0]), (2, *dark[0]), (2, *dark[1]), (-2, *dark[1])], [(0, 1, 2, 3)]), Paint('plain', base='#3a322c', size=0.3))
	for x in (-1.98, 0.0):
		low, top = slope(-0.1, 0.18), slope(1.03, 0.18)
		made.add(beam((x, *low), (x + r.uniform(-0.04, 0.04), *top), 0.34, 0.3, chamfer=0.04), BLACK)
		foot = slope(0.0, 0.42)
		made.add(tube([(x, foot[0] - 0.1, -1.2), (x, foot[0], 1.5 + r.uniform(-0.2, 0.3))], [0.24, 0.2], 9), WET_BLACK)
		made.add(hoop(0.27, 0.04, (x, foot[0], 1.1), 4, 9, flat=0.6), IRON)
	for share in (0.34, 0.7):
		y, z = slope(share, 0.3)
		made.add(beam((-2, y, z), (2, y, z), 0.24, 0.24, chamfer=0.03), BLACK)
		for x in (-1.98, 0.0):
			made.add(ball(0.075, 1).move(x, y - 0.12, z + 0.05), IRON)
	y, z = slope(1.0, 0.06)
	made.add(beam((-2, y + 0.1, z + 0.02), (2, y + 0.1, z + 0.02), 0.5, 0.32, chamfer=0.05), BLACK)
	if kind == 2:
		for k in range(3):
			x, share = r.uniform(-1.5, 1.4), 0.25 + 0.22 * k
			a, b = slope(share - 0.09, 0.2), slope(share + 0.09, 0.2)
			made.add(beam((x - 0.5, *a), (x + 0.4, *b), 0.26, 0.07, roll=20), MENDED)
	if kind == 3:
		for x in (-1.0, 1.1):
			y, z = slope(0.55, 0.3)
			made.add(beam((x + 0.2, -2.3, -0.4), (x, y, z), 0.3, 0.3, chamfer=0.04), OLD)
			made.add(hewn(0.9, 0.9, 0.4, 0.06).move(x + 0.2, -2.3, -0.25), CAP)
		y, z = slope(0.38, 0.0)
		for k in range(7):
			made.add(rock((0.3, 0.26, 0.2), seed=k + 40, triangles=70).move(r.uniform(-0.9, 0.9), y - 0.1 - 0.12 * (k % 3), z - 0.25 + 0.14 * (k % 4)), CAP)
	return made


def dyke_piles(name):
	"""Four metres of its seaward side: piles driven close, which the waves slap at. Its origin is on the crown, at the piles' back"""
	kind = int(name[-1])
	made = Thing(name, dense=1.0, reach=0.5, picture=1024, foot=-3.4, stands=False)
	r = made.r
	paint = Paint('wood', base='#403936', dark='#1f1c1f', pale='#6b6056', grey=0.15, over={'salt': 0.4})
	for k in range(9):
		x = -2 + 4 * (k + 0.5) / 9
		high = 0.95 + r.uniform(-0.22, 0.25)
		if kind == 2 and k in (3, 4):
			high = -0.1 - 0.35 * (k - 3)
		if kind == 3:
			high += 0.35 * math.sin(k * 1.7)
		made.add(tube([(x, 0.1 + r.uniform(-0.04, 0.04), -3.4), (x + r.uniform(-0.04, 0.04), r.uniform(-0.05, 0.05), high)], [0.24, 0.215], 8, jag=0.3 if kind == 2 and k in (3, 4) else 0.04, seed=k), paint)
	for z in (-0.95, 0.42):
		made.add(beam((-2, -0.3, z), (2, -0.3, z), 0.2, 0.28, chamfer=0.03), BLACK)
		for k in range(4):
			made.add(ball(0.06, 1).move(-1.5 + k, -0.42, z), IRON)
	if kind == 2:
		made.add(rope((-1.9, -0.36, 0.7), (1.7, -0.36, 0.55), 0.25, 0.045), ROPE)
	if kind == 3:
		made.add(tube([(1.2, -0.45, 0), (1.2, -0.45, 1.5)], 0.09, 7), OLD)
		made.add(coil(0.27, 0.045, 3).move(1.2, -0.45, 0.0), ROPE)
	return made


# ------------------------------------------------------------------ the gate


def sea_gate(name):
	"""
	Two leaves of black timber 6 wide and 7.4 high between towers of stone, and a gallery over them where the chains run. It faces the fields
	(-y), its foot on their ground. Nodes `leaf left`, `leaf right`: clip `open`, slow, then torn wide by what comes
	"""
	made = Thing(name, dense=1.1, reach=1.4, picture=2048, foot=-1.0)
	r = made.r
	for side in (-1, 1):
		x0, x1 = sorted((side * 6.0, side * 9.6))
		made.add(stone_box(x0, x1, -0.6, 6.4, -1.0, 8.6, 0.05), STONES)
		made.add(hewn(4.1, 7.5, 0.5, 0.08).move(side * 7.8, 2.9, 8.5), CAP)
		for y in (-0.7, 2.6):
			made.add(stone_box(*sorted((side * 9.3, side * 11.0)), y, y + 1.3, -1.0, 5.4 - y * 0.4, 0.22), STONES)
		for z in (1.2, 4.0, 6.6):
			made.add(hewn(1.0, 0.9, 0.7, 0.05).move(side * 6.0, 1.7, z), IRON)
		# the drums the chains run over
		for y in (0.4, 2.2):
			made.add(beam((side * 7.0, y, 8.9), (side * 7.0, y, 11.4), 0.5, 0.5, chamfer=0.05), BLACK)
		made.add(tube([(side * 7.0, 0.1, 10.7), (side * 7.0, 2.5, 10.7)], 0.55, 14), OLD)
		for y in (0.3, 1.3, 2.3):
			made.add(tube([(side * 7.0, y - 0.09, 10.7), (side * 7.0, y + 0.09, 10.7)], 0.72, 14), IRON)
		made.add(chain((side * 6.4, 1.3, 10.6), (side * 1.4, 1.05, 7.2), 0.5, 0.5, 0.075), BLACK_IRON)
	# the gallery over the leaves
	for y in (0.3, 2.3):
		made.add(beam((-7.6, y, 9.35), (7.6, y, 9.35), 0.42, 0.55, chamfer=0.05), BLACK)
		made.add(beam((-7.4, y, 10.75), (7.4, y, 10.75), 0.16, 0.2), OLD)
		for k in range(7):
			made.add(beam((-5.4 + 1.8 * k, y, 9.6), (-5.4 + 1.8 * k, y, 10.75), 0.16, 0.16), OLD)
		for k in range(6):
			made.add(beam((-5.4 + 1.8 * k, y, 9.65), (-3.6 + 1.8 * k, y, 10.7), 0.1, 0.1), OLD)
	for k in range(34):
		x = -7.4 + 14.8 * (k + 0.5) / 34
		if k in (9, 24):
			continue
		made.add(beam((x, 0.0, 9.68), (x + r.uniform(-0.03, 0.03), 2.6, 9.68), 0.41, 0.09), OLD)
	# the sill they shut on, and what the sea has pressed through
	made.add(hewn(12.4, 1.6, 0.6, 0.08).move(0, 1.2, -0.45), CAP)
	for side, node in ((-1, 'leaf left'), (1, 'leaf right')):
		made.node(node, (side * 5.95, 1.6, 0))
		for k in range(12):
			x = side * (0.27 + k * 0.495)
			made.add(beam((x, 1.6 + r.uniform(-0.03, 0.03), 0.15), (x, 1.6, 7.35 + r.uniform(-0.12, 0.1)), 0.485, 0.36), WET_BLACK, node=node)
		for z in (0.55, 2.35, 4.15, 6.0, 7.1):
			made.add(beam((side * 0.08, 1.3, z), (side * 5.9, 1.3, z), 0.3, 0.44, chamfer=0.04), BLACK, node=node)
		for z in (1.0, 3.7):
			made.add(beam((side * 0.3, 1.22, z), (side * 5.6, 1.22, z + 1.75), 0.22, 0.36, chamfer=0.03), BLACK, node=node)
		for z in (1.45, 3.25, 5.1):
			made.add(beam((side * 0.1, 1.36, z), (side * 5.95, 1.36, z), 0.07, 0.3), IRON, node=node)
			for k in range(10):
				made.add(ball(0.09, 1).move(side * (0.5 + k * 0.56), 1.31, z), IRON, node=node)
		made.add(hoop(0.42, 0.075, (side * 1.4, 1.05, 6.6), 6, 14, tilt=(90, 0, 0)), IRON, node=node)
	# (its ground turns towards the fields: both leaves swing to -y)
	# (drawn up a hand's breadth, held, then thrown)
	made.clip(
		'open',
		leaf__left=[(0, (0, 0, 0)), (1.6, (0, 0, -5)), (2.4, (0, 0, -8)), (3.2, (0, 0, -12)), (4.3, (0, 0, -64)), (5.0, (0, 0, -98)), (5.5, (0, 0, -90)), (6.2, (0, 0, -94))],
		leaf__right=[(0, (0, 0, 0)), (1.9, (0, 0, 4)), (2.6, (0, 0, 7)), (3.4, (0, 0, 13)), (4.5, (0, 0, 70)), (5.2, (0, 0, 97)), (5.7, (0, 0, 89)), (6.4, (0, 0, 93))],
	)
	return made


# ------------------------------------------------------------------ the gate house

WIDE, DEEP = 12.0, 9.6
FLOOR, WALL, RIDGE = 0.2, 5.2, 9.2


def wall_gate(name):
	"""The way through the camp's rampart: two leaves of stakes standing open, a beam over them. It looks to -y, 6 wide, its middle at the origin"""
	made = Thing(name, dense=1.4, reach=0.8, picture=1024, foot=-0.6)
	r = made.r
	for side in (-1, 1):
		made.add(beam((side * 3.3, 0, -0.6), (side * 3.25, 0, 5.3), 0.5, 0.5, chamfer=0.05), BLACK)
		made.add(beam((side * 3.3, 1.9, -0.5), (side * 3.28, 0.2, 3.4), 0.26, 0.26, chamfer=0.03), BLACK)
		# a leaf: stakes side by side, swung in and back against the bank
		for k in range(8):
			y = 0.45 + k * 0.36
			x = side * (3.0 - 0.05 * k)
			tall = 3.5 + r.uniform(-0.3, 0.35)
			made.add(tube([(x, y, 0.05), (x + r.uniform(-0.04, 0.04), y, tall - 0.35)], 0.17, 7), OLD)
			made.add(tube([(x, y, tall - 0.36), (x, y, tall)], [0.17, 0.02], 7), CUT)
		for z in (0.8, 2.5):
			made.add(beam((side * 2.78, 0.35, z), (side * 2.42, 3.1, z), 0.13, 0.24), BLACK)
	made.add(beam((-4.1, 0, 4.7), (4.1, 0, 4.82), 0.42, 0.46, chamfer=0.05), BLACK)
	for x in (-1.9, -0.7, 0.8, 2.1):
		made.add(tube([(x, 0, 4.9), (x + r.uniform(-0.1, 0.1), -0.25, 6.0)], [0.12, 0.02], 7), CUT)
	return made


def gate_house(name):
	"""
	Its door looks to -y, its great window over the wheel's place out to the sea (+y). All of it is there from within too: the floor, the
	rafters, the warden's bed and table, and the hole the rain comes in by. Nodes `door left`, `door right`: clip `burst`. The wheel stands
	at (0, 2.2): `gate_wheel`
	"""
	made = Thing(name, dense=1.1, reach=0.9, picture=2048)
	r = made.r
	half, front, back = WIDE / 2, -DEEP / 2, DEEP / 2
	thick = 0.55
	# the floor, and the foot it stands on
	made.add(stone_box(-half - 0.25, half + 0.25, front - 0.25, back + 0.25, -0.6, 0.1), DRY_STONES)
	for k in range(30):
		x = -half + WIDE * (k + 0.5) / 30
		made.add(beam((x, front + 0.4, FLOOR - 0.04), (x, back - 0.4, FLOOR - 0.04 + r.uniform(-0.012, 0.012)), WIDE / 30 * 0.97, 0.1), OLD)
	# the front: stone, a doorway 2.6 wide, a slit either side of it
	wall = lambda x0, x1, y0, y1, z0, z1: made.add(stone_box(x0, x1, y0, y1, z0, z1), DRY_STONES)
	f0, f1 = front, front + thick
	for side in (-1, 1):
		wall(*sorted((side * 1.3, side * 2.5)), f0, f1, 0, 3.0)
		wall(*sorted((side * 2.5, side * 3.0)), f0, f1, 0, 1.3)
		wall(*sorted((side * 2.5, side * 3.0)), f0, f1, 2.5, 3.0)
		wall(*sorted((side * 3.0, side * half)), f0, f1, 0, 3.0)
		made.add(hewn(0.8, 0.7, 0.16, 0.03).move(side * 2.75, front + 0.25, 1.22), CAP)
		# the sides, a window in each
		s0, s1 = sorted((side * half, side * (half - thick)))
		# (between the front's and the back's: two faces in one place are baked black)
		wall(s0, s1, f1, -0.6, 0, 3.0)
		wall(s0, s1, 0.6, back - thick, 0, 3.0)
		wall(s0, s1, -0.6, 0.6, 0, 1.4)
		wall(s0, s1, -0.6, 0.6, 2.6, 3.0)
		for y in (-0.35, 0, 0.35):
			made.add(tube([(side * (half - 0.28), y, 1.4), (side * (half - 0.28), y, 2.6)], 0.035, 6), BLACK_IRON)
		# the back: open to the sea over a low wall, from 3.6 left of the middle to 3.6 right
		wall(*sorted((side * 3.6, side * half)), back - thick, back, 0, 3.0)
	wall(-3.6, 3.6, back - thick, back, 0, 1.0)
	made.add(hewn(7.5, 0.8, 0.18, 0.04).move(0, back - 0.27, 0.98), CAP)
	# over the stone all is timber: posts, boards, the plate the roof lies on
	for y, way in ((front + 0.2, -1), (back - 0.2, 1)):
		for k in range(9):
			x = -half + 0.15 + (WIDE - 0.3) * k / 8
			open_to_sea = way > 0 and abs(x) < 3.2
			if not open_to_sea:
				made.add(beam((x, y, 3.0), (x, y, WALL), 0.26, 0.26, chamfer=0.03), BLACK)
		if way < 0:
			boards(made, -half + 0.1, half - 0.1, y + 0.02, 3.05, WALL - 0.1, OLD, 0.09, 0.34)
		else:
			for side in (-1, 1):
				boards(made, *sorted((side * 3.6, side * (half - 0.1))), y, 3.05, WALL - 0.1, OLD, 0.09, 0.34)
				made.add(beam((side * 3.6, y, 1.1), (side * 3.6, y, WALL), 0.34, 0.34, chamfer=0.04), BLACK)
				made.add(beam((side * 3.6, y, 3.6), (side * 2.4, y, WALL - 0.15), 0.2, 0.2), BLACK)
		made.add(beam((-half - 0.3, y, WALL), (half + 0.3, y, WALL), 0.32, 0.34, chamfer=0.03), BLACK)
	pitch = math.atan2(RIDGE - WALL, DEEP / 2)
	for side in (-1, 1):
		x = side * (half - 0.2)
		count = 15
		for k in range(count):
			z = 3.05 + (RIDGE - 0.35 - 3.05) * (k + 0.5) / count
			reach = (DEEP / 2 - 0.15) * (1 if z < WALL else max(0.0, (RIDGE - z) / (RIDGE - WALL)))
			if reach < 0.25 or (side > 0 and k in (8, 9)):
				continue
			made.add(beam((x, -reach, z), (x + r.uniform(-0.015, 0.015), reach, z), 0.09, 0.4), OLD)
		for y in (-DEEP / 2 + 0.2, 0, DEEP / 2 - 0.2):
			made.add(beam((x + side * 0.08, y, 3.0), (x + side * 0.08, y, RIDGE - 0.2 if y == 0 else WALL), 0.24, 0.24, chamfer=0.03), BLACK)
		made.add(beam((x + side * 0.06, front, WALL), (x + side * 0.06, back, WALL), 0.28, 0.3, chamfer=0.03), BLACK)
	# the roof: rafters all along, its skin gone over the wheel's right
	made.add(beam((-half - 0.5, 0, RIDGE - 0.12), (half + 0.5, 0, RIDGE - 0.12), 0.26, 0.32, chamfer=0.03), BLACK)
	eaves = 0.6
	reach = DEEP / 2 + eaves
	drop = eaves * (RIDGE - WALL) / (DEEP / 2)
	for k in range(12):
		x = -half + 0.1 + (WIDE - 0.2) * k / 11
		for way in (-1, 1):
			broken = way > 0 and k in (7, 8)
			share = 0.42 if broken else 1.0
			made.add(beam((x, 0, RIDGE - 0.15), (x, way * reach * share, RIDGE - 0.15 - (RIDGE - WALL + drop) * share), 0.15, 0.2), BLACK)
		if k % 3 == 1:
			made.add(beam((x, -2.6, RIDGE - 2.35), (x, 2.6, RIDGE - 2.35), 0.18, 0.24, chamfer=0.02), BLACK)
	long = math.hypot(reach, RIDGE - WALL + drop)
	for way, spans in ((0, ((-6.5, -1.0), (-1.0, 2.6), (3.9, 6.5))), (180, ((-6.5, -4.4), (-1.9, 2.0), (2.0, 6.5)))):
		for x0, x1 in spans:
			skin = roof_side(x1 - x0 + 0.05, long, 0.14, sag=0.06, ragged=0.16, seed=f'{way}{x0}', steps=4)
			made.add(skin.turn(math.degrees(pitch)).move((x0 + x1) / 2, 0, RIDGE + 0.12).turn(0, 0, way), SHINGLE)
	# what is left of it round the holes: the lower part of the skin, a few boards
	for way, x0, x1, share in ((0, 2.6, 3.9, 0.45), (180, -4.4, -1.9, 0.4)):
		piece = roof_side(x1 - x0 + 0.1, long * share, 0.14, sag=0.05, ragged=0.35, seed=f'left{way}', steps=3)
		made.add(piece.move(0, -long * (1 - share), 0).turn(math.degrees(pitch)).move((x0 + x1) / 2, 0, RIDGE + 0.12).turn(0, 0, way), SHINGLE)
	for k in range(5):
		a = r.uniform(0.15, 0.55)
		made.add(beam((1.8 + r.uniform(0, 0.6), reach * a, RIDGE + 0.05 - (RIDGE - WALL + drop) * a), (4.4 - r.uniform(0, 1.2), reach * a, RIDGE - (RIDGE - WALL + drop) * a - r.uniform(0, 0.15)), 0.2, 0.04), OLD)
	# the door: two leaves, barred, a slit in one
	made.add(beam((-1.6, front + 0.2, 3.05), (1.6, front + 0.2, 3.05), 0.62, 0.3, chamfer=0.04), BLACK)
	for side, node in ((-1, 'door left'), (1, 'door right')):
		made.node(node, (side * 1.27, front + 0.28, 0))
		for k in range(4):
			x = side * (0.17 + k * 0.315)
			slit = side > 0 and k == 1
			for z0, z1 in ((0.15, 1.72), (1.92, 2.86)) if slit else ((0.15, 2.86),):
				made.add(beam((x, front + 0.28, z0), (x, front + 0.28, z1), 0.305, 0.12), BLACK, node=node)
		for z in (0.55, 2.35):
			made.add(beam((side * 0.04, front + 0.19, z), (side * 1.25, front + 0.19, z), 0.05, 0.16), IRON, node=node)
			made.add(beam((side * 0.04, front + 0.37, z), (side * 1.25, front + 0.37, z), 0.09, 0.2), OLD, node=node)
			for k in range(4):
				made.add(ball(0.05, 1).move(side * (0.17 + k * 0.315), front + 0.15, z), IRON, node=node)
		made.add(hoop(0.13, 0.024, (side * 0.25, front + 0.14, 1.3), 5, 10, tilt=(90, 0, 0)), IRON, node=node)
	made.clip(
		'burst',
		door__left=[(0, (0, 0, 0)), (0.08, (0, 0, 5)), (0.25, (0, 0, 0)), (1.0, (0, 0, 0)), (1.08, (0, 0, 9)), (1.3, (0, 0, 2)), (2.0, (0, 0, 2)), (2.25, (0, 0, 112)), (2.5, (0, 0, 100)), (2.8, (0, 0, 106))],
		door__right=[(0, (0, 0, 0)), (0.08, (0, 0, -4)), (0.25, (0, 0, 0)), (1.0, (0, 0, 0)), (1.08, (0, 0, -8)), (1.3, (0, 0, -2)), (2.0, (0, 0, -2)), (2.22, (0, 0, -104)), (2.5, (0, 0, -96)), (2.8, (0, 0, -100))],
	)
	# within: the chain from the wheel to the gate (it lies to the house's -x), a bed, a table, a lamp, a pail for the rain
	made.add(chain((-1.4, 2.2, 0.9), (-half, 2.2, 1.7), 0.1, 0.3, 0.045), BLACK_IRON)
	made.add(chain((-half, 2.2, 1.7), (-half - 3.0, 1.4, 0.3), 0.2, 0.3, 0.045), BLACK_IRON)
	made.add(hewn(2.1, 0.95, 0.4, 0.04).move(-4.2, -3.6, FLOOR), OLD)
	made.add(cloth(lambda u, v: (-5.15 + 1.9 * u, -4.05 + 0.95 * v, FLOOR + 0.46 + 0.05 * math.sin(u * 9 + v * 4)), 1.9, 0.95, 7, 4), Paint('cloth', base='#6f7a7c', pale='#a3aaa2'))
	made.add(ball((0.3, 0.38, 0.12), 2, 0.2).move(-5.0, -3.6, FLOOR + 0.5), Paint('cloth', base='#b5ab96'))
	made.add(hewn(1.5, 0.9, 0.08, 0.02).move(4.2, -3.3, FLOOR + 0.82), OLD)
	for x in (3.6, 4.8):
		for y in (-3.6, -3.0):
			made.add(beam((x, y, FLOOR), (x, y, FLOOR + 0.84), 0.09, 0.09), OLD)
	made.add(turned([(0.07, 0), (0.13, 0.04), (0.15, 0.1), (0.13, 0.1), (0.05, 0.04)], 10).move(3.9, -3.2, FLOOR + 0.9), Paint('clay'))
	made.add(turned([(0.03, 0), (0.09, 0.02), (0.1, 0.16), (0.08, 0.2)], 9).move(4.4, -3.45, FLOOR + 0.9), Paint('clay', base='#7a6a58'))
	made.add(hewn(1.6, 0.35, 0.46, 0.03).move(4.2, -4.0, FLOOR), OLD)
	set_down(made, barrel(0.55, 0.26, OLD, lid=False), (2.9, 1.0, FLOOR))
	set_down(made, barrel(0.95, 0.34, OLD), (5.0, 3.7, FLOOR))
	set_down(made, crate(0.8, 0.7, 0.6, OLD, 4), (4.0, 3.8, FLOOR), (0, 0, 14))
	made.add(coil(0.42, 0.05, 4).move(-4.7, 3.6, FLOOR), ROPE)
	set_down(made, lantern(0.5, 0.16), (-2.0, -0.2, RIDGE - 2.6))
	made.add(rope((-2.0, -0.2, RIDGE - 0.4), (-2.0, -0.2, RIDGE - 2.6), 0, 0.02, 2), ROPE)
	set_down(made, lantern(0.5, 0.16), (1.9, front - 0.45, 3.0))
	made.add(beam((1.9, front + 0.1, 3.12), (1.9, front - 0.6, 3.12), 0.1, 0.1), BLACK)
	made.point('lamp', (-2.0, -0.2, RIDGE - 2.95))
	made.point('door lamp', (1.9, front - 0.45, 2.65))
	return made


def gate_wheel(name):
	"""The wheel that opens the sea: 3.9 across with its handles, on an axle between two trestles, a drum of chain behind it. `turn`: a man's whole weight, twice round in 12 s; the first half turn is the hardest"""
	made = Thing(name, dense=1.8, reach=0.35, picture=1024)
	hub = (0, 0, 2.12)
	made.add(hewn(3.4, 2.3, 0.22, 0.05).move(0, 0.75, 0), BLACK)
	for y in (0.38, 1.7):
		for side in (-1, 1):
			made.add(beam((side * 1.25, y, 0.1), (side * 0.16, y, 2.35), 0.3, 0.28, chamfer=0.04), BLACK)
		made.add(beam((-0.75, y, 1.0), (0.75, y, 1.0), 0.2, 0.2, chamfer=0.03), BLACK)
		made.add(hewn(0.62, 0.36, 0.6, 0.06).move(0, y, 1.86), IRON)
	made.node('wheel', hub)
	put = lambda shape, paint: made.add(shape.move(*hub), paint, node='wheel')
	oak = Paint('wood', base='#4d3e35', dark='#231d21', pale='#7d6750', grey=0.15)
	worn = Paint('wood', base='#6f5541', dark='#33282a', pale='#a5835f', grey=0.1)
	put(tube([(0, -0.35, 0), (0, 1.95, 0)], 0.15, 12), IRON)
	put(tube([(0, 0.62, 0), (0, 1.45, 0)], 0.46, 16), oak)
	for y in (0.6, 1.47):
		put(tube([(0, y - 0.05, 0), (0, y + 0.05, 0)], 0.64, 16), IRON)
	for k in range(5):
		put(hoop(0.5, 0.05, (0, 0.75 + 0.14 * k, 0), 5, 18, tilt=(90, 0, 0)), BLACK_IRON)
	put(hoop(1.34, 0.12, sides=8, steps=40, tilt=(90, 0, 0)), oak)
	for radius in (1.23, 1.46):
		put(hoop(radius, 0.028, (0, -0.1, 0), 4, 40, tilt=(90, 0, 0)), IRON)
	for k in range(10):
		spoke = turned([(0.08, 0.15), (0.065, 0.3), (0.08, 0.7), (0.06, 1.1), (0.085, 1.3), (0.075, 1.48), (0.05, 1.54), (0.062, 1.72), (0.055, 1.9), (0.02, 1.95)], 9)
		put(spoke.turn(0, 36 * k, 0), worn)
	put(turned([(0.32, -0.12), (0.36, -0.05), (0.36, 0.08), (0.24, 0.16), (0.02, 0.2)], 16).turn(90, 0, 0), IRON)
	# the ratchet that holds it, and its pawl
	put(tube([(0, 0.18, 0), (0, 0.26, 0)], 0.4, 12), IRON)
	for k in range(12):
		put(flat([(0.36, -0.08), (0.54, 0.02), (0.36, 0.1)], 0.08).move(0, 0.22, 0).turn(0, 30 * k, 0), IRON)
	made.add(beam((0.62, 0.22, 1.35), (0.42, 0.22, 1.82), 0.09, 0.08), IRON)
	made.add(chain((-0.5, 1.05, 2.1), (-1.4, 1.05, 0.85), 0.1, 0.28, 0.045), BLACK_IRON)
	keys = [(0, 0), (0.9, 3), (1.6, 10), (2.1, 10), (3.0, 30), (3.4, 30), (4.4, 68), (4.8, 70), (5.8, 122), (6.9, 200), (8.0, 300), (9.2, 430), (10.6, 590), (12.0, 720)]
	# (a turn between two keys goes the short way round: never more than 90 degrees from one to the next)
	fine = []
	for second in np.arange(0, 12.01, 0.25):
		fine.append((round(float(second), 2), (0, float(np.interp(second, [k for k, _ in keys], [a for _, a in keys])), 0)))
	made.clip('turn', wheel=fine)
	return made


# ------------------------------------------------------------------ Low Haven's mill


def dyke_mill(name):
	"""Eleven metres to its cap, tarred boards on a foot of stone. `turn`: its sails, once round. `fall`: what the water does to it, 5 s"""
	made = Thing(name, dense=1.0, reach=1.0, picture=1024, sway={'cloth': (0.05, 3, 12)})
	r = made.r
	sides = 8
	made.add(turned([(2.35, -0.4), (2.25, 1.3), (2.15, 1.9)], 12, seam=True), DRY_STONES)
	made.add(turned([(2.3, 1.85), (2.3, 2.02), (0.1, 2.02)], 12), CAP)
	made.node('body', (0, 0, 1.9))
	low, top, foot, head = 1.95, 1.25, 1.95, 8.0
	on = lambda shape, paint, tint=None: made.add(shape, paint, tint, node='body')
	rows = 17
	for k in range(sides):
		a, b = TAU * k / sides + TAU / 16, TAU * (k + 1) / sides + TAU / 16
		for row in range(rows):
			t = (row + 0.5) / rows
			z, radius = foot + (head - foot) * t, low + (top - low) * t
			if r.random() < 0.04:
				continue
			p, q = (math.cos(a) * radius, math.sin(a) * radius, z), (math.cos(b) * radius, math.sin(b) * radius, z)
			on(beam(p, q, 0.09, (head - foot) / rows * 1.1), BLACK if r.random() > 0.08 else MENDED)
		on(beam((math.cos(a) * (low + 0.02), math.sin(a) * (low + 0.02), foot), (math.cos(a) * (top + 0.02), math.sin(a) * (top + 0.02), head), 0.2, 0.2, chamfer=0.02), OLD)
	on(turned([(1.9, foot + 0.02), (0.02, foot + 0.02)], 8), OLD)
	# (a gallery round it, a door, windows)
	for k in range(16):
		a, b = TAU * k / 16, TAU * (k + 1) / 16
		on(beam((math.cos(a) * 2.45, math.sin(a) * 2.45, 3.5), (math.cos(b) * 2.45, math.sin(b) * 2.45, 3.5), 1.1, 0.09), OLD)
		on(beam((math.cos(a) * 2.9, math.sin(a) * 2.9, 3.5), (math.cos(a) * 2.95, math.sin(a) * 2.95, 4.35), 0.09, 0.09), OLD)
		on(beam((math.cos(a) * 2.95, math.sin(a) * 2.95, 4.35), (math.cos(b) * 2.95, math.sin(b) * 2.95, 4.35), 0.08, 0.08), OLD)
		if k % 2:
			on(beam((math.cos(a) * 1.9, math.sin(a) * 1.9, 2.5), (math.cos(a) * 2.8, math.sin(a) * 2.8, 3.45), 0.13, 0.13), OLD)
	inner = Thing(name)
	door(inner, 0, -1.92, 2.0, 0.9, 1.5, OLD, None, OLD)
	window(inner, 0, -1.52, 5.6, 0.5, 0.6, timber=OLD)
	for part in inner.parts:
		on(part['shape'], part['paint'], part['tint'])
	made.add(beam((-0.5, -2.5, 0), (-0.5, -2.05, 2.0), 0.1, 0.12), OLD)
	made.add(beam((0.5, -2.5, 0), (0.5, -2.05, 2.0), 0.1, 0.12), OLD)
	for k in range(6):
		made.add(beam((-0.5, -2.46 + 0.07 * k, 0.25 + 0.31 * k), (0.5, -2.46 + 0.07 * k, 0.25 + 0.31 * k), 0.2, 0.06), OLD)
	# the cap
	on(turned([(1.5, head - 0.1), (1.55, head + 0.15), (1.42, head + 0.9), (0.95, head + 1.7), (0.35, head + 2.15), (0.02, head + 2.3)], 12, seam=True), SHINGLE)
	hub = (0, -1.95, head + 0.65)
	on(tube([(0, -0.6, hub[2]), (0, -2.3, hub[2])], [0.2, 0.17], 10), IRON)
	made.node('sails', hub, 'body')
	put = lambda shape, paint: made.add(shape.move(*hub), paint, node='sails')
	put(tube([(0, -0.32, 0), (0, 0.1, 0)], 0.32, 10), IRON)
	for k in range(4):
		turn = 45 + 90 * k
		arm = lambda shape: shape.turn(0, turn, 0)
		put(arm(beam((0, -0.1, 0), (0, -0.1, 4.9), 0.2, 0.17, chamfer=0.02)), OLD)
		for j in range(9):
			z = 1.1 + 0.46 * j
			put(arm(beam((-0.14, -0.13, z), (1.15, -0.02, z), 0.06, 0.07)), OLD)
		put(arm(beam((1.12, -0.02, 1.05), (1.12, -0.02, 4.82), 0.06, 0.07)), OLD)
		torn = (0.0, 0.35, 0.08, 0.55)[k]
		sheet = cloth(lambda u, v: (0.1 + 1.02 * u, -0.17 + 0.09 * u - 0.12 * math.sin(math.pi * u) * math.sin(math.pi * v), 1.1 + torn * 3.6 + (3.68 - torn * 3.6) * v), 1.0, 3.6, 4, 8)
		put(arm(sheet), SAIL)
	made.clip('turn', sails=[(second * 1.5, (0, second * 45, 0)) for second in range(9)])
	made.clip(
		'fall',
		body=[(0, (0, 0, 0), (0, 0, 0)), (0.25, (-3, 1, 0), (0, 0, 0)), (0.6, (1, 0, 0), (0, 0, 0)), (1.5, (-2, 2, 0), (0, 0, 0)), (2.0, (-7, 4, 2), (0, -0.1, -0.1)), (2.7, (24, 9, 5), (0.2, -0.5, -0.6)), (3.5, (66, 16, 12), (0.5, -2.0, -1.4)), (4.2, (92, 22, 18), (0.8, -4.2, -2.4)), (5.0, (97, 26, 24), (1.1, -6.4, -3.4))],
		sails=[(0, (0, 0, 0)), (1.5, (0, 50, 0)), (2.7, (0, 35, 0)), (3.5, (0, 60, 0)), (5.0, (0, 75, 0))],
	)
	return made


def storm_tent(name):
	"""The camp's tents (`war.tent`) after a winter in the marsh: grey canvas, one dark sea-green stripe left of the colours"""
	made = tent(name.replace('storm_', ''))
	made.name, made.nodes = name, {name: (None, (0, 0, 0))}
	for part in made.parts:
		part['node'] = name
		paint = part['paint']
		if paint.kind == 'cloth':
			worn = dict(base='#8f8b7e', torn=max(0.12, paint.numbers.get('torn', 0)), dirt=0.95)
			if 'stripe' in paint.numbers:
				worn['stripe'] = '#4d726b'
			if 'hem' in paint.numbers:
				worn['hem'] = '#6a675e'
			part['paint'] = paint(**worn)
	return made


def lantern_city(name):
	"""
	Lantern Harbor from a day's ride off: forty thousand people on a hill in the sea. Terrace over terrace of dark roofs, a light in every
	third, and the great lamp over all of it. It looks to -y. Made a twelfth as large as it is written, as all that stands far off (`far.py`)
	"""
	made = Thing(name, stands=False, foot=-0.5, reach=0.6, picture=2048, grown=GROWN, shine=0.9)
	r = made.r
	step = 0.13

	def hill(x, y):
		whole = 1.25 * math.exp(-(((x - 0.25) / 1.55) ** 2) - ((y - 0.75) / 1.05) ** 2) + 0.42 * math.exp(-(((x + 1.7) / 0.8) ** 2) - ((y - 0.5) / 0.7) ** 2)
		return 0.16 + math.floor(whole / step) * step

	made.add([crag((3.2, 1.5, 0.75), 91, (0, 0.55, -0.15), 420, 0.14), crag((1.9, 1.2, 1.0), 92, (0.3, 0.85, 0.35), 260, 0.14), crag((1.1, 0.8, 0.7), 93, (-1.8, 0.6, 0.05), 160, 0.14)], CITY_ROCK)
	quay = [(-3.0, 0.5, 0.02), (-2.5, -0.35, 0.02), (-1.2, -0.78, 0.02), (0.3, -0.88, 0.02), (1.7, -0.68, 0.02), (2.8, 0.1, 0.02), (3.1, 0.7, 0.02)]
	made.add(rampart(quay, 0.24, 0.06), CITY_WALL)
	made.add([tower(0.1, 0.42, at, 7) for at in quay], CITY_WALL)
	inner = [(-1.35, 0.42), (-0.7, 0.05), (0.3, -0.06), (1.2, 0.1), (1.75, 0.5)]
	made.add(rampart([(x, y, hill(x, y) - 0.05) for x, y in inner], 0.3, 0.05), CITY_WALL)
	made.add([tower(0.075, 0.5, (x, y, hill(x, y)), 7) for x, y in inner], CITY_WALL)
	lit, walls, roofs = [], [], []
	taken = []
	for _ in range(2600):
		x, y = r.uniform(-2.8, 2.9), r.uniform(-0.72, 1.7)
		if (x / 2.95) ** 2 + ((y - 0.5) / 1.3) ** 2 > 1 or any(abs(x - a) < 0.15 and abs(y - b) < 0.115 for a, b in taken) or len(taken) >= 340:
			continue
		if (x - 0.3) ** 2 + (y - 0.8) ** 2 < 0.05:
			continue
		taken.append((x, y))
		z = hill(x, y)
		wide, tall = r.uniform(0.13, 0.24), r.uniform(0.1, 0.24)
		wall, roof = gabled(wide, r.uniform(0.11, 0.17), tall, r.uniform(0.08, 0.15), (x, y, z), r.choice((0, 0, 90)) + r.uniform(-14, 14))
		walls.append(wall)
		roofs.append(roof)
		for _ in range(r.choice((0, 1, 1, 2))):
			lit.append((x + r.uniform(-0.05, 0.05), y - 0.13, z + r.uniform(0.04, tall)))
	made.add(walls, CITY_PLASTER).add(roofs, CITY_ROOF)
	for x, y, radius, high in ((-1.7, 0.5, 0.08, 0.75), (-0.5, 0.6, 0.09, 0.62), (1.05, 0.55, 0.1, 0.8), (1.5, 0.9, 0.07, 0.6), (0.75, 1.1, 0.08, 0.7), (-1.1, 0.2, 0.06, 0.5)):
		z = hill(x, y)
		made.add(tower(radius, high, (x, y, z), 8), CITY_WALL).add(spire(radius, radius * 3.4, (x, y, z + high), 8), CITY_ROOF)
		lit += [(x, y - radius * 1.05, z + high * share) for share in (0.45, 0.72)]
	# the ships' masts at the quay
	for _ in range(16):
		x = r.uniform(-2.2, 2.3)
		made.add(tube([(x, -1.05 + abs(x) * 0.13, -0.1), (x + 0.01, -1.05 + abs(x) * 0.13, r.uniform(0.3, 0.52))], 0.008, 3), CITY_WALL)
	points, faces = [], []
	for x, y, z in lit:
		first, half = len(points), r.uniform(0.012, 0.02)
		points += [(x - half, y, z), (x + half, y, z), (x + half, y, z + half * 2.4), (x - half, y, z + half * 2.4)]
		faces.append((first, first + 1, first + 2, first + 3))
	made.add(Shape(points, faces), LAMP)
	# the great lamp
	foot = hill(0.3, 0.8)
	made.add(turned([(0.3, -0.1), (0.24, 0.35), (0.17, 0.5), (0.13, 1.35), (0.2, 1.42), (0.2, 1.48), (0.01, 1.48)], 12, seam=True).move(0.3, 0.8, foot), CITY_WALL)
	made.add(ball(0.14, 2).move(0.3, 0.8, foot + 1.6), LAMP)
	for k in range(6):
		a = TAU * k / 6
		made.add(tube([(0.3 + 0.17 * math.cos(a), 0.8 + 0.17 * math.sin(a), foot + 1.46), (0.3 + 0.15 * math.cos(a), 0.8 + 0.15 * math.sin(a), foot + 1.78)], 0.014, 4), IRON)
	made.add(spire(0.17, 0.3, (0.3, 0.8, foot + 1.76), 12), CITY_ROOF)
	return made


# ------------------------------------------------------------------ what the sea throws out of the gate


def gate_burst(name):
	"""
	The boards nailed across the leaves of `sea_gate`, and what is torn out of them. It stands where the gate stands and its clip `burst` begins
	with the gate's `open`: three fly off one by one while it holds, all the others when it gives, at 3.2 to 3.9 s
	"""
	made = Thing(name, dense=1.0, picture=512, stands=False)
	r = made.r
	moves = {}
	for k in range(34):
		early = k < 3
		long = r.uniform(1.1, 3.4) if k % 3 else r.uniform(0.35, 0.9)
		wide, thick = r.uniform(0.16, 0.4), r.uniform(0.05, 0.14)
		x, z = r.uniform(-5.2, 5.2), r.uniform(1.0, 7.0)
		if early:
			x, z, long, wide = (-0.6, 0.9, -2.4)[k], (3.1, 4.9, 2.0)[k], (1.6, 1.3, 1.9)[k], 0.3
		node = f'board {k}'
		made.node(node, (x, 1.0, z))
		made.add(beam((x - long / 2, 1.0, z), (x + long / 2, 1.0, z + r.uniform(-0.1, 0.1)), wide, thick, chamfer=0.02), r.choice((OLD, BLACK, MENDED)), node=node)
		goes = (1.3, 1.95, 2.6)[k] if early else 3.2 + 0.7 * abs(x) / 5.2 * r.uniform(0.6, 1.0)
		out, up, aside = r.uniform(8, 17), r.uniform(1.5, 8.5), x * r.uniform(0.1, 0.55) + r.uniform(-1.5, 1.5)
		spin = [r.uniform(-1, 1) * 420 for _ in range(3)]
		tilt = r.uniform(-14, 14)
		keys = [(0, (0, tilt, 0), (0, 0, 0)), (round(goes, 2), (0, tilt, 0), (0, 0, 0))]
		second, fell = 0.0, False
		while not fell and second < 3:
			second += 0.12
			drop = z + up * second - 4.9 * second ** 2
			fell = drop < 0.1
			keys.append((round(goes + second, 2), tuple(tilt * (i == 1) + spin[i] * second for i in range(3)), (aside * second, -out * second, max(drop, 0.1) - z)))
		moves[node.replace(' ', '__')] = keys + [(7.0, keys[-1][1], keys[-1][2])]
	made.clip('burst', **moves)
	return made


THINGS = {
	'gate_burst': gate_burst,
	**{f'dyke_face_{k}': dyke_face for k in (1, 2, 3)}, **{f'dyke_piles_{k}': dyke_piles for k in (1, 2, 3)},
	'sea_gate': sea_gate, 'gate_house': gate_house, 'wall_gate': wall_gate, 'gate_wheel': gate_wheel, 'dyke_mill': dyke_mill, 'lantern_city': lantern_city, 'storm_tent_1': storm_tent, 'storm_tent_2': storm_tent,
}
