"""
The moth woods, where the night does not end: what stands and is grown there. Trees one walks under, what the Mothveil have hung and bent
between them. What grows on the ground is in `moth_floor.py`.
"""
import math

import moth_floor
from kiln_stuffs import heap
from moth_stuffs import (
	LOWER, MOON_STONE, MOTH_WOOD, PLUM_IRON, SILK_ROPE, SINEW, TWIG, UPPER, WOUND, MothThing, along, bearded, beards, bound, crown, hanging, lamp, limb,
	moth_body, moth_wings, umbrella, wing_shape,
)
from paints import Paint
from plants import tuft
from shapes import TAU, Shape, ball, cloth, curve, hewn, melded, rock, tube, turned, vec


# ------------------------------------------------------------------ trees

# each tree: its trunk's line and how thick, and the cloud of leaves at its end (how wide, which leaves); its roots: how many, how far they stand out,
# how high they leave the trunk; its boughs: where on the trunk, how it goes out from there, how thick, and the leaves at its end; its lamps: under
# which bough (-1: the trunk), how low, which light
TREES = {
	'1': dict(
		trunk=[
			(-0.3, 0, 3.0), (0.7, 0.2, 5.0), (-0.7, 0.3, 7.2), (0.2, 0.5, 9.4), (2.6, 0.6, 11.0), (5.2, 0.3, 11.6),
		], thick=[1.0, 0.82, 0.70, 0.58, 0.40, 0.16], top=(2.7, 'veil'),
		roots=6, reach=3.8, high=4.3, turn=0.35,
		boughs=[
			(0.46, [(-1.6, 0.4, 0.8), (-3.6, 0.9, 1.5), (-5.4, 0.6, 1.3)], 0.36, 2.6, 'veil'), (
				0.60, [(0.4, 1.7, 1.3), (0.1, 3.6, 2.6), (-0.8, 5.2, 3.0)], 0.32, 2.5, 'veil_rose',
			),
			(
				0.72, [(1.0, -1.4, 0.4), (2.0, -3.0, 0.5), (3.6, -4.2, 0.2)], 0.28, 2.0, 'veil',
			), (0.78, [(-0.8, 0.6, 1.4), (-1.9, 1.0, 2.8), (-3.1, 1.5, 3.4)], 0.24, 2.1, 'veil'),
		],
		lamps=[(-1, 1.9, 'moon'), (0, 1.5, 'honey')],
	),
	'2': dict(
		trunk=[
			(-0.8, 0, 2.7), (-1.3, 0.2, 4.4), (0.1, 0.3, 6.4), (2.4, 0.1, 7.7), (4.8, -0.3, 7.9), (6.6, -0.5, 7.2),
		], thick=[1.05, 0.9, 0.74, 0.54, 0.36, 0.13], top=(2.2, 'veil_teal'),
		roots=5, reach=3.5, high=4.0, turn=0.9,
		boughs=[
			(
				0.30, [(-1.4, 0.3, 1.3), (-3.0, 0.7, 3.0), (-4.6, 0.6, 3.9)], 0.42, 2.7, 'veil_teal',
			), (0.46, [(-0.3, 1.5, 1.7), (-1.0, 3.0, 3.2), (-0.8, 4.6, 4.1)], 0.36, 2.6, 'veil'),
			(
				0.60, [(0.4, -0.8, 1.3), (0.2, -2.4, 2.2), (0.9, -4.1, 2.4)], 0.28, 2.0, 'veil_teal',
			), (0.70, [(0.8, 0.8, 1.6), (1.6, 2.0, 2.9), (2.8, 3.2, 3.2)], 0.26, 2.2, 'veil_teal'),
		],
		lamps=[(-1, 1.3, 'rose'), (0, 1.7, 'moon')],
	),
	'3': dict(
		trunk=[(0.2, 0, 3.4), (-1.0, 0.1, 5.8), (-0.4, 0.3, 8.4), (1.5, 0.2, 10.9), (1.3, 0.1, 13.4), (-1.0, 0.0, 14.9), (-3.5, 0.0, 14.4), (-4.4, 0.0, 12.9)],
		thick=[0.95, 0.80, 0.66, 0.56, 0.45, 0.33, 0.21, 0.08], top=(1.8, 'veil_rose'),
		roots=7, reach=3.5, high=4.9, turn=0.1,
		boughs=[
			(
				0.32, [(1.6, 0.3, 0.6), (3.4, 0.4, 1.6), (5.0, 0.1, 1.9)], 0.34, 2.5, 'veil_rose',
			), (0.42, [(-1.4, 0.9, 1.0), (-2.9, 2.2, 2.0), (-4.2, 3.4, 2.1)], 0.32, 2.4, 'veil'),
			(0.52, [(0.4, -1.5, 0.8), (1.3, -3.1, 1.5), (1.2, -4.6, 1.4)], 0.26, 2.0, 'veil'), (
				0.60, [(1.0, 1.5, 1.3), (2.0, 3.2, 2.2), (2.2, 4.7, 2.2)], 0.26, 2.2, 'veil_rose',
			),
			(0.74, [(0.6, 0.2, 0.8), (1.5, 0.3, 1.4), (2.6, 0.2, 1.4)], 0.20, 2.1, 'veil_rose'),
		],
		lamps=[(-1, 0.9, 'moon'), (0, 1.5, 'honey')],
	),
}


def standing_roots(r, foot, count, reach, high, turn, thick=0.46):
	"""Roots that carry a tree over the ground, high enough to walk under: each swings out, stands on its knee and runs on over the earth"""
	made = []
	x, y, _ = foot
	for k in range(count):
		angle = turn + TAU * k / count + r.uniform(-0.2, 0.2)
		far, size = reach * r.uniform(0.84, 1.16), thick * r.uniform(0.7, 1.25)
		swing = r.choice((-1, 1)) * r.uniform(0.5, 1.0)

		def at(out, aside, up):
			return x + math.cos(angle) * far * out - math.sin(angle) * swing * aside, y + math.sin(angle) * far * out + math.cos(angle) * swing * aside, up

		path = [
			at(0, 0, high * 1.08), at(0.34, -0.25, high * 0.97), at(0.70, -0.55, high * 0.74), at(0.88, -0.35, high * 0.44), at(0.86, 0.10, high * 0.18),
			at(1.05, 0.45, 0.05), at(1.36, 0.35, -0.02), at(1.62, -0.35, 0.06), at(1.86, -0.55, -0.2),
		]
		made.append(limb(path, [size * 1.2, size * 1.05, size * 0.92, size * 0.74, size * 0.70, size * 0.74, size * 0.5, size * 0.34, size * 0.10], 8, 3, k))
		# (a smaller one leaves it at its shoulder and comes down beside it)
		if k % 2 == 0:
			beside = [path[1], at(0.55, 0.9, high * 0.66), at(0.66, 1.5, high * 0.32), at(0.84, 1.75, 0.02), at(1.15, 2.3, -0.12)]
			made.append(limb(beside, [size * 0.5, size * 0.42, size * 0.34, size * 0.34, size * 0.08], 6, 3, k + 40))
	return made


def twisted(trunk, thick, turns, share):
	"""A second stem wound round the first, up to `share` of it"""
	line = curve([vec(*point) for point in trunk], 5)
	line = line[: int(len(line) * share)]
	path = []
	for k, at in enumerate(line):
		t = k / (len(line) - 1)
		radius = thick[0] + (thick[-1] - thick[0]) * t * share
		angle = 0.6 + TAU * turns * t
		path.append(at + vec(math.cos(angle), math.sin(angle), 0) * radius * 0.86)
	return tube(path, [thick[0] * 0.50, thick[0] * 0.40, thick[0] * 0.20], 7)


def shelves(thing, at, out, size, light):
	"""Three fungi over each other on a trunk"""
	profile = [(0.25, -0.16), (0.92, -0.05), (1.0, 0.03), (0.80, 0.14), (0.02, 0.24)]
	paint = Paint('glowcap', base='#3f7fa8', light='#a8ffe2', dark='#2f4a80') if light else Paint(
		'cap', base='#a8628e', dark='#5f356e', pale='#eab4d0', spot=0.2,
	)
	for k, (up, aside, share) in enumerate(((0, 0, 1.0), (0.62, 0.45, 0.72), (-0.55, -0.4, 0.62))):
		shape = turned(profile, 12).scale(size * share).turn(0, 8 - 6 * k, math.degrees(math.atan2(out[1], out[0])))
		thing.add(shape.move(at[0] - out[1] * aside * size, at[1] + out[0] * aside * size, at[2] + up * size), paint)


def moth_tree(name):
	"""
	A tree one walks under: it stands on its roots, some 3 m free beneath it. Its leaves are thin umbrellas that hang apart round the trunk, so what is
	under it is seen from above. `_1` 14 high, `_2` 12 and leaning, `_3` 16, curled over like a crook. Points `light1`, `light2` in its lamps
	"""
	about = TREES[name[-1]]
	trunk, thick = about['trunk'], about['thick']
	made = MothThing(name, reach=1.6, picture=1024, sway={'leaves': (0.45, 5.0, max(at[2] for at in trunk))})
	r = made.r
	parts = [limb(trunk, thick, 11, 3, ridges=0.07), twisted(trunk, thick, 1.3, 0.8)]
	parts += standing_roots(r, trunk[0], about['roots'], about['reach'], about['high'], about['turn'])
	ends = [(trunk, *about['top'])]
	for share, way, size, radius, tile in about['boughs']:
		start, _ = along(trunk, share)
		path = [start, *[start + vec(*step) for step in way]]
		parts.append(limb(path, [size, size * 0.80, size * 0.52, size * 0.20], 7, 3))
		ends.append((path, radius, tile))
	made.add(melded(parts, 0.12, 5200, smooth=2, sharp=80), SINEW)
	for path, radius, tile in ends:
		umbrella(made, r, along(path, 0.86)[0], vec(*path[-1]) + vec(0, 0, 0.55), radius, tile)
		bearded(made, r, path, 0.45, 0.95, 4, 1.6, 0.7)
	for k, share in enumerate((0.10, 0.36)):
		at, _ = along(trunk, share)
		angle = -1.9 + k * 1.7
		out = vec(math.cos(angle), math.sin(angle), 0)
		shelves(made, at + out * thick[k] * 0.9, out, 0.62 - 0.1 * k, k == 0)
	for k, (bough, drop, light) in enumerate(about['lamps']):
		at = along(ends[bough + 1][0], 0.94)[0]
		made.node(f'light{k + 1}', lamp(made, at, 0.42, light, drop))
	for share in (0.24, 0.55):
		at, way = along(trunk, share)
		made.add(bound(at, way, thick[int(share * (len(thick) - 1))] * 1.12, 3, 0.07, 5, 14), SILK_ROPE)
	return made


SAPLINGS = {
	'1': (
		[(0, 0, -0.1), (0.25, 0, 1.2), (-0.1, 0.1, 2.5), (0.7, 0.0, 3.6), (1.7, 0, 3.9)],
		[(1.8, 0, 4.2, 1.05, 'veil'), (0.4, 0.4, 4.4, 1.0, 'veil'), (-1.0, 0.1, 3.4, 0.9, 'veil_rose')], -1.0,
	),
	'2': (
		[(0, 0, -0.1), (-0.3, 0.1, 1.1), (0.2, 0, 2.2), (-0.4, 0.1, 3.3), (-1.2, 0, 4.0)],
		[(-1.3, 0, 4.4, 1.05, 'veil_teal'), (0.2, 0.3, 4.1, 0.95, 'veil_teal'), (1.1, -0.2, 3.1, 0.85, 'veil')], 1.1,
	),
}


def moth_sapling(name):
	"""One that has not yet stood up on its roots, 5 high"""
	trunk, crowns, aside = SAPLINGS[name[-1]]
	made = MothThing(name, reach=0.7, sway={'leaves': (0.4, 1.5, 5.0)})
	r = made.r
	parts = [limb(trunk, [0.30, 0.23, 0.18, 0.12, 0.05], 8, 3)]
	start = along(trunk, 0.52)[0]
	parts.append(limb([start, start + vec(aside * 0.5, 0.1, 0.4), start + vec(aside, 0.1, 0.8)], [0.13, 0.09, 0.04], 6, 2))
	for k in range(6):
		angle = TAU * k / 6 + 0.3
		c, s = math.cos(angle), math.sin(angle)
		parts.append(limb([(0, 0, 0.75), (c * 0.34, s * 0.34, 0.42), (c * 0.6, s * 0.6, 0.05), (c * 1.1, s * 1.1, -0.1)], [0.16, 0.12, 0.09, 0.03], 6, 2))
	made.add(melded(parts, 0.05, 1100, smooth=1, sharp=80), SINEW(coarse=0.6))
	for x, y, z, radius, tile in crowns:
		umbrella(
			made, r, min((along(trunk, 0.98)[0], along(trunk, 0.70)[0], start + vec(aside, 0.1, 0.8)), key=lambda at: math.dist(at, (x, y, z))), (x, y, z),
			radius, tile, 4, 6,
		)
	bearded(made, r, trunk, 0.7, 0.98, 4, 0.9, 0.4)
	return made


# ------------------------------------------------------------------ silk


def bent_poles(thing, half, high, lean=0.0, thick=0.10):
	"""Two bent stems, rooted, at x = -half and half, their tips turned to each other. Gives their tips"""
	tips = []
	for side in (-1, 1):
		x = side * half
		path = [
			(x, 0, -0.1), (x + side * 0.22, 0.04, high * 0.4), (x + side * 0.12, -0.03, high * 0.8), (x - side * 0.25, 0, high * 1.0),
			(x - side * 0.55, 0, high * 0.96),
		]
		thing.add(limb(path, [thick * 1.5, thick * 1.1, thick * 0.85, thick * 0.6, thick * 0.25], 7, 3), TWIG)
		for k in range(4):
			angle = TAU * k / 4 + 0.4
			c, s = math.cos(angle), math.sin(angle)
			thing.add(limb([(x, 0, 0.35), (x + c * 0.2, s * 0.2, 0.12), (x + c * 0.5, s * 0.5, -0.06)], [thick * 0.8, thick * 0.6, thick * 0.2], 5, 2), TWIG)
		tips.append(along(path, 0.78)[0])
	return tips


def lantern_string(name):
	"""6 along x: a cord between two bent stems, five round lamps on it. Clip `swing`"""
	made = MothThing(name, reach=0.4, dense=1.2)
	r = made.r
	left, right = bent_poles(made, 3.0, 3.6)
	path = [left + (right - left) * t - vec(0, 0, 0.75 * 4 * t * (1 - t)) for t in [k / 16 for k in range(17)]]
	made.add(tube(path, 0.028, 5), SILK_ROPE)
	turns = {}
	for k, (light, size) in enumerate((('moon', 0.24), ('honey', 0.20), ('rose', 0.27), ('honey', 0.19), ('moon', 0.23))):
		at = path[2 + k * 3]
		node = made.node(f'lamp {k + 1}', at)
		lamp(made, at, size, light, 0.16 + 0.1 * (k % 2), node)
		phase = k * 1.3
		turns[node.replace(' ', '__')] = [(t * 0.45, (4 * math.sin(t * TAU / 8 + phase), 7 * math.sin(t * TAU / 8 + phase + 0.7), 0)) for t in range(9)]
	made.clip('swing', **turns)
	for side, at in ((-1, left), (1, right)):
		made.add(bound(at, (side, 0, 0.6), 0.07, 3, 0.03), SILK_ROPE)
	for k in range(4):
		tuft(made, r, (r.choice((-3, 3)) + r.uniform(-0.3, 0.3), r.uniform(-0.3, 0.3), 0), 4, 0.6, 0.35, 'night_grass')
	return made


def hanging_silk(name):
	"""Three widths of silk drying on a bent bough, 3.4 wide and 3 high"""
	made = MothThing(name, reach=0.5, dense=1.1, picture=1024, sway={'cloth': (0.35, 3.0, 0.4), 'leaves': (0.3, 0.1, 1.0)})
	arch = [(-1.7, 0, -0.1), (-1.85, 0.05, 1.3), (-1.4, 0, 2.7), (0, 0.05, 3.15), (1.45, 0, 2.75), (1.8, -0.05, 1.4), (1.65, 0, -0.1)]
	made.add(limb(arch, [0.17, 0.14, 0.12, 0.11, 0.12, 0.14, 0.18], 8, 4), TWIG(coarse=0.6))
	for x, colours in ((-0.95, {}), (0.02, dict(base='#b8587e', dark='#6e3468', pale='#eaa0b8')), (0.95, dict(base='#3f8a94', dark='#2c4f7a', pale='#94d0c8'))):
		top = 2.95 - 0.28 * abs(x)
		hanging(made, x - 0.43, x + 0.43, -0.12 + 0.06 * x, top, 2.25 - 0.2 * abs(x), 2.0, 0.09, **colours)
		hanging(made, x + 0.40, x - 0.40, 0.14, top, 1.5, 2.0, 0.08, moons=False, **colours)
		made.add(
			tube([(x - 0.46, 0, top + 0.03), (x, 0.0, top + 0.10), (x + 0.46, 0, top + 0.03)], 0.10, 6),
			Paint('canopy', **{key: value for key, value in colours.items() if key != 'moons'})
		)
	for x in (-1.5, 1.52):
		made.add(bound((x, 0, 2.55), (0.4 * (1 if x < 0 else -1), 0, 1), 0.13, 3, 0.035), SILK_ROPE)
	made.add(turned([(0.30, 0), (0.40, 0.18), (0.36, 0.40), (0.30, 0.40), (0.02, 0.30)], 10).move(-0.6, -0.75, 0), MOTH_WOOD)
	made.add(ball((0.28, 0.28, 0.16), 2, 0.3, 3).move(-0.6, -0.75, 0.36), WOUND(tint='#b8587e'))
	for x in (-1.7, 1.65):
		tuft(made, made.r, (x, 0.1, 0), 5, 0.6, 0.35, 'night_grass')
	return made


def cocoon(name):
	"""`_1` three spun fast to the ground and a stump, 2.4 high; `_2` two hung from a bent stem, 3.4 high, the light still in them. Point `light1`"""
	made = MothThing(name, reach=0.5, dense=1.2, sway={'leaves': (0.25, 0.1, 1.0), 'cloth': (0.05, 0, 3)})
	r = made.r
	alive = live_cocoon()
	if name.endswith('1'):
		for x, y, high, wide, turn, lean in ((0, 0.1, 2.4, 0.62, 0, 4), (-0.95, -0.25, 1.5, 0.45, 40, -13), (0.85, -0.35, 1.15, 0.38, 80, 15)):
			shape = tube(
				[(0, 0, -0.05), (0.03, 0, high * 0.22), (-0.03, 0, high * 0.52), (0.02, 0, high * 0.8), (0, 0, high)],
				[wide * 0.62, wide * 0.95, wide, wide * 0.62, wide * 0.08], 14,
			)
			made.add(shape.rough(0.05, 0.35, int(high * 10)).turn(0, lean, turn).move(x, y, 0), alive if high != 1.5 else WOUND(tint='#a08ac8'))
			for k in range(7):
				angle = TAU * k / 7 + 0.2
				c, s = math.cos(angle), math.sin(angle)
				made.add(
					limb(
						[
							(x + c * wide * 0.8, y + s * wide * 0.8, high * r.uniform(0.3, 0.6)), (x + c * wide * 1.35, y + s * wide * 1.35, high * 0.15),
							(x + c * wide * 2.0, y + s * wide * 2.0, -0.02),
						],
						[0.025, 0.03, 0.045], 4, 2,
					),
					WOUND,
				)
		made.node('light1', (0, 0, 1.2))
	else:
		path = [(-0.9, 0.2, -0.1), (-1.15, 0.2, 1.5), (-0.7, 0.1, 3.0), (0.4, 0, 3.55), (1.3, 0, 3.1)]
		made.add(limb(path, [0.24, 0.18, 0.15, 0.11, 0.04], 8, 3), TWIG(coarse=0.6))
		for k in range(5):
			angle = TAU * k / 5
			c, s = math.cos(angle), math.sin(angle)
			made.add(limb([(-0.9, 0.2, 0.5), (-0.9 + c * 0.35, 0.2 + s * 0.35, 0.18), (-0.9 + c * 0.85, 0.2 + s * 0.85, -0.08)], [0.14, 0.1, 0.03], 5, 2), TWIG)
		for x, top, high, wide, paint in ((0.35, 3.45, 2.0, 0.48, alive), (1.15, 3.12, 1.2, 0.30, WOUND(tint='#a08ac8'))):
			shape = tube(
				[(x, 0, top), (x, 0, top - high * 0.2), (x + 0.02, 0, top - high * 0.5), (x - 0.02, 0, top - high * 0.8), (x, 0, top - high)],
				[0.05, wide * 0.6, wide, wide * 0.8, wide * 0.1], 14,
			)
			made.add(shape.rough(0.04, 0.3, int(top * 10)), paint)
			made.add(bound((x, 0, top - 0.02), (1, 0, -0.3), 0.10, 3, 0.03), SILK_ROPE)
		made.node('light1', (0.35, 0, 2.4))
	for k in range(4):
		angle = r.uniform(0, TAU)
		tuft(made, r, (math.cos(angle) * 1.1, math.sin(angle) * 0.9, 0), 4, 0.5, 0.35, 'night_grass')
	return made


def live_cocoon():
	"""Silk with something alight in it"""
	return Paint('cocoon', base='#e2d4f2', dark='#8d78b8', light='#ffb0d4')


def web(name):
	"""3 across, spun between three bent stems, silk bundles in it"""
	made = MothThing(name, reach=0.4, picture=1024, sway={'cloth': (0.06, 3.0, 0.5)})
	for path in (
		[
			(-1.55, 0, -0.1), (-1.75, 0, 1.2), (-1.35, 0, 2.5), (-0.4, 0, 3.35), (0.4, 0, 3.4),
		], [(1.6, 0.1, -0.1), (1.7, 0.05, 1.3), (1.3, 0, 2.7), (0.3, 0, 3.45)],
		[(-1.5, 0.1, 0.15), (-0.6, 0.05, 0.14), (0.6, 0, 0.2), (1.6, 0.1, 0.1)],
	):
		made.add(limb(path, [0.13, 0.11, 0.09, 0.05], 7, 3), TWIG(coarse=0.6))

	def place(u, v):
		x, z = (u - 0.5) * 3.0, 1.75 - (v - 0.5) * 3.0
		far = math.hypot(x, z - 1.75) / 1.5
		return x, 0.12 * (1 - far * far), z

	made.add(cloth(place, 3.0, 3.0, 8, 8), Paint('web', wide=3.0, spokes=15.0, rings=0.19), fine=1.4)
	for x, z, size, turn in ((-0.45, 1.25, 0.16, 25), (0.55, 2.2, 0.12, -40), (0.35, 1.0, 0.09, 70)):
		made.add(
			tube(
				[(0, 0, -size * 1.5), (0, 0, -size * 0.5), (0, 0, size * 0.6), (0, 0, size * 1.6)], [0.01, size * 0.7, size * 0.75, 0.01], 8,
			).turn(0, turn, 0).move(x, 0.03, z),
			WOUND,
		)
	return made


# ------------------------------------------------------------------ what the Mothveil have built, or grown


def moth_gate(name):
	"""6 wide, 6 high, a way of 3.6 between: two trees bowed together, a moth of silk and gilt spread over it. Points `light1`, `light2`"""
	made = MothThing(name, reach=0.9, picture=1024, sway={'leaves': (0.3, 3.0, 6.0), 'cloth': (0.3, 4.2, 1.0)})
	r = made.r
	parts = []
	for side in (-1, 1):
		x = side * 2.45
		line = [
			(x, 0, -0.1), (x + side * 0.4, 0.1, 1.5), (x + side * 0.05, 0.05, 3.2), (x - side * 1.2, 0, 4.6), (x - side * 2.6, -0.05 * side, 5.15),
			(x - side * 3.8, 0.1 * side, 5.7),
		]
		parts.append(limb(line, [0.52, 0.42, 0.38, 0.32, 0.24, 0.08], 9, 3, ridges=0.06))
		for k in range(6):
			angle = TAU * k / 6 + 0.2
			c, s = math.cos(angle), math.sin(angle)
			parts.append(limb(
				[(x, 0, 1.0), (x + c * 0.5, s * 0.5, 0.5), (x + c * 0.9, s * 0.9, 0.08), (x + c * 1.45, s * 1.45, -0.12)], [0.24, 0.2, 0.14, 0.04], 6, 2,
			))
		parts.append(limb([(x + side * 0.2, 0.08, 2.6), (x + side * 0.9, 0.2, 3.7), (x + side * 0.7, 0.2, 4.7)], [0.2, 0.13, 0.04], 6, 2))
		umbrella(made, r, (x + side * 0.72, 0.2, 4.6), (x + side * 0.75, 0.25, 5.1), 1.45, 'veil', 5, 6)
		for z, turns in ((1.35, 4), (3.1, 3)):
			at, way = along(line, 0.2 if z < 2 else 0.42)
			made.add(bound(at, way, 0.46, turns, 0.055), SILK_ROPE)
		beards(made, r, (x - side * 0.6, 0, 3.9), (x - side * 1.6, 0, 4.7), 4, 0.8, 0.35, 'ivy')
		hanging(
			made, side * 1.85, side * 1.05, -0.22, 4.30, 3.1, 2.0, 0.09, base='#b8587e' if side < 0 else '#8a62b8', dark='#6e3468' if side < 0 else '#4f3a80',
			pale='#eaa0b8' if side < 0 else '#c8a8e0',
		)
		made.node('light1' if side < 0 else 'light2', lamp(made, (x + side * 0.72, 0.2, 4.72), 0.3, 'moon' if side < 0 else 'honey', 0.7))
	made.add(melded(parts, 0.075, 3000, smooth=1, sharp=80), SINEW(coarse=0.8))
	moth_wings(made, (0, -0.55, 5.25), 1.75, spread=12)
	moth_wings(made, (0, 0.55, 5.25), 1.5, turn=180, spread=12)
	moth_body(made, (0, -0.72, 5.35), 1.5)
	made.add(limb([(-0.2, -0.6, 5.2), (0, 0, 5.3), (0.2, 0.6, 5.2)], [0.12, 0.16, 0.12], 6, 2), TWIG)
	for side in (-1, 1):
		for k in range(3):
			tuft(made, r, (side * (2.4 + r.uniform(-0.8, 0.8)), r.uniform(-1.1, 1.1), 0), 5, 0.6, 0.4, 'night_grass')
	return made


def moth_pavilion(name):
	"""6 across, 5 high: a canopy of silk on five bent stems over a round floor, cushions and a low table under a great lamp. Point `light1`"""
	made = MothThing(name, reach=0.9, picture=1024, sway={'cloth': (0.25, 3.4, 0.8), 'leaves': (0.3, 0.1, 1.0)})
	r = made.r
	posts = 5
	made.add(turned([(2.75, 0), (2.72, 0.18), (2.6, 0.24), (0.02, 0.26)], 20), MOTH_WOOD)
	for k in range(posts):
		angle = TAU * k / posts + math.pi / 2
		c, s = math.cos(angle), math.sin(angle)
		path = [(c * 2.6, s * 2.6, -0.1), (c * 2.95, s * 2.95, 1.2), (c * 2.75, s * 2.75, 2.6), (c * 1.9, s * 1.9, 3.7), (c * 0.5, s * 0.5, 4.6), (0, 0, 4.9)]
		made.add(limb(path, [0.24, 0.18, 0.15, 0.12, 0.08, 0.05], 7, 3), TWIG(coarse=0.6))
		at, way = along(path, 0.24)
		made.add(bound(at, way, 0.18, 3, 0.04), SILK_ROPE)
		tip = along(path, 0.46)[0] + vec(c, s, 0) * 0.55
		made.add(limb([along(path, 0.46)[0], tip + vec(0, 0, 0.35), tip + vec(c, s, 0) * 0.3 + vec(0, 0, 0.2)], [0.09, 0.06, 0.025], 5, 2), TWIG)
		lamp(made, tip + vec(c, s, 0) * 0.28 + vec(0, 0, 0.2), 0.19, ('moon', 'rose', 'honey', 'moon', 'dusk')[k], 0.25)
		if k != 3 and k != 2:
			middle = angle + TAU / posts / 2
			hanging(
				made, -1.05, 1.05, 0, 3.0, 2.3, 3.0, 0.10, turn=math.degrees(middle) + 90, at=(math.cos(middle) * 2.35, math.sin(middle) * 2.35, 0),
				base='#7a5cae' if k % 2 else '#a8567e', dark='#46387c' if k % 2 else '#63305f', pale='#bfa4de' if k % 2 else '#e49ab4',
			)
	made.add(canopy_roof(3.15, 1.95, 30).move(0, 0, 3.05), Paint('canopy'))
	made.add(turned([(0.20, 0), (0.30, 0.10), (0.16, 0.24), (0.22, 0.40), (0.05, 0.62), (0.01, 0.95)], 10).move(0, 0, 4.92), PLUM_IRON)
	made.node('light1', lamp(made, (0, 0, 4.4), 0.5, 'honey', 0.55))
	table = turned([(0.16, 0), (0.12, 0.25), (0.45, 0.40), (0.62, 0.42), (0.60, 0.52), (0.02, 0.56)], 12)
	made.add(table.move(0, 0, 0.22), Paint('cap', base='#a8628e', dark='#5f356e', pale='#eab4d0', spot=0.25))
	for k in range(5):
		angle = TAU * k / 5 + 0.3
		tint = ('#e8a0b8', '#b0a0f0', '#9fd8d0', '#f0c890', '#d0a0e0')[k]
		made.add(
			ball((0.38, 0.32, 0.15), 2, 0.12, k).turn(0, 0, r.uniform(0, 90)).move(math.cos(angle) * 1.25, math.sin(angle) * 1.25, 0.36),
			Paint('canopy', base='#b8a8c8', dark='#7a6898', pale='#f0e8f4', panels=4.0), tint,
		)
	for y, z in ((-2.95, 0.0), (-3.35, -0.12)):
		made.add(turned([(0.72, 0), (0.70, 0.12), (0.02, 0.15)], 12).move(0, y, z), MOON_STONE)
	return made


def canopy_roof(radius, high, sides):
	"""A dome of silk with its hem in bows, thick: x round it, y down it"""
	points, lies, faces = [], [], []
	rows = 7
	for layer in (0, 1):
		for row in range(rows + 1):
			v = row / rows
			for k in range(sides + 1):
				angle = TAU * k / sides
				bow = abs(math.sin(angle * 2.5 - math.pi / 4 * 5))
				far = radius * math.sin(min(v, 0.93) / 0.93 * math.pi / 2) ** 0.85 * (1 - 0.05 * bow * v) + 0.04
				z = high * math.cos(v * math.pi / 2) ** 0.8 if v < 1 else 0
				z -= 0.28 * v * v * (1 - bow) + (0.22 if row == rows else 0)
				shrink = 0.97 if layer else 1.0
				points.append((math.cos(angle) * far * shrink, math.sin(angle) * far * shrink, z - 0.06 * layer))
				lies.append((k / sides, v, 0))
	columns = sides + 1
	size = columns * (rows + 1)
	for row in range(rows):
		for k in range(sides):
			a = row * columns + k
			faces.append((a, a + columns, a + columns + 1, a + 1))
			faces.append((size + a + 1, size + a + columns + 1, size + a + columns, size + a))
	for k in range(sides):
		a = rows * columns + k
		faces.append((a, a + size, a + size + 1, a + 1))
	return Shape(points, faces, lies, sharp=60)


def stone_moth(name):
	"""A moth of old stone sitting on its plinth, 3 high, moss on it, a light set in its brow"""
	made = MothThing(name, reach=0.5, picture=1024, sway={'leaves': (0.25, 0, 1.0)})
	r = made.r
	mossy = MOON_STONE(over={'lichen': 0.3})
	made.add(hewn(1.7, 1.4, 0.32, 0.07), mossy)
	made.add(hewn(1.35, 1.1, 0.42, 0.07).move(0, 0, 0.3), mossy)
	made.add(tube(curve([(0, 0.25, 0.75), (0, 0.10, 1.05), (0, -0.05, 1.5), (0, -0.12, 1.95)], 3), [0.10, 0.32, 0.40, 0.26], 11), mossy)
	made.add(ball((0.27, 0.27, 0.26), 2).move(0, -0.18, 2.18), mossy)
	for side in (-1, 1):
		made.add(ball(0.11, 2).move(side * 0.17, -0.34, 2.22), Paint('glowcap', base='#4f7fa8', light='#b8ffe6', dark='#3a4a80'))
		feeler = curve([(side * 0.08, -0.24, 2.38), (side * 0.24, -0.34, 2.72), (side * 0.52, -0.30, 2.96), (side * 0.74, -0.18, 2.88)], 3)
		made.add(tube(feeler, [0.055, 0.05, 0.035], 6), mossy)
		for k in range(2):
			made.add(
				limb([(side * 0.2, -0.3, 1.45 - 0.35 * k), (side * 0.45, -0.52, 1.2 - 0.3 * k), (side * 0.36, -0.5, 0.74)], [0.07, 0.06, 0.05], 6, 2), mossy,
			)
	carved = Paint('moth_wing', base='#958cb4', dark='#565080', pale='#d0c8de', eye='#a8b8d0', root='#a9a0c4')
	for side in (-1, 1):
		made.add(wing_shape(UPPER, 1.75, 0.16, 0.10).scale(side, 1, 1).turn(-14, side * 10, side * 28).move(side * 0.12, 0.12, 1.55), carved, fine=1.2)
		made.add(wing_shape(LOWER, 1.35, 0.16, 0.10).scale(side, 1, 1).turn(-10, 0, side * 34).move(side * 0.12, 0.2, 1.45), carved, fine=1.2)
	for k in range(6):
		tuft(made, r, (r.uniform(-0.9, 0.9), r.choice((-0.8, 0.75)) + r.uniform(-0.1, 0.1), 0), 4, 0.55, 0.35, r.choice(('night_grass', 'night_fern')))
	for k in range(3):
		made.add(rock((0.3, 0.25, 0.2), 60 + k, triangles=60).move((-1.0, 0.95, 0.4)[k], (0.4, -0.5, -0.95)[k], 0), mossy)
	return made


def root_stairs(name):
	"""Steps a tree has grown up a bank: 3 wide, 4 deep, up to 2 at the back"""
	made = MothThing(name, reach=0.7, picture=1024, sway={'leaves': (0.3, 0.1, 1.0)})
	r = made.r
	steps = 7
	parts = []
	for side in (-1, 1):
		x = side * 1.5
		parts.append(limb(
			[
				(x + side * 0.7, -2.5, -0.12), (x + side * 0.1, -1.7, 0.42), (x, -0.4, 1.05), (x - side * 0.05, 0.9, 1.75), (x + side * 0.05, 2.0, 2.25),
				(x + side * 0.4, 2.6, 1.9),
			],
			[0.12, 0.27, 0.33, 0.36, 0.36, 0.3], 8, 3,
		))
		parts.append(limb(
			[(x + side * 0.5, -1.2, -0.1), (x + side * 0.42, -0.3, 0.55), (x + side * 0.30, 0.8, 1.2), (x + side * 0.1, 1.9, 1.9)], [0.1, 0.17, 0.2, 0.18], 7,
			3,
		))
	made.add(melded(parts, 0.07, 1500, smooth=1, sharp=80), SINEW(coarse=0.7))
	for k in range(steps):
		y, z = -1.95 + 3.9 * k / (steps - 1), 2.0 * (k + 1) / steps
		bend = r.uniform(-0.10, 0.10)
		tread = tube(
			curve([(-1.6, y + 0.08, z - 0.2), (-0.6, y - 0.05 + bend, z - 0.17), (0.5, y + 0.03 - bend, z - 0.17), (1.6, y + 0.08, z - 0.2)], 3),
			[0.36, 0.38, 0.37, 0.36], 10, flat=1.0,
		)
		tread.points[:, 2] = tread.points[:, 2].clip(None, z)
		made.add(tread, SINEW(coarse=0.6, mossy=0.45), r.choice((None, '#eadcf0', '#e0e4f4')))
	made.add(
		heap(3.2, 4.4, 1.2, 5, 0.04, 4, 14).bent(lambda points: points * (1, 1, 1) + (0, 0.4, -0.1)),
		Paint('moss', dark='#33406a', base='#4f6a88', pale='#86a8a8'),
	)
	for side in (-1, 1):
		for k in range(4):
			y = -1.6 + k * 1.1
			tuft(made, r, (side * r.uniform(1.75, 2.1), y, 0.1 + 0.3 * k), 5, 0.65, 0.4, r.choice(('night_fern', 'moon_fern')), lean=0.9)
	return made


def bridge_height(x):
	return 0.45 + 0.65 * (1 - (x / 4.6) ** 2)


def log_bridge(name):
	"""9 along x, 2.2 wide: a fallen tree over the water, its top worn flat, cords of silk to hold on to; its top at 0.45 at its ends, 1.1 in its middle"""
	made = MothThing(name, reach=0.8, picture=1024, foot=-2.0, stands=False, sway={'leaves': (0.3, 1.0, -0.6)})
	r = made.r
	xs = [-4.7, -3.6, -2.2, -0.8, 0.8, 2.2, 3.6, 4.7]
	log = tube(
		curve([(x, 0.06 * math.sin(x * 1.3), bridge_height(x) - 0.95) for x in xs], 2), [1.12, 1.08, 1.04, 1.02, 1.0, 0.98, 1.0, 1.06], 16, ridges=0.04,
		ridge_count=7, jag=0.5,
	)

	def worn(points):
		for index, (x, y, z) in enumerate(points):
			points[index][2] = min(z, bridge_height(x) + 0.03 * math.sin(x * 5 + y * 3))
		return points

	made.add(log.bent(worn), SINEW(mossy=0.85))
	made.add(
		[tube(
			[(x, -0.95, bridge_height(x) + 0.02), (x + r.uniform(-0.08, 0.08), 0, bridge_height(x) + 0.05), (x, 0.95, bridge_height(x) + 0.02)],
			[0.07, 0.09, 0.07], 6,
		) for x in [-4.0 + 0.8 * k for k in range(11)]],
		TWIG,
	)
	for y in (-1.02, 1.02):
		tops = []
		for k, x in enumerate((-4.1, -2.05, 0, 2.05, 4.1)):
			foot, top = bridge_height(x) - 0.25, bridge_height(x) + 1.05
			made.add(limb([(x, y * 0.95, foot), (x + r.uniform(-0.08, 0.08), y * 1.12, foot + 0.7), (x, y * 1.02, top)], [0.10, 0.08, 0.05], 6, 2), TWIG)
			made.add(bound((x, y * 1.03, top - 0.1), (0, 0, 1), 0.055, 2, 0.03, 4, 8), SILK_ROPE)
			tops.append(vec(x, y * 1.03, top - 0.1))
		for a, b in zip(tops, tops[1:]):
			for low, sag in ((0.0, 0.20), (0.42, 0.14)):
				made.add(tube([a + (b - a) * t - vec(0, 0, low + sag * 4 * t * (1 - t)) for t in (0, 0.25, 0.5, 0.75, 1)], 0.03, 4), SILK_ROPE)
		beards(made, r, (-3.6, y, bridge_height(3.6) - 0.35), (3.6, y, bridge_height(3.6) - 0.35), 9, 1.0, 0.5)
	for x, y, size, light in ((-4.45, -0.95, 0.42, True), (3.9, -1.0, 0.36, False), (-2.9, 1.0, 0.34, False), (1.2, -1.02, 0.30, True)):
		shelves(made, (x, y * 0.98, bridge_height(x) - 0.62), (0, 1 if y > 0 else -1), size, light)
	made.node('light1', lamp(made, (4.1, -1.05, bridge_height(4.1) + 1.0), 0.2, 'honey', 0.06))
	return made


def thorn_wall(name):
	"""Briars grown into a wall, 4 along x and 3 high, dark roses in them; every one meets the next at its ends"""
	made = MothThing(name, reach=0.6, picture=1024, sway={'leaves': (0.12, 0.5, 3.0)})
	r = made.r
	ends = [(-0.25, 0.35, 0.20), (0.30, 0.95, 0.17), (-0.15, 1.55, 0.15), (0.25, 2.15, 0.13), (0.0, 0.05, 0.22)]
	for k, (y, z, thick) in enumerate(ends):
		path = [(-2, y, z), (-1.6, y, z)]
		for step in range(1, 5):
			x = -1.6 + 3.2 * step / 5
			path.append((x, y + r.uniform(-0.45, 0.45), max(0.1, z + r.uniform(-0.55, 0.75) * (1 if k != 4 else 0.3))))
		path += [(1.6, y, z), (2, y, z)]
		line = curve([vec(*point) for point in path], 3)
		made.add(tube(line, [thick, thick * 1.1, thick, thick * 1.1, thick], 7, caps=(False, False), ridges=0.06), TWIG(coarse=0.7, mossy=0.1))
		thorns(made, r, line, thick, 12)
	for k in range(5):
		x = -1.7 + 0.85 * k + r.uniform(-0.15, 0.15)
		side = r.choice((-1, 1))
		path = [
			(x, side * 0.5, -0.1), (x + r.uniform(-0.3, 0.3), side * 0.3, 1.0), (x + r.uniform(-0.5, 0.5), -side * 0.3, 2.1),
			(x + r.uniform(-0.6, 0.6), side * 0.15, 2.95), (x + r.uniform(-1.0, 1.0), side * 0.5, 2.7),
		]
		line = curve([vec(*point) for point in path], 3)
		made.add(tube(line, [0.17, 0.14, 0.11, 0.07, 0.02], 6), TWIG(coarse=0.6, mossy=0.1))
		thorns(made, r, line, 0.11, 7)
	for k in range(18):
		x, z = -1.75 + 3.5 * k / 17, r.uniform(0.45, 2.6)
		side = 1 if k % 2 else -1
		crown(made, r, (x, side * 0.30, z), 0.62, 'briar_leaf', 6)
	for k in range(5):
		x, z = -1.5 + 0.75 * k + r.uniform(-0.2, 0.2), r.uniform(0.8, 2.4)
		rose(made, (x, -0.62 + r.uniform(-0.08, 0.08), z), 0.24 * r.uniform(0.8, 1.2))
		if k % 2:
			rose(made, (x + 0.3, 0.60, z - 0.3), 0.22)
	return made


def thorns(thing, r, line, thick, count):
	for k in range(count):
		at = line[1 + int((len(line) - 3) * (k + 0.5) / count)]
		angle = r.uniform(0, TAU)
		out = vec(r.uniform(-0.4, 0.4), math.cos(angle), math.sin(angle) * 0.9 + 0.15)
		long = thick * r.uniform(1.4, 2.6)
		thing.add(
			tube(
				[at + out * thick * 0.7, at + out * (thick + long * 0.5) + vec(0.02, 0, 0.02), at + out * (thick + long) + vec(0.05, 0, 0.06)],
				[thick * 0.34, thick * 0.2, 0.004], 4, caps=(False, False),
			),
			Paint('plain', base='#c78fae', dark='#7a4a80', pale='#f4d4dc', size=0.2),
		)


def rose(thing, at, size):
	"""A dark rose of thick petals, looking to its side"""
	way = -1 if at[1] < 0 else 1
	for ring, (count, far, long) in enumerate(((5, 0.60, 0.64), (3, 0.24, 0.50))):
		for k in range(count):
			angle = TAU * k / count + ring * 0.6
			petal = ball((long, long * 0.8, 0.20), 1).turn(0, 28 + ring * 18, 0).move(far, 0, ring * 0.24).turn(0, 0, math.degrees(angle)).scale(size)
			thing.add(petal.turn(90 if way < 0 else -90, 0, 0).move(*at), Paint('plain', base='#a8305c', dark='#5f1f4f', pale='#e0688c', size=0.12))


THINGS = {
	'moth_tree_1': moth_tree, 'moth_tree_2': moth_tree, 'moth_tree_3': moth_tree, 'moth_sapling_1': moth_sapling, 'moth_sapling_2': moth_sapling,
	'lantern_string': lantern_string, 'hanging_silk': hanging_silk, 'cocoon_1': cocoon, 'cocoon_2': cocoon, 'web': web,
	'moth_gate': moth_gate, 'moth_pavilion': moth_pavilion, 'stone_moth': stone_moth, 'root_stairs': root_stairs, 'log_bridge': log_bridge,
	'thorn_wall_1': thorn_wall, 'thorn_wall_2': thorn_wall, **moth_floor.THINGS,
}
