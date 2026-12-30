"""
What the Mothveil are made of, and what the fire did to it. Paints first (each lays itself on a card), then things to put on a body.

Nobody ever sold them anything. All they have they have spun, shed or found lying dead: silk four hundred years old and mended with itself, the wings of
moths as tall as a door, the brown shells the moths came out of, down, and needles of bone. Three things say so on each of them: cloth that ends in its own
threads (`thinned`), the dust of wings on whatever looks up (`finish`), and eyes that give light.

There are four of each of them, and `now()` says which is being made:

- `spotless`: how they are at first. Old, and nothing on it torn: they have not been touched for four hundred years
- `scarred`: after their wood burnt. Singed wings with holes in them, soot, silk that hangs in strips, bandages of web
- `laststand`: before the Last Door. What was left, sewn together with thick thread and bone needles, and a stripe of ash over it
- `unburied`: as they fell, for `unburied.py` to go over: torn as the scarred ones are (what hangs and breaks then is `dead` in `mothveil.py`)
"""
import math

import numpy as np

import trinkets
from brush import blur, bump, curve, far, mix, noise, rgb, span, within
from form import V, lock, ragged, tube
from kiln import on_limb
from model import unit
from stuff import cloth, drape, full, leather, metal, metres, skin, stitches

STATE = {'of': 'spotless'}
OTHERS = ('scarred', 'laststand')


def now(*states):
	"""Which state is being made; or whether it is one of these"""
	return STATE['of'] in states if states else STATE['of']


def burnt(): return now('scarred', 'laststand', 'unburied')


# ------------------------------------------------------------------ colours
IVORY, ASHEN, DUSK, NIGHT = '#a39a90', '#847a8c', '#5f5469', '#3f3748'
PUPA, PUPADARK, DOWN, NEEDLE = '#54444b', '#332a31', '#a89f9a', '#b8ab94'
WEB, DUST, AGED = '#cfcad0', '#d6cfd6', '#8a745c'
FLESH, VEIN, BRUISE = '#b5a5b0', '#75628a', '#8a6078'
SOOT, SINGED, DARK = '#2b2528', '#7a5440', '#1c181d'
# (the owner's colour is laid over these: the lightness of the grey is all that is left of it)
TEAM, TEAMLIGHT, TEAMDARK = '#8e8e8e', '#c2c2c2', '#464646'
# (what shines on them: what an eye throws back in the dark, and the same light kept in glass)
SHINE, SHINEEDGE = '#f3ecff', '#a78fe0'
# (what is nearly black on each of them, and the one warm thing)
INK, INKLIGHT, AMBER, AMBERLIGHT = '#2a2224', '#6a5d6c', '#a8702c', '#e6b45e'


def lights(c, much, around=0.0, strong=1.0):
	"""The light that is theirs: `much` (0 to 1) at each place, its glow on what is `around` it"""
	much = np.clip(np.asarray(much, 'f4'), 0, 1)
	c.lay(SHINEEDGE, np.clip(around, 0, 1) * .5, 'light')
	c.lay(SHINEEDGE, span(much, .02, .45))
	c.lay(SHINE, span(much, .40, .95))
	c.shines(much * strong)


# ------------------------------------------------------------------ what fire leaves
def where(c):
	"""Two measures of a place on the body, the same on both sides of a cloth: holes go through"""
	p = c.place
	return p[..., 0] + p[..., 1] * .7, p[..., 2] + p[..., 1] * .3


def holes(c, much=.5, size=.085, low=.35, seed=5):
	"""Burnt through, most of it low down and at the edges: real holes, black round them and brown round that"""
	a, b = where(c)
	n = noise(a, b, size, seed, 4, .55) + .16 * span(c.v, low, 1.05) + .10 * span(c.edge('lrb'), .05, .0)
	least = mix(.86, .60, much)
	c.lay('#8f745c', span(n, least - .085, least - .045) * .55)
	c.lay(SINGED, span(n, least - .055, least - .025) * .85)
	c.lay(SOOT, span(n, least - .030, least - .010))
	c.cut(1 - span(n, least - .003, least + .003))


def bites(c, much=.5, sides='lrb', size=.05, seed=9):
	"""Its edge gone in bites, singed where they end"""
	a, b = where(c)
	d = c.edge(sides) - size * 1.9 * much * span(noise(a, b, size * 1.5, seed, 3, .55), .40, .80)
	c.lay(SINGED, span(d, .034, .012) * .70)
	c.lay(SOOT, span(d, .014, .002) * .95)
	c.cut(span(d, -.002, .002))


# ------------------------------------------------------------------ silk
def thinned(c, long=.06, tone=None, seed=3):
	"""The foot of a cloth: it is not hemmed, it ends in its own threads"""
	x, y = metres(c)
	low = c.tall - y
	a, _ = where(c)
	hang = noise(x, y * .05, .0085, seed, 2) * .75 + noise(x, y * .05, .05, seed + 1, 2) * .45
	left = low / long - span(hang, .25, .95) * .92
	c.lay(tone or '#d3ccc8', span(low, long * 1.25, long * .3) * span(hang, .62, .35) * .32)
	c.lay((.52, .47, .56), span(low, long * 1.1, long * .1) * span(hang, .48, .70) * .8, 'times')
	c.cut(span(left, -.03, .03))


def silk(c, tone=IVORY, folds=5, deep=.8, on=None, gather=None, watered=.6, aged=1.0):
	"""Old silk: long threads and none alike, the watermarks of a cloth that was folded away wet a hundred years ago, yellow where hands were"""
	x, y = metres(c)
	base, k = rgb(tone), np.asarray(full(c, on), 'f4')
	cloth(c, base, on, weave=0, shade=.50, light=.45)
	run = noise(x, y * .045, .0060, c.seed + 11, 3)
	slub = noise(x * .06, y, .0075, c.seed + 13, 2)
	c.lay(base * np.array((.66, .62, .72), 'f4'), span(run, .54, .76) * .42 * k)
	c.lay(np.minimum(base * 1.24 + .04, 1), span(run, .44, .24) * .34 * k)
	c.lay(np.minimum(base * 1.18 + .03, 1), span(slub, .66, .80) * .30 * k)
	c.high = c.high + (.0007 * run + .0006 * span(slub, .64, .80)) * k
	if aged:
		c.lay(AGED, span(noise(x, y, .16, c.seed + 15, 4), .54, .84) * .38 * aged * k)
		c.lay('#7d6f94', span(noise(x, y * .7, .19, c.seed + 17, 3), .52, .84) * .34 * aged * k)
	if folds: drape(c, base, folds, deep=deep, gather=gather)
	if watered:
		hill = noise(x, y * .24, .13, c.seed + 19, 3, .45)
		ring = np.abs(np.mod(hill * 8, 1) - .5)
		soft = span(noise(x, y, .13, c.seed + 21, 2), .38, .62)
		c.lay(np.minimum(base * 1.32 + .05, 1), np.exp(-(ring / .11) ** 2) * .26 * watered * soft * k)
		c.lay(base * .66, span(ring, .36, .5) * .22 * watered * soft * k)
	c.flat()
	return c


def silked(tone=IVORY, folds=5, more=None, deep=.8, foot=.0, gather=None, watered=.6, aged=1.0, loose=None, upto=None):
	"""Silk, ready to be laid on anything. `foot`: how long the threads at its end are; `loose`: it hangs, so fire has gone through it; `upto`: what it darkens to at its foot"""
	loose = foot > 0 if loose is None else loose
	def paint(c):
		silk(c, tone, folds, deep, gather=gather, watered=watered, aged=aged)
		if upto:
			x, y = metres(c)
			c.lay(upto, span(c.v + .22 * (noise(x, y * .3, .05, c.seed + 23, 3) - .5), .30, 1.0) * .80)
		if more:
			more(c)
			c.flat()
		if foot: thinned(c, foot)
		if loose and burnt(): holes(c, .52 if now('scarred') else .40)
	return paint


def owners(folds=4, deep=.9, more=None, foot=.06, gather=None, loose=None):
	"""The owner's colour, on silk: dyed once, in a vat too small for it, so it is darker in some folds and has never been even"""
	loose = foot > 0 if loose is None else loose
	def paint(c):
		x, y = metres(c)
		silk(c, TEAM, folds, deep, gather=gather, aged=0)
		cloud = noise(x, y * .8, .15, c.seed + 31, 4, .55)
		c.lay('#5a5a5a', span(cloud, .50, .78) * .62)
		c.lay('#b2b2b2', span(cloud, .42, .22) * .40)
		line = np.exp(-((cloud - .52) / .012) ** 2)
		c.lay('#4a4a4a', line * .40)
		if more:
			more(c)
			c.flat()
		if foot: thinned(c, foot, '#cccccc')
		if loose and burnt(): holes(c, .50 if now('scarred') else .38)
	return paint


# ------------------------------------------------------------------ wings
def eyespot(c, x, y, r, iris=AMBER, much=1.0, stare=0.0, team=False):
	"""
	The eye on a wing (`x`, `y`, `r` in the drawing's metres), its rings of scales, none of them quite round. `stare`: how much light it gives. On the owner's colour it stays brown
	"""
	a, b = c.x - x, (c.y - y) * .90
	turn = np.arctan2(b, a)
	d = np.hypot(a, b) * (1 + .05 * np.sin(turn * 3 + c.seed) + .10 * (noise(turn * 5, d_ := np.hypot(a, b) / r, .5, 7, 2) - .5))
	feather = .06 * (noise(turn * 26, d_ * 2, 1.0, 3, 2) - .5) * r
	f = lambda q: c.cover(d + feather - r * q) * much
	c.lay('#3d2f36' if not team else '#4a372c', np.exp(-np.maximum(d / r - 1.05, 0) / .30) * .55 * much)
	c.lay('#2c2028', f(1.10))
	c.lay('#c2b498', f(.96))
	c.lay('#46323a', f(.80))
	c.lay(iris, f(.70))
	c.lay('#d2a052', np.exp(-((d / r - .58) / .05) ** 2) * span(noise(turn * 9, d_, 1.0, 9, 2), .35, .6) * .70 * much)
	c.lay(rgb(iris) * .55, span(noise(turn * 20, d_ * 1.4, 1.0, 5, 2), .48, .74) * f(.70) * .7)
	c.lay('#17121a', f(.42))
	c.lay('#b9b2c6', np.exp(-((d / r - .27) / .05) ** 2) * (b * c.down < 0) * .7 * much)
	if stare: lights(c, np.exp(-(np.hypot(a + r * .02, b) / (r * .16)) ** 2) * stare * much)


def wing(tone=ASHEN, light='#b9b0ae', dark='#4b3f4e', spots=((.0, .60, .075),), team=False, veins=9, iris=AMBER, stare=0.0, rubbed=.5, bands=(.34, .80), fringe=.012, chewed=1.0, torn=1.0):
	"""
	The wing of a great moth, its root at the top of the card. Rows of scales, bands that swing from vein to vein, eyes; bare skin where the scales have been
	rubbed off. `team`: the owner's colour is dyed into the scales; the eyes stay as they were
	"""
	def paint(c):
		x, y = metres(c)
		B, L, D = (rgb(TEAM), rgb(TEAMLIGHT), rgb(TEAMDARK)) if team else (rgb(tone), rgb(light), rgb(dark))
		cloth(c, B, weave=0, shade=.35, light=.3)
		u, v = c.u * 2 - 1, c.v
		# (the veins spread from the root; everything else goes by them)
		fan = np.arcsin(np.clip(u / np.maximum(1.06 * v ** .55 + .10, .05), -1, 1)) / (math.pi / 2)
		cell = fan * veins / 2 + .5 * (veins % 2)
		near = np.abs(np.mod(cell, 1) - .5)
		scallop = .040 * np.cos((near - .5) * math.tau) * (.7 + .5 * np.sin(np.floor(cell) * 2.4 + 1))
		wave = v + scallop + .05 * u ** 2 + .03 * (noise(x, y, .12, c.seed + 41, 3) - .5)
		soft = noise(x, y, .07, c.seed + 43, 3)
		# (dark at the root, a pale field, a dusky border)
		c.lay(D, span(wave, bands[0] * .9, .02) * .62)
		c.lay(mix(B, D, .55), span(wave, bands[1] - .12, bands[1] + .02) * .55)
		c.lay(L, span(wave, bands[0], bands[0] + .10) * span(wave, bands[1] - .04, bands[1] - .26) * (.35 + .35 * soft))
		for at in bands:
			c.lay(D, np.exp(-((wave - at) / .016) ** 2) * .85)
			c.lay(L, np.exp(-((wave - at - .034) / .014) ** 2) * .75)
			c.lay(D, np.exp(-((wave - at - .062) / .007) ** 2) * .50)
		# (scales: rows of them, each lighter or darker than the next)
		row = noise(x, y * 2.6, .0060, c.seed + 45, 2)
		hair = noise(cell * 5, v * 3.0, .35, c.seed + 47, 3)
		c.lay(D, span(row, .56, .78) * .34)
		c.lay(L, span(row, .44, .24) * .30)
		c.lay(D, span(hair, .56, .76) * .30)
		c.lay(L, span(hair, .42, .24) * .26)
		vein = np.exp(-((near - .5) / .055) ** 2) * span(v, .02, .12)
		c.lay(mix(D, B, .25), vein * .62)
		c.high = c.high + .0024 * vein + .0008 * row
		for sx, sy, r in spots: eyespot(c, sx * c.wide, sy * c.tall, r, iris, stare=stare, team=team)
		# (rubbed bare: brown skin, thin, the veins alone on it)
		if rubbed:
			bare = noise(x, y, .085, c.seed + 49, 4, .60)
			least = mix(.84, .60, rubbed)
			on = span(bare, least, least + .04)
			c.lay('#66544c', on * .60)
			c.lay('#93806c', on * span(noise(x, y * .4, .02, c.seed + 51, 2), .5, .75) * .40)
			c.lay(L, np.exp(-((bare - least) / .010) ** 2) * .30)
		# (its fringe: a comb of fine hairs, light and dark by turns, and the outline follows the veins)
		d = c.edge('lrb') - .020 * chewed * (.5 + .5 * np.cos(near * math.tau)) * span(v, .3, .6)
		comb = noise((x + y) * 1.0, (x - y) * .10, .0042, c.seed + 53, 2)
		c.lay(D, span(d, fringe * 1.8, fringe * .9) * .55)
		c.lay(mix(L, rgb('#d8d2cc') if not team else rgb('#d8d8d8'), .5), span(d, fringe, fringe * .5) * span(comb, .38, .62) * .85)
		c.cut(span(d - fringe * .55 * span(comb, .45, .70), -.0015, .0015))
		if burnt():
			bites(c, (.85 if now('scarred') else .7) * torn)
			holes(c, (.50 if now('scarred') else .40) * torn, .10)
	return paint


# ------------------------------------------------------------------ what is not cloth
def pupa(c, tone=PUPA, on=None, rings=0, deep=.0040, shine=1.0):
	"""The shell a moth came out of: brown lacquer, ringed, thin enough at its edges for light to come through. What they have for armour"""
	x, y = metres(c)
	base, k = rgb(tone), np.asarray(full(c, on), 'f4')
	metal(c, base, on, .30, .35, dark=base * np.array((.55, .48, .56), 'f4'), sheen=.55 * shine)
	c.lay('#735c56', span(noise(x, y, .10, c.seed + 61, 4), .52, .80) * .42 * k)
	c.lay('#51455f', span(noise(x, y, .12, c.seed + 63, 3), .52, .80) * .55 * k)
	fine = noise(x * .12, y, .0055, c.seed + 65, 2)
	c.lay(base * .55, span(fine, .56, .76) * .35 * k)
	c.high = c.high + .0008 * fine * k
	if rings:
		q = np.mod(c.v * rings + .10 * (noise(x, y, .09, c.seed + 67, 2) - .5), 1)
		c.lay(base * .30, np.exp(-((q - .96) / .055) ** 2) * .75 * k)
		c.lay('#9c8d92', np.exp(-((q - .10) / .06) ** 2) * .40 * k)
		c.high = c.high + deep * np.sin(np.clip(q, 0, 1) * math.pi) ** .6 * k
	# (amber where it is thin)
	c.lay('#8f7462', span(c.edge('lrtb'), .018, .003) * .50 * k)
	c.lay('#d2c0b0', span(noise(x * .5, y * 1.8, .035, c.seed + 69, 2), .74, .88) * .30 * shine * k)
	c.flat()
	return c


def husk(c, tone=INK, rings=0, deep=.0050, on=None):
	"""The shell of what is grown and hard: nearly black, a cold light on its ridges, brown where it is thin. Their throats, their forearms, their hands"""
	x, y = metres(c)
	base, k = rgb(tone), np.asarray(full(c, on), 'f4')
	cloth(c, base, on, weave=0, shade=.35)
	c.lay('#4a3c46', span(noise(x, y, .09, c.seed + 61, 4), .50, .78) * .60 * k)
	c.lay('#15111a', span(noise(x, y, .11, c.seed + 63, 3), .54, .80) * .55 * k)
	pit = noise(x, y, .0065, c.seed + 65, 2)
	c.lay('#120e15', span(pit, .60, .74) * .50 * k)
	c.high = c.high - .0010 * span(pit, .58, .72) * k
	if rings:
		q = np.mod(c.v * rings + .16 * (noise(x, y, .07, c.seed + 67, 2) - .5), 1)
		c.lay('#0e0b11', np.exp(-((q - .97) / .050) ** 2) * .85 * k)
		c.lay(INKLIGHT, np.exp(-((q - .14) / .070) ** 2) * (.35 + .55 * span(noise(x, y, .035, c.seed + 71, 2), .40, .65)) * k)
		c.high = c.high + deep * np.sin(np.clip(q, 0, 1) * math.pi) ** .6 * k
	c.lay('#8b7f90', np.exp(-((c.u - .36) / .07) ** 2) * span(noise(x, y * .4, .04, c.seed + 73, 2), .42, .66) * .42 * k)
	c.lay('#6a4a34', span(c.edge('tb'), .016, .003) * .55 * k)
	c.flat()
	return c


def husked(rings=0, more=None, tone=INK):
	def paint(c):
		husk(c, tone, rings)
		if more:
			more(c)
			c.flat()
	return paint


def matted(tone='#9b9189', foot=.0):
	"""Cocoon, pulled off in a sheet and felted: no thread goes the way of the next, bark and wings of small things are caught in it"""
	def paint(c):
		x, y = metres(c)
		base = rgb(tone)
		cloth(c, base, weave=0, shade=.5)
		lump = noise(x, y, .030, c.seed + 81, 4, .6)
		c.lay(base * np.array((.50, .45, .54), 'f4'), span(lump, .50, .74) * .75)
		c.lay('#d3cac3', span(lump, .46, .26) * .60)
		for i in range(5):
			a = i * 1.27 + .4
			along_, over_ = x * math.cos(a) + y * math.sin(a), y * math.cos(a) - x * math.sin(a)
			bend = .012 * noise(x, y, .05, c.seed + 90 + i, 2)
			fibre = noise(over_ + bend, along_ * .10, .0042, c.seed + 95 + i, 2)
			c.lay('#e2dbd4' if i % 2 else base * .55, span(fibre, .66, .82) * .42)
		c.high = c.high + .0050 * lump
		# (what is caught in it lies where the wind blew it: thick here, none there)
		drift = span(noise(x, y, .13, c.seed + 105, 2), .54, .70)
		c.lay('#4a3830', span(noise(x, y * .6, .011, c.seed + 101, 1), .80, .87) * .75 * drift)
		c.lay('#7c6a4e', span(noise(x * .6, y, .015, c.seed + 103, 1), .82, .89) * .60 * drift)
		c.flat()
		if foot: thinned(c, foot)
		if foot and burnt(): holes(c, .45)
	return paint


def netted(under=INK, many=5):
	"""Spider's web drawn tight over something dark, layer on layer, until it nearly covers it"""
	def paint(c):
		husk(c, under)
		x, y = metres(c)
		for i in range(many):
			size = .030 + .012 * i
			ridge = np.abs(noise(x + .013 * i, y, size, c.seed + 111 + i * 3, 2, .4) - .5)
			c.lay(WEB if i % 2 else '#a89fae', np.exp(-(ridge / (.00095 / size)) ** 2) * (.80 - .08 * i))
		veil = noise(x, y, .09, c.seed + 131, 3)
		c.lay('#a59ba6', span(veil, .48, .76) * .55)
		c.flat()
	return paint


def amber(k, at, r=.016, bones='chest', mirror=False):
	"""A drop of resin with something small in it: the one warm thing on each of them"""
	def paint(c):
		c.lay(AMBER, 1)
		c.lay('#5a3414', span(c.v, .45, 1.0) * .75)
		c.lay(AMBERLIGHT, bump(c.u, c.v, .5, .72, .20, .15) * .85)
		c.lay('#2a170c', bump(c.u, c.v, .47, .48, .035, .11) * 1.2)
		c.lay('#fff2d8', bump(c.u, c.v, .40, .24, .045, .055) * 1.1)
		c.shines(bump(c.u, c.v, .5, .66, .24, .20) * .30)
	at = V(*at)
	def fn(u, v):
		a, b = np.asarray(u, 'f8') * math.tau, np.asarray(v, 'f8') * math.pi
		drop = np.sin(b) * (.72 + .28 * np.sin(b * .5) ** 2) * r
		return np.stack([at[0] - np.sin(a) * drop, at[1] + np.cos(a) * drop * .72, at[2] + np.cos(b) * r * 1.35], -1)
	k.m.surf(fn, 9, 7, paint, bones, mirror=mirror, share='amber', fine=2.4, off=tuple(at))
	if k.m.cards: k.m.cards[-1]['plain'] = True


def shelled(rings=0, more=None, tone=PUPA, sides='lrb', chips=.010, sewn=False):
	"""A plate of theirs. `sewn`: it is held by thread along its edge"""
	def paint(c):
		pupa(c, tone, rings=rings)
		if more:
			more(c)
			c.flat()
		x, y = metres(c)
		d = c.edge(sides) - chips * 1.6 * span(noise(x, y, .028, c.seed + 71, 3), .45, .80)
		c.lay('#c3ab92', np.exp(-(d / .0028) ** 2) * .55)
		c.lay(DARK, span(d, .001, -.002) * .8)
		if sewn: stitches(c, [(-c.wide * .42, c.tall * .90), (0, c.tall * .93), (c.wide * .42, c.tall * .90)], WEB, .018, .0038)
		if burnt(): cracked(c)
	return paint


def cracked(c, much=.7):
	"""Split by heat, and drawn together with web"""
	x, y = metres(c)
	r = np.random.RandomState(c.seed + 7)
	a = r.uniform(-.25, .25) * c.wide
	line = curve([(a + r.uniform(-.10, .10) * c.wide, c.tall * q) for q in (0, .30, .62, 1)], 6)
	d, t = far(x - c.wide / 2, y, line)
	c.lay(DARK, c.cover(d - .0045) * much)
	c.lay(WEB, np.exp(-((np.mod(t * c.tall / .026, 1) - .5) / .13) ** 2) * span(d, .024, .016) * .80 * much)


def down(tone=DOWN, tip='#c4bab8', root='#574b5b'):
	"""The down of a moth: finer than fur, and it lies in no order"""
	def paint(c):
		x, y = metres(c)
		base = rgb(tone)
		cloth(c, base, weave=0, shade=.4)
		wob = .012 * (noise(x, y, .04, c.seed + 81, 2) - .5)
		hair = noise(x + wob, y * .16, .0050, c.seed + 83, 3)
		tuft = noise(x + wob * 2, y * .45, .026, c.seed + 85, 3)
		c.lay(root, span(c.v, .55, .0) * .70)
		c.lay(tip, span(c.v + .4 * (tuft - .5), .50, 1.0) * .60)
		c.lay(base * np.array((.50, .45, .56), 'f4'), span(tuft, .52, .76) * .55)
		c.lay(base * .45, span(hair, .56, .76) * .50)
		c.lay(np.minimum(base * 1.35 + .06, 1), span(hair, .42, .24) * .45)
		c.high = c.high + .0030 * tuft + .0014 * hair
	return paint


def needle(c):
	"""Bone, ground to a point for a year"""
	x, y = metres(c)
	base = rgb(NEEDLE)
	cloth(c, base, weave=0, shade=.4)
	c.lay('#7d6a5c', span(noise(x * 2, y * .15, .012, c.seed + 91, 3), .54, .78) * .55)
	c.lay('#4d3f48', span(c.v, .20, .0) * .85)
	c.lay('#e2d8c6', span(c.v, .55, 1.0) * .55)
	c.lay('#efe6d6', np.exp(-((c.u - .42) / .06) ** 2) * .40)


def flesh(c, tone=FLESH):
	"""Skin that has seen no sun: thin, cool, what runs under it to be seen"""
	x, y = metres(c)
	skin(c, tone, BRUISE)
	run = np.abs(noise(x, y * .45, .075, c.seed + 95, 3, .5) - .5)
	c.lay(VEIN, np.exp(-(run / .010) ** 2) * span(noise(x, y, .11, c.seed + 97, 2), .42, .62) * .42)


def web(c, x, y, r, rays=13, rounds=7, much=.8, wide=.0022, seed=1):
	"""A spider's web, painted: no two of its cells alike, and one side of it gone"""
	dx, dy = c.x - x, c.y - y
	turn, d = np.arctan2(dy, dx) / math.tau + .5, np.hypot(dx, dy) / r
	q = turn * rays + .35 * np.sin(turn * math.tau * 2 + seed) + .22 * np.sin(turn * math.tau * 5 + seed * 2)
	i, f = np.floor(q), np.mod(q, 1)
	each = np.mod(np.sin(i * 41.3 + seed) * 437.5, 1)
	ray = c.cover(np.abs(np.minimum(f, 1 - f)) / rays * math.tau * d * r - wide * .5) * (d < .80 + .35 * each)
	sag = d * (1 + .16 * (1 - (2 * f - 1) ** 2))
	ring = sag ** .85 * rounds + .25 * each
	thread = c.cover((np.abs(np.mod(ring, 1) - .5) - .0) * r / rounds - wide * .45) * (sag < .92) * (sag > .10)
	there = span(noise(turn * 3, d * 1.3, .8, seed + 3, 2), .70, .58)
	on = np.maximum(ray, thread * there) * much
	c.lay(WEB, on)
	c.high = c.high + .0014 * on
	return on


def wound(c, tone='#b0a6a4', loose=.4):
	"""Thread wound round and round a thing until it cannot be seen: every layer goes another way"""
	x, y = metres(c)
	base = rgb(tone)
	cloth(c, base, weave=0, shade=.5)
	for i, (lean, much) in enumerate(((.35, .45), (-.55, .40), (.10, .50), (-.20, .35))):
		along = y * math.cos(lean) + x * math.sin(lean) + .020 * noise(x, y, .11, c.seed + i, 2)
		run = noise(along, (x * math.cos(lean) - y * math.sin(lean)) * .05, .0070, c.seed + 101 + i, 2)
		layer = span(noise(x, y, .09, c.seed + 111 + i, 2), .36, .60)
		c.lay(base * np.array((.52, .47, .58), 'f4'), span(run, .55, .72) * much * layer)
		c.lay('#ddd6d6', span(run, .43, .28) * much * .7 * layer)
		c.high = c.high + .0013 * run * layer
	c.lay('#6d5f74', span(noise(x, y, .13, c.seed + 121, 3), .52, .80) * .50)
	c.lay(AGED, span(noise(x, y, .10, c.seed + 123, 3), .60, .84) * .35)
	return c


def bandage(bled=.0, tone='#a89f9c'):
	"""Web, drawn off a spider and wound on while it was wet: what they have for bandages"""
	def paint(c):
		wound(c, tone)
		x, y = metres(c)
		q = np.mod(c.v * max(c.tall / .034, 1) + .5 * np.sin(c.u * math.tau) + .8 * (noise(x, y, .07, c.seed, 2) - .5), 1)
		c.lay((.45, .40, .48), np.exp(-((q - .5) / .09) ** 2) * .75, 'times')
		c.high = c.high + .0030 * np.abs(np.sin(q * math.pi + math.pi / 2)) ** .5
		if bled: c.lay('#5a2c3a', span(noise(x, y, .08, c.seed + 5, 3), .68 - .2 * bled, .76 - .16 * bled) * .8)
		c.lay(SOOT, span(noise(x, y, .06, c.seed + 7, 3), .60, .80) * .45)
	return paint


def cord(tone='#8f8590', thick=.012):
	"""Twisted silk"""
	def paint(c):
		base = rgb(tone)
		cloth(c, base, weave=0, shade=.4)
		q = np.mod(c.v * c.tall / (thick * 1.6) + c.u * 2, 1)
		c.lay(base * .42, np.exp(-((q - .5) / .15) ** 2) * .75)
		c.lay(np.minimum(base * 1.4 + .06, 1), np.exp(-(q / .16) ** 2) * .40)
		c.high = c.high + .002 * np.abs(np.sin(q * math.pi)) ** .6
	return paint


def hair(base='#8e8590', light='#d0c8cc', many=16, soft=.0):
	"""Hair like spun glass, dust in it. `soft`: how little its locks stand out from each other, for who is seen from near with few of them"""
	from stuff import strands
	def paint(c):
		strands(c, base, light, many)
		c.lay(mix(rgb(base), rgb(light), .55), soft)
		x, y = metres(c)
		c.lay(DUST, span(noise(x, y, .03, c.seed + 5, 3), .60, .80) * .30)
	return paint


def ember(core=.56, high=.24, net=.030):
	"""The fire they brought with them, through the threads it is wound in"""
	def paint(c):
		x, y = metres(c)
		c.lay('#8a5a2a', 1)
		heart = np.exp(-((c.v - core) / high) ** 2)
		c.lay('#f0b860', heart * .95)
		c.lay('#fff0cc', np.exp(-((c.v - core - .04) / (high * .45)) ** 2) * .9)
		thread = np.abs(noise(x, y, net, 4, 2, .4) - .5)
		dark = np.clip(np.exp(-(thread / .030) ** 2) * .9 + span(np.abs(c.v - core), high * 1.2, high * 1.8), 0, 1)
		c.lay('#4a3222', dark * .85)
		c.shines(np.clip(heart * (1 - dark * .8), 0, 1))
	return paint


# ------------------------------------------------------------------ what the wood has done to all of it
def dusted(c, plain, tall, team, lift):
	"""
	Laid over a finished drawing, by where on the body it is: wing dust on what looks up, dusk and wet earth from the feet. `plain`: a face, that must still
	be read. `team`: the owner's colour, which takes greys alone. `lift`: less of the light from above, for one who is white already
	"""
	k = .30 if plain else 1.0
	c.flat()
	x, y = metres(c)
	p = c.place
	dead = 1 - np.clip(c.glow, 0, 1)
	up = span(c.out[..., 2], .20, .90)
	grain = noise(x, y, .045, c.seed + 131, 4, .62)
	speck = noise(x, y, .0060, c.seed + 133, 2)
	high = p[..., 2] / tall
	# (the dust: a bloom with specks in it, not a coat of paint)
	c.lay('#cfcfcf' if team else DUST, up * span(high, .30, .80) * span(grain, .40, .74) * (.18 + .30 * span(speck, .45, .68)) * k * dead * lift)
	if not plain:
		pale = span(c.colour.mean(-1), .46, .66)
		c.colour = np.clip(c.colour * (1 + lift * span(high, .50, .92) * (.12 + .24 * up) * (1 - .8 * pale) * dead)[..., None], 0, 1)
	# (their hems have trailed through four hundred autumns)
	low = p[..., 2] + .10 * (noise(p[..., 0] * 1.0 + p[..., 1], p[..., 2] * .4, .10, 5, 3) - .5)
	c.lay((.62, .56, .66), span(low, tall * .42, .02) * .60 * k * dead, 'times')
	c.lay('#4a3d38', span(low, .20, -.02) * span(grain, .30, .62) * .62 * k * dead)
	if burnt():
		much = 1.0 if now('scarred') else .72
		a, b = where(c)
		smoke = noise(a, b, .16, 21, 4, .55) + .10 * span(high, .7, .1)
		c.lay(SOOT, span(smoke, .50, .72) * .66 * k * dead * much)
		c.lay('#6d5a54', np.exp(-((smoke - .50) / .020) ** 2) * .35 * k * dead * much)
		c.lay('#a39d9c', up * span(grain, .55, .75) * .30 * k * dead)


def finish(k):
	"""Goes over every card of a body once it is dressed"""
	tall = getattr(k, 'nk', None) or max((float(p['p'][:, 2].max()) for p in k.m.pieces), default=1.5) * .8
	for card in k.m.cards:
		if card.get('gone over'): continue
		card['gone over'] = True
		def draw(c, was=card['paint'], plain=card.get('plain'), team=card.get('team')):
			was(c)
			dusted(c, plain, tall, team, getattr(k, 'lift', 1.0))
		card['paint'] = draw


# ------------------------------------------------------------------ things to put on a body
def antennae(k, long=.8, out=.34, wide=.16, high=.86, back=.0, root=(.085, -.30), droop=0.0, bones='head', broken=False, dark=False):
	"""The feelers of a moth: a comb on each side of a stem, every tooth of it to be seen against the sky (in heads)"""
	def paint(c):
		x = np.abs(c.u - .5) * 2
		c.lay('#40343d' if dark else '#9a8c86', 1)
		c.lay('#2c2430' if dark else '#574a58', span(c.v, .45, .0) * .6)
		tooth = np.mod(c.v * max(26, 34 * long) - x * 1.6, 1)
		full_ = np.maximum(np.sin(np.clip(c.v * .92 + .06, 0, 1) * math.pi), 0) ** .55
		stem = c.cover((x - .13) * c.wide * .5)
		comb = span(np.abs(tooth - .5), .27, .21) * span(x, full_, full_ - .06)
		c.lay('#74616a' if dark else '#cbbfb4', comb * (1 - stem) * span(x, .2, .9) * .7)
		c.lay('#241c26' if dark else '#6b5a58', stem)
		c.cut(np.maximum(stem, comb) * (1.0 if not (broken and now('scarred', 'laststand')) else span(c.v, .62, .60)))
	line = [(root[0], root[1], high), (root[0] + out * .40, root[1] - .06, high + long * .45), (root[0] + out * .95, root[1] + .06 + back * .5, high + long * .85 - droop * .3),
		(root[0] + out * 1.55, root[1] + .24 + back, high + long - droop)]
	pts = np.array([k.H(*p) for p in line])
	at = curve(pts, 6)
	step = np.linspace(0, 1, len(at))
	h = k.hd.h
	way = unit(np.gradient(at, axis=0))
	side = unit(np.cross(way, V(0, -1, .25)))
	def fn(u, v):
		s, v = np.asarray(u, 'f8') * 2 - 1, np.asarray(v, 'f8')
		read = lambda a: np.stack([np.interp(v, step, a[:, i]) for i in range(3)], -1)
		return read(at) + read(side) * (s * wide * h * .5)[..., None] + np.cross(read(side), read(way)) * (-.10 * wide * h * np.abs(s) ** 1.6)[..., None]
	k.m.surf(fn, 4, 9, paint, bones, mirror=True, both=True, rim=.002, share='antenna', fine=2.0, off=tuple(at[len(at) // 2] + V(0, .3, 0)))


def tufts(k, places, bones, long=.10, wide=.030, paint=None, seed=2, mirror=True, share='down', curl=.30):
	"""Down that stands out: `places` of (where, the way it lies). Each a small plume that ends in hairs, bent over by its own weight"""
	def plume(c, tone=paint or down()):
		tone(c)
		x = np.abs(c.u - .5) * 2
		a = (c.u - .5) * c.wide
		hairs = noise(a * (1.25 - .5 * c.v), c.v * c.tall * .05, .0042, c.seed + 87, 2)
		reach = (.98 - .42 * x ** 1.6) - .46 * span(hairs, .30, .72)
		c.cut(span(reach - c.v, -.02, .02))
	r = np.random.RandomState(seed)
	for p, way in places:
		p, way = V(*p), unit(V(*way) + r.uniform(-.16, .16, 3))
		l, w = long * r.uniform(.78, 1.25), wide * r.uniform(.85, 1.25)
		side = unit(np.cross(way, V(0, 0, 1)) + 1e-6)
		up = np.cross(side, way)
		def fn(u, v, p=p, way=way, l=l, w=w, side=side, up=up):
			s, v = (np.asarray(u, 'f8') * 2 - 1)[..., None], np.asarray(v, 'f8')[..., None]
			bend = V(0, 0, -curl * l) * v ** 2.2
			return p + way * (l * (v * 1.2 - .2)) + bend + side * (s * w * (.55 + .45 * np.sin(np.clip(v * 1.15, 0, 1) * math.pi) ** .7)) + up * (.30 * w * (1 - s ** 2) + .02 * l)
		k.m.surf(fn, 2, 3, plume, bones, mirror=mirror, share=share, fine=1.5, both=True, rim=.001, off=tuple(p + way * l * .5 - up))


def ruff(k, z=None, by=.030, long=.13, wide=.050, many=11, rows=4, step=.036, low=.0, paint=None, bones=('chest', 'neck', 'shoulder.l'), rise=.55, seed=2, share='down'):
	"""A collar of down round the neck and over the shoulders, tuft over tuft: it stands, and it moves the outline"""
	z = k.nk + .035 if z is None else z
	places = []
	for row in range(rows):
		h = z - row * step
		for i in range(many):
			a = (i + .5 * (row % 2) + .25) / many * math.pi
			at = h - low * np.cos(a / 2) ** 2 * (row + 1) / rows
			w, f, b, y = k.round_(min(at, k.nk + .03))
			w, s, q = min(w, .085 + .060 * row), math.sin(a), math.cos(a)
			away = V(s, -q, 0)
			places.append(((s * (w + by), y - q * ((f if q > 0 else b) + by), at), away * (1.0 + .25 * row) + V(0, 0, rise - .55 * row)))
	tufts(k, places, bones, long, wide, paint, seed, share=share)


def needles(k, spots, bones, thick=.0065, mirror=False, thread=False):
	"""Bone needles, stuck where a needle is kept: (from, which way, how long)"""
	for p, way, long in spots:
		p, way = V(*p), unit(V(*way))
		k.m.surf(tube([p - way * long * .25, p + way * long * .3, p + way * long * .75], [(0, thick * .5, thick * .5), (.10, thick * 1.5, thick * .8), (.22, thick, thick), (.7, thick * .7, thick * .7), (1, .0008, .0008)],
			front=(0, -1, 0) if abs(way[1]) < .8 else (0, 0, 1)), 5, [0, .10, .22, .7, 1], needle, bones, share='needle', fine=1.3, mirror=mirror)


def webbing(k, corners, bones, middle=(.0, .45), rays=11, rounds=6, wide=.0026, seed=1, mirror=False, sag=.05, share=None, down_=8):
	"""A real web, hung between four places (upper left, upper right, lower left, lower right): only its threads are there"""
	a, b, c_, d = (V(*p) for p in corners)
	n = unit(np.cross(b - a, c_ - a))
	def fn(u, v):
		u, v = np.asarray(u, 'f8')[..., None], np.asarray(v, 'f8')[..., None]
		return (a * (1 - u) + b * u) * (1 - v) + (c_ * (1 - u) + d * u) * v + n * sag * np.sin(u * math.pi) * np.sin(v * math.pi)
	def paint(c):
		c.lay(WEB, 1)
		on = web(c, middle[0] * c.wide, middle[1] * c.tall, max(c.wide, c.tall) * .75, rays, rounds, 1.0, wide, seed)
		c.cut(span(on, .15, .45))
	k.m.surf(fn, 4, 4, paint, bones, both=True, rim=.001, share=share, fine=2.4, mirror=mirror, off=tuple((a + d) / 2 - n))


def charms(k, name, turn, things, long=.26, z=None, by=.05, weight=.8):
	"""Small things on a thread at the belt (`trinkets.charms`)"""
	k.charms(name, k.spot(turn, k.hp + .05 if z is None else z, by), things, long, string='#8f8590', weight=weight)


def overcoat(k, paint, open_=.12, parts=.16, by=.022, v=(0, .94), stands=.03, inside=None, fine=1.3, across=12, down_=10, rip=0.0, team=False, share='coat', seed=6):
	"""A second silk over the robe, on the same strings: parted before (`open_`, and `parts` more at its foot), closed behind. It stands `by` off, `stands` more at its foot"""
	robe, bones, y0 = k.robed
	for side, way in ((1, False), (-1, 'only')):
		def fn(u, q, side=side):
			u, q = np.asarray(u, 'f8'), np.asarray(q, 'f8')
			if rip: q = q * (1 - rip * ragged(u * 1.3, seed + side))
			start = open_ + parts * q ** 1.4
			p = robe(side * (start + (1 - start) * u), v[0] + (v[1] - v[0]) * q)
			n = p - V(0, y0, 0)
			n[..., 2] = 0
			p = p + unit(n) * (by + stands * q + .010 * np.sin(u * 13 + 2 * side) * q)[..., None]
			return p * V(side, 1, 1)
		k.m.surf(fn, across, down_, paint, bones, mirror=way, both=True, team=team, fine=fine, off=(0, y0, None), sharp=4.0, share=share, inside=inside)
