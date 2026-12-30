"""
The fight on the hill (`design/duel.md`): one piece under the whole film, in D, and every blow the film shows slowly is a blow in it too. WHEN
has the film's seconds: move one there and build `duel-score` again. Between two of them the beat is stretched a little, so that it always
comes out even.

Two tunes fight in it. Hers is what she loses (`LOSS`), and his is the same with every step turned the other way (`SKARNETH`). When the maul
stops him there is a third (`STOPPED`), an open one, which goes up where theirs come down: it is not over before they stand in line.
"""
import numpy as np

from candidates import low_strings
from orchestra import RATE, Score, midi, note, struck, through
from synth import highs, lows, steps
from themes import ANVIL, FRAME, GREAT, LOSS, SKARNETH, backwards, beats, bent, drone, moved

WHEN = {
	'lightning': 8.0, 'run': 11.0, 'slow': 13.0, 'clash': 14.6, 'blows': 16.3, 'thigh': 20.7, 'lock': 23.6, 'past': 28.4, 'thrown': 29.7,
	'crawls': 33.6, 'cleaver': 36.6, 'ignites': 38.1, 'face': 42.6, 'knee': 45.4, 'gets-up': 48.8, 'grabs': 50.4, 'side': 53.8, 'kneels': 54.6,
	'nothing': 58.9, 'maul': 61.9, 'theme': 64.5, 'sylie': 65.9, 'second': 67.8, 'roars': 71.8, 'three': 73.6, 'orsen': 80.1, 'wing': 81.8,
	'tendon': 85.8, 'horn': 90.0, 'all': 95.1, 'last-cut': 107.5, 'silence': 108.5, 'laugh': 111.8, 'great-laugh': 115.3, 'dead-army': 117.0,
	'far-horn': 123.0, 'peoples': 124.0, 'stand': 131.0, 'faces': 132.6, 'black': 141.0
}
# a blow to each of his steps back
STEPS_BACK = (100.1, 101.1, 102.0, 103.1, 104.1, 104.9, 106.0)

# (what runs under it, by the note it stands on: the second above it scrapes against it)
RUN = (0, 0, 12, 0, 1, 0, -2, 0)
LEAP = (0, 12, 0, 1, 0, 0, 6, 0)
# Somebody has come. (note, beats)
STOPPED = [('D3', 3), ('A3', 1), ('D4', 4), ('C4', 1), ('D4', 1), ('F4', 4), ('E4', 2), ('C4', 2), ('D4', 8)]


def even(begin, end, near=0.25, by=2):
	"""How long half a beat is, so that a whole number of them (of `by`) lies between two moments, and how many"""
	count = max(by, int(round((end - begin) / near / by)) * by)
	return (end - begin) / count, count


def driving(s, begin, end, roots, great='X..X..X.', frame='x.oX.oxo', high='..x..o.x', pattern=RUN, gain=1.0, grows=0.0, iron=0.0):
	"""
	Everybody who beats and saws, bar after bar over `roots`; the bar that has no room before the next moment is broken off, all of it blows.
	`grows`: how much louder it is at its end than at its beginning
	"""
	step, count = even(begin, end)
	for first in range(0, count, 8):
		at, size = begin + first * step, min(8, count - first)
		loud = gain * (1 + grows * first / count)
		root = midi(roots[first // 8 % len(roots)])
		broken = size < 8
		mine = lambda signs: ('XxXxXXXX' if broken else signs)[:size]
		beats(s.beaten, GREAT, mine(great), at, step, 1.15 * loud, 0, 0.35, -3, 2.6)
		beats(s.beaten, FRAME, mine(frame), at, step, 0.62 * loud, -0.35, 0.3, -2)
		if high:
			beats(s.beaten, FRAME, high[:size], at, step, 0.42 * loud, 0.4, 0.3, 3)
		if iron:
			beats(s.beaten, ANVIL, '....X...'[:size], at, step, iron * loud, 0.45, 0.6, -10, 2, 180)
		low_strings(s.beaten, at, step, [root + one for one in pattern[:size]], 0.95 * loud, leans=range(8) if broken else (0, 3, 6))


def falls(s, at, low='D1', gain=1.0, ring=4.0):
	"""All of it on one blow: skin, iron, and the lowest brass there is"""
	for shift, loud in ((-5, 1.5), (-9, 0.9), (0, 0.9)):
		s.beaten.lay(struck(GREAT[int(s.dice.integers(len(GREAT)))], 0, 4.0, shift), at, gain * loud, 0, 0.45)
	s.beaten.lay(struck(ANVIL[0][0], 0, 3.0, -14, 0.8, 120), at, gain * 0.3, 0.2, 0.7)
	s.play('tuba', midi(low) + 12, at, ring, gain * 1.1, 0.1, 0.5, attack=0.03, release=ring * 0.6)
	s.play('bass', midi(low) + 12, at, ring, gain * 0.9, -0.1, 0.4, attack=0.01, release=ring * 0.6, soft=False)
	s.play('horn', midi(low) + 24, at, ring * 0.6, gain * 0.6, 0.3, 0.6, attack=0.02, release=ring * 0.4, soft=False)


def drawn(s, at, seconds, gain=0.8):
	"""What comes before a blow: the same blow, backwards"""
	back = backwards(struck(GREAT[1], 0, seconds, -7, 0.95))
	s.beaten.lay(back * np.linspace(0, 1, len(back))[:, None] ** 1.5, at - len(back) / RATE, gain, 0, 0.35)


def tune(s, player, notes, begin, end, gain, side, far, move=0, **how):
	"""A tune that takes from `begin` to `end`"""
	was, s.beat = s.beat, (end - begin) / sum(beats_ for _, beats_ in notes)
	s.line(player, moved(notes, move), begin, gain, side, far, **how)
	s.beat = was


def everybody(s, notes, begin, end, gain=0.7):
	"""A tune from all who can hold a bow or a horn"""
	tune(s, 'cello', notes, begin, end, gain, -0.25, 0.4, soft=False)
	tune(s, 'viola', notes, begin, end, gain * 0.65, 0.2, 0.45, 12, soft=False)
	tune(s, 'horn', notes, begin, end, gain * 0.8, 0.4, 0.55, soft=False)


def climbs(s, begin, end, pitches, tones, gain=0.34):
	"""Shaking bows that slide together, and are gone when it is time"""
	long = end - begin
	for i, pitch in enumerate(pitches):
		whole = bent(note('cello-shake', pitch, long * 1.6, attack=long * 0.35, release=0.3), tones)[:steps(long)]
		whole[-steps(0.06):] *= np.linspace(1, 0, steps(0.06))[:, None]
		s.lay(whole, begin, gain, i * 0.8 - 0.4, 0.45)


def hearts(s, begin, end, gap, gain, less=1.0, shift=-10):
	"""A heart: `gap` seconds from one to the next, and each time so much of that (`less`)"""
	at = begin
	while at < end - 0.25:
		beats(s.beaten, GREAT, 'x.o', at, 0.13, gain, 0, 0.3, shift, 1.6)
		at, gap = at + gap, gap * less


def hushed(sound, begin, end, fade):
	"""Silence, and it is meant: gone within `fade` seconds from `begin`, there again at `end`"""
	at = np.arange(len(sound)) / RATE
	return sound * np.interp(at, [begin, begin + fade, end - 0.006, end - 0.003], [1, 0, 0, 1])[:, None]


# ---- the film

def over_the_dead(s, t):
	"""Rain, and one cello for all of them"""
	drone(s, 'bass', 'D2', 0.2, t['clash'] - 1, 0.55)
	tune(s, 'cello', LOSS[:5], 1.2, 9.6, 0.8, -0.1, 0.5)
	falls(s, t['lightning'], 'D1', 0.42, 2.5)
	climbs(s, t['lightning'] + 0.3, t['run'], ['D3', 'Eb3'], [0, 0, 0, 1, 3], 0.26)
	driving(s, t['run'], t['slow'], ['D2'], 'X..xX.xX', 'x.xxX.xX', None, gain=0.75, grows=0.3)


def first_blows(s, t):
	# (they are in the air, and nothing beats)
	falls(s, t['slow'], 'D1', 0.5, 1.4)
	climbs(s, t['slow'], t['clash'], ['D3', 'Ab3'], [0, 1, 3, 7], 0.3)
	drawn(s, t['clash'], 1.5, 0.9)
	falls(s, t['clash'], 'D1', 1.2, 2.4)
	driving(s, t['blows'], t['thigh'], ['D2', 'Eb2', 'D2'], iron=0.22, grows=0.15)
	step, _ = even(t['blows'], t['thigh'])
	for i in (0, 3, 6, 8, 11, 14):
		for player, high, loud, side in (('tuba', 'D2', 0.8, 0.2), ('horn', 'D3', 0.55, 0.4), ('horn', 'Eb3', 0.4, -0.3)):
			s.play(player, high, t['blows'] + i * step, 0.36, loud, side, 0.45, attack=0.02, release=0.3, soft=False)
	falls(s, t['thigh'], 'Eb1', 0.95, 2.6)
	tune(s, 'tuba', SKARNETH[:4], t['thigh'] + 0.4, t['lock'], 0.8, 0.2, 0.5, -24)
	climbs(s, t['thigh'], t['lock'], ['A2', 'Bb2'], [0, -1, -1, 0], 0.26)


def the_lock(s, t):
	"""Two faces. A heart, a low note, and bows that rise by less than a tone, because neither of them gives way"""
	begin, end = t['lock'], t['past']
	falls(s, begin, 'D1', 0.6, 2.0)
	drone(s, 'bass', 'D2', begin, end - begin, 0.6, attack=0.3, release=0.3)
	hearts(s, begin + 0.8, end, 0.95, 1.3, 0.93)
	climbs(s, begin + 0.6, end, ['D3', 'Eb3'], [0, 0.3, 0.8, 1.6, 3.0], 0.38)
	climbs(s, begin + 2.4, end, ['A3', 'Bb3'], [0, 0.5, 1.4, 3], 0.28)


def thrown(s, t):
	step, count = even(t['past'], t['thrown'], 0.2)
	beats(s.beaten, GREAT, 'X.xxXX'[:count], t['past'], step, 0.95, 0, 0.35, -3, 1.6)
	low_strings(s.beaten, t['past'], step, [midi('D2')] * count, 0.8, leans=range(8))
	falls(s, t['thrown'], 'C1', 1.05, 3.4)
	climbs(s, t['thrown'], t['crawls'], ['Eb3', 'A3'], [0, 0, -2, -5, -9], 0.34)
	# she crawls: one bow that has no strength left, and the heart
	begin, end = t['crawls'], t['cleaver']
	s.play('cello-shake', 'A4', begin - 0.4, end - begin, 0.16, 0.3, 0.6, attack=1.2, release=0.2)
	hearts(s, begin + 0.3, end, 0.8, 0.55, 0.96)
	drawn(s, end, 1.0, 0.6)
	falls(s, end, 'D1', 1.0, 1.5)
	driving(s, end + 0.5, t['ignites'], ['D2'], gain=0.7, high=None)


def fury(s, t):
	"""It burns, and it is her tune, too fast and too loud"""
	begin, end = t['ignites'], t['face']
	falls(s, begin, 'D1', 1.1, 2.2)
	driving(s, begin, end, ['D2', 'Bb1', 'A1'], 'X..X..XX', 'xoxXxoXx', 'o.xo.xox', LEAP, 1.1, iron=0.3, grows=0.1)
	everybody(s, LOSS[:5], begin, end, 0.95)
	tune(s, 'violin', LOSS[:5], begin, end, 0.36, 0.1, 0.5, 24, soft=False)
	falls(s, end, 'D1', 1.05, 3.0)
	climbs(s, end, t['knee'], ['D3', 'A3'], [0, 0, -1, -3, -6], 0.3)


def his_turn(s, t):
	"""He touches the blood: his tune, on the horn with a hand in it. Then half as fast, and every blow of it lands"""
	drone(s, 'bass', 'D2', t['knee'], t['grabs'] - t['knee'], 0.4, attack=0.8, release=0.5)
	tune(s, 'mute-horn', SKARNETH[:5], t['knee'] + 0.3, t['gets-up'] + 0.4, 0.62, 0.2, 0.5, -12)
	s.play('tuba', 'D2', t['gets-up'], t['grabs'] - t['gets-up'], 0.9, 0.1, 0.5, attack=0.8, release=0.2)
	beats(s.beaten, GREAT, 'xxX', t['gets-up'] + 0.1, 0.5, 0.8, 0, 0.4, -6, 2)
	drawn(s, t['grabs'], 1.1, 0.7)
	begin, end = t['grabs'], t['side']
	step, count = even(begin, end, 0.85, 1)
	for i in range(count):
		at, root = begin + i * step, midi(('D2', 'C#2', 'C2', 'B1')[i % 4])
		beats(s.beaten, GREAT, 'X..x', at, step / 4, 1.3, 0, 0.4, -6, 2.6)
		beats(s.beaten, FRAME, 'X.x.', at, step / 4, 0.6, -0.3, 0.4, -7)
		beats(s.beaten, ANVIL, 'X', at, step, 0.18, 0.4, 0.7, -12, 2.4, 120)
		for player, pitch, loud, side in (('tuba', root, 1.0, 0.15), ('bass', root, 0.9, -0.1), ('horn', root + 12, 0.6, 0.4), ('horn', root + 13, 0.45, -0.3)):
			s.play(player, pitch, at, step * 0.85, loud, side, 0.45, attack=0.03, release=0.25, soft=False)
	falls(s, end, 'Ab0', 1.15, 3.0)
	# and it runs out of all of them
	for i, pitch in enumerate(('D3', 'Eb3', 'A3')):
		s.lay(bent(note('cello-shake', pitch, 5.5, attack=0.1, release=4), [0, -1, -3, -7, -12]), end, 0.3, i * 0.5 - 0.5, 0.5)
	tune(s, 'cello', LOSS[:4], t['kneels'] + 0.2, t['nothing'] - 0.4, 0.34, -0.1, 0.6)


def somebody_has_come(s, t):
	begin = t['maul']
	for low, gain in (('D1', 1.7), ('D2', 0.8)):
		falls(s, begin, low, gain, 2.8)
	for pitch, side in (('D3', -0.4), ('A3', 0.4), ('D4', 0.1)):
		s.play('horn', pitch, begin, 2.7, 0.8, side, 0.55, attack=0.03, release=0.9, soft=False)
	s.play('organ', 'D2', begin, 2.6, 0.7, 0, 0.5, attack=0.05, release=1.0)
	drawn(s, t['theme'], 0.9, 0.6)
	for first, last, roots, low in (('theme', 'sylie', ['D2'], None), ('sylie', 'second', ['Bb1'], 'Bb0'), ('second', 'roars', ['F2', 'G2'], 'F1')):
		if low:
			falls(s, t[first], low, 0.85, 1.6)
		driving(s, t[first], t[last], roots, 'X..X..X.', 'x.oX.oxX', '..x.o.xo', RUN, 1.05, iron=0.2)
	everybody(s, STOPPED, t['theme'], t['roars'] + 0.3, 1.0)
	# he roars
	falls(s, t['roars'], 'Eb1', 1.0, 1.7)
	s.play('horn', 'A3', t['roars'], 1.5, 0.6, 0.4, 0.5, attack=0.05, release=0.3, soft=False)
	drawn(s, t['three'], 1.0, 0.7)


def three_against_one(s, t):
	begin, end = t['three'], t['orsen']
	driving(s, begin, end, ['D2', 'F2', 'G2', 'A2'], 'X..X.X..', 'xoXoxoXo', 'x.o.x.ox', LEAP, 1.05, iron=0.22, grows=0.1)
	tune(s, 'viola', STOPPED, begin, end, 0.75, -0.2, 0.4, soft=False)
	tune(s, 'violin', STOPPED, begin, end, 0.4, 0.3, 0.5, 12, soft=False)
	tune(s, 'horn', STOPPED, begin, end, 0.6, 0.4, 0.5, soft=False)
	# and he hits back: his, from below
	for first, last, low in (('orsen', 'wing', 'Eb1'), ('wing', 'tendon', 'D1')):
		falls(s, t[first], low, 1.05, 1.6)
		driving(s, t[first], t[last], [midi(low) + 12, 'Eb2'], 'X.X..X..', 'X.o.X.ox', None, RUN, 1.0, iron=0.25)
	for player, move, gain, side in (('tuba', -24, 1.05, 0.1), ('horn', -12, 0.8, 0.4)):
		tune(s, player, SKARNETH[:5], t['orsen'] + 0.3, t['tendon'], gain, side, 0.45, move, soft=False)
	# the blade goes through the back of his knee, and nobody breathes
	falls(s, t['tendon'], 'D1', 0.95, 2.4)
	climbs(s, t['tendon'] + 0.4, t['horn'], ['D3', 'A3', 'Eb4'], [0, 1, 2, 4, 7, 12], 0.42)
	step, count = even(t['tendon'] + 2, t['horn'], 0.25)
	for i in range(count):
		beats(s.beaten, GREAT, 'X', t['tendon'] + 2 + i * step, step, 0.35 + 0.75 * i / count, 0, 0.4, -4, 1.6)
	drawn(s, t['horn'], 1.4, 0.9)


def the_push(s, t):
	"""The horn breaks; all three; and then a chord to each of his steps, always one higher"""
	falls(s, t['horn'], 'D1', 1.5, 3.4)
	for pitch in ('D3', 'F3', 'A3'):
		s.play('horn', pitch, t['horn'], 3.0, 0.65, 0, 0.55, attack=0.03, release=1.2, soft=False)
	climbs(s, t['horn'] + 1.5, t['all'], ['F3', 'A3'], [0, 0, 1, 3, 5], 0.34)
	step, count = even(t['horn'] + 3, t['all'], 0.25)
	for i in range(count):
		beats(s.beaten, GREAT, 'X', t['horn'] + 3 + i * step, step, 0.5 + 0.6 * i / count, 0, 0.4, -4, 1.6)
	falls(s, t['all'], 'D1', 1.45, 2.6)
	driving(s, t['all'] + 1.6, STEPS_BACK[0], ['Bb1', 'C2'], 'X.X.X.XX', 'xoxoxXxX', None, gain=0.8, grows=0.4)
	climb = (('D3', 'A3'), ('E3', 'B3'), ('F3', 'C4'), ('G3', 'D4'), ('Ab3', 'Eb4'), ('A3', 'E4'), ('Bb3', 'F4'), ('D4', 'A4'))
	moments = (*STEPS_BACK, t['last-cut'])
	for i, at in enumerate(moments):
		next_ = moments[i + 1] if i + 1 < len(moments) else t['silence']
		low = midi(climb[i][0]) - (24 if i < 4 else 36)
		loud = 1.0 + 0.06 * i
		falls(s, at, low if low >= 24 else low + 12, loud, next_ - at)
		for k, pitch in enumerate(climb[i]):
			for player, move, gain in (('horn', 0, 0.75), ('viola', 12, 0.4), ('cello', 0, 0.55)):
				s.play(player, midi(pitch) + move, at, next_ - at - 0.1, gain * loud, k * 0.7 - 0.35, 0.45, attack=0.02, release=0.2, soft=False)
		if i < len(moments) - 1:
			small, count = even(at, next_, 0.125)
			beats(s.beaten, FRAME, ('X' + 'oxo' * 4)[:count], at, small, 0.7 * loud, 0.25, 0.3, 1, 1.2)
			low_strings(s.beaten, at + small * 2, small * 2, [midi(climb[i][0]) - 12] * (count // 2 - 1), 0.9 * loud, leans=range(8))


def he_laughs(s, t):
	"""One note, too low to be sure of. And then feet, that nobody would call a drum"""
	begin, end = t['laugh'], t['peoples']
	drone(s, 'bass', 'D1', begin, end - begin + 1, 0.8, attack=2.5, release=2)
	drone(s, 'bass', 'D2', t['great-laugh'], end - t['great-laugh'], 0.5, -0.2, attack=2, release=2)
	drone(s, 'tuba', 'Eb2', t['great-laugh'] + 0.5, end - t['great-laugh'] - 1, 0.42, 0.2, 0.7, attack=4, release=1.5)
	step, count = even(t['dead-army'], t['far-horn'], 1.0, 1)
	for i in range(count):
		beats(s.beaten, GREAT, 'x..o', t['dead-army'] + i * step, step / 4 + 0.03, 0.6 + 0.5 * i / count, 0, 0.7, -10, 2.6)
	climbs(s, t['dead-army'], t['far-horn'], ['D3', 'Eb3'], [0, 0, 0, -1, -1], 0.26)


def the_peoples(s, t):
	"""A horn. And then who has come has brought drums, each people their own, and all of them know the same tune by now"""
	s.play('horn', 'A3', t['far-horn'], 1.6, 1.0, -0.5, 1.0, attack=0.08, release=0.8)
	begin, end = t['peoples'], t['stand']
	step, count = even(begin, end)
	for first in range(0, count, 8):
		at, size, loud = begin + first * step, min(8, count - first), 0.7 + 0.5 * first / count
		beats(s.beaten, GREAT, 'X...x.x.'[:size], at, step, 1.4 * loud, 0, 0.5, -5, 3)
		if first >= 8:
			beats(s.beaten, FRAME, 'x.xoX.xo'[:size], at, step, 0.65 * loud, -0.35, 0.45, -3)
		if first >= 16:
			beats(s.beaten, ANVIL, 'X...X...'[:size], at, step, 0.2 * loud, 0.45, 0.6, -10, 2, 180)
		root = midi(('D2', 'Bb1', 'C2', 'D2')[first // 8 % 4])
		for player, pitch, gain, side in (('tuba', root, 1.1, 0.1), ('tuba', root + 7, 0.7, 0.3), ('horn', root + 12, 0.6, -0.3), ('bass', root, 0.8, 0)):
			s.play(player, pitch, at, size * step - 0.1, gain * loud, side, 0.5, attack=0.06, release=0.35)
	tune(s, 'horn', STOPPED, begin + 1, end + 0.3, 0.62, 0.4, 0.6, soft=False)
	tune(s, 'cello', STOPPED, begin + 1, end + 0.3, 0.5, -0.3, 0.5, soft=False)
	falls(s, end, 'D1', 1.2, 1.8)


def faces(s, t):
	"""Almost nothing: a pulse, that comes sooner each time, and something that climbs under their stare until it is cut off"""
	begin, end = t['faces'], t['black']
	drone(s, 'bass', 'D2', begin - 0.5, end - begin + 0.5, 0.34, attack=1, release=0.3)
	at, step, last = begin, 0.98, end - 0.3
	while at < last:
		near = (at - begin) / (end - begin)
		beats(s.beaten, GREAT, 'x', at, step, 0.75 + 0.6 * near, 0, 0.35, -8, 2)
		at, step = at + step, step * (0.98 if near < 0.55 else 0.86)
	climbs(s, end - 4.4, end + 0.6, ['D3', 'Eb3'], [0, 0, 0.5, 1, 2], 0.34)


def levels(sound, points):
	"""How loud it is as it goes: (second, dB)"""
	at = np.arange(len(sound)) / RATE
	return sound * 10 ** (np.interp(at, [when for when, _ in points], [loud for _, loud in points]) / 20)[:, None]


def duel_score(dice):
	"""The fight on the hill, the whole film in one piece: her tune and his, the one that comes to help, and three times nothing at all"""
	t = WHEN
	s = Score(t['black'] + 4, dice, 0.5, 2.6, 4400)
	# (what is struck and what is sawn stands nearer than what is held, and in a smaller room: it is to be felt)
	s.beaten = Score(t['black'] + 4, dice, 0.5, 1.7, 5200)
	for part in (over_the_dead, first_blows, the_lock, thrown, fury, his_turn, somebody_has_come, three_against_one, the_push, he_laughs, the_peoples, faces):
		part(s, t)
	held = levels(s.done(), [
		(0, -6), (t['run'], -6), (t['clash'] - 0.1, -4), (t['clash'], -2), (t['thigh'], -3), (t['lock'], -6), (t['past'] - 0.1, -1), (t['thrown'], -3),
		(t['crawls'] - 0.5, -8), (t['crawls'] + 0.5, -14), (t['cleaver'] - 0.05, -6), (t['cleaver'], -3), (t['ignites'], -1), (t['face'], -3),
		(t['knee'], -10), (t['gets-up'], -7), (t['grabs'], -3), (t['side'], -2), (t['kneels'] + 1, -8), (t['nothing'], -14), (t['maul'], 1),
		(t['theme'], -1.5), (t['three'], -2.5), (t['tendon'], -3), (t['tendon'] + 1, -9), (t['horn'] - 0.05, -2), (t['horn'], 0), (t['horn'] + 2, -6),
		(t['all'] - 0.05, -3), (t['all'], 0), (t['all'] + 2, -4), (STEPS_BACK[0], -2), (t['last-cut'], 0), (t['laugh'], -4), (t['peoples'], -3),
		(t['stand'], 0), (t['faces'], -6), (t['faces'] + 1.5, -12), (t['black'] - 3, -8), (t['black'], 1)
	])
	beaten = s.beaten.done()
	# (leather and rosin: what is low is pushed until it frays a little)
	low = through(beaten, lows(500, 1.5))
	loud = np.sqrt(np.mean(low ** 2)) + 1e-9
	beaten = beaten + through(np.tanh(low / loud * 0.7) * loud, highs(140, 1)) * 0.5
	whole = held * 0.75 + beaten * 1.7
	whole = hushed(whole, t['nothing'] - 1.4, t['maul'], 1.4)
	whole = hushed(whole, t['silence'] - 0.35, t['laugh'], 0.5)
	return hushed(whole, t['black'] - 0.012, 1000, 0.012)
