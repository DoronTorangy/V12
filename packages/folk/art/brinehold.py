"""
Brinehold: a drowned coast, and the people who are still standing on it. They have opened the sea-gates on their own villages to stop an army, and it was not
enough. Nothing they wear was made for them: it has been under water, and somebody went down and fetched it. Bronze gone green, oilskin gone black, rust that runs
from every nail, whale bone, wet rope, and the rings of the drowned on a string. (The stuffs are in `brine.py`, what they hold in `brinegear.py`.)
"""
import math

import numpy as np
from mathutils import Vector

import brine
import clips
import trinkets
from form import *
from stuff import *
from beast import *
from dress import *
from frame import *
from heads import HERO, hero
from heads.hair import Chain, free, undyed
from heads.worn import hoop, veil
from kiln import mantle
from motion import Clip, keys
from brine import *

people = {}


def person(fn):
	people[fn.__name__] = fn
	return fn


def done(k, held, way, tide=TIDE):
	"""The last thing done to each of them: the sea goes over all they wear"""
	finish(k, tide)
	return k.done(held, way)


def again(state):
	"""How one of them is made in another state (`states.STATES`): all over again, on the same joints"""
	def made(m):
		if m.name not in people: return None
		was, brine.STATE['of'] = brine.STATE['of'], state
		try: other_ = said_twice(people[m.name])
		finally: brine.STATE['of'] = was
		for name, joint in m.rig.joints.items():
			if name in other_.rig.joints: continue
			other_.rig.joints[name] = joint
			other_.rig.ends[name] = m.rig.end(name)
		# (a second look is never seen so near as the first)
		other_.size = min(other_.size, 1024)
		return other_
	return made


def oiled(tone=OIL, folds=0, more=None, deep=.8, patches=0, foot=0, sides='', salt=1.0):
	"""Oilskin, ready to be laid on anything"""
	def paint(c):
		oilskin(c, tone, folds, deep, salt=salt)
		for i in range(patches): patch(c, i, rgb(tone))
		if more:
			more(c)
			c.flat()
		if foot: frayed(c, foot, '#6b665a')
	return paint


def sailed(tone=CANVAS, folds=3, more=None, deep=.8, patches=0, foot=.04, tides=.8):
	"""Old sail, ready to be laid on anything"""
	def paint(c):
		canvas(c, tone, folds, deep, patches, tides=tides)
		if more:
			more(c)
			c.flat()
		if foot: frayed(c, foot, '#6b6252')
	return paint


def knitted(tone='#66696a', more=None):
	def paint(c):
		knit(c, tone)
		if more:
			more(c)
			c.flat()
	return paint


def bronzed(more=None, sides='lrtb', chips=.012, tone=BRONZE, green=.5, rust=.25, ribs=0, grown=.0, nails=0):
	"""A plate of theirs: green, ribbed as a shell, its edges eaten, something growing on it. `nails`: so many iron ones along its foot"""
	def paint(c):
		bronze(c, tone, green=green, rust=rust)
		if ribs: shellribs(c, ribs)
		if more:
			c.flat()
			more(c)
		c.flat()
		eaten(c, sides, chips)
		if nails: riveted(c, [(c.wide * (q - .5), c.tall * .12) for q in np.linspace(.10, .90, nails)], .0065, c.tall * .55)
		if grown: barnacled(c, grown)
	return paint


def ironed(more=None, sides='lrtb', chips=.010, tone=IRON, rust=.55, nails=0):
	"""A plate of iron, rusting"""
	def paint(c):
		iron(c, tone, rust=rust)
		if more:
			c.flat()
			more(c)
		c.flat()
		eaten(c, sides, chips)
		if nails: riveted(c, [(c.wide * (q - .5), c.tall * .14) for q in np.linspace(.12, .88, nails)], .0065, c.tall * .6)
	return paint


def hides(more=None, tone='#5a4f49'):
	def paint(c):
		hide(c, tone)
		if more:
			more(c)
			c.flat()
	return paint


def sign(c, x, y, r, much=.8, colour='#e2e2e2'):
	"""The sign of Lantern Harbor, painted once and mostly gone: a lamp's rays over three waves"""
	c.mask = span(noise(c.x, c.y, r * .32, c.seed + 91, 3), .34, .54)
	for i in range(5):
		a = (i - 2) * .52
		s, q = math.sin(a), math.cos(a) * -c.down
		c.line([(x + s * r * .30, y + q * r * .30), (x + s * r * 1.02, y + q * r * 1.02)], r * .15, colour, 0, much, (.05, .4))
	c.lay(colour, c.cover(np.hypot(c.x - x, c.y - y) - r * .17) * much)
	for i in range(3):
		low = y + c.down * r * (.34 + .25 * i)
		wave = [(x + r * (q / 4 - 1) * (1 - .12 * i), low + r * .07 * (1 if q % 2 else -1)) for q in range(9)]
		c.line(wave, r * .10, colour, 0, much, (.1, .1))
	c.mask = 1.0


def handy(tone, wrapped=None):
	"""A bare hand that works with tar: light at the knuckles alone, dark in every crease. `wrapped`: a rag of this colour round the palm"""
	def paint(c):
		skin(c, tone, WINDBURN)
		c.flat()
		x, y = metres(c)
		c.colour = c.colour * .80
		c.lay('#54463e', span(noise(x, y, .035, c.seed + 5, 3), .36, .66) * .72)
		c.lay('#3d332f', span(c.v, .62, 1.0) * .30)
		if getattr(c, 'finger', 0): return
		knuckles(c)
		if wrapped: cloth(c, wrapped, span(np.abs(c.v - .30), .13, .11), weave=0)
	return paint


def cloak(k, low, wide, back, paint, top=None, folds=3, fold_=.022, hug=.12, high=.05, many=5, down=10, across=12, rip=.30, fine=.85, inside=None, stiff=.055):
	"""A flag for a cloak. It is cut in one piece and not as two halves alike, or every stain on it would come twice, side by side (`Kin.cape`)"""
	top = k.nk - .035 if top is None else top
	bones = cape_bones(k.rig, top, low + .02, back, many=many, stiff=stiff)
	fall = cape(top, low, wide, back, folds, fold_, hug=hug, high=high)
	if not k.m.dry: fall = clear(fall, [(k.torso.field, .046)], way=(0, 1, 0))
	k.m.surf(torn(fall, rip, 4), across, down, paint, tuple(bones) + ('chest',), both=True, team=True, fine=fine, off=(0, -.4, None),
		inside=inside or sailed('#6c675c', 3))


# (faces: wind and salt, and no sleep)
PALE, WINDBURN = '#b9a090', '#9c4f43'


def fincrest(k, a0=-.30, a1=1.02, high=(.10, .46, .60, .52, .34, .10), rays=13, base=.52, seed=2):
	"""The fin of a fish along the top of a helm, dried and torn, its rays bare at the ends: from over the brow (a0) to the nape, in turns of a right angle"""
	hd, h = k.hd, k.hd.h
	y, z = hd.at.y, hd.at.z + .52 * h
	def fn(u, v):
		u, v = np.asarray(u, 'f8'), np.asarray(v, 'f8')
		a = (a0 + (a1 - a0) * u) * math.pi / 2 + .16 * v
		ray = np.abs(np.cos(u * rays * math.pi / 2))
		top = np.interp(u, np.linspace(0, 1, len(high)), high) * (1 - .55 * (1 - ray) * ragged(u * 2.3, seed)) * (1 - .30 * span(ragged(u * 1.1, seed + 3), .62, .9))
		r = (base - .10 + (top + .10) * v) * h
		w = (.050 * (1 - v) ** .7 + .006) * h
		return np.stack([w + 0 * a, y + np.sin(a) * r * 1.04, z + np.cos(a) * r], -1)
	def paint(c):
		owners(0, foot=0)(c)
		ray = np.abs(np.cos(c.u * rays * math.pi / 2))
		c.lay('#7d705a', np.exp(-((1 - ray) / .10) ** 2) * .85)
		c.lay('#4d4d4d', np.exp(-(ray / .25) ** 2) * .55)
		c.lay('#505050', span(c.v, .45, .0) * .60)
		c.high = c.high + .004 * ray ** 2
	k.m.surf(fn, 26, 3, paint, 'head', mirror=True, team=True, fine=1.3, off=(-1, None, None))


def roping(c, x, w):
	"""The border of what they sew (`Pal.hem`): a cord laid along it"""
	q = np.mod(x, .030) / .030
	c.lay(CORD, .9)
	c.lay(DARK, np.exp(-((np.abs(q - .5) - np.abs(w) * .45) / .10) ** 2) * .7)


P = Pal(lambda c, on=None: bronze(c, on=on), '#6f6b52', '#3c382e', CANVAS, OIL, '#5a4f49', '#a9b3a8', roping, .011, .7)

KRAKEN, KRAKENDARK, SUCKER = '#6f5f68', '#3b3039', '#b3a598'


def tentacle(c, base=KRAKEN, dark=KRAKENDARK, sucker=SUCKER, many=13):
	"""The arm of a kraken, the colour of a bruise: wet, scarred, two rows of suckers down the side that is u .5, some torn out"""
	x, y = metres(c)
	leather(c, base, worn=.3)
	c.lay(dark, span(noise(x, y, .07, c.seed, 3), .48, .80) * .70)
	c.lay('#8f7a76', span(noise(x, y, .030, c.seed + 3, 2), .62, .85) * .55)
	c.lay('#5d6a62', span(noise(x, y, .11, c.seed + 5, 3), .56, .80) * .50)
	c.lay(dark, span(c.v, .30, .0) * .5)
	c.flat()
	a = np.abs(c.u - .5)
	c.lay(sucker, span(a, .20, .14) * .50)
	row = c.v * many
	own = np.mod(np.sin(np.floor(row) * 41.7 + np.sign(c.u - .5) * 17.3 + c.seed) * 437.5, 1)
	q = np.mod(row, 1) - .5
	r = np.hypot((a - .085) / .062, q / .36) * (1 + .22 * own)
	there = own < .88
	c.lay(rgb(dark) * .9, span(r, 1.20, .92) * .6)
	worn = span(noise(x, y, .028, c.seed + 9, 3), .34, .66)
	c.lay(sucker, span(r, .95, .72) * there * (.35 + .45 * worn))
	c.lay('#7a4a44', span(r, .95, .60) * ~there * .8)
	c.lay(rgb(dark) * .9, span(r, .50, .22) * there * (.5 + .3 * own))
	c.high = c.high + .004 * span(r, 1.1, .8) * there
	c.flat()


@person
def shoalguard():
	"""Who holds the wall. He was given the armour of a man who went down in it, and it has not been dry since"""
	k = Kin('shoalguard', 1.04, 1.04, shin=.40, thigh=.40, head=.245, upper=.30, fore=.27, hand=.15)
	m, r = k.m, k.rig
	hp, ch, nk = k.hp, k.ch, k.nk
	h = k.strings('tabard', hp + .05, .34, (.19, .15), 'fb')
	end = now('laststand')

	k.trunk(knitted('#605f5b'), .6)
	def cuirass(c):
		bronze(c, green=.52, rust=.30)
		c.front((0, 0, 0), both=True)
		# (the ribs of a shell, from the breastbone out)
		for x, y in ((.050, .255), (.105, .235), (.160, .185), (.190, .110)):
			ribbon(c, [(.004, ch - .035), (x * .42, ch + y * .35), (x, ch + y)], .013, '#4f6a61', .4, .003, taper=(.5, .25), shade=.45)
		ribbon(c, [(0, ch - .038), (.06, ch - .028), (.13, ch + .010), (.215, ch + .075)], .015, '#3a4c46', .5, .005)
		riveted(c, [(.030, ch - .062), (.080, ch - .052), (.135, ch - .025), (.185, ch + .015)], .0060, .09)
		c.front((0, 0, 0), both=True, back=True)
		ribbon(c, [(.0, ch + .02), (.08, ch + .10), (.17, ch + .20)], .012, '#3a4c46', .5, .005)
		c.flat()
		eaten(c, 'tb', .016)
		barnacled(c, .34, where=span(c.v, .55, 1))
	k.over(lambda u: nk - .040 + .012 * np.sin(u * math.pi) - .022 * (u < .5) * (1 - u * 2) ** 2,
	lambda u: ch - .085 - .045 * np.exp(-(u / .22) ** 2) + .020 * ragged(u * 2, 1),
		lambda u, v: .018 + .010 * np.exp(-((v - .42) / .22) ** 2) * (u < .55) + .010 * ease((v - .85) / .15), cuirass, 11, 9, 1.7, .014)
	for i in range(2):
		foot = ch - .150 - i * .052
		k.over(ch - .060 - i * .055, lambda u, foot=foot, i=i: foot - .028 * np.exp(-(u / .25) ** 2) + .014 * ragged(u * 3, 3 + i), lambda u, v: .014 + .012 * v,
		ironed(sides='b', tone='#646565', rust=.62),
			8, 2, 1.1, .010, 'b', share='belly lame')
	k.belt(hides(lambda c: iron(c, on=c.cover(np.abs(np.abs(c.x) - c.wide * .47) - .022))), high=.07, by=.024, fine=1.5)
	k.flap(P, 0, .92, .40, h['f'], oiled('#4f4c49', 3, foot=.05), team=False, hem=False, point=.07, r=(.180, .145), name='front', rip=.34, across=8)
	k.flap(P, math.pi, 1.3, .38, h['b'], oiled('#4f4c49', 4, foot=.05), team=False, hem=False, r=(.180, .145), name='back', rip=.26)
	k.hip(bronzed(ribs=5, grown=.30), .62, .235, .150, lambda s: 1.02 - .14 * s ** 2 + .05 * np.sin(s * 9), share='tasset')
	k.hip(ironed(nails=3), 1.62, .215, .150, lambda s: 1.0 - .16 * s ** 2 + .06 * np.sin(s * 7 + 1), share='tasset iron')

	k.arm(knitted('#64635f', lambda c: creases(c, (.10, .20, .31, .44), '#64635f', .016)), 1.10, (0, .62), .8)
	k.cuff(bronzed(ribs=3, green=.45, nails=0), (.55, .97), 1.10, rim=.012)
	bindings(k, 'arm', (.60, .84), ropeturns(TARRED), 1.16, 5, .012, 'r', share='arm rope')
	k.fist(hides(knuckles), 1.02, thumb=hides())
	k.shoulder(bronzed(ribs=7, green=.62, rust=.15, grown=.42, chips=.016), 1.06, low=lambda s: 1.02 - .16 * s ** 2 + .06 * np.sin(s * 11), fine=2.0, rim=.018,
		us=15, one='l')
	if end: bindings(k, 'arm', (.10, .42), bandage(bled=.6), 1.12, 5, .014, 'r', share='bandage')
	else:
		k.shoulder(ironed(nails=5, sides='lrb', chips=.014), .92, low=lambda s: .92 - .20 * np.abs(s + .2) + .05 * np.sin(s * 9), fine=1.7, rim=.016, us=13, one='r')
	k.lame(ironed(tone='#646565'), .02, 1.0, low=lambda s: 1 - .12 * s ** 2 + .05 * np.sin(s * 8), share='arm lame')
	at = V(*k.sh)
	barnacles(k, [(at + V(.075, -.075, .105), (.45, -.45, .9), 6), (at + V(.120, .070, .050), (.8, .5, .5), 5)], ('shoulder.l', 'upperarm.l'), .021)
	coral(k, at + V(.045, .055, .110), (.25, .45, 1), .17, ('shoulder.l', 'upperarm.l'), 4, .017, 3)

	k.leg(oiled('#514e4c', more=lambda c: creases(c, (.30, .44, .60, .80), '#514e4c', .024)), 1.06, (0, .62), .06, fine=.7)
	def greave(c):
		bronze(c, green=.40, rust=.30)
		c.flat()
		hide(c, '#4f4540', span(np.abs(c.u - .5), .27, .275))
		ribbon(c, [(0, c.tall * .2), (0, c.tall)], .013, '#4f6a61', .4, .004)
		for q in (.35, .62): ribbon(c, [(-c.wide * .5, c.tall * q), (-c.wide * .27, c.tall * q)], .018, TARRED, .1, .003)
		for q in (.35, .62): ribbon(c, [(c.wide * .5, c.tall * q), (c.wide * .27, c.tall * q)], .018, TARRED, .1, .003)
		riveted(c, [(s * c.wide * .25, c.tall * q) for s in (-1, 1) for q in (.35, .62)], .0065, .07)
		eaten(c, 'tb', .014)
		barnacled(c, .36, where=span(c.v, .5, 1))
	k.greave(greave, size=1.06, baggy=.06)
	k.knee(bronzed(ribs=5, green=.4), fine=1.3)
	bindings(k, 'leg', (.42, .50), ropeturns(TARRED), 1.10, 3, .012, 'r', share='leg rope')
	k.foot(hides(lambda c: (iron(c, on=span(c.v, .70, .74) * span(np.abs(c.u - .5), .30, .285)), c.lay(DARK, span(np.abs(c.u - .5), .37, .39) * .8)), '#514843'),
		1.10)

	hd = k.head(lambda c, hd: draw(c, hd, '#a68c7e', WINDBURN, '#46292a', '#2f2a2a', '#7b9a94', '#7f5148', stubble=.85, stubbled='#4b4442', frown=.75, thick=1.25,
	look='hooded', eye=1.04, full=(1.0, 1.1),
		shadow=.45, tail=-.012, age=.9, bags=1.9, hollow=1.6, light='#f3e2d2'), .238, jaw=1.14, brow=1.1, chin=1.25, nose=1.0, nosew=1.25, neck=1.15, box=2.6,
		mouthw=1.10, gap=1.03, bones=1.03)
	def helm(c):
		bronze(c, green=.60, rust=.20)
		c.side((0, hd.at.y, hd.at.z), hd.h)
		c.mask = 1.0
		for x, y in ((-.05, .30), (.12, .26), (.26, .24), (.40, .26)):
			ribbon(c, [(x * .55 + .02, .98), (x * .9, .70), (x, y)], .040, '#4f6a61', .4, .003, taper=(.4, .3), shade=.45)
		c.front(tuple(hd.at), hd.h, both=True)
		ribbon(c, [(0, .72), (.10, .735), (.20, .70), (.29, .60)], .050, '#3a4c46', .5, .006)
		c.flat()
		eaten(c, 'b', .012)
		barnacled(c, .28, where=span(c.v, .5, 1) * span(c.u, .3, .7))
	k.cap(helm, [(0, .665), (.13, .660), (.185, .60), (.235, .16), (.34, .06), (.46, .16), (.60, .12), (.80, .04), (1, .02)], .085, fine=1.8, rim=.014)
	fincrest(k)
	k.collar(ironed(nails=4))
	cable(k, necklace(k, .11, .040, nk - .002), ('chest', 'neck'), .023)
	cable(k, necklace(k, .055, .052, nk + .024), ('chest', 'neck'), .021)
	weed(k, 'kelp.l', 'chest', k.spot(.72, nk - .11, .045), .34, (.02, -.02, 0), .055, 3, 4)
	cloak(k, .40, (.205, .40), (.120, .30), owners(6, patches=1, mark=lambda c: sign(c, 0, c.tall * .36, .15)), rip=.46 if end else .30,
		inside=sailed('#6c675c', 3))
	rings(k, 'shells', k.spot(.85, hp + .05, .08), 6, .22)
	k.pouch(-1.25, .055, '#544a43', '#6b5d4a')
	k.gourd(1.45, .054, '#5d5348', TARRED)
	if end: k.strap(sling(), 1, .10, .058, share='bandage strap')
	return done(k, [('shoal_blade', 'handslot.r'), ('shell_shield', 'handslot.l')], clips.swordsman(r))


@person
def netmender():
	"""Who mends and hauls and digs. The sea has taken the fish with everything else; he goes out for what floats. All he wears was a sail, and the sun has eaten it white"""
	k = Kin('netmender', wide=1.02, waist=1.04, belly=.0)
	m, r = k.m, k.rig
	hp, ch, nk = k.hp, k.ch, k.nk
	k.strings('smock', hp + .05, hp - .30)
	end = now('laststand')
	SMOCK, FLESH_ = '#7f7867', '#9d7d6b'

	def smock(c):
		canvas(c, SMOCK, 4, .8, tides=.8)
		c.lay('#5f5342', span(noise(*metres(c), .10, c.seed + 9, 4), .50, .78) * .50)
		c.front((0, 0, 0), both=True)
		skin(c, FLESH_, WINDBURN, c.cover(within(c.x, c.y, [(-.01, nk + .1), (.075, nk + .06), (.045, nk - .06), (0, nk - .15), (-.01, nk - .15)])))
		stitches(c, [(.078, nk + .02), (.050, nk - .06), (0, nk - .165)], '#6b5d4a')
		for a, b in (((0, nk - .10), (.042, nk - .075)), ((0, nk - .125), (.028, nk - .105))): c.line([a, b], .006, '#6b5d4a')
	k.trunk(smock, 1.2)
	k.robe(P, hp + .06, hp - .22, (.235, .185), sailed(SMOCK, 4, patches=2, foot=.06), folds=5, fold_=.016, name='hem', hem=False, flare=1.0, down=5, across=10,
		off=.010, rip=.34)
	k.over(lambda u: ch - .02 - .02 * u - .02 * ragged(u * 2, 1), lambda u: hp + .015 + .02 * ragged(u * 2.4, 3), lambda u,
		v: .020 + .010 * np.sin(v * 11 + u * 5) ** 2, owners(0, foot=0), 9, 5, team=True, fine=1.3)
	k.belt(ropeturns(TARRED, .018), high=.055, by=.030, fine=1.3)
	k.tail('sash.l', 'hips', [(.12, -.13, hp + .04), (.150, -.19, hp - .10), (.165, -.22, hp - .26), (.17, -.22, hp - .46)], .11, owners(2), team=True, rip=.38,
		across=5)

	def net(c):
		x, y = metres(c)
		c.lay('#3e3833', 1)
		x_ = x + .010 * (noise(x, y, .05, 3, 2) - .5) * 2
		y_ = y + .010 * (noise(x, y, .05, 5, 2) - .5) * 2
		a, b = (x_ + y_) / .040, (x_ - y_) / .040
		line = np.minimum(np.abs(np.mod(a, 1) - .5), np.abs(np.mod(b, 1) - .5))
		gone = span(noise(x, y, .06, 9, 2), .70, .64)
		on = np.exp(-(line / .10) ** 2) * gone
		c.lay('#8a7c66', on)
		c.high = c.high + .004 * on
		knot = np.exp(-((np.abs(np.mod(a, 1) - .5) / .16) ** 2 + (np.abs(np.mod(b, 1) - .5) / .16) ** 2)) * gone
		c.lay('#a59780', knot * .8)
		c.lay(WEED, span(noise(x, y, .07, 11, 3), .62, .74) * .8)
		c.flat()
	y = k.yn
	for side, front, off in ((-1, -1, (0, .1, ch)), (1, 1, (0, 0, ch))):
		q = [(-.17, y - .015, nk - .035), (-.04, y + front * .150, ch + .155), (.09, y + front * .165, ch + .035), (.205, y + front * .06, hp + .12)]
		o = [(-.4, front * .4, 1), (0, front, .5), (.2, front, .1), (1, front * .6, .1)]
		m.surf(torn(plate(q, o, (.14, .17, .18, .15), (.012,) * 4), .12, 3), 7, 8, net, ACROSS, both=True, fine=1.3, rim=.016, off=off, share='net')

	def bare(c):
		skin(c, FLESH_, WINDBURN)
		c.flat()
		for q in (.40, .425, .45): c.line([(-c.wide * .5, c.tall * q), (0, c.tall * (q + .006)), (c.wide * .5, c.tall * q)], .006, '#3d4a4e', 0, .75)
		c.lay('#8d5448', span(noise(*metres(c), .05, 5, 3), .60, .80) * .5)
	k.arm(bare, 1.02, fine=1.1)
	k.arm(sailed(SMOCK, 0, lambda c: creases(c, (.3, .6), SMOCK), foot=.05), 1.15, (0, .34), lines=4)
	bindings(k, 'arm', (.76, .98), bandage(), 1.04, 4, .010, 'both', share='wrist rags')
	k.fist(handy(FLESH_), 1.05)
	k.leg(sailed('#6f6a60', 0, lambda c: creases(c, (.2, .42, .6, .8), '#6f6a60', .024), patches=1, foot=.06), 1.08, (0, .66), .14, fine=.8, lines=7)
	k.leg(lambda c: skin(c, FLESH_, WINDBURN), 1.0, (.58, 1), fine=.6, lines=4)
	bindings(k, 'leg', (.76, .98), bandage('#837a6a'), 1.06, 4, .014, share='foot rags')
	k.foot(bandage('#7b7264'), 1.10)

	hd = k.head(lambda c, hd: draw(c, hd, '#b3937f', WINDBURN, '#50322f', '#6d6152', '#7f9f9c', '#8d5a4e', stubble=.7, stubbled='#6d6355', frown=.45, thick=1.3,
	age=1.0, mouth=.4, look='droop', eye=.92, bags=1.0, tail=-.022,
		hollow=1.5, light='#f4e4d4'), .252, jaw=1.06, nose=1.45, nosew=1.5, cheek=.9, chin=1.0, neck=1.10, wide=1.02, jowl=1.0, tip=-.018, snub=.014)
	hair = locks('#6f6252', '#a59a86', 14)
	k.cap(hair, [(0, .80), (.15, .74), (.22, .50), (.34, .42), (.5, .20), (1, .12)], .07)
	k.beard(hair, .28, .56)
	k.tache(hair, .16, .10, .045)
	def reed(c):
		cloth(c, '#7c7261', weave=0, shade=.6)
		x, y = metres(c)
		weave = np.sin(c.u * 26 * math.pi + 1.2 * noise(x, y, .08, 3, 2)) * np.sin(c.v * 11 * math.pi + 1.2 * noise(x, y, .08, 5, 2))
		c.high = c.high + .003 * weave
		c.lay('#4d4333', span(-weave, .2, 1) * .34)
		c.lay('#b5a888', span(weave, .4, 1) * .14)
		c.lay('#5a5040', span(noise(x, y, .10, 7, 4), .50, .76) * .6)
		c.lay(TARRED, np.exp(-((c.v - .38) / .045) ** 4) * .85)
		frayed(c, .035, '#5d523e')
	def shape(u, v):
		a, v = np.asarray(u) * math.pi, np.asarray(v)
		R = np.interp(v, [0, .12, .36, .46, 1], [.0, .24, .44, .50, .96]) * (1 - .22 * ragged(np.asarray(u) * 2.3, 2) * span(v, .5, 1))
		z = np.interp(v, [0, .12, .36, .46, 1], [1.18, 1.17, .92, .84, .66]) + .07 * np.cos(a * 2) * v ** 3
		return np.stack([hd.at.x + np.sin(a) * R * hd.h * .96, hd.at.y - np.cos(a) * R * hd.h + .02 * hd.h, hd.at.z + z * hd.h], -1)
	m.surf(shape, 14, [0, .12, .24, .36, .46, .72, 1], reed, 'head', mirror=True, both=True, fine=1.4, off=(0, hd.at.y, hd.at.z), rim=.010, rims='b')

	# (a creel as big as he is wide, and what he found today)
	w_, f_, b_, y_ = k.round_(nk - .04)
	o = V(0, y_ + b_ + .17, nk + .06)
	def creel(c):
		wood(c, '#83735c')
		x, y = metres(c)
		c.flat()
		stave = np.mod(c.u * 20 + .5 * (np.floor(c.v * 12) % 2) + .3 * (noise(x, y, .06, 3, 2) - .5), 1) - .5
		c.lay('#3a3027', np.exp(-(stave / .13) ** 2) * .55)
		c.lay('#3a3027', np.exp(-((np.mod(c.v * 12 + .3 * noise(x, y, .1, 4, 2), 1)) / .12) ** 2) * .60)
		c.lay(SLIME, span(c.v + .4 * (noise(x, y, .08, 5, 3) - .5), .6, 1.0) * .65)
		c.lay('#a59a80', span(c.v, .09, .04) * .6)
	trinkets.turned(k, tuple(o), [(0, .165), (.015, .185), (.05, .180), (.25, .165), (.42, .125), (.45, .001)], creel, 'chest', 14, 1.2)
	m.surf(tube([tuple(o + V(math.sin(a) * .176, math.cos(a) * .176, -.215 + .008 * math.sin(a * 3))) for a in np.linspace(0, math.tau, 17)],
	[(0, .040, .010), (1, .040, .010)], front=(0, 0, 1)), 4, 16, owners(0, foot=0), 'chest',
		fine=1.0, team=True, share='creel band')
	def fish(c):
		fishskin(c, '#7c8987', .016)
		c.flat()
		c.lay('#a9aca2', span(np.abs(c.u - .5), .16, .05) * .5)
		for u in (.25, .75): c.lay('#1a1c1d', c.cover(np.hypot((c.u - u) * c.wide, (c.v - .82) * c.tall) - .008))
		c.lay('#5b3b34', span(noise(*metres(c), .04, 3, 3), .62, .78) * .6)
	for x, y_, long, lean in ((-.07, .02, .24, -.10), (.06, -.04, .28, .12)):
		p = o + V(x, y_, -.06)
		m.surf(tube([p, p + V(lean * .4, 0, long * .5), p + V(lean, .0, long)], [(0, .030, .055), (.45, .035, .060), (.85, .022, .034), (1, .004, .006)],
			front=(1, 0, 0)), 7, 6, fish, 'chest', fine=1.2, share='fish')
	# (and a spar somebody will burn, and weed)
	m.surf(tube([tuple(o + V(.02, .08, -.10)), tuple(o + V(-.05, .10, .20)), tuple(o + V(-.10, .11, .42))], [(0, .022, .018), (.9, .020, .016), (1, .012, .006)],
		front=(0, 1, 0)), 6, 3, lambda c: planks(c), 'chest', fine=.9, share='spar')
	weed(k, 'creel weed', 'chest', o + V(.09, .15, -.01), .34, (0, .02, 0), .055, 3, 5)
	k.strap(hides(tone='#5d5046'), -1, share='creel strap')
	k.satchel(1.10, .24, .20, .12, '#5d5046', '#70614f', metal_='#6d7172', side=-1)
	k.coil(-.95, .095, .019, '#75674f')
	k.pouch(-.42, .048, '#564b43', '#6b5d4a')
	hung(k, 'fish', 1.62, [('shell', '#a39b8a'), ('bead', '#59655f'), ('tooth', '#a39984')], .28)
	if end: k.strap(sling(bled=.4), 1, .10, .040, share='bandage strap')
	return done(k, [('bill_hook', 'handslot.r')], clips.worker(r))


@person
def barbcaster():
	"""A harpooner. She has the oilskin of her father and the eye of nobody: the line took hers when it ran out. Stiff with salt, all of it; it stands when she takes it off"""
	k = Kin('barbcaster', woman=True, shoulder=.215)
	m, r = k.m, k.rig
	hp, ch, nk = k.hp, k.ch, k.nk
	end = now('laststand')
	COAT = '#4b4846'

	def vest(c):
		oilskin(c, COAT)
		c.front((0, 0, 0), both=True)
		# (an apron of fish skin over it, tied on)
		on = c.cover(within(c.x, c.y, [(-.01, nk - .10), (.060, nk - .095), (.095, ch + .02), (.105, hp), (-.01, hp - .1)])) * span(-c.out[..., 1], .0, .3)
		fishskin(c, '#7f867f', on=on)
		c.front((0, 0, 0), both=True)
		stitches(c, [(.056, nk - .10), (.090, ch + .02), (.099, hp)], '#c3bba8')
	k.trunk(vest, 1.4)
	k.belt(lambda c: ropeturns(TARRED, .019)(c), high=.060, by=.020, fine=1.4)
	k.robe(P, hp + .06, .28, (.255, .235), oiled(COAT, 4, deep=.95, patches=1, foot=.07), folds=5, open_=.13, name='coat', hem=False, across=8,
		rip=.34 if end else .16)
	front = tuple('coat.f.%d' % i for i in (1, 2, 3))
	k.flap(P, 0, .66, .52, front, lambda c: (fishskin(c, '#7f867f'), drape(c, '#7f867f', 2, deep=.5), c.flat(),
	c.lay(BLOOD, span(noise(*metres(c), .07, 4, 3) + .2 * c.v, .62, .74) * .55), frayed(c, .04, '#4a3f38')),
		team=False, hem=False, point=.05, across=6, r=(.150, .112), rip=.22)
	k.arm(oiled(COAT, more=lambda c: creases(c, (.12, .24, .36, .5, .62), COAT)), 1.02, (0, .75), fine=1.0)
	k.cuff(hides(lambda c: (iron(c, on=span(np.abs(c.v - .5), .36, .39)), riveted(c, [(c.wide * q, c.tall * .07) for q in (-.3, 0, .3)], .005, .05)), '#5e524a'),
		(.60, .97), .98, flare=.014)
	bindings(k, 'arm', (.62, .90), bandage(bled=.3), 1.0, 5, .010, 'r', share='hand rags')
	k.fist(handy('#a08373', '#736c60'), 1.0)
	k.leg(sailed('#6f695e', 0, lambda c: creases(c, (.3, .5, .7), '#6f695e', .02), foot=0), 1.0, (0, .7))
	k.greave(hides(lambda c: [ribbon(c, [(-c.wide * .5, c.tall * q), (c.wide * .5, c.tall * q)], .016, TARRED, .1, .003) for q in (.30, .62, .84)], '#514843'),
		(.50, 1), by=.012, top=.024)
	k.foot(hides(lambda c: c.lay(DARK, span(np.abs(c.u - .5), .36, .38) * .7), '#514843'), 1.0)
	k.shoulder(bronzed(ribs=5, green=.62, grown=.35, chips=.014), .82, low=lambda s: 1.0 - .16 * s ** 2 + .06 * np.sin(s * 9), one='l')
	at = V(*k.sh)
	barnacles(k, [(at + V(.070, -.060, .075), (.5, -.5, .8), 5)], ('shoulder.l', 'upperarm.l'), .018)

	k.head(lambda c, hd: draw(c, hd, '#b69c8b', '#a35748', '#54302f', '#5d4034', '#7f9f8c', '#8d574e', frown=.85, thick=.9, freckles=.8, shadow=.55, age=.45,
	look='narrow', eye=1.08, tilt=.08, mouth=.7, full=(.7, .8), hollow=1.7, arch=.006,
		bags=.7, light='#f6e6d8'), .246, jaw=.90, wide=.94, nose=1.35, nosew=.88, hook=.018, chin=1.35, cheek=1.3, bones=1.06, tip=-.022, mouthy=-.012, mouthw=1.12)
	k.eyepatch('#3a3331', '#6b5d50')
	hair = locks('#6b4334', '#a87a60', 12)
	k.cap(hair, [(0, .86), (.12, .80), (.19, .52), (.30, .30), (.5, .2), (1, .1)], .06, fine=1.2)
	for s, low, out in ((1, .02, .33), (1, .26, .29), (-1, .16, .33), (-1, .36, .28)):
		k.lock([(.10 * s, -.33, .90), (.22 * s, -.43, .72), (out * s, -.38, .48), (out * s * 1.02, -.31, low)], .050, hair, mirror=False, share='lock', tip=.12)
	k.cap(lambda c: (oilskin(c, COAT, 3, .6), frayed(c, .03, '#8b8578')), [(0, .97), (.12, .93), (.20, .72), (.27, .30), (.36, -.02), (.55, -.22), (1, -.26)],
	.17, 1.05, both=True, inside=oiled('#3f3a38', salt=.3), back=.08,
		fine=1.4)

	# (the owner's colour: a boat's flag, torn in half, about her shoulders, and what is left of it behind her)
	k.over(lambda u: nk + .035, lambda u: nk - .10 - .03 * np.cos(u * math.pi) - .07 * ragged(u * 2.4, 2), lambda u,
	v: .030 + .045 * v + .006 * np.sin(u * 19) * v, owners(4, .8, foot=.03), 14, 5, team=True, both=True,
		inside=sailed('#6c675c', 0), fine=1.4, bones=('chest', 'neck', 'shoulder.l'), rim=.010, rims='b')
	y = k.yn
	for s, x, low in (('l', .03, .66), ('r', -.03, .48)):
		k.tail('scarf.' + s, 'chest', [(x, y + .13, nk - .01), (x * 2.2, y + .24, nk - .10), (x * 3.4, y + .32, nk - .28), (x * 4, y + .36, nk - low)], .13,
			owners(2, .8), team=True, front=(0, 1, 0), rip=.40, across=5)

	# (four spare irons in a sleeve across her back, thick as her arm)
	w_, f_, b_, y_ = k.round_(ch - .06)
	o = V(0, y_ + b_ + .10, ch - .06)
	way = unit(V(.55, .10, 1))
	side = unit(np.cross(way, V(0, 1, 0)))
	m.surf(tube([o, o + way * .25, o + way * .52], [(0, .06, .05), (.1, .085, .07), (.9, .095, .075), (1, .098, .078)], front=(0, 1, 0)), 10, 5,
		hides(lambda c: (stitches(c, [(0, c.tall * .06), (.01, c.tall * .94)], '#a89c86', .022, .006), ropeturns(TARRED)(c) if 0 else None,
		c.lay(TARRED, np.exp(-((c.v - .5) / .05) ** 6) * .8), c.lay(DARK, span(c.v, .95, .99) * .6)), '#5d5149'), 'chest', fine=1.1)
	# (their heads are of whale bone, cut broad, for a whale has gone off with the iron ones: the palest thing on her, and what she is known by)
	def spare(c):
		planks(c, '#8a7a64')
		on = span(c.v, .46, .48)
		whalebone(c, '#cfc7b2', on=on)
		c.lay('#6b5440', np.exp(-((c.v - .50) / .020) ** 2) * .8)
	for a, b in ((-.062, 0), (0, .03), (.062, 0), (0, -.035)) if not end else ((-.02, .01),):
		p = o + way * .44 + side * a + V(0, b, 0)
		m.surf(tube([p, p + way * .20, p + way * .30, p + way * .54], [(0, .013, .013), (.40, .013, .013), (.50, .062, .020), (.70, .042, .018), (1, .002, .002)],
			front=(0, 1, 0)), 6, [0, .40, .50, .7, 1], spare, 'chest', fine=1.3, share='barb')
	k.coil(1.05, .095, .019, '#6f6150')
	k.pouch(-1.1, .062, '#594d44', '#6b5d4a')
	k.gourd(-1.55, .056, '#5d5a50', TARRED)
	rings(k, 'floats', k.spot(.62, hp + .05, .06), 5, .20)
	hung(k, 'hooks', -.7, [('tooth', '#aaa08c'), ('tooth', '#9c927e'), ('bead', '#59655f')], .24)
	if end: k.strap(sling(), -1, .085, .050, share='bandage strap')
	return done(k, [('harpoon_gun', 'handslot.r')], clips.gunner(r))


@person
def pearlseer():
	"""
	A reader of tides. She says who will be let up again. She has been down there too long and too often herself: a drowned bride's linen, white, with the dark
	climbing up it, a shell open behind her head as if it had not finished with her
	"""
	k = Kin('pearlseer', woman=True, waist=.96)
	k.lift = .35
	m, r = k.m, k.rig
	hp, ch, nk = k.hp, k.ch, k.nk
	end = now('laststand')
	LINEN_, FLESH_ = '#706f66', '#a5a398'

	def bodice(c):
		canvas(c, LINEN_, 0, tides=0)
		c.front((0, 0, 0), both=True)
		skin(c, FLESH_, '#8a7470', c.cover(within(c.x, c.y, [(-.01, nk + .1), (.075, nk + .06), (.060, nk - .06), (.0, nk - .10), (-.01, nk - .1)])))
		for x, y in ((.05, ch + .20), (.11, ch + .17), (.16, ch + .10)): ribbon(c, [(.0, ch - .02), (x * .55, ch + .06), (x, y)], .010, '#5b6358', .1, .004,
			taper=(.2, .4))
		for i in range(6):
			z = ch + .12 - i * .045
			c.line([(-.0, z), (.030, z + .022)], .006, '#4d463d', 0, .85)
		c.lay('#6d7469', span(noise(c.x, c.y, .08, 3, 3), .52, .76) * .5)
	k.trunk(bodice, 1.7)
	def gown(c):
		canvas(c, LINEN_, 6, .95, gather=0.0, tides=0)
		# (the water has gone up it, a little higher every time)
		x, y = metres(c)
		h_ = c.v + .22 * (noise(x, y, .14, 7, 4) - .5) + .06 * (noise(x, y * .2, .02, 9, 2) - .5)
		c.lay('#5f6d65', span(h_, .22, .56) * .70)
		c.lay('#3f4c46', span(h_, .52, .92) * .82)
		for level in (.34, .52, .70): c.lay(SALT, np.exp(-((h_ - level) / .008) ** 2) * span(noise(x, y, .05, 11, 3), .36, .56) * .55)
		c.flat()
		holed(c, .3)
		frayed(c, .08, '#2f3a35')
	k.robe(P, hp + .07, .025, (.300, .290), gown, folds=6, fold_=.022, flare=.95, fine=1.4, down=10, hem=False, rip=.34 if end else .14)
	# (a flag for a stole: over both shoulders, its ends behind her)
	k.over(lambda u: nk + .020, lambda u: nk - .10 - .05 * np.cos(u * math.pi) ** 2 - .07 * ragged(u * 2.2, 3), lambda u,
		v: .020 + .034 * v + .006 * np.sin(u * 29) * v, owners(5, patches=1), 13, 5, 1.3, .012, bones=('chest', 'neck', 'shoulder.l', 'upperarm.l'), team=True,
		both=True)
	for s, x, low in (('l', .10, .62), ('r', -.07, .84)):
		k.tail('stole.' + s, 'chest', [(x, k.yn + .12, nk - .06), (x * 1.6, k.yn + .20, nk - .20), (x * 2.0, k.yn + .25, nk - low * .6),
			(x * 2.2, k.yn + .27, nk - low)], .17, owners(2, mark=lambda c: sign(c, 0, c.tall * .55, .055)), team=True, rip=.36, across=6)
	k.belt(ropeturns('#7d745f', .016), high=.060, by=.022, fine=1.3)
	k.arm(sailed(LINEN_, 0, foot=0), .96, (0, .6))
	k.sleeve(sailed(LINEN_, 5, deep=.9, foot=.06, tides=1.0), .165, .066, 1.02, .05, inside=sailed('#5d6a62', 3, tides=0))
	k.fist(lambda c: (skin(c, FLESH_, '#8a7470'), c.flat(), c.lay('#3b4a47', span(c.v, .62, .95) * .6), knuckles(c)), .96)
	k.foot(bandage('#6d7068'), .9, point=.5, fine=.5)
	def shell(c):
		whalebone(c, '#8b9086')
		shellribs(c, 7, .007, .8)
		eaten(c, 'lrb', .014)
		barnacled(c, .42)
	k.shoulder(shell, .84, low=lambda s: 1.0 - .16 * s ** 2 + .07 * np.sin(s * 11), up=1.1, wide=(.10, .22, .27, .25), one='l')
	cable(k, necklace(k, .13, .030, nk - .004), ('chest', 'neck'), .015, TARRED)
	if end: bindings(k, 'arm', (.12, .40), bandage(bled=.5), 1.0, 4, .012, 'r', share='bandage')

	def face(c, hd):
		draw(c, hd, '#c3c2b8', '#8f7f86', '#46504f', '#3b4344', '#e2f2e8', '#6f6068', shade='#4c5f60', shadow=.95, frown=-.10, thick=.6, light='#eef4ee',
		look='round', open_=.86, eye=1.12, arch=.012, browhigh=.012, full=(1.0, 1.2),
			hollow=1.3, bags=.8)
		# (what the salt has written down her cheeks)
		for x, low, much in ((.115, .16, .75), (.150, .22, .55), (.175, .12, .45)): c.line([(x, .43), (x + .006, .33), (x + .002, low)], .010, '#3f4c4b', .006, much,
			(.05, .7))
		c.lay('#dfe6df', span(noise(c.x, c.y, .045, 5, 3), .60, .76) * bump(c.x, c.y, .22, .62, .12, .16) * .6)
	hd = k.head(face, .240, cheek=.9, jaw=.88, bones=1.08, temple=1.05, gap=1.13, nose=.85, nosew=1.08, mouthw=.92, eyes=-.012, snub=.008)
	hair = locks('#39433f', '#8d9c92', 14)
	k.cap(hair, [(0, .84), (.10, .80), (.18, .56), (.26, .34), (.40, .06), (.6, -.1), (1, -.2)], .075, fine=1.4)
	held = r.chain('tress.l', 'head', [k.H(.30, .06, .35), k.H(.40, .02, -.10), k.H(.40, -.02, -.60), k.H(.34, -.06, -1.15)], stiff=.18, thick=.02)
	r.chain('tress.r', 'head', [k.H(-.30, .06, .35), k.H(-.40, .02, -.10), k.H(-.40, -.02, -.60), k.H(-.34, -.06, -1.15)], stiff=.18, thick=.02)
	for off, low, wide in ((0, -1.25, .062), (.05, -1.02, .054), (-.05, -.86, .050)):
		k.lock([(.27 + off * .5, -.10 + off, .62), (.36 + off, -.12, .20), (.40 + off, -.10, -.35), (.35 + off, -.12, low * .7), (.30 + off, -.10, low)], wide, hair,
			tuple(held) + ('head',), share='tress', lines=9, fine=1.2, tip=.12)
	mane = r.chain('mane', 'head', [k.H(0, .36, .40), k.H(0, .50, -.10), k.H(0, .56, -.70), k.H(0, .52, -1.35)], stiff=.16, thick=.05)
	for x, low, wide in ((0, -1.45, .17), (.13, -1.20, .13), (-.13, -1.28, .13)):
		k.lock([(x * .6, .24, .80), (x, .44, .40), (x, .52, -.10), (x * 1.1, .56, -.75), (x, .50, low)], wide, hair, tuple(mane) + ('head',), False, 'mane',
			flat=.45, lines=9, sides=7, front=(0, 1, 0), fine=1.3, tip=.14)
	# (a crown of the reef's bones)
	for i, (x, y, z, dx, long, wide) in enumerate(((.06, -.30, .92, .06, .60, .042), (.17, -.24, .92, .22, .52, .038), (.27, -.12, .86, .40, .44, .036),
		(.33, .04, .78, .55, .36, .032))):
		for s in (1, -1):
			l = long * (.45 if (i, s) in ((1, -1), (2, 1)) else 1.0)
			k.lock([(s * x, y, z), (s * (x + dx * .25), y - .02, z + l * .35), (s * (x + dx * .45), y + .03, z + l * .7),
				(s * (x + dx * .9 * l / long), y + .02, z + l)], wide, crust, share='coral', flat=.85, fine=1, sides=5, mirror=False, tip=.35)
			if l == long:
				k.lock([(s * (x + dx * .3), y, z + l * .42), (s * (x + dx * .75), y - .04, z + l * .55), (s * (x + dx), y - .05, z + l * .72)], wide * .66, crust,
					share='coral', flat=.85, sides=5, lines=3, mirror=False, tip=.4)
	k.cap(lambda c: (roped('#7d745f', .02)(c), eaten(c, 'tb', .004)), [(0, .73), (.15, .75), (.3, .70), (.6, .60), (1, .55)], .11, .86, vs=(.60, .8, 1), fine=1.6,
		rims='tb')

	# (a scallop as wide as her arms can hold, open behind her head, bitten)
	at, many = V(*k.H(0, .52, -.10)), 11
	def fan(u, v):
		u, v = np.asarray(u, 'f8'), np.asarray(v, 'f8')
		a = (u * 2 - 1) * 1.62
		rib = np.abs(np.cos(u * (many - 1) * math.pi))
		bite = .30 * np.exp(-((u - .27) / .045) ** 2) + .16 * np.exp(-((u - .81) / .035) ** 2) + .05 * ragged(u * 4, 2)
		out = (.07 + .43 * v * (1 + .045 * rib * v)) * (1 - .10 * np.abs(a / 1.62) ** 3) * (1 - bite * span(v, .35, 1))
		return np.stack([at[0] + np.sin(a) * out, at[1] + .10 * np.sin(v * 1.4) - .10 * v ** 2 + .020 * rib * v, at[2] + .06 + np.cos(a) * out], -1)
	def inside(c):
		rib = np.abs(np.cos(c.u * (many - 1) * math.pi))
		x, y = metres(c)
		whalebone(c, '#83867c')
		c.lay('#5a6a64', span(c.v + .25 * (noise(x, y, .10, 3, 3) - .5), .60, .05) * .80)
		ring = np.abs(np.mod(c.v * 6 + .5 * noise(x, y, .12, 4, 2), 1) - .5)
		c.lay('#6d7a72', np.exp(-(ring / .10) ** 2) * .30)
		c.lay('#2f3633', np.exp(-(rib / .14) ** 2) * .70)
		c.high = c.high + .010 * rib ** .7
		c.lay('#c9cdc2', span(rib, .80, 1) * .16)
		eaten(c, 'b', .022)
		barnacled(c, .40, .022, where=span(c.v, .7, 1))
	m.surf(fan, 44, 7, inside, 'head', both=True, fine=1.5, rim=.020, rims='b', off=(at[0], at[1] + 9, None))
	# (what is left where the pearls were: lights, very small, some out)
	for i, lit in enumerate((1, 0, 1, 1, 0)):
		if not lit: continue
		a = (i / 4 * 2 - 1) * 1.25
		p = V(at[0] + math.sin(a) * .505, at[1], at[2] + .06 + math.cos(a) * .505)
		k.egg(tuple(p), (.026, .026, .026), lambda c: drowned_light(c, .7 + 0 * c.u, strong=.8), 'head', mirror=False, us=7, vs=5, share='halo light', fine=1.2)
	rings(k, 'pendant', k.spot(0, nk - .13, .045), 6, .16, 'chest', .10)
	k.scrolls(1.1, '#a29a88', '#5d6d62')
	hung(k, 'shells', -.9, [('bead', '#7d8a80'), ('shell', '#a39b8a'), ('bead', '#7d8a80'), ('shell', '#8f8778')], .40, hp + .06)
	return done(k, [('pearl_staff', 'handslot.r')], clips.caster(r))


def drowned_crown(k, radius=(.415, .485), low=.70):
	"""Orsen's: it was gold, nine spires like the ribs of a shell. Three of them are gone, a limpet sits where the first pearl was, and he has not taken it off to have it mended"""
	h = k.hd.h
	def band(c):
		gilt(c, left=.45)
		c.flat()
		outer = span(c.v, .345, .325)
		swell = np.abs(np.mod(c.v * 3 - .5 - .22 * np.sin(c.u * math.tau * 9), 1) - .5)
		c.lay('#33372f', np.exp(-((swell - .5) / .05) ** 2) * outer * .6)
		eaten(c, 'tb', .008)
		barnacled(c, .42, .014)
	hoop(k, radius, low, low + .150, .050, band)
	undyed(k)
	def spire(c):
		gilt(c, left=.52)
		rib = np.exp(-((np.abs(c.u - .5) - .0) / .045) ** 2) + np.exp(-((np.abs(c.u - .5) - .5) / .045) ** 2)
		c.lay('#5f5a44', rib * .40)
		c.colour = c.colour * .82
		c.lay('#2f332c', np.exp(-((np.abs(c.u - .5) - .13) / .05) ** 2) * .55)
		c.high = c.high + rib * .004
		c.lay('#3a2c25', span(c.v, .82, 1) * .7)
	# (how much of each there still is, and which way it was bent)
	left = ((1, 0), (.86, .03), (.34, 0), (.92, -.05), (.62, .06), (.80, 0), (.30, 0), (1.0, .05), (.45, -.03))
	for i, (there, bent) in enumerate(left):
		a = i / 9 * math.tau
		front = .5 + .5 * math.cos(a)
		long = (.19 + .25 * front ** 1.5) * (1.0 if i % 2 == 0 else .78) * there
		def at(out, up, aside=0.0, a=a):
			s, c = math.sin(a), math.cos(a)
			return s * (radius[0] + .02 + out) + c * aside, .06 - c * (radius[1] + .02 + out) + s * aside, low + .13 + up
		k.lock([at(-.005, -.03), at(.012, long * .5, bent * .3), at(-.004, long, bent)], .082, spire, mirror=False, share='spire' if there > .5 else 'spire stump',
		flat=.34, sides=8, lines=5,
			front=(math.sin(a), -math.cos(a), .1), fine=1.6, tip=.12 if there > .5 else .55)
		undyed(k)


def ships_wheel(k, at, r=.50):
	"""The wheel of the ship he did not leave, on his back: a spoke is broken, weed hangs from it, the hub has gone green"""
	m = k.m
	def ring(radius, thick, paint, steps):
		line = [tuple(at + V(math.sin(a) * radius, 0, math.cos(a) * radius)) for a in np.linspace(0, math.tau, 33)]
		m.surf(tube(line, [(0, thick, thick * 1.2), (1, thick, thick * 1.2)], front=(0, 1, 0)), 7, steps, paint, 'chest', fine=1.2)
	def rim(c):
		planks(c, '#64564a')
		# (bands of iron, not all of them there)
		q = np.mod(c.v * 8, 1) - .5
		iron(c, on=np.exp(-(q / .10) ** 4) * (np.mod(np.floor(c.v * 8) * 3, 8) != 1), rust=.75)
		c.flat()
		barnacled(c, .40)
	ring(r, .042, rim, 24)
	ring(.13, .044, bronzed(tone='#4a5a50', sides='', green=.42), 18)
	def spoke(c):
		planks(c, '#6a5b4c')
		iron(c, on=np.exp(-((c.v - .70) / .025) ** 4))
		c.lay('#8b8272', span(c.v, .95, .97) * .6)
	def stump(c):
		planks(c, '#5c4f43')
		c.lay('#a08c70', span(c.v, .90, .97) * .8)
	for i, a in enumerate(np.linspace(0, math.tau, 8, endpoint=False)):
		way = V(math.sin(a), 0, math.cos(a))
		if i == 1:
			m.surf(tube([tuple(at + way * .10), tuple(at + way * .20 + V(0, .012, 0)), tuple(at + way * .29)], [(0, .026, .026), (.8, .021, .021), (1, .008, .012)],
				front=(0, 1, 0)), 6, 3, stump, 'chest', share='stump', fine=1.0)
			continue
		if i == 6:
			m.surf(tube([tuple(at + way * .10), tuple(at + way * r * .6), tuple(at + way * (r + .02))], [(0, .026, .026), (.5, .020, .020), (1, .020, .020)],
				front=(0, 1, 0)), 6, 3, stump, 'chest', share='short spoke', fine=1.0)
			continue
		m.surf(tube([tuple(at + way * .10), tuple(at + way * r), tuple(at + way * (r + .24))],
		[(0, .026, .026), (.45, .020, .020), (.66, .030, .030), (.72, .022, .022), (.86, .036, .036), (.97, .030, .030), (1, .004, .004)],
			front=(0, 1, 0)), 6, 9, spoke, 'chest', share='spoke', fine=1.1)
	# (what is left of her colours, knotted round the rim where the wind takes it)
	knot = at + V(math.sin(-.62), 0, math.cos(-.62)) * r
	m.surf(tube([tuple(at + V(math.sin(a), 0, math.cos(a)) * r) for a in np.linspace(-.86, -.40, 5)], [(0, .052, .062), (.5, .066, .074), (1, .050, .060)],
		front=(0, 1, 0)), 8, 8, owners(0, foot=0, patches=1), 'chest', fine=1.0, team=True, share='colours')
	for i, (x, low, wide) in enumerate(((-.05, .62, .19), (.03, .44, .15))):
		k.tail('colours%d' % i, 'chest', [tuple(knot + V(x, .03, .02)), tuple(knot + V(x * 1.6, .10, -low * .28)), tuple(knot + V(x * 2.2, .15, -low * .65)),
			tuple(knot + V(x * 2.4, .17, -low))], wide, owners(2, foot=.06), team=True, rip=.42, across=6)
	# (a line still made fast to it)
	turn = [tuple(at + V(math.sin(a), 0, math.cos(a)) * r + V(.060 * math.sin(i * 1.55), .062 * math.cos(i * 1.55), 0)) for i,
		a in enumerate(np.linspace(3.95, 5.15, 17))]
	m.surf(tube(turn, [(0, .014, .014), (1, .014, .014)], front=(1, 0, 0)), 5, 32, roped(TARRED, .015), 'chest', fine=.8, share='made fast')


@person
def tidesworn():
	"""
	Orsen, king of Lantern Harbor. He has drowned three villages of his own to stop an army, and he counted the houses first. The armour was gold; he went down
	with his ship in it and came up again, and nobody has been let near it since
	"""
	k = Kin('tidesworn', 1.12, 1.10, chest=1.06, ankle=.11, shin=.42, thigh=.42, shoulder=.285, collar=.10, upper=.315, fore=.285, hand=.170, foot=.23, head=.270,
		size=HERO)
	m, r = k.m, k.rig
	hp, ch, nk = k.hp, k.ch, k.nk
	h = k.strings('tabard', hp + .05, .30, sides='fb')
	end = now('laststand')
	heart = ch + .02

	k.trunk(oiled('#4d4a47'), .5)
	def cuirass(c):
		gilt(c, left=.42)
		c.front((0, 0, 0), both=True)
		for x, y in ((.045, .25), (.095, .245), (.150, .21), (.200, .15), (.225, .075)):
			ribbon(c, [(.006, heart - .02), (x * .45, heart + y * .40), (x, heart + y)], .016, '#4b625a', .4, .004, taper=(.5, .2), shade=.5)
		ribbon(c, [(0, heart - .03), (.075, heart - .025), (.16, heart + .010), (.25, heart + .055)], .020, '#7a6840', .4, .005)
		riveted(c, [(.050, heart - .055), (.110, heart - .040), (.170, heart - .012), (.215, heart + .020)], .0075, .12)
		# (split under the ribs, where something went in)
		c.lay('#241f1d', np.exp(-(far(c.x, c.y, curve([(.090, heart + .10), (.120, heart + .055), (.128, heart + .005)], 5))[0] / .0055) ** 2) * .9)
		weep(c, [(.112, heart + .07), (.126, heart + .01)], .14, .016)
		c.flat()
		eaten(c, 'tb', .020)
		barnacled(c, .36, where=span(c.v, .60, 1))
	k.over(lambda u: nk - .030 + .02 * np.sin(u * math.pi) - .030 * (u < .5) * (1 - u * 2) ** 2,
	lambda u: ch - .085 - .06 * np.exp(-(u / .22) ** 2) + .022 * ragged(u * 2, 1),
		lambda u, v: .026 + .016 * np.exp(-((v - .42) / .22) ** 2) * (u < .55) + .012 * ease((v - .85) / .15), cuirass, 11, 8, 2.0, .018)
	def lame(c):
		gilt(c, left=.30)
		rusted(c, .5)
		eaten(c, 'b', .014)
	for i in range(2):
		k.over(ch - .05 - i * .055, lambda u, i=i: ch - .14 - i * .055 - .035 * np.exp(-(u / .25) ** 2) + .014 * ragged(u * 3, 2 + i), lambda u, v: .016 + .012 * v,
			lame, 8, 2, 1.1, .012, 'b', share='belly')
	k.belt(hides(lambda c: (stitches(c, [(-c.wide * .5, c.tall * .20), (c.wide * .5, c.tall * .20)], '#9a8f7c'),
		iron(c, on=c.cover(np.abs(np.abs(c.x) - c.wide * .46) - .026)))), high=.085, by=.030)
	k.flap(P, 0, .95, .26, h['f'], oiled('#55514b', 3, foot=.05, patches=1), team=False, hem=False, point=.08, rip=.30, across=9, down=8)
	k.flap(P, math.pi, 1.3, .30, h['b'], oiled('#4b4845', 4, foot=.05), team=False, hem=False, name='back', rip=.24)
	def tasset(c):
		gilt(c, left=.40)
		shellribs(c, 5)
		eaten(c, 'lrb', .015)
		riveted(c, [(c.wide * q, c.tall * .13) for q in (-.32, 0, .32)], .007, .13)
	k.hip(tasset, .66, .28, .17, lambda s: 1.02 - .16 * s ** 2 + .06 * np.sin(s * 8), share='tasset')
	k.hip(tasset, 1.62, .26, .17, lambda s: 1.02 - .16 * s ** 2 + .06 * np.sin(s * 8), share='tasset')

	def mail(c):
		x, y = metres(c)
		metal(c, '#5e605c', much=.5, dark='#34332f')
		row = np.floor(y / .011)
		link = np.hypot(np.mod(x / .013 + .5 * np.mod(row, 2), 1) - .5, np.mod(y / .011, 1) - .5)
		soft = .35 + .65 * span(noise(x, y, .07, c.seed + 3, 3), .36, .62)
		c.lay('#24211f', np.exp(-((link - .52) / .13) ** 2) * .60 * soft)
		c.lay('#8f8f86', np.exp(-((link - .28) / .10) ** 2) * .28 * soft)
		rusted(c, .60)
	k.arm(mail, 1.18, (0, .62), fine=1.0)
	def cuff(c):
		gilt(c, left=.45)
		shellribs(c, 5)
		eaten(c, 'tb', .016)
		barnacled(c, .30)
	k.cuff(cuff, (.53, .98), 1.16, by=.014, flare=.034, end=.010, fine=1.4)
	k.fist(hides(lambda c: (gilt(c, on=span(np.abs(c.u - .5), .22, .19) * span(c.v, .08, .11) * span(c.v, .40, .36)), knuckles(c)), '#4e4641'), 1.12,
		thumb=hides(tone='#4e4641'))
	def pauldron(c):
		gilt(c, left=.50)
		shellribs(c, 9, .009)
		eaten(c, 'lrtb', .022)
		riveted(c, [(c.wide * (q - .5), c.tall * .90) for q in np.linspace(.10, .90, 7)], .0085, .05)
		barnacled(c, .46, .020, where=span(c.v, .45, .0))
	k.shoulder(pauldron, 1.32, low=lambda s: 1.02 - .15 * s ** 2 + .05 * np.sin(s * 12), fine=2.2, us=14, vs=7, rim=.022, one='l')
	# (the other is not his: it was painted in his colour, for a parade)
	def cracked(c):
		plated_owner(7, chips=0, grown=0)(c)
		line = curve([(-c.wide * .10, 0), (-c.wide * .02, c.tall * .35), (-c.wide * .14, c.tall * .62), (-c.wide * .06, c.tall)], 5)
		d, _ = far(c.x, c.y, line)
		c.lay('#1f1a19', c.cover(d - .0055))
		c.lay('#9a9a80', np.exp(-((d - .010) / .003) ** 2) * .5)
		weep(c, [tuple(line[i]) for i in range(2, len(line) - 2, 4)], .10, .013)
		c.high = c.high - .004 * c.cover(d - .0055)
	k.shoulder(cracked, 1.16, low=lambda s: .96 - .22 * np.abs(s - .25) + .07 * np.sin(s * 9), fine=2.0, us=13, vs=7, rim=.022, one='r', team=True)
	k.lame(tasset, .02, 1.22, low=lambda s: 1 - .14 * s ** 2 + .05 * np.sin(s * 9), share='tasset')
	k.lame(tasset, .10, 1.10, low=lambda s: 1 - .14 * s ** 2 + .05 * np.sin(s * 9), share='tasset')
	at = V(*k.sh)
	limbs = ('shoulder.l', 'upperarm.l')
	barnacles(k, [(at + V(.085, -.110, .125), (.35, -.6, .8), 7), (at + V(.150, .090, .075), (.8, .5, .5), 6), (at + V(.0, -.120, .140), (-.1, -.7, .8), 4)],
		limbs, .027)
	coral(k, at + V(.055, .060, .150), (.30, .35, 1), .25, limbs, 5, .023, 4)
	coral(k, at + V(.140, .000, .110), (.75, .10, .8), .17, limbs, 3, .019, 9)

	k.leg(oiled('#4d4a47', more=lambda c: creases(c, (.3, .5, .7), '#4d4a47', .024)), 1.14, (0, .6))
	def greave(c):
		gilt(c, left=.34)
		for s in (-1, 1): ribbon(c, [(s * c.wide * .24, 0), (s * c.wide * .15, c.tall * .5), (0, c.tall * .9)], .013, '#4b625a', .4)
		eaten(c, 'tb', .018)
		riveted(c, [(s * c.wide * .20, c.tall * .16) for s in (-1, 1)], .007, .16)
		barnacled(c, .48, where=span(c.v, .45, 1))
	k.greave(greave, size=1.16, by=.016, top=.020, foot=.014)
	k.knee(lambda c: (gilt(c, left=.45), shellribs(c, 5), eaten(c, 'lrtb', .013)), .18, .10, .135)
	k.foot(hides(lambda c: (gilt(c, on=span(np.abs(c.u - .5), .33, .31) * span(c.v, .30, .33), left=.25),
		[c.lay(DARK, np.exp(-((c.v + .10 * np.abs(c.u - .5) - q) / .010) ** 2) * .7) for q in (.36, .52, .68, .82)]), '#4e4641'), 1.22)

	# ---- his neck: a net he has not taken off, a cable, and under the beard a light that is not a lamp
	k.collar(lambda c: (gilt(c, left=.4), eaten(c, 'tb', .012)), .128, high=.06, flare=.012)
	cable(k, necklace(k, .17, .062, nk + .004), ('chest', 'neck'), .028, TARRED)
	rings(k, 'pendant', k.spot(.42, nk - .19, .055), 7, .22, 'chest', .10)
	j = trinkets.swing(k, 'light', V(0, 0, 0) + k.spot(0, nk - .20, .075), .16, 'chest', .22, 1.4)
	low = k.spot(0, nk - .29, .085)
	def cage(c):
		iron(c, rust=.7)
		bars = np.abs(np.mod(c.u * 6, 1) - .5)
		open_ = span(bars, .26, .36) * span(np.abs(c.v - .52), .34, .28)
		x, y = metres(c)
		drowned_light(c, open_ * (.70 + .30 * noise(x, y, .03, c.seed, 2)), strong=.75)
	trinkets.turned(k, tuple(low + V(0, 0, .07)), [(0, .006), (.012, .030), (.030, .044), (.075, .050), (.110, .040), (.122, .020), (.130, .001)], cage, tuple(j),
		10, 2.0, share='lamp')

	hd, hair = hero(k, .274)
	hair.roots(.040)
	hair.strands(13)
	hair.hang((.32, .72, 1.0, -.72, -.32), lambda a: -.52 - .20 * a)
	hair.back((-.13, -.07, -.02, .03, .08, .14), .085, to=(.82, .30), long=-.62, high=.96)
	hair.fall((.23, .30, .38, -.23, -.30, -.38), .70, lambda a: -.42 - .30 * a, .080, jitter=1.6, out=.06)
	hair.fall((.48, .62, .78, .96, -.48, -.62, -.78), .74, -.62, .100, jitter=1.5, out=.07)
	beard = r.chain('beard', 'jaw', [k.H(0, -.36, .04), k.H(0, -.42, -.24), k.H(0, -.42, -.66)], stiff=.30, thick=0.0)
	hair.chains.append(Chain(beard, [(0, -.36, .04), (0, -.42, -.24), (0, -.42, -.66)], 'jaw'))
	hair.beard(.74, tuple(beard) + ('jaw',), wide=.30, point=.34, thick=.060, curl=.030)
	hair.tache(.25, .20, .040, curl=.02)
	tie = [k.H(.118 * math.sin(a), -.445 - .095 * math.cos(a), -.36 - .012 * a) for a in np.linspace(0, math.tau * 3, 25)]
	m.surf(tube(tie, [(0, .011, .011), (1, .011, .011)], front=(0, 0, 1)), 5, 36, roped(TARRED, .012), beard[1], fine=.9, share='beard tie')
	drowned_crown(k)

	ships_wheel(k, V(0, k.yn + .30, nk + .30))
	weed(k, 'weed.l', 'chest', V(.36, k.yn + .30, nk - .02), .52, (.02, .03, 0), .070, 4, 6)
	weed(k, 'weed.r', 'chest', V(-.24, k.yn + .30, nk - .12), .40, (-.02, .03, 0), .060, 3, 8)
	flag = owners(7, 1.0, patches=2, gather=0.0, foot=.08, mark=lambda c: sign(c, 0, c.tall * .30, .20, .9))
	cloak(k, .08, (.24, .54), (.155, .42), flag, rip=.44 if end else .24, down=11, across=11, fold_=.030, inside=oiled('#4b4845', 3))
	rings(k, 'chain', k.spot(.80, hp + .06, .12), 9, .40, weight=1.4)
	hung(k, 'chain2', -.75, [('tooth', '#a39984'), ('coin', '#5d6d62'), ('tooth', '#8f8674')], .34, hp + .06, .12, 1.4)
	if end:
		bindings(k, 'arm', (.12, .46), bandage(bled=.7), 1.24, 5, .014, 'r', share='bandage')
		k.strap(sling(bled=.4), 1, .12, .075, share='bandage strap')
	return done(k, [('anchor_maul', 'handslot.r')], clips.two_handed(r), .50)


@person
def reefpiker():
	"""
	Who keeps them off, twice her height away. She stood in the gap at Saltmarsh until the reef had begun to grow on her: dead coral to the elbow, white as a
	bone from afar, and a cap that somebody else lived in first, broken
	"""
	k = Kin('reefpiker', 1.0, 1.0, True, waist=1.0, shoulder=.222, shin=.42, thigh=.41)
	m, r = k.m, k.rig
	hp, ch, nk = k.hp, k.ch, k.nk
	h = k.strings('kilt', hp + .05, .50, sides='fblr')
	end = now('laststand')
	FLESH_ = '#80675b'

	def scaled_(c):
		fishskin(c, '#9aa19a', .030, dark='#4b5350')
		c.front((0, 0, 0), both=True)
		skin(c, FLESH_, '#6d463d', c.cover(within(c.x, c.y, [(-.01, nk + .2), (.12, nk + .2), (.075, nk + .01), (.0, nk - .035), (-.01, nk - .035)])))
		stitches(c, [(.0, nk - .045), (.078, nk + .002), (.12, nk + .045)], '#6b5d4a')
	k.trunk(scaled_, 1.5)
	k.over(lambda u: ch + .02 - .03 * u, hp + .06, .016,
		hides(lambda c: [c.lay(DARK, np.exp(-((c.x / c.wide - a) / .006) ** 2) * .7) for a in (-.36, -.2, -.05, .12, .28, .42)], '#574c46'), 8, 3, 1.4)
	k.belt(ropeturns(TARRED, .020), high=.065, by=.026, fine=1.3)
	k.flap(P, 0, .95, .54, h['f'], oiled('#5a5650', 3, foot=.05), team=False, hem=False, point=.05, name='kilt f', rip=.30, across=8)
	k.flap(P, math.pi, .95, .54, h['b'], owners(3), hem=False, point=.05, name='kilt b', rip=.32, across=8)
	def grown(c):
		bronze(c, '#6f7d70', green=.55, rust=.3)
		shellribs(c, 3)
		crusted = noise(*metres(c), .07, c.seed + 3, 4) + .20 * span(c.v, .3, 1)
		on = span(crusted, .52, .62)
		crust_ = c.colour.copy()
		c.lay('#a59d90', on)
		c.lay('#6d655a', on * span(noise(*metres(c), .012, 4, 2), .5, .7) * .7)
		c.high = c.high + .004 * on
		eaten(c, 'lrb', .012)
		barnacled(c, .40)
	k.hip(grown, 1.02, .30, .16, lambda s: 1.0 - .16 * s ** 2 + .06 * np.sin(s * 8), share='tas')
	k.hip(grown, 2.05, .28, .16, lambda s: 1.0 - .16 * s ** 2 + .06 * np.sin(s * 8), share='tas')

	def bare(c):
		skin(c, FLESH_, '#6d463d')
		c.flat()
		for q in (.30, .33, .36): c.line([(-c.wide * .5, c.tall * q), (0, c.tall * (q + .02)), (c.wide * .5, c.tall * q)], .007, '#39474a', 0, .8)
		c.lay(SALT, span(noise(*metres(c), .04, 5, 4), .62, .80) * .35)
	k.arm(bare, 1.02, fine=1.1)
	k.cuff(grown, (.58, .98), 1.0, flare=.026)
	k.fist(lambda c: (skin(c, FLESH_, '#6d463d'), c.flat(), c.lay('#463a35', span(noise(*metres(c), .035, c.seed, 3), .4, .7) * .5), knuckles(c)), 1.02)
	for t, turn, long, seed in ((.62, .5, .13, 3), (.74, .62, .11, 5)):
		p, out = on_limb(k, 'arm', t, turn)
		coral(k, p + out * .012, out + V(.2, .1, .5), long, ('lowerarm.l',), 3, .013, seed, mirror=True)
	k.leg(sailed('#6d6a62', 0, lambda c: creases(c, (.3, .5), '#6d6a62', .02), foot=0), 1.0, (0, .6), .05)
	k.greave(grown, (.52, 1), 1.0, top=.024, foot=.006)
	k.foot(hides(tone='#514843'), 1.0, point=.3)

	# (one great shell on the shoulder that leads, and what stands on it)
	def shell(c):
		whalebone(c, '#a8a192')
		shellribs(c, 7, .008, .9)
		c.lay('#76695b', span(noise(*metres(c), .09, 5, 3), .5, .78) * .5)
		eaten(c, 'lrb', .016)
		barnacled(c, .40, .018)
	k.shoulder(shell, 1.12, low=lambda s: 1.02 - .16 * s ** 2 + .06 * np.sin(s * 12), up=1.08, one='l')
	at = V(*k.sh)
	limbs = ('shoulder.l', 'upperarm.l')
	coral(k, at + V(.035, .030, .125), (.30, .25, 1), .26, limbs, 5, .019, 2)
	coral(k, at + V(.100, -.040, .085), (.80, -.20, .8), .18, limbs, 4, .017, 6)
	barnacles(k, [(at + V(.070, -.090, .080), (.4, -.7, .7), 5)], limbs, .019)
	if end: bindings(k, 'arm', (.10, .44), bandage(bled=.7), 1.06, 5, .014, 'r', share='bandage')
	else:
		k.shoulder(hides(lambda c: riveted(c, [(c.wide * a, c.tall * .82) for a in (-.3, 0, .3)], .008, .03)), .80,
			low=lambda s: .96 - .18 * s ** 2 + .06 * np.sin(s * 9), one='r')

	k.head(lambda c, hd: draw(c, hd, '#957767', '#7f473d', '#3c2422', '#221c1c', '#b99a66', '#744340', light='#d9b8a2', frown=.70, thick=1.1, look='droop',
	eye=1.08, full=(1.3, 1.4), hollow=1.2, bags=.8, shadow=.2), .246, jaw=1.10,
		wide=1.03, nose=1.0, nosew=1.45, cheek=1.2, bones=1.05, chin=.9, mouthw=1.14, gap=1.08, tip=-.008)
	loc = locks('#2f2a29', '#7b7168', 9)
	k.cap(locks('#2f2a29', '#7b7168', 14), [(0, .80), (.12, .74), (.2, .54), (.32, .34), (.5, .1), (1, .05)], .030, .86, fine=1)
	for i, (x, b, low) in enumerate(((.30, .02, -.35), (.28, .20, -.55))):
		held = r.chain('loc%d.l' % i, 'head', [k.H(x, b, .45), k.H(x + .07, b + .06, .05), k.H(x + .08, b + .10, low)], stiff=.16, thick=.02)
		r.chain('loc%d.r' % i, 'head', [k.H(-x, b, .45), k.H(-x - .07, b + .06, .05), k.H(-x - .08, b + .10, low)], stiff=.16, thick=.02)
		for off, l in ((-.02, 0), (.03, .10)):
			k.lock([(x - .03 + off, b, .62), (x + .05 + off, b + .03, .35), (x + .08 + off, b + .08, 0), (x + .08 + off, b + .10, low + l)], .044, loc,
				tuple(held) + ('head',), flat=.9, tip=.5, share='loc')
	# (what is left of a great whelk: its spire broken off, worn low over the back of the head, weed and barnacles on it, a strap that keeps it there)
	def whelk(c):
		x, y = metres(c)
		whalebone(c, '#575d54')
		turn = c.v * 3.1 + c.u * .8 + .16 * (noise(x, y, .08, 3, 2) - .5)
		q = np.mod(turn, 1)
		c.high = c.high + .008 * np.sin(q * math.pi) ** .6
		c.lay('#333833', np.exp(-(np.minimum(q, 1 - q) / .07) ** 2) * .60 * span(noise(x, y, .09, 13, 3), .30, .58))
		grown_ = noise(x, y, .10, 5, 4, .55)
		c.lay('#363e32', span(grown_, .42, .56) * .85)
		c.lay('#4b5540', span(grown_, .60, .74) * span(noise(x, y, .02, 7, 2), .4, .7) * .55)
		c.lay('#8b897a', span(noise(x, y, .13, 17, 3), .60, .78) * .45)
		c.lay('#a29d8b', np.exp(-(c.v / .10) ** 2) * span(noise(x, y, .03, 9, 3), .30, .55) * .70)
		c.flat()
		eaten(c, 'tb', .014)
		barnacled(c, .50, .022, where=span(noise(x, y, .22, 19, 2), .48, .62) * span(c.v, .95, .75))
	def hollow(c):
		whalebone(c, '#565b52')
		c.lay('#2c302d', span(c.v, .05, .75) * .75)
		c.flat()
	hd, back = k.hd, math.radians(17)
	def tilted(x, y, z):
		"""In heads, turned back about the middle of the head"""
		y_, z_ = y * math.cos(back) + (z - .62) * math.sin(back), (z - .62) * math.cos(back) - y * math.sin(back) + .62
		return np.stack([hd.at.x + x * hd.h * .96, hd.at.y + (y_ + .02) * hd.h, hd.at.z + z_ * hd.h], -1)
	def broken(a): return .13 * np.sin(a + .7) + .15 * ragged(a / math.tau * 3, 4) - .17 * np.exp(-((np.mod(a - 1.0, math.tau) - math.pi) / .34) ** 2)
	def dome(u, v):
		a, v = np.asarray(u, 'f8') * math.tau, np.asarray(v, 'f8')
		R = np.interp(v, (0, .16, .36, .58, .80, 1), (.250, .335, .420, .470, .500, .565))
		z = np.interp(v, (0, .16, .36, .58, .80, 1), (1.17, 1.13, 1.00, .84, .70, .62)) + broken(a) * (1 - v) ** 2
		R = R * (1 + .035 * np.sin(v * 3.1 * math.tau + a * .8))
		return tilted(np.sin(a) * R, -np.cos(a) * R, z)
	def well(u, v):
		a, v = np.asarray(u, 'f8') * math.tau, np.asarray(v, 'f8')
		R = .235 * (1 - v)
		return tilted(np.sin(a) * R, -np.cos(a) * R, 1.17 + broken(a) * (1 - v) - .07 * np.sin(v * math.pi / 2))
	m.surf(dome, 20, 8, whelk, 'head', both=True, fine=1.4, rim=.012, rims='b', loop=True, off=(hd.at.x, hd.at.y, hd.at.z + .5 * hd.h))
	m.surf(well, 20, 2, hollow, 'head', fine=1.0, loop=True, off=(hd.at.x, hd.at.y, hd.at.z + .2 * hd.h))
	coral(k, V(*k.H(-.33, .10, .98)), V(-.45, .30, 1), .085, ('head',), 3, .012, 8)
	line = [k.H(x, y, z) for x, y, z in ((.42, -.03, .66), (.385, -.09, .36), (.29, -.20, .10), (.13, -.30, -.01), (0, -.325, -.03))]
	m.surf(tube(line, [(0, .010, .004), (1, .010, .004)], (1, -.5, -.3)), 5, 9, hides(tone='#4d423a'), 'head', mirror=True, share='chin strap', fine=1.2)
	cloak(k, .60, (.150, .26), (.125, .26), owners(5, mark=lambda c: sign(c, 0, c.tall * .42, .10)), top=nk - .03, many=4, down=8, rip=.36,
		inside=sailed('#6c675c', 2))
	k.pouch(1.3, .056, '#564b43', '#6b5d4a')
	k.coil(-1.35, .080, .016, '#6f6150')
	rings(k, 'pendant', k.spot(0, nk - .10, .040), 5, .13, 'chest', .10)
	hung(k, 'shells', .8, [('bead', '#59655f'), ('shell', '#a39b8a'), ('shell', '#8f8778')], .30, hp + .06, .10)
	hung(k, 'claws', -.8, [('bead', '#59655f'), ('tooth', '#8a5a48'), ('tooth', '#7d5344')], .26, hp + .06, .10)
	return done(k, [('reef_pike', 'handslot.r')], clips.pikeman(r))


@person
def clawtide():
	"""
	What came up after the tide had gone out of the villages: a crab as big as a cart, and no two of its plates the same colour any more. Its shell is a boat's
	bottom, overgrown; the chain it was held with is still on it
	"""
	k = Kin('clawtide', 1.55, 1.60, waist=1.30, chest=1.18, hips=1.10, belly=.03, shin=.30, thigh=.30, ankle=.12, hipwide=.180, shoulder=.400, collar=.16,
		upper=.33, fore=.33, hand=.20, foot=.24, toe=.09, head=.24, stoop=.14, crane=.12)
	k.lift = .45
	m, r = k.m, k.rig
	hp, ch, nk = k.hp, k.ch, k.nk
	hd = skull(k, .29, -.10)
	hd.at.y -= .08
	end = now('laststand')
	RED, REDDARK, SAND = '#5b463d', '#38292a', '#a89c86'

	def plate_(c, on=None):
		x, y = metres(c)
		over = full(c, on)
		metal(c, RED, on, .30, .2, REDDARK, sheen=.5)
		grain = noise(x, y, .036, c.seed, 4, .6)
		c.lay(REDDARK, span(noise(x, y, .11, c.seed + 4, 4, .6), .48, .78) * .75 * over)
		c.lay('#6b6a5c', span(noise(x, y, .15, c.seed + 6, 3), .54, .78) * .60 * over)
		c.lay(SAND, span(grain, .62, .80) * .38 * over)
		c.high = c.high + .003 * span(grain, .60, .80) * over
		c.flat()
	def belly(c):
		plate_(c)
		c.front((0, 0, 0), both=True)
		c.lay(SAND, c.cover(c.x - (.17 - .25 * np.abs(c.y - ch) ** 1.4), .02) * .85)
		for z in np.linspace(hp + .02, nk - .08, 7):
			c.groove([(0, z), (.10, z + .014), (.20, z + .05)], .012, .006, dark=.7)
			c.line([(0, z + .012), (.10, z + .026), (.18, z + .055)], .010, '#c2b9a4', .006, .35)
		c.lay('#6d6a54', span(noise(c.x, c.y, .08, 5, 3), .50, .76) * .6)
		c.lay(RED, span(c.y, ch + .16, nk) * .6)
	k.trunk(belly, 1.0)
	limb(k, [(0, k.yn + .06, nk - .10), (0, k.yn - .06, nk + .0), (0, hd.at.y - .02, nk + .06)], [(0, .19, .17), (.6, .16, .15), (1, .13, .12)], plate_,
		('chest', 'neck', 'head'), joins=(('trunk', .06),), fine=.6, lines=4)
	# (the face: a snub of plates, whiskered)
	def snout(c):
		plate_(c)
		c.front(tuple(hd.at), hd.h, both=True)
		c.lay('#2a1c1e', c.cover(np.hypot(c.x / 1.5, c.y - .24) - .10, .03))
		for x, tone in ((.005, SAND), (.095, '#8a7460')): c.shape([(x, .36), (x + .075, .36), (x + .055, .12), (x + .012, .12)], tone, .01, 1, 3)
		c.dab(0, .62, .30, .06, SAND, .5)
		for i in range(3): c.line([(.06, .52 + i * .07), (.22, .50 + i * .08), (.36, .56 + i * .08)], .018, REDDARK, .004, .7)
	limb(k, [(0, .05, .92), (0, -.20, .78), (0, -.32, .42), (0, -.18, .02)], [(0, .05, .05), (.2, .36, .24), (.5, .46, .30), (.8, .34, .24), (1, .05, .05)],
		snout, ('head', 'jaw'), heads=True, front=(0, -1, 0), fine=1.8, sides=12)
	def eye(c):
		c.lay('#1d1719', 1)
		c.lay(RED, span(c.v, .76, .84))
		at = np.hypot((c.u - .5) / .20, (c.v - .46) / .24)
		on = c.cover((at - 1) * .04)
		c.lay('#b9bfa6', on)
		c.lay('#5f6a55', span(at, .5, 1) * on * .8)
		c.lay('#0f0d0e', c.cover((np.hypot((c.u - .5) / .14, (c.v - .46) / .075) - 1) * .02))
		c.lay('#eef2e8', c.cover(np.hypot((c.u - .43) * c.wide, (c.v - .27) * c.tall) - .005))
		put(c, 'crisp', 1, 1)
	k.lock([(.20, -.30, .74), (.27, -.50, .92), (.32, -.58, 1.10)], .085, plate_, share='stalk', flat=1, tip=.9, fine=1.2)
	egg(k, (.33, -.60, 1.19), (.115, .115, .135), eye, axes=((1, -.2, 0), (-.2, 1, 0), (0, 0, 1)))
	def feeler(c):
		c.lay(SAND, 1)
		c.lay(RED, span(np.sin(c.v * 40 + 3 * noise(c.u, c.v * 5, .3, 3, 2)), -.2, .4) * .7)
	for x, z, l in ((.10, .30, 1.0), (.17, .34, .8)):
		k.lock([(x, -.52, z), (x + .12, -.78, z - .06), (x + .34 * l, -.96, z - .30 * l), (x + .40 * l, -.90, z - .62 * l)], .045, feeler, share='feeler', flat=1,
			sides=5)

	# (the shell: broken away at one edge, and a harbour's worth grown on it)
	at_y, at_z, up = k.yn + .15, nk - .10, .36
	def dome(u, v):
		u, v = np.asarray(u, 'f8'), np.asarray(v, 'f8')
		a = u * math.pi
		q = np.sin(v * math.pi / 2) ** .88
		e = 1 + (.075 * np.abs(np.cos(a * 4.5)) ** .7 - .12 * ragged(u * 2.6, 4)) * v ** 5
		s, c = np.sin(a), np.cos(a)
		deep = np.where(c > 0, .27, .40)
		z = at_z + .20 * v ** 1.5 * np.maximum(c, 0) ** 1.5 + up * np.cos(v * math.pi / 2) ** .82 - .05 * v ** 4 * np.where(c < 0, 1.6,
			.1) + .025 * np.cos(a * 9) * v ** 2 * (1 - v)
		return np.stack([s * .56 * q * e, at_y - c * deep * q * e, z], -1)
	def hull(c):
		x, y = metres(c)
		a, v = c.u * math.pi, c.v
		shift = .30 * (noise(x, y, .12, 3, 3) - .5)
		cloth(c, '#5d6156', weave=0, shade=.5)
		c.lay('#3d4540', span(noise(x, y, .20, 7, 4), .45, .75) * .7)
		c.lay('#7d7a68', span(noise(x, y, .09, 9, 4), .56, .80) * .6)
		c.lay('#7a5140', span(noise(x, y, .13, 11, 3) + .25 * v, .66, .90) * .75)
		rib = np.abs(np.cos((a + shift * .25) * 4.5))
		c.high = c.high + .008 * rib ** .7 * v
		c.lay('#2c2b27', np.exp(-(rib / .20) ** 2) * span(v, .10, .45) * .65 * span(noise(x, y, .06, 13, 2), .25, .5))
		for q in (.30, .52, .72):
			ring = v - q - .02 * np.sin(a * 9) - .06 * shift
			c.lay('#2c2b27', np.exp(-(ring / .012) ** 2) * .6 * span(noise(x, y, .05, 15, 2), .30, .52))
			c.lay('#9a9a86', np.exp(-((ring - .025) / .018) ** 2) * .30)
		eaten(c, 'b', .018)
		furred(c, .55)
		barnacled(c, .56, .030)
	def within_(c):
		c.lay('#7d7364', 1)
		c.lay('#4d3f3b', span(c.v, .6, 0))
		c.lay('#5d4640', span(noise(*metres(c), .06, 3, 3), .5, .9) * .5)
	m.surf(dome, 20, [0, .08, .18, .30, .43, .56, .69, .81, .91, 1], hull, 'chest', mirror=True, both=True, inside=within_, off=(0, at_y, at_z), fine=.95,
		rim=.030, rims='b')
	def thorn(c):
		plate_(c)
		c.lay(SAND, span(c.v, .5, .8) * .8)
	for a, v, long in ((.42, .97, .17), (.62, .97, .20), (.82, .97, .18), (.18, .96, .10)):
		o = dome(np.float64(a), np.float64(v))
		d = unit(V(math.sin(a * math.pi), -math.cos(a * math.pi) * .9, .25))
		m.surf(lock([tuple(o - d * .04), tuple(o + d * long * .5 + V(0, 0, .01)), tuple(o + d * long + V(0, 0, .05))], .045, .8), 6, 4, thorn, 'chest', mirror=True,
			share='thorn', fine=.8)
	on = lambda u, v: V(*dome(np.float64(u), np.float64(v)))
	def out_of(u, v, side):
		p = on(u, v) * V(side, 1, 1)
		return p, unit(p - V(0, at_y, at_z))
	for (u, v, side), long, many, seed in (((.60, .52, 1), .26, 5, 3), ((.80, .40, -1), .20, 4, 7), ((.36, .62, -1), .15, 3, 5)):
		p, out = out_of(u, v, side)
		coral(k, p - out * .02, out + V(0, 0, .6), long, 'chest', many, .026, seed)
	barnacles(k, [(*out_of(.45, .60, 1), 6), (*out_of(.70, .72, -1), 6), (*out_of(.25, .50, -1), 4)], 'chest', .036)
	p, _ = out_of(.95, .98, 1)
	weed(k, 'hull weed', 'chest', p + V(.10, .01, .02), .52, (0, .06, 0), .11, 4, 3)

	# (arms and pincers: the right one the greater)
	def joint(c):
		plate_(c)
		for q in (.05, .52, .97): c.lay(SAND, np.exp(-((c.v - q) / .022) ** 2) * .55)
		for q in (.47, .57): c.lay('#2e2022', np.exp(-((c.v - q) / .016) ** 2) * .8)
		barnacled(c, .30, .024)
	k.arm(joint, 1.32, fine=1.0, v=(0, .99))
	o, w, b, ax = hand_of(k)
	extra(r, 'pinch.l', 'hand.l', o + w * .20 - ax * .05, o + w * .5)
	extra(r, 'pinch.r', 'hand.r', (o + w * .26 - ax * .07) * V(-1, 1, 1), (o + w * .7) * V(-1, 1, 1))
	def palm(c):
		plate_(c)
		c.lay(SAND, bump(c.u, c.v, .5, .55, .16, .30) * .40)
		c.lay('#2e2022', np.exp(-((c.v - .30 - .03 * np.sin(c.u * 12)) / .016) ** 2) * .6)
		eaten(c, 't', .014)
		barnacled(c, .38, .026)
	def finger(c):
		plate_(c)
		c.lay(SAND, span(c.v, .45, .75) * .85)
		c.lay('#3a2c2a', span(c.v, .88, 1) * .9)
		q = np.abs(np.mod(c.v * 7, 1) - .5) * 2
		c.lay('#bdb29c', c.cover((np.abs(c.u - .5) - .10 - .05 * q) * .05) * span(c.v, .10, .2))
		c.lay(BLOOD, span(noise(*metres(c), .05, 3, 3), .50, .68) * span(np.abs(c.u - .5), .26, .12) * .8)
	for q, way in ((.70, False), (1.18, 'only')):
		sized = lambda rows, q=q: [(v, x * q, y * q) for v, x, y in rows]
		along_ = lambda *steps, q=q: [tuple(o + w * a * q + ax * b_ * q) for a, b_ in steps]
		m.surf(tube([tuple(o - w * .03), tuple(o + w * .10 * q), *along_((.24, .01), (.36, .015))],
		sized([(0, .065, .060), (.25, .120, .090), (.6, .165, .108), (.88, .135, .085), (1, .04, .03)]), front=tuple(b)), 12, 7, palm, 'hand.l', mirror=way,
			share='palm', fine=1.2)
		m.surf(tube(along_((.26, .07), (.42, .115), (.60, .085), (.72, .0)), sized([(0, .070, .070), (.3, .062, .060), (.7, .040, .042), (1, .003, .003)]),
			front=tuple(-ax)), 8, 8, finger, 'hand.l', mirror=way, share='pincer', fine=1.0)
		m.surf(tube(along_((.24, -.075), (.40, -.150), (.58, -.120), (.71, -.015)), sized([(0, .060, .062), (.3, .055, .055), (.7, .036, .038), (1, .003, .003)]),
			front=tuple(ax)), 8, 8, finger, 'pinch.l', mirror=way, share='pincer', fine=1.0)
	# (what is left of its other legs)
	for i, (y, z, l) in enumerate(((.16, .10, 1.0), (.24, -.02, .85))):
		line = [(.20, y, hp + z + .10), (.40 * l + .06, y + .10, hp + z + .24), (.56 * l + .04, y + .16, hp + z - .06), (.54 * l + .02, y + .14, hp + z - .34)]
		held = r.chain('leg%d.l' % i, 'spine', line, stiff=.40, thick=.02, weight=.4)
		r.chain('leg%d.r' % i, 'spine', [(-x, y_, z_) for x, y_, z_ in line], stiff=.40, thick=.02, weight=.4)
		m.surf(tube(line, [(0, .045, .045), (.3, .038, .038), (.36, .044, .044), (.65, .030, .030), (.70, .034, .034), (1, .003, .003)], front=(1, 0, .3)), 6, 10,
			joint, tuple(held) + ('spine',), mirror=True, share='crab leg', fine=.8)

	k.belt(ropeturns(CORD, .042, .4), high=.10, by=.034, fine=1.2)
	h = k.strings('weed', hp + .04, .24, sides='fb')
	k.flap(P, 0, .95, .22, h['f'], oiled('#57524b', 3, foot=.05), team=False, point=.05, hem=False, rip=.34, across=9)
	# (the flag it goes under, spread on its shell and roped down)
	spread = part_of(lambda u, v: V(0, at_y, at_z) + (dome(u, v) - V(0, at_y, at_z)) * 1.025, (.52, 1), (.10, .82))
	m.surf(torn(spread, .16, 6), 11, 8, owners(3, 1.0, patches=2, mark=lambda c: sign(c, 0, c.tall * .42, .16)), 'chest', mirror=True, team=True, both=True,
		fine=1.1, off=(0, at_y, at_z))
	k.flap(P, math.pi, 1.3, .26, h['b'], owners(4, patches=2), name='back', hem=False, rip=.34, across=9)
	rings(k, 'names', k.spot(.75, hp + .02, .08), 7, .30, weight=1.4)
	if end:
		# (somebody bound it up, and it let them)
		bindings(k, 'arm', (.62, .86), bandage(bled=.8), 1.36, 4, .040, 'l', share='bandage')
	k.leg(joint, 1.18, fine=.9)
	talons(k, joint, finger, 1.75, .42, 1.05)
	return done(k, [], clips.pincered(r, (0, 0, -1)))


@person
def conchbreaker():
	"""
	A conch as long as a boat, rolled up out of the deep and set on the half of one. They pack it with powder and with the nails of the houses, and once a
	minute it speaks. The keel is the bows of a ferry; one can still read the name of the village
	"""
	k = Thing('conchbreaker', 2.0)
	k.lift = .35
	m, r = k.m, k.rig
	end = now('laststand')
	r.put('hips', 'root', (0, 0, .62), (0, -.4, .62))
	r.put('barrel', 'hips', (0, .16, .84), (0, -.55, 1.5))
	r.put('mast', 'hips', (0, .74, .66), (0, .80, 1.9))
	r.put('front', 'hips', (.46, -.46, .33), (.60, -.46, .33), True)
	r.put('back', 'hips', (.50, .50, .42), (.64, .50, .42), True)
	WOOD = '#6a5a49'

	def hull(c):
		x, y = metres(c)
		wood(c, WOOD, along='x')
		c.lay('#8c8674', span(noise(x * .4, y, .07, 3, 4), .50, .78) * .45)
		q = np.mod(c.u * 14, 1)
		each = np.mod(np.sin(np.floor(c.u * 14) * 12.9) * 437.5, 1)
		c.lay('#40382f', span(each, .5, 1) * .45)
		c.lay('#2b2522', np.exp(-((q - .5) / .06) ** 2) * .75)
		c.high = c.high - .004 * np.exp(-((q - .5) / .06) ** 2)
		a = np.abs(c.u - .5)
		paint = c.cover(np.abs(a - .20) - .045, .004) * span(noise(x, y, .05, 9, 4), .56, .44)
		c.lay('#4d6a60', paint * .9)
		c.flat()
		riveted(c, [((s * .20) * c.wide, c.tall * v) for s in (-1, 1) for v in np.linspace(.12, .9, 10)], .012, .10)
		c.lay(TARRED, span(a + .08 * (noise(x, y, .1, 5, 3) - .5), .32, .42) * .75)
		furred(c, .5, on=span(a, .28, .44))
		barnacled(c, .48, .030, where=span(a, .26, .42))
	keel = [(0, -1.02, .84), (0, -.76, .62), (0, -.20, .56), (0, .45, .58), (0, .88, .72)]
	beam = [(0, .03, .05), (.16, .19, .15), (.42, .335, .19), (.75, .345, .19), (.95, .27, .17), (1, .22, .14)]
	k.tube(keel, beam, hull, 'hips', 14, 11, square=2.7, fine=1.0)
	k.tube([(0, -.98, .80), (0, -1.16, .98), (0, -1.14, 1.20), (0, -.98, 1.22), (0, -.97, 1.09), (0, -1.05, 1.08)],
		[(0, .055, .07), (.4, .048, .055), (.8, .030, .032), (1, .010, .010)], lambda c: bronze(c, green=.6, rust=.3), 'hips', 7, 14, front=(1, 0, 0), fine=.9)
	k.tube([(0, .88, .70), (0, .90, .76)], [(0, .22, .14), (1, .02, .02)], planks, 'hips', 10, 1, fine=.5)
	def face(c, d, a):
		wood(c, '#57493d')
		c.lay('#1f1a19', span(d, .30, .36) * span(d, .80, .74) * .90)
		q = spokes(c, d, a, 8, .062, .42)
		on = c.cover(q) * (d < .80) * (d > .15)
		wood(c, '#75654f', on)
		c.lay('#2c2320', np.exp(-(q / .008) ** 2) * (d < .78) * (d > .22) * .7)
		x, y = metres(c)
		iron(c, on=span(d, .30, .26), rust=.8, sides='')
		iron(c, on=(d > .945) * 1.0, rust=.8, sides='')
		c.lay('#46392f', span(noise(x, y, .09, 5, 3), .5, .8) * .5)
		c.lay('#5b5140', span(noise(x, y, .13, 7, 3), .55, .75) * span(d, .6, .95) * .7)
	k.wheel('front', .33, .12, face, 16)
	k.wheel('back', .42, .14, face, 20)
	for x, y, z in ((.50, -.46, .33), (.54, .50, .42)):
		k.tube([(-x, y, z), (x, y, z)], [(0, .035), (1, .035)], lambda c: iron(c, rust=.8), 'hips', 6, 1, share='axle', fine=.5)

	# (the conch: it winds from its point behind to its mouth in front)
	line = [(0, .98, .70), (0, .66, .80), (0, .24, .96), (0, -.18, 1.24), (0, -.50, 1.56)]
	table = [(0, .012), (.07, .065), (.10, .058), (.17, .135), (.20, .125), (.29, .225), (.33, .215), (.45, .335), (.58, .355), (.72, .285), (.84, .265),
		(.94, .335), (1, .43)]
	def knobs(t, v):
		six = np.maximum(0, np.cos((t / math.tau + v) * math.tau * 6)) ** 3
		other = np.maximum(0, np.cos(t * 6)) ** 3
		return .058 * six * bump(v, 0 * v, .47, 0, .055, 1) + .030 * other * bump(v, 0 * v, .305, 0, .03, 1) + .045 * np.maximum(0, np.cos(t)) * span(v, .8,
			1) - .05 * span(v, .93, 1) * ragged(t / math.tau * 3, 6)
	def conch(c):
		x, y = metres(c)
		whalebone(c, '#b0a792')
		w = c.v + .035 * (c.u - .5)
		for q in (.10, .20, .33): c.lay('#4b3f38', np.exp(-((w - q) / .010) ** 2) * .75)
		c.lay('#8a6a5c', span(noise(c.u, c.v * 7, .06, 3, 4), .50, .68) * .65 * span(c.v, .02, .1))
		c.lay('#5c4a44', span(noise(c.u, c.v * 7, .06, 5, 4), .60, .76) * .6)
		band = np.mod(c.v * 24 + c.u * 2 + .8 * noise(x, y, .15, 11, 3), 1) - .5
		c.lay('#6e6152', np.exp(-(band / .08) ** 2) * .40 * span(noise(c.u * 4, c.v * 6, .2, 9, 2), .3, .6))
		c.lay('#cbc4b2', np.exp(-((c.v - .52 - .03 * np.sin(c.u * 38)) / .03) ** 2) * .30)
		c.lay('#5b6552', span(noise(x, y, .16, 13, 3) + .18 * np.cos((c.u - .5) * math.tau) * -1, .52, .76) * .60)
		# (it has split, and been held together)
		for path in ([(-.10, .70), (-.05, .78), (-.12, .86), (-.04, .97)], [(.24, .84), (.19, .91), (.26, .985)]):
			d, _ = far(c.x, c.y, curve([(a * c.wide, b * c.tall) for a, b in path], 6))
			c.lay('#2a211d', c.cover(d - .006) * .9)
			c.high = c.high - .004 * c.cover(d - .008)
		c.lay('#4a3a34', span(c.v, .90, 1) * .5)
		c.lay('#2d2725', span(c.v, .93, 1.0) * span(noise(x, y, .07, 15, 3), .38, .62) * .85)
		for q, wd in ((.63, .020), (.80, .018)):
			iron(c, on=np.exp(-((c.v - q) / wd) ** 8), rust=.85, sides='')
			riveted(c, [(a * c.wide, c.tall * q) for a in np.linspace(-.45, .45, 12)], .012, .14)
		barnacled(c, .46, .032, where=span(c.v, .75, .3) * .4)
	k.tube(line, table, conch, 'barrel', 20, [0, .05, .085, .10, .15, .185, .20, .26, .305, .33, .39, .45, .51, .58, .65, .72, .80, .87, .94, 1], extra=knobs,
		fine=1.4)
	def throat(c):
		c.lay('#8a716a', 1)
		c.lay('#5a3f40', span(c.v, .1, .5))
		c.lay('#1c1416', span(c.v, .45, .85))
		c.lay('#352b29', span(noise(*metres(c), .09, 3, 4), .40, .66) * .75)
		c.lay('#a99a8a', span(c.v, .08, 0) * .5)
		c.flat()
	k.tube([(0, -.50, 1.56), (0, -.36, 1.40), (0, -.10, 1.17)], [(0, .43), (.18, .36), (.5, .22), (.85, .13), (1, .002)], throat, 'barrel', 20, 5,
		extra=lambda t, v: (.045 * np.maximum(0, np.cos(t)) - .05 * ragged(t / math.tau * 3, 6)) * span(v, .2, 0), off='flip', fine=.9)
	def cradle(c):
		planks(c, WOOD)
		riveted(c, [(-.16, .86), (.10, 1.05), (-.33, .70), (.30, .70)], .013, .12)
	k.board([(-.34, .66), (-.42, .74), (-.24, 1.00), (-.06, 1.02), (.10, 1.16), (.20, 1.12), (.12, .90), (.34, .66)], .07, cradle, 'hips', .31, True, bevel=.012,
		fine=1.1)
	# (rope over all of it; round shot in the stern)
	for y, z, w in ((-.02, 1.13, .40), (.34, .92, .34)):
		over = [(x * w, y + .02 * math.sin(x * 5), z + .30 * (1 - abs(x) ** 2.4) - .36 * abs(x) ** 3) for x in np.linspace(-1, 1, 9)]
		k.tube(over, [(0, .022, .022), (1, .022, .022)], roped(CORD, .022, .5), 'barrel', 5, 12, front=(0, 1, 0), share='lashing', fine=.9)
	for x, y, z in ((.12, .72, .80), (0, .60, .82), (0, .80, .93)): k.egg((x, y, z), .092, lambda c: iron(c, '#565a5a', rust=.9), 'hips', mirror=x > 0,
		share='shot', us=9, vs=6, fine=.8)
	barnacles(k, [((.32, -.45, .52), (1, -.2, -.2), 7), ((-.36, .10, .50), (-1, 0, -.2), 7), ((.33, .40, .52), (1, .2, 0), 5)], 'hips', .034)
	barnacles(k, [((-.24, -.20, 1.44), (-.6, 0, .8), 6)], 'barrel', .036)
	coral(k, (.20, .22, 1.18), (.5, .3, 1), .24, 'barrel', 4, .026, 4)
	weed(k, 'weed', 'hips', (-.30, -.70, .62), .40, (-.02, 0, 0), .10, 4, 3)
	k.tube([(0, .86, .62), (0, .87, 1.3), (0, .88, 2.02)], [(0, .026), (1, .018)], planks, 'mast', 6, 2, front=(0, -1, 0), fine=.6)
	flag = owners(2, 1.0, patches=1, gather=0.0, mark=lambda c: sign(c, 0, c.tall * .40, .14, .9))
	k.tail('flag', 'mast', [(0, .90, 1.84), (0, 1.22, 1.80), (0, 1.54, 1.70), (0, 1.82, 1.60)], .44, flag, stiff=.10, team=True, front=(1, 0, 0), curl=.03,
		fine=1.4, tip=.75, rip=.44 if end else .30, across=8)
	side = part_of(out_from(tube(keel, beam, (0, 0, 1), square=2.7), .016), (.58, .85), (.34, .68))
	m.surf(torn(side, .10, 4), 7, 6, owners(3, 1.0, foot=.05), 'hips', mirror=True, team=True, both=True, fine=1.2)

	still = dict(hip=(0, 0, 0), hips=(0, 0, 0), barrel=(0, 0, 0), mast=(0, 0, 0))
	def fire(a, both):
		z = {**still, **both({'front': 0, 'back': 0})}
		return keys(
			(0, z),
			(.24, dict(barrel=(7, 0, 0), hip=(0, .03, -.02), hips=(2, 0, 0))),
			(.36, dict(barrel=(9, 0, 0), hips=(3, 0, 0))),
			(.44, dict(barrel=(-22, 0, 0), hip=(0, -.34, .03), hips=(-9, 0, 0), mast=(-8, 0, 0), **both({'front': -58, 'back': -46}))),
			(.54, dict(barrel=(-26, 0, 0), hip=(0, -.42, .0), hips=(-5, 0, 0), mast=(10, 0, 0), **both({'front': -72, 'back': -57}))),
			(.70, dict(barrel=(-14, 0, 0), hips=(2, 0, 0), hip=(0, -.41, -.02), mast=(-4, 0, 0))),
			(.90, dict(barrel=(-4, 0, 0), hips=(-1, 0, 0), hip=(0, -.36, 0), mast=(0, 0, 0))),
			(1.5, z),
		)
	def wreck(a, both):
		z = {**still, **{f'{wheel}.{side}': (0, 0, 0) for wheel in ('front', 'back') for side in 'lr'}}
		return keys(
			(0, z),
			(.14, dict(hip=(0, -.06, .06), hips=(-6, 0, 5), barrel=(-10, 0, 0))),
			(.44, {'hip': (.05, .05, -.24), 'hips': (14, 5, 15), 'barrel': (22, 0, 0), 'front.l': (20, 0, 52), 'back.l': (0, 10, 18), 'mast': (-16, 0, 10)}),
			(.56, {'hip': (.05, .05, -.20), 'hips': (10, 5, 11)}),
			(.72, {'hip': (.06, .06, -.27), 'hips': (13, 6, 14), 'barrel': (38, 6, 0), 'front.l': (26, 0, 76), 'front.r': (-30, 0, -34), 'mast': (34, 0, 30)}),
			(1.0, {'barrel': (34, 6, 0), 'mast': (58, 0, 40), 'front.r': (-34, 0, -46)}),
			(1.3, {'barrel': (36, 6, 0), 'mast': (54, 0, 38)}),
			(1.7, {'mast': (55, 0, 38)}),
		)
	return done(k, [], rolling(r, {'front': .33, 'back': .42}, fire=fire, wreck=wreck, hit=.42), tide=.30)


@person
def brinewing():
	"""A ray that swims the wind as it swam the deep. Slate above, a drowned belly below; hooks nobody could get out are still in it, and it follows the ships because of what falls from them"""
	k = Thing('brinewing', 2.3)
	k.lift = .10
	m, r = k.m, k.rig
	high = 2.0
	BACK, DARKER, SPOT, UNDER = '#4d565a', '#2b3236', '#a4aaa2', '#8f8e83'
	r.put('hips', 'root', (0, 0, high), (0, -.3, high))
	r.put('head', 'hips', (0, -.42, high), (0, -.80, high - .02))
	r.put('hind', 'hips', (.12, .52, high), (.35, .85, high), True)
	class At: pass
	k.hd = At()
	k.hd.at, k.hd.h = Vector((0, 0, 0)), 1.0

	def slate(c, on=None):
		x, y = metres(c)
		over = full(c, on)
		leather(c, BACK, on, worn=.5)
		c.lay(DARKER, span(noise(x, y, .22, c.seed, 4), .42, .72) * .80 * over)
		c.lay('#7a8484', span(noise(x, y, .10, c.seed + 3, 4), .56, .80) * .55 * over)
		c.lay('#5d6350', span(noise(x, y, .16, c.seed + 5, 3), .58, .80) * .45 * over)
		c.flat()
	def scars(c, many, long):
		"""White: where other things have had hold of it"""
		s = np.random.RandomState(c.seed + 4)
		for _ in range(many):
			p = np.array([s.uniform(-.36, .36) * c.wide, s.uniform(.12, .88) * c.tall])
			d = s.uniform(-1, 1, 2)
			d = d / np.hypot(*d) * long * s.uniform(.5, 1.2)
			c.line([p, p + d * .5 + s.uniform(-.02, .02, 2), p + d], .008, SPOT, -.001, .7, (.3, .5))
	line = [(0, .86, high - .01), (0, .46, high + .02), (0, .0, high + .05), (0, -.46, high + .03), (0, -.80, high - .01)]
	table = [(0, .05, .03), (.28, .20, .11), (.58, .33, .19), (.84, .30, .13), (1, .19, .035)]
	def body(c):
		slate(c)
		x, y = metres(c)
		a = np.abs(c.u - .5)
		edge = a + .05 * (noise(x, y, .09, 5, 3) - .5)
		c.lay(UNDER, span(edge, .235, .285))
		c.lay('#7c8078', span(edge, .235, .285) * span(noise(x, y, .10, 7, 3), .48, .76) * .7)
		for q in (.60, .64, .68, .72, .76): c.lay('#6b4b49', np.exp(-((c.v - q) / .006) ** 2) * span(a, .33, .36) * span(a, .46, .43))
		scars(c, 7, .16)
		barnacled(c, .40, .026, where=span(a, .14, .02) * .6)
		c.lay('#221a1c', span(c.v, .955, .985) * span(a, .13, .20))
	k.tube(line, table, body, ('hips', 'head'), 16, 12, fine=1.3)
	wing = pane((.17, -.02, high + .035), 1.55, (.46, .43, .37, .29, .20, .11, .02), (.66, .52, .38, .26, .16, .07, .01), .46, .05, .09, .02, 3)
	wingbones(r, wing, .4)
	r.lumps = [('hips', (0, .30, high), .16), ('hips', (0, 0, high), .20), ('hips', (0, -.3, high), .2)]
	def eaten_wing(u, v):
		"""Its hind edge bitten and split"""
		u, v = np.asarray(u, 'f8'), np.asarray(v, 'f8')
		bite = .26 * ragged(v * 3.1, 3) ** 1.4 * span(v, .10, .30)
		return wing(1 - (1 - u) * (1 - bite * span(1 - u, .45, 1)), v)
	eaten_wing.bones = wing.bones
	def top(c):
		slate(c)
		x, y = metres(c)
		s = c.u * 2 - 1
		c.lay(DARKER, span(s, .5, 1) * .6)
		c.lay('#8a9088', span(s, -.78, -.94) * .8)
		vein = np.mod(c.v * 11 + .5 * (noise(x, y, .2, 7, 3) - .5), 1) - .5
		c.lay(DARKER, np.exp(-(vein / .07) ** 2) * .45 * span(noise(x, y, .08, 9, 2), .3, .55))
		c.high = c.high + .002 * np.exp(-(vein / .10) ** 2)
		c.lay(SPOT, span(noise(x, y, .055, 21, 2), .74, .78) * span(noise(x, y, .24, 23, 2), .48, .60) * .75)
		scars(c, 9, .20)
		holed(c, .55, .07)
		eaten(c, 'lr', .02)
	def below(c):
		x, y = metres(c)
		leather(c, UNDER, worn=.4)
		c.lay('#6d7470', span(np.abs(c.u - .5) + .08 * (noise(x, y, .1, 3, 3) - .5), .34, .48) * .8)
		vein = np.mod(c.v * 11 + .5 * (noise(x, y, .2, 7, 3) - .5), 1) - .5
		c.lay('#7d6a64', np.exp(-(vein / .07) ** 2) * .40)
		c.lay('#7c8078', span(noise(x, y, .13, 5, 3), .50, .78) * .6)
	m.surf(eaten_wing, 9, 20, top, wing.bones, mirror=True, both=True, inside=below, fine=1.6, off=(.8, 0, 0))
	m.surf(torn(out_from(part_of(wing, (.10, .93), (.50, .70)), .012), .10, 5), 9, 4, owners(0, foot=.03, patches=1), wing.bones, mirror=True, team=True,
		fine=1.1, off=(.8, 0, high - 1))
	m.surf(pane((.09, .52, high + .01), .42, (.10, .13, .09, .02), (.16, .22, .16, .03), .30, .02), 5, 5, top, 'hind.l', mirror=True, both=True, fine=.9,
		off=(.3, 0, 0), share='fin')
	# (the lobes it steers its food in with, its eyes)
	def lobe(c):
		slate(c)
		c.lay('#8a9088', span(c.v, .68, .88) * .8)
	k.lock([(.19, -.72, high + .0), (.25, -.92, high - .01), (.24, -1.10, high - .06), (.16, -1.18, high - .13)], .085, lobe, share='lobe', flat=.35, lines=7,
		fine=1.2, tip=.3, front=(0, 0, 1))
	def eye(c):
		slate(c)
		c.lay('#141214', span(c.v, .20, .30) * span(c.v, .95, .85) * span(np.abs(c.u - .25), .22, .18))
		c.lay('#c3cdb8', bump(c.u, c.v, .25, .50, .07, .13))
		c.lay('#eef2ea', bump(c.u, c.v, .21, .40, .03, .05))
	k.egg((.315, -.60, high + .055), (.050, .058, .050), eye, 'head', us=9, vs=6, fine=2.0, share='eye')
	tail_ = [(0, .84, high - .01), (0, 1.15, high + .0), (0, 1.55, high - .02), (0, 1.95, high - .06), (0, 2.30, high - .10)]
	held = r.chain('belly', 'hips', tail_, stiff=.22, thick=.0, weight=.3)
	k.tube(tail_, [(0, .050, .035), (.4, .022, .020), (.9, .012, .012), (1, .003, .003)], slate, tuple(held) + ('hips',), 6, 12, fine=.9)
	k.lock([(0, 1.12, high + .02), (0, 1.26, high + .14), (0, 1.44, high + .18)], .035, whalebone, tuple(held), mirror=False, share='barb', front=(1, 0, 0))
	# (a harpoon it has worn for years, its line still on it)
	shaft = [V(-.16, .12, high + .12), V(-.27, .30, high + .42), V(-.38, .48, high + .72)]
	m.surf(tube([tuple(p) for p in shaft], [(0, .017, .017), (.96, .015, .015), (1, .010, .010)], front=(1, 0, 0)), 6, 3, planks, 'hips', fine=.9)
	k.tail('line', 'hips', [tuple(shaft[2] - V(-.02, .03, .05)), tuple(shaft[2] + V(-.02, .26, -.22)), tuple(shaft[2] + V(0, .60, -.42)),
		tuple(shaft[2] + V(.04, .98, -.52))], .030, roped(CORD, .018, .3), stiff=.05, curl=.03, tip=.8, across=2)
	# (its harness: rope, a band of sail, streamers)
	hug = out_from(tube(line, table, (0, 0, 1)), .014)
	m.surf(torn(part_of(hug, (0, 1), (.47, .59)), .04, 2), 18, 3, owners(0, foot=0, patches=2), 'hips', team=True, rim=.012, rims='tb', off=(0, None, high),
		fine=1.3)
	for a, b in ((.595, .625), (.44, .465)):
		m.surf(part_of(out_from(tube(line, table, (0, 0, 1)), .024), (0, 1), (a, b)), 16, 1, ropeturns(CORD, .035, .3), 'hips', rim=.016, rims='tb',
			off=(0, None, high), fine=1.2, share='harness rope')
	for side, x in (('l', .13), ('r', -.13)):
		k.tail('ribbon.' + side, 'hips', [(x, .10, high + .16), (x * 1.8, .42, high + .16), (x * 2.2, .80, high + .10), (x * 2.4, 1.18, high + .0)], .13, owners(2),
			team=True, front=(0, 0, 1), stiff=.05, curl=.03, drop=.3, rip=.40, across=5)
	barnacles(k, [((.12, -.30, high + .185), (.3, -.1, 1), 6), ((-.17, .22, high + .165), (-.4, .2, 1), 5)], 'hips', .028)
	weed(k, 'weed', 'hips', (-.10, -.05, high - .15), .46, (0, .10, 0), .09, 3, 4)
	return done(k, [], winged(r, high, 'ray'), tide=-9)


@person
def deepcaller():
	"""
	Who went down farther than the light, and came back with one of its own. It is they who open the gates of the sea. A cowl cut from an angler's jaws, its teeth
	about the face, its lure still burning: the one true light in the whole of this people
	"""
	k = Kin('deepcaller', 1.08, 1.12, belly=.022, waist=1.10, stoop=.11, crane=.07, shoulder=.248)
	k.lift = .08
	m, r = k.m, k.rig
	hp, ch, nk = k.hp, k.ch, k.nk
	end = now('laststand')
	ABYSS, PALER, GUM, TOOTH = '#6f6b60', '#565f60', '#6d4a4c', '#b3aa92'

	def deep_(c, on=None):
		"""The hide of what lives there: slack, black-blue, in patches scraped pale"""
		x, y = metres(c)
		over = full(c, on)
		leather(c, ABYSS, on, worn=.6)
		c.lay('#2f2e35', span(noise(x, y, .13, c.seed, 4), .48, .76) * .65 * over)
		c.lay(PALER, span(noise(x, y, .09, c.seed + 3, 4), .56, .80) * .60 * over)
		c.lay('#5a4a50', span(noise(x, y, .16, c.seed + 5, 3), .58, .80) * .50 * over)
		c.flat()
	def lights(c):
		"""Rows of small lights along its flank, most of them out"""
		x, y = metres(c)
		for i, (a, b) in enumerate(((.06, .62), (.15, .78), (.25, .60), (.34, .82), (.45, .66), (.56, .80), (.66, .62), (.77, .80), (.87, .66), (.95, .82))):
			d = np.hypot(c.x - (a - .5) * c.wide, c.y - b * c.tall)
			if i % 3 == 0: drowned_light(c, c.cover(d - .008), np.exp(-(d / .030) ** 2) * .5, .8)
			else:
				c.lay('#2b2a2f', c.cover(d - .011) * .8)
				c.lay('#737c78', c.cover(np.hypot(c.x - (a - .5) * c.wide, c.y - b * c.tall + .003) - .005) * .7)
	k.trunk(lambda c: deep_(c), 1.1)
	def robe(c):
		oilskin(c, '#3f4245', 6, 1.0, gather=0.0, slate=.16, salt=.6)
		x, y = metres(c)
		c.lay(PALER, span(c.v + .3 * (noise(x, y, .12, 7, 3) - .5), .60, 1.05) * .40)
		c.flat()
		lights(c)
		frayed(c, .06, '#74746c')
	k.robe(P, hp + .07, .02, (.300, .295), robe, folds=6, fold_=.026, fine=1.4, down=11, hem=False, rip=.34 if end else .20)
	cloak(k, .22, (.19, .36), (.16, .32), owners(6, patches=1, mark=lambda c: sign(c, 0, c.tall * .44, .13)), top=nk - .06, folds=4, rip=.40 if end else .30,
		inside=oiled('#4d4c50', 3))
	bindings(k, 'arm', (.46, .76), owners(0, foot=0), 1.60, 3, .020, 'both', team=True, share='sleeve band')
	def toothed(c):
		hide(c, '#4b4140')
		for i, a in enumerate(np.linspace(-.45, .45, 11)):
			if i in (3, 8): continue
			c.shape([((a - .02) * c.wide, 0), ((a + .02) * c.wide, 0), (a * c.wide, c.tall * (.7 + .15 * (i % 3) / 2))], TOOTH, .003)
	k.belt(toothed, high=.085, by=.024)
	k.arm(lambda c: deep_(c), 1.0, (0, .6))
	k.sleeve(oiled('#3c3f42', 5, lambda c: c.lay(PALER, span(c.v, .55, 1.0) * .3), foot=.06), .190, .078, 1.02, .07, pal=P, inside=oiled('#5a4648', 3))
	k.fist(lambda c: (skin(c, '#94a09c', '#6d5f68'), c.flat(), c.lay('#33363a', span(c.v, .60, .95) * .6), knuckles(c)), 1.05)
	k.foot(hides(tone='#4b4140'), .95, fine=.5)

	hd = k.head(lambda c, hd: draw(c, hd, '#a5afa9', '#77646c', '#33343c', '#2b2c30', '#d9f7ea', '#5f545e', frown=.9, thick=.7, age=1.0, shadow=.9,
	shade='#3a3a44', look='hooded', eye=1.10, glow=True, bags=1.0, hollow=2.0, light='#dce8e2'), .262, nose=1.05, nosew=1.1,
		cheek=1.7, bones=1.06, jaw=.84, chin=1.0, temple=.96, eyes=.006)
	# (the cowl: a brow of the beast, its teeth hanging; its lower jaw a collar, teeth standing)
	def cowl(c):
		deep_(c)
		for i, a in enumerate(np.linspace(-.45, .45, 9)):
			if i in (2, 6): continue
			c.line([(c.wide * a, c.tall * .1), (c.wide * a * 1.1 + .01 * math.sin(i * 3), c.tall * .9)], .010, PALER, .003, .5, (.3, .3))
		c.lay(GUM, span(c.v + .06 * noise(c.u, c.v, .06, 3, 2), .92, 1.0) * .8)
		at = np.hypot((c.u - .27) * c.wide, (c.v - .52) * c.tall)
		c.lay('#201d21', np.exp(-(at / .035) ** 4))
		c.lay('#8f988a', c.cover(at - .022))
		c.lay('#5a625a', c.cover(at - .022) * span(at, .008, .022) * .6)
		eaten(c, 'b', .008)
	low = [(0, 1.00), (.13, .92), (.20, .62), (.28, .24), (.38, -.14), (.55, -.30), (1, -.36)]
	k.cap(cowl, low, .30, 1.10, both=True, inside=hides(tone='#5d4344'), back=.22, fine=1.9)
	def tooth(c):
		whalebone(c, TOOTH)
		c.lay('#5f4b3f', span(c.v, .30, 0) * .8)
	for i, (x, z, l) in enumerate(((.07, 1.02, .30), (.19, .97, .24), (.30, .84, .27), (.37, .62, .20))):
		for s in (1, -1):
			long = l * (.42 if (i, s) in ((1, 1), (2, -1)) else 1)
			k.lock([(s * x, -.62 + x * .75, z), (s * x * 1.02, -.68 + x * .75, z - long * .5), (s * x * .96, -.60 + x * .75, z - long)], .042, tooth, share='tooth',
				flat=.8, sides=5, lines=3, fine=1.0, mirror=False, tip=.05 if long == l else .5)
	k.collar(lambda c: (deep_(c), c.lay(GUM, span(c.v, .14, .02) * .8), eaten(c, 't', .008)), .130, high=.125, flare=.100, both=True,
		inside=hides(tone='#5d4344'), vs=3, low=.045, dip=.06, wide=1.12)
	for a, l in ((.16, .12), (.46, .15), (.80, .12), (1.16, .13), (1.55, .10)):
		R = .245
		x, y = math.sin(a) * R * 1.10, k.yn - math.cos(a) * R
		m.surf(lock([(x * .94, y + .01, nk + .055), (x * 1.04, y - .012 * math.cos(a), nk + .055 + l * .55), (x * .94, y + .010, nk + .055 + l)], .019, .8), 5, 3,
			tooth, 'chest', mirror=True, share='tooth', fine=1.0)
	# (its fin, and the lure)
	def fin(c):
		deep_(c)
		ray = np.abs(np.mod(c.u * 6, 1) - .5)
		c.lay(PALER, np.exp(-((ray - .5) / .12) ** 2) * .6)
		c.lay(GUM, span(c.v, .55, 1) * .55)
		holed(c, .6, .05)
	for a, b, l in ((.10, 1.24, .42), (.34, 1.18, .50), (.52, .96, .44)):
		k.lock([(0, a, b - .1), (0, a + .16, b + l * .6), (0, a + .34, b + l)], .12, fin, mirror=False, share='dorsal', flat=.16, front=(1, 0, 0), fine=1.2, tip=.3)
	stalk = [k.H(0, -.18, 1.16), k.H(0, -.42, 1.72), k.H(0, -.92, 1.98), k.H(0, -1.42, 1.72), k.H(0, -1.52, 1.34)]
	held = r.chain('lure', 'head', stalk, stiff=.34, thick=.0, weight=.8)
	m.surf(tube(stalk, [(0, .028, .028), (.5, .017, .017), (1, .011, .011)], (1, 0, 0)), 6, 12, lambda c: deep_(c), tuple(held) + ('head',), fine=1.0)
	def lure(c):
		x, y = metres(c)
		glow = .55 + .45 * bump(c.v, 0 * c.v, .60, 0, .30, 1)
		vein = np.abs(noise(x, y, .030, 3, 2) - .5)
		drowned_light(c, glow, strong=1.0)
		c.lay('#3f7a6c', np.exp(-(vein / .022) ** 2) * .50)
		c.lay('#4a5a54', span(c.v, .14, .0) * .9)
	k.egg(k.H(0, -1.53, 1.12), .066, lure, held[-1], mirror=False, us=11, vs=8, fine=1.2)
	k.lock([(0, -1.53, .90), (.03, -1.56, .76), (-.03, -1.50, .60)], .05, lambda c: drowned_light(c, span(c.v, 1.0, .2) * .8, strong=.8), held[-1], mirror=False,
		flat=.6, tip=.1, share='wisp')
	cable(k, necklace(k, .13, .040, nk + .010), ('chest', 'neck'), .017, TARRED)
	rings(k, 'pendant', k.spot(0, nk - .10, .055), 6, .16, 'chest', .10)
	barnacles(k, [((k.sh[0] * .9, k.yn + .06, k.sh[2] + .075), (.2, .2, 1), 5)], ('chest', 'shoulder.l'), .020)
	k.satchel(1.05, .22, .20, .12, '#574a45', '#6d5f52', metal_='#6d7172', side=-1)
	hung(k, 'teeth', -.80, [('tooth', TOOTH), ('bead', '#59655f'), ('tooth', '#8f8674'), ('tooth', TOOTH)], .34, hp + .05)
	k.gourd(-1.30, .060, '#5a5148', '#6d5f52')
	weed(k, 'weed', 'chest', (-.20, k.yn + .10, nk - .06), .42, (-.02, .03, 0), .07, 3, 6)
	if end: k.strap(sling(bled=.5), 1, .10, .040, share='bandage strap')
	return done(k, [('fathom_hook', 'handslot.r')], clips.caster(r))


@person
def harborshell():
	"""
	Older than the walls. Coral took root on it and has died; the light on its back was the last one lit when the harbour fell, and there is a watch in it still.
	Where it stands the tide comes in
	"""
	k = Thing('harborshell', 2.0)
	m, r = k.m, k.rig
	SKIN, SKINDARK, SHELL_, SAND, HORN = '#7d7a66', '#3f3e36', '#586157', '#a49a82', '#9c8f76'
	r.put('hips', 'root', (0, .20, .78), (0, -.1, .80))
	r.put('chest', 'hips', (0, -.20, .78), (0, -.62, .80))
	r.put('neck', 'chest', (0, -.74, .70), (0, -1.08, .92))
	r.put('head', 'neck', (0, -1.10, .94), (0, -1.50, .90))
	r.put('jaw', 'head', (0, -1.16, .86), (0, -1.46, .80))
	r.put('tail', 'hips', (0, 1.02, .52), (0, 1.35, .36))
	r.limb('fore', 'chest', (.50, -.46, .62), (.68, -.56, .36), (.66, -.50, .12), (.68, -.72, .03), -1)
	r.limb('hind', 'hips', (.48, .62, .60), (.66, .74, .34), (.64, .66, .12), (.64, .48, .03), 1)

	def skin_(c, size=.050):
		x, y = metres(c)
		scaled(c, SKIN, SKINDARK, '#a19c82', size)
		c.lay(SKINDARK, span(noise(x, y, .16, c.seed, 3), .46, .80) * .55)
		c.lay('#5f6a54', span(noise(x, y, .12, c.seed + 3, 3), .56, .80) * .45)
		c.lay(SALT, span(noise(x, y, .07, c.seed + 5, 4), .62, .80) * .30)
		c.flat()
	# (the shell: a dome of thirteen great plates and their border)
	cx, cy, cz, RX, RY, RZ = 0, .10, .56, .88, 1.10, .92
	def dome(u, v):
		a, v = np.asarray(u, 'f8') * math.tau, np.asarray(v, 'f8')
		b = v * math.pi * .5
		lip = ease((v - .86) / .14)
		q = 1 + .10 * lip + .012 * np.cos(a * 13) * ease((v - .5) / .5) - .07 * ragged(np.asarray(u) * 5, 3) * ease((v - .90) / .10)
		R = np.sin(b) ** .92 * q
		return np.stack([cx + np.sin(a) * R * RX, cy - np.cos(a) * R * RY, cz + np.cos(b) * RZ + .02 * lip], -1)
	spots = [(0, .62), (0, .22), (0, -.20), (0, -.62)] + [(s * .52, y) for s in (-1, 1) for y in (.42, .0, -.42)]
	def plates(c):
		a, R = c.u * math.tau, c.v
		X, Y = np.sin(a) * R, np.cos(a) * R
		wander = noise(X, Y, .16, 31, 3) - .5
		leather(c, SHELL_, worn=.4)
		ds = np.stack([np.hypot(X - x + .09 * wander, Y - y - .07 * wander) for x, y in spots])
		near_ = np.sort(ds, 0)
		gap, own, which = near_[1] - near_[0], near_[0], ds.argmin(0)
		inside_ = span(R, .84, .80)
		tone = np.mod(np.sin(which * 12.9) * 437.5, 1)
		c.lay('#74776a', span(tone, .5, 1) * .5 * inside_)
		c.lay('#494f43', span(tone, .4, 0) * .5 * inside_)
		c.lay('#3a4038', span(own, .12, .32) * .60 * inside_)
		for q in (.07, .13, .19):
			ring = own - q - .03 * wander
			c.lay('#9b9c84', np.exp(-(ring / .010) ** 2) * .30 * span(noise(X, Y, .08, 33, 2), .32, .55))
			c.high = c.high + .003 * np.exp(-(ring / .014) ** 2)
		c.lay('#262a25', span(gap, .040, .012) * inside_ * .85)
		c.high = c.high + .016 * span(gap, .0, .09) * inside_
		border_ = 1 - inside_
		c.lay('#77735f', border_)
		c.lay('#51493c', border_ * span(noise(X, Y, .10, 35, 3), .45, .75) * .7)
		seam = np.abs(np.mod(c.u * 26 + .1 * wander, 1) - .5)
		c.lay('#262a25', border_ * span(seam, .455, .485) * .8)
		c.lay('#262a25', np.exp(-((R - .835) / .008) ** 2) * .8)
		c.lay('#4f5b49', span(noise(X, Y, .30, 5, 4), .54, .70) * inside_ * .70)
		c.lay('#6a7060', span(noise(X, Y, .12, 7, 3), .62, .78) * inside_ * .50)
		c.lay(SALT, span(noise(X, Y, .09, 9, 4), .62, .80) * .30)
		# (where somebody's shot has gone in)
		for path in ([(.10, .50), (.24, .36), (.40, .40)], [(-.30, -.10), (-.44, -.24), (-.40, -.42)]):
			d, _ = far(X, Y, curve(path, 6))
			c.lay('#1f211e', c.cover((d - .007) * 1.0) * .9)
			c.high = c.high - .008 * np.exp(-(d / .012) ** 2)
		c.flat()
		barnacled(c, .52, .050, where=span(R, .5, .9))
	m.surf(dome, 30, [0, .12, .25, .38, .5, .62, .73, .82, .88, .94, 1], plates, ('hips', 'chest'), fine=1.7, off=(cx, cy, cz), rim=.05, rims='b')
	def under(c):
		leather(c, SAND, worn=.6)
		c.lay('#5f5342', np.exp(-((np.mod(c.v * 6 + .3 * noise(c.u, c.v, .2, 3, 2), 1) - .5) / .05) ** 2) * .7)
		c.lay(SLIME, span(noise(*metres(c), .14, 5, 3), .50, .78) * .6)
	k.tube([(0, 1.08, .50), (0, .70, .46), (0, .10, .44), (0, -.55, .46), (0, -.86, .54)],
		[(0, .20, .06), (.2, .60, .16), (.5, .74, .18), (.8, .58, .16), (1, .26, .09)], under, ('hips', 'chest'), 14, 7, front=(0, 0, -1), fine=.6)
	class At: pass
	k.hd = At()
	k.hd.at, k.hd.h = Vector((0, 0, 0)), 1.0
	def throat(c):
		skin_(c)
		c.lay('#2c2a25', np.exp(-((np.mod(c.v * 7 + .08 * np.sin(c.u * 19), 1) - .5) / .09) ** 2) * .65)
		c.lay(SAND, span(np.abs(c.u - .5), .36, .46) * .35)
	k.tube([(0, -.56, .64), (0, -.82, .74), (0, -1.02, .92), (0, -1.16, 1.0)], [(0, .29, .24), (.35, .250, .225), (.75, .195, .185), (1, .17, .16)], throat,
		('chest', 'neck', 'head'), 14, 9, fine=1.1, extra=lambda t, v: .016 * np.cos(v * 7 * math.tau))

	# (head: a skull with a brow like an eave, eyes set deep under it, cheeks full of jaw, a hooked beak)
	HIDE, SOOT_ = '#6b6856', '#26231f'
	near = lambda t, v, a, b, da, db: np.exp(-((np.abs(t) - a) / da) ** 2 - ((v - b) / db) ** 2)
	def swell(t, v):
		return (.062 * near(t, v, .86, .50, .26, .20) - .055 * near(t, v, 1.42, .58, .26, .10) + .050 * near(t, v, 1.95, .30, .42, .18) + .020 * near(t, v, 0, .25,
		.16, .25)
			- .016 * near(t, v, .45, .40, .15, .22) + .022 * near(t, v, 1.75, .74, .22, .14))
	line = [(0, -1.00, 1.02), (0, -1.18, 1.10), (0, -1.42, 1.06), (0, -1.62, .96), (0, -1.74, .86)]
	table = [(0, .15, .13), (.20, .225, .165), (.45, .215, .160), (.68, .165, .130), (.88, .115, .095), (1, .05, .045)]
	tops = ((0, 0, 1), (0, -.2, 1), (0, -.5, 1), (0, -.8, .8))
	def face(c):
		scaled(c, HIDE, SOOT_, '#a19c82', .040)
		c.flat()
		a = np.abs(c.u - .5) * math.tau
		c.lay(SOOT_, span(noise(*metres(c), .10, c.seed, 3), .5, .85) * .45)
		c.lay('#5f6a54', span(noise(*metres(c), .08, c.seed + 3, 3), .56, .80) * .45)
		c.lay(SOOT_, near(a, c.v, 1.36, .58, .34, .12) * .9)
		c.lay(SOOT_, np.exp(-((a - 1.10) / .10) ** 2) * span(c.v, .34, .44) * span(c.v, .72, .64) * .85)
		c.lay('#aba48a', near(a, c.v, .80, .50, .14, .17) * .7)
		c.lay('#aba48a', near(a, c.v, 1.98, .30, .22, .10) * .35)
		c.lay(HORN, span(c.v, .74, .80) * span(a, 2.3, 2.1))
		c.lay('#4d3c2e', np.exp(-((c.v - .765) / .012) ** 2) * .8)
		for s in (-1, 1): c.dab(s * c.wide * .040, c.tall * .90, .013, .017, SOOT_, 1)
		for y0 in (.22, .29): c.line([(c.wide * .10, c.tall * y0), (c.wide * .17, c.tall * (y0 + .13))], .011, '#a8857a', .004, .8, (.2, .3))
		for q in (.10, .20, .30): c.lay(SOOT_, np.exp(-((c.v - q - .02 * np.cos(a * 2)) / .012) ** 2) * span(a, 1.5, 1.2) * .5)
	head = tube(line, table, tops, swell, 2.4)
	m.surf(head, 22, 16, face, 'head', fine=2.4, off=(0, -1.35, 1.0))
	spot = lambda t, v: V(*head(np.array(.5 + t / math.tau), np.array(v)))
	side = 1 if spot(1.42, .58)[0] > 0 else -1
	at, out = spot(1.36 * side, .575), unit(V(.86, -.46, .10))
	def eye(c):
		c.lay('#1f1814', 1)
		q = np.hypot((c.u - .5) * 1.9, c.v - .5)
		c.lay('#a9b590', span(q, .30, .26))
		c.lay('#dfe6c8', bump(c.u, c.v, .5, .60, .09, .11) * .8)
		c.lay('#5b6246', span(q, .20, .29) * span(q, .33, .29) * .8)
		c.lay('#0f0d0b', np.exp(-(((c.u - .5) * 1.9) / .055) ** 2) * span(np.abs(c.v - .5), .25, .20))
		c.lay('#f4f6ee', c.cover(np.hypot((c.u - .46) * 1.9, c.v - .40) - .040))
		put(c, 'crisp', 1, 1)
	k.egg(tuple(at + out * .004), (.058, .044, .052), eye, 'head', axes=(unit(np.cross(V(0, 0, 1), out)), tuple(-out), (0, 0, 1)), us=12, vs=8, fine=2.6,
		share='eye')
	def crusted(c):
		scaled(c, '#57533f', SOOT_, '#a69c80', .030)
		c.lay('#b3a88c', span(c.v, .55, 1.0) * .65)
		c.lay(SOOT_, span(c.v, .18, 0) * .7)
	# (lids, the eaves over them, a crown of spines round the back of the skull)
	m.surf(lock([tuple(spot(.95 * side, .34)), tuple(spot(1.02 * side, .48) + V(.022, -.01, .012)), tuple(spot(1.06 * side, .62) + V(.020, -.04, .006)),
	tuple(spot(1.0 * side, .71) + V(.004, -.045, -.022))], .052, .62, (0, 0, 1), .25), 8, 8, crusted, 'head',
		mirror=True, share='brow', fine=1.6)
	m.surf(lock([tuple(spot(1.72 * side, .50)), tuple(spot(1.70 * side, .59) + V(.010, 0, 0)), tuple(spot(1.60 * side, .66))], .022, .7, (0, 0, 1), .2), 6, 5,
		lambda c: (skin_(c), c.lay(SOOT_, .35)), 'head', mirror=True, share='lid', fine=1.2)
	for i, (t, v, l) in enumerate(((.34, .10, .17), (.86, .13, .22), (1.36, .17, .25), (1.86, .24, .20))):
		q = spot(t * side, v)
		o = unit(q - V(0, -1.20, .98))
		m.surf(lock([tuple(q - o * .03), tuple(q + (o * .5 + V(0, .30, .10)) * l), tuple(q + (o * .75 + V(0, .85, .16)) * l)], .058 - .004 * i, .8, (0, 0, 1), .06),
			7, 5, crusted, 'head', mirror=True, share='spine', fine=1.1)
	k.tube([(0, -1.00, 1.17), (0, -1.12, 1.31), (0, -1.05, 1.40)], [(0, .05, .06), (.5, .035, .05), (1, .003, .003)], crusted, 'head', 7, 5, front=(1, 0, 0),
		fine=1.1)
	def horn(c):
		whalebone(c, HORN)
		c.lay('#5f4a38', span(c.v, .30, .0) * .6)
		c.lay('#3a2e24', span(c.v, .72, 1.0) * .8)
		for x in (.36, .47, .61): c.lay('#4d3c2e', np.exp(-((c.u - x - .03 * np.sin(c.v * 9)) / .010) ** 2) * span(c.v, .1, .5) * .6)
	k.tube([(0, -1.60, 1.005), (0, -1.74, .955), (0, -1.835, .845), (0, -1.830, .715)],
	[(0, .075, .045), (.32, .108, .075), (.62, .075, .070), (.85, .032, .040), (1, .003, .003)], horn, 'head', 12, 9,
	front=((0, 0, 1), (0, -.6, 1), (0, -1, .4), (0, -1, 0)), fine=1.8,
		square=2.3)
	k.lock([(.110, -1.50, .885), (.125, -1.585, .845), (.110, -1.640, .775)], .034, horn, share='fang', flat=.7, lines=5, front=(1, 0, 0), fine=1.2, tip=.05)
	# (jaw: as heavy as the rest of it, its edge as sharp, spines hung under)
	def jaw(c):
		scaled(c, HIDE, SOOT_, '#a19c82', .040)
		c.flat()
		a = np.abs(c.u - .5)
		c.lay('#3a1f1e', span(a, .30, .36))
		c.lay('#7d4a45', span(a, .42, .5) * span(c.v, .7, .5))
		c.lay(HORN, span(c.v, .64, .70))
		c.lay('#4d3c2e', np.exp(-((c.v - .67) / .014) ** 2) * .8)
		c.lay(HORN, np.exp(-((a - .285) / .035) ** 2) * span(c.v, .3, .4))
	k.tube([(0, -1.06, .885), (0, -1.26, .835), (0, -1.48, .800), (0, -1.655, .800), (0, -1.720, .860)],
		[(0, .175, .060), (.30, .200, .080), (.62, .150, .066), (.88, .085, .045), (1, .012, .012)], jaw, 'jaw', 14, 9, front=(0, 0, -1), fine=1.6, square=2.4)
	for x, y, z, l in ((.07, -1.52, .745, .10), (.12, -1.34, .775, .14), (.05, -1.36, .765, .12), (.14, -1.18, .80, .15)):
		k.lock([(x, y, z + .02), (x * 1.15, y + .02, z - l * .5), (x * 1.1, y + .05, z - l)], .024, crusted, 'jaw', share='wattle', flat=.8, lines=4, sides=5,
			front=(0, -1, 0), fine=.8)
	weed(k, 'jaw weed', 'jaw', (-.09, -1.42, .78), .30, (0, .02, 0), .07, 3, 5)
	def leg(c):
		skin_(c)
		c.lay(HORN, span(c.v, .90, .94) * (np.abs(np.mod(c.u * 8, 1) - .5) < .30) * span(np.abs(c.u - .5), .30, .26))
		barnacled(c, .36, .034, where=bump(c.v, 0 * c.v, .5, 0, .2, 1))
	for n, hip, knee, foot in (('fore', (.42, -.44, .60), (.68, -.56, .36), (.66, -.50, .12)), ('hind', (.40, .60, .58), (.66, .74, .34), (.64, .66, .12))):
		half = tuple((a + b) / 2 for a, b in zip(hip, knee))
		k.tube([hip, half, knee, foot, (foot[0], foot[1], .0)], [(0, .19, .20), (.35, .185, .20), (.65, .155, .165), (.88, .165, .175), (1, .185, .195)], leg,
			tuple(n + q + '.l' for q in 'udf'), 11, 8, mirror=True, front=(0, -1, 0), fine=.9, share='leg ' + n)
	k.tube([(0, .98, .52), (0, 1.18, .44), (0, 1.38, .32)], [(0, .12, .10), (1, .01, .01)], skin_, 'tail', 8, 4, fine=.6)

	# (what grew on it: coral, dead; and the light)
	def on(x, y): return float(cz + RZ * math.sqrt(max(0, 1 - min(1, math.hypot(x / RX, (y - cy) / RY)) ** 2)))
	for j, (x, y, h, many, thick) in enumerate(((.42, -.32, .52, 5, .050), (-.46, -.12, .66, 5, .056), (.40, .52, .64, 4, .054), (-.38, .62, .46, 4, .048),
		(.62, .10, .30, 3, .040), (-.62, .34, .30, 3, .040))):
		coral(k, (x, y, on(x, y) - .03), (x * .5, (y - cy) * .4, 1), h, 'hips', many, thick, j + 2)
	places = ((.20, -.62), (-.24, .30), (.56, .30), (-.60, -.42))
	barnacles(k, [((x, y, on(x, y)), (x, (y - cy) * .7, .9), 6) for x, y in places], 'hips', .050)
	weed(k, 'shell weed', 'hips', (-.80, .05, .66), .44, (-.06, 0, 0), .14, 4, 4)
	weed(k, 'shell weed 2', 'hips', (.62, .78, .66), .40, (.04, .05, 0), .13, 4, 8)
	top = on(0, .20) - .06
	def stone(c):
		x, y = metres(c)
		leather(c, '#9a9384', worn=.4)
		c.flat()
		wander = .3 * (noise(x, y, .05, 3, 3) - .5)
		c.lay('#5d564b', np.exp(-((np.mod(c.v * 12 + wander, 1) - .5) / .08) ** 2) * .5)
		c.lay('#5f6a5c', span(np.mod(c.v * 3, 1), .5, .48) * span(noise(x, y, .05, 7, 4), .58, .46) * .65)
		c.lay('#5a5648', span(noise(x, y, .10, 5, 4), .48, .76) * .6)
		c.shape([(-.05, c.tall), (.05, c.tall), (.05, c.tall - .12), (0, c.tall - .17), (-.05, c.tall - .12)], '#2b211d', .004)
		for q in (-.12, .12): c.shape([(q - .02, c.tall * .45), (q + .02, c.tall * .45), (q + .02, c.tall * .55), (q - .02, c.tall * .55)], '#c9b98a')
		c.lay(SLIME, span(c.v, .6, 1.0) * .6)
		weep(c, [(-.15, c.tall * .02), (.02, c.tall * .02), (.19, c.tall * .02), (-.33, c.tall * .02)], .22, .02)
	k.tube([(0, .20, top + .78), (0, .20, top + .40), (0, .20, top)], [(0, .125, .125), (.5, .150, .150), (1, .195, .195)], stone, 'hips', 12, 4, fine=1.3)
	k.tube([(0, .20, top + .84), (0, .20, top + .77)], [(0, .185, .185), (1, .165, .165)], lambda c: iron(c, rust=.8), 'hips', 12, 1, fine=.8)
	def lantern(c):
		pane_ = np.abs(np.mod(c.u * 6, 1) - .5)
		lit = span(pane_, .44, .38) * (.45 + .55 * bump(c.v, 0 * c.v, .5, 0, .35, 1)) * (np.floor(np.mod(c.u, 1) * 6) != 4)
		c.lay('#2f3a38', 1)
		drowned_light(c, lit, strong=1.0)
		c.lay('#3d3a36', span(pane_, .40, .44))
	k.tube([(0, .20, top + 1.04), (0, .20, top + .83)], [(0, .10, .10), (1, .10, .10)], lantern, 'hips', 12, 1, fine=1.2)
	k.tube([(0, .20, top + 1.28), (0, .20, top + 1.14), (0, .20, top + 1.02)], [(0, .008, .008), (.5, .10, .10), (1, .175, .175)],
		lambda c: bronze(c, green=.7, rust=.4), 'hips', 12, 3, fine=1.0)
	k.tube([(0, .20, top + 1.24), (0, .20, top + 1.62)], [(0, .014), (1, .010)], lambda c: iron(c, rust=.8), 'hips', 5, 1, front=(0, -1, 0), fine=.5)
	k.tail('flag', 'hips', [(0, .21, top + 1.50), (0, .46, top + 1.48), (0, .74, top + 1.42), (0, .98, top + 1.36)], .30, owners(2, gather=0.0), stiff=.10,
		team=True, front=(1, 0, 0), curl=.03, fine=1.2, tip=.7, rip=.40, across=6)
	# (old sail of the owner's hung from under the shell's border)
	def hung_(u, v):
		a = (np.asarray(u, 'f8') * .60 + .20) * math.pi
		v = np.asarray(v, 'f8')
		R = .985 + .02 * np.cos(a * 22) * v
		low_ = .22 + .10 * ragged(np.asarray(u) * 5, 4) + .08 * ragged(np.asarray(u) * 1.4, 7)
		return np.stack([np.sin(a) * RX * R, cy - np.cos(a) * RY * R, cz + .035 - v * low_], -1)
	m.surf(hung_, 22, 3, owners(9, .9, patches=3, foot=.05), ('hips', 'chest'), mirror=True, both=True, team=True, fine=1.3, off=(0, cy, .4))
	return done(k, [], four_legged(r, .86, True, .34, .60), tide=.36)


@person
def krakenbride():
	"""
	Vaela, Orsen's daughter, wed to what lies under the harbour so that it would leave the harbour alone. She went down to it in her mother's linen. It has not let go of
	her since: its arms stand over her brow and coil under her hem, and where her blood should show, something pale does
	"""
	k = Kin('krakenbride', woman=True, waist=.86, ankle=.12, shin=.44, thigh=.44, chest=1.02, hand=.150, neck=.98, size=HERO)
	m, r = k.m, k.rig
	hp, ch, nk = k.hp, k.ch, k.nk
	end = now('laststand')
	FLESH_, BRUISE = '#b7bdb6', '#6f6a78'
	GOWN = '#8d948b'

	def gown(folds, wet, foot=.06):
		"""Linen that was white: scales of something have grown in the weave, and the dark has climbed it"""
		def paint(c):
			x, y = metres(c)
			canvas(c, GOWN, folds, 1.0 if folds else 0, gather=0.0 if folds else None, tides=0)
			cell_, which, _ = cells(x, y * 1.2, .030, c.seed + 3)
			grown = span(noise(x, y, .13, c.seed + 5, 4) + .25 * c.v, .50, .70)
			c.lay('#5d7a72', grown * span(cell_, .40, .55) * .35)
			c.lay('#c7d2c8', grown * np.exp(-((cell_ - .34) / .07) ** 2) * .30 * (which > .4))
			if wet:
				h_ = c.v + .24 * (noise(x, y, .14, 7, 4) - .5) + .07 * (noise(x, y * .2, .02, 9, 2) - .5)
				c.lay('#6f8a80', span(h_, .20, .50) * .55 * wet)
				c.lay('#3d5751', span(h_, .42, .80) * .75 * wet)
				c.lay('#2f3836', span(h_, .74, 1.02) * .75 * wet)
				for level in (.36, .58): c.lay(SALT, np.exp(-((h_ - level) / .007) ** 2) * span(noise(x, y, .05, 11, 3), .38, .56) * .5)
			c.flat()
			if folds: holed(c, .5)
			if foot: frayed(c, foot, '#3a4541')
		return paint
	def bodice(c):
		gown(0, 0, 0)(c)
		c.front((0, 0, 0), both=True)
		# (closed to the throat: boned up from the waist, laced down the middle with cord)
		for x, y in ((.045, ch + .06), (.105, ch + .10), (.165, ch + .06)):
			c.line([(x * .30, hp + .10), (x * .62, ch - .06), (x, y)], .016, '#4c5a54', .010, .70)
			c.line([(x * .30 + .005, hp + .10), (x * .62 + .006, ch - .06), (x + .006, y)], .005, '#c6c9bd', .002, .5)
		c.line([(0, hp + .06), (0, ch + .06)], .012, '#3a403c', -.002, .8)
		for i, z in enumerate(np.linspace(hp + .12, ch + .04, 7)): c.line([(-.002, z), (.034, z + (.018 if i % 2 else .010))], .007, '#8a7d66', .003, .95)
		c.lay('#4c5a54', span(c.y + .05 * (noise(c.x, c.y, .06, 5, 3) - .5), hp + .16, hp - .02) * .7)
		# (what is under her skin goes on under the cloth)
		for path in ([(.030, nk - .02), (.055, nk - .10), (.040, ch + .05)], [(.055, nk - .10), (.105, nk - .13), (.130, ch + .06)]): c.line(path, .010, '#4f5f63',
			.003, .55, (.1, .6))
	k.trunk(bodice, 1.8)

	# (the gown: out from under it eight arms that never lie still)
	k.robe(P, hp + .08, .30, (.325, .320), gown(6, 1.0), folds=7, fold_=.030, flare=.80, fine=1.3, down=10, hem=False, rip=.42 if end else .26)
	# (a flag of the harbour wound about her hips and knotted at the left, its ends to her heel)
	k.over(lambda u: hp + .055 - .02 * u, lambda u: hp - .045 - .05 * ragged(u * 2, 3), lambda u, v: .034 + .012 * v + .006 * np.sin(v * 9 + u * 6) ** 2,
		owners(0, foot=0, patches=1), 11, 4, 1.4, team=True)
	for name, x, y, low, wide in (('sash', .20, -.10, .74, .17), ('sash2', .24, .03, .56, .14)):
		k.tail(name, 'hips', [(x, k.yn + y, hp + .02), (x + .09, k.yn + y * 1.3, hp - .16), (x + .15, k.yn + y * 1.5, hp - low * .6),
			(x + .16, k.yn + y * 1.6, hp - low)], wide, owners(2, mark=lambda c: sign(c, 0, c.tall * .62, .055)), team=True, rip=.34, across=6)
	for i, (a, w) in enumerate(((.34, .070), (.98, .078), (1.62, .080), (2.40, .084))):
		d = V(math.sin(a), -math.cos(a), 0)
		z = lambda q: hp - .06 - q
		pts = [V(0, k.yn, z(-.02)) + d * .17, V(0, k.yn, z(.24)) + d * .30, V(0, k.yn, z(.56)) + d * .385, V(0, k.yn, .115) + d * .47,
			V(0, k.yn, .060) + d * (.62 + .03 * i), V(0, k.yn, .085) + d * (.76 + .03 * i), V(0, k.yn, .20) + d * (.80 + .03 * i)]
		at = [tuple(pts[j]) for j in (0, 2, 3, 5, 6)]
		held = r.chain('arm%d.l' % i, 'hips', at, stiff=.16, thick=.03)
		r.chain('arm%d.r' % i, 'hips', [(-x, y, q) for x, y, q in at], stiff=.16, thick=.03)
		m.surf(tube([tuple(p) for p in pts], [(0, w * .8, w * .7), (.35, w, w * .85), (.65, w * .72, w * .62), (.88, w * .36, w * .32), (1, .006, .006)],
			front=tuple(-d * .3 + V(0, 0, -.9))), 8, 13, tentacle, tuple(held) + ('hips',), mirror=True, share='tentacle', fine=1.1)
	k.belt(ropeturns('#857a63', .016), z=hp + .095, high=.070, by=.032, fine=1.4)

	def bare(c):
		skin(c, FLESH_, BRUISE)
		c.flat()
		for a in (-.25, .1): c.line([(c.wide * a, c.tall * .30), (c.wide * (a + .06), c.tall * .5), (c.wide * (a - .03), c.tall * .72)], .006, '#5a6c72', 0, .65,
			(.3, .6))
		c.lay('#7b8a86', span(noise(*metres(c), .05, 3, 3), .58, .80) * .45)
	k.arm(bare, .96, (.55, 1), fine=1.2)
	k.sleeve(gown(5, .9), .235, .070, 1.02, .10, pal=P, inside=sailed('#55645d', 3, tides=0))
	bindings(k, 'arm', (.80, .97), ropeturns('#857a63', .014), 1.00, 3, .009, 'l', share='wrist cord')
	k.fist(lambda c: (skin(c, FLESH_, BRUISE), c.flat(), c.lay('#4a585a', span(c.v, .60, .95) * .55), knuckles(c)), 1.0)
	# (at the shoulders the arms again, curled as horns are)
	x, y, z = k.sh
	for i, (o, up, w) in enumerate(((.10, .19, .046), (.20, .10, .038), (.02, .25, .036))):
		line = [(x - .06, y + .03 * i, z + .02), (x + .03 + o * .4, y - .02 + .03 * i, z + .06 + up * .4), (x + .04 + o, y + .03 * i, z + .05 + up),
		(x + .03 + o * .5, y + .02 + .03 * i, z + .10 + up * 1.25), (x + o * .25, y + .03 * i, z + .10 + up),
			(x + .06 + o * .3, y + .03 * i, z + .08 + up * .8)]
		m.surf(tube(line, [(0, w, w), (.5, w * .85, w * .85), (.85, w * .45, w * .45), (1, .004, .004)], front=(0, -1, 0)), 7, 18, tentacle,
			{'shoulder.l': .6, 'upperarm.l': .4}, mirror=True, share='tentacle', fine=1.1, sharp=9)
	k.collar(gown(0, 0, 0), .098, high=.066, flare=.014, both=True, inside=sailed('#55645d', 0, tides=0), vs=3, low=.030, dip=.095)

	hd, hair = hero(k, .244)
	hair.roots(.036)
	# (wet: few and heavy to a lock)
	hair.strands(9)
	hair.hang((.30, .70, 1.0, -.70, -.30), lambda a: -.62 - .10 * a)
	# (wet, parted in the middle, clinging to her cheeks)
	for side in (1, -1):
		for i, (a, out, low) in enumerate(((.125, .215, -.13), (.170, .270, -.20), (.215, .315, -.17), (.270, .370, -.80), (.340, .440, -.70))):
			hair.lock([(side * .015, .955 - .02 * i, .03), (side * a, .86 - .05 * i, .055), (side * (out - .015), .56, .050), (side * out, .26, .045),
				free(side * (.23 + .02 * i), -.20 + .10 * i, -.04), free(side * (.24 + .02 * i), -.18 + .10 * i, low)], .062, flat=.40, tip=.06, lines=7)
	hair.fall((.55, .72, .90, -.55, -.72, -.90), .80, -.55, .11)
	# (a crown of arms stands over her brow, each curled about nothing; one was cut, and has healed)
	for i, (t, l, o, w) in enumerate(((.16, 1.02, .10, .088), (.52, .92, .30, .082), (.95, .74, .46, .074), (1.45, .54, .52, .064))):
		for s in (1, -1):
			def p(out, up): return k.H(s * math.sin(t) * (.36 + out), -math.cos(t) * (.40 + out * .8) + .04, .82 - .04 * i + up)
			line = [p(-.02, -.08), p(o * .35, l * .34), p(o * .75, l * .68), p(o * 1.35, l * .92), p(o * 1.95 + .04, l * .86), p(o * 1.95, l * .68),
				p(o * 1.55, l * .66)]
			table = [(0, w * hd.h, w * hd.h), (.45, w * .80 * hd.h, w * .80 * hd.h), (.8, w * .48 * hd.h, w * .48 * hd.h), (1, .003, .003)]
			if (i, s) == (1, -1):
				line, table = line[:3], [(0, w * hd.h, w * hd.h), (.8, w * .80 * hd.h, w * .80 * hd.h), (.94, w * .60 * hd.h, w * .60 * hd.h), (1, .004, .004)]
			m.surf(tube(line, table, front=(s * math.sin(t), -math.cos(t), .1)), 7, 15 if len(line) > 3 else 7, tentacle, 'head', share='tentacle', fine=1.1)
	def cord_crown(c):
		roped('#857a63', .02)(c)
		c.front(tuple(hd.at), hd.h, both=True)
		at = np.hypot((c.x) / .8, c.y - .80)
		c.lay('#4d5a55', c.cover(at - .050))
		drowned_light(c, c.cover(at - .034), np.exp(-(at / .10) ** 2) * .5, .9)
	k.cap(cord_crown, [(0, .74), (.15, .75), (.3, .70), (.6, .60), (1, .55)], .10, .88, vs=(.60, .8, 1), fine=1.6, rims='tb')
	for i, (a, w, l) in enumerate(((.18, .10, 1.55), (.36, .085, 1.15))):
		q = [k.H(a, .22, .62), k.H(a + .16, .34, .10), k.H(a + .22, .38, -.50), k.H(a + .12, .34, -.55 - l * .45), k.H(a + .26, .28, -.55 - l * .7)]
		held = r.chain('lock%d.l' % i, 'head', q, stiff=.16, thick=.03)
		r.chain('lock%d.r' % i, 'head', [(-p[0], p[1], p[2]) for p in q], stiff=.16, thick=.03)
		m.surf(tube(q, [(0, w * hd.h, w * hd.h), (.5, w * .85 * hd.h, w * .85 * hd.h), (.85, w * .45 * hd.h, w * .45 * hd.h), (1, .004, .004)], front=(0, 1, 0)), 7,
			12, tentacle, tuple(held) + ('head',), mirror=True, share='tentacle', fine=1.0)
	# (her veil: a net now, with what a net picks up)
	def net(c):
		x, y = metres(c)
		canvas(c, '#949a90', 4, .55, tides=0)
		wander = .4 * (noise(x, y, .10, 3, 2) - .5)
		for i in (0, 1):
			lattice = np.abs(np.mod(c.u * 9 + i * .5 + wander, 1) - .5) + np.abs(np.mod(c.v * 13 + wander, 1) - .5) - .46
			c.lay('#5c6862', np.exp(-(lattice / .06) ** 2) * .45 * span(noise(x, y, .09, 5, 2), .28, .5))
		h_ = c.v + .24 * (noise(x, y, .14, 7, 4) - .5)
		c.lay('#6f8a80', span(h_, .45, .75) * .55)
		c.lay('#3d4a46', span(h_, .68, 1.0) * .8)
		c.flat()
		holed(c, .75, .06)
		barnacled(c, .36, .016, where=span(c.v, .5, 1))
		frayed(c, .07, '#3a4541')
	veil(k, net)
	rings(k, 'names', k.spot(.80, hp + .10, .05), 9, .34, weight=1.2)
	if end: k.strap(sling(bled=.6), 1, .09, .030, share='bandage strap')
	return done(k, [('tolling_bell', 'handslot.r')], clips.caster(r))


@person
def whalebane():
	"""
	Harrow, the last of a crew of forty, captain of the last ships there are. He wears the jaw of what sank them for a yoke. The rope about his hand is the one he
	did not let go of; it was the boat that let go
	"""
	k = Kin('whalebane', 1.14, 1.12, chest=1.08, belly=.012, stoop=.07, ankle=.12, shin=.43, thigh=.43, shoulder=.290, collar=.11, upper=.325, fore=.30,
		hand=.182, foot=.24, head=.272, size=HERO)
	m, r = k.m, k.rig
	hp, ch, nk = k.hp, k.ch, k.nk
	h = k.strings('coat', hp + .05, .26, sides='fblr')
	end = now('laststand')
	COAT, FLESH_ = '#55534a', '#92735f'

	def coat(c):
		oilskin(c, COAT)
		c.front((0, 0, 0), both=True)
		wool = c.cover(within(c.x, c.y, [(-.01, nk + .1), (.095, nk + .05), (.075, ch + .06), (.05, hp), (-.01, hp - .1)]))
		knit(c, '#5c6362', on=wool)
		c.front((0, 0, 0), both=True)
		ribbon(c, [(.098, nk + .05), (.078, ch + .06), (.053, hp)], .016, TARRED, .1, .006)
		for z in np.linspace(hp + .08, ch + .16, 5): c.line([(.085, z), (-.0, z + .012)], .011, '#978a72', .004, 1)
	k.trunk(coat, 1.7)
	k.belt(hides(lambda c: (iron(c, on=c.cover(np.abs(np.abs(c.x) - c.wide * .465) - .024)),
		stitches(c, [(-c.wide * .5, c.tall * .84), (c.wide * .5, c.tall * .84)], '#9a8f7c'))), high=.10, by=.032)
	skirts = oiled(COAT, 3, foot=.06, patches=1, deep=.8)
	torn_ = .42 if end else .20
	k.flap(P, 1.75, 1.15, .22, h['l'], skirts, team=False, hem=False, name='skirt', rip=torn_, across=9)
	k.flap(P, -1.75, 1.15, .22, h['r'], skirts, team=False, hem=False, name='skirt', rip=torn_ + .06, across=9)
	k.flap(P, math.pi, 1.0, .20, h['b'], skirts, team=False, hem=False, name='tailcoat', rip=torn_)
	k.flap(P, 0, .72, .36, h['f'], lambda c: (hide(c, '#6f665a'), drape(c, '#6f665a', 2, deep=.5), c.flat(),
	c.lay('#4a2a24', span(noise(*metres(c), .10, 4, 3) + .35 * c.v, .62, .86) * .75), frayed(c, .05, '#4a3f38')),
		team=False, hem=False, point=.05, rip=.24, across=7)

	k.arm(oiled(COAT, more=lambda c: creases(c, (.16, .30, .44), COAT, .020)), 1.22, (0, .60), fine=1.1)
	def bare(c):
		skin(c, FLESH_, WINDBURN)
		c.flat()
		# (a stroke for each of the forty, and the burn of a line that ran)
		for i in range(14):
			x, y = ((i % 7) - 3) * .017, c.tall * (.20 + .24 * (i // 7))
			c.line([(x, y), (x + .003 * math.sin(i * 2), y + .030)], .0042, '#33434a', 0, .85, (.1, .2))
		c.line([(-c.wide * .5, c.tall * .60), (0, c.tall * .54), (c.wide * .5, c.tall * .62)], .016, '#7c3f38', .006, .7)
	k.arm(bare, 1.16, (.54, 1), fine=1.4, lines=5)
	k.cuff(hides(lambda c: stitches(c, [(0, .01), (0, c.tall - .01)]), '#564b44'), (.74, .94), 1.20, by=.010, flare=.008, fine=1.3)
	# (the rope, round and round his left hand and up to the elbow, its end still hanging)
	bindings(k, 'arm', (.62, .95), ropeturns(CORD, .022, .15), 1.24, 6, .018, 'l', share='rope')
	hand = V(*r['hand.l'])
	way, back_ = (V(*w) for w in r.ways['.l'])
	across = unit(np.cross(way, back_))
	turns = [tuple(hand + way * (.045 + .0065 * i / 4) + back_ * math.cos(i * .785) * .046 + across * math.sin(i * .785) * .062) for i in range(26)]
	m.surf(tube(turns, [(0, .013, .013), (1, .013, .013)], front=tuple(way)), 5, 36, roped(CORD, .013, .15), 'hand.l', fine=.9, share='hand rope')
	k.tail('line', 'hand.l', [tuple(hand + way * .05 - V(0, 0, .04)), tuple(hand + way * .04 - V(0, 0, .20)), tuple(hand + way * .05 + V(.01, .02, -.42))], .030,
		roped(CORD, .013, .15), curl=.0, tip=1.0, across=2)
	k.fist(handy('#93735f'), 1.18)
	k.leg(sailed('#5f5b52', 0, lambda c: creases(c, (.3, .5, .6), '#5f5b52'), foot=0), 1.18, (0, .62), .08)
	k.greave(hides(lambda c: (creases(c, (.4, .6, .78), '#4c4845', .020), c.lay('#8b8576', span(c.v, .10, .02) * .5)), '#4c4845'), (.46, 1), 1.24, by=.018,
		top=.034, foot=.012)
	k.foot(hides(lambda c: c.lay(DARK, span(np.abs(c.u - .5), .33, .36) * .7), '#4c4845'), 1.26)

	# (the jaw: from behind his neck over either shoulder and forward, toothed; the plate of its brow at his back)
	def jawbone(c):
		whalebone(c, '#b0a690', scratched=12)
		c.lay('#6f6552', span(c.v, .14, 0) * .7)
		c.lay('#d0c8b4', np.exp(-((c.u - .5) / .12) ** 2) * .30)
	y = k.yn
	held = lambda p: {'chest': .75, 'shoulder.l': .25}
	jaw = [(.03, y + .215, nk - .06), (.17, y + .22, nk + .040), (.34, y + .12, nk + .090), (.43, y - .06, nk + .075), (.415, y - .24, nk + .060),
		(.33, y - .38, nk + .110)]
	m.surf(tube(jaw, [(0, .060, .075), (.3, .062, .070), (.6, .052, .062), (.85, .036, .046), (1, .006, .008)], front=(0, 0, 1)), 9, 13, jawbone, held,
		mirror=True, share='jawbone', fine=1.4)
	line = curve(jaw, 6)
	def tooth(c):
		whalebone(c, '#bcb29b')
		c.lay('#6b5440', span(c.v, .34, 0) * .8)
	def broken_tooth(c):
		tooth(c)
		c.lay('#453a31', span(c.v, .92, .98) * .8)
	for i, t in enumerate((.40, .52, .64, .75, .85, .93)):
		p, long = line[int(t * (len(line) - 1))], .105 * (1 - .45 * abs(t - .62) * 2)
		for side in (1, -1):
			lost = (i, side) in ((1, -1), (3, 1), (4, -1))
			tall = long * (.40 if lost else 1)
			q = [V(p[0], p[1], p[2] + .03), V(p[0] + .012, p[1] - .015, p[2] + .035 + tall * .6), V(p[0] - .015, p[1] - .030, p[2] + .03 + tall * 1.15)]
			m.surf(lock([tuple(v * V(side, 1, 1)) for v in q], .024, .85, (1, 0, 0), .55 if lost else .05), 6, 4, broken_tooth if lost else tooth,
			{1: ('chest', 'shoulder.l'), -1: ('chest', 'shoulder.r')}[side],
				share='broken tooth' if lost else 'tooth', fine=1.0)
	def brow(c):
		jawbone(c)
		c.flat()
		for s in (-1, 1): c.lay('#2c2320', c.cover(np.hypot((c.x - s * c.wide * .22) / 1.25, c.y - c.tall * .33) - .036 - .008 * (noise(c.x, c.y, .02, 3, 2) - .5)))
		d, _ = far(c.x, c.y, curve([(-.02, 0), (.012, c.tall * .3), (-.010, c.tall * .6), (.02, c.tall * .9)], 6))
		c.lay('#33291f', c.cover(d - .0035) * .9)
		c.high = c.high - .003 * c.cover(d - .0035)
	m.surf(plate([(0, y + .185, nk + .12), (0, y + .235, nk - .06), (0, y + .225, ch + .02), (0, y + .20, ch - .14)],
	[(0, 1, .2), (0, 1, 0), (0, 1, 0), (0, 1, -.1)], (.20, .34, .26, .08), (.03, .05, .04, .02)), 9, 7, brow, 'chest',
		fine=1.3, rim=.02, rims='lrtb', off=(0, 0, None), both=True)
	barnacles(k, [((.37, y - .02, nk + .145), (.3, 0, 1), 6), ((-.27, y + .17, nk + .150), (-.2, .5, 1), 5)], 'chest', .021)
	mantle(k, lambda c: fur(c, '#5c5a55', '#8f8d85', size=.040), lambda c: fur(c, '#5c5a55', '#8f8d85', size=.040), nk + .040, .10, .060, .03, .085, .030,
		('chest', 'neck'), rows=2)

	hd, hair = hero(k, .272)
	hair.roots(.040)
	hair.strands(12)
	hair.hang((.36, .80, -.80, -.36), -.38, links=2)
	hair.fall((.24, .29, .34, .41, -.24, -.29, -.34, -.41), .70, lambda a: .22 - .9 * (a - .24), .060, jitter=1.8, out=.05)
	hair.fall((.50, .62, .76, .90, -.50, -.62, -.76), .72, -.30, .085, jitter=1.7, out=.06)
	# (a sailor's beard: no moustache to freeze, all of it under the jaw)
	beard = r.chain('beard', 'jaw', [k.H(0, -.34, .04), k.H(0, -.40, -.16), k.H(0, -.40, -.40)], stiff=.34, thick=0.0)
	hair.chains.append(Chain(beard, [(0, -.34, .04), (0, -.40, -.16), (0, -.40, -.40)], 'jaw'))
	hair.beard(.40, tuple(beard) + ('jaw',), wide=.36, point=.72, thick=.056, jaw=.46, start=.30, low=-.035, curl=.034, seed=8, lip=False)
	# (his sou'wester: its brim long at the nape, stiff as a board, cracked)
	def brimmed(c):
		oilskin(c, '#4f4a45')
		c.lay(TARRED, np.exp(-((c.v - .52) / .04) ** 4) * .9)
		for i in range(5):
			c.line([(c.wide * (i / 5 - .42), c.tall * .97), (c.wide * (i / 5 - .40), c.tall * .86), (c.wide * (i / 5 - .425), c.tall * .76)], .006, DARK, .002, .7,
				(0, .5))
		stitches(c, [(-c.wide * .5, c.tall * .93), (c.wide * .5, c.tall * .93)], '#8f846f')
		frayed(c, .02, '#8b8576')
	rows_ = [(0, .001, 1.315), (.08, .14, 1.31), (.17, .27, 1.27), (.25, .36, 1.19), (.33, .41, 1.10), (.42, .45, .99), (.50, .48, .88), (.56, .51, .835),
		(.66, .64, .81), (.80, .80, .775), (1, 1.0, .68)]
	hat(k, rows_, brimmed, wave=-.04, fine=1.6, us=12)
	for s, a in ((1, -.10), (-1, .10)):
		k.lock([(.36 + a * .2, .02, .99), (.47, .06, 1.20), (.53, .20, 1.42)], .055, tooth, share='hat tooth', flat=.8, sides=6, lines=4)
	# (what was left of the flag of the last ship, tied round it, its end down over the brim)
	hd = k.hd
	def wound(u, v):
		a, v = np.asarray(u, 'f8') * math.tau, np.asarray(v, 'f8')
		z = .835 + .19 * v * (1 - .22 * np.sin(a * 2 + .6))
		R = np.interp(z, (.80, .835, .88, .99, 1.10), (.64, .525, .485, .455, .41)) + .035 * np.sin(np.clip(v, 0, 1) * math.pi) ** .5 + .010 * np.sin(v * 9 + a * 3)
		return np.stack([hd.at.x + np.sin(a) * R * hd.h * .96, hd.at.y - np.cos(a) * R * hd.h + .04 * hd.h, hd.at.z + z * hd.h], -1)
	m.surf(wound, 20, 4, owners(0, foot=0, patches=1), 'head', team=True, fine=1.4, off=(hd.at.x, hd.at.y, None), share='hat rag')
	k.tail('hat rag', 'head', [k.H(.40, .30, .92), k.H(.62, .46, .86), k.H(.76, .56, .60), k.H(.80, .60, .22)], .15, owners(2, foot=.08), team=True,
		front=(1, .6, 0), rip=.34, across=4)

	flag = owners(6, 1.0, patches=2, gather=0.0, foot=.08, mark=lambda c: sign(c, 0, c.tall * .52, .17, .9))
	cloak(k, .30, (.23, .46), (.27, .38), flag, top=nk - .10, rip=.46 if end else .30, down=11, hug=.05, inside=sailed('#6c675c', 3))
	k.coil(1.12, .105, .020, '#6f6150')
	rings(k, 'names', k.spot(-.80, hp + .04, .09), 8, .30, weight=1.4)
	hung(k, 'teeth', .72, [('tooth', '#a39984'), ('tooth', '#8f8674'), ('tooth', '#a39984')], .28, hp + .04, .09)
	if end: k.strap(sling(bled=.6), 1, .11, .070, share='bandage strap')
	return done(k, [('whale_lance', 'handslot.r')], clips.spearman(r))


@person
def krakenarm():
	"""One arm of eight. The rest of him is still down there"""
	k = Thing('krakenarm', 2.6)
	k.lift = .35
	m, r = k.m, k.rig
	zs = (0, .34, .72, 1.10, 1.48, 1.86, 2.22, 2.60)
	ys = (0, .02, .07, .10, .07, .0, -.08, -.10)
	r.put('hips', 'root', (0, 0, 0), (0, .02, .34))
	names = ['hips']
	for i in range(1, 7):
		r.put('coil%d' % i, names[-1], (0, ys[i], zs[i]), (0, ys[i + 1], zs[i + 1]))
		names.append('coil%d' % i)
	def arm(c):
		tentacle(c, many=17)
		x, y = metres(c)
		barnacled(c, .42, .034, where=span(c.v, .5, .1) * span(np.abs(c.u - .5), .26, .40))
		s = np.random.RandomState(4)
		for _ in range(6):
			p = np.array([s.choice((-1, 1)) * s.uniform(.28, .44) * c.wide, s.uniform(.15, .8) * c.tall])
			c.line([p, p + (.03, .05), p + (.02, .13)], .010, '#a59a92', -.002, .7, (.3, .5))
	line = [(0, 0, -.30), *((0, y, z) for y, z in zip(ys, zs)), (0, -.04, 2.80)]
	k.tube(line, [(0, .36, .36), (.10, .33, .33), (.30, .25, .23), (.55, .185, .165), (.78, .115, .105), (.93, .052, .048), (1, .006, .006)], arm, tuple(names),
		12, 26, front=(0, -1, 0), fine=1.4)
	# (the ground it came through; the chain it broke, and what is left of a pennon)
	def slime(c):
		x, y = metres(c)
		c.lay('#46504c', 1)
		c.lay('#6d7a72', span(noise(x, y, .08, c.seed, 4), .48, .74) * .7)
		c.lay('#a9b5ab', span(noise(x, y, .05, c.seed + 3, 3), .62, .78) * .5)
		c.lay('#c3cdc3', span(c.v, .16, .02) * .55)
	k.tube([(0, 0, .16), (0, 0, .05), (0, 0, -.06)], [(0, .30, .30), (.35, .46, .46), (.7, .62, .62), (1, .70, .70)], slime, 'hips', 18, 4, front=(0, -1, 0),
		fine=.9, extra=lambda t, v: -.14 * ragged(t / math.tau * 3, 5) * v)
	k.tube([(0, .055, .66), (0, .075, .80)], [(0, .245, .235), (.5, .262, .250), (1, .238, .226)], ropeturns(CORD, .036, .5), 'coil1', 14, 3, front=(0, -1, 0),
		fine=1.3)
	for name, x in (('l', 1), ('r', -1)):
		k.tail('pennon.' + name, 'coil1', [(x * .24, .06, .72), (x * .34, .08, .62), (x * .36, .10, .40), (x * .35, .12, .14)], .20, owners(2), team=True,
			front=(x, 0, 0), stiff=.08, rip=.44, across=6)
	spots = []
	for z, a, many in ((.30, .7, 6), (.52, -.8, 5), (1.0, .5, 4), (1.3, -.6, 3)):
		y, w = np.interp(z, zs, ys), np.interp(z, (0, 1.4), (.31, .20))
		d = V(math.sin(a), math.cos(a), .35)
		barnacles(k, [(V(0, y, z) + d * V(w, w, 0) * .97, d, many)], names[min(int(np.searchsorted(zs, z)) - 1, 6)], .044, seed=many)
	weed(k, 'weed', 'coil2', (.10, .24, 1.10), .50, (.02, .04, 0), .11, 4, 4)

	a = Puppet(r)
	n = names[1:]
	def s(t, long, o=0.0): return math.sin(math.tau * (t / long + o))
	def sway(long, deep=1.0, lean=0.0):
		def at(t):
			pose = {'hip': (0, 0, .015 * s(t, long)), 'hips': (lean, 0, 2 * s(t, long))}
			for i, j in enumerate(n):
				pose[j] = (lean * .3 + deep * (3 + 2.2 * i) * s(t, long, -.11 * i) + (0, 0, 2, 6, 10, 16)[i], 0, deep * (2.5 + 1.6 * i) * s(t, long, .25 - .13 * i))
			return pose
		return at
	rest = sway(3.2)(0)
	def bow(*p): return {**rest, 'hips': (p[0], 0, 0), **{j: (q, 0, 0) for j, q in zip(n, p[1:])}}
	idle = Clip('Idle_A', 3.2, sway(3.2), True)
	go = Clip('Running_A', 1.0, sway(1.0, 1.0, 14), True, speed=2.0, wind=1)
	walk = Clip('Walking_A', 1.8, sway(1.8, .9, 8), True, speed=1.0, wind=.5)
	slam = Clip('Melee_2H_Attack_Chop', 1.15, keys(
		(0, rest),
		(.30, bow(-12, -14, -14, -16, -14, 10, 30)),
		(.42, bow(-15, -17, -17, -19, -22, -6, 20)),
		(.54, bow(34, 26, 22, 16, 6, -12, -18)),
		(.62, bow(36, 27, 23, 17, 4, -16, -24)),
		(.78, bow(34, 26, 22, 16, 6, -8, -10)),
		(1.15, rest),
	), hit=.54)
	curl = Clip('Melee_2H_Attack_Slice', 1.2, keys(
		(0, rest),
		(.30, {**bow(-4, -4, 0, 10, 20, 26, 30), 'hips': (-4, 44, 0), 'coil3': (0, 0, -30), 'coil4': (10, 0, -26)}),
		(.50, {**bow(16, 14, 14, 14, 10, 4, 0), 'hips': (18, -40, 0), 'coil3': (12, 0, 30), 'coil4': (10, 0, 30)}),
		(.70, {**bow(14, 14, 14, 18, 24, 30, 34), 'hips': (16, -52, 0), 'coil3': (12, 0, 26)}),
		(1.2, rest),
	), hit=.48)
	hurt = Clip('Hit_A', .45, keys((0, rest), (.09, bow(-6, -10, -14, -18, 10, 30, 40)), (.26, bow(4, 4, 6, 10, 20, 20, 20)), (.45, rest)))
	sunk = {**bow(70, 14, 4, 2, 4, -4, 10), 'coil3': (2, 0, 16), 'coil4': (4, 0, 22), 'coil5': (0, 0, 26), 'hip': (0, 0, .10)}
	die = Clip('Death_A', 1.9, keys(
		(0, rest),
		(.20, bow(-14, -18, -20, -20, -10, 20, 40)),
		(.62, {**bow(10, 4, 10, 24, 40, 50, 40), 'coil2': (10, 0, 20)}),
		(1.02, {**sunk, 'coil4': (20, 0, 20)}),
		(1.14, {**sunk, 'hips': (64, 0, 0), 'coil1': (10, 0, 0)}),
		(1.32, sunk),
		(1.9, sunk),
	))
	rise = Clip('Raise', .9, keys(
		(0, {**bow(0, 10, 30, 60, 70, 60, 50), 'hip': (0, 0, -2.2)}),
		(.40, {**bow(0, 2, 6, 14, 30, 40, 40), 'hip': (0, 0, .10)}),
		(.60, {**bow(-6, -8, -8, -6, 6, 20, 30), 'hip': (0, 0, 0)}),
		(.9, rest),
	))
	return done(k, [], (a, [idle, go, walk, hurt, slam, curl, die, rise]), tide=.20)


# (registered here, for `build.py` to make them with each; the Coldforge have some of the same name, and theirs are made as before)
import coldforge
import states


def beside(state):
	"""A state of that name for these too, whoever else has one"""
	theirs, ours = states.STATES.get(state), again(state)
	return lambda m: ours(m) if m.name in people else theirs(m) if theirs else None


for state in OTHERS: states.STATES[state] = beside(state)
