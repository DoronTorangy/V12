"""What is on somebody and is not of one ability: good things lit from within, bad ones sick and lit from below"""
import math

from helps import DARK, lies
from ideas import icon
from stage import file, framed, gear, shot, thing

SPARK = '#a8c8ff'


def on(name): return icon('buffs', name, 'match')


# ================================================================ bad
@on('rooted')
def rooted(c):
	"""The ground has his foot"""
	c.depth('#060804', '#4a6a1c', (.5, .6), .6)
	c.show(shot([thing('boot', mud=False), thing('thorns', (0, -.05, .10), (70, 0, 0), .62, drip=False), thing('thorns', (0, .05, .42), (74, 20, 40), .50, drip=False)], (-.02, 0, .36), 1.35, (-24, 10), lamps=dict(key_=120, low_=90, low='#b0e040')), lift=1.5)


@on('slowed')
def slowed(c):
	"""As fast as what lives in this"""
	c.depth('#05080c', '#3a5a7a', (.5, .6), .6)
	c.smoke([(-.05, .90), (.5, .86), (1.05, .90)], .10, '#8ab4c8', .9, 2)
	lies(c, thing('whorl'), (-12, 6), .92, at=(.5, .48), lift=1.4, low_=80, low='#6aa0e0')


@on('marked')
def marked(c):
	"""The storm knows where he stands"""
	c.depth('#06060e', '#4a4a9a', (.5, .4), .6)
	c.ring((.5, .66), .84, '#b8c4ff', 1.0, .36, .026, 0, .1, 2)
	c.ring((.5, .66), .48, '#b8c4ff', .9, .20, .020, 0, .1, 2)
	c.bolt([(.62, -.05), (.44, .30), (.5, .66)], SPARK, .024, 1.0, 3, 4, .2)
	c.core((.5, .66), .08, '#a8b8ff', 1.0)


@on('wounded')
def wounded(c):
	"""It does not close"""
	c.depth('#060a04', '#5a6a1c', (.5, .5), .6)
	lies(c, thing('heart', tone=dict(base='#6a4a3a', other='#3a2a24', edge='#c8b08a')), (-10, 4), .90, lift=1.3, low_=90, low='#a0d030')
	c.swing([(.24, .26), (.50, .52), (.80, .80)], .07, '#d8ff60', 1.0, .9, 2)
	c.drops((.6, .74), '#8ab01c', 16, .3, .022, 90, 60, 3, .3, '#f0ffa0')


@on('bearing')
def bearing(c):
	"""Everybody sees who has it"""
	c.depth('#0c0a06', '#a89050', (.5, .4), .6)
	c.rays((.5, .42), '#fff4c8', 15, .9, .8, 2, hole=.05)
	lies(c, thing('bone'), (0, 4), 1.05, roll=35, at=(.5, .46), lift=1.5, glow='#fff0b0')
	lies(c, thing('hand', how='fist', of='flesh', cuff='leather', tone=dict(base='#a87858')), (0, 4), .58, at=(.5, .74), lift=1.5)


@on('lamped')
def lamped(c):
	"""One hand is full"""
	c.depth('#0a0804', '#a8701c', (.5, .6), .6)
	c.show(shot(thing('lantern', of='iron', glow='#ffd078', strength=12), (0, 0, .05), 1.75, (10, 4), off=(0, -.14), lamps=dict(key_=110)), lift=1.4)
	lies(c, thing('hand', how='fist', of='flesh', cuff='leather', turn=(0, 180, 0), tone=dict(base='#a87858')), (0, 4), .44, at=(.5, .17), lift=1.5)
	c.core((.5, .68), .09, '#ffd080', 1.0)


@on('shroud.spent')
def shroud_spent(c):
	"""It stopped one, and lies there"""
	c.depth('#08080a', '#44444e', (.5, .6), .6)
	lies(c, thing('moth', colour='#9a94a0', other='#55505e', up=-26), (10, 8), .84, roll=158, at=(.5, .56), lift=1.1)
	c.smoke([(-.05, .92), (.5, .88), (1.05, .94)], .09, '#7a7884', .8, 2)


# ================================================================ good
@on('grown')
def grown(c):
	"""There is more of him"""
	c.depth(DARK, '#9a4a1c', (.5, .5), .6)
	c.rays((.5, .5), '#ffc080', 13, .9, .6, 3)
	lies(c, thing('hand', how='fist', of='flesh', cuff='leather', turn=(0, 180, 0), wrist=.2, tone=dict(base='#b07050')), (0, 6), 1.10, roll=180, at=(.5, .36), lift=1.5)


@on('unmoved')
def unmoved(c):
	"""A rock has been here longer"""
	c.depth(DARK, '#8a7a4a', (.5, .5), .6)
	c.glow((.5, .5), .46, '#ffe090', .8)
	lies(c, [thing('crystals', (0, 0, -.25), of='stone', many=7, wide=.55, tall=1.1, seed=3, cracks=1.2), thing('ground', (0, 0, -.28), of='mud', wide=2.0, deep=1.3, wet=0)], (0, 10), 1.75, at=(.5, .44), lift=1.4)
	c.ring((.5, .46), .44, '#ffe8a0', 1.0, None, .022, 0, .1, 2)


@on('outward')
def outward(c):
	"""The gate is behind him, the road before him"""
	c.depth('#0a0a06', '#c8a040', (.5, .4), .6)
	c.rays((.5, .44), '#fff0b0', 15, .9, .8, 4)
	lies(c, thing('worn_boot', wing=None), (-22, 10), .72, at=(.54, .5), lift=1.5)
	c.streaks((.2, .5), 180, '#fff4c8', 24, .6, .6, 1.0, 2, .006)


@on('lamplight')
def lamplight(c):
	"""The blue lamp, and it is his"""
	c.depth('#040814', '#2450c0', (.5, .5), .6)
	c.rays((.5, .56), '#b0d0ff', 15, .9, .8, 2)
	c.show(shot(thing('lantern', of='iron', glow='#6ab0ff', strength=12), (0, 0, .02), 1.5, (10, 4), lamps=dict(key='#c0d8ff', key_=120)), lift=1.5)
	c.core((.5, .56), .09, '#80b8ff', 1.0)


@on('marrow')
def marrow(c):
	"""What was in the bone burns red"""
	c.depth('#0e0202', '#a01c10', (.5, .6), .6)
	c.flame((.5, 1.0), .95, .34, ('#3a0404', '#c81c10', '#ff6a40', '#ffe0b0'), 1.0, 3)
	lies(c, thing('bone', tone=dict(base='#d8a890', other='#a04a3a')), (0, 4), .98, roll=-38, lift=1.5)


@on('bone.salt')
def bone_salt(c):
	"""The bone the sea had"""
	c.depth('#020a0c', '#1c7a80', (.5, .5), .6)
	lies(c, [thing('bone', turn=(0, -34, 0)), *[thing('crystals', (x, -.12, z), (0, a, 0), .42, of='shell', seed=k, cracks=0, base='#a0f0f0', other='#4aa0a8', edge='#ffffff') for k, (x, z, a) in enumerate(((-.42, .55, -40), (.05, -.05, 10), (.42, -.62, 60)))]], (0, 4), .98, lift=1.5, glow='#60e0e0')


@on('bone.storm')
def bone_storm(c):
	"""The bone the sky had"""
	c.depth('#0a0a04', '#a8901c', (.5, .5), .6)
	lies(c, thing('bone'), (0, 4), .98, roll=-34, lift=1.5, glow='#ffe060')
	for k, line in enumerate((((.16, .10), (.40, .34), (.20, .62)), ((.62, .30), (.88, .48), (.74, .92)))): c.bolt(line, '#fff080', .016, 1.0, k + 2, 3, .2, .2)


@on('bone.dusk')
def bone_dusk(c):
	"""The bone the night had"""
	c.depth('#06040e', '#5a30b0', (.5, .5), .6)
	lies(c, thing('sign_moon'), (0, 0), .90, light='mothveil', lift=1.3, glow='#b090ff')
	lies(c, thing('bone'), (0, 4), .98, roll=-34, light='mothveil', lift=1.5)
	c.motes('#e0d0ff', 30, .010, 1.0, 2)


@on('inside')
def inside(c):
	"""Nobody comes out, and nobody in"""
	c.depth('#0c0402', '#a03a10', (.5, .7), .6)
	c.flame((.5, 1.05), .95, .40, much=1.0, seed=2)
	lies(c, thing('bars'), (0, 2), 1.06, light='coldforge', lift=1.6)


@on('left')
def left(c):
	"""A flower where somebody stayed behind"""
	c.depth('#06080c', '#5a7aa0', (.5, .4), .6)
	c.rays((.5, .40), '#e8f4ff', 13, .9, .7, 2)
	lies(c, thing('gravestone', cracked=False, sign=True), (0, 6), .92, at=(.5, .54), lift=1.4, glow='#c0e0ff')


@on('loading')
def loading(c):
	"""Empty. A moment"""
	c.depth(DARK, '#54565a', (.5, .5), .6)
	lies(c, thing('shells'), (0, 4), .62, lift=1.2)
	c.ring((.5, .5), .43, '#e8e0d0', 1.0, None, .034, 0, .05, 2, -.25, .68)
