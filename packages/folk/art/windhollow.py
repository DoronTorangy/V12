"""
Windhollow: riders and herders of a high, windy steppe that has been taken from them piece by piece for four hundred years. Dark hide, undyed wool, bone,
iron they took from others; storm yellow for war and for their dead, whose names they carry tied to all they own (`written.py`). The first tier wears
what it owned; the second pieces of armour that do not match; the third and the heroes what was broken and mended. What they are made of is in `steppe.py`,
those who ride in `riders.py`
"""
import math
import numpy as np
from dress import *
from beast import *
from frame import *
from heads import HERO, hero
from heads.hair import Chain
from heads.worn import antlers, bound, circlet
import steppe
from steppe import (BONE, CORD, HIDEDARK, HIDELIGHT, PAINT, SOOT, TEAMDARK, WOOLDARK, arm_names, bars, bindings, brow_marks, cheek_marks, frayed, half_mask, hip_names, iron_scales,
	name_mantle, names_on_skin, of_bone, of_fur, of_hide, of_horn, of_rags, of_wool, own_band, own_cloth, own_rag, plumes, rib, ridden)
import trinkets
import clips
import written

FELT, SAFFRON, RUST, TURQ, BRONZE, BRONZEDARK, HIDE, FUR, INKW, IVORY = '#a08c70', '#c08c2c', '#6a4a37', '#bba881', '#857a68', '#41383a', '#6a4a37', '#6f553f', '#54463f', '#cbbb9a'
FURTIP = '#b99f7a'
people = {}
def person(fn): people[fn.__name__] = fn; return fn


def scales(c, on=None, size=.034):
	iron_scales(c, size * 1.15, on)


def seam(c, x, w):
	"""The edge of whatever they sew: turned over, stitched with cord by many hands"""
	hide(c, HIDEDARK)
	stitch = np.abs(np.mod(x / .030 + .25 * np.sin(x * 40), 1) - .5) * 2
	c.lay(CORD, span(stitch, .62, .40) * span(np.abs(w - .1), .52, .36) * .85)
	c.high = c.high + .002 * span(np.abs(w), 1, .3)
hide = steppe.hide
P = Pal(scales, BRONZE, BRONZEDARK, FELT, INKW, HIDE, TURQ, seam, .012, .95)


def diamonds(c, x, w, *colours):
	"""The border that was woven in four bright colours once: what is left of it is the thread"""
	leather(c, HIDE)
	at = np.abs(np.mod(x / .040, 1) - .5) * 2
	c.lay(CORD, span(np.abs(at - np.abs(w)), .20, .08) * .60 * span(noise(*metres(c), .03, c.seed + 5, 2), .70, .45))


def ramhorn(c, x, y, r, colour=RUST, wide=.010, much=1.0):
	"""The sign of the herds: a pair of curling horns, drawn once in bright colours. It is still there, nearly gone"""
	worn = span(noise(*metres(c), .045, c.seed + 17, 3), .66, .46)
	was, high = c.colour.copy(), c.high.copy()
	for s in (-1, 1):
		c.line([(x, y + r * .9 * c.down * -1)] + [(x + s * (r * .62 + math.cos(a) * r * .58 * (1 - a / 9)), y + c.down * -1 * (r * .25 + math.sin(a) * r * .62 * (1 - a / 9))) for a in np.linspace(math.pi * .9, -math.pi, 12)], wide, colour, 0, much, (.05, .2), 3)
	keep = (worn * .75)[..., None]
	c.colour = (was + (c.colour - was) * keep).astype('f4')
	c.high = high


def felt(colour=FELT, folds=2, sew=None, more=None):
	def also(c):
		for draw in (sew, more):
			if draw:
				draw(c)
				c.flat()
	return of_wool(colour, folds, foot=False, more=also)


def pelt(colour=FUR, tip=None, size=.034):
	return of_fur(colour, tip or FURTIP, size)


hornpaint = of_horn


def ram(k, base, r, w, out=.45, turns=1.15, fine=1.4, drop=0.0):
	"""A ram's horns, curled about the ears (heads)"""
	x, y, z = base
	pts = [(x - .10, y, z)] + [(x + out * t ** .8, y + r - math.cos(t * turns * math.tau) * r * (1 - t * .45), z - drop * t + math.sin(t * turns * math.tau) * r * (1 - t * .45)) for t in np.linspace(.02, 1, 13)]
	h = k.hd.h
	k.m.surf(tube([k.H(*p) for p in pts], [(0, w * h, w * h), (.3, w * .95 * h, w * .95 * h), (.7, w * .62 * h, w * .62 * h), (1, .02 * h, .02 * h)], front=(1, 0, .2)), 7, 16, of_horn, 'head', mirror=True, share='ram horn', fine=fine)


SKY, SKYDARK, ILKADARK, DAWN = '#5e5046', '#40352f', '#40352f', '#c08c2c'
TAN, RED, DK = '#a9704e', '#a84a34', '#5a2a24'
def bare(c, tone=TAN): steppe.bare(tone)(c)


def hand(c, tone=TAN, blood=.25):
	skin(c, tone, RED)
	knuckles(c)
	steppe.lived(c, .85, blood)


def boots(k, size=1.12, high=.50, up=.6):
	"""Boots of hide, bound to the knee"""
	def shaft(c):
		of_hide(HIDE)(c)
		for i in range(5):
			at = c.tall * (.24 + i * .15)
			for lean in (-1, 1):
				ribbon(c, [(-c.wide * .5, at + lean * .020), (c.wide * .5, at - lean * .020)], .011 + .003 * (i % 2), CORD, .15, high=.004)
		border(c, 't', .026, HIDELIGHT, .8)
	k.greave(shaft, (high, 1), size=1.12, by=.016, top=.022, foot=.012)

	def sole(c):
		of_hide(HIDE)(c)
		c.lay('#33251f', span(np.abs(c.u - .5), .34, .38))
	k.foot(sole, 1.05, point=up, fine=.6)


def named_neck(c, nk, ch):
	"""What an open neck shows of the galesinger: collarbones, the hollow between them, dirt, and names, since there was no more cloth to write them on"""
	neck = span(within(c.x, c.y, [(-.02, nk + .02), (.085, nk + .02), (.052, ch + .145), (-.02, ch + .07)]), .0, -.006)
	c.lay('#8a5644', neck * span(noise(*metres(c), .050, 7, 3), .45, .75) * .55)
	c.lay('#7a4a3c', neck * np.exp(-((c.x / .010) ** 2)) * .5)
	c.lay('#7a4a3c', neck * np.exp(-(((c.y - ch - .19 - c.x * .25) / .010) ** 2)) * .55)
	steppe.names_on_skin(c, neck * span(c.y, ch + .185, ch + .17), .015)


@person
def flockhand():
	"""Who works: a stout woman whose sheep are half of them dead; a coat of undyed wool patched with what was left of her husband's, a fleece on her back, his name on her arm"""
	k = Kin('flockhand', 1.12, 1.18, True, waist=1.32, hips=1.10, belly=.025, shoulder=.215)
	hp, ch, nk = k.hp, k.ch, k.nk
	tone = '#c08c66'

	def coat(c):
		of_wool(patches=1, folds=3, foot=False)(c)
		c.front((0, 0, 0), both=True)
		c.shape([(-.01, nk + .10), (.075, nk + .06), (.050, nk - .06), (0, nk - .13), (-.01, nk - .13)], tone)
		c.line([(.080, nk + .03), (.056, nk - .06), (0, nk - .140)], .018, HIDEDARK, .004, .9, (0, 0))
		c.line([(0, nk - .13), (.006, hp)], .009, HIDEDARK, .004, .8, (0, 0))
		for at in (nk - .19, nk - .28, nk - .37):
			c.line([(-.01, at), (.040, at + .006)], .012, BONE, .003, .95, (.2, .2))
		c.flat()
	k.trunk(coat, 1.4)
	k.robe(P, hp + .06, .46, (.262, .245), of_wool(patches=2, folds=4), folds=4, fold_=.016, name='coat', open_=.07, foot=.88, down=5, across=8, fine=1.3, hem=False, rip=.06)
	k.over(hp + .115, hp + .005, .024, of_hide(HIDEDARK), 7, 2, 1.3, bones=('hips',))
	k.arm(steppe.bare(tone, bands=((.40, .014),)), .98, bulge=.88)
	k.arm(of_wool(folds=0), 1.18, (0, .50), lines=5)
	k.fist(lambda c: hand(c, tone, .05), 1.08)
	bindings(k, 'arm', (.60, .93), of_rags('#8b7e6a'), 1.12, turns=3)
	k.leg(of_wool('#5f534c', 0, foot=False), 1.08, (0, .62), .12)
	boots(k, 1.10)
	hd = k.head(dict(skin=tone, red='#c0503c', dark=DK, brow='#3c241c', iris='#4a3020', lip='#a4564a', frown=.05, thick=.85, mouth=.5, freckles=.9, look='merry', eye=1.02, tilt=.06, full=(.9, 1.05), hollow=.35, arch=.008, bags=.5, age=.3), .256, wide=1.09, jaw=1.20, jowl=1.12, chin=.7, cheek=1.7, nose=.75, nosew=1.12, snub=.020, tip=.012, gap=1.08, mouthw=1.12, eyes=-.010)
	hair = lambda c: strands(c, '#4a2e24', '#96684a', 14)
	k.cap(hair, [(0, .80), (.12, .72), (.2, .55), (.30, .35), (.5, .10), (1, .0)], .060, fine=1.1)
	for s, n in ((1, 'l'), (-1, 'r')):
		k.rig.chain('braid.' + n, 'head', [k.H(.30 * s, -.02, .30), k.H(.42 * s, -.16, -.05), k.H(.42 * s, -.30, -.45), k.H(.36 * s, -.34, -.90)], stiff=.22, thick=.02)

	def braid(c):
		strands(c, '#4a2e24', '#96684a', 8)
		q = np.mod(c.v * 7 + np.abs(c.u - .5) * 2, 1)
		c.lay('#1e0f10', np.exp(-(np.minimum(q, 1 - q) / .10) ** 2) * .8)
		c.high = c.high + .006 * np.sin(q * math.pi) ** .6
		c.lay(PAINT, np.exp(-((c.v - .86) / .035) ** 4) * .9)
		c.flat()
	k.lock([(.27, .0, .42), (.37, -.08, .18), (.42, -.18, -.06), (.42, -.30, -.45), (.36, -.34, -.80), (.33, -.33, -1.0)], .105, braid, ('braid.l.1', 'braid.l.2', 'braid.l.3', 'head'), share='braid', flat=.8, lines=9, fine=1.2, tip=.3)
	# (a kerchief of the owner's colour under a cap of hide, its fleece gone thin)
	k.cap(own_rag, [(0, .74), (.3, .70), (1, .50)], .105, .96, vs=(.55, .75, .9, 1), fine=1.2, team=True)
	k.cap(of_hide(HIDE, seams=(((-.5, .5), (0, .46), (.5, .5)),)), [(0, .86), (.3, .82), (1, .68)], .13, 1.08, vs=(0, .15, .35, .6, .85, 1))
	k.cap(of_fur('#8f7f69', '#d2c4a8', .030), [(0, .78), (.3, .74), (1, .58)], .19, .90, vs=(.62, .75, .88, 1), fine=1.2, rims='tb')
	fleece(k)
	k.satchel(1.15, .21, .19, .11, HIDE, HIDEDARK, CORD)
	k.gourd(-1.2, .066, '#8f7648', HIDEDARK)
	k.charms('bells', k.spot(-.72, k.hp + .06, .05), [('bead', BONE), ('bell', '#857a68'), ('tooth', BONE)], .26, weight=1.4)
	arm_names(k, '.l', (.24, .17), low=.20, r=.068)
	arm_names(k, '.r', (.20, .26), team=1, low=.20, r=.068)
	ridden(k)
	return k.done([('stone_pick', 'handslot.r')], clips.worker(k.rig))


def fleece(k):
	"""A fleece, whole, roped to her back: wider than she is, grey, and she will not sell it"""
	w, f, b, y = k.round_(k.ch + .16)
	o = V(0, y + b + .20, k.ch + .16)

	def bale(u, v):
		a, b = np.asarray(u, 'f8') * math.tau, np.asarray(v, 'f8') * math.pi
		q = 1 + .07 * np.sin(a * 5 + b * 3) * np.sin(b * 6) - .13 * np.exp(-(np.cos(b) / .10) ** 2)
		return np.stack([o[0] + np.sin(a) * np.sin(b) * .32 * q, o[1] - np.cos(a) * np.sin(b) * .205 * q, o[2] + np.cos(b) * .29 * q], -1)

	def wool(c):
		of_fur('#8d816d', '#cfc4ac', .050)(c)
		x, y = metres(c)
		c.lay('#6a5a48', span(noise(x, y, .10, c.seed + 5, 3), .55, .82) * .5)
		rope = np.exp(-((c.v - .5) / .030) ** 6)
		for at in (0, .25, .5, .75, 1):
			rope = np.maximum(rope, np.exp(-((np.abs(c.u - at)) * c.wide / .016) ** 4) * span(np.sin(c.v * math.pi), .1, .2))
		c.lay('#5a4434', rope)
		c.high = c.high + .006 * rope
	k.m.surf(bale, 16, 12, wool, 'chest', fine=1.0, off=tuple(o))

	# (what holds it is a cloth of the owner's, twisted where it is tied)
	def tied(u, v):
		along = .5 + (np.asarray(v, 'f8') - .5) * (.13 + .03 * np.sin(np.asarray(u, 'f8') * math.tau * 3))
		return o + (bale(u, along) - o) * 1.035
	k.m.surf(tied, 16, 3, own_rag, 'chest', team=True, fine=1.0, off=tuple(o), share='own binding', rim=.012, rims='tb')


@person
def gustcleaver():
	"""Who holds the line: a coat of scales off four dead men of three peoples, a pelt, a ram's horns on his cap; he has painted himself for war so often that it does not wash off"""
	k = Kin('gustcleaver', 1.10, 1.10, belly=.012, chest=1.04, shoulder=.262)
	hp, ch, nk = k.hp, k.ch, k.nk
	h = k.strings('coat', hp + .05, .42, sides='fblr')
	tone = '#946650'

	def coat(c):
		iron_scales(c)
		c.front((0, 0, 0), both=True)
		# (the middle of it is hide: ribs, and the paint over all of it)
		c.shape([(-.01, nk + .10), (.062, nk + .10), (.052, ch), (.060, hp), (-.01, hp)], HIDE)
		c.line([(.060, nk + .08), (.052, ch), (.060, hp)], .009, HIDEDARK, .004, .8, (0, 0))
		for i in range(4):
			at = ch + .13 - i * .062
			rib(c, [(-.008, at + .006), (.030, at + .004), (.052, at - .008)], .018)
		c.flat()
	k.trunk(coat, 1.8)
	k.belt(of_hide(HIDEDARK, more=lambda c: studs(c, [(c.wide * (a - .5), c.tall / 2) for a in (.18, .35, .55, .75)], .013, BONE)), high=.085, by=.026)

	def lame(c):
		iron_scales(c)
		border(c, 'lrb', .014, HIDE, 0)
		stitches(c, [(-c.wide * .5 + .007, 0), (-c.wide * .5 + .007, c.tall)], CORD)
		stitches(c, [(c.wide * .5 - .007, 0), (c.wide * .5 - .007, c.tall)], CORD)
	k.hip(lame, .62, .34, .200, lambda s: 1 - .09 * np.abs(np.sin(s * 4 + 1)), share='skirt', narrow=.8)
	k.hip(lame, 1.75, .30, .185, lambda s: 1 - .10 * np.abs(np.sin(s * 5)), share='skirt', narrow=.8)
	k.flap(P, math.pi, 1.0, .40, h['b'], of_hide(HIDE, more=lambda c: frayed(c, .05, HIDEDARK)), team=False, hem=False, rip=.16, name='back')
	k.arm(steppe.bare(tone, bands=((.30, .018), (.375, .010)), blood=.25), 1.02, bulge=.88)
	k.cuff(of_hide(HIDE, more=lambda c: [rib(c, [(c.wide * a, c.tall * .12), (c.wide * a, c.tall * .88)], .020) for a in (-.24, 0, .24)]), (.55, .98), 1.04, flare=.020)
	k.fist(lambda c: hand(c, tone, .55), 1.08)

	def plate_(c):
		iron_scales(c, .044)
		border(c, 'lrb', .016, HIDEDARK, 0)
	k.shoulder(plate_, 1.10, low=lambda s: 1.05 - .10 * np.abs(np.sin(s * 5)), wide=(.20, .27, .28, .27), long=1.5, one='l')
	k.shoulder(of_fur(size=.042), 1.08, low=lambda s: 1.05 - .14 * np.abs(np.sin(s * 7)), wide=(.20, .27, .28, .27), long=1.4, one='r')
	k.over(lambda u: nk + .05, lambda u: nk - .10 - .025 * np.abs(np.cos(u * 9 * math.pi)) - .04 * np.exp(-(u / .2) ** 2), lambda u, v: .035 + .060 * np.sin(np.clip(v * 1.1, 0, 1) * math.pi) ** .8, of_fur(), 10, 4, 1.5, .016, bones=('chest', 'neck'))
	k.leg(of_hide('#5b4a42'), 1.12, (0, .64), .16)
	boots(k, 1.18)
	hd = k.head(dict(skin=tone, red=RED, dark=DK, brow='#1f1514', iris='#5a3a20', lip='#8c4038', stubble=.7, stubbled='#2a1c1c', frown=1.3, thick=2.3, inner=-.030, age=.45, shadow=.35, look='narrow', eye=.98, bags=.8, tail=.012, scar=[(.27, .62), (.24, .50), (.26, .36)], under=half_mask), .264, jaw=1.26, cheek=1.2, nose=1.25, nosew=1.5, hook=.016, brow=1.8, neck=1.25, box=2.7, chin=1.3, wide=1.05, gap=.96, jowl=1.05)
	hair = lambda c: strands(c, '#2c2020', '#7c5a4a', 12)
	k.cap(hair, [(0, .78), (.15, .70), (.22, .50), (.32, .44), (.5, .1), (1, .0)], .06, fine=1)
	k.ears(tone, high=.46)
	k.lock([(.012, -.385, .262), (.10, -.405, .240), (.19, -.36, .16), (.21, -.34, -.02), (.20, -.36, -.22)], .055, lambda c: (hair(c), c.flat(), c.lay(PAINT, np.exp(-((c.v - .74) / .06) ** 4) * .9)), share='tache', flat=.7, lines=7, fine=1.1)
	k.cap(of_hide(HIDE, seams=(((-.2, 0), (-.2, 1)), ((.2, 0), (.2, 1)))), [(0, .76), (.18, .74), (.25, .52), (.33, .30), (.42, .28), (.6, .28), (1, .20)], .10, 1.04)
	k.cap(of_fur(FUR, FURTIP, .032), [(0, .70), (.17, .68), (.3, .62), (1, .50)], .17, .84, vs=(.62, .78, .90, 1), fine=1.2, rims='tb')
	ram(k, (.34, -.02, .80), .26, .115, .30)
	k.roll(steppe.TEAM, HIDEDARK, k.nk - .03, .56, .095, .06, more=lambda c: (own_cloth(c), c.flat()), team=True)
	k.gourd(1.3, .070, HIDE, CORD)
	k.charms('teeth', k.spot(.72, k.hp + .06, .10), [('bead', BONE), ('tooth', BONE), ('tooth', BONE)], .28)
	k.braid('plait', [(.30, .12, .30), (.42, .06, -.10), (.44, -.12, -.62), (.40, -.22, -1.10)], .11, '#2c2020', '#7c5a4a', CORD, mirror=True)
	hip_names(k)
	own_band(k)
	arm_names(k, '.r', (.28, .21), team=0, low=.19, r=.070)
	plumes(k, k.H(.02, .42, .92), ((-.20, .7, .75), (.0, .8, .70), (.22, .7, .72)), .30, .060, 'head', team=(1,))
	ridden(k)
	return k.done([('horn_cleaver', 'handslot.r'), ('hide_targe', 'handslot.l')], clips.swordsman(k.rig))


@person
def kitelancer():
	"""Who throws: light on her feet, barely of age, in her mother's coat cut short; the kite on her back is sewn of the names of those she was not in time for"""
	k = Kin('kitelancer', woman=True, waist=.98, shin=.41, thigh=.41)
	hp, ch, nk = k.hp, k.ch, k.nk
	tone = '#9e6d52'

	def coat(c):
		of_hide(HIDELIGHT)(c)
		c.front((0, 0, 0), both=True)
		c.shape([(0, nk + .03), (.080, nk + .03), (.050, nk - .07), (0, nk - .13)], tone)
		c.line([(.085, nk + .04), (.054, nk - .07), (-.02, nk - .17), (-.05, hp)], .016, HIDEDARK, .004, .9, (0, 0))
		for i in range(4):
			c.line([(-.01 - i * .012, nk - .20 - i * .055), (.045 - i * .012, nk - .185 - i * .055)], .007, CORD, .002, .9, (0, 0))
		# (let in where she grew out of it, and mended)
		for patch, colour in (([(.075, ch + .10), (.150, ch + .07), (.140, ch - .03), (.070, ch - .01)], '#5d463a'), ([(.055, hp + .16), (.120, hp + .17), (.115, hp + .07), (.050, hp + .08)], '#7c6a54')):
			c.shape(patch, colour)
			c.line([*patch, patch[0]], .006, HIDEDARK, .002, .8, smooth=0)
			stitches(c, [*patch, patch[0]], CORD)
		c.flat()
	k.trunk(coat, 1.5)
	k.belt(of_hide(HIDEDARK, more=lambda c: studs(c, [(c.wide * (a - .5), c.tall / 2) for a in (.2, .4, .6, .8)], .010, BONE)), high=.06, by=.018)
	k.robe(P, hp + .05, .56, (.225, .205), of_hide(HIDELIGHT, more=lambda c: (drape(c, HIDELIGHT, 3), frayed(c, .04, HIDEDARK))), folds=4, fold_=.016, name='coat', open_=.12, down=5, across=8, fine=1.3, hem=False, rip=.12)
	k.arm(steppe.bare(tone), .84, bulge=.85)
	# (a sleeve of hide and one of wool: two coats went into it)
	k.arm(of_hide(HIDELIGHT, seams=(((.2, 0), (.2, 1)),), more=lambda c: frayed(c, .03, HIDEDARK)), .98, (0, .56), lines=6, bulge=.9)
	bindings(k, 'arm', (.52, .97), of_rags('#80735f'), .92, turns=6)
	k.fist(of_rags('#80735f'), .98)
	k.leg(of_wool('#6d6055', 0, foot=False), 1.02, (0, .62), .10)
	boots(k, 1.04, .52, .7)

	def rolls(c):
		written.named(words=False)(c)
		c.flat()
		for q, lean in ((.26, .10), (.55, -.07), (.80, .08)):
			at = c.v - q - lean * np.cos(c.u * math.pi)
			c.lay(written.STORMDARK, np.exp(-(at / .045) ** 2) * .85)
			c.high = c.high - .008 * np.exp(-(at / .05) ** 2)
		c.lay('#8b7852', span(noise(*metres(c), .11, c.seed + 4, 4, .6), .34, .70) * .62)
	k.over(lambda u: nk + .050 + .010 * np.cos(u * 5), lambda u: nk - .070 - .034 * np.cos(u * math.pi), lambda u, v: .020 + .030 * np.abs(np.sin(v * math.pi * 1.9 + .25 + .5 * np.sin(u * 4))) ** .8, rolls, 10, 6, 1.2, .012, bones=('chest', 'neck'))
	hd = k.head(dict(skin=tone, red='#c4503c', dark=DK, brow='#2a1a18', iris='#8a6a34', lip='#a04a44', frown=.45, thick=.7, look='fox', eye=1.10, tilt=.10, full=(.85, 1.0), hollow=1.0, tail=.016, bags=.35, under=cheek_marks), .246, wide=.95, jaw=.92, chin=.92, cheek=1.15, nose=.9, gap=1.02)
	hair = lambda c: strands(c, '#33211f', '#8a5a44', 12)
	k.cap(hair, [(0, .82), (.10, .78), (.18, .62), (.28, .42), (.45, .12), (1, .0)], .072, fine=1.2)
	k.lock([(.0, .32, .95), (.0, .62, 1.02), (.0, .88, .62), (.0, .92, .0), (.0, .86, -.50)], .20, hair, mirror=False, share='tail', lines=8, front=(0, 1, 0))
	k.cap(own_rag, [(0, .745), (.3, .70), (1, .56)], .100, .90, vs=(.66, .83, 1), fine=1.3, rims='tb', team=True)
	steppe.face_wrap(k, '#7c6c4c', (-.02, .03, .08))
	steppe.harness(k)
	kite(k)
	k.pouch(1.2, .052, HIDE, CORD)
	k.charms('feathers', k.spot(-.9, k.hp + .05, .06), [('bead', BONE), ('feather', '#cfc0a0'), ('feather', '#6a564a')], .34, weight=.7)
	k.gourd(-1.4, .052, '#8f7648', HIDEDARK)
	hip_names(k, (('.l', .85), ('.b', 1.6)), (.34, .26), .050)
	ridden(k)
	return k.done([('gale_javelin', 'handslot.r')], clips.spearman(k.rig))


def kite(k):
	"""A frame of cane on her back, the sail sewn of strips with names, one field of it the owner's, long tails"""
	m, nk, y = k.m, k.nk, k.yn + .20
	o = (0, y, nk + .02)
	joints = k.rig.chain('cape.kite', 'chest', [(0, y + .02, nk - .22), (0, y + .10, nk - .50), (0, y + .20, nk - .78), (0, y + .28, nk - 1.05)], stiff=.05, thick=.05)
	outline = [(0, .52), (.22, .34), (.46, .16), (.24, .02), (0, -.24), (-.24, .02), (-.46, .16), (-.22, .34)]

	def canes(c, colour='#3a2c28'):
		for p in ((0, .52), (.46, .16), (-.46, .16), (0, -.24), (.24, .02), (-.24, .02)):
			c.line([(0, .14), p], .011, colour, .003, .9, smooth=0)

	def sail(c):
		written.named('#a6833f')(c)
		x, y = c.x, c.y
		strip = np.mod(x / .062 + .3 * np.sin(y * 9), 1)
		c.lay(written.STORMDARK, np.exp(-(np.minimum(strip, 1 - strip) / .07) ** 2) * .8)
		c.lay('#83776a', (np.mod(np.floor(x / .062) * 3, 7) < 2.5) * .75)
		c.lay(WOOLDARK, span(noise(x, y, .10, c.seed + 7, 3), .55, .8) * .4)
		canes(c)

	def own(c):
		own_cloth(c)
		c.line([(0, -.24), (0, .52)], .011, TEAMDARK, .003, .9, smooth=0)
	m.poly(outline, .008, sail, 'chest', o, ((1, 0, 0), (0, .22, .975)), .030, spine=[(0, .40), (0, .14), (0, -.12)], fine=1.2)
	m.poly([(0, .44), (.150, .300), (.135, .10), (0, -.10), (-.135, .10), (-.150, .300)], .012, own, 'chest', (0, y + .010, nk + .02), ((1, 0, 0), (0, .22, .975)), .034, spine=[(0, .34), (0, .14), (0, -.02)], team=True, fine=1.2)
	for s, x in (('l', .46), ('r', -.46)):
		written.strips(k, 'kite.' + s, 'chest', (x, k.yn + .23, nk + .16), (.52, .38), .058, way=(.05 * x, .30, 0), spread=(.03, 0, 0), front=(0, 1, 0), share='kite strip')
	written.strips(k, 'kitefoot', 'chest', (0, y + .03, nk - .22), (.80, .62, .70), .062, way=(0, .30, 0), spread=(.050, 0, 0), front=(0, 1, 0), share='kite strip')


@person
def drumcaller():
	"""Who speaks with the wind, and has buried four sons: an old man under an antelope's crown, the drum on his back painted with all their names"""
	k = Kin('drumcaller', .98, 1.02, belly=.015, stoop=.09, crane=.05, shoulder=.232); m, r = k.m, k.rig; hp, ch, nk = k.hp, k.ch, k.nk
	def coat(c): felt(RUST, 3)(c); c.front((0, 0, 0), both=True); ribbon(c, [(.085, nk + .04), (.050, nk - .09), (0, nk - .16)], .020, SAFFRON, .1); c.shape([(0, nk + .03), (.076, nk + .03), (.045, nk - .08), (0, nk - .145)], IVORY); [ribbon(c, [(0, z), (.05, z + .012), (.10, z)], .008, SAFFRON, .1) for z in (ch + .08, ch + .04, ch)]
	k.trunk(coat, 1.3); k.robe(P, hp + .07, .06, (.275, .265), felt(RUST, 5, lambda c: [ramhorn(c, c.wide * a, c.tall * .72, .052, SAFFRON, .015) for a in (-.34, .0, .34)]), folds=5, fine=1.4, down=8, hem=False, rip=.10)
	k.belt(P.hide_(more=lambda c: (border(c, 'tb', .010, SAFFRON, .1), studs(c, [(c.wide * (a - .5), c.tall / 2) for a in (0, .2, .4, .6, .8)], .017, BRONZE))), high=.08, by=.024)
	k.arm(felt(RUST, 0), 1.0, (0, .6)); k.sleeve(felt(RUST, 3, lambda c: border(c, 'b', .012, TURQ, 0)), .125, .078, .98, .04, pal=P, inside=P.cloth_(FELT, 0)); k.fist(lambda c: hand(c, '#a4684a'), 1.05); k.foot(lambda c: felt(INKW, 0)(c), 1.0, point=.6, fine=.4)
	k.over(lambda u: nk + .045, lambda u: nk - .13 - .03 * np.abs(np.cos(u * 8 * math.pi)) - .03 * np.exp(-(u / .2) ** 2), lambda u, v: .032 + .055 * np.sin(np.clip(v * 1.1, 0, 1) * math.pi) ** .8 + .02 * v, of_fur('#8f7f69', '#cbbd9f', .040), 10, 4, 1.4, .016, bones=('chest', 'neck', 'shoulder.l'))
	hd = k.head(dict(skin='#9c6244', red='#9c4030', dark='#40201e', brow='#e4dccb', iris='#9adbd2', lip='#7e443c', frown=-.3, thick=1.9, age=1.0, shadow=.5, look='droop', eye=.94, bags=1.0, hollow=2.0, tail=-.040, full=(.7, .8), browhigh=.008, under=lambda c: (c.line([(0, .60), (0, .40)], .018, SAFFRON, 0, .9, (.1, .3)), [c.line([(.13, .385 - i * .030), (.27, .395 - i * .034)], .010, SAFFRON, 0, .9, (.1, .4)) for i in range(2)])), .266, nose=1.7, cheek=1.6, hook=.034, jaw=.84, wide=.95, temple=.94, bones=1.08, chin=1.3, tip=-.034, mouthy=-.022, nosew=1.10, mouthw=1.1); hair = lambda c: strands(c, '#a89f90', '#e2dccd', 14); k.cap(hair, [(0, .82), (.12, .76), (.19, .52), (.30, .30), (.42, -.10), (.6, -.3), (1, -.4)], .075, fine=1.2); b = r.chain('beard', 'head', [k.H(0, -.40, .08), k.H(0, -.46, -.25), k.H(0, -.46, -.85)], stiff=.28, thick=0.0); k.beard(lambda c: (hair(c), c.flat(), [ribbon(c, [(-c.wide * .5, c.tall * q), (c.wide * .5, c.tall * q)], .016, BRONZE) for q in (.66, .82)]), .85, .54, tuple(b) + ('head',), tip=.18); k.tache(hair, .22, .26, .055); k.ears('#a4684a', high=.46)
	c0 = lambda c: (of_fur('#5f4836', '#a08562', .030)(c), c.front(tuple(hd.at), hd.h, both=True), gem(c, 0, .86, .06, .07, TURQ, BRONZE, .022), c.flat(), border(c, 'b', .014, SAFFRON, .1)); k.cap(c0, [(0, .74), (.17, .72), (.26, .55), (.36, .45), (.6, .35), (1, .25)], .13, 1.06, fine=1.4)
	k.m.surf(tube([k.H(*p) for p in ((.12, -.08, 1.02), (.22, .02, 1.35), (.34, .20, 1.65), (.38, .32, 2.0), (.30, .34, 2.35))], [(0, .055 * hd.h, .055 * hd.h), (.5, .045 * hd.h, .045 * hd.h), (1, .008 * hd.h, .008 * hd.h)], front=(0, -1, 0)), 6, 9, hornpaint, 'head', mirror=True, share='horn', fine=1.2); k.lock([(.32, .02, .92), (.52, .06, .96), (.70, .10, .84)], .10, lambda c: (of_fur('#5f4836', '#a08562')(c), c.lay('#3a2020', bump(c.u, c.v, .5, .5, .12, .3) * .8)), share='earflap', flat=.3, lines=4)
	y = k.yn + .175; R = .235; oz = ch + .10
	def skinhead(c): own_cloth(c); c.x, c.y, c.one, c.mask, c.down = (c.u - .5) * 2 * R, (c.v - .5) * 2 * R, 1.0, 1.0, 1; d = np.hypot(c.x, c.y); c.lay('#c9b48a', span(d, R * .80, R * .84) * .9); c.lay(TEAMDARK, c.cover(np.abs(d - R * .72) - .006)); written.writing(c, span(np.abs(d - R * .60), .034, .026), .020); steppe.hand(c, 0, -.02, R * .50, '#e0c070', .95, .1)
	disc = lambda u, v: (lambda a, q: np.stack([np.sin(a) * q * R, np.full_like(a * q, y + .085) + .012 * (1 - q), oz + np.cos(a) * q * R], -1))(np.asarray(u, 'f8') * math.tau, np.asarray(v, 'f8'))
	card = lambda u, v: np.stack([(np.asarray(u) - .5) * 2 * R, np.full_like(np.asarray(u, 'f8'), y + .09), oz + (.5 - np.asarray(v)) * 2 * R], -1); a_ = np.linspace(0, math.tau, 17)[:-1]; m.poly([(math.sin(a) * R, math.cos(a) * R) for a in a_], .012, lambda c: skinhead(c), 'chest', (0, y + .085, oz), ridge=.010, fine=1.4, team=True)
	m.surf(lambda u, v: np.stack([np.sin(np.asarray(u) * math.tau) * R * (1 + .05 * np.sin(np.asarray(v) * math.pi)), y - .06 + .15 * np.asarray(v), oz + np.cos(np.asarray(u) * math.tau) * R * (1 + .05 * np.sin(np.asarray(v) * math.pi))], -1), 16, 2, lambda c: (wood(c, '#5f463a', along='x'), c.flat(), border(c, 'tb', .018, SAFFRON, .1), [c.line([(c.wide * (a - .5), .018), (c.wide * (a - .5 + .031), c.tall - .018), (c.wide * (a - .5 + .0625), .018)], .007, IVORY, smooth=0) for a in np.linspace(0, .9375, 16)]), 'chest', fine=1.0, off=(0, None, oz))
	[k.tail('drum.' + s, 'chest', [(x, y + .09, oz - .19), (x * 1.3, y + .13, oz - .40), (x * 1.5, y + .16, oz - .64), (x * 1.6, y + .18, oz - .90)], .055, P.cloth_(c_, 1, .7), hem=P, front=(0, 1, 0), curl=.014) for s, x, c_ in (('l', .10, TURQ), ('r', -.09, SAFFRON))]
	written.strips(k, 'drumname', 'chest', (0, y + .10, oz - .22), (.60, .74, .52), .062, way=(0, .20, 0), spread=(.056, 0, 0), front=(0, 1, 0), team=1, share='drum strip')
	hip_names(k, (('.l', .55), ('.r', -.70)), (.46, .36), .054)
	own_band(k)
	ridden(k)
	return k.done([('wind_staff', 'handslot.r')], clips.caster(r))


@person
def hawkflint():
	"""Who sees farthest: a long rifle, a wide felt hat, the blanket he was carried away in when they burnt his village; he has a mark on the stock for each of those who did it"""
	k = Kin('hawkflint', .98, .98, waist=.94, shin=.43, thigh=.42, shoulder=.236); m, r = k.m, k.rig; hp, ch, nk = k.hp, k.ch, k.nk; h = k.strings('coat', hp + .05, .46, sides='fb'); SAGE = '#7d6f5c'
	k.trunk(lambda c: (felt(FELT, 2)(c), c.front((0, 0, 0), both=True), c.shape([(.040, nk + .05), (.2, nk + .05), (.2, hp), (.050, hp)], HIDE), ribbon(c, [(.040, nk + .05), (.046, ch), (.052, hp)], .010, BRONZE), [studs(c, [(0, z)], .008, BRONZE) for z in np.linspace(hp + .1, nk - .08, 5)], c.lay('#54463f', span(c.place[..., 2], hp + .010, hp - .005))), 1.4)
	k.belt(lambda c: (P.hide_()(c), border(c, 'tb', .008, BRONZE), gem(c, -c.wide / 2 + .001, c.tall / 2, .032, .026, TURQ, BRONZE, .010), [c.line([((a - .5) * c.wide, c.tall * .22), ((a - .5) * c.wide, c.tall * .78)], .012, '#e0b070', .003, .95, smooth=0) for a in np.linspace(.18, .92, 14)]), high=.060, by=.020); k.flap(P, math.pi, 1.1, .46, h['b'], felt(SAGE, 3), team=False, name='back', folds=3)
	k.arm(felt(FELT, 0, more=lambda c: creases(c, (.14, .28, .42, .54), FELT)), 1.0, (0, .68)); k.cuff(P.hide_(more=lambda c: (border(c, 'tb', .010, BRONZE), [ribbon(c, [(-c.wide * .3, c.tall * a), (c.wide * .3, c.tall * b)], .008, SAFFRON, .1) for a, b in ((.25, .75), (.75, .25))])), (.56, .98), 1.0, flare=.016); k.fist(lambda c: (P.hide_('#5a3a2c')(c), knuckles(c)), 1.02)
	k.leg(P.cloth_(INKW, 0, more=lambda c: creases(c, (.3, .48, .6), INKW, .02)), 1.0, (0, .64), .06); boots(k, 1.06, .46, .7)
	# (the blanket: over both arms, bordered, longest before and behind)
	def blanket(c): felt(SAGE, 3)(c); c.flat(); x = c.u * c.wide; [c.lay(q, np.exp(-((c.v - v) / w) ** 2 * .7) * .95) for q, v, w in ((RUST, .74, .030), (SAFFRON, .67, .012), (SAFFRON, .81, .012))]; d = np.abs(np.mod(x / .07, 1) - .5) * .10 + np.abs(c.v - .74); c.lay(IVORY, c.cover((d - .034) * .3)); c.lay(TURQ, c.cover((d - .018) * .3)); border(c, 'b', .018, IVORY, 0); drape(c, SAGE, 4, deep=.45)
	low = lambda u: nk - .30 - .10 * np.cos(u * 2 * math.pi) - .03 * np.cos(u * 6 * math.pi)
	k.over(lambda u: nk + .035, low, lambda u, v: .026 + .040 * v + .010 * np.cos(u * 9 * math.pi) * v, blanket, 13, 7, both=True, inside=P.cloth_(INKW, 2), fine=1.6, bones=('chest', 'neck', 'shoulder.l', 'upperarm.l'), rim=.012, rims='b')
	k.over(lambda u: nk + .070, lambda u: nk - .055 - .035 * np.exp(-(u / .22) ** 2), lambda u, v: .030 + .028 * np.sin(v * math.pi), P.cloth_(TEAM, 0, .8, more=lambda c: [fold(c, [(0, q), (.5, q + .08), (1, q)], .012, .8, TEAM) for q in (.2, .42, .66, .86)]), 9, 4, 1.2, .012, team=True, bones=('chest', 'neck'), both=True)
	y = k.yn; [k.tail('scarf.' + s, 'chest', [(x, y + .13, nk + .01), (x * 1.8, y + .27, nk + .0), (x * 2.6, y + .44, nk - .10), (x * 3.0, y + .56, nk - l)], .085, P.cloth_(TEAM, 2, .8), team=True, hem=P, front=(0, .4, 1), curl=.018) for s, x, l in (('l', .05, .34), ('r', -.03, .46))]
	hd = k.head(dict(skin='#c08a66', red='#b8503c', dark='#4c2822', brow='#5a4a40', iris='#d8b040', lip='#96503f', frown=.95, thick=1.1, age=.75, stubble=1.0, stubbled='#6a5a50', shadow=.4, look='narrow', eye=1.0, tilt=.05, mouth=-.4, full=(.7, .8), hollow=1.6, scar=[(.205, .47), (.215, .38), (.195, .30)]), .252, jaw=1.0, wide=.96, nose=1.4, nosew=.98, hook=.026, cheek=1.35, bones=1.05, chin=1.3, tip=-.024, gap=.97, box=2.45)
	hair = lambda c: strands(c, '#6a5648', '#c4ab90', 14); k.cap(hair, [(0, .78), (.14, .72), (.21, .46), (.30, .22), (.45, -.05), (1, -.14)], .035, .88, fine=1.1)
	# (a low cap of pale hide with a turned edge, and the wing feathers of a hawk stuck in it as they came: short over the brow, long behind)
	k.cap(of_hide('#9a7c5c', seams=(((-.25, 0), (-.25, 1)), ((.25, 0), (.25, 1)))), [(0, .74), (.16, .72), (.30, .54), (.5, .38), (1, .28)], .115, 1.00, fine=1.3)
	k.cap(of_fur('#6f553f', '#a88e6c', .026), [(0, .70), (.16, .68), (.30, .50), (.5, .33), (1, .22)], .165, .92, vs=(.72, .82, .92, 1), fine=1.2, rims='tb')
	for i, (turn, long, lift) in enumerate(((.35, .20, .10), (.80, .26, .02), (1.20, .34, .10), (1.62, .40, .00), (1.98, .56, .14), (2.34, .50, .02), (2.72, .66, .12))):
		z = .80 - .34 * span(turn, .5, 1.8)
		sx, sy = math.sin(turn), -math.cos(turn)
		near = (sx * .46, sy * .50 + .02, z)
		mid = (sx * (.46 + long * .5), sy * (.50 + long * .5) + .05, z + .05 + lift * .7)
		far = (sx * (.46 + long * .85), sy * (.50 + long * .85) + .16, z - .04 + lift)
		k.lock([near, mid, far], .165, steppe.plume(('#a08c70', '#6a5644', '#82705a')[i % 3], '#d8c9a8'), share='brim feather %d' % (i % 3), flat=.12, lines=4, sides=4, front=(0, 0, 1), fine=1.1)
	hip_names(k, (('.l', .62), ('.r', -.72)), (.46, .34), .054)
	arm_names(k, '.r', (.26, .19), low=.22)
	ridden(k)
	return k.done([('hawk_rifle', 'handslot.r')], clips.gunner(r, hold=(.44, .02)))


@person
def cragtalon():
	"""They nest above the herds and are paid in bones, and there have never been so many: a tall bird, bald in the face, feathers down its arms, a ring of iron that comes back"""
	k = Kin('cragtalon', .98, 1.04, waist=.86, chest=1.12, shoulder=.245, shin=.45, thigh=.35, upper=.30, fore=.33, hand=.150, foot=.24, toe=.09, head=.24, stoop=.17, crane=.16, neck=.08); m, r = k.m, k.rig; hp, ch, nk = k.hp, k.ch, k.nk; hd = skull(k, .285, .04); BR, BD, CR, FLESH, BEAK = '#6b5140', '#3a2b2c', '#cbbb9a', '#a8584a', '#b08a4c'
	quill = lambda c, on=None: feathers(c, BR, '#a88c66', .050, on, BD); pale_ = lambda c, on=None: feathers(c, '#aa9c82', '#d6cab0', .042, on, '#6e5c4c')
	k.trunk(lambda c: (quill(c), c.front((0, 0, 0), both=True), pale_(c, c.cover(c.x - .10 + .12 * np.abs(c.y - ch - .08), .03) * c.mask)), 1.3)
	limb(k, [(0, k.yn + .05, nk - .13), (0, k.yn + .0, nk + .02), (0, hd.at.y + .07, hd.at.z + .05), (0, hd.at.y + .01, hd.at.z + .13)], [(0, .12, .12), (.35, .085, .090), (.8, .058, .066), (1, .05, .05)], lambda c: (skin(c, FLESH, '#7a2a34'), c.flat(), [fold(c, [(0, q), (.5, q + .05), (1, q)], .014, .9, FLESH) for q in np.linspace(.2, .95, 9)]), ('chest', 'neck', 'head'), front=(0, -1, 0), joins=(('trunk', .05),), fine=1.0, lines=7)
	# (a ruff of down)
	def ruff(u, v): a = np.asarray(u, 'f8') * math.pi; v = np.asarray(v, 'f8'); R = .070 + .125 * np.sin(v * 1.75) ** .9 + .030 * np.abs(np.cos(a * 6)) * v ** 4; z = nk + .085 - .055 * np.cos(a) - (.20 + .07 * np.cos(a) + .05 * np.abs(np.cos(a * 6))) * v ** 1.5 + .030 * np.sin(v * math.pi); return np.stack([np.sin(a) * R * 1.08, k.yn - .01 - np.cos(a) * R * np.where(np.cos(a) > 0, .82, 1.0), z], -1)
	m.surf(ruff, 14, 6, lambda c: (feathers(c, '#b9ab92', '#ded2ba', .055, None, '#6e5c4c'), c.lay('#6e5c4c', span(noise(*metres(c), .06, 9, 3), .55, .8) * .4)), ('chest', 'neck'), mirror=True, both=True, off=(0, k.yn, None), fine=1.2, rim=.014, rims='b')
	def face_(c):
		skin(c, FLESH, '#7a2a34'); c.side(tuple(hd.at), hd.h); c.lay('#7a2836', bump(c.x, c.y, .10, .52, .20, .14) * .7); [c.line([(-.20 + i * .03, .26 + i * .05), (-.02, .24 + i * .045), (.16, .30 + i * .03)], .016, '#6e2230', .01, .6) for i in range(3)]; c.shape([(-.06, .70), (.10, .76), (.30, .66), (.33, .60), (.12, .67), (-.02, .65)], '#5a1c2a', .012, .9, 4)
		c.lay('#1a0c12', c.cover(np.hypot(c.x - .15, c.y - .565) - .080)); c.lay('#ffcf3a', c.cover(np.hypot(c.x - .155, c.y - .565) - .062)); c.lay('#d87a1c', span(np.hypot(c.x - .155, c.y - .565), .034, .062) * c.cover(np.hypot(c.x - .155, c.y - .565) - .062) * .8); c.lay('#0c060a', c.cover(np.hypot(c.x - .165, c.y - .565) - .026)); c.lay('#ffffff', c.cover(np.hypot(c.x - .13, c.y - .595) - .013)); put(c, 'crisp', 1, c.cover(np.hypot(c.x - .15, c.y - .565) - .08)); c.flat(); feathers(c, '#efe2c4', '#ffffff', .030, span(c.v, .26, .14) * 1.0, '#9a7c62')
	limb(k, [(0, .36, .46), (0, .16, .60), (0, -.10, .60), (0, -.32, .50), (0, -.42, .46)], [(0, .03, .03), (.18, .22, .23), (.48, .275, .275), (.78, .225, .215), (1, .15, .15)], face_, 'head', heads=True, fine=2.4, sides=14, lines=10)
	def bill(c): metal(c, BEAK, None, .45, .2, '#8a4a20', sheen=1); c.lay('#2c1a1c', span(c.v, .58, .86)); c.side(tuple(hd.at), hd.h); c.dab(.50, .53, .045, .022, '#2a1410', 1); c.line([(.30, .385), (.55, .37), (.82, .36)], .020, '#3a1a16', .008, .9)
	limb(k, [(0, -.30, .50), (0, -.52, .54), (0, -.82, .46), (0, -.98, .28), (0, -.96, .12)], [(0, .165, .165), (.14, .180, .175), (.35, .145, .150), (.62, .095, .115), (.85, .050, .065), (1, .004, .004)], bill, 'head', heads=True, front=((0, 0, 1), (0, 0, 1), (0, -.7, 1), (0, -1, .2), (0, -1, 0)), fine=2.0, sides=11, lines=11)
	limb(k, [(0, -.22, .32), (0, -.48, .29), (0, -.74, .265)], [(0, .13, .07), (.4, .125, .065), (.8, .07, .04), (1, .01, .01)], lambda c: (metal(c, '#c88a34', None, .4, .2, '#7a3a20'), c.lay('#3a1a1a', span(c.v, .7, 1)), c.flat(), c.lay('#8a2c30', span(np.abs(c.u - .5), .34, .42))), 'jaw', heads=True, front=(0, 0, -1), fine=1.2, sides=8, lines=5)
	plume = lambda c: (cloth(c, '#5a3c30', weave=0), c.flat(), c.lay(CR, span(c.v, .55, .7)), c.lay(BD, np.exp(-((c.v - .72) / .03) ** 2) + span(c.v, .9, 1)), c.lay('#d8b890', np.exp(-((c.u - .5) / .035) ** 2) * .8), c.lay(BD, (np.sin(c.v * 120 - np.abs(c.u - .5) * 40) > .7) * .3))
	c1 = r.chain('crest', 'head', [k.H(0, .18, .76), k.H(0, .46, .86), k.H(0, .74, .80), k.H(0, 1.0, .66)], stiff=.35, thick=.02); [k.lock([(x, .14, z), (x * 1.8, .40, z + .14), (x * 2.2, .40 + l * .5, z + .10), (x * 2.2, .36 + l, z - .06)], .085, plume, tuple(c1) + ('head',), mirror=x > 0, share='crest', flat=.22, front=(0, 0, 1), tip=.3) for x, z, l in ((0, .78, .85), (.08, .72, .75), (.13, .60, .60))]
	# (feathers along the arms: long at the wrist, short at the shoulder)
	A, B_, H_ = (V(*r[n]) for n in ('upperarm.l', 'lowerarm.l', 'hand.l')); arm_line = curve(np.array([A + (B_ - A) * .15, B_, H_, H_ + (H_ - B_) * .20]), 10); at = np.linspace(0, 1, len(arm_line)); get = lambda u: np.stack([np.interp(u, at, arm_line[:, i]) for i in range(3)], -1); D0, D1 = unit(V(.15, .75, -.80)), unit(V(.62, .62, -.62))
	def wing(n, big, by):
		def fn(u, v):
			u, v = np.asarray(u, 'f8'), np.asarray(v, 'f8'); q = np.abs(np.sin(u * math.pi * n)) ** .55; L = big * (.20 + .36 * ease(u * 1.15)) * (.80 + .20 * q); d = unit(D0 + (D1 - D0) * u[..., None]); O = unit(np.cross(d, unit(H_ - A))); return get(u) + d * (L * v)[..., None] + O * (by * (1 - v * .7) + .020 * np.sin(v * 2.6) + .006 * (q - .5) * v)[..., None]
		return fn
	def vane(n, b0, tip):
		def paint(c):
			c.flat(); u = c.u * n; i = np.floor(u); q = np.mod(u, 1) - .5; rnd = np.sin(i * 12.9 + 3) * 43758.5; rnd = rnd - np.floor(rnd); cloth(c, b0, weave=0, shade=.4); c.lay(BD, span(np.abs(q), .36, .5) * .95); c.lay('#e0bc88', np.exp(-(q / .05) ** 2) * .75); c.lay(rgb(b0) * .55, (np.sin(c.v * c.tall * 700 + np.abs(q) * 26) > .4) * .28); c.lay(tip, span(c.v, .52 + .05 * rnd[..., None][..., 0], .60) * (1 - span(np.abs(q), .32, .42)) * .9); c.lay(BD, np.exp(-((c.v - .63) / .03) ** 2) * .9); c.lay(BD, span(c.v, .86, .98) * .9); c.lay(BD, span(c.v, .20, 0) * .6); c.high = c.high + .004 * span(np.abs(q), .5, .1)
		return paint
	abones = ('upperarm.l', 'lowerarm.l', 'hand.l'); m.surf(wing(9, 1.0, .0), 27, [0, .2, .4, .6, .8, .92, 1], vane(9, BR, CR), abones, mirror=True, both=True, fine=1.2, off=(0, -1, 0)); m.surf(wing(11, .52, .016), 22, [0, .3, .6, .85, 1], vane(11, '#a5744a', '#f0dcb0'), abones, mirror=True, both=True, fine=1.1, off=(0, -1, 0))
	k.arm(quill, 1.0, fine=1.0); k.cuff(P.plated('tb', .012, more=lambda c: gem(c, 0, c.tall * .5, .016, .018, TURQ, BRONZEDARK, .006)), (.62, .92), 1.0, by=.014, flare=.016); claws(k, lambda c: scaled(c, BEAK, '#7a4422', '#ffe09a', .016), lambda c: (c.lay('#2c1c20', 1), c.lay('#8a7468', bump(c.u, c.v, .5, .3, .12, .3))), .98, .85)
	# (tail)
	h = k.strings('coat', hp + .05, .52, sides='fb'); tb = r.chain('fan', 'hips', [(0, .10, hp + .02), (0, .26, hp - .10), (0, .42, hp - .28), (0, .56, hp - .50)], stiff=.36, thick=.03, weight=.4)
	def fan(u, v): s = np.asarray(u, 'f8') * 2 - 1; v = np.asarray(v, 'f8'); q = np.abs(np.sin(np.asarray(u, 'f8') * math.pi * 7)) ** .55; l = v * (.66 - .10 * s ** 2) * (.86 + .14 * q); return np.stack([s * (.06 + .20 * v), .09 + l * .72 - .05 * s ** 2 * v, hp + .04 - l * .86 - .06 * np.sin(v * 3)], -1)
	m.surf(fan, 21, 7, vane(7, BR, CR), tuple(tb) + ('hips',), both=True, fine=1.2, off=(0, 0, hp - .4))
	k.belt(lambda c: (P.hide_()(c), border(c, 'tb', .008, BRONZE), gem(c, -c.wide / 2 + .001, c.tall / 2, .034, .028, TURQ, BRONZE, .010)), high=.060, by=.022); hip_names(k, (('.l', .50), ('.r', -.62)), (.46, .36), .056)
	
	k.leg(quill, 1.06, (0, .56), .16); k.leg(lambda c: (scaled(c, BEAK, '#7a4422', '#ffe09a', .020)), .70, (.50, 1)); talons(k, lambda c: (scaled(c, BEAK, '#7a4422', '#ffe09a', .018), c.lay('#8a4a20', np.exp(-((np.mod(c.v * 9, 1) - .5) / .12) ** 2) * .5)), lambda c: (c.lay('#2c1c20', 1), c.lay('#8a7468', bump(c.u, c.v, .5, .3, .12, .3))), 1.22, .55, 1.15)
	own_band(k, low=.10, r=.075)
	plumes(k, (.20, k.yn + .06, nk + .02), ((.5, .5, .8), (.7, .6, .5), (.3, .7, .7)), .30, .056, team=(0, 2))
	plumes(k, (-.20, k.yn + .06, nk + .02), ((-.5, .5, .8), (-.7, .6, .5)), .28, .056, team=(0,))
	ridden(k)
	return k.done([('gale_ring', 'handslot.r')], clips.feathered(r))


@person
def thunderram():
	"""The herds' own: as high as a man at the shoulder, horns bound in iron and one of its ears gone, a drum on either flank that sounds when it lands. It has carried three riders into the ground"""
	k = Thing('thunderram', 1.9); m, r = k.m, k.rig; WOOL, WOOLT, FACE, FACED, HOOF = '#9a886c', '#cfc0a0', '#5e473d', '#3a2b2a', '#3a2f2f'
	r.put('hips', 'root', (0, .30, 1.10), (0, -.1, 1.12)); r.put('chest', 'hips', (0, -.12, 1.14), (0, -.62, 1.24)); r.put('neck', 'chest', (0, -.58, 1.22), (0, -.92, 1.42)); r.put('head', 'neck', (0, -.90, 1.44), (0, -1.32, 1.16)); r.put('jaw', 'head', (0, -.98, 1.30), (0, -1.28, 1.08)); r.put('tail', 'hips', (0, .74, 1.20), (0, .94, 1.02)); r.ends['head'] = Vector((0, -1.32, 1.16))
	r.limb('fore', 'chest', (.215, -.42, 1.00), (.235, -.47, .52), (.235, -.42, .13), (.235, -.54, .03), -1); r.limb('hind', 'hips', (.215, .46, 1.04), (.245, .64, .50), (.245, .52, .13), (.245, .40, .03), 1)
	class At: pass
	k.hd = At(); k.hd.at, k.hd.h = Vector((0, -.94, 1.18)), .34
	wool = lambda c, on=None: (fur(c, WOOL, WOOLT, on, .085), c.lay('#8a6a58', span(noise(*metres(c), .20, c.seed, 3), .5, .85) * .45 * full(c, on)))
	line = [(0, .88, 1.04), (0, .62, 1.10), (0, .18, 1.10), (0, -.28, 1.14), (0, -.60, 1.20), (0, -.84, 1.36)]; tab = [(0, .04, .05), (.08, .25, .24), (.24, .345, .34), (.45, .375, .37), (.66, .385, .39), (.82, .29, .32), (.94, .19, .21), (1, .15, .17)]; bumps = lambda t, v: .018 * np.sin(t * 7 + v * 9) * np.sin(v * 34 + np.cos(t) * 2) * span(v, .05, .2)
	body = tube(line, tab, (0, 0, 1), bumps, 2.2); k.m.surf(body, 20, 18, lambda c: wool(c), ('hips', 'chest', 'neck', 'head'), fine=1.0, off=(0, None, 1.12))
	# (what hangs of it, in locks to the knees)
	def skirt_(u, v): a = np.asarray(u, 'f8'); v = np.asarray(v, 'f8'); y = .70 - 1.34 * a; q = np.abs(np.cos(a * math.pi * 6)) ** .6; W = np.interp(y, [-.70, -.45, 0, .4, .70], [.24, .355, .365, .33, .20]); return np.stack([W * (1 + .10 * v) + .016 * np.cos(a * 38) * v, y + .02 * np.sin(v * 5 + a * 9), 1.06 - v * (.30 + .13 * q + .06 * np.sin(a * math.pi))], -1)
	k.m.surf(skirt_, 24, 5, lambda c: (strands(c, WOOL, WOOLT, 34, wave=.02), c.lay('#7a5a4c', span(c.v, .6, 1) * .6), c.lay(WOOL, span(c.v, .15, 0) * .6)), ('hips', 'chest'), mirror=True, both=True, fine=.9, off=(0, None, .8))
	# (face)
	def muzzle(c):
		fur(c, FACE, '#8a6454', None, .035); c.side((0, -.94, 1.18), .34); c.lay(FACED, span(c.x, .55, 1.15) * .8); c.lay('#d8c0a0', bump(c.x, c.y, .62, .40, .34, .06) * .55); c.shape([(.10, .50), (.17, .575), (.28, .57), (.33, .48), (.24, .44), (.15, .45)], '#140c10', .01, 1, 4); c.shape([(.13, .50), (.18, .555), (.27, .55), (.305, .485), (.23, .458), (.16, .468)], '#d8923a', .005, 1, 4); c.shape([(.16, .515), (.16, .49), (.28, .485), (.28, .512)], '#120a0c', .004, 1); c.dab(.18, .54, .015, .012, '#ffffff', 1); c.line([(.06, .60), (.18, .66), (.34, .60)], .05, '#2c1a1c', .02, .9, (.2, .4)); c.shape([(1.02, .02), (1.10, .08), (1.16, .02), (1.09, -.03)], '#0c0608', .01, 1, 3); c.line([(.62, -.30), (.84, -.26), (1.10, -.20)], .024, '#120a0c', .01, 1)
	k.tube([(0, -.78, 1.42), (0, -.92, 1.45), (0, -1.08, 1.36), (0, -1.24, 1.20), (0, -1.33, 1.10)], [(0, .12, .13), (.22, .155, .150), (.48, .135, .135), (.78, .098, .100), (.94, .085, .078), (1, .001, .001)], muzzle, 'head', 14, 10, front=((0, 0, 1), (0, -.3, 1), (0, -.7, .8), (0, -.8, .6)), fine=2.0); k.tube([(0, -.96, 1.27), (0, -1.12, 1.15), (0, -1.25, 1.06)], [(0, .09, .06), (.5, .070, .045), (.9, .055, .035), (1, .01, .01)], lambda c: fur(c, FACED, FACE, None, .03), 'jaw', 8, 5, front=(0, .6, -1), fine=1.0)
	k.m.surf(plate([(0, -1.02, 1.20), (0, -1.16, 1.06), (0, -1.14, .84), (0, -1.06, .66)], [(0, -1, -.5), (0, -1, 0), (0, -1, 0), (0, -1, 0)], (.14, .19, .15, .03), (.05, .06, .04, .01)), 6, 6, lambda c: strands(c, WOOL, WOOLT, 12), 'jaw', both=True, fine=1.0)
	k.tube([(0, -.80, 1.56), (0, -.96, 1.58), (0, -1.08, 1.50), (0, -1.12, 1.42)], [(0, .10, .05), (.4, .15, .07), (.8, .11, .05), (1, .03, .02)], lambda c: fur(c, WOOL, WOOLT, None, .055), 'head', 9, 6, fine=1.2)
	# (horns: a turn and a half each)
	pts = [(.09 + .30 * t ** .8 + .06 * math.sin(t * 3), -.90 + .27 * math.sin(t * math.tau * 1.18 + .25) * (1 - .30 * t) + .10 - .20 * t, 1.40 + .29 * math.cos(t * math.tau * 1.18 + .25) * (1 - .34 * t) - .10 + .02 * t) for t in np.linspace(0, 1, 11)]
	def horn(c): bone(c, '#a8916e'); c.lay('#5a3a2c', span(c.v, .55, 1.0) * .7); q = np.mod(c.v * 19, 1); c.lay('#3a221e', np.exp(-((q - .5) / .16) ** 2) * .75); c.high = c.high + .010 * np.sin(q * math.pi) ** .6; [(metal(c, BRONZE, np.exp(-((c.v - w) / .030) ** 8), dark=BRONZEDARK), c.lay(TURQ, np.exp(-((c.v - w) / .008) ** 4))) for w in (.20, .52)]; metal(c, BRONZE, span(c.v, .90, .92), dark=BRONZEDARK)
	k.tube(pts, [(0, .095, .105), (.25, .092, .100), (.6, .066, .070), (.88, .040, .040), (1, .006, .006)], horn, 'head', 9, 26, mirror=True, front=(1, 0, 0), fine=1.3); k.tube([(.12, -.84, 1.38), (.26, -.82, 1.36), (.36, -.84, 1.28)], [(0, .03, .02), (.4, .055, .022), (1, .005, .004)], lambda c: fur(c, FACE, '#8a6454', None, .03), 'head', 7, 5, mirror=True, front=(0, -1, .3), fine=1.0)
	# (legs)
	for n, hip, knee, foot, w in (('fore', (.215, -.42, 1.00), (.235, -.47, .52), (.235, -.42, .13), .125), ('hind', (.215, .46, 1.04), (.245, .64, .50), (.245, .52, .13), .165)):
		mid = tuple((a + b) / 2 + (0, -.03 if n == 'fore' else -.10, 0)[i] for i, (a, b) in enumerate(zip(hip, knee))); bones = tuple(n + q + '.l' for q in 'udf')
		k.tube([hip, mid, knee, tuple((a + b) / 2 for a, b in zip(knee, foot)), foot], [(0, w * .95, w * 1.15), (.22, w * .95, w * 1.2), (.44, .082, .090), (.56, .066, .072), (.78, .050, .054), (.94, .064, .070), (1, .060, .066)], lambda c: (fur(c, FACE, '#8a6454', None, .045), wool(c, span(c.v, .52, .38)), c.lay('#b89a78', np.exp(-((c.v - .95) / .04) ** 2) * .6)), bones, 10, 11, mirror=True, front=(0, -1, 0), fine=1.0, share='leg ' + n)
		k.tube([(foot[0], foot[1], .17), (foot[0], foot[1] - .02, .09), (foot[0], foot[1] - .045, .0)], [(0, .055, .060), (.3, .068, .080), (.9, .082, .105), (1, .080, .102)], lambda c: (c.lay(HOOF, 1), c.lay('#6a5450', bump(c.u, c.v, .42, .4, .10, .3) * .8), c.lay('#0c080a', np.exp(-((c.u - .5) / .03) ** 2) * span(c.v, .2, .5))), (n + 'f.l',), 10, 3, mirror=True, front=(0, -1, 0), fine=1.0, share='hoof')
	k.tube([(0, .72, 1.20), (0, .88, 1.16), (0, .97, 1.00), (0, .96, .86)], [(0, .05, .05), (.4, .085, .08), (.8, .07, .06), (1, .01, .01)], lambda c: fur(c, WOOL, WOOLT, None, .06), 'tail', 8, 6, fine=.8, front=(0, 1, .4))
	# (its harness: a blanket in its owner's colour, a saddle roll, the drums)
	hug = out_from(tube(line, tab, (0, 0, 1), None, 2.2), .030); bb = ('hips', 'chest'); cover_ = part_of(hug, (.215, .785), (.30, .60)); k.m.surf(part_of(cover_, (.06, .94), (.07, .93)), 16, 7, P.cloth_(TEAM, 0, .7, more=lambda c: (drape(c, TEAM, 4, deep=.3), [ramhorn(c, a * c.wide, c.tall * .5, .13, '#f4f4f4', .026, .85) for a in (-.31, .31)])), bb, both=True, team=True, off=(0, None, 1.12), fine=1.3)
	for a, b, e in (((0, .06), (0, 1), 1), ((.94, 1), (0, 1), 1), ((.06, .94), (0, .07), 0), ((.06, .94), (.93, 1), 0)): k.m.surf(part_of(cover_, a, b), 1 if e else 16, 7 if e else 1, P.border_(), bb, both=True, off=(0, None, 1.12), fine=.7, share='hem ' + str(e))
	strap = P.hide_(more=lambda c: (border(c, 'tb', .009, BRONZE), studs(c, [(a * c.wide, c.tall / 2) for a in np.linspace(-.46, .46, 22)], .013, BRONZE))); [k.m.surf(part_of(out_from(tube(line, tab, (0, 0, 1), None, 2.2), .040), (0, 1), q), 22, 1, strap, bb, off=(0, None, 1.12), rim=.012, rims='tb', share='girth', fine=.8) for q in ((.33, .365), (.70, .735))]
	k.tube([(-.24, .06, 1.52), (0, .06, 1.55), (.24, .06, 1.52)], [(0, .02), (.04, .075), (.5, .085), (.96, .075), (1, .02)], lambda c: (felt(SAFFRON, 0)(c), c.flat(), [c.lay(q, np.exp(-((np.mod(c.v * 4, 1) - w) / .06) ** 4)) for q, w in ((RUST, .3), (TURQ, .5), (RUST, .7))], [c.lay(HIDE, np.exp(-((c.v - w) / .022) ** 8)) for w in (.25, .75)]), 'hips', 9, 7, front=(0, 0, 1), fine=1.1)
	def drum(c): P.hide_()(c); c.flat(); c.lay(RUST, span(c.v, .02, .06) * span(c.v, .64, .60)); z = np.abs(np.mod(c.u * 10, 1) - .5) * 2; c.line([(c.wide * (i / 20 - .5), c.tall * (.10 if i % 2 else .56)) for i in range(21)], .010, IVORY, .002, .95, smooth=0); [metal(c, BRONZE, np.exp(-((c.v - q) / .025) ** 8), dark=BRONZEDARK) for q in (.05, .62)]; c.lay('#e8d2a8', span(c.v, .655, .67)); c.lay('#b08a5c', bump(c.v, 0 * c.v, 1.0, 0, .16, 1) * .7); c.lay(RUST, np.exp(-((c.v - .80) / .016) ** 2) * .8)
	k.tube([(.34, .20, 1.02), (.60, .22, 1.02), (.61, .22, 1.02)], [(0, .17), (.40, .20), (.92, .185), (.985, .175), (1, .004)], drum, 'hips', 14, [0, .05, .35, .62, .80, .92, .985, 1], mirror=True, front=(0, 0, 1), fine=1.2)
	bridle = P.hide_('#6a3a2c', more=lambda c: studs(c, [(a * c.wide, c.tall / 2) for a in np.linspace(-.42, .42, 10)], .010, TURQ)); k.tube([(0, -1.10, 1.335), (0, -1.135, 1.305)], [(0, .142, .142), (1, .136, .136)], bridle, 'head', 14, 1, front=(0, -.7, .8), fine=.8)
	for s, x in (('l', .33), ('r', -.33)): k.tail('tassel.' + s, 'hips', [(x, .44, 1.30), (x * 1.22, .50, 1.14), (x * 1.26, .52, .98), (x * 1.26, .53, .84)], .10, P.cloth_(TEAM, 2, .8), team=True, hem=P, front=(1 if x > 0 else -1, 0, 0), stiff=.06)
	for s, x in (('.l', 1), ('.r', -1)):
		written.strips(k, 'ramname' + s, 'hips', (.40 * x, .30, 1.34), (.62, .48, .56, .40), .075, way=(.10 * x, 0, 0), spread=(0, .072, 0), front=(x, 0, 0), share='ram strip')
	ridden(k, .42)
	return k.done([], four_legged(r))


@person
def boltwain():
	"""A herder's wagon that learned to bite: a roof of hides that a family of nine lived under, and before it a bow as wide as three men, wound back by a crank"""
	k = Thing('boltwain', 2.1); m, r = k.m, k.rig; OAK, PALE = '#76573f', '#9c7c5a'
	r.put('hips', 'root', (0, 0, .66), (0, -.5, .66)); r.put('bow', 'hips', (0, -.42, 1.06), (0, -1.10, 1.10)); r.put('horn', 'bow', (.12, -.92, 1.12), (1.02, -.62, 1.16), True); r.put('slide', 'bow', (0, -.36, 1.16), (0, -.56, 1.16)); r.put('front', 'hips', (.56, -.62, .36), (.70, -.62, .36), True); r.put('back', 'hips', (.60, .56, .50), (.76, .56, .50), True)
	def timber(c): wood(c, OAK); d = -within(c.x, c.y, c.outline); c.lay('#3a2218', np.exp(-(d / .012) ** 2) * .7)
	# (its bed)
	k.board([(-.92, .56), (-.98, .74), (.98, .74), (1.02, .56)], .10, lambda c: (timber(c), [(metal(c, BRONZE, c.cover(np.abs(c.x - x) - .028), dark=BRONZEDARK), studs(c, [(x, .65)], .016, '#ffe0a8')) for x in (-.62, 0, .56)]), 'hips', .38, True, bevel=.014)
	k.tube([(0, -.98, .66), (0, 0, .66), (0, 1.0, .66)], [(0, .36, .05), (1, .36, .05)], lambda c: (wood(c, PALE), c.lay('#5a3a24', np.exp(-((np.mod(c.u * 10, 1) - .5) / .06) ** 2) * .7)), 'hips', 10, 3, square=8, front=(0, 0, 1), fine=.7)
	k.board([(-.16, .72), (-.12, 1.14), (.96, 1.14), (1.04, .72)], .07, lambda c: (timber(c), c.lay(RUST, c.cover(np.abs(c.y - .93) - .115) * c.cover(np.abs(c.x - .43) - .47)), [c.shape([(.43 + dx + .10 * a, .93 + .10 * b) for a, b in ((-1, 0), (0, 1), (1, 0), (0, -1))], q, .003, 1, 0) for dx in (-.30, 0, .30) for q in (TURQ,)], [c.shape([(.43 + dx + .05 * a, .93 + .05 * b) for a, b in ((-1, 0), (0, 1), (1, 0), (0, -1))], IVORY, .003, 1, 0) for dx in (-.30, 0, .30)], metal(c, BRONZE, c.cover(np.abs(np.abs(c.y - .93) - .14) - .012), dark=BRONZEDARK)), 'hips', .42, True, bevel=.012, fine=1.3)
	# (wheels: spokes, a rim of bronze)
	def face(c, d, a): c.lay('#1c1216', 1); q = spokes(c, d, a, 10, .055, .46); on = c.cover(q) * (d < .80); wood(c, OAK, on); c.lay('#3a2218', np.exp(-((q + .004) / .006) ** 2) * (d < .78) * .7); wood(c, '#7a4a30', span(d, .76, .79)); metal(c, BRONZE, span(d, .94, .96), dark=BRONZEDARK); metal(c, BRONZE, span(d, .27, .24), dark=BRONZEDARK); c.lay(TURQ, span(d, .12, .10)); c.lay(RUST, np.exp(-((d - .87) / .018) ** 4) * .95)
	k.wheel('front', .36, .12, face, 18, share='small'); k.wheel('back', .50, .13, face, 22, share='great'); [k.tube([(-.60, y, z), (.60, y, z)], [(0, .036), (1, .036)], lambda c: wood(c, '#5a3a28'), 'hips', 6, 1, share='axle', fine=.5) for y, z in ((-.62, .36), (.56, .50))]
	# (the roof: felt on hoops, and the owner's colour along its ridge)
	def tilt(u, v): a = (np.asarray(u, 'f8') - .5) * math.pi * 1.06; y = -.10 + 1.12 * np.asarray(v, 'f8'); q = .035 * np.cos(np.asarray(v, 'f8') * math.tau * 3); R = .47 + q * .6; return np.stack([np.sin(a) * R * 1.02, y + 0 * a, 1.12 + np.cos(a) * (.66 + q)], -1)
	m.surf(tilt, 14, 14, lambda c: (of_hide(HIDELIGHT)(c), c.flat(), [c.lay('#4a3428', np.exp(-((np.mod(c.v * 3 + .5, 1) - .5) / .05) ** 2) * .6)], [c.lay(RUST, np.exp(-((np.abs(c.u - .5) - q) / .012) ** 4)) for q in (.34, .37)], [ramhorn(c, s * c.wide * .25, c.tall * (.5), .12, RUST, .026) for s in (-1, 1)], border(c, 'tb', .035, IVORY, 0)), 'hips', both=True, inside=felt('#8a6a44', 0), fine=1.0, rim=.02, off=(0, None, 1.1))
	m.surf(part_of(out_from(tilt, .016), (.38, .62), (-.02, 1.0)), 6, 14, P.cloth_(TEAM, 0, .7, more=lambda c: (border(c, 'lr', .022, BRONZE), [ramhorn(c, 0, c.tall * q, .06, '#f4f4f4', .014, .9) for q in (.2, .5, .8)])), 'hips', team=True, off=(0, None, 1.1), rim=.02, rims='lr', fine=1.1); m.surf(lambda u, v: np.stack([(np.asarray(u, 'f8') - .5) * .52, 1.05 + .02 * np.cos(np.asarray(u, 'f8') * 9), 1.62 - np.asarray(v, 'f8') * .74], -1), 5, 5, P.cloth_(RUST, 4, .8), 'hips', both=True, fine=.8, off=(0, 0, 1.2))
	# (the bow)
	k.m.poly([(.16, 1.10), (.16, 1.20), (-.60, 1.21), (-1.18, 1.18), (-1.22, 1.12), (-1.16, 1.07), (-.50, 1.02), (.10, 1.02)], .15, lambda c: (timber(c), [metal(c, BRONZE, c.cover(np.abs(c.x - q) - .030), dark=BRONZEDARK) for q in (-.02, -.40, -1.06)], c.lay('#3a2218', c.cover(np.abs(c.y - 1.205) - .010))), 'bow', at=(0, 0, 0), axes=((0, 1, 0), (0, 0, 1)), bevel=.016, fine=1.2)
	k.m.poly([(-.30, .72), (-.22, 1.04), (.22, 1.04), (.30, .72)], .22, timber, 'hips', at=(0, -.46, 0), axes=((1, 0, 0), (0, 0, 1)), bevel=.014, fine=.8); k.tube([(-.20, -.46, 1.05), (.20, -.46, 1.05)], [(0, .055), (1, .055)], lambda c: metal(c, BRONZE, dark=BRONZEDARK), 'hips', 9, 1, fine=.7)
	arm_ = [(.06, -.94, 1.12), (.42, -1.02, 1.15), (.78, -.90, 1.17), (1.02, -.66, 1.16), (1.10, -.56, 1.15)]
	k.tube(arm_, [(0, .075, .085), (.3, .066, .085), (.7, .044, .062), (.93, .026, .036), (1, .034, .040)], lambda c: (bone(c, '#a8916e'), c.lay('#5a3a2c', span(c.v, .6, .9) * .6), [c.lay('#3a221e', np.exp(-((np.mod(c.v * 13, 1) - .5) / .14) ** 2) * .55)], leather(c, RUST, span(c.v, .22, .20)), metal(c, BRONZE, np.exp(-((c.v - .24) / .025) ** 8), dark=BRONZEDARK), metal(c, BRONZE, span(c.v, .92, .94), dark=BRONZEDARK), c.lay(TURQ, np.exp(-((c.v - .60) / .022) ** 8))), 'horn.l', 9, 12, mirror=True, front=(0, 0, 1), fine=1.2)
	def string(p): t = np.clip(p[:, 0] / 1.06, 0, 1); return {'horn.l': t, 'slide': 1 - t}
	k.m.surf(tube([(1.06, -.58, 1.16), (.5, -.47, 1.18), (0, -.36, 1.205)], [(0, .013, .013), (1, .013, .013)], front=(0, 0, 1)), 5, 6, lambda c: cloth(c, IVORY, weave=0), string, mirror=True, fine=.6); k.tube([(0, -.28, 1.21), (0, -.44, 1.21)], [(0, .055, .03), (1, .045, .03)], lambda c: metal(c, BRONZE, dark=BRONZEDARK), 'slide', 7, 1, square=4, fine=.8)
	k.tube([(-.34, .02, 1.12), (.34, .02, 1.12)], [(0, .06), (.12, .06), (.14, .042), (.86, .042), (.88, .06), (1, .06)], lambda c: (wood(c, OAK), cloth(c, '#c8a468', span(np.abs(c.v - .5), .28, .26), weave=0), c.lay('#5a3c20', np.exp(-((np.mod(c.v * 34, 1) - .5) / .2) ** 2) * span(np.abs(c.v - .5), .28, .26) * .8)), 'bow', 8, [0, .12, .14, .5, .86, .88, 1], fine=.9); [k.tube([(.36 * s, .02 + a * dx, 1.12 + a * dz), (.36 * s, .02 - a * dx, 1.12 - a * dz)], [(0, .018), (1, .018)], lambda c: wood(c, PALE), 'bow', 5, 1, share='crank', fine=.5) for s in (-1, 1) for a, dx, dz in ((.17, 1, 0), (.17, 0, 1))]
	# (bolts in their rack, a skull of a ram before, what swings from it)
	for i, (x, z) in enumerate(((.50, .84), (.52, .94), (.50, 1.04))): k.tube([(x, -.70, z), (x, .10, z + .03)], [(0, .001), (.03, .035), (.12, .050), (.14, .020), (.84, .020), (.86, .055), (1, .05)], lambda c: (wood(c, PALE), metal(c, '#b8c0c8', span(c.v, .14, .13), dark='#4a5058'), c.lay(IVORY, span(c.v, .84, .86)), c.lay(RUST, np.exp(-((c.v - .93) / .02) ** 4))), 'hips', 6, [0, .03, .12, .14, .5, .84, .86, 1], mirror=True, share='bolt', fine=.9)
	class At: pass
	k.hd = At(); k.hd.at, k.hd.h = Vector((0, -1.0, .52)), .34
	def skull_(c): bone(c, '#c4b48e'); c.flat(); [c.lay('#2a1a1a', c.cover(np.hypot((c.x - s * c.wide * .13) * 1.3, c.y - c.tall * .36) - .042)) for s in (-1, 1)]; [c.lay('#2a1a1a', c.cover(np.hypot((c.x - s * c.wide * .035) * 2, c.y - c.tall * .86) - .026)) for s in (-1, 1)]; c.lay(TURQ, c.cover(np.abs(np.hypot(c.x, c.y - c.tall * .14) - .035) - .010)); c.lay(RUST, span(np.abs(c.x), .016, .010) * span(c.v, .20, .24) * span(c.v, .74, .70))
	k.tube([(0, -1.02, .98), (0, -1.12, .84), (0, -1.18, .62), (0, -1.16, .50)], [(0, .06, .05), (.25, .15, .10), (.6, .095, .085), (.92, .070, .060), (1, .01, .01)], skull_, 'hips', 12, 9, front=(0, -1, .1), fine=1.6); k.tube([(.09, -1.08, .90), (.30, -1.08, .98), (.44, -1.12, .84), (.38, -1.20, .68), (.26, -1.24, .72)], [(0, .062, .062), (.4, .055, .055), (.8, .030, .030), (1, .004, .004)], hornpaint, 'hips', 8, 14, mirror=True, front=(0, -1, 0), fine=1.1)
	for i, (x, y) in enumerate(((.50, -.92), (-.50, -.92), (.54, 1.0), (-.54, 1.0))): j = tuple(r.chain('lamp%d' % i, 'hips', [(x, y, .78), (x, y, .40)], stiff=.10, thick=0, weight=1.6)); trinkets.turned(k, (x, y, .70), [(-.10, .008), (-.02, .010), (.0, .045), (.03, .055), (.05, .05), (.14, .05), (.16, .058), (.19, .02), (.20, .001)] if y > 0 else [(-.10, .008), (.0, .010), (.02, .04), (.05, .06), (.14, .085), (.155, .09), (.16, .001)], (lambda c: (metal(c, BRONZE, dark=BRONZEDARK), c.lay('#ffd27a', span(np.abs(c.v - .64), .14, .11) * (np.abs(np.mod(c.u * 5, 1) - .5) < .36)), put(c, 'glow', .9, span(np.abs(c.v - .64), .14, .11) * (np.abs(np.mod(c.u * 5, 1) - .5) < .36)))) if y > 0 else (lambda c: (metal(c, BRONZE, dark=BRONZEDARK), c.lay('#201418', span(c.v, .94, .97)))), j, 9, share='lamp' if y > 0 else 'bell')
	k.tail('pennon', 'hips', [(0, .98, 1.86), (0, 1.22, 1.84), (0, 1.50, 1.78), (0, 1.78, 1.70)], .28, P.cloth_(TEAM, 2, .8, more=lambda c: ramhorn(c, 0, c.tall * .4, .06, '#f4f4f4', .014)), team=True, hem=P, front=(1, 0, 0), stiff=.10, curl=.03, tip=.7); k.tube([(0, .96, 1.70), (0, .96, 2.02)], [(0, .018), (1, .014)], lambda c: wood(c, PALE), 'hips', 5, 1, fine=.5)
	def fire(a, both):
		z = dict(hip=(0, 0, 0), hips=(0, 0, 0), bow=(0, 0, 0), slide=(0, 0, 0), **{'horn.l': (0, 0, 0), 'horn.r': (0, 0, 0)}, **both({'front': 0, 'back': 0}))
		# (the arms are drawn when it stands: they fly forward, and are wound back)
		def fn(t): return None
		return keys((0, z), (.22, {'bow': (-5, 0, 0), 'horn.l': (0, 0, 0), 'horn.r': (0, 0, 0), 'hips': (-1, 0, 0)}), (.36, {'bow': (-6, 0, 0), 'horn.l': (0, -7, 0), 'horn.r': (0, 7, 0)}), (.40, {'horn.l': (0, 30, 0), 'horn.r': (0, -30, 0), 'bow': (4, 0, 0), 'hip': (0, -.10, .03), 'hips': (-5, 0, 0), **both({'front': -16, 'back': -12})}), (.46, {'horn.l': (0, 20, 0), 'horn.r': (0, -20, 0), 'bow': (-3, 0, 0)}), (.52, {'horn.l': (0, 26, 0), 'horn.r': (0, -26, 0), 'hip': (0, -.13, 0), 'hips': (2, 0, 0)}), (.80, {'horn.l': (0, 24, 0), 'horn.r': (0, -24, 0), 'bow': (0, 0, 0), 'hips': (0, 0, 0)}), (1.35, {'horn.l': (0, 3, 0), 'horn.r': (0, -3, 0), 'hip': (0, -.02, 0)}), (1.5, z))
	def wreck(a, both):
		z = {'hip': (0, 0, 0), 'hips': (0, 0, 0), 'bow': (0, 0, 0), **{q + s: (0, 0, 0) for q in ('front', 'back', 'horn') for s in ('.l', '.r')}}; return keys((0, z), (.14, {'hip': (0, -.05, .08), 'hips': (-6, 0, 5), 'bow': (-14, 0, 0), 'horn.l': (0, 28, 0)}), (.46, {'hip': (.05, .02, -.26), 'hips': (9, 5, 14), 'bow': (20, 14, 10), 'front.l': (10, 0, 62), 'back.l': (0, 0, 26), 'horn.r': (0, -26, -30)}), (.58, {'hip': (.05, .02, -.22), 'hips': (6, 4, 11)}), (.76, {'hip': (.06, .02, -.29), 'hips': (8, 5, 13), 'bow': (26, 18, 14), 'front.l': (16, 0, 82), 'front.r': (-20, 0, -36), 'horn.l': (0, 20, 24)}), (1.7, {'front.r': (-22, 0, -42)}))
	for s, x in (('.l', 1), ('.r', -1)):
		written.strips(k, 'wainname' + s, 'hips', (.50 * x, .55, 1.22), (.50, .36, .58, .42, .30), .075, way=(.04 * x, 0, 0), spread=(0, .085, 0), front=(x, 0, 0), share='wain strip')
	ridden(k, .55)
	return k.done([], rolling(r, {'front': .36, 'back': .50}, far=2.545, fire=fire, wreck=wreck, long=1.5, hit=.40))


@person
def stormroc():
	"""The bird the weather belongs to: slate and ash, a crest of storm yellow, lightning asleep in the bars of its wings. It comes to whoever still knows its name"""
	k = Thing('stormroc', 2.6); m, r = k.m, k.rig; high = 1.95; SLATE, DEEP, BOLT, CREAM, BEAK = '#5d5c62', '#33313a', '#ffd98a', '#c9bfa9', '#b08a4c'
	r.put('hips', 'root', (0, 0, high), (0, -.4, high + .05)); r.put('neck', 'hips', (0, -.48, high + .12), (0, -.70, high + .30)); r.put('head', 'neck', (0, -.74, high + .34), (0, -1.15, high + .36)); r.put('rump', 'hips', (0, .34, high + .02), (0, .74, high)); r.put('hind', 'rump', (.06, .70, high), (.24, 1.45, high - .03), True)
	# (its legs: thighs in feather trousers, bare shanks, feet that open and shut)
	hx = .20; r.put('thigh', 'hips', (hx, .16, high - .16), (hx + .05, -.04, high - .52), True); r.put('shank', 'thigh', (hx + .05, -.04, high - .52), (hx + .06, .16, high - .88), True); r.put('talon', 'shank', (hx + .06, .16, high - .88), (hx + .06, .02, high - .92), True); r.put('toe', 'talon', (hx + .06, .04, high - .92), (hx + .06, -.16, high - 1.0), True)
	class At: pass
	k.hd = At(); k.hd.at, k.hd.h = Vector((0, 0, 0)), 1.0
	plume = lambda a, b, size=.10: lambda c: (feathers(c, a, b, size, dark=DEEP), c.lay('#e8f4ff', bump(c.u, 0 * c.u, .5, 0, .16, 1) * .10))
	def bodyp(c): feathers(c, SLATE, '#87868a', .11, dark=DEEP); a = np.abs(c.u - .5); on = span(a, .24, .30); feathers(c, CREAM, '#e2d8c2', .11, on, dark='#a8987c'); c.lay(DEEP, span(c.v, .16, .02) * .4)
	# (a body like a keel: deep in the breast, broad in the shoulder, thin where the tail begins)
	line = [(0, .82, high + .0), (0, .56, high + .02), (0, .22, high - .01), (0, -.14, high - .02), (0, -.42, high + .06), (0, -.64, high + .22), (0, -.80, high + .36)]; tab = [(0, .09, .055), (.16, .17, .12), (.36, .29, .27), (.54, .385, .38), (.70, .35, .37), (.86, .215, .235), (1, .155, .16)]; keel = lambda t_, v: .07 * np.exp(-((np.abs(t_) - math.pi) / .5) ** 2) * np.exp(-((v - .62) / .2) ** 2) + .05 * np.exp(-((np.abs(t_) - 1.2) / .5) ** 2) * np.exp(-((v - .62) / .16) ** 2)
	k.tube(line, tab, bodyp, ('rump', 'hips', 'neck'), 20, 16, fine=1.2, extra=keel)
	def headp(c): feathers(c, CREAM, '#ffffff', .07, dark='#b8a888'); a = np.abs(c.u - .5); c.lay(DEEP, np.exp(-((a - .16) / .055) ** 2) * span(c.v, .25, .40) * span(c.v, .85, .70)); [(c.lay(DEEP, bump(c.x, c.y, s * c.wide * .165, c.tall * .55, .10, .08) * .85), c.lay('#ffcf3a', c.cover(np.hypot(c.x - s * c.wide * .165, c.y - c.tall * .56) - .044)), c.lay('#140c10', c.cover(np.hypot(c.x - s * c.wide * .165, c.y - c.tall * .56) - .022)), c.lay('#ffffff', c.cover(np.hypot(c.x - s * c.wide * .155, c.y - c.tall * .53) - .008)), c.line([(s * c.wide * .10, c.tall * .66), (s * c.wide * .19, c.tall * .44)], .026, DEEP, .008, 1, (.2, .4))) for s in (-1, 1)]
	k.tube([(0, -.68, high + .27), (0, -.86, high + .43), (0, -1.05, high + .42), (0, -1.17, high + .35)], [(0, .16, .16), (.3, .205, .195), (.7, .172, .165), (1, .105, .10)], headp, 'head', 16, 10, front=((0, -.2, 1), (0, -.3, 1), (0, -.6, .8)), fine=1.9)
	k.lock([(.075, -.90, high + .60), (.150, -1.02, high + .565), (.135, -1.17, high + .475)], .070, lambda c: (feathers(c, SLATE, '#96949a', .05, dark=DEEP), c.lay(CREAM, span(c.v, .75, 1) * .6)), share='brow', flat=.45, lines=6, fine=1.4, front=(0, 0, 1), tip=.1)
	k.tube([(0, -1.05, high + .455), (0, -1.25, high + .44), (0, -1.39, high + .33), (0, -1.405, high + .17)], [(0, .108, .092), (.4, .086, .086), (.8, .044, .052), (1, .004, .004)], lambda c: (bone(c, BEAK), c.lay('#a85a18', span(c.v, .55, 1.0) * .7), c.lay('#fff0c0', bump(c.u, 0 * c.u, .5, 0, .08, 1) * .5), [c.lay('#3a1c10', c.cover(np.hypot(c.x - s * c.wide * .16, c.y - c.tall * .22) - .012)) for s in (-1, 1)]), 'head', 12, 9, front=((0, 0, 1), (0, -.5, 1), (0, -1, 0)), fine=1.5); k.tube([(0, -1.05, high + .31), (0, -1.19, high + .275), (0, -1.28, high + .25)], [(0, .085, .036), (.6, .055, .028), (1, .01, .01)], lambda c: bone(c, '#d88a28'), 'head', 9, 4, front=(0, 0, -1), fine=1.0)
	# (a ruff of long feathers round its throat, two deep)
	ruff = lambda c: (feathers(c, CREAM, '#ffffff', .09, dark='#b8a888'), c.lay(SLATE, span(c.v, .70, 1.0) * .85))
	for row, (v0, n, l, w) in enumerate(((.93, 11, .30, .072), (.83, 13, .36, .085))):
		at_ = lambda q, v: np.array([np.interp(v, np.linspace(0, 1, len(line)), [p[a] for p in line]) for a in range(3)])
		c0 = at_(0, v0); ax = unit(at_(0, v0 - .1) - c0); up_ = unit(np.cross(V(1, 0, 0), ax)); up_ = up_ if up_[2] > 0 else -up_; rw = np.interp(v0, [q[0] for q in tab], [q[1] for q in tab])
		for i in range(n): a = (i + .5 * row) / n * math.tau; o = V(1, 0, 0) * math.sin(a) + up_ * math.cos(a); p = c0 + o * rw * .92; k.lock([tuple(p), tuple(p + ax * l * .5 + o * .075), tuple(p + ax * l + o * .05)], w, ruff, mirror=False, share='ruff%d' % row, flat=.30, lines=5, sides=5, fine=1.1, front=tuple(o), tip=.12, bones=('neck', 'hips'))
	for i, (y, z, l, w) in enumerate(((-.94, .61, .46, .085), (-.84, .60, .60, .09), (-.72, .53, .54, .085))): k.lock([(.03 * (i - 1), y, high + z - .06), (.05 * (i - 1), y + .14, high + z + l * .45), (.08 * (i - 1), y + .40, high + z + l * .72)], w, lambda c: (feathers(c, SAFFRON, '#ffe08a', .06, dark=RUST), c.lay(RUST, span(c.v, .72, .9) * .8)), mirror=False, share='crest', flat=.28, lines=7, fine=1.4, front=(1, 0, 0), tip=.15)
	# (wings: long feathers, a white bar, a light in it)
	lead, trail = (.12, .20, .23, .23, .19, .14, .06), (.66, .70, .66, .62, .56, .46, .30); wing = pane((.20, -.16, high + .17), 1.62, lead, trail, .20, .10, .10, .055, 8); wingbones(r, wing, .55); r.lumps = [('hips', (0, .05, high), .34), ('hips', (0, -.32, high + .06), .34)]
	def top(c):
		n = 13; s, v = c.u, c.v; feathers(c, SLATE, '#7c7b80', .13, dark=DEEP); q = np.mod(v * n + .35 * (s - .5), 1); on = span(s, .40, .46); long = np.abs(q - .5) * 2; c.lay('#3d3a42', on); c.lay('#96949a', on * np.exp(-((q - .5) / .05) ** 2) * .8); c.lay(DEEP, on * span(long, .80, .98) * .95); c.high = c.high + .010 * (1 - long ** 2) * on; c.lay(DEEP, span(s, .78, 1.0) * .75 * on); c.lay(CREAM, span(np.abs(s - .52 - .05 * np.abs(q - .5)), .085, .060) * (long < .90)); z = np.abs(s - .52 - .035 * np.sin(v * 46) - .02 * np.sin(v * 113)); c.lay(BOLT, np.exp(-(z / .012) ** 2)); put(c, 'glow', .9, np.exp(-(z / .014) ** 2)); c.lay(CREAM, span(s, .09, .05)); c.lay(BRONZE, np.exp(-((s - .11) / .014) ** 2) * .9)
	k.m.surf(wing, 11, 18, top, wing.bones, mirror=True, both=True, inside=lambda c: (feathers(c, CREAM, '#ffffff', .15, dark='#9a8a74'), c.lay(SLATE, span(c.u, .62, .9) * .8), c.lay(DEEP, np.exp(-((np.mod(c.v * 13, 1) - 0) / .06) ** 2) * span(c.u, .4, .5) * .6)), fine=1.4, off=(.9, 0, 0))
	# (the arm in it: thick at the shoulder, to the wrist and on to nothing; a shoulder that rolls over the body)
	arm_ = [tuple(V(*wing.along(v)) + V(0, -.05, .01)) for v in (0, .2, .4, .6, .8, .97)]; arm_[0] = (.10, -.14, high + .17)
	k.tube(arm_, [(0, .19, .15), (.18, .165, .125), (.40, .115, .085), (.62, .090, .065), (.85, .055, .040), (1, .01, .01)], lambda c: (feathers(c, SLATE, '#96949a', .075, dark=DEEP), c.lay(CREAM, span(np.abs(c.u - .5), .26, .34) * .5)), lambda p: wing.bones(p), 10, 12, mirror=True, front=(0, 0, 1), fine=1.2, share='arm of wing')
	# (seven fingers of it, slotted, from straight out to straight back)
	quill = lambda c: (c.lay('#57555c', 1), c.lay('#7c7b80', span(c.v, .35, .0) * .8), c.lay('#37343c', span(c.v, .55, .95) * .8), c.lay('#aaa8a8', np.exp(-((np.mod(c.u * 2, 1) - .5) / .06) ** 2) * .9), c.lay('#37343c', (np.sin(c.v * 70 + np.abs(np.mod(c.u * 2, 1) - .5) * 14) > .7) * .22), c.lay(CREAM, bump(c.v, 0 * c.v, .24, 0, .05, 1) * .9))
	for i in range(7):
		q = i / 6; p = V(*wing(np.array(.30 + .62 * q), np.array(.97 - .20 * q ** 1.5))); a = math.radians(6 + 66 * q ** .9); d = V(math.cos(a), math.sin(a), .03); l = (.80, .92, .96, .92, .82, .70, .58)[i]; e = V(math.cos(a + .30), math.sin(a + .30), .10); k.lock([tuple(p - d * .16), tuple(p + d * l * .42 + V(0, 0, .02 - .004 * i)), tuple(p + d * l * .72 + e * l * .28)], .090, quill, wing.bones, share='quill', flat=.13, lines=7, sides=6, front=(0, 0, 1), fine=1.2, tip=.30)
	k.m.surf(out_from(part_of(wing, (.42, .90), (.30, .41)), .055), 12, 5, P.cloth_(TEAM, 0, .7, more=lambda c: (border(c, 'tb', .020, BRONZE), ramhorn(c, 0, c.tall * .5, .05, '#f4f4f4', .012))), wing.bones, mirror=True, team=True, fine=1.1, off=(.9, 0, high - 1), rim=.014, rims='lrtb')
	# (a tail of eleven long feathers, each its own, that spreads and shuts)
	pin = lambda c: (c.lay('#57555c', 1), c.lay('#aaa8a8', np.exp(-((np.mod(c.u * 2, 1) - .5) / .05) ** 2) * .8), c.lay('#37343c', (np.sin(c.v * 80 + np.abs(np.mod(c.u * 2, 1) - .5) * 14) > .7) * .22), c.lay(CREAM, np.exp(-((c.v - .74) / .075) ** 4)), c.lay('#37343c', span(c.v, .82, .88)), c.lay(BOLT, np.exp(-((c.v - .82) / .014) ** 2)), put(c, 'glow', .8, np.exp(-((c.v - .82) / .014) ** 2)))
	for i in range(6): a = i * .125 + .02; l = .98 - .035 * i; d = V(math.sin(a), math.cos(a), -.05); p = V(.018 * i, .62, high + .015 - .006 * i); k.lock([tuple(p), tuple(p + d * l * .5 + V(0, 0, .03)), tuple(p + d * l)], .088, pin, 'hind.l', share='pin', flat=.13, lines=7, sides=6, front=(0, 0, 1), fine=1.2, tip=.34)
	k.lock([(0, .40, high + .10), (0, .72, high + .09), (0, .98, high + .04)], .17, plume(SLATE, '#96949a', .08), 'rump', mirror=False, share='coverts', flat=.32, lines=6, fine=1.0, front=(0, 0, 1), tip=.2)
	F = (hx + .06, .16, high - .88); hide_ = lambda c: (scaled(c, BEAK, '#8a5018', '#ffd27a', .032), c.lay(SAFFRON, span(c.v, .5, 1) * .2))
	k.tube([(hx - .06, .22, high - .06), (hx + .02, .10, high - .26), (hx + .05, -.02, high - .46), (hx + .055, .02, high - .60)], [(0, .17, .21), (.35, .165, .20), (.70, .115, .135), (1, .075, .085)], lambda c: (feathers(c, CREAM, '#ffffff', .085, dark='#a8987c'), c.lay(SLATE, span(c.v, .25, 0) * .8)), ('hips', 'thigh.l', 'shank.l'), 11, 8, mirror=True, front=(0, -1, 0), fine=1.0, share='thigh')
	for i, (dx, dy) in enumerate(((.06, -.05), (-.05, .06), (.07, .07), (0, .11))): k.lock([(hx + .05 + dx * .6, dy * .6, high - .46), (hx + .05 + dx, .04 + dy, high - .58), (hx + .06 + dx * .9, .10 + dy, high - .70)], .055, plume(CREAM, '#ffffff', .06), ('shank.l',), share='trouser', flat=.4, lines=4, sides=5, front=(1, 0, 0), fine=.8, tip=.1)
	k.tube([(hx + .05, -.02, high - .50), (hx + .055, .07, high - .69), F], [(0, .055, .06), (.5, .046, .054), (.85, .050, .056), (1, .062, .062)], lambda c: (hide_(c), metal(c, BRONZE, np.exp(-((c.v - .72) / .09) ** 8), dark=BRONZEDARK)), ('shank.l', 'talon.l'), 9, 6, mirror=True, front=(0, -1, 0), fine=1.1, share='shank')
	for i, (a, l) in enumerate(((-.62, .23), (0, .28), (.62, .23), (math.pi, .19))):
		d = V(math.sin(a), -math.cos(a), 0); o = V(*F); at_ = ('talon.l',) if i == 3 else ('talon.l', 'toe.l')
		k.tube([tuple(o + V(0, 0, .02)), tuple(o + d * l * .45 + V(0, 0, .005)), tuple(o + d * l + V(0, 0, -.05))], [(0, .046, .050), (.35, .040, .044), (.7, .034, .036), (1, .036, .040)], hide_, at_, 7, 5, mirror=True, front=(0, 0, 1), fine=1.0, share='toe')
		e = o + d * l + V(0, 0, -.05); k.lock([tuple(e - d * .03), tuple(e + d * .075 + V(0, 0, -.005)), tuple(e + d * .105 + V(0, 0, -.12))], .036, lambda c: (bone(c, '#3a3038'), c.lay('#8a7a80', bump(c.u, 0 * c.u, .5, 0, .10, 1) * .7)), at_[-1:], share='claw', flat=1.0, lines=6, front=(0, 0, 1), fine=1.0)
	hug = out_from(tube(line, tab, (0, 0, 1), keel), .034); k.m.surf(part_of(hug, (0, 1), (.60, .67)), 24, 2, P.hide_('#6a3a2c', more=lambda c: (border(c, 'tb', .012, BRONZE), studs(c, [(a * c.wide, c.tall / 2) for a in np.linspace(-.46, .46, 17)], .016, TURQ))), ('hips', 'head'), rim=.014, rims='tb', off=(0, None, high + .1), fine=1.1)
	for i, (x, y) in enumerate(((.20, -.40), (0, -.46), (-.20, -.40))): trinkets.charms(k, 'bell%d' % i, (x, y, high - .28), [('bead', TURQ), ('bell', BRONZE)], .24, joints=1, weight=1.6, r=.010)
	[k.tail('ribbon.' + s, 'hips', [(x, -.30, high + .30), (x * 1.3, .02, high + .42), (x * 1.5, .42, high + .40), (x * 1.6, .86, high + .30)], .13, P.cloth_(TEAM, 2, .8), team=True, hem=P, front=(0, 0, 1), stiff=.07, curl=.03, drop=.3) for s, x in (('l', .15), ('r', -.15))]
	ridden(k, .30)
	return k.done([], winged(r, high))


@person
def galesinger():
	"""She calls it by name and it comes: a robe the grey of a sky before rain, a kite for a crown sewn from the strips of a whole clan; she is the last of it"""
	k = Kin('galesinger', .96, .96, True, bulk=.75, waist=.92, hips=1.06, shin=.43, thigh=.43, shoulder=.208); m, r = k.m, k.rig; hp, ch, nk = k.hp, k.ch, k.nk; SKY, CLOUD, NAVY = '#7d746a', '#b8ab92', '#4e4540'
	puff = lambda c, y=.75, s=.05: [c.line([(x0 * c.wide + math.cos(a) * s * (1 - a / 9) , c.tall * y + math.sin(a) * s * (1 - a / 9)) for a in np.linspace(0, 6.4, 16)], .012, CLOUD, .002, .9, (.1, .3), 2) for x0 in (-.34, -.12, .12, .34)]
	k.trunk(lambda c: (cloth(c, SKY, shade=.5), c.front((0, 0, 0), both=True), c.shape([(0, nk + .02), (.09, nk + .02), (.055, ch + .14), (0, ch + .06)], '#b97a58'), named_neck(c, nk, ch), ribbon(c, [(.10, nk + .02), (.062, ch + .13), (0, ch + .04), (.10, ch - .06), (.2, ch - .08)], .022, CLOUD, 0)), 1.2)
	k.robe(P, hp + .07, .06, (.330, .310), P.cloth_(SKY, 7, 1.1, more=lambda c: (c.lay(CLOUD, span(c.v, .62, 1.05) * .85), puff(c, .60, .055), puff(c, .84, .04))), folds=7, fold_=.036, fine=1.4, hem=False, rip=.10)
	k.robe(P, hp + .085, hp - .22, (.285, .260), P.cloth_(CLOUD, 5, .8, more=lambda c: c.lay(SKY, span(c.v, .5, 0) * .5)), folds=5, fold_=.03, name='over', down=5, open_=.16, hem=False, rip=.12)
	k.belt(P.cloth_(NAVY, 0, more=lambda c: (border(c, 'tb', .008, BRONZE), [c.dab(a * c.wide, c.tall * .5, .010, .010, SAFFRON, 1) for a in np.linspace(-.4, .4, 7)])), high=.13, by=.024); k.tail('bow.l', 'hips', [(.07, .16, hp + .06), (.14, .26, hp - .10), (.18, .34, hp - .42), (.20, .40, hp - .76)], .13, P.cloth_(TEAM, 2, .8), team=True, hem=P, front=(0, 1, 0), mirror=True, stiff=.05, curl=.03)
	k.arm(lambda c: cloth(c, SKY), .96, (0, .6)); k.sleeve(P.cloth_(SKY, 6, .9, more=lambda c: (c.lay(CLOUD, span(c.v, .55, 1.0) * .9), puff(c, .55, .03))), .275, .078, 1.02, .10, pal=P, inside=P.cloth_(NAVY, 3)); k.fist(lambda c: hand(c, '#c98460'), 1.0); k.foot(lambda c: cloth(c, NAVY), .95, fine=.4)
	hd = k.head(dict(skin='#cc8a64', red='#c2503f', dark='#5a2a24', brow='#3a2430', iris='#b89a5a', lip='#a8403c', lash='#1c1018', eye=1.10, frown=-.2, thick=.8, light='#fff0dc', under=brow_marks, bags=.4), .252, nose=.95, cheek=1.1, chin=.95, jaw=.94)
	hair = lambda c: strands(c, '#a39a8e', '#e0d8c8', 14); k.cap(hair, [(0, .86), (.14, .80), (.21, .52), (.30, .30), (.5, .05), (1, -.05)], .09, 1.04, fine=1.4)
	k.braid('plait', [(.30, .06, .30), (.42, .06, -.10), (.44, -.10, -.80), (.40, -.18, -1.50)], .10, '#968c80', '#d8d0c0', PAINT, mirror=True)
	# (the kite)
	c0 = V(*k.H(0, .10, 1.10)); h = hd.h; kite = [(0, 1.35), (1.45, .45), (0, -.42), (-1.45, .45)]
	def kitep(c): written.named(line=.020)(c); c.flat(); d = -within(c.x, c.y, c.outline); c.lay(CLOUD, c.cover(np.abs(c.x) * .8 + np.abs(c.y - .45 * h) - .42 * h)); c.lay(NAVY, c.cover(np.abs(c.x) * .8 + np.abs(c.y - .45 * h) - .24 * h)); c.lay(SAFFRON, c.cover(np.hypot(c.x, c.y - .45 * h) - .10 * h)); c.lay(RUST, c.cover(np.abs(c.x) * .8 + np.abs(c.y - .45 * h) - .60 * h) * (1 - c.cover(np.abs(c.x) * .8 + np.abs(c.y - .45 * h) - .52 * h))); trim(c, d, .018, BRONZE)
	m.poly([(x * h, z * h) for x, z in kite], .034, kitep, 'head', at=tuple(c0), axes=((1, 0, 0), (0, .50, .866)), ridge=.05, bevel=.010, fine=1.4, spine=[(0, 1.2 * h), (0, -.3 * h)])
	for s in (-1, 1): p = c0 + V(1.42 * h * s, .45 * h * .5, .45 * h * .866); jn = 'kite.' + ('l' if s > 0 else 'r'); k.tail(jn, 'head', [tuple(p), tuple(p + V(.05 * s, .10, -.14)), tuple(p + V(.09 * s, .20, -.38)), tuple(p + V(.10 * s, .28, -.66))], .062, P.cloth_(RUST if s > 0 else NAVY, 1, .6), front=(1, 0, 0), stiff=.05, curl=.02)
	lo = k.beads([CLOUD, TURQ, CLOUD, SAFFRON], .15, .013, .026); k.pendant(lo, lambda c: (metal(c, BRONZE, dark=BRONZEDARK), c.lay(TURQ, bump(c.u, c.v, .5, .5, .6, .16))), .036)
	k.charms('feathers', k.spot(.95, hp + .06, .05), [('bead', TURQ), ('feather', CLOUD), ('feather', '#6a564a')], .34); k.scrolls(-1.05, CLOUD, BRONZE, r=.026, long=.22); k.charms('bells', k.spot(-.55, hp + .06, .05), [('bead', SAFFRON), ('bell', BRONZE), ('bell', BRONZE)], .26)
	# (a scarf that the wind holds up behind her)
	k.tail('gale', 'chest', [(-.16, .10, nk - .02), (-.34, .34, nk + .18), (-.10, .62, nk + .34), (.30, .72, nk + .22), (.62, .80, nk + .02)], .20, P.cloth_(TEAM, 2, .8, more=lambda c: puff(c, .6, .02)), team=True, hem=P, front=(0, 1, .3), stiff=.16, curl=.03, down=12, drop=0)
	hip_names(k, (('.l', .45), ('.r', -.55)), (.62, .48, .54), .056)
	own_band(k)
	ridden(k)
	return k.done([('gale_fan', 'handslot.r')], clips.caster(r))


@person
def stormshepherd():
	"""Torrun, head of the herds: a hard man under great horns and whole fleeces. The names of his dead are written on his right arm, up to the shoulder. There is no room left"""
	k = Kin('stormshepherd', 1.24, 1.24, belly=.015, chest=1.10, neck=1.2, ankle=.12, shin=.42, thigh=.42, shoulder=.315, collar=.12, upper=.335, fore=.305, hand=.188, foot=.25, head=.275, hipwide=.14, size=HERO); m, r = k.m, k.rig; hp, ch, nk = k.hp, k.ch, k.nk; h = k.strings('coat', hp + .05, .32, sides='fblr'); TN = '#98684c'
	def chest(c): skin(c, TN, RED); steppe.lived(c, .9, .1); c.lay('#54443b', span(c.place[..., 2], hp + .015, hp - .005)); c.front((0, 0, 0), both=True); [c.lay(a, bump(c.x, c.y, *b) * p) for a, b, p in (('#e0a274', (.10, ch + .17, .075, .045), .6), (DK, (.105, ch + .09, .10, .013), .8), (DK, (0, ch + .13, .010, .09), .7), ('#e0a274', (.05, ch + .03, .035, .028), .45), (DK, (.0, ch - .02, .010, .10), .6), (DK, (.05, ch - .005, .06, .008), .55), ('#e0a274', (.05, ch - .04, .035, .025), .4))]; bars(c, .115, ch + .17, .085, .17, much=.85)
	k.trunk(chest, 1.8); k.over(lambda u: ch - .03 - .03 * np.exp(-(u / .25) ** 2), hp + .06, .022, lambda c: (scales(c, size=.040), border(c, 't', .022, RUST, 0), stitches(c, [(-c.wide * .5, .011), (c.wide * .5, .011)], IVORY)), 8, 4, 1.4, .016)
	k.belt(P.hide_(more=lambda c: (border(c, 'tb', .013, SAFFRON, .1), gem(c, -c.wide / 2 + .001, c.tall / 2, .052, .046, TURQ, BRONZE, .018), studs(c, [(c.wide * (a - .5), c.tall / 2) for a in (.32, .5, .68, .86)], .019, BRONZE))), high=.11, by=.034)
	k.flap(P, math.pi, 1.3, .32, h['b'], of_hide(HIDE), team=False, hem=False, rip=.14, name='back'); fl = of_fur('#74583f', '#bfa27a', .040); k.hip(fl, .98, .36, .22, lambda s: 1 - .06 * np.abs(np.cos(s * 8)), share='pelt', narrow=.85); k.hip(fl, 2.0, .34, .22, lambda s: 1 - .06 * np.abs(np.cos(s * 8)), share='pelt', narrow=.85)
	k.arm(lambda c: (steppe.bare(TN)(c), names_on_skin(c, span(c.v, .12, .16) * span(c.v, .57, .54), .024)), 1.24, fine=1.6, bulge=.88); bindings(k, 'arm', (.16, .52), of_rags('#8b7e6a'), 1.28, turns=5, side='l'); k.cuff(P.plated('tb', .020, more=lambda c: ramhorn(c, 0, c.tall * .55, .036, RUST, .011)), (.55, .98), 1.36, by=.014, flare=.026, end=.008, fine=1.5, rim=.014); k.fist(lambda c: (hand(c, TN), P.hide_()(c, ) if 0 else None), 1.24)
	k.shoulder(P.plated('lrtb', .028, rivets=9, more=lambda c: (metal(c, BRONZE, span(c.edge('lrtb'), .0, .01), 1, .8, BRONZEDARK, sheen=1), ramhorn(c, 0, c.tall * .46, .085, BRONZEDARK, .022), gem(c, 0, c.tall * .30, .022, .024, TURQ, BRONZE, .008)), high=.009), 1.26, low=lambda s: 1.04 - .08 * s ** 2, fine=2.0, rim=.026, us=11); k.lame(lambda c: (scales(c, size=.04), border(c, 'lrb', .018, RUST, 0)), .02, 1.30, share='lam'); k.lame(lambda c: scales(c), .11, 1.20, share='lam')
	k.over(lambda u: nk + .010 - .050 * np.cos(u * math.pi), lambda u: nk - .15 - .03 * np.abs(np.cos(u * 8 * math.pi)), lambda u, v: .034 + .070 * np.sin(np.clip(v * 1.1, 0, 1) * math.pi) ** .8 + .02 * v, of_fur('#8f7f69', '#d2c4a8', .044), 11, 4, 1.4, .020, bones=('chest', 'neck'))
	k.leg(P.cloth_(INKW, 0, more=lambda c: creases(c, (.3, .5, .6), INKW)), 1.30, (0, .64), .14); boots(k, 1.36)
	hd, hair = hero(k, .278)
	hair.roots(.045); hair.strands(14); hair.hang((.40, .74, 1.0, -.74, -.40), lambda a: -.40 - .35 * a)
	hair.fall((-.06, -.02, .03, .08), .97, lambda a: .80, .085, out=.0, by=.05)
	hair.back((-.16, -.10, -.04, .02, .08, .14), .090, to=(.80, .30), long=-.70)
	hair.fall((.36, .43, -.36, -.43), .70, lambda a: -.20 - .7 * a, .082, jitter=1.3, out=.04)
	hair.fall((.54, .68, .84, 1.0, -.54, -.68, -.84), .74, -.72, .115, out=.09)
	beard = r.chain('beard', 'jaw', [k.H(0, -.40, .04), k.H(0, -.70, -.26), k.H(0, -.70, -.80)], stiff=.30, thick=0.0)
	hair.chains.append(Chain(beard, [(0, -.40, .04), (0, -.70, -.26), (0, -.70, -.80)], 'jaw'))
	hair.beard(.80, tuple(beard) + ('jaw',), wide=.40, point=.50, thick=.085, jaw=.46, start=.28, curl=.026, seed=5, out=.24)
	hair.tache(.30, .26, .050, many=3, out=.01)
	for s in (1, -1): bound(k, (s * .13, -.73, -.46), .075, beard[1], BRONZE, TURQ)
	circlet(k, (.395, .455), .690, .125, '#8f8372', BRONZEDARK, '#c9bba0', BONE, .062, knots=16)
	ram(k, (.30, .14, .98), .56, .200, .72, .62, 1.6, -.10)
	k.cape(P, .14, (.27, .54), (.185, .44), lambda c: (of_hide('#63493a')(c), drape(c, '#63493a', 4, deep=.8), c.flat(), [steppe.hand(c, c.wide * a, c.tall * q, .085, PAINT, .8, lean) for a, q, lean in ((-.30, .40, .3), (.08, .62, -.2), (.34, .36, .1))], frayed(c, .06, HIDEDARK)), team=False, hem=lambda s: .05 * np.abs(np.cos(s * 9)), down=10, fold_=.028, trimmed=False)
	k.gourd(1.3, .076, HIDE, CORD)
	k.charms('horn', k.spot(-.85, k.hp + .08, .14), [('bead', BONE), ('tooth', BONE), ('tooth', BONE)], .36, weight=1.5)
	steppe.blanket(k, .14, (.27, .54), (.185, .44), ((-.22, .52, .12, .3), (.16, .40, .12, -.2), (.02, .74, .11, .1)))
	name_mantle(k, ((.92, .70, .82), (.78, .96, .66)), back=.300)
	hip_names(k, (('.l', .55), ('.r', -.68)), (.54, .40, .48), .066)
	own_band(k, '.l', .10, .102)
	arm_names(k, '.r', (.34, .25), team=0, low=.24, wide=.050, r=.094)
	plumes(k, (.30, k.yn + .10, nk + .06), ((.5, .5, .9), (.8, .6, .6), (.2, .7, .9), (.6, .8, .75)), .66, .115, team=(0, 2))
	k.braid('plait', [(.32, .10, .30), (.46, .04, -.10), (.50, -.16, -.70), (.46, -.28, -1.25)], .115, '#3f2a22', '#8a6448', CORD, mirror=True)
	ridden(k)
	return k.done([('storm_crook', 'handslot.r')], clips.caster(r))


@person
def skyquiver():
	"""The best shot on the plateau, and she would rather it were never needed: Ilka, under a falcon of horn and iron, a mantle of wings, and on every arrow a name that somebody is owed"""
	k = Kin('skyquiver', 1.00, 1.0, True, waist=.88, ankle=.11, shin=.47, thigh=.46, shoulder=.215, upper=.295, fore=.27, hand=.146, foot=.20, neck=.99, size=HERO); m, r = k.m, k.rig; hp, ch, nk = k.hp, k.ch, k.nk; h = k.strings('coat', hp + .05, .42, sides='fblr'); SK = '#a87258'; BLUE = '#6d5745'
	quill = lambda c, a=IVORY, b=ILKADARK: (feathers(c, a, b, .055), c.lay(b, span(c.v, .72, .84) * .85), c.lay(SAFFRON, np.exp(-((c.v - .70) / .02) ** 4) * .9))
	def vest(c): felt(BLUE, 0)(c); c.front((0, 0, 0), both=True); ribbon(c, [(.015, nk - .02), (.09, ch + .14), (.06, ch - .02), (.02, hp)], .018, SAFFRON, .2, .005); ramhorn(c, 0, ch + .10, .060, IVORY, .012); [c.line([(-.0, z), (.035, z + .014)], .007, IVORY, .003, .95) for z in np.linspace(hp + .06, ch + .02, 6)]; skin(c, SK, RED, c.cover(within(c.x, c.y, [(-.01, nk + .1), (.10, nk + .05), (.045, ch + .20), (0, ch + .17), (-.01, ch + .17)])))
	k.trunk(vest, 1.7)
	k.belt(P.hide_(more=lambda c: (border(c, 'tb', .008, SAFFRON, .1), gem(c, -c.wide / 2 + .001, c.tall / 2, .030, .028, TURQ, BRONZE, .010), studs(c, [(c.wide * (a - .5), c.tall / 2) for a in (.3, .45, .6, .75, .9)], .009, BRONZE))), high=.070, by=.022)
	k.flap(P, math.pi, 1.0, .30, h['b'], P.cloth_(BLUE, 4, .8, more=lambda c: c.lay(IVORY, span(c.v, .60, .90) * .75)), team=False, point=.10, name='back')
	plume = lambda c: (quill(c), c.flat(), c.line([(0, 0), (0, c.tall)], .006, '#a08058', .002, .7)); [k.hip(plume, a, l, .15, lambda s: 1.16 - .46 * np.abs(s) ** 1.4, share='plume', by=.04) for a, l in ((.92, .34), (1.50, .38), (2.15, .34))]
	k.arm(lambda c: (steppe.bare(SK)(c), c.flat(), [c.lay(PAINT, np.exp(-((c.v - q) / .010) ** 6) * .85) for q in (.24, .28)]), .80, (0, 1), fine=1.4, bulge=.9); k.cuff(lambda c: (felt(RUST, 0)(c), border(c, 'tb', .013, SAFFRON, .1), [c.line([(-c.wide * .16, c.tall * q), (c.wide * .16, c.tall * (q + .10))], .008, IVORY, .003, .95, smooth=0) for q in np.linspace(.12, .78, 6)]), (.52, .98), 1.0, by=.012, flare=.020); k.fist(lambda c: hand(c, SK), 1.0)
	k.leg(P.cloth_('#5a4c44', 0, more=lambda c: creases(c, (.3, .5, .6), '#5a4c44')), .98, (0, .64), .05); boots(k, 1.0, .46)
	k.shoulder(lambda c: (scales(c), c.flat(), border(c, 'lrb', .012, SAFFRON, .2), ramhorn(c, 0, c.tall * .46, .046, IVORY, .010)), .86, low=lambda s: 1.10 - .22 * s ** 2, up=1.05)
	# (wings, whole ones, at her shoulders: her mantle)
	yy = k.yn; k.wing('mantle', [(.11, yy + .13, nk + .02), (.25, yy + .20, nk - .08), (.33, yy + .28, nk - .42), (.29, yy + .34, nk - .92)], (.85, .35, -.12), (.06, .11, .13, .12, .08, .02), (.05, .12, .16, .16, .12, .02), lambda c: (feathers(c, IVORY, BLUE, .075), c.lay(ILKADARK, span(c.v, .55, .98) * .85), c.flat(), [c.line([(c.wide * a, c.tall * .30), (c.wide * a * 1.15, c.tall * .98)], .007, IVORY, .003, .6, (.3, .3)) for a in np.linspace(-.40, .40, 7)], [c.lay(SAFFRON, np.exp(-((c.v - q) / .018) ** 4) * .85) for q in (.46, .52)]), felt('#8f7f69', 2), bulge=.055, fine=1.5, across=8)
	k.over(lambda u: nk + .050, lambda u: nk - .09 - .02 * np.abs(np.cos(u * 9 * math.pi)), lambda u, v: .026 + .050 * np.sin(np.clip(v * 1.1, 0, 1) * math.pi) ** .8, lambda c: feathers(c, IVORY, SAFFRON, .040), 11, 4, 1.4, .014, bones=('chest', 'neck'))
	hd, hair = hero(k, .244)
	hair.roots(.036); hair.strands(12); hair.hang((.28, -.28), .0, start=.60, by=.04, links=2, name='fringe')
	hair.fall((.17, .215, .255, .30, .36, -.17, -.215, -.255, -.30, -.36), .84, lambda a: .36 - 1.2 * (a - .17), .048, out=.012, by=.035)
	k.braid('plait', [(0, .44, .50), (0, .56, .0), (0, .62, -.8), (0, .56, -1.7), (0, .60, -2.3)], .125, '#2a1d24', '#8a6050', CORD, joints=4)
	k.braid('side', [(.31, -.14, .40), (.36, -.16, .0), (.36, -.18, -.50), (.32, -.16, -.95)], .062, '#2a1d24', '#8a6050', PAINT, mirror=True)
	# (her helm: a falcon stooping. Its beak over her brow, its wings laid back along her head)
	vane = lambda c: (cloth(c, '#b3a284', weave=0, shade=.35), c.lay(BLUE, span(c.v, .46, .58)), c.lay(ILKADARK, span(c.v, .80, .88)), c.lay(SAFFRON, np.exp(-((c.v - .50) / .025) ** 4)), c.lay('#8a6a4a', np.exp(-((np.mod(c.u * 2, 1) - .5) / .035) ** 2) * .9), c.lay((.72, .66, .66), np.exp(-((np.mod(c.v * 15 - np.abs(np.mod(c.u * 2, 1) - .5) * 1.6, 1) - .5) / .13) ** 2) * .45, 'times'))
	for i, (z, up, l, w) in enumerate(((.98, 1.02, 1.70, .20), (.84, .66, 1.62, .19), (.70, .32, 1.40, .17), (.58, .04, 1.10, .14))): k.lock([(.34 + .02 * i, -.10, z), (.52 + .03 * i, .10 + l * .30, z + up * .42), (.60 + .04 * i, .10 + l * .68, z + up * .80), (.56 + .05 * i, .10 + l, z + up)], w, vane, share='vane', flat=.18, front=(1, 0, .1), sides=6, lines=7, fine=1.3, tip=.10)
	helm = lambda c: (metal(c, ILKADARK, much=.7, dark='#2e2828'), c.flat(), [c.line([(c.wide * a, c.tall * .05), (c.wide * a * .8, c.tall * .92)], .009, BRONZE, .003, .9, (.3, .3)) for a in np.linspace(-.44, .44, 7)], border(c, 'b', .012, BRONZE))
	k.cap(helm, [(0, .90), (.12, .86), (.20, .74), (.30, .62), (.45, .46), (1, .38)], .118, 1.06, fine=1.5, back=.08, vs=np.linspace(0, 1, 13)); k.lock([(0, -.28, 1.12), (0, -.54, 1.04), (0, -.68, .84), (0, -.64, .72)], .15, lambda c: (bone(c, '#a8916e'), c.lay('#3a2418', span(c.v, .70, .95) * .9), c.lay('#fff0c0', np.exp(-((c.u - .0) / .05) ** 2) * .5)), mirror=False, share='bill', flat=.75, sides=8, lines=6, fine=1.3)
	egg(k, (.27, -.38, .98), (.052, .040, .060), lambda c: (c.lay('#d8a02c', 1), c.lay('#1a1016', bump(c.u, c.v, .5, .5, .10, .22)), c.lay(BRONZEDARK, span(np.minimum(c.v, 1 - c.v), .16, .08)), put(c, 'glow', .5, 1)), 'head', us=8, vs=6, share='falcon eye')
	for x, s in ((.36, 'l'), (-.36, 'r')): trinkets.charms(k, 'ear.' + s, k.H(x, .02, .66), [('bead', TURQ), ('feather', IVORY), ('feather', SAFFRON)], .24, parent='head', joints=2, weight=.7)
	own_band(k, low=.13, r=.072)
	hip_names(k, (('.l', .55), ('.r', -.70)), (.44, .33), .050)
	plumes(k, k.H(.05, .40, 1.02), ((.10, .85, .55), (.25, .85, .35), (.02, .9, .30)), .46, .070, 'head', team=(0, 2))
	written.strips(k, 'ilkaname', 'chest', (-.10, k.yn + .16, nk - .06), (.66, .52), .058, way=(-.05, .20, 0), spread=(.05, 0, 0), front=(0, 1, 0), share='mantle strip')
	ridden(k)
	return k.done([('eagle_bow', 'handslot.l'), ('kite_quiver', 'backslot')], clips.archer(r))


@person
def herdfather():
	"""Bram, older than the paths, keeper of the graves: a man to the belt and a yak from there. In his antlers hang the bells of herds that are gone, and the names of those who have nobody else to carry them"""
	import many
	k = Kin('herdfather', 1.30, 1.28, chest=1.10, belly=.020, neck=1.2, ankle=.16, shin=.50, thigh=.50, shoulder=.325, collar=.12, upper=.345, fore=.315, hand=.195, head=.285, stoop=.07, size=HERO); m, r = k.m, k.rig; hp, ch, nk = k.hp, k.ch, k.nk; TN, COAT, COATL = '#9a6448', '#5f483a', '#a88c6a'; y0 = k.yn
	extra(r, 'barrel', 'hips', (0, .42, hp - .06), (0, .95, hp - .04)); extra(r, 'rump', 'barrel', (0, .95, hp - .04), (0, 1.35, hp - .10))
	many.limb(r, 'fore', 'hips', (.225, .10, hp - .22), (.245, .02, .62), (.245, .10, .15), (.245, -.02, .03), (.05, -1, 0)); many.limb(r, 'hind', 'rump', (.215, 1.12, hp - .16), (.250, 1.32, .60), (.250, 1.20, .15), (.250, 1.08, .03), (.05, 1, 0))
	def coat(c, on=None): fur(c, COAT, COATL, on, .060); c.lay('#33201c', span(noise(*metres(c), .20, c.seed, 3), .5, .85) * .45 * full(c, on))
	def bare_(c): skin(c, TN, RED); steppe.lived(c, .9); c.front((0, 0, 0), both=True); [c.lay(a, bump(c.x, c.y, *b) * p) for a, b, p in (('#d8986a', (.10, ch + .17, .075, .045), .6), (DK, (.105, ch + .09, .10, .013), .8), (DK, (0, ch + .13, .010, .09), .7), ('#d8986a', (.05, ch + .03, .035, .028), .45), (DK, (.0, ch - .02, .010, .10), .6), (DK, (.05, ch - .005, .06, .008), .55))]; [c.line([(.02, ch + .22 - i * .03), (.09, ch + .235 - i * .03), (.16, ch + .205 - i * .035)], .013, IVORY, .002, .9, (.1, .3)) for i in range(3)]; coat(c, span(c.y, hp + .12, hp + .02))
	k.trunk(bare_, 1.8)
	# (the beast)
	line = [(0, -.13, hp + .05), (0, .06, hp - .06), (0, .42, hp - .10), (0, .85, hp - .07), (0, 1.22, hp - .10), (0, 1.42, hp - .20)]; tab = [(0, .16, .13), (.12, .30, .30), (.30, .36, .37), (.52, .37, .35), (.74, .345, .34), (.92, .22, .24), (1, .03, .03)]; bb = ('hips', 'barrel', 'rump')
	k.tube(line, tab, lambda c: (coat(c), c.lay(COATL, np.exp(-((c.u - .0) / .10) ** 2) * .35)), bb, 18, 16, front=(0, 0, 1), fine=1.1)
	hairy = lambda c: (strands(c, COAT, '#b79b78', 16), c.lay('#2c1a18', span(c.v, .25, 0) * .6), c.lay('#c8b08c', span(c.v, .70, 1.0) * .45))
	for i, (y, w, l) in enumerate(((.10, .44, .52), (.46, .46, .58), (.82, .46, .56), (1.14, .40, .50))): j = trinkets.swing(k, 'fringe%d.l' % i, (.32, y, hp - .20), l, parent=('hips', 'barrel', 'barrel', 'rump')[i], stiff=.22, weight=1.2); trinkets.swing(k, 'fringe%d.r' % i, (-.32, y, hp - .20), l, parent=('hips', 'barrel', 'barrel', 'rump')[i], stiff=.22, weight=1.2); m.surf(plate([(.30, y, hp + .03), (.395, y + .01, hp - .20), (.40, y + .02, hp - .20 - l * .55), (.36, y + .03, hp - .20 - l)], [(1, 0, .6), (1, 0, 0), (1, 0, 0), (1, 0, -.1)], (w * .8, w * 1.05, w * .9, w * .45), (.03, .06, .05, .02), low=lambda s: 1 - .10 * np.abs(np.cos(s * 6))), 7, 6, hairy, (tuple(j) if isinstance(j, (list, tuple)) else (j,)) + bb, mirror=True, both=True, share='fringe', fine=1.0)
	for n, hip, knee, foot, w in (('fore', (.225, .10, hp - .22), (.245, .02, .62), (.245, .10, .15), .150), ('hind', (.215, 1.10, hp - .18), (.250, 1.32, .60), (.250, 1.20, .15), .200)):
		mid = tuple((a + b) / 2 + (0, -.03 if n == 'fore' else -.07, 0)[i] for i, (a, b) in enumerate(zip(hip, knee))); bones = tuple(n + q + '.l' for q in 'udf')
		k.tube([hip, mid, knee, tuple((a + b) / 2 for a, b in zip(knee, foot)), foot], [(0, w, w * 1.25), (.24, w * .92, w * 1.15), (.46, .098, .112), (.60, .080, .088), (.80, .070, .076), (.93, .105, .115), (1, .110, .125)], lambda c: (coat(c), c.lay(COATL, span(c.v, .74, .95) * .75)), bones, 10, 12, mirror=True, front=(0, -1, 0), fine=1.0, share='leg ' + n)
		k.tube([(foot[0], foot[1] - .01, .17), (foot[0], foot[1] - .03, .09), (foot[0], foot[1] - .06, .0)], [(0, .080, .085), (.3, .092, .105), (.9, .106, .128), (1, .104, .126)], lambda c: (c.lay('#3a2c2c', 1), c.lay('#a08a70', bump(c.u, c.v, .42, .4, .10, .3) * .7), c.lay('#140c0c', np.exp(-((c.u - .5) / .03) ** 2) * span(c.v, .2, .5))), (n + 'f.l',), 10, 3, mirror=True, front=(0, -1, 0), fine=.9, share='hoof')
	k.tail('tail', 'rump', [(0, 1.36, hp - .08), (0, 1.56, hp - .12), (0, 1.64, hp - .44), (0, 1.58, hp - .84)], .26, hairy, front=(0, 1, .2), curl=.05, stiff=.10, fine=1.0)
	# (his saddle cloth, the owner's; a belt over where he changes)
	hug = out_from(tube(line, tab, (0, 0, 1)), .035); m.surf(part_of(hug, (.17, .83), (.34, .70)), 18, 7, lambda c: (own_cloth(c), c.flat(), border(c, 'lrtb', .030, TEAMDARK, .5), [steppe.hand(c, a * c.wide, c.tall * q, .085, '#ececec', .8, lean) for a, q, lean in ((-.30, .40, .2), (-.18, .66, -.1), (.30, .42, -.25), (.17, .64, .1))]), bb, both=True, team=True, off=(0, None, hp - .1), fine=1.3)
	for i, y in enumerate((.52, .84)): trinkets.charms(k, 'tassel%d.l' % i, (.41, y, hp - .26), [('bead', TURQ), ('bell', BRONZE), ('feather', IVORY)], .34, parent='barrel', joints=2, weight=1.2, r=.009); trinkets.charms(k, 'tassel%d.r' % i, (-.41, y, hp - .26), [('bead', TURQ), ('bell', BRONZE), ('feather', IVORY)], .34, parent='barrel', joints=2, weight=1.2, r=.009)
	k.belt(P.hide_(more=lambda c: (border(c, 'tb', .014, SAFFRON, .1), gem(c, -c.wide / 2 + .001, c.tall / 2, .060, .052, TURQ, BRONZE, .020), studs(c, [(c.wide * (a - .5), c.tall / 2) for a in (.32, .5, .68, .86)], .020, BRONZE))), z=hp + .13, high=.12, by=.034)
	k.arm(lambda c: (bare(c, TN), c.flat(), [c.lay(PAINT, np.exp(-((c.v - q) / .010) ** 6) * .8) for q in (.32, .36)]), 1.30, fine=1.4, bulge=.9); k.cuff(lambda c: (fur(c, COATL, '#cabb9e', size=.040), wood(c, RUST, np.exp(-((np.abs(c.v - .5) - .18) / .05) ** 4))), (.55, .98), 1.40, by=.020, flare=.030); k.fist(lambda c: hand(c, TN), 1.28)
	k.over(lambda u: nk + .055 - .125 * np.exp(-(u / .22) ** 2), lambda u: nk - .16 - .04 * np.abs(np.cos(u * 8 * math.pi)), lambda u, v: (.045 + .110 * np.sin(np.clip(v * 1.1, 0, 1) * math.pi) ** .8 + .02 * v) * (1 - .62 * np.exp(-(u / .17) ** 2)), lambda c: (strands(c, COAT, '#b79b78', 20), fur(c, COAT, COATL, size=.060)), 12, 5, 1.4, .020, bones=('chest', 'neck'))
	hd, hair = hero(k, .290)
	hair.roots(.050); hair.strands(11); hair.hang((.34, .72, 1.0, -.72, -.34), lambda a: -.22 - .42 * a)
	# (a forelock between the horns, as a yak has, and a mane that runs into the pelt)
	hair.fall((-.075, -.035, .005, .045, .085), .98, lambda a: .665 + a * .5, .060, out=.03, jitter=1.4)
	hair.back((-.17, -.11, .11, .17), .095, to=(.80, .28), long=-.50)
	hair.fall((.24, .28, .32, .37, .43, -.24, -.28, -.32, -.37, -.43), .72, lambda a: .06 - .8 * a, .062, jitter=2.2, out=.08, curl=.035, tip=.05)
	hair.fall((.52, .66, .82, 1.0, -.52, -.66, -.82), .76, -.55, .125, jitter=1.4, out=.10)
	beard = r.chain('beard', 'jaw', [k.H(0, -.44, .04), k.H(0, -.76, -.30), k.H(0, -.78, -.85), k.H(0, -.74, -1.45)], stiff=.24, thick=.02)
	hair.chains.append(Chain(beard, [(0, -.44, .04), (0, -.76, -.30), (0, -.78, -.85), (0, -.74, -1.45)], 'jaw'))
	hair.beard(1.42, tuple(beard) + ('jaw',), wide=.38, point=.30, thick=.088, jaw=.45, start=.25, curl=.036, seed=6, split=.10, out=.30)
	for s in (1, -1):
		for y, w in ((-.62, .088), (-.98, .070)): bound(k, (s * .155, -.80, y), w, beard[1 if y > -.8 else 2], BRONZE, TURQ)
	# (the antlers, bells hung in them)
	for n, spot in enumerate(antlers(k, (.24, .02, .84))):
		things = [('bead', TURQ), ('bell', BRONZE), ('bead', RUST), ('bell', BRONZE)] if n else [('bead', SAFFRON), ('feather', IVORY), ('bell', BRONZE)]
		for side, w in (('l', 1), ('r', -1)): trinkets.charms(k, 'bell%d.%s' % (n, side), (w * spot[0], spot[1], spot[2] + .02), things, .30, parent='head', joints=2, weight=1.1, r=.008)
	k.beads([IVORY, TURQ, IVORY, RUST], .30, .022, .10) if hasattr(k, 'beads') else None
	s = lambda p, q=1, o=0.0: math.sin(math.tau * (p * q + o)); L = r.leg
	run = (.66, {'fore.l': 0, 'fore.r': .12, 'hind.l': .50, 'hind.r': .62}, 1.75, .34, .32, 1.0, lambda p: {'hip': (0, 0, (-.05 + .09 * s(p, 1, .30)) / L), 'hipr': (7 * s(p, 1, .05), 0, 0), 'spn': (-7 * s(p, 1, .08), 0, 0), 'barrel': (3 * s(p, 1, .15), 0, 0), 'rump': (-8 * s(p, 1, .10), 0, 0)})
	walk = (1.25, {'fore.l': 0, 'fore.r': .5, 'hind.l': .75, 'hind.r': .25}, .85, .64, .14, 1.0, lambda p: {'hip': (.010 * s(p), 0, .012 * s(p, 2, .1) / L), 'hipr': (1.2 * s(p, 2), 0, 2 * s(p)), 'barrel': (0, 3 * s(p, 1, .2), 0), 'rump': (0, -3 * s(p), 0)})
	def rears(c):
		def f(t, p): q = smooth(t / (c.hit * .72)) * (1 - smooth((t - c.hit * .80) / .10)); h = p.get('hip', (0, 0, 0)); return {} if q <= 0 else {'hipr': add(p['hipr'], (-20 * q, 0, 0)), 'hip': add(h, (0, -.10 * q, .20 * q)), 'fore.l': (0, .16 * q, .52 * q), 'fore.r': (0, .02 * q, .44 * q), 'fore.lr': (60 * q, 0, 0), 'fore.rr': (50 * q, 0, 0), 'spn': add(p['spn'], (12 * q, 0, 0))}
		return f
	own_band(k, '.l', .12, .118)
	arm_names(k, '.r', (.36, .28, .32), low=.24, wide=.052, r=.112)
	for side, x in (('.l', 1), ('.r', -1)):
		written.strips(k, 'gravename' + side, 'barrel', (.40 * x, .66, hp + .02), (.74, .58, .66, .50, .62), .080, way=(.08 * x, 0, 0), spread=(0, .080, 0), front=(x, 0, 0), share='grave strip')
		written.strips(k, 'antlername' + side, 'head', tuple(V(*k.H(.24 * x, .02, .84)) + V(.25 * x, 0, .01)), (.46, .34, .40), .056, spread=(.046, 0, 0), front=(0, -1, 0), share='antler strip', joints=2)
	name_mantle(k, ((.60, .74, .52), (.70, .50, .62)))
	ridden(k)
	return k.done([('tally_post', 'handslot.r')], many.stands(clips.two_handed(r), run, walk, many.sinks(hp - .42, 80, {'fore.l': (-.05, .20, .20), 'fore.r': (0, .10, .14), 'hind.l': (0, -.10, .18), 'hind.r': (0, -.22, .12)}), raised={'Melee_2H_Attack_Chop': rears}))
