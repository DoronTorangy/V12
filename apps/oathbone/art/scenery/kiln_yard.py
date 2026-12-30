"""What stands and lies about in the Coldforge's yards: carts and rails, fire in bowls, ware whole and broken, slag, tools, powder"""
import math

from kit import Thing
from kiln_stuffs import (
	ASH, BLOCK, BRICK, COALS, COBALT, CREAM, GOLD, KILN_IRON, OXIDE, PALE_BRICK, SEA, TIMBER, WEDGE, Hot, arch_stones, band, block, closed, girdle, heap,
	horn, horned_face, loose_brick, mask, quoins, rivet, row_of, shard, storey, vessel,
)
from paints import Paint
from parts import ROPE, barrel, set_down
from shapes import TAU, Shape, ball, beam, curve, flat, hewn, hoop, rock, tube, turned

SLAG = Paint('lava', base='#665a72', dark='#3d344c', pale='#a796b4', low='#c4340c', high='#ff7f1c')
SACK = Paint('hide', base='#b08c62', dark='#735438', pale='#d8bd92')
ORE = Paint('stone', base='#7a5a56', dark='#4a3540', pale='#c08a62', size=0.25)


# ------------------------------------------------------------------ carts and rails

GAUGE = 0.42


def railed(thing, place, long, seed=0):
	"""Rails on sleepers along `place(metres along, metres aside)`, stones under them"""
	r = thing.r
	many = round(long / 0.5)
	for k in range(many):
		at = long * (k + 0.5) / many
		skew = r.uniform(-0.03, 0.03)
		thing.add(
			beam((*place(at - skew, -0.72 + r.uniform(-0.05, 0.05)), 0.07), (*place(at + skew, 0.72 + r.uniform(-0.05, 0.05)), 0.07), 0.2, 0.13, chamfer=0.02),
			TIMBER(grey=0.3), r.choice((None, '#d8c4ba')),
		)
	steps = max(1, round(long / 0.4)) if place(long, 0)[1] != place(0, 0)[1] else 1
	for side in (-1, 1):
		line = [(*place(long * k / steps, side * GAUGE), 0.0) for k in range(steps + 1)]
		for wide, thick, z in ((0.11, 0.035, 0.15), (0.03, 0.08, 0.20), (0.065, 0.04, 0.25)):
			for a, b in zip(line, line[1:]):
				thing.add(beam((a[0], a[1], z), (b[0], b[1], z), wide, thick), KILN_IRON)
	for k in range(round(long * 6)):
		size = r.uniform(0.07, 0.15)
		x, y = place(r.uniform(0.1, long - 0.1), r.uniform(-0.95, 0.95))
		thing.add(rock((size, size * 0.8, size * 0.6), seed + k, triangles=24).move(x, y, 0.0), BLOCK, r.choice((None, '#c9b6bc')))


def rail_straight(name):
	"""4 along x, its rails 0.84 apart, their tops at 0.27"""
	made = Thing(name, reach=0.3)
	railed(made, lambda along, aside: (along - 2, aside), 4.0, 10)
	return made


def rail_curve(name):
	"""A quarter turn in a square of 4: from the middle of its left side (x -2) to the middle of its front (y -2)"""
	made = Thing(name, reach=0.3)

	def place(along, aside):
		angle = math.pi / 2 - along / 2.0
		return -2 + math.cos(angle) * (2 + aside), -2 + math.sin(angle) * (2 + aside)

	railed(made, place, math.pi, 40)
	return made


def minecart(name):
	"""2 along x, heaped with ore, its wheels standing on the ground: 0.27 higher where it stands on rails"""
	made = Thing(name, reach=0.45, dense=1.2)
	r = made.r
	low, high = 0.60, 1.36
	for side in (-1, 1):
		for row in range(3):
			z0, z1 = low + (high - low) * row / 3, low + (high - low) * (row + 1) / 3 - 0.015
			spread0, spread1 = 0.46 + 0.14 * row / 3, 0.46 + 0.14 * (row + 1) / 3
			middle, lean = (spread0 + spread1) / 2, math.degrees(math.atan2(0.14, high - low))
			board = beam((-0.86 - 0.05 * row, 0, 0), (0.86 + 0.05 * row, 0, 0), 0.055, z1 - z0, chamfer=0.012)
			made.add(board.turn(-side * lean, 0, 0).move(0, side * middle, (z0 + z1) / 2), TIMBER, r.choice((None, '#e2cabc')))
			end = beam((0, -middle - 0.02, 0), (0, middle + 0.02, 0), 0.055, z1 - z0, chamfer=0.012)
			made.add(end.turn(0, side * lean, 0).move(side * (0.84 + 0.05 * row), 0, (z0 + z1) / 2), TIMBER, r.choice((None, '#e2cabc')))
	made.add(hewn(1.75, 0.95, 0.09, 0.02).move(0, 0, low - 0.06), TIMBER)
	for x in (-0.55, 0.55):
		for side in (-1, 1):
			made.add(beam((x, side * 0.50, low - 0.05), (x, side * 0.655, high + 0.03), 0.10, 0.045, roll=90), KILN_IRON)
			for z in (0.76, 1.2):
				made.add(rivet((x, side * (0.50 + 0.17 * (z - low)) + side * 0.03, z), (0, side, 0.2), 0.035), KILN_IRON)
	rim = [(-1.02, -0.63, high), (1.02, -0.63, high), (1.02, 0.63, high), (-1.02, 0.63, high)]
	for a, b in zip(rim, rim[1:] + rim[:1]):
		made.add(beam(a, b, 0.075, 0.06), KILN_IRON)
	for x in (-0.55, 0.55):
		made.add(tube([(x, -0.60, 0.27), (x, 0.60, 0.27)], 0.05, 6), KILN_IRON)
		for side in (-1, 1):
			made.add(beam((x, side * 0.30, 0.18), (x, side * 0.30, 0.60), 0.24, 0.09, chamfer=0.015), TIMBER)
			wheel = turned(
				[
					(0.05, -0.09), (0.09, -0.08), (0.10, -0.03), (0.20, -0.03), (0.21, -0.05), (0.27, -0.045), (0.27, 0.03), (0.32, 0.035), (0.32, 0.06),
					(0.05, 0.06),
				],
				14,
			)
			made.add(wheel.turn(side * 90, 0, 0).move(x, side * GAUGE, 0.27), KILN_IRON)
	made.add(tube(curve([(0.8, 0, 0.5), (1.12, 0, 0.46), (1.22, 0, 0.58)], 2), 0.035, 5), KILN_IRON)
	made.add(heap(1.85, 1.15, 0.24, 2, 0.06).move(0, 0, high - 0.12), ORE)
	for k in range(17):
		x, y = r.uniform(-0.75, 0.75), r.uniform(-0.42, 0.42)
		size = r.uniform(0.12, 0.23)
		up = high + 0.02 + 0.2 * (1 - (x / 0.9) ** 2 - (y / 0.55) ** 2)
		made.add(
			rock((size, size * 0.9, size * 0.8), 60 + k, triangles=40, flat_foot=False).move(x, y, up), COALS if k % 6 == 0 else ORE,
			None if k % 6 == 0 else r.choice((None, '#d8a48a', '#c9c0d8')),
		)
	return made


# ------------------------------------------------------------------ fire


def brazier(name):
	"""A bowl of coals on three horned feet, 1.4 high. Point `fire1`"""
	made = Thing(name, reach=0.35, dense=1.3)
	profile = [(0.05, 0.78), (0.22, 0.80), (0.42, 0.98), (0.50, 1.18), (0.55, 1.20), (0.55, 1.26), (0.47, 1.25), (0.38, 1.05), (0.01, 1.0)]
	made.add(turned(profile, 14), KILN_IRON)
	made.add(turned([(0.505, 1.03), (0.525, 1.05), (0.525, 1.12), (0.505, 1.14)], 14), Paint('brass', base=GOLD, green=0.1))
	for k in range(3):
		angle = TAU * k / 3 - math.pi / 2
		x, y = math.cos(angle), math.sin(angle)
		made.add(
			tube(
				curve([(x * 0.18, y * 0.18, 0.86), (x * 0.40, y * 0.40, 0.62), (x * 0.26, y * 0.26, 0.32), (x * 0.52, y * 0.52, 0.0)], 3),
				[0.05, 0.055, 0.045, 0.06], 6,
			),
			KILN_IRON,
		)
		middle = angle + math.pi / 3
		x, y = math.cos(middle), math.sin(middle)
		shape, paint = horn([(x * 0.50, y * 0.50, 1.10), (x * 0.72, y * 0.72, 1.18), (x * 0.76, y * 0.76, 1.45)], 0.07, 7, 2)
		made.add(shape, paint)
	made.add(hoop(0.30, 0.028, (0, 0, 0.36), 5, 14), KILN_IRON)
	# (coals that are black, with the fire in the cracks between them)
	burnt = Paint('lava', size=0.3, base='#2b2223', dark='#141012', pale='#4a3934')
	made.add(heap(0.94, 0.94, 0.2, 3, 0.08, 4, 12).move(0, 0, 1.08), burnt)
	for k in range(9):
		angle, far = 2.4 * k, 0.09 + 0.034 * k
		size = 0.11 + 0.03 * (k % 3)
		made.add(rock((size, size * 0.85, size * 0.75), 90 + k, triangles=30, flat_foot=False).move(math.cos(angle) * far, math.sin(angle) * far, 1.26 - far * 0.22), burnt)
	made.node('fire1', (0, 0, 1.4))
	return made


def slag_heap(name):
	"""What is raked out of the kilns, still red in its cracks: `_1` 3.6 across, `_2` 2"""
	big = name.endswith('1')
	made = Thing(name, reach=0.7)
	r = made.r
	wide = 3.4 if big else 1.9
	made.add(heap(wide, wide * 0.85, wide * 0.36, 4 if big else 7, 0.10, 5, 16), SLAG(size=1.25 if big else 0.95))
	for k in range(12 if big else 7):
		angle, far = r.uniform(0, TAU), r.uniform(0.25, 1.05) * wide * 0.5
		size = r.uniform(0.13, 0.32) * (1.2 if big else 0.9)
		up = max(0, wide * 0.33 * (1 - (far / (wide * 0.5)) ** 2) - 0.05)
		made.add(rock((size, size * 0.8, size * 0.7), 20 + k, triangles=54).move(math.cos(angle) * far, math.sin(angle) * far * 0.85, up), SLAG(size=0.8))
	piece, paint = shard(0.6, 0.6, 0.3, 3)
	made.add(piece.turn(-35, 10, 25).move(wide * 0.2, -wide * 0.32, wide * 0.10), paint)
	other, paint = shard(0.42, 0.45, 0.3, 6)
	made.add(other.turn(30, -20, 200).move(-wide * 0.28, wide * 0.12, wide * 0.20), paint(base=SEA, sign='#e9dcc0'))
	if big:
		made.add(tube([(-0.9, -1.2, 0.1), (-0.2, -0.65, 1.0), (0.2, -0.35, 1.65)], 0.035, 6), TIMBER)
		made.add(beam((-1.05, -1.2, 0.06), (-0.75, -1.4, 0.06), 0.28, 0.05), KILN_IRON)
	return made


# ------------------------------------------------------------------ ware

POTS = {
	# (radius, height) from the foot; its glaze; where its row of teeth stands; how many teeth; its curl
	'1': ([(0.26, 0), (0.46, 0.22), (0.56, 0.62), (0.42, 1.02), (0.28, 1.18), (0.30, 1.26), (0.40, 1.34)], CREAM, (1.05, 1.24), 14, 0.55),
	'2': ([(0.20, 0), (0.42, 0.16), (0.46, 0.34), (0.36, 0.56), (0.30, 0.62), (0.40, 0.70)], SEA, (0.42, 0.58), 12, 0.0),
	'3': ([(0.16, 0), (0.28, 0.20), (0.24, 0.52), (0.09, 0.84), (0.08, 1.02), (0.15, 1.12)], COBALT, (0.28, 0.44), 9, 0.0),
}


def ware_paint(kind, more=None):
	profile, glaze, (low, high), many, curl = POTS[kind]
	widest = max(radius for radius, _ in profile)
	sign = OXIDE if glaze == CREAM else '#efe2cb'
	curls = [(TAU * widest * share, 0.62, curl) for share in (0.25, 0.75)] if curl else []
	return Paint('ware', base=glaze, sign=sign, teeth=((low, high, TAU * widest / many),), lines=((low - 0.03, 0.04), (0.10, 0.05)), curls=tuple(curls))


def pot(name):
	"""Storage jar 1.35 high, bowl 0.7, bottle 1.1"""
	kind = name[-1]
	made = Thing(name, reach=0.3, dense=1.6)
	profile = POTS[kind][0]
	made.add(vessel(profile, 16, 0.05), ware_paint(kind))
	if kind == '1':
		for side in (-1, 1):
			made.add(
				tube(curve([(side * 0.44, 0, 0.98), (side * 0.66, 0, 0.98), (side * 0.62, 0, 0.70), (side * 0.52, 0, 0.62)], 2), 0.05, 6),
				ware_paint('1')(teeth=(), curls=(), lines=()),
			)
		made.add(hoop(0.335, 0.03, (0, 0, 1.19), 5, 14), ROPE)
	if kind == '3':
		made.add(tube([(0, 0, 1.06), (0.01, 0, 1.2)], [0.075, 0.09], 7), TIMBER)
	return made


def pot_broken(name):
	"""A great jar on its side with its shoulder gone, what was in it run out"""
	made = Thing(name, reach=0.35, dense=1.4)
	r = made.r
	jar = vessel([(0.26, 0), (0.46, 0.22), (0.56, 0.62), (0.50, 0.86)], 16, 0.05)
	jag = [r.uniform(-0.22, 0.12) for _ in range(17)]

	def broken(points):
		for index, (x, y, z) in enumerate(points):
			if z > 0.7:
				points[index][2] = z + jag[int((math.atan2(y, x) / TAU + 0.5) * 16)]
		return points

	made.add(jar.bent(broken).turn(0, 74, -20).move(-0.45, 0.1, 0.44), ware_paint('1'))
	made.add(heap(0.9, 0.75, 0.2, 3).move(0.75, -0.15, -0.02), ASH)
	for k in range(5):
		piece, paint = shard(r.uniform(0.28, 0.45), r.uniform(0.3, 0.42), 0.35, 20 + k, 0.045, 3)
		made.add(piece.turn(r.uniform(-85, -60), 0, r.uniform(0, 360)).move(0.35 + r.uniform(-0.2, 0.95), r.uniform(-0.75, 0.6), 0.09), paint)
	return made


def shards(name):
	"""Broken ware trodden into the ground: what the Coldforge's roads are made of"""
	made = Thing(name, reach=0.25, dense=1.4)
	r = made.r
	colours = [(CREAM, OXIDE), (CREAM, OXIDE), (SEA, '#e9dcc0'), (COBALT, '#e9dcc0'), ('#c46a44', '#6b3a2c')]
	for k in range(11 if name.endswith('1') else 7):
		angle, far = k * 2.4, 0.26 * math.sqrt(k + 0.4)
		piece, paint = shard(r.uniform(0.25, 0.5), r.uniform(0.25, 0.5), 0.35, 40 + k, 0.045, 3)
		base, sign = colours[k % 5]
		lies = r.uniform(-88, -55) if k % 4 else r.uniform(-25, 15)
		made.add(piece.turn(lies, 0, r.uniform(0, 360)).move(math.cos(angle) * far, math.sin(angle) * far, 0.06), paint(base=base, sign=sign))
	made.add(heap(1.3, 1.1, 0.07, 3), ASH)
	return made


# ------------------------------------------------------------------ tools


def old_bellows(name):
	"""Great bellows that have breathed their last: 2.6 long, their hide split"""
	made = Thing(name, reach=0.5)
	r = made.r
	leaf = [(-1.05, -0.50), (-0.6, -0.68), (0.1, -0.60), (0.8, -0.28), (1.1, -0.12), (1.1, 0.12), (0.8, 0.28), (0.1, 0.60), (-0.6, 0.68), (-1.05, 0.50)]
	for lift, tip in ((0.52, 0.0), (1.02, 16.0)):
		made.add(flat(leaf, 0.09, 0.015).turn(90, 0, 0).turn(0, tip, 0).move(0.0, 0, lift + (0.12 if tip else 0)), TIMBER)
	points, lies, faces = [], [], []
	folds, around = 6, len(leaf)
	for k in range(folds + 1):
		share = k / folds
		out = 1.02 if k % 2 else 0.86
		for j, (x, y) in enumerate(leaf):
			low, high = 0.56, 1.10 - x * math.sin(math.radians(16))
			points.append((x * out, y * out, low + (high - low) * share))
			lies.append((j * 0.4, share * 1.2, 0))
	for k in range(folds):
		for j in range(around):
			if k in (2, 3, 4) and j in (1, 2):
				continue
			a, b = k * around + j, k * around + (j + 1) % around
			faces.append((a, b, b + around, a + around))
	made.add(Shape(points, faces, lies, sharp=40), Paint('hide', base='#9a5a3c', dark='#5c3230', pale='#cf8e62'))
	made.add(
		Shape([(x * 0.84, y * 0.84, z) for x, y, z in points], [face[::-1] for face in faces], lies, sharp=40),
		Paint('hide', base='#6b4038', dark='#46292e', pale='#8d5a48'),
	)
	made.add(turned([(0.17, 0), (0.12, 0.35), (0.075, 0.75), (0.10, 0.78), (0.05, 0.76)], 10).turn(0, 90, 0).move(1.0, 0, 0.62), KILN_IRON)
	for x in (-0.75, 0.55):
		for y in (-0.42, 0.42):
			made.add(beam((x, y * (1 if x < 0 else 0.7), 0), (x, y * (1 if x < 0 else 0.7), 0.5), 0.14, 0.14, chamfer=0.02), TIMBER)
		made.add(beam((x, -0.6, 0.42), (x, 0.6, 0.42), 0.13, 0.13, chamfer=0.02), TIMBER)
	made.add(beam((-1.6, 0.0, 1.5), (-0.6, 0, 1.36), 0.12, 0.1, chamfer=0.02), TIMBER)
	made.add(hoop(0.10, 0.03, (-1.55, 0, 1.49), 5, 10, tilt=(0, 80, 0)), KILN_IRON)
	for k in range(4):
		made.add(loose_brick(r.uniform(0, 180), (r.uniform(-1, 1), r.choice((-1, 1)) * r.uniform(0.8, 1.0), 0)), PALE_BRICK)
	return made


def anvil(name):
	"""On its block, a hammer left on it"""
	made = Thing(name, reach=0.3, dense=1.5)
	block_ = turned([(0.40, 0), (0.36, 0.08), (0.34, 0.5), (0.35, 0.55), (0.02, 0.55)], 12, seam=True)
	block_.lies = block_.lies[:, [1, 0, 2]]
	made.add(block_, TIMBER)
	made.add([each for z in (0.12, 0.44) for each in band(0.355, z, 0.07, 0.03, 12, 1)], KILN_IRON)
	steel = KILN_IRON(base='#77727f', pale='#d0c9d2', rust=0.25)
	made.add(hewn(0.56, 0.34, 0.10, 0.03).move(0, 0, 0.55), steel)
	made.add(hewn(0.30, 0.20, 0.18, 0.03).move(0, 0, 0.63), steel)
	made.add(hewn(0.66, 0.27, 0.15, 0.025).move(-0.06, 0, 0.78), steel)
	made.add(tube([(0.24, 0, 0.86), (0.42, 0, 0.875), (0.62, 0, 0.91)], [0.10, 0.075, 0.012], 8), steel)
	made.add(tube([(-0.32, -0.20, 0.975), (0.12, 0.10, 0.965)], 0.022, 6), TIMBER(base='#a5714a'))
	made.add(hewn(0.13, 0.26, 0.12, 0.02).turn(0, 0, 34).move(0.12, 0.10, 0.93), steel)
	return made


def siege_debris(name):
	"""Where a wall was hit: bricks, a beam, a wheel, a face broken in two; 4 across"""
	made = Thing(name, reach=0.5, picture=1024)
	r = made.r
	made.add(heap(3.2, 2.2, 0.5, 4, 0.12), BRICK(wide=0.2, high=0.12, over={'soot': 0.6, 'soot at': 0.4}))
	for k in range(36):
		angle, far = r.uniform(0, TAU), r.uniform(0.2, 1.1)
		up = max(0, 0.46 * (1 - far * far))
		made.add(
			loose_brick(r.uniform(0, 180), (math.cos(angle) * far * 1.9, math.sin(angle) * far * 1.35, up), (r.uniform(-30, 30), r.uniform(-30, 30))),
			r.choice((BRICK, PALE_BRICK)), r.choice((None, '#d8bcb4', '#b7a0a6')),
		)
	burnt = TIMBER(burnt=0.55)
	made.add(beam((-1.7, 0.6, 0.15), (0.9, -0.1, 0.95), 0.24, 0.24, chamfer=0.03, jag=0.35), burnt)
	made.add(beam((0.4, 1.0, 0.1), (1.9, -0.5, 0.5), 0.2, 0.2, chamfer=0.03, jag=0.3), burnt)
	made.add(hoop(0.55, 0.05, (-1.2, -0.7, 0.38), 6, 14, tilt=(62, 0, 25)), KILN_IRON)
	made.add(mask(1.15, 0.72, 0.5, 0.62, 12, 9, 0.07).turn(-48, 12, 18).move(0.62, -0.75, 0.72), Hot('clay_face', frown=0.5), fine=1.3)
	shape, paint = horn([(1.25, -0.95, 0.1), (1.6, -1.05, 0.16), (1.85, -0.85, 0.3)], 0.11, 7, 2)
	made.add(shape, paint)
	for k in range(3):
		made.add(
			block(0.6, 0.45, 0.34, k, 0.06).turn(r.uniform(-20, 20), r.uniform(-20, 20), r.uniform(0, 180)).move((-1.5, 0.3, 1.6)[k], (0.2, 1.1, 0.7)[k], 0.02),
			BLOCK,
		)
	return made


# ------------------------------------------------------------------ powder


def keg(high=0.82, radius=0.30):
	return barrel(high, radius, TIMBER(base='#8a5438', dark='#4f3029', pale='#bd8558'), KILN_IRON)


def danger(thing, at, wide, high, turn=0.0):
	"""Their sign for powder, on a tile of cream clay scorched at its foot: a row of teeth pointing down at a curl of smoke"""
	tile = hewn(wide, 0.09, high, 0.025)
	tile.lies = tile.points.copy()
	tile.lies = tile.lies[:, [0, 2, 1]]
	paint = Paint('ware', teeth=((high * 0.96, high * 0.66, wide / 4),), lines=((high * 0.97, 0.05),), curls=((0, high * 0.35, high * 0.52),), gold=0.0)
	thing.add(tile.turn(0, 0, turn).move(*at), paint, fine=1.4)


def powder_store(name):
	"""
	A squat magazine, 5 x 5 x 4.5, its doors open and kegs stacked in them. Each of its parts is closed, so it can fly apart. Points `fire1` where
	it catches, `door`
	"""
	# (its foot a little lower: what stands on the ground keeps its underside, which shows when it flies)
	made = Thing(name, reach=0.8, picture=1024, foot=-0.06)
	r = made.r
	wide, deep, high, top = 4.2, 4.0, 2.7, 0.90
	gap = 1.7
	aside = (wide - gap) / 2
	# four walls, each a body of its own, about a room
	made.add(storey(wide, 0.6, high, 0.97, 0.04, 3).move(0, deep / 2 - 0.3, 0), BRICK)
	for side in (-1, 1):
		made.add(storey(0.6, deep - 0.6, high, 0.97, 0.04, 4 + side).move(side * (wide / 2 - 0.3), -0.3 + 0.0, 0), BRICK)
		made.add(storey(aside, 0.6, high, 0.97, 0.04, 6 + side).move(side * (gap + aside) / 2, -deep / 2 + 0.3, 0), BRICK)
	made.add([each for each in quoins(wide + 0.06, deep + 0.06, high, 0.97, 0.55, 3)], BLOCK)
	made.add([each.move(0, -deep / 2 + 0.22, 0) for each in arch_stones(gap, 2.2, 0.36, 0.72, 9, 4)], WEDGE)
	made.add(beam((-wide / 2 + 0.1, -deep / 2 + 0.3, high - 0.12), (wide / 2 - 0.1, -deep / 2 + 0.3, high - 0.12), 0.55, 0.3), BRICK)
	made.add(hewn(wide - 0.4, deep - 0.4, 0.16, 0.02), BLOCK)
	made.add(hewn(wide - 1.0, 0.1, 2.3, 0.02).move(0, 0.35, 0.1), Paint('plain', base='#4a3440', dark='#33243a', pale='#66464a', size=0.4))
	made.add([each for each in girdle(wide * 0.985, deep * 0.985, 2.36, 0.16, 0.06)][1:], KILN_IRON)
	# a low vault of brick over it, ribbed with iron, a vent of glazed ware on it
	vault = turned([(2.95, 0), (2.90, 0.22), (2.45, 0.72), (1.6, 1.12), (0.55, 1.30), (0.02, 1.32)], 4, seam=True).turn(0, 0, 45).scale(1.04, 1.0, 1)
	made.add(vault.move(0, 0, high - 0.02), PALE_BRICK)
	for angle in (45, 135, 225, 315):
		x, y = math.cos(math.radians(angle)), math.sin(math.radians(angle))
		rib = [(x * radius * 1.03, y * radius, high + up) for radius, up in ((2.98, 0.05), (2.92, 0.26), (2.48, 0.76), (1.62, 1.16), (0.55, 1.34))]
		made.add(tube(rib, 0.09, 6, flat=0.8), KILN_IRON)
	for y0, x0, x1 in ((-deep / 2 - 0.02, -wide / 2 - 0.1, wide / 2 + 0.1), (deep / 2 + 0.02, -wide / 2 - 0.1, wide / 2 + 0.1)):
		made.add(row_of(6, (x0, y0, high - 0.1), (x1, y0, high - 0.1), (0.5, 0.26), 11, 1.5), BLOCK, '#e8d2c6')
	pot_shape = vessel([(0.30, 0), (0.36, 0.14), (0.26, 0.36), (0.34, 0.5)], 12, 0.05)
	made.add(pot_shape.move(0, 0, high + 1.2), Paint('ware', teeth=((0.14, 0.30, TAU * 0.36 / 9),), lines=((0.12, 0.03),), soot_from=0.4))
	# its doors, thrown open
	for side in (-1, 1):
		hinge = (side * (gap / 2 + 0.05), -deep / 2 - 0.16)
		turn = side * 112
		leaf = []
		for k in range(3):
			leaf.append((beam((-side * (0.14 + k * 0.28), 0, 0.12), (-side * (0.14 + k * 0.28), 0, 1.85), 0.27, 0.09, chamfer=0.015), TIMBER))
		for z in (0.42, 1.5):
			leaf.append((beam((0, -0.06, z), (-side * 0.86, -0.06, z), 0.04, 0.13), KILN_IRON))
			leaf.append((beam((0, 0.06, z), (-side * 0.86, 0.06, z), 0.04, 0.13), KILN_IRON))
		for shape, paint in leaf:
			made.add(shape.turn(0, 0, turn).move(*hinge, 0), paint)
	# kegs in the door, stacked, and one beside it
	for x, y, z, lies in (
		(-0.42, -1.75, 0.16, 0), (0.30, -1.62, 0.16, 0), (-0.05, -1.15, 0.16, 0), (-0.10, -1.68, 0.98, 0), (0.45, -0.95, 0.16, 0), (1.72, -2.42, 0.0, 0),
		(1.05, -2.78, 0.30, 90),
	):
		set_down(made, keg(), (x, y, z), (lies, 0, r.uniform(0, 90) if not lies else 28), about=0.0)
	made.add(tube(curve([(-0.10, -1.68, 1.82), (-0.2, -2.1, 1.75), (-0.35, -2.35, 0.8), (-0.5, -2.6, 0.06), (-1.0, -2.95, 0.03)], 4), 0.022, 5), ROPE)
	# sacks of sand built up before it
	for k, (x, y, z, turn) in enumerate((
		(-2.35, -2.35, 0, 12), (-1.65, -2.55, 0, -6), (-2.0, -2.42, 0.24, 4), (2.45, -2.1, 0, 70), (2.5, -1.45, 0, 95), (2.48, -1.75, 0.24, 84),
		(-2.45, -1.7, 0, 85),
	)):
		made.add(ball((0.40, 0.24, 0.16), 2, 0.12, k).move(0, 0, 0.13).turn(0, 0, turn).move(x, y, z), SACK, r.choice((None, '#e8dcc8', '#d8c4b0')))
	danger(made, (-1.48, -deep / 2 - 0.05, 1.15), 0.72, 0.95)
	danger(made, (1.48, -deep / 2 - 0.05, 1.15), 0.72, 0.95)
	horned_face(made, (0, -deep / 2 - 0.35, 3.72), 1.45, 0.88, frown=0.9)
	danger(made, (wide / 2 + 0.03, 0.1, 1.0), 0.9, 1.15, 90)
	danger(made, (-wide / 2 - 0.03, 0.1, 1.0), 0.9, 1.15, -90)
	made.node('fire1', (-0.3, -2.4, 0.9))
	made.node('door', (0, -3.0, 0.1))
	for part in made.parts:
		part['shape'] = closed(part['shape'])
	return made


THINGS = {
	'rail_straight': rail_straight, 'rail_curve': rail_curve, 'minecart': minecart, 'brazier': brazier, 'slag_heap_1': slag_heap, 'slag_heap_2': slag_heap,
	'pot_1': pot, 'pot_2': pot, 'pot_3': pot, 'pot_broken': pot_broken, 'shards_1': shards, 'shards_2': shards,
	'old_bellows': old_bellows, 'anvil': anvil, 'siege_debris': siege_debris, 'powder_store': powder_store,
}
