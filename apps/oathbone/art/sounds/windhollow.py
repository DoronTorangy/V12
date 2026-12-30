"""
The Windhollow's magic: weather, and the herd. Air, hide and rope with too much on them, thunder that was thunder, skins and horns.
What each spell does is in `packages/folk/src/heroes.ts` and `races.ts`; `<id>-hit` is where what it sent arrives.
"""
import numpy as np

from ambiences import RAIN
from book import sound
from magic import backwards, BIG, push, slowed, steam, strain, ULTIMATE
from matter import drawn_in
from raw import hit
from recorded import bright, dull, MELON_STABS, WOOD_IN_HALL
from stuff import (
	beast, bolt, bone, bones, boom, crack, drum, flap, flesh, gust, horn, HOWLING, lasting, one, rubble, rumble, stone, told, twang, whoosh, wood
)
from synth import curve, eased, in_room, mixed, steps


@sound(loud=-18)
def gathers_windhollow(dice):
	"""A roll on the skins, the air going out from under everybody, a rope that holds for now"""
	roll = [(drum(dice, 78, 0.5, 0.3, 0.4), 0.11 * i, 0.12 + 0.1 * i) for i in range(9)]
	return mixed(*roll, (drawn_in(gust(dice, 1.0, 260, 1300, 0.5)), 0, 0.9), (strain(dice, 1.0, 60), 0, 1.0))[:steps(1.05)]


# ---- the drummer's and the singer's

@sound(takes=3, loud=-18)
def quickbeat(dice):
	"""The beat that gets into the feet"""
	beat = ((0, 78, 1.0), (0.17, 124, 0.6), (0.27, 124, 0.5), (0.4, 78, 0.9), (0.57, 124, 0.7))
	return in_room(mixed(*[(drum(dice, hz, 0.7, 0.3, 0.6), at + dice.uniform(0, 0.008), loud) for at, hz, loud in beat]), 'yard', 0.12)


@sound(takes=3, loud=-17.5)
def squall(dice):
	"""A wind that has hold of something: cloth, gravel, whoever stood there"""
	return mixed(
		(push(dice, bottom=52), 0, 0.8),
		(gust(dice, 1.3, 240, 1500, 0.8), 0, 1.4),
		(whoosh(dice, 0.6, 240, 1200), 0, 0.7),
		(flap(dice, 0.5, 300), 0.05, 0.8),
		(rubble(dice, 0.7, 0.5, 18), 0.08, 0.6),
		(told(dull(bolt(dice, 1.0, 0), 700), -18), 0.1, 0.6)
	)


# ---- Stormshepherd

@sound(takes=3, loud=BIG)
def forklight(dice):
	"""It strikes, and has not had enough"""
	return in_room(mixed(
		(bolt(dice, 1.0, 0.8), 0, 1.0),
		(crack(dice, 1500, 0.1), 0.01, 0.6),
		(told(dull(bolt(dice, 1.4, 0), 500), -13), 0.12, 0.7)
	), 'valley', 0.12, keep=1.8)


@sound(takes=3, loud=-18)
def forklight_hit(dice):
	return mixed((bolt(dice, 0.4, 0.8), 0, 0.8), (flesh(dice, 0.2), 0, 0.5), (steam(dice, 0.4), 0.03, 0.4))


@sound(takes=3, loud=-14.5)
def skybreak(dice):
	"""Once, where he said"""
	return in_room(mixed(
		(bolt(dice, 1.8, 1.2), 0, 1.0),
		(boom(dice, 1.6, 30), 0.015, 0.7),
		(rubble(dice, 0.7, 1.2, 18), 0.05, 0.7),
		(told(dull(bolt(dice, 2.4, 0), 400), -12), 0.3, 0.8),
		(gust(dice, 1.6, 260, 900), 0.1, 0.5)
	), 'valley', 0.18, keep=3.6)


@sound(takes=2, loud=ULTIMATE)
def tempest(dice):
	"""Nine seconds of weather that goes where he goes"""
	seconds = 9.4
	shape = curve(seconds, ((0, 0), (0.5, 1), (8.2, 0.9), (seconds, 0)))
	rain = told(bright(lasting(dice, RAIN, 2.0, 32.0, seconds), 250), -16)
	wind = told(lasting(dice, HOWLING, 47.0, 59.5, seconds, 0.9), -17)
	layers = [
		(bolt(dice, 1.8, 1.4), 0, 1.0),
		(boom(dice, 1.6, 30), 0.02, 0.7),
		(rain * shape, 0, 0.8),
		(wind * shape, 0, 0.8),
		(rumble(dice, seconds, 70, 0.4), 0, 0.8)
	]
	at = 0.9
	while at < 8.2:
		near = dice.uniform(0, 1.0)
		struck = bolt(dice, dice.uniform(0.9, 2.0), near)
		layers.append((struck if near > 0.5 else told(dull(struck, 700), -10), at, dice.uniform(0.4, 0.8)))
		at += dice.uniform(0.55, 1.15)
	for _ in range(5):
		layers.append((strain(dice, 1.0, dice.uniform(50, 90)), dice.uniform(0.6, 7.4), 0.8))
	return eased(in_room(mixed(*layers)[:steps(seconds)], 'valley', 0.12, keep=10.0), 0.001, 0.8)


# ---- Skyquiver

@sound(takes=3, loud=-16.5)
def fanquill(dice):
	"""Nine off one string"""
	arrows = [(whoosh(dice, dice.uniform(0.22, 0.34), 900, dice.uniform(2200, 3600), 0.28, 0.8), 0.008 * i, 0.35) for i in range(9)]
	return mixed((told(twang(dice, 100, 0.5), -13), 0, 1.0), (wood(dice, 240, 0.03), 0, 0.5), *arrows)


@sound(takes=3, loud=BIG)
def updraft(dice):
	"""The ground wind takes them, up"""
	return mixed(
		(push(dice, bottom=48), 0, 1.0),
		(gust(dice, 1.6, 260, 1700, 0.9), 0, 1.3),
		(told(backwards(slowed(whoosh(dice, 0.7, 260, 1100), 0.6), 0.1, 0.05), -15), 0, 0.8),
		(rubble(dice, 0.6, 0.6, 16), 0.02, 0.7),
		(flap(dice, 0.5, 300), 0.2, 0.9)
	)


@sound(takes=2, loud=ULTIMATE)
def arrowfall(dice):
	"""She shoots at the sun; half a second later it answers, for five"""
	layers = [(told(twang(dice, 84, 0.8), -10), 0, 1.0), (strain(dice, 0.5, 60), 0, 0.5), (whoosh(dice, 0.7, 260, 1500), 0, 0.9), (push(dice, bottom=44), 0, 0.8)]
	at = 0.55
	while at < 5.5:
		lands = one(dice, (WOOD_IN_HALL, WOOD_IN_HALL, MELON_STABS))
		place = one(dice, (0.22, 3.52, 4.03, 8.34)) if lands == WOOD_IN_HALL else one(dice, (3.6, 4.94, 14.15))
		stuck = told(hit(lands, place, 0.12, 0.7, dice.uniform(1.0, 1.5)), -17)
		layers.append((mixed(
			(whoosh(dice, 0.2, 900, dice.uniform(2400, 4600)), 0, 0.5),
			(stuck, 0.13, 1.0),
			(push(dice, bottom=95), 0.13, 0.3)
		), at, dice.uniform(0.25, 0.8)))
		at += dice.exponential(0.045)
	air = told(gust(dice, 5.2, 300, 1800, 0.3) * curve(5.2, ((0, 0), (0.4, 1), (4.6, 0.9), (5.2, 0))), -17)
	return in_room(mixed(*layers, (air, 0.3, 0.8)), 'yard', 0.1)


# ---- Herdfather

@sound(takes=3, loud=BIG)
def antlertoss(dice):
	"""Bone under somebody, and up"""
	return in_room(mixed(
		(beast(dice, 84, 0.7), 0, 0.7),
		(flesh(dice, 0.4), 0.02, 1.0),
		(bone(dice, 2.4), 0.02, 0.9),
		(push(dice, bottom=48), 0.02, 0.8),
		(whoosh(dice, 0.6, 260, 1000, 0.4, 1.4), 0.08, 0.8),
		(flap(dice, 0.4, 340), 0.18, 0.7)
	), 'yard', 0.1)


@sound(takes=2, loud=BIG)
def gatherhorn(dice):
	"""A horn that every one of the herd knows: a fifth, from below, and the herd's feet in it"""
	feet = [(told(slowed(stone(dice, 2.2), 0.7), -20), 0.7 + 0.13 * i + dice.uniform(0, 0.05), dice.uniform(0.3, 0.7)) for i in range(12)]
	return in_room(mixed(
		(horn(dice, 146.8, 0.75, 1.2), 0, 0.8),
		(horn(dice, 220, 2.0, 1.3), 0.52, 0.9),
		(horn(dice, 110, 2.0, 0.9), 0.52, 0.6),
		*feet
	), 'valley', 0.25, keep=3.6)


@sound(takes=2, loud=ULTIMATE)
def stampede(dice):
	"""All the herds there ever were: heard before they are seen, over you, and gone"""
	seconds = 3.8
	layers = [(horn(dice, 110, 1.6, 1.2), 0, 0.7), (rumble(dice, seconds, 80, 0.4), 0, 2.0)]
	shape = lambda at: np.exp(-(((at - 1.3) / 0.95) ** 2))
	at = 0.05
	while at < 3.5:
		hoof = mixed((stone(dice, dice.uniform(1.6, 3.0)), 0, 0.8), (push(dice, bottom=50), 0, 0.9))
		layers.append((hoof, at, shape(at) * dice.uniform(0.35, 0.9)))
		at += dice.exponential(0.022)
	for _ in range(5):
		layers.append((beast(dice, dice.uniform(60, 100), 0.8), dice.uniform(0.5, 2.0), 0.4))
	dust = rubble(dice, 2.8, 1.0, 40)
	return in_room(mixed(*layers, (dust, 0.5, 0.8), (bones(dice, 1.8, 20, 2.0), 0.6, 0.5)), 'valley', 0.15, keep=5.0)


@sound(takes=3, loud=-16)
def stampede_hit(dice):
	return mixed(
		(flesh(dice, 0.4), 0, 1.0),
		(bone(dice, 2.2), 0, 0.8),
		(push(dice, bottom=42), 0, 1.0),
		(stone(dice, 2.2), 0.02, 0.8),
		(flap(dice, 0.2, 380), 0.03, 0.5)
	)
