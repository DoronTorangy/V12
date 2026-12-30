"""
What befalls somebody, whoever did it: struck senseless, slowed, set alight, poisoned, healed, a shield that is gone, a hero back on their
feet. All of it small, for there may be twenty at once, and of the thing itself: cloth, breath, water, iron. And the few great things that
belong to the story: the Last Door, the World's Bones, the gate the demons come through.
"""
from book import sound
from magic import (
	backwards, crazed, dragged, fitted_to, gasp, gurgle, hull, KARGYRAA, moths, note, pulsing, push, scraped, slowed, steam, strain, swarm, unsaid
)
from matter import drawn_in
from raw import hit, pitched
from recorded import dull
from story import HEART, MEDIEVAL_DOOR
from stuff import (
	bone, bones, boom, breath, bubbles, clay, cold, crackle, drum, FIRE_LIT, flames, flap, flesh, glass, gristle, gust, HOWLING, iron, lasting,
	rubble, rumble, shell, silk, splash, stone, told, wood
)
from synth import in_room, lay, looped, mixed, steps


# ---- what is put on somebody

@sound(takes=4, loud=-23)
def stunned(dice):
	"""A head struck: the dull of it, and the air that goes out"""
	return mixed((flesh(dice, 0.1), 0, 0.9), (dull(wood(dice, 170, 0.03), 1800), 0, 0.5), (told(breath(dice, 0.35), -19), 0.04, 0.6))


@sound(takes=4, loud=-25)
def slowed_down(dice):
	"""Wet cloth, and feet that come out of the ground one at a time"""
	return mixed((told(dull(flap(dice, 0.4, 220), 1400), -19), 0, 1.0), (told(gurgle(dice, 0.35, 0.8), -22), 0.03, 0.7))


@sound(takes=4, loud=-23)
def catches_fire(dice):
	return mixed((told(hit(FIRE_LIT, 1.33, 0.5, 0.6, dice.uniform(1.0, 1.3)), -19), 0, 0.8), (crackle(dice, 0.9), 0.02, 1.2), (flames(dice, 0.8), 0, 0.7))


@sound(takes=4, loud=-25)
def poisoned(dice):
	"""It gets under the skin, and works there"""
	return mixed((told(steam(dice, 0.4), -23), 0, 0.7), (gristle(dice, 0.35, 90), 0, 0.7), (swarm(dice, 0.6, 0.7), 0, 0.9))


@sound(takes=3, loud=-24)
def falls_asleep(dice):
	sigh = pitched(breath(dice, 0.9, 'oo', 0.3), dice.uniform(0.85, 1.12))
	return mixed((sigh, 0, 1.0), (told(dull(flap(dice, 0.4, 240), 1200), -22), dice.uniform(0.25, 0.4), 0.8))


@sound(takes=3, loud=-25)
def wakes(dice):
	return mixed((gasp(dice, 0.35, dice.uniform(0.9, 1.1)), 0, 1.0), (told(flap(dice, 0.2, 380), -21), 0.12, 0.6))


@sound(takes=3, loud=-23)
def terrified(dice):
	"""They have seen it, and are already turning"""
	return mixed((gasp(dice, 0.3, dice.uniform(0.95, 1.15)), 0, 1.0), (flap(dice, 0.25, 420), 0.15, 0.6), (told(iron(dice, 520, 0.04, 0.25), -22), 0.18, 0.5))


@sound(takes=3, loud=-23)
def fades(dice):
	"""A cloak turned, and nobody in it"""
	return mixed((told(backwards(flap(dice, 0.35, 420), 0.03, 0.02), -18), 0, 1.0), (told(breath(dice, 0.4, 'oo', 0.2), -22), 0.2, 0.6))


@sound(takes=4, loud=-22)
def drowns(dice):
	"""One breath, of water"""
	return mixed((gurgle(dice, 0.5, dice.uniform(0.6, 0.85)), 0, 1.0), (told(bubbles(dice, 0.5, 30, 160, 700), -20), 0.05, 0.7))


@sound(takes=3, loud=-19)
def comes_down(dice):
	"""Thrown up, and there is the ground again"""
	return mixed((flesh(dice, 0.3), 0, 1.0), (rubble(dice, 0.4, 0.6, 16), 0.01, 0.7), (push(dice, bottom=56), 0, 0.9), (iron(dice, 300, 0.06, 0.4), 0.01, 0.3))


# ---- mended: each people by its own stuff

@sound(takes=3, loud=-23)
def mends_brinehold(dice):
	"""Water runs down over a wound, and somebody breathes again"""
	return mixed(
		(told(splash(dice, 0.4, 0.5), -21), 0, 1.0),
		(told(bubbles(dice, 0.6, 26, 400, 1300), -22), 0.05, 0.8),
		(pitched(breath(dice, 0.7, 'oh', 0.3), dice.uniform(0.9, 1.1)), 0.1, 0.5)
	)


@sound(takes=3, loud=-24)
def mends_coldforge(dice):
	"""A crack runs the other way, and is shut"""
	return mixed(
		(told(backwards(fitted_to(crazed(dice, 0.25, 0.9), 0.45)), -18), 0, 0.9),
		(told(steam(dice, 0.3), -22), 0, 0.6),
		(clay(dice, 0.7, 0.1), 0.42, 0.6)
	)


@sound(takes=3, loud=-24)
def mends_windhollow(dice):
	"""A strap drawn tight over it, and air in the chest"""
	return mixed((strain(dice, 0.35, 110), 0, 0.9), (told(breath(dice, 0.7, 'ah', 0.3), -19), 0.2, 0.9), (told(flap(dice, 0.2, 300), -21), 0.28, 0.5))


@sound(takes=3, loud=-24)
def mends_mothveil(dice):
	"""Three stitches, drawn through"""
	stitches = [(told(backwards(silk(dice, 0.12, 4200), 0.02, 0.005), -20), 0.14 * i, 0.8) for i in range(3)]
	return mixed(*stitches, (told(breath(dice, 0.7, 'oo', 0.3), -20), 0.15, 0.8), (told(moths(dice, 0.5), -24), 0.1, 0.6))


@sound(takes=3, loud=-23.5)
def mends_dreadmarrow(dice):
	"""Meat that finds its way back"""
	return mixed((told(backwards(flesh(dice, 1.0)), -18), 0, 0.9), (gristle(dice, 0.4, 70), 0.05, 0.9), (bone(dice, 1.2), 0.42, 0.5))


# ---- shields

@sound(takes=3, loud=-25)
def shell_closes(dice):
	"""It has grown back, and shuts"""
	return mixed((told(splash(dice, 0.25, 0.4), -23), 0, 0.6), (shell(dice, 0.9), 0.1, 1.0))


@sound(takes=4, loud=-20)
def shell_gives(dice):
	"""The last of a shell goes"""
	return mixed((shell(dice, 1.4), 0, 1.0), (told(slowed(clay(dice, 0.7, 0.8), 1.1), -18), 0.005, 0.7), (told(splash(dice, 0.3, 0.5), -23), 0.02, 0.6))


@sound(takes=3, loud=-19.5)
def glaze_gives(dice):
	return mixed((clay(dice, 1.2, 1.0), 0, 0.9), (told(dull(glass(dice, 0.5), 5000), -18), 0.005, 0.7))


# ---- what was sent, and is gone again

@sound(takes=3, loud=-21)
def illusion_ends(dice):
	"""He was never there: glass, and a sleeve with nothing in it"""
	return mixed(
		(told(dull(glass(dice, 0.4), 4500), -17), 0, 0.9),
		(told(backwards(flap(dice, 0.3, 380)), -19), 0.02, 0.8),
		(told(slowed(glass(dice, 0.3), 0.5), -20), 0, 0.6)
	)


@sound(takes=2, loud=-18)
def gate_shuts(dice):
	"""A hole in the air, closed behind the last of them"""
	return in_room(mixed(
		(told(drawn_in(cold(dice, 0.45, 1200)), -16), 0, 0.9),
		(stone(dice, 3.6), 0.42, 1.0),
		(push(dice), 0.42, 0.9),
		(told(backwards(note(dice, 0.5, 46)), -18), 0, 0.6)
	), 'cave', 0.12, keep=1.6)


# ---- heroes

@sound(takes=2, loud=-17)
def hero_returns(dice):
	"""A breath like the first one, and a heart that has made up its mind"""
	beats = [(told(hit(HEART, 36.15, 0.24, 0.6, 0.95), -14), at, loud) for at, loud in ((0, 0.5), (0.2, 0.4), (0.75, 0.8), (0.95, 0.6), (1.4, 1.0), (1.6, 0.8))]
	return in_room(mixed(
		*beats,
		(told(gasp(dice, 0.8, 0.7), -13), 1.42, 1.0),
		(drum(dice, 52, 1.4, 0.4, 0.2), 1.4, 0.8),
		(flap(dice, 0.5, 300), 1.7, 0.6)
	), 'yard', 0.12, keep=3.0)


# ---- the story's

@sound(loud=-14)
def door_opens(dice):
	"""The Last Door: four slabs of bone and stone that move against each other, and then air from another place, warm, with nobody's voice in it"""
	slabs = [(told(dragged(dice, 1.5, 0.45 + 0.05 * i), -13), at, 0.9) for i, at in enumerate((0, 0.9, 1.9, 2.8))]
	return in_room(mixed(
		*slabs,
		(bones(dice, 1.6, 14, 2.6), 0.4, 0.8),
		(hull(dice, 3.4, 0.55), 0.3, 0.8),
		(told(note(dice, 5.5, 41, 0.6), -14), 0, 0.8),
		(boom(dice, 1.8, 28, 0.3), 4.0, 0.7),
		(told(gust(dice, 3.4, 200, 700, 0.2), -13), 4.0, 1.0),
		(told(unsaid(dice, 1.6, 0.7), -16), 2.5, 0.8),
		(rumble(dice, 5.0, 60, 0.6), 0, 1.6)
	), 'cave', 0.2, keep=8.0)


@sound(loud=-12)
def door_shuts(dice):
	"""And it slams: the air goes first"""
	return in_room(mixed(
		(told(drawn_in(gust(dice, 0.9, 200, 900)), -13), 0, 1.0),
		(boom(dice, 2.0, 26, 0.6), 0.9, 1.0),
		(told(stone(dice, 5.0), -8), 0.9, 1.0),
		(told(hit(MEDIEVAL_DOOR, 11.25, 1.2, 0.6, 0.45), -9), 0.9, 1.0),
		(bones(dice, 1.0, 12, 2.6), 0.95, 0.9),
		(rubble(dice, 2.0, 1.6), 1.1, 0.7)
	), 'cave', 0.25, keep=5.5)


@sound(loud=-24, loop=True)
def door_stands(dice):
	"""It stands open: air through it, both ways, for as long as it does"""
	seconds = 11.0
	air = told(lasting(dice, HOWLING, 47.0, 59.5, seconds, 0.55), -24)
	return looped(mixed(
		(pulsing(dice, air, 3.0, 0.7), 0, 1.0),
		(told(lasting(dice, KARGYRAA, 1.3, 8.8, seconds, 0.6), -28), 0, 0.8),
		(told(rumble(dice, seconds, 60, 0.5), -26), 0, 1.0)
	)[:steps(seconds)], 1.5)


@sound(takes=2, loud=-16)
def worlds_bone(dice):
	"""One of the World's Bones, touched: it was asleep"""
	return in_room(mixed(
		(bone(dice, 3.6), 0, 1.0),
		(told(slowed(bone(dice, 3.0), 0.5), -13), 0.01, 1.0),
		(told(note(dice, 3.6, 46, 0.25), -13), 0.05, 1.0),
		(scraped(dice, 2.6, 120), 0.1, 0.6),
		(told(unsaid(dice, 1.4, 0.6), -17), 0.9, 0.8)
	), 'cave', 0.22, keep=4.6)


@sound(loud=-24, loop=True)
def gate_stands(dice):
	"""What the demons come through: it breathes in"""
	seconds = 13.0
	out = told(lasting(dice, KARGYRAA, 1.3, 8.8, seconds, 0.6), -26)
	for i in range(4):
		lay(out, told(unsaid(dice, 1.7, 0.5), -24), 0.4 + i * 2.9, 0.9)
		lay(out, told(gristle(dice, 0.8, 50), -26), 2.2 + i * 2.8, 0.8)
	lay(out, told(rumble(dice, seconds, 60, 0.5), -25), 0)
	return looped(out[:steps(seconds)], 1.5)
