"""
What things are made of, painted. A *stuff* is a function of the texels it covers (`Texels`): it lays colours over one another, says what stands
up (`high`, in metres: it is lit in the paint and written to the relief the client lights) and what shines by itself (`glow`). It paints by where
a texel is on its part (`own`) and in the building (`at`), never by where it is on the picture, so nothing repeats and no seam shows.

The stuffs that every race may take are here (`wood`, `stone`, `brick`, `plaster`, `metal`, `cloth`, `rope`, `leather`, `bark`, `bone`,
`glass`, `glow`, `water`, …), each a maker that gives a stuff: `wood('#7a5636', worn=.6)`. A race writes its own beside its buildings, the same way:

  @stuff
  def scales(t, colour, size=.12):
      near, edge, which = t.cells(size)
      t.lay(colour); t.lay(darker(colour), .6 * which); t.raise_(.01 * (1 - near))

  b.put(shape, scales('#2f7f86'))

`@stuff` makes the function a maker: called without its texels it gives the stuff.
"""
import functools
import math
import numpy as np
from brush import ease, mix, rgb, span
from shape import noise, unit


def stuff(paint):
	"""A painting made a maker: `paint(t, …)` is called later with the texels, with what the maker is given now"""
	@functools.wraps(paint)
	def maker(*given, shine=False, **more):
		def made(t):
			paint(t, *given, **more)
		made.name = paint.__name__
		# (what is wet, polished or glazed: drawn with highlights, as the material `gloss`)
		made.shine = shine
		return made
	return maker


def darker(colour, by=0.55):
	"""In shadow: darker, colder, no less coloured"""
	return np.clip(rgb(colour) * by * np.array((0.92, 0.94, 1.18), 'f4'), 0, 1)


def lighter(colour, by=1.35):
	"""In the sun: lighter and warmer"""
	return np.clip(rgb(colour) * by * np.array((1.04, 1.0, 0.92), 'f4') + 0.03, 0, 1)


class Texels:
	"""
	Every texel of one stuff, each a row: `at` where it is in the building, `out` its way out, `own` where it is on its part as that
	was made, `part` a number of its part's own (0 to 1), `sky` how much of the sky it sees, `hollow` how deep in a corner it lies, `edge` how
	near an edge that stands out, `texel` how big it is in metres. `colour`, `high`, `glow` are what is painted
	"""
	def __init__(self, **known):
		self.__dict__.update(known)
		many = len(self.at)
		self.colour = np.full((many, 3), 0.5, 'f4')
		self.high = np.zeros(many, 'f4')
		self.glow = np.zeros((many, 3), 'f4')
		self.metal = np.zeros(many, 'f4')
		# (how much of a brush goes over it: less for what is drawn finely)
		self.crisp = np.zeros(many, 'f4')
		self.x, self.y, self.z = self.own.T

	# ---- colour
	def lay(self, colour, much=1.0, how='mix'):
		"""A colour over what is there: `mix`, `times` (a shade) or `light` (added as light)"""
		c = rgb(colour) if isinstance(colour, (str, tuple, list)) else np.asarray(colour, 'f4')
		k = np.asarray(much, 'f4')
		k = np.clip(k, 0, 1)[..., None] if k.ndim else np.clip(k, 0, 1)
		if how == 'mix':
			self.colour = mix(self.colour, c, k)
		elif how == 'times':
			self.colour = self.colour * mix(1.0, c, k)
		else:
			self.colour = 1 - (1 - self.colour) * (1 - c * k)
		return self

	def raise_(self, by, much=1.0):
		"""Stands up by so many metres (down: less than nothing)"""
		self.high = self.high + np.asarray(by, 'f4') * much
		return self

	def shine(self, colour, much=1.0):
		"""Gives light of its own"""
		k = np.asarray(much, 'f4')
		self.glow = np.maximum(self.glow, rgb(colour) * (k[..., None] if k.ndim else k))
		return self

	# ---- patterns, 0 to 1
	def clouds(self, size, seed=0, octaves=3, of='own', apart=True):
		"""`size` across: a number, or one an axis. `apart`: other clouds on each part"""
		where = self.own if of == 'own' else self.at
		if apart and of == 'own':
			where = where + np.floor(self.part * 997)[:, None] * 1.37
		return noise(where, size, seed, octaves)

	def veins(self, size, wide=0.06, seed=0, of='own', octaves=3):
		"""Thin lines wandering through it: cracks, the veins of a stone"""
		return np.exp(-((self.clouds(size, seed, octaves, of) - 0.5) / wide) ** 2)

	def cells(self, size, seed=0, of='own', loose=0.8):
		"""
		It cut into cells about `size` across (a number, or one an axis): how far each texel is from its cell's middle (0 to about 1), how
		near it is to the edge between two (1 on it, 0 a fifth of a cell away), and a number of the cell's own
		"""
		where = (self.own if of == 'own' else self.at) / np.asarray(size, 'f4')
		where = (where + np.array((31.7, 17.3, 43.1)) + seed * 7.7).astype('f4')
		low = np.floor(where).astype('i4')
		first = np.full(len(where), 9.0, 'f4')
		second = first.copy()
		which = np.zeros(len(where), 'f4')
		for i in (-1, 0, 1):
			for j in (-1, 0, 1):
				for k in (-1, 0, 1):
					cell = low + np.array((i, j, k), 'i4')
					mixed = (cell[:, 0] * 73856093) ^ (cell[:, 1] * 19349663) ^ (cell[:, 2] * 83492791)
					spots = np.stack([((mixed >> shift) & 1023) / 1023 for shift in (0, 7, 14)], -1).astype('f4')
					far = np.linalg.norm(cell + 0.5 + (spots - 0.5) * loose - where, axis=1)
					nearer = far < first
					second = np.where(nearer, first, np.minimum(second, far))
					which = np.where(nearer, spots[:, 0] * 0.6 + spots[:, 2] * 0.4, which)
					first = np.where(nearer, far, first)
		return first, np.clip(1 - (second - first) / 0.2, 0, 1), which

	def bands(self, along, every, wide, wobble=0.0, seed=0):
		"""Lines across `along` (an array, metres), one each `every`: how much of one is here, and which it is"""
		where = along + (self.clouds(every * 2.5, seed) - 0.5) * wobble
		step = np.floor(where / every)
		off = np.abs(where / every - step - 0.5)
		return 1 - span(off * every, wide / 2, wide / 2 + self.texel * 1.5), step

	def up(self):
		"""How much it faces the sky: 1 a roof, 0 a wall or less"""
		return np.clip(self.out[:, 2], 0, 1)

	# ---- what happens to everything
	def weathered(self, dirt='#4a4334', much=0.5, moss=None, mossy=0.5, foot=0.9):
		"""What time does: dirt in the corners and up from the ground (`foot`: how high), something growing where it lies flat and still"""
		low = np.exp(-np.maximum(self.at[:, 2], 0) / max(foot, 0.01) * 1.6)
		grime = self.clouds(0.35, 41, 3, 'at')
		self.lay(darker(dirt, 0.9), np.clip(self.hollow * 0.8 + low * 0.7 * span(grime, 0.25, 0.7), 0, 1) * much)
		if moss is not None:
			where = span(self.clouds(0.28, 47, 4, 'at') + self.up() * 0.35 + self.hollow * 0.3 + low * 0.25, 0.72, 0.92) * mossy
			tone = self.clouds(0.05, 48, 2, 'at')[:, None]
			self.lay(mix(darker(moss, 0.7), lighter(moss, 1.2), tone), where)
			self.raise_(0.008 * where * (0.6 + tone[:, 0]))
		return self

	def worn(self, colour, much=0.6, rough=0.7):
		"""Its edges rubbed to a lighter colour, here more and there less"""
		where = self.edge * mix(1.0, span(self.clouds(0.12, 51, 2), 0.3, 0.65), rough)
		return self.lay(colour, where * much)

	def streaked(self, colour, much=0.5, size=0.12, long=0.9, seed=61):
		"""What has run down it: rust, salt, soot, green under a gutter"""
		runs = noise(self.at, (size, size, long), seed, 3)
		return self.lay(colour, span(runs, 0.52, 0.78) * (1 - self.up()) * much)


# ---------------------------------------------------------------- the light painted in

KEY = unit(np.array((-0.24, -0.36, 0.86), 'f4'))


def light(colour, out, at, sky, hollow, edge, metal, slope, tall):
	"""The colours as the folk's are lit (`brush.Card.lit`): a soft key from over the left shoulder, cold in the shade, warm in the light, the foot darker"""
	face = np.clip((slope @ KEY) * 0.5 + 0.5, 0, 1)
	rise = mix(0.86, 1.10, span(at[:, 2] / tall, 0.0, 0.85))
	form = mix(0.66, 1.17, ease(face)) * rise
	bright = slope[:, 2] * 0.8 + slope[:, 0] * 0.25 - slope[:, 1] * 0.28 + (noise(at, 0.4, 5, 2) - 0.5) * 0.5
	mirrored = np.interp(bright, (-1, -0.35, -0.02, 0.12, 0.34, 0.52, 0.66, 1), (0.46, 0.38, 0.42, 0.78, 0.92, 1.42, 1.02, 1.12)).astype('f4')
	form = mix(form, form * 0.45 + mirrored * 0.62 * rise, metal)
	dark = mix(0.50, 1.0, ease(np.clip((sky - 0.06) / 0.62, 0, 1))) * mix(1.0, 0.60, hollow)
	lit = (form * dark)[:, None]
	cold, warm = np.array((0.80, 0.85, 1.12), 'f4'), np.array((1.07, 1.01, 0.92), 'f4')
	c = colour * lit * mix(cold, warm, ease((lit - 0.35) / 0.75))
	c = c + (edge * np.clip(face, 0, 1) * mix(0.10, 0.35, metal) * dark)[:, None] * mix(colour, 1.0, 0.4)
	c = np.maximum(c, 0) ** 0.86 * 1.04
	top = c.max(-1, keepdims=True)
	c = c * np.where(top > 0.74, (0.74 + 0.25 * np.tanh((top - 0.74) / 0.30)) / np.maximum(top, 1e-6), 1)
	# (nothing lost in the dark: what is near black is lifted with its own colour in it)
	c = np.clip(c, 0, 1)
	grey = (c @ np.array((0.3, 0.59, 0.11), 'f4'))[:, None]
	own = colour / np.maximum(colour.max(-1, keepdims=True), 0.05)
	return np.clip(c + 0.10 * np.exp(-grey / 0.16) * mix(own, np.array((0.80, 0.90, 1.0), 'f4'), 0.45), 0, 1)


# ---------------------------------------------------------------- stuffs for everyone

def _tone(t, much):
	"""Each part a little lighter or darker than the next"""
	t.lay((1 + (t.part[:, None] - 0.5) * 2 * much).astype('f4'), 1, 'times')


@stuff
def wood(t, colour='#7a5636', worn=0.6, grain=1.0, along='x', wet=0.0, moss=None):
	"""Its grain runs `along` its part's x, y or z"""
	long = {'x': (0.55, 0.035, 0.035), 'y': (0.035, 0.55, 0.035), 'z': (0.035, 0.035, 0.55)}[along]
	rings = t.clouds(long, 1, 3)
	fine = t.clouds(tuple(size * 0.35 for size in long), 2, 2)
	t.lay(colour)
	t.lay(lighter(colour, 1.3), span(rings, 0.55, 0.85) * 0.6)
	t.lay(darker(colour, 0.5), span(1 - rings, 0.55, 0.8) * 0.75 * grain)
	t.lay(darker(colour, 0.32), span(fine, 0.66, 0.78) * 0.6 * grain)
	t.raise_(-0.007 * span(fine, 0.62, 0.8) * grain - 0.004 * span(1 - rings, 0.5, 0.8))
	_tone(t, 0.18)
	t.lay(darker(colour, 0.45), t.hollow * 0.6)
	t.worn(lighter(colour, 1.6), worn)
	if wet:
		t.lay(darker(colour, 0.5), span(t.clouds(0.5, 6, 2, 'at') - t.at[:, 2] * 0.12, 0.35, 0.6) * wet)
	t.weathered(much=0.4, moss=moss)


@stuff
def stone(t, colour='#8b8d8a', second=None, rough=1.0, worn=0.7, moss=None, dirt='#4a4334', cracked=0.6):
	"""Hewn or broken: patches of two tones, pits, cracks, its edges pale"""
	second = rgb(second) if second is not None else darker(colour, 0.72)
	big, small, pits = t.clouds(0.45, 1, 3, 'at'), t.clouds(0.11, 2, 3), t.clouds(0.035, 3, 2)
	t.lay(colour)
	t.lay(second, span(big, 0.42, 0.68) * 0.7)
	t.lay(lighter(colour, 1.22), span(small, 0.55, 0.8) * 0.5)
	t.lay(darker(colour, 0.6), span(1 - small, 0.58, 0.8) * 0.45)
	t.raise_((small - 0.5) * 0.030 * rough + (pits - 0.5) * 0.010 * rough)
	line = t.veins(0.5, 0.012, 4) * span(t.clouds(0.6, 8, 1), 0.52, 0.66) * cracked
	t.lay(darker(colour, 0.35), line * 0.85)
	t.raise_(-0.018 * line)
	_tone(t, 0.13)
	t.lay(darker(colour, 0.42), t.hollow * 0.55)
	t.worn(lighter(colour, 1.5), worn)
	t.weathered(dirt, 0.45, moss)


@stuff
def plaster(t, colour='#d8c39a', second=None, fallen=None, worn=0.4, moss=None):
	"""Laid on by hand: strokes of the trowel, cracks. `fallen`: the colour of what is under it, seen where it has come off"""
	stroke = t.clouds((0.30, 0.30, 0.09), 1, 3)
	t.lay(colour)
	t.lay(rgb(second) if second is not None else darker(colour, 0.78), span(t.clouds(0.5, 2, 3, 'at'), 0.45, 0.75) * 0.6)
	t.lay(lighter(colour, 1.18), span(stroke, 0.55, 0.8) * 0.5)
	t.raise_((stroke - 0.5) * 0.016)
	line = t.veins(0.4, 0.014, 3) * span(t.clouds(0.7, 9, 1), 0.56, 0.7)
	t.lay(darker(colour, 0.45), line * 0.7)
	t.raise_(-0.010 * line)
	if fallen is not None:
		gone = span(t.clouds(0.55, 5, 3, 'at') + t.edge * 0.12, 0.66, 0.68)
		t.lay(fallen, gone)
		t.lay(darker(fallen, 0.6), gone * span(t.clouds(0.06, 6, 2), 0.5, 0.8))
		t.raise_(-0.02 * gone)
	t.worn(lighter(colour, 1.3), worn)
	t.weathered(much=0.5, moss=moss)


@stuff
def brick(t, colour='#a5472e', joint='#5a4a42', long=0.34, high=0.14, uneven=0.35, sooty=0.0, along='x'):
	"""Courses laid along its part's x (or round it), one over another up its z (or along it)"""
	across = t.x + t.y if along == 'x' else t.y
	row = np.floor(t.z / high)
	shift = (row % 2) * 0.5
	column = np.floor(across / long + shift)
	u, v = (across / long + shift - column) * long, (t.z / high - row) * high
	inside = np.minimum(np.minimum(u, long - u), np.minimum(v, high - v)) + (t.clouds(0.07, 1, 2) - 0.5) * 0.02
	face = span(inside, 0.008, 0.026)
	own = np.sin(row * 12.9898 + column * 78.233 + np.floor(t.part * 99)) * 43758.5453
	own = (own - np.floor(own)).astype('f4')
	t.lay(joint)
	tone = colour * 1 if not isinstance(colour, str) else rgb(colour)
	each = tone * (1 + (own[:, None] - 0.5) * 2 * uneven)
	each = mix(each, darker(tone, 0.5), (own > 0.86)[:, None] * 0.6)
	t.lay(np.clip(each, 0, 1), face)
	spots = t.clouds(0.06, 4, 3)
	t.lay(darker(tone, 0.55), face * span(spots, 0.55, 0.8) * 0.5)
	t.lay(lighter(tone, 1.35), face * span(1 - spots, 0.6, 0.85) * 0.4)
	t.raise_(0.020 * face + (own - 0.5) * 0.010 * face + (spots - 0.5) * 0.006)
	t.worn(lighter(tone, 1.45), 0.5)
	if sooty:
		t.lay('#2a2430', span(t.clouds(0.5, 6, 3, 'at'), 0.35, 0.7) * sooty)
	t.weathered(much=0.4)


@stuff
def metal(t, colour='#b98a45', worn=0.7, rust=0.0, dark=None, hammered=0.5):
	"""Plate, bands and fittings: `rust` runs from its corners (or green, from copper: `dark`)"""
	dark = rgb(dark) if dark is not None else darker(colour, 0.5)
	patch, dents = t.clouds(0.16, 1, 3), t.clouds(0.055, 2, 1)
	t.lay(colour)
	t.metal[:] = 0.75
	t.lay(dark, span(patch, 0.45, 0.8) * 0.65)
	t.lay(lighter(colour, 1.45), span(1 - patch, 0.6, 0.85) * 0.5)
	t.raise_((dents - 0.5) * 0.012 * hammered)
	t.lay(dark, t.hollow * 0.7)
	t.worn(lighter(colour, 1.75), worn)
	if rust:
		where = np.clip(span(t.clouds(0.14, 5, 4), 0.62 - rust * 0.3, 0.75) + t.hollow * rust, 0, 1) * rust
		t.lay('#8a4526' if dark is None else dark, where * 0.8)
		t.metal *= 1 - where * 0.7
		t.streaked('#6d3a22', rust * 0.5)


@stuff
def cloth(t, colour='#c9b68f', weave=0.5, stripe=None, stripes=0.0, hem=None, worn=0.3, faded=0.4, long=None):
	"""
	Woven: its thread, the light and dark of its folds. `stripe`: a second colour in bands `stripes` wide across it; `hem`: another along its
	edges. For the owner's colour paint it grey (`OWNER`): only its lightness is kept
	"""
	folds, patch = t.clouds((0.07, 0.07, 0.8), 1, 2), t.clouds(0.4, 2, 3)
	t.lay(colour)
	if stripe is not None:
		where, _ = t.bands(t.x, stripes * 2, stripes)
		t.lay(stripe, where * 0.95)
	t.lay(darker(colour, 0.62), span(folds, 0.5, 0.85) * 0.55, 'mix')
	t.lay(lighter(colour, 1.2), span(1 - folds, 0.55, 0.85) * 0.45)
	t.lay(lighter(colour, 1.25), span(patch, 0.55, 0.8) * faded * 0.6)
	thread = np.sin(t.x * 330) * np.sin(t.z * 330)
	t.lay((1 + thread * 0.07 * weave)[:, None], 1, 'times')
	t.raise_((folds - 0.5) * 0.016 + thread * 0.0012 * weave)
	if hem is not None:
		t.lay(hem, t.edge * 0.9)
	t.worn(darker(colour, 0.5), worn)
	t.lay(darker(colour, 0.45), t.hollow * 0.5)
	t.crisp[:] = 0.4


OWNER = '#c8c8c8'


@stuff
def rope(t, colour='#b2925c', strands=0.045):
	"""For `rope` and any tube: strands laid round it"""
	turn = t.z / strands + t.x / max(float(np.abs(t.x).max()), 1e-3) * 2
	groove = np.abs((turn - np.floor(turn)) * 2 - 1)
	t.lay(colour)
	t.lay(darker(colour, 0.38), span(groove, 0.6, 1.0) * 0.9)
	t.lay(lighter(colour, 1.3), span(1 - groove, 0.6, 1.0) * 0.55)
	t.raise_(0.010 * (1 - groove ** 2))
	t.lay(darker(colour, 0.6), span(t.clouds(0.2, 1, 2), 0.5, 0.8) * 0.4)


@stuff
def leather(t, colour='#7a4d30', worn=0.7, hair=0.0, patched=0.3):
	"""Hide: creases, stains, worn pale where it is stretched. `hair`: short, all one way"""
	stain, crease = t.clouds(0.5, 1, 3, 'at'), t.veins(0.12, 0.05, 2)
	t.lay(colour)
	t.lay(darker(colour, 0.6), span(stain, 0.45, 0.75) * patched * 2)
	t.lay(lighter(colour, 1.35), span(t.clouds(0.18, 4, 3), 0.55, 0.85) * 0.5)
	t.lay(darker(colour, 0.45), crease * 0.35)
	t.raise_(-0.006 * crease + (t.clouds(0.09, 5, 2) - 0.5) * 0.010)
	if hair:
		tuft = t.clouds((0.02, 0.02, 0.14), 6, 2)
		t.lay(darker(colour, 0.5), span(tuft, 0.55, 0.8) * hair)
		t.lay(lighter(colour, 1.4), span(1 - tuft, 0.58, 0.8) * hair * 0.7)
		t.raise_((tuft - 0.5) * 0.016 * hair)
	t.lay(darker(colour, 0.4), t.hollow * 0.6)
	t.worn(lighter(colour, 1.6), worn)


@stuff
def bark(t, colour='#5d4636', second='#8a7a5c', deep=1.0, moss=None, along='z'):
	"""Of a living or a dead tree: plates and the furrows between, along its part's z"""
	size = (0.075, 0.075, 0.34) if along == 'z' else (0.34, 0.075, 0.075)
	ridge = np.abs(t.clouds(size, 1, 3) - 0.5) * 2
	fine = t.clouds(tuple(s * 0.4 for s in size), 2, 2)
	t.lay(colour)
	t.lay(second, span(ridge, 0.22, 0.6) * 0.75)
	t.lay(darker(colour, 0.35), span(1 - ridge, 0.80, 0.97) * 0.9)
	t.lay(darker(colour, 0.6), span(fine, 0.6, 0.8) * 0.5)
	t.raise_((0.045 * span(ridge, 0.02, 0.4) + 0.008 * fine) * deep)
	t.lay(darker(colour, 0.4), t.hollow * 0.5)
	t.worn(lighter(second, 1.3), 0.4)
	t.weathered(much=0.3, moss=moss)


@stuff
def bone(t, colour='#dccfb0', worn=0.5):
	t.lay(colour)
	t.lay('#a98d63', span(t.clouds(0.2, 1, 3), 0.48, 0.8) * 0.65)
	pores = t.clouds((0.02, 0.02, 0.12), 2, 2)
	t.lay('#6f5940', span(pores, 0.64, 0.8) * 0.5)
	t.raise_(-0.006 * span(pores, 0.6, 0.8))
	t.lay('#5c4636', t.hollow * 0.7)
	t.worn('#fbf4e2', worn)
	t.weathered(much=0.35)


@stuff
def thatch(t, colour='#b79a58', long=0.5):
	"""Straw, reed or dry grass, along its part's z"""
	stalk, layer = t.clouds((0.018, 0.018, long), 1, 2), t.clouds((0.3, 0.3, 0.1), 2, 2)
	t.lay(colour)
	t.lay(darker(colour, 0.4), span(stalk, 0.55, 0.75) * 0.85)
	t.lay(lighter(colour, 1.35), span(1 - stalk, 0.56, 0.78) * 0.7)
	t.lay(darker(colour, 0.65), span(layer, 0.5, 0.75) * 0.5)
	t.raise_((stalk - 0.5) * 0.03)
	t.lay(darker(colour, 0.4), t.hollow * 0.6)
	t.weathered(much=0.4)


@stuff
def feather(t, colour='#d8d2c4', tip='#3a3236', dark=0.35):
	"""A quill along its part's z (down a `sheet`), barbs from it to both sides, its end another colour"""
	share = t.z / max(float(t.z.max()), 1e-3)
	barb = np.sin((t.z * 2.4 - np.abs(t.x)) * 210) * 0.5 + 0.5
	t.lay(colour)
	t.lay(tip, span(share + (t.clouds(0.05, 1, 2) - 0.5) * 0.16, 1 - dark - 0.04, 1 - dark + 0.04))
	t.lay((0.72 + 0.28 * barb)[:, None], 0.55, 'times')
	t.lay('#efe6d2', np.exp(-(t.x / 0.012) ** 2) * 0.9)
	t.raise_(barb * 0.004 + 0.012 * np.exp(-(t.x / 0.014) ** 2))
	t.crisp[:] = 0.6


@stuff
def glass(t, colour='#5fb7a8', light_=None, lit=0.7, pane=None):
	"""A window or a lamp: the colour, brighter to its middle; `light_` what burns behind it (`lit`: how much)"""
	patch = t.clouds(0.12, 1, 2)
	t.lay(colour)
	t.lay(darker(colour, 0.55), span(patch, 0.5, 0.8) * 0.5)
	t.lay(lighter(colour, 1.5), span(1 - patch, 0.55, 0.85) * 0.6)
	t.crisp[:] = 0.7
	if light_ is not None:
		much = np.clip(0.45 + patch * 0.8 - t.hollow * 0.5, 0, 1) * lit
		t.lay(light_, much)
		t.shine(light_, much)


@stuff
def glow(t, colour='#ffb347', core='#fff3c4', much=1.0, size=0.12):
	"""What gives light: embers, a lamp's flame, a heart of something"""
	heat = t.clouds(size, 1, 3)
	t.lay(colour)
	t.lay(core, span(heat, 0.42, 0.75))
	t.glow = mix(rgb(colour), rgb(core), span(heat, 0.42, 0.75)[:, None]) * much
	t.crisp[:] = 0.8


@stuff
def water(t, colour='#2b8f9c', deep='#114a63', foam='#e6fbf6', ripples=0.16, rim=0.35):
	"""Still water, looked down on: dark in the middle, light over the shallows, foam where it meets anything, rings and glints on it"""
	near = np.clip(t.hollow * 1.6 + (1 - t.sky) * 0.3, 0, 1)
	swell = t.clouds((ripples * 3, ripples * 1.4, ripples), 1, 2, 'at')
	fine = np.abs(t.clouds((ripples * 1.7, ripples * 0.6, ripples), 2, 2, 'at') - 0.5) * 2
	glint = span(1 - fine, 0.9, 0.98) * span(t.clouds(0.7, 3, 1, 'at'), 0.45, 0.7)
	t.lay(deep)
	t.lay(colour, span(near + (swell - 0.5) * 0.7, 0.02, rim))
	t.lay(lighter(colour, 1.35), span(swell, 0.52, 0.72) * 0.5)
	t.lay(foam, span(near + (fine - 0.5) * 0.35, 0.58, 0.70) * 0.85)
	t.lay('#ffffff', glint * 0.75)
	t.raise_((swell - 0.5) * 0.045 + (1 - fine) * 0.005)
	t.crisp[:] = 0.8
