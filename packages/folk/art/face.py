"""
A head: a simple mesh of the planes of a face, and the face itself drawn on it. Everything is in heads: x from the middle of the face, y up
from the chin (the eyes at a half). One side is drawn, the other is its mirror.
"""
import math
import numpy as np
from mathutils import Vector
from brush import bump, curve, ease, far, mix, noise, rgb, span, within

# y: half as wide, how far to the front, how far to the back
MAN = ((1.00, .010, .010, .010), (.975, .150, .170, .190), (.90, .255, .290, .320), (.80, .315, .368, .395), (.68, .335, .400, .420), (.58, .333, .402, .420), (.50, .322, .384, .395), (.40, .316, .376, .345), (.30, .300, .374, .280),
	(.21, .276, .372, .225), (.12, .238, .368, .185), (.045, .180, .350, .165), (.000, .135, .300, .160), (-.030, .140, .150, .165), (-.10, .165, .110, .180), (-.24, .180, .110, .195), (-.42, .235, .130, .235))
WOMAN = ((1.00, .010, .010, .010), (.975, .150, .170, .190), (.90, .255, .290, .325), (.80, .312, .365, .400), (.68, .325, .395, .420), (.58, .318, .396, .415), (.50, .305, .378, .385), (.40, .295, .370, .330), (.30, .268, .366, .265),
	(.21, .228, .362, .205), (.12, .178, .354, .165), (.045, .118, .335, .145), (.000, .080, .290, .140), (-.030, .105, .130, .145), (-.10, .122, .090, .152), (-.24, .128, .088, .160), (-.42, .175, .105, .195))
ROWS = (1.0, .955, .88, .79, .70, .63, .585, .545, .505, .46, .41, .36, .325, .295, .255, .213, .175, .12, .055, .005, -.030, -.12, -.27, -.42)
ROUND = (0, .026, .056, .10, .155, .215, .285, .37, .48, .60, .73, .86, 1)

def smoothly(z, table):
	zs = [r[0] for r in table][::-1]; z = np.asarray(z, 'f8'); out = []
	for k in (1, 2, 3):
		v = [r[k] for r in table][::-1]; i = np.clip(np.searchsorted(zs, z) - 1, 0, len(zs) - 2); a = np.array(zs)[i]; b = np.array(zs)[i + 1]; t = np.clip((z - a) / (b - a), 0, 1); v = np.array(v)
		slope = np.gradient(v, zs); h = b - a
		out.append(v[i] * (2 * t ** 3 - 3 * t ** 2 + 1) + h * slope[i] * (t ** 3 - 2 * t ** 2 + t) + v[i + 1] * (-2 * t ** 3 + 3 * t ** 2) + h * slope[i + 1] * (t ** 3 - t ** 2))
	return out

class Head:
	"""`at` the chin's height on the middle line, `h` how high it is. The rest: how the planes of this face differ from the plain one"""
	def __init__(self, at, h, woman=False, jaw=1.0, nose=1.0, brow=1.0, cheek=1.0, chin=1.0, bridge=1.0, lips=1.0, neck=1.0, wide=1.0, hook=0.0, lean=0.12, gap=1.0, nosew=1.0, mouthw=1.0, eyes=0.0, tip=0.0, mouthy=0.0, brows=0.0, box=2.35, bones=1.0, temple=1.0, jowl=1.0, snub=0.0, much=.5):
		self.at, self.h, self.woman, self.table = Vector(at), h, woman, WOMAN if woman else MAN
		# (how far it goes from the plain face: a little is a person, more is a caricature)
		near = lambda q: 1 + (q - 1) * much
		jaw, nose, brow, cheek, chin, bridge, lips, wide, gap, nosew, mouthw, bones, temple, jowl = map(near, (jaw, nose, brow, cheek, chin, bridge, lips, wide, gap, nosew, mouthw, bones, temple, jowl)); hook, eyes, tip, mouthy, brows, snub = (q * much for q in (hook, eyes, tip, mouthy, brows, snub)); box = 2.35 + (box - 2.35) * much; self.much = much
		self.set = dict(jaw=jaw, nose=nose, brow=brow, cheek=cheek, chin=chin, bridge=bridge, lips=lips, neck=neck, wide=wide, hook=hook, lean=lean, box=box, bones=bones, temple=temple, jowl=jowl, snub=snub)
		# (where the features of the plain face are on this one: how high, and how far apart)
		self.plain = (-.42, -.03, 0, .209, .318, .505, .598, .76, 1.0); self.mine = (-.42, -.03, 0, .209 + mouthy, .318 + tip, .505 + eyes, .598 + eyes + brows, .76 + eyes * .4, 1.0); self.apart = mouthw, nosew, gap
	def field(self, p):
		q = np.stack([np.abs(p[..., 0] - self.at.x), self.at.y - p[..., 1], p[..., 2] - self.at.z], -1) / self.h; a = np.arctan2(q[..., 0], q[..., 1]) / math.pi; y = np.clip(q[..., 2], -.42, 1); x, f, _ = self.shape(np.clip(a, 0, 1), y); return (np.hypot(q[..., 0], q[..., 1]) - np.hypot(x, f) + np.abs(q[..., 2] - y)) * self.h
	def there(self, x, y):
		"""Where a place of this face (x, y) is on the plain one: its features are drawn and raised there"""
		q = np.interp(y, self.mine, self.plain); m, n, g = self.apart; k = np.interp(q, (.0, .19, .23, .30, .36, .46, .60, .80), (1, m, m, n, n, g, g, 1)); x = np.asarray(x); a = np.abs(x); return np.sign(x) * mix(a / k, a, span(a, .21, .33)), q
	def on(self, c):
		"""The painter, looking at the face straight on, in the places of the plain one"""
		c.front(tuple(self.at), self.h, both=True); c.x, c.y = (np.asarray(q, 'f4') for q in self.there(c.x, c.y)); return c
	def shape(self, a, y):
		"""x, forward, up (in heads) at the angle `a` (0 the front, 1 the back) and height `y`"""
		s = self.set; w, f, b = smoothly(y, self.table); w = w * s['wide'] * mix(1.0, s['jaw'], span(y, .42, .12) * span(y, -.05, .02)) * mix(1.0, s['neck'], span(y, .0, -.1)) * (1 + (s['bones'] - 1) * np.exp(-((y - .42) / .10) ** 2)) * (1 + (s['temple'] - 1) * np.exp(-((y - .72) / .16) ** 2)) * (1 + (s['jowl'] - 1) * np.exp(-((y - .19) / .09) ** 2))
		# (under the jaw it draws in: the neck to be seen is the trunk's, which runs up into it)
		q = span(y, -.035, -.14); w, f, b = w * (1 - .34 * q), f * (1 - .45 * q), b * (1 - .30 * q)
		t = a * math.pi; sn, cs = np.sin(t), np.cos(t); p = 2 / s['box']
		x = w * np.sign(sn) * np.abs(sn) ** p; fwd = np.where(cs > 0, f * np.abs(cs) ** p, -b * np.abs(cs) ** p); ahead = span(cs, 0.05, 0.55); high = y; X, y = self.there(x, y)
		up = np.interp(y, (.268, .300, .345, .43, .52, .585), (0, .060, .112, .068 * s['bridge'], .030 * s['bridge'], 0)); up = up * s['nose'] + s['hook'] * bump(0, y, 0, .43, 1, .04) + s['snub'] * (bump(0, y, 0, .335, 1, .025) - .6 * bump(0, y, 0, .42, 1, .05))
		broad = np.interp(y, (.26, .31, .36, .46, .58), (.040, .046, .034, .024, .030)); add = up * np.exp(-(np.abs(X) / broad) ** 2.4)
		add = add + .022 * s['nose'] * bump(np.abs(X), y, .042, .318, .020, .022)
		add = add - .046 * bump(np.abs(X), y, .140, .508, .070, .040) + .020 * s['brow'] * bump(np.abs(X), y, .115, .580, .10, .026) + .020 * s['cheek'] * bump(np.abs(X), y, .200, .415, .065, .055)
		add = add - .012 * s['cheek'] * bump(np.abs(X), y, .200, .26, .05, .07) + .016 * bump(X, y, 0, .215, .085, .060) + .013 * s['lips'] * (bump(X, y, 0, .232, .055, .012) + 1.15 * bump(X, y, 0, .188, .046, .014)) - .012 * bump(X, y, 0, .211, .07, .006) - .012 * bump(X, y, 0, .148, .06, .018) + .024 * s['chin'] * bump(X, y, 0, .075, .055, .042)
		return x, fwd + add * ahead - s['lean'] * span(high, -.03, -.42) * 1.0, high
	def __call__(self, x, y):
		"""The point of the face at x (left of the middle), y (over the chin), on its front"""
		lo, hi = 0.0, 0.5
		for _ in range(24):
			m = (lo + hi) / 2
			if float(self.shape(np.float64(m), np.float64(y))[0]) < abs(x): lo = m
			else: hi = m
		_, f, _ = self.shape(np.float64((lo + hi) / 2), np.float64(y)); return self.at + Vector((x, -float(f), y)) * self.h

def add_head(m, head, paint, bones, fine=2.3, part='head', joins=()):
	"""The mesh of it: half, and its mirror. The front takes most of the card"""
	open_ = lambda u: u * (0.42 + 0.58 * u * u)
	flat = np.interp(np.array(ROUND), open_(np.linspace(0, 1, 400)), np.linspace(0, 1, 400))
	rows_ = np.interp(ROWS, head.plain, head.mine)
	def fn(u, v):
		y = np.interp(v, np.linspace(0, 1, len(ROWS)), rows_); x, f, z = head.shape(open_(np.asarray(u)), y); return np.stack([x * head.h + head.at.x, -f * head.h + head.at.y, z * head.h + head.at.z], -1)
	fn = m.meld(fn, joins, off=(0, head.at.y, None)); m.surf(fn, flat, np.linspace(0, 1, len(ROWS)), paint, bones, mirror=True, part=part, fine=fine, many=True, wide=head.h * 0.62, tall=head.h * 1.42, off=(0, head.at.y, None))

# the rims of an eye, from its inner corner out: over it, and how low under it
EYES = dict(almond=([(-1.0, -.10), (-.72, .20), (-.20, .46), (.30, .42), (.74, .20), (1.02, .02)], -.26), round=([(-.98, -.06), (-.74, .34), (-.18, .64), (.36, .60), (.78, .30), (1.0, -.02)], -.46), hooded=([(-1.0, -.10), (-.62, .20), (-.10, .28), (.40, .22), (.80, .06), (1.06, -.12)], -.26),
	narrow=([(-1.08, -.10), (-.60, .10), (-.05, .20), (.45, .20), (.85, .12), (1.18, .06)], -.15), fox=([(-1.10, -.26), (-.66, .10), (-.12, .38), (.40, .44), (.84, .36), (1.22, .30)], -.20), droop=([(-.98, .02), (-.70, .26), (-.20, .42), (.30, .34), (.74, .06), (1.06, -.24)], -.34),
	merry=([(-1.0, -.10), (-.66, .18), (-.15, .38), (.35, .34), (.76, .12), (1.04, -.10)], -.06), long=([(-1.12, -.14), (-.70, .16), (-.15, .40), (.35, .40), (.88, .22), (1.34, .12)], -.24), shut=([(-1.0, .02), (-.6, -.12), (-.05, -.18), (.45, -.15), (.85, -.02), (1.06, .10)], -.34))

def draw(c, head, skin='#d9a07a', red='#c0604c', dark='#6d3a3a', brow='#3a2620', iris='#3f86a8', lip='#b0574f', lash='#1d1216', eye=1.0, tilt=0.0, frown=0.5, thick=1.0, beard=None, stubble=0.0, stubbled='#4a3a3c', shadow=0.0, shade='#4a2a50', age=0.0, scar=None, glow=False, open_=1.0, mouth=0.0, browhigh=0.0, freckles=0.0, light='#ffe2c0', look='almond', black=False, arch=0.0, inner=0.0, tail=0.0, full=(1.0, 1.0), hollow=1.0, bags=0.0, under=None):
	"""The face drawn on: the planes of it in light and shade, then the brows, the eyes, the nose and the mouth"""
	k_ = head.much; near = lambda q: 1 + (q - 1) * k_; eye, thick, hollow = near(eye), near(thick), near(hollow); full = tuple(near(q) for q in full); age, shadow, bags, freckles = age * .62, shadow * .6, bags * .5, freckles * .55; frown = frown * .55 + (.42 if look not in ('shut',) else .1); shadow = shadow + .26; thick = thick * 1.10; mouth = mouth - .9; tail = tail + .012; tilt, tail, browhigh, arch, mouth = tilt * .6, tail * .55, browhigh * .6, arch * .8, mouth * .55
	eye = eye * (1.02 if head.woman else .92); head.on(c); c.mask = 1.0; X, Y = c.x, c.y; ahead = span(-c.out[..., 1], -0.05, 0.45); S = rgb(skin); D = rgb(dark); R = rgb(red); W = rgb(light); f = c.fine; w = head.woman
	c.lay(S); c.lay(mix(S, R, 0.35), noise(X, Y, .16, 3) * 0.5)
	c.mask = ahead
	# (warm over the cheeks and the nose, cooler about the jaw, light on the brow)
	c.dab(.20, .37, .10, .075, mix(S, R, 0.6), 0.32); c.dab(0, .335, .055, .045, mix(S, R, 0.6), 0.30); c.dab(0, .11, .22, .09, mix(S, rgb('#6f6a78'), 0.35), 0.45 if not w else 0.12); c.dab(0, .70, .20, .10, W, 0.20)
	T = mix(S, D, 0.52 if not w else 0.36); H = mix(S, W, 0.55)
	# planes: under the brow, beside the nose, under the cheekbone, the temple, under the nose, the lip and the chin
	c.dab(.118, .535, .085, .030, T, 0.72 + shadow * 0.2); c.dab(.060, .50, .024, .050, T, 0.62); c.dab(.066, .37, .020, .055, T, 0.42); c.dab(.245, .275, .060, .080, T, min(.55 * head.set['cheek'] * hollow, .95)); c.dab(.32, .60, .05, .10, T, 0.45)
	c.dab(0, .268, .055, .014, T, 0.75); c.dab(0, .150, .060, .016, T, 0.70); c.dab(.0, -.03, .30, .030, mix(T, D, .5), 0.85); c.dab(.27, .12, .05, .10, T, 0.45)
	c.line([(.048, .305), (.078, .262), (.105, .215), (.112, .180)], .014, T, .030, (0.16 if not w else 0.0) + 0.45 * age, (0.3, 0.5))
	# light: the brow, down the nose and its tip, the cheekbone, over the lip, the chin
	c.dab(.085, .625, .085, .032, H, 0.50); c.line([(0, .555), (0, .47), (0, .40)], .018, H, .024, 0.42, (0.4, 0.2)); c.dab(0, .350, .018, .016, mix(H, W, .5), 0.5); c.dab(.205, .432, .058, .022, H, 0.62); c.dab(0, .085, .040, .024, H, 0.50); c.dab(.030, .247, .012, .012, H, 0.35)
	# the wings of the nose and its holes
	c.line([(.040, .345), (.062, .328), (.060, .302), (.040, .296)], .007, D, .012, 0.42, (0.3, 0.3)); c.line([(.012, .293), (.028, .298), (.042, .293)], .011, mix(D, rgb('#1a0c10'), .6), .008, 0.9, (0.3, 0.3)); c.dab(.045, .325, .012, .012, H, 0.35)
	if age:
		for y, k in ((.655, 1), (.700, .8), (.742, .6)): c.line([(.0, y), (.07, y + .008), (.15, y + .002)], .007, T, .010, age * k * .7, (0, .5)); c.line([(.0, y - .010), (.07, y - .002), (.14, y - .008)], .007, H, .010, age * k * .4, (0, .5))
		c.line([(.200, .480), (.150, .455), (.095, .462)], .008, T, .012, age * .7, (.4, .4))
		for k in (-1, 0, 1): c.line([(.235, .512 + k * .010), (.275, .520 + k * .026)], .005, T, .007, age * .7, (.1, .6))
	if shadow: c.dab(.142, .510, .095, .055, shade, shadow)
	if bags: c.dab(.150, .438, .060, .016, T, .8 * bags); c.dab(.150, .458, .052, .010, H, .4 * bags)
	if under: under(c)
	# ---- the eye
	e = lambda x, y: (.142 + (x * math.cos(tilt) - y * math.sin(tilt)) * .082 * eye, .505 + (x * math.sin(tilt) + y * math.cos(tilt)) * .082 * eye)
	o = open_; shape_, low = EYES[look]; low *= o; top = [(x, y * o if 0 < i < len(shape_) - 1 else y) for i, (x, y) in enumerate(shape_)]; foot = [top[-1], (.55, low * .85), (.0, low * 1.1), (-.55, low * .85), top[0]]
	upper, lower = curve([e(*p) for p in top], 8), curve([e(*p) for p in foot], 8); ball = np.concatenate([upper, lower[1:-1]]); d = within(X, Y, ball); inside = c.cover(d); K = .082 * eye
	c.line([e(-.9, .25), e(-.2, .74 * o + .06), e(.5, .66 * o + .06), e(1.05, .26)], .009, D, .010, 0.75, (.3, .3)); c.line([e(-.7, low - .16), e(.1, low - .30), e(.9, low - .06)], .010, T, .014, 0.55, (.4, .4))
	if look in ('hooded', 'droop'): c.shape([e(-.95, .0), e(-.5, .44), e(.1, .56), e(.7, .40), e(1.15, .0), e(.8, .10), e(.1, .30), e(-.5, .22)], mix(S, D, .26), .012, .6, 4)
	if look == 'shut': c.lay(mix(S, D, .22), inside)
	elif black: c.lay('#140c18', inside); c.lay(iris, inside * bump(X, Y, *e(.0, low * .55), K * .55, K * .20) * .8); c.lay('#ffffff', inside * c.cover(np.hypot(X - e(-.28, .16)[0], Y - e(-.28, .16)[1]) - K * .13)); c.lay('#ffffff', inside * c.cover(np.hypot(X - e(.26, -.02)[0], Y - e(.26, -.02)[1]) - K * .06) * .8)
	elif glow: c.lay(iris, inside); c.lay(np.minimum(rgb(iris) * np.array((1.0, .72, .55), 'f4'), 1), inside * span(np.abs(X - .142), K * .15, K * .95)); c.lay(mix(rgb(iris), rgb('#ffffff'), .75), inside * bump(X, Y, *e(0, .06), K * .26, K * .20)); c.lay(iris, np.exp(-np.maximum(d, 0) / .018) * .45 * (1 - inside), 'light'); c.glow = np.maximum(c.glow, inside * ahead)
	else:
		c.lay('#d8d0cc', inside); c.lay('#8d7d88', inside * span(Y, e(0, .02)[1], e(0, .45 * o)[1]) * .85); c.lay('#c08a80', inside * span(np.abs(X - .142), K * .55, K * 1.0) * .55)
		ix, iy = e(-.04, .07); r = np.hypot(X - ix, Y - iy) / (K * .43); I = rgb(iris); c.lay(I * .55, inside * c.cover((r - 1) * K * .43)); c.lay(np.minimum(I * 1.45, 1), inside * c.cover((r - .80) * K * .43, .006) * span(iy + K * .15 - Y, -K * .1, K * .35)); c.lay('#0c080c', inside * c.cover((r - .42) * K * .43)); c.lay('#ffffff', inside * c.cover(np.hypot(X - ix + K * .15, Y - iy - K * .15) - K * .10))
	c.line([e(*p) for p in top], .017 * thick ** .3 * (1.25 if w else 1.0), lash, 0, 1.0, (.35, .10)); c.line([e(*p) for p in foot], .007, mix(D, rgb(lash), .45), .005, .8, (.2, .3))
	if w and look != 'shut': c.line([e(.80, .16), e(1.12, .20), e(1.34, .40)], .014, lash, 0, 1.0, (0, .8))
	# ---- the brow: a dark shape, then hairs of it
	by = browhigh; a, b_, z = (.050 + inner, .560 + by - .026 * frown), (.148, .598 + by + .004 * frown + arch), (.245, .578 + by - .012 * (1 - frown) + tail)
	dd, t = c.line([a, (.092 + inner * .5, .580 + by - .010 * frown + arch * .5), b_, z], .034 * thick, brow, .006, .92, (.12, .75)); r_ = np.random.RandomState(4)
	for i in range(16):
		q = i / 15; p = curve([a, b_, z], 10)[int(q * 20)]; l = .024 * thick * (1.2 - q * .6); c.line([(p[0] - .008, p[1] - l * .55), (p[0] + .012 + .016 * q, p[1] + l * (.55 - .5 * q))], .005, mix(rgb(brow), S, .25 if i % 3 == 0 else 0), 0, .8, (.1, .7), 0)
	# ---- the mouth
	L = rgb(lip); mw = .098 if not w else .084; up, lo_ = (1.0 if not w else 1.28) * full[0], (1.0 if not w else 1.28) * full[1]; bend = mouth * .016
	L = mix(S, L, .72); c.shape([(0, .208 + .026 * up), (.022, .208 + .034 * up), (.055, .208 + .023 * up), (mw, .211 + bend), (.05, .207), (0, .208)], mix(L, D, .42), .006, .9, 4); c.shape([(0, .208), (.05, .207), (mw * .94, .210 + bend), (.058, .208 - .028 * lo_), (.020, .208 - .040 * lo_), (0, .208 - .041 * lo_)], L, .008, .85, 4)
	c.dab(.018, .190, .026, .008, mix(L, rgb('#ffffff'), .55), .75 if w else .42); c.line([(0, .209), (.03, .2065), (.065, .210), (mw + .010, .209 + bend * 1.6)], .0085, '#2c1216', .004, 1.0, (0, .45)); c.dab(mw + .014, .207 + bend, .012, .014, T, .7)
	if freckles: c.lay(mix(S, R, .9) * .8, (noise(X, Y, .018, 9, 1) > .80) * bump(X, Y, .13, .40, .13, .06) * freckles)
	if stubble or beard:
		zone = np.maximum(span(X, .17, .23) * span(Y, .46, .38), span(Y, .20, .12)) * span(Y, -.08, -.02); zone = np.maximum(zone, bump(X, Y, .05, .262, .055, .014)); zone = np.maximum(zone, bump(X, Y, 0, .145, .03, .020)) * (1 - bump(X, Y, 0, .20, mw * 1.05, .030))
		c.lay(rgb(stubbled), zone * (stubble * (.35 + .65 * noise(X, Y, .012, 2, 2))))
	if scar: c.line(scar, .012, mix(S, R, .7) * .8, .004, .9, (.3, .3)); c.line([(x + .007, y + .004) for x, y in scar], .005, H, .004, .8, (.3, .3))
	c.crisp = np.maximum(c.crisp, ahead * np.maximum(bump(X, Y, .142, .53, .13, .09), bump(X, Y, 0, .21, .13, .06))); c.mask = 1.0
	return c
