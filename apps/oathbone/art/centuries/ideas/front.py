"""What those do who stand in front and who come out of the woods: Orsen, Aldrec, Maren, Corm, Liss, Bram, Ashka, Vesh, Ghesh, Mother Rend"""
import math

from helps import DARK, lies
from ideas import icon
from stage import file, framed, gear, moved, shot, thing

SEA, FOAM, EMBER, STEPPE, DUSK, RED = '#3f6a60', '#dfe6da', '#a8481a', '#8a7440', '#5a3a98', '#8a1e16'


def does(name): return icon('abilities', name, 'heroes')


# ================================================================ Orsen
@does('countedhouses')
def countedhouses(c):
	"""His shield, and a light on it for each house that fell"""
	c.depth(DARK, SEA, (.5, .5), .6)
	lies(c, gear('shell_shield', people='brinehold'), (0, 4), .94, light='brinehold')
	for k in range(5):
		a = math.radians(-158 + k * 34)
		c.core((.5 + .30 * math.cos(a), .60 + .34 * math.sin(a)), .036, '#ffd070', 1.0)


@does('hawser')
def hawser(c):
	"""The rope of his anchor, and the knot that holds"""
	c.depth(DARK, '#4a6a80', (.5, .4), .6)
	c.streaks((.5, .5), 140, '#d0e4f0', 14, .6, .6, .6, 2)
	lies(c, thing('coil'), (-20, 10), .96, at=(.5, .5), light='brinehold')
	c.show(framed(file('fx_anchor', size=.3, people='brinehold'), (0, 4), .74, (.5, .52), 24, 'brinehold', lamps=dict(key_=170)), lift=1.7)
	c.rim('#d4e4e8', .7)


# ================================================================ Aldrec
@does('ballast')
def ballast(c):
	"""The iron they sank him with: the hotter, the less of him is left"""
	c.depth('#0a0404', RED, (.5, .6), .6)
	lies(c, thing('coal', size=.62, heat=9.0, ring=True, glow='#ff2a14'), (-10, 10), .96, light='brinehold', lift=1.5)


@does('keelcut')
def keelcut(c):
	"""The crown's blade goes round, and its edge is the worst of it"""
	c.depth('#030a0c', '#2c7a80', (.4, .4), .6)
	c.swing([(.02, .34), (.24, .84), (.66, .90), (.98, .52)], .22, '#a0fff0', 1.0, .9, 3)
	lies(c, gear('drowned_crownblade', people='brinehold'), (0, 4), 1.15, at=(.58, .40), roll=42, light='brinehold', lift=1.6)
	c.rim('#c0fff4', .8)
	c.drops((.5, .84), FOAM, 40, .5, .014, 20, 120, 3)


# ================================================================ Maren
@does('longthrust')
def longthrust(c):
	"""The point, and all the way it came"""
	c.depth(DARK, SEA, (.7, .3), .6)
	c.streaks((.5, .5), 138, '#f0fff4', 34, .9, .8, .9, 2, .006)
	c.show(shot(gear('reef_pike', turn=(0, 48, 0), people='brinehold'), 'tip', .95, (0, 4), light='brinehold', off=(.22, .22), lamps=dict(key_=170)), lift=1.6)
	c.rim('#ffffff', .8)
	c.core((.80, .22), .05, '#e0fff0', .9)


@does('deadreef')
def deadreef(c):
	"""Coral, and somebody in it"""
	c.depth(DARK, '#2a5a68', (.5, .5), .6)
	lies(c, [thing('crystals', (0, .1, -.2), of='shell', many=15, wide=.62, tall=1.15, seed=4, base='#f06a5a', other='#a82a3a', edge='#ffd0c0', cracks=0), thing('helmet', (0, -.34, -.10), size=.62, of='bronze', plume=False)], (0, 8), .98, light='brinehold', lift=1.5)
	c.rim('#ffc0b0', .6)


@does('vault')
def vault(c):
	"""The pike in the ground, and she over it"""
	c.depth(DARK, '#8a8450', (.5, .2), .6)
	c.swing([(.02, .80), (.16, .28), (.50, .10), (.84, .26), (.97, .72)], .15, '#fff0b0', .95, .7, 2)
	lies(c, thing('bentpole'), (0, 4), .84, at=(.47, .54), light='brinehold', lift=1.6)
	c.smoke([(.15, .97), (.5, .90), (.85, .97)], .10, '#b0a480', .8, 2)


@does('saltmarsh')
def saltmarsh(c):
	"""A line, and nobody crosses it"""
	c.depth(DARK, '#40525c', (.5, .3), .6)
	pikes = [gear('reef_pike', (x, 0, -.7), (0, a, 0), 1.0, 'brinehold') for x, a in ((-.62, 24), (-.2, 24), (.22, 24), (.2, -24), (-.22, -24), (.62, -24))]
	c.show(shot(pikes, (0, 0, .1), 2.0, (0, 6), light='brinehold', lamps=dict(key_=150)), lift=1.4)
	c.beam((-.05, .80), (1.05, .80), (.035, .035), '#7ae0ff', 1.0, 1.0)
	c.sparks((.5, .80), '#d0f4ff', 40, .6, .007, -90, 160)


# ================================================================ Corm
@does('stapled')
def stapled(c):
	"""A piece of him, and it may be picked up again"""
	c.depth(DARK, '#8a5a3a', (.5, .5), .6)
	c.glow((.5, .9), .5, '#ffb060', .7, .18)
	lies(c, thing('sherd', staples=3, glaze='#c8763a'), (-16, 8), .88, roll=-16, at=(.5, .48), light='coldforge', lift=1.5)


@does('lid')
def lid(c):
	"""Down it comes"""
	c.depth(DARK, '#9a6a34', (.5, .6), .6)
	c.streaks((.5, .2), 90, '#ffe8c0', 18, .7, .4, .8, 3)
	lies(c, thing('lid'), (0, 16), .88, at=(.5, .48), roll=-10, light='coldforge', lift=1.4)
	for wide in (.70, .98): c.ring((.5, .80), wide, '#ffd090', .8, wide * .26, .020, 0, .6, 3)
	c.smoke([(-.05, .88), (.5, .96), (1.05, .88)], .12, '#c8a070', .9, 3)


@does('roll')
def roll(c):
	"""A jar as big as a house, on its side"""
	c.depth(DARK, '#3a7a88', (.5, .4), .6)
	c.streaks((.4, .5), 180, '#d8f4f4', 26, .8, .7, .8, 2)
	lies(c, thing('pot', of='clay', turn=(0, 76, 20), lid=True), (0, 6), .80, at=(.58, .48), light='coldforge', lift=1.5)
	for wide in (.38, .46): c.ring((.58, .48), wide, '#e0ffff', .8, None, .016, 0, .5, 4, .45, .35)
	c.smoke([(-.1, .92), (.4, .86), (1.0, .95)], .12, '#a89878', .9, 2)


@does('takenin')
def takenin(c):
	"""Somebody is in there, and looks out"""
	c.depth(DARK, '#7a4a78', (.5, .5), .6)
	lies(c, thing('pot', of='clay', turn=(24, 0, 0)), (0, 14), .98, at=(.5, .56), light='coldforge', lift=1.35)
	for x in (.43, .57): c.core((x, .25), .034, '#ffe070', 1.0)


# ================================================================ Liss
@does('curtain')
def curtain(c):
	"""One, two, and the third is the one that goes through"""
	c.depth(DARK, '#7a3a78', (.5, .5), .6)
	for k, (x, much, wide) in enumerate(((.24, .45, .07), (.46, .6, .08), (.74, 1.0, .15))): c.swing([(x + .16, .04), (x - .04, .34), (x - .04, .66), (x + .14, .97)], wide, ('#c890e0', '#d8a0f0', '#ffe0ff')[k], much, .9, k, .3)
	c.sparks((.72, .5), '#ffe0ff', 24, .3, .007, 0, 80)


@does('through')
def through(c):
	"""In at the front, out at the back"""
	c.depth(DARK, '#3a3a9a', (.6, .4), .6)
	c.show(shot(file('hawkflint', 'Hit_A', .4, turn=(0, 0, 20)), 'middle', -1.5, (0, 2), light='mothveil', lamps=dict(key_=110)), haze=('#2a2460', .25), lift=1.3)
	c.swing([(-.05, .90), (.30, .62), (.62, .36), (1.05, .08)], .13, '#c8c0ff', 1.0, 1.0, 2)
	c.core((.50, .47), .07, '#d8d0ff', 1.0)
	c.sparks((.5, .47), '#e8e4ff', 40, .5, .008, -45, 90)


@does('drawnveil')
def drawnveil(c):
	"""A face behind silk, and whatever comes stops there"""
	c.depth('#0c0812', '#a85a98', (.5, .5), .6)
	lies(c, thing('mask', of='pale', mouth=True), (0, 2), .74, light='mothveil')
	for x in (.20, .36, .52, .68, .84): c.swing([(x - .06, -.05), (x + .03, .30), (x - .03, .66), (x + .05, 1.05)], .17, '#ffb8ec', .34, .25, int(x * 10), .5)
	c.ring((.5, .5), .46, '#ffe0f8', .9, None, .018, 0, .2, 2)


@does('moontails')
def moontails(c):
	"""Her wings' tails, all the way round"""
	c.depth('#04040e', '#33308a', (.5, .5), .6)
	for k in range(3):
		a = k * math.tau / 3
		line = [(.5 + r * math.cos(a + t), .5 + r * math.sin(a + t)) for r, t in ((.14, 0), (.26, .7), (.36, 1.4), (.43, 2.1))]
		c.swing(line, .17, '#d8d0ff', 1.0, .9, k, .4)
	c.ring((.5, .5), .47, '#a89aff', .9, None, .020, 0, .3, 1)
	lies(c, thing('sign_moon'), (0, 0), .30, light='mothveil', lift=1.6)


@does('onlydance')
def onlydance(c):
	"""Two faces, and the rest of the world is gone"""
	c.depth('#0c0206', '#a0184a', (.5, .5), .55)
	c.ring((.5, .5), .46, '#ff6a9a', 1.0, None, .024, 0, .2, 4)
	lies(c, thing('mask', of='bone', turn=(0, 0, 38)), (0, 2), .60, at=(.32, .48), roll=-8, lift=1.4)
	lies(c, thing('mask', of='tarred', turn=(0, 0, -38), tone=dict(base='#4a3a6a', other='#2a2044', edge='#d8b8ff')), (0, 2), .60, at=(.68, .52), roll=8, lift=1.7)


# ================================================================ Bram
@does('longroad')
def longroad(c):
	"""A wheel that has not stopped since spring"""
	c.depth(DARK, STEPPE, (.5, .4), .6)
	c.streaks((.3, .5), 180, '#ffe8b0', 30, .8, .8, .9, 4)
	lies(c, thing('wheel'), (-30, 6), .84, at=(.58, .48), light='windhollow', lift=1.5)
	c.smoke([(-.1, .92), (.4, .84), (.9, .95)], .12, '#c0a470', .9, 2)


@does('gravemoss')
def gravemoss(c):
	"""What grows out of the dead, and is good for the living"""
	c.depth('#060a04', '#4a7a2a', (.5, .6), .6)
	lies(c, [thing('skull', (0, 0, .05), (0, 0, -20), .80, of='bone', tone=dict(base='#8aa05a', other='#4a6a2c', dark='#1c2a10', edge='#e0f0a8')), thing('mushrooms', (.40, -.20, -.40), size=.55), thing('mushrooms', (-.48, -.10, -.42), size=.45), thing('ground', (0, 0, -.5), of='mud', wide=2, deep=1.4, base='#3a5a22', other='#22380f', wet=0)], (0, 8), 1.15, at=(.5, .54), lift=1.4)
	c.motes('#d8ff90', 40, .010, 1.0, 3, (.5, .45), .45)


# ================================================================ Ashka
@does('bankedcoals')
def bankedcoals(c):
	"""Four of them, kept for later"""
	c.depth('#0c0504', '#5a2414', (.5, .6), .6)
	at = ((.30, .62), (.68, .64), (.50, .34), (.5, .78))
	for k, (x, y) in enumerate(at): c.show(moved(shot(thing('coal', turn=(k * 50, k * 80, 20), seed=k + 1), (0, 0, 0), 3.1, (0, 10), light='coldforge'), x - .5, y - .5), lift=1.5, glow='#ff7a20')
	c.glow((.5, .6), .5, '#ff6a1c', .35)


@does('burntquills')
def burntquills(c):
	"""A fan of feathers, and every one of them burns"""
	c.depth('#100402', EMBER, (.5, .8), .6)
	quills = [thing('feather', (1.0 * math.sin(math.radians(a)), .03 * k, 1.0 * math.cos(math.radians(a))), (0, a, 0), .9, colour='#ff9a3a', other='#a82a10', glow='#ff7a20') for k, a in enumerate((-58, -29, 0, 29, 58))]
	lies(c, quills, (0, 2), 1.0, at=(.5, .46), light='coldforge', lift=1.4)
	c.core((.5, .96), .10, '#ffb040', 1.0)
	c.sparks((.5, .9), '#ffc060', 60, .7, .007, -90, 140)


# ================================================================ Vesh
@does('sixeyes')
def sixeyes(c):
	"""All six are open"""
	c.depth('#060208', '#3c1448', (.5, .5), .6)
	for x, y, big in ((.31, .64, 1.9), (.69, .64, 1.9), (.18, .36, 2.9), (.82, .36, 2.9), (.39, .24, 3.5), (.61, .24, 3.5)):
		c.show(moved(shot(thing('ball', of='ice', size=.5, base='#a00c1c', other='#50040c', edge='#ff9a9a', rough=.05, dents=0), (0, 0, 0), big, (0, 0), light='mothveil'), x - .5, y - .5), lift=1.9, glow='#ff2038')


@does('drawnblades')
def drawnblades(c):
	"""Twice, before the first is felt"""
	c.depth('#0a0206', '#7a1440', (.5, .5), .6)
	c.swing([(.04, .10), (.34, .30), (.66, .62), (.95, .95)], .15, '#ffb0c8', 1.0, 1.0, 1)
	c.swing([(.96, .10), (.66, .32), (.36, .62), (.05, .95)], .15, '#ffe0ea', 1.0, 1.0, 2)
	c.core((.5, .48), .06, '#ffd0e0', 1.0)
	c.drops((.5, .5), '#a01020', 34, .44, .018, 90, 180, 4, .1, '#ffb0b0')


# ================================================================ Ghesh
@does('scythesnap')
def scythesnap(c):
	"""Both arms shut"""
	c.depth(DARK, '#6a7a24', (.5, .4), .6)
	lies(c, [thing('scythe', (-.62, 0, 0), (0, 12, 0)), thing('scythe', (.62, .1, 0), (0, 12, 180))], (0, 4), 1.05, at=(.5, .52), light='mothveil', lift=1.6)
	c.core((.5, .22), .055, '#f0ffa0', 1.0)
	c.sparks((.5, .22), '#f4ffb0', 36, .4, .008, tail=7)


@does('deadbranch')
def deadbranch(c):
	"""A dead tree. It has two eyes"""
	c.depth('#050706', '#4a5a50', (.5, .35), .6)
	c.smoke([(-.1, .9), (.5, .84), (1.1, .92)], .14, '#708070', .7, 3)
	lies(c, thing('tree'), (0, 4), 1.05, at=(.5, .48), light='mothveil')
	for x in (.445, .555): c.core((x, .50), .032, '#c8ff3a', 1.0)


@does('shedhusk')
def shedhusk(c):
	"""Nobody is in it any more"""
	c.depth(DARK, '#74703a', (.5, .5), .6)
	c.streaks((.85, .5), 0, '#fff8c0', 16, .5, .5, .7, 3)
	lies(c, thing('husk'), (12, 4), .98, light='mothveil', lift=1.3)


@does('thicket')
def thicket(c):
	"""In or out, it has thorns both ways"""
	c.depth('#040804', '#2c5a24', (.5, .5), .6)
	lies(c, thing('thorns', drip=False), (0, 6), 1.02, light='mothveil', lift=1.5)
	c.rim('#c0ff90', .5)


# ================================================================ Mother Rend
@does('everyoneschild')
def everyoneschild(c):
	"""It has its mother's teeth"""
	c.depth('#0a0404', '#7a3a34', (.5, .5), .6)
	c.show(shot(file('rendling', 'Idle_A', .2, people='dreadmourn'), 'look', ('looksize', 1.5), (-18, 4), light='dreadmourn', lamps=dict(key_=140)), lift=1.5)


@does('ribstride')
def ribstride(c):
	"""She runs on them"""
	c.depth('#0a0405', '#8a2a20', (.5, .4), .6)
	c.streaks((.3, .5), 180, '#ffc8a8', 26, .8, .7, .8, 2)
	lies(c, thing('ribs', of='bone'), (-24, 4), .94, at=(.54, .5), roll=14, light='dreadmourn', lift=1.5)
	c.smoke([(-.1, .94), (.4, .88), (1.0, .96)], .10, '#7a4038', .8, 3)
