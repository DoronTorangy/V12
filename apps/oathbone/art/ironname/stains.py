"""
Blood on the word, painted by letting it run: thrown on from the left, a sheet of it first and then a spray, it gathers, breaks loose here and
there, and goes down over the iron the way the iron slopes, into its grooves, over the crack, and off its lower edges. What is kept of each
place is the second it is reached, so that the picture is all of the film's seconds at once; and of each edge it leaves by, where and when.
"""
import numpy as np

from field import blurred, noise, rough

# where it comes from, how fast it crosses the word, and the last second a place can be reached
SOURCE, SPEED, LAST = np.array([-8.2, -0.75]), 40.0, 9.0


class Stain:
	def __init__(self, plane, high, inside, seed=5):
		self.plane, self.on, self.random = plane, inside > 0, np.random.default_rng(seed)
		self.when = np.full(high.shape, 99.0, 'f4')
		self.thick = np.zeros(high.shape, 'f4')
		level = blurred(np.where(self.on, high, 0), 3.0)
		self.sy, self.sx = np.gradient(level, plane.step)
		self.low = np.clip((blurred(np.where(self.on, high, 0), 7) - level) / 0.02, 0, 1)
		self.leaves = []

	def reaches(self, x, y):
		return np.hypot(x - SOURCE[0], y - SOURCE[1]) / SPEED - 0.045

	def thrown(self):
		"""The sheet that hits it, torn at its far side into strings, and the spray that goes on beyond"""
		x, y = self.plane.grid
		dx, dy = x - SOURCE[0], y - SOURCE[1]
		way, far = np.arctan2(dy, dx), np.hypot(dx, dy)
		strings = rough(way * 15, far * 0.8, 3, 4)
		# (turned aside, so that the noise's own grid is not seen lying along the letters)
		across, up = 0.82 * x + 0.57 * y, 0.82 * y - 0.57 * x
		blotches = rough(across * 1.25, up * 1.25, 6, 5)
		torn = rough(across * 6, up * 6, 8, 4)
		much = 0.86 - (far - 2.0) / 5.4 + strings * 0.30 + blotches * 1.45 + torn * 0.62 - 0.55 * np.abs(way - 0.13) ** 1.2
		much = blurred(much.astype('f4'), 1.2)
		# (thick and thin in it: it has run together in places, and is a mere film in others)
		pools = np.clip(0.55 + 0.9 * rough(across * 3.2, up * 2.6, 9, 4) + 0.35 * torn, 0.08, 1)
		self.lay(much > 0, self.reaches(x, y) + 0.02 * strings, 0.10 + 0.72 * np.clip(much * 2.2, 0, 1) * pools)
		# drops, long the way they flew, small and many
		for _ in range(2300):
			far = 1.2 + 12.5 * self.random.random() ** 1.25
			angle = 0.12 + self.random.normal(0, 0.16)
			size = min(0.0045 + 0.0065 * self.random.pareto(2.2), 0.085) * (1 - far / 26)
			self.drop(*(SOURCE + far * np.array([np.cos(angle), np.sin(angle)])), angle, size, 1 + 2.4 * self.random.random() * (0.4 + far / 12))

		# and some that are heavy enough to run, as far as its far end
		for _ in range(70):
			x, y = self.random.uniform(-1.0, 6.4), self.random.uniform(-0.75, 0.95)
			self.drop(x, y, 0.12 + self.random.normal(0, 0.15), self.random.uniform(0.022, 0.062), self.random.uniform(1.6, 3.4))

	def lay(self, there, when, thick):
		there = there & self.on
		self.when = np.where(there, np.minimum(self.when, when), self.when)
		self.thick = np.where(there, np.maximum(self.thick, thick), self.thick)

	def patch(self, x, y, reach):
		r, c, n = int((y - self.plane.y0) / self.plane.step), int((x - self.plane.x0) / self.plane.step), int(reach / self.plane.step) + 2
		if r < 0 or c < 0 or r >= self.plane.high or c >= self.plane.wide:
			return None
		rows, columns = slice(max(r - n, 0), r + n + 1), slice(max(c - n, 0), c + n + 1)
		return (rows, columns), *np.meshgrid(self.plane.x[columns] - x, self.plane.y[rows] - y)

	def drop(self, x, y, angle, size, long):
		found = self.patch(x, y, size * (long + 1))
		if not found:
			return
		where, dx, dy = found
		u, v = dx * np.cos(angle) + dy * np.sin(angle), -dx * np.sin(angle) + dy * np.cos(angle)
		# (a head and a tail, drawn out ahead)
		wide = size * np.clip(1 - np.clip(u / (size * long), 0, 1), 0, 1) ** 0.7
		full = 1 - (np.where(u < 0, u / size, 0) ** 2 + (v / np.maximum(wide, 1e-6)) ** 2)
		there = (full > 0) & (u < size * long) & self.on[where]
		at = self.reaches(x, y) + self.random.uniform(0, 0.07)
		self.when[where] = np.where(there, np.minimum(self.when[where], at), self.when[where])
		self.thick[where] = np.where(there, np.maximum(self.thick[where], np.sqrt(np.clip(full, 0, 1)) * min(0.3 + size * 16, 1)), self.thick[where])

	def runs(self, count=620):
		"""What breaks loose and goes down, one after another: most of it early, some late, fast and then slower; more of it from the lower rims"""
		there = blurred(np.where(self.thick > 0.2, 1.0, 0).astype('f4'), 2) > 0.5
		below = np.zeros_like(there)
		down = int(0.05 / self.plane.step)
		below[down:] = there[:-down]
		wet, rims = np.argwhere(there), np.argwhere(there & ~below & self.on)
		for _ in range(count):
			among = rims if self.random.random() < 0.6 else wet
			row, column = among[self.random.integers(len(among))]
			self.run(self.plane.x[column], self.plane.y[row], 0.10 + 4.2 * self.random.random() ** 2.6, self.random.choice([0.008, 0.012, 0.017, 0.024], p=[0.34, 0.36, 0.21, 0.09]))

	def run(self, x, y, wait, size):
		step, second = self.plane.step * 1.5, max(self.reaches(x, y), 0) + wait
		fast, left, phase = self.random.uniform(0.35, 1.15) * (size / 0.014) ** 0.8, self.random.uniform(0.25, 1.0) ** 1.5 * 3.2 * (size / 0.013) ** 0.8, self.random.uniform(0, 99)
		gone, side = 0.0, 0.0
		while left > 0 and second < LAST:
			row, column = int((y - self.plane.y0) / self.plane.step), int((x - self.plane.x0) / self.plane.step)
			if not (0 < row < self.plane.high - 1 and 0 < column < self.plane.wide - 1):
				return
			if not self.on[row, column]:
				# over the edge: across a crack onto what is under it, or off
				below = np.nonzero(self.on[max(row - int(0.13 / self.plane.step), 0):row, column])[0]
				if len(below):
					y -= (min(row, int(0.13 / self.plane.step)) - below.max()) * self.plane.step
					second += 0.10
					continue
				if size > 0.0088:
					self.leaves.append((x, y + step, second, size))
				return
			hx, hy = np.clip(self.sx[row, column], -2, 2), np.clip(self.sy[row, column], -2, 2)
			side = side * 0.86 + 0.14 * (1.3 * hx * hy / (1 + hx * hx + hy * hy) - 0.30 * hx + 0.34 * float(noise(np.float64(phase), np.float64(gone * 7), 9)))
			x += side * step
			y -= step
			gone += step
			left -= step
			# (it halts, gathers, goes on)
			halts = 1 + 7 * max(float(noise(np.float64(phase + 40), np.float64(gone * 5), 10)), 0) ** 2
			second += step * halts / (fast * (0.10 + 0.90 * np.exp(-gone / 0.55)))
			self.stamp(x, y, size * (1 + 0.25 * float(noise(np.float64(phase + 9), np.float64(gone * 11), 12))), second)
		self.stamp(x, y, size * 1.45, second)

	def stamp(self, x, y, size, second):
		found = self.patch(x, y, size)
		if not found:
			return
		where, dx, dy = found
		full = 1 - (dx**2 + dy**2) / size**2
		there = (full > 0) & self.on[where]
		self.when[where] = np.where(there, np.minimum(self.when[where], second + (1 - np.clip(full, 0, 1)) * 0.03), self.when[where])
		self.thick[where] = np.where(there, np.maximum(self.thick[where], np.sqrt(np.clip(full, 0, 1)) * min(0.45 + size * 22, 1)), self.thick[where])

	def pictures(self):
		"""The second each place is reached (as the root of its share of `LAST`), and how thick it stands there, thicker in the grooves"""
		there = self.when < LAST
		thick = blurred(np.where(there, self.thick * (0.85 + 0.6 * self.low), 0), 1.0)
		# (places never reached take the second of what is beside them, or the edge between would run through all the seconds)
		when, known = np.where(there, self.when, 0).astype('f4'), there.astype('f4')
		for size in (1.5, 4):
			near, share = blurred(when * known, size), blurred(known, size)
			when, known = np.where(known > 0, when, near / np.maximum(share, 1e-4)), np.maximum(known, (share > 0.02).astype('f4'))
		return np.sqrt(np.clip(np.where(known > 0, when, LAST) / LAST, 0, 1)), np.clip(thick, 0, 1)

	def drips(self, most=46, apart=0.09):
		"""Where it leaves by the lower edges, the first to come and the fullest before the others: x, y, the second, how much"""
		kept = []
		for x, y, second, size in sorted(self.leaves, key=lambda leaf: leaf[2] - leaf[3] * 60):
			beside = [each for each in kept if abs(each[0] - x) < apart and abs(each[1] - y) < apart]
			if beside:
				beside[0][3] += size
			elif len(kept) < most:
				kept.append([x, y, second, size])
		return [[round(float(v), 4) for v in each] for each in kept]
