"""
The end of a land and of the kingdoms on it: the air over ground that has died, what flees from it, houses that burn and come down, great
things that fall, the bell of a town for as long as somebody rings it.
"""
import numpy as np

from book import sound
from matter import thump
from raw import hit, swept
from recorded import bright, BROKEN_POLES, DEBRIS, dull, HOUSE_DOWN, HOUSE_DOWN_FAST, of, PLYWOOD, ROCKSLIDE, TRUNK_DROPPED
from ruins import BUILDING_DOWN, ground
from stuff import (
	BIG_SPLASH, crack, crackle, DOOR_CREAK, flames, flap, iron, lasting, PORT_WAVES, rope, rubble, rumble, SHIP_CREAK, splinters, stone, told, wood
)
from synth import curve, driven, eased, fading, in_room, lay, looped, mixed, steps, swell

CROWS = 436788
ONE_CROW = 741366
FUNERAL_BELL = 329324


def groan(dice, take, seconds):
	"""What is about to give way: great timbers, rising"""
	low = of(take, (SHIP_CREAK, 2.1), (DOOR_CREAK, 18.9), (SHIP_CREAK, 13.4), (DOOR_CREAK, 32.1))
	pitch = 0.5
	return dull(swept(*low, seconds * pitch, pitch, 0.15, 0.3), 1800)


# ---- the land

@sound(takes=3, loud=-21)
def crows_leave(dice, take):
	"""What lived in a wood goes, all at once"""
	out = np.zeros(steps(3.4))
	for _ in range(dice.integers(14, 20)):
		lay(out, flap(dice, dice.uniform(0.12, 0.24), dice.uniform(300, 620)), dice.uniform(0, 1.6), dice.uniform(0.15, 0.5))
	many = bright(swept(CROWS, of(take, 14.7, 17.7, 11.0), 1.6, 0.95, 0.02, 0.5), 500)
	near = bright(swept(ONE_CROW, of(take, 0.08, 1.12, 2.86), 0.95, of(take, 0.92, 1.0, 0.86), 0.01, 0.15), 400)
	lay(out, told(many, -18), 0.15)
	lay(out, told(near, -19), of(take, 0.5, 0.25, 0.9))
	return in_room(out * fading(3.4, 1.6), 'valley', 0.2)


@sound(takes=3, loud=-24)
def ground_dies(dice, take):
	"""The front as it comes: dry stalks, roots that tear, a breath out of the ground"""
	long = 2.6
	return mixed(
		(crackle(dice, long, 46, 2000), 0, 0.7),
		(told(swept(BROKEN_POLES, of(take, 36.7, 28.6, 52.6), 1.4, 0.55, 0.2, 0.8), -20), 0.1, 0.6),
		(rope(dice, long, 44), 0, 0.8),
		(rumble(dice, long, 90, 0.4), 0, 0.8)
	)[:steps(long)] * swell(long, 0.4, 0.9)


# ---- houses

@sound(loud=-22, loop=True)
def house_burns(dice):
	"""Nine seconds of a house on fire, over and over"""
	long = 9.0
	out = flames(dice, long, 210) + 0.5 * crackle(dice, long, 20, 1900)
	for _ in range(4):
		lay(out, wood(dice, dice.uniform(130, 230), 0.05), dice.uniform(0.4, long - 1), 0.35)
	return looped(out, 1.5)


@sound(takes=4, loud=-19)
def house_cracks(dice, take):
	"""A beam goes, plaster comes down"""
	beam = of(take, (PLYWOOD, 10.1), (BROKEN_POLES, 36.75), (PLYWOOD, 13.38), (BROKEN_POLES, 28.7))
	return in_room(mixed(
		(crack(dice, 900, 0.09), 0, 1.0),
		(told(hit(*beam, 0.8, 0.6, 0.72), -16), 0.01, 1.0),
		(wood(dice, 120, 0.09, 0.6), 0.02, 0.6),
		(told(dull(swept(DEBRIS, of(take, 2.0, 1.4, 2.5, 0.8), 1.2, 0.9, 0.1, 0.7), 3500), -20), 0.15, 0.7)
	), 'yard', 0.12)


@sound(takes=4, loud=-15)
def house_falls(dice, take):
	"""The beams, then the roof, then the walls after it; dust settles"""
	down, at, pitch = of(take, (HOUSE_DOWN, 0.2, 0.85), (BUILDING_DOWN, 0.2, 0.8), (HOUSE_DOWN_FAST, 0.05, 0.75), (HOUSE_DOWN, 1.8, 0.8))
	return in_room(mixed(
		(told(groan(dice, take, 0.9), -20), 0, 0.8),
		(splinters(dice, 0.6), 0.45, 0.6),
		(crack(dice, 800, 0.1), 0.62, 0.7),
		(told(swept(down, at, 2.6, pitch, 0.01, 1.2), -12), 0.82, 1.0),
		(told(ground(dice, take), -12), 0.95, 0.9),
		(rubble(dice, 2.4, 1.6), 1.1, 0.7),
		*[(stone(dice, dice.uniform(0.7, 1.6)), dice.uniform(1.6, 3.0), dice.uniform(0.2, 0.5)) for _ in range(4)]
	), 'yard', 0.15, keep=4.6)


# ---- great things

@sound(takes=2, loud=-17)
def great_groans(dice, take):
	"""It is still up, and everybody who hears it looks"""
	long = 3.2
	cracks = [(crack(dice, dice.uniform(500, 900), 0.12), dice.uniform(0.6, long - 0.4), dice.uniform(0.3, 0.8)) for _ in range(6)]
	return in_room(mixed(
		(told(groan(dice, take, long), -16), 0, 1.0),
		(told(groan(dice, take + 2, long * 0.8), -18), 0.5, 0.8),
		(rumble(dice, long, 60, 0.7), 0, 1.2),
		(rubble(dice, 1.6, 1.4), 1.4, 0.4),
		*cracks
	), 'valley', 0.2)


def great(dice, take):
	stones = [(stone(dice, dice.uniform(1.4, 2.6)), 0.5 + dice.uniform(0, 1) ** 1.5 * 3.8, dice.uniform(0.3, 0.8)) for _ in range(9)]
	return mixed(
		(told(ground(dice, take), -9), 0.03, 1.0),
		(told(hit(ROCKSLIDE, 7.85, 3.0, 0.6, of(take, 0.55, 0.5)), -12), 0.05, 1.0),
		(told(swept(BUILDING_DOWN, of(take, 0.2, 1.8), 2.8, 0.6, 0.01, 2.0), -12), 0.1, 0.9),
		(told(swept(DEBRIS, of(take, 0.1, 0.6), 3.4, 0.62, 0.05, 2.5), -14), 0.4, 0.9),
		(rumble(dice, 5.0, 80, 0.15), 0, 2.0),
		(thump(dice, 90, 24, 1.2, 1.0), 0.05, 0.6),
		*stones
	)


@sound(takes=2, loud=-12)
def great_falls(dice, take):
	"""A tower, a hall: the first blow, the roar after it, the last stones long after"""
	return in_room(great(dice, take), 'valley', 0.25, keep=7.5)


@sound(takes=1, loud=-12)
def great_slides(dice, take):
	"""And one that goes into the water"""
	water = [(told(hit(BIG_SPLASH, 0.0, 1.5, 0.6, pitch), -13), at, 1.0) for at, pitch in ((0.9, 0.62), (1.5, 0.5), (2.4, 0.56))]
	sea = told(lasting(dice, PORT_WAVES, 34.5, 38.0, 4.5, 0.75) * curve(4.5, ((0, 0), (0.9, 1), (4.5, 0))), -16)
	return in_room(mixed((great(dice, take), 0, 1.0), *water, (sea, 1.2, 1.0)), 'valley', 0.25, keep=8.5)


# ---- the bell

@sound(takes=2, loud=-20)
def town_bell(dice, take):
	"""Rung in alarm: heard from the square to the farms"""
	return in_room(hit(FUNERAL_BELL, of(take, 14.7, 7.58), 3.6, 0.5, of(take, 0.9, 0.82)), 'valley', 0.12, keep=4.4)


@sound(takes=1, loud=-14)
def bell_falls(dice, take):
	"""The last of it: through the floors of its tower, and then nothing"""
	layers = [(told(eased(hit(FUNERAL_BELL, 0.52, 0.7, 0.6, 0.6), 0.001, 0.3), -16), 0, 0.8)]
	for at, loud, strike in ((0.55, 0.7, 21.7), (1.0, 0.9, 7.58), (1.6, 1.3, 0.52)):
		layers += [
			(told(hit(TRUNK_DROPPED, 0.68, 0.7, 0.6, 0.8), -14), at, loud),
			(splinters(dice, 0.5), at, loud * 0.7),
			(iron(dice, 210, 0.4, 1.4), at, loud * 0.5),
			(told(hit(FUNERAL_BELL, strike, 1.0, 0.7, 0.62), -15), at, loud * 0.7)
		]
	return in_room(mixed(
		*layers,
		(told(driven(hit(FUNERAL_BELL, 0.52, 2.6, 0.7, 0.5), 1.5), -13), 1.6, 0.9),
		(told(ground(dice, take), -11), 1.6, 1.0),
		(rubble(dice, 1.6, 1.4), 1.7, 0.5)
	), 'valley', 0.2, keep=5.2)
