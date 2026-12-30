"""
What the Mothveil hold: nothing of it was forged. Bone ground down for a year, wing cases, thread, and glass out of a world that is gone. The owner's colour is a
strip of dyed silk tied on. (The kit is `gear.py`'s; the stuffs are in `moth.py`.)
"""
import math

import numpy as np

from brush import bump, curve, ease, far, mix, noise, rgb, span, within
from form import V, torn, tube, unit
from gear import along, ball, bent_away, haft, horned, knob
from moth import (AGED, AMBER, AMBERLIGHT, ASHEN, DARK, DUSK, INK, IVORY, NEEDLE, NIGHT, PUPA, SHINE, WEB, cord, down, ember, eyespot, husk, lights, matted, needle, owners, pupa, silk, silked, thinned, web, wing, wound)
from stuff import cloth, metal, metres

makers = {}


def gear(fn):
	makers[fn.__name__] = fn
	return fn


# ------------------------------------------------------------------ their stuffs
def boned(tone=NEEDLE, dark='#4f4048', wide=.016, spine=None):
	"""A blade of bone: brown in its grain, stained at the root, ground so thin along its edge that light comes through"""
	def paint(c):
		x, y = c.x, c.y
		base = rgb(tone)
		cloth(c, base, weave=0, shade=.35)
		grain = noise(x * 1.0, y * .14, .012, c.seed + 3, 3)
		c.lay('#8a7564', span(grain, .52, .76) * .55)
		c.lay('#6d5a62', span(noise(x, y, .09, c.seed + 5, 3), .54, .80) * .50)
		c.high = c.high + .0012 * grain
		d = -within(x, y, c.outline)
		c.lay('#e4dbca', span(d, wide, wide * .55) * .80)
		c.lay(dark, np.exp(-((d - wide * 1.15) / (wide * .22)) ** 2) * .55)
		c.high = c.high + .0030 * ease(d / wide)
		nick = noise(x, y, .012, c.seed + 7, 2)
		c.lay('#7a6658', span(d, .005, .001) * span(nick, .52, .66) * .8)
		if spine:
			q, t = far(x, y, curve(spine, 6))
			c.lay(dark, np.exp(-(q / .008) ** 2) * span(t, 1, .3) * .60)
			c.high = c.high - .0018 * np.exp(-(q / .006) ** 2)
	return paint


def shaft(tone='#8e8078'):
	"""A long bone, scraped, thread wound on where it has split"""
	def paint(c):
		x, y = metres(c)
		base = rgb(tone)
		cloth(c, base, weave=0, shade=.45)
		grain = noise(x, y * .08, .008, c.seed + 11, 3)
		c.lay('#54454c', span(grain, .54, .76) * .60)
		c.lay('#c4b8a4', span(grain, .42, .24) * .40)
		c.lay('#5d5066', span(noise(x, y, .12, c.seed + 13, 3), .54, .82) * .50)
		c.high = c.high + .0012 * grain
	return paint


def grip(c):
	"""Thread wound on, dark where the hand is"""
	wound(c, '#7b6f80')
	x, y = metres(c)
	q = np.mod(y / .011 + c.u, 1)
	c.lay((.45, .40, .50), np.exp(-((q - .5) / .16) ** 2) * .75, 'times')
	c.lay(DARK, np.exp(-((c.v - .5) / .30) ** 2) * .28)
	c.high = c.high + .0018 * np.abs(np.sin(q * math.pi)) ** .6


def binding(m, z, high, r, at=(0, 0), sides=8, share='binding'):
	"""Thread, where two things are held together"""
	knob(m, z, [(0, r * .90), (high * .18, r * 1.12), (high * .82, r * 1.16), (high, r * .90)], grip, sides, 1.2, share, at)


def strip(m, at, long, wide, lean=0.0, sway=.03, seed=1, out=(0, -1, 0), team=True):
	"""A strip of silk tied on, that ends in its threads"""
	at, out = V(*at), V(*out)
	def fn(u, v):
		s, v = np.asarray(u, 'f8') - .5, np.asarray(v, 'f8')
		away = sway * np.sin(v * 6.5 + 1) * v - .010 * np.cos(s * 6)
		return at + np.stack([s * wide * (.8 + .5 * v) + lean * v + sway * .6 * np.sin(v * 5), 0 * v, -long * v], -1) + out * away[..., None]
	m.surf(fn, 3, 7, owners(2, .7, foot=.06) if team else silked(IVORY, 2, foot=.06), None, team=team, fine=1.2, both=True, off=tuple(at - out), share='strip' if team else 'strip plain')


def pale_glass(c, z, lit=1.0):
	"""A mirror that has gone dark behind, and what is still in it"""
	metal(c, '#565468', dark='#1f1c27', much=.5)
	x, y = c.x, c.y - z
	c.lay('#8d8aa4', span(noise(x + y * .7, (x - y) * .2, .05, 3, 3), .54, .80) * .60)
	c.lay('#26222f', span(noise(x, y, .10, 5, 3), .50, .72) * .70)
	ghost = np.exp(-((x + .02) / .055) ** 2 - ((y - .03) / .085) ** 2)
	lights(c, ghost * (.45 + .5 * noise(x, y, .05, 9, 2)) * .8 * lit, ghost * .5, .75)
	for i, a in enumerate((.5, 1.7, 2.6, 4.3, 5.6)):
		line = [(.03, z - .02), (.10 * math.sin(a + .2), z + .13 * math.cos(a + .2)), (.24 * math.sin(a), z + .32 * math.cos(a))]
		c.line(line, .0045, '#141118', 0, .95, (.0, .3))
		c.line([(p + .004, q - .003) for p, q in line], .0022, '#c6c2d6', 0, .65, (.0, .3))


# ------------------------------------------------------------------ one by one
@gear
def looking_sceptre(m):
	"""The mirror itself, what is left of it, in the frame it was carried through the door in: a third of the glass is about its owner's shoulders"""
	haft(m, -1.05, .73, .0185, shaft(), sides=8, fine=1.0, steps=3)
	haft(m, -.13, .13, .0235, grip, sides=8, fine=1.2)
	horned(m, [(0, 0, -1.02), (.004, 0, -1.10), (0, 0, -1.22)], .017, needle, steps=3)
	for z, r in ((-.62, .022), (.20, .022), (.62, .026)): binding(m, z, .09, r)
	Z = 1.00
	at = lambda a, r=1.0: (math.sin(a) * .200 * r, Z + math.cos(a) * .285 * r)
	# (what is left of the glass: a piece is out of it above, and one at the side)
	ring = [at(a) for a in np.linspace(.62, math.tau - .30, 17)] + [(-.02, Z + .16), (.03, Z + .06), (.075, Z + .15)]
	m.poly(ring, .018, lambda c: pale_glass(c, Z), ridge=.004, fine=2.0)
	def frame(c):
		pupa(c, '#6d5658', rings=26, deep=.003)
		c.lay('#2e252c', np.exp(-((c.u - .5) / .10) ** 2) * .5)
	along(m, [(math.sin(a) * .215, 0, Z + math.cos(a) * .300) for a in np.linspace(.18, math.tau - .02, 30)], [(0, .004, .006), (.05, .017, .024), (.5, .023, .032), (.94, .017, .024), (1, .004, .006)], frame, 7, 30, (0, -1, 0), 1.2)
	for i, (a, l) in enumerate(((.62, .17), (1.05, .13), (-.55, .20), (-1.0, .14), (-.12, .11))):
		p = V(math.sin(a) * .222, 0, Z + math.cos(a) * .310)
		way = V(math.sin(a), .0, math.cos(a))
		horned(m, [tuple(p - way * .03), tuple(p + way * l * .5), tuple(p + way * l + V(0, .01, 0))], .0095, needle, steps=3, sides=5, share='needle')
	# (two small wings, dry, that it was folded in)
	for w in (1, -1):
		def dry(u, v, w=w):
			s, v = np.asarray(u, 'f8') * 2 - 1, np.asarray(v, 'f8')
			spread = .125 * np.sin(np.clip(v * .90 + .08, 0, 1) * math.pi) ** .8
			mid = V(w * .20, .0, Z - .12) + np.stack([w * .22 * v, .10 * v, .34 * v - .18 * v ** 2], -1)
			return mid + np.stack([-w * .55 * s * spread, .015 * np.cos(s * 3), s * spread * .85], -1)
		m.surf(dry, 5, 6, wing('#90857f', '#bfb4a6', '#4b3e46', spots=((.05, .62, .034),), veins=7, fringe=.007), None, both=True, fine=1.9, off=(w * .3, 9, Z), share='dry wing')
	strip(m, (.030, -.03, .60), .46, .060)
	strip(m, (-.026, .03, .24), .30, .040, seed=3, out=(0, 1, 0), team=False)


@gear
def stitch_fang(m):
	"""One of two: a needle grown into a sickle, the thread still in its eye"""
	haft(m, -.085, .075, .0155, grip, sides=8, fine=1.2)
	spine = [(0, .08), (.030, .24), (.028, .40), (-.030, .56)]
	out = [(-.020, .06), (.020, .06), (.046, .11), (.060, .22), (.068, .33), (.050, .45), (-.005, .56), (-.100, .665), (-.034, .53), (.000, .41), (.006, .28), (-.012, .17), (-.026, .11)]
	m.poly(out, .014, boned(spine=spine), spine=spine, ridge=.007, fine=1.8)
	binding(m, .055, .060, .021)
	along(m, [(math.sin(a) * .024, 0, -.108 - math.cos(a) * .026) for a in np.linspace(0, math.tau, 9)], [(0, .0065, .0065), (1, .0065, .0065)], needle, 5, 9, (0, -1, 0), .8)
	strip(m, (0, -.004, -.130), .24, .026, sway=.025)


def drop(m, at, r=.016):
	"""A drop of resin, with something small in it"""
	def paint(c):
		c.lay(AMBER, 1)
		c.lay('#5a3414', span(c.v, .45, 1.0) * .75)
		c.lay(AMBERLIGHT, bump(c.u, c.v, .5, .70, .20, .15) * .85)
		c.lay('#2a170c', bump(c.u, c.v, .47, .48, .035, .11) * 1.2)
		c.lay('#fff2d8', bump(c.u, c.v, .40, .24, .045, .055) * 1.1)
		c.shines(bump(c.u, c.v, .5, .66, .24, .20) * .30)
	ball(m, at, (r, r, r * 1.3), paint, 9, 6, share='drop', fine=2.0)


def black(rings=0):
	return lambda c: husk(c, rings=rings)


@gear
def silk_shears(m):
	"""One half of a pair of shears, a jaw of something that was large. What it cuts it does not tear"""
	haft(m, -.07, .10, .017, grip, sides=8, fine=1.2)
	along(m, [(math.sin(a) * .048 - .01, 0, -.115 - math.cos(a) * .050) for a in np.linspace(0, math.tau, 13)], [(0, .010, .010), (1, .010, .010)], needle, 6, 14, (0, -1, 0), .9)
	binding(m, .080, .055, .022)
	spine = [(0, .13), (.015, .27), (.072, .44), (.05, .64)]
	m.poly([(-.022, .12), (.026, .12), (.050, .17), (.036, .22), (.085, .32), (.108, .44), (.092, .56), (.028, .69), (.046, .54), (.036, .42), (.000, .33), (-.034, .25), (-.040, .17)], .014, boned(spine=spine), spine=spine, ridge=.006, fine=1.8)


@gear
def crescent_bow(m):
	"""Two legs of something that leapt, tied knee to knee; its string is of who holds it (`nocked.py`)"""
	haft(m, -.085, .085, .019, grip, sides=8, fine=1.2)
	def limb(c):
		husk(c, rings=9)
		c.lay('#8a7a86', np.exp(-((c.u - .5) / .06) ** 2) * .35)
		c.lay(NEEDLE, span(c.v, .84, .98) * .9)
	for s in (-1, 1):
		line = [(0, 0, s * .07), (.060, 0, s * .22), (.045, 0, s * .42), (-.070, 0, s * .60), (-.150, 0, s * .68), (-.165, 0, s * .76)]
		along(m, line, [(0, .019, .018), (.15, .022, .034), (.40, .015, .024), (.48, .020, .032), (.8, .011, .022), (1, .003, .005)], limb, 7, 16, (0, -1, 0), 1.6, share='limb')
		for t, l in ((.20, .050), (.30, .062), (.40, .054), (.50, .040)):
			at = curve(line, 8)
			p = at[int(t * (len(at) - 1))]
			horned(m, [tuple(p), tuple(p + V(.6, 0, s * .4) * l), tuple(p + V(.75, 0, s * 1.1) * l)], .0085, needle, steps=3, sides=4, share='thorn')
		binding(m, s * .085 - .020, .040, .026)
	strip(m, (.020, -.020, -.095), .26, .040)
	bent_away(m)


@gear
def needle_quiver(m):
	"""Worn at `backslot`: a cocoon cut open at the top, its mouth to the right shoulder"""
	t = -.42
	put_ = lambda x, y, z: (x * math.cos(t) + z * math.sin(t), y + .055, -x * math.sin(t) + z * math.cos(t) + .02)
	ax = ((math.cos(t), 0, -math.sin(t)), (0, 1, 0), (math.sin(t), 0, math.cos(t)))
	def skin_(c):
		matted('#a0958d')(c)
		c.lay('#40343d', span(c.v, .90, .98) * .8)
	along(m, [put_(0, 0, z) for z in (-.32, -.20, -.02, .12, .17)], [(0, .012, .012), (.12, .046, .046), (.5, .068, .062), (.88, .058, .054), (1, .070, .066)], skin_, 11, 9, (0, 1, 0), 1.4, both=True)
	for i in range(7):
		a = i / 7 * math.tau
		x, y, l = math.cos(a) * .034, math.sin(a) * .030, .28 + .05 * math.sin(i * 2.3)
		horned(m, [put_(x, y, .06), put_(x * 1.4, y * 1.4, .06 + l * .5), put_(x * 1.9, y * 1.9, .06 + l)], .0075, needle, steps=3, sides=5, share='needles')
	strip(m, put_(.05, .04, .15), .26, .055, out=(0, 1, 0))


@gear
def needle_arrow(m): long_needle(m)


def long_needle(m, at=(0, 0, 0), low=0.0, high=.79, share='needle'):
	"""A needle as long as an arm, its point up, and at its eye a flight of dyed wings"""
	x, y, z = at
	put_ = lambda q: (x, y, z + low + (high - low) * q)
	horned(m, [put_(0), put_(.5), put_(1)], .0080, needle, tip=.03, steps=5, sides=6, share=share + ' shaft')
	for i in range(3):
		a = i / 3 * math.tau + .5
		def vane(c):
			cloth(c, '#9a9a9a', weave=0)
			c.lay('#565656', np.exp(-(np.mod((c.y - c.x * .8) * 60, 1) - .5) ** 2 / .02) * .5)
			c.lay('#d0d0d0', span(c.x, .028, .038) * .7)
		m.poly([(.004, .02), (.026, -.015), (.040, .02), (.040, .08), (.024, .14), (.004, .17)], .003, vane, at=put_(0), axes=((math.cos(a), math.sin(a), 0), (0, 0, 1)), team=True, share=share + ' flight', fine=.9)


@gear
def twin_crescent(m):
	"""A bone with a claw at each end, turned opposite ways"""
	haft(m, -.62, .36, .0165, shaft(), sides=8, fine=1.0, steps=3)
	haft(m, -.40, .10, .0195, grip, sides=8, fine=1.0)
	for s, z in ((1, .36), (-1, -.62)):
		binding(m, z - .035, .07, .024)
		q = lambda x, y, s=s, z=z: (s * x, z + s * y)
		out = [(-.020, .0), (.020, .0), (.050, .055), (.130, .075), (.205, .150), (.235, .265), (.200, .390), (.110, .480), (.150, .370), (.150, .270), (.105, .195), (.030, .165), (-.010, .215), (-.075, .240), (-.045, .165), (-.050, .070)]
		line = [q(*p) for p in ((0, .02), (.06, .12), (.17, .19), (.185, .30), (.14, .43))]
		m.poly([q(*p) for p in out], .016, boned(spine=line, wide=.014), spine=line, ridge=.007, fine=1.8, share='claw%d' % s)
	strip(m, (.0, -.024, .33), .30, .045)
	strip(m, (.0, .024, -.62), .22, .045, sway=-.03, out=(0, 1, 0))


@gear
def lamp_staff(m):
	"""A long bone bent over the fire, and on a thread from it a cocoon with a coal of the lamp in it"""
	along(m, [(.010, 0, -.72), (-.012, .004, -.36), (.006, 0, 0), (-.010, 0, .36), (-.030, 0, .62), (.010, 0, .82), (.110, 0, .90), (.205, 0, .86), (.225, 0, .79)], [(0, .012, .012), (.3, .018, .018), (.6, .021, .021), (.85, .015, .015), (1, .006, .006)], shaft(), 8, 18, fine=1.2)
	haft(m, -.09, .11, .0235, grip, sides=8, fine=1.2)
	for z in (-.55, .34): binding(m, z, .06, .022, at=(-.004, 0))
	x, z = .225, .60
	along(m, [(x, 0, .80), (x, 0, z + .10)], [(0, .004, .004), (1, .004, .004)], cord('#a59b95'), 4, 1, fine=.6)
	knob(m, z - .17, [(.31, .006), (.27, .026), (.21, .064), (.15, .080), (.09, .072), (.04, .044), (0, .006)], ember(), 12, 1.6, at=(x, 0))
	for i in range(4):
		a = i / 4 * math.tau
		along(m, [(x + math.cos(a + h * 2) * r, math.sin(a + h * 2) * r, z - .17 + h) for h, r in ((.28, .026), (.21, .072), (.14, .088), (.06, .064), (-.02, .020))], [(0, .003, .003), (.5, .0055, .0055), (1, .002, .002)], needle, 4, 6, fine=.7, share='rib')
	strip(m, (x, 0, z - .16), .20, .040, sway=.02)


@gear
def wing_blade(m):
	"""Hers since she could lift it: the shoulder blade of the thing that carried them here, ground down to the shape of a wing"""
	haft(m, -.40, .10, .0205, grip, sides=8, fine=1.2)
	horned(m, [(0, 0, -.38), (.004, 0, -.45), (-.004, 0, -.52)], .019, needle, steps=3)
	out = [(-.030, .10), (.045, .10), (.075, .24), (.130, .36), (.190, .50), (.205, .66), (.170, .80), (.205, .90), (.195, 1.04), (.120, 1.20), (-.010, 1.34), (.010, 1.18), (-.045, 1.08), (-.030, .94), (-.085, .84), (-.060, .70), (-.080, .58), (-.050, .44), (-.055, .28)]
	# (a wing folded to a third: it must not hide who holds it)
	out = [(x * .66, y) for x, y in out]
	spine = [(0, .12), (.013, .45), (.033, .75), (.040, 1.0), (.027, 1.24)]
	def blade(c):
		boned('#a89c8c', wide=.022, spine=spine)(c)
		d = -within(c.x, c.y, c.outline)
		# (the bands of a wing, cut into it and rubbed with ash; its eye is a drop of resin)
		y = c.y + 1.6 * (c.x - .03) ** 2
		for q, w in ((.47, .007), (.50, .004), (.92, .008), (.95, .004)):
			line = np.exp(-((y + .014 * np.sin(c.x * 60) - q) / w) ** 2) * span(d, .016, .026)
			c.lay('#3a2f3c', line * .85)
			c.high = c.high - .0020 * line
		eyespot(c, .044, .700, .040)
		c.lay('#57495a', span(noise(c.x, c.y, .08, 9, 3), .56, .80) * .40)
	m.poly(out, .020, blade, spine=spine, ridge=.010, fine=2.1)
	binding(m, .055, .115, .031)
	for w in (1, -1):
		horned(m, [(w * .02, 0, .10), (w * .10, .0, .13), (w * .19, .0, .24)], .014, needle, steps=5, share='guard')
	drop(m, (0, -.030, .115), .015)
	strip(m, (.0, -.022, .06), .40, .060, sway=.025)


@gear
def dream_spindle(m):
	"""A spindle as long as a staff, and what she has drawn out of the sleeping wound on it"""
	along(m, [(.008, 0, -.70), (-.010, .004, -.36), (.006, 0, 0), (-.004, 0, .36), (0, 0, .98)], [(0, .009, .009), (.3, .017, .017), (.6, .020, .020), (.9, .011, .011), (1, .001, .001)], shaft(), 7, 10, fine=1.1)
	haft(m, -.09, .11, .0235, grip, sides=8, fine=1.2)
	knob(m, .40, [(0, .02), (.02, .055), (.07, .11), (.16, .145), (.26, .150), (.36, .115), (.43, .055), (.46, .016)], lambda c: (wound(c, '#aaa09c'), lights(c, bump(c.u, c.v, .5, .5, .10, .10) * .5, 0, .4)), 14, 1.5)
	knob(m, .32, [(0, .020), (.02, .070), (.05, .105), (.065, .110), (.075, .04)], black(3), 12, 1.4)
	along(m, [(.14, 0, .56), (.22, -.02, .44), (.20, -.03, .24), (.25, -.02, .02), (.22, 0, -.12)], [(0, .006, .006), (1, .003, .003)], cord('#c4bab4'), 4, 10, fine=.7)
	drop(m, (.22, 0, -.14), .016)
	strip(m, (.045, -.030, .30), .32, .060)


@gear
def spindle_hook(m):
	"""One of her own legs, shed: the end of it, that never stopped being sharp"""
	haft(m, -.17, .13, .020, grip, sides=8, fine=1.2)
	horned(m, [(0, 0, -.16), (0, .010, -.21), (0, .030, -.26)], .018, black(3), steps=3)
	binding(m, .115, .060, .028)
	spine = [(-.005, .16), (-.0, .45), (.10, .68), (.26, .74), (.42, .69), (.57, .53)]
	def blade(c):
		d = -within(c.x, c.y, c.outline)
		q, t = far(c.x, c.y, curve(spine, 6))
		husk(c, INK)
		c.lay('#cfc4b4', span(d, .022, .010) * .85)
		c.lay('#0e0b11', np.exp(-((d - .026) / .006) ** 2) * .7)
		c.lay('#7d6f84', np.exp(-(q / .008) ** 2) * .6)
		c.lay(NEEDLE, span(t, .66, 1.0) * .85)
	m.poly([(-.035, .13), (-.060, .36), (-.030, .58), (.060, .75), (.200, .83), (.360, .80), (.500, .69), (.590, .50), (.470, .60), (.340, .66), (.220, .65), (.120, .57), (.065, .44), (.050, .28), (.035, .13)], .030, blade, axes=((0, -1, 0), (0, 0, 1)), ridge=.012, spine=spine, fine=1.8)
	for z, l in ((.30, .10), (.42, .13), (.54, .10)): horned(m, [(0, .045, z), (0, .045 + l * .6, z + l * .4), (0, .045 + l * .8, z + l)], .012, needle, steps=3, sides=5, share='thorn')
	strip(m, (0, .02, -.17), .50, .030, seed=4, team=False)
	strip(m, (.012, .0, -.17), .32, .055, out=(0, 1, 0))


def dust_sac(m):
	"""A sac of dust, grey and tight, about to go"""
	def skin_(c):
		matted('#8b817e')(c)
		x, y = metres(c)
		c.lay('#4a3f48', span(c.v, .55, 1.0) * .70)
		c.lay('#5d4a3c', span(noise(x, y, .08, 7, 2), .56, .74) * .6)
		c.lay('#c9a15c', bump(c.u, c.v, .5, .10, .5, .10) * .6)
	ball(m, (0, 0, .5), (.33, .33, .36), skin_, 12, 8, fine=1.3)
	for i in range(6):
		a = i / 6 * math.tau
		s, q = math.sin(a), math.cos(a)
		along(m, [(s * .20, q * .20, .28), (s * .34, q * .34, .12), (s * .26, q * .26, -.06)], [(0, .045, .015), (.5, .040, .012), (1, .003, .003)], silked('#6d6276', 0, foot=.0), 5, 4, (s, q, 0), .9, share='rag')


@gear
def silk_cocoon(m):
	"""Spun round one of them, an arm's length of thread at a time"""
	along(m, [(0, 0, -.02), (.02, 0, .5), (0, .02, 1.1), (0, .02, 1.72)], [(0, .20, .20), (.12, .36, .34), (.35, .44, .42), (.62, .40, .38), (.85, .27, .27), (.96, .12, .12), (1, .002, .002)], lambda c: (wound(c, '#a89e9b'), c.lay('#40343d', span(noise(*metres(c), .20, 5, 3), .56, .80) * .45)), 14, 12, fine=1.4)
	for i, (a, z, l) in enumerate(((.4, .5, .55), (2.2, .9, .6), (4.1, .4, .5), (5.4, 1.1, .6))):
		d = np.array((math.sin(a), math.cos(a), 0))
		o = d * .36 + (0, 0, z)
		along(m, [tuple(o), tuple(o + d * l * .5 + (0, 0, -.05)), tuple(np.array((o + d * l) * (1, 1, 0)))], [(0, .014, .014), (1, .004, .004)], cord('#b8aeaa'), 4, 5, fine=.6, share='stay')


@gear
def malcor_mask(m):
	"""His mask, taken off: held at its edge, its face to whoever it is given to"""
	import mothveil
	high, wide, ahead = (np.array(q) for q in mothveil.MASK)
	size = .262 * .90
	def fn(u, v):
		a, y = (np.asarray(u, 'f8') * 2 - 1) * 1.18, mix(high[-1], high[0], np.asarray(v, 'f8'))
		w, f = np.interp(y, *mothveil.smoothed(high, wide)), np.interp(y, *mothveil.smoothed(high, ahead))
		x = w * np.sin(a) / math.sin(1.18)
		ridge = .034 * np.exp(-(x / .034) ** 2) * span(y, .28, .40) * span(y, .70, .56)
		socket = -.034 * np.exp(-(((np.abs(x) - .134) / .080) ** 2 + ((y - .515) / .078) ** 2))
		out = f - .62 * w * (1 - np.cos(a)) / (1 - math.cos(1.18)) + ridge + socket
		return np.stack([x * size, -(out - .30) * size, (y + .42) * size], -1)
	m.surf(fn, 22, 24, mothveil.lacquer(None), None, both=True, rim=.004, fine=3.0, wide=size * .62, tall=size * 1.22, off=(0, .4, .14), inside=lambda c: cloth(c, '#2b2329', weave=0))
	strip(m, (.050, .010, .21), .26, .030, out=(0, 1, 0), team=False)
	strip(m, (-.050, .010, .21), .22, .030, out=(0, 1, 0), team=False)
