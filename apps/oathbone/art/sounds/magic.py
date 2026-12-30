"""
What magic is made of here. Nothing in it is a tone out of a machine: a thing one could touch (water, coals, hide, silk, bone), and on top of
it, or under it, the same or another thing gone wrong: backwards, too slow, too low, breathing.

Each people has its own stuff, so that one hears with eyes shut whose spell it was: the Brinehold hulls that groan, chains and shells; the
Coldforge bellows, coals, glaze that cracks and steam; the Windhollow hide and rope under strain, real thunder, skins and horns; the
Mothveil silk, wings, a finger on the rim of a glass, breath; the Dreadmarrow what is wet, bone, breath drawn in, voices backwards, and a
note more felt than heard.
"""
import numpy as np

from matter import thump
from raw import pitched, stretch, swept
from recorded import bright, dull, firm, WINGS
from stuff import crackle, CROWD_AH, flap, GHOST, glass, ICE, lasting, one, rope, told, whoosh
from synth import eased, fading, lay, length, mixed, steps, swell

# how loud each rank is (LUFS): a unit's spell is small, a hero's is clear, one a minute may take the whole field
UNIT = -19.5
BIG = -15.5
ULTIMATE = -13.5

HAWSERS = 500143
FENDERS = 500009
WHALE = 171945
BELLOWS = 567083
STEAM = 457294
STEAM_JET = 234782
GLASS_RIM = 447799
GLASS_RIMS = 396293
MOTH = 693457
BEES = 553728
KARGYRAA = 732443
BOWED_CYMBAL = 215571
BOWED_LOW = 266414
CELLO_SCRAPED = 812571
GASPS = 835484
GURGLE = 476437
SINK = 452377
SLAB = 738784


# ---- what is done to a thing to make it wrong

def backwards(sound, start=0.01, end=0.02):
	"""From its end to its beginning: it comes, and stops"""
	return eased(sound[::-1], start, end)


def slowed(sound, pitch=0.5):
	"""The same, too slow and too low"""
	return pitched(sound, pitch)


def pulsing(dice, sound, every=0.16, deep=0.6):
	"""It comes and goes, like breath or a wing: never quite even"""
	size = len(sound)
	turn = np.cumsum(np.interp(np.arange(size), np.linspace(0, size, 12), dice.uniform(0.8, 1.25, 12))) / (every * 44100)
	return sound * (1 - deep * (0.5 + 0.5 * np.cos(2 * np.pi * turn)))


# ---- Brinehold

def hull(dice, seconds=1.4, deep=1.0):
	"""A ship's side with the sea leaning on it"""
	name, at, long = one(dice, ((HAWSERS, 13.4, 6.8), (HAWSERS, 30.99, 1.9), (FENDERS, 60.5, 9.0), (FENDERS, 73.0, 10.0), (FENDERS, 18.7, 5.4)))
	pitch = 0.62 / deep
	start = at + dice.uniform(0, max(long - seconds * pitch, 0))
	return told(dull(swept(name, start, min(long, seconds * pitch), pitch, 0.06, min(0.5, seconds * 0.35)), 1500), -15)


def whale(dice, seconds=1.8, pitch=0.8):
	"""Something answers from below"""
	at = one(dice, (6.3, 7.2, 10.9, 11.7, 12.4))
	return told(swept(WHALE, at, min(seconds * pitch, 3.0), pitch, 0.15, min(0.8, seconds * 0.4)), -15)


# ---- Coldforge

def bellows(dice, seconds=0.7, pitch=0.9):
	"""One breath of the bellows into the coals"""
	at = one(dice, (1.7, 4.42, 5.24, 6.12, 6.9, 7.86, 9.02))
	air = swept(BELLOWS, at, min(seconds * pitch, 0.8), pitch, 0.02, 0.2)
	glow = crackle(dice, seconds) * swell(seconds, 0.6, 1.2)
	return told(mixed((firm(air, 2), 0, 1.0), (glow, 0.08, 0.5)), -15)


def steam(dice, seconds=0.8):
	"""Water on something that glows"""
	name, at = one(dice, ((STEAM, 0.05), (STEAM, 9.45), (STEAM_JET, 0.3)))
	jet = dull(swept(name, at, min(seconds, 1.1), 0.75, 0.01, 0.2), 6000)
	return told(jet * fading(length(jet), seconds * 0.35), -18)


def crazed(dice, seconds=0.6, low=1.0):
	"""Glaze taking its cracks: many small ones running through it, dry and close"""
	out = np.zeros(steps(seconds + 0.3))
	for at in np.sort(dice.uniform(0, 1, 5) ** 1.4) * seconds:
		crack = swept(ICE, one(dice, (8.75, 36.45, 37.62, 69.02)), 0.22, dice.uniform(0.6, 0.85) * low, 0.001, 0.12)
		lay(out, told(crack, -18), at, dice.uniform(0.4, 1))
	return told(mixed((out, 0, 1.0), (dull(slowed(glass(dice, 0.3), 0.5 * low), 3000), 0, 0.25)), -17)


# ---- Windhollow

def strain(dice, seconds=0.8, hz=85):
	"""Hide and rope with too much on them"""
	return told(mixed((rope(dice, seconds, hz), 0, 1.0), (rope(dice, min(seconds, 0.28), 200), seconds * 0.45, 0.8)), -19)


# ---- Mothveil

def rubbed(dice, hz=440, seconds=1.4, peak=0.6, apart=0.012):
	"""A wet finger on the rim of a glass, and on another that is not quite in tune with it"""
	out = np.zeros(steps(seconds))
	for off in (1, 1 + apart, 1 - apart * 0.7):
		pitch = hz * off / 887
		out += fitted_to(lasting(dice, GLASS_RIM, 0.9, 3.8, seconds, pitch), seconds) * dice.uniform(0.6, 1)
	return told(eased(out * fitted_to(swell(seconds, peak, 1.4), seconds), 0.08, min(0.4, seconds * 0.35)), -18)


def fitted_to(sound, seconds):
	size = steps(seconds)
	return sound[:size] if len(sound) >= size else np.concatenate([sound, np.zeros(size - len(sound))])


def rims(dice, seconds=3.0, pitch=0.5):
	"""A whole table of them, and the room they stand in"""
	return told(bright(eased(lasting(dice, GLASS_RIMS, 0.5, 11.5, seconds, pitch), 0.2, seconds * 0.35), 90), -18)


def moths(dice, seconds=1.0, pitch=0.45):
	"""Wings, many and dry, close to the ear"""
	small = bright(lasting(dice, MOTH, 10.2, 17.2, seconds, pitch), 600)
	large = bright(swept(WINGS, one(dice, (25.4, 33.9)), min(seconds, 2.6), one(dice, (0.9, 1.0, 1.15)), 0.05, 0.3), 250)
	return told(mixed((told(dull(small, 7000), -18), 0, 1.0), (told(large, -18), 0, 0.8)), -17)


# ---- Dreadmarrow

def note(dice, seconds=2.0, hz=46, peak=0.3, open_=700):
	"""The note under all of theirs: one throat, far lower than a throat goes. One feels it before one hears it"""
	sung = lasting(dice, KARGYRAA, 1.3, 8.8, seconds, hz / 69)
	return told(eased(dull(sung, open_) * fitted_to(swell(seconds, peak, 1.0), seconds), 0.04, min(1.0, seconds * 0.35)), -13)


def gasp(dice, seconds=0.5, pitch=0.75):
	"""Breath drawn in, sharp, by somebody who will not let it out again"""
	at = one(dice, (3.33, 5.1, 8.15, 10.35, 12.25, 14.63))
	return told(bright(swept(GASPS, at, 0.32, pitch * min(1.0, 0.32 / (seconds * pitch) * 1.3), 0.03, 0.04), 120), -16)


def unsaid(dice, seconds=1.0, pitch=0.7):
	"""Voices, backwards: a crowd that swells and stops where a word would begin"""
	crowd = lasting(dice, CROWD_AH, 2.0, 6.6, seconds, pitch * dice.uniform(0.94, 1.05))
	near = stretch(GHOST, dice.uniform(6.0, 13.0), seconds * 0.8)[::-1]
	rising = np.linspace(0, 1, steps(seconds)) ** 2.2
	near = eased(bright(pitched(near, 0.8), 300), 0.1, 0.02)
	return told(eased(fitted_to(mixed((told(crowd, -18), 0, 1.0), (told(near, -18), 0, 0.6)), seconds) * rising, 0.05, 0.015), -16)


def scraped(dice, seconds=1.2, hz=150):
	"""A bow drawn over metal that was never meant to sing"""
	name, first, last, tone = one(dice, ((BOWED_CYMBAL, 2.2, 9.0, 298), (BOWED_LOW, 1.0, 20.0, 200), (CELLO_SCRAPED, 11.6, 14.0, 290)))
	metal = lasting(dice, name, first, last, seconds, hz / tone)
	return told(eased(metal * fitted_to(swell(seconds, 0.55, 1.3), seconds), 0.05, seconds * 0.3), -17)


def gurgle(dice, seconds=0.6, pitch=0.7):
	"""Air through what should not be there"""
	name, at = one(dice, ((GURGLE, 1.36), (GURGLE, 2.2), (GURGLE, 2.95), (SINK, 7.5), (SINK, 8.6)))
	return told(dull(swept(name, at, min(seconds * pitch, 1.4), pitch, 0.01, min(0.2, seconds * 0.3)), 3200), -16)


def dragged(dice, seconds=1.0, pitch=0.7):
	"""A slab of stone moved over stone"""
	at = one(dice, (8.25, 11.35, 16.95, 22.3, 22.85))
	return told(swept(SLAB, at, min(seconds * pitch, 1.2), pitch, 0.02, min(0.25, seconds * 0.3)), -16)


def swarm(dice, seconds=0.8, pitch=0.8):
	"""Small things with wings, inside something"""
	return told(eased(dull(lasting(dice, BEES, 12.0, 24.0, seconds, pitch), 3500), 0.05, seconds * 0.35), -20)


def thrown(dice):
	"""An arm, a sleeve, and what left the hand"""
	return mixed((flap(dice, 0.18, 460), 0, 0.6), (whoosh(dice, 0.42, 420, 1900), 0.03, 1.0), (thump(dice, 160, 80, 0.14), 0.02, 0.4))


def push(dice, loud=1.0, bottom=36):
	"""The weight under a spell: air moved, no more"""
	return thump(dice, 120, bottom, 0.45, 0.4) * loud
