"""
The few things that are still made by numbers: the low thump under a blow, and what the old music is played on (`instruments.py`). All else is cut
from recordings (`stuff.py`, `recorded.py`, `magic.py`).
"""
import numpy as np
from synth import (
	band, curve, driven, eased, fading, highs, lows, mixed, modes, noise, RATE, steps, sung, TAU, through, times, wander
)

# ---- the starts of things

def click(dice, bright=3000, seconds=0.006):
	"""Two hard things meeting: over before it is heard as anything"""
	return eased(through(noise(dice, seconds + 0.02), highs(bright)) * fading(seconds + 0.02, seconds / 3), 0.0004, 0.004) * 2


# ---- weight

def thump(dice, top=140, bottom=45, seconds=0.35, dirt=0.4):
	"""The weight of a blow: a tone falling fast, and the air it moves"""
	at = times(seconds)
	hz = bottom + (top - bottom) * np.exp(-at / (seconds * 0.13))
	body = driven(sung(hz) * fading(seconds, seconds * 0.2), 2.2)
	air = through(noise(dice, seconds), lows(top * 3.5, 2)) * fading(seconds, seconds * 0.09) * 3
	return eased(body + air * dirt, 0.0015, seconds * 0.3)


def iron(dice, hz=420, half=0.35, seconds=1.6):
	"""Heavy iron struck: low, rough, long"""
	ratios = (1, 1.58, 2.24, 2.92, 3.74, 4.61, 5.9, 7.3, 9.1)
	partials = []
	for i, ratio in enumerate(ratios):
		tone = hz * ratio * dice.uniform(0.985, 1.015)
		partials.append((tone, 0.9 / (1 + 0.35 * i), half / (1 + 0.32 * i)))
		partials.append((tone * dice.uniform(1.002, 1.008), 0.5 / (1 + 0.35 * i), half / (1 + 0.36 * i)))
	return mixed((eased(modes(seconds, partials), 0.0006, seconds * 0.2), 0, 0.28), (click(dice, 2200, 0.008), 0, 0.7))


# ---- strings

def string(dice, hz=220, seconds=1.0, half=0.2, bright=0.75, at=0.22):
	"""A string plucked, by its partials: stiff, so that the high ones are sharp; `at` is where along it the finger is"""
	partials = []
	for n in range(1, 40):
		tone = hz * n * np.sqrt(1 + 0.00022 * n * n)
		if tone > 14000:
			break
		loud = np.sin(np.pi * n * at) * bright ** (n - 1) / n ** 0.35
		partials.append((tone, loud, half / (1 + 0.16 * n)))
	return eased(modes(seconds, partials), 0.001, seconds * 0.15) * 0.5


def chime(dice, hz=880, seconds=1.6, half=0.35):
	"""A small bell of glass or silver"""
	partials = [(hz, 1.0, half), (hz * 1.0035, 0.5, half), (hz * 2.76, 0.42, half * 0.5), (hz * 5.4, 0.2, half * 0.24), (hz * 8.9, 0.08, half * 0.12)]
	return eased(modes(seconds, partials), 0.0012, seconds * 0.25) * 0.4


def drawn_in(sound):
	"""A thing backwards: it comes out of nothing and stops"""
	return eased(sound[::-1], 0.02, 0.006)


# ---- breath

VOWELS = {
	'oo': ((300, 0.35, 1.0), (780, 0.35, 0.35), (2300, 0.3, 0.06)),
	'oh': ((430, 0.4, 1.0), (880, 0.35, 0.55), (2500, 0.3, 0.09)),
	'ah': ((700, 0.4, 1.0), (1150, 0.35, 0.65), (2600, 0.3, 0.2)),
	'eh': ((520, 0.4, 1.0), (1750, 0.3, 0.4), (2500, 0.3, 0.2))
}


def horn(dice, hz=146.8, seconds=1.6, bright=1.0, rough=0.006):
	"""A horn blown some way off: it opens as it gets louder. Made of partials, the high ones late"""
	blown = curve(seconds, ((0, 0), (0.09, 0.72), (seconds * 0.35, 1), (seconds * 0.75, 0.86), (seconds, 0)), 1.2)
	line = hz * (1 - 0.03 * np.exp(-times(seconds) / 0.035)) * (1 + rough * (wander(dice, seconds, 0.09) - 0.5) * 2)
	phase = np.cumsum(line) / RATE
	out = np.zeros(steps(seconds))
	for n in range(1, 22):
		if hz * n > 7000:
			break
		out += np.sin(TAU * phase * n) * blown ** (1 + n * 0.28 / bright) / (1 + ((n - 2.2) / 3.2) ** 2)
	breath = through(noise(dice, seconds), band(hz * 5, 2)) * blown * 0.12
	return eased(out * 0.2 + breath, 0.01, 0.08)


# ---- skins

def drum(dice, hz=72, seconds=1.1, tight=0.35, slap=0.4):
	"""A skin struck: the partials of a round one, all of them falling a little as it settles"""
	at = times(seconds)
	ratios = ((1, 1.0, 1.0), (1.59, 0.55, 0.55), (2.14, 0.42, 0.4), (2.3, 0.3, 0.38), (2.92, 0.22, 0.26), (3.6, 0.16, 0.2))
	bend = 1 + tight * np.exp(-at / 0.028)
	out = np.zeros(len(at))
	for ratio, loud, long in ratios:
		tone = hz * ratio * dice.uniform(0.99, 1.01)
		out += loud * np.sin(TAU * np.cumsum(tone * bend) / RATE) * 0.5 ** (at / (seconds * 0.16 * long))
	hand = through(noise(dice, 0.09), band(hz * 16, 2.4)) * fading(0.09, 0.008)
	return mixed((eased(driven(out, 1.3), 0.001, seconds * 0.25), 0, 0.75), (eased(hand, 0.0006, 0.02), 0, 2.4 * slap))
