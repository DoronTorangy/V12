"""
The paper an icon is painted on: what stands in it comes out of Blender (`stage.py`), and light, smoke, fire and blood are laid behind and before it here,
by code; then a brush goes over all of it (`finished`).

Places are parts of the picture, from its upper left corner (0, 0) to its lower right (1, 1); or the name of a spot of what was last shown ('tip',
'hand', 'face'), or that and how far off it: `('tip', .1, -.05)`. Colours are written as they are seen (`'#8ff0ff'`).
"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))

import numpy as np

from brush import blur, bump, mix, noise, rgb, span

# painted twice as big as it is kept
FINE = 512
GREY = np.array((.30, .59, .11), 'f4')
TEXTURES = os.path.join(HERE, '..', '..', 'public', 'textures', 'folk')


def light_of(picture): return picture @ GREY


def turned(x, y, degrees):
	a = math.radians(degrees)
	return x * math.cos(a) + y * math.sin(a), y * math.cos(a) - x * math.sin(a)


def seen(linear):
	"""Light as a camera has it → colours as they are seen: what is too bright runs out softly and loses its colour a little"""
	light = np.maximum(linear, 0) * 1.05
	most = light.max(-1, keepdims=True)
	light = light + np.maximum(most - 1, 0) * .12
	curved = (light * (2.51 * light + .03)) / (light * (2.43 * light + .59) + .14)
	return np.clip(curved, 0, 1) ** (1 / 2.2)


class Canvas:
	def __init__(self, seed=1):
		line = (np.arange(FINE, dtype='f4') + .5) / FINE
		self.x, self.y = np.meshgrid(line, line)
		self.picture = np.zeros((FINE, FINE, 3), 'f4')
		self.spots = {}
		self.random = np.random.RandomState(seed)
		self.seed = seed
		# (which way the brush went where nothing says otherwise: no two pictures alike)
		self.brush = (seed * 47) % 180
		self.air = None

	# ------------------------------------------------------------ where
	def at(self, place):
		if isinstance(place, str): return self.spots[place]
		if isinstance(place[0], str):
			x, y = self.spots[place[0]]
			return x + place[1], y + place[2]
		return place

	def off(self, place, turn=0.0):
		x, y = self.at(place)
		return turned(self.x - x, self.y - y, turn) if turn else (self.x - x, self.y - y)

	def clouds(self, size, seed=0, octaves=4, stretch=(1, 1), turn=0.0, rough=.5):
		x, y = turned(self.x, self.y, turn)
		return noise(x / stretch[0] + 3, y / stretch[1] + 3, size, seed + self.seed, octaves, rough)

	# ------------------------------------------------------------ how
	def lay(self, colour, much):
		"""Paint that covers"""
		self.picture = mix(self.picture, rgb(colour), np.clip(much, 0, 1)[..., None])
		return self

	def light(self, colour, much):
		"""Light on top of what is there: over 1 it burns out to white"""
		much = np.maximum(much, 0)[..., None]
		shine = rgb(colour) * np.minimum(much, 1.6) + np.maximum(much - 1, 0) * .55
		self.picture = 1 - (1 - self.picture) * np.clip(1 - shine, 0, 1)
		return self

	def dark(self, much, colour='#000000'):
		self.picture = self.picture * (1 - np.clip(much, 0, 1)[..., None] * (1 - rgb(colour)))
		return self

	# ------------------------------------------------------------ what is behind
	def depth(self, deep, far, at=(.5, .42), wide=.55, seed=0, turn=None, much=1.0):
		"""The dark they stand before: `deep` at the edges, `far` where there is light behind, in broad strokes that lie across it"""
		x, y = self.at(at)
		turn = self.brush = self.brush if turn is None else turn
		self.air = far
		self.picture = np.broadcast_to(rgb(deep), (FINE, FINE, 3)).astype('f4').copy()
		strokes = self.clouds(.17, 5 + seed, 5, (2.6, 1), turn)
		near = bump(self.x + (strokes - .5) * .28, self.y + (strokes - .5) * .22, x, y, wide, wide)
		self.lay(far, (near * (.60 + .95 * strokes) + .16) * much)
		self.dark(span(self.clouds(.26, 9 + seed, 4, (2.2, 1), turn), .50, .82) * .42)
		self.lay(mix(rgb(far), np.ones(3, 'f4'), .30), span(self.clouds(.09, 12 + seed, 3, (4, 1), turn), .58, .80) * near * .45)
		return self

	def glow(self, at, size, colour, much=1.0, tall=None):
		x, y = self.at(at)
		return self.light(colour, bump(self.x, self.y, x, y, size, tall or size) * much)

	def core(self, at, size, colour, much=1.0):
		"""A light one looks into: white in the middle, its colour about it, a haze round that"""
		x, y = self.off(at)
		far = np.hypot(x, y) / size
		self.light(colour, np.exp(-(far / 2.6) ** 2) * .42 * much)
		self.light(colour, np.exp(-(far / 1.15) ** 2) * .95 * much)
		return self.light(mix(rgb(colour), np.ones(3, 'f4'), .72), span(far, .92, .30) * 1.15 * much)

	def rays(self, at, colour, many=9, long=.7, much=.6, seed=0, first=0.0, hole=.04, thin=1.0):
		"""Light that goes out from a place in blades, none like the other"""
		x, y = self.off(at)
		far, way = np.hypot(x, y), np.arctan2(y, x)
		r = np.random.RandomState(seed + 40)
		out = np.zeros_like(far)
		for i in range(many):
			a = first + (i + r.uniform(-.32, .32)) / many * math.tau
			off = np.abs((way - a + math.pi) % math.tau - math.pi)
			reach = long * r.uniform(.5, 1.0)
			out += np.exp(-(off * far / (.018 * thin * r.uniform(.6, 1.5) + far * .045 * thin)) ** 2) * (off < 1.4) * span(far, reach, hole) * r.uniform(.5, 1.0)
		return self.light(colour, out * much * span(far, hole * .4, hole * 1.3))

	def smoke(self, line, wide, colour, much=.8, seed=0, size=.13, ends=(.25, .35), dark=False, lit=None):
		"""Smoke along a line of places, `wide` there (one number, or one for each end). `lit`: the colour of its upper left edge"""
		points = [self.at(p) for p in line]
		first, last = wide if isinstance(wide, tuple) else (wide, wide)
		wind = self.clouds(size * 1.7, 20 + seed, 3) - .5, self.clouds(size * 1.7, 27 + seed, 3) - .5
		far, along = self.near(points, wind, first * .9)
		width = first + (last - first) * along
		lumps = self.clouds(size, 33 + seed, 5, rough=.58)
		body = np.clip(1.15 - far / width, 0, 1) * span(along, -.001, ends[0]) ** .7 * span(along, 1.001, 1 - ends[1]) ** .7
		body = span(body * .75 + (lumps - .5) * .85, .16, .62)
		if dark: self.dark(body * much, colour)
		else: self.lay(colour, body * much)
		if lit:
			gy, gx = np.gradient(blur(body, 5) + lumps * .16)
			self.light(lit, np.clip((gx * .5 + gy) * 34, 0, 1) * body * much)
		return self

	def near(self, points, wind=(0, 0), by=0.0):
		"""How far every place is from a line, and how far along it that is (0 to 1)"""
		from brush import curve
		line = np.array(curve(points, 10)) if len(points) > 2 else np.array(points, 'f8')
		x, y = self.x + wind[0] * by, self.y + wind[1] * by
		long = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(line, axis=0).T))])
		best, along = np.full(x.shape, 9.0, 'f4'), np.zeros(x.shape, 'f4')
		for i in range(len(line) - 1):
			a, b = line[i], line[i + 1]
			d = b - a
			t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1]) / max(d @ d, 1e-9), 0, 1)
			far = np.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t)
			closer = far < best
			best = np.where(closer, far, best)
			along = np.where(closer, (long[i] + (long[i + 1] - long[i]) * t) / long[-1], along)
		return best, along

	# ------------------------------------------------------------ what moves
	def swing(self, line, wide, colour, much=1.0, core=.8, seed=0, streaks=.6, fade=1.0):
		"""What a blade leaves in the air: thin where it began, broad and bright where it is now, torn along its length"""
		points = [self.at(p) for p in line]
		far, along = self.near(points)
		width = wide * (.06 + .94 * along ** .8)
		body = span(far / width, 1.0, .15) * span(along, 0, .35) ** fade
		x, y = self.x, self.y
		# (which side of its line a place is on, so that the tears run along it)
		first, last = np.array(points[0]), np.array(points[-1])
		side = np.sign((last - first)[0] * (y - first[1]) - (last - first)[1] * (x - first[0]))
		torn = noise(along * .30 + 2, side * far / width + 4, .13, 60 + seed + self.seed, 3)
		body = body * (1 - streaks * span(torn, .40, .60))
		self.light(colour, body * much)
		return self.light('#ffffff', span(far / width, .34, .02) * span(along, .35, 1.0) * core * much)

	def streaks(self, at, turn, colour, many=16, wide=.6, long=.5, much=.7, seed=0, thin=.004):
		"""Lines of speed that all go one way (`turn`, degrees, 0 to the right)"""
		x, y = self.off(at, turn)
		r = np.random.RandomState(seed + 70)
		out = np.zeros_like(x)
		for _ in range(many):
			along, off, reach = r.uniform(-.5, .5) * long, r.normal(0, .36) * wide, long * r.uniform(.15, .55)
			out = np.maximum(out, np.exp(-((y - off) / (thin * r.uniform(.6, 1.8))) ** 2) * span(np.abs(x - along), reach, reach * .1) * r.uniform(.35, 1))
		return self.light(colour, out * much)

	def sparks(self, at, colour, many=40, reach=.45, size=.006, turn=None, spread=70, much=1.0, seed=0, hang=0.0, tail=5.0, first=.04):
		"""Thrown off a place: all round, or about one way (`turn`). `hang`: how far they fall"""
		cx, cy = self.at(at)
		r = np.random.RandomState(seed + 90)
		out = np.zeros_like(self.x)
		for _ in range(many):
			a = math.radians(r.uniform(0, 360) if turn is None else turn + r.normal(0, spread / 2))
			far = first + reach * r.uniform(0, 1) ** 1.3
			x, y = cx + math.cos(a) * far, cy + math.sin(a) * far + hang * (far / reach) ** 2
			slope = math.atan2(math.sin(a) + 2 * hang * far / reach ** 2, math.cos(a))
			big = size * r.uniform(.4, 1.25) * (1.2 - .7 * far / (reach + first))
			px, py = turned(self.x - x, self.y - y, math.degrees(slope))
			long = big * (1 + tail * r.uniform(.2, 1))
			out = np.maximum(out, np.exp(-((np.where(px > 0, px / big, px / long)) ** 2) - (py / big) ** 2) * r.uniform(.6, 1.3))
		self.light(colour, blur(out, 5) * .8 * much)
		return self.light(mix(rgb(colour), np.ones(3, 'f4'), .45), out * 1.2 * much)

	def drops(self, at, colour, many=30, reach=.4, size=.014, turn=None, spread=80, seed=0, hang=.1, lit='#ffffff', much=1.0, tail=2.2):
		"""Blood, water, slag: drops that cover, each with its light on the upper left"""
		cx, cy = self.at(at)
		r = np.random.RandomState(seed + 110)
		body = np.zeros_like(self.x)
		for _ in range(many):
			a = math.radians(r.uniform(0, 360) if turn is None else turn + r.normal(0, spread / 2))
			far = .02 + reach * r.uniform(0, 1) ** 1.1
			x, y = cx + math.cos(a) * far, cy + math.sin(a) * far + hang * (far / reach) ** 2
			slope = math.atan2(math.sin(a) + 2 * hang * far / reach ** 2, math.cos(a))
			big = size * r.uniform(.25, 1.0) ** 1.4 * (1.25 - .6 * far / reach)
			px, py = turned(self.x - x, self.y - y, math.degrees(slope))
			long = big * (1 + tail * r.uniform(.2, 1))
			body = np.maximum(body, span(np.hypot(np.where(px > 0, px / big, px / long), py / big), 1.15, .75))
		return self.wet(body, colour, lit, much)

	def wet(self, body, colour, lit='#ffffff', much=1.0, high=3.0):
		"""What is wet and stands up a little, by where it is"""
		round_ = blur(body, high)
		gy, gx = np.gradient(round_)
		self.lay(mix(rgb(colour), np.zeros(3, 'f4'), .0), body * much)
		self.dark(np.clip(-(gx * .5 + gy) * 5, 0, .7) * body * much)
		return self.light(lit, np.clip((gx * .5 + gy) * 9 - .30, 0, 1) * body * much)

	def splash(self, at, size, colour, seed=0, arms=11, much=1.0, lit='#ffffff', flat=1.0, hole=0.0):
		"""A blot burst open: a body with arms, and what flew off it"""
		x, y = self.off(at)
		y = y / flat
		far, way = np.hypot(x, y) / size, np.arctan2(y, x)
		r = np.random.RandomState(seed + 130)
		edge = .42 + .10 * (noise(np.cos(way) + 2, np.sin(way) + 2, .5, seed + 9, 3) - .5)
		for i in range(arms):
			a, wide = (i + r.uniform(-.4, .4)) / arms * math.tau, r.uniform(.05, .13)
			off = np.abs((way - a + math.pi) % math.tau - math.pi)
			edge = edge + r.uniform(.15, .62) * np.exp(-(off / wide) ** 2)
		body = span(far - edge, .04, -.04) * (1 if not hole else span(far, hole * .7, hole))
		self.wet(body, colour, lit, much, 4)
		return self.drops(at, colour, arms * 3, size * 1.15, size * .055, seed=seed, hang=0, lit=lit, much=much)

	def rain(self, colour, turn=70, many=70, long=.12, much=.35, seed=0, thin=.0016):
		r = np.random.RandomState(seed + 150)
		out = np.zeros_like(self.x)
		for _ in range(many):
			px, py = turned(self.x - r.uniform(-.1, 1.1), self.y - r.uniform(-.1, 1.1), turn)
			out = np.maximum(out, np.exp(-(py / (thin * r.uniform(.7, 1.6))) ** 2) * span(np.abs(px), long * r.uniform(.3, 1) / 2, 0) * r.uniform(.4, 1))
		return self.light(colour, out * much)

	def motes(self, colour, many=30, size=.006, much=.8, seed=0, at=(.5, .5), reach=.5):
		r = np.random.RandomState(seed + 170)
		out = np.zeros_like(self.x)
		cx, cy = self.at(at)
		for _ in range(many):
			wide = size * r.uniform(.35, 1.2)
			out = np.maximum(out, bump(self.x, self.y, cx + r.uniform(-1, 1) * reach, cy + r.uniform(-1, 1) * reach, wide, wide) * r.uniform(.3, 1.1))
		self.light(colour, blur(out, 5) * .7 * much)
		return self.light(colour, out * much)

	# ------------------------------------------------------------ what is made of light
	def bolt(self, line, colour, wide=.010, much=1.0, seed=0, forks=5, wild=.16, haze=.4):
		"""Lightning from place to place, with branches that go nowhere"""
		r = np.random.RandomState(seed + 190)

		def crooked(a, b, by):
			points = [np.array(a, 'f8'), np.array(b, 'f8')]
			while len(points) < 17:
				more = []
				for p, q in zip(points, points[1:]):
					side = np.array((p[1] - q[1], q[0] - p[0]))
					more += [p, (p + q) / 2 + side * r.uniform(-by, by) * 2]
				points = [*more, points[-1]]
			return points
		stems = []
		points = [self.at(p) for p in line]
		whole = []
		for a, b in zip(points, points[1:]): whole += crooked(a, b, wild)
		stems.append((whole, wide))
		for _ in range(forks):
			i = r.randint(2, len(whole) - 3)
			way = whole[i + 1] - whole[i - 1]
			way = np.array(turned(*(way / max(np.hypot(*way), 1e-6)), r.choice((-1, 1)) * r.uniform(24, 55)))
			stems.append((crooked(whole[i], whole[i] + way * r.uniform(.10, .28), wild * 1.2), wide * .5))
		out, halo = np.zeros_like(self.x), np.zeros_like(self.x)
		for stem, thick in stems:
			far, along = self.straight(stem)
			tall = thick * ((1 - .75 * along) if stem is not whole else 1)
			out = np.maximum(out, span(far / np.maximum(tall, .0012), 1.1, .35))
			halo = np.maximum(halo, np.exp(-(far / (thick * 5)) ** 2) * .75 + np.exp(-(far / (thick * 14)) ** 2) * .30)
		self.light(colour, halo * much * haze)
		return self.light(mix(rgb(colour), np.ones(3, 'f4'), .80), out * 1.3 * much)

	def straight(self, points):
		"""As `near`, corner to corner"""
		best, along = np.full(self.x.shape, 9.0, 'f4'), np.zeros(self.x.shape, 'f4')
		for i, (a, b) in enumerate(zip(points, points[1:])):
			d = np.asarray(b) - a
			t = np.clip(((self.x - a[0]) * d[0] + (self.y - a[1]) * d[1]) / max(d @ d, 1e-9), 0, 1)
			far = np.hypot(self.x - a[0] - d[0] * t, self.y - a[1] - d[1] * t)
			closer = far < best
			best, along = np.where(closer, far, best), np.where(closer, (i + t) / (len(points) - 1), along)
		return best, along

	def line(self, points, wide, colour, much=1.0, how='light', ends=(0, 0), curved=True):
		"""A stroke: a thread, a string, a crack. `how`: light, or paint that covers"""
		far, along = (self.near if curved else self.straight)([self.at(p) for p in points])
		width = wide * (1 - ends[0] * (1 - along)) * (1 - ends[1] * along)
		body = span(far / np.maximum(width, .0008), 1.25, .55)
		if how == 'light': return self.light(colour, body * much)
		return self.lay(colour, body * much)

	def beam(self, a, b, wide, colour, much=1.0, core=.7):
		"""A ray from one place to another; `wide` a number, or one for each end"""
		first, last = wide if isinstance(wide, tuple) else (wide, wide)
		far, along = self.straight([self.at(a), self.at(b)])
		width = first + (last - first) * along
		self.light(colour, np.exp(-(far / width) ** 2) * much * .8)
		return self.light('#ffffff', np.exp(-(far / (width * .3)) ** 2) * core * much)

	def ring(self, at, wide, colour, much=1.0, tall=None, thick=.012, turn=0.0, torn=.5, seed=0, start=0.0, share=1.0):
		"""A ring of light, lying down when `tall` is less than `wide`; `share` of it from `start` (parts of a turn)"""
		x, y = self.off(at, turn)
		tall = tall or wide
		far, way = np.hypot(x / wide, y / tall), np.arctan2(y / tall, x / wide)
		edge = np.abs(far - 1) * min(wide, tall)
		lumps = noise(np.cos(way) * 1.4 + 3, np.sin(way) * 1.4 + 3, .34, 77 + seed, 4)
		part = ((way / math.tau) - start) % 1.0
		arc = (span(part, 0, .06) * span(part, share, share - .10)) if share < 1 else 1.0
		body = np.exp(-(edge / (thick * (.35 + 1.3 * lumps))) ** 2) * (1 - torn * span(lumps, .52, .34)) * arc
		haze = np.exp(-(edge / (thick * 4)) ** 2) * .4 * arc
		return self.light(colour, (body + haze) * much).light('#ffffff', np.exp(-(edge / (thick * .35)) ** 2) * .6 * much * arc)

	def flame(self, foot, tall, wide, colours=('#5a1206', '#e0481a', '#ffb040', '#fff0b8'), much=1.0, seed=0, lean=0.0, tongues=5):
		"""A fire that stands on a place: dark at its tips, white near its foot"""
		cx, cy = self.at(foot)
		up = (cy - self.y) / tall
		x = (self.x - cx - lean * np.clip(up, 0, 2) ** 1.5 * tall) / wide
		lick = noise(x * .5 + 5, up * .55 + 9 + seed * 3.1, .22, 210 + seed + self.seed, 4) - .5
		fine = noise(x * .8 + 5, up * .5 + 3 + seed * 1.7, .09, 218 + seed + self.seed, 3) - .5
		x = x + lick * .95 * np.clip(up + .15, 0, 1.2) + fine * .35 * np.clip(up, 0, 1)
		# (round and thin at its foot, as if it stood on something small)
		x = x / np.maximum(np.clip((up + .14) / .42, 0, 1) ** .55, .04)
		teeth = .72 + .36 * np.cos(x * tongues * 1.9 + seed) * np.exp(-(x * .7) ** 2)
		body = np.clip(1 - np.abs(x) ** 1.7 / np.clip(1.0 - np.clip(up, 0, 2) ** 1.25 / teeth, .001, 1) ** 1.3, 0, 1) * (up < teeth) * span(up, -.13, .10)
		heat = body * (1.22 - np.clip(up, 0, 1.2) * .95) + lick * .35 * (body > 0)
		self.light(colours[1], blur(body, 16) * .55 * much)
		for colour, low, high in zip(colours, (.02, .16, .46, .82), (.16, .40, .72, 1.05)): self.lay(colour, span(heat, low, high) * much * (body > .004))
		return self

	def cracks(self, at, size, colour, much=1.0, seed=0, arms=7, wide=.007, flat=1.0, dark=None):
		"""The ground (or a thing) split open from a place. `dark`: the colour of the gap about the light"""
		cx, cy = self.at(at)
		r = np.random.RandomState(seed + 230)
		lines = []
		for i in range(arms):
			a = (i + r.uniform(-.3, .3)) / arms * math.tau
			point, line = np.array((cx, cy)), [np.array((cx, cy))]
			steps, reach = 6, size * r.uniform(.6, 1.0)
			for s in range(steps):
				a += r.uniform(-.55, .55)
				point = point + np.array((math.cos(a), math.sin(a) * flat)) * reach / steps
				line.append(point)
				if r.rand() < .40 and s > 0:
					b = a + r.choice((-1, 1)) * r.uniform(.6, 1.2)
					lines.append(([point, point + np.array((math.cos(b), math.sin(b) * flat)) * reach * .22], .5))
			lines.append((line, 1.0))
		out = np.full_like(self.x, 9)
		for line, thick in lines:
			far, along = self.straight(line)
			out = np.minimum(out, far / np.maximum(wide * thick * (1.15 - along), .0008))
		if dark: self.lay(dark, span(out, 2.6, 1.2) * much)
		self.light(colour, np.exp(-(out / 5) ** 2) * .45 * much)
		return self.light(mix(rgb(colour), np.ones(3, 'f4'), .3), span(out, 1.2, .5) * much)

	def web(self, at, size, colour, much=.7, spokes=11, rounds=8, seed=0, thin=.0022, flat=1.0, turn=0.0):
		x, y = self.off(at, turn)
		far, way = np.hypot(x, y / flat) / size, np.arctan2(y / flat, x)
		r = np.random.RandomState(seed + 250)
		angles = np.sort((np.arange(spokes) + r.uniform(-.28, .28, spokes)) / spokes * math.tau)
		apart = (way[..., None] - angles) % math.tau
		after, before = apart.min(-1), (math.tau - apart).min(-1)
		out = np.exp(-(np.minimum(after, before) * far * size / thin) ** 2)
		between = after / np.maximum(after + before, 1e-6)
		sag = far * (1 + .16 * 4 * between * (1 - between) * -1 + .16)
		steps = sag * rounds
		off = np.abs(steps - np.round(steps)) / rounds * size
		out = np.maximum(out, np.exp(-(off / thin) ** 2) * .8 * (np.round(steps) > 0) * (.4 + .6 * span(noise(x, y, .1, seed, 2), .3, .5)))
		return self.light(colour, out * much * span(far, 1.02, .85))

	def stamp(self, name, at, size, colour=None, much=1.0, turn=0.0, how='light', page=None, squash=1.0, flip=False):
		"""One of the effects' own pictures (`public/textures/folk`), tinted. `page`: (which, columns, rows) of one that moves"""
		import textures
		sheet = textures.read(os.path.join(TEXTURES, name + '.png'))
		if page:
			which, columns, rows = page
			h, w = sheet.shape[0] // rows, sheet.shape[1] // columns
			sheet = sheet[which // columns * h:(which // columns + 1) * h, which % columns * w:(which % columns + 1) * w]
		x, y = self.off(at, turn)
		u, v = x / size + .5, y / (size * squash) + .5
		if flip: u = 1 - u
		h, w = sheet.shape[:2]
		i, j = np.clip((v * h).astype(int), 0, h - 1), np.clip((u * w).astype(int), 0, w - 1)
		dot = sheet[i, j] * ((u > 0) & (u < 1) & (v > 0) & (v < 1))[..., None]
		alpha = blur(dot[..., 3], 1.0) * much
		if how == 'light': return self.light(rgb(colour) if colour else (1, 1, 1), alpha * light_of(dot[..., :3]))
		own = dot[..., :3] * (rgb(colour) if colour else 1)
		self.picture = mix(self.picture, own, np.clip(alpha, 0, 1)[..., None])
		return self

	# ------------------------------------------------------------ what was drawn in Blender
	def show(self, shot, shadow=.35, haze=None, much=1.0, glow=None, air=.75, edge=.45, lift=1.0):
		"""Lays a shot (`stage.shot`) on the paper. `shadow`: how dark it is about it; `haze`: (colour, how much) of the air before it; `glow`: a colour that stands about its outline;
		`air`: how pale it is behind them, `edge`: how bright their outline is on the right, `lift`: how much lighter they are than they were drawn"""
		light, there = seen(shot['light'] * lift), np.clip(shot['there'], 0, 1) * much
		self.spots.update(shot['spots'])
		if air and self.air: self.lay(mix(rgb(self.air), np.ones(3, 'f4'), .34), blur(there, 34) * .62 * air * (.55 + .75 * self.clouds(.16, 3, 4, (2, 1), self.brush)))
		if glow: self.light(glow, blur(there, 16) * .75 + blur(there, 5) * .35)
		if shadow:
			under = blur(np.roll(there, (8, 7), (0, 1)), 13)
			self.dark(under * shadow * (1 - there))
		if haze: light = mix(light, rgb(haze[0]), haze[1])
		self.picture = mix(self.picture, light, there[..., None])
		self.there = there
		return self.rim(mix(rgb(self.air or '#c0c0c0'), np.ones(3, 'f4'), .62), edge) if edge else self

	def rim(self, colour, much=.8, way=(1, -.35), wide=4.0, there=None):
		"""An edge of light along what was last shown, on the side it comes from"""
		there = self.there if there is None else there
		inner = blur(there, wide)
		gy, gx = np.gradient(inner)
		facing = -(gx * way[0] + gy * way[1]) / math.hypot(*way) * wide * 2.2
		return self.light(colour, np.clip(facing, 0, 1) * there * much)

	def lit_by(self, at, size, colour, much=.8):
		"""The light of a place on what was last shown"""
		x, y = self.at(at)
		shine = bump(self.x, self.y, x, y, size, size) * self.there * much
		self.picture = np.clip(self.picture * (1 + shine[..., None] * rgb(colour) * 1.7), 0, 1)
		return self.light(colour, shine * .22)

	# ------------------------------------------------------------ the brush over all of it
	def finished(self, contrast=1.0, colour=1.0, brush=1.0, tint=None, corners=.58, sharp=1.0, whole=False):
		"""The picture as it is kept: strokes, strong light and shade, a calm dark edge. `whole`: as large as it was painted, not half that"""
		picture = np.clip(self.picture, 0, 1)
		if brush: picture = mix(picture, strokes(picture, 4.4), .74 * brush)
		picture = picture + (picture - blur3(picture, 2.0)) * .60 * sharp + (picture - blur3(picture, 14)) * .22 * contrast
		if brush: picture = picture * (1 + (bristles(picture, self.seed, self.brush, self.clouds(.5, 91, 2)) - .5)[..., None] * .20 * brush)
		grey = np.clip(light_of(picture), 0, 1)[..., None]
		lifted = grey ** .84
		curved = mix(lifted, lifted * lifted * (3 - 2 * lifted), .45 * contrast)
		picture = picture * (curved + .012) / (grey + .012)
		picture = light_of(picture)[..., None] + (picture - light_of(picture)[..., None]) * 1.14 * colour
		if tint: picture = picture + rgb(tint) * .075 * span(grey, .42, .0)
		x, y = np.abs(self.x - .5) * 2, np.abs(self.y - .5) * 2
		square = (x ** 5 + y ** 5) ** .2
		picture = picture * (1 - corners * span(square, .74, 1.02) ** 1.3)[..., None]
		grain = np.random.RandomState(self.seed).normal(0, .014, (FINE, FINE, 1)).astype('f4')
		picture = np.clip(picture + grain * (.3 + grey), 0, 1)
		return picture if whole else picture.reshape(FINE // 2, 2, FINE // 2, 2, 3).mean((1, 3))


class Cut(Canvas):
	"""A small sign: a thing without a paper behind it. Only what is shown or painted to cover is there; round it stands a thin dark edge, so that it is read on any ground"""
	def __init__(self, seed=1):
		super().__init__(seed)
		self.covered = np.zeros((FINE, FINE), 'f4')
		self.picture[:] = rgb('#17120e')

	def show(self, shot, shadow=0, air=0, edge=.7, lift=1.5, **more):
		self.covered = np.maximum(self.covered, np.clip(shot['there'], 0, 1))
		return super().show(shot, shadow=shadow, air=air, edge=edge, lift=lift, **more)

	def lay(self, colour, much):
		self.covered = np.maximum(self.covered, np.clip(much, 0, 1))
		return super().lay(colour, much)

	def finished(self, **more):
		picture = super().finished(**{**dict(corners=0, contrast=1.15, colour=1.1), **more})
		edge = np.clip(blur(self.covered, 5) * 3.2, 0, 1)
		there = np.maximum(self.covered, edge * .92).reshape(FINE // 2, 2, FINE // 2, 2).mean((1, 3))
		return np.concatenate([picture, there[..., None]], -1)


def blur3(picture, size): return np.stack([blur(picture[..., i], size) for i in range(3)], -1)


_sectors = {}


def _kernels(radius):
	"""Eight slices of a soft disc, as they are laid over the picture by Fourier"""
	if radius not in _sectors:
		line = np.fft.fftfreq(FINE, 1 / FINE)
		x, y = np.meshgrid(line, line)
		far, way = np.hypot(x, y), np.arctan2(y, x)
		disc = np.exp(-(far / radius) ** 2 * 1.6) * (far <= radius * 1.6)
		made = []
		for i in range(8):
			off = np.abs((way - i * math.tau / 8 + math.pi) % math.tau - math.pi)
			slice_ = disc * np.exp(-(off / .46) ** 2)
			slice_[0, 0] = disc[0, 0]
			made.append(np.fft.rfft2(slice_ / slice_.sum()))
		_sectors[radius] = made
	return _sectors[radius]


def strokes(picture, radius):
	"""Every place takes the colour of the calmest side of what is round it (Kuwahara's way): flats with clean edges, as a broad brush leaves them"""
	turned_ = [np.fft.rfft2(picture[..., i]) for i in range(3)]
	grey = light_of(picture)
	squared = np.fft.rfft2(grey * grey)
	alone = np.fft.rfft2(grey)
	# (what is over the paper's edge is its other side to Fourier: near enough, the edges are dark)
	total, weights = np.zeros_like(picture), np.zeros((FINE, FINE), 'f4')
	back = lambda what: np.fft.irfft2(what, (FINE, FINE)).astype('f4')
	for kernel in _kernels(radius):
		middle = back(alone * kernel)
		wild = np.sqrt(np.maximum(back(squared * kernel) - middle * middle, 0))
		weight = 1 / (1 + (wild * 60) ** 5)
		weight = weight + 1e-6
		total += np.stack([back(one * kernel) for one in turned_], -1) * weight[..., None]
		weights += weight
	return np.clip(total / weights[..., None], 0, 1)


def bristles(picture, seed, turn, bends, long=11):
	"""The hairs of the brush, drawn along what is painted: noise run along the lines of the picture, 0 to 1"""
	grey = blur(light_of(picture), 3)
	gy, gx = np.gradient(grey)
	xx, yy, xy = blur(gx * gx, 7), blur(gy * gy, 7), blur(gx * gy, 7)
	# (where nothing is painted the brush goes its own way, a little bent)
	own = np.radians(turn + 90 + (bends - .5) * 60)
	xx, yy, xy = xx + .00003 * np.cos(own) ** 2, yy + .00003 * np.sin(own) ** 2, xy + .00003 * np.cos(own) * np.sin(own)
	way = .5 * np.arctan2(2 * xy, xx - yy) + math.pi / 2
	dx, dy = np.cos(way), np.sin(way)
	rough = np.random.RandomState(seed + 5).rand(FINE, FINE).astype('f4')
	rough = blur(rough, .8)
	i, j = np.mgrid[0:FINE, 0:FINE].astype('f4')
	total = rough.copy()
	for side in (1, -1):
		y, x, px, py = i.copy(), j.copy(), dx * side, dy * side
		for _ in range(long):
			x, y = np.clip(x + px, 0, FINE - 1), np.clip(y + py, 0, FINE - 1)
			a, b = y.astype(int), x.astype(int)
			total += rough[a, b]
			nx, ny = dx[a, b], dy[a, b]
			same = np.sign(nx * px + ny * py)
			same = np.where(same == 0, 1, same)
			px, py = nx * same, ny * same
	total = total / (2 * long + 1)
	return np.clip((total - total.mean()) / (total.std() * 4 + 1e-6) + .5, 0, 1)
