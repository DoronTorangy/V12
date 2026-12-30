"""
Farm land under war. Every building in three steps that stand on the same foot and match: `<name>` whole (poor, mended, somebody lives in it),
`<name>_burning` (its roof open, glowing), `<name>_ruin` (what is left the next day). `Home` builds all three from the same numbers.
"""
import math

import numpy as np

from ruin_stuffs import *
from ruin_stuffs import ASHES, BLACK, BOARDS, BURNT, COALS, DAUB, HEMP, LEATHER, MIRE, MUD, RAW_WOOD, RUST, SLATE, STONE, THATCH, TURF, WALLS, WOOD
from shapes import TAU, Shape, ball, beam, box, cloth, curve, flat, hewn, hoop, joined, melded, rock, rope, tube, turned, unit, vec
from parts import barrel, chain, crate, foundation, lantern
from paints import Paint
from war import bone, sword, wheel

DARK = Paint('plain', base='#2b2728', dark='#211f22', pale='#373131', size=0.5, relief=0.0)
DIM = Paint('lamp', light='#d9a04c', edge='#7d4a26')
FIRE = Paint('lamp', light='#f08a2a', edge='#a8340f')
SACK = Grim('grim_rags', base='#8c7a5c', dark='#51463a', pale='#ad9b7a', foot=0.2, mould=0.0, blood=0.0)


def burning(paint, much=1.0, from_=0.5, ember=0.35):
	"""A paint of a wall or a beam while the house burns"""
	return paint(char=much, char_from=from_, ember=ember, mould=0.0)


class Home:
	"""
	A building along x. `wide`, `deep`: its foot; `wall`: how high its walls; `rise`: how much higher its ridge; `skin`: the paint of its walls,
	`cover` of its roof; `boarded`: its walls are boards. `state`: 0 whole, 1 burning, 2 ruin
	"""

	def __init__(self, made, state, wide, deep, wall, rise, skin=DAUB, cover=THATCH, seed=1, base=0.45, frame=True, eaves=0.5, rows=7, columns=10, thick=0.12, boarded=False, holes=None, sag=0.16, gable='skin'):
		self.made, self.state, self.wide, self.deep, self.wall, self.rise = made, state, wide, deep, wall, rise
		self.skin, self.cover, self.seed, self.base, self.frame, self.eaves = skin, cover, seed, base, frame, eaves
		self.rows, self.columns, self.thick, self.boarded, self.sag, self.gable = rows, columns, thick, boarded, sag, gable
		self.holes = holes or ([(0.62, 0.35, 0.24, 0.42), (0.12, 0.75, 0.16, 0.3)], [(0.35, 0.3, 0.26, 0.4), (0.85, 0.65, 0.16, 0.3)])
		self.r = random.Random(f'home{seed}')
		self.ridge = wall + rise
		# (which end the chimney is at)
		self.hearth = 1
		self.wood = (WOOD, burning(WOOD, 0.95, 0.6, 0.45), BURNT)[state]
		self.wall_paint = (skin, burning(skin, 0.75, 1.0, 0.0), burning(skin, 0.75, 1.3, 0.0))[state]

	def sides(self):
		"""Its four walls: from, to, where it faces (degrees), whether it is an end"""
		x, y = self.wide / 2, self.deep / 2
		return (((-x, -y), (x, -y), 0, False), ((x, -y), (x, y), 90, True), ((x, y), (-x, y), 180, False), ((-x, y), (-x, -y), 270, True))

	def foot(self):
		self.made.add(foundation(self.wide + 0.22, self.deep + 0.22, self.base).rough(0.03, 0.5, self.seed), WALLS if self.state < 2 else WALLS(char=0.8, char_from=0.0))

	def walls(self, low=0.25, high=0.95, fallen=()):
		"""Its walls; in a ruin broken off between `low` and `high` of their height, those `fallen` nearly to the ground"""
		for k, (start, end, turn, is_end) in enumerate(self.sides()):
			long = math.dist(start, end)
			up = self.wall - self.base
			if self.state == 2:
				a, b = (0.06, 0.32) if k in fallen else (low, high)
				lean = 0.0
				top = broken_top(up * b, up * a, self.seed * 10 + k, 0.62, lean)
				# (corners hold longest)
				shaped = lambda s, top=top, long=long, k=k: max(top(s), up * (0.75 if k not in fallen else 0.3) * max(0, 1 - min(s, long - s) / 0.9) ** 0.7)
				if self.boarded:
					self._boards(k, start, end, turn, is_end, True, k in fallen)
				else:
					self.made.add(stub(start, end, 0.26, shaped, None, self.seed * 10 + k).move(0, 0, self.base), self.wall_paint)
				continue
			if self.boarded:
				self._boards(k, start, end, turn, is_end, False, False)
				continue
			# (under a roof that sags its long walls end lower: they came through the thatch)
			top = up if is_end else up - 0.10 - self.sag * 0.9
			self.made.add(stub(start, end, 0.24, lambda s, top=top: top, 3, self.seed * 10 + k, 0.025).move(0, 0, self.base), self.wall_paint)
			if is_end:
				half = self.deep / 2
				outline = [(-half, 0), (half, 0), (half * 0.52, self.rise * 0.48), (0, self.rise - 0.04), (-half * 0.52, self.rise * 0.48)]
				gable = flat(outline, 0.2, 0.01).rough(0.02, 0.6, k)
				paint = self.wall_paint if self.gable == 'skin' else (BOARDS if self.state == 0 else burning(BOARDS, 0.9, 1.0, 0.3))
				self.made.add(gable.turn(0, 0, turn).move((start[0] + end[0]) / 2, 0, self.wall - 0.02), paint)

	def _boards(self, k, start, end, turn, is_end, ruined, fallen):
		long, up = math.dist(start, end), self.wall - self.base
		count = round(long / 0.34)
		r = random.Random(f'boards of {self.seed} {k}')
		shapes = []
		for j in range(count):
			at = -long / 2 + long * (j + 0.5) / count
			high = up - (0 if is_end else 0.12 + self.sag * 0.9)
			if is_end:
				high += self.rise * (1 - abs(at) / (self.deep / 2)) * 0.98
			gone, jag = False, 0.0
			if self.state == 1 and r.random() < 0.12:
				gone = True
			if self.state == 0 and r.random() < 0.05:
				high *= r.uniform(0.7, 0.9)
				jag = 0.12
			if ruined:
				gone = r.random() < (0.55 if fallen else 0.25)
				high = min(high, up) * (r.uniform(0.08, 0.4) if fallen else r.uniform(0.25, 1.0))
				jag = 0.3
			if gone:
				continue
			shapes.append(beam((at, r.uniform(-0.015, 0.015), 0), (at + r.uniform(-0.03, 0.03), r.uniform(-0.02, 0.02), high), long / count - 0.018, 0.055, steps=2, jag=jag, seed=k * 100 + j))
		wood = (self.skin, burning(self.skin, 0.9, 1.0, 0.35), BURNT)[self.state]
		middle = ((start[0] + end[0]) / 2, (start[1] + end[1]) / 2, self.base)
		self.made.add([each.turn(0, 0, turn).move(*middle) for each in shapes], wood)

	def timbers(self, spacing=1.5, braces=True):
		"""Posts, plates and braces of its frame. A ruin keeps its posts, burnt to different heights"""
		x, y, size = self.wide / 2, self.deep / 2, 0.21
		n = self.seed * 50
		for k, (start, end, turn, is_end) in enumerate(self.sides()):
			long = math.dist(start, end)
			middle = vec((start[0] + end[0]) / 2, (start[1] + end[1]) / 2, 0)
			count = max(1, round(long / spacing))
			shapes = []
			for j in range(count):
				at = -long / 2 + long * j / count
				corner = j == 0
				# (under the sag of the roof, as the wall between them)
				top = self.wall if is_end or corner else self.wall - 0.10 - self.sag * 0.9
				jag = 0.0
				if self.state == 2:
					top = self.base + (self.wall - self.base) * self.r.uniform(0.35 if corner else 0.1, 1.25 if corner else 0.9)
					jag = 0.4
				thick = size if corner else 0.15
				shapes.append(timber((at, -0.03, self.base - 0.1), (at + self.r.uniform(-0.04, 0.04), -0.03 + (self.r.uniform(-0.12, 0.12) if self.state == 2 else 0), top), thick, thick * (1 if corner else 0.9) + 0.06, n + k * 20 + j, 3, 0.02, jag=jag))
				if braces and not self.boarded and self.state < 2 and j < count and (j + k) % 2 == 0:
					shapes.append(timber((at + 0.08, -0.035, self.wall - 0.1), (at + long / count - 0.08, -0.035, self.base + 0.55), 0.11, 0.22, n + k * 20 + j + 300, 2, 0.015))
			if self.state < 2:
				plate = self.wall - 0.26
				shapes.append(timber((-long / 2 - 0.05, -0.02, plate), (long / 2 + 0.05, -0.02, plate), 0.17, 0.26, n + k + 500, 5, 0.03, bow=0 if is_end else -self.sag * 0.9))
				if is_end:
					shapes.append(timber((0, -0.03, self.wall), (0, -0.03, self.ridge - 0.12), 0.15, 0.26, n + k + 510, 2, 0.02))
					if not self.boarded:
						shapes.append(timber((-self.deep * 0.26, -0.03, self.wall + self.rise * 0.46), (self.deep * 0.26, -0.03, self.wall + self.rise * 0.46), 0.13, 0.26, n + k + 520, 2, 0.02))
			self.made.add([each.turn(0, 0, turn).move(*middle) for each in shapes], self.wood)

	def rafters(self, count=8, left=0.55):
		"""What the roof lay on: seen where it is open. In a ruin so many of them (`left`) stand, broken"""
		x = self.wide / 2
		if self.state == 0:
			# (nobody sees them under a whole roof)
			return
		if self.state == 1:
			for k in range(count):
				at = -x + 0.12 + (self.wide - 0.24) * k / (count - 1)
				drop = 0.08 + self.sag * 1.15 * math.sin(math.pi * (at + x) / self.wide)
				for side in (-1, 1):
					foot, top = vec(at, side * (self.deep / 2 + 0.05), self.wall - 0.06), vec(at, side * 0.04, self.ridge - 0.10 - drop)
					self.made.add(timber(foot, top, 0.13, 0.15, self.seed * 7 + k * 2 + side, 2, 0.02), self.wood)
			self.made.add(timber((-x - 0.3, 0, self.ridge - 0.2), (x + 0.3, 0, self.ridge - 0.2), 0.16, 0.18, self.seed + 900, 5, 0.04), self.wood)
			return
		# the ridge beam came down at one end: it leans from the floor to the wall by the hearth, and what is left of the rafters leans on it
		low, high = self.fallen_ridge()
		self.made.add(timber(low, high, 0.21, 0.24, self.seed + 900, 5, 0.04, jag=0.35), COALS(ember=0.35))
		for k in range(count):
			t = 0.12 + 0.86 * k / (count - 1)
			for side in (-1, 1):
				if self.r.random() > left:
					continue
				on = low + (high - low) * t
				foot = vec(on[0] + self.r.uniform(-0.35, 0.35), side * (self.deep / 2 - self.r.uniform(0.3, 0.8)), self.base + 0.05)
				over = on + (on - foot) * self.r.uniform(0.05, 0.35)
				self.made.add(timber(foot, over + vec(0, 0, 0.12), 0.13, 0.15, self.seed * 7 + k * 2 + side, 2, 0.02, jag=0.35), self.wood)

	def fallen_ridge(self):
		"""From where to where the ridge beam lies in a ruin"""
		x = self.wide / 2
		way = 1 if self.hearth >= 0 else -1
		return vec(-way * x * 0.72, 0.1, self.base + 0.25), vec(way * x * 0.62, -0.15, self.wall * 0.98)

	def roof(self, slip=0.0, patches=2):
		long = math.hypot(self.rise, self.deep / 2) + self.eaves
		pitch = math.degrees(math.atan2(self.rise, self.deep / 2))
		wide = self.wide + 0.8
		for k, side in enumerate((0, 180)):
			hole = ground_holes(self.holes[k], seed=self.seed + k) if self.state == 1 else None
			paint = self.cover if self.state == 0 else burning(self.cover, 0.62, 2.6, 0.55)
			straw = self.cover.kind == 'grim_thatch'
			if straw:
				slope = thatched(wide, long, 4, round(wide / 0.21), 0.17, self.sag, 0.05, hole, self.seed * 3 + k, 0.05)
			else:
				slope = roof(wide, long, self.rows, self.columns, self.thick, self.sag, 0.09 if self.state == 0 else 0.14, hole, self.seed * 3 + k, slip)
			if straw:
				self.frayed(slope, pitch, side, long)
			self.made.add(slope.turn(pitch).move(0, 0, self.ridge + 0.06).turn(0, 0, side), paint)
			if self.state == 0:
				for j in range(patches):
					# (mended with boards, held down with a stone)
					at, down = self.r.uniform(-0.32, 0.32) * self.wide, self.r.uniform(0.3, 0.7) * long
					patch = joined([beam((-0.42 + 0.29 * i, 0.45, 0.12), (-0.42 + 0.29 * i + 0.03, -0.45, 0.13), 0.27, 0.035, seed=i) for i in range(4)])
					self.made.add(patch.move(at, -down, 0.02).turn(pitch).move(0, 0, self.ridge + 0.06).turn(0, 0, side), BOARDS)
		if self.state == 0 or self.state == 1:
			# the ridge: a roll of the same stuff, tied down
			rolls = [(-wide / 2, wide / 2)] if self.state == 0 else [(-wide / 2, -wide * 0.12), (wide * 0.30, wide / 2)]
			for a, b in rolls:
				path = [(a + (b - a) * t, 0, self.ridge + 0.10 - self.sag * math.sin(math.pi * (a + (b - a) * t + wide / 2) / wide)) for t in np.linspace(0, 1, 7)]
				ridge = tube(path, 0.19, 8, flat=1.5).rough(0.04, 0.4, self.seed)
				self.made.add(ridge, self.cover if self.state == 0 else burning(self.cover, 0.7, 2.4, 0.4))
			if self.state == 0:
				for j in range(6):
					at = -wide / 2 + wide * (j + 0.5) / 6
					z = self.ridge - self.sag * math.sin(math.pi * (j + 0.5) / 6)
					for side in (-1, 1):
						self.made.add(pole([(at - 0.1 * side, side * -0.12, z + 0.44), (at, 0, z + 0.27), (at + 0.12, side * 0.42, z - 0.12)], 0.03, j, 5), WOOD)

	def frayed(self, slope, pitch, side, long):
		"""Straw that hangs out of a thatched roof: at its eaves, and here and there where a course ends"""
		r = self.r
		seen = slope.turn(pitch).move(0, 0, self.ridge + 0.06).turn(0, 0, side)
		foot = [k for k in range(len(slope.points)) if slope.points[k][1] < -long * 0.93 and slope.points[k][2] > -self.sag * 1.6]
		courses = [k for k in range(len(slope.points)) if abs(slope.points[k][1] / long * 4 % 1 - 0.35) < 0.16 and slope.points[k][1] > -long * 0.9]
		out = vec(0, -1 if side == 0 else 1, 0)
		tile = 'thatch_fray' if self.state == 0 else 'burnt_straw'
		for places, many, size in ((foot, 46, 0.34), (courses, 14, 0.26)):
			if not places:
				continue
			for _ in range(round(many * self.wide / 7)):
				at = vec(*seen.points[r.choice(places)])
				way = unit(out * math.cos(math.radians(pitch)) + vec(r.uniform(-0.25, 0.25), 0, -math.sin(math.radians(pitch)) - 0.15))
				twig(self.made, at - way * 0.16 + vec(0, 0, 0.03), way, size * r.uniform(0.8, 1.25), tile, size * 1.9, roll=r.uniform(-0.3, 0.3), droop=0.05)

	def opening(self, side, at, z, wide, high, kind='window', open_=False):
		"""A door or a window in one of its walls (0 the front, 1 the right end, …), `at` along it from its middle"""
		start, end, turn, _ = self.sides()[side]
		middle = vec((start[0] + end[0]) / 2, (start[1] + end[1]) / 2, 0)
		parts = []
		wood = self.wood
		face = -0.15
		if self.state == 2:
			if kind == 'door':
				for each in (-1, 1):
					parts.append((timber((at + each * (wide / 2 + 0.07), face, z), (at + each * (wide / 2 + 0.04), face, z + high * (1.0 if each < 0 else 0.55)), 0.17, 0.3, int(at * 9) + each, 2, 0.02, jag=0.0 if each < 0 else 0.4), wood))
				parts.append((timber((at - wide / 2 - 0.2, face, z + high + 0.06), (at + wide * 0.72, face - 0.1, z + high * 0.52), 0.16, 0.2, 7, 2, 0.02, jag=0.3), wood))
		else:
			inside = (DIM if kind == 'window' and open_ else DARK) if self.state == 0 else FIRE
			parts.append((hewn(wide, 0.06, high, 0.005).move(at, face + 0.05, z), inside))
			for each in (-1, 1):
				parts.append((timber((at + each * (wide / 2 + 0.05), face, z - 0.05), (at + each * (wide / 2 + 0.05), face, z + high + 0.05), 0.13, 0.16, each + 3, 2, 0.012), wood))
			parts.append((timber((at - wide / 2 - 0.2, face - 0.01, z + high + 0.07), (at + wide / 2 + 0.2, face - 0.01, z + high + 0.07), 0.17, 0.2, 5, 2, 0.015), wood))
			if kind == 'window':
				parts.append((timber((at - wide / 2 - 0.16, face - 0.04, z - 0.06), (at + wide / 2 + 0.16, face - 0.04, z - 0.06), 0.2, 0.1, 6, 2, 0.01), wood))
				parts.append((beam((at, face, z), (at, face, z + high), 0.045, 0.05), wood))
				for each in (-1, 1):
					swung = joined(boards(wide * 0.52, high, 2, 0.04, int(at * 7) + each)).move(each * wide * 0.27, 0, 0).turn(0, 0, each * (-28 if each > 0 else -40)).move(at + each * (wide / 2 + 0.08), face - 0.06, z)
					if self.state == 0 or each > 0:
						parts.append((swung, BOARDS if self.state == 0 else burning(BOARDS, 0.9, 0.0, 0.3)))
			else:
				leaf = boards(wide, high, 4, 0.06, int(at * 11) + 1, uneven=0.0)
				leaf += [beam((-wide / 2 + 0.04, -0.05, high * share), (wide / 2 - 0.04, -0.05, high * share + 0.02), 0.045, 0.14, seed=2) for share in (0.18, 0.78)]
				leaf.append(beam((-wide / 2 + 0.08, -0.05, high * 0.22), (wide / 2 - 0.08, -0.05, high * 0.74), 0.045, 0.12, seed=3))
				swing = (0 if self.state == 0 and not open_ else 62)
				hinge = -wide / 2
				moved = [each.move(-hinge, 0, 0).turn(0, 0, -swing).move(at + hinge, face - 0.03, z) for each in leaf]
				parts.append((joined(moved), BOARDS if self.state == 0 else burning(BOARDS, 0.9, 0.0, 0.3)))
				parts.append((hoop(0.06, 0.016, (at + wide * 0.32, face - 0.09, z + high * 0.5), 4, 9, tilt=(90, 0, 0)), RUST)) if swing == 0 else None
		for shape, paint in parts:
			self.made.add(shape.turn(0, 0, turn).move(*middle), paint)

	def chimney(self, x, y, size=0.95, over=0.9, inside=True):
		"""It stands when all else is gone, its hearth open to the rain"""
		self.hearth = x
		high = self.ridge + over
		paint = WALLS(wide=0.42, high=0.22) if self.state == 0 else WALLS(wide=0.42, high=0.22, char=0.5, char_from=1.6)
		if self.state == 2:
			high -= over * 0.5
		rows = [(size * 1.45, 0.0), (size * 1.42, 1.25), (size * 1.0, 1.85), (size * 0.86, high)]
		points, lies, faces = [], [], []
		for wide, z in rows:
			for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
				points.append((x + a * wide / 2, y + b * wide * 0.42, z))
		quads = []
		for row in range(3):
			for k in range(4):
				quads.append((4 * row + k, 4 * row + (k + 1) % 4, 4 * row + 4 + (k + 1) % 4, 4 * row + 4 + k, k))
		out_points = []
		for a, b, c, d, k in quads:
			first = len(out_points)
			out_points += [points[a], points[b], points[c], points[d]]
			w0, w1 = math.dist(points[a], points[b]) / 2, math.dist(points[c], points[d]) / 2
			lies += [(k * 2 - w0, points[a][2], 0), (k * 2 + w0, points[b][2], 0), (k * 2 + w1, points[c][2], 0), (k * 2 - w1, points[d][2], 0)]
			faces.append((first, first + 1, first + 2, first + 3))
		self.made.add(Shape(out_points, faces, lies, sharp=30), paint)
		top = size * 0.86
		if self.state < 2:
			self.made.add(hewn(top + 0.22, top * 0.84 + 0.22, 0.16, 0.04).rough(0.02, 0.3, 4).move(x, y, high), STONE)
			self.made.add(hewn(top * 0.5, top * 0.42, 0.24, 0.03).move(x, y, high + 0.12), DARK)
		else:
			rubble_top = [rock((0.36, 0.3, 0.26), self.seed * 40 + k, 8, triangles=36).move(x + self.r.uniform(-0.3, 0.3) * top, y + self.r.uniform(-0.3, 0.3) * top, high - 0.10) for k in range(5)]
			self.made.add(rubble_top, STONE)
		if self.state == 2 and inside:
			# its hearth, facing into the house
			way = -1 if x > 0 else 1
			self.made.add(hewn(0.08, 0.78, 0.8, 0.02).move(x + way * size * 0.72, y, self.base * 0.6), Paint('plain', base='#262224', dark='#1d1b1e', pale='#312c2c', size=0.3))
			self.made.add(timber((x + way * (size * 0.74), y - 0.6, 1.24), (x + way * (size * 0.74), y + 0.6, 1.20), 0.2, 0.16, 4, 2, 0.02), BURNT)

	def wreckage(self, beams=9, high=0.5, stones=14, slates=0, embers=True):
		"""What fell in: ash, beams across each other, pieces of the roof"""
		if self.state != 2:
			return
		wide, deep = self.wide, self.deep
		self.made.add(heap(wide * 1.0, deep * 1.0, high * 1.15, self.seed + 5, lumps=0.5).move(0, 0, self.base * 0.72), ASHES)
		r = self.r
		for k in range(beams):
			x, y = r.uniform(-0.36, 0.36) * wide, r.uniform(-0.34, 0.34) * deep
			angle, long = r.uniform(0, math.pi), r.uniform(1.0, 2.4)
			a = vec(x - math.cos(angle) * long / 2, y - math.sin(angle) * long / 2, self.base + r.uniform(0.0, 0.3))
			b = vec(x + math.cos(angle) * long / 2, y + math.sin(angle) * long / 2, self.base + r.uniform(0.1, 0.9))
			limit = lambda p: vec(np.clip(p[0], -wide * 0.46, wide * 0.46), np.clip(p[1], -deep * 0.46, deep * 0.46), p[2])
			self.made.add(timber(limit(a), limit(b), 0.15, 0.17, self.seed * 60 + k, 2, 0.025, jag=0.3, jag_start=0.2), COALS(ember=0.5) if embers and k % 4 == 0 else BURNT)
		# a piece of the roof, slid down whole over a wall
		low, high_ = self.fallen_ridge()
		for t, side, share in ((0.72, 180, 0.40), (0.40, 0, 0.26)):
			on = low + (high_ - low) * t
			far = deep / 2 - 0.45
			long = math.hypot(on[2] - self.base, far) * 1.04
			piece = roof(wide * share, long, max(3, self.rows - 3), max(3, round(self.columns * share)), self.thick, 0.16, 0.2, ground_holes([(0.05, 0.05, 0.3, 0.3), (0.95, 0.9, 0.28, 0.3)], seed=self.seed + 9 + side), self.seed + 11 + side)
			pitch = math.degrees(math.atan2(on[2] - self.base, far))
			lean = math.degrees(math.atan((high_[2] - low[2]) / (high_[0] - low[0]))) * 0.7
			self.made.add(piece.turn(pitch).turn(0, 0, side).turn(0, -lean, 0).move(on[0], on[1], on[2] + 0.22), burning(self.cover, 0.55, -0.5, 0.0))
		rubble(self.made, stones, (-wide * 0.62, wide * 0.62), (-deep * 0.72, -deep * 0.45), WALLS if self.skin.kind == 'grim_masonry' else STONE, (0.14, 0.40), seed=1)
		rubble(self.made, stones // 2, (wide * 0.44, wide * 0.66), (-deep * 0.5, deep * 0.5), WALLS if self.skin.kind == 'grim_masonry' else STONE, (0.14, 0.36), seed=2)

	def yard(self, seed=0, count=16, long=0.5):
		"""Grass along its foot, mud before its door; burnt black round a ruin"""
		r = random.Random(f'yard{self.seed}{seed}')
		places = []
		for _ in range(count):
			side = r.randrange(4)
			along = r.uniform(-0.5, 0.5)
			if side == 0 and abs(along) < 0.3:
				continue
			x = along * self.wide if side % 2 == 0 else (1 if side == 1 else -1) * (self.wide / 2 + 0.28)
			y = (-1 if side == 0 else 1) * (self.deep / 2 + 0.28) if side % 2 == 0 else along * self.deep
			places.append((x, y))
		weeds(self.made, places, ('dry_grass', 'grey_grass', 'dead_dock', 'thistle') if self.state < 2 else ('burnt_straw', 'burnt_straw', 'dry_grass'), long=long)


def step(name):
	"""Which step of a building a name is"""
	return 1 if name.endswith('_burning') else 2 if name.endswith('_ruin') else 0


def farmhouse(name):
	state, which = step(name), int(name.split('_')[1])
	made = Bleak(name, dense=0.95, reach=0.7, picture=1024)
	r = made.r
	if which == 1:
		# a longhouse of daub between timbers, thatched nearly to the ground
		home = Home(made, state, 7.0, 4.6, 2.35, 2.75, DAUB, THATCH, 1, columns=12, eaves=0.62)
		made.add(heap(9.4, 7.4, 0.10, 201), MIRE)
		home.foot()
		home.walls(0.2, 0.9, fallen=(0,))
		home.timbers()
		home.chimney(2.25, 0.35)
		home.opening(0, -0.75, 0.32, 1.05, 1.62, 'door')
		home.opening(0, 1.35, 1.0, 0.75, 0.7, open_=True)
		home.opening(0, -2.5, 1.05, 0.6, 0.6)
		home.opening(3, 0.2, 1.05, 0.7, 0.65)
		home.opening(3, 0.0, 3.05, 0.6, 0.6)
		home.opening(1, -0.9, 1.05, 0.6, 0.65)
		home.opening(2, 0.9, 1.05, 0.7, 0.65)
	elif which == 2:
		# of field stones, two floors, slates
		home = Home(made, state, 6.6, 5.2, 3.9, 2.5, WALLS(wide=0.5, high=0.24, gap=0.03), SLATE, 2, base=0.3, eaves=0.42, columns=13, rows=9, thick=0.07, sag=0.12)
		made.add(heap(9.6, 8.2, 0.10, 202), MIRE)
		home.foot()
		home.walls(0.28, 0.95, fallen=(2,))
		home.chimney(-2.35, 0.0, 1.0, 0.8)
		home.opening(0, 0.5, 0.28, 1.15, 1.9, 'door')
		home.opening(0, -1.7, 0.95, 0.7, 0.8, open_=True)
		home.opening(0, 2.3, 0.95, 0.65, 0.8)
		home.opening(0, -1.7, 2.65, 0.65, 0.75)
		home.opening(0, 0.5, 2.65, 0.65, 0.75, open_=True)
		home.opening(0, 2.3, 2.65, 0.65, 0.75)
		home.opening(1, -0.9, 0.95, 0.7, 0.8)
		home.opening(1, 0.9, 2.65, 0.65, 0.75)
		home.opening(1, 0.0, 4.35, 0.55, 0.6)
		home.opening(2, 1.5, 0.95, 0.7, 0.8)
		home.opening(2, -1.5, 2.65, 0.65, 0.75)
		if state < 2:
			paint = BOARDS if state == 0 else burning(BOARDS, 0.8, 0.6, 0.2)
			for x in (3.45, 5.0):
				for y in (-1.5, 1.3):
					if x > 4:
						made.add(timber((x, y, 0), (x, y, 1.9), 0.16, 0.16, int(x + y * 9), 2, 0.02), WOOD if state == 0 else home.wood)
			lean = roof(3.3, 2.2, 4, 6, 0.06, 0.10, 0.10, ground_holes([(0.7, 0.5, 0.3, 0.4)], seed=4) if state else None, 31)
			made.add(lean.turn(24).turn(0, 0, 90).move(3.3, -0.1, 2.75), SLATE if state == 0 else burning(SLATE, 0.6, 1.0, 0.3))
			made.add([each.turn(0, 0, 90).move(4.98, -0.1, 0.05) for each in boards(2.8, 1.0, 9, 0.05, 32, gone=(3, 7), broken=0.4)], paint)
			for k in range(14):
				made.add(tube([(3.6, -1.2 + 0.19 * (k % 7) + 0.09 * (k // 7), 0.14 + 0.17 * (k // 7)), (4.35, -1.2 + 0.19 * (k % 7) + 0.09 * (k // 7), 0.14 + 0.17 * (k // 7))], 0.09, 6), RAW_WOOD if state == 0 else BURNT)
	else:
		# a hovel: boards and turf, half sunk
		home = Home(made, state, 4.8, 3.9, 1.85, 2.15, BOARDS, THATCH, 3, base=0.3, columns=9, rows=6, eaves=0.6, boarded=True, holes=([(0.35, 0.4, 0.26, 0.42)], [(0.7, 0.35, 0.26, 0.4)]))
		made.add(heap(7.2, 6.2, 0.12, 203), MIRE)
		home.foot()
		home.walls(fallen=(3,))
		home.timbers(2.2)
		home.chimney(1.6, 0.9, 0.75, 0.5)
		home.opening(0, -0.45, 0.28, 0.95, 1.3, 'door')
		home.opening(0, 1.3, 0.85, 0.55, 0.5, open_=True)
		home.opening(3, 0.3, 0.85, 0.55, 0.5)
		home.opening(2, 0.5, 0.85, 0.55, 0.5)
	home.rafters(9 if which != 3 else 7, 0.5)
	if state < 2:
		home.roof(slip=0.35 if state == 0 else 1.2)
	home.wreckage(10 if which != 3 else 7, 0.55, 16)
	# what stands about it
	front = -home.deep / 2
	left = -home.wide / 2
	wood = BOARDS if state == 0 else burning(BOARDS, 0.7, -0.5, 0.0)
	if state < 2:
		for shape, paint in barrel(0.95, 0.33):
			made.add(shape.move(left + 0.75, front - 0.55, 0.02), grim(paint) if state == 0 else BURNT if paint.kind == 'wood' else RUST)
		made.add([each.turn(-14, 0, 6).move(left + (1.6 if which != 1 else 1.9), front - 0.45, 0.05) for each in boards(0.9, 1.1, 3, 0.05, which + 40)], wood)
	else:
		made.add([each.turn(-88, 0, 26).move(left + 1.6, front - 0.5, 0.08) for each in boards(1.0, 1.7, 4, 0.05, which + 40, gone=(2,), broken=0.6)], BURNT)
		for shape, paint in barrel(0.95, 0.33, lid=False):
			made.add(shape.turn(84, 0, 40).move(left + 0.55, front - 0.75, 0.3), BURNT if paint.kind == 'wood' else RUST)
		if which == 1:
			made.add(ribs_of_bed(), BURNT)
	home.yard()
	return made


def ribs_of_bed():
	"""The frame of a bed in the ash"""
	return joined([beam((-2.4, -0.2, 1.0), (-0.9, 0.0, 0.85), 0.08, 0.1), beam((-2.3, 0.7, 0.95), (-0.8, 0.9, 0.8), 0.08, 0.1), beam((-2.42, -0.2, 0.6), (-2.40, -0.2, 1.5), 0.09, 0.09), beam((-2.32, 0.7, 0.6), (-2.36, 0.72, 1.35), 0.09, 0.09), beam((-2.42, -0.2, 1.38), (-2.33, 0.7, 1.25), 0.07, 0.12)])


def barn(name):
	state = step(name)
	made = Bleak(name, dense=0.8, reach=0.8, picture=1024)
	r = made.r
	home = Home(made, state, 9.6, 6.4, 3.0, 3.3, BOARDS, THATCH, 4, base=0.35, columns=15, rows=8, eaves=0.55, boarded=True, thick=0.13, sag=0.26, holes=([(0.55, 0.35, 0.24, 0.42), (0.1, 0.4, 0.12, 0.3), (0.9, 0.9, 0.12, 0.2)], [(0.3, 0.35, 0.28, 0.4), (0.8, 0.7, 0.16, 0.3)]))
	made.add(heap(12.4, 9.4, 0.10, 204), MIRE)
	home.foot()
	home.walls(fallen=(0,))
	home.timbers(2.4)
	home.opening(0, 0.0, 0.2, 2.5, 2.25, 'door', open_=True)
	home.opening(1, 0.0, 3.4, 1.0, 1.0)
	home.opening(3, 0.0, 3.4, 1.0, 1.0)
	home.opening(3, 1.4, 0.32, 1.0, 1.75, 'door')
	home.rafters(11, 0.6)
	if state < 2:
		home.roof(slip=0.5, patches=3)
		straw = Grim('grim_thatch', base='#7b6d4e', dark='#41382c', pale='#a09068', drain=0.2, mould=0.2, foot=0.3, streak=0.0) if state == 0 else THATCH(char=0.8, char_from=-1, ember=0.5)
		made.add(melded([ball((1.0, 0.8, 0.75), 2, 0.2, 3).move(3.3, -4.0, 0.2)], 0.12, 320, 2, lumps=0.12, lump_size=0.4), straw)
		for k in range(26):
			angle, up = r.uniform(0, TAU), r.uniform(0.0, 0.8)
			out = math.sqrt(1 - up * up)
			way = (math.cos(angle) * 0.7, math.sin(angle) * 0.7, r.uniform(-0.7, 0.1))
			twig(made, (3.3 + math.cos(angle) * out * 0.92, -4.0 + math.sin(angle) * out * 0.74, 0.2 + up * 0.72), way, r.uniform(0.3, 0.5), 'thatch_fray' if state == 0 else 'burnt_straw', 0.6, droop=0.1)
		if state == 0:
			made.add(pole([(3.0, -4.2, 0.5), (2.7, -4.7, 1.9)], 0.03, 3, 6), WOOD)
	home.wreckage(16, 0.7, 14)
	home.yard(count=24)
	return made


# ------------------------------------------------------------------ the mill


def sail(state, k):
	"""One arm of a mill's sails, along +z in the plane y = 0: a stock, its lattice, what is left of the cloth"""
	r = random.Random(f'sail{k}')
	long = 5.2
	broken = (state == 1 and k == 2) or (state == 0 and k == 9)
	end = long * (0.55 if broken else 1)
	parts = [(timber((0, 0, 0.0), (0.02, 0, end), 0.19, 0.17, 700 + k, 4, 0.02, jag=0.4 if broken else 0, taper=0.7), 'wood')]
	bars = 9
	for j in range(bars):
		z = 1.1 + (long - 1.3) * j / (bars - 1)
		if z > end - 0.1 or (r.random() < 0.18):
			continue
		short = r.random() < 0.2
		parts.append((beam((-0.22, 0.0, z), (0.72 if short else 1.22, -0.05, z + 0.02), 0.05, 0.045, jag=0.1 if short else 0, seed=j), 'wood'))
	for x in (0.62, 1.2):
		parts.append((beam((x, -0.05, 1.05), (x + 0.02, -0.06, min(end, long) - 0.12), 0.05, 0.05, seed=k), 'wood'))
	if not broken:
		drop = r.uniform(0.62, 0.95)
		parts.append((cloth(lambda u, v: (0.10 + 1.1 * u, -0.10 - 0.10 * math.sin(math.pi * u) * (0.5 + 0.5 * math.sin(v * 9)), 1.15 + (long - 1.4) * (1 - v * drop)), 1.1, (long - 1.4) * drop, 5, 8), 'cloth'))
	return parts


def mill(name):
	"""A windmill of boards on a stone foot, its sails a node `sails` at its head: clip `turn`"""
	state = step(name)
	made = Bleak(name, dense=0.8, reach=0.7, picture=1024)
	r = made.r
	made.add(heap(9.2, 8.4, 0.3, 205), MIRE)
	wood = (WOOD, burning(WOOD, 0.9, 1.5, 0.45), BURNT)[state]
	skin = (BOARDS, burning(BOARDS, 0.85, 2.6, 0.4), BURNT)[state]
	sides, foot, head = 8, 2.55, 1.5
	stone_high, high = 2.2, 7.4

	def ring(t, k):
		radius = foot + (head - foot) * t
		angle = TAU * (k + 0.5) / sides
		return vec(math.cos(angle) * radius, math.sin(angle) * radius, high * t)

	low = stone_high / high
	stone_paint = WALLS(wide=0.52, high=0.25) if state == 0 else WALLS(wide=0.52, high=0.25, char=0.5, char_from=-0.5)
	for k in range(sides):
		a, b, c, d = ring(0, k), ring(0, k + 1), ring(low, k + 1), ring(low, k)
		wide = float(np.linalg.norm(b - a))
		run = k * 2.05
		made.add(Shape([a, b, c, d], [(0, 1, 2, 3)], [(run, 0, 0), (run + wide, 0, 0), (run + wide * 0.94, stone_high, 0), (run + wide * 0.06, stone_high, 0)]), stone_paint)
	made.add(tube([ring(low, k) * (1.03, 1.03, 1) for k in range(sides)], 0.13, 6, closed=True, flat=1.3), wood)
	count = 5
	for k in range(sides):
		stands = state < 2 or k in (1, 2, 5)
		for j in range(count):
			u = (j + 0.5) / count
			bottom = ring(low, k) * (1 - u) + ring(low, k + 1) * u
			top = ring(1, k) * (1 - u) + ring(1, k + 1) * u
			reach = 1.0
			jag = 0.0
			if state == 0 and r.random() < 0.06:
				continue
			if state == 1 and (r.random() < 0.10 or (k in (5, 6) and j in (1, 2, 3))):
				reach, jag = r.uniform(0.3, 0.7), 0.3
			if state == 2:
				reach, jag = r.uniform(0.25, 0.85) if stands else r.uniform(0.03, 0.3), 0.3
			end = bottom + (top - bottom) * reach
			middle_angle = math.degrees(TAU * (k + 1) / sides)
			made.add(beam(bottom, end, float(np.linalg.norm(ring(low, k + 1) - ring(low, k))) / count - 0.02, 0.05, roll=middle_angle + 90, steps=2, taper=1 - 0.40 * reach, jag=jag, seed=k * 10 + j), skin)
		post_top = 1.0 if state < 2 else (0.55 + 0.4 * r.random() if stands else low + 0.12 * r.random())
		made.add(timber(ring(low, k), ring(post_top, k), 0.2, 0.2, 720 + k, 4, 0.02, jag=0.4 if state == 2 else 0), wood)
	if state < 2:
		for t in (0.62, 0.99):
			for k in range(sides):
				made.add(timber(ring(t, k) * (1.01, 1.01, 1), ring(t, k + 1) * (1.01, 1.01, 1), 0.13, 0.15, 740 + k, 2, 0.01), wood)
		# the cap: a boat turned over, its ridge along y
		cap = SLATE(wide=0.3, high=0.26) if state == 0 else burning(SLATE(wide=0.3, high=0.26), 0.8, 7.2, 0.4)
		made.add(tube([(0, -1.75, high + 0.05), (0, 1.9, high + 0.05)], 0.0, 4) if False else timber((0, -1.9, high + 0.1), (0, 2.1, high + 0.12), 0.3, 0.3, 760, 3, 0.03), wood)
		for side in (0, 180):
			lean = roof(4.0, 2.35, 6, 7, 0.07, 0.10, 0.08, ground_holes([(0.62, 0.4, 0.3, 0.4)], seed=8) if state == 1 and side else None, 71 + side)
			made.add(lean.turn(52).move(0, 0, high + 1.75).turn(0, 0, side + 90), cap)
		for y in (-1.8, 1.85):
			made.add([each.move(0, y, high - 0.05) for each in _gable(1.42, 1.72, 7)], skin)
		home_door = Home(made, state, 5.0, 2 * foot * math.cos(math.pi / 8) - 0.35, 3, 1, seed=8)
		home_door.opening(0, 0.0, 0.25, 1.1, 1.75, 'door')
		for z, width in ((3.6, 0.6), (5.6, 0.5)):
			y = -(foot + (head - foot) * z / high) * math.cos(math.pi / 8)
			made.add(hewn(width, 0.1, 0.75, 0.01).move(0, y - 0.0, z), (DIM if z < 4 else DARK) if state == 0 else FIRE)
			for side in (-1, 1):
				made.add(beam((side * width / 2, y - 0.06, z - 0.08), (side * width / 2, y - 0.02, z + 0.83), 0.1, 0.1), wood)
			made.add(beam((-width / 2 - 0.12, y - 0.07, z - 0.06), (width / 2 + 0.12, y - 0.07, z - 0.06), 0.12, 0.09), wood)
		axle = (0, -2.35, high + 0.62)
		node = made.node('sails', axle)
		made.add(tube([(0, -1.6, high + 0.60), (0, -2.75, high + 0.63)], 0.17, 9), wood)
		made.add(turned([(0.30, -0.14), (0.32, 0.06), (0.16, 0.20), (0.0, 0.24)], 10).turn(90, 0, 0).move(axle[0], axle[1] - 0.12, axle[2]), RUST, node=node)
		sheet_ = torn('wind', 1.1, 3.3, 0.35, 0.75, sign=False)(base='#8f8674', hem='#6d6458')
		for k in range(4):
			for shape, kind in sail(state, k):
				made.add(shape.turn(0, 90 * k + 22, 0).move(*axle), wood if kind == 'wood' else sheet_, node=node)
		keys = [(24.0 * t / 8, (0, 45.0 * t, 0)) for t in range(9)]
		made.clip('turn', sails=keys)
	else:
		made.add(heap(4.6, 4.4, 1.0, 206, lumps=0.5).move(0, 0, 0.3), ASHES)
		for k in range(14):
			angle, long = r.uniform(0, math.pi), r.uniform(1.2, 2.8)
			x, y, z = r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(0.9, 1.7)
			made.add(timber((x - math.cos(angle) * long / 2, y - math.sin(angle) * long / 2, z), (x + math.cos(angle) * long / 2, y + math.sin(angle) * long / 2, z + r.uniform(-0.3, 0.9)), 0.17, 0.18, 780 + k, 2, 0.03, jag=0.3, jag_start=0.2), COALS(ember=0.4) if k % 5 == 0 else BURNT)
		# the sails lie before it, the stone they ground with against the wall
		for k, (at, turn, tilt) in enumerate((((0.6, -3.1, 0.35), 74, 4), ((-1.4, -3.4, 0.25), -58, -5))):
			for shape, kind in sail(1, k):
				made.add(shape.turn(-90 + tilt, 0, turn).move(*at), BURNT if kind == 'wood' else torn('wind', 1.1, 3.3, 0.8, 0.9, sign=False)(base='#6b6257', hem='#4d453f'))
		made.add(tube([(2.65, -1.6, 0.62), (2.85, -1.72, 0.66)], 0.66, 18), STONE)
		made.add(tube([(2.62, -1.58, 0.61), (2.88, -1.74, 0.665)], 0.13, 8), DARK)
		rubble(made, 18, (-3.6, 3.6), (-3.4, 3.2), STONE, (0.16, 0.5))
	weeds(made, spread(r, 18, 8.6, 7.8, hollow=0.72), ('dry_grass', 'grey_grass', 'dead_dock') if state < 2 else ('burnt_straw', 'dry_grass', 'burnt_straw'))
	return made


def _gable(half, high, count):
	"""Boards that close the end of a roof"""
	made = []
	for k in range(count):
		x = -half + 2 * half * (k + 0.5) / count
		made.append(beam((x, 0, 0), (x, 0, high * (1 - abs(x) / half) + 0.12), 2 * half / count - 0.015, 0.05, seed=k))
	return made


STEPS = ('', '_burning', '_ruin')
THINGS = {
	**{f'farmhouse_{k}{each}': farmhouse for k in (1, 2, 3) for each in STEPS}, **{f'barn_1{each}': barn for each in STEPS}, **{f'mill_1{each}': mill for each in STEPS},
}
