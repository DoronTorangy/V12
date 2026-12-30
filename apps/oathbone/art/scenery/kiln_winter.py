"""The kiln mountains themselves: basalt, what the fire left of the rock, snow, ice, trees that died standing, a king nobody dug out"""
import math

import numpy as np

from kit import Thing
from kiln_stuffs import ASH, BASALT, ICE, SNOW, heap, icicles, mask, snow_cap
from paints import Paint
from shapes import TAU, ball, curve, hewn, hoop, melded, pillar, rock, tube, turned, vec

SNOWY_BASALT = BASALT(over={'snow': 0.6})
DRIFT = Paint('plain', base='#cfdcf1', dark='#93a8d6', pale='#f6faff', size=0.55, grain=(2.5, 0.7, 1), relief=0.05, wear=0.8)
DEAD_BARK = Paint('bark', base='#7c6f80', dark='#443b54', pale='#b9acb4', size=0.12, deep=0.03, over={'snow': 0.35})
BURNT_BARK = Paint('bark', base='#5a4a52', dark='#2f2834', pale='#94838a', size=0.12, deep=0.035, over={'ash': 0.35})
LAVA = Paint('lava', base='#5b4f5c', dark='#352d3a', pale='#93858c', low='#c4340c', high='#ff7f1c')


# ------------------------------------------------------------------ rock

# each column: where, how wide, how high
COLUMNS = {
	'1': [
		(0.0, 0.5, 0.72, 4.6), (1.2, 0.7, 0.68, 3.9), (-1.2, 0.8, 0.70, 3.7), (0.55, -0.55, 0.66, 3.4), (-0.75, -0.45, 0.68, 2.8), (1.8, -0.35, 0.62, 2.5),
		(2.3, 0.9, 0.62, 2.0), (-2.1, 0.0, 0.64, 1.9), (0.0, -1.6, 0.60, 1.6), (1.25, -1.45, 0.60, 1.1), (-1.35, -1.4, 0.58, 0.8), (-2.4, 1.1, 0.6, 1.2),
	],
	'2': [
		(0.0, 0.3, 0.62, 2.7), (1.05, 0.45, 0.58, 2.1), (-0.95, 0.55, 0.58, 1.9), (0.5, -0.6, 0.56, 1.5), (-0.55, -0.55, 0.55, 1.1), (1.55, -0.4, 0.52, 0.8),
		(-1.55, -0.3, 0.52, 0.6),
	],
	'3': [
		(0.0, 0.1, 0.56, 1.15), (0.95, 0.25, 0.52, 0.75), (-0.9, 0.15, 0.54, 0.6), (0.3, -0.8, 0.5, 0.42), (-0.6, -0.75, 0.48, 0.28), (1.2, -0.65, 0.46, 0.25),
	],
}


def basalt(name):
	"""Columns as the rock broke when it cooled: `_1` 4.6 high, `_2` 2.7, `_3` steps one may sit on"""
	made = Thing(name, reach=0.9)
	r = made.r
	for k, (x, y, radius, high) in enumerate(COLUMNS[name[-1]]):
		column = pillar(r.choice((5, 6, 6)), radius, high, k + 20 * int(name[-1]), 0.97, 0.12, 0.06)
		made.add(column.turn(-y * 2.0, x * 2.0, 0).move(x, y, -0.05), SNOWY_BASALT)
	for k in range(5):
		angle, far = r.uniform(0, TAU), 0.9 + 0.45 * len(COLUMNS[name[-1]]) ** 0.5
		stump = pillar(6, 0.36, r.uniform(0.7, 1.3), 90 + k, 0.97, 0.08, 0.05).turn(88, 0, r.uniform(0, 180))
		made.add(stump.move(math.cos(angle) * far, math.sin(angle) * far * 0.8, 0.2), SNOWY_BASALT)
	return made


LAVA_ROCKS = {'1': (1.7, 1.4, 1.15), '2': (1.05, 0.95, 0.85), '3': (0.6, 0.55, 0.42)}


def lava_rock(name):
	"""Rock the fire is still in"""
	kind = int(name[-1])
	size = LAVA_ROCKS[name[-1]]
	made = Thing(name, reach=0.6, dense=1.2)
	r = made.r
	stuff = glowing_rock(size[0])
	made.add(rock(size, 30 + kind, triangles=(700, 420, 240)[kind - 1], rough=0.07), stuff)
	for k in range((5, 3, 2)[kind - 1]):
		angle = r.uniform(0, TAU)
		small = size[0] * r.uniform(0.2, 0.36)
		made.add(
			rock((small, small * 0.85, small * 0.7), 50 + k + kind, triangles=70).move(math.cos(angle) * size[0] * 1.05, math.sin(angle) * size[1] * 1.05, 0),
			stuff,
		)
	return made


def glowing_rock(size):
	"""Cracks as far apart as the rock is big"""
	return LAVA(size=0.75 + size * 0.35)


# ------------------------------------------------------------------ snow and ice


def snow_drift(name):
	"""What the wind has laid down, steep on its lee: `_1` 4.4 long, `_2` 2.6"""
	big = name.endswith('1')
	made = Thing(name, reach=0.9)
	parts = [
		ball((1.5, 0.8, 0.95), 3).move(-0.3, 0.1, 0.0), ball((1.1, 0.7, 0.72), 3).move(1.1, 0.25, -0.03), ball((0.9, 0.55, 0.52), 3).move(-1.5, -0.05, -0.02),
		ball((0.9, 0.7, 0.42), 3).move(0.2, -0.55, -0.02),
	]
	if not big:
		parts = [ball((0.95, 0.62, 0.72), 3), ball((0.75, 0.5, 0.48), 3).move(0.75, 0.15, -0.02), ball((0.6, 0.45, 0.34), 3).move(-0.7, -0.2, -0.02)]
	drift = melded(parts, 0.07, 900 if big else 520, smooth=6, lumps=0.09, lump_size=0.55, seed=3 if big else 5)

	def blown(points):
		# (its crest leans over its lee)
		points[:, 1] += np.maximum(points[:, 2], 0) ** 1.5 * 0.8
		points[:, 2] += np.sin(points[:, 1] * 9 + points[:, 0] * 2.2) * 0.028 * (points[:, 2] > 0.05)
		return points

	made.add(drift.bent(blown), DRIFT)
	r = made.r
	for k in range(4 if big else 2):
		x = r.uniform(-1.6, 1.6) if big else r.uniform(-0.9, 0.9)
		made.add(heap(0.45, 0.36, 0.2, 20 + k).move(x, -0.95 + r.uniform(-0.15, 0.1), -0.03), DRIFT)
	for k in range(3 if big else 2):
		x = (-0.9, 0.5, 1.5)[k] if big else (-0.4, 0.6)[k]
		made.add(rock((0.32, 0.26, 0.3), 70 + k, triangles=60).move(x, -0.72 + 0.2 * k, 0), SNOWY_BASALT)
	return made


def icicles_on_a_ledge(name):
	"""A ledge of rock 3.4 wide with the winter hanging from it, some of it down to the ground"""
	made = Thing(name, reach=0.6)
	r = made.r
	made.add(
		melded(
			[
				rock((2.1, 1.05, 0.5), 3, triangles=900, flat_foot=False).move(0, 0.1, 2.25), rock((0.7, 0.75, 1.4), 4, triangles=900).move(-1.15, 0.55, 0),
				rock((0.75, 0.7, 1.3), 5, triangles=900).move(1.05, 0.6, 0),
			],
			0.07, 1000, smooth=1, sharp=36,
		),
		SNOWY_BASALT,
	)
	made.add(icicles(r, (-1.15, -0.34, 2.05), (1.15, -0.34, 2.05), 12, 1.5, 0.10), ICE)
	made.add(icicles(r, (-1.1, 0.0, 2.0), (1.2, 0.0, 2.0), 9, 1.9, 0.11), ICE)
	for x, low, high in ((-0.35, 0.0, 2.1), (0.62, 0.0, 2.05)):
		made.add(tube([(x, -0.2, low), (x, -0.2, 0.5), (x + 0.02, -0.18, 1.2), (x, -0.16, high)], [0.2, 0.09, 0.07, 0.17], 7, caps=(False, False)), ICE)
	for k in range(6):
		made.add(tube([(-1.1 + k * 0.42, -0.35, -0.02), (-1.1 + k * 0.42, -0.35, r.uniform(0.15, 0.4))], [0.11, 0.01], 6, caps=(False, False)), ICE)
	made.add(snow_cap(2.3, 0.95, 0.26, 4).move(0, 0.15, 2.5), SNOW)
	made.add(snow_cap(2.4, 0.9, 0.2, 6).move(0.2, 0.35, -0.03), SNOW)
	return made


# ------------------------------------------------------------------ trees


def boughs(r, at, way, long, thick, depth, out):
	"""A bough and what goes out from it: (points, radii) into `out`, the thick ones first"""
	points = [vec(*at)]
	way = vec(*way)
	steps = 4
	for _ in range(steps):
		way = way + vec(r.uniform(-0.28, 0.28), r.uniform(-0.28, 0.28), r.uniform(-0.12, 0.22))
		way = way / math.sqrt(way.dot(way))
		points.append(points[-1] + way * long / steps)
	out.append((points, [max(thick * (1 - 0.72 * k / steps), 0.014) for k in range(steps + 1)]))
	if depth == 0:
		return
	for k in range(3 if depth > 1 else 2):
		start = points[2 + k % 3]
		angle = r.uniform(0, TAU)
		aside = vec(math.cos(angle), math.sin(angle), r.uniform(0.05, 0.6))
		boughs(r, start, way * 0.5 + aside * 0.8, long * r.uniform(0.5, 0.68), thick * 0.48, depth - 1, out)


TREES = {'1': (5.8, 0.34, 0.10), '2': (4.4, 0.27, 0.34), '3': (3.0, 0.36, 0.0)}


def frozen_tree(name):
	"""Trees that died standing, snow along their boughs and ice under them: `_1` 6 high, `_2` bent by the wind, `_3` broken off at 3"""
	kind = name[-1]
	high, thick, lean = TREES[kind]
	made = Thing(name, reach=0.7)
	r = made.r
	trunk = curve([(0, 0, -0.1), (-0.08 * high * 0.3, 0.05, high * 0.25), (lean * high * 0.45, -0.04, high * 0.55), (lean * high * 1.1, 0.06, high * 0.86)], 3)
	limbs = [(trunk, [thick * (1.25 - 0.95 * k / (len(trunk) - 1)) for k in range(len(trunk))])]
	many = {'1': 7, '2': 6, '3': 3}[kind]
	for k in range(many):
		share = 0.42 + 0.56 * k / many
		start = trunk[min(int(share * (len(trunk) - 1)) + 1, len(trunk) - 1)]
		angle = k * 2.4 + 0.6
		way = vec(math.cos(angle) + lean * 2.2, math.sin(angle), 0.55)
		boughs(
			r, start, way / math.sqrt(way.dot(way)), high * (0.44 - 0.17 * share) * r.uniform(0.85, 1.15), thick * (0.52 - 0.22 * share),
			1 if kind == '3' else 2, limbs,
		)
	parts = [tube(points, radii, 8 if k == 0 else 6) for k, (points, radii) in enumerate(limbs) if radii[0] > 0.06]
	made.add([tube(points, radii, 5) for points, radii in limbs if radii[0] <= 0.06], DEAD_BARK)
	for k in range(5):
		angle = TAU * k / 5 + r.uniform(-0.2, 0.2)
		x, y = math.cos(angle), math.sin(angle)
		parts.append(tube(
			curve([(0, 0, 0.55), (x * thick * 1.2, y * thick * 1.2, 0.2), (x * thick * 3.4, y * thick * 3.4, -0.08)], 2),
			[thick * 0.55, thick * 0.4, thick * 0.12], 6,
		))
	if kind == '3':
		top = trunk[-1]
		for k in range(6):
			angle = TAU * k / 6
			x, y = math.cos(angle) * thick * 0.22, math.sin(angle) * thick * 0.22
			parts.append(tube([top + vec(x, y, -0.3), top + vec(x * 1.6, y * 1.6, r.uniform(0.15, 0.6))], [thick * 0.17, 0.01], 5))
	made.add(melded(parts, 0.045, {'1': 1300, '2': 1100, '3': 800}[kind], smooth=0), DEAD_BARK)
	for points, radii in limbs[1:]:
		flat_on = [k for k in range(1, len(points)) if abs((points[k] - points[k - 1])[2]) < 0.8 * math.dist(points[k], points[k - 1])]
		flat_on = [k for k in flat_on if k < len(points) - 1]
		if len(flat_on) < 2:
			continue
		lying = [k for k in range(flat_on[0] - 1, flat_on[-1] + 1) if radii[0] > 0.05 or k % 2 == 0]
		line = [points[k] + vec(0, 0, radii[k] * 0.75 + 0.02) for k in lying]
		size = [max(radii[k], 0.02) * 1.15 + 0.012 for k in lying]
		size[0] *= 0.4
		size[-1] *= 0.4
		made.add(tube(line, size, 6 if radii[0] > 0.05 else 4, caps=(False, False)), SNOW)
		if radii[0] > 0.08:
			made.add(icicles(r, points[1] - vec(0, 0, radii[1] * 0.6), points[-1], 3, 0.42, 0.035), ICE)
	made.add(snow_cap(thick * 6, thick * 5, 0.24, 5).move(0.1, 0.1, -0.04), SNOW)
	if kind == '3':
		made.add(tube(curve([(0.7, -0.75, 0.16), (1.5, -0.9, 0.2), (2.3, -0.7, 0.12)], 3), [0.2, 0.16, 0.05], 7), DEAD_BARK)
		made.add(snow_cap(1.1, 0.3, 0.1, 9).move(1.4, -0.86, 0.32), SNOW)
	return made


def ash_stump(name):
	"""What the fire left of a tree"""
	made = Thing(name, reach=0.5)
	r = made.r
	parts = [tube([(0, 0, -0.05), (0.03, 0, 0.5), (0.05, 0.02, 0.9)], [0.42, 0.32, 0.30], 10, ridges=0.08)]
	for k in range(8):
		angle = TAU * k / 8
		x, y = math.cos(angle) * 0.23, math.sin(angle) * 0.23
		parts.append(tube([(x, y, 0.7), (x * 1.1, y * 1.1, 0.9 + r.uniform(0.1, 0.55) * (1.3 + math.cos(angle)))], [0.10, 0.012], 5))
	for k in range(6):
		angle = TAU * k / 6 + 0.3
		x, y = math.cos(angle), math.sin(angle)
		parts.append(tube(curve([(x * 0.15, y * 0.15, 0.4), (x * 0.55, y * 0.55, 0.12), (x * 1.05, y * 1.05, -0.07)], 2), [0.17, 0.11, 0.03], 6))
	made.add(melded(parts, 0.035, 900, smooth=1), BURNT_BARK)
	made.add(heap(0.5, 0.5, 0.2, 3).move(0.05, 0, 0.82), ASH)
	made.add(heap(1.9, 1.6, 0.13, 5).move(0, 0, -0.03), ASH)
	return made


# ------------------------------------------------------------------ the king


def king_head():
	"""His head, its chin at 0: a stern face as they hang over doors, a beard in plaits, a crown like a kiln's lid, horns, one of them broken off"""
	face = mask(1.75, 2.05, 0.62, 0.70).move(0, -0.52, 2.05)
	face.lies = face.points.copy()
	made = [face, ball((0.80, 0.72, 1.10), 3).move(0, 0.05, 1.10)]
	crown = [
		(0.98, 1.72), (1.10, 1.80), (1.10, 2.02), (0.98, 2.08), (0.94, 2.26), (0.70, 2.56), (0.34, 2.72), (0.20, 2.74), (0.18, 2.84), (0.30, 2.94),
		(0.26, 3.08), (0.02, 3.12),
	]
	made.append(turned(crown, 20).scale(1, 0.92, 1))
	for k in range(9):
		angle = math.pi + math.pi * (k + 0.5) / 9
		x, y = math.cos(angle) * 1.09, math.sin(angle) * 1.0
		made.append(ball((0.10, 0.10, 0.10), 1).move(x, y, 1.91))
	whole = curve([(0.95, 0, 1.75), (1.65, -0.10, 1.85), (2.10, -0.22, 2.45), (2.05, -0.36, 3.20)], 4)
	made.append(tube(whole, [0.30, 0.27, 0.19, 0.03], 9, ridges=0.04))
	stump = curve([(-0.95, 0, 1.75), (-1.35, -0.06, 1.78), (-1.70, -0.12, 1.98)], 3)
	made.append(tube(stump, [0.30, 0.28, 0.25], 9, jag=0.22, ridges=0.04))
	for k, (x, long, thick) in enumerate(((0, 1.25, 0.24), (-0.36, 1.05, 0.21), (0.36, 1.05, 0.21), (-0.66, 0.75, 0.17), (0.66, 0.75, 0.17))):
		line = [(x * 0.8, -0.72, 0.42), (x * 1.05, -0.98, 0.05), (x * 1.1, -1.0, -long * 0.55), (x * 1.0, -0.88, -long)]
		plait = curve([vec(*point) for point in line], 5)
		knots = [thick * (1.0 - 0.45 * i / 15) * (1.0 if i % 3 else 0.72) for i in range(16)]
		made.append(tube(plait, knots, 8))
	return made + king_features()


def king_features():
	"""What the play camera reads his face by, standing well off it: heavy brows, a nose, eyes under their lids, a moustache over the plaits"""
	made = [tube(
		curve([(0, -0.80, 1.46), (0, -1.08, 1.18), (0, -1.24, 0.86), (0, -0.92, 0.74)], 3), [0.13, 0.15, 0.17, 0.18, 0.20, 0.22, 0.22, 0.18, 0.10, 0.05], 8,
	)]
	for side in (-1, 1):
		brow = [(side * 0.06, -0.98, 1.24), (side * 0.40, -1.02, 1.40), (side * 0.74, -0.80, 1.56), (side * 0.88, -0.52, 1.50)]
		made.append(tube(curve(brow, 3), [0.10, 0.15, 0.17, 0.18, 0.17, 0.15, 0.13, 0.10, 0.07, 0.03], 7, ridges=0.05))
		made.append(ball((0.17, 0.12, 0.11), 2).move(side * 0.40, -0.70, 1.02))
		made.append(tube(curve([(side * 0.20, -0.80, 0.92), (side * 0.42, -0.84, 0.86), (side * 0.64, -0.66, 0.96)], 3), 0.05, 6))
		lip = [(side * 0.03, -1.02, 0.66), (side * 0.36, -1.06, 0.58), (side * 0.72, -0.86, 0.36), (side * 0.98, -0.70, 0.46)]
		made.append(tube(curve(lip, 3), [0.12, 0.17, 0.19, 0.19, 0.18, 0.16, 0.13, 0.10, 0.07, 0.03], 7, ridges=0.05))
	return made


def king_body():
	"""What stands out of the snow of him: his chest, his shoulders under their plates, an arm that comes up to the haft of his hammer"""
	flesh = [
		ball((1.55, 0.92, 1.65), 3).move(0, 0.15, 0.75), ball(0.72, 2).move(1.50, 0.12, 1.45), ball(0.72, 2).move(-1.50, 0.12, 1.45),
		tube([(0, 0.05, 1.7), (0, 0, 2.7)], [0.75, 0.52], 10), tube([(1.6, 0.1, 1.4), (2.1, -0.1, 0.5), (2.2, -0.3, -0.4)], [0.55, 0.50, 0.45], 9),
		tube(
			[(-1.6, 0.05, 1.4), (-2.25, -0.35, 0.75), (-2.15, -1.05, 0.75), (-1.75, -1.75, 1.25)], [0.55, 0.50, 0.42, 0.30], 9,
		), ball((0.40, 0.36, 0.36), 2).move(-1.62, -1.90, 1.42),
	]
	made = [melded(flesh, 0.09, 1300, smooth=3)]
	for side in (-1, 1):
		plate = turned([(1.02, -0.10), (1.10, 0.0), (1.04, 0.14), (0.92, 0.18), (0.80, 0.44), (0.42, 0.66), (0.02, 0.72)], 16)
		made.append(plate.scale(1, 0.85, 1).turn(0, side * 34, 0).move(side * 1.68, 0.08, 1.52))
		made.append(hoop(0.62, 0.075, (0, 0, 0), 6, 14).turn(0, side * 34, 0).move(side * 1.98, 0.08, 2.00))
	for k in range(4):
		knuckle = curve([(-1.98, -1.92, 1.72 - 0.19 * k), (-1.86, -2.26, 1.74 - 0.19 * k), (-1.52, -2.30, 1.73 - 0.19 * k), (-1.32, -2.05, 1.70 - 0.19 * k)], 2)
		made.append(tube(knuckle, 0.105, 7))
	return made


def king_hammer():
	"""It stands head up beside him, his hand on its haft"""
	return [
		tube([(-1.68, -2.02, -0.3), (-1.62, -1.98, 1.4), (-1.58, -1.94, 3.0)], [0.16, 0.15, 0.15], 9), hewn(1.75, 0.82, 0.78, 0.12).move(-1.56, -1.93, 2.72),
		hewn(0.26, 0.98, 0.94, 0.08).move(-2.32, -1.93, 2.64), hewn(0.26, 0.98, 0.94, 0.08).move(-0.80, -1.93, 2.64),
	]


def buried_king(name):
	"""One of the kings from before the borders, carved in the rock of the pass and sunk to his chest in its snow, 5 high"""
	made = Thing(name, reach=0.8, picture=1024)
	worn = Paint('stone', base='#8d8494', dark='#4f4760', pale='#cfc4c6', size=0.8, cracks=0.7, over={'snow': 0.42})
	head = [shape.turn(-10, 0, 9).move(0.05, -0.30, 1.95) for shape in king_head()]
	for shapes, fine in ((head, 1.6), (king_body(), 1.0), (king_hammer(), 1.0)):
		made.add([shape.turn(-4, 6, 0).move(0, 0.3, -0.15) for shape in shapes], worn, fine=fine)
	for x, y, wide, high in ((0, 1.5, 5.4, 1.1), (-2.6, -0.2, 2.8, 0.55), (2.3, -0.4, 3.0, 0.75), (0.3, -1.3, 3.0, 0.42)):
		made.add(heap(wide, wide * 0.7, high, int(x * 7 + 3), 0.06, 4, 14).move(x, y, -0.05), SNOW)
	for k in range(6):
		angle = TAU * k / 6 + 0.5
		made.add(rock((0.55, 0.45, 0.35), 40 + k, triangles=80).move(math.cos(angle) * 2.9, math.sin(angle) * 2.2, 0), worn)
	return made


THINGS = {
	'basalt_1': basalt, 'basalt_2': basalt, 'basalt_3': basalt, 'lava_rock_1': lava_rock, 'lava_rock_2': lava_rock, 'lava_rock_3': lava_rock,
	'snow_drift_1': snow_drift, 'snow_drift_2': snow_drift, 'icicles': icicles_on_a_ledge,
	'frozen_tree_1': frozen_tree, 'frozen_tree_2': frozen_tree, 'frozen_tree_3': frozen_tree, 'ash_stump': ash_stump, 'buried_king': buried_king,
}
