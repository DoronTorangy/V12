"""
The Unburied: whoever fell near the Dreadmourn and got up again. The unit's own model gone over, so it follows when its makers work on it again
(`states.over`): what it wore is drained, muddied to the knees and torn, its face has fallen in to the skull, and what holds it up shines amber
out of its eyes and out of the wounds it died of. Added to it: ribs that stand out of its side, the shafts that are still in its back.

How to use it: `build.py` writes `<id>.unburied.glb` beside every one of the four peoples it builds, from the maker as it is then; nothing is to be added there.
Heroes stand in `LORDS` (both eyes lit, more of their own colour left), who is wood or metal all through in `MADE`, who keeps his own face in `HIMSELF`.
In the game: `unit.look = 'unburied'`, or the component of `src/dead/unburied.ts`; `folk.json` says who has the file (`states`). Then make its lighter levels (`npm run lod`).
"""
import math

import numpy as np

import states
from brush import mix, noise, span
from demon import AMBER, AMBERHOT, bony, horn
from demongear import Held
from form import V, tube
from model import unit
from stuff import metres

# (those that are wood, brass or fired clay all through: nothing of theirs is flesh. They burn from within all the same)
MADE = ('conchbreaker', 'kilnhurler', 'slagdrifter', 'boltwain')
# (what a hanging thing's card is called, in all four races)
HANGS = ('cape', 'cloak', 'hem', 'skirt', 'sash', 'tabard', 'rag', 'cloth', 'strip', 'banner', 'sail', 'veil', 'apron', 'scarf', 'tail', 'fringe', 'flap', 'coat', 'mantle', 'net', 'wing', 'fur')
HAIR = ('hair', 'strands', 'beard', 'brow', 'lash', 'braid', 'lock', 'plait', 'moustache', 'feather', 'plume', 'crest')
EYES = ('eye', 'iris', 'pupil', 'ball')
MUD, ASH, ROT = '#2c2420', '#8f8c86', '#2f2524'

# who is not to be somebody's dead, but himself: his face is his yet
HIMSELF = ('kell',)
# (the great ones: both their eyes burn, and more is left on them of what they wore, so that one finds them among their soldiers)
LORDS = ('tidesworn', 'krakenbride', 'whalebane', 'cinderhart', 'glazemother', 'fusewick', 'stormshepherd', 'skyquiver', 'herdfather', 'palewing', 'silkreaver', 'duskregent')


class Body:
	"""Where things are on whoever it is: the wounds, the eyes, the mouth, as far as it has them"""
	def __init__(self, m):
		rig = m.rig
		# (whoever sits on a beast is made above it: `stands` is how tall that one is alone)
		self.tall = getattr(m, 'stands', None) or max(float(p['p'][:, 2].max()) for p in m.pieces)
		self.size = np.clip(self.tall / 1.9, .8, 2.4)
		self.points = np.concatenate([p['p'] for p in m.pieces])
		self.faces = np.concatenate([p['n'] for p in m.pieces])
		has = lambda *names: next((np.array(rig[n]) for n in names if n in rig.joints), None)
		middle = has('chest', 'spine', 'body', 'hips')
		if middle is None:
			middle = np.array((0, 0, self.tall * .55))
		self.chest = middle + V(0, 0, .13 * self.size)
		self.bone = next((n for n in ('chest', 'spine', 'body', 'hips') if n in rig.joints), None)
		self.eye, self.mouth, self.head = None, None, None
		hd = getattr(m, 'hd', None)
		# (a beast says only where its head is: nothing is known there of eyes and mouth)
		if hd is not None and (hasattr(hd, 'eye') or hasattr(hd, 'apart')):
			at, h = np.array(hd.at), hd.h
			if hasattr(hd, 'eye'):
				x, y, out = hd.eye
				self.eye = at + V(x, -(out + .06), y) * h
			else:
				self.eye = np.array(hd(.142 * hd.apart[2], hd.mine[5]))
			self.mouth = at + V(0, -.34, .205) * h
			self.head = h
			# (the middle of the head, from front to back)
			self.axis = self.eye[1] + .30 * h
		# (who comes back to somebody who knows him has his own face yet)
		self.himself = m.name in HIMSELF
		self.lord = m.name in LORDS
		thigh = has('upperleg.l')
		# (place, how big, whether ribs are seen in it, how much light comes out of it)
		self.wounds = [(self.on(self.chest + V(.085, 0, -.03) * self.size, (.35, -1, 0)), .115 * self.size, True, 1.0), (self.on(self.chest + V(-.06, 0, .06) * self.size, (-.2, 1, .1)), .095 * self.size, True, 1.0)]
		if self.himself:
			# (one wound, through the breastbone and out behind)
			self.wounds = [(self.on(self.chest + V(0, 0, .02) * self.size, (0, y, 0)), size * self.size, False, 1.0) for y, size in ((-1, .090), (1, .066))]
			return
		if thigh is not None:
			self.wounds.append((self.on(thigh + V(0, 0, -.14 * self.size), (.5, -1, 0)), .060 * self.size, False, .0))
		shoulder = has('upperarm.l')
		if shoulder is not None:
			self.wounds.append((self.on(shoulder + V(.03, 0, .02), (.6, -.4, .8)), .046 * self.size, False, .0))

	def over(self, p):
		"""Which of the places are above its eyes, on its head"""
		return (np.abs(p[..., 0]) < .5 * self.head) & (np.abs(p[..., 1] - self.axis) < .55 * self.head) & (p[..., 2] > self.eye[2] + .1 * self.head) & (p[..., 2] < self.eye[2] + .8 * self.head)

	def on(self, at, way):
		"""The place on the outside of it that is met from `at` going `way`"""
		way = unit(V(*way))
		rel = self.points - at
		along = rel @ way
		off = np.linalg.norm(rel - along[:, None] * way, axis=1)
		near = (off < .055 * self.size) & (along > 0) & (along < .6 * self.size)
		if not near.any():
			near = off < np.partition(off, 12)[12]
		return at + way * float(np.percentile(along[near], 70))


def drained(body, made):
	"""What is laid over every card of it"""
	def how(card, c):
		x, y = metres(c)
		p = c.place
		name = card.get('said', '')
		seed = card['seed'] + 40
		grey = (np.clip(c.colour, 0, 1) @ np.array((.3, .59, .11), 'f4'))[..., None]
		if card['team']:
			# (a rag of its owner's colour is left, no whole band: the rest is earth, brown enough that the client leaves it as it is: `teamWorn`)
			c.colour = (c.colour * .80).astype('f4')
			left = span(noise(x, y, .11, seed, 4), .45, .55) if body.lord else span(noise(x, y, .11, seed, 4), .55, .63)
			c.lay('#3e3122', (1 - left) * .96)
			c.lay('#221a13', (1 - left) * span(noise(x, y, .045, seed + 6, 3), .45, .75) * .7)
		elif body.himself and any(word in name for word in ('strip', 'knot')):
			# (his strips stay yellow: they are how one knows him from afar)
			c.colour = (c.colour * .80).astype('f4')
			c.lay('#2a2622', span(noise(x, y, .05, seed, 4), .54, .80) * .6)
		else:
			if body.himself:
				c.colour = (c.colour * .16 + grey * np.array((.60, .66, .67), 'f4')).astype('f4')
			else:
				# (grey, clay, wet earth. What was brightest on them keeps a dull rest of itself: one people is told from another by it)
				tints = np.array(((.93, .96, 1.0), (.90, .87, .82), (.60, .58, .57)), 'f4')
				which = noise(x, y, .22, seed + 5, 3)[..., None]
				ground = mix(mix(tints[0], tints[1], span(which, .38, .54)), tints[2], span(which, .56, .70))
				bright = (c.colour.max(-1) - c.colour.min(-1))[..., None]
				keeps = (.10 + (.52 if body.lord else .36) * span(bright, .07, .30))
				c.colour = (c.colour * keeps + grey * ground * (1 - keeps * .8)).astype('f4')
			c.lay(ASH, span(noise(x, y, .13, seed, 4), .56, .82) * .35)
			c.lay(ROT, span(noise(x, y, .10, seed + 1, 4), .50, .78) * .60)
		# (dust on whatever looks up: the game looks down on them, and the ground they walk on is black)
		if not card['team'] and not body.himself:
			c.lay('#b9bbbb', span(c.out[..., 2], .10, .85) * (.22 + .34 * noise(x, y, .05, seed + 7, 3)))
		# (the earth it lay in)
		wet = span(p[..., 2], .45 * body.size, .06) * (.35 + .65 * noise(x, y, .06, seed + 2, 3))
		c.lay(MUD, wet * .9)
		c.metal = c.metal * .5
		c.glow = c.glow * .25
		if any(word in name for word in HANGS):
			ragged = noise(x, y * .45, .055, seed + 3, 3) + .62 * span(c.v, .55, 1.0) * noise(x, y * .1, .020, seed + 4, 2)
			c.cut(1 - span(ragged, .60, .66))
			c.lay('#120e0e', span(ragged, .50, .60) * .8)
		wounds(c, body, seed, made)
		if body.eye is not None:
			face(c, body, card, name)
		elif any(word in name for word in EYES):
			c.lay(AMBER)
			c.lay(AMBERHOT, np.exp(-((np.hypot(c.u - .5, c.v - .5) / .22) ** 2)))
			c.shines(1.0)

	return how


def wounds(c, body, seed, made):
	if max(c.wide, c.tall) < .30 * body.size:
		# (a link of a chain, a buckle, a charm: it hangs before the wound and has none itself)
		return
	p = c.place
	rough = .55 * (noise(p[..., 0] + p[..., 1], p[..., 2], .035 * body.size, seed + 5, 3) - .5)
	for at, size, ribbed, lit in body.wounds:
		far = np.linalg.norm((p - at) / np.array((1, 1, 1.35)), axis=-1) / size + rough
		if far.min() > 1.7:
			continue
		# (only what is lit is red: a dark one is a hole with earth in it)
		c.lay('#1c0d0e' if lit else '#1b1a1b', span(far, 1.65, 1.05) * (.85 if lit else .55))
		c.lay('#6a5a4c' if made else '#7a5a4c' if lit else '#7b7770', np.exp(-(((far - 1.0) / .07) ** 2)) * .8)
		inside = span(far, .98, .84)
		# (a fire far in, not a lamp: strong only in the middle, and between the ribs)
		light = inside * (.12 + .55 * span(far, .75, .10))
		if ribbed and not made:
			row = np.abs(np.mod((p[..., 2] - at[2]) / (.050 * body.size) + .5 * np.abs(p[..., 0] - at[0]) / size, 1) - .5)
			bone = span(row, .24, .17)
			c.lay('#140808', inside)
			c.lay('#7f7562', inside * bone)
			c.lay('#2f2620', inside * bone * span(row, .05, .17) * .9)
			light = light * (1 - bone)
		else:
			c.lay('#140808' if lit else '#100f11', inside)
		if body.himself:
			# (deep: its walls are dark, torn in long shreds, the broken ends of the breastbone stand in it from above and below, and what is lit is far in)
			walls = far + .75 * (noise(p[..., 0], p[..., 2] * .35, .016, seed + 6, 3) - .5)
			light = span(walls, .74, .10) * inside
			c.lay('#5a1c16', inside * np.exp(-(((walls - .84) / .10) ** 2)) * .8)
			x, z = p[..., 0] / size, (p[..., 2] - at[2]) / size
			splinter = .34 * np.abs(np.mod(np.abs(x) * 7.3 + .2, 1) - .5) + .30 * (noise(x, z, .22, seed + 7, 2) - .5)
			wide = np.where(z > 0, .27, .20) * (1.15 - .30 * np.abs(z))
			bone = span(np.abs(x) + .10 * (noise(x, z, .30, seed + 8, 2) - .5), wide, wide - .06) * span(np.where(z > 0, z - .34, -z - .58) + splinter, .10, .16) * inside
			c.lay('#a89a7e', bone)
			c.lay('#4a3528', bone * span(np.abs(x), wide - .16, wide - .02) * .85)
			c.lay('#6b1c12', bone * span(np.where(z > 0, z - .34, -z - .58) + splinter, .30, .14) * .7)
			light = light * (1 - bone)
		c.lay('#1d1a1a', light * (1 - lit))
		light = light * lit
		c.lay('#b0480a', light)
		c.lay(AMBER, light * span(far, .72, .30))
		c.lay(AMBERHOT, light * span(far, .40, .05) * .8)
		c.shines(np.clip(light, 0, 1))
	# (and cracks run from them)
	near = np.min([np.linalg.norm(p - at, axis=-1) / size for at, size, _, lit in body.wounds if lit], axis=0)
	line = np.exp(-((np.abs(noise(p[..., 0] + .7 * p[..., 1], p[..., 2], .085 * body.size, seed + 9, 3) - .5) / .010) ** 2)) * (span(near, 1.75, 1.2) if body.himself else span(near, 2.6, 1.3)) * span(near, .9, 1.05)
	c.lay('#a34e0c', line * .75)
	c.shines(line * .32)


def tooth_row(along, high, seed):
	"""Where there are teeth in a row that runs `along`, `high` over its middle (both in heads): long, bare to the root, no two alike, some gone"""
	many = 24
	which = np.floor(along / .031).astype(int)
	dice = np.random.default_rng(seed)
	long, gone = dice.uniform(.70, 1.25, (2, many)), dice.random((2, many)) < .17
	row = (high > 0).astype(int)
	length = np.where(gone[row, which % many], .008, .046 * long[row, which % many])
	between = np.abs(np.mod(along / .031, 1) - .5)
	narrow = .43 - .17 * np.clip(np.abs(high) / .05, 0, 1)
	return span(between, narrow, narrow - .09) * span(np.abs(high), length, length - .008) * span(np.abs(high), .003, .007)


def face(c, body, card, name):
	"""Fallen in to the skull, grey: one eye put out, the other alight; no lips, and the cheek on that side torn open to the hinge of the jaw"""
	p, h = c.place, body.head
	side = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
	far = np.linalg.norm((side - body.eye) / np.array((1.15, 1.6, .85)), axis=-1) / h
	if far.min() > .30:
		if not card.get('plain') and not any(word in name for word in HAIR) and body.over(p).any():
			split_helm(c, body)
		return
	ahead = span(-c.out[..., 1], .0, .35)
	if any(word in name for word in EYES):
		c.lay(AMBER)
		c.lay(AMBERHOT, .6)
		c.shines(1.0)
		return
	if any(word in name for word in HAIR):
		return
	if not card.get('plain'):
		split_helm(c, body)
		if far.min() < .05:
			# (whoever goes with a covered face: it burns through)
			c.lay('#120a0a', span(far, .150, .090) * ahead * .9)
			through = span(far, .080, .045) * ahead
			c.lay(AMBER, through)
			c.lay(AMBERHOT, span(far, .046, .014) * ahead)
			c.shines(through)
		return
	x, z = p[..., 0] / h, (p[..., 2] - body.eye[2]) / h
	if body.himself:
		his_own(c, x, z, far, ahead, (p[..., 2] - body.mouth[2]) / h)
		return
	rough = noise(x, z, .055, 31, 3) - .5
	# (the skin of a man a week dead: grey, blotched, its veins black)
	grey = (np.clip(c.colour, 0, 1) @ np.array((.3, .59, .11), 'f4'))[..., None]
	c.colour = (c.colour * .16 + (.10 + grey * .62) * np.array((.80, .82, .76), 'f4')).astype('f4')
	c.lay('#4b3f47', span(noise(x, z, .16, 32, 3), .48, .72) * .55)
	vein = np.abs(noise(x, z * .7, .10, 33, 3) - .5)
	c.lay('#231c24', np.exp(-((vein / .014) ** 2)) * .55)
	# (under the cheekbones, at the temples, beside the nose)
	near = np.abs(x)
	c.lay('#1c1418', np.exp(-(((near - .215) / .070) ** 2) - ((z + .220) / .105) ** 2) * .90)
	c.lay('#1c1418', np.exp(-(((near - .31) / .055) ** 2) - ((z - .11) / .09) ** 2) * .70)
	c.lay('#a9a592', np.exp(-(((near - .225) / .070) ** 2) - ((z + .085) / .026) ** 2) * ahead * .55)
	# the eyes: pits, and in the left one what holds him up
	c.lay('#0b0708', span(far + rough * .05, .180, .100) * span(-c.out[..., 1], -.2, .2) * .97)
	alight = 1 if body.lord else span(x, -.02, .02)
	c.lay('#a8520c', span(far, .115, .050) * ahead * .80 * alight)
	core = span(far, .066, .040) * ahead * alight
	c.lay(AMBER, core)
	c.lay(AMBERHOT, span(far, .044, .014) * ahead * alight)
	c.shines(np.clip(core + .30 * span(far, .12, .05) * ahead * alight, 0, 1))
	# (what ran out of the other)
	run = np.exp(-(((x + .150 + .012 * np.sin(z * 30)) / .020) ** 2)) * span(z, .0, -.05) * span(z, -.36, -.22)
	c.lay('#1a0c0d', run * (0 if body.lord else .85) * ahead)
	# the nose is gone to the bone
	hole = np.abs(x) / np.clip(.018 + (-.115 - z) * .42, .006, .055)
	c.lay('#0b0607', span(hole + rough * .5, 1.15, .85) * span(z, -.100, -.120) * span(z, -.225, -.205) * ahead * .96)
	# the mouth: teeth to the root, back to the hinge on the left
	mz = (p[..., 2] - body.mouth[2]) / h
	round_ = np.arctan2(p[..., 0], np.maximum(-(p[..., 1] - body.axis), 1e-3) * np.sign(-(p[..., 1] - body.axis) + 1e-9)) * .27
	front = span(-c.out[..., 1], -.45, -.15)
	torn = span(round_, .02, .12)
	line = mz - torn * np.clip(round_ - .06, 0, 1) * .30
	reach = np.where(round_ > 0, .355, .130) + rough * .05
	height = (.062 + .020 * torn) * np.clip(1 - (np.abs(round_) / reach) ** 4, 0, 1) ** .5 + rough * .022
	open_ = span(np.abs(line), height, height - .010) * span(np.abs(round_), reach, reach - .015) * front
	edge = span(np.abs(line), height + .035, height) * span(np.abs(round_), reach + .035, reach) * front
	c.lay('#3b1418', edge * .85)
	c.lay('#100607', open_ * .97)
	c.lay('#5e2620', open_ * span(np.abs(line), .030, .062) * .55)
	tooth = tooth_row(round_ + .5, line, 5) * open_
	c.lay('#a8956c', tooth)
	c.lay('#54402c', tooth * span(np.abs(line), .018, .050) * .85)
	c.lay('#d6c8a4', tooth * span(np.abs(line), .020, .006) * .5)


def his_own(c, x, z, far, ahead, mz):
	"""Nothing is torn in it: one knows him at once. Grey, his lips blue, an eye that sees nothing, and in the other what holds him up, its veins black round it"""
	grey = (np.clip(c.colour, 0, 1) @ np.array((.3, .59, .11), 'f4'))[..., None]
	c.colour = (c.colour * .34 + grey * .60 * np.array((.96, 1.0, .98), 'f4')).astype('f4')
	near = np.abs(x)
	c.lay('#54505a', np.exp(-(((near - .150) / .085) ** 2) - ((z + .045) / .055) ** 2) * ahead * .60)
	c.lay('#3c3a40', np.exp(-(((near - .215) / .060) ** 2) - ((z + .215) / .090) ** 2) * .55)
	c.lay('#5d6272', np.exp(-((mz / .030) ** 2) - ((x / .13) ** 4)) * ahead * .60)
	# (blood from the corner of his mouth, long dry, and the earth he lay on, on one side)
	run = np.exp(-(((x + .105 + .010 * np.sin(z * 26)) / .013) ** 2)) * span(mz, .012, -.012) * span(mz, -.26, -.16)
	c.lay('#33100f', run * ahead * .92)
	c.lay(MUD, span(noise(x, z, .07, 34, 4) - .55 * span(x, -.42, -.05), .22, .50) * .55)
	# the left eye
	round_eye = np.arctan2(z, x - .150)
	vein = np.abs(noise(round_eye * .30, far * .35, .055, 35, 3) - .5)
	c.lay('#17121a', np.exp(-((vein / .030) ** 2)) * span(far, .34, .10) * span(x, .0, .03) * .85)
	alight = span(x, .0, .02) * ahead
	c.lay('#2a0f08', span(far, .100, .070) * alight * .85)
	core = span(far, .054, .036) * alight
	c.lay(AMBER, core)
	c.lay(AMBERHOT, span(far, .032, .010) * alight)
	c.shines(np.clip(.70 * core, 0, 1))
	# (the right sees nothing: milk over it)
	c.lay('#a9adb0', span(far, .050, .030) * span(x, .0, -.02) * ahead * .62)


def split_helm(c, body):
	"""What it had on its head did not hold: a gash from the crown down over the brow, black, its lips bent and bright"""
	p, h = c.place, body.head
	x, z = p[..., 0] / h, (p[..., 2] - body.eye[2]) / h
	way = .115 - .10 * (z - .20) + .030 * np.sign(np.sin(z * 41)) * np.abs(np.sin(z * 41)) ** .5
	wide = .012 + .060 * span(z, .10, .62)
	there = span(z, .045, .085) * span(p[..., 1] - body.eye[1], .85 * h, .70 * h)
	off = np.abs(x - way)
	c.lay('#17100f', span(off, wide + .060, wide) * there * .80)
	c.lay('#b9b2a4', np.exp(-(((off - wide - .010) / .008) ** 2)) * there * .65)
	c.cut(1 - span(off, wide, wide - .012) * there)


def sunken(made, body):
	"""Its face falls in and its head hangs to a side: done to the finished places, so what is painted keeps to where it was drawn"""
	rig = made.rig
	if 'head' not in rig.joints:
		return
	under = {'head'}
	for name in rig.names:
		if rig.joints[name][0] in under:
			under.add(name)
	hung = [number for number, name in enumerate(rig.names) if name in under]
	pivot = np.array(rig['neck'] if 'neck' in rig.joints else rig['head'], 'f8')
	roll, nod = (math.radians(9), math.radians(3)) if body.himself else (math.radians(17), math.radians(9))
	for piece in made.pieces:
		share = made.weights(piece)[:, hung].sum(1)
		if share.max() < .02:
			continue
		p, n = np.array(piece['p'], 'f8'), np.array(piece['n'], 'f8')
		if body.eye is not None and piece['card'].get('plain'):
			p = p + fallen_in(p, body) * share[:, None] * (.35 if body.himself else 1)
		for axis, angle in ((1, roll), (0, nod)):
			one, two = (2, 0) if axis == 1 else (1, 2)
			turn = angle * share
			cos, sin = np.cos(turn), np.sin(turn)
			q = p - pivot
			p = q.copy()
			p[:, one], p[:, two] = q[:, one] * cos - q[:, two] * sin, q[:, one] * sin + q[:, two] * cos
			p += pivot
			m = n.copy()
			n[:, one], n[:, two] = m[:, one] * cos - m[:, two] * sin, m[:, one] * sin + m[:, two] * cos
		piece['p'], piece['n'] = p, n


def fallen_in(p, body):
	"""How far each place of a face goes in: sockets, cheeks, temples; the nose to nothing"""
	h = body.head
	x, z = np.abs(p[:, 0]) / h, (p[:, 2] - body.eye[2]) / h
	front = span(p[:, 1] - body.eye[1], .30 * h, .12 * h)
	near = lambda at, high, a, b: np.exp(-(((x - at) / a) ** 2) - ((z - high) / b) ** 2)
	go = np.zeros_like(p)
	go[:, 1] += (near(body.eye[0] / h, .0, .080, .065) * .050 + near(.20, -.23, .075, .10) * .055) * h * front
	go[:, 0] -= np.sign(p[:, 0]) * (near(.235, -.23, .090, .11) * .055 + near(.31, .11, .08, .10) * .040) * h * span(p[:, 1] - body.eye[1], .55 * h, .35 * h)
	limit = body.eye[1] - .030 * h
	nose = span(x, .11, .07) * span(z, .02, -.05) * span(z, -.27, -.23)
	go[:, 1] += np.maximum(limit - p[:, 1], 0) * nose * .85
	return go


def bones(made, body):
	"""Ribs out of its side, shafts in its back"""
	k = Held(made)
	at, size, _, _ = body.wounds[0]
	out = unit(at - body.chest)
	flat = unit(V(out[0], out[1], 0))
	across = np.cross(V(0, 0, 1), flat)
	for number in range(4):
		root = at + V(0, 0, (.62 - .42 * number) * size) - flat * .02 + across * .55 * size
		long = size * (1.15 - .13 * number)
		tip = root - across * long * 1.05 + flat * size * (.50 + .12 * (number % 2))
		horn(k, [root - flat * .02, (root + tip) / 2 + flat * size * .42 + V(0, 0, .02), tip - V(0, 0, size * .16)], .0125 * body.size, body.bone, bony, mirror=False, share='own rib', sides=5, lines=6, fine=1.0, tip=.35)


def shafts(made, body):
	def wood(c):
		c.flat()
		x, y = metres(c)
		c.lay('#6d5238')
		c.lay('#2e2018', span(noise(x, y * .2, .02, 7, 3), .45, .75) * .8 + span(c.v, .94, 1.0) * .8)
		c.lay('#d8c8a8', span(c.v, .05, .0) * .9)

	def vane(c):
		c.flat()
		c.lay('#8f8a82')
		c.lay('#3a3432', span(np.abs(np.mod((c.v + c.u * .4) * 9, 1) - .5), .25, .5) * .7)
		c.cut(span(noise(*metres(c), .03, 5, 2) + .4 * (1 - c.u), .40, .48))

	for number, (x, z, way, long) in enumerate(((.10, .10, (.30, 1, .42), .30), (-.09, .02, (-.42, 1, .12), .34), (.02, -.10, (.05, 1, .60), .20))):
		go = unit(V(*way))
		foot = body.on(body.chest + V(x, 0, z) * body.size, (go[0] * .4, 1, 0))
		long *= body.size
		tip = foot + go * long
		made.surf(tube([tuple(foot - go * .05), tuple(foot + go * long * .5), tuple(tip)], [(0, .0085, .0085), (1, .0080, .0080)]), 5, 2, wood, body.bone, share='their shaft', fine=.8)
		if number == 2:
			continue
		for turn in (0, 2.09, 4.19):
			side = unit(np.cross(go, V(0, 0, 1)))
			up = np.cross(side, go)
			out = side * math.cos(turn) + up * math.sin(turn)
			fin = lambda u, v, out=out, go=go, tip=tip: tip - go * ((.02 + np.asarray(v, 'f8') * .11 + .02 * np.asarray(u, 'f8')) * body.size)[..., None] + out * (np.asarray(u, 'f8') * .034 * body.size)[..., None]
			made.surf(fin, 1, 2, vane, body.bone, share='their vane', fine=1.0, off=tuple(tip + np.cross(out, go)))


def of(m):
	if m.rig is None or getattr(m, 'husk', False):
		return None
	body = Body(m)
	hollow = m.name in MADE
	names = {id(card): name for name, card in m.shared.items()}
	# (a plain head is one half drawn and its mirror: its two sides did not fare alike. A card of clay lies whole)
	halves = {id(piece['card']) for piece in m.pieces if piece['card'].get('plain') and body.eye is not None and piece['p'][:, 0].max() < .01 * body.head}

	def halved(card):
		return id(card) in halves and any(piece['card'] is card and piece['p'][:, 0].min() > -.01 * body.head for piece in m.pieces)

	def kept(piece):
		# (of its two eyes the left is left)
		if body.eye is None or body.lord or not any(word in names.get(id(piece['card']), '') for word in EYES):
			return True
		middle = piece['p'].mean(0)
		return not (middle[0] < -.02 * body.head and abs(middle[2] - body.eye[2]) < .15 * body.head)

	made = states.over(m, 'unburied', drained(body, hollow), kept, min(m.size, 1024), apart=halved)
	if not hollow and body.bone and not body.himself:
		bones(made, body)
	if body.bone:
		shafts(made, body)
	if not hollow:
		sunken(made, body)
	return made


states.STATES['unburied'] = of
