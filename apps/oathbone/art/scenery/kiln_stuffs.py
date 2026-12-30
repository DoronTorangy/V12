"""
What the Coldforge's things are made of, in the colours of their buildings (`packages/folk/art/halls/coldforge.py`): big leaning brick held by
iron, pale brick for arches, cream ware mended with gold, clay faces with horns, and fire. First the paints, then the parts.
"""
import math
import random

import numpy as np

from nodes import rgb
from paints import KINDS, Paint
from shapes import TAU, Shape, beam, curve, flat, hewn, tube, turned, unit, vec, wound

CREAM, OXIDE, GOLD = '#efe2cb', '#b8371f', '#e3ac45'
SEA, COBALT = '#1f8f7c', '#2a5fae'
FLAME, HOT, WHITE_HOT = '#ee560f', '#ff8f1f', '#ffc64a'


# ------------------------------------------------------------------ paints


class Hot(Paint):
	"""A paint of this file that shines"""

	def __call__(self, **more):
		made = super().__call__(**more)
		return Hot(made.kind, made.over, made.wear, **made.numbers)

	@property
	def shines(self):
		return True


def _teeth(p, x, share, every):
	"""A row of triangles: `share` how far up the row a place is"""
	across = p.size(p.part(x / every) - 0.5) * 2
	return p.span(1 - share - across, 0.0, 0.06) * p.span(share, 0.0, 0.04)


def _curl(p, x, y, wide, turns=2.2):
	"""Their sign, a curl of smoke, `wide` across round the origin"""
	far = p.length(p.join(x, y, 0))
	line = p.size(p.part(far * (2 * turns / wide) - p.way_round(y, x) * 0.15915) - 0.5)
	return p.span(line, 0.34, 0.24) * p.span(far, wide * 0.5, wide * 0.47)


def ware(p, base=CREAM, sign=OXIDE, teeth=(), lines=(), curls=(), gold=0.6, soot_from=None):
	"""
	Fired and glazed: crackled, mended with gold. By metres round it and up it: `teeth` (low, high, every) rows of triangles, `lines`
	(at, wide) round it, `curls` (x, y, wide)
	"""
	x, y, _ = p.split(p.plainly)
	broad, fine = p.clouds(p.lies, 0.5, detail=3), p.clouds(p.lies, 0.2)
	dark = tuple(c * 0.74 for c in rgb(base))
	face = p.mix(dark, base, p.span(broad * 0.7 + fine * 0.3, 0.32, 0.56))
	crackle = p.span(p.cells(p.bent(p.lies, 0.2, 0.03), 0.11, feature='DISTANCE_TO_EDGE'), 0.035, 0.0)
	face = p.mix(face, tuple(c * 0.6 for c in rgb(base)), crackle * 0.3)
	for low, high, every in teeth:
		face = p.mix(face, sign, _teeth(p, x, (y - low) / (high - low), every) * 0.95)
	for at, wide in lines:
		face = p.mix(face, sign, p.span(p.size(y - at), wide * 0.55, wide * 0.42) * 0.95)
	for cx, cy, wide in curls:
		face = p.mix(face, sign, _curl(p, x - cx, y - cy, wide) * 0.95)
	height = broad * 0.012 - crackle * 0.002
	if gold:
		seam = p.span(p.size(p.clouds(p.lies, 0.75, detail=2) - 0.5), 0.013, 0.006) * p.span(p.clouds(p.lies, 1.1, detail=1), 0.44, 0.52)
		face = p.mix(face, p.mix('#8e5a22', GOLD, p.span(fine, 0.3, 0.5)), seam * gold * 1.5)
		height = height + seam * 0.01
	if soot_from is not None:
		face = p.mix(face, '#3a3040', p.span(y + (fine - 0.5) * 0.25, soot_from, soot_from + 0.3) * 0.85)
	return face, height


def horned(p, long=1.0):
	"""A clay horn along x: cream, its point dipped in red, a gold ring between"""
	along = p.split(p.plainly)[0]
	share = along / long
	ring = p.wave(along * 34) * 0.5 + 0.5
	face = p.mix(p.mix('#b98f6a', CREAM, p.span(share, 0.0, 0.18)), '#d9bf9c', ring * 0.45 * p.span(share, 0.55, 0.3))
	face = p.mix(face, p.mix(OXIDE, '#e0662c', p.span(share, 0.75, 1.0)), p.span(share, 0.60, 0.62))
	band = p.span(p.size(share - 0.60), 0.032, 0.024)
	return p.mix(face, GOLD, band), ring * 0.012 * p.span(share, 0.55, 0.3) + band * 0.012


def clay_face(p, frown=0.6):
	"""A mask as they hang over doors. It lies from -1 to 1 across and from 0 at its brow to 1 at its chin"""
	x, v, _ = p.split(p.plainly)
	side = p.size(x)
	at = p.join(x, v)
	broad = p.clouds(at, 0.35, detail=3)
	face = p.mix(tuple(c * 0.78 for c in rgb(CREAM)), CREAM, p.span(broad, 0.32, 0.55))
	seam = p.span(p.size(p.clouds(at, 0.5, detail=2) - 0.5), 0.012, 0.006) * p.span(p.clouds(at, 0.8, detail=1), 0.46, 0.52)
	face = p.mix(face, GOLD, seam)
	brow = 0.36 - frown * 0.26 * side + 0.10 * side**3
	brows = p.span(p.size(v - brow + 0.015), 0.062, 0.050) * p.span(side, 0.10, 0.14) * p.span(side, 0.90, 0.84)
	face = p.mix(face, OXIDE, brows)
	slant = 0.52 - frown * 0.10 * (side - 0.46) / 0.2
	eye = p.length(p.join((side - 0.46) / 0.25, (v - slant) / 0.085, 0))
	pupil = p.length(p.join((side - 0.43) / 0.05, (v - slant) / 0.075, 0))
	lit_ = p.span(eye, 0.92, 0.80) * p.span(pupil, 0.8, 1.0)
	face = p.mix(face, '#3a1820', p.span(eye, 1.32, 1.20))
	face = p.mix(face, p.mix(FLAME, WHITE_HOT, p.span(eye, 0.6, 0.2)), lit_)
	nose = p.span(p.size(side - 0.055 - (v - 0.62) * 0.2), 0.022, 0.012) * p.span(v, 0.40, 0.44) * p.span(v, 0.74, 0.70)
	face = p.mix(face, OXIDE, nose)
	face = p.mix(face, OXIDE, p.span(side, 0.05, 0.03) * p.span(v, 0.10, 0.12) * p.span(v, 0.30, 0.26))
	for k in range(3):
		stripe = p.size(v - 0.70 - k * 0.075 + (side - 0.7) * 0.25)
		face = p.mix(face, OXIDE, p.span(stripe, 0.020, 0.012) * p.span(side, 0.60, 0.64) * p.span(side, 0.93, 0.88))
	face = p.mix(face, GOLD, p.largest(p.span(side, 0.95, 0.965), p.span(v, 0.97, 0.98)))
	# (its top edge, seen from above: the bare clay it is made of, coarse and sooty)
	grain = p.clouds(p.place, 0.09, detail=4)
	face = p.mix(face, p.ramp(grain, (0.3, '#5f3a3a'), (0.5, '#a4583c'), (0.72, '#c98058')), p.span(v, 0.035, 0.02))
	return face, broad * 0.01 + brows * 0.02, None, lit_


def coals(p, size=0.15, heat=0.4, dim=1.0):
	"""Embers in a heap: dark crusts, fire in the cracks between, one here and there (`heat`: how many) hot all through"""
	near, which = p.cells(p.place, size)
	edge = p.cells(p.place, size, feature='DISTANCE_TO_EDGE')
	through = p.span(which, heat, heat - 0.06) * p.span(near, 0.75, 0.25)
	crack = p.span(edge, 0.13, 0.02)
	face = p.mix('#7a2a1c', '#4a2430', p.span(near, 0.7, 0.3) * 0.85)
	face = p.mix(face, p.mix('#d8430f', HOT, p.span(near, 0.45, 0.1)), through)
	face = p.mix(face, p.mix(FLAME, HOT, p.span(crack, 0.5, 1.0)), crack) * dim
	return face, near * -0.35 * size, None, p.largest(crack, through)


def furnace(p, wide=1.0, high=1.0, much=1.0, dim=0.8):
	"""
	The fire seen past the sides of its mouth, from its middle and foot: bright at its foot, tongues of it, deep red above. `dim`: how much of its
	brightness it keeps. A map puts a lamp before a fire, which lights the paint once more: at 1 a big fire turns white in the game
	"""
	x, y, _ = p.split(p.plainly)
	tongues = p.clouds(p.plainly, 1.0, (0.10 * wide, 0.40 * high, 1), 3) - 0.5
	coil = p.clouds(p.bent(p.plainly, 0.3 * wide, 0.2 * wide), 0.22 * wide, detail=3) - 0.5
	rise = y / high + p.size(x / wide) * 0.8 + tongues * 1.1 + coil * 0.45
	face = p.ramp(rise / 1.4, (0.08, WHITE_HOT), (0.25, HOT), (0.44, FLAME), (0.62, '#c4360e'), (0.82, '#7d1d14'))
	return face * (dim, dim * 0.92, dim * 0.6), 0.0, None, much


def lining(p, deep=1.0, much=0.95, dim=0.8):
	"""The inside of a mouth, x round it and y into it: soot at its lip, aglow at its back"""
	inward = p.span(p.split(p.plainly)[1], 0.0, deep)
	between, number = p.bricks(p.plainly, 0.42, 0.24, 0.018)
	face = p.ramp(number, (0.1, '#5d2a24'), (0.6, '#8a3a22'), (0.95, '#a8502c'))
	face = p.mix(face, '#3f2326', between)
	face = p.mix(face, p.mix('#d9430f', HOT, p.span(inward, 0.5, 1.0)), inward * p.mix(0.95, 0.7, between))
	face = face * p.mix(1.0, dim, inward)
	return face, (1 - between) * 0.03, None, inward * much


def ice(p, base='#a9d4ea', dark='#6f9cc6', pale='#f2fbff'):
	"""Ice hanging along x: rings of it, white in its middle"""
	along = p.split(p.plainly)[0]
	ring = p.clouds(p.join(along, 0, 0), 0.05, detail=2)
	broad = p.clouds(p.place, 0.15)
	return p.ramp(broad * 0.6 + ring * 0.45, (0.3, dark), (0.52, base), (0.74, pale)), ring * 0.012


for each in (ware, horned, clay_face, coals, furnace, lining, ice):
	KINDS[each.__name__] = each

BRICK = Paint('brick', base='#a3472d', dark='#5f2f2b', pale='#d07a4c', wide=0.42, high=0.175, mortar='#54382f', over={'soot': 0.22, 'soot at': 3.0})
PALE_BRICK = Paint('brick', base='#b8633f', dark='#7c3b2c', pale='#dd9562', wide=0.42, high=0.175, mortar='#5f4236')
WEDGE = Paint('stone', base='#bb6a45', dark='#7e4030', pale='#e2a170', size=0.35, cracks=0.4)
BLOCK = Paint('stone', base='#8a5544', dark='#5f3a3a', pale='#bd8a6a', size=0.6, cracks=0.6)
BASALT = Paint('stone', base='#625b72', dark='#3f3a50', pale='#a096a8', size=0.7, cracks=0.35)
KILN_IRON = Paint('iron', base='#5f5969', dark='#393344', pale='#a39bab', rust=0.4)
TIMBER = Paint('wood', base='#7d4f38', dark='#432a26', pale='#b07c52')
COALS = Hot('coals')
SNOW = Paint('plain', base='#dfe9f7', dark='#a5b8dc', pale='#fbfdff', size=0.8, relief=0.02, wear=0.3)
ICE = Paint('ice', wear=0.5)
ASH = Paint('plain', base='#8d8290', dark='#5a5061', pale='#c2b6ba', size=0.35, relief=0.03)
HOLLOW = Paint('plain', base='#4a3440', dark='#33243a', pale='#66464a', size=0.4)


# ------------------------------------------------------------------ parts of brick


def block(wide, deep, high, seed=0, chamfer=0.05, uneven=0.03):
	"""A stone that was squared by hand"""
	return hewn(wide, deep, high, chamfer).rough(uneven, max(wide, deep, high) * 0.7, seed)


def loose_brick(turn=0.0, at=(0, 0, 0), tilt=(0, 0)):
	return beam((-0.2, 0, 0.08), (0.2, 0, 0.08), 0.2, 0.165).turn(tilt[0], tilt[1], turn).move(*at)


def storey(wide, deep, high, top=0.88, uneven=0.06, seed=0, step=0.9, lid=True):
	"""A box of brick that narrows upwards to `top` of its foot, standing on the origin: its courses run round it"""
	corners = [(-wide / 2, -deep / 2), (wide / 2, -deep / 2), (wide / 2, deep / 2), (-wide / 2, deep / 2)]
	rows = max(1, round(high / step))
	points, lies, faces, run = [], [], [], 0.0
	for k in range(4):
		(ax, ay), (bx, by) = corners[k], corners[(k + 1) % 4]
		long = math.hypot(bx - ax, by - ay)
		columns = max(1, round(long / step))
		first = len(points)
		for row in range(rows + 1):
			up = row / rows
			size = 1 - (1 - top) * up
			for column in range(columns + 1):
				along = column / columns
				points.append(((ax + (bx - ax) * along) * size, (ay + (by - ay) * along) * size, high * up))
				lies.append((run + long * along, high * up, 0))
		for row in range(rows):
			for column in range(columns):
				a = first + row * (columns + 1) + column
				faces.append((a, a + 1, a + columns + 2, a + columns + 1))
		run += long + 0.21
	if lid:
		first = len(points)
		points += [(x * top, y * top, high) for x, y in corners]
		lies += [(x + 30, y, 0) for x, y in corners]
		faces.append((first, first + 1, first + 2, first + 3))
	return Shape(points, faces, lies).rough(uneven, 1.1, seed)


def quoins(wide, deep, high, top=0.88, size=0.5, seed=0, corners=((-1, -1), (1, -1), (1, 1), (-1, 1))):
	"""Big blocks up the corners of a `storey`, one long this way, the next that"""
	r = random.Random(f'quoins{seed}')
	many = max(2, round(high / 0.36))
	made = []
	for k in range(many):
		up = k / many
		size_here = 1 - (1 - top) * up
		for index, (x, y) in enumerate(corners):
			along_x = (k + index) % 2
			long, short = size, size * 0.66
			w, d = (long, short) if along_x else (short, long)
			out = r.uniform(0.03, 0.09)
			place = (x * (wide / 2 * size_here + out - w / 2), y * (deep / 2 * size_here + out - d / 2), high * up)
			made.append(block(w, d, high / many * 0.96, k * 4 + index + seed, 0.04, 0.02).move(*place))
	return made


def row_of(count, start, end, size, seed=0, tilt=2.0, chamfer=0.04):
	"""Blocks side by side from one place to another, `size` (deep, high), no two alike"""
	r = random.Random(f'row{seed}{start}')
	start, end = vec(*start), vec(*end)
	way = end - start
	long = float(np.linalg.norm(way))
	turn = math.degrees(math.atan2(way[1], way[0]))
	shares = np.cumsum([0] + [r.uniform(0.8, 1.2) for _ in range(count)])
	shares = shares / shares[-1]
	made = []
	for k in range(count):
		wide = (shares[k + 1] - shares[k]) * long
		at = start + way * (shares[k] + shares[k + 1]) / 2
		stone = hewn(wide * 0.97, size[0] * r.uniform(0.94, 1.06), size[1] * r.uniform(0.92, 1.08), chamfer)
		made.append(stone.turn(r.uniform(-tilt, tilt), r.uniform(-tilt, tilt), turn + r.uniform(-tilt, tilt)).move(*at))
	return made


def arch_line(gap, rise, steps=10):
	"""The edge of a round-headed way, from its left foot over its top to its right foot: (x, z)"""
	radius = gap / 2
	legs = rise - radius
	over = [(-math.cos(angle) * radius, legs + math.sin(angle) * radius) for angle in np.linspace(0, math.pi, steps + 1)]
	return [(-radius, 0.0), *over, (radius, 0.0)]


def pierced(wide, high, deep, gap, rise, steps=10):
	"""A wall along x with a round-headed way through it: before, behind, its ends and its top"""
	radius, legs = gap / 2, rise - gap / 2
	corner = math.atan2(high - legs, wide / 2)
	angles = sorted({*np.linspace(0, math.pi, steps + 1), corner, math.pi - corner})
	inner = [(-radius, 0.0)]
	outer = [(-wide / 2, 0.0)]
	for angle in angles:
		c, s = -math.cos(angle), math.sin(angle)
		reach = min((wide / 2) / max(abs(c), 1e-6), (high - legs) / max(s, 1e-6))
		inner.append((c * radius, legs + s * radius))
		outer.append((c * reach, legs + s * reach))
	inner.append((radius, 0.0))
	outer.append((wide / 2, 0.0))
	count = len(inner)
	points, lies, faces = [], [], []
	for y in (-deep / 2, deep / 2):
		first = len(points)
		points += [(x, y, z) for x, z in inner] + [(x, y, z) for x, z in outer]
		lies += [(x + 20 * y, z, 0) for x, z in inner] + [(x + 20 * y, z, 0) for x, z in outer]
		for k in range(count - 1):
			face = (first + k, first + count + k, first + count + k + 1, first + k + 1)
			faces.append(face if y < 0 else face[::-1])
	for ax, az, bx, bz in ((wide / 2, 0, wide / 2, high), (wide / 2, high, -wide / 2, high), (-wide / 2, high, -wide / 2, 0)):
		first = len(points)
		long = math.hypot(bx - ax, bz - az)
		points += [(ax, -deep / 2, az), (ax, deep / 2, az), (bx, deep / 2, bz), (bx, -deep / 2, bz)]
		lies += [(0, 0, 0), (deep, 0, 0), (deep, long, 0), (0, long, 0)]
		faces.append((first, first + 1, first + 2, first + 3))
	return Shape(points, faces, lies)


def way_through(gap, rise, deep, steps=10):
	"""The inside of such a way, seen from within: x round it, y into it from its front"""
	line = arch_line(gap, rise, steps)
	points, lies, faces, run = [], [], [], 0.0
	for k, (x, z) in enumerate(line):
		run += math.hypot(x - line[k - 1][0], z - line[k - 1][1]) if k else 0
		points += [(x, -deep / 2, z), (x, deep / 2, z)]
		lies += [(run, 0, 0), (run, deep, 0)]
	for k in range(len(line) - 1):
		faces.append((k * 2, k * 2 + 1, k * 2 + 3, k * 2 + 2))
	return Shape(points, [face[::-1] for face in faces], lies, sharp=50)


def arch_stones(gap, rise, thick, deep, count=11, seed=0, keystone=1.35, legs=True, chamfer=0.04):
	"""The wedges of a round arch, a bigger one at its top, and the blocks its feet are built of"""
	r = random.Random(f'arch{seed}')
	radius, foot = gap / 2, rise - gap / 2
	made = []
	for k in range(count):
		low, high = math.pi * k / count + 0.008, math.pi * (k + 1) / count - 0.008
		middle = k == count // 2
		out = radius + thick * (keystone if middle else r.uniform(0.92, 1.08))
		near = radius - (thick * 0.14 if middle else 0)
		outline = [(math.cos(angle) * far, foot + math.sin(angle) * far) for angle, far in ((low, near), (low, out), (high, out), (high, near))]
		stands = deep * (1.18 if middle else r.uniform(0.96, 1.06))
		made.append(flat(outline, stands, chamfer))
	if legs and foot > 0.1:
		many = max(1, round(foot / (thick * 0.85)))
		for side in (-1, 1):
			for k in range(many):
				wide = thick * (1.25 if k % 2 else 0.98)
				made.append(block(
					wide, deep * r.uniform(0.98, 1.08), foot / many * 0.97, k + seed, chamfer, 0.02,
				).move(side * (radius + wide / 2), 0, foot * k / many))
	return made


def fire_mouth(thing, at, gap, rise, deep, thick=0.3, count=9, seed=0, turn=0.0, stones=WEDGE, bed=True, fine=1.0, much=1.0, dim=0.8):
	"""A mouth with fire in it, standing `deep` out of a wall at `at` (the middle of its foot): its arch, its lining, the fire and its coals"""
	def put(shape, paint, **more):
		shapes = shape if isinstance(shape, list) else [shape]
		thing.add([each.turn(0, 0, turn).move(*at) for each in shapes], paint, **more)

	put([each.move(0, -deep / 2, 0) for each in arch_stones(gap, rise, thick, deep, count, seed)], stones)
	put(way_through(gap, rise, deep).move(0, -deep / 2, 0), Hot('lining', deep=deep, much=0.95 * much, dim=dim), fine=fine)
	line = arch_line(gap, rise)
	middle = len(line)
	points = [(x, -0.02, z) for x, z in line] + [(0, -0.02, rise * 0.4)]
	put(
		Shape(points, [(k + 1, k, middle) if k + 1 < middle else (0, k, middle) for k in range(middle)], [(x, z, 0) for x, _, z in points]).turn(0, 0, 0),
		Hot('furnace', wide=gap, high=rise, much=much, dim=dim), fine=fine,
	)
	if bed:
		put(
			heap(gap * 0.98, deep * 0.9, min(rise * 0.2, 0.9), seed).move(0, -deep * 0.45, 0),
			Hot('coals', size=max(0.14, gap * 0.07), dim=min(1.0, dim * 1.15)), fine=fine,
		)


def _open_rings(shape):
	"""The rings of open edges in a shape, points at one place taken for one: each a list of its points' numbers, in order"""
	places = {}
	same = [places.setdefault(tuple(np.round(point, 4)), k) for k, point in enumerate(shape.points)]
	edges = {}
	for face in shape.faces:
		ring = [same[k] for k in face]
		for a, b in zip(ring, ring[1:] + ring[:1]):
			if a != b:
				edges[a, b] = edges.get((a, b), 0) + 1
	after = {a: b for a, b in edges if (b, a) not in edges}
	rings = []
	while after:
		start, at = after.popitem()
		ring = [start]
		while at != start and at in after:
			ring.append(at)
			at = after.pop(at)
		if at == start and len(ring) > 2:
			rings.append(ring)
	return rings


def closed(shape):
	"""The same with its open ends shut, for what will be blown apart: a hoop gets its inner side, a keg its bottom"""
	rings = _open_rings(shape)
	if not rings:
		return shape
	points, lies, ends, faces = list(shape.points), list(shape.lies), list(shape.ends), list(shape.faces)

	def add(place, lie):
		points.append(place)
		lies.append(lie)
		ends.append(1.0)
		return len(points) - 1

	middles = [np.mean([shape.points[k] for k in ring], axis=0) for ring in rings]
	wide = [np.linalg.norm(shape.points[ring[0]] - middle) for ring, middle in zip(rings, middles)]
	if len(rings) == 2 and len(rings[0]) == len(rings[1]) and np.linalg.norm(middles[0] - middles[1]) < 0.4 * wide[0]:
		one = [add(shape.points[k], shape.lies[k]) for k in rings[0]]
		two = [min(rings[1], key=lambda other, k=k: np.linalg.norm(shape.points[other] - shape.points[k])) for k in rings[0]]
		two = [add(shape.points[k], shape.lies[k]) for k in two]
		count = len(one)
		faces += [(one[(k + 1) % count], one[k], two[k], two[(k + 1) % count]) for k in range(count)]
	else:
		for ring, middle in zip(rings, middles):
			rim = [add(shape.points[k], shape.lies[k]) for k in ring]
			heart = add(middle, np.mean([shape.lies[k] for k in ring], axis=0))
			faces += [(rim[(k + 1) % len(rim)], rim[k], heart) for k in range(len(rim))]
	return Shape(points, faces, lies, ends, shape.sharp)


def heap(wide, deep, high, seed=0, rough=0.12, rings=4, sides=12):
	"""What was poured in one place: coals, ash, slag, snow"""
	profile = [(math.cos(math.pi / 2 * k / rings), math.sin(math.pi / 2 * k / rings) ** 1.3) for k in range(rings + 1)]
	made = turned([(max(radius, 0.001), up) for radius, up in profile], sides).scale(wide / 2, deep / 2, high)
	return made.rough(rough * min(wide, deep), max(0.25, min(wide, deep) * 0.35), seed)


# ------------------------------------------------------------------ iron


def rivet(at, way, size=0.045):
	"""The head of a nail, looking along `way`"""
	at, way = vec(*at), unit(vec(*way))
	return tube([at, at + way * size * 0.7], [size, size * 0.6], 6, caps=(False, True))


def girdle(wide, deep, z, high=0.13, thick=0.05, rivets=True):
	"""A flat band of iron round a square stack, bolted before"""
	x, y = wide / 2 + thick / 2, deep / 2 + thick / 2
	made = [
		beam((-x - thick / 2, -y, z), (x + thick / 2, -y, z), thick, high), beam((-x - thick / 2, y, z), (x + thick / 2, y, z), thick, high),
		beam((-x, -y, z), (-x, y, z), thick, high), beam((x, -y, z), (x, y, z), thick, high),
	]
	if rivets:
		for side in (-1, 1):
			made += [rivet((side * wide * 0.36, -y - thick / 2, z), (0, -1, 0)), rivet((side * (x + thick / 2), 0, z), (side, 0, 0))]
	return made


def band(radius, z, high=0.13, thick=0.05, sides=16, bolts=2):
	"""A flat band of iron round a round stack: it lies along x round it"""
	made = [turned([(radius, z - high / 2), (radius + thick, z - high / 2 + 0.012), (radius + thick, z + high / 2 - 0.012), (radius, z + high / 2)], sides)]
	for k in range(bolts):
		angle = -math.pi / 2 + (k - (bolts - 1) / 2) * 0.35
		way = (math.cos(angle), math.sin(angle), 0)
		made.append(rivet((way[0] * (radius + thick), way[1] * (radius + thick), z), way, 0.05))
	return made


# ------------------------------------------------------------------ ware


def leaning(way, high, bow=1.3):
	"""For `bent`: the higher, the further `way` (metres at `high`)"""
	def bend(points):
		share = np.clip(points[:, 2:] / high, 0, None) ** bow
		points[:, :2] += vec(*way) * share
		return points
	return bend


def vessel(profile, sides=14, thick=0.05, smooth=2):
	"""A pot open above, its (radius, height) from the foot up: its outside, its lip, and a good way down inside. It lies unrolled"""
	line = [tuple(point) for point in curve([vec(radius, high) for radius, high in profile], smooth)]
	inside = [(max(radius - thick, 0.02), high) for radius, high in line[::-1][: max(3, len(line) // 2)]]
	bottom = [(0.01, inside[-1][1] - 0.02)]
	return turned([*line, *inside, *bottom], sides, seam=True)


def chimney_pot(wide, tall, base=CREAM, sides=12):
	"""The glazed pot every chimney of theirs ends in, sooty at its lip, and its paint"""
	profile = [(wide * 0.92, 0), (wide * 1.05, tall * 0.25), (wide * 0.80, tall * 0.72), (wide * 1.05, tall)]
	every = TAU * wide * 1.05 / max(5, round(TAU * wide / 0.24))
	paint = Paint('ware', base=base, teeth=((tall * 0.30, tall * 0.55, every),), lines=((tall * 0.27, 0.035), (tall * 0.60, 0.03)), soot_from=tall * 0.72)
	return vessel(profile, sides, wide * 0.16), paint


def chimney(thing, foot, high, wide, leans=(0.0, 0.0), sides=4, seed=0, collars=2, ware_colour=CREAM, brick=PALE_BRICK, footing=True, glowing=True):
	"""A stack of brick that has been built on more than once, held by iron, a glazed pot on it. Gives the place its smoke comes from"""
	r = random.Random(f'chimney{seed}')
	reach = wide / 2 * (math.sqrt(2) if sides == 4 else 1)
	pot_high = min(wide * 1.35, high * 0.28)
	stack = high - pot_high
	steps = max(3, round(stack / 0.7))
	profile = [(reach * 1.18, 0), (reach * 1.15, 0.25), (reach, 0.32)] if footing else [(reach, 0)]
	for k in range(1, steps):
		profile.append((reach * (1 - 0.18 * k / steps) * r.uniform(0.96, 1.05), stack * k / steps))
	profile += [(reach * 0.82, stack - 0.28), (reach * 1.04, stack - 0.2), (reach * 1.06, stack - 0.02), (reach * 0.5, stack)]
	bend = leaning(leans, high)
	turn = 45 if sides == 4 else 0

	def put(shape, paint, **more):
		thing.add(shape.bent(bend).move(*foot), paint, **more)

	put(turned(profile, sides, seam=True).turn(0, 0, turn).rough(0.03, 0.5, seed), brick)
	for k in range(collars):
		up = stack * (k + 0.62) / (collars + 0.35)
		near = reach * (1 - 0.18 * up / stack) * 1.05
		ring = turned([(near, -0.07), (near + 0.05, -0.06), (near + 0.05, 0.06), (near, 0.07)], sides if sides == 4 else 14)
		put(ring.turn(0, 0, turn).move(0, 0, up), KILN_IRON)
	pot, glazed = chimney_pot(wide * 0.42, pot_high, ware_colour)
	put(pot.move(0, 0, stack - 0.03), glazed)
	if glowing:
		put(turned([(wide * 0.33, 0), (0.01, 0.04)], 10).move(0, 0, stack + pot_high * 0.62), Hot('coals', size=wide * 0.14, heat=0.7))
	return tuple(foot[k] + (*leans, 0)[k] for k in range(2)) + (foot[2] + high,)


def horn(path, thick, sides=8, steps=3):
	"""A clay horn along a line, and its paint"""
	line = curve([vec(*point) for point in path], steps)
	long = float(sum(np.linalg.norm(b - a) for a, b in zip(line, line[1:])))
	return tube(line, [thick, thick * 0.92, thick * 0.62, 0.012], sides, caps=(False, False)), Paint('horned', long=round(long, 2))


def mask(wide, tall, frown=0.6, chin=0.62, across=16, down=12, thick=0.09):
	"""A clay face hanging from its brow's top edge at the origin, looking to the front (`clay_face`); its back is flat, `thick` behind that"""
	front, back, lies = [], [], []
	for i in range(down + 1):
		v = i / down
		low = np.clip((v - 0.35) / 0.65, 0, 1)
		for j in range(across + 1):
			x = j / across * 2 - 1
			side = abs(x)
			narrow = 1 - (1 - chin) * low * low * (3 - 2 * low) - 0.10 * (1 - min(v / 0.3, 1)) ** 2
			brow = 0.36 - frown * 0.26 * side + 0.10 * side**3
			stands = 0.20 * (1 - side**2.2)
			stands += 0.085 * math.exp(-(((v - brow) / 0.075) ** 2)) * (0.5 + 0.5 * side) * (side < 0.97)
			stands -= 0.075 * math.exp(-(((side - 0.46) / 0.22) ** 2) - ((v - 0.52) / 0.10) ** 2)
			stands += 0.12 * math.exp(-((x / 0.15) ** 2)) * (0.30 < v < 0.78)
			stands += 0.045 * math.exp(-(((side - 0.52) / 0.2) ** 2) - ((v - 0.76) / 0.12) ** 2)
			front.append((x * wide / 2 * narrow, -stands * wide * 0.8, -v * tall))
			back.append((x * wide / 2 * narrow, thick, -v * tall))
			lies.append((x, v, 0))
	columns, size = across + 1, len(front)
	faces = []
	for i in range(down):
		for j in range(across):
			a = i * columns + j
			faces.append((a, a + columns, a + columns + 1, a + 1))
			faces.append((a + size + 1, a + size + columns + 1, a + size + columns, a + size))
	rim = [j for j in range(across)] + [i * columns + across for i in range(down)]
	rim += [down * columns + j for j in range(across, 0, -1)] + [i * columns for i in range(down, 0, -1)]
	for a, b in zip(rim, rim[1:] + rim[:1]):
		faces.append((a, b, b + size, a + size))
	return Shape(front + back, faces, lies + lies, sharp=75)


def horned_face(thing, at, wide, tall, turn=0.0, tilt=-8.0, horns=1.0, frown=0.62):
	"""A clay face with its horns, hung at `at`"""
	thing.add(mask(wide, tall, frown).turn(tilt, 0, 0).turn(0, 0, turn).move(*at), Hot('clay_face', frown=frown), fine=1.5)
	for side in (-1, 1):
		size = wide * 0.36 * horns
		path = [(0, 0, 0), (0.55 * size, -0.12 * size, 0.12 * size), (size, -0.26 * size, 0.7 * size), (0.94 * size, -0.42 * size, 1.4 * size)]
		shape, paint = horn(path, wide * 0.075)
		thing.add(shape.scale(side, 1, 1).move(side * wide * 0.42, -0.02 * wide, -tall * 0.26).turn(tilt, 0, 0).turn(0, 0, turn).move(*at), paint)


def shard(wide, high, bow=0.3, seed=0, thick=0.07, across=5):
	"""A broken piece of a great pot standing on its rim's side: bent, its top edge in points, and its paint"""
	r = random.Random(f'shard{seed}')
	tops = [high * r.uniform(0.55, 1.0) for _ in range(across + 1)]
	points, lies = [], []
	for layer in (0, 1):
		for row in (0, 1):
			for k in range(across + 1):
				x = (k / across - 0.5) * 2
				up = tops[k] * row
				points.append((x * wide / 2 * (1 - 0.15 * row), bow * wide * x * x * 0.5 + layer * thick, up))
				lies.append((x * wide / 2, up, 0))
	columns = across + 1
	size = columns * 2
	faces = []
	for k in range(across):
		faces.append((k, k + 1, k + columns + 1, k + columns))
		faces.append((size + k + 1, size + k, size + k + columns, size + k + columns + 1))
	rim = list(range(columns)) + list(range(size - 1, columns - 1, -1))
	for a, b in zip(rim, rim[1:] + rim[:1]):
		faces.append((a, b, b + size, a + size))
	every = wide / max(3, round(wide / 0.2))
	paint = Paint('ware', teeth=((high * 0.16, high * 0.34, every),), lines=((high * 0.12, 0.035),))
	return wound(Shape(points, faces, lies, sharp=40)), paint


# ------------------------------------------------------------------ winter


def icicles(r, start, end, count, long=0.5, thick=0.05):
	"""A row of them hanging between two places"""
	start, end = vec(*start), vec(*end)
	made = []
	for k in range(count):
		at = start + (end - start) * ((k + r.uniform(0.2, 0.8)) / count)
		down = long * r.uniform(0.35, 1.0)
		wide = thick * (0.6 + 0.6 * down / long)
		made.append(tube([at + vec(0, 0, 0.03), at - vec(0, 0, down * 0.45), at - vec(0, 0, down)], [wide, wide * 0.55, 0.003], 5, caps=(False, False)))
	return made


def snow_cap(wide, deep, high=0.14, seed=0):
	"""Snow lying on something flat"""
	return heap(wide, deep, high, seed, 0.06, 3, 10)

