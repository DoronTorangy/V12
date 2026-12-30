"""Dreadmarrow: what was buried and did not stay. Bone, flesh and coal, lit from below"""
import numpy as np

from ideas import icon
from stage import file, gear, moved, shot, thing

DEEP, FAR, COAL, BLOOD, FLASH, COLD, SOUR = '#0a0606', '#4c2620', '#ff6a2a', '#8a0c0a', '#ffb0a0', '#7ca89c', '#c8d040'
RACE = 'dreadmarrow'
HELL = ('#2a0606', '#a82a10', '#ff8a28', '#ffe6a0')
SOIL = dict(of='mud', base='#3a2a22', other='#221814', wet=.2)


def ours(name, clip='Idle_A', at=0.0, turn=0, **more): return file(name, clip, at, turn=(0, 0, turn), people=RACE, **more)


# ================================================================ what the soldiers do
@icon('abilities', 'gaff', RACE)
def gaff(c):
	"""Hooks on their rail, clean for now"""
	c.depth(DEEP, '#58342a', (.4, .4), .5)
	c.show(shot([thing('meathook', (x, y, z), (0, 0, a), .92, meat=False) for x, y, z, a in ((-.42, .25, .02, 12), (.62, .3, .05, -10), (.16, -.1, -.10, 0))], (0, 0, .10), 1.75, (-8, 2), light=RACE, lamps=dict(key_=130)), lift=1.2)
	c.motes(COAL, 12, .005, .6)


@icon('abilities', 'sourspit', RACE)
def sourspit(c):
	"""A breastplate, eaten"""
	c.depth(DEEP, '#4a4424', (.5, .5), .5)
	c.show(shot(thing('plate_of', turn=(0, 0, -16), of='iron', holes=True), (0, -.2, .06), 1.55, (0, 6), light=RACE, lamps=dict(key_=130, rim='#c8c050', other='#7a7a20')), lift=1.15)
	for x, y, long in ((.38, .36, .30), (.52, .28, .44), (.62, .46, .26)):
		c.line([(x, y), (x + .01, y + long * .5), (x, y + long)], .022, '#a8a828', .95, 'lay', (0, -.3))
		c.glow((x - .006, y + long), .012, '#ffffc8', .9)
	c.smoke([(.5, .40), (.58, .20), (.46, .0)], (.05, .15), '#c8c868', .5, 2)


@icon('abilities', 'whisper', RACE)
def whisper(c):
	"""In the mouth of the thing is a face one knew"""
	c.depth(DEEP, FAR, (.5, .4), .5)
	c.show(shot([thing('jaws', open_=.80), thing('mask', (0, .30, -.02), (0, 0, 8), .72, of='pale', tone=dict(base='#d0ccc4', other='#9a9490'))], (0, 0, 0), 2.05, (0, 2), light=RACE, lamps=dict(key_=80)))
	c.lit_by((.5, .5), .20, '#d8e4f0', .55)
	c.smoke([(.5, .58), (.42, .78), (.56, 1.0)], (.03, .11), '#d0d8e4', .6, 4)


@icon('abilities', 'rouse', RACE)
def rouse(c):
	"""Two out of one grave"""
	c.depth(DEEP, '#5a3a2c', (.5, .4), .5)
	c.glow((.5, .80), .5, COAL, .55, .18)
	c.show(shot([thing('gravestone', (0, .75, .05), (0, 0, 0), .95), thing('hand', (-.42, -.20, .06), (0, -14, 14), .70, how='claw', of='dead'), thing('hand', (.46, -.20, .0), (0, 16, -14), .66, how='reach', of='dead', right=-1), thing('ground', (0, 0, -.36), rough=.18, **SOIL)], (0, 0, .24), 1.95, (0, 8), light=RACE, lamps=dict(low_=50, low=COAL)))
	c.drops((.5, .82), '#3a2a20', 40, .5, .018, -90, 150, 2, .2, '#a88a70')


@icon('abilities', 'breach', RACE)
def breach(c):
	"""A gate, and what it was made for"""
	c.depth('#140806', '#7a3a20', (.5, .5), .5)
	c.glow((.5, .5), .3, COAL, .8)
	c.show(shot([thing('planks', many=6, hole=True, of='wood'), thing('ram', (0, .02, -.02), (10, 0, 0), .62, glow='#ff8a30', tone=dict(base='#8a7460', other='#4a382c'))], (0, 0, 0), 1.62, (0, 0), light=RACE, lamps=dict(key_=80)))
	c.drops((.5, .5), '#5a3a22', 44, .55, .018, -90, 180, 1, .1, '#d8a878', tail=4)


@icon('abilities', 'carrion', RACE)
def carrion(c):
	"""It has fed"""
	c.depth(DEEP, '#6a3428', (.5, .4), .5)
	c.show(shot(ours('skinwing', 'Idle_A', .3), 'middle', -.72, (-34, 4), light=RACE, lamps=dict(key_=150)), lift=1.15)
	c.drops((.40, .66), BLOOD, 34, .32, .022, 95, 80, 4, .3, FLASH)


@icon('abilities', 'gorge', RACE)
def gorge(c):
	"""Whole, boots and all"""
	c.depth(DEEP, FAR, (.5, .5), .5)
	c.show(shot([thing('jaws', open_=.70), thing('boot', (.10, -.55, .34), (10, 152, 24), .84, mud=False)], (0, 0, .04), 2.05, (0, 4), light=RACE, lamps=dict(key_=150)))
	c.drops((.5, .70), BLOOD, 40, .42, .024, 90, 130, 3, .3, FLASH)


@icon('abilities', 'tornsong', RACE)
def tornsong(c):
	"""Three mouths sewn to one hide, all singing"""
	c.depth(DEEP, FAR, (.5, .4), .5)
	made = [thing('mask', at, turn, size, of='flesh', mouth=.10, cracked=False, tone=dict(base=base)) for at, turn, size, base in (((-.42, .1, .20), (0, -14, 14), .80, '#8a6a60'), ((.44, .1, .16), (0, 12, -14), .80, '#7a5c58'), ((0, -.12, -.16), (0, 0, 0), .95, '#a08478'))]
	c.show(shot(made, (0, -.2, .02), 1.90, (0, 0), light=RACE, lamps=dict(key_=100)))
	for i in range(8): c.line([(.27 + i * .066, .60 - .03 * (i % 2)), (.30 + i * .066, .68)], .006, '#1a0c0a', .9, 'lay')
	c.motes(COAL, 14, .006, .7)


@icon('abilities', 'outcry', RACE)
def outcry(c):
	"""All of them scream"""
	c.depth(DEEP, '#5a2e28', (.5, .5), .5)
	for i in range(5): c.ring((.5, .52), .26 + i * .19, '#ffd0c0', .7 - i * .09, None, .018, 0, .55, i)
	c.show(shot(ours('painchoir', 'Scream', .5), 'look', ('looksize', 1.75), (-10, 2), light=RACE, lamps=dict(key_=110, low_=70, low=COAL)))
	c.rays((.5, .52), '#ffc8b8', 21, .95, .5, 3, hole=.28, thin=.6)


@icon('abilities', 'duesday', RACE)
def duesday(c):
	"""The glass has run out"""
	c.depth(DEEP, '#6a1c14', (.5, .5), .5)
	c.rays((.5, .5), '#ff4a30', 15, .9, .55, 4, hole=.10)
	c.show(shot(thing('hourglass', turn=(0, 14, 0), full=.12), (0, 0, 0), 2.02, (-10, 6), light=RACE, lamps=dict(key_=120)), glow='#d82a1a')
	c.cracks((.52, .40), .16, '#ffd0c0', .8, 2, 6, .004)
	c.drops((.52, .62), BLOOD, 26, .36, .016, 90, 160, 2, .2, FLASH)


# ================================================================ Skarneth
@icon('abilities', 'fairbargain', RACE)
def fairbargain(c):
	"""A hand held out over the coals: it only wants a yes"""
	c.depth('#0a0606', '#5a1c12', (.50, .72), .5)
	c.flame((.50, 1.05), .62, .55, ('#2a0606', '#a82a10', '#ff8a28', '#ffe6a0'), .8, 3, tongues=7)
	c.show(shot([thing('hand', (0, 0, 0), (-14, 0, -8), how='reach', of='charred', claws=.24, bony=.35)], 'palm', 1.45, (6, 10), -22, light=RACE, off=(0, -.02)))
	c.rim('#ff8a40', .7)
	c.core(('palm', .0, -.10), .045, '#ff9a3a', .9)
	c.smoke([('palm', 0, -.10), ('palm', .06, -.34), ('palm', -.04, -.60)], (.04, .12), '#c9a08a', .5, 4)
	c.sparks(('palm', 0, -.1), '#ffb060', 26, .4, .005, -90, 90)


@icon('abilities', 'opengate', RACE)
def opengate(c):
	"""An arch with nothing behind it, and what is there reaches out"""
	c.depth('#060708', '#33464a', (.5, .5), .5)
	c.glow((.5, .54), .30, '#c8f0ec', .95, .42)
	c.show(shot(thing('gate'), (0, 0, .20), 2.55, (0, 4), light=RACE, lamps=dict(rim='#a8f0e8', other='#6ac0b8', key_=90)), air=.2)
	c.show(shot([thing('hand', (-.34, 0, -.42), (0, -14, 10), .92, how='reach', of='dead', claws=.14, tone=dict(base='#3c3634', other='#241c1c')), thing('hand', (.34, .1, -.24), (0, 12, -10), .92, how='claw', of='dead', claws=.14, right=-1, tone=dict(base='#3c3634', other='#241c1c'))], (0, 0, .20), 2.35, (0, 4), light=RACE, lamps=dict(rim='#c8fff8', other='#a8f0e8', key_=40)), air=0, edge=.3)
	c.smoke([(-.1, .94), (.5, .84), (1.1, .95)], .15, '#c8e4e0', .85, 3)


@icon('abilities', 'nobodyleft', RACE)
def nobodyleft(c):
	"""He promised that too: all of them get up"""
	c.depth(DEEP, '#6a2c1a', (.5, .5), .5)
	c.glow((.5, .72), .7, COAL, .7, .16)
	hands = [thing('hand', (x, y, z), (0, a, b), s, how=how, of='dead' if i % 2 else 'bone', right=1 if i % 3 else -1, bony=.4 if i % 2 else 1.0) for i, (x, y, z, a, b, s, how) in enumerate(((-.78, .3, .05, -16, 10, .52, 'reach'), (-.42, .0, .02, -6, -10, .60, 'claw'), (0, -.25, .10, 4, 0, .74, 'open'), (.44, .0, .0, 10, 12, .58, 'reach'), (.80, .3, .05, 18, -8, .52, 'claw'), (-.18, .6, .22, 0, 30, .46, 'claw'), (.24, .6, .24, 6, -30, .46, 'open')))]
	c.show(shot([*hands, thing('ground', (0, 0, -.30), rough=.16, wide=4.0, **SOIL)], (0, 0, .18), 2.05, (0, 8), light=RACE, lamps=dict(low_=70, low=COAL)))
	c.motes(COAL, 26, .007, .9)


# ================================================================ Mother Rend
@icon('abilities', 'withchild', RACE)
def withchild(c):
	"""It pushes from inside"""
	c.depth(DEEP, FAR, (.5, .5), .5)
	c.show(shot(thing('womb'), (0, 0, 0), 1.80, (-6, 4), light=RACE, lamps=dict(key_=120)))
	c.lit_by((.5, .52), .26, '#ff8a50', .45)
	c.drops((.5, .92), BLOOD, 12, .2, .016, 90, 120, 3, .3, FLASH)


@icon('abilities', 'heartscream', RACE)
def heartscream(c):
	"""She calls the ones she lost"""
	c.depth(DEEP, '#6a2420', (.4, .5), .5)
	c.show(shot(ours('motherrend', 'Scream', .5), 'look', ('looksize', .92), (-38, 0), light=RACE, off=(.12, -.16), lamps=dict(key_=130)))
	for i in range(5): c.ring((.36, .70), .16 + i * .20, '#ff8a78', .8 - i * .11, (.16 + i * .20) * 1.2, .018, 0, .5, i, .32, .36)
	c.rays((.38, .70), '#ffb0a0', 9, .8, .5, 4, first=2.6, hole=.05)


@icon('abilities', 'thelitter', RACE)
def thelitter(c):
	"""All of them, now"""
	c.depth(DEEP, '#6a3428', (.5, .4), .5)
	pack = [ours('rendling', 'Running_A', .1 + .13 * i, turn, place=(x, y, 0), size=s) for i, (x, y, turn, s) in enumerate(((-.50, .6, 14, 1.0), (.52, .7, -16, 1.0), (0, 0, 4, 1.05)))]
	c.show(shot(pack, (2, 'middle'), 1.30, (0, 8), light=RACE, off=(0, .02), lamps=dict(key_=130)))
	c.smoke([(-.1, .97), (.5, .93), (1.1, .98)], .13, '#5a3a30', .95, 2, lit=COAL)
	r = np.random.RandomState(3)
	for _ in range(6):
		x, y = r.uniform(.08, .92), r.uniform(.07, .20)
		for k in (-.018, .018): c.core((x + k, y), .008, '#ffc040', .9)


# ================================================================ Aldrec
@icon('abilities', 'drownedlung', RACE)
def drownedlung(c):
	"""The harbour in somebody's chest"""
	c.depth('#040808', '#2c4a42', (.5, .5), .5)
	c.show(shot([thing('ribs', heart='blood'), thing('ball', (0, .05, -.05), size=.40, of='ice', base='#3c6a5c', other='#1c3a34', dark='#0a1a16')], (0, 0, 0), 1.62, (-14, 4), light='brinehold', lamps=dict(key_=100)))
	c.dark(np.clip((c.y - .52) * 5, 0, 1) * .45, '#0c2a24')
	c.line([(.10, .52), (.35, .49), (.62, .54), (.92, .50)], .010, '#dff0e4', .8)
	for i, (x, y) in enumerate(((.44, .40), (.52, .28), (.47, .16), (.58, .36), (.55, .10))): c.ring((x, y), .035 + i * .006, '#d8f0e8', .9, None, .006, 0, .1, i)
	c.drops((.5, .92), '#6a9a8a', 12, .2, .014, 90, 90, 2, .3)


@icon('abilities', 'kingsword', RACE)
def kingsword(c):
	"""The drowned king's blade comes up out of the water, for whoever still hears him"""
	c.depth('#050707', '#3c5a50', (.5, .3), .55)
	c.rays((.52, .40), '#a8e0d0', 13, .9, .45, 2, hole=.08)
	c.show(shot(gear('drowned_crownblade', turn=(0, 214, 0), people=RACE), 'hand', 1.05, (10, 4), light='brinehold', off=(-.13, .20), lamps=dict(key_=170)), lift=1.4)
	c.rim('#d8fff0', 1.0)
	c.smoke([(-.1, .96), (.5, .90), (1.1, .97)], .14, '#4c6a60', .9, 3)
	c.splash((.66, .88), .34, '#c8e4d8', 4, 11, .8, '#ffffff', .35)


@icon('abilities', 'knee', RACE)
def knee(c):
	"""The crown is over them, and it weighs"""
	c.depth('#050606', '#40524c', (.5, .3), .55)
	c.beam((.5, .36), (.5, 1.05), (.14, .42), '#8ac0b0', .5, .2)
	c.show(shot(thing('crown', turn=(12, 0, 0), wet=False), (0, 0, .15), 1.45, (0, -8), light='brinehold', off=(0, .16), lamps=dict(key_=150, low_=50, low='#8ac0b0')), lift=1.35)
	c.rim('#d8fff0', .8)
	c.show(shot([thing('helmet', (x, 0, 0), (34, 0, a), 1.0) for x, a in ((-1.25, 20), (0, 0), (1.25, -20))], (0, 0, 0), 4.6, (0, 12), light=RACE, off=(0, -.36), lamps=dict(key='#a8d8c8')), air=.2)
	c.streaks((.5, .6), 90, '#c8f0e0', 12, .6, .4, .5, 2)


# ================================================================ of their halls
@icon('abilities', 'stare', RACE)
def stare(c):
	"""It has seen you"""
	c.depth(DEEP, '#5a2418', (.5, .4), .5)
	c.show(shot(thing('skull', turn=(10, 0, 0), jaw=4, glow='#ff5a20', horns=.8, of='charred'), (0, -.1, .22), 1.62, (0, -2), light=RACE, lamps=dict(key_=80)))
	for side, x in (('left', .10), ('right', .90)): c.beam(side, (x, 1.05), (.012, .10), '#ff5a20', .8, .6).core(side, .036, '#ff8a30', 1.0)


@icon('abilities', 'gravewarmth', RACE)
def gravewarmth(c):
	"""A fire that burns bones, and those who should be cold sit round it"""
	c.depth(DEEP, FAR, (.5, .6), .5)
	c.glow((.5, .5), .34, COAL, .7)
	c.show(shot([thing('bone_pile', (0, 0, -.32)), thing('coals', (0, .1, -.36), wide=1.2)], (0, 0, .16), 1.85, (0, 10), light=RACE, lamps=dict(key_=60)), air=.2)
	c.flame((.5, .82), .72, .34, HELL, 1.0, 3, 0, 5)
	c.show(shot([thing('skull', (-.50, -.42, -.10), (0, 0, 40), .56), thing('skull', (.50, -.40, -.14), (0, 0, -40), .54)], (0, 0, .16), 1.85, (0, 10), light=RACE, lamps=dict(key_=70)), air=0)
	c.lit_by((.5, .66), .30, COAL, .8)
	c.sparks((.5, .4), '#ffd090', 26, .5, .006, -90, 70)


# ================================================================ what is on them
@icon('buffs', 'unearthing', RACE)
def unearthing(c):
	"""The ground opens, from below"""
	c.depth(DEEP, '#6a3424', (.5, .3), .5)
	c.glow((.5, .74), .5, COAL, .7, .16)
	c.show(shot(thing('ground', rough=.16, **SOIL), (0, 0, .50), 1.75, (0, 14), light=RACE, lamps=dict(key_=60)), lift=.8)
	c.cracks((.5, .84), .62, COAL, 1.0, 2, 9, .012, .34)
	c.show(shot(thing('hand', turn=(8, 0, 8), how='claw', of='bone', bony=1.0), 'palm', 1.55, (0, 6), light=RACE, off=(0, -.02), lamps=dict(key_=110, low_=60, low=COAL)))
	c.drops((.5, .88), '#3a2a20', 50, .4, .024, -90, 170, 1, .1, '#b8947a')


@icon('buffs', 'unburied', RACE)
def unburied(c):
	"""Who was dead, with the earth still on them"""
	c.depth(DEEP, '#5a4034', (.5, .4), .5)
	c.show(shot([thing('skull', turn=(4, 0, -20), jaw=12, glow='#ffa030', tone=dict(dark='#2a1a10', other='#8a6a48', grain=1.8)), thing('ground', (0, 0, -.62), rough=.14, **SOIL)], (0, -.1, .02), 1.42, (0, 4), light=RACE))
	c.motes('#a88a70', 20, .008, .6)


@icon('buffs', 'gaffed', RACE)
def gaffed(c):
	"""The hook, and what it is through"""
	c.depth('#0c0404', '#5c1410', (.4, .75), .5)
	c.show(shot([thing('meathook')], (-.22, 0, .10), 1.55, (-16, 6), 0, light=RACE, lamps=dict(rim='#ff6a4a', other='#c21c14', key_=80)))
	c.rim('#ff8a6a', .5)
	c.drops('wound', '#8a0a08', 34, .32, .022, 95, 60, 2, .16, '#ffb0a0')
	c.glow((.35, 1.0), .5, '#c01810', .5, .2)


@icon('buffs', 'soured', RACE)
def soured(c):
	"""A helmet with the spit still working on it"""
	c.depth('#0a0a04', '#4c4a20', (.5, .5), .5)
	c.show(shot(thing('helmet', turn=(0, 0, 22), of='rust', dent=True, plume=False), (0, 0, .04), 1.42, (0, 8), light=RACE, lamps=dict(rim='#c8c850', other='#8a8a28', low_=50, low='#a8b030')), lift=1.1)
	c.splash((.42, .30), .40, '#a8a82c', 5, 9, 1.0, '#ffffd0', .7)
	for x, y, long in ((.34, .36, .34), (.46, .38, .46), (.56, .34, .26)): c.line([(x, y), (x, y + long)], .024, '#a8a82c', 1.0, 'lay', (0, -.3)).glow((x - .006, y + long), .012, '#ffffd0', .9)
	c.smoke([(.42, .26), (.50, .12), (.40, -.05)], (.05, .13), '#d0d078', .6, 3)


@icon('buffs', 'beckoned', RACE)
def beckoned(c):
	"""Come here, says the hand"""
	c.depth('#080708', '#48404c', (.5, .5), .5)
	c.glow((.5, .5), .32, '#c8d0e8', .55)
	c.show(shot(thing('hand', turn=(-24, 0, 12), how=dict(curl=(.35, .62, .30, .22, .14), spread=1.0), of='pale', bony=.6, claws=.10, tone=dict(base='#c0c0c4', other='#8a8a98')), 'palm', 1.40, (0, 10), light=RACE, lamps=dict(rim='#c8d8f0', other='#8a9ac0', key_=80)))
	c.smoke([(.5, .52), (.36, .32), (.60, .16), (.5, -.05)], (.03, .09), '#d0dcf0', .7, 4)


@icon('buffs', 'sungto', RACE)
def sungto(c):
	"""A dead one listens"""
	c.depth(DEEP, '#5a3a2c', (.4, .4), .5)
	for i in range(4): c.ring((.12, .44), .20 + i * .17, '#ffc8a0', .7 - i * .12, None, .016, 0, .4, i, -.18, .38)
	c.show(shot(thing('skull', turn=(0, -14, -46), jaw=2), (0, -.05, .04), 1.50, (0, 2), light=RACE, off=(.10, 0)))
	c.glow((.12, .44), .24, '#ffb070', .7)


@icon('buffs', 'flinching', RACE)
def flinching(c):
	"""A hand before one's face, too late"""
	c.depth('#0a0807', '#5c4038', (.5, .4), .5)
	c.rays((.5, -.05), '#ffc0b0', 13, 1.0, .6, 3, hole=.1)
	c.show(shot([file('gustcleaver', 'Hit_A', .5)], 'look', ('looksize', 1.55), (10, 0), light='neutral', off=(0, -.12), lamps=dict(key_=70)), haze=('#3a2824', .2))
	c.show(moved(shot(thing('hand', turn=(-14, 14, 180), how='open', of='flesh', cuff='leather'), 'palm', 2.15, (0, 0), light='neutral', lamps=dict(rim='#ffb0a0')), .06, .04), air=.1)


@icon('buffs', 'due', RACE)
def due(c):
	"""The irons are off it, for now"""
	c.depth(DEEP, '#6a2014', (.5, .4), .5)
	c.rays((.5, .52), '#ff6a40', 13, .7, .55, 4, hole=.05)
	c.show(shot(thing('shackles', broken=True), (0, 0, -.22), 2.0, (0, 10), light=RACE, lamps=dict(key_=130)), lift=1.15)
	c.sparks((.5, .60), '#ffc890', 36, .4, .006)


@icon('buffs', 'bargained', RACE)
def bargained(c):
	"""Signed, in the only ink there was"""
	c.depth(DEEP, '#5a2c20', (.5, .4), .5)
	c.show(shot(thing('parchment', turn=(-8, 8, 0)), (0, 0, 0), 2.0, (0, 0), light=RACE, lamps=dict(key_=110, low_=40, low=COAL)))
	c.drops(('sign', 0, .04), BLOOD, 16, .2, .014, 90, 120, 3, .3, FLASH)


@icon('buffs', 'chilled', RACE)
def chilled(c):
	"""Ice on the fingers"""
	c.depth('#05080a', '#3c5664', (.5, .4), .5)
	c.show(shot([thing('hand', turn=(0, 8, 0), how='claw', of='ice', tone=dict(base='#8aa4b0', other='#5a7484', cracks=1.2, gap=.03)), *[thing('crystals', at, (a, b, 0), s, seed=k) for k, (at, a, b, s) in enumerate((((-.18, -.12, -.30), 0, -40, .34), ((.20, -.10, -.36), 0, 40, .38), ((.02, -.18, -.50), 30, 0, .40)))]], 'palm', 1.45, (0, 6), light=RACE, lamps=dict(key='#d8ecf8', rim='#a8e0ff', other='#5a9ac0')))
	c.motes('#ffffff', 40, .008, .9, 3)


@icon('buffs', 'carrying', RACE)
def carrying(c):
	"""Something small holds on to the ribs, from inside"""
	c.depth(DEEP, '#5a221c', (.5, .5), .5)
	c.glow((.5, .5), .30, '#c8281a', .7)
	c.show(shot([thing('ribs', heart='flesh'), thing('hand', (-.16, -.50, -.16), (0, -40, 0), .36, how='hold', of='charred', claws=.16, right=-1), thing('hand', (.18, -.50, .12), (0, 34, 0), .36, how='hold', of='charred', claws=.16)], (0, 0, -.02), 1.45, (-8, 4), light=RACE, lamps=dict(key_=90)))
	for x in (.46, .54): c.core((x, .44), .011, '#ffc040', 1.0)


@icon('buffs', 'rent', RACE)
def rent(c):
	"""An arm, opened"""
	c.depth('#0c0404', '#5a1c18', (.5, .5), .5)
	c.show(shot(thing('arm', turn=(0, -24, 0), cuts=4, tone=dict(base='#a88c80')), (-.05, 0, 0), 1.45, (0, 6), light=RACE, lamps=dict(key_=110)))
	c.drops((.48, .56), BLOOD, 44, .4, .024, 90, 110, 3, .3, FLASH)


@icon('buffs', 'mothered', RACE)
def mothered(c):
	"""A small skull in a great claw that will not let anybody near"""
	c.depth(DEEP, FAR, (.5, .4), .5)
	c.glow((.5, .5), .32, COAL, .5)
	c.show(shot([thing('hand', (0, .10, -.40), (-28, 0, 8), 1.25, how='cup', of='charred', claws=.26, bony=.4), thing('skull', (0, -.26, .06), (4, 0, -16), .40, horns=.7, glow='#ffc040')], (0, 0, .10), 1.75, (0, 12), light=RACE))


@icon('buffs', 'drowning', RACE)
def drowning(c):
	"""A face under water, and the last of its air"""
	c.depth('#030706', '#2c4a42', (.5, .0), .6)
	c.rays((.5, -.1), '#a8d0c0', 7, .9, .4, 2, hole=.1, thin=2.2)
	c.show(shot(thing('mask', turn=(-20, 0, 6), of='dead', mouth=.09, tone=dict(base='#8a9c94', other='#5c7068')), (0, -.1, 0), 1.45, (0, -4), 8, light='brinehold', off=(0, -.08), lamps=dict(key_=70, low_=50, low='#4c8a78')), haze=('#1c3c34', .30))
	for i, (x, y, s) in enumerate(((.46, .52, .05), (.55, .40, .035), (.42, .32, .06), (.56, .22, .045), (.48, .12, .07), (.60, .10, .03))): c.ring((x, y), s, '#e0f4ec', .95, None, .007, 0, .1, i).glow((x - s * .2, y - s * .2), .008, '#ffffff', .9)


@icon('buffs', 'ordered', RACE)
def ordered(c):
	"""They stand up straight again, since the king has said so"""
	c.depth('#050707', '#3c5a50', (.5, .3), .55)
	c.glow((.5, .4), .34, '#a8e0d0', .6)
	c.show(shot([thing('helmet', turn=(0, 0, 0), of='rust', plume=False), thing('skull', (0, .06, -.16), (0, 0, 0), .86, jaw=0)], (0, 0, -.04), 1.55, (0, 0), light='brinehold', lamps=dict(key_=110)), lift=1.1)
	for x in (.37, .63): c.glow((x, .58), .08, '#80e8d0', .7).core((x, .58), .030, '#a8ffe8', 1.0)
	c.rim('#d8fff0', .8)


@icon('buffs', 'kneeling', RACE)
def kneeling(c):
	"""A helmet, held to the ground by a boot"""
	c.depth('#070707', '#444c48', (.5, .3), .5)
	c.show(shot([thing('helmet', (-.08, 0, .30), (0, 74, 20), .80, dent=True, plume=False), thing('boot', (-.02, .02, .66), (0, 12, 0), 1.0, of='tarred', mud=False), thing('ground', (0, 0, -.12), rough=.12)], (0, 0, .66), 1.70, (0, 6), light='brinehold', lamps=dict(key_=90)))
	c.streaks((.45, .3), 90, '#c8e0d8', 10, .4, .4, .4, 2)


@icon('buffs', 'gravewarm', RACE)
def gravewarm(c):
	"""A candle on a skull"""
	c.depth(DEEP, FAR, (.5, .3), .5)
	c.glow((.5, .22), .30, COAL, .8)
	c.show(shot([thing('skull', turn=(0, 0, 22), jaw=0), thing('candle', (0, .02, .72), size=.44)], (0, 0, .36), 1.90, (0, 6), light=RACE, lamps=dict(key_=80)))
	c.flame((.5, .245), .19, .055, HELL, 1.0, 2, 0, 1)
	c.core((.5, .20), .03, '#ffd890', .9)
	c.lit_by((.5, .30), .24, '#ffa050', .8)


# ================================================================ what they find out
@icon('upgrades', 'blackhooks', RACE)
def blackhooks(c):
	"""A hook out of the coals, black, its point still hot"""
	c.depth(DEEP, FAR, (.5, .7), .5)
	c.flame((.5, 1.06), .42, .5, HELL, .9, 3, 0, 7)
	c.show(shot([thing('meathook', (.18, 0, .08), (0, 0, 0), 1.05, meat=False), thing('coals', (0, .1, -.62), wide=1.9)], (0, 0, .16), 1.70, (-10, 8), light=RACE, lamps=dict(low_=60, low=COAL)), lift=1.1)
	c.core((.28, .46), .03, '#ff8a30', .9)
	c.sparks((.3, .5), '#ffd090', 26, .4, .006, -90, 100)


@icon('upgrades', 'charredhide', RACE)
def charredhide(c):
	"""A coat burnt hard on whoever wears it"""
	c.depth(DEEP, '#58302a', (.4, .3), .5)
	c.show(shot(thing('plate_of', turn=(0, 0, -20), of='charred', bands='bone', belts=1), (0, -.2, .06), 1.62, (0, 6), light=RACE, lamps=dict(key_=140)), lift=1.15)
	c.smoke([(.4, .24), (.34, .10), (.44, -.05)], (.06, .14), '#6a5a56', .7, 3)
	c.motes(COAL, 18, .006, .9)


@icon('upgrades', 'slowrot', RACE)
def slowrot(c):
	"""A heart in a jar: it keeps"""
	c.depth(DEEP, '#4a4a34', (.5, .5), .5)
	c.glow((.5, .52), .28, '#a8b060', .55)
	c.show(shot(thing('jar'), (0, 0, .02), 1.72, (0, 6), light=RACE, lamps=dict(key_=100, rim='#c8d08a')))


@icon('upgrades', 'earlygrave', RACE)
def earlygrave(c):
	"""Dug shallow, so that they have it easier"""
	c.depth(DEEP, '#58403a', (.5, .35), .5)
	c.glow((.64, .24), .16, '#d8c8b0', .6)
	c.show(shot([thing('gravestone', (.12, .2, .0)), thing('shovel', (-.62, -.25, .30), (0, 14, 14), .82)], (-.06, 0, .30), 1.85, (0, 6), light=RACE, lamps=dict(key_=110)))
	c.smoke([(-.1, .94), (.5, .90), (1.1, .96)], .09, '#7a6a64', .6, 4)
