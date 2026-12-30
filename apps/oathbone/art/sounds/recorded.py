"""
Fights, out of recordings: what swings, what is shot, what it meets, who falls, and the feet of the great ones.

A blow is heard as two sounds at once, the weapon's (`blade-hit`) and that of who it lands on (`on-shell`), so that a sword on clay is
not a sword on silk. Each take has recordings, or stretches, of its own: a row in a table, and the take says which row. The numbers are
those of the recordings (`raw.py`), the seconds where in them it is. A `thump` made by code lies under some: weight that no microphone kept.
"""
import numpy as np

from book import sound
from matter import thump
from raw import hit, quieted, swept
from synth import both, curve, driven, eased, highs, in_room, length, lows, mixed, modes, through, times

# what the recordings are
CLASH = 568790
KATANA = 403235
TUBE = 263595
STICK = 59995
STABS = 259542
MELON_STABS = 365574
CABBAGE = 395373
LEEK = 403532
APPLE = 264465
CHICKEN = 211606
CELERY = 574752
BONES_BROKEN = 249811
BONE_DRAGGED = 473526
EGGSHELLS = 355052
NUTSHELLS = 481915
WET_SLOP = 194456
GOO = 222363
KICKS = 586841
WALL_SLEDGE = 827432
BRICK_SLEDGE = 706979
METAL_BLOWS = 569555
THIN_BLADE = 523514
MELON_ARROWS = 207806
TARGET_ARROWS = 521242
SHED_ARROW = 534956
FOAM_ARROW = 708223
LONGBOW = 675824
CROSSBOW = 540406
GREAT_BOW = 481897
CHAIN = 387240
SHAKEN_SHIRT = 580967
TORN_CLOTH = 591526
RIPPED_RAG = 133440
AXE_IN_BRANCH = 753925
AXE_IN_LOG = 655325
AXE_IN_TRUNK = 706978
WOOD_IN_HALL = 454381
PLATE = 565642
PLATES = 566453
POT = 810043
DIRT_STICKS = 319214
DIRT_ROCK = 319229
SHOTGUN_NEAR = 427595
SHOTGUN_WOODS = 410551
RIFLE_NEAR = 427596
RIFLE_WOODS = 410552
OLD_MUSKET = 538795
FLASHBANG = 693421
SPLASH = 469608
SPLASHES = 207371
BOTTLE_ROCKET = 675773
STREET_ROCKET = 840511
SIZZLE = 382313
WIND_HORN = 539956
DEBRIS = 703247
BROKEN_POLES = 481936
PLYWOOD = 873248
HOUSE_DOWN = 487142
HOUSE_DOWN_FAST = 675900
BODY_ON_DIRT = 504626
BODY_ON_DEBRIS = 461697
BODIES = 266346
GRUNTS = 643670
PAIN = 610998
DYING_BREATHS = 718904
COW_DYING = 431860
COW_SCREAM = 365134
WINDOW = 244238
WINDOWS = 536763
STONES_DROPPED = 369981
TRUNK_DROPPED = 550918
METAL_ON_DIRT = 640204
MUD_STEPS = 231317
HORSE = 182504
SATIN_WINGS = 651753
WINGS = 753219
KNIGHT = 770072
BIG_BOOM = 149966
DOG_BY_ITS_FOOD = 404920
GRAVEL = 179341
ROCKSLIDE = 500638


def of(take, *rows):
	"""The row of this take"""
	return rows[take % len(rows)]


def bright(heard, cut=250):
	return through(heard, highs(cut, 2))


def dull(heard, cut=2500):
	return through(heard, lows(cut, 1.5))


def firm(heard, amount):
	"""Pressed together until what is short is heard as well as what is long: its peak rounded off, its body brought up"""
	return driven(heard / (np.abs(heard).max() + 1e-9), amount)


# ---- swings

@sound(takes=4, loud=-24)
def swing_blade(dice, take):
	"""A long sword through the air, past the microphone"""
	at, seconds = of(take, (0.45, 0.42), (18.97, 0.36), (2.5, 0.38), (5.47, 0.38))
	stick = swept(STICK, 0, 0.26, dice.uniform(0.75, 0.95), 0.01, 0.1)
	return mixed((bright(swept(KATANA, at, seconds, 1.15, 0.03, 0.1), 420), 0, 1.0), (stick, 0.05, 0.35))


@sound(takes=3, loud=-21)
def swing_heavy(dice, take):
	"""Two hands, and iron on the end of it"""
	at = of(take, 0.52, 1.02, 0.0)
	low = swept(TUBE, at, 0.3, 0.52, 0.06, 0.2)
	arm = swept(SHAKEN_SHIRT, of(take, 3.62, 8.17, 23.6), 0.3, 0.9, 0.03, 0.15)
	return mixed((low, 0, 1.0), (bright(arm, 90), 0.05, 0.4))


@sound(takes=3, loud=-23)
def swing_claw(dice, take):
	"""Short and quick, three nails in the air, one behind the other"""
	nails = [(swept(STICK, 0, 0.26, dice.uniform(0.95, 1.35), 0.008, 0.1), 0.028 * i, 0.7 - 0.12 * i) for i in range(3)]
	return mixed((bright(swept(KATANA, of(take, 4.25, 2.5, 5.5), 0.3, 1.4), 500), 0, 0.5), *nails)


# ---- what the weapon says as it lands

def _edge(at, seconds=0.32, cut=700):
	"""Steel, choked: struck, and held by what it went into"""
	ring = bright(hit(CLASH, at, seconds, 0.85), cut)
	return ring * 0.5 ** (times(length(ring))[:len(ring)] / 0.05)


@sound(takes=5)
def blade_hit(dice, take):
	"""Steel, the cut under it, and what gives way"""
	steel, stab, cut, wet = of(
		take,
		(1.55, 0.1, (CABBAGE, 0.19), 3.9),
		(16.1, 1.45, (LEEK, 57.17), 12.25),
		(30.88, 2.68, (CABBAGE, 1.38), 51.7),
		(35.5, 5.11, (LEEK, 33.18), 53.45),
		(36.9, 6.2, (LEEK, 54.93), 16.57)
	)
	return in_room(firm(mixed(
		(_edge(steel), 0, 0.6),
		(hit(STABS, stab, 0.16, 0.6), 0, 0.5),
		(hit(*cut, 0.24, 0.6, 0.85), 0.003, 0.9),
		(hit(CHICKEN, wet, 0.14, 0.6, 0.85), 0.02, 0.35),
		(thump(dice, 170, 75, 0.14), 0, 0.3)
	), 2.2), 'near', 0.1)


@sound(takes=4, loud=-16)
def maul_hit(dice, take):
	"""A sledge into a wall that has somebody in front of it"""
	wall, brick, melon = of(take, (0.2, 0.95, 3.6), (3.2, 3.02, 4.31), (9.59, 5.0, 4.94), (12.7, 0.95, 6.23))
	return in_room(mixed(
		(hit(WALL_SLEDGE, wall, 0.5, 0.6), 0, 1.0),
		(hit(BRICK_SLEDGE, brick, 0.12, 0.6), 0, 0.4),
		(hit(MELON_STABS, melon, 0.25), 0, 0.6),
		(hit(CELERY, of(take, 0.31, 1.2, 4.6, 7.0), 0.18, 0.6), 0.012, 0.22),
		(thump(dice, dice.uniform(110, 130), 42, 0.36, 0.7), 0, 0.5)
	), 'yard', 0.1)


@sound(takes=4)
def claw_hit(dice, take):
	"""Nails: a tear, and what is under it"""
	rag, meat, wet = of(take, ((TORN_CLOTH, 0.45), 3.9, 27.2), ((TORN_CLOTH, 2.05), 51.7, 25.5), ((RIPPED_RAG, 2.24), 12.25, 33.94), ((TORN_CLOTH, 3.88), 52.05, 41.5))
	return in_room(firm(mixed(
		(hit(*rag, 0.26, 0.6, 0.8), 0, 0.75),
		(hit(CHICKEN, meat, 0.2, 0.5), 0.004, 0.6),
		(hit(851648, wet, 0.3, 0.5), 0.015, 0.35),
		(hit(KICKS, of(take, 0.5, 2.5, 6.5, 8.5), 0.24), 0, 0.7)
	), 1.8), 'near', 0.1)


@sound(takes=4)
def thread_hit(dice, take):
	"""Needles and thin knives: in and out before it is felt"""
	knife, stab, silk = of(take, (0.14, 6.2, 33.42), (2.4, 0.1, 39.73), (22.52, 8.33, 60.6), (26.58, 3.92, 36.2))
	return in_room(firm(mixed(
		(hit(THIN_BLADE, knife, 0.16, 0.8, 0.8), 0, 0.3),
		(hit(STABS, stab, 0.1, 0.6, 1.25), 0, 0.8),
		(hit(LEEK, silk, 0.14, 0.7, 1.1), 0.006, 0.5)
	), 3), 'near', 0.12)


@sound(takes=4)
def arrow_hit(dice, take):
	"""Let go of a long way off; here is only its end"""
	head, body = of(
		take,
		((TARGET_ARROWS, 2.9), (MELON_ARROWS, 0.14)),
		((SHED_ARROW, 0.08), (MELON_ARROWS, 2.13)),
		((TARGET_ARROWS, 6.18), (MELON_ARROWS, 6.0)),
		((FOAM_ARROW, 0.38), (MELON_ARROWS, 7.19))
	)
	return in_room(firm(mixed((hit(*head, 0.24, 0.5), 0, 0.8), (hit(*body, 0.2, 0.5), 0, 0.7), (hit(STABS, of(take, 1.45, 5.11), 0.1), 0, 0.35)), 3.4), 'near', 0.16)


@sound(takes=4)
def iron_hit(dice, take):
	"""A harpoon or a lance going in, and its chain after it"""
	iron, body, links = of(take, (13.78, 1.13, 7.1), (23.46, 4.14, 8.78), (33.7, 9.17, 14.7), (35.86, 7.19, 3.66))
	return in_room(mixed(
		(hit(METAL_BLOWS, iron, 0.26, 0.7, 1.3), 0, 0.5),
		(hit(MELON_ARROWS, body, 0.24), 0, 0.9),
		(hit(CELERY, of(take, 0.31, 5.6, 7.69, 2.47), 0.16, 0.6), 0.01, 0.3),
		(dull(hit(CHAIN, links, 0.24, 0.7), 7000), 0.05, 0.14),
		(thump(dice, 180, 60, 0.2), 0, 0.5)
	), 'near', 0.12)


@sound(takes=4)
def shot_hit(dice, take):
	"""Buck, a ball: small, quick, dry, and dirt after it"""
	dirt = of(take, (DIRT_ROCK, 0.25), (DIRT_STICKS, 0.2), (DIRT_STICKS, 5.42), (DIRT_STICKS, 10.2))
	return in_room(firm(mixed(
		(hit(*dirt, 0.24, 0.5, 1.1), 0, 0.9),
		(hit(CHICKEN, of(take, 53.45, 12.25, 16.57, 53.06), 0.1, 0.6), 0, 0.45),
		(hit(STABS, of(take, 0.1, 2.68, 6.2, 7.3), 0.1), 0, 0.6)
	), 4), 'near', 0.18)


# ---- who it lands on

@sound(takes=4)
def on_shell(dice, take):
	"""Shell and chitin: a crack, and splinters of it inside"""
	nut = of(take, 90.25, 98.85, 88.6, 87.85)
	return in_room(mixed(
		(hit(NUTSHELLS, nut, 0.3, 0.5, dice.uniform(0.62, 0.75)), 0, 1.0),
		(hit(EGGSHELLS, of(take, 0.08, 0.45, 0.62, 0.93), 0.2, 0.7, 0.7), 0.004, 0.35),
		(hit(KICKS, of(take, 4.52, 10.54, 12.5, 6.5), 0.2), 0, 0.6)
	), 'near', 0.1)


@sound(takes=4)
def on_clay(dice, take):
	"""A pot that walks"""
	pot = of(take, (PLATES, 0.05), (POT, 0.72), (PLATES, 0.81), (PLATE, 0.0))
	return firm(mixed(
		(dull(hit(*pot, 0.36, 0.7, dice.uniform(0.52, 0.64)), 5200), 0, 0.9),
		(hit(BRICK_SLEDGE, of(take, 0.95, 3.02, 5.0), 0.12, 0.6), 0, 0.5),
		(hit(KICKS, of(take, 4.52, 10.54, 12.5, 6.5), 0.2), 0, 0.5)
	), 1.8)


@sound(takes=4)
def on_flesh(dice, take):
	"""A body takes it: dull, and then wet"""
	kick, melon, wet = of(take, (0.5, 3.6, 38.6), (2.5, 4.94, 37.06), (6.5, 14.15, 5.2), (8.5, 4.31, 22.58))
	return firm(mixed(
		(hit(KICKS, kick, 0.3), 0, 0.9),
		(hit(MELON_STABS, melon, 0.2), 0, 0.5),
		(bright(hit(GOO, wet, 0.3, 0.6), 200), 0.012, 0.3),
		(hit(APPLE, of(take, 38.12, 38.9, 24.68, 25.15), 0.16, 0.6), 0.004, 0.25)
	), 1.8)


@sound(takes=4, loud=-19)
def on_silk(dice, take):
	"""Cloth over not very much"""
	shirt, tear = of(take, (12.0, 0.15), (31.27, 3.88), (36.22, 0.43), (3.62, 2.05))
	return mixed(
		(hit(SHAKEN_SHIRT, shirt, 0.3), 0, 0.9),
		(hit(TORN_CLOTH, tear, 0.16, 0.7), 0.004, 0.35),
		(hit(KICKS, of(take, 12.5, 6.5, 0.5, 10.54), 0.18, pitch=1.2), 0, 0.45)
	)


@sound(takes=4, loud=-22)
def on_dead(dice, take):
	"""Hide with nothing warm behind it, and bone"""
	return in_room(firm(mixed(
		(hit(BONES_BROKEN, of(take, 1.02, 3.6, 2.6, 3.9), 0.2, 0.7, 0.72), 0, 0.5),
		(hit(CELERY, of(take, 5.6, 2.47, 7.69, 0.31), 0.16, 0.6, 0.72), 0.003, 0.5),
		(hit(BONE_DRAGGED, of(take, 2.7, 1.98, 2.7, 1.98), 0.2, 0.6, of(take, 1.0, 0.9, 0.8, 1.1)), 0, 0.5),
		(hit(KICKS, of(take, 10.54, 12.5, 4.52, 2.5), 0.22, 0.6), 0, 0.6)
	), 1.8), 'near', 0.12)


@sound(takes=4)
def on_wood(dice, take):
	"""Planks and beams, and an axe that means it"""
	axe = of(take, (AXE_IN_TRUNK, 0.86), (AXE_IN_LOG, 7.37), (AXE_IN_TRUNK, 4.42), (AXE_IN_LOG, 12.2))
	hall = of(take, 0.22, 3.52, 8.34, 4.03)
	return firm(mixed(
		(hit(*axe, 0.24, 0.5, 0.85), 0, 0.9),
		(hit(AXE_IN_BRANCH, of(take, 1.8, 3.39, 4.4, 6.98), 0.14), 0, 0.6),
		(hit(WOOD_IN_HALL, hall, 0.4, 0.8), 0, 0.3)
	), 2.4)


# ---- shots leaving

@sound(takes=4)
def harpoon(dice, take):
	"""A spring gun: the string, the stock, the line running out after it"""
	bow, latch, links = of(take, (13.35, 22.28, 9.7), (38.6, 20.36, 2.7), (41.86, 6.62, 14.66), (58.22, 22.28, 8.75))
	return in_room(mixed(
		(hit(GREAT_BOW, bow, 0.36, 0.6, 1.2), 0, 1.0),
		(hit(CROSSBOW, latch, 0.16, 0.6), 0, 0.5),
		(dull(hit(CHAIN, links, 0.4, 0.8), 6500), 0.05, 0.14)
	), 'near', 0.12)


@sound(takes=4, loud=-16)
def shotgun(dice, take):
	"""Slagbarrel: a wide old gun that throws what it is loaded with"""
	near, pitch = of(take, (SHOTGUN_NEAR, 0.8), (SHOTGUN_WOODS, 0.95), (OLD_MUSKET, 0.9), (SHOTGUN_NEAR, 0.68))
	shot = hit(near, of(take, 0.0, 0.64, 0.24, 0.0), 0.8, 0.8, pitch, 0.2)
	return mixed(
		(driven(shot, 1.6), 0, 1.0),
		(hit(FLASHBANG, 0.0, 0.5, 0.8, dice.uniform(0.8, 1.0)), 0, 0.4),
		(hit(SIZZLE, of(take, 28.3, 10.7, 83.4, 115.2), 0.5, 0.8), 0.06, 0.05),
		(thump(dice, 160, 48, 0.28), 0, 0.5)
	)


@sound(takes=4, loud=-16)
def rifle(dice, take):
	"""A long gun: a hard crack, and the hills giving it back"""
	near, at, pitch = of(take, (RIFLE_NEAR, 0.02, 1.0), (RIFLE_WOODS, 0.54, 1.05), (OLD_MUSKET, 0.24, 1.0), (RIFLE_NEAR, 0.02, 0.86))
	shot = driven(hit(near, at, 1.3, 0.7, pitch, 0.2), 1.3)
	# (the crack has to carry over a fight: what the hills give back is far under it)
	shot = shot * curve(length(shot), ((0, 1), (0.05, 1), (0.16, 0.4), (length(shot), 0.25)))
	return mixed((shot, 0, 1.0), (hit(CHICKEN, 53.45, 0.06, 0.6), 0, 0.2))


@sound(takes=4)
def bow(dice, take):
	"""A string, and an arm behind it"""
	at = of(take, 0.4, 11.0, 22.9, 32.3)
	string = hit(LONGBOW, at, 0.4, 0.6, dice.uniform(1.05, 1.2))
	air = bright(swept(KATANA, of(take, 0.5, 5.47), 0.26, 1.7, 0.01, 0.1), 700)
	return mixed((string, 0, 1.0), (hit(CROSSBOW, of(take, 22.28, 20.36), 0.1, 0.7), 0, 0.22), (air, 0.01, 0.3))


@sound(takes=3)
def throw(dice, take):
	"""A spear out of the hand: cloth, arm, air"""
	shirt, air = of(take, (3.62, 0.5), (23.6, 1.0), (31.27, 0.0))
	return mixed((swept(SHAKEN_SHIRT, shirt, 0.3, 1.1, 0.004, 0.15), 0, 0.6), (swept(TUBE, air, 0.3, 0.85, 0.03, 0.15), 0.05, 0.9))


@sound(takes=3)
def ring_throw(dice, take):
	"""A ring of bronze, singing as it turns"""
	turning = 0.55 + 0.45 * np.sin(2 * np.pi * 13 * times(0.7))
	sings = modes(0.7, [(dice.uniform(1240, 1330), 1, 0.2), (1980, 0.5, 0.14), (3270, 0.35, 0.1)]) * turning
	drawn = swept(815764, of(take, 0.1, 2.75, 6.4), 0.3, 0.9, 0.004, 0.2)
	return mixed((swept(TUBE, of(take, 0.5, 1.0, 0.0), 0.32, 0.75, 0.02, 0.15), 0, 0.9), (drawn, 0, 0.16), (eased(sings, 0.02, 0.3), 0.02, 0.14))


@sound(takes=3, loud=-16)
def wain_bolt(dice, take):
	"""A bow as big as a cart"""
	return in_room(mixed(
		(hit(GREAT_BOW, of(take, 13.35, 38.6, 41.86), 0.5, 0.6, 0.72), 0, 1.0),
		(hit(WOOD_IN_HALL, of(take, 0.22, 8.34, 3.52), 0.5, 0.7, 0.8), 0.01, 0.6),
		(swept(TUBE, of(take, 0.5, 1.0, 0.0), 0.32, 0.8, 0.02, 0.15), 0.02, 0.35),
		(thump(dice, 130, 48, 0.3), 0, 0.5)
	), 'yard', 0.12)


@sound(takes=3, loud=-16)
def conch_shot(dice, take):
	"""A shell the size of a boat, blown until something comes out of it"""
	blown = swept(WIND_HORN, of(take, 0.5, 0.8, 1.1), 0.6, of(take, 1.0, 0.92, 1.08), 0.01, 0.3)
	return in_room(mixed(
		(blown, 0, 0.45),
		(hit(FLASHBANG, 0.0, 0.7, 0.8, of(take, 0.7, 0.62, 0.78)), 0.02, 0.8),
		(hit(SPLASH, 0.0, 0.7, 0.7, of(take, 1.0, 0.85, 1.15)), 0.04, 0.4),
		(thump(dice, 140, 44, 0.4), 0.02, 0.5)
	), 'yard', 0.12)


@sound(takes=3, loud=-16)
def hurler_shot(dice, take):
	"""An arm of iron coming round, with a pot of slag on the end"""
	return in_room(mixed(
		(hit(CROSSBOW, of(take, 6.62, 20.36, 22.28), 0.14, pitch=0.7), 0, 0.4),
		(hit(WOOD_IN_HALL, of(take, 8.34, 0.22, 3.52), 0.6, 0.7, 0.66), 0.07, 1.0),
		(hit(METAL_BLOWS, of(take, 13.78, 35.86, 0.0), 0.5, 0.8), 0.07, 0.45),
		(swept(TUBE, of(take, 0.0, 0.5, 1.0), 0.32, 0.55, 0.05, 0.25), 0.06, 0.6),
		(swept(SIZZLE, of(take, 28.3, 83.4, 115.2), 0.6, 1.0, 0.05, 0.3), 0.12, 0.12)
	), 'yard', 0.1)


@sound(takes=3, loud=-17)
def spore_shot(dice, take):
	"""Something soft and tight letting go"""
	return mixed(
		(hit(WET_SLOP, of(take, 6.72, 2.6, 8.48), 0.5, 0.6, 1.1), 0, 0.8),
		(bright(hit(GOO, of(take, 20.0, 35.35, 38.6), 0.3), 150), 0.005, 0.5),
		(hit(KICKS, of(take, 4.52, 10.54, 12.5), 0.3), 0, 0.6),
		(swept(TUBE, of(take, 0.5, 0.0, 1.0), 0.3, 0.7, 0.02, 0.2), 0.03, 0.3)
	)


@sound(takes=3, loud=-19)
def bomb_drop(dice, take):
	"""The hatch, and it falls"""
	return mixed(
		(hit(METAL_BLOWS, of(take, 6.08, 11.04, 26.8), 0.4, 0.8, 1.15), 0, 0.7),
		(hit(CROSSBOW, of(take, 6.62, 22.28, 20.36), 0.12), 0, 0.5),
		(swept(TUBE, of(take, 0.5, 1.0, 0.0), 0.32, 0.5, 0.15, 0.15), 0.06, 0.8),
		(dull(hit(CHAIN, of(take, 2.7, 9.75, 14.7), 0.3, 0.7), 6000), 0.02, 0.12)
	)


@sound(takes=3, loud=-17)
def rocket(dice, take):
	"""A fuse, and it is gone"""
	name, at, pitch = of(take, (BOTTLE_ROCKET, 0.0, 0.9), (STREET_ROCKET, 0.05, 0.85), (BOTTLE_ROCKET, 0.0, 0.72))
	return mixed(
		(hit(name, at, 0.9, 0.7, pitch, 0.25), 0, 1.0),
		(hit(FLASHBANG, 0.0, 0.3, 0.8, 1.3), 0, 0.25),
		(thump(dice, 150, 60, 0.25), 0, 0.35)
	)


@sound(takes=2)
def kegtoss(dice, take):
	"""Three of them, fuses lit, and he is delighted"""
	knocks = [(hit(WOOD_IN_HALL, at, 0.3, 0.6, of(take, 1.1, 0.95)), 0.6 + 0.1 * i, 0.8 - 0.12 * i) for i, at in enumerate((0.22, 3.52, 4.03, 8.34))]
	return mixed(
		(swept(TUBE, of(take, 0.5, 1.0), 0.5, 0.6, 0.02, 0.2), 0, 0.7),
		(swept(SHAKEN_SHIRT, of(take, 23.6, 3.62), 0.35, 0.9, 0.004, 0.2), 0, 0.5),
		(bright(swept(SIZZLE, of(take, 115.2, 83.4), 1.1, 1.0, 0.03, 0.4), 900), 0, 0.2),
		*knocks
	)


# ---- engines' shots coming down

@sound(takes=3, loud=-15)
def shell_lands(dice, take):
	"""A great shell bursts, and the sea it brought along"""
	return mixed(
		(hit(BIG_BOOM, 0.0, 1.5, 0.7, of(take, 1.25, 1.1, 1.4)), 0, 0.8),
		(hit(FLASHBANG, 0.0, 0.8, 0.8, of(take, 0.75, 0.85, 0.65)), 0, 0.7),
		(hit(NUTSHELLS, of(take, 87.85, 90.25, 88.6), 0.7, 0.6, 0.5), 0, 0.45),
		(hit(SPLASH, 0.0, 1.4, 0.6, of(take, 0.8, 0.9, 0.72)), 0.02, 0.6)
	)


@sound(takes=4, loud=-15)
def slag_lands(dice, take):
	"""Iron and fire from above: the blow, the stones, what it still burns"""
	return mixed(
		(hit(BIG_BOOM, 0.0, 1.6, 0.7, of(take, 1.0, 1.15, 0.9, 1.3)), 0, 0.8),
		(hit(FLASHBANG, 0.0, 0.8, 0.8, of(take, 0.6, 0.7, 0.8, 0.55)), 0, 0.8),
		(swept(DEBRIS, of(take, 0.1, 0.6, 1.2, 1.7), 1.2, 1.0, 0.02, 0.7), 0.06, 0.45),
		(swept(SIZZLE, of(take, 28.3, 10.7, 83.4, 115.2), 1.2, 1.0, 0.1, 0.8), 0.15, 0.12)
	)


@sound(takes=3, loud=-15)
def bolt_lands(dice, take):
	"""A beam with an iron head, and what it went through"""
	return in_room(mixed(
		(hit(WALL_SLEDGE, of(take, 0.2, 3.2, 14.97), 0.5, 0.6, 0.8), 0, 1.0),
		(hit(PLYWOOD, of(take, 10.1, 5.98, 13.38), 0.7, 0.6, 0.75), 0.004, 0.5),
		(hit(METAL_BLOWS, of(take, 13.78, 23.46, 33.7), 0.5, 0.8), 0, 0.3),
		(thump(dice, 120, 40, 0.45), 0, 0.6)
	), 'yard', 0.12)


@sound(takes=3, loud=-16)
def spores_land(dice, take):
	"""It bursts, it runs, and there is dust in it"""
	return mixed(
		(hit(WET_SLOP, of(take, 0.3, 4.65, 2.6), 0.9, 0.6), 0, 0.8),
		(hit(555066, of(take, 7.35, 3.45, 5.12), 0.6, 0.6, 0.8), 0.005, 0.5),
		(bright(swept(GOO, of(take, 5.0, 22.6, 37.0), 0.8, 1.0, 0.01, 0.4), 150), 0.05, 0.4),
		(hit(KICKS, of(take, 4.52, 10.54, 12.5), 0.35, pitch=0.8), 0, 0.7)
	)


@sound(takes=3, loud=-14)
def kegburst(dice, take):
	"""Powder in a barrel: the crack, the staves, what comes down again"""
	return in_room(mixed(
		(driven(hit(SHOTGUN_WOODS, 0.64, 1.2, 0.8, of(take, 0.55, 0.62, 0.5)), 2), 0, 0.9),
		(hit(FLASHBANG, 0.0, 0.9, 0.8, of(take, 0.62, 0.7, 0.55)), 0, 0.8),
		(hit(BIG_BOOM, 0.0, 1.6, 0.7, of(take, 1.2, 1.05, 1.35)), 0, 0.7),
		(hit(PLYWOOD, of(take, 10.1, 13.38, 5.98), 0.9, 0.6, 0.9), 0.02, 0.5),
		(swept(DEBRIS, of(take, 1.7, 0.6, 1.2), 1.2, 1.1, 0.05, 0.8), 0.15, 0.3)
	), 'valley', 0.12, keep=2.4)


@sound(takes=4, loud=-15)
def rocket_hit(dice, take):
	"""A small one, come down where it liked"""
	return in_room(mixed(
		(driven(hit(OLD_MUSKET, 0.24, 0.8, 0.8, of(take, 0.7, 0.62, 0.78, 0.55)), 1.6), 0, 0.9),
		(hit(FLASHBANG, 0.0, 0.6, 0.8, of(take, 0.85, 1.0, 0.75, 0.92)), 0, 0.6),
		(hit(GRAVEL, of(take, 2.3, 0.4, 11.3, 3.4), 0.6, 0.6, 0.8), 0.03, 0.35),
		(swept(SIZZLE, of(take, 28.3, 83.4, 118.0, 115.2), 0.8, 1.0, 0.05, 0.5), 0.08, 0.12)
	), 'valley', 0.1, keep=1.8)


@sound(takes=2, loud=-14.5)
def lastfire(dice, take):
	"""A walking kiln going out with a bang"""
	return in_room(mixed(
		(bright(swept(SIZZLE, of(take, 83.4, 28.3), 0.3, 1.2, 0.2, 0.03), 700), 0, 0.3),
		(hit(BIG_BOOM, 0.0, 2.6, 0.7, of(take, 0.9, 1.0)), 0.24, 1.0),
		(hit(FLASHBANG, 0.0, 0.9, 0.8, of(take, 0.55, 0.62)), 0.24, 0.8),
		(dull(hit(POT, 0.72, 0.9, 0.6, 0.5), 5000), 0.25, 0.6),
		(swept(DEBRIS, of(take, 0.1, 0.8), 2.4, 0.9, 0.02, 1.2), 0.28, 0.6)
	), 'valley', 0.14, keep=3.2)


# ---- deaths

def _voice(name, at, seconds, pitch=1.0):
	return swept(name, at, seconds, pitch, 0.008, min(0.25, seconds * 0.45))


def _fallen(take):
	"""A body comes down, clothes and all"""
	return of(
		take,
		hit(BODY_ON_DIRT, 0.32, 0.8, 0.6),
		hit(BODY_ON_DEBRIS, 0.08, 1.0, 0.7),
		hit(BODIES, 27.7, 0.6),
		hit(BODY_ON_DIRT, 0.32, 0.8, 0.6, 0.85)
	)


@sound(takes=3, loud=-17)
def dies_brinehold(dice, take):
	"""The shell goes, he says something, and there is water where he stood"""
	voice = of(take, (GRUNTS, 14.0, 0.5, 0.86), (GRUNTS, 9.0, 0.5, 0.9), (PAIN, 16.1, 0.8, 0.82))
	return in_room(mixed(
		(hit(NUTSHELLS, of(take, 98.85, 90.25, 87.85), 0.5, 0.6, 0.6), 0, 0.7),
		(_voice(*voice), 0.03, 0.5),
		(_fallen(take), 0.38, 0.9),
		(hit(SPLASHES, of(take, 19.64, 26.82, 24.26), 0.5, 0.6), 0.42, 0.3)
	), 'near', 0.12)


@sound(takes=3, loud=-17)
def dies_coldforge(dice, take):
	"""A pot let fall, and what glowed in it going out"""
	pot = of(take, (PLATES, 0.05), (POT, 0.72), (PLATE, 0.0))
	return in_room(mixed(
		(hit(BRICK_SLEDGE, of(take, 0.95, 3.02, 5.0), 0.12, 0.6), 0, 0.5),
		(dull(hit(*pot, 0.9, 0.6, 0.55), 5500), 0.02, 0.9),
		(hit(BODY_ON_DEBRIS, 0.08, 0.8, 0.7), 0.12, 0.6),
		(swept(SIZZLE, of(take, 10.7, 118.0, 83.4), 1.0, 0.9, 0.05, 0.6), 0.22, 0.22)
	), 'near', 0.12)


@sound(takes=3, loud=-17)
def dies_windhollow(dice, take):
	"""A breath, hide and harness, the ground"""
	voice = of(take, (GRUNTS, 15.2, 0.5, 0.95), (GRUNTS, 12.9, 0.5, 0.94), (PAIN, 12.6, 0.7, 0.9))
	return in_room(mixed(
		(_voice(*voice), 0, 0.6),
		(hit(KICKS, of(take, 0.5, 6.5, 8.5), 0.25), 0, 0.4),
		(swept(SHAKEN_SHIRT, of(take, 3.62, 23.6, 36.2), 0.35, 1.0, 0.03, 0.2), 0.15, 0.3),
		(_fallen(take), 0.36, 1.0),
		(dull(hit(CHAIN, of(take, 2.7, 7.1, 14.7), 0.3, 0.7), 6000), 0.4, 0.1)
	), 'near', 0.12)


@sound(takes=3, loud=-18)
def dies_mothveil(dice, take):
	"""Hardly anything: a breath goes out, silk settles, one glass falls over"""
	breath = _voice(DYING_BREATHS, of(take, 2.24, 0.05, 21.85), 0.6, 1.25)
	return in_room(mixed(
		(bright(breath, 180), 0, 0.8),
		(swept(SHAKEN_SHIRT, of(take, 12.0, 31.27, 17.45), 0.4, 1.1, 0.02, 0.2), 0.14, 0.5),
		(hit(TORN_CLOTH, of(take, 0.15, 3.88, 2.05), 0.2, 0.7), 0.1, 0.2),
		(hit(BODIES, of(take, 26.38, 15.2, 23.7), 0.3), 0.4, 0.5),
		(hit(PLATES, of(take, 1.0, 0.95, 0.99), 0.5, 0.8, 1.2), 0.46, 0.07)
	), 'near', 0.2)


@sound(takes=4, loud=-17)
def dies_dreadmarrow(dice, take):
	"""What kept it up goes out of it: a breath, and it is bones"""
	breath = _voice(DYING_BREATHS, of(take, 0.05, 19.65, 2.24, 4.2), 0.6, of(take, 0.7, 0.78, 0.62, 0.7))
	return in_room(mixed(
		(bright(breath, 90), 0, 0.8),
		(swept(BONE_DRAGGED, of(take, 1.9, 0.9, 2.6, 1.5), 0.9, of(take, 0.9, 1.0, 1.1, 0.8), 0.02, 0.3), 0.3, 0.7),
		(hit(BONES_BROKEN, of(take, 1.02, 3.6, 2.6, 3.9), 0.4, 0.6, 0.7), 0.3, 0.4),
		(_fallen(take + 1), 0.38, 0.8)
	), 'near', 0.16)


@sound(takes=4, loud=-18)
def gets_up(dice, take):
	"""Earth, the joints one after another, and the breath nobody drew"""
	joints = [(hit(CELERY, at, 0.2, 0.6, dice.uniform(0.6, 0.8)), 0.45 + 0.17 * i + dice.uniform(0, 0.06), 0.45) for i, at in enumerate((0.31, 2.47, 5.6, 7.69, 1.2))]
	drawn = swept(DYING_BREATHS, of(take, 0.05, 19.65, 2.24, 21.85), 0.62, 0.62, 0.02, 0.2)[::-1]
	return in_room(mixed(
		(swept(GRAVEL, of(take, 7.1, 9.6, 11.3, 2.3), 1.1, 0.6, 0.03, 0.6), 0, 0.35),
		(hit(BODY_ON_DIRT, 0.32, 0.8, 0.6, of(take, 0.7, 0.62, 0.8, 0.75)), 0, 0.6),
		(swept(BONE_DRAGGED, of(take, 0.4, 1.4, 2.2, 0.9), 1.5, 0.85, 0.1, 0.5), 0.35, 0.55),
		*joints,
		(bright(drawn, 90), 0.6, 0.7),
		(swept(DOG_BY_ITS_FOOD, of(take, 25.0, 31.75, 26.5, 19.85), 0.6, 0.72, 0.05, 0.35), 1.35, 0.5)
	), 'cave', 0.12, keep=2.6)


@sound(takes=3, loud=-15)
def dies_beast(dice, take):
	"""Two carts' weight of animal: it calls, once, and then the ground knows"""
	voice = of(take, swept(COW_DYING, 1.4, 1.5, 0.95, 0.02, 0.8), swept(COW_SCREAM, 1.45, 1.0, 0.6, 0.02, 0.9), swept(COW_SCREAM, 17.1, 0.95, 0.68, 0.02, 0.8))
	return in_room(mixed(
		(voice, 0, 1.1),
		(hit(TRUNK_DROPPED, of(take, 0.68, 3.08, 5.93), 0.9, 0.6, 0.75), 0.72, 0.9),
		(hit(BODY_ON_DEBRIS, 0.08, 1.2, 0.6, 0.7), 0.74, 0.8),
		(thump(dice, 90, 34, 0.55, 0.9), 0.73, 0.8)
	), 'yard', 0.14)


@sound(takes=3, loud=-15)
def dies_engine(dice, take):
	"""Beams, ropes and iron: it was a machine"""
	falls = of(take, (HOUSE_DOWN_FAST, 0.0), (HOUSE_DOWN, 0.2), (HOUSE_DOWN, 1.9))
	return mixed(
		(hit(WOOD_IN_HALL, of(take, 0.22, 8.34, 3.52), 0.5, 0.7, 0.75), 0, 0.7),
		(hit(PLYWOOD, of(take, 10.1, 12.83, 5.98), 0.8, 0.5, 0.7), 0.02, 0.6),
		(hit(*falls, 2.0, 0.5), 0.12, 0.9),
		(hit(METAL_BLOWS, of(take, 23.46, 35.86, 13.78), 1.0, 0.7), 0.3, 0.35),
		(thump(dice, 110, 40, 0.5), 0.32, 0.6),
		(dull(swept(CHAIN, of(take, 8.6, 2.5, 14.5), 0.8, 0.8), 5000), 0.5, 0.1)
	)


@sound(takes=2, loud=-16)
def dies_glass(dice, take):
	"""A mirror that stood in for somebody"""
	pane = of(take, hit(WINDOW, 0.26, 1.3, 0.6, 0.9), hit(WINDOWS, 0.0, 1.8, 0.6))
	return in_room(mixed((pane, 0, 1.0), (hit(KICKS, of(take, 0.5, 6.5), 0.3), 0, 0.5)), 'hall', 0.08, keep=2.2)


@sound(takes=2, loud=-17)
def falls(dice, take):
	"""A flyer struck: what is left of its wings, then the ground three quarters of a second after (`looks.ts`, FALLS)"""
	wings = bright(swept(WINGS, of(take, 34.05, 25.5), 0.8, 1.1, 0.01, 0.15), 120)
	return in_room(mixed(
		(hit(KICKS, of(take, 0.5, 8.5), 0.25), 0, 0.5),
		(wings, 0.02, 0.6),
		(_voice(GRUNTS, of(take, 2.1, 6.75), 0.35, 1.2), 0.01, 0.35),
		(_fallen(take + 1), 0.75, 1.0),
		(thump(dice, 120, 42, 0.35, 0.8), 0.75, 0.6)
	), 'near', 0.14)


@sound(takes=2, loud=-15)
def hero_falls(dice, take):
	"""A hero dies: the field hears it"""
	return in_room(mixed(
		(hit(BIG_BOOM, 0.0, 3.4, 0.6, of(take, 0.9, 0.8)), 0, 1.0),
		(hit(BODY_ON_DEBRIS, 0.08, 1.2, 0.6, 0.8), 0, 0.6),
		(quieted(hit(KNIGHT, of(take, 28.36, 24.15), 0.5, 0.7, 0.8)), 0.02, 0.25),
		(swept(PAIN, of(take, 16.1, 12.6), 1.3, 0.72, 0.02, 0.7), 0.03, 0.3)
	), 'valley', 0.22, keep=3.6)


# ---- feet and wings

@sound(takes=4, loud=-19)
def foot_giant(dice, take):
	"""It is a while between them, and the mud lets go in that while"""
	stone = of(take, (STONES_DROPPED, 0.42), (METAL_ON_DIRT, 0.12), (STONES_DROPPED, 4.53), (TRUNK_DROPPED, 0.68))
	return mixed(
		(hit(*stone, 0.4, 0.6, of(take, 0.7, 0.9, 0.62, 0.7)), 0, 0.8),
		(hit(MUD_STEPS, of(take, 0.92, 4.4, 5.95, 8.9), 0.35, 0.6, 0.7), 0.01, 0.35),
		(thump(dice, dice.uniform(80, 95), 36, 0.3, 0.8), 0, 0.7)
	)


@sound(takes=4, loud=-21)
def foot_hoof(dice, take):
	"""One horse, on a road"""
	return in_room(firm(mixed(
		(hit(HORSE, of(take, 6.44, 9.8, 10.07, 7.2), 0.16, 0.5, 0.88), 0, 0.9),
		(hit(DIRT_STICKS, of(take, 3.7, 6.95, 12.0, 13.5), 0.12, 0.6, 0.9), 0, 0.4),
		(hit(HORSE, of(take, 8.66, 10.88, 7.72, 7.47), 0.14, 0.6, 0.88), 0.05, 0.4)
	), 2.4), 'near', 0.08)


@sound(takes=4, loud=-23)
def wing(dice, take):
	"""One beat of something large"""
	at = of(take, 1.3, 1.0, 1.75, 2.28)
	return through(swept(SATIN_WINGS, at, 0.36, 0.8, 0.03, 0.18), both(highs(110, 2), lows(5000, 1)))


# ---- over the rest of it

@sound(takes=2, loud=-17)
def hard_blow(dice, take):
	"""A critical strike, over the blow itself: something in there is broken now"""
	return in_room(mixed(
		(hit(WALL_SLEDGE, of(take, 6.66, 16.02), 0.4, 0.6, 0.8), 0, 0.9),
		(_edge(of(take, 54.92, 37.5), 0.5, 900), 0, 0.35),
		(hit(CELERY, of(take, 4.6, 7.0), 0.2, 0.6, 0.8), 0.01, 0.5),
		(hit(BONES_BROKEN, of(take, 1.02, 3.6), 0.25, 0.6), 0.02, 0.3),
		(thump(dice, 160, 40, 0.36), 0, 0.6)
	), 'yard', 0.14)
