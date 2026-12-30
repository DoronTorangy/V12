"""
The Last Door (chapters 7, 9, 11, 12): an arch of pale stone twice as high as a house, made of the ten thousand who paid for it, standing on each
other's shoulders and worn by four hundred years of rain. Its opening is 6.4 wide and 10.6 high; in its pillars, two on each side, four places the length
of an arm for the Oathbones (points `bone 1` to `bone 4`: a bone put there with no turn lies in its clasps). What is in the opening is a thing of its own
that stands on the same place: `door_dark` (it hums: black water standing up), `door_thread`, `door_man` (as wide as a man), `door_open` (morning).
"""
import math
import random

import numpy as np

from kiln_stuffs import Hot
from ruin_stuffs import *
from ruin_stuffs import BLACK, HEMP, OLD_BONE, STONE
from shapes import TAU, Shape, ball, beam, cloth, curve, flat, hewn, hoop, joined, melded, rock, tube, turned, unit, vec
from paints import KINDS, Paint

PALE = Grim('grim_stone', base='#a29c90', dark='#5e5a5c', pale='#c9c2b3', size=1.1, cracks=0.8, mould=0.25, streak=0.7, foot=0.6, drain=0.2)
WORN_PALE = PALE(size=0.5, cracks=0.3)
FLAGS = Grim('grim_stone', base='#a19b90', dark='#66636a', pale='#c6c0b2', size=0.9, mould=0.5, streak=0.0, foot=0.0, drain=0.2)
HOLLOW = Paint('plain', base='#57525a', dark='#403d47', pale='#6d6870', size=0.4)

WIDE, HIGH = 6.4, 10.6
PLACES = ((-1, 2.55), (1, 2.55), (-1, 5.75), (1, 5.75))


# ------------------------------------------------------------------ what is in the opening


def standing_water(p, base='#0c1524', deep='#04070e', shine='#5f86ad'):
	"""Black water that stands up: rings run out from its middle. x and y are metres from the middle"""
	x, y, _ = p.split(p.plainly)
	far = p.length(p.join(x, y * 0.8, 0)) + (p.clouds(p.lies, 1.2, detail=3) - 0.5) * 1.3
	ring = p.wave(far * 7.5) * 0.5 + 0.5
	broad = p.clouds(p.lies, 1.7, (1, 0.6, 1), 4, bend=0.8)
	line = p.span(ring, 0.80, 0.99) * p.span(broad, 0.40, 0.68)
	face = p.mix(p.ramp(broad, (0.3, deep), (0.75, base)), shine, line * 0.8)
	star = p.span(p.cells(p.lies, 0.42), 0.055, 0.02) * p.span(p.clouds(p.lies, 0.8), 0.55, 0.62)
	face = p.mix(face, '#d9e6f2', star * 0.9)
	return face, line * 0.02, None, p.largest(line * 0.75, star)


def morning(p, sky='#ffe9ae', high='#a9cfe0', sun='#fff8dc'):
	"""Another world's morning seen through the arch: sun, hills behind hills, a river that holds the light. x across, y up, in metres"""
	x, y, _ = p.split(p.plainly)
	cloud = p.clouds(p.lies, 1.6, (0.45, 1.6, 1), 4)
	face = p.mix(sky, high, p.span(y, 5.0, 10.8))
	face = p.mix(face, '#fffaf0', p.span(cloud, 0.55, 0.75) * p.span(y, 5.4, 8.0) * 0.8)
	off = p.length(p.join(x - 0.9, y - 6.2, 0))
	face = p.mix(face, sun, p.span(off, 3.6, 0.7))
	for low, swing, turn, near in ((5.2, 0.55, 0.0, '#c8cf9c'), (4.3, 0.75, 2.1, '#a9bf74'), (3.1, 0.7, 4.4, '#7fa54e'), (1.7, 0.5, 1.0, '#5f8f3c')):
		crest = p.wave(x * 0.9 + turn) * swing * 0.6 + p.wave(x * 2.1 + turn * 2) * swing * 0.22 + (p.clouds(p.lies, 0.5) - 0.5) * 0.35 + low
		here = p.span(crest - y, 0.0, 0.07)
		leaf = p.clouds(p.lies, 0.16, detail=3)
		field = p.mix(p.mix(near, '#fff0b0', 0.28), near, p.span(crest - y, 0.0, 1.4)) * p.mix(0.86, 1.14, leaf)
		face = p.mix(face, field, here)
	run = p.wave(y * 1.9) * (1.0 - y * 0.18) * 0.8 - 0.5
	wide = 0.55 - y * 0.12
	water = p.span(p.size(x - run), wide, wide * 0.7) * p.span(y, 3.4, 3.1)
	face = p.mix(face, p.mix('#ffe7a6', '#d6ecec', p.clouds(p.lies, 0.2, (3, 0.5, 1))), water)
	edge = p.span(p.length(p.join(x / 3.2, (y - 5.0) / 6.2, 0)), 0.72, 1.02)
	face = p.mix(face, '#fff6d6', edge * 0.75)
	return face, 0.0, None, 1.0


def thread(p, light='#ffe7a0'):
	"""A line of light: white in its middle. y up"""
	x, y, _ = p.split(p.plainly)
	return p.mix(light, '#fffdf2', p.span(p.size(x), 0.6, 0.1)), 0.0, None, 1.0


def oathbone(p, base='#d3c7a8', dark='#6b5940', pale='#f3ecd4', light='#ffdf9a', seed=1.0):
	"""A bone carved all round with names, its cuts dark with four hundred years of hands; at their bottom light"""
	x, y, z = p.split(p.plainly)
	broad, fine = p.clouds(p.lies, 0.14, detail=4), p.clouds(p.lies, 0.012)
	face = p.ramp(broad * 0.8 + fine * 0.25, (0.28, dark), (0.5, base), (0.74, pale))
	round_ = p.way_round(z, y) / 6.2832
	middle = p.span(p.size(x), 0.30, 0.27)
	row = p.part(x * 26 + round_)
	letter = p.cells(p.join(x * 26, round_ * 15 + seed, 0), 1.0, (1, 1, 1), 'DISTANCE_TO_EDGE')
	cut = p.span(letter, 0.10, 0.04) * p.span(p.size(row - 0.5), 0.40, 0.34) * middle
	bands = p.largest(p.span(p.size(p.size(x) - 0.305), 0.010, 0.005), p.span(p.size(p.size(x) - 0.325), 0.006, 0.003))
	cut = p.largest(cut, bands)
	face = p.mix(face, p.mix(dark, '#3a2c22', 0.5), cut * 0.85)
	glow = cut * p.span(p.clouds(p.lies, 0.16), 0.46, 0.62)
	face = p.mix(face, light, glow * 0.85)
	return face, cut * -0.004 + broad * 0.004, None, glow * 0.8


KINDS.update(standing_water=standing_water, morning=morning, light_thread=thread, oathbone=oathbone)


def arch_line(steps=22, wide=WIDE, high=HIGH, out=0.0):
	"""The opening's edge from its left foot over its top to its right: straight up, then a pointed round"""
	half, spring = wide / 2 + out, high - 4.1
	line = [(-half, 0.0), (-half, spring * 0.5), (-half, spring)]
	for k in range(1, steps):
		angle = math.pi * k / steps
		x = -math.cos(angle)
		line.append((x * half, spring + (4.1 + out) * math.sin(angle) ** 0.82))
	return [*line, (half, spring), (half, spring * 0.5), (half, 0.0)]


def inside(paint, name, wide=WIDE, bulge=0.0, rows=26, columns=14):
	"""A sheet that fills the opening, `lies` metres across from its middle and up"""
	made = Thing(name, dense=1.0, picture=1024 if wide > 3 else 256, stands=False, shine=1.0)
	line = arch_line(40, wide)
	top = max(z for _, z in line)
	left = [(x, z) for x, z in line if x <= 0]
	points, lies, faces = [], [], []
	for i in range(rows + 1):
		z = top * i / rows * 0.999
		half = float(np.interp(z, [each[1] for each in left], [-each[0] for each in left]))
		for j in range(columns + 1):
			x = half * (2 * j / columns - 1)
			points.append((x, 0.02 - bulge * math.cos(x / max(half, 0.01) * 1.57) * math.sin(z / top * 3.1), z))
			lies.append((x, z, 0))
	for i in range(rows):
		for j in range(columns):
			a = i * (columns + 1) + j
			faces.append((a, a + 1, a + columns + 2, a + columns + 1))
	made.add(Shape(points, faces, lies, sharp=180), paint)
	back = [(x, y + 0.03, z) for x, y, z in points]
	made.add(Shape(back, [tuple(reversed(face)) for face in faces], [(-x, y, 0) for x, y, _ in lies], sharp=180), paint)
	return made


def door_dark(name):
	return inside(Hot('standing_water'), name, bulge=0.05)


def door_open(name):
	return inside(Hot('morning'), name)


def door_man(name):
	"""As wide as a man: a leaf of morning, its edge a thread of light"""
	made = Thing(name, dense=1.0, picture=512, stands=False, shine=1.0)
	points, lies, faces = [], [], []
	rows = 24
	for i in range(rows + 1):
		z = 3.3 * i / rows
		half = 0.62 * math.sin(math.pi * min(1, 0.16 + 0.84 * i / rows)) ** 0.6
		for j in range(7):
			x = half * (j / 3 - 1)
			points.append((x, 0, z))
			lies.append((x * 2.2, z * 2.2, 0))
	for i in range(rows):
		for j in range(6):
			a = i * 7 + j
			faces.append((a, a + 1, a + 8, a + 7))
	made.add(Shape(points, faces, lies, sharp=180), Hot('morning'))
	made.add(Shape([(x, 0.03, z) for x, _, z in points], [tuple(reversed(face)) for face in faces], lies, sharp=180), Hot('morning'))
	for side in (0, 6):
		made.add(tube([points[i * 7 + side] for i in range(rows + 1)], 0.022, 5), Hot('light_thread'))
	return made


def door_thread(name):
	made = Thing(name, picture=128, stands=False, shine=1.0)
	made.add(tube([(0, 0, z) for z in np.linspace(0.05, HIGH - 0.1, 14)], [0.004, *[0.028] * 12, 0.004], 6), Hot('light_thread'))
	return made


# ------------------------------------------------------------------ the arch


def figure(r, high=1.7, arms=None):
	"""Somebody worn by rain: a long robe in folds, a bowed head, arms down, crossed, or up to carry the next. Standing on 0, looking to -y"""
	arms = arms or r.choice(('down', 'cross', 'up', 'up'))
	lean, bow = r.uniform(-0.06, 0.06), r.uniform(0.02, 0.12)
	parts = [
		tube([(0, 0.02, 0), (lean * 0.3, 0, 0.45), (lean * 0.6, 0.02, 0.88), (lean, 0.02, 1.12), (lean, 0.0, 1.36), (lean, 0.0, 1.45)], [0.27, 0.21, 0.165, 0.18, 0.205, 0.10], 9, flat=0.72, ridges=0.13, ridge_count=5),
		tube([(lean, 0, 1.40), (lean, -bow * 0.4, 1.52)], [0.075, 0.07], 6),
		ball((0.115, 0.135, 0.165), 2).turn(20 + bow * 160, 0, r.uniform(-16, 16)).move(lean, -bow - 0.02, 1.64),
	]
	for side in (-1, 1):
		shoulder = vec(lean + side * 0.20, 0, 1.36)
		if arms == 'up':
			path = [shoulder, vec(lean + side * 0.40, -0.06, 1.56), vec(lean + side * 0.30, -0.04, 1.98)]
		elif arms == 'open':
			path = [shoulder, vec(lean + side * 0.58, -0.10, 1.30), vec(lean + side * 0.96, -0.12, 1.52)]
		elif arms == 'cross':
			path = [shoulder, vec(lean + side * 0.33, -0.10, 1.04), vec(lean - side * 0.03, -0.27, 1.14)]
		else:
			path = [shoulder, vec(lean + side * 0.33, -0.02, 1.04), vec(lean + side * 0.27, -0.12, 0.72)]
		parts.append(tube(curve(path, 2), [0.085, 0.072, 0.06, 0.05, 0.055], 6))
	return [each.scale(high / 1.78) for each in parts]


def last_door(name):
	made = Bleak(name, dense=0.62, reach=0.7, picture=2048)
	r = random.Random('last door')
	# the body of it, that they hide: two pillars and the bow, a foot of rock
	core = []
	path = arch_line(18, out=1.05)
	points = [vec(x, 0, z) for x, z in path]
	points[0] = vec(-WIDE / 2 - 1.2, 0, -0.1)
	points[-1] = vec(WIDE / 2 + 1.2, 0, -0.1)
	radii = [0.92, 0.80, 0.76, *[0.72 - 0.05 * math.sin(math.pi * k / 18) for k in range(1, 18)], 0.76, 0.80, 0.92]
	core.append(tube(points, radii, 12, flat=1.0).rough(0.10, 0.7, 5))
	for side in (-1, 1):
		core.append(rock((1.95, 1.8, 0.75), 900 + side, 14, triangles=260).move(side * (WIDE / 2 + 1.25), 0, -0.15))
		core.append(rock((1.5, 1.4, 0.45), 904 + side, 12, triangles=160).move(side * (WIDE / 2 + 1.2), 0, 0.35))
	made.add(melded(core, 0.12, 2200, 2, lumps=0.09, lump_size=0.5, seed=4, sharp=50), PALE)
	# the ten thousand: they stand on each other's shoulders up the pillars, and lie hand to foot along the bow
	crowd = []
	for side in (-1, 1):
		x = side * (WIDE / 2 + 1.12)
		for row in range(4):
			z = 0.62 + row * 1.58
			many = 8
			for k in range(many):
				angle = TAU * (k + 0.5 * (row % 2) + r.uniform(-0.08, 0.08)) / many
				out = 1.04 - 0.05 * row
				at = vec(x + math.cos(angle) * out, math.sin(angle) * out, z + r.uniform(-0.08, 0.08))
				if any(side == each and abs(z + 0.8 - high) < 1.3 and math.sin(angle) < -0.72 for each, high in PLACES):
					continue
				crowd.append(joined(figure(r, r.uniform(1.62, 1.84))).turn(0, 0, math.degrees(angle) + 90 + r.uniform(-14, 14)).move(*at))
	line = [vec(x, 0, z) for x, z in arch_line(18, out=1.0)][2:-2]
	for ring, (dy, out) in enumerate(((-0.82, -0.2), (0.82, -0.2), (-0.52, 0.66), (0.52, 0.66), (0.0, 0.92))):
		for k in range(ring % 2, len(line) - 2, 2):
			if ring < 1 and abs(line[k + 1][0]) < 0.7:
				continue
			a, b = line[k], line[min(k + 2, len(line) - 1)]
			if a[0] > 0:
				a, b = b, a
			way = unit(b - a)
			outward = unit(vec((a + b)[0] / 2, 0, (a + b)[2] / 2 - (HIGH - 4.1)))
			one = joined(figure(r, float(np.linalg.norm(b - a)) * 1.04, 'up' if k % 4 < 2 else 'cross'))
			face = 0 if dy < 0 else 180 if dy > 0 else 90 * (-1 if way[0] > 0 else 1)
			if out == 0.66:
				face += (38 if dy > 0 else -38) * (1 if way[0] > 0 else -1)
			tilt = math.degrees(math.atan2(way[0], way[2]))
			crowd.append(one.turn(0, 0, face).turn(0, tilt, 0).move(*(a + outward * out)).move(0, dy, 0))
	for part in range(0, len(crowd), 3):
		made.add(melded(crowd[part : part + 3], 0.05, 200 * len(crowd[part : part + 3]), 1, seed=part, sharp=50), WORN_PALE)
	# and one over all of them, arms wide, who looks down on whoever comes
	made.add(melded(figure(r, 2.9, 'open'), 0.06, 700, 1, sharp=50).turn(14, 0, 0).move(0, -0.95, HIGH + 0.12), WORN_PALE)
	# four places: a hollow with a lip, two clasps of the stone's own hands
	for k, (side, high) in enumerate(PLACES):
		x = side * (WIDE / 2 + 1.12)
		y = -1.16
		made.add(melded([hewn(0.98, 0.5, 1.62, 0.12).rough(0.03, 0.4, k)], 0.05, 260, 1).move(x, y + 0.12, high - 0.81), PALE)
		made.add(melded([ball((0.20, 0.10, 0.60), 3).move(x, y - 0.15, high)], 0.04, 160, 1), HOLLOW)
		made.add(tube([(x + math.cos(a) * 0.27, y - 0.15, high + math.sin(a) * 0.67) for a in np.linspace(0, TAU, 17)[:-1]], 0.055, 6, closed=True), WORN_PALE)
		for z in (-0.27, 0.27):
			for each in (-1, 1):
				hand = tube(curve([(x + each * 0.30, y - 0.10, high + z), (x + each * 0.20, y - 0.34, high + z + 0.03), (x + each * 0.02, y - 0.38, high + z + 0.02)], 2), [0.085, 0.075, 0.065, 0.055, 0.03], 7)
				made.add(hand, WORN_PALE)
		made.point(f'bone {k + 1}', (x, y - 0.24, high))
	# the step, worn hollow in its middle by those who went over it, and the flags before it
	made.add(melded([hewn(WIDE + 0.5, 1.7, 0.42, 0.07)], 0.09, 420, 1).move(0, 0, 0), PALE)
	step_ = made.parts[-1]['shape']
	low = np.exp(-((step_.points[:, 0] / 1.3) ** 2)) * (step_.points[:, 2] > 0.3)
	step_.points[:, 2] -= low * 0.09
	for row in range(3):
		many = 7 - row
		for k in range(many):
			if (row, k) in ((2, 0), (2, 4)):
				continue
			for way in (-1, 1):
				at = ((k - (many - 1) / 2) * 1.22 + r.uniform(-0.06, 0.06), way * (1.55 + row * 1.02 + r.uniform(-0.05, 0.05)))
				made.add(hewn(1.14, 0.95, 0.20, 0.05).rough(0.03, 0.5, row * 9 + k).turn(r.uniform(-2, 2), r.uniform(-2, 2), r.uniform(-4, 4)).move(*at, -0.04 - 0.02 * row), FLAGS)
	weeds(made, [(r.uniform(-5.4, 5.4), r.choice((-1, 1)) * r.uniform(1.2, 3.9)) for _ in range(20)], ('dry_grass', 'grey_grass', 'dry_grass'), long=0.45)
	return made


def door_pillar(name):
	"""One of the pillars on the way to the Door: five metres, people standing on people; `_ruin` broken off, its top beside it"""
	ruined = name.endswith('_ruin')
	made = Bleak(name, dense=0.95, reach=0.7, picture=512)
	r = random.Random('door pillar')
	made.add(melded([hewn(1.7, 1.7, 0.4, 0.08), hewn(1.35, 1.35, 0.3, 0.07).move(0, 0, 0.36)], 0.06, 420, 1, lumps=0.03), PALE)
	rows = []
	for row in range(3):
		people = [joined(figure(r, 1.5)).turn(0, 0, 72 * k + 36 * row + 90).move(math.cos(TAU * (k / 5 + row / 10)) * 0.52, math.sin(TAU * (k / 5 + row / 10)) * 0.52, 0) for k in range(5)]
		rows.append(melded([*people, tube([(0, 0, 0), (0, 0, 1.45)], 0.36, 8)], 0.042, 1300, 1, seed=row, sharp=50))
	made.add(rows[0].move(0, 0, 0.6), WORN_PALE)
	top = joined([turned([(0.45, 0), (0.62, 0.12), (0.66, 0.3), (0.5, 0.42), (0.18, 0.5)], 12)])
	if not ruined:
		made.add([rows[1].move(0, 0, 2.05), rows[2].move(0, 0, 3.5)], WORN_PALE)
		made.add(top.move(0, 0, 4.95), PALE)
		made.point('light', (0, 0, 5.6))
	else:
		made.add(rows[1].turn(83, 8, 40).move(1.0, -0.75, 0.55), WORN_PALE)
		made.add(rows[2].turn(94, -5, 62).move(2.0, -2.3, 0.45), WORN_PALE)
		rubble(made, 16, (-1.6, 2.4), (-2.6, 1.2), PALE, (0.14, 0.5), 0.0, 2)
	weeds(made, spread(r, 6, 1.4, 1.4, hollow=0.7), ('dry_grass', 'grey_grass'), long=0.4)
	return made


# ------------------------------------------------------------------ the four bones


def oathbone_model(name):
	"""0.92 long, upright, its middle at the origin: a thigh, a shoulder blade's arm, a horned one, a jaw's branch. No two alike"""
	which = int(name[-1])
	made = Thing(name, dense=5.5, picture=512, stands=False, reach=0.07, shine=0.9)
	r = random.Random(name)
	bend = (0.02, -0.045, 0.06, -0.03)[which - 1]
	shaft = curve([(-0.40, 0, 0), (-0.2, 0, bend), (0.02, 0.01, bend * 1.25), (0.22, 0, bend * 0.8), (0.40, 0, 0)], 4)
	thick = (0.038, 0.034, 0.036, 0.040)[which - 1]
	radii = [thick * (1.0 + 0.75 * abs(2 * k / (len(shaft) - 1) - 1) ** 3) for k in range(len(shaft))]
	parts = [tube(shaft, radii, 12, ridges=0.05, ridge_count=3)]
	if which == 1:
		parts += [ball((0.055, 0.052, 0.058), 2).move(-0.425, 0.045, 0.035), ball((0.05, 0.045, 0.05), 2).move(-0.41, -0.045, -0.01), ball((0.055, 0.05, 0.055), 2).move(0.415, 0.045, 0), ball((0.055, 0.05, 0.055), 2).move(0.415, -0.045, 0)]
	elif which == 2:
		parts += [ball((0.085, 0.022, 0.075), 2).turn(0, 25, 0).move(-0.40, 0, 0.03), ball((0.04, 0.05, 0.045), 2).move(-0.36, 0, -0.04), ball((0.06, 0.055, 0.05), 2).move(0.42, 0.02, 0.0), ball((0.045, 0.045, 0.04), 2).move(0.41, -0.05, 0.02)]
	elif which == 3:
		parts += [tube(curve([(-0.38, 0, 0), (-0.43, 0.03, 0.05), (-0.45, 0.02, 0.12)], 3), [0.05, 0.045, 0.036, 0.028, 0.02, 0.012, 0.005], 8), ball((0.05, 0.055, 0.05), 2).move(-0.40, -0.02, -0.015), ball((0.06, 0.062, 0.055), 2).move(0.415, 0.0, 0.0), ball((0.035, 0.035, 0.04), 2).move(0.44, 0.045, 0.02)]
	else:
		parts += [tube(curve([(-0.38, 0, 0), (-0.44, 0.06, 0.0), (-0.45, 0.11, 0.03)], 3), [0.05, 0.046, 0.04, 0.035, 0.03, 0.026, 0.02], 8), tube(curve([(-0.38, 0, 0), (-0.44, -0.055, 0.0), (-0.455, -0.10, 0.03)], 3), [0.05, 0.046, 0.04, 0.035, 0.03, 0.026, 0.02], 8), ball((0.055, 0.06, 0.05), 2).move(0.42, 0, 0)]
	bone_ = melded(parts, 0.011, 1500, 3, sharp=80)
	made.add(bone_.turn(0, -90, 0), Hot('oathbone', seed=float(which) * 3.7))
	# lies along its own length for the paint, stands up as a thing
	made.parts[-1]['shape'].lies = bone_.points.copy() if len(bone_.lies) == len(bone_.points) else bone_.lies
	band = Paint('brass', base='#8f7a4c', dark='#43361f', pale='#cdb98a')
	for at in (-0.315, 0.315):
		k = min(range(len(shaft)), key=lambda i: abs(shaft[i][0] - at))
		made.add(hoop(radii[k] * 1.03, 0.007, steps=16, sides=5).turn(0, 90, 0).move(*shaft[k]).turn(0, -90, 0), band)
	return made


def ring_table(name):
	"""The black slate they meet at in the Old Ring, 3.4 across, cracked through: four hollows in it where bones will lie"""
	made = Bleak(name, dense=1.1, reach=0.6, picture=1024)
	r = made.r
	slate = Grim('grim_stone', base='#4c4e57', dark='#2a2c35', pale='#747883', size=0.7, beds=0.6, mould=0.25, streak=0.3, foot=0.2, drain=0.1)
	made.add(melded([rock((1.05, 0.95, 0.62), 910, 12, triangles=220), rock((0.6, 0.5, 0.58), 911, 9, triangles=120).move(0.7, 0.3, 0)], 0.07, 700, 1), STONE)
	outline = [(math.cos(TAU * k / 18) * (1.72 + r.uniform(-0.12, 0.10)), math.sin(TAU * k / 18) * (1.5 + r.uniform(-0.12, 0.10))) for k in range(18)]
	left = [(min(x, 0.32 + 0.12 * math.sin(y * 5)), y) for x, y in outline]
	right = [(max(x, 0.36 + 0.12 * math.sin(y * 5)), y) for x, y in outline]
	for side, tilt in ((left, 1.2), (right, -2.4)):
		kept = [side[k] for k in range(18) if k == 0 or math.dist(side[k], side[k - 1]) > 0.03]
		made.add(flat(kept, 0.2, 0.035).turn(-90, 0, 0).rough(0.012, 0.3, 3).turn(0, tilt, 0).move(0, 0, 0.86), slate)
	for k in range(4):
		angle = TAU * k / 4 + 0.5
		at = (math.cos(angle) * 0.92, math.sin(angle) * 0.8)
		made.add(ball((0.46, 0.075, 0.022), 2).turn(0, 0, math.degrees(angle) + 90).move(*at, 0.968), HOLLOW)
	from graves import candle

	for k in range(6):
		candle(made, (r.uniform(-0.35, 0.35), r.uniform(-0.3, 0.3), 0.965), r.uniform(0.05, 0.16), k % 2 == 0)
	weeds(made, spread(r, 8, 3.2, 3.0, hollow=0.75), ('dry_grass', 'grey_grass'), long=0.45)
	return made


THINGS = {
	'last_door': last_door, 'door_dark': door_dark, 'door_thread': door_thread, 'door_man': door_man, 'door_open': door_open,
	'door_pillar': door_pillar, 'door_pillar_ruin': door_pillar, 'ring_table': ring_table, **{f'oathbone_{k}': oathbone_model for k in (1, 2, 3, 4)},
}
