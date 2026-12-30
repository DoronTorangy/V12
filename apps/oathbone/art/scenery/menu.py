"""
What the menus are made of: things one takes hold of. They are seen from near, so they are painted finer than the scenery. What moves has
its clip, one second long and even in time, so that a moment of the clip is a place of the hand: half of `swing` is at rest.
"""
import math

from mathutils import Matrix, Vector

from kit import Thing
from paints import Paint
from parts import BLACK_IRON, BRASS, CHARRED, DARK_OAK, IRON, OAK, ROPE, chain, lantern, set_down, walled
from plants import tuft
from shapes import TAU, Shape, ball, beam, cloth, curve, flat, hewn, hoop, rock, tube, turned

NEAR = 2.2
WEATHERED = Paint('wood', base='#8a6544', dark='#402c22', pale='#c39c69', grey=0.35, cracks=1.0)
FACE = Paint('wood', base='#b08a58', dark='#7c5836', pale='#d3b27c', grey=0.15, cracks=0.35, knots=0.4)
STONE = Paint('stone', base='#8d8b84', dark='#54565f', pale='#c4bca8', size=0.6, over={'moss': 0.25, 'lichen': 0.25})
SMOOTH = Paint('stone', base='#a39d90', dark='#7d7a76', pale='#c9c0ab', size=0.9, cracks=0.12)
GOLD = Paint('brass', base='#d0963a', dark='#7c4a20', pale='#ffe39a', green=0.12)
LEATHER = Paint('hide', base='#7c3f2a', dark='#40201c', pale='#b5714a')
PAGE = Paint('cloth', base='#e0cfa6', pale='#f3e8c9', torn=0, holes=0, dirt=0.15, wide=0.6, tall=0.85)
HALF = 0.5


def swing(thing, node, name='swing', much=14):
	"""From one side to the other about the front-back axis, at rest in its middle"""
	thing.clip(name, **{node: [(0, (0, -much, 0)), (HALF, (0, 0, 0)), (1, (0, much, 0))]})


def knock(thing, node, name='knock', much=18):
	thing.clip(name, **{node: [(0, (0, 0, 0)), (1, (much, 0, 0))]})


def blank(wide, high, thick=0.05, y=0.0):
	"""An empty smooth field for words, its middle on the origin, its face at -y"""
	return hewn(wide, thick, high, 0.008).move(0, y, -high / 2)


def framed(wide, high, rim=0.07, thick=0.09):
	"""Four bars round a field, their ends crossing"""
	x, z = wide / 2 + rim * 0.4, high / 2 + rim * 0.4
	bars = [beam((-x - 0.07, 0, side * z), (x + 0.07, 0, side * z), thick, rim, chamfer=0.014) for side in (-1, 1)]
	return bars + [beam((side * x, 0.004, -z), (side * x, 0.004, z), rim, thick, chamfer=0.014) for side in (-1, 1)]


# ------------------------------------------------------------------ boards for words

BOARDS = {'s': (1.5, 0.42), 'm': (1.9, 0.5), 'l': (2.4, 0.6)}
CHAIN = 0.34


def board(name):
	"""Hangs from the origin on two chains, its blank face at -y"""
	wide, high = BOARDS[name[-1]]
	made = Thing(name, dense=NEAR, stands=False, foot=-9, reach=0.12)
	made.node('board', (0, 0, 0))
	middle = -CHAIN - 0.09 - high / 2
	on = lambda shape, paint, tint=None, **more: made.add(shape, paint, tint, node='board', **more)
	planks = 2 if high < 0.45 else 3
	for k in range(planks):
		z = middle + high / 2 - high * (k + 0.5) / planks
		on(beam((-wide / 2, 0.012, z), (wide / 2, 0.012, z), 0.05, high / planks * 0.992, chamfer=0.006), FACE, (None, '#f1e6d6', '#e8dcc6')[k])
	for shape in framed(wide, high):
		on(shape.move(0, 0.01, middle), WEATHERED)
	x = wide / 2 - 0.12
	for side in (-1, 1):
		on(chain((side * x, 0, -0.01), (side * x, 0, middle + high / 2 + 0.05), 0, 0.085, 0.0125), BLACK_IRON)
		on(beam((side * x, -0.048, middle - high / 2 - 0.05), (side * x, -0.048, middle + high / 2 + 0.07), 0.06, 0.018, chamfer=0.004), BLACK_IRON)
		on(beam((side * x, 0.066, middle - high / 2 - 0.05), (side * x, 0.066, middle + high / 2 + 0.07), 0.06, 0.018, chamfer=0.004), BLACK_IRON)
		for z in (middle - high / 2 - 0.02, middle + high / 2 + 0.03):
			on(ball(0.02, 1).move(side * x, -0.06, z), BLACK_IRON)
	made.point('face', (0, -0.02, middle), 'board')
	swing(made, 'board')
	knock(made, 'board')
	return made


ARMS = ((3.9, 1), (3.25, -1), (2.6, 1), (1.95, -1), (1.3, 1))


def menu_signpost(name):
	"""A post with five arms, right and left by turns, two hooks under each: points `arm 1` (the topmost) to `arm 5` where a board hangs"""
	made = Thing(name, dense=1.7, reach=0.4, picture=1024)
	post = curve([(0, 0, -0.1), (0.05, 0, 1.4), (-0.04, 0.02, 3.0), (0.02, 0, 4.55)], 4)
	made.add(tube(post, [0.23, 0.20, 0.18, 0.15], 11, ridges=0.05), WEATHERED(cracks=1.3, over={'moss': 0.32}))
	made.add(turned([(0.17, 4.5), (0.24, 4.56), (0.22, 4.64), (0.10, 4.78), (0.02, 4.92)], 10), GOLD(green=0.4))
	for z in (0.75, 4.25):
		made.add(hoop(0.205 if z < 2 else 0.17, 0.03, (0.02 if z < 2 else 0.0, 0, z), 4, 14, flat=2.0), BLACK_IRON)
	for index, (z, side) in enumerate(ARMS):
		made.add(beam((-side * 0.28, 0, z), (side * 1.42, 0, z + 0.02), 0.13, 0.14, chamfer=0.022, taper=0.86), OAK)
		made.add(beam((side * 0.12, 0, z - 0.42), (side * 0.66, 0, z - 0.04), 0.09, 0.10, chamfer=0.015), OAK)
		for turn in (0, 90):
			made.add(tube([(side * 0.02 - 0.02, -0.2, z - 0.05 + turn / 900), (side * 0.02 + 0.02, 0.2, z + 0.05 - turn / 900)], 0.026, 5), BLACK_IRON)
		for x in (0.28, 1.22):
			made.add(hoop(0.075, 0.016, (side * x, 0, z), 4, 8, flat=1.8, tilt=(0, 90, 0)), BLACK_IRON)
			hook = [(side * x, 0, z - 0.07), (side * x, 0, z - 0.11), (side * x, -0.035, z - 0.15), (side * x, 0, z - 0.18), (side * x, 0.03, z - 0.155)]
			made.add(tube(curve(hook, 2), 0.011, 5), BLACK_IRON)
		made.point(f'arm {index + 1}', (side * 0.75, 0, z - 0.165))
	made.add(tube(curve([(0, -0.1, 4.35), (0, -0.42, 4.5), (0, -0.62, 4.42), (0, -0.64, 4.3)], 3), [0.028, 0.024, 0.02], 6), BLACK_IRON)
	made.point('lantern', (0, -0.64, 4.3))
	for k in range(9):
		angle = TAU * k / 9
		made.add(rock((0.34, 0.28, 0.26), 200 + k, triangles=130).move(math.cos(angle) * 0.42, math.sin(angle) * 0.40, 0), STONE)
	for k in range(6):
		tuft(made, made.r, (math.cos(k * 1.05) * 0.75, math.sin(k * 1.05) * 0.7, 0), 5, 0.45, 0.35, 'yarrow' if k == 2 else 'sedge', lean=0.8)
	return made


def hanging_board(name):
	"""Three metres by nearly two, on two long chains from the origin: `drop` brings it down from out of sight"""
	made = Thing(name, dense=1.9, stands=False, foot=-20, reach=0.2, picture=1024)
	wide, high, long = 3.0, 1.8, 2.0
	made.node('board', (0, 0, 0))
	on = lambda shape, paint, tint=None, **more: made.add(shape, paint, tint, node='board', **more)
	middle = -long - high / 2
	for k in range(5):
		z = middle + high / 2 - high * (k + 0.5) / 5
		on(beam((-wide / 2, 0.02, z), (wide / 2, 0.02, z), 0.07, high / 5 * 0.994, chamfer=0.008), FACE, (None, '#f1e6d6', '#e6d9c2', '#f6eede', '#ebe0cb')[k])
	for shape in framed(wide, high, 0.13, 0.15):
		on(shape.move(0, 0.01, middle), WEATHERED)
	for x in (-1, 1):
		for z in (-1, 1):
			corner = [(0, 0), (0.42, 0), (0.42, 0.06), (0.12, 0.12), (0.06, 0.42), (0, 0.42)]
			plate = flat([(-x * a, -z * b) for a, b in corner], 0.025, 0.004)
			for y in (-0.085, 0.105):
				on(plate.move(x * (wide / 2 + 0.11), y, middle + z * (high / 2 + 0.11)), GOLD(green=0.3))
		on(chain((x * 1.2, 0, 0), (x * 1.2, 0, middle + high / 2 + 0.12), 0, 0.17, 0.024), BLACK_IRON)
		on(chain((x * 1.2, 0, 3.4), (x * 1.2, 0, 0.0), 0, 0.17, 0.024), BLACK_IRON)
	made.point('face', (0, -0.02, middle), 'board')
	made.clip('drop', board=[(0, (0, 0, 0), (0, 0, 5.0)), (1, (0, 0, 0), (0, 0, 0))])
	swing(made, 'board')
	knock(made, 'board')
	return made


PLAQUES = {'s': (0.9, 0.36), 'm': (1.4, 0.6), 'l': (2.2, 1.0)}


def plaque_wood(name):
	"""Stands on its lower edge, its blank face at -y"""
	wide, high = PLAQUES[name[-1]]
	made = Thing(name, dense=NEAR, reach=0.12)
	made.add(blank(wide, high, 0.07).move(0, 0, high / 2 + 0.08), FACE)
	for shape in framed(wide, high, 0.09, 0.12):
		made.add(shape.move(0, -0.01, high / 2 + 0.08), DARK_OAK)
	for x in (-1, 1):
		for z in (0, 1):
			made.add(ball((0.05, 0.03, 0.05), 2).move(x * (wide / 2 + 0.035), -0.075, 0.045 + z * (high + 0.07)), GOLD)
		leaf = [(0, 0), (0.05, 0.05), (0.13, 0.05), (0.18, 0.0), (0.13, -0.05), (0.05, -0.05)]
		made.add(flat([(x * (a + wide / 2 + 0.08), b) for a, b in leaf], 0.05, 0.01).move(0, 0, high / 2 + 0.08), GOLD)
	made.point('face', (0, -0.035, high / 2 + 0.08))
	return made


def plaque_stone(name):
	wide, high = PLAQUES[name[-1]]
	made = Thing(name, dense=NEAR, reach=0.15)
	middle = high / 2 + 0.1
	made.add(hewn(wide + 0.24, 0.18, high + 0.2, 0.045).rough(0.012, 0.25, 3).move(0, 0.06, 0), STONE)
	made.add(blank(wide, high, 0.05).move(0, -0.035, middle), SMOOTH)
	for z in (-1, 1):
		made.add(beam((-wide / 2 - 0.05, -0.05, middle + z * (high / 2 + 0.025)), (wide / 2 + 0.05, -0.05, middle + z * (high / 2 + 0.025)), 0.05, 0.05, chamfer=0.015), STONE)
	for x in (-1, 1):
		made.add(beam((x * (wide / 2 + 0.025), -0.05, middle - high / 2), (x * (wide / 2 + 0.025), -0.05, middle + high / 2), 0.05, 0.05, chamfer=0.015), STONE)
	made.point('face', (0, -0.06, middle))
	return made


def stone_tablet(name):
	"""A slab taller than a person, a blank field 1.3 x 1.7 in it"""
	made = Thing(name, dense=1.7, reach=0.4, picture=1024)
	outline = [(-0.95, 0), (-0.92, 1.95), (-0.72, 2.4), (-0.3, 2.62), (0.3, 2.62), (0.72, 2.4), (0.92, 1.95), (0.95, 0)]
	made.add(flat(outline, 0.34, 0.05).rough(0.015, 0.3, 2).move(0, 0.05, 0.2), STONE)
	made.add(blank(1.3, 1.7, 0.05).move(0, -0.125, 1.3), SMOOTH)
	for x in (-0.7, 0.7):
		made.add(beam((x, -0.14, 0.42), (x, -0.14, 2.18), 0.07, 0.06, chamfer=0.018), STONE)
	for z in (0.42, 2.18):
		made.add(beam((-0.74, -0.14, z), (0.74, -0.14, z), 0.06, 0.07, chamfer=0.018), STONE)
	made.add(hoop(0.14, 0.022, (0, -0.135, 2.48), 5, 16, tilt=(90, 0, 0)), GOLD(green=0.4))
	made.add(ball((0.07, 0.03, 0.07), 2).move(0, -0.135, 2.48), GOLD)
	made.add(hewn(2.3, 0.9, 0.24, 0.05), STONE)
	made.point('face', (0, -0.15, 1.3))
	for k in range(6):
		tuft(made, made.r, (-1.1 + 0.42 * k, -0.5 - 0.1 * (k % 2), 0), 5, 0.4, 0.35, 'fern' if k % 3 == 0 else 'sedge', lean=0.8)
	return made


# ------------------------------------------------------------------ the table, the book


def war_table(name):
	made = Thing(name, dense=1.5, reach=0.35, picture=1024)
	wide, deep, top = 3.2, 2.2, 0.95
	made.add(hewn(wide - 0.3, deep - 0.3, 0.055, 0.006).move(0, 0, top - 0.02), Paint('hide', base='#c9a976', dark='#8c6a42', pale='#e6cfa0'), fine=1.5)
	for k in range(6):
		y = -deep / 2 + 0.12 + (deep - 0.24) * (k + 0.5) / 6
		made.add(beam((-wide / 2 + 0.05, y, top - 0.07), (wide / 2 - 0.05, y, top - 0.07), (deep - 0.24) / 6 * 0.985, 0.08), OAK)
	for side in (-1, 1):
		made.add(beam((-wide / 2, side * (deep / 2 - 0.08), top), (wide / 2, side * (deep / 2 - 0.08), top), 0.17, 0.17, chamfer=0.03), DARK_OAK)
		made.add(beam((side * (wide / 2 - 0.08), -deep / 2, top + 0.003), (side * (wide / 2 - 0.08), deep / 2, top + 0.003), 0.17, 0.17, chamfer=0.03), DARK_OAK)
		for k in range(11):
			made.add(ball((0.045, 0.03, 0.045), 1).move(-1.4 + 0.28 * k, side * (deep / 2 + 0.005), top), GOLD)
		for other in (-1, 1):
			x, y = side * (wide / 2 - 0.24), other * (deep / 2 - 0.24)
			leg = [(0.12, 0), (0.15, 0.06), (0.10, 0.14), (0.075, 0.32), (0.12, 0.52), (0.13, 0.62), (0.09, 0.70), (0.13, 0.80), (0.13, 0.88)]
			made.add(turned(leg, 10).move(x, y, 0), DARK_OAK)
		made.add(beam((side * (wide / 2 - 0.24), -deep / 2 + 0.24, 0.2), (side * (wide / 2 - 0.24), deep / 2 - 0.24, 0.2), 0.09, 0.09, chamfer=0.015), DARK_OAK)
	made.add(beam((-wide / 2 + 0.24, 0, 0.2), (wide / 2 - 0.24, 0, 0.2), 0.12, 0.09, chamfer=0.015), DARK_OAK)
	made.point('face', (0, 0, top + 0.036))
	return made


def book_stand(name):
	"""An open book on a stand: `leaf` turns a page from right to left. Points `page left`, `page right`"""
	made = Thing(name, dense=2.4, reach=0.2, picture=1024)
	made.add(turned([(0.36, 0), (0.38, 0.05), (0.30, 0.10), (0.12, 0.16), (0.08, 0.32), (0.12, 0.42), (0.07, 0.54), (0.075, 0.86), (0.14, 0.95), (0.08, 1.02)], 12), DARK_OAK)
	tip = 32
	pivot = (0, -0.02, 1.16)
	laid = lambda shape: shape.turn(tip, 0, 0).move(*pivot)
	made.add(laid(hewn(1.34, 0.96, 0.05, 0.012).move(0, 0, -0.11)), OAK)
	made.add(laid(beam((-0.67, -0.47, -0.02), (0.67, -0.47, -0.02), 0.05, 0.09, chamfer=0.012)), DARK_OAK)
	made.add(laid(hewn(1.24, 0.86, 0.022, 0.006).move(0, 0, -0.06)), LEATHER)
	for x in (-1, 1):
		for y in (-1, 1):
			made.add(laid(hewn(0.1, 0.1, 0.034, 0.01).move(x * 0.585, y * 0.395, -0.066)), GOLD)

	def leaf_at(side, lift):
		def place(across, v):
			# (its face up on both sides)
			u = across if side > 0 else 1 - across
			x = 0.585 * u
			return (side * x, (0.5 - v) * 0.80, -0.03 + lift * (math.sin(min(u * 3.2, math.pi / 2)) * (1 - 0.55 * u)) + 0.004)

		return place

	for side in (-1, 1):
		for lift in (0.04, 0.065, 0.085):
			made.add(laid(cloth(leaf_at(side, lift), 0.6, 0.85, 7, 2)), PAGE, fine=1.4 if lift == 0.085 else 0.4)
		outline = [(side * 0.585 * u, -0.036 + 0.085 * (math.sin(min(u * 3.2, math.pi / 2)) * (1 - 0.55 * u))) for u in (0, 0.1, 0.25, 0.5, 0.75, 1.0)]
		block = flat([(0, -0.045), *outline, (side * 0.585, -0.045)], 0.79)
		made.add(laid(block), Paint('plain', base='#d9c79c', dark='#a88c5c', pale='#efe2bf', size=0.06, grain=(0.2, 0.2, 5)))
		made.point('page left' if side < 0 else 'page right', tuple(laid(Shape([(side * 0.32, 0, 0.055)], [])).points[0]))
	hinge = tuple(laid(Shape([(0, 0, 0.0)], [])).points[0])
	made.node('leaf', hinge)
	made.add(laid(cloth(leaf_at(1, 0.095), 0.6, 0.85, 7, 2)), PAGE, node='leaf', fine=1.4)
	# (turned about the back of the book, which leans as the stand does)
	keys = []
	for k in range(9):
		keys.append((k / 8, about_leaning(tip, -176 * k / 8)))
	made.clip('leaf', leaf=keys)
	ribbon = [laid(Shape([(0.02, 0.42 - 0.9 * t, 0.075 if t < 0.95 else -0.02)], [])).points[0] for t in (0, 0.5, 0.95, 1.12)]
	made.add(tube([tuple(p) for p in ribbon], 0.012, 4, flat=0.3), Paint('cloth', base='#a53a2c', torn=0, holes=0))
	return made


def about_leaning(tip, turn):
	"""The turn (x, y, z in degrees) that is `turn` about an axis which leans back by `tip`"""
	axis = Matrix.Rotation(math.radians(tip), 3, 'X') @ Vector((0, 1, 0))
	return tuple(math.degrees(angle) for angle in Matrix.Rotation(math.radians(turn), 3, axis).to_euler('XYZ'))


# ------------------------------------------------------------------ what one pulls, turns and rings


def lever(name):
	"""`pull`: from up (0 s) to down (1 s), towards the one who pulls"""
	made = Thing(name, dense=2.0, reach=0.25)
	made.node('arm', (0, 0, 0.62))
	made.add(hewn(0.95, 0.75, 0.2, 0.04), STONE)
	for x in (-0.17, 0.17):
		side = [(-0.24, 0.0), (-0.19, 0.42), (-0.06, 0.62), (0.06, 0.62), (0.19, 0.42), (0.24, 0.0)]
		made.add(flat(side, 0.07, 0.012).turn(0, 0, 90).move(x, 0, 0.18), BLACK_IRON)
	for k in range(9):
		angle = math.radians(-60 + 15 * k)
		made.add(ball(0.022, 1).move(0.215, math.sin(angle) * 0.2, 0.62 - 0.02 + math.cos(angle) * 0.16 - 0.13), GOLD)
	made.add(tube([(-0.27, 0, 0.62), (0.27, 0, 0.62)], 0.055, 9), GOLD)
	made.add(tube([(0, 0, 0.55), (0, 0, 0.95), (0, 0, 1.55)], [0.055, 0.045, 0.038], 8), IRON, node='arm')
	made.add(turned([(0.05, 1.42), (0.062, 1.5), (0.052, 1.66), (0.062, 1.82), (0.07, 1.9), (0.02, 1.95)], 10), Paint('wood', base='#9b3b2a', dark='#51201b', pale='#cf7552', grey=0.05), node='arm')
	for z in (1.42, 1.86):
		made.add(hoop(0.056, 0.014, (0, 0, z), 5, 10), GOLD, node='arm')
	made.point('grip', (0, 0, 1.68), 'arm')
	made.clip('pull', arm=[(0, (-35, 0, 0)), (HALF, (0, 0, 0)), (1, (35, 0, 0))])
	return made


def ship_wheel(name):
	"""On a post, facing -y: `turn`, once round"""
	made = Thing(name, dense=1.9, reach=0.25, picture=1024)
	hub = (0, -0.24, 1.42)
	made.node('wheel', hub)
	made.add(hewn(0.95, 0.72, 0.14, 0.03), OAK)
	made.add(turned([(0.22, 0.13), (0.24, 0.2), (0.15, 0.3), (0.12, 0.55), (0.17, 0.8), (0.12, 1.0), (0.14, 1.16)], 12), DARK_OAK)
	made.add(hewn(0.36, 0.36, 0.52, 0.05).move(0, 0.02, 1.15), DARK_OAK)
	made.add(turned([(0.19, 1.66), (0.21, 1.70), (0.12, 1.78), (0.02, 1.82)], 12).move(0, 0.02, 0), GOLD)
	put = lambda shape: shape.move(*hub)
	on = lambda shape, paint: made.add(put(shape), paint, node='wheel')
	on(hoop(0.60, 0.055, sides=6, steps=32, flat=1.0, tilt=(90, 0, 0)), OAK)
	for radius in (0.54, 0.66):
		on(hoop(radius, 0.014, (0, -0.048, 0), 4, 32, tilt=(90, 0, 0)), GOLD)
	for k in range(8):
		spoke = turned([(0.045, 0.10), (0.030, 0.17), (0.044, 0.30), (0.030, 0.42), (0.036, 0.62), (0.026, 0.70), (0.044, 0.80), (0.036, 0.92), (0.01, 0.95)], 8)
		on(spoke.turn(0, 45 * k, 0), Paint('wood', base='#a5673a', dark='#50301f', pale='#d99c5f', grey=0.05) if k else GOLD)
	on(turned([(0.15, -0.07), (0.17, -0.03), (0.17, 0.03), (0.13, 0.07), (0.06, 0.10), (0.01, 0.11)], 14).turn(90, 0, 0), GOLD)
	on(tube([(0, 0, 0), (0, 0.26, 0)], 0.05, 8), IRON)
	made.clip('turn', wheel=[(k / 8, (0, 45 * k, 0)) for k in range(9)])
	return made


def slider_weight(name):
	"""A weight on a chain over a wheel: `slide`, from low to high, 1.2 m"""
	made = Thing(name, dense=1.8, reach=0.2, picture=1024)
	made.node('weight', (0.42, -0.02, 0.45))
	made.node('pulley', (0.42, -0.02, 2.32))
	made.add(hewn(1.5, 0.7, 0.16, 0.035), STONE)
	made.add(beam((-0.42, 0.05, 0.1), (-0.42, 0.05, 2.62), 0.17, 0.17, chamfer=0.03), WEATHERED)
	made.add(beam((-0.62, 0.05, 2.52), (0.78, 0.05, 2.52), 0.16, 0.17, chamfer=0.03), WEATHERED)
	made.add(beam((-0.42, 0.05, 1.85), (0.15, 0.05, 2.46), 0.11, 0.11, chamfer=0.02), WEATHERED)
	for z in range(7):
		made.add(beam((-0.42, -0.055, 0.45 + 0.2 * z), (-0.42 + (0.13 if z % 3 else 0.2), -0.055, 0.45 + 0.2 * z), 0.035, 0.02), GOLD)
	for y in (-0.09, 0.05):
		made.add(beam((0.42, y, 2.5), (0.42, y, 2.26), 0.06, 0.02), BLACK_IRON)
	wheel = turned([(0.02, -0.035), (0.15, -0.035), (0.15, -0.02), (0.115, 0), (0.15, 0.02), (0.15, 0.035), (0.02, 0.035)], 16).turn(90, 0, 0)
	made.add(wheel.move(0.42, -0.02, 2.32), GOLD, node='pulley')
	# (the chain behind the weight is as long as the way it goes: what is too much runs up over the wheel and behind the beam)
	made.add(chain((0.29, -0.02, 2.30), (0.29, -0.02, 0.62), 0, 0.09, 0.013), BLACK_IRON)
	made.add(chain((0.42, -0.02, 2.20), (0.42, -0.02, 0.86), 0, 0.09, 0.013), BLACK_IRON)
	body = [(0.03, 0.28), (0.20, 0.30), (0.235, 0.36), (0.22, 0.56), (0.15, 0.66), (0.10, 0.70), (0.11, 0.74), (0.03, 0.76)]
	made.add(turned(body, 14).move(0.42, -0.02, 0), IRON, node='weight')
	made.add(hoop(0.232, 0.018, (0.42, -0.02, 0.42), 5, 18), GOLD, node='weight')
	made.add(hoop(0.05, 0.016, (0.42, -0.02, 0.80), 5, 10, tilt=(90, 0, 0)), IRON, node='weight')
	made.add(ball((0.07, 0.03, 0.07), 2).move(0.42, -0.25, 0.48), GOLD, node='weight')
	made.clip('slide', weight=[(0, (0, 0, 0), (0, 0, 0)), (1, (0, 0, 0), (0, 0, 1.2))], pulley=[(k / 8, (0, -57 * k, 0)) for k in range(9)])
	return made


def slider_bead(name):
	"""A bead on a rod between two posts: `slide`, from left to right"""
	made = Thing(name, dense=2.2, reach=0.15)
	made.node('bead', (-0.7, 0, 0.62))
	made.add(hewn(2.1, 0.34, 0.09, 0.02), DARK_OAK)
	for x in (-0.86, 0.86):
		made.add(turned([(0.10, 0.08), (0.11, 0.14), (0.06, 0.22), (0.055, 0.42), (0.085, 0.52), (0.09, 0.70), (0.05, 0.78), (0.075, 0.86), (0.01, 0.93)], 12).move(x, 0, 0), OAK)
		made.add(hoop(0.09, 0.014, (x, 0, 0.61), 5, 12), GOLD)
	made.add(tube([(-0.84, 0, 0.62), (0.84, 0, 0.62)], 0.022, 8), BRASS)
	for k in range(9):
		x = -0.7 + 0.175 * k
		made.add(beam((x, -0.12, 0.092), (x, 0.02 if k % 4 else 0.12, 0.092), 0.018, 0.014), GOLD)
	made.add(ball((0.135, 0.15, 0.15), 3).move(-0.7, 0, 0.62), Paint('clay', base='#2f8f9a', dark='#17505e', pale='#8fe0da', glaze='#2f8f9a', glaze_to=2), node='bead')
	for x in (-0.095, 0.095):
		made.add(hoop(0.105, 0.016, (-0.7 + x, 0, 0.62), 5, 16, tilt=(0, 90, 0)), GOLD, node='bead')
	made.clip('slide', bead=[(0, (0, 0, 0), (0, 0, 0)), (1, (0, 0, 0), (1.4, 0, 0))])
	return made


def bell_post(name):
	"""A bell between two posts under a little roof: `ring`"""
	made = Thing(name, dense=1.3, reach=0.4, picture=1024)
	made.node('bell', (0, 0, 2.42))
	made.add(hewn(2.1, 1.1, 0.22, 0.05), STONE)
	for x in (-0.78, 0.78):
		made.add(beam((x, 0, 0.2), (x * 0.94, 0, 2.75), 0.19, 0.19, chamfer=0.035), WEATHERED)
		for y in (-1, 1):
			made.add(beam((x, y * 0.42, 0.22), (x * 0.97, 0, 1.0), 0.1, 0.1, chamfer=0.015), WEATHERED)
		made.add(beam((x * 0.94, 0, 2.05), (x * 0.45, 0, 2.62), 0.09, 0.1, chamfer=0.015), WEATHERED)
	made.add(beam((-1.0, 0, 2.7), (1.0, 0, 2.7), 0.17, 0.19, chamfer=0.03), WEATHERED)
	tiles = Paint('shingles', base='#4f7f86', dark='#294a54', pale='#9cc4bc', wide=0.24, high=0.2, over={'moss': 0.25})
	for side in (-1, 1):
		slab = hewn(2.45, 0.78, 0.07, 0.015)
		slab.lies = slab.points.copy()
		made.add(slab.move(0, -0.37, -0.035).turn(34, 0, 0).move(0, 0, 3.28).turn(0, 0, 0 if side < 0 else 180), tiles)
	made.add(tube([(-1.27, 0, 3.27), (1.27, 0, 3.27)], 0.07, 7), DARK_OAK)
	for x in (-0.98, 0.98):
		made.add(beam((x, 0, 2.7), (x, 0, 3.24), 0.11, 0.11), WEATHERED)
		made.add(beam((x, -0.5, 2.84), (x, 0.5, 2.84), 0.09, 0.09), WEATHERED)
	made.add(tube([(-0.72, 0, 2.42), (0.72, 0, 2.42)], 0.045, 8), IRON, node='bell')
	made.add(hewn(0.3, 0.16, 0.2, 0.03).move(0, 0, 2.30), DARK_OAK, node='bell')
	bell = [(0.0, 1.50), (0.33, 1.50), (0.40, 1.50), (0.41, 1.54), (0.34, 1.66), (0.27, 1.88), (0.24, 2.08), (0.17, 2.22), (0.0, 2.29)]
	made.add(turned(bell[2:], 18), GOLD(green=0.3), node='bell')
	made.add(turned([(0.23, 2.06), (0.255, 1.88), (0.32, 1.66), (0.385, 1.51)], 18), GOLD(base='#7c5426', green=0.4), node='bell')
	for z, radius in ((1.60, 0.385), (2.06, 0.25)):
		made.add(hoop(radius, 0.014, (0, 0, z), 4, 20), GOLD, node='bell')
	made.add(tube([(0, 0, 2.1), (0, 0, 1.5)], [0.018, 0.022], 5), IRON, node='bell')
	made.add(ball((0.065, 0.065, 0.075), 2).move(0, 0, 1.46), IRON, node='bell')
	made.add(tube(curve([(0, 0, 1.42), (0.01, -0.01, 1.1), (0, 0, 0.72)], 3), 0.02, 6), ROPE, node='bell')
	made.add(ball((0.05, 0.05, 0.07), 2).move(0, 0, 0.7), ROPE, node='bell')
	made.point('rope', (0, 0, 0.85), 'bell')
	made.clip('ring', bell=[(0, (0, -20, 0)), (HALF, (0, 0, 0)), (1, (0, 20, 0))])
	return made


def iron_gate(name):
	"""Two wings of iron between stone posts, locked: `open`, and `lock` where the lock hangs"""
	made = Thing(name, dense=1.2, reach=0.35, picture=1024)
	for side, node in ((-1, 'gate left'), (1, 'gate right')):
		made.node(node, (side * 1.42, 0, 0))
		made.add(walled(0.62, 0.62, 2.72).move(side * 1.75, 0, 0.1), Paint('masonry', wide=0.45, high=0.3, over={'moss': 0.35, 'lichen': 0.3}))
		made.add(hewn(0.82, 0.82, 0.25, 0.06).move(side * 1.75, 0, 0), STONE)
		made.add(hewn(0.80, 0.80, 0.16, 0.05).move(side * 1.75, 0, 2.82), STONE)
		made.add(ball(0.24, 2).move(side * 1.75, 0, 3.16), STONE)
		arc = lambda x: 2.35 + 0.42 * (1 - (abs(x) / 1.42)) ** 1.4
		for k in range(7):
			x = side * (0.06 + 1.32 * k / 6)
			thick = 0.032 if k in (0, 6) else 0.021
			made.add(tube([(x, 0, 0.08), (x, 0, arc(x))], thick, 6), BLACK_IRON, node=node)
			if k not in (0, 6):
				tip = [(0, 0), (0.05, 0.06), (0.025, 0.12), (0, 0.24), (-0.025, 0.12), (-0.05, 0.06)]
				made.add(flat(tip, 0.025, 0.005).move(x, 0, arc(x) - 0.02), GOLD(green=0.25), node=node)
		for z in (0.22, 1.12, 1.95):
			made.add(beam((side * 0.04, 0, z), (side * 1.42, 0, z), 0.03, 0.06), BLACK_IRON, node=node)
		for k in range(3):
			for z, way in ((1.53, 1), (0.67, -1)):
				x = side * (0.28 + 0.44 * k)
				scroll = [(x + math.cos(t) * 0.16 * (1 - t / 9), 0, z + way * math.sin(t) * 0.24 * (1 - t / 9)) for t in (j * 0.7 for j in range(9))]
				made.add(tube(scroll, 0.015, 5), BLACK_IRON, node=node)
		for z in (0.4, 1.8):
			made.add(hewn(0.16, 0.09, 0.12, 0.02).move(side * 1.44, 0, z), BLACK_IRON)
	made.node('lock', (0, -0.05, 1.12))
	made.add(hewn(0.24, 0.10, 0.26, 0.03).move(0, -0.09, 0.86), GOLD(green=0.2), node='lock')
	made.add(tube(curve([(-0.075, -0.09, 1.1), (-0.075, -0.09, 1.2), (0, -0.09, 1.27), (0.075, -0.09, 1.2), (0.075, -0.09, 1.1)], 2), 0.02, 6), IRON, node='lock')
	made.add(ball((0.03, 0.012, 0.03), 1).move(0, -0.142, 1.0), CHARRED, node='lock')
	made.add(chain((-0.2, -0.06, 1.2), (0.2, -0.06, 1.2), 0.05, 0.09, 0.013), BLACK_IRON, node='lock')
	made.clip(
		'open',
		gate__left=[(0, (0, 0, 0)), (0.2, (0, 0, 0)), (1, (0, 0, 88))],
		gate__right=[(0, (0, 0, 0)), (0.2, (0, 0, 0)), (1, (0, 0, -88))],
		lock=[(0, (0, 0, 0), (0, 0, 0)), (0.2, (0, 0, 0), (0, -0.05, -0.9)), (1, (78, 0, 0), (0, -0.05, -1.05))],
	)
	return made


def chest(name):
	"""`open` lifts its lid. What is in it shines"""
	made = Thing(name, dense=1.8, reach=0.25)
	made.node('lid', (0, 0.34, 0.52))
	wood = OAK(base='#8a5a36')
	for k in range(3):
		z = 0.10 + 0.15 * k
		for y in (-0.35, 0.35):
			made.add(beam((-0.56, y, z), (0.56, y, z), 0.05, 0.147, chamfer=0.008), wood)
		for x in (-0.55, 0.55):
			made.add(beam((x, -0.33, z), (x, 0.33, z), 0.05, 0.147, chamfer=0.008), wood)
	made.add(hewn(1.08, 0.68, 0.05).move(0, 0, 0.02), wood)
	for x in (-0.57, 0.57):
		for y in (-0.36, 0.36):
			made.add(beam((x, y, 0.0), (x, y, 0.52), 0.09, 0.09, chamfer=0.012), BLACK_IRON)
	hoard = [ball((0.48, 0.28, 0.16), 3, 0.35, 4, 0.3).move(0, 0, 0.36)]
	made.add(hoard, GOLD(green=0))
	for k in range(26):
		x, y = made.r.uniform(-0.42, 0.42), made.r.uniform(-0.24, 0.24)
		coin = turned([(0.045, 0), (0.045, 0.010), (0.0, 0.012)], 8).turn(made.r.uniform(-35, 35), made.r.uniform(-35, 35), 0)
		made.add(coin.move(x, y, 0.50 - 0.5 * (x * x * 0.55 + y * y * 1.6)), GOLD(green=0))
	made.add(ball((0.07, 0.07, 0.07), 1).move(0.2, -0.12, 0.52), Paint('lamp', light='#ff8fa0', edge='#b01f4a'))
	made.add(ball((0.06, 0.06, 0.08), 1).move(-0.24, 0.04, 0.53), Paint('lamp', light='#9ff0ff', edge='#1f7fa8'))
	for k in range(6):
		a, b = math.pi * k / 6, math.pi * (k + 1) / 6
		middle = (a + b) / 2
		plank = beam((-0.58, -math.cos(middle) * 0.36, 0.53 + math.sin(middle) * 0.26), (0.58, -math.cos(middle) * 0.36, 0.53 + math.sin(middle) * 0.26), 0.2, 0.045, roll=90 - math.degrees(middle), chamfer=0.006)
		made.add(plank, wood, node='lid')
	for x in (-0.42, 0, 0.42):
		band = [(x, -math.cos(t) * 0.40, 0.53 + math.sin(t) * 0.295) for t in (math.pi * j / 8 for j in range(9))]
		made.add(tube(band, 0.028, 4, flat=2.0), BLACK_IRON, node='lid')
	for x in (-0.555, 0.555):
		made.add(flat([(-0.36, 0), (-0.31, 0.13), (-0.18, 0.225), (0, 0.26), (0.18, 0.225), (0.31, 0.13), (0.36, 0)], 0.04).turn(0, 0, 90).move(x, 0, 0.53), wood, node='lid')
	made.add(hewn(0.17, 0.05, 0.2, 0.02).move(0, -0.41, 0.36), GOLD)
	made.add(ball((0.02, 0.01, 0.03), 1).move(0, -0.438, 0.45), CHARRED)
	made.clip('open', lid=[(0, (0, 0, 0)), (HALF, (-54, 0, 0)), (1, (-108, 0, 0))])
	return made


# ------------------------------------------------------------------ lights and papers


def lantern_(name):
	"""Hangs from the origin; its glass is the material `lamp`"""
	made = Thing(name, dense=2.6, stands=False, foot=-3, reach=0.1)
	made.node('hung', (0, 0, 0))
	for shape, paint in lantern(0.5, 0.17):
		glass = paint.kind == 'lamp'
		made.add(shape, paint, node='hung', material='lamp' if glass else None)
	made.point('lamp', (0, 0, -0.38), 'hung')
	swing(made, 'hung', much=16)
	return made


def candle(made, x, y, high, radius=0.045):
	wax = Paint('plain', base='#ead9b2', dark='#c9a66a', pale='#fff6dc', size=0.12)
	made.add(turned([(radius * 1.35, 0), (radius * 1.05, 0.03), (radius, high - 0.02), (radius * 0.8, high), (0.0, high - 0.012)], 10).move(x, y, 0), wax)
	for k in range(3):
		angle = TAU * k / 3 + high * 9
		made.add(tube([(x + math.cos(angle) * radius, y + math.sin(angle) * radius, high - 0.01), (x + math.cos(angle) * radius * 1.08, y + math.sin(angle) * radius * 1.08, high * 0.55)], [0.012, 0.016], 5), wax)
	made.add(turned([(0.0, high + 0.115), (0.010, high + 0.08), (0.020, high + 0.035), (0.0, high + 0.008)][::-1], 7).move(x, y, 0), Paint('lamp', light='#ffe08a', edge='#ff8a2a'), material='lamp')


def candles(name):
	made = Thing(name, dense=2.6, reach=0.12)
	made.add(turned([(0.30, 0.0), (0.33, 0.025), (0.31, 0.03), (0.02, 0.018)], 16), BRASS)
	for x, y, high in ((0, 0.06, 0.34), (-0.14, -0.03, 0.22), (0.13, -0.05, 0.16), (0.05, 0.19, 0.12)):
		candle(made, x, y, high)
	made.point('lamp', (0, 0.02, 0.42))
	return made


def scroll(long, radius, tint, open_=0.0):
	paper = PAGE(wide=3, tall=3)
	parts = [(tube([(-long / 2, 0, radius), (long / 2, 0, radius)], radius, 10, ridges=0.04), paper)]
	for x in (-1, 1):
		parts.append((turned([(radius * 0.45, 0), (radius * 0.45, 0.05), (radius * 0.75, 0.075), (0.0, 0.10)], 8).turn(0, 90 * x, 0).move(x * long / 2, 0, radius), DARK_OAK))
	if open_:
		parts.append((cloth(lambda u, v: ((u - 0.5) * long * 0.96, -open_ * v, 0.008 + 0.03 * math.exp(-v * 9) + 0.02 * max(0, v - 0.85) * 5), long, open_, 3, 6), paper))
	else:
		parts.append((hoop(radius * 1.04, 0.012, (0, 0, radius), 4, 10, flat=2.5, tilt=(0, 90, 0)), Paint('cloth', base=tint, torn=0, holes=0)))
	return parts


def scrolls(name):
	made = Thing(name, dense=2.4, reach=0.1)
	set_down(made, scroll(0.62, 0.05, '#a53a2c', 0.55), (0, -0.02, 0), (0, 0, 6))
	set_down(made, scroll(0.5, 0.045, '#a53a2c'), (0.1, 0.22, 0), (0, 0, -14))
	set_down(made, scroll(0.56, 0.05, '#2c6f8a'), (-0.12, 0.33, 0), (0, 0, 11))
	set_down(made, scroll(0.48, 0.045, '#5b3f92'), (0.0, 0.28, 0.085), (0, 0, 20))
	made.point('face', (0, -0.3, 0.02))
	return made


THINGS = {
	**{f'board_{size}': board for size in BOARDS},
	'menu_signpost': menu_signpost, 'war_table': war_table, 'lever': lever, 'ship_wheel': ship_wheel,
	'slider_weight': slider_weight, 'slider_bead': slider_bead, 'bell_post': bell_post, 'iron_gate': iron_gate,
	'hanging_board': hanging_board, 'book_stand': book_stand, 'chest': chest, 'lantern': lantern_, 'stone_tablet': stone_tablet,
	**{f'plaque_wood_{size}': plaque_wood for size in PLAQUES}, **{f'plaque_stone_{size}': plaque_stone for size in PLAQUES},
	'candles': candles, 'scrolls': scrolls,
}
