"""
The Mothveil's street in the trees (chapter 2): houses of wound silk on living trunks, a walk of boards between them three metres over the ground, and
their white hall with its altar. Each in three steps: whole, `_burning`, `_ruin`.
"""
import math
import random

import numpy as np

import moth_greens

from farms import step
from moth_stuffs import Hanging, SILK_ROPE, TWIG, bearded, bound, hanging, lamp, limb, moth_wings, sinew, umbrella, wound
from ruin_stuffs import _grim, Bleak, Grim, heap, rubble, shell, timber
from ruin_stuffs import ASHES, BURNT, COALS, MIRE, STONE
from shapes import TAU, Shape, ball, beam, cloth, curve, hewn, hoop, joined, melded, rock, tube, turned, unit, vec
from paints import KINDS, Paint

from kiln_stuffs import Hot


class Silken(Bleak):
	"""A thing whose leaves are the moth woods'"""

	greens = moth_greens.PICTURE


KINDS.update({'grim_sinew': _grim(sinew), 'grim_wound': _grim(wound)})
BARK = Grim('grim_sinew', base='#7d7286', dark='#4a4254', pale='#b0a6b4', moss='#5f7a78', drain=0.25, foot=0.15, streak=0.2, mould=0.0)
PALE_BARK = Grim('grim_sinew', base='#8c8273', dark='#575047', pale='#b1a690', moss='#7c8c86', mossy=0.3, drain=0.3, foot=0.2, streak=0.2, mould=0.0)
SILK = Grim('grim_wound', base='#bdb2c0', dark='#7f748f', pale='#e2dadf', drain=0.25, foot=0.0, streak=0.3, mould=0.1, sheet=True)
WHITE_SILK = Grim('grim_wound', base='#aea28a', dark='#8b8170', pale='#c6baa0', drain=0.3, foot=0.0, streak=0.12, mould=0.0, coarse=1.4, sheet=True)
BOARD = Grim('grim_wood', base='#7f7078', dark='#433945', pale='#a99ca0', grey=0.7, drain=0.25, foot=0.0)
WHITE_STONE = Grim('grim_stone', base='#a29ea2', dark='#6a6772', pale='#cbc6c2', size=0.8, foot=0.3, mould=0.25, drain=0.2)
GLOW = Hot('lampion', light='honey', ribs=5)
FIRE = Paint('lamp', light='#f08a2a', edge='#a8340f')
DARK = Paint('plain', base='#2c2630', dark='#211d26', pale='#3a333f', size=0.4)


def on_fire(paint, state, much=0.85, from_=2.5, ember=0.5):
	"""A paint as it is in a step: burning from `from_` metres up, black after"""
	if state == 0:
		return paint
	return paint(char=much, char_from=from_, ember=ember) if state == 1 else paint(char=1.0, char_from=0.9, ember=0.0)


def pod(made, state, at, size, seed=0, door=-90.0, windows=(20, 200), high=2.7):
	"""A house of wound silk, round, hung from its crown: a door toward `door` degrees, round windows, a lamp by the door"""
	x, y, z = at
	profile = [(size * share, high * up) for share, up in ((0.72, 0.0), (0.93, 0.12), (1.0, 0.28), (0.98, 0.45), (0.86, 0.62), (0.62, 0.79), (0.33, 0.92), (0.10, 1.0))]
	r = random.Random(f'pod{seed}')
	middle = door / 360 % 1
	near = lambda u, a: abs((u - a + 0.5) % 1 - 0.5)
	if state == 0:
		gone = lambda u, v: near(u, middle) < 0.055 and v < 0.40
	elif state == 1:
		holes = [(r.random(), r.uniform(0.55, 0.9), 0.13), (middle + 0.36, 0.42, 0.10), (r.random(), 0.75, 0.10)]
		gone = lambda u, v: near(u, middle) < 0.055 and v < 0.40 or any(near(u, a) / size_ < 1 and abs(v - b) / size_ / 1.6 < 1 for a, b, size_ in holes)
	else:
		tops = [r.uniform(0.0, 0.5) for _ in range(20)]
		gone = lambda u, v: near(u, middle) < 0.055 or v > tops[int(u * 20) % 20]
	silk = on_fire(SILK, state, 0.8, z + 0.6, 0.55)
	made.add(shell(profile, 26, gone, 0.09, seed).move(x, y, z), silk)
	# the ribs it is wound on
	ribs = []
	for k in range(9):
		angle = TAU * (k + 0.5) / 9
		if state == 2 and r.random() < 0.35:
			continue
		reach = len(profile) if state < 2 else r.randint(3, 6)
		path = [(x + math.cos(angle) * (radius + 0.03), y + math.sin(angle) * (radius + 0.03), z + up) for radius, up in profile[:reach]]
		ribs.append(limb(path, [0.075, 0.07, 0.055, 0.03][: max(2, min(4, reach))], 5, 1, seed=k))
	made.add(ribs, on_fire(TWIG if state == 0 else BARK, state, 0.95, 0.0, 0.5))
	for share, up in ((0.98, 0.20), (1.02, 0.40), (0.78, 0.68)):
		if state < 2:
			# (open at the door)
			free = 28 if up < 0.5 else 0
			made.add(hoop(size * share, 0.035, (0, 0, 0), 5, 22, share=1 - free * 2 / 360).turn(0, 0, door + free).move(x, y, z + high * up), SILK_ROPE if state == 0 else on_fire(BARK, 1, 0.9, 0.0, 0.3))
	if state == 2:
		made.add(ball((size * 0.8, size * 0.8, 0.22), 2, 0.5, seed).move(x, y, z), ASHES)
		return
	way = math.radians(door)
	out = vec(math.cos(way), math.sin(way), 0)
	side = vec(-out[1], out[0], 0)
	# the dark or the fire behind the door, its frame a hoop of twigs, a curtain drawn aside
	inside = GLOW if state == 0 else FIRE
	made.add(ball((0.30, 0.55, 0.95), 2).turn(0, 0, door).move(*(vec(x, y, z) + out * size * 0.70 + vec(0, 0, high * 0.32))), DARK if state == 0 else FIRE)
	# (as wide as the hole in the silk behind it: a porch of silk joins the two)
	half = size * 0.37 + 0.03
	bow = ((-0.9, 0.0), (-1.0, 0.8), (-0.88, 1.25), (-0.5, 1.62), (0, 1.76), (0.5, 1.62), (0.88, 1.25), (1.0, 0.8), (0.9, 0.0))
	arch = [vec(x, y, z) + out * (size * 1.05) + side * half * a + vec(0, 0, h) for a, h in bow]
	made.add(limb(arch, 0.09, 6, 2), on_fire(BARK, state, 0.9, 0.0, 0.5))
	made.add(porch(vec(x, y, z), out, side, bow, half, size), silk)
	if state == 0:
		curtain = cloth(lambda u, v: vec(x, y, z) + out * (size * 1.03 + 0.05 * math.sin(u * 14)) + side * half / 0.55 * (-0.5 + 0.42 * u * (1 - 0.35 * math.sin(v * 3.1))) + vec(0, 0, 1.55 - 1.5 * v), 0.6, 1.5, 6, 5)
		made.add(curtain, Hanging('threaded', wide=0.6, tall=1.5, base='#8f7fa6', dark='#584c72', pale='#c5b6cc', torn=0.2))
	for each in windows:
		angle = math.radians(each)
		facing = vec(math.cos(angle), math.sin(angle), 0)
		spot = vec(x, y, z) + facing * size * 0.99 + vec(0, 0, high * 0.40)
		made.add(ball((0.07, 0.30, 0.34), 2).turn(0, 0, each).move(*spot), inside)
		ring = hoop(0.33, 0.05, (0, 0, 0), 5, 14, tilt=(0, 90, 0)).turn(0, 0, each).move(*(spot + facing * 0.05))
		made.add(ring, on_fire(BARK, state, 0.9, 0.0, 0.5))


def porch(at, out, side, bow, half, size):
	"""Silk from the hoop at a door back into the wall of its house, seen from outside and from within"""
	points, lies, faces = [], [], []
	steps = ((1.05, 1.0, 0.0), (0.93, 1.03, 0.02), (0.78, 1.10, 0.07), (0.55, 1.16, 0.12))
	count = len(bow)
	for thick in (0.05, 0.0):
		for reach, more, rise in steps:
			for a, h in bow:
				spot = at + out * size * reach + side * a * (half * more + thick) + vec(0, 0, h + (rise + thick) * h / 1.76)
				points.append(tuple(spot))
				lies.append((a * half + h, reach * size, 0))
	for layer in range(2):
		first = layer * len(steps) * count
		for i in range(len(steps) - 1):
			for j in range(count - 1):
				k = first + i * count + j
				corners = (k, k + count, k + count + 1, k + 1)
				faces.append(corners[::-1] if layer == 0 else corners)
	return Shape(points, faces, lies, sharp=60)


def deck(made, state, at, size, seed=0, thick=0.10):
	"""A round floor of boards, its middle at `at`"""
	r = random.Random(f'deck{seed}')
	x, y, z = at
	shapes = []
	count = round(size * 2 / 0.32)
	for k in range(count):
		off = -size + size * 2 * (k + 0.5) / count
		half = math.sqrt(max(0.05, size**2 - off**2)) * r.uniform(0.95, 1.05)
		a, b = -half, half
		jag = 0.0
		if state == 1 and r.random() < 0.22:
			b = half * r.uniform(-0.3, 0.6)
			jag = 0.25
		if state == 2:
			if r.random() < 0.45:
				continue
			a, b = sorted((r.uniform(-half, half), r.uniform(-half, half)))
			jag = 0.3
			if b - a < 0.4:
				continue
		shapes.append(beam((x + off, y + a, z - thick / 2), (x + off + r.uniform(-0.02, 0.02), y + b, z - thick / 2 + r.uniform(-0.02, 0.02)), size * 2 / count - 0.025, thick, steps=2, jag=jag, seed=k))
	made.add(shapes, on_fire(BOARD, state, 0.8, 1.0, 0.45))


def trunk_under(made, state, foot, top, thick=0.34, seed=0, onward=2.5):
	"""A living trunk that carries a house and grows on past it. Black and bare in a ruin"""
	r = random.Random(f'under{seed}')
	foot, top = vec(*foot), vec(*top)
	middle = (foot + top) / 2 + vec(r.uniform(-0.35, 0.35), r.uniform(-0.35, 0.35), 0)
	over = top + vec(r.uniform(-0.5, 0.5), r.uniform(-0.3, 0.5), onward)
	path = [foot - vec(0, 0, 0.1), foot + (middle - foot) * 0.18, middle, top, over] if onward > 0 else [foot - vec(0, 0, 0.1), foot + (middle - foot) * 0.18, middle, top]
	parts = [limb(path, [thick * 1.9, thick * 1.15, thick * 0.85, thick * (0.75 if onward > 0 or state < 2 else 0.3), thick * 0.35][: len(path)], 9, 3, ridges=0.08)]
	for k in range(4):
		angle = TAU * k / 4 + r.uniform(-0.4, 0.4)
		out = vec(math.cos(angle), math.sin(angle), 0)
		parts.append(limb([foot + vec(0, 0, 0.75), foot + out * thick * 1.8 + vec(0, 0, 0.32), foot + out * thick * 3.4 - vec(0, 0, 0.1)], [thick * 0.5, thick * 0.36, thick * 0.1], 6, 2))
	made.add(melded(parts, 0.09, 900, 2, sharp=80), on_fire(BARK, state, 0.75 if state == 1 else 1.0, 1.2, 0.4))
	return over


def silk_house(name):
	"""1: one pod on three trunks, 3 m up, its stairs down to the ground; 2: two pods and a landing; 3: one on the ground, wide, for many"""
	state, which = step(name), int(name.split('_')[2])
	made = Silken(name, dense=0.95, reach=0.8, picture=1024, sway={'cloth': (0.2, 3.4, 0.8), 'leaves': (0.3, 3.0, 5.0)})
	r = made.r
	floor = 3.0 if which < 3 else 0.35
	fallen = state == 2 and which < 3
	if which == 1:
		feet = [((-1.4, 1.0, 0), (-1.0, 0.9, floor)), ((1.5, 0.9, 0), (1.05, 0.8, floor)), ((0.1, -1.5, 0), (0.15, -1.25, floor))]
		pods = [((0, 0.35, floor), 1.75, -90, (-35, -145, 90))]
		decks = [((0, 0, floor), 2.35)]
	elif which == 2:
		feet = [((-2.8, 0.8, 0), (-2.3, 0.7, floor)), ((2.6, 1.0, 0), (2.3, 0.8, floor + 0.5)), ((-1.6, -1.4, 0), (-1.7, -1.1, floor)), ((1.4, -0.9, 0), (1.6, -0.7, floor + 0.4)), ((0, 1.7, 0), (0.1, 1.5, floor))]
		pods = [((-1.9, 0.5, floor), 1.6, -70, (-130, 100)), ((2.1, 0.5, floor + 0.5), 1.35, -110, (-45, 80))]
		decks = [((-1.8, 0, floor), 2.2), ((2.0, 0.1, floor + 0.5), 1.85)]
	else:
		feet = [((-2.3, 1.3, 0), (-2.1, 1.2, 3.0)), ((2.4, 1.1, 0), (2.1, 1.1, 3.0))]
		pods = [((0, 0.2, floor), 2.35, -90, (90, -140, -40))]
		decks = [((0, 0, floor), 2.8)]
	if state == 2:
		# (before it fell there is nothing but the street's own ground under it)
		made.add(heap(6.6 if which != 2 else 8.4, 5.6, 0.10, 400 + which), MIRE)
	ends = [
		trunk_under(made, state, foot, top if top[1] > 0 else (*top[:2], top[2] - 0.2), 0.32, which * 10 + k, 0 if top[1] < 0 else 2.6 if state < 2 else r.uniform(0.2, 1.4)) for k, (foot, top) in enumerate(feet)
	]
	for k, (at, size) in enumerate(decks):
		if fallen:
			at = (at[0] * 1.05, at[1] - 0.3, 0.5)
		deck(made, state, at, size, which * 10 + k)
		if state < 2 and which < 3:
			made.add([hoop(size * 0.97, 0.10, (at[0], at[1], at[2] - 0.16), 6, 18), hoop(size * 0.55, 0.08, (at[0], at[1], at[2] - 0.18), 5, 12)], on_fire(BARK, state, 0.8, 0.5, 0.4))
	for k, (at, size, door, windows) in enumerate(pods):
		if fallen:
			at = (at[0], at[1] - 0.2, 0.35)
		pod(made, state, at, size, which * 10 + k, door, windows, 2.7 if which < 3 else 3.2)
	if state < 2:
		for k, end in enumerate(end for end, (_, top) in zip(ends, feet) if top[1] > 0):
			if state == 0:
				umbrella(made, r, end, end + vec(0, 0, 0.5), 1.9, ('veil', 'veil_rose', 'veil_teal')[(k + which) % 3], 4, 6)
			else:
				for j in range(3):
					angle = TAU * j / 3 + k
					made.add(limb([end, end + vec(math.cos(angle) * 0.7, math.sin(angle) * 0.7, 0.4), end + vec(math.cos(angle) * 1.3, math.sin(angle) * 1.3, 0.3)], [0.09, 0.05, 0.015], 5, 2), on_fire(BARK, 1, 1.1, -2, 0.7))
		# the rail and lamps before the door
		(cx, cy, cz), size = decks[0]
		if which < 3:
			rail = []
			for k in range(9):
				angle = math.radians(-170 + 20 * k)
				if abs(math.degrees(angle) + 50) < 16:
					continue
				x, y = cx + math.cos(angle) * size * 0.95, cy + math.sin(angle) * size * 0.95
				rail.append(limb([(x, y, cz), (x * 1.01, y * 1.01, cz + 0.85)], [0.05, 0.035], 5, 1))
			made.add(rail, on_fire(BARK, state, 0.9, 0.0, 0.4))
			made.add(tube([(cx + math.cos(math.radians(a)) * size * 0.96, cy + math.sin(math.radians(a)) * size * 0.96, cz + 0.78 + 0.05 * math.sin(a)) for a in range(-172, -65, 12)], 0.03, 5), SILK_ROPE if state == 0 else on_fire(BARK, 1, 0.9, 0.0, 0.3))
			# the stairs: treads between two bent stringers, down to the left of the door
			a = vec(cx + size * 0.62, cy - size * 0.75, cz)
			b = vec(a[0] + 1.9, a[1] - 1.7, 0.05)
			side = unit(np.cross(b - a, (0, 0, 1))) * 0.45
			for s in (-1, 1):
				made.add(limb([a + side * s, (a + b) / 2 + side * s - vec(0, 0, 0.18), b + side * s], [0.08, 0.075, 0.07], 6, 2), on_fire(BARK, state, 0.8, 0.5, 0.3))
			for k in range(10):
				if state == 1 and k in (3, 4, 7):
					continue
				t = (k + 0.5) / 10
				at = a + (b - a) * t - vec(0, 0, 0.18 * 4 * t * (1 - t) * 0.5) + vec(0, 0, 0.09)
				made.add(beam(at - side * 1.15, at + side * 1.15, 0.27, 0.05, seed=k), on_fire(BOARD, state, 0.7, 0.8, 0.3))
			lamp_at = (cx - size * 0.8, cy - size * 0.72, cz)
		else:
			lamp_at = (cx - 1.5, cy - 2.6, 0)
			for k in range(3):
				made.add(turned([(0.75 - 0.07 * k, 0), (0.73 - 0.07 * k, 0.12), (0.02, 0.15)], 11).scale(1, 0.8, 1).move(0.05 * k, -2.75 - 0.6 * k, 0.16 - 0.08 * k), WHITE_STONE)
		x, y, z = lamp_at
		made.add(limb([(x, y, z), (x - 0.15, y - 0.05, z + 1.3), (x + 0.1, y - 0.2, z + 2.0), (x + 0.38, y - 0.42, z + 1.9)], [0.075, 0.06, 0.045, 0.02], 6, 3), on_fire(BARK, state, 0.8, 0.0, 0.3))
		if state == 0:
			made.node('light1', lamp(made, (x + 0.36, y - 0.40, z + 1.92), 0.22, 'honey', 0.18))
	else:
		rubble(made, 9, (-2.6, 2.6), (-2.6, -1.0), STONE, (0.12, 0.3))
		for k in range(7):
			angle, long = r.uniform(0, math.pi), r.uniform(1.0, 2.0)
			x, y = r.uniform(-1.6, 1.6), r.uniform(-1.4, 1.2)
			made.add(timber((x - math.cos(angle) * long / 2, y - math.sin(angle) * long / 2, 0.3), (x + math.cos(angle) * long / 2, y + math.sin(angle) * long / 2, r.uniform(0.5, 1.2)), 0.13, 0.13, k + 420, 2, 0.02, jag=0.3), COALS(ember=0.5) if k % 3 == 0 else BURNT)
	return made


def silk_walk(name):
	"""Six metres of the street itself: boards on trunks, 3 m up, 2.6 wide, ropes and lamps along it. Ends fit along x and at the houses' floors"""
	state = step(name)
	made = Silken(name, dense=0.95, reach=0.6, picture=1024, sway={'cloth': (0.2, 3.0, 0.8), 'leaves': (0.3, 3.0, 5.0)})
	r = made.r
	floor = 3.0
	for k, x in enumerate((-1.6, 1.7)):
		for side in (-1, 1):
			foot = (x + r.uniform(-0.2, 0.2), side * 1.25, 0)
			trunk_under(made, state, foot, (x, side * 1.05, floor - 0.22 if state < 2 else r.uniform(0.9, 2.2)), 0.21, 430 + k * 2 + side, 0)
		if state < 2:
			made.add(limb([(x, -1.3, floor - 0.25), (x, 0, floor - 0.32), (x, 1.3, floor - 0.25)], 0.11, 7, 2), on_fire(BARK, state, 0.8, 0.5, 0.4))
	count = 20
	for k in range(count):
		x = -3 + 6 * (k + 0.5) / count
		if state == 1 and k in (6, 7, 8, 9, 14):
			if k % 2:
				made.add(beam((x, -1.3, floor - 0.05), (x + 0.1, -0.2, floor - 0.5), 0.27, 0.07, jag=0.3, seed=k), on_fire(BOARD, 1, 1.0, 0.0, 0.8))
			continue
		if state == 2:
			if r.random() < 0.5:
				angle = r.uniform(-60, 60)
				made.add(beam((-1, 0, 0), (r.uniform(0.0, 1.0), 0, 0.1), 0.27, 0.07, jag=0.3, seed=k).turn(r.uniform(-20, 20), r.uniform(-24, 5), 90 + angle).move(x, r.uniform(-0.6, 0.6), 0.22), on_fire(BOARD, 2))
			continue
		made.add(beam((x, -1.32 + r.uniform(-0.08, 0.05), floor - 0.04), (x + r.uniform(-0.02, 0.02), 1.32 + r.uniform(-0.05, 0.08), floor - 0.04 + r.uniform(-0.015, 0.015)), 6 / count - 0.025, 0.07, steps=2, seed=k), on_fire(BOARD, state, 0.75, 1.5, 0.45))
	if state < 2:
		for side in (-1, 1):
			for y in (0.62,):
				made.add(limb([(-3, side * 0.95, floor - 0.16), (0, side * 1.0, floor - 0.2), (3, side * 0.95, floor - 0.16)], 0.085, 6, 3), on_fire(BARK, state, 0.8, 0.5, 0.4))
			posts = [-2.6, -0.9, 0.9, 2.6]
			for x in posts:
				made.add(limb([(x, side * 1.24, floor - 0.1), (x + 0.04, side * 1.30, floor + 0.95)], [0.055, 0.035], 6, 1), on_fire(BARK, state, 0.8, 0.5, 0.5))
			if not (state == 1 and side < 0):
				for z in (0.45, 0.86):
					path = []
					for a, b in zip([-3.0, *posts], [*posts, 3.0]):
						path += [vec(a, side * 1.29, floor + z), vec((a + b) / 2, side * 1.31, floor + z - 0.09)]
					path.append(vec(3.0, side * 1.29, floor + z))
					made.add(tube(path, 0.025, 5), SILK_ROPE if state == 0 else on_fire(BARK, 1, 0.9, 0.0, 0.3))
		if state == 0:
			for k, (x, side, light) in enumerate(((-2.6, 1, 'honey'), (0.9, -1, 'honey'), (2.6, 1, 'honey'))):
				made.add(limb([(x, side * 1.3, floor + 0.9), (x + 0.02, side * 1.36, floor + 1.7), (x + 0.1, side * 1.05, floor + 2.05), (x + 0.12, side * 0.78, floor + 1.95)], [0.045, 0.04, 0.03, 0.012], 5, 2), BARK)
				made.node(f'light{k + 1}', lamp(made, (x + 0.12, side * 0.80, floor + 1.96), 0.17, light, 0.12))
			for x, turn in ((-1.4, 0), (1.9, 0)):
				hanging(made, x - 0.45, x + 0.45, -1.36, floor - 0.15, 1.3, 2.0, 0.05, base='#8f7fa6', dark='#584c72', pale='#c5b6cc')
	else:
		made.add(ball((2.4, 1.0, 0.14), 2, 0.5, 6).move(0, 0, 0.0), ASHES)
	return made


def silk_stairs(name):
	"""From the ground to the walk's height along x: a wide stair of root and board, 5 m long"""
	state = step(name)
	made = Silken(name, dense=1.0, reach=0.5, picture=512, sway={'leaves': (0.3, 3.0, 5.0)})
	r = made.r
	low, high = vec(-2.6, 0, 0.0), vec(2.5, 0, 3.0)
	for side in (-1, 1):
		y = side * 1.1
		made.add(limb([(-2.9, y, -0.1), (-1.0, y * 1.04, 0.85), (0.8, y * 1.04, 1.85), (2.5, y, 2.85)] if state < 2 else [(-2.9, y, -0.1), (-1.2, y, 0.7), (-0.4, y * 1.1, 0.9)], [0.17, 0.15, 0.14, 0.12], 8, 3, ridges=0.08), on_fire(BARK, state, 0.8, 0.8, 0.4))
		if state < 2:
			trunk_under(made, state, (2.2, side * 1.2, 0), (2.35, y, 2.62), 0.19, 440 + side, 0)
	for k in range(12):
		t = (k + 0.5) / 12
		if state == 2 and k > 3 or state == 1 and k in (5, 8, 9):
			continue
		at = low + (high - low) * t + vec(0, 0, 0.0)
		made.add(beam((at[0], -1.28 + r.uniform(-0.05, 0.05), at[2]), (at[0] + r.uniform(-0.02, 0.02), 1.28 + r.uniform(-0.05, 0.05), at[2] + r.uniform(-0.02, 0.02)), 0.46, 0.09, steps=2, seed=k), on_fire(BOARD, state, 0.8, 0.8, 0.4))
	if state == 2:
		for k in range(5):
			made.add(beam((-0.4 + 0.5 * k, -0.7, 0.05), (0.2 + 0.5 * k, 0.8, 0.25), 0.3, 0.07, jag=0.3, seed=k), BURNT)
	return made


def white_hall(name):
	"""
	Their white hall, 11 by 9 and 9 high: pale trunks bent together over a floor of white stone, silk between them, open to the front so that the altar in
	it is seen. Burning, its roof is a wheel of fire; a ruin keeps some of its trunks. Point `altar` where the bone lies
	"""
	state = step(name)
	made = Silken(name, dense=0.75, reach=1.2, picture=4096 if state == 1 else 2048, sway={'cloth': (0.2, 5.0, 0.8), 'leaves': (0.3, 5.0, 8.0)})
	r = made.r
	made.add(heap(14.5, 12.0, 0.12, 450), MIRE)
	# the floor: three round steps
	for k, (size, z) in enumerate(((5.7, 0.0), (5.25, 0.16), (4.8, 0.32))):
		made.add(turned([(size, z), (size - 0.03, z + 0.13), (size - 0.12, z + 0.17), (0.02, z + 0.18)], 30).scale(1, 0.84, 1).rough(0.02, 0.8, k), WHITE_STONE if state == 0 else WHITE_STONE(char=0.5 if state == 1 else 0.7, char_from=0.0))
	floor = 0.5
	silk = on_fire(WHITE_SILK, state, 0.7, 4.0, 0.5)
	bark = on_fire(PALE_BARK, state, 0.7, 3.0, 0.5)
	# (ten trunks, none before the altar: the two in front bow together over the way in)
	count = 10
	ribs, tips = [], []
	for k in range(count):
		angle = -math.pi / 2 + math.radians(33 + 294 * k / (count - 1))
		c, s = math.cos(angle), math.sin(angle) * 0.84
		stands = 1.0 if state < 2 else (0.92, 0.35, 0.7, 0.2, 0.55, 1.0, 0.3, 0.62, 0.18, 0.8)[k]
		full = [vec(c * 4.6, s * 4.6, floor - 0.3), vec(c * 4.95, s * 4.95, 2.2), vec(c * 4.5, s * 4.5, 4.6), vec(c * 3.0, s * 3.0, 6.8), vec(c * 1.0, s * 1.0, 8.2), vec(0, 0, 8.6)]
		path = curve(full, 4)
		cut = max(4, round(stands * (len(path) - 1)))
		radii = np.interp(np.linspace(0, 1, len(path)), [0, 0.2, 0.5, 0.8, 1], [0.40, 0.28, 0.23, 0.15, 0.08])[: cut + 1]
		ribs.append(tube(path[: cut + 1], list(radii), 8, ridges=0.10, ridge_count=3, jag=0.35 if stands < 1 else 0, seed=k))
		tips.append(path[cut])
		for j in range(3):
			out = angle + (j - 1) * 0.8
			ribs.append(limb([full[0] + vec(0, 0, 0.9), full[0] + vec(math.cos(out) * 0.6, math.sin(out) * 0.6, 0.35), full[0] + vec(math.cos(out) * 1.15, math.sin(out) * 1.15, -0.35)], [0.2, 0.15, 0.04], 6, 2))
	made.add(melded(ribs, 0.09, 7000 if state < 2 else 5000, 2, sharp=80), bark)
	# silk over it, wound from trunk to trunk, open in front from the floor to the height of two men
	profile = [(4.72, 0.5), (4.98, 1.5), (4.95, 2.6), (4.72, 3.7), (4.30, 4.8), (3.65, 5.9), (2.75, 6.9), (1.6, 7.75), (0.35, 8.4)]
	near = lambda u, a: abs((u - a + 0.5) % 1 - 0.5)
	way_in = lambda v: 0.088 * max(0.0, 1 - (v / 0.84) ** 2.6)
	tops = [r.uniform(0.0, 0.42) if r.random() > 0.35 else 0 for _ in range(44)]
	if state == 0:
		gone = lambda u, v: near(u, 0.75) < way_in(v)
	elif state == 1:
		holes = [(0.05, 0.75, 0.13), (0.42, 0.62, 0.11), (0.75, 0.85, 0.14), (0.58, 0.9, 0.12), (0.22, 0.45, 0.08), (0.9, 0.55, 0.07)]
		gone = lambda u, v: near(u, 0.75) < way_in(v) * 1.15 or any((near(u, a) / size) ** 2 + ((v - b) / size / 1.5) ** 2 < 1 for a, b, size in holes)
	else:
		gone = lambda u, v: near(u, 0.75) < 0.2 or v > tops[int(u * 44) % 44]
	made.add(shell(profile, 44, gone, 0.10, 451).scale(1, 0.84, 1), silk)
	if state < 2:
		for z, size, free in ((1.9, 5.05, 0.58), (4.2, 4.62, 0.52), (6.2, 3.45, 0.36)):
			band = [(math.cos(a) * size, math.sin(a) * size * 0.84, z) for a in np.linspace(-math.pi / 2 + free, 1.5 * math.pi - free, 40)]
			made.add(tube(band, 0.075, 6), SILK_ROPE if state == 0 else bark)
		# the way in: a frame of roots wound with silk, from the steps to its point under the crown
		edge = []
		for v in np.linspace(0.0, 0.84, 12):
			size, z = (float(np.interp(v * (len(profile) - 1), range(len(profile)), [each[j] for each in profile])) for j in (0, 1))
			edge.append((way_in(v) * TAU, size * 1.03, z))
		frame = [vec(math.cos(-math.pi / 2 + a) * size, math.sin(-math.pi / 2 + a) * size * 0.84, z) for a, size, z in [(-a, size, z) for a, size, z in edge] + edge[-2::-1]]
		made.add(tube(frame, 0.20, 8, ridges=0.10, ridge_count=3).rough(0.03, 0.4, 7), bark)
		if state == 0:
			moth_wings(made, (0, -2.25, 7.2), 2.5, spread=16, paint=Paint('moth_wing', base='#a58fb8', dark='#54466c', pale='#e6dcdf', eye='#8fd0c4', root='#d0a79a'))
			made.add(tube([at + vec(0.13 * math.cos(k * 1.9), -0.16, 0.13 * math.sin(k * 1.9)) for k, at in enumerate(curve(frame, 3))], 0.045, 5), SILK_ROPE)
		# their crowns grow into one over the roof
		for k, tip in enumerate(((-2.5, 0.7, 8.9), (2.6, 0.5, 9.1), (0.1, 2.2, 9.6))):
			path = curve([vec(0, 0, 8.3), vec(tip[0] * 0.5, tip[1] * 0.6, 8.9), vec(*tip)], 3)
			made.add(tube(path, [0.20, 0.18, 0.16, 0.14, 0.12, 0.10, 0.08], 7, ridges=0.08), bark)
			if state == 0:
				umbrella(made, r, vec(*tip), vec(tip[0] * 1.15, tip[1] * 1.15, tip[2] + 0.55), 3.0, ('veil', 'veil_rose', 'veil')[k], 5, 7)
			else:
				for j in range(4):
					a = TAU * j / 4 + k
					made.add(limb([tip, vec(*tip) + vec(math.cos(a) * 0.9, math.sin(a) * 0.9, 0.5), vec(*tip) + vec(math.cos(a) * 1.7, math.sin(a) * 1.7, 0.35)], [0.10, 0.055, 0.015], 5, 2), on_fire(BARK, 1, 1.1, -2, 0.7))
	# within: the altar and what lights it
	made.add(turned([(1.15, floor), (1.1, floor + 0.14), (0.02, floor + 0.16)], 14).move(0, 0.6, 0), WHITE_STONE)
	block = melded([hewn(1.7, 0.85, 0.85, 0.12).move(0, 0.6, floor + 0.12), hewn(1.95, 1.05, 0.16, 0.05).move(0, 0.6, floor + 0.93)], 0.05, 500, 2)
	made.add(block, WHITE_STONE if state == 0 else WHITE_STONE(char=0.35, char_from=0.0))
	made.node('altar', (0, 0.6, floor + 1.12))
	if state == 0:
		for k, (x, y) in enumerate(((-2.6, 0.9), (2.6, 0.9), (-1.5, 2.6), (1.5, 2.6))):
			made.node(f'light{k + 1}', lamp(made, (x, y, 5.1 - 0.3 * (k % 2)), 0.32, 'honey', 1.7))
			made.add(tube([(x, y, 5.1 - 0.3 * (k % 2)), (x * 0.5, y * 0.5, 7.6)], 0.02, 4), SILK_ROPE)
		for side in (-1, 1):
			hanging(made, side * 2.0, side * 2.95, -3.55, 4.3, 3.5, 2.0, 0.10, base='#b9b0bc', dark='#7f7689', pale='#e6dfe2')
		for k in range(8):
			angle = -math.pi / 2 + (k - 3.5) * 0.32
			made.add(ball((0.3, 0.26, 0.1), 2, 0.12, k).move(math.cos(angle) * 2.8, math.sin(angle) * 2.2 + 0.8, floor + 0.05), Grim('grim_rags', base='#9a8fa0', dark='#5f5668', pale='#c5bac6', blood=0.0, foot=0.0, streak=0.0, mould=0.0))
	elif state == 1:
		for k in range(5):
			x, y = r.uniform(-3, 3), r.uniform(-1.4, 2.6)
			made.add(timber((x, y, floor), (x + r.uniform(-1, 1), y + r.uniform(-1, 1), floor + r.uniform(0.4, 1.4)), 0.18, 0.18, 460 + k, 2, 0.02, jag=0.3), COALS)
	else:
		made.add(heap(8.4, 6.6, 0.55, 461, lumps=0.7).move(0, 0.8, floor - 0.05), ASHES(base='#494345', dark='#2a2628', pale='#6e6866'))
		for k in range(16):
			angle, long = r.uniform(0, math.pi), r.uniform(1.2, 3.0)
			x, y = r.uniform(-3.6, 3.6), r.uniform(-1.2, 3.0)
			if abs(x) < 1.3 and abs(y - 0.6) < 0.9:
				continue
			path = [(x - math.cos(angle) * long / 2, y - math.sin(angle) * long / 2, floor + 0.1), (x, y, floor + r.uniform(0.3, 0.8)), (x + math.cos(angle) * long / 2, y + math.sin(angle) * long / 2, floor + r.uniform(0.1, 1.1))]
			made.add(limb(path, [0.17, 0.14, 0.08], 7, 2, seed=k), COALS(ember=0.5) if k % 5 == 0 else on_fire(PALE_BARK, 2))
		rubble(made, 14, (-5.2, 5.2), (-4.6, -2.2), WHITE_STONE, (0.14, 0.4))
	return made


STEPS = ('', '_burning', '_ruin')
THINGS = {
	**{f'silk_house_{k}{each}': silk_house for k in (1, 2, 3) for each in STEPS}, **{f'silk_walk{each}': silk_walk for each in STEPS},
	**{f'silk_stairs{each}': silk_stairs for each in STEPS}, **{f'white_hall{each}': white_hall for each in STEPS},
}
