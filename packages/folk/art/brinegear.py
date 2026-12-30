"""
What Brinehold holds: things of ships and of the sea bed. Iron that rusts in the hand, bronze gone green, whale bone, wreck wood, rope about the grip,
and here and there something that has begun to grow on it. The owner's colour is a rag of an old flag tied on, or paint that is nearly gone. (The kit
is `gear.py`'s; the stuffs are in `brine.py`.)
"""
import math

import numpy as np

from brine import (BRONZE, CANVAS, CORD, DARK, SALT, TARRED, TEAM, barnacled, barnacles, bronze, coral, crust, drowned_light, eaten, holed, iron, kelp, owners,
planks,
	plated_owner, riveted, roped, ropeturns, rusted, shellribs, weep, whalebone)
from brush import bump, curve, ease, noise, rgb, span, within
from form import V, part_of, ragged, torn, tube, unit
from gear import along, ball, bound, edged, haft, horned, knob
from kiln import frayed
from stuff import cloth, metal, metres, ribbon, stitches, trim

makers = {}


def gear(fn):
	makers[fn.__name__] = fn
	return fn


class On:
	"""A thing's own model, as the ones who put things on a body want it (`barnacles(On(m), …)`)"""
	def __init__(self, m): self.m = m


# ------------------------------------------------------------------ their stuffs
def shaft(tone='#64564a', bands=()):
	"""Wreck wood, with hoops of iron at `bands`"""
	def paint(c):
		planks(c, tone)
		for q in bands: iron(c, on=np.exp(-((c.v - q) / .018) ** 4))
	return paint


def grip(tone=CORD, wide=.017):
	"""Cord wound on, black where the hand is"""
	def paint(c):
		ropeturns(tone, wide)(c)
		c.lay(DARK, np.exp(-((c.v - .5) / .30) ** 2) * .30)
	return paint


def fitting(c):
	"""A turned piece of bronze"""
	bronze(c, green=.5, rust=.2)
	c.flat()
	for q in (.22, .78): c.lay('#2f352f', np.exp(-((c.v - q) / .035) ** 2) * .7)


def ferrule(c):
	iron(c, rust=.65)
	c.flat()
	for q in (.22, .78): c.lay('#2e2826', np.exp(-((c.v - q) / .035) ** 2) * .7)


def bladed(spine, wide=.013, rust=.42, more=None, tone='#63696a'):
	"""Iron with an edge: brown in the flat, bright where it was whetted this morning"""
	def paint(c):
		edged(c, tone, '#393f41', spine, wide=wide, light='#8d938e')
		d = -within(c.x, c.y, c.outline)
		flat_ = span(d, wide * 1.0, wide * 1.8)
		x, y = metres(c)
		spot = noise(x, y * .7, .095, c.seed + 5, 4, .55)
		c.lay('#573b2f', span(spot, .52 - .14 * rust, .74 - .10 * rust) * flat_ * .80)
		c.lay('#774a34', span(spot, .66 - .12 * rust, .84 - .10 * rust) * flat_ * .42)
		c.lay('#3c3533', span(noise(x, y, .012, c.seed + 7, 2), .66, .80) * .55 * flat_)
		# (nicks along the edge)
		nick = span(noise(x, y, .022, c.seed + 9, 2), .68, .76) * span(d, wide, 0)
		c.lay('#4b4341', nick * .8)
		if more: more(c)
	return paint


def rag(m, at, long, wide, lean=0.0, sway=.03, seed=1, out=(0, -1, 0), team=True):
	"""A strip of a flag, tied on, torn at its end"""
	at, out = V(*at), V(*out)
	def fn(u, v):
		s, v = np.asarray(u, 'f8') - .5, np.asarray(v, 'f8')
		away = sway * np.sin(v * 6.5 + 1) * v - .010 * np.cos(s * 6)
		return at + np.stack([s * wide * (1 + .5 * v) + lean * v + sway * .6 * np.sin(v * 5), 0 * v, -long * v], -1) + out * away[..., None]
	paint = owners(2, .7, foot=.03) if team else lambda c: (cloth(c, CANVAS, weave=.2), holed(c), frayed(c, .03))
	m.surf(torn(fn, .34, seed), 4, 7, paint, None, team=team, fine=1.2, both=True, off=tuple(at - out), share='rag' if team else 'rag plain')


def lashing(m, z, high, r, tone=TARRED, share='lashing', sides=9):
	"""Rope wound round a shaft"""
	knob(m, z, [(0, r * .94), (high * .15, r * 1.14), (high * .85, r * 1.14), (high, r * .94)], ropeturns(tone, .015), sides, 1.2, share)


# ------------------------------------------------------------------ the first tier
@gear
def shoal_blade(m):
	"""A heavy cutlass with the hook of a gaff on its back, more rust than iron"""
	haft(m, -.10, .085, .019, grip())
	knob(m, -.10, [(-.05, .001), (-.045, .024), (-.020, .031), (.004, .018)], fitting)
	spine = [(-.004, .10), (.006, .40), (.030, .70), (.075, .92)]
	m.poly([(-.030, .10), (.040, .10), (.052, .30), (.066, .43), (.058, .455), (.072, .52), (.112, .72), (.128, .86), (.110, .985), (.060, .93), (.014, .80),
	(-.020, .70), (-.080, .745), (-.105, .70), (-.060, .625), (-.036, .52),
		(-.034, .30)], .012, bladed(spine), spine=spine, ridge=.007, fine=1.6)
	def guard(c):
		bronze(c, green=.55)
		c.high = c.high + .006 * ease(-within(c.x, c.y, c.outline) / .012)
	m.poly([(-.105, .128), (-.120, .090), (-.070, .076), (0, .070), (.075, .072), (.130, .030), (.120, -.050), (.062, -.110), (.028, -.108), (.080, -.045),
	(.088, .010), (.050, .058), (.052, .112), (0, .130), (-.052, .110)], .030, guard,
		spine=[(-.08, .098), (0, .098), (.08, .04), (.095, -.03)], ridge=.006, fine=1.3)


@gear
def shell_shield(m):
	"""A scallop as broad as a chest, cast in bronze, its edge bitten. It was painted in the colour of whom they served; barnacles have most of it now"""
	z0, R = -.33, .72
	def fn(u, v):
		s, v = np.asarray(u, 'f8') * 2 - 1, np.asarray(v, 'f8')
		a = s * 1.30
		# (two pieces are out of its edge)
		bite = .11 * np.exp(-((s - .46) / .085) ** 2) + .07 * np.exp(-((s + .62) / .06) ** 2)
		r = R * (.10 + .90 * v) * (1 + .035 * np.abs(np.cos(s * 9 * math.pi / 2)) ** .6 * v) * (1 - .10 * np.abs(s) ** 3) * (1 - bite * v ** 3)
		return np.stack([np.sin(a) * r * .74, -.075 - .13 * (1 - (s * s) * .8) * np.sin(np.clip(v * .82 + .18, 0, 1) * math.pi) ** .7, z0 + np.cos(a) * r], -1)
	def front(c):
		plated_owner(chips=.0, sides='', grown=0)(c)
		shellribs(c, 9, .009, .6)
		ring = np.abs(np.mod(c.v * 5 + .10 * noise(*metres(c), .12, 3, 2), 1) - .5)
		c.lay('#747474', np.exp(-(ring / .05) ** 2) * .35)
		barnacled(c, .30, .022, where=span(c.v, .72, 1.0))
	m.surf(part_of(fn, (.035, .965), (.22, .90)), 22, 5, front, None, team=True, fine=1.5, off=(0, .4, 0), both=True, inside=shaft('#5d5046'))
	def edge(c):
		bronze(c, green=.60, rust=.2)
		c.flat()
		barnacled(c, .45, .020)
	rimmed = lambda u, v: fn(u, v) + V(0, -.007, 0)
	m.surf(part_of(rimmed, (.0, 1), (.88, 1)), 26, 1, edge, None, fine=1.2, off=(0, .4, 0), both=True, rim=.020, rims='b')
	for a, b in ((0, .045), (.955, 1)): m.surf(part_of(rimmed, (a, b), (.2, .88)), 1, 5, edge, None, fine=1, off=(0, .4, 0), both=True, share='side')
	def hinge(c):
		bronze(c, green=.5, rust=.4)
		trim(c, -within(c.x, c.y, c.outline), .012, '#4d5a50', .5)
		riveted(c, [(-.09, -.235), (.09, -.235), (0, -.205)], .011, .08)
	m.poly([(-.155, -.315), (-.170, -.270), (-.115, -.185), (-.060, -.130), (0, -.110), (.060, -.130), (.115, -.185), (.170, -.270), (.155, -.315), (.06, -.345),
	(-.06, -.345)], .030, hinge, at=(0, -.150, 0), ridge=.018, bevel=.012,
		fine=1.3)
	barnacles(On(m), [((.24, -.165, .12), (.3, -1, .2), 6), ((-.20, -.185, .22), (-.2, -1, .3), 5), ((.06, -.205, -.02), (0, -1, 0), 4)], None, .024)


@gear
def bill_hook(m):
	"""A boatman's hook: a beak to catch with, a blade to cut with"""
	haft(m, -.34, .52, .018, shaft(), .008)
	haft(m, -.09, .10, .0215, grip(), sides=8, fine=1.1)
	bound(m, -.36, .022, .05, ferrule)
	lashing(m, .44, .10, .022)
	spine = [(0, .52), (.0, .62), (.03, .65), (.13, .65), (.21, .55)]
	m.poly([(-.022, .50), (.022, .50), (.040, .57), (.100, .60), (.150, .585), (.185, .53), (.178, .455), (.150, .42), (.225, .46), (.245, .56), (.205, .655),
	(.125, .705), (.055, .700), (.030, .76), (.012, .85), (-.012, .78),
		(-.040, .69), (-.036, .58)], .016, bladed(spine, rust=.55), spine=spine, ridge=.007, fine=1.4)
	rag(m, (.0, -.024, .43), .18, .045)


@gear
def harpoon_gun(m):
	"""Along +X: a stock like a fish, a throat of green bronze, a barbed iron in it, a drum of line beneath"""
	def stock(c):
		planks(c, '#5f4f43')
		trim(c, -within(c.x, c.y, c.outline), .009, '#4d5a50', .5)
		for i in range(6): c.line([(-.34 + i * .030, -.085 + i * .010), (-.330 + i * .030, -.035 + i * .008)], .005, '#b3a78f', 0, .8)
		c.lay(DARK, bump(c.x, c.y, -.03, -.08, .05, .05) * .4)
	m.poly([(-.40, -.145), (-.415, -.03), (-.385, .045), (-.30, .030), (-.18, .020), (-.03, .050), (.16, .050), (.30, .040), (.30, -.010), (.12, -.030),
	(.02, -.034), (-.012, -.110), (-.055, -.110), (-.058, -.040), (-.16, -.055),
		(-.28, -.110)], .052, stock, spine=[(-.34, -.04), (-.18, -.015), (.0, .008), (.28, .015)], ridge=.012, bevel=.010, fine=1.4)
	def barrel(c):
		bronze(c, green=.55, rust=.2)
		for q in (.08, .33, .60, .95): iron(c, on=span(np.abs(c.v - q), .032, .024), rust=.7)
		c.lay('#241f1e', np.exp(-((c.v - .165) / .012) ** 2) * .6)
	along(m, [(-.09, 0, .062), (.18, 0, .062), (.42, 0, .062), (.62, 0, .062)],
	[(0, .026, .026), (.06, .038, .038), (.30, .036, .036), (.36, .030, .030), (.80, .028, .028), (.88, .040, .040), (.97, .052, .052), (1, .050, .050)], barrel,
	10,
		[0, .06, .16, .30, .36, .58, .80, .88, .95, 1], (0, 0, 1), 1.3)
	ball(m, (.24, 0, -.045), (.062, .040, .062), ropeturns(CORD, .013), 10, 6)
	along(m, [(.56, 0, .062), (.92, 0, .062)], [(0, .011, .011), (1, .011, .011)], iron, 6, 1, (0, 0, 1), .8)
	spine = [(.86, .062), (1.08, .062)]
	m.poly([(.88, .050), (.86, -.005), (.80, -.030), (.93, .005), (1.10, .062), (.93, .119), (.80, .154), (.86, .129), (.88, .074)], .018,
		bladed(spine, .011, .35), spine=spine, ridge=.008, fine=1.3)
	along(m, [(-.055, 0, -.028), (-.030, 0, -.085), (.035, 0, -.085), (.055, 0, -.025)], [(0, .006, .006), (1, .006, .006)], ferrule, 5, 6, (0, -1, 0), .6)
	lashing_ = [(.36 + .010 * math.sin(a * .5), .038 * math.sin(a), .062 + .038 * math.cos(a)) for a in np.linspace(0, math.tau * 3, 25)]
	along(m, [(p[0] + i * .0014, p[1], p[2]) for i, p in enumerate(lashing_)], [(0, .007, .007), (1, .007, .007)], roped(TARRED, .008), 4, 28, (1, 0, 0), .7,
		'turns')


# ------------------------------------------------------------------ the second and the third
@gear
def pearl_staff(m):
	"""Driftwood, and in an open shell at its end something round and pale that was found at the bottom, and is not a pearl"""
	along(m, [(.008, 0, -.72), (-.014, .006, -.40), (.010, -.004, 0), (-.012, .004, .34), (0, 0, .58)],
		[(0, .011, .011), (.3, .018, .018), (.6, .022, .021), (1, .026, .026)], shaft('#7d7566'), 8, 9, fine=1.0)
	haft(m, -.09, .11, .0245, grip(), sides=8, fine=1.1)
	lashing(m, .50, .10, .027)
	def shell(u, v):
		s, v = np.asarray(u, 'f8') * 2 - 1, np.asarray(v, 'f8')
		a = s * 1.45
		bite = .20 * np.exp(-((s - .55) / .12) ** 2)
		r = .055 + .185 * v * (1 + .05 * np.abs(np.cos(s * 9 * math.pi / 2)) ** .6) * (1 - .12 * np.abs(s) ** 3) * (1 - bite * v)
		return np.stack([np.sin(a) * r, .090 + .05 * (1 - s * s) * np.sin(v * math.pi) - .09 * v ** 2, .600 + np.cos(a) * r * 1.05], -1)
	def within_(c):
		x, y = metres(c)
		c.lay('#a9a79c', 1)
		c.lay('#6f7f78', span(noise(x, y, .06, 3, 3), .45, .75) * .6)
		c.lay('#d3d6cb', np.exp(-((c.v - .75) / .10) ** 2) * .35)
		drowned_light(c, 0 * c.v, bump(c.u, c.v, .5, .30, .22, .35) * .9)
		eaten(c, 'b', .012)
	def outer(c):
		whalebone(c, '#8d8a7c')
		shellribs(c, 9, .006, .8)
		barnacled(c, .45)
	m.surf(shell, 18, 5, within_, None, fine=1.3, off=(0, 1, .7), both=True, inside=outer, rim=.010, rims='b')
	def eye_(c):
		x, y = metres(c)
		c.lay('#b9d6ca', 1)
		cloud = noise(x, y, .035, 4, 3)
		drowned_light(c, .45 + .55 * span(cloud, .35, .65), strong=.8)
		c.lay('#4f8f82', span(cloud, .60, .80) * .5)
	ball(m, (0, .012, .685), .064, eye_, 12, 8)
	coral(On(m), (.03, .0, .55), (.8, -.1, .5), .20, None, 3, .015, 2)
	coral(On(m), (-.03, .0, .54), (-.8, -.1, .6), .22, None, 4, .015, 5)
	rag(m, (.040, -.03, .50), .30, .055)


@gear
def reef_pike(m):
	"""Longer than two men: a head sawn from the bill of a sawfish and shod in iron, a bar to stop what runs up it"""
	haft(m, -.92, 1.02, .0185, shaft('#64564a', (.18, .62, .80)), sides=7, fine=.9)
	haft(m, -.12, .66, .0215, grip(TARRED, .020), sides=7, fine=.8)
	knob(m, -.98, [(0, .001), (.02, .014), (.08, .024), (.10, .018)], ferrule, 8)
	lashing(m, .95, .15, .023)
	spine = [(0, 1.08), (.0, 1.24), (.0, 1.46)]
	def bill(c):
		whalebone(c, '#a39a86')
		d = -within(c.x, c.y, c.outline)
		c.lay('#5f5446', span(d, .020, .005) * .45)
		on = span(np.abs(c.x), .024, .020) * span(c.y, 1.42, 1.38)
		iron(c, on=on, rust=.7)
		c.high = c.high + .004 * on
		riveted(c, [(0, z) for z in (1.12, 1.20, 1.28)], .008, .05)
	m.poly([(-.020, 1.07), (.020, 1.07), (.055, 1.12), (.115, 1.10), (.150, 1.16), (.100, 1.165), (.070, 1.20), (.098, 1.232), (.062, 1.262), (.086, 1.300),
	(.050, 1.345), (0, 1.52), (-.052, 1.35), (-.050, 1.305), (-.064, 1.27),
		(-.098, 1.232), (-.070, 1.20), (-.100, 1.165), (-.150, 1.16), (-.115, 1.10), (-.055, 1.12)], .018, bill, spine=spine, ridge=.010, fine=1.7)
	rag(m, (.045, -.022, .97), .36, .090, lean=.05, sway=.04)


@gear
def fathom_hook(m):
	"""The rib of something drowned, bent over at its end, a jar of deep water hung in the bend"""
	line = [(.006, 0, -.74), (-.012, .004, -.36), (.006, 0, 0), (-.008, 0, .40), (.0, 0, .66), (.085, 0, .86), (.22, 0, .90), (.315, 0, .80), (.30, 0, .68)]
	along(m, line, [(0, .014, .014), (.3, .021, .021), (.6, .028, .026), (.85, .026, .022), (1, .004, .004)], lambda c: whalebone(c, '#8f8778', scratched=9), 8,
		20, fine=1.1)
	haft(m, -.09, .11, .027, grip(TARRED), sides=8, fine=1.1)
	for z, long in ((.36, .10), (.48, .13), (.60, .12)):
		horned(m, [(-.006, 0, z), (-.06, 0, z + .03), (-.06 - long * .5, 0, z + long * .8)], .018, lambda c: whalebone(c, '#a49b88'), steps=5, share='barb')
	x, z = .185, .60
	along(m, [(x, 0, .88), (x, 0, z + .13)], [(0, .006, .006), (1, .006, .006)], roped(TARRED, .008), 4, 1, fine=.5)
	def jar(c):
		x_, y_ = metres(c)
		c.lay('#234a46', 1)
		deep = noise(x_, y_ * .7, .040, 3, 3)
		drowned_light(c, span(deep, .50, .74) * span(c.v, .15, .45) * .95, np.exp(-((c.v - .60) / .25) ** 2) * .7, .9)
		net = np.minimum(np.abs(np.mod(c.u * 7 + c.v * 3, 1) - .5), np.abs(np.mod(c.u * 7 - c.v * 3, 1) - .5))
		c.lay('#5b4e40', np.exp(-(net / .07) ** 2))
		c.glow = c.glow * (1 - np.exp(-(net / .09) ** 2))
	knob(m, z - .11, [(.24, .045), (.21, .042), (.17, .085), (.09, .108), (.03, .090), (0, .030)], jar, 11, 1.4, at=(x, 0))
	knob(m, z + .10, [(.045, .02), (.03, .050), (0, .048)], fitting, 10, .9, at=(x, 0))
	rag(m, (.045, -.030, .52), .32, .055)


# ------------------------------------------------------------------ the heroes'
@gear
def anchor_maul(m):
	"""The anchor of his ship on a haft as long as a man. It has held a ship in a storm; what he does with it now is smaller"""
	haft(m, -.58, .72, .024, shaft('#574a40', (.06, .55, .90)), sides=8)
	haft(m, -.38, .12, .0275, grip(TARRED, .022), sides=8, fine=1.0)
	ball(m, (0, 0, -.60), (.042, .042, .036), fitting, 9, 6)
	bound(m, .14, .030, .05, ferrule)
	lashing(m, .40, .12, .029)
	def anchor(c):
		iron(c, '#5d6262', rust=.62)
		x, y = metres(c)
		scale = noise(x, y, .045, c.seed + 5, 4, .6)
		c.lay('#3b3633', span(scale, .55, .66) * .7)
		c.high = c.high - .003 * span(scale, .55, .60)
		d = -within(c.x, c.y, c.outline)
		c.lay('#a7aca4', np.exp(-((d - .006) / .004) ** 2) * .55 * span(noise(x, y, .05, c.seed + 9, 2), .4, .6))
		for s in (-1, 1): ribbon(c, [(s * .08, .69), (s * .18, .655), (s * .235, .58)], .010, '#777a74', .7, .004, taper=(.3, .3))
		weep(c, [(-.13, .70), (.03, .84), (.12, .70), (-.02, .69)], .10, .018)
		barnacled(c, .34, .020)
	m.poly([(-.05, .74), (-.16, .715), (-.245, .640), (-.275, .545), (-.345, .590), (-.330, .440), (-.205, .500), (-.225, .545), (-.185, .610), (-.110, .655),
	(-.05, .665), (.05, .665), (.110, .655), (.185, .610), (.225, .545),
		(.205, .500), (.330, .440), (.345, .590), (.275, .545), (.245, .640), (.16, .715), (.05, .74), (.045, .86), (0, .93), (-.045, .86)], .060, anchor,
		spine=[(-.30, .52), (-.21, .62), (-.08, .695), (.08, .695), (.21, .62), (.30, .52)], ridge=.018, bevel=.010, fine=1.5)
	def drum(c):
		bronze(c, green=.55, rust=.3)
		for q in (.16, .84): iron(c, on=span(np.abs(c.v - q), .07, .055), rust=.7)
		x, y = metres(c)
		# (it has split where it strikes, and what he drew up with it shows)
		line = curve([(-c.wide * .20, c.tall * .30), (-c.wide * .05, c.tall * .52), (c.wide * .08, c.tall * .44), (c.wide * .22, c.tall * .70)], 5)
		from brush import far
		c.flat()
		d, _ = far(c.x + .010 * (noise(x, y, .02, 3, 2) - .5), c.y, line)
		drowned_light(c, span(d, .008, .002), np.exp(-d / .022), .8)
	along(m, [(0, -.105, .70), (0, .105, .70)], [(0, .062, .062), (.12, .098, .098), (.30, .102, .102), (.70, .102, .102), (.88, .098, .098), (1, .062, .062)],
		drum, 14, [0, .12, .3, .7, .88, 1], (0, 0, 1), 1.4)
	for y in (-.104, .104): ball(m, (0, y, .70), (.062, .020, .062), lambda c: iron(c, rust=.6), 10, 6, share='boss')
	barnacles(On(m), [((.17, -.045, .69), (.1, -1, .4), 6), ((-.23, -.040, .60), (-.4, -1, 0), 5), ((-.06, -.095, .78), (-.3, -.6, .8), 4)], None, .021)
	turns = [(.040 * math.sin(a), .040 * math.cos(a), .56 - a * .0045) for a in np.linspace(0, math.tau * 3.5, 30)]
	along(m, turns, [(0, .012, .012), (1, .012, .012)], roped(TARRED, .013), 5, 30, (0, 0, 1), .7, 'line')
	def strand(u, v):
		s, v = np.asarray(u, 'f8') - .5, np.asarray(v, 'f8')
		return np.stack([.225 + s * .055 * np.interp(v, (0, .2, .7, 1), (.4, 1, .9, .1)) + .012 * np.sin(v * 8), -.030 - .010 * np.sin(v * 6), .60 - .30 * v], -1)
	m.surf(strand, 2, 6, kelp, None, both=True, fine=1.0, off=(.225, 1, .5), share='kelp')
	rag(m, (-.035, -.03, .40), .36, .080, lean=-.05)


def whaling(m, low, high, k=1.0):
	"""A shaft as thick as a wrist, an iron of two barbs as long as an arm"""
	haft(m, low, high, .026 * k, shaft('#6b5c4c'), sides=8)
	haft(m, -.16, .20, .030 * k, grip(CORD, .022), sides=8, fine=1.0)
	for z in (high - .10, high - .30): bound(m, z, .030 * k, .05, ferrule)
	def head(c):
		bladed([(0, high), (0, high + .52)], .017, .5)(c)
		c.lay('#54241f', span(noise(*metres(c), .06, 4, 3), .62, .76) * .55)
	m.poly([(-.022, high - .06), (-.030, high + .14), (-.110, high + .02), (-.150, high - .08), (-.135, high + .10), (-.070, high + .30), (0, high + .62),
	(.070, high + .30), (.135, high + .10), (.150, high - .08), (.110, high + .02),
		(.030, high + .14), (.022, high - .06)], .034 * k, head, spine=[(0, high), (0, high + .5)], ridge=.012, fine=1.6)


@gear
def whale_lance(m):
	"""What he throws: heavier than most men lift, forty names cut in the shaft, a line on it as long as a ship"""
	whaling(m, -.78, .60)
	ball(m, (0, 0, -.80), (.036, .036, .050), lambda c: whalebone(c), 9, 6)
	turns = [(.040 * math.sin(a), .040 * math.cos(a), -.60 + a * .0125) for a in np.linspace(0, math.tau * 4, 34)]
	along(m, turns, [(0, .013, .013), (1, .013, .013)], roped(CORD, .013), 5, 34, (0, 0, 1), .7)
	rag(m, (0, -.030, .44), .40, .080, lean=.05)
	rag(m, (0, .030, .40), .30, .050, lean=-.05, out=(0, 1, 0), team=False)


@gear
def tolling_bell(m):
	"""The bell of Low Haven, hung from an arm of what drowned it. It rings by itself when somebody goes under"""
	from brinehold import tentacle
	haft(m, -.62, .56, .022, shaft('#4f4a45'), .006, sides=8)
	haft(m, -.34, .14, .026, grip(TARRED, .022), sides=8, fine=1.0)
	ball(m, (0, 0, -.64), (.034, .034, .046), fitting, 9, 6)
	bound(m, .16, .029, .05, ferrule)
	arm = [(.030, -.012, .10), (-.030, .020, .24), (.028, .010, .38), (-.030, -.010, .52), (-.045, 0, .72), (.010, 0, .92), (.13, 0, 1.03), (.26, 0, 1.00),
		(.32, 0, .90), (.27, 0, .83), (.22, 0, .88)]
	along(m, arm, [(0, .010, .010), (.2, .030, .030), (.45, .044, .044), (.7, .036, .036), (.9, .020, .020), (1, .004, .004)], tentacle, 8, 26, (0, -1, 0), 1.4)
	def bell(c):
		bronze(c, green=.62, rust=.15)
		for q in (.22, .72, .80): ribbon(c, [(-c.wide * .5, c.tall * q), (c.wide * .5, c.tall * q)], .010, '#4d5a50', .5, .004)
		c.flat()
		line = curve([(-.05, c.tall * .98), (-.035, c.tall * .74), (-.055, c.tall * .52)], 4)
		from brush import far
		d, _ = far(c.x, c.y, line)
		c.lay('#1f1b1a', c.cover(d - .004))
		barnacled(c, .40, .020, where=span(c.v, .6, .95))
		c.lay('#241e1d', span(c.v, .95, .99))
	knob(m, .60, [(.285, .001), (.280, .030), (.262, .062), (.215, .088), (.14, .104), (.06, .128), (.015, .158), (.0, .166), (.012, .140), (.14, .080)], bell,
		16, 1.6, at=(.24, 0))
	ball(m, (.24, 0, .615), (.034, .034, .042), ferrule, 8, 6)
	along(m, [(.24, 0, .88), (.24, 0, .93)], [(0, .014, .014), (1, .014, .014)], ferrule, 7, 1)
	ball(m, (.24, 0, .575), (.022, .022, .032), lambda c: drowned_light(c, .8 + 0 * c.u, strong=.9), 7, 5)
	rag(m, (-.035, -.030, .50), .38, .070, lean=-.05)


# ------------------------------------------------------------------ what flies: one long, standing, its point up (`gear.flying` lays it down)
def harpoon(m):
	along(m, [(0, 0, 0), (0, 0, .62)], [(0, .012, .012), (1, .012, .012)], iron, 6, 1, fine=.9)
	spine = [(0, .58), (0, .78)]
	m.poly([(-.012, .58), (-.066, .555), (-.095, .500), (-.058, .625), (0, .80), (.058, .625), (.095, .500), (.066, .555), (.012, .58)], .018,
		bladed(spine, .011), spine=spine, ridge=.008, fine=1.3)
	rag(m, (0, 0, .06), .25, .05)


def lance(m):
	"""The same, in the air: its grip at its middle"""
	whaling(m, -.50, .52)
	rag(m, (0, -.030, -.30), .34, .070)


def pearl(m):
	"""What the staff throws: not a pearl"""
	def body(c):
		cloud = noise(*metres(c), .10, 4, 3)
		c.lay('#5ea596', 1)
		drowned_light(c, .35 + .65 * span(cloud, .35, .60), strong=.9)
	ball(m, (0, 0, .5), (.34, .34, .50), body, 12, 8)


@gear
def wave_crest(m):
	"""The sea, on its way through: a hollow back, a lip about to fall, dirty foam all along it, and in it what it took from the last street"""
	side = np.array([(1.10, -.10), (.80, .22), (.52, .66), (.26, 1.12), (-.06, 1.46), (-.46, 1.58), (-.82, 1.42), (-.98, 1.14), (-.86, 1.06), (-.62, 1.20),
		(-.36, 1.12), (-.16, .82), (-.10, .46), (-.24, .14), (-.62, -.10)])
	steps = np.linspace(0, 1, len(side))
	def fn(u, v):
		u, v = np.asarray(u, 'f8'), np.asarray(v, 'f8')
		s = u * 2 - 1
		tall = np.clip(1.06 - np.abs(s) ** 3.2, 0, 1) * (1 + .16 * (ragged(u * 3.1, 3) - .5) + .09 * (ragged(u * 9, 5) - .5))
		y, z = np.interp(v, steps, side[:, 0]), np.interp(v, steps, side[:, 1])
		return np.stack([s * 2.6, y * (.55 + .45 * tall) + .45 * np.abs(s) ** 2 + .22 * (ragged(u * 2.3, 7) - .5), np.where(z > 0, z * tall, z)], -1)
	def sea(c):
		x, y = metres(c)
		c.lay('#3b5a58', 1)
		c.lay('#2b4243', span(noise(x * .35, y, .55, 3, 4), .45, .70) * .8)
		c.lay('#56787a', span(noise(x * .30, y, .40, 5, 4), .52, .76) * .7)
		# (it draws itself up in long strings, none like the next)
		strand = np.abs(noise(x * 1.0, y * .22, .16, 7, 4, .6) - .5)
		c.lay('#8fa8a2', np.exp(-(strand / .022) ** 2) * .55)
		c.lay('#51564a', span(noise(x, y, .30, 9, 4), .56, .78) * .6)
		lip = np.exp(-((c.v - .50) / .055) ** 2) + .75 * span(c.v, .88, 1) + .6 * span(c.v, .10, 0)
		foam = lip * .75 + noise(x, y, .13, 11, 4, .6) * .75 - .35
		c.lay('#a9b6ac', span(foam, .22, .50) * .85)
		c.lay('#d3dad2', span(foam + .3 * (noise(x, y, .030, 13, 3) - .5), .48, .70) * .85)
		c.high = c.high + .006 * span(foam, .22, .60)
		c.metal = np.maximum(c.metal, .15)
	m.surf(fn, 30, list(steps), sea, None, fine=1.0, both=True, wide=5.2, tall=5.0, off=(0, 0, .5))
	# (boards, a spar, a door)
	for at, way, long, wide in (((-1.3, -.55, 1.18), (1, .2, .35), 1.1, .10), ((.5, -.50, 1.36), (.8, -.3, -.5), 1.3, .055),
		((1.35, -.35, .95), (.3, .5, 1), .85, .16), ((-.35, -.10, .62), (1, .1, -.2), .9, .08)):
		at, way = V(*at), unit(V(*way))
		m.surf(tube([tuple(at - way * long / 2), tuple(at), tuple(at + way * long / 2)], [(0, wide, .022), (1, wide * .9, .022)], front=(0, -1, .4), square=4.0), 7,
			2, lambda c: planks(c), None, fine=.7, share='wreck')
