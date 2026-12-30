"""
The Hill (`design/duel.md`): a film with no words, so that all of it is told by iron, mud, rain, bones and four throats.

Whoever is heard has recordings of their own, and no two share one: Ashka is a woman who hacks and shouts her way over a field, Sylie one
who spars, Orsen a deep-chested man, and Skarneth a man slowed until he is too large, with a beast that breathes as he does (`dead_lord`).
What they say is no word, only what the body gives when it strikes or is struck. The names of the takes are the film's own: `cinematics/duel`.
"""
import numpy as np

from ambiences import bed, scattered
from book import ambience, sound
from matter import thump
from raw import hit, pitched, quieted, stretch, swept
from recorded import (
	BIG_BOOM, BODIES, BODY_ON_DIRT, BONES_BROKEN, bright, CLASH, DOG_BY_ITS_FOOD, dull, KATANA, METAL_BLOWS, METAL_ON_DIRT, MUD_STEPS, of,
	SHAKEN_SHIRT, STABS, TUBE, WOOD_IN_HALL
)
from stuff import (
	boom, chain, crack, DOOR_CREAK, EARTH, fitted, flames, flap, flesh, FOG_HORN, BATTLE_HORN, CONCH, GROWL, HOWLING, ignite, iron, lasting, rubble, shell, silk,
	splinters, TAIKO, THUNDER_DRY, THUNDER_NEAR, told
)
from synth import (
	both, curve, driven, eased, highs, in_room, lay, length, looped, lows, mixed, panned, RATE, steady_loudness, steps, sung, through,
	wander
)

# iron
WINDING = 503023
FIGHT_SCRAPE = 815764
CLASH_AND_LOCK = 518992
SEISMIC = 531862
BED_FRAME = 614063
ARMOUR = 467120
HELMET = 675817
CHAIN_WHIP = 733608
SHIP_CHAIN = 368263
HEAVY_CHAINS = 734608
# mud, blood, bones
SPLATS = 784955
WET_CLOTH = 840086
THICK_MUD = 543775
DIGGING = 82722
SKELETON = 202102
BONES_FALL = 202091
BONES_CLATTER = 837032
WATERMELON = 635049
SWORD_IN_ARMOUR = 733887
TOMATO = 178156
GORE_DRIPS = 513316
WING_SHEETS = 711122
GIANT_WINGS = 572216
# throats
WARRIOR = 439516
OLD_STRUGGLE = 445688
OLD_STRUGGLE_LONG = 445689
IN_PAIN = 572452
KUNG_FU = 218908
LIFTING = 536750
WOMAN_HURT = 796094
ANGRY_GRUNTS = 427972
MAN_STRAINS = 481737
SHORT_GROANS = 803168
SINISTER = 609790
EVIL_MAN = 400503
DEEP_GRUNTS = 218895
ANGRY_SHOUTS = 527737
DEMON = 469123
DEEP_GROWL = 222523
# weather and armies
HEAVY_RAIN = 507902
RURAL_RAIN = 200272
THUNDER_DRY_HEAVY = 446753
THUNDER_BEACH = 399656
THUNDER_ROLLS = 717845
THUNDER_FAR = 581125
MURDER_OF_CROWS = 436788
CROW = 741366
CHARGE = 563011
MARCH = 480434
MARCH_OUTSIDE = 480656
GEAR = 481931
DEAD_HORDE = 669845
DEAD_FEW = 666317
DISTANT_HORN = 512490


# ---- iron

@sound(takes=5, loud=-15)
def duel_clash(dice, take):
	"""Two heavy blades meet: the ring, the same ring an octave down, and the arms behind it"""
	at = of(take, 21.18, 48.72, 54.22, 60.28, 16.03)
	pitch = of(take, 0.74, 0.66, 0.78, 0.7, 0.62)
	ring = bright(hit(CLASH, at, 1.1, 0.75, pitch), 260)
	return in_room(mixed(
		(ring, 0, 1.0),
		(dull(hit(CLASH, at, 0.9, 0.8, pitch * 0.5), 3200), 0, 0.55),
		(told(dull(hit(METAL_BLOWS, of(take, 13.78, 23.46, 33.7, 35.86, 6.08), 0.5, 0.8, 0.85), 1800), -15), 0, 0.55),
		(thump(dice, 170, 62, 0.22), 0, 0.5)
	), 'yard', 0.16, keep=2.0)


@sound(takes=2, loud=-12.5)
def duel_clash_huge(dice, take):
	"""The first blow, and the maul that stops the last one: heard all over the hill"""
	return in_room(mixed(
		(bright(hit(CLASH, of(take, 54.22, 67.1), 1.3, 0.8, of(take, 0.58, 0.46)), 200), 0, 0.9),
		(hit(CLASH_AND_LOCK, 0.0, 3.2, 0.7, of(take, 0.7, 0.52)), 0, 0.8),
		(iron(dice, of(take, 150, 98), 1.0, 3.0), 0, 0.9),
		(told(hit(SEISMIC, 0.0, 1.6, 0.6, of(take, 0.9, 0.7)), -14), 0, 0.7),
		(thump(dice, 170, of(take, 40, 33), 0.7), 0, 1.0),
		(told(hit(SHIP_CHAIN, of(take, 24.6, 20.55), 1.2, 0.7, 0.8), -20), 0.01, of(take, 0.2, 0.8))
	), 'valley', 0.34, keep=of(take, 4.5, 5.5))


def evened(sound):
	"""As loud all through as it is on the whole: no knock stands out"""
	level = through(np.abs(sound), lows(14, 2)).clip(1e-4)
	return sound / level ** 0.75


@sound(takes=2, loud=-19)
def duel_scrape(dice, take):
	"""Neither gives way: edge on edge, slower than anybody wants, and it bites and slips"""
	seconds = of(take, 2.3, 2.9)
	long = lasting(dice, WINDING, *of(take, (20.4, 23.4), (12.0, 15.2)), seconds, 0.72)
	bites = swept(FIGHT_SCRAPE, *of(take, (0.74, 1.15), (6.72, 1.0)), 0.55, 0.004, 0.3)
	strength = wander(dice, seconds, 0.16, 0.45, 1.0) * curve(seconds, ((0, 0.8), (seconds * 0.7, 1), (seconds, 0.3)))
	return in_room(eased(mixed(
		(told(evened(bright(long, 220)), -16) * strength[:len(long)], 0, 1.0),
		(told(bites, -17), 0, 0.9),
		(told(bites[::-1], -20), seconds * 0.5, 0.6)
	)[:steps(seconds)], 0.003, 0.25), 'yard', 0.15)


@sound(takes=4, loud=-22)
def duel_swing_light(dice, take):
	at, seconds = of(take, (0.45, 0.42), (18.97, 0.36), (2.5, 0.38), (5.47, 0.38))
	return mixed(
		(bright(swept(KATANA, at, seconds, 0.95, 0.02, 0.1), 300), 0, 1.0),
		(told(swept(TUBE, of(take, 0.0, 0.5, 1.0, 0.5), 0.3, of(take, 1.1, 1.25, 1.0, 0.95), 0.02, 0.12), -26), 0.02, 1.0)
	)


@sound(takes=4, loud=-18.5)
def duel_swing_heavy(dice, take):
	"""A blade as long as a man, or an anchor: the air has to go somewhere"""
	low = swept(TUBE, of(take, 0.5, 1.0, 0.0, 0.5), 0.36, of(take, 0.46, 0.4, 0.52, 0.36), 0.04, 0.3)
	edge = bright(swept(KATANA, of(take, 0.45, 5.47, 2.5, 18.97), 0.38, 0.6, 0.05, 0.2), 260)
	cloth = bright(swept(SHAKEN_SHIRT, of(take, 3.62, 8.17, 23.6, 12.0), 0.35, 0.75, 0.03, 0.2), 80)
	return mixed((told(low, -15), 0, 1.0), (told(edge, -22), 0.06, 0.9), (told(cloth, -23), 0.04, 0.8))


@sound(takes=3, loud=-13)
def duel_maul(dice, take):
	"""An anchor on plate: no ring, all of it goes into whoever wears it"""
	return in_room(mixed(
		(told(hit(METAL_BLOWS, of(take, 26.8, 23.46, 20.6), 0.9, 0.8, of(take, 0.62, 0.55, 0.68)), -13), 0, 1.0),
		(told(hit(METAL_ON_DIRT, 0.0, 0.4, 0.6, of(take, 0.8, 0.7, 0.9)), -14), 0, 0.8),
		(flesh(dice, 0.3), 0, 0.8),
		(told(hit(ARMOUR, of(take, 10.58, 8.66, 19.52), 0.9, 0.6, 0.72), -18), 0.012, 0.9),
		(thump(dice, 150, 36, 0.55), 0, 1.0)
	), 'yard', 0.2, keep=1.9)


@sound(takes=4, loud=-16)
def duel_cut(dice, take):
	"""Through cloth, and what is under it; and what comes out of there falls on the ground"""
	wet = hit(WATERMELON, of(take, 3.62, 6.52, 9.66, 17.38), 0.3, 0.6, 0.85)
	falls = told(quieted(bright(swept(TOMATO, of(take, 12.2, 24.4, 62.3, 31.4), 0.7, 0.9, 0.03, 0.3), 200), -34), -24)
	return mixed(
		(told(hit(SWORD_IN_ARMOUR, 0.0, 0.42, 0.6, of(take, 0.82, 0.92, 0.74, 1.0)), -17), 0, 0.8),
		(told(bright(wet, 90), -16), 0, 1.0),
		(silk(dice, 0.2, 4200), 0.004, 0.35),
		(flesh(dice, 1.0), 0, 0.8),
		(told(hit(STABS, of(take, 0.0, 0.9, 1.9, 2.9), 0.3, 0.6), -19), 0, 0.6),
		(falls, 0.2, 0.4)
	)


@sound(takes=2, loud=-13)
def duel_ground(dice, take):
	"""The cleaver goes into the hill where she was: mud, a stone under it, and the hill answers"""
	return in_room(mixed(
		(told(hit(SPLATS, of(take, 8.26, 5.02), 0.5, 0.6, 0.62), -15), 0, 1.0),
		(told(hit(BODIES, of(take, 30.25, 3.96), 0.35, 0.7, 0.6), -13), 0, 0.8),
		(told(hit(CLASH, of(take, 62.3, 49.45), 0.5, 0.8, 0.5), -21), 0, 0.8),
		(crack(dice, 900, 0.1), 0.004, 0.6),
		(rubble(dice, 1.1, 1.0), 0.03, 0.6),
		(told(bright(hit(SPLATS, of(take, 6.9, 15.42), 0.6, 0.7, 0.8), 200), -22), 0.18, 0.9),
		(thump(dice, 140, 34, 0.6), 0, 1.1)
	), 'valley', 0.12, keep=2.4)


@sound(loud=-14.5)
def duel_horn_breaks(dice):
	"""As thick as an arm, and grown there for longer than she has lived: it gives all at once"""
	return in_room(mixed(
		(told(hit(BONES_BROKEN, 1.0, 0.5, 0.6, 0.6), -14), 0, 1.0),
		(splinters(dice, 0.6), 0.004, 0.8),
		(crack(dice, 1100, 0.15), 0, 0.9),
		(told(hit(WOOD_IN_HALL, 4.0, 0.3, 0.7, 0.6), -17), 0, 0.7),
		(thump(dice, 180, 58, 0.3), 0, 0.7),
		# (the end of it comes down among the bones)
		(told(hit(WOOD_IN_HALL, 8.31, 0.3, 0.7, 0.75), -23), 0.62, 0.8),
		(told(hit(BONES_CLATTER, 7.78, 0.4, 0.6, 0.7), -25), 0.7, 0.8)
	), 'yard', 0.22, keep=1.9)


@sound(loud=-14)
def duel_ignite(dice):
	"""The brand remembers what it is"""
	return in_room(mixed(
		(ignite(dice, 1.5, 190), 0, 1.0),
		(told(hit(CLASH, 23.85, 1.1, 0.8, 0.5), -20), 0, 0.6),
		(flames(dice, 2.4, 220) * curve(2.4, ((0, 0), (0.3, 1), (2.4, 0))), 0.1, 1.5),
		(thump(dice, 110, 38, 0.6), 0, 0.7)
	), 'valley', 0.15, keep=3.0)


@sound(loud=-25, loop=True)
def duel_brand(dice):
	"""It burns while she holds it, and the rain falls into it"""
	seconds = 11.5
	fire = flames(dice, seconds, 240) * wander(dice, seconds, 0.22, 0.6, 1.0)
	rain = bright(lasting(dice, 382313, 20.0, 60.0, seconds), 2500)
	return looped(mixed((told(fire, -18), 0, 1.0), (told(rain, -33), 0, 1.0)), 1.5)


# ---- bodies

@sound(takes=3, loud=-15.5)
def duel_fall(dice, take):
	"""All of somebody, in iron, into the mud"""
	return in_room(mixed(
		(told(hit(BODIES, of(take, 21.02, 0.3, 27.7), 0.6, 0.6, of(take, 0.82, 0.75, 0.7)), -14), 0, 1.0),
		(told(hit(BODY_ON_DIRT, 0.34, 0.9, 0.5, 0.85), -18), 0.01, 0.8),
		(told(hit(SPLATS, of(take, 3.24, 15.4, 33.35), 0.6, 0.6, of(take, 0.75, 0.8, 0.7)), -18), 0.01, 0.9),
		(told(hit(ARMOUR, of(take, 13.2, 3.93, 15.45), 0.9, 0.6, 0.85), -20), 0.02, 0.9),
		(told(hit(ARMOUR, of(take, 6.55, 18.1, 7.93), 0.6, 0.6, 0.9), -26), of(take, 0.3, 0.38, 0.34), 0.9),
		(thump(dice, 120, 42, 0.35), 0, 0.8)
	), 'yard', 0.1, keep=1.6)


@sound(takes=3, loud=-18)
def duel_slide(dice, take):
	"""Two heels that do not lift, and a furrow behind them: mud, water, and whoever lies in it"""
	seconds = of(take, 1.6, 2.3, 3.0)
	slows = curve(seconds, ((0, 0.75), (0.08, 1), (seconds * 0.55, 0.75), (seconds, 0)), 1.3)
	plough = lasting(dice, DIGGING, 0.2, 7.4, seconds, 0.85)
	wet = [(quieted(swept(SPLATS, one_of, 0.62, dice.uniform(0.6, 0.8), 0.06, 0.25), -40), 0.17 * i, dice.uniform(0.5, 1.0))
		for i, one_of in enumerate(dice.permutation([3.1, 4.9, 6.8, 8.75, 15.35, 17.7, 19.75, 31.7, 33.3, 11.1, 13.2, 21.7, 23.6, 27.6, 30.2, 25.3, 28.9])[:max(4, int(seconds / 0.17) - 2)])]
	bones = bright(lasting(dice, SKELETON, 0.6, 4.9, seconds, 0.9), 500)
	water = bright(lasting(dice, WET_CLOTH, 17.0, 19.0, seconds, 0.8), 500)
	whole = mixed((told(bright(plough, 60), -18), 0, 1.0), (told(mixed(*wet), -17), 0, 1.0), (told(bones, -26), 0, 1.0), (told(water, -24), 0, 1.0))
	return eased(fitted(whole, seconds) * slows * wander(dice, seconds, 0.09, 0.6, 1.0), 0.004, 0.2)


def skull(dice, size=1.0):
	"""A thing that is hollow and has teeth"""
	return mixed(
		(told(hit(WOOD_IN_HALL, (4.03, 8.34)[dice.integers(2)], 0.14, 0.8, dice.uniform(1.0, 1.3) / size), -20), 0, 0.8),
		(shell(dice, 0.7 * size), 0, 0.8),
		(told(hit(BONES_CLATTER, (1.12, 2.64, 7.79, 13.69, 17.3)[dice.integers(5)], 0.12, 0.6, dice.uniform(0.6, 0.8)), -23), 0.003, 0.9)
	)


@sound(takes=5, loud=-20)
def duel_skulls(dice, take):
	"""Somebody's foot, and they roll: every knock a little sooner and smaller than the last"""
	first = told(hit(BONES_FALL, of(take, 0.72, 1.73, 0.78, 1.74, 0.85), of(take, 0.5, 0.45, 0.35, 0.6, 0.4), 0.7, of(take, 0.7, 0.75, 0.62, 0.8, 0.68)), -20)
	knocks, at, gap, loud = [], of(take, 0.13, 0.1, 0.16, 0.2, 0.11), dice.uniform(0.17, 0.25), 0.8
	for _ in range(of(take, 6, 4, 8, 5, 7)):
		knocks.append((skull(dice, dice.uniform(0.85, 1.25)), at, loud))
		at += gap * dice.uniform(0.75, 1.2)
		gap *= 0.86
		loud *= 0.76
	return mixed((first, 0, 1.0), (skull(dice, 1.1), 0, 1.0), *knocks)


@sound(takes=4, loud=-17)
def duel_step_heavy(dice, take):
	"""His: one, and then a long time nothing"""
	return mixed(
		(told(hit(BODIES, of(take, 15.2, 18.55, 7.28, 26.38), 0.3, 0.7, 0.55), -15), 0, 1.0),
		(told(hit(SPLATS, of(take, 23.05, 3.24, 32.7, 17.82), 0.42, 0.6, 0.55), -20), 0.008, 0.9),
		(told(hit(HELMET, of(take, 4.75, 7.8, 10.62, 13.5), 0.3, 0.6, 0.7), -27), 0.05, 0.8),
		(thump(dice, 95, 38, 0.36, 0.2), 0, 1.0)
	)


@sound(takes=5, loud=-23)
def duel_step(dice, take):
	"""Boots, in what the rain and the dead have made of the hill"""
	return mixed(
		(told(quieted(hit(MUD_STEPS, of(take, 1.0, 4.62, 6.02, 8.97, 11.95), 0.4, 0.6, 0.92)), -20), 0, 1.0),
		(told(bright(hit(SPLATS, of(take, 6.45, 1.36, 15.0, 31.0, 32.72), 0.24, 0.6, of(take, 0.9, 0.8, 0.95, 0.85, 1.0)), 150), -23), 0.004, 0.8),
		(thump(dice, 130, 62, 0.12, 0.2), 0, 0.2)
	)


@sound(takes=3, loud=-22)
def duel_armour(dice, take):
	"""Getting up in it"""
	first, second = of(take, (3.8, 4.7), (13.0, 14.0), (18.0, 1.95))
	leather = bright(swept(559079, of(take, 0.7, 10.9, 14.4), 0.7, 0.9, 0.05, 0.3), 150)
	return mixed(
		(told(hit(ARMOUR, first, 0.7, 0.6, 0.9), -19), 0, 1.0),
		(told(swept(ARMOUR, second, 0.8, 0.85, 0.03, 0.4), -22), of(take, 0.4, 0.34, 0.5), 1.0),
		(told(leather, -27), 0.05, 1.0),
		(told(hit(HELMET, of(take, 1.65, 21.15, 24.1), 0.3, 0.6, 0.9), -26), of(take, 0.75, 0.62, 0.9), 0.8)
	)


@sound(takes=3, loud=-16)
def duel_wings(dice, take):
	"""White wings, and the rain that was on them"""
	return mixed(
		(told(bright(hit(WING_SHEETS, of(take, 22.18, 31.98, 34.27), 0.5, 0.6, 0.95, 0.2), 45), -15), 0, 1.0),
		(told(bright(hit(GIANT_WINGS, of(take, 0.2, 4.1, 8.18), 0.5, 0.7), 70), -17), 0, 0.8),
		(flap(dice, 0.4, 260), 0.01, 0.9),
		(told(bright(swept(WET_CLOTH, of(take, 3.42, 6.46, 11.5), 0.3, 1.1, 0.02, 0.15), 1200), -30), 0.05, 1.0)
	)


# ---- throats

def voice(name, start, end, pitch=1.0, room=0.06, soft=False, share=0.08):
	"""What somebody gave between two seconds of a recording, and nothing of the room they were in"""
	if soft:
		heard = swept(name, start, end - start, pitch, 0.03, 0.12)
	else:
		heard = hit(name, start, end - start, 0.22, pitch, share)
	return in_room(quieted(bright(heard, 95), -34, 0.1), 'yard', room, keep=length(heard) + 0.35)


ASHKA = 0.92


@sound(takes=6, loud=-17)
def voice_ashka_effort(dice, take):
	start, end = of(take, (64.0, 64.36), (65.6, 66.05), (71.05, 71.5), (98.47, 98.9), (99.27, 99.72), (100.02, 100.44))
	return voice(WARRIOR, start, end, ASHKA)


@sound(takes=4, loud=-17)
def voice_ashka_hurt(dice, take):
	start, end = of(take, (45.97, 46.52), (40.86, 41.58), (47.55, 48.2), (44.68, 45.12))
	return voice(WARRIOR, start, end, ASHKA, share=of(take, 0.3, 0.1, 0.1, 0.1))


@sound(takes=3, loud=-19)
def voice_ashka_strain(dice, take):
	"""Everything she has, through her teeth, and it is not enough"""
	name, start, end = of(take, (OLD_STRUGGLE, 3.4, 5.66), (OLD_STRUGGLE, 5.78, 7.92), (OLD_STRUGGLE_LONG, 14.0, 16.2))
	return voice(name, start, end, of(take, 0.8, 0.82, 0.86))


@sound(takes=2, loud=-14)
def voice_ashka_scream(dice, take):
	"""One vowel, all of her"""
	if take == 0:
		return voice(WARRIOR, 54.33, 55.45, ASHKA, 0.12)
	return voice(WARRIOR, 72.5, 73.42, 0.88, 0.12)


@sound(loud=-26, loop=True)
def voice_ashka_breath(dice):
	"""In, and out, and in: there is not enough of it on this hill"""
	return looped(told(quieted(bright(stretch(IN_PAIN, 1.35, 15.2), 180), -30, 0.15), -20), 0.5)


def dead_lord(dice, heard, beast=0.5, flutter=0.35, room=0.16):
	"""
	Skarneth: a man's voice already slowed, that flutters as if the throat were too large for it, and a beast that opens its mouth whenever
	he does (its strength follows his)
	"""
	seconds = length(heard)
	rough = 1 - flutter * (0.5 + 0.5 * np.sin(np.cumsum(2 * np.pi * wander(dice, seconds, 0.12, 22, 34)) / RATE))
	strength = through(np.abs(heard), lows(9, 2)).clip(0)
	strength = strength / (strength.max() + 1e-9)
	under = lasting(dice, DOG_BY_ITS_FOOD, 24.8, 33.0, seconds, 0.5)
	deep = through(lasting(dice, DEEP_GROWL, 0.4, 3.0, seconds, 0.85), highs(45, 2))
	animal = (told(under, -18)[:len(heard)] + told(deep, -18)[:len(heard)] * 0.8) * strength[:len(under)] ** 0.7
	# (and his teeth: without them he is only a rumble on a small speaker)
	teeth = through(driven(heard / (np.abs(heard).max() + 1e-9), 5), both(highs(900, 1.5), lows(5200, 1))) * strength[:len(heard)] ** 0.5
	return in_room(mixed(
		(told(heard[:len(rough)] * rough[:len(heard)], -16), 0, 1.0), (told(teeth, -23), 0, 1.0), (animal, 0, beast * 1.6)
	), 'valley', room, keep=seconds + 0.9)


def slowed(name, start, end, pitch, soft=False):
	if soft:
		return quieted(bright(swept(name, start, end - start, pitch, 0.06, 0.3), 45), -36, 0.12)
	return quieted(bright(hit(name, start, end - start, 0.3, pitch, 0.08), 45), -36, 0.12)


@sound(takes=6, loud=-16)
def voice_skarneth_effort(dice, take):
	"""He does not shout. It is the breath that a door gives"""
	start, end = of(take, (0.56, 0.9), (3.22, 3.56), (9.2, 9.58), (10.35, 10.76), (12.93, 13.25), (15.3, 15.62))
	return dead_lord(dice, slowed(ANGRY_GRUNTS, start, end, of(take, 0.6, 0.64, 0.68, 0.62, 0.52, 0.6)))


@sound(takes=4, loud=-16)
def voice_skarneth_hurt(dice, take):
	start, end = of(take, (5.58, 6.18), (10.1, 10.54), (11.62, 12.1), (2.98, 3.3))
	return dead_lord(dice, slowed(SHORT_GROANS, start, end, of(take, 0.42, 0.46, 0.44, 0.42)), 0.6)


@sound(takes=3, loud=-19)
def voice_skarneth_growl(dice, take):
	"""Under the breath, for nobody"""
	if take == 0:
		heard = slowed(DEMON, 0.35, 3.4, 0.86, True)
	elif take == 1:
		heard = slowed(758044, 0.84, 1.78, 0.62, True)
	else:
		heard = slowed(GROWL, 1.4, 3.6, 0.62, True)
	return dead_lord(dice, heard, 0.8, 0.45)


@sound(takes=2, loud=-17)
def voice_skarneth_strain(dice, take):
	"""Three of them at once, and he holds"""
	first = slowed(MAN_STRAINS, *of(take, (8.33, 9.08), (11.4, 12.22)), 0.46, True)
	second = slowed(MAN_STRAINS, *of(take, (11.4, 12.22), (8.33, 9.08)), 0.42, True)
	return dead_lord(dice, mixed((first, 0, 0.8), (second, length(first) - 0.75, 1.0)), 0.7, 0.4)


@sound(loud=-16)
def voice_skarneth_laugh(dice):
	"""It begins as if he had a cough. It is not a cough: three and a half seconds in, his head goes back"""
	small = slowed(SINISTER, 0.26, 2.72, 0.66, True)
	great = slowed(SINISTER, 3.9, 6.6, 0.62, True)
	small = told(small, -19) * fitted(curve(length(small), ((0, 0.3), (1.4, 0.4), (3.2, 0.9), (length(small), 1.1))), length(small) + 1e-5)[:len(small)]
	joined = mixed((small, 0, 1.0), (told(great, -15), 3.48, 1.0))
	return dead_lord(dice, joined, 0.22, 0.2, 0.26)


@sound(loud=-17)
def voice_skarneth_laugh_short(dice):
	return dead_lord(dice, slowed(EVIL_MAN, 1.9, 3.55, 0.68), 0.22, 0.2, 0.22)


@sound(loud=-13)
def voice_skarneth_roar(dice):
	"""Once"""
	man = slowed(ANGRY_SHOUTS, 0.42, 1.95, 0.52, True)
	other = slowed(ANGRY_SHOUTS, 14.95, 15.85, 0.4, True)
	animal = slowed(DEMON, 1.35, 4.4, 0.8, True)
	return dead_lord(dice, mixed((told(man, -15), 0, 1.0), (told(other, -17), 0.12, 0.8), (told(animal, -16), 0, 0.9)), 0.9, 0.4, 0.4)


@sound(takes=4, loud=-17)
def voice_orsen_effort(dice, take):
	start, end = of(take, (0.0, 0.5), (2.64, 2.98), (5.78, 6.18), (9.74, 10.12))
	return voice(DEEP_GRUNTS, start, end, 0.9)


@sound(takes=2, loud=-17.5)
def voice_orsen_hurt(dice, take):
	start, end = of(take, (1.2, 1.78), (8.32, 8.72))
	return voice(DEEP_GRUNTS, start, end, 0.86)


@sound(loud=-14.5)
def voice_orsen_shout(dice):
	"""Somebody who has called over a harbour for forty years"""
	return voice(ANGRY_SHOUTS, 3.2, 4.35, 0.8, 0.14)


@sound(takes=4, loud=-18)
def voice_sylie_effort(dice, take):
	start, end = of(take, (1.29, 1.5), (4.23, 4.42), (4.87, 5.24), (12.29, 12.62))
	return voice(KUNG_FU, start, end, 1.06)


@sound(takes=2, loud=-18)
def voice_sylie_hurt(dice, take):
	name, start, end, pitch = of(take, (LIFTING, 0.36, 0.95, 1.08), (WOMAN_HURT, 0.02, 0.36, 0.94))
	return voice(name, start, end, pitch)


# ---- the weather

@ambience(loud=-24)
def duel_rain(dice):
	"""It has rained since before the battle"""
	wide = lasting(dice, HEAVY_RAIN, 0.5, 53.0, 46.0, 1.0, wide=True)
	near = lasting(dice, RURAL_RAIN, 1.0, 43.0, 46.0, 0.9)
	low = through(wide, lows(260, 1.5))
	return looped(wide * 10 ** ((-24 - steady_loudness(wide)) / 20) + panned(near * 10 ** ((-29 - steady_loudness(near)) / 20), 0.15)[:len(wide)] - low * 0, 5.0)


@ambience(loud=-27)
def duel_wind(dice):
	"""Over the top of the hill, and through whatever stands there"""
	low = bed(dice, 719095, 2.0, 60.0, -24, 0.7)
	note = lasting(dice, HOWLING, 47.0, 59.5, length(low), 0.62)[:len(low)]
	note = panned(told(note, -30) * wander(dice, length(low), 4.0, 0.1, 1.0)[:len(note)], -0.3)
	return looped((low[:len(note)] + note) * wander(dice, length(low), 5.0, 0.55, 1.0)[:len(note), None], 5.0)


@sound(takes=3, loud=-11.5)
def duel_thunder_near(dice, take):
	"""On the hill itself"""
	name, at, long = of(take, (THUNDER_NEAR, 0.55, 5.5), (THUNDER_BEACH, 0.3, 6.0), (THUNDER_DRY, 1.86, 7.0))
	return in_room(mixed(
		(told(hit(name, at, long, 0.6, 0.92, 0.3), -12), 0, 1.0),
		(told(dull(hit(THUNDER_DRY_HEAVY, 1.05, 7.0, 0.6, of(take, 0.9, 0.8, 1.0), 0.3), 900), -13), 0.02, 0.8),
		(crack(dice, 2600, 0.03), 0, 0.5),
		(thump(dice, 120, 30, 0.9), 0.01, 0.6)
	), 'sky', 0.12, keep=8.0)


@sound(takes=4, loud=-19)
def duel_thunder_far(dice, take):
	name, at, long, pitch = of(take, (THUNDER_ROLLS, 1.6, 7.0, 0.9), (THUNDER_ROLLS, 44.8, 8.0, 0.85), (THUNDER_FAR, 4.3, 7.0, 0.8), (THUNDER_ROLLS, 126.0, 8.0, 0.8))
	return dull(swept(name, at, long, pitch, 0.25, 4.0), 700)


@sound(loud=-24)
def duel_crows(dice):
	"""They have seen that it is over, for nearly everybody"""
	far = [(told(quieted(bright(swept(MURDER_OF_CROWS, at, 0.6, 0.9, 0.05, 0.2), 600), -24), -20), when, loud) for at, when, loud in (
		(3.3, 0.5, 0.8), (5.5, 1.9, 0.6), (14.8, 3.2, 0.7), (18.3, 4.4, 0.5))]
	near = told(swept(CROW, 0.05, 0.85, 0.82, 0.02, 0.1), -21)
	return in_room(mixed((near, 0, 0.8), *far), 'valley', 0.45, keep=7.0)


# ---- the armies

def period(sound, low=0.4, high=0.9):
	"""How long one step of a marching column takes"""
	level = np.abs(through(sound, highs(200, 1)))
	hop = RATE // 200
	level = level[:len(level) // hop * hop].reshape(-1, hop).mean(axis=1)
	level = level - level.mean()
	alike = np.fft.irfft(np.abs(np.fft.rfft(level, len(level) * 2)) ** 2)
	# (over sixteen steps, for a sixteenth of the error)
	near = int(low * 200) + int(np.argmax(alike[int(low * 200):int(high * 200)]))
	far = slice(near * 16 - 24, near * 16 + 25)
	return (far.start + int(np.argmax(alike[far]))) / 16 / 200


@ambience(loud=-22)
def duel_army_dead(dice):
	"""Nobody among them keeps step. Mud, bones, and air that goes through throats without being breath"""
	seconds = 34.0
	out = np.zeros((steps(seconds), 2))
	for side, first, pitch, loud in ((-0.8, 1.0, 0.7, -24), (0.8, 12.0, 0.62, -24), (-0.3, 26.0, 0.8, -26), (0.4, 32.0, 0.56, -25)):
		feet = bright(lasting(dice, THICK_MUD, first, first + 20.0, seconds, pitch), 120)
		out += panned(told(feet, loud), side)[:len(out)]
	for side, pitch, loud in ((-0.5, 0.62, -23), (0.6, 0.5, -24)):
		horde = lasting(dice, DEAD_HORDE, 0.8, 29.0, seconds, pitch)
		out += panned(told(dull(horde, 1500), loud) * wander(dice, seconds, 2.2, 0.35, 1.0), side)[:len(out)]
	bones = lasting(dice, BONES_CLATTER, 0.5, 26.0, seconds, 0.7)
	out += panned(told(bones, -31), -0.4)[:len(out)] + panned(told(np.roll(bones, steps(11)), -32), 0.7)[:len(out)]
	ground = lasting(dice, EARTH, 1.0, 16.0, seconds)
	out += panned(told(through(ground, lows(150, 2)), -23), 0)[:len(out)]
	scattered(dice, out, lambda: told(slowed(DEAD_FEW, *((0.3, 2.3), (2.5, 4.6), (4.8, 6.0), (6.2, 8.0))[dice.integers(4)], dice.uniform(0.5, 0.7), True), -20), 9, (0.35, 0.7), 'valley', 0.4)
	return looped(out, 4.0)


@ambience(loud=-22)
def duel_army_living(dice):
	"""And these do keep step"""
	one = period(stretch(MARCH, 1.0, 36.0))
	count = 40
	seam = one * 4
	seconds = one * count + seam
	out = np.zeros((steps(seconds), 2))
	for side, first, pitch, loud in ((-0.7, 0, 1.0, -21), (0.7, 7, 1.0, -21)):
		feet = stretch(MARCH, 0.62 + first * one, min(seconds, 39.0 - 0.62 - first * one))
		whole = np.concatenate([feet, feet[steps(one * 4):]])[:len(out)]
		lay(out, panned(told(dull(whole, 3800), loud), side), 0 if side < 0 else 0.035)
	gear = lasting(dice, GEAR, 0.4, 10.6, seconds, 0.85)
	out += panned(told(bright(gear, 400), -29), 0.3)[:len(out)] + panned(told(bright(np.roll(gear, steps(5)), 400), -30), -0.6)[:len(out)]
	ground = lasting(dice, EARTH, 1.0, 16.0, seconds)
	out += panned(told(through(ground, lows(140, 2)), -27), 0)[:len(out)]
	for beat in range(count + 4):
		if beat % 8 in (0, 4, 6, 7):
			hard = 1.0 if beat % 8 == 0 else 0.6
			skin = told(hit(TAIKO, (4.8, 13.46, 18.36)[beat % 3], 1.4, 0.7, 0.62), -17)
			lay(out, panned(in_room(through(skin, lows(500, 1.2)), 'valley', 0.7), 0.2), beat * one + 0.04, hard * 0.8)
	return looped(out[:steps(seconds)], seam)


@sound(loud=-15)
def duel_horns(dice):
	"""One calls, and three answer that have never answered each other before"""
	def blown(name, first, last, tone, asked, seconds, open_, dark):
		heard = lasting(dice, name, first, last, seconds, asked / tone)
		return told(dull(heard, dark), -15) * fitted(curve(seconds, ((0, 0), (open_, 0.9), (seconds * 0.5, 1), (seconds * 0.8, 0.8), (seconds, 0))), length(heard) + 1e-5)[:len(heard)]
	return in_room(mixed(
		# Windhollow, then Brinehold's shell, the pipes under the mountain, and the wood last, high
		(blown(BATTLE_HORN, 0.1, 3.9, 298, 293.7, 1.9, 0.05, 3400), 0, 1.5),
		(blown(CONCH, 0.9, 5.6, 292, 220, 2.6, 0.12, 2400), 1.5, 0.9),
		(blown(FOG_HORN, 1.4, 5.4, 139, 73.4, 4.6, 0.25, 1500), 2.7, 1.2),
		(blown(DISTANT_HORN, 3.0, 4.9, 220, 440, 2.6, 0.3, 3000), 3.7, 0.4),
		(blown(BATTLE_HORN, 0.1, 3.9, 298, 293.7, 2.8, 0.05, 3000), 4.2, 0.9),
		(blown(CONCH, 0.9, 5.6, 292, 220, 2.8, 0.12, 2400), 4.3, 0.8)
	), 'valley', 0.45, keep=8.0)


@sound(loud=-12.5)
def duel_charge(dice):
	"""Both of them at once, and there is nothing left between them"""
	seconds = 4.4
	rises = curve(seconds, ((0, 0.55), (0.5, 0.8), (3.2, 1), (seconds, 0)))
	crowd = fitted(stretch(CHARGE, 12.8, seconds), seconds)
	deep = fitted(pitched(stretch(CHARGE, 6.0, seconds * 0.7), 0.7), seconds)
	dead = fitted(slowed(DEAD_HORDE, 4.4, 7.6, 0.72, True), seconds)
	# (each of them by themselves: a crowd is people)
	mouths = [(told(slowed(name, start, end, dice.uniform(low, high)), -20), dice.uniform(0, 2.9) ** 0.9, dice.uniform(0.3, 1.0)) for name, start, end, low, high in (
		(WARRIOR, 19.75, 22.0, 0.75, 1.05), (WARRIOR, 54.33, 55.4, 0.8, 1.1), (WARRIOR, 72.5, 73.4, 0.8, 1.05), (ANGRY_SHOUTS, 0.45, 1.95, 0.75, 1.15),
		(ANGRY_SHOUTS, 3.2, 4.35, 0.75, 1.15), (ANGRY_SHOUTS, 5.2, 6.3, 0.75, 1.15), (ANGRY_SHOUTS, 14.95, 15.85, 0.6, 1.1)) for _ in range(6)]
	feet = lasting(dice, MARCH_OUTSIDE, 1.0, 32.0, seconds, 1.5) + np.roll(lasting(dice, MARCH_OUTSIDE, 1.0, 32.0, seconds, 1.25), steps(0.19))
	return in_room(eased(mixed(
		(told(mixed(*mouths), -14), 0, 1.0), (told(crowd, -19), 0, 1.0), (told(deep, -20), 0, 0.9), (told(dead, -18), 0, 0.8), (told(feet, -19), 0, 1.0),
		(told(lasting(dice, GEAR, 0.4, 10.6, seconds, 1.0), -24), 0, 1.0),
		(told(through(lasting(dice, EARTH, 1.0, 16.0, seconds), lows(160, 2)), -18), 0, 1.0)
	)[:steps(seconds)] * rises, 0.004, 0.5), 'valley', 0.18, keep=5.0)


# ---- the name

@sound(loud=-14)
def title_chains(dice):
	"""Thrown out of the dark, one after the other, and each of them holds"""
	out = []
	for i, (whip, snap, big) in enumerate(((2.28, 0.4, 24.63), (4.2, 0.5, 20.55), (14.2, 0.5, 32.14), (6.95, 0.42, 17.55), (16.8, 0.4, 24.63))):
		when = (0.0, 0.46, 0.82, 1.14, 1.56)[i]
		taut = mixed(
			(told(hit(CHAIN_WHIP, whip, snap, 0.7, 0.5), -17), 0, 0.9),
			(told(hit(SHIP_CHAIN, big, 0.6, 0.7, dice.uniform(0.75, 0.95)), -15), 0, 1.0),
			(iron(dice, 190 - 14 * i, 0.2, 0.7), 0, 0.6),
			(thump(dice, 150, 52, 0.22), 0, 0.6)
		)
		out.append((taut, when, 0.72 + 0.07 * i))
		run = told(swept(CHAIN_WHIP, 6.35, 0.6, 0.62, 0.08, 0.03), -21)
		if when > 0.3:
			out.append((run[-steps(0.3):], when - 0.3, 0.8))
	return in_room(mixed(*out), 'hall', 0.2, keep=2.8)


@sound(loud=-9.5)
def title_slam(dice):
	"""OATHBONE"""
	seconds = 3.6
	deep = sung(curve(seconds, ((0, 92), (0.12, 52), (0.7, 38), (seconds, 31)))) * curve(seconds, ((0, 1), (0.5, 0.85), (1.6, 0.4), (seconds, 0)))
	return in_room(mixed(
		(told(hit(BED_FRAME, 0.0, 1.3, 0.7, 0.5), -10), 0, 1.0),
		(iron(dice, 82, 1.6, 3.6), 0, 1.3),
		(iron(dice, 123, 1.2, 3.0), 0.004, 0.8),
		(told(hit(CLASH_AND_LOCK, 0.0, 4.0, 0.7, 0.38), -13), 0, 1.0),
		(boom(dice, 3.2, 28), 0, 0.8),
		(told(hit(BIG_BOOM, 0.0, 3.0, 0.7, 0.6), -11), 0, 0.8),
		(told(hit(SEISMIC, 0.0, 1.8, 0.6, 0.6), -13), 0, 0.8),
		(driven(deep, 1.6), 0, 0.7),
		(told(hit(SHIP_CHAIN, 20.55, 1.4, 0.7, 0.7), -18), 0.03, 0.9)
	), 'sky', 0.3, keep=5.6)


@sound(loud=-23)
def title_chain_swing(dice):
	"""What is left of the blow goes out of them, link by link"""
	creaks = [(told(dull(swept(DOOR_CREAK, at, long, 0.6, 0.12, 0.35), 3000), -22), when, loud) for at, long, when, loud in (
		(28.35, 0.95, 0.25, 1.0), (15.5, 0.8, 1.5, 0.75), (23.2, 0.8, 2.75, 0.45))]
	links = [(told(dull(swept(CHAIN_WHIP, at, 0.55, 0.5, 0.03, 0.3), 5200), -22), when, loud) for at, when, loud in (
		(0.72, 0.0, 1.0), (9.35, 0.95, 0.8), (13.15, 1.95, 0.55), (9.8, 2.9, 0.35))]
	return in_room(mixed(*creaks, *links, (chain(dice, 1.2), 0.0, 0.25), (told(hit(HEAVY_CHAINS, 11.0, 0.4, 0.7, 0.5), -28), 3.5, 0.8)), 'hall', 0.3, keep=4.6)


@sound(loud=-18)
def title_blood(dice):
	"""It hits the iron, runs, and drips"""
	drops = [(told(bright(hit(GORE_DRIPS, at, 0.2, 0.6, 0.8), 200), -25), when, loud) for at, when, loud in (
		(3.95, 0.75, 0.9), (5.4, 1.25, 0.7), (6.95, 1.85, 0.8), (7.7, 2.6, 0.55))]
	return in_room(mixed(
		(told(hit(WATERMELON, 9.66, 0.5, 0.6, 0.75), -15), 0, 0.8),
		(told(hit(SPLATS, 8.26, 0.5, 0.6, 0.85), -16), 0, 1.0),
		(told(quieted(bright(swept(TOMATO, 12.2, 1.0, 0.8, 0.02, 0.5), 250), -34), -23), 0.1, 1.0),
		(thump(dice, 170, 80, 0.12), 0, 0.3),
		*drops
	), 'hall', 0.16, keep=3.6)
