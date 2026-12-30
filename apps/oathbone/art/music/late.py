"""The music of the chapters 4 to 12, ready for the missions that are not built yet, and the fights that come in more than one chapter"""
import numpy as np

from candidates import causeway_calm_tide, low_strings
from early import stones_calm, wood_calm, wood_danger
from orchestra import RATE, Score, midi, note, phrase, rotten
from themes import (ANVIL, COALS, DOOR, FRAME, GRASS, GREAT, LOSS, LOSS_ENDS, MOTHS, SKARNETH, THROAT, TIDE, beats, bent, breath, drone, moved,
	plucked, swell)


# ---- over dead land: each people's calm, gone bad

def gone(recipe, seconds, down, dice):
	"""The first seconds of a piece as the demons leave them, with a heart under it that is nobody's"""
	bad = rotten(recipe(dice)[:RATE * seconds], down, dice, 0.45, 2000)
	lasts = len(bad) / RATE
	s = Score(lasts + 3, dice, 1.0, 4.6, 2400)
	s.lay(bad / np.sqrt(np.mean(bad ** 2)) * 0.09, 0, 1.0, 0, 0.3, 1)
	for i in range(int(lasts / 8.5)):
		beats(s, GREAT, 'x.o', 4 + i * 8.5, 0.42, 0.9, 0, 0.5, -9, 3)
	return s.done()


def rotten_brinehold(dice):
	"""The oar's tune, sunk: slower, lower, never quite in tune with itself"""
	return gone(causeway_calm_tide, 32, 7, dice)


def rotten_coldforge(dice):
	"""The four notes under the ground, burnt out"""
	return gone(wood_calm, 34, 6, dice)


def rotten_windhollow(dice):
	"""The string on the grass, with nobody left who can play it"""
	return gone(stones_calm, 32, 7, dice)


def rotten_mothveil(dice):
	"""Harp and glass, a heavy hand on them"""
	return gone(wood_danger, 34, 8, dice)


# ---- fights

def mothveil_battle(dice):
	"""The Mothveil do not beat time: wood and skin in five, harp strings torn, bows that shake, and it stops when one expects it least"""
	step = 0.26
	bar = 10 * step
	s = Score(25 * bar + 5, dice, step, 3.0, 5200)
	for i in range(23):
		at = 0.4 + i * bar
		full = i % 8 != 7
		beats(s, FRAME, 'X..o.X.o.o' if full else 'X.........', at, step, 0.7, -0.3, 0.35, 2)
		beats(s, GREAT, 'X....x....' if full else '..........', at, step, 0.9, 0, 0.4, 1, 2.6)
		if not full:
			continue
		beats(s, FRAME, '..o.x..x.o', at, step, 0.4, 0.4, 0.4, 5)
		line = ['B2', None, 'F#3', 'E3', None, 'B2', 'A#3', None, 'E3', None] if i % 2 else ['B2', None, 'F3', 'E3', None, 'C3', 'B2', None, 'F#3', None]
		for k, pitch in enumerate(line):
			if pitch:
				s.play('harp', pitch, at + k * step, 1.2, 0.5 if k in (0, 5) else 0.34, -0.15, 0.35)
		plucked(s, 'cello-short', ['B1', None, None, None, None, 'C2', None, None, 'B1', None], at, step, 0.8, 0.1, 0.25, accents=(0, 5))
	for at, chord in ((2, ['B3', 'C4']), (6, ['A#3', 'E4']), (11, ['B3', 'F4']), (17, ['C4', 'F#4'])):
		swell(s, 'cello-shake', chord, at * bar, 4 * bar, 0.5)
	s.line('violin', MOTHS[:4], 9 * bar, 0.42, 0.35, 0.6)
	s.line('violin', MOTHS[5:9], 16 * bar, 0.42, 0.35, 0.6)
	return s.done()


def dead_battle(dice):
	"""Those who fight here feel nothing: one blow for every heartbeat, always the same, and over it iron and shaking bows that sink"""
	step = 0.5
	bar = 4 * step
	s = Score(36 * bar + 5, dice, step, 3.6, 2800)
	drone(s, 'bass', 'D2', 0.4, 34 * bar, 0.5)
	for i in range(34):
		at = 0.4 + i * bar
		beats(s, GREAT, 'X.x.', at, step, 1.1, 0, 0.4, -5, 2.6)
		beats(s, FRAME, '.o.x' if i % 2 else '...x', at, step, 0.5, 0.3, 0.4, -7)
		if i >= 2 and i % 16 < 13:
			plucked(s, 'bass', ['D2', 'D2', 'Eb2', 'D2'] if i % 4 < 3 else ['Ab1', 'Ab1', 'A1', 'Ab1'], at, step, 0.75, -0.1, 0.25, short=0.3)
	for at, pitches in ((4, ('D3', 'Eb3', 'A3')), (12, ('D3', 'Ab3', 'Eb4')), (21, ('C#3', 'D3', 'Ab3')), (28, ('D3', 'Eb3'))):
		for i, pitch in enumerate(pitches):
			s.lay(bent(note('cello-shake', pitch, 6 * bar, attack=4, release=4), [0, 0, -1, -2, -5]), at * bar, 0.34, i * 0.5 - 0.5, 0.55)
	for at, first in ((8, 0), (20, 9)):
		s.lay(phrase(805634, first, 12, -9, 2, 4, 60), at * bar, 0.42, 0.5, 0.7)
	s.line('tuba', SKARNETH[:5], 14 * bar, 0.7, 0.2, 0.55, move=-24)
	return s.done()


def last_battle(dice):
	"""The last fire. Every people's drum at once, and over it, slowly, the tune of what Ashka loses: now all of them play it"""
	step = 0.33
	bar = 8 * step
	s = Score(34 * bar + 5, dice, step, 3.2, 3800)
	line = [
		['D2', 'D2', 'A2', 'D2', 'Bb2', 'D2', 'A2', 'D2'],
		['Bb1', 'Bb1', 'F2', 'Bb1', 'D2', 'Bb1', 'F2', 'Bb1'],
		['G1', 'G1', 'D2', 'G1', 'Bb1', 'G1', 'D2', 'G1'],
		['A1', 'A1', 'E2', 'A1', 'C#2', 'A1', 'E2', 'A1']
	]
	for i in range(32):
		at = 0.4 + i * bar
		full = i != 16 and i < 31
		beats(s, GREAT, 'X..x..x.' if full else 'X.......', at, step, 1.0, 0, 0.35, -1, 2.6)
		if not full:
			continue
		beats(s, FRAME, 'x.oX.ox.', at, step, 0.55, -0.35, 0.3, -2)
		beats(s, FRAME, 'o.x..x.o', at, step, 0.36, 0.4, 0.3, 3)
		if i % 2:
			beats(s, ANVIL, '....x...', at, step, 0.16, 0.45, 0.7, -10, 2, 180)
		low_strings(s, at, step, line[i // 2 % 4], 0.8)
	tune = [(pitch, long * 2) for pitch, long in LOSS]
	for at, gain, everybody in ((2, 0.6, False), (17, 0.75, True)):
		s.line('cello', tune, 0.4 + at * bar, gain, -0.2, 0.45, soft=False)
		s.line('viola', moved(tune, 12), 0.4 + at * bar, gain * 0.55, 0.25, 0.5)
		if everybody:
			s.line('horn', tune, 0.4 + at * bar, 0.5, 0.45, 0.75)
			s.line('erhu', moved(tune, 12), 0.4 + at * bar, 0.24, 0.5, 0.7)
	for at, low in ((2, 'D2'), (6, 'A1'), (10, 'D2'), (17, 'D2'), (21, 'A1'), (25, 'D2')):
		swell(s, 'tuba', [low], 0.4 + at * bar, 4 * bar, 0.5, 0.6)
	return s.done()


# ---- 4. The Black Accord

def accord_calm(dice):
	"""Before the fortress, beside new friends: Coldforge's four notes, and between them, very politely, somebody else's tune"""
	beat = 0.9
	s = Score(72, dice, beat, 3.8, 3000)
	drone(s, 'bass', 'C2', 0.5, 67, 0.7)
	s.line('bassoon', COALS[:5], 3, 0.72, -0.25, 0.42)
	s.line('clarinet', moved(SKARNETH, -2)[:5], 17, 0.36, 0.35, 0.55)
	s.line('cello', COALS[6:], 26, 0.7, -0.25, 0.45)
	s.line('clarinet', moved(SKARNETH, -2)[6:], 40, 0.36, 0.35, 0.55)
	s.line('bassoon', COALS[:5], 52, 0.6, -0.25, 0.45)
	swell(s, 'cello', ['G2', 'C3'], 9, 11, 0.3)
	swell(s, 'cello', ['Ab2', 'C3'], 30, 11, 0.3)
	swell(s, 'viola', ['C4', 'Gb4'], 45, 11, 0.22)
	swell(s, 'viola', ['Db4', 'G4'], 57, 11, 0.22)
	for at in (8, 24, 40, 56):
		beats(s, ANVIL, 'x..o', at, beat, 0.09, -0.4, 0.9, -12, 2.5, 150)
		beats(s, GREAT, 'o', at + 3, 1, 1.0, 0, 0.7, -5, 4)
	return s.done()


def accord_furnace(dice):
	"""An old woman opens the furnace door, and sees what burns. It roars, and in the roar are voices, much too low"""
	s = Score(58, dice, 1.0, 4.8, 2600)
	drone(s, 'bass', 'C2', 0.3, 54, 0.8)
	drone(s, 'organ', 'C1', 3, 48, 0.5, dark=200)
	for i in range(6):
		breath(s, 3 + i * 8, 0.45, 9, 260)
	for at, down, side in ((8, -13, -0.4), (18, -14, 0.4), (30, -12, 0)):
		s.lay(phrase(572704, 0.2, 9, down, 2, 3, 50), at, 0.42, side, 0.85)
	for i, pitch in enumerate(('C3', 'Gb3', 'B3')):
		s.lay(bent(note('cello-shake', pitch, 16, attack=9, release=3), [-2, -1, 0, 0]), 22, 0.4, i * 0.4 - 0.4, 0.5)
	beats(s, GREAT, 'X', 38, 1, 1.5, 0, 0.7, -8, 6)
	s.line('cello', moved(LOSS, -2)[:5], 41, 0.62, -0.1, 0.5)
	return s.done()


# ---- 5. The Fall of the Harbor

def harbor_calm(dice):
	"""The lamps are lit once more: the oar's tune on a viola, harp strings like lights on water. Everybody knows it is the last time"""
	beat = 0.92
	bar = 6 * beat
	s = Score(77, dice, beat, 4.0, 3800)
	chords = [
		('Bb1', 'F2', 'D3', 'A3'), ('F2', 'C3', 'A3', 'E4'), ('G1', 'D2', 'Bb2', 'F3'), ('A1', 'E2', 'C3', 'G3'),
		('Bb1', 'F2', 'D3', 'F3'), ('D2', 'A2', 'F3', 'C4'), ('G1', 'D2', 'Bb2', 'D3'), ('A1', 'E2', 'A2', 'E3')
	]
	for i, (low, *others) in enumerate((chords * 2)[:13]):
		if i == 8:
			continue
		at = 1 + i * bar
		swell(s, 'bass', [low], at, bar * 1.4, 0.6)
		for k, pitch in enumerate(others):
			s.play('harp', pitch, at + (1 + k * 1.5) * beat, 4, 0.36 - 0.04 * k, 0.4 - 0.2 * k, 0.5)
	s.line('viola', moved(TIDE, 12)[:11], 1 + 2 * bar, 0.55, -0.25, 0.45)
	s.line('cello', TIDE[11:], 1 + 7 * bar, 0.62, -0.15, 0.45)
	s.line('mute-horn', [('A3', 5), ('G3', 1), ('D3', 6)], 1 + 11 * bar, 0.3, 0.5, 0.95)
	return s.done()


CALL = [('D3', 2), ('A3', 5), ('G3', 1), ('D3', 5)]


def _call(dice):
	s = Score(16, dice, 1.0, 2.0, 2400)
	s.line('horn', CALL, 0.5, 1.0, 0, 0.3)
	return s.done()


def harbor_danger(dice):
	"""A horn calls from the wall. Another answers it from the water, the same call, by somebody who has been dead for thirty years"""
	s = Score(70, dice, 1.0, 4.6, 3000)
	drone(s, 'bass', 'D2', 0.4, 64, 0.8)
	s.line('horn', CALL, 4, 0.6, -0.4, 0.75)
	s.lay(rotten(_call(dice), 4, dice, 0.5, 1500), 17, 0.75, 0.5, 0.8)
	s.line('horn', moved(CALL, 1), 34, 0.55, -0.4, 0.75)
	s.lay(rotten(_call(dice), 6, dice, 0.6, 1400), 44, 0.8, 0.5, 0.8)
	for at, chord in ((12, ['D3', 'Eb3']), (26, ['D3', 'Ab3']), (40, ['Eb3', 'A3']), (52, ['D3', 'Eb3'])):
		swell(s, 'cello-shake', chord, at, 11, 0.42)
	for i in range(8):
		beats(s, GREAT, 'x.o', 3 + i * 7.6, 0.5, 0.95, 0, 0.55, -6, 3)
	return s.done()


def harbor_quay(dice):
	"""The ropes are cut with thousands still on the quay. One cello, and a voice on the shore that gets smaller"""
	s = Score(66, dice, 1.0, 4.6, 3400)
	s.line('cello', TIDE[:5], 2, 0.85, -0.15, 0.42)
	s.line('cello', TIDE[11:], 17, 0.85, -0.15, 0.42)
	under = (
		(2, 'D2', ['D3', 'A3']), (9, 'C2', ['E3', 'G3']), (17, 'Bb1', ['D3', 'F3']), (25, 'F1', ['C3', 'F3']),
		(33, 'G1', ['D3', 'Bb3']), (42, 'A1', ['E3', 'A3']), (51, 'D2', ['D3', 'F3'])
	)
	for at, low, chord in under:
		swell(s, 'bass', [low], at, 11, 0.6)
		swell(s, 'viola', chord, at + 0.5, 10, 0.26)
	for at, gain, far in ((29, 0.5, 0.7), (45, 0.26, 1.0)):
		s.lay(phrase(586450, 0, 11, -3, 0.3, 2, 150), at, gain, 0.4, far, 0.4)
	s.lay(phrase(420467, 0, 8, -3, 2, 3, 60), 12, 0.22, -0.5, 0.8)
	return s.done()


# ---- 6. The Broken Promise

def mountain_calm(dice):
	"""A cradle song in a warm room under a mountain. The harp goes on, and under it the key has changed without anybody saying so"""
	beat = 0.78
	s = Score(72, dice, beat, 3.4, 3600)
	rock = [('C3', 'G3', 'Eb4'), ('C3', 'G3', 'D4'), ('Ab2', 'Eb3', 'C4'), ('G2', 'D3', 'B3')]
	for i in range(21):
		if i in (8, 17):
			continue
		low, middle, high = rock[i % 4]
		for k, (pitch, gain) in enumerate(((low, 0.55), (middle, 0.36), (high, 0.32))):
			s.play('harp', pitch, 1 + (i * 4 + k) * beat, 4.5, gain, -0.25 + 0.1 * k, 0.4)
	s.line('clarinet', moved(LOSS, 10)[:5], 1 + 16 * beat, 0.38, 0.3, 0.5)
	s.line('clarinet', moved(SKARNETH, -2)[:5], 1 + 48 * beat, 0.34, 0.3, 0.55)
	for at, low in ((26, 'C2'), (36, 'Gb1'), (46, 'F1'), (57, 'Gb1')):
		swell(s, 'bass', [low], at, 12, 0.62)
	return s.done()


def mountain_danger(dice):
	"""Hall after hall goes dark behind the children: always the same four steps down, and a drum that is a little nearer each time"""
	s = Score(64, dice, 1.0, 4.0, 2800)
	for turn in range(4):
		at = 1 + turn * 14.5
		up = 1 if turn == 2 else 0
		for i, low in enumerate(('C2', 'Bb1', 'Ab1', 'Gb1')):
			swell(s, 'bass', [midi(low) + up], at + i * 3.4, 5.2, 0.8, attack=0.6)
			swell(s, 'cello-shake', [midi(low) + 12 + up, midi(low) + 19], at + i * 3.4, 5, 0.3 + 0.08 * turn, attack=0.8)
		beats(s, GREAT, 'X..x.X..x.X..x.X', at, 0.86, 0.5 + 0.17 * turn, 0, 0.7 - 0.12 * turn, -4, 3)
	s.line('viola', moved(LOSS, 10)[:5], 17, 0.4, 0.3, 0.6)
	s.line('viola', moved(LOSS, 10)[6:11], 45, 0.4, 0.3, 0.6)
	return s.done()


# ---- 7. Four Banners

def banners_calm(dice):
	"""Four enemies at one stone table: each people's tune, one after another, over one note that suits none of them"""
	s = Score(78, dice, 1.0, 4.0, 3600)
	drone(s, 'bass', 'A1', 0.5, 73, 0.68)
	s.line('erhu', moved(GRASS, 2)[:3], 5, 0.42, 0.35, 0.6)
	s.line('cello', TIDE[:4], 19, 0.66, -0.35, 0.42)
	s.line('bassoon', COALS[:5], 34, 0.6, 0.1, 0.45)
	for pitch, later in (('B4', 0), ('F#5', 2), ('E5', 6), ('A#4', 8)):
		s.play('harp', pitch, 50 + later, 4, 0.36, -0.2, 0.6)
	swell(s, 'violin', ['B4', 'F#5'], 51, 10, 0.16, 0.8)
	s.line('cello', [('A2', 6), ('Bb2', 6)], 61, 0.6, -0.1, 0.45)
	for at in (3, 17, 32, 48, 62):
		beats(s, FRAME, 'x..o', at, 0.45, 0.42, 0, 0.6, -5, 3)
	return s.done()


def banners_chains(dice):
	"""She walks in wearing chains she put on herself: small iron at every step, her own tune, and for the first time another people's over it"""
	beat = 0.95
	s = Score(74, dice, beat, 4.2, 3400)
	for i in range(30):
		if i % 10 != 9:
			beats(s, ANVIL, 'o', 2 + i * 2 * beat, 1, 0.24 if i % 2 else 0.32, 0.15 - 0.01 * i, 0.7, -7 + i % 2, 1.6, 200)
	s.line('cello', LOSS, 10, 0.85, -0.2, 0.42)
	s.line('erhu', moved(GRASS, -5)[:6], 10 + 17 * beat, 0.26, 0.4, 0.75)
	for at, low in ((9, 'D2'), (18, 'A1'), (27, 'G1'), (36, 'A1'), (47, 'Bb1'), (57, 'D2')):
		swell(s, 'bass', [low], at, 11, 0.6)
	swell(s, 'viola', ['A3', 'D4'], 46, 11, 0.3)
	swell(s, 'viola', ['A3', 'F4'], 56, 12, 0.3)
	return s.done()


# ---- 8. The Grave Guard

def graves_calm(dice):
	"""Up the burial cliffs: a throat in the rock, a horn above the clouds, a drum at every tenth step"""
	s = Score(76, dice, 1.0, 5.0, 3600)
	s.lay(phrase(THROAT, 0.3, 20, 0, 3, 5, 40), 2, 0.6, -0.2, 0.55, 0.5)
	s.lay(phrase(THROAT, 8, 20, 0, 3, 5, 40), 38, 0.6, 0.2, 0.55, 0.5)
	drone(s, 'bass', 'G1', 1, 70, 0.6)
	s.line('horn', [('G3', 4), ('D4', 7), ('C4', 1), ('D4', 6)], 12, 0.36, 0.5, 0.95)
	s.line('horn', [('G3', 4), ('Bb3', 5), ('F3', 8)], 51, 0.36, 0.5, 0.95)
	s.line('cello', moved(GRASS, -12)[:6], 30, 0.66, -0.25, 0.45)
	for i in range(8):
		beats(s, FRAME, 'x...o', 6 + i * 8.4, 0.5, 0.5, 0, 0.6, -6, 3)
	for at in (24, 46, 62):
		breath(s, at, 0.3, 9, 620)
	return s.done()


def graves_bram(dice):
	"""Uncle and nephew: the same tune on two low strings, the second always too late, and at the end only one of them is there"""
	beat = 0.86
	s = Score(72, dice, beat, 4.0, 3200)
	tune = moved(GRASS, -12)
	s.line('cello', tune[:13], 3, 0.8, -0.5, 0.38)
	s.line('bass', tune[:9], 3 + 4 * beat, 0.75, 0.5, 0.38)
	s.line('cello', tune[:6], 3 + 46 * beat, 0.8, -0.5, 0.42)
	for i in range(9):
		beats(s, GREAT, 'x..x' if i < 6 else 'x', 2 + i * 6.7, beat, 0.95, 0, 0.5, -3, 3)
	swell(s, 'viola', ['G3', 'D4'], 10, 12, 0.32)
	swell(s, 'viola', ['Eb4', 'G4'], 20, 12, 0.3)
	swell(s, 'cello-shake', ['D3', 'Ab3'], 30, 12, 0.36)
	swell(s, 'viola', ['Bb3', 'D4'], 51, 12, 0.32)
	drone(s, 'bass', 'G1', 43, 26, 0.6)
	return s.done()


# ---- 9. The First Test

def test_calm(dice):
	"""By night, unseen: single low harp strings like steps, a skin touched with one finger, and somebody's breath"""
	s = Score(72, dice, 1.0, 3.6, 4200)
	feet = ['B1', None, 'F#2', None, None, 'C2', None, 'B1', None, None, 'E2', None, None, None, 'A#1', None]
	for turn in range(4):
		at = 2 + turn * 16.6
		for i, pitch in enumerate(feet):
			if pitch and not (turn == 2 and i > 6):
				s.play('harp', pitch, at + i * 1.02, 4, 0.55, -0.2 + 0.05 * i, 0.35)
		beats(s, FRAME, 'o.o...........o.', at, 1.02, 0.7, 0.2, 0.4, -6, 2)
	for at, chord in ((12, ['B4', 'C5']), (30, ['A#4', 'E5']), (52, ['B4', 'F5'])):
		swell(s, 'violin', chord, at, 11, 0.16, 0.85)
	for at in (8, 25, 47, 60):
		breath(s, at, 0.2, 4, 900)
	drone(s, 'bass', 'B1', 33, 34, 0.45)
	s.lay(phrase(836586, 0, None, -7, 0.4, 2, 150), 42, 0.2, 0.5, 1.0, 0.5)
	return s.done()


def test_door(dice):
	"""For a few seconds it is another world: the fifth opens into sunlight, for the first time in the whole story. Then it slams shut"""
	s = Score(58, dice, 1.0, 5.4, 5200)
	drone(s, 'organ', 'D1', 0.5, 22, 0.4, dark=180)
	s.line('cello', DOOR[:2], 2, 0.6, -0.2, 0.5)
	for i, pitch in enumerate(('D2', 'A2', 'D3', 'F#3', 'A3', 'D4', 'F#4', 'A4', 'E5')):
		player = 'bass' if i < 1 else 'cello' if i < 4 else 'viola' if i < 7 else 'violin'
		s.play(player, pitch, 9 + i * 0.5, 14.5 - i * 0.5, 0.42, -0.6 + i * 0.15, 0.6, attack=7 - i * 0.4, release=0.5)
	s.play('horn', 'A3', 13, 10, 0.4, 0.4, 0.8, attack=5, release=0.4)
	s.play('horn', 'D4', 15, 8, 0.4, 0.4, 0.8, attack=5, release=0.4)
	beats(s, GREAT, 'X', 24, 1, 2.2, 0, 0.7, -8, 6)
	beats(s, ANVIL, 'X', 24, 1, 0.4, 0, 0.8, -14, 3, 90)
	drone(s, 'bass', 'Ab1', 29, 26, 0.62)
	s.line('cello', [('D3', 2), ('A3', 5), ('Ab3', 9)], 34, 0.55, -0.2, 0.55)
	return s.done()


# ---- 10. The Bone Fortress

def fortress_calm(dice):
	"""Fog, and ships in it: hulls that groan, two peoples' tunes that have never been played together, and something that listens"""
	s = Score(76, dice, 1.0, 4.6, 2800)
	drone(s, 'bass', 'D2', 0.5, 70, 0.7)
	for at, number, first, side in ((3, 483355, 1, -0.5), (24, 420467, 0, 0.5), (46, 483355, 9, -0.5), (60, 420467, 8, 0.5)):
		s.lay(phrase(number, first, 9, -6, 2, 3, 50), at, 0.36, side, 0.75)
	s.line('cello', TIDE[:5], 10, 0.62, -0.25, 0.45)
	s.line('bassoon', moved(COALS, 2)[:5], 32, 0.6, 0.25, 0.45)
	s.line('cello', TIDE[11:15], 50, 0.6, -0.25, 0.45)
	s.line('bassoon', moved(COALS, 2)[6:9], 53, 0.55, 0.25, 0.45)
	swell(s, 'viola', ['D4', 'Eb4'], 25, 13, 0.24)
	swell(s, 'viola', ['Ab3', 'D4'], 59, 12, 0.24)
	for at in (20, 44, 66):
		beats(s, GREAT, 'x', at, 1, 1.0, 0, 0.8, -8, 5)
	return s.done()


def fortress_harrow(dice):
	"""She has to sink the ship of the one she loved. A voice begins, and under it everything goes down with the ship"""
	s = Score(70, dice, 1.0, 5.0, 3400)
	s.lay(phrase(572704, 0.2, None, -3, 0.3, 2.5, 150), 5, 0.8, 0, 0.5, 0.35)
	for at, chord in ((4, ['D3', 'A3']), (11, ['Bb2', 'G3']), (17, ['D3', 'F3']), (24, ['G2', 'Bb2'])):
		swell(s, 'cello', chord, at, 9, 0.36)
	drone(s, 'bass', 'D2', 2, 34, 0.55)
	for i, pitch in enumerate(('D3', 'F3', 'A3', 'D4')):
		s.lay(bent(note('cello' if i < 2 else 'viola', pitch, 20, attack=5, release=6), [0, 0, -1, -3, -6, -12]), 33 + i, 0.42, i * 0.4 - 0.6, 0.6)
	s.lay(phrase(483355, 1, 14, -9, 2, 5, 40), 38, 0.5, 0.2, 0.7)
	beats(s, GREAT, 'X', 36, 1, 1.4, 0, 0.7, -7, 6)
	s.line('cello', TIDE[11:15], 55, 0.55, -0.1, 0.6)
	return s.done()


# ---- 11. The Tithe

def tithe_calm(dice):
	"""Hours are left and everybody knows it. Long bows that only just hold, the Mothveil's tune on a harp, much too slow"""
	s = Score(76, dice, 1.0, 4.6, 3600)
	drone(s, 'bass', 'B1', 0.5, 70, 0.6)
	for at, chord in ((3, ['F#3', 'B3']), (14, ['E3', 'B3']), (26, ['F#3', 'A#3']), (38, ['E3', 'G3']), (50, ['D3', 'B3']), (61, ['F#3', 'B3'])):
		swell(s, 'viola', chord, at, 13, 0.4)
	at = 8.0
	for pitch, long in MOTHS:
		if pitch:
			s.play('harp', midi(pitch) - 12, at, 5, 0.6, -0.2, 0.5)
		at += long * 1.55
	s.line('cello', [('B2', 5), ('C3', 3), ('B2', 8)], 52, 0.55, 0.2, 0.45)
	return s.done()


def tithe_walk(dice):
	"""They walk in. For a long time there is no music at all, only the room; then one voice, alone, and at the very end one low string"""
	s = Score(80, dice, 1.0, 5.6, 3600)
	breath(s, 2, 0.12, 14, 300)
	breath(s, 14, 0.12, 14, 260)
	s.lay(phrase(742280, 0.3, None, -1, 0.4, 2, 150), 26, 0.8, 0, 0.6, 0.3)
	drone(s, 'bass', 'D2', 55, 23, 0.6)
	swell(s, 'cello', ['D3', 'A3'], 60, 17, 0.4)
	return s.done()


# ---- 12. The Last Fire

def last_calm(dice):
	"""The goodbye to the children: her tune once more, and this time it finds its last note"""
	beat = 0.92
	s = Score(68, dice, beat, 4.0, 3600)
	s.line('cello', LOSS_ENDS, 5, 0.82, -0.15, 0.42)
	rock = [
		('D3', 'A3', 'F4'), ('D3', 'A3', 'E4'), ('Bb2', 'F3', 'D4'), ('A2', 'E3', 'C#4'),
		('Bb2', 'F3', 'D4'), ('G2', 'D3', 'Bb3'), ('A2', 'E3', 'A3'), ('D3', 'A3', 'D4')
	]
	for i, chord in enumerate(rock):
		for k, pitch in enumerate(chord):
			s.play('harp', pitch, 5 + (i * 4 + k) * beat, 4.5, 0.42 - 0.07 * k, 0.3 - 0.1 * k, 0.45)
	s.lay(phrase(586451, 0, None, -3, 0.3, 2, 150), 38, 0.5, 0.1, 0.7, 0.35)
	for at, low in ((4, 'D2'), (12, 'Bb1'), (20, 'Bb1'), (28, 'A1'), (36, 'D2'), (46, 'G1'), (54, 'D2')):
		swell(s, 'bass', [low], at, 10, 0.52)
	swell(s, 'viola', ['Bb3', 'D4'], 46, 9, 0.28)
	swell(s, 'viola', ['D4', 'A4'], 53, 11, 0.28)
	return s.done()


def last_dawn(dice):
	"""The Door is shut from this side, and it is morning on the other. The fifth stands open and does not close; every people has a note in it"""
	s = Score(94, dice, 1.0, 5.4, 4600)
	drone(s, 'bass', 'D2', 1, 88, 0.6)
	s.line('cello', [('D3', 3), ('A3', 13)], 5, 0.7, -0.2, 0.5)
	s.lay(phrase(586315, 0, 9, -3, 0.3, 2.5, 150), 20, 0.55, 0.05, 0.7, 0.35)
	s.line('horn', [('D3', 4), ('A3', 12)], 31, 0.42, 0.5, 0.9)
	s.line('bassoon', [('F2', 8), ('G2', 8)], 33, 0.5, 0.2, 0.5)
	s.line('erhu', [('A4', 6), ('D5', 10)], 45, 0.26, 0.35, 0.8)
	for i, pitch in enumerate(('D4', 'A4', 'E5')):
		s.play('harp', pitch, 49 + i * 1.6, 5, 0.34, -0.3, 0.6)
	s.line('cello', LOSS_ENDS, 54, 0.62, -0.15, 0.5)
	for at, chord in ((44, ['D4', 'A4']), (54, ['D4', 'F4']), (62, ['Bb3', 'D4']), (70, ['A3', 'E4']), (77, ['D4', 'F#4', 'A4'])):
		swell(s, 'viola', chord, at, 13, 0.32)
	return s.done()


# ---- how a mission ends

def victory(dice):
	"""Somebody is still standing: two low strings find one note together, and a skin drum says that it is over"""
	s = Score(9, dice, 1.0, 3.6, 3400)
	beats(s, GREAT, 'X', 0.05, 1, 0.9, 0, 0.5, -2, 4)
	s.line('cello', [('A2', 1), ('D3', 6)], 0.1, 0.9, -0.2, 0.45)
	s.line('cello', [('E3', 1), ('A3', 6)], 0.12, 0.7, 0.2, 0.45)
	s.play('horn', 'D3', 1.6, 5, 0.3, 0.45, 0.9, attack=1.2, release=2)
	beats(s, FRAME, 'x.o', 4.4, 0.6, 0.5, -0.1, 0.5, -4, 2)
	return s.done()


def defeat(dice):
	"""The fifth closes by half a tone, one blow, and nobody is there for the next one"""
	s = Score(9, dice, 1.0, 4.2, 2600)
	beats(s, GREAT, 'X', 0.05, 1, 1.2, 0, 0.55, -7, 5)
	s.line('cello', [('A2', 2.4), ('Ab2', 4.6)], 0.1, 0.9, -0.15, 0.45)
	s.play('bass', 'D2', 0.1, 6, 0.9, 0.15, 0.4, attack=0.1, release=2.4)
	swell(s, 'cello-shake', ['Eb3'], 2.2, 5, 0.4)
	return s.done()
