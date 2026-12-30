"""
What stands about that is nobody's: the vein of gold, the stones that say whose the land is, and the Meetstone of the story, whole and broken, with
its heart. The Meetstone is four stones, one of each country, that make one ring: salt rock, kiln rock, the wind's sandstone, the moths' dusk stone
"""
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from kit import *
from brinehold import BARNACLE, branching, coral

buildings = {}
building = maker_of(buildings)


# ---------------------------------------------------------------- what they are made of

@stuff
def gold(t, lit=0.5):
	"""Gold as it grows: facets, each its own tone, warm down to its shadows, a glint on some and along the edges"""
	near, edge, which = t.cells(0.15, 3)
	t.lay(mix(rgb('#f7a016'), rgb('#ffdf48'), which[:, None]))
	t.lay('#fff3a8', span(which, 0.70, 0.86) * 0.85)
	t.lay('#c25a0c', span(edge, 0.6, 1) * 0.6)
	t.lay('#a8480c', t.hollow * 0.6)
	t.lay('#e07d10', (1 - t.up()) * 0.22)
	t.raise_((which - 0.5) * 0.03)
	t.worn('#fffbd6', 1.0)
	t.shine('#ffa51e', 0.12 + span(which, 0.55, 0.9) * lit)


@stuff
def rock(t, colour='#86796c', second='#6a6470', dust='#b59a6c', moss='#6d7f3c', veined=0.0):
	"""Rock torn open: layers of it lying aslant, cracks, dust on what is flat. `veined`: how much gold runs through it"""
	slant = t.at[:, 2] + t.at[:, 0] * 0.35 + t.at[:, 1] * 0.2
	layer = np.sin((slant + (t.clouds(0.7, 1, 3, 'at') - 0.5) * 0.5) * 13) * 0.5 + 0.5
	big, small = t.clouds(0.8, 2, 4, 'at'), t.clouds(0.12, 3, 3, 'at')
	t.lay(colour)
	t.lay(second, span(big, 0.45, 0.62) * 0.8)
	t.lay(darker(colour, 0.6), span(layer, 0.7, 0.95) * 0.5)
	t.lay(lighter(colour, 1.3), span(small, 0.55, 0.8) * 0.45)
	t.raise_((small - 0.5) * 0.05 - 0.03 * span(layer, 0.75, 0.95))
	crack = t.veins(0.8, 0.022, 7, 'at', 4)
	t.lay(darker(second, 0.42), crack * 0.7)
	t.raise_(-0.04 * crack)
	if veined:
		vein = t.veins((0.9, 0.9, 0.6), 0.05, 12, 'at', 3) * span(t.clouds(1.1, 13, 2, 'at'), 0.40, 0.55)
		grain = t.clouds(0.05, 14, 2, 'at')
		t.lay(mix(rgb('#e07a10'), rgb('#ffe060'), grain[:, None]), span(vein, 0.25, 0.6) * veined)
		t.raise_(0.03 * span(vein, 0.25, 0.7))
		t.shine('#ffa51e', span(vein, 0.5, 0.9) * 0.4 * veined)
	t.lay(dust, span(t.up(), 0.55, 0.95) * span(big + small * 0.3, 0.5, 0.8) * 0.7)
	t.worn(lighter(colour, 1.75), 0.75)
	t.weathered('#3d352c', 0.6, moss, 0.4, 0.8)


def _sign(which, x, z):
	"""One of the old signs, drawn in a square from -1 to 1: how much of a line is here"""
	def line(far):
		return 1 - span(np.abs(far), 0.10, 0.17)
	inside = (np.abs(x) < 0.8) & (np.abs(z) < 0.8)
	far = np.hypot(x, z)
	wheel = np.maximum(line(far - 0.55), 1 - span(far, 0.14, 0.22))
	arrows = np.maximum(line(np.abs(x) + z - 0.45), line(np.abs(x) + z + 0.15))
	tree = np.maximum(line(x), np.maximum(line(np.abs(x) - z * 0.8 - 0.15) * (z > -0.2), line(z + 0.65) * (np.abs(x) < 0.5)))
	waves = np.maximum(line(z - 0.3 - 0.2 * np.sin(x * 5)), line(z + 0.3 - 0.2 * np.sin(x * 5)))
	eye = np.maximum(line(np.abs(z) - 0.5 * np.cos(x * 1.7)), 1 - span(far, 0.16, 0.24))
	return np.choose(which % 5, [wheel, arrows, tree, waves, eye]) * inside


@stuff
def carved(t, colour='#8f8a80', across=0.3, every=0.52, start=0.7, end=2.7, lit='#ffffff', much=0.0, moss='#6d8a3c'):
	"""A standing stone with a row of old signs cut into its front and its back, from `start` to `end` of its height. `much`: how far they shine"""
	rock(colour, '#77747c', '#a9a08c', moss)(t)
	row = np.floor((t.at[:, 2] - start) / every)
	x, z = t.at[:, 0] / across, ((t.at[:, 2] - start) / every - row - 0.5) * 2.3
	there = (np.abs(t.out[:, 1]) > 0.55) * (t.at[:, 2] > start) * (t.at[:, 2] < end)
	sign = _sign(row.astype(int), x, z) * there
	t.lay('#38332f', sign * 0.85)
	t.raise_(-0.045 * sign)
	if much:
		t.lay(lit, sign)
		t.shine(lit, sign * much)


@stuff
def holder(t, middle=(0, 0), size=0.27):
	"""Glass of the holder's colour: a wheel of eight cut into it, light in its cuts, clouds deep in it, dark to its rim. `middle`: its x and z"""
	x, z = (t.at[:, 0] - middle[0]) / size, (t.at[:, 2] - middle[1]) / size
	far, way = np.hypot(x, z), np.arctan2(z, x)
	t.lay('#8c8c8c')
	t.lay('#b8b8b8', span(t.clouds((0.10, 0.10, 0.24), 1, 3), 0.42, 0.62) * 0.8)
	t.lay('#565656', span(far, 0.62, 0.98) * 0.75)
	spoke = np.abs(np.sin(way * 4)) * far
	cut = np.maximum((1 - span(spoke, 0.06, 0.13)) * (far > 0.30) * (far < 0.66), 1 - span(np.abs(far - 0.72), 0.03, 0.07))
	cut = np.maximum(cut, 1 - span(np.abs(far - 0.24), 0.04, 0.08))
	t.lay('#ffffff', cut * 0.95)
	t.lay('#ffffff', 1 - span(far, 0.05, 0.12))
	t.raise_(-0.03 * cut)
	t.crisp[:] = 0.9


@stuff
def sash(t, wide=0.30, along='x'):
	"""Heavy cloth of the holder's: woven, darker in its folds, a border of white teeth along both its edges. `along`: which way it runs"""
	run, over = (t.x, t.z) if along == 'x' else (t.z, t.x)
	over = (over - (over.min() + over.max()) / 2) / (wide / 2)
	fold = t.clouds((0.05, 0.05, 0.5) if along == 'z' else (0.5, 0.5, 0.05), 5, 2)
	t.lay('#a6a6a6')
	t.lay('#6c6c6c', span(fold, 0.52, 0.30) * 0.7)
	t.lay('#d0d0d0', span(fold, 0.55, 0.78) * 0.6)
	tooth = np.abs((run / 0.075) % 1 - 0.5) * 2
	border = span(np.abs(over) - 0.62 - tooth * 0.16, 0, 0.05) * (np.abs(over) < 0.93)
	t.lay('#ffffff', border)
	t.lay('#505050', 1 - span(np.abs(np.abs(over) - 0.60), 0.02, 0.05))
	t.raise_(0.008 * np.sin(run * 260) * np.sin(over * 60) + 0.03 * (fold - 0.5) + 0.01 * border)
	t.lay('#4a4a4a', t.hollow * 0.7)
	t.crisp[:] = 0.7


BRONZE = metal('#a8803c', dark='#3f6a5c', shine=True)
IRON = metal('#6b6f76', rust=0.5)
PROP = wood('#7a5636', worn=0.8, moss='#6d7f3c')
MOSSY = rock('#948b80', '#7c7684', moss='#6d8a3c')


def struck(forms, start, way):
	"""Where a line from inside some shapes comes out of them last, and which way they face there"""
	last = None
	for form in forms:
		tree = BVHTree.FromPolygons([tuple(point) for point in form.points], form.faces)
		spot, out, _, far = tree.ray_cast(Vector(start) + Vector(way) * 9, -Vector(way))
		if spot is not None and (last is None or far < last[2]):
			last = (spot, out, far)
	return last[0], last[1]


# ---------------------------------------------------------------- the vein, and the stones that mark

@building()
def goldvein(b):
	"""A mine: rock torn open along a seam of gold, a mouth of timber in it, rails and a cart"""
	torn = rock(veined=1.0)
	mouth = box(1.25, 2.4, 1.75, 0).melted(lathe([(0, 0), (0.62, 0), (0.62, 2.4), (0, 2.4)], 14).turned(x=90).moved(0, 1.2, 1.72)).moved(-0.15, -1.05, 0)
	mound = boulder(3.6, 3.0, 3.1, 41, 20, 3).moved(-0.15, 0.40, 0).cut(mouth)
	peak = boulder(1.9, 1.8, 4.2, 17, 16, 2, 0.15).turned(y=9, z=20).moved(-0.80, 0.70, 0)
	shoulder = boulder(1.8, 1.8, 3.1, 23, 16, 2, 0.15).turned(y=-10, z=50).moved(1.10, 0.62, 0)
	b.put(mound, torn, fine=1.1)
	b.put([peak, shoulder], torn)
	lying = [at((-1.62, -0.62, -0.02)), at((1.52, -0.52, -0.02), z=80, size=1.1), at((-1.5, 1.55, -0.05), z=140), at((1.62, 1.55, -0.05), z=30, size=0.9),
		at((-1.75, -1.35, -0.04), z=60, size=0.55)]
	b.many([boulder(1.0, 0.85, 0.95, s, 12, 2) for s in (3, 5)], rock(), lying)
	# gold standing out of the rock, in clumps of a big shard and small ones: which way from its middle, how high up, how big
	shard = lathe([(0.15, -0.15), (0.17, 0.12), (0.13, 0.46), (0, 0.66)], 5, crease=20)
	spread = ((0, 0, 0, 0, 0, 1.25), (0.17, 0.03, -6, 26, 40, 0.85), (-0.16, 0.05, 4, -28, 80, 0.78), (0.02, -0.16, 30, 4, 20, 0.66),
		(-0.04, 0.17, -30, -6, 60, 0.6))
	places = []
	for round_way, up, size in ((-62, 20, 0.9), (-34, 42, 1.1), (-128, 34, 1.0), (-100, 62, 1.0), (-70, 66, 1.15), (-8, 34, 1.0), (178, 40, 1.0), (60, 60, 0.9),
		(150, 72, 1.0)):
		a, u = math.radians(round_way), math.radians(up)
		way = (math.cos(a) * math.cos(u), math.sin(a) * math.cos(u), math.sin(u))
		spot, out = struck((mound, peak, shoulder), (0, 0.4, 0.9), way)
		lean = (out + Vector(way) + Vector((0, 0, 0.7))).to_track_quat('Z', 'Y')
		clump = Matrix.LocRotScale(spot, lean, Vector((size, size, size)))
		places += [clump @ at((dx, dy, 0), x=tx, y=ty, z=turn, size=each) for dx, dy, tx, ty, turn, each in spread]
	b.many([shard, shard.turned(z=30).scaled(1.1, 1.1, 0.85)], gold(shine=True), places)
	# the mouth: a frame of timber, planks over it, a dark way in with a lamp's light
	x, y = -0.15, -1.18
	for side in (-1, 1):
		b.put(box(0.26, 0.28, 1.86, 0.04).turned(y=-4 * side).moved(x + 0.74 * side, y, 0), PROP)
		b.put(box(0.20, 0.24, 1.70, 0.03).turned(y=-4 * side).moved(x + 0.68 * side, y + 0.62, 0), PROP, fine=0.7)
		b.put(box(0.13, 0.14, 0.62, 0.02).turned(y=-48 * side).moved(x + 0.70 * side, y - 0.02, 1.36), PROP)
	b.put(box(2.05, 0.32, 0.28, 0.04).turned(y=2).moved(x, y - 0.02, 1.82), PROP)
	b.put(box(1.75, 0.24, 0.22, 0.03).moved(x, y + 0.62, 1.70), PROP, fine=0.7)
	b.many([plank(1.10, 0.27, 0.06, s, 0.05).turned(z=90) for s in range(3)], PROP,
		[at((x - 0.84 + i * 0.28, y + 0.30, 2.13 + 0.03 * (i % 2)), x=8, z=(i * 37 % 7) - 3) for i in range(7)])
	b.put(ball(0.62, 12, 8).scaled(1, 0.5, 1.45).moved(x, 0.30, 0.8), glass('#241a18', '#c8742a', 0.35), fine=0.5)
	stud = lathe([(0.055, -0.02), (0.045, 0.03), (0, 0.045)], 6)
	b.many(stud, IRON, [at((x + sx, y - 0.19, 1.94 + sz), x=90) for sx in (-0.82, 0.82) for sz in (-0.05, 0.08)])
	# rails, a cart full of it
	for side in (-1, 1):
		b.put(tube([(x + 0.25 * side, -0.4, 0.13), (x + 0.25 * side, -1.4, 0.13), (x + 0.32 + 0.25 * side, -2.05, 0.09)], 0.035, 5, 4), IRON)
	b.many(plank(0.86, 0.15, 0.08, 1), PROP, [at((x + max(0, k - 3) * 0.05, -0.62 - k * 0.24, 0.06), z=-max(0, k - 3) * 4) for k in range(6)], fine=0.8)
	cart = lathe([(0, 0.20), (0.30, 0.20), (0.44, 0.62), (0.47, 0.64), (0.41, 0.64), (0.36, 0.5), (0, 0.5)], 4, crease=30).turned(z=45).scaled(1.15, 1.5,
		1).turned(z=16)
	b.put(cart.moved(0.95, -1.50, 0.02), PROP)
	b.many(tube([(0, -0.04, 0), (0, 0.04, 0)], 0.13, 10, 0), IRON,
		[at((0.95, -1.5, 0.15), z=16) @ at((sx, sy, 0), z=90) for sx in (-0.33, 0.33) for sy in (-0.24, 0.24)])
	b.many(tube([(-0.33, 0, 0), (0.33, 0, 0)], 0.035, 6, 0), IRON, [at((0.95, -1.5, 0.15), z=16) @ at((0, sy, 0)) for sy in (-0.24, 0.24)])
	lump = boulder(0.26, 0.24, 0.24, 9, 9, 1, 0)
	load = [at((0.95 + dx, -1.5 + dy, 0.55 + dz), z=dx * 900) for dx, dy,
		dz in ((0, 0, 0.09), (0.19, 0.14, 0), (-0.20, 0.10, 0), (0.12, -0.20, 0), (-0.14, -0.20, 0.02), (-0.02, 0.27, 0.04), (0.22, -0.04, 0.03))]
	spilt = [at((0.42, -1.78, 0.0), size=0.8), at((1.50, -1.68, 0.0), z=50), at((-0.86, -1.70, 0.0), z=20, size=0.7)]
	b.many([lump, lump.turned(z=70)], gold(shine=True), load + spilt)
	# a lantern on a post
	b.put(tube([(-0.98, -1.52, 0), (-0.97, -1.51, 0.8), (-1.02, -1.50, 1.62)], [0.077, 0.07, 0.063], 7, 3), PROP)
	b.put(tube([(-1.02, -1.50, 1.52), (-0.78, -1.62, 1.60)], 0.03, 5, 0), IRON)
	b.put(lathe([(0, 0), (0.10, 0), (0.12, 0.05), (0.10, 0.22), (0.05, 0.30), (0, 0.31)], 6, crease=30).moved(-0.78, -1.62, 1.26),
		glow('#ffb347', '#fff0b8', 0.8), fine=1.3)
	b.point('light1', (-0.78, -1.62, 1.4))
	b.point('light2', (0.3, -0.7, 2.0))
	b.point('door', (x, -1.6, 0.3))
	b.point('glint1', (0.9, -0.5, 1.7))
	b.point('glint2', (-1.0, -0.3, 2.2))


@building()
def markstone(b):
	"""A standing stone, bent like somebody old, with a ring of the holder's colour let into it and their cloth tied round it; a bowl at its foot"""
	b.put(boulder(1.9, 1.8, 0.55, 5, 14, 2, 0.35), MOSSY, fine=0.7)
	oval = lambda a, s: np.interp(np.abs(np.cos(a)), (0, 1), (0.62, 1.0))
	body = lathe([(0.56, 0.1), (0.54, 0.7), (0.47, 1.5), (0.44, 2.3), (0.34, 2.9), (0.10, 3.12), (0, 3.14)], 12, oval, 3)
	lean = lambda p: p + np.stack([0.05 * p[:, 2] ** 2 - 0.10 * p[:, 2], 0 * p[:, 0], 0 * p[:, 0]], -1)
	b.put(body.bent(lean).finer().roughened(0.06, 0.5, 4, 3).creased(32), carved('#8f8a80', 0.27, 0.46, 0.42, 1.34, '#ffe2a0', 0.12), fine=1.3)
	# the ring in its head, on both sides: brass outside, the holder's glass in it
	x, y, z = 0.10, 0.24, 2.42
	for side in (-1, 1):
		b.put(ring(0.30, 0.055, 18, 6, flat=1.3).moved(x, (y + 0.03) * side, z), BRONZE)
		b.put(ball(0.29, 16, 10).scaled(1, 0.42, 1).moved(x, y * side, z), holder((x, z), shine=True), team=True, fine=1.8)
	# their cloth: wound round it, a knot, its ends hanging
	oval = lambda a, s: np.interp(np.abs(np.cos(a)), (0, 1), (0.68, 1.0))
	# (two turns of it, one lying over the other, each bulging between its edges)
	for low, big, lean, spin in ((1.38, 1.0, 4, 0), (1.56, 0.97, -6, 0)):
		band = lathe([(0.52, 0), (0.565, 0.03), (0.545, 0.08), (0.585, 0.14), (0.555, 0.20), (0.575, 0.26), (0.52, 0.30)], 28, oval, 2)
		b.put(band.scaled(big, big, 1).turned(y=lean).moved(0, 0, low), sash(0.30), team=True, fine=1.3)
	for side, long in ((-1, 0.95), (1, 0.75)):
		tx = 0.13 * side - 0.44
		tail = b.hanging('tail%d' % (side + 2), (tx, -0.27, 1.56), (tx, -0.32, 1.56 - long), 3)
		b.put(cloth(0.34, long, 9, 10, 4, 0.045, 'swallow', 0.03).turned(z=-38 - 8 * side).moved(tx, -0.26, 1.58), sash(0.34, 'z'), on=tail, team=True,
			fine=1.3)
	b.put(ball(0.10, 8, 6).scaled(1.3, 0.8, 1).turned(z=-40).moved(-0.43, -0.29, 1.60), sash(0.5), team=True)
	# round its foot: small stones in a ring, a bowl with a light in it
	b.many([stone(0.26, 0.20, 0.34, s, 0.05, 0.16) for s in range(3)], MOSSY, round_(11, 0.88, 0.02, 12, jitter=0.4, seed=4, tilt=6))
	b.put(lathe([(0, 0.22), (0.10, 0.22), (0.22, 0.32), (0.27, 0.42), (0.23, 0.42), (0.17, 0.35), (0, 0.33)], 12, crease=50).moved(0.38, -0.66, 0), BRONZE)
	b.put(ball(0.15, 9, 6).scaled(1, 1, 0.6).moved(0.38, -0.66, 0.38), glow('#ffd27a', '#ffffff', 0.7))
	b.point('light1', (0.38, -0.66, 0.6))
	b.point('light2', (x, -y - 0.2, z))
	b.clip('Idle_A', 3, lambda t: b.waving(t, 10))


# ---------------------------------------------------------------- the Meetstone's heart

# whose quarter: the colour of its stone, a second in it, what grows on it, the light in its signs
QUARTERS = (
	('#6f8792', '#8a7f90', '#4f9a8a', '#5ff0e6'),
	('#5a4e50', '#3c3438', '#8a5a3a', '#ff8a36'),
	('#b3976a', '#8f7a60', '#8a9a44', '#ffe07a'),
	('#6d6086', '#4c4668', '#93b06a', '#c49bff')
)


@stuff
def heart_light(t, much=1.0):
	"""The heart: four lights in one stone, one of each country, white on its edges. `much`: how alive it is"""
	middle = t.at.mean(0)
	way = np.arctan2(t.at[:, 1] - middle[1], t.at[:, 0] - middle[0]) / (2 * math.pi) * 4 + 4.25 + (t.clouds(0.2, 2, 2) - 0.5) * 0.8
	lights = np.array([rgb(light_) for _, _, _, light_ in QUARTERS])
	low = np.floor(way).astype(int)
	colour = mix(lights[low % 4], lights[(low + 1) % 4], ease(np.clip((way - low - 0.3) / 0.4, 0, 1))[:, None])
	near, edge, which = t.cells(0.09, 1)
	t.lay(mix(darker(colour, 0.45), colour, much))
	t.lay(lighter(colour, 1.5), np.clip(span(which, 0.5, 0.95) * 0.7 * much + t.edge * 0.7, 0, 1))
	t.lay(darker(colour, 0.6), span(1 - which, 0.6, 0.9) * 0.5)
	t.glow = (t.colour * (0.55 + 0.45 * which[:, None]) * much * 0.8).astype('f4')
	# (its own colour darker than its light: by day the two are seen together, and it would go white)
	t.lay(darker(colour, 0.62), 0.6)
	t.crisp[:] = 0.8


def crystal(size, high):
	"""A six-sided stone with a point at each end, from the ground up"""
	return lathe([(0, 0), (size * 0.62, high * 0.24), (size, high * 0.50), (size * 0.7, high * 0.78), (0, high)], 6, crease=15)


# the small points round the big one: which way, how far they lean
SPURS = ((20, 24), (110, 32), (200, 22), (290, 34))


def heart(b, place, size, on='root'):
	"""The heart whole: a stone of many points, held together by three bands of bronze. `size`: half of its height, near enough"""
	x, y, z = place
	b.put(crystal(size * 0.56, size * 1.9).moved(x, y, z - size * 0.95), heart_light(), on=on, fine=2.5)
	b.many(crystal(size * 0.27, size), heart_light(), [at(place) @ at(z=a) @ at((size * 0.26, 0, -size * 0.52), y=lean) for a, lean in SPURS], on=on, fine=2)
	b.put([ring(size * 0.60, size * 0.055, 24, 8).turned(x=72, z=a).to(place) for a in (0, 60, 120)], BRONZE, on=on, fine=1.5)


@building(size=512)
def heartstone(b):
	"""The heart by itself, to be carried in two hands: half a metre, its middle at the origin"""
	b.joint('heart', (0, 0, 0))
	heart(b, (0, 0, 0), 0.265, 'heart')
	b.point('light1', (0, 0, 0))
	b.clip('Idle_A', 3, lambda t: {'heart': dict(grow=1 + 0.04 * wave(t, 2))}, 30)


@building(size=512)
def heartstone_cracked(b):
	"""The same heart after it: split from its point down, the halves a finger apart and white light between them, a band gone and one bent, dim outside"""
	size = 0.265
	whole = crystal(size * 0.56, size * 1.9).moved(z=-size * 0.95).finer(2)
	jagged = lambda p: p + np.stack([0.030 * np.sin(p[:, 2] * 31) + 0.014 * np.sin(p[:, 2] * 74 + p[:, 1] * 20), 0 * p[:, 0], 0 * p[:, 0]], -1)
	half = box(1, 1, 1, 0).finer(4).moved(0.5, 0, -0.5).bent(jagged).turned(y=11)
	dim = heart_light(0.42)
	b.joint('left', (0, 0, -size * 0.8))
	b.joint('right', (0, 0, -size * 0.8))
	b.put(whole.cut(half).creased(15).turned(y=-5).moved(x=-0.018), dim, on='left', fine=2.5)
	b.put(whole.within(half).creased(15).turned(y=6).moved(x=0.020), dim, on='right', fine=2.5)
	b.put(crystal(size * 0.36, size * 1.42).moved(z=-size * 0.66).turned(y=5), glow('#ffd58a', '#ffffff', 1.0, 0.08), fine=1.5)
	for on, spurs in (('right', SPURS[:1]), ('left', SPURS[2:3])):
		b.many(crystal(size * 0.27, size), dim, [at(z=a) @ at((size * 0.26, 0, -size * 0.52), y=lean) for a, lean in spurs], on=on, fine=2)
	# (one spur broken off short, one band whole and slipped, one torn open)
	b.put(crystal(size * 0.27, size).cut(box(1, 1, 1, 0).turned(y=20).moved(z=size * 0.42)).moved(size * 0.26, 0, -size * 0.52).turned(y=32).turned(z=110), dim,
		on='left', fine=2)
	b.put(ring(size * 0.62, size * 0.055, 24, 8).turned(x=64, z=8).moved(z=-0.02), BRONZE, on='left', fine=1.5)
	torn = [(math.cos(a) * size * (0.60 + 0.05 * a), math.sin(a) * size * (0.60 + 0.03 * a), 0.05 * math.sin(a * 1.4)) for a in np.linspace(0.3, 4.6, 12)]
	b.put(tube(torn, [size * 0.055] * 5 + [size * 0.02], 8, 2).turned(x=66, z=66), BRONZE, on='right', fine=1.5)
	b.point('light1', (0, 0, 0))
	b.point('crack1', (0, -0.05, 0.12))

	def idle(t):
		beat = max(0, wave(t, 2)) ** 4
		return {'left': dict(turn=(0, -1.6 * beat, 0)), 'right': dict(turn=(0, 1.6 * beat, 0))}
	b.clip('Idle_A', 3, idle, 48)


@building()
def firststone(b):
	"""The first stone, under the mountain (`heartstone` of the rules): a stump of black rock that all the others were cut from, the heart over it"""
	dark = rock('#54484c', '#3a3238', '#7a665a', '#6a3a2a')
	b.put(boulder(3.0, 2.8, 0.8, 9, 16, 2, 0.35), dark, fine=0.7)
	lobed = lambda a, s: 1 + 0.10 * np.sin(a * 3 + 1) + 0.05 * np.sin(a * 7)
	stump = lathe([(1.05, 0.2), (0.92, 0.7), (0.86, 1.15), (0.72, 1.34), (0.60, 1.32), (0.50, 1.14), (0, 1.08)], 14, lobed).finer().roughened(0.07, 0.4, 6,
		3).creased(30)
	b.put(stump, carved('#5d5054', 0.42, 0.5, 0.45, 1.0, '#ff9a4a', 0.7, '#6a3a2a'))
	b.put(lathe([(0.60, 1.17), (0.4, 1.20), (0, 1.22)], 16, crease=80).roughened(0.04, 0.2, 2), glow('#ff6a2a', '#ffe08a', 0.8, 0.16))
	for a in (30, 150, 270):
		c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
		b.put(tube([(c * 0.92, s * 0.92, 0.9), (c * 0.86, s * 0.86, 1.45), (c * 0.52, s * 0.52, 1.78)], [0.10, 0.08, 0.015], 8, 5), BRONZE)
	spike = lathe([(0.34, -0.2), (0.32, 0.5), (0.22, 1.2), (0, 1.85)], 6, lambda a, s: 1 + 0.08 * np.sin(a * 2), 0, crease=20)
	standing = ((20, 14, 1.0), (75, 16, 1.25), (130, 12, 1.05), (180, 16, 0.9), (228, 20, 0.62), (318, 20, 0.66))
	places = [at((math.cos(math.radians(a)) * 1.22, math.sin(math.radians(a)) * 1.22, 0.1), z=a) @ at(y=-lean, size=size) for a, lean, size in standing]
	b.many([spike, spike.turned(z=40).scaled(0.9, 0.9, 1.2)], dark, places)
	small = ((0.1, 1), (0.9, 0.7), (2.0, 1.1), (3.4, 0.8), (4.4, 0.6), (5.3, 0.9))
	b.many(crystal(0.12, 0.6), glow('#ff8a36', '#fff0b0', 0.7, 0.1),
		[at((math.cos(a) * 0.98, math.sin(a) * 0.98, 0.35), z=math.degrees(a)) @ at(y=26, size=size) for a, size in small])
	b.joint('heart', (0, 0, 2.15))
	heart(b, (0, 0, 2.15), 0.40, 'heart')
	b.point('light1', (0, -0.2, 2.1))
	b.point('heart1', (0, 0, 2.15), on='heart')
	b.clip('Idle_A', 3, lambda t: {'heart': dict(turn=(0, 0, 360 * t), move=(0, 0, 0.09 * wave(t)))}, 40)


# ---------------------------------------------------------------- the Meetstone

# the ring's middle line: half how wide, half how high, and how high its middle is
WIDE, HIGH, MIDDLE = 1.55, 2.80, 3.92
# the heart in it, against the heart as it is carried
HEART = 0.74
CARRIED = 0.265 / HEART


@stuff
def quarter(t, which=0, lit=0.75, dying=0.0):
	"""One country's quarter of the ring: its rock, its signs in a band along both faces, a light in them. `dying`: in one of three only, this much"""
	colour, second, growth, light_ = QUARTERS[which]
	rock(colour, second, lighter(colour, 1.2), growth)(t)
	x, z = t.own[:, 0] / WIDE, (t.own[:, 2] - MIDDLE) / HIGH
	across = (np.hypot(x, z) - 1) * 1.8
	along = np.arctan2(z, x) * 10 / math.pi
	step = np.floor(along)
	face = np.abs(t.own[:, 1]) > 0.325
	sign = _sign((step * 7 + which).astype(int) % 5, (along - step - 0.5) * 2.3, across / 0.23) * face
	rims = (1 - span(np.abs(np.abs(across) - 0.31), 0.012, 0.03)) * face
	t.lay('#2b2730', np.maximum(sign, rims) * 0.85)
	t.raise_(-0.05 * sign - 0.03 * rims)
	if dying:
		lit = np.where((step + which) % 3 == 0, dying * (0.55 + 0.45 * t.clouds(0.10, 31, 2)), lit)
	t.lay(light_, sign * np.minimum(np.asarray(lit) * 1.3, 1))
	t.shine(light_, sign * lit)
	# where it is broken through: fresh stone, paler than its weathered outside, with a last light in its veins
	angle = np.degrees(np.arctan2(z, x)) % 360
	fresh = np.max([span(6 - np.abs(angle - each), 0, 2) for each in BREAKS], 0) * (np.abs(across) < 0.40) * (np.abs(t.own[:, 1]) < 0.31)
	t.lay(mix(lighter(colour, 1.25), lighter(second, 1.7), t.clouds(0.16, 21, 3)[:, None]), fresh * 0.85)
	vein = t.veins(0.35, 0.05, 23) * fresh
	t.lay(light_, vein)
	t.shine(light_, vein * 0.7)


def ring_part(start, end, wide=0.52, deep=0.74, seed=0, rough=0.055):
	"""
	A piece of the great ring, between two angles (degrees, 0 at its right, 90 at its top): squared, uneven, torn where it ends (two that meet are torn
	alike). Its `own` is where it was in the ring, so its signs stay on it wherever it falls
	"""
	steps = max(3, round((end - start) / 5))
	angles = np.radians(np.linspace(start, end, steps + 1))
	path = np.stack([np.cos(angles) * WIDE, 0 * angles, np.sin(angles) * HIGH + MIDDLE], -1)
	square = lambda a, s: 1.0 / np.maximum(np.abs(np.cos(a)), np.abs(np.sin(a))) ** 0.78
	form = tube(path, wide, 16, 0, flat=deep, form=square, crease=34)
	if rough:
		form = form.roughened(rough, 0.45, seed, 3).bent(torn)
	return Shape(form.points, form.faces, form.points, form.flat, form.crease)


# (degrees of the ring where it breaks)
BREAKS = (32, 60, 118, 332)


def torn(points):
	"""Points of the ring moved along it where it breaks, a jagged line in place of a cut"""
	angle = np.degrees(np.arctan2((points[:, 2] - MIDDLE) / HIGH, points[:, 0] / WIDE)) % 360
	near = np.max([np.exp(-((angle - at_) / 2.5) ** 2) for at_ in BREAKS], 0)
	along = np.stack([-np.sin(np.radians(angle)) * WIDE, 0 * angle, np.cos(np.radians(angle)) * HIGH], -1)
	along /= np.linalg.norm(along, axis=1)[:, None]
	return points + along * ((noise(points, 0.32, 77, 2) - 0.5) * 0.95 * near)[:, None]


def on_ring(angle, out=0.0, y=0.0):
	a = math.radians(angle)
	return np.array((math.cos(a) * (WIDE + out), y, MIDDLE + math.sin(a) * (HIGH + out)))


class Fall:
	"""A piece that is struck out of the ring: what it is, when it lets go (seconds), where it comes to lie and how it is turned there"""
	def __init__(self, name, form, made_of, after, place, turn, hop=0.0, grown=()):
		self.name, self.stuff, self.after, self.hop, self.grown = name, made_of, after, hop, list(grown)
		self.middle = (form.low + form.high) / 2
		self.form = form
		self.place, self.turn = np.array(place, 'f8'), np.array(turn, 'f8')

	def pose(self, seconds):
		"""Trembles till it lets go; then thrown out as it falls, a small jump as it lands"""
		way = self.place - self.middle
		since = seconds - self.after
		if since <= 0:
			shaken = 0.012 * min(seconds / max(self.after, 0.01), 1)
			return dict(move=tuple(shaken * math.sin(seconds * 61 + k * 2 + self.after * 40) for k in range(3)), turn=(0, 0, 0))
		time = math.sqrt(2 * max(-way[2] + self.hop, 0.3) / 9.8) + math.sqrt(2 * self.hop / 9.8)
		share = min(since / time, 1)
		up = math.sqrt(2 * 9.8 * self.hop) * since - 4.9 * since ** 2 if share < 1 else way[2]
		after = since - time
		if 0 < after < 0.32:
			up += 0.16 * math.sin(after / 0.32 * math.pi)
		slid = 0.90 * share + 0.10 * min(max(after, 0) / 0.32, 1)
		return dict(move=(way[0] * slid, way[1] * slid, max(up, way[2])), turn=tuple(self.turn * slid))

	def lying(self):
		"""It, and what grew on it, where it fell"""
		return [(form.moved(*-self.middle).turned(*self.turn).to(self.place), stuff_) for form, stuff_ in [(self.form, self.stuff), *self.grown]]


def struck_out(lit, dying=0.0):
	"""Everything that falls: the wind's quarter in three, the top of the moths', the end of the kiln's, the bronze between them, two fingers, splinters"""
	falls = [
		Fall('stone1', ring_part(2, 32, seed=6), quarter(2, lit, dying), 0.42, (2.05, -1.55, 0.40), (82, 6, 34), 0.10, tufts((8, 20))),
		Fall('stone2', ring_part(32, 60, seed=6), quarter(2, lit, dying), 0.30, (0.55, -2.35, 0.40), (96, -4, 150), 0.35, tufts((40, 54))),
		Fall('stone3', ring_part(60, 88, seed=6), quarter(2, lit, dying), 0.36, (-1.05, -2.05, 0.42), (84, 5, 250), 0.55, tufts((66, 78))),
		Fall('stone4', ring_part(92, 118, seed=9), quarter(3, lit, dying), 0.62, (-2.25, 0.85, 0.42), (74, 10, 60), 0.12, caps((102, 111))),
		Fall('stone5', ring_part(332, 358, seed=3), quarter(1, lit, dying), 0.55, (2.35, 0.75, 0.40), (80, -8, 300), 0.10),
		Fall('band1', ring_part(-6, 6, 0.575, 0.78, 1, 0.0), BRONZE, 0.40, (2.55, -0.55, 0.34), (68, 0, 80), 0.25),
		Fall('band2', ring_part(84, 96, 0.575, 0.78, 1, 0.0), BRONZE, 0.32, (-0.15, -1.52, 0.52), (62, 16, 20), 0.75),
		Fall('finger1', finger(45), BRONZE, 0.30, (1.18, -1.42, 0.50), (70, 0, 200), 0.6),
		Fall('finger4', finger(315), BRONZE, 0.50, (1.40, 0.95, 0.52), (90, 20, 100), 0.2)
	]
	random = np.random.RandomState(5)
	splinter = [boulder(0.34, 0.28, 0.26, s, 9, 1, 0) for s in (3, 4, 6)]
	for i in range(12):
		angle = random.uniform(8, 108)
		start = on_ring(angle, random.uniform(-0.2, 0.2), random.uniform(-0.15, 0.15))
		a = random.uniform(-2.9, 0.5)
		far = random.uniform(1.9, 3.3)
		size = random.uniform(0.6, 1.15)
		form = splinter[i % 3].scaled(size)
		form = form.moved(*(start - (form.low + form.high) / 2))
		end = (math.cos(a) * far, math.sin(a) * far, 0.08 * size)
		falls.append(Fall('chip%d' % (i + 1), form, quarter(3 if angle > 90 else 2, lit), 0.30, end, random.uniform(-300, 300, 3), random.uniform(0.3, 1.3)))
	return falls


def on_top(angle, y=0.0):
	"""Where the outside of the ring is at an angle, and which way is out of it there"""
	a = math.radians(angle)
	way = Vector((math.cos(a) / WIDE, 0, math.sin(a) / HIGH)).normalized()
	return Vector(on_ring(angle, 0, y)) + way * 0.47, way


def tufts(angles):
	"""What grows on the wind's quarter: long grass in tufts, bent one way, some of it in ear"""
	blades = []
	random = np.random.RandomState(int(angles[0]))
	for angle in angles:
		for i in range(9):
			foot, way = on_top(angle + random.uniform(-4, 4), random.uniform(-0.26, 0.26))
			tall = random.uniform(0.24, 0.46)
			tip = foot + (way * 0.5 + Vector((0.5, random.uniform(-0.4, 0.1), 0.75))) * tall
			middle = foot + way * tall * 0.55 + Vector((0, 0, tall * 0.2))
			blades.append(tube([tuple(foot - way * 0.08), tuple(middle), tuple(tip)], [0.022, 0.030, 0.004], 4, 3, flat=0.4))
	return [(together(blades), thatch('#b4a848'))]


def caps(angles):
	"""What grows on the moths' quarter: pale mushrooms that shine a little, in a row"""
	stems, heads = [], []
	random = np.random.RandomState(int(angles[0]))
	for angle in angles:
		for i in range(4):
			foot, way = on_top(angle + random.uniform(-5, 5), random.uniform(-0.28, 0.28))
			size = random.uniform(0.6, 1.25)
			up = tuple((way + Vector((0, 0, 0.6))).normalized())
			stems.append(tube([(0, 0, -0.08), (0, 0, 0.16)], [0.035, 0.022], 6, 0).scaled(size).aimed(up).moved(*foot))
			heads.append(lathe([(0.03, 0.13), (0.12, 0.12), (0.115, 0.17), (0.06, 0.225), (0, 0.24)], 9, crease=60).scaled(size).aimed(up).moved(*foot))
	return [(together(stems), bone('#d8cfe0')), (together(heads), glow('#a98be0', '#efe2ff', 0.35, 0.05))]


def finger(angle):
	"""Of bronze, from the ring towards the heart"""
	inner = lambda share: on_ring(angle, 0) * (share, 1, share) + (0, 0, MIDDLE * (1 - share))
	return tube([inner(0.82), inner(0.62), inner(0.44)], [0.12, 0.08, 0.015], 8, 5)


def clamp(b, angle):
	"""A band of bronze where two quarters meet, bolted"""
	b.put(ring_part(angle - 6, angle + 6, 0.575, 0.78, 1, 0.0), BRONZE)
	bolt = lathe([(0.09, -0.02), (0.075, 0.05), (0, 0.07)], 8)
	b.many(bolt, BRONZE, [at(tuple(on_ring(angle, out, side * 0.455)), x=90 * side) for out in (-0.24, 0.24) for side in (-1, 1)])


def seat(b):
	"""The round of steps it stands on, and a bowl for each of the four lands"""
	b.put(lathe([(1.90, -0.2), (1.88, 0.10), (1.66, 0.16), (0, 0.18)], 28, crease=30).roughened(0.05, 0.5, 3), rock('#857d74', moss='#6d8a3c'), fine=0.6)
	for row, (radius, many, z) in enumerate(((1.54, 15, 0.08), (1.14, 11, 0.36))):
		wide = radius * 2 * math.pi / many
		b.many([stone(wide, 0.46, 0.34, s + row * 3, 0.06, 0.08) for s in range(3)], MOSSY, round_(many, radius - 0.18, z, 8, jitter=0.08, seed=row))
	b.put(lathe([(1.0, 0.3), (1.0, 0.64), (0, 0.66)], 18, crease=30), rock('#857d74', moss='#6d8a3c'), fine=0.7)
	b.put(stone(1.35, 1.02, 0.66, 5, 0.08, 0.08).moved(0, 0, 0.60), MOSSY)
	for k, (colour, second, _, _) in enumerate(QUARTERS):
		a = math.radians((225, 315, 45, 135)[k])
		x, y = math.cos(a) * 1.62, math.sin(a) * 1.62
		bowl = lathe([(0.20, 0.0), (0.15, 0.14), (0.13, 0.44), (0.22, 0.54), (0.25, 0.62), (0.19, 0.62), (0, 0.56)], 10, crease=45)
		b.put(bowl.moved(x, y, 0.06), rock(colour, second))
		b.point('bowl%d' % (k + 1), (x, y, 0.75))


def standing(b, lit):
	"""What stays up when it breaks: the sea's quarter, and most of the kiln's and the moths'"""
	seat(b)
	b.put(ring_part(182, 268, seed=1), quarter(0, lit), fine=1.1)
	b.put(ring_part(272, 332, seed=3), quarter(1, lit), fine=1.1)
	b.put(ring_part(118, 178, seed=9), quarter(3, lit), fine=1.1)
	# what grows on each: the sea's corals and barnacles, the kiln's embers, the moths' mushrooms
	for angle, seed in ((196, 1), (212, 5), (232, 3), (250, 8)):
		foot, way = on_top(angle, 0.12 * (-1) ** seed)
		b.put(branching(foot - way * 0.05, way + Vector((0, 0, 0.5)), 0.17, 0.036, 2, seed, sides=5), coral('#d9553f', long=0.25))
	random = np.random.RandomState(2)
	shells = []
	for i in range(16):
		foot, way = on_top(random.uniform(188, 262), random.uniform(-0.3, 0.3))
		shells.append(Matrix.LocRotScale(foot - way * 0.02, way.to_track_quat('Z', 'Y'), Vector((1, 1, 1)) * random.uniform(0.6, 1.2)))
	b.many(BARNACLE, bone('#d8d0be'), shells, fine=0.8)
	embers = []
	for i in range(12):
		foot, way = on_top(random.choice((284, 300, 318)) + random.uniform(-4, 4), random.uniform(-0.28, 0.28))
		aim = (way + Vector((0, random.uniform(-0.5, 0.5), 0.5))).to_track_quat('Z', 'Y')
		embers.append(Matrix.LocRotScale(foot - way * 0.10, aim, Vector((1, 1, 1)) * random.uniform(0.6, 1.3)))
	b.many(crystal(0.055, 0.34), glow('#ff8a36', '#fff0b0', 0.2 + lit * 0.6, 0.08), embers)
	for form, stuff_ in caps((130, 146, 162)):
		b.put(form, stuff_)
	clamp(b, 180)
	clamp(b, 270)
	b.put([finger(135), finger(225)], BRONZE)
	for name, angle in (('wound1', 118), ('wound2', 332)):
		b.point(name, tuple(on_ring(angle)))


# seconds of the breaking, and where the heart hangs at its end: in front of the ring, as high as somebody's hands reach
BREAKING = 3.0
OUT = (0.0, -1.75, 2.05)


@building(size=2048)
def meetstone(b):
	"""
	Whole: four quarters clamped into one ring that stands on its point, the heart hanging in it by nothing. `Break` (3 s, once) breaks it: a tremble,
	at .3 s it bursts at its top, the pieces lie by 1.7 s just as they do in `meetstone_broken`, and the heart comes out to where it can be taken,
	as big as `heartstone` is
	"""
	standing(b, 0.75)
	falls = struck_out(0.75)
	for fall in falls:
		b.joint(fall.name, tuple(fall.middle))
		b.put(fall.form, fall.stuff, on=fall.name, fine=0.8 if fall.name.startswith('chip') else 1.1)
		for form, stuff_ in fall.grown:
			b.put(form, stuff_, on=fall.name)
	b.joint('heart', (0, 0, MIDDLE))
	heart(b, (0, 0, MIDDLE), HEART, 'heart')
	b.point('light1', (0, -0.3, MIDDLE), on='heart')
	b.point('heart1', (0, 0, MIDDLE), on='heart')
	b.point('strike', tuple(on_ring(62, 0, -0.4)))
	b.point('top', (0, 0, MIDDLE + HIGH + 0.5))
	b.clip('Idle_A', 3, lambda t: {'heart': dict(turn=(0, 0, 360 * t), move=(0, 0, 0.08 * wave(t)), grow=1 + 0.05 * wave(t, 2))}, 40)

	def breaking(t):
		seconds = t * BREAKING
		poses = {fall.name: fall.pose(seconds) for fall in falls}
		out = float(ease(np.clip((seconds - 0.75) / 1.9, 0, 1)))
		flare = math.exp(-((seconds - 0.34) / 0.12) ** 2)
		way = np.array(OUT) - (0, 0, MIDDLE)
		poses['heart'] = dict(turn=(0, 0, 360 * out), move=tuple(way * (out ** 1.3, out ** 1.3, out)), grow=(1 + 0.45 * flare) * (1 + (CARRIED - 1) * out))
		return poses
	b.clip('Break', BREAKING, breaking, 90)


@building(size=2048)
def meetstone_broken(b):
	"""Broken: the pieces lying where they fell, its signs dark but for the last of their light, nothing in its middle"""
	standing(b, 0.2)
	for fall in struck_out(0.0, 0.6):
		for form, stuff_ in fall.lying():
			b.put(form, stuff_, fine=0.8 if fall.name.startswith('chip') else 1.0)
	b.point('light1', (0, -0.3, MIDDLE - 1.2))
	b.point('heart1', OUT)
	b.point('smoke1', (0, 0, 1.2))
