"""Coldforge: folk of fired clay who are cooling. Ember and slag, soot, and white where it is hottest"""
import numpy as np

from ideas import icon
from stage import file, gear, moved, shot, thing

DEEP, FAR, EMBER, HOT, SMOKE = '#0b0605', '#5c301e', '#ff7a24', '#ffd890', '#352a28'
RACE = 'coldforge'
FIRE = ('#5a1206', '#e0481a', '#ffb040', '#fff0b8')
# what a glaze is like: glass over clay, red where it is thin, nearly black in the hollows
GLAZE = dict(base='#7a2812', other='#4c1a10', dark='#1a0a06', edge='#ffd8a0', rough=.05, wet=1.0, dents=.3, cracks=0)
SEAMS = dict(cracks=1.7, glow='#ff8a28', heat=8.0, gap=.045)


def ours(name, clip='Idle_A', at=0.0, turn=0, **more): return file(name, clip, at, turn=(0, 0, turn), people=RACE, **more)


# ================================================================ what the soldiers do
@icon('abilities', 'rekiln', RACE)
def rekiln(c):
	"""A hand of clay, cracked through, and the fire that closes the cracks"""
	c.depth(DEEP, FAR, (.5, .6), .5)
	c.glow((.5, .62), .34, EMBER, .55)
	c.show(shot(thing('hand', turn=(-6, 0, 10), how='open', of='clay', cuff='hide', tone=SEAMS), 'palm', 1.40, (-10, 6), light=RACE, off=(0, .02)))
	c.lit_by(('palm', 0, 0), .16, '#ffb050', .7)
	c.sparks(('palm', 0, 0), HOT, 26, .4, .005, -90, 120)


@icon('abilities', 'scorch', RACE)
def scorch(c):
	"""A hand was laid on this wood, and it goes on burning where it lay"""
	c.depth(DEEP, FAR)
	c.show(shot(thing('planks', turn=(0, 8, 0), of='tarred'), 'middle', 1.42, (0, 0), light=RACE, lamps=dict(key_=60)), lift=.8)
	hand = shot(thing('hand', turn=(0, 12, 0), how='open', of='charred'), 'palm', 1.25, (0, 0), light=RACE, lamps=dict(key_=20, rim_=40, other_=30))
	there = hand['there']
	wide = sum(np.roll(np.roll(there, a, 0), b, 1) for a in (-12, 0, 12) for b in (-12, 0, 12)) / 9
	c.lay('#080201', wide)
	c.light(EMBER, np.clip(wide - there, 0, 1) * 1.5)
	c.show(hand, shadow=0, air=0, edge=0)
	c.glow((.5, .52), .42, EMBER, .45)
	for k, x in enumerate((.36, .52, .66)): c.smoke([(x, .34), (x + .06, .16), (x - .02, -.04)], (.03, .10), '#8a6a5c', .5, k)
	c.sparks((.5, .45), HOT, 46, .55, .006, -90, 120)


@icon('abilities', 'cinderlob', RACE)
def cinderlob(c):
	"""A ball of the kiln's fire in a gloved hand, about to be thrown"""
	c.depth(DEEP, FAR, (.5, .3), .5)
	c.flame((.52, .54), .52, .24, FIRE, 1.0, 5, .25, 5)
	c.show(shot([thing('hand', (0, 0, -.35), (-30, 0, 6), how='cup', of='leather', cuff='rust'), thing('sun_of_slag', (0, -.24, .40), (0, 0, 30), .30)], (0, -.1, .12), 1.45, (-6, 10), light=RACE, lamps=dict(key_=60, low_=0)), glow=EMBER)
	c.lit_by((.50, .40), .22, '#ffa040', .9)
	c.sparks((.50, .34), HOT, 40, .45, .006, -70, 130)


@icon('abilities', 'lastfire', RACE)
def lastfire(c):
	"""An ember in a cage of ribs, that will not go out quietly"""
	c.depth(DEEP, '#4a2a20', (.5, .5), .5)
	c.glow((.5, .46), .30, EMBER, .7)
	c.show(shot(thing('ribs', of='charred', heart='ember', heat=13), 'heart', 1.55, (-16, 4), light=RACE, lamps=dict(key_=80)))
	c.lit_by((.5, .48), .20, '#ff9a40', .8)
	c.motes('#ffa050', 18, .006, .8)


@icon('abilities', 'glazeguard', RACE)
def glazeguard(c):
	"""A breastplate with the glaze still running down it"""
	c.depth(DEEP, '#6a3c28', (.4, .35), .5)
	c.rays((.42, .36), HOT, 7, .6, .3, 3, hole=.2)
	c.show(shot(thing('plate_of', turn=(0, 0, 14), of='clay', tone=GLAZE), (0, -.2, .08), 1.62, (0, 6), light=RACE, lamps=dict(key_=150)))
	c.rim('#ffb468', .7)
	c.rays((.36, .32), '#ffffff', 4, .22, .8, 1, .5, .004, .5)
	c.drops((.5, .86), '#8a2e14', 9, .16, .022, 90, 40, 2, .4, '#ffe0b0')


@icon('abilities', 'kilnsong', RACE)
def kilnsong(c):
	"""The censer that keeps the time of the song: it swings, and it smokes"""
	c.depth(DEEP, FAR, (.5, .55), .5)
	c.glow((.52, .60), .30, EMBER, .5)
	c.show(shot([gear('fire_censer', (0, 0, 0), (0, 14, 0), people=RACE)], 'middle', .92, (10, 4), light=RACE, off=(-.24, -.10), lamps=dict(key_=130)), lift=1.2)
	c.smoke([(.60, .52), (.74, .30), (.60, .0)], (.05, .18), '#8a6a5a', .7, 3, lit='#ffb878')
	c.motes(HOT, 22, .006, .9, 2)


@icon('abilities', 'sunfall', RACE)
def sunfall(c):
	"""A sun of slag, coming down on whoever looks"""
	c.depth('#120806', '#6a2412', (.34, .62), .6)
	c.smoke([(.95, .02), (.70, .24), (.46, .52)], (.30, .16), '#3a2a28', .9, 1, lit='#ff8a3a')
	c.flame((.40, .74), .95, .30, seed=2, lean=.55, tongues=6)
	c.show(shot([thing('sun_of_slag')], (0, 0, 0), 3.0, (0, 0), light=RACE, off=(-.10, -.12)), glow='#ff7a20')
	c.lit_by((.34, .72), .22, '#ff8a30', .7)
	c.sparks((.42, .60), '#ffb050', 70, .6, .006, -52, 90, tail=8)
	c.glow((.36, .98), .5, '#ff5a18', .7, .16)


@icon('abilities', 'flueburn', RACE)
def flueburn(c):
	"""Slag poured from above"""
	c.depth(DEEP, FAR, (.5, .7), .5)
	c.show(shot(thing('crucible', turn=(0, -62, 0)), (0, 0, 0), 1.9, (0, 8), light=RACE, off=(.18, .20), lamps=dict(key_=80)))
	c.line([(.40, .38), (.31, .50), (.29, .98)], .060, '#ff6a1c', 1.0, 'light')
	c.line([(.40, .38), (.31, .50), (.29, .98)], .034, '#ffc060', 1.0, 'lay')
	c.line([(.40, .39), (.31, .51), (.29, .98)], .014, '#fff6d8', 1.0, 'lay')
	c.splash((.30, .95), .30, '#ffa040', 3, 13, 1.0, '#ffffff', .4)
	c.sparks((.30, .92), HOT, 50, .5, .006, -90, 120)


@icon('abilities', 'stoke', RACE)
def stoke(c):
	"""The bellows wide open over the coals"""
	c.depth(DEEP, FAR, (.35, .7), .5)
	c.flame((.26, .92), .66, .30, FIRE, .95, 2, -.12, 5)
	c.show(shot([thing('bellows', (.30, 0, .55), (0, 42, 0), .80), thing('coals', (-.72, 0, -.72), wide=1.2)], (-.12, 0, .12), 2.35, (0, 12), light=RACE, lamps=dict(key_=100)))
	c.sparks((.26, .80), HOT, 50, .6, .006, -100, 80)


# ================================================================ Cinderhart
@icon('abilities', 'heartfire', RACE)
def heartfire(c):
	"""She opens the ember at her heart"""
	c.depth(DEEP, '#6a2c14', (.5, .55), .5)
	c.rays((.5, .60), EMBER, 15, .9, .6, 2, hole=.08)
	c.show(shot(ours('cinderhart', 'Ultimate', .5), 'chest', 1.15, (-14, 4), light=RACE, off=(0, -.06), lamps=dict(key_=60)))
	c.lit_by((.5, .60), .24, '#ff9a40', 1.0)
	c.core((.5, .60), .085, '#ffb050', 1.0)
	c.sparks((.5, .60), HOT, 60, .6, .007)


@icon('abilities', 'cinderleap', RACE)
def cinderleap(c):
	"""Down out of the smoke with the brand over her head, and the ground already alight"""
	c.depth(DEEP, FAR, (.6, .3), .5)
	c.smoke([(1.0, .0), (.75, .22), (.5, .5)], (.26, .12), SMOKE, .9, 4, lit=EMBER)
	c.streaks((.6, .4), 118, HOT, 12, .5, .5, .6, 2)
	c.show(shot(ours('cinderhart', 'Melee_2H_Attack_Chop', .30, 24), 'middle', -1.0, (0, -8), 12, light=RACE, off=(.02, -.02), lamps=dict(key_=120)), lift=1.2)
	for x, tall, k in ((.24, .30, 1), (.46, .22, 2), (.70, .34, 3), (.90, .24, 4)): c.flame((x, 1.02), tall, .16, FIRE, 1.0, k, .1, 3)
	c.sparks((.46, .92), HOT, 50, .6, .007, -90, 140)


@icon('abilities', 'phoenixfire', RACE)
def phoenixfire(c):
	"""A bird of fire out of the ashes"""
	c.depth(DEEP, '#6a2a10', (.5, .5), .5)
	c.flame((.5, 1.0), .95, .50, FIRE, .9, 3, 0, 6)
	c.show(shot(file('stormroc', 'Ranged_Magic_Shoot', .4, turn=(0, 0, 0)), 'middle', -.72, (0, 0), light=RACE, off=(0, .06), lamps=dict(key='#ffd080', low_=160, low='#ff7a10')), haze=('#e8580c', .50), glow='#ff9a30', air=0)
	c.rim('#fff0b0', 1.0)
	c.sparks((.5, .7), HOT, 70, .7, .007, -90, 200)


# ================================================================ Glazemother
@icon('abilities', 'secondskin', RACE)
def secondskin(c):
	"""A second face, glazed white, its cracks filled with gold"""
	c.depth(DEEP, '#6a4430', (.5, .4), .5)
	c.glow((.5, .5), .34, '#ffc070', .55)
	c.show(shot(thing('mask', turn=(0, 0, -18), of='shell', seams=True, tone=dict(base='#e8e0d0', other='#c0b8a8', rough=.08, wet=1.0, stretch=(1, 1, 1))), (0, -.1, 0), 1.52, (6, 4), -8, light=RACE, lamps=dict(key_=95)))
	c.rays((.38, .28), '#ffffff', 4, .26, .8, 1, .5, .004, .5)
	c.motes(HOT, 14, .006, .8)


@icon('abilities', 'firewall', RACE)
def firewall(c):
	"""Hot brick out of the ground, right across the way"""
	c.depth(DEEP, FAR, (.5, .3), .5)
	c.glow((.5, .34), .5, EMBER, .6, .3)
	for x, tall, k in ((.16, .46, 1), (.38, .58, 2), (.62, .50, 3), (.84, .54, 4)): c.flame((x, .50), tall, .20, FIRE, 1.0, k, .1, 4)
	c.show(shot(thing('brickwall', turn=(0, 0, 16)), (0, 0, -.06), 2.05, (0, 6), light=RACE, off=(0, -.13), lamps=dict(key_=110)), lift=1.1)
	c.lit_by((.5, .46), .34, EMBER, .5)
	c.sparks((.5, .4), HOT, 40, .6, .006, -90, 120)


@icon('abilities', 'secondfiring', RACE)
def secondfiring(c):
	"""Back in the fire, to come out whole"""
	c.depth(DEEP, FAR, (.5, .5), .5)
	c.show(shot([thing('furnace', heat=11, door=False), thing('pot', (0, -.12, -.02), size=.52, tone=dict(SEAMS, heat=12.0))], (0, 0, .14), 1.95, (-8, 6), light=RACE, lamps=dict(key_=80)))
	c.lit_by((.5, .55), .30, '#ffa040', .7)
	c.glow((.5, .52), .34, '#ff8a28', .5)
	c.sparks((.5, .5), HOT, 40, .6, .006, -90, 140)


# ================================================================ Fusewick
@icon('abilities', 'kegtoss', RACE)
def kegtoss(c):
	"""Three kegs in the air, all three fuses lit"""
	c.depth(DEEP, FAR, (.4, .3), .5)
	c.streaks((.5, .5), -32, SMOKE, 9, .6, .6, .5, 3, .012)
	c.show(shot([file('powder_keg', place=(-.55, .3, .35), turn=(0, 38, 40), people=RACE)], 'middle', -2.9, (0, 4), light=RACE, off=(-.24, .16)), air=.3)
	c.show(shot([file('powder_keg', turn=(30, 10, 80), people=RACE)], 'middle', -2.8, (0, 4), light=RACE, off=(.28, .20)), air=.3)
	c.show(shot([file('powder_keg', turn=(24, -26, 10), people=RACE)], 'middle', -1.55, (0, 4), light=RACE, off=(.02, -.12), lamps=dict(key_=130)))
	for x, y in (('top', 0), (.27, .12), (.80, .10)): c.core(x if x == 'top' else (x, y), .026, '#ffc060', 1.0).sparks(x if x == 'top' else (x, y), HOT, 24, .18, .006, seed=len(str(x)))


@icon('abilities', 'rockethop', RACE)
def rockethop(c):
	"""Up and away on one of his own, before it is quite clear where"""
	c.depth(DEEP, FAR, (.4, .8), .5)
	c.smoke([(.44, .72), (.30, .86), (.10, 1.0)], (.10, .30), '#6a5a54', .95, 5, lit='#ffb070')
	c.show(shot(ours('fusewick', 'Cheer', .4, 20), 'middle', -1.12, (0, -8), -14, light=RACE, off=(.04, .10), lamps=dict(low_=120, low=EMBER)))
	c.beam((.44, .74), (.26, 1.05), (.05, .16), '#ff8a28', 1.0, .6)
	c.core((.44, .75), .05, '#ffc060', 1.0)
	c.sparks((.43, .78), HOT, 60, .5, .007, 110, 80)


@icon('abilities', 'grandfinale', RACE)
def grandfinale(c):
	"""The whole crate at once"""
	c.depth(DEEP, '#5a2a1c', (.5, .4), .55)
	for i, (x, y, colour, big) in enumerate(((.20, .22, '#ff6a3a', .30), (.82, .22, '#ffc860', .28))):
		c.rays((x, y), colour, 15, big, .9, i, hole=.02, thin=.6)
		c.sparks((x, y), colour, 40, big, .005, seed=i)
	for x, y, big, turn in ((.26, .66, 2.9, 24), (.78, .62, 2.9, -24), (.52, .56, 1.75, 4)):
		c.beam((x + turn * .006, y - .12), (x + turn * .022, -.1), (.04 * 2 / big, .015), '#ffb050', .9)
		c.show(moved(shot([file('rocket_shot', people=RACE)], 'middle', -big, (90, 0), 90 - turn, light=RACE, lamps=dict(key_=130)), x - .5, y - .5), air=.2)
	for x, tall, k in ((.15, .26, 1), (.4, .20, 2), (.66, .28, 3), (.9, .20, 4)): c.flame((x, 1.03), tall, .15, FIRE, 1.0, k, .1, 3)


@icon('abilities', 'kegburst', RACE)
def kegburst(c):
	"""A keg the moment after"""
	c.depth(DEEP, '#7a3414', (.5, .5), .5)
	c.rays((.5, .5), HOT, 19, .95, .9, 1, hole=.10)
	c.smoke([(.1, .2), (.5, .08), (.9, .24)], .18, SMOKE, .9, 2, lit=EMBER)
	c.show(shot([thing('planks', (x, y, z), (a, b, 30 * i), .26, many=1, broken=1.4, nails=False) for i, (x, y, z, a, b) in enumerate(((-.55, 0, .42, 20, 50), (.60, 0, .36, 50, -40), (.66, -.2, -.40, 10, 30), (-.60, -.2, -.36, 70, -30), (.05, -.4, .70, 30, 80)))] + [thing('shackles', (0, 0, -.62), (70, 0, 0), .5, broken=True)], (0, 0, 0), 2.0, (0, 0), light=RACE), air=0)
	c.core((.5, .5), .15, '#ffb850', 1.0)
	c.sparks((.5, .5), HOT, 90, .7, .008)


# ================================================================ what is on them
@icon('buffs', 'heated', RACE)
def heated(c):
	"""A blade that has struck so often it glows"""
	c.depth(DEEP, '#5a2a1a', (.5, .5), .5)
	c.show(shot(thing('sword', turn=(0, -40, 0), blade='slag', wide=.15, nicked=3, tone=dict(base='#c83a10', other='#ff8a28', dark='#5a1406', edge='#ffe0a0', cracks=2.4, heat=11.0, gap=.10)), (-.42, 0, .50), 1.22, (6, 4), light=RACE, lamps=dict(key_=80)), glow=EMBER)
	c.smoke([(.44, .44), (.40, .22), (.50, .0)], (.05, .14), '#7a6258', .5, 2)
	c.sparks((.42, .42), HOT, 20, .4, .005, -90, 70)


@icon('buffs', 'burning', RACE)
def burning(c):
	"""A hand on fire"""
	c.depth('#0c0403', '#4a1a0c', (.5, .7), .5)
	c.flame((.5, 1.05), 1.05, .50, FIRE, 1.0, 1, .06, 7)
	c.show(shot([thing('hand', turn=(0, -10, 0), how='claw', of='charred')], 'palm', 1.45, (0, 6), light=RACE, lamps=dict(key_=60, low_=140, low=EMBER)))
	c.flame((.5, 1.14), .62, .46, FIRE, .95, 9, -.1, 9)
	c.sparks((.45, .5), HOT, 40, .5, .006, -90, 100)


@icon('buffs', 'glazed', RACE)
def glazed(c):
	"""A helmet under glass: nothing sticks to it"""
	c.depth(DEEP, '#6a4430', (.4, .4), .5)
	c.glow((.5, .5), .30, '#ffc070', .5)
	c.show(shot(thing('helmet', turn=(0, 0, -26), of='clay', plume=False, tone=GLAZE), (0, 0, .06), 1.42, (0, 6), light=RACE, lamps=dict(key_=160)))
	c.rays((.36, .30), '#ffffff', 4, .24, .9, 1, .5, .004, .5)


@icon('buffs', 'sung', RACE)
def sung(c):
	"""The song, as it comes out of the mouth of one who sings it"""
	c.depth(DEEP, FAR, (.4, .5), .5)
	c.show(shot(ours('pyrecantor', turn=-30), 'look', ('looksize', 1.0), (0, 2), light=RACE, off=(.12, -.10), lamps=dict(key_=80)))
	for i, big in enumerate((.12, .22, .32)): c.ring(('look', -.16, .12), big, HOT, .7 - i * .15, big * 1.2, .014, 0, .6, i, .32, .36)
	c.core(('look', -.08, .14), .035, '#ffb050', .9)
	c.sparks(('look', -.10, .14), HOT, 30, .4, .006, 180, 70)


@icon('buffs', 'aflame', RACE)
def aflame(c):
	"""A burning feather"""
	c.depth(DEEP, '#5a2410', (.5, .5), .5)
	c.flame((.44, .92), .85, .24, FIRE, .9, 2, .18, 4)
	c.show(shot(thing('feather', turn=(0, 18, 0), colour='#ff9a30', other='#b82a0c', glow='#ffc040'), (0, 0, .02), 2.05, (0, 0), light=RACE), glow=EMBER)
	c.sparks((.56, .3), HOT, 40, .5, .006, -90, 160)


@icon('buffs', 'risen', RACE)
def risen(c):
	"""A hand out of the ash, and it is warm"""
	c.depth(DEEP, '#6a3c26', (.5, .4), .5)
	c.rays((.5, .74), '#ffb860', 11, .8, .5, 4, hole=.06)
	c.show(shot([thing('hand', (0, 0, .15), (0, 6, 0), 1.0, how='open', of='charred'), thing('coals', (0, -.1, -.72), wide=1.9, heat=8)], (0, 0, .02), 1.80, (0, 12), light=RACE))
	c.motes('#d8ccc4', 30, .007, .6)
	c.lit_by((.5, .85), .3, EMBER, .7)


@icon('buffs', 'reskinned', RACE)
def reskinned(c):
	"""A fist with a second skin on it, white and hard, gold where it met"""
	c.depth(DEEP, '#5a3a2c', (.5, .4), .5)
	c.glow((.5, .5), .3, '#ffc878', .5)
	c.show(shot(thing('hand', turn=(0, 16, 10), how='fist', of='shell', cuff='rust', tone=dict(base='#e0d8c8', other='#b8b0a0', rough=.08, wet=1.0, cracks=1.4, glow='#ffc050', heat=3.0, gap=.035)), 'palm', 1.15, (0, 4), light=RACE, lamps=dict(key_=95)))
	c.rim('#ffd8a0', .6)


@icon('buffs', 'refired', RACE)
def refired(c):
	"""A pot, whole again, still warm from the fire"""
	c.depth(DEEP, '#6a3c26', (.5, .5), .5)
	c.glow((.5, .5), .36, EMBER, .55)
	c.show(shot(thing('pot', tone=dict(cracks=1.3, glow='#ffb040', heat=4.0, gap=.03)), (0, 0, .02), 1.62, (-10, 10), light=RACE))
	c.smoke([(.5, .18), (.44, .08), (.52, -.05)], (.05, .10), '#c8a894', .5, 2)
	c.motes(HOT, 12, .006, .8)


@icon('buffs', 'stoked', RACE)
def stoked(c):
	"""The works run hot"""
	c.depth(DEEP, FAR, (.5, .6), .5)
	c.flame((.5, 1.05), .55, .7, FIRE, .9, 4, 0, 8)
	c.show(shot(thing('cog'), (.10, 0, .10), 2.0, (-10, 6), light=RACE, lamps=dict(low_=120, low=EMBER)))
	c.lit_by((.4, .95), .4, EMBER, .6)
	c.sparks((.62, .42), HOT, 40, .4, .006, -60, 120)


# ================================================================ what they find out
@icon('upgrades', 'whitefire', RACE)
def whitefire(c):
	"""The pot at its hottest: white"""
	c.depth(DEEP, '#6a3820', (.5, .3), .5)
	c.rays((.5, .30), '#fff4d8', 13, .6, .6, 2, first=.4, hole=.06)
	c.show(shot(thing('crucible', glow='#fff8ec', strength=22), (0, 0, .0), 1.55, (0, 20), light=RACE, off=(0, -.02)))
	c.core((.5, .30), .085, '#fff0d0', .8)
	c.sparks((.5, .30), '#ffffff', 34, .4, .005, -90, 110)


@icon('upgrades', 'hardglaze', RACE)
def hardglaze(c):
	"""A shield coming out of the glaze, dripping"""
	c.depth(DEEP, '#5a3828', (.4, .3), .5)
	c.show(shot([gear('kiln_tongs', (.62, -.30, .60), (0, 40, 0), 1.1, RACE), thing('shield', (0, 0, .12), (0, 0, -24), .84, of='clay', rim='rust', tone=GLAZE)], (0, 0, .08), 1.75, (0, 6), light=RACE, lamps=dict(key_=150)))
	for x, long in ((.34, .14), (.46, .22), (.57, .10), (.64, .17)): c.line([(x, .74), (x, .74 + long)], .018, '#9a3a1a', 1.0, 'lay', (0, -.5)).glow((x - .004, .74 + long), .006, '#ffffff', .9)


@icon('upgrades', 'longheat', RACE)
def longheat(c):
	"""Coals that glow on in the snow"""
	c.depth(DEEP, '#4c4244', (.5, .4), .5)
	c.glow((.5, .66), .36, EMBER, .7)
	c.show(shot([thing('coals', wide=1.7, heat=14), thing('ground', (0, 0, -.06), of='shell', base='#c8ccd4', other='#8c94a4', cracks=0, rough=.06)], (0, 0, .24), 1.62, (0, 24), light=RACE, lamps=dict(key='#c8d4e8', key_=60)))
	c.lit_by((.5, .62), .3, '#ff8a30', .6)
	c.motes('#ffffff', 60, .009, .9, 4)


@icon('upgrades', 'emberblood', RACE)
def emberblood(c):
	"""What runs in them now, in a flask"""
	c.depth(DEEP, '#5a2c1a', (.5, .6), .5)
	c.glow((.5, .62), .32, EMBER, .7)
	c.show(shot([thing('vial', turn=(0, 14, 0), liquid='#ff5a10', strength=9)], (0, 0, .06), 1.62, (0, 6), light=RACE, lamps=dict(key_=70)))
	c.motes(HOT, 18, .006, .8)
