"""How each hero's face is painted, on the form that `people.py` gives it: the skin and what life has left on it, the eyes, the lids, the brows and the lips"""
import numpy as np
from brush import bump, curve, far, mix, noise, rgb, span, within


class Look:
	"""
	`paint(s)`: the drawing (`s` a `paint.Skin`). `hair`: (the hairline, its dark, its light), the hairline ((turn, height), …).
	`eye`: as `paint.eyeball` takes it; `other`: what differs in its right eye. `ear`: as `head.add_ears` takes it.
	`teeth_wide`: how much of the mouth's width the rows take (in a wide grin they would stand through its corners).
	`sober`: for a face that was modelled with a grin on it: how it is turned to be without one (`sober.py`), which the clips for films do.
	`smile`: it can smile, where a film says so (`smile.py`)
	"""
	def __init__(self, paint, eye, other=None, lash='#1d1216', lash_long=.018, teeth=None, teeth_in=.034, teeth_long=.030, teeth_wide=1.0, ear=None, hair=None, sober=None, smile=False):
		self.paint, self.eye, self.other, self.lash, self.lash_long = paint, eye, other or {}, lash, lash_long
		self.teeth, self.teeth_in, self.teeth_long, self.ear, self.hair = teeth or {}, teeth_in, teeth_long, ear, hair
		self.teeth_wide, self.sober, self.smile = teeth_wide, sober, smile
	def eyes(self, side): return {**self.eye, **(self.other if side < 0 else {})}


def brow_line(s, frown=.5, arch=.0, tail=.0, inner=.0, long=1.0, up=.0):
	"""Where a brow runs: along the ridge over its eye"""
	m = s.face.m
	ex, ew, b = m['eye_apart'], m['eye_wide'], m['brow_high'] + up
	return [
		(ex - ew * 1.12 + inner, b - .006 - .024 * frown),
		(ex - ew * .35, b + .004 - .008 * frown + arch * .6),
		(ex + ew * .55, b + .010 + arch),
		(ex + ew * 1.55 * long, b - .016 - m['brow_drop'] * .8 + tail),
	]


# ------------------------------------------------------------------ the Brinehold
def tidesworn(s):
	"""Grey under the weather; he has not slept since the first gate was opened, and he does not look away. Salt in every crease, the nose broken once and set by himself"""
	import brine
	S, R, D, L = '#b59e90', '#94534a', '#3c2a2b', '#f6ebe0'
	s.flesh(S, R, D, L, warm=.65, cool='#68777c', beard_blue=.25, shade=1.0)
	s.lids(S, D, '#241819', liner=.95, shadow='#4f3440', much=.85, water='#b8685c', heavy=.75)
	s.age(1.15, D, L, frown=1.0)
	# (what is under the eyes of somebody who lies awake)
	for side in (1, -1):
		s.furrow([(.085, .462), (.135, .440), (.190, .462)], D, L, .010, .70, side)
		s.furrow([(.080, .425), (.130, .396), (.185, .416)], D, L, .008, .45, side)
	s.stubble('#b3ada0', .40)
	s.brow(brow_line(s, .55, -.006, -.018, long=1.10), .046, '#b5b0a4', 30)
	s.lips('#7f5650', S, D, wet=.10, much=.75)
	s.nostrils(D, S)
	s.bridge(S, L, .8)
	# (where it was broken, and set; and where a line cut him from the brow to the cheek)
	s.scar([(-.034, .452), (.004, .438), (.036, .446)], S, R, 1, .009)
	s.scar([(.178, .770), (.200, .690), (.192, .610)], S, R, -1, .013)
	s.scar([(.205, .450), (.222, .370), (.206, .300)], S, R, -1, .013)
	s.freckles('#6d4a3c', .35, (.17, .62, .16, .14), .030, .72)
	# (salt, dried on him)
	s.lay('#d6dcd6', span(s.clouds(.040, 6), .60, .76) * (bump(np.abs(s.x), s.y, .22, .56, .09, .16) + .6 * bump(s.x, s.y, 0, .76, .24, .06)) * .45 * s.ahead)
	if brine.now('laststand'):
		s.lay('#3a2f2c', span(s.clouds(.10, 9), .46, .66) * bump(s.x, s.y, -.20, .42, .14, .26) * .55 * s.ahead)
		s.scar([(.120, .840), (.150, .760), (.120, .690), (.150, .640)], S, '#8a3328', 1, .018)


def krakenbride(s):
	"""Drowned: grey where the blood was, the light of what is down there in the eyes, gills under the jaw"""
	S, R, D, L = '#c3c8c0', '#8c7a86', '#3f474c', '#f6faf4'
	s.flesh(S, R, D, L, warm=.75, cool='#67838a', shade=.95, shine=1.2)
	s.lids(S, D, '#1d1f24', liner=1.05, shadow='#5b5464', much=.90, water='#9c6f72', light='#f4faf4')
	s.brow(brow_line(s, -.30, .012, .004, .010, .92), .017, '#383f3c', 20, .8)
	s.lips('#6d4a55', S, D, wet=.8, much=.85)
	s.nostrils(D, S, .7)
	s.bridge(S, L, .8)
	# (veins at the temples and what has run from her eyes)
	for side in (1, -1):
		s.stroke([(.255, .640), (.225, .690), (.235, .760)], .007, '#6d8589', .60, .006, side=side)
		s.stroke([(.225, .690), (.180, .725)], .006, '#6d8589', .50, .006, side=side)
	m = s.face.m
	for x, low, much in ((-.026, .20, .60), (.012, .28, .75), (.046, .25, .45)):
		s.stroke([(m['eye_apart'] + x, m['eye_high'] - .040), (m['eye_apart'] + x * 1.1 + .004, .36), (m['eye_apart'] + x * 1.2, low)], .009, '#3b4447',
			much, .006, (.05, .7))
	# (gills)
	for i in range(4):
		y = .165 - i * .042
		s.stroke([(.235 - i * .012, y + .020), (.200 - i * .012, y), (.155 - i * .010, y - .010)], .012, '#5d3a44', .9, .002, (.3, .4), high=-.006)
		s.stroke([(.235 - i * .012, y + .031), (.200 - i * .012, y + .011), (.155 - i * .010, y + .001)], .007, '#ffffff', .55, .004, (.3, .4))
	for x, y, r in ((0, .705, .017), (.040, .722, .011), (.074, .742, .008), (.103, .766, .006)):
		s.spot(x, y - .004, r * 1.35, D, .5)
		s.spot(x, y, r, '#eef6f2', 1)
		s.spot(x - r * .3 if x else -r * .3, y + r * .3, r * .35, '#ffffff', 1)


def whalebane(s):
	"""Salt-burnt, one eye dead white; a joke still on its way, and the good eye has seen forty go"""
	S, R, D, L = '#ad8470', '#9c4a3c', '#39231f', '#f6d9bf'
	s.flesh(S, R, D, L, warm=1.15, cool='#6a7074', beard_blue=.30)
	s.lids(S, D, '#241814', liner=.9, shadow='#4d3339', much=.70, water='#a8645a', heavy=.55)
	s.age(1.05, D, L, frown=.55)
	s.stubble('#8e8a80', .75)
	s.brow(brow_line(s, .25, .010, .0, long=1.02), .040, '#9c978a', 30, side=1)
	s.brow(brow_line(s, .55, -.004, -.010, long=1.02), .040, '#9c978a', 30, side=-1, bare=(.50, .64))
	s.lips('#855244', S, D, wet=.2, much=.7)
	s.nostrils(D, S, 1.1)
	s.bridge(S, L, .9)
	# (what took the eye: three lines, brow to jaw)
	s.scar([(.085, .745), (.125, .640), (.140, .540)], S, R, -1, .016)
	s.scar([(.150, .440), (.178, .360), (.172, .250)], S, R, -1, .017)
	s.scar([(.205, .690), (.222, .600), (.226, .520)], S, R, -1, .010)
	s.scar([(.215, .430), (.232, .350), (.226, .290)], S, R, -1, .011)
	s.freckles('#7d4634', .50, (.12, .42, .20, .10), .022, .70)
	# (salt, dried on them)
	s.lay('#d6dcd6', span(s.clouds(.040, 6), .60, .76) * (bump(np.abs(s.x), s.y, .24, .56, .09, .14) + .6 * bump(s.x, s.y, 0, .76, .24, .06)) * .38 * s.ahead)


# ------------------------------------------------------------------ the Coldforge
def cinderhart(s):
	"""Ash-grey clay, worn thin over the bones; soot where a hand has wiped it, and the skin split where the fire was. What burns there: `kiln.now()`"""
	import kiln
	S, R, D, L = dict(freezing=('#9a7a6c', '#a4503e', '#33201f', '#f4dccb'), corrupted=('#9c8a8a', '#7c5668', '#241a26', '#f4ece8'),
		laststand=('#a07a68', '#b4502f', '#33201c', '#ffdcbc'))[kiln.now()]
	s.flesh(S, R, D, L, warm=.75, cool='#6d6a78', shade=1.0)
	# (soot, wiped across with the back of a hand)
	soot = np.clip(span(s.clouds(.09, 2), .34, .66) * (bump(np.abs(s.x), s.y, .20, .50, .12, .060) + .8 * bump(np.abs(s.x), s.y, .26, .28, .08, .16) + .7 * bump(s.x, s.y, .03, .74, .22, .07)), 0, 1)
	s.lay('#3a2c2e', soot * .62 * s.ahead)
	s.stroke([(-.05, .395), (.10, .372), (.21, .350), (.28, .345)], .050, '#3a2c2e', .50, .018, (.3, .6))
	s.lids(S, D, '#1a1012', liner=1.05, shadow='#4a2a30', much=.80, water='#c88a78', heavy=.55)
	s.brow(brow_line(s, .75, -.004, -.004), .026, '#3f3132', 24, .92)
	s.lips('#7a3f3a', S, D, wet=.14, much=.95)
	s.nostrils(D, S)
	s.bridge(S, L, .7)
	s.age(.85, D, L, frown=1.0)
	# (cracks, from her temples down to the jaw, and one over the lip)
	cracks = (
		(1, .022, [(.262, .760), (.225, .690), (.238, .620), (.205, .575)]),
		(1, .018, [(.238, .620), (.280, .560), (.265, .480), (.290, .400)]),
		(1, .024, [(.250, .330), (.215, .270), (.225, .190), (.180, .120), (.170, .030)]),
		(1, .014, [(.215, .270), (.170, .255), (.150, .220)]),
		(-1, .020, [(.250, .230), (.215, .170), (.185, .150), (.150, .060)]),
		(-1, .022, [(.270, .700), (.240, .650), (.255, .600), (.232, .560)]),
		(-1, .012, [(.060, .290), (.052, .250), (.066, .215), (.058, .160), (.070, .110)]),
		(1, .012, [(.040, .800), (.058, .740), (.046, .700), (.070, .660)]),
	)
	split(s, cracks, L, (0, 2, 4))
	if kiln.now('laststand'): hurt(s)


def glazemother(s):
	"""White glaze gone the colour of old teeth, crazed all over with the smoke of sixty winters in it, broken and stapled; under it, somebody who has buried everyone"""
	import kiln
	S, R, D, L = dict(freezing=('#b8a498', '#a86052', '#44343a', '#f6ece2'), corrupted=('#b4a6a6', '#80606e', '#2e2430', '#f8f0f0'),
		laststand=('#bca698', '#b4604c', '#443236', '#fff0e0'))[kiln.now()]
	s.flesh(S, R, D, L, warm=.75, cool='#6f7288', shade=.95, shine=1.2)
	soot = np.clip(span(s.clouds(.10, 2), .36, .68) * (bump(np.abs(s.x), s.y, .23, .48, .10, .10) + bump(np.abs(s.x), s.y, .25, .22, .08, .12) + .7 * bump(s.x, s.y, 0, .76, .24, .06)), 0, 1)
	s.lay('#40343a', soot * .55 * s.ahead)
	s.lids(S, D, '#261a22', liner=.8, shadow='#5a4450', much=.75, water='#d09a88', heavy=.6)
	s.age(1.1, D, L, frown=.55)
	s.brow(brow_line(s, -.35, .006, -.012, .008), .020, '#6a6468', 22, .8)
	s.lips('#84544a', S, D, wet=.12, much=.75)
	s.nostrils(D, S, .8)
	s.bridge(S, L, .8)
	# (the crazing: fine lines where two clouds of the same mind meet)
	for seed, much in ((3, .55), (11, .45)): s.lay('#5e4c50', np.exp(-(np.abs(s.clouds(.17, seed, 2) - .5) / .0085) ** 2) * much)
	cracks = (
		(-1, .018, [(.135, .860), (.105, .760), (.150, .690), (.120, .625)]),
		(-1, .014, [(.150, .690), (.215, .660), (.262, .600)]),
		(-1, .020, [(.150, .430), (.185, .360), (.160, .290), (.200, .210), (.170, .100)]),
		(-1, .014, [(.185, .360), (.240, .340), (.275, .280)]),
		(1, .018, [(.230, .270), (.205, .200), (.225, .120)]),
	)
	split(s, cracks, L, (0, 2))
	# (stapled, as she staples her pots)
	for x, y, a in ((-.128, .725, .1), (-.172, .325, -.2), (-.182, .250, .3), (.214, .235, .1)):
		w = .030
		s.stroke([(x - w, y - w * a), (x + w, y + w * a)], .013, '#3c3436', .95, .002, (.0, .0), high=.006, smooth=0)
		s.stroke([(x - w, y - w * a + .002), (x + w, y + w * a + .002)], .005, '#a39c98', .8, .002, (.1, .1), smooth=0)
	# (the flower on her brow, nearly gone)
	for i in range(5):
		a = (i - 2) * .62
		s.shape([(np.sin(a) * .010, .705 + np.cos(a) * .010), (np.sin(a - .25) * .040, .705 + np.cos(a - .25) * .040),
			(np.sin(a) * .052, .705 + np.cos(a) * .052), (np.sin(a + .25) * .040, .705 + np.cos(a + .25) * .040)], '#4a5a80', .55 if i % 2 else .30, .003,
			side=1 if a > 0 else -1 if a < 0 else 0)
	if kiln.now('laststand'): hurt(s)


def split(s, cracks, light_, always=()):
	"""Clay that has cracked, and what burns in it by `kiln.now()`: (side, how wide, along which line). `always`: which of them have an ember in them whatever the state"""
	import kiln
	edge, heart, light = kiln.FIRE[kiln.now()]
	for i, (side, wide, line) in enumerate(cracks):
		s.stroke([(x + .006, y + .002) for x, y in line], wide * .55, light_, .45, .004, side=side, smooth=2)
		s.stroke(line, wide, '#2c1a1b', .92, .004, side=side, smooth=2, high=-.004)
		if light or i in always:
			q = curve(line, 2)
			d, t = far(s.x * side, s.y, q)
			k = wide * (.62 if light else .36) * (1 - .75 * np.abs(t * 2 - 1) ** 2) / 2
			on = s.cover(d - k) * s.ahead * span(s.z, -.12, .0) * (1 if light else span(s.clouds(.07, 9, 2), .42, .58))
			s.lay(edge, np.exp(-(d / .035) ** 2) * .35 * s.ahead * (1 if light else .5))
			s.glow(mix(rgb(edge), rgb(heart), .75), on)
			if light: s.c.shines(on * light * .8)


def hurt(s):
	"""The last night on a face: a burn that took one side of it, blood that has dried, ash"""
	burnt = bump(s.x, s.y, -.24, .42, .10, .20) * span(s.clouds(.05, 5), .30, .62)
	s.lay('#6b2f28', burnt * .85 * s.ahead)
	s.lay('#c98a70', span(s.clouds(.022, 7), .55, .75) * burnt * .55 * s.ahead)
	s.stroke([(.020, .700), (.050, .610), (.110, .565), (.160, .420), (.150, .300)], .016, '#5c2018', .85, .003, (.2, .7), side=1)
	s.lay('#cfc6bd', span(s.clouds(.030, 11), .60, .78) * .35 * s.ahead)


def fusewick(s):
	"""Baked hide, soot in every line of it, and a grin he has forgotten how to take off"""
	import kiln
	S, R, D, L = dict(freezing=('#86685c', '#74443a', '#3a2422', '#cdb3a2'), corrupted=('#936c6c', '#5c2f42', '#241422', '#e4cccc'),
		laststand=('#8c6858', '#804434', '#3c2420', '#dcb8a2'))[kiln.now()]
	s.flesh(S, R, D, L, warm=.8, cool='#5f4450', shine=.9)
	s.lay('#3a2224', span(s.clouds(.05, 6), .58, .80) * .50)
	s.lay('#3f2a2a', span(s.y, .72, .92) * .60)
	s.lids(S, D, '#1c0c0c', liner=1.5, shadow='#33181a', much=.90, water='#e09a5a', light='#dba48c', heavy=.35)
	s.lips('#54282a', S, D, wet=.25, much=.9, line='#1c0a0a')
	s.nostrils(D, S, 1.2)
	s.bridge(S, L, .7)
	b = s.face.m['brow_high']
	for i in range(3): s.furrow([(.030 + i * .016, b - .035 + i * .050), (.085, b + .020 + i * .050), (.170, b + .062 + i * .044)], D, L, .015,
		.85 - i * .12, taper=(.2, .5), deep=.006)
	for i in range(3): s.furrow([(.020, .425 + i * .022), (.055, .432 + i * .026)], D, L, .011, .6, taper=(.3, .5), deep=.004)
	s.furrow([(.105, .355), (.175, .330), (.240, .345)], D, L, .014, .8, deep=.006)
	s.furrow([(.215, .250), (.262, .280), (.285, .340)], D, L, .013, .7, deep=.005)
	# (he has not slept: the bags under his eyes have bags)
	for i in range(2): s.furrow([(.080, .440 - i * .030), (.150, .420 - i * .034), (.220, .445 - i * .028)], D, L, .012, .7 - i * .2, taper=(.3, .4), deep=.004)
	# (what blew up in his face, once: it healed as it liked)
	for line, wide in (([(.060, .860), (.095, .740), (.080, .640)], .018), ([(.210, .440), (.235, .350), (.205, .270)], .016), ([(.150, .400), (.175, .330)], .012)):
		s.scar(line, S, R, -1, wide)
	cracks = (
		(1, .022, [(.10, .93), (.13, .83), (.10, .76), (.135, .70)]),
		(-1, .020, [(.16, .90), (.13, .81), (.165, .74)]),
		(1, .020, [(.29, .60), (.265, .52), (.29, .45)]),
		(-1, .022, [(.24, .20), (.21, .13), (.17, .08)]),
	)
	split(s, cracks, L, (0, 3))
	if kiln.now('laststand'): hurt(s)


# ------------------------------------------------------------------ the Windhollow
def stormshepherd(s):
	"""The colour of a cliff at evening: burnt over the cheeks and nose, white in the creases where he screws up his eyes"""
	S, R, D, L = '#b5785c', '#c0402e', '#48201c', '#ffdcb8'
	s.flesh(S, R, D, L, warm=1.7, cool='#6a5a64', beard_blue=.10)
	s.lids(S, D, '#22120e', liner=.85, shadow='#5a2c28', much=.40, light='#ffdcb0')
	s.age(.62, D, L, frown=.85)
	s.brow(brow_line(s, .65, .0, .006, -.006, 1.12), .046, '#6a3318', 34, .95)
	s.lips('#96503c', S, D, wet=.3, much=.75)
	s.nostrils(D, S, 1.15)
	s.bridge(S, L, 1.0)
	s.lay('#d85a3c', (bump(np.abs(s.x), s.y, .185, .405, .10, .055) + bump(s.x, s.y, 0, .375, .06, .07)) * span(s.clouds(.05, 4), .3, .75) * .26)
	# (three fingers of storm yellow dragged down one side, a while ago; on the other an old cut, healed badly)
	for x, top, foot in ((.180, .420, .300), (.222, .440, .285), (.262, .430, .320)):
		s.stroke([(x, top), (x + .006, (top + foot) / 2), (x - .004, foot)], .019, '#c99a34', .78, .002, (.1, .6), 1)
	s.stroke([(.250, .360), (.205, .290), (.185, .215)], .012, '#e0ab90', .85, .003, (.3, .5), -1)
	s.stroke([(.256, .358), (.212, .288), (.191, .214)], .006, '#8a4438', .55, .0, (.3, .5), -1)


def skyquiver(s):
	"""A hunter's face paint: storm yellow over the eyes, against the glare, a chalk line down from each"""
	S, R, D, L = '#a8794e', '#a84a30', '#3e2220', '#ffe2b0'
	s.flesh(S, R, D, L, warm=1.0, cool='#6a6078')
	m = s.face.m
	x, y = np.abs(s.x), s.y
	edge = s.clouds(.03, 5) * .020 - .010
	band = span(y, m['eye_high'] - .046 + edge.mean(), m['eye_high'] - .036) * span(y, m['eye_high'] + .066, m['eye_high'] + .054) * span(x, -.01, .02)
	rough = .80 + .20 * span(noise(s.x * .4, s.y * 3, .02, 8, 2), .3, .6)
	s.lay('#c4902e', band * rough * s.ahead * .80)
	s.lay('#f4e6c4', np.exp(-((y - m['eye_high'] + .052) / .0055) ** 2) * s.ahead * rough * span(x, .02, .05) * .9)
	s.lids('#a8762a', '#5a3c22', '#1a1012', liner=1.2, wing=.7, water='#d89a90', light='#e8c070')
	s.brow(brow_line(s, .75, .004, .020, .0), .023, '#241820', 24, .95)
	s.lips('#a34e3e', S, D, wet=.45, much=.85)
	s.nostrils(D, S)
	s.bridge(S, L, .8)
	for dx, low in ((-.030, .335), (.004, .270), (.038, .310)):
		x = m['eye_apart'] + dx
		s.stroke([(x, .438), (x + .004, (low + .438) / 2), (x + .008, low)], .015, '#f4e6c4', .92, .002, (.05, .45))
	s.stroke([(0, .128), (0, .085), (0, .030)], .015, '#c4902e', .85, .002, (.1, .4))
	for y_ in (.660, .690, .720): s.spot(0, y_, .0085, '#f4e6c4', .95)
	s.age(.20, D, L, brow=False, crow=False, frown=.5)


def herdfather(s):
	"""Half the ram: a hide's nap from the brow down the nose, a split dark lip"""
	S, R, D, L = '#7c5240', '#7a3428', '#2c1716', '#f4cc9c'
	s.flesh(S, R, D, L, warm=.8, cool='#5c4a4a')
	x, y = np.abs(s.x), s.y
	# (the pale blaze down the middle, hair by hair)
	nap = noise(s.x * 3.2, s.y * .7, .022, 6, 2)
	blaze = span(x, .085 + .03 * span(y, .5, .8), .035) * span(y, .30, .36)
	s.lay('#e2c69a', np.clip(blaze * (.55 + nap), 0, 1) * .80 * s.ahead)
	s.lay('#6e4630', span(x, .17, .30) * span(nap, .35, .7) * span(y, .12, .3) * .65)
	s.lay('#5a3626', np.exp(-((nap - .5) / .05) ** 2) * (blaze * .35 + .16) * s.ahead)
	s.lids(S, D, '#1c0e0c', liner=1.25, shadow='#321a18', much=.65, light='#f0cc9a')
	s.age(.85, D, L, crow=True, cheek=False, frown=.7)
	s.brow(brow_line(s, -.10, .004, -.020, -.004, 1.20), .058, '#eadcb8', 38, .92)
	# (the nose of a ram: dark, damp, slit)
	m = s.face.m
	foot = s.face.nose_foot
	s.lay('#4a2a26', bump(s.x, y, 0, foot + .020, .085, .040) * s.ahead * .85)
	s.lips('#5e362e', S, D, wet=.35, much=.92)
	s.nostrils('#200c0c', '#4a2a26', 1.5)
	s.stroke([(0, foot + .010), (0, m['mouth_high'] + .012)], .010, '#200c0c', .95, .003, (.1, .1), high=-.005)
	s.lit(-.020, foot + .040, .020, .010, '#e8c8b0', .45)
	s.bridge('#d8b488', L, .7)


# ------------------------------------------------------------------ the Mothveil




def small_eye(s, x, y, q, tilt, iris):
	"""An eye that is only painted: a lid's shadow, a round of light, a slit"""
	c, n = np.cos(tilt), np.sin(tilt)
	at = lambda a, b: (x + (a * c - b * n) * q, y + (a * n + b * c) * q)
	s.shape([at(-1.8, .0), at(0, 1.25), at(1.9, .25), at(0, -1.2)], '#3e2454', .85, .010)
	s.shape([at(-1.35, .0), at(0, .82), at(1.45, .15), at(0, -.82)], '#12081c', 1, .001)
	s.shape([at(-1.05, .0), at(0, .62), at(1.10, .10), at(0, -.62)], iris, 1, .002)
	s.stroke([at(0, .60), at(.02, -.60)], q * .30, '#12081c', 1, .001, (.4, .4))
	s.spot(*at(-.40, .25), q * .20, '#ffffff', 1)
	ax, ay = np.abs(s.x), s.y
	s.c.glow = np.maximum(s.c.glow, (np.hypot(ax - x, ay - y) < q * .62) * .9 * s.ahead).astype('f4')






# ------------------------------------------------------------------ all of them
def ashka():
	"""Her look, by what has become of her: the light behind her eyes is what is left of her fire"""
	import kiln
	iris = dict(freezing='#e8762a', corrupted='#fff0cc', laststand='#ffa53a')[kiln.now()]
	return Look(cinderhart, dict(iris=iris, white='#b3a69e', veins=.7, glow=not kiln.now('freezing'), size=.54, pupil=.42), smile=True, lash_long=.010, teeth=dict(colour='#cbb898'), ear=dict(colour='#957466', size=.88),
		hair=([(0, .795), (.08, .800), (.15, .745), (.21, .655), (.27, .580), (.33, .550), (.40, .590), (.50, .640), (.57, .480), (.65, .120), (1, .02)],
			'#5a4a4a', '#a0908a'))


def oma():
	import kiln
	iris = dict(freezing='#7a8aa0', corrupted='#fff0cc', laststand='#d8a868')[kiln.now()]
	return Look(glazemother, dict(iris=iris, white='#bdb2aa', veins=.6, glow=kiln.now('corrupted'), size=.58), lash_long=.008, teeth=dict(colour='#c8b898', gone=(3,)),
		ear=dict(colour='#b8a498', size=1.0),
		hair=([(0, .790), (.08, .800), (.16, .730), (.22, .640), (.27, .570), (.33, .545), (.40, .590), (.50, .640), (.57, .480), (.65, .120), (1, -.04)],
			'#575054', '#b8b0ae'))


def wick():
	import kiln
	iris = dict(freezing='#e8963a', corrupted='#fff0cc', laststand='#ffc04a')[kiln.now()]
	return Look(fusewick, dict(iris=iris, white='#a8763e', glow=True, kind='slit', size=.72, veins=.5), lash=None,
		teeth=dict(colour='#c4ac80', many=11, sharp=.92, gum='#4a1a18', gone=(2, 7)), teeth_in=.030, teeth_long=.074, teeth_wide=.76,
		ear=dict(colour='#80604f', size=1.1, long=.36, rise=.55, high=.50, out=.95),
		sober=dict(jaw=-7, grin=18, brows=-8, lids=6))


# ------------------------------------------------------------------ the Mothveil
# (`moth.now()`: what has become of them. Their eyes are dark where others' are white, and what light there is they throw back)
def palewing(s):
	"""Sylie: young, and nobody has told her. Skin so thin that the blood shows blue in it, dusk about her eyes; later soot, that she does not wipe off"""
	import moth
	S, R, D, L = '#c9bcc2', '#a87088', '#63536e', '#efe8ea'
	s.flesh(S, R, D, L, warm=.60, cool='#8b82aa', shade=.95, shine=1.0)
	m = s.face.m
	x, y = np.abs(s.x), s.y
	ex, ey = m['eye_apart'], m['eye_high']
	# (dusk about the eyes, as on a wing, rubbed in with a thumb and gone at its edges)
	r = np.hypot((x - ex - .010) / 1.35, y - ey - .004)
	s.lay('#6d5a78', np.exp(-(np.maximum(r - .045, 0) / .038) ** 2) * s.ahead * .60 * (.7 + .5 * s.clouds(.05, 7)))
	s.stroke([(ex + .070, ey + .010), (ex + .120, ey + .060), (ex + .135, ey + .140)], .014, '#6d5a78', .55, .005, (.2, .8))
	# (veins at the temple)
	for a, b in (((.262, .640), (.235, .540)), ((.250, .590), (.285, .520)), ((.225, .690), (.262, .640))): s.stroke([a, ((a[0] + b[0]) / 2 + .008, (a[1] + b[1]) / 2), b], .0055, '#8577a2', .45, .003, (.3, .7))
	s.lids(S, D, '#241a28', liner=1.2, shadow='#77617f', much=.60, wing=.3, water='#b88c9c', light='#efe8ea')
	s.brow(brow_line(s, .05, .006, .004, .0, .92), .013, '#7d6f7c', 18, .75)
	s.lips('#91627a', S, D, wet=.45, much=.75)
	s.nostrils(D, S, .6)
	s.bridge(S, L, .7)
	if moth.now('scarred'):
		cloud = s.clouds(.10, 5)
		s.lay('#2b2528', span(cloud + .22 * span(s.x, -.02, -.20) + .14 * span(y, .46, .20), .60, .78) * .82 * s.ahead)
		s.lay('#2b2528', span(noise(s.x * 1.4, s.y, .035, 9, 3), .60, .72) * bump(s.x, y, .12, .70, .16, .10) * .75)
		# (what ran down through it, once)
		s.stroke([(ex, ey - .075), (ex + .004, ey - .170), (ex - .010, ey - .300)], .011, S, .75, .003, (.1, .5), side=-1)
		s.scar([(.205, .400), (.170, .345), (.180, .300)], S, '#8a4a55', 1, .009)
	if moth.now('laststand'):
		# (ash, drawn across with three fingers, over a face that has been washed for it)
		for dy, wide in ((.030, .030), (-.006, .034), (-.044, .026)): s.stroke([(0, ey + dy - .010), (.15, ey + dy), (.30, ey + dy + .012)], wide, '#3a3238', .78, .006, (0, .2))
		s.scar([(.205, .400), (.170, .345), (.180, .300)], S, '#94616a', 1, .009)


def sylie():
	import moth
	eye = dict(iris='#a99bd0', white='#17111b', dark='#0c080f', size=.74, pupil=.52, rim=.9, veins=0, lit=1.0, shine=.45)
	pale = ('#9c929a', '#ded7d6') if not moth.now('scarred') else ('#857b82', '#c4bbba')
	return Look(palewing, eye, lash_long=.022, teeth=dict(colour='#cfc6c0', gum='#4a222c'), teeth_long=.052, ear=dict(colour='#c4b4bc', size=.95, long=.30, rise=.95, out=.60),
		hair=([(0, .800), (.08, .800), (.16, .730), (.22, .600), (.27, .470), (.31, .390), (.42, .080), (1, -.08)], *pale))


def silkreaver(s):
	"""Vesh: a long face like something kept under glass, six more eyes that open one after the other, a mouth sewn wider than it was"""
	import moth
	S, R, D, L = '#b9adb8', '#7f5674', '#3c2f48', '#eae4ec'
	s.flesh(S, R, D, L, warm=.35, cool='#6c6390', shine=1.0, shade=1.25)
	m = s.face.m
	x = np.abs(s.x)
	s.lay('#3a2d42', np.exp(-(np.maximum(np.hypot((x - m['eye_apart']) / 1.5, s.y - m['eye_high'] - .01) - .035, 0) / .034) ** 2) * .75 * s.ahead)
	s.lids(S, D, '#120c16', liner=1.5, shadow='#33253a', much=.95, wing=.9, water='#a8738a')
	s.brow(brow_line(s, .95, .0, .030, .004, .95), .014, '#2f2433', 18, .85)
	s.lips('#4d2a40', S, D, wet=.55, much=.95, line='#170c14')
	s.nostrils(D, S, .85)
	s.bridge(S, L, .7)
	for x_, y_, q, tilt in ((.060, .676, .022, .30), (.126, .708, .018, .45), (.190, .694, .014, .60)): small_eye(s, x_, y_, q, tilt, '#d3c4f6')
	# (its corners were cut and drawn together again)
	line = [(m['mouth_wide'] + .006, m['mouth_high'] + m['mouth_curl'] + .002), (.155, .268), (.210, .330)]
	s.stroke(line, .0075, '#2a1722', .92, .002, (.05, .6), high=-.004)
	for t in (.18, .38, .58, .78):
		a, b = line[0], line[-1]
		p = (a[0] + (b[0] - a[0]) * t + .004, a[1] + (b[1] - a[1]) * t - .006)
		s.stroke([(p[0] - .012, p[1] + .013), (p[0] + .010, p[1] - .012)], .0050, '#d8d0cc', .90, .001, (.1, .1), high=.003)
	if moth.burnt():
		s.lay('#2b2528', span(s.clouds(.11, 8) + .16 * span(s.y, .42, .10), .62, .80) * .75 * s.ahead)
		s.scar([(.02, .640), (.075, .560), (.150, .400), (.165, .300)], S, '#70394a', 1, .012)


def vesh():
	return Look(silkreaver, dict(iris='#d3c4f6', white='#1d1522', kind='slit', size=.70, veins=0, shine=.8), lash_long=.020, teeth=dict(colour='#c9c0b8', sharp=.75, many=11),
		ear=dict(colour='#a89aa8', size=.95, long=.34, rise=.90, out=.50),
		hair=([(0, .830), (.08, .815), (.15, .780), (.21, .680), (.27, .570), (.33, .545), (.40, .590), (.50, .640), (.57, .480), (.65, .120), (1, .04)], '#2c2430', '#8d8292'))


def duskregent(s):
	"""
	Malcor: he was seven, and that was four hundred years ago. Skin like the paper of a wasp's nest, sunk between its bones, no light left in it but the wet of
	his eyes, and they look at whoever speaks to him. The dusk of a wing lies round them. Two lines run down from there: he cut them himself, for his mother
	"""
	import moth
	S, R, D, L = '#b9adac', '#8a5a62', '#4a3b48', '#ddd5d2'
	s.flesh(S, R, D, L, warm=.45, cool='#766d8c', shine=.6, shade=1.15)
	s.age(1.65, D, L, brow=True, crow=True, cheek=True, frown=.8)
	m = s.face.m
	x, y = np.abs(s.x), s.y
	ex, ey = m['eye_apart'], m['eye_high']
	# (dusk, that has sunk into the sockets; the bands of a wing over the brow, nearly gone)
	r = np.hypot((x - ex) / 1.40, y - ey - .006)
	s.lay('#4b3a4a', np.exp(-(np.maximum(r - .034, 0) / .036) ** 2) * .72 * s.ahead)
	turn, far_ = np.arctan2(y - ey, x + .01), np.hypot(x, y - ey)
	brow = span(y, .625, .665) * span(far_, .46, .30) * s.ahead
	s.lay('#6b5766', brow * np.exp(-((np.mod(turn * 4.2, 1) - .5) / .06) ** 2) * .40)
	for q in (.20, .27): s.lay('#6b5766', brow * np.exp(-((far_ - q) / .008) ** 2) * .42)
	# (three hundred years more than anybody: the temples and the cheeks have fallen in, the skin hangs from what is left and is finely creased)
	s.lay('#54465a', bump(x, y, .262, .640, .034, .085) * .62 * span(s.z, -.30, -.10))
	s.lay('#54465a', bump(x, y, .176, .290, .040, .085) * .42 * s.ahead)
	crease = np.abs(noise(s.x * 1.0, y * 2.6, .034, 21, 3) - .5)
	s.lay(D, np.exp(-(crease / .020) ** 2) * s.ahead * (.16 + .30 * bump(x, y, ex + .02, ey - .075, .07, .035) + .22 * bump(x, y, .10, .17, .09, .09)))
	for i, (a, b) in enumerate(((.012, .050), (.030, .044), (.048, .050), (.066, .040))):
		s.furrow([(a, m['mouth_high'] + .020), (a * 1.05, m['mouth_high'] + .020 + b)], D, L, .0055, .55, 1 if i % 2 else -1, taper=(.1, .6))
		s.furrow([(a * .9, m['mouth_high'] - .020), (a, m['mouth_high'] - .010 - b)], D, L, .0055, .50, -1 if i % 3 else 1, taper=(.1, .6))
	# (the bags under his eyes, twice folded, and a line that has gone right down past the mouth)
	s.furrow([(ex - .060, ey - .052), (ex, ey - .078), (ex + .062, ey - .056)], D, L, .011, .90, taper=(.3, .3))
	s.furrow([(ex - .036, ey - .084), (ex + .012, ey - .104), (ex + .060, ey - .086)], D, L, .009, .60, taper=(.3, .4))
	s.furrow([(.100, .240), (.112, .170), (.102, .085)], D, L, .011, .75, taper=(.2, .5))
	# (spots of age: a few, of all sizes, on the brow and beside the eyes)
	for a, b, q, side in ((.170, .760, .019, 1), (.212, .715, .011, 1), (.120, .815, .012, 1), (.075, .745, .008, 1), (.215, .770, .015, -1), (.140, .735, .010, -1), (.236, .455, .013, 1), (.205, .420, .008, 1), (.226, .400, .015, -1), (.250, .500, .009, -1)):
		d = np.hypot((s.x * side - a) * 1.0, (y - b) * 1.25) + .004 * (noise(s.x, y, .012, 6, 2) - .5)
		s.lay('#785648', span(d, q, q * .55) * .62)
	for a, b in (((.268, .660), (.232, .550)), ((.250, .600), (.290, .530)), ((.215, .720), (.262, .650))): s.stroke([a, ((a[0] + b[0]) / 2 + .010, (a[1] + b[1]) / 2), b], .0065, '#6f6288', .55, .003, (.3, .7), high=.002)
	s.lids(S, D, '#241a22', liner=1.0, shadow='#574453', much=.75, water='#c98f94', light='#e6dedb')
	s.brow(brow_line(s, -.50, .004, -.026, .016, 1.10), .026, '#d8d1cc', 30, .80)
	s.lips('#8a7078', S, D, wet=.15, much=.55)
	s.nostrils(D, S, .9)
	s.bridge(S, L, .7)
	for a, low, much in ((-.014, .235, .55), (.012, .10, .80)): s.stroke([(ex + a, ey - .062), (ex + a + .008, .34), (ex + a - .012, low)], .0085, '#51404f', much, .002, (.05, .7), high=-.004)
	s.stroke([(0, m['mouth_high'] - .050), (0, .060)], .010, '#51404f', .60, .003, (.1, .6))
	if moth.now('scarred'): s.lay('#2b2528', span(s.clouds(.10, 5) + .16 * span(y, .46, .10), .60, .78) * .70 * s.ahead)
	if moth.now('laststand'):
		for dy, wide in ((.026, .026), (-.012, .030)): s.stroke([(0, ey + dy - .008), (.15, ey + dy), (.30, ey + dy + .012)], wide, '#3a3238', .60, .006, (0, .2))


def malcor():
	return Look(duskregent, dict(iris='#a998c4', white='#1f181f', dark='#0e0a10', size=.70, pupil=.46, rim=.9, veins=.25, lit=1.2, shine=.40), lash='#4a3a44', lash_long=.007, teeth=dict(colour='#a3937c', gum='#3a1c24', gone=(2, 6)), teeth_long=.058,
		ear=dict(colour='#a8989c', size=1.1, long=.26, rise=.8, out=.5),
		hair=([(0, .930), (.08, .930), (.16, .880), (.22, .740), (.27, .590), (.33, .500), (.42, .150), (1, -.10)], '#99908f', '#ded8d3'))


LOOKS = dict(
	tidesworn=Look(tidesworn, dict(iris='#9fc4b8', white='#b9aca2', veins=1.0, gaze=(0, -.01), size=.66), lash=None, teeth=dict(colour='#b8a682', gone=(3,)),
		hair=([(0, .800), (.09, .835), (.15, .760), (.21, .640), (.265, .500), (.30, .420), (.40, .120), (1, -.08)], '#7b7870', '#aeaaa0')),
	krakenbride=Look(krakenbride, dict(iris='#cfeee0', white='#aebcba', size=.50, pupil=.52, veins=.55, dark='#12191a'), lash_long=.020,
		teeth=dict(colour='#dfe6dc', sharp=.35), ear=None,
		hair=([(0, .815), (.10, .800), (.18, .690), (.24, .520), (.29, .380), (.40, .080), (1, -.10)], '#2f3833', '#7f8f84')),
	whalebane=Look(whalebane, dict(iris='#7fa3a8', white='#d3c8ba', veins=.5, gaze=(.06, .02)),
		dict(kind='dead', iris='#a8bcc0', white='#ccd0ce', veins=.8), lash=None, teeth=dict(colour='#bda87e', gone=(5,)),
		hair=([(0, .770), (.10, .790), (.17, .700), (.22, .560), (.27, .460), (.31, .360), (.42, .060), (1, -.12)], '#6d6353', '#bdb4a0')),
	cinderhart=ashka,
	glazemother=oma,
	fusewick=wick,
	stormshepherd=Look(stormshepherd, dict(iris='#8fa394', white='#cdbfac', size=.63, pupil=.38), lash=None, teeth=dict(colour='#e8d8b4'),
		hair=([(0, .765), (.10, .775), (.17, .700), (.225, .580), (.27, .460), (.31, .380), (.42, .060), (1, -.20)], '#4f2c1e', '#a8704a')),
	skyquiver=Look(skyquiver, dict(iris='#f0b42a', white='#e4dcd0', size=.58, pupil=.42, rim=.9), lash_long=.018, teeth=dict(colour='#efe4d0'),
		hair=([(0, .780), (.09, .790), (.16, .710), (.22, .580), (.27, .450), (.31, .370), (.42, .060), (1, -.10)], '#221822', '#74504a')),
	herdfather=Look(herdfather, dict(iris='#e8a832', white='#b88a4a', kind='bar', size=.80, veins=.2), lash='#2a1812', lash_long=.012,
		teeth=dict(colour='#d8c290', many=7), ear=dict(colour='#7c5240', size=1.35, long=.26, rise=.12, high=.50, out=1.15),
		hair=([(0, .760), (.10, .770), (.17, .690), (.22, .570), (.27, .450), (.32, .340), (.42, .020), (1, -.24)], '#8a6e4a', '#f6e4ba')),
	palewing=sylie,
	silkreaver=vesh,
	duskregent=malcor,
)
