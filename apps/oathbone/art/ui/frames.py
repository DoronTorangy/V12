"""
The frames of the interface in play, one set for each people: what lies at the bottom of the screen (`console`), the hollows and keys set into it,
the bars' grooves, the board a tooltip is written on, the plaques of the top, the thing the pause menu is cut into.

	<python with numpy> -B art/ui/frames.py [<people> ...] [--only console,slot,...]

Writes `public/images/ui/<people>/<piece>.webp`. The console is drawn at twice the HUD's pixels and lies there at one size on every screen
(`src/look/console.ts` has the same numbers); what must stretch is cut in nine by `border-image` (`src/look/hud.css`).
"""
import sys

from stuffs import *  # noqa: F403
from stuffs import PEOPLES, Sheet, Stuff

# pictures' pixels to one of the HUD's
S = 2

# The console, in the HUD's pixels: how wide it is, how high its picture, and what is let into it (left, top, right, bottom, from the bottom left)
WIDE, HIGH = 1240, 290
FOOT = 12
START = (WIDE - 1200) / 2
MAP = (START, 227)
CARD = (START + 1200 - 248, 191)


def at(x, up):
	"""A place of the console's, from its left and up from its foot, in the picture's pixels"""
	return x * S, (HIGH - up) * S


def box(shape, x0, up0, x1, up1, round_=0):
	(ax, ay), (bx, by) = at(x0, up1), at(x1, up0)
	return rect(shape, ax, ay, bx, by, round_ * S)


def console(people):
	sheet = Sheet(WIDE * S, HIGH * S)
	{'brinehold': tarred, 'coldforge': fired, 'windhollow': laced, 'mothveil': spun}[people](sheet)
	return lit(sheet)


def let_in(sheet, frame, seed, much=7):
	"""The chart's place: a square of metal with a lip, nailed at its corners, the chart in its middle, and its column of keys"""
	shape = sheet.shape
	left, foot = START + 12.5, FOOT + 12.5
	outer, inner = box(shape, left - much, foot - much, left + 202 + much, foot + 202 + much, 3), box(shape, left - 1, foot - 1, left + 203, foot + 203, 1)
	sheet.put(frame, ragged(without(outer, inner), seed, 1.6, 30), 5, 5)
	for x in (left - much / 2, left + 101, left + 202 + much / 2):
		for up in (foot - much / 2, foot + 101, foot + 202 + much / 2):
			if x != left + 101 or up != foot + 101:
				bolt(sheet, *at(x, up), 5.5, 5, seed)
	# (the chart lies on black)
	sheet.put(Stuff(np.full((*shape, 3), 0.02, np.float32), np.zeros(shape, np.float32), 0.0), inner, -12, 2)
	return sheet


def wound(sheet, x, up, turns, high, seed, thick=9, lean=0.25):
	"""Rope wound round a beam: turn beside turn, `high` pixels from top to bottom"""
	r = np.random.default_rng(seed)
	for k in range(turns):
		left = x + k * thick * 0.93 + r.normal() * 0.6
		rope(sheet, [at(left, up + high / 2 + 1), at(left + high * lean, up - high / 2 - 1)], thick * S, seed + k, 24)
	return sheet


def tarred(sheet):
	"""Brinehold: a piece of a ship's side. Tarred planks under a rail, iron straps, the chart's place let in behind bronze, rope, an old flag"""
	shape = sheet.shape
	x, y = places(shape)
	# the planks, their upper edge broken away between the map and the card
	body = any_of(box(shape, 4, -20, 306, 246), box(shape, 200, -20, WIDE - 30, 203), box(shape, 972, -20, WIDE - 4, 212))
	sheet.put(planks(shape, 5, 56, ('#100e0d', '#30271f', '#66574a'), off=20), ragged(body, 3, 4, 46), 0, 7)
	# where the last tide stood: a crooked line of salt, dark and green under it
	line_ = np.abs(y - (HIGH - 40) * S - noise(shape, 220, 11, 4) * 26)
	tide = smooth(line_, 9, 0) * smooth(noise(shape, 40, 12, 4), -0.5, 0.5) + smooth(noise(shape, 5, 13, 2), 1.0, 1.6) * smooth(y, 200, 460) * 0.6
	sheet.soak('#4d6a4a', smooth(y, (HIGH - 52) * S, (HIGH - 6) * S) * 0.75)
	sheet.stain('#c4bfae', tide * 0.5, 0.05)
	# what is let into it: the chart, the tray in the middle, the card's
	for x0, up0, x1, up1 in ((START, 12, START + 267, 239), (START + 272, 12, CARD[0] - 5, 186), (CARD[0], 12, CARD[0] + 248, 203)):
		sheet.sink(box(shape, x0 + 3, up0 + 3, x1 - 3, up1 - 3, 3), 15, 7, 0.36)
	# the rail along the top, of one beam each, and the foot
	rail = timber(shape, 8, ('#17120f', '#4a3c30', '#8d7a63'), wet=0.12)
	sheet.put(rail, ragged(box(shape, 296, 188, 978, 209, 3), 4, 3, 60), 15, 12)
	sheet.put(timber(shape, 13, ('#17120f', '#44372c', '#83705b'), wet=0.12), ragged(box(shape, 966, 203, WIDE + 6, 225, 3), 5, 3, 60), 19, 12)
	sheet.put(timber(shape, 21, ('#17120f', '#483a2e', '#89765f'), wet=0.12), ragged(box(shape, -8, 239, 312, 261, 3), 6, 3, 60), 19, 12)
	sheet.put(timber(shape, 9, ('#100d0b', '#352b23', '#64564a'), wet=0.45), ragged(box(shape, -10, -14, WIDE + 10, 11, 2), 7, 2.5, 70), 15, 10)
	# iron straps between them, rust running from under each nail
	for left, high_ in ((289, 266), (START + 1200 - 260, 231)):
		strap = ragged(box(shape, left - 2, -10, left + 17, high_, 2), int(left), 2.2, 20)
		for up in range(20, high_, 46):
			sheet.stain('#5a2c16', runs(shape, *at(left + 8, up - 6), 60, 90, int(left) + up) * 0.4)
		sheet.put(iron(shape, int(left), 0.72), strap, 22, 5)
		for up in range(14, high_ - 8, 46):
			sheet.stain('#6b3518', runs(shape, *at(left + 7.5, up + 4), 16, 56, up) * 0.7, 0.05)
			bolt(sheet, *at(left + 7.5, up + 6), 9.5, 22, 3, 0.62)
	let_in(sheet, bronze(shape, 4), 31)
	# an old flag, sea green, thrown over the rail and nailed there
	flag = cloth(shape, 41, ('#0d1615', '#243d38', '#5a7a6c'), folds=1.3, across=52)
	hem = noise(shape, 90, 43, 4) * 20 + noise(shape, 12, 44, 2) * 5
	for x0, x1, up0, up1, seed in ((1130, 1222, 168, 228, 46),):
		swag = box(shape, x0, up0, x1, up1, 5) + hem * smooth(y, at(0, up1 - 16)[1], at(0, up0)[1])
		holes = smooth(noise(shape, 26, seed, 3) + smooth(y, at(0, up1)[1], at(0, up0)[1]) * 0.7, 1.35, 1.5)
		sheet.put(flag, swag + holes * 60, 27, 5)
		sheet.stain('#3d2a1c', smooth(noise(shape, 60, seed + 5, 4), 0.2, 1.1) * smooth(-swag, 0, 2) * (holes < 0.5) * 0.55)
	for nail in (1146, 1206):
		bolt(sheet, *at(nail, 219), 6, 30, 5, 0.6)
	# rope round the rail, one end hanging frayed
	wound(sheet, 560, 198, 7, 23, 51)
	wound(sheet, 940, 198, 4, 23, 61)
	wound(sheet, 24, 250, 6, 24, 71)
	rope(sheet, [at(30, 246), at(12, 214), at(8, 160), at(14, 120)], 15, 81, 12)
	# what grows on it
	low = smooth(y, (HIGH - 60) * S, (HIGH - 8) * S) * smooth(noise(shape, 90, 91, 3), 0.4, 0.9)
	barnacles(sheet, 80, 92, low, (3, 9))
	barnacles(sheet, 16, 93, smooth(x, 60, 0) * smooth(y, 330, 480), (6, 13))
	scratches(sheet, 26, 95)
	worn_edges(sheet)
	bleed('brinehold', sheet, *at(1010, 206), 150, 97)
	bleed('brinehold', sheet, *at(180, 244), 120, 98)
	bleed('brinehold', sheet, *at(700, 199), 90, 99, 0.5)
	return sheet


def below(shape, tops, soft=7.0):
	"""All that lies under a line across the board: `tops`, places of it (x, up) in the HUD's pixels, eased from one to the next"""
	x, y = places(shape)
	xs, ups = zip(*tops)
	fine = np.arange(shape[1]) / S
	line_ = np.interp(fine, xs, ups)
	reach = int(soft * S) | 1
	line_ = np.convolve(np.pad(line_, reach, 'edge'), np.hanning(reach * 2 + 1) / np.hanning(reach * 2 + 1).sum(), 'same')[reach:-reach]
	return ((HIGH - line_[None, :]) * S - y).astype(np.float32)


def trays(sheet, dark, deep=13, round_=5):
	"""The two places beside the chart let into the board: what is selected, the card"""
	for x0, up0, x1, up1 in ((START + 272, 12, CARD[0] - 5, 186), (CARD[0], 12, CARD[0] + 248, 203)):
		sheet.sink(box(sheet.shape, x0 + 3, up0 + 3, x1 - 3, up1 - 3, round_), deep, 8, dark)


def coil(sheet, points, thick, seed, stuff, z, dents=15):
	"""A roll of clay laid along the edge and pressed on with the thumb, a dent beside a dent"""
	d, along = line(sheet.shape, points, thick * S * 0.5 * 2)
	thumb = np.cos(along / (dents * S) * 6.283) * 0.5 + 0.5
	sheet.put(stuff, d + thumb * 5 + noise(sheet.shape, 24, seed, 3) * 3, z, thick * 0.8)
	sheet.sink(d + 7 + (1 - thumb) * 14, 5, 9, 0.18)


def fired(sheet):
	"""Coldforge: a slab out of the kiln that has broken, and is held by staples of black iron. Slag has run over it and set; it is still hot inside"""
	shape = sheet.shape
	x, y = places(shape)
	tops = [(0, 238), (14, 250), (150, 256), (296, 249), (306, 204), (420, 199), (560, 206), (690, 201), (840, 207), (962, 202), (972, 222), (1100, 227), (1226, 220), (1240, 206)]
	slab, crack = clay(shape, 5, 300, ('#130d0b', '#34231c', '#6b4a39'), 3.0)
	sheet.put(slab, ragged(any_of(both(below(shape, tops, 5), box(shape, 5, -30, WIDE - 5, 300))), 3, 5, 60), 0, 12)
	trays(sheet, 0.42)
	# the great breaks, right through: along them it still glows, near the foot
	breaks = np.full(shape, 1e6, np.float32)
	r = np.random.default_rng(8)
	for x0, x1 in ((296, 318), (478, 430), (742, 790), (966, 958), (1150, 1190)):
		points = [at(x0 + (x1 - x0) * k / 9 + r.normal() * 7 * (0 < k), 262 - k * 30) for k in range(10)]
		breaks = np.minimum(breaks, line(shape, points, 5 + r.random() * 3)[0] + noise(shape, 14, int(x0), 3) * 3)
	sheet.sink(breaks, 13, 5, 0.75)
	hot = smooth(y, (HIGH - 150) * S, (HIGH - 5) * S) * smooth(noise(shape, 150, 21, 3), -0.35, 0.7)
	sheet.shine('#e8420c', smooth(breaks, 0.5, -4) * hot * 0.62 + smooth(breaks, 22, 0) * hot * 0.05)
	sheet.shine('#e0480f', crack * smooth(y, (HIGH - 60) * S, HIGH * S) * smooth(noise(shape, 90, 22, 3), 0.1, 0.8) * 0.4)
	# its rim: rolls of clay pressed on with the thumb
	roll, _ = clay(shape, 15, 160, ('#17100d', '#4a3328', '#8a6350'), 2.0)
	coil(sheet, [at(-6, 246), at(150, 254), at(300, 247)], 15, 31, roll, 9)
	coil(sheet, [at(300, 198), at(480, 199), at(640, 204), at(800, 202), at(968, 200)], 11, 32, roll, 7)
	coil(sheet, [at(966, 218), at(1100, 224), at(1246, 215)], 13, 33, roll, 9)
	# a glaze, once: dull green-black, left in patches
	sheet.stain('#22302b', smooth(noise(shape, 120, 41, 5, 0.6), 0.55, 0.75) * smooth(y, 80, 300) * 0.55, 0.5)
	black = iron(shape, 51, 0.16, ('#0a0a0b', '#1e1d20', '#3f3d43'), 1.6)
	# staples over the breaks
	for cx, up, half, lean in ((302, 226, 19, 3), (314, 120, 17, -4), (312, 40, 17, 2), (964, 180, 18, 3), (962, 92, 17, -3), (958, 30, 17, 2), (470, 192, 17, 4), (752, 194, 17, -4), (1156, 212, 16, 3)):
		sheet.put(black, ragged(line(shape, [at(cx - half, up - lean), at(cx + half, up + lean)], 15)[0], cx, 1.6, 14), 14, 6)
		for side in (-1, 1):
			sheet.put(black, ragged(disc(shape, *at(cx + half * side, up + lean * side), 11), cx + side, 1.5, 12), 16, 7)
	let_in(sheet, black, 31, 8)
	# slag over the rim and over a corner of the chart's iron, run down and set
	glass = slag(shape, 61)
	flow = np.full(shape, 1e6, np.float32)
	for cx, up, long, wide in ((30, 256, 60, 15), (44, 256, 104, 10), (62, 256, 34, 14), (14, 250, 88, 9), (612, 206, 26, 13), (630, 206, 40, 9), (648, 206, 18, 12), (1196, 222, 52, 13), (1212, 222, 90, 9), (1228, 220, 40, 13)):
		flow = np.minimum(flow, line(shape, [at(cx, up), at(cx + 2, up - long)], wide * S * 0.5 + 6)[0])
		flow = np.minimum(flow, disc(shape, *at(cx + 2, up - long), wide * S * 0.36))
	sheet.put(glass, flow + noise(shape, 22, 62, 3) * 5, 12, 12)
	# soot up from the foot, ash in what lies flat
	sheet.stain('#070505', smooth(noise(shape, 200, 71, 4) + smooth(y, 300, HIGH * S) * 0.9, 0.35, 1.5) * 0.55, 0.08)
	sheet.stain('#6f665f', smooth(noise(shape, 7, 72, 3), 1.0, 1.7) * smooth(noise(shape, 120, 73, 3), 0, 0.8) * 0.5, 0.02)
	scratches(sheet, 20, 95)
	worn_edges(sheet, 0.8)
	bleed('coldforge', sheet, *at(1050, 212), 120, 97)
	bleed('coldforge', sheet, *at(206, 246), 95, 98)
	bleed('coldforge', sheet, *at(820, 194), 80, 99)
	return sheet


def lashed(sheet, x, up, turns, high, seed, step=6.0, colours=('#2c2016', '#6f583d', '#a88f69')):
	"""Sinew wound round a pole, tight and thin"""
	r = np.random.default_rng(seed)
	stuff = bone(sheet.shape, seed, colours)
	for k in range(turns):
		left, lean = x + k * step * 0.62, 2.5 + r.normal() * 1.2
		d, _ = line(sheet.shape, [at(left - lean, up + high / 2), at(left + lean, up - high / 2)], 3.1 * S)
		sheet.put(stuff, d, 26 + (k % 2) * 1.5, 3)


def laced(sheet):
	"""Windhollow: hides sewn together and drawn over poles bleached by the wind, hanging between their lashings; horns at the ends, bone about the chart"""
	shape = sheet.shape
	x, y = places(shape)

	def slack(x0, x1, up, sag, many):
		"""The upper edge of a hide tied up at so many places: it hangs between them"""
		return [(x0 + (x1 - x0) * k / 24, up - sag * abs(np.sin(k / 24 * many * np.pi)) ** 0.7) for k in range(25)]

	hides = (
		(below(shape, slack(8, 304, 243, 11, 4), 2), box(shape, 8, -30, 304, 300, 6), 5, ('#1d130c', '#4a3524', '#7d6043')),
		(below(shape, slack(296, 980, 199, 9, 8), 2), box(shape, 296, -30, 980, 300, 6), 6, ('#1a120c', '#3f2d20', '#6b513a')),
		(below(shape, slack(970, 1232, 216, 10, 4), 2), box(shape, 970, -30, 1232, 300, 6), 7, ('#20150d', '#503a28', '#836648')),
	)
	# (the middle lies under the two others)
	for k in (1, 0, 2):
		under_, within, seed, colours = hides[k]
		sheet.put(hide(shape, seed, colours, 300), ragged(both(under_, within), seed, 5, 34), 0 if k == 1 else 5, 8)
	# a patch of felt let in, gone grey
	wool = felt(shape, 12, ('#1c1a17', '#3f3b34', '#625c50'))
	for x0, x1, up0, up1, seed in ((560, 742, -20, 120, 13), (1040, 1150, 60, 206, 14)):
		patch = ragged(box(shape, x0, up0, x1, up1, 12), seed, 7, 50)
		sheet.put(wool, patch, 3, 5)
		edge = [at(x0 + 3, up0 + 3), at(x0 + 3, up1 - 3), at(x1 - 3, up1 - 3), at(x1 - 3, up0 + 3)]
		stitches(sheet, edge, 26, 20, 4, 5, seed, ('#241a12', '#5a4934', '#8b7657'))
	trays(sheet, 0.45, 9, 14)
	# the seams where hide meets hide, sewn with sinew
	sinew = ('#2a1f15', '#6d5940', '#a18a68')
	stitches(sheet, [at(300, 236), at(300, 4)], 29, 34, 5, 10, 21, sinew)
	stitches(sheet, [at(974, 208), at(974, 4)], 29, 34, 5, 10, 22, sinew)
	sheet.soak('#2a170c', smooth(y, (HIGH - 46) * S, HIGH * S) * 0.6)
	# the poles they hang from: never quite straight, one antler among them
	pale = lambda seed: timber(shape, seed, ('#352d25', '#73675a', '#a5998a'), wet=0.05)  # noqa: E731
	def pole(points, thick, seed, z=20):
		d, along = line(shape, [at(*each) for each in points], thick * S)
		knots = smooth(np.abs(((along / S + seed * 31) % 97) - 48), 7, 0) * 3
		sheet.put(pale(seed), d - knots + noise(shape, 60, seed, 3) * 3, z, thick * 0.9)
	pole([(300, 200), (520, 203), (760, 200), (986, 204)], 11, 31)
	pole([(-10, 245), (150, 248), (318, 244)], 13, 32, 23)
	pole([(958, 219), (1100, 222), (1252, 217)], 13, 33, 23)
	for px, up, high, seed in ((8, 246, 19, 41), (80, 247, 19, 42), (153, 248, 19, 43), (226, 247, 19, 44), (297, 245, 19, 45), (381, 202, 17, 46), (467, 203, 17, 47), (553, 203, 17, 48), (638, 202, 17, 49), (723, 201, 17, 50), (809, 201, 17, 51), (894, 202, 17, 52), (1035, 221, 19, 53), (1101, 222, 19, 54), (1166, 220, 19, 55), (1228, 218, 19, 56)):
		lashed(sheet, px, up, 5, high, seed)
	# two horns where the poles cross, their tips up
	for flip, cx, up, seed in ((1, 306, 206, 61), (-1, 966, 184, 62)):
		curve = [(cx + flip * (-3 + 16 * np.sin(k / 9 * 2.3)), up + k * 8.2) for k in range(10)]
		body = np.full(shape, 1e6, np.float32)
		for k in range(9):
			body = np.minimum(body, line(shape, [at(*curve[k]), at(*curve[k + 1])], (21 - k * 2.1) * S * 0.5 * 1.25)[0])
		rings = np.sin(y / 7.0) * 1.6 * smooth(y, 60, 160)
		sheet.put(horn(shape, seed, True), body + rings, 27, 15)
		lashed(sheet, cx - 9 * flip - 5, up + 5, 4, 23, seed + 2)
	# bone about the chart, crossed at its corners and tied
	left, foot = START + 12.5, FOOT + 12.5
	dark = box(shape, left - 1, foot - 1, left + 203, foot + 203, 1)
	for k, (x0, up0, x1, up1, upright) in enumerate(((left - 12, foot - 4, left + 214, foot - 5, False), (left - 12, foot + 206, left + 214, foot + 208, False), (left - 5, foot - 12, left - 6, foot + 214, True), (left + 207, foot - 12, left + 208, foot + 214, True))):
		d, along = line(shape, [at(x0, up0), at(x1, up1)], 7.5 * S)
		whole = 226 * S
		ends = (smooth(along, 26, 0) + smooth(along, whole - 26, whole)) * 7
		sheet.put(bone(shape, 71 + k, ('#3a2e20', '#7d6d55', '#b3a487'), upright), d - ends + noise(shape, 40, 72 + k, 3) * 2, 13 + k * 2, 8)
	sheet.put(Stuff(np.full((*shape, 3), 0.02, np.float32), np.zeros(shape, np.float32), 0.0), dark, -12, 2)
	for cx in (left - 5, left + 207):
		for up in (foot - 5, foot + 207):
			for turn in (1, -1):
				d, _ = line(shape, [at(cx - 7, up - 7 * turn), at(cx + 7, up + 7 * turn)], 4.5 * S)
				sheet.put(bone(shape, 81, ('#2c2016', '#6f583d', '#a88f69')), d, 24 + turn, 4)
	# strips and teeth that hang from the poles, and what the wind left
	for px, up, long, seed in ((338, 196, 40, 91), (346, 196, 27, 92), (946, 198, 34, 93), (1218, 212, 46, 94), (1226, 212, 30, 95)):
		d, along = line(shape, [at(px, up), at(px + 3, up - long * 0.6), at(px + 1, up - long)], 4 * S)
		sheet.put(hide(shape, seed, ('#1d120c', '#3b281b', '#5b4330')), d, 16, 3)
		tooth = poly(shape, [at(px - 3, up - long + 2), at(px + 5, up - long + 2), at(px + 1, up - long - 13)])
		sheet.put(bone(shape, seed, ('#3a2e20', '#8a7960', '#b8a98c')), tooth, 19, 6)
	scratches(sheet, 18, 96)
	worn_edges(sheet, 0.8)
	bleed('windhollow', sheet, *at(660, 170), 130, 97)
	bleed('windhollow', sheet, *at(1108, 200), 120, 98)
	bleed('windhollow', sheet, *at(196, 236), 100, 99)
	return sheet


def spun(sheet):
	"""Mothveil: a loom of violet wood and thin ivory, old silk drawn over it in pointed bows, eaten by moths; lamp gold in its pins, dust, threads"""
	shape = sheet.shape
	x, y = places(shape)

	def bows(x0, x1, up, rise, many):
		"""Pointed bows, one beside the other: high at their middles"""
		spots = []
		for k in range(many):
			a, b = x0 + (x1 - x0) * k / many, x0 + (x1 - x0) * (k + 1) / many
			for t in np.linspace(0, 1, 25):
				# (two arcs that meet in a point)
				spots.append((a + (b - a) * t, up + rise * (np.sin((1 - abs(t * 2 - 1)) * 1.25) / np.sin(1.25)) ** 0.8))
		return spots

	parts = ((bows(6, 306, 236, 24, 2), 6, 306, ('#1b1521', '#3d3345', '#6f6272')), (bows(306, 966, 193, 15, 5), 300, 972, ('#17121d', '#332a3b', '#5c5062')), (bows(966, 1234, 210, 20, 2), 966, 1234, ('#1b1521', '#3d3345', '#6f6272')))
	wood = timber(shape, 3, ('#0b0710', '#20162a', '#3d2e4b'), wet=0.35)
	back = any_of(*(both(below(shape, tops, 1.5), box(shape, x0, -30, x1, 300)) for tops, x0, x1, _ in parts))
	sheet.put(planks(shape, 4, 70, ('#08050c', '#171020', '#2b2036'), upright=True, wet=0.3), back, 0, 6)
	for k, (tops, x0, x1, colours) in enumerate(parts):
		spread, eaten = silk(shape, 11 + k, colours, 1.4)
		at_ = both(below(shape, tops, 1.5), box(shape, x0 + 3, -30, x1 - 3, 300))
		# (eaten most along its lower edge and at the corners; nothing where words are to stand)
		eaten = eaten * smooth(y, 150, 40) + smooth(noise(shape, 40, 14 + k, 3) + smooth(y, (HIGH - 40) * S, (HIGH - 4) * S), 1.05, 1.2)
		sheet.put(spread, ragged(at_, 15 + k, 2, 16) + np.clip(eaten, 0, 1) * 60, 7, 3)
	trays(sheet, 0.42, 6, 10)
	ivory = lambda seed, up=False: bone(shape, seed, ('#4d4238', '#a19382', '#ddd2be'), up)  # noqa: E731
	# the ribs over the bows, ivory, thinner toward their points
	for k, (tops, x0, x1, _) in enumerate(parts):
		for a, b in zip(tops, tops[1:]):
			if b[0] - a[0] < 0.01:
				continue
			d, _ = line(shape, [at(*a), at(*b)], 5.2 * S)
			sheet.put(ivory(21 + k), d + noise(shape, 30, 22, 3) * 1.5, 16, 6)
	# posts between the parts, turned on a lathe
	for px, high_ in ((6, 250), (300, 262), (968, 240), (1234, 226)):
		d, along = line(shape, [at(px, -10), at(px, high_)], 11 * S)
		beads = np.sin(along / S / 7.0) * 2.4 * smooth(np.abs((along / S) % 84 - 42), 26, 10)
		sheet.put(wood, d + beads, 19, 10)
		spike = poly(shape, [at(px - 4.5, high_ - 2), at(px + 4.5, high_ - 2), at(px, high_ + 24)])
		sheet.put(ivory(31, True), spike, 21, 7)
		for up in range(30, int(high_), 84):
			d = ragged(rect(shape, *at(px - 8, up + 6), *at(px + 8, up - 3), 6), px + up, 1.2, 12)
			sheet.put(iron(shape, 32, 0.0, ('#2f2311', '#7d6435', '#cbb074')), d, 26, 6)
	# the chart: ivory, thin, a pin of gold at its corners and its middles
	left, foot = START + 12.5, FOOT + 12.5
	outer, inner = box(shape, left - 8, foot - 8, left + 210, foot + 210, 6), box(shape, left - 1, foot - 1, left + 203, foot + 203, 1)
	carved = np.sin((x + y) / 13) * 1.3 + np.sin((x - y) / 13) * 1.3
	sheet.put(ivory(41), without(outer, inner) + carved, 14, 7)
	sheet.put(Stuff(np.full((*shape, 3), 0.02, np.float32), np.zeros(shape, np.float32), 0.0), inner, -12, 2)
	gold = iron(shape, 42, 0.0, ('#3a2c16', '#8a6f3f', '#e2c88a'))
	for cx in (left - 4, left + 101, left + 206):
		for up in (foot - 4, foot + 101, foot + 206):
			if cx != left + 101 or up != foot + 101:
				sheet.put(gold, disc(shape, *at(cx, up), 7), 20, 6)
	# a moth that stayed, on the silk over the middle, another by the card
	for cx, up, size, seed in ((636, 200, 17, 51), (1101, 222, 14, 52)):
		dusty = felt(shape, seed, ('#2b2028', '#6f6068', '#b7a79c'))
		for side in (-1, 1):
			wing = poly(shape, [at(cx + side * 1, up + 5), at(cx + side * size * 1.3, up + 11), at(cx + side * size * 1.15, up - 2), at(cx + side * size * 0.75, up - 9), at(cx + side * 1, up - 5)])
			sheet.put(dusty, ragged(wing, seed + side, 2.5, 14), 21, 4)
			sheet.stain('#1a1016', smooth(np.abs(disc(shape, *at(cx + side * size * 0.75, up + 3), 6)), 3, 0.6) * 0.8)
		sheet.put(dusty, line(shape, [at(cx, up + 7), at(cx, up - 10)], 7)[0], 25, 6)
	# threads let go, from rib to rib
	r = np.random.default_rng(61)
	thread = bone(shape, 62, ('#6b6058', '#a89c8c', '#ded3bf'))
	for _ in range(20):
		x0 = r.choice([r.uniform(8, 60), r.uniform(240, 420), r.uniform(860, 1010), r.uniform(1170, 1234)])
		up0, long = {True: 236, False: 196}[bool(x0 < 306)] + r.uniform(-4, 6), r.uniform(20, 90)
		slope = r.uniform(-1.2, 1.2)
		curve = [at(x0 + k * long / 14, up0 - np.sin(k / 14 * np.pi) * long * 0.2 - k * slope) for k in range(15)]
		sheet.put(thread, line(shape, curve, 1.5)[0], 23, 1)
	# dust on all that lies flat
	sheet.stain('#8d8078', smooth(noise(shape, 5, 71, 3), 0.8, 1.6) * smooth(noise(shape, 160, 72, 3), -0.2, 0.9) * 0.4, 0.02)
	sheet.stain('#0a0610', smooth(y, (HIGH - 60) * S, HIGH * S) * 0.5)
	worn_edges(sheet, 0.6)
	bleed('mothveil', sheet, *at(1060, 214), 150, 97)
	bleed('mothveil', sheet, *at(190, 244), 130, 98)
	bleed('mothveil', sheet, *at(780, 196), 120, 99)
	return sheet


# ------------------------------------------------------------------ the pieces every people has, each of its own stuffs


def rim_of(people, shape, seed=1, upright=False):
	"""What the people edge a thing with"""
	if people == 'brinehold':
		return iron(shape, seed, 0.62)
	if people == 'coldforge':
		return iron(shape, seed, 0.28, ('#0c0b0c', '#232124', '#45424a'), 1.5)
	if people == 'windhollow':
		return bone(shape, seed, ('#43372a', '#84725a', '#c2b395'), upright)
	if people == 'mothveil':
		return timber(shape, seed, ('#0e0914', '#2b1e37', '#574566'), upright, wet=0.4)
	if people == 'dreadmarrow':
		return bone(shape, seed, ('#2a1712', '#6b4a3a', '#a98c72'), upright)
	return iron(shape, seed, 0.4)


DARK = {
	'brinehold': ('#0b0a0a', '#1c1917', '#332c26'),
	'coldforge': ('#0f0b0a', '#241a16', '#3e2d25'),
	'windhollow': ('#17100b', '#2b2018', '#46362a'),
	'mothveil': ('#0f0b13', '#201826', '#3a2e41'),
	'dreadmarrow': ('#0e0605', '#260f0d', '#421f1a'),
	'oak': ('#0d0a07', '#201810', '#382a1d'),
}


def face_of(people, shape, seed=1):
	"""What the people's words stand on: dark, and quiet enough to read on"""
	dark = DARK[people]
	if people == 'coldforge':
		return clay(shape, seed, 330, dark, 1.8)[0]
	if people == 'windhollow':
		return hide(shape, seed, dark, 420)
	if people == 'mothveil':
		return silk(shape, seed, dark, 0.8, holes=False)[0]
	if people == 'dreadmarrow':
		return hide(shape, seed, dark, 300)
	return planks(shape, seed, 82, dark, wet=0.2, size=620, long=1400)


def nailed(people, sheet, spots, radius, z, seed=1):
	"""What holds it at its corners: nails, toggles of bone, knots"""
	for k, (px, py) in enumerate(spots):
		if people in ('windhollow', 'dreadmarrow'):
			turn = 0.7 if k % 2 else -0.7
			dx, dy = np.cos(turn) * radius * 1.5, np.sin(turn) * radius * 1.5
			d, _ = line(sheet.shape, [(px - dx, py - dy), (px + dx, py + dy)], radius * 1.1)
			sheet.put(bone(sheet.shape, seed + k), d, z + radius * 0.8, radius * 0.55)
			d, _ = line(sheet.shape, [(px + dy * 0.5, py - dx * 0.5), (px - dy * 0.5, py + dx * 0.5)], radius * 0.5)
			sheet.put(hide(sheet.shape, seed + k, ('#1d120c', '#3b281b', '#5b4330')), d, z + radius * 1.1, radius * 0.25)
		elif people == 'mothveil':
			sheet.put(iron(sheet.shape, seed + k, 0.0, ('#3a2c16', '#8a6f3f', '#d8bd7c')), disc(sheet.shape, px, py, radius * 0.7), z + radius * 0.6, radius * 0.7)
		else:
			bolt(sheet, px, py, radius, z, seed + k, 0.3 if people == 'coldforge' else 0.6)
	return sheet


def aged(people, sheet, seed, much=1.0):
	"""What time does to a small piece in the people's hands"""
	shape = sheet.shape
	if people == 'brinehold':
		sheet.stain('#8f8d80', smooth(noise(shape, 34, seed, 5, 0.65), 0.9, 1.5) * 0.4 * much, 0.05)
	if people == 'coldforge':
		sheet.stain('#0c0909', smooth(noise(shape, 90, seed, 4), 0.1, 1.0) * 0.55 * much, 0.1)
	if people == 'mothveil':
		sheet.stain('#8d8375', smooth(noise(shape, 20, seed, 5, 0.7), 0.95, 1.6) * 0.3 * much, 0.02)
	return worn_edges(sheet, much)


def ring(people, sheet, wide, seed, z=9, wobble=1.5, round_=5, gap=0):
	"""A square edging `wide` pixels across, laid of four pieces where it is of wood or bone, beaten in one where it is of iron"""
	high, long = sheet.shape
	outer = rect(sheet.shape, gap, gap, long - gap, high - gap, round_)
	inner = rect(sheet.shape, gap + wide, gap + wide, long - gap - wide, high - gap - wide, 2)
	if people in ('windhollow', 'mothveil', 'dreadmarrow'):
		for k, (x0, y0, x1, y1) in enumerate(((gap, gap, gap + wide, high - gap), (long - gap - wide, gap, long - gap, high - gap), (gap - 2, gap, long - gap + 2, gap + wide), (gap - 2, high - gap - wide, long - gap + 2, high - gap))):
			sheet.put(rim_of(people, sheet.shape, seed + k, k < 2), ragged(rect(sheet.shape, x0, y0, x1, y1, wide * 0.4), seed + k, wobble * 1.3, 40), z + (k > 1) * 2, wide * 0.5)
	else:
		sheet.put(rim_of(people, sheet.shape, seed), ragged(without(outer, inner), seed, wobble, 26), z, wide * 0.42)
	if people == 'mothveil':
		# (a thin strip of ivory let into the violet wood)
		middle = rect(sheet.shape, gap + wide / 2, gap + wide / 2, long - gap - wide / 2, high - gap - wide / 2, 3)
		sheet.put(bone(sheet.shape, seed + 9, ('#5b5046', '#a89a88', '#dccfba')), np.abs(middle) - wide * 0.13 + noise(sheet.shape, 50, seed + 8, 3) * 0.8, z + 2, 2)
	return sheet


KEY = 208


def key(people, state=''):
	"""The edging over a key's picture: its middle is empty. `on`: chosen"""
	sheet = Sheet(KEY, KEY)
	wide = 17
	ring(people, sheet, wide, 3, 10, 1.8, 7, 1)
	if state == 'on':
		light = LIGHT[people]
		inner = rect(sheet.shape, wide, wide, KEY - wide, KEY - wide, 2)
		uneven = 0.75 + noise(sheet.shape, 30, 8, 3) * 0.3
		sheet.shine(light, smooth(np.abs(inner), 7, 0) * 0.75 * uneven * sheet.there)
		sheet.colour = np.clip(sheet.colour * 1.5 + colour(light) * 0.12, 0, 1)
	aged(people, sheet, 12)
	nailed(people, sheet, [(11, 11), (KEY - 11, 11), (11, KEY - 11), (KEY - 11, KEY - 11)], 8, 9, 4)
	picture = lit(sheet, ground=False)
	# (its shadow falls inward, on the picture)
	there = picture[..., 3]
	inside = rect(sheet.shape, 2, 2, KEY - 2, KEY - 2, 6) < 0
	cast = np.clip(shifted(blur(there, 5), -4, -6) * 0.9 + shifted(blur(there, 12), -3, -5) * 0.35, 0, 0.9) * inside * (1 - there)
	whole = there + cast
	light_ = np.zeros(3, np.float32)
	if state == 'on':
		glow_ = np.clip(blur(there, 16) * 1.2, 0, 1) * inside * (1 - there)
		light_ = colour(light)
		picture[..., :3] = picture[..., :3] * (there / np.maximum(whole, 1e-4))[..., None] + light_ * (glow_ * 0.42 / np.maximum(whole, 1e-4))[..., None]
	else:
		picture[..., :3] *= (there / np.maximum(whole, 1e-4))[..., None]
	picture[..., 3] = whole
	return picture


def hollow(people, k=0):
	"""An empty place for a key: a hole cut in the board, its floor in the dark"""
	sheet = Sheet(KEY, KEY)
	whole = rect(sheet.shape, -20, -20, KEY + 20, KEY + 20)
	sheet.put(face_of(people, sheet.shape, 60 + k * 7), whole, 0, 1)
	lip = ragged(rect(sheet.shape, 5, 5, KEY - 5, KEY - 5, 8), 61 + k, 3.0, 30)
	sheet.sink(lip, 26, 9, 0.5)
	scratches(sheet, 5, 70 + k, (30, 120))
	aged(people, sheet, 64 + k)
	return np.concatenate([lit(sheet, sky=0.35)[..., :3], np.ones((KEY, KEY, 1), np.float32)], 2)


def face(people):
	"""What words stand on, large enough for the largest tooltip: laid as `cover`, so that it never stretches"""
	sheet = Sheet(1000, 720)
	sheet.put(face_of(people, sheet.shape, 17), rect(sheet.shape, -30, -30, 1030, 750), 0, 1)
	scratches(sheet, 9, 18, light=0.12)
	aged(people, sheet, 19, 0.7)
	bleed(people, sheet, 930, 640, 130, 20, 0.4)
	return lit(sheet, sun=0.85)[..., :3]


# how wide the edging of a panel is in its picture, and what of each side is a corner (`border-image-slice`)
EDGE, SLICE, PANEL = 24, 96, 640


def panel(people):
	"""The edging of a panel or a tooltip, to be cut in nine: only the edge, its middle is empty"""
	sheet = Sheet(PANEL, PANEL)
	r = 14
	ring(people, sheet, EDGE, 31, 12, 2.4, 9, r)
	if people == 'brinehold':
		for k, (x0, y0, x1, y1) in enumerate(((r + 40, r + 6, r - 2, r + 48), (PANEL - r - 40, PANEL - r - 4, PANEL - r + 2, PANEL - r - 46))):
			for turn in range(3):
				step = (turn - 1) * 13
				rope(sheet, [(x0 + step, y0 + step * 0.9), (x1 + step, y1 + step * 0.9)], 13, 33 + k + turn, 18)
	if people == 'windhollow':
		for side in (r + EDGE / 2, PANEL - r - EDGE / 2):
			stitches(sheet, [(120, side), (PANEL - 120, side)], 40, 40, 7, 12, 35)
			stitches(sheet, [(side, 120), (side, PANEL - 120)], 40, 40, 7, 12, 36)
	aged(people, sheet, 34)
	away = r + EDGE / 2
	nailed(people, sheet, [(away, away), (PANEL - away, away), (away, PANEL - away), (PANEL - away, PANEL - away)], 11, 12, 37)
	bleed(people, sheet, PANEL - 60, 40, 90, 38, 0.5)
	return lit(sheet)


LIGHT = {'brinehold': '#9fd6c4', 'coldforge': '#ff8a35', 'windhollow': '#f0d9a0', 'mothveil': '#e9cf8e', 'dreadmarrow': '#ff6a2a', 'oak': '#f0c070'}


def tag(people, on=False):
	"""A small plate to press: the buttons of the top, the minimap's, the groups', cut in nine. `on`: pressed in, a light behind it"""
	high, wide = 112, 224
	sheet = Sheet(wide, high)
	whole = ragged(rect(sheet.shape, 5, 5, wide - 5, high - 5, 9), 41, 2.4, 30)
	sheet.put(face_of(people, sheet.shape, 42), whole, 8, 8)
	lip = without(whole, rect(sheet.shape, 15, 15, wide - 15, high - 15, 5))
	sheet.put(rim_of(people, sheet.shape, 43), lip, 14, 5)
	aged(people, sheet, 44)
	nailed(people, sheet, [(13, 13), (wide - 13, high - 13), (wide - 13, 13), (13, high - 13)], 5, 14, 45)
	if on:
		inner = rect(sheet.shape, 15, 15, wide - 15, high - 15, 5)
		sheet.sink(inner, 14, 6, 0.45)
		sheet.shine(LIGHT[people], (smooth(np.abs(inner), 12, 0) * 0.3 + smooth(-inner, 0, 40) * 0.05) * (inner < 3) * (0.7 + noise(sheet.shape, 26, 46, 3) * 0.3))
	return lit(sheet)


def well(people):
	"""A place cut into the board for what is read, in nine: its lip, and the dark that lies in it"""
	size = 240
	sheet = Sheet(size, size)
	lip = without(rect(sheet.shape, 1, 1, size - 1, size - 1, 9), ragged(rect(sheet.shape, 9, 9, size - 9, size - 9, 8), 91, 2.4, 24))
	sheet.put(face_of(people, sheet.shape, 92), lip, 7, 5)
	worn_edges(sheet, 1.4)
	picture = lit(sheet, ground=False)
	there = picture[..., 3]
	x, y = places(sheet.shape)
	# (the light comes from the top left: the dark is deepest under the upper and the left lip)
	near = np.maximum(smooth(x, 44, 6), smooth(y, 52, 6))
	dark = np.clip(0.5 + near * 0.42, 0, 0.92) * (rect(sheet.shape, 3, 3, size - 3, size - 3, 8) < 0)
	whole = there + dark * (1 - there)
	picture[..., :3] *= (there / np.maximum(whole, 1e-4))[..., None]
	picture[..., 3] = whole
	return picture


def coin(people, open_=False):
	"""A round piece for a level; `open_`: only its rim, over the picture of what is always on"""
	size = KEY if open_ else 96
	sheet = Sheet(size, size)
	wide = 15 if open_ else 11
	outer = ragged(disc(sheet.shape, size / 2, size / 2, size / 2 - 5), 95, 1.6, 22)
	if not open_:
		sheet.put(face_of(people, sheet.shape, 96), outer, 4, 4)
	sheet.put(rim_of(people, sheet.shape, 97), without(outer, disc(sheet.shape, size / 2, size / 2, size / 2 - 5 - wide)), 11, wide * 0.45)
	aged(people, sheet, 98)
	return lit(sheet, ground=not open_)


def plaque(people):
	"""What hangs at the top, left: its right end broken off. The right one is the same, turned round"""
	high, wide = 120, 1200
	sheet = Sheet(wide, high)
	x, y = places(sheet.shape)
	end = x - (wide - 70) + (y - 20) * 0.42 + noise(sheet.shape, (90, 12), 51, 4) * 16
	body = both(ragged(rect(sheet.shape, -30, -30, wide + 30, high - 22, 5), 52, 3, 60), end)
	stuff = board(people, sheet.shape, 53) if people not in ('brinehold', 'oak') else planks(sheet.shape, 53, 47, off=6)
	sheet.put(stuff, body, 6, 8)
	foot = both(ragged(rect(sheet.shape, -30, high - 40, wide + 30, high - 18, 4), 54, 2, 50), end + 14)
	sheet.put(rim_of(people, sheet.shape, 55), foot, 15, 6)
	aged(people, sheet, 56)
	nailed(people, sheet, [(k, high - 29) for k in range(40, wide - 110, 190)], 6.5, 15, 57)
	bleed(people, sheet, wide - 260, 10, 100, 58, 0.6)
	return lit(sheet)


def trough(people):
	"""The groove a bar runs in, cut in nine: its middle is empty"""
	high, wide = 60, 300
	sheet = Sheet(wide, high)
	outer = ragged(rect(sheet.shape, 2, 2, wide - 2, high - 2, 9), 81, 1.4, 24)
	sheet.put(rim_of(people, sheet.shape, 82), without(outer, rect(sheet.shape, 13, 13, wide - 13, high - 13, 7)), 9, 6)
	aged(people, sheet, 83)
	return lit(sheet, ground=False)


CLOTHS = {
	'brinehold': ('#0c1413', '#1d302d', '#3c5a52'),
	'coldforge': ('#120c0a', '#2f2019', '#59402f'),
	'windhollow': ('#1a1713', '#38322a', '#645a4b'),
	'mothveil': ('#1a141e', '#3a303f', '#675a68'),
	'dreadmarrow': ('#180908', '#3d1a16', '#6b3a30'),
	'oak': ('#14100b', '#2f2519', '#5a4a34'),
}


def strip(people):
	"""What is said over the land is written on a torn strip of their cloth, cut in three: its two ragged ends, and a middle that is drawn out"""
	high, wide = 160, 900
	sheet = Sheet(wide, high)
	shape = sheet.shape
	x, y = places(shape)
	eaten = 0
	if people in ('brinehold', 'oak'):
		stuff = cloth(shape, 61, CLOTHS[people], folds=0.7, across=46)
	elif people == 'windhollow':
		stuff = felt(shape, 62, CLOTHS[people])
	elif people == 'mothveil':
		stuff, eaten = silk(shape, 63, CLOTHS[people], 0.9)
	else:
		stuff = hide(shape, 64, CLOTHS[people], 200)
	# (torn along its length a little, at its ends a good deal)
	ends = np.maximum(120 - x, x - (wide - 120)) / 120
	tear = noise(shape, (26, 14), 65, 5, 0.65) * (4 + 22 * np.clip(ends, 0, 1))
	tear = np.maximum(tear, -9)
	fray = np.maximum(noise(shape, (60, 5), 66, 2) * 26, -12) * np.clip(ends, 0, 1)
	sheet.put(stuff, rect(shape, 26, 16, wide - 26, high - 26, 3) + tear + fray + np.clip(eaten * smooth(ends, 0, 0.3), 0, 1) * 40, 4, 3)
	middle = smooth(np.abs(y - (high - 10) / 2), 60, 20)
	sheet.colour *= (1 - middle * 0.3)[..., None]
	if people == 'windhollow':
		stitches(sheet, [(70, 30), (wide - 70, 30)], 30, 14, 4, 4, 67, ('#241a12', '#5a4934', '#8b7657'))
	if people == 'coldforge':
		sheet.stain('#070504', smooth(ends + noise(shape, 40, 68, 4) * 0.4, 0.2, 0.9) * 0.85)
	bleed(people, sheet, wide - 90, 60, 60, 69, 0.5)
	picture = lit(sheet)
	picture[..., 3] = np.clip(picture[..., 3], 0, 1) * 0.97
	return picture


def ground(people):
	"""What is behind a face: smoke over their land at the end of a day, very dark, a little of its colour left along the horizon"""
	size = 320
	x, y = places((size, size))
	low, haze, light = {
		'brinehold': ('#060a0b', '#16262a', '#3d5a58'),
		'coldforge': ('#080504', '#24120c', '#6b2c12'),
		'windhollow': ('#0b0806', '#2a2119', '#6e5a3c'),
		'mothveil': ('#08060c', '#1d1628', '#4b3a5e'),
		'dreadmarrow': ('#070505', '#1c1210', '#4a2018'),
		'oak': ('#080604', '#211912', '#4d3c28'),
	}[people]
	smoke = noise((size, size), (150, 60), 71, 6, 0.6) * 0.5 + 0.5
	line_ = size * 0.62 + noise((1, size), 60, 72, 4)[0][None, :] * 16
	glow_ = np.exp(-(((y - line_) / 60) ** 2)) * np.where(y > line_, 0.25, 1) * np.exp(-(((x - size * 0.42) / 130) ** 2))
	tone = ramp(np.clip(0.15 + smoke * 0.42 + glow_ * 0.55 - np.hypot(x - size / 2, y - size / 2) / size * 0.4, 0, 1), low, haze, light)
	tone *= (1 - smooth(y, line_, line_ + 14) * 0.6)[..., None]
	return tone + noise((size, size), 2, 73, 1)[..., None] * 0.006


def fluid_end():
	"""Where a fluid ends in its groove: not a line. White where it is, to be a mask at the end of the fill"""
	high, wide = 48, 40
	x, y = places((high, wide))
	edge = wide * 0.55 + noise((high, 1), 11, 81, 3) * 7 + np.sin(y / high * 3.14) * 9
	there = smooth(x, edge + 1.5, edge - 1.5)
	for cx, cy, radius in ((33, 12, 2.6), (30, 34, 3.2), (37, 27, 1.7)):
		there = np.maximum(there, smooth(np.hypot(x - cx, y - cy), radius + 0.8, radius - 0.8))
	return np.concatenate([np.ones((high, wide, 3), np.float32), there[..., None]], 2)


def brush():
	"""One stroke of a wide, dry brush: white where it touched, to be a mask for whatever the people paint with"""
	high, wide = 120, 760
	x, y = places((high, wide))
	hairs = noise((high, wide), (420, 5), 91, 3, 0.6)
	d = rect((high, wide), 40, 26, wide - 70, high - 24, 14) + noise((high, wide), (160, 40), 92, 3) * 12
	dry = smooth(x, wide * 0.66, wide) * 0.8 + smooth(x, 90, 20) * 0.5
	there = smooth(d + hairs * 16, 5, -5) * smooth(hairs * 0.9 + 1.15 - dry * 1.5, -0.1, 0.35)
	return np.concatenate([np.ones((high, wide, 3), np.float32), there[..., None]], 2)


def fluid():
	"""What stands in the grooves: grey, to be laid over the bar's own colour. It has a skin along its top, threads and small bubbles"""
	high, wide = 48, 768
	x, y = places((high, wide))
	turn = x / wide * 2 * np.pi
	# (round a cylinder, so that it repeats)
	drift = sum(np.sin(turn * k + seed) * np.sin(y / high * 3 + seed * 2.1) / k**0.7 for k, seed in ((2, 1.0), (3, 4.2), (5, 0.4), (9, 2.2), (14, 5.1)))
	streak = sum(np.sin(turn * k + y / high * 5 + k) / k**0.5 for k in (7, 19, 31, 53)) * 0.3
	tone = 0.5 + drift * 0.09 + streak * 0.06
	tone += smooth(y, 11, 4) * 0.26 - smooth(y, 0, 3) * 0.05 * 0 - smooth(y, high * 0.5, high) * 0.24 - smooth(y, 3, 0) * 0.3
	r = np.random.default_rng(5)
	for _ in range(34):
		cx, cy, radius = r.random() * wide, r.uniform(10, high - 8), r.uniform(1.2, 3.4)
		far = np.hypot(x - cx, y - cy) / radius
		tone += smooth(np.abs(far - 0.9), 0.4, 0) * 0.16 - smooth(far, 0.8, 0.2) * 0.07
	return np.repeat(np.clip(tone, 0, 1)[..., None], 3, 2)


# nobody leads the dead or the menus: they have no console
PLAYED = ('brinehold', 'coldforge', 'windhollow', 'mothveil')
PIECES = {
	'console': console,
	'key': key,
	'key-on': lambda people: key(people, 'on'),
	'hollow-1': lambda people: hollow(people, 0),
	'hollow-2': lambda people: hollow(people, 1),
	'hollow-3': lambda people: hollow(people, 2),
	'face': face,
	'panel': panel,
	'tag': tag,
	'tag-on': lambda people: tag(people, True),
	'well': well,
	'coin': coin,
	'ring': lambda people: coin(people, True),
	'plaque': plaque,
	'trough': trough,
	'strip': strip,
	'ground': ground,
}


def main():
	asked = [each for each in sys.argv[1:] if each in PEOPLES] or PEOPLES
	only = next((sys.argv[k + 1].split(',') for k, each in enumerate(sys.argv) if each == '--only'), PIECES)
	for people in asked:
		for piece in only:
			if piece == 'console' and people not in PLAYED:
				continue
			save(PIECES[piece](people), f'{people}/{piece}.webp')
	if only is PIECES:
		save(brush(), 'brush.webp')
		save(fluid(), 'fluid.webp')
		save(fluid_end(), 'fluid-end.webp')


if __name__ == '__main__':
	main()
