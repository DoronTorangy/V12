"""
Who lives in the wood and does not fight: a mother, two children, and one so old that nobody remembers a time before. They have run once already; the old
ones know how. Said to `townsfolk.py`, which keeps them with the others.
"""

import math

import numpy as np

import trinkets
from brush import mix, noise, rgb, span
from dress import Kin, knuckles
from form import V, ragged
from moth import *
from mothveil import P, charms, done, face, shining, strung
from stuff import cloth, drape, metres, strands
from beast import egg
from townsfolk import CHILD, HANGS, PICTURE, ROUND, SHUT, SMALL, YOUNG, person, shawl_out, waiting, ways


# (living skin, though the sun has not been on it: what blood there is in it is red)
LIVING = dict(red='#a8604f', dark='#553c36', brow='#5c4b40', lip='#8c5c52', lash='#1a1412', light='#f8e8d6', shade='#4a3630')
# (what every one of them has round the shoulders: ivory once, washed grey, yellow where hands were)
WORN_IVORY = '#a5987f'


def woollen(tone, folds=4, foot=.0, upto=None, deep=.9):
	"""Dull wool, spun and dyed at home: a thick thread, a dye that took here and not there, rubbed pale where it bends"""
	def paint(c):
		x, y = metres(c)
		base = rgb(tone)
		cloth(c, base, weave=.5, shade=.45, light=.2)
		thread = noise(x, y * .30, .0055, c.seed + 11, 2)
		c.lay(base * .58, span(thread, .54, .76) * .45)
		c.lay(np.minimum(base * 1.40 + .02, 1), span(noise(x * .30, y, .0065, c.seed + 13, 2), .62, .80) * .28)
		c.lay(base * .62, span(noise(x, y, .15, c.seed + 15, 4), .50, .76) * .50)
		c.lay(mix(base, rgb('#8d8069'), .55), span(noise(x, y, .055, c.seed + 17, 3), .62, .82) * .45)
		c.high = c.high + .0010 * thread
		if folds: drape(c, base, folds, deep=deep)
		if upto: c.lay(upto, span(c.v + .22 * (noise(x, y * .3, .05, c.seed + 23, 3) - .5), .45, 1.0) * .70)
		c.flat()
		if foot: thinned(c, foot, tuple(mix(base, rgb('#a89a80'), .4)))
	return paint


def locks(base, light):
	"""Hair that nobody has combed since the wood burnt: dull, and earth in it, no dust of wings"""
	def paint(c):
		strands(c, base, light, 16)
		c.lay(mix(rgb(base), rgb(light), .35), .40)
		c.lay('#5a4c40', span(noise(*metres(c), .03, c.seed + 5, 3), .60, .80) * .30)
	return paint


def bare(skin, much=.8):
	"""An arm with blood in it, to the wrist: from there the gall of the vats has stained it"""
	def paint(c):
		flesh(c, skin)
		x, y = metres(c)
		c.lay('#b0604e', span(noise(x, y, .05, c.seed + 3, 3), .52, .78) * .30)
		c.lay('#2e2420', (.15 + .85 * span(c.v + .3 * (noise(x, y, .03, 5, 3) - .5), .45, .85)) * much)
		knuckles(c)
	return paint


def living(k, trace=.22):
	"""The last thing on them: their stuffs are the fighters' and go violet in every shadow. Of that a trace stays: they are poor, and it is a lord's colour"""
	def kept(paint):
		def draw(c):
			paint(c)
			r_, g, b = (c.colour[..., i] for i in range(3))
			off = 1 - trace
			over = np.clip(np.minimum(r_, b) - g, 0, 1) * off
			b_ = b - over
			b_ = b_ - np.clip(b_ - np.maximum(r_, g), 0, 1) * off
			c.colour = np.stack([r_ - over * .35, g + over * .25, b_], -1).astype('f4')
		return draw
	for card in k.m.cards: card['paint'] = kept(card['paint'])


def ended(k, way):
	"""As `done` for the others, and then without the violet"""
	made = done(k, [], way)
	living(k)
	return made


def smudged(c, hd, places):
	"""Soot and earth, wiped across a face with the back of a hand: (x, y, how wide, how high, how much), in heads, on one side each"""
	hd.on(c)
	side = np.sign(c.place[..., 0])
	x, y = np.abs(c.x) * side, c.y
	rough = noise(x, y, .045, 77, 3)
	for a, b, wide, high, much in places:
		c.lay('#46372c', np.exp(-((x - a) / wide) ** 2 - ((y - b) / high) ** 2) * span(rough, .30, .62) * much * span(-c.out[..., 1], .0, .3))


def small_wings(k, long=.30, out=.16, spots=True):
	"""Wings that were never opened, or have not been yet: crumpled, close to the back"""
	y, nk = k.yn, k.nk
	eyes = ((.0, .58, .030),) if spots else ()
	k.wing('wing', [(.030, y + .060, nk - .03), (out * .6, y + .100, nk - long * .35), (out, y + .125, nk - long * .72), (out * .95, y + .130, nk - long)], (1, .15, .05), (.02, .050, .062, .058, .04, .008), (.02, .055, .070, .070, .05, .008),
		wing('#6f6460', '#9c8f80', '#3d3330', spots=eyes, veins=6, chewed=1.2), bulge=.02, fine=1.3, stiff=.25, down=7, across=5)


def wood_child(name, build, look, shape, robe, dirt, hem=.10):
	"""What the two have on: a grown one's silk, taken in with thread; black hands already, from the gall"""
	k = Kin(name, .60 * build, .66 * build, bulk=.2, belly=.012, neck=.75, size=PICTURE, **CHILD)
	k.lift = .7
	k.trunk(woollen(robe, 3), 1.0)
	k.robe(P, k.hp + .05, hem, (.150 * build, .140 * build), woollen(robe, 4, foot=.10, upto='#3f342c'), folds=4, fold_=.014, name='shift', across=10, down=6, hem=False, rip=.16)
	k.belt(strung, high=.034, by=.012)
	k.arm(woollen(robe, 0), .66 * build, (.0, .62), lines=4)
	k.arm(bare(look['skin']), .56 * build, (.58, 1), lines=3)
	k.fist(lambda c: (husk(c), knuckles(c)), .56)
	k.leg(lambda c: wound(c, '#7d7061'), .62 * build, lines=5)
	k.foot(lambda c: wound(c, '#4a3c32'), .72, point=.4)
	k.head(lambda c, hd: (draw_(c, hd, look), shining(c, hd, .92, .7, tilt=-.04, tall=.050), smudged(c, hd, dirt)), .230, **{**SMALL, **shape})
	return k


def draw_(c, hd, look):
	from face import draw
	draw(c, hd, **face(**{**YOUNG, **LIVING, **look}))


@person('mothveil')
def wood_child_1():
	"""A girl, ten winters or sixty: with them one cannot tell. Hair cut round with bone shears, wings that have never been dry; she wants to stay and see"""
	k = wood_child('wood_child_1', .98, dict(skin='#c4ab9e', eye=1.20, mouth=.2, hollow=.55, shadow=.10, frown=-2.1, thick=.35, bags=.6, brow='#7d695b', lip='#a27568'), dict(jaw=.88, nose=.6, chin=.7, jowl=1.0), '#4e4d39', ((.20, .30, .09, .05, .85), (-.10, .66, .10, .04, .60), (-.05, .10, .06, .04, .5)))
	bob = locks('#2b2422', '#4c403a')
	k.cap(bob, [(0, .72), (.10, .70), (.18, .46), (.26, .14), (.45, .04), (1, -.02)], .075, 1.02, us=(0, .10, .20, .30, .45, .65, .85, 1), vs=(0, .2, .45, .7, 1))
	for x, y, z, l in ((.33, -.06, .50, .46), (.30, .20, .46, .50), (.14, .36, .46, .52), (-.14, .36, .46, .50), (-.30, .20, .46, .52), (-.33, -.06, .50, .44)):
		k.lock([(x, y, z), (x * 1.16, y * 1.12, z - l * .5), (x * 1.02, y * 1.10, z - l)], .11, bob, mirror=False, share='tuft', flat=.45, sides=5, lines=3)
	antennae(k, long=.42, out=.24, wide=.12, high=.92, back=.10)
	k.over(lambda u: k.nk + .040, lambda u: k.nk - .070 - .020 * ragged(u * 3, 2), shawl_out(.018, .034), owners_less(), 11, 4, both=True, bones=('chest', 'neck', 'shoulder.l'), rim=.006)
	small_wings(k, .30, .15)
	amber(k, (0, k.yn - .118, k.nk - .045), .014)
	return ended(k, ways(k.rig))


def owners_less():
	"""They are nobody's: old ivory, where a fighter wears their owner's colour"""
	return silked(WORN_IVORY, 0, foot=.05, watered=.3)


@person('mothveil')
def wood_child_2():
	"""The smallest: still half in what it slept in, a cocoon cut open for the feet and the face. It has not made a sound since the smoke"""
	k = wood_child('wood_child_2', .84, dict(skin='#cbb2a4', eye=1.28, mouth=.1, hollow=.35, shadow=.05, frown=-2.4, thick=.25, bags=.6, brow='#94806f', lip='#aa7e70'), dict(jaw=.94, nose=.45, chin=.55, jowl=1.18, wide=1.10), '#8c6828', ((-.21, .32, .08, .06, .85), (.06, .28, .05, .03, .5), (.14, .68, .08, .04, .5)), hem=.16)
	felt = matted('#84765c')
	k.robe(P, k.nk - .02, k.hp - .14, (.150, .150), matted('#84765c', foot=.05), folds=2, fold_=.006, name='cocoon', across=10, down=6, hem=False, rip=.22)
	k.cap(felt, [(0, .82), (.10, .78), (.17, .50), (.24, .10), (.34, -.10), (1, -.16)], .115, 1.05, both=True, inside=silked('#3d332c', 0, watered=0), us=(0, .08, .16, .24, .36, .55, .8, 1), vs=(0, .2, .45, .7, 1), rim=.014)
	k.over(lambda u: k.nk + .055, lambda u: k.nk - .070, lambda u, v: .034 + .020 * np.sin(v * math.pi), lambda c: wound(c, '#8c6828'), 10, 5, both=True, bones=('neck', 'chest'), rim=.008)
	antennae(k, long=.26, out=.20, wide=.10, high=1.0, back=.0)
	k.tail('thread', 'chest', [(.05, k.yn + .12, k.nk - .06), (.07, k.yn + .16, k.nk - .18), (.07, k.yn + .17, k.nk - .32)], .045, silked('#b0a184', 1, foot=.12), front=(0, 1, 0))
	return ended(k, ways(k.rig, walks=dict(arms=.12)))


@person('mothveil')
def wood_mother():
	"""Who has the two of them by the hand, or had. A shawl of old wings she keeps shut at her throat, her hair come down on one side"""
	k = Kin('wood_mother', .84, .90, True, waist=.82, bulk=.3, shin=.46, thigh=.44, shoulder=.194, fore=.28, neck=1.0, stoop=.05, size=PICTURE)
	k.lift = .65
	hp, ch, nk, yy = k.hp, k.ch, k.nk, k.yn
	k.trunk(woollen('#573033', 3), 1.1)
	k.robe(P, hp + .06, .04, (.240, .235), woollen('#573033', 5, foot=.12, upto='#33241f'), folds=5, fold_=.026, hem=False, rip=.10)
	k.belt(strung, high=.060, by=.018)
	k.arm(woollen('#4f2d30', 0), .84, (0, .66))
	k.arm(bare('#bfa394'), .76, (.62, 1))
	k.fist(lambda c: (husk(c), knuckles(c)), .94)
	k.foot(lambda c: wound(c, '#4a3c32'), .92, point=.6)
	k.over(lambda u: nk + .055, lambda u: nk - .30 - .16 * np.cos(u * math.pi) ** 2 - .05 * ragged(u * 2, 3), shawl_out(.024, .050), silked(WORN_IVORY, 5, foot=.09, upto='#8a7a60', watered=.4), 13, 7, both=True, bones=('chest', 'neck', 'shoulder.l', 'upperarm.l'), rim=.006, fine=1.4)
	small_wings(k, .74, .20)
	k.head(lambda c, hd: (draw_(c, hd, dict(LIVING, skin='#bfa394', hollow=1.1, shadow=.3, frown=.3, eye=1.24, thick=.5, mouth=.6, age=.6, bags=1.0)), shining(c, hd, 1.05, .8)), .248, cheek=1.0, jaw=.92, chin=.85, nose=.95, nosew=.85, wide=.98)
	tress = locks('#4d3f36', '#77665a')
	k.cap(tress, [(0, .84), (.10, .78), (.18, .52), (.28, .30), (.5, .1), (1, .0)], .065, fine=1.3)
	egg(k, (.02, .44, .42), (.17, .15, .17), tress, 'head', us=10, vs=6, share='knot', mirror=False)
	for x, y, z, l in ((-.31, -.08, .46, 1.05), (-.27, .10, .42, 1.25), (.32, -.10, .48, .60)): k.lock([(x, y, z), (x * 1.18, y - .08, z - l * .5), (x * 1.05, y - .16, z - l)], .065, tress, mirror=False, share='tress', flat=.5, lines=6)
	antennae(k, long=.56, out=.34, wide=.13, high=.94, back=.25, dark=True)
	amber(k, (0, yy - .140, nk - .075), .016)
	charms(k, 'keep', .70, [('bead', AMBER), ('tooth', '#b8ab94')], .20)
	return ended(k, waiting(k.rig, SHUT, HANGS))


@person('mothveil')
def wood_elder():
	"""One who came through the door on foot and grown. So bent that the head hangs before the chest; feelers broken long ago, a coat of felt, thread wound round every joint"""
	k = Kin('wood_elder', .82, .86, waist=.92, bulk=.2, shin=.45, thigh=.43, shoulder=.205, fore=.30, hand=.165, neck=.9, stoop=.150, crane=.120, size=PICTURE)
	k.lift = .65
	hp, ch, nk, yy = k.hp, k.ch, k.nk, k.yn
	k.trunk(woollen('#454a4c', 3), 1.1)
	k.robe(P, hp + .06, .05, (.250, .240), woollen('#454a4c', 5, foot=.10, upto='#2a2826'), folds=5, fold_=.024, hem=False, rip=.12)
	k.belt(strung, high=.07, by=.018)
	k.arm(lambda c: wound(c, '#6f624e'), .82)
	k.fist(lambda c: (husk(c), knuckles(c)), 1.0)
	k.foot(lambda c: wound(c, '#4a3c32'), .94, point=.5)
	k.over(lambda u: nk + .060, lambda u: nk - .42 - .10 * np.cos(u * math.pi) ** 2 - .07 * ragged(u * 2, 4), shawl_out(.030, .062), matted('#8b7a5c', foot=.06), 13, 8, both=True, bones=('chest', 'neck', 'shoulder.l', 'upperarm.l'), rim=.012, fine=1.4)
	k.head(lambda c, hd: (draw_(c, hd, dict(LIVING, skin='#ab9080', age=2.4, look='droop', hollow=2.1, frown=.6, shadow=.5, bags=2.0, brow='#b9b3a8', thick=1.3, eye=1.05, mouth=.9, tail=.0)), shining(c, hd, .8, .9)), .256, nose=1.4, hook=.016, nosew=.95, cheek=1.6, jaw=.82, chin=1.25, wide=.95, temple=1.05, bones=1.1)
	thin = locks('#6a6762', '#8f8b85')
	k.cap(thin, [(0, .92), (.14, .86), (.20, .56), (.30, .26), (.5, .06), (1, -.02)], .040, fine=1.2)
	for x, y, z, l in ((.31, .04, .42, 1.1), (.24, .24, .38, 1.35), (-.24, .24, .38, 1.2), (-.31, .04, .42, .95), (.0, .36, .36, 1.45)): k.lock([(x, y, z), (x * 1.2, y + .02, z - l * .5), (x * 1.0, y - .02, z - l)], .060, thin, mirror=False, share='thin lock', flat=.4, lines=6)
	antennae(k, long=.40, out=.36, wide=.10, high=.98, back=.30, droop=.20, broken=True, dark=True)
	charms(k, 'teeth', -.70, [('tooth', '#b8ab94'), ('bead', AMBER), ('tooth', '#b8ab94')], .28)
	return ended(k, waiting(k.rig, ROUND, HANGS, -1, spn=(9, 0, 0), cst=(14, 0, 0), hed=(-6, 0, 0)))
