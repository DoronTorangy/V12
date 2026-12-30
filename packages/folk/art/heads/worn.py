"""What heroes wear on their heads and in their beards: things with a thickness, that sit on the hair and not in it"""
import math
import numpy as np
from beast import egg
from brush import noise, rgb, span
from form import tube
from heads.hair import undyed
from stuff import bone, border, gem, metal, put


def hoop(k, radius, low, high, thick, paint, bones='head', at=(0, .06), share=None, us=36, wave=None, fine=1.6):
	"""
	A band of metal about the head, `low` to `high` over the chin, in heads. `radius` (x, back): half its width and its depth; `at`: its middle;
	`wave(turn)`: how much higher its upper edge runs there
	"""
	profile = np.array(((0, 0), (0, 1), (-1, 1), (-1, 0)), 'f8')
	def fn(u, v):
		a = np.asarray(u, 'f8') * math.tau - math.pi
		q = np.asarray(v, 'f8') * 3
		out = np.interp(q, (0, 1, 2, 3), profile[:, 0]) * thick
		up = np.interp(q, (0, 1, 2, 3), profile[:, 1])
		top = high + (wave(a) if wave else 0)
		x = at[0] + np.sin(a) * (radius[0] + out)
		y = at[1] - np.cos(a) * (radius[1] + out)
		return np.stack([k.hd.at.x + x * k.hd.h, k.hd.at.y + y * k.hd.h, k.hd.at.z + (low + (top - low) * up) * k.hd.h], -1)
	h = k.hd.h
	k.m.surf(fn, us, [0, 1 / 3, 2 / 3, 1], paint, bones, fine=fine, share=share, wide=math.tau * radius[1] * h, tall=(2 * (high - low) + thick) * h,
		off=(k.hd.at.x, k.hd.at.y, None), sharp=.5)


def circlet(k, radius, low, high, colour, dark, bright, stone, size, knots=0, peak=0.0, glow=.3):
	"""A band round the brow, over the hair, `high` of it, in heads; a stone in front, where it may rise to a `peak`; `knots`: that many ribs cast in it"""
	h = k.hd.h
	def paint(c):
		metal(c, colour, dark=dark, much=.8)
		c.flat()
		outer = span(c.v, .345, .325)
		if knots:
			ribs = np.abs(np.mod(c.u * knots, 1) - .5) * 2
			c.lay(dark, span(ribs, .70, .95) * outer * .75)
			c.high = c.high - .003 * span(ribs, .70, .95) * outer
		c.lay(bright, (np.exp(-((c.v - .05) / .022) ** 2) + np.exp(-((c.v - .285) / .022) ** 2)) * .85)
	rise = (lambda a: peak * np.exp(-(a / .22) ** 2)) if peak else None
	hoop(k, radius, low, low + high, .040, paint, wave=rise)
	undyed(k)
	front = (0, .06 - radius[1] - .045, low + high * .5 + peak * .45)
	egg(k, front, (size * .82, size * .42, size), jewel_paint(stone, bright, glow), us=10, vs=8, share='circlet stone', mirror=False)
	undyed(k)


def jewel_paint(stone, setting, glow):
	"""A stone in its setting: `egg`'s card runs from its top pole down"""
	def paint(c):
		c.lay(stone, 1)
		c.lay('#ffffff', np.exp(-(((c.v - .30) / .07) ** 2 + ((c.u - .46) / .06) ** 2)) * .85)
		c.lay(rgb(stone) * .45, span(c.v, .55, .95) * .6)
		c.lay(setting, span(np.abs(c.u - .5), .17, .20))
		put(c, 'glow', glow, span(np.abs(c.u - .5), .17, .14))
	return paint


def bound(k, spot, wide, bone, colour, stone, high=.10):
	"""A clasp round a beard or a plait at `spot` (to its left, to its back, up; in heads), a stone in front"""
	def clasp(c):
		metal(c, colour, much=.6)
		c.flat()
		border(c, 'tb', .008, colour)
		gem(c, 0, c.tall * .5, high * k.hd.h * .36, high * k.hd.h * .40, stone, colour, .004)
	def fn(u, v):
		a, q = np.asarray(u, 'f8') * math.tau - math.pi, np.asarray(v, 'f8')
		out = 1 + .16 * np.sin(q * math.pi)
		x = spot[0] + np.sin(a) * wide * out
		y = spot[1] - np.cos(a) * wide * .80 * out
		h = k.hd.h
		return np.stack([k.hd.at.x + x * h, k.hd.at.y + y * h, k.hd.at.z + (spot[2] + high * (.5 - q)) * h], -1)
	k.m.surf(fn, 14, 4, clasp, bone, fine=2.2, share='clasp', off=tuple(k.H(*spot)), both=True, rim=.010)


def sea_crown(k, brass, dark, bright, pearl, radius=(.415, .485), low=.70):
	"""Orsen's: a heavy hoop with a swell cast in it, nine spires like the ribs of a shell, a pearl on every other one"""
	h = k.hd.h
	def band(c):
		metal(c, brass, dark=dark, much=.8)
		c.flat()
		outer = span(c.v, .345, .325)
		swell = np.abs(np.mod(c.v * 3 - .5 - .22 * np.sin(c.u * math.tau * 9), 1) - .5)
		c.lay(bright, np.exp(-((swell - .5) / .05) ** 2) * outer * .7)
		c.lay(dark, span(c.v, .0, .03) * span(c.v, .10, .03) * .7)
		for i in range(9):
			gem(c, c.wide * ((i + .5) / 9 - .5), c.tall * .165, .052 * h, .056 * h, pearl, bright, .012 * h, .15)
	hoop(k, radius, low, low + .150, .050, band)
	undyed(k)
	def spire(c):
		metal(c, brass, dark=dark, much=.7)
		rib = np.exp(-((np.abs(c.u - .5) - .0) / .045) ** 2) + np.exp(-((np.abs(c.u - .5) - .5) / .045) ** 2)
		c.lay(bright, rib * .75)
		c.lay(dark, np.exp(-((np.abs(c.u - .5) - .13) / .05) ** 2) * .55)
		c.high = c.high + rib * .004
	for i in range(9):
		a = i / 9 * math.tau
		front = .5 + .5 * math.cos(a)
		long = (.19 + .23 * front ** 1.5) * (1.0 if i % 2 == 0 else .74)
		def at(out, up, a=a): return (math.sin(a) * (radius[0] + .02 + out), .06 - math.cos(a) * (radius[1] + .02 + out), low + .13 + up)
		facing = (math.sin(a), -math.cos(a), .1)
		k.lock([at(-.005, -.03), at(.012, long * .5), at(-.004, long)], .082, spire, mirror=False, share='spire', flat=.34, sides=8, lines=5, front=facing,
			fine=1.6, tip=.10)
		undyed(k)
		if i % 2 == 0: egg(k, at(-.004, long + .035), (.042, .042, .046), lambda c: bead(c, pearl), us=8, vs=6, share='crown pearl', mirror=False)


def bead(c, colour):
	metal(c, colour, much=.2, sheen=.7)
	c.lay('#ffffff', span(np.hypot(c.u - .5, (c.v - .28) * 1.4), .16, .05) * .55)


def antlers(k, root, size=1.0):
	"""
	Bram's: an elk's, broad as shields. A beam out of the skull that opens into a palm, tines along its upper edge, two more over the brow.
	`root`: where the left one starts, in heads. Gives back where things may hang from it (its lower edge), in metres
	"""
	start = np.array(k.H(*root), 'f8')
	def horn(c):
		bone(c, '#d8c09a')
		c.flat()
		grain = noise(c.x * .35, c.y, .016, c.seed, 3)
		c.lay('#8a6240', span(grain, .48, .80) * .42)
		c.lay('#6e4c30', span(c.v, .22, .0) * .75)
		c.lay('#fff0d2', span(c.v, .72, 1.0) * .75)
		c.high = c.high - span(grain, .5, .8) * .003
	beam = [start + np.array(q) * size for q in ((-.03, .0, -.03), (.10, .0, -.01), (.28, -.02, .05), (.50, .02, .16), (.70, .09, .34), (.80, .14, .56))]
	# (across it and through it: round at the skull, a hand thick and a shield wide further out)
	table = [(0, .050, .050), (.12, .044, .044), (.28, .058, .040), (.48, .125, .030), (.66, .150, .026), (.84, .105, .022), (1, .020, .012)]
	table = [(v, across * size, through * size) for v, across, through in table]
	palm = tube([tuple(q) for q in beam], table, front=(0, -1, .10), square=2.0)
	k.m.surf(palm, 12, 14, horn, 'head', mirror=True, share='antler', fine=1.7)
	def tine(foot, middle, tip, thick):
		path = [tuple(np.asarray(q, 'f8')) for q in (foot, middle, tip)]
		k.m.surf(tube(path, [(0, thick, thick * .75), (.45, thick * .72, thick * .62), (.85, thick * .34, thick * .32), (1, .002, .002)], front=(0, -1, 0)),
			7, 6, horn, 'head', mirror=True, share='tine', fine=1.3)
	edge = lambda t, side: np.array(palm(np.array([side]), np.array([t]))[0], 'f8')
	# (which quarter of the way round is its upper edge, which the lower)
	quarters = [edge(.6, q) for q in (0, .25, .5, .75)]
	upper = int(np.argmax([q[2] - q[0] for q in quarters])) / 4
	lower = (upper + .5) % 1
	for i, t in enumerate((.36, .50, .64, .78, .92)):
		foot = edge(t, upper) * .85 + edge(t, lower) * .15
		lean = np.array((-.10 + .075 * i, .03 + .02 * i, 1.0))
		long = (.24, .33, .36, .30, .20)[i] * size
		tine(foot, foot + lean * long * .5 + np.array((.025, -.02, 0)), foot + lean * long + np.array((.0, -.05, 0)), .034 * size)
	for x, forward, up in ((.05, -.24, .16), (.15, -.20, .26)):
		foot = start + np.array((x, -.01, .01)) * size
		tine(foot, foot + np.array((.05, forward * .75, up * .25)) * size, foot + np.array((.06, forward, up)) * size, .030 * size)
	return [edge(t, lower) for t in (.52, .80)]


def veil(k, paint, long=2.8, wide=.80, open_=.44, folds=4, name='veil'):
	"""Cloth laid over the back of the head: it follows the skull from the crown to the nape, falls behind, opens in folds, its hem in scallops"""
	line = [k.H(0, back, up) for back, up in ((.50, .72), (.98, -.10), (1.02, -.95), (1.12, -1.90), (1.20, -long))]
	bones = k.rig.chain(name, 'head', line, stiff=.05, thick=.03, hang=1.0, drop=.8)
	def fn(u, v):
		t, v = np.broadcast_arrays(np.asarray(u, 'f8') * 2 - 1, np.asarray(v, 'f8'))
		# (on the skull)
		x, forward, up = k.hd.shape(1 - np.abs(t) * (1 - open_), 1.0 - v / .30 * .62)
		off = 1 + .155 / .36
		laid = np.stack([np.sign(t) * x * off, -forward * off, up + .12 * span(v, .18, .0)], -1)
		# (and behind her)
		bend = t * 1.15
		half = np.interp(v, (.2, .45, .75, 1), (.42, .56 * wide / .80, .70 * wide / .80, wide))
		back = np.interp(v, (.2, .27, .34, .42, .55, .80, 1), (.58, .93, 1.10, 1.13, 1.13, 1.15, 1.22))
		hem = (.13 * np.abs(np.sin(t * math.pi * 2.5)) + .32 * np.abs(t) ** 2) * span(v, .55, 1)
		down = np.interp(v, (.2, .40, .60, .80, 1), (.45, -.10, -.95, -1.90, -long)) + hem
		fold = .070 * span(v, .15, 1) * np.cos(t * math.pi * folds)
		fallen = np.stack([half * np.sin(bend) / math.sin(1.15), back - .34 * (1 - np.cos(bend)) + fold, down], -1)
		much = span(v, .16, .36)[..., None]
		p = laid * (1 - much) + fallen * much
		return np.stack([k.hd.at.x + p[..., 0] * k.hd.h, k.hd.at.y + p[..., 1] * k.hd.h, k.hd.at.z + p[..., 2] * k.hd.h], -1)
	k.m.surf(fn, 18, 15, paint, tuple(bones) + ('head',), fine=1.2, both=True, rim=.012, off=(0, k.hd.at.y - .1, None))
