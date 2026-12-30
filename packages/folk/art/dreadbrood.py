"""
The common ones of the Dreadmarrow: arms, claws and a burning look, and where legs would be, smoke. (`dreadmarrow.py` says what they are made of)
"""
import math

import numpy as np

import demonclips
from brush import noise, span
from clay import clouds, web
from demon import AMBER, AMBERHOT, FLESH, Demon, bond, bony, burning, charred, clawed, horn, lamed, leaf, toothed
from demonparts import (
	arm_bones,
	arm_of,
	backbone,
	bony_limb,
	both_claws,
	claws,
	eyes,
	fingers,
	foot_of,
	hand_of,
	leg_of,
	old_cloth,
	rags,
	ribs,
	shroud,
	skin_of_wing,
	spike_of_bone,
	stub,
	talons,
)
from form import V, tube
from model import unit
from stuff import metres, wood

people = {}


def person(make):
	people[make.__name__] = make
	return make


@person
def fleshhook():
	"""The common hand of the Dreadmarrow: no legs and no face to speak of, only arms. It throws a claw out ahead of it, sinks it, and drags the rest of itself after"""
	k = Demon('fleshhook', ankle=.12, shin=.34, thigh=.34, hipwide=.11, waist=.15, belly=.20, chest=.34, neck=.04, head=.30, shoulder=.40, collar=.14, upper=.47, fore=.54, hand=.27, arm=58, stoop=.38, crane=.20, wide=1.2, deep=1.1)
	r = k.rig
	hips, spine, chest, neck, head = (k.J(j) for j in ('hips', 'spine', 'chest', 'neck', 'head'))
	shoulder, elbow, wrist = (k.J(j + '.l') for j in ('upperarm', 'lowerarm', 'hand'))
	clay = k.clay(.0110)
	# the trunk: a hump of back and shoulder, run in to nothing below
	clay.ball(chest + V(0, .06, .16), (.275, .235, .245), 'chest', .08, ((1, 0, 0), (0, .88, .47), (0, -.47, .88)))
	clay.ball(chest + V(0, .16, .27), (.225, .165, .140), 'chest', .09)
	clay.muscle([hips + V(0, .03, -.06), spine + V(0, .02, .02), chest + V(0, .03, .04)], [.090, .105, .165], [(0, 'hips'), (.5, 'spine'), (1, 'chest')], .07, flat=((0, 1, 0), .85))
	stub(clay, hips, [hips + V(0, .03, -.04), hips + V(0, .06, -.24), hips + V(0, .16, -.44), hips + V(0, .32, -.56)], [.080, .058, .042, .020], 'hips')
	clay.muscle([chest + V(.02, -.13, .24), chest + V(.12, -.14, .20), shoulder + V(-.04, -.05, -.02)], [.045, .075, .050], 'chest', .05, both=True)
	clay.muscle([neck + V(.03, .10, .02), chest + V(.20, .12, .30), shoulder + V(.02, .03, .03)], [.060, .080, .055], 'chest', .06, both=True)
	clay.muscle([chest + V(.10, .22, .22), chest + V(.17, .17, .06), chest + V(.10, .10, -.06)], [.050, .060, .030], 'chest', .05, both=True)
	for number in range(6):
		drop = .10 - number * .045
		wide = .205 - .016 * number
		clay.muscle([chest + V(.03, .19 - .012 * number, drop + .07), chest + V(wide * .9, .10, drop + .04), chest + V(wide, -.02, drop), chest + V(wide * .66, -.125 + .010 * number, drop - .05)], [.012, .016, .015, .010], 'chest' if number < 4 else 'spine', .016, both=True)
	for number, t in enumerate(np.linspace(0, 1, 11)):
		at = np.array([np.interp(t, (0, .3, .65, 1), q) for q in zip(hips + V(0, .10, .02), spine + V(0, .12, .05), chest + V(0, .27, .16), neck + V(0, .13, .04))])
		clay.ball(at, (.022, .032, .020), 'hips' if t < .25 else 'spine' if t < .5 else 'chest', .016)
	# the arms: they are the most of it, and hang on the hump by a slab of muscle
	clay.muscle([chest + V(.10, .03, .17), chest + V(.24, .02, .19), shoulder + V(.0, .0, .0)], [.155, .155, .125], [(0, 'chest'), (.7, 'chest'), (1, 'shoulder.l')], .07, both=True)
	clay.ball(shoulder + V(.03, 0, -.02), (.160, .165, .172), 'upperarm.l', .07, both=True)
	upper, fore = elbow - shoulder, wrist - elbow
	clay.muscle([shoulder + V(-.06, .0, .0), shoulder + upper * .35, elbow, elbow + fore * .30, elbow + fore * .75, wrist], [.120, .122, .086, .140, .110, .076], [(0, 'shoulder.l'), (.08, 'upperarm.l'), (.40, 'upperarm.l'), (.54, 'lowerarm.l'), (1, 'lowerarm.l')], .05, both=True)
	clay.muscle([shoulder + upper * .18 + V(0, -.06, .01), shoulder + upper * .50 + V(0, -.076, .02), elbow + V(0, -.036, .03)], [.056, .090, .038], 'upperarm.l', .025, both=True)
	clay.muscle([shoulder + upper * .15 + V(0, .06, 0), shoulder + upper * .5 + V(0, .076, 0), elbow + V(0, .054, .0)], [.062, .090, .040], 'upperarm.l', .025, both=True)
	clay.muscle([elbow - upper * .10 + V(.04, -.04, .02), elbow + fore * .30 + V(.054, -.060, .02), elbow + fore * .85 + V(.018, -.022, .01)], [.046, .090, .032], 'lowerarm.l', .022, both=True)
	clay.muscle([elbow + V(-.01, .04, -.02), elbow + fore * .32 + V(-.020, .056, -.03), elbow + fore * .88 + V(-.010, .020, -.01)], [.046, .080, .030], 'lowerarm.l', .022, both=True)
	clay.ball(elbow + V(0, .048, .0), (.030, .042, .034), 'lowerarm.l', .02, both=True)
	# the neck and the head: a smooth thing without a face
	clay.muscle([neck + V(0, .10, -.02), neck + V(0, .0, .02), head + V(0, .02, .08)], [.115, .090, .075], [(0, 'chest'), (.5, 'neck'), (1, 'head')], .06)
	clay.muscle([neck + V(.05, .02, -.02), head + V(.05, .02, .07)], [.024, .020], [(0, 'chest'), (.5, 'neck'), (1, 'head')], .02, both=True)
	# the hands
	way, back = (V(*w) for w in r.ways['.l'])
	over = unit(np.cross(way, back))
	over = over * (1 if over[1] > 0 else -1)
	clay.muscle([wrist - way * .06, wrist + way * .08], [.078, .092], 'hand.l', .04, both=True)
	before = len(clay.lumps)
	ends = fingers(clay, wrist, way, back, over, .265, .98, (.40, .34, .36, .46), .0350, 'hand.l', lengths=(.84, 1.0, .98, .80))
	clay.lumps += [lump.mirrored() for lump in clay.lumps[before:]]

	def paint(c):
		height = charred(c, 1.0, 1, 1.0, .4, .12, .34, wet=1.0)
		# (it is split down the breast bone, and is hollow, and burns)
		p = c.p
		split = np.exp(-(((p[..., 0] + .010 * np.sin(p[..., 2] * 40)) / .010) ** 2)) * span(c.n[..., 1], .1, -.4) * span(p[..., 2], chest[2] - .12, chest[2] - .04) * span(p[..., 2], chest[2] + .20, chest[2] + .12)
		burning(c, split * (.35 + .65 * span(clouds(p, .030, 14, 2), .35, .65)))
		between = span(c.open, .34, .16) * span(p[..., 2], chest[2] - .20, chest[2] - .10) * span(p[..., 2], chest[2] + .16, chest[2] + .08) * span(np.abs(p[..., 0]), .24, .18)
		# (between its ribs: hot only at the bottom of the gaps, and not evenly, as coals are)
		coals = .30 + .70 * span(clouds(p, .035, 12, 3), .35, .70)
		burning(c, between * coals * .62)
		c.lay('#0b080c', between * span(coals, .60, .35) * .8)
		c.lay('#0c090d', span(p[..., 2], hips[2] - .05, hips[2] - .40) * .6)
		c.relief(height, 1.1)

	clay.skin(paint, 6000, fine=1.0, share='body')
	for s, x in (('.l', 1), ('.r', -1)):
		claws(k, [(e * V(x, 1, 1), g * V(x, 1, 1), u * V(x, 1, 1)) for e, g, u in ends], .330, .0400, 'hand' + s, .55)
	hood(k, head)
	fan(k, chest, spine, neck, shoulder)
	# (its forearms have grown a rind)
	leaf(k, elbow - fore * .06, elbow + fore * .60, V(.55, .10, .80), (.146, .128), 80, 'lowerarm.l', lamed(.7), rise=.022, hook=.030, lines=7, across=7)
	leaf(k, elbow + fore * .42, elbow + fore * 1.0, V(.55, .10, .80), (.122, .096), 78, 'lowerarm.l', lamed(.6), rise=.020, hook=.030)
	leaf(k, shoulder - upper * .08, shoulder + upper * .46, V(.60, .0, .80), (.178, .155), 78, 'upperarm.l', lamed(.8), rise=.030, hook=.030, lines=7, across=7, share='pauldron')
	bond(k, shoulder + upper * .66, shoulder + upper * .90, (.122, .122), 'upperarm.l')
	bond(k, (shoulder + upper * .66) * V(-1, 1, 1), (shoulder + upper * .90) * V(-1, 1, 1), (.122, .122), 'upperarm.r', name='bondr', ends=())
	shroud(k, hips, .42, 1.45)
	return k.done([], demonclips.hooked(r))


def hood(k, head):
	"""Its head: smooth as a stone in a river, drawn out behind; two long burning eyes, and a seam where a mouth will open"""
	clay = k.clay(.0062, 'head')
	at = lambda x, y, z: head + V(x, y, z)
	clay.muscle([at(0, -.080, .095), at(0, -.010, .150), at(0, .120, .205), at(0, .250, .200)], [.066, .100, .082, .026], 'head', .04, flat=((1, 0, 0), .92))
	clay.muscle([at(.020, -.110, .128), at(.066, -.075, .158), at(.088, .010, .180), at(.066, .110, .225)], [.012, .018, .018, .010], 'head', .022, both=True)
	clay.muscle([at(.070, .020, .110), at(.052, -.060, .058), at(0, -.120, .040)], [.030, .028, .026], [(0, 'head'), (.3, 'jaw'), (1, 'jaw')], .03, both=True)
	clay.ball(at(0, -.060, .060), (.050, .055, .028), 'jaw', .03)
	clay.muscle([at(0, .05, .11), at(0, .10, .02)], [.070, .075], [(0, 'head'), (1, 'neck')], .04)
	# (it is split from the brow to the nape, a ridge either side: that is what is seen of it from above, and it says which way it looks)
	ridge = [at(.016, -.128, .150), at(.034, -.060, .222), at(.040, .040, .282), at(.030, .150, .296), at(.012, .250, .232)]
	clay.muscle(ridge, [.008, .017, .022, .019, .008], 'head', .014, both=True)
	clay.muscle([at(.052, -.080, .185), at(.074, .020, .232), at(.058, .130, .258)], [.006, .012, .007], 'head', .012, both=True)
	clay.hollow_line([at(0, -.138, .146), at(0, -.066, .226), at(0, .040, .286), at(0, .150, .298), at(0, .235, .246)], [.004, .012, .017, .014, .005], .008)
	clay.hollow_line([at(.022, -.150, .112), at(.052, -.118, .128), at(.080, -.062, .150)], [.007, .0115, .006], .008, both=True)
	clay.hollow_line([at(0, -.165, .070), at(.040, -.130, .068), at(.070, -.070, .078), at(.080, -.020, .092)], [.0040, .0045, .0040, .0020], .003, both=True)
	clay.hollow_ball(at(0, -.075, .070), (.048, .060, .0065), .004)

	def paint(c):
		x, y, z = np.abs(c.p[..., 0]), c.p[..., 1] - head[1], c.p[..., 2] - head[2]
		height = charred(c, 1.0, 4, 1.05, .40, .0) * .5
		c.lay('#6d6268', span(c.bend, .10, .7) * .55)
		# (polished where the wind has gone over it)
		c.lay('#5a5058', span(c.n[..., 2], .2, .8) * .45)
		c.metal = np.maximum(c.metal, .22)
		line = np.interp(x, (.022, .052, .080), (.112, .128, .150))
		c.lay(AMBER, np.exp(-(((z - line) / .022) ** 2)) * span(x, .010, .025) * span(x, .100, .080) * span(y, -.02, -.05) * .28)
		mouth = span(c.open, .30, .10) * np.exp(-(((z - .072) / .020) ** 2)) * span(y, .0, -.03)
		burning(c, mouth * .8)
		split = span(x, .016, .005) * span(c.n[..., 2], -.3, .2) * span(z, .135, .165) * span(y, .26, .22)
		burning(c, split * (.55 + .45 * clouds(c.p, .035, 6, 2)) * 1.25)
		burning(c, web(c.p, .060, 7, .032) * span(c.n[..., 2], .25, .65) * span(z, .16, .20) * span(clouds(c.p, .10, 8, 2), .36, .54))
		c.relief(height, .8)

	clay.skin(paint, 1500, fine=2.2, share='face')

	def eye(u, v):
		s, v = np.asarray(u, 'f8'), np.asarray(v, 'f8') * 2 - 1
		x = .020 + .064 * s
		y = np.interp(s, (0, .5, 1), (-.1470, -.1170, -.0590))
		z = np.interp(s, (0, .5, 1), (.1110, .1275, .1500))
		half = .0105 * np.sin(np.clip(s * .94 + .03, 0, 1) * math.pi) ** .7
		return head + np.stack([x, y - .003 * (1 - v * v), z + v * half], -1)

	def lit(c):
		c.flat()
		far = np.abs(c.v - .5) * 2
		c.lay(AMBER)
		c.lay(AMBERHOT, span(far, .8, .1) * span(np.abs(c.u - .45), .5, .2))
		c.lay('#d2560c', span(far, .7, 1.0) * .7)
		c.shines(1.0)

	k.m.surf(eye, 6, 2, lit, 'head', mirror=True, off=tuple(head + V(0, .05, .12)), fine=1.4, share='eye', sharp=4)
	for upper in (True, False):
		for number in range(7):
			x = .006 + number * .0098 + (0 if upper else .005)
			y = float(np.interp(x, (0, .040, .070, .080), (-.158, -.126, -.068, -.020)))
			z = float(np.interp(x, (0, .040, .070, .080), (.071, .069, .079, .093)))
			long = (.020 + .010 * (number % 3 == 1)) * (-1 if upper else 1)
			horn(k, [head + V(x, y + .006, z - long * .55), head + V(x, y, z), head + V(x, y + .002, z + long * .55)], .0042, 'head' if upper else 'jaw', toothed, share='tooth', sides=4, lines=3, fine=.6)


def fan(k, chest, spine, neck, shoulder):
	"""Bones have come up through its back and stand there like the ribs of a wreck"""
	for x, y, z, out, back, up, long, wide in ((.075, .235, .33, .10, .62, .78, .62, .030), (.150, .200, .33, .42, .42, .80, .50, .027), (.085, .270, .20, .16, .86, .46, .50, .026), (.215, .130, .30, .66, .22, .72, .34, .023), (.090, .235, .06, .14, .95, .12, .32, .020)):
		foot = chest + V(x, y, z)
		go = unit(V(out, back, up))
		bow = V(0, .10, -.02) * long
		horn(k, [foot - go * .07, foot + go * long * .40 + bow, foot + go * long * .80 + bow * .9 + V(0, -.02, .05) * long, foot + go * long + bow * .2 + V(0, -.06, .12) * long], wide, 'chest', spike_of_bone, share='bone spike', sides=7, lines=9, fine=1.3, root=.95)
	for number, (y, z, long) in enumerate(((.285, .27, .30), (.300, .15, .26), (.265, .02, .20))):
		foot = chest + V(0, y, z)
		horn(k, [foot - V(0, .05, .02), foot + V(0, long * .6, long * .25), foot + V(0, long * .95, long * .75)], .020, 'chest', spike_of_bone, mirror=False, share='bone spike', sides=7, lines=7, fine=1.3)


def flesh(k, seed=1, tone=1.05, ash=.5, embers=.6, more=None, relief=1.0):
	"""The paint of a body of clay: burnt flesh, and what else `more(c)` lays on it. (they come in tens: only their lords burn all over, these are wet and black, with a crack here and there)"""
	def paint(c):
		height = charred(c, 1.0, seed, tone, ash * .8, embers * .30, embers * .45, wet=1.0)
		if more:
			more(c)
		c.relief(height, relief)
	return paint


def at_of(k, *names):
	return [k.J(name) for name in names]


# ------------------------------------------------------------ those who go on legs
@person
def marrowhand():
	"""It digs for them. Bent under a creel of ribs, full of what it has dug, one hand grown to a spade of bone; two round eyes, and a mouth that was sewn up"""
	k = Demon('marrowhand', ankle=.20, shin=.31, thigh=.30, hipwide=.105, waist=.09, belly=.14, chest=.23, neck=.02, head=.26, shoulder=.205, collar=.07, upper=.31, fore=.35, hand=.17, foot=.24, toe=.10, arm=60, stoop=.30, crane=.17, feet=.05, wide=.7, deep=.8)
	k.move('lowerleg', .135, -.120, .53)
	k.move('foot', .150, .085, .20)
	k.move('toes', .155, -.055, .050)
	hips, spine, chest, neck, head = at_of(k, 'hips', 'spine', 'chest', 'neck', 'head')
	shoulder, elbow, wrist, hip, knee, hock, toes = at_of(k, 'upperarm.l', 'lowerarm.l', 'hand.l', 'upperleg.l', 'lowerleg.l', 'foot.l', 'toes.l')
	clay = k.clay(.0085)
	clay.ball(hips + V(0, .01, 0), (.095, .075, .080), 'hips', .05)
	clay.muscle([hips + V(0, .02, 0), spine + V(0, .02, .02), chest], [.066, .058, .075], [(0, 'hips'), (.5, 'spine'), (1, 'chest')], .05)
	clay.ball(chest + V(0, .03, .10), (.130, .118, .135), 'chest', .05, ((1, 0, 0), (0, .85, .52), (0, -.52, .85)))
	clay.muscle([chest + V(.02, .11, .22), chest + V(.10, .08, .20), shoulder], [.045, .050, .036], 'chest', .05, both=True)
	ribs(clay, chest + V(0, .02, .10), .122, .095, .095, .038, 5, .0095, slope=.05, turn=3)
	backbone(clay, [hips + V(0, .085, .02), spine + V(0, .085, .03), chest + V(0, .13, .10), neck + V(0, .10, .02)], ((.25, 'hips'), (.5, 'spine'), (1, 'chest')), 10, .015)
	arm_of(clay, shoulder, elbow, wrist, .86)
	leg_of(clay, hip, knee, hock, .76)
	feet = foot_of(clay, hock, toes, .74)
	clay.muscle([neck + V(0, .06, -.01), neck + V(0, -.01, .02), head + V(0, .02, .07)], [.066, .048, .044], [(0, 'chest'), (.5, 'neck'), (1, 'head')], .05)

	def more(c):
		low = span(c.p[..., 2], .45, .10)
		c.lay('#5d5048', low * .45 * span(clouds(c.p, .06, 12, 3), .4, .65))

	clay.skin(flesh(k, 2, 1.12, .45, .5, more), 5200, fine=1.0, share='body')
	talons(k, feet, .070, .012)
	left = k.clay(.0085, 'hand', mirror=False)
	left.muscle([wrist - (wrist - elbow) * .22, wrist], [.024, .024], 'lowerarm.l', .02)
	ends = hand_of(k, left, wrist, .150, .0115, (.45, .40, .42, .50), .6)
	left.skin(flesh(k, 2, 1.12, .45, .5), 700, fine=1.0, share='hand')
	claws(k, ends, .075, .0085, 'hand.l', .35)
	spade(k)
	sewn_head(k, head)
	creel(k, chest)
	for t, long in ((.25, .08), (.55, .06)):
		foot = elbow + (wrist - elbow) * t + V(.02, .03, .02)
		horn(k, [foot - V(.01, .01, .01), foot + V(.4, .6, .5) * long, foot + V(.3, .8, 1.0) * long], .010, 'lowerarm.l', share='spike', sides=5, lines=4)
	upper = elbow - shoulder
	leaf(k, shoulder - upper * .12, shoulder + upper * .50, V(.60, 0, .80), (.062, .052), 80, 'upperarm.l', lamed(.7), rise=.020, hook=.02, share='pauldron')
	bond(k, neck + V(0, .035, -.030), neck + V(0, -.020, .035), (.074, .070), 'neck', ends=(.16, .12))
	return k.done([], demonclips.digger(k.rig))


def spade(k):
	"""Its right hand: three claws grown together to a blade, as long as its forearm"""
	way, back = (V(*w) for w in k.rig.ways['.r'])
	elbow, hand = k.J('lowerarm.r'), k.J('hand.r')
	side = unit(np.cross(way, back))
	clay = k.clay(.0085, 'spade', mirror=False)
	clay.muscle([hand - (hand - elbow) * .30, hand - way * .02, hand + way * .08], [.026, .036, .052], [(0, 'lowerarm.r'), (.5, 'hand.r'), (1, 'hand.r')], .03)
	for along in (-1, 0, 1):
		tip = hand + way * (.40 if along == 0 else .35) + side * along * .062 - back * .050
		clay.muscle([hand + way * .03 + side * along * .030, hand + way * .20 + side * along * .076 + back * .006, tip], [.030, .040, .010], 'hand.r', .055, flat=(back, .42))
	clay.ball(hand + V(0, 0, .01), (.040, .040, .040), 'hand.r', .02)

	def more(c):
		# (flesh as far as the wrist, bone from there on, worn and full of earth)
		along = (c.p - hand) @ way
		bone = span(along + .03 * clouds(c.p, .03, 5, 2), .055, .110)
		c.lay('#6c6058', bone)
		c.lay('#2a2220', bone * span(clouds(c.p, .030, 6, 3, stretch=(1, 1, 2)), .48, .75) * .7)
		c.lay('#c9bda4', bone * span(along, .14, .36) * .75)
		c.lay('#efe5cc', bone * span(c.bend, .15, .7) * .6)
		c.lay('#3a2a20', bone * span(along, .24, .40) * span(clouds(c.p, .05, 7, 3), .45, .7) * .6)
		burning(c, np.exp(-(((along - .085) / .012) ** 2)) * span(clouds(c.p, .05, 8, 2), .42, .6))

	clay.skin(flesh(k, 2, 1.12, .3, .3, more), 900, fine=1.3, share='spade')
	for along in (-1, 0, 1):
		tip = hand + way * (.37 if along == 0 else .32) + side * along * .062 - back * .046
		horn(k, [tip - way * .05 + back * .012, tip + way * .04, tip + way * .11 - back * .045], .023, 'hand.r', clawed, mirror=False, share='spade tip', flat=.5, front=tuple(back), sides=6, lines=5)


def sewn_head(k, head):
	clay = k.clay(.0058, 'head')
	at = lambda x, y, z: head + V(x, y, z)
	clay.ball(at(0, .010, .135), (.092, .112, .092), 'head', .03)
	clay.muscle([at(0, .06, .17), at(0, .15, .165), at(0, .21, .13)], [.070, .048, .016], 'head', .04)
	clay.muscle([at(.075, .0, .105), at(.058, -.060, .070), at(0, -.090, .056)], [.024, .026, .027], [(0, 'head'), (.35, 'jaw'), (1, 'jaw')], .03, both=True)
	clay.ball(at(0, -.05, .075), (.056, .050, .032), 'jaw', .03)
	clay.muscle([at(.004, -.106, .134), at(.046, -.106, .160), at(.096, -.046, .184)], [.016, .020, .015], 'head', .016, both=True)
	clay.muscle([at(.018, -.098, .118), at(.050, -.090, .098), at(.080, -.045, .110)], [.009, .011, .009], 'head', .014, both=True)
	clay.hollow_ball(at(.046, -.094, .132), (.030, .032, .017), .010, (unit(V(1, 0, .42)), V(0, 1, 0), unit(V(-.42, 0, 1))), both=True)
	clay.ball(at(0, -.100, .108), (.010, .010, .012), 'head', .02)
	clay.hollow_line([at(0, -.128, .070), at(.034, -.104, .070), at(.060, -.066, .082)], [.0035, .0035, .002], .003, both=True)
	clay.muscle([at(0, .05, .09), at(0, .06, .02)], [.050, .052], [(0, 'head'), (1, 'neck')], .03)

	def more(c):
		x, z = np.abs(c.p[..., 0]), c.p[..., 2] - head[2]
		front = span(c.p[..., 1] - head[1], -.03, -.06)
		round_ = np.hypot((x - .046), (z - .133) * 1.25)
		c.lay('#0c080a', span(round_, .040, .026) * front * .75)
		c.lay('#d2600f', np.exp(-(((round_ - .031) / .007) ** 2)) * front * .45, 'light')
		c.lay('#0a0708', np.exp(-(((z - .070 - 2.6 * x ** 2) / .0045) ** 2)) * front * span(x, .068, .058))
		# (thread)
		for number in range(5):
			c.lay('#c8b48e', np.exp(-(((x - .008 - number * .0125) / .0017) ** 2)) * span(np.abs(z - .070 - 2.6 * x ** 2), .0125, .0105) * front)

	clay.skin(flesh(k, 6, 1.18, .5, 0, more, .7), 1500, fine=2.2, share='face')
	# (deep under the brow, narrowed against the light it is not used to)
	eyes(k, head + V(.046, -.078, .131), (.0200, .0150, .0082), .42, slit=False)
	for x, y, z, long in ((.050, .05, .215, .10), (.030, .12, .205, .085), (.070, .02, .200, .07)):
		foot = head + V(x, y, z)
		horn(k, [foot - V(0, .01, .02), foot + V(.1, .35, .45) * long, foot + V(.1, .95, .85) * long], .010, 'head', share='crown', sides=5, lines=4)


def creel(k, chest):
	"""The basket on its back is a rib cage, open to the sky, heaped with bones that have not gone out"""
	base = chest + V(0, .155, .10)
	k.joint('creel', 'chest', tuple(base), tuple(base + V(0, .15, .25)))
	for number, (turn, long) in enumerate(((.55, .50), (1.10, .56), (1.65, .58), (2.20, .55), (2.75, .50))):
		way = V(math.sin(turn), .10 - .95 * math.cos(turn), 0)
		foot = base + V(0, .03, -.02)
		horn(k, [foot, foot + way * .150 + V(0, 0, .01), foot + way * .235 + V(0, .02, .18), foot + way * .200 + V(0, .03, long * .72), foot + way * .120 + V(0, .03, long)], .016, 'creel', spike_of_bone, share='creel rib', sides=6, lines=10, fine=1.0, root=.9)
	for high, wide in ((.13, .222), (.29, .222)):
		ring = [base + V(math.sin(a) * wide, .05 + math.cos(a) * -wide * .95, high) for a in np.linspace(.35, math.pi, 7)]

		def cord(c):
			c.flat()
			c.lay('#6b4a34')
			c.lay('#2a1a14', span(np.abs(np.mod(c.v * 16 + c.u * 2, 1) - .5), .25, .5) * .8)

		k.m.surf(tube([tuple(p) for p in ring], [(0, .009, .009), (1, .009, .009)], front=(0, 0, 1)), 5, 10, cord, 'creel', mirror=True, share='creel cord', fine=.8)

	def heap(u, v):
		a, r = np.asarray(u, 'f8') * math.tau, np.asarray(v, 'f8')
		return base + np.stack([np.sin(a) * r * .185, .05 - np.cos(a) * r * .175, .235 - .09 * r ** 2 + .020 * np.sin(a * 5 + r * 7) * r], -1)

	def marrow(c):
		c.flat()
		x, y = metres(c)
		lumps = noise(x, y, .050, c.seed, 3, .5)
		c.lay('#4a3f38')
		c.lay('#8d7f6c', span(lumps, .50, .68))
		c.lay('#d8ccb0', span(lumps, .64, .80) * .8)
		c.lay('#120c0f', span(lumps, .50, .42))
		burning(c, span(lumps, .43, .30) * span(noise(x, y, .14, c.seed + 4, 2), .40, .58) * .95)
		c.high = c.high + .02 * lumps

	k.m.surf(heap, 12, 4, marrow, 'creel', off=tuple(base - V(0, 0, .4)), share='marrow', fine=1.2)
	for x, y, turn, long in ((.06, .02, .5, .30), (-.08, .08, -.7, .27), (.02, .12, 1.7, .24), (-.03, -.02, 2.6, .25)):
		foot = base + V(x, y + .04, .17)
		end = foot + V(math.sin(turn) * .11, math.cos(turn) * .06, long)
		knuckled = tube([tuple(foot), tuple((foot + end) / 2), tuple(end)], [(0, .012, .012), (.5, .011, .011), (.86, .013, .013), (.94, .024, .018), (1, .006, .006)], front=(0, -1, 0))
		k.m.surf(knuckled, 6, 7, bony, 'creel', share='long bone', fine=1.0)


@person
def spitejaw():
	"""It has no use for a face: a neck, and a jaw that opens in four. Its own teeth, burning, are what it spits"""
	k = Demon('spitejaw', ankle=.26, shin=.36, thigh=.36, hipwide=.12, waist=.07, belly=.12, chest=.20, neck=.02, head=.26, shoulder=.17, collar=.06, upper=.19, fore=.22, hand=.12, foot=.26, toe=.12, arm=66, stoop=.20, crane=.12, feet=.05, wide=.7, deep=.8)
	k.move('spine', 0, -.10, 1.05)
	k.move('chest', 0, -.27, 1.10)
	k.move('neck', 0, -.46, 1.24)
	k.move('head', 0, -.58, 1.66)
	k.move('jaw', 0, -.66, 1.68)
	for s, x in (('.l', 1), ('.r', -1)):
		slide = V(x * .15, -.40, 1.10) - k.J('upperarm' + s)
		for joint in ('shoulder', 'upperarm', 'lowerarm', 'hand', 'handslot'):
			at = k.J(joint + s) + slide
			k.rig.joints[joint + s] = (k.rig.joints[joint + s][0], type(k.rig['hips'])(tuple(at)))
	k.move('lowerleg', .165, -.170, .66)
	k.move('foot', .185, .130, .27)
	k.move('toes', .190, -.060, .060)
	hips, spine, chest, neck, head, jaw = at_of(k, 'hips', 'spine', 'chest', 'neck', 'head', 'jaw')
	shoulder, elbow, wrist, hip, knee, hock, toes = at_of(k, 'upperarm.l', 'lowerarm.l', 'hand.l', 'upperleg.l', 'lowerleg.l', 'foot.l', 'toes.l')
	k.joint('sac', 'neck', tuple(neck + V(0, -.09, .13)), tuple(neck + V(0, -.16, .13)))
	for s, x in (('.l', 1), ('.r', -1)):
		k.joint('side' + s, 'head', tuple(head + V(x * .045, -.05, .055)), tuple(head + V(x * .08, -.30, .03)))
	k.joint('tailroot', 'hips', tuple(hips + V(0, .10, .02)), tuple(hips + V(0, .30, .03)))
	clay = k.clay(.0095)
	clay.ball(hips + V(0, .02, .01), (.115, .130, .110), 'hips', .06)
	clay.muscle([hips + V(0, .06, .01), spine, chest], [.095, .105, .120], [(0, 'hips'), (.5, 'spine'), (1, 'chest')], .06)
	clay.ball(chest + V(0, -.05, .03), (.125, .155, .130), 'chest', .06)
	ribs(clay, chest + V(0, .02, .05), .118, .10, .05, .045, 1, .010)
	for number in range(6):
		y = .06 + number * .045
		clay.muscle([chest + V(.02, y - .10, .145), chest + V(.115 - .006 * number, y - .12, .06), chest + V(.105 - .008 * number, y - .16, -.05), chest + V(.03, y - .18, -.115 + .012 * number)], [.010, .012, .011, .007], 'chest' if number < 4 else 'spine', .012, both=True)
	# the neck: a great curve, all sinew
	curve_ = [chest + V(0, -.10, .05), neck + V(0, .01, .01), neck + V(0, .0, .20), head + V(0, .04, -.02), head + V(0, .0, .06)]
	clay.muscle(curve_, [.100, .078, .060, .052, .060], [(0, 'chest'), (.25, 'neck'), (.75, 'neck'), (1, 'head')], .06)
	clay.muscle([chest + V(.07, -.08, .10), neck + V(.050, .02, .10), head + V(.035, .05, .0)], [.022, .020, .014], [(0, 'chest'), (.4, 'neck'), (1, 'head')], .02, both=True)
	backbone(clay, [hips + V(0, .12, .12), spine + V(0, .02, .125), chest + V(0, -.06, .155), neck + V(0, .085, .06), neck + V(0, .075, .22), head + V(0, .10, .02)], ((.2, 'hips'), (.35, 'spine'), (.55, 'chest'), (.95, 'neck'), (1, 'head')), 15, .015)
	arm_of(clay, shoulder, elbow, wrist, .62)
	leg_of(clay, hip, knee, hock, .98)
	feet = foot_of(clay, hock, toes, .95)
	ends = hand_of(k, clay, wrist, .115, .0090, (.5, .45, .5, .55), .5, both=True)
	clay.skin(flesh(k, 3, 1.05, .5, .55), 5200, fine=1.0, share='body')
	talons(k, feet, .115, .018)
	both_claws(k, ends, .085, .0085)
	throat(k, neck)
	split_jaw(k, head, jaw)
	quills(k, hips, spine, chest, neck, head)
	points = [hips + V(0, .10, .02), hips + V(0, .32, .02), hips + V(0, .60, -.10), hips + V(0, .86, -.16), hips + V(0, 1.10, -.10)]
	chain = k.rig.chain('tail', 'tailroot', [tuple(p) for p in points[1:]], stiff=.35, thick=.03, weight=.2, loose=.90)
	k.m.surf(tube([tuple(p) for p in points], [(0, .075, .070), (.35, .045, .042), (.75, .020, .020), (1, .006, .006)], front=(0, 0, 1)), 8, 18, ringed_tail, ('tailroot',) + tuple(chain), share='tail', sharp=4)
	thigh = knee - hip
	leaf(k, hip + thigh * -.10, hip + thigh * .75, V(.90, -.44, 0), (.092, .062), 66, 'upperleg.l', lamed(.8), rise=.022, hook=.02, share='cuisse', lines=7)
	bond(k, hip + thigh * .78, hip + thigh * .98, (.064, .064), 'upperleg.l', ends=(.17, .12))
	return k.done([], demonclips.spitter(k.rig))


def ringed_tail(c):
	c.flat()
	joint = np.abs(np.mod(c.v * 26, 1) - .5) * 2
	c.lay('#3a3338')
	c.lay('#141016', span(joint, .55, .95) * .8)
	c.lay('#7d7076', np.exp(-(((c.u - .5) / .16) ** 2)) * span(joint, .7, .2) * .6)
	c.high = c.high + .004 * (1 - joint)


def throat(k, neck):
	"""Where the fire is kept: skin so thin that it shows"""
	at = neck + V(0, -.052, .110)

	def sac(u, v):
		# (it hangs: narrow under the jaw, full above the breast)
		a, b = np.asarray(u, 'f8') * math.tau, (np.asarray(v, 'f8') - .5) * math.pi
		full = .74 + .36 * np.asarray(v, 'f8')
		return at + np.stack([np.sin(a) * np.cos(b) * .078 * full, -np.cos(a) * np.cos(b) * .098 * full, -np.sin(b) * .172], -1)

	def thin(c):
		c.flat()
		x, y = metres(c)
		c.lay(FLESH)
		# (thin only in front and low down: to the sides and up the neck it is skin like the rest)
		ahead = np.minimum(c.u, 1 - c.u)
		through = span(ahead, .27, .06) * span(c.v, .20, .52) * span(c.v, .97, .80)
		folds = np.abs(np.sin(c.v * 34 + 2.2 * noise(x, y, .09, c.seed + 5, 2)))
		net = np.abs(noise(x, y * .45, .040, c.seed + 3, 3) - .5)
		veins = np.exp(-((net / .022) ** 2))
		light = np.clip(through * (.70 + .30 * folds) - veins * .55 * span(through, 1.0, .5) - veins * .28, 0, 1)
		burning(c, light * (.62 + .38 * noise(x, y, .06, c.seed, 2)))
		c.lay('#120d11', (1 - folds) ** 3 * .55 * (1 - .6 * through))
		c.high = c.high + .0025 * folds

	k.m.surf(sac, 12, 9, thin, 'sac', off=tuple(at), share='sac', fine=1.6)


def split_jaw(k, head, jaw):
	"""The upper jaw and the skull in one, a lower jaw in two halves, and a long tooth-row on each"""
	clay = k.clay(.0066, 'head')
	at = lambda x, y, z: head + V(x, y, z)
	clay.muscle([at(0, .07, .09), at(0, -.04, .115), at(0, -.20, .095), at(0, -.36, .040)], [.062, .074, .052, .016], 'head', .03, flat=((1, 0, 0), .95))
	clay.muscle([at(.030, .05, .135), at(.055, -.04, .145), at(.036, -.18, .125), at(.012, -.32, .066)], [.012, .018, .013, .007], 'head', .018, both=True)
	clay.muscle([at(.060, .02, .06), at(.070, -.05, .070), at(.040, -.20, .062), at(.010, -.34, .030)], [.022, .018, .015, .010], 'head', .02, both=True)
	clay.hollow_ball(at(.060, -.075, .108), (.022, .032, .016), .012, both=True)
	clay.muscle([at(0, .06, .04), at(0, .03, -.06)], [.052, .050], [(0, 'head'), (1, 'neck')], .03)
	clay.skin(flesh(k, 5, 1.10, .5, .3), 1500, fine=1.8, share='face')
	halves = k.clay(.0066, 'jaws')
	halves.muscle([at(.055, .02, .045), at(.080, -.10, .000), at(.066, -.24, -.020), at(.030, -.37, .010)], [.024, .021, .015, .006], 'side.l', .015, flat=((0, 0, 1), 1.2), both=True)
	halves.ball(at(.057, .02, .05), (.030, .034, .034), 'side.l', .02, both=True)
	halves.muscle([at(0, .02, .030), at(0, -.10, -.030), at(0, -.22, -.055)], [.024, .018, .005], 'jaw', .015)

	def inner(c):
		inward = span(c.n[..., 2], .0, .6)
		c.lay('#7a2a18', inward * .6)
		burning(c, inward * span(clouds(c.p, .04, 3, 2), .45, .7) * .6)

	halves.skin(flesh(k, 7, 1.10, .4, 0, inner), 900, fine=1.6, share='jaws')
	for number, t in enumerate(np.linspace(.18, .97, 8)):
		under = np.array([np.interp(t, (0, .33, .66, 1), q) for q in zip((.055, .02, .045), (.080, -.10, 0), (.066, -.24, -.020), (.030, -.37, .010))])
		over = np.array([np.interp(t, (0, .3, .7, 1), q) for q in zip((.060, .02, .06), (.066, -.05, .060), (.040, -.20, .052), (.008, -.35, .026))])
		long = (.070 if number % 2 else .048) * (1.15 - .3 * t)
		horn(k, [head + under - V(0, 0, .006), head + under + V(-.010, -.004, long * .5), head + under + V(-.022, .010, long)], .0075, 'side.l', toothed, share='tooth', sides=5, lines=4, fine=.8)
		horn(k, [head + over + V(0, 0, .010), head + over + V(-.002, -.004, -long * .5), head + over + V(-.004, .010, -long)], .0070, 'head', toothed, share='tooth', sides=5, lines=4, fine=.8)
	horn(k, [at(0, -.34, .05), at(0, -.40, .02), at(0, -.415, -.055)], .012, 'head', toothed, mirror=False, share='tooth', sides=6, lines=5, fine=.8)
	eyes(k, head + V(.050, -.078, .110), (.022, .030, .0125), -.1, slit=False)


def quills(k, hips, spine, chest, neck, head):
	"""A mane of spines, long at the nape, that lies along its back and is raised before it spits"""
	line = [(head + V(0, .07, .14), .30, 'head'), (head + V(0, .11, .05), .40, 'head'), (neck + V(0, .10, .30), .46, 'neck'), (neck + V(0, .11, .18), .44, 'neck'), (neck + V(0, .11, .06), .36, 'neck'), (chest + V(0, .0, .16), .28, 'chest'), (spine + V(0, .04, .125), .20, 'spine')]
	for number, (foot, long, joint) in enumerate(line):
		for side in ((0,) if number % 2 else (.32, -.32)):
			go = unit(V(side, .86, .42 - .03 * number))
			horn(k, [foot - go * .03 + V(side * .06, 0, 0), foot + go * long * .5 + V(side * .06, 0, -.02), foot + go * long + V(side * .06, .0, .07)], .0135, joint, spike_of_bone, mirror=False, share='quill', sides=5, lines=6, fine=.9, root=.9)


# ------------------------------------------------------------ those who are half smoke
@person
def liarmouth():
	"""It has one mouth for you and one for what it means. Behind it stands a fan of long fingers, an eye in the tip of each, and they are all looking"""
	k = Demon('liarmouth', ankle=.22, shin=.42, thigh=.42, hipwide=.09, waist=.13, belly=.17, chest=.27, neck=.10, head=.28, shoulder=.21, collar=.07, upper=.36, fore=.42, hand=.22, arm=60, stoop=.16, crane=.10, wide=.7, deep=.8)
	hips, spine, chest, neck, head = at_of(k, 'hips', 'spine', 'chest', 'neck', 'head')
	shoulder, elbow, wrist = at_of(k, 'upperarm.l', 'lowerarm.l', 'hand.l')
	clay = k.clay(.0090)
	clay.muscle([hips + V(0, .02, -.10), hips + V(0, .015, .05), spine + V(0, .01, .06), chest + V(0, .01, .02)], [.050, .060, .060, .090], [(0, 'hips'), (.4, 'spine'), (1, 'chest')], .05, flat=((0, 1, 0), .85))
	stub(clay, hips, [hips + V(0, .03, -.06), hips + V(0, .05, -.28), hips + V(0, .10, -.50)], [.044, .030, .012], 'hips')
	clay.ball(chest + V(0, .02, .13), (.140, .112, .165), 'chest', .05)
	clay.muscle([chest + V(.02, .10, .24), chest + V(.09, .06, .22), shoulder], [.036, .042, .030], 'chest', .05, both=True)
	ribs(clay, chest + V(0, .02, .20), .132, .10, .09, .042, 7, .0095, slope=.06, turn=5)
	arm_of(clay, shoulder, elbow, wrist, .74)
	ends = hand_of(k, clay, wrist, .195, .0100, (.16, .10, .14, .22), .95, both=True)
	clay.muscle([neck + V(0, .05, -.05), neck + V(0, .01, .03), head + V(0, .03, .07)], [.056, .040, .040], [(0, 'chest'), (.5, 'neck'), (1, 'head')], .05)
	# (the other mouth: down the length of its breast)
	clay.muscle([chest + V(.004, -.080, .235), chest + V(.052, -.105, .130), chest + V(.036, -.085, .010), chest + V(.004, -.060, -.060)], [.014, .018, .016, .010], 'chest', .02, both=True)
	clay.hollow_ball(chest + V(0, -.125, .095), (.040, .070, .120), .012)

	def more(c):
		p = c.p
		inside = span(np.abs(p[..., 0]) - .040 * np.sqrt(np.clip(1 - ((p[..., 2] - chest[2] - .095) / .125) ** 2, 0, 1)), .004, -.004) * span(p[..., 1], chest[1] - .03, chest[1] - .06)
		c.lay('#5a1408', inside)
		deep = span(c.open, .60, .25) * inside
		burning(c, deep * (.6 + .5 * clouds(p, .03, 5, 2)))

	clay.skin(flesh(k, 9, 1.08, .5, .5, more), 5200, fine=1.0, share='body')
	both_claws(k, ends, .125, .0100, .30)
	for number, z in enumerate(np.linspace(-.005, .195, 9)):
		t = (z - .095) / .118
		x = .046 * math.sqrt(max(1 - t * t, .02))
		foot = chest + V(x, -.100 + .025 * abs(t), z)
		long = .052 - .018 * abs(t)
		horn(k, [foot + V(.010, .010, 0), foot + V(-long * .4, -.012, -.004), foot + V(-long * .95, .004, -.010)], .0062, 'chest', toothed, share='tooth', sides=5, lines=4, fine=.8)
	tongue(k, chest)
	two_faced(k, head)
	watching(k, chest)
	rags(k, 'skins', hips + V(0, .01, .08), [(.0, .060, .62, (.085, .075)), (.85, .070, .74, (.085, .075)), (-.85, .070, .70, (.085, .075)), (1.8, .080, .86, (.085, .075)), (-1.8, .080, .82, (.085, .075)), (2.7, .080, .95, (.085, .075)), (-2.7, .080, .92, (.085, .075))], old_cloth('#5a4348', holes=.24), team=(0, 3, 4))
	shroud(k, hips, .24, 1.05, seed=2, trailing=False)
	return k.done([], demonclips.liar(k.rig))


def tongue(k, chest):
	points = [chest + V(0, -.075, .07), chest + V(0, -.150, .03), chest + V(.02, -.185, -.13), chest + V(-.03, -.180, -.33), chest + V(.03, -.200, -.50)]
	chain = k.rig.chain('tongue', 'chest', [tuple(p) for p in points[1:]], stiff=.16, thick=.02, weight=.5)

	def wet(c):
		c.flat()
		x, y = metres(c)
		c.lay('#6d2420')
		c.lay('#2a0a0e', span(noise(x, y, .03, c.seed, 3), .5, .8) * .7)
		c.lay('#d97a4a', np.exp(-(((c.u - .5) / .10) ** 2)) * .6)
		c.lay(AMBER, span(c.v, .25, .0) * .7)
		c.metal = c.metal + .35

	k.m.surf(tube([tuple(p) for p in points], [(0, .022, .012), (.4, .021, .010), (.8, .013, .007), (1, .003, .003)], front=(0, -1, 0)), 6, 14, wet, ('chest',) + tuple(chain), share='tongue', sharp=4)


def two_faced(k, head):
	"""The face it shows: smooth, kindly almost, narrow burning eyes, and a smile that goes round to where its ears would be"""
	clay = k.clay(.0056, 'head')
	at = lambda x, y, z: head + V(x, y, z)
	clay.ball(at(0, .015, .165), (.076, .094, .100), 'head', .03)
	clay.muscle([at(0, -.045, .17), at(0, -.050, .10), at(0, -.046, .050)], [.052, .048, .028], 'head', .03)
	clay.muscle([at(0, .06, .22), at(0, .15, .30), at(0, .30, .33)], [.060, .042, .010], 'head', .05)
	clay.muscle([at(.064, .005, .120), at(.052, -.030, .052), at(0, -.068, .022)], [.018, .017, .018], [(0, 'head'), (.3, 'jaw'), (1, 'jaw')], .02, both=True)
	clay.ball(at(0, -.045, .048), (.040, .038, .022), 'jaw', .02)
	clay.muscle([at(.010, -.090, .178), at(.040, -.082, .190), at(.070, -.035, .205)], [.008, .010, .008], 'head', .014, both=True)
	clay.ball(at(0, -.094, .135), (.008, .010, .022), 'head', .018)
	clay.hollow_ball(at(.034, -.092, .165), (.024, .020, .009), .008, (unit(V(1, 0, .35)), V(0, 1, 0), unit(V(-.35, 0, 1))), both=True)
	clay.hollow_line([at(0, -.110, .070), at(.028, -.092, .074), at(.054, -.050, .092), at(.066, -.010, .116)], [.0055, .0060, .0050, .0020], .003, both=True)
	clay.hollow_ball(at(0, -.050, .072), (.042, .052, .006), .004)
	clay.muscle([at(0, .05, .10), at(0, .05, .02)], [.046, .044], [(0, 'head'), (1, 'neck')], .03)

	def more(c):
		x, y, z = np.abs(c.p[..., 0]), c.p[..., 1] - head[1], c.p[..., 2] - head[2]
		# (it wears a pale face over its own: from above, a pale drop that smiles)
		mask = span(y - .30 * (z - .16), .055, .035) * span(z, .010, .030)
		c.lay('#b3a69f', mask * (.86 - .55 * span(-c.bend, .05, .5)))
		c.lay('#5c4c50', mask * span(clouds(c.p, .045, 12, 4), .50, .78) * .55)
		c.lay('#1d1418', mask * np.exp(-(((x - .034) / .030) ** 2) - ((z - .166) / .019) ** 2) * span(y, -.02, -.05) * .85)
		mouth = np.exp(-(((z - .070 - 10 * x ** 2) / .0065) ** 2)) * span(y, .02, -.01) * span(x, .070, .060)
		c.lay('#1a0806', mouth * .9)
		burning(c, mouth * span(c.open, .6, .3) * .8)

	clay.skin(flesh(k, 11, 1.18, .35, 0, more, .5), 1500, fine=2.4, share='face')
	eyes(k, head + V(.034, -.078, .165), (.0190, .0110, .0070), .33, slit=False)
	for upper in (True, False):
		for number in range(9):
			x = .003 + number * .0070 + (0 if upper else .0035)
			y = float(np.interp(x, (0, .028, .054, .066), (-.106, -.090, -.050, -.012)))
			z = .070 + 10 * x * x
			long = .0125 * (-1 if upper else 1)
			horn(k, [head + V(x, y + .003, z - long * .7), head + V(x, y, z), head + V(x, y + .001, z + long * .5)], .0032, 'head' if upper else 'jaw', toothed, share='small tooth', sides=4, lines=3, fine=.5)


def watching(k, chest):
	"""The fan: three long fingers each side, each with an eye near its nail, on joints of their own (`fan1.l`…)"""
	for number, (turn, long) in enumerate(((.30, .98), (.80, .92), (1.32, .80))):
		foot = chest + V(.055 + .02 * number, .115, .20 - .06 * number)
		go = V(math.sin(turn), .18, math.cos(turn))
		up = V(-math.cos(turn), 0, math.sin(turn))
		points = [foot - go * .06, foot + go * long * .34 + V(0, .10, 0) + up * -.04, foot + go * long * .66 + V(0, .10, 0) + up * .02, foot + go * long * .90 + V(0, -.02, 0) + up * .10]
		for s, x in (('.l', 1), ('.r', -1)):
			joint = 'fan%d%s' % (number + 1, s)
			tip = 'fantip%d%s' % (number + 1, s)
			side = V(x, 1, 1)
			k.joint(joint, 'chest', tuple(foot * side), tuple(points[1] * side))
			k.joint(tip, joint, tuple(points[1] * side), tuple(points[3] * side))
		bones = lambda p, foot=foot, go=go, long=long, number=number: {'fan%d.l' % (number + 1): span((p - foot) @ go, long * .42, long * .28), 'fantip%d.l' % (number + 1): span((p - foot) @ go, long * .28, long * .42)}

		def knuckled(t, v):
			return .010 * (np.exp(-(((v - .36) / .035) ** 2)) + np.exp(-(((v - .70) / .035) ** 2)))

		def paint(c):
			c.flat()
			x, y = metres(c)
			c.lay('#4a4045')
			c.lay('#181318', span(noise(x, y * .3, .03, c.seed, 3), .45, .75) * .8)
			c.lay('#a3969a', np.exp(-(((c.u - .5) / .12) ** 2)) * .5)
			c.lay('#a3969a', (np.exp(-(((c.v - .36) / .03) ** 2)) + np.exp(-(((c.v - .70) / .03) ** 2))) * .5)

		k.m.surf(tube([tuple(p) for p in points], [(0, .036, .036), (.35, .026, .026), (.7, .021, .021), (.9, .030, .026), (1, .016, .016)], front=(0, -1, 0), extra=knuckled), 6, 14, paint, bones, mirror=True, share='watcher', sharp=4)
		end, before = points[3], unit(points[3] - points[2])
		horn(k, [end - before * .02, end + before * .07 + V(0, -.02, 0), end + before * .12 + V(0, -.085, 0)], .0125, 'fantip%d.l' % (number + 1), share='claw', sides=6, lines=5)
		eyes(k, end - before * .035 + V(0, -.012, 0), (.0330, .0230, .0400), 0, share='watching eye', bones='fantip%d.l' % (number + 1))


@person
def painchoir():
	"""They were four who would not let go of each other, and were not made to. They have one body now, and one song"""
	k = Demon('painchoir', ankle=.20, shin=.36, thigh=.36, hipwide=.12, waist=.20, belly=.22, chest=.28, neck=.05, head=.25, shoulder=.20, collar=.07, upper=.32, fore=.34, hand=.17, arm=52, stoop=.10, crane=.06, wide=.8, deep=.9)
	hips, spine, chest, neck, head = at_of(k, 'hips', 'spine', 'chest', 'neck', 'head')
	shoulder, elbow, wrist = at_of(k, 'upperarm.l', 'lowerarm.l', 'hand.l')
	# (four of them, none the like of another: nothing of it is mirrored)
	clay = k.clay(.0100, mirror=False)
	# the lump they have become below
	clay.ball(hips + V(0, .02, .02), (.250, .225, .175), 'hips', .10)
	clay.ball(hips + V(.02, .04, -.16), (.150, .140, .130), 'hips', .08)
	clay.muscle([hips + V(0, .02, .05), spine + V(0, .02, .05), chest + V(0, .01, .10)], [.165, .105, .115], [(0, 'hips'), (.5, 'spine'), (1, 'chest')], .10)
	clay.ball(chest + V(0, .0, .14), (.130, .102, .150), 'chest', .05)
	ribs(clay, chest + V(0, .0, .20), .124, .095, .085, .042, 6, .0095, slope=.05, turn=4)
	arm_of(clay, shoulder, elbow, wrist, .78)
	ends = hand_of(k, clay, wrist, .150, .0095, (.20, .12, .18, .30), .8, both=True)
	open_head(clay, neck, head, ('chest', 'neck', 'head'), 1.0, V(0, -1, .18))
	singers = []
	for number, (root, lean, size) in enumerate((((.17, -.10, .16), (.42, -.34, .84), .92), ((-.19, -.04, .13), (-.58, -.14, .80), .88), ((.03, .17, .20), (.18, .60, .78), .84))):
		singers.append(singer(k, clay, number + 1, hips + V(*root), unit(V(*lean)), size))
	# (sinews that go from one to the other)
	for a, b in ((singers[0][0], chest + V(.09, 0, .16)), (singers[1][0], chest + V(-.09, 0, .16)), (singers[2][0], chest + V(0, .09, .18))):
		clay.muscle([a, (a + b) / 2 - V(0, 0, .05), b], [.032, .018, .030], 'hips', .04)

	def more(c):
		for mouth, way, size in [m for m in clay.mouths]:
			far = np.linalg.norm(c.p - mouth, axis=-1) / size
			c.lay('#120608', span(far, 1.35, .95) * span(c.open, .75, .40) * .9)
			burning(c, span(far, .90, .45) * span(c.open, .42, .16) * .85)
		# (they were pale people. It shows yet, wherever they do not touch)
		c.lay('#a3948d', span(c.open, .35, .80) * span(c.p[..., 2], hips[2] + .05, hips[2] + .38) * (.40 + .35 * span(clouds(c.p, .12, 15, 3), .35, .65)))
		c.lay('#7d3a30', span(clouds(c.p, .10, 14, 3), .56, .85) * .18)

	clay.skin(flesh(k, 13, 1.16, .45, .5, more), 8800, fine=1.0, share='body')
	both_claws(k, ends, .055, .0070, .30)
	for mouth, eyes_, joint, size in clay.sights:
		for spot in eyes_:
			eyes(k, spot, (.0115 * size, .0105 * size, .0085 * size), 0, bones=joint, slit=False, mirror=False, share='small eye')
	crown_of_nails(k, clay)
	bond(k, spine + V(0, .02, .0), spine + V(0, .015, .085), (.128, .120), 'spine', ends=(.24, .18))
	shroud(k, hips, .40, 1.05, seed=5, trailing=False)
	return k.done([], demonclips.choir(k.rig))


def open_head(clay, neck, head, joints, q, face):
	"""A head thrown back, its mouth open as far as it goes. `face`: the way it looks"""
	face = unit(np.array(face, 'f8'))
	up = unit(V(0, 0, 1) - face * face[2])
	side = np.cross(up, face)
	at = lambda x, y, z: head + (side * x - face * y + up * z) * q
	clay.muscle([neck - up * .05 * q, neck + up * .02 * q, at(0, .03, .07)], np.array((.056, .040, .042)) * q, [(0, joints[0]), (.5, joints[1]), (1, joints[2])], .05)
	for x in (1, -1):
		clay.muscle([neck + side * x * .035 * q - up * .03 * q - (-face) * .0, at(.028 * x, .012, .05)], np.array((.013, .010)) * q, [(0, joints[1]), (1, joints[2])], .016)
	clay.ball(at(0, .022, .165), np.array((.074, .092, .088)) * q, joints[2], .03, (side, -face, up))
	clay.ball(at(0, -.030, .125), np.array((.056, .055, .075)) * q, joints[2], .03, (side, -face, up))
	# (the jaw hangs)
	for x in (1, -1):
		clay.muscle([at(.056 * x, .010, .115), at(.050 * x, -.035, .030), at(.016 * x, -.070, -.008)], np.array((.015, .014, .014)) * q, joints[2], .02)
		clay.muscle([at(.010 * x, -.086, .178), at(.040 * x, -.078, .186), at(.064 * x, -.034, .180)], np.array((.009, .011, .009)) * q, joints[2], .012)
		clay.ball(at(.052 * x, -.040, .128), np.array((.018, .022, .012)) * q, joints[2], .014, (side, -face, up))
		clay.hollow_ball(at(.031 * x, -.090, .158), np.array((.018, .018, .013)) * q, .008 * q, (side, -face, up))
	clay.muscle([at(-.018, -.072, -.006), at(.018, -.072, -.006)], np.array((.014, .014)) * q, joints[2], .016)
	clay.ball(at(0, -.088, .130), np.array((.009, .010, .014)) * q, joints[2], .012, (side, -face, up))
	mouth = at(0, -.082, .062)
	clay.hollow_ball(mouth, np.array((.031, .050, .046)) * q, .010, (side, -face, up))
	if not hasattr(clay, 'mouths'):
		clay.mouths, clay.sights = [], []
	clay.mouths.append((mouth, face, .046 * q))
	clay.sights.append((mouth, [at(.031 * x, -.080, .158) for x in (1, -1)], joints[2], q))


def singer(k, clay, number, root, lean, size):
	"""One of the others: a trunk out of the common lump, arms wound about it, a head on a joint of its own (`choir1`, `choirhead1`…)"""
	face = unit(V(lean[0] * 1.2, lean[1] * 1.2 - (.25 if lean[1] < .3 else 0), .25))
	top = root + lean * .46 * size
	neck = top + lean * .07 * size
	head = neck + unit(lean + face * .30) * .055 * size
	body_, head_ = 'choir%d' % number, 'choirhead%d' % number
	k.joint(body_, 'hips', tuple(root), tuple(top))
	k.joint(head_, body_, tuple(neck), tuple(neck + lean * .25 * size))
	side = unit(np.cross(lean, face))
	out = unit(np.cross(side, lean))
	out = out * (1 if out @ face > 0 else -1)
	clay.muscle([root - lean * .06, root + lean * .20 * size, top - lean * .06 * size], np.array((.105, .078, .100)) * size, [(0, 'hips'), (.45, body_), (1, body_)], .08)
	for row in range(5):
		at = top - lean * (.05 + row * .042) * size
		for x in (1, -1):
			clay.muscle([at - out * .085 * size + side * x * .02, at + side * x * (.104 - .006 * row) * size, at + out * .088 * size + side * x * .03 - lean * .02], np.array((.009, .0095, .007)) * size, body_, .010)
	for x in (1, -1):
		shoulder = top + side * x * .125 * size - lean * .01
		clay.muscle([top + side * x * .03, shoulder], np.array((.040, .040)) * size, body_, .04)
		down = root + side * x * (.20 if x > 0 else .16) * size + out * .10
		elbow = (shoulder + down) / 2 + side * x * .10 * size + out * .03
		clay.muscle([shoulder, elbow, down], np.array((.036, .027, .020)) * size, [(0, body_), (.6, body_), (1, 'hips')], .025)
		for finger in range(4):
			start = down + lean * (finger - 1.5) * .022
			clay.muscle([down, start - side * x * .05 + out * .012, start - side * x * .10 - out * .004], [.012, .0095, .006], 'hips', .012)
	open_head(clay, neck, head, (body_, head_, head_), size, face)
	return top, head


def crown_of_nails(k, clay):
	"""Long splinters through all of them, that keep them together"""
	for number, (mouth, eyes_, joint, size) in enumerate(clay.sights):
		middle = (eyes_[0] + eyes_[1]) / 2
		for turn in (-.9, -.3, .3, .9):
			foot = middle + V(math.sin(turn) * .05, .06, .06) * size
			go = unit(V(math.sin(turn) * 1.1, .35, 1.0))
			horn(k, [foot - go * .03, foot + go * .08 * size, foot + go * .19 * size + V(0, .02, 0)], .0075, joint, share='thorn', mirror=False, sides=5, lines=4, fine=.8)


@person
def skinwing():
	"""A skin that was taken off something great and would not lie still. It is stretched between ten long fingers, and flies"""
	k = Demon('skinwing', ankle=1.02, shin=.34, thigh=.34, hipwide=.08, waist=.09, belly=.12, chest=.20, neck=.02, head=.24, shoulder=.15, collar=.05, upper=.24, fore=.30, hand=.17, arm=66, stoop=.40, crane=.22, wide=.7, deep=.7)
	hips, spine, chest, neck, head = at_of(k, 'hips', 'spine', 'chest', 'neck', 'head')
	shoulder, elbow, wrist = at_of(k, 'upperarm.l', 'lowerarm.l', 'hand.l')
	clay = k.clay(.0085)
	clay.muscle([hips + V(0, .06, -.02), hips, spine, chest + V(0, .02, .02)], [.050, .066, .072, .100], [(0, 'hips'), (.4, 'spine'), (1, 'chest')], .05)
	clay.ball(chest + V(0, .02, .08), (.135, .140, .115), 'chest', .05, ((1, 0, 0), (0, .80, .60), (0, -.60, .80)))
	stub(clay, hips, [hips + V(0, .06, -.03), hips + V(0, .24, -.13), hips + V(0, .46, -.20), hips + V(0, .70, -.20)], [.050, .038, .028, .010], 'hips')
	ribs(clay, chest + V(0, .0, .10), .128, .115, .075, .036, 6, .0090, slope=.05, turn=4)
	backbone(clay, [hips + V(0, .10, .04), spine + V(0, .07, .06), chest + V(0, .12, .14), neck + V(0, .09, .05)], ((.25, 'hips'), (.5, 'spine'), (1, 'chest')), 10, .014)
	arm_of(clay, shoulder, elbow, wrist, .66)
	clay.muscle([chest + V(.02, .03, .16), chest + V(.09, .0, .17), shoulder + V(0, 0, .01)], [.040, .038, .040], [(0, 'chest'), (.7, 'chest'), (1, 'upperarm.l')], .035, both=True)
	clay.muscle([chest + V(.05, -.05, .10), shoulder + V(-.01, -.02, -.02)], [.036, .032], 'chest', .03, both=True)
	ends = hand_of(k, clay, wrist, .150, .0095, (.45, .35, .40, .50), .6, both=True)
	clay.muscle([neck + V(0, .06, -.02), neck + V(0, -.01, .02), head + V(0, .02, .06)], [.062, .046, .042], [(0, 'chest'), (.5, 'neck'), (1, 'head')], .05)
	clay.skin(flesh(k, 15, 1.12, .45, .9, None, 1.5), 3900, fine=1.0, share='body')
	both_claws(k, ends, .150, .0115, .45)
	beak(k, head)
	sails(k, chest)
	bond(k, neck + V(0, .040, -.025), neck + V(0, -.015, .030), (.068, .064), 'neck', ends=(.09, .06))
	for number, t in enumerate(np.linspace(0, 1, 6)):
		foot = chest + V(0, .13, .15) + (head + V(0, .06, .12) - chest - V(0, .13, .15)) * t
		long = .15 - .012 * number
		horn(k, [foot - V(0, .02, .03), foot + V(0, .5, .45) * long, foot + V(0, 1.0, .55) * long], .012, 'chest' if t < .3 else 'neck' if t < .8 else 'head', spike_of_bone, mirror=False, share='neck spike', sides=5, lines=4)
	shroud(k, hips + V(0, .20, -.10), .22, 1.1, seed=7, high=.98)
	return k.done([], demonclips.flayer(k.rig))


def beak(k, head):
	"""A long bare skull, two eyes to a side. Its under jaw has come apart in the middle: each half goes its own way, and its throat burns between them"""
	clay = k.clay(.0056, 'head')
	at = lambda x, y, z: head + V(x, y, z)
	clay.muscle([at(0, .10, .135), at(0, -.01, .125), at(0, -.13, .085), at(0, -.27, .020)], [.040, .064, .036, .009], 'head', .03)
	clay.muscle([at(.030, .08, .165), at(.050, -.02, .150), at(.026, -.13, .108), at(.006, -.24, .045)], [.009, .014, .010, .005], 'head', .014, both=True)
	clay.muscle([at(.046, .03, .085), at(.074, -.05, .040), at(.070, -.14, -.012), at(.040, -.22, -.040)], [.019, .017, .013, .006], 'jaw', .010, both=True)
	clay.hollow_ball(at(.048, -.040, .124), (.026, .030, .018), .010, both=True)
	clay.muscle([at(0, -.10, .118), at(0, .02, .185), at(0, .11, .175)], [.006, .012, .010], 'head', .012)
	clay.muscle([at(0, .05, .08), at(0, .06, .01)], [.042, .042], [(0, 'head'), (1, 'neck')], .03)

	def paint(c):
		height = charred(c, 1.0, 17, 1.12, .4, .15)
		ahead = c.p - head
		# (the flesh stops behind the eyes: before them it is bone, stained where it begins)
		bare = span(ahead[..., 1] + (clouds(c.p, .05, 18, 3) - .5) * .09, .045, .005) * span(ahead[..., 2], .0, .03)
		c.lay('#978b78', bare)
		c.lay('#d6c9ae', span(c.bend, .05, .6) * bare * .8)
		c.lay('#4a3a34', span(clouds(c.p, .045, 19, 3, stretch=(1, 3, 1)), .48, .75) * bare * .75)
		c.lay('#2a1a18', bare * span(bare, .95, .4) * .9)
		c.lay('#160c0e', span(-c.bend, .10, .6) * bare * .9)
		throat = span(np.linalg.norm((ahead - V(0, -.03, .055)) / V(.036, .085, .034), axis=-1), 1.25, .8)
		c.lay('#3a0c06', throat)
		burning(c, throat * span(clouds(c.p, .03, 20, 2), .30, .60))
		round_eyes = np.linalg.norm((np.abs(ahead) * V(1, 0, 0) + ahead * V(0, 1, 1) - V(.050, -.040, .124)) / V(1, 1, .8), axis=-1)
		c.lay('#140a0c', span(round_eyes, .044, .024) * .9)
		burning(c, span(round_eyes, .030, .016) * .8)
		c.relief(height * .6, 1.0)

	clay.skin(paint, 1300, fine=1.8, share='face')
	eyes(k, head + V(.046, -.042, .124), (.0190, .0260, .0135), 0, slit=False)
	eyes(k, head + V(.034, -.100, .100), (.0095, .0140, .0070), 0, slit=False, share='small eye')
	for number, t in enumerate(np.linspace(.25, .95, 6)):
		spot = head + V(np.interp(t, (0, 1), (.044, .006)), np.interp(t, (0, 1), (-.02, -.255)), np.interp(t, (0, 1), (.082, .014)))
		horn(k, [spot + V(0, 0, .008), spot - V(0, .002, .016), spot + V(-.002, .006, -.036)], .0048, 'head', toothed, share='tooth', sides=4, lines=3, fine=.6)
	for x, long, up in ((.030, .34, .55), (.050, .24, .30)):
		foot = head + V(x, .07, .150)
		horn(k, [foot - V(0, .03, .01), foot + V(.10, .55, up * .7) * long, foot + V(.05, 1.0, up * 1.3) * long], .015, 'head', share='low horn', sides=7, lines=8)


def sails(k, chest):
	"""Each wing: an arm (`fore`, `foretip`), four fingers, skin between them, more hole than skin at its edge"""
	root = chest + V(.075, .06, .16)
	elbow, wrist = root + V(.46, .10, .26), root + V(.92, -.16, .16)
	tips = [wrist + V(.78, -.10, .10), wrist + V(.66, .46, -.02), wrist + V(.32, .84, -.10), root + V(.62, 1.06, -.16), root + V(.12, .96, -.16)]
	for s, x in (('.l', 1), ('.r', -1)):
		side = V(x, 1, 1)
		k.joint('wing' + s, 'chest', tuple(root * side), tuple(elbow * side))
		k.joint('wingmid' + s, 'wing' + s, tuple(elbow * side), tuple(wrist * side))
		k.joint('wingtip' + s, 'wingmid' + s, tuple(wrist * side), tuple(tips[0] * side))
	horn(k, [root - V(.05, 0, .06), (root + elbow) / 2 + V(0, .02, .03), elbow], .034, 'wing.l', bony_limb, share='wing bone', tip=.62, sides=8, lines=7, fine=1.2)
	horn(k, [elbow - V(.02, 0, 0), (elbow + wrist) / 2 + V(0, 0, .04), wrist], .025, 'wingmid.l', bony_limb, share='wing bone', tip=.62, sides=8, lines=7, fine=1.2)
	horn(k, [wrist, wrist + V(.02, -.12, .06), wrist + V(-.02, -.20, -.02)], .017, 'wingmid.l', spike_of_bone, share='spike', sides=6, lines=6)
	horn(k, [elbow, elbow + V(-.02, -.06, .09), elbow + V(-.02, -.05, .20)], .017, 'wing.l', spike_of_bone, share='spike', sides=6, lines=6)
	hinges = [wrist, wrist, wrist, elbow, root + V(.03, .06, -.06)]
	joints = ['wingtip.l', 'wingtip.l', 'wingmid.l', 'wing.l', 'chest']
	lines = []
	for number, (a, b) in enumerate(zip(hinges, tips)):
		bow = V(0, 0, .11) if number < 4 else V(0, 0, .04)
		names = {}
		for s, x in (('.l', 1), ('.r', -1)):
			side = V(x, 1, 1)
			parent = joints[number] if s == '.l' else joints[number].replace('.l', '.r')
			names[s] = k.rig.chain('ray%d%s' % (number, s), parent, [tuple((a + (b - a) * .4 + bow * .8) * side), tuple((a + (b - a) * .72 + bow * .6) * side), tuple(b * side)], stiff=.40, thick=.02, weight=.10)
		lines.append((a, a + (b - a) * .5 + bow, b, (joints[number],) + tuple(names['.l'])))
		if number < 4:
			horn(k, [a, a + (b - a) * .5 + bow, b, b + unit(b - a) * .08 - V(0, 0, .03)], .0125, lines[-1][3], bony_limb, share='ray', tip=.12, sides=5, lines=10, fine=.8)
	place = lambda line, v: (1 - v)[..., None] ** 2 * line[0] + (2 * v * (1 - v))[..., None] * (line[1] * 2 - (line[0] + line[2]) / 2) + (v ** 2)[..., None] * line[2]
	for number, (one, two) in enumerate(zip(lines[:-1], lines[1:])):
		def pane(u, v, one=one, two=two):
			u, v = np.asarray(u, 'f8'), np.asarray(v, 'f8')
			reach = v * (.97 - .26 * np.sin(u * math.pi) ** .8)
			spot = place(one, reach) * (1 - u)[..., None] + place(two, reach) * u[..., None]
			return spot + V(0, 0, 1) * (np.sin(u * math.pi) * np.sin(np.clip(v, 0, 1) * math.pi * .9) * .05)[..., None]
		k.m.surf(pane, 6, 9, skin_of_wing(number + 7), tuple(dict.fromkeys(one[3] + two[3])), mirror=True, fine=.8, off=(.6, .3, -3), sharp=5, share='pane %d' % number)


@person
def goreram():
	"""What opens gates for them: a wall of grown bone with two arms under it. What was behind it has long since worn away to smoke"""
	k = Demon('goreram', ankle=.14, shin=.44, thigh=.44, hipwide=.16, waist=.12, belly=.24, chest=.42, neck=.02, head=.40, shoulder=.56, collar=.22, upper=.52, fore=.62, hand=.36, arm=64, stoop=.80, crane=.34, wide=1.4, deep=1.4)
	hips, spine, chest, neck, head = at_of(k, 'hips', 'spine', 'chest', 'neck', 'head')
	shoulder, elbow, wrist = at_of(k, 'upperarm.l', 'lowerarm.l', 'hand.l')
	clay = k.clay(.0170)
	clay.ball(chest + V(0, .10, .22), (.400, .420, .330), 'chest', .14, ((1, 0, 0), (0, .85, .52), (0, -.52, .85)))
	clay.ball(chest + V(0, .26, .42), (.290, .270, .180), 'chest', .16)
	clay.muscle([hips + V(0, .06, -.10), spine + V(0, .08, .02), chest + V(0, .04, .10)], [.150, .200, .300], [(0, 'hips'), (.5, 'spine'), (1, 'chest')], .12)
	stub(clay, hips, [hips + V(0, .06, -.06), hips + V(0, .26, -.36), hips + V(0, .62, -.66)], [.130, .090, .040], 'hips')
	clay.muscle([neck + V(.05, .16, .02), chest + V(.32, .16, .42), shoulder + V(.02, .03, .04)], [.160, .190, .150], 'chest', .10, both=True)
	ribs(clay, chest + V(0, .06, .22), .400, .30, .34, .100, 6, .026, slope=.16, turn=4)
	backbone(clay, [hips + V(0, .20, .02), spine + V(0, .28, .10), chest + V(0, .50, .38), neck + V(0, .26, .10)], ((.25, 'hips'), (.5, 'spine'), (1, 'chest')), 11, .036)
	arm_of(clay, shoulder, elbow, wrist, 2.75, fore=1.45)
	ends = hand_of(k, clay, wrist, .360, .046, (.75, .70, .72, .78), .5, both=True, lengths=(.80, .92, .90, .76))
	clay.muscle([neck + V(0, .22, -.06), neck + V(0, .02, .02), head + V(0, .06, .14)], [.300, .270, .215], [(0, 'chest'), (.5, 'neck'), (1, 'head')], .12)

	def more(c):
		between = span(c.open, .36, .16) * span(c.p[..., 2], chest[2] - .25, chest[2] - .05)
		burning(c, between * .7)

	clay.skin(flesh(k, 21, 1.06, .6, .8, more, 1.4), 6400, fine=.8, share='body')
	both_claws(k, ends, .215, .044, .45)
	ram(k, head)
	hump(k, chest, spine)
	upper, fore = elbow - shoulder, wrist - elbow
	leaf(k, shoulder - upper * .14, shoulder + upper * .62, V(.62, 0, .78), (.225, .185), 82, 'upperarm.l', lamed(.8), rise=.05, hook=.05, lift=.02, share='pauldron', lines=7, across=8, fine=.9)
	leaf(k, elbow - fore * .08, elbow + fore * .56, V(.70, .10, .70), (.165, .155), 88, 'lowerarm.l', lamed(.8), rise=.04, hook=.05, lift=.02, lines=7, fine=.9)
	leaf(k, elbow + fore * .40, elbow + fore * 1.0, V(.70, .10, .70), (.155, .128), 84, 'lowerarm.l', lamed(.6), rise=.04, hook=.05, lift=.02, fine=.9)
	bond(k, shoulder + upper * .70, shoulder + upper * .90, (.170, .170), 'upperarm.l', ends=(.34, .26))
	bond(k, (shoulder + upper * .70) * V(-1, 1, 1), (shoulder + upper * .90) * V(-1, 1, 1), (.170, .170), 'upperarm.r', name='bondr', ends=())
	shroud(k, hips, .62, 1.9, seed=9)
	return k.done([], demonclips.rammer(k.rig))


def ram(k, head):
	"""Its head is a plate as wide as a door, ridged and split by what it has broken, two horns curled forward under it"""
	clay = k.clay(.0110, 'head')
	at = lambda x, y, z: head + V(x, y, z)
	clay.ball(at(0, -.04, .16), (.170, .200, .170), 'head', .08)
	clay.muscle([at(.10, .02, .06), at(.10, -.14, -.02), at(0, -.24, -.04)], [.060, .055, .055], [(0, 'head'), (.3, 'jaw'), (1, 'jaw')], .05, both=True)
	# the plate: a boss in the middle, three ridges to each side
	clay.ball(at(0, -.24, .22), (.285, .085, .235), 'head', .04, (V(1, 0, 0), unit(V(0, 1, .30)), unit(V(0, -.30, 1))), tag='plate')
	clay.muscle([at(0, -.32, .44), at(0, -.40, .22), at(0, -.36, .02)], [.060, .100, .060], 'head', .05, tag='plate')
	for low, high in ((.10, .16), (.22, .30), (.33, .44)):
		clay.muscle([at(.05, -.34, low), at(.18, -.30, (low + high) / 2 + .02), at(.32, -.18, high)], [.034, .040, .020], 'head', .03, both=True, tag='plate')
	clay.hollow_ball(at(.155, -.285, .085), (.064, .060, .028), .015, (unit(V(1, 0, .35)), V(0, 1, 0), unit(V(-.35, 0, 1))), both=True)
	clay.muscle([at(0, .10, .14), at(0, .16, .02)], [.150, .150], [(0, 'head'), (1, 'neck')], .06)

	def paint(c):
		height = charred(c, 1.0, 23, 1.05, .5, .15)
		on = c.on('plate', .004)
		c.lay('#8f8474', on)
		c.lay('#3d3230', span(clouds(c.p, .10, 24, 4), .42, .78) * on * .85)
		c.lay('#d8ccb2', span(c.bend, .10, .7) * on * .75)
		c.lay('#1a1216', span(-c.bend, .10, .6) * on * .85)
		scratched = np.abs(clouds(c.p, .030, 26, 2, stretch=(1, 1, 5)) - .5)
		c.lay('#e8dec6', np.exp(-((scratched / .025) ** 2)) * on * .40)
		split = web(c.p, .22, 27, .030) * span(clouds(c.p, .30, 28, 2), .48, .60) * on
		burning(c, split)
		round_eyes = np.linalg.norm((np.abs(c.p) * V(1, 0, 0) + c.p * V(0, 1, 1) - head - V(.155, -.285, .085)) / V(1.0, 1.0, .62), axis=-1)
		c.lay('#1c1012', span(round_eyes, .125, .060) * .9)
		burning(c, span(round_eyes, .080, .045) * .8)
		c.lay('#5a1512', span(clouds(c.p, .13, 29, 3), .56, .68) * span(c.p[..., 2], head[2] + .25, head[2] + .05) * on * .7)
		c.relief(height - split * .01, 1.0)

	clay.skin(paint, 2200, fine=1.2, share='face')
	eyes(k, head + V(.155, -.268, .088), (.048, .036, .0200), .33, slit=False)
	horn(k, [at(.24, -.10, .34), at(.42, .02, .40), at(.58, -.06, .28), at(.60, -.28, .10), at(.48, -.46, .06), at(.36, -.52, .14)], .085, 'head', spike_of_bone, share='great horn', sides=10, lines=18, fine=1.3, root=1.0)
	for number in range(5):
		x = .02 + number * .032
		spot = at(x, -.30 + number * .018, -.005 + number * .010)
		horn(k, [spot - V(0, 0, .03), spot + V(0, -.02, .03), spot + V(0, -.01, .085 + .03 * (number % 2))], .013, 'jaw', toothed, share='tooth', sides=5, lines=4, fine=.7)


def hump(k, chest, spine):
	"""Stakes, spears and a gate's own timbers have been left in its back, among bones of its own"""
	for x, y, z, out, back, up, long, wide in ((.12, .46, .52, .20, .55, .85, .62, .050), (.26, .34, .52, .55, .35, .82, .52, .046), (.10, .58, .34, .14, .90, .48, .52, .046), (.30, .44, .30, .60, .66, .45, .40, .040)):
		foot = chest + V(x, y, z)
		go = unit(V(out, back, up))
		horn(k, [foot - go * .12, foot + go * long * .45 + V(0, .06, 0), foot + go * long * .85 + V(0, .04, .04), foot + go * long + V(0, -.03, .10)], wide, 'chest', spike_of_bone, share='bone spike', sides=7, lines=8, fine=1.0, root=.95)

	def wood_(c):
		wood(c, '#5a4636')
		c.flat()
		c.lay('#1c1412', span(c.v, .75, 1.0) * .8 + span(c.v, .12, 0) * .8)

	for x, y, z, go, long in ((-.16, .30, .60, (-.30, .10, .95), .72), (.02, .40, .56, (.22, .40, .90), .60)):
		foot, go = chest + V(x, y, z), unit(V(*go))
		k.m.surf(tube([tuple(foot - go * .10), tuple(foot + go * long * .5), tuple(foot + go * long)], [(0, .020, .020), (.9, .017, .017), (.95, .012, .008), (1, .002, .002)]), 6, 5, wood_, 'chest', share='stake', fine=.9)


@person
def rendling():
	"""What Mother Rend takes out of people: a mouth, two hooks, and nothing else yet"""
	k = Demon('rendling', size=512, ankle=.05, shin=.13, thigh=.13, hipwide=.05, waist=.04, belly=.05, chest=.11, neck=.01, head=.14, shoulder=.13, collar=.05, upper=.17, fore=.21, hand=.09, arm=58, stoop=.14, crane=.09, wide=.5, deep=.5)
	hips, spine, chest, neck, head = at_of(k, 'hips', 'spine', 'chest', 'neck', 'head')
	shoulder, elbow, wrist = at_of(k, 'upperarm.l', 'lowerarm.l', 'hand.l')
	clay = k.clay(.0085)
	clay.muscle([hips + V(0, .02, .0), spine + V(0, .04, .02), chest + V(0, .05, .05), neck + V(0, .03, .0), head + V(0, .02, .04)], [.052, .062, .092, .066, .058], [(0, 'hips'), (.2, 'spine'), (.5, 'chest'), (.8, 'neck'), (1, 'head')], .04)
	clay.muscle([chest + V(.02, .05, .07), (chest + shoulder) / 2 + V(0, .03, .05), shoulder], [.055, .046, .034], [(0, 'chest'), (.7, 'chest'), (1, 'upperarm.l')], .035, both=True)
	for number in range(4):
		clay.ball(chest + V(0, .135 - .02 * number, .11 - .055 * number), (.012, .018, .012), 'chest' if number < 3 else 'spine', .012)
	stub(clay, hips, [hips + V(0, .05, .03), hips + V(0, .14, -.08), hips + V(0, .27, -.20), hips + V(0, .40, -.24)], [.056, .042, .026, .010], 'hips')
	clay.ball(head + V(0, .0, .055), (.080, .088, .064), 'head', .04)
	clay.muscle([head + V(.066, .01, .035), head + V(.052, -.060, -.010), head + V(0, -.092, -.018)], [.018, .016, .017], [(0, 'head'), (.3, 'jaw'), (1, 'jaw')], .016, both=True)
	clay.muscle([head + V(.006, -.084, .080), head + V(.040, -.076, .098), head + V(.072, -.034, .098)], [.010, .015, .011], 'head', .010, both=True)
	clay.hollow_ball(head + V(.040, -.080, .077), (.022, .024, .011), .006, both=True)
	clay.hollow_ball(head + V(0, -.075, .020), (.055, .070, .026), .010)
	clay.muscle([shoulder - V(.05, 0, 0), shoulder, elbow, wrist], [.030, .028, .018, .020], arm_bones('.l'), .025, both=True)

	def more(c):
		inside = span(np.linalg.norm((c.p - head - V(0, -.06, .020)) / V(.058, .070, .030), axis=-1), 1.12, .92)
		c.lay('#5a1408', inside)
		burning(c, inside * span(c.open, .8, .35))
		# (skin like bone on head and back: small as it is, that is all one sees of it from above)
		c.lay('#c9baa2', (1 - inside) * span(c.n[..., 2] + .8 * c.n[..., 1], -.15, .45) * (.62 + .25 * span(clouds(c.p, .06, 33, 3), .35, .65)))
		c.lay('#8a3a2c', span(clouds(c.p, .05, 32, 3), .56, .74) * .40)

	clay.skin(flesh(k, 31, 1.22, .3, .5, more), 1500, fine=1.0, share='body')
	way, back = (V(*w) for w in k.rig.ways['.l'])
	for turn, long in ((-.35, .20), (.25, .24)):
		side = unit(np.cross(way, back))
		foot = wrist + side * turn * .03
		horn(k, [foot - way * .02, foot + way * long * .5 + side * turn * .05 + back * .02, foot + way * long + side * turn * .06 - back * .09], .017, 'hand.l', clawed, share='claw', sides=5, lines=5)
	for upper in (True, False):
		for number in range(4):
			x = .008 + number * .016
			spot = head + V(x, -.094 + x * .55, .045 if upper else -.004)
			long = .036 * (-1 if upper else 1)
			horn(k, [spot - V(0, 0, long * .3), spot + V(0, -.006, long * .5), spot + V(0, .004, long)], .0062, 'head' if upper else 'jaw', toothed, share='tooth', sides=4, lines=2, fine=.8)
	eyes(k, head + V(.040, -.062, .076), (.0125, .0090, .0064), .42, slit=False)
	for x, z, long in ((.0, .10, .10), (.045, .085, .08)):
		foot = chest + V(x, .11, z)
		horn(k, [foot - V(0, .03, .01), foot + V(x, .5, .4) * long, foot + V(x, .9, 1.1) * long], .011, 'chest', spike_of_bone, mirror=x > 0, share='bone spike', sides=4, lines=3)
	bond(k, neck + V(0, .040, -.030), neck + V(0, .028, .010), (.076, .074), 'neck', ends=(.12, .08))
	shroud(k, hips, .11, .42, name='smoke', seed=3)
	return k.done([], demonclips.scuttler(k.rig))
