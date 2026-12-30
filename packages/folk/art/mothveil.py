"""
Mothveil: the last eleven thousand of a world the demons ate. They came through the Last Door four hundred years ago, went into an old wood, and have not said a
word to anybody since. Long, thin, very still, and their eyes give light. Everything they wear they have spun or shed: silk that was old before the kingdoms were
founded, the wings of great moths, down, brown pupa shells for armour, needles of bone. (The stuffs are in `moth.py`, what they hold in `mothgear.py`.)
"""
import math

import numpy as np

import clips
import moth
import trinkets
from form import *
from stuff import *
from beast import *
from dress import *
from frame import *
from heads import HERO, hero
from heads.hair import free, undyed
from kiln import bindings
from moth import *

people = {}
# (the wardrobe asks for a people's borders; theirs have none, their cloth ends in its own threads)
P = None


def person(fn):
	people[fn.__name__] = fn
	return fn


def done(k, held, way):
	"""The last thing done to each of them: dust and earth over all they wear"""
	finish(k)
	return k.done(held, way)


def again(state):
	"""How one of them is made in another state (`states.STATES`): all over again, on the same joints"""
	def made(m):
		if m.name not in people: return None
		was, moth.STATE['of'] = moth.STATE['of'], state
		try: other_ = said_twice(people[m.name])
		finally: moth.STATE['of'] = was
		# (its cards are painted later, when the world is itself again)
		for card in other_.cards: card['paint'] = painted_as(card['paint'], state)
		for name, joint in m.rig.joints.items():
			if name in other_.rig.joints: continue
			other_.rig.joints[name] = joint
			other_.rig.ends[name] = m.rig.end(name)
		# (a second look is never seen so near as the first)
		other_.size = min(other_.size, 1024)
		return other_
	return made


def painted_as(paint, state):
	def draw(c):
		was, moth.STATE['of'] = moth.STATE['of'], state
		try: paint(c)
		finally: moth.STATE['of'] = was
	return draw


# (a face that covers a face: how wide it is and how far it stands out, by the height, in heads)
MASK = (-.22, -.10, .04, .20, .38, .52, .64, .76, .90, 1.00), (.034, .080, .130, .186, .236, .262, .266, .244, .180, .100), (.400, .440, .462, .474, .480, .474, .456, .420, .345, .250)


def mask(k, paint, turn=1.18, up=0.0, by=(0, 0), size=1.0):
	"""A mask of old lacquer, as large as a face: a brow, two holes, no mouth. `up`: how far it is pushed up over the brow (in degrees), `by` moved back and up, in heads"""
	c_, s_ = math.cos(math.radians(up)), math.sin(math.radians(up))
	high, wide, out = (np.array(q) for q in MASK)
	def fn(u, v):
		a, y = (np.asarray(u, 'f8') * 2 - 1) * turn, mix(high[-1], high[0], np.asarray(v, 'f8'))
		read = lambda w: np.interp(y, *smoothed(high, w))
		w, f = read(wide), read(out)
		# (a ridge for a nose, the sockets, the edge of the brow)
		x = w * np.sin(a) / math.sin(turn)
		ridge = .034 * np.exp(-(x / .034) ** 2) * span(y, .28, .40) * span(y, .70, .56)
		socket = -.034 * np.exp(-(((np.abs(x) - .134) / .080) ** 2 + ((y - .515) / .078) ** 2))
		brow = .016 * np.exp(-((y - .622 - .10 * np.abs(x)) / .022) ** 2) * span(np.abs(x), .0, .05)
		ahead = f - .62 * w * (1 - np.cos(a)) / (1 - math.cos(turn)) + ridge + socket + brow
		ahead, y = (ahead * c_ - (y - .5) * s_) * size, (ahead * s_ + (y - .5) * c_) * size + .5
		return np.stack([k.hd.at.x + x * k.hd.h * size, k.hd.at.y - (ahead - by[0]) * k.hd.h, k.hd.at.z + (y + by[1]) * k.hd.h], -1)
	k.m.surf(fn, 26, 26, paint, 'head', both=True, rim=.010, fine=3.0, wide=k.hd.h * .62, tall=k.hd.h * 1.22, off=(0, k.hd.at.y, None), inside=lambda c: cloth(c, '#2b2329', weave=0))
	return fn


def smoothed(at, what):
	q = curve(np.stack([at, what], -1), 8)
	return q[:, 0], q[:, 1]


def lacquer(k):
	"""What is painted on it: ivory gone yellow, the bands of a wing across the brow, the holes, and what looks out of them"""
	def paint(c):
		x, y = metres(c)
		cloth(c, '#a99d8c', weave=0, shade=.45, light=.5)
		c.lay('#8c7660', span(noise(x, y, .045, 3, 4), .50, .80) * .45)
		c.lay('#d0c5b2', span(noise(x, y, .06, 5, 3), .50, .24) * .45)
		# (in heads, on its own middle line: it does not lie where a face does)
		c.y = MASK[0][-1] + (MASK[0][0] - MASK[0][-1]) * c.v
		c.x = np.interp(c.y, *smoothed(np.array(MASK[0]), np.array(MASK[1]))) * np.sin((c.u * 2 - 1) * 1.18) / math.sin(1.18)
		s = np.abs(c.x)
		# (the wings of a moth lie across the brow: their veins, worn nearly off)
		turn, far_ = np.arctan2(c.y - .56, s + .01), np.hypot(s, c.y - .53)
		brow = span(c.y, .585, .625) * span(far_, .50, .40)
		c.lay('#6b5a72', brow * span(noise(turn * 8, far_ * 9, 1.0, 5, 3), .38, .66) * .70)
		c.lay('#4b3d50', brow * np.exp(-((np.mod(turn * 4.2, 1) - .5) / .07) ** 2) * .55)
		for r in (.19, .30): c.lay('#4b3d50', brow * np.exp(-((far_ - r) / .008) ** 2) * .70)
		c.lay('#c9bda6', brow * np.exp(-((far_ - .216) / .007) ** 2) * .60)
		# (the holes)
		eye = [(.052, .492), (.078, .456), (.128, .440), (.186, .468), (.216, .530), (.190, .578), (.134, .588), (.078, .556)]
		d = within(s, c.y, curve(eye, 6, True))
		c.lay('#5a4a52', np.exp(-(np.maximum(d, 0) / .026) ** 2) * .70)
		c.lay('#e0d6c4', np.exp(-((d - .012) / .005) ** 2) * (c.y < .52) * .50)
		c.lay('#0f0b10', c.cover(d))
		c.high = c.high - .006 * c.cover(d)
		look = np.exp(-(((s - .130) / .019) ** 2 + ((c.y - .520) / .019) ** 2))
		lights(c, look * c.cover(d + .004), look * c.cover(d) * .8, 1.0)
		# (lines down from each of them. There is no mouth)
		signed, c.x = c.x, s
		for a, low, much in ((.108, .20, .75), (.136, .06, .85), (.164, .26, .55)): c.line([(a, .450), (a + .002, .36), (a - .012, low)], .0135, '#5b4a66', .003, much, (.05, .8))
		c.x = signed
		# (cracked once, on one side only, and drawn together with gold-brown thread)
		crack = curve([(.040, .80), (.072, .70), (.128, .64), (.150, .585)], 6)
		wide_ = .010 if not burnt() else .016
		c.line(crack, wide_, '#2a2024', 0, .95, (.1, .3), 0)
		if burnt():
			c.line([(-.21, .47), (-.17, .36), (-.19, .25), (-.12, .12), (-.10, -.04)], .010, '#2a2024', 0, .95, (.2, .0))
			c.lay(SOOT, span(noise(c.x, c.y, .16, 8, 4), .46, .66) * span(c.x, .06, -.12) * .75)
		c.flat()
	return paint


@person
def duskregent():
	"""
	Malcor. He was seven when they ran, and he is the last who saw it. An old man wrapped in the wings of the moth that carried him, black shell at his throat
	and to his elbows. The mask he wears before strangers is pushed up on his brow, so whoever looks down on him meets that first; under it is his face.
	Pieces of the mirror he looked back through still turn about him
	"""
	k = Kin('duskregent', 1.04, .90, waist=.92, shoulder=.225, ankle=.12, shin=.55, thigh=.53, upper=.35, fore=.33, hand=.170, head=.262, neck=1.08, bulk=.5, size=HERO)
	k.lift = .55
	m, r = k.m, k.rig
	hp, ch, nk, yy = k.hp, k.ch, k.nk, k.yn
	h = k.strings('robe', hp + .05, .10, sides='fb')
	end = now('laststand')

	# ---- silk, one over another, the oldest inside
	def coat(c):
		husk(c, rings=9)
		c.front((0, 0, 0), both=True)
		c.lay('#0e0b11', np.exp(-(c.x / .009) ** 2) * .85)
		c.flat()
	k.trunk(coat, 1.6)
	k.belt(lambda c: (wound(c, '#9b918f'), c.lay((.5, .45, .52), np.exp(-((np.mod(c.v * 5 + .3 * np.sin(c.u * 9), 1) - .5) / .12) ** 2) * .7, 'times')), high=.120, by=.022)
	k.robe(P, hp + .05, .03, (.300, .320), silked('#443a3f', 6, foot=.09, upto='#221b1e', aged=.4), folds=7, fold_=.034, down=11, fine=1.3, hem=False, till=.52, rip=.10 if burnt() else .0)
	def outer(c):
		silked(IVORY, 5, foot=.13, upto='#807379', watered=.8)(c)
	# (open before, so the dark one is seen; behind it is as long as he is)
	overcoat(k, outer, .12, .20, .024, (0, .93), .035, silked('#3a3035', 4, foot=.13, aged=.4), rip=.34 if burnt() else .05)
	k.arm(husked(8), .90)
	k.over(lambda u: nk + .050, lambda u: nk - .060 - .05 * np.exp(-(u / .2) ** 2), lambda u, v: .012 + .010 * np.sin(v * math.pi), husked(5), 11, 6, 1.6, .010, bones=('chest', 'neck'), both=True)
	for x, z in ((0, -.090), (-.030, -.062), (.030, -.062)): amber(k, (x, yy - k.round_(nk - .10)[1] - .030, nk + z), .019 if x == 0 else .012)
	k.sleeve(silked(IVORY, 5, foot=.05, upto='#7b6f76'), .25, .088, 1.05, .12, inside=silked('#352b30', 4, foot=.05, aged=.3))
	k.fist(lambda c: (husk(c), knuckles(c)), 1.02)
	k.foot(silked('#574c5c', 0), 1.0, point=.7)

	# ---- the wings: two that close about him to the ground, two that stand behind his head
	k.wing('mantle', [(.10, yy + .10, nk + .02), (.30, yy + .12, nk - .04), (.46, yy + .16, nk - .48), (.50, yy + .22, nk - 1.05), (.44, yy + .28, nk - 1.42)], (.45, .90, -.10), (.08, .16, .24, .28, .26, .16, .03),
		(.08, .18, .30, .36, .36, .24, .03), wing(team=True, spots=((.05, .50, .105), (-.10, .77, .050)), rubbed=.45, bands=(.30, .86)), silked('#8a7f88', 4, watered=0, loose=True), bulge=.07, fine=1.7, down=12, across=9, stiff=.11, team=True)
	k.wing('crest', [(.06, yy + .13, nk - .02), (.20, yy + .20, nk + .24), (.36, yy + .26, nk + .52), (.46, yy + .28, nk + .82)], (1, .25, -.45), (.03, .10, .15, .14, .08, .01), (.05, .17, .26, .27, .18, .02),
		wing('#9a8f8c', '#c6bcb0', '#5a4a52', spots=((.02, .56, .080),), stare=.0, rubbed=.6), wing('#9a8f8c', '#c6bcb0', '#5a4a52', spots=((.02, .56, .080),), rubbed=.6), bulge=.03, fine=1.7, down=9, stiff=.42)
	k.cape(P, .06, (.18, .34), (.19, .52), paint=silked('#968b90', 4, foot=.12, upto='#6a5e72', loose=True), inside=silked(DUSK, 3, foot=.12), team=False, folds=4, trimmed=False, whole=True, rip=.30 if burnt() else .04)
	ruff(k, z=nk + .012, by=.036, long=.15, wide=.055, many=11, rows=5, step=.034, low=.045, rise=.40)

	# ---- the mask, the hood, and what stands on it
	hd, locks = hero(k, .262)
	locks.strands(7)
	for i, s in enumerate((1, -1)): locks.along('thread%d' % i, [(s * .27, -.14, .34), (s * .29, -.18, .02), (s * .30, -.20, -.34), (s * .29, -.21, -.80)], 'head')
	# (what hair he has left: a few threads of it at each temple, let hang)
	for side in (1, -1):
		for i, (a, x, low) in enumerate(((.235, .24, -.55), (.265, .27, -.95), (.290, .30, -.70))):
			locks.lock([(side * a, .70 - .05 * i, .010), (side * (a + .012), .46, .030), free(side * x, -.17 + .05 * i, .10), free(side * (x + .03), -.24 + .05 * i, low * .5), free(side * (x + .01), -.26 + .05 * i, low)], .022, flat=.40, tip=.05, lines=8, curl=.012)
	hood = silked('#8d8288', 3, watered=.7)
	k.cap(hood, [(0, .80), (.12, .78), (.20, .58), (.28, .20), (.42, -.14), (1, -.30)], .135, 1.14, fine=1.8, back=.12, vs=np.linspace(0, 1, 13), both=True, inside=silked(NIGHT, 0, watered=0))
	if not end: mask(k, lacquer(k), up=58, by=(.12, .46), size=.90)
	antennae(k, long=1.05, out=.56, wide=.26, high=.98, back=.22, root=(.27, -.10), broken=True, dark=True)
	fan = []
	for i, (a, l) in enumerate(((0, 1.00), (.30, .86), (-.30, .92), (.62, .70), (-.62, .66), (.94, .50), (-.94, .56))):
		if burnt() and i in (2, 5): l *= .4
		root = V(*k.H(math.sin(a) * .34, .02, .62 + math.cos(a) * .50))
		way = V(math.sin(a) * .9, .22, math.cos(a))
		needles(k, [(root, way, l * .262 * 1.25)], 'head', .0085)
		fan.append(root + unit(way) * l * .262 * .80)
	for i, (a, b) in enumerate(((3, 1), (1, 0), (0, 2), (2, 4))):
		low = [V(*k.H(math.sin(q) * .36, .03, .64 + math.cos(q) * .52)) for q in ((.62, .30, 0, -.30, -.62)[i], (.62, .30, 0, -.30, -.62)[i + 1])]
		webbing(k, (fan[a], fan[b], low[0], low[1]), 'head', (.0, .75), 9, 6, .0022, seed=i + 2, sag=-.01, share='web%d' % i)

	# ---- the mirror's pieces, hanging in the air about his shoulders
	def glass(c):
		metal(c, '#6d6a7c', dark='#2b2733', much=.45)
		c.lay('#d8d4e4', span(np.sin((c.x + c.y * .8) * 34 + 2 * noise(c.x, c.y, .08, 3, 2)), .60, .97) * .55)
		d = -within(c.x, c.y, c.outline)
		c.lay('#4b3c3c', span(d, .010, .005))
		c.lay('#b8a88e', np.exp(-((d - .003) / .002) ** 2) * .7)
		lights(c, bump(c.u, c.v, .55, .42, .16, .20) * .55, 0, .55)
	for i, (x, y, z, o) in enumerate(((.62, -.10, nk + .16, [(0, -.17), (.05, -.03), (.03, .13), (-.03, .17), (-.06, -.02)]), (.74, .16, nk - .30, [(0, -.15), (.06, .0), (.0, .16), (-.05, .04)]),
		(.54, .30, nk + .56, [(-.04, -.12), (.05, -.10), (.06, .08), (-.02, .16), (-.05, .02)]))):
		q = (.9, .8, .7)[i]
		for s, w in (('l', 1), ('r', -1)):
			j = trinkets.swing(k, 'glass%d.%s' % (i, s), (w * x, y, z + .20), .30, parent='chest', stiff=.10, weight=.5)
			m.poly([(a * q * w, b * q) for a, b in o], .016, glass, j if isinstance(j, str) else tuple(j)[:1], at=(w * x, y, z), axes=((.86, .5 * w, 0), (0, 0, 1)), ridge=.008, fine=1.8, share='glass%d' % i)
	if burnt(): bindings(k, 'arm', (.55, .92), bandage(.4), 1.04, 5, .012, 'l', share='bandage')
	return done(k, [('looking_sceptre', 'handslot.r')], clips.caster(r))


# ------------------------------------------------------------------ the faces of the many
def shining(c, hd, size=1.0, strong=1.0, tilt=.10, tall=.047):
	"""Their eyes: dark all through, and far in them the light of whoever holds a lamp, thrown back"""
	hd.on(c)
	c.mask = 1.0
	x, y = np.abs(c.x) - .142, c.y - hd.plain[5]
	y = y - tilt * x
	hole = 1 - span(np.hypot(x / .072, y / tall), .84 * size, 1.0 * size)
	front = span(-c.out[..., 1], .05, .4)
	c.lay('#17111a', hole * front)
	look = np.exp(-(np.hypot(x + .004, y) / (.0185 * size)) ** 2)
	lights(c, look * front, np.exp(-(np.hypot(x, y) / .045) ** 2) * front * .22, strong)
	c.crisp = np.maximum(c.crisp, hole * front)


def face(**more):
	"""Pale, thin, the blood blue in it; the brows gone or nearly"""
	return {**dict(skin='#b8a8b2', red='#8f6478', dark='#54415e', brow='#8a7c88', iris='#cbb8f0', lip='#7a5468', lash='#1c1520', eye=1.24, light='#f2eaf2', frown=.15, thick=.45, shadow=.8, shade='#4a3a58', hollow=1.3, black=True), **more}


def marked(c, hd, lines, colour='#54406a', much=.8):
	"""What each has drawn on their skin with ash and gall, on both sides: strokes of (points, how wide), in heads"""
	hd.on(c)
	c.mask = span(-c.out[..., 1], .0, .3)
	for points, wide in lines: c.line(points, wide, colour, .002, much, (.2, .5))
	c.mask = 1.0


@person
def gloomstitch():
	"""
	Who is not seen until it is behind them. It goes on bent knees, its shins and its forearms too long, a small head low between the cases of its wings, and
	feelers wider than its shoulders. Black shell where it bends, matted cocoon where it does not. Its mouth is wound shut: that was the vow
	"""
	k = Kin('gloomstitch', .80, .88, waist=.60, chest=.94, hips=.84, bulk=.10, shoulder=.208, ankle=.11, shin=.525, thigh=.42, upper=.295, fore=.355, hand=.170, foot=.24, head=.216, neck=.0, stoop=.17, crane=.13)
	m, r = k.m, k.rig
	hp, ch, nk, yy = k.hp, k.ch, k.nk, k.yn
	h = k.strings('coat', hp + .05, .50, sides='fb')
	k.lift = .8
	def shell(c):
		husk(c, rings=11, deep=.007)
		c.front((0, 0, 0), both=True)
		c.lay('#0e0b11', np.exp(-(c.x / .010) ** 2) * .85)
		c.flat()
	k.trunk(shell, 1.6)
	# (a sheet of cocoon about the ribs, torn off below)
	k.over(lambda u: nk - .045, lambda u: ch + .02 - .10 * np.cos(u * math.pi) + .030 * ragged(u * 3, 1), lambda u, v: .016 + .012 * np.sin(v * math.pi), matted('#a0968e'), 11, 6, 1.6, .010)
	k.belt(lambda c: (wound(c, '#8f8688'), c.lay((.5, .45, .52), np.exp(-((np.mod(c.v * 3 + .3 * np.sin(c.u * 9), 1) - .5) / .12) ** 2) * .7, 'times')), high=.070, by=.018)
	k.flap(P, 0, .62, .44, h['f'], silked('#9d938c', 3, foot=.16, upto='#70647a'), team=False, hem=False, point=.12, narrow=.6, rip=.30 if burnt() else .10)
	k.flap(P, math.pi, .9, .42, h['b'], silked('#9d938c', 3, foot=.16, upto='#70647a'), team=False, hem=False, narrow=.7, name='back', rip=.30 if burnt() else .10)

	# (its limbs: matted above, black shell below, one arm in web)
	k.arm(matted('#a39991'), .84, (0, .50))
	k.arm(husked(9), .74, (.44, 1))
	k.fist(lambda c: (husk(c), knuckles(c)), .98)
	k.leg(matted('#8b8180'), .80, (0, .56), .03)
	k.leg(husked(10), .72, (.50, 1))
	k.greave(netted(INK, 4), (.60, .90), .74, by=.004, top=.004, foot=.002)
	k.foot(lambda c: husk(c, rings=5), .94, long=1.12, point=.9)
	k.shoulder(husked(7), .72, low=lambda s: 1.20 - .5 * np.abs(s) ** 1.3)
	# (thorns at the elbow and the knee: they were always there)
	a, b = V(*r['lowerarm.l']), V(*r['lowerleg.l'])
	needles(k, [(tuple(a + V(.0, .02, .0)), V(.35, .8, .35), .13)], 'lowerarm.l', .010, mirror=True)
	needles(k, [(tuple(b + V(.0, -.03, .02)), V(.12, -.8, .75), .11)], 'lowerleg.l', .010, mirror=True)

	# ---- the head
	hd = k.head(lambda c, hd: (draw(c, hd, **face(skin='#b3a5b0', look='long', frown=.7, hollow=1.7)), shining(c, hd, 1.15)), .218, jaw=.74, cheek=1.6, bones=1.08, wide=.92, gap=1.16, nosew=.66, nose=.7, chin=1.2)
	def cover(u, v):
		a_ = (np.asarray(u, 'f8') - .5) * 2 * .40
		v = np.asarray(v, 'f8')
		y = .372 - .37 * v - .03 * np.cos(a_ * 6) * v
		x, f, _ = hd.shape(np.abs(a_), np.maximum(y, .03))
		return np.stack([hd.at.x + np.sign(a_) * x * hd.h * (1.05 + .05 * v), hd.at.y - (f * 1.03 + .020 * np.cos(a_ * 3) + .02 * v) * hd.h, hd.at.z + y * hd.h], -1)
	def sewn_(c):
		# (wound shut: there is no mouth to be read, only cloth, drawn a little inward where one was)
		wound(c, '#a59a93')
		c.lay('#5a4d58', bump(c.u, c.v, .5, .42, .16, .10) * .45)
	m.surf(cover, 14, 5, smoked(sewn_, .10), ('head', 'neck'), both=True, fine=2.2, off=(0, hd.at.y, None))
	k.cap(smoked(silked('#cdc2b4', 2, watered=.3, aged=.4)), [(0, .78), (.10, .82), (.19, .68), (.26, .34), (.36, .02), (.55, -.14), (1, -.20)], .11, 1.05, both=True, inside=silked('#2b2430', 0, watered=0, aged=0), back=.18, fine=1.7)
	antennae(k, long=1.34, out=.96, wide=.46, high=.88, back=.62, droop=.22, broken=True, dark=True)
	k.over(lambda u: nk + .050, lambda u: nk - .070 - .06 * np.exp(-(u / .16) ** 2), lambda u, v: .020 + .022 * np.sin(v * math.pi), owners(0, more=lambda c: [fold(c, [(0, q), (.5, q + .08), (1, q)], .012, .8, TEAM) for q in (.2, .42, .66, .86)], loose=False), 10, 4, 1.2, .010, team=True, bones=('chest', 'neck'), both=True)
	amber(k, (.030, yy - k.round_(nk - .08)[1] - .046, nk - .085), .020)

	# ---- the cases of its wings: they stand up beside the head and close down its back, an eye on each
	k.wing('cape.case', [(.105, yy + .085, nk + .20), (.235, yy + .17, nk - .06), (.265, yy + .25, nk - .44), (.20, yy + .30, nk - .90)], (1, .30, .0), (.03, .14, .195, .20, .13, .008), (.04, .16, .22, .22, .13, .008),
		wing(team=True, spots=((.05, .50, .072),), rubbed=.30, bands=(.26, .80)), silked('#4a4051', 2, watered=0, loose=True), bulge=.06, fine=1.7, team=True, stiff=.16)
	k.tail('scarf.l', 'chest', [(.05, yy + .15, nk + .02), (.09, yy + .32, nk + .0), (.12, yy + .52, nk - .12), (.13, yy + .66, nk - .42)], .060, silked('#a59b93', 2, foot=.14), front=(0, .4, 1), curl=.018, rip=.20)
	charms(k, 'thread', .85, [('bead', '#a8702c'), ('tooth', '#b8ab94'), ('tooth', '#b8ab94')], .28)
	charms(k, 'thread2', -.95, [('bead', '#7b6f80'), ('bead', '#a8702c'), ('tooth', '#b8ab94')], .30)
	k.pouch(1.35, .042, '#3a3038', '#a39a90')
	return done(k, [('stitch_fang', 'handslot.r'), ('stitch_fang', 'handslot.l')], clips.twinned(r, hip=(0, 0, -.14), spn=(9, 4, 0), cst=(10, 4, 0), hed=(-25, 10, 0)))


@person
def palewing():
	"""
	Sylie. Born in the wood, never told what for: the whitest thing in it. Four wings of a moon moth, a cage of bone needles drawn close about her ribs, bare
	arms bound where the bowstring and the blade have cut them. Eyes too large for her face, and dark where others' are white
	"""
	k = Kin('palewing', .98, .98, True, waist=.88, bulk=.2, ankle=.11, shin=.45, thigh=.45, shoulder=.212, upper=.295, fore=.27, hand=.146, foot=.20, head=.258, size=HERO)
	k.lift = .45
	m, r = k.m, k.rig
	hp, ch, nk, yy = k.hp, k.ch, k.nk, k.yn
	h = k.strings('gown', hp + .05, .14, sides='fb')
	WHITE, PEARL = '#b9b1ab', '#c8c0ba'

	def shift(c):
		silk(c, '#8f8592', 0)
		c.front((0, 0, 0), both=True)
		skinned = span(c.y, nk - .105, nk - .095)
		here = c.colour.copy()
		flesh(c, '#c0b2ba')
		c.colour = mix(here, c.colour, skinned[..., None]).astype('f4')
		c.lay('#54485c', np.exp(-((c.y - nk + .10) / .006) ** 2) * .8)
		c.flat()
	k.trunk(shift, 1.4)
	# (her armour: needles bent round her like ribs, each bound to the next)
	def cage(c):
		husk(c, '#2d2531')
		c.front((0, 0, 0), both=True)
		x = np.abs(c.x)
		for i in range(5):
			z = nk - .130 - i * .056
			line = [(.006, z - .040), (.045, z - .012), (.100, z + .008), (.190, z - .012)]
			signed, c.x = c.x, x
			c.line([(a, b - .008) for a, b in line], .017, '#120e15', -.002, .75, (.02, .1))
			c.line(line, .0105, NEEDLE, .007, 1, (.02, .15))
			c.line([(a, b + .003) for a, b in line], .0040, '#ebe2d2', .001, .75, (.1, .3))
			c.x = signed
		c.line([(0, nk - .10), (0, hp + .06)], .017, '#8d8076', .008, .95, (.1, .1))
		for z in np.linspace(nk - .14, hp + .10, 9): c.line([(-.014, z - .007), (.014, z + .007)], .0058, WEB, .004, .9, (.1, .1))
		c.flat()
	k.over(lambda u: nk - .100 + .045 * np.clip(u * 2, 0, 1) - .026 * np.exp(-((u - .20) / .10) ** 2), lambda u: hp + .085 - .05 * np.exp(-(u / .2) ** 2) + .010 * ragged(u * 3, 2), lambda u, v: .012 + .008 * np.sin(v * math.pi), cage, 12, 10, 2.4, .012)
	k.belt(lambda c: (wound(c, '#a39a98'), c.lay((.5, .45, .52), np.exp(-((np.mod(c.v * 3 + .3 * np.sin(c.u * 9), 1) - .5) / .12) ** 2) * .7, 'times')), high=.060, by=.020)
	k.robe(P, hp + .05, .03, (.290, .310), silked('#4b4152', 5, foot=.10, upto='#271f21', aged=.4), folds=6, fold_=.030, down=11, fine=1.3, hem=False, till=.62, rip=.22 if burnt() else .0)
	overcoat(k, silked(WHITE, 5, foot=.15, upto='#8f8596', watered=.9, aged=.6), .16, .26, .040, (0, .97), .045, silked('#5a4f61', 4, foot=.15), rip=.38 if burnt() else .06)
	k.tail('tabard', 'hips', [(0, yy - .240, hp + .05), (0, yy - .300, hp - .20), (0, yy - .365, hp - .58), (0, yy - .410, .16)], .155, owners(2, foot=.12), team=True, front=(0, -1, 0), curl=.02, stiff=.10, tip=.9, rip=.34 if burnt() else .06)

	# ---- arms bare to the elbow, and bound from there
	k.arm(lambda c: flesh(c, '#c0b2ba'), .92, fine=1.1)
	bindings(k, 'arm', (.72, .97), bandage(.0, '#b3aaa6'), .93, 3, .007, share='bound')
	k.over(lambda u: nk + .062, lambda u: nk + .020, .010, silked('#2d2631', 0, watered=0, aged=0), 9, 2, 1.4, .006, bones=('neck', 'chest'), both=True)
	amber(k, (0, yy - k.round_(nk + .0)[1] - .040, nk - .010), .019)
	if burnt(): bindings(k, 'arm', (.12, .40), bandage(.55, '#a59b97'), .96, 5, .010, 'l', share='bandage')
	k.fist(lambda c: (flesh(c, '#c0b2ba'), c.lay('#2c2331', (.35 + .65 * span(c.v + .3 * (noise(*metres(c), .03, 5, 3) - .5), .25, .60)) * .88), knuckles(c)), .98)
	k.leg(lambda c: wound(c, '#a0969a'), .94, fine=.9)
	k.foot(lambda c: wound(c, '#9b918f'), .98, point=.7)
	# (down on her shoulders where the wings begin, and the needles she keeps there)
	ruff(k, z=nk + .000, by=.018, long=.115, wide=.042, many=9, rows=3, step=.034, rise=.45, paint=down('#b5adab', '#dad3cf', '#7a6d80'), bones=('chest', 'shoulder.l', 'neck'), share='white down')
	a, b = V(*r['upperarm.l']), V(*r['lowerarm.l'])
	for i, (turn, l) in enumerate(((-.50, .20), (-.12, .27), (.26, .30), (.64, .23))):
		if burnt() and i == 1: l *= .45
		way = unit(V(.55 - .25 * turn, .35 + .5 * turn, .85))
		needles(k, [(tuple(a + V(.004 + .018 * i, .012 + .014 * i, .040)), way, l)], ('shoulder.l', 'upperarm.l'), .0070, mirror=True)

	# ---- the head
	hd, locks = hero(k, .256)
	short = .55 if now('scarred') else 1.0
	was = locks.paint
	def singed(c):
		was(c)
		if now('scarred'):
			c.lay(SINGED, span(c.v, .62, .92) * .75)
			c.lay(SOOT, span(c.v, .84, 1.0) * .85)
	locks.paint = singed
	locks.roots(.036)
	def burnt_ends(c, tip):
		if now('scarred'):
			c.lay(SINGED, span(tip, .50, .85) * .75)
			c.lay(SOOT, span(tip, .80, 1.0) * .85)
	locks.strands(15, glow=burnt_ends)
	for i, s in enumerate((1, -1)): locks.along('tress%d' % i, [(s * .32, -.06, .46), (s * .33, -.10, .10), (s * .33, -.10, -.35), (s * .34, -.06, -1.0 * short)], 'head')
	for side in (1, -1):
		for i, (a_, low) in enumerate(((.165, .02), (.210, -.45), (.260, -.95), (.320, -1.30))):
			low = low * short
			locks.lock([(side * .012, .975 - .02 * i, .02), (side * a_, .885 - .030 * i, .055), (side * (a_ + .070), .62, .050), (side * (a_ + .085), .34, .045), free(side * (.300 + .015 * i), -.10 + .09 * i, min(low + .45, .10)), free(side * (.33 + .02 * i), -.12 + .10 * i, low)],
				.056, flat=.42, tip=.05, lines=8, curl=.014)
	locks.back((-.12, -.07, -.02, .03, .08, .13), .080, to=(.84, .55), by=.04)
	locks.fall((.46, .58, .72, .88, -.46, -.58, -.72, -.88), .80, -.60 * short, .105, out=.05)
	# (as long as her back, on three chains side by side)
	for i, x in enumerate((0, .22, -.22)):
		locks.along('mane%d' % i, [(x, .40, .40), (x * 1.4, .56, -.20), (x * 1.7, .64, -.80 * short), (x * 1.6, .64, -1.6 * short), (x * 1.2, .60, -2.4 * short)], 'head', stiff=.12, thick=.04)
	for i, (x, wide, low) in enumerate(((0, .150, -2.65), (.105, .125, -2.35), (-.105, .125, -2.45), (.200, .100, -1.95), (-.200, .100, -2.05), (.055, .110, -2.80))):
		if now('scarred'): low = low * (.42 + .07 * (i % 3))
		q = low / -2.6
		locks.lock([free(x * .8, .33, .86), free(x, .50 + .02 * (i % 2), .62), free(x, .56 + .02 * (i % 2), .30), free(x * 1.25, .60 + .03 * (i % 2), -.30 * q), free(x * 1.5, .66, -1.0 * q), free(x * 1.35, .66 + .02 * (i % 2), -1.75 * q), free(x * .9, .58, low)],
			wide, flat=.40, tip=.05, lines=11, sides=6, curl=.018)
	antennae(k, long=1.05, out=.52, wide=.27, high=.93, back=.20, root=(.10, -.26), broken=True, dark=True)
	for x, l in ((.17, .62), (-.24, .70)): needles(k, [(V(*k.H(x, .30, .80)), V(x * 2.4, .55, .42), l * .258)], 'head', .0068)

	# ---- her wings
	pale = dict(tone='#aca4a3', light='#d3ccc7', dark='#6f6274', rubbed=.25, iris=AMBER)
	k.wing('cape.fore', [(.05, yy + .15, nk - .10), (.30, yy + .27, nk + .16), (.60, yy + .36, nk + .38), (.92, yy + .42, nk + .50)], (.30, .05, -1), (.03, .08, .12, .13, .11, .02), (.06, .27, .42, .46, .36, .06),
		wing(spots=((.05, .56, .062),), stare=.0, bands=(.22, .86), **pale), None, stiff=.34, bulge=-.05, fine=1.9, down=11, across=8)
	k.wing('cape.hind', [(.05, yy + .16, nk - .18), (.20, yy + .27, nk - .45), (.34, yy + .36, nk - .82), (.42, yy + .42, nk - 1.22)], (1, .10, .25), (.05, .17, .22, .13, .05, .02), (.05, .18, .26, .19, .06, .02),
		wing(team=True, spots=((.0, .42, .060),), rubbed=.30, bands=(.20, .70)), silked('#968c9a', 2, watered=0, loose=True), team=True, stiff=.18, bulge=.04, fine=1.4, down=12)
	charms(k, 'moons', .85, [('bead', '#8f8590'), ('tooth', '#b8ab94'), ('leaf', '#a89f9a'), ('tooth', '#b8ab94')], .42, hp + .06, .06)
	charms(k, 'moons2', -.85, [('leaf', '#a89f9a'), ('bead', '#8f8590'), ('tooth', '#b8ab94')], .36, hp + .06, .06)
	return done(k, [('wing_blade', 'handslot.r')], clips.two_handed(r, rh=(.20, .40, -.60), rw=(.66, .68, -.32)))


def dyed_hand(c, much=.88):
	"""A hand that has been in the vats: black to over the wrist, with gall"""
	flesh(c)
	x, y = metres(c)
	c.lay('#2c2331', (.35 + .65 * span(c.v + .3 * (noise(x, y, .03, 5, 3) - .5), .25, .60)) * much)
	knuckles(c)


def laid(k, paint, wide, v, by=.014, narrow=.8, team=False, fine=1.3):
	"""A length of cloth that lies on the robe, down its front"""
	robe, bones, y0 = k.robed
	def fn(u, q):
		q = np.asarray(q, 'f8')
		s = (np.asarray(u, 'f8') * 2 - 1) * wide * (narrow + (1 - narrow) * q)
		p = robe(s, v[0] + (v[1] - v[0]) * q)
		n = p - V(0, y0, 0)
		n[..., 2] = 0
		return p + unit(n) * (by + .012 * q)[..., None]
	k.m.surf(fn, 6, 10, paint, bones, both=True, team=team, fine=fine, off=(0, y0, None), share='laid')


def smoked(paint, more=0.0):
	"""What was white, after the fire: one side of it black with smoke, its edge gone brown (`more`: how much farther it reaches)"""
	def draw(c):
		paint(c)
		if not burnt(): return
		one = c.u + .5 * noise(c.u, c.v, .30, 31, 3) - (.58 if now('scarred') else .80) + more
		c.lay('#6b4f42', np.exp(-(one / .09) ** 2) * .55)
		c.lay('#2b2427', span(one, .0, .26) * .74)
	return draw


def strung(c):
	"""A belt: thread wound on, and knotted"""
	wound(c, '#9b918f')
	c.lay((.5, .45, .52), np.exp(-((np.mod(c.v * 3 + .3 * np.sin(c.u * 9), 1) - .5) / .12) ** 2) * .7, 'times')


@person
def silkspinner():
	"""
	Who works. Bent under a cocoon as long as its back, half unwound: that is what all the rest wear. A dyed kerchief, arms black with gall to the elbow,
	an apron stiff with it
	"""
	k = Kin('silkspinner', .90, .94, True, waist=.84, bulk=.35, shoulder=.198, stoop=.13, crane=.09, fore=.275, hand=.150)
	m, r = k.m, k.rig
	hp, ch, nk, yy = k.hp, k.ch, k.nk, k.yn
	k.lift = .7
	k.trunk(silked('#a0968f', 3, watered=.4), 1.4)
	k.over(lambda u: nk - .03, lambda u: ch + .02 + .02 * ragged(u * 3, 1), .012, matted('#8f867f'), 11, 5, 1.4, .010)
	k.belt(strung, high=.08, by=.022)
	k.robe(P, hp + .05, .46, (.225, .210), silked(IVORY, 4, foot=.09, upto='#807379'), folds=5, fold_=.024, name='wrap', down=6, across=11, hem=False, rip=.20 if burnt() else .0)
	# (the apron: it was silk once; now it stands by itself)
	def apron(c):
		netted('#2b2430', 2)(c)
		x, y = metres(c)
		c.lay('#1a141d', span(noise(x, y, .06, 5, 3), .48, .70) * .70)
		c.lay('#5b4a5e', np.exp(-((noise(x, y, .09, 8, 3) - .52) / .012) ** 2) * .5)
		thinned(c, .05, '#6b5d70')
	f, bones, y0 = k.robed
	m.surf(lambda u, q: (lambda p, n: p + n * .016)(*(lambda p: (p, unit((p - V(0, y0, 0)) * V(1, 1, 0) + 1e-9)))(f(np.where(np.asarray(u, 'f8') >= .5, 1, -1) * np.abs(np.asarray(u, 'f8') * 2 - 1) * .34, np.asarray(q, 'f8') * .86))),
		8, 6, apron, bones, both=True, fine=1.3, off=(0, y0, None), share='apron')
	for name, pts, wide, way in (('sash.f', [(.10, -.13, hp + .06), (.125, -.17, hp - .12), (.135, -.185, hp - .30), (.14, -.18, hp - .46)], .060, (0, -1, 0)),
		('sash.b', [(-.03, .155, hp + .07), (-.04, .20, hp - .10), (-.05, .22, hp - .30), (-.06, .22, hp - .50)], .10, (0, 1, 0))):
		k.tail(name, 'hips', pts, wide, silked('#8f8590', 2, foot=.10), front=way)
	for x, y in ((.165, -.05), (.175, .045)): m.surf(tube([(x, y, hp + .02), (x + .012, y, hp - .035), (x + .02, y, hp - .10)], [(0, .028, .028), (.10, .032, .032), (.16, .020, .020), (.5, .027, .027), (.84, .020, .020), (.90, .032, .032), (1, .028, .028)], front=(1, 0, 0)), 9,
		[0, .1, .16, .33, .5, .67, .84, .9, 1], lambda c: (needle(c), c.lay('#7b6f80' if x < .17 else AMBER, span(c.v, .15, .18) * span(c.v, .85, .82)), c.lay('#3d323f', span(np.sin(c.v * 130), .2, .9) * span(c.v, .17, .2) * span(c.v, .83, .8) * .7)), 'hips', fine=1.2, share='spool%d' % (x > .17))

	k.arm(lambda c: (flesh(c), c.lay('#2c2331', span(c.v + .16 * (noise(*metres(c), .04, 5, 3) - .5), .50, .66) * .90)), .86)
	k.arm(matted('#a39991'), 1.02, (0, .42), lines=6)
	k.fist(lambda c: (husk(c, '#2c2331'), knuckles(c)), .98)
	k.leg(lambda c: wound(c, '#6d6270'), .84, fine=.9)
	k.foot(lambda c: wound(c, '#4a4050'), .92, point=.6)

	hd = k.head(lambda c, hd: (draw(c, hd, **face(skin='#b9a9b0', mouth=.4, frown=.1, look='round', eye=1.30, thick=.4, hollow=1.0, age=.45, bags=.6)), shining(c, hd, 1.08, .8)), .254, cheek=.9, wide=1.02, jaw=.98, chin=.8, gap=1.12, nose=.80, nosew=.85, mouthw=.86)
	k.cap(hair(), [(0, .80), (.12, .74), (.20, .50), (.32, .32), (.5, .1), (1, .0)], .055, fine=1.3)
	k.cap(owners(3, .8, foot=0, more=lambda c: [fold(c, [(0, c.tall * q), (.5, c.tall * (q + .10)), (1, c.tall * q)], .010, .7, TEAM) for q in (.3, .6)]), [(0, .72), (.18, .66), (.3, .48), (.6, .26), (1, .20)], .105, 1.02, both=True, inside=silked(NIGHT, 0, watered=0), team=True) if 'team' in Kin.cap.__code__.co_varnames else None
	antennae(k, long=.62, out=.50, wide=.17, high=.94, back=.30, broken=True, dark=True)
	for name, pts in (('kerchief.l', [(.06, .40, .40), (.14, .62, .28), (.20, .86, .02), (.24, 1.02, -.36)]), ('kerchief.r', [(-.04, .40, .40), (-.08, .64, .22), (-.10, .84, -.14), (-.10, .96, -.60)])):
		k.tail(name, 'head', pts, .115, owners(2, foot=.05), team=True, heads=True, front=(0, 1, .2))
	k.lock([(0, .20, .60), (.12, .30, .10), (.26, .10, -.25), (.32, -.22, -.62), (.30, -.30, -1.0)], .13, hair(), tuple(r.chain('braid.l', 'head', [k.H(.10, .28, .15), k.H(.26, .08, -.25), k.H(.32, -.22, -.62), k.H(.30, -.30, -1.1)], stiff=.2, thick=.02)) + ('head',), mirror=False, share='braid', flat=.8, lines=9, fine=1.2)

	# ---- the cocoon: whole above, unwound below, where the brown shell looks out of it
	o = V(0, yy + k.round_(nk - .06)[2] + .175, nk + .34)
	lean = unit(V(.10, .20, -1))
	shape = [(0, .012), (.03, .075), (.10, .150), (.24, .205), (.40, .212), (.54, .185), (.66, .150)]
	trinkets.turned(k, o, shape, matted('#b1a79e'), 'chest', 14, 1.4, share='cocoon', axis=tuple(lean))
	trinkets.turned(k, o + lean * .50, [(0, .150), (.10, .152), (.24, .118), (.34, .060), (.39, .010)], husked(7, tone='#4a3834'), 'chest', 12, 1.2, share='pupa', axis=tuple(lean))
	for i, z in enumerate((.52, .60, .68)): m.surf(tube([o + lean * z + V(math.sin(a) * (.205 - .035 * i), math.cos(a) * (.205 - .035 * i), .018 * math.sin(a * 2 + i)) for a in np.linspace(0, math.tau, 13)], [(0, .008, .008), (1, .008, .008)]), 4, 13, cord('#b8aea6'), 'chest', fine=.8, share='turn')
	e = o + lean * .64
	k.tail('thread', 'chest', [tuple(e + V(.13, .03, .0)), tuple(e + V(.20, .08, -.16)), tuple(e + V(.22, .13, -.36)), tuple(e + V(.18, .16, -.58))], .055, silked('#bdb3ab', 1, foot=.22), front=(0, 1, 0), stiff=.04)
	k.strap(lambda c: wound(c, '#5d5265'), 1, share='cocoon strap')
	k.strap(lambda c: wound(c, '#5d5265'), -1, share='cocoon strap')
	k.pouch(-1.25, .052, '#3a3038', '#a39a90')
	charms(k, 'needles', -.75, [('bead', AMBER), ('tooth', '#b8ab94'), ('tooth', '#b8ab94')], .28)
	return done(k, [('silk_shears', 'handslot.r')], clips.worker(r))


@person
def veildancer():
	"""
	Who fights as the wind moves a curtain. One veil from the crown to the heels, dyed, and behind it four thin wings with tails like a moon moth's. Black shell
	under all that gauze, and no face to be seen but the light of the eyes
	"""
	k = Kin('veildancer', .86, .90, True, waist=.78, hips=.98, bulk=.25, shoulder=.196, shin=.44, thigh=.43, fore=.28, ankle=.10)
	m, r = k.m, k.rig
	hp, ch, nk, yy = k.hp, k.ch, k.nk, k.yn
	h = k.strings('veil', hp + .03, .22, sides='fb')
	k.lift = .7
	def body(c):
		husk(c, rings=10, deep=.004)
		c.front((0, 0, 0), both=True)
		x = np.abs(c.x)
		c.lay(INKLIGHT, np.exp(-((x - .055 - .02 * np.sin(c.y * 20)) / .010) ** 2) * .30)
		c.flat()
	k.trunk(body, 1.6)
	k.over(lambda u: ch + .200 - .05 * np.exp(-(u / .10) ** 2) - .04 * span(u, .55, .9), lambda u: ch - .010 - .035 * np.exp(-(u / .15) ** 2), .012, silked('#b0a69e', 3, watered=.8), 11, 6, 1.8, .010)
	k.belt(strung, z=hp + .03, high=.05, by=.018)
	gauze = lambda tone: silked(tone, 4, foot=.16, watered=1.0, aged=.5)
	k.flap(P, 0, .72, .16, h['f'], gauze('#b0a69e'), team=False, hem=False, point=.10, top=hp + .02, folds=3, fold_=.020, rip=.28 if burnt() else .05)
	k.flap(P, math.pi, 1.5, .18, h['b'], gauze('#a2979a'), team=False, hem=False, name='back', top=hp + .02, folds=4, fold_=.024, flare=1.6, rip=.28 if burnt() else .05)
	k.tail('hip.l', 'hips', [(.165, .02, hp + .02), (.215, .05, hp - .22), (.24, .08, hp - .50), (.25, .11, hp - .76)], .13, gauze('#8b7f93'), front=(1, 0, 0), mirror=True, curl=.022, rip=.15)
	k.arm(lambda c: (flesh(c), c.lay('#2c2331', span(c.v + .16 * (noise(*metres(c), .04, 5, 3) - .5), .50, .72) * .90)), .80, fine=1.1)
	k.fist(lambda c: (husk(c, '#2c2331'), knuckles(c)), .94)
	a, b = (V(*r[n + '.l']) for n in ('lowerarm', 'hand'))
	q = a + (b - a) * .85
	k.tail('wrist.l', 'lowerarm.l', [tuple(q + V(0, .03, -.03)), tuple(q + V(.02, .10, -.20)), tuple(q + V(.03, .17, -.40)), tuple(q + V(.03, .22, -.62))], .12, gauze('#b0a69e'), front=(1, 0, 0), mirror=True, curl=.024, stiff=.04, rip=.15)
	k.cuff(lambda c: wound(c, '#a39997'), (.78, .90), .82, by=.006, flare=0, end=0, lines=2)
	k.leg(lambda c: (flesh(c), c.lay('#2c2331', span(c.v + .16 * (noise(*metres(c), .05, 5, 3) - .5), .40, .66) * .90)), .84, fine=1.0)
	k.foot(lambda c: husk(c, '#2c2331'), .92, point=.8)
	hd = k.head(lambda c, hd: (draw(c, hd, **face(tilt=.12, look='fox', eye=1.30, arch=.01, frown=.1, shadow=.9)), shining(c, hd, 1.05)), .244, cheek=1.2, jaw=.90, bones=1.07, gap=1.08)
	k.cap(hair('#a49aa0', '#dcd5d2'), [(0, .84), (.10, .80), (.18, .56), (.27, .38), (.42, .12), (1, .05)], .055, fine=1.4)
	def over_mouth(u, v):
		a_ = (np.asarray(u, 'f8') - .5) * 2 * .32
		v = np.asarray(v, 'f8')
		y = .365 - .62 * v - .07 * np.cos(a_ * 9) * v
		x, f, _ = hd.shape(np.abs(a_), np.maximum(y, .05))
		return np.stack([hd.at.x + np.sign(a_) * x * hd.h * (1.05 + .05 * v), hd.at.y - (f * 1.03 + .020 + .05 * v) * hd.h, hd.at.z + y * hd.h], -1)
	m.surf(over_mouth, 12, 6, silked('#8f8493', 3, foot=.05), 'head', both=True, fine=1.8, off=(0, hd.at.y, None))
	antennae(k, long=.95, out=.46, wide=.16, high=.96, back=.50, broken=True, dark=True)
	# (the veil itself)
	mane = r.chain('mane', 'head', [k.H(0, .34, .80), k.H(0, .74, .70), k.H(0, 1.0, .10), k.H(0, 1.02, -.60), k.H(0, .95, -1.3)], stiff=.14, thick=.04)
	line = curve([k.H(*p) for p in ((0, -.18, 1.02), (0, .16, 1.10), (0, .50, .92), (0, .78, .45), (0, .98, -.30), (0, 1.10, -1.30), (0, 1.12, -2.60))], 8)
	step = np.linspace(0, 1, len(line))
	hh = hd.h
	def veil(u, v):
		s, v = np.asarray(u, 'f8') * 2 - 1, np.asarray(v, 'f8')
		mid = np.stack([np.interp(v, step, line[:, i]) for i in range(3)], -1)
		wide = np.interp(v, (0, .12, .35, .65, 1), (.22, .42, .56, .80, 1.05)) * hh
		drop_ = np.interp(v, (0, .12, .35, .65, 1), (.10, .34, .30, .10, .0)) * hh
		fold_ = .055 * hh * np.sin(s * 8 + v * 3) * span(v, .25, .8)
		return mid + np.stack([s * wide, -np.abs(s) ** 2 * (.22 * hh) * span(v, .7, .2) + fold_, -np.abs(s) ** 2.4 * drop_], -1)
	if burnt(): veil = torn(veil, .34, 5)
	m.surf(veil, 12, 13, owners(5, .9, foot=.12), tuple(mane) + ('head',), both=True, team=True, fine=1.3, share='veil', off=(0, hd.at.y, k.ch))
	amber(k, tuple(k.H(0, -.42, .80)), .015, 'head')

	# ---- four wings, thin as the skin on milk
	y = yy + .12
	luna = wing('#b3aba6', '#d8d1ca', '#75687a', spots=((.0, .40, .022),), rubbed=.15, bands=(.16, .62), veins=7, fringe=.006)
	for n, (dx, dz, l, w, long_) in enumerate(((.86, .56, .62, .22, .55), (.72, -.62, .62, .19, .95))):
		p = V(.03, y, ch + .16 - .07 * n)
		d = unit(V(dx, .34, dz))
		side = unit(np.cross(d, V(0, 1, 0)))
		jn = tuple(r.chain('wing%d.l' % n, 'chest', [tuple(p), tuple(p + d * l * .5), tuple(p + d * l)], stiff=.16, thick=0, weight=.5))
		r.chain('wing%d.r' % n, 'chest', [tuple(e_ * V(-1, 1, 1)) for e_ in (p, p + d * l * .5, p + d * l)], stiff=.16, thick=0, weight=.5)
		def leaf(u, v, p=p, d=d, side=side, l=l, w=w, long_=long_):
			a_, b_ = np.asarray(u, 'f8') * 2 - 1, np.asarray(v, 'f8')
			half = np.interp(b_, (0, .15, .35, .55, .70, .85, 1), (.10, .62, 1.0, .74, .26, .13, .16)) * w
			go = p + d * (np.minimum(b_ / .62, 1) * l + np.maximum(b_ - .62, 0) * long_ * .35)[..., None]
			trail_ = np.maximum(b_ - .55, 0)
			return go + side * (a_ * half)[..., None] + V(0, .05, 0) * (a_ ** 2 * b_)[..., None] + np.stack([trail_ * .10 * np.sin(b_ * 9), trail_ * .55 * long_, -trail_ * 1.05 * long_], -1)
		m.surf(leaf, 6, 12, luna, jn, mirror=True, both=True, fine=1.7, off=(0, 9, ch), share='luna%d' % n)
	lo = k.beads(['#8f8590', AMBER], .13, .011, .026)
	k.pendant(lo, lambda c: (c.lay(AMBER, 1), c.lay('#4a2a12', span(c.v, .4, 1) * .7), c.lay(AMBERLIGHT, bump(c.u, c.v, .5, .3, .2, .15))), .024)
	for i, t in enumerate((.35, -.35, .8, -.8, 1.3, -1.3)): charms(k, 'coins%d' % i, t, [('tooth', '#b8ab94'), ('bead', '#7b6f80'), ('tooth', '#b8ab94')][:3 if i > 1 else 2], .24 if i > 1 else .16, hp + .02, .03)
	return done(k, [('twin_crescent', 'handslot.r')], clips.dancer(r))


@person
def duskneedle():
	"""
	Who shoots, and then there is only a moth on a tree. Its cloak is a moth at rest, wings laid back to a wide point, two eyes on them that have never shut;
	from before one sees a hood and a hand
	"""
	k = Kin('duskneedle', .88, .92, waist=.80, bulk=.25, shoulder=.216, shin=.44, thigh=.41, fore=.295, neck=.03, stoop=.09, crane=.07)
	m, r = k.m, k.rig
	hp, ch, nk, yy = k.hp, k.ch, k.nk, k.yn
	h = k.strings('coat', hp + .05, .52, sides='fb')
	k.lift = .8
	k.trunk(lambda c: netted(INK, 5)(c), 1.6)
	k.belt(strung, high=.055, by=.016)
	k.flap(P, 0, .80, .46, h['f'], silked('#4b4152', 3, foot=.10, upto='#271f21'), team=False, hem=False, point=.10, narrow=.85, rip=.25 if burnt() else .04)
	k.arm(matted('#6d6169'), .92, (0, .56))
	k.arm(husked(9), .80, (.50, 1))
	k.cuff(lambda c: wound(c, '#aba19b'), (.58, .90), .84, by=.008, flare=.006)
	k.fist(lambda c: (husk(c), knuckles(c)), 1.0)
	k.leg(matted('#6d6169'), .88, (0, .62), .03)
	k.leg(husked(8), .80, (.56, 1))
	bindings(k, 'leg', (.60, .98), bandage(tone='#9d938e'), .82, 5, .008, share='bound')
	k.foot(lambda c: husk(c), .98, point=.8)
	hd = k.head(lambda c, hd: (draw(c, hd, **face(skin='#a99aa6', frown=1.0, look='narrow', eye=1.20, tilt=.14, hollow=1.8, age=.3)), shining(c, hd, .98, 1.0, .16)), .250, jaw=.78, cheek=1.6, bones=1.06, wide=.93, nose=1.20, nosew=.74, chin=1.2, tip=-.018)
	k.over(lambda u: nk + .043, lambda u: nk - .10 - .05 * np.exp(-(u / .18) ** 2), lambda u, v: .026 + .024 * np.sin(v * math.pi), silked('#aba199', 0, more=lambda c: [fold(c, [(0, q), (.5, q + .09), (1, q)], .012, .85, IVORY) for q in (.16, .34, .54, .76)], watered=.8), 11, 5, 1.2, .010, bones=('chest', 'neck'), both=True)
	k.cap(hair('#5d5362', '#a39aa2'), [(0, .86), (.12, .80), (.19, .56), (.27, .34), (.4, .2), (1, .1)], .055, fine=1.1)
	k.lock([(.12, -.32, .88), (.24, -.42, .66), (.30, -.36, .40), (.33, -.28, .10)], .060, hair('#8d8590', '#cfc8ca'), share='lock')
	k.cap(matted('#574c5a'), [(0, .97), (.11, .94), (.19, .74), (.26, .32), (.35, -.02), (.55, -.24), (1, -.30)], .17, 1.08, both=True, inside=silked('#231d27', 0, watered=0, aged=0), back=.20, fine=1.8)
	antennae(k, long=.80, out=.60, wide=.20, high=1.04, back=.66, droop=.20, broken=True)
	# (the moth: its body down the middle, its wings to either side, wide below)
	moth_ = wing(team=True, spots=((.10, .52, .088), (.22, .80, .036)), veins=7, rubbed=.35, bands=(.26, .74), fringe=.014)
	k.cape(P, .34, (.215, .56), (.150, .46), moth_, top=nk + .01, team=True, trimmed=False, hem=lambda s: .30 * np.abs(s) ** 1.3 + .05 * np.exp(-(s / .12) ** 2), folds=1, fold_=.010, down=12, across=8, inside=silked('#4b4152', 3), fine=1.7, rip=.22 if burnt() else .0)
	k.tail('scarf.l', 'chest', [(.06, yy + .15, nk + .01), (.12, yy + .30, nk - .12), (.17, yy + .42, nk - .34), (.20, yy + .52, nk - .60)], .080, silked('#aba199', 2, foot=.12), front=(0, 1, 0), rip=.15)
	amber(k, (.035, yy - k.round_(nk - .05)[1] - .060, nk - .050), .019)
	k.satchel(1.15, .18, .16, .10, '#3d323b', '#4f4149', '#b8ab94')
	charms(k, 'leaves', -.85, [('bead', AMBER), ('leaf', '#7c6a58'), ('leaf', '#8f8590')], .30)
	charms(k, 'quills', .62, [('tooth', '#b8ab94'), ('bead', '#7b6f80')], .22)
	k.pouch(-1.3, .046, '#3a3038', '#a39a90')
	k.beads(['#b8ab94', '#7b6f80'], .12, .011, .055)
	return done(k, [('crescent_bow', 'handslot.l'), ('needle_quiver', 'backslot')], clips.archer(r))


@person
def lampkeeper():
	"""
	Who keeps the last fire of the other world, and has never told anybody that it was carried through the door in a cocoon. Bowed under the pole it hangs on;
	a cowl, a ruff of down as wide as it is, a thread of a beard, and the lamp, the one warm light they have
	"""
	k = Kin('lampkeeper', .90, .94, waist=.90, bulk=.5, shin=.44, thigh=.42, shoulder=.218, fore=.29, hand=.165, stoop=.12, crane=.09)
	m, r = k.m, k.rig
	hp, ch, nk, yy = k.hp, k.ch, k.nk, k.yn
	k.lift = .8
	DARKSILK = '#50454c'
	k.trunk(silked('#3f353c', 3, aged=.4), 1.5)
	k.robe(P, hp + .07, .02, (.290, .285), silked(DARKSILK, 5, foot=.10, upto='#271f21', aged=.5), folds=6, fine=1.4, down=10, hem=False, rip=.20 if burnt() else .0)
	laid(k, owners(2, .85, foot=.08), .15, (.02, .92), team=True)
	k.belt(strung, high=.080, by=.020)
	k.tail('cord.f', 'hips', [(.07, -.15, hp + .05), (.085, -.20, hp - .15), (.09, -.235, hp - .40), (.09, -.26, hp - .62)], .030, cord('#a59b95'), curl=.004, fine=.8, tip=1.6)
	k.arm(husked(8), .84)
	k.sleeve(silked(DARKSILK, 5, foot=.05, upto='#271f21', aged=.5), .21, .076, .98, .10, inside=silked('#8d8290', 3, foot=.05))
	k.fist(lambda c: (husk(c), knuckles(c)), 1.02)
	k.foot(silked('#271f21', 0), .95, fine=.4)
	ruff(k, z=nk + .050, by=.030, long=.150, wide=.050, many=11, rows=4, step=.040, rise=.55, paint=down('#b0a69f', '#d3cac2', '#6d6070'))
	hd = k.head(lambda c, hd: (draw(c, hd, **face(skin='#ada09f', age=1.0, look='hooded', frown=-.2, brow='#d8d0cc', thick=1.5, eye=1.12, bags=1.0, hollow=2.0, full=(.6, .7))), shining(c, hd, .92, .9, .0)), .262, nose=1.45, hook=.020, nosew=.86, cheek=1.7, bones=1.08, wide=.93, jaw=.78, temple=1.03, chin=1.4, tip=-.034, mouthy=-.020)
	beard = r.chain('beard', 'head', [k.H(0, -.40, .08), k.H(0, -.46, -.20), k.H(0, -.46, -.62)], stiff=.28, thick=0.0)
	for x, l in ((0, -1.15), (.030, -.80), (-.034, -.98), (.062, -.52), (-.066, -.40)): k.lock([(x, -.36, .06), (x * 1.3, -.47, -.20), (x * 1.1, -.50, -.20 + l * .4), (x * .5, -.48, l)], .026, hair('#847a7e', '#cfc7c2'), tuple(beard) + ('head',), mirror=False, share='beard', flat=.6, lines=8, fine=1.4)
	k.cap(hair('#a59c9c', '#ded8d3'), [(0, .84), (.12, .78), (.19, .54), (.30, .20), (.45, -.1), (1, -.2)], .05, fine=1)
	k.cap(silked('#463c4e', 3, more=lambda c: (thinned(c, .03, '#8d8290')), aged=.5), [(0, 1.00), (.12, .96), (.20, .70), (.28, .26), (.38, -.10), (.55, -.26), (1, -.32)], .22, 1.08, both=True, inside=silked('#231d27', 0, watered=0, aged=0), back=.22, fine=1.9)
	antennae(k, long=.74, out=.62, wide=.24, high=1.12, back=.40, droop=.25, broken=True)
	k.wing('cape.wing', [(.07, yy + .165, nk - .05), (.13, yy + .23, nk - .32), (.17, yy + .29, nk - .66), (.17, yy + .33, nk - 1.0)], (1, .10, 0), (.05, .12, .155, .16, .10, .015), (.05, .15, .19, .19, .13, .015), wing(team=True, spots=((.02, .60, .055),), rubbed=.45), silked('#3f353c', 2, loose=True), bulge=.03, team=True, fine=1.4)
	# (the pole, bowed, and what hangs from it: a cocoon with a fire in it)
	o = V(0, yy + k.round_(ch)[2] + .05, ch)
	top = V(.44, hd.at.y - .20, hd.at.z + hd.h * 1.85)
	m.surf(tube([o + V(0, .02, -.20), o + V(0, .10, .34), V(.10, o[1] + .12, top[2] - .10), V(.26, o[1] - .02, top[2] + .06), top], [(0, .022, .022), (.6, .020, .020), (1, .010, .010)], front=(1, 0, 0)), 6, 14, needle, 'chest', fine=1.0, share='pole')
	j = tuple(r.chain('lantern', 'chest', [tuple(top), tuple(top - V(0, 0, .20)), tuple(top - V(0, 0, .42))], stiff=.09, thick=0, weight=2.0))
	trinkets.turned(k, top, [(-.02, .008), (.08, .010), (.11, .040), (.17, .095), (.25, .135), (.34, .140), (.43, .105), (.50, .050), (.55, .008)], ember(), j, 14, 1.6, share='lantern')
	if k.m.cards: k.m.cards[-1]['plain'] = True
	cage = lambda z: float(np.interp(-z, (.06, .11, .17, .25, .34, .43, .50, .56), (.012, .046, .102, .143, .148, .112, .058, .012)))
	for i in range(4): m.surf(tube([top + V(math.sin(a) * cage(z), math.cos(a) * cage(z), z) for a, z in ((i * math.tau / 4 + t * .9, -.06 - .50 * t) for t in np.linspace(0, 1, 9))], [(0, .004, .004), (.5, .007, .007), (1, .003, .003)]), 4, 9, needle, j, fine=.8, share='rib')
	k.gourd(1.2, .054, '#5a4a44', '#b8ab94', glow=AMBERLIGHT)
	k.gourd(-1.2, .046, '#4a3e48', '#b8ab94', glow=AMBER)
	charms(k, 'moons', -.62, [('tooth', '#b8ab94'), ('bead', AMBER), ('tooth', '#b8ab94')], .34, hp + .06)
	k.scrolls(1.7, '#a59b90', '#5a4a44')
	return done(k, [('lamp_staff', 'handslot.r')], clips.caster(r))


@person
def hushweaver():
	"""
	Who sings them to sleep, and winds what comes out of them off a spindle. The hoop on her back is bone, the web in it is her own and never finished: wide
	as she is tall, and hung with drops of resin. Under it a dark gown, and a face with the eyes let down
	"""
	k = Kin('hushweaver', .90, .94, True, bulk=.35, waist=.82, hips=1.0, shin=.45, thigh=.43, fore=.28, shoulder=.202, neck=.055)
	m, r = k.m, k.rig
	hp, ch, nk, yy = k.hp, k.ch, k.nk, k.yn
	k.lift = .8
	GOWN = '#493e47'
	k.trunk(silked(GOWN, 3, aged=.4, watered=.8), 1.4)
	k.robe(P, hp + .07, .05, (.290, .280), silked(GOWN, 5, foot=.12, upto='#271f21', aged=.4, watered=.9), folds=6, fold_=.03, fine=1.3, hem=False, rip=.22 if burnt() else .0)
	h = k.strings('petals', hp + .07, hp - .36, (.315, .300), 'fblr')
	# (three aprons of cocoon silk, one over the other, each shorter: they are what she has not spun yet)
	for i, (turn, sweep, low) in enumerate(((0, .80, hp - .40), (-.64, .95, hp - .34), (.64, .95, hp - .46), (math.pi / math.pi, .95, hp - .40))):
		k.flap(P, turn * math.pi, sweep, low, h['fblr'[(0, 2, 3, 1)[i]]] if 'l' in h else h['f'], matted('#a39a92', foot=.10) if i != 1 else silked('#8f8494', 3, foot=.12), team=False, hem=False, name='apron%d' % i, point=.06, folds=3, fold_=.018, rip=.25 if burnt() else .08, off=.004 * i)
	k.belt(strung, high=.08, by=.030)
	k.arm(silked(GOWN, 0, aged=.4), .88, (0, .62))
	k.arm(husked(7), .78, (.55, 1))
	k.cuff(silked('#a59b95', 3, foot=.06), (.36, .74), .92, by=.012, flare=.05, end=.03)
	k.fist(lambda c: (husk(c), knuckles(c)), .98)
	k.foot(silked('#271f21', 0), .95, fine=.4)
	k.over(lambda u: nk + .050, lambda u: nk - .100 - .05 * np.cos(u * math.pi) ** 2, lambda u, v: .016 + .030 * v, silked('#a59b95', 0, foot=.05, more=lambda c: [fold(c, [(0, q), (.5, q + .08), (1, q)], .012, .7, IVORY) for q in (.2, .45, .7)]), 12, 5, 1.3, .010, bones=('chest', 'neck', 'shoulder.l'), both=True)
	hd = k.head(lambda c, hd: (draw(c, hd, **face(look='hooded', eye=1.20, frown=-.4, hollow=1.2)), shining(c, hd, .86, .65, .02), marked(c, hd, [([(.142, .43), (.146, .33), (.136, .22)], .008), ([(0, .13), (0, .05)], .009)])), .250, jaw=.88, chin=.9, nose=.85, cheek=1.25, gap=1.06)
	k.cap(hair('#4d4352', '#9a909c'), [(0, .84), (.14, .78), (.21, .50), (.30, .22), (.5, .0), (1, -.10)], .07, 1.03, fine=1.3)
	k.braid('plait', [(.30, .04, .36), (.40, .06, .0), (.42, -.06, -.7), (.36, -.14, -1.35)], .080, '#4d4352', '#9a909c', '#b8ab94', mirror=True)
	antennae(k, long=.55, out=.40, wide=.18, high=.96, back=.10, broken=True, dark=True)

	# ---- the hoop
	C, R = V(0, yy + .235, nk + .24), .56
	back_ = unit(V(0, .97, -.10))
	ax, ay = V(1, 0, 0), unit(np.cross(back_, V(1, 0, 0))) * -1
	place = lambda a, q=1.0: C + (ax * math.sin(a) + ay * math.cos(a)) * R * q * (1 + .035 * math.sin(a * 3 + 1))
	gone = 1.05 if burnt() else .42
	m.surf(tube([place(a) for a in np.linspace(math.pi + gone * .5, 3 * math.pi - gone * .5, 30)], [(0, .003, .003), (.08, .013, .013), (.5, .019, .019), (.92, .013, .013), (1, .003, .003)], front=tuple(back_)), 6, 30, needle, 'chest', fine=1.3, share='hoop')
	def spun(c):
		c.lay(WEB, 1)
		c.x, c.y = (c.u - .5) * R * 2, (c.v - .5) * R * 2
		on = web(c, .05, -.05, R * 1.12, 19, 11, 1.0, .0034, 7)
		d = np.hypot(c.x, c.y)
		if burnt(): on = on * span(noise(c.x, c.y, .22, 5, 3), .60, .52)
		c.cut(span(on, .15, .45) * (d < R * 1.0))
	def sheet_(u, v):
		x, y_ = (np.asarray(u, 'f8') - .5) * 2 * R, (.5 - np.asarray(v, 'f8')) * 2 * R
		dent = .045 * (1 - np.clip(np.hypot(x, y_) / R, 0, 1) ** 2)
		return C + ax * x[..., None] + ay * y_[..., None] + back_ * dent[..., None]
	m.surf(sheet_, 6, 6, spun, 'chest', both=True, rim=.001, fine=2.4, share='web', off=tuple(C - back_))
	for a, q in ((.55, .78), (1.35, .92), (-.80, .62), (-1.75, .86), (2.35, .70), (.05, .95), (-.35, .84)): amber(k, tuple(place(a, q) - back_ * .012), .013 + .006 * (q > .8))
	for s in (-1, 1): m.surf(tube([V(s * .05, yy + .13, nk - .16), V(s * .09, yy + .20, nk - .20), place(math.pi - s * .62)], [(0, .014, .014), (1, .009, .009)], front=(0, 0, 1)), 5, 4, needle, 'chest', fine=.9, share='stay')

	k.gourd(1.25, .054, '#4a3e48', '#b8ab94', glow=AMBER)
	k.satchel(-1.10, .20, .18, .11, '#3d323b', '#4f4149', '#b8ab94', band=False, name='herbs')
	charms(k, 'poppyheads', .80, [('bead', AMBER), ('leaf', '#8f8590'), ('bead', '#7b6f80'), ('leaf', '#8f8590')], .36, hp + .05, .16)
	k.cape(P, .16, (.19, .40), (.135, .34), wing(team=True, spots=((.0, .62, .085),), rubbed=.35), team=True, trimmed=False, many=5, inside=silked('#3f353c', 3), fine=1.4, rip=.25 if burnt() else .0)
	return done(k, [('dream_spindle', 'handslot.r')], clips.caster(r))


@person
def silkreaver():
	"""
	Vesh. She made what they wear until the other half of her grew. White to the hips and black from there, eight legs like drawn blades, six eyes over the two;
	at her neck a web on needles, wider than her shoulders. What she has caught she carries with her, wound up, on her back
	"""
	import many
	k = Kin('silkreaver', .96, .96, True, waist=.76, bulk=.3, ankle=.14, shin=.42, thigh=.42, shoulder=.215, upper=.31, fore=.29, hand=.150, neck=1.05, size=HERO)
	k.lift = .55
	m, r = k.m, k.rig
	hp, ch, nk, yy = k.hp, k.ch, k.nk, k.yn
	PALE = '#beb1ba'
	extra(r, 'barrel', 'hips', (0, .16, hp - .06), (0, .36, hp + .02))
	extra(r, 'rump', 'barrel', (0, .36, hp + .02), (0, 1.20, hp + .22))
	legs = (('one', (.10, -.12, hp - .10), (.52, -.46, hp + .16), (.70, -.98, .10), (.74, -1.10, .0)), ('two', (.15, -.03, hp - .11), (.72, -.16, hp + .20), (1.10, -.40, .10), (1.20, -.45, .0)),
		('three', (.15, .08, hp - .11), (.72, .30, hp + .22), (1.10, .56, .10), (1.20, .61, .0)), ('four', (.11, .17, hp - .10), (.54, .66, hp + .24), (.74, 1.16, .10), (.80, 1.27, .0)))
	for n, hip, knee, foot, toe in legs: many.limb(r, n, 'hips', hip, knee, foot, toe, (.35, 0, 1))
	SPIDER = '#251d2a'
	def torso(c):
		flesh(c, PALE)
		c.front((0, 0, 0), both=True)
		skin_ = c.colour.copy()
		husk(c, SPIDER, rings=0)
		# (where the one grows out of the other: the black climbs in points)
		c.front((0, 0, 0), both=True)
		edge = c.y - hp - .10 - .055 * np.abs(np.mod(np.abs(c.x) / .045, 1) - .5) * 2 - .02 * noise(c.x, c.y, .03, 4, 2)
		c.colour = mix(c.colour, skin_, span(edge, -.004, .004)[..., None]).astype('f4')
		c.lay('#54405e', np.exp(-((edge - .012) / .012) ** 2) * .55)
		for i in range(4): c.line([(.03, ch - .10 + i * .030), (.075, ch - .075 + i * .030), (.12, ch - .090 + i * .030)], .006, '#85748c', -.002, .5, (.2, .5))
		c.flat()
	k.trunk(torso, 1.6)
	k.over(lambda u: ch + .17 - .07 * np.exp(-(u / .12) ** 2) - .03 * span(u, .55, .9), lambda u: ch - .03 - .10 * np.exp(-(u / .16) ** 2), .013, netted('#2f2634', 6), 12, 7, 2.0, .010)

	# ---- the spider
	m.surf(tube([(0, -.20, hp - .06), (0, .0, hp - .07), (0, .24, hp - .04)], [(0, .02, .02), (.18, .13, .10), (.5, .21, .15), (.85, .17, .12), (1, .05, .04)], front=(0, 0, 1)), 14, 8, husked(0, tone=SPIDER), ('hips', 'barrel'), fine=1.4)
	back = tube([(0, .30, hp + .0), (0, .48, hp + .12), (0, .80, hp + .22), (0, 1.12, hp + .14), (0, 1.32, hp - .06)], [(0, .05, .05), (.14, .20, .17), (.40, .40, .34), (.62, .42, .37), (.84, .25, .24), (1, .03, .03)], front=(0, 0, 1))
	def belly(c):
		down('#3a2f3c', '#6a5b6c', '#1b151e')(c)
		c.flat()
		x = np.abs(c.u - .5)
		c.lay('#8d7f92', np.exp(-((np.mod(c.v * 7 + x * 1.4, 1) - .5) / .08) ** 2) * span(x, .10, .24) * .40)
		c.lay('#0e0b11', np.exp(-((np.mod(c.v * 7 + x * 1.4, 1) - .72) / .10) ** 2) * .55)
		# (four spots of old gold, in pairs)
		for a, b, q in ((.115, .74, .030), (.075, .86, .020)):
			d = np.hypot((x - a) * c.wide, (c.v - b) * c.tall)
			c.lay('#0e0b11', c.cover(d - q * 1.5))
			c.lay(AMBER, c.cover(d - q))
			c.lay(AMBERLIGHT, np.exp(-(d / (q * .45)) ** 2) * .7)
	m.surf(back, 20, 13, belly, ('barrel', 'rump'), fine=1.6, rim=0)
	# (a cloth laid over it, hers and her owner's)
	saddle = part_of(back, (.26, .74), (.10, .60))
	middle = V(0, .80, hp + .10)
	def cloth_over(u, v):
		s, v = np.asarray(u, 'f8') * 2 - 1, np.asarray(v, 'f8')
		p = saddle(np.asarray(u, 'f8'), v * (1 - .22 * np.abs(s) ** 2 - .06 * np.abs(np.sin(s * 9))))
		return p + unit(p - middle) * (.022 + .016 * np.sin(s * 11) * v)[..., None]
	if burnt(): cloth_over = torn(cloth_over, .34, 6)
	m.surf(cloth_over, 12, 8, owners(0, foot=.10, more=lambda c: eyespot(c, 0, c.tall * .52, .085, team=True)), ('barrel', 'rump'), both=True, team=True, fine=1.4, off=tuple(middle), share='saddle')
	# (what she has caught)
	for i, (x, y, z, lean, l, rr) in enumerate(((.27, .62, .36, .35, .46, .080), (-.24, .92, .42, -.30, .52, .090), (.12, 1.10, .33, .15, .36, .066))):
		a, b = V(x, y - l * .5, hp + z - .04), V(x + lean * .3, y + l * .5, hp + z - .10)
		m.surf(tube([a, (a + b) / 2 + V(0, 0, .05), b], [(0, .004, .004), (.10, rr * .55, rr * .55), (.32, rr, rr), (.55, rr * .80, rr * .80), (.80, rr * .92, rr * .92), (.94, rr * .5, rr * .5), (1, .004, .004)], front=(0, 0, 1)), 10, 9, bandage(tone='#a89d98'), 'rump', fine=1.3, share='caught%d' % (i % 2))
	for x, y, z in ((.06, 1.29, .03), (.0, 1.32, .06)): m.surf(tube([(x, y - .04, hp + z - .04), (x * 1.3, y + .10, hp + z - .10)], [(0, .05, .05), (1, .008, .008)], front=(0, 0, 1)), 6, 3, husked(3, tone=SPIDER), 'rump', mirror=True, share='spin')
	def shin(c):
		husk(c, SPIDER, rings=0)
		x, y = metres(c)
		for q in (.115, .385, .62): c.lay('#0e0b11', np.exp(-((c.v - q) / .010) ** 4) * .95)
		c.lay('#85748c', span(np.mod(c.v * 12 + .3 * noise(x, y, .05, 3, 2), 1), .72, .86) * span(c.v, .42, .5) * span(c.v, .98, .8) * .50)
		c.lay('#b8ab94', span(c.v, .86, .99) * .85)
		c.lay('#8a7f90', np.exp(-((c.u - .5) / .05) ** 2) * span(noise(x, y * .3, .05, 7, 2), .4, .65) * .5)
	for i, (n, hip, knee, foot, toe) in enumerate(legs):
		H_, K_, F_, T_ = (V(*q) for q in (hip, knee, foot, toe))
		bones = tuple(n + q + '.l' for q in 'udf')
		mid = (K_ + F_) / 2 + V(*((F_ - H_) * (1, 1, 0) * .10))
		m.surf(tube([tuple(H_), tuple((H_ + K_) / 2 + V(0, 0, .03)), tuple(K_), tuple(mid), tuple(F_), tuple(T_)], [(0, .052, .052), (.10, .068, .062), (.28, .050, .046), (.385, .030, .030), (.42, .046, .046), (.50, .046, .040), (.72, .030, .026), (.92, .017, .015), (1, .002, .002)], front=(0, 0, 1)), 8, 15, shin, bones, mirror=True, fine=1.2, share='leg ' + 'ab'[i % 2])
		d = unit(K_ - H_)
		needles(k, [(tuple(K_ + V(0, 0, .02)), d + V(0, 0, .35), .22)], n + 'd.l', .012, mirror=True)
	if burnt(): bindings(k, 'arm', (.14, .46), bandage(.6), .94, 5, .010, 'l', share='bandage')

	k.belt(strung, z=hp + .10, high=.060, by=.020)
	h = k.strings('sash', hp + .08, .12, sides='f')
	k.flap(P, 0, .66, .20, h['f'], owners(3, .9, foot=.10), team=True, hem=False, point=.10, top=hp + .08, rip=.28 if burnt() else .06)
	k.arm(lambda c: (flesh(c, PALE), c.lay('#251d2a', span(c.v + .22 * (noise(*metres(c), .035, 5, 3) - .5), .50, .66) * .94)), .84, fine=1.2)
	k.fist(lambda c: (husk(c, SPIDER), knuckles(c)), 1.0)
	k.shoulder(husked(6, tone=SPIDER), .78, low=lambda s: 1.22 - .42 * np.abs(s) ** 1.2, up=1.10, fine=1.9)
	for y, z, l in ((-.03, .03, .28), (.025, .01, .36), (.075, -.03, .32)): needles(k, [(tuple(V(*r['upperarm.l']) + V(.02, y, z + .05)), V(.30, .30, 1), l)], 'shoulder.l', .010, mirror=True)

	# ---- her head, and the web behind it
	hd, locks = hero(k, .248)
	locks.roots(.026)
	locks.strands(18)
	locks.back((-.26, -.22, -.18, -.14, -.10, -.06, -.02, .02, .06, .10, .14, .18, .22, .26), .056, to=(.94, .80), by=.030)
	locks.fall((.40, .52, .66, .82, 1.0, -.40, -.52, -.66, -.82), .60, .06, .085, by=.03, out=.0)
	egg(k, (0, .24, 1.00), (.23, .24, .20), hair('#2c2430', '#7d7282'), 'head', us=12, vs=7, share='bun', mirror=False)
	fan = []
	for i, (a, l) in enumerate(((-1.62, .30), (-1.12, .38), (-.62, .42), (-.18, .36), (.30, .42), (.74, .34), (1.18, .40), (1.66, .28))):
		if burnt() and i in (2, 6): l *= .5
		root = V(*k.H(math.sin(a) * .10, .24, 1.0 + math.cos(a) * .08))
		way = unit(V(math.sin(a), .18, math.cos(a)))
		needles(k, [(root, way, l)], 'head', .0085)
		fan.append((root + way * l * .16, root + way * l * .66))
	for i in range(7): webbing(k, (fan[i][1], fan[i + 1][1], fan[i][0], fan[i + 1][0]), 'head', (.0, 1.02), 9, 7, .0024, seed=i + 3, sag=-.02, share='web%d' % (i % 3))
	for x, s in ((.36, 'l'), (-.36, 'r')): trinkets.charms(k, 'ear.' + s, k.H(x, .06, .50), [('bead', AMBER), ('tooth', '#b8ab94'), ('bead', AMBER)], .15, parent='head', joints=2, weight=.7)
	ruff(k, z=nk + .000, by=.020, long=.10, wide=.036, many=9, rows=2, step=.032, rise=.35, paint=down('#3b303f', '#85788a', '#1d1721'), share='black down')

	L = r.leg
	s = lambda p, q=1, o=0.0: math.sin(math.tau * (p * q + o))
	ph = {'one.l': 0, 'two.l': .5, 'three.l': .08, 'four.l': .58, 'one.r': .5, 'two.r': 0, 'three.r': .58, 'four.r': .08}
	run = (.46, ph, 1.05, .52, .22, .12, lambda p: {'hip': (0, 0, .022 * s(p, 2, .1) / L), 'hipr': (2 * s(p, 2), 2 * s(p), 2 * s(p, 1, .2)), 'rump': (-5 + 4 * s(p, 2, .15), 0, 3 * s(p))})
	walk = (.95, ph, .60, .62, .13, .12, lambda p: {'hip': (0, 0, .010 * s(p, 2, .1) / L), 'rump': (2 * s(p, 2, .15), 3 * s(p), 0)})
	def rears(c):
		def f(t, p):
			q = smooth(t / (c.hit * .8)) * (1 - smooth((t - c.hit) / .12))
			return {} if q <= 0 else {'hipr': add(p['hipr'], (-14 * q, 0, 0)), 'hip': add(p['hip'], (0, -.08 * q, .16 * q)), 'one.l': (.10 * q, .06 * q, .62 * q), 'one.r': (.10 * q, .06 * q, .62 * q), 'one.lr': (-50 * q, 0, 0),
				'one.rr': (-50 * q, 0, 0), 'rump': (16 * q, 0, 0)}
		return f
	curl = {n + '.' + s: (-x, y, z) for n, x, y, z in (('one', .34, -.60, .52), ('two', .62, -.20, .48), ('three', .64, .22, .50), ('four', .44, .62, .46)) for s in 'lr'}
	return done(k, [('spindle_hook', 'handslot.r'), ('spindle_hook', 'handslot.l')], many.stands(clips.twinned(r), run, walk, many.sinks(hp - .36, 82, curl, then=curl), raised={'Melee_Dualwield_Attack_Chop': rears}))


ASHES, ASHLIGHT, BAND = '#8f8482', '#cdc2b6', '#4b3f4e'


def chitin(c, tone=ASHLIGHT, on=None):
	"""The shell of a beast of theirs: the grey of a dead leaf, freckled, darker where it was wet"""
	pupa(c, tone, on, shine=.7)
	x, y = metres(c)
	k = full(c, on)
	c.lay('#857681', span(noise(x, y, .10, c.seed, 3), .46, .82) * .60 * k)
	c.lay('#5a4740', span(noise(x, y, .014, c.seed + 5, 2), .72, .84) * .55 * span(noise(x, y, .12, c.seed + 9, 2), .45, .65) * k)


def banded(many, tone=ASHLIGHT, dark=BAND):
	def paint(c):
		chitin(c, tone)
		x, y = metres(c)
		way = c.v + .018 * (noise(x, y, .04, c.seed + 2, 2) - .5)
		for i, q in enumerate(np.linspace(.08, .95, many)):
			c.lay(dark, np.exp(-((way - q) / (.012 + .010 * (i % 3 == 1))) ** 2) * .85)
			c.high = c.high - .0016 * np.exp(-((way - q) / .010) ** 2)
	return paint


def deadleaf(tone='#a3958f', dark='#5f5058', team=False):
	"""What grows on it to look like a leaf that fell last year: veined, spotted with rot, its edge eaten"""
	def paint(c):
		if team: owners(0, foot=.0)(c)
		else: silk(c, tone, 0, watered=.2)
		c.flat()
		s, q = c.x, c.y
		veins = np.exp(-(s / .004) ** 2)
		for i in range(6):
			at = c.tall * (.08 + i * .15)
			veins = np.maximum(veins, np.exp(-((q - at - np.abs(s) * .9) / .0026) ** 2) * .8)
		c.lay(dark, veins * .75)
		c.high = c.high + .0016 * veins
		c.lay('#3f3138', span(noise(s, q, .05, c.seed + 4, 3), .62, .74) * .60)
		c.lay(dark, span(c.v, .70, 1.0) * .55)
		bites(c, .45, 'lrb', .045, c.seed)
	return paint


@person
def thornmantle():
	"""It stands among dead branches and is one until it moves. A mantis the grey of old leaves, a crest on its head like a leaf that curled, its scythes the only clean thing on it"""
	k = Kin('thornmantle', .78, .84, waist=.62, chest=.94, hips=.80, shoulder=.205, shin=.48, thigh=.46, upper=.34, fore=.33, hand=.115, foot=.24, toe=.09, hipwide=.095, head=.22, stoop=.13, crane=.13, neck=.13, belly=.0)
	m, r = k.m, k.rig
	hp, ch, nk = k.hp, k.ch, k.nk
	hd = skull(k, .235, .02)
	k.lift = .6
	def body(c):
		chitin(c)
		c.front((0, 0, 0), both=True)
		for z in np.linspace(hp + .06, ch + .05, 6): c.groove([(0, z - .03), (.06, z), (.16, z + .03)], .010, .006, dark=.8)
		c.shape([(0, nk + .02), (.055, nk - .02), (.075, ch + .14), (.03, ch + .03), (0, ch)], INK, .01, .9, 3)
		c.lay(INK, span(c.y, hp + .10, hp - .04) * .7)
		c.flat()
	k.trunk(body, 1.4)
	limb(k, [(0, k.yn + .04, nk - .10), (0, k.yn + .0, nk + .02), (0, hd.at.y + .05, hd.at.z + .06), (0, hd.at.y + .01, hd.at.z + .14)], [(0, .075, .08), (.3, .048, .050), (.8, .034, .036), (1, .03, .03)], husked(6), ('chest', 'neck', 'head'), front=(0, -1, 0), joins=(('trunk', .05),), fine=1.1, lines=7)
	def mien(c):
		chitin(c)
		c.front(tuple(hd.at), hd.h, both=True)
		c.line([(0, .30), (.06, .55), (.16, .80)], .018, BAND, .006, .8, (.2, .5))
		c.lay(INK, span(c.y, .26, .06) * .9)
		c.line([(0, .19), (.05, .20), (.11, .25)], .020, '#150f18', .004, 1)
		for x, y in ((0, .74), (.055, .80)): c.dab(x, y, .016, .018, AMBER, 1)
	limb(k, [(0, .02, 1.00), (0, -.06, .86), (0, -.15, .60), (0, -.26, .30), (0, -.30, .06)], [(0, .06, .04), (.16, .33, .16), (.38, .34, .20), (.68, .165, .15), (.92, .085, .085), (1, .01, .01)], mien, 'head', heads=True, front=(0, -1, 0), fine=2.6, sides=14, lines=10)
	# (the crest: two leaves that grew together and twisted)
	k.lock([(.0, -.02, .92), (.05, .04, 1.30), (-.04, .14, 1.66), (.07, .20, 2.02)], .17, deadleaf(), share='crest', flat=.18, sides=6, lines=9, fine=1.8, tip=.04, front=(0, -1, .2))
	def eyed(c):
		c.lay('#1a141e', 1)
		c.lay('#54455c', span(c.v, .62, .10) * .75)
		c.lay('#7d6c86', (np.abs(np.sin(c.u * 70)) * np.abs(np.sin(c.v * 46)) < .16) * .20)
		c.lay(AMBER, bump(c.u, c.v, .5, .5, .055, .12) * 1.4)
		c.lay('#ffffff', bump(c.u, c.v, .40, .30, .05, .07))
		lights(c, bump(c.u, c.v, .5, .5, .10, .20) * .6, 0, .7)
	egg(k, (.33, -.10, .80), (.155, .175, .27), eyed, axes=((.9, .2, -.3), (-.45, 1, .1), (.45, .05, .9)), us=11, vs=8, fine=2.2)
	k.lock([(.05, -.36, .14), (.12, -.44, .04), (.10, -.46, -.09), (.03, -.44, -.14)], .045, husked(0), share='mandible', flat=.8, sides=5)
	antennae(k, long=1.05, out=.30, wide=.06, high=.92, back=.30, dark=True)
	leafy = lambda s: 1.10 - .55 * np.abs(s) ** 1.6
	k.shoulder(deadleaf(), .98, low=leafy, up=1.05, wide=(.09, .20, .24, .14))
	k.lame(deadleaf('#8b7d7e'), .02, .86, low=leafy)

	# (arms: thick where they are strongest, thorned, and the scythe)
	k.arm(banded(5), .84, fine=1.1, v=(0, .56))
	b_, h_ = (V(*r[n + '.l']) for n in ('lowerarm', 'hand'))
	o, w, b, ax = hand_of(k)
	w2 = unit(h_ - b_)
	def raptor(c):
		chitin(c)
		c.flat()
		c.lay(INK, span(np.abs(c.u - .5), .20, .06) * .85)
		c.lay(BAND, span(c.v, .75, 1.0) * .8)
	m.surf(tube([tuple(b_ - w2 * .02), tuple(b_ + w2 * .12), tuple(b_ + w2 * .24), tuple(h_ + w2 * .03)], [(0, .030, .034), (.25, .048, .070), (.6, .040, .060), (1, .026, .034)], front=tuple(b)), 9, 7, raptor, ('lowerarm.l', 'hand.l'), mirror=True, fine=1.4)
	for i, q in enumerate((.06, .11, .16, .21, .26)):
		p0 = b_ + w2 * q - b * .050
		l = 1.15 if i % 2 else .75
		m.surf(lock([tuple(p0), tuple(p0 - b * .040 * l + w2 * .010), tuple(p0 - b * .078 * l + w2 * .038)], .015, 1), 5, 3, lambda c: (husk(c), c.lay(NEEDLE, span(c.v, .45, .9))), 'lowerarm.l', mirror=True, share='thorn', fine=.9)
	def scythe(c):
		c.lay('#c9bcac', 1)
		x, y = metres(c)
		c.lay('#8d7d78', span(noise(x, y * .3, .05, 6, 3), .45, .8) * .6)
		c.flat()
		d = np.abs(c.u - .5)
		c.lay(INK, span(d, .22, .05) * .85)
		c.lay('#f2eadc', span(d, .40, .5) * .9)
		c.lay(INK, span(c.v, .20, .04) * .95)
		q = np.abs(np.mod(c.v * 16, 1) - .5) * 2
		c.lay('#2a1f2a', c.cover((d - .455 - .03 * q) * -.05) * span(c.v, .1, .2) * span(c.v, .95, .8) * .8)
		c.shines(span(d, .36, .5) * .5)
	m.surf(tube([tuple(o - w * .02), tuple(o + w * .14 + b * .045), tuple(o + w * .36 + b * .035), tuple(o + w * .54 - b * .055), tuple(o + w * .64 - b * .20)], [(0, .024, .030), (.12, .020, .046), (.45, .012, .044), (.8, .007, .028), (1, .001, .002)], front=tuple(ax)), 8, 12, scythe, 'hand.l', mirror=True, fine=1.8)
	# (its other arms, folded on its belly)
	pts = [(.075, k.yn - .06, ch - .02), (.20, k.yn - .16, ch - .10), (.10, k.yn - .30, ch - .02), (.035, k.yn - .33, ch - .10)]
	c1 = r.chain('small.l', 'spine', pts, stiff=.45, thick=.0, weight=.3)
	r.chain('small.r', 'spine', [(-x, y, z) for x, y, z in pts], stiff=.45, thick=.0, weight=.3)
	m.surf(tube(pts, [(0, .022, .022), (.35, .015, .015), (.4, .019, .019), (.75, .011, .011), (1, .002, .002)], front=(0, 0, 1)), 6, 10, husked(4), tuple(c1) + ('spine',), mirror=True, fine=.9)

	# (behind: a long belly in rings, and the cases of its wings in its owner's colour)
	tp = [(0, .03, hp + .02), (0, .20, hp + .03), (0, .44, hp + .02), (0, .68, hp - .06), (0, .88, hp - .22)]
	tb = r.chain('belly', 'hips', tp[1:], stiff=.40, thick=.06, weight=.25)
	limb(k, tp, [(0, .055, .055), (.18, .082, .080), (.45, .115, .105), (.75, .085, .080), (.95, .030, .030), (1, .006, .006)], banded(9), tuple(tb) + ('hips',), front=(0, 0, 1), joins=(('trunk', .05),), sides=11, lines=14, fine=1.2)
	y = k.yn
	k.wing('cape.case', [(.045, y + .12, nk - .05), (.13, y + .24, nk - .26), (.20, y + .42, nk - .56), (.22, y + .56, nk - .90)], (1, .15, .1), (.04, .10, .13, .13, .10, .012), (.04, .10, .14, .14, .09, .012), wing(team=True, spots=((.0, .62, .046),)), silked('#3f353c', 0), team=True, bulge=.04, fine=1.5, stiff=.16)
	webbing(k, ((-.16, y + .10, nk + .02), (.16, y + .10, nk + .02), (-.10, y + .20, ch - .12), (.10, y + .20, ch - .12)), 'chest', (.0, .5), 11, 8, .0022, seed=3, sag=-.03, share='its web')
	k.belt(strung, high=.045, by=.016)
	h = k.strings('sash', hp + .05, .54, sides='f')
	k.flap(P, 0, .80, .52, h['f'], owners(3, .9, foot=.12), team=True, hem=False, point=.14, narrow=.6, rip=.25 if burnt() else .08)
	k.hip(deadleaf(), 1.30, .34, .22, leafy, share='leaf leg')
	k.hip(deadleaf('#8b7d7e'), 2.10, .30, .20, leafy, share='leaf leg two')
	amber(k, (.0, k.yn - .105, ch + .16), .017)
	k.leg(banded(9), .74, slim=.9, fine=1.0)
	k.greave(deadleaf(), (.56, .92), .78, by=.010, top=.030, foot=.004)
	talons(k, husked(4), needle, .92, .36, 1.05)
	return done(k, [], clips.scythed(r))


def quiet(c, tone=ASHES, tip='#ddd3c8', size=.055):
	"""The coat of a beast of theirs: short, dull, lying one way, clotted here and there, dust in it"""
	x, y = metres(c)
	base, light = rgb(tone), rgb(tip)
	wob = size * .5 * (noise(x, y, size * 2.2, c.seed + 81, 2) - .5)
	clot = noise(x + wob, y * .34, size * .55, c.seed + 85, 3)
	hair_ = noise(x + wob, y * .13, size * .13, c.seed + 83, 3)
	c.lay(base, 1)
	c.lay(mix(base, light, .60), span(noise(x, y, size * 4, c.seed + 7, 3), .42, .72) * .75)
	c.lay(base * np.array((.52, .47, .56), 'f4'), span(clot, .52, .72) * .62)
	c.lay(base * .42, span(hair_, .56, .74) * .50)
	c.lay(light, span(hair_, .43, .27) * .42)
	c.lay('#574a5b', span(noise(x, y, .16, c.seed, 3), .50, .82) * .50)
	c.high = c.high + size * (.060 * clot + .025 * hair_)


class Somewhere:
	pass


@person
def lullwing():
	"""It finds them by their lamps and does not leave. Wide as a barn door, a skull's face on its back that no one drew there; its dust puts armies to sleep"""
	k = Thing('lullwing', 2.3)
	m, r = k.m, k.rig
	high = 1.75
	r.put('hips', 'root', (0, 0, high), (0, -.26, high + .02))
	r.put('head', 'hips', (0, -.28, high + .04), (0, -.50, high + .02))
	r.put('hind', 'hips', (.12, .12, high + .08), (.85, .55, high + .06), True)
	k.hd = Somewhere()
	k.hd.at, k.hd.h = Vector((0, -.36, high - .13)), .30
	core = [(0, .20, high + .01), (0, .06, high + .03), (0, -.12, high + .05), (0, -.30, high + .04)]
	thick = [(0, .05, .05), (.25, .175, .165), (.6, .205, .195), (.9, .145, .14), (1, .001, .001)]
	def back(c):
		quiet(c, '#4b3f4c', '#a2958f')
		c.flat()
		# (the skull: seen from above, looking the way it flies)
		s, q = (c.u - .5) * c.wide, (c.v - .56) * c.tall
		face_ = np.hypot(s / .105, (q - .02) / .130)
		jaw = np.hypot(s / .070, (q + .110) / .070)
		bone_ = np.maximum(span(face_, 1.08, .90), span(jaw, 1.10, .85))
		rough = .5 + .5 * span(noise(c.x, c.y, .018, 5, 2), .30, .55)
		c.lay('#d8ccb8', bone_ * rough * .95)
		for e in (-1, 1): c.lay('#1c151e', span(np.hypot((s - e * .046) / .032, (q - .020) / .038), 1.15, .80))
		c.lay('#1c151e', span(np.hypot(s / .014, (q + .045) / .026), 1.2, .7))
		for e in np.linspace(-.045, .045, 6): c.lay('#2a2029', np.exp(-((s - e) / .005) ** 2) * span(np.abs(q + .118), .040, .020) * .9)
	k.tube(core, thick, back, 'hips', 16, 10, fine=1.7)
	k.tube([(0, -.26, high + .05), (0, -.40, high + .05), (0, -.52, high + .0)], [(0, .06, .06), (.35, .125, .120), (.75, .105, .10), (1, .001, .001)], lambda c: quiet(c, '#a59993', '#e6dccd', .035), 'head', 12, 6, fine=1.6)
	def dark_eye(c):
		c.lay('#120d16', 1)
		c.lay('#4a3a55', bump(c.u, c.v, .5, .75, .3, .2))
		c.lay(AMBER, bump(c.u, c.v, .5, .80, .16, .10) * .45)
		# (thousands of them, and dust on every one: nothing in it that looks back)
		row = c.v * 26
		facet = np.hypot(np.mod(row, 1) - .5, np.mod(c.u * 44 + .5 * np.mod(np.floor(row), 2), 1) - .5)
		c.lay('#060408', span(facet, .30, .52) * .75)
		c.lay('#8f7f94', bump(c.u, c.v, .40, .26, .22, .14) * span(facet, .42, .20) * .75)
		put(c, 'crisp', 1, None)
	egg(k, (.31, -.38, .64), (.150, .185, .205), dark_eye, axes=((.8, .3, 0), (-.4, .9, -.1), (0, .1, 1)), us=11, vs=8, fine=1.8)
	def feather(c):
		x = np.abs(c.u - .5) * 2
		c.lay('#b3a69c', 1)
		c.lay(BAND, np.exp(-(x / .12) ** 2) * .8)
		tooth = np.mod(c.v * 34 - x * 1.6, 1)
		c.lay('#6a5b66', span(np.abs(tooth - .5), .30, .42) * .7)
		c.cut(np.maximum(x < .12, np.abs(tooth - .5) < .32))
	k.lock([(.10, -.42, .95), (.34, -.80, 1.35), (.72, -.92, 1.52), (1.08, -.76, 1.42)], .23, feather, share='antenna', flat=.08, sides=6, lines=12, fine=2.6, tip=.2, front=(0, -1, .5))
	k.lock([(.05, -.52, .30), (.06, -.68, .18), (.03, -.74, .02), (.01, -.66, -.06)], .045, husked(0), share='tongue', flat=1, sides=5)

	tp = [(0, .12, high + .0), (0, .30, high - .03), (0, .52, high - .12), (0, .74, high - .26), (0, .92, high - .46)]
	tb = r.chain('belly', 'hips', tp[1:], stiff=.26, thick=.0, weight=.35)
	def belly(c):
		quiet(c, ASHES, '#cfc4b8', .040)
		c.flat()
		c.lay(INK, np.exp(-((np.mod(c.v * 7, 1) - .8) / .15) ** 4) * .85)
		c.lay(AMBER, np.exp(-((np.mod(c.v * 7, 1) - .54) / .06) ** 4) * span(np.abs(c.u - .5), .05, .20) * .55)
		c.lay(INK, np.exp(-((c.u - .5) / .035) ** 2) * .7)
	k.tube(tp, [(0, .10, .10), (.2, .145, .14), (.5, .150, .145), (.8, .10, .095), (.95, .05, .05), (1, .001, .001)], belly, tuple(tb) + ('hips',), 12, 13, fine=1.2)

	# (wings: four, the hind pair its owner's)
	lead_, trail_ = (.05, .14, .20, .24, .27, .26, .20), (.08, .20, .34, .46, .55, .56, .42)
	hl, ht = (.06, .16, .22, .24, .22, .16), (.10, .28, .40, .44, .38, .22)
	fore = pane((.10, -.06, high + .13), 1.42, lead_, trail_, -.10, .05, .06)
	wingbones(r, fore, .4)
	r.lumps = [('hips', (0, -.05, high + .03), .19)]
	m.surf(fore, 10, 16, wing(spots=((.05, .62, .125), (-.26, .74, .040)), veins=11, rubbed=.7, chewed=1.4, torn=.42), fore.bones, mirror=True, both=True, inside=wing('#6d606c', '#8f8386', '#3a303c', ((.05, .62, .11),), veins=11, chewed=1.4, torn=.42), fine=1.7, off=(.8, 0, 0))
	m.surf(pane((.09, .10, high + .08), .98, hl, ht, .46, .02), 9, 11, wing(team=True, spots=((.0, .62, .105),), veins=9, chewed=1.3, torn=.42), 'hind.l', mirror=True, both=True, team=True, fine=1.5, off=(.8, 0, 0))

	# (its legs, and the lamp they hold)
	for i, (y, l) in enumerate(((-.16, .9), (.0, 1.0), (.12, 1.0))):
		near_, foot_ = (.11, .07) if i == 0 else (.16, .16)
		pts = [(.10, y, high - .12), (.25, y - .05, high - .22), (near_, y - .09, high - .22 - .24 * l), (foot_, y - .02, high - .22 - .40 * l)]
		c1 = r.chain('limb%d.l' % i, 'hips', pts, stiff=.30, thick=.0, weight=.4)
		r.chain('limb%d.r' % i, 'hips', [(-x, a, z) for x, a, z in pts], stiff=.30, thick=.0, weight=.4)
		k.tube(pts, [(0, .032), (.3, .036), (.4, .020), (.7, .017), (1, .004)], husked(5), tuple(c1) + ('hips',), 6, 8, mirror=True, front=(0, -1, 0), share='limb', fine=.9)
	lb = r.chain('lamp', 'hips', [(0, -.16, high - .16), (0, -.17, high - .42), (0, -.17, high - .70), (0, -.17, high - .98)], stiff=.05, thick=.0, weight=1.4)
	zz = high - .74
	for a in (-1, 0, 1): k.tube([(a * .05, -.16, high - .14), (a * .03, -.17 + .02 * abs(a), high - .42), (0, -.17, high - .52)], [(0, .006), (1, .006)], cord('#a59b95'), tuple(lb), 4, 4, front=(0, -1, 0), fine=.6, share='thread')
	k.tube([(0, -.17, zz + .24), (0, -.17, zz), (0, -.17, zz - .22)], [(0, .008), (.12, .030), (.30, .105), (.52, .140), (.74, .112), (.92, .040), (1, .004)], ember(), (lb[-1], lb[-2]), 12, 11, front=(0, -1, 0), fine=1.7)
	for i in range(4):
		a = i * math.pi / 2 + .4
		k.tube([(math.cos(a + h) * q, -.17 + math.sin(a + h) * q, zz + z) for h, q, z in ((0, .02, .24), (.4, .120, .10), (.8, .152, -.02), (1.2, .110, -.14), (1.6, .02, -.27))], [(0, .003), (.5, .008), (1, .002)], needle, (lb[-1], lb[-2]), 5, 7, share='rib', fine=.8)
	for s, x in (('l', .12), ('r', -.12)): k.tail('ribbon.' + s, 'hips', [(x, .10, high - .10), (x * 1.5, .24, high - .26), (x * 1.6, .40, high - .44), (x * 1.6, .54, high - .62)], .085, owners(1, .7, foot=.14), team=True, hem=False, front=(0, 1, .3), stiff=.05, curl=.02, drop=.3)
	collar = part_of(out_from(tube(core, thick[:-1] + [(1, .03, .03)], (0, 0, 1)), .006), (0, 1), (.84, .90))
	m.surf(collar, 14, 2, owners(0, .6, foot=0), 'hips', team=True, rim=.010, rims='tb', off=(0, None, high + .04), fine=1.4)
	return done(k, [], winged(r, high, 'moth'))


@person
def sporelobber():
	"""It carries what it lives on: a shell older than the wood, grey shelves growing out of it and one great sac of dust, open at the top. It leans back, and what it throws goes on growing where it lands"""
	k = Thing('sporelobber', 2.1)
	m, r = k.m, k.rig
	FLESH, FLESHD = '#a59a98', '#5d4f5c'
	r.put('hips', 'root', (0, .20, .34), (0, -.2, .34))
	r.put('fronts', 'hips', (0, -.30, .30), (0, -.86, .30))
	r.put('rump', 'hips', (0, .60, .22), (0, 1.35, .10))
	r.put('shell', 'hips', (0, .18, .52), (0, .18, 1.6))
	r.put('neck', 'fronts', (0, -.72, .42), (0, -1.02, .86))
	r.put('head', 'neck', (0, -1.00, .84), (0, -1.28, .98))
	def slime(c):
		leather(c, FLESH, worn=.3)
		x, y = metres(c)
		c.lay(FLESHD, span(noise(x, y, .10, c.seed, 3), .48, .80) * .75)
		# (wrinkles that run round it, finer than any stripe, and the wet between them)
		fold_ = np.mod(y / .034 + 1.6 * noise(x, y, .07, c.seed + 4, 3), 1)
		c.lay('#40343f', np.exp(-((fold_ - .5) / .10) ** 2) * .28)
		c.lay('#cabfb6', span(noise(x, y, .22, c.seed + 6, 3), .52, .74) * .45)
		c.high = c.high - .0011 * np.exp(-((fold_ - .5) / .14) ** 2)
		c.shines(.30 * np.ones_like(c.u))
	def under(c):
		slime(c)
		a = np.abs(c.u - .5)
		c.lay('#3a2f3a', span(a, .32, .44) * .75)
		c.lay('#3a2f3a', np.exp(-((np.mod(c.v * 15, 1) - .5) / .08) ** 2) * span(a, .20, .40) * .6)
	k.tube([(0, 1.42, .05), (0, 1.05, .14), (0, .50, .26), (0, -.10, .30), (0, -.58, .32), (0, -.86, .52), (0, -1.00, .80), (0, -1.10, .98)], [(0, .02, .02), (.12, .17, .09), (.34, .36, .20), (.55, .42, .24), (.72, .36, .24), (.84, .24, .22), (.94, .19, .19), (1, .15, .15)], under, ('rump', 'hips', 'fronts', 'neck', 'head'), 16, 18, front=((0, 0, 1), (0, 0, 1), (0, 0, 1), (0, 0, 1), (0, .3, 1), (0, 1, .8), (0, 1, .4), (0, 1, .4)), fine=1.2)
	def skirt_(u, v):
		u, v = np.asarray(u, 'f8'), np.asarray(v, 'f8')
		y = 1.36 - 2.20 * u
		half = np.interp(y, (-.86, -.70, -.40, .2, .8, 1.2, 1.38), (.10, .26, .36, .42, .32, .16, .02))
		wave = .020 * np.cos(u * 60) * v
		return np.stack([half * (.86 + .30 * v) + wave, y, .17 - .165 * v + wave], -1)
	m.surf(skirt_, 26, 2, lambda c: (slime(c), c.lay('#3a2f3a', span(c.v, .4, 1) * .8), c.lay('#b3a69c', span(c.v, .86, .96))), ('rump', 'hips', 'fronts'), mirror=True, both=True, fine=1.0, off=(0, None, .3))
	# (a face: a mouth that rasps, and eyes on stalks with a bar in them like a goat's)
	def maw(c):
		slime(c)
		c.front((0, -1.14, .90), both=True)
		x = np.abs(c.x)
		lip = np.abs(c.y + .055 + x * x * 1.6)
		c.lay('#120c14', c.cover(lip - .046 * np.sqrt(np.clip(1 - (x / .15) ** 2, 0, 1))))
		teeth = np.maximum(lip - .042 * np.sqrt(np.clip(1 - (x / .145) ** 2, 0, 1)), .014 + 1.5 * np.abs(np.mod(x, .026) - .013) - lip)
		c.lay('#c9bca4', c.cover(teeth))
		c.lay('#3a2f3a', bump(x, c.y, .07, .055, .06, .03) * .8)
	k.egg((0, -1.14, .90), (.185, .175, .165), maw, 'head', mirror=False, us=14, vs=9, fine=1.9)
	for s, x in (('.l', 1), ('.r', -1)): r.chain('stalk' + s, 'head', [(x * .08, -1.12, 1.02), (x * .16, -1.18, 1.24), (x * .20, -1.24, 1.46)], stiff=.42, thick=0, weight=.4)
	sb = ('stalk.l.1', 'stalk.l.2')
	k.tube([(.07, -1.12, .98), (.16, -1.18, 1.24), (.20, -1.24, 1.44)], [(0, .055, .055), (.5, .032, .032), (1, .040, .040)], slime, sb + ('head',), 8, 5, mirror=True, front=(0, -1, 0), fine=1.0, share='stalk')
	def goat(c):
		c.lay('#7d5220', 1)
		c.front((.20, -1.25, 1.50))
		c.lay('#c48a3e', bump(c.x, c.y, -.01, -.010, .045, .030))
		c.lay('#3a2010', span(np.hypot(c.x + .01, c.y), .045, .075) * .8)
		c.lay('#0c0610', c.cover(np.hypot((c.x + .01) * .95, c.y * 3.0) - .046))
		c.lay('#ffffff', c.cover(np.hypot(c.x + .034, c.y - .020) - .010))
		lid = c.y - .012 - (c.x + .02) * .55
		c.lay('#6d5f6a', c.cover(-lid))
		c.lay('#1c151e', np.exp(-(lid / .006) ** 2))
		c.lay('#6d5f6a', c.cover(c.y + .048))
		put(c, 'crisp', 1, None)
	k.egg((.20, -1.25, 1.50), (.074, .078, .070), goat, sb[1], us=11, vs=8, fine=2.0, share='eye')
	k.tube([(.06, -1.26, .84), (.12, -1.36, .74), (.13, -1.40, .62)], [(0, .030, .030), (1, .010, .010)], slime, 'head', 6, 3, mirror=True, front=(0, -1, 0), share='feeler', fine=.8)

	# (its shell: a coil, worn to the chalk on its ridges)
	C = V(0, .26, .98)
	path = []
	for t in np.linspace(0, 1, 34):
		a, q = -math.pi * .72 + t * math.tau * 2.15, .56 * (1 - t) ** .85
		path.append((.304 * t, C[1] + math.cos(a) * q, C[2] + math.sin(a) * q))
	def shell(c):
		pupa(c, '#6a5b62', rings=0)
		s = c.u * 2 - 1
		x, y = metres(c)
		way = c.v * 74 + 2.4 * s ** 2 + .9 * noise(x, y, .10, 3, 2)
		grown = np.mod(way, 1)
		thick_ = .5 + .5 * np.sin(np.floor(way) * 2.4)
		c.lay('#463a42', np.exp(-((grown - .5) / (.08 + .16 * thick_)) ** 2) * (.16 + .30 * thick_))
		c.high = c.high + .0007 * np.cos(way * math.tau)
		c.lay('#b0a498', span(noise(x, y, .12, 9, 4), .55, .74) * .70)
		c.lay('#cfc4b6', np.exp(-(s / .16) ** 2) * span(noise(x * 1.0, y, .08, 11, 3), .40, .62) * .60)
		c.lay('#5a5a4a', span(noise(x, y, .07, 15, 3), .60, .74) * .55)
		c.lay('#2a202a', span(np.abs(s), .84, 1) * .85)
		if burnt(): c.lay('#1a141a', span(noise(x, y, .30, 21, 3), .48, .62) * .85)
	wr = [(0, .22, .26), (.06, .30, .30), (.25, .33, .28), (.5, .29, .22), (.75, .21, .15), (.92, .12, .09), (1, .02, .02)]
	for s in (1, -1):
		fronts = [tuple(unit(V(0, y - C[1], z - C[2]) + V(0, 0, 1e-6))) for x, y, z in path]
		m.surf(tube([(x * s, y, z) for x, y, z in path], [(a, w * .98, d) for a, w, d in wr], front=fronts, straight=True), 13, 32, shell, 'shell', share='coil%d' % s, fine=1.7, off=None)

	# (the sac: a trunk of felt, and at its top the skin has split and curls back)
	k.tube([(0, .10, 1.36), (0, .02, 1.58), (0, -.08, 1.78), (0, -.14, 1.90)], [(0, .24, .24), (.35, .30, .30), (.75, .36, .36), (1, .31, .31)], matted('#8b7f7c'), 'shell', 14, 7, front=(0, -1, .2), fine=1.3)
	d = unit(V(0, -.35, .94))
	a1, a2 = V(1, 0, 0), unit(np.cross(d, V(1, 0, 0)))
	O = V(0, -.15, 1.90)
	def lips(u, v):
		a, v = np.asarray(u, 'f8') * math.tau, np.asarray(v, 'f8')
		# (no two of its rags are alike)
		tongue = np.clip(.42 + .34 * np.sin(a * 2 + .6) + .30 * np.sin(a * 5 + 1.9) + .16 * np.sin(a * 9 + .4), .05, 1.15)
		out = np.interp(v, [0, .3, .65, 1], [.30, .40, .54, .60]) * (1 + .04 * np.sin(a * 2 + 1))
		up = np.interp(v, [0, .3, .65, 1], [.0, .15, .21, .10])
		q = .30 + (out - .30) * (.30 + .70 * tongue)
		return O + a1 * (np.sin(a) * q)[..., None] + a2 * (np.cos(a) * q)[..., None] + d * (up * (.45 + .55 * tongue))[..., None]
	def torn_skin(c):
		matted('#7b6d70')(c)
		c.lay('#3f333e', span(c.v, .55, 1.0) * .8)
		bites(c, .5, 'b', .06, 4)
	m.surf(lips, 42, 5, torn_skin, 'shell', both=True, off=tuple(O - d * .4), fine=1.4, inside=lambda c: (matted('#a89a86')(c), c.lay('#5a4630', span(c.v, .5, .0) * .8)))
	def dust_(c):
		x, y = metres(c)
		c.lay('#3a2a24', 1)
		heap = noise(c.x, c.y, .07, 6, 4)
		c.lay('#8a6434', span(heap, .35, .7) * .8 * span(c.v, .0, .35))
		c.lay(AMBERLIGHT, span(heap, .58, .80) * span(c.v, .25, .7) * .8)
		lights(c, span(heap, .52, .78) * span(c.v, .3, .8) * .5, 0, .6)
	def well(u, v):
		a, v = np.asarray(u, 'f8') * math.tau, np.asarray(v, 'f8')
		return O + a1 * (np.sin(a) * .31 * (1 - v))[..., None] + a2 * (np.cos(a) * .31 * (1 - v))[..., None] + d * (.01 - .13 * v + .10 * v ** 3)[..., None]
	m.surf(well, 14, 3, dust_, 'shell', both=True, off=tuple(O - d), fine=1.3)
	# (shelves of grey fungus out of its side, and smaller sacs that are not ripe)
	def shelf(c):
		leather(c, '#7d7176', worn=.2)
		c.flat()
		ring = np.mod(c.v * 5 + .25 * noise(c.x, c.y, .06, 5, 2), 1)
		c.lay('#574a57', np.exp(-((ring - .5) / .16) ** 2) * .75)
		c.lay('#bdb1a6', span(c.v, .88, .98) * .8)
	for i, (x, y, z, w, yaw) in enumerate(((.44, .74, .98, .30, .35), (.50, .50, 1.18, .24, .15), (-.46, .64, 1.12, .32, .30), (-.52, .22, 1.22, .20, .0), (.42, .92, .76, .20, .6), (.46, .06, 1.34, .18, -.15))):
		side = 1 if x > 0 else -1
		out = unit(V(side, yaw, 0))
		along_ = unit(np.cross(V(0, 0, 1), out))
		at = V(x - side * .12, y, z)
		def plate_(u, v, at=at, out=out, along_=along_, w=w):
			a, v = (np.asarray(u, 'f8') - .5) * math.pi, np.asarray(v, 'f8')
			return at + out * (np.cos(a) * w * v)[..., None] + along_ * (np.sin(a) * w * .95 * v)[..., None] + V(0, 0, 1) * (.05 * v - .07 * v ** 3)[..., None]
		m.surf(plate_, 9, 4, shelf, 'shell', both=True, rim=.022, share='shelf%d' % (i % 2), fine=1.2, off=tuple(at - V(0, 0, .5)))
	for i, (x, y, z, q) in enumerate(((.30, -.18, 1.42, .11), (-.30, -.10, 1.46, .13), (-.22, .74, 1.38, .10), (.20, .62, 1.50, .12))): k.egg((x, y, z), (q, q, q * 1.15), lambda c: (matted('#97897f')(c), c.lay('#3f333e', bump(c.u, c.v, .5, .04, .5, .07) * .9)), 'shell', mirror=False, us=9, vs=6, share='sac', fine=1.0)

	# (its harness: a girth in its owner's colour, cocoons, thread)
	girth = tube([(0, .02, .98), (0, .30, .98)], [(0, .47, .585), (1, .47, .585)], (0, 0, 1))
	m.surf(part_of(girth, (.15, .85), (.3, .75)), 20, 2, owners(0, .6, foot=0, more=lambda c: [eyespot(c, a * c.wide, c.tall * .5, .050, team=True) for a in (-.36, -.12, .12, .36)]), 'shell', team=True, both=True, off=(0, None, .98), fine=1.3)
	for i, (x, y) in enumerate(((.56, .0), (-.56, .0), (.57, .32), (-.57, .32))): trinkets.charms(k, 'pod%d' % i, (x, y, .92), [('bead', '#8f8590'), ('bead', AMBER), ('leaf', '#8b7d7e')], .34, joints=2, weight=1.2, r=.010, string='#8f8590')
	for s, x in (('l', .52), ('r', -.52)): k.tail('ribbon.' + s, 'shell', [(x, .44, 1.02), (x * 1.12, .60, .86), (x * 1.14, .74, .66), (x * 1.14, .84, .48)], .13, owners(2, .8, foot=.16), team=True, hem=False, front=(1 if x > 0 else -1, 0, 0), stiff=.07)
	return done(k, [], creeping(r))


@person
def gloomstag():
	"""It starved here with them and did not die. Every rib of it can be counted; its antlers go on growing, and what they catch between them hangs there: web, cocoons, a bird"""
	k = Thing('gloomstag', 2.6)
	m, r = k.m, k.rig
	COAT, COATL = '#857a80', '#c9beb6'
	r.put('hips', 'root', (0, .34, 1.30), (0, -.1, 1.30))
	r.put('chest', 'hips', (0, -.16, 1.32), (0, -.56, 1.40))
	r.put('neck', 'chest', (0, -.52, 1.42), (0, -.92, 1.94))
	r.put('head', 'neck', (0, -.90, 1.98), (0, -1.34, 1.80))
	r.put('jaw', 'head', (0, -.98, 1.88), (0, -1.26, 1.74))
	r.put('tail', 'hips', (0, .78, 1.36), (0, .94, 1.20))
	r.ends['head'] = Vector((0, -1.34, 1.80))
	r.limb('fore', 'chest', (.175, -.42, 1.18), (.185, -.47, .64), (.185, -.42, .14), (.185, -.52, .03), -1)
	r.limb('hind', 'hips', (.18, .52, 1.22), (.20, .74, .64), (.20, .60, .14), (.20, .50, .03), 1)
	k.hd = Somewhere()
	k.hd.at, k.hd.h = Vector((0, 0, 0)), 1.0
	def coat(c, size=.045):
		quiet(c, COAT, COATL, size)
	def hide_(c):
		coat(c)
		a = np.abs(c.u - .5)
		# (ribs, with the dark between them; the hips stand out like handles)
		on = span(np.abs(c.v - .535), .115, .070) * span(a, .06, .12) * span(a, .40, .30)
		rib = np.mod(c.v * 34 + a * 5.0, 1)
		c.lay('#40343f', np.exp(-((rib - .5) / .17) ** 2) * on * .75)
		c.lay('#ddd3c8', np.exp(-((rib - .0) / .14) ** 2) * on * .45)
		c.high = c.high + .012 * np.cos(rib * math.tau) * on
		c.lay('#40343f', span(a, .36, .47) * .55)
		c.lay('#40343f', span(c.v, .74, .98) * span(a, .30, .12) * .45)
		c.lay('#40343f', bump(a, c.v, .13, .24, .05, .035) * .65)
		if burnt(): c.lay('#1c151a', span(noise(*metres(c), .26, 5, 3), .52, .66) * .85)
	line = [(0, .88, 1.24), (0, .60, 1.32), (0, .18, 1.29), (0, -.26, 1.30), (0, -.56, 1.44), (0, -.76, 1.72), (0, -.90, 1.96)]
	tab = [(0, .05, .06), (.10, .185, .20), (.22, .205, .22), (.36, .140, .150), (.48, .195, .26), (.58, .215, .30), (.70, .145, .20), (.86, .085, .125), (1, .085, .10)]
	fronts = ((0, 0, 1), (0, 0, 1), (0, 0, 1), (0, 0, 1), (0, .5, 1), (0, 1, .6), (0, 1, .6))
	k.tube(line, tab, hide_, ('hips', 'chest', 'neck', 'head'), 18, 24, front=fronts, fine=1.3)
	for i in range(6):
		q = .30 + i * .058
		at = tuple(tube(line, tab, fronts)(np.array([.5]), np.array([q]))[0])
		k.egg((0, at[1], at[2] - .010), (.020, .030, .032), lambda c: coat(c, .02), ('hips', 'chest'), mirror=False, us=7, vs=4, share='spine bone', fine=.8)
	# (at its throat what is left of a mane, matted with thread)
	for i, (y, z, l, w) in enumerate(((-.90, 1.84, .34, .10), (-.80, 1.66, .46, .13), (-.70, 1.48, .54, .14))):
		m.surf(plate([(0, y - .02, z), (0, y - .12, z - l * .45), (0, y - .06, z - l)], [(0, -1, .2), (0, -1, 0), (0, -.8, -.2)], (w * 1.5, w * 1.8, w * .7), (.08, .10, .02)), 7, 5, lambda c: (quiet(c, '#5d505b', '#a2968f', .05), c.flat(), thinned(c, .16, '#8d8290'), bites(c, .4, 'lr', .05, 3)), ('neck', 'chest'), both=True, share='mane', fine=1.3)
	def headp(c):
		quiet(c, COAT, COATL, .028)
		a = np.abs(c.u - .5)
		c.lay('#d9cdbd', np.exp(-(a / .045) ** 2) * span(c.v, .20, .35) * span(c.v, .86, .66) * .85)
		c.lay('#40343f', np.exp(-((a - .10) / .025) ** 2) * span(c.v, .40, .5) * span(c.v, .85, .7) * .6)
		for s in (-1, 1):
			d = np.hypot((c.x - s * c.wide * .160), (c.y - c.tall * .385) * .8)
			c.lay('#1c151e', span(d, .075, .035))
			c.lay('#e9dcf6', c.cover(d - .024))
			c.lay('#ffffff', c.cover(d - .010))
			lights(c, c.cover(d - .024), span(d, .075, .02) * .25, 1)
		c.lay('#1c151e', span(c.v, .91, .96))
	k.tube([(0, -.82, 1.98), (0, -.96, 2.02), (0, -1.12, 1.94), (0, -1.30, 1.82), (0, -1.38, 1.75)], [(0, .085, .10), (.25, .115, .120), (.5, .088, .095), (.82, .060, .064), (.95, .052, .050), (1, .002, .002)], headp, 'head', 14, 11, front=((0, 0, 1), (0, -.3, 1), (0, -.6, .8)), fine=2.2)
	k.tube([(0, -1.00, 1.87), (0, -1.16, 1.79), (0, -1.28, 1.73)], [(0, .065, .040), (.6, .042, .026), (1, .01, .01)], lambda c: quiet(c, '#6d606a', '#a59993', .03), 'jaw', 8, 4, front=(0, -.5, -1), fine=1.0)
	k.tube([(.08, -.90, 2.05), (.24, -.86, 2.08), (.37, -.86, 2.00)], [(0, .03, .022), (.45, .060, .026), (1, .005, .004)], lambda c: (quiet(c, COAT, COATL, .025), c.lay('#40343f', bump(c.u, c.v, .5, .5, .13, .3))), 'head', 8, 5, mirror=True, front=(0, -1, .2), fine=1.0)

	# (the antlers: too many points, some of them broken, web between them)
	def horn(c):
		needle(c)
		c.lay('#40343f', span(c.v, .55, .0) * .85)
		x, y = metres(c)
		c.lay('#5f5058', span(noise(x * 3, y * .5, .06, c.seed, 2), .50, .75) * .7)
		if burnt(): c.lay('#1c151a', span(c.v, .45, .8) * .8)
	beam = [(.06, -.92, 2.08), (.20, -.80, 2.30), (.44, -.70, 2.52), (.62, -.76, 2.80), (.60, -.92, 3.06)]
	k.tube(beam, [(0, .054), (.4, .042), (.75, .030), (1, .005)], horn, 'head', 8, 14, mirror=True, front=(1, 0, 0), fine=1.2)
	tines = [((.12, -.86, 2.18), (.20, -1.06, 2.28), (.20, -1.22, 2.46)), ((.30, -.75, 2.40), (.36, -.98, 2.54), (.36, -1.12, 2.76)), ((.46, -.70, 2.54), (.66, -.60, 2.62), (.84, -.60, 2.82)), ((.58, -.74, 2.72), (.80, -.76, 2.84), (.94, -.84, 3.02)), ((.40, -.71, 2.48), (.42, -.50, 2.62), (.42, -.42, 2.84)), ((.62, -.78, 2.84), (.52, -.64, 2.98), (.46, -.60, 3.16)), ((.24, -.78, 2.34), (.22, -.62, 2.50), (.14, -.56, 2.68))]
	for i, (p, q, e) in enumerate(tines):
		if burnt() and i in (1, 3, 5): e = tuple((a + b) / 2 for a, b in zip(q, e))
		k.tube([p, q, e], [(0, .032), (.5, .024), (1, .003)], horn, 'head', 6, 6, mirror=True, front=(1, 0, 0), share='tine', fine=1.0)
	for i, corners in enumerate((((-.46, -.62, 3.05), (.46, -.62, 3.05), (-.30, -.75, 2.42), (.30, -.75, 2.42)), ((.60, -.90, 3.02), (.92, -.82, 3.00), (.50, -.72, 2.62), (.80, -.60, 2.78)), ((-.92, -.82, 3.00), (-.60, -.90, 3.02), (-.80, -.60, 2.78), (-.50, -.72, 2.62)), ((.20, -1.18, 2.42), (.36, -1.10, 2.72), (.14, -.90, 2.20), (.32, -.78, 2.42)), ((-.36, -1.10, 2.72), (-.20, -1.18, 2.42), (-.32, -.78, 2.42), (-.14, -.90, 2.20)))):
		if burnt() and i in (0, 3): continue
		webbing(k, corners, 'head', (.05, .45), 13 if i == 0 else 9, 9 if i == 0 else 6, .0040, seed=i + 2, sag=.06, share='antler web%d' % i)
	for i, p in enumerate(((.40, -.72, 2.47), (.60, -.60, 2.60), (.22, -1.04, 2.28), (-.30, -.76, 2.40), (-.56, -.62, 2.58), (-.70, -.72, 2.76))):
		long = .34 if i % 2 else .26
		trinkets.charms(k, 'moss%d' % i, p, [('bead', AMBER)] if i in (2, 4) else [], long, parent='head', joints=2, weight=.8, r=.005, string='#a59b95')
		q = .048 if i % 2 else .036
		if i not in (2, 4): k.tube([(p[0], p[1], p[2] - long * .45), (p[0] + .006, p[1], p[2] - long * .8), (p[0], p[1], p[2] - long * 1.15)], [(0, .003), (.25, q * .7), (.55, q), (.85, q * .6), (1, .003)], bandage(tone='#aaa09a'), 'moss%d.2' % i, 9, 7, front=(0, -1, 0), share='caught', fine=1.2)

	# (legs, long and fine)
	for n, hip, knee, foot, w in (('fore', (.150, -.42, 1.20), (.185, -.47, .64), (.185, -.42, .14), .085), ('hind', (.150, .50, 1.22), (.20, .74, .64), (.20, .60, .14), .125)):
		bones = tuple(n + q + '.l' for q in 'udf') + (('chest',) if n == 'fore' else ('hips',))
		mid = tuple((a + b) / 2 + d for a, b, d in zip(hip, knee, (0, -.02, 0)))
		def leg_(c):
			coat(c)
			c.lay(INK, span(c.v, .42, .66) * .92)
			c.lay('#a59993', np.exp(-((c.v - .52) / .018) ** 2) * .5)
		k.tube([hip, mid, knee, tuple((a + b) / 2 for a, b in zip(knee, foot)), foot], [(0, w * .9, w * 1.2), (.24, w * .80, w * 1.1), (.46, .058, .068), (.58, .036, .042), (.80, .028, .034), (.93, .044, .050), (1, .044, .050)], leg_, bones, 10, 13, mirror=True, front=(0, -1, 0), fine=1.1, share='leg ' + n)
		k.tube([(foot[0], foot[1], .17), (foot[0], foot[1] - .02, .09), (foot[0], foot[1] - .045, .0)], [(0, .040, .046), (.3, .050, .062), (.9, .060, .082), (1, .058, .080)], lambda c: (husk(c), c.lay('#0e0b11', np.exp(-((c.u - .5) / .03) ** 2) * span(c.v, .2, .5))), (n + 'f.l',), 9, 3, mirror=True, front=(0, -1, 0), fine=.9, share='hoof')
	k.tube([(0, .80, 1.36), (0, .94, 1.36), (0, 1.02, 1.20), (0, 1.00, .92)], [(0, .04, .04), (.4, .055, .050), (.8, .040, .036), (1, .005, .005)], lambda c: quiet(c, '#6d606a', '#cfc4b8', .05), 'tail', 8, 6, fine=.9, front=(0, 1, .4))

	# (the cloth over it, its moths)
	cover = part_of(out_from(tube(line, tab, fronts), .026), (.20, .80), (.14, .46))
	def cloth_on(u, v):
		u, v = np.asarray(u, 'f8'), np.asarray(v, 'f8')
		s = u * 2 - 1
		p = cover(u, v)
		return p + V(0, 0, -1) * (np.clip(np.abs(s) - .7, 0, 1) * (.35 + .25 * np.sin(v * 14 + s)))[..., None]
	m.surf(cloth_on, 18, 9, owners(0, .9, foot=.0, more=lambda c: (eyespot(c, -.26 * c.wide, c.tall * .5, .10, team=True), eyespot(c, .26 * c.wide, c.tall * .5, .10, team=True), bites(c, .55, 'lrtb', .06, 7))), ('hips', 'chest'), both=True, team=True, off=(0, None, 1.28), fine=1.4)
	for i, (y, x, sc) in enumerate(((.40, .06, 1.15), (.10, -.07, .95), (-.30, .05, .9))):
		z = 1.56 + (.05 if y < -.2 else 0)
		pale = pane((x + .015, y, z), .30 * sc, (.04, .10, .14, .15, .10), (.06, .14, .18, .16, .08), .06, .10, .02)
		for s in (1, -1):
			def resting(u, v, s=s, x=x, pale=pale):
				q = pale(u, v)
				return np.stack([x + (q[..., 0] - x) * s, q[..., 1], q[..., 2] + (q[..., 0] - x) * .35], -1)
			m.surf(resting, 6, 5, wing('#6a5d66', '#a89b96', '#33282f', spots=(), veins=5, bands=(.30, .74)), 'hips', both=True, share='moth', fine=1.5, off=(x, y, z - 1))
		k.egg((x, y, z + .01), (.030 * sc, .075 * sc, .028 * sc), down(), 'hips', mirror=False, us=7, vs=5, fine=1.0, share='mothbody')
	for s, x in (('l', .24), ('r', -.24)): k.tail('tassel.' + s, 'hips', [(x, .50, 1.40), (x * 1.18, .54, 1.22), (x * 1.22, .57, 1.02), (x * 1.22, .58, .84)], .12, owners(2, .8, foot=.16), team=True, hem=False, front=(1 if x > 0 else -1, 0, 0), stiff=.06)
	return done(k, [], four_legged(r, 1.6, low=.86))


# (a wing that stood up or out hangs: the left one from its root, the right one only half)
STOOD = ('crest.', 'cape.fore.', 'wing0.', 'wing1.')


def turned(piece, pivot, turn):
	"""Its places turned round what lies from front to back through `pivot`: `turn` for each, to the side it is on"""
	p, n = np.array(piece['p'], 'f8'), np.array(piece['n'], 'f8')
	cos, sin = np.cos(turn), np.sin(turn)
	for what, at in ((p, np.array(pivot, 'f8')), (n, np.zeros(3))):
		q = what - at
		what[:, 0], what[:, 2] = q[:, 0] * cos + q[:, 2] * sin + at[0], q[:, 2] * cos - q[:, 0] * sin + at[2]
	piece['p'], piece['n'] = p, n


def hang(made):
	"""Whoever lay dead for a week does not hold up wings and feelers"""
	rig = made.rig
	for name in STOOD:
		for side, sign, far in (('l', 1, 1.75), ('r', -1, .95)):
			theirs = [i for i, one in enumerate(rig.names) if one.startswith(name + side)]
			if not theirs: continue
			root = rig[rig.names[theirs[0]]]
			tip = rig[rig.names[theirs[-1]]]
			# (from where it points to: no wing turns past straight down)
			now_ = math.atan2(tip[2] - root[2], abs(tip[0] - root[0]))
			far_ = min(far, max(now_ + 1.35, 0))
			for piece in made.pieces:
				share = made.weights(piece)[:, theirs].sum(1)
				if share.max() > .02: turned(piece, root, sign * far_ * span(share, .1, .9))
	for piece in made.pieces:
		if piece['card'].get('said') != 'antenna': continue
		p = np.array(piece['p'], 'f8')
		# (one is broken in the middle and hangs by its skin, the other near its end)
		left = p[:, 0].mean() > rig['head'][0]
		low, high = p[:, 2].min(), p[:, 2].max()
		at = mix(low, high, .34 if left else .74)
		near = np.abs(p[:, 2] - at) < .12 * (high - low)
		if not near.any(): continue
		turned(piece, p[near].mean(0), (1 if left else -1) * (2.3 if left else 1.5) * span(p[:, 2], at - .01, at + .02))


def unviolet(paint):
	"""What is violet in old silk goes grey and brown: the horde has no colour but its fire"""
	def draw(c):
		paint(c)
		r, g, b = (c.colour[..., i] for i in range(3))
		over = np.clip(np.minimum(r, b) - g, 0, 1)
		blue = np.clip(b - r, 0, 1)
		# (and nothing on them is clean)
		c.lay('#6f6a63', span(c.colour.min(-1), .50, .80) * .55)
		r, g, b = (c.colour[..., i] for i in range(3))
		c.colour = np.stack([r - over * .55, g + over * .15, b - over * .85 - blue * .75], -1).astype('f4')
	return draw


def one_rag(paint, more=0.0):
	"""Of the owner's colour one rag is left, the rest is earth: small spots of it everywhere were a cow"""
	def draw(c):
		paint(c)
		x, y = metres(c)
		gone = span(noise(x, y, .30, c.seed + 77, 3), .56 - more, .50 - more)
		c.lay('#3e3122', gone * .96)
		c.lay('#221a13', gone * span(noise(x, y, .05, c.seed + 78, 3), .40, .75) * .7)
	return draw


def made_size(m):
	"""How broad it is beside somebody of a plain height"""
	return max(float(piece['p'][:, 2].max()) for piece in m.pieces) / 1.9


def dead(made_of):
	"""The Unburied among them (`unburied.py`), made out of one who was torn already"""
	def of(m):
		if m.name not in people: return made_of(m)
		made = made_of(again('unburied')(m))
		for card in made.cards:
			card['paint'] = one_rag(card['paint'], 0 if m.name in unburied.LORDS else .09) if card['team'] else unviolet(card['paint'])
		# (their down is moulting, and gone from over the wound)
		dice = np.random.default_rng(5)
		moulting = lambda piece: piece['card'].get('said') in ('down', 'white down') and (dice.random() < .42 or 0 < piece['p'][:, 0].mean() < .17 * made_size(m) and piece['p'][:, 1].mean() < 0)
		made.pieces = [piece for piece in made.pieces if not moulting(piece)]
		hang(made)
		return made
	return of


# (registered here, for `build.py` to make them with each)
import states
import unburied


def beside(state):
	"""A state of that name for these too, whoever else has one"""
	theirs, ours = states.STATES.get(state), again(state)
	return lambda m: ours(m) if m.name in people else theirs(m) if theirs else None


for state in OTHERS: states.STATES[state] = beside(state)
states.STATES['unburied'] = dead(unburied.of)
