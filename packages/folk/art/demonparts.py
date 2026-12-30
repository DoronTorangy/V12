"""
Parts several of the Dreadmarrow have: burning eyes, hands and claws, the smoke a body ends in, the skin of a wing (`dreadmarrow.py`, `dreadbrood.py`,
`dreadlords.py`)
"""
import math

import numpy as np

from brush import noise, rgb, span
from clay import clouds
from demon import AMBER, AMBERHOT, bony, burning, clawed, horn, wisp_paint, wisps
from form import V
from model import unit
from stuff import drape, metres

def arm_bones(s):
	"""What moves an arm along its length, from the collar to the wrist"""
	return [(0, 'shoulder' + s), (.10, 'upperarm' + s), (.42, 'upperarm' + s), (.56, 'lowerarm' + s), (1, 'lowerarm' + s)]


def charred_relief(c):
	fine = clouds(c.p, .020, 3, 3)
	drawn = np.abs(clouds(c.p, .030, 9, 2, stretch=(1, 1, 3.4)) - .5)
	return fine * .0022 - np.exp(-((drawn / .030) ** 2)) * .0016


def eyes(k, at, size, tilt=0.0, share='eye', slit=True, bones='head', mirror=True):
	"""Burning eyes: hot in the middle, a slit of black in them, lit whatever the light"""
	def paint(c):
		c.flat()
		x, y = (c.u - .5) * 2, (c.v - .5) * 2
		far = np.hypot(x * 1.6, y * 1.6)
		c.lay('#e0640c')
		c.lay(AMBER, span(far, 1.2, .6))
		c.lay(AMBERHOT, span(far, .75, .15))
		if slit:
			c.lay('#2a0a04', span(np.abs(x) - .10 * (1 - np.abs(y)), .05, .0) * span(np.abs(y), .78, .6))
		c.shines(1.0)
	at = np.array(at, 'f8')
	r = np.array(size, 'f8') * np.ones(3)

	def ball(u, v):
		a, b = (np.asarray(u, 'f8') - .5) * math.pi * 1.2, (np.asarray(v, 'f8') - .5) * math.pi
		q = np.stack([np.sin(a) * np.cos(b) * r[0], -np.cos(a) * np.cos(b) * r[1], -np.sin(b) * r[2]], -1)
		c, s = math.cos(tilt), math.sin(tilt)
		return at + np.stack([q[..., 0] * c - q[..., 2] * s, q[..., 1], q[..., 0] * s + q[..., 2] * c], -1)

	k.m.surf(ball, 8, 6, paint, bones, mirror=mirror, off=tuple(at), fine=2.0, share=share)


def fingers(clay, hand, way, back, side, size, spread, curl, thick, bones, lengths=(.86, 1.0, .96, .78), thumb=True):
	"""
	A hand of clay: a palm and long fingers of three bones. `curl`: how far each is closed, 0 to 1 (one number, or one a finger). Gives back where each
	finger ends and which way it points, for its claw
	"""
	way, back, side = unit(np.array(way, 'f8')), unit(np.array(back, 'f8')), unit(np.array(side, 'f8'))
	hand = np.array(hand, 'f8')
	palm = hand + way * size * .30
	clay.ball(palm, (size * .30, size * .38, size * .135), bones, .03, (side, way, back))
	ends = []
	curls = curl if hasattr(curl, '__len__') else (curl,) * 4
	for number, along in enumerate((-.27, -.09, .09, .27)):
		root = hand + way * size * .56 + side * along * size * .92
		out = unit(way + side * along * spread)
		length = size * .92 * lengths[number]
		points, angle, at = [hand + way * size * .30 + side * along * size * .6 + back * size * .04, root + back * size * .04], 0.0, root + back * size * .04
		for part, share in enumerate((.42, .33, .25)):
			angle += math.radians((20, 70, 55)[part]) * curls[number]
			go = out * math.cos(angle) - back * math.sin(angle)
			at = at + go * length * share
			points.append(at)
		clay.muscle(points, [thick * 1.05, thick * 1.15, thick * 1.02, thick * .92, thick * .72], bones, .016)
		for knuckle in points[1:4]:
			clay.ball(np.array(knuckle) + back * thick * .25, thick * 1.18, bones, .012)
		ends.append((at, go, unit(np.cross(side, go))))
	if thumb:
		curled = min(curls[0], .8)
		first = hand + way * size * .10 - side * size * .26
		second = first + (way * .55 - side * .75 - back * .25 * curled) * size * .34
		third = second + unit(way * (1 - .3 * curled) - side * (.30 - .6 * curled) - back * (.35 + .5 * curled)) * size * .36
		clay.muscle([hand + way * size * .12, first, second, third], [thick * 1.2, thick * 1.35, thick * 1.1, thick * .8], bones, .02)
		go = unit(third - second)
		ends.append((third, go, unit(np.cross(side, go))))
	return ends


def claws(k, ends, long, wide, bones, hook=.45, share='claw', paint=clawed):
	"""Hooked claws at the ends of fingers or toes: `ends` of `fingers`"""
	for at, go, up in ends:
		points = [at - go * long * .18, at + go * long * .30 + up * long * .06, at + go * long * .72 - up * long * .10 * hook, at + go * long - up * long * hook]
		horn(k, points, wide, bones, paint, mirror=False, share=share, flat=1.25, front=tuple(up), sides=5, lines=5, fine=1.2, tip=.02, root=.75)


def lids(k, eye):
	"""Heavy lids, always a little lowered: they turn about the line through both eyes"""
	def paint(c):
		c.flat()
		c.lay('#4a3f43')
		c.lay('#191318', span(c.v, .70, 1.0))
		c.lay('#7b6d6e', np.exp(-(((c.v - .45) / .16) ** 2)) * .5)
	middle = eye + V(.0335, .0005, -.001)

	def shell(u, v):
		a = (np.asarray(u, 'f8') - .5) * math.pi * .96
		b = math.radians(100) - math.radians(84) * np.asarray(v, 'f8')
		return middle + np.stack([np.sin(a) * .0172, -np.cos(a) * np.cos(b) * .0162, np.sin(b) * (.0152 - .004 * np.abs(np.sin(a)))], -1) + V(0, 0, 0)

	k.m.surf(shell, 9, 5, paint, 'lids', mirror=True, off=tuple(middle), fine=1.2, share='lid')


def bony_limb(c):
	bony(c)
	c.lay('#2c252b', .62 + .3 * span(c.v, .5, 0))
	c.lay('#8f8480', np.exp(-(((c.u - .5) / .10) ** 2)) * .5)


def burning_limb(c):
	"""The arm of a wing: the same, split along its length and burning in the split"""
	bony_limb(c)
	x, y = metres(c)
	split = np.abs(noise(x, y * .22, .035, c.seed + 13, 3) - .5)
	burning(c, np.exp(-((split / .030) ** 2)) * span(noise(x, y, .16, c.seed + 14, 2), .36, .52) * span(c.v, 1.0, .86))


def skin_of_wing(seed):
	"""Thin and burnt, veins in it that glow a little against the light, holes, an edge in shreds"""
	def paint(c):
		c.flat()
		x, y = metres(c)
		c.lay('#3a2a30')
		c.lay('#1a1318', span(noise(x, y, .16, seed + 3, 3), .4, .75) * .8)
		c.lay('#574450', span(noise(x, y, .22, seed + 9, 2), .5, .8) * .5)
		veins = np.abs(noise(x + .02 * np.sin(y * 20), y * .55, .10, seed + 5, 3) - .5)
		c.lay('#0e090d', np.exp(-((veins / .016) ** 2)) * .8)
		c.lay('#b4703c', np.exp(-(((veins - .028) / .010) ** 2)) * span(c.v, .1, .5) * .35)
		c.lay('#a59a98', span(np.abs(c.u - .5), .46, .50) * .6)
		holes = noise(x, y * .8, .13, seed + 14, 3, .55)
		shreds = noise(x, y * .22, .045, seed + 20, 3, .6)
		there = np.minimum(span(holes, .285 + .10 * c.v, .325 + .10 * c.v), span(shreds + (1 - c.v) * 2.4, .42, .50))
		there = np.maximum(there, span(c.v, .10, .05))
		burnt = np.minimum(np.abs(holes - .31 - .10 * c.v) / .03, np.abs(shreds + (1 - c.v) * 2.4 - .50) / .05)
		c.lay('#d0874a', np.exp(-(burnt ** 2)) * .55)
		c.high = c.high - .003 * np.exp(-((veins / .02) ** 2))
		c.cut(there)

	return paint


def shroud(k, hips, wide=.30, long=1.25, name='smoke', seed=0, high=0.0, spread=1.0, trailing=True):
	"""Where legs would be: the body runs out in torn dark smoke that drags after it along the ground"""
	drag = 1.0 if trailing else .35
	lines, faces = [], []
	for number, (turn, much, lie) in enumerate(((2.75, 1.0, .04), (-2.75, .92, .10), (3.14, 1.18, .16), (1.7, .72, .05), (-1.7, .78, .08), (.5, .52, .06), (-.5, .56, .05))):
		x, y = math.sin(turn) * spread, -math.cos(turn)
		foot = hips + V(x * wide * .42, y * wide * .34, .06)
		ground = lie + high
		drop = foot[2] - ground
		out = V(x * .55, max(y, -.15) * .9 + .45 * drag, 0) * much * long
		lines.append([foot, foot + V(x * .10, y * .06 + .04, -drop * .45), V(foot[0], foot[1], ground + .07) + out * .40, V(foot[0], foot[1], ground) + out * .78 + V(.05 * (-1) ** number, 0, .03), V(foot[0], foot[1], ground + .05) + out])
		faces.append((x, y * .6, .75))
	wisps(k, name, 'hips', lines, wide * 1.35, wisp_paint(.96, seed=seed, amber=.5), stiff=.10, weight=.30, joints=4, down=10, across=3, share=name, fine=.45, tip=1.25, front=faces)


def stub(clay, hips, points, radii, bones):
	"""The end of a backbone that hangs into the smoke, bead by bead"""
	line = np.array([tuple(p) for p in points])
	clay.muscle(points, radii, bones, .04)
	for t in np.linspace(.15, 1, 7):
		at = np.array([np.interp(t, np.linspace(0, 1, len(line)), line[:, i]) for i in range(3)])
		size = np.interp(t, np.linspace(0, 1, len(radii)), radii)
		clay.ball(at + V(0, .012, 0), (size * 1.05, size * 1.25, size * .55), bones, .012)


def spike_of_bone(c):
	"""A long bone that came out through the skin: raw at the root, dark as smoked horn half way, pale to its point; its grain runs along it"""
	x, y = metres(c)
	c.flat()
	c.lay('#83766a')
	grain = noise(x, y * .07, .011, c.seed + 9, 3)
	c.lay('#3c322f', span(grain, .48, .80) * .75)
	c.lay('#d8ccb6', span(1 - grain, .55, .85) * .45)
	c.lay('#2a2227', span(c.v, .60, .08) * .80)
	c.lay('#efe8da', span(c.v, .55, 1.0) * .80)
	c.lay('#4a1a10', span(c.v, .16, .02) * .9)
	burning(c, span(noise(x, y * .3, .020, c.seed + 8, 2), .54, .72) * span(c.v, .15, .05) * .9)
	crack = np.abs(noise(x, y * .10, .024, c.seed + 11, 2) - .5)
	c.lay('#1c1518', np.exp(-((crack / .018) ** 2)) * span(c.v, .95, .5) * .7)
	c.lay('#f6f0e4', np.exp(-(((c.u - .42) / .06) ** 2)) * span(c.v, .15, .6) * .45)
	c.high = c.high - .0016 * np.exp(-((crack / .03) ** 2)) + .0008 * grain


# ------------------------------------------------------------ limbs of clay, all for the left, on both sides unless said
def leg_bones(s):
	return [(0, 'hips'), (.10, 'upperleg' + s), (.42, 'upperleg' + s), (.56, 'lowerleg' + s), (1, 'lowerleg' + s)]


def arm_of(clay, shoulder, elbow, wrist, q=1.0, side='.l', both=True, fore=1.0):
	"""A long dry arm, its muscles drawn. `q`: how thick, `fore`: how much more so below the elbow"""
	upper, lower = elbow - shoulder, wrist - elbow
	joint = 'lowerarm' + side
	clay.ball(shoulder + upper * .04, np.array((.060, .062, .070)) * q, 'upperarm' + side, .045 * q, both=both)
	clay.muscle([shoulder - upper * .08, shoulder + upper * .35, elbow, elbow + lower * .30, wrist], np.array((.048, .043, .034, .036 * fore, .024 * fore)) * q, arm_bones(side), .04 * q, both=both)
	clay.muscle([shoulder + upper * .22 + V(0, -.028, 0) * q, shoulder + upper * .52 + V(0, -.036, 0) * q, elbow + V(0, -.018, .02) * q], np.array((.020, .032, .014)) * q, 'upperarm' + side, .02 * q, both=both)
	clay.muscle([shoulder + upper * .18 + V(0, .030, 0) * q, shoulder + upper * .50 + V(0, .036, 0) * q, elbow + V(0, .024, 0) * q], np.array((.022, .030, .016)) * q, 'upperarm' + side, .02 * q, both=both)
	out = unit(np.cross(lower, V(0, -1, 0))) * (1 if side == '.l' else -1)
	clay.muscle([elbow - lower * .04 + out * .018 * q, elbow + lower * .32 + out * .026 * q * fore, wrist + out * .008 * q], np.array((.022, .026 * fore, .010)) * q, joint, .02 * q, both=both)
	clay.ball(elbow + V(0, .028, 0) * q, np.array((.018, .026, .022)) * q, joint, .02 * q, both=both)


def leg_of(clay, hip, knee, hock, q=1.0, both=True, side='.l'):
	"""A beast's leg, to the raised heel"""
	thigh, shin = knee - hip, hock - knee
	clay.muscle([hip + V(-.01, 0, .02) * q, hip + thigh * .40 + V(.006, -.020, 0) * q, knee, knee + shin * .35 + V(0, .012, 0) * q, hock], np.array((.082, .080, .048, .046, .028)) * q, leg_bones(side), .05 * q, both=both)
	clay.muscle([hip + thigh * .14 + V(.03, -.035, 0) * q, hip + thigh * .5 + V(.022, -.050, 0) * q, knee + V(.008, -.028, .035) * q], np.array((.030, .044, .020)) * q, 'upperleg' + side, .03 * q, both=both)
	clay.muscle([hip + V(-.02, .06, -.02) * q, hip + thigh * .5 + V(0, .040, 0) * q, knee + V(0, .035, 0) * q], np.array((.045, .042, .022)) * q, 'upperleg' + side, .03 * q, both=both)
	clay.ball(knee + V(0, -.026, .005) * q, np.array((.030, .026, .036)) * q, 'lowerleg' + side, .02 * q, both=both)
	clay.muscle([knee + V(0, .035, -.03) * q, knee + shin * .32 + V(.004, .062, 0) * q, hock + V(0, .020, .06) * q], np.array((.028, .044, .013)) * q, 'lowerleg' + side, .025 * q, both=both)


def foot_of(clay, hock, toes, q=1.0, both=True, side='.l', long=1.0, turns=((-.55, .86), (-.05, 1.0), (.45, .88))):
	"""From the heel down: one long bone, then toes. Gives back where the toes end, for `claws`"""
	clay.muscle([hock + V(0, .012, .01) * q, hock + (toes - hock) * .5 + V(0, .004, 0) * q, toes + V(0, .01, .012) * q], np.array((.034, .028, .040)) * q, 'foot' + side, .03 * q, both=both)
	clay.muscle([hock + V(0, .030, .02) * q, toes + V(0, .050, .03) * q], np.array((.016, .014)) * q, 'foot' + side, .02 * q, both=both)
	ends = []
	low = toes[2]
	for turn, much in turns:
		go = V(math.sin(turn), -math.cos(turn), 0)
		reach = much * long * q
		first, second, end = toes + go * .10 * reach + V(0, 0, .010) * q, toes + go * .17 * reach - V(0, 0, low * .10), toes + go * .235 * reach - V(0, 0, low * .50)
		clay.muscle([toes + V(0, .01, 0) * q, first, second, end], np.array((.032, .027, .023, .019)) * q, [(0, 'foot' + side), (.3, 'toes' + side), (1, 'toes' + side)], .02 * q, both=both)
		clay.ball(first + V(0, 0, .010) * q, .025 * q, 'toes' + side, .014 * q, both=both)
		ends.append((end, unit(go + V(0, 0, -.25)), V(0, 0, 1)))
	return ends


def talons(k, ends, long, wide, hook=.28):
	"""Claws on both feet, from what `foot_of` gave"""
	for s, x in (('.l', 1), ('.r', -1)):
		claws(k, [(e * V(x, 1, 1), g * V(x, 1, 1), u) for e, g, u in ends], long, wide, 'toes' + s, hook, 'talon')


def hand_of(k, clay, wrist, size, thick, curl, spread, s='.l', both=False, **how):
	"""A hand in the body's own clay. Gives back where its fingers end"""
	way, back = (V(*w) for w in k.rig.ways[s])
	over = unit(np.cross(way, back))
	over = over * (1 if over[1] > 0 else -1)
	before = len(clay.lumps)
	clay.muscle([wrist - way * size * .24, wrist + way * size * .30], [thick * 2.0, thick * 2.5], 'hand' + s, thick * 2)
	ends = fingers(clay, wrist, way, back, over, size, spread, curl, thick, 'hand' + s, **how)
	if both:
		clay.lumps += [lump.mirrored() for lump in clay.lumps[before:]]
	return ends


def both_claws(k, ends, long, wide, hook=.40):
	for s, x in (('.l', 1), ('.r', -1)):
		claws(k, [(e * V(x, 1, 1), g * V(x, 1, 1), u * V(x, 1, 1)) for e, g, u in ends], long, wide, 'hand' + s, hook)


def ribs(clay, at, wide, front, back, drop, many, thick=.013, slope=.09, less=.05, bones='chest', low='spine', turn=4):
	"""Ribs that stand out: from the backbone round to the front. `at`: the middle of the chest where the topmost is, `less`: how much narrower each is"""
	for number in range(many):
		z = -number * drop
		k_ = 1 - less * number
		clay.muscle([at + V(.022, back, z + slope), at + V(wide * .86 * k_, back * .6, z + slope * .7), at + V(wide * k_, -front * .08, z), at + V(wide * .74 * k_, -front * .74 * k_, z - slope * .5), at + V(.032, -front * k_, z - slope * .5)],
			[thick * .8, thick, thick, thick * .95, thick * .6], bones if number < turn else low, thick, both=True)


def backbone(clay, points, joints, many=12, r=.018):
	"""A backbone that stands out of the skin. `joints`: ((how far along, joint), …), each up to there"""
	points = np.array([tuple(p) for p in points])
	along = np.linspace(0, 1, len(points))
	for t in np.linspace(0, 1, many):
		at = np.array([np.interp(t, along, points[:, i]) for i in range(3)])
		joint = next(name for upto, name in joints if t <= upto + 1e-6)
		clay.ball(at, (r, r * 1.45, r * .9), joint, r * .8)


def rags(k, name, top, parts, paint, bones='hips', stiff=.07, out=.16, flare=.16, team=()):
	"""
	Lengths of old cloth or skin that hang about a waist: `top` its middle, `parts` of (turn, half as wide, long, how far off the middle: (x, y)).
	`paint(seed, team)` → a paint; those whose number is in `team` have its colour
	"""
	for number, (turn, wide, long, off) in enumerate(parts):
		way = V(math.sin(turn), -math.cos(turn), 0)
		side = V(math.cos(turn), math.sin(turn), 0)
		start = top + way * V(off[0], off[1], 0)
		line = [tuple(start + way * (.02 + out * t ** 1.4) - V(0, 0, long * t)) for t in (0, .25, .5, .75, 1.0)]
		where = '.f' if abs(turn) < .5 else '.b' if abs(turn) > 2.5 else '.l' if turn > 0 else '.r'
		chain = k.rig.chain('%s%d%s' % (name, number, where), bones, line, stiff=stiff, thick=.03, hang=1.0, drop=.6)

		def cloth(u, v, start=start, way=way, side=side, wide=wide, long=long, turn=turn):
			s, v = np.asarray(u, 'f8') * 2 - 1, np.asarray(v, 'f8')
			fold = np.cos(s * 7 + turn * 3) * .016 * v ** .6 - .035 * s * s * (1 - v * .5)
			return start + side * (s * wide * (.84 + flare * 2 * v))[..., None] + way * (.02 + out * v ** 1.4 + fold)[..., None] - V(0, 0, 1) * (long * v)[..., None]

		tinted = number in team
		k.m.surf(cloth, 7, 9, paint(number + 3, tinted), tuple(chain) + (bones,), fine=1.0, both=False, team=tinted, off=(0, 0, None), share='rag %s %d' % (name, number), sharp=4)


def old_cloth(base, burnt='#c8743a', holes=.20):
	"""(for `rags`) cloth gone to shreds, its lower end burnt or rotten; `base`: its colour where it has not its master's"""
	def of(seed, team):
		def paint(c):
			c.flat()
			x, y = metres(c)
			mine = '#8d8b90' if team else base
			c.lay(mine)
			c.lay(rgb(mine) * .55, span(noise(x, y, .12, seed, 3), .42, .8) * .8)
			drape(c, mine, 4, deep=.85)
			c.flat()
			weave = noise(x, y, .010, seed + 2, 2)
			c.lay(rgb(mine) * .6, span(weave, .55, .8) * .4)
			c.lay('#120d12', span(c.v + .25 * (noise(x, y, .10, seed + 4, 2) - .5), .55, 1.0) * (.75 if team else .9))
			edge = noise(x, y * .16, .040, seed + 6, 3, .6) + (1 - c.v) * 2.1
			hole = noise(x, y * .6, .085, seed + 8, 3) - .10 * c.v
			c.lay(burnt, np.maximum(np.exp(-(((edge - .53) / .05) ** 2)), np.exp(-(((hole - holes - .04) / .02) ** 2))) * .5)
			c.cut(np.minimum(span(edge, .42, .50), np.maximum(span(hole, holes - .01, holes + .03), span(c.v, .12, .06))))
		return paint
	return of


def cold_fire(k, foot, parent='head', high=1.0, wide=.20, spread=1.0, many=5, name='halo', top=.92):
	"""The pale fire that stands behind a great one's head"""
	lines, faces = [], []
	for number, (x, tall, back) in enumerate(((.0, .78, .10), (.075, .62, .13), (-.080, .66, .12), (.13, .44, .16), (-.135, .42, .15))[:many]):
		x, tall, back = x * spread, tall * high, back * high
		start = foot + V(x * .8, 0, 0)
		lines.append([start, start + V(x * .9, .055 + back * .4, tall * .34), start + V(x * 1.3 + .03 * (-1) ** number, .10 + back, tall * .68), start + V(x, .16 + back, tall)])
		faces.append((x * 1.5, -1, .1))
	wisps(k, name, parent, lines, wide, wisp_paint(top, cold=True), stiff=.24, weight=-.10, joints=3, down=9, across=3, share='halo ' + name, fine=.9, tip=.75, front=faces)
