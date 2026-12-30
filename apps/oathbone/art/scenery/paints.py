"""
What things are made of, painted: each a function of a `Brush` that gives its colour, how high it stands (metres, for the light on it), and,
where it has them, where it is cut away (`clear`) and what of it shines (`glow`). `Paint('wood', base='#8a6242')` is one said with its
numbers; `lit` lays the light of the painter over it: from above, darker in the hollows, bright along what is worn.

`over` lays what a place does to a thing over any of them: moss, snow, soot, salt, weed.
"""
from nodes import Brush, rgb

import bpy


class Paint:
	"""A stuff with its numbers. `over`: what lies on it, by name with how much"""

	def __init__(self, kind, over=None, wear=1.0, **numbers):
		self.kind, self.over, self.wear, self.numbers = kind, dict(over or {}), wear, numbers

	def __call__(self, **more):
		"""The same with other numbers"""
		over = {**self.over, **more.pop('over', {})}
		wear = more.pop('wear', self.wear)
		return Paint(self.kind, over, wear, **{**self.numbers, **more})

	@property
	def key(self):
		return f'{self.kind} {sorted(self.numbers.items())} {sorted(self.over.items())} {self.wear}'

	@property
	def cuts(self):
		"""Whether holes are cut in it: a net, a torn sail"""
		return self.kind in ('cloth', 'wing', 'net', 'web', 'silk', 'spume')

	@property
	def shines(self):
		return self.kind in ('ember', 'lamp', 'lava', 'cocoon', 'glowcap', 'carved', 'sea', 'froth')


# ------------------------------------------------------------------ the painter's light

COLD, WARM = (0.80, 0.82, 1.14), (1.06, 1.01, 0.92)
KEY = (-0.17, -0.27, 0.95)


def lit(p, colour, height, reach, wear):
	"""A colour with its light: the form under it, the dark where things meet, the bright of what sticks out"""
	facing = p.dot(p.relief(height), KEY) * 0.5 + 0.5
	form = p.mix(0.56, 1.16, p.span(facing, 0.05, 1.0))
	sky = p.span(p.open(reach, samples=5), 0.08, 0.86)
	hollow = p.span(p.open(reach * 0.16, samples=3), 0.1, 0.9)
	dark = p.mix(0.5, 1.0, sky) * p.mix(0.66, 1.0, hollow)
	light = form * dark
	shaded = colour * light * p.mix(COLD, WARM, p.span(light, 0.35, 1.1))
	worn = p.edge(reach * 0.035) * hollow * p.mix(0.45, 1.0, p.clouds(p.lies, reach * 0.18)) * wear
	return p.mix(shaded, p.mix(colour, (1, 0.97, 0.9), 0.38) * p.mix(0.75, 1.12, form), worn * 0.55)


# ------------------------------------------------------------------ what lies over anything


def weathered(p, colour, height, over):
	up = p.split(p.out)[2]
	high = p.split(p.place)[2]
	patches = p.clouds(p.place, 0.55, detail=4)
	fine = p.clouds(p.place, 0.07, detail=3)
	if 'moss' in over:
		where = p.span(up * 0.42 + patches * 0.9 + (1 - p.open(0.3, samples=2)) * 0.35, 1.05 - 0.55 * over['moss'], 1.22 - 0.55 * over['moss'])
		colour = p.mix(colour, p.ramp(fine, (0.25, '#34412a'), (0.55, '#535f38'), (0.8, '#787c4c')), where)
		height = height + where * (0.012 + fine * 0.03)
	if 'lichen' in over:
		# (crusts that gather where one has taken hold, big and small, never a pattern of dots)
		held = p.span(patches * 0.75 + fine * 0.25, 0.7 - 0.3 * over['lichen'], 0.86 - 0.3 * over['lichen'])
		crust = 0
		for size, share in ((0.21, 0.75), (0.1, 0.6)):
			spot, number = p.cells(p.bent(p.place, 0.16, 0.07), size)
			crust = p.largest(crust, p.span(spot, 0.5, 0.3) * p.span(number, 1 - share, 1.05 - share))
		where = crust * held * p.span(fine, 0.25, 0.5)
		colour = p.mix(colour, p.mix('#b9a75c', '#a9b49b', p.span(patches, 0.4, 0.6)), where * 0.7)
	if 'salt' in over:
		where = p.span(patches + fine * 0.35, 0.92 - 0.4 * over['salt'], 1.15 - 0.4 * over['salt'])
		colour = p.mix(colour, '#dfe3dc', where * 0.55)
	if 'weed' in over:
		# (what the tide leaves: slime at the foot, darker, to `weed` metres up)
		where = p.span(high + (patches - 0.5) * 0.9, over['weed'], over['weed'] * 0.45)
		colour = p.mix(colour, p.ramp(fine * 0.6 + patches * 0.45, (0.3, '#2b3a30'), (0.5, '#4c6136'), (0.72, '#8a8a42')), where * 0.78)
		height = height + where * fine * 0.02
	if 'soot' in over:
		where = p.span(patches + (high - over.get('soot at', 1.0)) * 0.25, 0.9 - 0.5 * over['soot'], 1.2 - 0.5 * over['soot'])
		colour = p.mix(colour, '#2b2528', where * 0.85)
	if 'ash' in over:
		where = p.span(up + (patches - 0.5) * 1.1, 1.15 - 0.6 * over['ash'], 1.35 - 0.6 * over['ash'])
		colour = p.mix(colour, '#a49a98', where * 0.9)
		height = height + where * 0.015
	if 'snow' in over:
		# (from a height up, thinning to nothing below it, where it is said to lie on heights: a mountain's)
		lies_up = p.span(high, over['snow from'], over['snow from'] + 1.6) * 1.05 - 0.5 if 'snow from' in over else 0
		where = p.span(up + (patches - 0.5) * 0.8 + lies_up, 1.1 - 0.75 * over['snow'], 1.28 - 0.75 * over['snow'])
		colour = p.mix(colour, p.mix('#c9dcf2', '#f7fbff', p.span(patches, 0.3, 0.6)), where)
		height = height + where * 0.05
	if 'earth' in over:
		where = p.span(high + (patches - 0.5) * 0.5, over['earth'], over['earth'] * 0.2)
		colour = p.mix(colour, '#5c4630', where * 0.75)
	return colour, height


# ------------------------------------------------------------------ wood


def wood(p, base='#8f6440', dark='#4b3022', pale='#c79a63', grey=0.0, cracks=1.0, knots=1.0, burnt=0.0):
	"""Sawn or split: long grain, cracks along it, a knot here and there, rings on a cut end"""
	at = p.bent(p.lies, 0.5, 0.03)
	broad = p.clouds(at, 0.05, (14, 1, 1), 3)
	fine = p.clouds(at, 0.012, (26, 1, 1), 2)
	knot, number = p.cells(at, 0.32, (2.6, 0.7, 0.7))
	knot = p.span(knot, 0.2, 0.05) * p.span(number, 0.55, 0.6) * knots
	crack = p.span(p.clouds(p.bent(p.lies, 0.2, 0.02), 0.045, (22, 1, 1), 2, 0.5), 0.40, 0.33) * cracks
	face = p.ramp(broad * 0.72 + fine * 0.36, (0.28, dark), (0.5, base), (0.72, pale))
	along, across, through = p.split(p.plainly)
	rings = p.wave((p.length(p.join(across, through, 0)) + p.clouds(p.plainly, 0.05) * 0.02) * 330) * 0.5 + 0.5
	face = p.mix(face, p.mix(pale, dark, rings * 0.55), p.cut)
	face = p.mix(face, dark, knot * 0.85)
	face = p.mix(face, tuple(c * 0.42 for c in rgb(dark)), crack * (1 - p.cut) * 0.9)
	# (each plank its own shade of it)
	face = face * p.mix(0.74, 1.14, p.own)
	if grey:
		pale_grey = p.mix('#7f7a74', '#bdb5a6', broad)
		face = p.mix(face, pale_grey * p.mix(0.55, 1.1, fine), grey * p.span(p.clouds(p.place, 0.9), 0.3, 0.62))
	if burnt:
		where = p.span(p.clouds(p.place, 0.6) + burnt - 0.5, 0.4, 0.62)
		char = p.span(p.cells(p.lies, 0.10, (1.6, 1, 1), 'DISTANCE_TO_EDGE'), 0.0, 0.09)
		black = p.mix('#1d1719', p.mix('#3a3032', '#5a4c49', fine), char)
		face = p.mix(face, p.mix('#5a3320', black, p.span(where, 0.35, 0.8)), where)
	return face, broad * 0.008 + fine * 0.004 - crack * 0.02 + knot * 0.006


def bark(p, base='#6b4c36', dark='#33241d', pale='#a07d58', size=0.13, deep=0.035):
	"""Long plates, dark between"""
	at = p.bent(p.lies, size * 2.2, size * 0.9)
	edge = p.cells(at, size, (6.0, 1, 1), 'DISTANCE_TO_EDGE')
	_, number = p.cells(at, size, (6.0, 1, 1))
	fine = p.clouds(at, size * 0.22, (5, 1, 1), 3)
	plate = p.span(edge, 0.02, 0.2)
	# (seen from close its plates are on its surface: here they are quieter)
	tone = (number * 0.3 + fine * 0.8 - 0.52) * (0.45 if p.close else 1.0) + 0.52
	face = p.ramp(tone, (0.2, dark), (0.5, base), (0.85, pale))
	face = p.mix(p.mix(face, tuple(c * 0.6 for c in rgb(dark)), 0.45 if p.close else 1.0), face, plate)
	along, across, through = p.split(p.plainly)
	rings = p.wave(p.length(p.join(across, through, 0)) * 160) * 0.5 + 0.5
	face = p.mix(face, p.mix('#d8b27a', '#8e6338', rings * 0.6), p.cut)
	return face, plate * deep + fine * deep * 0.35


# ------------------------------------------------------------------ stone


def stone(p, base='#85847f', dark='#4d5058', pale='#b9b3a2', size=1.0, cracks=1.0, beds=0.0):
	"""Weathered rock: broad patches, grit, cracks that branch"""
	broad = p.clouds(p.lies, 0.75 * size, detail=4)
	grit = p.clouds(p.lies, 0.05 * size, detail=3, rough=0.65)
	at = p.bent(p.lies, 0.4 * size, 0.35 * size)
	crack = p.span(p.cells(at, 0.95 * size, feature='DISTANCE_TO_EDGE'), 0.035, 0.0) * p.span(broad, 0.42, 0.56) * cracks
	face = p.ramp(broad * 0.75 + grit * 0.3, (0.3, dark), (0.52, base), (0.74, pale))
	face = face * p.mix(0.82, 1.1, p.own)
	height = broad * 0.05 * size + grit * 0.016 * size - crack * 0.05 * size
	if beds:
		level = p.split(p.bent(p.lies, 0.8, 0.12))[2]
		bed = p.clouds(p.join(0, 0, level), 0.16 * size, detail=2)
		face = face * p.mix(1 - 0.34 * beds, 1 + 0.16 * beds, p.span(bed, 0.35, 0.65))
		height = height + bed * 0.05 * beds * size
	return p.mix(face, tuple(c * 0.5 for c in rgb(dark)), crack * 0.85), height


def masonry(p, base='#8d8a80', dark='#565860', pale='#bdb49e', wide=0.7, high=0.34, gap=0.02, mortar='#4a453f', uneven=1.0):
	"""Dressed stones in courses, laid along x and up y of how it lies"""
	# (where a surface of stones is laid over it, only each stone's own shade, where that has the stone)
	at = p.plainly if p.close else p.bent(p.plainly, 0.5, 0.05 * uneven)
	between, number = p.bricks(at, wide, high, 0.0 if p.close else gap)
	between = 0.0 if p.close else between
	broad = p.clouds(p.place, 0.5, detail=4)
	grit = p.clouds(p.place, 0.05, detail=3, rough=0.65)
	face = p.ramp(number * 0.42 + broad * 0.35 + grit * 0.25, (0.25, dark), (0.5, base), (0.8, pale))
	chip = p.span(p.clouds(p.place, 0.13), 0.36, 0.28) * 0.5
	face = p.mix(face, mortar, between)
	return face, (1 - between) * 0.035 + broad * 0.02 + grit * 0.01 - chip * 0.02 + number * 0.012


def brick(p, base='#a4502f', dark='#6b2e22', pale='#cf8350', wide=0.34, high=0.12, mortar='#57463c', glaze=0.0, glaze_colour='#2f8f8a'):
	at = p.plainly if p.close else p.bent(p.plainly, 0.35, 0.02)
	between, number = p.bricks(at, wide, high, 0.0 if p.close else 0.012)
	between = 0.0 if p.close else between
	broad, grit = p.clouds(p.place, 0.6, detail=4), p.clouds(p.place, 0.035, detail=3, rough=0.7)
	face = p.ramp(number * 0.6 + broad * 0.3 + grit * 0.2, (0.2, dark), (0.52, base), (0.9, pale))
	if glaze:
		face = p.mix(face, p.mix(glaze_colour, '#d9f0e2', p.span(grit, 0.55, 0.75) * 0.5), p.span(number, 1 - glaze, 1.02 - glaze))
	gone = p.span(p.clouds(p.place, 0.2), 0.33, 0.27)
	face = p.mix(p.mix(face, dark, gone * 0.8), mortar, between)
	return face, (1 - between) * 0.022 + grit * 0.01 - gone * 0.03


def plaster(p, base='#d9cbb0', dark='#a58f74', under='#8d6a4a', gone=0.35):
	"""Lime wash over daub, fallen off in places"""
	broad, grit = p.clouds(p.place, 0.8, detail=5), p.clouds(p.place, 0.04)
	bare = p.span(p.clouds(p.place, 0.65, detail=5), 0.28 + gone * 0.3, 0.25 + gone * 0.3)
	streak = p.clouds(p.place, 0.1, (1, 1, 9))
	face = p.mix(p.mix(dark, base, p.span(broad, 0.25, 0.55)), dark, p.span(streak, 0.55, 0.75) * 0.6)
	straw = p.clouds(p.place, 0.03, (6, 1, 1))
	face = p.mix(face, p.mix(under, '#c09a62', p.span(straw, 0.5, 0.65)), bare)
	return face, broad * 0.02 + grit * 0.005 - bare * 0.03


def bone(p, base='#d9cdac', dark='#8b7552', pale='#f3ecd6'):
	broad, fine = p.clouds(p.lies, 0.35, (2, 1, 1), 4), p.clouds(p.lies, 0.03, (7, 1, 1), 3)
	crack = p.span(p.clouds(p.bent(p.lies, 0.2, 0.04), 0.05, (12, 1, 1), 2), 0.37, 0.31)
	face = p.ramp(broad * 0.7 + fine * 0.35, (0.28, dark), (0.5, base), (0.75, pale))
	return p.mix(face, dark, crack * 0.7), broad * 0.02 + fine * 0.006 - crack * 0.012


# ------------------------------------------------------------------ metal, clay


def iron(p, base='#5b5f68', dark='#2e3038', pale='#99a0aa', rust=0.4):
	broad, dent = p.clouds(p.place, 0.3, detail=4), p.clouds(p.place, 0.07)
	scratch = p.clouds(p.lies, 0.01, (24, 1, 1), 2)
	face = p.ramp(broad * 0.55 + dent * 0.3 + scratch * 0.22, (0.3, dark), (0.52, base), (0.72, pale))
	where = p.span(p.clouds(p.place, 0.16, detail=5, rough=0.7) + (1 - p.open(0.12, samples=2)) * 0.3, 0.78 - 0.4 * rust, 0.92 - 0.4 * rust)
	face = p.mix(face, p.ramp(p.clouds(p.place, 0.03), (0.3, '#5a2a16'), (0.6, '#a2552a'), (0.8, '#cf8443')), where * 0.9)
	return face, dent * 0.012 + broad * 0.01 + where * 0.004


def brass(p, base='#b8863a', dark='#5f3d1c', pale='#f4d98a', green=0.35):
	"""Brass or bronze, gone green in the hollows"""
	broad, fine = p.clouds(p.place, 0.22, detail=4), p.clouds(p.place, 0.03)
	face = p.ramp(broad * 0.75 + fine * 0.25, (0.28, dark), (0.5, base), (0.72, pale))
	where = p.span(p.clouds(p.place, 0.12, detail=5) + (1 - p.open(0.12, samples=2)) * 0.55, 0.85 - 0.4 * green, 1.0 - 0.4 * green)
	return p.mix(face, p.mix('#2f7f6c', '#7fc3a4', fine), where * 0.85), broad * 0.008 + where * 0.004


def clay(p, base='#b5623a', dark='#6f3524', pale='#dd9a63', glaze=None, band=None, glaze_to=0.5):
	"""Thrown on a wheel: rings round it; `glaze` run down from the lip to that share of its height, `band` a painted pattern"""
	broad, fine = p.clouds(p.place, 0.3, detail=4), p.clouds(p.place, 0.02)
	x, y, z = p.split(p.plainly)
	rings = p.clouds(p.join(0, 0, z), 0.03, detail=2)
	face = p.ramp(broad * 0.6 + rings * 0.3 + fine * 0.15, (0.28, dark), (0.52, base), (0.76, pale))
	height = rings * 0.008 + fine * 0.002
	tall = p.split(p.attribute('own'))[2]
	if band:
		turn = p.way_round(y, x)
		zig = p.size(p.part(turn * 1.9099) - 0.5) * 0.16
		on = p.span(p.size(tall - 0.56 - (zig - 0.04)), 0.035, 0.02)
		line = p.span(p.size(tall - 0.70), 0.022, 0.012)
		line = p.largest(line, p.span(p.size(tall - 0.42), 0.022, 0.012))
		face = p.mix(face, band, p.largest(on, line) * 0.92)
	if glaze:
		run = tall + (p.clouds(p.place, 0.09, (1, 1, 4)) - 0.5) * 0.5
		where = p.span(run, glaze_to, glaze_to + 0.05)
		shine = p.span(p.clouds(p.place, 0.18), 0.52, 0.7)
		face = p.mix(face, p.mix(glaze, tuple(min(1, c * 1.5 + 0.18) for c in rgb(glaze)), shine), where)
		height = height + where * 0.008
	return face, height


# ------------------------------------------------------------------ cloth, rope, hide


def woven(p, size=0.012):
	x, y, _ = p.split(p.plainly)
	return p.wave(x * (3.1416 / size)) * p.wave(y * (3.1416 / size)) * 0.5 + 0.5


def cloth(p, base='#a03a30', pale=None, stripe=None, stripe_wide=0.5, stripe_way='x', hem=None, wide=1.0, tall=1.0, torn=0.3, holes=0.25, dirt=0.4, sign=None, sign_colour='#f0dfb0'):
	"""
	A sheet `wide` by `tall`, its foot (y = `tall`) torn, worn through in holes; stripes of a second colour, a hem, and a sign
	(`SIGNS`) painted in its middle
	"""
	x, y, _ = p.split(p.plainly)
	broad, fine = p.clouds(p.lies, 0.35, detail=4), p.clouds(p.lies, 0.05, detail=3)
	thread = woven(p)
	face = p.mix(tuple(c * 0.62 for c in rgb(base)), pale or tuple(min(1, c * 1.22 + 0.04) for c in rgb(base)), p.span(broad, 0.3, 0.7))
	if stripe:
		run = x if stripe_way == 'x' else y
		face = p.mix(face, p.mix(tuple(c * 0.7 for c in rgb(stripe)), stripe, p.span(broad, 0.3, 0.65)), p.span(p.size(p.part(run / stripe_wide) - 0.5), 0.24, 0.26))
	ragged = (p.clouds(p.lies, 0.22, (0.7, 1, 1), 4, 0.6) - 0.5) * 2
	from_side = p.smallest(x, wide - x)
	if hem:
		face = p.mix(face, hem, p.span(p.smallest(from_side, y), 0.07 * wide, 0.055 * wide))
	if sign:
		mark = SIGNS[sign](p, (x / wide - 0.5) * 2, (y / tall - 0.42) * 2 * tall / wide)
		face = p.mix(face, p.mix(sign_colour, tuple(c * 0.75 for c in rgb(sign_colour)), broad), mark * p.span(fine, 0.24, 0.36))
	face = face * p.mix(0.86, 1.06, thread) * p.mix(0.86, 1.08, fine)
	stain = p.span(broad * 0.5 + (y / tall) ** 3 * 0.75, 0.55, 1.05)
	face = face * p.mix((1, 1, 1), (0.72, 0.60, 0.46), stain * dirt)
	foot = p.span(tall - y - tall * torn * (0.35 + ragged * 0.65), 0.0, 0.012)
	sides = p.span(from_side - wide * 0.05 * torn * (ragged + 0.2), 0.0, 0.01)
	hole = p.span(p.clouds(p.lies, 0.3, detail=3, rough=0.6), 0.20 + 0.14 * holes, 0.215 + 0.14 * holes)
	clear = p.smallest(p.smallest(foot, sides), hole) if torn or holes else 1.0
	return face, thread * 0.0012 + broad * 0.02, clear


def wing(p, base='#7a4fb0', dark='#36215c', pale='#dcb8f4', eye='#ffcf7a'):
	"""A moth's wing, x from its root to its rim, y from its top down: veins, dust, a pale edge and an eye on each half"""
	x, y, _ = p.split(p.plainly)
	dust = p.clouds(p.lies, 0.05, detail=3)
	broad = p.clouds(p.lies, 0.35, detail=3)
	vein = p.span(p.size(p.part(p.way_round(y - 0.45, x + 0.12) * 3.2) - 0.5), 0.05, 0.0)
	face = p.ramp(x * 0.8 + broad * 0.35, (0.2, dark), (0.55, base), (0.95, pale))
	band = p.span(p.size(x + (broad - 0.5) * 0.12 - 0.80), 0.045, 0.02)
	face = p.mix(face, dark, band * 0.8)
	for at, much in ((0.24, 0.105), (0.80, 0.08)):
		far = p.length(p.join(x - 0.55, (y - at) * 1.3, 0)) / much
		face = p.mix(face, dark, p.span(far, 1.3, 1.15))
		face = p.mix(face, eye, p.span(far, 1.0, 0.85))
		face = p.mix(face, dark, p.span(far, 0.5, 0.4))
	face = p.mix(face, dark, vein * 0.55) * p.mix(0.8, 1.15, dust)
	rim = p.span(x + (p.clouds(p.lies, 0.12) - 0.5) * 0.10, 0.985, 0.975)
	return face, dust * 0.006 + vein * 0.01, rim


def _ring(p, x, y, radius, thick, at=(0, 0)):
	far = p.length(p.join(x - at[0], y - at[1], 0))
	return p.span(p.size(far - radius), thick, thick * 0.72)


def _disc(p, x, y, radius, at=(0, 0)):
	return p.span(p.length(p.join(x - at[0], y - at[1], 0)), radius, radius * 0.93)


def sign_salt(p, x, y):
	"""The Brinehold's: a spiral shell under three points of a crown"""
	turn, far = p.way_round(y - 0.12, x), p.length(p.join(x, y - 0.12, 0))
	spiral = p.span(p.size(p.part(far * 5.2 - turn * 0.15915) - 0.5), 0.2, 0.28) * p.span(far, 0.5, 0.46)
	points = p.span(y + 0.42 + p.size(p.part(x * 1.5 + 0.5) - 0.5) * 0.7 - 0.12, 0.02, -0.02)
	crown = p.span(p.size(y + 0.55), 0.24, 0.22) * p.span(p.size(x), 0.5, 0.48)
	crown = crown * p.span(y + 0.80 - p.size(p.part(x * 2 + 0.5) - 0.5) * 0.62, -0.01, 0.03)
	return p.largest(spiral, crown)


def sign_kiln(p, x, y):
	"""The Coldforge's: a square kiln with a flame in its mouth"""
	house = p.span(p.largest(p.size(x) - 0.5, p.size(y - 0.05) - 0.5), 0.01, -0.01)
	mouth = p.span(p.length(p.join(x, p.largest(0.2 - y, 0) , 0)), 0.3, 0.27) * p.span(y, 0.42, 0.40)
	flame = p.span(p.length(p.join(x * 1.9, (y - 0.2) * (1.05 - 0.3 * y), 0)), 0.24, 0.2)
	smoke = p.span(p.size(x - 0.28 - p.wave(y * 9) * 0.05), 0.07, 0.05) * p.span(y, -0.45, -0.47) * p.span(y, -0.95, -0.92)
	return p.largest(p.largest(house * (1 - mouth), flame), smoke)


def sign_wind(p, x, y):
	"""The Windhollow's: three curls of wind round a feather"""
	made = 0.0
	for k, (cx, cy, r) in enumerate(((-0.22, -0.28, 0.24), (0.2, 0.02, 0.28), (-0.12, 0.38, 0.22))):
		ring = _ring(p, x, y, r, 0.055, (cx, cy))
		open_ = 1 - p.span(y - cy, 0.0, 0.03) * p.span((x - cx) * (1 if k % 2 else -1), 0.0, 0.04)
		tail = p.span(p.size(y - cy + r), 0.055, 0.04) * p.span(x * (1 if k % 2 else -1), 0.55, 0.5) * p.span((x - cx) * (-1 if k % 2 else 1), -0.02, 0.0)
		made = p.largest(made, p.largest(ring * open_, tail))
	return made


def sign_moth(p, x, y):
	"""The Mothveil's: a moth with a moon between its wings"""
	aside = p.size(x)
	upper = p.span(p.length(p.join((aside - 0.38) * 1.0, (y + 0.12 + aside * 0.25) * 1.7, 0)), 0.36, 0.33)
	lower = p.span(p.length(p.join((aside - 0.25) * 1.3, (y - 0.32) * 1.0, 0)), 0.26, 0.23)
	eye = _ring(p, aside, y, 0.11, 0.035, (0.42, -0.22))
	body = p.span(p.length(p.join(aside * 5, (y - 0.12) * 1.0, 0)), 0.42, 0.38)
	moon = _disc(p, x, y, 0.17, (0, -0.55)) * (1 - _disc(p, x, y, 0.15, (0.07, -0.6)))
	return p.largest(p.largest(p.largest(upper, lower) * (1 - eye), body), moon)


SIGNS = {'salt': sign_salt, 'kiln': sign_kiln, 'wind': sign_wind, 'moth': sign_moth}


def net(p, base='#8a7a58', mesh=0.16, thick=0.17, torn=0.2):
	"""A fisher's net: cords crossing, knots where they meet"""
	x, y, _ = p.split(p.bent(p.plainly, 0.4, 0.05))
	a, b = (x + y) / mesh, (x - y) / mesh
	cord_a, cord_b = p.size(p.part(a) - 0.5), p.size(p.part(b) - 0.5)
	near = p.smallest(cord_a, cord_b)
	knot = p.span(p.length(p.join(cord_a, cord_b, 0)), thick * 1.7, thick * 1.3)
	clear = p.largest(p.span(near, thick, thick * 0.6), knot)
	gone = p.span(p.clouds(p.lies, 0.5, detail=2), 0.2 + 0.15 * torn, 0.23 + 0.15 * torn)
	twist = p.wave((x * 1.0 + y * 2.0) * 160) * 0.5 + 0.5
	face = p.mix(tuple(c * 0.55 for c in rgb(base)), tuple(min(1, c * 1.3) for c in rgb(base)), twist * 0.5 + p.clouds(p.lies, 0.4) * 0.6)
	return face, near * -0.02, clear * gone


def ropes(p, base='#a98a5a', dark='#5d4528', twist=9.0):
	"""A rope laid of three strands (along x, round it)"""
	along, a, b = p.split(p.plainly)
	turn = p.way_round(b, a) * 0.4775 + along * twist
	strand = p.size(p.part(turn) - 0.5) * 2
	fibre = p.clouds(p.lies, 0.008, (5, 1, 1))
	face = p.mix(base, dark, p.span(strand, 0.45, 1.0)) * p.mix(0.75, 1.2, fibre)
	return face, (1 - strand * strand) * 0.012


def hide(p, base='#a5764c', dark='#5b3b27', pale='#d8b98c', painted=None, spots=0.0):
	broad, fine = p.clouds(p.place, 0.5, detail=5), p.clouds(p.place, 0.03)
	crease = p.span(p.cells(p.bent(p.place, 0.2, 0.1), 0.22, feature='DISTANCE_TO_EDGE'), 0.05, 0.0)
	face = p.ramp(broad * 0.85 + fine * 0.2, (0.3, dark), (0.5, base), (0.7, pale))
	if spots:
		face = p.mix(face, '#4a2d20', p.span(p.clouds(p.lies, 0.4, detail=2), 0.62 - spots * 0.12, 0.65 - spots * 0.12))
	if painted:
		x, y, _ = p.split(p.plainly)
		far = p.length(p.join(x, y, 0))
		mark = p.largest(p.span(p.size(far - 0.32), 0.05, 0.035), p.span(p.size(p.part(p.way_round(y, x) * 1.2732) - 0.5) - 0.32, 0.02, 0.06) * p.span(far, 0.56, 0.54) * p.span(far, 0.38, 0.4))
		mark = p.largest(mark, p.span(far, 0.13, 0.11))
		face = p.mix(face, painted, mark * p.span(fine, 0.25, 0.42) * 0.9)
	return p.mix(face, dark, crease * 0.45), broad * 0.02 + fine * 0.004 - crease * 0.008


def thatch(p, base='#b08d4c', dark='#5c4323', pale='#e2c983', green=0.0):
	"""Straw or reed in courses, down y"""
	x, y, _ = p.split(p.plainly)
	straw = p.clouds(p.lies, 0.02, (1, 16, 1), 2)
	broad = p.clouds(p.lies, 0.4, detail=3)
	course = p.part(y / 0.42 + (p.clouds(p.lies, 0.09, (1, 4, 1)) - 0.5) * 0.45)
	face = p.ramp(straw * 0.7 + broad * 0.35, (0.3, dark), (0.52, base), (0.74, pale))
	if p.close:
		# (as dark on the whole as it is with the shadows of its courses)
		course = 0.5
		face = face * 0.90
	else:
		face = p.mix(face, dark, p.span(course, 0.2, 0.0) * 0.8)
	if green:
		face = p.mix(face, '#66752f', p.span(broad, 0.62 - green * 0.2, 0.72 - green * 0.2) * 0.8)
	return face, course * 0.04 + straw * 0.012


def shingles(p, base='#6f6a66', dark='#3a3a40', pale='#a49c90', wide=0.26, high=0.24):
	"""Split boards or slates laid over each other, down y"""
	x, y, _ = p.split(p.plainly if p.close else p.bent(p.plainly, 0.3, 0.03))
	between, number = p.bricks(p.join(x, y), wide, high, 0.0 if p.close else 0.008, 0.3)
	between, row = (0.0, 0.5) if p.close else (between, p.part(y / high))
	grain = p.clouds(p.lies, 0.015, (1, 14, 1), 2)
	# (the surface has each one's own tone too: both whole would be a chequerboard)
	own = number * 0.26 + 0.145 + p.clouds(p.place, 1.1) * 0.12 - 0.06 if p.close else number * 0.55
	face = p.ramp(own + grain * 0.35 + p.clouds(p.place, 0.6) * 0.2, (0.25, dark), (0.52, base), (0.85, pale))
	face = p.mix(face, tuple(c * 0.4 for c in rgb(dark)), p.largest(between, p.span(row, 0.14, 0.0)) * 0.85)
	return face, row * 0.035 + grain * 0.006 - between * 0.015


# ------------------------------------------------------------------ what the sea and the woods grow


def shell(p, base='#e7c9a8', dark='#a4603f', pale='#fff3df', bands=9.0, ribs=0.0):
	"""Growth lines along x, ribs round it"""
	along, a, b = p.split(p.plainly)
	line = p.clouds(p.join(along * bands, 0, 0), 0.5, detail=3)
	fine = p.clouds(p.lies, 0.03)
	face = p.ramp(line * 0.9 + fine * 0.1, (0.32, dark), (0.5, base), (0.68, pale))
	height = line * 0.02
	if ribs:
		rib = p.wave(p.way_round(b, a) * ribs) * 0.5 + 0.5
		face = face * p.mix(0.72, 1.1, rib)
		height = height + rib * 0.02
	return face, height


def coral(p, base='#e0604f', dark='#8c2c3b', pale='#ffc3a0'):
	pore, number = p.cells(p.place, 0.055)
	broad = p.clouds(p.place, 0.3)
	up = p.split(p.plainly)[0]
	face = p.ramp(broad * 0.5 + p.span(up, 0.0, 0.9) * 0.45 + number * 0.12, (0.2, dark), (0.5, base), (0.85, pale))
	hole = p.span(pore, 0.3, 0.12)
	return p.mix(face, dark, hole * 0.6), pore * 0.02 + broad * 0.02


def leaf(p, base='#5d8a3a', dark='#2f5226', pale='#a9c85e', veins=7.0):
	"""A leaf along x, its rib in the middle, veins aside"""
	along, across, _ = p.split(p.plainly)
	aside = p.size(across)
	broad = p.clouds(p.lies, 0.25)
	vein = p.span(p.size(p.part(along * veins - aside * veins * 0.8) - 0.5), 0.42, 0.5)
	face = p.ramp(broad * 0.6 + p.span(aside, 0.0, 0.25) * 0.3, (0.2, dark), (0.5, base), (0.8, pale))
	rib = p.span(aside, 0.02, 0.008)
	return p.mix(face, pale, p.largest(rib, vein * 0.4) * 0.7), broad * 0.01 - vein * 0.004 + rib * 0.006


def cap(p, base='#7c4aa8', dark='#3d235f', pale='#d6a3ef', spots='#f6e3ff', spot=0.35):
	"""A mushroom's cap"""
	broad = p.clouds(p.place, 0.4, detail=4)
	dot, number = p.cells(p.bent(p.place, 0.2, 0.05), 0.34)
	where = p.span(dot, 0.32, 0.24) * p.span(number, 1 - spot, 1.02 - spot) * p.span(p.split(p.out)[2], 0.1, 0.3)
	face = p.ramp(broad, (0.28, dark), (0.5, base), (0.74, pale))
	return p.mix(face, spots, where * 0.9), broad * 0.02 + where * 0.025


def gills(p, base='#d9bfe6', dark='#6b4a86', count=60.0):
	x, y, _ = p.split(p.plainly)
	blade = p.wave(p.way_round(y, x) * count) * 0.5 + 0.5
	return p.mix(dark, base, blade) * p.mix(0.7, 1.1, p.clouds(p.place, 0.3)), blade * 0.02


def moss(p, dark='#333f28', base='#535f36', pale='#7b8050'):
	broad, tuft = p.clouds(p.place, 0.35, detail=4), p.clouds(p.place, 0.03, rough=0.7)
	return p.ramp(broad * 0.55 + tuft * 0.5, (0.32, dark), (0.52, base), (0.74, pale)), broad * 0.03 + tuft * 0.02


def fur(p, base='#8a6a48', dark='#4b3524', pale='#cdb288', belly=None, long=0.05):
	"""Hair or feathers lying along x; paler underneath"""
	hair = p.clouds(p.lies, long * 0.3, (6, 1, 1), 3)
	broad = p.clouds(p.place, long * 5)
	face = p.ramp(hair * 0.55 + broad * 0.5, (0.3, dark), (0.52, base), (0.74, pale))
	if belly:
		face = p.mix(face, p.mix(tuple(c * 0.75 for c in rgb(belly)), belly, hair), p.span(p.split(p.out)[2], -0.05, -0.45))
	return face, hair * long * 0.16


# ------------------------------------------------------------------ silk and what shines


def silk(p, base='#cfc3e6', dark='#7d6aa8', tall=3.0, wide=1.0, torn=0.5):
	"""Threads run together, hanging down y, open between, its foot in tails"""
	x, y, _ = p.split(p.bent(p.plainly, 0.6, 0.06))
	thread = p.clouds(p.lies, 0.03, (1, 30, 1), 2)
	broad = p.clouds(p.lies, 0.22, (1, 5, 1), 3)
	face = p.ramp(thread * 0.6 + broad * 0.5, (0.3, dark), (0.54, base), (0.78, '#fffaff'))
	open_ = p.span(broad + thread * 0.25, 0.44, 0.47)
	tail = p.span(tall - y - tall * torn * p.clouds(p.lies, 0.12, (1, 40, 1), 2) * 1.6 + tall * torn * 0.35, 0.0, 0.02)
	return face, thread * 0.01 + broad * 0.02, p.smallest(open_, tail)


def web(p, base='#e9e4f7', spokes=16.0, rings=0.17, wide=3.0):
	"""A spider's web round the middle of its sheet"""
	x, y, _ = p.split(p.plainly)
	x, y = x - wide / 2, y - wide / 2
	far, turn = p.length(p.join(x, y, 0)), p.way_round(y, x)
	of = p.size(p.part(turn * spokes / 6.28318) - 0.5)
	spoke = p.span((0.5 - of) * far * 6.28318 / spokes, 0.022, 0.014)
	sagged = far + (0.25 - of * of) * far * 0.22
	ring = p.span(p.size(p.part(sagged / rings + p.clouds(p.lies, 0.8) * 0.5) - 0.5) * rings, 0.016, 0.010) * p.span(far, wide * 0.47, wide * 0.45)
	drop = p.span(p.cells(p.lies, 0.11)[0], 0.16, 0.1)
	whole = p.span(p.clouds(p.lies, 0.7), 0.27, 0.3)
	return p.mix(base, '#ffffff', drop), drop * 0.01, p.largest(spoke, ring * whole) * p.span(far, wide * 0.5, wide * 0.49)


def cocoon(p, base='#d9cdf0', dark='#8d78b8', light='#ffb8d9', heart=0.5):
	"""Wound silk with something alight in it: brighter in the middle"""
	along, a, b = p.split(p.plainly)
	turn = p.way_round(b, a)
	wind = p.clouds(p.join(turn * 0.12, along * 2.4 + turn * 0.13, 0), 0.05, (5, 1, 1), 3)
	cross = p.clouds(p.join(turn * 0.12, along * 2.4 - turn * 0.17, 5), 0.05, (5, 1, 1), 3)
	thread = p.largest(wind, cross)
	middle = p.span(p.size(p.split(p.attribute('own'))[2] - heart), 0.5, 0.05)
	face = p.mix(p.ramp(thread, (0.4, dark), (0.58, base), (0.74, '#ffffff')), light, middle * p.span(thread, 0.66, 0.45) * 0.85)
	return face, thread * 0.03, None, middle * p.span(thread, 0.8, 0.45)


def lamp(p, light='#ffc65a', edge='#d9762a'):
	"""Glass or paper with a flame behind it"""
	middle = p.span(p.size(p.split(p.attribute('own'))[2] - 0.45), 0.62, 0.05)
	face = p.mix(edge, p.mix(light, '#fff6d8', middle * 0.7), middle * 0.85 + 0.15)
	return face, 0.0, None, 1.0


def ember(p, dark='#2a1a18', low='#c23a12', high='#ffc24a'):
	"""Coals"""
	lump, number = p.cells(p.place, 0.09)
	heat = p.span(p.clouds(p.place, 0.22), 0.36, 0.66) * p.span(lump, 0.15, 0.6)
	return p.ramp(heat + number * 0.08, (0.12, dark), (0.45, low), (0.85, high)), lump * -0.03, None, p.span(heat, 0.15, 0.6)


def lava(p, base='#3a3236', dark='#1d191d', pale='#6b5c5c', size=0.9, low='#d2430f', high='#ffd25e'):
	"""Black rock with fire in its cracks"""
	at = p.bent(p.place, 0.35 * size, 0.3 * size)
	edge = p.cells(at, 0.62 * size, feature='DISTANCE_TO_EDGE')
	small = p.cells(at, 0.25 * size, feature='DISTANCE_TO_EDGE')
	where = p.span(p.clouds(p.place, 0.9 * size), 0.40, 0.56)
	crack = p.largest(p.span(edge, 0.09, 0.015) * where, p.span(small, 0.05, 0.01) * p.span(where, 0.7, 1.0) * 0.8)
	broad, grit = p.clouds(p.place, 0.5 * size, detail=4), p.clouds(p.place, 0.05 * size)
	face = p.ramp(broad * 0.7 + grit * 0.35, (0.3, dark), (0.52, base), (0.76, pale))
	halo = p.span(edge, 0.2, 0.0) * where
	face = p.mix(p.mix(face, '#7c2a16', halo * 0.55), p.ramp(crack, (0.1, low), (0.8, high)), p.span(crack, 0.05, 0.3))
	return face, broad * 0.04 + grit * 0.012 - p.span(edge, 0.12, 0.0) * 0.06, None, crack


def carved(p, sign='salt', light='#7fd8e6', at=3.6, size=1.3, bands=(), base='#85847f', dark='#4d5058', pale='#b9b3a2', scale=1.0):
	"""
	Rock with a people's sign cut into its front (-y), `at` metres up, `size` from its middle to its edge, a ring round it, and bands of
	marks cut all round at the heights `bands`; light stands in the cuts. It lies as it stands: x across, z up
	"""
	face, height = stone(p, base, dark, pale, scale, 0.6)
	x, y, z = p.split(p.plainly)
	front = p.span(p.split(p.out)[1], -0.45, -0.7)
	across, up = x / size, (at - z) / size
	far = p.length(p.join(across, up, 0))
	ring = p.span(p.size(far - 1.12), 0.05, 0.03)
	cut = p.largest(SIGNS[sign](p, across * 1.05, up * 1.05), ring) * front
	for band in bands:
		here = p.size(z - band)
		lines = p.span(p.size(here - 0.17), 0.028, 0.014)
		round_ = p.way_round(y, x) / 6.2832 * 26
		tooth = p.size(p.part(round_) - 0.5) * 0.5 + (z - band) * 1.0
		cut = p.largest(cut, p.largest(lines, p.span(p.size(tooth - 0.125), 0.055, 0.03) * p.span(here, 0.125, 0.11)))
	worn = p.span(p.clouds(p.place, 0.5, detail=4), 0.3, 0.55)
	face = p.mix(face, p.mix(light, '#ffffff', 0.2), cut * p.mix(0.35, 1.0, worn))
	return face, height + cut * -0.07, None, cut * worn


def glowcap(p, base='#4a5fc0', light='#9ff3ff', dark='#232a63'):
	"""A mushroom alight from inside: its rim and its spots"""
	tall = p.split(p.attribute('own'))[2]
	broad = p.clouds(p.place, 0.25, detail=4)
	dot, number = p.cells(p.bent(p.place, 0.15, 0.04), 0.2)
	spot = p.span(dot, 0.34, 0.2) * p.span(number, 0.45, 0.5)
	rim = p.span(tall, 0.45, 0.05)
	glow = p.largest(spot, rim * p.mix(0.5, 1.0, broad))
	return p.mix(p.ramp(broad, (0.3, dark), (0.7, base)), light, glow), broad * 0.02 + spot * 0.012, None, glow


# ------------------------------------------------------------------ water (sea.py says of each point its light, in `lies`, and its foam, as `ends`)


def _foam(p):
	"""Where foam lies, drawn out down the wave: a lace of it, in streaks"""
	at = p.bent(p.lies * (1, 1, 0), 1.6, 0.5)
	streak = p.clouds(at, 0.34, (9, 1, 1), 4)
	broad = p.clouds(at, 1.5, (3.2, 1, 1), 3)
	large = p.span(p.cells(at, 0.8, (6.5, 1, 1), 'DISTANCE_TO_EDGE'), 0.13, 0.02)
	small = p.span(p.cells(p.bent(at, 0.4, 0.16), 0.3, (4.0, 1, 1), 'DISTANCE_TO_EDGE'), 0.16, 0.03)
	return streak, broad, streak * 0.62 + broad * 0.38 + large * p.span(streak, 0.42, 0.6) * 0.18 + small * p.span(broad, 0.45, 0.6) * 0.12


def sea(p, deep='#0b3346', base='#13666f', clear='#38c79a', bright='#8ff2b2', foam='#f2fbf8', shade='#8fbfca'):
	"""A wave's skin: dark at the foot, green where light comes through it, foam drawn up it in streaks"""
	_, _, light = p.split(p.plainly)
	streak, broad, lies = _foam(p)
	white = p.span(lies + p.cut * 0.62, 0.92, 1.06)
	thin = p.span(lies + p.cut * 0.62, 0.72, 0.98) * (1 - white)
	through = light + (streak - 0.5) * 0.35 + (broad - 0.5) * 0.3
	water = p.ramp(through, (0.05, deep), (0.32, base), (0.66, clear), (0.98, bright))
	water = p.mix(water, p.mix(water, shade, 0.6), thin)
	face = p.mix(water, p.mix(shade, foam, p.span(streak * 0.6 + broad * 0.4, 0.36, 0.56)), white)
	return face, streak * 0.10 + white * 0.07, None, p.largest(p.span(light, 0.3, 0.95) * 0.9 * (1 - white), white * 0.35)


def spume(p, foam='#f6fdfb', shade='#a3cbd3'):
	"""White water in rags: whole where its foam is 1, gone where it is 0"""
	streak, broad, lies = _foam(p)
	fine = p.clouds(p.lies, 0.09, (2, 1, 1), 2)
	face = p.mix(shade, foam, p.span(streak * 0.5 + broad * 0.3 + fine * 0.3, 0.4, 0.62))
	return face, streak * 0.06, p.span(lies + fine * 0.12 + p.cut * 0.75, 0.94, 0.98), 0.6


def froth(p, foam='#fbfffe', shade='#c3e0e4'):
	"""Foam in heaps and flying drops: bubbles, bluish where it turns away"""
	bubble, _ = p.cells(p.lies, 0.13)
	broad = p.clouds(p.lies, 0.4)
	up = p.split(p.out)[2]
	face = p.mix(shade, foam, p.span(up * 0.35 + broad * 0.7 - bubble * 0.25, 0.05, 0.5))
	return face, broad * 0.05 - bubble * 0.03, None, 0.6


# ------------------------------------------------------------------ plain


def plain(p, base='#888888', dark=None, pale=None, size=0.3, grain=(1, 1, 1), relief=0.01):
	"""Anything with patches of light and dark: ash, snow, wax, tar, paper"""
	broad, fine = p.clouds(p.lies, size, grain, 4), p.clouds(p.lies, size * 0.12, grain)
	dark = dark or tuple(c * 0.68 for c in rgb(base))
	pale = pale or tuple(min(1, c * 1.2 + 0.05) for c in rgb(base))
	face = p.ramp(broad * 0.75 + fine * 0.3, (0.3, dark), (0.52, base), (0.76, pale))
	return face * p.mix(0.9, 1.06, p.own), broad * relief * 2 + fine * relief


KINDS = {
	each.__name__: each
	for each in (
		wood, bark, stone, masonry, brick, plaster, bone, iron, brass, clay, cloth, wing, net, hide, thatch, shingles, shell, coral, leaf, cap, gills, moss,
		fur, silk, web, cocoon, lamp, ember, lava, glowcap, carved, sea, spume, froth, plain,
	)
}
KINDS['rope'] = ropes


def material(paint, reach, close=False):
	"""
	The paint as a material that can be baked: its outputs by name (`colour`, `clear`, `glow`), of which one is connected at a time. `close`: a
	surface that repeats is laid over it (`close.py`), its joints and courses left to that
	"""
	made = bpy.data.materials.new(paint.kind)
	made.use_nodes = True
	made.node_tree.nodes.clear()
	brush = Brush(made)
	brush.close = close
	said = [*KINDS[paint.kind](brush, **paint.numbers), None, None][:4]
	colour, height, clear, glow = said
	colour = colour * brush.attribute('tint', 'Color')
	colour, height = weathered(brush, colour, height, paint.over)
	shaded = lit(brush, colour, height, reach, paint.wear)
	if glow is not None:
		shaded = brush.mix(shaded, colour, glow)
	picture = brush.node('ShaderNodeTexImage')
	light = brush.node('ShaderNodeEmission')
	end = brush.node('ShaderNodeOutputMaterial')
	made.node_tree.links.new(light.outputs[0], end.inputs[0])
	made.node_tree.nodes.active = picture
	outputs = {'colour': shaded, 'clear': 1.0 if clear is None else clear, 'glow': 0.0 if glow is None else glow}

	def show(name, image):
		picture.image = image
		for link in list(light.inputs['Color'].links):
			made.node_tree.links.remove(link)
		brush.give(light.inputs['Color'], outputs[name])

	return made, show
