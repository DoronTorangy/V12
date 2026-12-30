"""
The faces of the folk, for the HUD, the talk of the films and the wall of the trophy room (`public/images/folk/<id>.webp`): each near, turned a little away, lit hard from one side, before the dark land
of its people, 512 dots a side: whoever is chosen looks out of the largest place of the board. Beasts and engines are the game's own models made rounder; who has a human face is drawn as the posters draw them, with every hair, and no two alike:
which way each looks, by what light, how old, how scarred is said here, by name
"""
import json
import os
import zlib

import numpy as np

from ideas import icon
from portraits import SHOTS
from stage import file, folk, shot

HERE = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(HERE, '..', '..', '..', 'src', 'folk.json')) as told: KNOWN = json.load(told)

# how one is seen where nothing is said here: `side`: from how far round, `high`: from how high, `sees`: how much of them, `off`: where in the picture
SEEN = dict(
	brinewing=dict(side=-32, high=26, sees=1.45, off=(.20, -.20)),
	harborshell=dict(side=-52, high=4, sees=1.15),
	goreram=dict(side=-34, high=4, sees=1.15, off=(0, -.06)),
	gloomstag=dict(side=-38, sees=.74, off=(0, .04)),
	cragtalon=dict(side=-34, sees=1.12, off=(-.04, 0), own=(.52, .36, .26)),
	sporelobber=dict(side=24, sees=2.0, off=(0, -.22)),
	embermaw=dict(side=-40, high=8),
	bonewright=dict(side=-30, sees=1.05),
	# (Windhollow: hide and bone, not all of them in the yellow of their banner)
	boltwain=dict(own=(.50, .34, .22)),
	thunderram=dict(own=(.56, .50, .44)),
	stormroc=dict(own=(.44, .48, .54)),
	steppehorse=dict(side=-46, sees=.80, off=(-.04, .02), own=(.42, .30, .20), lamps=dict(key='#b4c4dc', other='#8a8478', key_=95)),
	krakenarm=dict(side=20, sees=.70, off=(-.04, -.16), roll=-14),
)


# Who has a human face. `side`, `high`, `roll`: from where one looks; `head`: how they hold it (nodding, turned, leaning); `lids`: how far their eyes are shut; `hair`, `skin`: its colour, how light it is;
# `wears`: the colour of their cloth, where it is not their people's; `scar`: lines, in heads from between the eyes; `lamp`: from how far round the strong light comes; `sees`: how much of them, where a crown needs room (else all the same); `edge`, `lift`: how bright their outline and all of them, who is dark or veiled; `holds`: what they have in their hands, where that would hide them
NEAR = dict(
	# ---- Brinehold: salt, wet hair, faces the sea has worn
	barbcaster=dict(side=34, high=2, roll=-4, head=(2, 10, 4), hair='#a0522c', scar=((.10, .24), (.15, .02), (.13, -.20)), lamp=70),
	deepcaller=dict(side=30, high=0, head=(-2, 0, 0), lids=6, hair='#3c4a44', skin=1.0, lamp=70, low=50, sees=.80),
	krakenbride=dict(side=26, high=6, roll=6, head=(4, 8, -8), lids=10, hair='#4f6a58', skin=.95, lamp=20, sees=.76),
	netmender=dict(side=-24, high=-6, head=(-6, 4, 3), hair='#b8a88c', skin=.85, lamp=-10, low=30, sees=.80),
	pearlseer=dict(side=-4, high=2, head=(-4, 0, -6), lids=26, hair='#c8d0c0', skin=1.0, lamp=40, sees=.82),
	reefpiker=dict(side=-46, high=-4, roll=-3, head=(-4, 12, 0), hair='#8a7a58', skin=.72, scar=((-.22, -.06), (-.10, -.14), (-.06, -.24)), lamp=-20),
	shoalguard=dict(side=20, holds=(), high=0, head=(6, 4, -3), hair='#2c2a26', scar=((-.16, .20), (-.10, -.02)), lamp=100),
	tidesworn=dict(side=-18, high=-4, head=(8, -4, 0), lids=12, hair='#eef0ee', skin=.86, lamp=0, low=30, sees=.82),
	whalebane=dict(side=20, high=-10, head=(0, 10, 3), hair='#f0eee6', skin=.74, scar=((-.20, .04), (-.14, -.16)), lamp=60, low=44, sees=.84),
	salt_villager_1=dict(side=-26, high=0, head=(-8, 0, 4), hair='#8e8a80', skin=.70, lamp=10),
	salt_villager_2=dict(side=22, high=0, roll=4, head=(-10, 4, 8), lids=4, hair='#c4c0b4', skin=.78, lamp=80),
	salt_villager_3=dict(side=-12, high=12, head=(-10, 6, -6), hair='#a87a44', skin=.98, lamp=30),
	# ---- Coldforge: soot, and the fire from below
	ashraker=dict(side=22, high=0, head=(10, 0, 5), lids=8, hair='#6a6058', skin=.58, lamp=60, low=40),
	cinderhart=dict(side=-20, high=-6, head=(-6, -4, 0), hair='#c44a1c', skin=.86, lamp=0, sees=.80),
	emberwright=dict(side=34, high=-4, head=(0, 6, -4), hair='#4a3a34', lamp=90, low=36, sees=.80),
	fusewick=dict(side=-30, high=6, roll=8, head=(-4, 10, 10), lamp=20, low=40, sees=.80),
	glazemother=dict(side=-46, high=4, head=(4, 10, -4), lids=8, hair='#d8d0c4', skin=.86, lamp=-10, sees=.80),
	kilnback=dict(side=-14, high=-2, head=(4, 0, 6), lamp=40, low=30, sees=.76),
	pyrecantor=dict(side=14, high=-10, head=(-12, 0, 0), lamp=110, low=44, sees=.80),
	shardrunner=dict(side=30, high=-6, roll=-6, head=(-24, 8, -4), hair='#8a2c14', lamp=70, sees=.78),
	slagbarrel=dict(side=-24, holds=(), high=2, roll=4, head=(2, 6, -5), hair='#b06a34', skin=.78, lamp=0, sees=.78),
	kiln_child_1=dict(side=-14, high=4, head=(-6, -4, 3), hair='#7a3a1e', skin=1.0, lamp=-10, low=30),
	kiln_child_2=dict(side=34, high=10, roll=-5, head=(-8, 14, -6), hair='#d09048', skin=.70, scar=((.06, .04), (.16, -.02), (.20, -.10)), lamp=100),
	kiln_child_3=dict(side=4, high=14, head=(-12, 0, 8), hair='#4a2c1c', skin=1.0, lamp=50),
	kiln_mother=dict(side=24, high=-4, roll=-4, head=(-12, 6, -6), lids=8, hair='#8a6a4c', skin=.98, lamp=60, low=30),
	# ---- Windhollow: weather, bone and one yellow thing each
	drumcaller=dict(side=30, wears='#7a5a40', high=-6, head=(6, 6, 4), lids=10, hair='#d8d4c8', skin=.62, lamp=80, sees=.86),
	flockhand=dict(side=-30, wears='#a89a80', high=2, head=(-6, 4, 4), hair='#6a4a30', skin=.86, lamp=0),
	galesinger=dict(side=6, wears='#6a7078', high=-10, head=(-14, 0, -4), lids=20, hair='#a8a49c', skin=.92, lamp=60, sees=.82),
	gustcleaver=dict(side=-20, wears='#5a3e2c', high=0, roll=3, head=(8, -4, 0), hair='#38241a', skin=.62, scar=((.12, .22), (.10, .0), (.18, -.18)), lamp=100, sees=.80),
	hawkflint=dict(side=34, wears='#5c4a3a', high=2, head=(4, 10, 0), lids=12, hair='#8a7a68', skin=.64, scar=((-.08, .22), (-.16, .06)), lamp=60, sees=.80),
	herdfather=dict(side=-14, wears='#8a7a62', high=-8, head=(-4, 0, 0), lids=4, hair='#ccc4b2', skin=.95, lamp=-10, low=50, sees=.92),
	hornrider=dict(side=-12, wears='#8a6c4c', high=-4, head=(-8, -4, 0), hair='#6a4a34', skin=1.25, lamp=-20, low=60, sees=.66, edge=1.0, lift=1.7),
	hornrider_hessa=dict(side=24, wears='#b0a288', high=-4, roll=-3, head=(0, 6, 5), hair='#b8a88e', skin=.78, scar=((-.20, .02), (-.08, -.10), (.02, -.12)), lamp=90, sees=.76),
	hornrider_kell=dict(side=-44, wears='#5a4634', high=-10, roll=6, head=(-10, 20, -8), hair='#8c4420', skin=.90, lamp=30, sees=.66),
	kell=dict(side=10, wears='#70543a', high=2, head=(12, 0, 8), lids=12, hair='#3e2018', skin=.70, scar=((.14, -.04), (.20, -.20)), lamp=110, sees=.66),
	kitelancer=dict(side=-22, wears='#9a8e78', high=2, roll=-5, head=(-4, -4, -4), hair='#7a5034', skin=.98, lamp=-20, low=26, sees=.74),
	skyquiver=dict(side=16, wears='#586068', holds=(), high=0, head=(-2, 4, -6), hair='#1e1a1c', skin=.88, lamp=70, sees=.80),
	stormshepherd=dict(side=-30, wears='#8c7656', high=-8, head=(-2, 4, 0), hair='#8a4424', skin=.92, scar=((-.14, .24), (-.12, .02), (-.18, -.14)), lamp=0, low=40, sees=.86),
	# ---- Mothveil: pale, large-eyed, lamps from below
	duskneedle=dict(side=-44, high=0, head=(6, 8, 0), lids=6, hair='#4a4452', skin=.80, lamp=0, sees=.78),
	duskregent=dict(side=16, high=-6, head=(4, 0, -3), lids=10, hair='#d4ccd8', skin=.72, lamp=100, sees=.84),
	gloomstitch=dict(side=34, high=8, roll=6, head=(10, 8, 8), lamp=60, low=34, sees=.86),
	hushweaver=dict(side=-6, high=2, head=(10, 0, 6), lids=30, hair='#8a7aa0', skin=.92, lamp=30, sees=.80),
	lampkeeper=dict(side=30, high=6, head=(12, 10, 0), hair='#b8a078', skin=.74, lamp=130, low=60, low_colour='#ffc060', sees=.80),
	palewing=dict(side=-18, high=8, roll=-5, head=(-6, 8, -6), hair='#f0ece4', skin=1.05, lamp=20, sees=.80),
	silkreaver=dict(side=34, high=-2, head=(0, 10, 4), lids=8, lamp=80, sees=.84),
	silkspinner=dict(side=-26, high=0, head=(-10, 4, 4), hair='#3a2c3a', skin=.70, lamp=-10, sees=.78),
	veildancer=dict(side=20, high=-4, roll=4, head=(-6, 6, -8), hair='#c4b4d8', skin=.86, lamp=90, sees=.82),
	wood_child_1=dict(side=34, high=8, head=(-4, 10, 0), hair='#6a4c3a', skin=.96, lamp=70),
	wood_child_2=dict(side=-4, high=14, head=(-10, 0, 6), hair='#d8c8a0', skin=1.05, lamp=40, low=30),
	wood_mother=dict(side=-28, high=2, roll=4, head=(8, 6, -8), hair='#a87440', skin=.88, lamp=0),
	wood_elder=dict(side=30, high=12, head=(-10, 6, 6), lids=12, hair='#e0dcd8', skin=.66, lamp=110),
)


def sea(c, r):
	"""Fog on black water, a mast or two that went down in it"""
	c.depth('#050908', '#46544a', (r.uniform(.55, .8), .34), .55)
	for _ in range(2):
		x, lean = r.uniform(.05, .95), r.uniform(-.12, .12)
		c.line([(x, 1.0), (x + lean, .05)], .012, '#0a1210', .6, 'lay')
		c.line([(x + lean * .7 - .14, .30), (x + lean * .7 + .14, .26)], .007, '#0a1210', .55, 'lay')
	c.smoke([(-.1, .80), (.5, .66), (1.1, .78)], .20, '#5a665a', .55, 1)
	c.rain('#a8c4b8', 100, 40, .10, .16)


def kiln(c, r):
	"""Smoke over a kiln that burns low"""
	x = r.uniform(.60, .90)
	c.depth('#0a0605', '#40261c', (x, .60), .5)
	c.glow((x, .98), .34, '#e8581c', .42, .20)
	c.smoke([(x, .95), (x - .10, .55), (x + .06, .10)], (.16, .34), '#2a2220', .7, 2, .24)
	c.motes('#ff9a48', 22, .006, .8)


def steppe(c, r):
	"""Storm cloud down to the grass, one strip of light under it"""
	c.depth('#0c0c0d', '#6a6660', (r.uniform(.2, .8), .30), .55)
	y = r.uniform(.60, .74)
	c.glow((r.uniform(.6, .9), y), .55, '#d89a4a', .55, .06)
	c.smoke([(-.1, .22), (.5, .16), (1.1, .30)], .22, '#26282c', .8, 3)
	c.dark(np.clip((c.y - y - .04) * 9, 0, 1) * .75)


def wood(c, r):
	"""Trunks in a violet haze, a moon somewhere behind them"""
	x = r.uniform(.60, .85)
	c.depth('#07050f', '#4c3c74', (x, .30), .5)
	c.glow((x, .26), .20, '#c8b4f0', .55)
	for _ in range(5):
		at, lean = r.uniform(0, 1), r.uniform(-.08, .08)
		c.line([(at, 1.05), (at + lean, -.05)], r.uniform(.012, .034), '#0c0818', .7, 'lay')
	c.motes('#ffe0a0', 16, .005, .7)


def pit(c, r):
	"""Coal smoke, and ribs of something great that burnt there"""
	c.depth('#060405', '#4a2a26', (r.uniform(.25, .75), .60), .5)
	c.glow((r.uniform(.2, .8), 1.05), .5, '#c02a10', .55, .24)
	for k in range(4):
		x = .55 + k * .16 + r.uniform(-.03, .03)
		c.line([(x + .10, 1.0), (x + .12, .55), (x - .06, .14)], .016, '#0a0607', .6, 'lay')
	c.smoke([(-.1, .30), (.5, .42), (1.1, .20)], .22, '#2a2224', .7, 5)
	c.motes('#ff7a38', 14, .005, .7)


LANDS = dict(brinehold=sea, coldforge=kiln, windhollow=steppe, mothveil=wood, dreadmourn=pit)
# hard from one side, next to nothing from the other
# (a little from below as well: half of them wear something with a brim)
LAMPS = dict(key_=115, rim_=240, other_=38, fill_=12, low_=10, low='#d8c8b4', air=.20)


def human(name, race):
	said = NEAR[name]
	own = dict(flush=.35, tone=dict(skin=(said.get('skin', .8), 1.0)))
	if 'wears' in said: own['owner'] = said['wears']
	if 'hair' in said: own.update(dyes=dict(hair=said['hair']))
	own['tone']['hair'] = (1.15, 1.0)
	nod, turn, lean = said['head']
	lamps = dict(LAMPS, key_=150, fill_=20, low_=said.get('low', 14), turn=said['lamp'] - 30)
	if 'low_colour' in said: lamps['low'] = said['low_colour']

	@icon('faces', name, race, contrast=1.05, whole=True)
	def paint(c):
		LANDS[race](c, np.random.RandomState(zlib.crc32(name.encode()) % 97))
		one = folk(name, holds=said.get('holds'), own=own, scar=said.get('scar', ()), pose=dict(hed=(nod, turn, lean), lids=(said.get('lids', 0), 0, 0)))
		c.show(shot(one, 'face', -said.get('sees', .74), (said['side'], said['high']), said.get('roll', 0), 85, race, (0, -.02), lamps=lamps), air=.8, edge=said.get('edge', .6), lift=said.get('lift', 1.25))


def beast(name, race):
	r = np.random.RandomState(zlib.crc32(name.encode()) % 9973)
	old = SHOTS.get(name, {})
	plain = dict(side=r.choice((-1, 1), p=(.3, .7)) * r.uniform(16, 40), high=r.uniform(-6, 8), sees=old.get('size', 1.0) * r.uniform(.80, .95), off=(0, -old.get('up', 0)), roll=r.uniform(-6, 6))
	said = {**plain, **SEEN.get(name, {})}

	@icon('faces', name, race, contrast=1.05, whole=True)
	def paint(c):
		LANDS[race](c, np.random.RandomState(len(name) * 31 + int(said['side'] * 10) % 97))
		one = file(name, people=race if name in KNOWN['folk'] else None, own=said.get('own'), round=race != 'dreadmourn')
		c.show(shot(one, 'look', ('looksize', said['sees']), (said['side'], said['high']), said['roll'], 85, race, said['off'], lamps={**LAMPS, **said.get('lamps', {})}), air=.5)


for each, about in {**KNOWN['folk'], **KNOWN.get('town', {})}.items(): (human if each in NEAR else beast)(each, about['race'])


def land_of(race):
	"""The same land with nobody before it: what is behind the living face in the HUD"""
	@icon('lands', race, race, corners=.4)
	def paint(c): LANDS[race](c, np.random.RandomState(5))


for each in LANDS: land_of(each)
