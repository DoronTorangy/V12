"""
The kiln mountains: what the Coldforge built there, brick held by iron round its fires. Its walls and gate, its chimneys and vents, the great
furnace itself. The mountain's own rock and winter are in `kiln_winter.py`, the things of its yards in `kiln_yard.py`.
"""
import math

import kiln_winter
import kiln_yard
from kit import Thing
from kiln_stuffs import (
	ASH, BASALT, BLOCK, BRICK, COALS, HOLLOW, ICE, KILN_IRON, PALE_BRICK, SEA, SNOW, TIMBER, WEDGE, Hot, arch_stones, band, block, chimney,
	fire_mouth, girdle, heap, horn, horned_face, icicles, loose_brick, pierced, quoins, rivet, row_of, shard, snow_cap, storey, way_through,
)
from paints import Paint
from shapes import TAU, Shape, beam, hewn, pillar, rock, tube, turned

SOOTY = BRICK(over={'soot': 0.45, 'soot at': 1.6})


# ------------------------------------------------------------------ walls

HALF_FOOT, HALF_TOP, WALL = 0.66, 0.50, 2.55


def half_deep(z):
	return HALF_FOOT + (HALF_TOP - HALF_FOOT) * z / WALL


def wall_piece(x0, x1, z0, z1, ends=(True, True)):
	"""A length of wall, its courses going on from one to the next"""
	points, lies, faces = [], [], []

	def side(corners, on):
		first = len(points)
		points.extend(corners)
		lies.extend(on)
		faces.append(tuple(range(first, first + 4)))

	low, high = half_deep(z0), half_deep(z1)
	flat_on = [(x0, z0, 0), (x1, z0, 0), (x1, z1, 0), (x0, z1, 0)]
	side([(x0, -low, z0), (x1, -low, z0), (x1, -high, z1), (x0, -high, z1)], flat_on)
	side([(x1, low, z0), (x0, low, z0), (x0, high, z1), (x1, high, z1)], [(-x + 9.03, z, 0) for x, z in ((x1, z0), (x0, z0), (x0, z1), (x1, z1))])
	side([(x0, -high, z1), (x1, -high, z1), (x1, high, z1), (x0, high, z1)], [(x0, 20, 0), (x1, 20, 0), (x1, 21, 0), (x0, 21, 0)])
	if ends[0]:
		side([(x0, low, z0), (x0, -low, z0), (x0, -high, z1), (x0, high, z1)], [(-low, z0, 0), (low, z0, 0), (high, z1, 0), (-high, z1, 0)])
	if ends[1]:
		side([(x1, -low, z0), (x1, low, z0), (x1, high, z1), (x1, -high, z1)], [(-low, z0, 0), (low, z0, 0), (high, z1, 0), (-high, z1, 0)])
	return Shape(points, faces, lies)


def wall_dressing(thing, x0, x1, seed):
	"""What a whole length of wall carries: its footing, a row of brick ends, its coping and the horns on it"""
	count = max(1, round((x1 - x0) / 0.68))
	for side in (-1, 1):
		y = side * (HALF_FOOT + 0.06)
		thing.add(row_of(count, (x0, y, -0.05), (x1, y, -0.05), (0.42, 0.44), seed + side), BLOCK)
		ends = max(2, round((x1 - x0) / 0.33))
		for k in range(ends):
			x = x0 + (x1 - x0) * (k + 0.5) / ends
			thing.add(hewn(0.19, 0.24, 0.17, 0.02).move(x, side * (HALF_TOP + 0.03), WALL - 0.24), PALE_BRICK)
	thing.add(row_of(max(1, round((x1 - x0) / 0.8)), (x0, 0, WALL - 0.05), (x1, 0, WALL - 0.05), (1.36, 0.26), seed, 1.5, 0.06), BLOCK, '#e8d2c6')


def spike(thing, x, y, z, high=0.72, lean=0.12):
	"""A clay horn standing on the coping in its iron ring"""
	shape, paint = horn([(x, y, z), (x, y - lean * 0.2, z + high * 0.5), (x, y - lean * 1.6, z + high)], 0.13, 7, 2)
	thing.add(shape, paint)
	thing.add(turned([(0.15, 0), (0.18, 0.02), (0.17, 0.1), (0.12, 0.11)], 8).move(x, y, z - 0.02), KILN_IRON)


def brick_wall(name):
	"""4 along x, 1.3 deep at its foot, 2.8 high under its horns"""
	made = Thing(name, reach=0.8, picture=1024)
	r = made.r
	made.add(wall_piece(-2, 2, 0, WALL), BRICK)
	wall_dressing(made, -2, 2, 3)
	for x in (-1.0, 1.0):
		for side in (-1, 1):
			for k in range(4):
				wide = 0.62 - 0.05 * k
				made.add(
					block(wide, 0.34 - 0.05 * k, 0.5, k + 10 * side, 0.05).move(x + r.uniform(-0.03, 0.03), side * (half_deep(k * 0.5) + 0.06), 0.3 + k * 0.5),
					BLOCK,
				)
		spike(made, x, -0.3, WALL + 0.2)
		spike(made, x, 0.3, WALL + 0.2, lean=-0.12)
	for side in (-1, 1):
		y = side * (half_deep(1.55) + 0.02)
		for x0, x1 in ((-2, -1.3), (-0.7, 0.7), (1.3, 2)):
			made.add(beam((x0, y, 1.55), (x1, y, 1.55), 0.05, 0.15), KILN_IRON)
		for x in (-1.75, -0.55, 0.55, 1.75):
			made.add(rivet((x, y + side * 0.02, 1.55), (0, side, 0), 0.05), KILN_IRON)
	piece, paint = shard(0.85, 0.9, 0.12, 4)
	made.add(piece.turn(7, 0, 0).move(0.05, -half_deep(0.6) - 0.10, 0.36), paint)
	small, paint = shard(0.6, 0.55, 0.12, 9)
	made.add(small.turn(7, 24, 180).move(-0.2, half_deep(0.8) + 0.08, 0.55), paint(base=SEA, sign='#e9dcc0'))
	for x, y in ((-1.4, 0.05), (1.5, -0.1)):
		made.add(snow_cap(1.0, 0.85, 0.13, int(x * 10)).move(x, y, WALL + 0.17), SNOW)
	return made


def brick_wall_broken(name):
	"""The same breached: its courses broken off in steps, what fell lying before and behind"""
	made = Thing(name, reach=0.8, picture=1024)
	r = made.r
	courses = [14, 13, 10, 8, 5, 3, 2, 3, 4, 7, 9, 12, 13, 14]
	wide = 4 / len(courses)
	for k, many in enumerate(courses):
		x0 = -2 + wide * k
		made.add(wall_piece(x0, x0 + wide, 0, many * 0.175), SOOTY)
	for x0, x1 in ((-2, -1.42), (1.42, 2)):
		made.add(row_of(1, (x0, 0, WALL - 0.05), (x1, 0, WALL - 0.05), (1.36, 0.26), 5), BLOCK, '#e8d2c6')
	for side in (-1, 1):
		y = side * (HALF_FOOT + 0.06)
		made.add(row_of(6, (-2, y, -0.05), (2, y, -0.05), (0.42, 0.44), 7 + side, 5), BLOCK)
	for side in (-1, 1):
		made.add(tube([(-2, side * 0.6, 1.55), (-1.2, side * 0.62, 1.52), (-0.75, side * 0.8, 1.30), (-0.55, side * 1.1, 1.05)], 0.055, 4, flat=0.5), KILN_IRON)
	spike(made, -1.72, -0.3, WALL + 0.2)
	fallen, paint = horn([(0.1, -1.15, 0.12), (0.45, -1.3, 0.14), (0.8, -1.25, 0.24)], 0.13, 7, 2)
	made.add(fallen, paint)
	for k in range(34):
		angle, far = r.uniform(0, TAU), r.uniform(0.2, 1)
		x, y = -0.1 + math.cos(angle) * far * 1.5, math.sin(angle) * far * 1.65
		up = max(0.0, 0.62 * (1 - far)) + (0.35 if abs(y) < 0.5 else 0)
		made.add(
			loose_brick(r.uniform(0, 180), (x, y, up), (r.uniform(-35, 35), r.uniform(-35, 35))), r.choice((BRICK, PALE_BRICK, SOOTY)),
			r.choice((None, '#e2c8bc', '#c9a8a4')),
		)
	for k in range(6):
		made.add(
			block(r.uniform(0.4, 0.7), 0.42, 0.3, 30 + k, 0.05).turn(r.uniform(-25, 25), r.uniform(-25, 25), r.uniform(0, 180)).move(
				r.uniform(-1.2, 1.2), r.choice((-1, 1)) * r.uniform(0.8, 1.6), 0.02,
			),
			BLOCK,
		)
	made.add(heap(2.9, 2.4, 0.42, 5, 0.1).move(-0.1, 0, -0.06), SOOTY(wide=0.2, high=0.12))
	made.add(snow_cap(1.4, 0.8, 0.16, 3).move(0.9, 0.95, 0.02), SNOW)
	return made


GAP, RISE = 4.0, 4.1


def brick_gate(name):
	"""
	7 wide, 6 high without its chimneys, a way through it 4 wide and 4 high. Nodes `gate left`, `gate right` turn on their hinges: clip
	`open`. Points `fire1`, `fire2` over the bowls of coals, `smoke1` over the chimney
	"""
	made = Thing(name, reach=1.0, picture=2048)
	wide, deep, high = 1.75, 2.3, 5.0
	for side in (-1, 1):
		x = side * 2.85
		made.add(storey(wide, deep, high, 0.86, 0.05, 3 + side).move(x, 0, 0), BRICK)
		made.add([each.move(x, 0, 0) for each in quoins(wide, deep, high, 0.86, 0.52, 40 + side * 20)], BLOCK)
		made.add([each.move(x, 0, 0) for each in girdle(wide * 0.955, deep * 0.955, 1.75)], KILN_IRON)
		made.add([each.move(x, 0, 0) for each in girdle(wide * 0.90, deep * 0.90, 3.55)], KILN_IRON)
		top_wide, top_deep = wide * 0.86, deep * 0.86
		for y in (-1, 1):
			made.add(
				row_of(
					3, (x - top_wide / 2 - 0.12, y * top_deep / 2, high - 0.05), (x + top_wide / 2 + 0.12, y * top_deep / 2, high - 0.05), (0.42, 0.32), 9 + y,
				),
				BLOCK, '#e8d2c6',
			)
		made.add(hewn(top_wide + 0.1, top_deep, 0.24, 0.05).move(x, 0, high - 0.02), BLOCK, '#e8d2c6')
		bowl = turned([(0.18, 0), (0.24, 0.12), (0.60, 0.42), (0.66, 0.56), (0.58, 0.55), (0.45, 0.42), (0.01, 0.40)], 12)
		made.add(bowl.move(x, -0.3, high + 0.2), KILN_IRON)
		made.add(heap(1.12, 1.12, 0.34, 4 + side, 0.1).move(x, -0.3, high + 0.6), COALS)
		made.node('fire1' if side < 0 else 'fire2', (x, -0.3, high + 1.0))
		foot = [row_of(3, (x - 1.0, y, -0.05), (x + 1.0, y, -0.05), (0.5, 0.5), 20 + side) for y in (-1.25, 1.25)]
		made.add([each for row in foot for each in row], BLOCK)
		glazed, paint = shard(0.8, 1.0, 0.15, 12 + side)
		made.add(glazed.turn(6, side * 10, 0).move(x + side * 0.08, -1.18, 2.1), paint)
		snow = snow_cap(1.0, 0.7, 0.12, 6 + side).move(x + side * 0.1, 0.72, high + 0.2)
		made.add(snow, SNOW)
	made.add(pierced(4.6, 5.3, 1.35, GAP, RISE).move(0, 0.05, 0), BRICK)
	made.add(way_through(GAP, RISE, 1.35).move(0, 0.05, 0), PALE_BRICK)
	made.add([each.move(0, 0.05, 0) for each in arch_stones(GAP, RISE, 0.46, 1.75, 13, 2, legs=False)], WEDGE)
	made.add(row_of(6, (-2.2, 0.05, 5.25), (2.2, 0.05, 5.25), (1.75, 0.28), 31, 1.5, 0.06), BLOCK, '#e8d2c6')
	horned_face(made, (0, -1.02, 6.15), 2.5, 1.55)
	horned_face(made, (0, 1.12, 6.0), 1.9, 1.2, turn=180)
	made.add(beam((-1.5, -0.72, 5.72), (1.5, -0.72, 5.72), 0.24, 0.24, chamfer=0.04), TIMBER)
	for x in (-0.9, 0.9):
		made.add(beam((x, -0.7, 5.72), (x, 1.0, 5.72), 0.2, 0.2, chamfer=0.03), TIMBER)
	tip = chimney(made, (2.95, 0.72, high + 0.1), 2.5, 0.62, (0.16, 0.1), 4, 8, 1, footing=False)
	made.node('smoke1', tip)
	made.add(icicles(made.r, (-1.9, -0.95, 5.2), (-0.9, -0.95, 5.2), 6, 0.5), ICE)
	made.add(icicles(made.r, (1.0, -0.95, 5.2), (2.0, -0.95, 5.2), 6, 0.45), ICE)
	for side, node in ((-1, 'gate left'), (1, 'gate right')):
		gate_leaf(made, side, node)
	turned_in = [(0, 0), (0.4, 5), (2.6, 97), (3.0, 93)]
	made.clip('open', gate__left=[(t, (0, 0, a)) for t, a in turned_in], gate__right=[(t, (0, 0, -a)) for t, a in turned_in])
	return made


def gate_leaf(thing, side, node):
	"""Half the gate: planks behind bands of iron, their curl of smoke on them in iron, spikes through it"""
	thing.node(node, (side * (GAP / 2 - 0.05), 0.3, 0))
	radius = GAP / 2 - 0.05
	for k in range(5):
		x = side * (0.21 + k * 0.385)
		reach = math.sqrt(max(0.0, 1 - ((abs(x) + 0.12) / radius) ** 2)) * radius
		thing.add(beam((x, 0.3, 0.06), (x, 0.3, RISE - GAP / 2 + reach), 0.37, 0.16, chamfer=0.02), TIMBER, node=node)
	for z in (0.5, 1.55, 2.6):
		far = radius if z < RISE - GAP / 2 else math.sqrt(max(0.0, radius**2 - (z - RISE + GAP / 2) ** 2))
		for y in (0.19, 0.41):
			thing.add(beam((side * 0.04, y, z), (side * far * 0.99, y, z), 0.05, 0.2), KILN_IRON, node=node)
		for k in range(4):
			x = side * (0.25 + k * 0.42)
			if abs(x) < far - 0.1:
				thing.add(tube([(x, 0.17, z), (x, -0.02, z)], [0.075, 0.004], 5, caps=(False, False)), KILN_IRON, node=node)
	curl = [(side * (1.02 + math.cos(a) * a * 0.034), 0.17, 2.08 + math.sin(a) * a * 0.034) for a in [0.6 + 0.62 * k for k in range(17)]]
	thing.add(tube(curl, 0.045, 5), KILN_IRON, node=node)
	thing.add(beam((side * 0.02, 0.2, 0.08), (side * 0.02, 0.2, RISE - 0.1), 0.1, 0.07), KILN_IRON, node=node)


# ------------------------------------------------------------------ chimneys and small kilns


def kiln_chimney(name):
	"""`_1` a square stack 8 high with a small fire at its foot, `_2` a round one of 6 with two pots. Point `smoke1`; `fire1` at the fire"""
	made = Thing(name, reach=0.7, picture=1024)
	r = made.r
	if name.endswith('1'):
		made.add(storey(2.3, 2.3, 1.9, 0.84, 0.05, 2), BRICK)
		made.add(quoins(2.3, 2.3, 1.9, 0.84, 0.5, 3), BLOCK)
		made.add(row_of(3, (-1.1, 0, 1.82), (1.1, 0, 1.82), (2.15, 0.26), 4), BLOCK, '#e8d2c6')
		fire_mouth(made, (0, -1.19, 0.12), 0.86, 1.15, 0.42, 0.24, 9, 3)
		made.node('fire1', (0, -1.7, 0.7))
		made.node('smoke1', chimney(made, (0, 0.05, 2.02), 6.0, 1.15, (0.34, 0.12), 4, 1, 3))
		for k in range(6):
			angle = TAU * k / 6 + 0.4
			made.add(block(0.6, 0.45, 0.34, k, 0.06).turn(0, 0, r.uniform(0, 180)).move(math.cos(angle) * 1.45, math.sin(angle) * 1.4, -0.06), BLOCK)
		made.add(heap(1.3, 0.9, 0.3, 6).move(0.95, -1.5, -0.03), ASH)
		made.add(snow_cap(1.0, 0.7, 0.14, 8).move(-0.6, 0.7, 2.05), SNOW)
	else:
		made.node('smoke1', chimney(made, (0, 0, 0), 6.0, 1.3, (-0.3, 0.1), 9, 2, 3, brick=BRICK))
		chimney(made, (0.92, 0.12, 0), 3.5, 0.74, (0.14, 0.0), 8, 5, 1, SEA)
		piece, paint = shard(0.8, 0.95, 0.35, 5)
		made.add(piece.turn(4, -12, -14).move(-0.12, -0.78, 0.55), paint)
		for k in range(9):
			angle = TAU * k / 9
			made.add(block(0.52, 0.42, 0.36, k, 0.06).turn(0, 0, r.uniform(0, 180)).move(0.3 + math.cos(angle) * 1.35, math.sin(angle) * 1.0, -0.06), BLOCK)
		made.add(snow_cap(0.9, 0.6, 0.2, 4).move(-0.9, 0.7, 0.05), SNOW)
	return made


def drum(radius_at, high, sides, top_at, thick=0.3, rows=8):
	"""A round wall with a broken rim: `radius_at(share of the height)`, `top_at(angle)` how high it still stands. Its outside, its inside"""
	points, lies, faces = [], [], []
	widest = radius_at(0)
	for layer in (0, 1):
		for row in range(rows + 1):
			for k in range(sides + 1):
				angle = TAU * k / sides
				z = min(high * row / rows, top_at(angle))
				radius = radius_at(z / high) - thick * layer
				points.append((math.cos(angle) * radius, math.sin(angle) * radius, z))
				lies.append((angle * widest, z, 0))
	size = (rows + 1) * (sides + 1)
	for layer in (0, 1):
		for row in range(rows):
			for k in range(sides):
				a = layer * size + row * (sides + 1) + k
				corners = (a, a + 1, a + sides + 2, a + sides + 1)
				if points[corners[0]][2] == points[corners[3]][2] and points[corners[1]][2] == points[corners[2]][2]:
					continue
				faces.append(corners[::-1] if layer else corners)
	top = rows * (sides + 1)
	first = len(points)
	for k in range(sides + 1):
		points += [points[top + k], points[size + top + k]]
		lies += [(k * 0.4, 0, 0), (k * 0.4, thick, 0)]
	for k in range(sides):
		a = first + k * 2
		faces.append((a, a + 2, a + 3, a + 1))
	return Shape(points, faces, lies, sharp=40)


def dead_kiln(name):
	"""A great bottle kiln gone cold, 5 across and as high, broken open on one side, snow and ash inside it"""
	made = Thing(name, reach=1.1, picture=1024)
	r = made.r
	jag = [r.uniform(-0.35, 0.35) for _ in range(24)]

	def top_at(angle):
		k = int(round(angle / TAU * 24)) % 24
		away = abs((angle - 5.35 + math.pi) % TAU - math.pi)
		return 4.7 - 3.3 * max(0.0, 1 - (away / 1.15) ** 2) ** 0.8 + jag[k]

	def radius_at(share):
		return 2.25 * (1 - 0.10 * share) - 1.15 * max(0.0, share - 0.45) ** 1.5 * 1.9

	made.add(drum(radius_at, 5.1, 24, top_at, 0.34, 9).rough(0.05, 0.7, 3), BRICK(over={'soot': 0.35, 'soot at': 1.0, 'snow': 0.45}))
	for z in (0.85, 2.3):
		made.add([each.rough(0.02, 0.5) for each in _open_band(radius_at(z / 5.1) + 0.0, z, 0.15 * TAU, 0.72 * TAU)], KILN_IRON)
	made.add([each.move(-0.75, -2.1, 0).turn(0, 0, -22) for each in arch_stones(1.3, 1.6, 0.34, 0.75, 9, 5)], WEDGE)
	made.add(hewn(1.34, 0.3, 1.5, 0.02).move(-0.75, -1.92, 0).turn(0, 0, -22), HOLLOW)
	made.add(heap(3.6, 3.4, 0.75, 7, 0.08).move(0.1, 0.1, -0.05), ASH)
	made.add(heap(2.2, 1.9, 0.62, 9, 0.08).move(0.7, -0.8, 0.12), SNOW)
	for k in range(12):
		angle = TAU * k / 12 + 0.1
		if abs(angle - 5.3) < 0.5:
			continue
		made.add(
			block(0.95, 0.5, 0.42, k, 0.07).turn(0, 0, math.degrees(angle) + 90 + r.uniform(-6, 6)).move(math.cos(angle) * 2.3, math.sin(angle) * 2.3, -0.06),
			BLOCK,
		)
	for k in range(26):
		angle, far = 5.3 + r.uniform(-0.65, 0.65), r.uniform(1.7, 3.1)
		made.add(
			loose_brick(
				r.uniform(0, 180), (math.cos(angle) * far, math.sin(angle) * far, max(0, 0.3 - (far - 1.9) * 0.3)), (r.uniform(-30, 30), r.uniform(-30, 30)),
			),
			r.choice((BRICK, PALE_BRICK)), r.choice((None, '#d8bcb4')),
		)
	piece, paint = shard(1.0, 1.1, 0.35, 8)
	made.add(piece.turn(-62, 0, 35).move(2.0, -2.1, 0.12), paint)
	made.add(snow_cap(1.8, 1.0, 0.3, 2).move(-2.0, 1.2, -0.02), SNOW)
	made.add(icicles(r, (-1.35, -2.25, 1.35), (-0.55, -2.55, 1.35), 5, 0.4), ICE)
	return made


def _open_band(radius, z, start, share, high=0.15):
	"""An iron band sprung open: part of a ring, bolted here and there"""
	steps = 16
	path = [(math.cos(start + share * k / steps) * (radius + 0.03), math.sin(start + share * k / steps) * (radius + 0.03), z) for k in range(steps + 1)]
	path.append((path[-1][0] * 1.12, path[-1][1] * 1.12, z - 0.08))
	made = [beam(a, b, 0.05, high) for a, b in zip(path, path[1:])]
	for k in range(1, steps, 3):
		x, y, _ = path[k]
		made.append(rivet((x * 1.015, y * 1.015, z), (x, y, 0), 0.055))
	return made


def kiln_vent(name):
	"""Where the mountain breathes out: a stump of brick in iron hoops, hot in its throat. Point `smoke1`. `_broken`: burst, and cold"""
	broken = name.endswith('broken')
	made = Thing(name, reach=0.6, picture=512)
	r = made.r
	jag = [r.uniform(-0.18, 0.12) for _ in range(16)]

	def top_at(angle):
		if not broken:
			return 2.45
		away = abs((angle - 5.0 + math.pi) % TAU - math.pi)
		return 2.35 - 1.75 * max(0.0, 1 - (away / 1.3) ** 2) + jag[int(round(angle / TAU * 16)) % 16]

	def radius_at(share):
		return 1.08 - 0.24 * share

	made.add(drum(radius_at, 2.45, 16, top_at, 0.26, 6).rough(0.03, 0.5, 2), BRICK if not broken else SOOTY(over={'snow': 0.4}))
	for k in range(9):
		angle = TAU * k / 9 + 0.2
		made.add(
			block(0.62, 0.42, 0.36, k, 0.06).turn(0, 0, math.degrees(angle) + 90 + r.uniform(-8, 8)).move(math.cos(angle) * 1.1, math.sin(angle) * 1.1, -0.06),
			BLOCK,
		)
	if broken:
		for z in (0.62, 1.35):
			made.add(_open_band(radius_at(z / 2.45), z, 0.95 * TAU, 0.62 * TAU, 0.12), KILN_IRON)
		made.add(heap(1.6, 1.6, 0.5, 4).move(0, 0, 0.0), ASH)
		for k in range(15):
			angle, far = 5.0 + r.uniform(-0.8, 0.8), r.uniform(0.9, 1.75)
			made.add(
				loose_brick(r.uniform(0, 180), (math.cos(angle) * far, math.sin(angle) * far, 0.02), (r.uniform(-30, 30), r.uniform(-30, 30))), PALE_BRICK,
				r.choice((None, '#d8bcb4')),
			)
		made.add(snow_cap(0.9, 0.7, 0.18, 3).move(-0.9, -0.7, -0.02), SNOW)
		return made
	for z in (0.62, 1.45, 2.12):
		made.add(band(radius_at(z / 2.45) - 0.01, z, 0.14, 0.055, 16, 2), KILN_IRON)
	for k in range(11):
		angle = TAU * k / 11
		made.add(
			hewn(0.5, 0.42, 0.24, 0.05).turn(r.uniform(-3, 3), 0, math.degrees(angle) + 90).move(math.cos(angle) * 0.76, math.sin(angle) * 0.76, 2.42), WEDGE,
		)
	made.add(heap(1.35, 1.35, 0.3, 4, 0.12).move(0, 0, 2.1), COALS)
	for k in range(5):
		x = (k - 2) * 0.26
		half = math.sqrt(0.66**2 - x * x)
		made.add(tube([(x, -half, 2.62), (x, 0, 2.72), (x, half, 2.62)], 0.04, 5), KILN_IRON)
	fire_mouth(made, (0, -1.10, 0.22), 0.5, 0.62, 0.22, 0.17, 7, 3)
	made.node('smoke1', (0, 0, 2.9))
	return made


def tunnel_arch(name):
	"""A brick arch over a way 6 wide and 6 high, 3 along the way (y)"""
	made = Thing(name, reach=1.2, picture=2048)
	gap, rise, deep, wide, high = 6.0, 6.0, 3.0, 9.2, 7.4
	made.add(pierced(wide, high, deep, gap, rise, 14), BRICK)
	made.add(way_through(gap, rise, deep, 14), PALE_BRICK(over={'soot': 0.4, 'soot at': 5.0}))
	for y in (-deep / 2 - 0.08, deep / 2 + 0.08):
		made.add([each.move(0, y, 0) for each in arch_stones(gap, rise, 0.62, 0.55, 17, 3 if y < 0 else 8)], WEDGE)
	for x in (-1, 1):
		for y in (-1, 1):
			at = (x * 4.35, y * 1.35, 0)
			made.add(storey(1.5, 1.2, 5.4, 0.72, 0.04, 5 + x + 3 * y).move(*at), BRICK)
			made.add([each.move(*at) for each in quoins(1.5, 1.2, 1.4, 0.93, 0.5, 60 + x * 10 + y * 20)], BLOCK)
			made.add([each.move(*at) for each in girdle(1.5 * 0.86, 1.2 * 0.86, 2.7, 0.15)], KILN_IRON)
			made.add(hewn(1.35, 1.1, 0.3, 0.06).move(at[0], at[1], 5.35), BLOCK, '#e8d2c6')
			spike(made, at[0], at[1], 5.65, 0.85, 0.12 * -y)
	for y in (-1.45, 1.45):
		made.add(row_of(11, (-4.7, y, high - 0.05), (4.7, y, high - 0.05), (0.62, 0.38), 12 + int(y * 2), 1.5, 0.06), BLOCK, '#e8d2c6')
	# a hump of brick on it, where the faces hang and the smoke of the way goes out
	made.add(storey(4.4, 2.5, 1.35, 0.8, 0.05, 31).move(0, 0, high - 0.02), BRICK)
	made.add([each.move(0, 0, high - 0.02) for each in quoins(4.4, 2.5, 1.35, 0.8, 0.5, 32)], BLOCK)
	made.add(row_of(5, (-1.9, 0, high + 1.28), (1.9, 0, high + 1.28), (2.25, 0.26), 33, 1.5, 0.06), BLOCK, '#e8d2c6')
	chimney(made, (1.1, 0.2, high + 1.5), 1.7, 0.6, (0.1, 0), 4, 21, 0, footing=False)
	for side in (-1, 1):
		for k in range(4):
			made.add(
				block(0.9, 0.7, 0.5, 20 + k, 0.08).turn(0, 0, made.r.uniform(-20, 20)).move(side * (4.6 + made.r.uniform(-0.3, 0.5)), -1.9 + k * 1.25, -0.08),
				BLOCK,
			)
	horned_face(made, (0, -1.58, 8.85), 2.6, 1.6)
	horned_face(made, (0, 1.58, 8.85), 2.6, 1.6, turn=180)
	for x, y, size in ((-3.4, 0.1, 2.0), (3.3, -0.1, 1.8)):
		made.add(snow_cap(size, 2.4, 0.3, int(x * 3)).move(x, y, high - 0.04), SNOW)
	for x0, x1 in ((-3.6, -1.7), (1.7, 3.5)):
		made.add(icicles(made.r, (x0, -2.1, high - 0.02), (x1, -2.1, high - 0.02), 8, 0.7, 0.06), ICE)
	return made


# ------------------------------------------------------------------ the furnace of the mountain

MOUTH_FOOT = 3.6


def blackfurnace_mouth(name):
	"""
	The mountain's own furnace, built into its rock: 26 wide, 12 deep, 20 high. A stair goes up to a mouth 6 wide and 7 high, horns stand
	round that, chimneys over it. Points: `fire1` in the mouth, `smoke1`, `smoke2` over the tallest chimneys, `light1` before the mouth
	"""
	made = Thing(name, reach=2.2, picture=2048)
	furnace_rock(made)
	furnace_front(made)
	furnace_stair(made)
	made.node('smoke1', chimney(made, (-3.0, 3.6, 13.0), 7.2, 1.7, (-0.35, 0.2), 4, 11, 3, footing=False))
	made.node('smoke2', chimney(made, (2.9, 3.7, 12.6), 5.9, 1.5, (0.4, 0.1), 8, 12, 2, footing=False))
	chimney(made, (-6.1, 2.2, 9.0), 5.6, 1.25, (-0.4, 0.0), 8, 13, 2, SEA)
	chimney(made, (6.2, 2.4, 8.6), 6.4, 1.35, (0.45, 0.1), 4, 14, 2)
	chimney(made, (0.1, 4.9, 12.4), 4.6, 1.1, (0.0, 0.2), 4, 15, 1)
	made.node('fire1', (0, -1.6, MOUTH_FOOT + 1.6))
	made.node('light1', (0, -5.0, MOUTH_FOOT + 3.0))
	return made


def furnace_rock(thing):
	"""The mountain round it: basalt standing in columns, highest beside the furnace, snow on its steps"""
	r = thing.r
	for side in (-1, 1):
		for row in range(4):
			for k in range(6):
				x = side * (6.3 + k * 1.28 + (row % 2) * 0.62)
				y = 4.6 - row * 1.75 + r.uniform(-0.25, 0.25)
				if abs(x) > 12.6:
					continue
				high = 11.8 - k * 1.5 - row * 1.8 + r.uniform(-1.5, 1.5)
				if high < 0.7:
					continue
				radius = r.uniform(0.80, 0.98)
				column = pillar(r.choice((5, 6, 6)), radius, high, k * 10 + row + 50 * (side + 1), 0.96, 0.18, 0.09)
				thing.add(column.turn(r.uniform(-1.5, 1.5), side * r.uniform(0, 5), 0).move(x, y, -0.05), BASALT(over={'snow': 0.62}))
	for k in range(7):
		x = (k - 3) * 1.75
		thing.add(pillar(6, 1.15, 12.4 - abs(k - 3) * 0.7 + r.uniform(-0.6, 0.6), 200 + k, 0.95, 0.2, 0.1).move(x, 5.1, 0), BASALT(over={'snow': 0.62}))
	for x, y, size in ((-10.6, -1.8, 1.3), (-8.4, -3.2, 1.0), (10.8, -1.6, 1.2), (8.8, -3.3, 1.1), (-12.0, 0.6, 1.0), (12.1, 0.8, 0.9)):
		thing.add(rock((size, size * 0.85, size * 0.75), int(x * 3), triangles=160).move(x, y, 0), BASALT(over={'snow': 0.55}))
	for x, y, size in ((-9.4, -3.6, 3.4), (9.9, -3.0, 3.6), (-12.2, -1.0, 2.2)):
		thing.add(heap(size, size * 0.6, 0.55, int(x), 0.06).move(x, y, -0.06), SNOW)


def furnace_front(thing):
	"""The brick: a leaning drum of it as wide as the stair, the mouth in it under horns, shoulders with small fires beside"""
	body = storey(11.6, 7.0, 13.2, 0.72, 0.16, 5, 1.7)
	thing.add(body.move(0, 2.4, 0), BRICK)
	thing.add([each.move(0, 2.4, 0) for each in quoins(11.6, 7.0, 13.2, 0.72, 1.25, 80, corners=((-1, -1), (1, -1)))], BLOCK)
	for z, share in ((11.0, 0.77), (12.1, 0.745)):
		thing.add([each.move(0, 2.4, 0) for each in girdle(11.6 * share, 7.0 * share, z, 0.34, 0.12, False)], KILN_IRON)
	for k in range(9):
		thing.add(rivet(((k - 4) * 1.05, -0.36, 11.0), (0, -1, 0), 0.14), KILN_IRON)
	thing.add(row_of(9, (-4.4, -0.25, 12.95), (4.4, -0.25, 12.95), (1.2, 0.5), 70, 2, 0.1), BLOCK, '#e8d2c6')
	thing.add(hewn(8.8, 5.2, 0.4, 0.1).move(0, 2.6, 13.0), BLOCK, '#e8d2c6')
	great_lid(thing, (0.0, 2.0, 13.3), 2.3)
	for x, y, size in ((-3.3, 0.6, 1.9), (3.2, 0.5, 2.0)):
		thing.add(snow_cap(size, size * 0.7, 0.32, int(x)).move(x, y, 13.35), SNOW)
	# the mouth, with a collar of iron and horns all round it
	place = (0, -1.05, MOUTH_FOOT)
	fire_mouth(thing, place, 6.0, 7.0, 1.5, 0.95, 15, 9, fine=0.8, dim=0.52)
	centre = MOUTH_FOOT + 4.0
	collar = [(math.cos(a) * 4.18, -2.15, centre + math.sin(a) * 4.18) for a in [math.pi * k / 18 for k in range(19)]]
	thing.add(tube(collar, 0.17, 6), KILN_IRON)
	for k in range(9):
		angle = math.radians(-6 + 192 * k / 8)
		long = 2.6 if k % 2 == 0 else 1.9
		shape, paint = horn([(0, 0, 0), (0, -0.55, long * 0.42), (0, -0.5, long * 0.75), (0, 0.1, long)], 0.36, 8, 3)
		thing.add(shape.move(0, 0, 4.15).turn(0, 90 - math.degrees(angle), 0).move(0, -1.95, centre), paint)
	# its shoulders
	for side in (-1, 1):
		x = side * 5.7
		thing.add(storey(3.0, 3.4, 8.4, 0.78, 0.08, 20 + side, 1.4).move(x, 0.2, 0), BRICK)
		thing.add([each.move(x, 0.2, 0) for each in quoins(3.0, 3.4, 8.4, 0.78, 0.8, 90 + side, corners=((-1, -1), (1, -1)))], BLOCK)
		thing.add(hewn(2.9, 3.1, 0.42, 0.1).move(x, 0.2, 8.3), BLOCK, '#e8d2c6')
		thing.add([each.move(x, 0.2, 0) for each in girdle(3.0 * 0.88, 3.4 * 0.88, 4.6, 0.24, 0.09)], KILN_IRON)
		thing.add([each.move(x, 0.2, 0) for each in girdle(3.0 * 0.81, 3.4 * 0.81, 7.3, 0.24, 0.09)], KILN_IRON)
		fire_mouth(thing, (x, -1.56, 0.4), 1.35, 1.9, 0.55, 0.36, 9, 30 + side, dim=0.6)
		fire_mouth(thing, (x, -1.36, 5.2), 0.8, 1.1, 0.4, 0.26, 7, 40 + side, bed=False, dim=0.6)
		thing.add(snow_cap(2.0, 1.6, 0.28, side + 5).move(x + side * 0.3, 0.6, 8.68), SNOW)
		thing.add(icicles(thing.r, (x - 1.2, -1.42, 8.3), (x + 1.2, -1.42, 8.3), 9, 1.3, 0.08), ICE)


def great_lid(thing, at, radius):
	"""A lid of glazed ware as big as a room, set over the heat, the fire showing under its rim"""
	profile = [
		(radius * 1.02, 0.22), (radius * 1.04, 0.42), (radius * 0.98, 0.62), (radius * 0.80, 1.10), (radius * 0.48, 1.52), (radius * 0.18, 1.70), (0.02, 1.72),
	]
	teeth = TAU * radius * 1.04 / 17
	paint = Paint('ware', teeth=((0.62, 1.12, teeth),), lines=((0.42, 0.10), (1.24, 0.07)), gold=0.8)
	thing.add(turned(profile, 24, seam=True).move(*at), paint)
	thing.add(turned([(0.16, 1.68), (0.14, 1.85), (0.36, 2.05), (0.30, 2.28), (0.02, 2.36)], 12, seam=True).move(*at), Paint('ware'))
	thing.add(turned([(radius * 0.92, 0), (radius * 0.94, 0.24)], 24).move(*at), Hot('coals', size=0.3, heat=0.6))


def furnace_stair(thing):
	"""Twelve steps up to the mouth between two walls, bowls of fire on their ends"""
	steps, start, end = 12, -7.5, -3.0
	for k in range(steps):
		y = start + (end - start) * k / (steps - 1)
		z = MOUTH_FOOT * (k + 1) / steps
		thing.add(row_of(4, (-2.55, y, z - 0.42), (2.55, y, z - 0.42), (0.62, 0.42), 100 + k, 1, 0.06), BLOCK, '#dcb8a4' if k % 2 else None)
	thing.add(hewn(6.4, 2.4, 0.5, 0.08).move(0, -1.9, MOUTH_FOOT - 0.5), BLOCK)
	thing.add(hewn(5.0, 1.6, 3.0, 0.02).move(0, -2.1, 0), HOLLOW)
	for side in (-1, 1):
		x = side * 3.05
		for k in range(4):
			y, high = -7.0 + k * 1.35, 1.45 + k * 0.95
			thing.add(storey(0.95, 1.45, high, 0.94, 0.03, 60 + k + side).move(x, y, 0), BRICK)
			thing.add(hewn(1.12, 1.5, 0.26, 0.06).move(x, y, high - 0.03), BLOCK, '#e8d2c6')
		bowl = turned([(0.2, 0), (0.28, 0.15), (0.72, 0.5), (0.8, 0.68), (0.7, 0.66), (0.5, 0.5), (0.01, 0.48)], 12)
		thing.add(bowl.move(x, -7.0, 1.65), KILN_IRON)
		thing.add(heap(1.36, 1.36, 0.42, side + 7, 0.1).move(x, -7.0, 2.12), COALS)


THINGS = {
	'brick_wall': brick_wall, 'brick_wall_broken': brick_wall_broken, 'brick_gate': brick_gate, 'tunnel_arch': tunnel_arch,
	'kiln_chimney_1': kiln_chimney, 'kiln_chimney_2': kiln_chimney, 'dead_kiln': dead_kiln, 'kiln_vent': kiln_vent, 'kiln_vent_broken': kiln_vent,
	'blackfurnace_mouth': blackfurnace_mouth, **kiln_winter.THINGS, **kiln_yard.THINGS,
}
