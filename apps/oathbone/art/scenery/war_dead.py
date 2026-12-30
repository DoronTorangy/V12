"""
What the war does with people: gallows, gibbets, stakes, graves dug in haste, armour the grass has grown through. A person here is 2.1 m tall, as the
folk are. What hangs is a node of its own that turns about where it hangs: clip `sway`.
"""
import math

import numpy as np

from ruin_stuffs import *
from ruin_stuffs import BLACK, BOARDS, BOUND, BURNT, HANGED, HEMP, MUD, OLD_BONE, RAGS, RAW_WOOD, MIRE, RUST, SHROUD, STONE, WOOD
from shapes import TAU, ball, beam, cloth, curve, flat, hewn, hoop, joined, melded, rock, rope, tube, turned, vec
from parts import chain
from paints import Paint
from war import bone, helmet, round_shield, skull, spear, sword, tower_shield, wheel

TALL = 1.13
COATS = {'salt': ('#4e6160', '#484c4a'), 'kiln': ('#74524a', '#50453f'), 'wind': ('#7d6d4c', '#574b3f'), 'moth': ('#8d8896', '#666170'), 'poor': ('#7a705f', '#57514b')}


def sway(thing, much=3.0, **nodes):
	"""Each of the nodes swings slowly, out of step with the others"""
	keys = {}
	for k, name in enumerate(nodes['of']):
		start = k * 1.7
		keys[name] = [(6.0 * t / 12, (much * math.sin(TAU * t / 12 + start), much * 0.6 * math.sin(TAU * t / 12 + start + 1.1), 5 * math.sin(TAU * t / 12 + start * 2))) for t in range(13)]
	return thing.clip('sway', **{name.replace(' ', '__'): value for name, value in keys.items()})


def hanged(thing, name, at, drop, coat='poor', bound=True, turn=0.0, hood=None, seed=0, cut=False):
	"""Somebody on a rope from `at`, the neck `drop` under it"""
	node = thing.node(name, at)
	x, y, z = at
	thing.add(hoop(0.10, 0.024, (x, y, z), 5, 9, tilt=(0, 90, 0)), HEMP, node=node)
	if cut:
		thing.add(tube(curve([(x, y, z - 0.08), (x + 0.02, y, z - drop * 0.4), (x - 0.02, y + 0.02, z - drop * 0.62)], 3), [0.024, 0.024, 0.024, 0.026, 0.034], 5, jag=0.05), HEMP, node=node)
		return node
	thing.add(tube([(x, y, z - 0.08), (x, y, z - drop + 0.04)], 0.024, 5), HEMP, node=node)
	upper, under = COATS[coat]
	neck = 1.52 * TALL
	put_body(thing, BOUND if bound else HANGED, (x, y, z - drop - neck), (0, 0, turn), upper, under, hood=hood, seed=seed, node=node, scale=TALL)
	knot = hoop(0.085 * TALL, 0.026, (0.02, 0.03, 1.545 * TALL), 5, 10, tilt=(8, 14, 0)).turn(0, 0, turn).move(x, y, z - drop - neck)
	thing.add([knot, ball(0.045, 1).move(x + 0.05, y + 0.08, z - drop + 0.10)], HEMP, node=node)
	return node


def foot_stones(thing, x, y, seed=0, count=6, far=0.24):
	for k in range(count):
		angle = TAU * k / count + seed
		size = thing.r.uniform(0.13, 0.22)
		thing.add(rock((size, size * 0.85, size * 0.7), seed * 10 + k, 8, triangles=36).move(x + math.cos(angle) * far, y + math.sin(angle) * far, -0.04), STONE)


# ------------------------------------------------------------------ gallows


def gallows_1(name):
	"""One post, one arm, one man"""
	made = Bleak(name, dense=1.3, reach=0.4, picture=512)
	made.add(heap(2.4, 1.9, 0.22, 3), MIRE)
	made.add(timber((-0.75, 0, -0.1), (-0.70, 0.02, 4.15), 0.26, 0.24, 1, 6, 0.045), WOOD)
	made.add(timber((-1.02, 0, 3.86), (0.95, 0.03, 3.98), 0.22, 0.24, 2, 4, 0.04), WOOD)
	made.add(timber((-0.72, 0, 2.85), (0.12, 0.02, 3.84), 0.15, 0.17, 3, 3, 0.03), WOOD)
	made.add(lashing((-0.72, 0, 3.9), 0.215, 'z', 4, 0.024, 1), HEMP)
	for k, (x, y) in enumerate(((-1.35, 0.1), (-0.62, -0.62), (-0.5, 0.6))):
		made.add(timber((x, y, 0.02), (-0.73 + (x + 0.73) * 0.2, y * 0.2, 0.95), 0.12, 0.12, 5 + k, 2, 0.02), WOOD)
	foot_stones(made, -0.73, 0, 1)
	node = hanged(made, 'hanged', (0.62, 0.03, 3.86), 0.62, 'wind', turn=-24, seed=4)
	crow(made, (-0.25, 0.02, 4.03), 40)
	crow(made, (0.72, 0.03, 2.98), -120, 0.9, 18)
	board = boards(0.62, 0.36, 2, 0.03, 8, upright=False)
	made.add([each.turn(0, 5, 0).move(-0.68, -0.17, 2.1) for each in board], BOARDS)
	made.add(tube([(-0.69, -0.12, 2.28), (-0.69, -0.2, 2.28)], 0.02, 5), BLACK)
	weeds(made, spread(made.r, 9, 2.2, 1.7, hollow=0.5))
	return sway(made, of=[node])


def gallows_2(name):
	"""A beam for three over a floor of boards, a ladder against it. Two hang, one rope is cut"""
	made = Bleak(name, dense=1.3, reach=0.5, picture=1024)
	made.add(heap(6.6, 4.2, 0.16, 5), MIRE)
	r = made.r
	for x in (-2.1, 0, 2.1):
		for y in (-0.95, 0.95):
			made.add(timber((x, y, -0.05), (x, y, 1.0), 0.2, 0.2, int(x * 3 + y * 7), 2, 0.03), WOOD)
	for y in (-0.95, 0.95):
		made.add(timber((-2.4, y, 1.0), (2.4, y, 1.02), 0.18, 0.2, int(y * 5), 4, 0.03), WOOD)
	for k in range(17):
		x = -2.3 + 4.6 * k / 16
		if k in (5, 12):
			continue
		made.add(beam((x, -1.12 + r.uniform(-0.1, 0.06), 1.13), (x + r.uniform(-0.03, 0.03), 1.12 + r.uniform(-0.06, 0.12), 1.13 + r.uniform(-0.015, 0.015)), 0.265, 0.055, seed=k, jag=0.14 if k in (6, 13) else 0), BOARDS)
	for side in (-1, 1):
		made.add(timber((side * 1.95, 0.1, 1.1), (side * 1.90, 0.1, 4.55), 0.25, 0.25, side + 9, 5, 0.045), WOOD)
		made.add(timber((side * 1.92, 0.1, 3.5), (side * 1.05, 0.1, 4.4), 0.15, 0.16, side + 19, 2, 0.02), WOOD)
		made.add(timber((side * 2.75, 0.1, 0.0), (side * 2.0, 0.1, 2.5), 0.16, 0.16, side + 29, 3, 0.02), WOOD)
	made.add(timber((-2.45, 0.1, 4.6), (2.5, 0.1, 4.66), 0.26, 0.26, 4, 6, 0.05), WOOD)
	nodes = [
		hanged(made, 'hanged 1', (-1.15, 0.1, 4.49), 0.7, 'salt', turn=18, seed=5, hood='#8c8068'),
		hanged(made, 'hanged 2', (0.08, 0.1, 4.50), 0.78, 'poor', turn=-30, seed=6),
		hanged(made, 'cut rope', (1.2, 0.1, 4.50), 0.9, cut=True),
	]
	# the ladder up, and who fell from the third rope
	for x in (1.0, 1.62):
		made.add(pole([(x, -2.75, 0), (x, -1.2, 1.35)], 0.05, int(x * 9), 6), WOOD)
	for k in range(5):
		t = 0.12 + 0.18 * k
		made.add(pole([(0.93, -2.75 + 1.55 * t, 1.35 * t), (1.70, -2.75 + 1.55 * t, 1.35 * t + 0.01)], 0.03, k, 5), WOOD)
	put_body(made, lying(3, True), (1.35, -0.1, 1.15), (0, 0, 70), *COATS['kiln'], seed=9, scale=TALL)
	crow(made, (-0.6, 0.1, 4.73), 20)
	crow(made, (1.75, 0.1, 4.75), -50)
	crow(made, (1.2, -0.35, 1.42), 160, 1.0, 26)
	weeds(made, spread(r, 16, 6.4, 3.9, hollow=0.72))
	return sway(made, of=nodes)


def gallows_tree(name):
	"""A dead oak that has served for longer than anybody remembers"""
	made = Bleak(name, dense=1.1, reach=0.6, picture=1024)
	r = made.r
	bark = Paint('bark', base='#5f534b', dark='#2c2625', pale='#8f8374', size=0.17, over={'moss': 0.05})
	trunk = [tube(curve([(0, 0, -0.2), (0.08, 0, 0.9), (-0.12, 0.05, 2.0), (0.10, 0, 3.1), (0.02, 0.1, 4.0)], 3), [0.72, 0.52, 0.44, 0.40, 0.38, 0.34, 0.30, 0.22], 11, ridges=0.12, ridge_count=4)]
	from plants import roots

	trunk += roots(r, 0.62, 7, 1.35, 0.20, 0.55, wander=0.3)
	boughs = {
		'long': [(0.0, 0, 2.9), (0.9, -0.1, 3.75), (1.9, -0.05, 3.95), (2.9, 0.1, 4.2), (3.6, 0.15, 4.75)],
		'left': [(0, 0, 3.0), (-0.8, 0.1, 3.8), (-1.7, 0.0, 4.15), (-2.6, -0.2, 4.35), (-3.1, -0.3, 5.0)],
		'top': [(0.02, 0.1, 3.8), (0.2, 0.3, 4.9), (-0.1, 0.5, 5.8), (0.3, 0.7, 6.8)],
		'back': [(0.0, 0.1, 3.4), (0.4, 0.9, 4.4), (0.9, 1.7, 5.1), (0.9, 2.4, 5.9)],
		'snag': [(-0.05, 0, 2.2), (-0.6, -0.5, 2.7), (-0.9, -0.8, 2.75)],
	}
	thin = []
	for key, path in boughs.items():
		thick = 0.25 if key in ('long', 'left', 'top') else 0.17
		trunk.append(tube(curve(path, 3), [thick, thick * 0.7, thick * 0.55, thick * 0.35, 0.03], 7, ridges=0.08, ridge_count=3))
		if key == 'snag':
			continue
		thin.append(tube([path[-2], (vec(*path[-2]) + vec(*path[-1])) / 2 + vec(0, 0, 0.03), path[-1]], [thick * 0.42, thick * 0.3, 0.03], 6))
		for k in range(4):
			t = 0.45 + 0.16 * k
			line = curve(path, 6)
			at = line[int(t * (len(line) - 1))]
			way = unit(vec(r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(0.3, 1.2)))
			thin.append(tube(curve([at, at + way * 0.45, at + way * 0.9 + vec(0, 0, 0.16)], 2), [0.075, 0.06, 0.045, 0.03, 0.012], 5))
			for j in range(2):
				twig(made, at + way * (0.5 + 0.4 * j), way + vec(r.uniform(-0.6, 0.6), r.uniform(-0.6, 0.6), 0.1), r.uniform(0.9, 1.3), roll=r.uniform(0, 3))
		tip, last = vec(*path[-1]), unit(vec(*path[-1]) - vec(*path[-2]))
		for j in range(3):
			twig(made, tip - last * 0.2 * j, last + vec(r.uniform(-0.7, 0.7), r.uniform(-0.7, 0.7), 0.1), r.uniform(1.0, 1.4), roll=r.uniform(0, 3))
	made.add(melded(trunk, 0.075, 2600, 2, lumps=0.05, lump_size=0.25, seed=2, sharp=60), bark)
	made.add(thin, bark)
	nodes = [
		hanged(made, 'hanged 1', (1.55, -0.07, 3.82), 0.75, 'moth', turn=12, seed=11),
		hanged(made, 'hanged 2', (2.65, 0.06, 4.05), 0.72, 'kiln', turn=-35, seed=12, bound=False),
		hanged(made, 'hanged 3', (-1.75, 0.0, 4.06), 0.95, 'salt', turn=40, seed=13),
		hanged(made, 'old rope', (-2.45, -0.18, 4.22), 1.1, cut=True),
	]
	for x, z in ((1.05, 3.68), (-1.15, 3.8)):
		made.add(tube(curve([(x, -0.03, z), (x + 0.02, -0.03, z - 0.5), (x - 0.02, 0, z - 0.85)], 2), 0.02, 5, jag=0.05), HEMP)
	crow(made, (0.9, -0.1, 3.86), 10)
	crow(made, (-2.2, -0.1, 4.36), 70)
	crow(made, (0.05, 0.55, 5.95), -30)
	put(made, skull(), (0.95, -0.75, 0.0), (0, 0, 40))
	put(made, skull(), (-0.9, -0.95, -0.02), (20, 10, -60))
	for k in range(5):
		made.add(bone(0.42, 0.028).turn(0, 0, 47 * k).move(r.uniform(-1.4, 1.6), r.uniform(-1.5, -0.7), 0.02), OLD_BONE)
	weeds(made, spread(r, 14, 4.2, 3.6, hollow=0.5))
	return sway(made, of=nodes)


def breaking_wheel(name):
	"""A cart's wheel laid on a post, and who was tied on it left for the birds"""
	made = Bleak(name, dense=1.3, reach=0.4, picture=512)
	made.add(heap(1.9, 1.7, 0.2, 7), MIRE)
	made.add(pole([(0, 0, -0.1), (0.05, 0.02, 1.6), (0, 0, 3.1)], 0.13, 3, 8), WOOD)
	for shape, paint in wheel(0.98, 10, WOOD, RUST):
		made.add(shape.turn(84, 5, 0).move(0, 0, 3.12), paint)
	arms = dict(
		pelvis=(0.05, -0.28, 0.12), chest=(0, 0.10, 0.16), neck=(-0.02, 0.36, 0.14), head=(-0.05, 0.56, 0.02), look=(0.2, 0.7, -0.6), across=(1, 0, 0), toes=(0, -0.5, -0.9),
		left=((-0.40, 0.42, 0.10), (-0.78, 0.55, 0.02), (-0.38, -0.55, 0.13), (-0.62, -0.88, -0.10)), right=((0.38, 0.38, 0.10), (0.82, 0.42, 0.04), (0.40, -0.62, 0.16), (0.55, -1.0, -0.22)),
	)
	put_body(made, arms, (0, 0, 3.17), (4, 5, 25), *COATS['poor'], seed=21, scale=1.05, blood=0.8)
	for x, y in ((-0.62, 0.68), (0.72, 0.62)):
		made.add(hoop(0.075, 0.022, (x, y, 3.2), 4, 8, tilt=(0, 80, 30)), HEMP)
	crow(made, (0.35, 0.1, 3.42), 120, 1.0, 30)
	crow(made, (-0.75, -0.42, 3.24), -60)
	foot_stones(made, 0, 0, 5, 7)
	weeds(made, spread(made.r, 7, 1.8, 1.6, hollow=0.4))
	return made


# ------------------------------------------------------------------ cages


def cage(high=1.9, wide=0.36):
	"""An iron cage in the shape of a man, hanging from the origin: its bars and rings"""
	profile = [(0.05, -0.12), (0.17, -0.20), (0.20, -0.42), (0.17, -0.55), (wide, -0.68), (wide, -1.10), (wide * 0.86, -1.35), (wide * 0.72, -high + 0.12), (0.10, -high)]
	bars = []
	for k in range(8):
		angle = TAU * k / 8
		path = [(math.cos(angle) * radius, math.sin(angle) * radius * 0.82, z) for radius, z in profile]
		bars.append(tube(path, 0.017, 4))
	for radius, z in profile[1:-1]:
		if z not in (-0.55,):
			bars.append(tube([(math.cos(TAU * k / 14) * radius * 1.02, math.sin(TAU * k / 14) * radius * 0.84, z) for k in range(14)], 0.02, 4, closed=True))
	return bars


def dry_dead(thing, at, node, coat='poor', turn=0.0, seed=0):
	"""What is left in a cage: bones held together by a coat"""
	x, y, z = at
	upper = COATS[coat][0]
	trunk = tube(curve([(0, 0.02, 0.62), (0, 0.05, 0.85), (0.02, 0.03, 1.12), (0, 0, 1.28)], 2), [0.14, 0.15, 0.14, 0.16, 0.18, 0.15, 0.07], 9, flat=0.66).rough(0.05, 0.12, seed)
	shade = tuple(int(upper[i : i + 2], 16) / 255 / b for i, b in ((1, 0.427), (3, 0.40), (5, 0.353)))
	thing.add(trunk.turn(0, 0, turn).move(x, y, z), RAGS(blood=0.1), shade, node=node)
	bones = []
	for side in (-1, 1):
		bones.append(tube(curve([(side * 0.17, 0, 1.18), (side * 0.25, 0.05, 0.92), (side * 0.20, -0.12, 0.68)], 2), 0.026, 5))
		bones.append(tube(curve([(side * 0.09, 0, 0.64), (side * 0.14, -0.18, 0.40), (side * 0.10, 0.02, 0.06)], 2), 0.032, 5))
	thing.add([each.turn(0, 0, turn).move(x, y, z) for each in bones], OLD_BONE, node=node)
	for shape, paint in skull(0.13):
		thing.add(shape.turn(-34, 0, 12 + turn).move(x, y - 0.05, z + 1.30), OLD_BONE if paint.kind == 'bone' else paint, node=node)


def gibbet_1(name):
	made = Bleak(name, dense=1.4, reach=0.35, picture=512)
	made.add(heap(2.0, 1.7, 0.2, 9), MIRE)
	made.add(timber((-0.6, 0, -0.1), (-0.56, 0, 4.0), 0.24, 0.24, 31, 6, 0.045), WOOD)
	made.add(timber((-0.85, 0, 3.74), (0.72, 0, 3.86), 0.19, 0.22, 32, 3, 0.03), WOOD)
	made.add(timber((-0.58, 0, 2.9), (0.05, 0, 3.72), 0.13, 0.15, 33, 2, 0.02), WOOD)
	for z in (3.6, 3.95):
		made.add(tube([(-0.72, -0.14, z), (-0.45, -0.14, z), (-0.45, 0.14, z), (-0.72, 0.14, z)], 0.02, 4, flat=2, closed=True), RUST)
	node = made.node('cage', (0.5, 0, 3.72))
	made.add(chain((0.5, 0, 3.74), (0.5, 0, 3.24), 0, 0.13, 0.017), RUST, node=node)
	made.add([bar.move(0.5, 0, 3.32) for bar in cage()], RUST, node=node)
	dry_dead(made, (0.5, 0, 1.43), node, 'salt', 10, 3)
	crow(made, (0.52, 0.0, 3.16), 80, 0.95)
	made.parts[-1]['node'] = node
	crow(made, (-0.2, 0, 3.92), -30)
	foot_stones(made, -0.58, 0, 6)
	weeds(made, spread(made.r, 7, 1.8, 1.5, hollow=0.4))
	return sway(made, 4.0, of=[node])


def gibbet_2(name):
	"""One that came down, its cage open"""
	made = Bleak(name, dense=1.4, reach=0.35, picture=512)
	made.add(timber((-1.1, 0.35, -0.1), (-1.0, 0.3, 1.35), 0.24, 0.24, 41, 3, 0.04, jag=0.4), WOOD)
	made.add(timber((-0.75, 0.1, 0.16), (1.75, 0.75, 0.12), 0.23, 0.23, 42, 4, 0.04, jag_start=0.35), WOOD)
	made.add([bar.turn(82, 0, 40).move(-0.25, -0.65, 0.33) for bar in cage()], RUST)
	made.add([link.move(0, 0, 0) for link in chain((-0.25, -0.65, 0.06), (0.6, -1.1, 0.03), 0, 0.13, 0.017)], RUST)
	for shape, paint in skull(0.13):
		made.add(shape.turn(14, 20, 70).move(0.1, -1.0, 0.0), OLD_BONE if paint.kind == 'bone' else paint)
	for k in range(9):
		made.add(bone(made.r.uniform(0.25, 0.44), 0.024).turn(0, made.r.uniform(-9, 9), 41 * k).move(made.r.uniform(0.2, 1.2), made.r.uniform(-0.9, 0.0), 0.03), OLD_BONE)
	weeds(made, spread(made.r, 11, 3.0, 2.0))
	return made


# ------------------------------------------------------------------ stakes, banners


def stakes(name):
	"""A row of stakes with what the dead wore on their heads, or the heads"""
	made = Bleak(name, dense=1.4, reach=0.3, picture=512)
	r = made.r
	kind = int(name[-1])
	count = 5 if kind == 1 else 4
	for k in range(count):
		x, y = (-1.6 + 3.2 * k / (count - 1), r.uniform(-0.25, 0.25))
		high, lean = r.uniform(1.7, 2.5), r.uniform(-0.18, 0.18)
		top = (x + lean, y + r.uniform(-0.12, 0.12), high)
		made.add(pole([(x, y, -0.1), (x + lean * 0.4, y, high * 0.5), top], 0.062, k + kind * 9, 7, tip=True), WOOD)
		if kind == 1 and k != 2:
			for shape, paint in helmet():
				old = grim(paint)
				made.add(shape.scale(1.15).turn(r.uniform(-24, 10), r.uniform(-22, 22), r.uniform(0, 360)).move(top[0], top[1], high - 0.06), old)
		else:
			for shape, paint in skull(0.145):
				made.add(shape.turn(r.uniform(-6, 24), r.uniform(-14, 14), r.uniform(-60, 60)).move(top[0], top[1], high - 0.03), OLD_BONE if paint.kind == 'bone' else paint)
		if k % 2:
			people = ('salt', 'kiln', 'wind', 'moth')[(k + kind) % 4]
			made.add(cloth(lambda u, v, x=x, lean=lean, y=y, high=high: (x + lean * 0.7 + 0.06 + u * 0.34 * (1 - 0.3 * v), y - 0.05 + 0.08 * math.sin(v * 5 + u * 3), high * 0.80 - v * 0.95), 0.4, 0.95, 3, 6), torn(people, 0.4, 0.95, 0.7, 0.4, sign=False))
			made.add(lashing((x + lean * 0.75, y, high * 0.80), 0.075, 'z', 3, 0.018, k), HEMP)
	crow(made, (made.parts[0]['shape'].points[:, 0].mean() + 0.12, 0.0, 0.0), 30) if kind == 2 else None
	weeds(made, spread(r, 9, 4.0, 1.2))
	made.sway = {'cloth': (0.25, 1.9, 0.6), 'leaves': (0.12, 0.1, 0.8)}
	return made


def banner_fallen(name):
	"""A people's banner driven through a dead one's shield and left: the pole broken over, the cloth in rags"""
	people = name.split('_')[-1]
	enemy = {'salt': 'wind', 'wind': 'salt', 'kiln': 'moth', 'moth': 'kiln'}[people]
	made = Bleak(name, dense=1.3, reach=0.35, picture=512, sway={'cloth': (0.3, 2.8, 0.7), 'leaves': (0.12, 0.1, 0.8)})
	r = made.r
	lean = r.choice((-1, 1)) * r.uniform(0.5, 0.75)
	made.add(heap(2.3, 1.9, 0.14, len(people) + 40), MUD)
	knee = vec(lean * 0.62, 0.08, 2.35)
	made.add(pole([(0, 0, -0.05), tuple(knee * 0.5), tuple(knee)], 0.06, 3, 7, jag=0.25), WOOD)
	top = knee + vec(lean * 1.5, -0.12, 0.62)
	made.add(pole([tuple(knee + vec(-lean * 0.12, 0.02, -0.04)), tuple((knee + top) / 2 + vec(0, 0, 0.05)), tuple(top)], 0.05, 4, 7), WOOD)
	made.add(lashing(tuple(knee), 0.075, 'z', 4, 0.018, 2), HEMP)
	side = 1 if lean > 0 else -1

	def place(u, v):
		along = knee + (top - knee) * (0.12 + 0.85 * u)
		drop = 1.75 * v * (1 - 0.18 * abs(u - 0.4))
		return (along[0] + side * 0.05 * math.sin(v * 6), along[1] - 0.06 - 0.12 * math.sin(v * 4.2 + u * 4) * v, along[2] - 0.04 - drop)

	wide = float(np.linalg.norm(top - knee)) * 0.85
	made.add(cloth(place, wide, 1.75, 7, 9), torn(people, wide, 1.75, 0.7, 0.6))
	shield = (tower_shield if enemy == 'kiln' else round_shield)(*([enemy] if enemy == 'kiln' else [0.5, enemy]))
	for shape, paint in shield:
		old = WOOD(base=COATS[enemy][0], dark='#2f2a2a', pale='#8d8272') if paint.kind == 'wood' else RUST
		laid = shape.turn(-68, 0, 0).move(0, 0.35, 0.22) if enemy == 'kiln' else shape.turn(12, -8, 0).move(0.05, 0.0, 0.26)
		made.add(laid, old)
	put_body(made, lying(len(people) * 3 + 1, people in ('salt', 'moth'), 0.5), (0.05, -0.32, 0.0), (0, 0, 20 * side), *COATS[enemy], seed=len(people), scale=TALL)
	crow(made, (0.0, 0.30, 0.42), 200, 1.0, 22) if people in ('salt', 'kiln') else None
	weeds(made, spread(r, 9, 2.4, 2.2, hollow=0.4))
	return made


THINGS = {
	'gallows_1': gallows_1, 'gallows_2': gallows_2, 'gallows_tree': gallows_tree, 'breaking_wheel': breaking_wheel, 'gibbet_1': gibbet_1, 'gibbet_2': gibbet_2,
	'stakes_1': stakes, 'stakes_2': stakes,
	**{f'banner_fallen_{people}': banner_fallen for people in ('salt', 'kiln', 'wind', 'moth')},
}
