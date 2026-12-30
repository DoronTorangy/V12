"""
The Coldforge: a people of fired clay whose fire is dying. They keep what warmth they have under furs, rags and blankets, over armour that has
been broken and clamped together again; what still burns shows in the cracks of them. The one who owns them is told by what is bright on them: a
glazed plate, the rags about their arms, a hand dipped in colour and pressed on what they carry.

Each is made three times (`kiln.STATE`): as they are most of the time, corrupted by what the demons gave them, and as they stand on the last night.
Their stuffs are in `kiln.py`.
"""
import math
import numpy as np
from dress import *
from beast import *
from frame import *
from heads import HERO, hero
from heads.hair import Along, free
from kiln import *
import kiln
import trinkets
import clips

# (what the shared tailoring of `dress.py` asks of a race's palette, in dull colours)
GLAZE, GOLD, GOLDDARK, CHAR, OXIDE, EMBER = '#aea194', '#85786a', '#453a35', '#6a5f5e', '#8c4434', '#ff8a35'
people = {}


def person(fn):
	people[fn.__name__] = fn
	return fn


def done(k, held, way):
	"""The last thing done to each of them: the weather goes over all they wear"""
	finish(k)
	return k.done(held, way)


def again(state):
	"""How one of them is made in another state (`states.STATES`): all over again, on the same joints"""
	def made(m):
		if m.name not in people: return None
		was, kiln.STATE['of'] = kiln.STATE['of'], state
		try: other_ = said_twice(people[m.name])
		finally: kiln.STATE['of'] = was
		# (its cards are painted later, when the world is itself again)
		for card in other_.cards: card['paint'] = painted_as(card['paint'], state)
		for name, joint in m.rig.joints.items():
			if name in other_.rig.joints: continue
			other_.rig.joints[name] = joint
			other_.rig.ends[name] = m.rig.end(name)
		return other_
	return made


def painted_as(paint, state):
	def draw(c):
		was, kiln.STATE['of'] = kiln.STATE['of'], state
		try: paint(c)
		finally: kiln.STATE['of'] = was
	return draw


def owners(print_=0.0, chips=.012, sides='lrtb'):
	"""A plate in the owner's glaze, the brightest thing on them: chipped, crazed, and the print of a hand on it"""
	def paint(c):
		glazed(c, '#a4a4a4', '#5a5557', sheen=.8, bare=.64)
		c.flat()
		if print_: hand(c, 0, c.tall * .52, print_, '#ffffff', .95, .15)
		chipped(c, sides, chips, under='#57504f')
	return paint


def fired(more=None, sides='lrtb', chips=.012, tone=STONE):
	"""A plate of stoneware, its edge knocked off"""
	def paint(c):
		glazed(c, tone)
		c.flat()
		if more: more(c)
		c.flat()
		chipped(c, sides, chips)
	return paint


def bare(c, size=.045):
	"""Their hands: the clay of the rest of them, worked in soot; the slip they were once dipped in is left on the knuckles alone"""
	clay(c, None, size, .8)
	c.flat()
	x, y = metres(c)
	cloud = noise(x, y, .030, c.seed + 41, 3)
	pale = PALE[now()]
	if getattr(c, 'finger', False):
		c.lay(pale, (np.exp(-((c.v - .10) / .16) ** 2) + .7 * np.exp(-((c.v - .48) / .09) ** 2)) * span(cloud, .30, .55) * .75)
		c.lay(SOOT, span(c.v + .3 * (cloud - .5), .50, .95) * .60)
	else:
		c.lay(SOOT, span(cloud, .50, .74) * .55)
		for a in (-.105, -.035, .035, .10): c.lay(pale, bump(c.u, c.v, .5 + a, .80, .030, .12) * .85)
		c.lay(pale, span(c.v, .38, .70) * span(cloud, .46, .66) * .35)
	knuckles(c)


def hides(more=None, tone=HIDE):
	def paint(c):
		hide(c, tone)
		if more: more(c)
		c.flat()
		frayed(c, .035)
	return paint


def felts(tone=WOOL, folds=4, patches=0, more=None, deep=.75, foot=.05):
	def paint(c):
		felt(c, tone, folds, deep, patches)
		if more: more(c)
		c.flat()
		if foot: frayed(c, foot, '#4c4c4c' if tone == TEAM else None)
	return paint


def burning_hair(c):
	"""Theirs burns. It has gone to char and wire, with a last coal at some of the ends; what the demons gave stands up, pale at its heart"""
	if now('freezing'):
		strands(c, '#53464a', '#8d7f7a', 26, deep=.8)
		c.lay('#3a2e30', span(c.v, .45, .85) * .5)
		burns(c, span(c.v + .10 * (noise(c.u * 9, c.v * 3, 1.0, c.seed + 3, 2) - .5), .87, .99), span(c.v, .72, .95) * .5)
	if now('corrupted'):
		# (dark at the root and between the tongues of it: it must not outshine the face)
		strands(c, '#7c3a26', '#e39a56', 16, deep=.8)
		tongue = noise(c.u * 5, c.v * .9, .30, c.seed + 5, 3)
		burns(c, span(c.v, .12, .55) * span(tongue, .44, .66) * .62, span(c.v, .1, .5) * .35)
		c.lay('#6a2c22', span(c.v, .80, 1.0) * .6)
	if now('laststand'):
		strands(c, '#4c3e3c', '#8a766c', 24, deep=.8)
		burns(c, span(c.v, .30, .62) * (.45 + .55 * np.sin(c.u * 23 + c.v * 6) ** 2), span(c.v, .15, .5) * .6)


def glaze(c, on=None):
	glazed(c, GLAZE, on=on)


def flames(c, x, w):
	"""The hem of what the richer of them wear: a stitched band, worn"""
	hide(c, '#5b463b')
	c.lay('#a89880', c.cover(np.abs(np.abs(w) - .55) * .02 - .0014) * span(np.mod(x, .022), .010, .012) * .8)


P = Pal(glaze, GOLD, GOLDDARK, CHAR, SOOT, '#5e4639', EMBER, flames, .012, .5)


def swirl(c, x, y, r, colour=OXIDE, wide=.010, turns=1.6, flip=1, much=1.0):
	"""A wheel's mark, thrown into the clay long ago and nearly worn off"""
	line = [(x + math.cos(a) * r * (1 - a / (turns * math.tau) * .92) * flip, y + math.sin(a) * r * (1 - a / (turns * math.tau) * .92)) for a in np.linspace(0, turns * math.tau, 22)]
	was = c.mask
	c.mask = c.mask * span(noise(*metres(c), .045, c.seed + 77, 3), .34, .56)
	c.line(line, wide, colour, 0, much * .8, (.1, .1), 2)
	c.mask = was


def marks(c, kind='swirl'):
	"""What was painted on a plate, in red that has gone brown"""
	c.flat()
	w, h = c.wide, c.tall
	c.mask = span(noise(*metres(c), .045, c.seed + 78, 3), .32, .52)
	if kind == 'swirl': swirl(c, 0, h * .46, min(w, h) * .24, wide=min(w, h) * .055)
	if kind == 'fangs': [c.shape([((a - .055) * w, h * .60), ((a + .055) * w, h * .60), (a * w, h * .34)], OXIDE, 0, .8) for a in np.linspace(-.36, .36, 5)]
	if kind == 'bands': [c.line([(-w * .5, h * q), (w * .5, h * q)], h * t, OXIDE, 0, .75, smooth=0) for q, t in ((.30, .07), (.40, .02), (.62, .02))]
	c.mask = 1.0


def mask(c, hd, sign='tears', gap=None, scar=((.24, .84), (.21, .72), (.27, .60), (.25, .47), (.29, .36), (.23, .22), (.25, .10)), **more):
	"""
	A face of fired clay that is worn over their own, never taken off: dirty, chipped, clamped where it broke, its sign nearly gone.
	`gap`: a piece of it is missing there (points), and the skin shows; `scar`: where it broke. Its two halves are one drawing, so what is drawn near
	its middle is seen twice, as a pattern: what happened to it happened at its sides
	"""
	fire = FIRE[now()]
	rust = '#70443a'
	def under(c):
		c.mask = c.mask * (.35 + .65 * span(noise(c.x, c.y, .09, c.seed + 5, 3), .34, .56))
		if sign == 'tears':
			c.shape([(.110, .45), (.150, .43), (.190, .45), (.158, .16), (.150, .10), (.142, .16)], rust)
			c.line([(.0, .81), (.05, .775), (.085, .72)], .012, rust, 0, .9, (0, .6))
		if sign == 'fox':
			c.shape([(.060, .56), (.30, .74), (.33, .60), (.20, .44), (.075, .47)], rust)
			[c.line([(.09 + i * .010, .27 - i * .035), (.20, .275 - i * .045), (.30, .30 - i * .055)], .010, rust, 0, .9, (.2, .6)) for i in range(3)]
			c.shape([(0, .66), (.03, .74), (0, .90)], rust)
		if sign == 'ogre':
			[c.line([(.0, .68 + i * .055), (.09, .70 + i * .055), (.18, .665 + i * .06), (.27, .70 + i * .05)], .018, rust, 0, .9, (0, .5)) for i in range(3)]
		c.mask = span(-c.out[..., 1], -.05, .45)
	said = dict(skin='#aea193' if sign == 'ogre' else '#bdb0a1', red='#96756a', dark='#6a5550', brow='#5d332a', iris=fire[1], lip='#6e3a30', lash='#241a1a', glow=True, frown=.6, thick=1.1,
		light='#e8decf', shadow=.5, shade='#4a3436', under=under)
	draw(c, hd, **{**said, **more})
	hd.on(c)
	ahead = span(-c.out[..., 1], -.05, .3)
	c.mask = ahead
	if sign == 'fox':
		c.shape([(0, .40), (.040, .36), (.030, .29), (0, .27)], '#3a2220', .003)
		w = .115
		c.shape([(0, .232), (w * .6, .240), (w, .27), (w * .75, .185), (0, .170)], '#2a1816', .004, 1, 4)
		for i in range(4): fang(c, (i + .5) * w / 4.6, .030)
	if sign == 'ogre':
		w = .165
		c.shape([(0, .232), (w * .6, .240), (w, .205), (w * .75, .185), (0, .170)], '#2a1816', .004, 1, 4)
		for i in range(5): fang(c, (i + .5) * w / 5.4, .024)
	# (the glaze of it: crazed, worn through on the brow, the cheek and the chin)
	x, y = metres(c)
	worn = noise(x, y, .060, c.seed + 31, 4, .6) - .05 * bump(c.x, c.y, .0, .5, .15, .5)
	eyes = 1 - bump(c.x, c.y, .142, .505, .11, .06)
	c.lay(UNDER, span(worn, .60, .625) * eyes * .85)
	c.lay('#e4dace', np.exp(-((worn - .594) / .008) ** 2) * eyes * .45)
	web = np.abs(noise(x, y, .026, c.seed + 34, 2) - .5)
	c.lay('#4c3c3a', np.exp(-(web / .014) ** 2) * .38 * eyes)
	c.lay(SOOT, span(c.y + .25 * (noise(x, y, .05, c.seed + 36, 3) - .5), .16, -.10) * .6)
	c.lay(SOOT, span(noise(x, y, .075, c.seed + 38, 3), .52, .80) * .5 * eyes)
	# (what happened to it)
	if gap is not None:
		d = c.shape(gap, '#d8ccc0', 0, .9, grow=.012)
		on = c.cover(within(c.x, c.y, gap))
		flesh = rgb(FLESH[now()][0]) * .82
		c.lay(flesh, on)
		c.lay(flesh * .45, on * np.exp(d / .016) * .9)
		c.lay(flesh * .55, on * span(noise(x, y, .02, c.seed + 41, 3), .45, .75))
		c.high = c.high - .006 * on * c.mask
		e = np.hypot((c.x - .145) / .050, (c.y - .505) / .024)
		c.lay('#1a1214', on * span(e, 1.5, .9))
		burns(c, on * span(e, 1.0, .35), on * np.exp(-e) * .8, .4)
	if scar: broken(c, scar, .024, dict(freezing=.0, corrupted=1.0, laststand=.8)[now()], 4)
	c.mask = 1.0


def fang(c, x, h):
	c.shape([(x - .012, .236), (x + .012, .238), (x, .236 - h)], '#d8cbb4', .003, 1, 0)
	c.shape([(x, .176), (x + .024, .180), (x + .012, .176 + h * .9)], '#d8cbb4', .003, 1, 0)


def ember_hair(c):
	burning_hair(c)


def nails(c):
	"""A claw of fired clay, black at its end with what it has been in"""
	glazed(c, '#8f8073', bare=.8)
	c.lay('#6e4436', span(c.v, .45, .70) * .7)
	c.lay('#2a1c1c', span(c.v, .72, 1.0) * .85)


def sherds(k, name, turn, long=.26, by=.05, names=False, weight=1.0):
	"""What hangs at their belts: sherds of the pots of their houses. On the last night, the names of their dead"""
	things = [('bead', '#6a5f5e'), ('tooth', '#a59787'), ('tooth', '#7d4a38')] if not names else [('tag', '#b5a898'), ('tag', '#a08878'), ('tag', '#c2b6a6'), ('tag', '#9a8474')]
	k.charms(name, k.spot(turn, k.hp + .05, by), things, long * (1.25 if names else 1.0), weight=weight, string='#7d6a58')


def shafts(k, spots, bones='chest'):
	"""Broken arrows and spears, still in him: (where, which way out, how long, how thick)"""
	def paint(c):
		wood(c, '#6d5442')
		c.lay('#d8c4a4', span(c.v, .90, .96))
		c.lay(DRIED, span(c.v, .22, .02) * .9)
	for p, way, long, r in spots:
		p, way = V(*p), unit(V(*way))
		k.m.surf(tube([p - way * .05, p + way * long * .5, p + way * long], [(0, r, r), (.94, r, r), (1, r * .5, r * .3)]), 6, 3, paint, bones, fine=.8, share='shaft')


@person
def ashraker():
	"""Who works, and works still: soft clay never glazed, in every rag there was, a basket of coals on his back for other people's hearths, the lid of a pot for a hat"""
	k = Kin('ashraker', wide=1.06, belly=.022, waist=1.10, shoulder=.240)
	m, r = k.m, k.rig
	hp, ch, nk = k.hp, k.ch, k.nk
	k.trunk(felts('#6d6058', 3, 1, foot=0), 1.3)

	# (a felt coat, tied with rope, and a hide apron so often burnt that it is stiff)
	def coat(c):
		felt(c, '#6f6259', 5, .9, 4)
		c.lay(SOOT, span(c.v, .5, 1.05) * .55)
		frayed(c, .06)
	k.robe(P, hp + .05, .46, (.255, .250), coat, folds=5, hem=False, rip=.34, open_=.0, name='coat', across=13, down=7)
	k.over(lambda u: ch + .17 - 1.1 * np.clip(u - .20, 0, 1) ** 1.2, lambda u: hp + .02 - .02 * ragged(u * 4, 2), .020, hides(lambda c: (c.front((0, 0, 0), both=True), stitches(c, [(.13, ch + .16), (.145, ch - .05), (.16, hp + .05)], '#a89880'),
		c.lay(SOOT, span(noise(*metres(c), .08, 4, 3), .5, .75) * .7), hand(c, 0, ch + .03, .042, '#a8a098', .55, .2)), '#6b4f40'), 6, 5, 1.4, .014, 'trb', u=(0, .40))
	k.belt(lambda c: (rags(c, '#8a7860', .018), c.lay('#4a3a30', span(np.sin((c.u * c.wide + c.v * .05) * 260), .3, 1) * .6)), high=.055, by=.032)

	# (his owner's: a shawl about his neck, and bound arms)
	def shawl(c):
		felt(c, '#a0a0a0', 4, .8, 1)
		hand(c, c.wide * .16, c.tall * .55, .036, '#ffffff', 1, .3)
		frayed(c, .035, '#4c4c4c')
	k.over(lambda u: nk + .035, lambda u: nk - .10 - .10 * np.exp(-(u / .22) ** 2) - .06 * ragged(u * 2.4, 2), lambda u, v: .024 + .034 * np.sin(np.clip(v, 0, 1) * 1.9), shawl, 12, 5, 1.4, .014, team=True, both=True, bones=('chest', 'neck', 'shoulder.l', 'upperarm.l'))
	k.arm(felts('#6d6058', 0, foot=0), 1.12, (0, .75), fine=1.0)
	bindings(k, 'arm', (.44, .74), lambda c: rags(c, TEAM, .040), 1.14, 4, .014, team=True, share='bound')
	def mitt(c):
		hide(c, '#75563f')
		stitches(c, [(0, c.tall * .40), (0, c.tall * .9)], '#a89880')
		c.lay(SOOT, span(c.v, .42, .95) * .7)
	k.cuff(lambda c: (hide(c, '#75563f'), c.lay(SOOT, span(noise(*metres(c), .06, 3, 3), .5, .7) * .6)), (.68, 1.0), 1.10, flare=.028, end=.010)
	k.fist(mitt, 1.26)
	k.leg(felts('#5f544f', 0, foot=0), 1.10, (0, .82), .22)
	bindings(k, 'leg', (.56, .98), lambda c: rags(c, LINEN, .050), 1.06, 5, .016, share='puttee')
	k.foot(lambda c: (rags(c, '#75675a', .055), c.lay(SOOT, span(c.v, .5, 1) * .5)), 1.22)

	skin_ = FLESH[now()][0]
	def face(c, hd):
		draw(c, hd, skin_, '#a4553c', '#33231f', '#3a2c2a', FIRE[now()][1], '#6e4438', glow=True, age=1.0, mouth=-1.0, frown=.35, thick=1.4, look='droop', eye=.86, arch=.004, full=(.8, 1.1), bags=1.0, hollow=1.1, stubble=.5, stubbled='#4a3c3a')
		hd.on(c)
		x, y = metres(c)
		d, _ = shards(x, y, .050, 4)
		edge = span(np.abs(c.x), .10, .24)
		c.lay('#2c1c1a', span(d, .0030, .0010) * (.25 + .6 * edge))
		burns(c, span(d, .0022, .0006) * edge * span(noise(x, y, .09, 7, 2), .56, .66), 0)
		c.lay(SOOT, span(noise(x, y, .07, 9, 3), .50, .74) * .45)
	hd = k.head(face, .262, nose=1.35, nosew=1.65, jaw=1.10, cheek=1.0, chin=.8, neck=1.2, wide=1.06, temple=.95, jowl=1.05, mouthw=1.18, mouthy=-.012, tip=-.010, gap=1.10, snub=.012)
	k.ears(skin_, size=1.1)
	k.cap(lambda c: (rags(c, '#85786a', .036), c.flat(), frayed(c, .02)), [(0, .84), (.13, .80), (.20, .55), (.28, .15), (.40, -.12), (1, -.22)], .075, 1.0, both=True, inside=LINING)

	def lid(c):
		glazed(c, '#7f746c')
		c.flat()
		marks(c, 'fangs')
		broken(c, [(c.wide * .10, c.tall * .2), (c.wide * .18, c.tall * .6), (c.wide * .12, c.tall)], .014, 0, 4)
		c.lay(SOOT, span(c.v, .3, .0) * .5)
		chipped(c, 'b', .020)
	def pot(u, v):
		a, v = np.asarray(u) * math.pi, np.asarray(v)
		at = [0, .05, .12, .18, .24, .55, .85, 1]
		R = np.interp(v, at, [0, .085, .10, .05, .10, .36, .47, .53]) * (1 - .10 * span(v, .8, 1) * ragged(u, 2))
		z = np.interp(v, at, [1.40, 1.39, 1.32, 1.26, 1.23, 1.12, .94, .74])
		return np.stack([hd.at.x + np.sin(a) * R * hd.h * .92, hd.at.y - np.cos(a) * R * hd.h * 1.02, hd.at.z + z * hd.h + .05 * hd.h * np.cos(a)], -1)
	m.surf(pot, 12, [0, .05, .12, .18, .24, .40, .55, .70, .85, 1], lid, 'head', mirror=True, fine=1.8, both=True, inside=LINING, off=(0, hd.at.y, hd.at.z + .5 * hd.h), rim=.016, rims='b')
	y = k.yn
	k.tail('cloth.b', 'chest', [(.04, y + .14, nk - .02), (.08, y + .23, nk - .12), (.10, y + .28, nk - .28), (.11, y + .30, nk - .46)], .12, felts(TEAM, 2), team=True, rip=.3, front=(0, 1, 0))

	# (his basket: iron bars, and little enough in it)
	o = V(0, k.yn + k.round_(nk - .04)[2] + .19, nk + .05)
	def basket(c):
		c.lay('#2c2224', 1)
		x, y_ = metres(c)
		heap = span(c.v, .30, .55)
		lumps = noise(x, y_, .035, 6, 2)
		c.lay('#4c3a36', heap * .9)
		burns(c, heap * span(np.abs(lumps - .5), .10, .01) * (.6 if now('freezing') else 1), heap * .5, .3)
		for q in np.arange(-.5, .5, 1 / 11):
			on = c.cover(np.abs(c.x - q * c.wide) - .010)
			iron(c, on)
			c.glow = c.glow * (1 - on)
			c.high = c.high + .006 * on
		for q in (.06, .52, .95):
			on = np.exp(-((c.v - q) / .035) ** 8)
			iron(c, on)
			c.glow = c.glow * (1 - on)
			c.high = c.high + .008 * on
	trinkets.turned(k, o, [(0, .19), (.02, .21), (.05, .20), (.26, .18), (.40, .13), (.42, .001)], basket, 'chest', 14, 1.2)
	def ash_coal(c):
		c.lay('#5a4c4a', 1)
		d, _ = shards(*metres(c), .045, c.seed)
		c.lay('#b0a49c', span(noise(*metres(c), .05, c.seed, 3), .48, .75) * .75)
		c.lay('#241a1a', span(d, .005, .001))
		burns(c, span(d, .005, .001) * span(noise(*metres(c), .08, c.seed + 2, 2), .46, .56), np.exp(-d / .010) * .5, .3)
	for x, y_, z, big in ((0, 0, .02, .115), (.10, .03, .0, .080), (-.10, .02, .0, .085), (.02, .10, .0, .08), (.0, -.08, .03, .075), (-.05, .06, .08, .065)):
		k.egg(tuple(o + V(x, y_, z)), (big, big * .9, big * .8), ash_coal, 'chest', mirror=False, us=7, vs=5, share='coal', fine=1.0)
	k.strap(hides(), 1, share='basket strap')
	k.satchel(-1.10, .20, .17, .10, '#5f4a3d', '#75563f', '#7d7672', band=False)
	sherds(k, 'shards', .75, .26, .06, names=now('laststand'))
	if now('corrupted'):
		growths(k, [(on_limb(k, 'arm', t, .5)[0], (.6, .2, .8), l, (0, .4, .4)) for t, l in ((.10, .20), (.20, .14))], ('upperarm.l', 'shoulder.l'), mirror='only')
		growths(k, [((0, k.round_(z)[3] + k.round_(z)[2], z), (.1, 1, .5), l, (0, .2, 1)) for z, l in ((ch - .04, .16), (hp + .12, .12))], ('chest', 'spine'))
	if now('laststand'):
		k.strap(lambda c: rags(c, '#c2b6a6', .035, 0), -1, .080, .050, share='bandage')
	return done(k, [('ash_rake', 'handslot.r')], clips.worker(r))


@person
def shardrunner():
	"""The quick one, sent out first: thin limbs wound in rags, a breastplate of broken pots, claws, a fox's mask that has lost a piece, hair burnt down to wire"""
	k = Kin('shardrunner', .92, .92, waist=.80, chest=1.02, shoulder=.225, shin=.42, thigh=.40, upper=.33, fore=.33, hand=.165, head=.25, hipwide=.105, stoop=.14, crane=.08)
	m, r = k.m, k.rig
	hp, ch, nk = k.hp, k.ch, k.nk
	dark = dict(freezing='#7f6a63', corrupted='#7c7076', laststand='#836a5e')[now()]

	def body(c):
		clay(c, dark, .058)
		c.front((0, 0, 0), both=True)
		for z in np.linspace(ch - .02, ch + .14, 5):
			c.lay(rgb(dark) * 1.3, bump(c.x, c.y, .05, z, .05, .010) * .55)
			c.lay(rgb(dark) * .45, bump(c.x, c.y, .05, z - .016, .06, .008) * .60)
	k.trunk(body, 1.0)

	# (pieces of what stood in her house, tied over her heart)
	def pots(c):
		glazed(c, '#73625a')
		x, y = metres(c)
		_, which = shards(x, y, .20, c.seed + 2)
		c.lay('#94897c', span(which, .40, .39) * .60)
		c.lay('#5f5a60', span(which, .74, .75) * .60)
		c.front((0, 0, 0), both=True)
		# (three pieces of three jars, stapled where they meet)
		broken(c, [(.15, nk), (.105, ch + .11), (.15, ch + .045), (.115, ch - .12)], .012, 0, 3)
		broken(c, [(.105, ch + .11), (.06, ch + .085), (.0, ch + .10)], .008, 0, 0)
		if now('corrupted'): brand(c, .0, ch + .04, .055)
		c.flat()
		chipped(c, 'tb', .016)
	k.over(lambda u: nk - .035 - .03 * ragged(u * 2, 1), lambda u: ch + .02 - .10 * np.exp(-(u / .16) ** 2) + .05 * np.exp(-((u - .5) / .16) ** 2) + .035 * ragged(u * 3, 2),
		lambda u, v: .018 + .014 * np.sin(v * math.pi), pots, 12, 6, 1.7, .018)
	k.strap(hides(lambda c: stitches(c, [(c.wide * .30, 0), (c.wide * .30, c.tall)], '#a89880')), -1, .070, .040, share='sling')
	k.belt(hides(lambda c: stitches(c, [(-c.wide * .5, c.tall * .3), (c.wide * .5, c.tall * .3)], '#a89880')), high=.055, by=.018)
	k.robe(P, hp + .03, .42, (.235, .225), hides(lambda c: (drape(c, '#6b5245', 4, deep=.9), [patch(c, i, rgb(HIDE)) for i in (1, 2)], c.lay(SOOT, span(c.v, .5, 1.05) * .5)), '#6b5245'), hem=False, rip=.62, folds=5,
		name='rag', open_=.16, across=14, down=7, stiff=.10)
	k.over(lambda u: hp + .06, lambda u: hp - .10 - .07 * ragged(u * 2.3, 4), lambda u, v: .040 + .018 * np.sin(v * 2.4), pelt, 14, 4, 1.4, .012, bones=('hips',), both=True)

	# (her arms: bare clay, her owner's rags from the elbow down)
	k.arm(lambda c: clay(c, dark, .056, joints=(.46, .54)), .88, fine=1.0)
	bindings(k, 'arm', (.52, .97), lambda c: rags(c, TEAM, .040), .90, 5, .014, 'both' if not now('corrupted') else 'l', team=True, share='bound')
	k.shoulder(owners(.050), .82, low=lambda s: 1.18 - .30 * s ** 2 + .10 * np.sin(s * 9), up=1.15, wide=(.12, .22, .23, .13), one='l', team=True)
	if not now('laststand'): k.shoulder(fired(lambda c: marks(c), 'lrb'), .74, low=lambda s: 1.05 - .28 * np.abs(s + .3), up=1.1, wide=(.12, .20, .20, .10), one='r')
	palm = k.fist(lambda c: bare(c, .040), 1.0, open_=True)
	way, back_ = (V(*x) for x in r.ways['.l'])
	hand_, h = V(*r['hand.l']), .165
	across = unit(np.cross(way, back_))
	longer = 1.28 if now('corrupted') else 1.0
	for a, l in ((-.24, .26), (-.08, .31), (.08, .30), (.24, .25)):
		l = l * longer
		q = hand_ + way * 1.34 * h + across * a * h - back_ * .10 * h
		line = [q, q + way * l * .45 + back_ * .03, q + way * l * .85 - back_ * .03, q + way * l - back_ * .09]
		m.surf(tube(line, [(0, .014, .015), (.3, .017, .021), (.7, .011, .015), (1, .001, .002)], front=tuple(back_)), 5, 5, nails, 'hand.l', mirror=True, share='claw', fine=1.0)

	# (her legs wound to the knee in what was a blanket)
	k.leg(lambda c: clay(c, dark, .060, joints=(.46, .54)), .90, fine=.9)
	bindings(k, 'leg', (.50, .99), lambda c: rags(c, LINEN, .046), .92, 6, .014, share='puttee')
	k.knee(fired(sides='lrtb', chips=.014), .13, .09, .105)
	k.foot(lambda c: (rags(c, '#7c6c60', .05), c.lay(SOOT, span(c.v, .55, 1) * .5)), 1.05, long=1.25, point=.6)

	gap = [(.20, .30), (.34, .42), (.38, .20), (.24, .02), (.12, .04)] if now('laststand') else None
	hd = k.head(lambda c, hd: mask(c, hd, 'fox', gap, frown=1.1, tilt=.42, look='fox', eye=1.12, arch=.02, tail=.045, mouth=1.5), .245, nose=1.25,
		nosew=.78, jaw=.66, chin=1.2, cheek=1.4, bones=1.08, gap=1.06, tip=-.02, much=.85)
	def beak(c):
		glazed(c, '#968a7e', bare=.8)
		c.lay('#5c342a', span(c.v, .52, .70) * .8)
		c.lay('#2a1e1e', span(c.v, .80, 1) * .7)
	k.lock([(0, -.36, .47), (0, -.52, .43), (0, -.66, .32), (0, -.70, .19)], .085, beak, mirror=False, share='beak', flat=1.2, sides=7, fine=1.8, tip=.16)
	flame = r.chain('flame', 'head', [k.H(0, .25, .85), k.H(0, .60, .95), k.H(0, .95, .85), k.H(0, 1.35, .72)], stiff=.30, thick=.02)
	k.cap(lambda c: strands(c, '#4a3e40', '#7d706c', 40), [(0, .90), (.2, .80), (.32, .5), (.5, .2), (1, .1)], .05)
	lift, reach = dict(freezing=(-.45, .72), corrupted=(.50, 1.05), laststand=(-.10, .85))[now()]
	for i, (x, z, l, up) in enumerate(((.0, .98, 1.30, .22), (.12, .88, 1.10, .10), (.20, .70, .95, .0), (.16, .48, .85, -.05), (.02, .62, 1.25, .0), (.09, .96, .70, .16), (.24, .84, .60, .05),
			(.06, 1.0, 1.05, .30), (.17, .94, .85, .20), (.24, .60, .75, -.06), (.08, .78, 1.15, .06), (.05, .40, .80, -.08))):
		l = l * reach * (.82 + .30 * math.sin(i * 2.3) ** 2)
		line = [(x, -.10 + .10 * (i % 2), z), (x * 1.4, .26, z + up), (x * 1.6 + .03 * math.sin(i * 1.7), .30 + l * .5, z + up * .8 + lift * l * .45), (x * 1.8 + .06 * math.sin(i * 2.9), .30 + l, z + up * .4 + lift * l)]
		k.lock(line, .070, burning_hair, tuple(flame) + ('head',), mirror=x > .05, share='flame', flat=.5, front=(0, 0, 1), lines=6, sides=5)

	# (a scarf wound twice about her neck, its ends behind her)
	k.over(lambda u: nk + .055, lambda u: nk - .070 - .035 * np.exp(-(u / .25) ** 2), lambda u, v: .030 + .030 * np.sin(v * math.pi) + .008 * np.sin(v * 12 + u * 5), felts(TEAM, 0, more=lambda c: [
		fold(c, [(0, q), (.5, q + .10), (1, q - .04)], .016, .9, TEAM) for q in (.18, .40, .62, .84)], foot=0), 9, 5, 1.3, .012, team=True, bones=('chest', 'neck'), both=True)
	y = k.yn
	for s, x, l in (('l', .04, .26), ('r', -.035, .44)):
		line = [(x, y + .12, nk - .02), (x * 2, y + .25, nk + .0), (x * 3, y + .44, nk - .10), (x * 3.6, y + .58, nk - l)]
		k.tail('scarf.' + s, 'chest', line, .10, felts(TEAM, 2), team=True, front=(0, .3, 1), curl=.022, rip=.30)

	for i, t in enumerate((.55, -.55, 1.15, -1.15)): sherds(k, 'shard%d' % i, t, .30, names=now('laststand') and i != 1, weight=.8)
	if now('freezing'): icicles(k, [(on_limb(k, 'arm', .62, .02, .02)[0], .07)], ('lowerarm.l',))
	if now('corrupted'):
		arm_ = [on_limb(k, 'arm', t, turn) for t, turn in ((.20, .45), (.40, .58), (.60, .46), (.76, .55), (.88, .40))]
		growths(k, [(p, out + V(0, .1, .2), l, (.3, .3, .5)) for (p, out), l in zip(arm_, (.20, .13, .22, .15, .11))], ('upperarm.l', 'lowerarm.l'), mirror='only')
		growths(k, [((0, k.round_(z)[3] + k.round_(z)[2], z), (0, 1, .5), l, (0, .2, 1)) for z, l in ((nk - .10, .16), (ch + .10, .20), (ch - .02, .16), (hp + .10, .11))], ('chest', 'spine'))
		k.lock([(.17, -.18, .84), (.30, -.22, 1.10), (.30, -.02, 1.36), (.20, .14, 1.44)], .085, lambda c: (bone(c, '#b7a994'), c.lay('#3a2830', span(c.v, .3, 0) * .9)), share='horn', flat=.9)
	if now('laststand'):
		k.strap(lambda c: rags(c, '#b5a898', .035, 0), 1, .066, .030, share='bandage')
		shafts(k, [((-.10, k.yn + .11, ch + .14), (-.25, 1, .5), .24, .009), ((.12, k.yn + .11, ch + .02), (.3, 1, .1), .12, .009)])
	return done(k, [], clips.clawed(r))


def brickwork(c, on=None, tall=.052, wide=.105):
	"""Bricks of a kiln that has stood too long: no two alike, soot over all, some gone, a coal here and there behind them"""
	x, y = metres(c)
	k = full(c, on)
	clay(c, dict(freezing='#69544c', corrupted='#675b5f', laststand='#6d564b')[now()], .09, 0, .6, on)
	row = np.floor(y / tall)
	along = x / wide + .5 * np.mod(row, 2) + .06 * np.sin(row * 5)
	q = np.abs(np.mod(along, 1) - .5) * 2
	seam = np.maximum(span(q, .88, .96), span(np.abs(np.mod(y / tall, 1) - .5), .38, .46))
	each = np.mod(np.sin(row * 71.3 + np.floor(along) * 37.7) * 437.5, 1)
	c.lay('#855c4a', span(each, .55, .9) * .55 * k)
	c.lay('#4d4044', span(each, .40, .1) * .60 * k)
	c.lay('#9a8f86', span(each, .93, .95) * .5 * k)
	c.lay(SOOT, span(noise(x, y, .16, c.seed + 3, 4), .44, .74) * .72 * k)
	c.lay('#3a2d2f', seam * (.45 + .45 * span(noise(x, y, .08, c.seed + 11, 2), .35, .6)) * k)
	c.high = c.high - .006 * seam * k
	least = dict(freezing=.60, corrupted=.44, laststand=.52)[now()]
	alight = span(noise(x, y, .19, c.seed + 5, 2), least, least + .10)
	burns(c, span(seam, .7, 1) * alight * k, alight * np.exp(-(1 - seam) / .5) * .5 * k, pale=.5 if now('corrupted') else 1)


@person
def kilnback():
	"""A walking kiln, and the last warm place for a hundred miles: soldiers sleep against it. Brick clamped with iron, a blanket over its back, one chimney broken, coals behind the grate of its belly"""
	r0 = dict(shin=.33, thigh=.32, ankle=.13, hipwide=.190, shoulder=.40, collar=.16, upper=.36, fore=.36, hand=.215, foot=.28, toe=.11, head=.25, stoop=.16, crane=.10)
	k = Kin('kilnback', 1.55, 1.75, waist=1.35, chest=1.10, hips=1.20, belly=.05, neck=1.4, **r0)
	m, r = k.m, k.rig
	hp, ch, nk = k.hp, k.ch, k.nk

	def belly(c):
		brickwork(c)
		c.front((0, 0, 0), both=True)
		middle = ch + .015
		d = np.hypot(c.x / 1.12, c.y - middle) - .150
		inside = c.cover(d)
		c.lay('#2a1a1a', inside)
		# (a heap of coals, low now; the last night it is full again)
		heap = dict(freezing=ch - .03, corrupted=ch + .20, laststand=ch + .10)[now()]
		lumps = noise(c.x, c.y, .034, 7, 2)
		coals = inside * span(c.y - .05 * lumps, heap, heap - .05)
		c.lay('#4a2a24', coals)
		burns(c, coals * span(np.abs(lumps - .5), .13, .02), inside * span(c.y, middle + .15, middle - .14) * .9, .6)
		for x in (0, .062, .122):
			bent = x + (.018 * np.sin((c.y - middle) * 14) if now('laststand') else 0)
			bar = c.cover(np.abs(c.x - bent) - .012) * inside
			c.high = c.high * (1 - bar)
			iron(c, bar, '#443e42')
			c.glow = c.glow * (1 - bar)
			if c.shine is not None: c.shine = c.shine * (1 - bar)[..., None]
			c.high = c.high + .008 * bar
		ring = c.cover(np.abs(d - .022) - .026)
		c.high = c.high * (1 - ring)
		iron(c, ring, '#474145')
		c.high = c.high + .010 * ring
		studs(c, [(math.sin(a) * .172 * 1.12, middle + math.cos(a) * .172) for a in np.linspace(.2, math.pi - .2, 6)], .012, '#8c8480')
		c.lay(SOOT, np.exp(-np.maximum(d - .046, 0) / .05) * (d > .046) * span(c.y, middle - .05, middle + .15) * .8)
	k.trunk(belly, 1.6)

	def yoke(c):
		fired()(c)
		broken(c, [(-c.wide * .32, 0), (-c.wide * .27, c.tall * .4), (-c.wide * .33, c.tall)], .018, .5, 2)
		broken(c, [(c.wide * .10, 0), (c.wide * .16, c.tall * .6), (c.wide * .13, c.tall)], .014, 0, 2)
		if now('corrupted'): brand(c, -c.wide * .02, c.tall * .5, c.tall * .30)
	k.over(lambda u: nk + .0, lambda u: ch + .200 - .03 * np.cos(u * 14), lambda u, v: .035 + .03 * np.sin(v * math.pi), yoke, 9, 4, 1.4, .022)
	k.belt(hides(lambda c: studs(c, [(c.wide * a, c.tall / 2) for a in (-.3, -.1, .1, .3)], .017, '#8c8480')), high=.10, by=.030)
	k.robe(P, hp + .03, .34, (.36, .35), hides(lambda c: (drape(c, HIDE, 4, deep=.9), [patch(c, i, rgb(HIDE)) for i in (1, 3)], c.lay(SOOT, span(c.v, .4, 1.05) * .6))), hem=False, rip=.50, folds=5, name='apron', across=15, down=7, open_=.0)

	# (the kiln on its back, and its chimneys)
	cy = k.yn + .225
	kiln_ = trunk([(ch - .22, .16, .13, .13, cy - .05), (ch - .10, .270, .20, .22, cy - .02), (ch + .06, .315, .24, .27, cy), (ch + .22, .300, .22, .27, cy), (nk + .02, .245, .19, .23, cy + .01),
		(nk + .13, .165, .14, .16, cy + .02), (nk + .195, .090, .08, .09, cy + .03), (nk + .215, .012, .012, .012, cy + .03)], power=2.15)
	X, Y, Z = .150, cy + .02, nk + .02
	stack = tube([(X * 1.62, Y + .10, Z + .50), (X * 1.42, Y + .07, Z + .36), (X * 1.16, Y + .02, Z + .20), (X * .90, Y - .01, Z), (X * .85, Y - .01, Z - .10)],
		[(0, .088, .088), (.05, .094, .094), (.12, .086, .086), (.24, .066, .066), (.55, .080, .080), (.85, .115, .110), (1, .12, .12)])

	def shell(c):
		brickwork(c)
		c.flat()
		for q in (.19, .46, .80):
			band = np.exp(-((c.v - q - .010 * np.sin(c.u * 8)) / .014) ** 8)
			iron(c, band)
			c.high = c.high + .006 * band
		c.lay(SOOT, span(c.v, .25, .0) * .6)
	m.surf(m.meld(kiln_, [(even(k.torso.field), .10), (even(stack.field), .07)], off=(0, cy, None)), 13, [0, .03, .07, .13, .20, .29, .39, .50, .61, .72, .83, .92, 1], shell, 'chest', mirror=True,
		fine=1.1, off=(0, cy, None))

	def chimney(c):
		brickwork(c)
		c.flat()
		glazed(c, STONE, on=span(c.v, .30, .27))
		band = np.exp(-((c.v - .30) / .022) ** 8)
		iron(c, band)
		c.lay(PITCH, span(c.v + .06 * np.sin(c.u * 17), .16, .0) * .85)
	broke = .30 if now('laststand') else .13
	jag = lambda u: broke + (.10 if now('laststand') else .055) * ragged(u, 3)
	for side, top in (('l', lambda u: 0 * u), ('r', jag)):
		m.surf(m.meld(part_of(stack, v=(top, 1)), [(kiln_.field, .09)], loop=True), 12, [0, .05, .12, .24, .38, .55, .72, .86, 1], chimney, 'chest', mirror=SIDED[side], fine=1.1, share='chimney ' + side,
			both=True, inside=lambda c: (c.lay('#2c2022'), burns(c, span(c.v, .15, .5) * (0 if now('freezing') else 1), span(c.v, .0, .4))), rim=.022, rims='t')
	low = V(*stack.at(np.array(.48 if now('laststand') else .30)))
	for x in (1, -1):
		coal = lambda c: (c.lay('#3a2624'), burns(c, span(noise(*metres(c), .03, 4, 2), .42, .62), .5, .5))
		m.surf(lambda u, v, x=x: low * V(x, 1, 1) + np.stack([np.sin(np.asarray(u, 'f8') * math.tau) * np.asarray(v) * .07, np.cos(np.asarray(u, 'f8') * math.tau) * np.asarray(v) * .07, 0 * np.asarray(u, 'f8')], -1), 9,
			[.02, 1], coal, 'chest', fine=.6, share='coal', off=tuple(low * V(x, 1, 1) - V(0, 0, 1)))

	# (a blanket thrown over it, to keep the heat in; roped down)
	if not now('laststand'):
		def cover(c):
			felt(c, '#8a7a6c', 5, .8, 3)
			c.lay('#6d4038', span(np.abs(np.mod(c.v * 5, 1) - .5), .10, .06) * .55)
			frayed(c, .06)
		over = lambda u: ch + .02 - .06 * np.sin(u * 7) ** 2
		top = trunk([(ch - .20, .20, .16, .21, cy), (ch - .04, .318, .24, .275, cy), (ch + .10, .348, .265, .300, cy), (ch + .22, .336, .25, .300, cy), (nk + .02, .280, .215, .262, cy + .01),
			(nk + .13, .200, .165, .195, cy + .02), (nk + .195, .120, .105, .12, cy + .03), (nk + .235, .012, .012, .012, cy + .03)], power=2.15)
		high = lambda z: (nk + .235 - z) / (nk + .235 - ch + .20)
		m.surf(torn(part_of(top, (.42, 1), (.02, high(ch + .0))), .28, 5), 12, 9, cover, 'chest', mirror=True, both=True, fine=1.1, off=(0, cy, None))

	k.arm(lambda c: clay(c, None, .085, 1.0, joints=(.46, .54)), 1.95, slim=1.25, fine=1.0)
	bindings(k, 'arm', (.52, .80), lambda c: rags(c, LINEN, .055), 1.86, 4, .020, slim=1.3, share='bound')
	k.cuff(fired(lambda c: marks(c, 'fangs'), 'tb', .018), (.74, .99), 1.85, slim=1.3, by=.022, flare=.040, fine=1.2, rim=.018)
	k.fist(lambda c: bare(c, .060), 1.40)
	k.shoulder(owners(.085, .020), 1.62, low=lambda s: 1.06 - .14 * s ** 2 + .05 * np.sin(s * 11), up=.80, fine=1.6, rim=.030, team=True, one='l')
	if now('laststand'): bindings(k, 'arm', (.12, .40), lambda c: rags(c, '#c2b6a6', .060), 1.92, 3, .016, 'r', share='bandage')
	else: k.shoulder(owners(.085, .020), 1.62, low=lambda s: 1.00 - .22 * np.abs(s - .2) + .06 * np.sin(s * 13), up=.80, fine=1.6, rim=.030, team=True, one='r')
	k.leg(lambda c: clay(c, None, .085, .6, joints=(.46, .54)), 1.62, fine=.8)
	bindings(k, 'leg', (.50, .98), lambda c: rags(c, '#85766a', .060), 1.56, 5, .024, share='puttee')
	k.foot(lambda c: (rags(c, '#75665b', .06), c.lay(SOOT, span(c.v, .5, 1) * .5)), 1.75, long=1.0)

	hd = k.head(lambda c, hd: mask(c, hd, 'ogre', None, frown=1.3, thick=2.4, look='round', eye=.88, mouth=-1.6, age=.3), .262, lift=-.01, jaw=1.36,
		brow=2.0, cheek=1.1, nose=1.35, nosew=1.7, chin=1.5, neck=1.6, wide=1.12, box=2.7, jowl=1.12, gap=1.10, mouthw=1.1, mouthy=-.02, much=.85)
	def pot(c):
		glazed(c, '#4d464a')
		c.flat()
		broken(c, [(c.wide * .10, 0), (c.wide * .14, c.tall * .4), (c.wide * .06, c.tall)], .016, .4, 5)
		iron(c, span(c.edge('b'), .034, .030))
		studs(c, [(c.wide * a, c.tall - .016) for a in np.linspace(-.46, .46, 9)], .008, '#a29a96')
	k.cap(pot, [(0, .80), (.2, .72), (.32, .42), (.5, .24), (1, .10)], .11, 1.0, fine=1.2, both=True, inside=LINING)
	def tusk(c):
		glazed(c, '#a99b8b')
		c.lay('#5c342a', span(c.v, .30, .0) * .8)
		iron(c, np.exp(-((c.v - .30) / .05) ** 4))
	k.lock([(.20, -.30, .22), (.27, -.45, .20), (.29, -.50, .38), (.25, -.48, .56)], .075, tusk, share='tusk', flat=.9, mirror=False)
	k.lock([(-.20, -.30, .22), (-.27, -.45, .20), (-.29, -.50, .32)], .075, tusk, share='tusk', flat=.9, mirror=False, tip=.55)

	for i, t in enumerate((.72, -.72, 1.3)): sherds(k, 'names%d' % i, t, .30, .07, names=now('laststand'), weight=1.4)
	if now('freezing'):
		lip = [np.asarray(stack(np.array([u]), np.array([.06])), 'f8')[0] for u in (.05, .30, .55, .80)]
		icicles(k, [(p, l) for p, l in zip(lip, (.10, .06, .13, .08))], 'chest')
	if now('corrupted'):
		ribs(k, (ch - .02, ch + .11, ch + .22), .12, .050, .034)
		growths(k, [(on_limb(k, 'arm', t, .5)[0], (.5, .2, 1), l, (.3, .4, .3)) for t, l in ((.10, .30), (.17, .24), (.66, .18))], ('shoulder.l', 'upperarm.l'), .036, mirror=True)
		k.lock([(.22, -.22, .86), (.52, -.34, .98), (.64, -.44, 1.24), (.52, -.50, 1.52)], .13, lambda c: (bone(c, '#b7a994'), c.lay('#3a2830', span(c.v, .3, 0) * .9)), share='horn', flat=.9)
		pour = stack.at(np.array(.02))
		for dx, l in ((0, .42), (.05, .26), (-.04, .30)):
			m.surf(lock([tuple(pour + V(dx * .5, 0, -.08)), tuple(pour + V(dx + .04, .05, l * .5)), tuple(pour + V(dx * 1.6, .16, l))], .055, .8), 6, 5, burning_hair, 'chest', share='flame', mirror=dx == 0, fine=1.0)
	if now('laststand'):
		back_ = cy + .25
		shafts(k, [((.16, back_, ch + .16), (.25, 1, .55), .42, .014), ((-.10, back_, ch + .06), (-.2, 1, .30), .30, .012), ((-.20, back_ - .06, ch + .24), (-.5, .9, .7), .50, .014),
			((.30, k.yn - .16, ch + .20), (.5, -1, .4), .22, .012)])
		k.strap(lambda c: rags(c, '#c2b6a6', .045, 0), 1, .13, .060, share='bandage')
	return done(k, [('slag_maul', 'handslot.r'), ('kiln_tongs', 'handslot.l')], clips.brute(r))


@person
def emberwright():
	"""Who carries the fire from hearth to hearth, and there are few hearths left: a patched robe, a fur, a tall mask with soot run down it, a crown of clay flames that has gone out but for the tips"""
	k = Kin('emberwright', .98, 1.0, shoulder=.225)
	m, r = k.m, k.rig
	hp, ch, nk = k.hp, k.ch, k.nk
	gown = dict(freezing='#827b74', corrupted='#736c72', laststand='#7d736c')[now()]

	k.trunk(lambda c: (felt(c, gown, 3), c.front((0, 0, 0), both=True), stitches(c, [(.0, ch + .16), (.05, ch + .06), (.02, ch - .06), (.06, hp + .1)], '#b5a797')), 1.4)
	def robe(c):
		felt(c, gown, 6, .95, 4)
		c.lay('#4a3a38', span(c.v + .16 * (noise(*metres(c), .08, 5, 3) - .5), .60, 1.05) * .65)
		if now('corrupted'): brand(c, c.wide * .16, c.tall * .30, .060)
		# (scorched up from the foot, and holes that sparks have eaten in it)
		c.lay('#352a2c', span(c.v + .34 * (noise(*metres(c), .12, 8, 4) - .5), .74, .96) * .75)
		x, y = metres(c)
		hole = noise(x, y, .055, c.seed + 9, 2)
		c.lay('#2c2022', span(hole, .74, .78) * span(c.v, .2, .5) * .9)
		c.lay('#9a5a3a', np.exp(-((hole - .73) / .012) ** 2) * span(c.v, .2, .5) * .6)
		c.flat()
		frayed(c, .06)
	k.robe(P, hp + .07, .02, (.285, .280), robe, folds=6, fine=1.4, down=9, hem=False, rip=.30 if now('laststand') else .09)
	under = felts('#5f5250', 4)
	if now('laststand'): k.leg(under, 1.06, baggy=.2)

	# (the owner's colour: a shawl over the shoulders, and both hands dipped)
	def shawl(c):
		felt(c, TEAM, 5, .8, 2)
		for a, b, l in ((-.30, .62, .3), (.06, .70, -.2), (.34, .58, .1)): hand(c, c.wide * a, c.tall * b, .036, '#f2f2f2', .9, l)
		frayed(c, .04, '#4c4c4c')
	k.over(lambda u: nk + .02, lambda u: nk - .13 - .05 * np.exp(-(u / .22) ** 2) - .06 * ragged(u * 2.2, 2), lambda u, v: .026 + .040 * np.sin(np.clip(v, 0, 1) * 1.9) + .008 * np.sin(u * 21) * v, shawl, 14, 6, 1.5,
		.016, bones=('chest', 'neck', 'shoulder.l', 'upperarm.l'), both=True, team=True)
	mantle(k, pelt, pelt, nk + .060, .040, .055, .02, .090, .032, ('chest', 'neck', 'shoulder.l'), rows=2)
	k.over(lambda u: hp + .125, lambda u: hp - .005 - .03 * ragged(u * 2, 3), lambda u, v: .030 + .016 * np.sin(v * 9 + u * 6) ** 2, lambda c: (felt(c, '#a4a4a4', 0), [fold(c, [(0, q), (.5, q + .12), (1, q - .05)], .016, .9, '#a4a4a4') for q in (.2, .45, .7)]),
		12, 5, 1.4, .012, team=True, bones=('hips',))
	k.tail('sash.l', 'hips', [(.19, k.yn - .10, hp + .06), (.23, k.yn - .15, hp - .10), (.24, k.yn - .17, hp - .28), (.24, k.yn - .16, hp - .46)], .13, felts(TEAM, 2), team=True, rip=.35, front=(.8, -1, 0))
	k.arm(felts(gown, 0, foot=0), .98, (0, .6))
	k.sleeve(lambda c: (felt(c, gown, 5, .9, 2), c.lay(SOOT, span(c.v, .55, 1.0) * .5), c.flat(), frayed(c, .04)), .165, .074, 1.02, .06, inside=felts('#5a4844', 3))
	bindings(k, 'arm', (.62, .97), lambda c: rags(c, TEAM, .034), .96, 5, .010, team=True, share='bound')
	k.fist(lambda c: bare(c, .045), .95)
	k.foot(lambda c: rags(c, '#7c6c60', .045), .95, fine=.4)

	gap = [(.05, .60), (.16, .66), (.29, .62), (.32, .50), (.30, .30), (.20, .20), (.12, .30), (.10, .42), (.04, .47)] if now('laststand') else None
	hd = k.head(lambda c, hd: mask(c, hd, 'tears', gap, frown=-.2, thick=.55, look='narrow', eye=1.22, tilt=-.12, browhigh=.055, arch=.02, mouth=.3, full=(1.0, 1.1),
		shadow=.5), .262, nose=1.0, nosew=.72, jaw=.86, chin=.9, cheek=.6, wide=.97, tip=-.028, mouthy=-.018, mouthw=.62, temple=1.05, much=.85)
	hood = [(0, .90), (.13, .84), (.21, .55), (.29, .20), (.40, -.10), (.6, -.25), (1, -.3)]
	k.cap(lambda c: (felt(c, '#62544f', 3, .8, 1), c.flat(), frayed(c, .03)), hood, .13, 1.0, both=True, inside=LINING, back=.06)
	def tongue(c):
		glazed(c, '#75675f', bare=.72)
		c.lay('#3c3032', span(c.v, .30, .75) * .80)
		if now('freezing'): burns(c, span(c.v, .84, .98) * .9, span(c.v, .62, .95) * .6)
		if now('corrupted'): burns(c, span(c.v, .25, .80) * span(noise(c.u * 5, c.v * .9, .30, c.seed + 5, 3), .40, .64) * .70, span(c.v, .0, .4))
		if now('laststand'): burns(c, span(c.v, .55, .85), span(c.v, .3, .7))
	taller = 1.25 if now('corrupted') else 1.0
	crown = ((.0, -.34, .86, .0, .95, .10), (.13, -.30, .86, .10, .72, .085), (.24, -.20, .82, .26, .55, .075), (.31, -.06, .76, .40, .40, .06))
	for i, (x, y, z, dx, l, w) in enumerate(crown):
		for s in ((1, -1) if x else (1,)):
			# (some have been knocked off)
			lost = (i, s) in (((2, 1),) if now('freezing') else ((0, 1), (1, -1), (3, 1)) if now('laststand') else ())
			l_ = l * taller * (.38 if lost else 1)
			line = [(s * x, y, z), (s * (x + dx * .5 * (.4 if lost else 1)), y - .08, z + l_ * .35), (s * (x + dx * (.45 if lost else 1.0)), y - .02, z + l_ * .70), (s * (x + dx * (.5 if lost else .8)), y + .06, z + l_)]
			k.lock(line, w, tongue if not lost else fired(sides='b'), mirror=False, share='flamehorn' + (' lost' if lost else ''), flat=.6, fine=1.4, tip=.7 if lost else .05)
	k.tail('ribbon.l', 'head', [(.33, .02, .58), (.40, .12, .20), (.44, .22, -.50), (.44, .30, -1.5)], .075, felts('#8a7a6c', 1), heads=True, front=(1, 0, 0), mirror=True, curl=.014, rip=.35)

	low = k.beads(['#6a5f5e', '#8c4434', '#a2958a'], .17, .016, .078)
	k.pendant(low, lambda c: (iron(c), c.flat()), .044)
	k.book(1.15, '#5c4038', '#7d7672', mark=None)
	k.gourd(-1.2, .064, '#4a4042', '#7d7672', glow=FIRE[now()][1])
	sherds(k, 'masks', -.65, .34, names=now('laststand'))
	if now('corrupted'):
		growths(k, [((x, k.yn + .10, nk - .02), (x * 3.0, .5, .9), l, (x * -1.5, .2, 1)) for x, l in ((.12, .46), (.07, .32), (.17, .26))], 'chest', .030, mirror=True)
		growths(k, [(on_limb(k, 'arm', .92, .5)[0], (.2, -.2, 1), .12, (0, .3, .3))], ('lowerarm.l',), mirror=True)
	if now('laststand'):
		shafts(k, [((.10, k.yn + .14, ch + .10), (.3, 1, .4), .20, .010)])
	return done(k, [('ember_staff', 'handslot.r')], clips.caster(r))


def quills(k, name, line, feathers, stiff=.30, thick=.03):
	"""
	What is left of wings: single feathers of char along a line of bones (each side). `feathers`: (where along it, which way, how long, how wide, whether
	it is there on the left, on the right)
	"""
	q = curve(np.array(line, 'f8'), 10)
	step = np.concatenate([[0], np.linalg.norm(np.diff(q, axis=0), axis=1).cumsum()])
	step /= step[-1]
	at = lambda t: V(*(float(np.interp(t, step, q[:, i])) for i in range(3)))
	joints = [tuple(at(t)) for t in np.linspace(0, 1, 5)]
	bones = k.rig.chain(name + '.l', 'chest', joints, stiff=stiff, thick=thick)
	k.rig.chain(name + '.r', 'chest', [(-x, y, z) for x, y, z in joints], stiff=stiff, thick=thick)
	k.m.surf(tube([at(t) for t in np.linspace(0, 1, 9)], [(0, .040, .034), (.4, .032, .028), (1, .008, .008)]), 7, 10, lambda c: (clay(c, '#5d5050', .05, .8), c.lay(SOOT, .35)),
		tuple(bones) + ('chest',), mirror=True, share='wing bone', fine=1.0)
	for i, (t, way, long, wide, left, right) in enumerate(feathers):
		root, way = at(t), unit(V(*way))
		out = unit(V(root[0], .9, .25))
		line_ = [root - way * .02, root + way * long * .35 + out * .05 * long, root + way * long * .75 + out * .03 * long + V(0, 0, -.03 * long), root + way * long + V(0, .02, -.10 * long)]
		held = bones[min(int(t * len(bones)), len(bones) - 1)]
		for there, side in ((left, False), (right, 'only')):
			if there: k.m.surf(quill(line_, wide, out, i), 4, 12, plume, held, mirror=side, both=True, share='plume%d' % (i % 3), fine=1.5, rim=.008, off=tuple(root + way * long * .5 - out))


def quill(line, wide, front, seed):
	"""One feather: narrow at its root, its end burnt off crooked"""
	q = curve(np.array(line, 'f8'), 8)
	step = np.linspace(0, 1, len(q))
	at = lambda v: np.stack([np.interp(v, step, q[:, i]) for i in range(3)], -1)
	along = unit(q[-1] - q[0])
	across = unit(np.cross(along, front))
	out = unit(np.cross(across, along))
	def fn(u, v):
		s, v = np.asarray(u, 'f8') * 2 - 1, np.asarray(v, 'f8')
		# (burnt into along its edges, on one side deeper)
		eaten = .55 * np.exp(-((v - .42 - .09 * (seed % 3)) / .050) ** 2) * (s > 0) + .40 * np.exp(-((v - .72 + .06 * (seed % 2)) / .040) ** 2) * (s < 0)
		w = wide * np.interp(v, [0, .12, .42, .72, .90, 1], [.16, .55, 1, .72, .34, .05]) * (1 + .10 * np.sin(v * 17 + seed)) * (1 - eaten)
		reach = v * (1 - .10 * np.abs(s) * v - .05 * np.sin(s * 4 + seed) * v)
		return at(reach) + across * (s * w)[..., None] + out * (.10 * wide * (1 - s ** 2) * 2.2)[..., None]
	return fn


def plume(c):
	"""A feather of what burns: charred through, its shaft pale, its barbs clotted, an ember along its edge"""
	x, y = metres(c)
	side = np.abs(c.u - .5) * 2
	c.dull = 1.8
	dark, pale = dict(freezing=('#423c47', '#94857f'), corrupted=('#5a3c38', '#ffe0b0'), laststand=('#4a3c3c', '#9b8074'))[now()]
	c.lay(dark, 1)
	# (its barbs run up and out; they stick together in clumps, no two as wide)
	along_ = c.v * c.tall + side * c.wide * .55
	barb = noise(along_, 0 * along_ + np.sign(c.u - .5) * .3, .014, c.seed + 11, 2)
	c.lay(rgb(dark) * .62, span(barb, .52, .74) * .45)
	c.lay(np.minimum(rgb(dark) * 1.35 + .03, 1), span(barb, .44, .28) * .35 * span(side, 1.0, .2))
	clot = noise(x * 2.2, y * .5, .035, c.seed + 2, 3)
	c.lay(rgb(dark) * .42, span(clot, .56, .72) * .70)
	c.lay(rgb(dark) * .55, span(side, .72, 1.0) * .55)
	c.lay(pale, np.exp(-(side / .060) ** 2) * .55 * span(c.v, 1.0, .5))
	c.high = c.high + .003 * np.exp(-(side / .10) ** 2) + .0008 * barb
	end = c.v + .18 * (noise(x, y, .04, c.seed + 7, 3) - .5) + .10 * side
	if now('freezing'):
		c.lay('#3d3134', span(end, .70, .98) * .65)
		burns(c, np.exp(-((end - .985) / .030) ** 2) * .9 * span(noise(x, y, .06, c.seed + 9, 2), .40, .55))
	if now('corrupted'):
		heat = span(end + .5 * (noise(x * 2, y * .4, .030, c.seed + 9, 3) - .5), .56, 1.08) * (.25 + .75 * span(barb, .56, .40))
		burns(c, heat * .55, .5 * span(end, .1, .7))
		# (a deep fire at the edges, not a white one)
		c.lay('#d2601c', span(heat, .10, .50) * .70)
	if now('laststand'):
		c.lay('#34292b', span(end, .55, .90) * .75)
		burns(c, np.exp(-((end - .90) / .050) ** 2) * span(noise(x, y, .06, c.seed + 9, 2), .34, .50), span(end, .6, .9) * .4)


def ashkas_mane(k, hair, end):
	"""
	Her hair, long and combed back by the heat of what she stands before: ribbons of single hairs in three layers over the close cap, on chains
	of their own (`mane*`, `tress*`) that the client swings by itself (`hangs` in `src/looks.ts`). Its ends have burnt, and some still do. Gives
	back the two chains before her ears, by the side
	"""
	r = k.rig
	# where it hangs, from behind the one ear round to the other: each a line down, in heads
	lines = [[(-.35, .14, .70), (-.52, .38, .48), (-.66, .64, .20), (-.76, .86, -.14)],
		[(-.24, .36, .74), (-.36, .66, .48), (-.44, .94, .12), (-.48, 1.12, -.32), (-.48, 1.22, -.80)],
		[(0, .42, .72), (0, .74, .44), (0, 1.02, .08), (0, 1.22, -.38), (0, 1.32, -.88)]]
	lines += [[(-x, y, z) for x, y, z in line] for line in (lines[1], lines[0])]
	chains = [r.chain('mane%d' % i, 'head', [k.H(*p) for p in line], stiff=.16, thick=.03, hang=.35) for i, line in enumerate(lines)]
	fronts = {s: r.chain('tress%d' % i, 'head', [k.H(s * x, y, z) for x, y, z in ((.285, -.09, .62), (.33, -.14, .34), (.31, -.20, .06), (.28, -.27, -.24))], stiff=.16, thick=.02, hang=.35) for i, s in enumerate((1, -1))}
	if k.m.dry: return fronts

	def guide(t, s):
		"""Where the mane lies `t` (-1 the right ear, 1 the left) and `s` of the way down"""
		at = (t + 1) * 2; i = min(int(at), 3)
		down = lambda line: np.array([np.interp(s * (len(line) - 1), range(len(line)), [p[n] for p in line]) for n in range(3)])
		return mix(down(lines[i]), down(lines[i + 1]), at - i)

	def goes(t, froms):
		"""Which joints go with a hair at `t`, from the head at `froms` of its length on"""
		at = (t + 1) * 2; i = min(int(at), 3); f = at - i
		table = [(0, {'head': 1}), (froms, {'head': 1})]
		for step in range(1, 9):
			much = {}
			for names, share in ((chains[i], 1 - f), (chains[i + 1], f)):
				# (a joint has the most say in the middle of its link)
				link = step / 8 * len(names) - .5; low = int(math.floor(link))
				for j, w in ((low, 1 - (link - low)), (low + 1, link - low)):
					name = 'head' if j < 0 else names[min(j, len(names) - 1)]
					much[name] = much.get(name, 0) + w * share
			table.append((froms + (1 - froms) * step / 8, much))
		return Along(table)

	dark, pale = dict(freezing=('#45372f', '#a88b72'), corrupted=('#6a3226', '#d98a4c'), laststand=('#43353a', '#94806f'))[now()]
	ember = dict(freezing=.40, corrupted=1.0, laststand=.75)[now()]
	def glow(seed):
		def lay(c, tip):
			x, y = metres(c)
			some = span(noise(c.u * 6, c.v * 1.2, 1.0, seed + 3, 2), .62 - .30 * ember, .80 - .30 * ember)
			c.lay('#2a2023', span(tip, .62, .95) * .6)
			burns(c, span(tip, 1 - .30 * ember, 1.0) * some, span(tip, .80 - .35 * ember, 1.0) * some * .6)
		return lay
	paints = [hair.wisps(dark, pale, 16 + i % 3 * 3, glow(i), i, full=(.50, .40, .34, .46, .28)[i], thin=(.036, .032, .030, .034, .027)[i]) for i in range(5)]
	wind = np.random.RandomState(8)
	hairline = np.array(hair.line, 'f8')

	def stands(t, tall, wide, card):
		"""What the demons gave: it stands over her like the fire of a kiln, and leans back only at its tips"""
		a = t * .46
		edge = float(np.interp(abs(a), hairline[:, 0], hairline[:, 1]))
		x, back, sway = t * .30, wind.uniform(-.05, .30), wind.uniform(-.09, .09)
		path = [(a, edge + .02, .004), free(x * .95, back - .10, .98 - .14 * t * t), free(x * 1.15 + sway * .4, back + tall * .10, .98 + tall * .45), free(x * 1.25 - sway, back + tall * .28, .98 + tall * .80), free(x * 1.1 + sway, back + tall * .55, .98 + tall)]
		first = chains[2][0]
		hair.ribbon(path, wide, Along([(0, {'head': 1}), (.45, {'head': 1}), (1, {'head': .45, first: .55})]), paints[card], 'strands %d' % card, lines=9, roll=wind.uniform(-.6, .6))

	def lay(t, high, lift, long, wide, card, roll=0.0, over=False):
		"""One ribbon: from the scalp at `high` (or, `over`, from her hairline and across her crown) down the mane at `t`"""
		if over:
			a = t * .46
			edge = float(np.interp(abs(a), hairline[:, 0], hairline[:, 1]))
			rise = (.045 + lift * 1.1) * (1 - .35 * t * t) * wind.uniform(.6, 1.7)
			path = [(a, edge + .030, .004), (a, min(edge + .085, .97), .030 + rise * .55), free(t * .33, .02, .98 + rise - .20 * t * t), free(t * .43, .30, .90 + rise * 1.2 - .16 * t * t)]
			froms = .42
		else:
			a = math.copysign(1 - abs(t) * .56, t or 1)
			path = [(a, high, .004), (a, high - .08, lift)]
			froms = .16
		out = np.array((t * .5, .8, .10)) * lift
		sway = wind.uniform(-.10, .10)
		for s in (.22, .45, .72, 1.0):
			path.append(guide(t, s * long) + out * (1 + s * .6) + np.array((sway * s * 1.6 + wind.uniform(-.03, .03), wind.uniform(-.03, .03), wind.uniform(-.03, .03))))
		hair.ribbon(path, wide, goes(t, froms), paints[card], 'strands %d' % card, lines=14 if over else 9, roll=roll)

	burnt = lambda n: end and n % 5 in (0, 3)
	for row, (many, high, lift, long, wide) in enumerate(((12, .46, .016, .86, .100), (13, .62, .034, .96, .095), (12, .78, .050, .92, .090))):
		for i in range(many):
			t = np.clip((i + .5 * (row % 2)) / (many - 1) * 2 - 1 + wind.uniform(-.04, .04), -1, 1)
			lay(t, high, lift, long * wind.uniform(.66, 1.10) * (.62 if burnt(i + row) else 1), wide * wind.uniform(.85, 1.15), (i * 2 + row) % 5, wind.uniform(-.35, .35))
	for row, (many, lift, long) in enumerate(((14, .024, 1.0), (13, .048, .86), (11, .072, .66))):
		for i in range(many):
			t = np.clip((i + .5 * (row % 2)) / (many - .5) * 2.1 - 1.05 + wind.uniform(-.04, .04), -1, 1)
			lay(t, 0, lift + wind.uniform(0, .02), long * wind.uniform(.66, 1.12) * (.55 if burnt(i + row) else 1), .080 * wind.uniform(.70, 1.20), (i * 3 + row) % 5, wind.uniform(-.45, .45), over=True)
	if now('corrupted'):
		for i in range(34):
			t = np.clip((i * .618) % 1 * 2 - 1, -.96, .96)
			stands(t, wind.uniform(.42, .92) * (1 - .45 * t * t), .075 * wind.uniform(.75, 1.2), i % 5)
	# (a few that got loose before her ears)
	for s in (1, -1):
		names = fronts[s]
		for i in range(4):
			x, w = .285 + .012 * i, wind.uniform(.7, 1.1)
			low = wind.uniform(-.30, .05)
			table = [(0, {'head': 1}), (.22, {'head': 1}), (.45, {names[0]: 1}), (.70, {names[1]: 1}), (.95, {names[2]: 1}), (1, {names[2]: 1})]
			hair.ribbon([free(s * (x - .02), -.10 + .05 * i, .80), free(s * (x + .035), -.12 + .05 * i, .58), free(s * (x + .060), -.15 + .04 * i, .30), free(s * (x + .035), -.20 + .04 * i, low + .16), free(s * x, -.23 + .05 * i, low)],
				.050 * w, Along(table), paints[4 - i % 2], 'strands %d' % (4 - i % 2), lines=7, roll=s * .3)
	return fronts


@person
def cinderhart():
	"""Ashka, mother of her people, who will do anything at all to keep them warm: wings burnt to the quill, a fur, a cloak with the hands of children on it, a breastplate that was broken and clamped shut over what still burns"""
	k = Kin('cinderhart', 1.02, 1.04, True, ankle=.11, shin=.44, thigh=.44, shoulder=.228, upper=.30, fore=.275, hand=.152, foot=.205, head=.262, size=HERO)
	m, r = k.m, k.rig
	hp, ch, nk = k.hp, k.ch, k.nk
	hung = k.strings('tails', hp + .05, .26, sides='lr')
	end = now('laststand')

	def under(c):
		clay(c, None, .055)
		c.front((0, 0, 0), both=True)
		low_ = c.cover(c.y - hp - .02)
		c.lay('#5f524e', low_)
		c.lay('#453a39', low_ * span(noise(*metres(c), .05, 3, 3), .45, .7) * .7)
	k.trunk(under, .8)
	heart = ch + .07

	def cuirass(c):
		glazed(c, '#3d383d', '#6a4436', bare=.62)
		c.front((0, 0, 0), both=True)
		for a, b, e in (((.030, heart + .13), (.10, heart + .10), (.165, heart + .11)), ((.028, heart - .12), (.09, heart - .15), (.15, heart - .13))):
			fold(c, [a, b, e], .018, .8, '#4a4145')
		# (broken from the shoulder to the belt, and what is inside shows)
		fire = dict(freezing=.75, corrupted=1.0, laststand=1.0)[now()]
		lines = ([(.13, nk), (.09, heart + .09), (.035, heart + .02), (.050, heart - .08), (.015, heart - .17), (.03, hp + .06)], [(.035, heart + .02), (.10, heart - .02), (.17, heart - .01)])
		broken(c, lines[0], .034 if end else .020, fire, 0 if end else 7)
		broken(c, lines[1], .015, fire * .8, 3)
		burns(c, span(np.hypot(c.x / .8, (c.y - heart) / 1.7) + .030 * (noise(c.x, c.y, .030, 3, 3) - .5), .026, .008) * fire, np.exp(-(np.hypot(c.x, c.y - heart) / .075) ** 2) * fire * .9, .3)
		if now('corrupted'): brand(c, .0, heart - .20, .050)
		c.flat()
		chipped(c, 'tb', .016)
	k.over(lambda u: nk - .075 + .04 * np.clip(u * 2, 0, 1) - .035 * np.exp(-((u - .20) / .10) ** 2) - .015 * ragged(u * 2, 3), lambda u: hp + .115 - .05 * np.exp(-(u / .2) ** 2) + (.08 * ragged(u * 2, 1) if end else .02 * ragged(u * 3, 1)),
		lambda u, v: .014 + .012 * np.sin(v * math.pi) * (u < .6), cuirass, 11, 9, 2.0, .018)
	k.belt(hides(lambda c: (stitches(c, [(-c.wide * .5, c.tall * .22), (c.wide * .5, c.tall * .22)], '#a89880'), iron(c, c.cover(np.abs(np.abs(c.x) - c.wide * .47) - .020)))), high=.085, by=.026)

	# (hide at her sides)
	def tails(c):
		hide(c, '#6d5145')
		drape(c, '#6d5145', 3, deep=.85)
		patch(c, 1, rgb(HIDE))
		c.lay(SOOT, span(c.v, .45, 1.05) * .5)
		c.flat()
		frayed(c, .05)
	# (and under it all a short skirt of felt, burnt away at its foot)
	def fauld(c):
		felt(c, '#4f4644', 5, .9, 2)
		c.lay(SOOT, span(c.v, .5, 1.05) * .5)
		frayed(c, .05)
	k.robe(P, hp + .04, hp - .27, (.250, .205), fauld, folds=6, fold_=.020, hem=False, rip=.42 if not end else .70, name='fauld', open_=.0, across=9, down=6, till=.62)
	side_ = tuple(hung['l'])
	k.flap(P, math.pi * .5, 1.05, .36, side_, tails, team=False, hem=False, rip=.24, name='side l', fine=1.2, across=8)
	k.flap(P, -math.pi * .5, 1.05, .40, tuple(hung['r']), tails, team=False, hem=False, rip=.30 if not end else .55, name='side r', fine=1.2, across=8)
	plate_ = fired(lambda c: marks(c), 'lrb', .014, '#4b4448')
	k.hip(plate_, 1.0, .34, .175, lambda s: 1.10 - .26 * s ** 2 + .05 * np.sin(s * 9), share='tas')
	k.hip(plate_, 1.62, .26, .170, lambda s: 1.10 - .26 * s ** 2 + .05 * np.sin(s * 8 + 1), share='tas')

	# (one arm in plate, the other bound in her people's rags)
	k.arm(lambda c: clay(c, None, .046, joints=(.46, .54)), 1.0, fine=1.3)
	k.cuff(fired(lambda c: marks(c, 'bands'), 'tb', .014, '#4b4448'), (.50, .98), 1.0, by=.013, flare=.034, end=.006, fine=1.6)
	bindings(k, 'arm', (.16, .47), lambda c: rags(c, TEAM, .030), 1.0, 4, .012, 'both' if not end else 'l', team=True, share='bound', fine=1.5)
	if end: bindings(k, 'arm', (.10, .49), lambda c: (rags(c, '#c2b6a6', .032), c.lay(DRIED, span(noise(*metres(c), .07, 5, 3), .50, .66) * .8)), 1.0, 5, .013, 'r', share='bandage')
	k.fist(lambda c: bare(c, .040), .97)
	k.shoulder(owners(.060, .016), 1.18, low=lambda s: 1.22 - .36 * np.abs(s) ** 1.3 + .05 * np.sin(s * 9), up=1.14, fine=2.2, wide=(.12, .24, .28, .20), team=True, one='l', rim=.022)
	if not end:
		k.shoulder(fired(lambda c: broken(c, [(-c.wide * .2, 0), (-c.wide * .1, c.tall * .5), (-c.wide * .22, c.tall)], .016, .6, 3), 'lrtb', .018, '#464045'), 1.12, low=lambda s: 1.02 - .30 * np.abs(s - .3) + .06 * np.sin(s * 12), up=1.10,
			fine=2.0, wide=(.12, .24, .28, .20), one='r', rim=.020)

	k.leg(felts('#695c5a', 0, foot=0), 1.04, (0, .6))
	k.greave(fired(lambda c: broken(c, [(c.wide * .06, 0), (c.wide * .12, c.tall * .5), (c.wide * .04, c.tall)], .012, .5, 3), 'tb', .014, '#4b4448'), size=1.05, by=.013, top=.026, fine=1.5)
	bindings(k, 'leg', (.24, .47), lambda c: rags(c, LINEN, .040), 1.05, 4, .012, share='puttee')
	k.knee(fired(sides='lrtb', chips=.012, tone='#4b4448'), .145, .11, .115)
	k.foot(lambda c: (setattr(c, 'dull', 2.0), hide(c, '#5f473d'), c.flat(), iron(c, span(c.v, .74, .77)), c.lay(SOOT, span(c.v, .4, .7) * .4)), 1.04)

	# ---- her head
	hd, hair = hero(k, .248)
	hair.roots(.034, paint=lambda c: strands(c, *(dict(corrupted=('#5a2c22', '#b8703e')).get(now()) or ('#45372f', '#a58a74')), 30))
	plaits = ashkas_mane(k, hair, end)
	# (two thin plaits before her ears, tied with a rag: somebody small did them)
	for s in (1, -1):
		hair.lock([free(s * .275, -.10, .66), free(s * .325, -.14, .40), free(s * .30, -.20, .10), free(s * .27, -.27, -.22)], .040, flat=.8, tip=.5, lines=8, share='plait', bones=tuple(plaits[s]) + ('head',), paint=lambda c: (strands(c, '#4a3b34', '#b89a80', 7),
			c.lay('#2f2428', span(np.sin(c.v * 46 + np.abs(c.u - .5) * 6), .35, .9) * .7), c.lay('#a99c90', span(np.abs(c.v - .86), .05, .03)), burns(c, span(c.v, .93, 1) * .8)))

	# ---- fur, cloak, wings
	mantle(k, pelt, pelt, nk + .010, .055, .050, .03, .105, .036, ('chest', 'neck', 'shoulder.l'), front=.9, rows=2)
	def cloak(c):
		felt(c, '#8c8c8c', 5, .95, 0)
		x, y = c.wide, c.tall
		for a, b, size, l, left in ((-.34, .30, 0.081, .2, 0), (-.12, .38, 0.070, -.3, 1), (.20, .30, 0.076, .3, 0), (.36, .46, 0.068, -.2, 1), (.04, .54, 0.100, .1, 0), (-.28, .60, 0.068, .4, 1), (.26, .66, 0.078, -.4, 0), (-.08, .74, 0.062, .2, 1)):
			hand(c, x * a, y * b, size, '#ffffff', 1.0, l, bool(left))
		c.lay('#4c4c4c', span(c.v + .18 * (noise(*metres(c), .08, 5, 3) - .5), .70, 1.05) * .75)
		frayed(c, .08, '#4c4c4c')
	k.cape(P, .16, (.21, .43), (.205, .43), cloak, top=nk - .06, trimmed=False, rip=.52 if end else .22, down=11, across=8, inside=felts('#5d4d4a', 4), whole=True)

	y = k.yn
	up = now('corrupted')
	arc = [(.07, y + .15, nk - .10), (.24, y + .27, nk + .16), (.42, y + .32, nk + .22), (.56, y + .33, nk + .02)]
	low = [(.06, y + .16, nk - .22), (.22, y + .27, nk - .14), (.36, y + .32, nk - .20), (.46, y + .34, nk - .38)]
	def spread(many, long, first, last, seed, gone=()):
		out, wind_ = [], np.random.RandomState(seed)
		for i in range(many):
			t = i / (many - 1)
			lie = unit(mix(V(*first), V(*last), t) + V(wind_.uniform(-.10, .10), wind_.uniform(-.05, .15), wind_.uniform(-.06, .06)))
			out.append((.22 + .76 * t, lie, long * (.72 + .42 * math.sin(t * math.pi * .8)) * wind_.uniform(.80, 1.12), .068 + .022 * math.sin(t * math.pi), i not in gone, i not in gone))
		return out
	if up:
		tall, second = spread(8, .76, (.10, .30, 1.0), (1.0, .35, .30), 5), spread(6, .54, (.45, .5, .5), (1.0, .4, -.45), 6)
	else:
		tall, second = spread(7, .70, (.10, .60, -.8), (1.0, .42, -.62), 5, (3,)), spread(5, .52, (.12, .62, -.9), (.95, .45, -.85), 6, (2,))
	# (one in three was broken off, and not the same ones on both sides)
	short = lambda l, i, every: l * (.48 if i % 3 == every else 1)
	tall = [(t, w, short(l, i, 1), d, le and i != 5, ri and i != 2) for i, (t, w, l, d, le, ri) in enumerate(tall)]
	if end:
		tall = [(t, w, short(l, i, 2) * .9, d, i in (0, 2, 6), i == 1) for i, (t, w, l, d, _, _) in enumerate(tall)]
		second = [(t, w, l * .8, d, i in (1, 4), False) for i, (t, w, l, d, _, _) in enumerate(second)]
	quills(k, 'blaze', arc, tall, .36)
	quills(k, 'blaze2', low, second, .26)

	sherds(k, 'hearts', .85, .32, .10, names=end, weight=1.4)
	sherds(k, 'hearts2', -.85, .30, .10, names=end, weight=1.4)
	k.pouch(-1.3, .055, '#5b463c', '#7d7672')
	if now('freezing'):
		at_ = [on_limb(k, 'arm', t, .02, .03)[0] for t in (.80, .92)]
		icicles(k, [(p, l) for p, l in zip(at_, (.06, .09))], ('lowerarm.l',))
	if up:
		ribs(k, (ch - .03, ch + .06, ch + .15), .16, .034, .020)
		growths(k, [(on_limb(k, 'arm', t, .5)[0], (.7, .3, .8), l, (0, .5, .5)) for t, l in ((.55, .15), (.68, .22), (.80, .16))], ('lowerarm.l',), .020, mirror=True)
		for s in (1, -1):
			hair.lock([free(s * .21, -.20, .84), free(s * .36, -.24, 1.02), free(s * .43, -.12, 1.26), free(s * .34, .02, 1.46)], .050, flat=.95, tip=.05, lines=8, sides=7, share='horn', bones=('head',),
				paint=lambda c: (bone(c, '#b7a994'), c.lay('#3a2830', span(c.v, .35, 0) * .9), c.lay('#6a5648', span(np.sin(c.v * 60), .5, 1) * .5)))
	if end:
		# (a wound at the shoulder that had the plate: bound thickly, bled through)
		k.shoulder(lambda c: (rags(c, '#cfc4b4', .050), c.lay(DRIED, bump(c.u, c.v, .55, .45, .22, .26) * span(noise(*metres(c), .06, 9, 3), .30, .50) * .9)), 1.04, low=lambda s: 1.10 - .22 * s ** 2, up=1.05, fine=1.8, one='r', rim=.018)
		k.strap(lambda c: rags(c, '#c2b6a6', .040, 0), 1, .090, .052, share='bandage')
		shafts(k, [((-.12, y + .13, ch + .12), (-.3, 1, .5), .24, .009), ((.16, k.yn - .10, ch - .02), (.6, -1, .3), .10, .009)])
	return done(k, [('ember_brand', 'handslot.r')], 
		# (the blade low and out to her right while she stands: it is as long as she is, and would hide her)
		clips.two_handed(r, rh=(.20, .40, -.62), rw=(.74, .50, -.45)))


@person
def slagbarrel():
	"""Two barrels of fired clay and not much left to put in them: a sapper's coat with the stuffing coming out, goggles one glass of which is gone, a keg on his back he sleeps an arm's length from"""
	k = Kin('slagbarrel', 1.10, 1.14, belly=.035, waist=1.14, shoulder=.255, neck=1.1)
	m, r = k.m, k.rig
	hp, ch, nk = k.hp, k.ch, k.nk
	COAT = dict(freezing='#6b4b40', corrupted='#5c4850', laststand='#684a40')[now()]

	def coat(c):
		hide(c, COAT)
		c.front((0, 0, 0), both=True)
		# (quilted, and torn: the wool shows)
		x, y = c.x, c.y
		for s in (1, -1):
			seam = (x + s * y) / .105 + .22 * (noise(x, y, .10, 9 + s, 2) - .5)
			q = np.abs(np.mod(seam, 1) - .5)
			c.lay(rgb(COAT) * .62, span(q, .045, .010) * .50 * span(noise(x, y, .07, 12 + s, 2), .34, .52))
			c.high = c.high - .004 * span(q, .08, .0)
		wool = span(noise(*metres(c), .085, 6, 4, .6), .64, .68)
		c.lay('#a1968a', wool)
		c.lay('#5f544c', wool * span(noise(*metres(c), .018, 7, 2), .5, .7) * .7)
		c.high = c.high + .004 * wool
		c.line([(0, nk), (0, hp)], .012, '#2c2020', .002, .9, smooth=0)
		for z in np.linspace(hp + .10, ch + .16, 5): c.line([(0, z), (.055, z + .012)], .010, '#a89880', 0, .8, smooth=0)
	k.trunk(coat, 1.4)
	def tails(c):
		hide(c, COAT)
		drape(c, COAT, 4, deep=.85)
		[patch(c, i, rgb(COAT)) for i in (0, 2, 3)]
		c.lay(SOOT, span(c.v, .45, 1.05) * .6)
		c.flat()
		frayed(c, .05)
	k.robe(P, hp + .06, .36, (.325, .325), tails, folds=5, open_=.0, name='coat', hem=False, rip=.30, across=12, down=7)
	k.belt(hides(lambda c: iron(c, c.cover(np.abs(np.abs(c.x) - c.wide * .46) - .024))), high=.080, by=.026)

	def shells(c):
		hide(c, '#4c3a32')
		c.flat()
		for i, q in enumerate(np.linspace(.07, .93, 9)):
			y = c.tall * q
			d = np.maximum(np.abs(c.y - y) - .013, np.abs(c.x) - .030)
			on = c.cover(d)
			c.lay('#201614', np.exp(-np.maximum(d, 0) / .006) * .8)
			# (some loops are empty)
			if i in (2, 5, 6):
				c.lay('#33272a', on)
				continue
			glazed(c, '#8b7f75', on=on, bare=.7)
			iron(c, on * span(c.x, -.012, -.016))
			c.high = c.high + .010 * on * np.sqrt(np.clip(1 - ((c.y - y) / .014) ** 2, 0, 1))
	bandolier(k, shells, .085, .018)

	k.arm(lambda c: (hide(c, COAT), creases(c, (.12, .24, .36, .5, .62), COAT), patch(c, 1, rgb(COAT))), 1.10, (0, .72))
	bindings(k, 'arm', (.30, .60), lambda c: rags(c, TEAM, .036), 1.12, 4, .014, 'r', team=True, share='bound')
	k.cuff(fired(lambda c: marks(c, 'bands'), 'tb', .014, '#85796f'), (.62, .98), 1.06, flare=.024, by=.014, rim=.014)
	k.fist(lambda c: (hide(c, '#5b443a'), knuckles(c)), 1.16)
	k.leg(felts('#5f5450', 0, foot=0), 1.10, (0, .7), .16)
	bindings(k, 'leg', (.54, .99), lambda c: rags(c, LINEN, .044), 1.05, 6, .015, share='puttee')
	k.foot(lambda c: (hide(c, '#54403a'), c.flat(), iron(c, span(c.v, .72, .75)), c.lay(SOOT, span(c.v, .4, .7) * .5)), 1.18)
	k.shoulder(owners(.055, .016), 1.02, low=lambda s: 1.10 - .24 * s ** 2 + .05 * np.sin(s * 10), one='r', team=True, rim=.020)
	if not now('laststand'): mantle(k, pelt, pelt, nk + .045, .070, .045, .03, .085, .030, ('chest', 'neck', 'shoulder.l'))

	skin_ = FLESH[now()][0]
	def face(c, hd):
		draw(c, hd, skin_, '#a4553c', '#33231f', '#3a2c2a', FIRE[now()][1], '#6e4438', glow=True, age=.9, frown=.7, thick=1.0, hollow=1.0, stubble=.9, stubbled='#3f3233', look='narrow')
		hd.on(c)
		c.lay('#33282a', span(c.y, .62, .52) * span(c.y, .38, .46) * .6)
		x, y = metres(c)
		d, _ = shards(x, y, .050, 6)
		edge = span(np.abs(c.x), .08, .22)
		c.lay('#2c1c1a', span(d, .0030, .0010) * (.25 + .6 * edge))
		burns(c, span(d, .0022, .0006) * edge * span(noise(x, y, .09, 3, 2), .54, .64), 0)
	hd = k.head(face, .268, nose=1.4, nosew=1.85, jaw=1.24, wide=1.08, cheek=1.1, chin=1.4, jowl=1.05, box=2.6, tip=-.012, neck=1.2)
	k.ears(skin_, size=1.15)
	def burnt(c):
		"""Singed by his own work, whatever has become of the rest of him: short, frizzled, brown at the ends, one or two of them still smoking"""
		strands(c, '#5a4540', '#9a8577', 24, deep=.8)
		c.lay('#3a2b2b', span(c.v + .16 * (noise(c.u * 7, c.v * 2, .5, c.seed + 3, 2) - .5), .50, .85) * .65)
		burns(c, span(c.v + .14 * (noise(c.u * 9, c.v * 3, 1.0, c.seed + 4, 2) - .5), .95, 1.03) * .6, span(c.v, .88, 1.0) * .25)
	k.lock([(.012, -.40, .268), (.13, -.44, .262), (.28, -.38, .225), (.40, -.26, .24), (.43, -.20, .16)], .085, burnt, share='tache', flat=.7, lines=8, fine=1.4)
	k.lock([(0, -.40, .13), (.03, -.46, .02), (.02, -.45, -.14)], .10, burnt, share='goatee', flat=.7)
	# (goggles: a strap about the head, iron rings, one glass)
	k.cap(lambda c: hide(c, '#3f302b'), [(0, .455), (.3, .46), (1, .42)], .030, .60, vs=(.86, 1), fine=.8, rims='tb')
	ex, ey = .150, hd.mine[5]
	p = hd(ex, ey)
	d = unit(V(.20, -1, .0))
	o = V(p.x, p.y, p.z)
	m.surf(tube([tuple(o + d * -.012), tuple(o + d * .016), tuple(o + d * .030)], [(0, .034, .036), (.6, .037, .039), (1, .031, .033)], front=(0, 0, 1)), 12, [0, .3, .65, 1], iron, 'head', mirror=True, fine=1.6, share='ring')
	for side in (1, -1):
		at, out = o * V(side, 1, 1), d * V(side, 1, 1)
		X = unit(np.cross(V(0, 0, 1), out))
		disc = lambda u, v, at=at, out=out, X=X: at + out * (.026 + .007 * np.cos(np.asarray(v) * 1.5))[..., None] + X * (np.sin(np.asarray(u) * math.tau) * np.asarray(v) * .031)[..., None] + V(0, 0, 1) * (np.cos(np.asarray(u) * math.tau) * np.asarray(v) * .033)[..., None]
		def glass(c, side=side):
			if side < 0:
				# (knocked out: only an eye in the dark)
				c.lay('#2a1e1e', 1)
				burns(c, span(c.v, .42, .20), span(c.v, .7, .3) * .5, .3)
				return
			c.lay('#7d4a2c', 1)
			c.lay('#c98a4a', span(c.v, .75, .1) * .8)
			c.lay('#e8dccb', bump(c.u, c.v, .88, .6, .06, .2) * .9)
			c.line([(-.02, .0), (.0, .015), (.02, .03)], .002, '#2a1c1a', 0, .9)
		m.surf(disc, 12, 2, glass, 'head', fine=1.6, off=tuple(at - out))
	def scarf_(c):
		felt(c, '#a4a4a4', 0)
		for q in (.2, .4, .6, .8): fold(c, [(0, q), (.5, q + .10), (1, q - .05)], .012, .8, '#a4a4a4')
	k.cap(scarf_, [(0, .76), (.2, .74), (.32, .60), (1, .42)], .075, 1.03, fine=1.4, team=True)
	k.tail('knot.b', 'head', [(-.10, .44, .50), (-.14, .62, .36), (-.18, .74, .02), (-.20, .80, -.42)], .080, felts(TEAM, 2), team=True, heads=True, front=(0, 1, 0), rip=.35)
	k.tail('knot.c', 'head', [(-.06, .44, .50), (-.02, .66, .40), (.02, .80, .12), (.04, .86, -.20)], .070, felts(TEAM, 2), team=True, heads=True, front=(0, 1, 0), rip=.30)

	# (the keg)
	o = V(0, k.yn + k.round_(ch + .04)[2] + .19, ch + .04)
	a = unit(V(1, 0, .12))
	def keg(c):
		wood(c, '#654a3c')
		c.lay('#2f2422', np.exp(-((np.mod(c.u * 14, 1) - .5) / .05) ** 2) * .8)
		c.lay(SOOT, span(noise(*metres(c), .12, 4, 4), .45, .75) * .6)
		for q in (.12, .32, .68, .88): iron(c, np.exp(-((c.v - q) / .030) ** 8))
		c.mask = span(noise(*metres(c), .05, 8, 3), .34, .52)
		c.lay('#8c4434', c.cover(np.abs(np.hypot((np.mod(c.u * 3, 1) - .5) * c.wide / 3, (c.v - .5) * c.tall) - .042) - .012) * .9)
		c.mask = 1.0
	trinkets.turned(k, o - a * .27, [(0, .001), (.004, .135), (.02, .150), (.14, .180), (.27, .190), (.40, .180), (.52, .150), (.536, .135), (.54, .001)], keg, 'chest', 14, 1.3, axis=tuple(a))
	line = [tuple(o + a * .27), tuple(o + a * .30 + V(0, .02, .10)), tuple(o + a * .34 + V(0, .04, .19))]
	r.chain('fuse', 'chest', line, stiff=.35, thick=0)
	m.surf(tube([o + a * .26, o + a * .30 + V(0, .02, .10), o + a * .34 + V(0, .04, .19)], [(0, .012, .012), (1, .010, .010)]), 5, 4, lambda c: (wood(c, '#9a8868'), burns(c, span(c.v, .85, 1.0), span(c.v, .7, 1), .4)), ('fuse.1', 'fuse.2'), fine=.6)
	k.satchel(1.15, .20, .17, .11, '#4f3d35', '#6b5040', '#7d7672', band=False)
	k.pouch(-1.2, .060, '#4f3d35', '#7d7672')
	sherds(k, 'brass', -.75, .26, .07, names=now('laststand'))
	if now('freezing'): icicles(k, [(k.H(.43, -.20, .10), .03), (k.H(.02, -.45, -.14), .025)], 'head', mirror=False)
	if now('corrupted'):
		growths(k, [(on_limb(k, 'arm', t, .5)[0], (.6, .1, .9), l, (0, .4, .4)) for t, l in ((.08, .24), (.16, .18), (.26, .12))], ('upperarm.l', 'shoulder.l'))
		growths(k, [(k.H(.28, -.10, .92), (.6, -.3, .8), .16, (-.6, .2, .6))], 'head', mirror=True)
	if now('laststand'):
		k.strap(lambda c: rags(c, '#c2b6a6', .035, 0), -1, .080, .056, share='bandage')
		shafts(k, [((-.12, k.yn - .16, ch + .02), (-.4, -1, .3), .16, .009)])
	return done(k, [('slag_scatter', 'handslot.r')], clips.gunner(r, kick=1.9))


@person
def embermaw():
	"""It nested in cooling kilns and there are no kilns left: a lizard black as slag, thin, its ribs showing, the light in its belly down to a few seams; somebody loves it, and has tied a blanket on it"""
	k = Kin('embermaw', 1.10, 1.14, waist=.90, chest=1.12, shoulder=.275, shin=.36, thigh=.38, upper=.31, fore=.32, hand=.175, foot=.26, toe=.11, hipwide=.135, head=.26, stoop=.17, crane=.15, neck=.05)
	m, r = k.m, k.rig
	hp, ch, nk = k.hp, k.ch, k.nk
	hd = skull(k, .325, .0)
	SLAG, SLAGD, PALE = dict(freezing=('#6d5b59', '#30262a', '#9a857c'), corrupted=('#6b5f68', '#241c26', '#a89aa2'), laststand=('#715b55', '#30242a', '#a08a7e'))[now()]
	BELLY = dict(freezing='#94705a', corrupted='#b09a8c', laststand='#a8734e')[now()]

	def scales(c, on=None, size=.024):
		scaled(c, SLAG, SLAGD, PALE, size, on)
		x, y = metres(c)
		k_ = full(c, on)
		d, _ = shards(x, y, .13, c.seed)
		c.lay('#1f171a', span(d, .008, .003) * k_ * .9)
		least = dict(freezing=.66, corrupted=.56, laststand=.58)[now()]
		burns(c, span(d, .005, .001) * k_ * span(noise(x, y, .16, c.seed + 9, 2), least, least + .08), np.exp(-d / .02) * k_ * .4 * span(noise(x, y, .16, c.seed + 9, 2), least, least + .08))
		# (old scars, gone pale)
		scar = np.abs(noise(x * 2.4, y * .7, .11, c.seed + 21, 2) - .5)
		c.lay(PALE, np.exp(-(scar / .010) ** 2) * span(noise(x, y, .2, c.seed + 22, 2), .58, .66) * k_ * .8)

	def under(c, d):
		c.lay(BELLY, c.cover(d, .03) * .9)
		c.lay('#5c3a30', np.exp(-(d / .016) ** 2) * .75)
		q = np.mod(c.v * c.tall / .040, 1)
		c.lay('#4a2e2a', c.cover(d, .01) * span(q, .80, .98) * .85)
		c.high = c.high + .004 * c.cover(d) * np.sin(q * math.pi) ** .5
		burns(c, c.cover(d + .02, .02) * span(q, .90, .99) * span(noise(*metres(c), .12, 4, 2), dict(freezing=.52, corrupted=.30, laststand=.38)[now()], .60), 0, .3)

	def body(c):
		scales(c)
		c.front((0, 0, 0), both=True)
		under(c, c.x - .115 + .10 * np.abs(c.y - ch - .1))
		# (it has not eaten: ribs)
		for z in (ch + .10, ch + .03, ch - .04, ch - .11): fold(c, [(.10, z - .03), (.16, z), (.24, z + .04)], .020, .85, SLAG)
	k.trunk(body, 1.3)
	limb(k, [(0, k.yn + .06, nk - .14), (0, k.yn - .01, nk - .0), (0, hd.at.y + .06, hd.at.z + .09), (0, hd.at.y + .01, hd.at.z + .14)], [(0, .13, .13), (.35, .115, .115), (.8, .088, .095), (1, .06, .06)],
		lambda c: (scales(c), c.front((0, 0, 0), both=True), under(c, c.x - .06)), ('chest', 'neck', 'head'), front=(0, -1, 0), joins=(('trunk', .07),), fine=1.1, lines=6)

	eye = dict(freezing='#f0923a', corrupted='#fff0cc', laststand='#ffb84a')[now()]
	def snout(c):
		scales(c, size=.014)
		c.side(tuple(hd.at), hd.h)
		c.lay(SLAGD, bump(c.x, c.y, .30, .56, .16, .12) * .8)
		c.shape([(-.12, .60), (.10, .72), (.30, .70), (.42, .60), (.24, .64), (.06, .63)], PALE, .02, .9, 4)
		c.line([(-.05, .20), (.35, .265), (.7, .245), (1.04, .23)], .022, '#1a0e10', .01, 1)
		# (an eye sunk in its skull, half shut)
		c.shape([(.14, .54), (.22, .62), (.33, .615), (.40, .53), (.30, .485), (.20, .49)], '#160c0e', .006, 1, 4)
		c.shape([(.175, .535), (.24, .575), (.32, .570), (.370, .528), (.30, .502), (.21, .505)], eye, .004, 1, 4)
		c.shape([(.262, .580), (.284, .545), (.262, .50), (.244, .545)], '#1a0804', .003, 1, 4)
		c.glow = np.maximum(c.glow, c.cover(np.hypot((c.x - .27) / 1.5, c.y - .54) - .038) * c.mask * .8)
		c.dab(.23, .560, .012, .010, '#fff6d8', 1)
		for i in range(8):
			if i in (2, 5): continue
			x = .36 + i * .085
			c.shape([(x - .024, .262), (x + .024, .258), (x + .006, .262 - (.080 if i % 3 == 1 else .050))], '#cfc0a4', .004, 1)
		c.dab(1.0, .36, .030, .022, '#120a0c', 1)
		c.line([(.45, .56), (.7, .47), (.95, .42)], .030, PALE, .02, .5)
		for a, b in (((.50, .70), (.64, .34)), ((.58, .68), (.71, .38))): c.line([a, b], .014, '#c0a89a', .004, .85, (.3, .5))
		c.flat()
		c.lay(PALE, np.exp(-((c.u - .5) / .06) ** 2) * span(c.v, .2, .4) * .30)
		for q in (.40, .47, .54): burns(c, np.exp(-((c.v - q) / .010) ** 2) * span(np.abs(c.u - .5), .14, .04) * (.45 if now('freezing') else 1))
	limb(k, [(0, .30, .50), (0, .04, .60), (0, -.34, .51), (0, -.70, .39), (0, -.98, .33), (0, -1.10, .30)], [(0, .03, .03), (.09, .22, .21), (.27, .315, .285), (.45, .270, .225), (.66, .185, .145), (.86, .165, .110), (.95, .125, .080), (1, .001, .001)],
		snout, 'head', heads=True, fine=2.6, sides=14, lines=13, square=2.25)
	def lower(c):
		scaled(c, mix(rgb(SLAG), rgb(BELLY), .5), SLAGD, BELLY, .014)
		c.flat()
		d = np.abs(c.u - .5)
		c.lay('#5c2622', span(d, .36, .40))
		c.lay('#8a3a34', span(d, .42, .48))
		q = np.abs(np.mod(c.v * 11, 1) - .5) * 2
		c.lay('#cfc0a4', c.cover((np.abs(d - .345) - .030 * (1 - q)) * .05) * span(c.v, .2, .3) * (np.mod(np.floor(c.v * 11), 4) != 2))
	limb(k, [(0, .06, .30), (0, -.30, .205), (0, -.70, .165), (0, -1.02, .195)], [(0, .12, .06), (.2, .235, .095), (.5, .175, .070), (.85, .125, .050), (1, .001, .001)], lower, ('jaw',), heads=True, front=(0, 0, -1), fine=1.8, sides=10, lines=8, square=2.4)
	for i, a in enumerate((((.21, .10, .74), (.30, .32, .92), (.34, .62, .98), (.28, .90, .90)), ((.27, .06, .56), (.38, .22, .62), (.44, .44, .60), (.42, .60, .52)))): k.lock(a, .085, nails, share='horn', flat=1, lines=7, fine=1.0, tip=.03 if i else .10)

	# (its crest lies flat, and has gone to wire)
	lift = dict(freezing=.35, corrupted=1.25, laststand=.8)[now()]
	c1 = r.chain('flame', 'head', [k.H(0, .15, .86), k.H(0, .46, .98), k.H(0, .78, .96), k.H(0, 1.08, .86)], stiff=.30, thick=.02)
	for z, l, up, x in ((.86, 1.0, .30, .0), (.80, .85, .20, .09), (.60, .8, .02, .05), (.72, .7, .12, .15)):
		up = up * lift - (.20 if now('freezing') else 0)
		k.lock([(x, -.06, z), (x * 1.3, .18, z + up * .7 + .06), (x * 1.6, .18 + l * .45, z + up), (x * 1.2, .16 + l, z + up * .75 - .05)], .10, ember_hair, tuple(c1) + ('head',), mirror=x > 0, share='flame', flat=.5, front=(0, 0, 1))
	yb = lambda z: k.round_(z)[2] + k.round_(z)[3]
	spikes = [((0, yb(z) - .03, z), (0, yb(z) + .15 * s, z + .15 * s * (1 if not now('freezing') else .45)), .052 * s) for z, s in ((nk - .06, 1.1), (ch + .16, 1.25), (ch + .04, 1.2), (ch - .08, 1.0), (hp + .06, .85))]
	ridge(k, spikes, .06, ember_hair, ('chest', 'spine', 'hips'), 'flame')
	tp = [(0, .02, hp + .0), (0, .24, hp - .06), (0, .50, hp - .24), (0, .78, hp - .42), (0, 1.08, hp - .50), (0, 1.36, hp - .40), (0, 1.52, hp - .24)]
	tb = r.chain('tailbone', 'hips', tp[1:], stiff=.34, thick=.05, weight=.25)
	limb(k, tp, [(0, .13, .13), (.15, .118, .125), (.4, .086, .092), (.7, .056, .058), (.92, .034, .036), (1, .012, .012)], lambda c: (scales(c), c.flat(), under(c, .030 - (np.abs(c.u - .5) - .36) * .3)), tuple(tb) + ('hips',), front=(0, .3, 1), joins=(('trunk', .08),), sides=10, lines=16, fine=1.0)
	# (its tail was cut and has been bound)
	at = curve(np.array(tp, 'f8'), 8)
	for i in (21, 23, 25):
		p, q = at[i], at[i + 2]
		k.m.surf(tube([tuple(p), tuple(q)], [(0, .082 - i * .0008, .084 - i * .0008), (.5, .092 - i * .0008, .094 - i * .0008), (1, .080 - i * .0008, .082 - i * .0008)], front=(0, .3, 1)), 9, 2, lambda c: rags(c, '#b0a294' if now('laststand') else LINEN, .040, 0), tuple(tb), share='tail rag', fine=1.0)
	ridge(k, [((0, y, z), (0, y + .13 * s, z + .15 * s * (1 if not now('freezing') else .5)), .044 * s) for y, z, s in ((.30, hp + .02, .9), (.50, hp - .14, .8), (1.10, hp - .42, .7), (1.26, hp - .38, .8))], .05, ember_hair, tuple(tb), 'flame')
	for x, a in ((0, .06), (.07, .0), (-.07, .0)): m.surf(lock([(x * .2, 1.48, hp - .28), (x, 1.62 + a, hp - .10), (x * 1.4, 1.70 + a * 2, hp + .12)], .060, .5, (0, 1, .4)), 6, 5, ember_hair, (tb[-1],), share='flame', fine=.9)

	k.arm(scales, 1.08, fine=1.0)
	claws(k, lambda c: (scales(c), knuckles(c)), nails, 1.12, 1.15)
	bindings(k, 'arm', (.52, .90), lambda c: rags(c, TEAM, .036), 1.10, 5, .013, team=True, share='bound')
	k.shoulder(owners(.055, .018), 1.06, low=lambda s: 1.12 - .22 * s ** 2 + .05 * np.sin(s * 10), one='r', team=True, rim=.020)
	k.belt(hides(lambda c: iron(c, c.cover(np.abs(np.abs(c.x) - c.wide * .46) - .022))), high=.070, by=.024)
	k.leg(scales, 1.12, fine=.9)
	k.greave(fired(lambda c: marks(c, 'bands'), 'tb', .014), (.56, .94), 1.06, top=.022)
	talons(k, scales, nails, 1.45, .46, 1.05)

	# (a horse blanket, over its shoulders and down its back, on a rope)
	def blanket(c):
		felt(c, '#75614f', 4, .8, 3)
		c.lay('#96836c', span(np.abs(np.mod(c.v * 3.2, 1) - .5), .08, .05) * .7)
		c.lay(SOOT, span(noise(*metres(c), .10, 6, 3), .48, .78) * .55)
		frayed(c, .06)
	k.cape(P, .30, (.17, .30), (.12, .24), blanket, top=nk + .02, team=False, trimmed=False, rip=.30 if not now('laststand') else .5, across=8, down=8, inside=LINING)
	k.over(lambda u: nk + .050, lambda u: nk - .13 - .06 * np.exp(-(u / .2) ** 2) - .05 * ragged(u * 2, 2), lambda u, v: .034 + .026 * np.sin(v * math.pi), blanket, 10, 5, 1.2, .016, bones=('chest', 'neck'), both=True)
	k.strap(lambda c: (c.lay('#8a7860', 1), c.lay('#43352a', span(np.sin((c.v * c.tall + c.u * .02) * 260), .2, .9) * .7)), 1, .035, .060, share='rope')
	sherds(k, 'shards', .9, .24, .05, names=now('laststand'))
	if now('freezing'): icicles(k, [(k.H(.06, -.80, .20), .05), (k.H(-.09, -.52, .20), .07), (k.H(.12, -.35, .20), .04)], 'jaw')
	if now('corrupted'):
		ribs(k, (ch - .05, ch + .04, ch + .13), .22, .036, .022)
		growths(k, [(k.H(.10, -.62, .50), (.35, -.1, 1), .10, (0, .5, .3)), (k.H(.14, -.40, .62), (.4, 0, 1), .15, (0, .5, .3))], 'head', mirror=True)
		growths(k, [(on_limb(k, 'arm', t, .5)[0], (.7, .4, .6), l, (0, .5, .3)) for t, l in ((.30, .13), (.42, .18))], ('upperarm.l', 'lowerarm.l'), mirror=True)
	if now('laststand'):
		k.strap(lambda c: rags(c, '#c2b6a6', .038, 0), -1, .090, .050, share='bandage')
		shafts(k, [((.10, yb(ch + .1) - .02, ch + .10), (.4, 1, .7), .24, .010), ((-.16, .10, hp + .16), (-1, .6, .4), .20, .010)])
	return done(k, [], clips.scaly(r))


def timbers(c, tone='#5f4c42'):
	"""Beams out of the roofs of their own houses: split, charred, a nail left in them"""
	wood(c, tone)
	x, y = metres(c)
	c.lay('#2c2222', span(noise(x, y, .26, c.seed + 5, 3), .50, .70) * .75)
	c.lay('#8a7a6a', span(noise(x * .4, y * 2.2, .06, c.seed + 6, 3), .56, .78) * .40)
	split = np.abs(noise(x * .25, y * 2, .07, c.seed + 7, 2) - .5)
	c.lay('#1c1416', np.exp(-(split / .010) ** 2) * .85)
	c.high = c.high - .003 * np.exp(-(split / .010) ** 2)
	hot = dict(freezing=.72, corrupted=.42, laststand=.50)[now()]
	burns(c, np.exp(-(split / .006) ** 2) * span(noise(x, y, .22, c.seed + 8, 2), hot, hot + .08), pale=.5 if now('corrupted') else 1)


def grim(c, w=1.0):
	"""The face somebody painted on it to frighten the other side: a mouth full of teeth, two holes for eyes. In (x, y) from its middle, its mouth `w` wide"""
	eye = FIRE[now()][1]
	c.shape([(.07 * w, .105), (.22 * w, .185), (.25 * w, .105), (.16 * w, .035), (.08 * w, .045)], '#241416', .004, 1, 4)
	burns(c, c.cover(np.hypot((c.x - .16 * w) / 1.6, c.y - .100) - .030) * (.75 if now('freezing') else 1), c.cover(np.hypot(c.x - .16 * w, c.y - .10) - .07, .05) * .5, .5)
	c.shape([(.03 * w, .19), (.24 * w, .31), (.29 * w, .235), (.10 * w, .150)], '#3a2826', .003, .9, 3)
	c.shape([(0, -.075), (.14 * w, -.060), (.27 * w, .005), (.25 * w, -.135), (.14 * w, -.210), (0, -.225)], '#241416', .004, 1, 4)
	for i, x in enumerate((.035, .105, .175)):
		if i != 1 or not now('laststand'): c.shape([((x - .030) * w, -.066 + x * .16), ((x + .030) * w, -.064 + x * .20), (x * w, -.128 + x * .1)], '#b8a78c', .003)
	for x in (.070, .140): c.shape([((x - .028) * w, -.217 + x * .10), ((x + .028) * w, -.215 + x * .15), (x * w, -.148 + x * .1)], '#b8a78c', .003)


@person
def kilnhurler():
	"""The last kiln of a town, put on wheels with an arm out of its roof beams: it throws what it has been melting, which is the town's bells and pans"""
	k = Thing('kilnhurler', 2.2)
	m, r = k.m, k.rig
	r.put('hips', 'root', (0, 0, .60), (0, -.5, .60))
	r.put('arm', 'hips', (0, -.10, 1.24), (0, .95, .86))
	r.put('front', 'hips', (.50, -.62, .36), (.66, -.62, .36), True)
	r.put('back', 'hips', (.50, .58, .36), (.66, .58, .36), True)
	end = now('laststand')

	def strap(c, *at):
		for x, y in at:
			iron(c, c.cover(np.abs(c.x - x) - .028))
			studs(c, [(x, y)], .014, '#8c8480')
	k.board([(-.86, .50), (-.92, .64), (-.80, .71), (.86, .69), (1.04, .62), (.96, .50)], .11, lambda c: (timbers(c), strap(c, (-.70, .60), (0, .60), (.72, .60))), 'hips', .345, True, bevel=.014, fine=1.2)
	k.board([(-.28, .66), (.02, 1.26), (.04, 1.36), (.16, 1.36), (.18, 1.26), (.52, .66), (.38, .66), (.12, 1.10), (.06, 1.10), (-.14, .66)], .09, lambda c: (timbers(c), iron(c, c.cover(np.hypot(c.x - .10, c.y - 1.25) - .078)), studs(c, [(.10, 1.25)], .032, '#8c8480'), strap(c, (-.16, .74), (.40, .74))),
		'hips', .345, True, bevel=.012, fine=1.3)
	def beam(c):
		wood(c, '#5f4c42', along='x')
		c.lay(SOOT, span(noise(*metres(c), .12, 4, 3), .45, .75) * .6)
		for q in (.10, .90): iron(c, np.exp(-((c.v - q) / .05) ** 8))
	for y, z, a in ((-.84, .60, .055), (.76, .60, .055), (-.30, 1.62, .05)): k.tube([(-.36, y, z), (.36, y, z + .01)], [(0, a, a), (1, a, a)], beam, 'hips', 8, 2, square=3.5, share='beam', fine=.9)
	k.board([(.16, 1.24), (.26, 1.66), (.36, 1.66), (.34, 1.30), (.24, 1.12)], .07, timbers, 'hips', .345, True, bevel=.010, share='post', fine=.9)
	def padding(c):
		rags(c, TEAM, .05, .3)
		c.lay('#4c4c4c', np.exp(-((np.mod(c.v * 5 + c.u * .4, 1) - .5) / .06) ** 2) * .8)
	k.tube([(-.30, -.30, 1.62), (.30, -.30, 1.62)], [(0, .06), (.08, .095), (.5, .10), (.92, .095), (1, .06)], padding, 'hips', 9, 5, team=True, fine=1.2)

	# (wheels of old boards, shod with iron)
	def face(c, d, a):
		c.lay('#2a2022', 1)
		q = spokes(c, d, a, 8, .085, .36)
		on = c.cover(q) * (d < .80) * (d > .15)
		own = c.colour.copy()
		wood(c, '#6d5646', np.maximum(on, span(d, .74, .77)))
		c.lay('#2a2020', np.exp(-(np.abs(q) / .006) ** 2) * (d < .76) * (d > .24) * .7)
		c.lay('#2a2020', np.exp(-(np.abs(np.mod(a * 8 + .5, 1) - .5) / .02) ** 2) * (d > .76) * .8)
		c.lay(SOOT, span(noise(*metres(c), .09, 5, 3), .42, .70) * .55)
		iron(c, np.maximum(span(d, .28, .24), span(d, .92, .945)))
		c.lay('#7a6a5c', span(noise(*metres(c), .05, 9, 3), .50, .72) * span(d, .60, .95) * .6)
	k.wheel('front', .36, .13, face, 18, share='wheel')
	k.wheel('back', .36, .13, face, 18, share='wheel')
	for y in (-.62, .58): k.tube([(-.54, y, .36), (.54, y, .36)], [(0, .036), (1, .036)], iron, 'hips', 6, 1, share='axle', fine=.5)

	# (the kiln between them)
	def bricks(c):
		brickwork(c)
		c.flat()
		for q in (.33, .66): iron(c, np.exp(-((c.v - q) / .020) ** 8))
		c.x = c.u * c.wide - c.wide / 2
		broken(c, [(c.wide * .16, 0), (c.wide * .20, c.tall * .35), (c.wide * .13, c.tall * .6), (c.wide * .18, c.tall)], .030, .8, 5)
		c.lay(SOOT, span(c.v, .24, 0) * .7)
		d = np.hypot(c.x * .9, c.y - c.tall * .76) - .105
		inside = c.cover(d)
		c.lay('#2a1a1a', inside)
		lumps = noise(c.x, c.y, .034, 7, 2)
		burns(c, inside * span(np.abs(lumps - .5), .15, .02) * span(c.v, .68, .80), inside * .6, .6)
		iron(c, c.cover(np.abs(d - .014) - .018))
	k.tube([(0, .30, 1.22), (.01, .30, 1.00), (0, .30, .52)], [(0, .085, .085), (.10, .12, .12), (.30, .235, .235), (.6, .285, .285), (.9, .27, .27), (1, .10, .10)], bricks, 'hips', 16, 9, front=(0, 1, 0), fine=1.3)
	k.tube([(0, .30, 1.20), (0, .30, 1.12)], [(0, .085), (1, .01)], lambda c: (c.lay('#3a2422', 1), burns(c, span(c.v, .3, 1), 1, .6)), 'hips', 8, 1, front=(0, 1, 0), off='flip', fine=.5)
	# (a hide roped over its shoulder, to keep the snow off)
	def cover_(c):
		hide(c, '#6b5044')
		drape(c, '#6b5044', 3, deep=.7)
		for i in (0, 2, 3): patch(c, i, rgb(HIDE))
		c.flat()
		frayed(c, .05)
	k.m.surf(torn(lambda u, v: (lambda a, v: np.stack([np.sin(a) * (.15 + .17 * np.sin(v * 1.5)), .30 + np.cos(a) * (.15 + .17 * np.sin(v * 1.5)), 1.20 - .46 * v], -1))((np.asarray(u, 'f8') - .5) * 3.6 + 2.6, np.asarray(v, 'f8')), .28, 4), 12, 6, cover_, 'hips', both=True, off=(0, .30, .9), fine=1.1, rim=.016, rims='lrb')

	# (its face, on a door of stoneware in front: the owner's)
	def grin(c):
		glazed(c, '#a4a4a4', '#5a5557', sheen=.8, bare=.66)
		c.x = np.abs(c.x)
		was, c.y = c.y, c.y - .735
		grim(c)
		c.y = was
		c.flat()
		broken(c, [(.24, 1.12), (.19, .98), (.27, .86), (.23, .70), (.31, .56), (.28, .44)], .020, .7, 5)
		chipped(c, 'lrtb', .020, under='#57504f')
	k.m.poly([(-.36, .54), (-.40, .80), (-.33, 1.00), (-.15, 1.12), (0, 1.13), (.13, 1.08), (.31, 1.01), (.40, .80), (.35, .54), (.22, .47), (-.20, .44)], .06, grin, 'hips', at=(0, -.90, 0), axes=((1, 0, 0), (0, 0, 1)), ridge=.05, bevel=.02, fine=1.6, spine=[(0, .60), (0, .98)], team=True)
	for s in (-1, 1): k.tube([(.26 * s, -.92, 1.02), (.40 * s, -.96, 1.20), (.40 * s, -.94, 1.42 if s < 0 else 1.32)], [(0, .055), (.5, .042), (1, .004 if s < 0 else .024)], nails, 'hips', 7, 5, share='horn', fine=.9, front=(0, -1, 0))

	# (the arm: a counterweight in front, a ladle behind)
	aa, ab = V(0, -.10, 1.24), V(0, 1.00, .84)
	d = unit(ab - aa)
	pole = [tuple(aa - d * .46), tuple(aa), tuple(aa + d * .6), tuple(ab)]
	def spar(c):
		timbers(c, '#6d5646')
		c.flat()
		for q in (.04, .24, .36, .94): iron(c, np.exp(-((c.v - q) / .018) ** 8))
		on = np.exp(-((c.v - .62) / .07) ** 8)
		c.lay('#9a8868', on)
		c.lay('#43352a', on * span(np.sin(c.v * 700 + c.u * 6), .2, .8) * .8)
	k.tube(pole, [(0, .055, .06), (.3, .062, .075), (.7, .046, .055), (1, .040, .046)], spar, 'arm', 8, 8, square=2.6, fine=1.1)
	k.tube([(-.31, -.10, 1.24), (0, -.10, 1.24), (.31, -.10, 1.24)], [(0, .085), (.35, .078), (.42, .105), (.58, .105), (.65, .078), (1, .085)], lambda c: (c.lay('#8a7860', 1), c.flat(), c.lay('#3a2c24', np.exp(-((np.mod(c.v * 26 + c.u * 1.0, 1) - .5) / .17) ** 2) * .9), c.lay(SOOT, span(noise(*metres(c), .08, 3, 3), .5, .75) * .6)), 'arm', 9, 8, fine=.9)
	pot_c = aa - d * .46
	def pot(c):
		glazed(c, STONE)
		c.flat()
		c.x = c.u * c.wide - c.wide / 2
		for q, w in ((.36, .018), (.80, .03)): c.line([(-c.wide * .5, c.tall * q), (c.wide * .5, c.tall * q)], w, OXIDE, 0, .75, smooth=0)
		broken(c, [(-.1 * c.wide, c.tall * .2), (.02 * c.wide, c.tall * .5), (-.06 * c.wide, c.tall * .9)], .024, .5, 5)
		iron(c, np.exp(-((c.v - .56) / .03) ** 8))
	k.tube([tuple(pot_c + V(0, 0, .10)), tuple(pot_c + V(0, 0, -.10)), tuple(pot_c + V(0, 0, -.36))], [(0, .055), (.12, .10), (.25, .085), (.45, .17), (.75, .19), (.95, .13), (1, .02)], pot, 'arm', 12, 9, front=(0, -1, 0), fine=1.2)
	n = unit(V(0, .34, .94))
	c0 = ab + d * .14
	side_ = V(1, 0, 0)
	fw = unit(np.cross(side_, n))
	def bowl(u, v):
		a, v = np.asarray(u, 'f8') * math.tau, np.asarray(v, 'f8')
		R = .215 * np.sin(v * math.pi / 2) ** .7
		return c0 + side_ * (np.sin(a) * R)[..., None] + fw * (np.cos(a) * R)[..., None] + n * (-.17 * np.cos(v * math.pi / 2) ** 1.2)[..., None]
	k.m.surf(bowl, 14, 6, iron, 'arm', both=True, inside=lambda c: (c.lay('#3a2422', 1), burns(c, span(c.v, .95, .4) * .8, 1, .4)), off=tuple(c0), fine=1.1, rim=.014, rims='b')
	def slagtop(c):
		c.lay('#43302f', 1)
		x, y = metres(c)
		d_, _ = shards(x, y, .085, 3)
		burns(c, np.maximum(span(d_, .012, .003), span(noise(x, y, .07, 3, 3), .55, .75)), np.exp(-d_ / .03), .85)
	k.m.surf(lambda u, v: (lambda a, v: c0 + side_ * (np.sin(a) * v * .19 * (1 + .1 * np.sin(a * 3)))[..., None] + fw * (np.cos(a) * v * .19 * (1 + .1 * np.sin(a * 3)))[..., None] + n * (-.03 + .13 * np.cos(v * math.pi / 2) ** .8)[..., None])(np.asarray(u, 'f8') * math.tau, np.asarray(v, 'f8')),
		11, 4, slagtop, 'arm', off=tuple(c0 - n * .2), fine=1.2)

	# (its owner's: rags tied to the post, a horse cloth over its side; what they own, hung where there is room)
	for s, x in (('l', .17), ('r', -.17)): k.tail('rag.' + s, 'hips', [(x, -.37, 1.54), (x, -.42, 1.32), (x, -.44, 1.10), (x * 1.1, -.45, .92 if s == 'l' else 1.0)], .19, felts(TEAM, 2), team=True, front=(0, -1, 0), stiff=.05, fine=1.1, rip=.35)
	def cloth_(c):
		felt(c, '#a0a0a0', 4, .8, 2)
		for a, b, l, left in ((-.26, .45, .2, 0), (.05, .60, -.2, 1), (.28, .42, .3, 0)): hand(c, c.wide * a, c.tall * b, .055, '#ffffff', 1, l, bool(left))
		frayed(c, .05, '#4c4c4c')
	k.m.surf(torn(lambda u, v: np.stack([.41 + .012 * np.sin(np.asarray(v) * 3) + .008 * np.cos(np.asarray(u) * 14) * np.asarray(v), .30 - (np.asarray(u) - .5) * .62, .70 - np.asarray(v) * .36], -1), .26, 2), 10, 5, cloth_, 'hips', mirror=True, both=True, team=True, off=(0, 0, .5), fine=1.2, rim=.012, rims='lrb')
	for i, (x, y) in enumerate(((.42, -.45), (-.42, -.40), (.42, .74), (-.42, .10))):
		k.charms('hung%d' % i, V(x, y, .52), [('tag', '#b5a898'), ('tag', '#a08878')] if end else [('bell', '#7d7672'), ('tooth', '#a59787')], .20, weight=1.5)
	if now('freezing'): icicles(k, [((x, y, z), l) for x, y, z, l in ((.36, -.92, .50, .12), (-.35, -.94, .50, .16), (-.30, -.94, .48, .09), (.28, -.30, 1.57, .14), (-.24, -.30, 1.57, .10), (.36, .90, .50, .11), (-.37, .60, .50, .13))], 'hips')
	if now('corrupted'):
		growths(k, [((s * .30, -.86, .60), (s * .8, -.7, .3), .30, (s * -.3, -.3, .6)) for s in (1, -1)], 'hips', .040)
		growths(k, [((s * x, y, z), (s * .8, .2, .9), l, (s * -.4, .1, .9)) for s in (1, -1) for x, y, z, l in ((.22, .20, .98, .40), (.24, .42, .90, .32), (.36, .0, .70, .30))], 'hips', .036)
		growths(k, [(tuple(aa + d * t + V(0, 0, .04)), (.2 * (-1) ** i, .2, 1), .20, (0, .5, .2)) for i, t in enumerate((.35, .50, .66, .80))], 'arm', .024)
	if end: shafts(k, [((-.16, -.92, .98), (-.3, -1, .4), .30, .013), ((.39, .30, .62), (1, .2, .4), .28, .012), ((.10, .10, .96), (.1, -.7, 1), .30, .012)], 'hips')

	def fire(a, both):
		z = dict(hip=(0, 0, 0), hips=(0, 0, 0), arm=(0, 0, 0), **both({'front': 0, 'back': 0}))
		return keys((0, z), (.26, dict(arm=(-7, 0, 0), hips=(-2, 0, 0), hip=(0, -.03, -.01))), (.34, dict(arm=(-8, 0, 0))), (.46, dict(arm=(96, 0, 0), hips=(7, 0, 0), hip=(0, .10, .02), **both({'front': 16, 'back': 16}))), (.50, dict(arm=(104, 0, 0), hips=(9, 0, 0))),
			(.58, dict(arm=(88, 0, 0), hips=(-4, 0, 0), hip=(0, .14, 0), **both({'front': 22, 'back': 22}))), (.68, dict(arm=(97, 0, 0), hips=(2, 0, 0))), (.84, dict(arm=(93, 0, 0), hips=(0, 0, 0), hip=(0, .13, 0))), (1.05, dict(arm=(90, 0, 0))), (1.75, z))
	def wreck(a, both):
		z = {'hip': (0, 0, 0), 'hips': (0, 0, 0), 'arm': (0, 0, 0), **{q + s: (0, 0, 0) for q in ('front', 'back') for s in ('.l', '.r')}}
		return keys((0, z), (.14, {'hip': (0, -.05, .07), 'hips': (-5, 0, -5), 'arm': (14, 0, 0)}), (.46, {'hip': (-.04, .02, -.22), 'hips': (8, -4, -13), 'arm': (52, 0, 6), 'front.r': (10, 0, -56), 'back.r': (0, 0, -24)}), (.58, {'hip': (-.04, .02, -.18), 'hips': (5, -4, -10)}),
			(.76, {'hip': (-.05, .02, -.25), 'hips': (7, -5, -12), 'arm': (64, 0, 10), 'front.r': (16, 0, -78), 'front.l': (-20, 0, 40), 'back.l': (0, 0, 18)}), (1.02, {'arm': (-16, 0, 8)}), (1.12, {'arm': (-6, 0, 8)}), (1.24, {'arm': (-15, 0, 8)}), (1.7, {'front.l': (-22, 0, 46)}))
	return done(k, [], rolling(r, {'front': .36, 'back': .36}, far=2.545, fire=fire, wreck=wreck, long=1.75, hit=.46))


@person
def slagdrifter():
	"""A bag sewn from the tents of the dead, full of the last heat they could spare, a cracked jar slung under it, and under the jar a ladle of slag: it drifts over the wall and tips"""
	k = Thing('slagdrifter', 3.4)
	m, r = k.m, k.rig
	high = 1.45
	top = high + .62
	end = now('laststand')
	r.put('hips', 'root', (0, 0, high), (0, -.3, high))
	r.put('bag', 'hips', (0, 0, top), (0, 0, top + 1.4))
	r.put('pot', 'hips', (0, 0, high - .34), (0, 0, high - .7))
	bagz = lambda q: top + .10 + q * 1.42
	prof = [(0, .10), (.05, .30), (.16, .58), (.34, .80), (.52, .86), (.70, .78), (.86, .52), (.95, .28), (1, .10)]
	# (it sags on one side)
	slack = lambda t, v: .034 * np.cos(t * 8) * np.sin(v * math.pi) + .05 * np.cos(t - .8) * np.sin(v * math.pi) ** 2
	warm = dict(freezing=.30, corrupted=.80, laststand=.60)[now()]
	fire = FIRE[now()]

	def skins(c):
		a, v = c.u, c.v
		x, y = metres(c)
		n = 8
		i = np.floor(a * n)
		q = np.abs(np.mod(a * n, 1) - .5) * 2
		hide(c, '#7d6a5a')
		tones = ('#8d7a68', '#6b5850', '#80624c', '#75695f')
		row = np.floor(v * 4 + .3 * np.mod(i, 2))
		for j, tone in enumerate(tones): c.lay(tone, (np.mod(i * 3 + row * 5, 4) == j) * .55)
		c.lay('#40312c', span(noise(x, y, .20, c.seed + 3, 4), .50, .76) * .50)
		c.lay('#a3907c', span(noise(x, y, .11, c.seed + 4, 4), .56, .78) * .45)
		# (what light there is in it comes through where the hide is thin)
		thin = span(v, .40, 1.0) * (.35 + .65 * noise(x, y, .16, c.seed + 5, 3))
		c.lay(fire[0], thin * warm * .85, 'light')
		c.lay(fire[1], span(v, .80, 1.0) * warm * .45)
		c.glow = np.maximum(c.glow, span(v, .74, 1.0) * warm * .45)
		seam = np.maximum(span(q, .93, .985), span(np.abs(np.mod(v * 4 + .3 * np.mod(i, 2), 1) - .5), .475, .495) * .8)
		c.lay('#2c2020', seam * .9)
		c.high = c.high + .02 * (1 - q ** 4) - .006 * seam
		c.lay('#a89880', np.exp(-((np.mod(v * 60, 1) - .5) / .2) ** 2) * span(np.abs(q - .87), .035, .015) * .75)
		for px, py, s, tone in ((.20, .42, .10, '#9a8a78'), (.62, .60, .12, '#5f4a40'), (.86, .34, .09, '#8a7668'), (.40, .22, .11, '#6e5a4e'), (.08, .70, .09, '#94836f')):
			d = np.maximum(np.abs((a - px) * c.wide * .9 + .02 * np.sin(y * 9)), np.abs((v - py) * c.tall + .02 * np.sin(x * 7))) - s
			c.lay(tone, c.cover(d))
			c.lay('#2c2020', np.exp(-(d / .010) ** 2) * .6)
			c.lay('#b5a58c', np.exp(-((d + .018) / .006) ** 2) * (np.mod((x + y) * 26, 1) < .55) * .9)
		if end:
			for px, py, s in ((.32, .55, .13), (.74, .28, .10)):
				d = np.hypot((a - px) * c.wide * .9, (v - py) * c.tall) - s + .09 * (noise(x, y, .08, 5, 3) - .5)
				c.lay('#2a1c1c', c.cover(d))
				burns(c, np.exp(-(d / .012) ** 2), np.exp(-np.abs(d) / .05) * .7)
		c.lay(SOOT, span(v, .14, .0) * .6)
	k.tube([(0, 0, bagz(1)), (0, 0, bagz(.5)), (0, 0, bagz(0))], [(a, w, w) for a, w in prof], skins, 'bag', 24, 14, fine=.80, extra=slack)
	def band(z0, z1, by): return part_of(tube([(0, 0, bagz(1)), (0, 0, bagz(.5)), (0, 0, bagz(0))], [(a, w + by, w + by) for a, w in prof], (0, -1, 0), slack), (0, 1), (z0, z1))
	# (its owner's: a cloth sewn round it, with the hands of whoever sewed it)
	def girdle(c):
		felt(c, '#a0a0a0', 0, .8, 3)
		for i, a in enumerate(np.linspace(-.45, .45, 9)): hand(c, a * c.wide, c.tall * (.42 + .14 * (i % 2)), .085, '#ffffff', 1, .4 * math.sin(i * 2.1), bool(i % 2))
		frayed(c, .06, '#4c4c4c')
	wound = band(.38, .57, .022)
	k.m.surf(lambda u, v: wound(u, np.asarray(v, 'f8') * (1 - .22 * ragged(np.asarray(u) * 5, 3) * np.asarray(v))), 28, 4, girdle, 'bag', team=True, rim=.02, rims='tb', off=(0, 0, None), fine=.8)
	def rope(c):
		c.lay('#8a7860', 1)
		c.lay('#3a2c24', np.exp(-((np.mod(c.v * 90 + c.u, 1) - .5) / .18) ** 2) * .8)
	net = tube([(0, 0, bagz(1)), (0, 0, bagz(.5)), (0, 0, bagz(0))], [(a, w + .016, w + .016) for a, w in prof], (0, -1, 0), slack)
	for i in range(4):
		a = (i + .5) / 4
		line = [tuple(np.asarray(net(np.array([a + .03 * math.sin(v * 4)]), np.array([v])), 'f8')[0]) for v in np.linspace(.03, .97, 11)]
		k.tube(line, [(0, .013), (1, .013)], rope, 'bag', 5, 14, share='net', fine=.6, front=(0, -1, .1))
	k.tube([(0, 0, bagz(1) + .10), (0, 0, bagz(1) - .06)], [(0, .03), (.3, .11), (.7, .14), (1, .16)], iron, 'bag', 10, 3, fine=.8)
	# (three fins, of plate and of hide, to steer by)
	for i in range(3):
		a = math.pi * (.5 + i * .5)
		s, q = math.sin(a), -math.cos(a)
		z = bagz(.36)
		k.m.surf(lock([(s * .72, q * .72, z + .28), (s * 1.02, q * 1.02, z + .16), (s * 1.24, q * 1.24, z - .16)], .24, .14, tuple(V(-q, s, 0))), 7, 5, lambda c: (glazed(c, '#7f746c'), broken(c, [(-.2 * c.wide, c.tall * .1), (.05 * c.wide, c.tall * .5), (-.1 * c.wide, c.tall * .9)], .022, .5, 3)), 'bag', share='fin', fine=1.1)
	# (what burns between)
	small = .7 if now('freezing') else 1.15
	k.tube([(0, 0, top + .16 * small), (.02, 0, top + .02), (0, 0, high + .36)], [(0, .01), (.35, .08 * small), (.75, .14 * small), (1, .10)], lambda c: burns(c, .55 + .45 * bump(c.u, c.v, .5, .8, .3, .5), 0, .9, .4 if now('corrupted') else 1), 'hips', 9, 5, fine=.8)
	for a in (.25, .75, 1.25, 1.75):
		s, q = math.sin(a * math.pi), -math.cos(a * math.pi)
		k.tube([(s * .30, q * .30, high + .28), (s * .29, q * .29, top - .05), (s * .27, q * .27, bagz(.05))], [(0, .018), (1, .018)], rope, ('hips', 'bag'), 5, 3, share='stay', fine=.6)

	# (the jar they ride in: its face)
	def jar(c):
		glazed(c, STONE)
		c.lay(SOOT, span(c.v, .72, 1.0) * .7)
		c.flat()
		c.x = c.u * c.wide - c.wide / 2
		iron(c, np.exp(-((c.v - .22) / .030) ** 8))
		broken(c, [(.24 * c.wide, .05 * c.tall), (.29 * c.wide, .30 * c.tall), (.22 * c.wide, .5 * c.tall), (.27 * c.wide, .8 * c.tall)], .030, .8, 5)
		broken(c, [(-.30 * c.wide, .08 * c.tall), (-.24 * c.wide, .4 * c.tall), (-.32 * c.wide, .75 * c.tall)], .024, .6, 5)
		c.front((0, 0, high), both=True)
		c.mask = 1.0
		grim(c, 1.0)
	k.tube([(0, 0, high + .34), (0, 0, high), (0, 0, high - .34)], [(0, .32), (.06, .36), (.14, .32), (.30, .40), (.58, .44), (.82, .34), (.96, .20), (1, .01)], jar, 'hips', 20, 12, fine=1.6, front=(0, -1, 0))
	k.tube([(0, 0, high + .33), (0, 0, high + .26)], [(0, .32), (1, .02)], lambda c: (c.lay('#43302c', 1), burns(c, span(c.v, .0, .8), 1, .6)), 'hips', 14, 1, off='flip', fine=.5)
	k.tube([(.26, -.06, high + .24), (.48, -.10, high + .36), (.54, -.10, high + .60)], [(0, .085), (.5, .065), (1, .004)], nails, 'hips', 8, 5, mirror=True, share='horn', fine=1.0, front=(0, -1, 0))
	fur = [V(math.sin(a) * .36, -math.cos(a) * .36, high + .30) for a in np.linspace(0, math.tau, 25)]
	k.tube([tuple(p) for p in fur], [(0, .050), (.5, .062), (1, .050)], pelt, 'hips', 7, 24, front=(0, 0, 1), fine=1.0)
	# (sacks and pots about its rim, each on its rope)
	for i, (a, R_, tone) in enumerate(((.42, .085, '#6b5044'), (.78, .10, '#7f746c'), (1.24, .095, '#5f4a3d'), (1.60, .08, '#8a7a68'))):
		s, q = math.sin(a * math.pi), -math.cos(a * math.pi)
		p = V(s * .47, q * .47, high + .10)
		j = tuple(r.chain('sack%d' % i, 'hips', [tuple(p), tuple(p - V(0, 0, .42))], stiff=.14, thick=.0, weight=1.6))
		k.tube([tuple(p + V(0, 0, .14)), tuple(p - V(0, 0, .14))], [(0, .012), (1, .012)], rope, j, 5, 1, share='rope', fine=.5)
		def sack(c, tone=tone, i=i):
			if i == 1: glazed(c, tone)
			else:
				hide(c, tone)
				c.flat()
				c.lay('#241a18', np.exp(-((np.mod(c.u * 7, 1) - .5) / .12) ** 2) * span(c.v, .5, .2) * .6)
				c.lay('#9a8868', np.exp(-((c.v - .16) / .04) ** 4))
				patch(c, 1, rgb(HIDE))
		trinkets.turned(k, p - V(0, 0, .10), [(-.02, R_ * .5), (.0, R_ * .35), (R_ * .8, R_ * .95), (R_ * 1.7, R_ * 1.08), (R_ * 2.3, R_ * .7), (R_ * 2.5, .001)], sack, j, 10, share='sack%d' % i)

	# (the ladle)
	def bowl(u, v):
		a, v = np.asarray(u, 'f8') * math.tau, np.asarray(v, 'f8')
		R = .27 * np.sin(v * math.pi / 2) ** .7
		return np.stack([np.sin(a) * R, -np.cos(a) * R, high - .62 - .22 * np.cos(v * math.pi / 2) ** 1.2 + .10 * (v > .99)], -1)
	k.m.surf(bowl, 16, [0, .2, .4, .6, .8, .98, 1], lambda c: (iron(c), c.flat(), burns(c, span(c.v, .22, .0) * .6, span(c.v, .5, 0))), 'pot', both=True, inside=lambda c: (c.lay('#43302c', 1), burns(c, .6, 1, .4)), off=(0, 0, high - .5), fine=1.1)
	def slagtop(c):
		c.lay('#43302f', 1)
		x, y = metres(c)
		d, _ = shards(x, y, .09, 3)
		burns(c, np.maximum(span(d, .012, .003), span(noise(x, y, .08, 3, 3), .55, .75)), np.exp(-d / .03), .85)
	k.tube([(0, 0, high - .50), (0, 0, high - .60)], [(0, .01), (.5, .17), (1, .245)], slagtop, 'pot', 14, 3, fine=1.2)
	for a in (.0, .667, 1.333):
		s, q = math.sin(a * math.pi), -math.cos(a * math.pi)
		k.tube([(s * .26, q * .26, high - .54), (s * .24, q * .24, high - .36), (s * .20, q * .20, high - .20)], [(0, .014), (1, .014)], lambda c: (iron(c), c.lay('#241c1e', np.exp(-((np.mod(c.v * 9, 1) - .5) / .2) ** 2) * .8)), ('pot', 'hips'), 5, 3, share='chain', fine=.6)
	for s, x in (('l', .22), ('r', -.22)): k.tail('ribbon.' + s, 'hips', [(x, .36, high + .26), (x * 1.3, .62, high + .16), (x * 1.5, .92, high + .02), (x * 1.6, 1.20, high - .16)], .17, felts(TEAM, 2), team=True, front=(0, .4, 1), stiff=.05, curl=.03, rip=.35)
	for i, a in enumerate((.1, .6, 1.0, 1.42, 1.85)):
		p = V(math.sin(a * math.pi) * .41, -math.cos(a * math.pi) * .41, high + .02)
		k.charms('hung%d' % i, p, [('tag', '#b5a898'), ('tag', '#a08878'), ('tag', '#c2b6a6')] if end else [('bead', '#6a5f5e'), ('tooth', '#a59787'), ('tooth', '#7d4a38')], .30, weight=1.5)
	if now('freezing'): icicles(k, [((math.sin(a) * .27, -math.cos(a) * .27, high - .55), l) for a, l in ((.3, .12), (-.6, .18), (1.4, .10), (2.6, .15), (-1.7, .13))], 'pot')
	if now('corrupted'):
		growths(k, [((math.sin(a) * .40, -math.cos(a) * .40, high + .10), (math.sin(a), -math.cos(a), .5), l, (-math.sin(a) * .6, math.cos(a) * .6, 1)) for a, l in ((.9, .36), (-.9, .36), (1.7, .28), (-1.7, .28), (2.6, .32), (-2.6, .32))], 'hips', .034)
		for a in (.7, 1.6, 2.5, -.7, -1.6, -2.5):
			line = [tuple(np.asarray(net(np.array([a / math.tau]), np.array([v])), 'f8')[0] * np.array([1.015, 1.015, 1])) for v in np.linspace(.62, .98, 7)]
			k.tube(line, [(0, .004), (.25, .030), (1, .040)], lambda c: (bone(c, '#c9bca6'), c.lay('#46333a', span(c.v, .75, 1) * .7)), 'bag', 7, 9, share='rib', fine=.9, front=(0, -1, .1))
	return done(k, [], drifting(r, high))


@person
def glazewarden():
	"""A jar taller than a door, that somebody taught to walk so the last of the embers could be carried in it: black glaze gone dull, broken and stapled, roped about with fur; under its lid, a glow"""
	k = Kin('glazewarden', 1.45, 1.55, bulk=.6, waist=1.35, belly=.05, chest=1.05, hips=1.15, shin=.30, thigh=.30, ankle=.12, hipwide=.170, shoulder=.400, collar=.16, upper=.33, fore=.34, hand=.205, foot=.25, toe=.09, head=.24)
	m, r = k.m, k.rig
	hp, ch, nk = k.hp, k.ch, k.nk
	y = k.yn
	BLACK = '#483f43'
	dark = lambda c: clay(c, '#75625a', .075)
	k.trunk(dark, .5)

	def jar(c):
		c.dull = 1.2
		glazed(c, BLACK, '#7a4c3c', bare=.55)
		c.flat()
		was = c.x
		c.x = c.u * c.wide - c.wide / 2
		for q, w in ((.17, .030), (.80, .026)): iron(c, np.exp(-((c.v - q) / (w * .8)) ** 8))
		c.mask = span(noise(*metres(c), .06, 7, 3), .34, .54)
		c.lay('#a59484', c.cover(np.abs(np.hypot(c.x, c.y - c.tall * .50) - .185) - .020) * .8)
		swirl(c, 0, c.tall * .50, .125, '#a59484', .024)
		c.mask = 1.0
		# (the break goes all round it, and is held)
		heat = dict(freezing=.7, corrupted=1.0, laststand=1.0)[now()]
		w, t = c.wide, c.tall
		broken(c, [(-.24 * w, .16 * t), (-.17 * w, .34 * t), (-.20 * w, .48 * t), (-.10 * w, .62 * t), (-.13 * w, .80 * t)], .040, heat, 7)
		broken(c, [(-.17 * w, .34 * t), (-.05 * w, .28 * t), (.04 * w, .36 * t), (.16 * w, .30 * t), (.30 * w, .40 * t)], .030, heat * .8, 7)
		broken(c, [(.16 * w, .30 * t), (.20 * w, .52 * t), (.13 * w, .70 * t)], .026, heat * .7, 4)
		broken(c, [(.38 * w, .20 * t), (.42 * w, .5 * t), (.36 * w, .78 * t)], .034, heat, 6)
		if now('corrupted'): brand(c, 0, t * .50, .15)
		c.lay(SOOT, span(c.v, .70, 1.0) * .45)
		c.x = was
	lo, hi = hp - .16, nk + .075
	shape = [(0, .250, .245), (.045, .285, .275), (.09, .262, .255), (.15, .33, .31), (.30, .445, .415), (.48, .475, .45), (.68, .42, .40), (.86, .31, .30), (.96, .255, .25), (1, .10, .10)]
	k.tube([(0, y, hi), (0, y, (lo + hi) / 2), (0, y + .02, lo)], shape, jar, ('hips', 'spine', 'chest'), 24, [0, .045, .09, .15, .22, .30, .39, .48, .58, .68, .77, .86, .96, 1], front=(0, -1, 0), fine=1.7)
	k.tube([(0, y, hi - .005), (0, y, hi - .06)], [(0, .235, .23), (1, .05, .05)], lambda c: (c.lay('#4a2c26', 1), burns(c, span(c.v, .2, .9), 1, .7)), ('chest',), 14, 2, off='flip', fine=.5)

	# (its lid, and the eyes under it)
	hd = skull(k, .30, .05)
	def within_(c):
		# (a face of a kind, that somebody pressed into the clay with a thumb: two hollows and a crack for a mouth)
		clay(c, '#70503f', .050, 1.0)
		c.front((0, 0, nk + .16), both=True)
		c.lay('#3a2624', bump(c.x, c.y, .072, .010, .056, .040) * .85)
		c.lay('#a07860', np.exp(-(far(c.x, c.y, [(.020, .030), (.070, .050), (.125, .036)])[0] / .010) ** 2) * .6)
		c.lay('#a07860', np.exp(-(far(c.x, c.y, [(0, .030), (0, -.020)])[0] / .010) ** 2) * .5)
		mouth = [(0, -.054), (.030, -.057), (.058, -.054), (.092, -.070)]
		c.lay('#2c1c1c', c.cover(far(c.x, c.y, mouth)[0] - .010))
		# (a spark in it at one end)
		burns(c, c.cover(far(c.x, c.y, mouth)[0] - .0040) * span(np.abs(c.x), .045, .080), np.exp(-(far(c.x, c.y, mouth)[0] / .022) ** 2) * span(np.abs(c.x), .03, .08) * .6, .1)
	k.egg((0, hd.at.y, nk + .16), (.185, .175, .13), within_, 'head', mirror=False, us=14, vs=8, fine=2.0)
	k.egg((.070, hd.at.y - .160, nk + .168), (.038, .024, .015), lambda c: burns(c, .35 + bump(c.u, c.v, .5, .5, .25, .25), 0, .45), 'head', us=8, vs=5, fine=1.2, share='eye')
	def lid(c):
		c.dull = 1.2
		glazed(c, BLACK, '#7a4c3c', bare=.55)
		c.flat()
		iron(c, span(c.v, .88, .91))
		c.x = c.u * c.wide - c.wide / 2
		broken(c, [(-.1 * c.wide, c.tall * .35), (-.06 * c.wide, c.tall * .65), (-.12 * c.wide, c.tall)], .030, .7, 5)
		broken(c, [(.22 * c.wide, c.tall * .4), (.26 * c.wide, c.tall * .7), (.20 * c.wide, c.tall)], .024, .5, 4)
	zz = nk + .235
	k.tube([(0, hd.at.y + .01, zz + .36), (0, hd.at.y + .01, zz + .18), (0, hd.at.y + .01, zz)], [(0, .012), (.05, .062), (.14, .075), (.22, .052), (.30, .060), (.42, .150), (.62, .245), (.84, .305), (.96, .320), (1, .285)], lid, 'head', 20,
		[0, .05, .14, .22, .30, .42, .52, .62, .74, .84, .92, .96, 1], front=(0, -1, 0), fine=1.5)

	# (limbs of clay, plates of stoneware; the owner's on its shoulders)
	k.arm(dark, 1.50, (0, 1), .8)
	k.shoulder(owners(.075, .020), 1.42, low=lambda s: 1.10 - .20 * s ** 2 + .06 * np.sin(s * 11), fine=1.8, vs=7, us=13, rim=.028, team=True)
	bindings(k, 'arm', (.16, .44), lambda c: rags(c, LINEN, .050), 1.50, 4, .018, share='bound')
	k.cuff(fired(lambda c: marks(c, 'fangs'), 'tb', .020), (.46, .98), 1.50, by=.022, flare=.05, end=.014, fine=1.4, rim=.018)
	k.fist(lambda c: (dark(c), knuckles(c)), 1.35)
	k.leg(dark, 1.45)
	k.greave(fired(lambda c: broken(c, [(0, 0), (c.wide * .06, c.tall * .5), (-.02 * c.wide, c.tall)], .018, .5, 4), 'tb', .018, BLACK), size=1.42, by=.022, top=.030, foot=.030)
	k.foot(lambda c: (glazed(c, '#7f746c'), c.lay(SOOT, span(c.v, .4, .9) * .6)), 1.40, high=1.25)

	# (a hide hung about its waist, at its sides and back, and a fur roped round its belly to keep the heat in)
	hung = k.strings('tabard', hp - .02, .20, (.36, .34), 'fb')
	def skirt_(c):
		hide(c, '#6b5044')
		drape(c, '#6b5044', 3, deep=.8)
		[patch(c, i, rgb(HIDE)) for i in (0, 2)]
		c.flat()
		frayed(c, .05)
	k.flap(P, math.pi, 1.5, .24, hung['b'], skirt_, team=False, hem=False, rip=.28, r=(.34, .335), top=hp + .03, flare=1.05, name='back', across=9)
	for s in (1, -1): k.flap(P, s * 1.25, .9, .30, hung['f'], skirt_, team=False, hem=False, rip=.34, r=(.35, .335), top=hp + .03, flare=1.05, name='side', across=7)
	zr = lo + (hi - lo) * .27
	hoop = lambda by, z: [(math.sin(a) * (.450 + by), y - math.cos(a) * (.425 + by), z) for a in np.linspace(0, math.tau, 25)]
	def rope(c):
		c.lay('#8a7860', 1)
		c.lay('#4a3a2e', np.exp(-((np.mod(c.v * 90 + c.u, 1) - .5) / .18) ** 2) * .8)
	belly = tube([(0, y, hi), (0, y, (lo + hi) / 2), (0, y + .02, lo)], [(a, w + .030, d + .030) for a, w, d in shape], (0, -1, 0))
	if not now('laststand'):
		fell = lambda u, v: belly(np.asarray(u), .56 + np.asarray(v) * (.25 + .07 * ragged(np.asarray(u) * 4, 3)))
		m.surf(fell, 28, 4, pelt, ('hips', 'spine'), both=True, off=(0, y, None), fine=1.1)
		for i in range(26):
			a = i / 26
			p = np.asarray(belly(np.array([a]), np.array([.80])), 'f8')[0]
			out = unit((p - V(0, y, p[2])) * V(1, 1, 0))
			m.surf(lock([p + V(0, 0, .05), p + out * .02 - V(0, 0, .04), p + out * .005 - V(0, 0, .13 + .04 * (i % 3))], .050, .5, tuple(out), .06), 4, 3, pelt, ('hips',), share='tuft', fine=1.0)
	k.tube(hoop(.012, zr + .07), [(0, .020), (1, .020)], rope, ('hips', 'spine'), 6, 24, front=(0, 0, 1), fine=.7)
	names = now('laststand')
	for i, a in enumerate((.42, .72, -.50, -.74, 1.0)):
		p = V(math.sin(a * math.pi) * .49, y - math.cos(a * math.pi) * .465, zr + .06)
		joints = tuple(r.chain('hung%d' % i, 'hips', [tuple(p), tuple(p - V(0, 0, .26))], stiff=.14, thick=.02, weight=1.8))
		big = .052
		trinkets.turned(k, p, [(0, .012), (.05, big * .6), (.09, big * 1.1), (.15, big * 1.25), (.20, big * .8), (.215, .001)], lambda c: (glazed(c, '#7f746c'), c.lay('#5a3a30', np.exp(-((c.v - .5) / .05) ** 4) * .8)), joints, 9, share='hung')
	if names:
		for i, a in enumerate((.15, -.18, .9)): k.charms('names%d' % i, V(math.sin(a * math.pi) * .47, y - math.cos(a * math.pi) * .445, zr + .06), [('tag', '#b5a898'), ('tag', '#a08878'), ('tag', '#c2b6a6')], .40, weight=1.5)
		shafts(k, [((.20, y - .36, ch + .10), (.4, -1, .4), .36, .013), ((-.30, y - .24, ch - .06), (-.8, -.8, .2), .24, .012), ((.05, y + .42, ch + .14), (.1, 1, .6), .44, .013)])
	if now('freezing'): icicles(k, [((math.sin(a) * .305, hd.at.y + .01 - math.cos(a) * .305, zz + .03), l) for a, l in ((.5, .10), (-.7, .13), (-1.0, .07), (2.4, .11), (1.6, .08))], 'head')
	if now('corrupted'):
		growths(k, [((s * .24, y - .20, nk - .06), (s * .8, -.5, .9), l, (s * -.3, 0, .8)) for s, l in ((1, .36), (-1, .30))], 'chest', .040)
		growths(k, [((s * .10, hd.at.y + .02, zz + .16), (s * .8, .1, .9), .30, (s * -.5, .1, .6)) for s in (1, -1)], 'head', .034)
		growths(k, [(on_limb(k, 'arm', t, .5)[0], (.6, .1, .9), l, (0, .3, .5)) for t, l in ((.60, .20), (.74, .24), (.86, .16))], ('lowerarm.l',), .030, mirror=True)
	return done(k, [('glaze_pestle', 'handslot.r'), ('kiln_door', 'handslot.l')], clips.swordsman(r, lh=(.22, .74, -.36), rh=(.62, .42, -.50)))


@person
def pyrecantor():
	"""It sang and things burnt; now it sings so that they will not go out. A great round singer in a scorched robe under a bearskin, a sun of black iron behind the head with half its rays gone, clay bells about the hem"""
	k = Kin('pyrecantor', 1.18, 1.22, belly=.055, waist=1.34, hips=1.12, shoulder=.262, neck=1.1)
	m, r = k.m, k.rig
	hp, ch, nk = k.hp, k.ch, k.nk
	ROBE = dict(freezing='#5d4b46', corrupted='#574750', laststand='#5f4b45')[now()]
	k.trunk(lambda c: (felt(c, ROBE, 3), c.front((0, 0, 0), both=True), stitches(c, [(.0, nk), (.0, hp)], '#a89880')), 1.3)
	def robe(c):
		felt(c, ROBE, 6, .95, 3)
		# (flames that somebody sewed along the foot of it, in cloth that has lost its colour)
		for i, a in enumerate(np.linspace(-.45, .45, 8)):
			low, tip = c.tall * 1.02, c.tall * (.62 - .10 * (i % 2))
			c.shape([((a - .055) * c.wide, low), ((a + .055) * c.wide, low), ((a + .02) * c.wide, c.tall * .84), (a * c.wide, tip)], '#8a6a4c', .002, .70, 3)
			stitches(c, [((a - .045) * c.wide, c.tall * .98), ((a - .01) * c.wide, c.tall * .80), (a * c.wide, tip + .02)], '#c9b89c', .016, .004)
		x, y = metres(c)
		c.lay('#3f3032', span(c.v + .20 * (noise(x, y, .09, 5, 4) - .5), .72, 1.02) * .80)
		hole = noise(x, y, .065, 12, 2)
		c.lay('#2c2022', span(hole, .72, .76) * span(c.v, .3, .6) * .9)
		c.flat()
		frayed(c, .06)
	k.robe(P, hp + .08, .04, (.345, .335), robe, folds=6, fold_=.034, fine=1.4, hem=False, rip=.12 if not now('laststand') else .30, down=10)
	k.belt(hides(lambda c: iron(c, c.cover(np.abs(np.mod(c.x + .06, .12) - .06) - .020))), high=.10, by=.032)
	k.arm(felts(ROBE, 0, foot=0), 1.05, (0, .6))
	k.sleeve(lambda c: (felt(c, ROBE, 5, .9, 2), c.lay('#3f3032', span(c.v + .15 * (noise(*metres(c), .07, 5, 3) - .5), .62, 1.0) * .75), c.flat(), frayed(c, .04)), .215, .094, 1.02, .08, inside=felts('#5a4844', 3))
	bindings(k, 'arm', (.60, .97), lambda c: rags(c, TEAM, .036), 1.04, 5, .012, team=True, share='bound')
	k.fist(lambda c: bare(c, .050), 1.0)
	k.foot(lambda c: rags(c, '#7c6c60', .05), 1.0, fine=.4)

	def stole(c):
		felt(c, '#a0a0a0', 5, .9, 2)
		for a, b, l, left in ((-.34, .60, .3, 0), (-.12, .74, -.2, 1), (.10, .62, .1, 0), (.36, .72, -.3, 1)): hand(c, c.wide * a, c.tall * b, .042, '#ffffff', 1, l, bool(left))
		frayed(c, .045, '#4c4c4c')
	k.over(lambda u: nk + .02, lambda u: nk - .26 - .12 * np.exp(-(u / .22) ** 2) - .08 * ragged(u * 2.2, 2), lambda u, v: .028 + .046 * np.sin(np.clip(v, 0, 1) * 1.9) + .008 * np.sin(u * 21) * v, stole, 14, 6, 1.5, .016,
		bones=('chest', 'neck', 'shoulder.l', 'upperarm.l'), both=True, team=True)
	mantle(k, lambda c: pelt(c, '#54463d'), lambda c: pelt(c, '#54463d'), nk + .065, .070, .070, .03, .12, .042, ('chest', 'neck', 'shoulder.l'), rows=2)

	def song(c, hd):
		mask(c, hd, 'tears', None, frown=-.6, thick=.8, look='narrow', eye=1.05, browhigh=.04, arch=.03, mouth=-.6)
		hd.on(c)
		c.mask = span(-c.out[..., 1], -.05, .3)
		c.shape([(0, .290), (.058, .278), (.084, .205), (.058, .125), (0, .108)], '#2c1a1a', .004, 1, 4)
		burns(c, c.cover(np.hypot(c.x / .75, c.y - .19) - .058), 0, .5)
		c.mask = 1.0
	hd = k.head(song, .275, jaw=1.12, jowl=1.12, wide=1.08, nose=1.0, cheek=1.3, neck=1.2, chin=.9, much=.85)
	k.cap(lambda c: (felt(c, '#5f4a46', 3, .8, 1), c.flat(), frayed(c, .03)), [(0, .86), (.14, .80), (.21, .52), (.32, .10), (.6, -.05), (1, -.10)], .11, 1.04, fine=1.4, both=True, inside=LINING)

	# (the sun behind: black iron, bent, its rays broken off here and there)
	c0 = V(*k.H(0, .52, .62))
	n = 14
	gone = {'freezing': (3, 8), 'corrupted': (), 'laststand': (1, 2, 5, 8, 9, 12)}[now()]
	long = [(.30 if i not in gone else .06) * (.84 + .3 * math.sin(i * 2.7) ** 2) * (1.25 if now('corrupted') else 1) for i in range(n)]
	at = lambda a, R: V(c0[0] + math.sin(a) * R, c0[1] - .03 * (R / .33) ** 2 + .02, c0[2] + math.cos(a) * R)
	def disc(u, v):
		a, v = np.asarray(u, 'f8') * math.tau, np.asarray(v, 'f8')
		R = .06 + v * .27
		return np.stack([c0[0] + np.sin(a) * R, c0[1] - .03 * (R / .33) ** 2 + .02 + .006 * np.sin(a * 5), c0[2] + np.cos(a) * R], -1)
	def sun(c):
		iron(c, None, '#787072')
		c.flat()
		for q, w in ((.10, .05), (.72, .05)): c.lay('#8c5a3c', np.exp(-((c.v - q) / w) ** 4) * .8)
		z = np.abs(np.mod(c.u * n, 1) - .5)
		c.lay('#2c2424', c.cover((np.hypot((z - .25) * 1.2, (c.v - .42) * 1.1) - .14) * .1) * .85)
		burns(c, c.cover((np.hypot((z - .25) * 1.2, (c.v - .42) * 1.1) - .10) * .1) * dict(freezing=.35, corrupted=1, laststand=.8)[now()])
		c.lay(SOOT, span(noise(*metres(c), .10, 4, 3), .48, .75) * .5)
	m.surf(disc, 42, 3, sun, ('head', 'chest'), both=True, fine=.8, rim=.024, rims='tb', off=(c0[0], c0[1] + 9, c0[2]))
	def ray(c):
		iron(c, None, '#787072')
		if now('freezing'): burns(c, span(c.v, .93, 1.0) * .8, span(c.v, .75, 1) * .5)
		else: burns(c, span(c.v, .45, 1.0) * span(noise(c.u * 4, c.v * .9, .30, c.seed + 5, 3), .36, .62) * .62, span(c.v, .2, .7) * .6)
	for i, l in enumerate(long):
		a = (i + .5) / n * math.tau
		if i in gone: m.surf(lock([at(a, .31), at(a, .34), at(a + .03, .33 + l)], .040, .45, (0, -1, 0), .7), 5, 2, lambda c: iron(c, None, '#787072'), ('head', 'chest'), share='stump')
		else: m.surf(lock([at(a, .30), at(a + .05 * math.sin(i * 3), .33 + l * .5), at(a + .10 * math.sin(i * 3), .33 + l)], .044, .40, (0, -1, 0), .04), 5, 4, ray, ('head', 'chest'), share='ray')

	for i, a in enumerate((.32, .70, 1.10, 1.50, -.32, -.70, -1.10, -1.50)):
		things = [('tag', '#b5a898'), ('tag', '#a08878')] if now('laststand') and i % 2 else [('bead', '#6a5f5e'), ('bell', '#8c7f75')]
		k.charms('bell%d' % i, k.spot(a, hp + .06, .055), things, .18 + .05 * (i % 2), joints=1, weight=1.8)
	k.book(-1.30, '#5c4038', '#7d7672', mark=None)
	k.gourd(1.30, .066, '#4a4042', '#7d7672', glow=FIRE[now()][1])
	def back_(c):
		felt(c, '#75584e', 5, .95, 4)
		c.lay(SOOT, span(c.v + .2 * (noise(*metres(c), .09, 4, 3) - .5), .55, 1.0) * .6)
		frayed(c, .07)
	k.cape(P, .10, (.215, .46), (.150, .36), back_, trimmed=False, team=False, rip=.24 if not now('laststand') else .5, across=8, down=10, inside=felts('#5a4844', 3))
	if now('corrupted'):
		growths(k, [((x, k.yn + .12, nk - .02), (x * 3.0, .5, .9), l, (x * -1.5, .2, 1)) for x, l in ((.16, .44), (.10, .34), (.21, .26))], 'chest', .030, mirror=True)
		ribs(k, (ch + .02, ch + .13), .20, .050, .026)
	if now('laststand'):
		k.strap(lambda c: rags(c, '#c2b6a6', .038, 0), 1, .090, .070, share='bandage')
		shafts(k, [((-.12, k.yn + .20, ch + .08), (-.3, 1, .4), .26, .011)])
	return done(k, [('fire_censer', 'handslot.r')], clips.caster(r))


def whiteware(c, tone=None, on=None, bare=.62):
	"""Her own ware: it was white. Grey in every crack now, smoked, the glaze gone from it in plates"""
	tone = tone or dict(freezing='#a8a29d', corrupted='#aaa2a6', laststand='#aba39a')[now()]
	glazed(c, tone, '#7a5a4c', on, .8, bare)
	x, y = metres(c)
	k = full(c, on)
	web = np.abs(noise(x, y, .050, c.seed + 71, 2) - .5)
	c.lay('#5a4c4c', np.exp(-(web / .012) ** 2) * k * .55)
	c.lay(SOOT, span(noise(x, y, .24, c.seed + 72, 4), .50, .80) * k * .55)


def faded(c, x, y, r):
	"""A flower she painted on it once, in a blue that has nearly gone"""
	keep = c.mask
	c.mask = keep * span(noise(*metres(c), .05, c.seed + 75, 3), .36, .56)
	for q, n, s, o in ((1.0, 7, .44, 0), (.62, 6, .36, .4), (.30, 4, .26, .1)):
		for i in range(n):
			a = o + math.tau * i / n
			d = np.hypot(c.x - x - math.cos(a) * r * q * .62, c.y - y - math.sin(a) * r * q * .62) / (r * s)
			c.lay('#56627a', span(d, 1.0, .85) * .60)
			c.lay('#8f98a8', span(d, .72, .30) * .45)
			c.lay('#333c50', np.exp(-((d - .96) / .08) ** 2) * .75)
	c.mask = keep


@person
def glazemother():
	"""Oma, who threw the first of them on her wheel and has outlived most: her gown is a vessel as tall as a man, broken so often that it is more staple than glaze, a hide roped about it, a town's worth of names on her belt"""
	k = Kin('glazemother', 1.16, 1.14, True, waist=1.10, chest=1.10, hips=1.10, belly=.020, ankle=.13, shin=.43, thigh=.43, shoulder=.245, upper=.30, fore=.275, hand=.158, head=.268, neck=.05, size=HERO)
	m, r = k.m, k.rig
	hp, ch, nk = k.hp, k.ch, k.nk
	end = now('laststand')
	heat = dict(freezing=.55, corrupted=1.0, laststand=1.0)[now()]
	k.trunk(lambda c: (felt(c, '#6f625c', 3), c.front((0, 0, 0), both=True), stitches(c, [(0, nk), (0, hp)], '#a89880')), 1.2)

	# (the vessel: a foot, a belly, a shoulder, a neck at her waist. It goes with her hips, and sways)
	top, low = hp + .115, .045
	prof = np.array([(0, .175), (.05, .205), (.14, .335), (.30, .455), (.46, .490), (.66, .425), (.84, .325), (.93, .300), (1, .335)])
	y0 = k.yn * .5
	T, R = curve(prof, 5).T
	# (a piece is out of its foot, and more of it on the last night)
	gone = lambda u: (.16 if end else .05) * np.exp(-((np.asarray(u) - .62) / .07) ** 2) + (.13 * np.exp(-((np.asarray(u) - .30) / .05) ** 2) if end else 0) + .012 * ragged(np.asarray(u) * 5, 4)
	def body(u, v):
		a, v = np.asarray(u, 'f8') * math.tau, np.asarray(v, 'f8') * (1 - gone(u))
		q = np.interp(v, T, R)
		return np.stack([np.sin(a) * q * .97, y0 - np.cos(a) * q, top + (low - top) * v], -1)
	def vessel(c):
		whiteware(c)
		c.flat()
		w, h = c.wide, c.tall
		c.x = c.u * w - w / 2
		for u, v, q in ((.02, .40, .140), (.98, .40, .140), (.25, .42, .125), (.74, .36, .120), (.50, .40, .150), (.38, .60, .090), (.13, .62, .085), (.88, .60, .085)): faded(c, (u - .5) * w, v * h, q)
		for q, t in ((.115, .010), (.80, .012), (.84, .005)): c.line([(-w * .5, h * q), (w * .5, h * q)], h * t, '#4a5468', 0, .55, smooth=0)
		broken(c, [(-.40 * w, .02 * h), (-.36 * w, .22 * h), (-.41 * w, .40 * h), (-.35 * w, .58 * h), (-.38 * w, .82 * h), (-.36 * w, h)], .036, heat, 9)
		broken(c, [(-.36 * w, .22 * h), (-.24 * w, .30 * h), (-.12 * w, .24 * h), (.02 * w, .33 * h), (.16 * w, .27 * h)], .026, heat * .8, 7)
		broken(c, [(.40 * w, .04 * h), (.43 * w, .30 * h), (.38 * w, .50 * h), (.42 * w, .74 * h), (.40 * w, h)], .034, heat, 8)
		broken(c, [(.43 * w, .30 * h), (.30 * w, .40 * h), (.20 * w, .36 * h)], .022, heat * .6, 4)
		broken(c, [(.05 * w, .52 * h), (.09 * w, .72 * h), (.03 * w, h)], .026, heat * .8, 5)
		iron(c, np.exp(-((c.v - .71) / .013) ** 8))
		if now('corrupted'): [brand(c, x * w, .48 * h, .10) for x in (-.5, .5)]
		c.lay(SOOT, span(c.v + .15 * (noise(*metres(c), .1, 9, 3) - .5), .78, 1.02) * .6)
	hipped = lambda p: {'hips': 1.0}
	m.surf(body, 30, [0, .05, .10, .17, .25, .34, .43, .52, .62, .72, .82, .90, .96, 1], vessel, hipped, fine=1.6, off=(0, y0, None), both=True, inside=lambda c: (c.lay('#4a3c3e', 1), c.lay('#33292c', span(c.v, 1, .4) * .7)), rim=.022, rims='b')
	round_vessel = lambda a, z, by: V(math.sin(a) * (np.interp(z, T, R) + by) * .97, y0 - math.cos(a) * (np.interp(z, T, R) + by), top + (low - top) * z)

	# (a hide roped about its belly, at the back and the sides, and the rope)
	def wrapped(c):
		hide(c, '#6b5044')
		drape(c, '#6b5044', 5, deep=.75)
		for i in (0, 2, 4): patch(c, i, rgb(HIDE))
		c.lay(SOOT, span(c.v, .5, 1.05) * .5)
		c.flat()
		frayed(c, .06)
	def skirt_(u, v):
		a, z = math.pi + (np.asarray(u, 'f8') - .5) * 4.1, .16 + (.52 - .16 * ragged(np.asarray(u) * 4, 7)) * np.asarray(v, 'f8')
		q = np.interp(z, T, R) + .028 + .022 * np.asarray(v) * (1 + np.cos(np.asarray(u) * 34))
		return np.stack([np.sin(a) * q, y0 - np.cos(a) * q, top + (low - top) * z], -1)
	m.surf(skirt_, 26, 7, wrapped, hipped, both=True, fine=1.1, off=(0, y0, None), rim=.018, rims='lrb')
	def rope(c):
		c.lay('#8a7860', 1)
		c.lay('#3a2c24', np.exp(-((np.mod(c.v * 80 + c.u, 1) - .5) / .18) ** 2) * .8)
	for z, sag in ((.20, .02), (.24, -.015)): m.surf(tube([tuple(round_vessel(a, z + sag * math.sin(a * 2), .045)) for a in np.linspace(0, math.tau, 25)], [(0, .016, .016), (1, .016, .016)], front=(0, 0, 1)), 6, 28, rope, hipped, share='rope', fine=.7)
	for i, a in enumerate((.55, .95, -.50, -.9, .22)):
		things = [('tag', '#b5a898'), ('tag', '#a08878'), ('tag', '#c2b6a6'), ('tag', '#9a8474')] if end or i % 2 else [('bead', '#6a5f5e'), ('tooth', '#a59787'), ('tooth', '#7d4a38')]
		k.charms('names%d' % i, round_vessel(a, .23, .065), things, .26 + .06 * (i % 3), weight=1.4)

	k.belt(hides(lambda c: (iron(c, c.cover(np.abs(np.mod(c.x + .05, .10) - .05) - .016)))), z=hp + .125, high=.085, by=.028)
	k.arm(lambda c: clay(c, None, .042, .9, joints=(.46, .54)), 1.12, (.55, 1), fine=1.3)
	k.sleeve(lambda c: (felt(c, '#75675f', 4, .9, 2), c.lay(SOOT, span(c.v, .5, 1.05) * .6), c.flat(), frayed(c, .035)), .190, .085, .60, .05, inside=felts('#544844', 3))
	bindings(k, 'arm', (.62, .97), lambda c: rags(c, TEAM, .032), 1.08, 6, .011, team=True, share='bound', fine=1.4)
	k.fist(lambda c: (bare(c, .036), c.lay('#b0a69c', span(noise(*metres(c), .03, 5, 3), .45, .62) * .55)), 1.0)

	def bowlplate(c):
		whiteware(c, '#a4a4a4')
		c.flat()
		hand(c, 0, c.tall * .50, .058, '#ffffff', .95, .2)
		broken(c, [(-.24 * c.wide, 0), (-.18 * c.wide, c.tall * .5), (-.28 * c.wide, c.tall)], .018, 0, 4)
		chipped(c, 'lrtb', .018, under='#57504f')
	k.shoulder(bowlplate, 1.24, low=lambda s: 1.10 - .10 * np.abs(np.cos(s * 7)) - .12 * np.exp(-((s - .5) / .2) ** 2), fine=2.2, us=13, rim=.022, team=True, one='l' if end else None)
	def shawl(c):
		felt(c, '#766861', 5, .9, 4)
		c.lay('#978a7e', span(np.abs(np.mod(c.v * 5, 1) - .5), .07, .04) * .6)
		frayed(c, .07)
	k.over(lambda u: nk + .050, lambda u: nk - .22 - .12 * np.exp(-(u / .22) ** 2) - .08 * ragged(u * 2.2, 5), lambda u, v: .026 + .040 * np.sin(np.clip(v, 0, 1) * 1.9) + .008 * np.sin(u * 21) * v, shawl, 14, 6, 1.6, .018, bones=('chest', 'neck', 'shoulder.l', 'upperarm.l'), both=True)
	mantle(k, pelt, pelt, nk + .060, .050, .050, .02, .095, .034, ('chest', 'neck', 'shoulder.l'), rows=2)

	hd, hair = hero(k, .262)
	hair.roots(.050)
	hair.strands(18)
	for i, s in enumerate((1, -1)): hair.along('loose%d' % i, [(s * .30, -.13, .52), (s * .33, -.17, .30), (s * .32, -.19, .08), (s * .33, -.15, -.18)], 'head')
	# (drawn up from all round into the lowest of the jars; locks of it have come down)
	for a in (*np.arange(-.27, .30, .06), .35, .42, .50, .58, .66, .75, .85, .95, -.35, -.42, -.50, -.58, -.66, -.75, -.85):
		edge = float(np.interp(abs(a), *np.array(hair.line).T))
		up = [(a * (1 + .05 * t), edge + (.93 - edge) * t, .030 + .050 * math.sin(min(t * 1.6, 1) * math.pi / 2)) for t in (.25, .5, .75, 1)]
		gathered = free(math.sin(a * math.pi) * .13, .06 - math.cos(a * math.pi) * .13, 1.13)
		hair.lock([(a, edge - .005, .0), *up, gathered], .072 if abs(a) < .55 else .088, flat=.34, tip=.7, lines=7, root=.35)
	for x, y, z, l in ((.285, -.14, .66, .62), (-.285, -.12, .64, .78), (.22, -.27, .74, .40), (-.30, .04, .60, .90), (.30, .06, .60, .84)):
		hair.lock([free(x, y, z), free(x * 1.16, y - .04, z - l * .35), free(x * 1.10, y - .06, z - l * .7), free(x * 1.22, y - .02, z - l)], .030, flat=.6, tip=.05, lines=7, bones=('head',))
	# (her hair is a stack of lidded jars; the topmost has lost its lid)
	def jar(z, w, hgt, look, n, lean=0.0):
		turned_ = [(-.01, .001), (0, w * .55), (hgt * .12, w * .86), (hgt * .42, w), (hgt * .78, w * .80), (hgt * .92, w * .60), (hgt, w * .62), (hgt + .01, w * .40), (hgt - .04, .001)]
		trinkets.turned(k, V(*k.H(lean, .06, z)), [tuple(q) for q in curve(np.array(turned_) * hd.h, 3)], look, 'head', 22, 1.8, share='jar%d' % n)
	def dark_jar(c):
		glazed(c, '#5f5557', '#7a4433', bare=.62)
		c.flat()
		c.x = c.u * c.wide - c.wide / 2
		broken(c, [(-.1 * c.wide, 0), (.0, c.tall * .5), (-.06 * c.wide, c.tall)], .012, heat * .8, 4)
	def white_jar(c):
		whiteware(c)
		c.flat()
		c.x = c.u * c.wide - c.wide / 2
		for a in (-.5, -.25, 0, .25, .5): faded(c, a * c.wide, c.tall * .48, c.tall * .22)
		broken(c, [(.10 * c.wide, 0), (.15 * c.wide, c.tall * .5), (.09 * c.wide, c.tall)], .012, heat * .8, 4)
	jar(1.43, .37, .37, dark_jar, 2)
	jar(1.735, .26, .30, white_jar, 3, .02)
	def pin(c):
		iron(c)
		burns(c, span(c.v, .90, 1.0) * (0 if now('freezing') else 1))
	for z, l in ((1.20, .66), (1.57, .50)): k.lock([(.0, .10, z), (l * .6, .10, z + .06), (l * 1.25, .08, z + .20)], .040, pin, share='pin', flat=1, sides=6, lines=3, tip=.4)
	for s in ('l', 'r'):
		x = .62 * 1.18 * (1 if s == 'l' else -1)
		trinkets.charms(k, 'drop.' + s, k.H(x * 1.08, .08, 1.36), [('tag', '#b5a898'), ('tag', '#a08878')] if end else [('bead', '#6a5f5e'), ('bead', '#8c4434'), ('tooth', '#a59787')], .28, parent='head', joints=2, weight=.9)
	def cloak(c):
		felt(c, '#9a9a9a', 5, .95, 0)
		for a, b, size, l, left in ((-.16, .40, .046, .2, 0), (.18, .46, .042, -.3, 1), (.02, .64, .050, .1, 0), (-.24, .72, .040, -.4, 1), (.26, .76, .044, .3, 0)): hand(c, c.wide * a, c.tall * b, size, '#ffffff', 1, l, bool(left))
		c.lay('#4c4c4c', span(c.v + .18 * (noise(*metres(c), .08, 5, 3) - .5), .70, 1.05) * .70)
		frayed(c, .08, '#4c4c4c')
	k.cape(P, 1.06, (.185, .40), (.20, .34), cloak, trimmed=False, rip=.24 if not end else .50, down=9, across=8, hug=.045, high=.0, inside=felts('#5d4d4a', 3), whole=True)
	if now('freezing'): icicles(k, [(tuple(round_vessel(a, 1.0, .0) + V(0, 0, .02)), l) for a, l in ((.4, .03),)] + [(k.H(.30, -.10, 1.44), .05), (k.H(-.22, -.20, 1.44), .07), (k.H(-.34, .0, 1.44), .04)], 'head')
	if now('corrupted'):
		growths(k, [(tuple(round_vessel(a, z, -.01)), (math.sin(a), -math.cos(a), .6), l, (0, 0, 1)) for a, z, l in ((.7, .42, .22), (-.62, .50, .18), (1.2, .55, .26), (-1.2, .46, .28), (.25, .62, .13))], 'hips', .030)
		growths(k, [(k.H(s * .30, .02, 1.60), (s * .8, -.1, .8), .20, (s * -.5, .1, .8)) for s in (1, -1)], 'head', .026)
		ribs(k, (ch + .02, ch + .11), .20, .046, .022)
	if end:
		k.strap(lambda c: rags(c, '#c2b6a6', .038, 0), 1, .085, .066, share='bandage')
		shafts(k, [(tuple(round_vessel(2.4, .30, -.02)), (.7, .7, .4), .26, .010), ((-.13, k.yn + .15, ch + .10), (-.4, 1, .4), .24, .010)], ('hips', 'chest'))
	return done(k, [('kiln_paddle', 'handslot.r'), ('great_charger', 'handslot.l')], clips.swordsman(r, lh=(.16, .62, -.60), rh=(.46, .34, -.50), rw=(.10, .40, .90)))


FUSE = '#9a8868'


@person
def fusewick():
	"""Half as tall as the rest and twice as loud, because somebody has to be: a kiln imp in a dead man's coat, his wick burnt down to a stump, two rockets left of all he ever made, a finger gone, grinning"""
	k = Kin('fusewick', 1.42, 1.44, belly=.040, waist=1.14, chest=.98, ankle=.10, shin=.24, thigh=.25, hipwide=.150, shoulder=.300, collar=.11, upper=.29, fore=.28, hand=.200, foot=.27, head=.34, stoop=.13, crane=.09, neck=.0, feet=.05, size=HERO)
	m, r = k.m, k.rig
	hp, ch, nk = k.hp, k.ch, k.nk
	end = now('laststand')
	IMP, DARK, PALE = dict(freezing=('#85625a', '#43302d', '#b0998a'), corrupted=('#8a6266', '#2c1c26', '#c0a0a0'), laststand=('#8a6254', '#432d29', '#b69a88'))[now()]
	h = k.strings('coat', hp + .05, .10, sides='fblr')

	def imp(c, heat=1.0):
		skin(c, IMP, '#74453a')
		x, y = metres(c)
		c.lay(PALE, span(noise(x, y, .09, c.seed, 3), .54, .84) * .45)
		c.lay(DARK, span(noise(x, y, .05, c.seed + 6, 3), .56, .82) * .60)
		d, _ = shards(x, y, .13, c.seed)
		c.lay('#241516', span(d, .0065, .0025) * .85)
		least = dict(freezing=.56, corrupted=.34, laststand=.44)[now()]
		here = span(noise(x, y, .14, c.seed + 9, 2), least, least + .08) * heat
		burns(c, span(d, .0045, .001) * here, np.exp(-d / .02) * here * .5)
		c.lay(SOOT, span(noise(x, y, .12, c.seed + 12, 3), .52, .78) * .45)

	def chest_(c):
		imp(c)
		c.front((0, 0, 0), both=True)
		c.lay(PALE, bump(c.x, c.y, 0, hp + .10, .15, .14) * .45)
		for b in ((.09, ch + .08, .09, .012), (0, ch + .10, .010, .08), (.0, hp + .06, .012, .014)): c.lay(DARK, bump(c.x, c.y, *b) * .8)
		for z in (ch - .01, ch - .07): fold(c, [(.09, z - .02), (.16, z + .01), (.23, z + .05)], .018, .7, IMP)
		stitches(c, [(-.02, ch + .02), (.05, ch - .04), (.09, ch - .12)], '#2a1c1c', .020, .006)
	k.trunk(chest_, 1.8)

	# (the coat of somebody much taller, cut off with a knife, belted with fuse)
	COAT = dict(freezing='#5f514b', corrupted='#574c54', laststand='#5c4c46')[now()]
	def tails(c):
		felt(c, COAT, 4, .95, 4)
		c.lay('#2f2728', span(c.v + .3 * (noise(*metres(c), .09, 8, 3) - .5), .72, 1.0) * .75)
		hole = noise(*metres(c), .060, 14, 2)
		c.lay('#241b1c', span(hole, .72, .76) * .9)
		c.lay('#7a4430', np.exp(-((hole - .715) / .012) ** 2) * .7)
		c.flat()
		frayed(c, .07)
	k.robe(P, hp + .08, .24, (.300, .300), tails, folds=5, open_=.26, hem=False, rip=.30 if not end else .46, name='coat', across=13, down=7)
	def vest(c):
		felt(c, COAT, 3, .85, 3)
		c.flat()
		c.lay(SOOT, span(noise(*metres(c), .10, 3, 3), .48, .78) * .5)
		frayed(c, .03)
	k.over(lambda u: nk - .01, lambda u: hp + .06 + .02 * ragged(u * 3, 2), lambda u, v: .024 + .010 * np.sin(v * math.pi), vest, 12, 7, 1.5, .018, both=True, u=(.13, 1), bones=('chest', 'spine', 'shoulder.l'))
	def fusebelt(c):
		hide(c, '#4c3a32')
		c.flat()
		for q in (.28, .72):
			on = np.exp(-((c.v - q) / .13) ** 6)
			c.lay(FUSE, on)
			c.lay('#43352a', on * span(np.sin((c.u * c.wide + c.v * .06) * 220), .2, .9) * .7)
			c.high = c.high + .006 * on
	k.belt(fusebelt, high=.10, by=.036)

	k.arm(imp, 1.34, (0, 1), fine=1.3)
	k.sleeve(vest, .150, .118, .50, .03, inside=LINING)
	bindings(k, 'arm', (.58, .97), lambda c: rags(c, TEAM, .042), 1.36, 5, .015, team=True, share='bound', fine=1.4)
	claws(k, lambda c: (imp(c, 0), c.lay(SOOT, span(c.v, .30, .95) * .60), knuckles(c)), nails, 1.16, .8, .6)
	k.leg(felts('#5f5450', 0, foot=0), 1.34, (0, .60), .12)
	bindings(k, 'leg', (.50, .99), lambda c: rags(c, LINEN, .050), 1.26, 6, .016, share='puttee')
	k.foot(lambda c: (rags(c, '#7c6c60', .06), c.lay(SOOT, span(c.v, .5, 1) * .6)), 1.30)
	k.shoulder(owners(.062, .020), 1.18, low=lambda s: 1.02 - .12 * s ** 2 + .06 * np.sin(s * 11), one='r', fine=1.9, team=True, rim=.024)
	def scarf(c):
		felt(c, '#a0a0a0', 0)
		for q in (.18, .4, .6, .82): fold(c, [(0, q), (.5, q + .08), (1, q)], .014, .85, '#a0a0a0')
	k.over(lambda u: nk + .040, lambda u: nk - .10 - .05 * np.exp(-(u / .2) ** 2) - .03 * ragged(u * 2, 4), lambda u, v: .036 + .034 * np.sin(v * math.pi), scarf, 11, 5, 1.4, .016, team=True, both=True, bones=('chest', 'neck'))
	k.tail('scarf.l', 'chest', [(.08, k.yn + .15, nk + .0), (.16, k.yn + .30, nk - .06), (.20, k.yn + .42, nk - .20), (.21, k.yn + .46, nk - .44)], .11, felts(TEAM, 2), team=True, front=(0, .4, 1), rip=.35)

	# (the face: a grin from ear to ear that he has worn so long it stays)
	hd, _ = hero(k, .345)
	for s in (1, -1):
		if s < 0 and end: continue
		trinkets.pendant(k, k.H(s * .392, .045, .425), iron, .030, 'ring', 'earring.' + 'lr'[s < 0], share='earring', parent='head')
	for x, z, l in ((.15, .86, .30), (.255, .745, .25)): k.lock([(x * .92, -.20 + x * .4, z - .03), (x * 1.3, -.32 + x * .4, z + l * .6), (x * 1.35, -.22 + x * .4, z + l)], .060, nails, share='horn', flat=.9, sides=6, lines=4)
	# (the wick, charred most of the way down: it swings, and what is left of its flame with it)
	wp = [k.H(0, .06, .92), k.H(0, .08, 1.24), k.H(0, .26, 1.52), k.H(0, .54, 1.58), k.H(0, .74, 1.42)]
	wc = r.chain('wick', 'head', wp, stiff=.32, thick=.0)
	def wick(c):
		cloth(c, FUSE, weave=.4)
		c.flat()
		c.lay('#4a3828', np.exp(-((np.mod(c.v * 9 + c.u * 1, 1) - .5) / .14) ** 2) * .85)
		c.lay('#2c2224', span(c.v + .1 * (noise(*metres(c), .03, 4, 2) - .5), .30, .55) * .9)
		burns(c, span(c.v, .88, .99), span(c.v, .74, .95), .4)
	m.surf(tube(wp, [(0, .17 * hd.h, .17 * hd.h), (.10, .115 * hd.h, .115 * hd.h), (.7, .075 * hd.h, .075 * hd.h), (1, .055 * hd.h, .055 * hd.h)], front=(1, 0, 0)), 8, 12, wick, tuple(wc) + ('head',), fine=1.3)
	size = dict(freezing=.50, corrupted=1.35, laststand=1.0)[now()]
	for dx, l, w in ((0, .62, .19), (.12, .44, .13), (-.12, .40, .13)):
		k.lock([(dx * .3 * size, .70, 1.40), (dx * size, .86, 1.42 + l * .45 * size), (dx * 1.3 * size, .98, 1.40 + l * size)], w * size, lambda c: burns(c, .35 + .65 * bump(c.u, c.v, .5, .2, .30, .50), 0, .95, .45 if now('corrupted') else 1), wc[-1], mirror=False, share='flame', flat=.55, sides=6, lines=6, fine=1.0)

	# (what he carries: a crate that was full of rockets, a keg either side)
	w_, f_, b_, y_ = k.round_(ch + .06)
	by = y_ + b_ + .155
	def planks(c):
		wood(c, '#6f5745')
		c.flat()
		n = c.u * 16
		g = np.exp(-((np.mod(n, 1) - .5) / .045) ** 2)
		c.lay('#241a1a', g * .9)
		c.high = c.high - .004 * g
		c.lay(SOOT, span(noise(*metres(c), .12, 5, 3), .46, .76) * .6)
		c.lay('#94826c', (np.mod(np.floor(n + .5) * 3, 5) == 1) * .35)
		c.mask = span(noise(*metres(c), .04, 8, 3), .36, .54)
		c.lay('#8a4434', np.exp(-((np.abs(np.mod(c.u + .125, .25) - .125) * c.wide - np.abs(c.v - .5) * c.tall * .30) / .012) ** 2) * span(np.abs(c.v - .5), .30, .28) * .9)
		c.mask = 1.0
		for q in (.16, .84): iron(c, np.exp(-((c.v - q) / .045) ** 4))
	m.surf(tube([(0, by, hp + .10), (0, by, nk - .02)], [(0, .001, .001), (.001, .225, .125), (.999, .245, .145), (1, .001, .001)], front=(0, 1, 0), square=14.0), 16, [0, .001, .5, .999, 1], planks, ('chest', 'spine'), fine=1.3, share='crate')
	left = ((-.10, -.03, .62, -.10), (.10, .03, .50, .16)) if not end else ((-.02, -.02, .74, .04),)
	for i, (x, y, l, t) in enumerate(left):
		a = V(x, by + y, nk - .10)
		d = unit(V(t, .10, 1))
		e = a + d * l
		def shell(c, i=i):
			cloth(c, ('#67504a', '#a39888')[i % 2], weave=.2)
			c.flat()
			c.lay('#5f4a3f', np.exp(-((np.mod(c.v * 5 + c.u, 1) - .5) / .16) ** 4) * (c.v < .58) * .7)
			c.lay(SOOT, span(noise(*metres(c), .05, 6, 3), .46, .72) * .6)
			iron(c, np.exp(-((c.v - .605) / .014) ** 4))
		m.surf(tube([tuple(a), tuple(a + d * l * .6), tuple(e)], [(0, .052, .052), (.60, .052, .052), (.62, .076, .076), (1, .002, .002)], front=(0, 1, 0)), 9, [0, .3, .60, .62, .82, 1], shell, 'chest', share='rocket%d' % i, fine=1.2)
		m.surf(tube([tuple(e), tuple(e + d * .05 + V(.01, .02, 0)), tuple(e + d * .10 + V(.03, .03, 0))], [(0, .008, .008), (1, .007, .007)]), 4, 4, lambda c: c.lay(FUSE, 1), 'chest', share='cord', fine=.5)
	def keg(c):
		wood(c, '#5f4838')
		c.flat()
		c.lay('#241a1a', np.exp(-((np.mod(c.u * 10, 1) - .5) / .06) ** 2) * .7)
		for q in (.24, .76): iron(c, span(np.abs(c.v - q), .040, .030))
		c.lay(SOOT, span(noise(*metres(c), .06, 6, 3), .46, .74) * .6)
	for s in (1, -1):
		if s < 0 and end: continue
		j = trinkets.swing(k, 'keg.' + 'lr'[s < 0], (s * (w_ + .055), by - .16, hp + .20), .26, stiff=.3, weight=1.4)
		trinkets.turned(k, (s * (w_ + .055), by - .16, hp + .02), [(-.12, .001), (-.118, .070), (-.06, .094), (0, .102), (.06, .094), (.118, .070), (.12, .001)], keg, tuple(j) if isinstance(j, (list, tuple)) else j, 11, 1.2, share='keg')
	sherds(k, 'shards', .9, .22, .07, names=end)
	if now('corrupted'):
		for i in range(4):
			z = nk - .02 - i * .11
			growths(k, [((s * .07, k.yn + k.round_(min(z, nk - .06))[2] - .02, z), (s * .7, .2, .8), .20 - .02 * i, (s * .3, 0, .6)) for s in (1, -1)], ('chest', 'spine'), .026)
		growths(k, [(k.H(s * .34, -.02, .74), (s * .9, -.2, .7), .20, (s * -.4, -.2, .9)) for s in (1, -1)], 'head', .036)
	if end:
		k.strap(lambda c: rags(c, '#c2b6a6', .040, 0), -1, .095, .060, share='bandage')
	return done(k, [('dragon_mortar', 'handslot.r')], clips.gunner(r, kick=1.5, rh=(.42, .02, -.60), re=(-.42, .90, -.06), hold=(.34, .02)))


# (registered here, for `build.py` to make them with each)
import states
for state in OTHERS: states.STATES[state] = again(state)
