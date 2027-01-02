"""
The 40 items of the shop, the second pair of Hangman's Boots, and the seven that only the traders in the jungle have. Each is one thing that lies or hangs there, whole, told from the others by its outline and its colour at 38 dots.
The HUD lays the key on the upper left corner and a number on the lower right one: nothing that matters is there
"""
import numpy as np

from ideas import icon
from stage import framed, thing

DARK = '#0c0908'


# (a little duller than the folk's own: they lie in a dark wood, many beside each other)
def item(name): return icon('items', name, 'items', colour=.90, tint='#241408')


def lies(c, made, way=(-8, 6), fill=.86, roll=0, at=(.5, .5), light='neutral', lift=1.25, glow=None, samples=40, **lamps):
	return c.show(framed(made, way, fill, at, roll, light, lamps={**dict(key_=150, rim_=260), **lamps}, samples=samples), lift=lift, glow=glow)


# ================================================================ parts
@item('rustblade')
def rustblade(c):
	"""A blade nobody cleaned"""
	c.depth(DARK, '#6a3c22', (.5, .5), .55)
	lies(c, thing('sword', blade='rust', nicked=9, wide=.15, long=1.15, tone=dict(base='#a8562a', other='#6a3c28', edge='#f0c8a0')), fill=.98, roll=45, lift=1.25)


@item('quickstring')
def quickstring(c):
	"""A bow's string, still humming"""
	c.depth(DARK, '#5c5426', (.6, .5), .55)
	lies(c, thing('bow', drawn=.0), fill=.90, at=(.40, .5))
	for off, much in ((.28, .55), (.19, .75), (.10, 1.0)): c.line([(.575, .07), (.575 + off * 1.3, .50), (.575, .93)], .008, '#fff0a0', much)
	c.glow((.66, .50), .20, '#ffe070', .6)


@item('barbedpoint')
def barbedpoint(c):
	"""It goes in, and does not come out"""
	c.depth(DARK, '#3c5a3a', (.5, .4), .55)
	lies(c, thing('barb'), fill=1.12, roll=38, at=(.48, .52), lift=1.45)
	c.drops((.80, .22), '#a01410', 9, .16, .030, 100, 60, 2, .1, '#ffb0a0')


@item('leechtooth')
def leechtooth(c):
	"""It was full once, and wants to be again"""
	c.depth('#100406', '#7a1c1c', (.5, .5), .6)
	lies(c, thing('fang'), fill=1.25, at=(.52, .47), lift=1.3)


@item('cinderrod')
def cinderrod(c):
	"""A coal that never went out, on a rod"""
	c.depth(DARK, '#7a3412', (.62, .32), .5)
	c.flame((.70, .42), .42, .17, much=.9, seed=3, lean=-.1)
	lies(c, thing('rod'), fill=1.15, roll=32, at=(.47, .58), light='coldforge')
	c.glow((.72, .26), .20, '#ff8a30', .5)
	c.sparks((.72, .22), '#ffb060', 30, .36, .007, -90, 120)


@item('gravecandle')
def gravecandle(c):
	"""It burns blue where somebody lies"""
	c.depth('#06080e', '#24407a', (.5, .32), .5)
	lies(c, [thing('candle', tall=.95), thing('ground', (0, 0, -.40), of='mud', wide=1.7, deep=1.2)], (0, 8), .98, at=(.5, .60), key='#a8c0ff')
	c.flame((.5, .30), .25, .085, ('#102a8a', '#2a6ae8', '#8ac8ff', '#f0faff'), 1, 2)
	c.glow((.5, .22), .22, '#4a8aff', .75)


@item('blacksand')
def blacksand(c):
	"""It runs out of any hand that would hold it"""
	c.depth(DARK, '#8a80a0', (.5, .5), .6)
	heap = np.clip((c.y - .98 + .33 * np.exp(-((c.x - .5) / .25) ** 2)) * 40, 0, 1)
	c.smoke([(.50, .36), (.51, .60), (.50, .90)], (.045, .075), '#0c0812', 1.0, 5, .05, (.02, .02))
	c.smoke([(.44, .36), (.43, .58), (.45, .90)], (.018, .03), '#0c0812', 1.0, 7, .05, (.02, .02))
	c.lay('#120c1a', heap)
	c.light('#c8a8ff', heap * (c.random.rand(*c.x.shape) > .97) * 1.3)
	c.light('#8a6ac0', heap * np.clip(.20 - np.abs(c.y - .98 + .33 * np.exp(-((c.x - .5) / .25) ** 2) - .02), 0, 1) * np.clip((.55 - c.x) * 3, 0, 1) * 2)
	c.show(framed(thing('hand', turn=(0, 180, 0), how='hold', of='dead', cuff='tarred', wrist=.5), (0, 4), .74, (.5, .17), lamps=dict(key_=170, rim_=260)), lift=1.4)
	c.motes('#d0b0ff', 30, .006, .9, 3, (.5, .70), .25)


@item('oxheart')
def oxheart(c):
	"""Twice as big as a man's"""
	c.depth(DARK, '#5a4630', (.5, .5), .6)
	lies(c, thing('heart'), (-24, 4), .92, roll=-14, lift=1.15)
	c.drops((.56, .86), '#8a100c', 7, .12, .020, 90, 50, 2, .1, '#ffb0a0')


@item('nailcoat')
def nailcoat(c):
	"""Leather, and every nail the smith had left"""
	c.depth(DARK, '#4c5258', (.5, .5), .6)
	lies(c, thing('coat', tone=dict(base='#8a5a34', other='#5a3820')), (-14, 4), .94, lift=1.4)


@item('mothcloak')
def mothcloak(c):
	"""Down, and two eyes that are no eyes"""
	c.depth('#0a0810', '#5a4a80', (.5, .5), .6)
	lies(c, thing('cloak'), (-10, 4), .94, light='mothveil')
	c.motes('#f0e0ff', 20, .005, .7)


# ================================================================ boots
def boot(c, far, fill=.90, light='neutral', lift=1.4, **said):
	c.depth(DARK, far, (.5, .5), .6)
	lies(c, thing('worn_boot', **said), (-22, 12), fill, light=light, lift=lift, at=(.5, .5))


@item('wornboots')
def wornboots(c):
	"""Somebody else walked in them first"""
	boot(c, '#5c4a36', tone=dict(base='#8a5a36', other='#50321e'))


@item('herderboots')
def herderboots(c):
	"""Felt, and a wing at the heel"""
	c.depth(DARK, '#a87c30', (.5, .5), .6)
	for y in (.34, .52, .70): c.swing([(1.05, y + .06), (.85, y), (.62, y + .04)], .05, '#ffe8b0', .5, .3, int(y * 10))
	lies(c, thing('worn_boot', of='hide', tone=dict(base='#c8985a', other='#8a6434'), wing='#f8ecd0'), (-22, 12), .90, lift=1.35)
	c.streaks((.3, .9), 180, '#fff0c8', 8, .10, .6, .6, 3)


@item('shodboots')
def shodboots(c):
	"""More iron than boot"""
	boot(c, '#3c5a7c', of='tarred', plates=True, lift=1.5)


@item('hangmanstring')
def hangmanstring(c):
	"""Bound with a bow's string"""
	boot(c, '#4c7034', of='tarred', ropes=dict(base='#e8d890', other='#b09a50', edge='#fff8d0'), lift=1.5)
	c.streaks((.78, .55), 180, '#e8ffb0', 9, .6, .36, .7, 3)


@item('hangmansand')
def hangmansand(c):
	"""Black sand runs out of them, and never ends"""
	c.depth(DARK, '#6a3c8c', (.5, .5), .6)
	lies(c, thing('worn_boot', of='tarred', tone=dict(base='#4a3a50', other='#302438', edge='#b898c8')), (-22, 12), .84, at=(.5, .46), lift=1.6, light='mothveil')
	for x, y in ((.24, .74), (.44, .78), (.62, .80)): c.smoke([(x, y), (x + .01, .88), (x, 1.0)], (.018, .04), '#100a18', 1, int(x * 30), .05, (.02, .02))
	c.motes('#d0a0ff', 34, .007, 1.0, 3, (.5, .84), .34)
	c.ring((.60, .24), .17, '#c080ff', .9, .06, .010, -4, .4, 2)


# ================================================================ used up
@item('bloodbread')
def bloodbread(c):
	"""It is red all the way through"""
	c.depth(DARK, '#7a6434', (.5, .5), .6)
	lies(c, thing('loaf'), (-14, 34), .96, lift=1.25)


@item('watchcandle')
def watchcandle(c):
	"""A short candle that looks about"""
	c.depth(DARK, '#8c6a1c', (.5, .32), .6)
	c.rays((.5, .30), '#ffe08a', 13, .62, .75, 3, hole=.13)
	lies(c, [thing('candle', tall=.50), thing('candle', (-.44, .1, -.05), size=.55, tall=.5), thing('candle', (.42, .1, -.05), size=.62, tall=.4)], (0, 10), .86, at=(.5, .74))
	# (its flame is an eye)
	x, y = (c.x - .5) / .24, (c.y - .32) / .125
	eye = np.clip((1 - np.abs(x) ** 1.8 - np.abs(y)) * 7, 0, 1)
	c.glow((.5, .32), .26, '#ffb030', .8)
	c.lay('#ffe48a', eye)
	c.lay('#e06a10', np.clip((1 - np.hypot(c.x - .5, c.y - .32) / .088) * 12, 0, 1) * eye)
	c.lay('#1a0804', np.clip((1 - np.hypot((c.x - .5) * 2.1, c.y - .32) / .075) * 12, 0, 1))


@item('blinddust')
def blinddust(c):
	"""Thrown in the face of what hides"""
	c.depth('#060c0c', '#2c6a64', (.5, .4), .6)
	c.smoke([(.5, .50), (.38, .30), (.55, .12), (.9, .04)], (.06, .22), '#c8f0e4', .9, 3, lit='#ffffff')
	c.smoke([(.5, .48), (.28, .36), (.08, .30)], (.05, .13), '#a8dccc', .7, 6)
	lies(c, thing('pouch'), (0, 14), .66, at=(.5, .68))
	c.motes('#f0fff8', 60, .008, 1.1, 2, (.5, .30), .44)


@item('oathwine')
def oathwine(c):
	"""Who has drunk of it has sworn"""
	c.depth('#0e0506', '#6a1638', (.5, .4), .6)
	c.rays((.5, .28), '#ff6a8a', 11, .7, .4, 2, hole=.14)
	lies(c, thing('chalice'), (0, 16), .92, at=(.5, .52), lift=1.3)
	c.sparks((.5, .22), '#ffb0c0', 16, .26, .006, -90, 120)


# ================================================================ what the traders in the jungle have
@item('redphial')
def redphial(c):
	"""Four-sided, red, sealed with more red"""
	c.depth(DARK, '#8a6a3c', (.5, .5), .6)
	lies(c, thing('square_bottle'), (-6, 12), .90, lift=1.45, glow='#ff3a20')
	c.motes('#ffb0a0', 14, .007, .9, 3, (.5, .60), .18)


@item('deepphial')
def deepphial(c):
	"""Tall, and lit from its foot up"""
	c.depth('#040a10', '#1c6a8c', (.5, .6), .6)
	lies(c, thing('tall_flask'), (0, 8), .96, roll=12, lift=1.4, light='brinehold', glow='#20b0ff')
	c.motes('#c0f0ff', 20, .007, 1.0, 5, (.47, .62), .18)


@item('harefootoil')
def harefootoil(c):
	"""Its stopper listens"""
	c.depth(DARK, '#5c8a3c', (.5, .5), .6)
	for y in (.30, .55, .80): c.swing([(1.05, y + .05), (.85, y), (.60, y + .04)], .045, '#dcffb0', .6, .3, int(y * 10))
	lies(c, thing('hare_bottle'), (0, 6), .96, lift=1.35, at=(.46, .5), glow='#a0f060')
	c.streaks((.2, .85), 180, '#e8ffd0', 8, .12, .5, .7, 3)


@item('barkdraught')
def barkdraught(c):
	"""It is still a little alive"""
	c.depth(DARK, '#3c7a34', (.5, .5), .6)
	lies(c, thing('bark_cup'), (-10, 26), .98, lift=1.5, at=(.5, .52))


@item('whetoil')
def whetoil(c):
	"""One drop, and the edge sings"""
	c.depth(DARK, '#4c5a6c', (.5, .5), .6)
	c.show(framed(thing('sword', (0, 0, 0), (0, -90, 0), wide=.17, long=1.9, nicked=0, tone=dict(base='#c8d4e4', other='#98a8c0')), (0, 6), 1.45, (.62, .82), -7, lamps=dict(key_=220, rim_=400)), lift=1.6)
	lies(c, thing('oil_can'), (0, 6), .80, at=(.55, .34), lift=1.45)
	x, y = .20, .79
	c.line([(x, y), (.64, .725)], .012, '#ffc850', 1.0, ends=(0, .8))
	c.glow((x, y), .12, '#ffb030', .9)
	c.rays((x, y), '#ffe6a0', 8, .30, 1.0, 1, .3, .01, .7)


@item('nightsalve')
def nightsalve(c):
	"""Whoever wears it is not there"""
	c.depth('#04040a', '#2c2c6a', (.5, .5), .6)
	lies(c, thing('salve_pot'), (-8, 34), .98, lift=1.7, light='mothveil', glow='#5a48c8')
	c.smoke([(.40, .42), (.30, .24), (.44, .10), (.36, -.02)], (.04, .12), '#120c28', .85, 3, lit='#9a80ff')
	c.motes('#e0d8ff', 22, .007, 1.0, 4, (.45, .30), .30)


@item('cagedcrow')
def cagedcrow(c):
	"""It has seen where they went"""
	c.depth(DARK, '#8a98a4', (.5, .5), .7)
	c.glow((.5, .52), .36, '#e8f0ff', .55)
	lies(c, thing('crow_cage'), (-12, 6), .98, lift=1.35)


# ================================================================ great ones, for who attacks
@item('kingsplitter')
def kingsplitter(c):
	"""A crown in two halves, and why"""
	c.depth(DARK, '#8a2a1a', (.5, .5), .6)
	c.rays((.5, .62), '#ffd080', 13, .8, .6, 3, hole=.10)
	lies(c, [thing('sword', (0, -.72, -.55), (0, 180, 0), 1.42, wide=.19, long=1.15, nicked=2), thing('broken_crown', (0, 0, -1.30), (14, 0, 0), 1.25)], (0, 10), 1.06, at=(.5, .47), lift=1.35)
	c.core((.5, .80), .035, '#ffe0a0', .9)
	c.sparks((.5, .78), '#ffd890', 34, .42, .007, -90, 200)


@item('gallowsrope')
def gallowsrope(c):
	"""It was cut in time"""
	c.depth('#120a0c', '#a8503c', (.5, .62), .55)
	c.glow((.5, .62), .24, '#ffb080', .5)
	lies(c, thing('noose'), (-10, 0), 1.55, at=(.5, .16), lift=1.35)


@item('ninefoldstring')
def ninefoldstring(c):
	"""Nine strings, three arrows gone"""
	c.depth(DARK, '#8a5c1c', (.5, .5), .6)
	lies(c, thing('bow', strings=6, glow='#ffc040', tone=dict(base='#3c3028', other='#7a5c3c')), fill=.94, roll=-10, at=(.34, .5), lift=1.45)
	for y, far in ((.50, .97), (.30, .88), (.70, .88)):
		c.beam((.44, .5 + (y - .5) * .35), (far, y), (.006, .016), '#ffb838', 1.0)
		c.core((far - .03, y), .020, '#ffe090', .9)


@item('marrowsaw')
def marrowsaw(c):
	"""It has been through thicker ones"""
	c.depth('#100808', '#7c5a50', (.5, .5), .6)
	lies(c, thing('saw'), fill=1.04, roll=38, lift=1.35)
	c.drops((.40, .58), '#8a100c', 24, .26, .020, 100, 70, 3, .2, '#ffb0a0')


@item('throatcutter')
def throatcutter(c):
	"""One bow of steel, one of blood"""
	c.depth('#0c0406', '#5c1222', (.5, .5), .6)
	c.swing([(.92, .10), (.58, .30), (.50, .62), (.72, .94)], .11, '#ff2a30', .95, .35, 2)
	lies(c, thing('razor'), fill=1.00, roll=10, at=(.42, .5), lift=1.5)
	c.drops((.72, .74), '#a8100c', 20, .24, .020, 60, 90, 3, .1, '#ffb0a0')


@item('nightglass')
def nightglass(c):
	"""Black glass, with the night in it"""
	c.depth('#08060e', '#38205c', (.5, .5), .6)
	c.smoke([(.05, .30), (.40, .48), (.95, .76)], (.10, .20), '#1a0e2c', .9, 3, lit='#a070ff')
	lies(c, thing('glassknife'), fill=1.00, roll=40, lift=1.25, light='mothveil', glow='#7a40e0')
	c.rays((.38, .30), '#e8d0ff', 4, .24, .9, 1, .4, .004, .5)


@item('siegenail')
def siegenail(c):
	"""Driven into a wall, and the wall gives"""
	c.depth(DARK, '#50606a', (.5, .4), .6)
	lies(c, thing('spike', turn=(20, 26, 0), size=(1.35, 1.35, 1)), (0, 24), .88, lift=1.7, at=(.56, .40), key_=220)
	c.cracks((.36, .76), .46, '#ffb050', 1.0, 4, 8, .010, .55, '#0c0806')
	c.core((.36, .76), .045, '#ffc070', .9)
	c.drops((.36, .76), '#6a6660', 40, .46, .020, -90, 150, 2, .2, '#d8d0c0')


# ================================================================ for magic
@item('drownedcrown')
def drownedcrown(c):
	"""It was brought up, and the water came with it"""
	c.depth('#040c10', '#146a74', (.5, .45), .6)
	c.rays((.5, .30), '#7af0ff', 11, .8, .5, 3, hole=.16)
	lies(c, thing('crown', of='gold'), (0, 16), .88, at=(.5, .42), light='brinehold', lift=1.3, other='#30c8d8', rim='#90f4ff')
	for wide, much in ((.46, .9), (.33, .7)): c.ring((.5, .78), wide, '#8af4ff', much, wide * .22, .010, 0, .4, int(wide * 10))
	c.drops((.5, .76), '#3ab8c8', 24, .40, .018, -90, 150, 2, .2)


@item('pyrelens')
def pyrelens(c):
	"""The fire is on the other side, for now"""
	c.depth(DARK, '#8a2c10', (.45, .40), .6)
	c.flame((.40, .66), .58, .24, much=1, seed=5)
	lies(c, thing('lens'), fill=1.06, roll=-38, at=(.52, .52), lift=1.35, light='coldforge')
	c.core((.38, .36), .065, '#ffb850', .9)


@item('echoskull')
def echoskull(c):
	"""It says everything twice"""
	c.depth('#08060c', '#7a2c78', (.5, .5), .6)
	for i in range(4): c.ring((.5, .52), .30 + i * .11, '#ff90f0', .9 - i * .16, None, .014, 0, .3, i)
	lies(c, thing('skull', glow='#ff70e8', jaw=20), (-18, 4), .68, at=(.5, .53), lift=1.3)
	for eye in ('left', 'right'): c.core(eye, .030, '#ff80f0', .9)


@item('blackwaterphial')
def blackwaterphial(c):
	"""Water from where there is no light"""
	c.depth('#06080c', '#3c5c9c', (.5, .5), .6)
	lies(c, thing('vial', liquid='#1a3a8a', strength=2.5), fill=.94, lift=1.4, glow='#2a5ad0')
	c.motes('#90b8ff', 18, .007, .9, 3, (.5, .66), .18)


@item('stoppedhourglass')
def stoppedhourglass(c):
	"""Not one grain falls"""
	c.depth(DARK, '#a8904c', (.5, .5), .6)
	lies(c, thing('hourglass', of='gold', sand='gold', full=.6), (-10, 6), .94, lift=1.3)
	c.ring((.5, .5), .43, '#fff0b0', .9, None, .012, 0, .15, 2)
	for a in np.arange(12) / 12 * 2 * np.pi: c.line([(.5 + np.sin(a) * .39, .5 + np.cos(a) * .39), (.5 + np.sin(a) * .46, .5 + np.cos(a) * .46)], .007, '#fff0b0', .9)


# ================================================================ for who stands in front
@item('gravebell')
def gravebell(c):
	"""It tolls, and arms get heavy"""
	c.depth(DARK, '#2c5c4c', (.5, .5), .6)
	for i in range(3): c.ring((.5, .66), .38 + i * .13, '#90ffd0', .8 - i * .2, .13 + i * .05, .012, 0, .4, i)
	lies(c, thing('bell', turn=(0, 14, 0), of='bronze', tone=dict(base='#5c8a78', other='#3a5a50', edge='#c8f0dc')), (0, -4), .82, at=(.5, .47), lift=1.5)


@item('thornhide')
def thornhide(c):
	"""Whoever strikes it is struck"""
	c.depth(DARK, '#4a6420', (.5, .5), .6)
	lies(c, thing('coat', of='hide', spikes=30, nails=False, bands='leather', tone=dict(base='#5a5230', other='#38341e', edge='#a0985c')), (-14, 4), .98, lift=1.5)
	c.drops((.34, .30), '#a01410', 8, .18, .016, 90, 100, 2, .1, '#ffb0a0')


@item('mothshroud')
def mothshroud(c):
	"""Its wings are shut about whoever wears it"""
	c.depth('#08060e', '#3c38a0', (.5, .5), .6)
	c.ring((.5, .5), .43, '#b0a8ff', 1.0, None, .018, 0, .15, 2)
	c.glow((.5, .5), .40, '#7a70ff', .6)
	lies(c, thing('moth', colour='#e8e0f8', other='#8a84d0', up=18), (0, 4), .84, light='mothveil', lift=1.25, glow='#8a80ff')
	c.core((.5, .46), .03, '#d8d0ff', .7)


@item('skipstone')
def skipstone(c):
	"""There, and there, and there"""
	c.depth('#060c10', '#3c7c9c', (.6, .3), .6)
	for x, y, wide in ((.17, .84, .13), (.40, .74, .17)):
		c.ring((x, y), wide, '#c8f4ff', .9, wide * .32, .009, 0, .3, int(x * 9))
		c.drops((x, y), '#8ad8f0', 12, .13, .012, -90, 90, int(x * 9), .05)
	for way in ([(-.02, .72), (.06, .62), (.17, .84)], [(.17, .84), (.27, .56), (.40, .74)], [(.40, .74), (.47, .56), (.60, .42)]): c.line(way, .007, '#d0f8ff', .7)
	lies(c, thing('skipper', turn=(34, -24, 0)), (0, 8), .62, at=(.64, .36), lift=1.35, light='brinehold', glow='#50c8f0')


@item('chainwinder')
def chainwinder(c):
	"""Nobody leaves until it is let out again"""
	c.depth(DARK, '#70502c', (.5, .5), .6)
	lies(c, thing('winder'), (-20, 12), .96, lift=1.5)


# ================================================================ for the team
@item('drownedlantern')
def drownedlantern(c):
	"""It burns at the bottom of the harbor"""
	c.depth('#040a08', '#1a6a4c', (.5, .5), .6)
	c.rays((.5, .58), '#8affc0', 11, .75, .55, 4, hole=.14)
	lies(c, thing('lantern', glow='#90ffc8', strength=9), (-12, 4), 1.28, at=(.5, .28), light='brinehold', lift=1.5)
	c.glow((.5, .62), .24, '#60ffb0', .6)
	for x, y, big in ((.22, .30, .035), (.16, .52, .022), (.80, .22, .030), (.84, .46, .040), (.76, .68, .020)): c.ring((x, y), big, '#c8ffe4', 1.0, None, .005, 0, 0)


@item('mercyneedle')
def mercyneedle(c):
	"""It hurts less than what it closes"""
	c.depth(DARK, '#a8702c', (.5, .5), .6)
	c.glow((.5, .5), .36, '#ffe0a0', .6)
	lies(c, thing('needle', thread='#c01810'), fill=1.04, roll=40, lift=1.4)
	c.rays((.74, .22), '#fff4d8', 8, .30, .9, 1, .3, .01, .6)


@item('herdhorn')
def herdhorn(c):
	"""Everybody who hears it runs"""
	c.depth(DARK, '#8c4a20', (.6, .4), .6)
	for i in range(3): c.ring((.74, .34), .17 + i * .13, '#ffd898', .95 - i * .2, None, .014, 0, .3, i, .80, .42)
	lies(c, thing('horn'), (-6, 8), .96, at=(.47, .54), lift=1.4)


@item('oathlink')
def oathlink(c):
	"""Two rings, and neither comes off alone"""
	c.depth(DARK, '#5c3c3c', (.5, .5), .6)
	c.core((.5, .5), .07, '#ffb070', .7)
	lies(c, thing('links', tone=[dict(base='#f0b848'), dict(base='#b8c0c8', other='#7a848c', dark='#22282c', edge='#ffffff')]), (0, 6), .92, lift=1.35)
	c.rays((.5, .5), '#ffe8c0', 8, .26, .8, 1, .3, .01, .6)


@item('stitchedshroud')
def stitchedshroud(c):
	"""Somebody was let out of it again"""
	c.depth(DARK, '#4c6068', (.5, .5), .6)
	lies(c, thing('shroud'), (-10, 6), .90, roll=8, lift=1.15, key_=100)
