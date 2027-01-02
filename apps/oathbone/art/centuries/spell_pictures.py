"""
The pictures The Red Centuries' abilities are made of beside the folk's (`packages/folk/art/spells.py`, whose brushes these are painted with):
the marks of an aim, signs over a head, claws, coral, glaze, a veil.

    /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python spell_pictures.py                 all of them
    … --python spell_pictures.py -- coral veil                                                                                   those named

They go to `public/textures/centuries/fx`, a square of 256 each. Greys, coloured by the effect that uses them (`src/centuries/look/fx`); the
alpha is also the order in which it is eaten away. Along a band is right, from its near edge to its far one is up.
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
from spells import P, TURN, cells, cloud, curl, folded, line, lit_from_above, polygon, sigil, step, stroke

spells.OUT = os.path.join(HERE, '../../public/textures/centuries/fx')


def flat(alpha):
	return np.ones_like(P.x), np.clip(alpha, 0, 1)


# ---- where an ability will land


def aim_line():
	"""A thin line with a breath of light on either side of it: the edge of whatever is aimed"""
	off = np.abs(P.y)
	return flat(np.maximum(step(0.3, 0.12, off), 0.42 * np.exp(-((off / 0.5) ** 2))) * step(1, 0.75, off))


def aim_fill():
	"""The ground inside a circle or a fan: next to nothing in the middle, more towards the edge"""
	return flat(0.3 + 0.7 * P.v**2.4)


def aim_lane():
	"""The ground of a path: more towards either side"""
	return flat(0.35 + 0.65 * np.abs(P.y) ** 2.6)


def aim_arrows():
	"""Arrowheads one behind the other, the way it goes"""
	lean = (P.u + np.abs(P.y) * 0.34) % 1
	return flat(step(0.3, 0.42, lean) * step(0.66, 0.54, lean) * step(0.8, 0.6, np.abs(P.y)) * (0.4 + 0.6 * P.v * (1 - P.v) * 4))


# ---- blows


def claws():
	"""Three gouges side by side, each in at a point and out in a tear"""
	total = np.zeros_like(P.x)
	for shift, size in ((-0.46, 0.8), (0, 1), (0.46, 0.85)):
		bent = P.y - shift - 0.16 * np.cos(P.x * 1.5) + 0.1
		along = np.clip((P.x / size + 1) / 2, 0, 1)
		wide = 0.135 * size * np.sin(along * math.pi) ** 0.8 * (0.5 + 0.7 * along)
		total = np.maximum(total, step(1, 0.25, np.abs(bent) / np.maximum(wide, 1e-3)) * (along > 0) * (along < 1))
	rough = cloud(P.u, P.v, 22, 5, 301, 3)
	return np.clip(0.55 + 0.6 * total, 0, 1), np.clip(total * (0.55 + 0.6 * rough + 0.3 * P.u), 0, 1)


def thrust():
	"""A stab: a blade of light with its point ahead, the air drawn out behind it"""
	head = np.clip((1 - P.u) / 0.22, 0, 1) ** 0.8
	body = np.clip(P.u / 0.9, 0, 1) ** 1.3
	wide = 0.9 * head * (0.3 + 0.7 * body)
	heart = step(1, 0.0, np.abs(P.y) / np.maximum(wide * 0.34, 1e-3))
	shape = step(1, 0.35, np.abs(P.y) / np.maximum(wide, 1e-3))
	streaks = cloud(P.u * 0.3, P.v, 3, 46, 302, 2)
	return np.clip(0.5 + 0.6 * heart, 0, 1), np.clip(np.maximum(heart * body, shape * body * step(0.2, 0.6, streaks + 0.35 * P.u) * 0.85), 0, 1)


def cut():
	"""What an edge leaves for a moment: a bent sliver of light, pointed at both its ends"""
	along = np.clip(1 - (P.x / 0.98) ** 2, 0, 1)
	away = np.abs(P.y - 0.2 * along + 0.1)
	heart = step(1, 0.25, away / np.maximum(0.055 * along**0.7, 1e-3))
	glow = np.clip(1 - away / np.maximum(0.2 * along, 1e-3), 0, 1) ** 2.2
	return np.clip(0.45 + 0.6 * heart, 0, 1), np.clip(heart + 0.7 * glow, 0, 1)


def moonblade():
	"""The moon, a few days old: a blade of it"""
	outer = np.hypot(P.x, P.y) - 0.9
	inner = np.hypot(P.x, P.y + 0.3) - 0.78
	d = np.maximum(outer, -inner)
	inside = step(0.015, -0.03, d)
	veins = cloud(P.u, P.v, 9, 9, 303, 3)
	return np.clip(0.5 + 0.3 * veins + 0.6 * line(outer, 0.06), 0, 1), np.clip(inside * (0.55 + 0.25 * veins + 0.5 * line(outer, 0.1)), 0, 1)


# ---- what closes round somebody


def coral():
	"""A hedge of coral standing up: arms that fork and fork again, round at their ends. It meets itself left and right"""
	random = np.random.default_rng(311)
	height = np.zeros_like(P.x)

	def grow(x, y, way, size, left):
		nonlocal height
		long = size * (2.1 + 1.3 * random.random())
		tip = (x + math.sin(way) * long, y + math.cos(way) * long)
		for turn in (-1, 0, 1):
			d, along = spells.segment(P.u + turn, P.v, x, y, tip[0], tip[1])
			width = size * (1 - 0.25 * along)
			height = np.maximum(height, np.sqrt(np.clip(1 - (d / width) ** 2, 0, 1)) * (0.55 + 0.1 * left + 0.14 * (size / 0.05)))
		if left:
			for side in (-1, 1):
				grow(tip[0], tip[1], way * 0.6 + side * (0.35 + 0.4 * random.random()), size * 0.78, left - 1)

	for i in range(7):
		grow((i + 0.3 * random.random()) / 7, -0.02, 0.5 * (random.random() - 0.5), 0.042 + 0.014 * random.random(), 3)
	inside = step(0.02, 0.2, height)
	pores = step(0.16, 0.3, cells(P.u, P.v, 34, 34, 312)[0])
	light = lit_from_above(np.clip(height, 0, 1), 1.2)
	return np.clip((0.3 + 0.75 * light) * (0.78 + 0.22 * pores) + 0.25 * P.v, 0, 1), inside * (0.5 + 0.5 * (1 - P.v))


def glaze():
	"""Glaze poured over the lip of a jar: thick at the top, running down in tongues, each with a light in it"""
	runs = cloud(P.u, P.v * 0, 9, 1, 321, 2)
	foot = 0.62 - 0.62 * step(0.25, 0.85, runs)
	tongue = P.v - foot
	inside = step(-0.01, 0.02, tongue)
	bead = line(tongue - 0.05, 0.045)
	shine = step(0.62, 0.8, cloud(P.u, P.v * 0.15, 26, 2, 322, 2)) * step(0.05, 0.3, tongue)
	return np.clip(0.42 + 0.22 * P.v + 0.35 * shine + 0.4 * bead, 0, 1), np.clip(inside * (0.62 + 0.25 * shine + 0.35 * bead), 0, 1) * step(1, 0.97, P.v)


def film():
	"""The skin of a shield: hardly there, brighter where it bends away and along the lines that run over it"""
	near, second, _ = cells(P.u + 0.04 * np.sin(P.v * 9), P.v, 7, 4, 331)
	seams = line(second - near, 0.07)
	swirl = cloud(P.u, P.v, 5, 4, 332, 3)
	rim = (1 - P.v) ** 3
	return np.clip(0.6 + 0.4 * seams + 0.3 * rim, 0, 1), np.clip(0.1 + 0.16 * swirl + 0.38 * seams * (0.4 + 0.8 * swirl) + 0.55 * rim, 0, 1)


def veil():
	"""Thin cloth in the wind: folds that hang from its upper edge, its lower one torn"""
	sway = P.u + 0.05 * np.sin(P.v * 4 + P.u * TURN)
	folds = 0.5 + 0.5 * np.sin(sway * TURN * 7 + 2.6 * cloud(sway, P.v * 0.3, 5, 2, 341, 2))
	thread = cloud(P.u, P.v, 60, 50, 342, 1)
	hem = 0.16 + 0.22 * cloud(P.u, P.v * 0, 11, 1, 343, 3)
	inside = step(hem - 0.02, hem + 0.05, P.v) * step(1, 0.96, P.v)
	trim = line(P.v - hem - 0.035, 0.02)
	return np.clip(0.42 + 0.5 * folds**1.6 + 0.3 * trim, 0, 1), np.clip(inside * (0.28 + 0.5 * folds + 0.12 * thread) + trim * 0.55 * inside, 0, 1)


# ---- signs


def crown_shape(x, y):
	points = [(-0.72, -0.5), (-0.86, 0.34), (-0.45, -0.02), (0, 0.62), (0.45, -0.02), (0.86, 0.34), (0.72, -0.5)]
	# (not round anywhere: the two sides and the middle each by themselves)
	left = polygon(x, y, [points[0], points[1], points[2], (0, -0.5)][::-1])
	right = polygon(x, y, [(0, -0.5), points[4], points[5], points[6]][::-1])
	middle = polygon(x, y, [(-0.5, -0.5), (0, 0.62), (0.5, -0.5)][::-1])
	return left, right, middle


def sigil_crown():
	"""The drowned king's: a broken crown in a ring of swords, their points to the middle"""
	along, across = folded(12)
	blade = polygon(along, across, [(0.58, 0), (0.66, -0.026), (0.84, -0.018), (0.84, 0.018), (0.66, 0.026)])
	guard = line(along - 0.79, 0.012) * (np.abs(across) < 0.06)
	x, y = P.x / 0.46, P.y / 0.46
	outline = np.zeros_like(P.x)
	way = [(-0.72, -0.5), (-0.9, 0.42), (-0.42, 0.0), (0, 0.72), (0.42, 0.0), (0.9, 0.42), (0.72, -0.5), (-0.72, -0.5)]
	for (ax, ay), (bx, by) in zip(way, way[1:]):
		d, _ = spells.segment(x, y, ax, ay, bx, by)
		outline = np.maximum(outline, line(d, 0.035))
	band, _ = spells.segment(x, y, -0.66, -0.28, 0.66, -0.28)
	return sigil(np.maximum(np.maximum(np.maximum(line(blade, 0.011), guard), outline), line(band, 0.025)), 0.95)


def bevelled(d, light=0.06):
	"""A sign cut out of a distance: under nothing is inside"""
	return np.clip(0.55 + 0.45 * line(d + light, light * 0.9) + 0.18 * P.y, 0, 1), step(0.02, -0.02, d)


def sign_crown():
	"""The king's word"""
	d = np.ones_like(P.x) * 9
	for shape in ([(-0.74, -0.5), (0.1, -0.5), (-0.28, 0.1), (-0.86, 0.5)], [(-0.5, -0.5), (0.5, -0.5), (0, 0.72)], [(-0.1, -0.5), (0.74, -0.5), (0.86, 0.5), (0.28, 0.1)]):
		for way in (shape, shape[::-1]):
			d = np.minimum(d, polygon(P.x, P.y, way))
	d = np.maximum(d, 0.02 - np.abs(P.y + 0.28))
	return bevelled(d)


def sign_silence():
	"""Nothing to be said: a mouth, and the stroke through it"""
	lips = np.maximum(np.hypot(P.x, P.y - 0.62) - 1.0, np.hypot(P.x, P.y + 0.62) - 1.0)
	mouth = np.abs(lips + 0.09) - 0.07
	d, _ = spells.segment(P.x, P.y, -0.66, -0.7, 0.66, 0.7)
	gap = d - 0.2
	return bevelled(np.minimum(np.maximum(mouth, -gap), d - 0.1))


def sign_heart():
	"""Charmed"""
	x, y = P.x * 1.28, P.y * 1.28 + 0.12
	return bevelled((x * x + y * y - 1 - np.cbrt(x * x * y**3)) * 0.36, 0.09)


def chevrons(turned):
	y = P.y * turned
	d = np.ones_like(P.x) * 9
	for at, size in ((0.42, 1), (-0.12, 0.8), (-0.62, 0.6)):
		d = np.minimum(d, np.maximum(np.abs(y - at + np.abs(P.x) * 0.6) - 0.14, np.abs(P.x) - 0.72 * size))
	return bevelled(d)


def sign_mark():
	"""Marked: a lozenge, and four strokes towards it"""
	lozenge = np.abs(np.abs(P.x) + np.abs(P.y) - 0.42) - 0.075
	far = np.maximum(np.abs(P.x), np.abs(P.y))
	strokes = np.maximum(np.minimum(np.abs(P.x), np.abs(P.y)) - 0.07 * np.clip((far - 0.3) / 0.5, 0.2, 1), np.abs(far - 0.74) - 0.17)
	return bevelled(np.minimum(lozenge, strokes))


def sign_wound():
	"""What heals them heals them less: a drop, cut"""
	height = (P.y + 0.85) / 1.7
	d = np.abs(P.x) - 1.15 * np.sqrt(np.clip(height, 0, 1)) * np.clip(1 - height, 0, 1) ** 0.85
	d = np.maximum(d, np.maximum(-height, height - 1))
	cut, _ = spells.segment(P.x, P.y, -0.7, -0.5, 0.7, 0.25)
	return bevelled(np.maximum(d, 0.08 - cut), 0.08)


def coin():
	"""A coin, struck by hand"""
	edge = P.r - 0.84 - 0.02 * np.sin(P.a * 7)
	inside = step(0.02, -0.02, edge)
	face = line(np.abs(P.r - 0.66), 0.035) + line(polygon(P.x / 0.5, P.y / 0.5, [(-0.7, 0), (0, -0.9), (0.7, 0), (0, 0.9)]), 0.09)
	return np.clip(0.56 + 0.3 * P.y + 0.35 * face + 0.3 * line(edge + 0.06, 0.04), 0, 1), inside


SINGLE = {
	'aim_line': aim_line,
	'aim_fill': aim_fill,
	'aim_lane': aim_lane,
	'aim_arrows': aim_arrows,
	'claws': claws,
	'thrust': thrust,
	'cut': cut,
	'moonblade': moonblade,
	'coral': coral,
	'glaze': glaze,
	'film': film,
	'veil': veil,
	'sigil_crown': sigil_crown,
	'sign_crown': sign_crown,
	'sign_silence': sign_silence,
	'sign_heart': sign_heart,
	'sign_slow': lambda: chevrons(-1),
	'sign_haste': lambda: chevrons(1),
	'sign_mark': sign_mark,
	'sign_wound': sign_wound,
	'coin': coin,
}
os.makedirs(spells.OUT, exist_ok=True)
for name, painter in SINGLE.items():
	if not asked or name in asked:
		spells.write(name, 1, 1, lambda _, painter=painter: painter())
