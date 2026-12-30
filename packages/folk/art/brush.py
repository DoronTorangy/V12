"""
Painting by hand, said in code. Every surface of a model has a card: a picture of its own, drawn on in metres (or straight from the front, as
a face is) with fills, tapered strokes, shapes and relief. What stands up in the drawing (a trim, a rivet, a lip) is lit from above in the
paint itself, the light and the shade of the whole body are laid over it, and a brush goes over it all. The mesh under it stays simple.
Colours are as written (sRGB); rows run from the top down.
"""
import math
import numpy as np

def rgb(c): return np.array([int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)], 'f4') if isinstance(c, str) else np.asarray(c, 'f4')
def ease(t): t = np.clip(t, 0, 1); return t * t * (3 - 2 * t)
def span(v, a, b): return ease((v - a) / (b - a))
def mix(a, b, t): return a + (b - a) * t
def bump(x, y, cx, cy, rx, ry): return np.exp(-(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2))

_table = np.random.RandomState(7).rand(256, 256).astype('f4')
def noise(x, y, size, seed=0, octaves=3, rough=0.5):
	"""Clouds, 0 to 1, a cloud `size` across"""
	out, most, k = 0, 0, 1.0
	for o in range(octaves):
		a, b = x / size * 2 ** o + seed * 17.3 + 100, y / size * 2 ** o + seed * 9.7 + 100
		i, j = np.floor(a).astype(int), np.floor(b).astype(int); f, g = ease(a - i), ease(b - j)
		at = lambda p, q: _table[(q + seed * 31) & 255, p & 255]
		out = out + k * mix(mix(at(i, j), at(i + 1, j), f), mix(at(i, j + 1), at(i + 1, j + 1), f), g); most += k; k *= rough
	return out / most

def curve(points, many=8, closed=False):
	"""A smooth line through points (each of any many numbers)"""
	p = np.array(points, 'f8'); n = len(p)
	if n < 3 and not closed: return np.array([p[0] + (p[-1] - p[0]) * t for t in np.linspace(0, 1, many + 1)])
	get = (lambda i: p[i % n]) if closed else (lambda i: p[max(0, min(n - 1, i))])
	out = []
	for i in range(n if closed else n - 1):
		a, b, c, d = get(i - 1), get(i), get(i + 1), get(i + 2)
		for t in np.arange(many) / many: out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
	if not closed: out.append(p[-1])
	return np.array(out)

def far(x, y, line):
	"""How far each place is from a line, and how far along it (0 to 1) the nearest of it is"""
	line = np.asarray(line, 'f4'); best = np.full(x.shape, 1e9, 'f4'); along = np.zeros(x.shape, 'f4')
	step = np.linalg.norm(np.diff(line[:, :2], axis=0), axis=1); total = max(step.sum(), 1e-9); run = 0.0
	for (a, b), l in zip(zip(line[:-1], line[1:]), step):
		if l < 1e-9: continue
		d = b[:2] - a[:2]; t = np.clip(((x - a[0]) * d[0] + (y - a[1]) * d[1]) / (l * l), 0, 1)
		q = (x - a[0] - d[0] * t) ** 2 + (y - a[1] - d[1] * t) ** 2; near = q < best
		best = np.where(near, q, best); along = np.where(near, (run + t * l) / total, along); run += l
	return np.sqrt(best), along

def within(x, y, line):
	"""How far outside a closed shape (less than nothing: inside)"""
	line = np.asarray(line, 'f4'); ring = np.concatenate([line, line[:1]]); d, _ = far(x, y, ring); inside = np.zeros(x.shape, bool)
	for a, b in zip(ring[:-1], ring[1:]):
		if a[1] == b[1]: continue
		cross = ((a[1] > y) != (b[1] > y)) & (x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]); inside ^= cross
	return np.where(inside, -d, d)

def blur(a, r):
	"""Softened, `r` texels about"""
	if r < 0.4: return a
	n = max(1, int(r * 2.5)); k = np.exp(-0.5 * (np.arange(-n, n + 1) / r) ** 2); k = (k / k.sum()).astype('f4')
	for axis in (0, 1):
		wide = np.pad(a, [(n, n) if i == axis else (0, 0) for i in range(a.ndim)], mode='edge'); out = 0
		for i, w in enumerate(k): out = out + w * np.take(wide, np.arange(i, i + a.shape[axis]), axis)
		a = out
	return a

def brushed(px, r=2):
	"""Gone over with a brush: each texel takes the colour of the calmest patch beside it (Kuwahara), so edges stay and the rest runs together"""
	if r < 1 or min(px.shape[:2]) < 4 * r: return px
	light = px @ np.array((0.3, 0.59, 0.11), 'f4'); n = 2 * r; big = np.pad(np.concatenate([px, light[..., None], (light ** 2)[..., None]], 2), ((n, n), (n, n), (0, 0)), mode='edge').astype('f8')
	s = np.pad(big.cumsum(0).cumsum(1), ((1, 0), (1, 0), (0, 0))); h, w = light.shape; best = None; out = None
	def patch(dy, dx):
		y, x = np.arange(h) + n + dy, np.arange(w) + n + dx; k = r + 1
		return (s[np.ix_(y + k, x + k)] - s[np.ix_(y, x + k)] - s[np.ix_(y + k, x)] + s[np.ix_(y, x)]) / k ** 2
	total, weight = 0, 0
	for dy, dx in ((-r, -r), (-r, 0), (0, -r), (0, 0), (-r, -(r // 2)), (0, -(r // 2)), (-(r // 2), -r), (-(r // 2), 0)):
		m = patch(dy, dx); var = np.maximum(m[..., 4] - m[..., 3] ** 2, 0); k = 1 / (1e-5 + var) ** 2; total = total + m[..., :3] * k[..., None]; weight = weight + k
	return (total / weight[..., None]).astype('f4')

class Card:
	"""`w`, `h` texels, `wide` by `tall` metres. `place`, `out`: where each texel is on the body and the way it faces"""
	def __init__(self, w, h, wide, tall, place, out):
		self.w, self.h, self.wide, self.tall, self.place, self.out = w, h, wide, tall, place, out
		self.u, self.v = np.meshgrid((np.arange(w, dtype='f4') + 0.5) / w, (np.arange(h, dtype='f4') + 0.5) / h)
		self.px = max(wide / w, tall / h)
		self.colour = np.zeros((h, w, 3), 'f4') + 0.5; self.high = np.zeros((h, w), 'f4'); self.metal = np.zeros((h, w), 'f4'); self.glow = np.zeros((h, w), 'f4'); self.crisp = np.zeros((h, w), 'f4')
		# what the file draws beside its colours, where a painting says it (`shines`, `cut`): the light a place gives of itself (h, w, 3), and how much of it is there (h, w)
		self.shine = None
		self.there = None
		self.flat()
	# ---- where the drawing is said
	def flat(self): self.x, self.y, self.one, self.mask, self.down = (self.u - 0.5) * self.wide, self.v * self.tall, 1.0, 1.0, 1; return self
	def front(self, at=(0, 0, 0), size=1.0, both=False, back=False):
		"""Straight from the front (or behind): x to its left, y up, in `size`s from `at`"""
		p = self.place - np.asarray(at, 'f4'); self.x, self.y = p[..., 0] / size, p[..., 2] / size; self.one = 1 / size; self.down = -1
		if both: self.x = np.abs(self.x)
		self.mask = span(self.out[..., 1] * (1 if back else -1), -0.02, 0.22); return self
	def side(self, at=(0, 0, 0), size=1.0):
		p = self.place - np.asarray(at, 'f4'); self.x, self.y = -p[..., 1] / size, p[..., 2] / size; self.one = 1 / size; self.down = -1; self.mask = span(np.abs(self.out[..., 0]), 0.0, 0.4); return self
	@property
	def fine(self): return self.px * self.one
	# ---- what is drawn
	def cover(self, d, soft=0.0): s = max(soft, self.fine * 1.1); return np.clip(0.5 - d / s, 0, 1) if soft <= self.fine else ease(0.5 - d / s)
	def lay(self, colour, much=1.0, how='mix'):
		c = rgb(colour) if isinstance(colour, (str, tuple, list)) else colour; m = np.asarray(much * self.mask, 'f4'); m = m[..., None] if m.ndim == 2 else m
		if how == 'mix': self.colour = mix(self.colour, c, m)
		elif how == 'times': self.colour = self.colour * mix(1.0, c, m)
		elif how == 'light': self.colour = 1 - (1 - self.colour) * (1 - c * m)
		return self
	def shape(self, points, colour, soft=0.0, much=1.0, smooth=0, how='mix', grow=0.0):
		line = curve(points, smooth, True) if smooth else points; d = within(self.x, self.y, line) - grow; self.lay(colour, self.cover(d, soft) * much, how); return d
	def line(self, points, wide, colour, soft=0.0, much=1.0, taper=(0.0, 0.0), smooth=8, how='mix'):
		"""A stroke: `taper` the share of its length that thins at each end"""
		d, t = far(self.x, self.y, curve(points, smooth) if smooth else points); k = np.ones_like(t)
		if taper[0]: k = np.minimum(k, 0.12 + 0.88 * ease(t / taper[0]))
		if taper[1]: k = np.minimum(k, 0.12 + 0.88 * ease((1 - t) / taper[1]))
		self.lay(colour, self.cover(d - wide * k / 2, soft) * much, how); return d, t
	def dab(self, x, y, rx, ry, colour, much=1.0, how='mix'): self.lay(colour, bump(self.x, self.y, x, y, rx, ry) * much, how); return self
	def clouds(self, size, seed=0, octaves=3, stretch=(1, 1)): return noise(self.x / stretch[0], self.y / stretch[1], size, seed, octaves)
	# ---- what stands up
	def raised(self, d, deep, bevel):
		"""Raised `deep` where `d` is less than nothing, its edge `bevel` wide"""
		k = ease(-d / bevel) * self.mask; self.high = self.high + deep * k; return k
	def groove(self, points, wide, deep, smooth=8, dark=0.35):
		d, t = far(self.x, self.y, curve(points, smooth) if smooth else points); k = np.exp(-(d / (wide * 0.6)) ** 2) * self.mask; self.high = self.high - deep * k; self.lay((0.25, 0.2, 0.3), k * dark, 'times'); return d
	def edge(self, sides='lrtb'):
		"""How far each texel is from the edge of the card, in metres (of the sides named)"""
		d = np.full(self.u.shape, 1e9, 'f4')
		for s, e in (('l', self.u * self.wide), ('r', (1 - self.u) * self.wide), ('t', self.v * self.tall), ('b', (1 - self.v) * self.tall)):
			if s in sides: d = np.minimum(d, e)
		return d
	# ---- what gives light, and what is not there
	def shines(self, much, colour=None):
		"""Light of its own, seen in the dark and with a halo: `much` of it, white (its own colour, as bright as it is) or in a colour laid down with it"""
		much = np.clip(np.asarray(much, 'f4') * self.mask, 0, 1)
		if self.shine is None:
			self.shine = np.zeros((self.h, self.w, 3), 'f4')
		if colour is not None:
			self.lay(colour, much)
		self.shine = np.maximum(self.shine, np.broadcast_to(much, self.u.shape)[..., None])
		self.glow = np.maximum(self.glow, much)
		return self
	def cut(self, there):
		"""Only as much of it as `there` (1 whole, 0 a hole): torn cloth, a wisp of smoke"""
		if self.there is None:
			self.there = np.ones((self.h, self.w), 'f4')
		self.there = np.minimum(self.there, np.clip(there, 0, 1))
		return self
	# ---- lit
	def lit(self, ao, tall, brush=2, key=(-0.24, -0.36, 0.86), rough=1.0):
		"""The drawing with its light: its relief, the form under it, the dark where things meet; then the brush"""
		px = self.wide / self.w, self.tall / self.h; gy, gx = np.gradient(self.high) if min(self.high.shape) > 1 else (0, 0); gx, gy = gx / px[0], gy / px[1]
		# (light from over the left shoulder of the drawing)
		tilt = np.tanh((gy * 0.88 + gx * 0.38) * 1.15 * rough)
		near = self.high - blur(self.high, 4.0); wear = np.clip(near / 0.0011, -1, 1)
		k = np.asarray(key, 'f4'); k = k / np.linalg.norm(k); n = self.out; face = (n @ k) * 0.5 + 0.5
		z = np.clip(self.place[..., 2] / tall, 0, 1); rise = mix(0.92, 1.08, span(z, 0.05, 0.92))
		form = mix(0.60, 1.18, ease(np.clip(face * 1.04, 0, 1))) * rise
		# metal shows the sky, a dark land under it, and a streak of light
		m = self.metal; way = n[..., 2] * 0.8 + n[..., 0] * 0.25 - n[..., 1] * 0.28 + (noise(self.x * self.one ** -1, self.y * self.one ** -1, 0.09, 5) - 0.5) * 0.5
		sky = np.interp(way, (-1, -0.35, -0.02, 0.12, 0.34, 0.52, 0.66, 1), (0.46, 0.38, 0.42, 0.78, 0.92, 1.42, 1.02, 1.12)).astype('f4')
		form = mix(form, form * 0.45 + sky * 0.62 * rise, m)
		dark = np.clip(ao, 0, 1); dark = mix(0.62, 1.0, ease(np.clip((dark - 0.10) / 0.60, 0, 1)))
		light = form * dark * (1 + tilt * mix(0.55, 0.85, m)); light = light * (1 + np.minimum(wear, 0) * 0.45)
		light = light[..., None]; cold, warm = np.array((0.80, 0.80, 1.16), 'f4'), np.array((1.06, 1.01, 0.93), 'f4')
		c = self.colour; c = c * light * mix(cold, warm, ease((light - 0.35) / 0.75))
		# (bright along what stands up; brighter on metal)
		c = c + (np.maximum(wear, 0) * np.maximum(tilt + 0.35, 0) * mix(0.10, 0.42, m) * dark)[..., None] * mix(self.colour, 1.0, 0.45)
		c = c + (np.maximum(tilt, 0) ** 2 * m * 0.22 * dark)[..., None] * mix(self.colour, 1.0, 0.5)
		c = np.maximum(c, 0) ** 0.86 * 1.03; top = c.max(-1, keepdims=True); c = c * np.where(top > .72, (.72 + .26 * np.tanh((top - .72) / .30)) / np.maximum(top, 1e-6), 1); keep = np.clip(self.crisp + self.glow, 0, 1)[..., None]
		c = mix(brushed(c, brush), c, keep * 0.85); c = c + (c - blur(c, 2.4)) * 0.5
		# (nothing of it lost in the dark: what is near black is lifted, with its own colour in it, so a wheel or a boot still reads in shade)
		c = np.clip(c, 0, 1); l = (c @ np.array((.3, .59, .11), 'f4'))[..., None]; own = self.colour / np.maximum(self.colour.max(-1, keepdims=True), .05); c = c + .17 * np.exp(-l / .20) * mix(own, np.array((.92, .94, 1.0), 'f4'), .45)
		return np.clip(mix(c, self.colour, np.clip(self.glow, 0, 1)[..., None]), 0, 1)
