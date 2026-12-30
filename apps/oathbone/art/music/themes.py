"""
What the pieces share: the tunes that come back all through the story, each people's own, and the ways of playing that several pieces use.

A tune is a list of (note, beats), None for a rest.
"""
import numpy as np

from orchestra import eased, highs, lows, midi, struck, through
from synth import steps

# ---- what comes back

# What Ashka loses. It sinks, tries once more, and stays standing on the step before the last
LOSS = [('A3', 3), ('Bb3', 1), ('A3', 2), ('F3', 2), ('E3', 5), (None, 3), ('G3', 3), ('A3', 1), ('F3', 2), ('D3', 2), ('C#3', 5), (None, 3)]
LOSS_ENDS = [('A3', 3), ('Bb3', 1), ('A3', 2), ('F3', 2), ('E3', 4), ('F3', 2), ('E3', 2), ('D3', 6), (None, 2)]
# The Door: a fifth, wide open; and it closes by half a tone
DOOR = [('D3', 2), ('A3', 6), ('Ab3', 6), (None, 2), ('D3', 2), ('A3', 5), ('Bb3', 1), ('Ab3', 8)]
# Skarneth: her tune with every step turned the other way. It sounds friendly, and is not at home in any key
SKARNETH = [('A3', 3), ('Ab3', 1), ('A3', 2), ('C#4', 2), ('D4', 4), (None, 4), ('B3', 3), ('A3', 1), ('C#4', 2), ('E4', 2), ('F4', 5), (None, 3)]

# ---- whose land it is

# Brinehold: a slow pull at an oar, and the way back
TIDE = [('D3', 3), ('E3', 1), ('F3', 2), ('C3', 5), (None, 1), ('D3', 3), ('E3', 1), ('F3', 2), ('G3', 3), ('E3', 2), (None, 1),
	('F3', 3), ('E3', 1), ('D3', 2), ('Bb2', 5), (None, 1), ('C3', 3), ('Bb2', 1), ('C3', 2), ('A2', 5), (None, 1)]
# Coldforge: four notes under the ground
COALS = [('C3', 3), ('Db3', 1), ('C3', 2), ('Bb2', 2), ('G2', 6), (None, 2), ('Ab2', 3), ('Bb2', 1), ('Ab2', 2), ('G2', 2), ('C2', 6), (None, 2)]
# Windhollow: five notes and a lot of air
GRASS = [('G4', 3), ('Bb4', 1), ('C5', 4), ('Bb4', 1), ('G4', 1), ('F4', 5), (None, 3), ('G4', 2), ('F4', 1), ('D4', 1), ('C4', 2), ('D4', 6), (None, 4)]
# Mothveil: it never comes down
MOTHS = [('B4', 2), ('F#5', 4), ('E5', 2), ('A#4', 5), (None, 3), ('B4', 2), ('G#5', 3), ('F#5', 1), ('E5', 2), ('F#5', 6), (None, 2)]

FRAME = [345620, 345621, 345622, 345623, 345624, 345626, 345627, 345628, 345629, 345630, 345631, 345632, 345633, 345634, 345636]
ANVIL = [(270588, 0.0), (270589, 0.0)]
# (who sings there holds a G)
THROAT = 816640
GREAT = [373380, 373381, 373382, 373384, 373386]


def moved(tune, by):
	return [(None if pitch is None else midi(pitch) + by, beats) for pitch, beats in tune]


def swell(score, player, pitches, at, seconds, gain=1.0, far=0.55, **how):
	"""A chord that comes out of nothing and goes back"""
	given = {'attack': seconds * 0.4, 'release': seconds * 0.45, **how}
	return score.chord(player, pitches, at, seconds * 0.75, gain, far, **given)


def drone(score, player, pitch, at, seconds, gain=1.0, side=0.0, far=0.4, **how):
	given = {'attack': 3.0, 'release': 4.0, **how}
	return score.play(player, pitch, at, max(1, seconds - given['release']), gain, side, far, **given)


def beats(score, blows, pattern, at, step, gain=1.0, side=0.0, far=0.35, shift=0.0, seconds=2.4, cut=30):
	"""
	Drums from a line of signs, one for each `step` seconds: X hard, x less, o hardly, anything else a rest. Nobody hits twice the same way
	"""
	loud = {'X': 1.0, 'x': 0.55, 'o': 0.26}
	for i, sign in enumerate(pattern.replace(' ', '')):
		if sign not in loud:
			continue
		number = blows[int(score.dice.integers(len(blows)))]
		given = number if isinstance(number, tuple) else (number, 0.0)
		sound = struck(given[0], given[1], seconds, shift + float(score.dice.normal(0, 0.25)), cut=cut)
		if sign != 'X':
			sound = through(sound, lows(900 if sign == 'o' else 2200, 1.0))
		late = float(score.dice.normal(0, 0.007))
		score.lay(sound, max(0, at + i * step + late), gain * loud[sign] * float(1 + score.dice.normal(0, 0.08)), side + float(score.dice.normal(0, 0.05)), far)
	return score


def plucked(score, player, pattern, at, step, gain=1.0, side=0.0, far=0.3, short=0.16, dark=None, accents=(0,)):
	"""Short bows, one for each step: a list of notes, None for a rest. `accents`: which steps of the pattern lean"""
	for i, pitch in enumerate(pattern):
		if pitch is None:
			continue
		lean = 1.0 if i in accents else 0.7
		score.play(player, pitch, at + i * step, short, gain * lean, side, far, attack=0.012, release=0.14, soft=False, dark=dark)
	return score


def bent(sound, tones, over=None):
	"""Its pitch slides: `tones` half tones at even distances over the sound"""
	size = len(sound)
	line = np.interp(np.linspace(0, 1, size), np.linspace(0, 1, len(tones)), tones)
	at = np.cumsum(2 ** (line / 12))
	at = at[at < size - 2]
	return np.stack([np.interp(at, np.arange(size), sound[:, side]) for side in (0, 1)], axis=1)


def backwards(sound):
	return eased(sound[::-1].copy(), 0.05, 0.02)


def breath(score, at, gain=0.2, seconds=3.0, middle=500):
	"""Air moving in a large room: noise is what a recording of nothing has. No tone"""
	count = steps(seconds)
	air = np.stack([score.dice.standard_normal(count) for _ in (0, 1)], axis=1) * 0.1
	air = through(air, lambda hz: highs(middle * 0.5, 1)(hz) * lows(middle * 1.4, 1.5)(hz))
	return score.lay(eased(air, seconds * 0.45, seconds * 0.5), at, gain, 0, 0.6, 1)
