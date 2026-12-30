"""Windhollow: herders under a big sky. Storm grey, ochre, felt and horn; dust, wind and lightning"""
import math

import numpy as np

from ideas import icon
from stage import file, gear, moved, shot, thing

DEEP, FAR, OCHRE, DUST, SPARK, BONE = '#0c0d0f', '#66645e', '#d89a48', '#a08c68', '#cfe4ff', '#d8c8a4'
RACE = 'windhollow'


def ours(name, clip='Idle_A', at=0.0, turn=0, **more): return file(name, clip, at, turn=(0, 0, turn), people=RACE, **more)


def plain(c, y=.74, dust=True):
	"""The steppe: a strip of light under the cloud, dark grass before it"""
	c.glow((.6, y), .6, '#d89a4a', .5, .07)
	c.dark(np.clip((c.y - y - .03) * 9, 0, 1) * .75)
	if dust: c.smoke([(-.1, y + .08), (.5, y + .03), (1.1, y + .09)], .08, DUST, .5, 4)


# ================================================================ what the soldiers do
@icon('abilities', 'quickbeat', RACE)
def quickbeat(c):
	"""The stick on the skin, and the dust that jumps"""
	c.depth(DEEP, FAR, (.5, .35), .5)
	c.show(shot([thing('drum'), thing('drumstick', (.70, -.30, 1.42), (0, 212, 0), .95)], (0, 0, .28), 2.05, (-6, 24), light=RACE, lamps=dict(key_=120)))
	for wide in (.30, .52, .76): c.ring((.46, .36), wide, '#ffe4b0', .75 - wide * .6, wide * .38, .012, 0, .6, 3)
	c.sparks((.46, .36), '#ffe0a8', 50, .4, .006, -90, 130)
	c.smoke([(.1, .30), (.46, .22), (.8, .30)], .08, DUST, .45, 5)


@icon('abilities', 'ringback', RACE)
def ringback(c):
	"""The bronze ring, that comes back the way it went"""
	c.depth(DEEP, '#74726a', (.4, .4), .55)
	c.swing([(1.02, .10), (.62, .04), (.16, .18), (.06, .52), (.24, .80)], .17, '#ecdcb0', .85, .6, 2)
	c.show(shot(gear('gale_ring', turn=(0, 20, 34), people=RACE), 'middle', .82, (0, 10), light=RACE, off=(.03, -.04), lamps=dict(key_=190)), lift=1.7)
	c.rim('#ffe6b0', .9)
	c.rays((.40, .32), '#ffffff', 4, .2, .8, 1, .5, .004, .5)


@icon('abilities', 'trample', RACE)
def trample(c):
	"""A foot the size of a barrel, coming down"""
	c.depth(DEEP, FAR, (.4, .3), .55)
	c.show(shot([thing('hoof', (0, 0, .28), (14, -8, 14)), thing('ground', (0, 0, -.12), of='mud', base='#6a5434', other='#4a3a22', wet=.1, rough=.16)], (0, 0, .42), 1.55, (0, 4), light=RACE, lamps=dict(key_=120)))
	c.smoke([(-.05, .90), (.25, .80), (.02, .62)], (.14, .08), DUST, .85, 3)
	c.smoke([(1.05, .90), (.75, .80), (.98, .60)], (.14, .08), DUST, .85, 6)
	c.drops((.5, .78), '#5a4428', 60, .55, .024, -90, 170, 1, .2, '#d8c090')


@icon('abilities', 'forkbolt', RACE)
def forkbolt(c):
	"""A feather off the storm's own bird, and it still bites"""
	c.depth(DEEP, '#4c5460', (.5, .4), .5)
	c.show(shot(thing('feather', turn=(0, 28, 0), colour='#8a8c94', other='#3c4048'), (0, 0, .02), 2.1, (0, 0), light=RACE))
	for i, line in enumerate((((.36, .80), (.10, .60), (.06, .24)), ((.46, .56), (.70, .74), (.94, .66)), ((.56, .34), (.34, .22), (.30, .02)))): c.bolt(line, SPARK, .008, .9, i, 3, .22)
	c.core((.46, .56), .03, '#a8ccff', .8)


@icon('abilities', 'squall', RACE)
def squall(c):
	"""One stroke of the fan, and the wind has them"""
	c.depth(DEEP, FAR, (.3, .4), .55)
	for i, (y, wide) in enumerate(((.20, .13), (.44, .18), (.70, .12))): c.swing([(.86, .92 - i * .1), (.60, y + .06), (.30, y - .04), (-.05, y + .05)], wide, '#d8d4c4', .6, .4, i)
	c.show(shot(gear('gale_fan', turn=(0, -30, 0), people=RACE), 'middle', 1.15, (0, 4), light=RACE, off=(.14, -.12), lamps=dict(key_=130)))
	c.streaks((.35, .4), 184, '#f4f0e0', 16, .6, .5, .6, 4)
	c.motes(DUST, 30, .009, .8, 2, (.25, .45), .4)


# ================================================================ Stormshepherd
@icon('abilities', 'forklight', RACE)
def forklight(c):
	"""The crook, and what it calls out of the cloud, which has not had enough"""
	c.depth('#0a0c10', '#525c6c', (.5, .2), .55)
	c.smoke([(-.1, .08), (.5, .04), (1.1, .12)], .20, '#2a2e36', .9, 2)
	c.show(shot(gear('storm_crook', turn=(0, 16, 0), people=RACE), 'tip', 1.0, (12, 4), light=RACE, off=(-.06, -.04), lamps=dict(key=SPARK, key_=110)))
	c.bolt([(.62, -.05), (.52, .22), ('tip', 0, 0)], SPARK, .016, 1.0, 1, 5, .2)
	c.bolt([('tip', 0, 0), (.14, .66), (.02, .95)], SPARK, .011, 1.0, 2, 4, .2)
	c.bolt([('tip', 0, 0), (.80, .56), (.98, .84)], SPARK, .011, 1.0, 3, 4, .2)
	c.core(('tip', 0, 0), .05, '#a8ccff', 1.0)


@icon('abilities', 'skybreak', RACE)
def skybreak(c):
	"""The sky comes down, all of it on one place"""
	c.depth('#07090d', '#3c4654', (.5, .2), .6)
	for i, x in enumerate((.12, .88)): c.smoke([(x - .3, .10), (x, .20), (x + .3, .08)], .22, '#1e222a', 1.0, i + 2, lit='#8a9ab0')
	c.show(shot([thing('ground', (0, 0, -.1), of='stone', base='#4a4c50', other='#303236', rough=.34, lumps=.5, cracks=2.6, gap=.05, glow='#8ab4ff', heat=4)], (0, 0, .30), 2.1, (0, 14), light=RACE, off=(0, -.18), lamps=dict(key_=40)))
	c.beam((.5, -.1), (.5, .78), (.02, .05), '#6a98e8', .8, .3)
	for k in (5, 9): c.bolt([(.5 + (k - 7) * .05, -.05), (.44 + (k - 7) * .04, .4), (.5, .80)], '#a8c8ff', .013, 1.0, k, 7, .24)
	c.core((.5, .78), .06, '#8ab4ff', 1.0)
	c.drops((.5, .78), '#4c4a48', 46, .5, .026, -90, 150, 3, .12, SPARK)


@icon('abilities', 'tempest', RACE)
def tempest(c):
	"""A storm that stands on one foot and walks"""
	c.depth('#07080a', '#2e343c', (.5, .3), .6)
	plain(c, .86, False)
	for i in range(17):
		t = i / 16
		wide = .06 + .86 * t ** 1.3
		c.ring((.5 + .05 * math.sin(i * 1.3), .92 - t * .88), wide, '#b8b4a8', .13, wide * .24, .020 + .02 * t, 3 * math.sin(i), .8, i, i * .17, .66)
	c.bolt([(.62, .02), (.72, .42), (.60, .84)], '#a8c8ff', .010, 1.0, 2, 4, .25)
	for one, big, x, y in ((thing('shield', turn=(20, 30, 40)), 4.4, -.24, -.06), (thing('planks', turn=(30, 50, 0), many=2), 7.0, .24, -.02), (thing('helmet', turn=(30, 50, 0)), 5.2, .02, -.28), (thing('wheel', turn=(30, 20, 30)), 7.6, -.06, .18)):
		c.show(moved(shot([one], (0, 0, 0), big, (0, 0), light=RACE), x, y), air=0, edge=.3)
	c.smoke([(.2, .97), (.5, .91), (.8, .98)], .10, DUST, .95, 5)


# ================================================================ Skyquiver
@icon('abilities', 'fanquill', RACE)
def fanquill(c):
	"""Nine arrows off one string"""
	c.depth(DEEP, FAR, (.3, .3), .55)
	c.rays((.98, .96), '#ffe8c0', 13, 1.2, .35, 2, hole=.1)
	arrows = [thing('arrow', (0, i * .02, 0), (0, -76 + i * 8.4, 0), .92, feather='#d8c8a4' if i % 2 else '#a83a24', head='bronze' if i == 4 else 'iron') for i in range(9)]
	c.show(shot(arrows, (-.80, 0, .80), 1.78, (0, 0), light=RACE, lamps=dict(key_=130)))
	c.streaks((.4, .4), 225, '#ffffff', 14, .6, .4, .5, 3)


@icon('abilities', 'updraft', RACE)
def updraft(c):
	"""The wind out of the ground: a helmet, a shield and a sword go up in it"""
	c.depth(DEEP, '#6c6c68', (.5, .3), .55)
	for i in range(6): c.ring((.5, .94 - i * .15), .30 + i * .10, '#e4dcc8', .55, .09 + i * .028, .020, 2, .8, i, i * .22, .6)
	c.show(moved(shot([thing('shield', turn=(-24, 30, 24))], (0, 0, 0), 3.4, (0, 0), light=RACE), -.22, .06), air=.2)
	c.show(moved(shot([thing('sword', turn=(10, 34, 0))], 'middle', 2.3, (0, 0), light=RACE), .26, .04), air=.2)
	c.show(moved(shot([thing('helmet', turn=(-26, -20, 24))], (0, 0, 0), 2.5, (0, 0), light=RACE), .02, -.18), air=.3)
	c.streaks((.5, .5), -90, '#f4f0e0', 18, .7, .5, .55, 6)
	c.smoke([(.15, 1.0), (.5, .92), (.85, 1.0)], .11, DUST, .85, 5)


@icon('abilities', 'arrowfall', RACE)
def arrowfall(c):
	"""She shot at the sun, and this is the answer"""
	c.depth('#120e0a', '#8a6a3c', (.6, .22), .55)
	c.core((.62, .20), .13, '#ffc860', .9)
	c.rays((.62, .20), '#ffd890', 15, .9, .4, 3, hole=.14)
	r = np.random.RandomState(4)
	falls = [(x, r.uniform(-.5, .5), -.02) for x in (-.72, -.36, -.02, .34, .70)]
	c.show(shot([thing('ground', (0, 0, -.12), of='mud', base='#5a4828', other='#3a2e1a', wet=0), *[thing('arrow', (x + .42, y, z + 1.05), (0, 201 + r.uniform(-7, 7), 0), .78, feather='#d8c8a4') for x, y, z in falls]], (0, 0, .42), 2.0, (0, 8), light=RACE))
	c.streaks((.5, .3), 112, '#ffe8b8', 22, .8, .4, .8, 5, .005)


# ================================================================ Herdfather
@icon('abilities', 'antlertoss', RACE)
def antlertoss(c):
	"""Taken on the antlers, and over his back"""
	c.depth(DEEP, FAR, (.5, .4), .55)
	c.show(moved(shot(file('shoalguard', 'Death_A', .3, turn=(0, -74, 20)), 'middle', -1.7, (0, 0), light=RACE), .10, -.28), air=.4)
	c.swing([(.12, .66), (.10, .34), (.34, .12), (.66, .14)], .10, '#e8dcc0', .7, .5, 2)
	c.show(shot(ours('herdfather'), 'look', ('looksize', 1.5), (14, -6), 8, light=RACE, off=(0, -.14), lamps=dict(key_=130)))
	c.smoke([(-.1, .98), (.5, .94), (1.1, 1.0)], .10, DUST, .7, 2)


@icon('abilities', 'gatherhorn', RACE)
def gatherhorn(c):
	"""The great horn, and everybody hears it"""
	c.depth(DEEP, '#746a56', (.7, .35), .55)
	for i in range(4): c.ring((.80, .40), .22 + i * .20, '#ffe0a0', .75 - i * .14, None, .016, 0, .45, i, -.20, .42)
	c.show(shot(thing('horn'), (0, 0, .02), 2.35, (0, 6), light=RACE, off=(-.02, -.04), lamps=dict(key_=120)))
	c.rays((.80, .40), '#ffe0a0', 9, .5, .5, 3, hole=.06)


@icon('abilities', 'stampede', RACE)
def stampede(c):
	"""All the herds there ever were, seven abreast"""
	c.depth(DEEP, '#48525c', (.5, .3), .55)
	for x, y, big, much in ((-.30, -.16, 3.6, .5), (.30, -.16, 3.6, .5), (0, -.22, 3.9, .4), (-.22, .02, 2.7, .75), (.22, .02, 2.7, .75), (0, .10, 1.95, 1.0)):
		c.show(moved(shot(thing('ram', turn=(14, 0, 0), glow='#d0ecff', tone=dict(base='#a8c4d8', other='#6a88a4', edge='#f4fcff')), (0, 0, .10), big, (0, 4), light=RACE, lamps=dict(key='#a8ccec', rim=SPARK, other=SPARK)), x, y), much=much, air=.15, haze=('#5a7c9c', .55 - .25 * much))
	c.smoke([(-.1, .94), (.5, .90), (1.1, .96)], .13, DUST, .9, 3)


# ================================================================ of their camps
@icon('abilities', 'packup', RACE)
def packup(c):
	"""The whole camp on one wain, the wheel already turning"""
	c.depth(DEEP, FAR, (.4, .35), .55)
	plain(c, .80)
	c.show(shot(file('packwain', people=RACE), 'middle', -.92, (34, 8), light=RACE, lamps=dict(key_=130)))
	c.smoke([(1.1, .96), (.7, .90), (.4, .96)], (.12, .05), DUST, .8, 2)


@icon('abilities', 'pitch', RACE)
def pitch(c):
	"""The peg in the ground, the rope already taut"""
	c.depth(DEEP, FAR, (.4, .35), .55)
	c.show(shot([thing('tent_pole'), thing('hammer', (.98, -.24, .86), (0, -58, 0), .62, head='wood')], (.05, 0, .55), 1.75, (0, 10), light=RACE, lamps=dict(key_=120)))
	c.sparks((.44, .28), '#ffe0a8', 18, .3, .006, -90, 130)
	c.drops((.46, .78), '#5a4428', 20, .3, .018, -90, 120, 1, .2, '#d8c090')


@icon('abilities', 'fairwind', RACE)
def fairwind(c):
	"""Prayer cloths on a line, and the wind that takes the prayers"""
	c.depth(DEEP, '#74746c', (.6, .3), .55)
	plain(c, .86, False)
	c.show(shot(thing('tooth_flags', many=4, turn=(0, -8, 0)), (.15, 0, .10), 1.95, (0, 0), light=RACE, lamps=dict(key_=140)))
	c.streaks((.5, .45), -6, '#ffffff', 12, .6, .5, .45, 5)


# ================================================================ what is on them
@icon('buffs', 'charged', RACE)
def charged(c):
	"""Horns down, at a run"""
	c.depth(DEEP, '#7a6a4c', (.5, .4), .5)
	c.rays((.5, .5), '#ffe0a0', 17, .9, .45, 3, hole=.24)
	c.show(shot(thing('ram', turn=(16, 0, 0), glow='#ffb040'), (0, 0, .10), 1.85, (0, 6), light=RACE))
	c.smoke([(.10, .96), (.5, .90), (.9, .97)], .10, DUST, .8, 2)


@icon('buffs', 'strayed', RACE)
def strayed(c):
	"""One that went too far from the others, a while ago"""
	c.depth('#080a0b', '#4c565c', (.6, .3), .55)
	c.show(shot([thing('ram', (0, 0, .28), (34, 22, 20), .95, tone=dict(base='#8a8c84', other='#5c6460')), thing('ground', (0, 0, -.06), of='mud', base='#3a3c34', other='#24261f', wet=0)], (0, 0, .24), 1.80, (0, 14), light=RACE, lamps=dict(key='#a8bccc', rim='#7a94a8', other='#5a7060', key_=70)))
	c.streaks((.5, .4), 8, '#a8b8c0', 12, .6, .6, .35, 3)
	c.motes('#c8d4d8', 24, .007, .5, 2)


@icon('buffs', 'quickened', RACE)
def quickened(c):
	"""Feet that have the beat in them"""
	c.depth(DEEP, '#7a7058', (.3, .5), .55)
	c.streaks((.6, .5), 4, '#ffe8c0', 18, .7, .7, .55, 3)
	c.show(shot(ours('gustcleaver', 'Running_A', .30, -78), 'foot', 1.15, (0, 4), light=RACE, off=(0, -.40), lamps=dict(key_=120)))
	c.smoke([(.98, .92), (.72, .88), (.5, .95)], (.13, .05), DUST, .85, 2)
	for i in range(3): c.ring((.5, .94), .3 + i * .24, '#ffd890', .5, .06 + i * .05, .012, 0, .6, i)


@icon('buffs', 'updrawn', RACE)
def updrawn(c):
	"""No ground under them any more"""
	c.depth('#090a0c', '#5c6468', (.5, .7), .55)
	c.show(shot(file('shoalguard', 'Hit_A', .5, turn=(0, 16, 30)), 'foot', 1.45, (0, -24), light=RACE, off=(0, .02), lamps=dict(key_=70, low_=90, low='#a8b8a0')))
	for i in range(4): c.ring((.5, .98 - i * .13), .30 + i * .16, '#c8ccc0', .6, .08 + i * .04, .018, 2, .8, i, i * .3, .55)
	c.streaks((.5, .7), -90, '#e0e4dc', 16, .7, .5, .6, 2)


@icon('buffs', 'tossed', RACE)
def tossed(c):
	"""A helmet with a dent in it, still in the air"""
	c.depth('#0c0908', '#5c5048', (.4, .5), .55)
	c.swing([(.02, .98), (.14, .60), (.36, .40)], .22, '#c8b898', .6, .4, 3)
	c.show(shot(thing('helmet', turn=(-14, 38, 14), dent=True), (0, 0, .06), 1.52, (0, 0), light='neutral', lamps=dict(rim='#ff8a6a')))
	c.drops((.42, .70), '#7a100c', 26, .4, .018, 110, 90, 2, .1, '#ffb0a0')


@icon('buffs', 'mustered', RACE)
def mustered(c):
	"""The herd's own banner: wherever one stands, one is of it"""
	c.depth(DEEP, '#7c7058', (.4, .35), .55)
	plain(c, .84, False)
	c.glow((.5, .45), .32, '#ffd890', .45)
	c.show(shot(thing('banner', tone=dict(base='#a87430', other='#7a5020', edge='#e8c078')), (.55, 0, .38), 1.95, (-8, 2), light=RACE, lamps=dict(key_=130)))


@icon('buffs', 'trampled', RACE)
def trampled(c):
	"""What was a shield, in the mud"""
	c.depth('#0a0807', '#4c4238', (.5, .4), .5)
	c.show(shot([thing('shield', (0, 0, .06), (-68, 6, 24), 1.0, split=True), thing('ground', (0, 0, -.04), rough=.10, wet=.3)], (0, 0, .10), 1.75, (0, 38), light='neutral', lamps=dict(rim='#c87a5a', key_=90)))
	c.drops((.5, .55), '#3c2c1c', 40, .5, .022, -90, 180, 1, .2, '#b89a70')
	c.drops((.40, .62), '#7a100c', 16, .24, .020, 90, 180, 3, .2, '#ffb0a0')


@icon('buffs', 'fairwind', RACE)
def fairwind_on(c):
	"""A feather that the wind carries"""
	c.depth(DEEP, '#7c7c74', (.4, .4), .55)
	c.swing([(-.05, .84), (.30, .72), (.62, .50), (1.05, .40)], .14, '#e8e4d4', .55, .4, 3)
	c.show(shot(thing('feather', turn=(0, 66, 0), colour='#d8a850', other='#7a5424'), (0, 0, .02), 2.15, (0, 0), light=RACE, lamps=dict(key_=120)))
	c.streaks((.45, .5), -16, '#ffffff', 12, .5, .5, .45, 4)


# ================================================================ what they find out
@icon('upgrades', 'boiledhide', RACE)
def boiledhide(c):
	"""A coat of hide out of the pot: it went in soft"""
	c.depth(DEEP, '#6a5a42', (.4, .3), .5)
	c.show(shot(thing('plate_of', turn=(0, 0, 20), of='leather', bands='hide', belts=2), (0, -.2, .06), 1.66, (0, 6), light=RACE, lamps=dict(key_=140)), lift=1.15)
	c.smoke([(.30, .30), (.24, .14), (.36, -.05)], (.05, .12), '#d8ccb8', .6, 3)
	c.smoke([(.66, .26), (.74, .12), (.64, -.05)], (.05, .12), '#d8ccb8', .6, 6)
	c.drops((.5, .88), '#c8b088', 10, .14, .014, 90, 70, 2, .4)


@icon('upgrades', 'longstride', RACE)
def longstride(c):
	"""New iron for a great foot, hot from the fire"""
	c.depth(DEEP, '#5c4e3c', (.5, .4), .5)
	c.show(shot([thing('spur', turn=(0, 14, -14)), thing('planks', (0, .30, 0), (0, 90, 0))], (0, 0, 0), 1.72, (0, 4), light=RACE, lamps=dict(key_=120)))
	c.lit_by((.46, .28), .24, '#ff7a28', .7)
	c.sparks((.40, .24), '#ffd890', 24, .4, .005, -40, 90)


@icon('upgrades', 'closeherd', RACE)
def closeherd(c):
	"""Two bells on one collar"""
	c.depth(DEEP, '#6c5e46', (.5, .4), .5)
	c.show(shot(thing('yoke'), (0, 0, .30), 1.95, (-8, 6), light=RACE, lamps=dict(key_=120)))


@icon('upgrades', 'keenbronze', RACE)
def keenbronze(c):
	"""An edge being put on: the cleaver on the stone, and its sparks"""
	c.depth('#100d09', '#5a4424', (.6, .35), .5)
	c.show(shot([thing('sword', (.62, -.02, .30), (0, -98, 8), blade='bronze', grip='hide', guard='horn', wide=.17, nicked=2, long=1.3), thing('whetstone')], (0, 0, .12), 1.35, (-8, 30), 14, light=RACE))
	c.rim('#ffe6b0', .5)
	c.sparks((.42, .62), '#ffc860', 80, .55, .006, 60, 90, tail=9)
	c.core((.42, .62), .026, '#ffd080', .9)
