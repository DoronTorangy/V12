"""
The Bone Fortress (chapter 10): it grew out of what was left of Lantern Harbor. In every piece one still sees the city: its sea-grey stone, an arch, a stair,
a door somebody painted blue. What has grown over it is the Dreadmarrow's: ribs, spines, hides sewn and stretched (their own buildings stand among these:
`packages/folk/art/halls/dreadmarrow.py`). `<name>`, `_broken`, `_ruin`.
"""
import math
import random

import numpy as np

from farms import DARK
from gallowmere import battered, facade
from lantern_harbor import HARBOR_BLUE, SEA_BLOCK, SEA_WALL, WET_WALL
from ruin_stuffs import _grim
from ruin_stuffs import *
from ruin_stuffs import BLACK, BOARDS, HEMP, MIRE, RUST, WOOD
from shapes import TAU, Shape, ball, beam, cloth, curve, flat, hewn, hoop, joined, melded, rock, tube, turned, unit, vec
from paints import KINDS, Paint, bone
from parts import chain, lantern

KINDS['grim_bone'] = _grim(bone)
STEPS = ('', '_broken', '_ruin')
GREAT_BONE = Grim('grim_bone', base='#a59a80', dark='#54483a', pale='#cfc5a8', drain=0.15, mould=0.0, foot=1.2, streak=0.7)
FLESH = Grim('grim_hide', base='#4d3836', dark='#261c1f', pale='#765950', drain=0.1, mould=0.0, foot=0.4, streak=0.4)
SKINS = (Grim('grim_hide', base='#83705c', dark='#47392f', pale='#ab9880', drain=0.15, mould=0.0, foot=0.0, streak=0.7), Grim('grim_hide', base='#6e5a4e', dark='#3a2d2a', pale='#958070', drain=0.15, mould=0.0, foot=0.0, streak=0.7))
COLD = Paint('lamp', light='#ffb45a', edge='#a8481c')
FACE = Grim('grim_hide', base='#8f8069', dark='#4b3f36', pale='#b9aa8c', drain=0.2, mould=0.0, foot=0.0, streak=0.6)


def which_step(name):
	return 1 if name.endswith('_broken') else 2 if name.endswith('_ruin') else 0


def rib(points, thick, steps=5, broken=0.0):
	"""One great rib: a knob at its root, flat, thin at its end"""
	path = curve(points, steps)
	count = len(path)
	radii = [thick * (1.25 - 0.35 * min(1, k / (count * 0.15)) if k < count * 0.15 else 0.9 * (1 - (0.55 if broken else 0.96) * ((k / (count - 1)) ** 1.9))) for k in range(count)]
	return tube(path, radii, 9, flat=0.66, ridges=0.06, ridge_count=3, jag=broken).rough(thick * 0.10, thick * 3, count)


def vertebrae(path, size, taper=0.6):
	"""A spine along a line, its spikes outward (away from the z axis)"""
	out = []
	path = curve(path, 5)
	long = sum(float(np.linalg.norm(b - a)) for a, b in zip(path, path[1:]))
	many = max(3, int(long / (size * 0.85)))
	for k in range(many):
		at = k / (many - 1) * (len(path) - 1)
		low = min(int(at), len(path) - 2)
		here = path[low] + (path[low + 1] - path[low]) * (at - low)
		s = size * (1 - (1 - taper) * k / many)
		away = unit(vec(here[0], here[1], 0.001))
		way = unit(path[low + 1] - path[low])
		side = unit(np.cross(way, away))
		parts = [ball((0.42 * s, 0.42 * s, 0.36 * s), 1).move(*here), tube([tuple(here), tuple(here + away * s * 0.8 + way * 0.25 * s), tuple(here + away * s * 1.25 + way * 0.15 * s)], [0.2 * s, 0.13 * s, 0.02 * s], 5)]
		parts += [tube([tuple(here), tuple(here + side * each * s * 0.75 + away * 0.15 * s)], [0.18 * s, 0.05 * s], 5) for each in (-1, 1)]
		out += parts
	return out


def skin_between(made, left, right, paint, sag=0.18, bite=0.14, rows=9, columns=6, low=0.0, high=1.0, seed=0):
	"""A hide stretched between two lines and tied to them"""
	r = random.Random(f'skin{seed}')
	pick = lambda line, t: np.array([np.interp(t * (len(line) - 1), range(len(line)), [p[k] for p in line]) for k in range(3)])
	points, lies, faces = [], [], []
	for i in range(rows + 1):
		t = low + (high - low) * i / rows
		a, b = pick(left, t), pick(right, t)
		pull = bite * abs(math.sin(i * math.pi / 2 + 0.5))
		for j in range(columns + 1):
			u = pull + (1 - 2 * pull) * j / columns
			at = a + (b - a) * u
			middle = math.sin(math.pi * u) * (0.7 + 0.3 * math.sin(math.pi * i / rows))
			at = at * (1 - sag * 0.35 * middle * np.array((1, 1, 0))) + vec(0, 0, 0.12 * math.sin(math.pi * u) * (0.5 if i == 0 else -0.5 if i == rows else 0))
			points.append(tuple(at))
			lies.append((u * float(np.linalg.norm(b - a)), t * 6, 0))
	hole = (r.randrange(2, rows - 2), r.randrange(1, columns - 1))
	for i in range(rows):
		for j in range(columns):
			if (i, j) == hole or (i == 0 and r.random() < 0.3):
				continue
			q = i * (columns + 1) + j
			faces.append((q, q + 1, q + columns + 2, q + columns + 1))
	# (its right side is the one away from the middle: the shade of the picture is baked on that side)
	outward = 0.0
	for face in faces:
		p, q, s = (np.array(points[k], float) for k in face[:3])
		outward += float(np.dot(np.cross(q - p, s - p), p * (1, 1, 0)))
	if outward < 0:
		faces = [tuple(reversed(face)) for face in faces]
	made.add(Shape(points, faces, lies, sharp=70), paint)
	made.add(Shape([tuple(np.array(at) * (0.95, 0.95, 1)) for at in points], [tuple(reversed(face)) for face in faces], lies, sharp=70), paint)
	ties = []
	for i in range(1, rows, 2):
		t = low + (high - low) * i / rows
		for line, j in ((left, 0), (right, columns)):
			ties.append(tube([points[i * (columns + 1) + j], tuple(pick(line, t))], 0.025, 4))
	made.add(ties, HEMP)


def wrinkled_face(size=1.0, seed=0, mouth=0.5):
	"""Somebody's face pressed out of a wall: brow, sunk eyes, nose, a mouth open to say it. Looks to -y"""
	r = random.Random(f'face{seed}')
	skull_ = [ball((0.30, 0.20, 0.38), 2), ball((0.20, 0.17, 0.16), 2).move(0, -0.05, -0.27 - 0.08 * mouth)]
	skull_ += [ball((0.13, 0.08, 0.055), 1).turn(0, side * r.uniform(-20, 12), 0).move(side * 0.125, -0.165, 0.09) for side in (-1, 1)]
	skull_ += [ball((0.09, 0.07, 0.07), 1).move(side * 0.17, -0.13, -0.07) for side in (-1, 1)]
	skull_ += [tube([(0, -0.17, 0.07), (0, -0.25, -0.05), (0, -0.19, -0.08)], [0.03, 0.045, 0.03], 5)]
	skin = melded(skull_, 0.028, 360, 2, lumps=0.02, lump_size=0.09, seed=seed)
	hollow = [ball((0.062, 0.05, 0.045), 1).move(side * 0.115, -0.165, 0.015) for side in (-1, 1)] + [ball((0.075, 0.06, 0.05 + 0.08 * mouth), 1).move(0, -0.18, -0.235)]
	return [skin.scale(size)], [each.scale(size) for each in hollow]


def rib_tower(name):
	"""Eighteen metres: the stump of a tower of the city with its arched door and lit windows, in the grip of a spine that bows over it and its ribs"""
	state = which_step(name)
	made = Bleak(name, dense=0.5, reach=1.3, picture=2048 if state < 2 else 1024)
	r = random.Random('rib tower')
	stump = {0: 12.6, 1: 9.4, 2: 2.8}[state]
	profile = [(2.9 + 0.4 * max(0, 1 - z / 1.5) - 0.05 * z, z) for z in np.linspace(0, stump, 13)]
	jagged = lambda u, v: v > 0.80 + 0.16 * math.sin(u * 6.28 + 1) + 0.05 * math.sin(u * 39) or (abs(u - 0.75) < 0.045 and v < 2.5 / stump)
	made.add(shell(profile, 26, jagged, 0.6, 1001 + state), SEA_WALL)
	made.add(tube([(-0.95, -2.95, 0), (-0.95, -2.95, 1.9), (-0.6, -2.98, 2.6), (0, -3.0, 2.95), (0.6, -2.98, 2.6), (0.95, -2.95, 1.9), (0.95, -2.95, 0)], 0.24, 7), SEA_BLOCK)
	made.add(hewn(1.6, 0.1, 2.5, 0.01).move(0, -2.35, 0), COLD if state == 0 else DARK)
	for angle, z in ((-2.3, 4.4), (-0.85, 4.0), (0.7, 4.8), (-1.75, 7.0), (-0.9, 8.4)):
		if z < stump * 0.7:
			x, y = math.cos(angle) * (2.88 - 0.05 * z), math.sin(angle) * (2.88 - 0.05 * z)
			made.add(hewn(0.6, 0.12, 1.1, 0.02).turn(0, 0, math.degrees(angle) + 90).move(x, y, z), COLD if state == 0 else DARK)
			made.add([hewn(0.2, 0.28, 1.3, 0.03).move(side * 0.4, 0, 0).turn(0, 0, math.degrees(angle) + 90).move(x, y, z - 0.1) for side in (-1, 1)], SEA_BLOCK)
	# a spine up its back that bows over the top, and from it, one over the other, the ribs that hold the tower
	back = [(0, 3.9, -0.2), (0, 4.7, 3.6), (0, 4.9, 7.6), (0, 4.0, 11.6), (0, 2.0, 15.0), (0, -1.0, 17.0), (0, -3.4, 16.6)]
	back = back[: {0: 7, 1: 6, 2: 3}[state]]
	made.add(vertebrae(back, 1.5, 0.45), GREAT_BONE)
	made.add(tube(curve(back, 4), [0.62 * (1 - 0.8 * k / (4 * (len(back) - 1))) for k in range(4 * (len(back) - 1) + 1)], 8, ridges=0.12), GREAT_BONE)
	spine = curve([(0, 3.9, -0.2), (0, 4.7, 3.6), (0, 4.9, 7.6), (0, 4.0, 11.6), (0, 2.0, 15.0), (0, -1.0, 17.0), (0, -3.4, 16.6)], 6)
	lines = {}
	pairs = 7
	for k in range(pairs):
		root = spine[round(8 + 21 * k / (pairs - 1))]
		size = (4.2, 4.4, 4.4, 4.2, 3.8, 3.2, 2.3)[k]
		for side in (-1, 1):
			drop = 0.9 + 0.12 * k + r.uniform(-0.2, 0.2)
			x, y, z = root
			middle = y - size * 0.95
			points = [(0, y - 0.1, z), (side * size * 0.72, y - size * 0.12, z + 0.55), (side * size, middle + 0.2, z + 0.1), (side * size * 0.72, middle - size * 0.75, z - drop), (side * (0.5 + 0.3 * (k % 2)), middle - size * 1.0, z - drop * 1.75)]
			short = state == 1 and (k, side) in ((1, 1), (3, -1), (4, 1), (6, 1)) or state == 2
			if state == 2 and k > 2:
				continue
			if short:
				points = points[: 3 if (k + side) % 2 else 4]
			made.add(rib(points, 0.66 - 0.045 * k, 6, 0.5 if short else 0.0), GREAT_BONE)
			lines[k, side] = (curve(points, 6), short)
	# hides sewn from rib to rib
	for k, side, low, high in ((0, 1, 0.22, 0.62), (1, -1, 0.18, 0.70), (2, 1, 0.25, 0.72), (3, -1, 0.30, 0.66), (3, 1, 0.12, 0.46), (4, -1, 0.16, 0.74), (5, 1, 0.15, 0.70)):
		(under, a), (over, b) = lines.get((k, side), (None, True)), lines.get((k + 1, side), (None, True))
		if not a and not b:
			skin_between(made, under, over, SKINS[k % 2], sag=0.25, low=low, high=high, seed=k * 2 + side)
	# sinews hold ribs to the stone, roots of flesh creep up it
	for k in range(10):
		angle = TAU * k / 10 + 0.2
		x, y = math.cos(angle), math.sin(angle)
		if abs(angle - TAU * 0.75) < 0.4:
			continue
		top = stump * r.uniform(0.35, 0.75)
		made.add(tube(curve([(x * 5.0, y * 5.0, -0.4), (x * 3.6, y * 3.6, 0.6), (x * 3.1 + 0.4 * y, y * 3.1 - 0.4 * x, top * 0.6), (x * 3.0, y * 3.0, top)], 4), [0.34, 0.33, 0.31, 0.29, 0.27, 0.25, 0.22, 0.2, 0.17, 0.14, 0.11, 0.07, 0.02], 7, ridges=0.08).rough(0.05, 0.4, k), FLESH)
	if state == 0:
		for k in range(3):
			at = lines[((2, -1), (3, 1), (5, -1))[k]][0][17]
			made.add(chain(tuple(at), (at[0] * 1.05, at[1] * 1.05, at[2] - 2.0), 0.0, 0.2, 0.03), RUST)
			skull_ = melded([ball((0.3, 0.36, 0.33), 2), ball((0.2, 0.22, 0.15), 2).move(0, -0.18, -0.28)], 0.05, 200, 1)
			made.add(skull_.move(at[0] * 1.05, at[1] * 1.05, at[2] - 2.3), GREAT_BONE)
	if state:
		wide = 7.5 if state == 1 else 9.0
		made.add(heap(wide, wide, 0.8 if state == 1 else 1.7, 1010 + state, lumps=0.5), SEA_BLOCK(size=0.5))
		rubble(made, 24 if state == 1 else 46, (-4.2, 4.2), (-4.4, 3.8), SEA_BLOCK, (0.25, 1.0), 0.6 if state == 1 else 1.4, 2)
		for k in range(3 if state == 1 else 7):
			angle = r.uniform(0, TAU)
			x, y = r.uniform(-2.6, 2.6), r.uniform(-3.8, 1.5)
			made.add(rib([(0, 0, 0), (1.6, 0, 1.1), (3.4, 0, 1.2), (5.0, 0, 0.2)], 0.42, 4, 0.4).turn(r.uniform(-20, 20), 0, math.degrees(angle)).move(x - math.cos(angle) * 2.2, y - math.sin(angle) * 2.2, 0.5), GREAT_BONE)
	return made


def bone_wall(name):
	"""Six metres of the first ring: the old harbour wall 3 high, ribs grown over it to 6.5, long bones woven between, hides, spikes outward"""
	state = which_step(name)
	made = Bleak(name, dense=0.75, reach=0.8, picture=1024)
	r = random.Random('bone wall')
	top = {0: broken_top(3.4, 2.4, 1020), 1: broken_top(2.8, 0.8, 1021), 2: broken_top(1.3, 0.4, 1022)}[state]
	made.add(battered((-3, 0), (3, 0), 1.5, 3, top, 0.25, 1023), SEA_WALL)
	lines = []
	for k in range(6):
		x = -2.5 + k
		if state == 1 and k in (2, 3) or state == 2 and k in (1, 2, 4):
			continue
		lean = r.uniform(-0.25, 0.25)
		points = [(x, 0.95, -0.2), (x + lean * 0.3, 1.25, 2.4), (x + lean, 0.6, 4.6), (x + lean * 1.2, -1.0, 6.2 + 0.4 * (k % 2))]
		if state == 2:
			points = points[:3]
		made.add(rib(points, 0.30, 5, 0.4 if state == 2 else 0), GREAT_BONE)
		lines.append(curve(points, 5))
	if state < 2:
		for z, y in ((3.3, 1.12), (4.3, 0.85)):
			for a, b in ((-3, 3),) if state == 0 else ((-3, -1.2), (1.6, 3)):
				made.add(tube(curve([(a, y, z), ((a + b) / 2, y - 0.08, z + 0.1), (b, y, z)], 4), 0.13, 7).rough(0.03, 0.4, int(z)), GREAT_BONE)
		for k in (0, 3):
			if k + 1 < len(lines) and abs(lines[k][0][0] - lines[k + 1][0][0]) < 1.2:
				skin_between(made, lines[k], lines[k + 1], SKINS[k % 2], low=0.42, high=0.86, columns=4, seed=k + 30)
	for k in range(9 if state < 2 else 4):
		x = -2.75 + 5.5 * k / 8
		if state == 1 and 0.8 > x > -0.9:
			continue
		z = r.uniform(0.5, 1.6)
		made.add(tube(curve([(x, -0.6, z), (x + 0.05, -1.5, z + 0.35), (x + r.uniform(-0.2, 0.2), -2.3, z + 1.15)], 4), [0.17, 0.165, 0.155, 0.14, 0.12, 0.10, 0.07, 0.04, 0.008], 7), GREAT_BONE)
	for k in range(4):
		x = r.uniform(-2.6, 2.6)
		made.add(tube(curve([(x, -1.4, -0.1), (x + 0.1, -0.95, 0.6), (x - 0.2, -0.85, 1.5), (x + 0.3, -0.75, 2.2)], 3), [0.22, 0.21, 0.19, 0.17, 0.15, 0.12, 0.09, 0.05, 0.015], 7, ridges=0.08).rough(0.04, 0.4, k), FLESH)
	if state:
		made.add(heap(5.6, 4.2, 0.6 if state == 1 else 0.9, 1025, lumps=0.5).move(-0.2, -0.3, 0), SEA_BLOCK(size=0.5))
		rubble(made, 16 if state == 1 else 30, (-2.7, 2.7), (-2.4, 1.8), SEA_BLOCK, (0.22, 0.8), 0.6, 2)
		made.add([rib([(0, 0, 0), (1.0, 0, 0.6), (2.2, 0, 0.6), (3.0, 0, 0.1)], 0.25, 4, 0.3).turn(0, 0, a).move(x, y, 0.45) for a, x, y in ((20, -1.6, -1.2), (160, 1.8, -0.4))], GREAT_BONE)
	return made


def sea_door(name):
	"""
	The door to the sea: two jaws of a whale from the water up, 11 high, the way between them 6 wide, a lattice of thigh bones in it (node `lattice`, clip
	`open`: up), the old harbour gate's stone at its feet. `_ruin`: the jaws down
	"""
	ruined = name.endswith('_ruin')
	made = Bleak(name, dense=0.6, reach=1.0, picture=2048 if not ruined else 1024)
	r = random.Random('sea door')
	for side in (-1, 1):
		tall = 4.6 if not ruined else 2.8 - side * 0.8
		made.add(stub((side * 4.4 - 1.35, 0), (side * 4.4 + 1.35, 0), 2.6, broken_top(tall, tall * 0.7, 1030 + side), None, 1031 + side), SEA_WALL)
		made.add(hewn(3.2, 3.1, 0.6, 0.08).move(side * 4.4, 0, 0), SEA_BLOCK)
		points = [(side * 3.6, -0.9, -0.2), (side * 5.0, -1.2, 3.4), (side * 4.7, -1.0, 7.0), (side * 2.8, -0.9, 9.8), (side * -0.3, -0.9, 11.2 + 0.4 * side)]
		if ruined:
			points = points[:3] if side < 0 else [points[0], (side * 4.6, -1.1, 1.8), points[1]]
		made.add(rib(points, 0.85, 6, 0.8 if ruined else 0), GREAT_BONE)
		line = curve(points, 6)
		if not ruined:
			for k in range(4, len(line) - 1, 2):
				at = line[k]
				inward = unit(vec(-side * 1.0, 0, -0.25 - 0.6 * k / len(line)))
				made.add(tube([tuple(at), tuple(at + inward * 0.7 + vec(0, -0.12, 0)), tuple(at + inward * 1.35 + vec(0, -0.05, -0.1))], [0.2, 0.13, 0.01], 6), GREAT_BONE)
		for k in range(4):
			y = -1.6 + r.uniform(-0.3, 0.3)
			x = side * r.uniform(3.2, 5.6)
			made.add(tube(curve([(x, y, -0.1), (x + 0.1, -1.4, 1.2), (x - 0.2, -1.4, 2.6), (x + 0.2, -1.3, 3.6)], 3), [0.3, 0.29, 0.27, 0.24, 0.2, 0.16, 0.12, 0.07, 0.02], 7, ridges=0.08).rough(0.05, 0.4, k), FLESH)
	if not ruined:
		made.node('lattice', (0, 0, 0))
		bars = []
		for k in range(8):
			x = -2.85 + 5.7 * k / 7
			high = 8.2 - 0.32 * abs(x) ** 1.8
			bars.append(tube(curve([(x, 0, 0.1), (x + 0.06, 0.05, high * 0.5), (x, 0, high)], 4), [0.05, 0.13, 0.14, 0.14, 0.15, 0.14, 0.14, 0.14, 0.17], 7).rough(0.03, 0.4, k))
		for z in (1.3, 3.1, 4.9, 6.5):
			bars.append(tube(curve([(-2.95, -0.16, z), (0, -0.2, z + 0.12), (2.95, -0.16, z)], 5), 0.13, 7).rough(0.03, 0.4, int(z * 9)))
		made.add(bars, GREAT_BONE, node='lattice')
		made.add([joined(lashing((-2.85 + 5.7 * k / 7, -0.08, z), 0.2, turns=2, thick=0.03, seed=k)) for k in range(8) for z in (1.3, 4.9)], HEMP, node='lattice')
		made.clip('open', lattice=[(0, (0, 0, 0), (0, 0, 0)), (0.6, (0, 0, 0), (0, 0, 0.3)), (3.5, (0, 0, 0), (0, 0, 7.4))])
		skull_ = melded([ball((0.9, 1.1, 0.8), 3), ball((0.55, 1.2, 0.42), 3).move(0, -1.1, -0.45), ball((0.3, 0.3, 0.22), 2).move(-0.55, -0.6, 0.25), ball((0.3, 0.3, 0.22), 2).move(0.55, -0.6, 0.25)], 0.10, 900, 2)
		made.add(skull_.move(0, -1.2, 11.2), GREAT_BONE)
		made.add([ball((0.24, 0.2, 0.2), 2).move(side * 0.52, -2.0, 11.2) for side in (-1, 1)], COLD)
	else:
		rubble(made, 50, (-5.8, 5.8), (-3.2, 2.4), SEA_BLOCK, (0.3, 1.1), 0.9, 2)
		for a, x, y in ((15, -2.6, -1.8), (170, 2.6, -1.0), (60, 0, 0.8)):
			made.add(rib([(0, 0, 0), (1.8, 0, 1.0), (3.8, 0, 1.0), (5.4, 0, 0.2)], 0.6, 4, 0.5).turn(0, 0, a).move(x, y, 0.4), GREAT_BONE)
	return made


def bone_pen(name):
	"""Where he keeps the living: 7 by 6, ribs that bend inwards over the edge, 3 high, blankets and bowls in it; `_open`: its side torn down"""
	opened = name.endswith('_open')
	made = Bleak(name, dense=0.85, reach=0.6, picture=1024)
	r = random.Random('bone pen')
	made.add(heap(8.4, 7.4, 0.12, 1040), MIRE)
	places = [(-3.5 + 7 * k / 9, -3.0, 0, -1) for k in range(10)] + [(3.5, -3 + 6 * k / 8, 1, 0) for k in range(1, 8)] + [(3.5 - 7 * k / 9, 3.0, 0, 1) for k in range(10)] + [(-3.5, 3 - 6 * k / 8, -1, 0) for k in range(1, 8)]
	for k, (x, y, ox, oy) in enumerate(places):
		if opened and oy == -1 and 2 < k < 8:
			continue
		if not opened and oy == -1 and k in (4, 5):
			continue
		tall = r.uniform(2.7, 3.4)
		made.add(rib([(x, y, -0.1), (x + ox * 0.35, y + oy * 0.35, tall * 0.45), (x + ox * 0.15, y + oy * 0.15, tall * 0.8), (x - ox * 0.5, y - oy * 0.5, tall)], 0.13, 4), GREAT_BONE)
	for z in (0.7, 1.7):
		for (ax, ay), (bx, by) in (((-3.6, -3.1), (-0.8, -3.1)), ((0.8, -3.1), (3.6, -3.1)), ((3.7, -3), (3.7, 3)), ((3.6, 3.1), (-3.6, 3.1)), ((-3.7, 3), (-3.7, -3))):
			if opened and ay == by == -3.1:
				continue
			made.add(tube(curve([(ax, ay, z), ((ax + bx) / 2, (ay + by) / 2, z + 0.06), (bx, by, z)], 4), 0.06, 6).rough(0.02, 0.4, int(ax * 3 + z)), GREAT_BONE)
	gate = [tube([(x, 0, 0.1), (x, 0.03, 2.5)], [0.07, 0.06], 6) for x in np.linspace(0.05, 1.45, 5)] + [tube([(0, -0.06, z), (1.5, -0.06, z)], 0.06, 6) for z in (0.5, 1.4, 2.2)]
	made.add([(each.move(-0.75, -3.05, 0) if not opened else each.turn(-84, 0, 14).move(-1.6, -4.6, 0.2)) for each in gate], GREAT_BONE)
	if not opened:
		made.add(chain((0.6, -3.15, 1.4), (0.95, -3.1, 1.2), 0.1, 0.1, 0.018), RUST)
	for k in range(6):
		x, y = r.uniform(-2.6, 2.6), r.uniform(-2.0, 2.3)
		long = 1.1
		made.add(cloth(lambda u, v, x=x, y=y, k=k: (x + (u - 0.5) * 0.9 * math.cos(k) - (v - 0.5) * long * math.sin(k), y + (u - 0.5) * 0.9 * math.sin(k) + (v - 0.5) * long * math.cos(k), 0.14 + 0.06 * abs(math.sin(u * 5 + v * 4 + k))), 0.9, long, 5, 6), Paint('cloth', base=('#6d6458', '#5a6468', '#75604f')[k % 3], wide=0.9, tall=long, torn=0.6, holes=0.5, dirt=1.0))
	from parts import barrel

	put(made, barrel(0.8, 0.3), (-2.9, 2.2, 0.08))
	made.add([turned([(0.05, 0), (0.12, 0.04), (0.15, 0.1), (0.0, 0.05)], 8).move(r.uniform(-2.6, 2.6), r.uniform(-2.2, 2.2), 0.12) for _ in range(5)], WOOD)
	return made


def promise_wall(name):
	"""The Hall of Promises: six metres of a wall of faces, 8 high, each open-mouthed, between ribs; light behind some of the mouths. `_ruin`"""
	ruined = name.endswith('_ruin')
	made = Bleak(name, dense=0.8, reach=0.5, picture=2048 if not ruined else 1024)
	r = random.Random('promises')
	high = 7.6
	made.add(stub((-3, 0.2), (3, 0.2), 0.7, (lambda s: high) if not ruined else broken_top(2.8, 0.8, 1050), 6 if not ruined else None, 1051), FLESH)
	row = 0
	z = 0.5
	while z < high - 0.3:
		size = 1.35 - 0.05 * row
		count = 6 if row % 2 else 7
		for k in range(count):
			x = (k - (count - 1) / 2) * 6 / 7
			if ruined and z > 0.8 + 1.8 * abs(x + 1) / 3 or abs(x) > 2.75:
				continue
			skin, hollow = wrinkled_face(size * r.uniform(0.92, 1.1), row * 10 + k, r.uniform(0.2, 1.0))
			tilt = (r.uniform(-8, 8), r.uniform(-16, 16), r.uniform(-14, 14))
			at = (x + r.uniform(-0.05, 0.05), -0.18, z)
			made.add([each.turn(*tilt).move(*at) for each in skin], FACE, r.choice((None, '#e8dccb', '#cfc0b8', '#b9b0a4')))
			made.add([each.turn(*tilt).move(*at) for each in hollow], COLD if (row * 7 + k) % 9 == 0 and not ruined else DARK)
		z += 0.93
		row += 1
	for x in (-3.0, 0.0, 3.0):
		points = [(x, -0.35, -0.2), (x, -0.95, 3.0), (x, -0.8, 6.0), (x, 0.4, 8.6)]
		if ruined:
			points = points[:3] if x < 0 else [points[0], (x, -0.7, 1.2), (x, -0.9, 2.2)]
		if x == 0 and not ruined:
			continue
		made.add(rib(points, 0.36, 5, 0.4 if ruined else 0), GREAT_BONE)
	if ruined:
		made.add(heap(5.8, 3.8, 0.9, 1052, lumps=0.5).move(0, -0.5, 0), FLESH)
		rubble(made, 14, (-2.8, 2.8), (-2.4, 1.2), SEA_BLOCK, (0.2, 0.7), 0.7, 2)
		for k in range(7):
			skin, hollow = wrinkled_face(1.25, 90 + k, r.uniform(0.2, 1))
			tilt = (r.uniform(-90, -40), r.uniform(-30, 30), r.uniform(0, 360))
			at = (r.uniform(-2.5, 2.5), r.uniform(-2.2, -0.6), r.uniform(0.4, 0.9))
			made.add([each.turn(*tilt).move(*at) for each in skin], FACE)
			made.add([each.turn(*tilt).move(*at) for each in hollow], DARK)
	return made


def house_door(kind, seed=0):
	"""A door of the lands he took, 1.1 wide and 2.2 high, standing on 0, looking to -y: (shape, paint)"""
	wide, high = 1.1, 2.2
	leaf = boards(wide, high, 5, 0.08, 1060 + seed, uneven=0.0)
	iron = [beam((-wide / 2 + 0.05, -0.06, z), (wide / 2 - 0.12, -0.06, z), 0.03, 0.09) for z in (0.4, 1.75)] + [hoop(0.08, 0.018, (wide * 0.33, -0.09, 1.05), 5, 10, tilt=(90, 0, 0))]
	paint = {'harbor': HARBOR_BLUE, 'farm': BOARDS, 'moth': Grim('grim_wood', base='#8f818c', dark='#4c424f', pale='#b9abb4', grey=0.3, drain=0.2), 'kiln': Grim('grim_wood', base='#7a4636', dark='#3f2620', pale='#a56a4e', grey=0.2, drain=0.15), 'wind': Grim('grim_wood', base='#8a7448', dark='#4c3f2b', pale='#b59c68', grey=0.3, drain=0.15)}[kind]
	frame = [beam((x, 0, 0), (x, 0, high + 0.08), 0.14, 0.16) for x in (-wide / 2 - 0.07, wide / 2 + 0.07)] + [beam((-wide / 2 - 0.16, 0, high + 0.1), (wide / 2 + 0.16, 0, high + 0.1), 0.16, 0.14)]
	panes = []
	if kind == 'moth':
		panes = [(hoop(0.26, 0.03, (0, -0.07, 1.5), 5, 14, tilt=(90, 0, 0)), Paint('brass', base='#8f8468', dark='#4c4638', pale='#b8ac8c'))]
	if kind == 'kiln':
		panes = [(ball((0.07, 0.04, 0.07), 1).move(x, -0.06, z), BLACK) for x in (-0.36, 0, 0.36) for z in (0.2, 0.8, 1.4, 2.0)]
	return [*((each, paint) for each in leaf), *((each, WOOD) for each in frame), *((each, BLACK) for each in iron), *panes]


def throne_of_doors(name):
	"""What he sits on: a seat of house doors laid on each other, a fan of them behind it, 6 high, every people's. No two alike. `_ruin`: thrown down"""
	ruined = name.endswith('_ruin')
	made = Bleak(name, dense=0.95, reach=0.55, picture=2048 if not ruined else 1024)
	r = random.Random('doors')
	kinds = ('harbor', 'farm', 'kiln', 'moth', 'wind')

	def lay(kind, seed, size, turn, at):
		for shape, paint in house_door(kind, seed):
			made.add(shape.scale(size).turn(*turn).move(*at), paint)

	if not ruined:
		for k in range(4):
			made.add(hewn(6.4 - 1.15 * k, 4.8 - 0.8 * k, 0.28, 0.05).rough(0.02, 0.5, k).move(0, 0.25 * k - 0.2, 0.26 * k), SEA_BLOCK)
		# lying: steps and the seat
		for k in range(5):
			lay(kinds[k], k, 1.0, (-90, 0, 90 + r.uniform(-4, 4)), (1.1, -0.55, 1.18 + 0.15 * k))
		# standing: two rows fanned out behind
		for row, (count, spread_, y, z, size) in enumerate(((5, 30, 0.85, 1.0, 1.25), (6, 21, 1.35, 1.1, 1.75))):
			for k in range(count):
				tilt = (k - (count - 1) / 2) * spread_
				up = vec(math.sin(math.radians(tilt)), 0, math.cos(math.radians(tilt)))
				lay(kinds[(k * 2 + row) % 5], row * 9 + k, size, (0, tilt, 0), tuple(vec(0, y - 0.05 * (k % 2), z) + up * (0.55 + 0.35 * row)))
		for side in (-1, 1):
			lay(kinds[side + 2], 30 + side, 0.62, (0, 0, 90 * side), (side * 0.95, -0.55, 1.35))
			made.add(rib([(side * 1.9, 0.9, 0.6), (side * 3.3, 0.6, 2.6), (side * 3.4, 0.2, 5.0), (side * 2.3, -0.5, 6.6)], 0.26, 5), GREAT_BONE)
		made.point('seat', (0, -0.5, 1.95))
		made.point('bone', (0, -3.4, 0.05))
	else:
		made.add(heap(6.6, 5.2, 1.0, 1070, lumps=0.6), SEA_BLOCK(size=0.5))
		rubble(made, 24, (-3.2, 3.2), (-2.8, 2.2), SEA_BLOCK, (0.25, 0.8), 0.9, 2)
		for k in range(10):
			lay(kinds[k % 5], k, r.uniform(1.0, 1.6), (r.uniform(-115, -50), r.uniform(-25, 25), r.uniform(0, 360)), (r.uniform(-1.8, 1.8), r.uniform(-1.6, 1.4), r.uniform(0.5, 1.2)))
	return made


def bone_stair(name):
	"""A stair of the old terraces, 4 wide, 3.2 up, ribs along it like a rail: its top toward +y"""
	made = Bleak(name, dense=0.75, reach=0.6, picture=1024)
	r = random.Random('bone stair')
	for k in range(12):
		if k == 7:
			made.add(hewn(1.7, 0.52, 3.2 * (k + 1) / 12, 0.03).move(-0.9, -2.6 + 0.42 * k, 0), SEA_BLOCK)
			continue
		made.add(hewn(3.7, 0.52, 3.2 * (k + 1) / 12, 0.03).rough(0.015, 0.6, k).move(0, -2.6 + 0.42 * k, 0), SEA_BLOCK)
	for side in (-1, 1):
		for k in range(6):
			y = -2.5 + 0.92 * k
			z = max(0, 3.2 * (y + 2.6) / 5.0)
			tall = r.uniform(2.4, 3.3)
			made.add(rib([(side * 2.0, y, z * 0.4 - 0.1), (side * 2.5, y, z + tall * 0.45), (side * 2.2, y, z + tall * 0.8), (side * 1.3, y, z + tall)], 0.17, 4, 0.2 if k == 3 else 0), GREAT_BONE)
		made.add(tube(curve([(side * 2.15, -2.8, 0.0), (side * 2.2, -0.5, 1.5), (side * 2.15, 2.3, 3.3)], 4), [0.24, 0.23, 0.22, 0.2, 0.2, 0.19, 0.18, 0.16, 0.1], 7, ridges=0.08).rough(0.04, 0.4, side), FLESH)
	return made


def bone_arch(name):
	"""An arch of the old city, 5 wide and 7 high, a lamp still on it, ribs through it and hide over it"""
	made = Bleak(name, dense=0.75, reach=0.7, picture=1024)
	outline = [(-3.6, 0), (-1.9, 0), (-1.9, 2.9), (-1.35, 4.2), (0, 4.8), (1.35, 4.2), (1.9, 2.9), (1.9, 0), (3.6, 0), (3.6, 3.8), (3.2, 4.2), (3.1, 5.5), (1.9, 6.3), (0.6, 6.0), (-0.8, 6.9), (-2.4, 6.6), (-3.6, 5.8)]
	made.add(facade(outline, 1.2), SEA_WALL)
	made.add(tube([(x, -0.66, z) for x, z in ((-2.0, 0), (-2.0, 2.9), (-1.42, 4.25), (0, 4.9), (1.42, 4.25), (2.0, 2.9), (2.0, 0))], 0.22, 7), SEA_BLOCK)
	for x, lean in ((-2.9, 0.3), (-0.6, -0.2), (1.2, 0.2), (3.0, -0.3)):
		made.add(rib([(x + lean, 1.6, -0.2), (x + lean * 0.5, 1.9, 3.6), (x, 0.8, 6.8), (x - lean, -1.5, 7.6)], 0.3, 5), GREAT_BONE)
	for shape, paint in lantern(0.8, 0.24):
		made.add(shape.move(0.0, -1.0, 3.55), paint if paint.kind != 'lamp' else DARK)
	made.add(tube([(0, -0.6, 4.75), (0, -1.0, 4.7), (0, -1.0, 4.3)], 0.04, 5), BLACK)
	rubble(made, 12, (-3.6, 3.6), (-1.8, 1.8), SEA_BLOCK, (0.2, 0.6), 0.0, 1)
	for part in made.parts[-12:]:
		if abs(float(part['shape'].points[:, 0].mean())) < 1.6:
			part['shape'] = part['shape'].move(0, 2.2, 0)
	return made


def street_sign(name):
	"""A street sign of the old city on its iron post, bent, a fish and a rope cut on its boards, the lamp over it out, a rib grown through it"""
	made = Bleak(name, dense=1.7, reach=0.3, picture=512)
	made.add(tube(curve([(0, 0, -0.1), (0.03, 0, 1.4), (0.18, 0, 2.7), (0.42, 0, 3.4)], 3), [0.08, 0.06, 0.055, 0.05, 0.05, 0.045, 0.045, 0.04, 0.04, 0.035], 7), BLACK)
	made.add(turned([(0.2, 0), (0.18, 0.12), (0.10, 0.2), (0.07, 0.4)], 9), BLACK)
	for z, way, turn in ((2.35, 1, 6), (1.95, -1, -9)):
		plate = [flat([(0, -0.16), (1.05, -0.16), (1.2, 0), (1.05, 0.16), (0, 0.16)], 0.05, 0.01)]
		if way < 0:
			plate = [Shape(each.points * (-1, 1, 1), [tuple(reversed(face)) for face in each.faces], each.lies) for each in plate]
		fish = [ball((0.16, 0.02, 0.065), 1).move(way * 0.5, -0.035, 0), flat([(0, 0), (0.12, 0.07), (0.12, -0.07)], 0.02).move(way * 0.62, -0.035, 0)] if way > 0 else [hoop(0.07 + 0.03 * k, 0.012, (way * 0.55, -0.03, 0), 4, 12, tilt=(90, 0, 0)) for k in range(2)]
		made.add([each.turn(0, turn, 0).move(0.12, -0.05, z) for each in plate], HARBOR_BLUE)
		made.add([each.turn(0, turn, 0).move(0.12, -0.05, z) for each in fish], Paint('plain', base='#c9c0a8', size=0.2))
	for shape, paint in lantern(0.5, 0.15):
		made.add(shape.move(0.45, 0, 2.85), paint if paint.kind != 'lamp' else DARK)
	made.add(rib([(-0.35, 0.3, -0.1), (-0.5, 0.1, 1.0), (-0.1, -0.2, 2.1), (0.7, -0.1, 2.6)], 0.09, 5), GREAT_BONE)
	weeds(made, [(0.2, 0.15), (-0.2, -0.1)], long=0.35)
	return made


def sewer_mouth(name):
	"""Where the city's sewer comes out under the quay: an arch 3 wide, 2.8 high, its grate (node `grate`, clip `open`), black in it"""
	made = Bleak(name, dense=0.9, reach=0.6, picture=1024)
	outline = [(-3, 0), (-1.4, 0), (-1.4, 1.5), (-1.0, 2.4), (0, 2.8), (1.0, 2.4), (1.4, 1.5), (1.4, 0), (3, 0), (3, 4.0), (-3, 4.0)]
	made.add(facade(outline, 1.6), WET_WALL)
	made.add(hewn(6.0, 1.9, 0.3, 0.05).move(0, 0, 3.95), SEA_BLOCK)
	made.add(tube([(x, -0.85, z) for x, z in ((-1.5, 0), (-1.5, 1.5), (-1.07, 2.47), (0, 2.9), (1.07, 2.47), (1.5, 1.5), (1.5, 0))], 0.18, 7), SEA_BLOCK)
	made.add(hewn(2.7, 0.1, 2.6, 0.01).move(0, 0.7, 0), DARK)
	made.node('grate', (-1.4, -0.5, 0))
	bars = [tube([(x, -0.5, 0.05), (x, -0.5, 2.75 - 0.75 * (abs(x) / 1.4) ** 2.2)], 0.045, 6) for x in np.linspace(-1.2, 1.2, 7)] + [tube([(-1.35, -0.5, z), (1.35, -0.5, z)], 0.045, 6) for z in (0.5, 1.4)]
	made.add(bars, RUST, node='grate')
	made.clip('open', grate=[(0, (0, 0, 0)), (1.8, (0, 0, 78))])
	for k in range(5):
		twig(made, (-1.6 + 0.8 * k, -0.9, 3.9), (0.05, -0.1, -1), 1.0, 'hanging_root' if k % 2 else 'dead_ivy', roll=0.4 * k)
	return made


THINGS = {
	**{f'rib_tower{each}': rib_tower for each in STEPS}, **{f'bone_wall{each}': bone_wall for each in STEPS}, 'sea_door': sea_door, 'sea_door_ruin': sea_door,
	'bone_pen': bone_pen, 'bone_pen_open': bone_pen, 'promise_wall': promise_wall, 'promise_wall_ruin': promise_wall, 'throne_of_doors': throne_of_doors,
	'throne_of_doors_ruin': throne_of_doors, 'bone_stair': bone_stair, 'bone_arch': bone_arch, 'street_sign': street_sign, 'sewer_mouth': sewer_mouth,
}
