"""
What four hundred years of war make of things: the paints of the other themes gone grey, wet at the foot, streaked, burnt and mended (`Grim`),
and the parts the land at war is put together from: hewn timber that is not straight, roofs in courses with holes in them, broken walls,
the dead, crows.
"""
import math
import random

import numpy as np

import dead_greens
import kit
from kit import Thing
from paints import KINDS, Paint, brick, hide, iron, masonry, plaster, shingles, stone, thatch, wood
from plants import spray, tuft
from shapes import TAU, Shape, ball, beam, cloth, curve, hewn, hoop, joined, melded, rock, tube, turned, unit, vec


class Bleak(Thing):
	"""
	A thing whose grass and twigs are cut from the dead land's own picture. Its cloth and weeds move in the wind where `sway` says so. Its picture is
	packed tighter than the others' (a whole kingdom of these is loaded at once)
	"""

	greens = dead_greens.PICTURE

	def finish(self):
		if self.picture and self.picture > 512 and self.name.endswith(('_burning', '_broken', '_ruin')):
			# (black all over, with fire or dust on it: half the picture is enough for the later steps of a thing)
			self.picture //= 2
		others, packed = kit.GREENS, kit._webp
		kit.GREENS = self.greens
		kit._webp = lambda name, colour, clear=None, quality=86: packed(name, colour, clear, min(quality, 74))
		try:
			return super().finish()
		finally:
			kit.GREENS, kit._webp = others, packed


# ------------------------------------------------------------------ paints


def _grim(make):
	"""
	A paint of `paints.py` after the war. `drain`: how much of its colour is gone; `foot`: how many metres up mud and wet reach; `streak`: rain run
	down it; `mould`: dull moss on what lies up; `blood`: old blood, run down from above; `char`: burnt, from `char_from` metres up (less below it);
	`ember`: how much still glows in its cracks
	"""

	def grim(p, drain=0.35, foot=0.5, streak=0.5, mould=0.3, blood=0.0, char=0.0, char_from=0.0, ember=0.0, **numbers):
		face, height = make(p, **numbers)[:2]
		grey = p.dot(face, (0.30, 0.59, 0.11))
		face = p.mix(face, p.join(grey * 0.97, grey * 0.99, grey * 1.04), drain)
		high = p.split(p.place)[2]
		up = p.split(p.out)[2]
		broad, fine = p.clouds(p.place, 0.9, detail=4), p.clouds(p.place, 0.06)
		if streak:
			run = p.clouds(p.place, 0.09, (1, 1, 11), 3)
			face = face * p.mix(1.0, 0.56, p.span(run + (broad - 0.5) * 0.5, 0.54, 0.76) * streak * p.span(p.size(up), 0.8, 0.4))
		if mould:
			where = p.span(up * 0.45 + broad * 0.8 + fine * 0.2, 1.16 - 0.45 * mould, 1.3 - 0.45 * mould)
			face = p.mix(face, p.ramp(fine, (0.25, '#33382a'), (0.52, '#5a5d3e'), (0.8, '#86845a')), where * 0.9)
			height = height + where * (0.008 + fine * 0.02)
		if blood:
			run = p.clouds(p.place, 0.07, (1, 1, 7), 3)
			where = p.span(run * 0.6 + p.clouds(p.place, 0.4) * 0.55, 0.78 - 0.32 * blood, 0.86 - 0.32 * blood)
			face = p.mix(face, p.mix('#3a1715', '#6b2320', fine), where * 0.82)
		if foot:
			rise = high + (broad - 0.5) * foot * 1.3 + (fine - 0.5) * 0.18
			face = p.mix(face, face * (0.52, 0.47, 0.43), p.span(rise, foot * 1.1, foot * 0.3))
			mud = p.span(rise + fine * 0.25, foot * 0.62, foot * 0.2)
			face = p.mix(face, p.mix('#3d3128', '#6a5642', fine), mud * 0.8)
			height = height + mud * fine * 0.02
		if not char:
			return face, height
		# (burnt from above: black scales with pale ash on their edges, and between them what still glows)
		where = p.span(p.clouds(p.place, 0.7, detail=4) * 1.1 + p.clouds(p.lies, 0.1, (5, 1, 1)) * 0.25 + (high - char_from) * 0.22, 1.1 - 0.75 * char, 1.28 - 0.75 * char)
		scale = p.cells(p.bent(p.lies, 0.2, 0.05), 0.12, (2.0, 1, 1), 'DISTANCE_TO_EDGE')
		black = p.mix(p.mix('#1f1a1d', '#3d3536', fine), '#77706c', p.span(scale, 0.16, 0.3) * p.span(fine, 0.5, 0.75) * 0.5)
		face = p.mix(face, p.mix(face * (0.42, 0.32, 0.27), black, p.span(where, 0.3, 0.8)), where)
		height = height * p.mix(1.0, 0.5, where) + p.span(scale, 0.0, 0.14) * where * 0.016
		if not ember:
			return face, height
		hot = p.span(p.clouds(p.place, 0.55, detail=3), 0.72 - 0.34 * ember, 0.86 - 0.34 * ember) * where
		glow = p.span(scale, 0.13, 0.02) * hot
		face = p.mix(face, p.ramp(glow, (0.1, '#a02a0c'), (0.55, '#f0641a'), (0.95, '#ffc860')), p.span(glow, 0.08, 0.3))
		return face, height, None, glow

	return grim


def rags(p, base='#6d665a', dark='#3a3533', pale='#968d7b', patch=None):
	"""Coarse cloth worn on a body or tied round a thing: folds along y, stains, a patch sewn on"""
	broad, fine = p.clouds(p.lies, 0.22, detail=4), p.clouds(p.lies, 0.02)
	fold = p.clouds(p.lies, 0.055, (1, 7, 7), 2)
	face = p.ramp(broad * 0.45 + fold * 0.5 + fine * 0.12, (0.3, dark), (0.52, base), (0.74, pale))
	if patch:
		seam, number = p.cells(p.bent(p.lies, 0.3, 0.05), 0.3)
		face = p.mix(face, p.mix(patch, dark, fold), p.span(seam, 0.36, 0.33) * p.span(number, 0.62, 0.64))
	return face, fold * 0.03 + fine * 0.004


def dead_skin(p, base='#8d8a78', dark='#55524c', pale='#b3ac94'):
	broad, fine = p.clouds(p.place, 0.12, detail=4), p.clouds(p.place, 0.02)
	face = p.ramp(broad * 0.8 + fine * 0.2, (0.3, dark), (0.5, base), (0.72, pale))
	return p.mix(face, '#5a3a40', p.span(p.clouds(p.place, 0.2), 0.62, 0.74) * 0.5), broad * 0.01


def mud(p, base='#54463a', dark='#322a26', pale='#7b6955', wet=0.5):
	"""Trodden ground: clods, and where it lies low the wet of it"""
	broad, clod = p.clouds(p.place, 0.6, detail=4), p.clouds(p.place, 0.12, detail=4, rough=0.65)
	lump, _ = p.cells(p.bent(p.place, 0.2, 0.06), 0.16)
	face = p.ramp(broad * 0.5 + clod * 0.5 + lump * 0.1, (0.3, dark), (0.52, base), (0.74, pale))
	pool = p.span(clod + broad * 0.6, 0.86 - 0.1 * wet, 0.70 - 0.1 * wet)
	face = p.mix(face, p.mix('#3a3a3d', '#6d7478', p.span(p.clouds(p.place, 0.3), 0.4, 0.7)), pool * wet * 0.7)
	return face, clod * 0.05 + broad * 0.03 - lump * 0.015


def shroud(p, base='#a59c88', dark='#5e574e', pale='#cbc2ab', every=0.13):
	"""Strips wound round a thing along x, each lapped over the last"""
	along, a, b = p.split(p.plainly)
	turn = p.way_round(b, a) * 0.15915
	strip = p.part((along + p.clouds(p.lies, 0.3) * 0.12) / every + turn)
	broad, fine = p.clouds(p.lies, 0.3, detail=4), p.clouds(p.lies, 0.015, (1, 6, 6))
	face = p.ramp(broad * 0.7 + fine * 0.3, (0.3, dark), (0.5, base), (0.74, pale))
	face = p.mix(face, dark, p.span(strip, 0.16, 0.0) * 0.85)
	return face, strip * 0.02 + fine * 0.004


def mire(p, edge=0.42, puddle=0.0, tracks=0.0, drain=0.35, grown=0.0, **numbers):
	"""
	Trodden ground with a ragged edge, which lies on the land: `lies` goes from -1 to 1 over it. `puddle`: how much of it stands under water;
	`tracks`: two wheels' ruts along x, so many metres apart; `grown`: how far turf has come over it from its edge, 0 to 1
	"""
	face, height = mud(p, wet=0.4, **numbers)
	grey = p.dot(face, (0.30, 0.59, 0.11))
	face = p.mix(face, p.join(grey, grey * 0.98, grey * 0.96), drain)
	x, y, _ = p.split(p.plainly)
	fine, broad = p.clouds(p.place, 0.13, detail=4, rough=0.65), p.clouds(p.place, 0.55, detail=3)
	far = p.length(p.plainly) if not tracks else p.largest(p.size(y), p.size(x) ** 4)
	shore = 1 - far - (broad - 0.35) * edge - (fine - 0.4) * edge * 0.9
	if grown:
		turf = p.span(far + (broad - 0.5) * 1.1 + (fine - 0.5) * 0.35, 0.95 - grown, 1.20 - grown)
		face = p.mix(face, p.mix('#2b2c24', '#50513e', p.span(fine, 0.3, 0.7)), turf * 0.88)
		height = height + turf * fine * 0.02
	if tracks:
		across = p.split(p.place)[1] + (p.clouds(p.place, 1.6) - 0.5) * 0.5
		rut = p.size(p.size(across) - tracks / 2)
		deep = p.span(rut + (fine - 0.5) * 0.08, 0.15, 0.08)
		face = p.mix(face, face * (0.55, 0.52, 0.52), deep * 0.85)
		face = p.mix(face, '#626a70', deep * p.span(broad, 0.52, 0.6) * 0.75)
		height = height - deep * 0.05 + p.span(rut, 0.24, 0.16) * 0.02
		shore = p.largest(shore, 0.35 - rut * 1.6 - (fine - 0.4) * 0.8 - p.size(x) ** 6)
	if puddle:
		water = p.span(1 - far - (broad - 0.4) * 0.5 - (fine - 0.45) * 0.2, 0.98 - puddle, 1.02 - puddle)
		sky = p.mix('#474d55', '#737c84', p.span(p.clouds(p.place, 0.7, (1, 2.2, 1), 3), 0.38, 0.62))
		face = p.mix(face * p.mix(1.0, 0.6, p.span(water, 0.0, 0.4)), sky, water)
		height = p.mix(height, 0.0, water)
	return face, height, p.span(shore, 0.0, 0.03)


def canvas(p, base='#79766f', dark='#4d4a46', pale='#9b978d', width=0.62, wide=1.0, tall=1.0, torn=0.12, holes=0.1, wet=0.8):
	"""Plain grey tent cloth, sewn from lengths `width` wide that run down it: folds, seams, a patch here and there, dark with wet and mud at its foot"""
	x, y, _ = p.split(p.plainly)
	broad, fine = p.clouds(p.lies, 0.5, detail=4), p.clouds(p.lies, 0.03, detail=3)
	fold = p.clouds(p.lies, 0.16, (1.0, 0.16, 1), 3)
	face = p.ramp(broad * 0.25 + fold * 0.6 + fine * 0.15, (0.32, dark), (0.5, base), (0.70, pale))
	seam = p.size(p.part(x / width + 0.5) - 0.5) * width
	face = p.mix(face, dark, p.span(seam, 0.022, 0.008) * 0.75)
	patch, number = p.cells(p.bent(p.lies, 0.25, 0.04), 0.42)
	sewn = p.span(patch, 0.30, 0.28) * p.span(number, 0.80, 0.82)
	face = p.mix(face, face * (1.10, 1.02, 0.88), sewn)
	face = p.mix(face, dark, p.span(p.size(patch - 0.29), 0.02, 0.008) * p.span(number, 0.80, 0.82) * 0.7)
	low = y / tall + (broad - 0.5) * 0.35
	face = p.mix(face, face * (0.58, 0.54, 0.50), p.span(low, 0.62, 1.0) * wet)
	face = p.mix(face, '#55483b', p.span(low + fine * 0.1, 0.90, 1.06) * wet * 0.8)
	ragged = (p.clouds(p.lies, 0.22, (0.7, 1, 1), 4, 0.6) - 0.5) * 2
	foot = p.span(tall - y - tall * torn * (0.35 + ragged * 0.65), 0.0, 0.012)
	hole = p.span(p.clouds(p.lies, 0.3, detail=3, rough=0.6), 0.20 + 0.14 * holes, 0.215 + 0.14 * holes)
	return face, fold * 0.03 + fine * 0.003 + sewn * 0.004, p.smallest(foot, hole)


def old_blood(p):
	"""Blood that dried on the ground: black where it lay deep, brown where the earth drank it, splashes round it. `lies` as of `mire`"""
	x, y, _ = p.split(p.plainly)
	broad, fine = p.clouds(p.place, 0.5, detail=4), p.clouds(p.place, 0.07, detail=4, rough=0.7)
	run = p.clouds(p.place, 0.35, (0.45, 1.6, 1), 4)
	far = p.length(p.join(x * 1.25, y * 1.45, 0))
	deep = 1 - far - (broad - 0.42) * 1.1 - (run - 0.45) * 0.9 - (fine - 0.45) * 0.25
	face = p.mix(p.mix('#53362b', '#6b4636', fine), p.mix('#3c1c1b', '#5c2925', broad), p.span(deep, 0.05, 0.35))
	face = p.mix(face, p.mix('#241416', '#3a1b1c', fine), p.span(deep, 0.42, 0.72))
	face = p.mix(face, '#7d5a56', p.span(deep, 0.55, 0.8) * p.span(run, 0.60, 0.66) * 0.55)
	drop, number = p.cells(p.bent(p.place, 0.15, 0.05), 0.24)
	splash = p.span(drop, 0.11, 0.09) * p.span(number, 0.42, 0.44) * p.span(p.length(p.plainly) + (fine - 0.5) * 0.2, 0.98, 0.90)
	return p.mix(face, '#43211f', splash * p.span(deep, 0.05, 0.0)), fine * 0.01, p.largest(p.span(deep, 0.0, 0.03), splash)


KINDS.update({
	'old_blood': old_blood, 'canvas': canvas, 'mire': mire, 'grim_wood': _grim(wood), 'grim_stone': _grim(stone), 'grim_masonry': _grim(masonry), 'grim_brick': _grim(brick), 'grim_plaster': _grim(plaster),
	'grim_shingles': _grim(shingles), 'grim_thatch': _grim(thatch), 'grim_iron': _grim(iron), 'grim_hide': _grim(hide), 'grim_rags': _grim(rags),
	'grim_shroud': _grim(shroud), 'dead_skin': dead_skin, 'mud': _grim(mud),
})


class Grim(Paint):
	"""A paint of this file: shines where something in it still glows"""

	def __call__(self, **more):
		made = super().__call__(**more)
		return Grim(made.kind, made.over, made.wear, **made.numbers)

	@property
	def shines(self):
		return bool(self.numbers.get('ember'))


class Canvas(Paint):
	"""Tent cloth: cut away where it is torn"""

	def __init__(self, wide=1.0, tall=1.0, **numbers):
		super().__init__('canvas', wide=wide, tall=tall, **numbers)

	@property
	def cuts(self):
		return True


class Ground(Paint):
	"""A paint of the ground, ragged at its edge"""

	def __call__(self, **more):
		made = super().__call__(**more)
		return Ground(made.kind, made.over, made.wear, **made.numbers)

	@property
	def cuts(self):
		return True


# the wood of gallows, fences and farms: silver grey where the rain took it, near black where it is wet
WOOD = Grim('grim_wood', base='#6f5a49', dark='#33292a', pale='#a2917c', grey=0.75, drain=0.3)
BOARDS = Grim('grim_wood', base='#66564a', dark='#302829', pale='#94867a', grey=0.9, cracks=1.2, drain=0.35)
RAW_WOOD = Grim('grim_wood', base='#8a6a4c', dark='#48342a', pale='#bd9a70', grey=0.3, drain=0.25, mould=0.0, streak=0.3)
BURNT = Grim('grim_wood', base='#5f4a3d', dark='#2b2224', pale='#87705d', grey=0.4, char=0.95, char_from=-1.0, mould=0.0, foot=0.25)
STONE = Grim('grim_stone', base='#6f6e6c', dark='#3f4046', pale='#97938a', size=0.8, mould=0.45)
WALLS = Grim('grim_masonry', base='#716e6a', dark='#424248', pale='#9a9488', wide=0.62, high=0.30, gap=0.022, mortar='#37322f', mould=0.4, streak=0.7)
DAUB = Grim('grim_plaster', base='#a79d8a', dark='#6f6557', under='#5d4a3a', gone=0.55, drain=0.3, foot=0.75, streak=0.9)
THATCH = Grim('grim_thatch', base='#77694e', dark='#3a3129', pale='#a29270', green=0.0, drain=0.35, mould=0.75, foot=0.0, streak=0.0)
SLATE = Grim('grim_shingles', base='#5b5b60', dark='#303138', pale='#85858a', drain=0.2, mould=0.6, foot=0.0, streak=0.4)
RUST = Grim('grim_iron', base='#4b474a', dark='#29272c', pale='#7d7a7c', rust=0.8, drain=0.3, mould=0.0, foot=0.0)
BLACK = Grim('grim_iron', base='#44454d', dark='#25262d', pale='#7a7d86', rust=0.45, drain=0.1, mould=0.0, foot=0.0)
HEMP = Paint('rope', base='#84745a', dark='#41372c')
OLD_BONE = Paint('bone', base='#9f927a', dark='#574a3b', pale='#c2b699')
HAIR = Paint('fur', base='#5b4c40', dark='#2f2826', pale='#85756a', long=0.10)
RAGS = Grim('grim_rags', foot=0.3, streak=0.4, mould=0.0, blood=0.3)
SHROUD = Grim('grim_shroud', foot=0.3, streak=0.5, mould=0.15, drain=0.2)
SKIN = Paint('dead_skin')
MIRE = Ground('mire', base='#483c33', dark='#2b2422', pale='#675849')
TURF = Ground('mire', base='#635c47', dark='#3a372f', pale='#847a5e')
LEATHER = Grim('grim_hide', base='#5f4c3e', dark='#2f2826', pale='#86705a', drain=0.2, foot=0.0, streak=0.0, mould=0.1)
PLATE = Grim('grim_iron', base='#6d727c', dark='#3a3d47', pale='#a5abb4', rust=0.65, drain=0.25, mould=0.25, foot=0.0)
MUD = Grim('mud', foot=0.0, streak=0.0, mould=0.25, drain=0.15)
ASHES = Paint('plain', base='#5b5452', dark='#332e30', pale='#8b8580', size=0.28, relief=0.035)
COALS = Grim('grim_wood', base='#4a3a34', dark='#241d1f', pale='#6d5a4e', char=1.2, char_from=-2.0, ember=0.9, mould=0.0, foot=0.0, streak=0.0)
FEATHERS = Paint('fur', base='#2f3038', dark='#1c1c24', pale='#565c70', long=0.05)

# the cloth of each people, as it is after a year in the rain
WORN = {
	'salt': dict(base='#48686a', hem='#8c7e5e', sign_colour='#b8ad8c'),
	'kiln': dict(base='#7a4436', hem='#8c6a40', sign_colour='#bd955c'),
	'wind': dict(base='#8f7647', hem='#4a4039', sign_colour='#3a3431'),
	'moth': dict(base='#9b95a6', hem='#625a74', sign_colour='#514a66'),
}


def torn(people, wide, tall, tear=0.55, holes=0.5, dirt=0.9, sign=True, **more):
	"""A people's cloth, torn and dirty"""
	return Paint('cloth', **WORN[people], wide=wide, tall=tall, torn=tear, holes=holes, dirt=dirt, sign=people if sign else None, **more)


# ------------------------------------------------------------------ timber


def timber(start, end, wide=0.2, thick=None, seed=0, steps=3, rough=0.02, chamfer=None, jag=0.0, jag_start=0.0, roll=0.0, bow=0.0, taper=1.0):
	"""A hewn beam: never straight, never of one thickness, its edges gone; `jag`: broken off in splinters"""
	thick = thick or wide
	made = beam(start, end, wide, thick, roll=roll, chamfer=(chamfer if chamfer is not None else min(wide, thick) * 0.18), bow=bow, steps=steps, jag=jag, jag_start=jag_start, taper=taper, seed=seed)
	return made.rough(rough, 0.55, seed + 1) if rough else made


def pole(points, thick=0.07, seed=0, sides=7, tip=False, jag=0.0, rough=0.02, steps=2):
	"""A trunk with its bark off through points, thinner to its end; `tip`: hewn to a point"""
	path = curve(points, steps)
	radii = [thick * (1 - 0.28 * k / (len(path) - 1)) for k in range(len(path))]
	if tip:
		end = path[-1]
		path = [*path, end + unit(end - path[-2]) * thick * 4.2]
		radii.append(0.008)
	made = tube(path, radii, sides, ridges=0.05, ridge_count=3, jag=jag, seed=seed)
	return made.rough(rough, 0.4, seed + 3)


def lashing(at, radius, way='z', turns=3, thick=0.022, seed=0):
	"""Rope bound round a pole in a few uneven turns"""
	r = random.Random(f'lash{seed}{at}')
	tilts = {'z': (0, 0, 0), 'x': (0, 90, 0), 'y': (90, 0, 0)}[way]
	made = []
	for k in range(turns):
		ring = hoop(radius, thick, (0, 0, (k - (turns - 1) / 2) * thick * 1.8), 4, 9, tilt=(r.uniform(-9, 9), r.uniform(-9, 9), 0))
		made.append(ring.turn(*tilts).move(*at))
	return made


def boards(wide, high, count, thick=0.05, seed=0, gone=(), broken=0.0, gap=0.015, upright=True, uneven=0.04):
	"""Boards side by side in the plane of x and z, their face to -y: a wall, a door, a floor stood up. `broken`: how many of them end in splinters"""
	r = random.Random(f'boards{seed}')
	made = []
	across, long = (wide, high) if upright else (high, wide)
	for k in range(count):
		if k in gone:
			continue
		at = -across / 2 + across * (k + 0.5) / count
		size = across / count - gap
		end = long + r.uniform(-uneven, uneven)
		snapped = r.random() < broken
		if snapped:
			end *= r.uniform(0.35, 0.85)
		slip = r.uniform(-0.012, 0.012)
		a, b = ((at, slip, 0), (at + r.uniform(-0.02, 0.02), slip, end)) if upright else ((-long / 2, slip, at + across / 2), (-long / 2 + end, slip, at + across / 2 + r.uniform(-0.03, 0.03)))
		made.append(beam(a, b, size, thick, roll=0 if upright else 90, steps=2, jag=0.16 if snapped else 0.0, seed=k + seed * 31))
	return made


# ------------------------------------------------------------------ roofs and walls


def thatched(wide, long, rows=4, columns=30, thick=0.17, sag=0.14, ragged=0.05, hole=None, seed=0, slip=0.05):
	"""A roof of straw: its courses end in soft swells and small tufts, and one sees the ends of the straw there"""
	return roof(wide, long, rows, columns, thick, sag, ragged, hole, seed, slip, soft=True)


def roof(wide, long, rows=7, columns=10, thick=0.09, sag=0.14, ragged=0.07, hole=None, seed=0, slip=0.0, soft=False):
	"""
	One side of a roof in courses lapped over each other, its ridge along x at the origin, falling away along -y in the plane z = 0. `hole(u, v)`:
	where it is open, u along the ridge and v down it. `slip`: how far courses have slid. `soft`: they end in swells, rounded off (straw)
	"""
	r = random.Random(f'roof{seed}')
	points, lies, faces = [], [], []
	known = {}

	def bed(u, v):
		return -sag * math.sin(math.pi * u) * (1 - 0.5 * v) - sag * 0.5 * math.sin(math.pi * v)

	def quad(corners, places):
		# (neighbours in a course share their corners: one piece of the picture, one skin)
		face = []
		for corner, place in zip(corners, places):
			key = (*(round(float(each), 4) for each in corner), *(round(float(each), 3) for each in place))
			if key not in known:
				known[key] = len(points)
				points.append(corner)
				lies.append(place)
			face.append(known[key])
		faces.append(tuple(face))

	open_ = [[bool(hole and hole((c + 0.5) / columns, (row + 0.5) / rows)) for c in range(columns)] for row in range(rows)]
	for row in range(rows):
		v0, v1 = row / rows, (row + 1) / rows
		foot = [v1 + (0.35 / rows) + r.uniform(-ragged, ragged) / long + slip * r.uniform(0, 0.4) / rows for _ in range(columns + 1)]
		lift = [thick * r.uniform(0.8, 1.3) for _ in range(columns + 1)]
		if row == rows - 1:
			foot = [min(1 + r.uniform(-ragged, ragged) / long * 1.6, 1.04) for _ in range(columns + 1)]
		if soft:
			swells = [(r.uniform(0.5, 1.0), r.uniform(1.5, 6.0), r.uniform(0, 6.28)) for _ in range(3)]
			foot = [each + sum(much * math.sin(often * math.pi * k / columns + at) for much, often, at in swells) * 0.030 / long for k, each in enumerate(foot)]

		def at(c, v, up):
			u = c / columns
			return ((u - 0.5) * wide, -v * long, bed(u, min(v, 1)) + up)

		for c in range(columns):
			if open_[row][c]:
				continue
			left, right = at(c, v0, 0.02), at(c + 1, v0, 0.02)
			low_left, low_right = at(c, foot[c], lift[c]), at(c + 1, foot[c + 1], lift[c + 1])
			tuck = 0.10 / long if soft else 0.01
			under_left, under_right = at(c, foot[c] - tuck, 0.0), at(c + 1, foot[c + 1] - tuck, 0.0)
			drop = 0.2 if soft else 0.1
			lie = lambda k, v, more=0.0, through=0.0: (k / columns * wide, v * long + more, through)
			quad([left, low_left, low_right, right], [lie(c, v0), lie(c, foot[c]), lie(c + 1, foot[c + 1]), lie(c + 1, v0)])
			quad([low_left, under_left, under_right, low_right], [lie(c, foot[c]), lie(c, foot[c], drop), lie(c + 1, foot[c + 1], drop), lie(c + 1, foot[c + 1])])
			back_left, back_right = at(c, v0, -0.03), at(c + 1, v0, -0.03)
			quad([back_left, back_right, under_right, under_left], [lie(c, v0, 9), lie(c + 1, v0, 9), lie(c + 1, foot[c + 1], 9), lie(c, foot[c], 9)])
			for side, a, b, d, e in ((c - 1, left, back_left, under_left, low_left), (c + 1, right, low_right, under_right, back_right)):
				if not 0 <= side < columns or open_[row][side]:
					k = c if side < c else c + 1
					quad([a, b, d, e], [lie(k, v0), lie(k, v0, 0, lift[k]), lie(k, foot[k], 0, lift[k]), lie(k, foot[k])] if side < c else [lie(k, v0), lie(k, foot[k]), lie(k, foot[k], 0, lift[k]), lie(k, v0, 0, lift[k])])
	return Shape(points, faces, lies, sharp=30)


def facing_up(shape):
	"""A sheet that lies: its right side is the upper one, whichever way it was drawn (its shade is baked on that side)"""
	turned_ = 0.0
	for face in shape.faces:
		a, b, c = (np.array(shape.points[k], float) for k in face[:3])
		turned_ += float(np.cross(b - a, c - a)[2])
	return shape if turned_ >= 0 else Shape(shape.points, [tuple(reversed(face)) for face in shape.faces], shape.lies, sharp=shape.sharp)


def ground_holes(holes, wobble=0.12, seed=0):
	"""A `hole` for `roof`: open within any of (u, v, how wide, how long), their edges uneven"""
	r = random.Random(f'holes{seed}')
	shaken = {}

	def hole(u, v):
		much = shaken.setdefault((round(u, 3), round(v, 3)), r.uniform(-wobble, wobble))
		return any(((u - a) / wide) ** 2 + ((v - b) / long) ** 2 < 1 + much * 4 for a, b, wide, long in holes)

	return hole


def broken_top(high, low, seed=0, steps=0.45, lean=0.0):
	"""The top of a wall that fell: `top(x)` between `low` and `high`, in jumps as stones leave them"""
	r = random.Random(f'top{seed}')
	known = {}

	def top(x):
		key = math.floor(x / steps)
		if key not in known:
			known[key] = r.uniform(low, high)
		return max(0.12, known[key] + lean * x)

	return top


def stub(start, end, deep, top, columns=None, seed=0, rough=0.03):
	"""A wall from one place to another on the ground, as thick as `deep`, its top `top(along)`: what is left of a wall, stepped and uneven"""
	start, end = (vec(each[0], each[1], 0) for each in (start, end))
	long = float(np.linalg.norm(end - start))
	way = (end - start) / long
	side = vec(-way[1], way[0], 0)
	r = random.Random(f'stub{seed}')
	xs = [0.0]
	columns = columns or max(2, round(long / 0.42))
	for k in range(1, columns):
		at = long * k / columns + r.uniform(-0.06, 0.06)
		xs += [at, at + 0.03]
	xs.append(long)
	points, lies, faces = [], [], []

	def ring(x, high):
		for y, z in ((-deep / 2, 0), (-deep / 2, high), (deep / 2, high + r.uniform(-0.08, 0.08)), (deep / 2, 0)):
			points.append(start + way * x + side * y + vec(0, 0, z))

	tops = []
	for k in range(len(xs)):
		middle = xs[k] + (0.015 if k % 2 == 0 else -0.015)
		tops.append(max(0.08, top(min(max(middle, 0.02), long - 0.02))))
	for x, high in zip(xs, tops):
		ring(x, high)
		lies += [(x, 0, 0), (x, high, 0), (x + 30, high, 0), (x + 30, 0, 0)]
	for k in range(len(xs) - 1):
		a, b = 4 * k, 4 * k + 4
		faces += [(a, b, b + 1, a + 1), (a + 2, b + 2, b + 3, a + 3)]
		# (its top lies on its own part of the stone: across it, not up it)
		first = len(points)
		points += [points[a + 1], points[b + 1], points[b + 2], points[a + 2]]
		lies += [(xs[k], 40, 0), (xs[k + 1] + (0.3 if xs[k + 1] - xs[k] < 0.05 else 0), 40, 0), (xs[k + 1], 40 + deep, 0), (xs[k], 40 + deep, 0)]
		faces.append((first, first + 1, first + 2, first + 3))
	for k, order in ((0, -1), (len(xs) - 1, 1)):
		first = len(points)
		points += points[4 * k : 4 * k + 4]
		lies += [(0, 0, 0), (0, tops[k], 0), (deep, tops[k], 0), (deep, 0, 0)]
		faces.append(tuple(range(first, first + 4))[::order])
	made = Shape(np.array(points), faces, lies, sharp=32)
	return made.rough(rough, 0.5, seed) if rough else made


def shell(profile, sides=20, gone=None, thick=0.14, seed=0, turn=0.0, wobble=0.0, inside=True, around=TAU):
	"""
	A wall turned round the z axis, `profile` its (radius, z) from its foot up, with an inside: a tower, a dome, a pod. `gone(u, v)`: where it is
	open, u round it from 0 to 1, v up it; its broken edges are uneven. It lies unrolled: x round it, y up it in metres
	"""
	r = random.Random(f'shell{seed}')
	rows = len(profile) - 1
	big = max(radius for radius, _ in profile)
	run = [0.0]
	for (r0, z0), (r1, z1) in zip(profile, profile[1:]):
		run.append(run[-1] + math.hypot(r1 - r0, z1 - z0))
	open_ = [[bool(gone and gone((k + 0.5) / sides, (row + 0.5) / rows)) for k in range(sides)] for row in range(rows)]
	edge = lambda row, k: any(0 <= a < rows and open_[a][b % sides] for a in (row - 1, row) for b in (k - 1, k)) or (row == rows and gone is not None and any(open_[rows - 1]))
	shaken = {}
	for row in range(rows + 1):
		for k in range(sides):
			much = 0.32 if edge(row, k) else wobble
			shaken[row, k] = (r.uniform(-much, much), r.uniform(-much, much) if 0 < row else 0.0)

	def at(row, k, inner):
		du, dv = shaken[row, k % sides]
		radius, z = profile[row]
		other = profile[min(rows, max(0, row + (1 if dv > 0 else -1)))]
		radius, z = radius + (other[0] - radius) * abs(dv), z + (other[1] - z) * abs(dv)
		radius = max(0.005, radius - (thick if inner else 0))
		angle = turn + around * (k + du) / sides
		return vec(math.cos(angle) * radius, math.sin(angle) * radius, z)

	points, lies, faces = [], [], []
	known = {}

	def quad(corners, places, skin=False):
		if not skin:
			first = len(points)
			points.extend(corners)
			lies.extend(places)
			faces.append(tuple(range(first, first + 4)))
			return
		# (neighbours share their corners, so that it is lit round)
		face = []
		for corner, place in zip(corners, places):
			key = (*(round(float(each), 4) for each in corner), *(round(float(each), 3) for each in place))
			if key not in known:
				known[key] = len(points)
				points.append(corner)
				lies.append(place)
			face.append(known[key])
		faces.append(tuple(face))

	for row in range(rows):
		for k in range(sides):
			if open_[row][k]:
				continue
			x0, x1 = around * big * k / sides, around * big * (k + 1) / sides
			lie = [(x0, run[row], 0), (x1, run[row], 0), (x1, run[row + 1], 0), (x0, run[row + 1], 0)]
			quad([at(row, k, 0), at(row, k + 1, 0), at(row + 1, k + 1, 0), at(row + 1, k, 0)], lie, True)
			if inside:
				quad([at(row, k + 1, 1), at(row, k, 1), at(row + 1, k, 1), at(row + 1, k + 1, 1)], [(a + 40, b, 0) for a, b, _ in (lie[1], lie[0], lie[3], lie[2])], True)
			rims = (
				(row + 1 >= rows and profile[-1][0] > thick or row + 1 < rows and open_[row + 1][k], (row + 1, k), (row + 1, k + 1)), (row > 0 and open_[row - 1][k], (row, k + 1), (row, k)),
				(open_[row][(k + 1) % sides] or around < TAU and k == sides - 1, (row + 1, k + 1), (row, k + 1)), (open_[row][k - 1] or around < TAU and k == 0, (row, k), (row + 1, k)),
			)
			for wanted, a, b in rims:
				if wanted and inside:
					long = float(np.linalg.norm(at(*a, 0) - at(*b, 0)))
					quad([at(*a, 0), at(*b, 0), at(*b, 1), at(*a, 1)], [(80, 0, 0), (80 + long, 0, 0), (80 + long, thick, 0), (80, thick, 0)])
	return Shape(points, faces, lies, sharp=36)


def rubble(thing, count, x, y, paint, size=(0.16, 0.42), high=0.0, seed=0, flat=0.62):
	"""Stones that lie about, more of them small than large; `high`: how far they are heaped in the middle"""
	r = random.Random(f'rubble{thing.name}{seed}')
	for k in range(count):
		big = size[0] + (size[1] - size[0]) * r.random() ** 2
		at_x, at_y = r.uniform(*x), r.uniform(*y)
		share = 1 - max(abs(at_x - sum(x) / 2) / (x[1] - x[0]), abs(at_y - sum(y) / 2) / (y[1] - y[0])) * 2
		stone_ = hewn(big, big * r.uniform(0.55, 0.9), big * flat, big * 0.12) if big > 0.2 else rock((big * 0.6, big * 0.5, big * 0.42), seed * 100 + k, 7, triangles=26)
		stone_ = stone_.rough(big * 0.10, big * 0.7, k).turn(r.uniform(-32, 32), r.uniform(-32, 32), r.uniform(0, 180))
		thing.add(stone_.move(at_x, at_y, high * max(0, share) * r.uniform(0.3, 1) - big * 0.12), paint, r.choice((None, '#d8d4cc', '#c4c4cc')))


def heap(wide, deep, high, seed=0, triangles=260, lumps=0.35, edge=0.75):
	"""Low ground thrown up: a mound that runs out flat into the land, uneven"""
	across, points, faces, lies = 15, [], [], []
	from mathutils import Vector, noise

	away = Vector((seed * 3.1 + 0.7, seed * 7.7, 1.3))
	rows = 7
	for ring in range(rows + 1):
		t = ring / rows
		for k in range(across):
			angle = TAU * k / across
			out = 1 + 0.16 * noise.noise(Vector((math.cos(angle), math.sin(angle), seed)) * 1.4 + away)
			x, y = math.cos(angle) * t * out, math.sin(angle) * t * out
			rise = (1 - t**2) ** 1.35 if edge > 1 else (0.5 + 0.5 * math.cos(math.pi * min(1, t))) ** edge
			bump = noise.noise(Vector((x * wide, y * deep, 0)) * 1.3 + away) * lumps + noise.noise(Vector((x * wide, y * deep, 3)) * 3.1 + away) * lumps * 0.45
			points.append((x * wide / 2, y * deep / 2, high * rise * (1 + bump) + 0.03 - 0.02 * t**4))
			lies.append((math.cos(angle) * t, math.sin(angle) * t, 0))
	for ring in range(rows):
		for k in range(across):
			a, b = ring * across + k, ring * across + (k + 1) % across
			faces.append((a, a + across, b + across, b) if ring else (a, a + across, b + across))
	return Shape(points, faces, lies, sharp=60)


def sheet(wide, deep, along=8, across=5, up=0.035, dome=0.03):
	"""A piece of ground laid on the land, for `MIRE`"""
	points, lies, faces = [], [], []
	for k in range(across + 1):
		for j in range(along + 1):
			x, y = 2 * j / along - 1, 2 * k / across - 1
			points.append((x * wide / 2, y * deep / 2, up + dome * (1 - x * x) * (1 - y * y)))
			lies.append((x, y, 0))
	for k in range(across):
		for j in range(along):
			a = k * (along + 1) + j
			faces.append((a, a + 1, a + along + 2, a + along + 1))
	return Shape(points, faces, lies, sharp=60)


# ------------------------------------------------------------------ the dead


def body(pose, bulk=1.0, seed=0, detail=1.0):
	"""
	Somebody dead: `pose` gives the places of pelvis, chest, neck and head, and for each side elbow and hand, knee and foot (`left`, `right`:
	four places). Gives the clothed trunk, the legs, and the bare parts (hands, head, feet)
	"""
	P = {key: [vec(*each) for each in value] if key in ('left', 'right') else vec(*value) for key, value in pose.items()}
	pelvis, chest, neck, head = P['pelvis'], P['chest'], P['neck'], P['head']
	spine = unit(neck - pelvis)
	across = pose.get('across')
	across = unit(vec(*across)) if across else unit(np.cross(spine, (0, -1, 0.02)))
	trunk = [
		tube(curve([pelvis - spine * 0.10, pelvis + spine * 0.12, (pelvis + chest) / 2, chest, neck - spine * 0.03], 2), [0.17 * bulk, 0.18 * bulk, 0.16 * bulk, 0.19 * bulk, 0.08], 9, flat=0.72),
	]
	legs, bare = [tube([pelvis - across * 0.14, pelvis + across * 0.14], 0.14 * bulk, 8)], []
	for side, key in ((-1, 'left'), (1, 'right')):
		elbow, hand, knee, foot = P[key]
		shoulder = chest + spine * 0.10 + across * side * 0.20 * bulk
		hip = pelvis - spine * 0.03 + across * side * 0.11
		trunk.append(tube(curve([chest + spine * 0.08, shoulder, elbow, elbow + (hand - elbow) * 0.72], 2), [0.10, 0.095 * bulk, 0.08 * bulk, 0.075 * bulk, 0.07, 0.062, 0.066], 7))
		bare.append(tube(curve([elbow + (hand - elbow) * 0.66, hand, hand + unit(hand - elbow) * 0.13], 2), [0.038, 0.034, 0.040, 0.034, 0.014], 6, flat=0.7))
		legs.append(tube(curve([hip, knee, knee + (foot - knee) * 0.88], 2), [0.115 * bulk, 0.10 * bulk, 0.08 * bulk, 0.072, 0.06], 7))
		toe = pose.get('toes', (0, -1, -0.5))
		bare.append(tube([foot - unit(foot - knee) * 0.10, foot, foot + unit(vec(*toe)) * 0.20], [0.045, 0.052, 0.022], 6, flat=0.8))
	look = unit(vec(*pose.get('look', (0, -1, 0))))
	skull_ = [ball((0.105, 0.125, 0.135), 2).move(*head), ball(0.07, 1).move(*(head + look * 0.055 - vec(0, 0, 0.07)))]
	skull_.append(tube([neck - spine * 0.04, neck + (head - neck) * 0.5], 0.055, 7))
	mane = [ball((0.118, 0.115, 0.105), 2).move(*(head - look * 0.035 + vec(0, 0, 0.042)))]
	mane.append(tube([head - look * 0.09, head - look * 0.11 - spine * 0.12, head - look * 0.07 - spine * 0.24], [0.085, 0.075, 0.03], 7))
	if seed % 3:
		mane.append(tube([head + look * 0.075 - spine * 0.075, head + look * 0.095 - spine * 0.16, head + look * 0.07 - spine * 0.25], [0.062, 0.05, 0.012], 6))
	belt = tube(curve([pelvis + spine * 0.13, pelvis + spine * 0.19], 1), 0.178 * bulk, 10, flat=0.76)
	return melded(trunk, 0.034, int(420 * detail), 3, lumps=0.035, lump_size=0.12, seed=seed), melded(legs, 0.034, int(300 * detail), 2, lumps=0.02, lump_size=0.12, seed=seed + 1), joined(bare), melded(skull_, 0.03, int(150 * detail), 2), melded(mane, 0.03, int(130 * detail), 2, lumps=0.03, lump_size=0.06, seed=seed), belt


def put_body(thing, pose, at=(0, 0, 0), turn=(0, 0, 0), coat='#6d665a', legs='#54504c', hood=None, seed=0, bulk=1.0, node=None, scale=1.0, blood=0.4, detail=1.0):
	"""A dead one put into a thing. `hood`: a sack over the head, its colour"""
	trunk, under, bare, head, mane, belt = body(pose, bulk, seed, detail)
	r = random.Random(f'hair{seed}')
	shade = lambda code: tuple(int(code[i : i + 2], 16) / 255 / b for i, b in ((1, 0.427), (3, 0.40), (5, 0.353)))
	for shape, paint, tint in (
		(trunk, RAGS(blood=blood), shade(coat)), (under, RAGS(blood=0.1), shade(legs)), (bare, SKIN, None),
		(head if not hood else head.scale(1.0), SKIN if not hood else RAGS(blood=0.2), shade(hood) if hood else None),
	):
		thing.add(shape.scale(scale).turn(*turn).move(*at), paint, tint, node=node, fine=1.25)
	if not hood:
		thing.add(mane.scale(scale).turn(*turn).move(*at), HAIR, r.choice((None, '#8a7a70', '#ded2c4', '#c08a62')), node=node)
	thing.add(belt.scale(scale).turn(*turn).move(*at), RAGS, '#5c4a3e', node=node)


# hanging by the neck, its feet at 0: arms down, head fallen to one side
HANGED = dict(
	pelvis=(0, 0, 0.92), chest=(0.01, 0.02, 1.27), neck=(0.02, 0.03, 1.52), head=(0.11, -0.03, 1.62), look=(0.35, -1, -0.7), toes=(0, -0.55, -1),
	left=((-0.27, 0.04, 1.06), (-0.24, -0.02, 0.80), (-0.11, -0.03, 0.50), (-0.10, 0.03, 0.10)),
	right=((0.27, 0.05, 1.05), (0.25, 0.0, 0.79), (0.11, 0.0, 0.50), (0.08, 0.05, 0.08)),
)
# the same with its hands bound behind it
BOUND = {**HANGED, 'left': ((-0.25, 0.14, 1.06), (-0.05, 0.22, 0.90), (-0.09, -0.04, 0.50), (-0.05, 0.03, 0.10)), 'right': ((0.25, 0.15, 1.05), (0.05, 0.23, 0.90), (0.09, 0.0, 0.50), (0.05, 0.04, 0.07))}


def lying(seed=0, face_down=False, curl=0.3):
	"""Somebody who fell and lies on the ground along y, no two alike"""
	r = random.Random(f'lying{seed}')
	any_ = r.uniform
	up = 0.15
	bend = any_(-0.12, 0.12)
	pose = dict(
		pelvis=(0, 0, up), chest=(bend, 0.36, up + 0.02), neck=(bend * 1.4, 0.60, up), head=(bend * 1.6 + any_(-0.05, 0.05), 0.73, 0.13),
		look=(any_(-0.8, 0.8), 0.1, -1 if face_down else 0.8), across=(1, any_(-0.1, 0.1), 0), toes=(any_(-0.6, 0.6), -0.7, 0.55),
	)
	for side, key in ((-1, 'left'), (1, 'right')):
		reach, high = any_(-0.5, 1.0), any_(0, 1)
		elbow = (side * any_(0.32, 0.46) + bend, 0.40 + reach * 0.2, 0.08)
		hand = (elbow[0] + side * any_(-0.25, 0.22), elbow[1] + (0.24 if high > 0.5 else -0.24) * any_(0.6, 1), 0.05)
		out = any_(0.10, 0.2 + curl)
		knee = (side * out, -0.42 + curl * any_(0, 0.35), 0.10 + (curl * 0.4 if high > 0.7 else 0))
		foot = (side * (out + any_(-0.18, 0.12)), knee[1] - any_(0.30, 0.42), 0.07)
		pose[key] = (elbow, hand, knee, foot)
	return pose


def bundle(long=1.75, wide=0.25, seed=0, ropes=4):
	"""Somebody wrapped for the grave, along x, lying on 0: the shape of shoulders, knees and feet through the cloth, tied"""
	r = random.Random(f'bundle{seed}')
	shares = [(0.0, 0.32), (0.05, 0.52), (0.12, 0.58), (0.19, 0.50), (0.27, 0.95), (0.40, 0.98), (0.55, 0.84), (0.70, 0.62), (0.80, 0.55), (0.9, 0.44), (0.97, 0.50), (1.0, 0.26)]
	path = [((at - 0.5) * long, r.uniform(-0.02, 0.02), wide * (0.66 + 0.08 * math.sin(at * 9 + seed))) for at, _ in shares]
	made = tube(path, [wide * much for _, much in shares], 10, flat=0.78, start_angle=0.3).rough(0.035, 0.22, seed)
	ties = []
	for k in range(ropes):
		at = (0.21, 0.46, 0.68, 0.90, 0.33)[k]
		size = float(np.interp(at, [each[0] for each in shares], [each[1] for each in shares]))
		ties.append(hoop(1.0, 0.02 / wide, steps=11, sides=4).scale(wide * size * 0.86, wide * size * 1.06, wide).turn(0, 90, r.uniform(-8, 8)).move((at - 0.5) * long, 0, wide * 0.69))
	return made, ties


def crow(thing, at, turn=0.0, size=1.0, bent=0.0, spread=False):
	"""A crow that sits: `bent` over what it eats, in degrees; `spread`: its wings half open"""
	shape = [
		tube(curve([(0, 0.20, 0.17), (0, 0.06, 0.20), (0, -0.08, 0.26), (0, -0.14, 0.33)], 2), [0.03, 0.062, 0.080, 0.088, 0.078, 0.060, 0.045], 8),
		ball((0.050, 0.062, 0.052), 1).move(0, -0.165, 0.36),
	]
	parts = [(melded(shape, 0.022, 150, 2), FEATHERS)]
	parts.append((tube([(0, -0.205, 0.360), (0, -0.25, 0.352), (0, -0.30, 0.33)], [0.024, 0.018, 0.004], 5, flat=0.8), Paint('plain', base='#3b3a40', size=0.05)))
	tail = [(-0.035, 0.18), (0.035, 0.18), (0.055, 0.40), (0, 0.43), (-0.055, 0.40)]
	parts.append((Shape([(x, y, 0.175 - (y - 0.18) * 0.28) for x, y in tail] + [(x, y, 0.163 - (y - 0.18) * 0.28) for x, y in tail], [(0, 1, 2, 3, 4), (9, 8, 7, 6, 5)], sharp=20), FEATHERS))
	for side in (-1, 1):
		wing = tube(curve([(side * 0.055, -0.11, 0.30), (side * 0.088, 0.03, 0.25), (side * 0.05, 0.22, 0.17), (side * 0.02, 0.31, 0.14)], 2), [0.03, 0.055, 0.06, 0.05, 0.035, 0.02, 0.006], 6, flat=0.45)
		if spread:
			wing = wing.move(-side * 0.055, 0.11, -0.3).turn(-20, side * 48, side * -52).move(side * 0.055, -0.11, 0.31)
		parts.append((wing, FEATHERS))
		parts.append((tube([(side * 0.030, -0.01, 0.17), (side * 0.034, -0.02, 0.0)], 0.009, 4), Paint('plain', base='#3b3a40', size=0.05)))
	for shape, paint in parts:
		made = shape.move(0, 0, -0.14).turn(bent, 0, 0).move(0, 0, 0.14) if bent else shape
		thing.add(made.scale(size).turn(0, 0, turn).move(*at), paint, fine=1.4)


def weeds(thing, places, tiles=('dry_grass', 'grey_grass', 'grey_grass', 'dead_dock', 'thistle'), long=0.5, count=5, wide=0.42, seed=0):
	"""Dead grass round places on the ground: (x, y) or (x, y, z)"""
	r = random.Random(f'weeds{thing.name}{seed}')
	for place in places:
		tile = r.choice(tiles)
		tall = long * (1.35 if tile in ('dead_dock', 'thistle', 'dead_reed') else 1.0) * r.uniform(0.75, 1.25)
		tuft(thing, r, (place[0], place[1], place[2] if len(place) > 2 else -0.02), count, tall, wide * tall / 0.5, tile, lean=0.55, droop=0.5, steps=2, spread=0.10)


def spread(r, count, wide, deep, at=(0, 0), hollow=0.0):
	"""So many places in an oval, none within `hollow` of its middle"""
	out = []
	while len(out) < count:
		angle, far = r.uniform(0, TAU), math.sqrt(r.uniform(hollow**2, 1))
		out.append((at[0] + math.cos(angle) * far * wide / 2, at[1] + math.sin(angle) * far * deep / 2))
	return out


def grim(paint):
	"""A bright paint of another theme as it is after years on the ground"""
	if paint.kind == 'bone':
		return OLD_BONE
	if paint.kind in ('iron', 'brass'):
		return PLATE
	if paint.kind == 'wood':
		return WOOD
	if paint.kind == 'cloth':
		return paint(torn=0.7, dirt=1.0, holes=0.6)
	return paint


def put(thing, parts, at=(0, 0, 0), turn=(0, 0, 0), size=1.0, node=None, tint=None):
	"""Shapes with their paints put into a thing, all of them grim"""
	for shape, paint in parts:
		thing.add(shape.scale(size).turn(*turn).move(*at), grim(paint), tint, node=node)


def twig(thing, at, way, long, tile='twigs', wide=None, roll=0.0, droop=0.1):
	spray(thing, at, way, long, wide or long * 0.95, tile, droop, 0.05, roll, 2)


__all__ = [name for name in dir() if not name.startswith('_')]
