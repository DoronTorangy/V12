"""
A head sculpted as clay is: rounds and ropes laid on one another till they run together (`clay`), some of it taken away again. A net is then
drawn over it whose lines follow the lids, the nose and the lips, so that the few triangles there are lie where a face needs them.

Everything here is in heads: x to its left, y up from the chin, z to the front from the middle of the skull. The clay is the same on both
sides; what makes a face one-sided (a nose once broken, a brow that hangs) is a `push` at the end.
"""
import math
import numpy as np
from mathutils import Vector
from brush import mix, span
from meld import blob, rope

# What a plain face measures. A hero says how it differs (`Face(..., nose_long=.05)`)
MAN = dict(
	skull_wide=.300, skull_back=.385, crown=1.0, forehead=.250, forehead_out=.0, temple=.2, face_wide=.258, face_deep=.0,
	brow_out=.036, brow_high=.588, brow_reach=.0, brow_drop=.0,
	eye_apart=.142, eye_high=.500, eye_wide=.068, eye_deep=.0, eye_tilt=.0, eye_top=.039, eye_low=.021, eye_peak=-.15, socket=1.0, lid=.022, fold=1.0,
	nose_long=.0, nose_out=.0, nose_wide=.044, nose_bridge=.026, nose_hump=.0, nose_tip=.040, nose_droop=.0, nose_root=.0, wing=.026,
	cheek_wide=.0, cheek_high=.0, cheek_out=.0, hollow=.35, fold_deep=.4,
	mouth_high=.212, mouth_wide=.100, lip_top=.0165, lip_low=.0215, mouth_out=.0, mouth_curl=.0, mouth_open=.0, bow=1.0, corners=.70,
	jaw_wide=.190, jaw_high=.205, jaw_thick=.058, chin_wide=.050, chin_out=.0, chin_long=.0, chin_round=.070, cleft=.0, neck=.150)
WOMAN = {**MAN, **dict(
	skull_wide=.296, forehead=.240, temple=.1, face_wide=.240, brow_out=.024, brow_high=.602,
	eye_wide=.072, eye_top=.047, eye_low=.024, socket=.8, lid=.020,
	nose_wide=.036, nose_bridge=.021, nose_tip=.032, nose_out=-.010, wing=.020,
	hollow=.2, fold_deep=.10, mouth_wide=.086, lip_top=.0195, lip_low=.0260,
	jaw_wide=.160, jaw_high=.215, jaw_thick=.050, chin_wide=.026, chin_round=.058, neck=.120)}

# The lines the net is drawn on, from the crown down: how high each is where nothing is in its way, and how many rows run on to the next
LINES = (('crown', 1.0, 4), ('hair', .78, 2), ('forehead', .67, 2), ('brow', .605, 2), ('crease', .560, 2), ('lid', .528, 1), ('eye top', .515, 2),
	('eye foot', .497, 1), ('under', .484, 2),
	('bag', .448, 2), ('cheek', .392, 2), ('wing', .345, 2), ('nose foot', .306, 1), ('lip root', .288, 2), ('lip top', .250, 2), ('lip edge', .228, 1),
		('mouth top', .222, 2), ('mouth foot', .206, 1), ('lip under', .200, 2),
	('lip foot', .168, 2), ('chin crease', .132, 2), ('chin', .070, 3), ('jaw', .000, 2), ('throat', -.060, 1), ('neck', -.160, 1), ('foot', -.420, 0))
NAMES = [name for name, _, _ in LINES]
ROW = {name: i for i, name in enumerate(NAMES)}
# How far round the net's lines run beside the face (turns of a half: 0 the front, 1 the back)
SIDES = (.36, .42, .48, .55, .63, .72, .81, .90, 1.0)
PLAIN_WIDE, PLAIN_DEEP = .335, .400


def both(field):
	"""The same on both sides"""
	return lambda p: field(np.concatenate([np.abs(p[..., :1]), p[..., 1:]], -1))


def grid(values, a, b):
	"""A table read between its places (`a` across, `b` down, in steps of it)"""
	h, w = values.shape[:2]
	a, b = np.clip(a, 0, w - 1), np.clip(b, 0, h - 1)
	i, j = np.minimum(a.astype(int), w - 2), np.minimum(b.astype(int), h - 2)
	f, g = a - i, b - j
	if values.ndim == 3: f, g = f[..., None], g[..., None]
	return (values[j, i] * (1 - f) + values[j, i + 1] * f) * (1 - g) + (values[j + 1, i] * (1 - f) + values[j + 1, i + 1] * f) * g


class Face:
	"""`at` where the chin is, `h` how high the head. `more`: clay of its own, (field, how softly it runs in, +1 laid on or -1 taken away).
	`push`: (x, y, how wide, (dx, dy, dz)), the last touch of the thumb, on one side alone if it is said there"""
	def __init__(self, at, h, woman=False, more=(), push=(), lids=(1.0, 1.0), **said):
		self.at, self.h, self.woman, self.lids = Vector(at), h, woman, lids
		plain = WOMAN if woman else MAN
		unknown = set(said) - set(plain)
		assert not unknown, 'a face has no %s' % ', '.join(unknown)
		self.m = m = {**plain, **said}
		self.pushes = list(push)
		self.ball = m['eye_wide'] * 1.06
		self.eye = np.array((m['eye_apart'], m['eye_high'], .322 + m['eye_deep'] - self.ball))
		self.clay = self.sculpted() + [(both(f), k, way) for f, k, way in more]
		self.hull = [c for c in self.clay if c[3:] == ('hull',)]
		self.clay = [c[:3] for c in self.clay]
		self.lie()

	# ------------------------------------------------------------ the clay
	def sculpted(self):
		m = self.m
		skull = [
			(blob((0, m['crown'] - .325, -.040), (m['skull_wide'], .325, m['skull_back'])), .05),
			(blob((0, .715, .085 + m['forehead_out']), (m['forehead'], .215, .262)), .08),
			(blob((0, .365, .050 + m['face_deep']), (m['face_wide'], .345, .270)), .09),
			(blob((0, .455, .115 + m['face_deep']), (m['face_wide'] + .020, .230, .215)), .08)]
		gx, gy, t = m['jaw_wide'], m['jaw_high'], m['jaw_thick']
		cy, cz = .060 - m['chin_long'], .268 + m['chin_out']
		skull += [
			(blob((0, .190, .085), (gx * 1.02, .160, .225)), .08),
			(rope([(gx * 1.10, gy + .18, -.070), (gx, gy, -.010), (gx * .72, .115 + (cy - .060), .140), (m['chin_wide'], cy, cz - .010), (0, cy, cz)],
				[t * .8, t, t * .95, t * .95, t * .95]), .10),
			(rope([(0, .16, -.080), (0, -.10, -.115), (0, -.44, -.175)], [m['neck'], m['neck'], m['neck'] * 1.05]), .06)]
		mh, mo = m['mouth_high'], m['mouth_out']
		flesh = [
			(blob((0, mh + .030, .175 + mo), (.165, .150, .170)), .09),
			(blob((0, cy + .004, cz + .012), (m['chin_wide'] * .55 + m['chin_round'] * .8, m['chin_round'] * .92, m['chin_round'] * .98)), .05),
			(blob((m['chin_wide'] * .55, cy + .006, cz + .010), (m['chin_round'] * 1.05, m['chin_round'] * .95, m['chin_round'])), .06)]
		cx, cy2, co = m['cheek_wide'], m['cheek_high'], m['cheek_out']
		flesh.append((rope([(.110, .395 + cy2, .255 + co * .5), (.185 + cx * .6, .420 + cy2, .205 + co), (.234 + cx * .9, .450 + cy2, .110 + co),
			(.222 + cx * .5, .485 + cy2, -.06)], [.040, .047, .034, .010]), .11))
		b, bo = m['brow_high'], m['brow_out']
		reach = m['brow_reach']
		flesh.append((rope([(0, b - .024, .300), (.075, b - .010, .304 + reach), (.150, b + .008 - m['brow_drop'] * .4, .272 + reach),
			(.225, b - .025 - m['brow_drop'], .185)], [bo * .8, bo, bo, bo * .75]), .06))
		out = [(both(f), k, 1, 'hull') for f, k in skull + flesh]

		# (taken away: the sockets, the temples, under the cheekbones)
		ex, ey, _ = self.eye
		out.append((both(blob((ex, ey + .006, .372 + m['eye_deep']), (.090, .056, .072 * m['socket']))), .060, -1))
		out.append((both(blob((.352, .660, .150), (.048 + .034 * m['temple'], .140, .140))), .11, -1))
		out.append((both(blob((.300, .285, .185), (.042 + .050 * m['hollow'], .130, .130))), .13, -1))

		# (the lids lie on the eye as a cloth on a ball)
		out.append((both(blob(self.eye, self.ball + .017)), .018, 1))

		# (the nose: its bridge, its tip, its wings, and what holds it to the lip)
		tip, far = .335 - m['nose_long'], .412 + m['nose_out']
		hump, wide = m['nose_hump'], m['nose_bridge']
		root = .312 + m['nose_root']
		out.append((both(rope([(0, .560, root - .010), (0, .500, root + .012 + hump * .3), (0, mix(.500, tip, .5), mix(root, far, .52) + hump),
			(0, tip + .012, far - .018)], [wide, wide * .95, wide * 1.12, m['nose_tip'] * .92])), .045, 1))
		out.append((both(rope([(.018, .505, root - .022), (m['nose_wide'] * .80, tip + .035, .338)], [wide, wide * 1.4])), .045, 1))
		out.append((both(blob((0, tip - m['nose_droop'], far), (m['nose_tip'] * 1.05, m['nose_tip'] * .95, m['nose_tip'] * .95))), .030, 1))
		foot = tip - .018
		out.append((both(blob((m['nose_wide'], foot + .006, .368 + m['nose_out'] * .4), (m['wing'], m['wing'] * 1.05, m['wing'] * 1.5))), .032, 1))
		out.append((both(rope([(0, foot - .012 - m['nose_droop'], far - .012), (0, foot - .024, .345)], [.013, .015])), .016, 1))
		self.nose_foot = foot - .016

		# (the lips, the groove over them, the one under them, the folds beside the mouth)
		w, z = m['mouth_wide'], .345 + mo
		top, low, curl = m['lip_top'], m['lip_low'], m['mouth_curl']
		gap = m['mouth_open']
		out.append((both(rope([(0, mh + top * .72 + gap * .5, z + .010), (w * .30, mh + top * .95 + gap * .5, z + .008),
			(w * .68, mh + top * .55 + curl * .4 + gap * .3, z - .012), (w, mh + curl, z - .044)], [top * .95, top, top * .82, .005])), .010, 1))
		out.append((both(rope([(0, mh - low * .92 - gap * .5, z + .006), (w * .40, mh - low * .84 - gap * .5, z),
			(w * .80, mh - low * .30 + curl * .6 - gap * .2, z - .026), (w * .98, mh + curl, z - .044)], [low, low * .95, low * .60, .004])), .010, 1))
		out.append((both(rope([(0, self.nose_foot - .004, z + .034), (0, mh + top * 2.1 + gap * .5, z + .034)], [.005, .008])), .016, -1))
		out.append((both(blob((0, mh - low * 2.0 - .036 - gap * .5, z + .040), (.070, .016, .040))), .045, -1))
		deep = m['fold_deep']
		if deep > 0: out.append((both(rope([(m['nose_wide'] + .026, foot + .020, .365), (m['nose_wide'] + .054, mix(foot, mh, .55), .352),
			(w + .030, mh - .012, .318)], [.004 + .006 * deep, .005 + .009 * deep, .003 + .005 * deep])), .030, -1))
		if m['cleft']: out.append((both(rope([(0, cy + .03, cz + .078), (0, cy - .03, cz + .072)], [.012 * m['cleft']] * 2)), .020, -1))
		return out

	def solid(self, p, clay=None):
		"""How far outside the head each place is"""
		s = None
		for field, k, way in clay or self.clay:
			d = field(p)
			if s is None:
				s = d
				continue
			if way < 0: s, d = -s, d
			near = np.maximum(k - np.abs(s - d), 0) / k
			s = np.minimum(s, d) - near * near * k * .25
			if way < 0: s = -s
		return s

	def rays(self, a, y):
		"""
		From where, and which way, the skin at the turn `a` (0 the front, 1 the back) and height `y` is looked for: level on the face, up over the
		crown, down under the chin
		"""
		y = np.asarray(y, 'f8')
		up, down, on = np.clip((y - .64) / .36, 0, 1), np.clip((.16 - y) / .16, 0, 1), np.clip(-y / .12, 0, 1)
		lift = up * math.pi / 2 - down * (1 - on) * math.radians(50)
		high = np.where(y > .64, .64, np.where(y < 0, mix(.16, -.12, on) + np.minimum(y + .12, 0), np.maximum(y, .16)))
		t = np.asarray(a, 'f8') * math.pi
		way = np.stack([np.cos(lift) * np.sin(t), np.sin(lift) * np.ones_like(t), np.cos(lift) * np.cos(t)], -1)
		return np.stack([np.zeros_like(t * y), high * np.ones_like(t), -.13 * on * np.ones_like(t)], -1), way

	def reach(self, start, way, clay=None, guess=None):
		"""How far along each ray the skin is: the outermost there is"""
		inside = lambda r: self.solid(start + way * r[..., None], clay) < 0
		if guess is None:
			far, step = np.full(start.shape[:-1], .80), .80 / 40
			found = np.zeros(far.shape, bool)
			for i in range(40):
				found |= inside(far)
				far = np.where(found, far, far - step)
			low, high = far, far + step
		else: low, high = guess - .012, guess + .012
		for _ in range(11):
			mid = (low + high) / 2
			now = inside(mid)
			low, high = np.where(now, mid, low), np.where(now, high, mid)
		return (low + high) / 2

	# ------------------------------------------------------------ the net
	def opening(self, x, side):
		"""The rims of the lids at `x` (from the middle): the upper, the lower, how wide open. `side` 1 its left eye, -1 its right"""
		m = self.m
		t = (x - m['eye_apart']) / m['eye_wide']
		q = np.clip(t, -1, 1)
		peak = m['eye_peak']
		s = np.where(q < peak, (q - peak) / (1 + peak), (q - peak) / (1 - peak))
		arch = np.clip(1 - np.abs(s) ** 2.2, 0, 1) ** .86
		sag = np.clip(1 - np.abs(np.where(q < .15, (q - .15) / 1.15, (q - .15) / .85)) ** 2.0, 0, 1) ** .9
		line = m['eye_high'] + m['eye_tilt'] * t * .5
		open_ = np.where(side > 0, self.lids[0], self.lids[1])
		return line + m['eye_top'] * arch * open_, line - m['eye_low'] * sag * (.4 + .6 * open_), arch

	def lips(self, x):
		"""The mouth at `x`: the top of the upper lip, its foot, the top of the lower lip, its foot"""
		m = self.m
		t = np.clip(x / m['mouth_wide'], 0, 1)
		round_ = np.clip(1 - t ** 2.4, 0, 1) ** .8
		line = m['mouth_high'] + m['mouth_curl'] * t ** 1.6
		bow = (1 + .26 * m['bow'] * np.exp(-((t - .26) / .20) ** 2) - .10 * m['bow'] * np.exp(-(t / .10) ** 2))
		gap = m['mouth_open'] * .5 * round_
		return line + gap + m['lip_top'] * 1.55 * round_ * bow, line + gap, line - gap, line - gap - m['lip_low'] * 1.75 * round_

	def heights(self, x, side):
		"""How high each line of the net runs at `x`: lines first"""
		m = self.m
		x = np.asarray(x, 'f8')
		y = [np.full(x.shape, high) for _, high, _ in LINES]
		def follow(name, high, much): y[ROW[name]] = mix(y[ROW[name]], high, much)
		# (the eye)
		upper, lower, arch = self.opening(x, side)
		inner, outer = m['eye_apart'] - m['eye_wide'], m['eye_apart'] + m['eye_wide']
		on = span(x, inner - .060, inner - .004) * span(x, outer + .110, outer + .006)
		shift = m['eye_high'] - .500
		for name in NAMES[ROW['forehead']:ROW['cheek']]: y[ROW[name]] = y[ROW[name]] + shift * (.4 if name == 'forehead' else 1)
		near = span(x, .30, .20)
		follow('brow', m['brow_high'] + .012, near)
		follow('crease', upper + m['lid'] * (.45 + .55 * arch), on)
		follow('lid', upper, on)
		follow('eye top', upper, on)
		follow('eye foot', lower, on)
		follow('under', lower, on)
		follow('bag', lower - .036, on)
		# (the nose)
		by = span(x, .130, .070)
		foot = self.nose_foot
		follow('wing', foot + .048, near)
		follow('nose foot', foot + .010 - m['nose_droop'] * np.exp(-(x / .03) ** 2), near)
		follow('lip root', foot - .010 - m['nose_droop'] * np.exp(-(x / .03) ** 2), near)
		# (the mouth)
		top, a, b, low = self.lips(x)
		on = span(x, m['mouth_wide'] + .100, m['mouth_wide'])
		follow('lip top', top, on)
		follow('lip edge', a, on)
		follow('mouth top', a, on)
		follow('mouth foot', b, on)
		follow('lip under', b, on)
		follow('lip foot', low, on)
		follow('chin crease', low - .034, on)
		follow('chin', .068 - m['chin_long'] * .6, near)
		y = np.stack(y)
		# (no line over the one before it)
		for i in range(1, len(y)): y[i] = np.minimum(y[i], y[i - 1])
		return y

	def columns(self):
		"""How far out each line down the net runs: at the eyes, and at the mouth"""
		m = self.m
		inner, wide, mw, nw = m['eye_apart'] - m['eye_wide'], m['eye_wide'] * 2, m['mouth_wide'], m['nose_wide']
		eyes = [0, inner * .30, inner * .62] + [inner + wide * t for t in (0, .10, .24, .40, .56, .72, .87, 1)] + [inner + wide + .028, inner + wide + .062]
		mouth = [0, mw * .14, mw * .28] + [mw * t for t in (.42, .56, .70, .84, .94, 1)] + [mw + .030, mw + .062] + [mw + .102, mw + .148]
		nose = [0, nw * .30, nw * .58] + [nw * .84, nw * 1.12, nw * 1.36, nw * 1.36 + .016] + [nw + .050, nw + .078, nw + .106, nw + .138, nw + .170, nw + .200]
		return np.array(eyes), np.array(nose), np.array(mouth)

	def lie(self):
		"""The net laid on the clay, fine: all else is read from it"""
		# (steps between the lines, the same number in each, so that a line of the net is always a line of the table)
		self.fine = fine = 6
		eyes, nose, mouth = self.columns()
		self.many = many = len(eyes) - 1 + len(SIDES)
		rows = (len(LINES) - 1) * fine + 1
		cols = many * 4 + 1
		j = np.linspace(0, many, cols)
		v = np.linspace(0, len(LINES) - 1, rows)
		plain = np.interp(v, np.arange(len(LINES)), [high for _, high, _ in LINES])
		def across(table, y):
			"""The turn of each line down the net, at height `y`"""
			q = np.stack([np.interp(j, np.arange(len(t)), t) for t in table])
			k1, k2 = span(y, .44, .35), span(y, .33, .27)
			x = q[0] * (1 - k1) + q[1] * k1 * (1 - k2) + q[2] * k1 * k2
			z = PLAIN_DEEP * np.sqrt(np.clip(1 - (np.minimum(x, .32) / PLAIN_WIDE) ** 2, .01, 1))
			turn = np.arctan2(x, z) / math.pi
			beside = np.interp(j, np.concatenate([[len(eyes) - 1], np.arange(len(eyes), many + 1)]), np.concatenate([[0], SIDES]))
			edge = np.interp(len(eyes) - 1, j, turn)
			out = edge + (beside - 0) / 1.0 * 0
			front = j <= len(eyes) - 1
			turns = np.concatenate([[edge], [edge + (1 - edge) * (s - SIDES[0] * .72) / (1 - SIDES[0] * .72) for s in SIDES]])
			return np.where(front, turn, np.interp(j, np.arange(len(eyes) - 1, many + 1), turns)), np.where(front, x, .32)
		self.tables = {}
		for side in (1, -1):
			turn, x = (np.stack(q) for q in zip(*[across((eyes, nose, mouth), y) for y in plain]))
			lines = self.heights(x, side)
			at = np.minimum(v.astype(int), len(LINES) - 2)
			part = v - at
			c = np.arange(cols)[None]
			y = np.take_along_axis(lines, at[None, :, None].repeat(cols, 2), 0)[0] * (1 - part[:, None]) + np.take_along_axis(lines,
				at[None, :, None].repeat(cols, 2) + 1, 0)[0] * part[:, None]
			start, way = self.rays(turn, y)
			r = self.reach(start, way)
			skin = start + way * r[..., None]
			e = 1.5e-3
			out = np.stack([self.solid(skin + np.eye(3)[i] * e) - self.solid(skin - np.eye(3)[i] * e) for i in range(3)], -1)
			for _ in range(3): out[1:-1, 1:-1] = out[1:-1, 1:-1] * .4 + (out[:-2, 1:-1] + out[2:, 1:-1] + out[1:-1, :-2] + out[1:-1, 2:]) * .15
			out /= np.maximum(np.linalg.norm(out, axis=-1, keepdims=True), 1e-9)
			# (how open to the sky each place is, and how sharply it stands out: what the paint shades by)
			sky = sum(np.clip(self.solid(skin + out * d) / d, 0, 1) * w for d, w in ((.018, .30), (.045, .35), (.100, .35)))
			edge = np.clip(1 + self.solid(skin - out * .022) / .022, 0, 1)
			# (between the lids it goes in behind the eye, between the lips behind the teeth)
			upper, lower, _ = self.opening(x, side)
			gape = np.clip((upper - lower) / .014, 0, 1) * (x < .30)
			m = self.m
			parted = np.clip((m['mouth_wide'] - x) / (m['mouth_wide'] * .22), 0, 1) ** .7
			deep = np.interp(v[:, None], [ROW['lid'], ROW['eye top'], ROW['eye top'] + .5, ROW['eye foot'], ROW['under']], [0, .017, .045, .017, 0]) * gape
			deep = deep + np.interp(v[:, None], [ROW['lip edge'], ROW['mouth top'], ROW['mouth top'] + .5, ROW['mouth foot'], ROW['lip under']],
				[0, .030, .085, .030, 0]) * parted
			skin = skin - way * deep[..., None]
			jaw = self.jawed(skin, v[:, None])
			shut = np.interp(v[:, None], [ROW['brow'], ROW['crease'], ROW['lid'], ROW['eye top'], ROW['eye top'] + .5, ROW['eye foot']],
				[0, .55, 1, 1, .3, 0]) * np.clip((upper - lower) / (m['eye_top'] + m['eye_low']), 0, 1) * (x < .30)
			self.tables[side] = dict(skin=skin * (side, 1, 1), out=out * (side, 1, 1), deep=deep, sky=sky, edge=edge, jaw=jaw, shut=shut,
				plain=np.stack([x * side, y], -1))
		self.steps = j, v
		# (what is worn on it is fitted to its hull: `shape`)
		a, y = np.meshgrid(np.linspace(0, 1, 49), np.linspace(-.42, 1, 72))
		start, way = self.level(a, y)
		self.around = self.reach(start, way, [c[:3] for c in self.hull])

	def level(self, a, y):
		"""Straight out at the turn `a` from the middle of its height `y` (1 is the crown, however high that is)"""
		high = np.where(y > .64, .64 + (y - .64) * (self.m['crown'] - .642) / .36, y)
		t = np.asarray(a, 'f8') * math.pi
		return np.stack([np.zeros_like(high), high, -.11 * span(y, .10, -.08)], -1), np.stack([np.sin(t), np.zeros_like(t), np.cos(t)], -1)

	def jawed(self, p, v):
		"""How much each place goes with the jaw as the mouth opens"""
		m = self.m
		split = (ROW['mouth top'] + ROW['mouth foot']) / 2
		under = np.where(v > split, 1.0, 0.0)
		mouth = m['mouth_high']
		# (beside the mouth both lips run together, half and half; up the cheek and toward the ear it fades; the throat follows a little.
		# `corners`: from how far out they do, in shares of the mouth: a small number opens it to an almond, a large one to a box)
		beside = span(np.abs(p[..., 0]), m['mouth_wide'] * m['corners'], m['mouth_wide'] * 1.10)
		plain = span(p[..., 1], mouth + .10, mouth - .09)
		much = mix(under, plain, beside)
		return much * span(p[..., 2], -.06, .16) * span(p[..., 1], -.14, -.02)

	# ------------------------------------------------------------ read from it
	def pushed(self, p):
		"""The thumb's last touches (`push`)"""
		q = np.array(p, 'f8')
		for x, y, wide, by in self.pushes:
			k = np.exp(-((p[..., 0] - x) ** 2 + (p[..., 1] - y) ** 2 + (p[..., 2] - .3) ** 2 * .25) / wide ** 2)
			q = q + k[..., None] * np.asarray(by, 'f8')
		return q
	def read(self, what, s, v):
		"""A table of the net at `s` (from -1, its right side's back, by 0, the front, to 1) and `v` (0 to 1, down the lines), both even in the net's lines"""
		a = np.abs(s) * (len(self.steps[0]) - 1)
		b = np.asarray(v) * (len(self.steps[1]) - 1)
		left, right = self.tables[1][what], self.tables[-1][what]
		on = np.asarray(s) >= 0
		if left.ndim == 3: on = on[..., None]
		return np.where(on, grid(left, a, b), grid(right, a, b))
	def placed(self, p):
		"""From heads to metres"""
		return np.stack([self.at.x + p[..., 0] * self.h, self.at.y - p[..., 2] * self.h, self.at.z + p[..., 1] * self.h], -1)
	def heads(self, p):
		"""From metres to heads"""
		return np.stack([p[..., 0] - self.at.x, p[..., 2] - self.at.z, self.at.y - p[..., 1]], -1) / self.h
	@staticmethod
	def turned(n): return np.stack([n[..., 0], -n[..., 2], n[..., 1]], -1)

	# ------------------------------------------------------------ as `face.Head` is asked
	def field(self, p): return self.solid(self.heads(p), [c[:3] for c in self.hull]) * self.h
	def shape(self, a, y):
		"""x, forward, up of its hull at the turn `a` (0 the front, 1 the back): what hats and hair are fitted to"""
		a, y = np.broadcast_arrays(np.asarray(a, 'f8'), np.asarray(y, 'f8'))
		r = grid(self.around, np.clip(a, 0, 1) * 48, (np.clip(y, -.42, 1) + .42) / 1.42 * 71)
		start, way = self.level(a, y)
		p = start + way * r[..., None]
		return p[..., 0], p[..., 2], p[..., 1]
	def on(self, c):
		c.front(tuple(self.at), self.h, both=True)
		return c
	def __call__(self, x, y):
		"""The place on its front at x (to its left), y (over the chin)"""
		start, way = self.rays(np.array([math.atan2(abs(x), .33) / math.pi]), np.array([y]))
		for _ in range(6):
			p = start + way * self.reach(start, way)[..., None]
			turn = math.atan2(abs(x), max(float(p[0, 2]), .05)) / math.pi
			start, way = self.rays(np.array([turn]), np.array([y]))
		p = start + way * self.reach(start, way)[..., None]
		return self.at + Vector((x, -float(p[0, 2]), float(p[0, 1]))) * self.h
