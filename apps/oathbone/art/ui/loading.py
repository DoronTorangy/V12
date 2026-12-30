"""
The loading screens of the missions: for each people its map of the war, drawn in its own way on what it writes on, lying on what it builds
with. Sailcloth and ink nailed to tarred planks for Brinehold, a tablet of fired clay with the land cut into it for Coldforge, a scraped hide
branded and stitched for Windhollow, moth-eaten silk painted in violet and pale gold for Mothveil.

	<python with numpy> -B art/ui/loading.py [<people> ...]

Writes `public/images/ui/loading/<people>.webp`, 1920 x 1080. What is written on it while a mission loads (the chapter, its name, the line of
the story, the mark on its place and the road that runs to it) is laid over it by `src/menu/loading.ts`, which has the same numbers: where the
map lies on the picture (`MAP`) and where the writing goes (`WRITING`). The land is the one on the campaign's table (`landAt` in
`src/menu/places/campaign.ts`), said again here in numpy: change one and change the other.
"""
import sys

from stuffs import *  # noqa: F403
from stuffs import Sheet, Stuff

WIDE, HIGH = 1920, 1080
# the sheet on the table, the map on the sheet and the column of writing beside it: left, top, right, bottom
SHEET = (64, 52, 1856, 1028)
MAP = (700, 168, 1780, 852)
WRITING = (150, 170, 620, 900)

# the land (`campaign.ts`): how wide and deep it lies, the Cold Mountain, the valley of the Door, the wood
LAND = dict(width=2.72, depth=1.72, high=0.3, mouth=0.46)
KILN = dict(u=0.86, v=0.33, foot=0.33, mouth=0.07)
DOOR = dict(u=0.47, v=0.78, ring=0.27)
WOOD = dict(u=0.8, v=0.72)
PLACES = dict(
	causeway=(0.225, 0.62), wood=(0.795, 0.74), stones=(0.44, 0.56), gallowmere=(0.37, 0.28), harborfall=(0.145, 0.33), mountain=(0.83, 0.5),
	ring=(0.605, 0.43), kinfall=(0.6, 0.19), firsttest=(0.47, 0.69), fortress=(0.245, 0.44), tithe=(0.56, 0.8), lastfire=(0.38, 0.8),
)  # fmt: skip
# what is lettered on the map by the page (`NAMES` in `src/menu/loading.ts`): the hatching is left out under each. Words, across, from the north
NAMES = (
	('Lantern Harbor', 0.135, 0.24), ('The Cold Mountain', 0.82, 0.075), ('Kinfall', 0.5, 0.115), ('The Old Ring', 0.66, 0.37),
	('The Last Door', 0.47, 0.955), ('The Wood', 0.8, 0.955),
)  # fmt: skip
# the old roads: from the harbor over the plain to the mountain, down the coast, up to the cliffs, down to the valley
ROADS = (
	('harborfall', 'fortress', 'stones', 'ring', 'mountain'),
	('fortress', 'causeway', 'lastfire'),
	('gallowmere', 'ring'),
	('gallowmere', 'kinfall'),
	('stones', 'firsttest', 'tithe'),
	('wood', 'mountain'),
)


def share(value):
	return np.clip(value, 0, 1)


def wave(x, z, seed):
	return np.sin(x * 7.3 + seed) * np.cos(z * 9.1 + seed * 1.7) * 0.5 + np.sin(x * 17 + z * 13 + seed * 3) * 0.25


def apart(u, v, to):
	return np.hypot((u - to['u']) * LAND['width'], (v - to['v']) * LAND['depth'])


def land(u, v):
	"""Harrowfell at shares across and from its northern edge: how high, how far out at sea (0 on the shore), wood, rock, the valley"""
	bay = share(1 - np.abs(v - 0.3) / 0.08) * 0.035
	west = 0.2 + wave(v * 2, 1, 2) * 0.06 + (v - 0.5) * 0.05 + bay
	north = 0.085 + wave(u * 2.2, 2, 6) * 0.03
	out = np.maximum((west - u) / 0.05, (north - v) / 0.06)
	inland = np.minimum(share((u - west) / 0.07), share((v - north) / 0.07))
	range_ = share((u - 0.71 - wave(v * 1.5, 3, 5) * 0.05) / 0.19) * share((0.64 - v) / 0.16)
	peaks = 0.55 + 0.45 * np.abs(wave(u * 2.2, v * 1.9, 9)) * 2
	hills = 0.045 + wave(u * 1.3, v * 1.2, 4) * 0.034 + np.abs(wave(u * 3.1, v * 2.7, 11)) * 0.03
	cliffs = share(1 - np.hypot((u - 0.6) / 0.15, (v - 0.14) / 0.1)) ** 0.8 * 0.15
	door = apart(u, v, DOOR)
	ring = share(1 - np.abs(door - DOOR['ring']) / 0.11) ** 1.4 * 0.085
	valley = share(1 - door / (DOOR['ring'] - 0.03))
	away = apart(u, v, KILN)
	cone = share(1 - away / KILN['foot']) ** 1.25 * LAND['mouth']
	mouth = share(1 - away / KILN['mouth'])
	low = inland * (hills * (1 - valley * 0.7) + cliffs + ring)
	high = np.maximum(low + range_ * range_ * peaks * LAND['high'], cone) - mouth * 0.11
	wooded = share(1 - np.hypot((u - WOOD['u']) / 0.16, (v - WOOD['v']) / 0.2)) * inland
	rock = np.maximum(range_, share(cone / 0.08))
	return dict(high=high, out=out, wood=wooded, rock=rock, valley=valley, mouth=mouth, ring=ring, cliffs=cliffs)


def at(place):
	"""A place of the land on the picture, in pixels"""
	u, v = PLACES[place] if isinstance(place, str) else place
	return MAP[0] + u * (MAP[2] - MAP[0]), MAP[1] + v * (MAP[3] - MAP[1])


def dots(shape, where, apart_, seed, size=2.2):
	"""Small marks scattered where `where` is high: one to a cell, shaken, each `size` pixels"""
	edge, mark = cells(shape, apart_, seed)
	x, y = places(shape)
	near, _ = cells(shape, apart_, seed)
	# (the middle of a cell is where its edge is farthest)
	middle = smooth(near, apart_ * 0.5 - size, apart_ * 0.5)
	return middle * (mark < where)


def drawn(shape, seed):
	"""
	What the map says, as how much of a line there is at every pixel (0..1), by kind: the shore, the waves of the sea, the mountains' sides,
	the trees, the hills, the roads, the places and the frame round it all
	"""
	x, y = places(shape)
	# (a hand does not draw straight: everything is shaken by a little)
	sx, sy = x + noise(shape, 60, seed, 3) * 3.5, y + noise(shape, 60, seed + 1, 3) * 3.5
	u, v = (sx - MAP[0]) / (MAP[2] - MAP[0]), (sy - MAP[1]) / (MAP[3] - MAP[1])
	on = land(u, v)
	px = MAP[2] - MAP[0]
	inside = smooth(-rect(shape, *MAP), -2, 2)
	# how many pixels one step out to sea is
	out = on['out'] * 0.05 * px
	pen = 0.75 + noise(shape, 26, seed + 2, 3) * 0.35
	shore = smooth(np.abs(out), 2.6, 0.8) * pen
	# the sea: lines that follow the shore, farther apart and fainter the farther out, broken
	rings = sum(smooth(np.abs(out - far), 1.5, 0.3) * much for far, much in ((9, 0.8), (21, 0.6), (38, 0.42), (60, 0.28)))
	sea = rings * smooth(noise(shape, (70, 16), seed + 3, 3), -0.5, 0.1) + (out > 0) * smooth(np.sin(sy * 0.42 + noise(shape, 90, seed + 4, 2) * 5), 0.985, 1) * smooth(out, 70, 110) * 0.35
	# the mountains: strokes down their sides, dark on the side away from the light
	gy, gx = np.gradient(blur(on['high'], 2))
	steep = np.hypot(gx, gy) * px
	turned = (gx + gy) / (np.hypot(gx, gy) + 1e-6)
	strokes = smooth(np.sin((sx * 0.5 - sy * 0.86) * 0.55 + noise(shape, 40, seed + 5, 2) * 2.2), 0.2, 0.9)
	rocks = smooth(steep, 0.9, 2.6) * strokes * (0.35 + 0.65 * smooth(turned, -0.3, 0.6)) * smooth(on['rock'] + on['cliffs'] * 6, 0.05, 0.3)
	ridge = smooth(np.abs(on['high'] - 0.2), 0.012, 0.003) * 0.7 + smooth(np.abs(on['high'] - 0.33), 0.012, 0.003) * 0.5
	hill = smooth(steep, 0.42, 0.9) * strokes * smooth(turned, 0.0, 0.7) * 0.4 * (1 - smooth(on['rock'], 0.05, 0.3)) * (out < 0)
	# the wood: small crowns, close together
	trees = dots(shape, on['wood'] * 1.25 - 0.12, 13, seed + 6, 4.5) * 0.9
	# the valley of the Door: its ring of hills as short strokes outward, and the Door itself
	door = at((DOOR['u'], DOOR['v']))
	hold = smooth(on['ring'], 0.035, 0.07) * smooth(np.sin(np.arctan2(sy - door[1], sx - door[0]) * 34), 0.1, 0.8) * 0.6
	gate = smooth(np.abs(disc(shape, *door, 9)), 2.2, 0.6)
	# the roads: dashes
	roads = np.zeros(shape, np.float32)
	for road in ROADS:
		d, along = line(shape, [at(place) for place in road], 2.4)
		roads = np.maximum(roads, smooth(d, 1.2, -0.6) * smooth(np.sin(along * 0.33), -0.2, 0.3))
	# every place of the war: a small ring
	marks = np.zeros(shape, np.float32)
	for place in PLACES:
		marks = np.maximum(marks, smooth(np.abs(disc(shape, *at(place), 6.5)), 2.0, 0.5))
	# the frame: two lines, and the corners crossed
	frame = np.maximum(smooth(np.abs(rect(shape, MAP[0] - 16, MAP[1] - 16, MAP[2] + 16, MAP[3] + 16)), 2.4, 0.8), smooth(np.abs(rect(shape, MAP[0] - 26, MAP[1] - 26, MAP[2] + 26, MAP[3] + 26)), 1.2, 0.3) * 0.8)
	# the rose of the winds, out at sea in the north west
	rose = at((0.075, 0.82))
	away, turn = np.hypot(sx - rose[0], sy - rose[1]), np.arctan2(sy - rose[1], sx - rose[0])
	star = smooth(away, 46 * (0.35 + 0.65 * np.abs(np.cos(turn * 2)) ** 5), 46 * (0.35 + 0.65 * np.abs(np.cos(turn * 2)) ** 5) - 2.5)
	winds = np.maximum(smooth(np.abs(away - 30), 1.6, 0.4), star * (0.45 + 0.55 * (np.sin(turn * 4) > 0)))
	# room for the names: nothing drawn where one will stand
	room = np.ones(shape, np.float32)
	for words, nu, nv in NAMES:
		cx, cy = at((nu, nv))
		room *= smooth(-rect(shape, cx - len(words) * 10.5 - 14, cy - 27, cx + len(words) * 10.5 + 14, cy + 11, 10), 2, -10)
	shore, sea, rocks, ridge, hill, trees, hold, roads = (each * room for each in (shore, sea, rocks, ridge, hill, trees, hold, roads))
	lines = np.maximum.reduce([shore, sea * 0.75, rocks, ridge * smooth(on['rock'], 0.1, 0.4) * 0.5, hill, trees, hold, gate, roads * 0.8, marks, winds * 0.85])
	return np.clip(np.maximum(lines * inside, frame * pen), 0, 1), on, inside


def rule(shape, y, x0, x1, seed, wide=1.6):
	"""A line ruled by hand across the column of writing"""
	x, py = places(shape)
	wobble = noise(shape, 90, seed, 2) * 1.6
	return smooth(np.abs(py - y - wobble), wide, wide * 0.3) * smooth(x, x0, x0 + 30) * smooth(x, x1, x1 - 30) * (0.7 + noise(shape, 20, seed + 1, 2) * 0.3)


def brinehold(seed=3):
	"""Sailcloth, sewn of two widths, nailed to the deck's tarred planks; the chart in iron-gall ink, salt at its rim, somebody's blood on it"""
	sheet = Sheet(WIDE, HIGH)
	shape = sheet.shape
	sheet.put(board('brinehold', shape, seed), rect(shape, -9, -9, WIDE + 9, HIGH + 9), 0, 1)
	cloth_ = sheet_of('brinehold', shape, seed)
	sheet.put(cloth_, ragged(rect(shape, *SHEET, 10), seed, 9, 70), 7, 5)
	# (the seam of the two widths, down the sheet, and its hem)
	seam = [(660, SHEET[1] + 6), (654, 400), (662, 760), (657, SHEET[3] - 6)]
	d, _ = line(shape, seam, 7)
	sheet.height += smooth(d, 3, -3) * 1.6
	stitches(sheet, seam, 30, 13, 3.4, 8.5, seed, ('#3a3226', '#75684f', '#a39577'))
	lines, on, inside = drawn(shape, seed)
	x, y = places(shape)
	# the sea washed in thin green-grey, the land left the colour of the cloth
	sheet.soak('#6f8a84', smooth(on['out'], -0.2, 0.9) * inside * 0.38)
	sheet.soak('#8a7a52', on['wood'] * inside * 0.3)
	for k, at_y in enumerate((246, 402)):
		lines = np.maximum(lines, rule(shape, at_y, WRITING[0], WRITING[2], seed + k * 5))
	sheet.soak('#3d2c22', blur(lines, 2.4) * 0.5).stain('#1a1310', lines * 0.92)
	# salt where the sea dried in it, damp from below
	tide = smooth(noise(shape, 260, seed + 9, 4) + (y - 760) / 500, 0.1, 0.5)
	rim = np.clip(tide - blur(tide, 5), 0, 1) * 3
	sheet.soak('#6d6a5a', tide * 0.35).stain('#d9d2bd', np.clip(rim, 0, 0.5) * smooth(noise(shape, 9, seed + 10, 3), -0.2, 0.6))
	bleed('brinehold', sheet, 1500, 930, 150, seed + 2, 0.5)
	for bx, by in ((98, 86), (WIDE - 98, 84), (96, HIGH - 86), (WIDE - 100, HIGH - 88), (960, 70), (960, HIGH - 70)):
		bolt(sheet, bx, by, 11, 7, seed, 0.8)
	worn_edges(sheet, 0.8)
	return lit(sheet, ground=False, deep=0.8)


def coldforge(seed=5):
	"""A tablet of fired clay on the kiln hall's slag floor: the land cut into it before the fire, soot in the cuts, a corner broken off"""
	sheet = Sheet(WIDE, HIGH)
	shape = sheet.shape
	x, y = places(shape)
	sheet.put(slag(shape, seed), rect(shape, -9, -9, WIDE + 9, HIGH + 9), 0, 1)
	tablet = ragged(rect(shape, *SHEET, 26), seed, 5, 120)
	# (the corner that broke: a straight break, with a little bitten out of it)
	tablet = np.maximum(tablet, ((x - SHEET[2] + 190) + (SHEET[1] + 150 - y)) / 1.414 - 120 + noise(shape, 30, seed + 4, 3) * 5)
	clay_ = sheet_of('coldforge', shape, seed)
	# (the stuff's fine grain is one small picture laid again and again, which shows on so large a piece: taken out, and pits of the tablet's own put in)
	clay_.height = clay_.height - grain('plaster', x, y, 380)[1] * 0.8
	pits = smooth(noise(shape, 9, seed + 11, 3, 0.7) * smooth(noise(shape, 300, seed + 12, 3), -0.2, 0.8), 0.6, 0.85) * smooth(x, 560, 760)
	clay_.height = clay_.height - pits * 3.5
	# (the soot it was burnt with lies on its right half and its rim: what is written on stays clear)
	soot = smooth(noise(shape, 260, seed + 6, 4), 0.0, 0.9) * 0.62
	clean = (clay_.colour - colour('#17120f') * soot[..., None]) / (1 - soot[..., None])
	keep = soot * np.maximum(smooth(x, 900, 1500) * 0.8, smooth(-rect(shape, *SHEET), 110, 10))
	clay_.colour = mix(np.clip(clean, 0, 1), colour('#17120f'), keep) * (1 - pits * 0.3)[..., None]
	# (no crack through what is written: under the heading and the story the clay is whole, its cracks closed)
	whole = smooth(-rect(shape, WRITING[0] - 40, WRITING[1] - 50, WRITING[2] + 40, 660), -40, 30)
	clay_.height = clay_.height * (1 - whole) + blur(clay_.height, 16) * whole
	for part in range(3):
		clay_.colour[..., part] = clay_.colour[..., part] * (1 - whole) + blur(clay_.colour[..., part], 16) * whole
	# (and its skin put back there: fine pits and a slow unevenness, or it is smoother than the rest)
	clay_.height = clay_.height + ((noise(shape, 7, seed + 21, 3) - 0.5) * 0.45 + (noise(shape, 60, seed + 22, 3) - 0.5) * 0.7) * whole
	sheet.put(clay_, tablet, 22, 9, 16)
	lines, on, inside = drawn(shape, seed)
	for k, at_y in enumerate((246, 402)):
		lines = np.maximum(lines, rule(shape, at_y, WRITING[0], WRITING[2], seed + k * 5, 2.2))
	cut = blur(lines, 1.2)
	# the sea a shade lower and glazed dull, the land rough
	water = smooth(on['out'], -0.1, 0.5) * inside
	sheet.height -= water * 2.2
	sheet.stain('#3c4a44', water * 0.42, 0.45)
	sheet.sink(-(cut - 0.35) * 6, 3.4, 2.2)
	sheet.stain('#120c0a', np.clip(cut * 1.15, 0, 0.9), 0.05)
	# soot and ash lying in what is low, and where the fire licked it
	licked = smooth(noise(shape, 380, seed + 7, 4) + (x - 1300) / 1700, 0.25, 0.75) * smooth(x, 700, 1000)
	sheet.soak('#4a3a33', licked * 0.55)
	bleed('coldforge', sheet, 420, 900, 120, seed + 2)
	worn_edges(sheet, 1.1)
	return lit(sheet, ground=False, deep=1.0)


def windhollow(seed=7):
	"""A scraped hide stretched on a frame of bleached wood by sinew: the land burnt in with a hot iron, blood soaked into one corner"""
	sheet = Sheet(WIDE, HIGH)
	shape = sheet.shape
	x, y = places(shape)
	sheet.put(felt(shape, seed), rect(shape, -9, -9, WIDE + 9, HIGH + 9), 0, 1)
	# (a hide is no rectangle: its sides hang in between the ties)
	sag = np.minimum.reduce([np.abs(np.sin((x - SHEET[0]) / (SHEET[2] - SHEET[0]) * np.pi * 6)), np.abs(np.sin((y - SHEET[1]) / (SHEET[3] - SHEET[1]) * np.pi * 4))])
	skin = ragged(rect(shape, *SHEET, 60) + (1 - sag) * 0 + np.minimum(sag, 0.6) * 22 - 10, seed, 7, 90)
	sheet.put(sheet_of('windhollow', shape, seed), skin, 6, 4)
	# the ties: from the hide's points out over the edge
	for k in range(7):
		tx = SHEET[0] + (k + 0.0) * (SHEET[2] - SHEET[0]) / 6
		for ty, away in ((SHEET[1] + 14, -70), (SHEET[3] - 14, 70)):
			stitches(sheet, [(tx, ty), (tx + 6, ty + away)], 200, 60, 3.2, 6, seed + k, ('#5a4a36', '#a08c6c', '#cfbd98'))
	lines, on, inside = drawn(shape, seed)
	for k, at_y in enumerate((246, 402)):
		lines = np.maximum(lines, rule(shape, at_y, WRITING[0], WRITING[2], seed + k * 5, 2.0))
	# burnt in: dark brown with a scorched rim round every line, a little sunk
	scorch = blur(lines, 4)
	sheet.soak('#7a4a25', np.clip(scorch * 1.6, 0, 0.75))
	sheet.sink(-(blur(lines, 1) - 0.4) * 5, 1.2, 2)
	sheet.stain('#23110a', lines * 0.9, 0.12)
	# the sea rubbed with ash
	sheet.soak('#77756c', smooth(on['out'], -0.1, 0.8) * inside * 0.5)
	sheet.soak('#6a5a36', on['wood'] * inside * 0.3)
	# (old blood, soaked into the hide and brown by now, darker at its rim)
	wet = blur(spatter(shape, 1560, 935, 120, seed + 2, 40), 5)
	wide = smooth(wet + noise(shape, 26, seed + 3, 4, 0.65) * 0.14, 0.2, 0.5)
	sheet.stain('#4a1c13', wide * 0.72).stain('#230c09', np.clip(wide - blur(wide, 6), 0, 1) * 0.7)
	worn_edges(sheet, 0.9)
	return lit(sheet, ground=False, deep=0.8)


def mothveil(seed=9):
	"""Old silk on dark violet wood: the land painted fine in violet-black, the roads in pale gold; moths have been at its edges"""
	sheet = Sheet(WIDE, HIGH)
	shape = sheet.shape
	x, y = places(shape)
	sheet.put(board('mothveil', shape, seed), rect(shape, -9, -9, WIDE + 9, HIGH + 9), 0, 1)
	veil = ragged(rect(shape, *SHEET, 4), seed, 5, 50)
	# (eaten: holes, more of them towards the rim)
	rim = smooth(-rect(shape, *SHEET), 150, 10)
	eaten = noise(shape, 34, seed + 3, 4, 0.6) - 1.28 + rim * 0.75
	veil = np.maximum(veil, eaten * 30)
	sheet.put(sheet_of('mothveil', shape, seed), veil, 4, 2)
	lines, on, inside = drawn(shape, seed)
	for k, at_y in enumerate((246, 402)):
		lines = np.maximum(lines, rule(shape, at_y, WRITING[0], WRITING[2], seed + k * 5, 1.3))
	sheet.soak('#6f6a8c', smooth(on['out'], -0.2, 0.9) * inside * 0.5)
	sheet.soak('#58506e', on['wood'] * inside * 0.45)
	sheet.soak('#4a3a5c', blur(lines, 2) * 0.45).stain('#1c1426', lines * 0.9)
	# gold leaf on the frame, most of it rubbed off
	gilt = smooth(np.abs(rect(shape, MAP[0] - 21, MAP[1] - 21, MAP[2] + 21, MAP[3] + 21)), 3.2, 1.6) * smooth(noise(shape, 16, seed + 5, 3), -0.3, 0.5)
	sheet.stain('#c9a65a', gilt * 0.85, 0.7, 0.4)
	sheet.metal = np.maximum(sheet.metal, gilt * 0.8)
	# dust lying on it
	sheet.stain('#b8ae9c', smooth(noise(shape, 200, seed + 6, 5), 0.1, 0.9) * 0.22)
	# (a fine spray, as from a blade drawn fast)
	sheet.stain('#4a0d12', spatter(shape, 1560, 930, 130, seed + 2, 190, 0.35) * 0.85, 0.4)
	worn_edges(sheet, 0.6)
	return lit(sheet, ground=False, deep=0.7)


MAKERS = dict(brinehold=brinehold, coldforge=coldforge, windhollow=windhollow, mothveil=mothveil)

if __name__ == '__main__':
	for people in sys.argv[1:] or MAKERS:
		save(MAKERS[people]()[..., :3], f'loading/{people}.webp', 82)
