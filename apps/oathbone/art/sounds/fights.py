"""
Staffs: each race's element leaving the hand, and arriving. (Blades, bows and guns, and who they land on, are in `recorded.py`.)
"""
from book import sound
from matter import thump
from stuff import bolt, bubble, bubbles, buzz, crack, crackle, ignite, splash, whoosh
from synth import mixed

@sound(takes=4, loud=-20)
def water_shot(dice):
	return mixed(
		(whoosh(dice, 0.3, 380, 1300, 0.3, 1.0), 0, 0.6),
		(bubbles(dice, 0.25, 55, 420, 1700), 0, 0.7),
		(bubble(dice, dice.uniform(330, 430), 0.035), 0, 0.5)
	)


@sound(takes=4, loud=-19)
def water_hit(dice):
	return splash(dice, 0.42, dice.uniform(0.7, 1.0))


@sound(takes=4, loud=-20)
def fire_shot(dice):
	return mixed((ignite(dice, 0.38, 340), 0, 0.8), (whoosh(dice, 0.3, 320, 1200, 0.3), 0, 0.5))


@sound(takes=4, loud=-19)
def fire_hit(dice):
	return mixed((ignite(dice, 0.4, 300), 0, 0.9), (thump(dice, 180, 70, 0.18), 0, 0.7), (crackle(dice, 0.4, 45, 3200), 0.02, 0.5))


@sound(takes=4, loud=-20)
def storm_shot(dice):
	return mixed((buzz(dice, 0.26, 140), 0, 1.4), (crack(dice, 3600, 0.02), 0, 0.5), (whoosh(dice, 0.3, 700, 2400, 0.3, 0.9), 0, 0.5))


@sound(takes=4, loud=-19)
def storm_hit(dice):
	return mixed((bolt(dice, 0.32, 0.8), 0, 0.7), (buzz(dice, 0.25, 125), 0.02, 0.8))
