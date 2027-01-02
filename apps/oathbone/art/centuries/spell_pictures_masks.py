"""
What Whist, the Liarmouth, tells the truth with: a large pale mask that splits open, the pieces it breaks into, the half that is left hanging by
whoever has been seen through, its shadow with nothing clear about it but the grin, and the whispers that run from one to another as smoke does.

    /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python spell_pictures_masks.py             all of them
    … --python spell_pictures_masks.py -- truthmask halfmask                                                                     those named

They go to `public/textures/centuries/fx`. All but the whispers are painted in their own colours.
"""
import os
import sys

asked = sys.argv[sys.argv.index('--') + 1 :] if '--' in sys.argv else []
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '../../../../packages/folk/art'))
# (the folk's own are not painted again: none of them has this name)
sys.argv = [sys.argv[0], '--', 'none of them']
import numpy as np
import spells
from spells import TURN, cells, cloud, curl, line, lit_from_above, step, stroke

spells.OUT = os.path.join(HERE, '../../public/textures/centuries/fx')
P = spells.P


def sized(side):
	"""Each picture so many dots wide: the places are measured again"""
	global P
	spells.SIDE, spells.FINE = side, side * 2
	P = spells.P = spells.Place()


def rough(x, y, across, seed, octaves=4):
	return cloud(x * 0.5 + 0.5, y * 0.5 + 0.5, across, across, seed, octaves) - 0.5


def tinted(value, color):
	return np.stack([value * part for part in color], axis=-1)


def mixed(a, b, share):
	return a + (b - a) * share[..., None]


BONE = (1.0, 0.95, 0.9)
DARK = (0.1, 0.03, 0.16)


def seam(y):
	"""Where it breaks in two: never straight"""
	saw = np.abs(((y * 2.3 + 0.2) % 1) - 0.5) * 2 - 0.5
	return 0.02 + 0.13 * saw + 0.06 * (np.abs(((y * 6.1) % 1) - 0.5) * 2 - 0.5)


def mask(x, y):
	"""The face: long, hollow, the one eye larger than the other, and a grin that goes too far up on one side"""
	edge = np.hypot(x / np.maximum(0.55 + 0.17 * y, 0.1), (y + 0.02) / 0.92) - 1 + 0.07 * rough(x, y, 9, 1101)
	inside = step(0.02, -0.02, edge)
	holes = np.full(x.shape, 9.0)
	brows = np.zeros(x.shape)
	for side, wide, high, slant in ((-1, 0.19, 0.115, 0.5), (1, 0.15, 0.06, 0.75)):
		ex = x * side - 0.25
		ey = y - 0.2 - slant * ex
		holes = np.minimum(holes, np.hypot(ex / wide, ey / np.where(ey > 0, high * 0.75, high)) - 1)
		brows = np.maximum(brows, line(ey - 0.17, 0.06) * step(0.26, 0.05, np.abs(ex)))
	# (the grin: teeth, and the dark behind them)
	smile = -0.43 + 0.75 * x**2 + 0.14 * x
	half = 0.15 * np.sqrt(np.clip(1 - (x / 0.42) ** 2, 0, 1))
	in_mouth = step(0.0, 0.025, half - np.abs(y - smile))
	tooth = np.abs(((x * 7.5 + 0.5) % 1) - 0.5) * 2
	gap = 0.02 + 0.07 * tooth**2
	teeth = step(gap - 0.015, gap + 0.015, np.abs(y - smile)) * step(0.97, 0.8, tooth) * in_mouth
	eyes = step(0.08, -0.08, holes)
	nose = line(x - 0.03 - 0.05 * (0.15 - y), 0.035) * step(0.16, 0.05, y) * step(-0.2, -0.12, y)
	cheeks = np.hypot((np.abs(x) - 0.33) / 0.15, (y + 0.12) / 0.2)
	height = 0.8 * np.sqrt(np.clip(1 - np.clip(edge + 1, 0, 1) ** 2, 0, 1)) + 0.1 * brows + 0.09 * step(1, 0, cheeks) - 0.12 * eyes - 0.1 * in_mouth
	light = lit_from_above(height, 1.2)
	near, next_, _ = cells(x * 0.5 + 0.5 + 0.03 * rough(x, y, 7, 1102), y * 0.5 + 0.5 + 0.03 * rough(x, y, 7, 1103), 5, 5, 1104)
	cracks = line(next_ - near, 0.022) * step(0.42, 0.6, cloud(x * 0.5 + 0.5, y * 0.5 + 0.5, 3, 3, 1105))
	worn = 0.12 * rough(x, y, 14, 1106) - 0.2 * step(-0.3, 0, edge)
	tone = np.clip(0.42 + 0.95 * (light - 0.5) + 0.42 + worn - 0.55 * cracks - 0.45 * nose, 0.1, 1)
	color = tinted(tone, BONE)
	color = mixed(color, tinted(np.ones(x.shape), DARK), np.clip(eyes + in_mouth, 0, 1))
	color = mixed(color, tinted(0.82 + 0.3 * (y - smile), BONE), teeth)
	return color, inside


def turned(x, y, by, px, py):
	c, s = np.cos(by), np.sin(by)
	return px + (x - px) * c - (y - py) * s, py + (x - px) * s + (y - py) * c


def truthmask():
	return mask(P.x / 0.98, P.y / 0.98)


def splitting(frame):
	"""The same as it splits: the crack runs down it, the halves swing apart, what was behind it comes out, and they go to pieces"""
	t = frame / 15
	opens = 1 - (1 - np.clip((t - 0.06) / 0.5, 0, 1)) ** 2.4
	goes = np.clip((t - 0.42) / 0.58, 0, 1)
	small = 0.66
	x, y = P.x / small, (P.y + 0.12) / small
	# (what is let out: dark smoke, thick in the middle, and torn upward)
	smoke = cloud(P.u + 0.1 * np.sin(P.v * 9 + t * 4), P.v - 0.35 * t, 4, 4, 1111, 5)
	wide = 0.06 + 0.5 * opens + 0.2 * goes
	out = np.hypot(P.x / wide, (P.y - 0.1 * t) / (0.62 + 0.2 * t)) + 1.5 * (smoke - 0.5)
	dark = step(1.0, 0.45, out) * np.clip(opens * 3, 0, 1) * (1 - goes) ** 0.8
	glow = step(0.55, 0.85, smoke) + 0.9 * line(out - 0.75, 0.13)
	color = np.stack([0.14 + 0.55 * glow, 0.05 + 0.3 * glow, 0.24 + 0.75 * glow], axis=-1)
	alpha = 0.92 * dark
	near, next_, piece = cells(P.u + 0.02 * rough(P.x, P.y, 8, 1112), P.v, 9, 9, 1113)
	for side in (-1, 1):
		mx, my = turned(x - side * (0.36 * opens + 0.1 * goes), y + 0.08 * opens + 0.3 * goes**2, side * (0.36 * opens + 0.2 * goes), side * 0.1, -0.85)
		face, there = mask(mx, my)
		off = (mx - seam(my)) * side
		there = there * step(-0.012, 0.012, off)
		lip = line(off, 0.03) * there
		# (from the seam outward, a piece at a time)
		kept = step(goes * 1.5 - 0.16, goes * 1.5, 0.2 + 0.5 * piece + 0.45 * np.clip(off, 0, 1)) if goes > 0 else 1
		kept = kept * (1 - goes**3)
		there = there * kept * (1 - 0.9 * np.clip(goes * 2.5, 0, 1) * step(0.09, 0.03, next_ - near))
		face = mixed(face, np.ones(face.shape), 0.9 * lip * min(1, t * 20))
		color = mixed(color, face, there)
		alpha = np.maximum(alpha, there)
	return np.clip(color, 0, 1), alpha


def shard(kind):
	"""A piece of it: with an eye in it, with teeth, with nothing"""
	cx, cy, near_by = ((-0.27, 0.2, 0.42), (0.24, -0.38, 0.4), (0.1, 0.6, 0.42), (-0.34, -0.2, 0.36))[kind]
	color, inside = mask(cx + P.x * near_by, cy + P.y * near_by)
	random = np.random.default_rng(1120 + kind)
	corners = np.sort(random.uniform(0, TURN, 6) * 0.25 + np.arange(6) / 6 * TURN)
	out = np.full(P.x.shape, -9.0)
	for way in corners:
		out = np.maximum(out, P.x * np.cos(way) + P.y * np.sin(way) - random.uniform(0.42, 0.82))
	rim = line(out, 0.05)
	return np.clip(color + 0.35 * rim[..., None], 0, 1), inside * step(0.015, -0.015, out)


def halfmask():
	"""What is left of theirs: the one half, broken along the middle and at the chin, and about to lose more"""
	x, y = turned(P.x * 1.02 - 0.34, P.y * 1.02, -0.16, 0, 0)
	color, inside = mask(x, y)
	off = seam(y) - x
	near, next_, piece = cells(P.u + 0.03 * rough(P.x, P.y, 6, 1131), P.v, 5, 5, 1132)
	gone = step(0.62, 0.66, piece) * step(0.3, 0.1, off)
	wide = line(next_ - near, 0.035) * step(0.25, 0.5, cloud(P.u, P.v, 3, 3, 1133))
	color = mixed(color, tinted(np.ones(P.x.shape), DARK), 0.85 * wide)
	color = np.clip(color + (0.5 * line(off, 0.035))[..., None], 0, 1)
	return color, inside * step(-0.01, 0.015, off) * (1 - gone)


def shade():
	"""Its shadow: thin, bent forward under its branches, long hands, the robe gone to smoke; and in all that the grin, and two eyes"""
	x = P.x + 0.03 * rough(P.x, P.y, 5, 1141)
	y = P.y
	sway = 0.07 * np.sin(y * 5 + 1) * step(0, -0.9, y)
	wide = 0.15 + 0.2 * step(0.25, -0.9, y) + 0.05 * step(0.0, 0.3, y)
	body = step(1.05, 0.8, np.abs(x - sway) / wide) * step(0.36, 0.22, y)
	total = np.maximum(body, step(1.05, 0.8, np.hypot(x / 0.34, (y - 0.24) / 0.17)))
	head = np.hypot(x / (0.165 + 0.1 * (y - 0.45)), (y - 0.47) / 0.22)
	total = np.maximum(total, step(1.06, 0.92, head))
	for side in (-1, 1):
		lift = 0.12 if side > 0 else 0
		arm = [(0.17, 0.27), (0.46, 0.14 + lift), (0.44, -0.12 + lift), (0.62, -0.28 + 2.4 * lift)]
		total = np.maximum(total, step(0, 0.3, stroke(x * side, y, curl(arm, 8), 0.09, 0.04)))
		# (its sleeves hang from them in rags)
		rag = 0.34 * (0.35 + 0.65 * np.abs(np.sin(x * 21 + 2 * side))) * step(0.1, 0.34, x * side) * step(0.64, 0.42, x * side)
		from_arm = np.interp(x * side, [0.1, 0.3, 0.46, 0.6], [0.27, 0.22, 0.14 + lift, 0.0 + lift])
		total = np.maximum(total, 0.999 * step(0.02, -0.02, y - from_arm) * step(-0.03, 0.02, y - from_arm + rag) * step(0.08, 0.14, x * side) * step(0.62, 0.56, x * side))
		hx, hy = arm[-1]
		for way in (-0.5, -0.15, 0.2, 0.55):
			tip = (hx + 0.2 * np.sin(way + 0.3), hy - 0.2 * np.cos(way) * (1 if side < 0 else -0.6))
			total = np.maximum(total, step(0, 0.3, stroke(x * side, y, [(hx, hy), tip], 0.04, 0.008)))
		# (the branches it wears)
		for points in (
			[(0.08, 0.6), (0.2, 0.74), (0.24, 0.96)],
			[(0.16, 0.7), (0.34, 0.76), (0.44, 0.92)],
			[(0.14, 0.64), (0.32, 0.6), (0.5, 0.68)],
		):
			total = np.maximum(total, step(0, 0.3, stroke(x * side, y, curl(points, 8), 0.045, 0.008)))
	smoke = cloud(P.u + 0.1 * rough(P.x, P.y, 3, 1142), P.v, 5, 3, 1143, 5)
	foot = step(-0.98, -0.35, y + 0.8 * (smoke - 0.5))
	# (light at its edge, or nobody would see it by night)
	rim = step(0.05, 0.45, total) * step(1.0, 0.55, total) * step(0.25, 0.65, cloud(P.u, P.v, 5, 5, 1144))
	folds = line(((x - sway) / wide * 2.6 + 0.3 * np.sin(y * 7)) % 1 - 0.5, 0.13) * body * step(0.2, 0.0, y)
	light = np.clip(0.95 * rim + 0.28 * folds + 0.3 * step(0.58, 0.8, smoke), 0, 1)
	color = np.stack([0.07 + 0.62 * light, 0.03 + 0.32 * light, 0.13 + 0.87 * light], axis=-1)
	eyes = np.minimum.reduce([np.hypot((x - s * 0.085) / 0.055, (y - 0.53 - s * x * 0.45) / 0.022) for s in (-1, 1)])
	smile = 0.37 + 2.4 * x**2
	half = 0.06 * np.sqrt(np.clip(1 - (x / 0.165) ** 2, 0, 1))
	tooth = np.abs(((x * 17 + 0.5) % 1) - 0.5) * 2
	grin = step(0, 0.012, half - np.abs(y - smile)) * step(0.98, 0.75, tooth) * step(0.0, 0.008, np.abs(y - smile) - 0.005)
	shine = np.maximum(grin, step(1.1, 0.7, eyes))
	color = mixed(color, tinted(np.ones(x.shape), (1, 0.97, 1)), shine)
	return np.clip(color, 0, 1), np.clip(step(0.05, 0.3, total) * foot * (0.94 + 0.06 * light), 0, 1)


def whispers():
	"""Smoke that is hurried along: in clots, thin between them, drawn out into threads. It meets itself left and right"""
	bent = P.v + 0.1 * np.sin(P.u * TURN) * 0.6 + 0.16 * (cloud(P.u, P.v, 3, 2, 1151, 3) - 0.5)
	wide = 0.34 + 0.5 * (cloud(P.u, P.v * 0, 5, 1, 1152, 3) - 0.3)
	off = np.abs(bent - 0.5) * 2 / np.maximum(wide, 0.06)
	smoke = cloud(P.u + 0.05 * np.sin(P.v * 8), bent, 4, 7, 1153, 5)
	threads = line(np.sin((bent * 11 + 1.4 * cloud(P.u, P.v, 3, 3, 1154, 3)) * TURN), 0.22)
	body = step(1.15, 0.15, off + 1.1 * (smoke - 0.5))
	value = 0.35 + 0.5 * step(0.4, 0.8, smoke) + 0.4 * threads * body
	edge = step(1, 0.75, np.abs(P.y))
	return np.clip(value, 0, 1), np.clip(body * (0.5 + 0.55 * smoke + 0.3 * threads) * edge, 0, 1)


os.makedirs(spells.OUT, exist_ok=True)
for name, side, columns, rows, painter in (
	('truthmask', 512, 1, 1, lambda _: truthmask()),
	('splitmask', 256, 4, 4, splitting),
	('maskshards', 128, 2, 2, shard),
	('halfmask', 256, 1, 1, lambda _: halfmask()),
	('whistshade', 512, 1, 1, lambda _: shade()),
	('whispers', 512, 1, 1, lambda _: whispers()),
):
	if not asked or name in asked:
		sized(side)
		spells.write(name, columns, rows, painter)
