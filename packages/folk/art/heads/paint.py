"""
The face painted on its sculpture. The form is known (`Face.read`), so its light and its shade are laid by it; the lids, the lips and the
nose are drawn on the same lines the net runs along. Places are said in heads: x to its left, y up from the chin, z to the front.
"""
import math
import numpy as np
from brush import bump, curve, ease, far, mix, noise, rgb, span, within
from heads.sculpt import ROW


def in_front(draw):
	"""What is drawn by its place left, right, up and down alone is on the front of the head, not on its back too"""
	def drawn(self, *said, **more):
		was = self.c.colour.copy()
		draw(self, *said, **more)
		self.c.colour[...] = mix(was, self.c.colour, span(self.z, -.05, .05)[..., None])
	return drawn


class Skin:
	"""The painter of one face, at one card. What is drawn is drawn on both sides, or on one (`side` 1: its left, -1: its right)"""
	def __init__(self, card, face, s, v):
		self.c, self.face = card, face
		p = face.read('skin', s, v).astype('f4')
		self.x, self.y, self.z = p[..., 0], p[..., 1], p[..., 2]
		self.out = face.read('out', s, v).astype('f4')
		self.sky = face.read('sky', s, v).astype('f4')
		self.edge = face.read('edge', s, v).astype('f4')
		self.deep = face.read('deep', s, v).astype('f4')
		self.line = np.asarray(v, 'f4') * (len(ROW) - 1)
		self.ahead = span(self.out[..., 2], -.05, .35)
		self.turn = np.arctan2(np.abs(self.x), self.z) / math.pi
		self.fine = float(np.median(np.abs(np.diff(self.x[self.x.shape[0] // 2]))))
		# (a coarse look at where everything is, so a stroke is only worked out near where it goes)
		self.few = 24
		self.near = self.x[::self.few, ::self.few], self.y[::self.few, ::self.few]

	# ------------------------------------------------------------ strokes
	def part(self, points, room, side):
		"""The rows and columns of the card a drawing touches"""
		q = np.asarray(points, 'f8')
		x, y = self.near
		a = np.abs(x) if side == 0 else x * side
		hit = (a > q[:, 0].min() - room) & (a < q[:, 0].max() + room) & (y > q[:, 1].min() - room) & (y < q[:, 1].max() + room)
		if not hit.any(): return None
		rows, cols = np.nonzero(hit.any(1))[0], np.nonzero(hit.any(0))[0]
		return slice(max(0, (rows[0] - 1) * self.few), (rows[-1] + 2) * self.few), slice(max(0, (cols[0] - 1) * self.few), (cols[-1] + 2) * self.few)
	def lay(self, colour, much, at=None, how='mix'):
		colour = rgb(colour) if isinstance(colour, (str, tuple, list)) else colour
		at = at or (slice(None), slice(None))
		m = np.asarray(much, 'f4')
		m = m[..., None] if m.ndim == 2 else m
		was = self.c.colour[at]
		if how == 'mix': now = mix(was, colour, m)
		elif how == 'times': now = was * mix(1.0, colour, m)
		else: now = 1 - (1 - was) * (1 - colour * m)
		self.c.colour[at] = now
	def raise_(self, by, at=None):
		at = at or (slice(None), slice(None))
		self.c.high[at] = self.c.high[at] + np.asarray(by * self.face.h, 'f4')
	def stroke(self, points, wide, colour, much=1.0, soft=.0, taper=(.3, .3), side=0, how='mix', high=0.0, smooth=8):
		"""A stroke that thins at its ends; `high`: how far it stands up (or goes in)"""
		q = curve(points, smooth) if smooth and len(points) > 2 else np.asarray(points, 'f8')
		at = self.part(q, wide + soft * 3 + .01, side)
		if at is None: return
		x = np.abs(self.x[at]) if side == 0 else self.x[at] * side
		d, t = far(x, self.y[at], q)
		k = np.ones_like(t)
		if taper[0]: k = np.minimum(k, .08 + .92 * ease(t / taper[0]))
		if taper[1]: k = np.minimum(k, .08 + .92 * ease((1 - t) / taper[1]))
		on = self.cover(d - wide * k / 2, soft) * self.ahead[at]
		self.lay(colour, on * much, at, how)
		if high: self.raise_(high * np.exp(-(d / (wide * k * .6 + 1e-6)) ** 2) * self.ahead[at], at)
	def cover(self, d, soft=0.0):
		soft = max(soft, self.fine * 1.3)
		return ease(.5 - d / soft)
	def shape(self, points, colour, much=1.0, soft=0.0, side=0, how='mix', smooth=6, high=0.0):
		q = curve(points, smooth, True) if smooth else np.asarray(points, 'f8')
		at = self.part(q, soft * 2 + .01, side)
		if at is None: return
		x = np.abs(self.x[at]) if side == 0 else self.x[at] * side
		d = within(x, self.y[at], q)
		on = self.cover(d, soft) * self.ahead[at]
		self.lay(colour, on * much, at, how)
		if high: self.raise_(high * on, at)
	def dab(self, x, y, wide, tall, colour, much=1.0, side=0, how='mix'):
		at = self.part([(x - wide * 2.4, y - tall * 2.4), (x + wide * 2.4, y + tall * 2.4)], 0, side)
		if at is None: return
		a = np.abs(self.x[at]) if side == 0 else self.x[at] * side
		self.lay(colour, bump(a, self.y[at], x, y, wide, tall) * much * self.ahead[at], at, how)
	def spot(self, x, y, r, colour, much=1.0, side=0):
		at = self.part([(x - r, y - r), (x + r, y + r)], .01, side)
		if at is None: return
		a = np.abs(self.x[at]) if side == 0 else self.x[at] * side
		self.lay(colour, self.cover(np.hypot(a - x, self.y[at] - y) - r) * much, at)
	def clouds(self, size, seed=0, octaves=3): return noise(self.x + self.z * .6, self.y + self.z * .3, size, self.c.seed + seed, octaves)

	# ------------------------------------------------------------ flesh
	def flesh(self, tone, red, dark, light, warm=1.0, cool='#6f6a86', shade=1.0, shine=1.0, beard_blue=0.0):
		"""The planes of it: warm where the blood is near, cool about the jaw, dark where the sky does not reach, light on what stands out"""
		m = self.face.m
		S, R, D, L, C = (rgb(q) for q in (tone, red, dark, light, cool))
		self.c.colour[...] = S
		x, y, z = np.abs(self.x), self.y, self.z
		self.lay(mix(S, R, .30), span(self.clouds(.16, 1), .35, .8) * .45 * warm)
		self.lay(mix(S, C, .25), span(self.clouds(.13, 5), .5, .85) * .35)
		eye, nose, mouth = m['eye_high'], .335 - m['nose_long'], m['mouth_high']
		self.lay(mix(S, R, .62), bump(x, y, .185, eye - .115, .105, .085) * self.ahead * .52 * warm)
		self.lay(mix(S, R, .75), bump(x, y, 0, nose, .062, .052) * self.ahead * .58 * warm)
		self.lay(mix(S, R, .45), bump(x, y, 0, .070, .080, .050) * self.ahead * .35 * warm)
		self.lay(mix(S, C, .45), (span(y, mouth + .03, .06) * span(x, .02, .16) + bump(x, y, 0, mouth, .16, .11)) * span(z, -.05, .1) * (.30 + beard_blue))
		self.lay(mix(S, L, .35), bump(x, y, 0, .74, .20, .12) * .40)
		# (light from over its left shoulder, and what the sky does not see)
		way = self.out @ (np.array((-.26, .74, .62), 'f4') / 1.0)
		dark_, half = mix(S, D, .80) * .86, mix(S, D, .42)
		self.lay(half, span(way, .52, .12) * .62 * shade)
		self.lay(dark_, span(way, .22, -.35) * .60 * shade)
		near = 1 - self.sky
		self.lay(half, span(near, .10, .42) * .60 * shade)
		self.lay(dark_, span(near, .30, .72) * .72 * shade)
		self.lay(D * .55, span(near, .62, .95) * .55 * shade)
		self.lay(mix(S, L, .55), span(way, .70, .98) * .42 * shine)
		self.lay(mix(S, L, .80), span(self.edge, .34, .74) * span(way, .25, .8) * .42 * shine * self.ahead)
	def lit(self, x, y, wide, tall, colour, much=.5): self.dab(x, y, wide, tall, colour, much)

	# ------------------------------------------------------------ the eyes
	@in_front
	def lids(self, tone, dark, lash, liner=1.0, shadow=None, much=.5, water='#d89a90', wing=0.0, light='#ffe8d0', heavy=0.0):
		"""What lies about an eye: its shadow, the fold of the lid, the dark of the lashes, the wet rim under it"""
		face, m = self.face, self.face.m
		S, D, K = rgb(tone), rgb(dark), rgb(lash)
		ex, ew = m['eye_apart'], m['eye_wide']
		for side in (1, -1):
			at = self.part([(ex - ew - .07, m['eye_high'] - .12), (ex + ew + .10, m['eye_high'] + .15)], 0, side)
			x, y, line = self.x[at] * side, self.y[at], self.line[at]
			top, low, arch = face.opening(x, side)
			t = (x - ex) / ew
			on = span(np.abs(t), 1.30, .92)
			ends = np.clip(1.02 - np.abs(t), 0, 1) ** .5
			lid = m['lid'] * (.45 + .55 * arch)
			if shadow: self.lay(shadow, np.exp(-(((x - ex) / (ew * 1.30)) ** 2 + ((y - m['eye_high'] - .012) / .058) ** 2)) * much, at)
			# (the upper lid is a rounded plane: light in its middle, dark in its fold)
			self.lay(mix(S, rgb(light), .35), bump(t, (y - top) / lid, -.05, .55, .55, .42) * .38 * (1 - heavy * .5), at)
			fold = np.exp(-((y - top - lid) / .0075) ** 2) * on * ends
			self.lay(D * .62, fold * .85 * min(m['fold'], 1.2), at)
			self.lay(mix(S, rgb(light), .5), np.exp(-((y - top - lid - .016) / .010) ** 2) * on * ends * .30, at)
			if m['fold'] > 1.15:
				for k in (1, 2): self.lay(D * .8, np.exp(-((y - top - lid - .017 * k) / .005) ** 2) * on * ends * (m['fold'] - 1) * .75 / k, at)
			# (under it: the bag, and the hollow under that)
			self.lay(D, np.exp(-((y - low + .030 + .006 * (1 - t * t)) / .009) ** 2) * on * ends * .42, at)
			self.lay(mix(S, rgb(light), .4), np.exp(-((y - low + .016) / .008) ** 2) * on * ends * .28, at)
			# (the lashes' line, thick to its outer end)
			w = (.0070 + .0050 * span(t, -.8, .9)) * liner
			edge = np.clip(1 - np.maximum(np.abs(t) - 1.0, 0) / .10, 0, 1) if not wing else np.clip(1 - np.maximum(t - 1, 0) / (.55 * wing), 0,
				1) * np.clip(1 + (t + 1) / .1, 0, 1)
			over = y - top - (np.maximum(t - 1, 0) * .040 * (1 if wing else 0))
			self.lay(K, self.cover(over - w * edge) * self.cover(-over - .012) * (edge > 0), at)
			rim = span(line, ROW['lid'] - .02, ROW['lid'] + .25) * span(line, ROW['eye top'] + .5, ROW['eye top'] + .3) * span(np.abs(t), 1.0, .95)
			self.lay(K, rim, at)
			foot = span(line, ROW['eye foot'] - .4, ROW['eye foot'] - .2) * span(line, ROW['under'] + .02, ROW['under'] - .2) * span(np.abs(t), 1.0, .95)
			self.lay(mix(rgb(water), S, .25), foot * .95, at)
			self.lay(mix(K, D, .4), np.exp(-((y - low + .003) / .0042) ** 2) * span(np.abs(t), .99, .86) * (.35 + .5 * span(t, -.4, .9)) * min(liner, 1.2), at)
			self.lay(mix(rgb(water), rgb('#b04a50'), .4), bump(x, y, ex - ew * .97, m['eye_high'] - m['eye_tilt'] * .48, .009, .007) * .8, at)
			self.lay('#1a0e12', span(self.deep[at], .020, .040) * span(np.abs(t), 1.0, .95), at)
	def brow(self, points, wide, colour, hairs=26, much=.92, seed=4, side=0, bare=None):
		"""A brow: its shape, then hair by hair, each lying further over toward the temple"""
		B = rgb(colour)
		self.stroke(points, wide, B, much * .72, wide * .45, (.10, .65), side, high=.0035)
		q = curve(points, 14)
		r = np.random.RandomState(seed)
		step = np.gradient(q, axis=0)
		for i in range(hairs):
			t = i / (hairs - 1)
			k = int(t * (len(q) - 1))
			p, d = q[k], step[k] / max(np.linalg.norm(step[k]), 1e-6)
			n = np.array((-d[1], d[0]))
			long = wide * (1.25 - .55 * t) * r.uniform(.8, 1.2)
			lean = mix(.35, 1.6, t)
			o = p[:2] + n * wide * r.uniform(-.42, .10)
			e = o + (n * (1 - t * .75) + d * lean) * long * .75
			if bare and bare[0] < t < bare[1]: continue
			self.stroke([o, (o + e) / 2 + d * long * .06, e], wide * .20, mix(B, rgb('#ffffff'), .28) if i % 3 == 0 else B * .72, .9, 0, (.05, .7), side,
				high=.002)

	# ------------------------------------------------------------ the mouth, the nose
	@in_front
	def lips(self, colour, tone, dark, wet=.5, much=.85, line='#2a1014'):
		face, m = self.face, self.face.m
		L, S, D = rgb(colour), rgb(tone), rgb(dark)
		mw = m['mouth_wide']
		at = self.part([(-mw - .05, m['mouth_high'] - .10), (mw + .05, m['mouth_high'] + .12 + max(m['mouth_curl'], 0))], 0, 1)
		x, y, row = np.abs(self.x[at]), self.y[at], self.line[at]
		top, a, b, low = face.lips(x)
		on = span(x, mw * 1.02, mw * .86)
		upper = span(row, ROW['lip top'] - .15, ROW['lip top'] + .25) * span(row, ROW['mouth top'] + .05, ROW['mouth top'] - .1) * on
		lower = span(row, ROW['lip under'] - .9, ROW['lip under'] - .7) * span(row, ROW['lip foot'] + .20, ROW['lip foot'] - .30) * on
		self.lay(mix(L, D, .36), upper * much, at)
		self.lay(L, lower * much, at)
		q = np.clip((b - y) / np.maximum(b - low, .004), 0, 1)
		self.lay(mix(L, rgb('#ffffff'), .50), lower * np.exp(-((q - .34) / .16) ** 2) * np.exp(-((x - .020) / (mw * .34)) ** 2) * wet, at)
		self.lay(mix(L, D, .55), lower * span(q, .72, 1.0) * .55, at)
		creases = np.abs(np.sin(x / mw * 21 + y * 30)) ** 6
		self.lay(mix(L, D, .7), (lower + upper) * creases * .20, at)
		# (a little light on the edge over the upper lip; the line between them; its corners)
		self.lay(mix(S, rgb('#fff2e0'), .55), np.exp(-((y - top - .006) / .0060) ** 2) * on * .20, at)
		self.lay(line, span(self.deep[at], .004, .020) * (np.abs(y - m['mouth_high']) < .14 + m['mouth_curl']), at)
		self.lay(line, np.exp(-((y - (a + b) / 2) / .0042) ** 2) * span(x, mw * 1.10, mw * .98) * (m['mouth_open'] < .01) * .9, at)
		end = m['mouth_high'] + m['mouth_curl']
		self.dab(mw + .006, end - .002, .012, .010, mix(S, D, .8), .75)
		self.dab(0, m['mouth_high'] - m['lip_low'] * 1.75 - m['mouth_open'] * .5 - .016, .046, .010, mix(S, D, .6), .55)
	def nostrils(self, dark, tone, much=1.0):
		face, m = self.face, self.face.m
		foot = face.nose_foot
		x, y, z = np.abs(self.x), self.y, self.z
		nw = m['nose_wide']
		under = span(self.out[..., 1], -.15, -.55) * np.exp(-((y - foot) / .026) ** 4) * span(x, nw * 1.7 + .012, nw * 1.2) * span(z, .28, .32)
		self.lay(mix(rgb(tone), rgb(dark), .75), under * .55 * much)
		self.stroke([(nw * .22, foot - .001 - m['nose_droop'] * .5), (nw * .55, foot + .006), (nw * .98, foot - .002)], .012, rgb(dark) * .30, .95 * much,
			.006, (.35, .35))
		self.stroke([(nw + m['wing'] * .55, foot + .046), (nw + m['wing'] * 1.02, foot + .026), (nw + m['wing'] * .90, foot + .002)], .007, rgb(dark),
			.50 * much, .010, (.45, .30))
		self.lit(nw + m['wing'] * .1, foot + .024, .013, .013, mix(rgb(tone), rgb('#ffffff'), .45), .35 * much)
	def bridge(self, tone, light, much=.5, shift=0.0):
		"""The light down the nose, and on its tip"""
		m = self.face.m
		tip, H = .335 - m['nose_long'], mix(rgb(tone), rgb(light), .70)
		self.stroke([(0, m['brow_high'] - .03), (0, (tip + .5) / 2), (0, tip + .03)], .016, H, .50 * much, .022, (.4, .3))
		self.dab(-.006, tip + .012, .017, .014, mix(H, rgb('#ffffff'), .35), .85 * much, side=1)

	# ------------------------------------------------------------ what a life leaves
	def furrow(self, points, dark, light, wide=.008, much=.6, side=0, deep=.0018, taper=(.45, .45)):
		"""A line worn in: dark, with a lit edge under it"""
		self.stroke(points, wide * 1.9, dark, much * .42, wide * 2.2, taper, side)
		self.stroke(points, wide * .8, dark, much * .85, wide * .7, taper, side, high=-deep)
		self.stroke([(p[0], p[1] - wide * 1.05) for p in points], wide * .8, light, much * .30, wide * 1.6, taper, side, high=deep * .5)
	def age(self, much, dark, light, brow=True, crow=True, cheek=True, frown=.6):
		m = self.face.m
		ex, ew, eh = m['eye_apart'], m['eye_wide'], m['eye_high']
		b, foot, nw, mw, mh = m['brow_high'], self.face.nose_foot, m['nose_wide'], m['mouth_wide'], m['mouth_high']
		if brow:
			# (no two of them as long, nor level: they run over the ridge of each brow and break in the middle)
			for i, (y, a, e, side) in enumerate(((b + .070, .020, .165, 1), (b + .066, .012, .150, -1), (b + .108, -.03, .190, 1),
				(b + .112, .040, .175, -1), (b + .150, .030, .130, 1), (b + .146, -.02, .110, -1))):
				self.furrow([(a, y - .010), (mix(a, e, .35), y + .004), (mix(a, e, .7), y + .006), (e, y - .010)], dark, light, .0075,
					much * (.46 - .05 * i), side, taper=(.45, .55))
		if frown:
			self.furrow([(.030, b - .046), (.026, b - .015), (.034, b + .022)], dark, light, .0085, frown * (.30 + .45 * much), 1)
			self.furrow([(.026, b - .044), (.024, b - .010), (.028, b + .010)], dark, light, .0085, frown * (.22 + .35 * much), -1)
		if crow:
			for i in (-1, 0, 1):
				self.furrow([(ex + ew + .018, eh - .006 + i * .010), (ex + ew + .044, eh + i * .020), (ex + ew + .074, eh + .004 + i * .038)], dark, light,
					.0062, much * .62, taper=(.15, .6))
			self.furrow([(ex - ew * .7, eh - m['eye_low'] - .034), (ex, eh - m['eye_low'] - .052), (ex + ew * .8, eh - m['eye_low'] - .038)], dark, light,
				.0085, much * .58)
		if cheek:
			self.furrow([(nw + .022, foot + .034), (nw + .052, (foot + mh) / 2), (mw + .034, mh - .010), (mw + .034, mh - .045)], dark, light, .012,
				much * .72, taper=(.15, .55))
			self.furrow([(mw + .078, mh + .080), (mw + .088, mh + .010), (mw + .072, mh - .060)], dark, light, .009, much * .38)
			self.furrow([(mw * .92, mh - .036), (mw * .98, mh - .070), (mw * .80, mh - .110)], dark, light, .009, much * .42)
	def scar(self, points, tone, red, side, wide=.013):
		self.stroke(points, wide * 1.9, mix(rgb(tone), rgb(red), .60), .60, wide, (.2, .3), side)
		self.stroke(points, wide, mix(rgb(red), rgb('#ffe0d0'), .45), .90, .003, (.25, .35), side, high=-.004)
		self.stroke([(x + wide * .6, y) for x, y in points], wide * .45, mix(rgb(tone), rgb('#ffffff'), .5), .70, .003, (.25, .35), side)
	def stubble(self, colour, much, upper=True):
		m = self.face.m
		x, y = np.abs(self.x), self.y
		mh, mw = m['mouth_high'], m['mouth_wide']
		zone = np.maximum(span(x, .15, .23) * span(y, .44, .36), span(y, mh + .02, mh - .06)) * span(y, -.13, -.05) * span(self.z, -.10, .0)
		if upper: zone = np.maximum(zone, bump(x, y, mw * .5, mh + .058, mw * .72, .020))
		zone = zone * (1 - bump(x, y, 0, mh, mw * 1.12, .034))
		self.lay(colour, zone * much * (.45 + .55 * span(noise(self.x, self.y + self.z * .5, .011, 3, 2), .35, .7)))
	def freckles(self, colour, much, zone=(.13, .40, .13, .06), size=.017, least=.76):
		self.lay(colour, span(noise(self.x, self.y, size, 9, 1), least, least + .06) * bump(np.abs(self.x), self.y, *zone) * much)
	def hair(self, line, colour, light=None, soft=.05, many=70, ragged=.030):
		"""The roots of the hair on the skull, ragged along `line` ((turn, height), …), so that what is laid over them has no hard edge"""
		t = np.array(line, 'f8')
		y = np.interp(self.turn, t[:, 0], t[:, 1])
		n = noise(self.turn * many, self.y * 3, 1.0, 3, 2) - .5
		on = span(self.y - y + n * ragged * 2, -soft * .5, soft * .5)
		B = rgb(colour)
		L = rgb(light) if light else np.minimum(B * 1.6 + .05, 1)
		self.lay(B * .62, on)
		self.lay(L, on * span(noise(self.turn * many * 1.4, self.y * 2, 1.0, 8, 2), .55, .85) * .45)
		return on
	def glow(self, colour, much):
		"""What burns in it"""
		self.lay(colour, much)
		self.c.glow = np.maximum(self.c.glow, np.asarray(much, 'f4'))


def eyeball(c, iris, white='#dcd6d2', size=.56, pupil=.40, glow=False, kind='round', rim=.55, gaze=(0, .02), veins=.3, lit=1.0, shade=.8, dark='#0c080c', shine=.0):
	"""
	An eye, its card laid over the front of the ball: 0 is the middle of the look, 1 as far out as the lids go. `kind`: round, slit, bar, dead or black.
	`shine`: how much light its iris throws back in the dark
	"""
	x, y = (c.u - .5) * 2.6 - gaze[0], (.5 - c.v) * 2.0 - gaze[1]
	c.mask = 1.0
	c.one = 1.3 / (c.wide / 2)
	c.x, c.y = x, y
	r = np.hypot(x, y)
	W, I = rgb(white), rgb(iris)
	c.colour[...] = W
	c.lay(W * np.array((.72, .62, .72), 'f4'), span(np.abs(x), .45, 1.15) * .8)
	c.lay('#b04848', span(np.abs(noise(x, y * 2.2, .30, 5, 3) - .5), .035, .0) * span(np.abs(x), .55, 1.1) * veins)
	f = c.fine * 1.4
	turn = np.arctan2(y, x)
	if kind == 'black':
		c.colour[...] = rgb(dark)
		c.lay(I, (bump(x, y, -.05, -.42, .85, .34) * .60))
		c.lay(np.minimum(I * 1.5 + .1, 1), bump(x, y, .30, -.36, .30, .16) * .55)
		cells = np.sin(x * 34) * np.sin((y + x * .5) * 34)
		c.lay('#ffffff', span(cells, .55, 1) * bump(x, y, 0, -.2, .7, .5) * .10)
	else:
		on = ease(.5 - (r - size) / f)
		spokes = noise(turn * 9, r * 2.0, 1.0, 7, 2)
		c.lay(I * .62, on)
		c.lay(np.minimum(I * 1.55 + .06, 1), on * span(spokes, .35, .8) * span(r, size, size * .45) * .75)
		c.lay(np.minimum(I * 1.7 + .10, 1), on * bump(x, y, .02, -size * .55, size * .75, size * .38) * .75 * lit)
		c.lay(I * .22, np.exp(-((r - size * .97) / (size * .10)) ** 2) * rim * 1.2 * (r < size * 1.12))
		if kind == 'dead': c.lay('#e4ecec', on * .72)
		hole = {'round': r - size * pupil, 'dead': r - size * pupil * .8, 'slit': (np.hypot(x / .20, y / .86) - size) * .20,
			'bar': (np.hypot(x / .74, y / .24) - size) * .24}[kind]
		c.lay(dark if kind != 'dead' else '#9aa8ac', ease(.5 - hole / f) * (.5 if kind == 'dead' else 1))
	if glow:
		c.lay(I, span(r, 1.3, .1) * .9)
		c.lay(np.minimum(I * 1.3 + .35, 1), np.exp(-(r / (size * .95)) ** 2) * .9)
		c.lay('#ffffff', np.exp(-(r / (size * .42)) ** 2) * .75)
		if kind in ('slit', 'bar'): c.lay(I * .25, ease(.5 - hole / f))
		c.glow = np.maximum(c.glow, span(r, 1.3, .7) * .95)
	if shine: c.glow = np.maximum(c.glow, span(np.abs(r - size * .62), size * .40, size * .15) * shine)
	# (the shadow of the lid over it, and the window in it)
	c.lay((.30, .24, .36), span(y, .10, .62) * shade * (0 if glow else 1), 'times')
	if kind != 'dead' or True:
		c.lay('#ffffff', ease(.5 - (np.hypot((x + size * .36) / 1.0, (y - size * .34) / 1.15) - size * .21) / f) * (.55 if kind == 'dead' else .96))
		c.lay('#ffffff', ease(.5 - (np.hypot(x - size * .40, y + size * .38) - size * .10) / f) * .55)
	c.crisp[...] = 1.0


def teeth(c, colour='#efe4d0', many=9, gum='#7a2f34', sharp=0.0, dark='#1a0a0c', gone=()):
	"""A row of teeth, their gums at the top of the card"""
	q = c.u * many
	i, f = np.floor(q), np.mod(q, 1) - .5
	T = rgb(colour)
	tone = .88 + .14 * np.sin(i * 12.9)
	c.colour[...] = rgb(dark)
	wide = .47 * np.clip(1 - sharp * np.clip((c.v - .30) / .70, 0, 1), 0, 1) - .10 * span(c.v, .86, 1.0) * (1 - sharp)
	on = span(np.abs(f) - wide, .05, -.03)
	for g in gone: on = on * (i != g)
	c.colour = mix(c.colour, T * tone[..., None], on[..., None]).astype('f4')
	c.lay(T * .55, on * span(np.abs(f), .28, .48) * .7)
	c.lay('#ffffff', on * bump(f, c.v, -.08, .55, .14, .22) * .55)
	c.lay(gum, span(c.v + .10 * np.abs(f) * 2, .36, .24))
	c.lay((.45, .36, .46), span(np.abs(c.u - .5), .22, .5) * .85, 'times')
	c.crisp[...] = 1.0
