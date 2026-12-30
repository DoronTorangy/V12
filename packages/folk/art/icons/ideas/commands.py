"""What anybody can be told to do, whoever they are: bare iron, bone and leather. And what is nobody's: the markstones, and what may befall all"""
import numpy as np

from ideas import icon as painted
from stage import file, framed, moved, shot, thing

DEEP, FAR, PALE, BLOOD = '#0c0b0a', '#544c44', '#e8dcc4', '#8a100c'
GROUP = 'commands'


def icon(kind, name, group): return painted(kind, name, group, colour=.80)


def bare(c, made, aim, sees, way=(0, 4), roll=0, **more):
	lamps = {**dict(key_=130), **more.pop('lamps', {})}
	return c.show(shot(made, aim, sees, way, roll, light='neutral', lamps=lamps, **more), lift=1.15)


def ground(c, colour, deep=DEEP):
	"""Each order has a colour of its own behind it: it is known by that and by its shape before it is looked at"""
	c.depth(deep, colour, (.58, .48), .46)
	return c.glow((.58, .52), .26, colour, .22)


def whole(c, made, way=(0, 4), fill=.82, **more): return c.show(framed(made, way, fill, lamps=dict(key_=150), **more), lift=1.15)


@icon('commands', 'move', GROUP)
def move(c):
	"""A boot that comes down in the mud"""
	ground(c, '#a89c80')
	bare(c, thing('boot'), (0, 0, .42), 1.36, (-24, 9), -6, off=(.05, -.02), lamps=dict(key_=190, rim_=340))
	c.rim('#fff4dc', 1.0)
	c.drops(('sole', -.10, .02), '#3c2c1e', 40, .42, .020, -120, 110, 1, .16, '#c8b498')


@icon('commands', 'stop', GROUP)
def stop(c):
	"""A gloved hand, held up"""
	ground(c, '#4c7a74')
	bare(c, thing('hand', turn=(-6, -4, 0), how='open', of='hide', cuff='iron', nails='#3a2418', tone=dict(base='#c8b08c', other='#8a7250')), 'palm', 1.40, (0, 2), off=(.02, 0), lamps=dict(key_=170, rim_=340))
	c.rim('#e0fff4', 1.0)


@icon('commands', 'hold', GROUP)
def hold(c):
	"""A shield of iron planted in the ground: here, and no further"""
	ground(c, '#5c6c80')
	bare(c, [thing('shield', (0, 0, .14), (-6, 0, 0), 1.0, of='steel', rim='iron', tone=dict(base='#8a96a4', other='#5c6672')), thing('ground', (0, -.1, -.62), rough=.14)], (0, 0, .02), 1.90, (-22, 6), lamps=dict(key_=150, rim_=340))
	c.rim('#e4f0ff', .9)
	c.drops((.5, .80), '#3c2c1e', 24, .4, .018, -90, 170, 1, .2, '#c8b498')


@icon('commands', 'attack', GROUP)
def attack(c):
	"""A blade on its way down"""
	ground(c, '#8a1c14')
	c.swing([(.98, .14), (.98, .58), (.78, .88), (.44, .95), (.20, .86)], .22, '#c8c0b4', .55, .3)
	c.show(shot([thing('sword', turn=(0, 228, 0), blood=.35, wide=.13)], 'middle', 1.30, (14, 8), light='neutral', off=(-.04, -.04)))
	c.rim('#ffffff', .6)
	c.drops(('tip', .02, .02), BLOOD, 26, .35, .016, 100, 120, 3, .1, '#ff9a8a')
	c.sparks('tip', '#ffe0b0', 20, .3, .004, seed=2)


@icon('commands', 'attackGround', GROUP)
def attackGround(c):
	"""A stone comes down, whoever stands there"""
	ground(c, '#9a5428')
	c.streaks((.60, .26), 118, '#e8d8c0', 18, .7, .6, .7, 3)
	c.show(shot(thing('ground', rough=.20), (0, 0, .50), 1.9, (0, 14), light='neutral', lamps=dict(key_=90)))
	c.rays((.48, .72), '#ffd8a0', 15, .6, .7, 4, first=0, hole=.1)
	bare(c, thing('ball', of='stone', size=.5, rough=.05), (0, 0, 0), 1.95, (0, 0), off=(-.02, .06), lamps=dict(low_=60, low='#ff9a50'))
	c.drops((.48, .74), '#4a3a2c', 70, .55, .024, -90, 175, 1, .12, '#d8c0a0', tail=2)


@icon('commands', 'patrol', GROUP)
def patrol(c):
	"""There, and back again"""
	ground(c, '#a8741c')
	for made, x, y in ((thing('arrow', turn=(0, 82, 0), size=(3.4, 3.4, 1)), 0, .15), (thing('arrow', turn=(0, 262, 0), size=(3.4, 3.4, 1)), 0, -.13)):
		c.show(moved(framed(made, (0, 0), .84, lamps=dict(key_=190, rim_=340)), x, y), lift=1.2, air=.3)
		c.rim('#ffe8b0', .9)


@icon('commands', 'follow', GROUP)
def follow(c):
	"""One boot after another's"""
	ground(c, '#5a5878')
	other = shot(thing('boot', mud=False), (0, 0, .42), 1.90, (-62, 12), light='neutral')
	c.show(moved(other, .20, -.13), haze=('#6a6056', .45), air=0)
	bare(c, thing('boot'), (0, 0, .42), 1.70, (-62, 12), off=(-.14, -.10))
	c.smoke([(-.1, .96), (.5, .92), (1.1, .95)], .08, '#5a4c3e', .7, 3)


@icon('commands', 'repair', GROUP)
def repair(c):
	"""A hammer on a nail"""
	ground(c, '#8a5a34')
	bare(c, [thing('planks', (0, .35, -.30), (-62, 0, 8), .95, many=4), thing('hammer', (.62, -.20, .66), (0, 222, 0), .98)], (0, 0, .05), 1.70, (0, 12))
	c.rim(PALE, .9)
	c.sparks((.44, .56), '#ffd890', 40, .4, .007)


@icon('commands', 'harvest', GROUP)
def harvest(c):
	"""An axe in the wood"""
	ground(c, '#5c6c34')
	bare(c, [thing('logs', (0, .2, -.34), (0, 0, 14), .95, many=5), thing('axe', (.62, -.40, .92), (0, 212, 0), .86)], (.02, 0, .12), 1.95, (14, 14))
	c.drops((.45, .58), '#b8905c', 24, .35, .018, -90, 150, 2, .1, '#ffe8b8')


@icon('commands', 'return', GROUP)
def return_(c):
	"""A pot full of it goes home"""
	ground(c, '#8a7220')
	whole(c, [thing('pot', of='iron'), thing('nuggets', (0, 0, .52), size=.62)], (0, 16), .84, at=(.52, .52))
	c.rim('#fff0b0', .7)
	c.rays((.52, .26), '#ffe8a0', 4, .16, .8, 1, .5, .004, .4)


@icon('commands', 'build-menu', GROUP)
def build_menu(c):
	"""Hammer and axe across each other: something is to stand here"""
	ground(c, '#6a5a44')
	whole(c, [thing('axe', (.50, .1, .50), (0, 222, 0), .94), thing('hammer', (-.47, -.12, .52), (0, 138, 0), 1.18)], (0, 0), .84)
	c.rim(PALE, .9)


@icon('commands', 'build-more', GROUP)
def build_more(c):
	"""A plan, and it goes on"""
	ground(c, '#5a5244')
	bare(c, [thing('parchment', (0, .1, 0), (0, -8, 0), 1.0, signed=False), thing('hammer', (.36, -.30, -.42), (0, 58, 0), .62)], (0, 0, 0), 2.1, (0, 0))


@icon('commands', 'build-back', GROUP)
def build_back(c):
	"""An arrow that points back"""
	ground(c, '#54504a')
	whole(c, thing('arrow', turn=(0, -94, 0), size=(3.0, 3.0, 1), barbed=True), (0, 0), .90)
	c.rim(PALE, .7)
	c.streaks((.60, .5), 180, '#e8dcc8', 10, .4, .5, .5, 2)


@icon('commands', 'skills-menu', GROUP)
def skills_menu(c):
	"""An old book, open: something is to be learned"""
	ground(c, '#6a5a30')
	bare(c, thing('book'), (0, 0, .02), 1.85, (0, 34))
	c.glow((.5, .46), .30, '#ffd890', .6)
	c.motes('#ffe8b0', 34, .007, 1.0, 2, (.5, .32), .26)


@icon('commands', 'rally', GROUP)
def rally(c):
	"""A banner set in the ground: to this one"""
	ground(c, '#6c5c50')
	whole(c, thing('banner', tone=dict(base='#8a3a28', other='#5a2418')), (0, 0), .92)
	c.smoke([(-.1, .95), (.5, .92), (1.1, .96)], .08, '#5a4c3e', .8, 3)


@icon('commands', 'unload', GROUP)
def unload(c):
	"""They get down from the wagon"""
	ground(c, '#4c5c4c')
	bare(c, [thing('wheel', (-.34, .5, .16), (0, 0, 14), 1.10), thing('helmet', (.10, -.35, -.42), (0, 0, 24), .52), thing('helmet', (.66, -.10, -.36), (0, 0, 10), .46), thing('ground', (0, 0, -.92), rough=.10)], (.05, 0, -.05), 2.15, (0, 8), lamps=dict(rim_=320))
	c.rim('#e8f0d8', .7)


@icon('commands', 'cancel', GROUP)
def cancel(c):
	"""Boards nailed across"""
	c.depth('#0a0605', '#5a2c22', (.5, .5), .5)
	bare(c, thing('boards_crossed'), (0, 0, 0), 1.85, (0, 0))
	c.rim('#ffb8a0', .5)


@icon('commands', 'cancel-construction', GROUP)
def cancel_construction(c):
	"""What was begun is pulled down again"""
	c.depth('#0a0605', '#5a3428', (.5, .4), .5)
	bare(c, [thing('brickwall', (0, .3, -.30), (0, 0, 10), .86, glow=None, brick='#7a746a'), thing('boards_crossed', (0, -.35, .02), size=.74)], (0, 0, -.04), 1.85, (0, 6))
	c.smoke([(-.1, .96), (.5, .90), (1.1, .96)], .12, '#8a7a6a', .7, 2)


@icon('commands', 'upgrade-building', GROUP)
def upgrade_building(c):
	"""A wall that grows"""
	ground(c, '#707058')
	bare(c, [thing('brickwall', (0, .2, -.30), (0, 0, 16), .92, glow=None, brick='#8a8478'), thing('hammer', (.72, -.15, 1.10), (0, 222, 0), .92)], (.06, 0, .18), 2.05, (0, 10))
	c.sparks((.50, .42), '#ffe0a0', 20, .3, .006, -90, 120)


@icon('commands', 'revive', GROUP)
def revive(c):
	"""A light goes up from under a helmet that lay on a grave"""
	ground(c, '#8a8464')
	c.beam((.5, .75), (.5, -.05), (.10, .30), '#ffe8b0', .7, .3)
	bare(c, [thing('helmet', (0, -.15, .10), (0, 0, 20), .80), thing('ground', (0, 0, -.62), rough=.16)], (0, 0, .04), 1.75, (0, 10))
	c.rim('#fff4d0', .8)
	c.motes('#fff0c0', 34, .007, 1.0, 3, (.5, .3), .3)


# ================================================================ nobody's
@icon('abilities', 'markhold', GROUP)
def markhold(c):
	"""An old stone, and whose it is stands on it in light"""
	c.depth('#0a0c0c', '#4c5650', (.5, .35), .5)
	c.glow((.5, .5), .36, '#ffd890', .5)
	c.show(shot(file('markstone'), 'middle', -1.12, (18, 10), light='neutral', lamps=dict(key_=130)))
	c.ring((.5, .86), .72, '#ffe0a0', .9, .18, .014, 0, .4, 2)
	c.motes('#ffe8b0', 20, .006, .8)


@icon('buffs', 'stunned', GROUP)
def stunned(c):
	"""A helmet that still rings"""
	c.depth('#0a0808', '#5c4a44', (.5, .4), .5)
	c.show(shot(thing('helmet', turn=(6, 18, 20), dent=True), (0, 0, 0), 1.62, (0, 6), light='neutral', lamps=dict(key_=120)))
	for i, wide in enumerate((.66, .84)): c.ring((.5, .36), wide, '#fff0c0', .9 - i * .3, wide * .30, .012, -12, .5, i)
	for x, y in ((.20, .36), (.50, .22), (.82, .32)): c.rays((x, y), '#fff4c8', 5, .10, 1.0, 1, .4, .006, .5)


@icon('buffs', 'withered', GROUP)
def withered(c):
	"""Nothing grows here, and nobody mends"""
	c.depth('#080808', '#4c4a46', (.5, .4), .5)
	c.show(shot([thing('tree', (0, 0, -.2), size=.95), thing('ground', (0, 0, -.30), of='stone', base='#4a4642', other='#34302e', rough=.08, cracks=2.6, gap=.06)], (0, 0, .42), 1.95, (0, 10), light='neutral', lamps=dict(key_=80, rim='#c8c4bc')))
	c.motes('#a8a49c', 50, .008, .8, 2)
	c.smoke([(-.1, .20), (.5, .14), (1.1, .22)], .10, '#6a6660', .5, 3)
