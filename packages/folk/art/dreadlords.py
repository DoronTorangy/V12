"""
The great ones of the Dreadmourn after the first, and those who serve them on two legs: who raises their dead, who took their bargain, and a king who
was let sleep for thirty years and no longer. (`dreadmourn.py` says what they are made of)
"""
import math

import numpy as np

import lordclips
from demonclips import FULL
from brush import noise, rgb, span
from clay import clouds, web
from demon import AMBER, AMBERHOT, Demon, bond, bony, brow_lids, burning, charred, horn, lamed, leaf, toothed
from demonparts import (
	arm_of,
	backbone,
	both_claws,
	claws,
	cold_fire,
	eyes,
	foot_of,
	hand_of,
	leg_of,
	old_cloth,
	rags,
	ribs,
	spike_of_bone,
	talons,
)
from form import V, tube
from heads.hair import wisps
from model import unit
from stuff import metres

people = {}


def person(make):
	people[make.__name__] = make
	return make


def flesh(k, seed=1, tone=1.05, ash=.5, embers=.6, more=None, relief=1.0):
	"""The paint of a body of clay: burnt flesh, and what else `more(c)` lays on it"""
	def paint(c):
		height = charred(c, 1.0, seed, tone, ash, embers)
		if more:
			more(c)
		c.relief(height, relief)
	return paint


def at_of(k, *names):
	return [k.J(name) for name in names]


# ------------------------------------------------------------ who raises them
@person
def bonewright():
	"""It mends what the war leaves and sends it back. A yoke of backbone lies over its shoulders, hung with those it has not finished; the needle is for the threading"""
	k = Demon('bonewright', ankle=.27, shin=.42, thigh=.42, hipwide=.10, waist=.12, belly=.18, chest=.28, neck=.05, head=.28, shoulder=.225, collar=.075, upper=.35, fore=.37, hand=.18, foot=.26, toe=.12, arm=58, stoop=.26, crane=.18, feet=.05, wide=.75, deep=.8)
	k.move('lowerleg', .130, -.130, .72)
	k.move('foot', .150, .105, .27)
	k.move('toes', .155, -.060, .060)
	hips, spine, chest, neck, head = at_of(k, 'hips', 'spine', 'chest', 'neck', 'head')
	shoulder, elbow, wrist, hip, knee, hock, toes = at_of(k, 'upperarm.l', 'lowerarm.l', 'hand.l', 'upperleg.l', 'lowerleg.l', 'foot.l', 'toes.l')
	clay = k.clay(.0095)
	clay.ball(hips + V(0, .01, 0), (.105, .085, .085), 'hips', .05)
	clay.muscle([hips, spine + V(0, .02, .03), chest + V(0, .02, .02)], [.070, .062, .085], [(0, 'hips'), (.5, 'spine'), (1, 'chest')], .05)
	clay.ball(chest + V(0, .03, .13), (.150, .125, .165), 'chest', .05, ((1, 0, 0), (0, .92, .38), (0, -.38, .92)))
	clay.muscle([chest + V(.02, .13, .26), chest + V(.11, .09, .25), shoulder], [.045, .052, .036], 'chest', .05, both=True)
	ribs(clay, chest + V(0, .025, .18), .144, .115, .10, .044, 6, .0105, slope=.06, turn=4)
	arm_of(clay, shoulder, elbow, wrist, .84)
	leg_of(clay, hip, knee, hock, .80)
	feet = foot_of(clay, hock, toes, .84)
	clay.muscle([neck + V(0, .07, -.03), neck + V(0, .0, .02), head + V(0, .03, .08)], [.066, .048, .044], [(0, 'chest'), (.5, 'neck'), (1, 'head')], .05)
	ends = hand_of(k, clay, wrist, .165, .0105, (.34, .26, .34, .44), .7)
	grip = hand_of(k, clay, k.J('hand.r'), .160, .0110, .96, .10, '.r')
	clay.skin(flesh(k, 41, 1.12, .45, .20), 5000, fine=1.0, share='body')
	talons(k, feet, .090, .013)
	claws(k, ends, .105, .0095, 'hand.l', .35)
	claws(k, grip, .070, .0095, 'hand.r', .35)
	ox_skull(k, head)
	yoke(k, chest)
	hides = old_cloth('#6a5148', burnt='#8a4a38', holes=.22)
	rags(k, 'hides', hips + V(0, .01, .08), [(0.0, .085, .74, (.115, .100)), (.95, .090, .84, (.115, .100)), (-.95, .090, .88, (.115, .100)), (1.9, .100, .92, (.115, .100)), (-1.9, .100, .96, (.115, .100)), (2.8, .105, 1.00, (.115, .100)), (-2.8, .105, .98, (.115, .100))], hides, team=(0, 5))
	cowl(k, chest, neck)
	return k.done([('marrow_needle', 'handslot.r')], lordclips.mender(k.rig))


def cowl(k, chest, neck):
	"""Skins sewn together over the shoulders, stitched in sinew, hanging in points"""
	def drawn(u, v):
		a = (np.asarray(u, 'f8') * 2 - 1) * math.pi * .86
		v = np.asarray(v, 'f8')
		wide = np.interp(v, (0, .3, 1), (.075, .200, .295))
		deep = np.interp(v, (0, .3, 1), (.080, .160, .210))
		drop = np.interp(v, (0, .3, 1), (.05, -.05, -.34)) - v * .06 * np.cos(a * 5)
		return neck + np.stack([np.sin(a) * wide, .05 + np.cos(a) * deep, drop - .03 + .05 * np.cos(a) * v], -1)

	def paint(c):
		c.flat()
		x, y = metres(c)
		c.lay('#6d5449')
		c.lay('#37282a', span(noise(x, y, .11, 3, 4), .42, .75) * .8)
		c.lay('#a08070', span(noise(x, y, .05, 9, 3), .6, .85) * .45)
		for at in (.14, .33, .52, .71, .88):
			line = c.u - at - .012 * np.sin(c.v * 14 + at * 30)
			c.lay('#1c1216', np.exp(-((line / .006) ** 2)))
			stitch = np.exp(-((line / .018) ** 2)) * (np.abs(np.mod(c.v * 13, 1) - .5) < .16)
			c.lay('#d6c39a', stitch * .9)
			c.high = c.high - .006 * np.exp(-((line / .012) ** 2))
		c.lay('#161014', span(c.v, .70, 1.0) * .75)
		c.cut(span(noise(x, y * .3, .05, 12, 3) + (1 - c.v) * 2.4, .42, .50))

	k.m.surf(drawn, 16, 6, paint, lambda p: {'chest': span(p[:, 2], neck[2] - .02, neck[2] - .12) * .8 + .2, 'neck': span(p[:, 2], neck[2] - .10, neck[2]) * .6}, off=tuple(neck + V(0, .05, -.3)), fine=1.0, share='rag cowl', sharp=4)


def ox_skull(k, head):
	"""The long skull of some drawer of ploughs, worn or grown: it no longer matters"""
	clay = k.clay(.0058, 'head')
	at = lambda x, y, z: head + V(x, y, z)
	clay.ball(at(0, .015, .180), (.082, .092, .078), 'head', .03)
	clay.muscle([at(0, -.04, .190), at(0, -.13, .110), at(0, -.205, .010), at(0, -.225, -.045)], [.066, .054, .040, .034], 'head', .03, flat=((1, 0, 0), .86))
	clay.muscle([at(.074, .00, .185), at(.076, -.055, .150), at(.040, -.150, .055)], [.018, .017, .010], 'head', .014, both=True)
	clay.muscle([at(.012, -.095, .215), at(.054, -.085, .222), at(.084, -.020, .225)], [.012, .016, .012], 'head', .014, both=True)
	clay.muscle([at(0, -.10, .185), at(0, -.18, .085), at(0, -.225, .0)], [.013, .012, .008], 'head', .012)
	clay.hollow_ball(at(.056, -.078, .172), (.030, .030, .024), .010, both=True)
	clay.hollow_line([at(.013, -.220, .062), at(.015, -.250, .010), at(.010, -.262, -.030)], [.010, .013, .008], .006, both=True)
	clay.hollow_ball(at(.060, -.150, .080), (.018, .040, .040), .015, both=True)
	clay.muscle([at(.056, .01, .110), at(.046, -.07, .040), at(.018, -.180, -.075)], [.016, .014, .012], 'jaw', .010, both=True)
	clay.muscle([at(0, .05, .10), at(0, .06, .01)], [.046, .046], [(0, 'head'), (1, 'neck')], .03)

	def paint(c):
		c.lay('#b3a288')
		c.lay('#5a4638', span(clouds(c.p, .07, 43, 4), .42, .78) * .85)
		c.lay('#e2d6ba', span(c.bend, .10, .75) * .75)
		c.lay('#1a1114', span(-c.bend, .08, .65) * .85)
		c.lay('#120b0e', span(c.open, .55, .20) * .90)
		cracks_ = web(c.p, .060, 44, .035) * span(clouds(c.p, .10, 45, 2), .46, .62)
		c.lay('#20151a', cracks_ * .85)
		# (signs burnt into the brow)
		x, z = c.p[..., 0], c.p[..., 2] - head[2]
		ring = np.abs(np.hypot(x, (z - .235) * 1.0) - .020)
		sign = np.maximum(np.exp(-((ring / .0028) ** 2)), np.exp(-((x / .0024) ** 2)) * span(np.abs(z - .215), .050, .046)) * span(c.p[..., 1], head[1] + .01, head[1] - .02)
		burning(c, sign * .8)
		c.lay('#2a1d20', span(c.p[..., 2], head[2] + .06, head[2] + .0) * span(c.p[..., 1], head[1] - .02, head[1] + .02) * .8)
		c.relief(clouds(c.p, .016, 46, 2) * .0018 - cracks_ * .003, .9)

	clay.skin(paint, 1900, fine=2.2, share='face')
	eyes(k, head + V(.054, -.070, .172), (.0160, .0140, .0130), .1, slit=False)
	for number in range(6):
		spot = at(.040 - number * .0045, -.115 - number * .020, .030 - number * .016)
		horn(k, [spot + V(0, 0, .012), spot - V(0, 0, .008), spot - V(0, -.002, .024)], .0070, 'head', toothed, share='tooth', sides=4, lines=2, fine=.6, tip=.5)
	horn(k, [at(.070, .01, .225), at(.150, .02, .255), at(.215, -.01, .235), at(.250, -.06, .280)], .030, 'head', share='low horn', sides=8, lines=10)


def yoke(k, chest):
	"""A length of some great backbone, across; skulls and long bones on cords from it"""
	middle = chest + V(0, .150, .370)
	k.joint('yoke', 'chest', tuple(middle), tuple(middle + V(.3, 0, 0)))
	line = [middle + V(x, .02 + .10 * abs(x), .06 - .12 * abs(x) ** 1.5) for x in (-.86, -.45, 0, .45, .86)]

	def beads(t, v):
		return .017 * np.cos(v * 23 * math.tau) + .030 * np.exp(-(((np.abs(t) - math.pi * .5) / .45) ** 2)) * (np.cos(v * 23 * math.tau) > 0)

	k.m.surf(tube([tuple(p) for p in line], [(0, .018, .018), (.12, .032, .032), (.5, .046, .046), (.88, .032, .032), (1, .018, .018)], front=(0, -1, 0), extra=beads), 8, 69, bony, 'yoke', share='backbone', fine=1.0, sharp=4)
	for x, drop in ((.80, .34), (.58, .52), (.34, .28)):
		for side in (1, -1):
			top = middle + V(x * side, .02 + .10 * x, .03 - .12 * x ** 1.5)
			long = drop * (1.0 if side > 0 else 1.25)
			chain = k.rig.chain('hung%d%s' % (int(x * 100), '.l' if side > 0 else '.r'), 'yoke', [tuple(top), tuple(top - V(0, 0, long * .5)), tuple(top - V(0, 0, long)), tuple(top - V(0, 0, long + .14))], stiff=.03, thick=.03, weight=1.0)

			def cord(c):
				c.flat()
				c.lay('#8a6a4c')
				c.lay('#2c1c18', span(np.abs(np.mod(c.v * 14 + c.u, 1) - .5), .2, .5) * .8)

			k.m.surf(tube([tuple(top), tuple(top - V(0, 0, long * .5)), tuple(top - V(0, 0, long))], [(0, .007, .007), (1, .007, .007)], front=(0, -1, 0)), 4, 6, cord, tuple(chain) + ('yoke',), share='cord', fine=.6)
			small_skull(k, top - V(0, 0, long + .055), .068 if x != .58 else .060, chain[-1], side * .5)


def small_skull(k, at, size, bones, turn):
	"""Somebody's"""
	def ball(u, v):
		a, b = np.asarray(u, 'f8') * math.tau, (np.asarray(v, 'f8') - .5) * math.pi
		face = np.exp(-((np.angle(np.exp(1j * (a - math.pi))) / 1.0) ** 2))
		r = 1 - .22 * face * span(np.sin(b), .0, .8)
		wide = np.interp(np.asarray(v, 'f8'), (0, .45, .75, 1), (1, 1, .72, .62))
		q = np.stack([np.sin(a) * np.cos(b) * wide * r, np.cos(a) * np.cos(b) * 1.12 * r, -np.sin(b) * 1.18], -1) * size
		c, s = math.cos(turn), math.sin(turn)
		return at + np.stack([q[..., 0] * c - q[..., 1] * s, q[..., 0] * s + q[..., 1] * c, q[..., 2]], -1)

	def paint(c):
		bony(c)
		x, z = (c.u - .5) * 2 * 2.6, (c.v - .5) * 2.4
		for side in (1, -1):
			hole = np.hypot((x - side * .42) / .27, (z - .10) / .25)
			c.lay('#0e080a', span(hole, 1.1, .8))
			lit = span(hole, .55, .1)
			c.lay(AMBER, lit)
			c.shines(lit)
		c.lay('#0e080a', span(np.hypot(x / .10, (z - .42) / .14), 1.1, .8))
		rows = span(np.abs(z - .78), .16, .13) * span(np.abs(x), .50, .42)
		c.lay('#2a1c1a', rows * .8)
		c.lay('#e4d8bc', rows * (np.abs(np.mod(x * 8, 1) - .5) < .36) * span(np.abs(z - .78), .14, .11) * (np.abs(z - .78) > .02))

	k.m.surf(ball, 10, 8, paint, bones, off=tuple(at), share='hung skull', fine=1.4)


# ------------------------------------------------------------ who took the bargain
@person
def promisebound():
	"""He was promised that his village would live. It does; it does not open its doors to him. The hand that signed is not his any more, and it is still growing"""
	k = Demon('promisebound', ankle=.12, shin=.42, thigh=.42, hipwide=.12, waist=.12, belly=.17, chest=.31, neck=.03, head=.265, shoulder=.265, collar=.09, upper=.33, fore=.32, hand=.17, foot=.22, toe=.09, arm=56, stoop=.12, crane=.05, wide=.95, deep=.95)
	r = k.rig
	# (his right arm has outgrown the rest of him)
	from mathutils import Vector
	a, way1, way2 = k.J('upperarm.r'), k.J('lowerarm.r') - k.J('upperarm.r'), k.J('hand.r') - k.J('lowerarm.r')
	for name, at in (('upperarm.r', a + V(-.05, 0, .03)), ('lowerarm.r', a + V(-.05, 0, .03) + way1 * 1.22), ('hand.r', a + V(-.05, 0, .03) + way1 * 1.22 + way2 * 1.42), ('handslot.r', a + V(-.05, 0, .03) + way1 * 1.22 + way2 * 1.42 + k.J('handslot.r') - k.J('hand.r'))):
		r.joints[name] = (r.joints[name][0], Vector(tuple(at)))
	hips, spine, chest, neck, head = at_of(k, 'hips', 'spine', 'chest', 'neck', 'head')
	clay = k.clay(.0100, mirror=False)
	clay.ball(hips + V(0, .0, .0), (.150, .115, .105), 'hips', .05)
	clay.muscle([hips + V(0, 0, .03), spine + V(0, 0, .03), chest + V(0, 0, .03)], [.128, .122, .140], [(0, 'hips'), (.5, 'spine'), (1, 'chest')], .06, flat=((0, 1, 0), .82))
	clay.ball(chest + V(0, .01, .15), (.185, .130, .180), 'chest', .05)
	clay.ball(chest + V(-.09, .06, .24), (.150, .135, .120), 'chest', .07)
	for s, x in (('.l', 1), ('.r', -1)):
		q = 1.05 if x > 0 else 1.62
		shoulder, elbow, wrist = k.J('upperarm' + s), k.J('lowerarm' + s), k.J('hand' + s)
		clay.muscle([neck + V(x * .02, .05, -.01), chest + V(x * .12, .04, .28), shoulder], np.array((.045, .056, .044)) * (1 if x > 0 else 1.4), 'chest', .05)
		clay.muscle([chest + V(x * .02, -.105, .22), chest + V(x * .09, -.115, .19), shoulder - V(x * .03, .03, .02)], np.array((.036, .060, .040)) * (1 if x > 0 else 1.25), 'chest', .05)
		arm_of(clay, shoulder, elbow, wrist, q, s, both=False, fore=1.0 if x > 0 else 1.25)
		hip, knee, foot, toes = k.J('upperleg' + s), k.J('lowerleg' + s), k.J('foot' + s), k.J('toes' + s)
		clay.muscle([hip, (hip + knee) / 2 + V(0, -.01, 0), knee, (knee + foot) / 2 + V(0, .022, .02), foot + V(0, 0, .02)], [.098, .088, .060, .064, .046], [(0, 'hips'), (.1, 'upperleg' + s), (.42, 'upperleg' + s), (.56, 'lowerleg' + s), (1, 'lowerleg' + s)], .05)
		clay.muscle([foot + V(0, .045, -.045), toes + V(0, .04, .02), toes + V(0, -.055, .0)], [.045, .050, .034], [(0, 'foot' + s), (.6, 'foot' + s), (1, 'toes' + s)], .04, flat=((0, 0, 1), .8))
	clay.muscle([chest + V(-.02, -.11, .27), neck + V(0, .01, .02), head + V(0, .02, .07)], [.055, .062, .058], [(0, 'chest'), (.5, 'neck'), (1, 'head')], .05)
	small = hand_of(k, clay, k.J('hand.l'), .130, .0125, .95, .10, '.l')
	great = hand_of(k, clay, k.J('hand.r'), .270, .0210, (.42, .34, .36, .46), .8, '.r')

	def changed(c):
		"""(how far it has gone with him, at a place: 1 all demon)"""
		p = c.p
		# (it did not take him evenly: over to one side at the breast, back across the belly, and fingers of it run ahead)
		wander = .095 * np.sin((p[..., 2] - hips[2]) * 7.5 + 2.2) * span(p[..., 2], neck[2] + .05, neck[2] - .12)
		reach = p[..., 0] + wander + .52 * (clouds(p, .19, 51, 3) - .5) + .16 * (clouds(p, .050, 58, 2) - .5) + .10 * np.clip(chest[2] - p[..., 2], -.3, 1.2)
		return span(reach, .055, .015), reach

	def paint(c):
		height = charred(c, 1.0, 52, 1.08, .45, .30, wet=1.0)
		gone, reach = changed(c)
		self_ = 1 - gone
		# what he still has on: mail to the elbow, leather below it, breeches, boots
		p = c.p
		mail = span(p[..., 2], hips[2] - .10, hips[2] - .06) * span(np.linalg.norm(p - k.J('hand.l'), axis=-1), .20, .24)
		rows = np.sin(p[..., 2] / .0115 * math.pi) * np.sin((p[..., 0] + p[..., 1]) / .0115 * math.pi)
		c.lay('#6b6a70', mail * self_)
		c.lay('#2a2930', mail * self_ * span(rows, .1, -.6) * .9)
		c.lay('#b8b6bc', mail * self_ * span(rows, .4, .95) * .7)
		c.metal = np.maximum(c.metal, np.asarray(mail * self_ * .35, 'f4'))
		wool = 1 - span(p[..., 2], hips[2] - .10, hips[2] - .06)
		c.lay('#4d4440', wool * self_)
		c.lay('#2c2628', wool * self_ * span(clouds(p, .05, 53, 3), .45, .7) * .7)
		boot = span(p[..., 2], .36, .34)
		c.lay('#4a3226', boot * self_)
		c.lay('#22160f', boot * self_ * span(clouds(p, .04, 54, 3), .5, .75) * .8)
		skin = span(np.linalg.norm(p - k.J('hand.l'), axis=-1), .24, .20) + span(p[..., 2], neck[2] - .01, neck[2] + .02)
		c.lay('#a98672', np.clip(skin, 0, 1) * self_)
		c.lay('#6a4238', np.clip(skin, 0, 1) * self_ * span(-c.bend, .1, .6) * .6)
		# (the edge it has come to: burning, the skin round it dead)
		edge = np.exp(-(((reach - .040) / .010) ** 2)) * (.35 + .65 * span(clouds(p, .06, 55, 2), .40, .60))
		c.lay('#1a0e10', np.exp(-(((reach - .062) / .022) ** 2)) * .75)
		burning(c, edge)
		veins = np.exp(-((np.abs(clouds(p, .07, 56, 3) - .5) / .014) ** 2)) * span(reach, .20, .06) * self_
		c.lay('#3a1418', veins * .8)
		c.relief(height * gone + rows * mail * self_ * .0012, 1.0)

	clay.skin(paint, 7000, fine=1.0, share='body')
	claws(k, great, .200, .0200, 'hand.r', .42)
	half_face(k, head)
	shoulder, elbow, wrist = at_of(k, 'upperarm.r', 'lowerarm.r', 'hand.r')
	upper, fore = elbow - shoulder, wrist - elbow
	for start, end, out, rise in ((.12, .68, V(-.62, -.05, .78), .03), (-.22, .30, V(-.55, -.05, .84), .05)):
		leaf(k, shoulder + upper * start, shoulder + upper * end, out, (.105, .088), 84, 'upperarm.r', lamed(.9), rise=rise, hook=.04, mirror=False, share='pauldron', across=8)
	leaf(k, elbow - fore * .05, elbow + fore * .60, V(-.55, .20, .80), (.078, .066), 84, 'lowerarm.r', lamed(.9), rise=.03, hook=.03, mirror=False, lines=7)
	leaf(k, elbow + fore * .42, elbow + fore * 1.0, V(-.55, .20, .80), (.068, .054), 80, 'lowerarm.r', lamed(.6), rise=.02, hook=.03, mirror=False)
	for x, y, z, go, long in ((-.13, .13, .32, (-.35, .55, .85), .30), (-.20, .09, .30, (-.70, .35, .75), .24), (-.05, .14, .26, (-.05, .80, .65), .24), (-.12, .15, .16, (-.30, .90, .35), .18)):
		foot, go = chest + V(x, y, z), unit(V(*go))
		horn(k, [foot - go * .05, foot + go * long * .5 + V(0, .03, 0), foot + go * long + V(0, -.01, .04)], .022, 'chest', spike_of_bone, mirror=False, share='bone spike', sides=6, lines=7)
	# (his surcoat, torn off on the one side; a pauldron of his own on the other)
	rags(k, 'coat', hips + V(0, 0, .085), [(.12, .115, .52, (.160, .125)), (1.25, .110, .50, (.160, .125)), (2.75, .125, .60, (.160, .125)), (-2.6, .090, .34, (.160, .125))], old_cloth('#5a4c46', holes=.16), team=(0, 1, 2), out=.08)
	own_left, own_elbow = k.J('upperarm.l'), k.J('lowerarm.l')

	def steel(c):
		c.flat()
		x, y = metres(c)
		c.lay('#77777e')
		c.lay('#3c3a40', span(noise(x, y, .06, 5, 3), .45, .75) * .75)
		c.lay('#7a4a30', span(noise(x, y, .035, 8, 3), .58, .75) * .6)
		side = np.abs(c.u - .5) * 2
		c.lay('#c2c0c4', span(np.minimum((1 - side) * c.wide * .5, (1 - c.v) * c.tall), .010, .004) * .8)
		c.metal = c.metal + .6

	leaf(k, own_left - (own_elbow - own_left) * .22, own_left + (own_elbow - own_left) * .46, V(.55, 0, .84), (.098, .086), 96, 'upperarm.l', steel, rise=.01, mirror=False, share='steel', point=.5, across=8)
	bond(k, k.J('hand.r') - fore * .30, k.J('hand.r') - fore * .10, (.066, .062), 'lowerarm.r', ends=(.26, .20), front=(0, -1, 0))
	return k.done([('broken_oath', 'handslot.l')], lordclips.bound(k.rig))


def half_face(k, head):
	"""One half of it is still a man's, forty and tired, its eye wide open. He sees everything"""
	clay = k.clay(.0050, 'head', mirror=False)
	at = lambda x, y, z: head + V(x, y, z)
	clay.ball(at(0, .025, .175), (.080, .100, .092), 'head', .03)
	clay.muscle([at(0, -.045, .185), at(0, -.055, .120), at(0, -.052, .060)], [.058, .054, .040], 'head', .03)
	clay.muscle([at(0, -.092, .160), at(0, -.112, .128), at(0, -.118, .108)], [.010, .011, .012], 'head', .014, flat=((1, 0, 0), .85))
	for x in (1, -1):
		big = 1 if x > 0 else 1.35
		clay.muscle([at(x * .006, -.096, .172), at(x * .040, -.092, .180), at(x * .070, -.045, .176)], np.array((.009, .0105, .009)) * big, 'head', .012)
		clay.muscle([at(x * .066, -.004, .140), at(x * .056, -.050, .112), at(x * .030, -.076, .096)], np.array((.016, .018, .012)) * big, 'head', .02)
		clay.ball(at(x * .012, -.104, .105), (.008, .009, .007), 'head', .008)
		clay.hollow_ball(at(x * .033, -.102, .150), (.021, .018, .011), .009, (unit(V(1, 0, -.05 if x > 0 else -.32)), V(0, 1, 0), unit(V(.05 if x > 0 else .32, 0, 1))))
		clay.muscle([at(x * .064, .005, .110), at(x * .056, -.022, .046), at(x * .022, -.072, .016)], np.array((.016, .017, .018)) * big, [(0, 'head'), (.3, 'jaw'), (1, 'jaw')], .02)
		clay.muscle([at(0, -.106, .0755), at(x * .018, -.100, .0745), at(x * (.034 if x > 0 else .048), -.080 if x > 0 else -.062, .0720 if x > 0 else .088)], [.0060, .0055, .0030], 'head', .007)
		clay.muscle([at(0, -.103, .0600), at(x * .017, -.097, .0605), at(x * (.032 if x > 0 else .046), -.079 if x > 0 else -.062, .0655 if x > 0 else .078)], [.0068, .0060, .0030], 'jaw', .007)
	clay.ball(at(0, -.082, .022), (.022, .020, .018), 'jaw', .02)
	clay.hollow_line([at(-.048, -.062, .083), at(-.020, -.110, .068), at(0, -.114, .0675), at(.030, -.096, .0685)], [.0026, .0034, .0028, .0014], .002)
	clay.muscle([at(0, .035, .09), at(0, .03, .0)], [.060, .062], [(0, 'head'), (1, 'neck')], .03)
	# (half his helm: the other half burst when the horn came. A cheek of it hangs yet)
	helm = lambda q: np.maximum(.12 + .08 * np.sin(q[..., 2] * 17) - q[..., 0], np.minimum(.24 - q[..., 2], np.maximum(-.35 - q[..., 1], -.90 - q[..., 2])))
	clay.shell(at(0, .022, .168), (.088, .112, .116), .009, 'head', helm, .004)

	def paint(c):
		height = charred(c, 1.0, 61, 1.15, .3, 0) * .6
		p = c.p
		x, y, z = p[..., 0] - head[0], p[..., 1] - head[1], p[..., 2] - head[2]
		reach = x + .030 * np.sin(z * 34 + .6) + .16 * (clouds(p, .055, 62, 3) - .5) + .05 * (clouds(p, .018, 68, 2) - .5)
		own = span(reach, .002, .012)
		c.lay('#a47f6a', own)
		c.lay('#c49a82', own * span(c.bend, .1, .7) * .5)
		c.lay('#5e3a34', own * span(-c.bend, .08, .6) * .75)
		c.lay('#7a4a44', own * np.exp(-(((x - .034) / .026) ** 2) - ((z - .143) / .018) ** 2) * span(y, -.03, -.06) * .7)
		stubble = own * span(z, .085, .065) * span(y, .01, -.03) * (clouds(p, .004, 63, 1) > .5)
		c.lay('#3c302c', stubble * .45)
		lips = own * np.exp(-(((z - .068) / .010) ** 2)) * span(x, .034, .026) * span(y, -.07, -.09)
		c.lay('#7d4a44', lips * .7)
		hair = own * span(z + .35 * np.clip(y, -.1, .2), .218, .232)
		hair = np.maximum(hair, own * span(y, .015, .035) * span(z, .10, .12))
		c.lay('#3a2f2a', hair)
		c.lay('#7d736c', hair * span(np.abs(clouds(p, .008, 64, 2, stretch=(1, 5, 5)) - .5), .06, .0) * .6)
		brow = own * np.exp(-(((z - .1755) / .0052) ** 2)) * span(x, .010, .016) * span(x, .064, .054) * span(y, -.03, -.06)
		c.lay('#33281f', brow * .85)
		c.lay('#120a0c', np.exp(-(((x + .034) / .030) ** 2) - ((z - .152) / .020) ** 2) * span(y, -.02, -.06) * (1 - own) * .8)
		burning(c, np.exp(-(((reach - .003) / .0032) ** 2)) * (.4 + .6 * span(clouds(p, .025, 65, 2), .4, .6)) * span(y, .06, .02))
		c.lay('#1a0608', span(c.open, .25, .08) * np.exp(-(((z - .070) / .018) ** 2)) * .9)
		iron, rim = c.on('plate'), c.border('plate')
		c.lay('#5f6064', iron)
		c.lay('#33302f', iron * span(clouds(p, .040, 66, 3), .46, .74) * .8)
		c.lay('#7a4a2c', iron * span(clouds(p, .024, 67, 3), .60, .74) * .7)
		c.lay('#a9abac', iron * np.exp(-(((rim - .005) / .003) ** 2)) * .8)
		c.metal = np.maximum(c.metal, np.asarray(iron * .4, 'f4'))
		c.relief(height * (1 - own), .8)

	clay.skin(paint, 2100, fine=2.4, share='face')
	eyes(k, head + V(-.033, -.088, .150), (.0150, .0125, .0100), -.25, mirror=False, share='his other eye')

	def white(c):
		c.flat()
		x, y = (c.u - .5) * 2, (c.v - .5) * 2
		c.lay('#d8d2c6')
		c.lay('#b0443a', span(np.abs(np.sin(np.arctan2(y, x) * 7 + 3 * np.hypot(x, y))), .92, 1.0) * span(np.hypot(x, y), .4, .8) * .6)
		far = np.hypot(x * 1.7, y * 1.7)
		c.lay('#1c2a34', span(far, .62, .54))
		c.lay('#7fa0ac', span(far, .52, .40))
		c.lay('#08090b', span(far, .26, .20))
		c.lay('#ffffff', span(np.hypot(x - .14, y + .16), .10, .05))

	spot = head + V(.033, -.0885, .150)
	k.m.surf(lambda u, v: spot + np.stack([np.sin((np.asarray(u) - .5) * 3.6) * np.cos((np.asarray(v) - .5) * math.pi) * .0140, -np.cos((np.asarray(u) - .5) * 3.6) * np.cos((np.asarray(v) - .5) * math.pi) * .0125, -np.sin((np.asarray(v) - .5) * math.pi) * .0115], -1), 8, 6, white, 'head', off=tuple(spot), fine=1.8, share='his own eye')
	horn(k, [at(-.050, -.030, .235), at(-.110, -.040, .290), at(-.160, .010, .350), at(-.150, .090, .390), at(-.100, .130, .400)], .028, 'head', mirror=False, share='great horn', sides=9, lines=14, fine=1.6)
	horn(k, [at(-.070, .02, .200), at(-.120, .05, .215), at(-.150, .10, .200)], .014, 'head', mirror=False, share='low horn', sides=6, lines=6)
	for number in range(5):
		x = -.010 - number * .0085
		spot = at(x, -.108 + (x / .046) ** 2 * .046, .070 + (x / .046) ** 2 * .015)
		horn(k, [spot + V(0, .002, .006), spot, spot + V(0, -.002, -.013)], .0030, 'head', toothed, mirror=False, share='tooth', sides=4, lines=3, fine=.5)


# ------------------------------------------------------------ the great ones
@person
def dreadhulk():
	"""A gaol that walks. Those it takes are kept behind its ribs, where the fire is; now and then an arm comes out between them"""
	k = Demon('dreadhulk', ankle=.56, shin=.80, thigh=.76, hipwide=.24, waist=.20, belly=.34, chest=.62, neck=.05, head=.42, shoulder=.60, collar=.22, upper=.74, fore=.84, hand=.42, foot=.50, toe=.24, arm=62, stoop=.52, crane=.30, feet=.12, wide=1.5, deep=1.5)
	k.move('lowerleg', .330, -.290, 1.38)
	k.move('foot', .370, .210, .56)
	k.move('toes', .380, -.140, .120)
	hips, spine, chest, neck, head = at_of(k, 'hips', 'spine', 'chest', 'neck', 'head')
	shoulder, elbow, wrist, hip, knee, hock, toes = at_of(k, 'upperarm.l', 'lowerarm.l', 'hand.l', 'upperleg.l', 'lowerleg.l', 'foot.l', 'toes.l')
	clay = k.clay(.0170)
	clay.ball(hips + V(0, .02, .02), (.235, .180, .170), 'hips', .10)
	clay.muscle([hips + V(0, .06, .02), spine + V(0, .08, .02), chest + V(0, .10, .10)], [.130, .120, .170], [(0, 'hips'), (.5, 'spine'), (1, 'chest')], .10)
	clay.ball(chest + V(0, .10, .34), (.420, .300, .360), 'chest', .12, ((1, 0, 0), (0, .92, .38), (0, -.38, .92)))
	clay.ball(chest + V(0, .24, .52), (.330, .230, .190), 'chest', .14)
	clay.muscle([chest + V(.05, .20, .66), chest + V(.32, .16, .62), shoulder + V(.02, .02, .04)], [.120, .150, .120], 'chest', .12, both=True)
	# (the cage: hollowed out, open in front)
	clay.hollow_ball(chest + V(0, -.12, .24), (.270, .300, .290), .05)
	backbone(clay, [hips + V(0, .20, .04), spine + V(0, .21, .10), chest + V(0, .42, .40), neck + V(0, .28, .06)], ((.25, 'hips'), (.5, 'spine'), (1, 'chest')), 13, .034)
	arm_of(clay, shoulder, elbow, wrist, 2.05, fore=1.2)
	leg_of(clay, hip, knee, hock, 1.95)
	feet = foot_of(clay, hock, toes, 1.85)
	clay.muscle([neck + V(0, .20, -.04), neck + V(0, .02, .02), head + V(0, .06, .13)], [.170, .130, .110], [(0, 'chest'), (.5, 'neck'), (1, 'head')], .10)
	ends = hand_of(k, clay, wrist, .380, .030, (.36, .28, .32, .42), .75)
	grip = hand_of(k, clay, k.J('hand.r'), .360, .032, .98, .10, '.r')

	def more(c):
		p = c.p
		inside = span(np.linalg.norm((p - chest - V(0, -.12, .24)) / V(.285, .315, .305), axis=-1), 1.03, .95)
		c.lay('#1c0a08', inside)
		burning(c, inside * span(clouds(p, .14, 72, 3), .40, .66) * span(p[..., 1], chest[1] - .20, chest[1] + .02))

	clay.skin(flesh(k, 71, 1.05, .6, .40, more, 1.5), 7800, fine=.75, share='body')
	talons(k, feet, .230, .036)
	claws(k, ends, .250, .028, 'hand.l', .38)
	claws(k, grip, .150, .027, 'hand.r', .38)
	gaol(k, chest)
	hulk_head(k, head)
	upper, fore, thigh, shin = elbow - shoulder, wrist - elbow, knee - hip, hock - knee
	for number, (start, long, rise) in enumerate(((.20, .52, .05), (.02, .50, .07), (-.18, .48, .13))):
		leaf(k, shoulder + upper * start, shoulder + upper * (start + long), V(.62, -.05, .78), (.165 + .02 * number, .150), 86, 'upperarm.l' if number < 2 else 'shoulder.l', lamed(.8), rise=rise, hook=.05 + .04 * number, lift=.02, share='pauldron', across=8, fine=.8)
	leaf(k, elbow - fore * .04, elbow + fore * .60, V(.55, .30, .75), (.112, .092), 86, 'lowerarm.l', lamed(.9), rise=.04, hook=.04, lift=.02, lines=7, fine=.8)
	leaf(k, elbow + fore * .42, elbow + fore * 1.02, V(.55, .30, .75), (.096, .080), 82, 'lowerarm.l', lamed(.6), rise=.04, hook=.04, lift=.02, fine=.8)
	leaf(k, knee - shin * .10, knee + shin * .72, V(.16, -1, .1), (.108, .080), 82, 'lowerleg.l', lamed(.9), rise=.03, hook=.03, lift=.02, share='greave', lines=7, fine=.8)
	leaf(k, hip + thigh * .05, hip + thigh * .82, V(.85, -.52, 0), (.180, .130), 62, 'upperleg.l', lamed(.8), rise=.04, hook=.04, lift=.02, share='cuisse', lines=7, fine=.8)
	for x, y, z, go, long, wide in ((.30, .26, .72, (.45, .45, .80), .52, .060), (.12, .34, .74, (.15, .70, .75), .60, .058), (.50, .16, .66, (.85, .20, .55), .40, .048), (.14, .44, .52, (.15, .92, .40), .46, .050)):
		foot, go = chest + V(x, y, z), unit(V(*go))
		horn(k, [foot - go * .10, foot + go * long * .5 + V(0, .05, 0), foot + go * long + V(0, -.03, .10)], wide, 'chest', spike_of_bone, share='bone spike', sides=7, lines=8, fine=.9, root=.95)
	horn(k, [elbow - fore * .05 + V(0, .06, 0), elbow - fore * .12 + V(.03, .16, .02), elbow - fore * .32 + V(.05, .20, .04)], .044, 'lowerarm.l', share='spike', sides=7, lines=7)
	horn(k, [knee + V(0, -.07, 0), knee + V(.01, -.17, .07), knee + V(.01, -.20, .24)], .042, 'lowerleg.l', share='spike', sides=7, lines=7)
	bond(k, wrist - fore * .20, wrist - fore * .02, (.072, .068), 'lowerarm.l', ends=(.40, .30))
	rags(k, 'girdle', hips + V(0, .01, .10), [(0.0, .16, .80, (.225, .175)), (1.6, .17, .74, (.235, .175)), (-1.6, .17, .80, (.235, .175)), (2.8, .16, .90, (.225, .185)), (-2.8, .16, .84, (.225, .185))], old_cloth('#3a3036'), team=(0,), out=.10)
	return k.done([('grief_maul', 'handslot.r')], lordclips.hulking(k.rig))


def gaol(k, chest):
	"""Its ribs, as bars; what burns behind them; and whoever is in there"""
	middle = chest + V(0, -.12, .24)
	for number, x in enumerate((.035, .125, .205, .262)):
		k_ = math.sqrt(max(1 - (x / .30) ** 2, 0))
		top, low = middle + V(x, -.16 * k_ + .05, .30 * k_ + .03), middle + V(x * .82, -.10 * k_ + .08, -.31 * k_ - .02)
		horn(k, [top + V(0, .06, .05), middle + V(x * 1.10, -.335 * k_, .14 * k_), middle + V(x * 1.10, -.345 * k_, -.10 * k_), low + V(0, -.02, 0), low + V(-.02, .06, -.04)], .024, 'chest', spike_of_bone, share='bar', sides=6, lines=10, fine=.9, tip=.4, root=1.0)
	for number, (x, z, reach, up) in enumerate(((.085, .08, .34, .06), (-.165, -.04, .30, -.10), (-.080, .16, .26, .12), (.165, -.12, .24, -.16))):
		root = middle + V(x * .7, .02, z * .6)
		k.joint('grasp%d' % (number + 1), 'chest', tuple(root), tuple(root + V(0, -.3, 0)))
		joint = 'grasp%d' % (number + 1)
		elbow = root + V(x * .25, -.24, z * .3)
		hand = elbow + V(x * .3, -reach * .55, up)

		def singed(c):
			c.flat()
			x_, y_ = metres(c)
			c.lay('#9a7a68')
			c.lay('#3a2620', span(noise(x_, y_, .04, c.seed, 3), .42, .72) * .8)
			c.lay('#1a0e0c', span(c.v, .35, .0) * .8)

		k.m.surf(tube([tuple(root), tuple(elbow), tuple(hand)], [(0, .034, .034), (.5, .026, .026), (.85, .017, .017), (1, .024, .012)], front=(0, 0, 1)), 6, 7, singed, joint, share='their arm', fine=1.0)
		go = unit(hand - elbow)
		side = unit(np.cross(go, V(0, 0, 1)))
		for finger in (-1.5, -.5, .5, 1.5):
			start = hand + side * finger * .013
			horn(k, [start - go * .01, start + go * .035 + side * finger * .008, start + go * .055 + side * finger * .010 - V(0, 0, .022)], .0075, joint, singed, mirror=False, share='their finger', sides=4, lines=3, fine=.8, tip=.6)


def hulk_head(k, head):
	"""Small for it, set low between the shoulders: all jaw. Of its two horns one has been broken off"""
	clay = k.clay(.0092, 'head')
	at = lambda x, y, z: head + V(x, y, z)
	clay.ball(at(0, .03, .230), (.120, .150, .130), 'head', .04)
	clay.muscle([at(0, -.07, .245), at(0, -.10, .160), at(0, -.11, .100)], [.095, .085, .066], 'head', .04)
	clay.muscle([at(.006, -.166, .226), at(.066, -.160, .256), at(.128, -.06, .272)], [.030, .038, .030], 'head', .02, both=True)
	clay.muscle([at(.110, .0, .200), at(.095, -.080, .165), at(.050, -.140, .140)], [.030, .032, .022], 'head', .03, both=True)
	clay.hollow_ball(at(.056, -.150, .212), (.036, .030, .016), .014, (unit(V(1, 0, .30)), V(0, 1, 0), unit(V(-.30, 0, 1))), both=True)
	clay.hollow_ball(at(.012, -.185, .165), (.009, .020, .016), .008, both=True)
	clay.muscle([at(.118, .03, .150), at(.120, -.06, .030), at(.050, -.170, -.020), at(0, -.195, -.024)], [.036, .040, .038, .036], [(0, 'head'), (.2, 'jaw'), (1, 'jaw')], .04, both=True)
	clay.ball(at(0, -.10, .040), (.085, .085, .036), 'jaw', .03)
	clay.hollow_ball(at(0, -.150, .070), (.094, .110, .026), .012)
	clay.muscle([at(0, .08, .15), at(0, .08, .0)], [.110, .115], [(0, 'head'), (1, 'neck')], .06)

	def more(c):
		p = c.p
		mouth = span(np.linalg.norm((p - head - V(0, -.13, .070)) / V(.098, .110, .032), axis=-1), 1.10, .95)
		c.lay('#2a0c08', mouth)
		burning(c, mouth * span(c.open, .7, .3))

	clay.skin(flesh(k, 74, 1.12, .45, .3, more, 1.2), 2000, fine=1.6, share='face')
	eyes(k, head + V(.056, -.136, .212), (.0260, .0220, .0125), .28, slit=False)
	# (no two alike: tusks from below that stand over the lip, pegs between them)
	for x, high, wide, lean in ((.018, .070, .0120, .004), (.052, .165, .0190, .016), (.088, .098, .0140, -.006), (.108, .150, .0165, .018)):
		y = -.200 + (x / .11) ** 2 * .10
		horn(k, [at(x, y, .005), at(x + lean * .4, y - .016, high * .55), at(x + lean, y - .004, high)], wide, 'jaw', toothed, share='tooth', sides=6, lines=5, fine=.7)
	for x, low, wide in ((.032, .040, .0125), (.072, .022, .0150)):
		y = -.182 + (x / .11) ** 2 * .10
		horn(k, [at(x, y, .112), at(x, y - .008, .075), at(x, y - .002, low)], wide, 'head', toothed, share='tooth', sides=5, lines=4, fine=.7)
	great = [(.075, .0, .315), (.200, .01, .380), (.330, -.02, .370), (.420, -.13, .330), (.430, -.27, .370), (.390, -.34, .460)]
	horn(k, [at(*p) for p in great], .068, 'head', mirror=False, share='great horn', sides=10, lines=20, fine=1.3)
	horn(k, [at(-.075, .0, .315), at(-.190, .01, .378), at(-.285, -.01, .378)], .066, 'head', mirror=False, share='broken horn', sides=10, lines=8, fine=1.3, tip=.72)
	for angle in np.linspace(0, math.tau, 5, endpoint=False):
		spot = at(-.275, -.01, .378) + V(0, math.cos(angle) * .030, math.sin(angle) * .030)
		horn(k, [spot, spot + V(-.035, 0, 0), spot + V(-.055 - .03 * math.sin(angle * 2), 0, 0)], .020, 'head', spike_of_bone, mirror=False, share='splinter', sides=4, lines=3)
	cold_fire(k, at(0, .15, .19), high=.95, wide=.26, spread=1.3, many=5, top=.85)


@person
def motherrend():
	"""Mother Rend. She goes on the ribs of her own skirt, eight of them, and under it hang those who are not born yet. Everyone is her child sooner or later"""
	k = Demon('motherrend', size=2048 if FULL else 1024, ankle=.22, shin=.66, thigh=.66, hipwide=.10, waist=.14, belly=.22, chest=.29, neck=.13, head=.27, shoulder=.215, collar=.07, upper=.39, fore=.43, hand=.22, arm=58, stoop=.13, crane=.09, wide=.75, deep=.8)
	hips, spine, chest, neck, head = at_of(k, 'hips', 'spine', 'chest', 'neck', 'head')
	shoulder, elbow, wrist = at_of(k, 'upperarm.l', 'lowerarm.l', 'hand.l')
	eye = head + V(0, -.074, .150)
	k.joint('lids', 'head', tuple(eye), tuple(eye + V(0, -.05, 0)))
	belly = hips + V(0, -.05, -.16)
	k.joint('womb', 'hips', tuple(hips + V(0, 0, .02)), tuple(belly - V(0, 0, .3)))
	clay = k.clay(.0090)
	clay.ball(hips + V(0, .01, .03), (.150, .125, .110), 'hips', .06)
	clay.muscle([hips + V(0, .01, .04), spine + V(0, .015, .06), chest + V(0, .0, .02)], [.105, .070, .090], [(0, 'hips'), (.5, 'spine'), (1, 'chest')], .06, flat=((0, 1, 0), .85))
	clay.ball(chest + V(0, .012, .14), (.140, .108, .165), 'chest', .05)
	clay.muscle([chest + V(.055, -.075, .16), chest + V(.068, -.112, .105), chest + V(.062, -.105, .070)], [.036, .046, .030], 'chest', .04, both=True)
	clay.muscle([chest + V(.02, .10, .26), chest + V(.10, .06, .25), shoulder], [.034, .040, .032], 'chest', .05, both=True)
	clay.muscle([chest + V(.016, -.088, .270), chest + V(.10, -.060, .292), shoulder + V(0, -.02, .02)], [.009, .010, .010], 'chest', .014, both=True)
	ribs(clay, chest + V(0, .01, .09), .124, .10, .09, .042, 5, .0090, slope=.05, turn=2)
	backbone(clay, [hips + V(0, .12, .02), spine + V(0, .085, .06), chest + V(0, .115, .14), neck + V(0, .055, .02)], ((.25, 'hips'), (.5, 'spine'), (1, 'chest')), 13, .015)
	arm_of(clay, shoulder, elbow, wrist, .82)
	clay.muscle([chest + V(0, -.0, .27), neck + V(0, .008, .03), head + V(0, .035, .08)], [.066, .040, .040], [(0, 'chest'), (.5, 'neck'), (1, 'head')], .05)
	clay.muscle([chest + V(.018, -.070, .270), neck + V(.026, -.040, .035), head + V(.040, .012, .070)], [.009, .011, .010], [(0, 'chest'), (.5, 'neck'), (1, 'head')], .012, both=True)
	# (a second pair of arms, that hold what she carries)
	low = chest + V(.125, -.005, .055)
	under, palm = low + V(.21, -.02, -.24), low + V(.09, -.27, -.46)
	for s, x in (('.l', 1), ('.r', -1)):
		side = V(x, 1, 1)
		k.joint('under' + s, 'chest', tuple(low * side), tuple(under * side))
		k.joint('underfore' + s, 'under' + s, tuple(under * side), tuple(palm * side))
	clay.muscle([low - V(.04, 0, 0), (low + under) / 2 + V(.01, 0, .01), under, (under + palm) / 2, palm], [.036, .032, .024, .026, .016], [(0, 'chest'), (.1, 'under.l'), (.42, 'under.l'), (.56, 'underfore.l'), (1, 'underfore.l')], .03, both=True)
	low_ends = []
	reach = unit(palm - under)
	for finger in range(4):
		start = palm + V(.02 - .016 * finger, .0, .022 - .016 * finger)
		knuckle = start + reach * .085 + V(.01 - .02 * finger, 0, .016 - .012 * finger)
		tip = knuckle + unit(reach + V(-.45, .0, -.45)) * .085
		clay.muscle([palm, start, knuckle, tip], [.018, .0115, .0100, .0065], 'underfore.l', .014, both=True)
		low_ends.append((tip, unit(tip - knuckle), V(0, 0, 1)))
	ends = hand_of(k, clay, wrist, .195, .0100, (.20, .10, .16, .28), .8, both=True)

	def more(c):
		p = c.p
		pale = span(p[..., 2], spine[2] + .05, chest[2] + .15)
		c.lay('#8a7a7c', pale * .30)
		seam = np.exp(-((p[..., 0] / .0045) ** 2)) * span(p[..., 1], chest[1] + .02, chest[1] - .03) * span(p[..., 2], hips[2] - .04, hips[2] + .02) * span(p[..., 2], chest[2] + .10, chest[2] + .04)
		burning(c, seam * 1.1)
		stitches_ = span(np.abs(p[..., 0]), .024, .021) * (np.abs(np.mod(p[..., 2] / .034, 1) - .5) < .09) * span(p[..., 1], chest[1] + .02, chest[1] - .03) * span(p[..., 2], hips[2] - .04, hips[2] + .02) * span(p[..., 2], chest[2] + .10, chest[2] + .04)
		c.lay('#d8c49c', stitches_)

	clay.skin(flesh(k, 81, 1.14, .40, .5, more), 6200, fine=1.0, share='body')
	both_claws(k, ends, .150, .0105, .30)
	for s, x in (('.l', 1), ('.r', -1)):
		claws(k, [(e * V(x, 1, 1), g * V(x, 1, 1), u) for e, g, u in low_ends], .080, .0080, 'underfore' + s, .35)
	her_face(k, head, eye)
	skirt_of_ribs(k, hips)
	unborn(k, hips)
	crown_of_ribs(k, head)
	her_hair(k, head)
	cold_fire(k, head + V(0, .13, .12), high=.95, spread=.9)
	upper, fore = elbow - shoulder, wrist - elbow
	for number, (start, long, rise) in enumerate(((.06, .46, .020), (-.14, .46, .055))):
		leaf(k, shoulder + upper * start, shoulder + upper * (start + long), V(.60, -.06, .80), (.058 + .01 * number, .050), 84, 'upperarm.l' if not number else 'shoulder.l', lamed(.8), rise=rise, hook=.03 + .03 * number, share='pauldron', across=7)
	leaf(k, elbow + fore * .10, elbow + fore * 1.0, V(.55, .30, .75), (.042, .032), 84, 'lowerarm.l', lamed(.8), rise=.018, hook=.03, lines=8)
	k.has_talk = True
	return k.done([], lordclips.mother(k.rig))


def skirt_of_ribs(k, hips):
	"""Eight long ribs down from her hips to the ground: she stands on their points. Rags of skin between them"""
	for number, turn in enumerate((.42, 1.10, 1.85, 2.62)):
		out = V(math.sin(turn), -math.cos(turn), 0)
		root = hips + out * V(.125, .105, 0) + V(0, 0, .02)
		points = [root - out * .05 + V(0, 0, .03), root + out * .16 + V(0, 0, .05), root + out * .42 - V(0, 0, .24), root + out * .52 - V(0, 0, .78), root + out * .44 - V(0, 0, 1.16)]
		points.append(V(root[0], root[1], 0) + out * .33 + V(0, 0, .012))
		for s, x in (('.l', 1), ('.r', -1)):
			side = V(x, 1, 1)
			k.joint('rib%d%s' % (number + 1, s), 'hips', tuple(root * side), tuple(points[2] * side))
			k.joint('ribfoot%d%s' % (number + 1, s), 'rib%d%s' % (number + 1, s), tuple(points[2] * side), tuple(points[5] * side))
		joints = lambda p, number=number, points=points: {'rib%d.l' % (number + 1): span(p[:, 2], points[2][2] - .12, points[2][2] + .10), 'ribfoot%d.l' % (number + 1): span(p[:, 2], points[2][2] + .10, points[2][2] - .12)}
		horn(k, points, .040, joints, rib_paint, share='skirt rib', sides=8, lines=18, fine=1.2, tip=.02, root=.8, flat=.75, front=tuple(np.cross(out, V(0, 0, 1))))
		for t, long in ((.30, .13), (.46, .16), (.62, .12)):
			line = tube([tuple(p) for p in points], [(0, .01, .01), (1, .01, .01)], front=tuple(np.cross(out, V(0, 0, 1))))
			spot, way = line.at(t), line.way(t)
			horn(k, [spot, spot + out * long * .55 - way * long * .1, spot + out * long * .75 - way * long * .7], .014, joints, share='spike', sides=5, lines=4)
	hides = old_cloth('#4a3438', burnt='#a85a34', holes=.25)
	parts = [(0.0, .10, .92, (.130, .110)), (.78, .10, 1.00, (.135, .115)), (-.78, .10, .96, (.135, .115)), (1.5, .11, 1.04, (.140, .120)), (-1.5, .11, 1.06, (.140, .120)), (2.25, .11, 1.10, (.140, .125)), (-2.25, .11, 1.08, (.140, .125)), (3.1, .13, 1.14, (.140, .130))]
	rags(k, 'skins', hips + V(0, .01, .085), parts, hides, team=(1, 2, 7), out=.42, stiff=.09)


def rib_paint(c):
	spike_of_bone(c)
	c.lay('#2a2226', .35)
	c.lay('#d9ccb2', np.exp(-(((c.u - .5) / .10) ** 2)) * .45)


def unborn(k, hips):
	"""Under the skirt they hang in their cauls, lit from within; now and then one turns over"""
	for number, (x, y, drop, size) in enumerate(((.0, -.06, .40, .150), (.17, .04, .54, .115), (-.16, .08, .50, .120), (.02, .20, .66, .125), (.12, -.14, .70, .090), (-.11, -.12, .78, .085))):
		top = hips + V(x * .5, y * .5 + .02, -.06)
		at = hips + V(x, y, -drop)
		# (whoever has somebody turning over in it hangs from her own joint: what swings of itself cannot be told to turn)
		chain = ('womb',) if number in SLEEPERS else k.rig.chain('caul%d' % (number + 1), 'womb', [tuple(top), tuple((top + at) / 2), tuple(at), tuple(at - V(0, 0, size))], stiff=.08, thick=.04, weight=.9)

		def cord(c):
			c.flat()
			c.lay('#6a3430')
			c.lay('#2a1216', span(np.abs(np.mod(c.v * 5 + c.u, 1) - .5), .25, .5) * .7)

		k.m.surf(tube([tuple(top), tuple((top + at) / 2 + V(.02, 0, 0)), tuple(at + V(0, 0, size * .8))], [(0, .014, .014), (1, .010, .010)], front=(0, -1, 0)), 5, 5, cord, tuple(chain) + (() if number in SLEEPERS else ('womb',)), share='caul cord', fine=.7)

		def caul(u, v, at=at, size=size, number=number):
			a, b = np.asarray(u, 'f8') * math.tau, (np.asarray(v, 'f8') - .5) * math.pi
			much = .25 if number in SLEEPERS else 1
			bulge = 1 + much * (.10 * np.sin(a * 2 + number * 2) * np.cos(b) + .08 * np.sin(b * 3 + a))
			return at + np.stack([np.sin(a) * np.cos(b) * bulge, -np.cos(a) * np.cos(b) * bulge, -np.sin(b) * 1.25], -1) * size

		def thin(c):
			c.flat()
			x_, y_ = metres(c)
			# (thick skin, dark, lit from far in: most of the light is low, where the water stands)
			c.lay('#64280f')
			deep = span(c.v, .25, .75) * span(c.v, .98, .80) * (.55 + .45 * span(noise(x_, y_, .11, c.seed + 1, 3), .35, .65))
			c.lay('#c8641a', deep * .85)
			c.lay('#f09a34', deep ** 2 * .55)
			net = np.abs(noise(x_, y_, .06, c.seed + 3, 3) - .5)
			dark = np.maximum(np.exp(-((net / .020) ** 2)) * .85, span(np.abs(c.v - .5), .36, .49))
			c.lay('#3a0f0c', dark)
			c.shines(np.clip(.40 * deep * (1 - .85 * dark), 0, 1))
			c.metal = c.metal + .3

		k.m.surf(caul, 10, 8, thin, (chain[-1],), off=tuple(at), share='caul', fine=1.2)
		if number in SLEEPERS:
			sleeper(k, at, size, chain[-1], 'sleep%d' % (number + 1))


# which of them turn over in their cauls (`lordclips.mother` moves them)
SLEEPERS = (0, 1, 3)


def sleeper(k, at, size, parent, name):
	"""Who is in it, pressed against the skin from within, and never in one place for long: a bent back, a head, two hands that feel along it"""
	k.joint(name, parent, tuple(at), tuple(at - V(0, 0, size)))

	def pressed(u, v):
		a, b = (np.asarray(u, 'f8') - .5) * 3.3, (np.asarray(v, 'f8') - .5) * 2.5
		return at + np.stack([np.sin(a) * np.cos(b), -np.cos(a) * np.cos(b), -np.sin(b) * 1.25], -1) * size * 1.065

	def shape(c):
		c.flat()
		x, y = (c.u - .5) * 3.3, (c.v - .5) * 3.1
		blob = lambda a, b, wide, high, turn=0.0: np.hypot(((x - a) * math.cos(turn) + (y - b) * math.sin(turn)) / wide, ((y - b) * math.cos(turn) - (x - a) * math.sin(turn)) / high)
		back = blob(-.30, .18, .46, .82, .35)
		skull = blob(.26, -.62, .30, .26, -.4)
		snout = blob(.52, -.46, .20, .13, .6)
		there = np.maximum.reduce([span(back, 1.0, .88), span(skull, 1.0, .85), span(snout, 1.0, .8)])
		limb = lambda a, b, wide: span(np.abs((x - a[0]) * (b[1] - a[1]) - (y - a[1]) * (b[0] - a[0])) / math.dist(a, b), wide, wide * .7) * span(np.abs(((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / math.dist(a, b) ** 2 - .5), .53, .48)
		for one, two, wide in (((-.05, -.10), (.55, .22), .085), ((.05, .45), (.62, .72), .080), ((.55, .22), (.74, -.10), .065)):
			there = np.maximum(there, limb(one, two, wide))
		for hand, spread in (((.74, -.10), -1.9), ((.62, .72), .35)):
			for finger in range(4):
				way = spread + (finger - 1.5) * .42
				there = np.maximum(there, limb(hand, (hand[0] + math.cos(way) * .36, hand[1] + math.sin(way) * .36), .030))
		c.lay('#1d0706')
		c.lay('#6e2c12', np.exp(-(((blob(-.30, .18, .46, .82, .35) - .72) / .10) ** 2)) * (np.abs(np.mod(y * 5, 1) - .5) < .30) * span(x, .0, -.25))
		c.lay('#5a2010', np.exp(-(((skull - .80) / .12) ** 2)) * .7)
		lid = np.exp(-(((x - .36) / .07) ** 2) - (((y + .62 - .10 * (x - .36)) / .018) ** 2))
		c.lay(AMBER, lid)
		c.shines(lid * .8)
		c.cut(there)

	k.m.surf(pressed, 8, 8, shape, (name,), off=tuple(at), share='sleeper', fine=1.6)


def crown_of_ribs(k, head):
	"""A sun of long bones about her head"""
	for number, turn in enumerate((.16, .50, .86, 1.24, 1.64)):
		long = (.50, .46, .40, .33, .25)[number]
		go = V(math.sin(turn), .22, math.cos(turn))
		foot = head + V(math.sin(turn) * .066, .045, .185 + math.cos(turn) * .050)
		horn(k, [foot - go * .02, foot + go * long * .45 + V(0, .05, 0), foot + go * long * .82 + V(0, .035, 0), foot + go * long + V(0, -.02, .02)], .0145, 'head', spike_of_bone, share='crown rib', sides=6, lines=9, fine=1.2)
	band = [head + V(math.sin(a) * .090, .02 - math.cos(a) * .102, .222 + .02 * math.cos(a)) for a in np.linspace(0, math.pi, 7)]
	k.m.surf(tube([tuple(p) for p in band], [(0, .010, .014), (1, .010, .014)], front=(0, 0, 1)), 6, 10, lamed(.4), 'head', mirror=True, share='crown band', fine=1.4)


def her_hair(k, head):
	"""Wet black lengths of it, to her waist"""
	hairs = [wisps('#171217', '#7d7080', 13 + 4 * i, None, i, .46 - .06 * i, .040) for i in range(3)]

	for number, (turn, long) in enumerate(((1.35, .74), (1.95, .90), (2.6, .98), (-1.35, .70), (-1.95, .94), (-2.6, 1.02))):
		out = V(math.sin(turn), -math.cos(turn), 0)
		side = V(math.cos(turn), math.sin(turn), 0)
		foot = head + out * V(.080, .095, 0) + V(0, .015, .200)
		points = [foot, foot + out * .035 - V(0, 0, .14), foot + out * .06 + V(0, .02, -long * .45), foot + out * .07 + V(0, .03, -long * .75), foot + out * .06 + V(0, .03, -long)]
		chain = k.rig.chain('hair%d' % number, 'head', [tuple(p) for p in points], stiff=.05, thick=.03, weight=.8)

		for layer in range(4):
			def lock_(u, v, points=points, side=side, out=out, layer=layer):
				s, v = np.asarray(u, 'f8') * 2 - 1, np.asarray(v, 'f8')
				at = np.stack([np.interp(v, (0, .18, .5, .77, 1), [p[i] for p in points]) for i in range(3)], -1)
				half = (.060, .046, .046, .034)[layer] * (1 - .25 * v)
				aside = (0, -.030, .030, .012)[layer] * (.4 + v) + .010 * np.sin(v * 5 + number + layer)
				return at + side * (s * half + aside)[..., None] + out * ((1 - s * s) * .014 + .007 * layer + .008 * np.sin(v * 11 + s * 2))[..., None] + V(0, 0, 1) * (v * .05 * layer)[..., None]

			k.m.surf(lock_, 2, 10, hairs[layer % 3], tuple(chain) + ('head',), share='rag hair %d' % (layer % 3), fine=1.5, off=tuple(foot - out * 2), sharp=4)


def her_face(k, head, eye):
	"""It has been a beautiful face, and has been taken off and put on again: a seam runs about it, and the smile was cut, and sewn"""
	clay = k.clay(.0043, 'head')
	at = lambda x, y, z: head + V(x, y, z)
	clay.ball(at(0, .025, .185), (.074, .096, .086), 'head', .02)
	clay.muscle([at(0, -.040, .200), at(0, -.050, .140), at(0, -.056, .080)], [.056, .051, .036], 'head', .03)
	clay.muscle([at(.058, .000, .145), at(.055, -.042, .124), at(.032, -.070, .104)], [.015, .018, .013], 'head', .020, both=True)
	clay.muscle([at(.006, -.093, .172), at(.036, -.090, .182), at(.064, -.048, .182)], [.0065, .0075, .0070], 'head', .012, both=True)
	clay.muscle([at(0, -.088, .175), at(0, -.101, .145), at(0, -.112, .118)], [.0072, .0066, .0072], 'head', .012, flat=((1, 0, 0), .8))
	clay.ball(at(.0075, -.101, .112), (.0055, .008, .005), 'head', .007, both=True)
	clay.hollow_ball(eye + V(.0325, -.022, .000), (.0215, .020, .0110), .009, (unit(V(1, 0, .18)), V(0, 1, 0), unit(V(-.18, 0, 1))), both=True)
	clay.hollow_ball(at(.064, -.062, .078), (.020, .028, .026), .022, both=True)
	clay.ball(at(0, -.076, .074), (.030, .026, .017), 'head', .016)
	clay.muscle([at(0, -.1070, .0745), at(.012, -.1045, .0765), at(.026, -.0940, .0705)], [.0056, .0060, .0028], 'head', .005, both=True)
	clay.muscle([at(0, -.1040, .0600), at(.012, -.1005, .0600), at(.025, -.0920, .0655)], [.0072, .0066, .0028], 'jaw', .006, both=True)
	clay.muscle([at(.056, .010, .112), at(.050, -.016, .058), at(.026, -.066, .024), at(0, -.086, .018)], [.0140, .0135, .0135, .0140], [(0, 'head'), (.22, 'jaw'), (1, 'jaw')], .018, both=True)
	clay.ball(at(0, -.062, .044), (.032, .030, .013), 'jaw', .014)
	clay.hollow_ball(at(0, -.064, .0665), (.024, .036, .0056), .003)
	clay.hollow_line([at(0, -.113, .0675), at(.014, -.108, .0680), at(.027, -.096, .0682)], [.0022, .0022, .0014], .002, both=True)
	clay.muscle([at(0, .040, .10), at(0, .030, .00)], [.044, .040], [(0, 'head'), (1, 'neck')], .02)

	def paint(c):
		x, y, z = np.abs(c.p[..., 0]), c.p[..., 1] - head[1], c.p[..., 2] - head[2]
		height = charred(c, 1.0, 82, 1.1, .3, 0) * .4
		# (pale and dry as paper before the seam, burnt behind it)
		seam = np.interp(z, (.02, .06, .12, .18, .24), (.030, .052, .064, .066, .040))
		mask_ = span(x, seam, seam - .004) * span(y, -.005, -.02) * span(z, .245, .238) * span(z, .012, .018)
		c.lay('#b9aaa6', mask_)
		c.lay('#8a7678', mask_ * span(clouds(c.p, .035, 84, 3), .45, .75) * .7)
		c.lay('#d8cbc4', mask_ * span(c.bend, .05, .6) * .5)
		c.lay('#5a4248', mask_ * span(-c.bend, .05, .5) * .7)
		fine = web(c.p, .030, 85, .040) * span(clouds(c.p, .05, 86, 2), .45, .65)
		c.lay('#4a363c', mask_ * fine * .7)
		socket = np.exp(-(((x - .033) / .029) ** 2) - ((z - .152) / .021) ** 2) * span(y, -.02, -.06)
		c.lay('#1c1016', socket * .82)
		c.lay('#1c1016', np.exp(-(((x - .034 - .05 * (.14 - z)) / .0045) ** 2)) * span(z, .066, .10) * span(z, .150, .138) * span(y, -.02, -.05) * .75)
		c.lay('#5a1a1c', np.exp(-(((z - .0675) / .0085) ** 2)) * span(x, .030, .023) * span(y, -.075, -.09) * .9)
		cut_ = np.exp(-(((z - .068 - .75 * np.clip(x - .026, 0, 1)) / .0016) ** 2)) * span(x, .022, .028) * span(x, .062, .056) * span(y, .0, -.03)
		burning(c, cut_ * .9)
		sewn = span(np.abs(z - .068 - .75 * np.clip(x - .026, 0, 1)), .0062, .0050) * (np.abs(np.mod(x / .0072, 1) - .5) < .12) * span(x, .026, .030) * span(x, .060, .054) * span(y, .0, -.03)
		c.lay('#1a0f12', sewn)
		line = np.exp(-(((x - seam) / .0016) ** 2)) * span(y, .01, -.01) * span(z, .243, .236) * span(z, .012, .018)
		c.lay('#1a0f12', line * .9)
		round_ = span(np.abs(x - seam), .0062, .0050) * (np.abs(np.mod(z / .0085, 1) - .5) < .11) * span(y, .01, -.01) * span(z, .235, .230) * span(z, .018, .024)
		c.lay('#d8c49c', round_)
		c.lay('#0a0506', span(c.open, .22, .06) * np.exp(-(((z - .066) / .015) ** 2)) * span(y, 0, -.02) * .9)
		c.relief(height * (1 - mask_) - fine * mask_ * .0010 - line * .0015, .9)

	clay.skin(paint, 3400, fine=5.2, share='face')
	spot = eye + V(.0325, .0005, -.001)
	eyes(k, spot, (.0148, .0133, .0112), .12)
	brow_lids(k, spot, (.0170, .0160, .0148), '#75646a')


# ------------------------------------------------------------ the king
VERDIGRIS, KELP, IRON = '#4f7f78', '#4a5a34', '#4a4a4c'


def drowned_plate(ribbed=6, team=False, brass=True):
	"""Plate that lay thirty years in the sea: lacquer gone to verdigris, rust, barnacles in every hollow, the brass of its border still there"""
	def paint(c):
		c.flat()
		x, y = metres(c)
		side = np.abs(c.u - .5) * 2
		c.lay('#3f6f70')
		c.lay('#24454a', span(noise(x, y, .10, c.seed, 3), .42, .75) * .8)
		c.lay('#7fa698', span(noise(x, y, .045, c.seed + 2, 4, .6), .54, .74) * .65)
		c.lay('#7a4526', span(noise(x, y * .4, .05, c.seed + 5, 3), .58, .76) * .75)
		fan = np.cos((c.u - .5) * ribbed * math.tau * (.55 + .45 * c.v))
		c.lay('#14282c', span(fan, -.55, -1.0) * .75)
		c.lay('#a8c4b8', span(fan, .75, 1.0) * .35)
		c.high = c.high + .006 * fan
		edge = np.minimum((1 - side) * c.wide * .5, np.minimum((1 - c.v) * c.tall, c.v * c.tall + .004))
		if brass:
			band = span(edge, .017, .014)
			c.lay('#8a6a3c', band)
			c.lay('#4a7a6a', band * span(noise(x, y, .025, c.seed + 7, 3), .5, .7) * .8)
			c.lay('#e0bc7c', np.exp(-(((edge - .011) / .003) ** 2)) * .7)
			c.lay('#1c1410', np.exp(-(((edge - .018) / .003) ** 2)) * .8)
			c.high = c.high + .006 * band
		barnacled(c, x, y, .40)
		c.metal = c.metal + .35
	return paint


def barnacled(c, x, y, much):
	"""Small mouths of shell in clumps"""
	size = .021
	i, j = np.floor(x / size), np.floor(y / size)
	best = np.full(x.shape, 9.0)
	for a in (-1, 0, 1):
		for b in (-1, 0, 1):
			hx = np.mod(np.sin((i + a) * 127.1 + (j + b) * 311.7 + c.seed) * 43758.5453, 1)
			hy = np.mod(np.sin((i + a) * 269.5 + (j + b) * 183.3 + c.seed) * 43758.5453, 1)
			best = np.minimum(best, np.hypot(x - (i + a + .2 + .6 * hx) * size, y - (j + b + .2 + .6 * hy) * size) / (size * (.28 + .22 * hx)))
	clump = span(noise(x, y, .11, c.seed + 11, 3), 1 - much, 1.06 - much)
	shell = span(best, 1.05, .85) * clump
	c.lay('#c9c0aa', shell)
	c.lay('#8a7f6c', shell * span(np.abs(best - .72), .20, .05) * .5)
	c.lay('#191412', span(best, .42, .30) * clump)
	c.high = c.high + .010 * shell * span(best, .3, .6)


@person
def aldrec():
	"""Aldrec the Unmourned, who was king of Brinehold and went down with his ships. He was a good king. He does as he is told now, and gives orders to a fleet that sank with him"""
	k = Demon('aldrec', size=2048 if FULL else 1024, ankle=.13, shin=.49, thigh=.49, hipwide=.135, waist=.14, belly=.19, chest=.35, neck=.045, head=.285, shoulder=.300, collar=.10, upper=.36, fore=.34, hand=.19, foot=.26, toe=.10, arm=56, stoop=.10, crane=.06, wide=1.1, deep=1.1)
	hips, spine, chest, neck, head = at_of(k, 'hips', 'spine', 'chest', 'neck', 'head')
	shoulder, elbow, wrist, hip, knee, foot, toes = at_of(k, 'upperarm.l', 'lowerarm.l', 'hand.l', 'upperleg.l', 'lowerleg.l', 'foot.l', 'toes.l')
	eye = head + V(0, -.074, .156)
	k.joint('lids', 'head', tuple(eye), tuple(eye + V(0, -.05, 0)))
	clay = k.clay(.0100)
	clay.ball(hips, (.165, .125, .115), 'hips', .05)
	clay.muscle([hips + V(0, 0, .04), spine + V(0, .005, .04), chest + V(0, 0, .04)], [.125, .112, .150], [(0, 'hips'), (.5, 'spine'), (1, 'chest')], .06, flat=((0, 1, 0), .82))
	clay.ball(chest + V(0, .01, .17), (.205, .145, .200), 'chest', .05)
	clay.muscle([neck + V(.03, .05, -.01), chest + V(.14, .04, .32), shoulder], [.050, .062, .048], 'chest', .05, both=True)
	arm_of(clay, shoulder, elbow, wrist, 1.15)
	clay.muscle([hip, (hip + knee) / 2 + V(0, -.012, 0), knee, (knee + foot) / 2 + V(0, .022, .02), foot + V(0, 0, .02)], [.106, .096, .064, .066, .048], [(0, 'hips'), (.1, 'upperleg.l'), (.42, 'upperleg.l'), (.56, 'lowerleg.l'), (1, 'lowerleg.l')], .05, both=True)
	clay.muscle([foot + V(0, .055, -.055), toes + V(0, .045, .02), toes + V(0, -.085, .0)], [.050, .056, .034], [(0, 'foot.l'), (.6, 'foot.l'), (1, 'toes.l')], .04, flat=((0, 0, 1), .8), both=True)
	clay.muscle([chest + V(0, -.01, .30), neck + V(0, .01, .02), head + V(0, .03, .08)], [.080, .060, .054], [(0, 'chest'), (.5, 'neck'), (1, 'head')], .05)
	# (his cuirass, stove in on the one side, and what can be seen through it)
	cut = lambda q: np.maximum.reduce([np.abs(q[..., 2] - .10) - .80, .0 * q[..., 0] - 1])
	clay.shell(chest + V(0, .005, .15), (.222, .166, .235), .016, 'chest', cut, .006, both=True)
	left = hand_of(k, clay, wrist, .160, .0125, (.40, .34, .38, .46), .5)
	right = hand_of(k, clay, k.J('hand.r'), .160, .0130, .98, .10, '.r')

	def paint(c):
		p = c.p
		x, y, z = p[..., 0], p[..., 1], p[..., 2]
		# (drowned flesh, eel leather where he is dressed)
		c.lay('#5d6a66')
		c.lay('#36413f', span(clouds(p, .08, 91, 4), .42, .75) * .8)
		c.lay('#98a094', span(c.bend, .1, .7) * .5)
		body_ = span(z, neck[2] - .02, neck[2] - .05)
		c.lay('#2f3436', body_ * .9)
		c.lay('#5a5f5c', body_ * span(c.bend, .1, .7) * .5)
		rows = np.sin(z / .012 * math.pi) * np.sin((x + y) / .012 * math.pi)
		c.lay('#7d8280', body_ * span(rows, .4, .95) * .55)
		c.lay('#131718', body_ * span(-c.bend, .08, .6) * .85)
		on = c.on('plate')
		edge = c.border('plate')
		c.lay('#3f6f70', on)
		c.lay('#24454a', span(clouds(p, .11, 92, 3), .42, .75) * .8 * on)
		c.lay('#86ab9c', span(clouds(p, .05, 93, 4, .6), .54, .72) * .65 * on)
		c.lay('#7a4526', span(clouds(p, .06, 94, 3, stretch=(1, 1, 2.5)), .58, .76) * .75 * on)
		fan = np.cos(np.arctan2(x, np.maximum(z - chest[2] + .10, .02)) * 17)
		c.lay('#14282c', span(fan, -.5, -1.0) * .8 * on * span(y, chest[1] + .02, chest[1] - .02))
		c.lay('#b8d0c4', span(fan, .75, 1.0) * .35 * on * span(y, chest[1] + .02, chest[1] - .02))
		band = span(edge, .024, .020) * on
		c.lay('#8a6a3c', band)
		c.lay('#e0bc7c', np.exp(-(((edge - .013) / .003) ** 2)) * on * .7)
		# (what killed him went in under the breastbone. It is lit now)
		wound = np.hypot(x / .062, (z - chest[2] - .015) / .092) + .55 * (clouds(p, .035, 95, 3) - .5)
		front = span(y, chest[1] - .02, chest[1] - .06)
		c.lay('#0c1214', span(wound, 1.25, 1.0) * front * .9)
		burning(c, span(wound, .95, .45) * front)
		splits = web(p, .10, 96, .035) * span(wound, 2.4, 1.1) * front * on
		burning(c, splits * .9)
		clump = span(clouds(p, .10, 97, 3), .58, .64) * span(c.open, .3, .5)
		mouths = web(p, .020, 98, .25)
		c.lay('#c4bba4', clump * (1 - mouths) * .85)
		c.lay('#1c1714', clump * span(mouths, .7, 1.0) * .8)
		c.metal = np.maximum(c.metal, np.asarray(on * .35, 'f4'))
		c.relief(clouds(p, .02, 99, 2) * .002 + rows * body_ * .0010 + fan * on * .0025 + clump * (1 - mouths) * .006, 1.0)

	clay.skin(paint, 6400, fine=1.0, share='body')
	kings_armour(k, hips, shoulder, elbow, wrist, hip, knee, foot)
	kings_head(k, head, eye)
	sea_king_crown(k, head)
	sail = old_cloth('#4f625e', burnt='#2c3a30', holes=.17)
	rags(k, 'cape', neck + V(0, .06, -.02), [(2.05, .16, 1.42, (.190, .110)), (2.62, .17, 1.52, (.150, .125)), (-2.62, .17, 1.48, (.150, .125)), (-2.05, .16, 1.38, (.190, .110)), (3.14, .17, 1.56, (.10, .135))], sail, bones='chest', team=(1, 2, 4), out=.26, stiff=.06)
	rags(k, 'tabard', hips + V(0, 0, .10), [(0.0, .125, .82, (.180, .140)), (1.3, .110, .56, (.185, .145)), (-1.3, .110, .60, (.185, .145))], sail, team=(0,), out=.08)
	weed(k, chest, shoulder, hips)
	k.has_talk = True
	return k.done([('drowned_crownblade', 'handslot.r')], lordclips.king(k.rig))


def kings_armour(k, hips, shoulder, elbow, wrist, hip, knee, foot):
	upper, fore, thigh, shin = elbow - shoulder, wrist - elbow, knee - hip, foot - knee
	for number, (start, long, rise) in enumerate(((.20, .42, .02), (-.02, .46, .03), (-.26, .52, .06))):
		leaf(k, shoulder + upper * start, shoulder + upper * (start + long), V(.58, -.04, .82), (.094 + .012 * number, .088 + .01 * number), 98, 'upperarm.l' if number < 2 else 'shoulder.l', drowned_plate(7), rise=rise, hook=.02 * number, share='pauldron', across=10, point=.45, broad=.5, fine=1.4)
	leaf(k, elbow - fore * .04, elbow + fore * .92, V(.55, .30, .75), (.066, .054), 128, 'lowerarm.l', drowned_plate(5), rise=.012, share='vambrace', across=9, point=.35, broad=.6)
	leaf(k, knee - shin * .16, knee + shin * .90, V(.12, -1, .1), (.080, .064), 118, 'lowerleg.l', drowned_plate(5), rise=.008, share='greave', across=9, lines=7, point=.35, broad=.6)
	leaf(k, hip + thigh * .10, hip + thigh * .74, V(.62, -.78, 0), (.108, .090), 74, 'upperleg.l', drowned_plate(5), rise=.012, share='cuisse', across=8, point=.5)
	for turn, long in ((.70, .24), (1.45, .27), (2.2, .24)):
		out = V(math.sin(turn), -math.cos(turn), 0)
		leaf(k, hips + V(0, 0, .12), hips + V(0, 0, .12 - long), out, (.168, .205), 24, 'hips', drowned_plate(3), rise=.03, share='tasset', across=4, broad=.6, point=.5)

	def belt(c):
		c.flat()
		c.lay('#3a2c26')
		c.lay('#8a6a3c', span(np.abs(c.v - .5), .36, .42))
		c.lay('#4a7a6a', span(noise(*metres(c), .03, 4, 3), .5, .7) * .6)

	ring = lambda u, v: hips + np.stack([np.sin(np.asarray(u) * math.pi) * .182, -np.cos(np.asarray(u) * math.pi) * .146, .125 - .070 * np.asarray(v)], -1)
	k.m.surf(ring, 9, 1, belt, 'hips', mirror=True, share='belt', fine=1.3, rim=.012, rims='tb', off=(0, 0, None))


def kings_head(k, head, eye):
	"""Orsen has his brow and his nose. The rest the sea has had"""
	clay = k.clay(.0045, 'head')
	at = lambda x, y, z: head + V(x, y, z)
	clay.ball(at(0, .028, .195), (.080, .104, .092), 'head', .02)
	clay.muscle([at(0, -.042, .208), at(0, -.052, .145), at(0, -.056, .080)], [.060, .053, .040], 'head', .03)
	clay.muscle([at(.064, .002, .150), at(.059, -.044, .124), at(.034, -.074, .102)], [.017, .018, .011], 'head', .018, both=True)
	clay.muscle([at(.006, -.100, .176), at(.038, -.098, .182), at(.070, -.056, .176)], [.0115, .0135, .0120], 'head', .012, both=True)
	clay.muscle([at(0, -.096, .176), at(0, -.120, .148), at(0, -.126, .116)], [.0095, .0110, .0100], 'head', .012, flat=((1, 0, 0), .8))
	clay.ball(at(.010, -.111, .112), (.0075, .010, .0065), 'head', .008, both=True)
	clay.hollow_ball(eye + V(.034, -.022, .000), (.0225, .021, .0125), .010, (unit(V(1, 0, -.06)), V(0, 1, 0), unit(V(.06, 0, 1))), both=True)
	clay.hollow_ball(at(.068, -.064, .080), (.023, .030, .030), .022, both=True)
	clay.ball(at(0, -.080, .076), (.032, .026, .017), 'head', .016)
	clay.muscle([at(0, -.1080, .0745), at(.018, -.1020, .0735), at(.032, -.086, .0700)], [.0052, .0050, .0030], 'head', .006, both=True)
	clay.muscle([at(0, -.1050, .0590), at(.017, -.0990, .0595), at(.031, -.085, .0630)], [.0060, .0054, .0028], 'jaw', .006, both=True)
	clay.muscle([at(.062, .010, .116), at(.058, -.014, .056), at(.032, -.068, .024), at(0, -.090, .016)], [.0165, .0170, .0170, .0170], [(0, 'head'), (.22, 'jaw'), (1, 'jaw')], .018, both=True)
	clay.ball(at(0, -.064, .046), (.036, .032, .013), 'jaw', .014)
	clay.hollow_ball(at(0, -.066, .0660), (.026, .038, .0060), .003)
	clay.hollow_line([at(0, -.114, .0668), at(.019, -.106, .0668), at(.034, -.088, .0662)], [.0026, .0026, .0018], .002, both=True)
	clay.muscle([at(0, .040, .10), at(0, .032, .00)], [.056, .054], [(0, 'head'), (1, 'neck')], .02)

	def paint(c):
		x, y, z = np.abs(c.p[..., 0]), c.p[..., 1] - head[1], c.p[..., 2] - head[2]
		p = c.p
		c.lay('#8b9890')
		c.lay('#55655f', span(clouds(p, .05, 101, 4), .42, .78) * .75)
		c.lay('#c3c8ba', span(c.bend, .05, .6) * .55)
		c.lay('#2c3835', span(-c.bend, .05, .55) * .8)
		c.lay('#3b4a46', np.exp(-(((x - .060) / .022) ** 2) - ((z - .080) / .030) ** 2) * span(y, .0, -.04) * .6)
		socket = np.exp(-(((x - .035) / .030) ** 2) - ((z - .154) / .022) ** 2) * span(y, -.02, -.06)
		c.lay('#101617', socket * .85)
		c.lay('#d2640f', np.exp(-(((x - .034) / .021) ** 2) - ((z - .146) / .012) ** 2) * span(y, -.02, -.06) * .40, 'light')
		# (one cheek is gone to the bone, on the right; the eye sees what the teeth were)
		bare = np.hypot((p[..., 0] + .050) / .030, (z - .082) / .030) + .7 * (clouds(p, .020, 102, 3) - .5)
		gone = span(bare, 1.0, .86) * span(y, .0, -.03)
		c.lay('#241a18', span(bare, 1.18, 1.0) * span(y, .0, -.03) * .85)
		c.lay('#b8ab90', gone)
		rows = span(np.abs(z - .070), .017, .013)
		c.lay('#241610', gone * rows * (np.abs(np.mod(x / .0072, 1) - .5) > .38))
		c.lay('#241610', gone * np.exp(-(((z - .070) / .0020) ** 2)))
		burning(c, gone * (1 - rows) * span(clouds(p, .03, 103, 2), .55, .7) * .8)
		lips = np.exp(-(((z - .0665) / .0055) ** 2)) * span(x, .036, .028) * span(y, -.05, -.08) * (1 - gone)
		c.lay('#2d2c30', lips * .8)
		veins = np.exp(-((np.abs(clouds(p, .035, 104, 3) - .5) / .014) ** 2))
		c.lay('#2f4a52', veins * .45 * (1 - gone))
		c.lay('#e9ece6', np.exp(-(((z - .184 - .02 * np.sin(x * 60)) / .0045) ** 2)) * span(x, .010, .016) * span(x, .068, .058) * span(y, -.03, -.06) * .75)
		c.lay('#080606', span(c.open, .22, .06) * np.exp(-(((z - .066) / .015) ** 2)) * span(y, 0, -.02) * .9)
		c.metal = np.maximum(c.metal, .12)
		c.relief(clouds(p, .010, 105, 2) * .0010, .9)

	clay.skin(paint, 3300, fine=5.2, share='face')
	spot = eye + V(.0338, .0005, -.001)
	eyes(k, spot, (.0150, .0135, .0118), -.04, slit=False)
	brow_lids(k, spot, (.0172, .0162, .0150), '#6d7a74')
	# hair and beard: his own, white, and what has grown among it
	def weeds(c, tip):
		x, y = metres(c)
		c.lay('#3f5a34', span(noise(x, y * .3, .05, c.seed + 4, 2), .56, .70) * .7)

	lank = [wisps('#4a5852', '#e2e7dd', 11 + 4 * i, weeds, i, .46 - .06 * i, .042) for i in range(3)]

	def lock_(foot, points, wide, out, name, joint):
		chain = k.rig.chain(name, joint, [tuple(p) for p in points], stiff=.08, thick=.02, weight=.7)
		side = unit(np.cross(out, V(0, 0, 1)))

		for layer in range(3):
			def fn(u, v, layer=layer):
				s, v = np.asarray(u, 'f8') * 2 - 1, np.asarray(v, 'f8')
				spots = np.linspace(0, 1, len(points))
				at_ = np.stack([np.interp(v, spots, [p[i] for p in points]) for i in range(3)], -1)
				aside = (0, -.55, .55)[layer] * wide * (.3 + v)
				return at_ + side * (s * wide * (1.15, .85, .85)[layer] * (1 - .35 * v) + aside)[..., None] + out * ((1 - s * s) * .012 + .006 * layer)[..., None] + V(0, 0, 1) * (v * .035 * layer)[..., None]

			k.m.surf(fn, 2, 8, lank[layer], tuple(chain) + (joint,), share='rag %s %d' % (name[:4], layer), fine=1.5, off=tuple(foot - out * 2), sharp=4)

	for number, (x, y, z, long, wide) in enumerate(((.0, -.092, .030, .30, .026), (.026, -.080, .032, .26, .024), (-.026, -.080, .032, .27, .024), (.048, -.044, .046, .20, .022), (-.048, -.044, .046, .21, .022))):
		foot = at(x, y, z)
		out = unit(V(x * 8, -1, 0))
		lock_(foot, [foot, foot + out * .030 - V(0, 0, long * .3), foot + out * .035 - V(0, 0, long * .65), foot + out * .02 - V(x * .4, 0, long)], wide, out, 'beard%d' % number, 'jaw')
	for number, turn in enumerate((1.25, 1.8, 2.4, 3.1, -2.4, -1.8, -1.25)):
		out = V(math.sin(turn), -math.cos(turn), 0)
		foot = at(0, .02, .205) + out * V(.078, .098, 0)
		long = .36 + .05 * math.sin(number * 2.3)
		lock_(foot, [foot, foot + out * .022 - V(0, 0, long * .3), foot + out * .045 - V(0, 0, long * .65), foot + out * .05 - V(0, 0, long)], .040, out, 'mane%d' % number, 'head')


def sea_king_crown(k, head):
	"""The crown of Brinehold, that Orsen had to have made again because this one was never found: brass, waves and coral; the coral has gone on growing"""
	def band(u, v):
		a = np.asarray(u, 'f8') * math.pi
		v = np.asarray(v, 'f8')
		spike = .060 * np.abs(np.cos(a * 4)) ** 2.2 + .030 * np.exp(-((a / .5) ** 2))
		return head + np.stack([np.sin(a) * (.0935 + .010 * (1 - v)), .022 - np.cos(a) * (.1165 + .012 * (1 - v)), .222 + (1 - v) * (.034 + spike) + .012 * np.cos(a)], -1)

	def brass_(c):
		c.flat()
		x, y = metres(c)
		c.lay('#a47c42')
		c.lay('#4a7a6a', span(noise(x, y, .030, 3, 4), .46, .68) * .85)
		c.lay('#5a3a20', span(noise(x, y, .045, 7, 3), .55, .78) * .7)
		c.lay('#f0d090', np.exp(-(((c.v - .93) / .035) ** 2)) * .7 + np.exp(-(((c.v - .62) / .02) ** 2)) * .5)
		wave = np.abs(c.v - .78 - .05 * np.sin(x / .016))
		c.lay('#2a1c10', np.exp(-((wave / .018) ** 2)) * .8)
		c.lay('#e8c888', span(c.v, .07, .01) * .8)
		c.metal = c.metal + .6

	k.m.surf(band, 24, 4, brass_, 'head', mirror=True, both=True, inside=brass_, share='crown', fine=2.2, rim=.006, rims='t', off=tuple(head + V(0, .022, .23)))

	def coral(c):
		c.flat()
		x, y = metres(c)
		c.lay('#b8503c')
		c.lay('#5a2420', span(noise(x, y, .02, c.seed, 3), .5, .75) * .8 + span(c.v, .25, 0) * .6)
		c.lay('#f0b898', span(c.v, .75, 1.0) * .8)

	for number, (turn, long, lean) in enumerate(((.35, .20, .15), (.80, .27, .35), (1.30, .23, .55), (1.85, .17, .70), (2.5, .15, .6), (-.95, .16, .45), (-1.6, .12, .65), (-2.4, .13, .6))):
		out = V(math.sin(turn), -math.cos(turn), 0)
		foot = head + V(0, .022, .245) + out * V(.096, .118, 0)
		tip = foot + out * long * lean + V(0, 0, long)
		horn(k, [foot - V(0, 0, .03), foot + out * long * .15 + V(0, .01, long * .45), tip], .0130, 'head', coral, mirror=False, share='coral', sides=6, lines=7, fine=1.2, tip=.35)
		for side in (1, -1):
			start = foot + out * long * lean * .35 + V(0, .005, long * (.42 if side > 0 else .62))
			way = V(math.cos(turn), math.sin(turn), 0) * side
			horn(k, [start, start + way * .035 + V(0, 0, .030), start + way * .045 + out * .02 + V(0, 0, .080)], .0085, 'head', coral, mirror=False, share='coral', sides=5, lines=4, fine=1.0, tip=.4)


def weed(k, chest, shoulder, hips):
	"""Kelp has him by the shoulder and does not let go"""
	def kelp(c):
		c.flat()
		x, y = metres(c)
		c.lay('#4c5c30')
		c.lay('#232c18', span(noise(x, y * .3, .03, c.seed, 3), .45, .75) * .8)
		c.lay('#94a058', np.exp(-(((c.u - .5) / .06) ** 2)) * .7)
		wavy = np.abs(c.u - .5) * 2 + .22 * np.sin(c.v * 34) + .12 * np.sin(c.v * 71 + 2)
		c.cut(span(wavy, .92, .84) * span(c.v, 1.0, .97))
		c.metal = c.metal + .25

	for number, (at, long, turn, parent) in enumerate((((.27, -.10, .36), .72, .3, 'chest'), ((.32, .02, .34), .86, 1.2, 'chest'), ((-.20, -.13, .36), .46, -.2, 'chest'), ((.17, -.10, -.30), .52, .7, 'hips'), ((-.18, -.06, -.28), .60, -1.0, 'hips'))):
		foot = chest + V(*at)
		out = V(math.sin(turn), -math.cos(turn), 0)
		side = V(math.cos(turn), math.sin(turn), 0)
		points = [foot, foot + out * .045 - V(0, 0, long * .3), foot + out * .05 - V(0, 0, long * .65), foot + out * .04 - V(0, 0, long)]
		chain = k.rig.chain('kelp%d' % number, parent, [tuple(p) for p in points], stiff=.05, thick=.03, weight=.9)

		def strip(u, v, points=points, side=side, out=out, number=number):
			s, v = np.asarray(u, 'f8') * 2 - 1, np.asarray(v, 'f8')
			at_ = np.stack([np.interp(v, (0, .3, .65, 1), [p[i] for p in points]) for i in range(3)], -1)
			return at_ + side * (s * .034 + .012 * np.sin(v * 12 + number))[..., None] + out * (.012 * np.sin(v * 17 + s * 2))[..., None]

		k.m.surf(strip, 2, 12, kelp, tuple(chain) + (parent,), share='rag kelp %d' % (number % 2), fine=1.2, off=tuple(foot - out * 2), sharp=4)
