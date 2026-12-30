"""Mothveil: the court in the wood. Violet dark, ivory, silk, and the gold of one lamp"""
import numpy as np

from ideas import icon
from stage import file, gear, moved, shot, thing

DEEP, FAR, LAMP, IVORY, VIOLET, SICK = '#0a0716', '#46386c', '#ffcf80', '#efe4d4', '#b69aff', '#a8d060'
RACE = 'mothveil'
CREAM = dict(base='#d8ccd8', other='#a898b8', dark='#4a3a5c', edge='#fff8ff')


def ours(name, clip='Idle_A', at=0.0, turn=0, **more): return file(name, clip, at, turn=(0, 0, turn), people=RACE, **more)


def trunks(c, seed=1, many=6, much=.8):
	r = np.random.RandomState(seed)
	for _ in range(many):
		at, lean = r.uniform(0, 1), r.uniform(-.08, .08)
		c.line([(at, 1.05), (at + lean, -.05)], r.uniform(.014, .044), '#0b0716', much, 'lay')


# ================================================================ what the soldiers do
@icon('abilities', 'lamplight', RACE)
def lamplight(c):
	"""A hand held round a small flame, so the wind does not get it"""
	c.depth(DEEP, '#5a4a78', (.4, .45), .5)
	c.glow((.40, .36), .38, LAMP, .8)
	c.show(shot([thing('candle', (-.16, 0, -.10), size=1.05), thing('hand', (.10, -.50, -.60), (-6, -22, 40), 1.0, how='cup', of='pale', cuff='silk')], (0, 0, .10), 1.55, (0, 8), light=RACE, lamps=dict(key_=45)))
	c.flame((.395, .375), .24, .056, ('#c06a20', '#ffb040', '#ffe090', '#fffae0'), 1.0, 2, 0, 1)
	c.lit_by((.40, .34), .30, '#ffc060', .8)
	c.motes(LAMP, 14, .006, .8, 1, (.4, .4), .3)


@icon('abilities', 'wingdust', RACE)
def wingdust(c):
	"""A great moth at rest, and the dust that comes off it"""
	c.depth(DEEP, FAR, (.5, .3), .5)
	c.show(shot(thing('moth', turn=(0, 8, 0)), (0, 0, .04), 2.25, (0, -4), light=RACE, off=(0, .08), lamps=dict(key_=110)))
	c.smoke([(.30, .62), (.24, .82), (.34, 1.05)], (.10, .18), '#d8c070', .45, 3)
	c.smoke([(.70, .62), (.76, .82), (.66, 1.05)], (.10, .18), '#d8c070', .45, 5)
	c.motes('#ffe8a0', 90, .007, 1.0, 2, (.5, .78), .34)


@icon('abilities', 'sporeburst', RACE)
def sporeburst(c):
	"""A thing that grew, and is about to let go"""
	c.depth('#0a0914', '#48486a', (.5, .5), .5)
	c.glow((.5, .5), .34, SICK, .5)
	c.show(shot(thing('spore_ball'), (0, 0, -.12), 1.95, (0, 8), light=RACE, lamps=dict(key_=110)))
	for a, b in (((.44, .30), (.30, .04)), ((.60, .32), (.78, .10)), ((.30, .48), (.04, .40))): c.smoke([a, ((a[0] + b[0]) / 2 + .03, (a[1] + b[1]) / 2), b], (.03, .11), '#c8d878', .7, int(b[0] * 9))
	c.motes('#e0ff90', 50, .007, .9, 2)


@icon('abilities', 'thornvenom', RACE)
def thornvenom(c):
	"""A thorn, and the drop at its end"""
	c.depth(DEEP, '#4c4470', (.5, .4), .5)
	c.show(shot(thing('thorns', turn=(0, 10, 0)), (0, 0, .08), 1.75, (0, 4), light=RACE, lamps=dict(key_=120)))
	c.rim(VIOLET, .7)
	for x, y, long in ((.27, .75, .13), (.52, .64, .20), (.76, .52, .12)):
		c.line([(x, y - .05), (x, y + long * .6)], .012, '#8cc040', 1.0, 'lay', (.7, 0))
		c.core((x, y + long * .7), .020, SICK, .8)
	c.drops((.52, .86), '#8cc040', 10, .16, .014, 90, 60, 1, .3, '#f4ffd0')


@icon('abilities', 'lullaby', RACE)
def lullaby(c):
	"""The spindle turns, and whoever watches it turn is asleep"""
	c.depth(DEEP, '#5a4a8c', (.5, .4), .5)
	c.glow((.5, .48), .34, '#d8c8ff', .5)
	for i in range(4): c.ring((.5, .82 - i * .16), .80 - i * .10, '#e8dcff', .7, .18, .009, 4, .7, i, i * .23, .6)
	c.show(shot(gear('dream_spindle', turn=(0, 14, 0), people=RACE), 'middle', 1.30, (0, 4), light=RACE, lamps=dict(key_=150)), lift=1.3)
	for i in (0, 2): c.ring((.5, .82 - i * .16), .80 - i * .10, '#ffffff', .75, .18, .008, 4, .5, i, i * .23 + .5, .4)
	c.motes('#fff0d0', 24, .007, .9)


@icon('abilities', 'nightfall', RACE)
def nightfall(c):
	"""The stag stands before the moon, and is hardly there any more"""
	c.depth('#0a0716', '#6a58a0', (.52, .40), .55)
	c.core((.52, .34), .26, '#dccaff', .85)
	c.show(shot(ours('gloomstag'), 'look', ('looksize', 1.15), (-24, 0), light=RACE, off=(-.02, .12), lamps=dict(key_=130)), lift=1.2)
	c.rim('#f0e4ff', 1.0)
	c.smoke([(-.1, 1.0), (.5, .94), (1.1, 1.0)], .15, '#0c0818', 1.0, 2, dark=True)
	c.motes('#e8d8ff', 24, .006, .8)


# ================================================================ Palewing
@icon('abilities', 'moonfall', RACE)
def moonfall(c):
	"""Moonlight that comes down like blades"""
	c.depth(DEEP, '#5a4a92', (.5, .1), .6)
	c.core((.5, .04), .16, '#e0d4ff', .8)
	for x, y, wide in ((.14, .70, .05), (.32, .86, .07), (.52, .95, .09), (.72, .84, .07), (.88, .68, .05)):
		c.beam((.5 + (x - .5) * .5, -.05), (x, y), (.012, wide), '#d8ccff', .85, .9)
		c.splash((x, y), wide * 2.6, '#cfc0f8', int(x * 30), 9, .7, '#ffffff', .4)
	c.show(shot(ours('palewing', 'Melee_2H_Attack_Spin', .3), 'middle', -1.55, (0, 6), light=RACE, off=(0, -.06), lamps=dict(key=VIOLET)), haze=('#1a1030', .5), glow='#e8dcff')
	c.rim('#ffffff', 1.0)
	c.motes('#ffffff', 30, .006, .9)


@icon('abilities', 'moonwell', RACE)
def moonwell(c):
	"""A pool of light between the roots"""
	c.depth(DEEP, FAR, (.5, .3), .5)
	trunks(c, 7, 6)
	c.show(shot([thing('ground', (0, 0, -.10), of='mud', base='#2c2440', other='#1a142c', wet=0, rough=.14), thing('mushrooms', (-.72, .1, .0), size=.55, many=4), thing('mushrooms', (.74, .05, .0), (0, 0, 60), .60, many=5)], (0, 0, .22), 1.95, (0, 22), light=RACE, lamps=dict(key_=50)))
	c.glow((.5, .66), .30, '#e8dcff', .9, .10)
	for wide in (.52, .36, .20): c.ring((.5, .66), wide, '#f4ecff', .9, wide * .36, .016, 0, .4, 2)
	c.beam((.5, .66), (.5, -.05), (.16, .05), '#d0bcff', .55, .3)
	c.motes('#fff4d8', 34, .007, .9, 3, (.5, .45), .26)


@icon('abilities', 'moonrise', RACE)
def moonrise(c):
	"""She stands before the moon, and while it is up nobody dies"""
	c.depth(DEEP, '#6a58a4', (.5, .44), .5)
	c.core((.5, .44), .30, '#e4d8ff', .75)
	c.show(shot(ours('palewing', 'Ultimate', .5), 'middle', -1.08, (0, 4), light=RACE, off=(0, -.02), lamps=dict(key_=50)), haze=('#22163e', .35), air=0)
	c.rim('#ffffff', 1.0)
	c.rays((.5, .44), '#f0e8ff', 13, .9, .3, 3, hole=.34)
	c.motes('#ffffff', 26, .007, .9)


# ================================================================ Silkreaver
@icon('abilities', 'webline', RACE)
def webline(c):
	"""Whoever her line has hold of comes along"""
	c.depth(DEEP, FAR, (.3, .3), .5)
	c.web((.16, .14), .95, '#cfc4ec', .6, 11, 9, 2)
	c.streaks((.5, .5), 45, '#f0e8ff', 14, .6, .5, .6, 3)
	c.show(shot(file('gustcleaver', 'Hit_A', .45, turn=(0, 28, -40)), 'middle', -1.05, (0, 0), light=RACE, off=(.10, -.10), lamps=dict(key_=110)), lift=1.15)
	c.rim('#ffffff', .6)
	for x, y in ((.52, .52), (.55, .57), (.58, .62)): c.line([(x - .10, y + .07), (x, y + .02), (x + .10, y - .07)], .012, '#f4ecff', 1.0, 'lay')
	for k in (0, .02): c.line([(-.03, -.03 + k), (.26, .28 + k), (.52, .52 + k)], .009, '#ffffff', 1.0)


@icon('abilities', 'cocoon', RACE)
def cocoon(c):
	"""Somebody hangs in the silk, and pushes at it from inside"""
	c.depth('#0e0a1c', '#4a3a78', (.58, .36), .5)
	c.glow((.56, .40), .26, '#d8c8ff', .6)
	c.web((.60, .30), .75, '#d8ccf4', .5, 13, 9, 2)
	c.show(shot(thing('cocooned', turn=(0, 7, 14)), (0, 0, .12), 2.05, (8, 0), light=RACE, lamps=dict(key_=110)))
	c.rim('#cbb8ff', .7)
	c.motes('#ffe0a0', 22, .006, .7)


@icon('abilities', 'redthread', RACE)
def redthread(c):
	"""Red thread through everything, all of it one thread"""
	c.depth('#0c0610', '#4c2c4c', (.5, .5), .5)
	r = np.random.RandomState(8)
	ends = [(r.uniform(-.05, 1.05), -.05 if i % 2 else 1.05) for i in range(12)]
	for a, b in zip(ends, ends[1:]): c.line([a, b], .005, '#ff2a3a', .9, curved=False)
	hooks = [gear('spindle_hook', (-.16, 0, 0), (0, 38, 0), people=RACE), gear('spindle_hook', (.16, .1, 0), (0, -38, 0), people=RACE)]
	c.show(shot(hooks, (0, 0, .16), .92, (0, 4), light=RACE, lamps=dict(rim='#ff5a6a', key_=140)), lift=1.25)
	for a, b in zip(ends[1::3], ends[2::3]): c.line([a, b], .007, '#ff3a48', 1.0, curved=False)
	c.core((.5, .5), .03, '#ff5a6a', .9)
	c.drops((.5, .5), '#a01020', 20, .4, .014, 90, 180, 2, .1, '#ffb0b8')


# ================================================================ Duskregent
@icon('abilities', 'mirrorcourt', RACE)
def mirrorcourt(c):
	"""Three of him, and two are glass"""
	c.depth(DEEP, '#54468a', (.5, .4), .5)
	face = shot(ours('duskregent'), 'look', ('looksize', 1.45), (-14, 2), light=RACE, lamps=dict(key_=120))
	c.show(moved(face, -.28, .03), haze=('#a898e0', .55), much=.72, shadow=.1)
	c.show(moved(face, .29, .03), haze=('#a898e0', .55), much=.72, shadow=.1)
	for x in (.03, .31, .69, .97): c.line([(x, .0), (x + .02, 1.0)], .005, '#f0e8ff', .7, curved=False)
	c.show(face)
	c.rim('#e0d0ff', .6)


@icon('abilities', 'enthrall', RACE)
def enthrall(c):
	"""Whoever hangs on these threads thinks they are flying"""
	c.depth(DEEP, '#5a4a86', (.5, .6), .5)
	c.glow((.5, .68), .26, LAMP, .5)
	for x, y in ((.42, .60), (.47, .50), (.54, .50), (.60, .62)): c.line([(.5 + (x - .5) * 1.6, .30), (x, y)], .004, '#fff4d8', .9)
	c.show(shot(file('gustcleaver', 'Cheer', .3, turn=(0, 0, 14)), 'middle', -2.0, (0, 0), light=RACE, off=(.01, -.20)))
	c.show(moved(shot(thing('hand', turn=(0, 172, 0), how='claw', of='pale', cuff='silk', bony=.5), 'palm', 1.75, (0, 0), light=RACE), 0, -.32))
	c.motes(LAMP, 18, .006, .8)


@icon('abilities', 'eclipse', RACE)
def eclipse(c):
	"""The light goes out"""
	c.depth('#040308', '#4a3a6c', (.5, .42), .5)
	c.rays((.5, .42), '#e8d0ff', 21, .95, .8, 5, hole=.24)
	c.ring((.5, .42), .58, '#fff0d8', 1.0, None, .022, 0, .15, 3)
	c.glow((.5, .42), .36, '#b090f0', .6)
	far = np.hypot(c.x - .5, c.y - .42)
	c.lay('#030206', np.clip((.275 - far) * 60, 0, 1))
	c.core((.69, .22), .04, '#ffe8c0', 1.0)
	c.show(shot([thing('tree', (-.95, 0, -.4), size=.8), thing('tree', (.95, 0, -.5), (0, 0, 90), .8)], (0, 0, .55), 2.6, (0, 0), light=RACE), haze=('#07040c', .92), shadow=0, air=0, edge=0)


# ================================================================ of their court
@icon('abilities', 'needlehush', RACE)
def needlehush(c):
	"""A tree like the others, if one does not look for its eyes"""
	c.depth(DEEP, '#3c305e', (.5, .4), .5)
	trunks(c, 3, 9, .7)
	c.show(shot(file('watchingtree', people=RACE), 'middle', -.80, (18, 4), light=RACE, lamps=dict(key_=45)), haze=('#1c1434', .25))
	for x, y, big in ((.14, .42, .012), (.20, .42, .012), (.82, .56, .010), (.87, .56, .010)): c.core((x, y), big, LAMP, .9)
	c.smoke([(-.1, .94), (.5, .88), (1.1, .96)], .12, '#4c3e78', .7, 2)


@icon('abilities', 'veillight', RACE)
def veillight(c):
	"""A lamp with a cloth over it: it lights nothing, and that is what it is for"""
	c.depth(DEEP, '#3e3260', (.5, .5), .5)
	c.glow((.5, .56), .28, '#c8a8ff', .55)
	c.show(shot(thing('lantern', of='bronze', glow='#e0c0ff', strength=5, wrapped=True), (0, 0, .06), 1.80, (12, 4), light=RACE, lamps=dict(key_=80)))
	c.smoke([(-.1, .84), (.5, .78), (1.1, .88)], .16, '#2a2048', .9, 4)
	c.motes('#d8c0ff', 16, .006, .7)


# ================================================================ what is on them
@icon('buffs', 'veiled', RACE)
def veiled(c):
	"""Somebody stands there. Perhaps"""
	c.depth(DEEP, '#4a3c72', (.5, .4), .5)
	trunks(c, 9, 5, .6)
	c.show(shot(thing('bust', tone=dict(base='#8a78b8', other='#5c4c88', edge='#e8dcff')), (0, 0, -.06), 1.75, (-12, 2), light=RACE, lamps=dict(key_=60, rim_=330)), much=.55, haze=('#7a68a8', .3), shadow=0)
	c.rim('#f0e4ff', 1.0)
	for x in (.455, .555): c.core((x, .385), .013, '#e8d8ff', .9)
	c.motes('#f0e4ff', 40, .006, .9)


@icon('buffs', 'warmed', RACE)
def warmed(c):
	"""A small light in two hands"""
	c.depth(DEEP, '#5c4668', (.5, .5), .5)
	c.glow((.5, .44), .40, LAMP, .75)
	c.show(shot([thing('hand', (-.24, 0, -.45), (-24, 22, -14), 1.0, how='cup', of='pale', right=-1), thing('hand', (.24, 0, -.45), (-24, -22, 14), 1.0, how='cup', of='pale')], (0, 0, .06), 1.85, (0, 16), light=RACE, lamps=dict(key_=30)))
	c.lit_by((.5, .46), .34, '#ffc060', 1.0)
	c.core((.5, .42), .065, LAMP, 1.0)
	c.motes('#ffe8b0', 24, .007, .9, 2, (.5, .4), .3)


@icon('buffs', 'drowsy', RACE)
def drowsy(c):
	"""An eye that will not stay open"""
	c.depth('#0a0812', '#3c3450', (.5, .5), .5)
	c.show(shot(thing('eye', iris='#7a6a9a', skin='pale', lids=.24, veins=2.2, tone=dict(base='#9a88a0', other='#6a587c')), (0, 0, 0), 1.85, (4, 0), 7, light=RACE, lamps=dict(key_=60, low_=40, low='#7a8a4a')))
	c.smoke([(-.1, .16), (.5, .24), (1.1, .10)], .16, '#3a2e58', .8, 3)
	c.motes('#e0c878', 60, .007, .9, 2, (.5, .4), .5)


@icon('buffs', 'spored', RACE)
def spored(c):
	"""What was thrown at them grows on them"""
	c.depth('#0a0910', '#4a4c58', (.5, .4), .5)
	c.show(shot([thing('arm', turn=(0, 10, 0), of='dead', tone=dict(base='#8a8478', other='#5c6048')), thing('mushrooms', (-.20, -.10, .24), (-8, 8, 0), .62), thing('mushrooms', (.42, -.12, .10), (10, 30, 40), .42, many=4)], (0, 0, .24), 1.70, (0, 6), light=RACE, lamps=dict(key_=90, low_=60, low='#8aa040')))
	c.motes('#d8f090', 40, .006, .9, 2, (.5, .4), .45)
	c.glow((.5, 1.0), .5, '#7a9030', .35, .2)


@icon('buffs', 'venom', RACE)
def venom(c):
	"""A hand, and the green that goes up its veins"""
	c.depth('#090a0e', '#3c4438', (.5, .6), .5)
	c.show(shot(thing('hand', turn=(0, -8, 0), how='claw', of='dead', tone=dict(base='#94908a', other='#6c6474')), 'palm', 1.40, (0, 6), light=RACE, lamps=dict(key_=80, low_=70, low='#8ac040')))
	for i, line in enumerate((((.50, 1.02), (.47, .78), (.40, .60), (.36, .36)), ((.52, 1.0), (.53, .74), (.52, .52), (.50, .28)), ((.53, 1.0), (.58, .76), (.63, .58), (.66, .40)), ((.50, .9), (.40, .74), (.28, .60)))):
		c.line(line, .013, '#2a4a10', .9, 'lay', (0, .6))
		c.line(line, .006, '#b8ff50', 1.0, 'light', (0, .6))
	c.drops((.5, .62), '#6a9a28', 12, .28, .013, 90, 90, 2, .3, '#f0ffc0')


@icon('buffs', 'asleep', RACE)
def asleep(c):
	"""A face laid down, and a moth on its eyes"""
	c.depth('#080612', '#4a3e74', (.5, .5), .5)
	c.show(shot(thing('mask', turn=(-8, 24, 0), of='pale', mouth=.0, cracked=False, tone=dict(base='#c4bcd0', other='#8a7ea4')), (0, -.1, -.05), 1.45, (0, 0), light=RACE, lamps=dict(key_=70, key='#d0c0f4')))
	c.show(moved(shot(thing('moth', turn=(-10, 24, 0)), (0, 0, .04), 3.5, (0, 0), light=RACE, lamps=dict(key_=130)), .03, -.10), air=0, shadow=.6)
	c.motes('#e8d8ff', 22, .006, .8)


@icon('buffs', 'moonlit', RACE)
def moonlit(c):
	"""The moon stands behind a soldier's head like a crown: not tonight"""
	c.depth(DEEP, '#5a4a8c', (.5, .42), .5)
	c.lay('#ece2ff', np.clip((.40 - np.hypot(c.x - .5, c.y - .44)) * 40, 0, 1) * (.72 + .28 * np.clip(1 - np.hypot(c.x - .38, c.y - .32) * 2, 0, 1)))
	c.glow((.5, .44), .46, '#b8a0f0', .5)
	c.show(shot(thing('helmet', turn=(0, 0, 12), of='iron'), (0, 0, .0), 1.95, (0, 4), light=RACE, off=(0, -.05), lamps=dict(key_=90)), air=0)
	c.motes('#ffffff', 22, .007, .9)


@icon('buffs', 'cocooned', RACE)
def cocooned(c):
	"""A hand that does not come free"""
	c.depth('#0a0814', '#3c3256', (.5, .5), .5)
	c.web((.46, .44), .85, '#c8bce8', .55, 15, 11, 4, .003)
	c.show(shot(thing('hand', turn=(-10, 20, 0), how='reach', of='dead'), 'palm', 1.35, (0, 4), light=RACE, lamps=dict(key_=70, low_=40, low='#7a5a8a')))
	r = np.random.RandomState(2)
	for i in range(15):
		y = r.uniform(.22, .86)
		c.line([(-.05, y + r.uniform(-.3, .3)), (.40, y), (.62, y + r.uniform(-.05, .05)), (1.05, y + r.uniform(-.3, .3))], r.uniform(.003, .010), '#e8e0f8', r.uniform(.5, .95), 'lay')


@icon('buffs', 'threading', RACE)
def threading(c):
	"""She is here, and here, and here"""
	c.depth('#0c0610', '#583458', (.5, .4), .5)
	face = shot(ours('silkreaver'), 'look', ('looksize', 1.15), (16, 2), light=RACE, lamps=dict(rim='#ff6a7a', key_=110))
	c.show(moved(face, -.30, .02), haze=('#b83a50', .55), much=.45, shadow=0, air=0)
	c.show(moved(face, -.15, .01), haze=('#b83a50', .35), much=.65, shadow=0, air=0)
	c.show(moved(face, .06, 0), air=.2)
	c.line([(-.05, .72), (.3, .62), (.7, .78), (1.05, .60)], .007, '#ff3a48', 1.0)
	c.streaks((.3, .5), 0, '#ff8a98', 12, .8, .5, .5, 2)


@icon('buffs', 'cutting', RACE)
def cutting(c):
	"""Ten thin cuts, before it hurts"""
	c.depth('#0c0508', '#4a2230', (.5, .5), .5)
	c.show(shot(thing('plate_of', of='leather', bands='rust', belts=1), (0, -.2, .02), 1.55, (10, 4), light=RACE, lamps=dict(rim='#ff6a6a', other='#c22a3a', key_=80)))
	for i, (a, b) in enumerate((((.22, .26), (.74, .44)), ((.80, .28), (.28, .60)), ((.30, .74), (.82, .62)), ((.40, .20), (.60, .84)))):
		middle = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - .02)
		c.line([a, middle, b], .026, '#5a0610', 1.0, 'lay', (.8, .8))
		c.line([a, middle, b], .012, '#ff3a48', 1.0, 'light', (.8, .8))
		c.drops(middle, '#a00c18', 9, .2, .012, 90, 50, i, .3, '#ffb0b8')


@icon('buffs', 'terrified', RACE)
def terrified(c):
	"""A face that has seen it"""
	c.depth('#060a08', '#3c4a44', (.5, .5), .5)
	c.show(shot(thing('mask', turn=(-6, 0, 10), of='pale', mouth=.115, tone=dict(base='#b0b4a4', other='#7c8478')), (0, -.1, -.03), 1.40, (0, -4), 6, light=RACE, lamps=dict(key_=40, low_=150, low='#a8c890', rim='#7a9a8a')))
	for at in ('left', 'right'): c.core(at, .014, '#f4ffe8', 1.0)
	for x in (.06, .94): c.smoke([(x, 1.0), (x + (.5 - x) * .1, .5), (x, .0)], .15, '#05080a', 1.0, int(x * 9), .14, (.1, .1), True)


@icon('buffs', 'benighted', RACE)
def benighted(c):
	"""A flame just put out"""
	c.depth('#040308', '#2c2444', (.5, .5), .45)
	c.show(shot(thing('candle', (0, 0, -.25)), (0, 0, .10), 1.35, (0, 8), light=RACE, lamps=dict(key='#8a7ac0', key_=60, rim_=150)))
	c.core((.5, .475), .012, '#ff6a30', 1.0)
	c.smoke([(.5, .46), (.42, .28), (.56, .12), (.46, -.05)], (.02, .13), '#a898c8', .8, 3)
	c.smoke([(-.1, .9), (.5, .95), (1.1, .88)], .14, '#040306', 1.0, 5, dark=True)


@icon('buffs', 'hushed', RACE)
def hushed(c):
	"""Between the trunks, two eyes that do not blink"""
	c.depth('#06040e', '#3e3264', (.5, .45), .5)
	c.show(shot([thing('tree', (-.42, 0, 0), (0, 4, 0), 1.0), thing('tree', (.62, .3, 0), (0, -6, 120), 1.05)], (0, 0, -.10), 1.55, (0, 2), light=RACE, lamps=dict(key_=50)), haze=('#1a1230', .25))
	for x in (.50, .62): c.glow((x, .44), .05, LAMP, .6).core((x, .44), .022, LAMP, 1.0).line([(x, .41), (x, .47)], .008, '#140a04', 1.0, 'lay')
	c.motes('#d8c8ff', 14, .006, .6)


@icon('buffs', 'faded', RACE)
def faded(c):
	"""A house one can see the trees through"""
	c.depth(DEEP, '#5a4c84', (.5, .4), .5)
	trunks(c, 5, 6, .8)
	c.glow((.5, .5), .38, '#e0d0ff', .4)
	c.show(shot(file('silkhollow', people=RACE), 'middle', -1.30, (30, 14), light=RACE, lamps=dict(rim_=330, key_=140)), much=.72, haze=('#c8baf0', .35), shadow=0)
	c.rim('#ffffff', 1.0)
	c.smoke([(-.1, .92), (.5, .88), (1.1, .94)], .12, '#8878b4', .7, 2)


# ================================================================ what they find out
@icon('upgrades', 'wormwood', RACE)
def wormwood(c):
	"""Bitter leaves, ground by hand"""
	c.depth(DEEP, '#4a4468', (.5, .4), .5)
	c.show(shot(thing('mortar'), (.02, 0, .16), 1.75, (-6, 18), light=RACE, lamps=dict(key_=120)))
	c.smoke([(.52, .52), (.60, .30), (.50, .04)], (.05, .12), '#a8c878', .5, 3)
	c.motes(SICK, 14, .006, .8)


@icon('upgrades', 'tightweave', RACE)
def tightweave(c):
	"""Silk on the loom, so close that nothing goes through"""
	c.depth(DEEP, '#5a4a7c', (.5, .4), .5)
	c.show(shot(thing('loom', turn=(0, 6, -16)), (0, 0, 0), 1.72, (0, 6), light=RACE, lamps=dict(key=LAMP, key_=110)))
	c.lit_by((.34, .62), .2, '#fff0d0', .35)


@icon('upgrades', 'softstep', RACE)
def softstep(c):
	"""A shoe that no leaf hears"""
	c.depth(DEEP, '#5a4a80', (.5, .4), .5)
	c.show(shot([thing('shoe', (0, 0, .03), (0, 0, -14)), thing('ground', (0, 0, -.06), of='hide', base='#3c3458', other='#241e3a', rough=.10)], (-.10, 0, .22), 1.28, (0, 14), light=RACE, lamps=dict(key_=130)))
	c.rim('#e8dcff', .6)
	c.motes('#fff0d0', 16, .006, .7)


@icon('upgrades', 'moonsilk', RACE)
def moonsilk(c):
	"""A bobbin of it, and it has its light from itself"""
	c.depth(DEEP, '#54468a', (.5, .4), .5)
	c.glow((.46, .48), .34, '#d8ccff', .7)
	c.show(shot(thing('spool', turn=(0, 20, 0)), (.08, 0, 0), 1.65, (0, 12), light=RACE, lamps=dict(key='#e0d4ff', key_=130)), glow='#d8ccff')
	c.rays((.38, .32), '#ffffff', 4, .24, .8, 1, .5, .004, .5)
	c.motes('#ffffff', 18, .006, .9)
