"""
The score of the opening, "The Breaking" (`design/game.md`, section 2): eight parts, each begun on a cue, three and a half minutes of them
together. `breaking` is the whole; `breaking-<part>` one part alone, starting on its cue to the sample and dying away by itself after
its end, so that a cinematic may hold a shot longer than was thought. `build.py` writes the seconds of it all to `src/look/breaking.json`.
"""
import numpy as np
from book import music
from instruments import (
	Score, anvil, bells, bowed_iron, choir, drone, far_horns, flute, frame_drum, lyre, rim, solo, strings, taiko
)
from pieces import short
from synth import curve, lay, steps
from tunes import THEMES, moved, tune

# when each part begins, and what is to be seen at which second of the whole
PARTS = {'dawn': 0, 'courts': 33, 'asking': 63, 'fight': 93, 'slow': 131, 'break': 147, 'borders': 161, 'dark': 190}
END = 213
BEATS = {
	'dawn.coast': 3, 'dawn.kiln': 9, 'dawn.grass': 15, 'dawn.wood': 21, 'dawn.stone': 27,
	'courts.brinehold': 33, 'courts.coldforge': 40, 'courts.windhollow': 47, 'courts.mothveil': 54, 'courts.stand': 61,
	'asking.asks': 65, 'asking.nextYear': 74, 'asking.silence': 77, 'asking.snowflake': 85, 'asking.hammerRises': 89,
	'fight.firstBlow': 93, 'fight.armies': 101, 'fight.lightning': 111, 'fight.knife': 119, 'fight.lance': 125,
	'slow.begins': 131, 'slow.anchorFails': 139, 'slow.lastBlow': 146,
	'break.stone': 147, 'break.nothing': 151, 'break.heart': 154,
	'borders.sea': 161, 'borders.grass': 168, 'borders.snow': 175, 'borders.sun': 182,
	'dark.nothing': 190, 'dark.applause': 193, 'dark.malcor': 197, 'dark.title': 205
}
# (so that the whole is as loud as the rest of the music, and the fight a good deal louder than the dawn)
LEVEL = 0.4


def at_(name):
	"""The second of a beat within its own part"""
	return BEATS[name] - PARTS[name.split('.')[0]]


def lasts(part):
	starts = [*PARTS.values(), END]
	return starts[list(PARTS).index(part) + 1] - PARTS[part]


def dawn(dice):
	"""
	Four countries before anybody is up, then the stone they stand round. Eight beats to a country: three of the land, in its own colour, and
	five of its people, who bring the beginning of their tune. The herd does not wait for its three
	"""
	score = Score(dice, lasts('dawn'), tempo=80, tail=7)
	people = 3 * score.beat
	score.put(drone(dice, 73.4, 31, 0.3), 0, 0.5, 0, 0.4)
	score.put(drone(dice, 110, 25, 0.3), 7, 0.26, 0.3, 0.5)
	score.line(lyre, tune('D4:1 A4:2'), score.beat, 0.2, -0.1, 0.6)
	coast = at_('dawn.coast')
	score.chord(strings, ('D3', 'A3', 'F4'), coast, 5.4, 0.22, 0.5, rise=1.1)
	score.line(far_horns, moved(THEMES['brinehold'][:4], -1), coast + people, 0.5, -0.4, 0.8)
	kiln = at_('dawn.kiln')
	score.put(anvil(dice, 293.7), kiln, 0.12, 0.5, 0.85)
	score.put(bowed_iron(dice, 311.1, 4), kiln, 0.1, -0.5, 0.8)
	score.chord(strings, ('D2', 'D3', 'A3'), kiln, 5.2, 0.16, 0.5, rise=0.9)
	score.line(strings, moved(THEMES['coldforge'][:6], -1), kiln + people, 0.36, 0.3, 0.5, rise=0.15)
	score.put(anvil(dice, 293.7), kiln + people, 0.1, 0.5, 0.85)
	grass = at_('dawn.grass')
	score.pattern(frame_drum, 'X.xx.x', grass, at_('dawn.wood') - 0.4, score.beat / 2, 0.12, -0.2, 0.5)
	score.line(flute, moved(THEMES['windhollow'][:7], 1), grass + 2 * score.beat, 0.3, 0.3, 0.55)
	wood = at_('dawn.wood')
	score.put(bells(dice, 1174.7), wood, 0.1, -0.3, 0.8)
	score.chord(choir, ('D4', 'F#4', 'A4'), wood, 4.9, 0.2, 0.7)
	score.line(bells, tune('D6:1.5 A5:.5 C6:1.5 F#5:1.5'), wood + people, 0.14, 0.2, 0.7)
	stone = at_('dawn.stone')
	home = tune('D4:2 A4:1 D5:4.2')
	score.chord(strings, ('D2', 'A2', 'D3', 'A3', 'D4'), stone, 5.4, 0.52, 0.45, rise=0.8)
	score.line(solo, home, stone, 0.6, 0.1, 0.4, tied=1.05)
	score.line(far_horns, moved(home, -1), stone, 0.6, -0.2, 0.65)
	score.line(choir, home, stone, 0.32, 0.2, 0.7, mouth='ah')
	score.put(taiko(dice, 49), stone, 0.6, 0, 0.6)
	return score.played('sky', 0.7)


def courts(dice):
	"""They arrive one after another, to the same drum, each to a tune of their own"""
	score = Score(dice, lasts('courts'), tempo=68.57, tail=6)
	stand = at_('courts.stand')
	score.put(drone(dice, 73.4, stand - 2, 0.3), 0, 0.42, 0, 0.35)
	score.pattern(taiko, 'X...x.x.', 0, stand - 0.1, score.beat / 2, 0.5, 0, 0.4)
	score.pattern(frame_drum, '..x...xx', 7, stand - 0.1, score.beat / 2, 0.2, 0.3, 0.35)
	score.line(far_horns, moved(THEMES['brinehold'][:6], -1), 0.0, 0.72, -0.4, 0.5)
	score.line(strings, THEMES['brinehold'][:6], 0.0, 0.4, -0.3, 0.4, rise=0.12)
	kiln = at_('courts.coldforge')
	score.line(strings, moved(THEMES['coldforge'][:9], -1), kiln, 0.66, 0.35, 0.35, rise=0.05, fall=0.25)
	score.pattern(anvil, 'X.xX', kiln, kiln + 7, score.beat, 0.09, 0.5, 0.5, tone=293.7)
	wind = at_('courts.windhollow')
	score.line(flute, moved(THEMES['windhollow'][:10], 1), wind, 0.36, 0.35, 0.4)
	score.line(solo, THEMES['windhollow'][:10], wind, 0.42, 0.2, 0.4)
	score.pattern(rim, 'xxx.xx', wind, wind + 7, score.beat / 3, 0.18, -0.45, 0.3)
	wood = at_('courts.mothveil')
	score.line(bells, moved(THEMES['mothveil'][:7], 1), wood, 0.2, -0.3, 0.55)
	score.line(choir, THEMES['mothveil'][:7], wood, 0.34, -0.2, 0.65, rise=0.3)
	for i, notes in enumerate((('D3', 'A3', 'D4'), ('D3', 'Bb3', 'D4'), ('F3', 'C4', 'F4'), ('D3', 'A3', 'C4', 'F#4'))):
		score.chord(strings, notes, 7 * i, 7, 0.24 + 0.04 * i, 0.45)
	score.put(taiko(dice, 46), stand, 1.0, 0, 0.6)
	return score.played('hall')


def asking(dice):
	"""She asks. He says next year. A long time nothing at all, and one flake of snow"""
	score = Score(dice, lasts('asking'), tempo=60, tail=4)
	score.line(solo, tune('D4:2 Eb4:1.5 D4:2.5'), at_('asking.asks'), 0.42, 0.25, 0.5, tied=1.03)
	score.put(drone(dice, 73.4, 9, 0.2), 0.2, 0.3, 0, 0.4)
	score.line(solo, moved(tune('A4:1 D4:2'), -1), at_('asking.nextYear'), 0.5, -0.25, 0.5)
	flake = at_('asking.snowflake')
	score.put(strings(dice, 1174.7, 9, 4.0, 1.5, 3, 1.6), flake - 5, 0.07, 0.3, 0.7)
	score.put(bells(dice, 1760), flake, 0.16, 0.1, 0.8)
	score.put(bells(dice, 2489), flake + 0.02, 0.05, 0.1, 0.9)
	rises = at_('asking.hammerRises')
	swell = curve(4.0, ((0, 0), (3.2, 0.5), (3.97, 1), (4.0, 0)), 1.6)
	for tone, gain in ((73.4, 0.9), (77.8, 0.5), (146.8, 0.5), (155.6, 0.4)):
		score.put(strings(dice, tone, 4.2, 0.2, 0.2)[:steps(4.0)] * swell, rises, gain, 0, 0.12)
	score.pattern(taiko, 'xxxxxxxx', rises + 2, rises + 3.95, 0.25, 0.22, 0, 0.12)
	return score.played('hall')


def fight(dice):
	"""Hammer and anchor. Two to the second"""
	score = Score(dice, lasts('fight'), tempo=120, tail=4)
	bar = 4 * score.beat
	end = lasts('fight')
	lightning, knife, lance = at_('fight.lightning'), at_('fight.knife'), at_('fight.lance')
	roots = ('D3', 'D3', 'F3', 'Eb3')
	at = 0.0
	i = 0
	while at < end - 0.01:
		thin = knife <= at < lance
		root = roots[i % 4]
		fifth = {'D3': 'A3', 'F3': 'C4', 'Eb3': 'Bb3'}[root]
		cell = [(root, 0.5), (root, 0.25), (root, 0.25), (fifth, 0.5), (root, 0.5), (root, 0.25), (root, 0.25), (fifth, 0.5), (root, 0.5), (fifth, 0.5)]
		if not thin:
			score.line(short, cell, at, 0.55, -0.3, 0.2)
			score.pattern(taiko, 'X..x..X...X.x...', at, at + bar, score.beat / 4, 0.55, 0, 0.3)
			score.pattern(frame_drum, 'X.xxX.xxX.xxXxxx', at, at + bar, score.beat / 4, 0.24, 0.25, 0.25)
			if at >= at_('fight.armies'):
				score.chord(strings, (root, fifth, root[:-1] + '4'), at, bar, 0.36, 0.35, rise=0.06, fall=0.2)
		at += bar
		i += 1
	for name in ('fight.firstBlow', 'fight.armies', 'fight.lightning', 'fight.lance'):
		score.put(taiko(dice, 46), at_(name), 1.0, 0, 0.5)
		score.put(anvil(dice, 146.8), at_(name), 0.24, 0.3, 0.6)
	kiln = THEMES['coldforge']
	tide = [(note, long * 4 / 3) for note, long in THEMES['brinehold']]
	score.line(strings, moved(kiln, -1), 0, 0.72, 0.3, 0.3, rise=0.03, fall=0.18)
	score.line(far_horns, moved(tide[:9], -1), at_('fight.armies'), 0.85, -0.3, 0.45)
	score.line(strings, kiln[:9], at_('fight.armies') + 2, 0.4, 0.3, 0.35, rise=0.03, fall=0.18)
	wind = [(note, long * 4 / 3) for note, long in THEMES['windhollow']]
	score.line(far_horns, wind, lightning, 0.55, 0.2, 0.5)
	score.line(choir, wind, lightning, 0.5, 0.2, 0.5, mouth='ah', rise=0.06, fall=0.25)
	score.put(strings(dice, 587.3, lance - knife, 0.5, 0.3, 4, 1.5), knife, 0.16, 0.4, 0.5)
	score.put(strings(dice, 622.3, lance - knife, 1.5, 0.3, 4, 1.5), knife, 0.14, -0.4, 0.5)
	score.line(bells, moved([(note, long * 0.75) for note, long in THEMES['mothveil'][:6]], 1), knife + 0.25, 0.2, 0.2, 0.5)
	score.pattern(rim, 'x.x.xxx.', knife, lance, score.beat / 2, 0.2, -0.4, 0.3)
	score.chord(strings, ('D3', 'A3', 'D4', 'F4', 'A4'), lance, end - lance, 0.8, 0.35, rise=0.5, fall=0.1)
	score.chord(choir, ('D4', 'F4', 'A4'), lance, end - lance, 0.6, 0.5, mouth='ah', rise=1.2, fall=0.1)
	return score.played('hall', 0.8)


def slow(dice):
	"""A second made to last. The heart's own drum, and the land's tune as if from under water"""
	score = Score(dice, lasts('slow'), tempo=50, tail=2.5)
	end = lasts('slow')
	score.put(taiko(dice, 41), 0, 1.0, 0, 0.7)
	for i in range(9):
		beat = 1.6 * i + 1.6
		if beat < end - 1:
			score.put(taiko(dice, 48), beat, 0.5, 0, 0.3)
			score.put(taiko(dice, 44), beat + 0.3, 0.3, 0, 0.3)
	score.chord(choir, ('D4', 'A4', 'E5'), 0.4, 8, 0.44, 0.7, mouth='ah', rise=1.6)
	score.line(solo, THEMES['land'][:6], 0.8, 0.5, 0.15, 0.6, tied=1.06)
	fails = at_('slow.anchorFails')
	score.chord(choir, ('D4', 'Bb4', 'F5'), fails, end - fails, 0.52, 0.65, mouth='ah', rise=1.0, fall=0.1)
	swell = curve(end - fails, ((0, 0), (4, 0.3), (end - fails - 0.03, 1), (end - fails, 0)), 1.6)
	for tone, gain in ((73.4, 0.8), (116.5, 0.6), (155.6, 0.4), (233.1, 0.4)):
		score.put(strings(dice, tone, end - fails + 0.5, 0.2, 0.2)[:len(swell)] * swell, fails, gain, 0, 0.2)
	return score.played('sky', 0.6)


def break_(dice):
	"""One blow. Then the room it leaves, and what was in the stone"""
	score = Score(dice, lasts('break'), tempo=54, tail=6)
	for tone, gain in ((41, 1.2), (55, 0.8), (73, 0.5)):
		score.put(taiko(dice, tone), 0, gain, 0, 0.7)
	score.put(anvil(dice, 73.4), 0, 0.5, 0, 0.8)
	score.chord(strings, ('D2', 'A2', 'Eb3'), 0, 1.2, 0.8, 0.6, rise=0.02, fall=2.0)
	heart = at_('break.heart')
	score.chord(choir, ('D4', 'A4'), heart, 5.5, 0.32, 0.7, rise=1.4)
	score.line(bells, tune('D6:2 A6:1 D7:2.5'), heart + 0.4, 0.13, 0.1, 0.75)
	score.put(drone(dice, 73.4, 4.5, 0.1), heart, 0.3, 0, 0.5)
	return score.played('sky', 0.9)


def borders(dice):
	"""The four of them let go. Every tune goes the wrong way"""
	score = Score(dice, lasts('borders'), tempo=66, tail=4)
	grass, snow, sun = at_('borders.grass'), at_('borders.snow'), at_('borders.sun')
	score.put(drone(dice, 55, sun, 0.5), 0, 0.5, 0, 0.35)
	for second in (0, grass, snow, sun):
		score.put(taiko(dice, 46), second, 0.9, 0, 0.6)
	score.line(far_horns, tune('A3:1.5 G3:.5 F3:1 D3:2 C3:1 D3:2'), 0.1, 0.85, -0.3, 0.5)
	score.chord(strings, ('D2', 'D3', 'A3', 'F4'), 0, 7, 0.62, 0.4, rise=1.2)
	score.line(flute, tune('D6:.75 C6:.5 A5:.75 G5:.5 F5:.75 D5:.5 C5:.75 D5:2.5'), grass + 0.1, 0.4, 0.35, 0.5)
	score.chord(strings, ('D3', 'Bb3', 'F4', 'D5'), grass, 7, 0.62, 0.4, rise=0.8)
	score.pattern(short_low, 'XxxXxxXx', grass, snow, 0.219, 0.42, -0.3, 0.3)
	score.line(strings, tune('A3:.5 F3:.5 Eb3:1 D3:1 F3:.5 Eb3:.5 D3:1 C3:1 D3:2'), snow + 0.1, 0.7, 0.3, 0.4, rise=0.05)
	score.chord(strings, ('D3', 'Eb4', 'Bb4'), snow, 7, 0.5, 0.4, rise=0.8)
	score.line(bells, tune('D7:1 Eb7:1 D7:1 Bb6:1 A6:3'), snow + 0.2, 0.1, 0.3, 0.8)
	score.line(choir, tune('D5:1.5 A4:1 C5:1.5 F#4:1.5 D4:2'), sun + 0.1, 0.6, 0.1, 0.6, mouth='ah', rise=0.3)
	score.chord(strings, ('D3', 'A3', 'F#4'), sun, 5.5, 0.5, 0.45, rise=0.5, fall=1.6)
	score.put(bowed_iron(dice, 146.8, 5.5), sun, 0.22, -0.4, 0.6)
	return score.played('hall', 0.9)


def short_low(dice):
	return short(dice, 146.8, 0.1)


def dark(dice):
	"""Nothing. Somebody claps. A lullaby; and the land's first three notes, which are the title"""
	score = Score(dice, lasts('dark'), tempo=60, tail=8)
	score.line(bells, moved([(note, long * 0.8) for note, long in THEMES['mothveil'][:6]], 1), at_('dark.malcor'), 0.14, 0.25, 0.7)
	score.put(drone(dice, 73.4, 7, 0.3), at_('dark.malcor') - 1, 0.24, 0, 0.5)
	title = at_('dark.title')
	for tone, gain in ((46, 1.0), (61, 0.5)):
		score.put(taiko(dice, tone), title, gain, 0, 0.6)
	score.line(far_horns, tune('D3:1 A3:1 D4:4.5'), title, 0.85, -0.2, 0.55)
	score.line(strings, tune('D3:1 A3:1 D4:4.5'), title, 0.6, 0.2, 0.45, rise=0.1, fall=1.8)
	score.chord(strings, ('D2', 'A2', 'D3'), title, 6.2, 0.7, 0.45, rise=0.06, fall=2.4)
	score.chord(choir, ('D4', 'A4', 'D5'), title + 2, 4.4, 0.45, 0.65, mouth='ah', rise=0.6, fall=2.2)
	return score.played('sky', 0.7)


MAKERS = {'dawn': dawn, 'courts': courts, 'asking': asking, 'fight': fight, 'slow': slow, 'break': break_, 'borders': borders, 'dark': dark}


def _dice(part):
	"""(the same for a part alone as within the whole: they are the same sound)"""
	return np.random.default_rng(list(MAKERS).index(part) + 11)


for _part, _maker in MAKERS.items():
	music(loud=None, name=f'breaking-{_part}')(lambda dice, part=_part, maker=_maker: maker(_dice(part)) * LEVEL)


@music(loud=None)
def breaking(dice):
	parts = [(PARTS[part], maker(_dice(part))) for part, maker in MAKERS.items()]
	whole = np.zeros((max(steps(at) + len(sound) for at, sound in parts), 2))
	for at, sound in parts:
		lay(whole, sound, at)
	return whole * LEVEL


def said():
	"""What a cinematic is told of it (`src/look/breaking.json`), in seconds"""
	return {
		'seconds': END,
		'parts': {part: {'music': f'breaking-{part}', 'at': at, 'lasts': lasts(part)} for part, at in PARTS.items()},
		'beats': BEATS
	}
