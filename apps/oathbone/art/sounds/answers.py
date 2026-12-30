"""
A unit answers, picked or sent. No throats: they would have to speak, and nobody here knows their languages. Each race has something it
calls with instead: a conch and a shell, a struck pot and iron, a flute and a skin, a finger on a glass and a wing. A hero answers with the
first notes of the theme of their people.
"""
from book import sound
from magic import moths, rubbed
from matter import thump
from raw import swept
from recorded import bright, dull, of
from stuff import chain, chime, clay, drum, flap, horn, iron, shell, silk, told
from synth import in_room, mixed
from tunes import hz

FLUTE = 543877


def conch(dice, note, seconds):
	return dull(bright(horn(dice, hz(note), seconds, 0.7), 120), 1600)


def pot(dice, note, seconds=0.5):
	"""A fired pot, struck: a note, and dry"""
	return mixed((chime(dice, hz(note), seconds, 0.05), 0, 0.8), (clay(dice, 0.9, 0), 0, 0.4))


def whistle(dice, note, seconds):
	"""A flute of wood, and the breath in it"""
	pitch = hz(note) / 439
	return told(swept(FLUTE, dice.uniform(0.5, 7.0), seconds * pitch, pitch, 0.02, min(0.08, seconds * 0.4)), -14)


def glass_note(dice, note, seconds=0.45):
	"""A wing, and a finger drawn once over the rim of a glass"""
	return mixed((rubbed(dice, hz(note), seconds, 0.25), 0, 0.8), (flap(dice, 0.16, 900), 0, 0.5))


def small(dice, sound_, wet=0.18):
	return in_room(sound_, 'near', wet)


@sound(takes=3, loud=-24)
def select_brinehold(dice):
	note = dice.choice(('D3', 'F3', 'E3'))
	return small(dice, mixed((shell(dice, 0.9), 0, 0.5), (conch(dice, note, 0.38), 0.02, 0.8)))


@sound(takes=3, loud=-24)
def order_brinehold(dice):
	return small(dice, mixed((shell(dice, 0.8), 0, 0.6), (conch(dice, 'D3', 0.2), 0.01, 0.7), (conch(dice, dice.choice(('A3', 'G3')), 0.34), 0.17, 0.8)))


@sound(takes=3, loud=-24)
def select_coldforge(dice):
	return small(dice, mixed((pot(dice, dice.choice(('D5', 'Eb5', 'C5'))), 0, 0.9), (chain(dice, 0.1, 4), 0.03, 0.25)))


@sound(takes=3, loud=-24)
def order_coldforge(dice, take):
	return small(dice, mixed(
		(pot(dice, 'D5'), 0, 0.8),
		(pot(dice, of(take, 'D5', 'Eb5', 'F5')), 0.11, 0.8),
		(iron(dice, 587, 0.06, 0.3), 0.11, 0.25),
		(thump(dice, 170, 90, 0.1), 0.11, 0.4)
	))


@sound(takes=3, loud=-25)
def select_windhollow(dice, take):
	return small(dice, mixed((drum(dice, 150, 0.3, 0.3, 0.7), 0, 0.4), (whistle(dice, of(take, 'A5', 'C6', 'G5'), 0.2), 0.02, 0.6)))


@sound(takes=3, loud=-25)
def order_windhollow(dice, take):
	return small(dice, mixed(
		(drum(dice, 150, 0.3, 0.3, 0.7), 0, 0.5),
		(drum(dice, 190, 0.25, 0.3, 0.7), 0.1, 0.4),
		(whistle(dice, 'A5', 0.1), 0.01, 0.5),
		(whistle(dice, of(take, 'D6', 'C6', 'Bb5'), 0.17), 0.12, 0.6)
	))


@sound(takes=3, loud=-25)
def select_mothveil(dice, take):
	return small(dice, glass_note(dice, of(take, 'D5', 'A4', 'C5')), 0.3)


@sound(takes=3, loud=-25)
def order_mothveil(dice, take):
	return small(dice, mixed((glass_note(dice, 'D5', 0.3), 0, 0.8), (glass_note(dice, of(take, 'A4', 'F#4', 'Eb5')), 0.14, 0.9)), 0.3)


# ---- heroes: the theme of their people, its first notes

@sound(takes=2, loud=-22)
def hero_brinehold(dice):
	return in_room(mixed(
		(conch(dice, 'D3', 0.4), 0, 0.7),
		(conch(dice, 'F3', 0.3), 0.36, 0.7),
		(conch(dice, 'A3', 0.8), 0.6, 0.9),
		(shell(dice, 1.2), 0, 0.5)
	), 'yard', 0.3)


@sound(takes=2, loud=-22)
def hero_coldforge(dice):
	hits = (('D4', 0), ('D4', 0.2), ('Eb4', 0.3), ('D4', 0.42))
	return in_room(mixed(
		*[(iron(dice, hz(note), 0.12, 0.6), at, 0.4) for note, at in hits],
		*[(thump(dice, 130, 60, 0.16), at, 0.6) for _, at in hits]
	), 'yard', 0.3)


@sound(takes=2, loud=-23)
def hero_windhollow(dice):
	notes = (('A5', 0, 0.16), ('C6', 0.17, 0.1), ('D6', 0.27, 0.36))
	return in_room(mixed(
		*[(whistle(dice, note, long), at, 0.7) for note, at, long in notes],
		(drum(dice, 98, 0.5, 0.3, 0.5), 0, 0.7),
		(drum(dice, 98, 0.5, 0.3, 0.5), 0.27, 0.7)
	), 'yard', 0.3)


@sound(takes=2, loud=-23)
def hero_mothveil(dice, take):
	return in_room(mixed(
		(glass_note(dice, 'D5', 0.7), 0, 0.8),
		(glass_note(dice, 'A4', 0.8), 0.24, 0.8),
		(glass_note(dice, of(take, 'C5', 'Eb5'), 1.2), 0.44, 0.9),
		(moths(dice, 0.9), 0.1, 0.4),
		(silk(dice, 0.14, 4200), 0, 0.15)
	), 'hall', 0.35, keep=2.0)


# ---- somebody new steps out of the door

@sound(loud=-21)
def ready_brinehold(dice):
	return in_room(mixed((conch(dice, 'A2', 0.7), 0, 0.8), (shell(dice, 1.3), 0, 0.6), (shell(dice, 1.0), 0.14, 0.6)), 'yard', 0.3)


@sound(loud=-21)
def ready_coldforge(dice):
	return in_room(mixed((iron(dice, hz('D4'), 0.3, 1.2), 0, 0.5), (clay(dice, 1.4, 0.2), 0, 0.7), (pot(dice, 'D5'), 0.16, 0.7)), 'yard', 0.3)


@sound(loud=-21)
def ready_windhollow(dice):
	return in_room(mixed(
		(drum(dice, 98, 0.6, 0.3, 0.6), 0, 0.8),
		(drum(dice, 147, 0.4, 0.3, 0.6), 0.14, 0.6),
		(whistle(dice, 'D6', 0.3), 0.14, 0.5),
		(flap(dice, 0.25, 420), 0.05, 0.5)
	), 'yard', 0.3)


@sound(loud=-22)
def ready_mothveil(dice):
	return in_room(mixed((moths(dice, 0.7), 0, 0.7), (flap(dice, 0.3, 480), 0.05, 0.9), (rubbed(dice, hz('A4'), 1.0, 0.4), 0.1, 0.6)), 'hall', 0.3, keep=1.8)
