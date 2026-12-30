"""
The great breaker, for films: a wall of water 40 m long that rises, curls over and falls. Its hollow face looks to −Y, the way it runs.
The three are one wave at three moments, on the same points along it, so that a film can go from one to the next. Its ends sink under
the water, so that two can stand overlapping. z 0 is the water's level.
"""
import math
import random

import numpy as np
from mathutils import Vector, noise

from kit import Thing
from paints import Paint
from shapes import Shape, ball, lighter

LONG = 40.0
COLUMNS = 80
# how deep the skin goes on under the water, and where it is cut off there
SUNK, FOOT = -1.0, -0.9

# the wave cut across, at its three moments: (y, z) from the crest over the lip, under it, down the hollow and out along the foot
FRONT = (
	((0.6, 7.6), (0.1, 7.95), (-0.45, 7.75), (-0.35, 7.2), (0.15, 6.2), (0.3, 4.2), (-0.8, 2.0), (-3.6, 0.45), (-7.5, -0.9)),
	((0.9, 8.3), (-1.4, 9.0), (-4.7, 6.7), (-3.7, 7.1), (-1.0, 7.1), (1.2, 4.7), (0.3, 1.9), (-3.4, 0.45), (-8.0, -0.9)),
	((1.4, 6.3), (-2.4, 7.1), (-6.9, 2.4), (-5.4, 3.3), (-2.3, 5.4), (0.4, 3.6), (-0.8, 1.5), (-4.8, 0.6), (-9.5, -0.9)),
)
# and from the crest down its back
BACK = (
	((0.6, 7.6), (2.4, 5.9), (5.0, 2.8), (8.5, 0.5), (12.0, -0.9)),
	((0.9, 8.3), (3.0, 6.5), (5.8, 3.0), (9.0, 0.5), (12.5, -0.9)),
	((1.4, 6.3), (3.6, 5.0), (6.5, 2.4), (9.5, 0.5), (13.0, -0.9)),
)
# at the same places: how white with foam it is, and how much light comes through the water
FOAM_FRONT = (0.78, 0.60, 1.00, 0.34, 0.10, 0.08, 0.20, 0.52, 0.80)
LIGHT_FRONT = (0.45, 0.75, 0.90, 1.00, 0.95, 0.55, 0.18, 0.04, 0.10)
FOAM_BACK = (0.78, 0.34, 0.16, 0.22, 0.40)
LIGHT_BACK = (0.45, 0.40, 0.22, 0.12, 0.10)

WATER = Paint('sea')
SPUME = Paint('spume')
FROTH = Paint('froth')


def shaken(x, size, seed):
	"""A smooth number between about −1 and 1, by where along the wave"""
	return np.array([noise.noise(Vector((each / size, seed * 3.7, seed * 1.3))) for each in x]) * 1.6


def smoothed(keys, rows):
	"""A smooth line through `keys` (places, …) in `rows` steps"""
	keys = np.asarray(keys, float)
	padded = np.concatenate([keys[:1] * 2 - keys[1:2], keys, keys[-1:] * 2 - keys[-2:-1]])
	out = []
	for at in np.linspace(0, len(keys) - 1, rows):
		k = min(int(at), len(keys) - 2)
		t = at - k
		a, b, c, d = padded[k : k + 4]
		out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
	return np.array(out)


class Wave:
	"""The wave at a moment: 0 rising, 1 curling, 2 falling. Places on it by how far along (0 to 1) and down which line"""

	def __init__(self, moment):
		self.moment = moment
		self.x = np.linspace(-LONG / 2, LONG / 2, COLUMNS + 1)
		away = np.abs(self.x) / (LONG / 2)
		# (it breaks first in the middle, and never everywhere at once; the ends are still rising)
		self.when = np.clip(moment + shaken(self.x, 7.0, 1) * 0.28 - away ** 3 * 0.9, 0, 2)
		self.high = np.clip(1 - away ** 2.4, 0, 1) ** 0.8 * (1 + shaken(self.x, 6.0, 2) * 0.09 + shaken(self.x, 1.7, 3) * 0.035)
		self.back = away ** 2 * 5.0 + shaken(self.x, 9.0, 4) * 0.7
		# (how much farther the lip is thrown here than there)
		self.thrown = shaken(self.x, 2.6, 5) * 0.75 + shaken(self.x, 0.9, 6) * 0.45

	def lines(self, moments, rows, lip=None):
		"""Points (row, column, 3) down a cut through the wave, the moments mixed as each place along it has them"""
		cuts = np.stack([smoothed(keys, rows) for keys in moments])
		first = np.clip(self.when.astype(int), 0, 1)
		share = (self.when - first)[None, :, None]
		line = cuts[first].transpose(1, 0, 2) * (1 - share) + cuts[first + 1].transpose(1, 0, 2) * share
		if lip is not None:
			near = np.exp(-((np.linspace(0, len(moments[0]) - 1, rows) - lip) / 0.75) ** 2)[:, None]
			much = near * self.thrown[None] * np.clip(self.when, 0.25, 1.4)[None]
			line[:, :, 0] -= much * 0.8
			line[:, :, 1] -= much * 0.45
		points = np.empty((rows, COLUMNS + 1, 3))
		points[:, :, 0] = self.x[None]
		points[:, :, 1] = line[:, :, 0] * np.maximum(self.high, 0.02)[None] ** 0.7 + self.back[None]
		points[:, :, 2] = SUNK + (line[:, :, 1] - SUNK) * self.high[None]
		return points


def sheet(points, foam, light, outward=True):
	"""A skin over rows of points. What the paint asks: how far down it and along it a point lies, its light and its foam"""
	rows, across = points.shape[:2]
	down = np.concatenate([np.zeros((1, across)), np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=2), 0)])
	lies = np.stack([down, points[:, :, 0], np.broadcast_to(np.asarray(light).reshape(rows, -1), (rows, across))], 2)
	faces = []
	for i in range(rows - 1):
		for j in range(across - 1):
			a = i * across + j
			face = (a, a + across, a + across + 1, a + 1)
			faces.append(face if outward else face[::-1])
	return Shape(points, faces, lies, np.broadcast_to(np.asarray(foam).reshape(rows, -1), (rows, across)).ravel(), sharp=180)


def fluted(points, much):
	"""Drawn up into long furrows, as water is that is sucked up a wave: they run down it and wander"""
	rows, across = points.shape[:2]
	out = points.copy()
	for i in range(rows):
		for j in range(across):
			x, y, z = points[i, j]
			furrow = noise.noise(Vector((x * 0.75 + math.sin(i * 0.35) * 0.35, i * 0.11, 3.1))) + 0.5 * noise.noise(Vector((x * 1.9, i * 0.2, 8.2)))
			out[i, j, 1] -= furrow * much[i] * min(max(z + 0.6, 0) / 2.5, 1)
	return out


def breaker(name):
	moment = ('breaker_rise', 'breaker_curl', 'breaker_fall').index(name)
	made = Thing(name, stands=False, foot=FOOT, reach=1.4, picture=2048, shine=0.075, cloth_shine=0.045)
	r = random.Random('breaker')
	wave = Wave(moment)
	broken = (-0.04, 0.0, 0.18)[moment]

	rows = 19
	front = wave.lines(FRONT, rows, lip=2)
	along = lambda keys, count: smoothed(np.array(keys)[:, None], count)[:, 0]
	front = fluted(front, along((0, 0.05, 0.1, 0.2, 0.5, 0.65, 0.6, 0.3, 0), rows))
	patches = 1 + shaken(wave.x, 3.0, 7)[None] * 0.22
	made.add(sheet(front, (along(FOAM_FRONT, rows) + broken)[:, None] * patches, along(LIGHT_FRONT, rows)[:, None]), WATER)
	back = wave.lines(BACK, 6)
	back[0] = front[0]
	made.add(sheet(back, (along(FOAM_BACK, 6) + broken)[:, None] * patches, along(LIGHT_BACK, 6)[:, None], outward=False), WATER, fine=0.45)

	# (the lip goes on as rags of white water, thrown forward and falling)
	tip = front[np.argmax(np.linspace(0, len(FRONT[0]) - 1, rows) >= 2)]
	reach = np.clip(1.0 + shaken(wave.x, 1.5, 8) * 0.7 + shaken(wave.x, 4.0, 9) * 0.5, 0.25, 2.4) * wave.high * (0.55, 1.0, 1.2)[moment]
	rags = []
	for t in (0, 0.5, 1.0):
		forward = 0.12 - reach * t * (1.0, 0.75, 0.35)[moment]
		falls = 0.12 - reach * t * t * (0.35, 0.9, 1.3)[moment]
		rags.append(tip + np.stack([shaken(wave.x, 1.1, 10) * 0.25 * t, forward, falls], 1))
	rags = np.stack(rags)
	made.add(sheet(rags, np.array([1.05, 0.62, 0.12])[:, None], 0.9 * np.ones((3, 1))), SPUME)
	skirt(made, wave, front, moment)
	drops(made, r, wave, tip, moment)
	return made


def skirt(made, wave, front, moment):
	"""Broken foam before the foot: a lace of it lying on the water, and heaps where the lip has come down"""
	foot = front[-3]
	low = np.clip(wave.high * 1.6, 0, 1)
	lace = []
	for k, t in enumerate(np.linspace(0, 1, 5)):
		out = (3.4 + shaken(wave.x, 3.5, 11) * 1.5 + shaken(wave.x, 1.2, 12) * 0.6) * (1.0, 1.15, 1.5)[moment]
		z = 0.55 - 0.45 * t + shaken(wave.x, 1.3, 13 + k) * 0.16
		lace.append(np.stack([wave.x, foot[:, 1] + 1.0 - (out + 1.0) * t, SUNK + (z - SUNK) * low], 1))
	made.add(sheet(np.array(lace)[:, ::2], np.array([1.1, 0.95, 0.72, 0.5, 0.1])[:, None], np.zeros((5, 1))), SPUME)
	r = random.Random('heaps')
	for k in range((10, 14, 20)[moment]):
		j = int(r.triangular(8, COLUMNS - 8, COLUMNS / 2))
		size = r.uniform(0.35, 0.75) * (0.8, 1.0, 1.7)[moment] * max(wave.high[j], 0.3)
		y = foot[j, 1] - r.uniform(0.2, (1.5, 2.0, 3.2)[moment])
		heap = ball((size * r.uniform(1.6, 2.8), size * 1.2, size * r.uniform(0.55, 0.9)), 2, lumps=0.55, seed=k).turn(0, 0, r.uniform(-25, 25))
		heap = lighter(heap, 110)
		heap.sharp = 180
		made.add(heap.move(foot[j, 0] + r.uniform(-0.3, 0.3), y, 0.05), FROTH)


def drops(made, r, wave, tip, moment):
	"""Water torn off the lip, each piece drawn out the way it flies"""
	for k in range((50, 85, 70)[moment]):
		j = int(r.triangular(6, COLUMNS - 6, COLUMNS / 2))
		if wave.high[j] < 0.35:
			continue
		size = 0.02 + 0.05 * r.random() ** 2
		flies = r.random() ** 1.4
		x = tip[j, 0] + r.uniform(-0.6, 0.6)
		y = tip[j, 1] - 0.3 - flies * (1.8, 3.4, 3.2)[moment]
		z = tip[j, 2] + r.uniform(0.2, 1.7) - flies * (0.6, 2.4, 1.6)[moment]
		drop = ball((size, size * r.uniform(1.8, 4.5), size), 0).turn(r.uniform(-10, 60), 0, r.uniform(-25, 25))
		drop.sharp = 180
		made.add(drop.move(x, y, max(z, 0.4)), FROTH, fine=0.8)


THINGS = {'breaker_curl': breaker, 'breaker_rise': breaker, 'breaker_fall': breaker}
