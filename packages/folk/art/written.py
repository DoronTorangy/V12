"""
The names of the dead. The Windhollow bury nobody in land that is theirs, so they carry them: each on a strip of storm yellow cloth, in small dark
writing, tied to an arm, a lance, a saddle, a horn. A paint for any strip that hangs (`named`), and strips that swing by themselves (`strips`).
"""
import numpy as np
from brush import noise, rgb, span
from dress import V
from form import tube
from stuff import cloth, drape, metres

STORM = '#cc9a3a'
STORMDARK = '#7a5522'
WRITING = '#2c1c18'


def writing(c, on=1.0, line=.021, colour=WRITING, seed=0):
	"""Rows of small signs down a card, each row another name: some long, some short, some rubbed out"""
	x, y = metres(c)
	row = np.floor(y / line)
	across = c.u
	chance = np.sin(row * 12.99 + c.seed * 3.7 + seed) * 43758.5
	chance = chance - np.floor(chance)
	inside = span(across, .12, .17) * span(across, .60 + .28 * chance, .55 + .28 * chance)
	high = np.mod(y / line, 1)
	# (a sign: an upright, a hook, a dot, told apart by where it stands)
	sign = x / (line * .62) + chance * 7
	which = np.sin(np.floor(sign) * 78.2 + row * 37.7) * 43758.5
	which = which - np.floor(which)
	at = np.mod(sign, 1)
	upright = np.exp(-((at - .35) / .17) ** 2) * span(high, .16, .26) * span(high, .84, .74)
	hook = np.exp(-((high - .30 - .35 * (which > .5)) / .13) ** 2) * span(at, .20, .3) * span(at, .98, .8)
	ink = np.maximum(upright * (which > .22), hook * (which < .74))
	worn = span(noise(x, y, .05, c.seed + 9, 2), .74, .56)
	c.lay(colour, ink * inside * worn * on)


def named(colour=STORM, dark=STORMDARK, words=True, line=.021):
	"""A strip of cloth with names on it: stained at its foot, faded in its folds"""
	def paint(c):
		cloth(c, colour, weave=.3, shade=.45)
		drape(c, colour, 2, deep=.35)
		c.flat()
		if words:
			writing(c, line=line)
		x, y = metres(c)
		c.lay(dark, span(noise(x, y, .06, c.seed + 2, 3), .55, .9) * .30)
		c.lay('#5a3a22', span(c.v, .76, 1.02) * .42)
		# (the sun has had the most of the dye, and the road has put its own on it)
		c.lay('#b29a66', span(noise(x, y, .11, c.seed + 4, 4, .6), .40, .76) * .50)
	return paint


def knot(k, at, r, bones, colour=STORM, axis=(0, 0, 1), wide=.030, share='name knot'):
	"""The turn of cloth a strip is tied with: a ring about whatever it hangs on"""
	at, axis = V(*at), V(*axis) / np.linalg.norm(axis)

	def paint(c):
		cloth(c, colour, weave=.3, shade=.5)
		c.flat()
		c.lay(STORMDARK, np.exp(-((np.mod(c.v * 3 + c.u * 2, 1) - .5) / .14) ** 2) * .5)
	k.m.surf(tube([tuple(at - axis * wide), tuple(at), tuple(at + axis * wide)], [(0, r * .96, r * .96), (.2, r * 1.14, r * 1.14), (.8, r * 1.14, r * 1.14), (1, r * .96, r * .96)],
		front=(0, -1, 0) if abs(axis[1]) < .8 else (1, 0, 0)), 8, 3, paint, bones, fine=.8, share=share)


def strips(k, name, parent, at, longs, wide=.060, way=(0, 0, 0), spread=(.045, 0, 0), front=(0, -1, 0), stiff=.05, colour=STORM, team=None, weight=.8, down=5, share='name strip', joints=3):
	"""Strips that hang from one knot and swing together: one string of joints for all of them. `longs`: how long each is; `team`: which of them (a number) is of the owner's colour"""
	at, way, spread, front = V(*at), V(*way), V(*spread), V(*front)
	longest = max(longs)
	points = [at + (way + V(0, 0, -1)) * longest * t for t in np.linspace(0, 1, joints + 1)]
	bones = k.rig.chain(name, parent, [tuple(p) for p in points], stiff=stiff, thick=.02, hang=1.0, drop=.8, weight=weight)
	for i, long in enumerate(longs):
		off = i - (len(longs) - 1) / 2

		def fn(u, v, off=off, long=long, i=i):
			u, v = np.asarray(u, 'f8'), np.asarray(v, 'f8')
			s = u * 2 - 1
			side = np.cross(front, V(0, 0, 1))
			ragged = 1 - .05 * np.abs(np.sin(s * 4 + i * 2))
			place = at + (way + V(0, 0, -1)) * (long * v * ragged)[..., None]
			place = place + spread * (off * (.35 + .65 * v))[..., None] + front * (.012 * off * (1 if i % 2 else -1))
			return place + side * (s * wide / 2 * (.72 + .28 * np.minimum(v * 4, 1)))[..., None] + front * (.010 * np.sin(s * 2.4 + v * 7 + i * 2) * (.3 + v))[..., None]
		mine = team == i
		k.m.surf(fn, 2, down, named('#c6c6c6', '#5c5c62', words=False) if mine else named(colour), tuple(bones) + (parent,), both=True, team=mine, fine=1.0, share='own strip' if mine else share, rim=.006, rims='lrb')
	return bones
