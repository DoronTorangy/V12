"""
What the Dreadmarrow are made of: black flesh burnt through (`charred`), armour that grew out of it (`grown`), horn, claw and tooth, the skin of a
torn wing, the smoke some of them end in and the pale cold fire that stands behind the heads of the great ones. Black is what they are, so three
things carry them on black ground: what burns inside them (amber), the pale edges of all that is hard, and ash where the sky would fall.
"""
import math

import numpy as np

import dress
from brush import curve, mix, noise, rgb, span
from clay import Clay, clouds, web
from form import V, tube
from model import unit
from stuff import metres

FLESH, DEEP, SINEW = '#35323d', '#121016', '#57505b'
PLATE, PLATEDARK, PLATE_EDGE = '#2c2a33', '#100e14', '#b9b6bd'
ASH = '#9c9591'
HORN, HORNTIP, HORNDARK = '#4a4246', '#d0c4b2', '#1a1519'
# (deeper than they are to look: the light of the game takes them towards white)
# (and yellower: the blue of a dead land's air makes salmon of a red amber)
AMBER, AMBERHOT, AMBERDEEP = '#ff8f00', '#ffc72e', '#a83800'
COLD, COLDDEEP = '#b4cdec', '#43608c'
SMOKE, SMOKEPALE = '#2b2733', '#8a90a4'


# ------------------------------------------------------------ paints of the clay
def charred(c, on=1.0, seed=0, tone=1.0, ash=.55, embers=.0, above=None, wet=.0):
	"""Flesh burnt black: dry, drawn over what lies under it, ash on what looks up. `embers`: how much still glows in its cracks,
	`above`: in those on top of it, by which it is known from the camera of the game (as much again as `embers`, if not said).
	`wet`: how much of a cold shine lies on its muscles, for those who burn little"""
	broad = clouds(c.p, .16, seed, 3)
	fine = clouds(c.p, .020, seed + 3, 3)
	c.lay(mix(rgb(FLESH), rgb(DEEP), span(broad, .35, .80)[..., None] * .55) * tone, on)
	# (fibres, along the body and not in spots)
	fibre = clouds(c.p, .014, seed + 5, 2, stretch=(1, 1, 4.5))
	c.lay(SINEW, span(fibre, .50, .80) * .50 * on)
	# (drawn skin: long wrinkles, down the limbs)
	drawn = np.abs(clouds(c.p, .030, seed + 9, 2, stretch=(1, 1, 3.4)) - .5)
	wrinkle = np.exp(-((drawn / .030) ** 2))
	# (it has split in places, not all over: elsewhere the fibres of the muscle are seen through it)
	split = web(c.p, .085, seed + 1, .05) * span(clouds(c.p, .24, seed + 4, 2), .50, .62)
	height = fine * .0022 - wrinkle * .0024 - split * .0022
	c.lay(DEEP, wrinkle * .60 * on)
	c.lay(DEEP, split * .80 * on)
	c.lay(DEEP, span(-c.bend, .10, .75) * .85 * on)
	c.lay('#777381', span(c.bend, .15, .85) * .55 * on)
	# (a breath of ash on what looks up, thin and fine: in blotches it would be a soldier's cloth)
	dust = span(clouds(c.p, .20, seed + 6, 2), .30, .75) * (.45 + .55 * span(clouds(c.p, .009, seed + 7, 2), .40, .70))
	c.lay(ASH, span(c.n[..., 2], .10, 1.0) ** 1.5 * span(c.open, .40, .90) * dust * ash * .30 * on)
	if wet:
		# (paler along the back and the shoulders, where the game looks down on it: else it has the value of the ground it stands on)
		back = span(c.n[..., 2], .25, .90) * span(c.open, .30, .75) * (.55 + .45 * span(fibre, .30, .70))
		c.lay('#969ab0', back * .52 * wet * on)
		shine = span(c.bend, .30, .95) * (.35 + .65 * span(c.n[..., 2], -.1, .7)) * span(broad, .25, .55)
		c.lay('#a2abc4', shine * .55 * wet * on)
		c.metal = np.maximum(c.metal, np.asarray(shine * .35 * wet * on, 'f4'))
	if embers:
		burning(c, web(c.p, .10, seed + 2, .030) * span(clouds(c.p, .20, seed + 8, 2), .56, .70) * embers * on)
	above = min(embers * 1.6, 1.0) if above is None else above
	if above:
		top = span(c.n[..., 2], .30, .75) * span(c.open, .25, .55)
		burning(c, web(c.p, .115, seed + 12, .040) * top * span(clouds(c.p, .26, seed + 13, 2), .40, .56) * above * on)
	return height


def burning(c, much):
	"""What burns inside, seen through a crack: `much` 0 to 1 (1 its hot middle)"""
	much = np.clip(much, 0, 1)
	c.lay(AMBERDEEP, span(much, .02, .35) * .85)
	c.lay(AMBER, span(much, .25, .65))
	c.lay(AMBERHOT, span(much, .75, 1.0) * .85)
	c.shines(span(much, .12, .70))


def grown(c, on, seed=0, edge=None, wide=.007, glow=0.0):
	"""Armour of its own: dark and smooth as a beetle's, lines of growth along it, a pale worn edge. `edge`: how far inside it a place is, in metres"""
	edge = c.border('plate') if edge is None else edge
	broad = clouds(c.p, .12, seed + 20, 3)
	c.lay(mix(rgb(PLATE), rgb(PLATEDARK), span(broad, .35, .75)[..., None] * .6), on)
	rings = .5 + .5 * np.sin(edge / .0058 + clouds(c.p, .07, seed + 21, 2) * 9)
	c.lay('#4b4854', rings * .38 * on)
	scratched = np.abs(clouds(c.p, .016, seed + 22, 2, stretch=(1, 1, 5)) - .5)
	c.lay('#6d6a76', np.exp(-((scratched / .02) ** 2)) * .30 * on)
	rim = span(edge, wide * 1.5, wide * .4) * on
	c.lay(PLATE_EDGE, rim * (.55 + .45 * span(clouds(c.p, .03, seed + 23, 2), .35, .6)))
	c.lay(PLATE_EDGE, span(c.bend, .25, .9) * .55 * on)
	c.lay('#08060a', np.exp(-((np.minimum(edge, 0) / .010) ** 2)) * (1 - np.asarray(on)) * .85)
	c.lay(ASH, span(c.n[..., 2], .45, .98) * span(clouds(c.p, .045, seed + 24, 3), .45, .7) * .35 * on)
	c.metal = np.maximum(c.metal, np.asarray(on * .42, 'f4'))
	if glow:
		seam = np.exp(-(((edge + .0035) / .0035) ** 2)) * span(clouds(c.p, .13, seed + 25, 2), .50, .66)
		burning(c, seam * glow)
	return rings * .0007 * on + span(edge, 0, .005) * .003


# ------------------------------------------------------------ paints of a card (`Model.surf`)
def horned(c, rings=26, pale=.75, root=.10):
	"""Horn: dark at its root and ringed, pale and polished to its point"""
	x, y = metres(c)
	c.flat()
	wave = noise(x, y, .05, c.seed + 2, 2)
	c.lay(HORN)
	c.lay(HORNDARK, span(noise(x * 1.0, y * .22, .018, c.seed, 3), .45, .80) * .8)
	ring = .5 + .5 * np.cos((c.v ** .85 * rings + wave * .8) * math.tau)
	c.lay(HORNDARK, span(ring, .55, 1.0) * span(c.v, .92, .45) * .60)
	c.lay(HORNTIP, span(c.v, .45, 1.0) * pale)
	c.lay('#f2e8d6', np.exp(-(((c.u - .42) / .07) ** 2)) * span(c.v, .1, .7) * .45)
	c.lay(HORNDARK, span(c.v, root, 0) * .8)
	c.high = c.high + .0025 * (1 - ring) * span(c.v, .95, .4)
	c.metal = c.metal + .20


def clawed(c):
	"""A claw: black at the root, bone to its point, a hollow along its underside"""
	c.flat()
	x, y = metres(c)
	c.lay('#2a2327')
	c.lay('#8b7b6c', span(c.v, .15, .60) * .9)
	c.lay('#efe2c8', span(c.v, .55, .98))
	c.lay(HORNDARK, span(noise(x, y * .15, .010, c.seed, 2), .5, .8) * .5)
	c.lay('#fff8e8', np.exp(-(((c.u - .45) / .06) ** 2)) * span(c.v, .1, .5) * .55)
	c.metal = c.metal + .15


def toothed(c):
	c.flat()
	c.lay('#7a6248')
	c.lay('#e8d9b8', span(c.v, .1, .6))
	c.crisp = c.crisp + .5


def bony(c, dark=0.0):
	"""Old bone, brown in its pits"""
	x, y = metres(c)
	c.flat()
	c.lay('#a8987e')
	c.lay('#5c4a3a', span(noise(x, y, .05, c.seed, 4), .42, .85) * .85)
	pits = span(noise(x, y, .016, c.seed + 5, 2), .66, .78)
	c.lay('#3a2c28', pits * .35)
	c.high = c.high - .003 * pits
	c.lay('#d9ccb0', span(noise(x, y, .03, c.seed + 3, 2), .55, .9) * .5)
	if dark:
		c.lay('#1c171b', dark)


def lamed(glow=0.0, team=False, rings=6, veins=0.0):
	"""A plate grown out of him, seen as a card (`leaf`): blue black, ringed as a shell is, its edge worn pale, a point of light under it where it is rooted.
	`veins`: how much burns in cracks over the whole of it"""
	def paint(c):
		x, y = metres(c)
		c.flat()
		side = np.abs(c.u - .5) * 2
		edge = np.minimum((1 - side) * c.wide * .5, (1 - c.v) * c.tall)
		c.lay('#34323d')
		c.lay('#15131a', span(noise(x, y, .09, c.seed, 3), .38, .78) * .7)
		growth = c.v * rings + side ** 2 * 1.6 + noise(x, y, .06, c.seed + 2, 2) * 1.1
		ring = .5 + .5 * np.cos(growth * math.tau)
		c.lay('#4a4753', span(ring, .55, 1.0) * .45)
		c.lay('#121017', span(ring, .22, .0) * .55)
		keel = np.exp(-((side / .13) ** 2))
		c.lay('#8d8a96', keel * .55)
		c.lay('#0e0c12', np.exp(-(((side - .24) / .09) ** 2)) * .45)
		scratched = np.abs(noise(x * 1.0, y * .16, .012, c.seed + 5, 2) - .5)
		c.lay('#a9a6b0', np.exp(-((scratched / .03) ** 2)) * span(noise(x, y, .05, c.seed + 6, 2), .5, .7) * .45)
		worn = span(edge, .012, .004) * (.60 + .40 * span(noise(x, y, .022, c.seed + 7, 2), .35, .6))
		c.lay(PLATE_EDGE, worn)
		c.lay(ASH, span(noise(x, y, .04, c.seed + 8, 4, .6), .56, .72) * .30)
		c.lay('#08060a', span(c.v, .16, .0) * .85)
		if glow:
			vein = np.abs(noise(x, y * .6, .05, c.seed + 9, 3) - .5)
			burning(c, np.exp(-((vein / .020) ** 2)) * span(c.v, .45, .05) * glow)
		if veins:
			crack = np.abs(noise(x * .8, y, .085, c.seed + 10, 3) - .5)
			burning(c, np.exp(-((crack / .017) ** 2)) * span(noise(x, y, .15, c.seed + 11, 2), .38, .56) * span(edge, .002, .014) * veins)
		c.high = c.high + .0014 * ring + .010 * keel + .006 * span(edge, 0, .010)
		c.metal = c.metal + .45
	return paint


# ------------------------------------------------------------ what is hung on them
def under_plate(c):
	c.flat()
	c.lay('#1a161c')


def leaf(k, a, b, out, radius, wide, bones, paint=None, lift=.012, rise=.03, bend=0.0, mirror=True, share='lame', across=6, lines=6, fine=1.3, point=1.0, broad=.35, hook=0.0):
	"""
	A plate about a limb, from `a` to its point at `b`, on the side `out`. `radius`: how round it lies (at the root, at the point), `wide`: how far
	round it goes, in degrees each way. It stands off by `lift`, at its point by `rise` more. `broad`: where along it is widest, `hook`: how far the point bends out
	"""
	a, b, out = V(*a), V(*b), np.array(tuple(out), 'f8')
	way = unit(b - a)
	out = unit(out - way * (out @ way))
	side = np.cross(way, out)
	start, end = radius if hasattr(radius, '__len__') else (radius, radius)

	def fn(u, v):
		s, v = np.asarray(u, 'f8') * 2 - 1, np.asarray(v, 'f8')
		full = np.where(v < broad, .72 + .28 * np.sin(np.clip(v / broad, 0, 1) * math.pi / 2), np.cos(np.clip((v - broad) / (1 - broad), 0, 1) * math.pi / 2) ** (.75 * point))
		angle = s * math.radians(wide) * full
		r = start + (end - start) * v + lift + rise * v ** 2 + .010 * (1 - s * s) + hook * v ** 4
		sag = bend * v * v
		return a + (b - a) * v[..., None] + side * (np.sin(angle) * r)[..., None] + out * (np.cos(angle) * r + sag)[..., None]

	middle = (a + b) / 2
	return k.m.surf(fn, across, lines, paint or lamed(), bones, mirror=mirror, share=share, fine=fine, both=True, inside=under_plate, off=tuple(middle), rim=.008, rims='lrb')


def horn(k, points, wide, bones, paint=horned, mirror=True, share='horn', flat=1.0, front=(0, -1, 0), sides=9, lines=12, fine=1.4, tip=.03, root=.8):
	"""A horn, a spike, a hook: through `points`, `wide` half across where it is thickest"""
	fn = tube([tuple(p) for p in points], [(0, wide * root, wide * flat * root), (.12, wide, wide * flat), (.5, wide * .72, wide * flat * .74), (.82, wide * .34, wide * flat * .36), (1, wide * tip, wide * flat * tip)], front=front)
	return k.m.surf(fn, sides, lines, paint, bones, mirror=mirror, share=share, fine=fine)


def wisp_paint(top=1.0, pale=.4, amber=0.0, seed=0, thin=0.0, cold=False):
	"""A torn length of smoke, thick where it leaves the body and in shreds at its end. `cold`: of the pale fire instead"""
	def paint(c):
		c.flat()
		x, y = metres(c)
		number = c.seed * 3 + seed
		across = np.abs(c.u - .5) * 2
		streams = noise(x + .05 * np.sin(y * 9 + number), y * .24, .070, number, 4, .55)
		torn = noise(x + .03 * np.sin(y * 17), y * .45, .045, number + 7, 3)
		left = span(c.v, 1.0, .10) ** .8
		there = span(streams + left * .75 - across * .40 - thin, .42, .86) * span(across, 1.0, .62) * span(c.v, 1.0, .80)
		there = there * mix(1.0, span(torn, .30, .58), span(c.v, .25, .8)) * span(c.v, -.02, .06)
		if cold:
			heart = span(streams + left * .35 - across * .55, .45, .95)
			c.lay(COLDDEEP)
			c.lay(COLD, heart)
			c.shines(.15 + .60 * heart)
			# (it begins thin: a head stands before its foot, and is to be seen)
			there = there * (.22 + .78 * heart) * (.12 + .88 * span(c.v, .10, .46))
		else:
			c.lay(SMOKE)
			c.lay('#121016', span(streams, .62, .35) * .8)
			c.lay(SMOKEPALE, span(streams, .56, .86) * pale)
			c.lay(SMOKEPALE, np.exp(-((there - .28) / .14) ** 2) * pale * .8)
			if amber:
				lit = span(noise(x, y * .3, .035, number + 11, 2), .70, .80) * span(c.v, .5, .0) * amber
				c.lay(AMBER, lit)
				c.shines(lit)
		c.crisp = c.crisp + 1
		c.cut(there * top)
	return paint


def wisps(k, name, parent, lines, wide, paint, stiff=.10, weight=.35, joints=4, down=9, across=3, share=None, twist=.0, thick=.0, fine=.45, tip=1.2, front=None):
	"""Lengths of smoke that trail: each of `lines` a list of points (metres), on a string of its own"""
	for number, points in enumerate(lines):
		line = curve(np.array(points, 'f8'), 8)
		step = np.concatenate([[0], np.linalg.norm(np.diff(line, axis=0), axis=1).cumsum()])
		step /= step[-1]
		at = lambda t, line=line, step=step: np.stack([np.interp(t, step, line[:, i]) for i in range(3)], -1)
		bones = k.rig.chain('%s%d' % (name, number + 1), parent, [tuple(at(t)) for t in np.linspace(0, 1, joints + 1)], stiff=stiff, thick=thick, weight=weight)
		face = np.asarray(front[number] if front else (math.sin(number * 2.4), math.cos(number * 2.4) * .6, .35), 'f8')

		def fn(u, v, at=at, face=face):
			s = np.asarray(u, 'f8') * 2 - 1
			v = np.asarray(v, 'f8')
			way = unit(at(np.clip(v + .03, 0, 1)) - at(np.clip(v - .03, 0, 1)))
			side = unit(np.cross(way, face))
			out = np.cross(side, way)
			half = wide * (.55 + (tip - .55) * v ** .8) / 2
			return at(v) + side * (s * half)[..., None] + out * (half * .45 * (1 - s * s) + half * .25 * np.sin(v * 7 + number))[..., None]

		drawn = '%s %d' % (share or name, number % 3)
		k.m.surf(fn, across, down, paint, tuple(bones) + (parent,), share=drawn, fine=fine, sharp=4.0)
		if not k.m.dry:
			k.m.shared[drawn]['smoke'] = True


def bond(k, a, b, radius, bones, name='bond', mirror=False, ends=(.20, .15), front=(0, -1, 0), chain=None):
	"""
	The knot of the bargain: each of them wears one, in its master's colour, wound about a limb from `a` to `b` and tied, two ends of it hanging.
	`chain`: the joint the ends hang from (`bones` else)
	"""
	a, b = V(*a), V(*b)
	way = unit(b - a)
	wide, deep = radius if hasattr(radius, '__len__') else (radius, radius)

	def wound(c):
		c.flat()
		x, y = metres(c)
		c.lay('#c9c6c4')
		turns = np.mod((y + x * .16) / .030, 1)
		c.lay('#5a5457', span(turns, .16, .0) * .95 + span(turns, .86, 1) * .8)
		c.lay('#e8e6e2', np.exp(-(((turns - .45) / .16) ** 2)) * .4)
		c.lay('#4a4044', span(noise(x, y, .05, c.seed, 3), .52, .74) * .65)
		c.high = c.high + .004 * np.sin(turns * math.pi)

	line = tube([tuple(a), tuple((a + b) / 2), tuple(b)], [(0, wide, deep), (.5, wide * 1.04, deep * 1.04), (1, wide * .98, deep * .98)], front=front)
	k.m.surf(line, 10, 3, wound, bones, mirror=mirror, team=True, share=name, fine=1.2, off=(0, 0, None))
	knot = np.asarray(line(np.array([.5]), np.array([.5])))[0]
	side = np.asarray(line(np.array([.25]), np.array([.5])))[0]
	out = unit(knot - (a + b) / 2)
	for number, long in enumerate(ends):
		sway = unit(np.cross(way, out)) * (.05 if number else -.05)
		points = [tuple(knot + out * .006), tuple(knot + out * .035 + sway * .6 - V(0, 0, long * .35)), tuple(knot + out * .035 + sway - V(0, 0, long * .7)), tuple(knot + out * .03 + sway * 1.3 - V(0, 0, long))]
		strings = k.rig.chain('%s%d' % (name, number + 1), chain or bones, points, stiff=.06, thick=.02, weight=.9)

		def strip(u, v, points=points):
			s, v = np.asarray(u, 'f8') * 2 - 1, np.asarray(v, 'f8')
			at = np.stack([np.interp(v, (0, .35, .7, 1), [p[i] for p in points]) for i in range(3)], -1)
			half = .022 + .012 * v
			return at + unit(np.cross(way, out)) * (s * half)[..., None] + out * (.006 * np.sin(v * 9 + s))[..., None]

		def rag(c):
			c.flat()
			x, y = metres(c)
			c.lay('#c4c0be')
			c.lay('#6a6266', np.exp(-(((c.u - .5 + .15 * np.sin(c.v * 8)) / .10) ** 2)) * .6)
			c.lay('#2a2226', span(c.v, .55, 1.05) * .85)
			c.cut(span(noise(x, y * .25, .016, c.seed + 2, 2) + (1 - c.v) * 2.2, .40, .50))

		k.m.surf(strip, 2, 5, rag, tuple(strings) + ((bones,) if isinstance(bones, str) else tuple(bones)), team=True, both=False, share='%s end' % name, fine=1.0, off=tuple(knot - out))


class Demon(dress.Kin):
	"""A `Kin` of flesh modelled in clay: its rig, its clay and its own clips; nothing of a wardrobe is laid on it"""

	def __init__(self, name, **how):
		super().__init__(name, bulk=0.0, **how)
		self.has_talk = False
		self.m.husk = True

	def clay(self, cell=.011, name='flesh', mirror=True):
		return Clay(self.m, cell, name, mirror)

	def J(self, joint):
		return V(*self.rig[joint])

	def move(self, joint, x, y, z):
		"""A joint of both sides (or of the middle) somewhere else at rest"""
		from mathutils import Vector
		names = [(joint, 1)] if joint in self.rig.joints else [(joint + '.l', 1), (joint + '.r', -1)]
		for name, side in names:
			self.rig.joints[name] = (self.rig.joints[name][0], Vector((x * side, y, z)))

	def joint(self, name, parent, at, end):
		"""One more joint, turned by its name in a pose"""
		from beast import extra
		extra(self.rig, name, parent, at, end)

	def done(self, held, way):
		self.m.held = held
		self.m.hd = getattr(self, 'hd', None)
		self.solid()
		self.m.actor, self.m.clips = way
		if 'lids' in self.rig.joints:
			from heads import alive
			if self.has_talk:
				self.m.clips.append(alive.talk(self.m.name, *way))
			alive.own(self.m.name, self.m.clips)
		return self.m


def brow_lids(k, spot, size, colour='#4a3f43', drop=84):
	"""Upper lids that shut (`lids`): a shell over each eye. `spot`: the left eye's middle, `size` its half width, depth and height"""
	wide, deep, high = size

	def paint(c):
		c.flat()
		c.lay(colour)
		c.lay('#191318', span(c.v, .70, 1.0))
		c.lay(rgb(colour) * 1.5, np.exp(-(((c.v - .45) / .16) ** 2)) * .5)

	def shell(u, v):
		a = (np.asarray(u, 'f8') - .5) * math.pi * .96
		b = math.radians(100) - math.radians(drop) * np.asarray(v, 'f8')
		return np.asarray(spot) + np.stack([np.sin(a) * wide, -np.cos(a) * np.cos(b) * deep, np.sin(b) * (high - .25 * high * np.abs(np.sin(a)))], -1)

	k.m.surf(shell, 8, 5, paint, 'lids', mirror=True, off=tuple(spot), fine=1.2, share='lid')
