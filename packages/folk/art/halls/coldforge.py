"""
The Coldforge's buildings: what the fire made. Brick that leans and is held by iron, chimneys that never rest, clay masks over glowing mouths,
glazed ware mended with gold (their own shoulders and faces are made so: `../coldforge.py`), broken pots used again and slag heaped by the door.

What is seen from near is laid over with the game's repeating surfaces (`close.py`): cast slag for the great walls, small brick for the rest, iron, hewn
stone, wood, horn. The stuffs here keep what is large: the colour, the soot over every fire, the light of it.

First what the set is made with: its stuffs, then its parts (a `Storey` of leaning brick, a chimney, a mouth with fire in it, a mask, tiles, ware),
then the twelve.
"""
from close import over
from kit import *
from mathutils import Vector

buildings = {}
building = maker_of(buildings)

# (a people whose fire goes out: what is built is grey and cold, so that the fire and the one worn cloth are all the orange there is)
BRICK, PALE, UMBER, CLAY = '#594844', '#6c5b55', '#40343a', '#806354'
CREAM, OXIDE, GOLD, GOLDDARK = '#cdc0aa', '#692e26', '#a98a58', '#5f4832'
INK, IRON, SOOT = '#3a323e', '#575061', '#2c2432'
# (on a wall: dark, and still a colour. COLD: what the slag is where it ran to glass, a blue-black)
SOOTED, COLD = '#332a31', '#353a4b'
SEA, COBALT = '#3f7266', '#435b83'
# (deep on purpose: what shines goes pale under the game's bloom)
FLAME, HOT, WHITE_HOT = '#ee560f', '#ff8f1f', '#ffc64a'


# ---------------------------------------------------------------- drawn on ware

def spiral(x, z, wide, turns=2.2, line=0.22):
	"""Their sign, a curl of smoke: how much of it is here, `wide` across, round the origin. `line`: how thick against the gap"""
	far = np.hypot(x, z)
	pitch = wide / 2 / turns
	turn = np.arctan2(z, x) / (2 * math.pi)
	off = np.abs((far / pitch - turn) % 1 - 0.5)
	return (1 - span(off, line, line + 0.12)) * (1 - span(far, wide * 0.46, wide * 0.5))


def teeth_of(x, z, low, high, every):
	"""A row of triangles standing on `low` with their points at `high`"""
	share = (z - low) / (high - low)
	across = np.abs((x / every) % 1 - 0.5) * 2
	return ((share > 0) & (share < 1) & (across < 1 - share)).astype('f4')


def warmed(t, heats):
	"""The light of fires near by, on what faces them. `heats`: (where, how far it reaches, how strong)"""
	for place, reach, much in heats:
		way = np.asarray(place, 'f4') - t.at
		far = np.linalg.norm(way, axis=1)
		faces = np.clip((unit(way) * t.out).sum(1) * 0.6 + 0.5, 0, 1)
		lit = np.exp(-(far / reach) ** 2) * faces * much
		t.lay('#c24a14', lit * 0.45, 'light')
		t.shine('#c23a10', lit * 0.45)


# ---------------------------------------------------------------- stuffs

def burning(t, heat, where=1.0, much=1.0):
	"""
	Fire, as the game's own flames are coloured: dark red where it ends (`heat` 0), orange, yellow-white at its heart (1). `where`: how much of it is
	here, `much`: how far it shines. Its picture is dark on purpose: daylight comes on top of what shines, and makes salmon of a bright one
	"""
	colour = np.zeros((len(t.x), 3), 'f4') + rgb('#1b0808')
	for tone, low, high in (('#5c1006', 0.08, 0.24), ('#a82c04', 0.26, 0.42), ('#e05e06', 0.44, 0.58), ('#f59a16', 0.64, 0.78), ('#ffdd74', 0.86, 1.0)):
		colour = mix(colour, rgb(tone), span(heat, low, high)[:, None])
	t.lay(colour * mix(0.62, 1.0, span(heat, 0.5, 1.0))[:, None], where)
	t.shine(colour * span(heat, 0.05, 0.5)[:, None], where * much)


def sooted(t, fires, much=0.88):
	"""What smoke leaves on the wall over a fire. `fires`: (the middle of its top edge, how wide it is, how high the soot goes)"""
	for place, wide, high in fires:
		way = t.at - np.asarray(place, 'f4')
		up = way[:, 2] / high
		aside = np.hypot(way[:, 0], way[:, 1]) / (wide * (0.55 + 0.35 * np.clip(up, 0, 1)))
		licked = np.exp(-aside ** 2 * 1.6) * span(up, -0.12, 0.02) * span(up, 1.0, 0.15)
		ragged = 0.35 + 1.3 * t.clouds((0.11, 0.11, 0.6), 81, 3, 'at')
		t.lay(SOOTED, np.clip(licked * ragged * 2.2, 0, 1) * much)


@stuff
def fired(t, colour=BRICK, heats=(), soots=(), sooty=0.25, patched=0.5, glassy=0.0):
	"""
	What they fire or cast, without its joints (those are the surface's): burnt darker here, of an older wall there, `glassy` where the slag ran.
	`soots`: the fires under it (`sooted`)
	"""
	near, _, which = t.cells(0.62, 74, 'at')
	t.lay(colour)
	t.lay(lighter(colour, 1.22), (which > 0.62) * span(near, 0.75, 0.55) * 0.35)
	t.lay('#8a7061', span(t.clouds(0.9, 71, 2, 'at'), 0.56, 0.66) * patched * 0.40)
	t.lay(COLD, span(t.clouds(0.45, 78, 3, 'at'), 0.50, 0.72) * 0.45)
	t.lay(UMBER, span(t.clouds(0.7, 72, 3, 'at'), 0.54, 0.68) * 0.65)
	t.lay(darker(colour, 0.62), span(t.clouds(0.22, 75, 3), 0.52, 0.78) * 0.50)
	if glassy:
		ran = span(t.clouds((0.22, 0.22, 0.7), 76, 3, 'at'), 0.55, 0.70) * glassy
		t.lay(COLD, ran * 0.80)
		t.lay('#76858f', ran * span(t.clouds(0.09, 77, 2), 0.60, 0.78) * 0.45)
	t.streaked(SOOTED, 0.40, 0.16, 1.1, 73)
	t.lay(SOOTED, span(t.clouds(0.5, 6, 3, 'at'), 0.35, 0.75) * sooty)
	sooted(t, soots)
	warmed(t, heats)
	t.worn(lighter(colour, 1.45), 0.55)
	t.weathered(dirt='#3c3a44', much=0.4)


def kilned(colour=BRICK, small=False, **more):
	"""Their walls: great blocks of cast slag, or (`small`) brick"""
	return over(fired(colour, **more), 'brick', 2.2, 2.1) if small else over(fired(colour, glassy=0.7, **more), 'slag', 1.9, 1.55)


def aged(t, colour, much=1.0, bare=CLAY):
	"""
	What years over fires do to glaze: fine black cracks, soot in every hollow and down from every edge, pieces of it sprung off to the raw clay
	(`bare`). Laid last, over whatever sign was painted on it
	"""
	_, crackle, _ = t.cells(0.085, 5)
	t.lay(darker(colour, 0.40), span(crackle, 0.70, 0.95) * span(t.clouds(0.35, 35, 2), 0.35, 0.65) * 0.55 * much)
	crack = t.veins(0.42, 0.006, 36, octaves=3) * span(t.clouds(0.6, 37, 1), 0.40, 0.52) * much
	t.lay(SOOTED, crack * 0.95)
	t.raise_(-0.007 * crack)
	# (a yellow skin of smoke, then the soot itself)
	t.lay('#94836a', span(t.clouds(0.34, 38, 3), 0.42, 0.75) * 0.45 * much)
	t.lay(SOOTED, np.clip(span(t.clouds((0.09, 0.09, 0.55), 39, 3, 'at'), 0.52, 0.80) * (1 - t.up() * 0.5) * 0.55 + t.hollow * 0.60, 0, 1) * much)
	# (it springs off in flakes with corners, most at the edges and here and there together)
	_, joint, which = t.cells(0.11, 40)
	loose = span(t.clouds(0.55, 41, 2) + t.edge * 0.22, 0.56, 0.62)
	chip = np.maximum((which < 0.24) * span(joint, 0.92, 0.80) * loose, span(t.clouds(0.09, 44, 3) + t.edge * 0.30, 0.80, 0.82)) * much
	t.lay(bare, chip)
	t.lay(darker(bare, 0.62), chip * span(t.clouds(0.05, 42, 2), 0.45, 0.75) * 0.8)
	t.raise_(-0.010 * chip)
	t.worn(darker(bare, 0.9), 0.75)


def brushed(t, seed=43):
	"""A sign put on with a hard brush, long ago: how much of its paint is left"""
	return 0.96 - 0.62 * span(t.clouds((0.20, 0.20, 0.05), seed, 3), 0.50, 0.78)


@stuff
def _glazed(t, colour=CREAM, teeth=(), lines=(), curls=(), bare=0.0, gold=0.6, soot_from=None, sign=OXIDE, old=1.0, bare_of=CLAY):
	"""
	Fired and glazed ware: crackled, sooty, mended with gold. By metres along the part's own z (up a `lathe`): `teeth` (low, high, every) rows of
	triangles, `lines` (at, wide) round it, `curls` (x, z, wide). `bare`: how high the raw clay of its foot shows under the glaze's runs. `old`: how
	much it has been through (`aged`; 0: that is laid later), `bare_of`: the clay under it
	"""
	t.lay(colour)
	t.lay(darker(colour, 0.74), span(t.clouds(0.5, 1, 3), 0.42, 0.78) * 0.7)
	t.lay(lighter(colour, 1.14), span(t.clouds(0.22, 2, 2), 0.55, 0.8) * 0.6)
	left = brushed(t) if teeth or lines or curls else 1
	for low, high, every in teeth:
		t.lay(sign, teeth_of(t.x, t.z, low, high, every) * left)
	for where, wide in lines:
		t.lay(sign, (1 - span(np.abs(t.z - where), wide / 2, wide / 2 + t.texel)) * left)
	for x, z, wide in curls:
		t.lay(sign, spiral(t.x - x, t.z - z, wide) * left)
	if bare:
		runs = bare + (t.clouds((0.05, 0.05, 9), 8, 2) - 0.5) * bare * 1.4
		raw = 1 - span(t.z - runs, -0.01, 0.01)
		t.lay(CLAY, raw)
		t.lay(darker(CLAY, 0.7), raw * span(t.clouds(0.08, 9, 2), 0.5, 0.8) * 0.6)
		t.raise_(-0.012 * raw)
	if old:
		aged(t, colour, old, bare_of)
	if gold:
		seam = t.veins(0.55, 0.0065, 31, octaves=2) * span(t.clouds(0.8, 32, 1), 0.50, 0.58) * gold
		t.lay(GOLDDARK, seam * 1.4)
		t.lay(GOLD, seam * span(t.clouds(0.07, 34, 2), 0.35, 0.60) * 1.2)
		t.raise_(0.008 * seam)
	if soot_from is not None:
		t.lay(SOOTED, span(t.z + (t.clouds(0.12, 33, 2) - 0.5) * 0.2, soot_from - 0.12, soot_from + 0.20) * 0.85)
	t.weathered(much=0.45)
	t.crisp[:] = 0.7


def glazed(*said, shine=False, **more):
	return over(_glazed(*said, shine=shine, **more), 'plaster', 1.3, 1.3)


@stuff
def _coals(t, heat=0.35, size=0.15):
	"""Embers in a heap: dark crusts, the fire in the cracks between them, one here and there (`heat`: how many) hot all through"""
	near, edge, which = t.cells(size, 3)
	lump = span(near, 0.75, 0.30)
	through = (which < heat) * span(near, 0.8, 0.2)
	t.lay('#6e1f12')
	t.lay('#3d1a1e', lump * 0.8)
	t.lay('#e2460f', through)
	t.lay(HOT, through * span(near, 0.45, 0.1) * 0.8)
	# (the cracks wide here, closed there: no honeycomb)
	open_ = span(t.clouds(size * 1.3, 6, 2), 0.36, 0.62)
	crack = span(edge, 0.55, 0.95) * open_
	t.lay(FLAME, crack)
	t.lay(HOT, span(edge, 0.85, 1.0) * open_ * 0.7)
	t.lay('#7d4038', span(t.clouds(size * 0.4, 7, 2), 0.58, 0.8) * lump * (1 - crack) * 0.6)
	t.raise_(0.05 * (1 - near) - 0.02 * edge)
	t.glow = t.colour * np.maximum(crack, through * 0.9)[:, None]
	t.crisp[:] = 0.8


def coals(*said):
	return over(_coals(*said), 'stone', 0.9, 0.9)


@stuff
def furnace(t, wide, high, much=1.0, foot=0.0):
	"""The fire at the back of a mouth, seen past its sides (own x across from the middle, z up): yellow at its foot, tongues of it, dark red above"""
	up = np.clip((t.z - foot) / high, 0, 1)
	# (they lean as they rise, and come apart to their tips)
	swept = np.stack([t.x + 0.10 * wide * np.sin(up * 7 + t.x / wide * 3), t.y, t.z], -1)
	broad = noise(swept, (0.17 * wide, 1, 0.55 * high), 3, 2) - 0.5
	fine = noise(swept, (0.055 * wide, 1, 0.30 * high), 4, 2) - 0.5
	rise = up * 1.05 + (np.abs(t.x / wide) * 2) ** 2 * 0.38 + broad * 1.2 + fine * 0.8 * (0.3 + up)
	burning(t, np.clip(0.96 - rise * 1.12, 0, 1), much=much)
	t.crisp[:] = 0.8


@stuff
def _horned(t, long, colour=CREAM):
	"""A clay horn along its z: glazed, its point black with smoke, a ring between"""
	glazed(colour, gold=0.0)(t)
	share = t.z / long
	t.lay(darker(CLAY, 0.8), span(share, 0.16, 0.0) * 0.7)
	t.lay('#4b3234', span(share, 0.60, 0.62) * brushed(t))
	t.lay(SOOTED, span(share + (t.clouds(0.10, 49, 2) - 0.5) * 0.4, 0.60, 0.92) * 0.90)
	t.lay(GOLDDARK, 1 - span(np.abs(share - 0.60), 0.018, 0.026))
	t.raise_(0.012 * np.sin(t.z * 60) ** 2 * span(share, 0.5, 0.1))


def horned(long, colour=CREAM, shine=True):
	return over(_horned(long, colour, shine=shine), 'horn')


@stuff
def _owners(t, curls=(), hem=0.0, long=1.0, crown=None, smoke=None, base='#9c9c9c', burnt='#3b2116'):
	"""
	The owner's cloth: their curl burnt into it, and a row of teeth along its foot (`long`: where that is, down its own z; `hem`: how
	high they are). `crown`: (x, y, wide) of a curl on what lies flat, by where it is in the building. The race's looks say `worn`: what is grey here
	takes the owner's colour, as dull as the grey is, and what is brown stays so. `smoke`: (from, to), how high in the building the cloth is
	clean and how high it is black: for what is tied round a chimney; such a cloth is patched too
	"""
	t.lay(base)
	# (the long folds it hangs in, deep between them)
	folds = t.clouds((0.11, 0.11, 1.5), 90, 2)
	t.lay('#6a6a6a', span(folds, 0.50, 0.74) * 0.70)
	t.lay('#c8c8c8', span(1 - folds, 0.54, 0.76) * 0.60)
	t.raise_((0.5 - folds) * 0.035)
	if smoke or crown:
		_, seam, which = t.cells(0.34, 95, 'at')
		patch = (which < 0.30) * 1.0
		t.lay('#77716e', patch * 0.75)
		t.lay('#3a2a22', patch * span(seam, 0.84, 0.93) * 0.8)
		t.raise_(0.012 * patch)
	marks = np.zeros(len(t.x), 'f4')
	for x, z, wide in curls:
		marks = np.maximum(marks, spiral(t.x - x, t.z - z, wide, 2.0, 0.2))
	if crown:
		marks = np.maximum(marks, spiral(t.at[:, 0] - crown[0], t.at[:, 1] - crown[1], crown[2], 2.0, 0.2) * span(t.up(), 0.45, 0.70))
	if hem:
		marks = np.maximum(marks, teeth_of(t.x, -t.z, -long + hem * 0.35, -long + hem * 1.35, hem * 0.9))
		marks = np.maximum(marks, 1 - span(np.abs(t.z - long + hem * 0.18), hem * 0.10, hem * 0.14))
	t.lay(burnt, marks * (0.94 - 0.40 * span(t.clouds(0.10, 94, 3), 0.52, 0.76)))
	# (their fires have been at it: brown with smoke, scorched along its edges, soot run down it)
	t.lay('#6b4a34', span(t.clouds((0.30, 0.30, 0.6), 91, 3), 0.55, 0.82) * 0.42)
	t.lay('#38241a', span(t.edge + (t.clouds(0.09, 92, 3) - 0.5) * 0.9, 0.62, 0.98) * 0.80)
	t.streaked('#4a3122', 0.32, 0.09, 0.9, 93)
	t.lay('#33231c', t.hollow * 0.28)
	if smoke:
		black = span(t.at[:, 2] + (t.clouds((0.16, 0.16, 0.7), 96, 3, 'at') - 0.5) * 0.9, *smoke)
		t.lay('#3d2c26', black * 0.80)
	t.crisp[:] = 0.5


def owners(*said, **more):
	return over(_owners(*said, **more), 'weave', 0.26, 0.26)


@stuff
def _clay_wet(t, colour='#86685a'):
	"""Clay as it comes to hand: dark, sleek, the marks of fingers round it"""
	t.lay(colour)
	t.lay(darker(colour, 0.7), span(t.clouds(0.3, 1, 3), 0.45, 0.75) * 0.6)
	fingers, _ = t.bands(t.z, 0.07, 0.03, 0.05)
	t.lay(lighter(colour, 1.25), fingers * 0.45)
	t.raise_(0.010 * fingers)
	t.lay(darker(colour, 0.5), t.hollow * 0.6)
	t.worn(lighter(colour, 1.4), 0.4)


def clay_wet(*said):
	return over(_clay_wet(*said), 'plaster', 1.2, 1.2)


@stuff
def _cooling(t, hot=1.0):
	"""Clay just out of the fire: dark where it has cooled, red under that, bright in its cracks"""
	patch = t.clouds(0.35, 1, 3, 'at')
	t.lay('#7a2a18')
	t.lay('#4a2326', span(patch, 0.42, 0.62) * 0.9)
	t.lay('#c23a10', span(1 - patch, 0.55, 0.75) * hot)
	seam = t.veins(0.28, 0.018, 13, octaves=2) * span(t.clouds(0.4, 14, 1, 'at'), 0.38, 0.55) * hot
	t.lay(FLAME, seam)
	t.lay(HOT, seam ** 3 * 0.9)
	t.raise_((patch - 0.5) * 0.03 - 0.012 * seam)
	t.lay(darker('#4a2326', 0.6), t.hollow * 0.5)
	t.shine('#d8480f', np.clip(seam + span(1 - patch, 0.55, 0.75) * 0.35 * hot, 0, 1))


def cooling(hot=1.0):
	return over(_cooling(hot), 'stone', 1.4, 1.4)


@stuff
def _slag(t, colour='#4a4150', hot=0.5):
	"""What is raked out: glassy, black and violet, still red in its cracks"""
	stone_paint(colour, '#2f2836', cracked=0.2)(t)
	t.lay('#7d6a8c', span(t.clouds(0.14, 6, 2), 0.58, 0.8) * 0.5)
	seam = t.veins(0.30, 0.030, 11) * span(t.clouds(0.5, 12, 2, 'at'), 0.48, 0.62) * hot
	t.lay(FLAME, seam)
	t.lay(HOT, seam ** 3)
	t.raise_(-0.014 * seam)
	t.shine(FLAME, seam)


def slag(*said, **more):
	return over(_slag(*said, **more), 'stone', 1.3, 1.3)


@stuff
def _ashes(t, hot=0.4):
	"""What is left when all has burned: fine and grey, cinders in it, an ember here and there that has not heard"""
	t.lay('#7f757b')
	t.lay('#a79c9d', span(t.clouds(0.10, 1, 4, 'at'), 0.42, 0.70) * 0.75)
	t.lay('#574d59', span(t.clouds(0.17, 2, 3, 'at'), 0.50, 0.74) * 0.75)
	near, _, which = t.cells(0.040, 3, 'at')
	cinder = (which < 0.22) * span(near, 0.62, 0.40)
	t.lay('#40343f', cinder * 0.90)
	t.raise_(0.012 * cinder + 0.03 * t.clouds(0.10, 1, 4, 'at'))
	alight = (which < 0.05 * hot) * span(near, 0.60, 0.25)
	t.lay(FLAME, alight)
	t.shine(FLAME, alight)
	t.lay('#574b58', t.hollow * 0.5)


def ashes(hot=0.4):
	return over(_ashes(hot), 'plaster', 0.7, 0.7)


@stuff
def smoked(t):
	"""Their glass: nearly blind with soot, and low behind it what burns in the shop"""
	up = (t.z - t.z.min()) / max(float(np.ptp(t.z)), 1e-6)
	t.lay('#4a4648')
	t.lay('#6b625c', span(t.clouds((0.05, 0.05, 0.30), 1, 3, 'at'), 0.50, 0.74) * 0.6)
	heat = np.clip(0.74 - up * 0.62 + (t.clouds((0.12, 0.12, 0.22), 2, 3, 'at') - 0.5) * 1.1 - t.edge * 0.35, 0, 1)
	burning(t, heat, span(heat, 0.10, 0.45) * 0.85, 0.6)
	t.lay(SOOTED, np.clip(t.edge * 0.6 + span(t.clouds(0.09, 3, 3, 'at') + up * 0.30, 0.68, 0.92), 0, 1) * 0.75)
	t.crisp[:] = 0.7


def iron(rust=0.35, colour=IRON):
	return over(metal(colour, rust=rust), 'iron')


def gilt():
	return over(metal(GOLD, dark=GOLDDARK, shine=True), 'iron')


def timber(colour='#5e4c41', along='x'):
	"""Sawn, its grain along x; whole poles, a `tube`'s, along z"""
	return over(wood(colour, along=along), 'wood')


def hewn(colour='#6d5f5c', second='#46404a', **more):
	return over(stone_paint(colour, second, dirt='#3a2a30', **more), 'stone', 1.6, 1.6)


def tooth():
	return over(bone('#f4ead0'), 'bone', 0.4, 0.4)


def tanned(colour, **more):
	return over(leather(colour, **more), 'hide')


def limed(*said, **more):
	"""Lime, clay and hair laid on by hand"""
	return over(plaster(*said, **more), 'plaster')


# ---------------------------------------------------------------- walls

SIDES = {'front': 0, 'right': 90, 'back': 180, 'left': -90}


class Storey:
	"""
	A box of brick that narrows upwards, one of a stack. `middle`: of its foot. `top`: how wide it is above against below. `turn`: degrees
	round. Things are set on its walls by `spot`
	"""
	def __init__(self, middle, size, top=0.9, turn=0.0):
		self.middle, self.top, self.turn = middle, top, turn
		self.wide, self.deep, self.high = size

	def spot(self, side, along=0.0, up=0.0, out=0.0):
		"""A place on a wall, facing out of it and leaning with it: `along` it from its middle, `up` from its foot, `out` from it"""
		half = (self.deep if side in ('front', 'back') else self.wide) / 2
		lean = math.degrees(math.atan2(half * (1 - self.top), self.high))
		reach = half * (1 - (1 - self.top) * up / self.high)
		return at(self.middle, z=self.turn) @ at(z=SIDES[side]) @ at((along, -reach, up), x=-lean) @ at((0, -out, 0))

	def across(self, side, up):
		"""How wide a wall is, so far up it"""
		whole = self.wide if side in ('front', 'back') else self.deep
		return whole * (1 - (1 - self.top) * up / self.high)

	def built(self, b, made_of, seed=0, uneven=0.09, **more):
		"""The walls themselves, no two courses quite over each other"""
		form = box(self.wide, self.deep, self.high, 0).finer(2)

		def leaning(points):
			share = points[:, 2:] / self.high
			points[:, :2] *= 1 - (1 - self.top) * share
			return points
		form = form.bent(leaning).roughened(uneven, 0.8, seed)
		b.put(form.placed(at(self.middle, z=self.turn)), made_of, **more)

	def quoined(self, b, made_of, high=0.30, seed=0, size=0.46, corners=((-1, -1), (1, -1), (1, 1), (-1, 1)), **more):
		"""Big blocks up its corners, one long this way, the next that"""
		many = max(2, round(self.high / high))
		random = np.random.RandomState(seed + 20)
		places = []
		for i in range(many):
			up = self.high * i / many
			for x, y in corners:
				half_wide, half_deep = self.across('front', up) / 2, self.across('right', up) / 2
				out = random.uniform(0.01, 0.07)
				long, short = size * 0.5, size * 0.34
				inward = (long, short) if i % 2 else (short, long)
				spot = (x * (half_wide + out - inward[0]), y * (half_deep + out - inward[1]), up)
				places.append(at(self.middle, z=self.turn) @ at(spot, z=(0 if i % 2 else 90) + random.uniform(-4, 4)))
		forms = [stone(size, size * 0.68, self.high / many * 0.97, s + seed, 0.04, 0.08) for s in range(4)]
		b.many(forms, made_of, places, **more)

	def coursed(self, b, forms, made_of, up, every=0.34, out=0.08, tilt=0.0, sides=('front', 'right', 'back', 'left'), seed=0, **more):
		"""Things in a row round its walls: blocks that carry what is above, a row of brick ends, the stones of its foot"""
		random = np.random.RandomState(seed + 40)
		places = []
		for side in sides:
			wide = self.across(side, up)
			many = max(1, round(wide / every))
			for i in range(many):
				along = (i + 0.5) / many * wide - wide / 2
				places.append(self.spot(side, along, up, out) @ at(x=tilt, y=random.uniform(-3, 3), z=random.uniform(-5, 5)))
		b.many(forms, made_of, places, **more)


# ---------------------------------------------------------------- parts

def pot(profile, sides=14, thick=0.05, smooth=3):
	"""A vessel open above, its profile (radius, height) from the foot up: the outside, its lip, and a good way down inside"""
	line = curve(np.array(profile, 'f8'), smooth) if smooth else np.array(profile, 'f8')
	inside = line[::-1][: max(3, len(line) // 2)].copy()
	inside[:, 0] = np.maximum(inside[:, 0] - thick, 0.02)
	return lathe(np.concatenate([line, inside + (0, 0.012)]), sides)


def split(form):
	"""In triangles: a face with many corners and a dent in it (after `cut`) does not know which way it looks"""
	return form._through(lambda thing: thing.modifiers.new('split', 'TRIANGULATE'))


def leaning(way, high, bow=1.3):
	"""For `bent`: the higher, the further `way` (metres at `high`)"""
	def bend(points):
		share = np.clip(points[:, 2:] / high, 0, None) ** bow
		points[:, :2] += np.asarray(way, 'f8') * share
		return points
	return bend


class Chimney:
	"""
	A stack of brick that has been built on more than once: `foot`, how `high` with its pot, how `wide`, how far it `leans` at its top.
	`sides`: 4 is square, 8 or more round. After it is `built`, `tip` is where its smoke comes from
	"""
	def __init__(self, foot, high, wide=0.6, leans=(0.0, 0.0), sides=4, turn=0.0):
		self.foot, self.high, self.wide, self.leans, self.sides, self.turn = foot, high, wide, leans, sides, turn
		self.pot_high = min(0.75, high * 0.28)
		self.tip = tuple(np.add(foot, (leans[0], leans[1], high)))

	def _stood(self, form):
		return form.bent(leaning(self.leans, self.high)).to(self.foot)

	def built(self, b, made_of, hoops, ware, seed=0, collars=2, **more):
		random = np.random.RandomState(seed + 60)
		reach = self.wide / 2 * (math.sqrt(2) if self.sides == 4 else 1)
		stack = self.high - self.pot_high
		steps = max(3, round(stack / 0.45))
		line = [(reach * 1.16, -0.05), (reach * 1.13, 0.16), (reach * 1.0, 0.20)]
		for i in range(1, steps):
			share = i / steps
			line.append((reach * (1 - 0.20 * share) * random.uniform(0.96, 1.05), stack * share))
		line += [(reach * 0.80, stack - 0.20), (reach * 1.02, stack - 0.14), (reach * 1.04, stack - 0.01), (reach * 0.5, stack)]
		body = lathe(line, self.sides).turned(z=(45 if self.sides == 4 else 0) + self.turn)
		# (what falls back out of it blackens its head)
		b.soots.append((np.add(self.foot, (self.leans[0], self.leans[1], stack + 0.1)), reach * 1.9, -stack * 0.5))
		b.put(self._stood(body.roughened(0.03, 0.4, seed)), made_of, **more)
		for i in range(collars):
			up = stack * (i + 0.62) / (collars + 0.35)
			near = reach * (1 - 0.20 * up / stack) * 1.06
			band = lathe([(near, -0.05), (near + 0.035, -0.045), (near + 0.035, 0.045), (near, 0.05)], self.sides if self.sides == 4 else 12)
			b.put(self._stood(band.turned(z=(45 if self.sides == 4 else 0) + self.turn).moved(z=up)), hoops, **more)
		self._potted(b, ware, stack, **more)
		return self

	def _potted(self, b, ware, stack, **more):
		tall, wide = self.pot_high, self.wide * 0.40
		vessel = pot([(wide * 0.92, 0), (wide * 1.05, tall * 0.25), (wide * 0.80, tall * 0.72), (wide * 1.02, tall)], 12, 0.05, 2)
		b.put(self._stood(vessel.moved(z=stack - 0.02)), ware, **more)
		b.put(self._stood(lathe([(wide * 0.8, 0), (0, 0.03)], 10).moved(z=stack + tall * 0.66)), coals(0.7, 0.10), **more)


def mouth(b, place, wide, high, deep, blocks, stones=9, seed=0, fire=1.0, bars=0, bars_of=None, on='root', thick=0.26, bed=True):
	"""
	An opening with fire in it, standing `deep` out of a wall: `place` is the middle of its foot on the wall. Its arch of `blocks`, the lining, the
	fire behind, a bed of coals in front of that and, if asked, `bars`
	"""
	place = Matrix(place)
	arched = [block.moved(0, -deep / 2, 0).placed(place) for block in arch(wide, high, thick, deep + 0.12, stones, seed)]
	b.put(arched, blocks, on=on)
	radius = wide / 2 - 0.02
	legs = high - wide / 2
	around = [(-radius, 0), (-radius, legs * 0.5)] + [(-math.cos(a) * radius, legs + math.sin(a) * radius) for a in np.linspace(0, math.pi, 9)]
	around += [(radius, legs * 0.5), (radius, 0)]
	line = np.array(around)

	def inner(u, v):
		x = np.interp(u, np.linspace(0, 1, len(line)), line[:, 0])
		z = np.interp(u, np.linspace(0, 1, len(line)), line[:, 1])
		return np.stack([x, -deep * v, z], -1)
	back = place @ Vector((0, 0, high / 2))
	front = place @ Vector((0, -deep, high / 2))
	# (seen from within: the way its faces look is turned in)
	b.soots.append((place @ Vector((0, -deep * 0.3, high)), wide * 0.8, max(wide * 1.9, 0.9)))
	b.put(sheet(inner, len(line) - 1, 2).flipped().placed(place), lining_towards(back, front), on=on)
	b.put(cut_out(line, 0.04).moved(0, -0.03, 0).placed(place), furnace(wide, high, fire), on=on, fine=1.3)
	if bed:
		heap = boulder(wide * 0.98, deep * 1.1, min(high * 0.2, 0.34), seed, 3, 2, 0.35).roughened(0.05, 0.16, seed).moved(0, -deep * 0.42, 0)
		b.put(heap.placed(place), coals(), on=on)
	for i in range(bars):
		x = ((i + 0.5) / bars - 0.5) * wide
		tall = legs + math.sqrt(max((wide / 2) ** 2 - x * x, 0)) + 0.04
		b.put(tube([(x, -deep * 0.86, -0.02), (x, -deep * 0.86, tall)], 0.035, 6, 0).placed(place), bars_of, on=on)


@stuff
def _lining(t, back, front):
	"""The inside of a mouth: dark at its lip (`front`), glowing at its `back`"""
	fired('#4a2f2b', sooty=0.35)(t)
	way = np.asarray(back, 'f4') - np.asarray(front, 'f4')
	inward = np.clip((t.at - np.asarray(front, 'f4')) @ way / (way @ way), 0, 1)
	t.lay('#b83a08', inward ** 1.5 * 0.80)
	t.lay('#f08a1c', inward ** 4 * 0.35)
	t.shine('#c94208', inward ** 1.8 * 0.55)


def lining_towards(back, front):
	return over(_lining(back, front), 'brick', 1.7, 1.6)


# ---- masks

class Mask:
	"""
	A clay face, as their shoulders and carts wear: `place` is the middle of its brow's top edge, facing out. It is `wide` and `tall`.
	`frown`: how steeply the brows fall to the nose (less than nothing: sad). `open_`: a mouth in it, how big (0: none)
	"""
	def __init__(self, wide, tall, frown=0.5, open_=0.0, chin=0.62, sign=OXIDE):
		self.wide, self.tall, self.frown, self.open_, self.chin, self.sign = wide, tall, frown, open_, chin, sign

	def brow(self, x):
		return 0.36 - self.frown * 0.26 * np.abs(x) + 0.10 * np.abs(x) ** 3

	def shape(self, across=18, down=14, thick=0.07):
		def place(u, v):
			x = (u - 0.5) * 2
			narrow = 1 - (1 - self.chin) * ease(np.clip((v - 0.35) / 0.65, 0, 1)) - 0.10 * (1 - np.clip(v / 0.3, 0, 1)) ** 2
			size = self.wide
			stands = 0.20 * (1 - np.abs(x) ** 2.2)
			stands = stands + 0.085 * np.exp(-((v - self.brow(x)) / 0.075) ** 2) * (0.5 + 0.5 * np.abs(x)) * (np.abs(x) < 0.97)
			stands = stands - 0.075 * np.exp(-((np.abs(x) - 0.46) / 0.22) ** 2 - ((v - 0.52) / 0.10) ** 2)
			stands = stands + 0.12 * np.exp(-(x / 0.15) ** 2) * span(v, 0.30, 0.68) * span(v, 0.80, 0.72)
			stands = stands + 0.045 * np.exp(-((np.abs(x) - 0.52) / 0.2) ** 2 - ((v - 0.76) / 0.12) ** 2)
			if self.open_:
				stands = stands - 0.10 * (self.lips(x, v) < 0)
			return np.stack([x * size / 2 * narrow, -stands * size * 0.8, -v * self.tall], -1)
		return sheet(place, across, down, thick)

	def lips(self, x, v):
		"""How far from the edge of its mouth, less than nothing inside"""
		return np.hypot(x / 1.25, (v - 0.86) * self.tall / self.wide * 2) - self.open_

	def paint(self):
		@stuff
		def face(t):
			glazed(CREAM, gold=0.0, old=0.0)(t)
			left = brushed(t)
			x, v = t.x / (np.abs(t.x).max() + 1e-6), t.z / t.z.max()
			side = np.abs(x)
			brows = span(np.abs(v - self.brow(x) + 0.015), 0.062, 0.050) * span(side, 0.10, 0.14) * span(side, 0.90, 0.84)
			t.lay(self.sign, brows * left)
			t.raise_(0.02 * brows)
			t.lay(self.sign, span(np.abs(side - 0.055 - (v - 0.62) * 0.2), 0.022, 0.012) * span(v, 0.40, 0.44) * span(v, 0.74, 0.70) * left)
			t.lay(self.sign, span(side, 0.05, 0.03) * span(v, 0.10, 0.12) * span(v, 0.30, 0.26) * left)
			for i in range(3):
				stripe = np.abs(v - 0.70 - i * 0.075 + (side - 0.7) * 0.25)
				t.lay(self.sign, span(stripe, 0.020, 0.012) * span(side, 0.60, 0.64) * span(side, 0.93, 0.88) * left)
			rim = np.maximum(span(side, 0.945, 0.96), np.maximum(span(v, 0.035, 0.022), span(v, 0.965, 0.98)))
			t.lay(GOLDDARK, rim)
			t.lay(GOLD, rim * span(t.clouds(0.10, 45, 3), 0.40, 0.65))
			aged(t, CREAM, 1.0)
			seam = t.veins(0.60, 0.007, 31, octaves=2) * span(t.clouds(0.8, 32, 1), 0.46, 0.56)
			t.lay(GOLD, seam * 1.1)
			# (the breath of the door under it, up over its jaw)
			t.lay(SOOTED, span(v + (t.clouds((0.09, 0.09, 0.35), 50, 3) - 0.5) * 0.7, 0.74, 1.05) * 0.72)
			# its eyes: holes, with the fire behind them. What burns in there has blackened the lids and run up from them
			slant = 0.52 - self.frown * 0.10 * (side - 0.46) / 0.2
			eye = np.hypot((side - 0.46) / 0.25, (v - slant) / 0.085)
			t.lay(SOOTED, span(np.hypot((side - 0.47) / 0.34, (v - slant + 0.05) / 0.17) + (t.clouds(0.12, 46, 3) - 0.5) * 0.9, 1.15, 0.55) * 0.80)
			t.lay('#2a1a1c', span(eye, 1.30, 1.16))
			inside = span(eye, 0.96, 0.86)
			t.raise_(-0.05 * inside)
			lick = t.clouds((0.10 * self.wide, 1, 0.16 * self.tall), 47, 3) - 0.5
			# (low in them it is hottest; to the lids it goes to dark)
			burning(t, np.clip(0.66 + (v - slant) / 0.085 * 0.55 - eye ** 2 * 0.62 + lick * 0.9, 0, 1), inside, 0.8)
			if self.open_:
				lips = self.lips(x, v)
				t.lay(self.sign, span(lips, 0.09, 0.07) * left)
				t.lay(SOOTED, span(lips + (t.clouds(0.12, 48, 2) - 0.5) * 0.15, 0.14, 0.02) * 0.7)
				burning(t, np.clip(span(lips, 0.0, -0.32) * 0.75 + (v - 0.80) * 1.6 + lick * 0.8, 0, 1), span(lips, 0.0, -0.03), 0.8)
			t.crisp[:] = 0.9
		return over(face(shine=True), 'plaster', 1.3, 1.3)

	def put(self, b, place, on='root', fine=1.3):
		b.put(self.shape().placed(place), self.paint(), on=on, fine=fine)


def horn(path, thick, sides=8, steps=4):
	"""A horn along a line, and how long it is"""
	line = curve(path, steps)
	long = float(np.linalg.norm(np.diff(line, axis=0), axis=1).sum())
	return tube(path, [thick, thick * 0.92, thick * 0.62, 0.012], sides, steps), long


def fang(long, wide=0.09):
	"""A tooth pointing down from the origin, bent a little to the front"""
	return tube([(0, 0, 0.05), (0, -0.05 * long, -long * 0.5), (0, 0.06 * long, -long)], [wide, wide * 0.8, 0.008], 6, 2)


# ---- roofs

def slab_between(top_left, top_right, foot_left, foot_right, thick):
	"""A board with its four corners there, what tiles are laid on"""
	outer = [np.array(corner, 'f8') for corner in (top_left, top_right, foot_right, foot_left)]
	way = unit(np.cross(outer[1] - outer[0], outer[3] - outer[0]))
	inner = [corner + way * thick for corner in outer]
	faces = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
	return Shape(outer + inner, faces)


def tile(wide=0.34, long=0.44, thick=0.05, seed=0):
	"""A curved tile, hanging from the origin down, its hump to the front; its foot turns in, and is a little uneven"""
	uneven = np.random.RandomState(seed + 80).uniform(-0.05, 0.05)

	def place(u, v):
		x = (u - 0.5) * 2
		down = np.minimum(v * 2, 1)
		return np.stack([x * wide / 2 * (1 + 0.1 * down), -0.075 * (1 - x * x) - 0.05 * down + thick * (v > 0.75), -down * long * (1 + uneven * x)], -1)
	return sheet(place, 4, 2, crease=45)


def tiled(b, corners, stuffs, size=0.30, long=0.34, seed=0, on='root', missing=0.0):
	"""
	A slope laid with tiles, row over row: `corners` its top left, top right, foot left and foot right, seen from outside. `stuffs`: (a stuff, its
	share of the tiles), the odd ones among them are mendings
	"""
	random = np.random.RandomState(seed + 90)
	top_left, top_right, foot_left, foot_right = (np.array(corner, 'f8') for corner in corners)
	down = (foot_left + foot_right) / 2 - (top_left + top_right) / 2
	rows = max(1, round(np.linalg.norm(down) / long))
	down_way = unit(down)
	across = unit((top_right - top_left) if np.linalg.norm(top_right - top_left) > 0.05 else (foot_right - foot_left))
	outward = unit(np.cross(across, -down_way))
	kinds = [[] for _ in stuffs]
	shares = np.cumsum([share for _, share in stuffs])
	for row in range(rows):
		left = top_left + (foot_left - top_left) * row / rows
		right = top_right + (foot_right - top_right) * row / rows
		end_left = top_left + (foot_left - top_left) * (row + 1) / rows
		end_right = top_right + (foot_right - top_right) * (row + 1) / rows
		left, right = (left + end_left) / 2 - down / rows / 2, (right + end_right) / 2 - down / rows / 2
		wide = np.linalg.norm(right - left)
		many = max(1, round(wide / size))
		for i in range(many):
			if random.rand() < missing:
				continue
			middle = left + (right - left) * (i + 0.5) / many - outward * random.uniform(0, 0.02)
			turned = np.array((across, np.cross(-down_way, across), -down_way)).T
			spread = wide / many / size
			frame = Matrix([[*turned[k], middle[k]] for k in range(3)] + [[0, 0, 0, 1]])
			pick = int(np.searchsorted(shares, random.rand() * shares[-1]))
			kinds[pick].append(frame @ at(z=random.uniform(-3, 3), y=random.uniform(-4, 4), x=random.uniform(-4, 1), size=(spread, 1, 1)))
	tall = np.linalg.norm(down) / rows * 1.28
	for (made_of, _), places in zip(stuffs, kinds):
		if places:
			b.many([tile(size * 1.08, tall, seed=s + seed) for s in range(min(3, len(places)))], made_of, places, on=on)


# ---- ware, and what stands about

def jar(kind=0, size=1.0):
	"""One of their vessels: a storage jar, a bottle, a bowl, a lidded pot"""
	profiles = [
		[(0.13, 0), (0.24, 0.18), (0.25, 0.34), (0.13, 0.50), (0.12, 0.54), (0.17, 0.60)],
		[(0.12, 0), (0.19, 0.12), (0.17, 0.26), (0.06, 0.40), (0.05, 0.54), (0.09, 0.60)],
		[(0.10, 0), (0.12, 0.05), (0.24, 0.16), (0.29, 0.28)],
		[(0.14, 0), (0.22, 0.12), (0.22, 0.26), (0.16, 0.34), (0.19, 0.38)],
	]
	return pot(profiles[kind], 8, 0.03, 0 if kind == 2 else 1).scaled(size)


def shard(wide, tall, round_by=0.6, seed=0, thick=0.09, across=6, down=5):
	"""A piece of a great broken pot, standing on its unbroken side: curved, its top edge jagged. Its foot at the origin, its outside to the front"""
	random = np.random.RandomState(seed + 100)
	heights = random.uniform(0.62, 1.0, across + 1)
	heights[random.randint(1, across)] = 1.0
	heights[0] *= 0.7
	heights[-1] *= 0.7

	def place(u, v):
		angle = (u - 0.5) * round_by * 2
		radius = wide / (2 * math.sin(round_by))
		edge = np.interp(u, np.linspace(0, 1, across + 1), heights)
		up = (1 - v) * edge
		swell = 1 + 0.10 * np.sin(up * math.pi * 0.8)
		return np.stack([np.sin(angle) * radius * swell, radius * math.cos(round_by * 0.5) - np.cos(angle) * radius * swell, up * tall], -1)
	return sheet(place, across, down, thick, crease=40)


def bricks_piled(rows=3, long=3, seed=0):
	"""A stack of new brick, waiting"""
	random = np.random.RandomState(seed + 110)
	pile = []
	for row in range(rows):
		for i in range(long - (row == rows - 1)):
			for j in range(2):
				form = box(0.30, 0.17, 0.12, 0.012)
				pile.append(form.turned(z=random.uniform(-8, 8)).moved(i * 0.32 - long * 0.16 + 0.16, j * 0.19 - 0.095, row * 0.125))
	return pile


def ladder(foot, top, wide=0.42, rungs=7):
	"""Two poles and rungs, from a foot to a top"""
	foot, top = np.array(foot, 'f8'), np.array(top, 'f8')
	side = unit(np.cross(top - foot, UP)) * wide / 2
	parts = [tube([foot - side, top - side], 0.045, 6, 0), tube([foot + side, top + side], 0.045, 6, 0)]
	for i in range(rungs):
		middle = foot + (top - foot) * (i + 0.6) / rungs
		parts.append(tube([middle - side * 1.12, middle + side * 1.12], 0.032, 5, 0))
	return parts


def draped(path, wide, across=10, down=12, folds=4, deep=0.05, thick=0.03, flare=0.0, tail=0.0, bow=0.0, seed=0):
	"""
	Cloth laid over something: `path` its middle line, (y, z) from its top down. It is `wide`, wider by `flare` at its foot; `tail`: its two ends hang
	that much lower than its middle, `bow`: and that much further back, for what is round under it
	"""
	line = curve(np.array(path, 'f8'), 6)
	step = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
	share = step / step[-1]
	way = np.gradient(line, axis=0)
	way = way / np.linalg.norm(way, axis=1, keepdims=True)
	phase = np.random.RandomState(seed).rand() * 6

	def place(u, v):
		side = (u - 0.5) * 2
		y, z = np.interp(v, share, line[:, 0]), np.interp(v, share, line[:, 1])
		dy, dz = np.interp(v, share, way[:, 0]), np.interp(v, share, way[:, 1])
		fold = (np.sin(side * folds * math.pi / 2 + phase) * 0.7 + np.sin(side * folds * 1.7 + v * 3 + phase) * 0.3) * deep * (0.3 + 0.7 * v)
		lower = tail * np.abs(side) ** 1.5 * span(v, 0.5, 1.0)
		return np.stack([side * wide / 2 * (1 + flare * v), y + dz * fold + bow * side ** 2 * v, z - dy * fold - lower], -1)
	return sheet(place, across, down, thick, 75)


@stuff
def molten(t, skin=0.35, reach=None):
	"""Metal gone to water: gold where it is deep, a red skin where it cools (`reach`: the radius of a round pool, cooled at its rim)"""
	swirl_ = t.clouds((0.22, 0.22, 0.22), 1, 3)
	t.lay(FLAME)
	t.lay(HOT, span(swirl_, 0.38, 0.55))
	t.lay(WHITE_HOT, span(swirl_, 0.56, 0.70))
	t.lay('#c2300e', span(1 - swirl_ + t.hollow * 0.5, 0.62, 0.78))
	t.lay('#5e1c12', span(t.hollow + (t.clouds(0.08, 2, 2) - 0.5) * 0.5, 0.75 - skin, 1.0) * 0.8)
	if reach:
		out = np.hypot(t.x, t.z) / reach + (t.clouds(0.10, 5, 3) - 0.5) * 0.5
		t.lay('#c2300e', span(out, 0.62, 0.78))
		t.lay('#5e1c12', span(out, 0.82, 0.98) * 0.85)
	t.glow = t.colour.copy()
	t.crisp[:] = 0.8


def disc(radius, sides=12, thick=0.04):
	"""A round plate that faces the front, its picture laid flat on it (a lathe's runs together in its middle)"""
	return cut_out([(math.cos(a) * radius, math.sin(a) * radius) for a in np.linspace(0, 2 * math.pi, sides, endpoint=False)], thick)


def pool(radius, sides=12):
	"""The same lying on its back, its top at the origin"""
	return disc(radius, sides).turned(x=-90).moved(z=-0.02)


def port(b, place, wide, made_of, on='root', sides=10):
	"""A round hole in a wall with an iron rim, the fire behind it"""
	b.soots.append((Matrix(place) @ Vector((0, 0, wide)), wide * 1.5, wide * 4.5))
	rim = lathe([(wide * 1.0, -0.10), (wide * 1.0, 0.06), (wide * 1.12, 0.13), (wide * 1.36, 0.11), (wide * 1.42, -0.06)], sides)
	b.put(rim.turned(x=90).moved(0, -0.08, 0).placed(place), made_of, on=on)
	b.put(disc(wide * 1.02, sides).moved(0, -0.08, 0).placed(place), furnace(wide * 1.8, wide * 1.7, 0.8, foot=-wide), on=on, fine=1.3)
	for x in (-0.36, 0.36):
		tall = wide * math.sqrt(1 - x * x) * 2.1
		b.put(box(wide * 0.17, 0.05, tall, 0).moved(x * wide, -0.15, -tall / 2).placed(place), made_of, on=on)


def beehive(b, middle, wide, high, way, made_of, hoops, ware, seed=0):
	"""A small round kiln, `wide` its reach, its port looking `way` (degrees from the front, to the right)"""
	body = lathe([(wide * 0.86, -0.25), (wide, 0.10), (wide * 0.96, high * 0.36), (wide * 0.66, high * 0.74), (wide * 0.34, high * 0.92)], 11)
	b.put(body.roughened(0.03, 0.3, seed).to(middle), made_of)
	band = lathe([(wide * 0.98, 0), (wide * 1.05, 0.01), (wide * 1.04, 0.09), (wide * 0.96, 0.10)], 11)
	b.put(band.moved(z=high * 0.30).to(middle), hoops)
	b.put(pot([(wide * 0.36, 0), (wide * 0.40, high * 0.08), (wide * 0.30, high * 0.22), (wide * 0.40, high * 0.30)], 9, 0.04, 0).moved(z=high * 0.90).to(middle), ware)
	port(b, at(middle, z=way) @ at((0, -wide * 0.93, high * 0.52), x=-24), wide * 0.36, hoops, sides=9)


def brazier(b, middle, wide, made_of, on='root'):
	"""An iron bowl of coals on its foot"""
	bowl = pot([(wide * 0.45, 0), (wide * 0.35, 0.08), (wide * 0.80, 0.20), (wide * 1.0, 0.36), (wide * 1.08, 0.40)], 12, 0.05, 1)
	b.put(bowl.to(middle), made_of, on=on)
	b.put(boulder(wide * 1.8, wide * 1.8, 0.34, 4, 2, 1, 0.4).roughened(0.05, 0.14).moved(z=0.24).to(middle), coals(0.5), on=on)


def crucible(b, middle, wide, made_of, on='root'):
	"""A pouring pot of thick iron, `wide` across, its lip drawn out to the front, full: the foot of it is at `middle`"""
	reach = wide / 2
	line = [(reach * 0.55, 0), (reach * 0.92, 0.12), (reach * 1.0, wide * 0.55), (reach * 0.94, wide * 0.80), (reach * 1.10, wide * 0.92)]

	def lipped(angle, share):
		return 1 + 0.28 * np.exp(-((((angle + math.pi / 2 + math.pi) % (2 * math.pi)) - math.pi) / 0.35) ** 2) * span(share, 0.42, 0.56) * span(share, 0.72, 0.60)
	outside = curve(np.array(line, 'f8'), 2)
	inside = [(reach * 0.96, wide * 0.92), (reach * 0.80, wide * 0.74)]
	b.put(lathe(np.concatenate([outside, inside]), 14, lipped).to(middle), made_of, on=on)
	b.put(pool(reach * 0.94, 14).moved(z=wide * 0.79).to(middle), molten(reach=reach * 0.94), on=on, fine=1.3)
	band = lathe([(reach * 0.98, 0), (reach * 1.08, 0.01), (reach * 1.08, 0.10), (reach * 0.98, 0.11)], 14)
	b.put(band.moved(z=wide * 0.42).to(middle), made_of, on=on)
	bail = [(-reach * 1.08, 0, wide * 0.48), (-reach * 1.05, 0, wide * 0.95), (0, 0, wide * 1.32), (reach * 1.05, 0, wide * 0.95), (reach * 1.08, 0, wide * 0.48)]
	b.put(tube(bail, 0.045, 6, 4).to(middle), made_of, on=on)


def maw(b, place, radius, deep, blocks, inner, bars, seed=0):
	"""A round furnace mouth that stands out of a wall: `place` is its middle on the wall, looking out"""
	place = Matrix(place)
	ring_of = [block.moved(0, -deep / 2, -radius) for block in arch(radius * 2, radius * 2, 0.36, deep, 9, seed, 0.05)]
	b.put([block.placed(place) for block in ring_of], blocks)
	lower = [block.moved(0, -deep / 2, -radius) for block in arch(radius * 2, radius * 2, 0.36, deep, 9, seed + 1, 0.05)]
	b.put([block.turned(y=180).placed(place) for block in lower if block.low[2] > -0.45], blocks)
	b.soots.append((place @ Vector((0, 0, radius)), radius * 1.5, radius * 2.0))
	throat = lathe([(radius * 0.72, 0.0), (radius * 0.98, deep * 0.55), (radius * 0.98, deep * 0.98)], 20).flipped().turned(x=90)
	b.put(throat.placed(place), lining_towards(place.translation, place @ Vector((0, -deep, 0))))
	b.put(disc(radius, 20).moved(0, -0.05, 0).placed(place), furnace(radius * 1.6, radius * 1.4, foot=-radius), fine=1.4)
	bed = boulder(radius * 1.5, deep * 0.9, radius * 0.5, seed, 3, 2, 0.35).roughened(0.05, 0.16, seed)
	b.put(bed.moved(0, -deep * 0.48, -radius * 0.98).placed(place), coals())
	b.put(ring(radius * 1.03, 0.055, 24, 6).moved(0, -deep - 0.03, 0).placed(place), bars)


def strap(b, storey, side, up, made_of, high=0.11, rivets=3, on='root'):
	"""An iron band across a wall, riveted"""
	wide = storey.across(side, up) + 0.10
	b.put(box(wide, 0.07, high, 0.012).placed(storey.spot(side, 0, up, 0.05)), made_of, on=on)
	places = [storey.spot(side, (i + 0.5) / rivets * wide - wide / 2, up + high / 2, 0.09) for i in range(rivets)]
	b.many([ball(0.05, 6, 4)], made_of, places, on=on)


def ridge(b, start, end, made_of, wide=0.17, every=0.30, seed=0):
	"""Round tiles along the edge where two slopes meet"""
	start, end = np.array(start, 'f8'), np.array(end, 'f8')
	random = np.random.RandomState(seed + 120)
	way = end - start
	many = max(2, round(np.linalg.norm(way) / every))
	across = unit(np.cross(way, UP))
	out = np.cross(across, unit(way))
	frame = np.array((across, -out, -unit(way))).T
	piece = lathe([(wide * 0.80, 0.0), (wide, -0.02), (wide, 0.05), (wide * 0.78, every * 1.12)], 8)
	places = []
	for i in range(many):
		spot = start + way * (i + 1) / many + out * 0.01
		places.append(Matrix([[*frame[k], spot[k]] for k in range(3)] + [[0, 0, 0, 1]]) @ at(x=random.uniform(-4, 4), y=random.uniform(-4, 4)))
	b.many([piece], made_of, places)


def hung(b, name, place, wide, long, made_of, many=4, on='root', **more):
	"""A banner that waves: `place` is the middle of its rod, facing out"""
	place = Matrix(place)
	flag = b.hanging(name, place.translation, place @ Vector((0, 0, -long)), many, on=on)
	b.put(cloth(wide, long, 7, 9, 3, 0.07, 'swallow', 0.03).placed(place), made_of, on=flag, team=True, **more)


# ---------------------------------------------------------------- the hall, in its three tiers

class Works:
	"""What a building of theirs is made of: its stuffs, each made once. `heats`: the fires that light its brick (`warmed`)"""
	def __init__(self, b, heats=()):
		self.b = b
		# (every fire that is put into the building says here where its smoke goes up: `mouth`, `port`, `Chimney`)
		b.soots = soots = []
		self.brick = kilned(heats=heats, soots=soots)
		self.pale = kilned(PALE, small=True, heats=heats, soots=soots, sooty=0.1)
		# (one block of it, a stone of an arch)
		self.lump = over(fired(PALE, heats=heats, soots=soots, sooty=0.15), 'stone', 1.2, 1.2)
		self.block = hewn()
		self.iron, self.gilt, self.rope = iron(), gilt(), rope_paint('#a3916f')
		self.ware = glazed(teeth=((0.10, 0.22, 0.14),), lines=((0.08, 0.02), (0.25, 0.02)), soot_from=0.42)
		self.plain = glazed(gold=0.8, bare=0.10)
		self.sea = glazed(SEA, gold=0.0, bare=0.05, shine=True)
		self.cobalt = glazed(COBALT, gold=0.0, bare=0.05, shine=True)
		self.raw = glazed(CLAY, gold=0.0, sign=UMBER, lines=((0.2, 0.02),))
		self.shards = glazed(teeth=((0.10, 0.24, 0.16),), lines=((0.07, 0.025), (0.27, 0.025)), gold=0.8, shine=True)
		self.roof = glazed('#454052', gold=0.0, old=0.6, bare_of='#594648')
		self.timber, self.pole = timber(), timber('#66503f', along='z')

	def footing(self, half, high=0.30, seed=4, open_front=0.0, deep_half=None):
		"""The rough slab it stands on and the stones round that, none before the door (`open_front`: how wide that is to either side)"""
		b = self.b
		deep_half = deep_half or half
		b.put(stone(half * 1.94, deep_half * 1.92, high + 0.12, seed, 0.08, 0.10).moved(z=-0.12), self.block, fine=0.7)
		random = np.random.RandomState(seed)
		many = round(half * 13)
		size = 0.55 + half * 0.23
		places = []
		for i in range(many):
			angle = i / many * 2 * math.pi
			x, y = math.cos(angle), math.sin(angle)
			reach = 1 / max(abs(x), abs(y))
			if y < -0.6 and abs(x * reach * half) < open_front:
				continue
			spot = (x * reach * (half - 0.07), y * reach * (deep_half - 0.07), -0.12)
			places.append(at(spot, z=math.degrees(angle) + random.uniform(-20, 20), size=random.uniform(0.75, 1.15) * size))
		b.many([stone(0.62, 0.44, (high + 0.14) / size, s, 0.07, 0.14) for s in range(4)], self.block, places, fine=0.8)

	def ware_on(self, spots, seed=0, size=0.8):
		"""Vessels at these places, each another kind and glaze"""
		random = np.random.RandomState(seed)
		glazes = (self.ware, self.sea, self.cobalt, self.raw)
		places = [[], [], [], []]
		for i, spot in enumerate(spots):
			places[(i * 7 + seed) % 4].append(at(spot, z=random.uniform(0, 360), size=size * random.uniform(0.8, 1.15)))
		for kind, (ware, standing) in enumerate(zip(glazes, places)):
			if standing:
				self.b.many([jar((kind + seed) % 4)], ware, standing)


class Hall(Works):
	"""
	The hall as it grows: `ashhall` is the first kiln with its masked door; `ironhearth` sets a second on it and one at either side of the door; the
	`blackfurnace` is a mountain of them round one great mouth. What an earlier tier has, a later one keeps
	"""
	def __init__(self, b, tier):
		self.first = Storey((0, 0.32, 0.28), (3.05, 2.70, 2.25), 0.87)
		door = self.first.spot('front', 0, 0.9, 0.8).translation
		super().__init__(b, [(door, 1.1, 0.9)])
		self.tier = tier

	def made(self):
		self._stood_on()
		self._first_kiln()
		self._door()
		self._roofed()
		if self.tier > 1:
			self._third_kiln()
			self._piers()
			self._crane()
		if self.tier > 2:
			self._mountain()
			self._great_mouth()
		self._lidded(self.highest)
		self._chimneys()
		self._scarf()
		self._drying_rack()
		self._nursery()
		self._stokehole()
		self._moves()

	def _stood_on(self):
		b = self.b
		self.footing(2.0, 0.28, 4, 0.75)
		for i, (wide, deep, high) in enumerate(((1.9, 0.50, 0.14), (1.6, 0.40, 0.30))):
			b.put(stone(wide, deep, high + 0.1, 7 + i, 0.04, 0.08).finer().moved(0, -2.02 + i * 0.22, -0.1), self.block)

	def _first_kiln(self):
		b, first = self.b, self.first
		first.built(b, self.brick, 1)
		first.quoined(b, self.block, seed=2)
		ends = [stone(0.24, 0.26, 0.17, s, 0.025, 0.08) for s in range(3)]
		first.coursed(b, ends, self.lump, first.high - 0.20, 0.36, 0.04, seed=3)
		rim = [stone(0.52, 0.30, 0.16, s, 0.03, 0.08) for s in range(3)]
		first.coursed(b, rim, self.block, first.high - 0.03, 0.52, 0.06, seed=4)
		for side in ('left', 'right', 'back'):
			strap(b, first, side, 1.42, self.iron, rivets=4)
		# (pieces of a great pot, set in where the wall gave)
		mended = [('left', 0.62, 1.52, 24), ('right', -0.35, 1.55, -30), ('right', 0.75, 0.75, 65), ('back', -0.75, 1.55, 150)]
		for i, (side, along, up, turn) in enumerate(mended):
			piece = shard(0.70, 0.62, 0.35, i + 2, 0.08).moved(0, 0, -0.25).turned(y=turn)
			b.put(piece.placed(first.spot(side, along, up, 0.0)), self.shards)

	def _door(self):
		b, first = self.b, self.first
		mouth(b, first.spot('front', 0, -0.02), 1.42, 2.02, 0.62, self.lump, 11, 5, 0.9)
		b.point('light1', first.spot('front', 0, 1.0, 1.1).translation)
		# the beams the face hangs on, and the wall over the arch behind it
		b.put(box(2.05, 0.60, 0.95, 0.03).placed(first.spot('front', 0, 1.98, 0.28)), self.brick, fine=0.7)
		for i, (up, wide) in enumerate(((1.80, 3.15), (2.52, 2.75))):
			beam = box(wide, 0.24, 0.26, 0.04).roughened(0.015, 0.3, i)
			b.put(beam.placed(first.spot('front', 0.05 - i * 0.1, up, 0.40) @ at(y=1.5 - i * 3)), self.timber)
		brow = first.spot('front', 0, 2.86, 0.66) @ at(x=-8)
		self.brow = brow
		mask = Mask(2.75, 1.42, 0.62)
		mask.put(b, brow)
		for side in (-1, 1):
			form, long = horn([(0, 0, 0), (0.42, -0.10, 0.12), (0.74, -0.22, 0.55), (0.72, -0.34, 1.05)], 0.19)
			b.put(form.scaled(side, 1, 1).placed(brow @ at((side * 1.16, 0.0, -0.34))), horned(long))
		places = []
		for x, size in ((-0.80, 0.8), (-0.55, 1.35), (-0.22, 0.8), (0.22, 0.8), (0.55, 1.35), (0.80, 0.8)):
			places.append(brow @ at((x, -0.16 + abs(x) * 0.12, -1.36 + abs(x) * 0.10), size=size))
		b.many([fang(0.34)], tooth(), places)
		b.point('door', (0, -1.9, 0.2))

	def _roofed(self):
		b, first = self.b, self.first
		foot = first.middle[2] + first.high
		high = 0.85
		second = Storey((0.0, 0.52, foot), (1.75, 1.55, 1.30), 0.90, 5)
		self.second = second
		second.built(b, self.brick, 6, 0.07)
		second.quoined(b, self.block, seed=5, size=0.36)
		wide, deep = first.across('front', first.high) / 2 + 0.16, first.across('right', first.high) / 2 + 0.16
		x, y = first.middle[:2]
		low = [(x - wide, y - deep, foot + 0.02), (x + wide, y - deep, foot + 0.02), (x + wide, y + deep, foot + 0.02), (x - wide, y + deep, foot + 0.02)]
		x, y = second.middle[:2]
		top = [(x - 0.80, y - 0.72, foot + high), (x + 0.80, y - 0.72, foot + high), (x + 0.80, y + 0.72, foot + high), (x - 0.80, y + 0.72, foot + high)]
		tiles = [(self.roof, 0.90), (self.raw, 0.10)]
		for i in range(4):
			j = (i + 1) % 4
			corners = (top[i], top[j], low[i], low[j])
			b.put(slab_between(*corners, 0.10), self.timber, fine=0.5)
			tiled(b, corners, tiles, 0.31, 0.33, i)
			ridge(b, top[i], low[i], self.plain, seed=i)
		self.highest = second

	def _lidded(self, storey):
		"""What closes the highest kiln: a glazed lid on a glowing hole, which its breath lifts"""
		b = self.b
		cap = storey.spot('front', 0, storey.high, -storey.deep * storey.top / 2)
		self.lid = b.joint('lid', cap.translation)
		b.put(lathe([(0.66, 0.0), (0.72, 0.03), (0.72, 0.13), (0.62, 0.16)], 14).placed(cap), self.iron)
		b.put(lathe([(0.60, 0), (0, 0.06)], 14).moved(z=0.14).placed(cap), coals(0.8))
		dome = [(0.55, 0.0), (0.74, 0.0), (0.76, 0.07), (0.64, 0.30), (0.36, 0.50), (0.12, 0.56), (0.10, 0.62), (0.17, 0.70), (0.12, 0.80), (0, 0.82)]
		ware = glazed(teeth=((0.34, 0.50, 0.30),), lines=((0.30, 0.03), (0.54, 0.03)), shine=True)
		b.put(lathe(dome, 16, smooth=2).moved(z=0.24).placed(cap), ware, on=self.lid)
		b.point('smoke1', cap @ Vector((0.4, 0, 0.3)))
		b.point('fire1', cap @ Vector((0, -0.4, 0.3)))

	def _chimneys(self):
		b = self.b
		high = (2.85, 4.80, 6.40)[self.tier - 1]
		great = Chimney((-1.02, 1.05, 2.2), high, 0.66 + self.tier * 0.04, (-0.12 * self.tier, 0.10), 4).built(b, self.brick, self.iron, self.ware, 1, 1 + self.tier)
		b.point('smoke2', great.tip)
		small = Chimney((1.12, 1.15, 2.2), 1.75 + (self.tier > 1) * 1.1, 0.46, (0.12, 0.05), 8).built(b, self.pale, self.iron, self.ware, 2, 1)
		b.point('smoke3', small.tip)
		if self.tier > 2:
			for i, (x, y, z, tall, wide, way) in enumerate(((0.78, 0.98, 5.0, 4.0, 0.56, 0.20), (0.30, 1.25, 5.2, 4.3, 0.48, 0.02), (1.30, 0.50, 3.6, 3.2, 0.40, 0.24))):
				one = Chimney((x, y, z), tall, wide, (way, 0.08), (4, 8, 8)[i]).built(b, (self.brick, self.pale, self.pale)[i], self.iron, (self.sea, self.ware, self.ware)[i], 5 + i, 2)
				b.point('smoke%d' % (5 + i), one.tip)

	def _third_kiln(self):
		"""Tier 2: a wider kiln carried out over the second on blocks, its fire seen through three holes"""
		b, second = self.b, self.second
		foot = second.middle[2] + second.high - 0.10
		third = Storey((0.04, 0.50, foot), (2.15, 1.90, 1.40), 0.84, -6)
		self.third = self.highest = third
		third.built(b, self.brick, 9, 0.08)
		third.quoined(b, self.block, seed=8, size=0.38)
		third.coursed(b, [stone(0.26, 0.30, 0.24, s, 0.03, 0.08) for s in range(3)], self.block, -0.14, 0.40, -0.02, seed=6)
		third.coursed(b, [stone(0.44, 0.24, 0.15, s, 0.03, 0.08) for s in range(3)], self.lump, third.high - 0.12, 0.44, 0.04, seed=7)
		for i, along in enumerate((-0.58, 0.0, 0.58)):
			if self.tier == 2:
				port(b, third.spot('front', along, 0.62 + (i % 2) * 0.12, 0.0), 0.19 + (i % 2) * 0.04, self.iron)
		for i, side in enumerate(('left', 'right')):
			port(b, third.spot(side, -0.3 + i * 0.6, 0.70), 0.20, self.iron)
			strap(b, third, side, 0.22, self.iron)
		cover = third.across('front', third.high)
		for side in ('front', 'left', 'right') if self.tier == 2 else ('left', 'right'):
			flap = draped([(0.42, 0.10), (0.05, 0.08), (-0.14, -0.04), (-0.13, -0.42)], cover * 0.62, 8, 9, 3, 0.05, 0.035, 0.05, 0.16)
			b.put(flap.placed(third.spot(side, 0, third.high)), owners([(0, 0.62, 0.36)], 0.12, 0.96), team=True)

	def _piers(self):
		"""Tier 2: a pier at either side of the steps, a bowl of fire on each"""
		b = self.b
		for i, x in enumerate((-1.62, 1.62)):
			pier = Storey((x, -1.58, 0.0), (0.62, 0.62, 1.55), 0.80, 6 - i * 13)
			pier.built(b, self.brick, 12 + i, 0.03)
			pier.coursed(b, [stone(0.30, 0.16, 0.24, s, 0.03, 0.1) for s in range(3)], self.block, 0.0, 0.30, 0.03, seed=i)
			pier.coursed(b, [stone(0.30, 0.16, 0.15, s, 0.03, 0.1) for s in range(3)], self.block, 1.44, 0.28, 0.03, seed=i + 3)
			brazier(b, (x, -1.58, 1.56), 0.36, self.iron)
			b.point('ember%d' % (i + 1), (x, -1.58, 1.95))

	def _crane(self):
		"""Tier 2: an arm out of the third kiln, the crucible that hangs from it turning"""
		b = self.b
		foot = np.array((0.95, 0.10, 4.55))
		end = np.array((2.12, -0.72, 4.98))
		b.put(tube([foot, end], [0.11, 0.085], 7, 0), self.pole)
		b.put(tube([foot + (0.05, -0.05, -0.55), foot + (end - foot) * 0.62], [0.08, 0.07], 6, 0), self.pole)
		hook = end - (end - foot) * 0.10 - (0, 0, 0.10)
		self.crucible = b.joint('crucible', hook)
		b.put(chain([hook, hook - (0, 0, 0.62)], 0.17, 0.028, sides=4), self.iron, on=self.crucible)
		crucible(b, hook - (0, 0, 1.28), 0.62, self.iron, self.crucible)
		b.point('ember3', hook - (0, 0, 0.75), on=self.crucible)

	def _mountain(self):
		"""Tier 3: kilns on kilns, one for every family that came"""
		b, third = self.b, self.third
		foot = third.middle[2] + third.high - 0.05
		fourth = Storey((-0.06, 0.62, foot), (1.62, 1.50, 1.45), 0.84, 9)
		self.highest = fourth
		fourth.built(b, self.brick, 15, 0.08)
		fourth.quoined(b, self.block, 0.46, seed=11, size=0.36)
		fourth.coursed(b, [stone(0.40, 0.22, 0.15, s, 0.03, 0.08) for s in range(3)], self.lump, fourth.high - 0.12, 0.52, 0.04, seed=9)
		for side, along in (('front', 0.30), ('left', 0.0), ('right', -0.1)):
			port(b, fourth.spot(side, along, 0.62), 0.19, self.iron)
		flap = draped([(0.42, 0.10), (0.05, 0.08), (-0.14, -0.04), (-0.13, -0.42)], 0.9, 8, 9, 3, 0.05, 0.035, 0.05, 0.16)
		b.put(flap.placed(fourth.spot('front', 0, fourth.high)), owners([(0, 0.62, 0.36)], 0.12, 0.96), team=True)
		# its shoulders, built out over the roof and the racks
		shoulders = [Storey((-1.34, 0.45, 2.35), (1.40, 1.95, 2.10), 0.78, 5), Storey((1.38, 0.62, 2.35), (1.28, 1.75, 1.70), 0.80, -6)]
		for i, shoulder in enumerate(shoulders):
			shoulder.built(b, self.pale if i else self.brick, 17 + i, 0.10)
			shoulder.quoined(b, self.block, 0.44, seed=13 + i, size=0.40, corners=((-1, -1), (1, -1), (1 if i else -1, 1)))
			shoulder.coursed(b, [stone(0.32, 0.34, 0.26, s, 0.03, 0.08) for s in range(3)], self.block, -0.12, 0.56, -0.04, seed=11 + i)
			port(b, shoulder.spot('front', -0.12 + i * 0.24, 1.0 - i * 0.2), 0.24, self.iron)
			port(b, shoulder.spot('right' if i else 'left', 0.2, 0.9), 0.24, self.iron)
			strap(b, shoulder, 'right' if i else 'left', 1.35 - i * 0.2, self.iron)
		# (where, how wide, how high, which way it looks)
		hives = [
			((-1.42, 0.02, 4.42), 0.52, 1.05, -28), ((-1.30, 0.92, 4.42), 0.42, 1.15, -80), ((1.42, 0.28, 4.02), 0.48, 1.0, 30),
			((1.36, 1.05, 4.02), 0.44, 1.2, 85), ((-0.98, 0.40, 5.15), 0.36, 0.85, -40), ((1.00, 0.45, 5.05), 0.38, 0.85, 42)
		]
		for i, (middle, wide, high, way) in enumerate(hives):
			beehive(b, middle, wide, high, way, self.pale if i % 3 else self.brick, self.iron, (self.sea, self.ware, self.cobalt)[i % 3], i)

	def _great_mouth(self):
		"""Tier 3: the mouth the stolen heart burns in, wide open over the door and looking down on whoever comes"""
		b = self.b
		place = at((0, -0.60, 4.74), x=-14)
		maw(b, place, 0.86, 0.95, self.block, self.pale, self.iron, 21)
		for i in range(9):
			angle = math.radians(-18 + i * 216 / 8)
			long = 0.95 + 0.30 * (i % 2 == 0)
			form, length = horn([(0, 0, 0), (0, -0.16, long * 0.42), (0, -0.14, long * 0.75), (0, 0.04, long)], 0.13, 7, 3)
			b.put(form.placed(place @ at((0, -0.60, 0)) @ at(y=90 - math.degrees(angle)) @ at((0, 0, 1.06))), horned(length))
		b.point('heart', place @ Vector((0, -0.50, 0.0)))
		b.point('light2', place @ Vector((0, -1.5, 0.0)))

	def _scarf(self):
		"""The owner's cloth tied over the face's brow, and a banner from either end of its beam"""
		b, first = self.b, self.first
		top = self.brow.translation
		path = [(-0.28, 3.66), (-0.70, 3.56), (-1.15, 3.44), (top.y - 0.12, top.z + 0.18), (top.y - 0.50, top.z + 0.12), (top.y - 0.60, top.z - 0.20)]
		b.put(draped(path, 1.46, 12, 14, 5, 0.06, 0.04, 0.10, 0.10, 0.14), owners([(0, 0.62, 0.66)], 0.17, 1.80), team=True)
		for i, side in enumerate((-1, 1)):
			place = first.spot('front', side * 1.42, 1.98, 0.62)
			hung(b, 'banner%d' % i, place, 0.46, 1.35, owners([(0, 0.42, 0.34)], 0.12, 1.0))
			b.put(tube([(-0.32, 0, 0.02), (0.32, 0, 0.02)], 0.045, 6, 0).placed(place), self.gilt)

	def _drying_rack(self):
		"""On the left: shelves of ware, dried by the kiln's own wall, the owner's awning over them"""
		b = self.b
		for y in (-0.62, 0.35, 1.30):
			b.put(tube([(-2.02, y, -0.05), (-1.98, y, 1.75)], 0.065, 7, 0), self.pole)
		for i, up in enumerate((0.52, 1.10)):
			for j in range(2):
				board = plank(2.25, 0.26, 0.06, i * 2 + j, 0.04).turned(z=90).moved(-1.90 + j * 0.27, 0.34, up)
				b.put(board, self.timber)
		random = np.random.RandomState(8)
		self.ware_on([(-1.80 + random.uniform(-0.10, 0.10), -0.60 + 1.9 * i / 12, 0.55 if i % 2 else 1.13) for i in range(13)], 0, 0.78)

		def hanging(u, v):
			x = -1.36 - 0.92 * v
			z = 2.22 - 0.50 * v - 0.14 * np.sin(v * math.pi) - 0.16 * np.abs(np.sin(u * math.pi * 2)) * v
			return np.stack([x, 1.52 - 2.36 * u, z], -1)
		b.put(sheet(hanging, 16, 6, 0.04), owners([(0, 0.52, 0.52)]), team=True)

	def _nursery(self):
		"""On the right: the small kiln the children sleep against. Low, round, always warm; their things lie about it"""
		b = self.b
		middle = (1.62, -0.35, 0.18)
		body = lathe([(0.60, 0), (0.62, 0.35), (0.50, 0.85), (0.26, 1.16), (0.20, 1.22)], 14, smooth=2)
		b.put(body.roughened(0.03, 0.3, 5).to(middle), self.pale)
		b.many([box(0.30, 0.10, 0.10, 0.02)], self.iron, round_(12, 0.585, 0.18 + 0.52))
		mouth(b, at(middle) @ at(z=-14) @ at((0, -0.50, 0)), 0.50, 0.62, 0.22, self.lump, 7, 9, 1.0, thick=0.14)
		stack = tube([(1.62, -0.35, 1.25), (1.66, -0.33, 1.62), (1.84, -0.20, 1.84), (1.86, -0.18, 2.25)], [0.17, 0.15, 0.14, 0.17], 10, 5)
		b.put(stack, self.iron)
		b.put(lathe([(0.10, 0), (0.24, 0.02), (0.08, 0.16), (0, 0.18)], 10).moved(1.86, -0.18, 2.32), self.ware)
		b.point('smoke4', (1.86, -0.18, 2.4))
		for i, (x, y, size) in enumerate(((1.10, -1.45, 0.62), (1.42, -1.55, 0.45), (1.92, -1.12, 0.7))):
			b.put(jar(3 if i else 0, size).moved(x, y, 0.28 if y > -1.5 else 0.25), (self.sea, self.cobalt, self.ware)[i])

	def _stokehole(self):
		"""Behind: where it is fed. Coal in its bunker, wood, the rake and the slag"""
		b, first = self.b, self.first
		mouth(b, first.spot('back', 0.35, 0.10), 0.62, 0.74, 0.24, self.lump, 7, 11, 0.8, 4, self.iron, thick=0.16)
		b.put(boulder(1.10, 0.62, 0.62, 3, 6).roughened(0.05, 0.14).moved(0.95, 1.72, 0.22), slag(hot=0.7))
		b.put(boulder(0.62, 0.50, 0.40, 8, 6).roughened(0.05, 0.14).moved(1.62, 1.50, 0.22), slag(hot=0.3))
		logs = [at((-1.0 + (i % 4) * 0.23 + (i // 4) * 0.115, 1.72, 0.40 + (i // 4) * 0.20), x=90, y=i * 50) for i in range(9)]
		b.many([tube([(0, 0, -0.34), (0, 0, 0.34)], [0.12, 0.11], 7, 0)], self.pole, logs)
		b.put([part.placed(first.spot('back', -0.55, 0, 0)) for part in ladder((0.95, -0.62, 0), (0.95, -0.06, 2.45), 0.44, 8)], self.pole)

	def _moves(self):
		b = self.b

		def pose(t, lifts):
			puff = max(0.0, wave(t, 2)) ** 3
			breath = {self.lid: dict(move=(0, 0, lifts * puff), turn=(50 * lifts * puff, 3 * wave(t, 6) * puff, 0))}
			if self.tier > 1:
				breath[self.crucible] = dict(turn=(4 * wave(t, 1), 3 * wave(t, 1, 0.25), 22 * wave(t, 1, 0.1)))
			return {**breath, **b.waving(t, 5, 1)}
		b.clip('Idle_A', 3, lambda t: pose(t, 0.05))
		b.clip('Work', 2, lambda t: pose(t, 0.13))


@building(size=2048)
def ashhall(b):
	"""Tier 1: the first kiln. A clay face over its door, its fire is what they came down the mountain with"""
	Hall(b, 1).made()


@building(size=2048)
def ironhearth(b):
	"""Tier 2: a second hearth on the first, fire at its gate, iron on its crane"""
	Hall(b, 2).made()


@building(size=2048)
def blackfurnace(b):
	"""Tier 3: the mountain of kilns, one great mouth in it that must never go cold"""
	Hall(b, 3).made()


# ---------------------------------------------------------------- the others

def fronted(form, sides):
	"""A `lathe` turned so that its front is the middle of what is painted round it, and how far round it is there on its own x: half of the way"""
	return form.turned(z=90), form.own[:, 0].max() * sides / (sides - 1) / 2


def hooped(b, place, reach, up, made_of, high=0.10, sides=16, on='root'):
	"""An iron hoop round something that stands at `place`, `reach` from its middle, its ends bolted together at the front"""
	place = Matrix(place) @ at((0, 0, up))
	band = lathe([(reach - 0.02, 0), (reach + 0.04, 0.01), (reach + 0.04, high - 0.01), (reach - 0.02, high)], sides)
	b.put(band.placed(place), made_of, on=on)
	bolt = min(0.07, reach * 0.22)
	b.put([box(bolt, 0.14, high * 1.5, 0.012).moved(side * bolt * 0.85, -reach - 0.05, -high * 0.25).placed(place) for side in (-1, 1)], made_of, on=on)


def tied(b, middle, reach, made_of, cord, seed=0, on='root'):
	"""A cloth tied over a vessel's mouth with a cord, its edge standing out in folds"""
	phase = np.random.RandomState(seed).rand() * 6

	def frilled(angle, share):
		return 1 + 0.09 * np.sin(angle * 8 + phase) * span(share, 0.30, 0.0) + 0.03 * np.sin(angle * 3 + phase)
	line = [(reach * 1.24, -0.44), (reach * 1.05, -0.13), (reach * 1.05, -0.05), (reach * 1.0, 0.07), (reach * 0.60, 0.17), (0, 0.21)]
	b.put(lathe(line, 24, frilled, 2, crease=70).to(middle), made_of, team=True, on=on)
	b.put(ring(reach * 1.06, 0.035, 18, 5).turned(x=90).moved(z=-0.10).to(middle), cord, on=on)


@building()
def cinderstore(b):
	"""Supply: what is left when all has burned is kept, in a jar as big as a house. Fat, hooped, a cloth tied over its mouth"""
	w = Works(b)
	w.footing(0.98, 0.16, 11, 0.4)
	stands = at((-0.20, 0.26, 0.12), x=-3, y=-4)
	line = [(0.46, 0), (0.72, 0.30), (0.84, 1.00), (0.79, 1.70), (0.54, 2.25), (0.44, 2.46), (0.54, 2.66)]
	great, half = fronted(lathe(line, 18, smooth=2), 18)
	rows = ((0.10, 0.36, half / 9), (2.02, 2.24, half / 11))
	sign = glazed(teeth=rows, lines=((0.06, 0.03), (0.42, 0.03), (1.96, 0.03)), curls=((half, 1.26, 0.90),), bare=0.05, gold=0.5, shine=True)
	b.put(great.placed(stands), sign, fine=1.2)
	hooped(b, stands, 0.81, 0.56, w.iron)
	hooped(b, stands, 0.76, 1.80, w.iron)
	top = stands @ Vector((0, 0, 2.70))
	tied(b, top, 0.53, owners(crown=(top.x, top.y, 0.66)), w.rope, 1)
	bottle = lathe([(0.20, 0), (0.36, 0.30), (0.33, 0.85), (0.13, 1.50), (0.11, 1.95), (0.19, 2.10)], 12, smooth=2)
	b.put(bottle.turned(x=-4, y=6).moved(0.60, 0.52, 0.12), glazed(CLAY, lines=((0.5, 0.03), (0.6, 0.03)), sign=CREAM, gold=0.5), fine=1.1)
	small = (0.62, -0.12, 0.14)
	b.put(lathe([(0.26, 0), (0.40, 0.28), (0.40, 0.70), (0.26, 1.06), (0.30, 1.20)], 14, smooth=2).turned(y=5).to(small), w.sea, fine=1.1)
	tied(b, (0.72, -0.12, 1.33), 0.31, owners(crown=(0.72, -0.12, 0.36)), w.rope, 2)
	# the spout, and the ash that has run out of it
	b.put(box(0.42, 0.62, 0.30, 0.03).turned(x=26).moved(-0.24, -0.52, 0.42), w.timber)
	b.put(box(0.30, 0.10, 0.18, 0.01).turned(x=26).moved(-0.24, -0.80, 0.36), ashes(0))
	heap = lathe([(0.60, 0), (0.46, 0.06), (0.30, 0.17), (0.12, 0.33), (0, 0.38)], 20, smooth=2).roughened(0.035, 0.30, 2)
	b.put(heap.moved(-0.26, -0.76, 0.04), ashes(0.8), fine=1.2)
	b.point('ash1', (-0.24, -0.84, 0.44))
	# the shovel, sacks of what is ready to go
	b.put(tube([(0.20, -0.86, 0.20), (0.42, -0.52, 1.18)], 0.035, 6, 0), w.pole)
	b.put(cut_out([(-0.13, 0), (0.13, 0), (0.12, 0.26), (0, 0.32), (-0.12, 0.26)], 0.04, 0.01).turned(x=-20).moved(0.14, -0.95, 0.06), w.iron)
	for i, (x, y, z, turn) in enumerate(((0.72, -0.74, 0.12, 20), (0.86, -0.52, 0.12, 80), (0.76, -0.64, 0.38, 50))):
		sack = ball(0.24, 10, 7, 0.62).roughened(0.03, 0.2, i).turned(z=turn).moved(x, y, z + 0.12)
		b.put(sack, over(leather('#857560'), 'weave'))
	b.put(ladder((-0.92, 0.92, 0.0), (-0.52, 0.72, 2.6), 0.36, 8), w.pole)
	w.ware_on([(-0.90, -0.62, 0.16), (-0.86, -0.34, 0.16), (0.40, -0.86, 0.16)], 5, 0.62)
	# a scoop on a chain at its neck
	hook = (0.26, -0.26, 2.22)
	b.joint('scoop', hook)
	b.put(chain([hook, np.add(hook, (0.03, -0.12, -0.52))], 0.13, 0.022, sides=4), w.iron, on='scoop')
	b.put(pot([(0.04, 0), (0.12, 0.05), (0.14, 0.18)], 9, 0.02, 1).to(np.add(hook, (0.03, -0.12, -0.72))), w.gilt, on='scoop')
	b.point('smoke1', (-0.36, 0.40, 3.2))
	b.point('fire1', (-0.36, 0.10, 3.0))
	b.clip('Idle_A', 3, lambda t: dict(scoop=dict(turn=(6 * wave(t, 1), 9 * wave(t, 1, 0.2), 0))))


@building()
def slagpit(b):
	"""Their fighters: the foot of a giant's jar, broken, and what is taught in it. A crown of jagged shards, high behind, open to the front"""
	w = Works(b, [((0, -0.1, 0.5), 1.2, 0.7)])
	w.footing(1.48, 0.12, 21, 0.62)
	gap = math.radians(34)
	random = np.random.RandomState(5)
	columns = 32
	jagged = np.array([random.uniform(-0.42, 0.10) if i % 2 else random.uniform(0.02, 0.36) for i in range(columns + 1)])

	# (behind, a lower place where the cloth lies)
	jagged[13:20] = (-0.25, -0.40, -0.36, -0.42, -0.36, -0.40, -0.25)

	def wall(u, v):
		angle = gap + (2 * math.pi - 2 * gap) * u
		behind = (1 - np.cos(angle)) / 2
		tall = 0.75 + 1.75 * behind ** 1.4 + np.interp(u, np.linspace(0, 1, columns + 1), jagged) * (0.45 + 0.8 * behind)
		up = (1 - v) * tall
		reach = 1.02 + 0.40 * np.sin(np.clip(up / 2.6, 0, 1) * math.pi * 0.62)
		return np.stack([-np.sin(angle) * reach, -np.cos(angle) * reach + 0.08, up + 0.12], -1)
	pot_wall = sheet(wall, columns, 7, 0.17, crease=50)

	@stuff
	def broken(t):
		"""Glazed outside and in; along its broken edge the raw red clay"""
		up = t.at[:, 2]
		round_by = np.arctan2(t.at[:, 0], -(t.at[:, 1] - 0.08)) * 1.35
		glazed(gold=1.0, old=0.0)(t)
		left = brushed(t)
		t.lay(OXIDE, teeth_of(round_by, up, 0.55, 0.90, 0.353) * left)
		t.lay(OXIDE, np.maximum(1 - span(np.abs(up - 0.49), 0.02, 0.03), 1 - span(np.abs(up - 0.97), 0.025, 0.035)) * left)
		for where in (-2.9, -1.9, 1.9, 2.9):
			t.lay(OXIDE, spiral(round_by - where, up - 1.50, 0.78) * left)
		aged(t, CREAM)
		t.lay(CLAY, span(t.edge, 0.12, 0.35))
		t.lay(darker(CLAY, 0.7), span(t.edge, 0.12, 0.35) * span(t.clouds(0.07, 3, 2), 0.5, 0.7) * 0.7)
		t.lay(SOOT, span(up, 0.45, 0.12) * 0.5)
	b.put(pot_wall, broken(shine=True), fine=1.3)
	# the floor they fight on, its fire
	b.put(lathe([(1.12, 0), (1.10, 0.06), (0, 0.10)], 20).roughened(0.02, 0.3).moved(0, 0.08, 0.14), slag('#5f5254', 0.35), fine=0.8)
	b.many([stone(0.24, 0.17, 0.16, s, 0.03, 0.14) for s in range(3)], w.block, round_(9, 0.36, 0.20, jitter=0.2))
	b.put(boulder(0.66, 0.66, 0.30, 3, 2, 1, 0.4).roughened(0.04, 0.14).moved(0, 0.0, 0.18), coals(0.5))
	b.point('ember1', (0, 0, 0.55))
	b.point('light1', (0, -0.2, 0.9))
	# the gate: two posts of brick, a beam, a fox's face on it
	for i, side in enumerate((-1, 1)):
		post = Storey((side * 0.80, -1.06, 0.05), (0.46, 0.46, 1.55), 0.84, side * 6)
		post.built(b, w.pale, i, 0.03)
		post.coursed(b, [stone(0.26, 0.14, 0.16, s, 0.03, 0.1) for s in range(3)], w.block, 1.42, 0.24, 0.02, seed=i)
		b.put(shard(0.42, 0.62, 0.7, 7 + i, 0.07, 4, 3).turned(z=side * 14).moved(side * 0.80, -1.10, 1.60), w.shards)
	b.put(box(2.05, 0.22, 0.24, 0.04).finer(1).roughened(0.02, 0.3).turned(y=-2).moved(0, -1.08, 1.62), w.timber)
	face = at((0, -1.26, 2.16), x=-10)
	mask = Mask(1.10, 0.80, 0.75, chin=0.40)
	mask.put(b, face)
	for side in (-1, 1):
		form, long = horn([(0, 0, 0), (0.20, 0.02, 0.18), (0.24, -0.02, 0.48)], 0.10, 7, 3)
		b.put(form.scaled(side, 1, 1).placed(face @ at((side * 0.40, 0.0, -0.10))), horned(long))
	# the owner's cloth thrown over the high side, inside and out
	thrown = draped([(1.74, 1.05), (1.70, 1.80), (1.62, 2.32), (1.40, 2.42), (1.18, 2.24), (1.10, 1.70), (1.06, 1.15)], 1.10, 10, 16, 4, 0.05, 0.04)
	b.put(thrown, owners([(0, 0.60, 0.62), (0, 2.02, 0.62)]), team=True)
	# what is hit and what is hit with
	dummy = b.joint('dummy', (-0.52, 0.42, 0.15))
	b.put(tube([(-0.52, 0.42, 0.15), (-0.50, 0.44, 1.42)], 0.07, 7, 0), w.pole, on=dummy)
	b.put(tube([(-0.86, 0.30, 1.05), (-0.16, 0.58, 1.08)], 0.05, 6, 0), w.pole, on=dummy)
	b.put(lathe([(0.13, 0), (0.22, 0.12), (0.21, 0.42), (0.12, 0.54)], 10, smooth=1).moved(-0.51, 0.43, 0.62), tanned('#87705a'), on=dummy)
	b.put(jar(0, 0.55).turned(x=180).moved(-0.50, 0.44, 1.62), w.raw, on=dummy)
	rack = ladder((0.52, 0.86, 0.18), (0.98, 0.42, 1.20), 0.9, 2)
	b.put(rack, w.pole)
	for i in range(4):
		foot = np.array((0.42 + i * 0.16, 0.86 - i * 0.14, 0.20))
		tip = foot + (0.16, 0.12, 1.25 + 0.15 * (i % 2))
		b.put(tube([foot, tip], 0.028, 5, 0), w.pole)
		b.put(tube([tip, tip + (0.02, 0.0, 0.16), tip + (0.03, 0.01, 0.36)], [0.055, 0.06, 0.008], 5, 1, flat=0.5), w.iron)
	# shards against its foot, outside
	for i, (x, y, turn, size) in enumerate(((-1.34, -0.62, -60, 0.8), (-1.38, 0.10, -95, 1.0), (1.36, -0.45, 70, 0.9), (1.40, 0.30, 100, 0.7), (0.95, 1.36, 160, 0.8), (-0.90, 1.38, 200, 0.7))):
		b.put(shard(0.62, 0.75, 0.6, 20 + i, 0.08, 4, 3).scaled(size).turned(x=-14, z=turn).moved(x, y, 0.0), (w.shards, w.sea, w.raw)[i % 3])
	flue = Chimney((1.12, 1.12, 0.0), 3.5, 0.42, (0.10, 0.06), 8).built(b, w.pale, w.iron, w.ware, 6, 2)
	b.point('smoke1', flue.tip)
	b.point('fire1', (0.0, -1.0, 1.95))
	b.point('door', (0, -1.4, 0.1))
	for i, side in enumerate((-1, 1)):
		hung(b, 'rag%d' % i, at((side * 0.80, -1.34, 1.42)), 0.34, 0.95, owners([(0, 0.30, 0.24)], 0.09, 0.72))

	def struck(t):
		"""Twice a turn, the second blow from the other side: it rocks, less and less, and is hit again"""
		blow, since = divmod(t * 2, 1)
		rocks = math.sin(since * 4 * math.pi) * (1 - since) ** 2
		return {**b.waving(t, 9, 1), dummy: dict(turn=(-9 * rocks, 24 * rocks * (1 if blow else -1), 30 * rocks))}
	b.clip('Idle_A', 3, lambda t: b.waving(t, 6, 1))
	b.clip('Work', 2, struck)


@building()
def pyreofnames(b):
	"""Their heroes: two hands of clay hold up an ember, a sun of glaze and gold turns behind it"""
	w = Works(b, [((0, -0.2, 2.2), 1.3, 0.8)])
	w.footing(1.48, 0.14, 31, 0.6)
	steps = [Storey((0, 0.16, 0.10), (2.60, 2.40, 0.62), 0.94, 0), Storey((0, 0.28, 0.72), (1.90, 1.75, 0.55), 0.94, 0), Storey((0, 0.40, 1.27), (1.24, 1.12, 0.42), 0.92, 0)]
	for i, step in enumerate(steps):
		step.built(b, (w.brick, w.pale, w.brick)[i], 40 + i, 0.05)
		step.quoined(b, w.block, 0.28, i, 0.34)
		step.coursed(b, [stone(0.36, 0.26, 0.13, s, 0.03, 0.08) for s in range(3)], w.block, step.high - 0.06, 0.36, 0.03, seed=i)
	for i in range(6):
		b.put(stone(1.02, 0.34, 0.24, 50 + i, 0.03, 0.06).moved(0, -1.32 + i * 0.185, 0.02 + i * 0.205), w.block)
	path = [(-0.02, 1.84), (-0.30, 1.82), (-0.50, 1.50), (-0.78, 1.30), (-1.12, 0.92), (-1.46, 0.52), (-1.62, 0.16)]
	b.put(draped(path, 0.62, 6, 18, 2, 0.02, 0.035), owners([(0, 0.62, 0.42), (0, 1.35, 0.42)], 0.12, 2.0), team=True)
	# the hands: a palm, four fingers and a thumb each, cupped
	clay = glazed(lines=((0.10, 0.03), (0.20, 0.03)), gold=1.2, shine=True)
	for side in (-1, 1):
		wrist = np.array((side * 0.34, 0.38, 1.62))
		b.put(tube([wrist, wrist + (side * 0.10, 0.0, 0.30), wrist + (side * 0.20, -0.02, 0.56)], [0.20, 0.17, 0.24], 10, 4, flat=0.7), clay, fine=1.2)
		for finger in range(4):
			y = -0.24 + finger * 0.15
			long = (0.86, 1.0, 1.0, 0.84)[finger]
			knuckle = wrist + (side * 0.20, y * 1.0, 0.52)
			line = [knuckle, knuckle + (side * 0.24 * long, y * 0.3, 0.24 * long), knuckle + (side * 0.26 * long, y * 0.4, 0.52 * long), knuckle + (side * 0.06, y * 0.3, 0.80 * long)]
			b.put(tube(line, [0.105, 0.10, 0.085, 0.045], 8, 3), clay, fine=1.2)
		thumb = wrist + (side * 0.08, -0.16, 0.42)
		b.put(tube([thumb, thumb + (side * 0.04, -0.22, 0.16), thumb + (-side * 0.02, -0.26, 0.38)], [0.11, 0.09, 0.04], 8, 3), clay, fine=1.2)
	ember = b.joint('ember', (0, 0.34, 2.42))
	b.put(boulder(0.62, 0.62, 0.66, 5, 12, 2, 0.0).moved(0, 0.34, 2.12), coals(0.5, 0.12), on=ember, fine=1.4)
	b.point('ember1', (0, 0.34, 2.75))
	b.point('light1', (0, -0.1, 2.7))
	# the sun behind: a ring of rays that turns, a plate that does not
	middle = (0, 1.02, 3.30)
	b.joint('sun', middle)
	plate = lathe([(0.0, -0.02), (0.74, 0.0), (0.80, 0.05), (0.76, 0.12), (0.50, 0.17), (0, 0.22)], 24)

	@stuff
	def sunned(t):
		"""Its rings, by how far from the middle they are"""
		glazed(gold=1.2, old=0.0)(t)
		left = brushed(t)
		x, z = t.at[:, 0] - middle[0], t.at[:, 2] - middle[2]
		far, round_by = np.hypot(x, z), np.arctan2(z, x)
		t.lay(OXIDE, teeth_of(round_by * 0.6, far, 0.47, 0.66, 0.6 * 2 * math.pi / 18) * left)
		t.lay(OXIDE, (1 - span(np.abs(far - 0.43), 0.02, 0.03)) * left)
		t.lay(OXIDE, spiral(x, z, 0.74, 2.4) * (far < 0.4) * left)
		aged(t, CREAM)
		t.lay(GOLD, span(far, 0.68, 0.69))
	b.put(plate.turned(x=90).to(middle), sunned(shine=True), on='sun', fine=1.3)
	b.put(lathe([(0.0, 0.0), (0.70, 0.01)], 20).turned(x=-90).to(middle), w.iron, on='sun')
	for i in range(16):
		long = 0.86 if i % 2 == 0 else 0.52
		ray = tube([(0, 0, 0.72), (0.03, -0.02, 0.72 + long * 0.5), (0, 0, 0.72 + long)], [0.13, 0.085, 0.01], 6, 3, flat=0.45)
		b.put(ray.turned(y=i * 22.5).to(middle), w.gilt if i % 2 == 0 else horned(long), on='sun')
	for side in (-1, 1):
		form, long = horn([(side * 0.62, 1.06, 0.7), (side * 1.02, 1.12, 1.7), (side * 1.12, 1.12, 2.6), (side * 0.78, 1.04, 3.16)], 0.20, 9, 4)
		b.put(form, horned(long))
	b.put(tube([(0, 1.18, 1.2), (0, 1.16, 3.3)], 0.10, 8, 0), w.iron)
	for i, (x, y) in enumerate(((-1.12, -1.02), (1.12, -1.02))):
		b.put(stone(0.40, 0.40, 0.85, 60 + i, 0.04, 0.08).moved(x, y, 0.05), w.block)
		brazier(b, (x, y, 0.88), 0.26, w.iron)
		b.point('ember%d' % (i + 2), (x, y, 1.2))
	w.ware_on([(-1.02, -0.62, 0.80), (1.04, -0.55, 0.80), (-0.66, -0.40, 1.34), (0.68, -0.38, 1.34)], 2, 0.62)
	b.point('smoke1', (0.5, 0.9, 1.9))
	b.point('fire1', (-0.7, 0.2, 1.5))
	b.point('door', (0, -1.5, 0.1))
	b.clip('Idle_A', 8, lambda t: dict(sun=dict(turn=(0, 45 * t, 0)), ember=dict(move=(0, 0, 0.05 * wave(t, 2)), turn=(0, 0, 0))))
	b.clip('Work', 3, lambda t: dict(sun=dict(turn=(0, 90 * t, 0)), ember=dict(move=(0, 0, 0.12 + 0.08 * wave(t, 1)), grow=1.1 + 0.06 * wave(t, 3))))


@building()
def quenchworks(b):
	"""Their crafts: the potter's shed under its saw of a roof, the great wheel turning before it, a vat of green glaze and a vat of blue"""
	w = Works(b, [((1.0, 0.15, 0.6), 0.9, 0.8)])
	w.footing(1.48, 0.12, 41, 0.7)
	back = Storey((0, 1.20, 0.05), (2.75, 0.42, 2.05), 0.98)
	back.built(b, w.brick, 50, 0.05)
	back.quoined(b, w.block, seed=4, size=0.34)
	side = Storey((-1.28, 0.50, 0.05), (0.34, 1.30, 1.95), 0.98)
	side.built(b, w.pale, 51, 0.05)
	strap(b, back, 'back', 1.2, w.iron, rivets=5)
	for i, (x, y) in enumerate(((-1.32, -0.42), (0.02, -0.46), (1.36, -0.42))):
		b.put(tube([(x * 1.03, y - 0.05, 0.0), (x, y, 1.2), (x, y, 2.16)], [0.12, 0.10, 0.10], 8, 2).roughened(0.02, 0.2, i), w.pole)
		b.put(stone(0.34, 0.34, 0.24, 60 + i).moved(x * 1.03, y - 0.05, 0.04), w.block)
	b.put(box(3.05, 0.20, 0.20, 0.03).finer(1).roughened(0.02, 0.3).moved(0, -0.44, 2.02), w.timber)
	daub = limed('#a8968a', '#7f6c66', fallen='#5e4a46', worn=0.6)
	# two teeth of roof, each steep and glazed to the left, tiled down to the right
	# (their best glaze once: sooted over, and most of it fallen and patched with the roof tiles of any house)
	dulled = glazed('#445351', gold=0.0, bare=0.25, bare_of='#5a4a46', shine=True)
	tiles = [(dulled, 0.36), (w.roof, 0.52), (w.raw, 0.08), (w.cobalt, 0.04)]
	for i, left in enumerate((-1.52, 0.02)):
		right, near, far = left + 1.54, -0.68, 1.48
		peak = left + 0.22
		foot, top = 2.16, 3.22 + i * 0.16
		corners = ((peak, near, top), (peak, far, top), (right + 0.10, near, foot), (right + 0.10, far, foot))
		b.put(slab_between(*corners, 0.10), w.timber, fine=0.5)
		tiled(b, corners, tiles, 0.32, 0.33, 60 + i)
		ridge(b, (peak, near - 0.02, top + 0.02), (peak, far, top + 0.02), w.plain, 0.15, seed=i)
		for y in (near + 0.10, far - 0.12):
			gable = Shape([(left, y - 0.06, foot), (right, y - 0.06, foot), (peak, y - 0.06, top - 0.04), (left, y + 0.06, foot), (right, y + 0.06, foot), (peak, y + 0.06, top - 0.04)], [(0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)])
			b.put(gable, daub if y < 0 else w.brick)
		b.put(tube([(left - 0.02, near, foot), (peak - 0.02, near, top + 0.05)], 0.07, 6, 0), w.pole)
		b.put(tube([(right + 0.12, near, foot - 0.02), (peak, near, top + 0.02)], 0.07, 6, 0), w.pole)
		for j in range(4):
			y = near + 0.42 + j * 0.44
			pane = box(0.05, 0.34, 0.74, 0.01).turned(y=12).moved(left + 0.10, y, foot + 0.14)
			b.put(pane, smoked())
		b.put(tube([(peak - 0.02, near - 0.02, foot + 0.05), (peak - 0.02, near - 0.02, top - 0.1)], 0.055, 6, 0), w.pole)
		b.put(tube([(left + 0.24, near - 0.02, foot + 0.02), (left + 0.92, near - 0.02, foot + 0.50)], 0.045, 6, 0), w.pole)
		sign = np.array((left + 0.64, near - 0.10, foot + 0.34))

		@stuff
		def curled(t, middle, colour):
			glazed(gold=0.0)(t)
			x, z = t.at[:, 0] - middle[0], t.at[:, 2] - middle[2]
			t.lay(colour, spiral(x, z, 0.40, 1.8))
			t.lay(GOLD, span(np.hypot(x, z), 0.225, 0.235))
		plaque = lathe([(0.0, 0.0), (0.26, 0.0), (0.28, 0.03), (0.18, 0.09), (0.0, 0.11)], 14).turned(x=90)
		b.put(plaque.to(sign), curled(sign, (SEA, COBALT)[i], shine=True), fine=1.4)
	# the wheel: a heavy stone kicked round, a pot growing on it
	wheel = b.joint('wheel', (-0.72, -0.98, 0.0))
	middle = (-0.72, -0.98, 0.0)
	b.put(lathe([(0.62, 0.16), (0.66, 0.20), (0.66, 0.32), (0.60, 0.36), (0, 0.37)], 20).to(middle), w.block, on=wheel)
	b.put(lathe([(0.10, 0.3), (0.10, 0.70)], 8).to(middle), w.timber, on=wheel)
	b.put(lathe([(0.36, 0.68), (0.40, 0.71), (0.40, 0.78), (0, 0.79)], 16).to(middle), w.timber, on=wheel)
	growing = lathe([(0.24, 0.78), (0.36, 0.95), (0.40, 1.18), (0.30, 1.42), (0.20, 1.56), (0.26, 1.70), (0.22, 1.70), (0.16, 1.55), (0.20, 1.35)], 16, lambda a, s_: 1 + 0.02 * np.sin(s_ * 60 + a), 2)
	b.put(growing.to(middle), clay_wet(), on=wheel, fine=1.3)
	b.put(tube([(-1.42, -1.18, 0.0), (-1.40, -1.10, 0.62)], 0.05, 6, 0), w.pole)
	b.put(tube([(-0.10, -1.24, 0.0), (-0.12, -1.18, 0.62)], 0.05, 6, 0), w.pole)
	b.put(plank(1.5, 0.24, 0.07, 3, 0.03).moved(-0.76, -1.42, 0.60), w.timber)
	# the vats, with what is dipped in them
	for i, (x, y, colour) in enumerate(((0.42, -1.06, SEA), (1.10, -0.98, COBALT))):
		vat = [(0.30, 0), (0.34, 0.06), (0.35, 0.50), (0.38, 0.56), (0.32, 0.56), (0.30, 0.42)]
		b.put(lathe(vat, 14).moved(x, y, 0.10), glazed(CREAM, gold=0.4, bare=0.10, lines=((0.50, 0.06),), sign=colour, shine=True), fine=1.1)
		b.put(lathe([(0.31, 0), (0, 0.01)], 14).moved(x, y, 0.58), water(colour, darker(colour, 0.6), lighter(colour, 1.5), shine=True))
	dipping = b.joint('dipping', (0.42, -0.46, 1.96))
	b.put(chain([(0.42, -0.46, 1.96), (0.42, -1.0, 1.40)], 0.13, 0.022, sides=4), w.iron, on=dipping)
	b.put(jar(0, 0.72).moved(0.42, -1.02, 0.82), glazed(CREAM, gold=0.0, lines=((0.10, 0.16),), sign=SEA, shine=True), on=dipping, fine=1.2)
	b.put(ring(0.13, 0.022, 10, 5).turned(x=90).moved(0.42, -1.02, 1.24), w.iron, on=dipping)
	# its own round kiln under the roof, the chimney through it
	beehive(b, (0.92, 0.42, 0.05), 0.62, 1.55, -8, w.pale, w.iron, w.ware, 3)
	flue = Chimney((0.98, 1.10, 1.2), 2.9, 0.44, (0.14, 0.02)).built(b, w.brick, w.iron, w.ware, 8, 1)
	b.point('smoke1', flue.tip)
	b.point('smoke2', (0.92, 0.42, 1.7))
	b.point('light1', (0.8, -0.7, 0.9))
	# shelves along the back, ware on every one
	for i, up in enumerate((0.70, 1.22, 1.70)):
		b.put(plank(1.50, 0.30, 0.06, i, 0.02).moved(-0.42, 0.82, up), w.timber)
		w.ware_on([(-1.02 + j * 0.31, 0.80, up + 0.03) for j in range(5)], i + 1, 0.62)
	w.ware_on([(1.34, -1.36, 0.14), (-0.02, -0.72, 0.14), (0.72, -1.38, 0.14)], 3, 0.7)
	# the owner's cloth: an awning off the front beam, wrung out over a rope beside it
	awning = draped([(-0.36, 2.34), (-0.66, 2.20), (-0.98, 1.98), (-1.12, 1.70)], 1.55, 12, 8, 5, 0.05, 0.035, 0.0, 0.10)
	b.put(awning.moved(-0.72, 0, 0), owners([(-0.42, 0.44, 0.44), (0.42, 0.44, 0.44)], 0.12, 0.93), team=True)
	hung(b, 'dyed', at((0.98, -0.58, 1.98)), 0.62, 0.80, owners([(0, 0.32, 0.36)], 0.10, 0.62))
	b.point('fire1', (-0.7, 0.4, 3.0))
	b.point('door', (0, -1.4, 0.1))

	def pose(t, turns, dips):
		moves = {wheel: dict(turn=(0, 0, 360 * turns * t)), dipping: dict(turn=(2 * wave(t, 1), 3 * wave(t, 1, 0.2), 0), move=(0, 0, dips * (wave(t, 1) - 1)))}
		return {**moves, **b.waving(t, 5, 1)}
	b.clip('Idle_A', 3, lambda t: pose(t, 1, 0.02), 40)
	b.clip('Work', 2, lambda t: pose(t, 2, 0.12), 40)


@building()
def burningchapel(b):
	"""Their magic: a bottle of brick as high as a tree that hums; the faces round it sing, pipes of clay behind them give the note"""
	w = Works(b, [((0, -1.2, 0.7), 0.9, 0.9)])
	w.footing(1.48, 0.14, 51, 0.5)
	line = [(1.02, 0.05), (1.10, 0.40), (1.12, 1.20), (0.98, 2.00), (0.66, 2.80), (0.42, 3.50), (0.36, 4.10), (0.44, 4.45)]
	body = lathe(line, 20, smooth=3).roughened(0.05, 0.6, 7)
	b.put(body.bent(leaning((0.10, 0.04), 4.45, 2)).moved(0, 0.16, 0), w.brick)
	bent_to = lambda up: np.array((0.10, 0.04)) * (up / 4.45) ** 2 + (0, 0.16)
	for up, reach in ((2.10, 0.97), (3.42, 0.46)):
		x, y = bent_to(up)
		hooped(b, at((x, y, 0)), reach, up, w.iron, 0.12, 20)
	b.many([stone(0.34, 0.22, 0.24, s, 0.04, 0.1) for s in range(3)], w.block, [at((0, 0.16, 0)) @ place for place in round_(18, 1.08, 0.06)])
	x, y = bent_to(4.45)
	b.put(pot([(0.40, 0), (0.50, 0.12), (0.42, 0.42), (0.58, 0.72)], 14, 0.07, 2).moved(x, y, 4.38), glazed(teeth=((0.14, 0.34, 0.19),), lines=((0.10, 0.03), (0.38, 0.03)), soot_from=0.60, shine=True))
	b.put(pool(0.44).moved(x, y, 4.88), coals(0.7))
	b.point('smoke1', (x, y, 5.1))
	b.point('fire1', (x, y - 0.2, 5.0))
	mouth(b, at((0, -0.99, 0.10)), 0.72, 1.02, 0.40, w.lump, 9, 5, 0.9, thick=0.20)
	b.point('light1', (0, -1.6, 0.8))
	b.point('door', (0, -1.45, 0.1))
	# the singers
	singers = []
	for i, (way, up, size) in enumerate(((0, 2.16, 1.05), (-52, 1.62, 0.92), (52, 1.62, 0.92), (-108, 1.80, 0.84), (108, 1.80, 0.84), (180, 1.75, 0.92))):
		singer = b.joint('singer%d' % i, at((0, 0.16, 0), z=way) @ Vector((0, -1.0, up)))
		singers.append(singer)
		place = at((0, 0.16, 0), z=way) @ at((0, -1.02 + max(up - 1.6, 0) * 0.30, up + size * 0.36), x=-10)
		mask = Mask(0.86 * size, 1.02 * size, -0.35 if i % 2 else 0.25, 0.30, 0.55, (OXIDE, COBALT, SEA)[i % 3])
		mask.put(b, place, singer, 1.2)
	# clay pipes behind, as high as their notes are low
	for i, (x, y, tall, reach) in enumerate(((-0.95, 0.95, 3.3, 0.17), (-0.60, 1.22, 4.1, 0.19), (-0.16, 1.32, 3.6, 0.16), (0.36, 1.28, 3.0, 0.15), (0.78, 1.08, 2.4, 0.14))):
		pipe = pot([(reach * 0.9, 0), (reach, tall * 0.3), (reach * 0.92, tall * 0.92), (reach * 1.35, tall)], 9, 0.04, 0)
		b.put(pipe.moved(x, y, 0.05), (w.ware, w.sea, w.raw, w.plain, w.cobalt)[i], fine=0.9)
		b.put(box(0.10, 0.03, 0.22, 0.01).moved(x, y - reach - 0.005, 0.6 + 0.2 * i), w.iron)
	b.put(tube([(-1.05, 0.88, 1.9), (-0.60, 1.10, 1.9), (0.0, 1.16, 1.9), (0.82, 0.98, 1.9)], 0.05, 6, 4), w.iron)
	# a crown of iron round its shoulder, bells and censers on it, the owner's cloth under it
	x, y = bent_to(2.9)
	b.put(ring(0.98, 0.045, 22, 6).turned(x=90).moved(x, y, 2.86), w.iron)
	for way in range(0, 360, 60):
		a = math.radians(way + 30)
		b.put(tube([(x + math.cos(a) * 0.55, y + math.sin(a) * 0.55, 2.98), (x + math.cos(a) * 1.0, y + math.sin(a) * 1.0, 2.86)], 0.035, 5, 0), w.iron)
	bells = []
	for i, way in enumerate((-90, -138, -42, 180, 0, 130, 50)):
		a = math.radians(way)
		hook = np.array((x + math.cos(a) * 0.98, y + math.sin(a) * 0.98, 2.84))
		bell = b.joint('bell%d' % i, hook)
		bells.append(bell)
		long = 0.30 + 0.14 * (i % 3)
		b.put(chain([hook, hook - (0, 0, long)], 0.12, 0.020, sides=4), w.iron, on=bell)
		form = lathe([(0.16, 0), (0.13, 0.05), (0.10, 0.18), (0.03, 0.26), (0, 0.27)], 10) if i % 2 == 0 else ball(0.13, 9, 6)
		b.put(form.to(hook - (0, 0, long + (0.26 if i % 2 == 0 else 0.12))), w.gilt if i % 2 == 0 else smoked(), on=bell)

	def frilled(angle, share):
		return 1 + (0.12 * np.sin(angle * 9) + 0.05 * np.sin(angle * 4 + 1)) * span(share, 0.8, 0.0)
	collar = lathe([(0.98, -0.62), (0.80, -0.24), (0.60, 0.10), (0.50, 0.24)], 26, frilled, 2, crease=70).turned(z=90)
	b.put(collar.moved(x, y, 3.06), owners(hem=0.0, curls=[(q, 0.52, 0.36) for q in np.linspace(0.5, 4.3, 6)], smoke=(2.85, 3.45)), team=True)
	for i, (x_, y_) in enumerate(((-1.18, -1.12), (1.18, -1.12))):
		brazier(b, (x_, y_, 0.12), 0.27, w.iron)
		b.point('ember%d' % (i + 1), (x_, y_, 0.5))
	w.ware_on([(-0.72, -1.34, 0.14), (0.76, -1.32, 0.14)], 4, 0.55)

	def pose(t, loud, times):
		poses = {}
		for i, singer in enumerate(singers):
			voice = 0.5 + 0.5 * wave(t, times, i * 0.29)
			poses[singer] = dict(turn=(0, 4 * loud * wave(t, 1, i * 0.21), 0), grow=1 + 0.05 * loud * voice)
		for i, bell in enumerate(bells):
			poses[bell] = dict(turn=(7 * loud * wave(t, times, i * 0.17), 7 * loud * wave(t, times, i * 0.31), 0))
		return poses
	b.clip('Idle_A', 3, lambda t: pose(t, 0.6, 1))
	b.clip('Work', 2.4, lambda t: pose(t, 1.3, 2))


@building()
def smeltyard(b):
	"""Their engines: a gallows of timber with a pot of iron in it that pours, slag behind, a half-filled balloon pulling at its ropes"""
	w = Works(b, [((0.35, -0.9, 0.5), 0.9, 0.9), ((0.95, 0.4, 0.6), 0.8, 0.9)])
	w.footing(1.48, 0.12, 61, 0.0)
	# the gallows
	for x in (-0.42, 1.30):
		for y in (-0.72, 0.40):
			b.put(tube([(x, y * 1.12, 0.0), (x, -0.14 + y * 0.10, 3.05)], [0.13, 0.11], 8, 0).roughened(0.02, 0.2), w.pole)
		b.put(tube([(x, -0.62, 1.0), (x, 0.26, 1.0)], 0.07, 6, 0), w.pole)
		hooped(b, at((x, -0.14, 0)), 0.18, 2.78, w.iron, 0.12, 8)
	b.put(box(2.35, 0.28, 0.30, 0.04).finer(1).roughened(0.02, 0.3).turned(y=1.5).moved(0.44, -0.14, 2.98), w.timber)
	for x in (0.12, 0.76):
		b.put(box(0.10, 0.34, 0.38, 0.02).moved(x, -0.14, 2.94), w.iron)
	pivot = (0.44, -0.14, 1.86)
	pouring = b.joint('pouring', pivot)
	for x in (0.12 - 0.12, 0.76 + 0.12):
		b.put(chain([(x, -0.14, 2.94), (x, -0.14, 1.96)], 0.18, 0.030, sides=4), w.iron)
	b.put(tube([(-0.06, -0.14, 1.88), (0.94, -0.14, 1.88)], 0.055, 7, 0), w.iron)
	crucible(b, (pivot[0], pivot[1], 1.44), 0.86, w.iron, pouring)
	b.point('ember1', (0.44, -0.14, 2.35), on=pouring)
	# what it pours: a stream that is there only while it pours, into a channel and moulds
	stream = b.joint('stream', (0.44, -0.86, 1.72))
	b.put(tube([(0.44, -0.72, 1.78), (0.44, -0.86, 1.66), (0.44, -0.90, 1.1), (0.44, -0.90, 0.30)], [0.10, 0.08, 0.065, 0.09], 8, 4), molten(), on=stream)
	b.put([box(0.62, 0.62, 0.30, 0.04).moved(0.44, -0.90, 0.08), box(1.30, 0.34, 0.24, 0.04).moved(-0.42, -1.02, 0.08)], w.block)
	b.put(box(0.44, 0.44, 0.04, 0.0).moved(0.44, -0.90, 0.36), molten())
	b.put(box(1.10, 0.14, 0.04, 0.0).moved(-0.42, -1.02, 0.30), molten())
	for i in range(3):
		b.put(box(0.30, 0.46, 0.20, 0.03).moved(-0.98 + i * 0.40, -1.24 + (i % 2) * 0.04, 0.08), w.iron)
		b.put(box(0.20, 0.32, 0.03, 0.0).moved(-0.98 + i * 0.40, -1.24 + (i % 2) * 0.04, 0.27), coals(0.8 - i * 0.3, 0.1))
	b.point('light1', (0.44, -1.2, 0.9))
	# the furnace that fills it
	furnace_ = Storey((0.92, 0.92, 0.05), (1.02, 0.98, 1.75), 0.82, -8)
	furnace_.built(b, w.brick, 70, 0.05)
	furnace_.quoined(b, w.block, seed=6, size=0.30)
	furnace_.coursed(b, [stone(0.34, 0.20, 0.14, s, 0.03, 0.08) for s in range(3)], w.lump, 1.66, 0.34, 0.03)
	mouth(b, furnace_.spot('front', 0, 0.12), 0.46, 0.66, 0.20, w.lump, 7, 8, 1.0, 3, w.iron, thick=0.14)
	for side in ('left', 'right', 'back'):
		strap(b, furnace_, side, 1.05, w.iron)
	flue = Chimney((0.98, 1.0, 1.7), 2.9, 0.50, (0.10, 0.08)).built(b, w.brick, w.iron, w.ware, 9, 2)
	b.point('smoke1', flue.tip)
	b.point('fire1', (0.9, 0.7, 2.0))
	# slag
	for i, (x, y, wide, high) in enumerate(((-0.30, 1.12, 1.1, 0.75), (-1.05, 0.98, 0.9, 0.55), (0.18, 1.30, 0.7, 0.42), (1.30, -0.98, 0.5, 0.35))):
		b.put(boulder(wide, wide * 0.72, high, 30 + i, 8).roughened(0.05, 0.14, i).moved(x, y, 0.06), slag(hot=0.9 - i * 0.15))
	b.put(tube([(-0.62, 0.62, 0.10), (-0.30, 1.0, 1.12)], 0.035, 6, 0), w.pole)
	# the balloon, not yet full, over its basket
	middle = np.array((-0.86, 0.28, 3.42))
	balloon = b.joint('balloon', (-0.86, 0.28, 1.2))

	def gored(angle, share):
		return 1 + 0.035 * np.abs(np.sin(angle * 4)) - 0.10 * np.sin(angle * 2 + 1) ** 2 * span(share, 0.45, 0.0)
	line = [(0.10, -1.05), (0.20, -0.86), (0.56, -0.34), (0.74, 0.16), (0.66, 0.60), (0.36, 0.90), (0, 0.98)]
	whole = lathe(line, 24, gored, 2, crease=70)

	@stuff
	def gores(t):
		"""Strips of old hide and sacking sewn together, no two alike, black over its fire"""
		which = np.floor(np.arctan2(t.at[:, 1] - middle[1], t.at[:, 0] - middle[0]) / (math.pi / 4))
		cloth_paint('#94877a', weave=0.5)(t)
		t.lay('#4b3a3a', (which % 2 == 0) * 0.85)
		_, seam, piece = t.cells(0.36, 21, 'at')
		t.lay('#6e5f57', (piece < 0.35) * 0.8)
		t.lay('#2e2427', (piece < 0.35) * span(seam, 0.84, 0.93) * 0.8)
		t.lay('#2e2427', span(np.abs(np.sin(np.arctan2(t.at[:, 1] - middle[1], t.at[:, 0] - middle[0]) * 4)), 0.10, 0.04) * 0.8)
		t.lay(SOOTED, span(t.at[:, 2] + (t.clouds((0.2, 0.2, 0.7), 22, 3, 'at') - 0.5) * 1.1, 3.35, 2.45) * 0.85)
	b.put(whole.to(middle), over(gores(), 'weave'), on=balloon, fine=1.1)
	cap = lathe([(0.72, 0.38), (0.69, 0.62), (0.40, 0.93), (0, 1.02)], 24, gored, 2, crease=70).turned(z=90)
	b.put(cap.scaled(1.03).to(middle), owners(crown=(middle[0], middle[1], 0.80)), on=balloon, team=True)
	b.put(ring(0.74, 0.03, 20, 5).turned(x=90).moved(z=0.38).to(middle), w.rope, on=balloon)
	for i in range(4):
		a = math.radians(45 + i * 90)
		reach = np.array((math.cos(a), math.sin(a), 0))
		b.put(rope([middle + reach * 0.62 + (0, 0, -0.10), middle + reach * 0.46 + (0, 0, -1.0), middle + reach * 0.34 + (0, 0, -1.72)], 0.025, 5, 2), w.rope, on=balloon)
	basket = pot([(0.22, 0), (0.33, 0.12), (0.36, 0.34), (0.40, 0.42)], 12, 0.05, 1)
	b.put(basket.moved(-0.86, 0.28, 1.36), glazed(teeth=((0.10, 0.26, 0.17),), lines=((0.32, 0.04),), shine=True), on=balloon, fine=1.2)
	b.put(ball(0.16, 8, 6).moved(-0.86, 0.28, 1.72), coals(0.9, 0.09), on=balloon)
	b.put(stone(0.52, 0.52, 0.55, 77, 0.05).moved(-0.86, 0.28, 0.05), w.block)
	b.put(rope([(-0.86, 0.28, 1.40), (-0.92, 0.10, 0.95), (-0.86, 0.28, 0.56)], 0.035, 6, 3), w.rope)
	b.put(ring(0.12, 0.03, 10, 5).moved(-0.86, 0.28, 0.66), w.iron)
	b.point('ember2', (-0.86, 0.28, 1.9), on=balloon)
	w.ware_on([(1.36, -0.55, 0.12), (-1.30, -0.62, 0.12)], 6, 0.7)
	b.put([brick_.moved(-1.15, -0.45, 0.12) for brick_ in bricks_piled(3, 2, 3)], w.lump)

	def pose(t, pours):
		out = span(np.float64(t), 0.15, 0.32) * span(np.float64(t), 0.90, 0.74) if pours else 0.0
		return {
			pouring: dict(turn=(float(out) * 38 + 1.5 * wave(t, 1), 0, 0)),
			stream: dict(grow=(max(float(out), 0.001), max(float(out), 0.001), 1.0 if out > 0.02 else 0.001)),
			balloon: dict(turn=(3 * wave(t, 1, 0.1), 4 * wave(t, 1, 0.35), 0), move=(0, 0, 0.05 * wave(t, 1)))
		}
	b.clip('Idle_A', 3, lambda t: pose(t, False))
	b.clip('Work', 3, lambda t: pose(t, True))


@building()
def giantmould(b):
	"""Their giants: a mould twice as high as a man, in two halves. One swings open, and there he stands, still red from the pouring"""
	w = Works(b, [((0, -0.2, 1.4), 1.2, 0.7)])
	w.footing(1.48, 0.14, 71, 0.5)
	lime = limed('#9a8c82', '#736660', fallen='#54453f', worn=0.8)

	@stuff
	def burnt_lime(t):
		"""Lime on clay, burnt by all who were poured in it: black round the hollow, and from the funnel down"""
		lime(t)
		x, z = t.at[:, 0], t.at[:, 2]
		rough = (t.clouds((0.22, 0.22, 0.6), 31, 3, 'at') - 0.5) * 0.9
		t.lay(SOOTED, span(z + rough * 1.3, 2.35, 3.35) * 0.78)
		t.lay('#4a3530', span(np.hypot(x / 1.15, (z - 1.5) / 1.6) + rough * 0.6, 1.05, 0.55) * 0.75)
	chalk = over(burnt_lime(), 'plaster')
	# the standing half: a block hollowed out to a giant's form
	outline = [(-0.34, 0.16), (-0.42, 0.90), (-0.72, 0.95), (-0.92, 1.35), (-0.86, 2.05), (-0.56, 2.42), (-0.28, 2.50), (-0.30, 2.74), (0, 2.86), (0.30, 2.74), (0.28, 2.50), (0.56, 2.42), (0.86, 2.05), (0.92, 1.35), (0.72, 0.95), (0.42, 0.90), (0.34, 0.16)]
	half = box(2.30, 0.95, 3.15, 0.10, 2).roughened(0.04, 0.5, 3)
	hollow = cut_out(outline, 0.90)
	b.put(split(half.moved(0, 0.62, 0.10).cut(hollow.moved(0, 0.24, 0.06))), chalk)
	# the giant in it
	hide = cooling()
	giant = [
		boulder(1.24, 0.74, 1.02, 3, 8, 2, 0.0).moved(0, 0.34, 1.50), boulder(0.86, 0.60, 0.62, 5, 8, 1, 0.0).moved(0, 0.36, 0.96),
		boulder(0.56, 0.60, 0.66, 7, 5, 2, 0.0).moved(0, 0.14, 2.20)
	]
	for side in (-1, 1):
		arm = [(side * 0.72, 0.28, 2.05), (side * 0.86, 0.16, 1.55), (side * 0.74, -0.06, 1.05)]
		giant.append(tube(arm, [0.24, 0.20, 0.25], 10, 3).roughened(0.03, 0.2))
		giant.append(boulder(0.46, 0.46, 0.42, 9 + side, 6, 2, 0.0).moved(side * 0.72, -0.08, 0.72))
		giant.append(tube([(side * 0.24, 0.34, 1.10), (side * 0.32, 0.22, 0.62), (side * 0.32, 0.18, 0.12)], [0.28, 0.24, 0.30], 10, 3).roughened(0.03, 0.2))
		# (his shoulder's plate is on already)
		plate = lathe([(0.34, -0.12), (0.36, 0.0), (0.28, 0.20), (0.10, 0.31), (0, 0.33)], 12, smooth=1)
		b.put(plate.turned(y=side * 34, x=14).moved(side * 0.70, 0.20, 2.02), glazed(teeth=((0.06, 0.20, 0.20),), lines=((0.03, 0.03), (0.24, 0.02)), gold=1.0, shine=True))
	b.put(giant, hide, fine=1.1)

	Mask(0.58, 0.56, 0.55, chin=0.70).put(b, at((0, -0.10, 2.68), x=-6), fine=1.4)
	b.point('ember1', (0, 0.0, 2.2))
	b.point('light1', (0, -0.7, 1.6))
	# iron round it, and the wedges that hold it shut
	for up in (0.72, 1.72, 2.72):
		b.put(box(0.10, 1.02, 0.15, 0.02).moved(1.18, 0.62, up), w.iron)
		b.put(box(0.10, 1.02, 0.15, 0.02).moved(-1.18, 0.62, up), w.iron)
		b.put(box(2.42, 0.10, 0.15, 0.02).moved(0, 1.12, up), w.iron)
		b.many([ball(0.06, 6, 4)], w.iron, [at((side * 1.24, 0.30 + i * 0.32, up + 0.075)) for side in (-1, 1) for i in range(3)])
	# the swinging half, on hinges at the left: its inside has him the other way round
	hinge = b.joint('hinge', (-1.18, 0.10, 0.0))
	door = split(box(2.16, 0.42, 3.00, 0.08, 2).roughened(0.03, 0.5, 5).cut(hollow.scaled(0.96, 0.5, 0.96).moved(0, 0.22, -0.02)))
	swung = at((-1.18, 0.10, 0.16), z=-104) @ at((1.12, -0.22, 0))
	b.put(door.placed(swung), chalk, on=hinge)
	b.put(split(cut_out(outline, 0.03)).scaled(-0.95, 1, 0.95).turned(z=180).placed(swung @ at((0, 0.01, -0.02))), cooling(0.6), on=hinge)
	for up in (0.62, 1.60, 2.55):
		b.put(box(2.24, 0.10, 0.15, 0.02).placed(swung @ at((0, -0.24, up))), w.iron, on=hinge)
		b.put(tube([(-1.20, 0.10, up + 0.06), (-1.20, 0.10, up + 0.40)], 0.09, 8, 0), w.iron)
		b.put(box(0.10, 0.50, 0.15, 0.02).placed(swung @ at((1.08, -0.02, up))), w.iron, on=hinge)
	b.put(box(0.44, 0.10, 0.30, 0.03).placed(swung @ at((0.0, -0.30, 1.52))), w.gilt, on=hinge)
	# above: the funnel it is poured by, its two flues, as he will have on his back
	b.put(pot([(0.16, 0), (0.20, 0.16), (0.46, 0.44), (0.52, 0.56)], 12, 0.06, 1).moved(0, 0.60, 3.20), w.iron)
	b.put(pool(0.44).moved(0, 0.60, 3.63), molten(reach=0.44))
	for i, side in enumerate((-1, 1)):
		flue = Chimney((side * 0.76, 0.78, 3.15), 1.35, 0.36, (side * 0.22, 0.10), 8).built(b, w.brick, w.iron, w.ware, 14 + i, 1)
		b.point('smoke%d' % (i + 1), flue.tip)
	b.point('ember2', (0, 0.60, 3.75))
	b.point('fire1', (0.5, 0.3, 3.35))
	# a stair of brick behind for whoever pours, the owner's cloth on the block's shoulders
	for i in range(6):
		b.put(stone(0.44, 0.34, 0.45 + i * 0.44, 80 + i, 0.04, 0.05).moved(1.38 - i * 0.02, -0.16 + i * 0.29, 0.0), w.lump if i % 2 else w.block)
	for side in (-1, 1):
		shoulder = draped([(1.20, 2.75), (1.16, 3.22), (0.90, 3.34), (0.30, 3.34), (0.08, 3.20), (0.05, 2.62)], 0.60, 6, 14, 3, 0.04, 0.035)
		b.put(shoulder.moved(side * 0.78, 0, 0), owners([(0, 0.92, 0.46), (0, 1.62, 0.40)], 0.12, 2.0), team=True)
	# clay that waits, a tub of slip, the tools
	b.put(boulder(0.72, 0.56, 0.48, 3, 4, 2).moved(0.98, -0.98, 0.10), clay_wet())
	b.put(boulder(0.44, 0.40, 0.34, 6, 4, 1).moved(1.28, -0.62, 0.10), clay_wet())
	b.put(tube([(0.74, -0.74, 0.10), (1.06, -0.30, 1.35)], 0.035, 6, 0), w.pole)
	b.put(tube([(1.02, -0.36, 1.18), (1.10, -0.24, 1.52)], [0.09, 0.08], 6, 0), w.iron)
	mouth(b, at((0.0, 1.14, 0.10), z=180), 0.52, 0.62, 0.22, w.lump, 7, 15, 0.9, 3, w.iron, thick=0.15)
	b.point('door', (0, -1.4, 0.1))

	def pose(t, shuts):
		# (almost to, held there while he takes his form, and open again: his fist and the clay in the yard are just clear of it)
		held = float(span(math.sin(t * math.pi), 0.30, 0.90))
		return {hinge: dict(turn=(0, 0, shuts * held + 1.2 * wave(t, 1)))}
	b.clip('Idle_A', 4, lambda t: pose(t, 0))
	b.clip('Work', 5, lambda t: pose(t, 60))


@building()
def slagspout(b):
	"""Their tower: a flue that learnt to spit. Its neck of stacked brick bends, a glazed dragon's head on it looks down"""
	w = Works(b, [((0, -0.75, 5.0), 0.9, 0.9), ((0, -0.95, 0.5), 0.5, 0.9)])
	w.footing(0.98, 0.14, 81, 0.35)
	# its neck: drums of brick, each turned and shifted a little on the last
	neck = curve([(0.0, 0.02, 0.10), (0.05, 0.28, 1.2), (-0.05, 0.50, 2.4), (0.03, 0.30, 3.5), (0.0, -0.14, 4.5)], 2)
	ways = unit(np.gradient(neck, axis=0))
	for i, (spot, way) in enumerate(zip(neck[:-1], ways[:-1])):
		tall = float(np.linalg.norm(neck[i + 1] - spot)) + 0.06
		wide = 0.62 - 0.033 * i
		drum = lathe([(wide * 0.98, -0.02), (wide * 1.04, tall * 0.2), (wide * 0.92, tall * 0.88), (wide * 1.0, tall)], 8).turned(z=22.5 + i * 9)
		b.put(drum.roughened(0.025, 0.3, i).aimed(way).to(spot), w.brick if i % 3 else w.pale)
		if i:
			collar = lathe([(wide * 1.00, -0.06), (wide * 1.12, -0.04), (wide * 1.12, 0.05), (wide * 1.00, 0.07)], 12)
			b.put(collar.aimed(way).to(spot), w.iron if i % 2 else w.gilt)
			if i % 2 == 0:
				# spines down its back: broken tile
				b.put(shard(0.34, 0.46, 0.5, i, 0.07, 3, 2).turned(z=180, x=0).turned(x=-24).aimed(way).to(spot + np.array((0, wide * 0.98, 0.0))), w.shards)
	# four feet of brick that hold it to the ground, a fire in the first
	for turn in (45, 135, 225, 315):
		foot = Storey((0, 0, 0), (0.44, 0.50, 1.10), 0.45, 0)
		place = at((0, 0.12, 0.05), z=turn) @ at((0, -0.62, 0))
		b.put(box(0.42, 0.62, 1.15, 0).finer(1).bent(lambda p: p * (1, 1, 1) + np.stack([0 * p[:, 0], 0.34 * p[:, 2] / 1.15 + 0 * p[:, 1], 0 * p[:, 2]], -1)).roughened(0.03, 0.3, turn).placed(place), w.brick)
		b.put(stone(0.50, 0.40, 0.26, turn, 0.04, 0.1).placed(place @ at((0, -0.20, -0.02))), w.block)
	mouth(b, at((0, -0.42, 0.12)), 0.42, 0.62, 0.36, w.lump, 7, 4, 1.0, 3, w.iron, thick=0.14)
	# the owner's cloth, a collar under its jaw, and a long pennant down its back
	throat = neck[-2]

	def frilled(angle, share):
		return 1 + (0.15 * np.sin(angle * 7) + 0.06 * np.sin(angle * 3 + 2)) * span(share, 0.8, 0.0)
	b.put(lathe([(0.92, -0.56), (0.72, -0.24), (0.50, 0.06), (0.44, 0.14)], 22, frilled, 2, crease=70).turned(z=90).turned(x=14).to(throat), owners([(q, 0.42, 0.34) for q in np.linspace(0.4, 3.9, 6)], smoke=(throat[2] - 0.30, throat[2] + 0.22)), team=True)
	hung(b, 'pennant', at((0.0, 0.96, 3.36), x=9) @ at(z=180), 0.52, 1.5, owners([(0, 0.46, 0.40)], 0.12, 1.12))
	# the head
	head = b.joint('head', (0.0, -0.06, 4.55))
	jaw = b.joint('jaw', (0.0, 0.02, 4.72), head)
	at_head = np.array((0.0, -0.10, 4.62))

	def snout(angle, share):
		return 1 + 0.10 * np.cos(angle * 2) - 0.16 * span(share, 0.35, 0.75)
	skull = tube([(0, 0.42, 0.30), (0, 0.10, 0.46), (0, -0.40, 0.36), (0, -0.86, 0.26), (0, -1.02, 0.24)], [0.20, 0.44, 0.37, 0.27, 0.17], 14, 4, 0.72, form=snout)
	scale_ = glazed(gold=1.2, shine=True)
	b.put(skull.to(at_head), scale_, on=head, fine=1.6)
	b.put(tube([(0, -0.02, 0.06), (0, -0.42, 0.02), (0, -0.82, 0.02), (0, -0.92, 0.04)], [0.34, 0.31, 0.23, 0.12], 12, 3, 0.36).turned(x=20, about=(0, 0.02, 0.10)).to(at_head), scale_, on=jaw, fine=1.4)
	gullet = tube([(0, 0.10, 0.18), (0, -0.30, 0.13), (0, -0.62, 0.10)], [0.28, 0.25, 0.16], 10, 3, 0.5)
	b.put(gullet.to(at_head), molten(), on=head)
	for side in (-1, 1):
		# brows, eyes, nostrils, horns, teeth
		brow = tube([(side * 0.36, 0.10, 0.62), (side * 0.30, -0.24, 0.62), (side * 0.13, -0.52, 0.50)], [0.07, 0.10, 0.04], 7, 3, 0.6)
		b.put(brow.to(at_head), glazed(OXIDE, gold=0.0, shine=True), on=head)
		b.put(ball(0.105, 9, 6).scaled(0.7, 1.3, 0.8).moved(side * 0.31, -0.22, 0.50).to(at_head), molten(), on=head)
		b.put(ball(0.055, 7, 5).moved(side * 0.10, -0.98, 0.36).to(at_head), w.iron, on=head)
		form, long = horn([(side * 0.24, 0.16, 0.66), (side * 0.42, 0.52, 0.86), (side * 0.50, 0.86, 1.18), (side * 0.40, 1.02, 1.56)], 0.13, 8, 4)
		b.put(form.to(at_head), horned(long), on=head)
		form, long = horn([(side * 0.34, 0.12, 0.30), (side * 0.62, 0.30, 0.34), (side * 0.82, 0.56, 0.52)], 0.09, 7, 3)
		b.put(form.to(at_head), horned(long), on=head)
		for i, (y, size) in enumerate(((-0.88, 0.75), (-0.70, 0.5), (-0.54, 0.6), (-0.36, 0.45))):
			b.put(fang(0.28).scaled(size).moved(side * (0.13 + 0.05 * i), y, 0.20).to(at_head), tooth(), on=head)
			low = fang(0.22).scaled(size).turned(x=180).moved(side * (0.10 + 0.05 * i), y + 0.10, -0.02)
			b.put(low.turned(x=20, about=(0, 0.02, 0.10)).to(at_head), tooth(), on=jaw)
	b.point('launch', (0.0, -0.95, 4.66), on=head)
	b.point('light1', (0.0, -1.1, 4.5), on=head)
	b.point('smoke1', (0.0, -0.75, 4.95), on=head)
	b.point('fire1', (0.0, 0.4, 3.9))
	b.point('ember1', (0, -0.9, 0.5))
	w.ware_on([(0.74, -0.72, 0.14), (-0.76, -0.70, 0.14)], 1, 0.6)
	b.put(boulder(0.50, 0.44, 0.34, 3, 6).roughened(0.04, 0.14).moved(0.72, 0.72, 0.08), slag(hot=0.8))

	def pose(t):
		breath = wave(t, 1)
		return {head: dict(turn=(3 * breath, 0, 7 * wave(t, 1, 0.3))), jaw: dict(turn=(4 * breath, 0, 0)), **b.waving(t, 7, 2)}

	def spits(t):
		back = float(span(np.float64(t), 0.0, 0.18) * span(np.float64(t), 0.34, 0.22))
		out = float(span(np.float64(t), 0.24, 0.34) * span(np.float64(t), 1.0, 0.45))
		return {
			head: dict(turn=(-20 * back + 12 * out, 0, 0), move=(0, 0.14 * back - 0.16 * out, 0), grow=1 + 0.10 * back),
			jaw: dict(turn=(-6 * back + 26 * out, 0, 0)), **b.waving(t, 7, 1)
		}
	b.clip('Idle_A', 3, pose)
	b.clip('Attack', 1.0, spits, 20)


@building()
def bellows(b):
	"""Theirs alone: the lung. A wedge of hide and boards that breathes, a beam that works it; what stands near burns hotter"""
	w = Works(b, [((0, -0.95, 0.5), 0.8, 1.0)])
	w.footing(0.98, 0.14, 91, 0.3)
	hinge = np.array((0.0, -0.52, 0.78))
	rest = 40.0
	folds = 5
	joints = []
	for i in range(folds + 1):
		joints.append(b.joint('fold%d' % i, hinge))

	def outline(share):
		"""Round the board from the hinge's right side to its left"""
		line = np.array([(0.14, -0.02), (0.52, 0.36), (0.70, 0.86), (0.58, 1.28), (0.22, 1.46), (-0.22, 1.46), (-0.58, 1.28), (-0.70, 0.86), (-0.52, 0.36), (-0.14, -0.02)])
		along = np.linspace(0, 1, len(line))
		return np.interp(share, along, line[:, 0]), np.interp(share, along, line[:, 1])

	def lifted(x, y, angle):
		"""A place on the board when it stands open by `angle` degrees"""
		a = np.radians(angle)
		return np.stack([x + hinge[0], y * np.cos(a) + hinge[1], y * np.sin(a) + hinge[2]], -1)

	def gathered(u, v):
		x, y = outline(u)
		fold = np.abs(((v * folds) % 1) - 0.5) * 2
		pull = 1 - 0.20 * (1 - fold)
		return lifted(x * pull, 0.06 + (y - 0.06) * pull, 1.5 + v * (rest - 3))

	def by_fold(points):
		"""Which fold's joint moves each point, by how far open it stands there"""
		away = points - hinge
		share = np.clip(np.degrees(np.arctan2(away[:, 2], np.maximum(away[:, 1], 1e-3))) / rest, 0, 1) * folds
		low = np.minimum(share.astype(int), folds - 1)
		part = share - low
		return {name: np.where(low == i, 1 - part, 0) + np.where(low == i - 1, part, 0) for i, name in enumerate(joints)}
	b.put(sheet(gathered, 22, folds * 2, 0.03, crease=30), tanned('#6e5044', worn=1.0), on=by_fold, fine=1.2)

	def board(angle, thick, bigger=1.0):
		share = np.linspace(0, 1, 28)
		x, y = outline(share)
		face = cut_out(np.stack([x * bigger, y * bigger], -1), thick, 0.02).turned(x=90)
		return face.scaled(1, -1, 1).turned(x=angle).to(hinge)
	b.put(board(0, 0.11, 1.06).moved(z=-0.05), w.timber)
	b.put(board(rest, 0.11, 1.06).moved(0, -0.02, 0.05), w.timber, on=joints[-1])
	# the owner's cloth nailed over the upper board
	cover = board(rest, 0.05, 0.94).moved(0, -0.045, 0.125)
	b.put(cover, owners(crown=(0.0, 0.10, 0.92)), team=True, on=joints[-1])
	top = lambda y, up=0.16: tuple(lifted(np.float64(0), np.float64(y), rest) + np.array((0, -0.5, 0.866)) * up)
	for y in (0.50, 1.20):
		half = 0.60 if y < 1 else 0.66
		middle = np.array(top(y, 0.13))
		b.put(tube([middle - (half, 0, 0), middle + (half, 0, 0)], 0.055, 6, 0), w.iron, on=joints[-1])
	# the frame it lies in
	for x in (-0.62, 0.62):
		b.put(tube([(x, 0.05, 0.0), (x, 0.05, 0.72)], 0.10, 7, 0), w.pole)
		b.put(tube([(x * 0.9, 0.82, 0.0), (x * 0.9, 0.82, 0.72)], 0.10, 7, 0), w.pole)
	b.put([box(1.55, 0.16, 0.16, 0.03).moved(0, y, 0.58) for y in (0.05, 0.82)], w.timber)
	# the beam that works it: a post to either side, a rocker, a stone on its far end
	pivot = (0.0, -0.36, 3.32)
	for x in (-0.80, 0.80):
		b.put(tube([(x, -0.30, 0.0), (x * 0.96, -0.36, 2.4), (x * 0.90, -0.36, 3.46)], [0.13, 0.11, 0.11], 8, 2), w.pole)
		hooped(b, at((x * 0.94, -0.36, 0)), 0.12, 2.86, w.iron, 0.12, 8)
	b.put(tube([(-0.86, -0.36, 3.32), (0.86, -0.36, 3.32)], 0.075, 8, 0), w.iron)
	beam = b.joint('beam', pivot)
	b.put(box(1.85, 0.24, 0.24, 0.04).finer(1).roughened(0.02, 0.3).turned(z=90).moved(0, -0.14, 3.22), w.timber, on=beam)
	pull = np.array(top(1.20, 0.18))
	b.joint('rod', (0, pull[1], 3.30), beam)
	b.put(chain([(0, pull[1], 3.28), (0, pull[1], pull[2])], 0.17, 0.030, sides=4), w.iron, on='rod')
	b.put(stone(0.52, 0.40, 0.44, 9, 0.05, 0.10).moved(0, -0.88, 3.40), w.block, on=beam)
	for y in (-0.98, -0.78):
		b.put(box(0.58, 0.07, 0.74, 0.015).moved(0, y, 3.15), w.iron, on=beam)
	# the nozzle, and the fire it feeds
	b.put(tube([(0, -0.42, 0.78), (0, -0.62, 0.70), (0, -0.76, 0.52)], [0.17, 0.11, 0.08], 10, 3), w.iron)
	b.put(lathe([(0.24, 0), (0.36, 0.10), (0.38, 0.36), (0.44, 0.42), (0.36, 0.42), (0.30, 0.30)], 14).moved(0, -0.90, 0.02), w.block)
	b.put(boulder(0.62, 0.62, 0.34, 5, 2, 1, 0.4).roughened(0.05, 0.14).moved(0, -0.90, 0.26), coals(0.8, 0.12), fine=1.3)
	b.point('ember1', (0, -0.90, 0.60))
	b.point('light1', (0, -1.0, 0.9))
	b.point('fire1', (0.0, 0.5, 1.7))
	b.point('smoke1', (0, -0.9, 0.9))
	w.ware_on([(0.76, -0.70, 0.14), (-0.78, -0.66, 0.14)], 3, 0.6)
	b.put([brick_.moved(0.70, -0.40, 0.14) for brick_ in bricks_piled(2, 2, 5)], w.lump)

	def pose(t, deep):
		breath = deep * (0.5 + 0.5 * wave(t, 1, 0.25)) - deep * 0.35
		poses = {name: dict(turn=(-breath * i / folds, 0, 0)) for i, name in enumerate(joints)}
		rise = -math.sin(math.radians(breath)) * 1.20
		tilt = math.degrees(math.asin(max(-0.9, min(0.9, rise / (pull[1] - pivot[1])))))
		poses[beam] = dict(turn=(tilt, 0, 0))
		poses['rod'] = dict(turn=(-tilt, 0, 0))
		return poses
	b.clip('Idle_A', 3, lambda t: pose(t, 14), 32)
	b.clip('Work', 1.2, lambda t: pose(t, 20), 24)
