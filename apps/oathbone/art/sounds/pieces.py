"""
The music, but for the opening's (`breaking.py`): the menu, one piece for each land, the battle, the end, and the two short ones a game
closes with. Each comes out of a drone and goes back into one, so that it can begin again by itself.
"""
from book import music
from instruments import anvil, bells, bowed_iron, choir, drone, dulcimer, far_horns, flute, frame_drum, lyre, rim, Score, solo, strings, taiko
from tunes import moved, THEMES, tune


def short(dice, tone, seconds):
	"""Bows that hardly touch the string"""
	return strings(dice, tone, 0.1, 0.018, 0.13, 6, 1.0) * 1.3


def broken(score, player, chords, at, long, shape, gain, side=0.0, far=0.3):
	"""Chords taken apart: `shape` is which of a chord's notes comes at each step, `.` for none; `long` seconds a chord"""
	step = long / len(shape)
	for notes in chords:
		for i, letter in enumerate(shape):
			if letter != '.':
				score.line(player, [(notes[int(letter)], step * 3 / score.beat)], at + i * step, gain * (1.1 if i == 0 else 0.85), side, far)
		at += long
	return at


# what stands under each theme, a chord a bar
UNDER = {
	'brinehold': [('D3', 'A3', 'D4', 'F4'), ('F3', 'A3', 'C4', 'F4'), ('C3', 'G3', 'C4', 'F4'), ('D3', 'A3', 'D4', 'F4'), ('D3', 'A3', 'D4', 'F4'), ('F3', 'A3', 'C4', 'F4'), ('G3', 'B3', 'D4', 'G4'), ('A2', 'E3', 'A3', 'C4')],
	'coldforge': [('D3', 'A3', 'D4', 'F4'), ('D3', 'Bb3', 'D4', 'F4'), ('F3', 'A3', 'C4', 'F4'), ('G2', 'G3', 'Bb3', 'D4')],
	'windhollow': [('D3', 'A3', 'D4', 'A4'), ('F3', 'C4', 'F4', 'A4'), ('C3', 'G3', 'C4', 'G4'), ('D3', 'A3', 'D4', 'A4')],
	'mothveil': [('D3', 'A3', 'D4', 'F#4'), ('D3', 'A3', 'C4', 'F#4'), ('G2', 'D3', 'G3', 'D4'), ('D3', 'A3', 'D4', 'F#4'), ('D3', 'A3', 'D4', 'F#4'), ('D3', 'A3', 'C4', 'F#4'), ('D3', 'A3', 'C4', 'F#4'), ('D3', 'A3', 'D4', 'F#4')],
	'land': [('D3', 'A3', 'D4', 'A4'), ('D3', 'A3', 'D4', 'F4'), ('G3', 'B3', 'D4', 'G4'), ('A2', 'E3', 'A3', 'C4'), ('D3', 'A3', 'D4', 'A4'), ('A2', 'E3', 'A3', 'C4'), ('C3', 'G3', 'C4', 'E4'), ('D3', 'A3', 'D4', 'A4')]
}


@music(loud=-21)
def menu(dice):
	"""The land's own tune, by a fire: a lyre finds it, a bow takes it up, somebody a long way off answers"""
	score = Score(dice, 126, tempo=66)
	bar = 4 * score.beat
	score.put(drone(dice, 73.4, 118), 0, 0.5, 0, 0.4)
	score.put(drone(dice, 110, 100), 10, 0.22, 0.3, 0.5)
	broken(score, lyre, UNDER['land'] * 3, 2 * bar, bar, '0.1.2.1.3.2.1...', 0.3, -0.25)
	first = 2 * bar + 4 * score.beat * 4
	score.line(lyre, tune('D5:1 A4:1 D5:1.5'), 0.6, 0.35, 0.2, 0.5)
	score.line(solo, THEMES['land'], first, 0.62, 0.15, 0.4, tied=1.04)
	second = first + 8 * bar
	score.line(solo, THEMES['land'], second + 8 * bar, 0.4, 0.15, 0.5, tied=1.04)
	for i, notes in enumerate(UNDER['land'] * 2):
		score.chord(strings, notes[:3], first + i * bar, bar, 0.2 + 0.012 * i, 0.5, players=5)
	score.line(far_horns, moved(THEMES['land'], -1), second, 0.5, -0.3, 0.75, tied=1.0)
	score.line(choir, THEMES['land'], second, 0.3, 0.3, 0.7, tied=1.05)
	for i in range(0, 16, 2):
		score.put(taiko(dice, 55), first + i * bar, 0.24, 0, 0.6)
	score.line(lyre, tune('D5:1 A4:1 C5:1 A4:1 D4:4'), second + 8 * bar + 0.5, 0.36, 0.2, 0.5)
	score.line(bells, tune('D6:4 A5:4'), second + 8 * bar + 5, 0.08, 0.4, 0.8)
	return score.played('hall')


@music(loud=-21)
def drowned(dice):
	"""I. The tide's tune with the tide behind it: they walk, it does not have to"""
	score = Score(dice, 122, tempo=92)
	bar = 3 * score.beat
	round_ = 8 * bar
	score.put(drone(dice, 73.4, 114), 0, 0.5, 0, 0.35)
	for turn in range(7):
		start = 2 * bar + turn * round_
		ebb = turn in (0, 5)
		for i, notes in enumerate(UNDER['brinehold']):
			at = start + i * bar
			low = notes[0]
			score.line(short, [(low, 0.5), (low, 0.5), (notes[1], 0.5), (low, 0.5), (notes[1], 0.5), (low, 0.5)], at, 0.34 if ebb else 0.44 + 0.03 * turn, -0.35, 0.25)
			if turn >= 2 and not ebb:
				score.chord(strings, notes, at, bar, 0.26, 0.45, players=5)
		score.pattern(frame_drum, 'X.x.x.' if turn % 2 else 'X...x.', start, start + round_, score.beat / 2, 0.34, 0.2, 0.3)
		if not ebb:
			score.pattern(taiko, 'X.....', start, start + round_, score.beat, 0.36, 0, 0.45)
	score.line(solo, THEMES['brinehold'], 2 * bar + round_, 0.6, 0.2, 0.4, tied=1.03)
	score.line(far_horns, moved(THEMES['brinehold'], -1), 2 * bar + 2 * round_, 0.62, -0.25, 0.65)
	score.line(solo, THEMES['brinehold'], 2 * bar + 3 * round_, 0.55, 0.2, 0.4, tied=1.03)
	score.line(choir, THEMES['brinehold'], 2 * bar + 3 * round_, 0.34, 0.1, 0.7, tied=1.05, mouth='oh')
	score.line(far_horns, moved(THEMES['brinehold'], -1), 2 * bar + 4 * round_, 0.5, -0.25, 0.8)
	score.line(lyre, moved(THEMES['brinehold'], 1), 2 * bar + 5 * round_, 0.36, 0.3, 0.5)
	score.line(solo, THEMES['brinehold'], 2 * bar + 6 * round_, 0.55, 0.2, 0.4, tied=1.03)
	score.line(far_horns, moved(THEMES['brinehold'], -1), 2 * bar + 6 * round_, 0.56, -0.25, 0.65)
	return score.played('hall')


@music(loud=-22)
def harbor(dice):
	"""II. The same tune at home, in the evening, with something to build"""
	score = Score(dice, 126, tempo=80)
	bar = 3 * score.beat
	round_ = 8 * bar
	score.put(drone(dice, 73.4, 116, 0.2), 0, 0.34, 0, 0.35)
	for turn in range(6):
		start = 2 * bar + turn * round_
		broken(score, dulcimer if turn % 2 else lyre, UNDER['brinehold'], start, bar, '012321', 0.32, -0.3, 0.35)
		if turn >= 1:
			for i, notes in enumerate(UNDER['brinehold']):
				score.chord(strings, notes[:3], start + i * bar, bar, 0.2, 0.5, players=5)
		if turn >= 2:
			score.pattern(frame_drum, 'X..x.x', start, start + round_, score.beat / 2, 0.2, 0.25, 0.3)
	score.line(lyre, moved(THEMES['brinehold'], 1), 2 * bar + round_, 0.42, 0.3, 0.4)
	score.line(solo, THEMES['brinehold'], 2 * bar + 2 * round_, 0.55, 0.15, 0.45, tied=1.03)
	score.line(dulcimer, moved(THEMES['brinehold'], 1), 2 * bar + 3 * round_, 0.36, 0.35, 0.4)
	score.line(far_horns, moved(THEMES['brinehold'], -1), 2 * bar + 3 * round_, 0.42, -0.2, 0.75)
	score.line(solo, moved(THEMES['brinehold'], -1), 2 * bar + 4 * round_, 0.5, 0.15, 0.5, tied=1.03)
	score.line(lyre, moved(THEMES['brinehold'], 1), 2 * bar + 5 * round_, 0.36, 0.3, 0.5)
	return score.played('hall')


@music(loud=-21)
def windsteads(dice):
	"""III. In six, outside: skins, a bone flute, gut strings, and room to run"""
	score = Score(dice, 124, tempo=112)
	bar = 3 * score.beat
	round_ = 8 * bar
	score.put(drone(dice, 73.4, 114, 0.7), 0, 0.36, 0, 0.35)
	for turn in range(8):
		start = 2 * bar + turn * round_
		if start + round_ > 120:
			break
		chords = UNDER['windhollow'] * 2
		quiet = turn in (0, 4)
		broken(score, lyre, chords, start, bar, '021.31' if turn % 2 else '012.12', 0.3, -0.3, 0.3)
		score.pattern(frame_drum, 'X.xx.x' if not quiet else 'X..x..', start, start + round_, score.beat / 2, 0.4 if not quiet else 0.24, 0.1, 0.25)
		if not quiet:
			score.pattern(rim, '..x.xx', start, start + round_, score.beat / 2, 0.14, 0.5, 0.25)
			score.pattern(taiko, 'X..', start, start + round_, score.beat, 0.3, 0, 0.4)
		if turn >= 2 and not quiet:
			for i, notes in enumerate(chords):
				score.chord(strings, notes[:3], start + i * bar, bar, 0.22, 0.4, players=5)
	theme = THEMES['windhollow'] * 2
	score.line(flute, moved(theme, 1), 2 * bar + round_, 0.32, 0.25, 0.45, tied=0.95)
	score.line(solo, theme, 2 * bar + 2 * round_, 0.5, 0.1, 0.35)
	score.line(flute, moved(theme, 1), 2 * bar + 3 * round_, 0.32, 0.25, 0.45, tied=0.95)
	score.line(far_horns, moved(theme, -1), 2 * bar + 3 * round_, 0.46, -0.3, 0.7)
	score.line(flute, moved(THEMES['windhollow'], 1), 2 * bar + 5 * round_, 0.3, 0.25, 0.6, tied=0.95)
	score.line(solo, theme, 2 * bar + 6 * round_, 0.5, 0.1, 0.35)
	score.line(choir, theme, 2 * bar + 6 * round_, 0.3, 0.3, 0.7, mouth='ah', rise=0.15, fall=0.4)
	return score.played('valley', 0.7)


@music(loud=-23)
def mothwood(dice):
	"""IV. A lullaby for somebody who should not go to sleep here"""
	score = Score(dice, 128, tempo=69)
	bar = 3 * score.beat
	round_ = 8 * bar
	score.put(drone(dice, 73.4, 120, 0.5), 0, 0.42, 0, 0.45)
	score.put(bowed_iron(dice, 293.7, 9), 3, 0.12, 0.6, 0.8)
	score.put(bowed_iron(dice, 311.1, 8), 2 * bar + 2 * round_ - 6, 0.12, -0.6, 0.8)
	for turn in range(5):
		start = 2 * bar + turn * round_
		if start + round_ > 124:
			break
		if turn in (1, 2, 4):
			broken(score, dulcimer, UNDER['mothveil'], start, bar, '0.2.3.', 0.16, -0.35, 0.5)
		if turn >= 1:
			for i, notes in enumerate(UNDER['mothveil']):
				score.chord(choir, notes[1:], start + i * bar, bar, 0.24, 0.65, singers=5)
		if turn >= 2:
			score.pattern(taiko, 'x..', start, start + round_, score.beat, 0.16, 0, 0.6, tone=49)
	score.line(bells, moved(THEMES['mothveil'], 1), 2 * bar, 0.16, 0.3, 0.6)
	score.line(solo, THEMES['mothveil'], 2 * bar + round_, 0.38, 0.1, 0.55, tied=1.05)
	score.line(bells, moved(THEMES['mothveil'], 1), 2 * bar + 2 * round_, 0.16, 0.3, 0.6)
	score.line(solo, moved(THEMES['mothveil'], -1), 2 * bar + 2 * round_, 0.34, -0.1, 0.55, tied=1.05)
	score.line(bells, moved(THEMES['mothveil'], 1), 2 * bar + 4 * round_, 0.12, 0.3, 0.8)
	return score.played('hall', 1.2)


@music(loud=-21)
def coldmountain(dice):
	"""V. A long way up, in snow, towards a hammer"""
	score = Score(dice, 126, tempo=80)
	bar = 4 * score.beat
	round_ = 4 * bar
	score.put(drone(dice, 73.4, 118, 0.6), 0, 0.55, 0, 0.35)
	score.put(drone(dice, 36.7, 90, 0.1), 14, 0.35, 0, 0.3)
	score.put(bowed_iron(dice, 146.8, 10), 1, 0.2, -0.5, 0.7)
	for turn in range(9):
		start = 2 * bar + turn * round_
		if start + round_ > 120:
			break
		full = turn in (2, 3, 5, 6, 7)
		score.pattern(taiko, 'X..x..X.' if full else 'X.......', start, start + round_, score.beat / 2, 0.44, 0, 0.4)
		if full:
			score.pattern(anvil, '..X...X.', start, start + round_, score.beat, 0.07, 0.45, 0.6, tone=587.3)
			for i, notes in enumerate(UNDER['coldforge']):
				at = start + i * bar
				score.line(short, [(notes[0], 0.5)] * 8, at, 0.42, -0.3, 0.25)
				score.chord(strings, notes, at, bar, 0.24, 0.45, players=5)
	theme = THEMES['coldforge']
	score.line(solo, moved(theme, -1), 2 * bar + round_, 0.6, 0.1, 0.45)
	score.line(strings, moved(theme, -1), 2 * bar + 2 * round_, 0.62, 0.2, 0.4, rise=0.06, fall=0.25)
	score.line(far_horns, moved(theme, -1), 2 * bar + 3 * round_, 0.6, -0.25, 0.6)
	score.line(solo, THEMES['land'][:8], 2 * bar + 4 * round_, 0.46, 0.15, 0.6, tied=1.04)
	score.line(strings, moved(theme, -1), 2 * bar + 5 * round_, 0.62, 0.2, 0.4, rise=0.06, fall=0.25)
	score.line(choir, theme, 2 * bar + 6 * round_, 0.42, 0.2, 0.6, mouth='ah', rise=0.1, fall=0.4)
	score.line(far_horns, moved(theme, -1), 2 * bar + 6 * round_, 0.56, -0.25, 0.6)
	score.line(solo, moved(theme, -1), 2 * bar + 7 * round_, 0.5, 0.1, 0.6)
	return score.played('hall')


@music(loud=-19)
def battle(dice):
	"""Whoever it is against whoever else: skins and short bows; the hammer's tune and the tide's by turns, then the land's over both"""
	score = Score(dice, 118, tempo=138)
	bar = 4 * score.beat
	round_ = 4 * bar
	roots = ('D3', 'D3', 'F3', 'Eb3', 'D3', 'C3', 'Bb2', 'A2')
	turns = int(114 / round_)
	for turn in range(turns):
		start = turn * round_
		rest = turn in (6, 7)
		big = 'X..x..X...X.x...' if not rest else 'X...............'
		score.pattern(taiko, big, start, start + round_, score.beat / 4, 0.5 if not rest else 0.4, 0, 0.3)
		score.pattern(frame_drum, 'X.xxX.xxX.xxXxxx' if not rest else 'x...x...x...x.x.', start, start + round_, score.beat / 4, 0.24 if not rest else 0.16, 0.25, 0.25)
		for i in range(4):
			root = roots[(turn % 2) * 4 + i]
			fifth = {'D3': 'A3', 'F3': 'C4', 'Eb3': 'Bb3', 'C3': 'G3', 'Bb2': 'F3', 'A2': 'E3'}[root]
			at = start + i * bar
			cell = [(root, 0.5), (root, 0.25), (root, 0.25), (fifth, 0.5), (root, 0.5), (root, 0.25), (root, 0.25), (fifth, 0.5), (root, 0.5), (fifth, 0.5)]
			score.line(short, cell, at, 0.5 if not rest else 0.34, -0.3, 0.2)
			if turn >= 2 and not rest:
				score.chord(strings, (root, fifth), at, bar, 0.26, 0.35, players=5, rise=0.08, fall=0.3)
		if turn and turn % 4 == 0:
			score.put(anvil(dice, 293.7), start, 0.2, 0.4, 0.6)
	quick = THEMES['coldforge']
	tide = [(note, long * 4 / 3) for note, long in THEMES['brinehold']]
	score.line(strings, moved(quick, -1), 2 * round_, 0.7, 0.2, 0.35, rise=0.04, fall=0.2)
	score.line(strings, quick, 3 * round_, 0.55, 0.2, 0.35, rise=0.04, fall=0.2)
	score.line(far_horns, moved(tide, -1), 4 * round_, 0.8, -0.2, 0.5)
	score.line(solo, THEMES['land'][:8], 6 * round_, 0.5, 0.1, 0.5, tied=1.03)
	score.line(strings, moved(quick, -1), 8 * round_, 0.7, 0.2, 0.35, rise=0.04, fall=0.2)
	score.line(choir, quick, 9 * round_, 0.5, 0.2, 0.5, mouth='ah', rise=0.06, fall=0.25)
	land = THEMES['land']
	if turns >= 14:
		score.line(far_horns, moved(land, -1), 10 * round_, 0.8, -0.2, 0.5)
		score.line(choir, land, 10 * round_, 0.5, 0.25, 0.55, mouth='ah', rise=0.1, fall=0.4)
		score.line(strings, moved(quick, -1), 12 * round_, 0.7, 0.2, 0.35, rise=0.04, fall=0.2)
	score.put(taiko(dice, 52), turns * round_, 0.8, 0, 0.5)
	score.put(strings(dice, 73.4, 2.0, 0.05, 1.6), turns * round_, 0.6, 0, 0.4)
	return score.played('hall', 0.8)


@music(loud=-22)
def epilogue(dice):
	"""The heart goes back cracked. The four tunes, one after another and then at once: they fit, near enough"""
	score = Score(dice, 92, tempo=66)
	bar = 4 * score.beat
	score.put(drone(dice, 73.4, 86, 0.2), 0, 0.42, 0, 0.4)
	at = 2 * score.beat
	at = score.line(solo, THEMES['brinehold'][:9], at, 0.5, -0.2, 0.45, tied=1.04)
	at = score.line(flute, moved(THEMES['windhollow'], 1), at + score.beat, 0.26, 0.3, 0.5)
	at = score.line(lyre, THEMES['coldforge'][:9], at + score.beat, 0.4, 0.1, 0.4)
	at = score.line(bells, moved(THEMES['mothveil'][:8], 1), at + score.beat, 0.13, 0.4, 0.6)
	start = at + score.beat
	for i, notes in enumerate(UNDER['land']):
		score.chord(strings, notes, start + i * bar, bar, 0.3, 0.5, players=6)
		broken(score, lyre, [notes], start + i * bar, bar, '01232123', 0.24, -0.3)
		if i % 2 == 0:
			score.put(taiko(dice, 55), start + i * bar, 0.3, 0, 0.5)
	score.line(solo, THEMES['land'], start, 0.56, 0.15, 0.4, tied=1.04)
	score.line(far_horns, moved(THEMES['land'], -1), start, 0.5, -0.25, 0.7)
	score.line(choir, THEMES['land'], start, 0.32, 0.25, 0.7)
	return score.played('hall', 1.1)
