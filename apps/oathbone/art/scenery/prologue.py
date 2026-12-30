"""
What the prologue's film needs and no map has (`src/cinematics/prologue`): the holy bone somebody finds in the mud of the first fight, and a
cut through the earth of the field, four hundred years deep. The cut is a wall of eight pieces that stand on each other (`earth_1` the grass and
its roots, `earth_8` what lies under all of it); the camera goes down along it. Each piece is 11 m wide and 4.2 m high, its face toward -y, and
holds what its years left: the newest dead on top, with iron and buckles, then shields and wheels, then tools and fishing spears, then
only bones, in rows. A person here is 2.1 m tall, as the folk are.
"""
import math
import random

from mathutils import Vector, noise

from paints import Paint
from parts import set_down
from plants import tuft
from ruin_stuffs import *
from ruin_stuffs import LEATHER, OLD_BONE, PLATE, RUST, STONE, WOOD
from shapes import TAU, Shape, ball, beam, curve, flat, hoop, rock, tube, turned
from war import arrow, helmet, round_shield, skull, spear, sword, tower_shield, wheel

WIDE, HIGH = 11.0, 4.2
PALE_BONE = Paint('bone', base='#ddd3b8', dark='#8f7b5c', pale='#f6f0dc')
ROOT = Paint('bark', base='#5d4a3a', dark='#2c221d', pale='#8a735a', size=0.06, deep=0.012)
FINE_ROOT = Paint('plain', base='#8d7b62', dark='#4b3d30', pale='#b5a488', size=0.05)
SNOW = Paint('plain', base='#dfe4ea', dark='#a9b4c2', pale='#ffffff', size=0.5, relief=0.02)
EMBER = Paint('ember', dark='#0b0808', low='#7a2a08', high='#ffb040')
IRIS = Paint('ember', dark='#240504', low='#7a1606', high='#d8581a')
PUPIL = Paint('plain', base='#050304')
CLAW = Paint('bone', base='#5a4c4a', dark='#1f1a1b', pale='#9a8680')
DEEP_ROCK = Paint('plain', base='#4a4246', dark='#1c181b', pale='#7c7076', size=0.25, relief=0.03)
LID = Paint('plain', base='#54484a', dark='#211b1d', pale='#86777a', size=0.2, relief=0.02)
# the eye under all of it: how wide and how tall it is open, and how high in the last piece its middle is
EYE_WIDE, EYE_TALL, EYE_HIGH = 3.0, 0.95, 2.0
# the earth of each piece, from the turf down: its two beds, and the colour of what little light is left on it
BEDS = (
	(('#725b49', '#3f312b', '#a6886a'), ('#886c51', '#4c3a2e', '#c09f78')),
	(('#997857', '#574233', '#d3ac7b'), ('#8b786a', '#4f433d', '#c7af96')),
	(('#8a8178', '#4e4845', '#c7c0b7'), ('#9f855e', '#5a4936', '#d9ba84')),
	(('#a0875d', '#5b4b34', '#debe84'), ('#766354', '#403630', '#b1967b')),
	(('#604f45', '#332a27', '#947e6f'), ('#7e6f66', '#463d3a', '#b8a89f')),
	(('#76726f', '#403d3d', '#b4aeab'), ('#5b5451', '#312d2d', '#938884')),
	(('#5a5553', '#2c292a', '#8d8581'), ('#4e494d', '#262326', '#7c757d')),
	(('#474246', '#201d20', '#746c73'), ('#3e393d', '#1b181b', '#686067')),
)


def face(z0, z1, seed, lumps=0.2, across=46, up=9):
	"""A strip of the wall's face from one height to another: uneven, and leaning out here and there"""
	points, faces = [], []
	away = Vector((seed * 5.3, seed * 1.7, 0.4))
	for k in range(up + 1):
		for j in range(across + 1):
			x, z = WIDE * (j / across - 0.5), z0 + (z1 - z0) * k / up
			broad = noise.noise(Vector((x * 0.35, z * 0.5, 0)) + away)
			fine = noise.noise(Vector((x * 1.4, z * 1.9, 3)) + away)
			points.append((x, -(broad * lumps + fine * lumps * 0.35), z))
	for k in range(up):
		for j in range(across):
			a = k * (across + 1) + j
			faces.append((a, a + 1, a + across + 2, a + across + 1))
	return Shape(points, faces, sharp=60)


def teeth(size=0.16, gone=()):
	"""A row of teeth under a skull's upper jaw: `gone` are the gaps"""
	made = []
	for k in range(9):
		if k in gone:
			continue
		angle = (k - 4) * 0.27
		x, y = math.sin(angle) * 0.36 * size, -0.82 * size - math.cos(angle) * 0.2 * size
		made.append((beam((x, y, 0.3 * size), (x, y, 0.18 * size), 0.07 * size, 0.06 * size, chamfer=0.008), PALE_BONE))
	return made


def head(thing, at, turn=(0, 0, 0), size=0.2, gone=(2, 6)):
	"""A skull with its teeth, looking out of the wall"""
	set_down(thing, skull(size) + teeth(size, gone), at, turn)


def ribs(thing, at, turn=(0, 0, 0), size=1.0, count=6):
	"""A breast: the spine and what is left of its ribs, open toward us"""
	parts = []
	for k in range(count + 2):
		parts.append((ball((0.05, 0.05, 0.04), 1).move(0, 0.1, k * 0.085), OLD_BONE))
	for k in range(count):
		z = 0.1 + k * 0.085
		wide = 0.2 - 0.012 * abs(k - 2)
		for side in (-1, 1):
			if (k * 3 + side) % 7 == 0:
				continue
			path = curve([(0, 0.1, z), (side * wide, 0.06, z + 0.02), (side * wide * 1.05, -0.1, z - 0.02), (side * wide * 0.5, -0.19, z - 0.05)], 3)
			parts.append((tube(path, [0.02, 0.018, 0.015, 0.008], 5), OLD_BONE))
	for shape, paint in parts:
		thing.add(shape.scale(size).turn(*turn).move(*at), paint)


def hand(thing, at, turn=(0, 0, 0), size=1.0):
	"""The bones of a hand and its forearm, the fingers a little bent toward us, as if it still reached"""
	parts = []
	for k in range(5):
		spread = (k - 2) * 0.24 + (0.5 if k == 0 else 0)
		way = (math.sin(spread), math.cos(spread))
		start = (way[0] * 0.03 + (k - 2) * 0.02, 0.0, 0.0)
		reach = 0.095 if k else 0.06
		joints, place = [start], Vector(start)
		for bend, long in ((0.0, reach), (0.25, 0.05), (0.6, 0.035), (1.0, 0.028)):
			place = place + Vector((way[0] * long, -math.sin(bend) * long, way[1] * long * math.cos(bend)))
			joints.append(tuple(place))
		for a, b in zip(joints, joints[1:]):
			near = Vector(a) + (Vector(b) - Vector(a)) * 0.1
			parts.append((tube([tuple(near), b], [0.011, 0.009], 5), PALE_BONE))
			parts.append((ball(0.013, 1).move(*b), PALE_BONE))
	for k in range(6):
		parts.append((ball((0.017, 0.015, 0.014), 1).move((k % 3 - 1) * 0.026, 0.004, -0.02 - (k // 3) * 0.026), PALE_BONE))
	for side in (-1, 1):
		parts.append((tube([(side * 0.02, 0.0, -0.06), (side * 0.026, 0.03, -0.2), (side * 0.016, 0.12, -0.36)], [0.016, 0.013, 0.017], 6), PALE_BONE))
	for shape, paint in parts:
		thing.add(shape.scale(size).turn(*turn).move(*at), paint, fine=1.6)


def long_bone(thing, at, turn, long=0.45, paint=OLD_BONE):
	ends = [ball(0.04, 1).move(x, y, 0) for x in (-long / 2, long / 2) for y in (-0.024, 0.024)]
	thing.add([tube([(-long / 2, 0, 0), (0, 0.01, 0), (long / 2, 0, 0)], [0.03, 0.021, 0.03], 6).turn(*turn).move(*at), *[end.turn(*turn).move(*at) for end in ends]], paint)


def buckle(thing, at, turn=(0, 0, 0), size=1.0):
	"""A belt's buckle, its tongue, and a hand's width of the strap that held it"""
	parts = [
		(hoop(0.05, 0.011, (0, 0, 0), 4, 4, tilt=(90, 0, 45)), PLATE),
		(beam((-0.05, 0, 0), (0.045, -0.006, 0), 0.012, 0.01), PLATE),
		(beam((-0.05, 0.004, 0), (-0.3, 0.02, -0.02), 0.07, 0.012, bow=0.02, steps=3), LEATHER),
	]
	for shape, paint in parts:
		thing.add(shape.scale(size).turn(*turn).move(*at), paint, fine=1.5)


def helm(thing, at, turn=(0, 0, 0), people='salt', size=1.0):
	"""A helmet of one of the three: the coast's with a fin, the mountains' with a clay brow, the grass's with horns"""
	parts = list(helmet())
	if people == 'salt':
		parts.append((flat([(-0.02, 0.2), (0.16, 0.36), (0.2, 0.2), (0.12, 0.08)], 0.014, 0.004).turn(0, 0, 90), PLATE))
	elif people == 'kiln':
		parts.append((ball((0.17, 0.05, 0.07), 1).move(0, -0.15, 0.1), Paint('clay', base='#7d4a34', dark='#3f2620', pale='#a8704e')))
	else:
		for side in (-1, 1):
			parts.append((tube(curve([(side * 0.15, 0, 0.16), (side * 0.27, 0, 0.2), (side * 0.3, -0.02, 0.36)], 3), [0.035, 0.028, 0.006], 6), OLD_BONE))
	put(thing, parts, at, turn, size)


def roots(thing, r, starts, down, thick=0.07, paint=ROOT, wander=0.5, forks=2):
	"""Roots from the piece's top down into it, each forking as it goes"""
	for x in starts:
		place, path = Vector((x, -0.06, HIGH + 0.05)), []
		for step in range(6):
			path.append(tuple(place))
			place = place + Vector((r.uniform(-wander, wander), r.uniform(-0.06, 0.03), -down / 5 * r.uniform(0.7, 1.2)))
		thing.add(tube(curve(path, 3), [thick, thick * 0.8, thick * 0.55, thick * 0.3, thick * 0.12], 6), paint)
		for fork in range(forks):
			at = Vector(path[1 + fork])
			end = at + Vector((r.choice((-1, 1)) * r.uniform(0.4, 1.1), -0.03, -r.uniform(0.3, 0.9)))
			middle = (at + end) / 2 + Vector((0, -0.04, 0.12))
			thing.add(tube(curve([tuple(at), tuple(middle), tuple(end)], 3), [thick * 0.5, thick * 0.3, thick * 0.12, 0.004], 5), paint)


def hairs(thing, r, count, down=0.7):
	"""The grass's own roots: fine, pale, a mat of them under the turf"""
	for k in range(count):
		x = r.uniform(-WIDE / 2 + 0.1, WIDE / 2 - 0.1)
		long = down * r.uniform(0.3, 1)
		sway = r.uniform(-0.12, 0.12)
		thing.add(tube([(x, -0.2, HIGH + 0.02), (x + sway, -0.24, HIGH - long * 0.5), (x + sway * 1.6, -0.22, HIGH - long)], [0.008, 0.006, 0.002], 4), FINE_ROOT)


def stones(thing, r, count, low=0.0, high=HIGH, size=(0.08, 0.3)):
	for k in range(count):
		big = r.uniform(*size)
		thing.add(rock((big, big * 0.8, big * 0.7), k + int(low * 10), 8, triangles=40, flat_foot=False).turn(r.uniform(0, 90), 0, r.uniform(0, 180)).move(r.uniform(-5.2, 5.2), -0.08, r.uniform(low + 0.2, high - 0.2)), STONE)


def spot(r, low=0.3, high=HIGH - 0.3, deep=(-0.16, -0.04)):
	return (r.uniform(-4.9, 4.9), r.uniform(*deep), r.uniform(low, high))


def any_turn(r, lean=180):
	return (r.uniform(-25, 25), r.uniform(-lean, lean), r.uniform(-30, 30))


def earth(name):
	"""One piece of the cut, by its number: 1 the turf, 8 the bottom"""
	depth = int(name[-1])
	made = Thing(name, dense=1.0, stands=False, shine=1.0)
	r = made.r
	upper, lower = BEDS[depth - 1]
	middle = HIGH * r.uniform(0.4, 0.6)
	for (base, dark, pale), z0, z1, seed in ((lower, -0.05, middle + 0.1, depth * 2), (upper, middle - 0.1, HIGH + 0.05, depth * 2 + 1)):
		made.add(face(z0, z1, seed, lumps=0.2 if seed % 2 else 0.14), Paint('mud', base=base, dark=dark, pale=pale, wet=0.15))
	# (nothing of the sky behind it, and its shadow whole)
	made.add(beam((0, 0.5, 0), (0, 0.5, HIGH), WIDE, 0.6), Paint('plain', base='#151314'))
	stones(made, r, 14 if depth < 7 else 26, size=(0.06, 0.24) if depth < 7 else (0.15, 0.6))

	if depth == 1:
		# the turf: dead grass under snow, its roots, the oak's roots coming through, and the last to be buried
		for k in range(60):
			x = -WIDE / 2 + WIDE * (k + r.random()) / 60
			tuft(made, r, (x, r.uniform(-0.3, -0.05), HIGH), 5, r.uniform(0.25, 0.5), 0.3, r.choice(('dry_grass', 'grey_grass', 'grey_grass')), lean=0.5)
		for k in range(12):
			x = -WIDE / 2 + WIDE * (k + 0.5) / 12
			made.add(ball((0.62, 0.3, 0.09), 1, lumps=0.2, seed=k).move(x, -0.16, HIGH + 0.03), SNOW)
		hairs(made, r, 150)
		roots(made, r, (-3.6, -0.4, 2.9), 3.4, thick=0.09)
		head(made, (-2.2, -0.13, 2.5), (10, 0, 18), 0.21, gone=(1, 5, 6))
		helm(made, (-2.15, -0.2, 2.74), (-12, 14, 20), 'salt', 1.15)
		ribs(made, (-2.3, -0.1, 1.5), (0, 0, 12), 1.25)
		buckle(made, (-2.2, -0.3, 1.34), (0, 0, 8), 1.5)
		hand(made, (0.9, -0.26, 2.2), (-14, 0, -20), 1.7)
		long_bone(made, (1.25, -0.1, 1.5), (0, 62, 0), 0.6)
		put(made, sword(1.0), (3.4, -0.16, 1.2), (4, 24, 0))
		helm(made, (3.9, -0.15, 2.9), (30, -60, 0), 'wind', 1.15)
		head(made, (4.1, -0.1, 2.3), (-20, 0, -30), 0.2, gone=(3, 4))
		for k in range(4):
			put(made, arrow(), spot(r, 0.5, 3.4), any_turn(r))
	elif depth == 2:
		roots(made, r, (-3.3, -0.1, 3.2), 4.6, thick=0.065, forks=3)
		put(made, round_shield(0.5, 'salt'), (-3.6, -0.13, 2.9), (78, 0, 14))
		put(made, tower_shield('kiln'), (2.6, -0.1, 1.2), (4, 70, 0))
		for k, people in enumerate(('kiln', 'salt', 'wind', 'kiln')):
			x = -4.2 + k * 2.7 + r.uniform(-0.4, 0.4)
			z = r.uniform(0.7, 3.2)
			head(made, (x, -0.13, z), any_turn(r, 30), 0.2, gone=(k, k + 3))
			helm(made, (x + r.uniform(-0.5, 0.5), -0.18, z + r.uniform(0.3, 0.6)), any_turn(r, 70), people, 1.15)
			ribs(made, (x + r.uniform(-0.2, 0.2), -0.1, z - 1.0), (0, r.uniform(-20, 20), r.uniform(-25, 25)), 1.2)
		for k in range(3):
			buckle(made, spot(r, deep=(-0.3, -0.22)), any_turn(r, 40), 1.5)
		put(made, spear(2.3), (0.4, -0.14, 0.5), (0, 76, 0))
		put(made, sword(1.1), (-1.2, -0.15, 3.3), (0, -70, 6))
		hand(made, (4.5, -0.26, 1.0), (-10, 30, 150), 1.6)
	elif depth == 3:
		# the years of the great armies: they lie on each other
		for k in range(7):
			x = -4.6 + k * 1.5
			z = 0.6 + (k % 3) * 1.1 + r.uniform(-0.2, 0.2)
			head(made, (x, -0.13, z + 0.9), any_turn(r, 35), 0.2, gone=(k % 5, 7))
			ribs(made, (x, -0.1, z - 0.1), (0, r.uniform(-30, 30), r.uniform(-40, 40)), 1.15)
			long_bone(made, (x + 0.3, -0.1, z - 0.4), (0, r.uniform(0, 180), 0), 0.55)
		for k, people in enumerate(('wind', 'salt', 'kiln', 'salt', 'wind')):
			helm(made, spot(r, deep=(-0.2, -0.14)), any_turn(r, 90), people, 1.15)
		put(made, round_shield(0.52, 'wind'), (-1.4, -0.12, 3.3), (70, 0, 40))
		put(made, round_shield(0.5, 'salt'), (3.1, -0.12, 0.8), (84, 0, 0))
		put(made, wheel(0.62, missing=(2, 3)), (0.9, -0.1, 2.3), (82, 0, 30))
		for k in range(3):
			put(made, spear(2.2), spot(r, 0.6, 3.4), (0, r.uniform(60, 120), 0))
		for k in range(4):
			buckle(made, spot(r, deep=(-0.3, -0.22)), any_turn(r, 40), 1.4)
	elif depth == 4:
		# a horned beast of the grass, and the cart it drew
		set_down(made, skull(0.34), (-2.8, -0.2, 2.4), (10, 0, 30))
		for side in (-1, 1):
			horn = tube(curve([(side * 0.12, 0, 0.36), (side * 0.5, -0.04, 0.44), (side * 0.72, -0.12, 0.74)], 3), [0.07, 0.055, 0.008], 7)
			made.add(horn.turn(10, 0, 30).move(-2.8, -0.2, 2.4), Paint('bone', base='#8f7a5e', dark='#3f3028', pale='#d3bf98'))
		for k in range(8):
			x = -2.2 + k * 0.3
			made.add(ball((0.09, 0.09, 0.08), 1).move(x, -0.08, 2.2 - k * 0.07), OLD_BONE)
			if k < 7:
				path = curve([(x, -0.06, 2.2 - k * 0.07), (x + 0.03, -0.22, 1.9 - k * 0.07), (x + 0.05, -0.2, 1.45 - k * 0.05)], 3)
				made.add(tube(path, [0.035, 0.03, 0.024, 0.018, 0.012, 0.008, 0.005], 5), OLD_BONE)
		put(made, wheel(0.7, missing=(5,)), (2.6, -0.1, 1.6), (86, 0, 0))
		put(made, wheel(0.7, missing=(0, 1, 2)), (4.2, -0.12, 2.9), (70, 20, 0))
		made.add(beam((0.6, -0.08, 2.4), (3.9, -0.1, 2.0), 0.16, 0.1, jag=0.3, seed=4), WOOD)
		for k in range(5):
			head(made, spot(r, 0.4, 3.6, (-0.16, -0.1)), any_turn(r, 40), 0.19, gone=(k, k + 2, 8))
		for k in range(9):
			long_bone(made, spot(r, deep=(-0.12, -0.08)), (0, r.uniform(0, 180), 0), r.uniform(0.4, 0.6))
		for k in range(5):
			shard = turned([(0.2, 0), (0.26, 0.14), (0.2, 0.3)], 9, around=r.uniform(0.2, 0.4))
			made.add(shard.turn(*any_turn(r)).move(*spot(r)), Paint('clay', base='#8a5238', dark='#44281f', pale='#b77b55'))
	elif depth == 5:
		# before there was armour: what they farmed and fished with, and killed with
		for k in range(4):
			x = -4.2 + k * 2.6
			made.add(beam((x, -0.1, 0.8), (x + r.uniform(-0.6, 0.6), -0.12, 3.2), 0.05, 0.05, jag=0.2, seed=k), WOOD)
			for tine in (-1, 0, 1):
				made.add(tube([(x + tine * 0.06, -0.12, 0.8), (x + tine * 0.09, -0.13, 0.52)], [0.012, 0.004], 4), RUST)
		for k in range(3):
			x = -3.0 + k * 2.9
			made.add(beam((x, -0.1, 1.3), (x + 1.3, -0.12, 1.5), 0.05, 0.05, jag=0.2, seed=9 + k), WOOD)
			made.add(flat([(0, 0), (0.2, 0.05), (0.32, 0.2), (0.26, 0.24), (0.05, 0.1)], 0.02, 0.005).turn(0, 80, 0).move(x + 1.3, -0.13, 1.5), RUST)
		for k in range(8):
			head(made, spot(r, 0.4, 3.7, (-0.15, -0.1)), any_turn(r, 50), 0.19, gone=(k % 4, 5, 7))
		for k in range(4):
			ribs(made, spot(r, 0.4, 3.2, (-0.1, -0.08)), (0, r.uniform(-40, 40), r.uniform(-60, 60)), 1.1)
		for k in range(12):
			long_bone(made, spot(r, deep=(-0.12, -0.08)), (0, r.uniform(0, 180), 0), r.uniform(0.35, 0.6))
		hand(made, (-0.6, -0.26, 2.6), (-12, -30, 40), 1.6)
	elif depth == 6:
		# only bones now, and so many that they lie in beds like stone
		for row in range(5):
			for k in range(11):
				if r.random() < 0.18:
					continue
				x = -5.0 + k * 1.0 + (row % 2) * 0.5 + r.uniform(-0.15, 0.15)
				z = 0.5 + row * 0.75 + r.uniform(-0.1, 0.1)
				set_down(made, skull(r.uniform(0.17, 0.2)), (x, r.uniform(-0.12, -0.04), z), (r.uniform(-30, 30), r.uniform(-30, 30), r.uniform(-50, 50)))
		for k in range(34):
			long_bone(made, spot(r, 0.2, 4.0, (-0.1, -0.05)), (0, r.uniform(-25, 25), 0), r.uniform(0.35, 0.62))
	elif depth == 7:
		# rock, and something in it that is no rock: a claw as long as a man, older than the first of them
		for k in range(3):
			path = curve([(-2.4 + k * 0.9, -0.05, 3.9), (-1.2 + k * 0.8, -0.34, 2.9 - k * 0.2), (-1.4 + k * 0.7, -0.3, 1.7 - k * 0.3), (-2.2 + k * 0.7, -0.12, 0.9 - k * 0.25)], 4)
			made.add(tube(path, [0.22, 0.21, 0.19, 0.17, 0.15, 0.13, 0.1, 0.08, 0.06, 0.04, 0.024, 0.012, 0.004], 8), CLAW)
		for k in range(6):
			set_down(made, skull(0.18), spot(r, 2.4, 4.0, (-0.1, -0.05)), any_turn(r, 50))
		# (the first of the cracks: what is under it shows through them)
		for k in range(4):
			x = -4.4 + k * 2.7
			crack = [(x, -0.16, 0), (x + r.uniform(-0.3, 0.3), -0.2, 0.5), (x + r.uniform(-0.5, 0.5), -0.18, 1.0 + r.uniform(0, 0.5))]
			made.add(tube(curve(crack, 3), [0.03, 0.026, 0.02, 0.014, 0.008, 0.004, 0.001], 5, flat=0.5), EMBER, material='eye')
	else:
		# under everything: rock, cracked across, a red light in the cracks; and in the middle of it an eye as wide as a cart is long
		across = [(-5.4, -0.15, EYE_HIGH + 0.3), (-3.6, -0.2, EYE_HIGH - 0.1), (-EYE_WIDE / 2, -0.22, EYE_HIGH), (EYE_WIDE / 2, -0.22, EYE_HIGH), (3.4, -0.2, EYE_HIGH + 0.2), (5.4, -0.15, EYE_HIGH - 0.2)]
		made.add(tube(curve(across, 4), 0.035, 5, flat=0.5), EMBER, material='eye')
		for k in range(7):
			x = -4.8 + k * 1.6
			crack = [(x, -0.16, HIGH), (x + r.uniform(-0.3, 0.3), -0.2, HIGH - 0.6), (x + r.uniform(-0.5, 0.5), -0.18, HIGH - 1.1 - r.uniform(0, 0.5))]
			made.add(tube(curve(crack, 3), [0.034, 0.03, 0.024, 0.018, 0.01, 0.005, 0.001], 5, flat=0.5), EMBER, material='eye')
		# the eye: lit from inside, a slit down the middle of it that is darker than the rock
		made.add(ball((EYE_WIDE / 2, 0.22, EYE_TALL / 2), 3).move(0, -0.02, EYE_HIGH), IRIS, material='eye')
		made.add(ball((0.17, 0.06, EYE_TALL / 2 - 0.02), 2).move(0, -0.24, EYE_HIGH), PUPIL)
		# its rims: rock that has grown round it, the upper one a brow thick enough for the lid to go up behind
		for side, thick in ((1, 0.2), (-1, 0.15)):
			rim = [(x, -0.2 - 0.14 * (1 - (2 * x / EYE_WIDE) ** 2), EYE_HIGH + side * (EYE_TALL / 2 + 0.06) * (1 - (2 * x / (EYE_WIDE + 0.5)) ** 2)) for x in (-EYE_WIDE / 2 - 0.2, -EYE_WIDE / 4, 0, EYE_WIDE / 4, EYE_WIDE / 2 + 0.2)]
			made.add(tube(curve(rim, 5), thick, 8, jag=0.06), DEEP_ROCK)
		made.add(ball((EYE_WIDE / 2 + 0.5, 0.36, 0.62), 3, lumps=0.25, seed=5).move(0, -0.34, EYE_HIGH + EYE_TALL / 2 + 0.6), DEEP_ROCK)
		for k in range(9):
			x = -4.6 + k * 1.15
			path = curve([(x, -0.05, 4.15), (x + r.uniform(-0.2, 0.2), -0.22, 3.6), (x + r.uniform(-0.3, 0.3), -0.1, 3.3 + r.uniform(0, 0.2))], 3)
			made.add(tube(path, [0.1, 0.085, 0.07, 0.05, 0.03, 0.015, 0.004], 6), CLAW)
	return made


def earth_lid(name):
	"""
	The lid of the eye in `earth_8`, shut: stands where that piece stands, and is lifted behind the brow when the eye opens (`under.ts`)
	"""
	made = Thing(name, dense=1.0, stands=False, shine=1.0)
	made.add(ball((EYE_WIDE / 2 + 0.06, 0.1, EYE_TALL / 2 + 0.05), 3, lumps=0.06, seed=2).move(0, -0.2, EYE_HIGH), LID)
	# (the folds of it, as a lizard's has)
	for k in range(3):
		z = EYE_HIGH - 0.2 + k * 0.2
		fold = [(x, -0.3 + 0.02 * abs(x), z + 0.06 * (1 - (2 * x / EYE_WIDE) ** 2)) for x in (-1.2, -0.6, 0, 0.6, 1.2)]
		made.add(tube(curve(fold, 4), 0.02, 5), DEEP_ROCK)
	return made


def holy_bone(name):
	"""
	The bone they swore on: as long as an arm, pale as nothing else in the mud, carved round and round by somebody who had time. Held in a
	hand: its grip at the origin, its length up
	"""
	made = Thing(name, dense=3.0, stands=False)
	shaft = tube([(0, 0, -0.16), (0.004, 0, 0.1), (0, 0.004, 0.36), (0, 0, 0.62)], [0.034, 0.026, 0.027, 0.036], 10)
	made.add(shaft, PALE_BONE, fine=2.0)
	for z, sides in ((-0.16, (-1, 1)), (0.62, (-1, 1))):
		for side in sides:
			made.add(ball((0.036, 0.03, 0.034), 2).move(side * 0.024, 0, z + (0.012 if z > 0 else -0.012)), PALE_BONE)
	# the carving: rings cut into it, and a line that winds between them
	for z in (0.16, 0.2, 0.24, 0.44, 0.48, 0.52):
		made.add(hoop(0.0275, 0.004, (0, 0, z), 4, 12), Paint('plain', base='#4a3526', dark='#2a1d16', pale='#6b4e38', size=0.05))
	wind = [(math.cos(t * 1.9) * 0.028, math.sin(t * 1.9) * 0.028, 0.25 + t * 0.03) for t in range(7)]
	made.add(tube(wind, 0.0035, 4), Paint('plain', base='#4a3526', dark='#2a1d16', pale='#6b4e38', size=0.05))
	return made


THINGS = {**{f'earth_{depth}': earth for depth in range(1, 9)}, 'earth_lid': earth_lid, 'holy_bone': holy_bone}
