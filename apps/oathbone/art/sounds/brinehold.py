"""
The Brinehold's magic: the sea, and what it does to a ship. Water, hulls that groan, chains, shells, and now and then something below that
answers. What each spell does is in `packages/folk/src/heroes.ts` and `races.ts`; `<id>-hit` is where what it sent arrives.
"""
from book import sound
from magic import backwards, BIG, gurgle, hull, push, slowed, thrown, ULTIMATE, UNIT, whale
from matter import drawn_in
from raw import swept
from recorded import dull, TUBE
from stuff import (
	beast, boom, bubbles, chain, flesh, gristle, horn, iron, lasting, PORT_WAVES, rope, rubble, rumble, shell, splash, stone, told, wave, whoosh
)
from synth import curve, in_room, mixed, steps


@sound(loud=-18)
def gathers_brinehold(dice):
	"""The sea goes out, the wrong way round, and the hull feels it"""
	return mixed(
		(drawn_in(wave(dice, 1.0, 0.25)), 0, 1.0),
		(hull(dice, 1.0, 0.9), 0, 0.8),
		(backwards(chain(dice, 0.8)), 0.1, 0.3),
		(rumble(dice, 1.0, 90, 0.85), 0, 0.9)
	)[:steps(1.0)]


# ---- the seer's and the caller's

@sound(takes=3, loud=UNIT - 1)
def pearlmend(dice):
	"""Water taken up in two hands, and a shell closed over it"""
	up = backwards(splash(dice, 0.5, 0.6), 0.05, 0.02)
	return mixed((told(up, -19), 0, 1.0), (told(bubbles(dice, 0.5, 26, 500, 1500), -22), 0.1, 0.8), (shell(dice, 0.7), 0.52, 0.5))


@sound(takes=3, loud=-17.5)
def undertow(dice):
	"""The deep opens under them: everything goes down at once, and shuts"""
	return in_room(mixed(
		(drawn_in(wave(dice, 0.5, 0.3)), 0, 0.7),
		(push(dice), 0.42, 0.9),
		(splash(dice, 0.7, 1.7), 0.45, 0.9),
		(told(slowed(splash(dice, 0.7, 1.0), 0.45), -16), 0.5, 0.8),
		(bubbles(dice, 1.0, 36, 110, 500), 0.5, 1.0),
		(hull(dice, 1.1, 0.8), 0.35, 0.6)
	), 'cave', 0.12, keep=1.9)


# ---- Tidesworn

@sound(takes=3, loud=BIG)
def breaker(dice):
	"""The anchor comes down: iron, the street, a sea's worth of water"""
	return in_room(mixed(
		(boom(dice, 0.8, 38, 0.6), 0, 0.6),
		(iron(dice, 131, 0.5, 2.0), 0, 0.8),
		(rubble(dice, 0.7, 1.4, 26), 0.03, 0.7),
		(splash(dice, 1.0, 1.5), 0.05, 0.6),
		(chain(dice, 0.5, 14), 0.06, 0.5)
	), 'yard', 0.15)


@sound(takes=2, loud=BIG)
def standfast(dice):
	"""A shield struck twice, a hull that will not give, and a horn that means it"""
	return in_room(mixed(
		(iron(dice, 196, 0.3, 1.2), 0, 0.8),
		(push(dice, bottom=50), 0, 0.8),
		(iron(dice, 170, 0.4, 1.4), 0.26, 1.0),
		(push(dice, bottom=46), 0.26, 1.0),
		(hull(dice, 1.4, 0.8), 0.2, 0.7),
		(horn(dice, 146.8, 1.4), 0.3, 0.6)
	), 'yard', 0.2)


@sound(takes=2, loud=ULTIMATE)
def highwater(dice):
	"""The sea comes through: it stands up, falls over, and takes the street back with it"""
	return in_room(mixed(
		(boom(dice, 1.8, 28, 0.4), 0, 0.7),
		(wave(dice, 3.4, 0.16), 0, 1.4),
		(wave(dice, 3.0, 0.4), 0.5, 0.9),
		(splash(dice, 1.4, 2.2), 0.02, 0.9),
		(hull(dice, 3.0, 0.7), 0.3, 0.9),
		(whale(dice, 2.6, 0.6), 0.5, 0.7),
		(rubble(dice, 1.6, 1.4), 0.5, 0.5),
		(rumble(dice, 3.4, 70, 0.25), 0, 1.6),
		(drawn_in(wave(dice, 1.8, 0.3)), 3.0, 0.5)
	), 'valley', 0.2, keep=5.6)


@sound(takes=3, loud=-17)
def highwater_hit(dice):
	return mixed((splash(dice, 0.8, 1.6), 0, 1.0), (flesh(dice, 0.6), 0, 0.6), (push(dice, bottom=46), 0, 0.6))


# ---- Krakenbride

@sound(takes=3, loud=BIG)
def grasp(dice):
	"""The street opened from below, twice, by what she is wed to"""
	def arm():
		return mixed((rubble(dice, 0.5, 1.2, 20), 0, 0.8), (splash(dice, 0.6, 1.4), 0.05, 0.5), (gurgle(dice, 0.6, 0.55), 0.02, 0.8), (flesh(dice, 1.0), 0.04, 0.5))
	return in_room(mixed(
		(arm(), 0, 1.0),
		(arm(), 0.19, 0.9),
		(whale(dice, 1.2, 0.55), 0.1, 0.9),
		(push(dice), 0, 1.0)
	), 'cave', 0.12, keep=2.2)


@sound(takes=2, loud=-18)
def inkcloud(dice):
	"""Thick, slow, close to the ear, for as long as the cloud stands: six seconds"""
	thick = dull(lasting(dice, PORT_WAVES, 5.0, 20.0, 6.0, 0.5), 420) * curve(6.0, ((0, 0), (0.25, 1), (4.6, 0.6), (6, 0)))
	sinks = [(gurgle(dice, 0.8, 0.45), at, 0.5) for at in (0.9, 2.3, 3.8)]
	return mixed(
		(splash(dice, 0.7, 1.9), 0, 0.6),
		(gurgle(dice, 0.7, 0.5), 0, 0.9),
		(told(thick, -15), 0, 1.0),
		(bubbles(dice, 5.4, 14, 90, 420), 0.1, 0.9),
		(told(slowed(whale(dice, 1.5, 0.6), 0.7), -20), 1.2, 0.7),
		*sinks
	)


@sound(takes=2, loud=ULTIMATE)
def krakenrise(dice):
	"""It comes up itself: the floor bursts, and then one hears how large it is"""
	arms = [(mixed((splash(dice, 0.7, 1.6), 0, 0.6), (stone(dice, 2.4), 0, 0.9), (gurgle(dice, 0.5, 0.5), 0, 0.8)), 0.7 + 0.21 * i, 0.6) for i in range(6)]
	return in_room(mixed(
		(boom(dice, 1.8, 28), 0, 0.9),
		(rubble(dice, 1.8, 1.9, 30), 0.02, 1.0),
		(splash(dice, 1.5, 2.4), 0.05, 1.0),
		(told(whale(dice, 3.0, 0.42), -10), 0.35, 1.0),
		(told(beast(dice, 40, 2.4), -12), 0.45, 0.8),
		(hull(dice, 2.6, 0.6), 0.5, 0.7),
		*arms,
		(rumble(dice, 3.4, 55, 0.3), 0, 1.6)
	), 'cave', 0.2, keep=5.6)


# ---- Whalebane

@sound(takes=3)
def reelin(dice):
	"""An iron away, and the chain running out after it"""
	return mixed((thrown(dice), 0, 1.0), (chain(dice, 0.7, 30), 0.05, 0.7), (iron(dice, 660, 0.05, 0.3), 0, 0.2))


@sound(takes=3)
def reelin_hit(dice):
	"""It takes, and the line comes back hand over hand"""
	hauls = [(mixed((chain(dice, 0.13, 7), 0, 0.5), (rope(dice, 0.14, 120), 0, 0.9)), 0.1 + 0.14 * i, 0.8) for i in range(4)]
	return mixed((flesh(dice, 0.8), 0, 0.9), (iron(dice, 540, 0.05, 0.3), 0, 0.4), (push(dice, bottom=60), 0, 0.6), *hauls)


@sound(takes=3, loud=-17)
def runthrough(dice):
	"""A lance thrown flat, with a whole back behind it"""
	return in_room(mixed((thrown(dice), 0, 1.0), (whoosh(dice, 0.6, 240, 1200, 0.25, 1.4), 0.04, 1.0), (iron(dice, 740, 0.1, 0.5), 0.02, 0.2)), 'yard', 0.1)


@sound(takes=2, loud=ULTIMATE)
def lastiron(dice):
	"""The one he has kept. The line has waited for it as long as he has"""
	away = told(swept(TUBE, 0.5, 0.36, 0.42, 0.02, 0.3), -12)
	return in_room(mixed(
		(thrown(dice), 0, 1.0),
		(boom(dice, 0.7, 40, 0.3), 0, 0.5),
		(away, 0.02, 1.2),
		(chain(dice, 1.6, 40), 0.06, 0.8),
		(hull(dice, 1.5, 0.8), 0.05, 0.8),
		(backwards(told(slowed(iron(dice, 147, 0.6, 1.2), 0.8), -14), 0.3, 0.02), 0.1, 0.4)
	), 'valley', 0.25, keep=3.0)


@sound(takes=2, loud=ULTIMATE)
def lastiron_hit(dice):
	"""It goes in, and through, and whatever it was comes down"""
	return in_room(mixed(
		(boom(dice, 1.2, 32), 0, 0.8),
		(iron(dice, 110, 0.9, 1.8), 0, 0.9),
		(flesh(dice, 1.0), 0, 1.0),
		(gristle(dice, 0.5, 50), 0.03, 0.8),
		(rubble(dice, 0.9, 1.4, 20), 0.15, 0.6),
		(chain(dice, 0.9, 18), 0.1, 0.5),
		(told(whale(dice, 2.0, 0.5), -15), 0.25, 0.8)
	), 'valley', 0.25, keep=4.0)
