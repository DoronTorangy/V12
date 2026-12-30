"""
What people on the run leave along the roads, and what is left of their fields: carts with all they own, camps under canvas, wells, fences gone rotten,
dead hedges, trenches and stakes, wheel tracks and puddles.
"""
import math

import numpy as np

from ruin_stuffs import *
from ruin_stuffs import ASHES, BLACK, BOARDS, BURNT, HEMP, LEATHER, MIRE, OLD_BONE, RAGS, RUST, SHROUD, SLATE, STONE, THATCH, TURF, WALLS, WOOD
from shapes import TAU, Shape, ball, beam, box, cloth, curve, flat, hewn, hoop, joined, melded, rock, rope, tube, turned, unit, vec
from parts import barrel, chain, crate, lantern
from paints import Paint
from war import arrow, bone, helmet, round_shield, skull, spear, sword, wheel
from farms import DARK, SACK, step
from graves import candle

CANVAS = Paint('cloth', base='#8a8070', wide=2.0, tall=2.0, torn=0.45, holes=0.35, dirt=1.0)
QUILTS = ('#7a5550', '#596a6c', '#84734f', '#6d6678', '#7c6f5c')
REED = Paint('thatch', base='#87795a', dark='#4a4133', pale='#aa9b74')


def sack(size=(0.30, 0.24, 0.24), seed=0):
	"""A full sack, tied at its neck"""
	x, y, z = size
	return joined([melded([ball((x, y, z), 2, 0.18, seed).move(0, 0, z * 0.8), tube([(x * 0.5, 0, z * 1.35), (x * 0.85, 0, z * 1.75)], [z * 0.42, z * 0.18], 7)], 0.05, 150, 2), hoop(z * 0.24, 0.02, (x * 0.72, 0, z * 1.6), 4, 7, tilt=(0, 38, 0))])


def quilt(place, wide, deep, seed=0, sag=0.10):
	"""Bedding thrown over things: `place(x, y)` how high it lies there"""
	r = random.Random(f'quilt{seed}')
	a, b = r.uniform(0, 6), r.uniform(0, 6)

	def at(u, v):
		x, y = (u - 0.5) * wide, (v - 0.5) * deep
		return (x, y, place(x, y) + 0.03 * math.sin(u * 9 + a) * math.sin(v * 7 + b) + 0.02)

	return facing_up(cloth(at, wide, deep, 6, 6))


def chair(wood):
	"""A chair, plain"""
	made = [beam((x, y, 0), (x, y, 0.45 if y < 0 else 1.0), 0.05, 0.05) for x in (-0.2, 0.2) for y in (-0.2, 0.2)]
	made += [hewn(0.48, 0.48, 0.05, 0.01).move(0, 0, 0.44), beam((-0.2, 0.2, 0.92), (0.2, 0.2, 0.92), 0.04, 0.12), beam((-0.2, 0.2, 0.70), (0.2, 0.2, 0.70), 0.03, 0.08)]
	return [(joined(made), wood)]


def cradle(wood):
	side = flat([(-0.30, 0), (0.30, 0), (0.36, 0.34), (-0.36, 0.34)], 0.03)
	made = [side.move(0, -0.22, 0.12), side.move(0, 0.22, 0.12)]
	for x in (-0.34, 0.34):
		made.append(flat([(-0.22, 0), (0.22, 0), (0.24, 0.42), (0, 0.52), (-0.24, 0.42)], 0.03).turn(0, 0, 90).move(x, 0, 0.12))
		made.append(tube(curve([(x, -0.32, 0.10), (x, 0, 0.0), (x, 0.32, 0.10)], 3), 0.025, 5))
	return [(joined(made), wood)]


def bucket(wood=BOARDS):
	return [(turned([(0.0, 0.02), (0.12, 0.0), (0.16, 0.30), (0.14, 0.30), (0.11, 0.05), (0, 0.05)], 10), wood), (hoop(0.150, 0.014, (0, 0, 0.21), 4, 10), RUST), (hoop(0.135, 0.014, (0, 0, 0.08), 4, 10), RUST), (tube(curve([(-0.155, 0, 0.28), (0, 0.05, 0.47), (0.155, 0, 0.28)], 3), 0.01, 4), RUST)]


def cart_bed(long=2.5, wide=1.3, high=0.78, seed=0, wood=BOARDS, frame=WOOD, sides=2, missing=()):
	"""A farmer's cart without its wheels, its pole to +x: shapes with their paints"""
	made = []
	for k in range(5):
		if k in missing:
			continue
		y = -wide / 2 + wide * (k + 0.5) / 5
		made.append((beam((-long / 2, y, high), (long / 2, y, high), wide / 5 - 0.02, 0.05, steps=2, seed=k + seed), wood))
	for side in (-1, 1):
		y = side * (wide / 2 + 0.03)
		made.append((timber((-long / 2 - 0.05, y, high - 0.08), (long / 2 + 1.5, y * 0.55, high - 0.18), 0.10, 0.13, seed + side, 4, 0.012), frame))
		for k in range(sides):
			made.append((beam((-long / 2, y * (1.02 + 0.05 * k), high + 0.17 + 0.25 * k), (long / 2 + 0.02, y * (1.02 + 0.05 * k), high + 0.19 + 0.25 * k), 0.21, 0.035, roll=90, steps=2, seed=k * 3 + side, jag=0.15 if (k + seed) % 3 == 2 else 0), wood))
		for x in (-long * 0.46, 0, long * 0.46):
			made.append((timber((x, y * 0.98, high - 0.12), (x, y * 1.13, high + 0.26 * sides + 0.12), 0.07, 0.08, seed + int(x * 5), 2, 0.01), frame))
	made.append((timber((-0.1, -wide / 2 - 0.3, high - 0.16), (-0.1, wide / 2 + 0.3, high - 0.16), 0.11, 0.11, seed + 5, 2, 0.01), frame))
	return made


def cart(name):
	"""1: loaded to the sky, tied down; 2: a hand cart with what they could take; 3: broken down, its wheel off, everything spilt; 4: burnt"""
	which = int(name[-1])
	made = Bleak(name, dense=1.25, reach=0.5, picture=512 if which == 2 else 1024)
	r = made.r
	made.add(heap(4.8 if which != 2 else 3.0, 3.0 if which != 2 else 2.2, 0.06, 300 + which), MIRE)
	if which in (1, 3):
		tilt, at = ((0, 0, 0), (0, 0, 0)) if which == 1 else ((15, 5, 0), (0, 0.1, -0.12))
		load = []
		load += cart_bed(2.6, 1.35, 0.80, which)
		if which == 1:
			top = lambda x, y: 1.55 + 0.35 * math.cos(x * 1.6) - 0.35 * abs(y) ** 1.5
			for shape, paint in crate(0.7, 0.8, 0.6, seed=3):
				load.append((shape.move(-0.85, 0.1, 0.83), BOARDS))
			for shape, paint in barrel(0.8, 0.28):
				load.append((shape.move(0.95, 0.28, 0.83), grim(paint)))
			load += [(sack(seed=k).turn(0, 0, 50 * k).move(-0.15 + 0.42 * (k % 3), -0.3 + 0.45 * (k // 3), 0.84 + 0.05 * k), SACK) for k in range(5)]
			load.append((quilt(top, 2.1, 1.9, 1).move(-0.1, 0, 0), Paint('cloth', base='#6a6a62', wide=2.1, tall=1.9, torn=0.2, holes=0.1, dirt=1.0)))
			load.append((melded([ball((0.62, 0.42, 0.24), 2, 0.2, 5).move(-0.3, 0.05, 1.82), ball((0.4, 0.4, 0.2), 2, 0.2, 6).move(0.4, -0.1, 1.72)], 0.06, 260, 2), Grim('grim_rags', base=QUILTS[0], dark='#40302e', pale='#9a7770', foot=0.0, blood=0.0, patch='#7f755f')))
			for x in (-0.75, 0.0, 0.7):
				load.append((tube(curve([(x, -0.78, 0.9), (x, -0.72, 1.45), (x + 0.03, 0, 2.02 - 0.12 * abs(x)), (x, 0.72, 1.45), (x, 0.78, 0.9)], 3), 0.018, 5), HEMP))
			load += [(shape.turn(0, 165, 30).move(-0.95, -0.15, 2.32), BOARDS) for shape, _ in chair(BOARDS)]
			load += [(shape.scale(1.1).turn(0, -8, 80).move(0.85, -0.25, 1.62), WOOD) for shape, _ in cradle(WOOD)]
			load += [(shape.turn(0, 0, 0).move(-1.52, 0.35, 0.55), paint) for shape, paint in bucket()]
			load += [(shape.scale(0.95).move(1.42, -0.42, 0.55), grim(paint) if paint.kind != 'lamp' else paint) for shape, paint in lantern()]
			load.append((beam((-1.2, -0.78, 1.15), (0.9, -0.80, 1.28), 0.24, 0.035, roll=90, seed=4), BOARDS))
		else:
			load += [(sack(seed=k).turn(20, 0, 70 * k).move(-0.6 + 0.5 * k, -0.35, 0.83), SACK) for k in range(3)]
			load.append((quilt(lambda x, y: 0.98 + 0.05 * math.sin(x * 4), 1.3, 1.0, 2).move(0.5, 0.05, 0), Paint('cloth', base=QUILTS[3], wide=1.3, tall=1.0, torn=0.3, holes=0.2, dirt=1.0)))
		for shape, paint in load:
			made.add(shape.turn(*tilt).move(*at), paint)
		for side in (-1, 1):
			if which == 3 and side < 0:
				continue
			for shape, paint in wheel(0.64, 8, WOOD, RUST):
				made.add(shape.move(-0.1, side * 0.94 + (0.05 if which == 3 else 0), 0.64), paint)
		if which == 1:
			made.add(timber((2.45, 0.25, 0.0), (2.45, 0.23, 0.66), 0.09, 0.09, 6, 2, 0.01), WOOD)
			put(made, bucket(), (2.0, -0.7, 0.03))
		else:
			for shape, paint in wheel(0.64, 8, WOOD, RUST, missing=(1, 4, 5)):
				made.add(shape.turn(-84, 0, 0).move(-0.7, -1.75, 0.09), paint)
			for k in range(4):
				x, y = -1.5 + 0.85 * k + r.uniform(-0.2, 0.2), -1.15 - r.uniform(0, 0.8)
				made.add(sack(seed=k + 8).turn(0, 0, 77 * k).move(x + 0.5, y, 0.0), SACK)
			for shape, _ in chair(BOARDS):
				made.add(shape.turn(-86, 0, 30).move(1.5, -1.5, 0.24), BOARDS)
			for shape, _ in cradle(WOOD):
				made.add(shape.turn(78, 0, -40).move(0.65, -2.1, 0.26), WOOD)
			for shape, paint in crate(0.6, 0.5, 0.5, seed=8, lid=False):
				made.add(shape.turn(0, 104, 20).move(2.2, -0.4, 0.35), BOARDS)
			made.add([turned([(0.03, 0), (0.09, 0.02), (0.10, 0.04), (0.02, 0.02)], 9).turn(r.uniform(-30, 30), r.uniform(-30, 30), 0).move(1.9 + r.uniform(-0.4, 0.5), -1.0 + r.uniform(-0.5, 0.3), 0.04) for _ in range(5)], Paint('clay', base='#8d7f6b', dark='#544a3f', pale='#b3a58c'))
			made.add(quilt(lambda x, y: 0.05 + 0.05 * math.sin(x * 5 + y * 3), 1.2, 0.8, 6).turn(0, 0, 25).move(-1.9, -1.0, 0), Paint('cloth', base=QUILTS[1], wide=1.2, tall=0.8, torn=0.4, holes=0.3, dirt=1.0))
			crow(made, (-0.1, 1.0, 1.29), 40)
	elif which == 2:
		for shape, paint in cart_bed(1.5, 0.95, 0.62, 7, sides=1):
			made.add(shape, paint)
		for side in (-1, 1):
			for shape, paint in wheel(0.45, 7, WOOD, RUST):
				made.add(shape.move(-0.1, side * 0.66, 0.45), paint)
		made.add([sack(seed=k).turn(0, 0, 60 * k).move(-0.45 + 0.4 * k, 0.12 * (-1) ** k, 0.64) for k in range(3)], SACK)
		made.add(quilt(lambda x, y: 1.0 + 0.10 * math.cos(x * 3) - 0.5 * abs(y) ** 1.6, 1.1, 1.15, 3).move(-0.15, 0, 0), Paint('cloth', base=QUILTS[2], wide=1.1, tall=1.15, torn=0.25, holes=0.15, dirt=1.0))
		put(made, bucket(), (0.62, -0.12, 0.65), (0, 0, 30))
		made.add([tube([(-0.75 + 0.05 * k, 0.3, 0.7), (-1.0 + 0.04 * k, 0.32, 1.65)], 0.02, 5) for k in range(3)], WOOD)
		# a doll of rags on top
		made.add(melded([ball((0.06, 0.05, 0.06), 1).move(0, 0, 0.26), tube([(0, 0, 0.02), (0, 0, 0.2)], [0.08, 0.05], 7), tube([(-0.14, 0, 0.16), (0.14, 0, 0.15)], 0.024, 5)], 0.018, 160, 1).turn(-64, 0, 30).move(0.12, -0.24, 1.10), RAGS(base='#8b6f66', dark='#4a3a37', pale='#b59a8e', blood=0.0))
	else:
		for shape, paint in cart_bed(2.6, 1.35, 0.55, 9, BURNT, BURNT, missing=(1, 3)):
			made.add(shape.turn(13, 4, 0).move(0, 0, -0.05), BURNT)
		for shape, paint in wheel(0.64, 8, BURNT, RUST, missing=(2,)):
			made.add(shape.turn(5, 0, 0).move(-0.1, 0.95, 0.62), paint)
		for shape, paint in wheel(0.64, 8, BURNT, RUST, missing=(1, 5, 6)):
			made.add(shape.turn(82, 0, 20).move(0.6, -1.35, 0.1), paint)
		made.add(heap(3.0, 1.9, 0.16, 310, lumps=0.6).move(0, 0, 0.02), ASHES)
		put(made, skull(0.14), (1.5, -0.9, 0.02), (8, 0, 30))
		for k in range(5):
			made.add(timber((r.uniform(-1.4, 1), r.uniform(-1, 1), 0.08), (r.uniform(-1, 1.6), r.uniform(-1, 1), 0.2), 0.12, 0.06, 320 + k, 2, 0.02, jag=0.3, jag_start=0.2), BURNT)
	weeds(made, spread(r, 9, 4.8 if which != 2 else 3.0, 3.2 if which != 2 else 2.3, hollow=0.8))
	return made


# ------------------------------------------------------------------ camps


def tent(made, at, turn, long=3.0, half=1.25, high=1.9, seed=0, open_=0.6, fallen=False):
	"""A ridge tent of plain grey canvas, its door toward -y: sewn lengths over a pole, sagging between it and the pegs, a flap drawn aside, bedding in it"""
	r = random.Random(f'tent{seed}')
	parts = []
	down = 0.45 if fallen else 0.0
	ridge = lambda t: high - 0.10 * math.sin(math.pi * t) - down * high * t
	for y, share in ((-long / 2, 0.0), (long / 2, 1.0)):
		top = ridge(share)
		parts.append((pole([(0.03, y, -0.05), (r.uniform(-0.05, 0.05), y, top * 0.5), (0, y, top + 0.2)], 0.05, seed * 3 + int(y), 6), WOOD))
	parts.append((pole([(0, -long / 2 - 0.22, high + 0.02), (0, 0, ridge(0.5) - 0.03), (0, long / 2 + 0.2, ridge(1.0))], 0.045, seed + 4, 6), WOOD))
	reach = math.hypot(half, high) * 1.04
	lean = r.uniform(0, 6)

	def side_of(side):
		def place(u, v):
			t = u if side < 0 else 1 - u
			y = -long / 2 - 0.10 + (long + 0.2) * t
			# (hangs in from the ridge, is held out at its pegs and drawn up between them)
			sag = 0.16 * math.sin(math.pi * v) * (0.7 + 0.3 * math.sin(math.pi * t)) + 0.05 * math.sin(t * 13 + lean) * v * (1 - v) * 2
			pegged = abs(math.sin(math.pi * t * 3)) * v**4
			x = side * (half * v - sag * 0.75 - 0.10 * pegged)
			return (x, y, max(0.02, (ridge(t) + 0.05) * (1 - v) - sag * 0.45 + 0.07 * pegged))

		return place

	paint = Canvas(long + 0.2, reach, torn=0.10, holes=0.12 if not fallen else 0.35)
	for side in (-1, 1):
		parts.append((facing_up(cloth(side_of(side), long + 0.2, reach, 14, 9)), paint))
		for k in range(4):
			y = -long / 2 - 0.05 + (long + 0.1) * k / 3
			parts.append((tube([(side * (half - 0.03), y, 0.07), (side * (half + 0.30), y * 1.04, 0.02)], 0.011, 4), HEMP))
			parts.append((pole([(side * (half + 0.27), y * 1.04, 0.15), (side * (half + 0.33), y * 1.05, -0.05)], 0.026, k, 5), WOOD))
	# its end walls: the back one shut, the front one in two flaps
	for back in (True, False):
		y = long / 2 - 0.05 if back else -long / 2 + 0.02
		top = ridge(1.0 if back else 0.0)
		for side in (-1, 1):
			drawn = 0.0 if back else open_ if side > 0 else 0.12

			def flap(u, v, side=side, drawn=drawn, y=y, top=top, out=1 if back else -1):
				edge = (half - 0.08) * v
				x = side * (edge - edge * (1 - u) * (1 - drawn * min(1, v * 1.4)))
				return (x, y + out * (0.05 * math.sin(u * 9 * (1 + drawn) + side) * v + 0.22 * drawn * v * (1 - u)), max(0.03, (top - 0.04) * (1 - v) + 0.03))

			parts.append((cloth(flap, half, high, 5, 7), Canvas(half, high, torn=0.12, holes=0.05, base='#706d67')))
	parts.append((quilt(lambda x, y: 0.10 + 0.04 * math.sin(y * 4), 0.75, long * 0.62, seed).move(-0.4, 0.1, 0), Paint('cloth', base=QUILTS[seed % 5], wide=0.75, tall=long * 0.62, torn=0.2, holes=0.2, dirt=0.8)))
	for y, out, top in ((-long / 2, -1, high), (long / 2, 1, ridge(1.0))):
		parts.append((tube([(0, y, top + 0.12), (0.1, y + out * 1.35, 0.03)], 0.013, 4), HEMP))
		parts.append((pole([(0.1, y + out * 1.32, 0.17), (0.1, y + out * 1.39, -0.05)], 0.03, 7, 5), WOOD))
	for shape, each in parts:
		made.add(shape.turn(0, 0, turn).move(*at), each)


def lean_to(made, at, turn, wide=2.6, colour='#8a8070', seed=0, deep=2.0, high=1.7):
	"""Canvas over a ridge pole on two forks, one side to the ground, what sleeps under it"""
	r = random.Random(f'lean{seed}')
	parts = []
	for x in (-wide / 2, wide / 2):
		parts.append((pole([(x, 0.05, -0.05), (x + r.uniform(-0.08, 0.08), 0, high * 0.5), (x, 0, high + 0.12)], 0.05, seed + int(x * 9), 6), WOOD))
	parts.append((pole([(-wide / 2 - 0.25, 0, high), (0, 0, high - 0.05), (wide / 2 + 0.3, 0, high + 0.02)], 0.045, seed + 4, 6), WOOD))
	a = r.uniform(0, 6)

	def place(u, v):
		x = (u - 0.5) * wide * (1 + 0.10 * v)
		hang = 0.12 * math.sin(math.pi * v) + 0.05 * math.sin(math.pi * u * 2) ** 2 * v
		if v < 0.22:
			front = (0.22 - v) / 0.22
			return (x, -0.42 * front, high + 0.03 - 0.34 * front**1.3 + 0.04 * math.sin(u * 11 + a) * front)
		t = (v - 0.22) / 0.78
		return (x, deep * t, (high + 0.03) * (1 - t) - hang * 0.8 + 0.03 * math.sin(u * 9 + a) * math.sin(math.pi * t) + 0.02)

	parts.append((facing_up(cloth(place, wide, deep * 1.55, 9, 11)), Canvas(wide, deep * 1.55, base=colour, torn=0.12, holes=0.25)))
	for x in (-wide / 2, wide / 2):
		parts.append((tube([(x, 0, high), (x * 1.35, -1.0, 0.0)], 0.012, 4), HEMP))
		parts.append((pole([(x * 1.33, -0.97, 0.16), (x * 1.37, -1.05, -0.04)], 0.03, 3, 5), WOOD))
		parts.append((rock((0.26, 0.2, 0.16), seed * 9 + int(x), 7, triangles=30).move(x * 1.04, deep * 0.98, -0.02), STONE))
	parts.append((quilt(lambda x, y: 0.10 + 0.04 * math.sin(x * 4), wide * 0.72, 0.85, seed).move(0, 0.75, 0), Paint('cloth', base=QUILTS[seed % 5], wide=wide * 0.72, tall=0.85, torn=0.2, holes=0.2, dirt=1.0)))
	parts.append((sack((0.24, 0.2, 0.16), seed).move(-wide * 0.3, 0.9, 0.08), SACK))
	for shape, paint in parts:
		made.add(shape.turn(0, 0, turn).move(*at), paint)


def hearth(made, at, lit=True, pot=True, seed=0):
	x, y, z = at
	made.add(heap(1.1, 1.0, 0.07, 330 + seed).move(x, y, z), ASHES)
	for k in range(9):
		angle = TAU * k / 9
		size = made.r.uniform(0.15, 0.22)
		made.add(rock((size, size * 0.8, size * 0.7), 900 + seed * 20 + k, 7, triangles=30).move(x + 0.42 * math.cos(angle), y + 0.40 * math.sin(angle), z - 0.03), STONE(char=0.4, char_from=-0.5))
	for k in range(5):
		angle = TAU * k / 5 + 0.4
		made.add(pole([(x + 0.30 * math.cos(angle), y + 0.30 * math.sin(angle), z + 0.05), (x - 0.05 * math.cos(angle), y - 0.05 * math.sin(angle), z + 0.17)], 0.038, k + seed, 6), Grim('grim_wood', base='#4a3a34', dark='#241d1f', char=1.2, char_from=-2.0, ember=0.8, foot=0.0, mould=0.0) if lit else BURNT)
	if pot:
		for k in range(3):
			angle = TAU * k / 3 + 0.9
			made.add(pole([(x + 0.62 * math.cos(angle), y + 0.62 * math.sin(angle), z), (x + 0.03 * math.cos(angle), y, z + 1.35)], 0.028, k + 5, 5), WOOD)
		made.add(chain((x, y, z + 1.3), (x, y, z + 0.72), 0, 0.08, 0.010), RUST)
		made.add(turned([(0.0, 0.28), (0.13, 0.30), (0.20, 0.40), (0.21, 0.52), (0.17, 0.62), (0.19, 0.65), (0.15, 0.62), (0.0, 0.56)], 11).move(x, y, z + 0.05), BLACK)


def refugee_camp(name):
	"""1: three families round a fire; 2: a lean-to against a cart, left in haste; 3: bedding and bundles under a single sheet"""
	which = int(name[-1])
	made = Bleak(name, dense=1.05, reach=0.5, picture=1024)
	r = made.r
	size = {1: (8.6, 7.4), 2: (6.0, 4.8), 3: (4.8, 4.4)}[which]
	made.add(sheet(*size, 6, 6, 0.03, 0.03), MIRE)
	if which == 1:
		tent(made, (-2.0, 1.75, 0), 24, 3.0, 1.2, 1.9, 1)
		tent(made, (1.75, 1.95, 0), -20, 2.8, 1.15, 1.8, 2, 0.3)
		lean_to(made, (2.9, -1.5, 0), -110, 2.2, '#6b5a4a', 3, 1.7, 1.45)
		hearth(made, (0.2, -0.6, 0.03))
		made.add([sack(seed=k).turn(0, 0, 60 * k).move(-2.9 + 0.45 * (k % 3), -1.3 - 0.4 * (k // 3), 0.02) for k in range(5)], SACK)
		put(made, crate(0.7, 0.6, 0.55, seed=2), (-1.7, -1.9, 0.02), (0, 0, 24))
		put(made, barrel(0.85, 0.30), (-3.4, -0.6, 0.02))
		put(made, bucket(), (0.95, -1.35, 0.03))
		put(made, cradle(WOOD), (-0.9, 0.35, 0.03), (0, 0, 40), 1.1)
		made.add(pole([(-0.75, -1.55, 0.13), (0.55, -1.75, 0.14)], 0.14, 3, 8), WOOD)
		# washing on a line between two poles
		for x, y in ((-3.9, -2.6), (-1.0, -3.1)):
			made.add(pole([(x, y, -0.05), (x + 0.05, y, 2.0)], 0.045, int(x * 7), 6), WOOD)
		made.add(tube(curve([(-3.85, -2.6, 1.92), (-2.4, -2.85, 1.70), (-0.95, -3.1, 1.92)], 4), 0.012, 4), HEMP)
		for k in range(3):
			x0 = -3.5 + 0.8 * k
			made.add(cloth(lambda u, v, x0=x0, k=k: (x0 + 0.6 * u, -2.68 - 0.172 * (x0 + 0.6 * u + 3.5) + 0.05 * math.sin(v * 5 + k), 1.76 - (0.75 + 0.2 * (k % 2)) * v), 0.6, 0.85, 3, 5), Paint('cloth', base=QUILTS[k], wide=0.6, tall=0.85, torn=0.35, holes=0.25, dirt=0.9))
	elif which == 2:
		for shape, paint in cart_bed(2.4, 1.3, 0.78, 12):
			made.add(shape.turn(0, 9, 8).move(-0.6, 0.9, 0.0), paint)
		for side in (-1, 1):
			for shape, paint in wheel(0.62, 8, WOOD, RUST):
				made.add(shape.turn(0, 0, 8).move(-0.7 - side * 0.12, 0.9 + side * 0.92, 0.62), paint)
		made.add(facing_up(cloth(lambda u, v: (-2.0 + 2.6 * u, 0.25 - 1.9 * v, 1.42 * (1 - v) ** 1.0 - 0.18 * math.sin(math.pi * v) + 0.04 * math.sin(u * 9) + 0.03), 2.6, 2.4, 8, 7)), Canvas(2.6, 2.4, torn=0.25, holes=0.35))
		# (a smaller sheet, patched together, across the first)
		lean_to(made, (1.55, 1.35, 0), 62, 1.7, '#5f4a42', 7, 1.4, 1.2)
		hearth(made, (1.9, -0.9, 0.03), False, True, 2)
		made.add([sack(seed=k + 3).turn(0, 0, 80 * k).move(1.2 + 0.4 * k, 0.9 + 0.2 * k, 0.02) for k in range(3)], SACK)
		put(made, chair(BOARDS), (1.0, -1.7, 0.24), (-86, 0, 50))
		put(made, bucket(), (2.5, 0.1, 0.12), (82, 0, 30))
		made.add(quilt(lambda x, y: 0.07 + 0.03 * math.sin(x * 5 + y * 4), 1.4, 0.8, 9).turn(0, 0, -20).move(0.3, -1.5, 0), Paint('cloth', base=QUILTS[0], wide=1.4, tall=0.8, torn=0.5, holes=0.4, dirt=1.0))
		made.add(melded([tube([(0, 0, 0.05), (0, -0.13, 0.045)], [0.045, 0.036], 7), tube([(0, 0.01, 0.05), (0, 0.015, 0.13)], 0.04, 7)], 0.014, 90, 1).move(0.95, -0.7, 0.02), LEATHER)
	else:
		tent(made, (0.1, 0.5, 0), 10, 2.7, 1.15, 1.75, 5, 0.9, fallen=True)
		lean_to(made, (-1.75, 0.7, 0), 118, 1.5, '#56503f', 9, 1.3, 1.1)
		made.add([sack(seed=k + 6).turn(0, 0, 50 * k).move(-1.3 + 0.4 * k, -0.8 + 0.1 * k, 0.02) for k in range(3)], SACK)
		put(made, bucket(), (1.0, -0.8, 0.03))
		wrapped, ties = bundle(1.7, 0.24, 9)
		made.add(wrapped.turn(0, 0, 12).move(0.1, -1.25, 0.04), SHROUD)
		made.add([each.turn(0, 0, 12).move(0.1, -1.25, 0.04) for each in ties], HEMP)
	weeds(made, spread(r, 10, *size, hollow=0.9))
	return made


# ------------------------------------------------------------------ wells, fields


def well(name):
	"""1: a well with its roof and windlass; 2: the same fallen in, its roof down, crows on it; 3: a sweep: a long pole with a weight"""
	which = int(name[-1])
	made = Bleak(name, dense=1.2, reach=0.4, picture=512)
	r = made.r
	made.add(heap(3.9, 3.7, 0.10, 340 + which), MIRE)
	count = 13
	for ring in range(3):
		for k in range(count):
			angle = TAU * (k + 0.5 * (ring % 2)) / count
			if which == 2 and ring + r.random() * 1.2 > 1.5 + math.cos(angle - 0.8):
				continue
			stone_ = hewn(0.46, 0.34, 0.30, 0.06).rough(0.04, 0.25, ring * 20 + k)
			made.add(stone_.turn(0, 0, math.degrees(angle) + 90 + r.uniform(-5, 5)).move(math.cos(angle) * 0.92, math.sin(angle) * 0.92, 0.02 + 0.27 * ring), STONE(size=0.4), r.choice((None, '#dcd8d0', '#c8c8d0')))
	made.add(tube([(0, 0, 0.10), (0, 0, 0.12)], 0.82, 14), Paint('plain', base='#22262b', dark='#1b1d22', pale='#3b444c', size=0.5))
	if which != 3:
		posts = ((-1.05, 2.45), (1.05, 2.45 if which == 1 else 0.9))
		for x, high in posts:
			made.add(timber((x, 0, -0.05), (x + (0 if which == 1 else 0.12), 0, high), 0.17, 0.17, int(x * 5), 3, 0.02, jag=0.4 if high < 1 else 0), WOOD)
	if which == 1:
		made.add(pole([(-1.25, 0, 1.55), (1.3, 0, 1.55)], 0.085, 3, 8), WOOD)
		made.add([tube([(1.3, 0, 1.55), (1.42, 0, 1.55)], 0.03, 5), tube([(1.42, 0, 1.55), (1.42, -0.32, 1.40)], 0.025, 5), tube([(1.42, -0.32, 1.40), (1.62, -0.32, 1.40)], 0.028, 5)], RUST)
		made.add([hoop(0.105, 0.03, (x, 0, 1.55), 4, 9, tilt=(0, 90, 0)) for x in (-0.12, -0.05, 0.02, 0.09)], HEMP)
		made.add(tube([(0.1, -0.1, 1.52), (0.12, -0.1, 0.98)], 0.018, 5), HEMP)
		put(made, bucket(), (0.12, -0.1, 0.52))
		for side in (0, 180):
			made.add(roof(2.9, 1.35, 5, 8, 0.06, 0.08, 0.09, ground_holes([(0.75, 0.75, 0.12, 0.25)], seed=5) if side else None, 41 + side, 0.4).turn(38).move(0, 0, 3.0).turn(0, 0, side), SLATE(wide=0.3, high=0.26))
			for x in (-1.05, 1.05):
				made.add(timber((x, 0, 2.95), (x, -0.85 if side == 0 else 0.85, 2.28), 0.09, 0.1, int(x * 3) + side, 2, 0.01), WOOD)
		made.add(timber((-1.45, 0, 3.0), (1.45, 0, 3.02), 0.14, 0.14, 7, 3, 0.02), WOOD)
		crow(made, (0.7, 0, 3.06), 30)
	elif which == 2:
		piece = roof(2.7, 1.35, 5, 8, 0.06, 0.08, 0.12, ground_holes([(0.2, 0.8, 0.22, 0.4), (0.9, 0.3, 0.14, 0.4)], seed=6), 44)
		made.add(piece.turn(16, 14, 0).move(0.45, 0.2, 0.98), SLATE(wide=0.3, high=0.26))
		made.add(timber((-0.95, 0.1, 2.15), (1.7, -0.5, 0.35), 0.14, 0.14, 8, 3, 0.02, jag=0.3), WOOD)
		made.add(pole([(-1.0, 0, 1.55), (0.1, -0.35, 0.9)], 0.085, 4, 8, jag=0.2), WOOD)
		put(made, bucket(), (-1.5, -1.2, 0.14), (84, 0, 50))
		rubble(made, 11, (-1.8, 1.8), (-1.8, -0.8), STONE, (0.18, 0.42))
		put_body(made, lying(77, True, 0.1), (0.25, -1.1, 0.42), (32, 0, 6), '#746b5c', '#54504c', seed=5, scale=1.1, blood=0.2)
		crow(made, (-0.98, 0, 2.45), 20)
		crow(made, (0.3, -1.0, 0.98), 170, 1.0, 26)
	else:
		made.add(pole([(-2.0, 0.5, -0.05), (-1.95, 0.45, 1.6), (-1.9, 0.45, 3.1)], 0.13, 5, 8), WOOD)
		made.add(pole([(-1.9, 0.45, 2.7), (-2.0, 0.25, 3.35)], 0.08, 6, 7), WOOD)
		made.add(pole([(-3.6, 0.75, 1.75), (-1.9, 0.45, 3.05), (0.1, 0.02, 4.55)], 0.085, 7, 8), WOOD)
		made.add(rock((0.6, 0.5, 0.55), 960, 10, triangles=70).move(-3.55, 0.75, 1.15), STONE)
		made.add(lashing((-3.5, 0.72, 1.72), 0.17, 'z', 5, 0.03, 4), HEMP)
		made.add(tube([(0.08, 0.02, 4.5), (0.05, 0, 1.4)], 0.018, 5), HEMP)
		put(made, bucket(), (0.05, 0, 0.93))
	weeds(made, spread(r, 11, 3.8, 3.6, hollow=0.72))
	return made


def fence(name):
	"""Three metres of a rotten fence: 1 and 2 stand, 3 lies half down, 4 is burnt"""
	which = int(name[-1])
	made = Bleak(name, dense=1.2, reach=0.25, picture=512)
	r = made.r
	wood = BURNT if which == 4 else WOOD
	tops = {}
	for k, x in enumerate((-1.45, 0.0, 1.45)):
		lean = {1: 0.05, 2: 0.12, 3: 0.75, 4: 0.15}[which] * r.uniform(-1, 1) + (0.55 if which == 3 and k == 1 else 0)
		high = r.uniform(1.0, 1.25) * (0.6 if which == 4 and k == 1 else 1)
		tops[k] = (x, lean, high)
		made.add(pole([(x, 0, -0.05), (x + r.uniform(-0.05, 0.05), lean * 0.5, high * 0.55), (x + r.uniform(-0.07, 0.07), lean, high)], 0.075, which * 10 + k, 7, jag=0.12 if which != 1 else 0.05), wood)
	for level, share in enumerate((0.42, 0.80)):
		for k in range(2):
			gone = {1: (), 2: ((1, 1),), 3: ((0, 1), (1, 0)), 4: ((1, 0), (1, 1))}[which]
			(xa, la, ha), (xb, lb, hb) = tops[k], tops[k + 1]
			a = (xa - 0.15, la * share - 0.08, ha * share)
			b = (xb + 0.18, lb * share - 0.08, hb * share + r.uniform(-0.08, 0.08))
			if (level, k) in gone:
				b = (xa + 1.0, -0.25 - r.uniform(0, 0.3), 0.06)
				made.add(pole([a, b], 0.045, level * 5 + k, 6, jag=0.15), wood)
			else:
				made.add(pole([a, tuple((vec(*a) + vec(*b)) / 2 - vec(0, 0, 0.06)), b], 0.048, level * 7 + k, 6), wood)
	if which == 2:
		made.add(cloth(lambda u, v: (0.62 + 0.3 * u, -0.13 + 0.05 * math.sin(v * 5), 0.84 - 0.55 * v), 0.3, 0.55, 2, 4), Paint('cloth', base=QUILTS[1], wide=0.3, tall=0.55, torn=0.8, holes=0.4, dirt=1.0))
	if which == 1:
		crow(made, (tops[2][0], tops[2][1], tops[2][2]), 20)
	weeds(made, [(r.uniform(-1.6, 1.6), r.uniform(-0.3, 0.3)) for _ in range(9)], ('dry_grass', 'grey_grass', 'dead_dock') if which != 4 else ('burnt_straw', 'dry_grass'), long=0.55)
	return made


def dead_hedge(name):
	"""Three metres of a hedge nobody has cut since it died"""
	which = int(name[-1])
	made = Bleak(name, dense=1.0, reach=0.3, picture=256)
	r = made.r
	bark = Paint('bark', base='#5f534b', dark='#2c2625', pale='#8f8374', size=0.1)
	for k in range(9 if which == 1 else 7):
		x = -1.4 + 2.8 * k / (8 if which == 1 else 6) + r.uniform(-0.1, 0.1)
		y = r.uniform(-0.18, 0.18)
		high = r.uniform(0.7, 1.2)
		way = (r.uniform(-0.4, 0.4), r.uniform(-0.25, 0.25))
		made.add(tube(curve([(x, y, -0.05), (x + way[0] * 0.3, y + way[1] * 0.4, high * 0.45), (x + way[0], y + way[1], high)], 2), [0.055, 0.042, 0.035, 0.025, 0.012], 5), bark)
		for j in range(4):
			t = 0.25 + 0.2 * j
			at = (x + way[0] * t, y + way[1] * t, high * t)
			twig(made, at, (r.uniform(-0.8, 0.8), r.uniform(-0.9, 0.9), r.uniform(0.5, 1.1)), r.uniform(0.7, 1.05), r.choice(('bare_spray', 'twigs', 'dead_bramble', 'bare_spray', 'dead_ivy')), roll=r.uniform(0, 3), droop=0.15)
	weeds(made, [(r.uniform(-1.5, 1.5), r.uniform(-0.45, 0.45)) for _ in range(8)], long=0.45)
	if which == 2:
		crow(made, (0.1, 0.0, 1.0), 40)
	return made


def dead_bush(name):
	which = int(name[-1])
	made = Bleak(name, dense=1.0, reach=0.25, picture=256)
	r = made.r
	bark = Paint('bark', base='#5f534b', dark='#2c2625', pale='#8f8374', size=0.1)
	for k in range(5):
		angle = TAU * k / 5 + r.uniform(-0.3, 0.3)
		out, high = r.uniform(0.25, 0.55), r.uniform(0.6, 1.1) * (1.25 if which == 2 else 1)
		tip = (math.cos(angle) * out, math.sin(angle) * out, high)
		made.add(tube(curve([(0, 0, -0.05), (tip[0] * 0.35, tip[1] * 0.35, high * 0.45), tip], 2), [0.05, 0.04, 0.03, 0.02, 0.01], 5), bark)
		for j in range(3):
			t = 0.35 + 0.3 * j
			twig(made, (tip[0] * t, tip[1] * t, high * t), (math.cos(angle) + r.uniform(-0.7, 0.7), math.sin(angle) + r.uniform(-0.7, 0.7), r.uniform(0.5, 1.2)), r.uniform(0.6, 0.95), ('bare_spray', 'twigs', 'dead_ivy')[j] if which == 1 else ('dead_bramble', 'bare_spray', 'twigs')[j], roll=r.uniform(0, 3))
	weeds(made, spread(r, 4, 1.0, 1.0), long=0.4)
	return made


def dead_growth(name):
	"""Tufts to scatter: `dead_grass_1..3`, `dead_reeds_1..2`, `dead_weeds_1..2`"""
	made = Bleak(name, dense=1.0, reach=0.2, picture=128, stands=True, sway={'leaves': (0.10, 0.1, 0.8)})
	r = made.r
	kind, which = name.rsplit('_', 1)
	which = int(which)
	if kind == 'dead_grass':
		tile = ('dry_grass', 'grey_grass', 'dry_grass')[which - 1]
		for x, y in spread(r, 3 if which < 3 else 6, 0.7 if which < 3 else 1.5, 0.6 if which < 3 else 1.2):
			tuft(made, r, (x, y, -0.02), 5, r.uniform(0.42, 0.62), 0.5, r.choice((tile, tile, 'grey_grass')), lean=0.6, droop=0.5, steps=2, spread=0.12)
	elif kind == 'dead_reeds':
		for x, y in spread(r, 5 if which == 1 else 9, 1.1 if which == 1 else 2.2, 0.8 if which == 1 else 1.3):
			tuft(made, r, (x, y, -0.05), 5, r.uniform(1.3, 1.9), 0.75, 'dead_reed', lean=0.28, droop=0.28, steps=2, spread=0.16)
	else:
		for x, y in spread(r, 4, 0.9, 0.8):
			tuft(made, r, (x, y, -0.02), 4, r.uniform(0.6, 0.95), 0.6, ('dead_dock', 'thistle')[which - 1], lean=0.35, droop=0.15, steps=2, spread=0.14)
	return made


def scarecrow(name):
	"""Nobody chases the crows any more"""
	made = Bleak(name, dense=1.4, reach=0.35, picture=512, sway={'cloth': (0.25, 2.0, 0.7), 'leaves': (0.12, 0.1, 0.8)})
	r = made.r
	made.add(heap(1.6, 1.4, 0.10, 360), MIRE)
	made.add(pole([(0, 0, -0.1), (0.08, 0.02, 1.2), (0.02, 0, 2.3)], 0.07, 3, 7), WOOD)
	made.add(pole([(-0.95, -0.03, 1.55), (0, -0.05, 1.66), (0.95, -0.03, 1.50)], 0.045, 4, 6), WOOD)
	made.add(melded([tube([(0.05, 0, 0.95), (0.05, 0, 1.3), (0.03, 0, 1.62)], [0.22, 0.20, 0.24], 9, flat=0.7), tube(curve([(-0.78, -0.03, 1.55), (-0.3, -0.04, 1.62), (0.3, -0.04, 1.62), (0.78, -0.03, 1.52)], 2), 0.095, 7)], 0.045, 420, 2, lumps=0.05, lump_size=0.12), RAGS(base='#6a6457', patch='#7a5550', blood=0.0))
	made.add(ball((0.17, 0.17, 0.2), 2, 0.12, 3).move(0.02, -0.02, 2.02), SACK)
	made.add(turned([(0.0, 0.34), (0.13, 0.30), (0.17, 0.06), (0.36, 0.0), (0.35, -0.02), (0.15, 0.03)], 11).rough(0.04, 0.2, 3).turn(8, -9, 0).move(0.03, 0, 2.14), LEATHER)
	for side in (-1, 1):
		tuft(made, r, (side * 0.8, -0.03, 1.53), 3, 0.30, 0.22, 'thatch_fray', lean=1.5, droop=0.4, steps=1, spread=0.03)
		made.add(cloth(lambda u, v, side=side: (side * (0.15 + 0.62 * u), -0.10 + 0.03 * math.sin(v * 6), 1.56 - (0.35 + 0.25 * u) * v), 0.62, 0.5, 3, 4), Paint('cloth', base='#6a6457', wide=0.62, tall=0.5, torn=0.8, holes=0.5, dirt=1.0))
	made.add(cloth(lambda u, v: (-0.26 + 0.62 * u, -0.17 - 0.05 * math.sin(v * 5 + u * 3), 1.05 - 0.62 * v), 0.62, 0.62, 4, 5), Paint('cloth', base='#5e594f', wide=0.62, tall=0.62, torn=0.8, holes=0.4, dirt=1.0))
	crow(made, (-0.62, -0.03, 1.66), 30)
	crow(made, (0.75, -0.03, 1.60), -60)
	weeds(made, spread(r, 6, 1.5, 1.4, hollow=0.4))
	return made


def haystack(name):
	"""1: rotten and grey, a fork in it; 2: burnt to its pole"""
	which = int(name[-1])
	made = Bleak(name, dense=1.0, reach=0.4, picture=512)
	r = made.r
	straw = REED if which == 1 else THATCH(char=1.0, char_from=-1.0, ember=0.0, mould=0.0)
	profile = [(1.45, 0.0), (1.55, 0.5), (1.35, 1.2), (0.85, 1.9), (0.3, 2.35), (0.05, 2.5)] if which == 1 else [(1.3, 0.0), (1.05, 0.35), (0.6, 0.6), (0.2, 0.7)]
	body_ = turned(profile, 16).rough(0.12, 0.5, which)
	made.add(body_.turn(4, 5, 0), Grim('grim_thatch', base='#7e7257', dark='#443b30', pale='#a19473', foot=0.4, streak=0.2, mould=0.5) if which == 1 else straw)
	made.add(pole([(0, 0, 0), (0.12, 0.08, 2.9 if which == 1 else 2.2)], 0.06, 4, 6, jag=0.1), WOOD if which == 1 else BURNT)
	for k in range(12 if which == 1 else 7):
		angle = TAU * k / 12 + r.uniform(-0.2, 0.2)
		at = 1.4 if which == 1 else 1.1
		tuft(made, r, (math.cos(angle) * at, math.sin(angle) * at, 0.0), 3, 0.5, 0.45, 'thatch_fray' if which == 1 else 'burnt_straw', lean=1.1, droop=0.4, steps=1, spread=0.1)
	if which == 1:
		made.add(pole([(-1.0, -1.05, 1.15), (-1.55, -1.75, 1.85)], 0.025, 5, 6), WOOD)
		crow(made, (0.12, 0.08, 2.9), 50)
	return made


# ------------------------------------------------------------------ trenches, stakes


def trench(name):
	"""Four metres of a fighting ditch, thrown up on both sides, its floor boards under water. Ends fit end to end along x. `trench_end` closes one"""
	made = Bleak(name, dense=0.95, reach=0.4, picture=1024 if name != 'trench_end' else 512)
	r = made.r
	long = 4.0 if name != 'trench_end' else 2.0
	from mathutils import Vector, noise

	section = [(-2.1, 0.02, 1.0), (-1.75, 0.22, 0.9), (-1.25, 0.72, 0.72), (-0.95, 0.80, 0.6), (-0.78, 0.55, 0.5), (-0.70, 0.06, 0.4), (0.70, 0.06, 0.4), (0.80, 0.62, 0.5), (1.0, 0.95, 0.6), (1.35, 0.85, 0.74), (1.85, 0.25, 0.9), (2.2, 0.02, 1.0)]
	columns = 13 if long == 4 else 7
	points, lies, faces = [], [], []
	for k in range(columns):
		x = -long / 2 + long * k / (columns - 1)
		ends = min(1.0, 3 * min(k, columns - 1 - k) / (columns - 1)) if long == 4 else min(1.0, 3 * k / (columns - 1))
		for j, (y, z, far) in enumerate(section):
			bump = noise.noise(Vector((x * 0.9 + 3, y * 1.3, 1.7))) * 0.28 * ends * (1 if 0 < j < len(section) - 1 else 0)
			if name == 'trench_end' and x > 0.2:
				t = (x - 0.2) / 0.8
				y, z = y * (1 - 0.35 * t), (max(z, 0.7 * (1 - abs(y) / 2.4)) if t < 0.75 else 0.02)
				far = max(far, t)
			points.append((x, y, max(0.02, z * (1 + bump)) if z > 0.03 else z))
			lies.append((min(1, far), 0, 0))
	n = len(section)
	for k in range(columns - 1):
		for j in range(n - 1):
			a = k * n + j
			faces.append((a, a + n, a + n + 1, a + 1))
	made.add(Shape(points, faces, lies, sharp=50), Ground('mire', base='#57493d', dark='#322a27', pale='#7a6856', edge=0.25))
	made.add(box(long, 1.4, 0.02).move(0, 0, 0.07), Paint('plain', base='#4a4d50', dark='#33343a', pale='#747b80', size=0.9, relief=0.0))
	if name != 'trench_end':
		x = -long / 2 + 0.3
		k = 0
		while x < long / 2 - 0.15:
			if r.random() > 0.2:
				made.add(beam((x, -0.62, 0.12), (x + r.uniform(-0.08, 0.08), 0.62, 0.12 + r.uniform(-0.02, 0.05)), 0.24, 0.045, seed=k, jag=0.15 if r.random() < 0.3 else 0), BOARDS)
			x += 0.31
			k += 1
		for side in (-1, 1):
			for k in range(5):
				at = -long / 2 + 0.4 + 0.8 * k
				made.add(pole([(at, side * 0.72, 0.0), (at + 0.03, side * 0.80, 0.95 + r.uniform(-0.1, 0.25))], 0.05, k * 3 + side, 6, jag=0.08), WOOD)
			for z in (0.35, 0.62):
				made.add([beam((-long / 2 + 0.05, side * 0.77, z), (long / 2 - 0.05, side * 0.77, z + 0.02), 0.22, 0.035, roll=90, steps=3, seed=int(z * 10) + side)], BOARDS)
		if name.endswith('1'):
			for k in range(4):
				at = -1.5 + 0.95 * k
				made.add(pole([(at, 1.15, 0.6), (at + r.uniform(-0.2, 0.2), 2.15, 1.35)], 0.055, k + 40, 6, tip=True), WOOD)
			put(made, helmet(), (0.6, -1.05, 0.74), (10, 12, 30), 1.1)
			put(made, spear(2.3), (-0.9, 0.5, 0.1), (-24, 8, 0))
		else:
			put_body(made, lying(91, False, 0.2), (0.4, -0.25, 0.12), (0, 0, 84), '#6a5a48', '#54504c', seed=4, scale=1.1)
			made.add([sack((0.32, 0.22, 0.17), k).turn(0, 0, r.uniform(-15, 15)).move(-1.45 + 0.55 * k, 1.12 + 0.05 * (k % 2), 0.78) for k in range(6)], SACK)
			made.add([sack((0.32, 0.22, 0.17), k + 9).turn(0, 0, r.uniform(-15, 15)).move(-1.2 + 0.55 * k, 1.14, 1.0) for k in range(4)], SACK)
			crow(made, (0.6, -0.15, 0.45), 100, 1.0, 26)
	weeds(made, [(r.uniform(-long / 2, long / 2), r.choice((-2.0, 2.05)) + r.uniform(-0.2, 0.2)) for _ in range(8 if long == 4 else 4)], long=0.42)
	return made


def war_palisade(name):
	"""Three metres of stakes as thick as a leg, set in haste: `war_palisade_1`, `_2`; `_burnt` in pieces"""
	kind = name.removeprefix('war_palisade_')
	made = Bleak(name, dense=1.0, reach=0.35, picture=1024)
	r = made.r
	burnt = kind == 'burnt'
	wood = BURNT if burnt else WOOD
	made.add(heap(4.0, 1.7, 0.16, 370 + len(kind)), MIRE)
	x = -1.5
	k = 0
	while x < 1.45:
		thick = r.uniform(0.11, 0.17)
		x += thick
		high = r.uniform(2.5, 3.2)
		lean = r.uniform(-0.12, 0.12)
		snapped = burnt and r.random() < 0.75 or kind == '2' and k in (4, 5)
		if snapped:
			high *= r.uniform(0.15, 0.7)
		if not (burnt and r.random() < 0.18):
			made.add(pole([(x, r.uniform(-0.05, 0.05), -0.1), (x + lean * 0.4, r.uniform(-0.05, 0.05), high * 0.5), (x + lean, r.uniform(-0.1, 0.1), high)], thick, k + 60, 8, tip=not snapped, jag=0.3 if snapped else 0), wood)
		x += thick + 0.01
		k += 1
	if not burnt:
		for z in (0.85, 2.0):
			made.add(pole([(-1.55, 0.2, z), (0, 0.23, z - 0.05), (1.55, 0.2, z + 0.03)], 0.07, int(z * 5), 7), WOOD)
			made.add([turn for at in (-1.1, 0.0, 1.1) for turn in lashing((at, 0.10, z), 0.2, 'z', 3, 0.022, int(at * 9))], HEMP)
		for at in (-0.9, 0.8):
			made.add(pole([(at, 1.35, 0.0), (at, 0.25, 1.9)], 0.07, int(at * 7), 7), WOOD)
		for j in range(4):
			put(made, arrow(), (r.uniform(-1.3, 1.3), -0.62, r.uniform(1.0, 2.2)), (97, r.uniform(-16, 16), 0))
	else:
		made.add(heap(3.0, 1.4, 0.2, 380, lumps=0.6), ASHES)
		for j in range(3):
			made.add(pole([(-1.2 + j * 0.7, -0.5 - 0.2 * j, 0.12), (0.4 + j * 0.6, -1.0 + 0.3 * j, 0.16)], 0.12, 90 + j, 8, jag=0.2), BURNT)
	weeds(made, [(r.uniform(-1.8, 1.8), r.choice((-0.65, 0.65)) + r.uniform(-0.15, 0.15)) for _ in range(8)], long=0.45)
	return made


def war_stakes(name):
	"""Sharpened trunks against riders, three metres, one with who did not stop in time"""
	which = int(name[-1])
	made = Bleak(name, dense=1.1, reach=0.35, picture=512)
	r = made.r
	made.add(heap(3.8, 1.7, 0.22, 390 + which), MIRE)
	for k in range(7):
		x = -1.5 + 0.5 * k + r.uniform(-0.1, 0.1)
		made.add(pole([(x, 0.35, -0.05), (x + r.uniform(-0.05, 0.05), -0.25, 0.75), (x + r.uniform(-0.12, 0.12), -0.85, 1.5)], 0.085, k + which * 20, 7, tip=True), WOOD)
	made.add(pole([(-1.8, -0.05, 0.42), (1.8, 0.0, 0.45)], 0.08, 5, 7), WOOD)
	if which == 2:
		draped = dict(
			pelvis=(0, 0.12, 0.10), chest=(0, -0.2, 0.12), neck=(0, -0.42, 0.0), head=(0.03, -0.53, -0.10), look=(0, -0.3, -1), across=(1, 0, 0), toes=(0, 0.2, -1),
			left=((-0.3, -0.42, -0.2), (-0.26, -0.5, -0.46), (-0.13, 0.38, -0.2), (-0.12, 0.42, -0.62)), right=((0.28, -0.4, -0.22), (0.33, -0.46, -0.48), (0.12, 0.4, -0.18), (0.16, 0.5, -0.6)),
		)
		put_body(made, draped, (0.05, -0.62, 1.18), (0, 0, 0), '#74524a', '#50453f', seed=8, scale=1.13, blood=0.9)
		crow(made, (0.05, -0.7, 1.43), 150, 1.0, 24)
	weeds(made, spread(r, 7, 3.8, 1.8, hollow=0.6))
	return made


# ------------------------------------------------------------------ on the ground


def ground(name):
	"""Sheets that lie on the land with ragged edges: wheel tracks along x that fit end to end, puddles, bare mud, ash, dried blood, cut-down grass"""
	kind, _, which = name.rpartition('_')
	which = int(which)
	flat_ = dict(dense=0.75, reach=0.0, stands=False)
	if kind == 'wheel_tracks':
		made = Bleak(name, picture=512, **flat_)
		made.add(sheet(6.0 if which == 1 else 3.4, 2.7, 10, 6, 0.03, 0.02), MIRE(tracks=1.45, edge=0.42))
		return made
	made = Bleak(name, picture=512 if which == 1 else 256, **flat_)
	if kind == 'puddle':
		size = {1: (4.2, 3.0), 2: (2.2, 1.7), 3: (1.4, 1.0)}[which]
		made.add(sheet(*size, 6, 5, 0.03, 0.0), MIRE(base='#332b26', dark='#231e1c', pale='#4a4038', puddle={1: 0.52, 2: 0.50, 3: 0.46}[which], edge=0.42))
	elif kind == 'mud':
		size = {1: (6.0, 4.6), 2: (3.0, 2.4)}[which]
		made.add(sheet(*size, 7, 6, 0.03, 0.03), MIRE)
	elif kind == 'ash':
		size = {1: (5.6, 4.6), 2: (2.8, 2.4)}[which]
		made.add(sheet(*size, 7, 6, 0.03, 0.03), Ground('mire', base='#474142', dark='#2b2729', pale='#7a7472', drain=0.6, edge=0.5))
	else:
		made.add(sheet(3.2, 2.5, 6, 5, 0.03, 0.0), Ground('old_blood'))
	return made


THINGS = {
	**{f'stray_cart_{k}': cart for k in (1, 2, 3)}, **{f'refugee_camp_{k}': refugee_camp for k in (1, 2, 3)}, **{f'old_well_{k}': well for k in (1, 2, 3)},
	**{f'rotten_fence_{k}': fence for k in (1, 2, 3)}, 'dead_hedge_1': dead_hedge, 'dead_bush_1': dead_bush,
	**{f'{kind}_{k}': dead_growth for kind, many in (('dead_grass', 2), ('dead_reeds', 1), ('dead_weeds', 1)) for k in range(1, many + 1)},
	'scarecrow': scarecrow, 'haystack_1': haystack, 'trench_1': trench, 'trench_end': trench,
	'war_palisade_1': war_palisade, 'war_palisade_burnt': war_palisade, 'war_stakes_1': war_stakes,
	'wheel_tracks_1': ground, 'puddle_1': ground, 'puddle_2': ground, 'mud_1': ground,
	'ash_1': ground, 'blood_1': ground,
}
