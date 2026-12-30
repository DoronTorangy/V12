"""
What each land sounds like when nobody does anything: loops of about fifty seconds, in two columns, made so that the end runs into the start.

Each has a bed (the sea at a harbour mouth, rain, wind in dry grass, a fire), recorded somewhere, and over it things that happen now and
then, at places of their own.
"""
import numpy as np

from book import ambience
from raw import hit, quieted, swept
from recorded import bright, CHAIN, DEBRIS, dull, WINGS
from stuff import (
	beast, bone, bubble, CAMP_FIRE, EARTH, FLAG, GRASS_WIND, HOWLING, iron, lasting, one, PORT_WAVES, rope, rubble, THUNDER_DRY, told, wood
)
from synth import highs, in_room, lay, looped, lows, panned, RATE, steady_loudness, through, times, wander

LONG = 54.0
SEAM = 4.0

RAIN = 204958
HARBOUR = 561815
DRY_GRASS = 215853
CRICKETS = 333221
SNOW_WIND = 473815
BARE_TREES = 719095
GULLS = 462462
LARK = 244357
OWL = 465697


def bed(dice, name, first, last, loud, pitch=1.0):
	"""Something that goes on under all of it, in two columns, so loud (LUFS)"""
	sound = lasting(dice, name, first, last, LONG, pitch, wide=True)
	return sound * 10 ** ((loud - steady_loudness(sound)) / 20)


def drifting(dice, every, low, high):
	"""How strong it is as it goes"""
	return wander(dice, LONG, every, low, high)[:, None]


def scattered(dice, base, make, count, loud, room=None, wet=0.4, spread=0.9, last=3.0):
	"""A thing that happens `count` times in it, each at a place and a distance of its own"""
	seconds = len(base) / RATE
	for i in range(count):
		at = (i + dice.uniform(0.1, 0.9)) * (seconds - last) / count
		sound = make()
		if room:
			sound = in_room(sound, room, wet)
		lay(base, panned(sound, dice.uniform(-spread, spread)), at, dice.uniform(*loud))
	return base


def humming(dice, tones):
	"""A low note of the land itself, a little otherwise at each ear: (Hz, loudness, how far apart the ears are)"""
	at = times(LONG)
	return np.stack([sum(np.sin(2 * np.pi * tone * (1 + off * side) * at) * loud for tone, loud, off in tones) for side in (-1, 1)], axis=1)


# ---- who lives there

def gull(dice):
	"""One, some way off"""
	at, long = one(dice, ((7.0, 1.6), (9.9, 1.8), (22.2, 1.7), (24.6, 1.8), (28.0, 1.2)))
	return told(quieted(bright(swept(GULLS, at, long, dice.uniform(0.9, 1.02), 0.05, 0.4), 900), -30), -14)


def lark(dice):
	"""A lark, high up, who has no intention of stopping"""
	return told(bright(swept(LARK, dice.uniform(6.0, 14.0), dice.uniform(4.0, 6.0), 1.0, 0.8, 1.5), 2000), -14)


def owl(dice):
	"""Something in the wood that asks a question"""
	return told(bright(swept(OWL, one(dice, (0.1, 1.9)), 2.2, dice.uniform(0.86, 0.96), 0.05, 0.4), 400), -14)


def thunder(dice):
	"""A long way off, over the water"""
	return told(dull(swept(THUNDER_DRY, one(dice, (1.8, 6.1)), 6.0, 0.75, 0.3, 3.0), 260), -14)


def flag(dice):
	"""Heavy cloth in the wind"""
	return told(swept(FLAG, dice.uniform(0.3, 5.0), dice.uniform(0.6, 1.4), dice.uniform(0.6, 0.8), 0.1, 0.4), -14)


# ---- the lands

@ambience(loud=-23)
def ambience_coast(dice):
	"""I. A storm at dawn, the sea on both sides of the road"""
	sea = bed(dice, PORT_WAVES, 5.0, 38.0, -23)
	far = bed(dice, PORT_WAVES, 38.0, 58.5, -27, 0.72)
	out = sea + far[:, ::-1] + bed(dice, RAIN, 2.0, 32.0, -25)
	scattered(dice, out, lambda: thunder(dice), 3, (0.5, 0.9), 'valley', 0.3, last=8)
	scattered(dice, out, lambda: gull(dice), 4, (0.05, 0.1), 'valley', 0.5)
	return looped(out, SEAM)


@ambience(loud=-26)
def ambience_harbor(dice):
	"""II. A harbour going from gold to blue: water under boards, ropes, gulls coming home, a small bell"""
	out = bed(dice, HARBOUR, 2.0, 40.0, -26)
	scattered(dice, out, lambda: bubble(dice, dice.uniform(300, 700)), 14, (0.05, 0.16))
	scattered(dice, out, lambda: rope(dice, dice.uniform(0.9, 1.8), dice.uniform(38, 70)), 7, (0.12, 0.35), 'yard', 0.3)
	scattered(dice, out, lambda: wood(dice, dice.uniform(150, 260), 0.05), 8, (0.05, 0.16), 'yard', 0.4)
	scattered(dice, out, lambda: gull(dice), 6, (0.04, 0.12), 'valley', 0.6)
	scattered(dice, out, lambda: told(hit(479985, 5.05, 3.4, 0.5, 1.6), -14), 3, (0.03, 0.06), 'valley', 0.7, last=6)
	return looped(out, SEAM)


@ambience(loud=-26)
def ambience_grass(dice):
	"""III. Noon, high wind in grass as tall as a man; larks over it"""
	blades = through(bed(dice, DRY_GRASS, 6.0, 40.0, -25), highs(120, 1))
	air = through(bed(dice, GRASS_WIND, 9.0, 44.0, -30), highs(90, 1))
	out = blades * drifting(dice, 2.6, 0.6, 1.2) + air
	scattered(dice, out, lambda: lark(dice), 6, (0.05, 0.13), 'valley', 0.3, last=8)
	scattered(dice, out, lambda: flag(dice), 3, (0.05, 0.12))
	return looped(out, SEAM)


@ambience(loud=-28)
def ambience_mothwood(dice):
	"""IV. The night that does not end: crickets, an owl, wings, drops, and under it a note"""
	out = bed(dice, CRICKETS, 1.0, 34.0, -30, 0.92)
	out += through(bed(dice, BARE_TREES, 11.0, 34.0, -34), highs(70, 1)) * drifting(dice, 5.0, 0.4, 1.3)
	out += humming(dice, ((73.4, 0.5, 0.001), (110.2, 0.3, 0.0012), (155.6, 0.1, 0.0015))) * drifting(dice, 6, 0.2, 1) * 0.03
	scattered(dice, out, lambda: owl(dice), 4, (0.06, 0.12), 'valley', 0.7, last=6)
	scattered(dice, out, lambda: bubble(dice, dice.uniform(900, 1500)), 12, (0.04, 0.12), 'cave', 0.4, last=5)
	scattered(dice, out, lambda: told(dull(swept(WINGS, one(dice, (25.4, 34.0)), 0.8, 1.4, 0.05, 0.3), 2600), -18), 6, (0.06, 0.18))
	scattered(dice, out, lambda: rope(dice, dice.uniform(0.8, 1.6), 50), 4, (0.05, 0.12), 'valley', 0.6, last=5)
	return looped(out, SEAM)


@ambience(loud=-24)
def ambience_mountain(dice):
	"""V. Snow and ash in the wind; a long way down, something that burns"""
	out = through(bed(dice, SNOW_WIND, 10.0, 46.0, -26), highs(45, 1))
	out += bed(dice, HOWLING, 47.0, 59.5, -28, 0.8) * drifting(dice, 4.0, 0.1, 1.2)
	out += through(bed(dice, EARTH, 1.0, 16.0, -24, 0.8), lows(120, 2)) * drifting(dice, 2.5, 0.4, 1.0)
	scattered(dice, out, lambda: dull(iron(dice, dice.uniform(80, 120), 0.8, 2.6), 900), 5, (0.1, 0.24), 'cave', 0.7, last=8)
	scattered(dice, out, lambda: dull(rubble(dice, 1.4, 1.6), 1800), 4, (0.12, 0.3), 'valley', 0.6, last=6)
	return looped(out, SEAM)


@ambience(loud=-27)
def ambience_meeting(dice):
	"""The meeting place, before anybody has said anything: thin wind, a lark or two, cloth, a chain, the stone's own note"""
	out = through(bed(dice, GRASS_WIND, 9.0, 44.0, -28), highs(80, 1))
	out += through(bed(dice, DRY_GRASS, 6.0, 40.0, -33), highs(200, 1)) * drifting(dice, 2.6, 0.3, 1.2)
	out += humming(dice, ((146.8, 0.5, 0.0006), (220.2, 0.35, 0.0008), (440.5, 0.1, 0.001))) * drifting(dice, 5.0, 0.1, 1) * 0.03
	scattered(dice, out, lambda: lark(dice), 3, (0.03, 0.08), 'valley', 0.5, last=8)
	scattered(dice, out, lambda: flag(dice), 9, (0.08, 0.2), 'yard', 0.2)
	scattered(dice, out, lambda: told(dull(swept(CHAIN, one(dice, (2.5, 7.1, 8.6)), 0.5, 0.7, 0.01, 0.2), 4000), -14), 4, (0.03, 0.07), 'yard', 0.4)
	return looped(out, SEAM)


@ambience(loud=-27)
def ambience_menu(dice):
	"""A fire at night, and nobody at it but you"""
	fire = through(bed(dice, CAMP_FIRE, 1.0, 34.0, -28), lows(7000, 1))
	air = through(bed(dice, BARE_TREES, 11.0, 34.0, -33), highs(60, 1)) * drifting(dice, 5.0, 0.4, 1.2)
	out = fire + air + bed(dice, CRICKETS, 1.0, 34.0, -42, 0.92)
	scattered(dice, out, lambda: wood(dice, dice.uniform(180, 300), 0.04), 4, (0.04, 0.09), 'near', 0.3, 0.3)
	scattered(dice, out, lambda: owl(dice), 2, (0.03, 0.06), 'valley', 0.9, last=6)
	return looped(out, SEAM)


@ambience(loud=-25)
def ambience_dead(dice):
	"""Where the demons rule: nothing that lives is heard. Wind with nothing in its way, bare wood, a low note, something under the ground"""
	out = through(bed(dice, BARE_TREES, 11.0, 40.0, -27, 0.8), highs(60, 1))
	out += bed(dice, HOWLING, 47.0, 59.5, -31, 0.6) * drifting(dice, 5.0, 0.1, 1.2)
	out += humming(dice, ((49.0, 0.6, 0.0015), (51.9, 0.5, 0.001), (98.6, 0.16, 0.002))) * drifting(dice, 6, 0.15, 1) * 0.07
	scattered(dice, out, lambda: rope(dice, dice.uniform(1.0, 2.2), dice.uniform(30, 52)), 9, (0.1, 0.3), 'valley', 0.6)
	scattered(dice, out, lambda: wood(dice, dice.uniform(120, 240), 0.05), 6, (0.05, 0.14), 'valley', 0.5)
	scattered(dice, out, lambda: bone(dice, dice.uniform(0.9, 1.6)), 6, (0.05, 0.12), 'valley', 0.5)
	scattered(dice, out, lambda: dull(beast(dice, dice.uniform(44, 56), 2.6), 420), 4, (0.06, 0.13), 'cave', 0.8, last=7)
	scattered(dice, out, lambda: dull(told(swept(DEBRIS, 1.5, 1.6, 0.6, 0.2, 0.9), -18), 1200), 5, (0.05, 0.13), 'cave', 0.5, last=5)
	return looped(out, SEAM)
