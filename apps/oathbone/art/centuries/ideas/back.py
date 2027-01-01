"""What those do who shoot, who bend the air and who help: the middle, the far line, and who stands behind them"""
import math

from helps import DARK, lies
from ideas import icon
from stage import file, framed, gear, moved, shot, thing

SPARK, FIRE, WATER, GLASS = '#a8c8ff', '#ff8a2a', '#1c5a6a', '#4a3a88'


def does(name): return icon('abilities', name, 'heroes')


# ================================================================ Torrun
@does('anothername')
def anothername(c):
	"""The post with the names: one more is cut into it"""
	c.depth(DARK, '#4a5a78', (.5, .4), .6)
	lies(c, gear('tally_post', people='windhollow'), (-10, 4), 1.25, at=(.5, .60), light='windhollow', lift=1.5)
	c.bolt([(.86, -.02), (.66, .18), (.54, .36)], SPARK, .014, 1.0, 2, 3, .2)
	c.core((.53, .38), .05, '#a8ccff', 1.0)


@does('headwind')
def headwind(c):
	"""Arrows that turn round"""
	c.depth(DARK, '#5a7480', (.6, .5), .6)
	for k, x in enumerate((.44, .58, .72, .86)): c.swing([(x + .10, 1.05), (x - .10, .70), (x + .04, .34), (x - .08, -.05)], .14, '#dcecf0', .75, .6, k, .2)
	arrows = [thing('arrow', (x, 0, z), (0, a, 0), .62, feather='#a83a24') for x, z, a in ((-.50, .44, 62), (-.40, .0, 128), (-.56, -.46, 84))]
	c.show(shot(arrows, (.02, 0, 0), 2.0, (0, 4), light='windhollow', lamps=dict(key_=150)), lift=1.5)


# ================================================================ Vaela
@does('wedbelow')
def wedbelow(c):
	"""A ring, and who put it on"""
	c.depth('#030a0c', WATER, (.5, .5), .6)
	lies(c, [thing('hand', how='open', of='dead', tone=dict(base='#5a9a94', other='#2c5a60', edge='#c8fff0')), thing('links', (.055, -.02, .33), (62, 0, 0), .17, many=1)], (0, 4), 1.05, at=(.5, .56), light='brinehold', lift=1.4)
	c.rays((.56, .34), '#ffe08a', 9, .4, .9, 3, hole=.04)
	c.core((.56, .34), .035, '#ffd870', 1.0)


@does('blackwater')
def blackwater(c):
	"""A spear of it"""
	c.depth('#04080c', '#2a7a88', (.4, .5), .6)
	c.smoke([(1.05, .98), (.66, .66), (.30, .34), (.10, .12)], (.20, .035), '#05070c', 1.0, 3, .1, (.05, .02), lit='#5ad8e8')
	c.swing([(1.05, .90), (.62, .52), (.10, .10)], .05, '#8af0ff', .9, .9, 2)
	c.swing([(.95, 1.05), (.52, .62), (.10, .12)], .04, '#5ac8e0', .8, .9, 3)
	c.splash((.16, .16), .26, '#0c1a24', 4, 11, 1.0, '#a0f4ff')
	c.drops((.3, .32), '#0c1a24', 40, .5, .018, 135, 130, 3, .1, '#a0f0ff')


# ================================================================ Fusewick
@does('shortfuse')
def shortfuse(c):
	"""A small one, and not much cord left"""
	c.depth('#0c0604', '#a0502a', (.5, .4), .6)
	lies(c, thing('ball', of='iron', size=.5, base='#3a3634', rough=.3), (0, 6), .66, at=(.46, .62), light='coldforge', lift=1.7)
	c.line([(.56, .34), (.62, .22), (.74, .20)], .030, '#d8b070', 1.0, 'lay')
	c.core((.76, .20), .075, '#ffc860', 1.0)
	c.sparks((.76, .20), '#ffe0a0', 60, .36, .009, tail=6)


@does('squib')
def squib(c):
	"""It flies farther than anybody sees"""
	c.depth('#0a0806', '#b06a20', (.3, .7), .6)
	c.flame((.44, .60), .60, .20, much=1.0, seed=2)
	c.smoke([(-.05, 1.05), (.18, .84), (.36, .66)], (.18, .09), '#d8c0a0', .9, 2)
	lies(c, file('rocket_shot', turn=(0, 0, 90)), (0, 4), .78, at=(.60, .40), roll=135, light='coldforge', lift=1.6)
	c.core((.34, .67), .08, '#ffc060', 1.0)
	c.sparks((.30, .70), '#ffd890', 40, .4, .008, 225, 90)


# ================================================================ Malcor
@does('oldglass')
def oldglass(c):
	"""Broken, and he is still in it"""
	c.depth('#06040e', GLASS, (.5, .5), .6)
	lies(c, file('fx_mirror'), (0, 2), .98, light='mothveil', lift=1.4)
	c.cracks((.48, .44), .42, '#f0e0ff', 1.0, 3, 9, .010)


@does('splinter')
def splinter(c):
	"""One shard, and then it is three"""
	c.depth('#05040c', '#5a3ab0', (.3, .3), .6)
	c.streaks((.5, .5), 135, '#d8c8ff', 16, .6, .6, .7, 2)
	for x, y, roll, fill in ((.68, .68, -45, .74), (.17, .46, -72, .36), (.24, .22, -45, .42), (.50, .15, -18, .36)): c.show(framed(thing('splint'), (0, 2), fill, (x, y), roll, 'mothveil', lamps=dict(key_=170)), lift=1.7, glow='#9a70ff')


# ================================================================ Skarneth
@does('smallprint')
def smallprint(c):
	"""Nobody reads it. Everybody signs"""
	c.depth('#0a0806', '#7a6a3a', (.5, .4), .6)
	lies(c, thing('parchment', signed=False, writing=True), (0, 4), 1.02, at=(.46, .52), roll=-6)
	lies(c, thing('lens'), (0, 4), .78, at=(.64, .62), roll=-38, light='dreadmourn', lift=1.5)


@does('coldclause')
def coldclause(c):
	"""A line of pale fire, and nobody steps over it dry"""
	c.depth('#03090a', '#1c6a68', (.5, .6), .6)
	pale = ('#06303a', '#20a0a0', '#90fff0', '#f0ffff')
	for k, (x, y, tall) in enumerate(((.92, .46, .30), (.76, .56, .38), (.58, .68, .48), (.36, .82, .60), (.10, .98, .74))): c.flame((x, y), tall, .15 + .03 * k, pale, 1.0, k, .05)
	c.beam((1.05, .40), (-.05, 1.02), (.02, .05), '#8afff0', .9, .8)


# ================================================================ Harrow
@does('biggame')
def biggame(c):
	"""The wall of what he has brought home"""
	c.depth(DARK, '#54645a', (.5, .4), .6)
	lies(c, [thing('planks', (0, .55, 0), many=5, size=1.15), thing('skull', (0, 0, .0), (6, 0, 0), .95, of='bone', horns=1.0, jaw=4)], (0, 4), 1.10, at=(.5, .50), light='brinehold', lift=1.35)


@does('sealegs')
def sealegs(c):
	"""The deck goes one way, he goes the other"""
	c.depth(DARK, '#2c6a7c', (.4, .3), .6)
	c.swing([(.02, .30), (.30, .10), (.66, .10), (.96, .34)], .10, '#c0f0ff', .8, .7, 2)
	lies(c, [thing('boot', (0, 0, .03), (0, 8, 0), mud=False), thing('planks', (0, 0, -.16), (-74, 0, 0), many=4, size=.9, of='tarred')], (-20, 14), 1.02, at=(.5, .56), roll=16, light='brinehold', lift=1.5)
	c.splash((.16, .84), .34, '#4a8a98', 3, 13, .95, '#f0ffff', .8)
	c.drops((.2, .8), '#d0f4ff', 36, .5, .014, -50, 100, 2)


# ================================================================ Ilka
@does('stillair')
def stillair(c):
	"""Nothing moves, and the arrow is on the string"""
	c.depth('#08090c', '#6a8a9a', (.5, .5), .6)
	for wide in (.30, .46): c.ring((.5, .5), wide, '#e8fbff', .8, None, .012, 0, .05, 2)
	lies(c, [thing('bow', drawn=.45), thing('arrow', (.22, -.04, 0), (0, -90, 0), 1.0, feather='#e8e0c8')], (0, 4), .98, light='windhollow', lift=1.5)
	c.core((.16, .5), .04, '#f0fbff', .9)


@does('falconstep')
def falconstep(c):
	"""Three feathers, and she is over there"""
	c.depth(DARK, '#8a7a4a', (.6, .3), .6)
	c.swing([(-.05, .92), (.34, .80), (.70, .50), (.98, .06)], .24, '#fff0c8', .9, .7, 3)
	lies(c, [thing('feather', (.0, 0, .0), (0, 24, 0), 1.0, colour='#f0e0b8', other='#8a6a40'), thing('feather', (-.38, .1, -.12), (0, 42, 0), .84, colour='#c89a5a', other='#5a3a20'), thing('feather', (-.66, .2, -.34), (0, 60, 0), .70, colour='#a8703a', other='#4a2a16')], (0, 2), .94, at=(.54, .46), light='windhollow', lift=1.5)


# ================================================================ Cobb
@does('twobarrels')
def twobarrels(c):
	"""Look into them"""
	c.depth(DARK, '#6a5a50', (.5, .5), .6)
	lies(c, thing('barrels'), (0, 3), .94, light='coldforge', lift=1.6)


@does('bothatonce')
def bothatonce(c):
	"""Both"""
	c.depth('#100602', '#c05a14', (.5, .5), .6)
	c.rays((.5, .5), '#ffd080', 17, 1.0, .9, 2, hole=.1)
	for k, a in enumerate((-150, -95, -40, 20, 75, 130)): c.swing([(.5 + .12 * math.cos(math.radians(a)), .5 + .12 * math.sin(math.radians(a))), (.5 + .5 * math.cos(math.radians(a)), .5 + .5 * math.sin(math.radians(a)))], .22, '#ff9a30', .9, .7, k, .6)
	lies(c, thing('barrels', hot=True), (0, 3), .58, light='coldforge', lift=1.5)
	for x in (.36, .64): c.core((x, .5), .085, '#ffd070', 1.0)
	c.sparks((.5, .5), '#ffe8b0', 60, .6, .009, tail=6)


@does('slagladle')
def slagladle(c):
	"""He pours"""
	c.depth('#0c0504', '#7a3010', (.5, .6), .6)
	c.line([(.37, .50), (.335, .58), (.33, .74), (.33, .92)], .085, '#ff8a2a', 1.0, 'light')
	c.line([(.37, .50), (.335, .58), (.33, .74), (.33, .92)], .040, '#fff0b0', 1.0, 'light')
	c.show(framed(thing('ladle'), (0, 10), .96, (.66, .17), 0, 'coldforge', lamps=dict(key_=150)), lift=1.5)
	c.splash((.36, .90), .46, '#ff7a1c', 3, 13, 1.0, '#fff0b0', .40)
	c.core((.35, .86), .09, '#ffb040', 1.0)
	c.sparks((.36, .86), '#ffd080', 40, .5, .008, -90, 150)


@does('loadontherun')
def loadontherun(c):
	"""Two, and he has not even stopped"""
	c.depth(DARK, '#8a7a3a', (.4, .5), .6)
	c.streaks((.25, .5), 180, '#fff0c0', 30, .9, .7, .9, 3)
	lies(c, thing('shells'), (0, 4), .84, at=(.56, .5), roll=24, light='coldforge', lift=1.6)


@does('wholekeg')
def wholekeg(c):
	"""All of it"""
	c.depth('#120402', '#c03a10', (.5, .5), .6)
	c.flame((.5, 1.02), 1.0, .46, much=1.0, seed=4)
	lies(c, file('powder_keg', size=1.5), (16, 8), .74, at=(.5, .56), light='coldforge', lift=1.5)
	c.sparks((.5, .5), '#ffd890', 50, .6, .008, -90, 180)


# ================================================================ Josk
@does('markedstock')
def markedstock(c):
	"""Every fourth is a cut in the wood"""
	c.depth(DARK, '#6a4a2a', (.5, .5), .6)
	lies(c, thing('planks', many=5, of='wood', nails=False), (0, 2), 1.75, light='windhollow', lift=1.3)
	for k, x in enumerate((.20, .38, .56)): c.line([(x + .05, .24), (x, .76)], .060, '#120804', 1.0, 'lay', (.2, .4), False)
	c.line([(.79, .20), (.74, .80)], .075, '#ffd060', 1.0, 'light', (.2, .4), False)
	c.glow((.765, .5), .22, '#ffb040', .9)


@does('longshot')
def longshot(c):
	"""And the farther, the harder"""
	c.depth(DARK, '#4a6a8a', (.7, .3), .6)
	c.beam((-.05, 1.05), (.66, .34), (.10, .03), '#a8d0f0', .7, .3)
	for k, t in enumerate((.10, .26, .42)): c.ring((t, 1 - t), .18 + .07 * (2 - k), '#e0f4ff', .8, .30 + .10 * (2 - k), .014, 45, .3, k)
	lies(c, thing('bullet'), (0, 4), .58, at=(.68, .32), roll=45, light='windhollow', lift=1.7)


@does('blanket')
def blanket(c):
	"""Grass, more grass, and a barrel"""
	c.depth('#060804', '#5a6a34', (.5, .2), .6)
	c.show(framed(gear('hawk_rifle', people='windhollow'), (0, 4), 1.15, (.50, .50), 0, 'windhollow', lamps=dict(key_=170)), lift=1.9)
	r = c.random
	for k in range(120):
		x, y = r.uniform(-.05, 1.05), r.uniform(.60, 1.05)
		c.line([(x, y + .30), (x + r.uniform(-.03, .03), y + .08), (x + r.uniform(-.12, .12), y - .06)], .016, ('#2c3a16', '#4a5c22', '#6a7c30', '#8a9a44')[k % 4], 1.0, 'lay', (0, .8))
	c.core((.72, .44), .028, '#d0ff70', .9)


@does('burrtrap')
def burrtrap(c):
	"""In the grass, and nobody sees it"""
	c.depth('#060804', '#4a5a24', (.5, .6), .6)
	lies(c, thing('trap'), (-16, 26), 1.02, at=(.5, .54), light='windhollow', lift=1.6)
	c.rim('#ffe0c0', .6)


@does('onebreath')
def onebreath(c):
	"""Everybody sees the line"""
	c.depth('#080406', '#6a1420', (.5, .5), .6)
	c.show(shot(thing('eye', iris='#d0a040', skin='flesh', lids=.5), (0, 0, 0), 1.7, (0, 0)), lift=1.2)
	c.ring((.5, .5), .33, '#ff4030', 1.0, None, .022, 0, .05, 1)
	for a, b in (((-.05, .5), (.36, .5)), ((.64, .5), (1.05, .5)), ((.5, -.05), (.5, .36)), ((.5, .64), (.5, 1.05))): c.beam(a, b, .014, '#ff4030', 1.0, 1.0)
	c.core((.5, .5), .030, '#ff5040', 1.0)


# ================================================================ Grin
@does('burningteeth')
def burningteeth(c):
	"""He likes it"""
	c.depth('#0e0402', '#8a3a10', (.5, .6), .6)
	for x, tall in ((.24, .6), (.5, .8), (.76, .6)): c.flame((x, .62), tall, .20, much=1.0, seed=int(x * 9))
	lies(c, thing('jaws', open_=.35, tongue=False), (0, 6), .98, at=(.5, .60), light='coldforge', lift=1.6)
	c.glow((.5, .58), .24, '#ff8a30', .9)


@does('bile')
def bile(c):
	"""Up it comes"""
	c.depth('#060a02', '#5a7a14', (.4, .4), .6)
	c.show(framed(thing('jaws', open_=.9), (-40, 4), .74, (.70, .34), 10, 'dreadmourn', lamps=dict(key_=130)), lift=1.4)
	c.swing([(.60, .40), (.36, .48), (.20, .68), (.14, .94)], .22, '#a8e020', 1.0, .6, 2, .3)
	c.splash((.20, .84), .50, '#86b414', 3, 13, 1.0, '#f4ffa0', .6)
	c.drops((.34, .60), '#9acc1c', 40, .5, .020, 150, 130, 2, .2, '#f8ffb0')


@does('onallfours')
def onallfours(c):
	"""His hand, before the other three"""
	c.depth(DARK, '#8a4a24', (.5, .5), .6)
	c.streaks((.4, .4), 200, '#ffd8a8', 26, .8, .6, .8, 3)
	lies(c, thing('hand', how='claw', of='flesh', claws=.26, turn=(0, 0, 180), cuff='leather', tone=dict(base='#a85a40', other='#6a3424')), (0, 2), 1.1, at=(.52, .56), roll=166, light='dreadmourn', lift=1.5)
	c.smoke([(-.1, .96), (.5, .90), (1.1, .97)], .10, '#a07a58', .9, 2)
	c.drops((.5, .84), '#5a3a24', 30, .5, .020, 200, 110, 2, .2, '#d8b088')


@does('everylasttooth')
def everylasttooth(c):
	"""Out, all of them"""
	c.depth('#0c0206', '#9a1a30', (.5, .5), .6)
	c.rays((.5, .5), '#ffb0a0', 15, .9, .8, 3, hole=.08)
	c.core((.5, .5), .12, '#ff6a50', 1.0)
	for k in range(7):
		a = math.radians(k * 360 / 7 - 90)
		c.show(framed(thing('tooth'), (0, 2), .32, (.5 + .31 * math.cos(a), .5 + .31 * math.sin(a)), math.degrees(a) - 90, lamps=dict(key_=150)), lift=1.5)
	c.drops((.5, .5), '#a01018', 40, .6, .016, tail=3)


# ================================================================ Oma
@does('staples')
def staples(c):
	"""Broken, mended, and better than before"""
	c.depth(DARK, '#2a7a8a', (.5, .5), .6)
	c.glow((.5, .5), .46, '#ffe0a0', .6)
	lies(c, thing('sherd', staples=4, glaze='#2c9ab0', ragged=9), (0, 4), .96, light='coldforge', lift=1.5)


@does('potsherd')
def potsherd(c):
	"""It sticks, and waits for the next blow"""
	c.depth('#0a0604', '#b0481c', (.4, .6), .6)
	c.streaks((.5, .5), 135, '#ffe0c0', 18, .7, .6, .8, 3)
	lies(c, thing('sherd', glow='#ff8a30', ragged=12), (-30, 4), .80, at=(.54, .46), roll=38, light='coldforge', lift=1.5)
	c.core((.24, .78), .07, '#ffb050', 1.0)
	c.sparks((.24, .78), '#ffd890', 44, .4, .009, 135, 180)


# ================================================================ Sylie
@does('totheflame')
def totheflame(c):
	"""It always goes there"""
	c.depth('#0a0610', '#5a4a90', (.5, .6), .6)
	c.flame((.30, 1.0), .66, .17, much=1.0, seed=2)
	c.glow((.30, .7), .4, '#ffa040', .7)
	lies(c, thing('moth', colour='#f0e0ff', other='#a08ae0', glow='#d8c8ff'), (20, 10), .62, at=(.64, .36), roll=-24, light='mothveil', lift=1.5)
	c.motes('#ffe0b0', 20, .008, .9, 2, (.5, .5), .4)


@does('boneneedle')
def boneneedle(c):
	"""One slows, two hold"""
	c.depth('#06060c', '#4a6a9a', (.6, .4), .6)
	c.streaks((.4, .6), 135, '#e0ecff', 20, .7, .6, .8, 2)
	lies(c, thing('needle', gold=False, glow='#b0d0ff'), (0, 4), 1.28, roll=-135, at=(.5, .5), light='mothveil', lift=1.7)
	c.core((.88, .12), .04, '#e0f0ff', 1.0)


# ================================================================ Ondrel
@does('lurelight')
def lurelight(c):
	"""Pretty, and what is behind it is not"""
	c.depth('#010608', '#0c3a44', (.4, .5), .5)
	lies(c, thing('lure'), (0, 2), .98, at=(.56, .52), light='brinehold', lift=1.5)
	c.core((.36, .56), .10, '#70fff0', 1.0)
	c.glow((.36, .56), .40, '#40e0d8', .8)
	c.motes('#b0fff4', 26, .009, .9, 2, (.4, .5), .45)


@does('longline')
def longline(c):
	"""A hook of light on a very long line"""
	c.depth('#020a10', '#1c5a8a', (.6, .3), .6)
	c.swing([(1.05, -.05), (.80, .20), (.56, .26)], .05, '#a0f0ff', 1.0, 1.0, 2, .1)
	line = [(.56, .24), (.58, .52), (.54, .78), (.36, .88), (.20, .76), (.18, .58)]
	c.line(line, .11, '#0c3a5a', 1.0, 'lay', (.1, .9))
	c.line(line, .075, '#58e0ff', 1.0, 'light', (.1, .9))
	c.line(line, .030, '#f0ffff', 1.0, 'light', (.1, .9))
	c.line([(.18, .58), (.30, .66)], .05, '#a0f4ff', 1.0, 'light', (0, .9))
	c.glow((.40, .66), .36, '#30a8e0', .7)
	c.drops((.5, .5), '#d0f8ff', 24, .5, .012, 90, 120, 2)


@does('divingbell')
def divingbell(c):
	"""Inside there is air"""
	c.depth('#020812', '#1c5aa0', (.5, .2), .6)
	lies(c, thing('bell', of='bronze'), (0, 2), .84, at=(.5, .50), light='brinehold', lift=1.6)
	c.glow((.5, .84), .24, '#ffe0a0', 1.0, .08)
	for x, y, big in ((.14, .30, .10), (.22, .14, .06), (.84, .40, .08), (.78, .16, .11), (.90, .66, .05), (.10, .62, .06)): c.ring((x, y), big, '#d8f4ff', 1.0, None, .012, 0, .05, 1)


@does('openthesluice')
def openthesluice(c):
	"""Everything goes to the middle"""
	c.depth('#010608', '#1a6a74', (.5, .5), .6)
	for k in range(4):
		a = k * math.tau / 4
		c.swing([(.5 + r * math.cos(a - t), .5 + .86 * r * math.sin(a - t)) for r, t in ((.56, 0), (.42, .8), (.27, 1.7), (.13, 2.8), (.03, 4.0))], .20, '#8af0e8', .95, .7, k, .1)
	c.dark(.9 * (((c.x - .5) ** 2 + (c.y - .5) ** 2) ** .5 < .09), '#01080a')
	c.drops((.5, .5), '#e0fffc', 40, .6, .013, tail=3)


# ================================================================ Ebbe
@does('foursons')
def foursons(c):
	"""Four sticks. He beats for all of them"""
	c.depth(DARK, '#9a5a2c', (.5, .5), .6)
	lies(c, [thing('drumstick', ((k - 1.5) * .30, .04 * k, 0), (0, (k - 1.5) * 17, 0)) for k in range(4)], (0, 4), 1.0, at=(.5, .5), light='windhollow', lift=1.5)


@does('thunderskin')
def thunderskin(c):
	"""The drum, and the storm that lives in it"""
	c.depth('#06080e', '#3a5a90', (.5, .3), .6)
	lies(c, thing('drum'), (0, 22), .84, at=(.5, .66), light='windhollow', lift=1.3)
	for k, line in enumerate((((.5, .44), (.24, .28), (.06, .04)), ((.5, .44), (.56, .20), (.48, -.04)), ((.5, .44), (.78, .30), (.96, .06)))): c.bolt(line, SPARK, .015, 1.0, k + 1, 3, .22)
	c.core((.5, .44), .08, '#a8ccff', 1.0)


@does('namesspoken')
def namesspoken(c):
	"""He says it, and they can walk again"""
	c.depth('#060a04', '#5a8a3a', (.5, .5), .6)
	c.rays((.5, .46), '#f0ffc0', 12, .8, .5, 3)
	lies(c, thing('sign_speech'), (0, 2), .80, light='windhollow', glow='#d8f080', lift=1.6)


@does('therest')
def therest(c):
	"""A hand on the skin: silence"""
	c.depth('#08060c', '#54488a', (.5, .5), .6)
	for wide in (.28, .38, .47): c.ring((.5, .5), wide, '#c8b8ff', .9, None, .014, 0, .05, 1)
	lies(c, thing('hand', how='open', of='flesh', cuff='leather', tone=dict(base='#b08468')), (0, 2), 1.25, at=(.48, .66), lift=1.5)


# ================================================================ Whist
@does('twomouths')
def twomouths(c):
	"""One says here. The other says there"""
	c.depth('#0c0408', '#7a2a5a', (.5, .5), .6)
	lies(c, thing('jaws', open_=.55), (-34, 4), .60, at=(.30, .36), light='dreadmourn', lift=1.4)
	lies(c, thing('jaws', open_=.55, tone=dict(base='#6a8a9a', other='#3a5060', dark='#101820')), (34, 4), .60, at=(.68, .66), light='mothveil', lift=1.4)


@does('hush')
def hush(c):
	"""Not a word"""
	c.depth('#08060c', '#4a5a8a', (.5, .5), .6)
	lies(c, thing('mask', of='dead', mouth=True, tone=dict(base='#a8a8b8', other='#6a6a80')), (0, 0), 1.20, at=(.5, .34), light='mothveil', lift=1.3)
	c.show(framed(thing('hand', how='point', of='flesh', turn=(0, 180, 0), wrist=.3, tone=dict(base='#c8a890')), (0, 2), .74, (.5, .04), 180, 'neutral', lamps=dict(key_=150)), lift=1.4)


@does('borrowedface')
def borrowedface(c):
	"""It is somebody's"""
	c.depth('#0a0804', '#9a7a2a', (.5, .5), .6)
	lies(c, thing('mask', of='gold', seams=True, turn=(0, 0, -14)), (0, 2), .78, at=(.50, .40), lift=1.4)
	c.show(framed(thing('hand', how='hold', of='dead', claws=.14, cuff='tarred'), (0, 2), .58, (.5, .78), 0, 'dreadmourn', lamps=dict(key_=150)), lift=1.5)


@does('whatyoureallyare')
def whatyoureallyare(c):
	"""It sees all of them, wherever they are"""
	c.depth('#100804', '#b08a20', (.5, .5), .6)
	c.rays((.5, .5), '#fff0a0', 19, 1.1, 1.0, 2, hole=.18)
	c.show(shot(thing('eye', iris='#e02a1c', skin='dead', slit=True, lids=.30), (0, 0, 0), 1.55, (0, 0), light='dreadmourn', lamps=dict(key_=130)), lift=1.4)
	c.ring((.5, .5), .45, '#ffe890', 1.0, None, .020, 0, .15, 2)
