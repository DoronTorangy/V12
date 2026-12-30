"""
The Dreadmarrow, all of theirs in one place: how they answer, build, strike and fall, how the dead get up, and what their spells do. They are
dry where the living are wet and wet where the living are dry: bone, gristle, breath drawn in, voices that go backwards and stop where a
word would begin. Under all of it lies one note (`note`), more felt than heard. Nothing of theirs rings, but for what they took from others.
"""
import numpy as np
from book import sound
from magic import backwards, BIG, crazed, dragged, gasp, gurgle, hull, note, push, ULTIMATE, unsaid
from matter import drawn_in, thump
from raw import hit, pitched, swept
from recorded import BONE_DRAGGED, bright, of
from story import HEART
from stuff import (
	bone, bones, boom, breath, bubble, bubbles, chain, cold, crack, drum, flesh, gristle, hiss, horn, iron, low_voice, rubble, rumble, scream, silk,
	splash, stone, told, voices, wave, whispers, whoosh
)
from synth import driven, eased, in_room, lay, looped, mixed, steps

# their chord: a second over a fifth, and what lies between the notes
WRONG = (110.0, 116.5, 164.8, 174.6)


def small(dice, what, wet=0.18):
	return in_room(what, 'near', wet)


# ---- answers

@sound(takes=4, loud=-25)
def select_dreadmarrow(dice):
	return small(dice, mixed((low_voice(dice, dice.uniform(62, 78), 0.34, dice.choice(('oh', 'ah'))), 0, 0.8), (bone(dice, dice.uniform(0.8, 1.2)), 0.02, 0.35)))


@sound(takes=4, loud=-25)
def order_dreadmarrow(dice):
	return small(dice, mixed(
		(low_voice(dice, dice.uniform(74, 90), 0.2, 'eh'), 0, 0.7),
		(low_voice(dice, dice.uniform(58, 68), 0.3, 'oh'), 0.15, 0.8),
		(bone(dice, 0.9), 0.14, 0.4),
		(gristle(dice, 0.2, 90), 0.05, 0.3)
	))


@sound(takes=3, loud=-22)
def hero_dreadmarrow(dice):
	"""One who takes his time over it"""
	return in_room(mixed(
		(low_voice(dice, dice.uniform(46, 52), 0.9, 'oh', 0.8), 0, 0.9),
		(voices(dice, WRONG[1:3], 0.9, 'oo', 0.3), 0.05, 0.5),
		(whispers(dice, 0.6, 10), 0.2, 0.35),
		(drum(dice, 49, 0.7, 0.4, 0.2), 0, 0.6)
	), 'hall', 0.3, keep=2.2)


@sound(loud=-20)
def ready_dreadmarrow(dice):
	return in_room(mixed(
		(gristle(dice, 0.45, 60), 0, 0.8),
		(flesh(dice, 0.9), 0.32, 0.8),
		(bones(dice, 0.3, 6, 0.9), 0.34, 0.5),
		(breath(dice, 0.6, 'ah', 0.2), 0.4, 0.8)
	), 'yard', 0.25)


# ---- what they build

@sound(loud=-18.5)
def built_dreadmarrow(dice):
	"""The last of it grows together, and draws its first breath"""
	return in_room(mixed(
		(gristle(dice, 0.8, 48), 0, 1.0),
		(bones(dice, 0.7, 14, 1.4), 0.1, 0.6),
		(thump(dice, 90, 34, 0.6, 0.6), 0.75, 1.0),
		(low_voice(dice, 40, 1.3, 'ah', 0.9), 0.7, 0.8),
		(breath(dice, 1.3, 'oh', 0.35), 0.75, 0.8)
	), 'cave', 0.2, keep=3.2)


@sound(takes=2, loud=-23)
def door_dreadmarrow(dice):
	return in_room(mixed(
		(bone(dice, 2.2), 0, 0.8),
		(bone(dice, 1.8), 0.09, 0.5),
		(gristle(dice, 0.35, 55), 0.03, 0.6),
		(breath(dice, 0.6, 'oh', 0.3), 0.08, 0.6)
	), 'yard', 0.22)


@sound(loud=-26, loop=True)
def works_dreadmarrow(dice):
	"""It breathes, all of it at once; a heart under it; and somebody inside who has not stopped talking"""
	seconds = 13.0
	out = np.zeros(steps(seconds))
	for i in range(3):
		lay(out, breath(dice, 1.2), 0.35 + i * 11.5 / 3, 0.55)
		lay(out, breath(dice, 1.2)[::-1], 1.9 + i * 11.5 / 3, 0.35)
	out += rumble(dice, seconds, 60, 0.5) * 0.12
	for beat in np.arange(0.3, seconds - 0.6, 11.5 / 9):
		lay(out, thump(dice, 96, 48, 0.2, 0.3), beat, 0.16)
		lay(out, thump(dice, 88, 46, 0.18, 0.3), beat + 0.22, 0.1)
	for _ in range(5):
		lay(out, whispers(dice, dice.uniform(0.5, 1.2), 9), dice.uniform(0, seconds - 1.7), dice.uniform(0.05, 0.14))
	for _ in range(6):
		lay(out, bone(dice, dice.uniform(0.8, 1.8)), dice.uniform(0, seconds - 1), dice.uniform(0.05, 0.14))
	for _ in range(4):
		lay(out, gristle(dice, dice.uniform(0.4, 0.9), dice.uniform(40, 70)), dice.uniform(0, seconds - 1.4), dice.uniform(0.1, 0.25))
	return looped(out)


# ---- fights

@sound(takes=4, loud=-20)
def dread_shot(dice):
	"""Spat"""
	return mixed(
		(flesh(dice, 0.8), 0, 0.6),
		(breath(dice, 0.22, 'eh', 0.15), 0, 0.9),
		(whoosh(dice, 0.3, 380, 1500, 0.3, 1.2), 0.01, 0.6),
		(bubble(dice, 240, 0.02), 0.01, 0.5)
	)


@sound(takes=4, loud=-19)
def dread_hit(dice):
	return in_room(mixed(
		(pitched(flesh(dice, 1.0), dice.uniform(0.88, 1.1)), 0, 0.9),
		(thump(dice, 150, 60, 0.18), 0, 0.6),
		(hiss(dice, 0.45, 2900), 0.02, 0.35),
		(bubbles(dice, 0.3, 30, 200, 700), 0.04, 0.4)
	), 'near', 0.15)


@sound(takes=4, loud=-20)
def cold_shot(dice):
	"""The pale fire let go of"""
	return mixed((cold(dice, 0.45, dice.uniform(1400, 1900)), 0, 1.0), (breath(dice, 0.3, 'oo', 0.2), 0, 0.5), (thump(dice, 170, 90, 0.12), 0, 0.4))


@sound(takes=4, loud=-19)
def cold_hit(dice):
	return in_room(mixed(
		(cold(dice, 0.5, 2300), 0, 0.9),
		(bone(dice, 1.1), 0, 0.6),
		(thump(dice, 160, 66, 0.2), 0, 0.8),
		(crack(dice, 2600, 0.04), 0, 0.5)
	), 'near', 0.18)


# ---- the dead

@sound(loud=-17.5)
def gathers_dreadmarrow(dice):
	"""All of the mouths draw breath, and the note begins"""
	return mixed(
		(unsaid(dice, 1.0, 0.6), 0, 1.0),
		(gasp(dice, 0.9, 0.6), 0.08, 0.9),
		(note(dice, 1.0, 46, 0.9), 0, 1.0),
		(gristle(dice, 0.9, 50), 0, 0.6),
		(rumble(dice, 1.0, 80, 0.85), 0, 1.0)
	)[:steps(1.05)]


# ---- the units' spells

@sound(takes=3, loud=-19)
def whisper(dice):
	"""Close to one ear, and it has somebody's voice"""
	return mixed((whispers(dice, 1.1, 11), 0, 1.0), (gasp(dice, 0.4, 0.7), 0, 0.5), (unsaid(dice, 1.0, 0.9), 0.15, 0.4), (note(dice, 1.0, 58, 0.4), 0.1, 0.3))


@sound(takes=3, loud=-18)
def rouse(dice):
	"""Two get up: the ground lets them go, they take the breath they had not finished"""
	up = [(mixed((gristle(dice, 0.4, 60), 0, 0.9), (bones(dice, 0.3, 5, 1.2), 0.05, 0.7), (rubble(dice, 0.4, 0.7, 20), 0, 0.6)), at, 0.9) for at in (0.05, 0.3)]
	return mixed((note(dice, 1.3, 48, 0.25), 0, 0.9), (push(dice), 0, 0.8), *up, (gasp(dice, 0.7, 0.6), 0.45, 1.0))


@sound(takes=3, loud=-18.5)
def gorge(dice):
	"""It eats: three bites, and it gets down"""
	bites = [(mixed((flesh(dice, 1.0), 0, 0.7), (bones(dice, 0.09, 4, 0.9), 0.01, 0.8), (gristle(dice, 0.2, 60), 0, 0.8)), 0.21 * i, 0.9) for i in range(3)]
	return mixed(*bites, (gurgle(dice, 0.5, 0.55), 0.66, 0.9), (low_voice(dice, 56, 0.5), 0.8, 0.4))


@sound(takes=3, loud=-16.5)
def outcry(dice):
	"""Every mouth it has"""
	seconds = 1.2
	screams = mixed(*[(scream(dice, dice.uniform(0.5, 1.1), seconds), dice.uniform(0, 0.06), 0.4) for _ in range(8)])
	return in_room(mixed(
		(told(driven(screams, 1.8), -10), 0, 0.8),
		(push(dice), 0, 0.9),
		(told(backwards(screams), -16), 0.7, 0.5),
		(gurgle(dice, 0.8, 0.5), 0, 0.5)
	), 'valley', 0.15, keep=2.4)


@sound(takes=3, loud=-17.5)
def duesday(dice):
	"""What it was promised for comes for it: it grows into its armour, and past it"""
	return mixed(
		(iron(dice, 98, 0.3, 1.2), 0, 0.5),
		(gristle(dice, 0.8, 46), 0, 1.0),
		(bones(dice, 0.5, 9, 1.6), 0.15, 0.7),
		(gasp(dice, 0.6, 0.55), 0, 0.8),
		(low_voice(dice, 44, 1.2, 'ah', 0.9), 0.35, 1.0),
		(note(dice, 1.5, 41, 0.4), 0, 0.8)
	)


@sound(takes=2, loud=-18)
def due_asked(dice):
	"""And then a third of it is asked back"""
	return mixed(
		(told(backwards(low_voice(dice, 50, 0.7)), -16), 0, 0.8),
		(bones(dice, 0.4, 8, 1.5), 0.5, 0.9),
		(flesh(dice, 1.0), 0.52, 0.8),
		(gurgle(dice, 0.7, 0.5), 0.55, 0.8)
	)


# ---- Skarneth

@sound(takes=3, loud=-17.5)
def fairbargain(dice, take):
	"""A nail drawn over bone, a seal set, and whoever signed cannot breathe out"""
	pen = told(bright(swept(BONE_DRAGGED, of(take, 0.95, 1.9, 1.5), 0.34, 1.3, 0.01, 0.08), 900), -16)
	return in_room(mixed(
		(pen, 0, 1.0),
		(push(dice, bottom=50), 0.3, 1.0),
		(bone(dice, 2.4), 0.3, 1.0),
		(gasp(dice, 0.5, 0.65), 0.34, 1.0),
		(whispers(dice, 0.8, 13), 0.34, 0.6),
		(note(dice, 1.4, 46, 0.3), 0.3, 0.8)
	), 'hall', 0.15, keep=2.0)


@sound(takes=3, loud=-24)
def bargain_paid(dice):
	"""What he did to somebody, done to him"""
	return mixed((bone(dice, 1.2), 0, 0.8), (told(backwards(flesh(dice, 0.8)), -17), 0, 0.8), (gasp(dice, 0.25, 0.9), 0.05, 0.4))


@sound(loud=-17)
def opengate(dice):
	"""A slab moved that was never to be, and cold air going the wrong way"""
	return in_room(mixed(
		(dragged(dice, 1.1, 0.6), 0, 1.0),
		(iron(dice, 82, 0.4, 1.4), 0, 0.4),
		(drawn_in(cold(dice, 1.0, 1200)), 0.05, 0.9),
		(note(dice, 1.4, 41, 0.6), 0, 1.0),
		(rumble(dice, 1.1, 70, 0.8), 0, 1.4)
	), 'cave', 0.15, keep=1.9)


@sound(takes=2, loud=BIG)
def opengate_hit(dice):
	"""They step out of it, eight of them, and it falls shut"""
	feet = [(mixed((stone(dice, 2.2), 0, 0.8), (bone(dice, 1.6), 0.01, 0.6)), 0.25 + 0.08 * i, 0.5) for i in range(8)]
	return in_room(mixed(
		(boom(dice, 1.3, 32, 0.5), 0, 0.8),
		(cold(dice, 1.4, 1300), 0, 1.0),
		(unsaid(dice, 1.0, 0.7), 0.1, 0.8),
		(crazed(dice, 0.8, 0.5), 0, 0.7),
		*feet,
		(told(dragged(dice, 0.5, 0.6), -13), 0.95, 0.8),
		(told(stone(dice, 4.0), -11), 1.4, 0.9)
	), 'valley', 0.15, keep=3.0)


@sound(takes=2, loud=ULTIMATE)
def nobodyleft(dice):
	"""He reads the names, and they answer: first the breath of all of them at once, then the bones, then the feet"""
	up = []
	for i in range(14):
		one_up = mixed(
			(gristle(dice, 0.4, 55), 0, 0.8),
			(bones(dice, 0.3, 5, 1.2), 0.05, 0.8),
			(gasp(dice, 0.5, dice.uniform(0.5, 0.75)), 0.2, 0.8),
			(rubble(dice, 0.4, 0.7, 20), 0, 0.7)
		)
		up.append((one_up, 0.6 + 0.14 * i + dice.uniform(0, 0.08), dice.uniform(0.4, 0.8)))
	return in_room(mixed(
		(boom(dice, 1.9, 28, 0.5), 0, 0.8),
		(told(note(dice, 5.0, 41, 0.35), -10), 0, 1.0),
		(told(unsaid(dice, 1.6, 0.5), -12), 0.1, 1.0),
		(dragged(dice, 1.4, 0.5), 0.1, 0.8),
		*up,
		(low_voice(dice, 46, 1.4, 'ah'), 2.2, 0.7),
		(told(unsaid(dice, 1.4, 0.7), -14), 2.6, 0.8),
		(rumble(dice, 4.4, 60, 0.3), 0, 1.8)
	), 'cave', 0.18, keep=5.8)


# ---- Mother Rend

@sound(takes=3, loud=-17.5)
def withchild(dice):
	"""Something is put into somebody, and has a heart"""
	beats = [(told(hit(HEART, 36.15, 0.24, 0.6, 1.1), -15), 0.5 + at, 0.8) for at in (0, 0.2, 0.55, 0.75)]
	return mixed(
		(whoosh(dice, 0.3, 260, 1200, 0.5, 1.3), 0, 0.5),
		(flesh(dice, 1.0), 0.12, 1.0),
		(gristle(dice, 0.6, 64), 0.14, 1.0),
		(gasp(dice, 0.4, 0.95), 0.16, 0.7),
		(gurgle(dice, 0.7, 0.6), 0.3, 0.8),
		*beats
	)


@sound(takes=4, loud=-17)
def born(dice):
	"""Out of whoever carried it"""
	cry = scream(dice, dice.uniform(1.25, 1.5), 0.4)
	return mixed(
		(flesh(dice, 1.0), 0, 1.0),
		(silk(dice, 0.25, 1500), 0, 0.7),
		(gristle(dice, 0.4, 70), 0, 0.8),
		(splash(dice, 0.4, 0.8), 0.03, 0.4),
		(bones(dice, 0.2, 5, 0.7), 0.05, 0.6),
		(eased(cry, 0.01, 0.1), 0.2, 0.6)
	)


@sound(takes=2, loud=BIG)
def heartscream(dice):
	"""She calls the ones she lost. It is drawn in first"""
	seconds = 1.25
	high = mixed(*[(scream(dice, pitch, seconds), 0.03 * n, 0.7) for n, pitch in enumerate((1.05, 0.9, 0.7))])
	return in_room(mixed(
		(told(driven(high, 2), -10), 0, 0.8),
		(low_voice(dice, 72, seconds, 'ah', 0.8), 0, 0.8),
		(push(dice, bottom=40), 0, 0.9),
		(note(dice, 1.8, 52, 0.3), 0, 0.8),
		(told(backwards(high), -16), 1.0, 0.7)
	), 'valley', 0.18, keep=3.0)


@sound(takes=2, loud=ULTIMATE)
def thelitter(dice):
	"""All of them, now"""
	births = [(born(dice), 0.55 + 0.19 * i, 0.6) for i in range(9)]
	hearts = [(told(hit(HEART, 36.15, 0.24, 0.6, 0.8), -13), 0.1 + at, 0.9) for at in (0, 0.24, 2.6, 2.84, 3.5, 3.74)]
	return in_room(mixed(
		(boom(dice, 1.6, 30, 0.4), 0, 0.7),
		(told(note(dice, 4.4, 39, 0.3), -11), 0, 1.0),
		(told(low_voice(dice, 46, 1.4, 'ah'), -11), 0.05, 0.9),
		(gristle(dice, 1.4, 38), 0.05, 1.2),
		(told(gurgle(dice, 1.4, 0.45), -13), 0.2, 0.9),
		(silk(dice, 0.6, 1400), 0.4, 0.8),
		*births,
		*hearts,
		(rumble(dice, 3.6, 70, 0.3), 0, 1.4)
	), 'cave', 0.14, keep=5.0)


# ---- Aldrec

@sound(takes=3, loud=-17.5)
def drownedlung(dice):
	"""Water where the air was"""
	return in_room(mixed(
		(gasp(dice, 0.4, 0.8), 0, 1.0),
		(splash(dice, 0.5, 1.2), 0.26, 0.5),
		(gurgle(dice, 0.8, 0.65), 0.3, 1.1),
		(gurgle(dice, 1.0, 0.5), 0.95, 1.0),
		(told(bubbles(dice, 1.7, 46, 130, 620), -17), 0.3, 1.0),
		(push(dice, bottom=48), 0.26, 0.7)
	), 'cave', 0.1, keep=2.3)


@sound(takes=2, loud=BIG)
def kingsword(dice):
	"""He was their king before he was this: the horn they knew, under water, and one word nobody can make out"""
	return in_room(mixed(
		(told(backwards(horn(dice, 73.4, 0.8)), -15), 0, 0.6),
		(horn(dice, 73.4, 1.8, 0.45), 0.25, 0.9),
		(horn(dice, 77.8, 1.6, 0.4), 0.3, 0.6),
		(low_voice(dice, 48, 1.1, 'oh', 0.9), 0.25, 1.0),
		(drum(dice, 46, 1.4, 0.4, 0.3), 0.25, 0.9),
		(note(dice, 2.4, 41, 0.3), 0.2, 0.9),
		(chain(dice, 0.7, 14), 0.3, 0.5)
	), 'valley', 0.2, keep=3.4)


@sound(takes=2, loud=ULTIMATE)
def knee(dice):
	"""The harbour comes up to his shoulders, and everybody goes down"""
	down = [(mixed(
		(stone(dice, 2.4), 0, 0.8),
		(iron(dice, 150, 0.15, 0.6), 0, 0.5),
		(flesh(dice, 0.2), 0, 0.5)
	), 0.95 + 0.07 * i + dice.uniform(0, 0.04), dice.uniform(0.4, 0.8)) for i in range(9)]
	return in_room(mixed(
		(boom(dice, 1.7, 28, 0.4), 0.02, 0.9),
		(wave(dice, 3.4, 0.16), 0, 1.0),
		(told(note(dice, 4.6, 39, 0.3), -10), 0, 1.0),
		(horn(dice, 55, 2.6, 0.5), 0.05, 0.9),
		(horn(dice, 58.3, 2.4, 0.45), 0.15, 0.6),
		(hull(dice, 2.4, 0.6), 0.4, 0.8),
		*down,
		(unsaid(dice, 1.6, 0.5), 1.4, 0.8),
		(gurgle(dice, 1.2, 0.45), 2.0, 0.7),
		(rumble(dice, 3.8, 60, 0.3), 0, 1.6)
	), 'valley', 0.18, keep=5.4)
