"""
What Brinehold is made of, and what the sea has done to it. Paints first (each lays itself on a card), then things to put on a body.

A drowned kingdom that is still standing: whatever they wear has been under water and was fetched up again. Three things say so on each of them: the
line the last tide left at their knees (`finish`), rust that runs down from every nail (`weep`), and what has begun to grow on them (`barnacles`,
`coral`, `weed`).

There are two of each of them, and `now()` says which is being made:

- `salt`: how they are most of the time
- `laststand`: after Lantern Harbor. Burnt, bandaged, short of half their plates, a ship's blanket about them. They have no land any more
"""
import math

import numpy as np

import trinkets
from brush import blur, bump, curve, far, mix, noise, rgb, span
from form import V, lock, tube
from kiln import bindings, fringe, frayed, on_limb, patch, threads
from model import unit
from stuff import bone, cloth, drape, full, leather, metal, metres, stitches, strands, wood

STATE = {'of': 'salt'}
OTHERS = ('laststand',)


def now(*states):
	"""Which state is being made; or whether it is one of these"""
	return STATE['of'] in states if states else STATE['of']


# ------------------------------------------------------------------ colours
OIL, BRONZE, VERDIGRIS, BROWNED = '#56534f', '#3f5751', '#577a70', '#54473a'
IRON, RUST, RUSTBRIGHT = '#65696a', '#6b4232', '#8c5437'
CANVAS, LINEN, CORD, TARRED = '#918a79', '#a39b8a', '#84725a', '#51463f'
WHALE, CORAL, SHELL, FISH, WEED = '#aca28d', '#98948a', '#8d897d', '#83928f', '#4d5640'
SALT, TAR, DARK, SLIME = '#d3dad5', '#2b2626', '#1d1a1b', '#46574a'
BLOOD = '#54241f'
# (the owner's colour is laid over these: the lightness of the grey is all that is left of it)
TEAM, TEAMDARK = '#a8a8a8', '#484848'
# (what shines on them, and there is little of it: a light that has come down through deep water)
DROWNED, DROWNEDEDGE = '#d6fbee', '#4fae9c'


def drowned_light(c, much, around=0.0, strong=1.0):
	"""The pale light of what lies deep: `much` (0 to 1) at each place, its glow on what is `around` it"""
	much = np.clip(np.asarray(much, 'f4'), 0, 1)
	c.lay(DROWNEDEDGE, np.clip(around, 0, 1) * .5, 'light')
	c.lay(DROWNEDEDGE, span(much, .02, .45))
	c.lay(DROWNED, span(much, .40, .95))
	c.shines(much * strong)


# ------------------------------------------------------------------ what grows
def cells(x, y, size, seed=0):
	"""Dots strewn over it, no two the same: how far each place is from the nearest one's middle (in `size`s), a number (0 to 1) of that one, and the turn it lies in"""
	a, b = x / size + 40, y / size + 40
	i, j = np.floor(a), np.floor(b)
	chance = lambda p, q, k: np.mod(np.sin(p * 127.1 + q * 311.7 + (seed + k) * 7.31) * 43758.5453, 1)
	best, which, turn = np.full(np.shape(x), 1e9), np.zeros(np.shape(x)), np.zeros(np.shape(x))
	for s in (-1, 0, 1):
		for t in (-1, 0, 1):
			p, q = i + s, j + t
			dx, dy = p + .5 + (chance(p, q, 0) - .5) * .8 - a, q + .5 + (chance(p, q, 5) - .5) * .8 - b
			d = np.hypot(dx, dy)
			near = d < best
			best = np.where(near, d, best)
			which = np.where(near, chance(p, q, 9), which)
			turn = np.where(near, np.arctan2(dy, dx), turn)
	return best.astype('f4'), which.astype('f4'), turn.astype('f4')


def barnacled(c, much=.5, size=.017, on=None, where=None):
	"""Barnacles, in clusters, thickest at the edges: `much` of it covered. `where`: more of them there (0 to 1)"""
	x, y = metres(c)
	k = np.asarray(full(c, on), 'f4')
	crowd = noise(x, y, .10, c.seed + 101, 3) + .16 * span(c.edge('lrtb'), .07, .0) + (0 if where is None else .35 * np.asarray(where, 'f4'))
	least = mix(.95, .42, much)
	there = span(crowd, least, least + .10) * k
	d, which, turn = cells(x, y, size, c.seed + 3)
	own = .24 + .26 * which
	on_ = span(crowd, least + .04 * which, least + .05 * which + .02) * k
	# (the crust they stand on)
	c.lay('#8d8a7e', there * .45 * span(noise(x, y, .012, c.seed + 9, 2), .3, .6))
	shape = np.clip(1 - d / own, 0, 1)
	c.lay((.45, .43, .44), np.exp(-(np.maximum(d - own, 0) / .10) ** 2) * on_ * .40, 'times')
	body = c.cover((d - own) * size) * on_
	c.lay(mix(rgb('#7d786c'), rgb('#9c978a'), which[..., None]), body)
	c.lay('#6d675c', body * span(np.sin(turn * 7 + which * 9), .1, .8) * .45)
	c.lay('#aba698', body * np.exp(-((shape - .52) / .10) ** 2) * .5)
	c.lay('#3a3431', body * span(shape, .62, .74) * .85)
	c.high = c.high + .0035 * body * np.abs(np.sin(np.clip(shape * 1.35, 0, 1) * math.pi)) ** .8
	return c


def furred(c, much=.5, on=None):
	"""A green slime of weed, in the low places and downward"""
	x, y = metres(c)
	run = noise(x, y * .25, .028, c.seed + 111, 3)
	broad = noise(x, y, .11, c.seed + 113, 3)
	c.lay(SLIME, span(broad * .6 + run * .4, .62 - .16 * much, .74 - .12 * much) * .62 * np.asarray(full(c, on), 'f4'))
	return c


# ------------------------------------------------------------------ metal that has been under water
def weep(c, spots, long=.10, wide=.012, much=.8):
	"""Rust that has run down from each of these places"""
	for i, (x, y) in enumerate(spots):
		down = (c.y - y) * c.down
		own = long * (.65 + .7 * abs(math.sin(i * 2.7 + c.seed)))
		t = np.clip(down / own, 0, 1)
		side = c.x - x + .004 * np.sin(down * 60 + i)
		run = np.exp(-(side / (wide * (.55 + .45 * t))) ** 2) * span(down, -.006, .004) * (1 - t) ** .8
		c.lay(RUST, run * much)
		c.lay(RUSTBRIGHT, np.exp(-(side / (wide * .35)) ** 2) * span(down, -.004, .004) * (1 - t) ** 1.5 * much * .6)
	return c


def rusted(c, much=.5, on=None, sides='lrtb'):
	"""Rust where water stood, and the streaks of it, thickest at the edges"""
	x, y = metres(c)
	k = np.asarray(full(c, on), 'f4')
	patch_ = noise(x, y * .62, .105, c.seed + 121, 4, .52) + .15 * span(c.edge(sides), .06, .0)
	run = noise(x, y * .13, .013, c.seed + 123, 3) * .55 + noise(x, y * .35, .07, c.seed + 125, 3) * .45
	least = mix(.86, .48, much)
	c.lay(RUST, span(patch_, least - .05, least + .13) * .74 * k)
	c.lay(RUSTBRIGHT, span(patch_, least + .06, least + .22) * span(noise(x, y, .02, c.seed + 127, 3), .35, .65) * .50 * k)
	c.lay('#4a2c24', span(patch_, least + .15, least + .24) * .55 * k)
	c.lay(RUST, span(run, least - .16, least + .02) * .42 * k)
	c.high = c.high - .0010 * span(patch_, least, least + .10) * k
	return c


def bronze(c, tone=BRONZE, on=None, green=.5, rust=.0, sides='lrtb'):
	"""
	Bronze that has lain in salt water: brown where hands go, green everywhere else, pale crust in the hollows, eaten along its edges. `green`: how much of
	the pale crust there is
	"""
	x, y = metres(c)
	base, k = rgb(tone), np.asarray(full(c, on), 'f4')
	metal(c, base, on, .55, .7, dark=base * np.array((.52, .55, .54), 'f4'), sheen=.45)
	# (big clouds of brown, where the metal still shows)
	bare = noise(x, y, .12, c.seed + 131, 4, .55)
	c.lay(BROWNED, span(bare, .47, .70) * .74 * k)
	c.lay('#83704e', span(bare, .66, .82) * .40 * k)
	# (the pale crust: it creeps downward and stops with an edge)
	crust = noise(x, y * .55, .095, c.seed + 133, 4, .55) + .15 * span(c.edge(sides), .05, 0)
	least = mix(.80, .46, green)
	c.lay(VERDIGRIS, span(crust, least - .03, least + .14) * .55 * k)
	c.lay('#7a978d', np.exp(-((crust - least - .035) / .014) ** 2) * .22 * k)
	c.high = c.high + .0012 * span(crust, least, least + .05) * k
	run = noise(x, y * .11, .011, c.seed + 135, 3)
	c.lay('#6c897f', span(run, .60, .78) * span(c.v, .0, .3) * .30 * k)
	c.lay(base * .42, span(run, .40, .22) * .36 * k)
	pit = noise(x, y, .008, c.seed + 137, 2) * span(noise(x, y, .09, c.seed + 138, 3), .46, .62)
	c.lay(base * .50, span(pit, .64, .78) * .42 * k)
	c.high = c.high - .0010 * span(pit, .64, .78) * k
	if rust: rusted(c, rust, on, sides)
	return c


def iron(c, tone=IRON, on=None, rust=.55, sides='lrtb'):
	"""Iron, grey, pitted by salt, and rusting while you look at it"""
	x, y = metres(c)
	base, k = rgb(tone), np.asarray(full(c, on), 'f4')
	metal(c, base, on, .75, 1.0, dark=base * .55, sheen=.45)
	pit = noise(x, y, .010, c.seed + 141, 3) * span(noise(x, y, .09, c.seed + 142, 3), .42, .60)
	c.lay(base * .52, span(pit, .56, .72) * .45 * k)
	c.high = c.high - .0010 * span(pit, .56, .72) * k
	return rusted(c, rust, on, sides)


def eaten(c, sides='lrtb', deep=.010, on=None):
	"""Its edges gone: thin, dark and brown where the salt has been at them, a thread of light where the metal is new"""
	x, y = metres(c)
	k = np.asarray(full(c, on), 'f4')
	d = c.edge(sides) - deep * (.10 + 1.7 * span(noise(x, y, .030, c.seed + 151, 3), .38, .76))
	gone = c.cover(d)
	c.lay('#40352e', gone * k * .85)
	c.lay(RUST, gone * k * span(noise(x, y, .014, c.seed + 152, 2), .45, .7) * .6)
	c.high = c.high - .0026 * gone * k
	c.lay('#bcc4b6', np.exp(-(d / .0020) ** 2) * k * .42)
	return c


def riveted(c, spots, r=.007, long=.08):
	"""Iron nails, each with its rust under it"""
	weep(c, spots, long, r * 1.5)
	for x, y in spots:
		d = np.hypot(c.x - x, c.y - y)
		c.lay((.35, .30, .30), np.exp(-(np.maximum(d - r, 0) / (r * .5)) ** 2) * .75, 'times')
		on = c.cover(d - r)
		c.lay('#7d6a5c', on)
		c.lay('#b9a897', on * np.exp(-(((c.x - x) / r + .25) ** 2 + ((c.y - y) * c.down / r + .35) ** 2) / .16) * .8)
		c.high = c.high + np.sqrt(np.clip(1 - (d / r) ** 2, 0, 1)) * r * .5
	return c


def shellribs(c, many, deep=.006, dark=.42):
	"""The ribs of a shell, spreading from the top of the card, worn flat here and there"""
	x, y = metres(c)
	s = (c.u - .5) * 2 + .05 * (noise(x, y, .10, c.seed + 161, 2) - .5)
	rib = np.abs(np.cos(s * math.pi * many / 2)) if many % 2 else np.abs(np.sin(s * math.pi * many / 2))
	worn = .45 + .55 * span(noise(x, y, .09, c.seed + 163, 3), .62, .40)
	c.high = c.high + deep * rib ** .6 * worn
	c.lay((.36, .34, .38), np.exp(-(rib / .17) ** 2) * dark * min(1, 6 / many) * worn, 'times')
	c.lay('#c9d2c4', span(rib, .80, 1.0) * .16 * worn)
	return rib


def gilt(c, tone='#39544e', on=None, left=.35):
	"""
	Orsen's: it was gold once. The gold is a thin skin on bronze, and the salt has had thirty years: green-black, and the old colour, dull as a dead
	leaf, only along the ridges where nothing stands. `left`: how much of it is still there
	"""
	x, y = metres(c)
	k = np.asarray(full(c, on), 'f4')
	bronze(c, tone, on, .30)
	c.lay('#2b3a37', span(noise(x, y, .10, c.seed + 171, 4), .50, .78) * .60 * k)
	skin_ = noise(x, y * .6, .085, c.seed + 173, 4, .58)
	least = mix(.84, .50, left)
	on_ = span(skin_, least, least + .05) * k
	c.lay('#6c6244', on_ * .62)
	c.lay('#8a7e58', on_ * span(noise(x, y * .3, .02, c.seed + 175, 2), .50, .75) * .45)
	c.lay('#2f322c', np.exp(-((skin_ - least) / .010) ** 2) * k * .35)
	# (darker than what his soldiers wear: nobody has scoured it for years)
	c.colour = mix(c.colour, c.colour * np.array((.74, .76, .77), 'f4'), k[..., None])
	# (brass, along the edges, where a sleeve still rubs it)
	rim = np.exp(-((c.edge('lrtb') - .013) / .006) ** 2) * span(noise(x, y, .05, c.seed + 177, 3), .36, .56)
	c.lay('#85703f', rim * k * .80)
	return c


# ------------------------------------------------------------------ what they are wrapped in
def tidemarks(c, much=1.0, dark='#5d5a50', levels=(.52, .74, .90)):
	"""Where it was wet to, each time it dried: crooked lines of salt, darker below each"""
	x, y = metres(c)
	wander = .20 * (noise(x, y, .13, c.seed + 181, 3) - .5) + .05 * (noise(x, y, .03, c.seed + 183, 2) - .5)
	h = c.v + wander
	for i, level in enumerate(levels):
		c.lay(dark, span(h, level, level + .16) * span(h, level + .5, level + .2) * .32 * much)
		broken = span(noise(x, y, .05, c.seed + 185 + i, 3), .34, .58)
		c.lay(SALT, np.exp(-((h - level) / (.0045 / max(c.tall, .1) + .004)) ** 2) * broken * .60 * much)
		c.lay(SALT, np.exp(-np.maximum(level - h, 0) / .035) * (h < level) * broken * .20 * much)


def oilskin(c, tone=OIL, folds=0, deep=.8, on=None, salt=1.0, gather=None, slate=.30):
	"""Linen soaked in oil and tar until it stands by itself: gone black, cracked along every fold, salt in the cracks"""
	x, y = metres(c)
	# (wet slate and not tar: black is a hole in the ground from above)
	base, k = np.clip(mix(rgb(tone) * 1.24, rgb('#66737a'), slate), 0, 1), np.asarray(full(c, on), 'f4')
	leather(c, base, on, worn=.35)
	broad = noise(x, y, .15, c.seed + 191, 4)
	c.lay(base * .62, span(broad, .50, .80) * .60 * k)
	c.lay(np.minimum(base * 1.32 + .02, 1), span(broad, .46, .22) * .42 * k)
	if folds: drape(c, base, folds, deep=deep, gather=gather)
	# (where it has been creased a thousand times the tar has come off)
	crease = np.abs(noise(x, y * .75, .070, c.seed + 193, 3, .5) - .5)
	where = span(noise(x, y, .16, c.seed + 195, 2), .36, .62)
	c.lay('#8b8371', np.exp(-(crease / .011) ** 2) * .50 * where * k)
	c.lay(DARK, np.exp(-((crease - .022) / .012) ** 2) * .40 * where * k)
	c.high = c.high + .0016 * np.exp(-(crease / .016) ** 2) * where * k
	# (wet light on it)
	c.lay('#a3aca6', span(noise(x * 1.6, y * .5, .035, c.seed + 197, 2), .72, .86) * .30 * k)
	if salt: c.lay(SALT, span(noise(x, y, .045, c.seed + 199, 4, .65), .63, .80) * .34 * salt * k)
	c.flat()
	return c


def canvas(c, tone=CANVAS, folds=4, deep=.8, patches=0, gather=None, tides=.8, weave=.15):
	"""Sail that has been a sail: coarse, sewn over, stained up from its foot"""
	x, y = metres(c)
	base = rgb(tone)
	cloth(c, base, weave=weave, shade=.55, light=.35)
	thread = threads(c, x, y)
	c.lay(base * .62, span(thread, .55, .75) * .38)
	c.lay(np.minimum(base * 1.22 + .04, 1), span(thread, .45, .28) * .28)
	c.high = c.high + .0009 * thread
	for i in range(patches): patch(c, i, base)
	if folds: drape(c, base, folds, deep=deep, gather=gather)
	c.lay('#5f5747', span(noise(x, y, .13, c.seed + 201, 4), .52, .82) * .46)
	if tides: tidemarks(c, tides)
	c.flat()
	return c


def owners(folds=4, deep=.95, dirt=1.0, patches=0, gather=None, foot=.05, mark=None):
	"""
	The owner's colour, on cloth: a flag or a sail that has been out in all weathers. Bleached along the folds, brown with old water from the foot up,
	sewn over, never one clean stretch of it. What is grey takes the colour, what is brown stays (`teamWorn` of the look). `mark`: painted on it before the dirt
	"""
	def paint(c):
		x, y = metres(c)
		canvas(c, TEAM, folds, deep, patches, gather, tides=0, weave=.2)
		if mark:
			mark(c)
			c.flat()
		# (what the sun and the salt have left of it)
		c.lay('#b4b4b4', span(noise(x, y * .6, .14, c.seed + 211, 4), .56, .82) * .30)
		c.lay('#585858', span(noise(x, y, .19, c.seed + 213, 4, .55), .44, .74) * .70 * dirt)
		c.lay('#3e3e3e', span(noise(x * 2.0, y * .5, .035, c.seed + 215, 3), .62, .80) * .38 * dirt)
		# (lighter over the back and the shoulders, where the sun had it and the eye falls from above)
		c.colour = c.colour * mix(1.02, .74, span(c.v, .18, .85))[..., None]
		# (stains that are not its colour any more)
		broad = noise(x, y, .17, c.seed + 217, 4, .55)
		stain = broad + .40 * span(c.v, .25, 1.05) - .06
		c.lay('#473523', span(stain, .48, .70) * .78 * dirt)
		c.lay('#362517', span(stain, .62, .90) * .80 * dirt)
		c.lay('#523b24', np.exp(-((stain - .53) / .016) ** 2) * .40 * dirt)
		tidemarks(c, .7, '#53391f', (.42, .66, .86))
		holed(c)
		if foot: frayed(c, foot, '#4f361d')
	return paint


def holed(c, much=.5, size=.050):
	"""Holes worn in cloth, a few together and most of them low down, their threads pale round them"""
	x, y = metres(c)
	where = span(noise(x, y, .24, c.seed + 223, 2) + .22 * span(c.v, .35, 1), .60 - .10 * much, .74 - .10 * much)
	hole = noise(x, y, size, c.seed + 221, 3, .55) * where
	least = mix(.74, .62, much)
	c.lay('#a39a86', np.exp(-((hole - least + .016) / .012) ** 2) * .30)
	c.lay('#2c2320', span(hole, least, least + .014) * .90)
	c.high = c.high - .002 * span(hole, least, least + .014)


def plated_owner(ribs=0, chips=.012, sides='lrtb', grown=.35):
	"""The owner's colour, on metal: paint over bronze, most of it gone, and what is left of it dull"""
	def paint(c):
		x, y = metres(c)
		metal(c, '#b2b2b2', much=.3, worn=.8, dark='#7c7c7c', sheen=.5)
		if ribs: shellribs(c, ribs)
		c.lay('#808080', span(noise(x, y, .13, c.seed + 231, 4), .46, .76) * .55)
		gone = noise(x, y, .060, c.seed + 233, 4, .62) + .14 * span(c.edge(sides), .05, .0)
		on = span(gone, .635, .665)
		c.lay('#5f4f36', on * .92)
		c.lay('#7a5c38', on * span(noise(x, y, .02, c.seed + 235, 3), .45, .7) * .6)
		c.lay('#d2d2d2', np.exp(-((gone - .627) / .007) ** 2) * .45)
		c.high = c.high - .0012 * on
		run = noise(x, y * .12, .013, c.seed + 237, 3)
		c.lay('#6d4128', span(run, .60, .78) * .50)
		c.flat()
		eaten(c, sides, chips)
		if grown: barnacled(c, grown)
	return paint


def knit(c, tone='#6a6d6b', size=.013, on=None):
	"""A fisherman's wool, felted with salt: each row leans the other way"""
	x, y = metres(c)
	base, k = rgb(tone), np.asarray(full(c, on), 'f4')
	cloth(c, base, on, weave=0, shade=.6)
	row = np.mod(x / size + .5 * (noise(x, y, .06, c.seed + 5, 2) - .5), 1) - .5
	loop_ = np.mod(y / (size * .75) + np.abs(row) * 1.5, 1) - .5
	soft = .4 + .6 * span(noise(x, y, .08, c.seed + 7, 3), .35, .6)
	c.lay(base * .55, np.exp(-((np.abs(loop_) - .5) / .16) ** 2) * .50 * soft * k)
	c.lay(np.minimum(base * 1.3 + .03, 1), np.exp(-(loop_ / .20) ** 2) * .28 * soft * k)
	c.high = c.high + .0018 * np.cos(loop_ * math.tau) * soft * k
	c.lay(SALT, span(noise(x, y, .05, c.seed + 9, 4), .62, .80) * .30 * k)
	return c


def hide(c, tone='#5a4f49', on=None):
	"""Leather, wet and dried and wet again"""
	x, y = metres(c)
	leather(c, tone, on, worn=.8)
	k = np.asarray(full(c, on), 'f4')
	split = np.abs(noise(x, y, .055, c.seed + 241, 3) - .5)
	c.lay(rgb(tone) * .42, np.exp(-(split / .012) ** 2) * .50 * k)
	c.lay(SALT, span(noise(x, y, .040, c.seed + 243, 4, .65), .62, .80) * .40 * k)
	c.flat()
	return c


def fishskin(c, tone=FISH, size=.026, on=None, dark=None):
	"""Skins of big fish, sewn together: scales that are all a little different, whole patches of them gone"""
	x, y = metres(c)
	base, k = rgb(tone), np.asarray(full(c, on), 'f4')
	dark_ = rgb(dark) if dark else base * .48
	cloth(c, base, on, weave=0, shade=.5)
	x_ = x + size * .5 * (noise(x, y, size * 3, c.seed + 251, 2) - .5)
	y_ = y + size * .5 * (noise(x, y, size * 3, c.seed + 253, 2) - .5)
	row = np.floor(y_ / (size * .55))
	a = np.mod(x_ / size + .5 * np.mod(row, 2), 1) - .5
	b = np.mod(y_ / (size * .55), 1)
	r = np.hypot(a, b * .55)
	each = np.mod(np.sin(np.floor(x_ / size + .5 * np.mod(row, 2)) * 41.3 + row * 17.7 + c.seed) * 437.5, 1)
	there = span(noise(x, y, .09, c.seed + 255, 3), .66, .54) * k
	c.lay(mix(base * .72, np.minimum(base * 1.22 + .03, 1), each[..., None]), there * .60)
	c.lay(dark_, np.exp(-((r - .50) / .060) ** 2) * mix(.10, .46, span(each, .1, .9)) * there)
	c.lay('#c4cfc9', np.exp(-((r - .40) / .050) ** 2) * span(each, .4, .9) * .32 * there)
	c.high = c.high + .0018 * span(r, .52, .2) * there
	c.lay(dark_, span(noise(x, y, .12, c.seed + 257, 3), .54, .80) * .45 * k)
	c.flat()
	return c


def whalebone(c, tone=WHALE, on=None, scratched=0):
	"""Bone out of the sea: grey, full of holes, green in its hollows. `scratched`: so many of the marks somebody cut in it on a long watch"""
	x, y = metres(c)
	base, k = rgb(tone), np.asarray(full(c, on), 'f4')
	bone(c, base, on)
	c.lay('#7b715e', span(noise(x, y, .10, c.seed + 261, 4), .50, .80) * .60 * k)
	c.lay('#5f6656', span(noise(x, y, .07, c.seed + 263, 3), .60, .80) * .42 * k)
	pit = noise(x * 1.5, y * .6, .009, c.seed + 265, 2)
	c.lay('#574c3f', span(pit, .68, .78) * .65 * k)
	c.high = c.high - .0014 * span(pit, .68, .78) * k
	c.lay('#cfc8b6', span(noise(x, y, .05, c.seed + 267, 3), .40, .22) * .40 * k)
	c.flat()
	r = np.random.RandomState(c.seed + 5)
	for i in range(scratched):
		at, q = r.uniform(-.34, .34) * c.wide, r.uniform(.12, .88) * c.tall
		c.line([(at - .02, q), (at + .012, q + r.uniform(-.02, .02)), (at + .026, q + .012)], .0035, '#3a302a', 0, .75, (.2, .4))
	return c


def roped(tone=CORD, thick=.022, tar=.35):
	"""Rope along the card (v runs along it): three strands, wet, frayed"""
	def paint(c):
		x, y = metres(c)
		base = rgb(tone)
		cloth(c, base, weave=0, shade=.5)
		q = np.mod(c.v * c.tall / (thick * 1.5) + c.u * 2 + .25 * (noise(x, y, .05, c.seed, 2) - .5), 1)
		c.lay(base * .34, np.exp(-((q - .5) / .13) ** 2) * .80)
		c.lay(np.minimum(base * 1.28 + .05, 1), np.exp(-((q - .02) / .17) ** 2) * .40)
		hair = noise(x + y * .6, y * .3, .005, c.seed + 5, 2)
		c.lay(base * .55, span(hair, .55, .75) * .40)
		c.lay(TAR, span(noise(x, y, .09, c.seed + 7, 3), .56, .76) * tar)
		c.lay(SLIME, span(noise(x, y, .13, c.seed + 9, 3), .60, .80) * .5)
		c.lay(SALT, span(noise(x, y, .03, c.seed + 11, 3), .64, .80) * .35)
		c.high = c.high + .0030 * np.abs(np.sin(q * math.pi)) ** .6
	return paint


def ropeturns(tone=CORD, wide=.024, tar=.3):
	"""Rope wound round and round a limb (the card's v runs along the limb)"""
	def paint(c):
		x, y = metres(c)
		base = rgb(tone)
		cloth(c, base, weave=0, shade=.5)
		wander = noise(c.u * .5, c.v * 2, .3, c.seed, 2) - .5
		turn = c.v * c.tall / wide + c.u + .7 * wander
		q, each = np.mod(turn, 1), np.mod(np.sin(np.floor(turn) * 41.3 + c.seed) * 437.5, 1)
		c.lay(base * .70, span(each, .55, 1) * .6)
		c.lay('#241e1b', np.exp(-(np.minimum(q, 1 - q) / .10) ** 2) * .85)
		twist = np.mod(x / .016 + q * .9, 1)
		c.lay(base * .45, np.exp(-((twist - .5) / .16) ** 2) * .60)
		c.lay(np.minimum(base * 1.3 + .05, 1), np.exp(-((q - .40) / .16) ** 2) * span(twist, .8, 1) * .4)
		c.lay(TAR, span(noise(x, y, .07, c.seed + 3, 3), .56, .78) * tar)
		c.lay(SALT, span(noise(x, y, .035, c.seed + 5, 3), .62, .80) * .35)
		c.high = c.high + .0045 * np.sin(q * math.pi) ** .6
	return paint


def bandage(tone=LINEN, bled=.0):
	"""Strips torn from a shirt"""
	from kiln import rags
	def paint(c):
		rags(c, tone, .036, dirt=.5)
		x, y = metres(c)
		if bled: c.lay(BLOOD, span(noise(x, y, .08, c.seed + 5, 3), .66 - .2 * bled, .74 - .16 * bled) * .8)
	return paint


def sling(bled=.0, tone='#7d7565'):
	"""A long strip of sail that holds a side or an arm together: a few folds along it, soaked through where it had to hold"""
	def paint(c):
		x, y = metres(c)
		canvas(c, tone, 0, .8, tides=0)
		run = noise(c.u * 2.6, y * .9, .35, c.seed + 3, 2) - .5
		c.lay((.50, .46, .46), span(run, -.02, -.20) * .55, 'times')
		c.lay('#a59c89', span(run, .08, .26) * .40)
		c.high = c.high + .008 * run
		c.lay('#40362c', span(noise(x, y, .09, c.seed + 5, 4), .50, .74) * .60)
		if bled:
			soak = noise(x, y, .12, c.seed + 7, 4, .55)
			c.lay('#4a201b', span(soak, .66 - .20 * bled, .72 - .18 * bled) * .80)
			c.lay('#6d2c23', np.exp(-((soak - (.66 - .20 * bled)) / .018) ** 2) * .50)
		c.flat()
		frayed(c, .012, '#5d5548')
	return paint


def planks(c, tone='#6b5a48'):
	"""Wood from a wreck: grey, wormed, soft at its ends"""
	x, y = metres(c)
	wood(c, tone)
	c.lay('#8c8878', span(noise(x, y * .3, .06, c.seed + 271, 3), .52, .78) * .45)
	c.lay('#3a322c', span(np.abs(noise(x * 3, y * .3, .03, c.seed + 273, 3) - .5), .028, .0) * .7)
	hole, which, _ = cells(x, y, .030, c.seed + 1)
	c.lay('#231c19', c.cover((hole - .10) * .030) * (which > .55) * .85)
	c.lay(SLIME, span(noise(x, y, .11, c.seed + 275, 3), .60, .80) * .5)
	c.flat()
	return c


def crust(c):
	"""Coral that has died: white bones of it, brown between"""
	x, y = metres(c)
	bone(c, CORAL)
	pit, which, _ = cells(x, y, .011, c.seed)
	c.lay('#6d6257', c.cover((pit - .26) * .011) * .14)
	c.lay('#7d7467', span(noise(x, y, .05, c.seed + 3, 3), .50, .78) * .60)
	c.lay('#5d6354', span(c.v, .60, .0) * .75)
	c.lay('#bdb8ab', span(c.v, .62, 1.0) * .45)


def kelp(c):
	"""Weed, wet, dark at its root"""
	x, y = metres(c)
	cloth(c, WEED, weave=0, shade=.7)
	c.lay('#2f3428', span(noise(x, y * .2, .02, c.seed, 3), .46, .76) * .7)
	c.lay('#7c7d56', span(noise(x, y * .3, .03, c.seed + 3, 2), .60, .80) * .45)
	c.lay('#8c8f68', np.exp(-((c.u - .5) / .06) ** 2) * .35)


# ------------------------------------------------------------------ what the world has done to all of it
TIDE = .42


def soaked(card, plain, tide, tall=1.5, team=False, lift=1.0):
	"""
	Laid over a finished drawing, by where on the body it is. `plain`: a face, that must still be read. `tall`: how high its neck is: what is up there and
	looks up is what is seen of it in the game, so salt and the light of a wet sky lie on it. `team`: the owner's colour, which takes greys alone.
	`lift`: less of that light, for a beast that is all back
	"""
	c, k = card, .35 if plain else 1.0
	c.flat()
	x, y = metres(c)
	grain = noise(x, y, .050, c.seed + 281, 4, .62)
	high = c.place[..., 2] + .13 * (noise(c.place[..., 0] + c.place[..., 1], c.place[..., 2] * .4, .16, 5, 3) - .5)
	dead = 1 - np.clip(c.glow, 0, 1)
	stands = np.clip((c.high - blur(c.high, 5.0)) / .0016, 0, 1)
	up = span(c.out[..., 2], .25, .9)
	# (salt: in specks, on what stands out and what lies open to the spray)
	speck = span(noise(x, y, .008, c.seed + 283, 2), .52, .72)
	c.lay(SALT, (stands * span(grain, .50, .72) * .20 + up * span(grain, .56, .78) * .40 * speck) * k * dead * min(1, .3 + lift))
	# (the last tide: dark and green below, a crooked white line where it stood)
	below = span(high, tide + .04, tide - .05)
	c.lay((.68, .69, .66), below * .75 * k * dead, 'times')
	c.lay(SLIME, below * span(grain, .52, .78) * .26 * k * dead)
	line = np.exp(-((high - tide) / .011) ** 2) * span(noise(x, y, .04, c.seed + 285, 3), .36, .56)
	c.lay(SALT, (line * .75 + np.exp(-np.maximum(high - tide, 0) / .05) * (high > tide) * span(grain, .45, .70) * .30) * k * dead)
	if not plain:
		# (what is pale already, linen and bone, stays as it is: it would be white)
		crown = lift * span(high / tall, .52, .86) * dead * (1 - .85 * span(c.colour.mean(-1), .42, .64))
		c.colour = np.clip(c.colour * (1 + crown * (.20 + .34 * up))[..., None], 0, 1)
		c.lay('#c4c4c4' if team else '#b3beb4', crown * up * span(noise(x, y, .040, c.seed + 291, 4, .6), .44, .70) * (.34 if team else .36))
	if now('laststand'):
		burnt = noise(x, y, .14, c.seed + 287, 4, .55)
		c.lay('#2d2725', span(burnt, .55, .67) * .72 * k * dead)
		c.lay('#6a4a36', np.exp(-((burnt - .545) / .014) ** 2) * .50 * k * dead)
		c.lay('#9a958b', span(up * .5 + grain * .8, .78, 1.02) * .34 * k * dead)


def finish(k, tide=TIDE):
	"""Goes over every card of a body once it is dressed. `tide`: how high up it the water stood"""
	tall = getattr(k, 'nk', None) or max((float(p['p'][:, 2].max()) for p in k.m.pieces), default=1.5) * .8
	for card in k.m.cards:
		if card.get('gone over'): continue
		card['gone over'] = True
		def draw(c, was=card['paint'], plain=card.get('plain'), team=card.get('team')):
			was(c)
			soaked(c, plain, tide, tall, team, getattr(k, 'lift', 1.0))
		card['paint'] = draw


# ------------------------------------------------------------------ things to put on a body
def barnacles(k, spots, bones, size=.022, seed=2, mirror=False):
	"""Clusters of them that stand out: `spots` of (place, the way out, how many)"""
	r = np.random.RandomState(seed)
	def shell(c):
		bone(c, SHELL)
		c.lay('#6d675c', span(np.sin(c.u * math.tau * 6), .2, .9) * .5)
		c.lay('#b7b2a4', np.exp(-((c.v - .80) / .08) ** 2) * .35)
		c.lay('#241f1e', span(c.v, .82, .87))
		c.lay('#55564a', span(c.v, .5, 0) * .7)
	for p, out, many in spots:
		p, out = V(*p), unit(V(*out))
		a = unit(np.cross(out, V(.3, .1, 1)))
		b = np.cross(out, a)
		for i in range(many):
			turn, far_ = i * 2.4, size * (0 if i == 0 else .95 + .28 * i ** .8)
			big = size * r.uniform(.62, 1.10) * (1 - .05 * i)
			q = p + a * math.cos(turn) * far_ + b * math.sin(turn) * far_
			way = unit(out + (a * math.cos(turn) + b * math.sin(turn)) * .35 * min(i, 1))
			k.m.surf(tube([q - way * big * .5, q + way * big * .4, q + way * big * 1.15, q + way * big * .75],
			[(0, big, big), (.40, big * .82, big * .82), (.86, big * .40, big * .40), (1, .001, .001)],
				front=(0, 0, 1) if abs(way[2]) < .8 else (0, 1, 0), straight=True), 6, [0, .40, .86, 1], shell, bones, share='barnacle', fine=.9, mirror=mirror)


def coral(k, root, way, long, bones, many=4, wide=.020, seed=1, mirror=False, paint=crust):
	"""A stand of dead coral, its arms forked"""
	r = np.random.RandomState(seed)
	root, way = V(*root), unit(V(*way))
	a = unit(np.cross(way, V(.2, .9, .3)))
	b = np.cross(way, a)
	for i in range(many):
		t = (i / max(many - 1, 1) - .5) * 2
		lean = unit(way + a * t * .75 + b * r.uniform(-.35, .35))
		l = long * (1 - .35 * abs(t)) * r.uniform(.75, 1.15)
		foot = root + a * t * wide * 1.6
		bend = V(r.uniform(-.2, .2), r.uniform(-.2, .2), .25) * l
		end = foot + lean * l + bend
		line = [foot - way * wide, foot + lean * l * .45, end]
		k.m.surf(lock([tuple(p) for p in line], wide, .9, tip=.42), 5, 4, paint, bones, share='coral', fine=.9, mirror=mirror)
		at = foot + lean * l * .42
		side = unit(lean + a * (.9 if i % 2 else -.9) + b * r.uniform(-.4, .4))
		k.m.surf(lock([tuple(at), tuple(at + side * l * .28), tuple(at + side * l * .42 + way * l * .20)], wide * .66, .9, tip=.45), 5, 3, paint, bones,
			share='coral twig', fine=.8, mirror=mirror)


def weed(k, name, parent, at, long, out=(0, 0, 0), wide=.05, strips=3, seed=1, stiff=.05):
	"""Kelp that has caught on them and hangs, on a joint of its own"""
	at, out = V(*at), V(*out)
	r = np.random.RandomState(seed)
	joints = [tuple(at + out * t - V(0, 0, long * t)) for t in (0, .35, .70, 1)]
	bones = tuple(k.rig.chain(name, parent, joints, stiff=stiff, thick=.02, hang=1.0, drop=1.0))
	for i in range(strips):
		off, l, turn = (i - (strips - 1) / 2) * wide * .62, long * r.uniform(.62, 1.05), r.uniform(-.8, .8)
		def fn(u, v, off=off, l=l, turn=turn, i=i):
			s, v = np.asarray(u, 'f8') * 2 - 1, np.asarray(v, 'f8')
			w = wide * .42 * np.interp(v, (0, .15, .6, 1), (.35, .9, 1, .12)) * (1 + .18 * np.sin(v * 31 + i * 3))
			mid = at + out * v[..., None] - V(0, 0, 1) * (l * v)[..., None]
			sway = .014 * np.sin(v * 7 + i * 2)
			return mid + np.stack([math.cos(turn) * s * w + off * (1 - .3 * v) + sway, math.sin(turn) * s * w + sway * .5 + .006 * i,
				.012 * np.sin(v * 22 + s * 2 + i)], -1)
		k.m.surf(fn, 2, 6, kelp, bones, both=True, share='weed', fine=.9, off=tuple(at + V(0, .5, 0)))


def rings(k, name, at, many=6, long=.20, parent='hips', stiff=.05, weight=1.2):
	"""The rings of the drowned, on a string: nobody has come for them"""
	at = V(*at)
	joints = [tuple(at - V(0, 0, long * t)) for t in (0, .5, 1)]
	bones = tuple(k.rig.chain(name, parent, joints, stiff=stiff, thick=.02, weight=weight, hang=1.0, drop=1.0))
	k.m.surf(tube([joints[0], joints[1], joints[2]], [(0, .005, .005), (1, .005, .005)]), 4, 3, lambda c: c.lay('#6b5d4a', 1), bones, fine=.5, share='string')
	def band(c):
		tone = ('#8f8a78', '#8a6a48', '#7f8f86')[c.seed % 3]
		metal(c, tone, much=.8, worn=1, dark='#3c3630')
		c.lay(VERDIGRIS, span(noise(*metres(c), .02, c.seed, 2), .56, .74) * .6)
	for i in range(many):
		p = at - V(0, 0, long * (.34 + .64 * i / many))
		r = .017 + .004 * (i % 3)
		turn = i * 1.9
		side = V(math.cos(turn), math.sin(turn), 0)
		line = [p + side * math.sin(a) * r + V(0, 0, (math.cos(a) - .85) * r) for a in np.linspace(0, math.tau, 9)]
		k.m.surf(tube([tuple(q) for q in line], [(0, .0062, .0062), (1, .0062, .0062)], front=tuple(np.cross(side, V(0, 0, 1))), straight=True), 4, 8, band, bones,
			fine=1.4, share='ring%d' % (i % 3))


def cable(k, turns, bones, r=.026, tone=CORD, share='cable', tar=.35, steps=22):
	"""Rope as thick as a wrist, laid about them: `turns` are the places it runs through"""
	k.m.surf(tube([tuple(V(*p)) for p in turns], [(0, r, r), (1, r, r)], front=(0, 0, 1)), 6, steps, roped(tone, r, tar), bones, share=share, fine=1.0)


def necklace(k, low, by, z=None, many=20, sag=.0):
	"""Places round the neck, over the shoulders, for a `cable`: as low as `low` before"""
	z = k.nk if z is None else z
	out = []
	for i in range(many + 1):
		a = i / many * math.tau
		c = math.cos(a)
		at = z - low * (.5 + .5 * c) ** 1.4 - sag * (.5 - .5 * c)
		w, f, b, y = k.round_(min(at, k.nk - .035))
		w = min(w, .125 + .06 * (.5 + .5 * c))
		out.append((math.sin(a) * (w + by * .6), y - c * ((f if c > 0 else b) + by), at))
	return out


def hung(k, name, turn, things, long=.26, z=None, by=.05, weight=1.2):
	"""Small things on a string at the belt (`trinkets.charms`)"""
	k.charms(name, k.spot(turn, k.hp + .05 if z is None else z, by), things, long, string='#6b5d4a', weight=weight)


def locks(base, light=None, many=16):
	"""Hair with salt in it"""
	def paint(c):
		strands(c, base, light, many)
		x, y = metres(c)
		c.lay('#c9ccc4', span(noise(x, y, .03, c.seed + 5, 3), .60, .80) * .30)
	return paint
