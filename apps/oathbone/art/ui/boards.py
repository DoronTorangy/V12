"""
What the pause menu is cut into: one strong thing of each people, which stands before the held fight.

	<python with numpy> -B art/ui/boards.py [<people> ...]

Writes `public/images/ui/<people>/board.webp`: cut in nine by `border-image` (`src/look/hudMenu.css` has the same cuts, `CUT`), so that it is as high
as its lines need. What is at its head and foot keeps its form; its middle is drawn out, and holds nothing that would show it.
"""
import sys

import frames
from frames import lashed
from stuffs import *  # noqa: F403
from stuffs import PEOPLES, Sheet, Stuff

WIDE, HIGH = 920, 1240
# top, right, bottom, left
CUT = (330, 150, 250, 150)
S = 2


def coloured(k):
	return lambda shape, seed: k


def hatch(sheet):
	"""Brinehold: the hatch of a sunken ship, stood up. Tarred planks behind iron bands, a ring to lift it by, rope, weed and barnacles at its foot"""
	shape = sheet.shape
	x, y = places(shape)
	body = rect(shape, 62, 118, WIDE - 62, HIGH - 58, 10)
	sheet.put(planks(shape, 3, 132, ('#0b0a09', '#211b16', '#463a2f'), upright=True, gap=5, wet=0.35), ragged(body, 4, 7, 60), 0, 12)
	beam = lambda seed, up=False: timber(shape, seed, ('#14100d', '#40342a', '#7d6b57'), up, wet=0.2)  # noqa: E731
	for k, (x0, x1) in enumerate(((44, 116), (WIDE - 116, WIDE - 44))):
		sheet.put(beam(11 + k, True), ragged(rect(shape, x0, 96, x1, HIGH - 40, 5), 12 + k, 4, 80), 20, 14)
	for k, (y0, y1) in enumerate(((92, 176), (HIGH - 132, HIGH - 56))):
		sheet.put(beam(21 + k), ragged(rect(shape, 22, y0, WIDE - 22, y1, 5), 22 + k, 4, 80), 30, 15)
	metal = iron(shape, 31, 0.62)
	for y0 in (206, HIGH - 214):
		sheet.stain('#5a2c16', smooth(np.abs(y - y0 - 60), 70, 0) * smooth(noise(shape, (26, 130), int(y0), 3), 0.0, 1.0) * (np.abs(x - WIDE / 2) < WIDE / 2 - 70) * 0.45)
		sheet.put(metal, ragged(rect(shape, 34, y0, WIDE - 34, y0 + 44, 3), y0, 3, 26), 34, 7)
		for px in (62, 170, WIDE / 2, WIDE - 170, WIDE - 62):
			bolt(sheet, px, y0 + 22, 13, 34, int(px), 0.62)
	# the ring it was lifted by
	plate = ragged(disc(shape, WIDE / 2, 132, 58), 41, 3, 24)
	sheet.put(metal, plate, 40, 8)
	ring_ = np.abs(np.hypot(x - WIDE / 2, (y - 156) * 1.05) - 62) - 11
	sheet.put(iron(shape, 42, 0.45), ring_, 52, 11)
	sheet.put(metal, ragged(rect(shape, WIDE / 2 - 20, 84, WIDE / 2 + 20, 116, 6), 43, 2, 16), 58, 8)
	# rope at two corners, an end let down
	for cx, seed in ((74, 51), (WIDE - 150, 61)):
		for k in range(6):
			rope(sheet, [(cx + k * 15, 78), (cx + k * 15 + 12, 192)], 17, seed + k, 46)
	rope(sheet, [(WIDE - 70, 170), (WIDE - 44, 260), (WIDE - 52, 318)], 17, 71, 36)
	low = smooth(y, HIGH - 170, HIGH - 60) * smooth(noise(shape, 110, 81, 3), 0.1, 0.8)
	sheet.soak('#4d6a4a', smooth(y, HIGH - 240, HIGH - 50) * 0.7)
	line_ = np.abs(y - (HIGH - 226) - noise(shape, 260, 82, 4) * 30)
	sheet.stain('#c4bfae', smooth(line_, 12, 0) * smooth(noise(shape, 44, 83, 4), -0.4, 0.6) * 0.4)
	barnacles(sheet, 110, 84, low, (6, 17))
	# weed hung on the lower beam
	r = np.random.default_rng(91)
	for _ in range(34):
		px, long = r.choice([r.uniform(30, 230), r.uniform(WIDE - 260, WIDE - 40)]), r.uniform(30, 120)
		way = [(px + np.sin(k * 0.8 + px) * 5, HIGH - 134 + long * k / 7) for k in range(8)]
		d, along = line(shape, way, r.uniform(5, 10))
		sheet.put(cloth(shape, 92, ('#0b120d', '#1c2c1e', '#3b5138')), d + along / long * 3, 40, 3) if _ < 14 else sheet.stain('#141f16', np.clip(0.5 - d - along / long * 3, 0, 1) * 0.9, 0.5, 2)
	return sheet


def tablet(sheet):
	"""Coldforge: a clay tablet, broken through and held by iron, that has not cooled all through. Its head is the mouth of a kiln"""
	shape = sheet.shape
	x, y = places(shape)
	arch = any_of(rect(shape, 50, 260, WIDE - 50, HIGH - 50, 26), np.hypot((x - WIDE / 2) / 1.42, y - 300) - 250 + 24)
	slab, crack = clay(shape, 5, 420, ('#130d0b', '#2f201a', '#644637'), 4.0)
	sheet.put(slab, ragged(arch, 3, 9, 90), 0, 22)
	inner = any_of(rect(shape, 118, 300, WIDE - 118, HIGH - 118, 16), np.hypot((x - WIDE / 2) / 1.42, y - 320) - 184)
	sheet.sink(ragged(inner, 4, 5, 60), 15, 12, 0.42)
	r = np.random.default_rng(8)
	breaks = np.full(shape, 1e6, np.float32)
	for points in ([(60, 300), (170, 268), (250, 320), (300, 250)], [(WIDE - 50, 208), (WIDE - 150, 290), (WIDE - 190, 250)], [(56, HIGH - 190), (170, HIGH - 150), (320, HIGH - 178), (430, HIGH - 92), (450, HIGH - 40)], [(WIDE - 60, HIGH - 120), (WIDE - 210, HIGH - 190), (WIDE - 300, HIGH - 100), (WIDE - 330, HIGH - 40)]):
		way = [points[0]]
		for a, b in zip(points, points[1:]):
			way += [(a[0] + (b[0] - a[0]) * t + r.normal() * 9, a[1] + (b[1] - a[1]) * t + r.normal() * 9) for t in (0.33, 0.66, 1)]
		breaks = np.minimum(breaks, line(shape, way, 9)[0] + noise(shape, 22, len(way), 3) * 5)
	sheet.sink(breaks, 20, 8, 0.8)
	sheet.shine('#e8420c', smooth(breaks, 0, -5) * 0.6 + smooth(breaks, 34, 0) * 0.035)
	sheet.shine('#c8380a', crack * smooth(y, HIGH - 240, HIGH - 60) * smooth(noise(shape, 120, 22, 3), 0.0, 0.8) * 0.4)
	# the mouth of the kiln, in its head: bars, and what is left of a fire behind them
	mouth = any_of(rect(shape, WIDE / 2 - 120, 150, WIDE / 2 + 120, 206, 4), np.hypot((x - WIDE / 2) / 1.2, y - 150) - 100)
	mouth = np.maximum(mouth, y - 206)
	sheet.sink(mouth, 34, 10, 0.92)
	coals = cells(shape, 26, 31, 0.5)[0]
	sheet.shine('#d2390a', smooth(mouth, -6, -20) * smooth(y, 128, 204) * (smooth(coals, 7, 0) * 0.75 + 0.05) * smooth(noise(shape, 60, 32, 3), -0.5, 0.6))
	black = iron(shape, 51, 0.16, ('#0a0a0b', '#1e1d20', '#403e44'), 1.8)
	for k in range(-3, 4):
		sheet.put(black, np.maximum(ragged(line(shape, [(WIDE / 2 + k * 34, 40), (WIDE / 2 + k * 34, 214)], 12)[0], k + 9, 1.5, 14), np.hypot((x - WIDE / 2) / 1.2, y - 150) - 108), 6, 5)
	rim, _ = clay(shape, 15, 200, ('#17100d', '#4a3328', '#8a6350'), 2.0)
	thumb = np.cos(np.arctan2(y - 150, x - WIDE / 2) * 34) * 0.5 + 0.5
	sheet.put(rim, ragged(np.maximum(np.abs(np.hypot((x - WIDE / 2) / 1.2, y - 150) - 112) - 17 + thumb * 6, y - 212), 33, 3, 20), 16, 14)
	sheet.put(black, ragged(rect(shape, WIDE / 2 - 160, 204, WIDE / 2 + 160, 226, 3), 52, 2, 22), 20, 6)
	# staples over the breaks
	for cx, cy, lean in ((190, 284, 1.2), (WIDE - 148, 268, 2.0), (232, HIGH - 164, 1.4), (WIDE - 236, HIGH - 160, 1.0), (440, HIGH - 76, 0.1), (WIDE - 322, HIGH - 70, 0.2)):
		dx, dy = np.cos(lean) * 34, np.sin(lean) * 34
		sheet.put(black, ragged(line(shape, [(cx - dx, cy - dy), (cx + dx, cy + dy)], 17)[0], int(cx), 2, 16), 20, 7)
		for side in (-1, 1):
			sheet.put(black, ragged(disc(shape, cx + dx * side, cy + dy * side, 14), int(cx) + side, 2, 14), 23, 8)
	# slag over one shoulder and off the foot
	glass, flow = slag(shape, 61), np.full(shape, 1e6, np.float32)
	for cx, top, long, wide in ((92, 236, 130, 30), (118, 220, 200, 20), (142, 210, 70, 30), (72, 262, 90, 20), (WIDE - 96, HIGH - 84, 60, 24), (WIDE - 120, HIGH - 84, 92, 16), (WIDE - 150, HIGH - 84, 40, 26)):
		flow = np.minimum(flow, line(shape, [(cx, top), (cx + 3, top + long)], wide)[0])
		flow = np.minimum(flow, disc(shape, cx + 3, top + long, wide * 0.68))
	sheet.put(glass, flow + noise(shape, 30, 62, 3) * 7, 20, 14)
	sheet.stain('#070505', smooth(noise(shape, 240, 71, 4) + smooth(y, 380, 60) * 0.7, 0.3, 1.5) * 0.55, 0.08)
	sheet.stain('#22302b', smooth(noise(shape, 150, 41, 5, 0.6), 0.6, 0.8) * smooth(y, 400, 260) * 0.5, 0.5)
	return sheet


def stretched(sheet):
	"""Windhollow: a hide stretched in a frame of wind-bleached poles by its lacing; two great horns at its head, teeth and hair that hang"""
	shape = sheet.shape
	x, y = places(shape)
	edge = 150 + 14 * np.abs(np.sin(y / 74 * np.pi / 1.0)) ** 0.6
	top = 214 + 15 * np.abs(np.sin((x - 150) / 88 * np.pi)) ** 0.6
	skin = np.maximum.reduce([edge - x, x - (WIDE - edge), top - y, y - (HIGH - top + 74)]).astype(np.float32)
	sheet.put(hide(shape, 5, ('#1b120b', '#40301f', '#765b3e'), 520), ragged(skin, 6, 6, 40), 0, 7)
	sheet.soak('#2a170c', smooth(skin, -120, -4) * 0.8)
	# (a brand on it, at its head: the grass and the wind)
	for k in range(3):
		wave = [(WIDE / 2 - 120 + t * 240, 268 + k * 20 + np.sin(t * 5 + k * 0.7) * 13) for t in np.linspace(0, 1, 14)]
		sheet.stain('#0f0805', np.clip(0.8 - line(shape, wave, 8 - k * 1.5)[0] * 0.5 + noise(shape, 12, 90 + k, 3), 0, 1) * 0.8, 0.05, -2)
	pale = lambda seed, up=False: timber(shape, seed, ('#352d25', '#7b6f60', '#b0a493'), up, wet=0.05)  # noqa: E731

	def pole(points, thick, seed, z, up=False):
		d, along = line(shape, points, thick)
		knots = smooth(np.abs(((along + seed * 61) % 210) - 105), 16, 0) * 6
		sheet.put(pale(seed, up), d - knots + noise(shape, 90, seed, 3) * 5, z, thick * 0.45)

	sinew = ('#2a1f15', '#7a6548', '#b39c76')
	# laced to the poles, over and over
	lace = bone(shape, 31, sinew)
	r = np.random.default_rng(32)
	for k in range(int((HIGH - 380) / 74) + 1):
		py = 226 + k * 74 + 30
		for px, out in ((166, 84), (WIDE - 166, WIDE - 84)):
			if py < HIGH - 170:
				sheet.put(lace, line(shape, [(px, py + r.normal() * 3), (out, py - 26)], 6)[0], 14, 3)
				sheet.put(lace, line(shape, [(px, py + r.normal() * 3), (out, py + 24)], 6)[0], 13, 3)
				sheet.sink(disc(shape, px, py, 7), 5, 3, 0.8)
	for k in range(8):
		px = 194 + k * 76
		for py, out in ((230, 158), (HIGH - 156, HIGH - 92)):
			sheet.put(lace, line(shape, [(px, py), (px - 24, out)], 6)[0], 14, 3)
			sheet.put(lace, line(shape, [(px, py), (px + 24, out)], 6)[0], 13, 3)
			sheet.sink(disc(shape, px, py, 7), 5, 3, 0.8)
	pole([(84, 70), (78, 600), (86, HIGH - 26)], 36, 41, 20, True)
	pole([(WIDE - 82, 74), (WIDE - 88, 640), (WIDE - 80, HIGH - 24)], 36, 42, 20, True)
	pole([(14, 146), (WIDE / 2, 154), (WIDE - 12, 142)], 38, 43, 34)
	pole([(20, HIGH - 86), (WIDE / 2, HIGH - 80), (WIDE - 18, HIGH - 90)], 36, 44, 34)
	for cx in (82, WIDE - 84):
		for cy in (147, HIGH - 86):
			for turn in (1, -1):
				for k in range(-2, 3):
					dx, dy = 32, 32 * turn
					sheet.put(lace, line(shape, [(cx - dx + k * 9, cy - dy), (cx + dx + k * 9, cy + dy)], 7.5)[0], 56 + turn * 2, 4)
	# the horns, grown from a skull's brow in the middle
	for side in (-1, 1):
		way = [(WIDE / 2 + side * (46 + 250 * np.sin(t * 1.35)), 138 - 88 * (1 - np.cos(t * 1.75))) for t in np.linspace(0, 1, 16)]
		body = np.full(shape, 1e6, np.float32)
		for k, (a, b) in enumerate(zip(way, way[1:])):
			body = np.minimum(body, line(shape, [a, b], 58 - k * 3.5)[0])
		rings = np.sin(np.hypot(x - WIDE / 2, y - 200) / 5.2) * 2.4 * smooth(np.abs(x - WIDE / 2), 260, 90)
		sheet.put(horn(shape, 50 + side), body + rings, 58, 24)
	brow = any_of(np.hypot((x - WIDE / 2) / 1.5, y - 142) - 42, rect(shape, WIDE / 2 - 34, 146, WIDE / 2 + 34, 232, 24))
	sheet.put(bone(shape, 53, ('#3a2e20', '#8d7d64', '#cdbfa2'), True), ragged(brow, 54, 4, 40), 62, 20)
	for side in (-1, 1):
		sheet.sink(np.hypot((x - WIDE / 2 - side * 36) / 1.25, y - 158) - 13, 26, 9, 0.9)
		sheet.sink(np.hypot((x - WIDE / 2 - side * 10) / 0.6, y - 216) - 10, 14, 6, 0.85)
	sheet.sink(line(shape, [(WIDE / 2 - 4, 112), (WIDE / 2 + 5, 140), (WIDE / 2 - 2, 176)], 2)[0], 5, 3, 0.6)
	# hair and teeth that hang from the pole
	for px, long in ((214, 92), (226, 70), (238, 104), (WIDE - 232, 88), (WIDE - 220, 112), (WIDE - 208, 74)):
		d, along = line(shape, [(px, 160), (px + 4, 160 + long * 0.6), (px, 160 + long)], 7)
		sheet.put(hide(shape, px, ('#1d120c', '#3b281b', '#5b4330')), d, 40, 4)
		sheet.put(bone(shape, px, ('#3a2e20', '#8a7960', '#c4b596')), poly(shape, [(px - 7, 158 + long), (px + 8, 158 + long), (px + 1, 192 + long)]), 44, 8)
	return sheet


def shrine(sheet):
	"""Mothveil: a moth-lamp's screen. Old silk in a pointed frame of violet wood and ivory ribs, a lamp in its point, eaten and dusty"""
	shape = sheet.shape
	x, y = places(shape)
	half = (WIDE / 2 - 74) * np.clip((y - 30) / 250, 0, 1) ** 0.62
	arch = np.maximum(np.abs(x - WIDE / 2) - half, y - (HIGH - 70)).astype(np.float32)
	arch = np.where(y < 30, np.hypot(x - WIDE / 2, y - 30), arch).astype(np.float32)
	# (the slope of the point counted in: the frame as thick there as down the sides)
	slope = np.where((y > 30) & (y < 280), 0.62, 1.0)
	arch = arch * slope
	wood = timber(shape, 3, ('#0b0710', '#24182f', '#483757'), True, wet=0.35)
	spread, eaten = silk(shape, 11, ('#120d17', '#2e2536', '#5a4d60'), 1.2)
	eaten = smooth(noise(shape, 54, 14, 3) + smooth(y, HIGH - 260, HIGH - 90) * 0.9 + smooth(y, 360, 200) * 0.1, 1.12, 1.24)
	sheet.put(Stuff(np.full((*shape, 3), 0.03, np.float32), np.zeros(shape, np.float32), 0.0), arch + 24, -10, 4)
	sheet.put(spread, arch + 26 + eaten * 90, 0, 3)
	lampglow = np.exp(-(np.hypot(x - WIDE / 2, (y - 178) * 0.9) / 150) ** 2)
	sheet.shine('#c89a4a', lampglow * (arch < -30) * 0.2)
	sheet.put(wood, ragged(np.maximum(arch, -(arch + 40)), 21, 2, 60), 18, 15)
	ivory = lambda seed, up=False: bone(shape, seed, ('#4d4238', '#a19382', '#ddd2be'), up)  # noqa: E731
	sheet.put(ivory(31, True), ragged(np.abs(arch + 46) - 5, 32, 1.4, 30), 14, 5)
	sheet.put(ivory(33, True), ragged(np.abs(arch + 3) - 4.5, 34, 1.4, 30), 22, 5)
	# ribs of the pointed head, from the lamp outward
	for turn in (-1.15, -0.72, 0.72, 1.15):
		far = [(WIDE / 2 + np.sin(turn) * k, 178 + np.cos(turn) * k * 0.9) for k in np.linspace(62, 210, 8)]
		d, _ = line(shape, far, 7)
		sheet.put(ivory(35), np.maximum(d, arch + 48), 9, 4)
	gold = iron(shape, 42, 0.0, ('#3a2c16', '#8a6f3f', '#e2c88a'))
	# the lamp: glass in a cage of gold
	glass = np.hypot((x - WIDE / 2) / 0.8, y - 178) - 44
	sheet.put(Stuff(np.full((*shape, 3), colour('#5a4322'), np.float32), np.zeros(shape, np.float32), 0.8), glass, 24, 26)
	sheet.shine('#e0a848', np.clip(1 - np.hypot(x - WIDE / 2, y - 186) / 40, 0, 1) ** 1.6 * 0.9)
	for k in (-1, 0, 1):
		sheet.put(gold, np.maximum(np.abs(np.hypot((x - WIDE / 2 - k * 40) / 0.8, y - 178) - 46) - 3.5, glass - 5), 40, 4)
	sheet.put(gold, ragged(rect(shape, WIDE / 2 - 28, 126, WIDE / 2 + 28, 140, 4), 43, 1, 20), 44, 6)
	sheet.put(gold, ragged(rect(shape, WIDE / 2 - 24, 218, WIDE / 2 + 24, 230, 4), 44, 1, 20), 44, 6)
	sheet.put(gold, line(shape, [(WIDE / 2, 52), (WIDE / 2, 128)], 5)[0], 30, 3)
	# foot and finials
	sheet.put(wood, ragged(rect(shape, 36, HIGH - 112, WIDE - 36, HIGH - 54, 8), 51, 2, 60), 26, 16)
	sheet.put(ivory(52), ragged(rect(shape, 50, HIGH - 92, WIDE - 50, HIGH - 80, 3), 53, 1.4, 40), 32, 5)
	for cx in (94, WIDE - 94):
		for cy in (300, HIGH - 84):
			sheet.put(gold, ragged(disc(shape, cx, cy, 15), int(cx + cy), 1, 14), 40, 10)
	sheet.put(ivory(54, True), poly(shape, [(WIDE / 2 - 13, 52), (WIDE / 2 + 13, 52), (WIDE / 2, 2)]), 40, 9)
	# moths that stayed
	for cx, cy, size, seed in ((176, 262, 34, 61), (WIDE - 150, HIGH - 126, 40, 62), (WIDE - 214, 246, 22, 63)):
		dusty = felt(shape, seed, ('#2b2028', '#75666c', '#c2b3a6'))
		for side in (-1, 1):
			wing = poly(shape, [(cx + side * 2, cy - 10), (cx + side * size * 1.3, cy - size * 0.75), (cx + side * size * 1.2, cy + 5), (cx + side * size * 0.8, cy + size * 0.65), (cx + side * 2, cy + 10)])
			sheet.put(dusty, ragged(wing, seed + side, 4, 20), 34, 5)
			sheet.stain('#1a1016', smooth(np.abs(disc(shape, cx + side * size * 0.75, cy - size * 0.22, size * 0.2)), 4, 1) * 0.8)
		sheet.put(dusty, line(shape, [(cx, cy - size * 0.5), (cx, cy + size * 0.55)], size * 0.3)[0], 40, 6)
	r = np.random.default_rng(71)
	for _ in range(24):
		x0, y0, long, slope_ = r.choice([r.uniform(90, 260), r.uniform(WIDE - 330, WIDE - 110)]), r.choice([r.uniform(250, 330), r.uniform(HIGH - 200, HIGH - 110)]), r.uniform(50, 170), r.uniform(-0.4, 0.4)
		way = [(x0 + long * t, y0 + np.sin(t * np.pi) * long * 0.24 + slope_ * long * t) for t in np.linspace(0, 1, 16)]
		sheet.put(bone(shape, 72, ('#6b6058', '#a89c8c', '#ded3bf')), np.maximum(line(shape, way, 1.8)[0], arch), 36, 1)
	sheet.stain('#8d8078', smooth(noise(shape, 6, 73, 3), 0.8, 1.6) * smooth(noise(shape, 160, 74, 3), -0.2, 0.9) * 0.35, 0.02)
	return sheet


def moth(size=150):
	"""The one that is still awake, by itself: it flies about the lamp (`hudMenu.css` folds it to beat its wings)"""
	sheet = Sheet(size, size)
	shape, mid = sheet.shape, size / 2
	dusty = felt(shape, 5, ('#4b3c44', '#97868a', '#dccfc0'))
	for side in (-1, 1):
		wing = poly(shape, [(mid + side * 2, mid - 12), (mid + side * 62, mid - 44), (mid + side * 58, mid + 4), (mid + side * 40, mid + 36), (mid + side * 2, mid + 14)])
		sheet.put(dusty, ragged(wing, 6 + side, 5, 24), 6, 5)
		sheet.stain('#241820', smooth(np.abs(disc(shape, mid + side * 38, mid - 14, 8)), 4, 1) * 0.85)
		sheet.stain('#241820', smooth(np.abs(wing + 12), 4, 0) * 0.4)
	sheet.put(dusty, line(shape, [(mid, mid - 22), (mid, mid + 28)], 13)[0], 14, 6)
	return lit(sheet, ground=False)


def door(sheet):
	"""No people's: an old oak door under iron"""
	shape = sheet.shape
	body = rect(shape, 60, 90, WIDE - 60, HIGH - 50, 8)
	sheet.put(planks(shape, 3, 118, ('#0d0a07', '#2a2015', '#594530'), upright=True, gap=5, wet=0.2), ragged(body, 4, 6, 70), 0, 12)
	metal = iron(shape, 31, 0.4)
	for y0 in (150, HIGH - 190):
		sheet.put(metal, ragged(rect(shape, 36, y0, WIDE - 36, y0 + 62, 3), y0, 3, 26), 14, 8)
		for px in (70, 200, WIDE / 2, WIDE - 200, WIDE - 70):
			bolt(sheet, px, y0 + 31, 17, 14, int(px), 0.4)
	return sheet


OBJECTS = {'brinehold': (hatch, (690, 60)), 'coldforge': (tablet, (700, 330)), 'windhollow': (stretched, (700, 262)), 'mothveil': (shrine, (690, 330)), 'oak': (door, (690, 120))}


def board(people):
	make, struck = OBJECTS[people]
	sheet = Sheet(WIDE, HIGH)
	make(sheet)
	scratches(sheet, 22, 95)
	worn_edges(sheet, 0.8)
	bleed(people, sheet, *struck, 150, 97)
	if people != 'oak':
		bleed(people, sheet, 210, HIGH - 150, 110, 98, 0.6)
	return lit(sheet)


if __name__ == '__main__':
	for each in [each for each in sys.argv[1:] if each in OBJECTS] or OBJECTS:
		save(board(each), f'{each}/board.webp', 84)
		if each == 'mothveil':
			save(moth(), 'mothveil/moth.webp')
