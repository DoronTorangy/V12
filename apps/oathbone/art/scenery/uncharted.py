"""
What only the chapter of the uncharted wood has: the wagon Coldforge takes its timber out with (plum-coloured logs, and a stove for an ox:
`wheel 1` to `wheel 4` turn with the clip `roll`, `chimney` is where its smoke comes out, `grate` where its fire shows), and what
somebody has left on a doorstep (a bowl, a child's shoe), the blankets of the nursery in the mountain, the old trees of the wood, and what
hangs along the silk street, in the colours of its dusk: wine, bone, dark teal, old gold
"""
import math

import moth
from ruin_stuffs import *
from moth_stuffs import MothThing, along, bearded, beards, limb, umbrella
from ruin_stuffs import BLACK, BOARDS, RUST, WOOD
from shapes import beam, box, cloth, curve, flat, hoop, melded, rock, tube, turned, vec
from parts import chain
from plants import TILES
from paints import Paint
from strays import bucket
from war import cart, wheel

BARK = Paint('bark', base='#4b3f50', dark='#241d2a', pale='#74657a', size=0.12, deep=0.025)
OLD_BARK = Paint('bark', base='#83797f', dark='#443b46', pale='#b9afb6', size=0.2, deep=0.05)
CUT = Paint('wood', base='#b59c86', dark='#7d6354', pale='#d8c4ac')
COALS = Paint('lamp', light='#ff9a3a', edge='#b8380e')


def log(long, thick, seed):
	"""A trunk without its boughs along x, sawn at both ends"""
	k = [math.sin(seed * 2.3 + n * 1.7) for n in range(4)]
	path = [(-long / 2, 0, 0), (-long / 6, 0.03 * k[0], 0.02 * k[1]), (long / 6, 0.03 * k[2], 0.02 * k[3]), (long / 2, 0, 0)]
	made = [(tube(path, [thick, thick * 0.97, thick * 0.94, thick * 0.9], 11, ridges=0.05, ridge_count=9, seed=seed), BARK)]
	for end, wide in ((-1, thick * 0.93), (1, thick * 0.84)):
		made.append((tube([(end * (long / 2 - 0.03), 0, 0), (end * (long / 2 + 0.03), 0, 0)], [wide, wide * 0.97], 11), CUT))
	stub = seed % 3
	made.append((tube([(0.3 - 0.5 * stub, 0, thick * 0.6), (0.36 - 0.5 * stub, 0.02, thick * 1.35)], [0.07, 0.055], 6), BARK))
	return made


def wagon(name):
	made = Bleak(name, dense=1.2, reach=0.5, picture=1024)
	long, wide, high = 3.7, 1.5, 0.92
	# two beams, and what lies across them
	for side in (-1, 1):
		made.add(timber((-long / 2, side * 0.46, high - 0.14), (long / 2 + 0.9, side * 0.46, high - 0.14), 0.15, 0.2, side + 3, 5, 0.01), WOOD)
	for k in range(5):
		x = -long / 2 + 0.25 + k * 0.78
		made.add(timber((x, -wide / 2, high), (x, wide / 2, high), 0.18, 0.11, k, 2, 0.012), WOOD)
	for x in (-1.45, -0.1, 1.2):
		for side in (-1, 1):
			made.add(timber((x, side * 0.8, high - 0.1), (x, side * 0.98, high + 1.12), 0.1, 0.1, int(x * 9) + side, 3, 0.01), WOOD)
			made.add(box(0.15, 0.15, 0.1).move(x, side * 0.84, high + 0.12), RUST)
	# six logs, three under two under one
	for n, (y, z, thick) in enumerate([(-0.52, 0.31, 0.27), (0.02, 0.32, 0.27), (0.55, 0.3, 0.26), (-0.27, 0.76, 0.26), (0.29, 0.77, 0.27), (0.0, 1.2, 0.24)]):
		for shape, paint in log(3.5 + 0.3 * math.sin(n * 2.1), thick, n + 2):
			made.add(shape.turn(57 * n, 0, 0).move(-0.12 + 0.12 * math.cos(n * 3), y, high + z), paint)
	for x in (-0.85, 0.6):
		made.add(tube(curve([(x, -0.88, high + 0.1), (x, -0.76, high + 0.72), (x + 0.02, -0.1, high + 1.48), (x, 0.12, high + 1.47), (x, 0.78, high + 0.7), (x, 0.88, high + 0.1)], 3), 0.026, 5), RUST)
	# the stove in front
	x = long / 2 + 0.42
	made.add(box(1.0, 1.25, 0.12).move(x, 0, high - 0.02), RUST)
	made.add(turned([(0, 0), (0.46, 0), (0.5, 0.12), (0.5, 0.78), (0.4, 0.98), (0.2, 1.06), (0, 1.06)], 14).move(x, 0, high + 0.06), BLACK)
	for z in (0.2, 0.62):
		made.add(hoop(0.505, 0.028, (x, 0, high + z), 5, 18), RUST)
	made.add(tube([(x - 0.08, 0, high + 1.05), (x - 0.1, 0, high + 1.75), (x - 0.18, 0.02, high + 2.15)], [0.14, 0.13, 0.15], 10), BLACK)
	made.add(hoop(0.16, 0.025, (x - 0.18, 0.02, high + 2.14), 5, 12), RUST)
	made.point('chimney', (x - 0.18, 0.02, high + 2.25))
	made.add(box(0.05, 0.42, 0.3).move(x + 0.47, 0, high + 0.32), COALS)
	made.point('grate', (x + 0.55, 0, high + 0.45))
	for y in (-0.15, 0, 0.15):
		made.add(beam((x + 0.51, y, high + 0.28), (x + 0.51, y, high + 0.66), 0.035, 0.035), BLACK)
	for shape, paint in bucket():
		made.add(shape.move(-long / 2 - 0.22, 0.52, 0.42), paint)
	made.add(chain((-long / 2, 0.3, high - 0.2), (-long / 2, -0.4, high - 0.2), 0.24), RUST)
	# four wheels, and what they turn on
	turns = {}
	for n, (at, side, radius) in enumerate([(1.35, -1, 0.56), (1.35, 1, 0.56), (-1.15, -1, 0.68), (-1.15, 1, 0.68)], 1):
		node = made.node(f'wheel {n}', (at, side * 1.06, radius))
		for shape, paint in wheel(radius, 8, WOOD, RUST):
			made.add(shape.move(at, side * 1.06, radius), paint, node=node)
		turns[f'wheel__{n}'] = [(0, (0, 0, 0), (0, 0, 0))] + [(0.4 * k, (0, 90 * k, 0), (0, 0, 0)) for k in range(1, 5)]
		if side < 0:
			made.add(beam((at, -1.1, radius), (at, 1.1, radius), 0.12, 0.12), WOOD)
			made.add(beam((at, 0, radius), (at, 0, high - 0.1), 0.3, 0.7), WOOD)
	made.clip('roll', **turns)
	return made


def baggage(name):
	"""`cart` (war.py) with what four hundred people have brought: bedding rolled and tied, a kettle, axes"""
	made = cart(name)
	made.parts = [part for part in made.parts if part['paint'].kind != 'cloth']
	r = made.r
	for k, (x, z, long, thick, cloth_colour) in enumerate([(-0.86, 1.0, 1.05, 0.2, '#6e6152'), (-0.42, 1.0, 1.1, 0.19, '#5c6064'), (0.0, 0.99, 1.0, 0.18, '#7a5b40'), (-0.64, 1.33, 1.0, 0.18, '#66554f'), (-0.2, 1.31, 0.9, 0.17, '#5b574a')]):
		lean = r.uniform(-0.07, 0.07)
		roll = tube([(x, -long / 2, z), (x + lean, 0, z + 0.015), (x, long / 2, z)], [thick * 0.94, thick, thick * 0.95], 11)
		made.add(roll, Paint('cloth', base=cloth_colour, torn=0, holes=0, dirt=0.6))
		for y in (-0.26, 0.28):
			made.add(hoop(thick * 1.03, 0.022, (x + lean * 0.5, y * long, z), 5, 14, tilt=(90, 0, 0)), Paint('rope', base='#7d6c52', dark='#453a2c'))
	made.add(turned([(0, 0), (0.2, 0.02), (0.27, 0.16), (0.25, 0.32), (0.28, 0.35), (0.22, 0.35), (0, 0.3)], 13).move(0.62, 0.22, 0.82), BLACK)
	for y, turn in ((-0.3, 4), (-0.44, -5)):
		made.add(beam((0.15, y, 0.9), (1.35, y + turn * 0.012, 1.12), 0.05, 0.05), WOOD)
		made.add(box(0.2, 0.035, 0.24).move(1.27, y + turn * 0.012, 1.04), RUST)
	return made


def bowl(name):
	"""Soup, still hot, and the spoon in it"""
	made = Bleak(name, dense=3.0, picture=256)
	made.add(turned([(0, 0), (0.10, 0), (0.115, 0.02), (0.20, 0.10), (0.215, 0.145), (0.195, 0.145), (0.17, 0.10), (0, 0.085)], 16), Paint('wood', base='#8f7a72', dark='#5a474c', pale='#b7a49a'))
	made.add(flat([(math.cos(k * math.tau / 16) * 0.182, math.sin(k * math.tau / 16) * 0.182) for k in range(16)], 0.014).turn(x=90).move(0, 0, 0.114), SOUP)
	made.add(tube(curve([(0.02, 0.03, 0.12), (0.14, 0.08, 0.17), (0.30, 0.15, 0.27)], 3), [0.016, 0.013, 0.012, 0.013, 0.014, 0.016, 0.018], 6), Paint('wood', base='#a99684', dark='#6d5c52', pale='#cbbba8'))
	made.point('steam', (0, 0, 0.15))
	return made


def altar_bone(name):
	"""The one bone they carried out of the old country: a thigh, brown with age, on a folded silk"""
	made = Bleak(name, dense=3.0, picture=256)
	made.add(cloth(lambda u, v: ((u - 0.5) * 0.95, (v - 0.5) * 0.5, 0.03 + 0.018 * np.sin(u * 17) * np.sin(v * 8 + 1)), 0.95, 0.5, 14, 8), Paint('cloth', base='#5a3142', torn=0.1, holes=0, dirt=0.4))
	shaft = tube(curve([(-0.34, 0.02, 0.085), (-0.12, -0.02, 0.095), (0.12, -0.02, 0.095), (0.33, 0.01, 0.085)], 3), [0.045, 0.036, 0.031, 0.029, 0.029, 0.031, 0.035, 0.039, 0.044, 0.048], 9)
	ends = [ball((0.062, 0.052, 0.05), 2, 0.12, k).move(x, y, 0.085) for k, (x, y) in enumerate([(-0.36, 0.055), (-0.37, -0.035), (0.35, 0.05), (0.37, -0.03)])]
	made.add(melded([shaft, *ends], 0.02, 420, 2), Paint('bone', base='#a08a68', dark='#4e3e2d', pale='#c9b48d'))
	return made


def shoe(name):
	"""A child's shoe of silk, very well made: a turned-up toe, a round button, stitches one has to look for"""
	made = Bleak(name, dense=5.0, picture=256)
	ring = [(-0.10, 0.034, 0.075), (-0.075, 0.042, 0.075), (-0.03, 0.043, 0.062), (0.03, 0.05, 0.045), (0.08, 0.043, 0.036), (0.115, 0.022, 0.034)]
	body = tube([(x, 0, z * 0.5 + 0.004) for x, _, z in ring] + [(0.142, 0, 0.042), (0.15, 0, 0.060)], [r for _, r, _ in ring] + [0.012, 0.007], 12, flat=0.92)
	made.add(body, SILK)
	made.add(flat([(-0.11, -0.03), (-0.04, -0.037), (0.05, -0.046), (0.11, -0.022), (0.11, 0.022), (0.05, 0.046), (-0.04, 0.037), (-0.11, 0.03)], 0.012).turn(90, 0, 0).move(0, 0, 0.006), Paint('cloth', base='#5b4356', wide=0.2, tall=0.2, dirt=0.3))
	made.add(hoop(0.036, 0.0065, (-0.066, 0, 0.088), 6, 16, flat=1.0), Paint('cloth', base='#8a5a78', wide=0.1, tall=0.1, dirt=0.1))
	made.add(tube(curve([(-0.02, -0.042, 0.05), (-0.018, 0, 0.09), (-0.02, 0.042, 0.05)], 3), 0.0065, 6), Paint('cloth', base='#8a5a78', wide=0.1, tall=0.1, dirt=0.1))
	made.add(turned([(0, 0), (0.011, 0), (0.012, 0.005), (0, 0.01)], 10).turn(70, 0, 0).move(-0.018, -0.044, 0.056), Paint('lamp', light='#ffe0a0', edge='#d99a50'))
	return made


def blanket(name):
	"""What lies over a child in one of the nursery's beds: `_1` up to the chin, `_2` all the way"""
	made = Bleak(name, dense=2.2, reach=0.2, picture=512)
	whole = name.endswith('2')
	head, foot = (0.68 if whole else 0.30), -0.62

	def at(u, v):
		x, y = (u - 0.5) * 0.98, foot + (head - foot) * v
		# somebody lies there on their back: feet, knees, breast, and with the whole of it the head
		lies = 0.20 + 0.05 * math.exp(-(((y + 0.5) / 0.1) ** 2)) + 0.03 * math.exp(-(((y - 0.1) / 0.2) ** 2)) + (0.05 * math.exp(-(((y - 0.48) / 0.12) ** 2)) if whole else 0)
		over = max(0.0, 1 - (abs(x) / 0.31) ** 2.6) if abs(x) < 0.31 else 0.0
		ends = min(1.0, (0.68 - y) / 0.10) if whole else 1.0
		# (tucked in at the foot, where one would look in under it)
		tucked = min(1.0, (y - foot) / 0.13) ** 0.6
		hangs = max(0.0, abs(x) - 0.33) * 1.7 + 0.10 * (1 - tucked)
		return (math.copysign(min(abs(x), 0.36 + 0.1 * max(0, abs(x) - 0.36)), x), y, 0.45 + lies * over ** 0.7 * max(ends, 0) * tucked - hangs + 0.010 * math.sin(v * 17 + u * 5) + 0.008 * math.sin(u * 23))

	made.add(facing_up(cloth(at, 0.98, head - foot, 18, 18)), Paint('cloth', base='#6d6a72', wide=0.98, tall=head - foot, torn=0.0, holes=0.0, dirt=0.5))
	return made


# ------------------------------------------------------------------ the wood itself: older than whoever is in it


# each: how high, how thick at the breast, how it leans and bends, how many roots, its broken boughs (share of the trunk, angle, long),
# its crowns (how far from the trunk's end, how high over it, how wide)
OLD = {
	'1': dict(high=14.5, thick=0.86, bend=(0.9, -0.4), roots=8, broken=[(0.24, 0.6, 1.5), (0.36, 3.4, 2.2), (0.47, 5.1, 1.2), (0.58, 1.9, 1.9)], crowns=[(0, 0, 0.5, 2.7), (-3.1, 1.0, -1.3, 2.1), (2.6, 1.9, -0.7, 2.2), (0.9, -2.8, -1.6, 1.9)], tile='veil_teal'),
	'2': dict(high=17.0, thick=1.0, bend=(-1.3, 0.8), roots=9, broken=[(0.2, 4.0, 1.3), (0.33, 1.2, 2.5), (0.5, 2.7, 1.6), (0.6, 5.6, 2.0)], crowns=[(0, 0, 0.5, 2.8), (3.2, -0.6, -1.7, 2.2), (-2.3, 2.2, -1.0, 2.1), (-1.2, -2.9, -2.2, 1.8)], tile='veil_shade'),
	'3': dict(high=12.6, thick=0.72, bend=(1.9, 0.9), roots=7, broken=[(0.3, 2.4, 1.8), (0.45, 5.4, 1.4), (0.56, 0.4, 1.2)], crowns=[(0, 0, 0.4, 2.5), (-2.7, -1.2, -1.2, 2.0), (1.8, 2.4, -1.0, 1.9)], tile='veil_teal'),
}
DEAD = {
	'1': dict(high=11.5, thick=0.84, bend=(-0.8, 0.5), roots=8, broken=[(0.3, 0.4, 2.6), (0.42, 2.9, 3.2), (0.55, 5.0, 2.4), (0.66, 1.5, 2.6), (0.78, 3.9, 1.7), (0.86, 0.2, 1.4)]),
	'2': dict(high=8.2, thick=0.94, bend=(0.5, 0.7), roots=8, broken=[(0.38, 5.4, 2.4), (0.52, 2.2, 2.9), (0.7, 3.7, 1.8), (0.82, 0.9, 1.3)]),
}


def old_tree(name):
	"""
	Trees nobody has ever cut: a trunk as wide as a door and higher than the play camera's picture, on roots like walls, boughs that broke off a
	lifetime ago, ivy, and its thin crowns only at the very top, so that whoever walks beside it is seen. `_dead_`: without them, broken off above
	"""
	dead = '_dead_' in name
	about = (DEAD if dead else OLD)[name[-1]]
	high, thick, (bx, by) = about['high'], about['thick'], about['bend']
	made = MothThing(name, reach=1.1, picture=512, sway={'leaves': (0.35, 5.0, high)})
	r = made.r
	trunk = [(0, 0, -0.2), (0.12 * bx, 0.1 * by, high * 0.16), (0.55 * bx, -0.2 * by, high * 0.42), (0.25 * bx, 0.5 * by, high * 0.7), (bx, by, high)]
	parts = [limb(trunk, [thick * 1.18, thick, thick * 0.8, thick * 0.62, thick * (0.5 if dead else 0.22)], 10, 3, ridges=0.10)]
	for k in range(about['roots']):
		angle = 6.283 * k / about['roots'] + r.uniform(-0.25, 0.25)
		c, s, far = math.cos(angle), math.sin(angle), thick * r.uniform(2.3, 3.9)
		bow = r.uniform(-0.7, 0.7)
		path = [(c * thick * 0.35, s * thick * 0.35, thick * r.uniform(1.9, 3.0)), (c * thick * 1.05, s * thick * 1.05, thick * 1.0), (c * far * 0.55 - s * bow * 0.5, s * far * 0.55 + c * bow * 0.5, thick * 0.34), (c * far * 0.8 - s * bow, s * far * 0.8 + c * bow, 0.10), (c * far - s * bow * 0.6, s * far + c * bow * 0.6, -0.18)]
		parts.append(limb(path, [thick * 0.42, thick * 0.4, thick * 0.3, thick * 0.2, thick * 0.07], 6, 3, k))
	boughs = []
	for k, (share, angle, long) in enumerate(about['broken']):
		start, _ = along(trunk, share)
		c, s = math.cos(angle), math.sin(angle)
		path = [start, start + vec(c * long * 0.45, s * long * 0.45, long * 0.12), start + vec(c * long * 0.8 - s * 0.3, s * long * 0.8 + c * 0.3, long * 0.42), start + vec(c * long, s * long, long * 0.4)]
		size = thick * (0.3 if dead else 0.24)
		parts.append(limb(path, [size, size * 0.8, size * 0.55, size * 0.3], 6, 2, k))
		boughs.append(path)
		if long > 1.8:
			fork = path[1]
			parts.append(limb([fork, fork + vec(c * 0.5 + s * 0.4, s * 0.5 - c * 0.4, 0.7), fork + vec(c * 0.7 + s * 0.8, s * 0.7 - c * 0.8, 1.3)], [size * 0.5, size * 0.35, size * 0.1], 5, 2))
	if dead:
		# (its top went in some storm: splinters)
		end = vec(*trunk[-1])
		for k in range(6):
			angle = 6.283 * k / 6
			x, y = math.cos(angle) * thick * 0.34, math.sin(angle) * thick * 0.34
			parts.append(tube([end + vec(x, y, -0.5), end + vec(x * 1.15, y * 1.15, r.uniform(0.2, 1.1))], [thick * 0.2, 0.015], 5))
	else:
		end = vec(*trunk[-1])
		for x, y, up, wide in about['crowns'][1:]:
			start, _ = along(trunk, 0.80 + 0.03 * len(boughs))
			parts.append(limb([start, start + vec(x * 0.5, y * 0.5, 0.5), end + vec(x, y, up - 0.3)], [thick * 0.24, thick * 0.17, thick * 0.06], 6, 2))
	made.add(melded(parts, 0.13, 2100 if dead else 2300, smooth=1, sharp=80), OLD_BARK)
	if not dead:
		for x, y, up, wide in about['crowns']:
			umbrella(made, r, end + vec(x, y, up - 0.35), end + vec(x, y, up), wide, about['tile'], 5, 6)
	# ivy up one side of it, lichen from what is left of its boughs, and old thread between them
	for k in range(9 if dead else 12):
		at, _ = along(trunk, 0.08 + 0.055 * k)
		angle = 4.2 + math.sin(k * 0.9) * 0.9
		beards(made, r, at + vec(math.cos(angle), math.sin(angle), 0) * thick * (1.0 - 0.045 * k), at + vec(math.cos(angle), math.sin(angle), 0.3) * thick * (1.0 - 0.045 * k), 1, 1.5, 0.95, 'ivy')
	for path in boughs:
		bearded(made, r, path, 0.3, 1.0, 3, 1.5, 0.5)
	return made


def old_log(name):
	"""One that has fallen, along x, 9 long, with its root still in the earth it tore up; not high enough to hide anybody"""
	made = MothThing(name, reach=0.8, picture=512)
	r = made.r
	trunk = [(-2.9, 0, 0.72), (-0.8, 0.15, 0.52), (2.2, -0.2, 0.44), (5.0, 0.2, 0.36)]
	parts = [limb(trunk, [0.74, 0.62, 0.55, 0.42], 10, 3, ridges=0.10)]
	for k in range(9):
		angle = 6.283 * k / 9 + r.uniform(-0.2, 0.2)
		c, s, far = math.cos(angle), math.sin(angle), r.uniform(1.0, 1.7)
		up = 0.72 + s * far
		parts.append(limb([(-2.5, c * 0.3, 0.72 + s * 0.3), (-3.1, c * far * 0.6, 0.72 + s * far * 0.6), (-3.4 - r.uniform(0, 0.5), c * far, max(up, -0.1))], [0.3, 0.2, 0.05], 6, 2))
	for x, angle, long in [(0.4, 1.2, 1.2), (2.4, 2.0, 0.9), (3.6, 0.7, 1.1)]:
		at, _ = along(trunk, (x + 2.9) / 7.9)
		parts.append(limb([at, at + vec(0.3, math.cos(angle) * long * 0.6, math.sin(angle) * long * 0.7), at + vec(0.7, math.cos(angle) * long, math.sin(angle) * long)], [0.17, 0.11, 0.03], 6, 2))
	made.add(melded(parts, 0.10, 1500, smooth=1, sharp=80), OLD_BARK)
	made.add(rock((1.9, 2.1, 0.7), 5, 10, 0.08, 160).move(-2.9, 0, -0.15), Paint('plain', base='#3f353a', dark='#231d22', pale='#5f5254', size=0.4, relief=0.03))
	bearded(made, r, [(-2.6, -0.5, 1.2), (0, -0.5, 0.95), (3, -0.55, 0.85), (4.6, -0.3, 0.7)], 0.0, 0.95, 9, 0.75, 0.7, 'ivy')
	return made


# ------------------------------------------------------------------ the silk street at dusk


OLDER = dict(base='#4d4239', dark='#1f1a1b', pale='#85786a', moss='#48583a')
WINE = dict(base='#5e1d2b', dark='#2c0f19', pale='#944850')
BONE = dict(base='#b9a888', dark='#6d5c4a', pale='#d9ccb0')
TEAL = dict(base='#1d4547', dark='#0f2529', pale='#4b7f7c')
GOLD = dict(base='#8d6a2c', dark='#4a3517', pale='#c4a25a')
# (what a thing of the moth woods is painted with, by its colour there, and with what here)
DUSKY = {None: BONE, '#b8587e': WINE, '#3f8a94': TEAL, '#8a62b8': GOLD}
LEAVES = {TILES[here]: TILES[there] for here, there in (('veil', 'veil_teal'), ('veil_rose', 'veil_teal'), ('veil_shade', 'veil_teal'), ('night_grass', 'ivy'))}


def dusky(thing, silks=DUSKY, mossy=0.5):
	"""What another maker has made, in the colours of this wood: old bark, cord gone grey, deep silks, lamps of honey"""
	for part in thing.parts:
		paint = part['paint']
		if paint.kind == 'sinew':
			part['paint'] = paint(**OLDER, mossy=mossy)
		elif paint.kind in ('threaded', 'canopy'):
			part['paint'] = paint(**silks[paint.numbers.get('base')])
		elif paint.kind == 'wound':
			part['paint'] = paint(base='#8c7f6b', dark='#4c4238', pale='#b3a68e', tint=None)
		elif paint.kind == 'lampion':
			part['paint'] = paint(light='honey')
		elif paint.kind == 'moth_wing':
			part['paint'] = paint(base='#6b2430', dark='#241820', pale='#c9a878', eye='#b98a3c', root='#8a5236')
		elif paint.kind == 'fur':
			part['paint'] = paint(base='#8c7a66', dark='#4a3c34', pale='#c4b498')
		elif paint.kind == 'wood':
			part['paint'] = paint(base='#5a4a3a', dark='#2c241e', pale='#8a7660')
		elif paint.kind == 'rope':
			part['paint'] = paint(base='#6a5f50', dark='#352e28')
		elif paint.kind == 'glowcap':
			part['paint'] = paint(base='#5b6148', light='#c9c08a', dark='#33362c')
	for card in thing.cards:
		card['tile'] = LEAVES.get(card['tile'], card['tile'])
	return thing


def dusk_silk(name):
	"""Three widths of silk drying on a bent bough, as `hanging_silk`: `_1` bone, wine, teal, `_2` wine, old gold, bone"""
	return dusky(moth.hanging_silk(name), DUSKY if name.endswith('1') else {None: WINE, '#b8587e': GOLD, '#3f8a94': BONE})


def dusk_lamps(name):
	"""`lantern_string` with nothing but warm light in it: 6 along x, clip `swing`"""
	return dusky(moth.lantern_string(name))


def dusk_gate(name):
	"""`moth_gate`, of old wood: 6 wide, 6 high, a way of 3.6 between. Points `light1`, `light2`"""
	return dusky(moth.moth_gate(name))


def great_old(name):
	"""The great trees of the wood, `moth_tree_1..3` grown old: dark bark, moss on its backs, cord that has gone grey. Points `light1`, `light2`"""
	return dusky(moth.moth_tree(name), mossy=1.0)


SOUP = Paint('plain', base='#7d4d2a', dark='#4f2d1a', pale='#a8743f', size=0.09, relief=0.01)
SILK = Paint('cloth', base='#d9cbd6', wide=0.2, tall=0.2, dirt=0.25)
THINGS = {
	**{f'tree_old_{k}': old_tree for k in OLD},
	**{f'tree_old_dead_{k}': old_tree for k in DEAD},
	'log_old': old_log,
	**{f'great_old_{k}': great_old for k in (1, 2, 3)},
	'dusk_silk_1': dusk_silk, 'dusk_silk_2': dusk_silk, 'dusk_lamps': dusk_lamps, 'dusk_gate': dusk_gate,
	'altar_bone': altar_bone, 'timber_wagon': wagon, 'cart_baggage': baggage, 'moth_bowl': bowl, 'moth_shoe': shoe, 'nursery_blanket_1': blanket, 'nursery_blanket_2': blanket}
