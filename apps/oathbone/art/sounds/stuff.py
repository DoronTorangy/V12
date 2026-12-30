"""
What things are made of, out of recordings: wood, iron, stone, glass, flesh, cloth, water, fire, wind, thunder, horns, skins, throats.

Each is one thing happening once, asked for by how low, how large and how long. Which recording, and which stretch of it, the dice say, so
that no two are the same; it comes out as loud as its kind always is, so that a recipe can set one against the other. The numbers are those
of the recordings (`raw.py`).
"""
import numpy as np

from matter import thump
from raw import hit, pitched, stretch, swept
from recorded import (
	BIG_BOOM, BONE_DRAGGED, BONES_BROKEN, BRICK_SLEDGE, bright, BROKEN_POLES, CELERY, CHAIN, CLASH, COW_DYING, COW_SCREAM, DEBRIS, DOG_BY_ITS_FOOD,
	dull, DYING_BREATHS, firm, FLASHBANG, GOO, GRAVEL, GREAT_BOW, GRUNTS, KATANA, KICKS, LEEK, LONGBOW, MELON_STABS, METAL_BLOWS, NUTSHELLS, PAIN,
	PLATE, PLATES, PLYWOOD, POT, RIPPED_RAG, ROCKSLIDE, SATIN_WINGS, SHAKEN_SHIRT, SIZZLE, SPLASH, SPLASHES, TORN_CLOTH, TUBE, WINDOW, WINDOWS,
	WINGS, WOOD_IN_HALL
)
from synth import both, curve, eased, fading, highs, lay, length, loudness, lows, mixed, RATE, steps, swell, through

BIG_SPLASH = 442773
FLAG = 870601
KNOCKS = 397620
SNAPS = 494071
SNAPS_IN_WOOD = 150203
ANVIL = 321889
ROCKS = 438684
PANE = 221528
SMALL_PANE = 202093
DOOR_CREAK = 346267
SHIP_CREAK = 59160
LEATHER = 559079
SPARKS = 415962
BUBBLES = 529383
FEW_BUBBLES = 539823
DEEP_BUBBLES = 173439
WAVES_ON_ROCKS = 376801
PORT_WAVES = 411509
CAMP_FIRE = 637523
FIRE_ROAR = 386560
GAS_FIRE = 181578
FIRE_LIT = 186374
FIRE_GOES_BY = 761330
FIRE_FLARES = 244926
GRASS_WIND = 139337
HOWLING = 69512
THUNDER_NEAR = 840628
THUNDER_CRACK = 534023
THUNDER_DRY = 567945
EARTH = 217657
CONCH = 78974
BATTLE_HORN = 392180
ALPINE_HORN = 507468
FOG_HORN = 507472
FAR_FOG_HORN = 507471
SMALL_BOWL = 76888
WINE_GLASS = 193823
SPOON_GLASS = 206066
KAYAGEUM = 24551
HARP = 127160
TAIKO = 261468
FRAME_DRUM = 169605
BENDIR = 696751
CROWD_AH = 764330
CROWD_OOH = 763894
STICKS = 837032
FAST_BREATH = 554907
GHOST = 194628
GROWL = 481642
PIGS = 257858
ICE = 168712


def one(dice, places):
	return places[dice.integers(len(places))]


def told(sound, loud):
	"""As loud as its kind is (LUFS of its loudest 0.4 s)"""
	return sound * 10 ** ((loud - loudness(sound)) / 20)


def fitted(sound, seconds):
	"""Just so long: cut, or nothing after it"""
	size = steps(seconds)
	return sound[:size] if len(sound) >= size else np.concatenate([sound, np.zeros(size - len(sound))])


def turned(asked, was, much=0.4, least=0.5, most=1.7):
	"""How much faster to play what sounds at `was` when `asked` is wanted: only part of the way, for a thing played far off its pitch is a toy"""
	return float(np.clip((asked / was) ** much, least, most))


def lasting(dice, name, first, last, seconds, pitch=1.0, wide=False):
	"""So many seconds of something that goes on (a fire, a wind), from anywhere between two seconds of a recording; longer than that, over again"""
	there = (last - first) / pitch
	if seconds <= there - 0.1:
		part = pitched(stretch(name, dice.uniform(first, last - seconds * pitch), seconds * pitch + 0.01, wide), pitch)
		return part[:steps(seconds)]
	seam = min(3.0, there * 0.25)
	whole = pitched(stretch(name, first, last - first, wide), pitch)
	out = np.zeros((steps(seconds) + len(whole),) + whole.shape[1:])
	at = 0
	while at < steps(seconds):
		lay(out, eased(whole, seam if at else 0.002, seam), at / RATE)
		at += len(whole) - steps(seam)
	return out[:steps(seconds)]


# ---- hard things

def crack(dice, middle=1800, seconds=0.05):
	"""Wood giving way: one snap, or a few on each other's heels"""
	places = ((SNAPS, 0.45), (SNAPS, 0.65), (SNAPS, 1.0), (SNAPS, 1.69), (SNAPS_IN_WOOD, 19.0), (SNAPS_IN_WOOD, 21.0), (BONES_BROKEN, 1.02))
	snaps = [(hit(*one(dice, places), 0.16, 0.7, turned(middle, 2400) * dice.uniform(0.9, 1.1)), 0.03 * i, 0.8**i) for i in range(1 + int(seconds / 0.05))]
	return told(mixed(*snaps), -21)


def blade(dice, hz=1900, half=0.09, seconds=0.7, bright_=1.0):
	"""Steel that rings, and is held"""
	ring = bright(hit(CLASH, one(dice, (1.55, 16.1, 30.88, 35.5, 36.9)), seconds, 0.5, turned(hz, 2600)), 600)
	return told(ring * fading(length(ring), half * 1.6), -14)


def shell(dice, size=1.0):
	"""A thick shell knocked: hard, hollow, short"""
	pitch = 0.68 / size ** 0.5 * dice.uniform(0.92, 1.08)
	return told(firm(mixed(
		(hit(NUTSHELLS, one(dice, (90.25, 98.85, 88.6, 87.85)), 0.26, 0.6, pitch), 0, 1.0),
		(hit(WOOD_IN_HALL, one(dice, (4.03, 8.34)), 0.2, 0.7, 1.3 / size ** 0.5), 0, 0.4)
	), 1.6), -18)


def clay(dice, size=1.0, breaks=0.5):
	"""Fired clay struck: dull and dry; when it `breaks`, pieces of it after"""
	pot = one(dice, ((PLATES, 0.05), (POT, 0.72), (PLATES, 0.81), (PLATE, 0.0)))
	knock = hit(*pot, 0.16 + 0.5 * breaks, 0.7, 0.62 / size ** 0.4 * dice.uniform(0.94, 1.06))
	return told(mixed((dull(knock, 5200), 0, 0.9), (hit(BRICK_SLEDGE, one(dice, (0.95, 3.02, 5.0)), 0.12, 0.6, 1 / size ** 0.3), 0, 0.6)), -18)


def glass(dice, seconds=1.0, count=26, low=2000):
	"""Glass breaking: the snap, then the pieces"""
	place, long = one(dice, (((WINDOW, 0.26), 1.3), ((WINDOWS, 0.0), 1.8), ((PANE, 0.3), 1.0), ((SMALL_PANE, 0.3), 1.0)))
	return told(hit(*place, min(long, seconds + 0.3), 0.6, turned(low, 2000, 0.3) * dice.uniform(0.92, 1.06)), -11)


def wood(dice, hz=280, half=0.025, seconds=0.3):
	"""Timber knocked"""
	place = one(dice, (
		(WOOD_IN_HALL, 0.22), (WOOD_IN_HALL, 3.52), (WOOD_IN_HALL, 4.03), (WOOD_IN_HALL, 8.34), (KNOCKS, 4.42), (KNOCKS, 17.3), (KNOCKS, 21.68),
		(KNOCKS, 36.2), (KNOCKS, 40.22), (KNOCKS, 44.24)
	))
	knock = hit(*place, seconds, 0.6, turned(hz, 260, 0.5) * dice.uniform(0.95, 1.05))
	return told(knock * fading(length(knock), max(half * 2.4, 0.03)), -19)


def splinters(dice, seconds=0.5, count=14):
	"""Timber breaking: the long crack of the grain, and what flies off it"""
	place = one(dice, ((BROKEN_POLES, 36.75), (BROKEN_POLES, 28.7), (PLYWOOD, 10.1), (PLYWOOD, 5.98), (PLYWOOD, 12.83), (PLYWOOD, 13.38), (SNAPS_IN_WOOD, 26.3)))
	return told(hit(*place, seconds + 0.3, 0.6, dice.uniform(0.78, 1.0)), -17)


def iron(dice, hz=420, half=0.35, seconds=1.6):
	"""Heavy iron struck: rough, and as long as it is heavy"""
	blow = hit(METAL_BLOWS, one(dice, (13.78, 23.46, 33.7, 35.86, 6.08, 11.04, 26.8)), min(seconds, 1.8), 0.7, turned(hz, 300, 0.35, 0.45))
	layers = [(blow * fading(length(blow), max(half, 0.05)), 0, 1.0)]
	if half > 0.1:
		ring = hit(ANVIL, one(dice, (2.52, 14.4, 23.74)), 1.2, 0.8, turned(hz * 7, 2960, 0.8, 0.22, 1.2))
		layers.append((ring * fading(length(ring), half), 0, 0.22))
	return told(fitted(mixed(*layers), seconds), -14)


def stone(dice, size=1.0):
	"""A stone knocked on another"""
	place = one(dice, ((BRICK_SLEDGE, 0.95), (BRICK_SLEDGE, 3.02), (BRICK_SLEDGE, 5.0), (ROCKSLIDE, 2.66), (ROCKSLIDE, 10.88), (ROCKSLIDE, 12.33), (ROCKSLIDE, 14.47)))
	return told(hit(*place, 0.16 + 0.05 * size, 0.6, 1 / size ** 0.4 * dice.uniform(0.9, 1.1)), -19)


def rubble(dice, seconds=1.2, size=1.0, dense=26):
	"""Stones and bricks coming down over one another: large, or no more than gravel"""
	large = ((DEBRIS, 0.1), (DEBRIS, 0.6), (DEBRIS, 1.2), (ROCKS, 7.8), (ROCKS, 12.3), (ROCKS, 24.5))
	small = ((GRAVEL, 0.4), (GRAVEL, 2.3), (GRAVEL, 7.1), (GRAVEL, 9.6), (GRAVEL, 11.3))
	pitch = (1 if size > 0.9 else 0.8) / size ** 0.35 * dice.uniform(0.92, 1.08)
	falling = swept(*one(dice, large if size > 0.9 else small), min((seconds + 0.3) * pitch, 3.6), pitch, 0.006, 0.05)
	long = length(falling)
	layers = [(falling * curve(long, ((0, 0.7), (long * 0.12, 1), (long, 0)), 1.3), 0, 1.0)]
	if size > 1.2:
		layers.append((hit(ROCKSLIDE, 7.85, 1.3, 0.6, pitch), 0, 0.6))
	return told(mixed(*layers), -17)


def chain(dice, seconds=0.5, count=16):
	"""Links running over each other"""
	at = one(dice, (2.5, 3.66, 7.1, 8.6, 14.5)) if seconds < 1.5 else 2.5
	return told(firm(dull(swept(CHAIN, at, seconds + 0.2, dice.uniform(0.6, 0.72), 0.004, 0.15), 3500), 2), -14)


# ---- soft things

def flesh(dice, wet=0.5):
	"""A blow on a body: dull, no ring, and what is wet in it"""
	return told(firm(mixed(
		(hit(KICKS, one(dice, (0.5, 2.5, 6.5, 8.5)), 0.24), 0, 0.9),
		(hit(MELON_STABS, one(dice, (3.6, 4.94, 14.15, 4.31)), 0.2), 0, 0.5),
		(bright(hit(GOO, one(dice, (38.6, 37.06, 5.2, 22.58)), 0.3, 0.6), 200), 0.01, 0.7 * wet)
	), 1.8), -13)


def silk(dice, seconds=0.3, high=5200):
	"""Cloth torn"""
	place = one(dice, ((TORN_CLOTH, 0.4), (TORN_CLOTH, 2.0), (TORN_CLOTH, 3.85))) if seconds < 0.45 else one(dice, ((RIPPED_RAG, 0.4), (RIPPED_RAG, 2.2)))
	return told(swept(*place, seconds, turned(high, 5000, 0.3), 0.004, 0.08), -15)


def flap(dice, seconds=0.35, low=320):
	"""Cloth or a wing taking the air"""
	place = one(dice, (
		(SHAKEN_SHIRT, 3.62), (SHAKEN_SHIRT, 12.0), (SHAKEN_SHIRT, 23.6), (SHAKEN_SHIRT, 31.27), (SHAKEN_SHIRT, 36.2), (WINGS, 34.05), (WINGS, 25.5),
		(SATIN_WINGS, 1.0), (SATIN_WINGS, 1.75), (SATIN_WINGS, 2.28), (FLAG, 0.5), (FLAG, 3.5)
	))
	pitch = turned(low, 420, 0.4)
	return told(bright(swept(*place, seconds * pitch, pitch, seconds * 0.15, seconds * 0.4), 70), -18)


def whoosh(dice, seconds=0.35, low=420, high=1900, peak=0.45, wide=1.3):
	"""Something going by fast"""
	place = one(dice, ((TUBE, 0.0), (TUBE, 0.5), (TUBE, 1.0)) if high < 2000 else ((KATANA, 0.45), (KATANA, 18.97), (KATANA, 2.5), (KATANA, 5.47)))
	pitch = float(np.clip(0.36 / seconds, 0.4, 1.7))
	air = swept(*place, 0.36, pitch, 0.02, 0.1)
	return told(bright(air, 60 if high < 2000 else 350), -15)


def rope(dice, seconds=0.8, hz=95):
	"""Rope, hide or old wood taking a strain"""
	dry = (
		(DOOR_CREAK, 2.6), (DOOR_CREAK, 16.0), (DOOR_CREAK, 18.9), (DOOR_CREAK, 32.1), (DOOR_CREAK, 33.9),
		(SHIP_CREAK, 56.1), (SHIP_CREAK, 58.5), (SHIP_CREAK, 60.8)
	)
	place = one(dice, dry) if seconds > 0.3 or hz < 100 else one(dice, ((LEATHER, 0.73), (LEATHER, 1.14), (LEATHER, 10.96), (LEATHER, 14.51)))
	pitch = turned(hz, 95, 0.4, 0.45, 1.5)
	return told(swept(*place, min(seconds * pitch, 3.2), pitch, 0.02, min(0.25, seconds * 0.4)), -21)


# ---- strings, skins, horns, small bells

def string(dice, hz=220, seconds=1.0, half=0.2, bright_=0.75, at=0.22):
	"""A string plucked"""
	name, tone = (KAYAGEUM, 110) if hz < 420 else (HARP, 776)
	pluck = hit(name, 0.0, min(seconds * hz / tone, 4.5), 0.4, hz / tone)
	return told(eased(pluck * fading(length(pluck), half * 1.8), 0.0008, 0.05), -16)


def twang(dice, hz=120, seconds=0.3):
	"""A bowstring let go"""
	return told(mixed(
		(hit(LONGBOW, one(dice, (0.4, 11.0, 22.9, 32.3)), seconds, 0.6, dice.uniform(0.9, 1.05)), 0, 1.0),
		(hit(GREAT_BOW, one(dice, (13.35, 38.6, 41.86)), seconds, 0.6, turned(hz, 110)), 0, 0.7)
	), -16)


def drum(dice, hz=72, seconds=1.1, tight=0.35, slap=0.4):
	"""A skin struck"""
	name, at, tone = one(dice, ((TAIKO, 4.8, 91), (TAIKO, 13.46, 91), (TAIKO, 18.36, 91), (FRAME_DRUM, 1.4, 84), (FRAME_DRUM, 38.16, 84)) if hz < 95 else (
		(BENDIR, 37.1, 126), (BENDIR, 43.12, 126), (BENDIR, 58.14, 126)
	))
	pitch = hz / tone * dice.uniform(0.98, 1.02)
	skin = hit(name, at, min(seconds, 1.6), 0.6, pitch)
	return told(dull(skin * fading(length(skin), seconds * 0.25), 1200 + 6000 * slap), -10)


def horn(dice, hz=146.8, seconds=1.6, bright_=1.0, rough=0.006):
	"""A horn blown some way off: a shell, an ox's horn, for the low ones a pipe as long as a man"""
	name, tone, first, last = one(dice, ((FOG_HORN, 139, 1.4, 5.4), (FAR_FOG_HORN, 138, 1.3, 6.5)) if hz < 200 else (
		(CONCH, 292, 0.9, 5.6), (BATTLE_HORN, 298, 0.1, 3.9), (ALPINE_HORN, 273, 0.3, 3.6)
	))
	blown = lasting(dice, name, first, last, seconds, hz / tone)
	open_ = curve(seconds, ((0, 0), (0.05, 0.8), (seconds * 0.35, 1), (seconds * 0.7, 0.85), (seconds, 0)), 1.2)
	return told(dull(blown * fitted(open_, seconds), 900 + 2600 * bright_), -12)


def chime(dice, hz=880, seconds=1.6, half=0.35):
	"""A small bell: a bowl, a glass"""
	name, at, tone = min(((WINE_GLASS, 7.28, 560), (SMALL_BOWL, 6.74, 824), (SPOON_GLASS, 0.4, 2010)), key=lambda each: abs(np.log(hz / each[2])))
	pitch = hz / tone
	ring = hit(name, at, min(seconds * pitch, 3.6) / pitch, 0.4, pitch)
	return told(ring * fading(length(ring), half), -12)


def bubble(dice, hz=700, half=0.02):
	"""One bubble"""
	heard = swept(FEW_BUBBLES, one(dice, (0.9, 1.25, 1.56, 2.52, 3.1, 3.85)), 0.26, turned(hz, 700, 0.6, 0.35, 2.0), 0.01, 0.1)
	return told(heard, -17)


def bubbles(dice, seconds=1.0, rate=40, low=280, high=1700):
	middle = (low * high) ** 0.5
	pitch = turned(middle, 640, 0.6, 0.35, 1.5)
	layers = [(lasting(dice, BUBBLES, 5.4, 30.0, seconds, pitch), 0, 1.0)]
	if middle < 400:
		layers.append((lasting(dice, DEEP_BUBBLES, 0.4, 5.4, seconds), 0, 0.7))
	return told(fitted(eased(mixed(*layers), 0.03, min(0.2, seconds * 0.3)), seconds + 0.2), -19)


def splash(dice, seconds=0.8, size=1.0):
	"""Water struck: the slap, the sheet thrown up, the drops coming down"""
	place = one(dice, ((BIG_SPLASH, 0.0), (SPLASH, 0.0))) if size > 0.9 else one(dice, ((SPLASHES, 19.64), (SPLASHES, 24.26), (SPLASHES, 26.82)))
	pitch = 1 / size ** 0.4 * dice.uniform(0.9, 1.08)
	return told(hit(*place, min(seconds + 0.2, 1.5), 0.6, pitch), -11)


def wave(dice, seconds=3.0, break_at=0.35):
	"""A sea coming in: it gathers, stands, falls over, and runs out in foam"""
	name, crest = one(dice, ((WAVES_ON_ROCKS, 25.4), (WAVES_ON_ROCKS, 31.3), (WAVES_ON_ROCKS, 42.0), (PORT_WAVES, 18.6), (PORT_WAVES, 35.6), (PORT_WAVES, 57.6)))
	pitch = 0.85 if seconds < 4 else 0.7
	start = max(crest - break_at * seconds * pitch, 0)
	sea = fitted(pitched(stretch(name, start, seconds * pitch), pitch), seconds)
	low = through(sea, lows(220, 2)) * 0.6
	return told(eased((sea + low) * (0.12 + 0.88 * fitted(swell(seconds, break_at, 1.4), seconds)), 0.05, min(0.5, seconds * 0.2)), -11)


def crackle(dice, seconds=1.0, rate=24, middle=2600):
	"""Wood spitting in a fire"""
	return told(bright(lasting(dice, CAMP_FIRE, 2.0, 34.0, seconds, turned(middle, 2600, 0.5)), 400), -22)


def flames(dice, seconds=1.0, deep=300):
	"""The body of a fire: low air, never the same strength twice"""
	roar = through(lasting(dice, FIRE_ROAR, 1.0, 30.0, seconds, turned(deep, 250, 0.4)), both(highs(70, 2), lows(3000, 1)))
	gas = lasting(dice, GAS_FIRE, 2.4, 9.8, seconds, turned(deep, 300, 0.3))
	return told(told(roar, -20) + told(gas, -23) + crackle(dice, seconds) * 0.8, -19)


def ignite(dice, seconds=0.8, deep=260):
	"""Fire taking: the air is drawn in, then it goes up"""
	at = one(dice, (10.8, 12.8, 14.6, 20.85, 22.45, 26.88, 32.1))
	pitch = turned(deep, 300, 0.4)
	rush = swept(FIRE_GOES_BY, at, 0.75, pitch * 0.8, 0.01, 0.2)
	low = one(dice, (hit(FIRE_LIT, 1.33, min(seconds, 1.0), 0.6, pitch), swept(FIRE_FLARES, 0.12, min(seconds, 1.4), pitch, 0.03, 0.4)))
	burning = flames(dice, seconds, deep) * fitted(swell(seconds, 0.25, 1.0), seconds)
	return told(mixed((told(rush, -16), 0, 1.0), (told(low, -14), 0.02, 1.0), (burning, 0, 1.6), (thump(dice, 120, 50, 0.4), seconds * 0.1, 0.25)), -11)


def hiss(dice, seconds=0.6, middle=5200):
	"""Steam, or something hot in water"""
	heard = swept(SIZZLE, one(dice, (28.3, 10.7, 83.4, 115.2, 118.0)), seconds, 1.0, 0.006, seconds * 0.4)
	return told(firm(dull(bright(heard, 700), 7000) * fading(length(heard), seconds * 0.3), 3), -17)


def gust(dice, seconds=1.2, low=260, high=900, sings=0.35):
	"""Wind: broad, with a note in it where it finds an edge"""
	pitch = turned(high, 700, 0.5, 0.6, 1.8)
	broad = bright(lasting(dice, GRASS_WIND, 29.0, 37.0, seconds, pitch), 180)
	note = lasting(dice, HOWLING, 47.0, 59.5, seconds, turned(high, 900, 0.5, 0.6, 1.6))
	return told(eased((told(broad, -16) + told(note, -14) * (0.4 + sings)) * fitted(swell(seconds, 0.42, 1.8), seconds), 0.03, seconds * 0.25), -15)


# ---- blasts, thunder, the ground

def boom(dice, seconds=1.4, bottom=34, dirt=1.0):
	"""A blast: the crack of it, the push, and the rumble that rolls off"""
	pitch = turned(bottom, 34, 0.6, 0.7, 1.5) * dice.uniform(0.94, 1.06)
	return told(eased(fitted(mixed(
		(hit(BIG_BOOM, 0.0, min(seconds * 1.1, 3.4), 0.7, pitch), 0, 1.0),
		(hit(FLASHBANG, 0.0, 0.8, 0.8, 0.7 * pitch), 0, 0.7 * dirt),
		(thump(dice, 160, bottom, min(seconds, 0.8), 0.6), 0, 0.4)
	), seconds), 0.001, seconds * 0.3), -5.5)


def bolt(dice, seconds=0.9, near=1.0):
	"""Lightning: the tear of it, then the sky closing behind"""
	place = one(dice, ((THUNDER_NEAR, 0.6), (THUNDER_CRACK, 2.13), (THUNDER_NEAR, 1.0), (THUNDER_DRY, 1.95)))
	tear = bright(hit(SPARKS, one(dice, (1.95, 2.42, 5.85)), 0.16, 0.7), 900)
	return told(mixed(
		(hit(*place, seconds, 0.6, dice.uniform(0.92, 1.12), 0.3), 0, 1.0),
		(hit(FLASHBANG, 0.0, 0.3, 0.8, dice.uniform(1.2, 1.5)), 0, 0.6 * near),
		(tear, 0, 0.35 * near)
	), -8)


def buzz(dice, seconds=0.4, hz=118):
	"""A current that has not decided where to go: a spark, over and over"""
	sparks = bright(swept(SPARKS, one(dice, (1.6, 3.0, 4.2, 5.2)), seconds, dice.uniform(0.75, 0.95), 0.002, seconds * 0.4), 500)
	return told(dull(sparks, 6000), -22)


def rumble(dice, seconds, deep=60, peak=0.4):
	"""The ground minding"""
	low = through(lasting(dice, EARTH, 1.0, 16.0, seconds), lows(deep * 2.2, 2))
	stones = through(lasting(dice, DEBRIS, 0.6, 3.2, seconds, 0.5), lows(deep * 6, 1.5))
	return told(eased((low / np.abs(low).max() + 0.5 * stones / np.abs(stones).max()) * fitted(swell(seconds, peak, 1.2), seconds), 0.05, seconds * 0.3), -20)


# ---- throats

def voices(dice, notes, seconds, mouth='oo', peak=0.4):
	"""A few dozen throats, far off, holding a chord on one vowel"""
	name, first, last = (CROWD_OOH, 2.2, 7.4) if mouth == 'oo' else (CROWD_AH, 2.0, 6.6)
	out = np.zeros(steps(seconds))
	for hz in notes:
		# (they sing the same note low and high at once: whichever is nearer)
		tone = min((176, 352), key=lambda each: abs(np.log(hz / each)))
		out += lasting(dice, name, first, last, seconds, hz / tone)
	return told(eased(out * fitted(swell(seconds, peak, 1.4), seconds), 0.05, seconds * 0.3), -17)


def beast(dice, hz=70, seconds=1.0, mouth='oh'):
	"""Something large, out of breath"""
	name, at, long, tone = one(dice, ((GROWL, 1.5, 2.0, 110), (COW_DYING, 1.4, 1.5, 110), (COW_SCREAM, 1.45, 1.1, 160), (DOG_BY_ITS_FOOD, 25.0, 1.1, 110)))
	pitch = float(np.clip(hz / tone, 0.4, 1.0))
	return told(swept(name, at, min(long, seconds * pitch), pitch, 0.03, min(0.4, seconds * 0.4)), -12)


def low_voice(dice, hz=58, seconds=0.6, mouth='oh', falls=0.88):
	"""A throat too large for a man, with something loose in it"""
	name, at, long = one(dice, ((GRUNTS, 14.0, 0.5), (GRUNTS, 9.0, 0.5), (GRUNTS, 15.2, 0.5), (GRUNTS, 12.9, 0.5), (PAIN, 16.1, 0.9), (PAIN, 12.6, 0.8)))
	pitch = float(np.clip(hz / 110, 0.42, 0.85))
	voice = swept(name, at, min(long, seconds * pitch), pitch, 0.01, min(0.3, seconds * 0.4))
	rattle = swept(DOG_BY_ITS_FOOD, one(dice, (19.85, 25.0, 26.5, 31.75)), min(seconds * 0.7, 1.0), 0.7, 0.02, min(0.3, seconds * 0.4))
	return told(mixed((told(voice, -16), 0, 1.0), (told(rattle, -18), 0, 1.0)), -14)


def scream(dice, high=1.0, seconds=1.2):
	"""An animal's, and nobody will say which"""
	name, at, long = one(dice, ((COW_SCREAM, 1.45, 1.1), (COW_SCREAM, 17.1, 1.0), (PIGS, 9.6, 0.4), (PIGS, 14.7, 0.45), (PAIN, 16.1, 1.0)))
	return told(swept(name, at, long, high, 0.01, 0.3)[:steps(seconds)], -14)


def breath(dice, seconds=0.7, mouth='ah', peak=0.4):
	"""Air through a mouth, and no voice in it"""
	place = one(dice, (
		(FAST_BREATH, 0.55), (FAST_BREATH, 1.54), (FAST_BREATH, 2.57), (FAST_BREATH, 3.6),
		(DYING_BREATHS, 0.05), (DYING_BREATHS, 2.24), (DYING_BREATHS, 19.65)
	))
	pitch = float(np.clip(0.55 / seconds, 0.45, 1.3))
	return told(bright(swept(*place, 0.55, pitch, 0.02, 0.2), 160), -17)


def whispers(dice, seconds=1.0, rate=9):
	"""Several, saying something fast: backwards and in pieces, so that the words are gone and the mouths are there"""
	out = np.zeros(steps(seconds + 0.2))
	for _ in range(int(seconds * rate * 1.6) + 1):
		long = dice.uniform(0.07, 0.16)
		said = eased(stretch(GHOST, dice.uniform(6.0, 14.0), long)[::-1], 0.012, 0.03)
		lay(out, bright(said, 500), dice.uniform(0, max(seconds - long, 0.01)), dice.uniform(0.4, 1))
	return told(eased(out, 0.01, 0.08), -18)


# ---- the dead

def bone(dice, size=1.0, seconds=0.16):
	"""A dry bone knocked on another"""
	knock = hit(STICKS, one(dice, (1.12, 2.32, 7.79, 14.78, 16.82, 17.31, 22.66)), seconds, 0.7, 0.62 / size ** 0.6 * dice.uniform(0.92, 1.08))
	return told(mixed((knock, 0, 1.0), (hit(BONES_BROKEN, one(dice, (1.02, 3.6, 2.6, 3.9)), 0.12, 0.7, 0.8 / size ** 0.4), 0, 0.4)), -20)


def bones(dice, seconds=0.6, count=12, size=1.0):
	"""Many of them, one on the other"""
	knocks = [(bone(dice, size * dice.uniform(0.7, 1.5)), float(at), dice.uniform(0.25, 0.9)) for at in np.sort(dice.uniform(0, seconds, count))]
	dragged = swept(BONE_DRAGGED, one(dice, (0.4, 0.9, 1.5, 1.9)), min(seconds + 0.2, 1.8), 0.85, 0.01, min(0.3, seconds * 0.4))
	return told(mixed(*knocks, (told(dragged, -20), 0, 0.8)), -17)


def gristle(dice, seconds=0.4, hz=70):
	"""What holds a joint, turned the wrong way: it creaks, and is wet"""
	turns = [(
		hit(CELERY, one(dice, (0.31, 1.2, 2.47, 4.6, 5.6, 7.0, 7.69)), 0.2, 0.6, dice.uniform(0.55, 0.75)),
		dice.uniform(0, max(seconds - 0.2, 0.01)),
		dice.uniform(0.4, 1)
	) for _ in range(2 + int(seconds * 5))]
	twist = swept(LEEK, one(dice, (33.18, 54.93, 57.17)), min(seconds, 0.8), 0.7, 0.01, 0.1)
	wet = bright(swept(GOO, one(dice, (5.0, 22.6, 37.0)), min(seconds, 1.2), 0.9, 0.02, min(0.3, seconds * 0.4)), 150)
	return told(eased(fitted(mixed(*turns, (twist, 0, 0.5), (wet, 0, 0.6)), seconds), 0.002, seconds * 0.3), -18)


def cold(dice, seconds=0.9, middle=1500):
	"""The pale fire: a flame with the warmth taken out, more air than burning, and frost in it"""
	air = lasting(dice, HOWLING, 51.0, 59.5, seconds, turned(middle, 1100, 0.6, 0.6, 1.9))
	burning = bright(swept(FIRE_GOES_BY, one(dice, (12.8, 26.88, 32.1)), 0.7, float(np.clip(0.6 / seconds, 0.4, 1.2)), 0.01, 0.2), 500)
	frost = bright(swept(ICE, one(dice, (8.7, 36.4, 37.6, 69.0)), min(seconds, 0.6), 1.0, 0.004, 0.2), 1500)
	return told(eased(mixed(
		(told(fitted(air * fitted(swell(seconds, 0.2, 1.0), seconds), seconds), -15), 0, 1.0),
		(told(burning, -16), 0, 1.0),
		(told(frost, -22), 0, 0.8)
	), 0.004, seconds * 0.4), -14)
