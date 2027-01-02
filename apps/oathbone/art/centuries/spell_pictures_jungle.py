"""
The pictures the jungle heroes' abilities are made of (`src/centuries/look/fx/jungle*.ts`), beside those everybody uses (`spell_pictures.py`): Bram's
antlers and moss, a quill of Ashka's, her bird and burning ground, Vesh's six eyes, Ghesh's brambles and scythe, and what Mother Rend carries.

    /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python spell_pictures_jungle.py             all of them
    … --python spell_pictures_jungle.py -- moss ribs                                                                                those named

They go to `public/textures/centuries/fx`, a square of 256 each, in greys that the effect colours (the moss alone has its own). Along a band is right,
from its near edge to its far one is up; the alpha is also the order in which it is eaten away.
"""
import math
import os
import sys

asked = sys.argv[sys.argv.index('--') + 1 :] if '--' in sys.argv else []
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../../../packages/folk/art'))
# (the folk's own are not painted again: none of them has this name)
sys.argv = [sys.argv[0], '--', 'none of them']
import numpy as np
import spells
from spells import P, TURN, cells, cloud, curl, line, lit_from_above, segment, step

spells.OUT = os.path.join(HERE, '../../public/textures/centuries/fx')


class Relief:
	"""Round things laid one over another: how high each place is"""

	def __init__(self):
		self.height = np.zeros_like(P.x)

	def limb(self, x, y, way, wide, thin, over=0.0):
		"""A round limb through points, `wide` at its foot and `thin` at its end, `over` what lies there already"""
		many = len(way) - 1
		for i, ((ax, ay), (bx, by)) in enumerate(zip(way, way[1:])):
			d, along = segment(x, y, ax, ay, bx, by)
			width = np.maximum(wide + (thin - wide) * (i + along) / many, 1e-3)
			round_ = np.sqrt(np.clip(1 - (d / width) ** 2, 0, 1))
			self.height = np.maximum(self.height, np.where(round_ > 0, round_ * (0.35 + width * 3) + over, 0))

	def painted(self, rough=0.2, seed=900, strength=1.3):
		inside = step(0.0, 0.14, self.height)
		grain = cloud(P.u, P.v, 20, 20, seed, 3)
		light = lit_from_above(np.clip(self.height, 0, 1.5), strength)
		return np.clip(0.12 + 1.0 * light * (1 - rough + rough * grain) + 0.22 * np.clip(self.height, 0, 1), 0, 1), inside


# ---- Bram


def antlers():
	"""A great pair of antlers, as they stand on his head"""
	made = Relief()
	x, y = np.abs(P.x), P.y
	beam = curl([(0.07, -0.82), (0.2, -0.5), (0.5, -0.28), (0.76, 0.1), (0.74, 0.5), (0.56, 0.84)], 8)
	made.limb(x, y, beam, 0.085, 0.02)
	for way, size in (
		([(0.17, -0.55), (0.3, -0.3), (0.24, 0.02)], 0.055),
		([(0.42, -0.34), (0.46, 0.0), (0.33, 0.38)], 0.06),
		([(0.68, -0.05), (0.6, 0.25), (0.44, 0.62)], 0.055),
		([(0.72, 0.02), (0.9, 0.18), (0.95, 0.44)], 0.05),
		([(0.76, 0.36), (0.88, 0.55), (0.86, 0.8)], 0.042),
	):
		made.limb(x, y, curl(way, 7), size, 0.012)
	return made.painted(0.25, 901)


def moss():
	"""Moss that has grown round a stamp: clumps with light on them, thinner to its torn edge, small pale bells in it"""
	edge = 0.93 - 0.13 * cloud(P.a / TURN + 0.5, P.r * 0, 13, 1, 911, 3)
	near, second, name = cells(P.u, P.v, 15, 15, 912)
	small, _, tone = cells(P.u, P.v, 40, 40, 913)
	lumps = np.sqrt(np.clip(1 - (near / 0.78) ** 2, 0, 1)) * 0.7 + np.sqrt(np.clip(1 - (small / 0.8) ** 2, 0, 1)) * 0.3
	light = 0.5 + (lit_from_above(lumps, 0.3) - 0.5) * 0.8
	# (each clump ends where it ends: the edge is round clumps, and not a line)
	ragged = P.r + 0.11 * near + 0.05 * (small - 0.4)
	inside = step(edge + 0.03, edge - 0.03, ragged)
	thin = step(0.16, 0.5, cloud(P.u, P.v, 6, 6, 914, 3) + 0.5 * (1 - P.r))
	dark, mid, lit = np.array([0.13, 0.27, 0.09]), np.array([0.30, 0.52, 0.16]), np.array([0.66, 0.84, 0.34])
	value = np.clip(light * 1.1 + 0.22 * (name - 0.5) + 0.16 * (tone - 0.5) - 0.1, 0, 1)[..., None]
	color = np.where(value < 0.5, dark + (mid - dark) * value * 2, mid + (lit - mid) * (value * 2 - 1))
	bloom, _, kind = cells(P.u, P.v, 11, 11, 915)
	bell = step(0.2, 0.12, bloom) * (kind > 0.62)
	color = color * (1 - bell[..., None]) + np.array([1.0, 0.98, 0.8]) * bell[..., None]
	return np.clip(color, 0, 1), inside * np.clip(0.35 + 0.75 * (1 - P.r) + 0.2 * thin, 0, 1) ** 0.6


# ---- Ashka


def quill():
	"""A burning feather on its way: its point ahead (right), its vane torn, hot along its shaft"""
	along = np.clip((P.x + 0.95) / 1.9, 0, 1)
	bend = P.y - 0.05 * np.sin(along * math.pi)
	wide = 0.42 * np.sin(np.clip(along * 1.06, 0, 1) * math.pi) ** 0.6 * (1.1 - 0.55 * along)
	across = np.abs(bend) / np.maximum(wide, 1e-3)
	barbs = 0.5 + 0.5 * np.sin((P.x * 1.0 + np.abs(bend) * 1.5) * 58)
	torn = cloud(P.x * 0.5 + np.abs(bend) * 0.75, P.v * 0 + (bend > 0) * 0.5, 19, 2, 921, 2)
	vane = step(1, 0.86, across) * step(0.3, 0.42, torn + 0.5 * (1 - across)) * (along > 0) * (along < 1)
	shaft = step(0.045, 0.015, np.abs(bend)) * step(0, 0.04, along) * step(1, 0.97, along)
	hot = np.clip(1 - across, 0, 1) ** 1.4
	return np.clip(0.4 + 0.25 * barbs + 0.45 * hot + 0.5 * shaft, 0, 1), np.clip(vane * (0.55 + 0.2 * barbs + 0.3 * hot) + shaft, 0, 1)


def blaze():
	"""Ground that burns, seen from over it: tongues that turn and run together, the ground between them, its edge all tongues"""
	# (pushed about by clouds, and wound a little round the middle)
	wx, wy = cloud(P.u, P.v, 4, 4, 981, 3) - 0.5, cloud(P.u, P.v, 4, 4, 982, 3) - 0.5
	turn = 1.1 * (1 - np.clip(P.r, 0, 1)) + 0.5
	x = P.x * np.cos(turn) - P.y * np.sin(turn)
	y = P.x * np.sin(turn) + P.y * np.cos(turn)
	u, v = (x + 1) / 2 + 0.22 * wx, (y + 1) / 2 + 0.22 * wy
	first, second, _ = cells(u, v, 7, 7, 983)
	small, next_, _ = cells(u + 0.05 * wy, v + 0.05 * wx, 15, 15, 984)
	tongues = np.clip(line(second - first, 0.2) + 0.5 * line(next_ - small, 0.16), 0, 1)
	tongues = np.clip(tongues * (0.45 + 0.9 * cloud(u, v, 6, 6, 985, 3)), 0, 1)
	edge = 0.97 - 0.16 * cloud(P.a / TURN + 0.5, P.r * 0, 26, 1, 986, 2)
	inside = step(edge + 0.015, edge - 0.05, P.r)
	rim = line(P.r - edge + 0.06, 0.05)
	heat = np.clip(tongues + 0.7 * rim, 0, 1)
	return np.clip(0.2 + 0.95 * heat, 0, 1), inside * np.clip(0.2 + 0.95 * heat, 0, 1)


def phoenix():
	"""What she is under her coat: the bird, its wings thrown open, its tail of long plumes"""
	x, y = np.abs(P.x) * 1.34, P.y * 1.34 + 0.16
	value, alpha = np.zeros_like(x), np.zeros_like(x)

	def plume(way, wide, bright):
		nonlocal value, alpha
		most, far = np.zeros_like(x), np.zeros_like(x)
		many = len(way) - 1
		for i, ((ax, ay), (bx, by)) in enumerate(zip(way, way[1:])):
			d, along = segment(x, y, ax, ay, bx, by)
			at = (i + along) / many
			width = wide * np.sin(np.clip(0.14 + 0.86 * at, 0, 1) * math.pi) ** 0.55 * (1 - 0.35 * at) + 1e-3
			here = np.clip(1 - d / width, 0, 1)
			far = np.where(here > most, at, far)
			most = np.maximum(most, here)
		inside = step(0.0, 0.25, most)
		shade = bright * (0.5 + 0.5 * most**0.7) * (1.05 - 0.4 * far)
		value = np.where(inside > 0.5, shade, value)
		alpha = np.maximum(alpha * (1 - inside), inside * (1 - 0.55 * far))

	bone = curl([(0.05, 0.02), (0.26, 0.3), (0.52, 0.42), (0.76, 0.34)], 12)
	for row, size, bright in ((0, 1.0, 0.72), (1, 0.66, 0.86), (2, 0.4, 1.0)):
		for i in range(11, -1, -1):
			at = i / 11
			bx, by = bone[int(at * (len(bone) - 1))]
			# (from straight down at the body to up and out at the tip)
			turn = -1.75 + 2.75 * at**1.1
			long = size * (0.36 + 0.34 * math.sin(at * 2.4))
			tip = (bx + math.cos(turn) * long, by + math.sin(turn) * long)
			bend = (bx + math.cos(turn - 0.16) * long * 0.55, by + math.sin(turn - 0.16) * long * 0.55)
			plume(curl([(bx, by), bend, tip], 4), 0.06 + 0.015 * row, bright * (0.9 + 0.1 * (i % 2)))
	for out, down in ((0.34, -0.72), (0.18, -0.88), (0.0, -0.96)):
		plume(curl([(0.02, -0.15), (out * 0.35, down * 0.55), (out, down)], 5), 0.065, 0.9)
	plume([(0, -0.3), (0, 0.0), (0, 0.3)], 0.13, 1.0)
	plume(curl([(0, 0.2), (0.0, 0.4), (0.0, 0.56)], 4), 0.07, 1.0)
	return np.clip(value, 0, 1), np.clip(alpha, 0, 1)


# ---- Vesh


def six_eyes():
	"""Six eyes, in pairs: the great ones under, two smaller pairs over them"""
	d = np.ones_like(P.x) * 9
	pupil = np.zeros_like(P.x)
	for x, y, size, lean in ((0.36, -0.28, 0.34, 0.5), (0.62, 0.16, 0.22, 0.75), (0.24, 0.3, 0.17, 0.6)):
		dx, dy = np.abs(P.x) - x, P.y - y
		along, over = dx * math.cos(lean) + dy * math.sin(lean), dy * math.cos(lean) - dx * math.sin(lean)
		lid = np.maximum(np.hypot(along, over - 0.75 * size), np.hypot(along, over + 0.75 * size)) - 1.25 * size
		d = np.minimum(d, lid)
		pupil = np.maximum(pupil, step(0.16 * size, 0.06 * size, np.abs(along)) * step(0.02, -0.02, lid + 0.05))
	return np.clip(0.55 + 0.45 * line(d + 0.05, 0.05) - 0.6 * pupil, 0, 1), np.clip(step(0.02, -0.02, d) + 0.35 * np.exp(-np.clip(d, 0, 9) * 12), 0, 1)


# ---- Ghesh


def brambles():
	"""A hedge of thorn canes: they come up, arch over one another and hang, a thorn at every hand's breadth. It meets itself left and right"""
	random = np.random.default_rng(931)
	made = Relief()

	def everywhere(way, wide, thin, over):
		lowest, highest = min(x for x, _ in way), max(x for x, _ in way)
		for turn in (-1, 0, 1):
			if highest + 0.1 > turn and lowest - 0.1 < turn + 1:
				made.limb(P.u - turn, P.v, way, wide, thin, over)

	for i in range(11):
		foot, lean = (i + 0.5 * random.random()) / 11, (1 if i % 2 else -1) * (0.16 + 0.26 * random.random())
		high = 0.5 + 0.42 * random.random()
		way = curl([(foot, -0.03), (foot + lean * 0.22, high * 0.62), (foot + lean * 0.7, high), (foot + lean * 1.3, high * (0.62 + 0.2 * random.random()))], 6)
		over = 0.3 * random.random()
		everywhere(way, 0.032, 0.01, over)
		for at in range(2, len(way) - 1, 2):
			(ax, ay), (bx, by) = way[at], way[at + 1]
			turn = math.atan2(by - ay, bx - ax) + (1 if (at // 2) % 2 else -1) * 1.15
			size = 0.085 * (1 - 0.45 * at / len(way))
			everywhere([(ax, ay), (ax + math.cos(turn) * size, ay + math.sin(turn) * size)], 0.016, 0.002, over + 0.05)
	# (and low ones across them, so that nothing could go through)
	for i in range(9):
		foot, way_ = (i + random.random()) / 9, 1 if i % 2 else -1
		high = 0.12 + 0.3 * random.random()
		way = curl([(foot, -0.03), (foot + way_ * 0.1, high), (foot + way_ * 0.26, high * 1.15), (foot + way_ * 0.4, -0.03)], 6)
		everywhere(way, 0.03, 0.02, 0.1)
		for at in range(3, len(way) - 2, 3):
			(ax, ay), (bx, by) = way[at], way[at + 1]
			turn = math.atan2(by - ay, bx - ax) + way_ * 1.3
			everywhere([(ax, ay), (ax + math.cos(turn) * 0.08, ay + math.sin(turn) * 0.08)], 0.018, 0.002, 0.15)
	value, inside = made.painted(0.2, 932, 1.5)
	return value, inside * (0.45 + 0.55 * (1 - P.v))


def thornbush():
	"""One bush of thorn canes out of one foot: they fan out, hang over and end inside the picture, so that bushes stand in one another and no edge is seen"""
	random = np.random.default_rng(941)
	made = Relief()
	for i in range(15):
		lean = (i / 14 * 2 - 1) + 0.16 * (random.random() - 0.5)
		high = (0.95 + 0.75 * random.random()) * (1 - 0.42 * abs(lean))
		foot, far = lean * 0.16, lean * 0.62
		way = curl([(foot, -0.9), (foot + far * 0.3, -0.9 + high * 0.6), (foot + far * 0.75, -0.9 + high), (foot + far * 1.25, -0.9 + high * (0.72 + 0.2 * random.random()))], 6)
		over = 0.3 * random.random()
		made.limb(P.x, P.y, way, 0.042, 0.01, over)
		for at in range(3, len(way) - 1, 2):
			(ax, ay), (bx, by) = way[at], way[at + 1]
			turn = math.atan2(by - ay, bx - ax) + (1 if (at // 2) % 2 else -1) * 1.1
			size = 0.13 * (1 - 0.4 * at / len(way))
			made.limb(P.x, P.y, [(ax, ay), (ax + math.cos(turn) * size, ay + math.sin(turn) * size)], 0.026, 0.002, over + 0.05)
	value, inside = made.painted(0.2, 942, 1.5)
	# (dark at its foot, where it goes into the earth)
	return value * (0.45 + 0.55 * step(-0.9, -0.1, P.y)), inside * step(-0.95, -0.78, P.y + 0.06 * cloud(P.u, P.v, 9, 9, 943))


def scythe(way_=1):
	"""One of its two forelegs as it snaps shut: a hooked blade, teeth along its inner edge, its point to the right (`way_` -1: to the left)"""
	made = Relief()
	x = P.x * way_
	way = curl([(-0.93, -0.62), (-0.72, -0.02), (-0.2, 0.42), (0.38, 0.34), (0.93, -0.34)], 9)
	made.limb(x, P.y, way, 0.17, 0.012)
	for at in range(8, len(way) - 5, 3):
		(ax, ay), (bx, by) = way[at], way[at + 1]
		turn = math.atan2(by - ay, bx - ax) - 1.05
		size = 0.3 * (1 - 0.6 * at / len(way))
		made.limb(x, P.y, [(ax, ay), (ax + math.cos(turn) * size, ay + math.sin(turn) * size)], 0.055, 0.004)
	value, inside = made.painted(0.15, 941, 1.1)
	return value, inside * (0.75 + 0.25 * x)


# ---- Mother Rend


def ribs():
	"""A cage of ribs seen from over it, along the way it lies: a back of bones, a pair of ribs off each, bent forward. It goes on and on"""
	made = Relief()
	for i in range(-1, 5):
		at = (i + 0.35) / 4
		made.limb(P.u, P.y, [(at - 0.05, 0), (at + 0.05, 0)], 0.1, 0.085, 0.25)
		for side in (-1, 1):
			way = curl([(at, 0.05 * side), (at + 0.01, 0.45 * side), (at + 0.1, 0.78 * side), (at + 0.24, 0.94 * side)], 7)
			made.limb(P.u, P.y, way, 0.05, 0.012)
	return made.painted(0.25, 951)


def scream():
	"""A scream seen from over it, on its way up the picture: arc behind arc, each shaken to and fro, the first of them sharp. It meets itself left and right"""
	u, v = P.u, P.v
	value, alpha = np.zeros_like(u), np.zeros_like(u)
	for i, at in enumerate((0.9, 0.74, 0.6, 0.48, 0.37, 0.27, 0.18, 0.1)):
		saw = np.abs(((u * (9 + 2 * i) + 0.37 * i) % 1) * 2 - 1) - 0.5
		shaken = (0.055 - 0.004 * i) * saw * (0.4 + 1.2 * cloud(u, v * 0, 6, 1, 971 + i, 2))
		d = v - at - shaken
		thick = 0.034 - 0.0025 * i
		# (sharp ahead, drawn out behind)
		here = np.where(d > 0, step(thick * 0.5, 0, d), np.clip(1 + d / (thick * 2.6), 0, 1) ** 1.3)
		here = here * (1 - 0.075 * i)
		value, alpha = np.maximum(value, here), np.maximum(alpha, here)
	streaks = np.clip(cloud(u, v, 34, 2, 981, 2) * 2 - 0.9, 0, 1) * step(0.95, 0.8, v) * v
	return np.clip(0.35 + 0.65 * value, 0, 1), np.clip(np.maximum(alpha, 0.45 * streaks), 0, 1)


def hands():
	"""Small hands that reach up out of the ground, each with its claws. It meets itself left and right"""
	random = np.random.default_rng(961)
	made = Relief()

	def everywhere(way, wide, thin, over):
		for turn in (-1, 0, 1):
			made.limb(P.u - turn, P.v, way, wide, thin, over)

	for i in range(4):
		x, high, lean = (i + 0.5) / 4 + 0.05 * (random.random() - 0.5), 0.42 + 0.26 * random.random(), 0.4 * (random.random() - 0.5)
		over = 0.25 * random.random()
		wrist = (x + lean * 0.4, high * 0.7)
		palm = (x + lean * 0.55, high * 0.92)
		everywhere(curl([(x, -0.05), (x + lean * 0.05, high * 0.35), wrist], 5), 0.045, 0.028, over)
		everywhere([wrist, palm], 0.036, 0.055, over)
		for finger in range(5):
			turn = math.pi / 2 - lean + (finger - 2) * 0.5
			long = 0.1 if finger in (0, 4) else 0.14
			knuckle = (palm[0] + math.cos(turn) * long, palm[1] + math.sin(turn) * long)
			hook = turn + (0.7 if finger < 2 else -0.7 if finger > 2 else 0.25)
			tip = (knuckle[0] + math.cos(hook) * long * 0.9, knuckle[1] + math.sin(hook) * long * 0.9)
			everywhere([palm, knuckle], 0.024, 0.02, over + 0.05)
			everywhere([knuckle, tip], 0.02, 0.002, over + 0.05)
	value, inside = made.painted(0.25, 962, 1.5)
	return value, inside * (0.45 + 0.55 * (1 - P.v))


def child():
	"""What is carried: a little thing curled up, its head too large, its claws already there"""
	made = Relief()
	made.limb(P.x, P.y, curl([(0.14, 0.34), (0.56, 0.06), (0.52, -0.42), (0.08, -0.66), (-0.34, -0.52), (-0.44, -0.24)], 8), 0.22, 0.05)
	made.limb(P.x, P.y, [(-0.14, 0.34), (-0.06, 0.38)], 0.36, 0.36, 0.1)
	made.limb(P.x, P.y, curl([(0.34, 0.0), (0.04, -0.14), (-0.28, -0.04)], 6), 0.09, 0.03, 0.3)
	for turn in (2.5, 3.1, 3.7):
		made.limb(P.x, P.y, [(-0.28, -0.04), (-0.28 + 0.16 * math.cos(turn), -0.04 + 0.16 * math.sin(turn))], 0.028, 0.004, 0.3)
	value, inside = made.painted(0.15, 971, 0.9)
	eye = step(0.1, 0.06, np.hypot((P.x + 0.28) * 0.8, P.y - 0.3))
	rim = line(made.height - 0.18, 0.16) * inside
	return np.clip(value * 0.75 + 0.5 * rim - 0.8 * eye, 0, 1), inside


def torn():
	"""Ground torn open and wet: lumps and dark holes, cords running through them, a shine where it is wet, and an edge that runs out in tongues"""
	wander = P.u + 0.2 * (cloud(P.u, P.v, 6, 6, 951, 3) - 0.5), P.v + 0.2 * (cloud(P.u, P.v, 6, 6, 952, 3) - 0.5)
	depth = 0.66 - P.r + 0.9 * (cloud(*wander, 6, 6, 953, 4) - 0.5)
	inside = step(0.0, 0.07, depth)
	near, second, _ = cells(*wander, 8, 8, 954)
	lumps = np.sqrt(np.clip(1 - (near / 0.8) ** 2, 0, 1))
	cords = line(second - near, 0.16) * cloud(P.u, P.v, 9, 9, 956, 2)
	holes = step(0.56, 0.72, cloud(*wander, 7, 7, 955, 3))
	height = (lumps * 0.5 + cords * 0.45 + 0.4 * step(0.0, 0.22, depth)) * (1 - 0.8 * holes)
	light = lit_from_above(height, 1.5)
	wet = np.clip(light - 0.68, 0, 1) * 1.6
	value = (0.18 + 0.75 * light * (0.6 + 0.4 * cords)) * (1 - 0.75 * holes) + wet
	return np.clip(value, 0, 1), inside


PICTURES = {
	'antlers': antlers,
	'moss': moss,
	'quill': quill,
	'phoenix': phoenix,
	'blaze': blaze,
	'six_eyes': six_eyes,
	'brambles': brambles,
	'thornbush': thornbush,
	'scythe': scythe,
	'scythe_left': lambda: scythe(-1),
	'ribs': ribs,
	'scream': scream,
	'hands': hands,
	'child': child,
	'torn': torn,
}
for name, painter in PICTURES.items():
	if not asked or name in asked:
		spells.write(name, 1, 1, lambda _, painter=painter: painter())
