"""
The interface, which is things and not a screen: wood, stone and iron pressed, a page turned; and what the game has to tell the player.
What is heard a hundred times an hour is short, low and soft.
"""
from book import sound
from matter import thump
from raw import hit, swept
from recorded import bright, dull, of
from stuff import chime, drum, flap, gust, horn, iron, rope, stone, string, told, wood
from synth import in_room, lows, mixed, through

STONE_PUSHED = 558254
LATCH = 480869
JAIL_LATCH = 191095
SKETCHBOOK = 320148
OLD_BOOK = 164806
COIN_BAG = 733333
PLANKS = 478238

# ---- touching things

@sound(takes=3, loud=-30)
def hover(dice):
	return through(mixed((wood(dice, dice.uniform(520, 640), 0.01, 0.09), 0, 0.5), (flap(dice, 0.09, 900), 0, 0.3)), lows(3200))


@sound(takes=3, loud=-24)
def press(dice):
	return mixed((wood(dice, 330, 0.018, 0.14), 0, 0.7), (thump(dice, 210, 110, 0.08), 0, 0.5))


@sound(takes=3, loud=-25)
def order_given(dice):
	"""Somewhere to go, someone to strike: one dry knock of bone on oak, over at once. Heard more than anything else there is"""
	return mixed((wood(dice, dice.uniform(880, 960), 0.006, 0.05), 0, 0.8), (wood(dice, dice.uniform(420, 450), 0.01, 0.06), 0.004, 0.6), (thump(dice, 240, 140, 0.05), 0, 0.35))


@sound(takes=2, loud=-24)
def back(dice):
	return mixed((wood(dice, 260, 0.018, 0.14), 0, 0.6), (wood(dice, 205, 0.02, 0.16), 0.075, 0.6))


@sound(takes=2, loud=-23)
def error(dice):
	"""Knocked, and nobody opens"""
	knock = lambda hz: mixed((wood(dice, hz, 0.022, 0.18), 0, 0.7), (thump(dice, 150, 85, 0.1), 0, 0.7))
	return mixed((knock(165), 0, 1.0), (knock(148), 0.11, 0.9))


@sound(takes=3, loud=-21)
def press_wood(dice):
	"""A plank that gives, and the post it is nailed to"""
	return in_room(mixed(
		(wood(dice, dice.uniform(180, 215), 0.035), 0, 0.9),
		(thump(dice, 150, 70, 0.14), 0, 0.7),
		(rope(dice, 0.2, 170), 0.05, 0.3)
	), 'near', 0.2)


@sound(takes=3, loud=-21)
def press_stone(dice, take):
	"""A stone set down in its place"""
	grind = told(bright(swept(STONE_PUSHED, of(take, 0.12, 0.3, 0.45), 0.24, of(take, 1.2, 1.0, 1.1), 0.02, 0.06), 150), -21)
	return in_room(mixed((grind, 0, 0.8), (stone(dice, 1.8), 0.09, 0.9), (thump(dice, 130, 58, 0.18), 0.09, 0.4)), 'near', 0.14)


@sound(takes=3, loud=-21)
def press_iron(dice, take):
	"""A latch"""
	latch, at = of(take, (LATCH, 0.12), (JAIL_LATCH, 2.02), (LATCH, 4.1))
	return in_room(mixed((told(hit(latch, at, 0.34, 0.6, 0.85), -19), 0, 1.0), (thump(dice, 170, 85, 0.1), 0.01, 0.3)), 'near', 0.12)


@sound(takes=3, loud=-24)
def page(dice, take):
	"""Heavy paper turned over"""
	paper, at = of(take, (SKETCHBOOK, 6.88), (OLD_BOOK, 7.52), (SKETCHBOOK, 8.05))
	return told(swept(paper, at, 0.42, 0.95, 0.01, 0.1), -21)


@sound(loud=-22)
def open_menu(dice):
	return in_room(mixed((page(dice, 0), 0, 0.6), (string(dice, 146.8, 0.9, 0.18), 0.05, 0.6), (string(dice, 220, 0.9, 0.18), 0.11, 0.5)), 'near', 0.2)


@sound(loud=-22)
def close_menu(dice):
	return in_room(mixed((flap(dice, 0.2, 700), 0, 0.6), (string(dice, 220, 0.7, 0.14), 0.03, 0.5), (string(dice, 146.8, 0.9, 0.16), 0.09, 0.6)), 'near', 0.2)


# ---- what the game tells the player. All of it on the notes of the land (D, and what stands on it: `tunes.py`)

def _plucked(dice, notes, half=0.35, last=1.6):
	return mixed(*[(string(dice, hz, last, half, 0.72), at, loud) for hz, at, loud in notes])


@sound(loud=-19)
def quest_given(dice):
	"""A page unrolled, a horn that is not here yet"""
	return in_room(mixed(
		(page(dice, 1), 0, 0.5),
		(horn(dice, 146.8, 0.8, 0.8), 0.12, 0.5),
		(horn(dice, 220, 1.5, 0.8), 0.56, 0.6),
		(_plucked(dice, ((293.7, 0.56, 0.5), (440, 0.62, 0.4)))),
		(drum(dice, 73, 1.0, 0.3, 0.2), 0.56, 0.6)
	), 'hall', 0.3, keep=3.2)


@sound(loud=-18)
def quest_done(dice):
	notes = ((293.7, 0, 0.6), (440, 0.13, 0.6), (523.3, 0.26, 0.6), (587.3, 0.42, 0.8))
	return in_room(mixed(
		(_plucked(dice, notes), 0, 0.9),
		(horn(dice, 293.7, 1.4, 0.8), 0.4, 0.4),
		(drum(dice, 73, 1.2, 0.3, 0.2), 0.42, 0.7)
	), 'hall', 0.3, keep=3.4)


@sound(loud=-19)
def quest_failed(dice):
	return in_room(mixed(
		(_plucked(dice, ((293.7, 0, 0.6), (277.2, 0.2, 0.5), (220, 0.46, 0.7)), 0.4)),
		(drum(dice, 52, 1.6, 0.4, 0.1), 0.46, 0.8),
		(gust(dice, 1.4, 180, 420, 0.2), 0.3, 0.3)
	), 'hall', 0.3, keep=3.4)


@sound(loud=-20)
def ping(dice):
	return in_room(mixed((chime(dice, 880, 0.9, 0.16), 0, 0.6), (chime(dice, 1174.7, 1.1, 0.2), 0.12, 0.6)), 'near', 0.2)


@sound(loud=-18)
def alert(dice):
	"""Somebody of ours is being hit: a horn, twice, short"""
	return in_room(mixed(
		(horn(dice, 220, 0.34, 1.3), 0, 0.7),
		(horn(dice, 220, 0.6, 1.3), 0.36, 0.8),
		(drum(dice, 92, 0.6, 0.3, 0.5), 0, 0.5),
		(drum(dice, 92, 0.6, 0.3, 0.5), 0.36, 0.5)
	), 'valley', 0.25, keep=2.0)


@sound(takes=3, loud=-24)
def gold(dice, take):
	"""A few coins on the others"""
	return dull(hit(COIN_BAG, of(take, 4.46, 7.71, 16.43), 0.4, 0.6, 0.8), 6500)


@sound(takes=3, loud=-24)
def lumber(dice, take):
	"""Planks put down on planks"""
	return hit(PLANKS, of(take, 3.14, 6.59, 1.5), 0.55, 0.5, of(take, 1.1, 1.2, 1.0))


@sound(loud=-19)
def upgrade_done(dice):
	"""Something is finished on an anvil"""
	return in_room(mixed(
		(iron(dice, 587.3, 0.3, 1.4), 0, 0.4),
		(iron(dice, 587.3, 0.3, 1.4), 0.22, 0.3),
		(iron(dice, 880, 0.5, 1.8), 0.44, 0.35),
		(_plucked(dice, ((293.7, 0.44, 0.6), (440, 0.5, 0.5))))
	), 'hall', 0.25, keep=2.8)


@sound(loud=-17.5)
def level_up(dice):
	rise = ((293.7, 0, 0.5), (349.2, 0.08, 0.5), (440, 0.16, 0.5), (587.3, 0.24, 0.7), (880, 0.34, 0.5))
	return in_room(mixed(
		(_plucked(dice, rise), 0, 0.9),
		(horn(dice, 293.7, 1.5), 0.24, 0.4),
		(drum(dice, 73, 1.2, 0.35, 0.3), 0.24, 0.8)
	), 'hall', 0.3, keep=3.4)
