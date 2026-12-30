"""
What comes back all through the story, and the music of the chapters 1 to 3. The tunes are in `themes.py`. Each people has a key it stays in
(Brinehold D, Coldforge C, Windhollow G, Mothveil B), so that a battle can come in over the calm. What the demons own is in no key
"""
from candidates import low_strings
from orchestra import Score, midi, note, phrase
from themes import ANVIL, COALS, DOOR, FRAME, GRASS, GREAT, LOSS, THROAT, TIDE, beats, bent, breath, drone, moved, plucked, swell


# ---- what comes back

def door(dice):
	"""The Door: a fifth stands open and closes by half a tone; under it something very large breathes"""
	s = Score(78, dice, 1.05, 5.2, 3000)
	drone(s, 'organ', 'D1', 0.5, 72, 0.5, dark=180)
	drone(s, 'bass', 'D2', 1, 70, 0.55)
	s.line('horn', DOOR, 6, 0.45, 0.35, 0.9)
	s.line('cello', DOOR, 40, 0.7, -0.25, 0.5)
	for at, chord in ((13, ['D4', 'A4']), (20, ['D4', 'Ab4']), (30, ['D4', 'G4', 'A4']), (47, ['D4', 'A4', 'E5']), (55, ['Eb4', 'Ab4', 'D5'])):
		swell(s, 'viola', chord, at, 10, 0.3, 0.75)
	for at in (4, 24, 38, 58):
		beats(s, GREAT, 'x', at, 1, 1.0, 0, 0.75, -5, 5)
		breath(s, at + 1.5, 0.2, 6, 380)
	return s.done()


# ---- 1. Brinehold: the endless war

def danger(dice):
	"""They have been seen: one low note that does not stop, shaking bows, a drum that is still far off"""
	s = Score(66, dice, 1.0, 3.8, 3000)
	drone(s, 'bass', 'D2', 0.3, 61, 0.9)
	for at, chord, seconds in ((5, ['D3', 'Eb3'], 9), (18, ['D3', 'Ab3'], 9), (31, ['C#3', 'D3'], 9), (44, ['D3', 'Eb3', 'A3'], 11)):
		swell(s, 'cello-shake', chord, at, seconds, 0.5)
	for i in range(7):
		beats(s, FRAME, 'x.x.....', 3 + i * 8, 0.55, 0.5, -0.4 + 0.1 * i, 0.75, -5, 3)
	s.line('cello', TIDE[:4], 10, 0.55, -0.2, 0.45)
	s.line('cello', [('D3', 3), ('E3', 1), ('F3', 2), ('Ab3', 6)], 37, 0.6, -0.2, 0.45)
	s.lay(phrase(483355, 1, 9, -6, 2, 3, 50), 25, 0.32, 0.45, 0.75)
	return s.done()


def causeway_wave(dice):
	"""The gate stands open. No drum: everything low in the orchestra rises for a whole minute, and then there is only water"""
	s = Score(72, dice, 1.0, 5.0, 3400)
	tide = [('D2', 0), ('Eb2', 9), ('F2', 17), ('Gb2', 24), ('Ab2', 31), ('A2', 37)]
	for low, at in tide:
		swell(s, 'bass', [low], at, 14, 0.8)
		swell(s, 'tuba', [low], at + 2, 11, 0.32 + at / 90, 0.6)
	for low, at in tide[1:]:
		swell(s, 'cello-shake', [midi(low) + 12, midi(low) + 19], at, 11, 0.25 + at / 70)
	for at, pitches in ((22, ('D4', 'F4', 'Ab4')), (33, ('Eb4', 'Gb4', 'A4'))):
		for i, pitch in enumerate(pitches):
			s.lay(bent(note('viola', pitch, 14, attack=6, release=4), [-3, -2, -1, 0, 0]), at, 0.32, 0.4 - i * 0.4, 0.6)
	s.play('roll', 'D2', 30, 5, 0.5, 0, 0.5, attack=3, release=2)
	s.play('roll', 'D2', 36, 8, 0.75, 0, 0.5, attack=4, release=1)
	beats(s, GREAT, 'X', 44.5, 1, 1.9, 0, 0.7, -6, 6)
	drone(s, 'bass', 'D2', 45, 24, 0.7)
	s.line('cello', LOSS[:5], 50, 0.6, -0.1, 0.6)
	return s.done()


# ---- 2. Coldforge and the Mothveil: the wood that is on no map

def wood_calm(dice):
	"""Nine days of coal: four notes under the ground, a bassoon, and far away in the trees something made of glass"""
	beat = 0.92
	s = Score(84, dice, beat, 3.4, 3000)
	s.line('bassoon', COALS, 3, 0.6, -0.2, 0.42)
	s.line('cello', COALS, 3 + 36 * beat, 0.62, -0.25, 0.45)
	for at, chord in ((3, ['C2', 'G2']), (12, ['C2', 'Eb2']), (20, ['Ab1', 'Eb2']), (28, ['C2', 'G2']), (38, ['C2', 'Eb2']), (47, ['G1', 'Db2']), (55, ['Ab1', 'Eb2']), (64, ['C2', 'G2'])):
		swell(s, 'bass', chord[:1], at, 10, 0.72)
		swell(s, 'cello', chord[1:], at + 0.5, 9, 0.42)
	for i, at in enumerate((9.5, 26, 42.5, 59, 70)):
		beats(s, ANVIL, 'x..o' if i % 2 else 'x', at, beat, 0.1, 0.4, 0.9, -12, 2.5, 150)
	s.lay(phrase(387953, 0, 8, -2, 2, 3, 300), 32, 0.12, 0.6, 0.95)
	s.line('clarinet', [('G3', 3), ('Ab3', 1), ('G3', 4), (None, 4), ('Eb3', 3), ('Db3', 1), ('C3', 5)], 40, 0.42, 0.3, 0.5)
	return s.done()


def wood_danger(dice):
	"""Something watches from the trees: the harp falls by steps that do not fit, glass, a voice that is nobody's, and nothing below"""
	s = Score(72, dice, 1.0, 4.4, 4200)
	for at, fall in ((2, ('B4', 'A#4', 'F4', 'E4')), (17, ('F#4', 'F4', 'C4', 'B3')), (33, ('B4', 'A#4', 'E4', 'D#4')), (50, ('F#4', 'C4', 'B3', 'A#3'))):
		for i, pitch in enumerate(fall):
			s.play('harp', pitch, at + i * 1.15, 5, 0.42 - i * 0.05, -0.4 + i * 0.2, 0.6)
	for at, chord in ((8, ['B4', 'C5']), (24, ['A#4', 'B4', 'E5']), (41, ['B4', 'F5']), (57, ['A4', 'A#4'])):
		swell(s, 'violin', chord, at, 9, 0.2, 0.8)
	s.lay(phrase(711619, 0.4, 10, -9, 1.5, 4, 200), 12, 0.09, 0.5, 0.9)
	s.lay(phrase(662228, 0.3, 12, -7, 2, 4, 200), 44, 0.09, -0.5, 0.9)
	s.lay(phrase(836586, 0, None, -7, 0.4, 2, 150), 29, 0.3, 0.45, 0.95, 0.5)
	s.lay(phrase(836586, 0, None, -8, 0.4, 2, 150), 54, 0.26, -0.45, 0.95, 0.5)
	drone(s, 'bass', 'B1', 3, 25, 0.3)
	drone(s, 'bass', 'B1', 39, 29, 0.3)
	for at in (20, 37, 63):
		beats(s, FRAME, 'o..o', at, 0.4, 0.7, 0.3, 0.7, -7, 3)
	return s.done()


def forge_battle(dice):
	"""Iron does not hurry. Four heavy beats, the hammers between them, low bows that grind on one half tone"""
	step = 0.36
	bar = 8 * step
	s = Score(24 * bar + 5, dice, step, 2.8, 3600)
	for i in range(22):
		at = 0.4 + i * bar
		full = i % 11 < 9
		beats(s, GREAT, 'X...X..x' if full else 'X.......', at, step, 1.0, 0, 0.35, -3, 2.8)
		beats(s, ANVIL, ('..x...x.' if i % 2 else '..x..ox.') if full else '......o.', at, step, 0.2, 0.4, 0.6, -10, 2.0, 180)
		if full:
			beats(s, FRAME, 'x.x.x.xo', at, step, 0.42, -0.35, 0.3, -4)
			low_strings(s, at, step, ['C2', 'C2', 'Db2', 'C2', 'C2', 'Eb2', 'Db2', 'Bb1'] if i % 4 != 3 else ['C2', 'C2', 'Db2', 'C2', 'Gb2', 'F2', 'Eb2', 'Db2'], 0.8, (0, 4))
	for at, tune in ((3, [('C3', 8), ('Db3', 8), ('C3', 12)]), (12, [('G3', 6), ('Ab3', 2), ('G3', 8), ('Gb3', 12)])):
		s.line('horn', tune, 0.4 + at * bar, 0.55, 0.35, 0.75)
		s.line('bassoon', tune, 0.4 + at * bar, 0.7, -0.1, 0.45, move=-12)
	for at, low in ((3, 'C2'), (7, 'Bb1'), (12, 'C2'), (16, 'Ab1')):
		swell(s, 'tuba', [low], 0.4 + at * bar, 3.5 * bar, 0.6, 0.6)
	return s.done()


def wood_burns(dice):
	"""The wood burns: the glass is hot, everything that was high up slides down, and a woman's voice is somewhere in it, not asking"""
	s = Score(78, dice, 1.0, 4.6, 4000)
	drone(s, 'bass', 'C2', 0.5, 72, 0.85)
	drone(s, 'bass', 'Db2', 14, 50, 0.55, -0.35)
	for at, pitches in ((6, ('B4', 'F#5', 'E5')), (22, ('A#4', 'E5', 'D#5')), (39, ('F#5', 'B5', 'G#5'))):
		for i, pitch in enumerate(pitches):
			s.lay(bent(note('violin', pitch, 15, attack=4, release=5), [0, 0, -2, -5 - 2 * i, -12]), at + i * 0.8, 0.26, 0.5 - i * 0.5, 0.7)
	for at, chord in ((12, ['C3', 'Gb3']), (28, ['C3', 'Db3', 'G3']), (45, ['Bb2', 'C3', 'Gb3'])):
		swell(s, 'cello-shake', chord, at, 14, 0.62)
	s.lay(phrase(586450, 0, None, -4, 0.3, 2, 150), 33, 0.5, 0.15, 0.9, 0.4)
	for i in range(6):
		beats(s, GREAT, 'x', 4 + i * 10.5, 1, 1.0, 0, 0.65, -6, 5)
	s.line('bassoon', COALS[:5], 58, 0.6, -0.2, 0.5)
	return s.done()


# ---- 3. Windhollow: the dead get up

def stones_calm(dice):
	"""The last good grass, before the sun: one string, a skin drum that is only touched, a throat, and wind enough between them"""
	beat = 0.8
	s = Score(90, dice, beat, 3.8, 3800)
	s.line('erhu', GRASS[:7], 6, 0.36, 0.15, 0.55)
	s.line('erhu', GRASS[7:], 6 + 20 * beat, 0.35, 0.15, 0.55)
	s.line('cello', moved(GRASS, -12)[:7], 50, 0.6, -0.25, 0.45)
	drone(s, 'bass', 'G1', 1, 30, 0.6)
	drone(s, 'bass', 'G1', 37, 25, 0.6)
	drone(s, 'bass', 'G1', 67, 19, 0.55)
	s.lay(phrase(THROAT, 0.3, 20, 0, 3, 5, 40), 34, 0.42, -0.35, 0.7, 0.5)
	for at in (3, 21, 39, 57, 75):
		beats(s, FRAME, 'x..o....o.......', at, beat / 2, 0.45, -0.2, 0.5, -3, 3)
	swell(s, 'viola', ['D4', 'G4'], 40, 12, 0.24)
	swell(s, 'viola', ['C4', 'F4'], 62, 11, 0.26)
	s.line('horn', [('D3', 5), ('G3', 7)], 68, 0.2, 0.6, 1.0)
	return s.done()


def grass_battle(dice):
	"""Riders: a skin drum in six that never stands still, one string that cuts across it, and a horn out of breath"""
	step = 0.235
	bar = 12 * step
	s = Score(26 * bar + 5, dice, step, 2.6, 4200)
	for i in range(24):
		at = 0.4 + i * bar
		full = i % 12 < 10
		beats(s, FRAME, 'X.oxo.X.ox.o' if full else 'X.....o.....', at, step, 0.72, -0.25, 0.25, -3)
		beats(s, FRAME, 'o.x..ox..o.x' if full else '............', at, step, 0.42, 0.35, 0.3, 2)
		beats(s, GREAT, 'X.....x..x..' if full else 'X...........', at, step, 0.95, 0, 0.35, 0, 2.5)
		if full:
			plucked(s, 'cello-short', ['G2', None, 'G2', 'D3', None, 'G2', 'F2', None, 'F2', 'C3', None, 'D3'] if i % 4 < 2 else ['Eb2', None, 'Eb2', 'Bb2', None, 'Eb2', 'D2', None, 'D2', 'A2', None, 'F2'], at, step, 0.8, -0.2, 0.25, accents=(0, 6))
	for at, tune in ((4, [('G4', 9), ('Bb4', 3), ('C5', 12), ('Bb4', 6), ('G4', 6), ('F4', 12)]), (15, [('D5', 9), ('C5', 3), ('Bb4', 12), ('Ab4', 12), ('G4', 12)])):
		s.line('erhu', tune, 0.4 + at * bar, 0.5, 0.25, 0.5)
		s.line('cello', moved(tune, -12), 0.4 + at * bar, 0.55, -0.1, 0.4, soft=False)
	for at, chord in ((8, ['G2', 'D3']), (19, ['Eb2', 'Bb2'])):
		swell(s, 'horn', chord, 0.4 + at * bar, 3 * bar, 0.55, 0.75)
		swell(s, 'tuba', chord[:1], 0.4 + at * bar, 3 * bar, 0.5, 0.6)
	return s.done()


def stones_kell(dice):
	"""A brother: the tune of the grass on one low string, slower than anybody can ride, over one note"""
	beat = 1.15
	s = Score(80, dice, beat, 4.2, 3200)
	drone(s, 'bass', 'G1', 0.5, 75, 0.62)
	s.line('cello', moved(GRASS, -12)[:6], 4, 0.85, -0.1, 0.42)
	s.line('cello', moved(GRASS, -12)[7:], 4 + 19 * beat, 0.85, -0.1, 0.42)
	s.line('erhu', [('G4', 3), ('Bb4', 1), ('C5', 5), (None, 1), ('Bb4', 2), ('G4', 6)], 46, 0.3, 0.3, 0.9)
	for at, chord in ((9, ['Eb3', 'G3']), (20, ['D3', 'F3']), (30, ['C3', 'Eb3']), (40, ['Bb2', 'D3']), (52, ['Eb3', 'G3']), (62, ['D3', 'G3'])):
		swell(s, 'viola', chord, at, 10, 0.32)
	return s.done()


def stones_danger(dice):
	"""Away from the field, with the herds: the riders' drum has lost every second beat, and what follows does not hurry"""
	step = 0.27
	bar = 12 * step
	s = Score(19 * bar + 5, dice, step, 3.4, 3200)
	drone(s, 'bass', 'G1', 0.3, 18 * bar, 0.75)
	for i in range(18):
		at = 0.3 + i * bar
		beats(s, FRAME, 'x..o..x.....' if i % 3 else 'x..o........', at, step, 0.6, -0.2, 0.4, -4)
		if i % 2:
			beats(s, GREAT, 'x..o........', at, step, 0.9, 0, 0.55, -6, 3)
	for at, chord in ((2, ['G2', 'Ab2']), (6, ['F2', 'Gb2']), (10, ['Eb2', 'A2']), (14, ['D2', 'Ab2'])):
		swell(s, 'cello-shake', chord, at * bar, 4.2 * bar, 0.6)
	s.line('erhu', [('G4', 9), ('Bb4', 3), ('C5', 14), (None, 10), ('Bb4', 6), ('G4', 6), ('Ab4', 18)], 4 * bar, 0.36, 0.3, 0.75)
	s.line('cello', [('G2', 12), ('F2', 12), ('Eb2', 12), ('D2', 24)], 11 * bar, 0.8, -0.2, 0.4, soft=False)
	return s.done()
