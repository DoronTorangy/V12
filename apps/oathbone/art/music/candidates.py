"""
Three ways for each of the first five moments, to choose from by ear (`listen.html`). The way that is taken goes into the game under the
moment's own name (`pieces.py`); the others stay here as recipes
"""
import numpy as np

from orchestra import Score, midi, note, phrase, rotten
from themes import (DOOR, FRAME, GREAT, LOSS, LOSS_ENDS, SKARNETH, TIDE, backwards, beats, bent, breath, drone, moved, plucked, swell)

# the two laments by Katarina Rose, three half tones down: D minor, 67 beats to the minute
SUNG = 60 / 80 * 2 ** (3 / 12)


# ---- the title

def title_voice(dice):
	"""Nine worlds went out, and one voice remembers them: the sung lament over basses that hardly move"""
	s = Score(100, dice, SUNG, 4.6, 3200)
	drone(s, 'bass', 'D2', 0.5, 95, 0.8, 0.1)
	drone(s, 'organ', 'D1', 2, 92, 0.35, 0, 0.5, dark=200)
	s.lay(phrase(533273, 0, 20, -12, 4, 6, 60), 0, 0.16, -0.5, 0.8)
	s.lay(phrase(586315, 0, None, -3, 0.3, 1.5, 150), 12, 0.85, 0.05, 0.62, 0.4)
	for at, chord, seconds in ((16, ['D3', 'A3'], 9), (24, ['D3', 'G3', 'Bb3'], 11), (34, ['D3', 'F3', 'A3'], 9), (38.4, ['C#3', 'E3', 'A3'], 9)):
		swell(s, 'cello', chord, at, seconds, 0.42)
	# the Door, asked once by one low string and not answered
	s.line('cello', DOOR, 50, 0.62, -0.2, 0.45)
	swell(s, 'viola', ['D4', 'F4'], 52, 9, 0.3)
	swell(s, 'viola', ['D4', 'E4'], 60, 9, 0.26)
	s.lay(phrase(586450, 0, None, -3, 0.3, 2.5, 150), 72, 0.6, 0.1, 0.8, 0.4)
	swell(s, 'cello', ['D3', 'Bb3'], 84, 8, 0.4)
	swell(s, 'cello', ['A2', 'E3'], 88.5, 9, 0.42)
	for at in (9, 48, 70):
		beats(s, GREAT, 'o', at, 1, 0.9, 0, 0.8, seconds=4)
	return s.done()


def title_strings(dice):
	"""Low strings alone, one after another, and a horn on another hill: nobody sings, nobody wins"""
	s = Score(92, dice, 1.0, 4.4, 3000)
	drone(s, 'bass', 'D2', 0.5, 86, 0.85, 0.2)
	s.line('cello', DOOR, 5, 0.8, -0.25, 0.4, soft=True)
	s.line('bass', [(None, 4), *DOOR], 13, 0.6, 0.3, 0.5, move=-12)
	for at, chord in ((22, ['F3', 'A3']), (29, ['F3', 'Ab3']), (36, ['E3', 'G3', 'Bb3']), (43, ['D3', 'F3', 'A3'])):
		swell(s, 'viola', chord, at, 8, 0.42)
	s.line('mute-horn', [('A3', 4), ('D4', 6), ('C#4', 2), ('A3', 6)], 40, 0.36, 0.5, 0.95)
	s.line('cello', LOSS, 58, 0.75, -0.2, 0.42)
	swell(s, 'viola', ['D4', 'F4'], 57, 9, 0.3)
	swell(s, 'viola', ['C#4', 'G4'], 65, 8, 0.28)
	swell(s, 'viola', ['Bb3', 'D4', 'G4'], 73, 8, 0.3)
	swell(s, 'viola', ['A3', 'E4'], 80, 9, 0.28)
	return s.done()


def title_throat(dice):
	"""Older than any king: a throat, a skin drum with long rests, bowed iron"""
	s = Score(88, dice, 1.0, 4.0, 3400)
	# (both throats sing near a G and an F#: brought to the same D)
	s.lay(phrase(816640, 0.3, 22, -5, 2, 4, 40), 4, 0.8, -0.15, 0.4, 0.5)
	s.lay(phrase(240916, 0.2, 12, -4, 3, 4, 60), 30, 0.55, 0.25, 0.6, 0.5)
	s.lay(phrase(816640, 0.3, 22, -5, 2, 5, 40), 48, 0.75, 0.15, 0.45, 0.5)
	drone(s, 'bass', 'D2', 2, 82, 0.6)
	for at in (10, 26, 44, 60, 74):
		beats(s, FRAME, 'X...o...x.......', at, 0.42, 0.7, -0.1, 0.55, -4, 3.5)
		beats(s, GREAT, 'x', at, 1, 0.9, 0, 0.6, -2, 4)
	for at, number in ((18, 805631), (38, 805632), (66, 805631)):
		s.lay(phrase(number, 1, 14, -7, 3, 5, 80), at, 0.22, 0.5, 0.85)
	s.line('erhu', [('D4', 5), ('Eb4', 1), ('D4', 3), ('A3', 6)], 34, 0.34, 0.3, 0.75)
	s.line('erhu', [('A4', 3), ('Ab4', 5), ('D4', 6)], 64, 0.3, 0.3, 0.8)
	return s.done()


# ---- chapter 1: the wall, before anybody comes

def causeway_calm_tide(dice):
	"""A slow pull at an oar: low strings swell and fall like the sea behind the wall, a hull groans, a tune on one cello"""
	beat = 0.86
	s = Score(26 * 4 * beat + 7, dice, beat, 3.6, 3200)
	bar = 6 * beat
	chords = [['D2', 'A2', 'F3'], ['D2', 'A2', 'E3'], ['D2', 'Bb2', 'F3'], ['C2', 'G2', 'E3'], ['Bb1', 'F2', 'D3'], ['G1', 'D2', 'Bb2'], ['A1', 'E2', 'A2'], None,
		['D2', 'A2', 'F3'], ['C2', 'G2', 'E3'], ['Bb1', 'F2', 'D3'], ['A1', 'E2', 'C3'], ['F2', 'C3', 'A3'], ['G1', 'D2', 'Bb2'], ['D2', 'A2'], None]
	for i, chord in enumerate(chords):
		if chord:
			swell(s, 'bass', chord[:1], 0.3 + i * bar, bar * 1.5, 0.75, attack=bar * 0.45)
			swell(s, 'cello', chord[1:], 0.5 + i * bar, bar * 1.4, 0.5, attack=bar * 0.5)
	s.line('cello', TIDE, 0.3 + 8 * bar, 0.72, -0.3, 0.42)
	s.line('viola', [('A3', 3), ('G3', 1), ('F3', 2), ('E3', 5), (None, 1)], 0.3 + 3 * bar, 0.4, 0.35, 0.5)
	for at, first in ((6.6 * bar, 2), (14.2 * bar, 8)):
		s.lay(phrase(483355, first, 7, -5, 1.5, 3, 60), at, 0.3, 0.4, 0.7)
	for i in (0, 4, 8, 12):
		beats(s, GREAT, 'o', 0.3 + i * bar, 1, 0.8, 0, 0.7, -1, 4)
	return s.done()


def causeway_calm_harbour(dice):
	"""Almost nothing: single harp strings, a low bow, and long rests in which one hears the sea of the game itself"""
	s = Score(84, dice, 1.0, 4.2, 3400)
	for i, (low, high) in enumerate((('D2', 'A3'), ('C2', 'G3'), ('Bb1', 'F3'), ('A1', 'E3'), ('D2', 'F3'), ('G1', 'D3'), ('A1', 'C#3'))):
		at = 1 + i * 11
		swell(s, 'bass', [low], at, 9.5, 0.8)
		s.play('harp', high, at + 2.2, 5, 0.5, -0.35, 0.55)
		s.play('harp', low, at + 3.4, 5, 0.42, -0.3, 0.5)
		if i % 2:
			swell(s, 'viola', [high], at + 3, 7, 0.3)
	s.line('mute-horn', [('A3', 4), ('G3', 2), ('E3', 6)], 26, 0.3, 0.55, 0.95)
	s.line('mute-horn', [('A3', 4), ('Bb3', 2), ('F3', 6)], 59, 0.28, 0.55, 0.95)
	s.lay(phrase(420467, 0, 8, -3, 2, 3, 60), 44, 0.25, 0.4, 0.8)
	return s.done()


def causeway_calm_hum(dice):
	"""Somebody mends a net on the wall and hums; under it two low strings that know better"""
	s = Score(96, dice, 1.0, 3.8, 3200)
	drone(s, 'bass', 'F#1', 0.5, 88, 0.62, 0.15)
	s.lay(phrase(646179, 0.7, 37.4, 0, 0.3, 2, 120), 9, 0.7, -0.1, 0.5, 0.4)
	for at, chord in ((8, ['F#2', 'C#3']), (18, ['F#2', 'A2', 'C#3']), (24, ['D2', 'A2', 'D3']), (29, ['F#2', 'A2', 'C#3']), (39, ['C#2', 'G#2', 'C#3']), (50, ['D2', 'A2', 'F#3']), (59, ['B1', 'F#2', 'D3']), (68, ['F#2', 'C#3', 'E3']), (78, ['F#2', 'C#3'])):
		swell(s, 'cello', chord, at, 10, 0.5)
	s.line('viola', [('F#3', 5), ('E3', 7), (None, 2), ('C#3', 6), ('D3', 2), ('C#3', 8)], 53, 0.45, 0.3, 0.5)
	s.lay(phrase(483355, 4, 7, -4, 1.5, 3, 60), 46, 0.24, 0.45, 0.75)
	return s.done()


# ---- chapter 1: they are at the wall

def low_strings(s, at, step, line, gain=0.8, leans=(0, 3, 6)):
	"""One bar of short low bows: cellos on every step, the basses an octave under them where it leans"""
	plucked(s, 'cello-short', line, at, step, gain, -0.25, 0.25, accents=leans)
	under = [midi(pitch) - 12 if pitch and i in leans else None for i, pitch in enumerate(line)]
	plucked(s, 'bass', under, at, step, gain * 0.9, 0.2, 0.2, short=0.22, accents=leans)


def causeway_battle_wall(dice):
	"""Holding a line: three, three and two on skin and low strings. The horns hold one note and it goes out of tune with the others"""
	step = 0.345
	bar = 8 * step
	s = Score(26 * bar + 5, dice, step, 2.8, 3600)
	one = ['D2', 'D2', 'A2', 'D2', 'Eb2', 'D2', 'C2', 'D2']
	two = ['D2', 'D2', 'Bb2', 'D2', 'A2', 'D2', 'Ab2', 'D2']
	for i in range(24):
		at = 0.4 + i * bar
		full = i >= 1 and i % 12 not in (10, 11)
		beats(s, GREAT, 'X..x..x.' if full else 'X.......', at, step, 1.0, 0, 0.35, 0, 2.6)
		beats(s, FRAME, 'x.oX.ox.' if full else '..o...o.', at, step, 0.62, -0.35, 0.3, -2)
		if full:
			beats(s, FRAME, '..x..o.x', at, step, 0.42, 0.4, 0.35, 1)
			low_strings(s, at, step, two if i % 4 == 3 else one, 0.85)
	for at, chord, bars in ((4, ['D2', 'A2'], 4), (8, ['D2', 'Ab2'], 3), (14, ['D2', 'Bb2'], 4), (18, ['C2', 'Ab2'], 4)):
		swell(s, 'horn', [chord[1]], 0.4 + at * bar, bars * bar, 0.55, 0.7)
		swell(s, 'tuba', [chord[0]], 0.4 + at * bar, bars * bar, 0.6, 0.6)
	s.line('cello', [('D3', 6), ('F3', 2), ('E3', 6), ('Eb3', 10), (None, 8), ('D3', 6), ('F3', 2), ('Ab3', 6), ('G3', 10)], 0.4 + 14 * bar, 0.8, 0.1, 0.4, soft=False)
	return s.done()


def causeway_battle_iron(dice):
	"""Seven beats, so that nobody marches to it: iron on iron, basses that dig, and a ship's side that screams"""
	step = 0.3
	bar = 7 * step
	s = Score(30 * bar + 5, dice, step, 2.6, 4000)
	anvils = [(270588, 0.0), (270589, 0.0)]
	for i in range(28):
		at = 0.4 + i * bar
		full = i % 14 < 12
		beats(s, GREAT, 'X...x..' if full else 'x......', at, step, 1.0, 0, 0.35, -2)
		if full:
			beats(s, anvils, '..x..o.' if i % 2 else '......x', at, step, 0.22, 0.45, 0.65, -9, 2.0, 200)
			beats(s, FRAME, 'x.xo.xo', at, step, 0.5, -0.3, 0.3, -3)
			plucked(s, 'cello-short', ['D2', 'D2', 'Eb2', 'D2', 'Ab2', 'G2', 'Eb2'], at, step, 0.8, -0.2, 0.25, accents=(0, 4))
			plucked(s, 'bass', ['D2', None, None, None, 'Ab1', None, None], at, step, 0.9, 0.2, 0.2, short=0.3)
	for at, number, first in ((6, 483355, 1), (13, 420467, 0), (20, 483355, 9)):
		s.lay(phrase(number, first, 6, 3, 0.5, 2, 120), at * bar, 0.42, 0.4, 0.6)
	for at, chord in ((9, ['D3', 'Eb3']), (17, ['D3', 'Ab3']), (22, ['Eb3', 'A3'])):
		swell(s, 'cello-shake', chord, at * bar, 5 * bar, 0.6)
	return s.done()


def causeway_battle_breath(dice):
	"""Very few, very large blows, with rests between them as long as a breath; what fills the rests is a throat and shaking bows"""
	beat = 0.92
	s = Score(76 * beat + 6, dice, beat, 3.4, 3200)
	for i in range(9):
		at = 0.4 + i * 8 * beat
		beats(s, GREAT, 'X..x....' if i % 3 < 2 else 'X.......', at, beat, 1.3, 0, 0.45, -3, 5)
		beats(s, FRAME, 'X.oxo.x. ....oxoX' if i % 3 < 2 else 'X....... ..o.o.xx', at, beat / 2, 0.6, -0.25, 0.35, -4)
		swell(s, 'cello-shake', [['D2', 'A2'], ['D2', 'Bb2'], ['C#2', 'Ab2']][i % 3], at + beat, 7 * beat, 0.75)
		if i % 3 != 2:
			swell(s, 'tuba', [['D2'], ['C2']][i % 2], at, 5 * beat, 0.55)
	s.lay(phrase(816640, 0.3, 14, -5, 1, 3, 40), 16 * beat, 0.7, 0.15, 0.4, 0.5)
	s.lay(phrase(816640, 8, 14, -5, 1, 3, 40), 48 * beat, 0.75, -0.15, 0.4, 0.5)
	s.line('horn', [('D3', 5), ('Eb3', 3), ('D3', 8)], 32 * beat, 0.5, 0.45, 0.8)
	s.line('horn', [('A3', 5), ('Ab3', 11)], 56 * beat, 0.5, 0.45, 0.8, soft=False)
	return s.done()


# ---- the demons come

def arrival_rotten(dice):
	"""The same music as on the wall, when it has died: lower, slower, never quite in tune, with a heart under it that is nobody's"""
	bad = rotten(causeway_calm_tide(dice)[:44100 * 52], 7, dice, 0.5, 1900)
	s = Score(80, dice, 1.0, 4.6, 2400)
	s.lay(bad / np.sqrt(np.mean(bad ** 2)) * 0.09, 0, 1.0, 0, 0.35, 1)
	for i in range(9):
		beats(s, GREAT, 'x.o', 6 + i * 7.7, 0.42, 1.0, 0, 0.5, -9, 3)
	for at, number in ((14, 805634), (46, 805632)):
		s.lay(phrase(number, 0, 14, -12, 4, 5, 50), at, 0.35, 0.4, 0.8)
	return s.done()


def arrival_iron(dice):
	"""Bowed iron and strings that slide down together. Under it the Door's three notes, an octave too low"""
	s = Score(82, dice, 1.0, 4.8, 2800)
	for at, number, first, down in ((0, 805634, 0, -7), (15, 197302, 0, -12), (30, 805631, 2, -5), (46, 662228, 0, -12), (58, 805634, 6, -10)):
		s.lay(phrase(number, first, 18, down, 4, 6, 50), at, 0.42, 0.5 if at % 2 else -0.5, 0.75)
	drone(s, 'bass', 'D2', 1, 76, 0.7)
	drone(s, 'bass', 36.6, 12, 60, 0.5, -0.4)
	s.line('bass', moved(DOOR, -12), 8, 0.95, 0.1, 0.5)
	s.line('bass', moved(DOOR, -13), 44, 0.95, 0.1, 0.5)
	for at, pitches in ((20, ('A3', 'Bb3', 'E4')), (54, ('Ab3', 'D4', 'Eb4'))):
		for i, pitch in enumerate(pitches):
			s.lay(bent(note('viola', pitch, 13, attack=5, release=4), [0, 0, -1, -4 - i, -9]), at, 0.3, i * 0.4 - 0.4, 0.7)
	for at in (28, 42, 72):
		beats(s, GREAT, 'X', at, 1, 1.0, 0, 0.7, -7, 5)
	return s.done()


def arrival_kind(dice):
	"""Nobody shouts. Dead voices run backwards, and in front of them somebody plays a friendly little tune which has no home"""
	s = Score(86, dice, 0.95, 4.6, 2800)
	drone(s, 'organ', 'D1', 0.5, 80, 0.5, dark=160)
	for at, number, down in ((2, 586450, -12), (24, 586315, -12), (56, 586450, -13)):
		s.lay(backwards(phrase(number, 0, None, down, 2, 1, 60)), at, 0.36, -0.4 if at == 24 else 0.4, 0.95, 0.8)
	s.line('clarinet', SKARNETH, 14, 0.46, -0.15, 0.4)
	for at, pitch in ((14, 'D3'), (18.2, 'A2'), (25, 'D3'), (30, 'Ab2'), (36, 'D3'), (52, 'D3'), (57, 'Ab2'), (63, 'D3'), (69, 'A2')):
		s.play('harp', pitch, at, 6, 0.4, 0.35, 0.5)
	s.line('bassoon', SKARNETH, 51, 0.55, 0.15, 0.45, move=-12)
	swell(s, 'viola', ['D4', 'Eb4'], 40, 12, 0.26)
	swell(s, 'viola', ['C#4', 'D4'], 66, 12, 0.24)
	return s.done()


# ---- what Ashka loses

def loss_cello(dice):
	"""One cello tells it, the violas only hold their breath. The last note is the first one that comes to rest"""
	beat = 0.88
	s = Score(76 * beat + 5, dice, beat, 4.0, 3400)
	s.line('cello', LOSS, 2, 0.95, -0.15, 0.4)
	end = s.line('cello', LOSS_ENDS, 2 + 34 * beat, 0.95, -0.15, 0.4)
	for at, chord, beats_ in ((8, ['A3', 'E4'], 7), (16, ['Bb3', 'D4'], 8), (24, ['A3', 'E4'], 9), (34, ['D4', 'F4'], 8), (42, ['A3', 'C#4'], 6), (48, ['Bb3', 'D4'], 7), (54, ['A3', 'F4'], 10)):
		swell(s, 'viola', chord, 2 + at * beat, beats_ * beat * 1.2, 0.3)
	for at, low in ((0, 'D2'), (8, 'A1'), (18, 'G1'), (24, 'A1'), (34, 'D2'), (42, 'A1'), (48, 'Bb1'), (54, 'D2')):
		swell(s, 'bass', [low], 2 + at * beat, 8 * beat, 0.55)
	return s.done()


def loss_voice(dice):
	"""A mother's voice with no words, close by, and nothing with it but one low string that changes three times"""
	s = Score(66, dice, SUNG, 4.2, 3400)
	s.lay(phrase(586450, 0, None, -3, 0.3, 2, 150), 3, 0.95, 0, 0.42, 0.35)
	s.lay(phrase(586315, 0, 9, -3, 0.3, 2.5, 150), 28, 0.85, 0, 0.5, 0.35)
	s.lay(phrase(587232, 0, None, -3, 0.3, 2.5, 150), 44, 0.8, 0, 0.6, 0.35)
	for at, low, seconds in ((2, 'D2', 15), (15, 'Bb1', 7), (20, 'A1', 9), (28, 'D2', 14), (41, 'G1', 9), (49, 'A1', 9), (56, 'D2', 9)):
		swell(s, 'bass', [low], at, seconds, 0.6)
	swell(s, 'cello', ['D3', 'F3'], 36, 8, 0.36)
	swell(s, 'cello', ['D3', 'A3'], 55, 9, 0.36)
	return s.done()


def loss_harp(dice):
	"""A cradle song on a harp with too few strings; a clarinet knows the rest of it, and stops before the end"""
	beat = 0.8
	s = Score(78 * beat + 6, dice, beat, 3.8, 3600)
	rock = [('D3', 'A3', 'F4'), ('D3', 'A3', 'E4'), ('Bb2', 'F3', 'D4'), ('A2', 'E3', 'C#4')]
	for i in range(17):
		if i in (8, 14, 16):
			continue
		low, middle, high = rock[i % 4]
		at = 1 + i * 4 * beat
		s.play('harp', low, at, 5, 0.55, -0.25, 0.4)
		s.play('harp', middle, at + beat, 4, 0.36, -0.15, 0.4)
		s.play('harp', high, at + 2 * beat, 4, 0.32, -0.1, 0.45)
	s.line('clarinet', moved(LOSS, 12)[:6], 1 + 12 * beat, 0.42, 0.3, 0.5)
	s.line('clarinet', moved(LOSS, 12)[6:], 1 + 36 * beat, 0.42, 0.3, 0.5)
	s.line('cello', LOSS[:5], 1 + 54 * beat, 0.5, 0.1, 0.5)
	swell(s, 'viola', ['D4', 'A4'], 1 + 32 * beat, 9, 0.2)
	return s.done()


# what each moment is, and which way the game has until somebody has chosen
MOMENTS = {
	'title': ('The title, and the menu', 'a'),
	'causeway-calm': ('Chapter 1, the causeway: calm, before the riders come', 'a'),
	'causeway-battle': ('Chapter 1: the battle on the wall', 'a'),
	'arrival': ('The demons come', 'b'),
	'loss': ('What Ashka loses: comes back in every chapter that is hers', 'b')
}
FIRST = {
	'title': [('a', title_voice), ('b', title_strings), ('c', title_throat)],
	'causeway-calm': [('a', causeway_calm_tide), ('b', causeway_calm_harbour), ('c', causeway_calm_hum)],
	'causeway-battle': [('a', causeway_battle_wall), ('b', causeway_battle_iron), ('c', causeway_battle_breath)],
	'arrival': [('a', arrival_rotten), ('b', arrival_iron), ('c', arrival_kind)],
	'loss': [('a', loss_cello), ('b', loss_voice), ('c', loss_harp)]
}
