"""
What the Windhollow wear, and what four hundred years without land have made of it: hide and undyed wool, bone, a little iron taken from others. Storm
yellow is for war and for the dead: paint, and the strips with the names (`written.py`). The owner's colour is in paint, strips and feathers, never in
a cloth that hangs in front.

Paints first (each lays itself on a card), then things to put on a body, then `ridden(k)`, which goes over every card at the end.
"""
import math
import numpy as np
from brush import noise, rgb, span
from beast import feathers
from form import V, cape, lock, part_of, torn
from kiln import bindings, felt, frayed, hand, hide, pelt, rags
from stuff import bone, cloth, drape, metal, metres, skin, stitches
import trinkets
import written

HIDE, HIDEDARK, HIDELIGHT = '#6a4a37', '#46322a', '#92704f'
WOOL, WOOLDARK = '#a08c70', '#5f5046'
FUR, FURTIP = '#6f553f', '#b99f7a'
BONE, IRON, IRONDARK, CORD = '#bba881', '#85807a', '#3f3a3a', '#97805c'
SKIN, SKINRED = '#98694e', '#8e4a38'
PAINT, SOOT = written.STORM, '#3a2a26'
TEAM, TEAMDARK = '#b2b2b2', '#565656'


# ------------------------------------------------------------------ paints
def of_hide(colour=HIDE, seams=(), more=None):
	"""Hide that has been slept in, sewn along `seams` (lines in shares of the card, from its middle)"""
	def paint(c):
		hide(c, colour)
		x, y = metres(c)
		c.lay(HIDELIGHT, span(noise(x, y, .09, c.seed + 5, 3), .54, .84) * .38)
		for seam in seams:
			line = [(c.wide * a, c.tall * b) for a, b in seam]
			c.line(line, .010, HIDEDARK, .005, .7, (0, 0))
			stitches(c, line, CORD)
		if more:
			more(c)
		c.flat()
	return paint


def of_wool(colour=WOOL, folds=3, patches=0, foot=True, more=None):
	"""Undyed wool, felted by weather, patched, its foot in threads"""
	def paint(c):
		felt(c, colour, folds, patches=patches)
		if foot:
			frayed(c, min(.05, c.tall * .2), WOOLDARK)
		if more:
			more(c)
		c.flat()
	return paint


def of_rags(tone='#8b7e6a'):
	return lambda c: rags(c, tone)


def of_fur(colour=FUR, tip=FURTIP, size=.036):
	return lambda c: pelt(c, colour, tip, size)


def old_bone(c, on=1.0):
	"""Bone that has been out in all weathers for years, where `on` says there is some: stained in its cracks"""
	x, y = metres(c)
	c.lay('#8a7250', on * span(noise(x, y, .030, c.seed + 31, 3), .46, .74) * .65)
	c.lay('#4c382a', on * span(noise(x, y * .3, .007, c.seed + 32, 2), .68, .84) * .55)


def of_bone(tone=BONE):
	def paint(c):
		bone(c, tone)
		old_bone(c)
	return paint


def of_horn(c):
	"""Grey-brown, ringed, its tip dark"""
	bone(c, '#8f7c66')
	c.flat()
	x, y = metres(c)
	ring = c.v * 15 + .5 * noise(x, y, .04, c.seed + 3, 2)
	q = np.mod(ring, 1)
	c.high = c.high + .004 * np.sin(q * math.pi) ** .6
	c.lay('#453630', np.exp(-(np.minimum(q, 1 - q) / .13) ** 2) * .75)
	c.lay('#3a2c28', span(c.v, .78, 1.0) * .85)
	c.lay('#cdbb9c', np.exp(-((c.u - .5) / .12) ** 2) * span(c.v, .75, .3) * .35)


def rib(c, line, wide, tone=BONE):
	"""One rib laced on hide: its shadow, itself, and what the years did to it"""
	d, _ = c.line(line, wide * 1.25, '#33211b', .005, .8, (.05, .4))
	was = c.colour.copy()
	c.line(line, wide, tone, .003, 1, (.15, .5))
	old_bone(c, np.clip(np.abs(c.colour - was).sum(-1) * 4, 0, 1))
	c.high = c.high + .009 * span(d, wide * .6, .002)


def iron_scales(c, size=.040, on=None):
	"""Plates of iron and horn, no two from the same coat, laced one over another on hide; some have come off"""
	x, y = metres(c)
	row = np.floor(y / size)
	along = x / size + .5 * np.mod(row, 2)
	q, v = np.mod(along, 1) - .5, np.mod(y / size, 1)
	chance = np.mod(np.sin(np.floor(along) * 12.9 + row * 78.2 + c.seed) * 43758.5, 1)
	outside = np.maximum(np.abs(q) * 2 - .94, v - (.97 - 1.1 * q ** 2))
	there = span(outside, .06, -.04) * (chance > .07)
	hide(c, HIDEDARK)
	metal(c, IRON, there, .55, .8, dark=IRONDARK, sheen=.4)
	c.lay('#8f7c62', there * (chance > .62) * .8)
	c.lay('#6d4a36', there * span(noise(x, y, .05, c.seed + 15, 4), .55, .78) * .65)
	c.lay('#2c211f', np.exp(-((outside - .02) / .05) ** 2) * .75)
	c.lay('#c9beaa', there * np.exp(-((outside + .12) / .05) ** 2) * .28)
	c.high = c.high + .007 * there * (.4 + .6 * v)


def bars(c, x, y, wide, tall, colour=PAINT, many=3, lean=.18, much=.9, seed=0):
	"""Three fingers drawn down: war paint, dry at its end"""
	for i in range(many):
		off = (i - (many - 1) / 2) * wide / many * 1.45
		here = c.x - x - off - lean * (c.y - y)
		down = (c.y - y) / tall
		end = .5 - .10 * ((i + seed) % 2)
		dry = noise(c.x * 1.0, c.y * .25, wide * .09, c.seed + 61 + i, 2)
		on = span(np.abs(here), wide / many * .52, wide / many * .38) * span(np.abs(down), end, end - .06)
		c.lay(colour, on * span(dry, .72 - .1 * np.abs(down), .48) * much)


def lived(c, much=1.0, blood=0.0):
	"""What skin has gone through: burnt by wind, dirt rubbed into it, old cuts; `blood`: how much has dried on it, darkest in the folds"""
	x, y = metres(c)
	c.lay('#8c4a38', span(noise(x, y, .075, c.seed + 81, 3), .50, .80) * .42 * much)
	c.lay('#4d382e', span(noise(x, y, .050, c.seed + 82, 4, .62), .48, .72) * .55 * much)
	c.lay('#6b5444', span(noise(x, y, .012, c.seed + 83, 2), .62, .80) * .35 * much)
	for i in range(3):
		at = np.mod(np.sin((c.seed + 3) * 12.9 + i * 7.7) * 437.5, 1)
		on = np.mod(np.sin((c.seed + 5) * 78.2 + i * 3.1) * 437.5, 1)
		way = .035 * (1 if i % 2 else -1)
		cut = [(c.wide * (at - .5) * .7, c.tall * (.15 + .7 * on)), (c.wide * (at - .5) * .7 + way, c.tall * (.15 + .7 * on) + .030)]
		c.line(cut, .0065, '#5e3228', .001, .55 * much, (.3, .3))
		c.line(cut, .0032, '#cf9c84', .001, .75 * much, (.3, .3))
	if blood:
		c.lay('#4a231e', span(noise(x, y, .045, c.seed + 84, 3), .72 - .20 * blood, .82 - .16 * blood) * .80)


def bare(tone=SKIN, bands=(), colour=PAINT, blood=0.0):
	"""An arm with no fat on it: sinews, veins, dirt, scars; `bands` of paint round it, `(where along it, how wide)`"""
	def paint(c):
		skin(c, tone, SKINRED)
		lean = lambda across, sway: np.abs(c.u - across - sway * np.sin(c.v * 7))
		# (the cords of it, from the shoulder to the elbow and from there to the wrist: a groove, and the light beside it)
		for across, sway, first, last in ((.36, .03, .10, .50), (.60, -.03, .14, .48), (.30, .02, .56, .95), (.46, -.02, .58, .98), (.64, .02, .56, .92)):
			on = span(c.v, first, first + .08) * span(c.v, last, last - .10)
			c.lay('#56332a', np.exp(-(lean(across, sway) / .026) ** 2) * on * .58)
			c.lay('#c79f80', np.exp(-(lean(across + .055, sway) / .026) ** 2) * on * .40)
			c.high = c.high - .003 * np.exp(-(lean(across, sway) / .030) ** 2) * on
		# (the elbow, all bone)
		c.lay('#563428', np.exp(-((c.v - .535) / .022) ** 2) * .45)
		lived(c, blood=blood)
		rough = span(noise(*metres(c), .020, c.seed + 2, 2), .72, .50)
		for at, wide in bands:
			c.lay(colour, np.exp(-((c.v - at - .012 * np.sin(c.u * 9)) / wide) ** 6) * rough * .9)
		c.flat()
	return paint


def names_on_skin(c, where, line=.017, much=.85):
	"""The names written on the skin itself, once there was no cloth left (`where`: 0 to 1)"""
	written.writing(c, np.asarray(where) * much, line, '#3a2420')


def plume(colour='#4a3a34', tip='#cfc0a0', team=False):
	"""One long feather of a wing: a pale shaft, the vane combed out from it, split where it was bent; the owner's own is grey here"""
	base, light, dark = (TEAM, '#d4d4d4', TEAMDARK) if team else (colour, tip, '#2c2220')

	def paint(c):
		c.lay(base)
		# (it is a flat tube: the shaft runs down the middle of both its faces, its edges lie between them)
		out = 1 - np.abs(np.cos(c.u * math.tau))
		along = c.v * c.tall
		comb = along / .011 - out * 3.2
		c.lay(dark, span(np.abs(np.mod(comb, 1) - .5), .30, .50) * .26)
		c.lay(light, span(noise(c.u * .02, along - out * .035, .030, c.seed, 3), .48, .74) * .55)
		c.lay(dark, span(out, .45, 1.0) * .30)
		# (where it is split)
		for where in (.34, .52, .70):
			c.lay(dark, span(np.abs(c.v - where - out * .05 - .02 * math.sin(c.seed + where * 40)), .010, .002) * span(out, .30, .55) * .9)
		if not team:
			for where in (.30, .50, .70):
				c.lay(dark, span(np.abs(c.v - where - out * .05), .050, .025) * .45)
		c.lay(dark, span(c.v + out * .06, .84, .96) * .70)
		c.lay('#efe6d0', span(out, .055, .020) * span(c.v, .96, .80) * .80)
		c.high = c.high + .002 * span(out, .10, .0)
	return paint


# (the owner's: cloth and paint in grey, coloured by who they fight for)
def own_cloth(c):
	"""Coarse cloth, faded and dirty, a print of a hand on it"""
	felt(c, TEAM, 0)
	x, y = metres(c)
	c.lay(TEAMDARK, span(noise(x, y, .07, c.seed + 8, 3), .56, .84) * .45)
	c.lay('#b8b8b8', span(noise(x, y, .05, c.seed + 9, 3), .60, .86) * .35)


def own_rag(c):
	"""A strip of it, tied: its folds run along"""
	own_cloth(c)
	c.flat()
	for q, lean in ((.30, .10), (.66, -.08)):
		at = c.v - q - lean * np.cos(c.u * math.pi)
		c.lay(TEAMDARK, np.exp(-(at / .06) ** 2) * .8)
		c.high = c.high - .005 * np.exp(-(at / .07) ** 2)


# (paint on faces, in the measure of a head; a face of the ranks is one half twice)
def rough_paint(c, on, colour=PAINT, much=.88):
	c.lay(colour, on * span(noise(c.x, c.y, .05, 5, 2), .74, .50) * much)


def half_mask(c):
	"""From the brow to the cheek, drawn with the flat of the hand, a dark line under it"""
	x, y = np.abs(c.x), c.y
	rough_paint(c, span(x, .070, .095) * span(y, .40, .43) * span(y, .70, .66))
	rough_paint(c, span(np.abs(y - .385 + .10 * (x - .1)), .014, .006) * span(x, .07, .09), SOOT)


def cheek_marks(c):
	"""Two lines under the eye, one on the chin"""
	x, y = np.abs(c.x), c.y
	for at in (.395, .345):
		rough_paint(c, span(np.abs(y - at - .12 * (x - .18)), .014, .007) * span(x, .10, .12) * span(x, .30, .27))
	rough_paint(c, span(x, .016, .009) * span(y, .175, .150))


def brow_marks(c):
	"""Three upright bars over the brow"""
	x, y = np.abs(c.x), c.y
	for at in (.0, .085):
		rough_paint(c, span(np.abs(x - at), .022, .014) * span(y, .615, .635) * span(y, .80, .77))


# ------------------------------------------------------------------ things to put on a body
def face_wrap(k, colour='#75685a', high=(-.06, -.02, .02)):
	"""A rag of wool over nose and mouth, against the wind and what it carries: only the eyes look out"""
	def paint(c):
		cloth(c, colour, weave=.5, shade=.6)
		c.flat()
		for q, lean in ((.26, .16), (.52, -.10), (.80, .12)):
			at = c.v - q - lean * np.cos(c.u * math.pi)
			c.lay('#43392f', np.exp(-(at / .05) ** 2) * .75)
			c.lay('#a59678', np.exp(-((at + .10) / .05) ** 2) * .35)
			c.high = c.high - .007 * np.exp(-(at / .06) ** 2)
	k.cap(paint, [(0, high[0]), (.3, high[1]), (1, high[2])], .088, us=(0, .06, .12, .18, .24, .34, .46, .60, .80, 1), vs=(.735, .80, .87, .94, 1), fine=1.5, rims='tb')


def harness(k):
	"""Two straps crossed over the breast, stitched, mended with cord: what holds a load on a back"""
	def paint(c):
		hide(c, HIDEDARK)
		c.lay(HIDELIGHT, span(noise(*metres(c), .05, c.seed + 6, 3), .55, .80) * .45)
		edge = np.minimum(c.v, 1 - c.v)
		c.lay(CORD, np.exp(-((edge - .16) / .05) ** 2) * (np.mod(c.u * c.wide / .024, 1) < .55) * .85)
		c.flat()
	trinkets.strap(k, paint, 1, .050, .034, share='harness')
	trinkets.strap(k, paint, -1, .050, .044, share='harness')


def own_band(k, side='.l', low=.12, r=.086):
	"""A rag of the owner's colour bound round one arm, its ends hanging"""
	x = 1 if side == '.l' else -1
	arm = k.rig['upperarm' + side]
	written.strips(k, 'ownband' + side, 'upperarm' + side, (arm.x + (r + .006) * x, arm.y + .03, arm.z - low - .03), (.24, .17), .050, spread=(0, .034, 0), front=(x, 0, 0), team=0, share='arm strip', joints=2, down=4)
	bindings(k, 'arm', (.18, .40), own_rag, 1.22, turns=2, side=side[1], team=True, share='own band')


def plumes(k, at, ways, long=.26, wide=.050, parent='chest', team=(0,), share='plume', back=(0, 1, 0)):
	"""Feathers out of one place: `ways` each goes, `team` which of them (their numbers) are the owner's"""
	at = V(*at)
	for i, way in enumerate(ways):
		w = V(*way) / np.linalg.norm(way)
		l = long * (1 - .12 * (i % 3))
		points = [tuple(at), tuple(at + w * l * .5), tuple(at + w * l + V(*back) * l * .16)]
		mine = i in team
		k.m.surf(lock(points, wide, .16, tuple(back), .02), 4, 3, plume(team=mine), parent, team=mine, share='own ' + share if mine else share, fine=1.1)


def hip_names(k, sides=(('.l', .60), ('.r', -.80), ('.b', 1.75)), longs=(.44, .34, .40), wide=.058, team=1, top=.05):
	"""In place of a cloth before it: the names, at the belt, off to the sides and behind. `sides`: a name of its joints and how far round in quarters (0 the front, 1 the left, 2 the back)"""
	for n, (name, turn) in enumerate(sides):
		at = k.spot(turn, k.hp + top, .015)
		angle = turn * math.pi / 2
		out = V(math.sin(angle), -math.cos(angle), 0)
		across = V(math.cos(angle), math.sin(angle), 0)
		mine = longs[n % len(longs):] + longs[:n % len(longs)]
		written.strips(k, 'hipname' + name, 'hips', tuple(at), mine, wide, way=tuple(out * .16), spread=tuple(across * wide * .8), front=tuple(out), team=team if n != 1 else None, share='hip strip')
		written.knot(k, tuple(V(*at)), wide * .42, 'hips', axis=tuple(across), wide=wide * .9, share='hip knot')


def name_mantle(k, longs=((.80, .66, .74), (.70, .82, .62)), back=None):
	"""What a captain carries: the names of all who rode with them and do not any more, down the back from both shoulders. `back`: how far behind, over a cloak"""
	for (s, x), long in zip((('.l', 1), ('.r', -1)), longs):
		at = (.135 * x, k.yn + .150 if back is None else back, k.nk - .060)
		written.strips(k, 'mantle' + s, 'chest', at, long, .078, way=(.05 * x, .16, 0), spread=(.062 * x, 0, 0), front=(0, 1, 0), stiff=.04, share='mantle strip')
		written.knot(k, at, .034, 'chest', axis=(1, 0, 0), wide=.095, share='mantle knot')


def blanket(k, low, wide, back, hands=(), folds=3, fold=.028, foot=.62, sides=.13):
	"""
	The owner's: a dyed blanket thrown over a cloak that was made with the same `low`, `wide`, `back`, `folds` and `fold`, down to `foot` of its length, torn,
	`hands` of paint pressed on it (`across, down, size, lean`, in shares of it)
	"""
	under = cape(k.nk - .035, low, wide, back, folds, fold, hug=.12, high=.05)
	part = torn(part_of(under, (sides, 1 - sides), (.04, foot)), .16, 7)

	def over(u, v):
		return part(u, v) + np.array([0, .030, 0])

	def paint(c):
		own_cloth(c)
		drape(c, TEAM, 4, deep=.55)
		c.flat()
		for across, down, size, lean in hands:
			hand(c, c.wide * across, c.tall * down, size, PAINT, .95, lean)
		frayed(c, .05, TEAMDARK)
	bones = [joint for joint in k.rig.joints if joint.startswith('cape.')]
	k.m.surf(over, 13, 8, paint, (*bones, 'chest'), both=True, team=True, off=(0, -.4, None), share='own blanket')


def arm_names(k, side='.l', longs=(.26, .20), team=None, low=.15, wide=.042, r=.070):
	"""A strip tied round an arm, its ends hanging"""
	x = 1 if side == '.l' else -1
	arm = k.rig['upperarm' + side]
	written.knot(k, (arm.x + .010 * x, arm.y, arm.z - low), r, 'upperarm' + side, axis=(0, 0, 1), wide=.028, share='arm knot')
	written.strips(k, 'armname' + side, 'upperarm' + side, (arm.x + (r + .008) * x, arm.y + .02, arm.z - low - .012), longs, wide, spread=(0, .032, 0), front=(x, 0, 0), team=team, share='arm strip', joints=2, down=4)


def ridden(k, mud=.55, dust=.24):
	"""
	Goes over every card at the end: the mud of the steppe up to the knee (`mud`: how high, in metres) and splashed above it, dust in every fold, and blood
	that dried days ago, most of it low down and on the arm that strikes. Faces are left alone
	"""
	for card in k.m.cards:
		if card.get('plain') or card.get('ridden'):
			continue
		card['ridden'] = True

		def draw(c, was=card['paint'], own=card['team']):
			was(c)
			c.flat()
			if own:
				faded(c)
			road(c, mud, dust, own)
		card['paint'] = draw


def faded(c, dirt=1.0):
	"""
	The owner's colour after a winter in the saddle. In the game it lies on what is grey here, as dull and dark as the grey is; what is brown stays brown
	(`teamWorn` of the look): mud, and the wool where the dye has gone
	"""
	x, y = metres(c)
	c.lay('#5c5c5c', span(noise(x, y, .115, c.seed + 61, 4, .6), .50, .78) * .30)
	bare = noise(x, y * .7, .060, c.seed + 67, 4, .6)
	c.lay('#806a50', span(bare, .66, .78) * .55 * dirt)
	c.lay('#54402f', span(noise(x, y, .032, c.seed + 71, 3), .72, .84) * .45 * dirt)
	# (above and below only: many a card is one half of a thing, and its side is the middle)
	rim = c.edge('tb') - .012 * noise(x, y, .030, c.seed + 73, 3)
	c.lay('#4f3b2c', span(rim, .012, .0) * .65 * dirt)


def road(c, mud, dust, own=False, at=None, blood=1.0):
	"""What the road leaves on one card. `at`: where its places are, when they must run on over a seam; `blood`: how much of it"""
	x, y = at or metres(c)
	seed = 41 if at else c.seed + 41
	grain = noise(x, y, .055, seed, 4, .62)
	high = c.place[..., 2]
	c.lay('#54443a', span(high + .30 * (grain - .5), mud, .04) * .68)
	splash = span(noise(x, y, .026, seed + 3, 2), .64, .74) * span(high, mud * 2.1, mud * .7)
	c.lay('#4a3b33', splash * .55)
	if own:
		return
	c.lay('#a08c6c', span(grain, .56, .84) * dust)
	if not blood:
		return
	# (dried brown, low down, in a few large places rather than many small ones)
	stain = noise(x, y, .130, seed + 7, 3) - .22 * span(high, mud * .8, mud * 2.4)
	c.lay('#50342c', span(stain, .66, .76) * .60 * blood)
	c.lay('#3d2722', span(stain, .76, .86) * .45 * blood)
