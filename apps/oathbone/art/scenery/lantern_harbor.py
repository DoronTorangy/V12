"""
Lantern Harbor as it falls (chapter 5): terraced houses, the fish market, a bridge, quays, the terraces' own walls, the palace, a ship at her ropes, and the
great lamp that goes into the sea. Each in steps: whole, `_burning`, `_ruin`. Houses stand side by side along x, 5.4 m each.
"""
import math

import numpy as np

from coast import SHIP, planked
from farms import DARK, DIM, FIRE, Home, burning, step
from gallowmere import battered, facade
from ruin_stuffs import *
from ruin_stuffs import ASHES, BLACK, BOARDS, BURNT, COALS, HEMP, MIRE, RUST, STONE, WOOD
from shapes import TAU, Shape, ball, beam, box, cloth, curve, flat, hewn, hoop, joined, melded, rock, rope, tube, turned, unit, vec
from parts import barrel, chain, crate, lantern
from paints import Paint

STEPS = ('', '_burning', '_ruin')
# the harbour's own: pale lime and sea-grey stone, slates gone green, shutters the blue of its flag, all of it weathered
LIME = Grim('grim_plaster', base='#b3ab99', dark='#7a7264', under='#6f6257', gone=0.32, drain=0.2, foot=0.7, streak=0.9, mould=0.15)
SALT_LIME = Grim('grim_plaster', base='#8fa09f', dark='#5a6a6c', under='#6f6257', gone=0.3, drain=0.2, foot=0.7, streak=0.9, mould=0.15)
ROSE_LIME = Grim('grim_plaster', base='#a98e7c', dark='#6e594d', under='#6f6257', gone=0.32, drain=0.2, foot=0.7, streak=0.9, mould=0.15)
SEA_WALL = Grim('grim_masonry', base='#7f8482', dark='#494f54', pale='#aaa99e', wide=0.68, high=0.32, gap=0.024, mortar='#3a3b3b', mould=0.35, streak=0.8, drain=0.15)
WET_WALL = Grim('grim_masonry', base='#646c6c', dark='#363d42', pale='#8a8f88', wide=0.8, high=0.38, gap=0.026, mortar='#2d3031', mould=0.7, streak=0.8, drain=0.15, foot=0.0)
SEA_BLOCK = Grim('grim_stone', base='#83868a', dark='#4a5058', pale='#b0aea4', size=0.7, mould=0.3, drain=0.15)
SEA_SLATE = Grim('grim_shingles', base='#54696e', dark='#2f3c45', pale='#809597', wide=0.30, high=0.26, drain=0.15, mould=0.45, foot=0.0, streak=0.4)
HARBOR_BLUE = Grim('grim_wood', base='#43666b', dark='#26393f', pale='#6d8e8e', grey=0.35, drain=0.15, foot=0.0, mould=0.0)
FLOOR = Grim('grim_masonry', base='#77797a', dark='#45494e', pale='#9d9c94', wide=0.9, high=0.6, gap=0.03, mortar='#34363a', mould=0.35, streak=0.0, foot=0.0)


def wall_lamp(made, home, side, at, z, lit=True):
	"""A lamp on its bracket by a door: the city's sign"""
	start, end, turn, _ = home.sides()[side]
	middle = vec((start[0] + end[0]) / 2, (start[1] + end[1]) / 2, 0)
	parts = [(tube([(at, -0.12, z + 0.5), (at, -0.55, z + 0.62), (at, -0.62, z + 0.5)], 0.025, 5), BLACK)]
	for shape, paint in lantern(0.46, 0.14):
		parts.append((shape.move(at, -0.62, z), paint if lit or paint.kind != 'lamp' else DARK))
	for shape, paint in parts:
		made.add(shape.turn(0, 0, turn).move(*middle), paint)


def harbor_house(name):
	"""1: lime over a stone shop floor, its upper floor jutting out; 2: of sea stone, a window in its roof; 3: narrow and tall, its gable to the street, a hoist"""
	state, which = step(name), int(name.split('_')[2])
	made = Bleak(name, dense=0.85, reach=0.7, picture=1024)
	r = made.r
	upper = {1: LIME, 2: SEA_WALL, 3: SALT_LIME}[which]
	if which == 3:
		inner = Bleak(name, dense=0.85)
		home = Home(inner, state, 6.6, 5.2, 7.4, 3.3, upper, SEA_SLATE, 63, base=0.4, eaves=0.25, columns=12, rows=9, thick=0.07, sag=0.10, holes=([(0.6, 0.4, 0.3, 0.42)], [(0.35, 0.35, 0.26, 0.42), (0.85, 0.7, 0.14, 0.25)]))
	else:
		inner = made
		home = Home(made, state, 5.4, 6.4, (6.2, 5.6)[which - 1], (3.4, 3.2)[which - 1], upper, SEA_SLATE, 60 + which, base=0.4, eaves=0.45, columns=11, rows=10, thick=0.07, sag=0.10, holes=([(0.62, 0.4, 0.28, 0.42)], [(0.35, 0.35, 0.3, 0.42), (0.9, 0.8, 0.14, 0.2)]))
	home.foot()
	home.walls(0.14, 0.8, fallen=(0,) if which != 2 else (2,))
	front = 3 if which == 3 else 0
	stories = 3 if which == 3 else 2
	if which != 2:
		home.timbers(1.35, True)
	if which == 1 and state < 2:
		# the shop floor of stone, stepped forward, a beam on brackets over it
		inner.add(hewn(5.4, 0.42, 2.7, 0.03).move(0, -3.3, 0.0), SEA_WALL if state == 0 else burning(SEA_WALL, 0.5, 1.2, 0.0))
		inner.add(timber((-2.75, -3.62, 2.86), (2.75, -3.62, 2.86), 0.24, 0.26, 640, 4, 0.03), home.wood)
		for x in (-2.4, -0.8, 0.8, 2.4):
			inner.add(timber((x, -3.5, 2.15), (x, -3.78, 2.8), 0.14, 0.16, int(x * 9), 2, 0.01), home.wood)
	ahead = -0.42 if which == 1 else 0.0

	def opening(side, at, z, wide, high, kind='window', open_=False):
		first = len(inner.parts)
		home.opening(side, at, z, wide, high, kind, open_)
		if side == front and ahead and z < 2.5 and state < 2:
			for part in inner.parts[first:]:
				part['shape'] = part['shape'].move(0, ahead, 0)
		if state == 0:
			for part in inner.parts[first:]:
				if part['paint'] is BOARDS:
					part['paint'] = HARBOR_BLUE

	opening(front, -1.25 if which != 3 else 0.9, 0.3, 1.05, 2.05, 'door')
	opening(front, 1.05 if which != 3 else -1.0, 1.0, 1.3 if which != 3 else 0.9, 1.15, open_=True)
	for level in range(1, stories):
		z = {1: 3.6, 2: 3.35, 3: 1.0 + 2.55 * level}[which]
		for k, at in enumerate((-1.5, 0.25, 1.75) if which != 3 else (-1.25, 1.25)):
			opening(front, at, z, 0.72, 1.15, open_=(k + level + which) % 2 == 0)
			opening((front + 2) % 4, at, z, 0.7, 1.05, open_=(k + level) % 3 == 0)
	if which == 3:
		opening(front, 0.0, 7.75, 0.8, 1.2, open_=True)
		opening(1, 0.0, 7.75, 0.7, 0.9)
	home.chimney(*((1.75, 1.0) if which != 3 else (2.0, -1.2)), 0.8, 0.8)
	home.rafters(8, 0.45)
	if state < 2:
		home.roof(0.15 if state == 0 else 0.9, 1 if which != 2 else 0)
	home.wreckage(12, 0.7, 20)
	if which == 2 and state < 2:
		# a window in the roof
		dormer = [(facade([(-0.75, 0), (0.75, 0), (0.75, 1.15), (0, 1.75), (-0.75, 1.15)], 0.12).move(0, -2.45, 6.25), upper if state == 0 else home.wall_paint)]
		dormer.append((hewn(0.7, 0.08, 0.9, 0.01).move(0, -2.53, 6.4), DIM if state == 0 else FIRE))
		for side in (-1, 1):
			dormer.append((beam((side * 0.42, -2.58, 6.3), (side * 0.42, -2.58, 7.4), 0.11, 0.12), home.wood))
			dormer.append((flat([(0, 0), (1.05, 0), (1.05, 0.08), (0, 0.08)], 2.0).turn(0, 38 * side + (0 if side > 0 else 180), 0).move(0, -1.65, 8.08), SEA_SLATE if state == 0 else burning(SEA_SLATE, 0.7, 5, 0.4)))
		dormer.append((beam((-0.62, -2.58, 6.27), (0.62, -2.58, 6.27), 0.16, 0.1), home.wood))
		for shape, paint in dormer:
			made.add(shape, paint)
	if which == 3 and state < 2:
		inner.add(timber((-2.9, 0, 9.35), (-4.45, 0, 9.45), 0.2, 0.22, 650, 2, 0.02), home.wood)
		inner.add(tube([(-4.25, 0, 9.35), (-4.25, 0.02, 6.6)], 0.022, 5), HEMP)
		for shape, paint in crate(0.62, 0.62, 0.55, seed=4):
			inner.add(shape.move(-4.25, 0, 6.0), BOARDS)
	if state == 0:
		wall_lamp(inner, home, front, -0.45 if which != 3 else 0.0, 2.25, True)
		if ahead:
			for part in inner.parts[-8:]:
				if part['shape'].points[:, 2].min() > 2.0 and part['shape'].points[:, 1].max() < -3.0:
					part['shape'] = part['shape'].move(0, ahead, 0)
	if which == 3:
		for part in inner.parts:
			made.parts.append({**part, 'shape': part['shape'].turn(0, 0, 90)})
	# the step, a barrel or crates beside it
	y = -home.wide / 2 if which == 3 else -home.deep / 2
	made.add(hewn(1.5, 0.6, 0.2, 0.04).rough(0.02, 0.4, which).move(-1.25 if which != 3 else -0.9, y - 0.5 + ahead, 0), SEA_BLOCK)
	if state < 2:
		for shape, paint in barrel(0.9, 0.32):
			made.add(shape.move(2.1, y - 0.55 + ahead, 0), grim(paint) if state == 0 else BURNT)
	return made


def fish_market(name):
	"""An open hall, 11 by 7, on eight pillars of stone, tables under it"""
	state = step(name)
	made = Bleak(name, dense=0.75, reach=0.9, picture=1024)
	r = made.r
	home = Home(made, state, 11.0, 7.0, 3.6, 3.5, BOARDS, SEA_SLATE, 66, base=0.3, eaves=0.7, columns=17, rows=10, thick=0.08, sag=0.18, holes=([(0.5, 0.45, 0.22, 0.42), (0.9, 0.7, 0.1, 0.3)], [(0.25, 0.4, 0.2, 0.42), (0.7, 0.6, 0.18, 0.3)]))
	made.add(foundation_floor(11.6, 7.6, 0.3), FLOOR if state == 0 else FLOOR(char=0.5, char_from=-0.5))
	for k, x in enumerate((-5.2, -1.75, 1.75, 5.2)):
		for side in (-1, 1):
			high = 3.3 if state < 2 or (k + side) % 3 == 0 else r.uniform(0.6, 2.2)
			made.add(hewn(0.95, 0.95, 0.4, 0.06).move(x, side * 3.1, 0.28), SEA_BLOCK)
			made.add(hewn(0.66, 0.66, high - 0.6, 0.08).rough(0.03, 0.5, k * 3 + side).move(x, side * 3.1, 0.66), SEA_WALL if state == 0 else burning(SEA_WALL, 0.6, 0.5, 0.0))
			if state < 2:
				made.add(hewn(0.95, 0.95, 0.3, 0.06).move(x, side * 3.1, high), SEA_BLOCK)
				for way in (-1, 1):
					if abs(x + way * 1.2) < 5.4:
						made.add(timber((x, side * 3.1, 3.0), (x + way * 1.1, side * 3.1, 3.75), 0.16, 0.18, k * 5 + way + 700, 2, 0.02), home.wood)
	if state < 2:
		for side in (-1, 1):
			made.add(timber((-5.7, side * 3.1, 3.78), (5.7, side * 3.1, 3.78), 0.32, 0.34, 710 + side, 6, 0.04), home.wood)
			inner = [each.turn(0, 0, 90 * side).move(side * 5.4, 0, 3.75) for each in gable_boards(3.3, 3.2, 17)]
			made.add([shape for k, shape in enumerate(inner) if state == 0 or k % 4], HARBOR_BLUE if state == 0 else burning(BOARDS, 1.0, 0, 0.5))
		for x in (-5.2, -1.75, 1.75, 5.2):
			made.add(timber((x, -3.2, 3.85), (x, 3.2, 3.85), 0.26, 0.28, int(x * 9), 4, 0.03), home.wood)
	home.rafters(13, 0.4)
	if state < 2:
		home.roof(0.2 if state == 0 else 1.0, 2)
	home.wreckage(18, 0.7, 24)
	for k in range(4):
		x, y = -3.4 + 2.3 * k, (-0.9 if k % 2 else 1.0)
		if state == 2 and k % 2:
			continue
		wood = BOARDS if state == 0 else BURNT
		table = [beam((-0.95, -0.4 + 0.27 * j, 0.85), (0.95, -0.4 + 0.27 * j, 0.85), 0.25, 0.06, seed=j) for j in range(4)] + [beam((a, b, 0), (a, b, 0.84), 0.09, 0.09) for a in (-0.8, 0.8) for b in (-0.35, 0.35)]
		made.add([each.move(x, y, 0.3) for each in table], wood)
		if state == 0:
			fish = [melded([ball((0.24, 0.045, 0.075), 2), flat([(0.2, 0), (0.33, 0.09), (0.30, 0), (0.33, -0.09)], 0.02)], 0.02, 70, 1).turn(78, 0, r.uniform(-20, 20)).move(x - 0.65 + 0.3 * j, y + r.uniform(-0.2, 0.2), 1.23) for j in range(5)]
			made.add(fish, Paint('hide', base='#7f8d94', dark='#48545e', pale='#b9c2c2'))
	if state == 0:
		for x in (-3.4, 0, 3.4):
			for shape, paint in lantern(0.6, 0.18):
				made.add(shape.move(x, -3.1, 2.75), paint)
			made.add(tube([(x, -3.1, 3.3), (x, -3.1, 3.7)], 0.02, 4), BLACK)
	return made


def gable_boards(half, high, count):
	made = []
	for k in range(count):
		x = -half + 2 * half * (k + 0.5) / count
		made.append(beam((x, 0, 0), (x, 0, high * (1 - abs(x) / half) + 0.1), 2 * half / count - 0.015, 0.05, seed=k))
	return made


def foundation_floor(wide, deep, high):
	"""A floor of flags with its edge"""
	x, y = wide / 2, deep / 2
	points = [(-x, -y, high), (x, -y, high), (x, y, high), (-x, y, high)]
	lies = [(a, b, 0) for a, b, _ in points]
	faces = [(0, 1, 2, 3)]
	corners = [(-x, -y), (x, -y), (x, y), (-x, y)]
	for k in range(4):
		(ax, ay), (bx, by) = corners[k], corners[(k + 1) % 4]
		first = len(points)
		long = math.hypot(bx - ax, by - ay)
		points += [(ax, ay, 0), (bx, by, 0), (bx, by, high), (ax, ay, high)]
		lies += [(0, 20, 0), (long, 20, 0), (long, 20 + high, 0), (0, 20 + high, 0)]
		faces.append((first, first + 1, first + 2, first + 3))
	return Shape(points, faces, lies)


def town_bridge(name):
	"""
	Two arches, 16 along x, 5 wide, its road flat at 0.5 so that units cross it (`bridge`, `y: 0.5`), 4 m down to its feet, lamps on its walls.
	`_burning` is cracked, one wall gone; of a ruin the two ends stand and the pier
	"""
	state = step(name)
	made = Bleak(name, dense=0.75, reach=0.9, picture=1024, stands=False, foot=-4.0)
	r = made.r
	road, low, half = 0.5, -4.0, 8.0

	def under(x):
		off = abs(abs(x) - 3.9)
		return low + 3.7 * math.sqrt(max(0.0, 1 - (off / 3.0) ** 2)) if off < 3.0 else low

	columns = 44
	xs = [-half + 2 * half * k / columns for k in range(columns + 1)]
	stands = lambda x: state < 2 or abs(x) > 5.6 + 0.3 * math.sin(x * 9) or abs(x) < 1.1
	for side in (-1, 1):
		points, lies, faces = [], [], []
		for x in xs:
			points += [(x, side * 2.5, under(x)), (x, side * 2.5, road)]
			lies += [(x + 20, under(x) + 4, 0), (x + 20, road + 4, 0)]
		for k in range(columns):
			if stands((xs[k] + xs[k + 1]) / 2):
				faces.append((2 * k, 2 * k + 2, 2 * k + 3, 2 * k + 1) if side < 0 else (2 * k + 1, 2 * k + 3, 2 * k + 2, 2 * k))
		made.add(Shape(points, faces, lies), SEA_WALL if state == 0 else SEA_WALL(char=0.35, char_from=-2.0))
	points, lies, faces = [], [], []
	for x in xs:
		points += [(x, -2.5, under(x)), (x, 2.5, under(x))]
		lies += [(x * 1.4, 0, 0), (x * 1.4, 5, 0)]
	top_points, top_lies, top_faces = [], [], []
	for x in xs:
		top_points += [(x, -2.5, road), (x, 2.5, road)]
		top_lies += [(x, 0, 0), (x, 5, 0)]
	for k in range(columns):
		if stands((xs[k] + xs[k + 1]) / 2):
			faces.append((2 * k + 1, 2 * k + 3, 2 * k + 2, 2 * k))
			top_faces.append((2 * k, 2 * k + 2, 2 * k + 3, 2 * k + 1))
	made.add(Shape(points, faces, lies), WET_WALL)
	made.add(Shape(top_points, top_faces, top_lies), FLOOR)
	if state == 2:
		for x, way in ((-5.7, 1), (5.7, -1), (1.1, 1), (-1.1, -1)):
			made.add(stub((x, -2.5), (x, 2.5), 0.5, broken_top(road - under(x) + 0.1, road - under(x) - 0.5, int(x * 9)), None, int(x * 7) + 9).move(0, 0, under(x)), SEA_WALL)
	# the ring of each arch, the pier's cutwater
	for middle in (-3.9, 3.9):
		for k in range(13):
			angle = math.pi * (k + 0.5) / 13
			x, z = middle - math.cos(angle) * 3.18, low + math.sin(angle) * 3.9
			if not stands(x) or state == 1 and middle > 0 and k in (8, 9):
				continue
			for side in (-1, 1):
				made.add(hewn(0.72, 0.24, 0.44, 0.04).move(0, 0, -0.22).turn(0, math.degrees(angle) - 90, 0).move(x, side * 2.54, z), SEA_BLOCK)
	for side in (-1, 1):
		wedge = flat([(-0.95, 0), (0.95, 0), (0.95, 3.4), (-0.95, 3.4)], 0.6, 0.04).move(0, side * 2.6, low)
		points = wedge.points.copy()
		points[:, 0] *= np.where(np.sign(points[:, 1]) * np.abs(points[:, 1]) * side > 2.6, 0.35, 1)
		made.add(Shape(points, wedge.faces, wedge.lies), WET_WALL)
	# parapets with lamps
	for side in (-1, 1):
		spans = {0: [(-8, 8)], 1: [(-8, 0.4), (5.2, 8)] if side < 0 else [(-8, -5.2), (-2.4, 8)], 2: [(-8, -6.1), (6.2, 8)]}[state]
		for a, b in spans:
			made.add(stub((a, side * 2.3), (b, side * 2.3), 0.34, (lambda s: 0.85) if state == 0 else broken_top(0.88, 0.45, int(a * 9)), 6 if state == 0 else None, int(a * 5) + side, 0.015).move(0, 0, road), SEA_WALL)
			if state == 0:
				made.add(hewn(b - a, 0.5, 0.14, 0.03).rough(0.015, 0.5, 3).move((a + b) / 2, side * 2.3, road + 0.83), SEA_BLOCK)
		for x in (-7.4, 0, 7.4):
			if state == 2 and x == 0:
				continue
			made.add(hewn(0.6, 0.6, 1.25, 0.05).rough(0.02, 0.4, int(x)).move(x, side * 2.3, road), SEA_BLOCK)
			if state == 0 or (state == 1 and x < 0):
				made.add(tube([(x, side * 2.3, road + 1.2), (x, side * 2.3, road + 2.5)], [0.06, 0.045], 6), BLACK)
				for shape, paint in lantern(0.62, 0.19):
					made.add(shape.move(x, side * 2.3, road + 2.45), paint if state == 0 or paint.kind != 'lamp' else DARK)
	if state:
		at = 3.9 if state == 1 else 0
		rubble(made, 16 if state == 1 else 34, (at - 2.6, at + 2.6) if state == 1 else (-6.5, 6.5), (-3.2, 3.2), SEA_BLOCK, (0.3, 0.95), 0.0, 3)
		for part in made.parts[-(16 if state == 1 else 34) :]:
			part['shape'] = part['shape'].move(0, 0, low + 0.2)
	return made


def lamp_tower(name):
	"""
	The great lamp of the harbour, 27 m: a foot of sea stone, a shaft with an outer stair winding round it, a crown of iron with a lamp as high as three
	men. Point `lamp`. `_burning`: struck, split down its side, its lamp askew; `_ruin`: seven metres of it. `lamp_tower_head` lies in the sea after
	"""
	state = step(name)
	made = Bleak(name, dense=0.55, reach=1.4, picture=2048)
	r = made.r
	near = lambda u, a: abs((u - a + 0.5) % 1 - 0.5)
	foot = [(4.9, 0.0), (4.6, 1.2), (4.35, 2.4), (4.2, 3.2)]
	made.add(turned(foot, 28, seam=True), WET_WALL)
	made.add(turned([(4.15, 3.1), (4.45, 3.2), (4.45, 3.5), (3.2, 3.55)], 28), SEA_BLOCK)
	low, high = 3.4, 20.5
	radius = lambda z: 3.25 - 1.15 * ((z - low) / (high - low)) ** 0.8
	rows = 26
	profile = [(radius(z), z) for z in np.linspace(low, high, rows + 1)]
	if state == 0:
		gone = None
	elif state == 1:
		split = lambda v: 0.80 + 0.03 * math.sin(v * 22) + 0.02 * math.sin(v * 51)
		gone = lambda u, v: near(u, split(v)) < 0.030 + 0.05 * max(0, v - 0.3) and v > 0.18 or (near(u, 0.72) / 0.11) ** 2 + ((v - 0.62) / 0.09) ** 2 < 1
	else:
		gone = lambda u, v: v > 0.16 + 0.13 * math.sin(u * 6.28 + 0.8) + 0.03 * math.sin(u * 44)
	wall = SEA_WALL(foot=0.0) if state == 0 else SEA_WALL(foot=0.0, char=0.45, char_from=6.0 if state == 1 else -1.0)
	made.add(shell(profile, 28, gone, 0.75, 720 + state), wall)
	top = high if state < 2 else low + 3.4
	# bands of pale stone, windows between them, the stair that winds up outside
	for z in (7.6, 11.8, 16.0):
		if z < top and state == 0:
			made.add(turned([(radius(z) - 0.05, z), (radius(z) + 0.18, z + 0.05), (radius(z) + 0.18, z + 0.32), (radius(z) - 0.05, z + 0.4)], 28), SEA_BLOCK)
	count = 58
	for k in range(count):
		z = low + 0.1 + (14.6 * k / count)
		if z > top - 0.6 or state == 1 and 30 < k < 38:
			continue
		angle = -math.pi / 2 + TAU * 1.35 * k / count
		out = radius(z) + 0.42
		made.add(hewn(1.0, 0.52, 0.3, 0.03).turn(0, 0, math.degrees(angle)).move(math.cos(angle) * out, math.sin(angle) * out, z), SEA_BLOCK)
		if k % 4 == 0:
			made.add(tube([(math.cos(angle) * (out + 0.42), math.sin(angle) * (out + 0.42), z + 0.25), (math.cos(angle) * (out + 0.44), math.sin(angle) * (out + 0.44), z + 1.25)], 0.03, 5), BLACK)
	if state == 0:
		rail = [(math.cos(a) * (radius(z) + 0.86), math.sin(a) * (radius(z) + 0.86), z + 1.25) for a, z in ((-math.pi / 2 + TAU * 1.35 * k / 40, low + 0.1 + 14.6 * k / 40) for k in range(40))]
		made.add(tube(rail, 0.03, 4), BLACK)
	for k, (a, z) in enumerate(((-1.3, 6.0), (-2.2, 9.6), (-0.9, 13.6), (-1.7, 17.8), (0.6, 9.8), (2.4, 13.0))):
		if z > top or state == 1 and k in (2,):
			continue
		x, y = math.cos(a) * (radius(z) + 0.0), math.sin(a) * (radius(z) + 0.0)
		made.add(hewn(0.55, 0.14, 1.25, 0.02).turn(0, 0, math.degrees(a) + 90).move(x, y, z), DIM if state == 0 else FIRE if state == 1 else DARK)
		for side in (-1, 1):
			made.add(hewn(0.2, 0.3, 1.5, 0.03).move(side * 0.38, 0, 0).turn(0, 0, math.degrees(a) + 90).move(x, y, z - 0.1), SEA_BLOCK)
		made.add(hewn(1.05, 0.36, 0.22, 0.03).turn(0, 0, math.degrees(a) + 90).move(x, y, z + 1.3), SEA_BLOCK)
	made.add(facade([(-0.75, 0), (0.75, 0), (0.75, 1.9), (0.4, 2.45), (0, 2.6), (-0.4, 2.45), (-0.75, 1.9)], 0.2).move(0, -4.5, 0.25), HARBOR_BLUE if state == 0 else BURNT)
	for k in range(4):
		made.add(hewn(2.6 - 0.15 * k, 0.5, 0.22 * (k + 1) * 0.5, 0.03).move(0, -5.95 + 0.42 * k, 0), SEA_BLOCK)
	if state < 2:
		head = lamp_head(state == 0)
		for shape, paint, material in head:
			placed = shape if state == 0 else shape.turn(-7, 9, 0).move(-0.45, -0.25, -0.35)
			made.add(placed.move(0, 0, high), paint, material=material)
		if state == 0:
			made.point('lamp', (0, 0, high + 3.0))
	else:
		made.add(heap(12.0, 11.0, 1.5, 725, lumps=0.5), SEA_BLOCK(size=0.5))
		rubble(made, 60, (-6.4, 6.4), (-6.4, 6.0), SEA_BLOCK, (0.3, 1.3), 1.4, 3)
		for k in range(8):
			angle, long = r.uniform(0, math.pi), r.uniform(2.0, 4.0)
			x, y = r.uniform(-2.6, 2.6), r.uniform(-3.5, 2.0)
			made.add(timber((x - math.cos(angle) * long / 2, y - math.sin(angle) * long / 2, 1.0), (x + math.cos(angle) * long / 2, y + math.sin(angle) * long / 2, r.uniform(1.5, 4.0)), 0.26, 0.26, 730 + k, 2, 0.04, jag=0.4), BURNT)
	for k in range(11):
		angle = TAU * k / 11 + 0.3
		if math.sin(angle) < -0.85:
			continue
		made.add(rock((1.5, 1.2, 1.0), 740 + k, triangles=90).move(math.cos(angle) * 5.5, math.sin(angle) * 5.4, -0.2), SEA_BLOCK(mould=0.7))
	return made


def lamp_head(lit=True):
	"""The great lamp, its floor at 0: a gallery on brackets, a cage of iron, glass 4 m high, a roof with a spire. (shape, paint, material)"""
	parts = []
	add = lambda shape, paint, material=None: parts.append((shape, paint, material))
	add(turned([(2.05, -1.1), (2.5, -0.5), (3.35, -0.05), (3.4, 0.25), (0.2, 0.3)], 24), SEA_BLOCK)
	for k in range(12):
		angle = TAU * k / 12
		x, y = math.cos(angle), math.sin(angle)
		add(hewn(0.9, 0.3, 0.75, 0.06).turn(0, 0, math.degrees(angle)).move(x * 2.65, y * 2.65, -0.9), SEA_BLOCK)
		add(tube([(x * 3.2, y * 3.2, 0.2), (x * 3.22, y * 3.22, 1.35)], 0.045, 5), BLACK)
		add(tube(curve([(x * 2.05, y * 2.05, 0.25), (x * 2.3, y * 2.3, 2.6), (x * 2.0, y * 2.0, 4.6), (x * 1.75, y * 1.75, 5.2)], 2), 0.085, 5), BLACK)
	for z, size, thick in ((0.8, 3.2, 0.035), (1.35, 3.22, 0.05), (1.6, 2.18, 0.05), (3.2, 2.26, 0.05), (4.7, 1.98, 0.06)):
		add(hoop(size, thick, (0, 0, z), 5, 24), BLACK)
	add(turned([(1.55, 0.4), (1.85, 1.2), (1.98, 2.6), (1.8, 4.0), (1.5, 4.9)], 16), Paint('lamp') if lit else FIRE, 'lamp' if lit else None)
	add(turned([(1.7, 0.25), (1.72, 0.55), (1.5, 0.6)], 16), RUST)
	add(turned([(2.55, 5.0), (2.65, 5.12), (2.1, 5.7), (1.35, 6.4), (0.75, 7.4), (0.35, 8.6), (0.1, 9.6)], 16), SEA_SLATE)
	add(turned([(0.0, 4.98), (2.55, 5.0)], 16), BLACK)
	add(tube([(0, 0, 9.4), (0, 0, 10.4), (0, 0, 11.4)], [0.10, 0.06, 0.008], 6), BLACK)
	add(ball(0.24, 2).move(0, 0, 10.0), Paint('brass', base='#8c7a50', dark='#4a402e', pale='#b8a878'))
	return parts


def lamp_tower_head(name):
	"""The great lamp where it fell: on its side, half under water (its origin the water line), its light out"""
	made = Bleak(name, dense=0.6, reach=0.9, picture=1024, stands=False, foot=-1.6)
	for shape, paint, _ in lamp_head(False):
		made.add(shape.turn(74, 0, 28).move(0.6, 1.0, 0.7), DARK if paint is FIRE else paint)
	rubble(made, 26, (-4.5, 4.5), (-3.8, 3.8), SEA_BLOCK(mould=0.6), (0.5, 1.7), 0.8, 2)
	shaft = shell([(2.15, 0), (2.2, 1.0), (2.25, 2.0), (2.3, 3.0)], 22, lambda u, v: v > 0.55 + 0.4 * math.sin(u * 6.28), 0.7, 750)
	made.add(shaft.turn(82, 0, 28).move(-1.2, 2.2, 0.1), SEA_WALL(char=0.4, char_from=-1))
	return made


def quay(name):
	"""The harbour's edge, its top at 0 and 3.4 down: `quay_straight` 6 along x (the water toward -y), `quay_corner`, `quay_stairs` down to the boats"""
	kind = name.removeprefix('quay_')
	made = Bleak(name, dense=0.75, reach=0.4, picture=1024 if kind != 'corner' else 512, stands=False, foot=-3.4)
	r = made.r
	low = -3.4
	broken = kind == 'ruin'
	if kind == 'corner':
		for start, end in (((-1.5, -1.5), (1.5, -1.5)), ((1.5, -1.5), (1.5, 1.5))):
			made.add(battered(start, end, 0.9, -low - 0.2, lambda s: -low - 0.2, 0.3, 5).move(0, 0, low), WET_WALL)
		made.add(foundation_floor(3.4, 3.4, 0.26).move(-0.1, 0.1, -0.22), FLOOR)
		bollard(made, (0.9, -0.9, 0.04))
		return made
	top = (lambda s: -low - 0.2) if not broken else (lambda s, t=broken_top(3.1, 1.6, 760): t(s))
	made.add(battered((-3, 0.5), (3, 0.5), 1.0, -low, top, 0.35, 761).move(0, 0, low), WET_WALL)
	if not broken:
		for k in range(6):
			made.add(hewn(0.97, 0.95, 0.30, 0.05).rough(0.02, 0.5, k).move(-2.5 + k, 0.36, -0.24), SEA_BLOCK)
		made.add(foundation_floor(6, 2.2, 0.2).move(0, 1.9, -0.2), FLOOR)
	else:
		rubble(made, 22, (-3, 3), (-1.6, 1.4), SEA_BLOCK(mould=0.6), (0.35, 1.1), 0.0, 2)
		for part in made.parts[-22:]:
			part['shape'] = part['shape'].move(0, 0, -1.6 + r.uniform(-1.4, 0.9))
	for x in (-2.2, 0.8):
		made.add(pole([(x, -0.42, low), (x + 0.05, -0.45, -1.5), (x, -0.40, 0.55 if not broken else -1.0)], 0.17, int(x * 9), 8, jag=0.0 if not broken else 0.4), WOOD)
	if kind == 'straight':
		bollard(made, (-1.0, 0.45, 0.06))
		bollard(made, (2.3, 0.45, 0.06))
		made.add(tube(curve([(-1.0, 0.3, 0.3), (-1.1, -0.2, 0.0), (-1.5, -0.45, -1.6)], 3), 0.045, 6), HEMP)
		made.add(hoop(0.2, 0.03, (1.6, -0.12, -0.9), 5, 10, tilt=(75, 0, 0)), RUST)
		made.add([tube([(x, -0.1, 0.3), (x, -0.14, -3.2)], 0.035, 5) for x in (-0.35, 0.1)] + [tube([(-0.35, -0.13, z), (0.1, -0.13, z)], 0.025, 5) for z in np.arange(-3.0, 0.2, 0.4)], RUST)
	elif kind == 'stairs':
		for k in range(11):
			made.add(hewn(0.46, 1.4, 0.4, 0.04).rough(0.02, 0.4, k).move(-2.3 + 0.44 * k, -0.75, -0.42 - 0.29 * k), SEA_BLOCK(mould=0.35 + 0.05 * k))
		points = [(-2.55, low), (2.6, low), (2.6, -3.3), (-2.55, -0.1)]
		made.add(flat(points, 1.3, 0.02).move(0, -0.75, 0), WET_WALL)
	return made


def bollard(made, at):
	x, y, z = at
	made.add(turned([(0.24, 0), (0.2, 0.08), (0.17, 0.42), (0.26, 0.52), (0.24, 0.66), (0.02, 0.72)], 10).move(x, y, z), RUST)
	made.add([hoop(0.22, 0.045, (x, y, z + 0.16 + 0.07 * k), 5, 11, tilt=(5 * (-1) ** k, 4, 0)) for k in range(3)], HEMP)


def terrace(name):
	"""What the terraces stand on: `terrace_wall` 6 along x, 3.2 high with a balustrade (its top `level` a cliff's), `terrace_stairs` 4 wide up it, `terrace_wall_ruin`"""
	kind = name.removeprefix('terrace_')
	made = Bleak(name, dense=0.75, reach=0.5, picture=1024)
	r = made.r
	high = 3.2
	if kind == 'stairs':
		for k in range(12):
			made.add(hewn(3.6, 0.52, high * (k + 1) / 12, 0.03).rough(0.012, 0.6, k).move(0, -2.6 + 0.42 * k, 0), SEA_BLOCK(mould=0.35))
		for side in (-1, 1):
			points = [(-3.0, 0), (2.5, 0), (2.5, high + 0.7), (2.0, high + 0.7), (-2.6, 0.9), (-3.0, 0.9)]
			made.add(flat(points, 0.42, 0.04).turn(0, 0, 90).move(side * 2.0, 0, 0), SEA_WALL)
			for y, z in ((-2.85, 0.0), (2.3, high)):
				made.add(hewn(0.62, 0.62, 1.4, 0.05).move(side * 2.0, y, z), SEA_BLOCK)
			for shape, paint in lantern(0.6, 0.18):
				made.add(shape.move(side * 2.0, -2.85, 1.42), paint)
		return made
	ruined = kind.endswith('ruin')
	made.add(battered((-3, 0.45), (3, 0.45), 0.9, high, (lambda s: high) if not ruined else broken_top(2.6, 0.7, 770), 0.22, 771), SEA_WALL)
	if ruined:
		made.add(heap(6.0, 3.6, 1.1, 772, lumps=0.5).move(0, -0.4, 0), SEA_BLOCK(size=0.5))
		rubble(made, 26, (-2.9, 2.9), (-2.0, 0.6), SEA_BLOCK, (0.25, 0.9), 1.0, 2)
		return made
	made.add(hewn(6, 1.15, 0.2, 0.04).rough(0.015, 0.6, 2).move(0, 0.4, high), SEA_BLOCK)
	for x in (-2.75, 0, 2.75):
		made.add(hewn(0.5, 0.5, 1.05, 0.05).move(x, 0.15, high + 0.18), SEA_BLOCK)
	for k in range(12):
		x = -2.52 + 5.04 * k / 11
		if abs(x) > 0.3 and k != 8:
			made.add(turned([(0.10, 0), (0.07, 0.06), (0.12, 0.28), (0.06, 0.55), (0.09, 0.62)], 7).move(x, 0.15, high + 0.18), SEA_BLOCK)
	made.add(hewn(5.6, 0.34, 0.14, 0.03).rough(0.01, 0.5, 4).move(0, 0.15, high + 0.80), SEA_BLOCK)
	made.add(hewn(0.8, 0.1, 0.9, 0.02).move(1.4, -0.1, 0.9), DARK)
	made.add(tube(curve([(1.0, -0.15, 0.95), (1.0, -0.15, 1.55), (1.4, -0.15, 1.9), (1.8, -0.15, 1.55), (1.8, -0.15, 0.95)], 2), 0.1, 6), SEA_BLOCK)
	for k in range(3):
		twig(made, (-2.2 + 0.9 * k, -0.12, high - 0.1), (0.1, -0.12, -1), 1.3, 'dead_ivy', roll=1.57)
	return made


def harbor_palace(name):
	"""The palace over the terraces: a hall 15 by 9 between two square towers, 15 high, a stair, tall windows. The last to fall"""
	state = step(name)
	made = Bleak(name, dense=0.5, reach=1.3, picture=2048)
	r = made.r
	home = Home(made, state, 13.0, 8.4, 7.4, 4.6, SEA_WALL, SEA_SLATE, 68, base=0.9, eaves=0.5, columns=20, rows=12, thick=0.1, sag=0.10, holes=([(0.6, 0.4, 0.2, 0.42), (0.12, 0.6, 0.12, 0.3)], [(0.35, 0.35, 0.22, 0.42)]))
	made.add(foundation_floor(17.6, 11.4, 0.5), FLOOR if state == 0 else FLOOR(char=0.4, char_from=-1))
	home.foot()
	home.walls(0.25, 0.95, fallen=(2,))
	home.opening(0, 0, 0.9, 2.2, 3.3, 'door')
	for x in (-4.4, -2.4, 2.4, 4.4):
		for side in (0, 2):
			home.opening(side, x, 1.9, 0.9, 1.7, open_=True)
			home.opening(side, x, 4.7, 0.9, 1.9, open_=(x > 0) == (side == 0))
	home.rafters(15, 0.4)
	if state < 2:
		home.roof(0.1 if state == 0 else 0.8, 0)
	home.wreckage(24, 1.1, 36)
	for side in (-1, 1):
		x = side * 7.4
		high = 12.6
		tops = {0: high, 1: high if side < 0 else 8.6, 2: 5.4 if side < 0 else 2.2}[state]
		corners = [(x - 1.75, -3.6), (x + 1.75, -3.6), (x + 1.75, -0.1), (x - 1.75, -0.1)]
		for k in range(4):
			top = (lambda s: high) if tops == high else broken_top(tops, tops * 0.55, 780 + k + side * 5, 0.5)
			made.add(stub(corners[k], corners[(k + 1) % 4], 0.5, top, 3 if tops == high else None, 790 + k), home.wall_paint)
			cx, cy = corners[k]
			made.add(hewn(0.75, 0.75, tops * (1 if tops == high else 0.9), 0.08).rough(0.02, 0.7, k).move(cx, cy, 0), SEA_BLOCK if state == 0 else SEA_BLOCK(char=0.4, char_from=1.0))
		if tops == high:
			made.add(hewn(4.5, 4.5, 0.35, 0.08).move(x, -1.85, high), SEA_BLOCK)
			made.add(pyramid(2.35, 5.4).move(x, -1.85, high + 0.32), SEA_SLATE if state == 0 else burning(SEA_SLATE, 0.6, high, 0.3))
			made.add(tube([(x, -1.85, high + 5.5), (x, -1.85, high + 6.9)], [0.07, 0.01], 5), BLACK)
		for z in (2.4, 5.6, 9.0):
			if z < tops - 1.6:
				made.add(hewn(0.7, 0.12, 1.5, 0.02).move(x, -3.82, z), DIM if state == 0 else FIRE if state == 1 else DARK)
				for each in (-1, 1):
					made.add(hewn(0.2, 0.26, 1.75, 0.03).move(x + each * 0.45, -3.86, z - 0.1), SEA_BLOCK)
				made.add(flat([(-0.6, 0), (0.6, 0), (0, 0.5)], 0.3, 0.02).move(x, -3.86, z + 1.6), SEA_BLOCK)
		if state == 0:
			made.add(cloth(lambda u, v, x=x: (x + (u - 0.5) * 1.3, -4.12 - 0.05 * math.sin(v * 7 + u * 3), 8.6 - 3.6 * v), 1.3, 3.6, 4, 9), torn('salt', 1.3, 3.6, 0.35, 0.25))
			made.add(tube([(x - 0.75, -4.12, 8.65), (x + 0.75, -4.12, 8.65)], 0.05, 6), BLACK)
	for k in range(5):
		made.add(hewn(5.2 - 0.3 * k, 0.55, 0.18 * (k + 1), 0.03).rough(0.012, 0.6, k).move(0, -7.0 + 0.48 * k, 0), SEA_BLOCK)
	for x in (-2.0, 2.0):
		if state < 2:
			made.add(turned([(0.42, 0), (0.36, 0.2), (0.30, 0.4), (0.26, 3.9), (0.38, 4.2)], 12).move(x, -5.0, 0.85), SEA_BLOCK)
	if state < 2:
		made.add(hewn(5.4, 1.4, 0.35, 0.06).move(0, -4.75, 5.05), SEA_BLOCK)
		made.add(flat([(-2.7, 0), (2.7, 0), (0, 1.5)], 1.2, 0.05).move(0, -4.75, 5.38), SEA_WALL)
		if state == 0:
			for shape, paint in lantern(1.0, 0.3):
				made.add(shape.move(0, -5.1, 4.0), paint)
	else:
		rubble(made, 34, (-8.4, 8.4), (-7.0, -4.2), SEA_BLOCK, (0.3, 1.1), 0.4, 6)
	return made


def pyramid(half, high):
	"""Four sides to a point, a little hollow: courses lie down each"""
	points, lies, faces = [], [], []
	rows = [(1.0, 0.0), (0.66, 0.26), (0.34, 0.60), (0.02, 1.0)]
	for side in range(4):
		a = math.radians(90 * side - 135)
		b = math.radians(90 * side - 45)
		first = len(points)
		for share, up in rows:
			for angle, x in ((a, -1), (b, 1)):
				points.append((math.cos(angle) * half * 1.414 * share, math.sin(angle) * half * 1.414 * share, high * up))
				lies.append((x * half * share + 10 * side, (1 - up) * high * 1.1, 0))
		for k in range(3):
			c = first + 2 * k
			faces.append((c, c + 1, c + 3, c + 2))
	return Shape(points, faces, lies, sharp=30)


def lantern_ship(name):
	"""
	A ship of the harbour, 17 long along x, its bow to +x, its origin the water line: high stern with a lamp, two masts, sails furled. `_sailing` has them set;
	`_burning` under way or not; `_ruin` sinking by the stern
	"""
	kind = name.removeprefix('lantern_ship').strip('_')
	state = {'': 0, 'sailing': 0, 'burning': 1, 'ruin': 2}[kind]
	made = Bleak(name, dense=0.65, reach=1.0, picture=1024, stands=False, foot=-1.6, sway={'cloth': (0.25, 0.0, 0.7)})
	inner = Bleak(name, dense=0.65)
	r = made.r
	hull_wood = Grim('grim_wood', base='#5d5148', dark='#2f292a', pale='#83766a', grey=0.5, drain=0.25, mould=0.2, foot=0.0)
	hull_wood = hull_wood if state == 0 else burning(hull_wood, 0.75 if state == 1 else 1.0, 0.2, 0.45 if state == 1 else 0.0)
	wood = WOOD(foot=0.0) if state == 0 else burning(WOOD, 1.0, 0.0, 0.5) if state == 1 else BURNT
	coast_tint = lambda side, strake: '#8fb0b0' if strake == 9 else '#c8a878' if strake == 7 else None
	planked(inner, SHIP, 11, hull_wood, thick=0.09, steps=10, lap=0.05, tint=coast_tint, missing=() if state == 0 else {(-1, 8), (1, 9)} if state == 1 else {(-1, 7), (-1, 8), (1, 9), (1, 5)}, broken=0.0 if state < 2 else 0.06)
	rim = lambda u, side: vec(*SHIP(u, 1.0)) * (1, side, 1)
	deck_z = 3.0
	for k in range(13):
		y = -2.2 + 4.4 * k / 12
		reach = 7.4 * math.sqrt(max(0.02, 1 - (abs(y) / 2.75) ** 2))
		if state == 2 and k % 3 == 1:
			continue
		inner.add(beam((-min(reach, 7.0), y, deck_z), (reach * 0.92, y, deck_z), 0.35, 0.06, steps=3, seed=k), BOARDS(foot=0.0) if state == 0 else burning(BOARDS, 1.0, 0.0, 0.5 if state == 1 else 0))
	for side in (-1, 1):
		inner.add(tube([rim(u, side) + vec(0, 0, 0.05) for u in np.linspace(0.02, 0.98, 16)], 0.11, 6), wood)
	# the house at its stern, windows lit, the great lantern over them
	if state < 2:
		inner.add(hewn(3.0, 3.9, 1.9, 0.12).move(-5.9, 0, deck_z), hull_wood)
		inner.add(hewn(3.5, 4.3, 0.18, 0.06).move(-5.9, 0, deck_z + 1.88), wood)
		for y in (-1.2, 0, 1.2):
			inner.add(hewn(0.1, 0.62, 0.7, 0.01).move(-7.42, y, deck_z + 0.6), Paint('lamp') if state == 0 else FIRE)
			inner.add(hewn(0.1, 0.62, 0.7, 0.01).move(-4.38, y * 0.8, deck_z + 0.6), DIM if state == 0 else FIRE)
		for side in (-1, 1):
			inner.add([tube([(x, side * 2.05, deck_z + 2.0), (x, side * 2.05, deck_z + 2.8)], 0.045, 5) for x in np.arange(-7.4, -4.2, 0.5)], wood)
			inner.add(tube([(-7.5, side * 2.05, deck_z + 2.8), (-4.3, side * 2.05, deck_z + 2.8)], 0.06, 5), wood)
		for shape, paint in lantern(1.0, 0.32):
			inner.add(shape.move(-7.7, 0, deck_z + 2.6), paint if state == 0 or paint.kind != 'lamp' else FIRE)
		inner.add(tube([(-7.5, 0, deck_z + 1.8), (-7.75, 0, deck_z + 2.7)], 0.07, 5), BLACK)
	inner.add(tube(curve([(7.2, 0, 4.1), (9.2, 0, 5.2), (11.0, 0, 5.9)], 2), [0.2, 0.18, 0.15, 0.12, 0.08], 7), wood)
	for m, (x, high) in enumerate(((-1.6, 13.5), (3.4, 11.5))):
		fallen = state == 2 and m == 1
		top = vec(x - 0.3, 0, high) if not fallen else vec(x + 1.2, -1.4, 6.0)
		inner.add(tube([(x, 0, 1.0), tuple((vec(x, 0, 1.0) + top) / 2), tuple(top)], [0.26, 0.22, 0.11], 8, jag=0.3 if fallen else 0), wood)
		if fallen:
			inner.add(tube([(x + 0.8, -1.2, 5.6), (x + 3.0, -5.6, 2.0)], [0.2, 0.1], 7), wood)
			continue
		for level, (share, wide) in enumerate(((0.60, 3.9), (0.88, 2.7))):
			z = high * share
			inner.add(tube([(x + 0.05, -wide, z), (x + 0.15, 0, z + 0.05), (x + 0.05, wide, z)], [0.07, 0.12, 0.07], 6), wood)
			tall = high * 0.27
			if kind == 'sailing' or state == 1 and level == 0:
				low_z = z - tall * (1.25 if level == 0 else 1.0)
				place = lambda u, v, x=x, z=z, low_z=low_z, wide=wide: (x + 0.25 + 0.9 * math.sin(math.pi * v) ** 0.8 * (0.5 + 0.5 * math.sin(math.pi * u)), (u - 0.5) * 2 * wide * (0.92 + 0.08 * v), z - 0.1 + (low_z - z) * v)
				canvas = Paint('cloth', base='#8d9791', stripe='#5d7476', stripe_wide=1.9, wide=wide * 1.9, tall=tall * 1.2, torn=0.12 if state == 0 else 0.7, holes=0.1 if state == 0 else 0.9, dirt=0.8, sign='salt' if level == 0 and m == 0 and state == 0 else None, sign_colour='#c6bc9c')
				inner.add(cloth(place, wide * 1.9, tall * 1.2, 9, 8), canvas)
			else:
				roll = tube([(x + 0.18, y, z - 0.20 - 0.10 * math.cos(y * 3.2) ** 2) for y in np.linspace(-wide * 0.93, wide * 0.93, 13)], 0.21, 7).rough(0.05, 0.3, m * 3 + level)
				inner.add(roll, Grim('grim_rags', base='#8d9791', dark='#59625f', pale='#b4bab0', blood=0.0, foot=0.0, mould=0.0) if state == 0 else burning(BOARDS, 1.0, 0, 0.6))
				inner.add([hoop(0.225, 0.02, (x + 0.18, y, z - 0.24), 4, 8, tilt=(90, 0, 0)) for y in np.linspace(-wide * 0.8, wide * 0.8, 7)], HEMP)
		# shrouds down to the rim
		for side in (-1, 1):
			feet = [vec(x + dx, side * 2.55, 3.9) for dx in (-0.9, -0.1, 0.7)]
			head = vec(x - 0.2, side * 0.08, high * 0.86)
			inner.add([tube([foot_, head], 0.025, 4) for foot_ in feet], HEMP)
			inner.add([tube([feet[0] + (head - feet[0]) * t, feet[2] + (head - feet[2]) * t], 0.016, 3) for t in np.linspace(0.08, 0.7, 9)], HEMP)
	if state < 2:
		inner.add([tube([(10.8, 0, 5.85), (3.2, 0, 10.6)], 0.022, 4), tube([(8.6, 0, 4.9), (3.2, 0, 6.8)], 0.022, 4), tube([(3.1, 0, 11.0), (-1.8, 0, 11.6)], 0.022, 4), tube([(-1.8, 0, 12.6), (-7.2, 0, 4.9)], 0.022, 4)], HEMP)
	turn, move = ((0, 0, 0), (0, 0, -1.35)) if state < 2 else ((14, -19, 0), (0, 0, -2.0))
	for part in inner.parts:
		made.parts.append({**part, 'shape': part['shape'].turn(*turn).move(*move)})
	return made


THINGS = {
	**{f'harbor_house_{k}{each}': harbor_house for k in (1, 2, 3) for each in STEPS}, 'fish_market': fish_market, 'fish_market_ruin': fish_market,
	**{f'town_bridge{each}': town_bridge for each in STEPS}, **{f'lamp_tower{each}': lamp_tower for each in STEPS}, 'lamp_tower_head': lamp_tower_head,
	'quay_straight': quay, 'quay_corner': quay, 'quay_stairs': quay, 'quay_ruin': quay, 'terrace_wall': terrace, 'terrace_wall_ruin': terrace, 'terrace_stairs': terrace,
	**{f'harbor_palace{each}': harbor_palace for each in STEPS}, 'lantern_ship': lantern_ship, 'lantern_ship_sailing': lantern_ship,
	'lantern_ship_ruin': lantern_ship,
}
