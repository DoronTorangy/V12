"""
What stands at the edge of sight: mountains, stacks in the sea, the towns of the four peoples. Seen across a map and further, so each
is a few hundred triangles with everything else in its paint. Made a twelfth as large as it is written, so that the paint's cracks and
courses are as broad as cliffs. All of them reach under the ground they stand on.
"""
import math
import random

from mathutils import Vector, noise

from kit import Thing
from paints import Paint
from parts import LAMP
from shapes import TAU, Shape, ball, curve, hewn, lighter, rock, tube, turned

GROWN = 12
PEAK = Paint('stone', base='#6f7484', dark='#3f4560', pale='#a9a7a6', size=0.5, cracks=0, beds=0.15)
CLIFF = Paint('stone', base='#8b8578', dark='#4c5260', pale='#c4b697', size=0.8, beds=0.9)
WALL = Paint('masonry', base='#a9a294', dark='#6a6a70', pale='#d8cdb2', wide=0.16, high=0.07, gap=0.006)
SEA_ROOF = Paint('shingles', base='#3f7c84', dark='#22454f', pale='#7fb9b4', wide=0.09, high=0.08)
KILN_BRICK = Paint('brick', base='#a4502f', dark='#5e2a22', pale='#cf8350', wide=0.16, high=0.07, over={'soot': 0.45, 'soot at': 1.6})
EMBER = Paint('ember')
HILL = Paint('moss', dark='#4c5a2a', base='#7f8440', pale='#b5a85c')
FELT = Paint('cloth', base='#d8c8a4', pale='#f0e4c4', torn=0, holes=0, dirt=0.3)
NIGHT_BARK = Paint('bark', base='#5a4a66', dark='#2c2440', pale='#8d7a9c', size=0.2)
NIGHT_LEAVES = Paint('moss', dark='#2e2358', base='#59449a', pale='#a182d0')
SILVER = Paint('shingles', base='#8f8cb4', dark='#4b4676', pale='#d3cdea', wide=0.08, high=0.08)
PALE_WALL = Paint('plaster', base='#cfc4dc', dark='#8b7da6', under='#6c5c86', gone=0.15)


# ------------------------------------------------------------------ mountains


def ridge(long, deep, high, seed, triangles, peaks):
	"""A range along x: `peaks` are (x, y, how high of `high`, how broad), spurs run down from each with gullies between them"""
	across, rows = 150, 56
	r = random.Random(f'ridge{seed}')
	spurs = [(r.choice((5, 6, 7)), r.uniform(0, TAU)) for _ in peaks]
	points = []
	for row in range(rows):
		y = (row / (rows - 1) - 0.5) * deep
		for k in range(across):
			x = (k / (across - 1) - 0.5) * long
			shaken = noise.noise_vector(Vector((x * 0.9, y * 0.9, seed * 7.7))) * 0.3
			tall = 0.0
			for (at_x, at_y, share, broad), (count, turned_by) in zip(peaks, spurs):
				off_x, off_y = x + shaken.x - at_x, (y + shaken.y - at_y) * 1.25
				far = math.hypot(off_x, off_y) / broad
				if far < 1:
					beside = abs((math.atan2(off_y, off_x) * count / TAU + turned_by + far * 0.35) % 1 - 0.5) * 2
					tall = max(tall, share * (1 - far) ** 1.25 * (1 - 0.95 * far ** 0.7 * beside * (1 - far * 0.4)))
			rough = noise.ridged_multi_fractal(Vector((x * 0.8, y * 0.8, seed)), 0.9, 2.1, 4, 1.0, 2.0) * 0.045
			points.append((x, y, (tall + rough * min(tall * 6, 1)) * high - (0.35 if tall < 0.03 else 0.05)))
	faces = [(row * across + k, row * across + k + 1, (row + 1) * across + k + 1, (row + 1) * across + k) for row in range(rows - 1) for k in range(across - 1)]
	faces = [face for face in faces if max(points[i][2] for i in face) > -0.2]
	made = lighter(Shape(points, faces), triangles)
	made.lies = made.points.copy()
	made.sharp = 40
	return made


RANGES = {
	'1': ((14.0, 5.0, 4.6), ((-5.2, 0.4, 0.42, 1.9), (-3.4, 0.1, 0.62, 2.3), (-0.9, 0.3, 1.0, 2.9), (0.9, -0.2, 0.7, 2.0), (2.6, 0.3, 0.55, 1.9), (4.4, 0.1, 0.76, 2.4), (5.8, -0.1, 0.36, 1.3))),
	'2': ((11.5, 4.6, 3.4), ((-4.1, 0.1, 0.55, 1.7), (-2.4, 0.3, 0.86, 2.2), (-0.5, -0.1, 0.6, 1.8), (1.4, 0.2, 0.74, 2.0), (3.2, 0.1, 1.0, 2.4), (4.6, -0.2, 0.5, 1.3))),
	'3': ((8.0, 5.6, 6.0), ((-2.3, 0.2, 0.4, 1.8), (-0.9, -0.3, 0.55, 2.0), (0.1, 0.2, 1.0, 2.9), (1.5, -0.1, 0.62, 2.1), (2.7, 0.2, 0.34, 1.4))),
}


def far_mountains(name):
	(long, deep, high), peaks = RANGES[name[-1]]
	made = Thing(name, stands=False, foot=-0.35, reach=1.0, picture=512, grown=GROWN)
	return made.add(ridge(long, deep, high, int(name[-1]), 1100, peaks), PEAK(over={'snow': 0.62, 'snow from': high * 0.22}))


# ------------------------------------------------------------------ the sea's


def crag(size, seed, at, triangles=160, layers=0.12, lean=(0, 0)):
	return rock(size, seed, cuts=14, rough=0.06, triangles=triangles, flat_foot=False, layers=layers, lean=lean).move(*at)


def far_stacks(name):
	made = Thing(name, stands=False, foot=-0.35, reach=0.8, picture=512, grown=GROWN)
	stacks = [((0.42, 0.4, 1.35), (-2.3, 0.3, 0.75)), ((0.3, 0.32, 0.7), (-1.5, -0.4, 0.3)), ((0.62, 0.5, 1.9), (0.1, 0.5, 1.05)), ((0.26, 0.24, 0.9), (1.05, -0.1, 0.4)), ((0.5, 0.42, 1.15), (2.2, 0.4, 0.6)), ((0.2, 0.22, 0.4), (2.9, -0.3, 0.12))]
	for k, (size, at) in enumerate(stacks):
		made.add(crag(size, 70 + k, at, 130), CLIFF(over={'moss': 0.35, 'weed': 0.2}))
	return made


def tower(radius, high, at, sides=8, battlements=True):
	"""A round tower with a head wider than its body"""
	profile = [(radius * 1.12, -0.3), (radius, high * 0.3), (radius * 0.94, high * 0.86), (radius * 1.16, high * 0.9), (radius * 1.16, high)]
	return turned([*profile, (0.01, high)], sides, seam=True).move(*at)


def rampart(corners, high, thick=0.1):
	"""A wall from corner to corner, each (x, y, z of its foot): courses run along it"""
	points, faces, lies, run = [], [], [], 0.0
	for (ax, ay, az), (bx, by, bz) in zip(corners, corners[1:]):
		long = math.hypot(bx - ax, by - ay)
		side_x, side_y = (by - ay) / long * thick, -(bx - ax) / long * thick
		first = len(points)
		points += [(ax + side_x, ay + side_y, az), (bx + side_x, by + side_y, bz), (bx + side_x, by + side_y, bz + high), (ax + side_x, ay + side_y, az + high), (bx - side_x, by - side_y, bz + high), (ax - side_x, ay - side_y, az + high)]
		lies += [(run, 0, 0), (run + long, 0, 0), (run + long, high, 0), (run, high, 0), (run + long, high + thick * 2, 0), (run, high + thick * 2, 0)]
		faces += [(first, first + 1, first + 2, first + 3), (first + 3, first + 2, first + 4, first + 5)]
		run += long
	return Shape(points, faces, lies)


def spire(radius, high, at, sides=8):
	return turned([(radius * 1.3, 0), (radius * 0.62, high * 0.42), (0.012, high)], sides, seam=True).move(*at)


def windows(made, places, wide=0.05, high=0.09, light=LAMP):
	"""Lit windows that face the front, each (x, y, z)"""
	return made.add([hewn(wide, 0.03, high, 0.003).move(*place) for place in places], light, fine=1.5)


def gabled(wide, deep, wall, rise, at, turn=0):
	"""A house as walls and roof: two shapes"""
	x, y = wide / 2, deep / 2
	walls = Shape(
		[(-x, -y, -0.3), (x, -y, -0.3), (x, y, -0.3), (-x, y, -0.3), (-x, -y, wall), (x, -y, wall), (x, y, wall), (-x, y, wall), (-x, 0, wall + rise * 0.92), (x, 0, wall + rise * 0.92)],
		[(0, 1, 5, 4), (1, 2, 6, 9, 5), (2, 3, 7, 6), (3, 0, 4, 8, 7)],
		[(0, 0, 0), (wide, 0, 0), (0, 0, 0), (wide, 0, 0), (0, wall + 0.3, 0), (wide, wall + 0.3, 0), (0, wall + 0.3, 0), (wide, wall + 0.3, 0), (deep / 2, wall + rise, 0), (deep / 2, wall + rise, 0)],
	)
	over = 0.05
	ex, ey, low = x + over, y + over, wall - over * rise / y
	slope = math.hypot(ey, rise)
	roof = Shape(
		[(-ex, -ey, low), (ex, -ey, low), (ex, 0, wall + rise), (-ex, 0, wall + rise), (ex, ey, low), (-ex, ey, low)],
		[(0, 1, 2, 3), (3, 2, 4, 5)],
		[(0, 0, 0), (wide, 0, 0), (wide, slope, 0), (0, slope, 0), (wide, slope * 2, 0), (0, slope * 2, 0)],
	)
	return [each.turn(0, 0, turn).move(*at) for each in (walls, roof)]


def far_harbor(name):
	"""The town of the salt people on its cliff over the sea: walls, a stair of roofs, the king's towers, a beacon"""
	made = Thing(name, stands=False, foot=-0.35, reach=0.7, picture=512, grown=GROWN)
	made.add([crag((2.3, 1.1, 0.85), 81, (0.1, 0.35, 0.1), 260, 0.16), crag((1.0, 0.8, 1.35), 82, (0.9, 0.55, 0.35), 160, 0.16)], CLIFF(over={'moss': 0.3, 'weed': 0.12}))
	made.add(rampart([(-1.95, -0.2, 0.55), (-0.9, -0.52, 0.55), (0.5, -0.5, 0.55), (1.9, -0.05, 0.6)], 0.62), WALL)
	for x, y in ((-1.95, -0.2), (-0.9, -0.52), (0.5, -0.5), (1.9, -0.05)):
		made.add(tower(0.15, 0.62, (x, y, 0.72)), WALL)
	roofs = [(-1.35, 0.1, 0.9, 0.5, 12), (-0.75, -0.1, 0.88, 0.42, -8), (-0.2, 0.15, 0.98, 0.5, 5), (-1.0, 0.5, 1.0, 0.46, 80), (0.25, -0.1, 0.95, 0.4, -14), (-0.45, 0.6, 1.08, 0.5, 20)]
	for x, y, z, wide, turn in roofs:
		walls, roof = gabled(wide, 0.3, 0.2, 0.2, (x, y, z), turn)
		made.add(walls, PALE_WALL(base='#d9cbb0', dark='#a58f74')).add(roof, SEA_ROOF)
	for radius, high, x, y, z in ((0.24, 1.35, 0.85, 0.5, 1.5), (0.17, 0.95, 1.25, 0.3, 1.5), (0.15, 1.75, 0.55, 0.75, 1.4), (0.13, 0.75, 0.5, 0.3, 1.45)):
		made.add(tower(radius, high, (x, y, z)), WALL).add(spire(radius, radius * 3, (x, y, z + high)), SEA_ROOF)
	windows(made, [(0.85, 0.26, 2.25), (0.80, 0.26, 2.6), (0.92, 0.26, 1.95), (1.25, 0.12, 2.1), (0.55, 0.60, 2.75), (0.5, 0.16, 1.95), (-1.35, -0.06, 0.98), (-0.78, -0.26, 0.96), (-0.2, -0.01, 1.06), (0.22, -0.26, 1.04)])
	return made


# ------------------------------------------------------------------ the mountain's


def far_kilns(name):
	"""The kilns of the mountain people: bottles of brick on a shelf of rock, their mouths alight. Smoke is for the map to add"""
	made = Thing(name, stands=False, foot=-0.35, reach=0.7, picture=512, grown=GROWN)
	made.add([crag((2.5, 1.2, 0.7), 91, (0, 0.3, 0.0), 260, 0.2), crag((1.3, 0.9, 1.2), 92, (-0.6, 0.7, 0.3), 160, 0.2)], Paint('stone', base='#5d5558', dark='#322f38', pale='#8f8078', size=0.8, beds=0.5, over={'snow': 0.2}))
	kilns = [(0.52, 1.9, -0.7, 0.45, 1.25), (0.42, 1.5, 0.45, 0.1, 0.55), (0.36, 1.25, 1.3, 0.25, 0.5), (0.34, 1.1, -1.7, 0.1, 0.5), (0.24, 0.85, -0.05, -0.35, 0.5)]
	for radius, high, x, y, z in kilns:
		bottle = [(radius * 0.96, -0.3), (radius, high * 0.12), (radius * 0.98, high * 0.34), (radius * 0.6, high * 0.6), (radius * 0.36, high * 0.84), (radius * 0.44, high * 0.93), (radius * 0.44, high), (radius * 0.3, high), (radius * 0.28, high * 0.9), (0.01, high * 0.9)]
		made.add(turned(bottle, 10, seam=True).move(x, y, z), KILN_BRICK)
		made.add(hewn(radius * 0.42, 0.06, radius * 0.6, 0.01).move(x, y - radius * 0.985, z + 0.02), EMBER, fine=1.4)
	made.add(rampart([(-1.75, -0.3, 0.35), (0.3, -0.72, 0.25), (1.75, -0.2, 0.25)], 0.5), KILN_BRICK)
	for x, high in ((-0.2, 2.6), (0.95, 2.0)):
		made.add(turned([(0.12, 0), (0.075, high * 0.9), (0.1, high * 0.94), (0.1, high), (0.01, high)], 7, seam=True).move(x, 0.75, 0.6), KILN_BRICK)
	return made


# ------------------------------------------------------------------ the plain's


def far_tents(name):
	"""A camp of the wind people on its hill, their long banners over it"""
	made = Thing(name, stands=False, foot=-0.35, reach=0.5, picture=512, grown=GROWN, sway={'cloth': (0.35, 0.9 * GROWN, 2.3 * GROWN)})
	hill = [(0.0, 0.62), (0.7, 0.58), (1.3, 0.42), (1.9, 0.2), (2.6, -0.25)]
	mound = turned([(radius, high) for radius, high in reversed(hill)], 18).rough(0.09, 0.7, 5).scale(1, 0.62, 1)
	made.add(mound, HILL)
	tents = [(0.0, 0.1, 0.36, '#ffffff'), (-0.8, -0.05, 0.27, '#e0a080'), (0.75, -0.1, 0.29, '#a8d0c8'), (-1.3, 0.35, 0.22, '#ffffff'), (1.35, 0.3, 0.23, '#e8c070'), (-0.3, -0.55, 0.22, '#e8c070'), (0.42, -0.62, 0.2, '#e0a080')]
	for x, y, radius, tint in tents:
		foot = 0.62 - 0.115 * (x * x + (y / 0.62) ** 2)
		made.add(turned([(radius, -0.12), (radius, radius * 0.62), (radius * 1.1, radius * 0.66), (radius * 0.5, radius * 1.12), (radius * 0.12, radius * 1.3), (0.01, radius * 1.32)], 10).move(x, y, foot), FELT, tint)
		made.add(hewn(radius * 0.42, 0.03, radius * 0.5, 0.004).move(x, y - radius * 0.99, foot), LAMP, fine=1.5)
	for x, y, high, colour in ((-0.5, 0.3, 1.75, '#c8553d'), (0.45, 0.35, 2.0, '#3f9c98'), (1.05, 0.1, 1.45, '#e0a63c'), (-1.05, 0.05, 1.4, '#e0a63c')):
		made.add(tube([(x, y, 0.2), (x, y, high)], [0.022, 0.014], 4), Paint('wood'))
		strip = [(x + 0.75 * k / 5, y + 0.05 * math.sin(k * 1.4), high - 0.03 - 0.02 * k - side * (0.2 - 0.028 * k)) for k in range(6) for side in (0, 1)]
		lies = [(0.75 * k / 5, side * 0.2, 0) for k in range(6) for side in (0, 1)]
		made.add(Shape(strip, [(2 * k, 2 * k + 2, 2 * k + 3, 2 * k + 1) for k in range(5)], lies), Paint('cloth', base=colour, torn=0.2, holes=0, dirt=0.2))
	return made


# ------------------------------------------------------------------ the wood's


def far_palepalace(name):
	"""The great tree of the moth people, halls round its trunk and lights in its crown"""
	made = Thing(name, stands=False, foot=-0.35, reach=0.8, picture=512, grown=GROWN)
	trunk = tube(curve([(0.1, 0, -0.3), (-0.05, 0, 0.6), (0.12, 0, 1.4), (0.0, 0, 2.3)], 3), [0.62, 0.42, 0.34, 0.31, 0.29, 0.28, 0.27, 0.25, 0.22, 0.2], 9, ridges=0.12)
	made.add(trunk, NIGHT_BARK)
	for k in range(6):
		angle = TAU * k / 6 + 0.3
		x, y = math.cos(angle), math.sin(angle)
		made.add(tube(curve([(x * 0.25, y * 0.25, 0.5), (x * 0.7, y * 0.6, 0.2), (x * 1.3, y * 1.0, -0.3)], 2), [0.2, 0.15, 0.1, 0.07, 0.04], 6), NIGHT_BARK)
		made.add(tube(curve([(0, 0, 1.7 + 0.1 * (k % 3)), (x * 0.6, y * 0.5, 2.2), (x * 1.15, y * 0.9, 2.45)], 2), [0.16, 0.13, 0.1, 0.07, 0.04], 5), NIGHT_BARK)
		made.add(ball((0.72, 0.62, 0.42), 2, lumps=0.9, seed=k).move(x * 1.2, y * 0.95, 2.6 + 0.12 * (k % 2)), NIGHT_LEAVES)
	made.add([ball((0.95, 0.85, 0.55), 2, lumps=0.4, seed=11).move(0, 0, 3.1), ball((0.55, 0.5, 0.35), 2, lumps=0.4, seed=12).move(-0.35, 0, 3.6)], NIGHT_LEAVES)
	for x, y, z, radius, high in ((0.0, -0.42, 1.25, 0.3, 0.36), (-0.52, -0.12, 0.85, 0.25, 0.32), (0.55, -0.1, 1.0, 0.24, 0.34), (0.3, -0.45, 0.5, 0.2, 0.26)):
		made.add(turned([(0.03, -0.24), (radius * 1.12, -0.03), (radius * 1.12, 0), (radius, 0), (radius, high)], 9, seam=True).move(x, y, z), PALE_WALL)
		made.add(turned([(radius * 1.32, high * 0.92), (radius * 0.7, high * 1.35), (radius * 0.2, high * 1.9), (0.01, high * 2.7)], 9, seam=True).move(x, y, z), SILVER)
		windows(made, [(x - radius * 0.4, y - radius * 0.9, z + 0.08), (x + radius * 0.4, y - radius * 0.9, z + 0.08)], 0.06, 0.13)
	for k in range(9):
		angle, out = TAU * k / 9, 0.75 + 0.35 * (k % 2)
		x, y, z = math.cos(angle) * out, math.sin(angle) * out * 0.8, 1.85 - 0.18 * (k % 3)
		made.add(tube([(x, y, 2.45), (x, y, z)], [0.008, 0.008], 3), NIGHT_BARK).add(ball((0.045, 0.045, 0.07), 1).move(x, y, z), LAMP, fine=1.5)
	return made


THINGS = {
	'far_mountains_1': far_mountains, 'far_mountains_2': far_mountains, 'far_mountains_3': far_mountains, 'far_stacks': far_stacks,
	'far_harbor': far_harbor, 'far_kilns': far_kilns, 'far_tents': far_tents, 'far_palepalace': far_palepalace,
}
