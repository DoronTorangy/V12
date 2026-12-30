"""
The word as a piece of iron: its outlines raised into blades with a ridge down the middle of every stroke and a lip round their edge, hammered,
cut and nicked, broken in two by one crack from end to end, with the eyes the chains hang from. A volume first (OpenVDB, which Blender
brings), so that a break is a break and an edge can be knocked out of it; then its skin.

Measures are the film's: x to the right, y up, z away from who reads it. The middle of the letters is 0, 0, 0.
"""
import numpy as np

import letters
from field import Plane, blurred, edge_distance, noise, rough

SIZE, DEPTH, FINE = 1.84, 0.4, 0.0032
LOW, HIGH = -1.84, 1.84
random = np.random.default_rng(11)

# where the chains take hold, by which letter they are on (from 0): how far along it, and on which side of it
EYES = [
	(0, 0.52, 'top'), (3, 0.17, 'top'), (5, 0.55, 'top'), (7, 0.3, 'top'),
	(0, 0.52, 'foot'), (7, 0.3, 'foot'), (2, 0.5, 'foot'), (5, 0.55, 'foot'),
]
EYE, EYE_WIRE = 0.115, 0.043


def crack_line():
	"""Where the word is broken: a jagged line from low on the left to high on the right"""
	x = [-7.0]
	while x[-1] < 7.5:
		x.append(x[-1] + random.uniform(0.07, 0.36))
	x = np.array(x)
	sign = np.where(np.arange(len(x)) % 2, 1, -1)
	return x, -0.02 + 0.083 * x + sign * random.uniform(0.015, 0.105, len(x)) + 0.05 * np.sin(x * 1.7)


class Word:
	def __init__(self):
		outlines, wide = letters.word()
		self.letters = [[piece * SIZE for piece in letter] for letter in outlines]
		self.wide = wide * SIZE
		left = min(piece[:, 0].min() for letter in self.letters for piece in letter)
		right = max(piece[:, 0].max() for letter in self.letters for piece in letter)
		self.plane = Plane(left - 0.1, LOW, right + 0.1, HIGH, FINE)
		mask = self.plane.filled([piece for letter in self.letters for piece in letter])
		self.mask = mask
		self.inside = self._nicked(edge_distance(mask, FINE, 2.6))
		self.height = self._raised(self.inside)
		self.crack = crack_line()
		self.eyes = self._eyes()

	def _nicked(self, inside):
		"""Edges knocked in, here and there: where something hard has hit them"""
		x, y = self.plane.grid
		inside = inside + 0.005 * rough(x * 3.1, y * 3.1, 5, 3)
		at = np.argwhere(np.abs(inside) < FINE)
		for row, column in at[random.choice(len(at), 95, False)]:
			size = random.uniform(0.015, 0.05) * (1 if random.random() < 0.8 else 1.7)
			reach = int(size * 3 / FINE)
			a, b = slice(max(row - reach, 0), row + reach), slice(max(column - reach, 0), column + reach)
			cx, cy, turn = self.plane.x[column], self.plane.y[row], random.uniform(0, np.pi)
			u = (x[a, b] - cx) * np.cos(turn) + (y[a, b] - cy) * np.sin(turn)
			v = -(x[a, b] - cx) * np.sin(turn) + (y[a, b] - cy) * np.cos(turn)
			inside[a, b] -= size * 0.75 * np.clip(1 - np.abs(u) / size - (v / size / 2) ** 2, 0, 1)
		return inside

	def _raised(self, inside):
		"""How high the front stands at each place: a lip, a groove, and the blade's two sides up to its ridge"""
		x, y = self.plane.grid
		d = np.maximum(inside, 0)
		blade = 0.036 + 0.66 * (d - 0.05)
		height = np.interp(d, [0, 0.014, 0.036, 0.05], [0, 0.05, 0.056, 0.036])
		height = np.where(d > 0.05, blade, height)
		height = blurred(height.astype('f4'), 1.3)
		body = np.clip((d - 0.05) / 0.03, 0, 1)
		# the hammer: round dents side by side, each its own depth
		height -= body * self._dents(x, y, 0.13, 21) * 0.010
		height -= body * self._dents(x, y, 0.055, 22) * 0.004
		height += 0.0075 * rough(x * 5, y * 5, 31, 4) * body
		# pits, where rust has eaten
		eaten = np.clip(rough(x * 9, y * 9, 41, 3) * 2.2 - 0.55, 0, 1) * np.clip(rough(x * 1.3, y * 1.3, 43, 2) * 2 + 0.25, 0, 1)
		height -= 0.016 * eaten
		# cuts of blades: straight, deep in the middle, their edges thrown up
		for _ in range(38):
			cx, cy, turn = random.uniform(self.plane.x[0], self.plane.x[-1]), random.uniform(-0.8, 0.8), random.choice([1, -1]) * random.uniform(0.35, 1.2)
			long, deep = random.uniform(0.14, 0.62), random.uniform(0.008, 0.03)
			u = (x - cx) * np.cos(turn) + (y - cy) * np.sin(turn)
			v = np.abs(-(x - cx) * np.sin(turn) + (y - cy) * np.cos(turn))
			along = np.clip(1 - (u / long) ** 2, 0, 1) ** 0.5
			height += along * (0.25 * deep * np.exp(-(((v - deep * 1.25) / (deep * 0.4)) ** 2)) - np.clip(deep - v * 1.1, 0, 1))
		self.eaten = eaten
		return height.astype('f4')

	def _dents(self, x, y, size, seed):
		"""Dents beside each other, 0 in the middle of one, 1 where two meet"""
		i, j = np.floor(x / size).astype('i8'), np.floor(y / size).astype('i8')
		near = np.full(x.shape, 9.0, 'f4')
		for di in (-1, 0, 1):
			for dj in (-1, 0, 1):
				a, b = i + di, j + dj
				h = lambda n: (((a * 73856093) ^ (b * 19349663) ^ ((seed + n) * 83492791)) & 0xFFFF) / 65535
				near = np.minimum(near, (((a + 0.15 + 0.7 * h(1)) * size - x) ** 2 + ((b + 0.15 + 0.7 * h(2)) * size - y) ** 2) / size**2)
		return 1 - np.clip(near * 1.6, 0, 1)

	def _eyes(self):
		"""The middles of the eyes the chains hang from: standing on the letters' upper and lower edges"""
		out = []
		for which, share, side in EYES:
			letter = self.letters[which]
			low, high = min(p[:, 0].min() for p in letter), max(p[:, 0].max() for p in letter)
			x = low + (high - low) * share
			column = int((x - self.plane.x0) / FINE)
			rows = np.nonzero(self.mask[:, column])[0]
			y = self.plane.y[rows.max() if side == 'top' else rows.min()]
			out.append((x, y + (EYE * 0.72 if side == 'top' else -EYE * 0.72), DEPTH * 0.45))
		return np.array(out)

	# ---- the two halves

	def broken(self, x, y, upper, z=0.0):
		"""How far a place is on its half's side of the crack (above 0: on it)"""
		line = np.interp(x, *self.crack) + 0.016 * noise(x * 7, x * 0 + 3.3, 51, z * 9) + 0.009 * noise(x * 24, x * 0 + 7.7, 52, z * 20)
		return (y - line if upper else line - y) * 0.84 - 0.008

	def laid(self, x, y, upper):
		"""Where a place of the broken word was before it broke: the upper half has gone up and aside, more on the left than on the right"""
		if not upper:
			return x, y
		turn, about = np.radians(-0.42), (7.5, 0.6)
		dx, dy = x - about[0] - 0.045, y - about[1] - 0.012
		return about[0] + dx * np.cos(turn) + dy * np.sin(turn), about[1] - dx * np.sin(turn) + dy * np.cos(turn)

	def front(self, plane):
		"""The broken word as it is seen from before it, over a plane: how high it stands (nothing outside), and how eaten and how far inside it is"""
		x, y = plane.grid
		high, eaten, inside = np.full(x.shape, -1.0, 'f4'), np.zeros(x.shape, 'f4'), np.full(x.shape, -1.0, 'f4')
		for upper in (False, True):
			u, v = self.laid(x, y, upper)
			d = np.minimum(self.plane.at(self.inside, u, v), self.broken(u, v, upper))
			on = d > 0
			h = self.plane.at(self.height, u, v) + (0.022 if upper else 0) - 0.03 * np.clip(1 - self.broken(u, v, upper) / 0.02, 0, 1)
			high, eaten, inside = np.where(on, h, high), np.where(on, self.plane.at(self.eaten, u, v), eaten), np.where(on | (d > inside), d, inside)
		return high, eaten, inside

	def volume(self, step):
		"""The solid as a field of distances (below 0 inside), its first corner, and its step"""
		x = np.arange(self.plane.x0, self.plane.x[-1], step)
		y = np.arange(LOW, HIGH + 0.12, step)
		z = np.arange(-0.30, DEPTH + 0.05, step)
		gx, gy = np.meshgrid(x, y, indexing='ij')
		out = np.full((len(x), len(y), len(z)), 9.0, 'f4')
		for upper in (False, True):
			u, v = self.laid(gx, gy, upper)
			inside, height = self.plane.at(self.inside, u, v), self.plane.at(self.height, u, v) + (0.022 if upper else 0)
			sx, sy = np.gradient(height, step)
			flat = 1 / np.sqrt(1 + np.minimum(sx**2 + sy**2, 9))
			for k, deep in enumerate(z):
				side = -inside + 0.006 * noise(u * 6, v * 6, 61, deep * 3) + 0.012 * np.clip(deep / DEPTH, 0, 1)
				body = np.maximum(side, np.maximum((-deep - height) * flat, deep - DEPTH))
				half = np.maximum(body, -self.broken(u, v, upper, deep))
				out[:, :, k] = np.minimum(out[:, :, k], half)
		for ex, ey, ez in self.eyes:
			a, b = (np.abs(x - ex) < 0.3), (np.abs(y - ey) < 0.3)
			px, py, pz = np.meshgrid(x[a] - ex, y[b] - ey, z - ez, indexing='ij')
			ring = np.sqrt((np.sqrt(px**2 + py**2) - EYE) ** 2 + pz**2) - EYE_WIRE - 0.006 * noise(px * 14, py * 14, 71, pz * 14)
			there = out[np.ix_(a, b)]
			# (run together with the letter as if welded on)
			k = np.clip(0.5 + 0.5 * (there - ring) / 0.035, 0, 1)
			out[np.ix_(a, b)] = there * (1 - k) + ring * k - 0.035 * k * (1 - k)
		return out, np.array([x[0], y[0], z[0]])
