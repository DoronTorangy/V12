"""
What the moth woods are made of, in the colours of the Mothveil's halls (`packages/folk/art/halls/mothveil.py`): sinewy bark in plum, silk
that is wound and hung, round lamps, wings. First the paints, then the parts.
"""
import math

import numpy as np

import kit
import moth_greens
from kit import Thing
from kiln_stuffs import Hot
from nodes import rgb
from paints import KINDS, Paint
from plants import bunch, pad, spray
from shapes import TAU, Shape, cloth, curve, tube, turned, unit, vec
from shapes import wound as facing_out

# what their lamps burn: the glass, and the light in it
LIGHTS = {'moon': ('#4fc49a', '#a5f5c0'), 'honey': ('#e8892a', '#ffcb66'), 'rose': ('#e04a7c', '#ff9ab8'), 'dusk': ('#7a4fdc', '#b698ff')}


class MothThing(Thing):
	"""A thing whose leaves are cut from the moth woods' own picture"""

	def finish(self):
		others = kit.GREENS
		kit.GREENS = moth_greens.PICTURE
		try:
			return super().finish()
		finally:
			kit.GREENS = others


# ------------------------------------------------------------------ paints


def sinew(p, base='#5f3f78', dark='#392650', pale='#9a7ba8', moss='#4a7f86', mossy=0.5, coarse=1.0):
	"""A living trunk along x: long twisted sinews, pale on their backs, moss where it lies up"""
	along, across, through = p.split(p.plainly)
	turn = along * 0.55
	c, s = p.wave(turn + 1.5708), p.wave(turn)
	at = p.join(along, across * c + through * s, through * c - across * s) + p.attribute('apart')
	strand = p.clouds(at, 0.17 * coarse, (9, 1, 1), 2)
	fine = p.clouds(at, 0.05 * coarse, (14, 1, 1), 2)
	broad = p.clouds(p.place, 1.3, detail=2)
	# (seen from close its plates are on its surface: here only what is broad, and quieter)
	tone = (strand * 0.85 + fine * 0.25 - 0.55) * (0.55 if p.close else 1.0) + 0.55
	face = p.ramp(tone, (0.36, dark), (0.56, base), (0.76, pale))
	face = face * p.mix(0.88, 1.12, broad)
	rings = p.wave(p.length(p.join(across, through, 0)) * 90) * 0.5 + 0.5
	face = p.mix(face, p.mix('#d8b6c8', '#8a5f86', rings * 0.6), p.cut)
	height = strand * 0.16 * coarse + fine * 0.03 * coarse
	up = p.split(p.out)[2]
	tufts = p.clouds(p.place, 0.06, detail=3, rough=0.7)
	where = p.span(up * 0.5 + p.clouds(p.place, 0.6, detail=4) + tufts * 0.12, 1.12 - 0.35 * mossy, 1.22 - 0.35 * mossy)
	face = p.mix(face, p.mix(tuple(v * 0.7 for v in rgb(moss)), tuple(min(1, v * 1.25) for v in rgb(moss)), p.span(tufts, 0.3, 0.7)), where)
	return face, height + where * (0.02 + tufts * 0.03)


def wound(p, base='#dccfe6', dark='#8d78b8', pale='#fffaff', tint=None, light=None, coarse=1.0, sheet=False):
	"""
	Silk wound round a thing along x: threads crossing each other. `light`: what shines through where they lie thin. `sheet`: on a skin laid
	out (x round it, y up it), wound round that
	"""
	along, a, b = p.split(p.plainly)
	turn = p.way_round(b, a)
	if sheet:
		one = p.clouds(p.join(along, a + along * 0.10, 0), 0.10 * coarse, (7, 1, 1), 3)
		other = p.clouds(p.join(along, a - along * 0.13, 7), 0.10 * coarse, (7, 1, 1), 3)
	else:
		one = p.clouds(p.join(turn * 0.14, along * 1.6 + turn * 0.10, 0), 0.06 * coarse, (5, 1, 1), 3)
		other = p.clouds(p.join(turn * 0.14, along * 1.6 - turn * 0.14, 7), 0.06 * coarse, (5, 1, 1), 3)
	thread = p.largest(one, other)
	broad = p.clouds(p.lies, 0.4 * coarse, detail=2)
	# (seen from close its threads are on its surface: here only where it lies thick or thin)
	tone = (thread * 0.8 + broad * 0.25 - 0.6) * (0.4 if p.close else 1.0) + 0.6
	face = p.ramp(tone, (0.42, dark), (0.58, base), (0.74, pale))
	if tint:
		face = p.mix(face, tint, p.span(p.split(p.attribute('own'))[2] + (broad - 0.5) * 0.5, 0.7, 0.1) * 0.6)
	if light is None:
		return face, thread * 0.05 * coarse
	thin = p.span(thread, 0.62, 0.45) * p.span(p.size(p.split(p.attribute('own'))[2] - 0.45), 0.5, 0.1)
	return p.mix(face, light, thin * 0.85), thread * 0.05 * coarse, None, thin


def lampion(p, light='moon', ribs=8):
	"""A round lamp of silk on ribs, x round it from 0 to 1, y up it from 0 to 1"""
	glass, shine = LIGHTS[light]
	x, y, _ = p.split(p.plainly)
	rib = p.span(p.size(p.part(x * ribs) - 0.5), 0.42, 0.47)
	middle = p.span(p.size(y - 0.45), 0.62, 0.05)
	weave = p.clouds(p.lies, 0.05, (1, 5, 1))
	face = p.mix(glass, p.mix(shine, '#ffffff', middle * 0.35), middle * p.mix(0.7, 1.0, weave))
	dark = tuple(v * 0.5 for v in rgb(glass))
	return p.mix(face, dark, rib), rib * 0.01, None, (1 - rib) * p.mix(0.65, 1.0, middle)


def moth_wing(p, base='#b03a66', dark='#4a2a68', pale='#f3c4b0', eye='#8fe0cf', root='#e88a78'):
	"""A moth's wing, x from its root (0) to its edge (1), y from -1 to 1 across: pale rays, a dark hem with pale marks, an eye"""
	x, y, _ = p.split(p.plainly)
	turn = p.way_round(y, x + 0.12)
	far = p.length(p.join(x, y * 0.5, 0))
	ray = p.span(p.size(p.part(turn * 4.2) - 0.5), 0.40, 0.46)
	dust = p.clouds(p.join(x, y), 0.05, detail=4)
	face = p.mix(p.mix(root, base, p.span(far, 0.05, 0.45)), dark, ray * 0.75)
	band = p.span(p.size(far - 0.52 - p.wave(turn * 14) * 0.02), 0.05, 0.025)
	face = p.mix(face, pale, band * (1 - ray * 0.4) * 0.8)
	hem = p.span(far + p.wave(turn * 21) * 0.02, 0.74, 0.79)
	face = p.mix(face, dark, hem)
	mark = p.span(p.size(p.part(turn * 4.2 + 0.5) - 0.5), 0.12, 0.06) * p.span(p.size(far - 0.88), 0.055, 0.03)
	face = p.mix(face, pale, mark)
	spot = p.length(p.join(x - 0.60, (y - 0.16) * 0.55, 0))
	face = p.mix(face, dark, p.span(spot, 0.135, 0.12))
	face = p.mix(face, pale, p.span(spot, 0.105, 0.095))
	face = p.mix(face, eye, p.span(spot, 0.075, 0.065))
	face = p.mix(face, '#2c1a40', p.span(spot, 0.032, 0.024))
	return face * p.mix(0.82, 1.12, dust), dust * 0.004 + ray * 0.012


def canopy(p, base='#6a4a9c', dark='#3f2f70', pale='#a88ad0', hem='#e0b0c4', panels=10.0, light=None):
	"""Heavy silk over a frame, x round it from 0 to 1, y from its top (0) to its hem (1): panels, a border of moons"""
	x, y, _ = p.split(p.plainly)
	fold = p.clouds(p.join(x * 14, y * 0.6), 0.5, detail=3)
	weave = p.clouds(p.place, 0.03, detail=2)
	face = p.ramp(fold * 0.8 + weave * 0.2, (0.3, dark), (0.5, base), (0.72, pale))
	seam = p.span(p.size(p.part(x * panels) - 0.5), 0.47, 0.485)
	face = p.mix(face, hem, seam * 0.7)
	border = p.span(p.size(y - 0.86), 0.075, 0.068)
	face = p.mix(face, tuple(v * 0.75 for v in rgb(dark)), border)
	across = (p.part(x * panels * 2) - 0.5) / (panels * 2) * 9.0
	moon = p.length(p.join(across, (y - 0.86) * 3.2, 0))
	cut = p.length(p.join(across - 0.07, (y - 0.83) * 3.2, 0))
	face = p.mix(face, hem, p.span(moon, 0.17, 0.15) * p.span(cut, 0.13, 0.15))
	edge = p.span(y, 0.955, 0.965)
	return p.mix(face, hem, edge), fold * 0.05 + seam * 0.015


def threaded(p, base='#8a62b8', dark='#4f3a80', pale='#c8a8e0', wide=1.0, tall=2.0, torn=0.12, moons=True):
	"""A hanging of silk, heavy enough to fall in folds, x across and y down in metres: its foot in points, moons down its middle"""
	x, y, _ = p.split(p.plainly)
	fold = p.clouds(p.lies, 0.16, (1, 9, 1), 2)
	weave = p.clouds(p.lies, 0.02, (1, 3, 1))
	face = p.ramp(fold * 0.8 + weave * 0.25, (0.32, dark), (0.52, base), (0.74, pale))
	side = p.smallest(x, wide - x)
	face = p.mix(face, '#e6c4d2', p.span(p.size(side - 0.06 * wide), 0.022, 0.014))
	if moons:
		for at, size in ((0.22, 0.24), (0.45, 0.19), (0.66, 0.14)):
			far = p.length(p.join(x - wide / 2, y - tall * at, 0))
			bite = p.length(p.join(x - wide / 2 - size * 0.28 * wide, y - tall * at + size * 0.12 * wide, 0))
			face = p.mix(face, '#f0d8c0', p.span(far, size * wide, size * wide * 0.93) * p.span(bite, size * wide * 0.80, size * wide * 0.88))
	points = p.size(p.part(x / wide * 3) - 0.5) * 2
	worn = (p.clouds(p.lies, 0.1, (1, 6, 1), 3) - 0.5) * torn * tall
	clear = p.span(tall - y - points * 0.12 * tall + worn, 0.0, 0.012)
	return face, fold * 0.04 + weave * 0.002, clear


def hood(p, base='#8a4aa0', dark='#4f2f80', pale='#d79ad6', spots='#f8e2f0', size=0.6, wide=2.7):
	"""The skin of a great mushroom: streaks run down from its crown to its rim, warts of all sizes, fewer and bigger above"""
	x, y, z = p.split(p.place)
	turn, tall = p.way_round(y, x), p.split(p.attribute('own'))[2]
	streak = p.clouds(p.join(p.wave(turn) * 3, p.wave(turn + 1.5708) * 3, tall * 0.5), 0.22, detail=4)
	face = p.mix(p.mix(base, dark, p.span(tall, 0.42, 0.0)), pale, p.span(tall, 0.62, 1.0) * 0.55)
	face = face * p.mix(0.84, 1.14, streak)
	wart = 0
	for each, share in ((size, 0.45), (size * 0.5, 0.35)):
		spot, number = p.cells(p.bent(p.place, 0.4, 0.05), each)
		wart = p.largest(wart, p.span(spot, 0.34, 0.27) * p.span(number, 1 - share, 1.02 - share))
	return p.mix(face, spots, wart), streak * 0.03 + wart * 0.05


class Hanging(Paint):
	"""A paint of this file with holes cut in it, which moves in the wind"""

	def __call__(self, **more):
		made = super().__call__(**more)
		return Hanging(made.kind, made.over, made.wear, **made.numbers)

	@property
	def cuts(self):
		return True


for each in (sinew, wound, lampion, moth_wing, canopy, threaded, hood):
	KINDS[each.__name__] = each

SINEW = Paint('sinew')
TWIG = Paint('sinew', coarse=0.45, mossy=0.2)
WOUND = Paint('wound')
SILK_ROPE = Paint('rope', base='#d8c8dc', dark='#8f78a8')
PLUM_IRON = Paint('brass', base='#b08a5a', dark='#5a3f4a', pale='#ecd09a', green=0.25)
MOON_STONE = Paint('stone', base='#867fa6', dark='#514a78', pale='#c4bcd6', size=0.7, cracks=0.6)
MOTH_WOOD = Paint('wood', base='#7a5676', dark='#46304f', pale='#b48fa8')


# ------------------------------------------------------------------ parts


def limb(path, radii, sides=7, steps=3, seed=0, ridges=0.0):
	"""A bough or a root along a bent line"""
	return tube(curve([vec(*point) for point in path], steps), radii, sides, caps=(True, True), ridges=ridges, seed=seed)


def along(path, share, steps=6):
	"""A place on a bent line, and the way it goes there"""
	line = curve([vec(*point) for point in path], steps)
	k = min(max(int(share * (len(line) - 1)), 0), len(line) - 2)
	rest = share * (len(line) - 1) - k
	return line[k] + (line[k + 1] - line[k]) * rest, unit(line[k + 1] - line[k])


def bound(at, way, radius, turns=3, thick=0.05, sides=5, steps=12):
	"""Silk rope wound about a limb at `at`"""
	way = unit(vec(*way))
	side = unit(np.cross(way, (0.13, 0.31, 0.94) if abs(way[2]) < 0.8 else (1, 0.1, 0)))
	other = np.cross(way, side)
	path = []
	for k in range(turns * steps + 1):
		angle = TAU * k / steps
		climb = (k / steps - turns / 2) * thick * 1.75
		path.append(vec(*at) + way * climb + (side * math.cos(angle) + other * math.sin(angle)) * (radius + thick * 0.5))
	return tube(path, thick, sides)


def lamp(thing, at, size=0.28, light='moon', drop=0.5, node=None, ribs=8):
	"""A round lamp on its cord, hanging from `at`: its cap, its tassel"""
	x, y, z = at
	low = z - drop - size * 1.7
	profile = [(size * 0.42, 0.0), (size * 0.85, size * 0.35), (size * 1.0, size * 0.85), (size * 0.85, size * 1.35), (size * 0.42, size * 1.7)]
	body = turned(profile, 12, seam=True)
	body.lies[:, 0] /= TAU * size
	body.lies[:, 1] /= body.lies[:, 1].max()
	thing.add(body.move(x, y, low), Hot('lampion', light=light, ribs=ribs), node=node, fine=1.4)
	thing.add(
		turned([(size * 0.50, -0.01), (size * 0.46, size * 0.10), (size * 0.12, size * 0.34), (0.01, size * 0.36)], 10).move(x, y, low + size * 1.66),
		PLUM_IRON, node=node,
	)
	thing.add(
		turned([(0.01, -size * 0.2), (size * 0.30, -size * 0.12), (size * 0.46, 0.0), (size * 0.44, size * 0.06)], 10).move(x, y, low), PLUM_IRON, node=node,
	)
	thing.add(
		tube([(x, y, low - size * 0.15), (x, y, low - size * 0.55), (x, y, low - size * 1.1)], [size * 0.05, size * 0.16, size * 0.10], 6),
		Paint('rope', base='#d06a94', dark='#7a3a6a'), node=node,
	)
	thing.add(tube([(x, y, low + size * 1.9), (x, y, z)], 0.018, 4), SILK_ROPE, node=node)
	return x, y, low + size * 0.85


UPPER = [(0.0, 0.10), (0.18, 0.42), (0.48, 0.82), (0.80, 1.0), (1.0, 0.92), (0.97, 0.62), (0.86, 0.36), (0.62, 0.10), (0.34, -0.06), (0.0, -0.08)]
LOWER = [(0.0, 0.06), (0.30, 0.10), (0.62, 0.02), (0.80, -0.22), (0.76, -0.52), (0.60, -0.74), (0.42, -0.70), (0.24, -0.44), (0.0, -0.12)]


def wing_shape(outline, long, thick=0.07, bow=0.14, steps=2):
	"""One wing from its root at the origin out along x, standing in x and z, bowed to the front: it lies as `moth_wing` asks"""
	rim = curve([vec(x, z, 0) for x, z in outline] + [vec(*outline[0], 0)], steps)[:-1]
	middle = sum(rim) / len(rim)
	lean = math.atan2(middle[1], middle[0])
	far = max(math.hypot(x, z) for x, z, _ in rim)
	points, lies, faces = [], [], []
	count = len(rim)
	for layer in (0, 1):
		for share in (1.0, 0.62, 0.0):
			for x, z, _ in rim if share else [middle]:
				px = middle[0] + (x - middle[0]) * share
				pz = middle[1] + (z - middle[1]) * share
				edge = thick * (0.35 if share == 1.0 else 1.0) / 2
				points.append((px * long, -bow * long * math.sin(px * 2.2) * 0.6 + (edge if layer else -edge), pz * long))
				a, r = math.atan2(pz, px) - lean, math.hypot(px, pz) / far
				lies.append((r * math.cos(a), r * math.sin(a) * 2, 0))
		first = layer * (2 * count + 1)
		for k in range(count):
			n = (k + 1) % count
			ring = [(first + k, first + n, first + count + n, first + count + k), (first + count + k, first + count + n, first + 2 * count)]
			faces += [face[::-1] if layer else face for face in ring]
	size = 2 * count + 1
	for k in range(count):
		n = (k + 1) % count
		faces.append((n, k, k + size, n + size))
	return facing_out(Shape(points, faces, lies, sharp=70))


def moth_wings(thing, at, long, paints=(None, None), turn=0.0, spread=0.0, paint=None):
	"""A pair of wings, upper and lower, opened from `at`; `spread` degrees back from flat"""
	for side in (-1, 1):
		for outline, share, tint in ((UPPER, 1.0, paints[0]), (LOWER, 0.92, paints[1])):
			shape = wing_shape(outline, long * share, long * 0.03)
			shape = shape.scale(side, 1, 1).turn(0, 0, side * spread)
			thing.add(shape.move(0, 0.03 if outline is LOWER else 0, 0).turn(0, 0, turn).move(*at), paint or Paint('moth_wing'), tint, fine=1.3)


def moth_body(thing, at, high, paint=None, turn=0.0):
	"""Its body hanging down from its head, its feelers over that"""
	paint = paint or Paint('fur', base='#b79ac8', dark='#6a4a88', pale='#efe0f0')
	shape = tube(
		[(0, 0, -high * 0.62), (0, -0.05 * high, -high * 0.40), (0, -0.06 * high, -high * 0.12), (0, -0.04 * high, high * 0.08), (0, -0.03 * high, high * 0.2)],
		[high * 0.02, high * 0.10, high * 0.13, high * 0.14, high * 0.06], 9,
	)
	thing.add(shape.turn(0, 0, turn).move(*at), paint)
	thing.add(
		tube(
			[(0, -0.05 * high, high * 0.14), (0, -0.07 * high, high * 0.26), (0, -0.06 * high, high * 0.36)], [high * 0.10, high * 0.10, high * 0.02], 8,
		).turn(0, 0, turn).move(*at),
		paint,
	)
	for side in (-1, 1):
		feeler = curve(
			[
				vec(side * 0.03, -0.07, 0.32) * high, vec(side * 0.16, -0.12, 0.52) * high, vec(side * 0.36, -0.14, 0.60) * high,
				vec(side * 0.50, -0.10, 0.50) * high,
			],
			3,
		)
		thing.add(tube(feeler, [high * 0.018, high * 0.014, high * 0.008], 5).turn(0, 0, turn).move(*at), PLUM_IRON)


def hanging(thing, x0, x1, y, top, tall, folds=4.0, belly=0.12, lean=0.0, node=None, steps=(9, 7), turn=0.0, at=(0, 0, 0), **paint):
	"""A width of silk hung from between two places along x, falling in folds"""
	wide = abs(x1 - x0)

	def place(u, v):
		wave = math.sin(u * folds * TAU) * belly * (0.35 + 0.65 * v)
		gather = 1 - 0.10 * math.sin(v * math.pi)
		x = (x0 + x1) / 2 + (x1 - x0) * (u - 0.5) * gather
		sag = 0.10 * wide * math.sin(u * math.pi) * (1 - v * 0.7)
		return x, y + wave + lean * v, top - sag - tall * v

	thing.add(cloth(place, wide, tall, *steps).turn(0, 0, turn).move(*at), Hanging('threaded', wide=wide, tall=tall, **paint), node=node)


def crown(thing, r, at, radius, tile='veil', count=15, high=0.42):
	"""A cloud of leaves, dark beneath"""
	pad(thing, r, at, radius, radius * high, tile, 'veil_shade', count=count, size=radius * 0.98)


def umbrella(thing, r, stem, at, radius, tile, lobes=5, leaves=8):
	"""A thin roof of leaves in lobes round a higher middle, on ribs that spread from the bough's end `stem`"""
	turn = r.uniform(0, TAU)
	places = [(0.0, 0.0, 0.16, 0.62)]
	for k in range(lobes):
		angle = turn + TAU * k / lobes + r.uniform(-0.25, 0.25)
		far = r.uniform(0.60, 0.80)
		places.append((math.cos(angle) * far, math.sin(angle) * far, r.uniform(-0.20, 0.0), r.uniform(0.44, 0.60)))
	for k, (x, y, up, size) in enumerate(places):
		middle = vec(at[0] + x * radius, at[1] + y * radius, at[2] + up * radius)
		pad(thing, r, middle, size * radius, size * radius * 0.26, tile, 'veil_shade', count=leaves + (3 if k == 0 else 0), size=size * radius * 1.12)
		if k:
			bend = (stem + middle) / 2 - vec(0, 0, radius * 0.10)
			thing.add(limb([stem, bend, middle], [0.05 * radius, 0.035 * radius, 0.012 * radius], 5, 2), TWIG)


def beards(thing, r, start, end, count, long, wide=0.55, tile='beard'):
	"""Lichen or ivy hanging in strands from between two places"""
	start, end = vec(*start), vec(*end)
	for _ in range(count):
		at = start + (end - start) * r.uniform(0.05, 0.95)
		size = r.uniform(0.6, 1.15)
		spray(
			thing, at, (r.uniform(-0.12, 0.12), r.uniform(-0.12, 0.12), -1), long * size, wide * size, tile, droop=0.1, roll=r.uniform(0, TAU), steps=3,
			soft=(0, -0.4, 0.8),
		)


def bearded(thing, r, path, start, end, count, long, wide=0.55, tile='beard'):
	"""The same strands from a bent bough, `start` to `end` of its length: each hangs from the bough itself"""
	for k in range(count):
		at = along(path, start + (end - start) * (k + r.uniform(0.2, 0.8)) / count)[0]
		beards(thing, r, at, at, 1, long, wide, tile)


def blossom(thing, at, size, way=(0, 0, 1), tile='glow_star', roll=0.0):
	bunch(thing, at, way, size, tile, dome=0.22, roll=roll)
