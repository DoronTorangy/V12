"""Brinehold: what the sea took and gave back. Drowned green, rust and tar, foam that is nearly grey"""
import numpy as np

from ideas import icon
from stage import file, gear, shot, thing

DEEP, FAR, FOAM, WATER, PALE = '#050a0a', '#3f554c', '#dfe6da', '#46685c', '#a8c4b6'
RACE = 'brinehold'


def ours(name, clip='Idle_A', at=0.0, turn=0, **more): return file(name, clip, at, turn=(0, 0, turn), people=RACE, **more)


# ================================================================ what the soldiers do
@icon('abilities', 'pikewall', RACE)
def pikewall(c):
	"""Three pikes set against whatever comes, and the shell they are set behind"""
	c.depth(DEEP, '#5a6a60', (.35, .30), .6)
	c.smoke([(-.1, .5), (.5, .42), (1.1, .55)], .2, '#6a786c', .5, 2)
	pikes = [gear('reef_pike', (x, y, z), (0, a, 0), 1.0, RACE) for x, y, z, a in ((.30, .25, -.9, -36), (.36, 0, -.95, -20), (.44, -.25, -1.0, -5))]
	c.show(shot([*pikes, gear('shell_shield', (.30, -.60, -.25), (0, 0, 14), 1.0, RACE)], (-.02, -.1, .28), 1.50, (-10, 4), light=RACE, lamps=dict(key_=150)), lift=1.35)
	c.rim(PALE, .6)


@icon('abilities', 'pearlmend', RACE)
def pearlmend(c):
	"""A pearl that shines in the hollow of a hand"""
	c.depth(DEEP, FAR, (.45, .35), .5)
	c.rays((.47, .40), '#e8e4cc', 11, .55, .45, 3)
	c.show(shot([thing('hand', (0, 0, -.35), (-38, 0, -8), how='cup', of='dead', cuff='tarred'), thing('ball', (0, -.30, .20), size=.20, glow='#fff2d8', heat=5)], (0, -.2, .06), 1.35, (8, 16), light=RACE, lamps=dict(key_=70)), glow='#c8d8c0')
	c.lit_by((.47, .50), .26, '#fff0c8', .8)
	c.core((.48, .38), .075, '#fff0cc', .8)
	c.motes('#fff4d8', 18, .006, .8, 1, (.48, .38), .3)


@icon('abilities', 'brine', RACE)
def brine(c):
	"""The great ray over the fog, and what drips from its mouth has already eaten into the planks below"""
	c.depth(DEEP, FAR, (.6, .3), .55)
	c.show(shot([thing('planks', (0, .1, -.55), (-58, 0, 12), broken=.3, of='tarred')], (0, 0, -.35), 2.0, (0, 10), light=RACE))
	c.splash((.46, .62), .34, '#7c8a5a', 4, 13, .95, FOAM, .55)
	c.smoke([(.40, .60), (.46, .34), (.40, .06)], (.06, .16), '#b4bea0', .55, 3)
	c.drops((.46, .55), '#8c9a62', 26, .32, .022, -90, 100, 4, .2, FOAM)
	c.cracks((.46, .66), .30, '#d8dcae', .5, 3, 9, .006, .5, '#0c0f08')


@icon('abilities', 'undertow', RACE)
def undertow(c):
	"""A whirl in black water, and a hand that will not come up again"""
	c.depth(DEEP, '#34483f', (.5, .7), .5)
	for i, (wide, much) in enumerate(((.60, .35), (.47, .5), (.34, .65), (.21, .8))): c.ring((.5, .70), wide, PALE, much, wide * .36, .016, 4, .8, i, i * .23, .82)
	c.show(shot([thing('hand', (0, 0, 0), (0, 12, 14), how='reach', of='dead', tone=dict(base='#8a9484'))], 'palm', 1.42, (0, 2), light=RACE, off=(0, .03)))
	c.dark(np.clip((c.y - .72) * 8, 0, 1) * .55, '#081210')
	c.splash((.5, .76), .26, WATER, 5, 13, .9, FOAM, .34)
	c.drops((.5, .70), PALE, 30, .32, .012, -90, 90, 2, .2)


@icon('abilities', 'harborlight', RACE)
def harborlight(c):
	"""A harbour's lamp in fog: whoever sees it is home"""
	c.depth('#060a09', '#55665a', (.5, .45), .5)
	c.glow((.5, .52), .42, '#e8b868', .75)
	c.show(shot([thing('lantern', of='rust', glow='#ffcf88', strength=9)], (0, 0, .02), 1.75, (12, 4), light=RACE, lamps=dict(key_=60)))
	c.lit_by((.5, .52), .2, '#ffc070', .5)
	c.core((.5, .55), .05, '#ffcc80', .7)
	c.smoke([(-.1, .82), (.5, .74), (1.1, .86)], .14, '#7c8a7c', .55, 6)


@icon('abilities', 'spoutbrine', RACE)
def spoutbrine(c):
	"""The light on its gibbet spits: a rope of salt water through the dark"""
	c.depth(DEEP, FAR, (.65, .3), .5)
	c.show(shot([file('gibbetlight', people=RACE)], 'top', -.80, (28, -4), light=RACE, off=(.12, .24)))
	c.swing([(.60, .32), (.34, .34), (.14, .52), (.05, .84)], .16, FOAM, .8, .7, 2)
	c.splash((.12, .84), .24, '#6a8a7c', 2, 11, .9, FOAM, .6)
	c.drops((.16, .74), FOAM, 40, .34, .012, -40, 150, 3, .22)


# ================================================================ Tidesworn
@icon('abilities', 'breaker', RACE)
def breaker(c):
	"""The anchor of the king as it lands, and the sea it lands in"""
	c.depth('#040909', '#4a6458', (.62, .30), .55)
	c.streaks((.5, .3), 74, '#9ab4a8', 12, .5, .5, .35, 1)
	c.splash((.44, .76), .60, WATER, 3, 15, .95, FOAM, .58)
	c.show(shot([gear('anchor_maul', turn=(180, 24, 0), people=RACE)], 'tip', 1.05, (20, 8), 0, light=RACE, off=(-.06, -.12)))
	c.rim('#d4e4d8', .7)
	c.splash((.42, .82), .30, '#8ca89a', 8, 13, .8, FOAM, .42)
	c.drops((.44, .74), '#c4d2c6', 60, .52, .016, -90, 140, 5, .18)
	c.sparks((.44, .74), '#ffe0b0', 26, .4, .005, -90, 150)


@icon('abilities', 'standfast', RACE)
def standfast(c):
	"""A shell full of arrows that has not gone back a foot"""
	c.depth(DEEP, '#66766a', (.4, .4), .55)
	c.streaks((.75, .3), 158, '#c0ccc0', 9, .5, .4, .4, 2)
	arrows = [thing('arrow', at, (a, b, 0), .55, head='rust', long=1.0) for at, a, b in (((-.34, -.66, .42), -74, -20), ((.22, -.70, .50), -72, 14), ((-.06, -.72, .06), -80, -6), ((.34, -.66, -.02), -88, 24), ((-.40, -.68, -.06), -86, -24))]
	c.show(shot([gear('shell_shield', (0, 0, 0), (0, 0, 0), 1.55, RACE), *arrows], (-.02, -.2, .12), 1.62, (-22, 10), light=RACE, lamps=dict(key_=150)), lift=1.3)
	c.rim(PALE, .6)
	c.drops((.5, .92), '#3a4a40', 20, .3, .02, -90, 160, 1, .1)


@icon('abilities', 'highwater', RACE)
def highwater(c):
	"""A wave as high as a house, and the masts it brings with it"""
	c.depth('#040808', '#5c7064', (.3, .2), .55)
	c.line([(.78, .72), (.66, .06)], .016, '#0c1210', .9, 'lay')
	c.line([(.56, .26), (.84, .18)], .010, '#0c1210', .9, 'lay')
	c.show(shot([file('wave_crest', people=RACE)], 'middle', -.80, (-32, 8), light=RACE, lamps=dict(key='#d8dccc')), haze=('#4c665a', .42))
	c.rim(FOAM, .8)
	c.swing([(1.02, .66), (.70, .30), (.36, .26), (.14, .50)], .15, FOAM, .55, .5, 4)
	c.drops((.26, .42), FOAM, 70, .5, .014, 150, 130, 4, .24)
	c.smoke([(-.1, .95), (.5, .88), (1.1, .96)], .12, '#b8c4b8', .6, 3)


# ================================================================ Krakenbride
@icon('abilities', 'grasp', RACE)
def grasp(c):
	"""Two arms out of the water, closing on what stands between them"""
	c.depth(DEEP, FAR, (.5, .4), .5)
	c.glow((.5, .5), .22, '#b8c8b4', .6)
	c.show(shot([file('hawkflint', 'Hit_A', .4, (0, .1, .15), (0, 0, 20), .55)], 'middle', 1.75, (0, 4), light=RACE, off=(0, -.02)), haze=('#2c3a34', .45))
	c.show(shot([ours('krakenarm', 'Melee_2H_Attack_Chop', .45, 60, place=(-.95, -.2, -.5)), ours('krakenarm', 'Melee_2H_Attack_Slice', .40, -70, place=(1.0, .1, -.5))], (0, 0, .72), 2.9, (0, 6), light=RACE), air=.3)
	c.rim(PALE, .6)
	c.splash((.5, .94), .44, WATER, 2, 15, .9, FOAM, .25)


@icon('abilities', 'inkcloud', RACE)
def inkcloud(c):
	"""Ink in the water, and an eye that sees very well in it"""
	c.depth('#040606', '#4c6054', (.5, .5), .6)
	c.show(shot(thing('eye', iris='#d0b040', skin='dead', slit=False, lids=.62, tone=dict(base='#4a3a4c', other='#2c2434')), (0, 0, 0), 2.1, (-6, 0), -8, light=RACE))
	for i, line in enumerate((((-.1, .10), (.40, .06), (1.1, .22)), ((-.1, .92), (.5, .88), (1.1, .78)), ((.02, .0), (.10, .5), (-.02, 1.0)), ((1.0, .0), (.90, .5), (1.02, 1.0)))): c.smoke(line, .24, '#07070a', 1.0, i, .16, (.1, .1), True)
	c.motes('#a8b8a8', 14, .006, .5)


@icon('abilities', 'krakenrise', RACE)
def krakenrise(c):
	"""It comes up itself: a mouth, and arms all round it"""
	c.depth(DEEP, '#50665a', (.5, .3), .55)
	arms = [ours('krakenarm', 'Melee_2H_Attack_Chop', .1 + i * .12, turn, place=(x, y, -1.0), size=s) for i, (x, y, turn, s) in enumerate(((-1.25, .3, 40, 1.15), (-.72, .9, 20, 1.3), (.75, .9, -30, 1.3), (1.30, .3, -60, 1.1)))]
	c.show(shot(arms, (0, 0, .5), 3.3, (0, 4), light=RACE), haze=('#3c5248', .2))
	c.show(shot(thing('jaws', of='flesh', open_=.72, tone=dict(base='#5a3a4a', other='#33222e', dark='#0c0508')), (0, 0, -.1), 2.5, (0, 14), light=RACE, off=(0, -.14)), air=.3)
	c.splash((.5, .96), .55, WATER, 6, 17, .9, FOAM, .24)
	c.drops((.5, .80), FOAM, 50, .6, .013, -90, 160, 3, .2)


# ================================================================ Whalebane
@icon('abilities', 'reelin', RACE)
def reelin(c):
	"""An iron with its line taut, and somebody's blood on the barbs"""
	c.depth(DEEP, FAR, (.7, .3), .5)
	c.line([(.34, .66), (.70, .30), (1.05, .02)], .010, '#b8a070', 1.0, 'lay')
	c.show(shot([thing('arrow', (0, 0, 0), (0, -128, 0), 1.0, of='tarred', head='rust', barbed=True, long=1.0, feather='#4a4030')], 'tip', 1.05, (-14, 8), light=RACE, off=(-.28, -.24)))
	c.rim(PALE, .6)
	c.drops('tip', '#8a100c', 34, .34, .018, 135, 110, 2, .12, '#ffb0a0')
	c.streaks((.5, .5), 135, '#cfdccf', 10, .4, .5, .5, 3)


@icon('abilities', 'runthrough', RACE)
def runthrough(c):
	"""A lance that has gone through a shield as if nobody stood there"""
	c.depth(DEEP, '#58665a', (.7, .3), .55)
	c.streaks((.5, .5), 152, '#d8e0d0', 16, .7, .6, .6, 5)
	c.show(shot([thing('shield', (0, 0, 0), (0, 0, 34), .82, split=True, boss=False), gear('whale_lance', (.75, -.35, .40), (0, -118, 34), 1.0, RACE)], (-.08, -.1, .02), 1.62, (6, 6), light=RACE, lamps=dict(key_=160)), lift=1.45)
	c.rim(FOAM, .8)
	c.sparks((.45, .52), '#ffd8a0', 50, .5, .006, 150, 100, tail=8)


@icon('abilities', 'lastiron', RACE)
def lastiron(c):
	"""The one iron he kept, and the head it was meant for"""
	c.depth('#040606', '#566658', (.6, .3), .5)
	c.rays((.52, .40), '#f0f0d8', 13, .8, .55, 6, hole=.12, thin=.8)
	c.show(shot([thing('skull', (0, 0, 0), (6, 0, -22), 1.0, jaw=20), gear('whale_lance', (.95, -.62, 1.02), (0, -133, 24), 1.0, RACE)], (.02, -.1, .10), 1.50, (0, 4), light=RACE, lamps=dict(key_=130)), lift=1.25)
	c.rim('#fff4d8', .8)
	c.sparks((.48, .42), '#ffe8b0', 44, .5, .006, 135, 160, tail=8)
	c.core((.49, .41), .03, '#fff0c8', .9)


# ================================================================ what is on them
@icon('buffs', 'shelled', RACE)
def shelled(c):
	"""A shell, cracked and grown over, that still holds"""
	c.depth('#060b0a', '#4e6256', (.5, .5), .5)
	c.glow((.5, .5), .36, '#c0ccb0', .55)
	c.show(shot(thing('scallop'), (0, -.1, .02), 1.62, (-16, 14), 8, light=RACE), glow='#8aa494')
	c.rim('#e0ead8', .7)
	c.drops((.40, .60), '#6a1410', 9, .16, .012, 80, 40, 3, .3, '#d08070')


@icon('buffs', 'harbored', RACE)
def harbored(c):
	"""Whatever comes down breaks over their head, and does not reach it"""
	c.depth('#060b0a', '#4c6458', (.5, .5), .55)
	c.streaks((.5, .12), 96, '#c8dcd0', 40, .9, .3, .7, 3)
	c.dark(np.clip((.42 - np.hypot(c.x - .5, c.y - .66)) * 14, 0, 1) * .55)
	c.glow((.5, .62), .30, '#f0b860', .75)
	c.show(shot(thing('helmet', turn=(0, 0, -14), of='rust', tone=dict(base='#8a5a34')), (0, 0, 0), 2.05, (0, 4), light=RACE, off=(0, -.14), lamps=dict(key='#ffd8a0', key_=130)), air=.2)
	for much, thick in ((1.0, .030), (.6, .07)): c.ring((.5, .66), .86, '#ffe4b0', much, .86, thick, 0, .2, 2, .54, .42)
	for i, x in enumerate((.20, .34, .5, .66, .80)): c.splash((x, .66 - (.43 ** 2 - (x - .5) ** 2) ** .5), .11, '#d8ece0', i, 7, .9, '#ffffff', .6)


@icon('buffs', 'brined', RACE)
def brined(c):
	"""Salt has grown up a boot: it does not come off the ground"""
	c.depth('#070906', '#5c6448', (.6, .6), .5)
	c.show(shot([thing('boot'), *[thing('crystals', (x, y, .0), size=s, of='shell', seed=k, cracks=0, base='#c8ccb0', other='#8a9470') for k, (x, y, s) in enumerate(((-.42, -.22, .42), (-.08, -.26, .55), (.30, -.24, .48), (.46, -.1, .36)))]], (-.02, 0, .40), 1.32, (-24, 9), -4, light=RACE, lamps=dict(key_=80, low_=60, low='#a8b860')))
	c.glow((.5, .98), .5, '#98a850', .4, .2)
	c.drops((.4, .5), '#8c9a62', 18, .3, .014, 90, 60, 2, .3, FOAM)


@icon('buffs', 'dragged', RACE)
def dragged(c):
	"""An ankle, and what has it"""
	c.depth('#050808', '#50604f', (.5, .5), .5)
	c.show(shot([thing('boot', (0, 0, .15), (0, -14, 0), mud=False), thing('hand', (.22, -.24, .06), (-8, -14, 176), .86, how='hold', of='dead', bony=.3)], (.05, 0, .48), 1.25, (-14, 6), light=RACE, lamps=dict(key_=80, low_=70, low='#6a8a5a')))
	c.dark(np.clip((c.y - .82) * 7, 0, 1) * .7, '#060c0a')
	for wide in (.44, .30): c.ring((.5, .88), wide, PALE, .6, wide * .22, .014, 0, .8, 3)
	c.drops((.5, .86), PALE, 20, .3, .012, -90, 80, 2, .2)


@icon('buffs', 'inked', RACE)
def inked(c):
	"""An eye with ink run into it"""
	c.depth('#060707', '#4c5a4c', (.5, .5), .5)
	c.show(shot(thing('eye', iris='#9aa84a', skin='dead', lids=.60, veins=1.8), (0, 0, 0), 1.75, (6, 0), 6, light=RACE, lamps=dict(key_=80)))
	for x, long, wide in ((.24, .34, .05), (.36, .46, .085), (.70, .62, .10), (.82, .36, .05)):
		c.line([(x + .06, -.05), (x + .02, .18), (x, .20 + long)], wide, '#08080c', 1.0, 'lay', (0, .45))
		c.glow((x - wide * .2, .18 + long), .012, '#a8b4c0', .8, .04)
	c.smoke([(-.1, .02), (.5, .06), (1.1, .0)], .16, '#07070a', 1.0, 3, .14, (.1, .1), True)
	c.drops((.6, .5), '#0a0a0e', 12, .4, .020, 90, 60, 4, .25, '#9aa4b0')


@icon('buffs', 'steadfast', RACE)
def steadfast(c):
	"""An anchor that lies in the rock and will lie there"""
	c.depth('#060a09', '#5a685c', (.5, .35), .55)
	c.glow((.5, .4), .32, '#d8c898', .5)
	c.show(shot([gear('anchor_maul', (0, 0, 1.25), (180, 0, 24), 1.0, RACE), thing('ground', (0, 0, .10), of='stone', rough=.22, lumps=.4, cracks=2.0, gap=.04)], (0, 0, .62), 1.65, (0, 8), light=RACE))
	c.rim('#e8e0c0', .6)
	c.motes('#e8d8a8', 16, .006, .7)


@icon('buffs', 'dared', RACE)
def dared(c):
	"""All that a dared one sees: red, and one face to hit"""
	c.depth('#0e0404', '#6a1c14', (.5, .5), .5)
	c.rays((.5, .48), '#ff5038', 13, .8, .4, 2, hole=.2)
	c.show(shot(ours('tidesworn'), 'look', ('looksize', .86), (0, -4), light=RACE, lamps=dict(key='#ff7a58', rim='#ff3a28', other='#ff3a28', key_=80, low_=60, low='#ff2a18')), haze=('#8a1a10', .18))
	c.dark(np.clip(((c.x - .5) ** 2 + (c.y - .5) ** 2) ** .5 * 2.4 - .7, 0, 1) * .7, '#1a0202')


@icon('buffs', 'thrown', RACE)
def thrown(c):
	"""Off their feet, over a sea that came up under them"""
	c.depth('#05090a', '#506458', (.5, .3), .55)
	c.show(shot([file('gustcleaver', 'Death_A', .30, (0, 0, 0), (0, -58, 30))], 'middle', -1.02, (0, 0), 0, light='neutral', off=(0, .10)))
	c.splash((.5, .92), .5, WATER, 4, 15, .95, FOAM, .4)
	c.streaks((.5, .66), -90, FOAM, 14, .6, .4, .5, 3)
	c.drops((.5, .8), FOAM, 50, .6, .014, -90, 80, 6, .12)


@icon('buffs', 'submerged', RACE)
def submerged(c):
	"""Under the water, where nobody gets at them: a lamp lit, and a hammer at work"""
	c.depth('#030707', '#38544a', (.5, .1), .6)
	c.rays((.5, -.1), '#b8d0b8', 9, 1.0, .5, 4, hole=.1, thin=2.4)
	c.show(shot(ours('netmender', 'Hammering', .35, 20), 'chest', 1.55, (24, 6), light=RACE, lamps=dict(key_=60)), haze=('#2c4a40', .38))
	c.line([(-.05, .13), (.25, .10), (.6, .15), (1.05, .11)], .014, FOAM, .7)
	c.motes('#d8ecdc', 34, .010, .6, 3)


# ================================================================ what they find out
@icon('upgrades', 'whettedbarbs', RACE)
def whettedbarbs(c):
	"""Three barbed irons, the middle one just off the stone"""
	c.depth('#080a08', '#4a5244', (.6, .3), .5)
	c.show(shot([thing('arrow', (x, y, -1.05), (0, a, 0), 1.0, head=h, barbed=True, long=1.0, of='tarred') for x, y, a, h in ((.10, .1, -24, 'rust'), (-.10, .1, 24, 'rust'), (0, -.12, 0, 'steel'))], (0, 0, .02), .95, (0, 4), light=RACE, lamps=dict(key_=130)))
	c.rays((.46, .30), '#ffffff', 4, .24, .8, 1, .4, .004, .5)
	c.sparks((.58, .52), '#ffd890', 40, .42, .005, 40, 70, tail=8)


@icon('upgrades', 'thickshell', RACE)
def thickshell(c):
	"""A shell being riveted with bronze"""
	c.depth('#080a08', '#4c5648', (.4, .3), .5)
	c.show(shot([thing('scallop', (0, 0, 0), (-14, 0, 0), 1.0), thing('hammer', (1.05, -.65, -.30), (0, -52, 24), .72, head='rust', of='tarred')] + [thing('ball', (x, -.40, z), size=.055, of='bronze') for x, z in ((-.42, .10), (-.22, .24), (0, .29), (.22, .24))], (.10, -.1, .06), 1.85, (-10, 12), light=RACE))
	c.sparks((.52, .40), '#ffd090', 40, .4, .006, -120, 120, tail=7)
	c.core((.52, .40), .022, '#ffd090', .8)


@icon('upgrades', 'deepshell', RACE)
def deepshell(c):
	"""A shell that winds in and in"""
	c.depth('#060a09', '#4c5c50', (.5, .6), .5)
	c.show(shot(thing('whorl', turn=(0, 0, -16)), (0, 0, .02), 1.95, (-8, 8), light=RACE))
	c.rim('#e0e8d4', .6)
	c.motes(PALE, 12, .006, .5)


@icon('upgrades', 'springtide', RACE)
def springtide(c):
	"""The full moon draws the water up"""
	c.depth('#040808', '#44584e', (.42, .26), .5)
	c.core((.40, .27), .125, '#dfe4cc', .75)
	c.show(shot([file('wave_crest', people=RACE)], 'middle', -.95, (24, 6), light=RACE, off=(.03, -.22), lamps=dict(key='#d8dccc')), haze=('#3c5248', .25))
	c.rim(FOAM, .9)
	c.beam((.40, .60), (.36, 1.0), (.04, .20), '#dce8d0', .5, .1)
	c.drops((.5, .62), FOAM, 34, .4, .010, -90, 140, 2, .2)


@icon('abilities', 'tidewater', RACE)
def tidewater(c):
	"""The pool runs over, and a shell comes up in it whole"""
	c.depth('#060b0a', '#4c6458', (.5, .3), .5)
	c.show(shot(thing('scallop'), (0, 0, 0), 1.70, (0, 8), light=RACE, off=(0, .10), lamps=dict(key_=130, low_=60, low='#8a2a1c')))
	c.rim('#d8ece0', .7)
	for wide in (1.05, .76, .48): c.ring((.5, .82), wide, '#c8e4d8', .8, wide * .24, .014, 0, .4, int(wide * 9))
	c.splash((.5, .82), .62, '#6a1c14', 4, 13, .9, '#d8a090', .30)
	c.drops((.5, .74), '#5a7c6c', 34, .5, .016, -90, 130, 3, .3, '#e8fff4')
