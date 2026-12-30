"""
The Coldforge's magic: a kiln, and people made in one. Bellows, coals, glaze that cracks, clay, steam; a door of iron with a fire behind it.
What each spell does is in `packages/folk/src/heroes.ts` and `races.ts`; `<id>-hit` is where what it sent arrives.
"""
from book import sound
from magic import backwards, bellows, BIG, crazed, dragged, push, slowed, steam, ULTIMATE, UNIT
from matter import drawn_in
from raw import hit, swept
from recorded import BOTTLE_ROCKET, of, STREET_ROCKET
from story import MEDIEVAL_DOOR
from stuff import boom, clay, crackle, flames, flap, flesh, glass, ignite, iron, rubble, rumble, scream, splash, stone, told, whoosh, wood
from synth import curve, eased, in_room, mixed, steps, swell


@sound(loud=-18)
def gathers_coldforge(dice):
	"""Two breaths of the bellows, the second one deeper; the coals go white"""
	return mixed(
		(bellows(dice, 0.45, 1.1), 0, 0.8),
		(bellows(dice, 0.6, 0.8), 0.4, 1.1),
		(drawn_in(ignite(dice, 0.9, 220)), 0.05, 0.7),
		(crackle(dice, 0.95) * curve(0.95, ((0, 0.2), (0.95, 1))), 0, 1.2),
		(rumble(dice, 1.0, 100, 0.85), 0, 0.9)
	)[:steps(1.0)]


# ---- the hands', the priest's, the warden's, the singer's

@sound(takes=3, loud=-21)
def rekiln(dice):
	"""A pat of wet slip on a crack, and the heat that closes it"""
	return mixed((told(flesh(dice, 1.0), -20), 0, 0.8), (steam(dice, 0.6), 0.08, 0.8), (crazed(dice, 0.3, 1.1), 0.25, 0.35), (clay(dice, 0.8, 0.1), 0.42, 0.6))


@sound(takes=3, loud=UNIT)
def cinderlob(dice):
	"""A shovel of the kiln's own fire, thrown"""
	return mixed(
		(bellows(dice, 0.3, 1.3), 0, 0.5),
		(ignite(dice, 0.5, 320), 0.02, 0.9),
		(whoosh(dice, 0.5, 260, 1100, 0.35, 1.3), 0.03, 0.8),
		(crackle(dice, 0.5, 40), 0.05, 1.0)
	)


@sound(takes=3, loud=-17)
def cinderlob_hit(dice):
	return mixed((boom(dice, 0.5, 48, 0.8), 0, 0.5), (ignite(dice, 0.6, 300), 0, 0.8), (clay(dice, 1.2, 0.5), 0.01, 0.9), (crackle(dice, 0.7, 40), 0.05, 1.4))


@sound(takes=3, loud=-18.5)
def glazeguard(dice):
	"""Glaze poured over clay that is too hot for it: it hisses, sets, and takes its cracks"""
	return mixed((steam(dice, 0.5), 0, 0.9), (clay(dice, 1.6, 0.1), 0.14, 0.9), (crazed(dice, 0.5, 0.8), 0.2, 0.9), (push(dice, bottom=60), 0.14, 0.4))


@sound(takes=2, loud=-18)
def sunfall(dice):
	"""Something very hot, on its way down for most of a second"""
	falls = told(slowed(whoosh(dice, 0.7, 200, 900), 0.6), -14) * 1.0
	return in_room(mixed(
		(bellows(dice, 0.5, 0.9), 0, 0.6),
		(backwards(flames(dice, 0.8, 240), 0.1, 0.02), 0, 1.4),
		(falls, 0.05, 1.0),
		(backwards(told(slowed(clay(dice, 2.0, 0.8), 0.6), -16), 0.1, 0.02), 0, 0.4)
	), 'valley', 0.12, keep=1.3)


@sound(takes=3, loud=-15.5)
def sunfall_hit(dice):
	burning = eased(flames(dice, 2.6, 260), 0.05, 1.4)
	return in_room(mixed(
		(boom(dice, 1.3, 34), 0, 0.9),
		(rubble(dice, 0.8, 1.3, 20), 0.03, 0.8),
		(clay(dice, 2.0, 1.0), 0.01, 0.7),
		(ignite(dice, 0.9, 340), 0.02, 0.6),
		(steam(dice, 1.0), 0.25, 0.4),
		(burning, 0.2, 0.9)
	), 'yard', 0.1, keep=3.0)


# ---- Cinderhart

@sound(takes=3, loud=BIG)
def heartfire(dice):
	"""She opens the door in her chest"""
	return in_room(mixed(
		(iron(dice, 210, 0.08, 0.4), 0, 0.4),
		(ignite(dice, 1.0, 240), 0.01, 1.0),
		(push(dice, bottom=40), 0.02, 0.9),
		(bellows(dice, 0.7, 0.7), 0.02, 0.8),
		(crackle(dice, 1.3, 45), 0.1, 1.6)
	), 'yard', 0.12)


@sound(takes=3)
def cinderleap(dice):
	return mixed(
		(flap(dice, 0.2, 420), 0, 0.7),
		(bellows(dice, 0.4, 1.1), 0, 0.7),
		(told(flames(dice, 0.6) * swell(0.6, 0.6), -15), 0, 0.9),
		(whoosh(dice, 0.5, 240, 1500), 0, 0.6)
	)


@sound(takes=3, loud=BIG)
def cinderleap_hit(dice):
	"""She lands, and the ground goes on burning for four seconds"""
	burning = mixed((eased(flames(dice, 4.0, 260), 0.05, 1.2), 0, 1.0), (crackle(dice, 3.8, 22), 0, 0.6))
	return mixed(
		(boom(dice, 0.6, 42, 0.6), 0, 0.6),
		(clay(dice, 1.8, 0.8), 0, 0.9),
		(rubble(dice, 0.5, 1.3, 20), 0.02, 0.8),
		(ignite(dice, 0.7), 0.02, 0.6),
		(burning, 0.1, 0.7)
	)


@sound(takes=2, loud=ULTIMATE)
def phoenixfire(dice):
	"""She stops being somebody who carries a fire. It goes on for as long as she burns, ten seconds, under everything"""
	roar = flames(dice, 9.6, 420) * curve(9.6, ((0, 0), (0.1, 1.6), (1.6, 0.7), (8.4, 0.35), (9.6, 0)))
	pumped = [(bellows(dice, 0.7, 0.75), at, 0.7 - 0.05 * i) for i, at in enumerate((0.9, 1.8, 2.8, 3.9, 5.1, 6.4))]
	cry = told(slowed(scream(dice, 0.9, 1.0), 0.6), -14)
	return in_room(mixed(
		(boom(dice, 1.6, 32), 0, 0.9),
		(ignite(dice, 1.2, 320), 0, 1.1),
		(clay(dice, 2.4, 1.0), 0.01, 0.9),
		(crazed(dice, 1.4, 0.55), 0.1, 0.9),
		(told(roar, -12), 0, 1.0),
		(cry, 0.12, 0.7),
		(backwards(cry), 0.9, 0.35),
		*pumped
	), 'valley', 0.12, keep=10.0)


@sound(takes=2, loud=ULTIMATE)
def phoenix_rises(dice):
	"""Out of the ashes: everything drawn in, one beat of nothing, then up"""
	return in_room(mixed(
		(drawn_in(ignite(dice, 0.7)), 0, 0.8),
		(backwards(clay(dice, 2.0, 1.0)), 0.1, 0.7),
		(boom(dice, 1.6, 32), 0.74, 0.9),
		(ignite(dice, 1.3, 340), 0.74, 1.1),
		(told(slowed(scream(dice, 1.0, 1.0), 0.7), -13), 0.8, 0.8),
		(crazed(dice, 1.0, 0.6), 0.8, 0.7),
		(flames(dice, 2.4, 380) * curve(2.4, ((0, 1), (2.4, 0))), 0.8, 1.5)
	), 'valley', 0.2, keep=4.6)


# ---- Glazemother

@sound(takes=3, loud=-19)
def secondskin(dice):
	"""Glaze run over somebody, and set: heat first, then a skin that creaks"""
	return mixed(
		(steam(dice, 0.5), 0, 0.8),
		(told(slowed(splash(dice, 0.4, 0.6), 0.6), -20), 0, 0.8),
		(crazed(dice, 0.7, 1.0), 0.28, 1.0),
		(clay(dice, 0.7, 0.1), 0.4, 0.5)
	)


@sound(takes=3, loud=-17)
def glass_breaks(dice):
	"""The skin gives, and goes everywhere"""
	return mixed((told(glass(dice, 0.9, 34, 1900), -14), 0, 1.0), (clay(dice, 1.1, 1.0), 0, 0.9), (push(dice, bottom=60), 0, 0.5))


@sound(takes=2, loud=BIG)
def firewall(dice):
	"""Bricks coming up out of the ground in a row, five of them, then the heat, for the seven seconds they stand"""
	bricks = [(mixed(
		(stone(dice, 3.2), 0, 1.0),
		(dragged(dice, 0.2, 0.9), 0, 0.5),
		(push(dice, bottom=48), 0, 0.7),
		(rubble(dice, 0.25, 1.3, 24), 0, 0.6)
	), 0.075 * i, 0.9) for i in range(5)]
	burning = flames(dice, 6.6, 300) * curve(6.6, ((0, 0), (0.4, 1), (5.0, 0.6), (6.6, 0)))
	return in_room(mixed(*bricks, (ignite(dice, 1.0), 0.32, 0.7), (steam(dice, 1.0), 0.4, 0.4), (burning, 0.4, 0.8)), 'yard', 0.12, keep=7.2)


@sound(takes=2, loud=ULTIMATE)
def secondfiring(dice):
	"""The kiln's door, the roar behind it, everybody's cracks closing at once, and the door again"""
	roar = flames(dice, 3.0, 360) * curve(3.0, ((0, 0), (0.25, 1), (2.6, 0.5), (3.0, 0)))
	closing = [(backwards(crazed(dice, 0.7, 0.9)), 0.5 + 0.33 * i, 0.7) for i in range(5)]
	return in_room(mixed(
		(told(hit(MEDIEVAL_DOOR, 11.25, 0.9, 0.6, 0.6), -13), 0, 1.0),
		(iron(dice, 98, 0.8, 1.8), 0, 0.9),
		(ignite(dice, 1.4, 260), 0.08, 1.0),
		(told(roar, -12), 0.05, 1.0),
		(bellows(dice, 0.9, 0.6), 0.2, 0.9),
		(bellows(dice, 0.9, 0.55), 1.2, 0.8),
		*closing,
		(rumble(dice, 3.0, 80, 0.3), 0, 1.4),
		(told(hit(MEDIEVAL_DOOR, 6.36, 0.9, 0.6, 0.55), -13), 2.9, 0.9),
		(iron(dice, 90, 0.8, 1.8), 2.9, 0.7)
	), 'hall', 0.18, keep=4.8)


# ---- Fusewick

@sound(takes=3, loud=BIG)
def rockethop(dice, take):
	return in_room(mixed(
		(boom(dice, 0.8, 42), 0, 0.8),
		(told(swept(STREET_ROCKET, 0.05, 0.9, of(take, 0.8, 0.7, 0.62), 0.01, 0.3), -14), 0, 1.0),
		(rubble(dice, 0.5, 1.1, 20), 0.03, 0.6),
		(crackle(dice, 0.7, 40, 4000), 0.05, 1.0)
	), 'yard', 0.12)


@sound(takes=2, loud=ULTIMATE)
def grandfinale(dice):
	"""The whole crate: fourteen away, one on another's tail (each comes down with `rocket-hit`)"""
	layers = [(ignite(dice, 0.6, 300), 0, 1.0), (boom(dice, 0.8, 42, 0.6), 0, 0.6), (wood(dice, 160, 0.06), 0, 0.8)]
	for i in range(14):
		name = STREET_ROCKET if i % 2 else BOTTLE_ROCKET
		away = told(swept(name, 0.0, 0.7, dice.uniform(0.65, 1.0), 0.004, 0.3), -14)
		layers.append((mixed((away, 0, 1.0), (push(dice, bottom=80), 0, 0.4)), 0.12 * i, dice.uniform(0.6, 0.9)))
	return in_room(mixed(*layers, (crackle(dice, 2.4, 40, 3600), 0.1, 1.2)), 'valley', 0.15, keep=3.6)
