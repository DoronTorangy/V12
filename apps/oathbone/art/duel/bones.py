"""
Skulls, bones, ribs and helmets: what the feet of a duel plough through. Those that are kicked about hang on a joint in their middle, so that they
turn every way (`src/cinematics/kit/loose.ts`); the others lie half in the mud, and `strew_…` is a whole floor of them in one model

  blender --background --factory-startup --python apps/oathbone/art/duel/bones.py -- <name… | all>
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True

from gltf import euler, still
from litter import set_down
from shapes import ball, both, chain, less, mirrored, rod, skinned
from stuffs import bone, iron, leather, tooth
from wet import clear, make

# ---- the skull: metres of the folk's own size, its face to -y, its teeth just over 0


def cranium(p):
	q = mirrored(p)
	d = ball(q, (0, 0.020, 0.150), (0.078, 0.098, 0.076))
	d = both(d, ball(q, (0, 0.058, 0.138), (0.068, 0.062, 0.058)), 0.03)
	d = both(d, ball(q, (0, -0.045, 0.145), (0.062, 0.046, 0.055)), 0.03)
	# the brow, the bones of the cheek and their arch, the upper jaw
	d = both(d, chain(q, [(0, -0.088, 0.113), (0.026, -0.090, 0.119), (0.052, -0.070, 0.112)], [0.010, 0.012, 0.010]), 0.014)
	d = both(d, chain(q, [(0.056, -0.064, 0.108), (0.054, -0.070, 0.082), (0.036, -0.082, 0.068)], [0.009, 0.013, 0.012]), 0.012)
	d = both(d, chain(q, [(0.056, -0.064, 0.082), (0.072, -0.030, 0.086), (0.070, 0.012, 0.094)], [0.010, 0.0062, 0.007]), 0.010)
	d = both(d, ball(q, (0, -0.072, 0.060), (0.035, 0.030, 0.034)), 0.016)
	d = both(d, chain(q, [(0, -0.094, 0.104), (0, -0.102, 0.090)], [0.009, 0.006]), 0.008)
	d = both(d, chain(q, [(0.062, 0.016, 0.092), (0.058, 0.024, 0.062)], [0.014, 0.007]), 0.012)
	# hollow under it, at the temples, where the eyes and the nose were
	d = less(d, ball(q, (0, 0.0, 0.040), (0.040, 0.052, 0.034)), 0.012)
	d = less(d, ball(q, (0.094, -0.040, 0.128), (0.024, 0.036, 0.032)), 0.014)
	d = less(d, ball(q, (0.068, -0.046, 0.080), (0.010, 0.026, 0.030)), 0.010)
	# (a wall behind the eyes: nobody looks through a skull)
	d = both(d, ball(q, (0.030, -0.040, 0.094), (0.036, 0.020, 0.030)), 0.008)
	d = less(d, both(ball(q, (0.030, -0.094, 0.095), (0.0205, 0.032, 0.0175)), ball(q, (0.027, -0.068, 0.094), (0.013, 0.012, 0.012)), 0.010), 0.005)
	d = less(d, both(ball(q, (0.0065, -0.104, 0.070), (0.0075, 0.028, 0.010)), ball(q, (0, -0.104, 0.082), (0.0055, 0.022, 0.014)), 0.006), 0.003)
	return less(d, ball(q, (0.020, -0.103, 0.057), (0.016, 0.006, 0.006)), 0.008)


def broken(p):
	"""One whose crown somebody broke in"""
	hole = both(ball(p, (0.050, 0.010, 0.215), (0.036, 0.042, 0.040)), both(ball(p, (0.022, 0.036, 0.232), (0.026, 0.020, 0.026)), ball(p, (0.074, -0.020, 0.196), (0.024, 0.016, 0.020)), 0.004), 0.004)
	return np.maximum(less(cranium(p), hole, 0.002), -ball(p, (0, 0.020, 0.150), (0.071, 0.092, 0.069)))


def jawbone(p):
	q = mirrored(p)
	d = chain(q, [(0, -0.094, 0.010), (0.022, -0.088, 0.010), (0.046, -0.044, 0.014), (0.060, 0.002, 0.026), (0.064, 0.012, 0.066), (0.066, 0.008, 0.086)], [0.0125, 0.0125, 0.0105, 0.0105, 0.0075, 0.0075], 0.008)
	d = both(d, chain(q, [(0.061, -0.006, 0.030), (0.063, -0.014, 0.076)], [0.0085, 0.0050], 0.004), 0.010)
	d = both(d, chain(q, [(0, -0.093, 0.018), (0.024, -0.084, 0.020), (0.040, -0.050, 0.024)], [0.009, 0.009, 0.008]), 0.008)
	return both(d, ball(q, (0.008, -0.101, 0.004), (0.012, 0.009, 0.008)), 0.008)


def teeth(high, missing=()):
	"""A row of them along the jaw: `high` the height of the gum, below 0 for the lower row"""
	arc = [(-1.15 + 2.3 * i / 11) for i in range(12)]
	long = 0.0155 if high > 0 else -0.0135
	base = 0.044 if high > 0 else 0.024

	def shape(p):
		out = np.full(p.shape[:-1], 1.0)
		for i, angle in enumerate(arc):
			if i in missing:
				continue
			wide = 0.0052 if abs(angle) < 0.5 else 0.0060 if abs(angle) < 0.75 else 0.0072
			x, y = np.sin(angle) * 0.0335, -0.066 - np.cos(angle) * 0.0305 + abs(angle) * 0.004
			top, tip = np.array([x, y, base]), np.array([x * 0.985, y + 0.002, base - long * (1.1 if 0.55 < abs(angle) < 0.75 else 1)])
			out = np.minimum(out, rod(p, top, tip, wide * 0.88, wide * 0.74))
		return out

	return shape


def skull(kind=1, triangles=3600):
	gaps = {1: (2, 7), 2: (0, 3, 4, 9, 10), 3: (6,)}[kind]
	box = ((-0.095, -0.125, 0.025), (0.095, 0.135, 0.24))
	parts = [skinned(broken if kind == 2 else cranium, *box, 0.0030, int(triangles * (0.66 if kind == 2 else 0.6)), bone), skinned(teeth(1, gaps), (-0.05, -0.12, 0.015), (0.05, -0.03, 0.06), 0.0018, int(triangles * 0.14), tooth)]
	if kind != 2:
		jaw = [skinned(jawbone, (-0.085, -0.12, -0.02), (0.085, 0.035, 0.105), 0.0030, int(triangles * 0.18), bone), skinned(teeth(-1, (4, 8)), (-0.05, -0.12, 0.008), (0.05, -0.03, 0.05), 0.0018, int(triangles * 0.12), tooth)]
		# (it hangs a little open)
		turn = np.eye(4)
		turn[:3, :3] = euler((11, 0, 0))
		hinge = np.array([0, 0.086, -0.008])
		turn[:3, 3] = hinge - turn[:3, :3] @ hinge
		parts += [piece.by(turn) for piece in jaw]
	return parts


# ---- the long bones


def femur(p):
	d = chain(p, [(0, 0, -0.20), (0.010, 0, 0.0), (0, 0, 0.19)], [0.0150, 0.0125, 0.0160], 0.002)
	d = both(d, ball(p, (0.034, 0, 0.222), 0.024), 0.016)
	d = both(d, ball(p, (-0.014, 0, 0.206), (0.018, 0.017, 0.024)), 0.014)
	d = both(d, ball(p, (0.020, 0.004, -0.216), (0.019, 0.025, 0.021)), 0.014)
	d = both(d, ball(p, (-0.020, 0.004, -0.216), (0.019, 0.025, 0.021)), 0.014)
	return less(d, ball(p, (0, 0.026, -0.226), (0.008, 0.020, 0.018)), 0.006)


def snapped(p):
	"""Half of one, its end split"""
	return less(femur(p), both(ball(p, (0.012, 0.004, 0.085), (0.030, 0.030, 0.075)), ball(p, (0.0, -0.012, 0.004), (0.008, 0.010, 0.040)), 0.002), 0.0015)


def shin(p):
	d = chain(p, [(0, 0, -0.19), (0.004, 0, 0.0), (0, 0, 0.17)], [0.0110, 0.0105, 0.0150], 0.002)
	d = both(d, ball(p, (0, 0, 0.190), (0.030, 0.022, 0.018)), 0.014)
	return both(d, ball(p, (0.004, 0, -0.200), (0.019, 0.017, 0.015)), 0.012)


# ---- the ribs, on their back; a spine of a man's


def ribs(p):
	q = mirrored(p)
	d = np.full(p.shape[:-1], 1.0)
	for k in range(11):
		y = -0.21 + k * 0.042
		d = np.minimum(d, both(ball(q, (0, y, 0.030), (0.021, 0.017, 0.019)), rod(q, (0, y, 0.020), (0, y + 0.004, -0.004), 0.007, 0.004), 0.008))
	for k in range(9):
		y, wide = -0.19 + k * 0.042, 0.108 + 0.034 * np.sin(np.pi * (k + 1.2) / 10.5)
		high = 0.17 + 0.035 * np.sin(np.pi * (k + 1) / 10)
		fall = 0.030 + 0.006 * k
		points = [(0.012, y, 0.034), (wide * 0.62, y + 0.010, 0.022), (wide, y + fall * 0.4, high * 0.48), (wide * 0.86, y + fall * 0.8, high * 0.86), (wide * 0.40, y + fall, high * 1.0), (0.018, y + fall * 0.8, high * 1.02)]
		if k in (2, 6):
			points = points[:4]
		d = np.minimum(d, chain(q, bent(points), [0.0085 - 0.0036 * t for t in np.linspace(0, 1, 16)], 0.004))
	return np.minimum(d, both(rod(p, (0, -0.15, 0.19), (0, 0.02, 0.212), 0.012, 0.010), rod(p, (0, 0.02, 0.212), (0, 0.08, 0.21), 0.009, 0.005), 0.01))


def bent(points, count=16):
	"""A line of points as a curve through them"""
	points = np.asarray(points, float)
	wide = np.concatenate([[2 * points[0] - points[1]], points, [2 * points[-1] - points[-2]]])
	out = []
	for t in np.linspace(0, len(points) - 1 - 1e-6, count):
		i, f = int(t), t - int(t)
		a, b, c, d = wide[i:i + 4]
		out.append(0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3))
	return out


# ---- helmets: a shell of iron, its rim, what is riveted on


def helm(p):
	"""A round one with a guard for the nose, struck in on one side"""
	outer = ball(p, (0, 0, 0.0), (0.118, 0.136, 0.150))
	dent = ball(p, (0.120, -0.040, 0.100), (0.052, 0.060, 0.050))
	d = np.maximum(np.maximum(less(outer, dent, 0.014), -less(ball(p, (0, 0, -0.004), (0.111, 0.129, 0.143)), ball(p, (0.114, -0.038, 0.098), (0.054, 0.062, 0.052)), 0.014)), -p[..., 2])
	flat = np.linalg.norm(p[..., :2] / np.array([0.118, 0.136]), axis=-1)
	rim = np.maximum(np.abs((flat - 1.01) * 0.126) - 0.007, np.abs(p[..., 2] - 0.010) - 0.011)
	d = both(d, rim, 0.004)
	d = both(d, np.maximum(np.maximum(np.abs(p[..., 0]) - 0.011, np.abs(outer) - 0.011), -p[..., 2]), 0.004)
	guard = np.maximum(np.maximum(np.abs(p[..., 0]) - 0.012 - 0.05 * np.maximum(0, -p[..., 2] - 0.02), np.abs(p[..., 1] + 0.137) - 0.004), np.maximum(p[..., 2] - 0.02, -p[..., 2] - 0.085))
	for k in range(10):
		angle = (k + 0.5) * np.pi / 5
		d = both(d, ball(p, (np.sin(angle) * 0.126, np.cos(angle) * 0.144, 0.010), 0.0055), 0.002)
	return both(d, guard, 0.005)


def pot(p):
	"""A tall one that covered the face: a slit to see by, its crown stove in"""
	r = np.hypot(p[..., 0] / 0.96, p[..., 1] / 1.08)
	wide = 0.118 - 0.020 * np.clip((p[..., 2] - 0.05) / 0.20, 0, 1) ** 2
	out = np.maximum(np.maximum(r - wide, p[..., 2] - 0.235 + 0.35 * r ** 1.5 * 2), -p[..., 2])
	out = less(out, ball(p, (0.03, 0.05, 0.262), (0.060, 0.055, 0.050)), 0.012)
	d = np.maximum(out, -np.maximum(r - wide + 0.007, p[..., 2] - 0.226 + 0.35 * r ** 1.5 * 2 + 0.004))
	face = p[..., 1] < 0
	slit = np.maximum(np.maximum(np.abs(p[..., 2] - 0.150) - 0.0065, np.abs(p[..., 0]) - 0.074), np.where(face, -1, 1))
	d = np.maximum(d, -np.maximum(slit, 0.008 - np.abs(p[..., 0])))
	for x, z in [(sx * (0.026 + 0.018 * i), 0.060 + 0.022 * j) for sx in (-1, 1) for i in range(3) for j in range(3)]:
		d = np.where(face, np.maximum(d, 0.0045 - np.hypot(p[..., 0] - x, p[..., 2] - z)), d)
	band = np.maximum(np.abs(r - wide - 0.002) - 0.005, np.minimum(np.abs(p[..., 2] - 0.150) - 0.0165, np.abs(p[..., 2] - 0.012) - 0.012))
	band = np.maximum(band, np.where(face, 0.0085 - np.abs(p[..., 2] - 0.150), -1))
	cross = np.maximum(np.maximum(np.abs(p[..., 0]) - 0.012, np.abs(r - wide - 0.002) - 0.005), np.maximum(np.maximum(p[..., 1], -p[..., 2]), p[..., 2] - 0.19))
	return both(np.minimum(d, band), cross, 0.003)


# ---- what is written


def by_middle(pieces, turn=(0, 0, 0)):
	"""Turned, and its middle at 0: what it rolls about"""
	matrix = np.eye(4)
	matrix[:3, :3] = euler(turn)
	pieces = [piece.by(matrix) for piece in pieces]
	points = np.concatenate([piece.points for piece in pieces])
	middle = (points.min(0) + points.max(0)) / 2
	for piece in pieces:
		piece.points = piece.points - middle
	return pieces


def laid(pieces, at, turn, sunk=0.03, size=1.0):
	"""Set down on the ground some way or other, a part of it under"""
	matrix = np.eye(4)
	matrix[:3, :3] = euler(turn) * size
	pieces = [piece.by(matrix) for piece in pieces]
	low = min(piece.points[:, 1].min() for piece in pieces)
	for piece in pieces:
		piece.points = piece.points + [at[0], -low - sunk, at[1]]
	return pieces


ALONG = (90, 0, 0)
LONG = ((-0.055, -0.045, -0.245), (0.065, 0.045, 0.255))
RIBS = ((-0.16, -0.24, -0.015), (0.16, 0.26, 0.235))


def long_bone(shape, triangles=700):
	return skinned(shape, *LONG, 0.0032, triangles, bone)


def ribcage(triangles=5200):
	return skinned(ribs, *RIBS, 0.0030, triangles, bone)


def strew(kind):
	"""A floor of what is left of people, some 2.2 m across: thick in the middle, thin at its edge, nothing in it over a hand high"""
	r = np.random.default_rng(kind * 17)
	pools = {'skulls': [skull(1, 1300), skull(2, 1100)], 'bones': [[long_bone(shape, 340)] for shape in (femur, shin, snapped)], 'ribs': [[ribcage(1900)]], 'gear': [still(name) for name in ('horn_cleaver', 'shoal_blade')]}
	plan = {1: (13, 58, 2, 1), 2: (8, 74, 2, 0), 3: (18, 44, 1, 2)}[kind]
	out = []
	for (what, pool), count in zip(pools.items(), plan):
		for i in range(count):
			angle, far = r.uniform(0, 2 * np.pi), 1.15 * np.sqrt(r.uniform(0, 1)) * (0.85 if what in ('ribs', 'gear') else 1)
			at = (np.cos(angle) * far, np.sin(angle) * far)
			one = pool[i % len(pool)]
			if what == 'skulls':
				out += laid(one, at, (r.uniform(-70, 60), r.uniform(0, 360), r.uniform(-80, 80)), r.uniform(0.05, 0.17), 1.2)
			elif what == 'bones':
				out += laid(one, at, (r.uniform(-9, 9), r.uniform(0, 360), 90 + r.uniform(-9, 9)), r.uniform(0.0, 0.045), 1.25)
			elif what == 'ribs':
				out += laid(one, at, (r.uniform(-14, 14), r.uniform(0, 360), r.uniform(-25, 25)), r.uniform(0.05, 0.12), 1.25)
			else:
				out += laid(set_down(one, False, False), at, (r.uniform(-7, 7), r.uniform(0, 360), r.uniform(-7, 7)), 0.03)
	return out


THINGS = {
	'skull_1': lambda: (by_middle(skull(1)), {'size': 512, 'joint': True, 'most': 4000, 'mud': 0.7, 'blood': 0.25, 'dark': 0.56, 'reach': 0.05}),
	'skull_2': lambda: (by_middle(skull(2)), {'size': 512, 'joint': True, 'most': 4000, 'mud': 0.85, 'blood': 0.4, 'dark': 0.64, 'reach': 0.05}),
	'skull_3': lambda: (by_middle(skull(3)), {'size': 512, 'joint': True, 'most': 4000, 'mud': 1.0, 'blood': 0.5, 'dark': 0.72, 'reach': 0.05}),
	'bone_1': lambda: (by_middle([long_bone(femur)], ALONG), {'size': 256, 'joint': True, 'mud': 0.7, 'blood': 0.3, 'dark': 0.58, 'reach': 0.02}),
	'bone_2': lambda: (by_middle([long_bone(snapped)], ALONG), {'size': 256, 'joint': True, 'mud': 0.8, 'blood': 0.6, 'dark': 0.62, 'reach': 0.02}),
	'bone_3': lambda: (by_middle([long_bone(shin)], ALONG), {'size': 256, 'joint': True, 'mud': 0.9, 'blood': 0.3, 'dark': 0.70, 'reach': 0.02}),
	'helmet_1': lambda: (by_middle([skinned(helm, (-0.14, -0.16, -0.10), (0.14, 0.16, 0.165), 0.0030, 3600, iron)]), {'size': 512, 'joint': True, 'mud': 0.6, 'blood': 0.45, 'dark': 0.1, 'reach': 0.05}),
	'helmet_2': lambda: (by_middle([skinned(pot, (-0.14, -0.15, -0.02), (0.14, 0.15, 0.25), 0.0030, 4000, iron)]), {'size': 512, 'joint': True, 'mud': 0.6, 'blood': 0.5, 'dark': 0.1, 'reach': 0.05}),
	'ribs_1': lambda: (laid([ribcage()], (0, 0), (0, 0, 8), 0.03, 1.3), {'size': 1024, 'mud': 0.9, 'blood': 0.6, 'dark': 0.62, 'reach': 0.12}),
	'strew_1': lambda: (strew(1), {'size': 1024, 'most': 32000, 'mud': 1.15, 'blood': 0.45, 'dark': 0.66, 'reach': 0.1}),
	'strew_2': lambda: (strew(2), {'size': 1024, 'most': 32000, 'mud': 1.15, 'blood': 0.35, 'dark': 0.70, 'reach': 0.1}),
	'strew_3': lambda: (strew(3), {'size': 1024, 'most': 32000, 'mud': 1.15, 'blood': 0.55, 'dark': 0.64, 'reach': 0.1})
}

if __name__ == '__main__':
	asked = sys.argv[sys.argv.index('--') + 1:]
	for i, (name, maker) in enumerate(THINGS.items()):
		if name in asked or 'all' in asked:
			clear()
			pieces, how = maker()
			make(name, pieces, seed=i + 70, ground=not how.get('joint'), **how)
