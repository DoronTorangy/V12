"""
The pictures of the wilds, painted here: leaves in clusters, a bough of needles, bark. All near white: a material's colour is
multiplied by its picture, so the one bark is brown, grey or red, and the one leaf any green, by the material's colour alone.

`python paint.py` inside Blender (`build.py` does it with `-- pictures`) writes them to `pictures/`. Rows go down from the top, as a GLB's do.
"""
import math, os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
PICTURES = os.path.join(HERE, 'pictures')
TAU = math.tau

class Canvas:
	"""Painted at twice its size, then halved, so its edges are smooth"""
	def __init__(self, wide, high):
		self.wide, self.high = wide * 2, high * 2
		self.colour = np.ones((self.high, self.wide, 3)) * 0.7
		self.alpha = np.zeros((self.high, self.wide))

	def leaf(self, x, y, angle, long, wide, tone=1.0, hue=(1, 1, 1), shadow=0.7, point=0.62, veins=5):
		"""A leaf from its foot at (x, y), in pixels of the finished picture: round-sided, pointed, folded along its rib"""
		x, y, long, wide = x * 2, y * 2, long * 2, wide * 2
		reach = int(long * 1.15 + 14)
		x0, x1, y0, y1 = max(0, int(x) - reach), min(self.wide, int(x) + reach), max(0, int(y) - reach), min(self.high, int(y) + reach)
		if x0 >= x1 or y0 >= y1: return
		py, px = np.mgrid[y0:y1, x0:x1].astype(float)
		def shape(dx, dy, more=0.0):
			t = ((px - x - dx) * math.cos(angle) + (py - y - dy) * math.sin(angle)) / long
			s = -(px - x - dx) * math.sin(angle) + (py - y - dy) * math.cos(angle)
			c = np.clip(t, 0, 1)
			half = wide * np.power(c, 0.62) * np.power(1 - c, point) * 1.05 + more
			return t, s, half, (t > 0) & (t < 1) & (np.abs(s) < half)
		# what it lies over is darker under it
		_, _, _, under = shape(3, 9, 5)
		colour, alpha = self.colour[y0:y1, x0:x1], self.alpha[y0:y1, x0:x1]
		colour[under] *= shadow
		t, s, half, on = shape(0, 0)
		side = s / np.maximum(half, 1)
		light = 0.76 + 0.24 * np.clip(t, 0, 1) ** 0.8 + np.where(s < 0, 0.05, -0.07)
		light -= 0.05 * (np.abs(np.sin((t * veins - np.abs(side) * 0.55) * math.pi)) < 0.16)
		light -= 0.13 * (np.abs(s) < max(1.6, wide * 0.035)) * (t < 0.9)
		light += 0.07 * (np.abs(side) > 0.84)
		colour[on] = np.clip(light[on][:, None] * tone * np.asarray(hue), 0, 1)
		alpha[on] = 1

	def stroke(self, x, y, angle, long, wide, tone, hue=(1, 1, 1)):
		"""A needle"""
		x, y, long, wide = x * 2, y * 2, long * 2, wide * 2
		reach = int(long + 4)
		x0, x1, y0, y1 = max(0, int(x) - reach), min(self.wide, int(x) + reach), max(0, int(y) - reach), min(self.high, int(y) + reach)
		if x0 >= x1 or y0 >= y1: return
		py, px = np.mgrid[y0:y1, x0:x1].astype(float)
		t = ((px - x) * math.cos(angle) + (py - y) * math.sin(angle)) / long
		s = -(px - x) * math.sin(angle) + (py - y) * math.cos(angle)
		on = (t > 0) & (t < 1) & (np.abs(s) < wide * np.sqrt(np.clip(1 - t, 0, 1)) + 0.4)
		self.colour[y0:y1, x0:x1][on] = np.clip((0.7 + 0.3 * t[on])[:, None] * tone * np.asarray(hue), 0, 1)
		self.alpha[y0:y1, x0:x1][on] = 1

	def done(self):
		"""The picture, what is cut away of the colour of what is beside it, so no edge is dark"""
		c = self.colour * self.alpha[:, :, None]
		halve = lambda a: (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) / 4
		alpha, colour = halve(self.alpha), np.stack([halve(c[:, :, k]) for k in range(3)], 2)
		known, spread = alpha.copy(), colour.copy()
		for _ in range(24):
			more = sum(np.roll(spread, s, a) for a in (0, 1) for s in (1, -1))
			weight = sum(np.roll(known, s, a) for a in (0, 1) for s in (1, -1))
			new = known <= 0
			spread[new] = more[new]; known[new] = weight[new]
			spread[new] /= np.maximum(known[new], 1e-9)[:, None]; known[new] = np.minimum(known[new], 1)
		rgb = np.where(known[:, :, None] > 0, spread / np.maximum(known, 1e-9)[:, :, None], 0.7)
		return np.dstack([np.clip(rgb, 0, 1), alpha])

def sparse(wide=512, high=512, seed=9):
	"""Two boughs of a fir, their foot at the left: twigs apart from each other with light between them, the lower bough in the shade"""
	r, c = np.random.RandomState(seed), Canvas(wide, high)
	half = high // 2
	def needled(x, y, angle, long, light, size, hue):
		count = max(8, int(long / 2.6))
		for i in range(count * 2):
			p = (i // 2 + 0.5) / count
			side = 1 if i % 2 else -1
			c.stroke(x + math.cos(angle) * long * p * 0.95, y + math.sin(angle) * long * p * 0.95, angle + side * (0.85 - 0.35 * p) + r.uniform(-0.12, 0.12), size * (1.05 - 0.45 * p) * r.uniform(0.85, 1.1), 1.9, light * (0.74 + 0.28 * p) * r.uniform(0.85, 1.08), hue)
		c.stroke(x, y, angle, long, 2.6, light * 0.6, (1, 0.9, 0.78))
	for row, tone in ((0, 1.0), (1, 0.66)):
		mid = row * half + half / 2
		c.stroke(4, mid, 0, wide - 30, 5, tone * 0.62, (1, 0.86, 0.72))
		for k in range(11):
			t = 0.1 + 0.78 * k / 10
			for way in (-1, 1):
				at = t + r.uniform(-0.03, 0.03)
				angle = way * (0.98 - 0.4 * t) + r.uniform(-0.14, 0.14)
				long = half * 0.5 * (math.sin(math.pi * min(1, 0.2 + at * 0.8)) ** 0.8) * r.uniform(0.68, 1.12)
				long = min(long, (half / 2 - 16) / max(0.12, abs(math.sin(angle))))
				x, hue, light = at * (wide - 30), hues(r, False), tone * r.uniform(0.84, 1.04)
				needled(x, mid, angle, long, light, 17, hue)
				# a twig of the twig
				if long > half * 0.28: needled(x + math.cos(angle) * long * 0.45, mid + math.sin(angle) * long * 0.45, angle - way * 0.62, long * 0.45, light, 14, hue)
		needled((wide - 30) * 0.84, mid, 0, half * 0.27, tone, 16, (0.92, 1, 0.9))
	return c.done()

def hues(r, warm):
	"""A leaf's own shade of the colour: a little yellower or bluer, or from yellow to red in autumn"""
	if warm: return (1, 1 - 0.4 * r.random() ** 1.2, 0.75 - 0.3 * r.random())
	return (0.9 + r.uniform(-0.09, 0.07), 1.0, 0.9 + r.uniform(-0.08, 0.06))

def cluster(c, r, left, top, size, tone, warm, full=False):
	"""Leaves in a bunch, hanging a little, the outer ones under the inner"""
	middle = (left + size / 2, top + size * 0.47)
	if full:
		# a square of nothing but leaves, dark: what is seen between the bunches
		for _ in range(230):
			c.leaf(left + r.uniform(0, size), top + r.uniform(-0.1, 0.95) * size, math.pi / 2 + r.uniform(-1, 1), size * 0.27, size * 0.1, tone * r.uniform(0.75, 1.0), hues(r, warm), 0.6)
		return
	# laid from the bottom up like tiles, no two alike, hanging down and a little outwards
	count, laid = 58, []
	for k in range(count):
		away, a = 0.33 * math.sqrt((k + 0.5) / count), k * 2.39996 + r.uniform(-0.25, 0.25)
		laid.append((math.sin(a) * away + r.uniform(-0.02, 0.02), math.cos(a) * away + r.uniform(-0.02, 0.02)))
	for y, x in sorted(laid, reverse=True):
		way = math.atan2(0.5 + y * 2.2, x * 3.4) + r.uniform(-0.38, 0.38)
		# lit from above
		light = 1.02 - 0.34 * (y + 0.33) + r.uniform(-0.06, 0.06)
		long = size * r.uniform(0.18, 0.225)
		at = (middle[0] + x * size - math.cos(way) * long * 0.3, middle[1] + y * size - math.sin(way) * long * 0.3)
		c.leaf(*at, way, long, size * r.uniform(0.075, 0.092), tone * light, hues(r, warm))

def leaves(warm=False, size=512, seed=4):
	"""Four squares: two bunches in the light, one in the shade, and one of nothing but leaves"""
	r, c, half = np.random.RandomState(seed), Canvas(size, size), size // 2
	cluster(c, r, half, half, half, 0.64, warm, full=True)
	# (nothing of it over the others)
	c.alpha[:size, :] = 0; c.alpha[:, :size] = 0
	cluster(c, r, 0, 0, half, 1.0, warm)
	cluster(c, r, half, 0, half, 1.0, warm)
	cluster(c, r, 0, half, half, 0.66, warm)
	return c.done()

def needles(warm=False, wide=512, high=512, seed=2):
	"""Two boughs seen from above, their foot at the left: one in the light, one in the shade"""
	r, c = np.random.RandomState(seed), Canvas(wide, high)
	half = high // 2
	for row, tone in ((0, 1.0), (1, 0.6)):
		mid = row * half + half / 2
		twigs = []
		for k in range(15):
			t = 0.02 + 0.86 * k / 14
			for way in (-1, 1):
				# longest a third along, short at the tip
				long = half * 0.52 * (math.sin(math.pi * min(1, 0.24 + t * 0.78)) ** 0.7) * r.uniform(0.88, 1.08)
				twigs.append((t, way * (1.02 - 0.42 * t) + r.uniform(-0.08, 0.08), long))
		twigs.append((0.8, 0.0, half * 0.34))
		for n, (t, angle, long) in enumerate(twigs):
			x, y = 12 + t * (wide - 30), mid
			long = min(long, (half / 2 - 7) / max(0.12, abs(math.sin(angle))), (wide - 8 - x) / max(0.12, math.cos(angle)))
			hue, light = hues(r, warm), tone * r.uniform(0.86, 1.04)
			# it lies over the twig before it
			px, py = np.meshgrid(np.arange(c.wide), np.arange(int(row * half * 2), int((row + 1) * half * 2)))
			f = ((px - x * 2) * math.cos(angle) + (py - y * 2) * math.sin(angle)) / (long * 2)
			g = np.abs(-(px - x * 2 - 8) * math.sin(angle) + (py - y * 2) * math.cos(angle))
			under = (f > 0) & (f < 1) & (g < half * 0.16 * np.sqrt(np.clip(1.05 - f, 0, 1)))
			c.colour[row * half * 2:(row + 1) * half * 2][under] *= 0.74
			for i in range(44):
				p = (i // 2 + 0.5) / 22
				size = half * 0.115 * (1.06 - 0.5 * p)
				side = 1 if i % 2 else -1
				c.stroke(x + math.cos(angle) * long * p * 0.93, y + math.sin(angle) * long * p * 0.93, angle + side * (0.72 - 0.3 * p) + r.uniform(-0.08, 0.08), size, half * 0.0135, light * (0.72 + 0.3 * p) * r.uniform(0.9, 1.06) * (1.0 if side * math.copysign(1, angle or 1) > 0 else 0.9), hue)
			c.stroke(x, y, angle, long, half * 0.018, light * 0.78, hue)
	return c.done()

def blur(a, by):
	for axis in (0, 1):
		for _ in range(3): a = sum(np.roll(a, k, axis) for k in range(-by, by + 1)) / (2 * by + 1)
	return a

def snow(wide=512, high=256, seed=3):
	"""Snow lying on a bough, its foot at the left: thick along the middle, in rounded tongues along the twigs, blue where it ends"""
	r, (h, w) = np.random.RandomState(seed), (high * 2, wide * 2)
	y, x = np.mgrid[0:h, 0:w].astype(float)
	on = np.zeros((h, w), bool)
	def tongue(ax, ay, bx, by, a, b):
		t = np.clip(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1)
		on[np.hypot(x - ax - (bx - ax) * t, y - ay - (by - ay) * t) < a + (b - a) * t] = True
	tongue(w * 0.05, h / 2, w * 0.86, h / 2, h * 0.21, h * 0.13)
	for k in range(8):
		t = 0.04 + 0.74 * k / 7
		for way in (-1, 1):
			long = h * 0.4 * (math.sin(math.pi * min(1, 0.26 + t * 0.78)) ** 0.7) * r.uniform(0.72, 1.02)
			angle = way * (0.98 - 0.4 * t) + r.uniform(-0.08, 0.08)
			tongue(w * (0.04 + t), h / 2, w * (0.04 + t) + math.cos(angle) * long, h / 2 + math.sin(angle) * long, h * 0.1, h * r.uniform(0.06, 0.085))
	soft = np.clip((blur(on.astype(float), 9) - 0.45) / 0.55, 0, 1)
	light = 0.74 + 0.26 * soft ** 0.7 + (blur(r.random_sample((h, w)), 6) - 0.5) * 0.5 * soft
	c = Canvas(wide, high)
	c.colour = np.clip(light[:, :, None] + (1 - soft[:, :, None]) * np.array((-0.05, 0.0, 0.07)), 0, 1)
	c.alpha = on.astype(float)
	return c.done()

def weave(wide, high, across, down, seed):
	"""Smooth noise, 0 to 1, that meets itself at its edges"""
	grid = np.random.RandomState(seed).random_sample((down, across))
	y, x = np.mgrid[0:high, 0:wide]
	fx, fy = x / wide * across, y / high * down
	ix, iy = fx.astype(int), fy.astype(int)
	tx, ty = fx - ix, fy - iy
	tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
	at = lambda i, j: grid[j % down, i % across]
	return (at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx) * (1 - ty) + (at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx) * ty

def bark(wide=256, high=512):
	"""Long plates with dark cracks between, that meets itself all round"""
	y, x = np.mgrid[0:high, 0:wide]
	bent = x / wide + (weave(wide, high, 3, 4, 1) - 0.5) * 0.2 + (weave(wide, high, 8, 12, 2) - 0.5) * 0.045
	column = bent * 7
	at = np.floor(column).astype(int)
	across = np.abs(column - at - 0.5) * 2
	# each column of plates broken across at places of its own
	off = np.random.RandomState(5).random_sample(7)[at % 7]
	row = y / high * 3 + off + (weave(wide, high, 6, 6, 3) - 0.5) * 0.5
	ends = np.abs(row - np.floor(row) - 0.5) * 2
	tone = np.random.RandomState(6).random_sample((7, 5))[at % 7, np.floor(row).astype(int) % 3]
	light = 0.72 + 0.2 * tone + 0.14 * (1 - across ** 2) - 0.1 * (column - at)
	fine = weave(wide, high, 48, 14, 7)
	light *= 0.86 + 0.24 * fine
	crack = np.clip((across - 0.74 - 0.12 * weave(wide, high, 14, 20, 8)) / 0.16, 0, 1)
	crack = np.maximum(crack, np.clip((ends - 0.93) / 0.05, 0, 1) * 0.85)
	light = light * (1 - crack * 0.62)
	warm = weave(wide, high, 5, 6, 9)[:, :, None] * np.array((0.0, -0.05, -0.1)) + np.array((1, 0.985, 0.97))
	return np.dstack([np.clip(light[:, :, None] * warm, 0, 1), np.ones((high, wide))])

def save(name, pixels, quality=88):
	import bpy
	high, wide = pixels.shape[:2]
	image = bpy.data.images.new('V12 ' + name, wide, high, alpha=True)
	image.alpha_mode = 'STRAIGHT'
	image.pixels.foreach_set(pixels[::-1].astype('f4').ravel())
	image.file_format = 'WEBP'
	os.makedirs(PICTURES, exist_ok=True)
	path = os.path.join(PICTURES, name + '.webp')
	image.save(filepath=path, quality=quality)
	bpy.data.images.remove(image)
	print('PICTURE', name, wide, high, os.path.getsize(path) // 1024, 'KB')

def paint():
	save('leaves', leaves())
	save('leaves_autumn', leaves(warm=True))
	save('needles', needles())
	save('needles_autumn', needles(warm=True))
	save('fir', sparse())
	save('snow', snow())
	save('bark', bark())

if __name__ == '__main__': paint()
