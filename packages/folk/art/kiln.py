"""
What the Coldforge are made of, and what has become of it. Paints first (each lays itself on a card), then things to put on a body.

There are three of each of them, and `now()` says which is being made:

- `freezing`: how they are most of the time. The clay of their skin has split, what burns in it is nearly out, they are bound in all they could find
- `corrupted`: the demons' gift. A fire that is not theirs, pale and far too bright; black veins; bone that grows through the plates
- `laststand`: the last night. Broken, burnt, bandaged, hung with the names of their dead, and a clear fire inside
"""
import math
import numpy as np
from brush import blur, bump, curve, ease, far, mix, noise, rgb, span
from form import V, arm, arm_fn, leg, leg_fn, lock, out_from, part_of, tube
from model import unit
from stuff import bone, cloth, drape, fold, full, leather, metal, metres, put, skin, stitches, wood

STATE = {'of': 'freezing'}
OTHERS = ('corrupted', 'laststand')


def now(*states):
	"""Which state is being made; or whether it is one of these"""
	return STATE['of'] in states if states else STATE['of']


# ------------------------------------------------------------------ colours
STONE, UNDER, IRON, HIDE, WOOL, LINEN, PELT, TIP = '#8d847d', '#6c4437', '#48444b', '#573f33', '#757275', '#978d80', '#55483f', '#aba195'
SOOT, ASH, FROST, PITCH, DRIED = '#40373a', '#a8a098', '#cfdae2', '#2a2225', '#5c2620'
TEAM = '#b8b8b8'
# (the skin, the warm in it, the dark of a crack)
FLESH = dict(freezing=('#80685e', '#7d4636', '#33231f'), corrupted=('#82767a', '#664858', '#1c151e'), laststand=('#866c60', '#8a4530', '#33211d'))
# (their hands and what they wear before their faces: dipped in white slip, the palest thing on them)
PALE = dict(freezing='#b9aa9b', corrupted='#b4abb0', laststand='#b7a494')
# (what burns: its edge, its heart, and how much light of its own it gives)
FIRE = dict(freezing=('#dc5218', '#ffa03c', .0), corrupted=('#f5a44c', '#fff0cc', .42), laststand=('#ff6a16', '#ffd27a', .60))


def burns(c, much, around=0.0, least=0.0, pale=1.0):
	"""What burns in it, `much` (0 to 1) at each place, with its light on what is `around` it. `least`: it gives so much light whatever the state.
	`pale`: under 1 the heart of it keeps more of the edge's colour (large flames of the demons' fire, that would be one white patch)"""
	edge, heart, light = FIRE[now()]
	if pale < 1: heart = mix(rgb(edge), rgb(heart), pale)
	light = max(light, least)
	much = np.clip(np.asarray(much, 'f4'), 0, 1)
	c.lay(edge, np.clip(around, 0, 1) * .45, 'light')
	c.lay(edge, span(much, .02, .40))
	c.lay(heart, span(much, .45, .95))
	c.glow = np.maximum(c.glow, span(much, .05, .5) * .95 * c.mask)
	if light: c.shines(much * light)


# ------------------------------------------------------------------ clay
def shards(x, y, size, seed=0):
	"""How drying clay splits: how far each place is from the nearest crack (metres), and a number (0 to 1) of the shard it is on"""
	x = x + size * .55 * (noise(x, y, size * .8, seed + 61, 3) - .5)
	y = y + size * .55 * (noise(x, y, size * .8, seed + 67, 3) - .5)
	a, b = x / size + 40, y / size + 40
	i, j = np.floor(a), np.floor(b)
	chance = lambda p, q, k: np.mod(np.sin(p * 127.1 + q * 311.7 + (seed + k) * 7.31) * 43758.5453, 1)
	best, mine = np.full(x.shape, 1e9), None
	for s in (-1, 0, 1):
		for t in (-1, 0, 1):
			p, q = i + s, j + t
			mx, my = p + .5 + (chance(p, q, 0) - .5) * .92, q + .5 + (chance(p, q, 5) - .5) * .92
			d = (mx - a) ** 2 + (my - b) ** 2
			near = d < best
			best = np.where(near, d, best)
			mine = (mx, my, chance(p, q, 9)) if mine is None else tuple(np.where(near, new, old) for new, old in zip((mx, my, chance(p, q, 9)), mine))
	edge = np.full(x.shape, 1e9)
	for s in (-2, -1, 0, 1, 2):
		for t in (-2, -1, 0, 1, 2):
			p, q = i + s, j + t
			ox, oy = p + .5 + (chance(p, q, 0) - .5) * .92 - mine[0], q + .5 + (chance(p, q, 5) - .5) * .92 - mine[1]
			long = np.hypot(ox, oy)
			d = ((mine[0] + ox * .5 - a) * ox + (mine[1] + oy * .5 - b) * oy) / np.maximum(long, 1e-6)
			edge = np.where(long > 1e-3, np.minimum(edge, d), edge)
	return (np.maximum(edge, 0) * size).astype('f4'), mine[2].astype('f4')


def clay(c, tone=None, size=.062, heat=1.0, wide=1.0, on=None, joints=()):
	"""
	Their skin: fired clay, cold. It has split into large plates by cracks as thin as a hair, that run out and begin again; where it was bent
	too often (`joints`: how far down the card, 0 to 1) or struck, it gapes. `heat`: how much of it still burns; `wide`: how far it gapes
	"""
	flesh, warm, dark = FLESH[now()]
	base, k = rgb(tone or flesh), np.asarray(full(c, on), 'f4')
	x, y = metres(c)
	size = size * 1.75
	skin(c, base, warm, on)
	d, which = shards(x, y, size, c.seed)
	struck = span(noise(x, y, size * 1.9, c.seed + 3, 2), .62, .80)
	for v in joints: struck = np.maximum(struck, np.exp(-((c.v - v) / .055) ** 2) * span(noise(x, y, size * .8, c.seed + 8, 2), .34, .56))
	half = (.0008 + .0036 * struck) * wide
	# (a crack is not a line drawn round every plate)
	runs = np.maximum(span(noise(x, y, size * .85, c.seed + 5, 2), .36, .52), struck)
	c.lay(base * .80, k * span(which, .55, 1) * .45)
	c.lay(np.minimum(base * 1.20 + .03, 1), k * span(which, .45, .0) * .40)
	c.lay(SOOT, k * span(noise(x, y, .11, c.seed + 21, 4), .56, .82) * .42)
	c.lay(np.minimum(base * 1.40 + .06, 1), k * np.exp(-((d - half - .0036) / .0022) ** 2) * struck * .45)
	c.high = c.high + .0020 * np.exp(-np.maximum(d - half, 0) / .006) * struck * k
	crack = span(d, half * 1.7 + .0006, half * .4) * k * runs
	c.lay(mix(rgb(dark), base, .30), crack * (1 - struck) * .78)
	c.lay(dark, crack * struck)
	c.high = c.high - .0040 * crack * struck
	if heat: embers(c, d, half, heat, k * runs, size)
	return c


def embers(c, d, half, heat, k, size):
	"""What is left of the fire in the cracks: here and there, deep in"""
	x, y = metres(c)
	where = noise(x, y, size * 2.2, c.seed + 31, 2)
	least = dict(freezing=.64, corrupted=.50, laststand=.46)[now()]
	alight = span(where, least, least + .11) * min(heat, 1.0)
	broad = half * dict(freezing=.95, corrupted=1.35, laststand=1.5)[now()] + .0008
	burns(c, span(d, broad, broad * .25) * alight * k, np.exp(-d / .010) * alight * k * dict(freezing=.55, corrupted=1.0, laststand=1.0)[now()])


# ------------------------------------------------------------------ what was made in the kiln
def chipped(c, sides='lrtb', deep=.010, on=None, under=UNDER):
	"""Its edges knocked off: the red body under the glaze, and a light lip where it broke"""
	x, y = metres(c)
	k = full(c, on)
	d = c.edge(sides) - deep * (.15 + 1.5 * span(noise(x, y, .035, c.seed + 71, 3), .38, .74))
	gone = c.cover(d)
	c.lay(under, gone * k * .92)
	c.lay(rgb(under) * .55, gone * k * span(noise(x, y, .012, c.seed + 72, 2), .5, .8) * .6)
	c.high = c.high - .0030 * gone * k
	c.lay('#e4dace', np.exp(-(d / .0022) ** 2) * k * .55)
	return c


def glazed(c, tone=STONE, under=UNDER, on=None, sheen=.5, bare=.57):
	"""Stoneware: a dull glaze over red clay, worn through in patches, crazed, streaked with the soot of the kiln it came from"""
	x, y = metres(c)
	base, k = rgb(tone), np.asarray(full(c, on), 'f4')
	metal(c, base, on, .20, .7, dark=base * np.array((.50, .46, .50), 'f4'), sheen=sheen)
	run = noise(x, y * .22, .022, c.seed + 6, 3)
	c.lay(base * .60, k * span(run, .52, .82) * span(c.v, .05, .6) * .50)
	c.lay(np.minimum(base * 1.24 + .04, 1), k * span(run, .44, .20) * .30)
	web = np.abs(noise(x, y, .034, c.seed + 4, 2) - .5)
	c.lay(base * .42, np.exp(-(web / .013) ** 2) * .40 * k)
	worn = noise(x, y, .085, c.seed + 9, 4, .6)
	worn = worn - .09 * span(c.edge('lrtb'), .0, .09)
	gone = span(worn, bare, bare + .025) * k
	under = rgb(under) * .72 + base * .28
	c.lay(under, gone * .82)
	c.lay(rgb(under) * .62, gone * span(noise(x, y, .018, c.seed + 12, 3), .45, .75) * .6)
	c.lay(np.minimum(base * 1.3 + .10, 1), np.exp(-((worn - bare + .006) / .008) ** 2) * k * .60)
	c.high = c.high - .0016 * gone
	put(c, 'metal', .0, gone)
	c.lay(SOOT, k * span(c.v + .45 * (noise(x, y, .07, c.seed + 14, 3) - .5), .55, 1.10) * .62)
	return c


def broken(c, line, wide=.007, heat=0.0, clamps=0, smooth=3):
	"""A break right through a plate along `line` (in the drawing's own measure), held together with iron `clamps`"""
	q = curve(line, smooth) if smooth else np.asarray(line, 'f8')
	jag = noise(c.x, c.y, .030 * c.one if c.one > 1 else .030, c.seed + 81, 3) - .5
	d, t = far(c.x + jag * wide * 2.4, c.y - jag * wide * 2.0, q)
	half = wide * (.30 + .70 * np.clip(np.sin(np.clip(t, 0, 1) * math.pi), 0, 1) ** .6) / 2
	c.lay('#d9cdbf', np.exp(-((d - half - wide * .22) / (wide * .20)) ** 2) * .55)
	on = c.cover(d - half)
	c.lay(PITCH, on)
	c.high = c.high - .004 * on * c.mask
	if heat: burns(c, c.cover(d - half * .62) * heat, np.exp(-np.maximum(d - half, 0) / (wide * 2.2)) * heat * .8)
	if clamps: clamped(c, q, clamps, wide * 2.9)
	return d


def clamped(c, line, many, long):
	"""Iron staples set across a line, as a cracked pot is mended"""
	q = np.asarray(line, 'f8')
	at = np.linspace(0, len(q) - 1, many + 2)[1:-1]
	for n, i in enumerate(at):
		p = q[int(i)]
		way = q[min(int(i) + 1, len(q) - 1)] - q[max(int(i) - 1, 0)]
		across = np.array((-way[1], way[0])) / max(np.linalg.norm(way), 1e-9)
		across = across + .22 * math.sin(n * 2.4) * way / max(np.linalg.norm(way), 1e-9)
		a, b = p - across * long / 2, p + across * long / 2
		d, _ = far(c.x, c.y, [a, b])
		c.lay((.30, .25, .28), np.exp(-(np.maximum(d - long * .11, 0) / (long * .10)) ** 2) * .8, 'times')
		on = c.cover(d - long * .105)
		metal(c, '#77716f', on, .8, .2, dark='#3c3638', sheen=0)
		c.high = c.high + .0030 * on * c.mask
		for e in (a, b): c.lay(PITCH, c.cover(np.hypot(c.x - e[0], c.y - e[1]) - long * .055))


def iron(c, on=None, tone=IRON):
	"""Black iron, rusted where it is wet"""
	x, y = metres(c)
	k = full(c, on)
	metal(c, tone, on, .75, 1.0, dark='#242127', sheen=.4)
	rust = noise(x, y, .045, c.seed + 15, 4, .6)
	c.lay('#7c4730', span(rust, .56, .74) * k * .75)
	c.lay('#a3673f', span(rust, .70, .84) * k * .5)
	return c


# ------------------------------------------------------------------ what they are wrapped in
def threads(c, x, y):
	"""Coarse thread, over and under, no two the same: 0 to 1"""
	across, down = noise(x * .16, y, .0085, c.seed + 27, 2), noise(x, y * .16, .0085, c.seed + 28, 2)
	return across * .5 + down * .5


def felt(c, tone=WOOL, folds=4, deep=.75, patches=0, gather=None, weave=.0):
	"""Thick grey cloth, coarse, felted with wear, patched"""
	x, y = metres(c)
	base = rgb(tone)
	cloth(c, base, weave=weave, shade=.55, light=.40)
	thread = threads(c, x, y)
	c.lay(base * .60, span(thread, .54, .74) * .42)
	c.lay(np.minimum(base * 1.28 + .05, 1), span(thread, .46, .28) * .30)
	c.high = c.high + .0010 * thread
	for i in range(patches): patch(c, i, base)
	if folds: drape(c, base, folds, deep=deep, gather=gather)
	c.lay(base * .45, span(noise(x, y, .10, c.seed + 17, 4), .58, .84) * .5)
	c.flat()
	return c


def patch(c, i, base):
	"""A square of something else, sewn on"""
	r = np.random.RandomState(c.seed * 11 + i * 5 + 2)
	w, h = c.wide * r.uniform(.10, .17), min(c.tall * r.uniform(.10, .18), c.wide * .3)
	x, y, lean = c.wide * r.uniform(-.36, .36), c.tall * r.uniform(.22, .84), r.uniform(-.25, .25)
	tone = rgb(('#8f8072', '#5f4a44', '#77706a', '#6a5a48')[r.randint(4)]) if c.colour.std() >= 0 and np.ptp(base) > .02 else base * r.uniform(.72, 1.2)
	corners = [(x + a * w + b * h * lean, y + b * h - a * w * lean) for a, b in ((-1, -1), (1, -.9), (.95, 1), (-1, .92))]
	c.shape([(p + .004, q + .006) for p, q in corners], base * .35, .010, .7)
	d = c.shape(corners, tone, 0, .95)
	on = c.cover(d)
	c.lay(tone * .62, on * span(noise(c.x, c.y, .05, c.seed + i, 3), .5, .8) * .6)
	c.high = c.high + .0020 * on
	ring = [(p * .90 + x * .10, q * .90 + y * .10) for p, q in corners]
	stitches(c, ring + ring[:1], np.minimum(base * 1.5 + .12, 1), .014, .0038, smooth=0)


def frayed(c, long=.05, tone=None):
	"""The foot of a cloth: threads, dirt, a wet edge"""
	x, y = metres(c)
	low = c.tall - y
	thread = noise(x, y * .08, .006, c.seed + 25, 2)
	c.lay(rgb(tone or SOOT), span(low, long * 1.6, .0) * .55)
	c.lay((.40, .36, .38), span(low, long * .7, .0) * span(thread, .45, .62) * .9, 'times')
	c.high = c.high - .0020 * span(low, long * .7, 0) * span(thread, .45, .62)


def rags(c, tone=LINEN, wide=.040, slant=.35, dirt=.6):
	"""
	Strips wound round and round by cold hands: no turn as wide as the last, one slipped, one crossing the others, dirty where the edges are.
	`wide`: about how wide a strip is
	"""
	x, y = metres(c)
	base = rgb(tone)
	cloth(c, base, weave=0, shade=.45)
	many = max(round(c.tall / wide), 1)
	wander = noise(c.v * 3.1, 0 * c.v, .30, c.seed + 6, 2) - .5
	dirty = span(noise(x, y, .09, c.seed + 8, 4), .50, .80)
	for layer, (turns, way, share) in enumerate(((many, 1, 1.0), (max(round(many * .4), 1), -1, .42))):
		turn = c.v * turns * 1.0 + way * c.u + 1.5 * wander + .13 * np.sin(c.u * math.tau * 2 + c.seed + layer) + .07 * np.sin(c.u * math.tau * 3 + 2 * c.v)
		i, q = np.floor(turn), np.mod(turn, 1)
		on = 1.0 if share == 1 else span(q, share + .02, share) * span(q, .0, .03) * (np.mod(np.sin(i * 17.3 + c.seed) * 91.7, 1) > .35)
		q = q / share if share < 1 else q
		each = np.mod(np.sin(i * 41.3 + c.seed + layer * 5) * 437.5, 1)
		own = base * (.80 + .36 * each)[..., None]
		if share < 1: c.lay((.34, .29, .32), np.exp(-(np.maximum(-within_(turn, share), 0) / .16)) * (1 - on) * .55 * (np.mod(np.sin(i * 17.3 + c.seed) * 91.7, 1) > .35), 'times')
		c.lay(own, on)
		c.lay((.34, .28, .32), np.exp(-q / .15) * .80 * on, 'times')
		c.lay(np.minimum(own * 1.30 + .06, 1), np.exp(-((q - .92) / .06) ** 2) * .50 * on)
		# (creases that run with the strip, and its frayed edge)
		crease = noise(c.u * 3.0, turn * 3.2, .5, c.seed + 5 + layer, 3)
		c.lay(own * .55, span(crease, .54, .74) * .55 * on)
		c.lay(np.minimum(own * 1.25 + .04, 1), span(crease, .44, .28) * .30 * on)
		c.high = c.high * (1 - np.asarray(on, 'f4')) + np.asarray(on, 'f4') * (.0045 * q + .003 * layer + .002 * crease)
	c.lay(base * .60, span(threads(c, x, y), .54, .74) * .32)
	c.lay(SOOT, dirty * dirt * .8)
	return c


def within_(turn, share):
	"""(how far outside a crossing strip a place is, in turns: less than nothing)"""
	q = np.mod(turn, 1)
	return -np.minimum(np.abs(q - share), 1 - q)


def pelt(c, tone=PELT, tip=TIP, size=.040):
	"""Fur, tuft over tuft, matted, its ends gone white with rime"""
	from stuff import fur
	fur(c, tone, tip if now('freezing') else mix(rgb(tone), rgb(tip), .55), size=size)
	x, y = metres(c)
	c.lay(rgb(tone) * .50, span(noise(x, y, .10, c.seed + 4, 3), .50, .80) * .60)
	return c


def hide(c, tone=HIDE):
	"""Leather that has been wet and dried by a fire too often"""
	leather(c, tone, worn=.9)
	x, y = metres(c)
	split = np.abs(noise(x, y, .055, c.seed + 33, 3) - .5)
	c.lay(rgb(tone) * .40, np.exp(-(split / .012) ** 2) * .55)
	c.high = c.high - .0010 * np.exp(-(split / .012) ** 2)
	c.flat()
	return c


# ------------------------------------------------------------------ marks
def hand(c, x, y, size, colour, much=.9, lean=0.0, left=False):
	"""The print of a hand, dipped and pressed on: a palm, a thumb, four fingers, not all of it taken"""
	cs, sn, s = math.cos(lean), math.sin(lean), -1 if left else 1
	p, q = (c.x - x) / size, (c.y - y) / size * c.down * -1
	a, b = (p * cs + q * sn) * s, -p * sn + q * cs
	on = c.cover((np.hypot(a / .40, (b + .02) / .42) - 1) * .4 * size)
	for x0, y0, x1, y1, r in ((-.28, .34, -.42, .86, .088), (-.10, .40, -.14, 1.06, .092), (.10, .40, .13, 1.04, .092), (.27, .32, .38, .84, .080),
		(.30, -.10, .70, .28, .095)):
		d, _ = far(a, b, [(x0, y0), (x1, y1)])
		on = np.maximum(on, c.cover((d - r) * size))
	dry = noise(a * size, b * size, size * .16, c.seed + 91, 3)
	c.lay(colour, on * (.35 + .65 * span(dry, .30, .52)) * much)
	return on


def brand(c, x, y, r, much=1.0):
	"""The mark of the Dreadmarrow, burnt in: a slit between two hooks that close on it"""
	for s in (-1, 1):
		hook = [(x + s * r * a, y + c.down * r * b) for a, b in ((.10, -1.15), (.70, -.72), (.92, .02), (.62, .66), (.20, .90))]
		scorched(c, hook, r * .30, much)
	scorched(c, [(x, y - r * .62), (x + r * .04, y), (x, y + r * .66)], r * .24, much)


def scorched(c, line, wide, much):
	q, t = far(c.x, c.y, curve(line, 6))
	half = wide * (.25 + .75 * np.clip(np.sin(np.clip(t, 0, 1) * math.pi), 0, 1) ** .7) / 2
	c.lay('#1c1418', np.exp(-(np.maximum(q - half, 0) / (wide * .5)) ** 2) * .8 * much)
	burns(c, c.cover(q - half * .55) * much, np.exp(-np.maximum(q - half, 0) / wide) * .5 * much)
	c.high = c.high - .003 * c.cover(q - half) * c.mask


# ------------------------------------------------------------------ what the world has done to all of it
def worn(c):
	"""
	The owner's colour, years after it was dyed. In the game it lies on what is painted here (`teamWorn` of the look): what is grey takes it, dull and
	dark as the grey is; what is brown (mud, a scorched edge, the wool under the dye) stays brown
	"""
	x, y = metres(c)
	c.flat()
	c.lay('#626262', span(noise(x, y, .110, c.seed + 61, 4, .6), .44, .72) * .60)
	c.lay('#c4c4c4', span(noise(x, y, .075, c.seed + 63, 3, .55), .56, .78) * .30)
	c.lay('#3c3c3c', span(noise(x * 2.2, y * .7, .030, c.seed + 65, 3), .62, .80) * .40)
	# (duller and darker than the pure colour by about a third: that is what a grey of .66 takes)
	c.colour = c.colour * .80
	# (where the dye has gone, and mud from below)
	bare = noise(x, y, .055, c.seed + 67, 4, .6)
	c.lay('#7a583c', span(bare, .64, .74) * .72)
	c.lay('#4c2f1d', span(c.v + .40 * (noise(x, y, .06, c.seed + 69, 3) - .5), .78, 1.06) * .75)
	# (holes that sparks have eaten, and a scorched rim)
	hole = noise(x, y, .045, c.seed + 71, 2)
	c.lay('#6b3a20', np.exp(-((hole - .835) / .016) ** 2) * .7)
	c.lay('#33211a', span(hole, .84, .87) * .8)
	# (above and below only: many a card is one half of a thing, and its side is the middle)
	rim = c.edge('tb') - .006 - .014 * span(noise(x, y, .030, c.seed + 73, 3), .45, .75)
	c.lay('#5a2d17', span(rim, .010, .0) * .70)
	c.lay('#2f1d15', span(rim, .001, -.004) * .70)


def weathered(card, plain):
	"""Laid over a finished drawing, by where on the body it is. `plain`: a face, that must still be read"""
	c, k = card, .45 if plain else 1.0
	c.flat()
	x, y = metres(c)
	up = span(c.out[..., 2], .15, .85)
	grain = noise(x, y, .050, c.seed + 41, 4, .62)
	high = c.place[..., 2]
	stands = np.clip((c.high - blur(c.high, 5.0)) / .0016, 0, 1)
	dead = 1 - np.clip(c.glow, 0, 1)
	if now('freezing'):
		own = c.colour.copy()
		rime = np.maximum(span(up * .52 + grain * .85, .84, 1.06) * .85, stands * span(grain, .44, .68) * .35)
		speck = span(noise(x, y, .008, c.seed + 43, 2), .40, .66)
		c.lay(mix(own, rgb(FROST), .62), rime * (.45 + .55 * speck) * k * dead * (1 - .45 * getattr(c, 'dull', 0)))
		c.lay('#eef4f8', span(noise(x, y, .009, c.seed + 47, 2), .66, .80) * rime * .55 * k * dead)
		c.lay(SOOT, span(high + .10 * grain, .30, .04) * .45 * k * dead)
	if now('corrupted'):
		veined(c, k * (1.0 if hasattr(c, 'flesh') or plain else .55) * dead)
		c.lay('#241c24', span(high + .25 * (grain - .5), .55, .0) * .40 * k * dead)
	if now('laststand'):
		c.lay(ASH, span(up * .55 + grain * .75, .80, 1.06) * .50 * k * dead)
		c.lay(ASH, span(high + .16 * grain, .36, .05) * .34 * k * dead)
		if not plain: charred(c, dead)


def veined(c, k):
	"""Black, under the skin and through all he wears, branching"""
	x, y = metres(c)
	x = x + .05 * noise(x, y, .07, c.seed + 52, 3)
	for size, wide, much in ((.19, .024, 1.0), (.085, .020, .75)):
		run = np.abs(noise(x, y, size, c.seed + 53, 2, .4) - .5)
		where = span(noise(x, y, size * 2.4, c.seed + 57, 2), .32, .52) * k * much
		c.lay('#3a2c3c', np.exp(-(run / (wide * 2.6)) ** 2) * where * .60)
		c.lay('#120d16', np.exp(-(run / wide) ** 2) * where)
		c.high = c.high + .0022 * np.exp(-(run / wide) ** 2) * where


def charred(c, dead):
	"""Burnt through in places, the edge of the burn still going"""
	x, y = metres(c)
	burnt = noise(x, y, .13, c.seed + 45, 4, .55)
	c.lay('#2b2224', span(burnt, .63, .70) * .80 * dead)
	c.lay('#6b3a26', np.exp(-((burnt - .625) / .014) ** 2) * .70 * dead)
	edge = np.exp(-((burnt - .640) / .0055) ** 2) * span(noise(x, y, .06, c.seed + 47, 2), .50, .62)
	c.lay('#ff7a24', edge * .85 * dead)
	c.glow = np.maximum(c.glow, edge * .7 * dead)
	c.lay(DRIED, span(noise(x, y, .10, c.seed + 49, 4, .6), .66, .72) * .55 * dead)


def finish(k):
	"""Goes over every card of a body once it is dressed"""
	for card in k.m.cards:
		if card.get('gone over'): continue
		card['gone over'] = True
		def draw(c, was=card['paint'], plain=card.get('plain'), team=card.get('team')):
			was(c)
			if team: worn(c)
			weathered(c, plain)
			# (dark in what happened to them, not in tone: they must stand out from dead ground)
			if not team: c.colour = np.clip(c.colour * 1.09 + .012, 0, 1)
		card['paint'] = draw


# ------------------------------------------------------------------ things to put on a body
SIDED = {'both': True, 'l': False, 'r': 'only'}


def bindings(k, limb, v, paint, size=1.0, turns=5, thick=.012, side='both', team=False, share=None, fine=1.2, slim=1.0):
	"""Strips wound round a limb (`arm` or `leg`, from `v[0]` to `v[1]` of it): every turn stands off the one below"""
	size = size * k.bulk
	whole = arm_fn(k.rig, size, slim) if limb == 'arm' else leg_fn(k.rig, size, slim)
	loose = lambda u, w: .006 + thick * (np.mod(w * turns + .25 * np.sin(u * math.tau), 1) * .8 + .2) + .004 * np.sin(u * 9 + w * 23)
	k.m.surf(out_from(part_of(whole, v=v), loose), 10, turns * 2 + 1, paint, arm() if limb == 'arm' else leg(), mirror=SIDED[side], fine=fine, rim=.010,
		rims='tb', team=team, share=share)


def fringe(k, edge, us, long, wide, paint, bones, down=(0, 0, -1), out=.35, share='tuft', sides=4, flat=.55, seed=3, mirror=True):
	"""Tufts of fur (or thread) that stand out of an edge: `edge(u)` a place and the way out of it"""
	r = np.random.RandomState(seed)
	for u in us:
		p, away = edge(u)
		way = unit(np.asarray(down, 'f8') + away * out + V(r.uniform(-.25, .25), r.uniform(-.10, .10), 0))
		l = long * r.uniform(.70, 1.25)
		tip = p + way * l + V(0, 0, -.12 * l)
		k.m.surf(lock([p - way * l * .35 + away * .004, p + way * l * .35 + away * l * .16, tip], wide * r.uniform(.8, 1.2), flat, tuple(away), .06), sides, 3, paint,
			bones, mirror=mirror, share=share, fine=1.0)


def mantle(k, paint, tuft, top=None, low=.17, by=.055, dip=.06, long=.10, wide=.034, bones=('chest', 'neck', 'shoulder.l', 'upperarm.l'), front=1.0, rows=2):
	"""A pelt over the shoulders, thick, its edge in tufts. `front`: how far it reaches down before"""
	top = k.nk + .015 if top is None else top
	foot = lambda u: k.nk - low * mix(front, 1.0, ease(u * 1.6)) - dip * np.sin(np.asarray(u) * math.pi * 2.6) ** 2
	lies = k.over(lambda u: top + 0 * u, foot, lambda u, v: by * (.45 + .75 * np.sin(np.clip(v, 0, 1) * math.pi * .86) ** .7) + .006 * np.sin(u * 23 + v * 9), paint, 12, 6,
		1.5, .02, bones=bones)
	if k.m.dry: return lies
	def edge(v):
		def at(u):
			p, q = (np.asarray(lies(np.array([u]), np.array([w])), 'f8')[0] for w in (v, v - .05))
			middle = V(0, k.yn, p[2])
			return p, unit((p - middle) * V(1, 1, 0)) * .8 + V(0, 0, .2)
		return at
	for row in range(rows):
		fringe(k, edge(1.0 - .34 * row), np.linspace(.02, .98, 13) + .03 * row, long, wide, tuft, bones, seed=3 + row)
	return lies


def icicles(k, spots, bones, share='icicle', mirror=False):
	"""Where water ran off them and stopped: (place, how long)"""
	if not now('freezing'): return
	def ice(c):
		c.lay('#b9d0de', 1)
		c.lay('#f2f8fc', bump(c.u, c.v, .42, .25, .12, .5) * .9)
		c.lay('#7f9db4', span(np.abs(c.u - .5), .2, .5) * .6)
	for p, long in spots:
		p = V(*p)
		k.m.surf(tube([p + V(0, 0, .015), p - V(0, 0, long * .5), p - V(0, 0, long)], [(0, .013, .013), (.4, .009, .009), (1, .001, .001)]), 5, 3, ice, bones, share=share,
			fine=.8, mirror=mirror)


def growths(k, spots, bones, wide=.024, share='growth', mirror=False):
	"""Bone and horn out of the body, through whatever is over it: (from, which way, how long, how it bends)"""
	def grown(c):
		bone(c, '#cbbfa9')
		c.flat()
		c.lay('#3a2830', span(c.v, .34, .0) * .95)
		c.lay('#7a5a58', np.exp(-((c.v - .34) / .10) ** 2) * .5)
		ring = np.abs(np.mod(c.v * 9 + .3 * np.sin(c.u * 6), 1) - .5)
		c.lay('#6a5648', span(ring, .12, .02) * span(c.v, 1, .3) * .6)
		c.high = c.high - .002 * span(ring, .12, .02)
		c.lay('#f2ead8', span(c.v, .72, 1) * .7)
	for p, way, long, bend in spots:
		p, way, bend = V(*p), unit(V(*way)), V(*bend)
		k.m.surf(lock([p - way * .02, p + way * long * .5 + bend * long * .15, p + way * long * .85 + bend * long * .55], wide * (.6 + long * 2.2), .85, (0, -1, .1) if abs(way[1]) < .8 else (0, 0, 1),
			.04), 7, 6, grown, bones, share=share, fine=1.4, mirror=mirror)


def ribs(k, heights, reach=.30, by=.030, thick=.020, bones=('spine', 'chest')):
	"""Ribs that are not theirs, come round from behind and closed on them: `reach` how near the middle of the chest their ends come (0 to 1)"""
	def grown(c):
		bone(c, '#c9bca6')
		c.flat()
		c.lay('#46333a', span(c.v, .20, .0) * .9)
		c.lay('#fbf3e2', bump(c.u, c.v, .42, .5, .10, .6) * .45)
		c.lay('#f2ead8', span(c.v, .80, 1) * .7)
	for i, z in enumerate(heights):
		line = []
		for t in np.linspace(0, 1, 9):
			a = mix(math.pi * .96, math.pi * reach, t)
			h = z + .075 * math.sin(t * math.pi * .75) - .085 * t ** 2
			w, f, b, y = k.round_(min(h, k.nk - .04))
			off = by * (1 + .9 * math.sin(t * math.pi)) - .012 * span(t, .85, 1)
			p = 2 / 2.3
			s, q = math.sin(a), math.cos(a)
			line.append((abs(s) ** p * w + s * off, y - math.copysign(abs(q) ** p, q) * (f if q > 0 else b) - q * off, h))
		k.m.surf(tube(line, [(0, thick * 1.3, thick * 1.1), (.4, thick, thick * .8), (.85, thick * .62, thick * .55), (1, .003, .003)], front=(0, 0, 1)), 7, 12, grown, bones,
			mirror=True, share='rib', fine=1.3)


def on_limb(k, limb, t, turn, by=0.0, side='.l'):
	"""A place on an arm or a leg, `t` along it (0 to 1), `turn` round it (.5 its outer side, or its front) → where, and the way out"""
	size = k.known.get(limb + ' big', 1.0)
	fn = arm_fn(k.rig, size) if limb == 'arm' else leg_fn(k.rig, size)
	p = np.asarray(fn(np.array([turn]), np.array([t])), 'f8')[0]
	middle = np.asarray(fn.at(np.array([t])), 'f8')[0]
	out = unit(p - middle)
	return p + out * by, out
