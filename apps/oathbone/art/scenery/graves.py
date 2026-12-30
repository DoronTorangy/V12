"""
Where the dead of four hundred years lie: rows dug in haste, open pits, mounds nobody remembers the names of, armour and bones the grass has grown
through, siege engines left where they broke, altars by the wayside, dead cattle.
"""
import math

import numpy as np

from ruin_stuffs import *
from ruin_stuffs import BLACK, BOARDS, HEMP, LEATHER, MIRE, OLD_BONE, PLATE, RAGS, RAW_WOOD, RUST, SHROUD, SKIN, STONE, TURF, WALLS, WOOD
from shapes import TAU, Shape, ball, beam, box, cloth, curve, flat, hewn, hoop, joined, melded, pillar, rock, rope, tube, turned, vec
from parts import barrel, chain, crate
from paints import Paint
from war import arrow, bone, helmet, round_shield, skull, spear, sword, tower_shield, wheel
from war_dead import COATS, TALL

EARTH = Paint('earth', base='#5b4a3b', dark='#342a26', pale='#83705a') if 'earth' in KINDS else MIRE
FRESH = Ground('mire', base='#57493d', dark='#322a27', pale='#7a6856', edge=0.22)
TALLOW = Paint('plain', base='#cbbf9c', dark='#8d8063', pale='#e8e0c4', size=0.08)
FLAME = Paint('lamp', base='#ffb84a') if 'lamp' in KINDS else None
COW = Grim('grim_hide', base='#6a4c3a', dark='#352824', pale='#94765c', drain=0.15, foot=0.1, streak=0.0, mould=0.0, blood=0.25)
OX = Grim('grim_hide', base='#8a8278', dark='#4a4543', pale='#b3aa9b', drain=0.1, foot=0.12, streak=0.0, mould=0.0, blood=0.2)
HORSE = Grim('grim_hide', base='#4c3e38', dark='#28221f', pale='#74625a', drain=0.1, foot=0.1, streak=0.0, mould=0.0, blood=0.35)


def spade(long=1.35):
	return [(tube([(0, 0, 0.32), (0.02, 0, long)], 0.022, 6), WOOD), (flat([(-0.12, 0), (0, -0.05), (0.12, 0), (0.12, 0.30), (0.03, 0.35), (-0.03, 0.35), (-0.12, 0.30)], 0.02), RUST), (tube([(-0.09, 0, long), (0.13, 0, long)], 0.02, 5), WOOD)]


def candle(thing, at, high=0.12, lit=True):
	x, y, z = at
	thing.add(turned([(0.055, 0), (0.05, 0.02), (0.032, 0.035), (0.030, high), (0.0, high + 0.004)], 7).move(x, y, z), TALLOW, fine=1.3)
	if lit:
		thing.add(turned([(0.0, 0), (0.014, 0.018), (0.0, 0.065)], 5).move(x, y, z + high), Paint('lamp'))


def marker(thing, x, y, kind, seed=0):
	"""What stands at a head: `cross` of two sticks, `board`, `sword`, `helmet` on a stick, `stone`"""
	r = random.Random(f'marker{seed}')
	lean = r.uniform(-0.14, 0.14)
	if kind == 'stick':
		thing.add(pole([(x, y, -0.05), (x + lean, y, r.uniform(0.8, 1.05))], 0.035, seed, 6, jag=0.05), WOOD)
		thing.add(pole([(x + lean * 0.6 - 0.26, y - 0.03, 0.68), (x + lean * 0.6 + 0.26, y - 0.03, 0.72)], 0.028, seed + 1, 6), WOOD)
		thing.add(lashing((x + lean * 0.68, y, 0.70), 0.045, 'z', 3, 0.014, seed), HEMP)
	elif kind == 'board':
		thing.add([each.turn(0, lean * 60, 0).move(x, y, -0.05) for each in boards(0.42, 0.85, 2, 0.045, seed, broken=0.4)], BOARDS)
	elif kind == 'sword':
		put(thing, sword(1.25), (x, y, 0.82), (180, r.uniform(-9, 9), r.uniform(-30, 30)))
	elif kind == 'helmet':
		thing.add(pole([(x, y, -0.05), (x + lean, y, 0.95)], 0.032, seed, 6), WOOD)
		put(thing, helmet(), (x + lean, y, 0.86), (r.uniform(-20, 5), r.uniform(-16, 16), r.uniform(-40, 40)), 1.05)
	else:
		thing.add(hewn(0.46, 0.14, 0.75, 0.05).rough(0.05, 0.3, seed).turn(r.uniform(-9, 9), r.uniform(-9, 9), r.uniform(-9, 9)).move(x, y, -0.06), STONE)


def grave_row(name):
	"""A row dug in one night"""
	made = Bleak(name, dense=1.25, reach=0.3, picture=512)
	r = made.r
	which = int(name[-1])
	kinds = (('stick', 'helmet', 'board', 'sword'), ('board', 'stick', 'stone'), ('stick', 'sword', 'stick', 'helmet', 'stick'))[which - 1]
	step = 1.45
	for k, kind in enumerate(kinds):
		x = (k - (len(kinds) - 1) / 2) * step + r.uniform(-0.1, 0.1)
		turn = r.uniform(-7, 7)
		made.add(heap(1.15, 2.3, r.uniform(0.30, 0.42), which * 10 + k, edge=0.8).turn(0, 0, turn).move(x, r.uniform(-0.12, 0.12), 0), FRESH)
		marker(made, x, 1.05, kind, which * 10 + k)
		if k % 2 == 0:
			for j in range(5):
				made.add(rock((0.2, 0.16, 0.13), which * 100 + k * 10 + j, 7, triangles=26).move(x + r.uniform(-0.5, 0.5), r.uniform(-1.0, 0.7), 0.12), STONE)
	if which == 1:
		put(made, spade(), (-2.1, -0.9, 0.62), (-105, 20, 40))
	if which == 3:
		crow(made, (step, 0.25, 0.33), 160)
	weeds(made, [(r.uniform(-1, 1) * len(kinds) * 0.75, r.choice((-1.25, 1.35)) + r.uniform(-0.2, 0.2)) for _ in range(6 + len(kinds))], long=0.42)
	return made


def grave_open(name):
	"""A grave that waits, the one it is for beside it"""
	made = Bleak(name, dense=1.3, reach=0.35, picture=512)
	r = made.r
	ring = []
	for k in range(26):
		angle = TAU * k / 26
		ring.append((math.cos(angle), math.sin(angle)))
	# a bank of earth round it, its inside steep and dark
	points, lies, faces = [], [], []
	for k, (c, s) in enumerate(ring):
		square = 1 / max(abs(c), abs(s)) ** 0.75
		much = r.uniform(0.85, 1.2)
		for far_x, far_y, z in ((1.45, 1.95, 0.02), (1.05, 1.55, 0.24 * much), (0.72, 1.25, 0.30 * much), (0.50, 1.05, 0.05)):
			points.append((c * far_x * square * 0.86, s * far_y * square * 0.86, z))
			lies.append((c * far_x / 1.45, s * far_x / 1.45, 0))
	for k in range(26):
		for j in range(3):
			a, b = 4 * k + j, 4 * ((k + 1) % 26) + j
			faces.append((a, b, b + 1, a + 1))
	made.add(Shape(points, faces, lies, sharp=60).rough(0.05, 0.3, 3), FRESH)
	made.add(box(1.05, 2.15, 0.02).move(0, 0, 0.045), Paint('plain', base='#2c2624', dark='#211d1d', pale='#3a312d', size=0.3))
	wrapped, ties = bundle(1.8, 0.26, 4)
	made.add(wrapped.turn(0, 0, 80).move(1.75, -0.1, 0.03), SHROUD)
	made.add([each.turn(0, 0, 80).move(1.75, -0.1, 0.03) for each in ties], HEMP)
	made.add([beam((x, -1.2, 0.05), (x + 0.1, 1.2, 0.05), 0.22, 0.04, seed=k) for k, x in enumerate((1.5, 1.76, 2.0))], BOARDS)
	put(made, spade(), (-0.95, 0.5, 0.05), (8, -14, 25))
	put(made, spade(), (-1.35, -0.7, 0.18), (-86, 0, 70))
	marker(made, 0.05, 1.62, 'stick', 9)
	weeds(made, spread(r, 8, 4.4, 4.2, hollow=0.85))
	return made


def mass_grave(name):
	"""A pit as long as a house, filled in layers. They stopped counting"""
	made = Bleak(name, dense=1.0, reach=0.5, picture=1024)
	r = made.r
	points, lies, faces = [], [], []
	count = 40
	for k in range(count):
		angle = TAU * k / count
		c, s = math.cos(angle), math.sin(angle)
		square = 1 / max(abs(c), abs(s)) ** 0.7
		much = r.uniform(0.8, 1.25) * (0.35 if -0.35 < angle - TAU * 0.75 < 0.35 else 1)
		for wide, deep, z, far in ((4.5, 3.3, 0.02, 1.0), (3.9, 2.8, 0.42 * much, 0.86), (3.35, 2.3, 0.85 * much, 0.74), (2.95, 1.95, 0.80 * much, 0.6), (2.65, 1.7, 0.05, 0.45)):
			points.append((c * wide * square * 0.88, s * deep * square * 0.88, z))
			lies.append((c * far, s * far, 0))
	for k in range(count):
		for j in range(4):
			a, b = 5 * k + j, 5 * ((k + 1) % count) + j
			faces.append((a, b, b + 1, a + 1))
	made.add(Shape(points, faces, lies, sharp=60).rough(0.13, 0.7, 5), FRESH)
	made.add(box(5.2, 3.4, 0.02).move(0, 0, 0.04), Paint('plain', base='#332b28', dark='#231f1f', pale='#463b34', size=0.4))
	coats = ['poor', 'salt', 'wind', 'poor', 'kiln', 'moth', 'poor']
	for k in range(13):
		row, place = divmod(k, 5)
		x, y, z = (place - 2 + (row % 2) * 0.5) * 0.92 + r.uniform(-0.12, 0.12), r.uniform(-0.35, 0.35), 0.08 + row * 0.24
		if k % 3 == 1:
			wrapped, ties = bundle(1.75, 0.25, k, 3)
			turn = 90 + r.uniform(-22, 22)
			made.add(wrapped.turn(0, 0, turn).move(x, y, z), SHROUD)
			made.add([each.turn(0, 0, turn).move(x, y, z) for each in ties], HEMP)
		else:
			put_body(made, lying(40 + k, k % 4 == 0, 0.15), (x, y - 0.3, z), (r.uniform(-6, 6), 0, r.uniform(-24, 24) + (180 if k % 2 else 0)), *COATS[coats[k % 7]], seed=k, scale=TALL * 0.96, detail=0.6)
	# a cart tipped empty at the low side, spades stuck in the bank
	put(made, spade(1.5), (3.35, 0.7, 0.55), (10, 16, 20))
	put(made, spade(1.4), (3.2, -0.9, 0.5), (-8, 24, 80))
	put(made, barrel(0.8, 0.28), (-3.6, -2.75, 0.0), (0, 0, 20))
	made.add(ball((0.62, 0.5, 0.16), 2, 0.2, 3).move(-2.9, -3.0, 0.02), Paint('plain', base='#aaa598', dark='#7f7a70', pale='#c9c5b8', size=0.2))
	crow(made, (-2.7, 1.6, 0.82), 30)
	crow(made, (0.7, 0.1, 0.78), -70, 1.0, 26)
	crow(made, (-0.9, -0.4, 0.66), 150, 1.0, 20)
	weeds(made, spread(r, 16, 9.4, 7.2, hollow=0.9))
	return made


def burial_mound(name):
	"""1: a great old one with a door of stones; 2: a low one with the swords of those under it; 3: a long one, broken into"""
	which = int(name[-1])
	made = Bleak(name, dense=0.85, reach=0.5, picture=1024 if which != 2 else 512)
	r = made.r
	wide, deep, high = ((8.4, 7.4, 2.5), (4.6, 4.2, 0.95), (10.0, 5.4, 1.7))[which - 1]
	made.add(heap(wide, deep, high, 60 + which, lumps=0.18, edge=0.9), TURF(base='#4a4434', dark='#2b2822', pale='#645b45', edge=0.2, grown=0.62))
	surface = lambda x, y: high * 0.93 * (0.5 + 0.5 * math.cos(math.pi * min(1, math.hypot(x / wide * 2, y / deep * 2)))) ** 0.9
	places = []
	for x, y in spread(r, 44 if which != 2 else 18, wide * 0.95, deep * 0.95, hollow=0.1):
		places.append((x, y, surface(x, y) - 0.04))
	weeds(made, places, ('dry_grass', 'grey_grass', 'dry_grass', 'dead_dock'), long=0.55)
	# the land's own grass, thick at the foot and thinner up the side
	foot = [(x, y, surface(x, y) - 0.05) for x, y in spread(random.Random(f'foot{name}'), 80 if which != 2 else 30, wide * 0.93, deep * 0.93, hollow=0.62)]
	weeds(made, foot, ('grey_grass', 'dry_grass', 'grey_grass'), long=0.42, seed=1)
	around = {1: 15, 2: 11, 3: 17}[which]
	for k in range(around):
		angle = TAU * (k + 0.5) / around
		if which == 1 and abs(angle - TAU * 0.75) < 0.42:
			continue
		size = r.uniform(0.35, 0.75) * (0.7 if which == 2 else 1)
		made.add(rock((size, size * 0.7, size * r.uniform(0.7, 1.5)), 600 + which * 30 + k, 10, triangles=70).turn(r.uniform(-14, 14), r.uniform(-14, 14), r.uniform(0, 180)).move(math.cos(angle) * wide * 0.475, math.sin(angle) * deep * 0.475, -0.08), STONE)
	if which == 2:
		for k in range(5):
			x, y = (k - 2) * 0.62 + r.uniform(-0.1, 0.1), r.uniform(-0.5, 0.4)
			put(made, sword(1.45), (x, y, surface(x, y) + 0.95), (180 + r.uniform(-9, 9), r.uniform(-12, 12), r.uniform(-40, 40)))
		put(made, helmet(), (0.3, -1.1, surface(0.3, -1.1) - 0.06), (24, 12, 30), 1.1)
		return made
	door_y = -deep / 2 + (0.55 if which == 1 else 0.45)
	at = 0.0 if which == 1 else 1.4
	for side in (-1, 1):
		made.add(hewn(0.52, 0.62, 1.75, 0.10).rough(0.08, 0.5, side + 5).turn(4, side * 4, side * 6).move(at + side * 0.86, door_y, -0.1), STONE)
		for k in range(3):
			made.add(hewn(0.6 - k * 0.08, 0.5, 0.75 - 0.18 * k, 0.09).rough(0.07, 0.4, side * 9 + k).turn(0, 0, side * (20 + 9 * k)).move(at + side * (1.42 + 0.55 * k), door_y - 0.12 * k, -0.08), STONE)
	made.add(hewn(2.7, 0.75, 0.46, 0.12).rough(0.09, 0.6, 9).turn(0, 3 if which == 1 else -9, 2).move(at, door_y, 1.58), STONE)
	made.add(box(1.3, 0.1, 1.7).move(at, door_y + 0.32, 0.0), Paint('plain', base='#262325', dark='#1d1b1f', pale='#302c2c', size=0.4))
	if which == 1:
		made.add(hewn(1.25, 0.22, 1.5, 0.07).rough(0.05, 0.5, 14).turn(-9, 3, 0).move(0.05, door_y - 0.12, -0.05), STONE)
		candle(made, (-0.55, door_y - 0.55, 0.02), 0.10, False)
		put(made, round_shield(0.5, 'wind'), (0.75, door_y - 0.55, 0.42), (14, 0, -14))
	else:
		made.add(hewn(1.2, 0.22, 1.45, 0.07).rough(0.05, 0.5, 14).turn(-84, 0, 22).move(at - 0.2, door_y - 0.9, 0.10), STONE)
		for k in range(8):
			made.add(bone(r.uniform(0.25, 0.45), 0.026).turn(0, 0, 47 * k).move(at + r.uniform(-1.1, 1.1), door_y - r.uniform(0.6, 1.9), 0.04), OLD_BONE)
		put(made, skull(), (at + 0.95, door_y - 1.05, 0.0), (0, 14, 35))
		rubble(made, 9, (at - 1.4, at + 1.4), (door_y - 1.7, door_y - 0.4), STONE, (0.14, 0.36))
	return made


# ------------------------------------------------------------------ armour and bones in the grass


def breastplate(size=1.0):
	"""The front of a cuirass, hollow, lying on its back: a shell of hammered plate with its rim"""
	across, rows = 9, 6
	points, faces = [], []
	for row in range(rows):
		t = row / (rows - 1)
		half = (0.20, 0.215, 0.245, 0.265, 0.25, 0.17)[row]
		rise = (0.13, 0.15, 0.19, 0.21, 0.18, 0.11)[row]
		for k in range(across):
			u = -1 + 2 * k / (across - 1)
			neck = 0.10 * (1 - abs(u)) ** 1.2 if row == rows - 1 else 0
			points.append((math.sin(u * 1.45) / math.sin(1.45) * half, t * 0.56 - neck, rise * math.cos(u * 1.35) + 0.018 * (1 - abs(u)) ** 3))
	for row in range(rows - 1):
		for k in range(across - 1):
			a = row * across + k
			faces.append((a, a + 1, a + across + 1, a + across))
	outer = Shape(points, faces, sharp=60)
	inner = Shape(np.array(points) * (0.93, 0.98, 0.86), [face[::-1] for face in faces], sharp=60)
	rims = [tube([points[k] for k in range(across)], 0.014, 5), tube([points[(rows - 1) * across + k] for k in range(across)], 0.014, 5)]
	return [(joined([outer, inner, *rims]).scale(size), PLATE)]


def ribs(count=6, wide=0.17, long=0.42, seed=0, thick=0.014):
	"""A rib cage lying on its back, open to the sky"""
	made = [tube([(0, -0.04, 0.02), (0, long / 2, 0.035), (0, long + 0.06, 0.02)], thick * 1.6, 5)]
	r = random.Random(f'ribs{seed}')
	for k in range(count):
		y = long * (k + 0.5) / count
		size = wide * math.sin(math.pi * (0.22 + 0.6 * (k + 0.5) / count))
		for side in (-1, 1):
			short = r.choice((1, 1, 0.72))
			path = [(side * size * math.sin(a * short) * 1.0, y + 0.03 * a, size * 1.05 * (1 - math.cos(a * short))) for a in (0.15, 0.9, 1.6, 2.3)]
			made.append(tube(path, [thick, thick, thick * 0.9, thick * 0.5], 5))
	return joined(made)


def old_armour(name):
	"""Somebody's end, long ago: plate, bones and grass"""
	which = int(name[-1])
	made = Bleak(name, dense=1.6, reach=0.25, picture=512)
	r = made.r
	made.add(heap(2.3, 1.9, 0.10, 80 + which), TURF)
	if which == 1:
		set_back = (0, 0, 24)
		put(made, breastplate(1.1), (0, -0.25, 0.02), (6, 8, 24))
		put(made, helmet(), (-0.35, 0.62, 0.0), (38, -20, 60), 1.15)
		put(made, round_shield(0.52, 'salt'), (0.75, -0.15, 0.16), (-72, 14, 0))
		put(made, sword(1.2), (-0.72, -0.35, 0.72), (172, 14, 30))
		made.add([tube(curve([(0.30, 0.18, 0.08), (0.52, 0.35, 0.10), (0.74, 0.62, 0.05)], 2), 0.026, 5), tube(curve([(-0.1, -0.35, 0.08), (-0.05, -0.8, 0.09)], 2), 0.032, 5), tube(curve([(0.12, -0.35, 0.08), (0.3, -0.75, 0.10)], 2), 0.032, 5)], OLD_BONE)
	elif which == 2:
		made.add(ribs(7, 0.2, 0.5, 2, 0.018).scale(1.1).turn(0, 12, -30).move(-0.2, -0.1, 0.02), OLD_BONE)
		put(made, skull(0.15), (0.18, 0.62, 0.0), (0, 16, -30))
		put(made, spear(2.4), (-0.05, 0.1, 0.0), (4, 24, 0))
		put(made, helmet(), (0.75, 0.35, 0.02), (165, 12, 20), 1.1)
		for k in range(4):
			made.add(bone(0.42, 0.03).turn(0, r.uniform(-8, 8), 52 * k).move(r.uniform(-0.6, 0.8), r.uniform(-0.8, -0.3), 0.05), OLD_BONE)
		for k in range(3):
			put(made, arrow(), (-0.3 + 0.16 * k, 0.05 + 0.1 * k, 0.62), (178, r.uniform(-20, 20), r.uniform(0, 90)))
	else:
		put(made, tower_shield('kiln'), (0.1, 0.25, 0.05), (-24, 9, 10))
		put(made, breastplate(1.0), (-0.65, -0.35, 0.0), (-12, 0, 130))
		put(made, sword(1.2), (0.7, -0.3, 0.06), (92, 0, 60))
		put(made, skull(0.14), (-0.2, -0.65, -0.02), (18, 0, 12))
		put(made, helmet(), (0.45, -0.75, 0.0), (20, 24, -70), 1.1)
	weeds(made, spread(r, 13, 2.2, 1.8, hollow=0.12), ('dry_grass', 'grey_grass', 'dry_grass', 'dead_dock', 'thistle'), long=0.48)
	return made


def old_bones(name):
	"""1: a horse and who rode it; 2: a beast of war, its ribs taller than a man"""
	which = int(name[-1])
	made = Bleak(name, dense=1.2 if which == 1 else 0.9, reach=0.4, picture=512 if which == 1 else 1024)
	r = made.r
	big = 1.0 if which == 1 else 2.5
	made.add(heap(3.0 * big ** 0.75, 2.0 * big ** 0.75, 0.12, 90 + which), TURF)
	spine = curve([(-1.05, 0.05, 0.10), (-0.5, 0, 0.16), (0.1, 0.02, 0.15), (0.55, -0.02, 0.12), (0.95, -0.22, 0.10), (1.25, -0.5, 0.06)], 3)
	knots = []
	for a, b in zip(spine[:-1], spine[1:]):
		knots.append(tube([a, a + (b - a) * 0.8], [0.055, 0.042], 6))
		knots.append(tube([(a + b) / 2, (a + b) / 2 + vec(0, 0.10, 0.09)], [0.03, 0.012], 4))
	for k in range(9):
		x = -0.42 + 0.105 * k
		size = 0.44 * math.sin(math.pi * (0.25 + 0.55 * k / 8))
		for side in (-1, 1):
			short = r.choice((1, 1, 0.65, 1))
			path = [(x + 0.05 * a, side * size * math.sin(a * short), 0.13 + size * 1.15 * (1 - math.cos(a * short)) * (1 if side < 0 else 0.85)) for a in (0.1, 0.7, 1.3, 1.9, 2.4)]
			knots.append(tube(path, [0.026, 0.026, 0.023, 0.018, 0.010], 5))
	for x, y, way in ((-0.95, -0.3, 200), (-0.8, -0.45, 250), (0.55, -0.55, 285), (0.75, -0.6, 310)):
		knots.append(bone(0.52, 0.036).turn(0, 0, way).move(x, y, 0.05))
		knots.append(bone(0.42, 0.030).turn(0, 0, way + 40).move(x + 0.3 * math.cos(math.radians(way)), y + 0.4 * math.sin(math.radians(way)), 0.04))
	# a long skull with its jaw and the holes of its eyes
	head = [tube(curve([(0, 0, 0.12), (0.18, 0, 0.13), (0.42, 0, 0.09), (0.60, 0, 0.06)], 2), [0.08, 0.125, 0.12, 0.085, 0.065, 0.055, 0.03], 9, flat=0.9)]
	head += [ball((0.05, 0.03, 0.045), 1).move(0.16, side * 0.105, 0.15) for side in (-1, 1)]
	placed = lambda shape: shape.turn(0, 6, -58).move(1.30, -0.55, 0.0)
	knots += [placed(each) for each in head]
	if which == 2:
		knots += [placed(tube(curve([(0.05, side * 0.1, 0.2), (-0.08, side * 0.30, 0.3), (0.12, side * 0.45, 0.42), (0.36, side * 0.42, 0.5)], 3), [0.05, 0.045, 0.04, 0.03, 0.02, 0.006], 7)) for side in (-1, 1)]
	made.add([each.scale(big) for each in knots], OLD_BONE)
	made.add([placed(ball((0.035, 0.012, 0.03), 1).move(0.16, side * 0.13, 0.155)).scale(big) for side in (-1, 1)], Paint('plain', base='#2a2524', size=0.1))
	if which == 1:
		made.add(cloth(lambda u, v: (-0.25 + 0.5 * v + 0.05 * math.sin(u * 5), -0.52 + 1.0 * u, 0.12 + 0.46 * math.sin(math.pi * u) ** 0.6), 0.9, 0.55, 8, 3), LEATHER)
		put(made, skull(0.14), (0.1, -1.0, 0.0), (0, 10, 20))
		put(made, sword(1.1), (-0.65, -0.95, 0.05), (92, 0, 35))
	else:
		for k in range(4):
			put(made, spear(3.0), (-0.9 + 0.75 * k, 0.25 - 0.2 * (k % 2), 0.2), (r.uniform(-28, 22), r.uniform(-30, 30), 0))
		crow(made, (3.45, -1.75, 0.62), 30, 1.1)
		put(made, chain((-1.5, -1.2, 0.05), (0.8, -1.7, 0.04), 0, 0.2, 0.03) and [(joined(chain((-1.5, -1.2, 0.05), (0.8, -1.7, 0.04), 0, 0.2, 0.03)), RUST)])
	weeds(made, spread(r, 14 if which == 1 else 24, 3.0 * big ** 0.8, 1.9 * big ** 0.8), long=0.48 * big ** 0.3)
	return made


# ------------------------------------------------------------------ engines


def siege_wreck(name):
	"""1: a trebuchet whose arm broke; 2: a ram under its roof of hides, burnt; 3: a stone thrower on its side; 4: a siege tower fallen and split"""
	which = int(name[-1])
	made = Bleak(name, dense=0.95, reach=0.6, picture=1024)
	r = made.r
	if which == 1:
		made.add(heap(6.2, 4.6, 0.14, 101), MIRE)
		for side in (-1, 1):
			y = side * 1.0
			made.add(timber((-2.6, y, 0.16), (2.5, y, 0.18), 0.30, 0.28, side + 3, 5, 0.05), WOOD)
			made.add(timber((-1.55, y, 0.2), (-0.12, y * 0.8, 3.95), 0.24, 0.24, side + 13, 4, 0.04), WOOD)
			made.add(timber((1.5, y, 0.2), (0.12, y * 0.8, 3.9), 0.24, 0.24, side + 23, 4, 0.04, jag=0.0), WOOD)
			made.add(timber((-0.95, y * 0.93, 1.7), (0.95, y * 0.93, 1.75), 0.16, 0.18, side + 33, 2, 0.02), WOOD)
			made.add(lashing((0, y * 0.8, 3.72), 0.30, 'z', 4, 0.03, side), HEMP)
		for x in (-2.35, 0.0, 2.25):
			made.add(timber((x, -1.35, 0.36), (x + 0.05, 1.35, 0.36), 0.24, 0.22, int(x * 7), 3, 0.04), WOOD)
		made.add(tube([(0, -1.05, 3.8), (0, 1.05, 3.8)], 0.10, 9), RUST)
		# the arm: its short end still on the axle with the weight box, its long end broken over the frame to the ground
		made.add(timber((-1.05, 0, 2.55), (0.75, 0, 4.72), 0.34, 0.32, 41, 4, 0.05, jag=0.55), WOOD)
		made.add(timber((0.95, 0.12, 4.15), (4.05, -0.75, 0.10), 0.24, 0.24, 42, 6, 0.05, jag_start=0.6, taper=0.6), WOOD)
		made.add([each.move(-1.35, 0, 0) for each in (box(1.05, 1.2, 0.08).move(0, 0, 1.15),)], BOARDS)
		for side in (-1, 1):
			made.add([each.turn(0, 0, 0).move(-1.35, side * 0.6, 1.2) for each in boards(1.05, 0.95, 4, 0.06, side + 5, broken=0.25)], BOARDS)
			made.add([each.turn(0, 0, 90).move(-1.35 + side * 0.52, 0, 1.2) for each in boards(1.2, 0.95, 4, 0.06, side + 15, gone=(1,) if side < 0 else ())], BOARDS)
			made.add(beam((-1.35 + side * 0.4, side * 0.63, 1.1), (-1.0, side * 0.2, 2.65), 0.08, 0.05), RUST)
		for k in range(6):
			made.add(rock((0.36, 0.32, 0.3), 700 + k, 9, triangles=44).move(-1.35 + r.uniform(-0.3, 0.3), r.uniform(-0.35, 0.35), 1.85 + r.uniform(-0.1, 0.1)), STONE)
		made.add(tube(curve([(3.95, -0.72, 0.2), (3.2, -1.5, 0.05), (2.5, -1.9, 0.04), (2.2, -1.5, 0.05)], 3), 0.03, 5), HEMP)
		made.add(tube(curve([(0.75, 0, 4.6), (0.95, 0.05, 3.7), (0.85, 0.1, 2.9)], 3), 0.028, 5), HEMP)
		for k in range(5):
			made.add(rock((0.5, 0.46, 0.44), 720 + k, 11, triangles=70).move(-2.8 + 0.5 * (k % 3), -1.9 - 0.42 * (k // 3), -0.02 + (0.36 if k == 4 else 0)), STONE)
		crow(made, (0.05, 0.0, 3.9), 40)
	elif which == 2:
		made.add(heap(6.4, 4.0, 0.12, 102), MIRE)
		for k, (x, y, lean) in enumerate(((-1.8, -1.15, 4), (1.7, -1.15, -9), (-1.75, 1.15, 0))):
			for shape, paint in wheel(0.62, 8, BURNT, RUST):
				made.add(shape.turn(lean, 0, 0).move(x, y, 0.60), BURNT if paint.kind != 'grim_iron' else RUST)
		for shape, paint in wheel(0.62, 8, BURNT, RUST, missing=(2, 3)):
			made.add(shape.turn(-82, 0, 0).move(2.7, 1.7, 0.08), paint)
		for side in (-1, 1):
			made.add(timber((-2.6, side * 0.95, 0.72), (2.6, side * 0.95, 0.72 if side < 0 else 0.35), 0.24, 0.26, side + 50, 4, 0.04), BURNT)
			for k in range(5):
				x = -2.3 + 1.15 * k
				gone = (side > 0 and k in (3,)) or (side < 0 and k == 4)
				made.add(timber((x, side * 0.95, 0.8 if side < 0 else 0.6), (x + 0.03, side * (0.5 if gone else 0.05), 1.7 if gone else 2.55), 0.14, 0.14, k + side * 60, 2, 0.03, jag=0.35 if gone else 0), BURNT)
		made.add(timber((-2.6, 0, 2.58), (1.3, 0, 2.62), 0.16, 0.16, 71, 3, 0.03, jag=0.4), BURNT)
		for side, holes in ((-1, [(0.95, 0.5, 0.28, 0.6), (0.3, 0.95, 0.16, 0.24)]), (1, [(0.75, 0.4, 0.4, 0.5), (0.15, 0.9, 0.12, 0.3)])):
			one = roof(4.9, 2.05, 6, 13, 0.06, 0.08, 0.10, ground_holes(holes, seed=side), side + 3)
			made.add(one.turn(63, 0, 180 if side > 0 else 0).move(-0.05, 0, 2.70), Grim('grim_hide', base='#5a473a', dark='#2a2322', pale='#7d6553', char=0.75, char_from=1.2, drain=0.2, foot=0.0, streak=0.3, mould=0.0))
		# the ram, its chains gone on one side
		made.add(tube(curve([(-2.5, 0, 1.45), (0.4, 0.05, 1.05), (3.15, 0.1, 0.42)], 3), [0.25, 0.26, 0.26, 0.27, 0.27, 0.28, 0.28], 10, ridges=0.04), WOOD)
		made.add(tube([(2.75, 0.09, 0.52), (3.2, 0.1, 0.41), (3.5, 0.11, 0.33), (3.72, 0.11, 0.27)], [0.31, 0.32, 0.27, 0.06], 8), RUST)
		made.add(chain((-1.75, 0, 2.5), (-1.75, 0, 1.55), 0, 0.17, 0.024), RUST)
		made.add(tube([(-1.75 + 0.02 * math.cos(a), 0.28 * math.sin(a), 1.32 + 0.28 * math.cos(a)) for a in np.linspace(0, TAU, 12)], 0.03, 5), RUST)
		made.add(ball((1.5, 1.0, 0.14), 2, 0.4, 5).move(0.5, 0.4, 0.05), ASHES)
	elif which == 3:
		made.add(heap(4.2, 3.4, 0.12, 103), MIRE)
		tilt = lambda shape: shape.turn(58, 0, 14).move(0.1, 0.55, 0.15)
		frame = [timber((-1.5, side * 0.62, 0.3), (1.6, side * 0.62, 0.3), 0.22, 0.24, side + 81, 3, 0.03) for side in (-1, 1)]
		frame += [timber((x, -0.62, 0.32), (x, 0.62, 0.32), 0.18, 0.18, int(x * 9), 2, 0.02) for x in (-1.35, 0.1, 1.45)]
		frame += [timber((0.45, side * 0.62, 0.35), (0.35, side * 0.6, 1.55), 0.18, 0.2, side + 91, 2, 0.02) for side in (-1, 1)]
		frame += [timber((1.45, side * 0.62, 0.35), (0.45, side * 0.6, 1.35), 0.13, 0.14, side + 95, 2, 0.02) for side in (-1, 1)]
		frame += [timber((0.36, -0.75, 1.58), (0.36, 0.75, 1.58), 0.2, 0.2, 98, 2, 0.02), timber((0.12, 0, 0.45), (-0.35, 0.05, 1.75), 0.16, 0.16, 99, 2, 0.02, jag=0.4)]
		made.add([tilt(each) for each in frame], WOOD)
		made.add([tilt(tube([(0.12, y, 0.34), (0.12, y + 0.05, 0.34)], 0.14, 8)) for y in (-0.5, -0.42, -0.34, 0.28, 0.36, 0.44)], HEMP)
		for x in (-1.1, 1.2):
			for shape, paint in wheel(0.45, 6, WOOD, RUST):
				made.add(tilt(shape.move(x, 0.82, 0.32)), paint)
		for shape, paint in wheel(0.45, 6, WOOD, RUST, missing=(1,)):
			made.add(shape.turn(-78, 0, 0).move(-1.5, -1.25, 0.1), paint)
		made.add(timber((-0.9, -1.1, 0.10), (1.3, -1.55, 0.12), 0.15, 0.15, 100, 3, 0.02, jag_start=0.4), WOOD)
		made.add(ball((0.26, 0.26, 0.10), 2).move(1.45, -1.58, 0.14), RUST)
	else:
		made.add(heap(8.6, 5.0, 0.16, 104), MIRE)
		# a tower of three floors lying on its back wall, its front wall torn open
		long, half, high = 7.0, 1.35, 2.5
		for y in (-half, half):
			for z in (0.2, high):
				broken = y > 0 and z > 1
				made.add(timber((-long / 2, y, z), (long / 2 - (2.4 if broken else 0), y * 0.93, z * (0.86 if z > 1 else 1)), 0.27, 0.27, int(y * 10 + z * 3), 6, 0.05, jag=0.5 if broken else 0.0), WOOD)
		for k, x in enumerate((-long / 2, -1.15, 1.2, long / 2)):
			for y in (-half, half):
				if k == 3 and y > 0:
					continue
				made.add(timber((x, y, 0.2), (x + 0.03, y * 0.95, high * 0.93), 0.2, 0.2, k * 5 + int(y), 2, 0.03), WOOD)
			made.add(timber((x, -half, high * (0.95 - 0.03 * k)), (x, half * (0.4 if k == 3 else 1), high * (0.95 - 0.03 * k)), 0.2, 0.2, k + 200, 2, 0.03, jag=0.4 if k == 3 else 0), WOOD)
		for k, x in enumerate((-1.15, 1.2)):
			made.add([each.turn(0, 0, 90).move(x, 0, 0.15) for each in boards(2.5, 2.1 - 0.5 * k, 8, 0.05, k + 210, gone=(2 + k, 5), broken=0.5)], BOARDS)
		holes = ((0, 3, 9), (4, 5, 11, 12))
		for side in (-1, 1):
			made.add([each.move(0, side * (half + 0.12), 0.1) for each in boards(long, 2.35, 19, 0.05, side + 220, gone=holes[(side + 1) // 2], broken=0.45 if side > 0 else 0.25)], BOARDS)
		for k in range(4):
			made.add(cloth(lambda u, v, k=k: (-3.1 + 1.6 * k + 1.5 * u, -half - 0.20 - 0.04 * math.sin(v * 6 + u * 5), high - 0.1 - (1.5 - 0.3 * (k % 2)) * v), 1.5, 1.5, 4, 5), Paint('cloth', base='#5d4a3c', wide=1.5, tall=1.5, torn=0.75, holes=0.6, dirt=0.9))
		for x in (-2.7, -1.4):
			for shape, paint in wheel(0.72, 8, WOOD, RUST):
				made.add(shape.turn(0, 0, 90).move(-long / 2 - 0.35, x + 2.05, 0.9 + (0.75 if x > -2 else 0)), paint)
		made.add(timber((2.2, -2.2, 0.1), (4.3, -1.4, 0.2), 0.18, 0.18, 231, 3, 0.03, jag=0.3), WOOD)
		for k in range(6):
			put(made, arrow(), (-2.6 + r.uniform(0, 5), -half - 0.55, r.uniform(0.7, 1.9)), (96, r.uniform(-14, 14), r.uniform(-14, 14)))
		crow(made, (-0.4, -1.3, 2.38), 20)
		crow(made, (0.2, -1.28, 2.34), -100)
	size = made.parts[0]['shape'].points
	weeds(made, spread(r, 16, float(np.ptp(size[:, 0])) * 0.98, float(np.ptp(size[:, 1])) * 0.98, hollow=0.7))
	return made


# ------------------------------------------------------------------ altars, cattle, crows


def altar(name):
	"""By the wayside: 1 a niche of stones under a little roof, 2 a flat stone with a post, 3 a cairn hung with what people had left"""
	which = int(name[-1])
	made = Bleak(name, dense=1.6, reach=0.3, picture=512)
	r = made.r
	made.add(heap(2.3, 2.0, 0.10, 110 + which), MIRE)
	if which == 1:
		made.add(stub((-0.62, 0.1), (0.62, 0.1), 0.62, lambda x: 0.92, 3, 3), WALLS)
		made.add(hewn(1.5, 0.85, 0.14, 0.04).rough(0.03, 0.4, 2).move(0, 0.05, 0.90), STONE)
		for side in (-1, 1):
			made.add(timber((side * 0.6, 0.26, 1.0), (side * 0.62, 0.26, 2.05), 0.11, 0.11, side + 4, 2, 0.015), WOOD)
			made.add(roof(1.75, 0.75, 4, 6, 0.05, 0.05, 0.05, None, side + 6).turn(40, 0, 180 if side > 0 else 0).move(0, 0.26, 2.5), SLATE)
		made.add(boards(1.25, 1.05, 5, 0.04, 3)[0].move(0, 0.38, 1.0), BOARDS)
		made.add([each.move(0, 0.38, 1.0) for each in boards(1.25, 1.05, 5, 0.04, 3)], BOARDS)
		# a figure worn smooth, no telling whose
		made.add(melded([tube([(0, 0.18, 1.03), (0, 0.18, 1.35), (0, 0.18, 1.52)], [0.17, 0.13, 0.07], 9), ball(0.085, 2).move(0, 0.17, 1.60), tube(curve([(-0.13, 0.16, 1.42), (-0.1, 0.03, 1.28), (0.1, 0.03, 1.28), (0.13, 0.16, 1.42)], 2), 0.05, 6)], 0.03, 260, 4), STONE(size=0.3))
		for k, (x, y) in enumerate(((-0.5, -0.2), (-0.33, -0.26), (0.28, -0.24), (0.47, -0.16), (0.40, 0.0))):
			candle(made, (x, y, 1.03), (0.14, 0.07, 0.11, 0.16, 0.05)[k], k in (0, 3))
	elif which == 2:
		made.add(hewn(1.7, 0.95, 0.36, 0.09).rough(0.07, 0.5, 5).turn(0, 2, 5).move(0, 0, 0.42), STONE)
		for x in (-0.55, 0.5):
			made.add(hewn(0.42, 0.7, 0.5, 0.08).rough(0.06, 0.4, int(x * 9)).move(x, 0, -0.04), STONE)
		made.add(pole([(0.1, 0.62, -0.05), (0.05, 0.60, 1.4), (0.14, 0.62, 2.6)], 0.09, 5, 8), WOOD)
		put(made, skull(0.16), (0.14, 0.52, 2.12), (12, 0, 4))
		for side in (-1, 1):
			made.add(tube(curve([(0.14, 0.58, 2.36), (0.14 + side * 0.32, 0.55, 2.42), (0.14 + side * 0.52, 0.5, 2.72)], 3), [0.045, 0.045, 0.04, 0.035, 0.03, 0.02, 0.008], 6), OLD_BONE)
		for k in range(4):
			at = (0.02 + 0.05 * k, 0.5, 1.86 - 0.12 * k)
			people = ('salt', 'kiln', 'wind', 'moth')[k]
			made.add(cloth(lambda u, v, at=at, k=k: (at[0] - 0.12 + u * 0.16 + (k - 1.5) * 0.10 * v, at[1] - 0.05 - 0.04 * math.sin(v * 6), at[2] - v * 0.55), 0.18, 0.55, 2, 5), torn(people, 0.18, 0.55, 0.8, 0.3, sign=False))
		made.add(lashing((0.07, 0.6, 1.8), 0.105, 'z', 5, 0.018), HEMP)
		for k, x in enumerate((-0.62, -0.48, 0.55, 0.68)):
			candle(made, (x, -0.22 + 0.1 * (k % 2), 0.78), 0.08 + 0.03 * k, k == 2)
	else:
		for k in range(34):
			t = k / 34
			angle, far = k * 2.39996, 0.72 * (1 - t) ** 0.75 * r.uniform(0.7, 1)
			size = 0.42 - 0.2 * t
			made.add(rock((size, size * 0.85, size * 0.6), 800 + k, 8, triangles=40).move(math.cos(angle) * far, math.sin(angle) * far, 1.0 * t ** 1.1 - 0.05), STONE)
		made.add(pole([(0, 0.05, 0.7), (0.03, 0.05, 1.9)], 0.05, 4, 7), WOOD)
		made.add(pole([(-0.42, 0.02, 1.58), (0.45, 0.02, 1.64)], 0.035, 5, 6), WOOD)
		put(made, helmet(), (0.03, 0.05, 1.84), (-8, 5, 20), 1.1)
		for k, x in enumerate((-0.36, -0.2, 0.2, 0.38)):
			made.add(tube([(x, 0.0, 1.62), (x, -0.01, 1.62 - 0.2 - 0.06 * k)], 0.008, 4), HEMP)
			if k % 2:
				made.add(ball((0.045, 0.035, 0.05), 1).move(x, -0.01, 1.36 - 0.06 * k), RUST)
			else:
				made.add(bone(0.2, 0.018).turn(0, 80, 0).move(x, -0.01, 1.28), OLD_BONE)
	# what was brought: a bowl, bread gone hard, a child's shoe, dried flowers
	z = {1: 1.03, 2: 0.78, 3: 0.04}[which]
	y = {1: -0.18, 2: -0.2, 3: -0.95}[which]
	made.add(turned([(0.05, 0), (0.12, 0.05), (0.14, 0.09), (0.125, 0.085), (0.05, 0.03), (0, 0.03)], 12).move(-0.08, y, z), Paint('clay') if 'clay' in KINDS else STONE)
	made.add([ball((0.07, 0.05, 0.04), 1).move(0.12, y - 0.04, z + 0.03), ball((0.06, 0.05, 0.04), 1).move(0.02, y - 0.12, z + 0.03)], Paint('plain', base='#8c6b45', dark='#5a4330', pale='#b08f62', size=0.1))
	made.add(melded([tube([(0.27, y, z + 0.03), (0.27, y - 0.12, z + 0.025)], [0.04, 0.032], 7), tube([(0.27, y + 0.01, z + 0.03), (0.27, y + 0.015, z + 0.10)], 0.035, 7)], 0.014, 90, 1), LEATHER)
	for k in range(4):
		tuft(made, r, (-0.35 + r.uniform(-0.1, 0.1), y - 0.02, z + 0.02), 1, 0.30, 0.18, 'thistle', lean=1.35, droop=0.1, steps=1, spread=0.05)
	weeds(made, spread(r, 9, 2.4, 2.0, hollow=0.75))
	return made


def carcass(paint, long=1.0, horns=True, seed=0, mane=False):
	"""A beast on its side along x, its legs to -y, stiff, swollen: about 2.3 m long before `long`"""
	r = random.Random(f'carcass{seed}')
	trunk = [
		tube(curve([(-0.92, 0.10, 0.36), (-0.62, 0.05, 0.42), (-0.1, 0, 0.47), (0.42, 0.02, 0.42), (0.72, 0.08, 0.38), (1.0, 0.12, 0.30), (1.28, 0.10, 0.20)], 2), [0.13, 0.26, 0.35, 0.40, 0.45, 0.46, 0.42, 0.38, 0.33, 0.27, 0.21, 0.17, 0.14], 12, flat=0.95),
	]
	head = tube(curve([(1.22, 0.11, 0.21), (1.42, 0.02, 0.17), (1.62, -0.14, 0.12), (1.76, -0.26, 0.09)], 2), [0.13, 0.155, 0.15, 0.125, 0.10, 0.092, 0.075], 9)
	trunk.append(head)
	hooves = []
	for k, (x, z, up) in enumerate(((-0.74, 0.52, 0.30), (-0.80, 0.28, 0.0), (0.60, 0.50, 0.22), (0.66, 0.24, 0.0))):
		spread_ = r.uniform(-0.12, 0.12)
		knee = (x + spread_ - 0.06, -0.62, z * 0.7 + up * 0.7)
		foot = (x + spread_ * 1.6 + (0.10 if k < 2 else -0.06), -1.14, z * 0.35 + up)
		trunk.append(tube(curve([(x, -0.12, z), (x, -0.36, z * 0.95 + up * 0.3), knee, foot], 2), [0.20, 0.17, 0.12, 0.085, 0.066, 0.056, 0.05], 8))
		hooves.append(tube([vec(*foot) - vec(0, -0.02, 0), vec(*foot) + unit(vec(*foot) - vec(*knee)) * 0.11], [0.058, 0.066], 7))
	made = [(melded(trunk, 0.055, 900, 3, lumps=0.02, lump_size=0.3, seed=seed), paint), (joined(hooves), Paint('plain', base='#3a3330', dark='#282322', pale='#554b45', size=0.1))]
	made.append((tube(curve([(-1.0, 0.12, 0.38), (-1.2, 0.05, 0.22), (-1.28, -0.2, 0.05), (-1.2, -0.45, 0.03)], 2), [0.035, 0.026, 0.022, 0.03, 0.045, 0.035, 0.008], 6), paint))
	ears = [flat([(0, 0), (0.05, 0.06), (0.04, 0.15), (0, 0.19), (-0.04, 0.13), (-0.035, 0.05)], 0.02).turn(20, 0, side * 40).move(1.33, 0.05 + side * 0.09, 0.27) for side in (-1, 1)]
	made.append((joined(ears), paint))
	if horns:
		made.append((joined([tube(curve([(1.36, 0.02 + side * 0.08, 0.27), (1.30, 0.02 + side * 0.25, 0.36), (1.42, 0.02 + side * 0.36, 0.48)], 3), [0.04, 0.037, 0.033, 0.028, 0.02, 0.014, 0.005], 6) for side in (-1, 1)]), OLD_BONE))
	if mane:
		made.append((tube(curve([(0.82, 0.30, 0.44), (1.05, 0.32, 0.36), (1.32, 0.20, 0.29)], 3), [0.03, 0.07, 0.08, 0.085, 0.08, 0.06, 0.02], 6, flat=0.5), HAIR))
	return [(shape.scale(long), paint_) for shape, paint_ in made]


def dead_beast(name):
	made = Bleak(name, dense=1.2, reach=0.35, picture=512)
	r = made.r
	kind = name.removeprefix('dead_')
	made.add(heap(3.4, 2.7, 0.06, len(name) + 120), MIRE)
	if kind == 'ox':
		for shape, paint in carcass(OX, 1.12, True, 1):
			made.add(shape.move(0, 0.3, 0), paint)
		crow(made, (0.0, 0.32, 0.97), 160, 1.0, 26)
		crow(made, (1.35, -0.9, 0.04), 40)
	elif kind == 'cow':
		for shape, paint in carcass(COW, 1.0, True, 2):
			made.add(shape.turn(0, 0, 160).move(0, -0.2, 0), paint)
		# ribs where something has been at it
		made.add(ribs(7, 0.30, 0.62, 5, 0.022).turn(0, 0, 90).turn(62, 0, 160).move(0.35, 0.05, 0.42), OLD_BONE)
		crow(made, (0.1, 0.25, 0.86), 20, 1.0, 30)
		crow(made, (-0.6, -0.1, 0.72), -60, 1.0, 12, True)
	else:
		for shape, paint in carcass(HORSE, 1.12, False, 3, True):
			made.add(shape.move(0, 0.3, 0), paint)
		made.add(tube(curve([(-0.2, -0.22, 0.56), (-0.16, 0.0, 0.9), (-0.14, 0.4, 0.97), (-0.12, 0.72, 0.62)], 3), [0.03] * 10, 5, flat=2.6), LEATHER)
		made.add(melded([ball((0.30, 0.26, 0.09), 2).move(-0.12, 0.36, 0.99), ball((0.09, 0.2, 0.12), 1).move(0.16, 0.36, 1.05), ball((0.08, 0.22, 0.13), 1).move(-0.42, 0.36, 1.05)], 0.04, 220, 2), LEATHER)
		for k in range(4):
			put(made, arrow(), (-0.5 + 0.38 * k, 0.05 + 0.12 * (k % 2), 1.35), (170 + r.uniform(-24, 24), r.uniform(-24, 24), 0))
		put(made, spear(2.4), (0.55, -0.3, 0.3), (30, 20, 0))
	weeds(made, spread(r, 9, 3.6, 2.9, hollow=0.8))
	return made


def crows(name):
	"""1: five on the ground about something; 2: on a dead stump; 3: three flat ones to put on any roof or wall"""
	which = int(name[-1])
	made = Bleak(name, dense=1.6, reach=0.15, picture=256 if which == 3 else 512)
	r = made.r
	if which == 1:
		for k in range(5):
			angle = TAU * k / 5 + r.uniform(-0.3, 0.3)
			far = r.uniform(0.35, 0.75)
			crow(made, (math.cos(angle) * far, math.sin(angle) * far, 0.0), math.degrees(angle) - 90 + 180 * (k != 3) + r.uniform(-30, 30), r.uniform(0.95, 1.1), r.choice((0, 28, 34)), k == 2)
		put(made, bone(0.4, 0.03) and [(bone(0.4, 0.03), OLD_BONE)], (0.05, 0, 0.02), (0, 0, 40))
		made.add(ribs(5, 0.14, 0.3, 4, 0.012).turn(0, 0, 30).move(0, 0.05, 0), OLD_BONE)
	elif which == 2:
		bark = Paint('bark', base='#5f534b', dark='#2c2625', pale='#8f8374', size=0.14, over={'moss': 0.08})
		stump = [tube(curve([(0, 0, -0.1), (0.05, 0, 0.7), (-0.05, 0.03, 1.5), (0.06, 0, 2.3)], 3), [0.42, 0.30, 0.25, 0.23, 0.21, 0.2, 0.19, 0.17, 0.14, 0.09], 10, ridges=0.12, ridge_count=4, jag=0.35)]
		stump.append(tube(curve([(0, 0, 1.5), (0.45, -0.05, 1.95), (1.0, 0, 2.05), (1.4, 0.05, 2.4)], 3), [0.14, 0.12, 0.10, 0.09, 0.075, 0.065, 0.05, 0.04, 0.03, 0.015], 7))
		stump.append(tube(curve([(0, 0, 1.2), (-0.4, 0.1, 1.55), (-0.75, 0.1, 1.6)], 3), [0.11, 0.09, 0.07, 0.06, 0.05, 0.04, 0.02], 6, jag=0.1))
		from plants import roots

		stump += roots(r, 0.36, 6, 0.85, 0.12, 0.3, wander=0.3)
		made.add(melded(stump, 0.045, 1200, 2, lumps=0.03, lump_size=0.15, seed=3, sharp=60), bark)
		for at, turn in (((0.7, 0.0, 2.05), 10), ((1.0, 0.0, 2.10), -30), ((-0.5, 0.1, 1.62), 60), ((0.05, 0, 2.3), 100)):
			crow(made, at, turn)
		twig(made, (1.3, 0.05, 2.3), (0.6, 0, 0.8), 0.9)
		twig(made, (1.0, 0.0, 2.05), (0.6, 0.7, 0.5), 0.8, roll=1)
		weeds(made, spread(r, 6, 1.7, 1.6, hollow=0.6))
	else:
		crow(made, (-0.42, 0.02, 0), 14, 1.0)
		crow(made, (0.02, 0, 0), -40, 1.05, 14)
		crow(made, (0.5, 0.01, 0), 170, 0.95)
	return made


THINGS = {
	'grave_row_1': grave_row, 'grave_row_2': grave_row, 'grave_row_3': grave_row, 'grave_open': grave_open, 'mass_grave': mass_grave,
	'burial_mound_1': burial_mound, 'burial_mound_2': burial_mound,
	'old_armour_1': old_armour, 'old_armour_2': old_armour, 'old_armour_3': old_armour, 'old_bones_1': old_bones, 'old_bones_2': old_bones,
	'siege_wreck_1': siege_wreck, 'siege_wreck_2': siege_wreck, 'siege_wreck_3': siege_wreck,
	'altar_wayside_1': altar, 'altar_wayside_2': altar,
	'dead_ox': dead_beast, 'dead_cow': dead_beast, 'dead_horse': dead_beast, 'crows_1': crows, 'crows_2': crows, 'crows_3': crows,
}
