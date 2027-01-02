"""
What the support heroes do to the ground, painted large, as each of these is laid over many cells: Sylie's road of moonlight, the water of Ondrel's
undertow and what drifts in it, the dust and grass that Ebbe's beats drive before them, his drum and the sons whose names he beats, Oma's plates of clay.

    /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python spell_pictures_ground.py             all of them
    … --python spell_pictures_ground.py -- moonroad stream                                                                            those named

They go to `public/textures/centuries/fx`, a square of 512 each, in greys that the effect colours. Along a band is right, from its near edge to its
far one is up; the alpha is also the order in which it is eaten away.
"""
import math
import os
import sys

asked = sys.argv[sys.argv.index('--') + 1 :] if '--' in sys.argv else []
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../../../packages/folk/art'))
# (the folk's own are not painted again: none of them has this name)
sys.argv = [sys.argv[0], '--', 'none of them']
import numpy as np
import spells

# (twice as fine as the others: the places are measured again)
spells.SIDE, spells.FINE = 512, 1024
spells.P = spells.Place()
from spells import P, TURN, cells, cloud, curl, line, lit_from_above, polygon, segment, step, stroke

spells.OUT = os.path.join(HERE, '../../public/textures/centuries/fx')


def rough(across, up, seed, octaves=4):
	return cloud(P.u, P.v, across, up, seed, octaves) - 0.5


# ---- Sylie


def moonroad():
	"""A road of moonlight, all of it: it winds, is never twice as wide, and is lost in the grass on both sides and at its ends"""
	winds = 0.2 * np.sin(P.u * TURN * 1.15 + 0.5) + 0.09 * np.sin(P.u * TURN * 2.7 + 2)
	wide = 0.56 + 0.2 * rough(7, 1, 901, 2)
	off = np.abs(P.y - winds + 0.34 * rough(14, 4, 902)) / wide
	body = step(1.25, 0.25, off)
	# (light as it falls through leaves: it lies in patches)
	near, next_, _ = cells(P.u + 0.02 * rough(9, 5, 903), P.v + 0.06 * rough(9, 5, 904), 17, 5, 905)
	patches = step(0.1, 0.75, next_ - near + 0.5 * rough(20, 7, 906))
	blades = cloud(P.u, P.v, 90, 14, 907, 2)
	heart = step(0.75, 0.0, off)
	ends = step(0, 0.07, P.u + 0.05 * rough(3, 6, 908)) * step(1, 0.9, P.u + 0.08 * rough(3, 6, 909))
	value = 0.5 + 0.32 * heart + 0.28 * patches * body + 0.16 * (blades - 0.5)
	return np.clip(value, 0, 1), np.clip(body * (0.42 + 0.34 * patches + 0.24 * heart + 0.3 * (blades - 0.5)) * ends, 0, 1)


# ---- Ondrel


# (what the band it lies on measures, in cells: `supportOndrel.ts`, and the water that carries them along within it: `UNDERTOW`)
LONG, WIDE, RUNS, HALF = 9.6, 2, 8, 1.3


def banks():
	"""How far out of the water a place is (1 at its edge), never more than a third of a cell off where it really carries: it runs out in tongues"""
	along, aside = (P.u - 0.5) * LONG, P.y * WIDE
	sides = np.abs(aside) - HALF - np.where(aside > 0, rough(6, 1, 911, 2), rough(5, 1, 918, 2)) * 0.5 - 0.3 * rough(22, 9, 912, 3)
	# (the tongues: some long, some short, and grass between them)
	tongues = np.where(along > 0, cloud(P.v, P.u * 0 + 0.3, 13, 1, 913, 2), cloud(P.v, P.u * 0 + 0.3, 11, 1, 914, 2)) - 0.5
	thin = 0.5 * np.clip(np.abs(aside) / HALF, 0, 1) ** 2
	ends = np.abs(along) - RUNS / 2 - 2.6 * tongues + 1.5 * thin + 0.1 - 0.4 * rough(26, 12, 919, 3)
	# (round where the two meet)
	corner = np.hypot(np.clip(sides + 1, 0, None), np.clip(ends + 1, 0, None)) - 1
	return 1 + np.maximum(corner, np.maximum(sides, ends)) / HALF


def sheet():
	"""How deep it lies toward the two ends: there it is no more than a wet shine over the grass"""
	return step(RUNS / 2 + 0.55, RUNS / 2 - 1.5, np.abs(P.u - 0.5) * LONG + 0.5 * rough(12, 8, 920))


def stream():
	"""The bed of it, all of it: wet earth along the banks, the water over it darker to the middle"""
	out = banks()
	water = step(1.02, 0.96, out)
	earth = step(1.16, 1.0, out + 0.16 * rough(24, 10, 915))
	depth = step(1, 0.35, out) * sheet()
	value = np.where(water > 0.5, 0.66 - 0.4 * depth + 0.2 * rough(6, 4, 916), 0.1 + 0.08 * rough(30, 16, 917))
	return np.clip(value, 0, 1), np.clip(np.maximum(water * (0.45 + 0.5 * np.maximum(depth, 0.7 * sheet())), earth * 0.42 * (0.4 + 0.6 * sheet())), 0, 1)


def streamfoam():
	"""The lace of foam that hangs along those banks, and about what stands in them"""
	out = banks()
	near, next_, _ = cells(P.u + 0.02 * rough(12, 6, 921), P.v + 0.03 * rough(12, 6, 922), 34, 14, 923)
	lace = step(0.34, 0.06, next_ - near)
	lip = line(out - 0.965, 0.035)
	belt = step(0.68, 0.95, out + 0.25 * rough(11, 5, 924)) * step(1.03, 0.98, out)
	# (it gathers in the bends, and is torn off where the water runs fast)
	lies = step(0.42, 0.66, cloud(P.u, P.v, 9, 3, 925, 3))
	alpha = np.maximum(lip * 0.8, belt * lace) * lies
	return np.clip(0.8 + 0.2 * lip + 0.2 * rough(20, 20, 926), 0, 1), np.clip(alpha, 0, 1)


def rapids():
	"""Water running: ropes of light and broken foam drawn out along it, that part and meet again. It meets itself"""
	bent = P.v + 0.05 * np.sin(P.u * TURN + 7 * cloud(P.u, P.v, 2, 2, 931, 2)) + 0.07 * rough(4, 4, 932, 3)
	near, next_, _ = cells(P.u + 0.05 * rough(6, 6, 933), bent, 5, 11, 934)
	ropes = step(0.22, 0.02, next_ - near) * step(0.3, 0.62, cloud(P.u, bent, 3, 6, 935))
	foam = step(0.58, 0.78, cloud(P.u, bent, 6, 15, 936, 5)) * step(0.45, 0.6, cloud(P.u, bent, 2, 4, 937, 2))
	sheen = 0.3 * step(0.5, 0.8, cloud(P.u, bent, 2, 9, 938, 3))
	sides = step(1, 0.7, np.abs(P.y) + 0.3 * rough(8, 5, 939))
	return np.clip(0.55 + 0.5 * np.maximum(ropes, foam), 0, 1), np.clip(np.maximum(np.maximum(ropes * 0.75, foam), sheen) * sides, 0, 1)


def drift(kind):
	"""What a stream brings with it: a clump of weed, a broken branch, a leaf, a tuft of reeds"""
	random = np.random.default_rng(940 + kind)
	total = np.zeros_like(P.x)
	if kind in (0, 3):
		for i in range(11 if kind == 0 else 7):
			way = random.random() * TURN if kind == 0 else -0.5 + random.random()
			points, x, y = [], -0.5 * (kind == 3), 0.1 * (random.random() - 0.5)
			for t in range(7):
				points.append((x, y))
				way += (random.random() - 0.5) * (1.3 if kind == 0 else 0.35)
				x, y = x + math.cos(way) * 0.15, y + math.sin(way) * 0.13
			total = np.maximum(total, stroke(P.x, P.y, curl(points, 5), 0.07, 0.025))
	elif kind == 1:
		total = stroke(P.x, P.y, curl([(-0.85, -0.12), (-0.3, 0.05), (0.3, -0.04), (0.86, 0.14)], 8), 0.11, 0.05)
		for a, b in (((-0.3, 0.05), (0.02, 0.5)), ((0.25, -0.03), (0.6, -0.42)), ((-0.55, -0.02), (-0.4, -0.36))):
			total = np.maximum(total, stroke(P.x, P.y, [a, b], 0.07, 0.03))
	else:
		half = 0.34 * np.clip(1 - (P.x / 0.8) ** 2, 0, 1) ** 0.8
		total = np.clip(1.2 - np.abs(P.y - 0.14 * P.x**2) / np.maximum(half, 1e-3), 0, 1) * (1 - 0.6 * line(P.y - 0.14 * P.x**2, 0.03))
	return np.clip(0.3 + 0.6 * lit_from_above(total**0.5, 2) + 0.2 * total, 0, 1), step(0.02, 0.3, total)


# ---- Ebbe


def grassblast():
	"""Grass pressed flat and torn by what goes over it: blades and crumbs of earth, all lying outwards. It meets itself"""
	random = np.random.default_rng(961)
	total = np.zeros_like(P.x)
	value = np.full_like(P.x, 0.4)
	for i in range(150):
		u, v, long = random.random(), random.random() * 0.62, 0.14 + 0.24 * random.random()
		lean = (random.random() - 0.5) * 0.14
		x = (P.u - u + 0.5) % 1 - 0.5
		blade = stroke(x, P.v, [(0, v), (lean * 0.4, v + long * 0.55), (lean, v + long)], 0.0085, 0.002)
		value = np.where(blade > 0.05, 0.35 + 0.6 * random.random(), value)
		total = np.maximum(total, step(0, 0.4, blade) * (0.5 + 0.5 * random.random()))
	crumbs = step(0.72, 0.8, cloud(P.u, P.v, 46, 46, 962, 2)) * step(0.75, 0.3, P.v) * 0.8
	return np.clip(value, 0, 1), np.clip(np.maximum(total, crumbs), 0, 1)


def son():
	"""One of the named, as he is called up: a head of horns and feathers, a hollow face, both arms raised to strike, and no more than smoke below"""
	x = P.x + 0.05 * rough(4, 4, 971) * 2
	y = P.y
	sway = 0.13 * np.sin(y * 4.2) * step(0, -1, y)
	body = step(1, 0.75, np.abs(x - sway) / np.maximum(0.3 - 0.1 * np.clip(-y, 0, 1) + 0.05 * y, 0.05)) * step(0.3, 0.12, y)
	shoulders = np.clip(1.25 - np.hypot(x / 0.44, (y - 0.12) / 0.16), 0, 1)
	head = step(1.05, 0.9, np.hypot(x / 0.17, (y - 0.42) / 0.22))
	total = np.maximum(np.maximum(body, step(0, 0.3, shoulders)), head)
	for side in (-1, 1):
		total = np.maximum(total, step(0, 0.3, stroke(x * side, y, curl([(0.32, 0.14), (0.62, 0.12), (0.66, 0.5)], 8), 0.11, 0.07)))
		total = np.maximum(total, step(0, 0.3, stroke(x * side, y, [(0.72, 0.36), (0.46, 0.9)], 0.035, 0.03)))
		total = np.maximum(total, step(1, 0.8, np.hypot(x * side - 0.45, y - 0.9) / 0.085))
		total = np.maximum(total, step(0, 0.35, stroke(x * side, y, curl([(0.08, 0.56), (0.26, 0.68), (0.25, 0.92)], 8), 0.06, 0.012)))
	# (feathers on his brow, between the horns)
	for lean in (-0.5, -0.25, 0, 0.25, 0.5):
		total = np.maximum(total, step(0, 0.35, stroke(x, y, [(lean * 0.2, 0.6), (lean * 0.34, 0.84 - abs(lean) * 0.14)], 0.035, 0.018)))
	eyes = np.minimum.reduce([np.hypot((x - s * 0.07) / 0.05, (y - 0.45 - s * x * 0.3) / 0.034) for s in (-1, 1)])
	mouth = np.hypot(x / 0.055, (y - 0.3) / 0.06)
	smoke = cloud(P.u + 0.12 * rough(3, 3, 972), P.v, 4, 2, 973, 5)
	thin = step(-1.0, -0.1, y + 0.9 * (smoke - 0.5))
	# (he is light at his edge, and the dark is seen through him)
	rim = step(0.02, 0.3, total) * step(1, 0.5, total)
	ribs = line((y * 7 + 2.2 * np.abs(x - sway)) % 1 - 0.5, 0.16) * (np.abs(x - sway) < 0.24) * (y < 0.1) * (y > -0.42)
	light = np.maximum.reduce([rim, step(1.1, 0.7, eyes), 0.75 * ribs, 0.55 * step(0.55, 0.8, smoke)])
	dark = step(1.1, 0.8, mouth)
	value = (0.4 + 0.26 * smoke + 0.7 * light) * (1 - 0.8 * dark)
	return np.clip(value, 0, 1), np.clip(step(0.02, 0.25, total) * thin * (0.66 + 0.4 * light + 0.3 * smoke), 0, 1)


def drumhead():
	"""The skin of his great drum from above: hide, darker where it is struck, a hoop round it, and the pegs that hold it"""
	worn = 0.72 + 0.3 * rough(4, 4, 975) + 0.1 * rough(40, 40, 976, 2)
	struck = step(0.42, 0.05, np.hypot(P.x - 0.06, P.y + 0.04) + 0.2 * rough(5, 5, 977))
	hoop = step(0.84, 0.87, P.r)
	pegs = step(0.05, 0.035, np.abs(((P.a / TURN * 18) % 1) - 0.5) * 0.3) * step(0.8, 0.83, P.r) * step(0.99, 0.95, P.r)
	marks = line(P.r - 0.62 - 0.045 * np.sin(P.a * 11), 0.022) * step(0.3, 0.5, cloud(P.u, P.v, 9, 9, 978))
	value = worn - 0.34 * struck - 0.45 * marks
	value = np.where(hoop > 0.5, 0.34 + 0.2 * P.y + 0.2 * rough(30, 30, 979), value)
	return np.clip(np.where(pegs > 0.5, 0.9, value), 0, 1), step(0.99, 0.965, P.r)


def drumside():
	"""Its side: staves, the edge of the hide drawn down over them in points, and the cords from there to the foot. It meets itself"""
	stave = (P.u * 9) % 1
	wood = 0.34 + 0.1 * rough(9, 2, 981) + 0.2 * (cloud(P.u, P.v * 0.2, 60, 2, 982, 2) - 0.5) - 0.2 * line(stave - 0.5, 0.05) + 0.1 * np.sin(stave * TURN)
	tooth = np.abs(((P.u * 6) % 1) - 0.5) * 2
	hide_ = step(0.0, 0.03, P.v - (0.7 + 0.13 * tooth))
	zig = np.abs(P.v - (0.1 + 0.62 * tooth))
	cord = step(0.045, 0.02, zig / 1.6) * (P.v < 0.74) * (P.v > 0.08)
	foot = step(0.1, 0.08, P.v)
	value = np.where(hide_ > 0.5, 0.78 + 0.2 * rough(8, 3, 983), wood)
	value = np.where(cord > 0.4, 0.9, value)
	return np.clip(np.where(foot > 0.5, 0.2, value), 0, 1), np.ones_like(P.x)


def sign_drum():
	"""His drum, small, over his head: a skin with a light edge, and the cords down its side"""
	top = np.hypot(P.x / 0.8, (P.y - 0.3) / 0.34)
	side = np.maximum(np.abs(P.x) / (0.8 - 0.16 * (0.3 - P.y)), np.where(P.y > 0.3, 0, 0))
	foot = np.hypot(P.x / 0.66, (P.y + 0.5) / 0.3)
	barrel = np.maximum(step(1.02, 0.98, side) * (P.y < 0.3) * (P.y > -0.5), step(1.02, 0.98, foot))
	skin = step(1.02, 0.98, top)
	zig = np.abs((P.y + 0.15) / 0.34 - (np.abs(((P.x * 3.2) % 1) - 0.5) * 4 - 1))
	value = np.where(skin > 0.5, 0.86 + 0.14 * line(top - 0.93, 0.06), 0.32 + 0.55 * step(0.3, 0.16, zig))
	value = np.where((top > 0.9) & (skin > 0.5), 1, value)
	return np.clip(value, 0, 1), np.maximum(skin, barrel)


def mallet():
	"""What he beats it with: a stick and a head of wound hide. Its head is below"""
	stick = step(0, 0.3, stroke(P.x, P.y, [(0.34, 0.9), (-0.2, -0.4)], 0.09, 0.08))
	head = np.hypot(P.x + 0.27, P.y + 0.56) / 0.34
	ball = step(1, 0.92, head)
	value = np.where(ball > 0.4, 0.95 - 0.35 * head + 0.1 * np.sin((P.x + P.y) * 40), 0.5 + 0.3 * P.x)
	return np.clip(value, 0, 1), np.maximum(stick, ball)


# ---- Oma


PLATES = (
	[(-0.94, -0.5), (-0.4, -0.9), (0.5, -0.8), (0.95, -0.2), (0.72, 0.62), (0.05, 0.9), (-0.7, 0.66)],
	[(-0.86, -0.78), (0.2, -0.92), (0.9, -0.55), (0.84, 0.5), (0.3, 0.84), (-0.5, 0.92), (-0.95, 0.1)],
)


def plate_edge(kind):
	x = P.x + 0.07 * rough(6, 6, 981 + kind)
	y = P.y + 0.07 * rough(6, 6, 983 + kind)
	return polygon(x, y, PLATES[kind][::-1])


def clayplate(kind):
	"""A piece of a great jar: thick, its broken edge lighter than its face, a band of her zigzag on it, and crazed by the fire"""
	out = plate_edge(kind)
	inside = step(0.012, -0.012, out)
	face = step(-0.05, -0.1, out)
	near, next_, _ = cells(P.u, P.v, 5, 5, 985 + kind)
	crazed = step(0.05, 0.015, next_ - near)
	bent = P.y - 0.08
	zig = np.abs(bent - 0.17 * (np.abs(((P.x * 2.2) % 1) - 0.5) * 4 - 1))
	painted = np.maximum(step(0.085, 0.055, zig) * (np.abs(bent) < 0.24), np.maximum(line(bent - 0.34, 0.03), line(bent + 0.34, 0.03)))
	value = 0.5 + 0.16 * P.y - 0.1 * P.x + 0.24 * rough(9, 9, 987 + kind) + 0.34 * painted - 0.3 * crazed
	return np.clip(np.where(face > 0.5, value, 0.92), 0, 1), inside * np.clip(0.8 + 0.4 * rough(5, 5, 989 + kind), 0, 1)


def clayglow(kind):
	"""What shines out round that piece, and through its cracks"""
	out = plate_edge(kind)
	near, next_, _ = cells(P.u, P.v, 5, 5, 985 + kind)
	crazed = step(0.07, 0.01, next_ - near) * step(0.02, -0.08, out) * step(0.35, 0.65, cloud(P.u, P.v, 3, 3, 991 + kind))
	rim = line(out - 0.005, 0.045)
	return np.clip(0.6 + 0.4 * np.maximum(rim, crazed), 0, 1), np.clip(np.maximum(rim, crazed), 0, 1)


SINGLE = {
	'moonroad': moonroad,
	'stream': stream,
	'streamfoam': streamfoam,
	'rapids': rapids,
	'grassblast': grassblast,
	'son': son,
	'drumhead': drumhead,
	'drumside': drumside,
	'sign_drum': sign_drum,
	'mallet': mallet,
	'clayplate_1': lambda: clayplate(0),
	'clayplate_2': lambda: clayplate(1),
	'clayglow_1': lambda: clayglow(0),
	'clayglow_2': lambda: clayglow(1),
}
os.makedirs(spells.OUT, exist_ok=True)
for name, painter in SINGLE.items():
	if not asked or name in asked:
		spells.write(name, 1, 1, lambda _, painter=painter: painter())
# (a page of four: each is small on the water)
if not asked or 'drift' in asked:
	spells.write('drift', 2, 2, drift)
