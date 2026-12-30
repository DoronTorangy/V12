"""
What falls, out of recordings: the buildings of the five races, each in what it is built of, and trees.

(The numbers are those of the recordings, `raw.py`; the seconds, where in them it is.)
"""
from book import sound
from matter import thump
from raw import hit, swept
from recorded import (
	BIG_BOOM, BONE_DRAGGED, BRICK_SLEDGE, bright, BROKEN_POLES, CHAIN, COW_SCREAM, DEBRIS, dull, HOUSE_DOWN,
	HOUSE_DOWN_FAST, METAL_BLOWS, NUTSHELLS, of, PLATES, PLYWOOD, POT, RIPPED_RAG, ROCKSLIDE, SHAKEN_SHIRT, SIZZLE, TORN_CLOTH,
	WET_SLOP, WINDOW, WINDOWS, WOOD_IN_HALL
)
from synth import driven, in_room, mixed

BUILDING_DOWN = 845932
BIG_SPLASH = 442773
SPLASH = 469608
FLAG = 870601


def ground(dice, take, gain=1.0):
	"""The ground under it takes the weight"""
	return mixed((hit(BIG_BOOM, 0.0, 2.2, 0.7, of(take, 0.9, 1.05)), 0, gain), (thump(dice, 90, 34, 0.6, 0.8), 0, 0.5 * gain))


# ---- buildings

@sound(takes=2, loud=-14.5)
def falls_brinehold(dice, take):
	"""Shell, wet stone, and the sea that was let into it"""
	return in_room(mixed(
		(hit(ROCKSLIDE, 7.85, 2.6, 0.6, of(take, 0.8, 0.68)), 0, 1.0),
		(hit(NUTSHELLS, of(take, 90.25, 87.85), 0.8, 0.6, 0.45), 0, 0.6),
		(swept(DEBRIS, of(take, 0.1, 0.7), 3.0, 0.9, 0.05, 1.4), 0.15, 0.7),
		(ground(dice, take), 0.32, 0.8),
		(hit(BIG_SPLASH, 0.0, 2.0, 0.7, of(take, 0.8, 0.68)), 0.4, 0.45)
	), 'valley', 0.12, keep=4.0)


@sound(takes=2, loud=-14.5)
def falls_coldforge(dice, take):
	"""Brick on brick on iron, and the fire that was in it"""
	bricks = [(hit(BRICK_SLEDGE, at, 0.2, 0.6, 0.8), 0.3 + 0.24 * i, 0.4) for i, at in enumerate((0.95, 3.02, 5.0, 0.95, 3.02))]
	return in_room(mixed(
		(swept(DEBRIS, 0.05, 4.2, of(take, 1.0, 0.86), 0.004, 1.4), 0, 1.0),
		(hit(ROCKSLIDE, 7.85, 2.0, 0.6, of(take, 0.62, 0.72)), 0.1, 0.6),
		*bricks,
		(ground(dice, take), 0.28, 0.9),
		(dull(hit(POT, 0.72, 1.0, 0.6, 0.5), 5000), 0.3, 0.35),
		(hit(METAL_BLOWS, of(take, 23.46, 33.7), 1.6, 0.8, 0.7), 0.55, 0.35),
		(swept(SIZZLE, of(take, 28.3, 83.4), 2.2, 0.9, 0.3, 1.4), 0.5, 0.18)
	), 'valley', 0.12, keep=4.2)


@sound(takes=2, loud=-15)
def falls_windhollow(dice, take):
	"""Poles, one after another, and then the whole of the hide over them"""
	poles = [(hit(WOOD_IN_HALL, at, 0.5, 0.6, 0.85), 0.16 * i, 0.5) for i, at in enumerate((0.22, 3.52, 8.34))]
	return in_room(mixed(
		(swept(BROKEN_POLES, of(take, 36.75, 28.7), 1.6, 0.8, 0.004, 0.6), 0, 0.9),
		*poles,
		(swept(HOUSE_DOWN, of(take, 0.1, 1.8), 2.6, 0.9, 0.05, 1.0), 0.2, 0.9),
		(bright(swept(FLAG, of(take, 0.5, 3.5), 1.6, 0.6, 0.1, 0.7), 60), 0.45, 0.6),
		(ground(dice, take, 0.7), 0.7, 0.8),
		(dull(swept(CHAIN, of(take, 8.6, 14.5), 0.8, 0.8), 5000), 0.8, 0.1)
	), 'valley', 0.12, keep=3.8)


@sound(takes=2, loud=-15)
def falls_mothveil(dice, take):
	"""Silk by the roomful, thin wood, and all of the glass"""
	pane = of(take, hit(WINDOWS, 0.0, 2.6, 0.6, 0.9), hit(WINDOW, 0.26, 1.3, 0.6, 0.8))
	return in_room(mixed(
		(swept(RIPPED_RAG, of(take, 2.2, 0.4), 1.6, 0.7, 0.004, 0.5), 0, 0.6),
		(swept(TORN_CLOTH, of(take, 0.4, 2.0), 1.2, 0.8, 0.02, 0.4), 0.25, 0.4),
		(hit(PLYWOOD, of(take, 10.1, 12.83), 1.0, 0.6, 0.9), 0.22, 0.7),
		(pane, 0.55, 0.6),
		(swept(HOUSE_DOWN_FAST, of(take, 0.9, 1.8), 1.8, 1.0, 0.05, 0.9), 0.4, 0.5),
		(ground(dice, take, 0.6), 0.6, 0.8),
		(swept(SHAKEN_SHIRT, of(take, 12.0, 31.27), 0.9, 0.6, 0.05, 0.5), 0.6, 0.6),
		(hit(PLATES, 0.95, 0.8, 0.7, 1.1), 1.4, 0.08)
	), 'valley', 0.14, keep=3.8)


@sound(takes=2, loud=-14.5)
def falls_dreadmarrow(dice, take):
	"""It is alive until it is down"""
	call = of(take, swept(COW_SCREAM, 1.45, 1.2, 0.42, 0.01, 1.2), swept(COW_SCREAM, 17.1, 1.2, 0.46, 0.01, 1.2))
	return in_room(mixed(
		(driven(call, 1.8), 0, 0.8),
		(swept(BROKEN_POLES, of(take, 52.7, 36.75), 1.6, 0.6, 0.01, 0.8), 0.2, 0.8),
		(swept(BONE_DRAGGED, of(take, 1.0, 0.4), 3.0, 0.7, 0.05, 1.2), 0.35, 0.6),
		(swept(BUILDING_DOWN, of(take, 0.2, 2.2), 2.6, 0.8, 0.05, 1.2), 0.5, 0.6),
		(ground(dice, take), 0.75, 0.9),
		(hit(WET_SLOP, of(take, 0.3, 4.65), 1.1, 0.6, 0.6), 0.8, 0.6),
		(hit(SPLASH, 0.0, 1.2, 0.7, 0.7), 0.85, 0.25)
	), 'valley', 0.14, keep=4.2)
