"""
For the cinematics and the missions: things that happen once. The breaking of the stone and the four borders letting go, the hands of
somebody who applauds in the dark; a bell on a skerry, a gate, a lamp lit, a tide.
"""
import numpy as np
from book import sound
from magic import rims
from matter import drawn_in, thump
from raw import hit, stretch, swept
from recorded import bright, dull, of, STREET_ROCKET
from stuff import (
	boom, bubbles, chain, chime, crack, crackle, DOOR_CREAK, drum, flames, glass, gust, hiss, horn, HOWLING, ignite, iron, rubble, rumble,
	splinters, stone, string, told, voices, wave, whoosh
)
from synth import curve, driven, in_room, lows, mixed, steps, sung, swell, through
from tunes import hz

HEART = 21409
CLAPS = 151219
SKERRY_BELL = 479985
CEMETERY_GATE = 399449
MEDIEVAL_DOOR = 673462
BIG_DOOR = 191814


# ---- the opening

@sound(takes=3, loud=-13.5)
def hammer_on_anchor(dice):
	"""Ashka's hammer on Orsen's anchor: the blow the whole fight is about"""
	return in_room(mixed(
		(iron(dice, dice.uniform(150, 175), 0.9, 3.0), 0, 0.9),
		(iron(dice, dice.uniform(330, 360), 0.5, 2.0), 0.002, 0.4),
		(thump(dice, 160, 34, 0.7), 0, 1.2),
		(crack(dice, 1800, 0.04), 0, 1.0),
		(crackle(dice, 0.8, 50, 4200), 0.02, 0.4)
	), 'valley', 0.35, keep=4.2)


@sound(loud=-20)
def time_slows(dice):
	"""Into slow motion: everything slides down out of hearing, and leaves the blood in the ears"""
	slide = sung(curve(1.6, ((0, 330), (0.5, 90), (1.6, 41)))) * curve(1.6, ((0, 0), (0.08, 1), (1.6, 0)))
	air = whoosh(dice, 1.5, 90, 2400, 0.12, 2.0)
	return mixed((driven(slide, 1.8), 0, 0.7), (air, 0, 1.0))


@sound(loud=-19)
def time_returns(dice):
	return mixed((drawn_in(gust(dice, 0.9, 200, 2600, 0.2)), 0, 1.0), (drawn_in(drum(dice, 60, 0.9, 0.3, 0.3)), 0, 0.7), (crack(dice, 2400, 0.02), 0.88, 0.7))


@sound(loud=-20)
def heartbeat(dice):
	beat = hit(HEART, 36.15, 0.24, 0.6, 0.9)
	return mixed((beat, 0, 1.0), (hit(HEART, 15.2, 0.24, 0.6, 0.8), 0.27, 0.7), (thump(dice, 74, 40, 0.26, 0.15), 0, 0.3))


@sound(loud=-26)
def snowflake(dice):
	"""It lands on her hand, and does not melt"""
	return in_room(mixed((chime(dice, hz('A6'), 2.4, 0.6), 0, 0.5), (chime(dice, hz('Eb7'), 1.8, 0.3), 0.012, 0.16)), 'sky', 0.5, keep=5.0)


@sound(loud=-12.5)
def stone_breaks(dice):
	"""The Meetstone: a crack that runs, a breath of nothing, and all of it"""
	run = [(crack(dice, 900 + 260 * i, 0.09), 0.1 * i, 0.5 + 0.1 * i) for i in range(6)]
	whole = mixed(
		(boom(dice, 3.0, 24), 0, 1.0),
		(rubble(dice, 2.4, 2.8, 36), 0.05, 0.8),
		(iron(dice, 73.4, 1.6, 5.0), 0, 0.6),
		(glass(dice, 1.8, 50, 1300), 0.02, 0.5)
	)
	return in_room(mixed(*run, (whole, 0.82, 1.0)), 'sky', 0.35, keep=9.0)


@sound(loud=-19)
def heart_comes_out(dice):
	"""What was in the stone, in the open for the first time: one note, warm, and everything near it leaning in"""
	beat = [(drum(dice, 52, 1.2, 0.2, 0.02), 0.2 + 1.45 * i, 0.7) for i in range(4)]
	hum = voices(dice, (hz('D3'), hz('A3'), hz('D4')), 6.4, 'oo', 0.35)
	return in_room(mixed((hum, 0, 1.2), (rims(dice, 5.6, 0.5), 0.4, 0.6), *beat), 'sky', 0.4, keep=8.5)


@sound(loud=-14)
def sea_stands_up(dice):
	return in_room(mixed(
		(wave(dice, 6.0, 0.62), 0, 1.4),
		(rumble(dice, 6.0, 60, 0.6), 0, 1.2),
		(horn(dice, 55, 5.0, 0.5), 0.4, 0.5),
		(bubbles(dice, 3.0, 40, 90, 500), 0.4, 0.4)
	), 'valley', 0.3, keep=8.0)


@sound(loud=-14.5)
def grass_burns(dice):
	line = flames(dice, 6.0, 380) * curve(6.0, ((0, 0), (0.6, 0.5), (3.4, 1), (6, 0)))
	return in_room(mixed(
		(ignite(dice, 1.4, 300), 0, 1.0),
		(line, 0, 1.6),
		(crackle(dice, 5.6, 80, 3000), 0.2, 0.7),
		(gust(dice, 4.5, 200, 900, 0.5), 0.6, 1.0)
	), 'yard', 0.2)


@sound(loud=-16)
def snow_on_fire(dice):
	"""Embers coming down where snow should: soft, very many, each of them hissing as it lands"""
	fall = [(hiss(dice, dice.uniform(0.2, 0.5), dice.uniform(3800, 7000)), dice.uniform(0, 5.0), dice.uniform(0.05, 0.3)) for _ in range(42)]
	return in_room(mixed(
		*fall,
		(rumble(dice, 6.0, 90, 0.5), 0, 0.9),
		(flames(dice, 6.0, 200) * swell(6.0, 0.5), 0, 0.9)
	), 'hall', 0.25)


@sound(loud=-16)
def sun_goes_out(dice):
	"""As somebody turns a lamp down"""
	falling = curve(4.6, ((0, 293.7), (3.6, 73.4), (4.6, 55)))
	hum = (sung(falling) + 0.5 * sung(falling * 1.5) + 0.3 * sung(falling * 2.01)) * curve(4.6, ((0, 0), (0.4, 1), (3.8, 0.8), (4.6, 0)))
	return in_room(mixed(
		(driven(hum, 1.4), 0, 0.5),
		(drawn_in(gust(dice, 3.8, 160, 1200, 0.6)), 0, 0.8),
		(ignite(dice, 0.5, 500)[::-1], 3.6, 0.3),
		(thump(dice, 80, 30, 0.9), 4.1, 1.0)
	), 'sky', 0.35, keep=8.0)


@sound(takes=4, loud=-24)
def clap(dice, take):
	"""One pair of gloved hands, in a very large dark place"""
	palms = dull(hit(CLAPS, of(take, 0.68, 1.12, 2.11, 1.34), 0.13, 0.6, 0.72), 2200)
	return in_room(mixed((palms, 0, 1.0), (thump(dice, 190, 100, 0.09), 0, 0.25)), 'hall', 0.3, keep=1.8)


# ---- the missions

@sound(takes=2, loud=-17)
def bell(dice, take):
	"""The bell on the skerry, in all weathers"""
	return in_room(hit(SKERRY_BELL, of(take, 5.05, 17.85), 3.9, 0.5, of(take, 1.0, 0.985)), 'valley', 0.3, keep=6.0)


@sound(takes=2, loud=-17)
def far_horn(dice):
	"""Somebody is coming, from a long way off"""
	call = mixed((horn(dice, hz('D3'), 1.0, 0.7), 0, 0.7), (horn(dice, hz('A3'), 2.6, 0.7), 0.85, 0.8))
	return in_room(through(call, lows(1700, 1.5)), 'valley', 0.8, keep=6.0)


@sound(loud=-17)
def gate_opens(dice):
	"""A gate that has not been opened for thirty years"""
	return in_room(mixed(
		(told(hit(CEMETERY_GATE, 0.05, 2.0, 0.7, 0.6), -15), 0, 0.9),
		(told(swept(MEDIEVAL_DOOR, 1.4, 2.4, 0.7, 0.1, 0.4), -15), 0.1, 1.0),
		(told(dull(swept(DOOR_CREAK, 18.8, 1.8, 0.55, 0.2, 0.4), 2200), -18), 0.2, 0.8),
		(chain(dice, 2.8, 60), 0.2, 0.2),
		(rumble(dice, 3.2, 90, 0.5), 0.1, 1.2),
		(told(hit(MEDIEVAL_DOOR, 11.25, 1.2, 0.6, 0.7), -12), 3.1, 1.0),
		(told(hit(BIG_DOOR, 12.85, 0.9, 0.6, 0.6), -14), 3.1, 0.7),
		(iron(dice, 98, 0.5, 1.8), 3.1, 0.3)
	), 'hall', 0.2)


@sound(loud=-17)
def lamp_lit(dice):
	"""The great lamp of Lantern Harbor takes"""
	return in_room(mixed(
		(ignite(dice, 1.4, 380), 0, 0.9),
		(rims(dice, 4.0, 0.66), 0.3, 0.7),
		(voices(dice, (hz('D4'), hz('A4'), hz('F#5')), 4.0, 'ah', 0.4), 0.2, 0.9),
		(drum(dice, 55, 1.6, 0.3, 0.1), 0.3, 0.7)
	), 'sky', 0.35, keep=7.0)


@sound(loud=-13.5)
def wall_blown(dice):
	return in_room(mixed(
		(boom(dice, 2.2, 28), 0, 1.1),
		(rubble(dice, 2.4, 2.4, 40), 0.12, 0.9),
		(splinters(dice, 1.0, 18), 0.05, 0.5)
	), 'valley', 0.35, keep=6.0)


@sound(loud=-16)
def tide_comes(dice):
	return in_room(mixed((wave(dice, 5.0, 0.45), 0, 1.3), (rumble(dice, 5.0, 70, 0.45), 0, 0.8), (bubbles(dice, 3.0, 40), 2.0, 0.25)), 'valley', 0.2, keep=6.5)


@sound(loud=-17.5)
def markstone_held(dice):
	"""The ground knows whose it is"""
	return in_room(mixed(
		(stone(dice, 3.4), 0, 0.8),
		(thump(dice, 110, 40, 0.6), 0, 1.1),
		(drum(dice, 73, 1.4, 0.3, 0.3), 0, 0.8),
		(string(dice, hz('D4'), 2.0, 0.4), 0.05, 0.6),
		(string(dice, hz('A4'), 2.0, 0.4), 0.1, 0.5),
		(gust(dice, 1.6, 300, 1100, 0.5), 0.05, 0.6)
	), 'hall', 0.3, keep=3.6)


@sound(loud=-17.5)
def markstone_lost(dice):
	return in_room(mixed(
		(stone(dice, 3.4), 0, 0.7),
		(rubble(dice, 0.8, 1.2, 24), 0.05, 0.5),
		(string(dice, hz('Eb4'), 1.8, 0.35), 0.05, 0.6),
		(string(dice, hz('D3'), 2.0, 0.4), 0.22, 0.6),
		(thump(dice, 100, 38, 0.6), 0.22, 1.0)
	), 'hall', 0.3, keep=3.2)


@sound(loud=-16)
def kiln_stirs(dice):
	"""The Black Furnace, a step hotter: heard all over the mountain"""
	return in_room(mixed(
		(rumble(dice, 4.0, 60, 0.4), 0, 1.4),
		(iron(dice, 58, 1.4, 4.0), 0.2, 0.6),
		(flames(dice, 3.6, 300) * swell(3.6, 0.35), 0.1, 1.3),
		(horn(dice, hz('D2'), 3.0, 1.0), 0.2, 0.5),
		(horn(dice, hz('Eb2'), 3.0, 0.8), 0.25, 0.3)
	), 'cave', 0.35, keep=6.0)


@sound(loud=-18)
def incoming_whistle(dice):
	"""A hurler's shell on its way down: the note falls as it comes, and stops where the blow is to be"""
	seconds = 1.95
	# (a storm's whistle and a rocket's rush, played ever slower: the note comes down with it)
	rate = 2.4 * 0.24 ** (np.linspace(0, 1, steps(seconds)) ** 1.5)
	place = np.cumsum(rate)
	layers = []
	for source, loud in ((bright(stretch(HOWLING, dice.uniform(47.5, 53), 4.8), 500), 1.0), (stretch(STREET_ROCKET, 0.05, 1.1), 0.6)):
		source = np.tile(told(source, -18), int(place[-1] / len(source)) + 2)
		layers.append((np.interp(place, np.arange(len(source)), source), 0, loud))
	nearer = curve(seconds, ((0, 0), (0.3, 0.2), (1.4, 0.7), (1.93, 1), (seconds, 0)), 1.4)
	return in_room(mixed(*layers)[:len(nearer)] * nearer, 'valley', 0.1, keep=2.05)


@sound(loud=-18)
def war_drums(dice):
	"""Drums on the far side of the water: three to the bar or so, by several hands"""
	strokes = []
	for beat, hard in ((0.0, 1.0), (0.9, 0.6), (1.35, 0.7), (1.8, 1.0), (2.7, 0.6), (3.15, 0.8)):
		for hz_ in (52, 61, 74, 88):
			strokes.append((drum(dice, hz_ * dice.uniform(0.98, 1.02), 1.5, 0.3, 0.25), beat + dice.uniform(0, 0.075), hard * dice.uniform(0.3, 0.6)))
	# (water and a mile of air take the slap off them)
	return in_room(through(mixed(*strokes), lows(900, 1.2)), 'valley', 0.55, keep=5.2)
