"""War and the Meeting: the four peoples' banners, tents and seats, what a fight leaves, bridges, ruins, and the ring of the Meetstone"""
import math
import random

from kit import Thing
from paints import Paint
from parts import (
	BLACK_IRON, BRASS, CHARRED, DARK_OAK, IRON, OAK, OLD_WOOD, ROPE, STEEL, chain, foundation, lantern, set_down,
)
from plants import tuft
from ruin_stuffs import TURF, Bleak, heap, weeds
from shapes import TAU, Shape, ball, beam, cloth, curve, flat, hewn, hoop, joined, melded, rock, rope, tube, turned, vec

BONE = Paint('bone')
STONE = Paint('stone', base='#8b8a82', dark='#4f525c', pale='#c3bba6', size=0.8, over={'moss': 0.35, 'lichen': 0.4})
PALE_STONE = Paint('stone', base='#a29c8c', dark='#5d5d62', pale='#d8cdb2', size=0.7, cracks=0.7, over={'moss': 0.3, 'lichen': 0.35})
WALL = Paint('masonry', base='#9a9484', dark='#5b5b60', pale='#cfc4a8', wide=0.72, high=0.36, gap=0.024, over={'moss': 0.42, 'lichen': 0.35})
GOLD = Paint('brass', base='#d9a23c', dark='#8a5424', pale='#ffe9a0', green=0.05)

# each people's colours: its cloth, the stripe or hem on it, its sign
PEOPLES = {
	'salt': dict(base='#2c7f9a', hem='#f0d9a0', sign_colour='#fff0cf'),
	'kiln': dict(base='#a63a26', hem='#f0a83c', sign_colour='#ffc65a'),
	'wind': dict(base='#d9a441', hem='#2f6f74', sign_colour='#2d4a5c'),
	'moth': dict(base='#5b3f92', hem='#c9b4ea', sign_colour='#eedcff'),
}


def people(name):
	return name.split('_')[1]


def flag(base, wide, tall, torn=0.25, holes=0.1, dirt=0.35, **more):
	return Paint('cloth', base=base, wide=wide, tall=tall, torn=torn, holes=holes, dirt=dirt, **more)


def hung(x0, x1, y, top, tall, belly=0.16, folds=3.0, lean=0.0, across=8, down=9):
	"""A cloth hanging from a bar, falling in folds that open to its foot"""

	def place(u, v):
		wave = math.sin(u * TAU * folds * 0.5 + 0.6) * (0.03 + 0.10 * v)
		narrow = 1 - 0.10 * math.sin(math.pi * v * 0.9)
		return (x0 + (x1 - x0) * (0.5 + (u - 0.5) * narrow) + lean * v, y - belly * math.sin(math.pi * v) * 0.7 + wave, top - tall * v)

	return cloth(place, abs(x1 - x0), tall, across, down)


# ------------------------------------------------------------------ banners


def finial(thing, kind, at, size=1.0):
	"""What tops a people's pole"""
	put = lambda shape, paint, tint=None: thing.add(shape.scale(size).move(*at), paint, tint)
	if kind == 'salt':
		put(ball((0.13, 0.13, 0.12), 2).move(0, 0, 0.1), Paint('shell', base='#f3e6ec', dark='#b9a7cf', pale='#ffffff', bands=2, wear=0.2))
		for k in range(5):
			angle = math.radians(-60 + 30 * k)
			put(tube(curve([(math.sin(angle) * 0.1, 0, 0.12), (math.sin(angle) * 0.26, 0, 0.12 + math.cos(angle) * 0.2), (math.sin(angle) * 0.34, 0, 0.12 + math.cos(angle) * 0.42)], 2), [0.045, 0.035, 0.006], 5), GOLD)
	elif kind == 'kiln':
		put(hewn(0.26, 0.26, 0.2, 0.03), Paint('brick', wide=0.13, high=0.06))
		put(tube([(0, 0, 0.18), (0, 0, 0.42)], [0.10, 0.07], 8, caps=(True, False)), BLACK_IRON)
		put(ball((0.06, 0.06, 0.10), 2).move(0, 0, 0.45), Paint('lamp', light='#ffb03a', edge='#d2481a'))
	elif kind == 'wind':
		put(ball((0.07, 0.07, 0.08), 1).move(0, 0, 0.05), BONE)
		for side in (-1, 1):
			put(tube(curve([(0, 0, 0.05), (side * 0.22, 0, 0.12), (side * 0.36, 0, 0.36), (side * 0.27, 0, 0.6)], 3), [0.05, 0.045, 0.03, 0.005], 6), BONE)
		for k in range(3):
			feather = flat([(0, 0), (0.05, 0.16), (0.045, 0.36), (0, 0.46), (-0.045, 0.34), (-0.04, 0.14)], 0.012).turn(0, -26 + 26 * k, 0)
			put(feather.move(0, 0, 0.1), Paint('fur', base='#efe3cd', dark='#8f7a5e', pale='#fffaf0', long=0.03), ('#ffffff', '#f0b060', '#ffffff')[k])
	else:
		for side in (-1, 1):
			wing = [(0, 0.02), (side * 0.18, 0.40), (side * 0.40, 0.46), (side * 0.36, 0.22), (side * 0.22, 0.10), (side * 0.26, -0.12), (side * 0.10, -0.14)]
			put(flat(wing, 0.025, 0.006).turn(0, 0, side * 14), Paint('plain', base='#c9a8e8', size=0.08))
		put(tube([(0, 0, -0.1), (0, 0, 0.1), (0, 0, 0.3)], [0.035, 0.06, 0.03], 6), DARK_OAK)
		put(turned([(0.0, 0.40), (0.09, 0.50), (0.0, 0.62)], 8), Paint('lamp', light='#ffd0f0', edge='#9a5ac8'))


def banner(name):
	"""Four metres and more, its foot in stones"""
	kind = people(name)
	made = Thing(name, dense=1.3, reach=0.35, sway={'cloth': (0.35, 3.5, 0.9)})
	pole = OAK if kind in ('salt', 'wind') else BLACK_IRON if kind == 'kiln' else DARK_OAK
	made.add(tube([(0, 0.06, 0), (0.01, 0.06, 2.1), (0, 0.06, 4.05)], [0.075, 0.065, 0.05], 8), pole)
	made.add(tube([(-0.78, 0.02, 3.62), (0.78, 0.02, 3.62)], 0.04, 7), pole)
	for x in (-0.80, 0.80):
		made.add(ball(0.07, 1).move(x, 0.02, 3.62), GOLD)
	for side in (-1, 1):
		made.add(rope((side * 0.7, 0.02, 3.62), (0, 0.06, 3.98), 0.02, 0.018, 3, 4), ROPE)
	paint = flag(wide=1.4, tall=2.7, torn=0.16, holes=0.0, sign=kind, **PEOPLES[kind])
	made.add(hung(-0.7, 0.7, -0.04, 3.6, 2.7), paint, fine=1.5)
	for k in range(4):
		x = -0.6 + 0.4 * k
		made.add(hoop(0.06, 0.016, (x, 0.01, 3.62), 4, 8, tilt=(0, 90, 0)), ROPE)
	finial(made, kind, (0, 0.06, 4.02))
	for k in range(5):
		angle = TAU * k / 5
		made.add(rock((0.24, 0.2, 0.17), k + 3, triangles=70).move(math.cos(angle) * 0.22, 0.06 + math.sin(angle) * 0.2, 0), STONE)
	return made


def standard_torn(name):
	"""Left leaning on the field"""
	one = name.endswith('1')
	made = Thing(name, reach=0.4, sway={'cloth': (0.3, 2.6, 0.4)})
	kind = 'kiln' if one else 'salt'
	parts = Thing(name)
	parts.add(tube([(0, 0, -0.2), (0, 0, 1.7), (0.02, 0, 3.0)], [0.06, 0.055, 0.045], 7, jag=0.0 if one else 0.3), OAK)
	about = dict(PEOPLES[kind], sign=kind)
	if one:
		place = lambda u, v: (0.04 + 1.7 * u, 0.12 * math.sin(u * 7 + v * 2) * (0.2 + u), 2.85 - 1.05 * v - 0.55 * u * u)
		parts.add(cloth(place, 1.7, 1.05, 10, 6), flag(wide=1.7, tall=1.05, torn=0.5, holes=0.7, dirt=0.7, **about))
		parts.add(flat([(0, 0.42), (0.09, 0.12), (0.05, 0), (-0.05, 0), (-0.09, 0.12)], 0.03, 0.01).move(0.02, 0, 3.0), STEEL)
	else:
		parts.add(tube([(-0.55, 0, 2.7), (0.6, 0, 2.62)], 0.035, 6), OAK)
		parts.add(hung(-0.5, 0.55, -0.05, 2.68, 1.7), flag(wide=1.05, tall=1.7, torn=0.75, holes=0.8, dirt=0.8, **about))
	for part in parts.parts:
		made.add(part['shape'].turn(10, 15 if one else -17, 0), part['paint'])
	for k in range(3):
		made.add(rock((0.2, 0.17, 0.12), 13 + k, triangles=60).move(0.15 * math.cos(k * 2.1), 0.15 * math.sin(k * 2.1), 0), STONE)
	return made


# ------------------------------------------------------------------ a camp


def tent(name):
	made = Thing(name, reach=0.8)
	one = name.endswith('1')
	if one:
		# (a ridge tent, open in front)
		stripe = '#c96a3e'
		for side in (-1, 1):

			def slope(u, v, side=side):
				sag = 0.16 * math.sin(math.pi * v) * (0.6 + 0.4 * math.sin(math.pi * u * 2) ** 2)
				return (side * (0.03 + 1.45 * v) - side * sag * 0.7, -1.9 + 3.8 * u, 2.45 - 2.4 * v - sag - 0.12 * math.sin(math.pi * u))

			made.add(cloth(slope, 3.8, 2.8, 8, 6), flag('#d9c9a4', 3.8, 2.8, torn=0.03, holes=0.0, dirt=0.6, stripe=stripe, stripe_wide=1.27))
		back = Shape([(-1.42, 1.86, 0.02), (1.42, 1.86, 0.02), (0, 1.86, 2.36)], [(0, 1, 2)], [(0, 2.4, 0), (2.8, 2.4, 0), (1.4, 0, 0)])
		made.add(back, flag('#cbb98f', 2.8, 2.4, torn=0, holes=0, dirt=0.7))
		for side in (-1, 1):

			def flap(u, v, side=side):
				open_ = 0.35 + 0.25 * v
				return (side * (0.04 + 1.42 * v * (1 - u * open_)), -1.88 - 0.38 * math.sin(math.pi * u * 0.9) * v - 0.05 * u, 2.4 - 2.35 * v)

			made.add(cloth(flap, 1.0, 2.6, 4, 6), flag('#e2d3ae', 1.0, 2.6, torn=0.03, holes=0, dirt=0.6))
		for y in (-1.95, 1.92):
			made.add(tube([(0, y, 0), (0, y, 2.62)], [0.06, 0.05], 7), OAK)
		made.add(tube([(0, -2.1, 2.46), (0, 2.1, 2.46)], 0.045, 6), OAK)
		for side in (-1, 1):
			for y in (-1.7, 0, 1.7):
				made.add(rope((side * 1.42, y, 0.25), (side * 2.0, y * 1.05, 0.04), 0.0, 0.018, 1, 4), ROPE)
				made.add(tube([(side * 1.96, y * 1.05, -0.05), (side * 2.06, y * 1.06, 0.24)], [0.035, 0.03], 5), OAK)
		made.add(beam((-0.75, -0.6, 0.08), (-0.75, 1.3, 0.08), 0.8, 0.14, chamfer=0.05), Paint('hide', base='#9a7a5a'))
	else:
		# (a round one, its wall and its hood)
		sides = 12
		points, lies = [], []
		for k in range(sides + 1):
			angle = TAU * k / sides
			for z, r in ((0, 1.55), (1.45, 1.42)):
				points.append((math.cos(angle) * r, math.sin(angle) * r, z))
				lies.append((angle * 1.5, 1.45 - z, 0))
		wall = Shape(points, [(2 * k, 2 * k + 2, 2 * k + 3, 2 * k + 1) for k in range(sides)], lies)
		made.add(wall, flag('#c9b78c', 9.42, 1.45, torn=0.05, holes=0, dirt=0.6, stripe='#7a5a86', stripe_wide=1.57))
		points, lies = [], []
		for k in range(sides * 2 + 1):
			angle = TAU * k / (sides * 2)
			dip = 0.03 if k % 2 else 0.0
			for row, (r, z) in enumerate(((0.03, 2.95), (0.75, 2.12), (1.62, 1.42), (1.66, 1.18))):
				scallop = 0.10 if row == 3 and k % 2 else 0.0
				points.append((math.cos(angle) * (r - dip), math.sin(angle) * (r - dip), z - dip * 2 + scallop))
				lies.append((angle * 1.5, (0, 1.1, 2.2, 2.45)[row], 0))
		hood = Shape(points, [(4 * k + row, 4 * k + 4 + row, 4 * k + 5 + row, 4 * k + 1 + row) for k in range(sides * 2) for row in range(3)], lies, sharp=60)
		made.add(hood, flag('#7a5a86', 9.42, 2.45, torn=0.03, holes=0, dirt=0.35, hem='#e2c06a', stripe='#a585ae', stripe_wide=1.57))
		made.add(tube([(0, 0, 0), (0, 0, 3.3)], 0.05, 7), OAK)
		made.add(cloth(lambda u, v: (0.75 * u, 0.04 * math.sin(u * 7), 3.28 - 0.16 * u - 0.32 * v * (1 - u)), 0.75, 0.32, 5, 2), flag('#e2c06a', 0.75, 0.32, torn=0.1, holes=0, dirt=0.1))
		for side in (-1, 1):
			made.add(cloth(lambda u, v, side=side: (side * (0.12 + 0.42 * u + 0.12 * v * u), -1.62 - 0.05 * math.sin(u * 8) - 0.10 * u, 1.42 - 1.4 * v), 0.5, 1.4, 4, 4), flag('#e6d8b4', 0.5, 1.4, torn=0.03, holes=0, dirt=0.6))
		made.add(flat([(-0.42, 0), (-0.36, 1.2), (0, 1.38), (0.36, 1.2), (0.42, 0)], 0.02).move(0, -1.545, 0.0), Paint('plain', base='#3c3036', size=0.4))
		for k in range(8):
			angle = TAU * (k + 0.5) / 8
			made.add(rope((math.cos(angle) * 1.6, math.sin(angle) * 1.6, 1.25), (math.cos(angle) * 2.25, math.sin(angle) * 2.25, 0.05), 0.0, 0.016, 1, 4), ROPE)
			made.add(tube([(math.cos(angle) * 2.2, math.sin(angle) * 2.2, -0.05), (math.cos(angle) * 2.3, math.sin(angle) * 2.3, 0.24)], 0.03, 5), OAK)
	return made


def campfire(name):
	made = Thing(name, reach=0.4)
	r = made.r
	made.add(ball((0.42, 0.42, 0.10), 2, 0.4, 2), Paint('ember'))
	for k in range(9):
		angle = TAU * k / 9
		made.add(rock((0.17, 0.14, 0.12), 20 + k, triangles=70).move(math.cos(angle) * 0.56, math.sin(angle) * 0.56, 0), STONE(over={'soot': 0.6, 'soot at': 0.2, 'moss': 0.1}))
	for k in range(6):
		angle = TAU * k / 6 + 0.3
		made.add(tube([(math.cos(angle) * 0.50, math.sin(angle) * 0.50, 0.06), (math.cos(angle + 0.2) * 0.05, math.sin(angle + 0.2) * 0.05, 0.42 + 0.04 * (k % 2))], [0.065, 0.05], 6), CHARRED(burnt=0.7))
	for k, turn in enumerate((20, 145, 262)):
		x, y = math.cos(math.radians(turn)) * 1.45, math.sin(math.radians(turn)) * 1.45
		made.add(tube([(-0.55, 0, 0.17), (0.55, 0, 0.17)], [0.17, 0.16], 8).turn(0, 0, turn + 90).move(x, y, 0), Paint('bark'))
	return made


def cook_pot(name):
	made = Thing(name, reach=0.35)
	for k in range(3):
		angle = TAU * k / 3 + 0.4
		made.add(tube([(math.cos(angle) * 0.85, math.sin(angle) * 0.85, 0), (-math.cos(angle) * 0.07, -math.sin(angle) * 0.07, 1.85)], [0.05, 0.04], 6), OAK)
	made.add(hoop(0.10, 0.025, (0, 0, 1.68), 5, 10), ROPE)
	made.add(chain((0, 0, 1.68), (0, 0, 1.02), 0, 0.10, 0.014), BLACK_IRON)
	made.add(turned([(0.05, 0.36), (0.26, 0.40), (0.37, 0.56), (0.36, 0.72), (0.30, 0.80), (0.35, 0.84), (0.31, 0.85), (0.27, 0.78), (0.03, 0.76)], 14), BLACK_IRON(over={'soot': 0.4, 'soot at': 0.4}))
	made.add(turned([(0.0, 0.775), (0.28, 0.77)][::-1], 12), Paint('plain', base='#b5793a', size=0.12, relief=0.03))
	made.add(tube(curve([(-0.33, 0, 0.8), (-0.2, 0, 0.98), (0, 0, 1.05), (0.2, 0, 0.98), (0.33, 0, 0.8)], 2), 0.016, 5), BLACK_IRON)
	made.add(tube([(0.1, 0.05, 0.75), (0.42, 0.2, 1.12)], 0.02, 5), OAK)
	made.add(ball((0.34, 0.34, 0.09), 2, 0.4, 2), Paint('ember'))
	for k in range(7):
		angle = TAU * k / 7
		made.add(rock((0.14, 0.12, 0.11), 30 + k, triangles=60).move(math.cos(angle) * 0.46, math.sin(angle) * 0.46, 0), STONE(over={'soot': 0.6, 'soot at': 0.2, 'moss': 0.0}))
	for k in range(4):
		angle = TAU * k / 4
		made.add(tube([(math.cos(angle) * 0.4, math.sin(angle) * 0.4, 0.06), (0, 0, 0.24)], 0.05, 6), CHARRED(burnt=0.7))
	return made


# ------------------------------------------------------------------ what a fight leaves


def sword(long=1.15, wide=0.10, grip=IRON):
	"""Point down, its point at the origin: shapes with their paints"""
	blade = flat([(0, 0), (wide / 2, 0.14), (wide / 2 * 1.05, long), (-wide / 2 * 1.05, long), (-wide / 2, 0.14)], 0.028, 0.01)
	return [
		(blade, STEEL),
		(beam((-0.17, 0, long + 0.02), (0.17, 0, long + 0.02), 0.055, 0.05, chamfer=0.012), BRASS),
		(tube([(0, 0, long + 0.04), (0, 0, long + 0.24)], [0.024, 0.021], 6), Paint('hide', base='#6b3f2c')),
		(ball(0.04, 1).move(0, 0, long + 0.27), BRASS),
	]


def spear(long=2.4):
	head = flat([(0, 0), (0.055, 0.12), (0.04, 0.32), (-0.04, 0.32), (-0.055, 0.12)], 0.025, 0.008)
	return [(head, STEEL), (tube([(0, 0, 0.28), (0, 0, long)], [0.024, 0.021], 6), OAK), (hoop(0.032, 0.014, (0, 0, 0.36), 4, 8), Paint('cloth', base='#b5472f', torn=0, holes=0))]


def round_shield(radius=0.45, people_='salt'):
	about = PEOPLES[people_]
	face = turned([(radius, 0), (radius * 0.98, 0.03), (radius * 0.6, 0.085), (0.02, 0.11)], 14)
	back = turned([(0.02, 0.05), (radius * 0.98, 0.0)], 14)
	return [
		(face, Paint('wood', base=about['base'], dark='#2c2830', pale=about['hem'], grey=0.15, cracks=0.7)),
		(back, OAK),
		(hoop(radius, 0.028, (0, 0, 0.01), 5, 16), IRON),
		(turned([(0.13, 0.095), (0.11, 0.15), (0.02, 0.18)], 10), BRASS),
	]


def tower_shield(people_='kiln'):
	about = PEOPLES[people_]
	outline = [(-0.36, 0.05), (-0.40, 0.75), (-0.30, 1.18), (0, 1.28), (0.30, 1.18), (0.40, 0.75), (0.36, 0.05), (0, -0.08)]
	bend = lambda points: points + (points[:, :1] ** 2 * vec(0, 0.7, 0))
	rim = [(x * 1.02, -0.02, z) for x, z in outline]
	return [
		(flat(outline, 0.05, 0.012).bent(bend), Paint('wood', base=about['base'], dark='#33242a', pale=about['hem'], grey=0.1, cracks=0.8)),
		(tube(rim, 0.03, 5, closed=True).bent(bend), IRON),
		(ball((0.13, 0.08, 0.13), 2).move(0, -0.02, 0.62), BRASS),
	]


def helmet():
	dome = turned([(0.17, 0), (0.18, 0.12), (0.14, 0.24), (0.02, 0.30)], 10)
	return [(dome, STEEL), (hoop(0.178, 0.02, (0, 0, 0.03), 4, 10), BRASS), (beam((0, -0.19, 0.0), (0, -0.17, 0.17), 0.04, 0.03), BRASS), (turned([(0.02, 0.05), (0.165, 0.0)], 10), Paint('plain', base='#3a3034'))]


def fallen_arms(name):
	made = Thing(name, dense=1.3, reach=0.3)
	kind = int(name[-1])
	if kind == 1:
		set_down(made, sword(), (0.05, 0.05, -0.22), (9, 13, 20))
		set_down(made, round_shield(0.45, 'salt'), (0.42, -0.35, 0.08), (12, 8, 0))
		set_down(made, spear(), (-0.45, 0.4, -0.12), (-24, -14, 0))
		set_down(made, helmet(), (-0.38, -0.38, 0.05), (28, 40, 60))
	elif kind == 2:
		set_down(made, tower_shield('kiln'), (0.1, 0.1, -0.05), (-22, 6, 10))
		set_down(made, sword(1.0), (-0.75, -0.3, 0.05), (90, 0, 62))
		set_down(made, spear(2.0), (0.72, 0.5, -0.12), (14, 26, 0))
		set_down(made, sword(0.95), (0.62, -0.32, -0.2), (-14, -9, 60))
	else:
		for k, (x, y, tip) in enumerate(((0, 0, (8, -10, 0)), (0.5, 0.3, (-16, 12, 40)), (-0.52, 0.22, (14, 18, 80)))):
			set_down(made, spear(2.3 - 0.3 * k), (x, y, -0.14), tip)
		set_down(made, round_shield(0.42, 'moth'), (-0.15, -0.42, 0.22), (58, 0, 14))
		set_down(made, round_shield(0.40, 'wind'), (0.62, -0.42, 0.06), (5, -9, 0))
		set_down(made, helmet(), (0.12, 0.62, 0.03), (-15, 10, 190))
	return made


def arrow(long=0.72):
	parts = [(tube([(0, 0, 0), (0, 0, long)], 0.011, 4), OAK)]
	for k in range(3):
		vane = flat([(0.008, long - 0.17), (0.05, long - 0.13), (0.05, long - 0.02), (0.008, long - 0.01)], 0.006).turn(0, 0, 120 * k)
		parts.append((vane, Paint('fur', base='#e8dcc2', dark='#a08a6a', pale='#fff8ea', long=0.02)))
	return parts


def arrows(name):
	made = Thing(name, picture=256, reach=0.2)
	r = made.r
	many = 7 if name.endswith('1') else 14
	for k in range(many):
		far, angle = (0.75 if many == 7 else 1.3) * math.sqrt(r.random()), r.uniform(0, TAU)
		set_down(made, arrow(r.uniform(0.62, 0.78)), (math.cos(angle) * far, math.sin(angle) * far, -0.10), (r.uniform(18, 34), r.uniform(-9, 9), r.uniform(-14, 14)), tint=r.choice((None, '#f0c0b0', '#e0e6f0')))
	return made


def stake(r, x, y, high, radius=0.13):
	"""A trunk set in the ground, hewn to a point"""
	lean = r.uniform(-0.04, 0.04), r.uniform(-0.05, 0.05)
	return tube([(x, y, -0.05), (x + lean[0], y + lean[1], high - 0.38), (x + lean[0] * 1.1, y + lean[1] * 1.1, high)], [radius, radius * 0.94, 0.012], 8, ridges=0.04)


def palisade(name):
	made = Thing(name, reach=0.5)
	r = made.r
	broken = name.endswith('broken')
	count = 16
	for k in range(count):
		x = -2 + 4 * (k + 0.5) / count
		if broken and 6 <= k <= 10:
			if k == 8:
				continue
			made.add(tube([(x, 0, -0.05), (x + 0.03, 0, r.uniform(0.35, 0.9))], [0.13, 0.12], 8, jag=0.35, seed=k), CHARRED)
			continue
		made.add(stake(r, x, r.uniform(-0.03, 0.03), 2.5 + r.uniform(-0.16, 0.18)), CHARRED(burnt=0.35) if broken else Paint('wood', base='#8a6545', dark='#432e24', pale='#b98d60', grey=0.4, cracks=1.0, over={'earth': 0.35}))
	for z in (0.75, 1.75):
		spans = ((-2, 2),) if not broken else ((-2, -0.55), (0.85, 2))
		for x0, x1 in spans:
			made.add(tube([(x0, 0.17, z), (x1, 0.17, z + 0.03)], 0.075, 7, jag=0.2 if broken else 0), OAK)
			for k in range(max(1, round((x1 - x0) / 1.0))):
				made.add(hoop(0.16, 0.022, (x0 + 0.4 + k * 1.0, 0.09, z), 4, 8, flat=1, tilt=(0, 90, 0)), ROPE)
	if broken:
		for k in range(4):
			made.add(stake(r, 0, 0, 2.0).turn(80, 0, r.uniform(-60, 60)).move(r.uniform(-0.5, 0.9), r.uniform(-0.2, 0.6), 0.13), CHARRED)
	return made


def spikes(name):
	made = Thing(name, reach=0.4)
	r = made.r
	for k in range(7):
		x = -1.35 + 0.45 * k
		way = 1 if k % 2 else -1
		made.add(tube([(x, way * 0.72, 0.02), (x + 0.05, -way * 0.3, 0.86), (x + 0.07, -way * 0.72, 1.32 + r.uniform(-0.1, 0.1))], [0.085, 0.075, 0.008], 7), Paint('wood', grey=0.35, over={'earth': 0.25}))
	made.add(tube([(-1.65, 0, 0.60), (1.7, 0, 0.62)], 0.10, 8), OLD_WOOD)
	for k in range(6):
		made.add(hoop(0.15, 0.022, (-1.12 + 0.45 * k, 0, 0.62), 4, 8, tilt=(0, 90, 0)), ROPE)
	return made


def siege_ladder(name):
	made = Thing(name, reach=0.4)
	for x in (-0.42, 0.42):
		made.add(tube([(x, 0, 0), (x * 0.96, 0.7, 2.5), (x * 0.9, 1.4, 5.0)], [0.075, 0.07, 0.06], 7), OAK)
		made.add(tube(curve([(x * 0.9, 1.38, 4.95), (x * 0.9, 1.62, 5.2), (x * 0.9, 1.88, 5.08), (x * 0.9, 1.9, 4.8)], 2), [0.04, 0.04, 0.035, 0.01], 5), IRON)
	for k in range(12):
		z = 0.32 + 0.4 * k
		if k == 8:
			made.add(beam((-0.42, 0.28 * z, z), (0.05, 0.28 * z, z - 0.12), 0.07, 0.05, jag=0.12), OAK)
			continue
		made.add(tube([(-0.5, 0.28 * z, z), (0.5, 0.28 * z, z + made.r.uniform(-0.03, 0.03))], 0.034, 6), OAK)
		if k % 3 == 0:
			for x in (-0.42, 0.42):
				made.add(hoop(0.085, 0.018, (x * 0.96, 0.28 * z, z), 4, 8, tilt=(16, 0, 0)), ROPE)
	return made


def wheel(radius=0.55, spokes=8, wood=OAK, iron=IRON, missing=()):
	"""A cart's wheel standing in the plane of x and z, its middle at the origin: shapes with their paints"""
	parts = [(hoop(radius * 0.92, 0.055, sides=4, steps=16, flat=1.0, tilt=(90, 0, 0)), wood), (hoop(radius, 0.022, sides=4, steps=16, flat=2.2, tilt=(90, 0, 0)), iron)]
	for k in range(spokes):
		if k in missing:
			continue
		angle = TAU * k / spokes
		parts.append((beam((math.cos(angle) * 0.08, 0, math.sin(angle) * 0.08), (math.cos(angle) * radius * 0.9, 0, math.sin(angle) * radius * 0.9), 0.045, 0.06), wood))
	parts.append((tube([(0, -0.14, 0), (0, 0, 0), (0, 0.14, 0)], [0.075, 0.11, 0.075], 9), wood))
	parts.append((hoop(0.09, 0.016, (0, -0.10, 0), 4, 9, tilt=(90, 0, 0)), iron))
	return parts


def cart(name):
	burnt = name.startswith('burnt')
	made = Thing(name, reach=0.5)
	r = made.r
	wood = CHARRED if burnt else OAK(grey=0.3)
	body = []
	for k in range(5):
		if burnt and k == 3:
			continue
		y = -0.55 + 0.275 * k
		body.append((beam((-1.2, y, 0.78), (1.25 - (0.5 if burnt and k == 1 else 0), y, 0.78), 0.26, 0.05, jag=0.3 if burnt else 0, seed=k), wood))
	for y in (-0.68, 0.68):
		body.append((beam((-1.25, y, 0.72), (2.5, y * 0.62, 0.62), 0.09, 0.12, chamfer=0.015, jag=0.3 if burnt and y > 0 else 0), wood))
		for z in (0.98, 1.24):
			if burnt and z > 1 and y > 0:
				continue
			body.append((beam((-1.25, y * 1.03, z), (1.2, y * 1.03, z + 0.02), 0.2, 0.035, roll=90, jag=0.35 if burnt else 0), wood))
		for x in (-1.15, 0, 1.1):
			body.append((beam((x, y * 0.98, 0.7), (x, y * 1.12, 1.42 if not burnt else r.uniform(0.9, 1.4)), 0.07, 0.07), wood))
	body.append((beam((-0.15, -0.95, 0.62), (-0.15, 0.95, 0.62), 0.1, 0.1), wood))
	for shape, paint in body:
		if burnt:
			shape = shape.move(0, 0, -0.62).turn(13, 4, 0).move(0, 0, 0.5)
		made.add(shape, paint)
	if burnt:
		set_down(made, wheel(wood=wood, missing=(2,)), (-0.15, 0.86, 0.60), (6, 0, 0))
		set_down(made, wheel(wood=wood, missing=(1, 5, 6)), (0.55, -1.2, 0.08), (82, 0, 20))
		for k in range(5):
			made.add(beam((r.uniform(-1.2, 0.8), r.uniform(-1.2, 1.2), 0.04), (r.uniform(-0.6, 1.4), r.uniform(-1.2, 1.2), 0.07), 0.16, 0.04, jag=0.2, jag_start=0.2, seed=k), wood)
		made.add(ball((1.1, 0.9, 0.05), 2, 0.6, 4), Paint('plain', base='#3b3436', size=0.3))
	else:
		for y in (-0.86, 0.86):
			set_down(made, wheel(0.62), (-0.15, y, 0.62))
		made.add(tube([(2.3, 0.35, 0.0), (2.3, 0.3, 0.6)], 0.05, 6), OAK)
		for k in range(5):
			sack = ball((0.32, 0.25, 0.22), 2, 0.25, k)
			made.add(sack.turn(0, 0, r.uniform(0, 180)).move(-0.8 + 0.42 * k, 0.15 * (-1) ** k, 0.98 + 0.1 * (k % 2)), Paint('cloth', base='#c2a878', torn=0, holes=0, dirt=0.7))
	return made


def grave(name):
	made = Bleak(name, dense=1.3, reach=0.4)
	kind = int(name[-1])
	# (sunk since it was dug, grey grass over it)
	made.add(heap(1.35, 2.5, 0.26, 700 + kind, edge=0.8).move(0, 0.2, 0), TURF(base='#4f4a39', dark='#2f2c25', pale='#6c634d', over={'moss': 0.35}))
	if kind == 1:
		made.add(flat([(-0.36, -0.1), (-0.37, 0.75), (-0.22, 1.02), (0, 1.1), (0.22, 1.02), (0.37, 0.75), (0.36, -0.1)], 0.17, 0.03).turn(-5, 3, 0).move(0, 1.35, 0), PALE_STONE)
		made.add(hoop(0.17, 0.025, (0.03, 1.235, 0.72), 4, 12, tilt=(85, 0, 0)), PALE_STONE)
	elif kind == 2:
		made.add(tube([(0, 1.35, -0.05), (0.03, 1.33, 1.3)], [0.055, 0.045], 7), OLD_WOOD)
		made.add(tube([(-0.36, 1.27, 0.88), (0.38, 1.27, 0.94)], 0.042, 7), OLD_WOOD)
		made.add(hoop(0.075, 0.02, (0.02, 1.3, 0.91), 4, 8, tilt=(90, 30, 0)), ROPE)
		set_down(made, helmet(), (0.03, 1.33, 1.16), (8, 0, 12))
	else:
		for k, (x, y, z, size) in enumerate(((0, 1.2, 0, 0.42), (0.03, 1.22, 0.36, 0.32), (-0.02, 1.2, 0.64, 0.24), (0.0, 1.21, 0.85, 0.15), (0.45, 1.05, 0, 0.2), (-0.45, 1.1, 0, 0.17))):
			made.add(rock((size, size * 0.85, size * 0.55), 50 + k, triangles=110).move(x, y, z), STONE)
	weeds(made, [(made.r.uniform(-0.55, 0.55), made.r.uniform(-0.8, 1.15), 0.05) for _ in range(9)], long=0.4)
	return made


def skull(size=0.16):
	head = melded([ball((1.0, 1.15, 0.95), 2).move(0, 0.12, 1.05), ball((0.62, 0.6, 0.62), 2).move(0, -0.55, 0.52), ball((0.75, 0.35, 0.2), 2).move(0, -0.75, 0.98)], 0.12, 260, smooth=2)
	parts = [(head.scale(size), BONE)]
	for side in (-1, 1):
		parts.append((ball((0.27 * size, 0.15 * size, 0.25 * size), 1).move(side * 0.36 * size, -1.03 * size, 0.76 * size), Paint('plain', base='#2f2528', size=0.1)))
	return parts


def bone(long=0.45, thick=0.03):
	ends = [ball(thick * 1.35, 1).move(x, y, 0) for x in (-long / 2, long / 2) for y in (-thick * 0.8, thick * 0.8)]
	return joined([tube([(-long / 2, 0, 0), (0, 0.01, 0), (long / 2, 0, 0)], [thick, thick * 0.72, thick], 6), *ends])


def bones(name):
	made = Thing(name, dense=1.2, reach=0.25)
	r = made.r
	if name.endswith('1'):
		set_down(made, skull(), (0.1, -0.2, 0), (0, 0, 25))
		for k in range(6):
			made.add(bone(r.uniform(0.3, 0.5), 0.026).turn(0, r.uniform(-8, 8), r.uniform(0, 180)).move(r.uniform(-0.5, 0.5), r.uniform(-0.3, 0.45), 0.04), BONE)
		for k in range(5):
			x = -0.28 + 0.13 * k
			made.add(tube(curve([(x, 0.18, 0.04), (x, 0.28, 0.24), (x, 0.12, 0.36 - 0.03 * abs(k - 2)), (x, -0.02, 0.27)], 2), [0.02, 0.018, 0.016, 0.006], 5), BONE)
	else:
		# (a great horned beast's)
		set_down(made, skull(0.27), (-0.95, -0.1, 0), (0, 0, -35))
		for side in (-1, 1):
			horn = tube(curve([(0.2, 0, 0.32), (0.55, 0.05, 0.38), (0.75, -0.12, 0.62), (0.72, -0.3, 0.86)], 3), [0.085, 0.075, 0.05, 0.008], 7).scale(side, 1, 1)
			made.add(horn.turn(0, 0, -35).move(-0.95, -0.1, 0), Paint('bone', base='#8f7a5e', dark='#3f3028', pale='#d3bf98'))
		for k in range(7):
			x = -0.55 + 0.24 * k
			made.add(ball((0.085, 0.09, 0.09), 1).move(x, 0.12, 0.13), BONE)
			if k < 6:
				for side in (-1, 1):
					high = 0.66 - 0.05 * abs(k - 2)
					made.add(tube(curve([(x, 0.12, 0.16), (x, 0.12 + side * 0.32, 0.28), (x + 0.04, 0.12 + side * 0.36, high * 0.8), (x + 0.05, 0.12 + side * 0.16, high)], 2), [0.035, 0.032, 0.026, 0.008], 5), BONE)
		for k in range(5):
			made.add(bone(0.55, 0.036).turn(0, 0, r.uniform(0, 180)).move(r.uniform(0.2, 1.2), r.uniform(-0.8, -0.3), 0.05), BONE)
	return made


def signpost(name):
	made = Thing(name, dense=1.3, reach=0.35)
	made.add(tube([(0, 0, -0.05), (0.03, 0, 1.4), (0, 0, 2.7)], [0.095, 0.085, 0.07], 8), OLD_WOOD)
	for k, (z, way, turn, tint) in enumerate(((2.32, 1, 8, None), (1.95, -1, -12, '#d9cdb8'), (1.60, 1, -24, '#e6d2ae'))):
		arrow_ = [(-0.28, -0.13), (0.72, -0.14), (0.95, 0.0), (0.72, 0.14), (-0.28, 0.12), (-0.24, 0)]
		board = flat([(x * way, high) for x, high in arrow_], 0.05, 0.01)
		board.lies = board.points.copy()
		made.add(board.turn(0, made.r.uniform(-4, 4), turn).move(0.0, -0.09, z), OAK(grey=0.3), tint, fine=1.4)
	made.add(turned([(0.10, 2.66), (0.14, 2.72), (0.02, 2.88)], 8), OLD_WOOD)
	for k in range(4):
		made.add(rock((0.2, 0.17, 0.15), 60 + k, triangles=70).move(math.cos(k * 1.6) * 0.2, math.sin(k * 1.6) * 0.2, 0), STONE)
	return made


# ------------------------------------------------------------------ bridges, along x


def bridge_stone(name):
	"""One arch, 10 along x, 4 wide, its road humped to 1.5: it stands on both banks and reaches 3 under them"""
	made = Thing(name, foot=-3.0, stands=False, reach=1.0, picture=1024)
	r = made.r
	road = lambda x: 0.06 + 1.4 * max(0.0, 1 - (x / 5) ** 2) ** 0.9
	arch = lambda x: -3.0 + 3.7 * math.sqrt(max(0.0, 1 - (x / 3.5) ** 2)) if abs(x) < 3.5 else -3.0
	columns = 20
	xs = [-5 + 10 * k / columns for k in range(columns + 1)]
	for side in (-1, 1):
		points, lies = [], []
		for x in xs:
			points += [(x, side * 2.0, arch(x)), (x, side * 2.0, road(x))]
			lies += [(x + 20, arch(x) + 3, 0), (x + 20, road(x) + 3, 0)]
		faces = [(2 * k, 2 * k + 2, 2 * k + 3, 2 * k + 1) if side < 0 else (2 * k + 1, 2 * k + 3, 2 * k + 2, 2 * k) for k in range(columns)]
		made.add(Shape(points, faces, lies), WALL)
	points, lies = [], []
	for k in range(17):
		angle = math.pi * k / 16
		x, z = -math.cos(angle) * 3.5, -3.0 + math.sin(angle) * 3.7
		points += [(x, -2, z), (x, 2, z)]
		lies += [(k * 0.7, 0, 0), (k * 0.7, 4, 0)]
	made.add(Shape(points, [(2 * k + 1, 2 * k + 3, 2 * k + 2, 2 * k) for k in range(16)], lies), WALL(base='#7f7c74'))
	for k in range(13):
		angle = math.pi * (k + 0.5) / 13
		x, z = -math.cos(angle) * 3.68, -3.0 + math.sin(angle) * 3.88
		for side in (-1, 1):
			made.add(hewn(0.78, 0.22, 0.42, 0.04).move(0, 0, -0.21).turn(0, math.degrees(angle) - 90, 0).move(x, side * 2.03, z), PALE_STONE, r.choice((None, '#e4ded0')))
	for row in range(14):
		x = -4.65 + 9.3 * row / 13
		slope = math.degrees(math.atan((road(x + 0.1) - road(x - 0.1)) / 0.2))
		for k in range(5):
			made.add(hewn(0.69, 0.74, 0.14, 0.03).turn(r.uniform(-1.5, 1.5), -slope, r.uniform(-1.5, 1.5)).move(x + (0.12 if k % 2 else -0.12), -1.55 + 0.775 * k, road(x) - 0.08), PALE_STONE, r.choice((None, '#dcd8ce', '#f0e6d2')))
	for side in (-1, 1):
		for k in range(9):
			x = -4.4 + 8.8 * k / 8
			slope = math.degrees(math.atan((road(x + 0.1) - road(x - 0.1)) / 0.2))
			made.add(hewn(1.06, 0.34, 0.72, 0.06).turn(0, -slope, 0).move(x, side * 1.9, road(x) - 0.05), PALE_STONE)
	for x in (-4.95, 4.95):
		for side in (-1, 1):
			made.add(hewn(0.62, 0.62, 1.3, 0.07).move(x * 0.985, side * 1.9, 0), PALE_STONE)
			made.add(turned([(0.36, 1.28), (0.40, 1.40), (0.24, 1.52), (0.27, 1.72), (0.14, 1.9), (0.02, 1.95)], 9).move(x * 0.985, side * 1.9, 0), PALE_STONE)
	return made


def bridge_wood(name):
	"""8 along x, 3 wide, its deck at 0.5"""
	made = Thing(name, foot=-2.5, stands=False, reach=0.7)
	r = made.r
	deck = lambda x: 0.32 + 0.32 * (1 - (x / 4) ** 2)
	for y in (-1.15, 0, 1.15):
		made.add(tube([(x, y, deck(x) - 0.2) for x in (-4, -2, 0, 2, 4)], 0.13, 7), OLD_WOOD)
	for k in range(26):
		x = -3.9 + 7.8 * k / 25
		if k == 17:
			continue
		made.add(beam((x + r.uniform(-0.03, 0.03), -1.5 - r.uniform(0, 0.12), deck(x)), (x + r.uniform(-0.03, 0.03), 1.5 + r.uniform(0, 0.12), deck(x) + r.uniform(-0.015, 0.015)), 0.29, 0.07, chamfer=0.012 if k % 3 == 0 else 0), OAK(grey=0.55), None)
	for x in (-3.8, -1.3, 1.3, 3.8):
		for y in (-1.4, 1.4):
			made.add(tube([(x * 1.02, y * 1.1, -2.5), (x, y, deck(x)), (x, y, deck(x) + 1.1)], [0.14, 0.11, 0.09], 7), OLD_WOOD)
		if abs(x) < 2:
			made.add(beam((x + 0.1, -1.5, -2.0), (x + 0.1, 1.5, 0.2), 0.14, 0.08, roll=90), OLD_WOOD)
	for y in (-1.4, 1.4):
		for z in (0.55, 1.02):
			made.add(tube([(x, y, deck(x) + z) for x in (-3.9, -1.3, 1.3, 3.9)], 0.055, 6), OAK(grey=0.4))
	return made


def bridge_rope(name):
	"""10 along x, sagging a metre in its middle"""
	made = Thing(name, foot=-1.6, stands=False, reach=0.5)
	r = made.r
	sag = lambda x, much=1.15: -much * (1 - (x / 5) ** 2)
	for k in range(31):
		x = -4.85 + 9.7 * k / 30
		if k in (9, 21, 22):
			continue
		made.add(beam((x, -0.68, 0.08 + sag(x) + r.uniform(-0.02, 0.02)), (x + r.uniform(-0.03, 0.03), 0.68, 0.08 + sag(x) + r.uniform(-0.03, 0.03)), 0.24, 0.045), OAK(grey=0.6))
	xs = [-5 + k for k in range(11)]
	for y in (-0.6, 0.6):
		made.add(tube([(x, y, 0.03 + sag(x)) for x in xs], 0.045, 5), ROPE)
		made.add(tube([(x, y * 1.25, 1.12 + sag(x, 1.0)) for x in xs], 0.045, 5), ROPE)
		for k in range(13):
			x = -4.6 + 9.2 * k / 12
			made.add(tube([(x, y, 0.04 + sag(x)), (x, y * 1.25, 1.12 + sag(x, 1.0))], 0.02, 4), ROPE)
	for x in (-5.05, 5.05):
		for y in (-0.8, 0.8):
			made.add(tube([(x * 1.02, y, -0.4), (x, y, 1.65)], [0.15, 0.12], 8), OLD_WOOD)
			for z in (1.05, 1.15):
				made.add(hoop(0.15, 0.035, (x, y, z), 5, 9), ROPE)
	return made


# ------------------------------------------------------------------ the Meetstone's circle


def ring_stone(name):
	"""One people's great stone, six metres, carved with its sign, a bowl before it"""
	kind = ('salt', 'kiln', 'wind', 'moth')[int(name[-1]) - 1]
	made = Thing(name, reach=1.0, dense=1.25, picture=1024)
	seed = int(name[-1])
	outline = {
		'salt': [(1.12, 0.92), (1.05, 0.86), (0.92, 0.74), (0.70, 0.60)],
		'kiln': [(1.18, 0.95), (1.12, 0.92), (1.05, 0.86), (0.98, 0.80)],
		'wind': [(0.92, 0.80), (1.08, 0.80), (0.86, 0.62), (0.42, 0.40)],
		'moth': [(0.90, 0.76), (0.84, 0.70), (1.05, 0.66), (0.88, 0.50)],
	}[kind]
	mesh_points, faces = [], []
	r = made.r
	rows = 9
	corner = 0.28
	for row in range(rows + 1):
		t = row / rows
		at = t * 3
		low = min(int(at), 2)
		share = at - low
		wide = outline[low][0] * (1 - share) + outline[low + 1][0] * share
		deep = (outline[low][1] * (1 - share) + outline[low + 1][1] * share) * 0.72
		lean = 0.10 * math.sin(t * 2.2 + seed)
		cut = corner * min(wide, deep)
		for x, y in ((-wide + cut, -deep), (0, -deep), (wide - cut, -deep), (wide, -deep + cut), (wide, deep - cut), (wide - cut, deep), (0, deep), (-wide + cut, deep), (-wide, deep - cut), (-wide, -deep + cut)):
			mesh_points.append((x + lean, y, 6.0 * t))
	for row in range(rows):
		for k in range(10):
			a, b = row * 10 + k, row * 10 + (k + 1) % 10
			faces.append((a, b, b + 10, a + 10))
	top = {'salt': 0.55, 'kiln': 0.0, 'wind': 0.7, 'moth': 0.35}[kind]
	last = rows * 10
	mesh_points.append((mesh_points[last + 1][0], 0, 6.0 + top))
	faces += [(last + k, last + (k + 1) % 10, len(mesh_points) - 1) for k in range(10)]
	body = Shape(mesh_points, faces, sharp=42).rough(0.10, 0.9, seed).rough(0.035, 0.25, seed)
	body.lies = body.points.copy()
	colour = {'salt': '#7fd8e6', 'kiln': '#ffa347', 'wind': '#ffe08a', 'moth': '#cf9bff'}[kind]
	size = {'salt': 0.68, 'kiln': 0.78, 'wind': 0.62, 'moth': 0.60}[kind]
	hard = Paint('carved', sign=kind, light=colour, at=3.55, size=size, bands=(1.35, 5.2), base='#8a8c92', dark='#474b5a', pale='#c4beb0', scale=1.1, over={'moss': 0.42, 'lichen': 0.4})
	made.add(body, hard, fine=1.2)
	# (a collar of old bronze laid round it, over the sign and under it)
	for z in (1.72, 4.83):
		row = z / 6.0 * rows
		low, share = int(row), row - int(row)
		rim = [body.points[low * 10 + k] * (1 - share) + body.points[(low + 1) * 10 + k] * share for k in range(10)]
		middle = sum(rim) / 10
		made.add(tube([tuple(middle + (point - middle) * 1.015) for point in rim], 0.085, 4, closed=True, start_angle=TAU / 8), GOLD(green=0.55))
	made.add(hewn(2.9, 2.2, 0.45, 0.12).rough(0.05, 0.6, seed), PALE_STONE)
	made.add(turned([(0.30, 0), (0.24, 0.35), (0.42, 0.62), (0.52, 0.82), (0.44, 0.84), (0.30, 0.68), (0.02, 0.64)], 14).move(0, -1.55, 0), PALE_STONE)
	made.add(turned([(0.02, 0.74), (0.40, 0.745)][::1], 12).move(0, -1.55, 0), {
		'salt': Paint('plain', base='#5fc3d2', size=0.2), 'kiln': Paint('ember'), 'wind': Paint('plain', base='#d9b25a', size=0.06, relief=0.05), 'moth': Paint('lamp', light='#e9c6ff', edge='#8a4ac0'),
	}[kind])
	for k in range(6):
		angle = r.uniform(0, TAU)
		tuft(made, r, (math.cos(angle) * 1.5, math.sin(angle) * 1.15, 0), 5, 0.5, 0.4, 'sedge', lean=0.7)
	return made


# ------------------------------------------------------------------ seats of the four courts


def seat(name):
	kind = people(name)
	made = Thing(name, reach=0.6, dense=1.2)
	r = made.r
	about = PEOPLES[kind]
	if kind == 'salt':
		pearl = Paint('shell', base='#e9d3c4', dark='#a8747a', pale='#fff7ea', bands=5, ribs=0)
		made.add(hewn(2.4, 1.9, 0.3, 0.08), Paint('stone', base='#7f8a8e', pale='#bfc9c0', over={'weed': 0.12}))
		points, lies = [], []
		ribs = 23
		for row in range(8):
			v = row / 7
			for k in range(ribs):
				angle = math.pi * (0.04 + 0.92 * k / (ribs - 1))
				out = 1 if k % 2 else -1
				far = 0.22 + 1.32 * v + out * 0.055 * v**3
				ridge = out * 0.075 * v
				points.append((-math.cos(angle) * far * 0.98, 0.52 + 0.5 * v * v - ridge - 0.34 * abs(math.cos(angle)) ** 2 * v, 0.62 + math.sin(angle) * far * 1.72))
				lies.append((v * 1.6, math.cos(k) * 0.1, math.sin(k) * 0.1))
		faces = [(row * ribs + k, row * ribs + k + 1, (row + 1) * ribs + k + 1, (row + 1) * ribs + k) for row in range(7) for k in range(ribs - 1)]
		front = Shape(points, faces, lies, sharp=45)
		made.add(front, pearl(base='#f0b9a6', dark='#c97f78', pale='#fff0e2', bands=1.6))
		rim = [tuple(vec(*point) + vec(0, 0.04, 0)) for point in points[-ribs:]]
		made.add(tube(rim, 0.055, 5), GOLD)
		made.add(Shape([(x, y + 0.08, z) for x, y, z in points], [face[::-1] for face in faces], lies, sharp=70), pearl)
		made.add(hewn(1.5, 1.25, 0.5, 0.12).move(0, 0.05, 0.3), pearl(base='#cbb7b0', dark='#7d6a72'))
		for side in (-1, 1):
			arm = curve([(side * 0.85, 0.7, 0.75), (side * 1.0, 0.1, 1.1), (side * 0.95, -0.5, 1.02), (side * 0.75, -0.62, 0.78)], 4)
			made.add(tube(arm, [0.14, 0.16, 0.15, 0.12, 0.05], 8), Paint('coral', base='#e0705c', dark='#94323c', pale='#ffcdb0'))
			made.add(ball(0.16, 2).move(side * 0.98, -0.42, 1.24), Paint('shell', base='#eeeaf6', dark='#a99cc9', pale='#ffffff', bands=1, wear=0.2))
		cushion = ball((0.62, 0.52, 0.14), 3).move(0, -0.05, 0.86)
	elif kind == 'kiln':
		bricks = Paint('brick', wide=0.32, high=0.13, glaze=0.18, over={'soot': 0.3, 'soot at': 2.4})
		made.add(foundation(2.2, 1.9, 0.35), bricks)
		made.add(foundation(1.5, 1.2, 0.85).move(0, 0.05, 0), bricks)
		made.add(foundation(1.7, 0.5, 2.7).move(0, 0.68, 0), bricks)
		for x in (-0.62, 0, 0.62):
			high = 3.35 if x == 0 else 3.0
			made.add(turned([(0.23, 2.6), (0.18, high - 0.12), (0.25, high - 0.08), (0.25, high), (0.15, high), (0.13, high - 0.3), (0.01, high - 0.3)], 9, seam=True).move(x, 0.68, 0), bricks)
		made.add(flat([(-0.42, 0), (-0.42, 0.55), (-0.22, 0.86), (0, 0.95), (0.22, 0.86), (0.42, 0.55), (0.42, 0)], 0.05).move(0, 0.40, 1.35), Paint('ember'))
		for side in (-1, 1):
			made.add(foundation(0.34, 1.2, 1.25).move(side * 0.74, 0.0, 0), bricks)
			made.add(hewn(0.42, 1.3, 0.12, 0.03).move(side * 0.74, 0, 1.24), BLACK_IRON)
			made.add(beam((side * 0.92, 0.45, 0.0), (side * 0.92, 0.45, 2.75), 0.07, 0.1), BLACK_IRON)
		for z in (1.2, 2.45):
			made.add(beam((-0.94, 0.42, z), (0.94, 0.42, z), 0.05, 0.11), BLACK_IRON)
		cushion = ball((0.54, 0.45, 0.10), 3).move(0, -0.1, 0.92)
	elif kind == 'wind':
		fur = Paint('fur', base='#b58f63', dark='#5f4430', pale='#ecd9b4', long=0.09)
		for x, y in ((-0.7, -0.55), (0.7, -0.55), (-0.7, 0.55), (0.7, 0.55)):
			made.add(tube([(x * 1.25, y * 1.25, 0), (x * 0.8, y * 0.8, 0.85)], [0.075, 0.065], 7), OAK)
		made.add(hoop(0.78, 0.06, (0, 0, 0.72), 6, 14), OAK)
		made.add(turned([(0.02, 0.64), (0.5, 0.67), (0.80, 0.74), (0.76, 0.86), (0.3, 0.86), (0.02, 0.88)], 14).rough(0.05, 0.3, 2), fur)
		for side in (-1, 1):
			made.add(tube(curve([(side * 0.55, 0.55, 0.6), (side * 1.0, 0.75, 1.4), (side * 1.15, 0.78, 2.3), (side * 0.72, 0.72, 3.2)], 4), [0.10, 0.12, 0.09, 0.05, 0.01], 8), BONE)
			made.add(tube([(side * 0.32, 0.6, 0.7), (side * 0.36, 0.78, 2.7)], [0.055, 0.045], 6), OAK)
			for k in range(3):
				at = (side * (1.02 - 0.05 * k), 0.70, 1.9 - 0.42 * k)
				made.add(rope(at, (at[0], at[1] - 0.02, at[2] - 0.22), 0, 0.01, 1, 3), ROPE)
				feather = flat([(0, 0), (0.05, -0.12), (0.045, -0.30), (0, -0.4), (-0.045, -0.3), (-0.05, -0.12)], 0.012)
				made.add(feather.move(at[0], at[1] - 0.02, at[2] - 0.2), Paint('fur', base='#efe3cd', dark='#8f7a5e', pale='#fffaf0', long=0.03), '#f0b060' if k == 1 else None)
		hide = cloth(lambda u, v: ((u - 0.5) * (1.15 + 0.25 * math.sin(math.pi * v)), 0.72 - 0.10 * math.cos((u - 0.5) * 3) + 0.06 * v, 2.62 - 1.75 * v), 1.2, 1.75, 6, 6)
		hide.lies = hide.lies - vec(0.6, 0.85, 0)
		made.add(hide, Paint('cloth', base='#d9a441', stripe='#2f6f74', stripe_wide=0.36, stripe_way='y', wide=1.2, tall=1.75, torn=0.08, holes=0, dirt=0.2))
		made.add(tube([(-0.62, 0.70, 2.62), (0.62, 0.70, 2.62)], 0.05, 6), OAK)
		cushion = None
	else:
		wood = Paint('bark', base='#5d4a62', dark='#2c2338', pale='#9c86a4', size=0.1)
		legs = []
		for k in range(8):
			angle = TAU * k / 8
			legs.append(tube(curve([(math.cos(angle) * 1.15, math.sin(angle) * 0.95, -0.06), (math.cos(angle) * 0.62, math.sin(angle) * 0.5, 0.28), (math.cos(angle) * 0.42, math.sin(angle) * 0.35, 0.72)], 3), [0.05, 0.10, 0.13], 6))
		for side in (-1, 1):
			for k in range(3):
				top = (side * (0.30 + 0.42 * k), 0.75 + 0.1 * k, 3.3 - 0.55 * k)
				legs.append(tube(curve([(side * 0.3, 0.45, 0.65), (side * (0.62 + 0.12 * k), 0.62, 1.5), top], 4), [0.12, 0.09, 0.02], 6))
			legs.append(tube(curve([(side * 0.62, 0.42, 0.9), (side * 0.85, -0.1, 1.08), (side * 0.78, -0.62, 0.98), (side * 0.6, -0.72, 0.8)], 4), [0.08, 0.075, 0.07, 0.02], 6))
		legs.append(ball((0.66, 0.55, 0.16), 2).move(0, 0, 0.74))
		made.add(melded(legs, 0.045, 1800, smooth=2), wood)
		wing = Paint('wing')
		for side in (-1, 1):

			def spread(u, v, side=side):
				# (the upper wing broad, a waist, the lower one round)
				reach = 0.42 + 1.05 * math.sin(math.pi * min(1, (v + 0.16) * 0.78)) ** 0.8 - 0.42 * math.exp(-(((v - 0.62) / 0.11) ** 2))
				return (side * (0.02 + reach * u), 0.80 + 0.30 * u * u, 3.35 - 2.15 * v + (0.75 - 0.9 * v) * u * u)

			made.add(cloth(spread, 1.0, 1.0, 9, 14), wing, '#ffffff')
		set_down(made, lantern(0.36, 0.12, DARK_OAK), (-0.80, 0.42, 2.0))
		set_down(made, lantern(0.36, 0.12, DARK_OAK), (0.80, 0.42, 2.0))
		cushion = ball((0.56, 0.46, 0.13), 3).move(0, -0.05, 0.93)
	if cushion is not None:
		made.add(cushion, Paint('cloth', base=about['base'], hem=None, torn=0, holes=0, dirt=0.1, wide=3, tall=3))
	return made


# ------------------------------------------------------------------ ruins

FLUTED = Paint('stone', base='#b3ab98', dark='#66655f', pale='#e2d7bb', size=0.6, cracks=0.8, over={'moss': 0.36, 'lichen': 0.35})


def column_drum(z0, z1, radius, seed=0, flutes=10):
	"""A piece of a fluted column"""
	points, lies, faces = [], [], []
	sides = flutes * 2
	for z in (z0, z1):
		for k in range(sides):
			angle = TAU * k / sides
			size = radius * (1.0 if k % 2 else 0.90) * (1 - 0.016 * z)
			points.append((math.cos(angle) * size, math.sin(angle) * size, z))
			lies.append(points[-1])
	for k in range(sides):
		a, b = k, (k + 1) % sides
		faces.append((a, b, b + sides, a + sides))
	faces += [tuple(range(sides, sides * 2)), tuple(range(sides - 1, -1, -1))]
	return Shape(points, faces, lies, sharp=50)


def column_foot(radius):
	return [hewn(radius * 2.9, radius * 2.9, 0.26, 0.05), turned([(radius * 1.32, 0.25), (radius * 1.36, 0.36), (radius * 1.12, 0.46), (radius * 1.02, 0.52)], 16)]


def column_head(radius, z):
	return [turned([(radius * 0.92, z), (radius * 1.05, z + 0.08), (radius * 1.45, z + 0.34), (radius * 1.45, z + 0.42)], 16), hewn(radius * 3.1, radius * 3.1, 0.22, 0.04).move(0, 0, z + 0.40)]


def ruin_column(name):
	made = Thing(name, reach=0.6)
	kind = name.split('_')[-1]
	r = made.r
	radius = 0.46
	if kind == 'fallen':
		for k in range(4):
			drum = column_drum(0, 1.02, radius).turn(90 + r.uniform(-4, 4), 0, 90 + r.uniform(-12, 12)).move(-1.6 + 1.12 * k, r.uniform(-0.12, 0.12), radius * 0.86 - 0.04)
			made.add(drum.rough(0.03, 0.4, k), FLUTED)
		made.add([shape.turn(74, 0, 35).move(2.6, 0.75, 0.55) for shape in column_head(radius, 0)], FLUTED)
	else:
		top = 1.9 if kind == 'broken' else 4.0
		made.add([shape for shape in column_foot(radius)], FLUTED)
		z = 0.5
		k = 0
		while z < top - 0.05:
			high = min(0.98, top - z)
			slip = r.uniform(-0.025, 0.025)
			made.add(column_drum(z, z + high - 0.02, radius).turn(0, 0, r.uniform(-4, 4)).move(slip, -slip, 0).rough(0.025, 0.4, k), FLUTED)
			z += high
			k += 1
		if kind == 'broken':
			made.add(rock((radius * 0.95, radius * 0.95, 0.34), 5, cuts=10, triangles=140, flat_foot=False).move(0.02, 0, top - 0.02), FLUTED)
			for k in range(4):
				made.add(rock((0.3, 0.25, 0.2), 80 + k, triangles=80).move(r.uniform(-1, 1), r.uniform(-1, 1), 0), FLUTED)
		else:
			made.add(column_head(radius, top - 0.02), FLUTED)
	for k in range(4):
		tuft(made, r, (r.uniform(-0.9, 0.9), r.choice((-1, 1)) * r.uniform(0.6, 0.85), 0), 4, 0.45, 0.35, 'sedge', lean=0.7)
	return made


def broken_wall(wide, deep, top_at, columns, z0=0.0):
	"""A wall along x whose top is `top_at(x)`"""
	points, lies, faces = [], [], []
	xs = [-wide / 2 + wide * k / columns for k in range(columns + 1)]
	for x in xs:
		high = top_at(x)
		points += [(x, -deep / 2, z0), (x, -deep / 2, high), (x, deep / 2, high), (x, deep / 2, z0)]
		lies += [(x + 9, 0, 0), (x + 9, high, 0), (x + 29, high, 0), (x + 29, 0, 0)]
	tops = len(points)
	for x in xs:
		high = top_at(x)
		points += [(x, -deep / 2, high), (x, deep / 2, high)]
		lies += [(x, 40, 0), (x, 40 + deep, 0)]
	for k in range(columns):
		a = 4 * k
		faces += [(a, a + 4, a + 5, a + 1), (a + 2, a + 6, a + 7, a + 3)]
		b = tops + 2 * k
		faces.append((b, b + 2, b + 3, b + 1))
	for k, order in ((0, 1), (columns, -1)):
		first = len(points)
		a = 4 * k
		points += points[a : a + 4]
		lies += [(0, 0, 0), (0, top_at(xs[k]), 0), (deep, top_at(xs[k]), 0), (deep, 0, 0)]
		faces.append(tuple(range(first, first + 4))[::order])
	return Shape(points, faces, lies)


def loose_stones(thing, count, x, y, paint, seed=0):
	r = random.Random(f'loose{thing.name}{seed}')
	for _ in range(count):
		size = r.uniform(0.35, 0.62)
		stone = hewn(size, size * 0.7, size * 0.55, 0.05).turn(r.uniform(-30, 30), r.uniform(-30, 30), r.uniform(0, 180))
		thing.add(stone.move(r.uniform(*x), r.uniform(*y), -0.04), paint, r.choice((None, '#e4dfd2')))


def ruin_arch(name):
	made = Thing(name, reach=0.9)
	r = made.r
	for side in (-1, 1):
		high = 3.0 if side < 0 else 3.05
		pier = broken_wall(1.15, 1.1, lambda x, high=high: high, 3).move(side * 1.85, 0, 0)
		made.add(pier, WALL)
		made.add(hewn(1.45, 1.4, 0.3, 0.06).move(side * 1.85, 0, 0), PALE_STONE)
		made.add(hewn(1.4, 1.35, 0.24, 0.06).move(side * 1.85, 0, 2.95), PALE_STONE)
	for k in range(11):
		if k in (7,):
			continue
		angle = math.pi * (k + 0.5) / 11
		block = hewn(0.68, 1.12, 0.46, 0.05).move(0, 0, -0.23).turn(r.uniform(-1.5, 1.5), math.degrees(angle) - 90, 0)
		made.add(block.move(-math.cos(angle) * 1.68, r.uniform(-0.03, 0.03), 3.18 + math.sin(angle) * 1.55), PALE_STONE, r.choice((None, '#e6e0d2')))
	made.add(hewn(0.5, 1.24, 0.62, 0.05).move(0, 0, 4.55), GOLD(green=0.75))
	made.add(broken_wall(1.7, 0.95, lambda x: 4.2 + 0.5 * math.sin(x * 2.4 + 1.6) - 0.6 * max(0, -x), 7, z0=3.1).move(-1.9, 0, 0), WALL)
	loose_stones(made, 7, (0.4, 2.8), (-1.6, 1.4), PALE_STONE)
	for k in range(6):
		tuft(made, r, (r.uniform(-2.6, 2.6), r.choice((-1, 1)) * r.uniform(0.8, 1.2), 0), 5, 0.6, 0.45, 'sedge', lean=0.7)
	for k in range(3):
		tuft(made, r, (-2.3 + 0.5 * k, 0.1, 4.2 + 0.1 * k), 4, 0.5, 0.45, 'fern', lean=1.3, droop=0.9)
	return made


def ruin_wall(name):
	made = Thing(name, reach=0.8)
	r = made.r
	top = lambda x: 2.75 - 0.42 * (x + 2) * (0.5 + 0.5 * math.sin(x * 1.3 + 1.2)) + 0.22 * math.sin(x * 6.1)
	made.add(broken_wall(4.0, 0.7, top, 14), WALL)
	for k in range(7):
		x = -1.8 + 0.58 * k
		made.add(hewn(0.55, 0.72, 0.32, 0.05).turn(0, r.uniform(-6, 6), r.uniform(-5, 5)).move(x, 0, top(x) - 0.22), PALE_STONE)
	made.add(hewn(4.1, 0.95, 0.28, 0.06), PALE_STONE)
	made.add(flat([(-0.36, 0), (-0.36, 0.7), (-0.2, 1.0), (0, 1.1), (0.2, 1.0), (0.36, 0.7), (0.36, 0)], 0.04).move(-1.0, -0.36, 1.0), Paint('plain', base='#38343c', size=0.3))
	for side in (-1, 1):
		made.add(hewn(0.18, 0.22, 0.85, 0.04).move(-1.0 + side * 0.44, -0.36, 0.92), PALE_STONE)
	made.add(hewn(1.2, 0.3, 0.16, 0.04).move(-1.0, -0.38, 0.82), PALE_STONE)
	loose_stones(made, 8, (-0.3, 2.2), (-1.2, 1.1), PALE_STONE)
	for k in range(7):
		tuft(made, r, (r.uniform(-1.9, 1.9), r.choice((-1, 1)) * r.uniform(0.45, 0.8), 0), 5, 0.6, 0.45, 'fern' if k % 3 == 0 else 'sedge', lean=0.8)
	return made


def ruin_stairs(name):
	"""Seven steps up from the front (−y) to 1.5"""
	made = Thing(name, reach=0.7)
	r = made.r
	for k in range(7):
		high = 0.215 * (k + 1)
		y = -1.35 + 0.42 * k
		x = -1.4
		while x < 1.35:
			wide = min(r.uniform(0.7, 1.15), 1.4 - x)
			if 1.4 - x - wide < 0.3:
				wide = 1.4 - x
			middle = x + wide / 2
			x += wide
			if (k, round(middle)) in ((5, 1), (3, -1)):
				continue
			made.add(hewn(wide - 0.02, 0.50, 0.26, 0.045).turn(r.uniform(-2, 2), r.uniform(-2, 2), r.uniform(-1.5, 1.5)).move(middle, y, high - 0.26), PALE_STONE, r.choice((None, '#e4ded0', '#d9dad8')))
	for side in (-1, 1):
		points = [(side * 1.4, -1.6, 0), (side * 1.4, 1.5, 0), (side * 1.4, 1.5, 1.42), (side * 1.4, -1.4, 0.1)]
		made.add(Shape(points, [(0, 1, 2, 3) if side > 0 else (3, 2, 1, 0)], [(p[1], p[2], 0) for p in points]), WALL)
		made.add(hewn(0.42, 0.42, 0.95, 0.06).move(side * 1.55, -1.55, 0), PALE_STONE)
		made.add(ball(0.24, 2, 0.1, 2).move(side * 1.55, -1.55, 1.1), PALE_STONE)
	made.add(broken_wall(2.8, 0.1, lambda x: 1.45, 2).move(0, 1.5, 0), WALL)
	loose_stones(made, 4, (-2.2, 2.2), (-2.0, -1.6), PALE_STONE)
	for k in range(6):
		tuft(made, r, (r.uniform(-1.3, 1.3), -1.35 + 0.42 * k - 0.2, 0.215 * (k + 1) - 0.18), 4, 0.4, 0.35, 'fern' if k % 2 else 'sedge', lean=0.9)
	return made


def ruin_floor(name):
	"""Four by four of worn flags, a sign in the middle of them"""
	made = Thing(name, reach=0.4, dense=1.1)
	r = made.r
	for row in range(5):
		for column in range(5):
			x, y = -1.6 + 0.8 * column, -1.6 + 0.8 * row
			if abs(row - 2) < 2 and abs(column - 2) < 2 and row in (1, 2, 3) and column in (1, 2, 3):
				continue
			if (row, column) in ((0, 4), (4, 0), (4, 1)) or r.random() < 0.06:
				continue
			made.add(hewn(0.77, 0.77, 0.14, 0.035).turn(r.uniform(-3, 3), r.uniform(-3, 3), r.uniform(-3, 3)).move(x, y, -0.03 + r.uniform(-0.02, 0.03)), PALE_STONE, r.choice((None, '#dcd8cc', '#efe6d0')))
	made.add(turned([(1.17, -0.02), (1.15, 0.10), (0.92, 0.11), (0.90, 0.085), (0.02, 0.09)], 20), PALE_STONE(base='#8f9aa0'))
	for k in range(8):
		angle = TAU * k / 8
		made.add(flat([(0, 0), (0.12, 0.34), (0, 0.78), (-0.12, 0.34)], 0.03).turn(90).turn(0, 0, 45 * k).move(math.cos(angle + math.pi / 2) * -0.06, 0, 0.10), GOLD(green=0.6) if k % 2 else PALE_STONE(base='#5f6f7a'))
	for k in range(12):
		tuft(made, r, (r.uniform(-1.9, 1.9), r.uniform(-1.9, 1.9), 0.03), 4, 0.32, 0.3, 'sedge' if k % 4 else 'yarrow', lean=0.8)
	return made


THINGS = {
	**{f'ring_stone_{k}': ring_stone for k in (1, 2, 3, 4)},
	**{f'seat_{kind}': seat for kind in PEOPLES},
	**{f'banner_{kind}': banner for kind in PEOPLES},
	'standard_torn_1': standard_torn, 'standard_torn_2': standard_torn, 'tent_1': tent, 'tent_2': tent, 'campfire': campfire, 'cook_pot': cook_pot,
	'fallen_arms_1': fallen_arms, 'fallen_arms_2': fallen_arms, 'fallen_arms_3': fallen_arms, 'arrows_1': arrows, 'arrows_2': arrows,
	'palisade': palisade, 'palisade_broken': palisade, 'spikes': spikes, 'siege_ladder': siege_ladder, 'cart': cart, 'burnt_cart': cart,
	'grave_1': grave, 'grave_2': grave, 'grave_3': grave, 'bones_1': bones, 'bones_2': bones, 'signpost': signpost,
	'bridge_stone': bridge_stone, 'bridge_wood': bridge_wood, 'bridge_rope': bridge_rope,
	'ruin_arch': ruin_arch, 'ruin_wall': ruin_wall, 'ruin_column': ruin_column, 'ruin_column_broken': ruin_column, 'ruin_column_fallen': ruin_column,
	'ruin_stairs': ruin_stairs, 'ruin_floor': ruin_floor,
}
