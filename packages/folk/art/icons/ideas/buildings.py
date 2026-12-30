"""
Every building, as one comes to it at dusk: taken from the finished model, before the sky of its own land, with something of what is done there in the air about it.
When a hall was built anew, run `make.py -- buildings` again
"""
import numpy as np

from ideas import icon
from stage import file, shot, thing

# deep, the pale sky, the mist at its foot, the light in its windows
SKIES = dict(
	brinehold=('#060b0a', '#5c7468', '#5a7066', '#ffc870'), coldforge=('#0d0504', '#7a3c24', '#4c2c22', '#ff7a2a'), windhollow=('#0d0e10', '#807a6c', '#8a7654', '#ffd890'),
	mothveil=('#0a0716', '#5e4e8c', '#6a5a98', '#ffcf80'), dreadmarrow=('#0a0505', '#6a3026', '#4c2c26', '#ff6a2a'), neutral=('#0b0b0b', '#625c50', '#5a5246', '#ffe0a0')
)


# ================================================================ what is in the air
def smoke(c, tone, at=(.5, .3)): c.smoke([(at[0], at[1]), (at[0] + .10, at[1] * .5), (at[0] - .04, -.06)], (.03, .13), tone[2], .75, 3)
def sparks(c, tone, at=(.5, .4)): c.sparks(at, '#ffd090', 40, .5, .006, -90, 80)
def rain(c, tone): c.streaks((.5, .4), 100, '#c8dcd4', 40, 1.0, .25, .35, 5, .5)
def moon(c, tone, at=(.24, .22)): c.core(at, .10, '#e4d8ff', .7)
def dust(c, tone): c.smoke([(-.1, .80), (.4, .72), (1.1, .84)], .08, tone[2], .55, 7)
def lightning(c, tone): c.bolt([(.16, -.05), (.24, .22), (.14, .52)], '#a8c8ff', .007, .9, 4, 4)
def lamps(c, tone): c.motes(tone[3], 18, .007, .9, 3)
def fire(c, tone): c.glow((.5, .6), .3, tone[3], .30)
def wisps(c, tone): c.motes('#d8f0e8', 22, .006, .7, 5)
def none(c, tone): pass


# race: id: (from how far round, how high one looks, how much of it is seen, what is in the air behind, before)
SEEN = dict(
	brinehold=dict(
		tidehold=(28, 14, .92, moon, none), brinekeep=(-26, 12, .92, rain, none), drownedthrone=(14, 9, .92, moon, wisps), saltinghouse=(36, 16, .95, smoke, none), pressyard=(-34, 20, .92, none, rain),
		kingsgrave=(10, 12, .92, moon, wisps), rustworks=(32, 14, .92, smoke, sparks), drowningwell=(-16, 24, .92, none, wisps), wreckpen=(40, 16, .92, rain, none), breakerdock=(-38, 16, .92, none, rain),
		gibbetlight=(20, 6, .96, moon, lamps), bloodpool=(-8, 30, .92, none, wisps)
	),
	coldforge=dict(
		ashhall=(30, 14, .92, smoke, none), ironhearth=(-24, 12, .92, smoke, sparks), blackfurnace=(16, 8, .92, smoke, sparks), cinderstore=(-34, 16, .95, none, sparks), slagpit=(24, 26, .92, none, fire),
		pyreofnames=(-12, 10, .92, smoke, sparks), quenchworks=(38, 14, .92, smoke, none), burningchapel=(-20, 8, .92, smoke, fire), smeltyard=(34, 18, .92, none, sparks), giantmould=(-36, 14, .92, smoke, fire),
		slagspout=(18, 6, .96, none, sparks), bellows=(-30, 16, .95, none, sparks)
	),
	windhollow=dict(
		hidehall=(32, 16, .92, none, dust), stormhall=(-26, 12, .92, lightning, none), thunderseat=(14, 9, .92, lightning, dust), carrioncart=(-40, 14, .95, none, dust), bloodingring=(22, 28, .92, none, dust),
		skyburial=(-14, 10, .92, none, none), bonecarver=(36, 14, .92, smoke, none), skindrum=(-22, 20, .92, lightning, none), vultureroost=(28, 8, .92, none, none), breakingpen=(-34, 18, .92, none, dust),
		impaler=(40, 10, .95, none, none), howlingmast=(12, 6, .96, lightning, none)
	),
	mothveil=dict(
		silkhollow=(26, 12, .92, moon, none), duskcourt=(-24, 12, .92, moon, lamps), palepalace=(12, 8, .92, moon, lamps), larderweb=(-34, 14, .95, none, none), needlehouse=(30, 14, .92, none, lamps),
		palecradle=(-10, 12, .92, moon, none), poisonloom=(36, 16, .92, none, none), whispershrine=(-28, 10, .92, moon, lamps), cocoonnursery=(20, 16, .92, none, lamps), thorncage=(-36, 12, .92, moon, none),
		watchingtree=(16, 6, .96, moon, none), blindlantern=(-18, 8, .95, none, lamps)
	),
	dreadmarrow=dict(
		maw=(24, 14, .92, smoke, none), marrowgate=(-22, 10, .92, none, sparks), throneofpromises=(12, 8, .92, smoke, sparks), corpseheap=(-34, 18, .95, none, none), flayingyard=(32, 20, .92, none, none),
		vowstone=(-12, 10, .92, none, sparks), bonemill=(36, 14, .92, smoke, none), choiroftongues=(-26, 10, .92, none, none), stitchingfloor=(26, 22, .92, none, none), birthingpit=(-16, 28, .92, none, fire),
		gazingskull=(18, 6, .95, smoke, none), gravefurnace=(-32, 12, .95, smoke, sparks)
	),
	neutral=dict(
		kilnwall=(28, 12, .95, none, sparks), powderkeg=(-24, 14, 1.0, none, sparks), packwain=(-36, 14, .95, none, dust), goldvein=(24, 18, .95, none, lamps), markstone=(20, 8, .96, none, none),
		meetstone=(-22, 8, .96, moon, none), meetstone_broken=(26, 12, .96, none, dust), heartstone=(-14, 10, .96, none, wisps)
	)
)
# (whose model has another name)
MODEL = dict(kilnwall='kiln_wall', powderkeg='powder_keg', heartstone='firststone')
# (whose somebody put up: seen in their light)
OF = dict(kilnwall='coldforge', powderkeg='coldforge', packwain='windhollow')


def building(name, race, side, high, much, behind, before):
	def paint(c):
		land = OF.get(name, race)
		tone = SKIES[land]
		c.depth(tone[0], tone[1], (.62 if side > 0 else .38, .42), .58)
		# (a paler ground behind them: at the size of a key the outline is all one has)
		c.glow((.5, .46), .40, tone[1], .55)
		behind(c, tone)
		c.show(shot(file(MODEL.get(name, name), people=None if land == 'neutral' else land), 'middle', -much * (1.2 if much > .94 else 1.11), (side, high), light=land, lamps=dict(key_=150, rim_=330, fill_=34)), lift=1.4, air=1.15, edge=.8)
		c.rim(tone[3], .6)
		c.smoke([(-.1, .96), (.5, .91), (1.1, .97)], .08, tone[2], .65, 2)
		before(c, tone)
	icon('buildings', name, race if race != 'neutral' else 'marks', colour=.84)(paint)


for race_, all_ in SEEN.items():
	for name_, seen_ in all_.items(): building(name_, race_, *seen_)


@icon('buildings', 'tree', 'marks')
def tree(c):
	"""One tree of the wood, and the others behind it"""
	c.depth('#070a08', '#4c564a', (.5, .35), .55)
	for i, x in enumerate((.10, .26, .78, .93)): c.line([(x, 1.0), (x + .02, .5), (x - .02, -.05)], .022 + .008 * (i % 2), '#141a14', .8, 'lay')
	c.show(shot([thing('tree', (0, 0, -.1)), thing('ground', (0, 0, -.22), base='#2c3424', other='#1a2016', rough=.10)], (0, 0, .50), 1.9, (0, 6), light='neutral', lamps=dict(key_=120)))
	c.smoke([(-.1, .95), (.5, .90), (1.1, .96)], .09, '#5a6656', .7, 2)
