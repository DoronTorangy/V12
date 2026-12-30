"""
What the Coldforge hold: things of the kiln and the hearth, made to carry, and now to kill with. Slag, black iron, burnt wood, brick, and rag about the
grip. A last coal in some of them. The owner's colour is a rag tied on. (The kit is `gear.py`'s; the stuffs are in `kiln.py`.)
"""
import math
import numpy as np
from brush import bump, curve, far, noise, rgb, span, within
from form import V, ragged, torn, tube
from gear import along, ball, haft, hanging, horned, knob
from kiln import DRIED, LINEN, SOOT, STONE, TEAM, UNDER, broken, burns, chipped, felt, frayed, glazed, hand, iron, rags, shards, worn
from stuff import full, metres, wood

makers = {}


def gear(fn):
	def make(m):
		fn(m)
		# (the owner's colour on it is as old as on them)
		for card in m.cards:
			if card.get('team'): card['paint'] = aged(card['paint'])
	makers[fn.__name__] = make
	return fn


def aged(paint):
	def draw(c):
		paint(c)
		worn(c)
	return draw


# ------------------------------------------------------------------ their stuffs
def beam(tone='#6a5040', burnt=.0):
	"""Split wood, dark with hands and smoke. `burnt`: how much of its upper end is char"""
	def paint(c):
		wood(c, tone)
		x, y = metres(c)
		c.lay(SOOT, span(noise(x, y, .09, c.seed + 3, 3), .45, .80) * .55)
		c.lay(rgb(tone) * .45, span(np.abs(noise(x * 3, y * .3, .03, c.seed + 5, 3) - .5), .03, .0) * .7)
		if burnt:
			up = span(c.v + .12 * (noise(x, y, .05, c.seed, 3) - .5), 1 - burnt, 1 - burnt * .55)
			c.lay('#3a2e2e', up * .9)
			d, _ = shards(x, y, .032, c.seed)
			c.lay('#7a6a66', np.exp(-((d - .004) / .002) ** 2) * up * .45)
			c.lay('#1f1718', span(d, .003, .001) * up)
			burns(c, span(d, .0028, .0008) * up * span(noise(x, y, .07, c.seed + 8, 2), .46, .60), up * np.exp(-d / .006) * .3)
	return paint


def bound(tone=LINEN, wide=.026, dirt=1.0):
	"""A grip wound in rag, black where the hand is"""
	def paint(c):
		rags(c, tone, wide, .5, dirt)
		c.lay(SOOT, np.exp(-((c.v - .5) / .28) ** 2) * .40)
	return paint


def slag(tone='#655a5c', heat=1.0, size=.075):
	"""What ran out of the kiln and went hard: glassy, pitted, split, a glow far down"""
	def paint(c):
		x, y = metres(c)
		base = rgb(tone)
		c.lay(base, 1)
		c.flat()
		big = noise(x, y, .10, c.seed + 2, 4, .6)
		c.lay(base * .55, span(big, .50, .78) * .75)
		c.lay(np.minimum(base * 1.45 + .05, 1), span(big, .44, .20) * .55)
		c.lay(UNDER, span(noise(x, y, .07, c.seed + 5, 3), .60, .78) * .55)
		c.high = c.high + .006 * big
		pit = noise(x, y, .016, c.seed + 7, 2)
		c.lay(base * .35, span(pit, .68, .76) * .8)
		c.high = c.high - .002 * span(pit, .68, .76)
		d, which = shards(x, y, size, c.seed)
		c.lay('#d8ccc4', np.exp(-((d - .006) / .0025) ** 2) * .40)
		c.lay('#1e1618', span(d, .0060, .0025))
		c.high = c.high - .005 * span(d, .006, .002)
		if heat:
			on = span(noise(x, y, .14, c.seed + 9, 2), .42, .58) * heat
			burns(c, span(d, .0050, .0014) * on, np.exp(-d / .012) * on * .8, .35)
	return paint


def shod(c):
	"""Iron, studded"""
	iron(c)
	c.flat()
	for q in np.linspace(.06, .94, max(int(max(c.wide, c.tall) / .055), 2)):
		at = (0, c.tall * q) if c.tall > c.wide else ((q - .5) * c.wide, c.tall * .5)
		c.dab(*at, .009, .009, '#a29a96', 1)


def coal(c):
	x, y = metres(c)
	c.lay('#4a3a38', 1)
	d, _ = shards(x, y, .045, c.seed)
	c.lay('#241a1a', span(d, .006, .002))
	c.lay('#b0a49c', span(noise(x, y, .05, c.seed + 4, 3), .60, .8) * .6)
	burns(c, span(d, .008, .001), np.exp(-d / .012) * .9, .7)


def rag(m, at, long, wide, lean=0.0, sway=.03, seed=1):
	"""A strip of the owner's colour, tied on, torn at its end"""
	at = V(*at)
	def fn(u, v):
		s, v = np.asarray(u, 'f8') - .5, np.asarray(v, 'f8')
		return np.stack([at[0] + s * wide * (1 + .5 * v) + lean * v + sway * .6 * np.sin(v * 5), at[1] - sway * np.sin(v * 6.5 + 1) * v + .010 * np.cos(s * 6), at[2] - long * v], -1)
	def paint(c):
		felt(c, TEAM, 2, .8)
		frayed(c, .05, '#4c4c4c')
	m.surf(torn(fn, .34, seed), 4, 7, paint, None, team=True, fine=1.2, both=True, off=(at[0], at[1] + 1, at[2]), share='rag')
	knob(m, at[2] - .012, [(0, .020), (.012, .036), (.030, .036), (.042, .020)], lambda c: rags(c, LINEN, .016), 8, 1.0, 'knot', (at[0] * .4, 0)) if abs(at[0]) < .07 else None


def hoop(m, at, r, wide, axis='x', deep=None, thick=.010, share='hoop', paint=shod):
	"""A band of iron round something square"""
	deep = deep or r
	ring = []
	for a in np.linspace(0, math.tau, 21):
		s, c = math.sin(a), math.cos(a)
		p, q = math.copysign(abs(s) ** .55, s) * r, math.copysign(abs(c) ** .55, c) * deep
		ring.append(tuple(V(*at) + (V(0, p, q) if axis == 'x' else V(p, 0, q) if axis == 'y' else V(p, q, 0))))
	front = dict(x=(1, 0, 0), y=(0, 1, 0), z=(0, 0, 1))[axis]
	along(m, ring, [(0, wide, thick), (1, wide, thick)], paint, 6, 20, front, 1.1, share, 4)


def lump(m, at, size, paint, seed=1, us=16, vs=10, fine=1.4, square=.6, share=None):
	"""A block of something that was not cut: square in the rough, no side of it straight"""
	at, size = V(*at), V(*size)
	def fn(u, v):
		a, b = np.asarray(u, 'f8') * math.tau, np.asarray(v, 'f8') * math.pi
		bend = lambda q: np.sign(q) * np.abs(q) ** square
		h = 1 + .060 * np.sin(a * 3 + seed) * np.sin(b * 3 + seed) + .045 * np.cos(a * 2 + seed * 2) * np.sin(b) + .030 * np.sin(a * 7 + b * 5 + seed)
		return np.stack([at[0] - bend(np.sin(a)) * np.sin(b) ** square * size[0] * h, at[1] + bend(np.cos(a)) * np.sin(b) ** square * size[1] * h, at[2] + bend(np.cos(b)) * size[2] * h], -1)
	m.surf(fn, us, vs, paint, None, fine=fine, off=tuple(at), share=share)


# ------------------------------------------------------------------ and the things
def brand(m, alive):
	"""Ashka's sword: black iron as long as a child is tall, poured in the floor of her first kiln and never ground straight. It broke once, and is bolted together. `alive` (0 to 1): what still burns in its seams"""
	haft(m, -.40, .10, .025, bound('#8f8276', .026), sides=8, fine=1.3)
	knob(m, -.475, [(0, .001), (.008, .034), (.045, .044), (.075, .038), (.09, .026)], iron, 8)
	out = [(-.048, .16), (.048, .16), (.082, .24), (.069, .34), (.086, .52), (.100, .72), (.129, .78), (.105, .84), (.109, 1.02), (.094, 1.16), (.031, 1.34), (-.023, 1.26), (-.082, 1.18), (-.076, 1.02),
		(-.098, .95), (-.072, .88), (-.076, .64), (-.072, .42), (-.067, .34), (-.082, .24)]
	crack = [(0, .18), (.012, .34), (-.014, .48), (.016, .62), (-.010, .78), (.018, .92), (-.004, 1.08), (.020, 1.22)]
	seams = [curve(crack, 4)] + [curve(line, 6) for line in ([(.0, .48), (.03, .53), (.056, .60)], [(.0, .78), (-.03, .83), (-.055, .80)], [(.01, .92), (.04, .96), (.070, 1.05)], [(.004, .34), (-.03, .40), (-.050, .37)])]
	def blade(c):
		iron(c, None, '#484047')
		c.flat()
		x, y = metres(c)
		inside_ = -within(c.x, c.y, c.outline)
		# (as it ran and set: long dull streaks, pits)
		c.lay('#332d34', span(noise(x * 2.6, y * .5, .060, 21, 4), .50, .74) * .60)
		c.lay('#625860', span(noise(x * 2.6, y * .5, .050, 27, 4), .54, .76) * .45)
		pit = noise(x, y, .014, 7, 2)
		c.lay('#2a252b', span(pit, .68, .78) * .7)
		c.high = c.high - .002 * span(pit, .68, .78)
		# (its edge has been beaten thin: a pale line, nicked, and never washed)
		rough = noise(c.x, c.y, .030, 5, 3)
		c.lay('#6f656a', c.cover(inside_ - .016 - .014 * (rough - .5)) * .85)
		c.lay('#c9bdb2', c.cover(inside_ - .0045) * span(noise(c.x, c.y, .050, 9, 2), .30, .52) * .85)
		c.lay(DRIED, c.cover(inside_ - .030) * span(noise(c.x, c.y, .10, 11, 4), .52, .66) * span(c.y, .55, .95) * .75)
		c.high = c.high - .004 * c.cover(inside_ - .016)
		# (its seams, thin and deep: orange, and never white)
		for i, line in enumerate(seams):
			q, t = far(c.x, c.y, line)
			wide = (.0050 if i == 0 else .0032) * (1.15 - .75 * t) * (.55 + .9 * noise(x, y, .045, 31 + i, 2))
			c.lay('#1f181b', np.exp(-(q / .012) ** 2) * .85)
			c.high = c.high - .005 * np.exp(-(q / .008) ** 2)
			coal = c.cover(q - wide) * span(noise(x, y, .11, 41 + i, 2), .62 - .42 * alive, .74 - .40 * alive)
			burns(c, coal * .58, np.exp(-(q / .020) ** 2) * .45 * alive, .35 * alive)
	m.poly(out, .044, blade, spine=[(0, .18), (0, .60), (.01, 1.0), (.03, 1.28)], ridge=.014, bevel=.008, fine=2.0)
	# (where it was broken: two straps of iron, bolted through)
	for z, lean, wide in ((.665, .030, .094), (.985, -.026, .110)):
		for y in (-.034, .034):
			along(m, [(-wide, y * .55, z - lean), (0, y * 1.1, z), (wide, y * .55, z + lean)], [(0, .024, .006), (1, .024, .006)], shod, 6, 4, (0, y, 0), 1.1, share='bar', square=4)
	# (the guard: what was a rail of the kiln's door)
	along(m, [(-.200, 0, .175), (-.13, 0, .125), (0, 0, .135), (.12, 0, .125), (.185, 0, .165)], [(0, .020, .026), (.3, .028, .034), (.7, .028, .034), (1, .018, .026)], shod, 7, 10, (0, 0, 1), 1.3, square=4)
	rag(m, (.03, -.030, .10), .24, .060, .04, seed=3)


@gear
def ember_brand(m):
	"""Ashka's, as she carries it: thin seams in it have not gone out"""
	brand(m, 1.0)


@gear
def ember_brand_laststand(m):
	"""The same on the last night: a coal here and there, and the rest dead"""
	brand(m, .15)


@gear
def ember_staff(m):
	"""A tree that burnt, broken off; a hoop of old stoneware in its fork, and in the hoop a coal hung on wire"""
	along(m, [(.014, 0, -.74), (-.018, .010, -.38), (.010, -.004, 0), (-.014, .006, .34), (.004, 0, .58)], [(0, .012, .012), (.3, .020, .018), (.6, .021, .023), (.8, .026, .024), (1, .034, .030)],
		beam('#665045', .42), 8, 10, fine=1.1)
	haft(m, -.12, .13, .0265, bound('#94877a', .022), sides=8, fine=1.2)
	z = .77
	for line, r in (([(.0, 0, .54), (-.12, .01, .60), (-.195, 0, .72), (-.185, -.02, .88), (-.12, -.02, .99)], .026), ([(.0, 0, .54), (.10, -.01, .62), (.180, 0, .70), (.205, .02, .82)], .023), ([(-.19, 0, .74), (-.27, -.03, .80), (-.29, -.03, .90)], .012)):
		horned(m, line, r, beam('#5b4840', .8), tip=.14, steps=8, sides=7, share='branch', fine=1.1)
	# (the hoop: three sherds of it are left)
	for a, b in ((.30, 1.90), (2.25, 3.65), (4.15, 5.70)):
		arc = [(math.sin(q) * .150, .0, z - math.cos(q) * .160) for q in np.linspace(a, b, 8)]
		along(m, arc, [(0, .012, .020), (.08, .024, .036), (.92, .024, .036), (1, .010, .018)], lambda c: (glazed(c, STONE, bare=.54), c.flat(), chipped(c, 'tb', .020)), 7, 8, (0, -1, 0), 1.3, 'sherd', 2.8)
	lump(m, (0, 0, z - .01), (.062, .056, .070), coal, 4, 10, 7, 1.4, .75)
	for a in (.95, 2.95, 4.9):
		far_ = V(math.sin(a) * .150, 0, z - math.cos(a) * .160)
		along(m, [tuple(far_), tuple(V(0, 0, z - .01) * .5 + far_ * .5 + V(0, -.012, 0)), (0, 0, z - .01)], [(0, .005, .005), (1, .005, .005)], iron, 5, 3, (0, -1, 0), .6, 'wire')
	rag(m, (.035, -.030, .52), .32, .060, .04, seed=3)
	for x, l in ((-.055, .15), (-.075, .22)):
		along(m, [(x, -.02, .58), (x - .01, -.03, .58 - l)], [(0, .004, .004), (1, .004, .004)], lambda c: c.lay('#7d6a58', 1), 4, 2, (0, -1, 0), .5, 'string')
		m.poly([(-.022, -.03), (.020, -.034), (.026, .012), (.004, .036), (-.024, .018)], .010, lambda c: (glazed(c, '#a89a8c'), c.flat()), at=(x - .01, -.03, .56 - l), share='hung')


@gear
def slag_maul(m):
	"""What ran out of the kiln, gone hard round the end of a roof beam, hooped with iron: it breaks gates"""
	haft(m, -.26, .60, .036, beam('#5f493c'), sides=8)
	haft(m, -.15, .18, .043, bound('#85776a', .040), sides=8, fine=1.0)
	knob(m, -.33, [(0, .001), (.01, .050), (.06, .058), (.09, .042)], iron, 8)
	def run(c):
		slag('#6b6061', 1.0, .11)(c)
		c.lay(SOOT, span(c.v, .72, 1.0) * .5)
	lump(m, (0, 0, .73), (.225, .175, .200), run, 1, 20, 12, 1.6, .58)
	for x in (-.115, .115): hoop(m, (x, 0, .73), .186, .028, 'x', .212, .013)
	for s, y, z, l in ((1, .05, .06, .12), (1, -.06, -.07, .10), (-1, .0, .05, .12), (-1, .07, -.08, .09)):
		horned(m, [(s * .19, y, .73 + z), (s * (.22 + l * .5), y, .735 + z), (s * (.22 + l), y, .75 + z)], .038, lambda c: (iron(c), c.lay('#a8a09c', span(c.v, .6, 1) * .6), c.lay(DRIED, span(c.v, .4, .9) * .5)), tip=.12, steps=4, share='spike')
	# (it dripped as it set)
	for x, y, l in ((-.10, -.08, .10), (.06, .09, .13), (.12, -.05, .07)): horned(m, [(x, y, .58), (x, y, .56 - l * .5), (x * 1.02, y, .55 - l)], .034, slag('#5f5455', 0), tip=.25, steps=4, share='drip')
	rag(m, (.050, -.040, .46), .34, .080, .05, seed=4)


@gear
def kiln_tongs(m):
	"""Long tongs, a live coal in them: the last of somebody's hearth"""
	def bar(c):
		iron(c)
		c.lay('#7a3a28', span(c.v, .74, .92) * .7)
		burns(c, span(c.v, .90, 1.0) * .55, span(c.v, .78, 1) * .7, .3)
	for s in (-1, 1):
		along(m, [(s * .055, 0, -.24), (s * .030, 0, -.08), (s * .022, 0, .10), (s * -.012, s * .012, .26), (s * -.085, 0, .42), (s * -.105, 0, .54), (s * -.030, 0, .66)],
			[(0, .018, .018), (.4, .020, .020), (.8, .021, .024), (1, .012, .024)], bar, 6, 12, fine=1.0, share='bar')
		along(m, [(s * .053, 0, -.235), (s * .033, 0, -.11), (s * .025, 0, .02)], [(0, .026, .026), (1, .026, .026)], bound('#8d7f72', .024), 7, 3, fine=1.1, share='wrap')
	along(m, [(0, -.034, .235), (0, .034, .235)], [(0, .028, .028), (1, .028, .028)], iron, 8, 1, (0, 0, 1), .8)
	lump(m, (0, 0, .545), (.080, .070, .085), coal, 3, 11, 8, 1.3, .8)


@gear
def ash_rake(m):
	"""For the mouth of the kiln: iron teeth, two of them gone, their ends still hot. It has been used on more than ash"""
	haft(m, -.42, .70, .019, beam('#66503f', .22), .012)
	haft(m, -.12, .12, .024, bound('#85776a', .024), sides=8, fine=1.1)
	knob(m, .62, [(0, .022), (.01, .034), (.08, .036), (.10, .024)], iron, 8)
	m.poly([(-.035, .69), (.035, .69), (.060, .715), (.17, .705), (.185, .745), (.05, .775), (0, .79), (-.05, .775), (-.185, .745), (-.17, .705), (-.060, .715)], .040, shod, spine=[(-.16, .73), (0, .74), (.16, .73)], ridge=.008, fine=1.3)
	def tooth(c):
		iron(c)
		burns(c, span(c.v, .86, 1.0) * .55, span(c.v, .66, .95) * .8, .3)
	for x, long in ((-.155, 1), (-.078, 1.05), (0, .45), (.078, 1), (.155, .9)):
		horned(m, [(x, 0, .745), (x * 1.04, -.050 * long, .770), (x * 1.10, -.125 * long, .750), (x * 1.14, -.170 * long, .745 - .080 * long)], .020, tooth, share='tooth', steps=7, front=(0, 0, 1))
	rag(m, (.028, -.022, .58), .20, .045, .03, seed=6)


@gear
def slag_scatter(m):
	"""Along +X: two pipes out of the bellows of a kiln, wired to a plank. It has burst once, and been bound"""
	def stock(c):
		beam('#5c4639')(c)
		c.flat()
		iron(c, c.cover(np.abs(c.x + .395 + .1 * c.y) - .018))
		for x, y in ((-.05, .01), (.12, .02), (.20, .02)): c.dab(x, y, .010, .010, '#8c8480', 1)
	m.poly([(-.40, -.150), (-.420, -.03), (-.385, .040), (-.28, .034), (-.16, .040), (-.05, .075), (.10, .075), (.24, .050), (.24, -.018), (.10, -.036), (.01, -.040), (-.022, -.115), (-.068, -.112), (-.066, -.046), (-.18, -.060), (-.29, -.118)],
		.070, stock, spine=[(-.34, -.05), (-.18, -.010), (.0, .018), (.22, .015)], ridge=.012, bevel=.012, fine=1.5)
	def pipe(c):
		iron(c, None, '#6b6362')
		c.flat()
		for q in (.05, .40, .72):
			c.lay('#3a3234', span(np.abs(c.v - q), .036, .026))
			c.high = c.high + .003 * span(np.abs(c.v - q), .030, .022)
		c.lay('#8a4a34', span(np.abs(c.v - .56), .10, .02) * .5)
		c.lay(SOOT, span(c.v, .86, 1) * .8)
		burns(c, 0, span(c.v, .06, .0) * .6)
	for s, long in ((-1, .60), (1, .565)):
		along(m, [(-.06, s * .041, .060), (.18, s * .042, .060), (.42, s * .047, .060), (long, s * .054, .060)], [(0, .036, .036), (.08, .046, .046), (.42, .041, .041), (.72, .040, .040), (.90, .052, .052), (1, .066, .066)], pipe, 10, [0, .08, .22, .42, .58, .72, .82, .90, 1], (0, 0, 1), 1.4, share='barrel')
		ball(m, (long - .008, s * .054, .060), (.006, .056, .056), lambda c: (c.lay('#241a1a', 1), burns(c, bump(c.u % .5, c.v, .25, .5, .10, .16) * .5, .5, .2)), 10, 4, .8, share='bore')
	for x in (.13, .34): along(m, [(x, math.sin(a) * .100, .058 + math.cos(a) * .056) for a in np.linspace(0, math.tau, 15)], [(0, .014, .014), (1, .014, .014)], bound('#8f8276', .020), 6, 16, (1, 0, 0), .9, share='tie')
	# (the coal that sets it off, in an iron cage)
	lump(m, (-.035, 0, .100), (.055, .055, .044), coal, 5, 10, 7, 1.3, .8)
	for y in (-.04, 0, .04): along(m, [(-.098, y, .070), (-.075, y, .135), (.005, y, .135), (.030, y, .070)], [(0, .007, .007), (1, .007, .007)], iron, 5, 6, (0, -1, 0), .7, share='cage')
	horned(m, [(-.095, 0, .115), (-.135, 0, .155), (-.125, 0, .195)], .016, iron, steps=4)
	along(m, [(-.060, 0, -.030), (-.035, 0, -.092), (.040, 0, -.092), (.062, 0, -.028)], [(0, .0075, .0075), (1, .0075, .0075)], iron, 5, 6, (0, -1, 0), .6)
	along(m, [(.26, 0, -.006), (.44, 0, -.002)], [(0, .042, .036), (.5, .048, .040), (1, .042, .036)], bound('#85776a', .026), 9, 4, (0, 0, -1), 1.1)
	rag(m, (-.33, -.036, -.11), .24, .060, .02, seed=7)


@gear
def glaze_pestle(m):
	"""What it was ground with: a pestle as long as an arm, hooped where it split, what it was last used on not washed off"""
	haft(m, -.20, .40, .036, beam('#5f493c'), sides=9)
	haft(m, -.12, .14, .043, bound('#85776a', .036), sides=9, fine=1.0)
	knob(m, -.28, [(0, .001), (.02, .048), (.06, .054), (.10, .038)], iron, 9)
	def head(c):
		glazed(c, '#756a68', bare=.54)
		c.flat()
		c.x = c.u * c.wide - c.wide / 2
		for x in (-.36, .02, .31): broken(c, [(x * c.wide, c.tall * .06), ((x + .05) * c.wide, c.tall * .45), ((x - .02) * c.wide, c.tall * .92)], .026, .7, 0)
		c.lay(SOOT, span(c.v, .62, .95) * .7)
		c.lay(DRIED, span(noise(*metres(c), .08, 4, 3) + .35 * c.v, .78, .90) * .85)
	knob(m, .36, [(0, .040), (.05, .070), (.12, .098), (.22, .125), (.34, .152), (.44, .154), (.52, .125), (.56, .060), (.57, .001)], head, 14, 1.8)
	for z, r in ((.50, .104), (.66, .144)): knob(m, z, [(0, r), (.004, r + .012), (.034, r + .020), (.038, r + .008)], shod, 14, 1.1)
	rag(m, (.055, -.036, .32), .28, .065, .04, seed=8)


@gear
def kiln_door(m):
	"""The door of the kiln it came out of: arched, a span thick, barred with iron, a corner of it gone and arrows in the rest"""
	out = [(-.33, -.46), (-.36, -.10), (-.35, .22), (-.24, .46), (0, .56), (.17, .50), (.22, .38), (.31, .33), (.35, .10), (.36, -.10), (.34, -.40), (.22, -.49), (0, -.50)]
	def front(c):
		glazed(c, '#a4a4a4', '#5a5557', sheen=.8, bare=.62)
		c.flat()
		hand(c, .0, -.03, .125, '#ffffff', 1, .12)
		broken(c, [(.22, .40), (.10, .20), (.16, .02), (.05, -.20), (.12, -.50)], .030, 0, 5)
		broken(c, [(.10, .20), (-.12, .13), (-.34, .20)], .022, 0, 4)
		chipped(c, 'lrtb', .030, under='#57504f')
	m.poly(out, .100, front, at=(0, -.10, 0), spine=[(0, -.25), (0, .28)], ridge=.055, bevel=.026, fine=1.7, team=True)
	for z in (-.27, .25):
		along(m, [(-.37, -.13, z), (-.18, -.178, z), (0, -.192, z), (.18, -.178, z), (.36, -.13, z)], [(0, .034, .012), (1, .034, .012)], shod, 6, 8, (0, -1, 0), 1.1, share='bar', square=4)
	for x, z, way in ((-.20, .02, (-.3, -1, .4)), (.22, -.10, (.2, -1, .2)), (.10, .34, (.1, -1, .6))):
		p, w = V(x, -.15, z), V(*way) / np.linalg.norm(way)
		along(m, [tuple(p), tuple(p + w * .14)], [(0, .009, .009), (1, .008, .008)], lambda c: (wood(c, '#6d5442'), c.lay('#d8c4a4', span(c.v, .88, .95))), 5, 1, (0, 0, 1), .8, share='shaft')
	rag(m, (-.26, -.17, -.40), .22, .080, .02, seed=9)


@gear
def fire_censer(m):
	"""A rod with a crook, and on a chain a pot of fired clay with holes in it, the last fire of a temple inside"""
	along(m, [(.008, 0, -.70), (-.014, .008, -.34), (.008, 0, 0), (-.004, 0, .50), (.02, 0, .72), (.12, 0, .86), (.25, 0, .84), (.27, 0, .74)], [(0, .017, .017), (.3, .021, .021), (.7, .023, .023), (1, .013, .013)], beam('#5f493c', .3), 8, 18, fine=1.1)
	haft(m, -.12, .13, .028, bound('#8a7a6c', .024), sides=8, fine=1.2)
	x = .27
	for i in range(5):
		z = .755 - i * .034
		ring = [(x + math.sin(a) * .015 * (i % 2 == 0), math.sin(a) * .015 * (i % 2), z + math.cos(a) * .024) for a in np.linspace(0, math.tau, 9)]
		along(m, ring, [(0, .0055, .0055), (1, .0055, .0055)], iron, 4, 8, (0, -1, 0) if i % 2 == 0 else (1, 0, 0), .6, share='link')
	def pot(c):
		glazed(c, '#7f746c')
		c.flat()
		c.lay(SOOT, span(c.v, .30, .75) * .6)
		holes = c.cover((np.hypot((np.mod(c.u * 6, 1) - .5) * c.wide / 6, (c.v - .32) * c.tall) - .026))
		holes = np.maximum(holes, c.cover((np.hypot((np.mod(c.u * 6 + .5, 1) - .5) * c.wide / 6, (c.v - .47) * c.tall) - .017)))
		c.lay('#33211f', holes)
		burns(c, holes * .8, np.exp(-np.abs(c.v - .38) / .12) * .5, .8)
		iron(c, np.exp(-((c.v - .60) / .025) ** 8))
		c.x = c.u * c.wide - c.wide / 2
		broken(c, [(.20 * c.wide, 0), (.24 * c.wide, c.tall * .3), (.17 * c.wide, c.tall * .55)], .016, .8, 3)
	knob(m, .24, [(0, .040), (.02, .060), (.06, .118), (.13, .142), (.17, .138), (.175, .118), (.24, .098), (.25, .130), (.29, .070), (.33, .030), (.36, .022), (.38, .001)], pot, 14, 1.7, at=(x, 0))
	for a, l in ((.6, .13), (2.4, .17), (4.4, .11)):
		p = (x + math.sin(a) * .12, math.cos(a) * .12, .31)
		along(m, [p, (p[0], p[1], p[2] - l)], [(0, .004, .004), (1, .004, .004)], lambda c: c.lay('#7d6a58', 1), 4, 2, (0, -1, 0), .5, 'string')
		m.poly([(-.022, -.03), (.020, -.034), (.026, .012), (.004, .036), (-.024, .018)], .010, lambda c: glazed(c, '#a89a8c'), at=(p[0], p[1], p[2] - l - .02), share='hung')
	rag(m, (.045, -.030, .50), .32, .062, .05, seed=10)


@gear
def great_charger(m):
	"""A dish as broad as a table, broken in five and stapled, a bite out of its rim, a hand of the owner's colour on it: it has stopped axes"""
	R, cz = .45, .02
	bite = lambda u: 1 - .17 * np.exp(-((np.asarray(u) - .13) / .035) ** 2) - .07 * np.exp(-((np.asarray(u) - .71) / .025) ** 2) - .010 * ragged(np.asarray(u) * 9, 3)
	def dish(u, v):
		a, v = np.asarray(u, 'f8') * math.tau, np.asarray(v, 'f8')
		r = R * v * (1 + (bite(u) - 1) * v ** 3)
		return np.stack([np.sin(a) * r, -.150 + .085 * v ** 2 - .022 * span(v, .80, .72) * span(v, .60, .72) + .012 * np.cos(a * 12) * span(v, .85, 1), cz + np.cos(a) * r * 1.06], -1)
	def face(c):
		# (painted from its middle out: the card's own x and y are laid over the dish)
		a, r = c.u * math.tau, c.v * R
		c.x, c.y = (np.sin(a) * r).astype('f4'), (np.cos(a) * r).astype('f4')
		glazed(c, '#a4a4a4', '#5a5557', sheen=.8, bare=.64)
		c.flat()
		x, y = c.x, c.y
		web = np.abs(noise(x, y, .050, 71, 2) - .5)
		c.lay('#4c4648', np.exp(-(web / .012) ** 2) * .55)
		for q, w in ((.72, .010), (.90, .006)): c.lay('#5a5557', np.exp(-(np.abs(c.v - q) / w) ** 4) * .7)
		hand(c, .01, -.02, .150, '#ffffff', 1, -.15)
		for line in ([(-.02, .05), (.06, .22), (.02, .44)], [(-.02, .05), (.20, .02), (.44, .10)], [(-.02, .05), (.08, -.20), (.26, -.38)], [(-.02, .05), (-.16, -.16), (-.20, -.42)], [(-.02, .05), (-.24, .12), (-.42, .16)]): broken(c, line, .020, 0, 3)
		c.lay(SOOT, span(noise(x, y, .16, 74, 4), .50, .78) * .45)
	m.surf(dish, 34, [0, .15, .35, .55, .66, .74, .86, 1], face, None, fine=1.8, wide=R * 3.0, tall=R * 1.05, off=(0, .6, 0), both=True, inside=lambda c: glazed(c, '#7a7072'), rim=.026, rims='b', team=True)
	haft(m, -.12, .12, .020, bound('#85776a', .022))
	rag(m, (.33, -.06, -.18), .28, .080, .03, seed=11)


@gear
def kiln_paddle(m):
	"""What pots are drawn from the fire with: long, iron, broad at its end, and one edge of it has been ground"""
	haft(m, -.46, .52, .024, beam('#5f493c', .25), sides=8)
	haft(m, -.24, .12, .029, bound('#85776a', .026), sides=8, fine=1.1)
	knob(m, -.52, [(0, .001), (.01, .034), (.05, .038), (.08, .026)], iron, 8)
	for z in (.36, .46): knob(m, z, [(0, .026), (.006, .036), (.036, .038), (.042, .028)], iron, 8)
	def blade(c):
		iron(c, None, '#6d6564')
		d = -within(c.x, c.y, c.outline)
		keen = c.cover(d - .024) * span(c.x, -.02, .05)
		c.lay('#b9b1ab', keen * .85)
		c.lay('#3a3234', np.exp(-((d - .030) / .005) ** 2) * .5)
		c.lay('#3a2e2e', span(noise(c.x, c.y, .12, 5, 4) + .4 * (c.y - .8), .50, .75) * .7)
		c.lay('#8a4a34', span(np.abs(c.y - .78 + .05 * noise(c.x, c.y, .06, 6, 2)), .05, .0) * .4)
		c.lay(DRIED, span(noise(c.x, c.y, .07, 8, 3) + .5 * keen, .72, .86) * .8)
		for x, y in ((0, .585), (0, .66)): c.dab(x, y, .012, .012, '#8c8480', 1)
	m.poly([(-.05, .50), (-.115, .56), (-.185, .66), (-.205, .80), (-.190, .98), (-.110, 1.08), (-.02, 1.10), (.02, 1.06), (.06, 1.10), (.120, 1.07), (.190, .98), (.207, .80), (.187, .74), (.192, .68), (.115, .56), (.05, .50)], .036, blade, spine=[(0, .55), (0, 1.0)], ridge=.014, fine=1.7)
	rag(m, (.034, -.030, .42), .30, .066, .05, seed=12)


@gear
def dragon_mortar(m):
	"""Along +X: a dragon of fired clay, hollow, its mouth as wide as a bucket. One horn is off, its jaw has been wired back on; it still bites"""
	def stock(c):
		beam('#5c4639')(c)
		c.flat()
		for x, y in ((-.30, -.02), (.02, .03), (.11, .03)): c.dab(x, y, .012, .012, '#8c8480', 1)
	m.poly([(-.36, -.130), (-.385, -.01), (-.34, .045), (-.20, .045), (-.05, .085), (.14, .085), (.16, -.030), (.02, -.040), (-.020, -.120), (-.070, -.118), (-.066, -.046), (-.18, -.050), (-.27, -.110)], .084, stock, spine=[(-.30, -.03), (-.14, .0), (.10, .03)], ridge=.014, bevel=.014, fine=1.5)
	def body(c):
		glazed(c, '#857a72', bare=.60)
		c.flat()
		ring = np.hypot(np.mod(c.u * 9 + .5 * np.mod(np.floor(c.v * 13), 2), 1) - .5, np.mod(c.v * 13, 1))
		c.lay('#4a3a38', np.exp(-((ring - .52) / .09) ** 2) * span(c.v, .68, .60) * .8)
		c.high = c.high - .003 * np.exp(-((ring - .52) / .09) ** 2) * span(c.v, .68, .60)
		for q in (.08, .36, .64): iron(c, span(np.abs(c.v - q), .026, .020))
		c.x = c.u * c.wide - c.wide / 2
		broken(c, [(.10 * c.wide, c.tall * .12), (.16 * c.wide, c.tall * .30), (.08 * c.wide, c.tall * .5), (.14 * c.wide, c.tall * .80)], .020, .9, 5)
		broken(c, [(-.30 * c.wide, c.tall * .40), (-.26 * c.wide, c.tall * .6), (-.33 * c.wide, c.tall * .95)], .020, .6, 4)
		c.lay(SOOT, span(c.v, .74, 1) * .75)
	along(m, [(-.10, 0, .110), (.15, 0, .115), (.42, 0, .120), (.62, 0, .125), (.78, 0, .130)], [(0, .080, .080), (.06, .118, .118), (.35, .125, .125), (.62, .112, .112), (.80, .135, .135), (1, .185, .185)], body, 14, [0, .06, .2, .35, .5, .62, .72, .80, .90, 1], (0, 0, 1), 1.6)
	ball(m, (.745, 0, .130), (.012, .158, .158), lambda c: (c.lay('#241818', 1), burns(c, span(np.abs(c.v - .5), .26, .05) * .45, .6, .4)), 14, 5, .9, share='bore')
	old = lambda c: (glazed(c, '#6a5f5c', bare=.6), c.lay(SOOT, span(c.v, .5, 1) * .5))
	for s in (-1, 1):
		line = [(.50, s * .075, .235), (.40, s * .120, .320), (.24, s * .150, .345), (.12, s * .140, .400)]
		if s > 0: horned(m, line, .036, old, steps=7, share='horn')
		else: horned(m, line[:2] + [(.35, s * .13, .335)], .036, old, tip=.60, steps=3, share='stump')
		ball(m, (.600, s * .118, .220), (.040, .030, .036), lambda c: (c.lay('#33211f', 1), burns(c, bump(c.u, c.v, .5, .5, .30, .22), 0, .5)), 8, 6, share='eye')
		horned(m, [(.62, s * .06, .262), (.60, s * .13, .272), (.53, s * .165, .245)], .024, old, steps=4, share='brow')
	for i, a in enumerate(np.linspace(0, math.tau, 13)[:-1]):
		if i in (3, 8): continue
		y, z = math.sin(a), math.cos(a)
		horned(m, [(.765, y * .170, .130 + z * .170), (.835, y * .178, .130 + z * .178), (.885, y * .135, .130 + z * .135)], .024, lambda c: (glazed(c, '#a59787', bare=.66), c.lay(DRIED, span(c.v, .5, .95) * .5)), steps=3, share='tooth')
	for x, q in ((.10, .075), (.26, .085), (.42, .070)): horned(m, [(x, 0, .225), (x - .03, 0, .235 + q * .7), (x - .07, 0, .235 + q * 1.2)], .034, old, flat=.35, steps=4, share='fin')
	along(m, [(-.060, 0, -.030), (-.035, 0, -.100), (.045, 0, -.100), (.066, 0, -.028)], [(0, .0085, .0085), (1, .0085, .0085)], iron, 5, 6, (0, -1, 0), .6)
	along(m, [(.22, 0, -.010), (.46, 0, -.002)], [(0, .048, .040), (.5, .054, .044), (1, .048, .040)], bound('#85776a', .028), 9, 4, (0, 0, -1), 1.1)
	rag(m, (-.30, -.044, -.09), .26, .075, .02, seed=13)
	m.pieces = [dict(p, p=p['p'] * .80) for p in m.pieces]


# ------------------------------------------------------------------ what flies (`SHOTS` in gear.py)
def fire_tail(c):
	c.lay('#e2561c', 1)
	c.lay('#ffb050', span(c.v, .55, .05) * span(np.abs(c.u - .5), .5, .2))
	c.lay('#7a2a18', span(c.v, .62, 1) * .75)
	c.glow = np.maximum(c.glow, .8)


def slagball(m):
	"""A lump of slag, still running"""
	lump(m, (0, 0, .78), (.21, .21, .22), slag('#4f4344', 1.6, .13), 3, 14, 10, 1.5, .85)
	for i in range(5):
		a = i / 5 * math.tau
		s, c = math.sin(a), math.cos(a)
		along(m, [(s * .13, c * .13, .82), (s * .22, c * .22, .62), (s * .13, c * .13, .34), (s * (.02 + .02 * i), c * .05, .03 * i)], [(0, .06, .03), (.3, .13, .05), (.7, .07, .03), (1, .004, .004)], fire_tail, 6, 6, (s, c, 0), .8, share='flame')


def slagpot(m):
	"""A pot of it, stopped with a rag"""
	def pot(c):
		glazed(c, '#6a5f5c')
		x, y = metres(c)
		d, _ = shards(x, y, .16, 4)
		c.lay('#241818', span(d, .012, .004))
		burns(c, span(d, .009, .002), np.exp(-d / .03) * .8, .9)
		iron(c, np.exp(-((c.v - .16) / .05) ** 8))
	knob(m, 0, [(1.0, .001), (.96, .18), (.80, .34), (.52, .42), (.26, .34), (.12, .22), (.06, .26), (0, .24)], pot, 14, 1.3)


def rocket(m):
	"""One of the last he made, on its way"""
	def shell(c):
		wood(c, '#765248')
		c.flat()
		c.lay('#a39888', np.exp(-((np.mod(c.v * 5 + c.u, 1) - .5) / .16) ** 4) * (c.v < .58) * .8)
		c.lay(SOOT, span(noise(*metres(c), .06, 4, 3), .46, .74) * .6)
		iron(c, np.maximum(np.exp(-((c.v - .60) / .02) ** 4), span(c.v, .64, .68)))
	along(m, [(0, 0, -.26), (0, 0, .10), (0, 0, .34)], [(0, .062, .062), (.58, .062, .062), (.61, .092, .092), (1, .003, .003)], shell, 9, [0, .3, .58, .61, .8, 1], (0, -1, 0), 1.3)
	for i in range(3):
		a = i * math.tau / 3
		m.poly([(.05, -.28), (.16, -.40), (.16, -.24), (.05, -.06)], .010, beam('#6b5140'), axes=((math.cos(a), math.sin(a), 0), (0, 0, 1)), share='fin')
	along(m, [(0, 0, -.26), (0, .02, -.45), (0, 0, -.70)], [(0, .055, .055), (.3, .070, .070), (1, .003, .003)], fire_tail, 7, 5)


# ------------------------------------------------------------------ what a hero sets down: its foot at nought
@gear
def kiln_wall(m):
	"""A stretch of kiln, hot to the touch: thrown up in a breath out of whatever fell, and as hard to walk through as any"""
	def bricks(c):
		c.flat()
		row = np.floor(c.y / .125)
		x = c.x / .27 + .5 * np.mod(row, 2) + .08 * np.sin(row * 5)
		q = np.abs(np.mod(x, 1) - .5) * .27
		w = np.abs(np.mod(c.y / .125, 1) - .5) * .125
		pick = np.mod(np.sin(np.floor(x) * 12.9 + row * 78.2) * 43758.5, 1)
		c.lay('#75584c', 1)
		c.lay('#8f6a56', (pick > .62) * .8)
		c.lay('#554448', (pick < .2) * .9)
		c.lay('#94887e', ((pick > .40) & (pick < .47)) * .8)
		c.lay(SOOT, span(noise(*metres(c), .18, 8, 4), .44, .76) * .65)
		joint = np.maximum(span(q, .114, .126), span(w, .046, .055))
		c.lay('#2f2224', joint)
		c.high = c.high - .012 * joint
		hot = span(noise(*metres(c), .34, 5, 3), .46, .62) * span(c.v, 1.0, .35)
		burns(c, joint * hot, hot * np.exp(-(1 - joint) / .4) * .6, .9)
	jag = lambda u: .16 * ragged(np.asarray(u) * 4, 5)
	wall = tube([(0, 0, -.12), (0, 0, 1.30)], [(0, .60, .29), (.3, .56, .26), (.92, .52, .235), (1, .50, .22)], front=(0, -1, 0), square=9.0)
	m.surf(lambda u, v: wall(u, np.asarray(v, 'f8') * (1 - jag(u))), 26, 8, bricks, None, fine=1.6, both=True, off=(0, 0, .6), rim=.05, rims='b')
	lump(m, (0, 0, 1.02), (.46, .19, .10), slag('#5f5455', 1.4, .12), 4, 18, 8, 1.4, .6)
	# (a mouth of the kiln in it, alight; a beam somebody jammed against it)
	def mouth(c):
		c.lay('#33201d', 1)
		burns(c, span(c.y + .06 * noise(c.x, c.y, .05, 4, 2), .74, .36), 1, .9)
		iron(c, c.cover(-within(c.x, c.y, c.outline) - .030))
		for x in (-.07, 0, .07):
			bar = c.cover(np.abs(c.x - x) - .012)
			iron(c, bar)
			c.glow = c.glow * (1 - bar)
	m.poly([(-.17, .30), (-.17, .62), (-.10, .76), (0, .81), (.10, .76), (.17, .62), (.17, .30)], .60, mouth, spine=[(0, .4), (0, .7)], fine=1.3)
	along(m, [(-.62, -.42, .0), (-.34, -.28, .62), (-.12, -.20, 1.16)], [(0, .062, .055), (1, .050, .046)], beam('#5f4c42', .4), 8, 4, (0, -1, 0), 1.1, square=3.5)
	for x, y, z, r, s in ((.50, -.34, .06, .11, 2), (.32, -.42, .04, .08, 5), (-.30, .38, .07, .12, 7), (.62, .10, .05, .09, 9)): lump(m, (x, y, z), (r, r * .8, r * .7), slag('#75584c', .6, .08), s, 8, 6, 1.0, .5, share='rubble%d' % (s % 2))


@gear
def powder_keg(m):
	"""Do not"""
	def staves(c):
		wood(c, '#6b4a3c')
		c.flat()
		c.lay('#241a1a', span(np.abs(np.mod(c.u * 12, 1) - .5), .44, .48) * .9)
		c.lay(SOOT, span(noise(*metres(c), .14, 5, 4), .46, .76) * .65)
		for q in (.14, .34, .70, .90): iron(c, span(np.abs(c.v - q), .036, .028))
		# (a skull, daubed on with a thumb, for those who cannot read)
		c.x = np.abs(c.x)
		y = c.y - c.tall * .52
		c.mask = span(noise(c.x, c.y, .05, 9, 3), .30, .46)
		c.lay('#b8a898', c.cover(np.hypot(c.x / .062, (y + .020) / .058) * .06 - .06))
		c.lay('#b8a898', c.cover(np.maximum(c.x - .034, np.abs(y - .046) - .026)))
		c.mask = 1.0
		c.lay('#2a1c1c', c.cover(np.hypot(c.x - .026, y + .010) - .016))
		c.lay('#2a1c1c', c.cover(np.abs(c.x - .012) - .003) * c.cover(np.abs(y - .052) - .018))
	m.surf(tube([(0, 0, 0), (0, 0, .56)], [(0, .19, .19), (.25, .245, .245), (.5, .262, .262), (.75, .245, .245), (1, .19, .19)], front=(0, -1, 0)), 14, 8, staves, None, fine=1.6)
	m.surf(tube([(0, 0, .545), (0, 0, .575)], [(0, .19, .19), (.7, .17, .17), (1, .001, .001)], front=(0, -1, 0)), 14, 3, lambda c: (wood(c, '#5a4034'), c.lay(SOOT, .3)), None, fine=1.0)
	along(m, [(0, 0, .56), (.03, .02, .68), (-.02, .05, .78), (.05, .03, .86)], [(0, .016, .016), (1, .014, .014)], lambda c: (c.lay('#9a8868', 1), c.lay('#43352a', span(np.sin(c.v * 90 + c.u * 6), .2, .9) * .7)), 5, 7, (0, -1, 0), .8)
	ball(m, (.05, .03, .885), (.045, .045, .060), lambda c: burns(c, .5 + .5 * bump(c.u, c.v, .5, .5, .4, .4), 0, .95), 8, 6)
