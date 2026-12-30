"""The high grass: the dead giant on its hill, stones and flags of the wind people, their yurts and pens, flat trees, flowers in drifts"""
import math
import random

import numpy as np

from kit import Thing
from paints import Paint
from parts import BRASS, OAK, OLD_WOOD, ROPE, set_down
from plants import pad, tuft
from shapes import TAU, Shape, ball, beam, cloth, curve, flat, hewn, hoop, melded, rock, rope, tube, turned, unit, vec
from war import STONE, wheel

BONE = Paint('bone')
HORN = Paint('bone', base='#a98f6a', dark='#4b382b', pale='#dccaa2')
FEATHER = Paint('fur', base='#efe3cd', dark='#8f7a5e', pale='#fffaf0', long=0.03)
STANDING = Paint('stone', base='#918c80', dark='#55565c', pale='#cbbf9f', size=1.0, over={'lichen': 0.7, 'moss': 0.36})
FELT = Paint('cloth', base='#d8c6a0', pale='#f0e4c6', torn=0, holes=0, dirt=0.4)
COLOURS = ('#d9a441', '#2f6f74', '#b5472f', '#e8dcc0', '#4f7f9c')


def limb(r, start, way, long, thick, depth, parts, ends, bend=0.35, rise=0.18):
	"""A bough that winds as it goes and splits: its tubes into `parts`, its tips into `ends`"""
	at, way = vec(*start), unit(vec(*way))
	path, radii = [at], [thick]
	steps = 4
	for k in range(steps):
		way = unit(way + vec(r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-0.6, 0.8) + rise) * bend)
		at = at + way * long / steps
		path.append(at)
		radii.append(thick * (1 - 0.42 * (k + 1) / steps) if depth else thick * (1 - 0.93 * (k + 1) / steps))
	# (a twig is a few triangles: there are hundreds)
	twig = thick < 0.12
	parts.append(tube(path if twig else curve(path, 2), radii, 4 if twig else 8))
	if not depth:
		ends.append(at)
		return
	for k in range(r.choice((2, 2, 3))):
		out = unit(vec(r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-0.3, 0.7)))
		share = 1.0 if k == 0 else r.uniform(0.55, 0.9)
		spot = path[-1] if k == 0 else path[round(share * steps)]
		limb(r, spot, way * (1.1 if k == 0 else 0.6) + out * 0.75, long * r.uniform(0.62, 0.82), radii[-1] * (0.95 if k == 0 else 0.72), depth - 1, parts, ends, bend, rise)


# ------------------------------------------------------------------ the giant


def dead_giant(name):
	"""The tree that died before anybody came: bare, hollow, tied with the wind people's ribbons"""
	made = Thing(name, reach=1.6, picture=1024, dense=1.2, sway={'cloth': (0.35, 7.0, 3.0)})
	r = random.Random('giant 4')
	trunk = curve([(0, 0, -0.2), (0.25, 0.1, 1.8), (-0.1, 0.2, 3.8), (0.45, 0, 5.8), (0.2, -0.1, 7.2)], 4)
	parts = [tube(trunk, [1.55, 1.25, 1.08, 1.0, 0.72], 16, ridges=0.13, ridge_count=7)]
	for k in range(9):
		angle = TAU * k / 9 + r.uniform(-0.15, 0.15)
		x, y = math.cos(angle), math.sin(angle)
		reach = r.uniform(2.9, 4.4)
		aside = r.uniform(-0.6, 0.6)
		path = [(x * 0.75, y * 0.75, 2.1), (x * 1.45, y * 1.45, 0.85), (x * 2.3 - y * aside, y * 2.3 + x * aside, 0.42), (x * reach - y * aside * 2, y * reach + x * aside * 2, -0.25)]
		parts.append(tube(curve(path, 3), [0.52, 0.46, 0.30, 0.10], 8))
	ends = []
	boughs = [
		((0.15, 0, 6.6), (-0.75, 0.15, 0.75), 3.4, 0.62), ((0.3, 0, 6.9), (0.55, -0.35, 0.95), 3.5, 0.58), ((0.4, 0, 5.6), (1.0, 0.25, 0.30), 3.6, 0.46),
		((0.0, 0.1, 4.6), (-0.95, -0.45, 0.30), 3.0, 0.40), ((0.2, 0.1, 6.5), (0.1, 0.95, 0.6), 2.9, 0.44),
	]
	for start, way, long, thick in boughs:
		limb(r, start, way, long, thick, 3, parts, ends, 0.38)
	thin = [part for part in parts if np.ptp(part.points, axis=0).max() < 1.35]
	thick = [part for part in parts if np.ptp(part.points, axis=0).max() >= 1.35]
	bark = Paint('bark', base='#8d8175', dark='#6b6058', pale='#aea291', size=0.2, deep=0.05, over={'moss': 0.26, 'lichen': 0.25})
	made.add(melded(thick, 0.085, 4700, smooth=1, sharp=55), bark)
	made.add([part.copy() for part in thin], bark)
	# (the hollow, dark, with old bones and a lamp left in it)
	mouth = [(math.cos(TAU * k / 12) * 0.46 * (1 + 0.14 * math.sin(k * 2.3)), 1.55 + math.sin(TAU * k / 12) * 0.95) for k in range(12)]
	made.add(flat(mouth, 0.05).bent(lambda p: p + p[:, :1] ** 2 * vec(0, 0.45, 0)).move(0.12, -1.27, 0), Paint('plain', base='#2d2328', dark='#201a22', pale='#46343a', size=0.5))
	lip = [(x * 1.06 + 0.12, -1.30 + 0.45 * x * x, 1.55 + (z - 1.55) * 1.05) for x, z in mouth]
	made.add(tube(lip, [0.13, 0.17, 0.12, 0.16] * 3, 6, closed=True), bark)
	# (ribbons and hoops tied round it, and strings of flags to the ground)
	for z, tint in ((2.75, '#b5472f'), (2.95, '#e8dcc0'), (3.12, '#2f6f74')):
		ring = [(math.cos(a) * 1.24 + 0.05, math.sin(a) * 1.24 + 0.15, z + 0.06 * math.sin(a * 2)) for a in (TAU * k / 18 for k in range(18))]
		made.add(tube(ring, 0.07, 5, closed=True), Paint('cloth', base=tint, torn=0, holes=0, dirt=0.4))
	for index, (x, y) in enumerate(((-5.2, -3.4), (5.4, -3.0), (0.8, 5.8))):
		flag_line(made, (0.1, 0.05, 6.3), (x, y, 0.35), 13, index, sag=0.9)
		made.add(tube([(x, y, -0.1), (x * 1.01, y * 1.01, 0.6)], [0.07, 0.05], 6), OLD_WOOD)
	for k, end in enumerate(ends[::5]):
		ribbon(made, end + vec(0, 0, -0.03), r.uniform(0.7, 1.3), COLOURS[k % 5], k)
	for k in range(4):
		angle = -math.pi / 2 + (k - 1.5) * 0.55
		set_down(made, antler(0.75), (math.cos(angle) * 2.1, math.sin(angle) * 2.1, 0.15), (0, r.uniform(-20, 20), math.degrees(angle) + 90))
	for k in range(14):
		angle = TAU * k / 14 + r.uniform(-0.2, 0.2)
		far = r.uniform(1.9, 3.4)
		tuft(made, r, (math.cos(angle) * far, math.sin(angle) * far, 0), 6, 0.8, 0.5, 'straw' if k % 3 else 'heather', lean=0.6)
	return made


def ribbon(made, at, long, tint, seed=0):
	"""A strip of cloth tied to a bough"""
	turn = seed * 1.3
	strip = cloth(lambda u, v: (at[0] + math.cos(turn) * (0.13 * (u - 0.5) + 0.10 * math.sin(v * 5 + seed) * v), at[1] + math.sin(turn) * 0.13 * (u - 0.5) + 0.08 * math.sin(v * 4) * v, at[2] - long * v), 0.13, long, 1, 6)
	made.add(strip, Paint('cloth', base=tint, wide=0.13, tall=long, torn=0.1, holes=0, dirt=0.25))


def flag_line(made, start, end, count, seed=0, sag=0.5, size=0.42):
	"""Little flags on a rope"""
	start, end = vec(*start), vec(*end)
	spot = lambda t: start + (end - start) * t - vec(0, 0, sag * 4 * t * (1 - t))
	made.add(tube([tuple(spot(k / 12)) for k in range(13)], 0.018, 4), ROPE)
	along = unit(end - start)
	flat_way = unit(vec(along[0], along[1], 0))
	for k in range(count):
		t = (k + 0.8) / (count + 0.6)
		at = spot(t)
		wide, high = size * 0.82, size

		def place(u, v, at=at, k=k):
			lift = flat_way * wide * (u - 0.5)
			drop = spot(t + (u - 0.5) * wide / np.linalg.norm(end - start))[2] - high * v
			return (at[0] + lift[0] - flat_way[1] * 0.05 * math.sin(v * 3 + k + u * 3), at[1] + lift[1] + flat_way[0] * 0.05 * math.sin(v * 3 + k + u * 3), drop)

		made.add(cloth(place, wide, high, 2, 3), Paint('cloth', base=COLOURS[(k + seed) % 5], wide=wide, tall=high, torn=0.14, holes=0, dirt=0.3))


def prayer_flags(name):
	"""8 along x between two poles"""
	made = Thing(name, reach=0.3, sway={'cloth': (0.30, 3.0, 1.9)})
	for x in (-4, 4):
		made.add(tube([(x, 0, -0.05), (x * 1.01, 0, 1.8), (x * 0.985, 0, 3.5)], [0.08, 0.07, 0.05], 7), OAK)
		made.add(ball((0.08, 0.08, 0.10), 1).move(x * 0.985, 0, 3.54), Paint('plain', base='#b5472f'))
		for k in range(3):
			made.add(rock((0.24, 0.2, 0.16), 300 + k, triangles=70).move(x + math.cos(k * 2.1) * 0.2, math.sin(k * 2.1) * 0.2, 0), STONE)
	flag_line(made, (-3.95, 0, 3.4), (3.95, 0, 3.4), 14, 0, sag=0.65)
	flag_line(made, (-3.97, 0, 2.55), (3.97, 0, 2.6), 14, 2, sag=0.55, size=0.34)
	return made


def wind_chimes(name):
	"""Bones and brass on a bent bough. Clip `sway`"""
	made = Thing(name, dense=1.2, reach=0.3)
	made.add(tube(curve([(0, 0, -0.05), (0.05, 0, 1.3), (0.25, 0, 2.2), (0.75, 0, 2.55), (1.15, 0, 2.4)], 3), [0.09, 0.075, 0.06, 0.045, 0.025], 7), OLD_WOOD)
	keys = {}
	for k in range(5):
		x = 0.42 + 0.17 * k
		top = 2.42 + 0.08 * math.sin(k * 1.3)
		node = made.node(f'chime {k + 1}', (x, 0, top))
		long = (0.55, 0.75, 0.62, 0.85, 0.5)[k]
		made.add(tube([(x, 0, top), (x, 0, top - 0.3)], 0.007, 3), ROPE, node=node)
		if k % 2:
			made.add(tube([(x, 0, top - 0.28), (x, 0, top - 0.28 - long)], 0.032, 7), BRASS, node=node)
		else:
			made.add(tube([(x, 0, top - 0.28), (x, 0, top - 0.28 - long * 0.5), (x, 0, top - 0.28 - long)], [0.036, 0.024, 0.034], 6), BONE, node=node)
		feather = flat([(0, 0), (0.035, -0.09), (0.03, -0.2), (0, -0.27), (-0.03, -0.2), (-0.035, -0.09)], 0.008)
		made.add(feather.move(x, 0, top - 0.3 - long), FEATHER, ('#ffffff', '#f0b060')[k % 2], node=node)
		keys[node.replace(' ', '__')] = [(t * 0.25, (7 * math.sin(TAU * t / 12 + k), 9 * math.sin(TAU * t / 12 * (1 + k % 2) + k * 1.7), 0)) for t in range(13)]
	made.clip('sway', **keys)
	return made


def kite(name):
	"""Seven metres up on its string from a peg at the origin: it hangs there by itself. Clip `fly`: it rides the wind, its tail behind it"""
	one = name.endswith('1')
	made = Thing(name, reach=0.25)
	high = vec(2.6, 0.4, 7.0) if one else vec(3.2, -0.5, 6.2)
	made.node('string', (0, 0, 0.5))
	made.node('kite', tuple(high), 'string')
	made.add(tube([(0, 0, -0.1), (-0.05, 0, 0.62)], [0.06, 0.045], 6), OLD_WOOD)
	made.add(rock((0.28, 0.24, 0.18), 5, triangles=80).move(0.1, 0.08, 0), STONE)
	made.add(turned([(0.09, 0), (0.05, 0.03), (0.05, 0.15), (0.09, 0.18)], 8).turn(90).move(-0.03, 0.1, 0.42), OAK)
	start = vec(-0.03, 0, 0.5)
	line = [tuple(start + (high - start) * t - vec(0, 0, 1.3 * t * (1 - t))) for t in (k / 10 for k in range(11))]
	made.add(tube(line, 0.011, 3), ROPE(base='#e8dcc0'), node='string')
	tip = lambda x, y, z: tuple(high + vec(x, y * 0.35 - 0.16 * z, z))
	about = dict(torn=0, holes=0, dirt=0.05)
	if one:
		# (a bird: wide wings, a forked tail)
		wing = [(0, 0.62), (0.45, 0.48), (1.15, 0.62), (1.55, 0.35), (1.05, 0.10), (0.42, -0.05), (0.20, -0.5), (0.34, -0.95), (0, -0.72)]
		outline = wing + [(-x, z) for x, z in wing[-2:0:-1]]
		middle = len(outline)
		points = [tip(x, 0.18 * abs(x), z) for x, z in outline] + [tip(0, 0.0, 0.05)]
		lies = [(x + 1.6, 0.7 - z, 0) for x, z in outline] + [(1.6, 0.65, 0)]
		sail = Shape(points, [(k, (k + 1) % middle, middle) for k in range(middle)], lies)
		made.add(sail, Paint('cloth', base='#d9a441', stripe='#b5472f', stripe_wide=0.8, wide=3.2, tall=1.7, **about), node='kite')
		sticks = [((-1.45, 0.34), (1.45, 0.34)), ((0, -0.72), (0, 0.62))]
	else:
		# (a box of two hoops of cloth)
		for z, tint in ((0.42, '#2f6f74'), (-0.42, '#e8dcc0')):
			corners = [(-0.55, 0), (0, -0.55), (0.55, 0), (0, 0.55)]
			for k in range(4):
				(ax, ay), (bx, by) = corners[k], corners[(k + 1) % 4]
				panel = [tuple(high + vec(x, y, z + dz)) for x, y, dz in ((ax, ay, -0.24), (bx, by, -0.24), (bx, by, 0.24), (ax, ay, 0.24))]
				made.add(Shape(panel, [(0, 1, 2, 3)], [(0, 0.48, 0), (0.78, 0.48, 0), (0.78, 0, 0), (0, 0, 0)]), Paint('cloth', base=tint, hem='#d9a441', wide=0.78, tall=0.48, **about), node='kite')
			for x, y in corners:
				made.add(tube([tuple(high + vec(x, y, -0.7)), tuple(high + vec(x, y, 0.7))], 0.018, 4), OAK, node='kite') if z > 0 else None
		sticks = []
	for (ax, az), (bx, bz) in sticks:
		made.add(tube([tip(ax, 0.18 * abs(ax) + 0.05, az), tip(0 if ax else ax, 0.05, (az + bz) / 2), tip(bx, 0.18 * abs(bx) + 0.05, bz)], 0.018, 4), OAK, node='kite')
	last, parent = high + (vec(0, 0.1, -0.72) if one else vec(0, 0, -0.66)), 'kite'
	tails = {}
	for k in range(4):
		node = made.node(f'tail {k + 1}', tuple(last), parent)
		way = vec(0.42, 0.05, -0.42 + 0.05 * k)
		a, b = last.copy(), last + way
		strip = cloth(lambda u, v, a=a, b=b: tuple(a + (b - a) * v + vec(0.02, 0.10 * (u - 0.5), 0.10 * (u - 0.5))), 0.14, 0.6, 1, 3)
		made.add(strip, Paint('cloth', base=COLOURS[(k * 2 + 2) % 5], wide=0.14, tall=0.6, **about), node=node)
		tails[node.replace(' ', '__')] = [(t * 0.3, (0, 17 * math.sin(TAU * t / 20 * 2 - k * 0.9), 12 * math.sin(TAU * t / 20 * 3 - k))) for t in range(21)]
		last, parent = b, node
	made.clip(
		'fly',
		string=[(t * 0.3, (3.2 * math.sin(TAU * t / 20), 3.0 * math.sin(TAU * t / 20 * 2 + 0.8), 0)) for t in range(21)],
		kite=[(t * 0.3, (6 * math.sin(TAU * t / 20 * 2), 10 * math.sin(TAU * t / 20 + 1), 9 * math.sin(TAU * t / 20 + 0.4))) for t in range(21)],
		**tails,
	)
	return made


# ------------------------------------------------------------------ stones


def standing_stone(name):
	"""Set up by hands long gone, a mark of the wind cut in the first"""
	kind = int(name[-1])
	made = Thing(name, reach=0.8, picture=512)
	wide, deep, high, lean = ((0.62, 0.42, 4.4, 5), (0.80, 0.50, 3.2, -9), (0.55, 0.45, 2.5, 13))[kind - 1]
	r = made.r
	rows, corners = 8, 8
	points = []
	for row in range(rows + 1):
		t = row / rows
		size = (1.08 - 0.30 * t**1.6) * (1 + 0.10 * math.sin(t * 5 + kind))
		for k in range(corners):
			angle = TAU * (k + 0.5) / corners
			x, y = math.cos(angle), math.sin(angle)
			square = 1 / max(abs(x), abs(y)) ** 0.75
			points.append((x * square * wide * size + 0.14 * math.sin(t * 3 + kind), y * square * deep * size, high * t + (0.32 * x if row == rows else 0) * (1 if kind != 2 else -1.4)))
	faces = [(row * corners + k, row * corners + (k + 1) % corners, (row + 1) * corners + (k + 1) % corners, (row + 1) * corners + k) for row in range(rows) for k in range(corners)]
	points.append((points[-1][0] * 0 + 0.14 * math.sin(3 + kind), 0, high + 0.12))
	faces += [(rows * corners + k, rows * corners + (k + 1) % corners, len(points) - 1) for k in range(corners)]
	body = Shape(points, faces, sharp=38).rough(0.10, 0.75, kind).rough(0.04, 0.22, kind + 3)
	body.lies = body.points.copy()
	paint = STANDING
	if kind == 1:
		paint = Paint('carved', sign='wind', light='#e9c98a', at=2.7, size=0.42, bands=(1.2,), base='#918c80', dark='#55565c', pale='#cbbf9f', over={'lichen': 0.7, 'moss': 0.36})
	made.add(body.turn(0, lean * 0.6, 0).move(0, 0, -0.1), paint)
	for k in range(6):
		angle = TAU * k / 6
		made.add(rock((0.36, 0.3, 0.2), 310 + k + kind * 7, triangles=80).move(math.cos(angle) * (wide + 0.25), math.sin(angle) * (deep + 0.28), 0), STANDING)
	for k in range(8):
		angle = r.uniform(0, TAU)
		tuft(made, r, (math.cos(angle) * (wide + 0.4), math.sin(angle) * (deep + 0.4), 0), 5, 0.75, 0.45, 'straw' if k % 2 else 'heather', lean=0.6)
	return made


def cairn(name):
	made = Thing(name, reach=0.4)
	r = made.r
	z, wide = 0.0, 0.72 if name.endswith('1') else 0.5
	count = 7 if name.endswith('1') else 5
	for k in range(count):
		size = wide * (1 - 0.12 * k) * r.uniform(0.92, 1.05)
		high = size * r.uniform(0.40, 0.52)
		made.add(rock((size, size * 0.86, high), 330 + k + count, cuts=9, triangles=150, flat_foot=False).turn(r.uniform(-5, 5), r.uniform(-5, 5), r.uniform(0, 180)).move(r.uniform(-0.04, 0.04), r.uniform(-0.04, 0.04), z + high * 0.72), STANDING, r.choice((None, '#e9e2d0', '#d8d6da')))
		z += high * 1.35
	for k in range(6):
		angle = TAU * k / 6 + 0.4
		made.add(rock((0.26, 0.22, 0.16), 350 + k, triangles=70).move(math.cos(angle) * wide * 1.25, math.sin(angle) * wide * 1.15, 0), STANDING)
	if name.endswith('1'):
		made.add(tube([(0.05, 0.1, 0.4), (0.12, 0.1, z + 0.75)], [0.035, 0.025], 5), OLD_WOOD)
		for k in range(2):
			ribbon(made, vec(0.11, 0.1, z + 0.68 - 0.1 * k), 0.7, COLOURS[2 - k], k)
	return made


def milestone(name):
	made = Thing(name, dense=1.2, reach=0.35)
	outline = [(-0.30, -0.1), (-0.30, 0.85), (-0.20, 1.10), (0, 1.2), (0.20, 1.10), (0.30, 0.85), (0.30, -0.1)]
	made.add(flat(outline, 0.32, 0.05).rough(0.012, 0.2, 2).turn(-3, 4, 0), STANDING)
	for k in range(3):
		made.add(beam((-0.14 + 0.14 * k, -0.175, 0.62), (-0.14 + 0.14 * k, -0.175, 0.92), 0.035, 0.03, chamfer=0.008).turn(-3, 4, 0), Paint('plain', base='#d9b06a', size=0.05))
	for k in range(5):
		tuft(made, made.r, (math.cos(k * 1.3) * 0.4, math.sin(k * 1.3) * 0.3, 0), 5, 0.45, 0.3, 'straw', lean=0.7)
	return made


# ------------------------------------------------------------------ how the plain's people live


def yurt(name):
	"""Five metres across, of felt on a lattice, its door painted"""
	one = name.endswith('1')
	made = Thing(name, reach=0.9, picture=1024)
	sides, wall, radius = 20, 1.75, 2.45 if one else 2.1
	trim, second = ('#2f6f74', '#d9a441') if one else ('#b5472f', '#e8dcc0')
	around = TAU * radius
	points, lies = [], []
	for k in range(sides + 1):
		angle = TAU * k / sides
		for z, out in ((0, 1.02), (wall * 0.5, 1.035), (wall, 1.0)):
			points.append((math.cos(angle) * radius * out, math.sin(angle) * radius * out, z))
			lies.append((around * k / sides, wall - z, 0))
	made.add(Shape(points, [(3 * k + row, 3 * k + 3 + row, 3 * k + 4 + row, 3 * k + 1 + row) for k in range(sides) for row in range(2)], lies), FELT(wide=around, tall=wall))
	points, lies = [], []
	profile = ((0.50, 3.05), (1.15, 2.72), (1.85, 2.20), (radius + 0.10, wall - 0.02), (radius + 0.14, wall - 0.24))
	for k in range(sides * 2 + 1):
		angle = TAU * k / (sides * 2)
		sag = 0.035 if k % 2 else 0.0
		for row, (out, z) in enumerate(profile):
			points.append((math.cos(angle) * (out - sag), math.sin(angle) * (out - sag), z - sag * 1.6))
			lies.append((around * k / (sides * 2), row * 0.62, 0))
	hood = Shape(points, [(5 * k + 1 + row, 5 * k + 6 + row, 5 * k + 5 + row, 5 * k + row) for k in range(sides * 2) for row in range(4)], lies, sharp=60)
	made.add(hood, FELT(base='#cdb88c', wide=around, tall=2.6, dirt=0.22))
	# (bands of colour round it: their teeth hang over the wall)
	teeth = 40
	points, lies = [], []
	for k in range(teeth * 2 + 1):
		angle = TAU * k / (teeth * 2)
		out = radius + 0.165
		points += [(math.cos(angle) * out, math.sin(angle) * out, wall - 0.18), (math.cos(angle) * out, math.sin(angle) * out, wall - (0.52 if k % 2 else 0.32))]
		lies += [(around * k / (teeth * 2), 0, 0), (around * k / (teeth * 2), 0.3, 0)]
	made.add(Shape(points, [(2 * k + 1, 2 * k + 3, 2 * k + 2, 2 * k) for k in range(teeth * 2)], lies), Paint('cloth', base=trim, wide=around, tall=0.6, torn=0, holes=0, dirt=0.15))
	for z, tint in ((0.62, second), (1.12, trim)):
		made.add(hoop(radius * 1.045, 0.035, (0, 0, z), 4, sides, flat=1.4), Paint('cloth', base=tint, torn=0, holes=0))
	made.add(turned([(0.52, 3.0), (0.60, 3.03), (0.60, 3.15), (0.50, 3.17), (0.47, 3.08)], 16), Paint('wood', base=trim, dark='#1d3438' if one else '#4c1d1a', pale=second, grey=0.1))
	made.add(turned([(0.02, 3.02), (0.50, 3.02)][::-1], 12), Paint('plain', base='#4a3830'))
	for k in range(4):
		angle = math.pi * k / 4
		x, y = math.cos(angle) * 0.52, math.sin(angle) * 0.52
		made.add(tube(curve([(x, y, 3.12), (x * 0.4, y * 0.4, 3.34), (-x * 0.4, -y * 0.4, 3.34), (-x, -y, 3.12)], 2), 0.025, 5), OAK)
	for k in range(10):
		angle = TAU * (k + 0.5) / 10
		if abs(angle - TAU * 0.75) < 0.4:
			continue
		x, y = math.cos(angle), math.sin(angle)
		made.add(rope((x * 0.6, y * 0.6, 3.04), (x * (radius + 0.15), y * (radius + 0.15), wall - 0.1), -0.06, 0.022, 4, 4), ROPE)
		made.add(tube([(x * (radius + 0.17), y * (radius + 0.17), wall - 0.15), (x * (radius + 0.5), y * (radius + 0.5), 0.05)], 0.02, 4), ROPE)
		made.add(tube([(x * (radius + 0.45), y * (radius + 0.45), -0.05), (x * (radius + 0.56), y * (radius + 0.56), 0.25)], 0.035, 5), OAK)
	# (the door)
	front = -radius - 0.06
	for x in (-0.24, 0.24):
		made.add(beam((x, front, 0.12), (x, front, 1.62), 0.46, 0.08, chamfer=0.01), Paint('wood', base=trim, dark='#1f3a3f' if one else '#551f1b', pale=second, grey=0.12))
		made.add(flat([(0, -0.2), (0.12, 0), (0, 0.2), (-0.12, 0)], 0.03, 0.006).move(x, front - 0.05, 0.95), Paint('plain', base=second, size=0.06))
	for x in (-0.55, 0.55):
		made.add(beam((x, front - 0.02, 0), (x, front - 0.02, 1.75), 0.14, 0.16, chamfer=0.02), OAK)
	made.add(beam((-0.75, front - 0.04, 1.75), (0.75, front - 0.04, 1.75), 0.2, 0.2, chamfer=0.03), OAK)
	made.add(hewn(1.2, 0.55, 0.12, 0.03).move(0, front - 0.25, 0), OAK)
	for side in (-1, 1):
		horn = tube(curve([(side * 0.05, front - 0.1, 1.9), (side * 0.32, front - 0.12, 2.0), (side * 0.55, front - 0.12, 2.25), (side * 0.48, front - 0.12, 2.5)], 3), [0.055, 0.05, 0.035, 0.005], 6)
		made.add(horn, HORN)
	if one:
		set_down(made, hide_on(0.9, 1.1), (2.1, -2.2, 0), (0, 0, -28))
	return made


def hide_on(wide, high, painted='#b5472f'):
	"""A hide laced in a frame of poles: shapes with their paints"""
	parts = []
	for x in (-1, 1):
		parts.append((tube([(x * wide / 2 * 1.12, 0.1, 0), (x * wide / 2, 0, high + 0.25)], [0.045, 0.035], 6), OLD_WOOD))
	for z in (0.22, high + 0.12):
		parts.append((tube([(-wide / 2 * 1.3, 0.04, z), (wide / 2 * 1.3, 0.04, z)], 0.032, 6), OLD_WOOD))
	outline = [(-0.36, 0.0), (-0.46, 0.10), (-0.36, 0.28), (-0.38, 0.62), (-0.48, 0.84), (-0.36, 0.95), (-0.14, 0.88), (0, 1.0), (0.14, 0.88), (0.36, 0.95), (0.48, 0.84), (0.38, 0.62), (0.36, 0.28), (0.46, 0.10), (0.36, 0.0), (0.14, 0.08), (-0.14, 0.08)]
	skin = flat([(x * wide * 0.95, 0.28 + z * (high - 0.24)) for x, z in outline], 0.018)
	skin.lies = skin.points.copy()
	parts.append((skin.move(0, 0.02, 0), Paint('hide', base='#b98a5c', dark='#6b4630', pale='#e6c99c')))
	for x, z in outline[::2]:
		at = (x * wide * 0.95, 0.02, 0.28 + z * (high - 0.24))
		out = (max(-wide / 2, min(wide / 2, at[0] * 1.3)), 0.04, high + 0.12 if z > 0.75 else 0.22 if z < 0.2 else at[2] + 0.05)
		parts.append((tube([at, out], 0.008, 3), ROPE))
	# (what is painted on it: a sun over running deer)
	for radius in (0.10, 0.17):
		parts.append((hoop(radius * wide, 0.012, (0, 0.005, high * 0.70), 4, 14, flat=0.6, tilt=(90, 0, 0)), Paint('plain', base=painted, size=0.05)))
	for k in range(3):
		x = (k - 1) * 0.24 * wide
		deer = [(-0.10, 0.05), (-0.06, 0.09), (0.05, 0.09), (0.09, 0.16), (0.13, 0.13), (0.08, 0.05), (0.09, -0.04), (0.05, 0.03), (-0.05, 0.03), (-0.11, -0.04)]
		parts.append((flat([(x + a * wide, high * 0.44 + b * wide) for a, b in deer], 0.008).move(0, 0.004, 0), Paint('plain', base='#4b2f26', size=0.05)))
	return parts


def hide_frame(name):
	made = Thing(name, dense=1.2, reach=0.3)
	set_down(made, hide_on(1.7, 1.9))
	for k in range(3):
		ribbon(made, vec(-0.9 + 0.9 * k, 0.04, 2.0), 0.5, COLOURS[k], k)
	return made


def cart_wheel(name):
	made = Thing(name, reach=0.3)
	set_down(made, wheel(0.68, 10, OLD_WOOD, missing=(3,)), (0, 0, 0.58), (-17, 4, 0))
	for k in range(6):
		tuft(made, made.r, (-0.6 + 0.24 * k, -0.12 + 0.22 * (k % 2), 0), 5, 0.6, 0.4, 'straw', lean=0.5)
	return made


def fence_run(made, x0, x1, posts, r):
	"""Rails tied to crooked posts, along x; they end where the next piece begins"""
	for x in posts:
		made.add(tube([(x, 0, -0.1), (x + r.uniform(-0.05, 0.05), r.uniform(-0.04, 0.04), 0.7), (x + r.uniform(-0.08, 0.08), 0, 1.35 + r.uniform(-0.1, 0.12))], [0.075, 0.07, 0.055], 7), OLD_WOOD)
	for z in (0.45, 0.82, 1.15):
		middle = (x0 + x1) / 2
		made.add(tube([(x0, -0.07, z), (middle, -0.07 + r.uniform(-0.03, 0.03), z + r.uniform(-0.05, 0.05)), (x1, -0.07, z)], 0.042, 6), OLD_WOOD)
		for x in posts:
			made.add(hoop(0.10, 0.015, (x, -0.03, z), 4, 8, tilt=(r.uniform(-25, 25), 0, 0)), ROPE)


def fence(name):
	"""3 along x: its posts stand half a metre and more from its ends, so pieces join without one post in another"""
	made = Thing(name, reach=0.35)
	fence_run(made, -1.5, 1.5, (-0.75, 0.75), made.r)
	for k in range(7):
		tuft(made, made.r, (-1.4 + 0.45 * k, 0.1 * (-1) ** k, 0), 5, 0.6, 0.4, 'straw' if k % 3 else 'yarrow', lean=0.5)
	return made


def fence_gate(name):
	"""3 along x, its wing 1.8 wide. Clip `open`"""
	made = Thing(name, reach=0.35)
	made.node('gate', (-0.95, 0, 0))
	for x in (-1.05, 1.05):
		made.add(tube([(x, 0, -0.1), (x, 0, 1.7)], [0.10, 0.08], 8), OLD_WOOD)
		horn = tube(curve([(x, 0, 1.68), (x * 1.22, 0, 1.82), (x * 1.3, 0, 2.12)], 3), [0.05, 0.04, 0.005], 6)
		made.add(horn, HORN)
	for side in (-1, 1):
		for z in (0.45, 0.82, 1.15):
			made.add(tube([(side * 1.05, -0.07, z), (side * 1.5, -0.07, z)], 0.042, 6), OLD_WOOD)
	for z in (0.35, 0.72, 1.12):
		made.add(beam((-0.93, 0, z), (0.92, 0, z), 0.05, 0.12, chamfer=0.01), OLD_WOOD, node='gate')
	for x in (-0.86, 0.86):
		made.add(beam((x, -0.045, 0.24), (x, -0.045, 1.25), 0.12, 0.05, chamfer=0.01), OLD_WOOD, node='gate')
	made.add(beam((-0.86, 0.05, 0.32), (0.86, 0.05, 1.14), 0.05, 0.11, chamfer=0.01), OLD_WOOD, node='gate')
	for z in (0.4, 1.08):
		made.add(hoop(0.1, 0.02, (-1.02, 0, z), 4, 8), ROPE)
	made.clip('open', gate=[(0, (0, 0, 0)), (1, (0, 0, 85))])
	return made


def hay(name):
	one = name.endswith('1')
	made = Thing(name, reach=0.4)
	straw = Paint('thatch', base='#cda24a', dark='#7d5a26', pale='#f2dc8e')
	r = made.r
	if one:
		body = turned([(1.15, 0), (1.25, 0.4), (1.05, 1.0), (0.7, 1.6), (0.28, 2.1), (0.06, 2.35)], 14, seam=True).rough(0.12, 0.5, 2)
		body.lies = body.lies[:, [0, 1, 2]]
		made.add(body, straw)
		made.add(tube([(0, 0, 2.1), (0.05, 0, 2.85)], [0.045, 0.035], 6), OLD_WOOD)
		for k in range(30):
			angle, z = r.uniform(0, TAU), r.uniform(0.0, 1.7)
			out = 1.22 - z * 0.38
			tuft(made, r, (math.cos(angle) * out, math.sin(angle) * out, z), 3, 0.42, 0.35, 'straw', lean=1.4, droop=1.4)
	else:
		for k, (x, y, z, turn) in enumerate(((0, 0, 0.42, 12), (0.95, 0.2, 0.42, -20), (0.45, 0.05, 1.18, 4))):
			roll = tube([(x, y - 0.42, z), (x, y + 0.42, z)], 0.45, 14)
			middle = vec(x, y, z)
			made.add(Shape((roll.move(*-middle).turn(0, 0, turn).points + middle), roll.faces, roll.lies, roll.ends), straw)
			for away in (-0.2, 0.2):
				made.add(hoop(0.455, 0.018, (0, away, 0), 4, 16, tilt=(90, 0, 0)).turn(0, 0, turn).move(*middle), ROPE)
	for k in range(10):
		angle = r.uniform(0, TAU)
		tuft(made, r, (math.cos(angle) * 1.25, math.sin(angle) * 1.1, 0), 4, 0.4, 0.4, 'straw', lean=1.8, droop=0.6)
	return made


def antler(size=1.0):
	"""One antler with its tines, its root at the origin, upwards"""
	stem = curve([(0, 0, 0), (0.12, 0, 0.35), (0.10, -0.04, 0.75), (-0.10, -0.06, 1.12)], 3)
	parts = [tube(stem, [0.055, 0.045, 0.036, 0.006], 6)]
	for at, x, z in ((0.22, 0.32, 0.30), (0.48, 0.36, 0.26), (0.72, 0.24, 0.30)):
		start = vec(*stem[round(at * (len(stem) - 1))])
		parts.append(tube(curve([start, start + vec(x * 0.7, -0.03, 0.05), start + vec(x, -0.04, z)], 2), [0.036, 0.028, 0.005], 5))
	return [(shape.scale(size), HORN) for shape in parts]


def antlers(name):
	made = Thing(name, reach=0.3)
	r = made.r
	for k in range(11):
		angle, far = k * 2.4, 0.11 * math.sqrt(k)
		set_down(made, antler(r.uniform(0.6, 0.95)), (math.cos(angle) * far, math.sin(angle) * far, 0.05 + 0.05 * k), (r.uniform(35, 80), r.uniform(-25, 25), math.degrees(angle) + 90))
	for k in range(5):
		made.add(rock((0.26, 0.22, 0.17), 360 + k, triangles=70).move(math.cos(k * 1.26) * 0.55, math.sin(k * 1.26) * 0.55, 0), STONE)
	return made


def nest_pole(name):
	"""A cart's wheel on a pole, for the birds that bring luck"""
	made = Thing(name, reach=0.4)
	r = made.r
	made.add(tube([(0, 0, -0.1), (0.06, 0, 2.3), (0, 0, 4.6)], [0.13, 0.11, 0.09], 8), OLD_WOOD)
	set_down(made, wheel(0.62, 8, OLD_WOOD), (0, 0, 4.62), (90, 0, 0))
	twigs = Paint('wood', base='#8a735a', dark='#4b3a2e', pale='#c4aa84', grey=0.5)
	made.add(turned([(0.38, 4.68), (0.62, 4.82), (0.66, 5.02), (0.54, 5.06), (0.42, 4.92), (0.05, 4.86)], 14, seam=True).rough(0.05, 0.2, 1), Paint('thatch', base='#94794f', dark='#4f3d2b', pale='#cbb27c'))
	for k in range(26):
		angle, z = r.uniform(0, TAU), r.uniform(4.72, 5.05)
		way = angle + math.pi / 2 + r.uniform(-0.5, 0.5)
		x, y = math.cos(angle) * 0.6, math.sin(angle) * 0.6
		long = r.uniform(0.25, 0.42)
		made.add(tube([(x - math.cos(way) * long, y - math.sin(way) * long, z - r.uniform(0, 0.08)), (x + math.cos(way) * long, y + math.sin(way) * long, z + r.uniform(0, 0.1))], [0.02, 0.012], 4), twigs)
	for k in range(3):
		made.add(ball((0.075, 0.075, 0.1), 2).move(0.12 * math.cos(k * 2.1), 0.12 * math.sin(k * 2.1), 4.98), Paint('plain', base='#cfe0d8', size=0.03))
	for k in range(3):
		ribbon(made, vec(0.5 * math.cos(k * 2.1), 0.5 * math.sin(k * 2.1), 4.58), 0.9, COLOURS[k], k)
	return made


# ------------------------------------------------------------------ what grows


def flat_tree(name):
	"""The plain's tree: a forked trunk, flat clouds of leaves in layers"""
	kind = int(name[-1])
	high = (5.4, 6.3, 4.2)[kind - 1]
	made = Thing(name, reach=0.8, sway={'leaves': (0.22, high * 0.4, high)})
	r = random.Random(f'flat tree {kind}')
	bark = Paint('bark', base='#8a6c50', dark='#40302a', pale='#c0a07a', size=0.12)
	fork = high * 0.30
	parts = [tube(curve([(0, 0, -0.1), (0.08, 0.05, fork * 0.5), (0.0, 0, fork)], 3), [high * 0.062, high * 0.045, high * 0.042], 9, ridges=0.08)]
	for k in range(5):
		angle = TAU * k / 5
		parts.append(tube(curve([(0, 0, 0.4), (math.cos(angle) * 0.28, math.sin(angle) * 0.28, 0.08), (math.cos(angle) * 0.7, math.sin(angle) * 0.7, -0.1)], 3), [high * 0.03, 0.08, 0.03], 6))
	tops = []
	count = (5, 6, 4)[kind - 1]
	for k in range(count):
		angle = TAU * k / count + r.uniform(-0.3, 0.3)
		far = high * r.uniform(0.26, 0.40)
		top = vec(math.cos(angle) * far, math.sin(angle) * far, high * r.uniform(0.80, 0.88))
		knee = vec(math.cos(angle) * far * 0.38, math.sin(angle) * far * 0.38, high * 0.56)
		parts.append(tube(curve([(0, 0, fork * 0.92), knee, top], 4), [high * 0.032, high * 0.02, high * 0.008], 6))
		tops.append((top, high * r.uniform(0.30, 0.37)))
		for side in (-1, 1):
			twig = top + vec(-math.sin(angle) * side, math.cos(angle) * side, 0) * high * 0.13 + vec(0, 0, 0.05)
			parts.append(tube([tuple((knee + top) / 2), tuple(twig)], [high * 0.012, high * 0.005], 5))
	tops.append((vec(0, 0, high * 0.94), high * 0.36))
	made.add(melded(parts, 0.05, 1100, smooth=2), bark)
	for at, wide in tops:
		pad(made, r, at, wide, wide * 0.22, 'flat', 'flat_shade', count=17, size=wide * 1.0)
	return made


DRIFTS = {'1': ('poppy', 'poppy', 'sedge'), '2': ('bell', 'bell', 'fern'), '3': ('yarrow', 'poppy', 'yarrow'), '4': ('heather', 'heather', 'yarrow')}


def flowers(name):
	"""A drift two metres long"""
	made = Thing(name, sway={'leaves': (0.35, 0.05, 0.8)})
	r = made.r
	for k in range(26):
		along = (k / 25 - 0.5) * 2.1
		tile = DRIFTS[name[-1]][k % 3]
		spot = (along + r.uniform(-0.1, 0.1), 0.38 * math.sin(along * 1.8) + r.uniform(-0.45, 0.45), -0.02)
		tuft(made, r, spot, 4, r.uniform(0.5, 0.75), 0.6, tile, lean=0.45, droop=0.25, steps=2)
	return made


def thorn_bush(name):
	one = name.endswith('1')
	made = Thing(name, reach=0.4, sway={'leaves': (0.10, 0.2, 1.6)})
	r = made.r
	stems, ends = [], []
	for k in range(7 if one else 5):
		angle = TAU * k / (7 if one else 5)
		limb(r, (math.cos(angle) * 0.1, math.sin(angle) * 0.1, -0.05), (math.cos(angle) * 0.8, math.sin(angle) * 0.8, 0.9), 0.75 if one else 0.55, 0.05, 1, stems, ends, 0.5)
	thorns = []
	for stem in stems:
		for index in range(6, len(stem.points) - 4, 7):
			at = stem.points[index]
			out = unit(vec(r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-0.2, 1)))
			thorns.append(tube([tuple(at), tuple(at + out * 0.13)], [0.014, 0.001], 3))
	made.add(stems, Paint('bark', base='#6d5147', dark='#33262a', pale='#a58673', size=0.05))
	made.add(thorns, Paint('plain', base='#d3b48c', size=0.05))
	for end in ends:
		tuft(made, r, tuple(end - vec(0, 0, 0.18)), 4, 0.5, 0.42, 'thorn', lean=0.9, droop=0.6)
	return made


THINGS = {
	'dead_giant': dead_giant, 'standing_stone_1': standing_stone, 'standing_stone_2': standing_stone, 'standing_stone_3': standing_stone,
	'kite_1': kite, 'kite_2': kite, 'yurt_1': yurt, 'yurt_2': yurt, 'prayer_flags': prayer_flags, 'fence': fence, 'fence_gate': fence_gate,
	'flat_tree_1': flat_tree, 'flat_tree_2': flat_tree, 'flat_tree_3': flat_tree, 'hay_1': hay, 'hay_2': hay, 'hide_frame': hide_frame,
	'cairn_1': cairn, 'cairn_2': cairn, 'nest_pole': nest_pole, 'wind_chimes': wind_chimes, 'cart_wheel': cart_wheel, 'antlers': antlers,
	'milestone': milestone, 'flowers_1': flowers, 'flowers_2': flowers, 'flowers_3': flowers, 'flowers_4': flowers,
	'thorn_bush_1': thorn_bush, 'thorn_bush_2': thorn_bush,
}
