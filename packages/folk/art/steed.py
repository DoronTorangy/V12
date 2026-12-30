"""
The horse of the steppe the Windhollow ride: lean and hard, a long bony head, two ridged horns swept back from its brow, a standing mane, bars on its legs.
Its joints (`joints`), its body (`body`) and its harness (`harness`), all with names of their own, so it stands alone (`steppehorse`) or under a rider,
who has the names every one of the folk has (`riders.py`). How it moves is in `riding.py`. Metres; up is Z, its front is -Y, its left +X.
"""
import math
import numpy as np
from mathutils import Vector
from brush import bump, noise, rgb, span
from form import V, out_from, part_of, plate, tube
from meld import even
from model import unit
from stuff import bone, border, cloth, drape, leather, metres, put, stitches, strands, wood
import written

# where who rides it sits: the hips, in the measure of the horse
SEAT = (0, -.03, 1.455)
BODY = ('steed', 'withers')
LEGS = ('fore.l', 'fore.r', 'hind.l', 'hind.r')


class Coat:
	"""The colours of one horse"""
	def __init__(self, base='#7a5c45', light='#b08f6a', dark='#43322b', mane='#2e2528', mane_light='#75594c', horn='#7d6a58', hoof='#4a3f40'):
		self.base, self.light, self.dark, self.mane, self.mane_light, self.horn, self.hoof = base, light, dark, mane, mane_light, horn, hoof


DUN = Coat()
ASH = Coat('#9a9088', '#d2c8ba', '#4c4448', '#2e2a30', '#8a8084', '#8f8478', '#3c383c')
RED = Coat('#7c4c36', '#b67c54', '#432824', '#2a1c1c', '#70463a', '#8a7460', '#463838')


# ------------------------------------------------------------------ what moves it
def joints(rig, parent='root'):
	"""The horse's joints put into `rig`. `rig.steed`: those a pose turns, in order; `rig.hooves`: leg → (its three joints, the way its middle joint goes)"""
	rig.steed, rig.hooves = [], {}

	def put_(name, parent_, at, end):
		rig.joints[name] = (parent_, Vector(at))
		rig.ends[name] = Vector(end)
		rig.steed.append(name)

	put_('steed', parent, (0, .30, 1.06), (0, -.06, 1.06))
	put_('withers', 'steed', (0, -.10, 1.08), (0, -.58, 1.12))
	put_('crest', 'withers', (0, -.46, 1.17), (0, -.74, 1.42))
	put_('poll', 'crest', (0, -.72, 1.40), (0, -.92, 1.61))
	put_('skull', 'poll', (0, -.92, 1.60), (0, -1.42, 1.28))
	put_('bit', 'skull', (0, -1.02, 1.50), (0, -1.38, 1.22))
	for s, x in (('.l', 1), ('.r', -1)):
		put_('ear' + s, 'skull', (.066 * x, -.93, 1.665), (.15 * x, -.90, 1.78))
	limb(rig, 'fore', 'withers', (.150, -.375, .92), (.158, -.425, .475), (.158, -.385, .135), (.158, -.500, .012), -1)
	limb(rig, 'hind', 'steed', (.150, .455, 1.00), (.165, .700, .535), (.165, .605, .135), (.165, .485, .012), 1)
	return rig


def limb(rig, name, parent, hip, knee, foot, toe, pole):
	for s, x in (('.l', 1), ('.r', -1)):
		own = [name + part + s for part in 'udf']
		places = [Vector((p[0] * x, p[1], p[2])) for p in (hip, knee, foot, toe)]
		for i, joint in enumerate(own):
			rig.joints[joint] = (parent if i == 0 else own[i - 1], places[i])
			rig.ends[joint] = places[i + 1]
		rig.hooves[name + s] = (*own, pole)


def loft(stations, front=(0, 0, 1), square=2.0, extra=None):
	"""Round a line, said by stations along it: (y, z, half as wide, half as deep), on the middle line of the beast"""
	line = np.array([(0, y, z) for y, z, _, _ in stations], 'f8')
	step = np.concatenate([[0], np.linalg.norm(np.diff(line, axis=0), axis=1).cumsum()])
	return tube(line, [(t, w, d) for t, (_, _, w, d) in zip(step / step[-1], stations)], front, extra, square)


def along(stations):
	"""How far along a loft each of its stations is, by its y"""
	line = np.array([s[:2] for s in stations], 'f8')
	step = np.concatenate([[0], np.linalg.norm(np.diff(line, axis=0), axis=1).cumsum()])
	return lambda y: float(np.interp(-y, -line[:, 0], step / step[-1]))


BARREL = [(.80, 1.13, .030, .035), (.765, 1.110, .125, .135), (.66, 1.075, .205, .210), (.50, 1.055, .236, .246), (.30, 1.070, .188, .190), (.10, 1.036, .206, .216), (-.12, 1.005, .232, .262),
	(-.32, 1.005, .224, .285), (-.48, 1.035, .198, .262), (-.61, 1.048, .168, .222), (-.685, 1.040, .138, .184), (-.730, 1.032, .094, .126), (-.752, 1.028, .046, .060), (-.758, 1.027, .003, .003)]
NECK = [(-.16, 1.060, .080, .090), (-.32, 1.095, .118, .180), (-.48, 1.195, .120, .216), (-.63, 1.320, .098, .188), (-.77, 1.450, .080, .148), (-.89, 1.565, .068, .115), (-.96, 1.620, .050, .070)]
HEAD = [(-.880, 1.635, .040, .050), (-.930, 1.622, .084, .108), (-1.010, 1.572, .096, .138), (-1.090, 1.512, .088, .130), (-1.180, 1.446, .067, .098), (-1.280, 1.368, .058, .077), (-1.360, 1.305, .064, .074),
	(-1.415, 1.260, .060, .062), (-1.440, 1.240, .040, .040), (-1.446, 1.235, .004, .004)]


# ------------------------------------------------------------------ what it is painted with
def hair(c, colour, much=1.0, long=.030):
	"""Short hair that lies down the card"""
	x, y = metres(c)
	fine = noise(x, y * .14, .006, c.seed + 5, 2)
	B = rgb(colour)
	c.lay(B * .78, span(fine, .56, .80) * .30 * much)
	c.lay(np.minimum(B * 1.18 + .02, 1), span(1 - fine, .56, .82) * .28 * much)


def over_all(c):
	"""Where a place is on the whole body, laid flat: what is drawn by it runs on from one card to the next, over the seams of leg and neck"""
	return c.place[..., 1] + .8 * c.place[..., 0], c.place[..., 2] + .45 * c.place[..., 0]


def coat(c, own, dust=0.0):
	"""The hide of it: clouded, hair lying over it"""
	x, y = over_all(c)
	c.lay(own.base)
	c.lay(own.light, span(noise(x, y, .22, 11, 3), .50, .85) * .35)
	c.lay(own.dark, span(noise(x, y, .17, 14, 3), .55, .90) * .35)
	put(c, 'metal', .06, None)
	if dust:
		c.lay('#b8a68c', span(noise(x, y, .10, 18, 3), .45, .80) * dust)
	return c


def scars(c, lines, own):
	for line in lines:
		c.line(line, .013, rgb(own.light) * 1.05, .003, .8, (.4, .4))
		c.line([(x + .004, y - .005 * c.down) for x, y in line], .006, rgb(own.dark), .002, .55, (.4, .4))


def trunk_paint(own):
	def paint(c):
		coat(c, own)
		top = np.abs(c.u - .5) * 2
		# (pale under the belly, a dark line down the back)
		c.lay(own.light, span(top, .62, .92) * .70)
		c.lay(own.mane, np.exp(-(top / .070) ** 2) * .75)
		c.side((0, 0, 0))
		light, dark = rgb(own.light), rgb(own.dark)
		# the muscles: haunch, flank, ribs, shoulder
		for y, z, ry, rz, much in ((-.50, 1.13, .13, .10, .55), (-.62, 1.00, .08, .12, .35), (.40, 1.10, .085, .13, .50), (.05, 1.08, .20, .07, .25), (.55, 1.02, .05, .10, .30)):
			c.dab(y, z, ry, rz, np.minimum(light * 1.05, 1), much)
		c.line([(-.20, 1.22), (-.27, 1.08), (-.27, .92), (-.20, .84)], .075, dark, .06, .55, (.3, .3))
		c.line([(.26, 1.24), (.23, 1.08), (.27, .92), (.34, .84)], .070, dark, .06, .55, (.3, .3))
		c.line([(-.40, .98), (-.46, .88), (-.60, .84)], .06, dark, .05, .45, (.3, .3))
		c.dab(-.24, .97, .06, .07, dark, .45)
		c.line([(-.66, 1.20), (-.52, 1.12), (-.44, .98), (-.47, .86)], .035, dark, .03, .40, (.3, .3))
		c.line([(-.34, 1.18), (-.40, 1.05), (-.52, .92)], .050, light, .04, .35, (.3, .3))
		c.line([(.18, 1.02), (.14, .92), (.02, .82)], .045, dark, .035, .35, (.3, .3))
		# (lean: its ribs are to be counted)
		for i in range(8):
			y = -.18 + i * .055
			lean = [(y + .040, 1.20), (y + .012, 1.06), (y - .035, .93), (y - .08, .85)]
			c.groove(lean, .036, .0045, dark=.34)
			c.line([(a + .027, b) for a, b in lean], .020, light, .016, .52, (.35, .35))
		# (the hollow of its flank, and the bone of the hip that stands out over it)
		c.dab(-.27, 1.07, .055, .11, dark * .80, .62)
		c.line([(-.33, 1.24), (-.42, 1.20), (-.47, 1.10)], .026, light, .018, .60, (.3, .4))
		c.line([(-.30, 1.19), (-.38, 1.14), (-.42, 1.05)], .024, dark * .8, .018, .55, (.3, .4))
		scars(c, ([(.36, 1.16), (.42, 1.08), (.50, 1.03)], [(-.38, .97), (-.33, 1.04)], [(-.56, 1.14), (-.62, 1.04), (-.60, .94)], [(-.52, 1.15), (-.57, 1.06), (-.56, .97)],
			[(.08, 1.14), (.16, 1.02), (.18, .92)]), own)
		c.flat()
		hair(c, own.base, span(c.v, .0, .08) * span(c.v, 1, .90))
	return paint


def neck_paint(own, marked=False):
	def paint(c):
		coat(c, own)
		top = np.abs(c.u - .5) * 2
		c.lay(own.light, span(top, .60, .95) * .55)
		c.lay(own.dark, np.exp(-(top / .16) ** 2) * .55)
		c.side((0, 0, 0))
		c.line([(.50, 1.02), (.66, 1.22), (.84, 1.44), (.92, 1.52)], .050, own.dark, .05, .50, (.3, .3))
		c.line([(.42, 1.20), (.58, 1.36), (.76, 1.54)], .060, own.light, .05, .45, (.3, .3))
		if marked:
			handprint(c, .56, 1.24, .085)
		c.flat()
		hair(c, own.base)
	return paint


def handprint(c, x, y, size, colour=written.STORM):
	"""A hand laid on wet paint and then on the horse"""
	broken = span(noise(*metres(c), .020, c.seed + 3, 2), .70, .50)
	up = -c.down
	k = c.cover(np.hypot((c.x - x) / .9, c.y - y) - size * .42, .006)
	for a, long in ((-.62, .86), (-.22, 1.05), (.12, 1.08), (.45, .95), (1.15, .72)):
		way = (math.sin(a), up * math.cos(a))
		start = (x + way[0] * size * .30, y + way[1] * size * .30)
		end = (x + way[0] * size * long, y + way[1] * size * long)
		px, py = end[0] - start[0], end[1] - start[1]
		t = np.clip(((c.x - start[0]) * px + (c.y - start[1]) * py) / (px * px + py * py), 0, 1)
		k = np.maximum(k, c.cover(np.hypot(c.x - start[0] - px * t, c.y - start[1] - py * t) - size * .115, .005))
	c.lay(colour, k * broken * .92)


def head_paint(own, bridled=False, marked=False):
	def paint(c):
		coat(c, own)
		c.lay(own.dark, span(c.v, .62, .92) * .80)
		c.lay(own.light, np.exp(-((c.v - .985) / .05) ** 2) * .40)
		c.side((0, 0, 0))
		dark, light = rgb(own.dark), rgb(own.light)
		# the bones of it: brow, cheek, the long hollow under the eye
		c.line([(1.00, 1.665), (1.075, 1.625), (1.13, 1.565)], .030, light, .02, .75, (.3, .4))
		c.line([(1.075, 1.505), (1.17, 1.445), (1.27, 1.365)], .022, light, .016, .60, (.2, .5))
		c.line([(1.10, 1.465), (1.19, 1.400), (1.28, 1.330)], .030, dark, .022, .65, (.2, .4))
		c.dab(1.02, 1.50, .050, .060, light, .40)
		c.line([(.98, 1.46), (1.03, 1.435), (1.09, 1.44), (1.12, 1.47)], .020, dark, .014, .60, (.3, .3))
		if marked:
			broken = span(noise(*metres(c), .024, c.seed + 2, 2), .72, .52)
			ring = np.abs(np.hypot((c.x - 1.055), (c.y - 1.575) * 1.12) - .062) - .010
			c.lay(written.STORM, c.cover(ring, .006) * broken * .92)
		# the eye: dark, wet, its lid heavy
		eye = [(1.028, 1.576), (1.044, 1.590), (1.062, 1.588), (1.082, 1.568), (1.064, 1.562), (1.044, 1.564)]
		c.shape(eye, '#1a1014', .006, 1, 4, grow=.007)
		c.shape(eye, '#5a3416', .003, 1, 4, grow=-.002)
		c.dab(1.055, 1.578, .012, .013, '#0c0608', 1)
		c.dab(1.047, 1.587, .004, .004, '#f4ead8', 1)
		c.line([(1.004, 1.612), (1.040, 1.622), (1.084, 1.606), (1.112, 1.574)], .022, dark, .010, .75, (.3, .4))
		c.line([(1.012, 1.590), (1.044, 1.612), (1.078, 1.602), (1.100, 1.570)], .012, light, .004, .7, (.3, .4))
		# nostril and lips
		c.shape([(1.355, 1.316), (1.378, 1.318), (1.392, 1.296), (1.384, 1.276), (1.366, 1.288)], '#1a0e10', .006, 1, 4)
		c.line([(1.340, 1.310), (1.362, 1.332), (1.392, 1.322)], .010, light, .006, .55, (.3, .3))
		c.line([(1.425, 1.232), (1.375, 1.232), (1.315, 1.262), (1.262, 1.305)], .010, '#1a0e10', .003, .95, (.1, .5))
		if bridled:
			strap = '#6a3f28'
			for line in ([(1.225, 1.50), (1.215, 1.40), (1.19, 1.33)], [(.985, 1.70), (1.105, 1.50), (1.195, 1.405), (1.300, 1.290)]):
				d, _ = c.line(line, .030, '#2a1814', .003, 1, (0, 0))
				c.line(line, .022, strap, .002, 1, (0, 0))
				c.high = c.high + .006 * span(d, .015, .009) * c.mask
				c.line(line, .004, '#c98d48', .001, .7, (0, 0))
			c.dab(1.212, 1.395, .015, .015, '#efe0bc', 1)
		c.flat()
		hair(c, own.base, .8)
	return paint


def leg_paint(own, start=.45):
	"""Dark from the knee down, bars above it, the tendon behind"""
	def paint(c):
		coat(c, own)
		c.lay(own.dark, span(c.v, start - .10, start + .12) * .88)
		bars = np.abs(np.mod(c.v * 13 + np.abs(c.u - .5) * 1.4, 1) - .5)
		c.lay(own.mane, span(bars, .22, .06) * span(c.v, start - .24, start - .10) * span(c.v, start + .22, start + .05) * .65)
		c.lay(own.light, np.exp(-((c.u - .5) / .10) ** 2) * span(c.v, .10, .30) * .30)
		c.lay(rgb(own.dark) * .6, np.exp(-((np.abs(c.u - .5) - .28) / .06) ** 2) * span(c.v, .5, .65) * .55)
		hair(c, own.dark if start < .3 else own.base)
	return paint


def hoof_paint(own):
	def paint(c):
		bone(c, own.hoof)
		c.lay('#a89a86', np.exp(-((np.mod(c.v * 6, 1) - .5) / .16) ** 2) * .28)
		c.lay('#c2b496', span(c.v, .16, .02) * .55)
		c.lay('#7a6a58', span(c.v, .80, 1.0) * .60)
	return paint


def horn_paint(own):
	def paint(c):
		bone(c, own.horn)
		c.flat()
		ring = np.mod(c.v * 15 - .06 * np.cos((c.u - .5) * math.tau), 1)
		c.high = c.high + .007 * np.sin(ring * math.pi) ** .6 * span(c.v, .92, .70)
		c.lay('#4a342a', (np.exp(-(ring / .15) ** 2) + np.exp(-((ring - 1) / .15) ** 2)) * span(c.v, .95, .70) * .60)
		c.lay('#3c2c28', span(c.v, .62, 1.0) * .70)
		c.lay('#5a4234', span(c.v, .10, .0) * .60)
		c.lay('#e8d8b8', bump(c.u, c.v, .5, .35, .09, .30) * .30)
	return paint


# ------------------------------------------------------------------ the horse
def body(k, own=DUN, marked=False, bridled=False, broken=False):
	"""The horse itself, on the joints of `joints`. `marked`: painted for war; `bridled`; `broken`: one of its horns is"""
	m = k.m
	barrel, neck, head = loft(BARREL, square=2.15), loft(NECK, (0, -.7, .7)), loft(HEAD, (0, -.62, .78), square=2.25)
	shoulders = [(fore_leg().field, .085), (hind_leg().field, .10)]
	mirrored = [(even(field), wide) for field, wide in shoulders]
	whole = m.meld(barrel, [(neck.field, .16), *mirrored], off=(0, None, 1.05), loop=True)
	k.barrel = whole
	m.surf(whole, 18, 17, trunk_paint(own), BODY + ('crest',), fine=1.0, off=(0, None, 1.05))
	# (what of the neck is in the breast is not drawn)
	m.surf(part_of(m.meld(neck, [(barrel.field, .16), (head.field, .05)], loop=True), v=(.12, 1)), 12, 9, neck_paint(own, marked), ('withers', 'crest', 'poll', 'skull'), fine=1.1)
	m.surf(m.meld(head, [(neck.field, .05)], loop=True), 14, 13, head_paint(own, bridled, marked), 'skull', fine=2.6)
	m.surf(loft([(-1.03, 1.475, .030, .020), (-1.10, 1.425, .050, .040), (-1.22, 1.335, .040, .032), (-1.33, 1.248, .038, .028), (-1.375, 1.215, .030, .020), (-1.385, 1.208, .003, .003)], (0, .6, -.78)), 8, 6, lambda c: (coat(c, own), c.lay(own.dark, .75), hair(c, own.dark, .6)), 'bit', fine=1.0)
	ears(k, own)
	mane(k, own)
	tail(k, own)
	horns(k, own, broken)
	legs(k, own)
	m.mount = mounted_bones


def fore_leg():
	return tube([(.085, -.425, 1.12), (.112, -.400, .92), (.146, -.400, .70), (.158, -.425, .480), (.158, -.405, .30), (.158, -.392, .150), (.158, -.440, .085)],
		[(0, .045, .090), (.12, .084, .128), (.27, .074, .102), (.42, .050, .066), (.55, .040, .046), (.60, .044, .054), (.67, .032, .038), (.80, .027, .035), (.89, .037, .044), (.95, .033, .038), (1, .038, .046)], front=(0, -1, 0))


def hind_leg():
	return tube([(.080, .480, 1.16), (.118, .450, .98), (.148, .505, .80), (.165, .625, .640), (.165, .700, .530), (.165, .660, .34), (.165, .612, .155), (.165, .565, .085)],
		[(0, .055, .110), (.13, .112, .205), (.27, .098, .175), (.41, .064, .092), (.52, .043, .062), (.58, .046, .062), (.66, .034, .044), (.82, .029, .038), (.90, .038, .046), (.95, .034, .040), (1, .040, .048)], front=(0, -1, 0))


def legs(k, own):
	m = k.m
	barrel = loft(BARREL, square=2.15)
	for name, shape, parent, start in (('fore', fore_leg(), 'withers', .52), ('hind', hind_leg(), 'steed', .52)):
		m.surf(m.meld(shape, [(barrel.field, .085)], loop=True), 9, [0, .06, .13, .20, .28, .36, .44, .51, .57, .63, .72, .82, .89, .95, 1], leg_paint(own, start), (parent, name + 'u.l', name + 'd.l', name + 'f.l'), mirror=True, fine=.9)
		foot = V(*k.rig[name + 'f.l'])
		m.surf(hoof(foot), 10, [0, .12, .3, .80, .88, 1], hoof_paint(own), name + 'f.l', mirror=True, fine=.8, share='hoof', off=(foot[0], foot[1] - .07, .07))


def hoof(foot):
	"""Turned about its own middle: from the hair over it, wider down to its rim, and flat under"""
	stations = np.array([(.150, .036, .044, -.046), (.132, .046, .054, -.052), (.105, .049, .058, -.060), (.014, .062, .076, -.088), (.001, .059, .072, -.088), (.001, .002, .002, -.088)])
	at = np.array([0, .12, .3, .80, .88, 1])

	def fn(u, v):
		a = (np.asarray(u, 'f8') - .5) * math.tau
		high, wide, deep, y = (np.interp(v, at, stations[:, i]) for i in range(4))
		return np.stack([foot[0] + np.sin(a) * wide, foot[1] + y - np.cos(a) * deep, high], -1)
	return fn


def ears(k, own):
	def paint(c):
		coat(c, own)
		c.lay('#3a2622', bump(c.u, c.v, .5, .50, .12, .30) * .85)
		c.lay(own.light, np.exp(-((np.abs(c.u - .5) - .17) / .05) ** 2) * .5)
		c.lay(own.mane, span(c.v, .75, 1) * .7)
	k.m.surf(tube([(.060, -.925, 1.650), (.092, -.915, 1.705), (.128, -.905, 1.755), (.150, -.905, 1.800)], [(0, .018, .014), (.35, .032, .014), (.7, .024, .010), (1, .002, .002)], front=(.45, -.85, .1)), 6, 4, paint, 'ear.l', mirror=True, fine=1.1, share='ear')


def mane(k, own):
	"""Long and coarse, it falls to both sides of the neck in uneven locks; a tuft of it hangs over the brow"""
	neck = loft(NECK, (0, -.7, .7))
	near, far_ = out_from(neck, .012), out_from(neck, .040)

	def locks(u, v):
		"""`u` along the neck, `v` down its side"""
		u, v = np.asarray(u, 'f8'), np.asarray(v, 'f8')
		lock = np.abs(np.cos(u * math.pi * 6.5 + .4)) ** .7
		long = (.150 + .085 * lock + .030 * np.sin(u * 21)) * np.interp(u, (0, .15, .8, 1), (.55, 1, 1.05, 1.15))
		side = .5 + v * long
		on = .33 + .650 * u - .030 * v * np.sin(u * 9)
		lift = (np.sin(np.clip(v, 0, 1) * math.pi * .62) * (.55 + .45 * lock))[..., None]
		return near(side, on) * (1 - lift) + far_(side, on) * lift

	def paint(c):
		strands(c, own.mane, own.mane_light, 30, wave=.012)
		c.lay(rgb(own.mane) * .6, span(c.v, .45, 1.0) * .35)
	k.m.surf(locks, 22, 4, paint, ('withers', 'crest', 'poll', 'skull'), mirror=True, both=False, fine=.9, share='mane', off=(0, None, 1.3))
	k.m.surf(tube([(0, -.900, 1.735), (.010, -.985, 1.738), (.022, -1.065, 1.675), (.026, -1.120, 1.590)], [(0, .030, .018), (.3, .052, .028), (.7, .040, .020), (1, .003, .003)], front=(0, -.5, .85)), 7, 5, lambda c: strands(c, own.mane, own.mane_light, 9), 'skull', fine=.9)


def strands_across(c, base, light):
	"""Hair that stands across the card, from its middle line out to both edges"""
	x, y = metres(c)
	B, L = rgb(base), rgb(light)
	thick = noise(y, np.abs(c.u - .5) * .10, .020, c.seed, 3)
	c.lay(B)
	c.lay(B * .5, span(thick, .55, .80) * .85)
	c.lay(L, span(1 - thick, .55, .80) * (.35 + .65 * span(np.abs(c.u - .5), .30, .02)) * .85)
	c.high = c.high - span(thick, .5, .75) * .004


def tail(k, own):
	points = [(0, .775, 1.150), (0, .885, 1.090), (0, .930, .900), (0, .935, .680), (0, .930, .440)]
	bones = k.rig.chain('dock', 'steed', points, stiff=.07, loose=.94, thick=.02, weight=.8, hang=1.0, drop=.35)

	def paint(c):
		strands(c, own.mane, own.mane_light, 12)
		c.lay(own.base, span(c.v, .16, .0) * .8)
	k.m.surf(tube([(0, .755, 1.165), *points[1:], (0, .915, .33)], [(0, .032, .030), (.10, .034, .034), (.22, .040, .042), (.27, .030, .032), (.42, .058, .062), (.65, .066, .070), (.86, .044, .046), (1, .003, .003)], front=(0, 1, .2),
		extra=lambda t, v: .010 * np.cos(t * 5) * span(v, .3, .5)), 8, 11, paint, ('steed', *bones), fine=.9)
	return bones


def horns(k, own, broken=False):
	line = [(.046, -1.000, 1.640), (.085, -.955, 1.735), (.140, -.850, 1.800), (.196, -.715, 1.800), (.235, -.600, 1.755), (.262, -.530, 1.700), (.292, -.480, 1.690)]
	table = [(0, .044, .054), (.10, .043, .052), (.40, .037, .044), (.75, .022, .026), (1, .002, .002)]
	horn = tube(line, table, front=(1, 0, .3))
	if not broken:
		k.m.surf(horn, 7, 11, horn_paint(own), 'skull', mirror=True, fine=1.2, share='horn')
		return
	k.m.surf(horn, 7, 11, horn_paint(own), 'skull', fine=1.2, share='horn')
	stump = part_of(tube([(-x, y, z) for x, y, z in line], table, front=(-1, 0, .3)), v=(0, .46))
	k.m.surf(stump, 7, 7, horn_paint(own), 'skull', fine=1.2, share='horn stump')
	end = V(-.182, -.750, 1.802)
	k.m.surf(tube([end - V(-.012, .030, .012), end, end + V(-.010, .020, .006)], [(0, .024, .028), (.6, .025, .029), (1, .002, .002)], front=(-1, 0, .3)), 7, 3, lambda c: (bone(c, '#d8c8a4'), c.lay('#6a4a38', noise(*metres(c), .010, 3, 2) * .8)), 'skull', fine=.8, share='horn break')


# ------------------------------------------------------------------ what it wears
def war_paint(k, hide, colour='#b0b0b0'):
	"""Bars drawn with three fingers over its haunch and its shoulder, in the owner's colour: thin skins on its hide, each pointed at its ends"""
	at = along(BARREL)
	skin = out_from(k.barrel, .0065)

	def paint(c):
		c.lay(colour)
		x, y = metres(c)
		# (where it has come off, the hide)
		c.lay(hide.base, span(noise(x, y, .030, c.seed, 3), .46, .64) * .90)
		c.lay(hide.base, span(noise(x, y * .3, .012, c.seed + 4, 2), .52, .76) * .70)
	for y, step, slant, u in ((.60, -.060, -.05, (.60, .79)), (-.50, -.050, .05, (.63, .80))):
		for i in range(3):
			middle = at(y + step * i)
			wide = .0125

			def edge(side, middle=middle, i=i):
				return lambda q: middle + slant * ((q - u[0]) / (u[1] - u[0]) - .5) + side * wide * np.sin(np.clip((q - u[0]) / (u[1] - u[0]), 0, 1) * math.pi) ** .55
			start, end = u[0] + .010 * i, u[1] - .012 * i
			k.m.surf(part_of(skin, (start, end), (edge(-1), edge(1))), 7, 1, paint, BODY + ('crest',), mirror=True, team=True, fine=.8, share='war paint', off=(0, None, 1.05))


def harness(k, pal, blanket=True, bones=True):
	"""Blanket, saddle, girth, breast strap, the bone it wears on its brow, reins"""
	m = k.m
	at = along(BARREL)
	off = (0, None, 1.05)
	if blanket:
		over = out_from(k.barrel, .020)

		def cloth_(c):
			cloth(c, '#b0b0b0', weave=.6, shade=.45)
			drape(c, '#b0b0b0', 4, deep=.6)
			c.flat()
			d = c.edge('lrtb')
			c.lay('#3e3e3e', c.cover(np.abs(d - .040) - .008) * .75)
			c.lay('#d0d0d0', c.cover(np.abs(d - .058) - .003) * .45)
			x, y = metres(c)
			c.lay('#5e5e5e', span(noise(x, y, .09, c.seed, 3), .55, .88) * .35)
			c.lay('#7a6650', c.cover(np.maximum(np.abs(c.x - c.wide * .27) - .050, np.abs(c.y - c.tall * .60) - .060)) * .85)
			c.lay('#54402f', span(d, .020, .0) * .8)
		tear = lambda u: at(.46) + .020 * np.sin(u * 60) + .040 * np.abs(np.sin(u * 23)) ** 3
		m.surf(part_of(over, (.205, .795), (tear, lambda u: at(-.25))), 12, 7, cloth_, BODY, both=True, team=True, fine=1.1, off=off, share='blanket')
	# (a pelt on it, then the saddle of hide on wood, a bone before and a bone behind)
	seat = [(.300, 1.330, .115, .020), (.235, 1.318, .165, .034), (.10, 1.285, .172, .040), (-.06, 1.275, .165, .040), (-.18, 1.300, .140, .036), (-.245, 1.330, .085, .022)]

	def pelt(c):
		leather(c, '#6e4630')
		c.flat()
		border(c, 'lr', .016, '#8a6a48', .6)
		stitches(c, [(-c.wide * .5, c.tall * .5), (c.wide * .5, c.tall * .5)], '#e8d8b0')
	m.surf(loft(seat, square=2.6), 10, 8, pelt, BODY, fine=.9)
	for y, z, tall, wide, lean in ((-.235, 1.310, .125, .100, -.05), (.275, 1.305, .110, .125, .06)):
		arch = [(-wide, y, z - .030), (-wide * .72, y + lean * .6, z + tall * .62), (0, y + lean, z + tall), (wide * .72, y + lean * .6, z + tall * .62), (wide, y, z - .030)]
		m.surf(tube(arch, [(0, .018, .020), (.5, .030, .022), (1, .018, .020)], front=(0, -1, 0)), 7, 9, lambda c: (bone(c, '#b5a684'), c.lay('#5a4030', np.exp(-((np.mod(c.v * 9, 1) - .5) / .07) ** 2) * .5)), BODY, fine=.9, share='saddle bone')
	strap = lambda c: (leather(c, '#5c3a28'), c.flat(), border(c, 'tb', .007, '#8a6a48', .5))
	girth = out_from(k.barrel, .012)
	m.surf(part_of(girth, (0, 1), (at(-.09), at(-.15))), 18, 1, strap, BODY, fine=.7, off=off)
	# (stirrups on their straps)
	m.surf(plate([(.205, -.035, 1.240), (.290, -.070, 1.080), (.325, -.095, .900)], [(1, 0, .5), (1, 0, .2), (1, 0, 0)], (.034, .034, .030), (.004, .004, .004)), 2, 4, strap, 'steed', mirror=True, both=True, fine=.6, share='stirrup strap')
	m.surf(tube([(.335, -.095, .915), (.262, -.105, .800), (.270, -.105, .742), (.335, -.105, .728), (.402, -.105, .742), (.412, -.105, .800), (.335, -.095, .915)], [(0, .010, .010), (.5, .014, .024), (1, .010, .010)], front=(0, -1, 0)), 4, 8, lambda c: (leather(c, '#8a5c34'), c.lay('#a08050', span(np.abs(c.u - .5), .18, .05) * .5)), 'steed', mirror=True, fine=.6, share='stirrup')
	breast(k, strap, bones)
	brow(k, pal)
	reins(k)


def breast(k, strap, teeth):
	"""A strap round the front of it from the saddle, teeth and small bones hung on it"""
	line = [V(.225, -.16, 1.150), V(.232, -.33, 1.095), V(.196, -.52, 1.055), V(.115, -.672, 1.030), V(0, -.722, 1.020)]
	line = [tuple(p) for p in line]
	out = [(1, -.1, .1), (1, -.4, .1), (.8, -.8, .1), (.4, -1, .1), (0, -1, .1)]
	k.m.surf(plate(line, out, (.042,) * 5, (.004,) * 5, lift=lambda s, v: .010), 2, 10, strap, BODY + ('crest',), mirror=True, both=True, fine=.7, share='breast strap')
	if not teeth:
		return
	for i, t in enumerate((.42, .56, .70, .84, .97)):
		at = V(*[np.interp(t, np.linspace(0, 1, 5), [p[j] for p in line]) for j in range(3)])
		way = unit(V(at[0], (at[1] + .30) * 1.2, 0))
		at = at + way * .020 - V(0, 0, .012)
		long = .125 if i % 2 else .090
		k.m.surf(tube([tuple(at), tuple(at + way * .018 - V(0, 0, long * .5)), tuple(at + way * .004 - V(0, 0, long))], [(0, .011, .011), (.3, .016, .015), (1, .002, .002)], front=tuple(way)), 4, 3, lambda c: (bone(c, '#c0b18e'), c.lay('#6a4a34', span(c.v, .24, .08) * .8)), BODY, mirror=True, fine=.6, share='fang')


def brow(k, pal):
	"""A plate of old bone over its brow and down its nose, cut with signs"""
	fn = plate([(0, -1.035, 1.700), (0, -1.115, 1.632), (0, -1.215, 1.535), (0, -1.300, 1.445)], [(0, -.62, .78)] * 4, (.115, .128, .088, .040), (.030, .034, .022, .010), low=lambda s: 1 - .02 * s ** 2, high=lambda s: .06 * s ** 2)

	def paint(c):
		bone(c, '#e2d3ac')
		c.flat()
		border(c, 'lr', .008, '#b89a6c', .7)
		for s in (-1, 1):
			c.groove([(s * .014, c.tall * .14), (s * .034, c.tall * .24), (s * .028, c.tall * .36), (s * .008, c.tall * .42)], .009, .004, 6, .8)
		c.line([(0, c.tall * .46), (0, c.tall * .92)], .016, written.STORM, .003, .92, (.2, .5))
		c.lay('#5a4232', span(noise(*metres(c), .035, c.seed, 3), .62, .85) * .5)
		c.line([(-c.wide * .30, c.tall * .20), (-c.wide * .12, c.tall * .34), (-c.wide * .20, c.tall * .55)], .005, '#3a261e', .001, .8, (.1, .6))
	k.m.surf(fn, 6, 7, paint, 'skull', fine=1.8, both=True, rim=.010, rims='lrtb', share='brow bone')


def reins(k):
	"""From the bit along the neck to a knot on the saddle's bone"""
	line = [(.052, -1.275, 1.330), (.112, -1.090, 1.350), (.135, -.840, 1.395), (.120, -.600, 1.470), (.060, -.380, 1.500), (.012, -.270, 1.470)]
	k.m.surf(tube(line, [(0, .008, .008), (1, .008, .008)], front=(0, 0, 1)), 3, 9, lambda c: leather(c, '#6a4530'), ('skull', 'poll', 'crest', 'withers', 'steed'), mirror=True, fine=.5, share='rein')


# ------------------------------------------------------------------ what is left of it
def mounted_bones(b):
	"""Its skeleton, laid down with that of who rode it (`remains.Bones`): its own horns and hooves are kept with it"""
	import remains
	V_ = b.V
	at = along(BARREL)
	barrel = loft(BARREL, square=2.15)
	top = lambda y: np.asarray(barrel(np.float64(.5), np.float64(at(y)))) - V(0, 0, .035)
	b.beads([top(y) for y in (.76, .55, .30, .05, -.20, -.42)] + [V(0, -.56, 1.33), V(0, -.74, 1.50), V(0, -.92, 1.64)], .034, ('steed', 'withers', 'crest', 'poll'))
	b.beads([V(0, .76, 1.13), V(0, .86, 1.02), V(0, .90, .80)], .018, 'steed', share='tail bones')
	for i, y in enumerate(np.linspace(-.40, .22, 8)):
		wide, low, high = (float(q) for q in (np.asarray(barrel(np.float64(.75), np.float64(at(y))))[0], np.asarray(barrel(np.float64(0), np.float64(at(y))))[2], top(y)[2]))
		wide = abs(wide) * .86
		tall = high - low
		b.rib([(0, y, high), (wide * .7, y + .01, high - tall * .08), (wide, y + .04, high - tall * .42), (wide * .74, y + .05, high - tall * .78), (wide * .16, y + .02, high - tall * .88)], .017, 'withers' if y < -.1 else 'steed', i)

	def side(s, x):
		for name, parent in (('fore', 'withers'), ('hind', 'steed')):
			one, two, end = (V_(name + part + s) for part in 'udf')
			b.rod(one, two, .032, name + 'u' + s, name + 'u')
			b.rod(two, end, .024, name + 'd' + s, name + 'd')
			b.rod(end, end + V(0, -.05, -.06), .022, name + 'f' + s, name + 'f')
			b.rod(V(x[0] * .03, one[1] + (-.03 if name == 'fore' else .10), one[2] + .30), one, .040, parent, name + ' blade')
	b.both(side)

	def face(c):
		remains.boned(c)
		c.side((0, 0, 0))
		c.lay('#1c1410', span(np.hypot((c.x - 1.050) / .040, (c.y - 1.570) / .034), 1.15, .80))
		c.lay('#1c1410', span(np.hypot((c.x - 1.345) / .055, (c.y - 1.335) / .020), 1.15, .80))
		c.line([(1.10, 1.500), (1.20, 1.425), (1.30, 1.345)], .018, '#4a3a2a', .012, .7, (.3, .5))
		teeth = span(np.abs(c.y - (1.262 + (1.36 - c.x) * .72)), .022, .012) * span(c.x, 1.16, 1.20)
		c.lay('#ece2c4', teeth)
		c.lay('#2a1e16', teeth * (np.abs(np.mod(c.x * 42, 1) - .5) > .36))
	thin = [(y, z, w * .82, d * (.86 if i < 5 else .70)) for i, (y, z, w, d) in enumerate(HEAD)]
	b.m.surf(loft(thin, (0, -.62, .78), square=2.4), 12, 12, face, 'skull', fine=2.0)
	b.m.surf(loft([(-1.02, 1.500, .040, .050), (-1.10, 1.420, .046, .034), (-1.24, 1.310, .034, .024), (-1.38, 1.205, .028, .018), (-1.395, 1.195, .003, .003)], (0, .6, -.78)), 7, 6, remains.boned, 'bit', fine=1.0)
