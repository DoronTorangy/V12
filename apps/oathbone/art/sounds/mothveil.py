"""
The Mothveil's magic: close, soft, and not kind. Silk, wings, a finger on the rim of a glass, breath, mouths that say nothing one could
write down. What each spell does is in `packages/folk/src/heroes.ts` and `races.ts`; `<id>-hit` is where what it sent arrives.
"""
from book import sound
from magic import backwards, fitted_to, gasp, moths, push, rims, rubbed, scraped, slowed, strain, ULTIMATE, UNIT, unsaid
from matter import drawn_in
from raw import hit, swept
from recorded import bright, dull, LONGBOW
from stuff import blade, boom, breath, bubble, drum, FIRE_LIT, flap, flesh, glass, ICE, one, rumble, silk, splash, told, voices, whispers, whoosh
from synth import curve, in_room, mixed, steps


@sound(loud=-19)
def gathers_mothveil(dice):
	"""Everything with wings goes up, and the glasses begin"""
	return mixed(
		(fitted_to(moths(dice, 1.1, 0.5), 1.1) * curve(1.1, ((0, 0.1), (1.1, 1))), 0, 1.0),
		(rims(dice, 1.1, 0.45) * curve(1.1, ((0, 0), (1.1, 1))), 0, 1.0),
		(backwards(breath(dice, 0.9, 'oo', 0.3)), 0.1, 0.8),
		(rumble(dice, 1.0, 70, 0.8), 0, 0.5)
	)[:steps(1.05)]


# ---- staffs

@sound(takes=4, loud=-21)
def moon_shot(dice):
	"""Dust off a wing, thrown"""
	return mixed(
		(flap(dice, 0.2, 700), 0, 0.8),
		(told(bright(breath(dice, 0.3, 'oo', 0.2), 500), -19), 0, 0.7),
		(rubbed(dice, dice.uniform(560, 720), 0.4, 0.4), 0, 0.5)
	)


@sound(takes=4, loud=-20)
def moon_hit(dice):
	dust = told(bright(swept(ICE, one(dice, (8.75, 36.5, 37.65, 69.05)), 0.4, 0.8, 0.002, 0.25), 900), -19)
	return mixed((silk(dice, 0.16, 4200), 0, 0.6), (dust, 0, 1.0), (push(dice, bottom=90), 0, 0.6), (told(backwards(breath(dice, 0.3)), -21), 0.03, 0.5))


# ---- the keeper's, the weaver's, the stag's

@sound(takes=3, loud=UNIT - 1)
def lamplight(dice):
	"""A wick takes, somebody is breathed on, and the glass round the flame hums"""
	return mixed(
		(told(hit(FIRE_LIT, 1.33, 0.5, 0.6, 1.3), -22), 0, 0.7),
		(breath(dice, 0.8, 'oo', 0.3), 0.05, 0.6),
		(rubbed(dice, 440, 1.3, 0.35), 0.05, 0.9),
		(moths(dice, 0.7), 0.3, 0.4)
	)


@sound(takes=2, loud=-18.5)
def lullaby(dice):
	"""Somebody hums it into one ear, and the breath in it slows down"""
	hums = [(voices(dice, (hz,), 0.75, 'oo', 0.4), at, 0.8) for hz, at in ((233, 0), (208, 0.45), (174, 0.95))]
	return in_room(mixed(
		*hums,
		(breath(dice, 1.0, 'oo', 0.3), 0.3, 0.6),
		(breath(dice, 1.4, 'oo', 0.3), 1.3, 0.6),
		(rubbed(dice, 349, 2.2, 0.5), 0.1, 0.6),
		(moths(dice, 1.6), 0.2, 0.3)
	), 'hall', 0.2, keep=2.8)


@sound(takes=2, loud=-17)
def nightfall(dice):
	"""A cloth thrown over the whole field, and nobody under it"""
	return in_room(mixed(
		(told(slowed(flap(dice, 0.7, 260), 0.6), -14), 0, 1.0),
		(moths(dice, 1.6, 0.4), 0.15, 1.0),
		(whispers(dice, 1.0, 10), 0.3, 0.5),
		(rims(dice, 2.0, 0.33), 0.1, 0.7),
		(push(dice, bottom=44), 0.02, 0.7),
		(backwards(breath(dice, 1.2, 'oh', 0.3)), 0.7, 0.7)
	), 'hall', 0.18, keep=2.8)


# ---- Palewing

@sound(takes=3, loud=-16.5)
def moonfall(dice):
	"""Light with a weight to it: for some a hand on the head, for the rest a slap"""
	return in_room(mixed(
		(told(slowed(flap(dice, 0.5, 300), 0.7), -13), 0, 1.0),
		(push(dice, bottom=50), 0.04, 1.0),
		(rims(dice, 1.8, 0.7), 0, 1.0),
		(told(dull(slowed(glass(dice, 0.4), 0.5), 2600), -18), 0.04, 0.6),
		(breath(dice, 1.1, 'oo', 0.25), 0.15, 0.8)
	), 'hall', 0.2, keep=2.4)


@sound(takes=2, loud=-20)
def moonwell(dice):
	"""A pool of light, eight seconds of it: the glasses stand round it and hum, and those in it breathe"""
	seconds = 8.0
	hum = rims(dice, seconds, 0.5) * curve(seconds, ((0, 0), (0.6, 1), (6.5, 0.8), (seconds, 0)))
	breaths = [(breath(dice, 1.4, 'oo', 0.35), 0.8 + 1.7 * i, 0.55) for i in range(4)]
	drops = [(told(bubble(dice, dice.uniform(300, 600)), -21), dice.uniform(0.3, 7), dice.uniform(0.4, 1)) for _ in range(9)]
	return in_room(mixed((hum, 0, 1.0), (told(backwards(splash(dice, 0.6, 0.5), 0.1, 0.02), -21), 0, 0.8), *breaths, *drops), 'hall', 0.15, keep=8.6)


@sound(takes=2, loud=ULTIMATE)
def moonrise(dice):
	"""Nobody dies for four seconds: one breath, held by all of them, and at the end let go"""
	return in_room(mixed(
		(drum(dice, 52, 1.6, 0.4, 0.1), 0, 1.0),
		(told(slowed(flap(dice, 0.8, 240), 0.45), -12), 0, 0.9),
		(told(backwards(breath(dice, 1.0, 'ah', 0.3)), -13), 0, 0.8),
		(told(rims(dice, 4.6, 0.5) * curve(4.6, ((0, 0), (0.4, 1), (3.6, 1), (4.6, 0))), -13), 0.05, 1.0),
		(voices(dice, (174, 220), 4.4, 'oo', 0.6), 0.1, 0.8),
		(moths(dice, 2.4, 0.4), 0.2, 0.7),
		(rumble(dice, 4.2, 60, 0.3), 0, 1.2),
		(told(breath(dice, 1.4, 'ah', 0.25), -13), 4.0, 1.0)
	), 'sky', 0.2, keep=6.2)


# ---- Silkreaver

@sound(takes=3, loud=-19)
def webline(dice):
	"""A thread that takes her weight, and she is off along it"""
	return mixed(
		(told(hit(LONGBOW, one(dice, (0.4, 11.0, 22.9)), 0.3, 0.6, 1.5), -18), 0, 0.8),
		(whoosh(dice, 0.3, 900, 3800), 0.01, 1.0),
		(silk(dice, 0.25, 5200), 0.02, 0.5),
		(strain(dice, 0.3, 160), 0, 0.5)
	)


@sound(takes=3, loud=-17)
def webline_hit(dice):
	return mixed((blade(dice, 2900, 0.05, 0.4), 0, 0.5), (flesh(dice, 0.8), 0.01, 1.0), (silk(dice, 0.2, 4600), 0.03, 0.6), (flap(dice, 0.25, 420), 0.03, 0.5))


@sound(takes=3, loud=-18)
def cocoon(dice):
	"""Round and round and round, and the last turn pulled tight; somebody breathes inside"""
	turns = [(mixed((silk(dice, 0.14, 4200 + 300 * i), 0, 0.6), (whoosh(dice, 0.2, 700, 1900), 0, 0.7)), 0.1 * i, 0.5 + 0.09 * i) for i in range(6)]
	return mixed(*turns, (strain(dice, 0.4, 130), 0.6, 1.0), (told(dull(breath(dice, 0.7), 900), -19), 0.75, 0.9))


@sound(takes=3, loud=-17)
def cocoon_tears(dice):
	return mixed(
		(silk(dice, 0.55, 4200), 0, 1.0),
		(told(gasp(dice, 0.5, 0.9), -17), 0.12, 0.8),
		(flap(dice, 0.35, 420), 0.15, 0.7),
		(flesh(dice, 0.6), 0.02, 0.6)
	)


@sound(takes=2, loud=-14)
def redthread(dice):
	"""She is not there any more. The thread is: it is drawn tight through all of them, for three seconds"""
	line = scraped(dice, 3.0, 165)
	return in_room(mixed(
		(told(backwards(silk(dice, 0.4, 4600)), -14), 0, 0.8),
		(drum(dice, 55, 1.2, 0.4, 0.2), 0.32, 1.0),
		(told(line, -14), 0.32, 0.8),
		(strain(dice, 1.6, 110), 0.3, 1.2),
		(whoosh(dice, 0.5, 500, 3600), 0.2, 0.9),
		(whispers(dice, 2.4, 8), 0.4, 0.7),
		(rubbed(dice, 466, 2.8, 0.7), 0.3, 0.6)
	), 'hall', 0.18, keep=3.8)


@sound(takes=5, loud=-17)
def redthread_cut(dice):
	return mixed(
		(whoosh(dice, 0.14, 1400, 4600), 0, 0.8),
		(blade(dice, dice.uniform(2600, 3600), 0.06, 0.4), 0.05, 0.4),
		(flesh(dice, 0.9), 0.055, 0.8),
		(silk(dice, 0.14, 5600), 0.05, 0.4)
	)


# ---- Duskregent

@sound(takes=3, loud=-17)
def mirrorcourt(dice):
	"""Two of him step out of the glass: it bends first, and does not quite break"""
	return in_room(mixed(
		(told(backwards(slowed(glass(dice, 0.6), 0.7)), -16), 0, 0.8),
		(rubbed(dice, 392, 1.6, 0.4, 0.03), 0.1, 1.0),
		(told(dull(slowed(glass(dice, 0.5), 0.55), 3500), -17), 0.62, 0.7),
		(flap(dice, 0.35, 380), 0.65, 0.9),
		(flap(dice, 0.35, 340), 0.85, 0.8),
		(whispers(dice, 0.7, 9), 0.6, 0.4)
	), 'hall', 0.18, keep=2.2)


@sound(takes=2, loud=-17)
def enthrall(dice):
	"""What they would rather be, said into their ear by a glass"""
	return in_room(mixed(
		(rubbed(dice, 330, 2.0, 0.5, 0.02), 0, 1.0),
		(rubbed(dice, 349, 1.8, 0.7, 0.02), 0.3, 0.7),
		(whispers(dice, 1.4, 13), 0.1, 1.0),
		(gasp(dice, 0.6, 0.8), 0.9, 0.8),
		(moths(dice, 1.0), 0.2, 0.4),
		(push(dice, bottom=48), 0.95, 0.6)
	), 'hall', 0.22, keep=2.8)


@sound(takes=2, loud=ULTIMATE)
def eclipse(dice):
	"""The light goes out: every sound is drawn into one place, there is nothing, and what comes back out has wings"""
	return in_room(mixed(
		(drawn_in(rims(dice, 0.55, 0.8)), 0, 1.0),
		(told(backwards(breath(dice, 0.6, 'ah', 0.3)), -14), 0, 0.8),
		(boom(dice, 2.0, 27, 0.5), 0.6, 0.9),
		(told(moths(dice, 3.2, 0.35), -12), 0.62, 1.0),
		(told(slowed(flap(dice, 0.9, 240), 0.4), -12), 0.6, 0.9),
		(told(rims(dice, 3.8, 0.25), -13), 0.65, 0.9),
		(unsaid(dice, 1.8, 0.6), 1.2, 0.7),
		(whispers(dice, 2.4, 9), 1.0, 0.6),
		(rumble(dice, 3.6, 55, 0.25), 0.6, 1.6)
	), 'sky', 0.2, keep=5.6)
