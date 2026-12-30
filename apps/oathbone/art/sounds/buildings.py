"""
Buildings: put down, worked on, done, at work, and falling. Each race builds in its own stuff (shell and wet stone, brick and iron, hide and
rope, silk and glass), so each sounds of it.
"""
import numpy as np
from ambiences import DRY_GRASS, HARBOUR
from book import sound
from magic import moths, rubbed
from matter import thump
from raw import hit, swept
from recorded import AXE_IN_LOG, AXE_IN_TRUNK, bright, dull, firm, of, TRUNK_DROPPED
from stuff import (
	bubble, bubbles, clay, drum, FLAG, flames, flap, glass, GRASS_WIND, ignite, iron, lasting, LEATHER, one, rope, rubble, shell, silk, SNAPS,
	splash, stone, told, wood
)
from synth import in_room, lay, looped, mixed, swell
from tunes import hz

PLANKS = 478238
NAIL = 204946
NAILS = 540139
TREE_DOWN = 515313
TREE_CRASH = 438343

# ---- work

@sound(takes=2, loud=-19)
def placed(dice, take):
	"""Stakes in the ground, and what there is to build with thrown down"""
	return in_room(mixed(
		(thump(dice, 130, 50, 0.3), 0, 0.5),
		(told(hit(PLANKS, of(take, 6.59, 3.14), 0.9, 0.6, 0.85), -15), 0, 1.0),
		(told(hit(PLANKS, of(take, 1.5, 0.0), 0.5, 0.6, 0.8), -18), 0.12, 0.7),
		(rubble(dice, 0.4, 0.7), 0.05, 0.5)
	), 'near', 0.12)


@sound(takes=4, loud=-22)
def hammering(dice, take):
	"""A nail into a beam"""
	nail, at = of(take, (NAIL, 7.36), (NAIL, 9.3), (NAILS, 2.12), (NAIL, 1.63))
	return in_room(firm(hit(nail, at, 0.24, 0.6, of(take, 0.9, 0.85, 1.0, 0.92)), 2), 'near', 0.12)


@sound(takes=4, loud=-21)
def chopping(dice, take):
	"""An axe into a standing trunk"""
	axe, at = of(take, (AXE_IN_TRUNK, 0.86), (AXE_IN_LOG, 7.37), (AXE_IN_TRUNK, 4.42), (AXE_IN_LOG, 12.2))
	return in_room(firm(hit(axe, at, 0.3, 0.6, of(take, 1.0, 1.05, 0.95, 1.0)), 2), 'yard', 0.1)


@sound(takes=2, loud=-20)
def tree_falls(dice, take):
	"""The last fibres go, then all of it at once, branches first"""
	return in_room(mixed(
		(told(hit(SNAPS, of(take, 0.42, 0.97), 0.7, 0.6, 0.9), -17), 0, 0.9),
		(rope(dice, 0.7, dice.uniform(60, 80)), 0, 0.7),
		(told(swept(TREE_DOWN, of(take, 1.3, 2.6), 1.2, 0.95, 0.3, 0.4), -17), 0.1, 0.9),
		(told(hit(TREE_CRASH, of(take, 0.45, 57.85), 1.2, 0.6, 0.9), -13), 0.82, 1.0),
		(told(hit(TRUNK_DROPPED, of(take, 9.34, 3.1), 0.8, 0.6, 0.8), -14), 0.92, 0.9),
		(thump(dice, 120, 42, 0.3), 0.92, 0.4)
	), 'valley', 0.12, keep=2.6)


# ---- done

@sound(loud=-18)
def built_brinehold(dice):
	return in_room(mixed(
		(stone(dice, 3.0), 0, 0.7),
		(thump(dice, 120, 48, 0.35), 0, 0.9),
		(splash(dice, 0.9, 1.1), 0.1, 0.5),
		(shell(dice, 1.6), 0.24, 0.8)
	), 'yard', 0.3)


@sound(loud=-18)
def built_coldforge(dice):
	return in_room(mixed(
		(clay(dice, 1.8, 0.3), 0, 0.8),
		(thump(dice, 120, 48, 0.35), 0, 0.9),
		(ignite(dice, 0.9, 260), 0.18, 0.8),
		(iron(dice, hz('D4'), 0.4, 1.6), 0.24, 0.4)
	), 'yard', 0.3)


@sound(loud=-18)
def built_windhollow(dice):
	return in_room(mixed(
		(rope(dice, 0.35, 120), 0, 0.7),
		(flap(dice, 0.5, 260), 0.25, 1.1),
		(flap(dice, 0.3, 420), 0.42, 0.6),
		(wood(dice, 200, 0.04), 0.24, 0.7),
		(drum(dice, 98, 0.8, 0.3, 0.5), 0.26, 0.8)
	), 'yard', 0.3)


@sound(loud=-19)
def built_mothveil(dice):
	return in_room(mixed(
		(silk(dice, 0.5, 3600), 0, 0.4),
		(rope(dice, 0.4, 220), 0.05, 0.4),
		(flap(dice, 0.4, 380), 0.3, 0.7),
		(moths(dice, 1.0), 0.34, 0.7),
		(rubbed(dice, hz('A4'), 1.4, 0.4), 0.34, 0.7)
	), 'hall', 0.3, keep=2.6)


# ---- picked: a knock on what it is made of

@sound(takes=2, loud=-23)
def door_brinehold(dice):
	return in_room(mixed((stone(dice, 2.4), 0, 0.7), (bubbles(dice, 0.35, 24, 300, 900), 0.05, 0.7), (shell(dice, 1.4), 0, 0.4)), 'yard', 0.25)


@sound(takes=2, loud=-23)
def door_coldforge(dice):
	return in_room(mixed((iron(dice, 196, 0.12, 0.7), 0, 0.5), (clay(dice, 1.6, 0), 0, 0.5), (flames(dice, 0.5) * swell(0.5), 0.02, 0.8)), 'yard', 0.25)


@sound(takes=2, loud=-23)
def door_windhollow(dice):
	return in_room(mixed((flap(dice, 0.3, 360), 0, 0.9), (rope(dice, 0.25, 140), 0.05, 0.5), (wood(dice, 260, 0.03), 0.1, 0.4)), 'yard', 0.2)


@sound(takes=2, loud=-24)
def door_mothveil(dice):
	return in_room(mixed(
		(flap(dice, 0.25, 700), 0, 0.5),
		(told(dull(glass(dice, 0.15, 4), 5000), -21), 0.03, 0.5),
		(rubbed(dice, hz('A4'), 0.7, 0.3), 0.05, 0.6)
	), 'hall', 0.25, keep=1.6)


# ---- at work: ten or twelve seconds over and over, for as long as one stands near where the player looks

@sound(loud=-26, loop=True)
def works_brinehold(dice):
	"""A pool the tide still reaches: it breathes, drips, knocks a shell about"""
	seconds = 12.0
	out = told(lasting(dice, HARBOUR, 2.0, 40.0, seconds), -20)
	lay(out, bubbles(dice, seconds - 0.4, 7, 260, 1100), 0, 0.4)
	for _ in range(9):
		lay(out, bubble(dice, dice.uniform(900, 1700), 0.02), dice.uniform(0, seconds - 1), dice.uniform(0.2, 0.5))
	for _ in range(4):
		lay(out, shell(dice, dice.uniform(1.0, 1.6)), dice.uniform(0, seconds - 1), dice.uniform(0.04, 0.12))
	return looped(out)


@sound(loud=-26, loop=True)
def works_coldforge(dice):
	"""The mouth of a kiln, with a draught in it"""
	seconds = 12.0
	out = flames(dice, seconds, 220)
	for _ in range(3):
		lay(out, iron(dice, dice.uniform(300, 420), 0.1, 0.8), dice.uniform(0, seconds - 1.5), 0.05)
	return looped(out)


@sound(loud=-27, loop=True)
def works_windhollow(dice):
	"""Canvas, ropes, something that ought to be tied down"""
	seconds = 12.0
	out = told(bright(lasting(dice, GRASS_WIND, 9.0, 44.0, seconds), 120), -22)
	for _ in range(8):
		cloth = told(swept(FLAG, dice.uniform(0.3, 5.0), dice.uniform(0.4, 1.0), 0.65, 0.08, 0.3), -20)
		lay(out, cloth, dice.uniform(0, seconds - 1.7), dice.uniform(0.25, 0.8))
	for _ in range(5):
		lay(out, rope(dice, dice.uniform(0.5, 1.1), dice.uniform(60, 120)), dice.uniform(0, seconds - 1.6), dice.uniform(0.15, 0.4))
	for _ in range(5):
		lay(out, wood(dice, dice.uniform(300, 480), 0.02, 0.2), dice.uniform(0, seconds - 1), dice.uniform(0.05, 0.15))
	return looped(out)


@sound(loud=-28, loop=True)
def works_mothveil(dice):
	"""Threads drawn over threads, a wheel, and now and then a finger on a glass"""
	seconds = 12.0
	out = told(bright(lasting(dice, DRY_GRASS, 6.0, 40.0, seconds), 900), -26)
	# (the wheel: a dry creak that comes round again)
	for i in range(14):
		wheel = told(swept(LEATHER, one(dice, (3.7, 14.45, 15.98)), 0.4, 1.2, 0.05, 0.2), -24)
		lay(out, wheel, 0.1 + i * 0.75, dice.uniform(0.4, 0.8))
	for _ in range(5):
		tone = hz(dice.choice(('A4', 'C5', 'D5', 'F#4', 'Eb5')))
		lay(out, rubbed(dice, tone, 1.6), dice.uniform(0, seconds - 1.7), dice.uniform(0.1, 0.3))
	return looped(out)
