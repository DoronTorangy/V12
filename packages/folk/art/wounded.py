"""
What the duel on the hill leaves on those who fought it (`apps/oathbone/design/duel.md`): `wounded` for the four of them, and `hornless` for Skarneth
once the maul has met him. Mud where they fell, blood where the blades were, all of it by place on the body and not by card, so that it runs on from a
plate over a cloth down to a boot. Whoever is made of clay (`clay.py`) has his cuts pressed into it, and is skinned again; the others are gone over
(`states.over`), and where Ashka's side is open there is flesh under the hole.

They are made with the unit (`build.py`), or alone, without touching the unit, its clips or its other states:

  blender --background --factory-startup --python packages/folk/art/wounded.py -- [cinderhart skarneth tidesworn palewing] [only=hornless]

which also says them in `src/folk.json` (`states`, nothing else of it). `horn_of` is Skarneth's horn as it broke: the stump of it is here, the piece that
flies is `apps/oathbone/art/duel/horn.py`.
"""
import math
import os
import sys

if __name__ == '__main__':
	sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
	sys.dont_write_bytecode = True

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

import states
from brush import curve, mix, noise, rgb, span
from clay import FAR, Clay, clouds
from demon import AMBER, AMBERDEEP, AMBERHOT, burning, horned
from dress import said_twice
from form import TORSO, V, rows, tube
from model import unit
from unburied import EYES, HAIR, Body

# who bleeds what (`BLOOD` in `src/looks.ts`): dry at its edge, deep, fresh, its light, and how much it shines of itself
# (dark, all of it: only where it stands thick does what is in it show)
EMBER = dict(dry='#210a08', deep='#3d0d08', fresh='#6c1a08', light='#ffb070', hot='#e0581a', shines=.42)
RED = dict(dry='#1c0606', deep='#390709', fresh='#640c10', light='#e8b0a8', hot=None, shines=.0)
ICHOR = dict(dry='#1a2a20', deep='#2a4a33', fresh='#4a7c48', light='#dcf5cc', hot='#8fd06c', shines=.26)
BLACK = dict(dry='#120809', deep='#190908', fresh='#34110b', light='#d9c2ba', hot='#e2700f', shines=.40)
MUD, MUDPALE, MUDDEEP = '#30251d', '#58483a', '#140e0b'


# ------------------------------------------------------------ where things are
def far_from(p, line, wide=.0, ways=None):
	"""How far places are from a line in the round, and how far along it; only what is nearer than `wide` is asked (the others: far). `ways`: the way out of
	the body at each of its places, and then how deep below it a place lies does not count (the walls of a cut are as near to it as its lips)"""
	line = np.asarray(line, 'f8')
	least, along = np.full(p.shape[:-1], FAR), np.zeros(p.shape[:-1])
	near = ((p > line.min(0) - wide) & (p < line.max(0) + wide)).all(-1)
	if not near.any():
		return least, along
	q = p[near].astype('f8')
	best, where = np.full(len(q), FAR), np.zeros(len(q))
	step = np.linalg.norm(np.diff(line, axis=0), axis=1)
	total, gone = max(step.sum(), 1e-9), 0.0
	for a, b, long in zip(line[:-1], line[1:], step):
		d = b - a
		t = np.clip(((q - a) @ d) / max(long * long, 1e-12), 0, 1)
		off = np.linalg.norm(q - a - t[:, None] * d, axis=1)
		mine = off < best
		best, where = np.where(mine, off, best), np.where(mine, (gone + t * long) / total, where)
		gone += long
	if ways is not None:
		size = np.concatenate([[0], np.cumsum(step)]) / total
		on = lambda what: np.stack([np.interp(where, size, np.asarray(what)[:, i]) for i in range(3)], -1)
		off, out = q - on(line), unit(on(ways))
		best = np.linalg.norm(off - (off * out).sum(-1)[:, None] * out, axis=1)
	least[near], along[near] = best, where
	return least, along


def cloud(there, p, size, seed=0, octaves=3, stretch=(1, 1, 1)):
	"""`clouds` only where something is `there`: the skin of a demon has four million dots, and most of them are not hurt"""
	out = np.zeros(p.shape[:-1])
	if there.any():
		out[there] = clouds(p[there], size, seed, octaves, stretch=stretch)
	return out


class Skinned:
	"""The outside of somebody as he stands at rest: where blood finds its way down it"""
	def __init__(self, pieces):
		points, faces, count = [], [], 0
		for piece in pieces:
			points.append(piece['p'])
			faces += [tuple(int(i) + count for i in dict.fromkeys(f)) for f in piece['f']]
			count += len(piece['p'])
		self.points = np.concatenate(points)
		self.tree = BVHTree.FromPolygons([tuple(p) for p in self.points], [f for f in faces if len(f) > 2])

	def on(self, at, way):
		"""The place met from outside, looking against `way` at `at`"""
		way = unit(V(*way))
		hit = self.tree.ray_cast(Vector(V(*at) + way * 1.2), Vector(-way), 2.4)[0]
		return np.array(hit) if hit else V(*at)

	def run(self, start, long, seed=0, step=.010, sway=.45):
		"""Blood from a place on it: a line down over whatever lies outermost, as far as `long`"""
		dice = np.random.default_rng(seed)
		at, normal, _, _ = self.tree.find_nearest(Vector(start))
		out, lean, gone = [np.array(at)], 0.0, 0.0
		while gone < long:
			lean = lean * .82 + dice.uniform(-1, 1) * sway * .4
			side = unit(np.cross(np.array(normal), V(0, 0, 1)) + 1e-9)
			aim = out[-1] + V(0, 0, -step) + side * lean * step
			found = self.tree.find_nearest(Vector(aim + np.array(normal) * .012), .07)
			if found[0] is None or found[0][2] > out[-1][2] - step * .12:
				# (an edge it hangs from: it falls to what is under it)
				found = self.tree.find_nearest(Vector(aim - V(0, 0, step * 2)), .07)
				if found[0] is None or found[0][2] > out[-1][2] - step * .12:
					break
			gone += float(np.linalg.norm(np.array(found[0]) - out[-1]))
			out.append(np.array(found[0]))
			normal = found[1]
		return np.array(out) if len(out) > 1 else np.array([out[0], out[0] - V(0, 0, step)])

	def drops(self, middle, spread, many, size, seed=0):
		"""Where drops of something sit about a place: (place, how big), many small and few large"""
		dice, out = np.random.default_rng(seed), []
		for _ in range(many):
			at = V(*middle) + dice.normal(size=3) * np.asarray(spread)
			found = self.tree.find_nearest(Vector(at), float(np.max(spread)))
			if found[0] is not None:
				out.append((np.array(found[0]), size * (.25 + .75 * dice.random() ** 3)))
		return out


# ------------------------------------------------------------ what is laid on them
def stands(c, height):
	"""What was drawn stands up by so much (metres), and takes the light"""
	if hasattr(c, 'relief') and hasattr(c, 'bend'):
		c.n = np.asarray(c.out, 'f8')
		c.relief(np.asarray(height, 'f8'), 1.0)
	else:
		c.high = c.high + np.asarray(height, 'f4')


def wet(c, much, thick, kind, bright=1.0):
	"""Blood where `much` (0 to 1) says, `thick` 0 to 1 how much of it lies there: dry and dark at its edge, a light on it where it stands"""
	much, thick = np.clip(much, 0, 1), np.clip(thick, 0, 1)
	if not (much > .01).any():
		return
	p = c.place
	there = much > .01
	c.lay(kind['dry'], much * (.70 + .28 * span(thick, .0, .3)))
	c.lay(kind['deep'], much * span(thick, .15, .50) * .9)
	c.lay(kind['fresh'], much * span(thick, .48, 1.0) * .80 * bright)
	if kind['hot']:
		# (what burns in it, only here and there, in the middle of what is still running)
		core = much * span(thick, .72, 1.0) * span(cloud(there, p, .050, 91, 3), .46, .70) * bright
		core = core * (.35 + .65 * span(cloud(there, p, .013, 93, 2), .40, .66))
		c.lay(kind['hot'], core * .52)
		c.shines(core * kind['shines'] * .75)
	slope = np.gradient(thick)
	glint = span(slope[0] * .85 + slope[1] * .4, .012, .08) * span(thick, .25, .6) * much * span(cloud(there, p, .018, 92, 2), .40, .62)
	c.lay(kind['light'], glint * .60 * bright)
	c.metal = np.maximum(c.metal * (1 - much * .8), np.asarray(much * thick * .35, 'f4'))
	stands(c, much * thick * .0014)


def runs(c, lines, kind, seed=0):
	"""Lines of blood: (its line, how wide). Broad where it comes from, thinner, a bead at its end; what ran there before has left a stain about it"""
	p = c.place
	much, thick, stain = np.zeros(p.shape[:-1]), np.zeros(p.shape[:-1]), np.zeros(p.shape[:-1])
	for number, (line, wide) in enumerate(lines):
		d, t = far_from(p, line, wide * 3)
		if d.min() > wide * 2.5:
			continue
		there = d < wide * 3
		slow, quick = cloud(there, p, wide * 9, seed + number, 2), cloud(there, p, wide * 2.2, seed + number + 30, 2)
		w = wide * (.22 + 1.05 * span(slow, .28, .74) + .45 * (quick - .5)) * (1 - .62 * t) + wide * .34 * np.exp(-(((t - .97) / .020) ** 2))
		w = np.maximum(np.maximum(w, wide * .10) * span(t, 1.002, .990), 1e-5)
		here = span(d, w, w * .70)
		much = np.maximum(much, here)
		thick = np.maximum(thick, np.sqrt(np.clip(1 - (d / np.maximum(w, 1e-6)) ** 2, 0, 1)) * here * span(w / wide, .10, .85))
		stain = np.maximum(stain, span(d + wide * 1.3 * (quick - .5), wide * 1.7 * (1 - .7 * t), wide * .4) * span(cloud(there, p, wide * 4, seed + 60, 3), .40, .66))
	c.lay(kind['dry'], stain * .60)
	c.lay(kind['deep'], stain * span(stain, .5, 1) * .45)
	wet(c, much, thick, kind)


def dropped(c, drops, kind):
	"""Drops that flew onto it (`Skinned.drops`): of blood, or of mud (`kind` None)"""
	p = c.place
	flat = p.reshape(-1, 3)
	low, high = flat.min(0) - .02, flat.max(0) + .02
	mine = [(at, size) for at, size in drops if not ((at < low).any() or (at > high).any())]
	if not mine:
		return
	# (by height, for each drop to ask only the few dots beside it)
	order = np.argsort(flat[:, 2])
	heights = flat[order, 2]
	much, thick = np.zeros(len(flat)), np.zeros(len(flat))
	for at, size in mine:
		some = order[np.searchsorted(heights, at[2] - size * 1.6):np.searchsorted(heights, at[2] + size * 1.6)]
		some = some[np.abs(flat[some, 0] - at[0]) < size * 1.6]
		if not len(some):
			continue
		q = flat[some]
		d = np.linalg.norm(q - at, axis=-1) / size + .5 * (noise(q[:, 0] + q[:, 1], q[:, 2], size * 1.6, 5, 2) - .5)
		much[some] = np.maximum(much[some], span(d, 1.0, .72))
		thick[some] = np.maximum(thick[some], np.clip(1 - d * d, 0, 1) ** .5)
	much, thick = much.reshape(p.shape[:-1]), thick.reshape(p.shape[:-1])
	if kind:
		wet(c, much, thick, kind)
	else:
		earth(c, much * .85, thick * span(thick, .3, .6))


def soaked(c, much, kind, seed=0):
	"""Cloth and hide that have drunk it: darker, its folds still seen, blacker toward its edge, wet where it is fresh"""
	p = c.place
	there = much > .001
	edge = .55 * cloud(there, p, .070, seed, 4, stretch=(1, 1, 3.0)) + .45 * cloud(there, p, .018, seed + 2, 3, stretch=(1, 1, 4.0))
	reach = np.clip(much, 0, 1) * 1.15 + (edge - .5) * 1.15
	k = span(reach, .43, .54) * span(much, .0, .1)
	if not (k > .01).any():
		return
	light = (np.clip(c.colour, 0, 1) @ np.array((.3, .59, .11), 'f4'))[..., None]
	deep = mix(rgb(kind['dry']), rgb(kind['deep']), span(reach, .55, .95)[..., None])
	c.colour = mix(c.colour, (deep * (.10 + 1.55 * light ** 1.25)).astype('f4'), (k * (.62 + .34 * span(reach, .5, .9)))[..., None]).astype('f4')
	c.lay('#0f0605', k * span(cloud(there, p, .060, seed + 5, 4, (1, 1, 2.6)), .48, .72) * .62)
	c.lay(kind['dry'], np.exp(-(((reach - .52) / .05) ** 2)) * k * .7)
	pool = span(cloud(there, p, .045, seed + 3, 3, stretch=(1, 1, 2.2)), .56, .78) * span(reach, .70, 1.1) * k
	c.lay(kind['fresh'], pool * .60)
	c.lay(kind['light'], span(cloud(there, p, .010, seed + 4, 2, stretch=(1, 1, 2)), .70, .82) * pool * .40)
	c.metal = np.maximum(c.metal * (1 - k * .7), np.asarray(k * .16, 'f4'))


def earth(c, much, thick):
	"""Wet earth: a wash of it first, that lets what is under it be seen; dark clods where it is `thick`, pale at their edge where it dries"""
	p = c.place
	there = much > .01
	much, thick = np.clip(much, 0, 1), np.clip(thick, 0, 1)
	if not (much > .01).any():
		return
	light = (np.clip(c.colour, 0, 1) @ np.array((.3, .59, .11), 'f4'))[..., None]
	smear = cloud(there, p, .030, 72, 3, stretch=(1, 1, 3.2))
	wash = (rgb(MUDPALE) * (.30 + 1.05 * light)).astype('f4')
	c.colour = mix(c.colour, wash, (much * (.42 + .40 * span(smear, .35, .65)))[..., None]).astype('f4')
	c.lay(MUDDEEP, much * span(smear, .58, .80) * .45)
	fine = cloud(there, p, .011, 71, 3)
	c.lay(MUD, thick * .93)
	c.lay(MUDDEEP, thick * span(cloud(there, p, .042, 73, 3), .46, .74) * .75)
	c.lay('#75614f', thick * span(cloud(there, p, .024, 75, 3), .56, .76) * .50)
	c.lay('#b3a79c', thick * span(fine, .62, .78) * span(cloud(there, p, .06, 74, 2), .45, .65) * .38)
	k = np.asarray(np.maximum(thick, much * .5), 'f4')
	c.metal = c.metal * (1 - k * .85)
	c.glow = c.glow * (1 - k)
	if c.shine is not None:
		c.shine = c.shine * (1 - k)[..., None]
	stands(c, thick * .0030 + thick * .0022 * (fine - .5))


def muddied(c, amount, seed=0):
	"""Earth where they lay in it: `amount` 0 to 1, a wash with a torn edge, clods where there is most of it"""
	p = c.place
	amount = np.clip(amount, 0, 1)
	there = amount > .001
	if not there.any():
		return
	ragged = .60 * cloud(there, p, .11, seed + 61, 4) + .40 * cloud(there, p, .028, seed + 62, 3, stretch=(1, 1, 2.2))
	k = amount + (ragged - .5) * 1.25 + .16 * (cloud(there, p, .009, seed + 63, 2) - .5)
	earth(c, span(k, .28, .70) * span(amount, .02, .15), span(k, .56, .80) * span(amount, .1, .3))


def rag(line, wide, seed, burst=False):
	"""How wide a cut is along it: narrow at both its ends, and not even between them (`burst`: a crack, widest where it begins)"""
	def at(t):
		t = np.asarray(t, 'f8')
		if burst:
			return wide * np.clip(1 - t, .0, 1) ** .8 * (.55 + .90 * noise(t * 1.0, t * 0, .11, seed, 2))
		return wide * np.sin(np.clip(t, .004, .996) * math.pi) ** .55 * (.82 + .36 * noise(t * 1.0, t * 0, .19, seed, 2))
	return at


def gash(c, line, wide, kind, seed=0, deep=1.0, light=.0, reach=.05, lips='#7a4438', ways=None, burst=False):
	"""An open cut along a line: its lips bruised, swollen and wet, its walls raw, dark within, and what burns in some of them far down (`light`)"""
	p = c.place
	d, t = far_from(p, line, wide + reach, ways)
	if d.min() > wide + reach:
		return
	there = d < wide + reach
	d = d + .30 * wide * (cloud(there, p, wide * 1.1, seed, 3) - .5)
	w = np.maximum(rag(line, wide, seed, burst)(t), 1e-5)
	out = (1.0 if burst else span(t, .0, .03)) * span(t, 1.0, .97)
	bruise = span(d, w + reach * .85, w) * out
	c.lay(kind['dry'], bruise * .62)
	lip = np.exp(-(((d - w * 1.12) / (w * .30 + .0012)) ** 2)) * out
	c.lay(lips, lip * .85)
	c.lay(kind['light'], lip * span(cloud(there, p, .010, seed + 2, 2), .52, .74) * (.20 if burst else .45))
	inside = span(d, w, w * .80) * out
	c.lay(kind['deep'], inside)
	# (its fibres run across it)
	fibre = noise(t * np.linalg.norm(np.diff(np.asarray(line), axis=0), axis=1).sum(), d * .25, .0052, seed + 4, 2)
	c.lay(kind['fresh'], inside * (span(fibre, .50, .76) if wide > .006 else .5) * span(d, w * .25, w * .8) * .85)
	dark = span(d, w * .72, w * .22) * out
	c.lay('#070304', dark * .90 * deep)
	if light:
		far_down = span(d, w * .66, w * .04) * out * (1.0 if burst else span(t, .04, .22)) * span(t, .97, .80)
		burning(c, far_down * (.30 + 1.0 * cloud(there, p, .030, seed + 6, 2)) * light)
	c.metal = np.maximum(c.metal * (1 - inside), np.asarray(lip * .25, 'f4'))
	stands(c, lip * .0030 - inside * span(d, w, .0) * .0060)


def notch(c, line, wide, seed, edge='#d8cfc6', dark='#141014', hole=True, ways=None):
	"""Where a blade went through a plate or a cloth: a hole, its rim bent bright, cracks that run from it"""
	p = c.place
	d, t = far_from(p, line, wide + .07, ways)
	if d.min() > wide + .06:
		return
	there = d < wide + .07
	w = rag(line, wide, seed)(t) + .32 * wide * (noise(p[..., 0] + p[..., 1], p[..., 2], .014, seed + 2, 2) - .5)
	c.lay(dark, span(d, w + .022, w) * .65)
	c.lay(edge, np.exp(-(((d - w - .0028) / .0022) ** 2)) * .80)
	c.high = c.high + np.asarray(np.exp(-(((d - w - .004) / .004) ** 2)) * .0040, 'f4')
	crack = np.abs(cloud(there, p, .055, seed + 3, 2) - .5)
	c.lay('#0c080a', np.exp(-((crack / .014) ** 2)) * span(d, w + .060, w + .006) * .8)
	if hole:
		c.cut(1 - span(d, w, w - .0015))


# ------------------------------------------------------------ Ashka
# (the cleaver came from her left, as her hand on it says, went across under her ribs, and opened her right side on its way out)
def ashka(m):
	"""Thrown, dragged through the mud, and cut open under the ribs on her right"""
	body = Body(m)
	solid = [p for p in m.pieces if p['p'][:, 1].max() < .24 and not p['card'].get('plain')]
	# (without her arms: they hang before her side)
	skin = Skinned([p for p in solid if np.abs(p['p'][:, 0]).max() < .36])
	arms_ = Skinned(solid)
	trunk = Skinned([p for p in m.pieces if p['card']['id'] == 0])
	face = Skinned([p for p in m.pieces if p['card'].get('plain') and p['p'][:, 1].min() < -.14 and len(p['f']) > 900])
	hips, chest = m.rig['hips'].z, m.rig['chest'].z

	def round_(turn, z):
		"""A place on her trunk, so many degrees to her left from the front"""
		a = math.radians(turn)
		return trunk.on((0, -.01, z), (math.sin(a), -math.cos(a), 0))

	open_ = curve([round_(a, hips + z) for a, z in ((-6, .098), (-30, .108), (-58, .124), (-88, .142), (-116, .165), (-134, .180))], 6)
	entry = curve([round_(a, hips + z) for a, z in ((26, .118), (52, .130), (78, .134), (96, .128))], 6)
	wide = .024
	blood = []
	for number, (turn, z, long, w) in enumerate(((-24, .085, .34, .010), (-44, .095, .98, .017), (-58, .10, .46, .012), (-72, .11, 1.02, .020), (-86, .12, .72, .013), (-104, .13, .92, .015), (-122, .15, .36, .009), (60, .11, .52, .010), (78, .11, .30, .008))):
		a = math.radians(turn)
		blood.append((skin.run(skin.on((0, -.01, hips + z), (math.sin(a), -math.cos(a), 0)), long, number + 3), w))
	# (and under her skirts, down the leg itself, into the boot)
	limb = Skinned([p for p in m.pieces if 17 <= p['card']['id'] <= 21 and p['p'][:, 0].max() < 0])
	hip = m.rig['upperleg.r']
	for number, (turn, z, long, w) in enumerate(((-150, .84, .80, .015), (-112, .84, .62, .019), (-80, .83, .82, .024), (-46, .82, .55, .015), (-14, .80, .74, .018), (24, .80, .34, .011))):
		a = math.radians(turn)
		blood.append((limb.run(limb.on((hip.x - .015, -.01, z), (math.sin(a), -math.cos(a), 0)), long, number + 40), w))
	eye, h = body.eye, body.head
	on_face = lambda x, z: face.on((x * h, 0, eye[2] + z * h), (x * .8, -1, 0))
	# (a cut through her left brow; what comes from it goes round the eye, not into it)
	brow = curve([on_face(x, z) for x, z in ((.052, .235), (.092, .178), (.138, .135), (.186, .112))], 6)
	nose, lip = body.mouth[2] + .090 * h, body.mouth[2]
	at = lambda x, z: face.on((x * h, 0, z), (x * .4, -1, 0))
	bleeds = [
		(np.array([on_face(x, z) for x, z in ((.196, .105), (.236, .050), (.250, -.02), (.240, -.10), (.215, -.19), (.186, -.28), (.165, -.36), (.150, -.43))]), .0085),
		(np.array([on_face(x, z) for x, z in ((.232, .06), (.275, .00), (.282, -.10), (.268, -.20), (.245, -.30))]), .0050),
		(np.array([on_face(x, z) for x, z in ((.088, .180), (.066, .120), (.046, .06), (.040, .01), (.050, -.05), (.066, -.12), (.082, -.19))]), .0052),
		(np.array([at(x, z) for x, z in ((-.034, nose - .006 * h), (-.040, nose - .045 * h), (-.050, lip + .022 * h), (-.060, lip - .010 * h), (-.068, lip - .060 * h), (-.062, lip - .125 * h), (-.050, lip - .185 * h))]), .0078),
		(np.array([at(x, z) for x, z in ((.032, nose - .006 * h), (.036, nose - .035 * h), (.030, lip + .026 * h))]), .0056),
		(np.array([at(x, z) for x, z in ((-.105, lip + .004 * h), (-.112, lip - .040 * h), (-.108, lip - .100 * h), (-.092, lip - .170 * h))]), .0062)
	]
	spots = face.drops((-.03, eye[1], eye[2] - .10 * h), (.035, .02, .035), 26, .0034, 4)
	flecks = face.drops((.05, eye[1], eye[2] - .02 * h), (.035, .03, .05), 46, .0052, 9)
	thrown_ = arms_.drops((-.12, -.12, hips - .05), (.14, .08, .26), 90, .011, 12)
	splash = arms_.drops((0, -.05, .62), (.22, .10, .22), 150, .015, 13)
	elbows = [np.array(m.rig['lowerarm' + s]) for s in ('.l', '.r')]
	hands = [np.array(m.rig['hand' + s]) for s in ('.l', '.r')]

	def how(card, c):
		p, name = c.place, card.get('said', '')
		if card.get('plain'):
			if any(word in name for word in EYES) or 'teeth' in name:
				return
			if any(word in name for word in HAIR) or name == 'blaze':
				muddied(c, span(p[..., 0], .0, .10) * .62, 4)
				return
			# her face: earth on the side she fell on, thin, and never over what one reads in it
			x, z = p[..., 0] / h, (p[..., 2] - eye[2]) / h
			side = span(x, .13, .34) * .66 + span(z, -.30, -.50) * .46 + span(z, .22, .38) * span(x, -.25, .15) * .50 + np.exp(-((x + .20) / .07) ** 2 - ((z + .17) / .05) ** 2) * .5
			muddied(c, side * span(np.hypot((x - .15) / .13, z / .075), 1.0, 1.7), 4)
			dropped(c, flecks, None)
			# (what is under her nose and in her mouth has been wiped once: a thin stain round it)
			stain = np.exp(-((x + .02) / .115) ** 2 - ((p[..., 2] - lip - .03 * h) / (.080 * h)) ** 2) * span(-c.out[..., 1], .1, .5)
			c.lay(EMBER['deep'], stain * span(clouds(p, .012, 8, 3), .38, .66) * .55)
			gash(c, brow, .0042, EMBER, 5, reach=.016, lips='#8a4030')
			runs(c, bleeds, EMBER, 6)
			dropped(c, spots, EMBER)
			return
		arms = max((float(np.min(np.linalg.norm(p - e, axis=-1))) for e in elbows), default=1)
		knees = span(p[..., 2], .80, .36) * .86
		elbow = np.max([span(far_from(p, [e + V(0, 0, .02), w], .4)[0], .17, .07) * .72 for e, w in zip(elbows, hands)], axis=0)
		# (the side she lay on, from the shoulder to the hip, on her left; her back as well)
		lay = span(p[..., 0], .0, .22) * span(p[..., 2], .60, .80) * .56 + span(c.out[..., 1], .3, .8) * .24
		if name in ('blaze', 'tuft') or name.startswith(('plume', 'wing')):
			lay = lay * .55
		cape = card['team'] and p[..., 1].min() > .05 or max(c.wide, c.tall) > 1.2
		if cape:
			lay = np.maximum(lay, span(p[..., 2], .95, .25) * .78)
		muddied(c, np.maximum.reduce([knees, elbow * (p[..., 2] < 1.6), lay]), 2)
		dropped(c, splash, None)
		if max(c.wide, c.tall) < .13:
			return
		# her side
		turn = np.degrees(np.arctan2(p[..., 0], -(p[..., 1] + .01)))
		under = np.exp(-(((turn + 66) / 44) ** 2)) * span(p[..., 2], hips + .14, hips + .09)
		if not cape and np.abs(p[..., 0]).max() < .40:
			soaked(c, under * span(p[..., 2], hips - .58, hips + .02) * .92, EMBER, 3)
			soaked(c, np.exp(-(((turn - 66) / 22) ** 2)) * span(p[..., 2], hips + .12, hips + .08) * span(p[..., 2], hips - .20, hips + .06) * .58, EMBER, 4)
		if card['id'] == 0:
			gash(c, open_, wide * 1.3, EMBER, 7, light=.0, reach=.05)
			gash(c, entry, .010, EMBER, 8, light=.0, reach=.04)
		elif card['id'] in (1, 2) or 'fauld' in name or name in ('tas', 'side r'):
			notch(c, open_ + unit(open_ * V(1, 1, 0)) * .018, wide, 7, '#c9a58e')
			notch(c, entry + unit(entry * V(1, 1, 0)) * .018, .0085, 8, '#c9a58e', hole=False)
			gash(c, entry + unit(entry * V(1, 1, 0)) * .020, .0070, EMBER, 9, light=.3, reach=.03)
		if not cape:
			runs(c, blood, EMBER, 5)
			dropped(c, thrown_, EMBER)

	halves = {id(p['card']) for p in m.pieces if not p['card'].get('plain')}
	made = states.over(m, 'wounded', how, apart=lambda card: id(card) in halves and card['mirror'] or card.get('said') in ('fauld robe', 'tas', 'puttee'))
	flank(made, open_, wide)
	return made


def flank(made, line, wide):
	"""Her side as the cleaver left it: flesh, laid open to the ribs, what burns in her people far down in it"""
	clay = Clay(made, .0040, 'flank', mirror=False)
	out = unit(line * V(1, 1, 0))
	many = len(line)
	share = np.linspace(0, 1, many)
	full = np.sin(np.clip(share, .02, .98) * math.pi) ** .6
	pick = np.linspace(0, many - 1, 9).round().astype(int)
	inner = [tuple(line[i] - out[i] * .020) for i in pick]
	clay.muscle(inner, [.010 + .030 * full[i] for i in pick], 'spine', .010, smooth=False)
	for side in (1, -1):
		clay.muscle([tuple(line[i] + out[i] * .0045 * full[i] + V(0, 0, side * (wide * .98 * full[i] + .002))) for i in pick], [.004 + .0085 * full[i] for i in pick], 'spine', .008, smooth=False)
	clay.hollow_line([tuple(line[i] + out[i] * .006) for i in pick], [.002 + (wide * .80) * full[i] for i in pick], .006)
	clay.hollow_line([tuple(line[i] - out[i] * .014) for i in pick[2:-2]], [.004, .011, .013, .011, .004], .006)
	# (sinews that still hold across it, and the end of a rib)
	for t, lean in ((.30, .010), (.47, -.012), (.70, .008)):
		i = int(t * (many - 1))
		along = unit(line[min(i + 1, many - 1)] - line[i - 1])
		clay.muscle([tuple(line[i] - out[i] * .001 + V(0, 0, wide * .95) + along * lean), tuple(line[i] - out[i] * .008), tuple(line[i] - out[i] * .001 - V(0, 0, wide * .95) - along * lean)], [.0050, .0026, .0046], 'spine', .006)
	i = int(.58 * (many - 1))
	along = unit(line[i + 1] - line[i - 1])
	clay.muscle([tuple(line[i] - out[i] * .012 + V(0, 0, .016) - along * .030), tuple(line[i] - out[i] * .004 + V(0, 0, .008)), tuple(line[i] + out[i] * .002 + V(0, 0, .004) + along * .020)], [.0075, .0070, .0055], 'spine', .003, tag='bone')

	def paint(c):
		p = c.p
		d, t = far_from(p, line, .08)
		fibre = clouds(p, .0055, 3, 2, stretch=(1, 1, 4))
		c.lay('#7c2312')
		c.lay('#b04a26', span(fibre, .48, .74) * .75)
		c.lay('#4a0f0a', span(clouds(p, .024, 4, 3), .50, .78) * .8)
		c.lay('#d98a5c', span(c.bend, .20, .85) * .55)
		c.lay('#1a0605', span(c.open, .42, .10) * .92)
		bone = c.on('bone')
		c.lay('#d6c09a', bone)
		c.lay('#7a2c14', bone * span(clouds(p, .010, 6, 2), .45, .70) * .8)
		low = np.einsum('...i,...i', p - line[np.clip((t * (many - 1)).round().astype(int), 0, many - 1)], out[np.clip((t * (many - 1)).round().astype(int), 0, many - 1)])
		heat = span(low, -.010, -.026) * span(clouds(p, .026, 7, 2), .30, .58) * (1 - bone)
		burning(c, heat * .92)
		c.lay('#ffc890', span(clouds(p, .008, 8, 2), .66, .78) * span(c.open, .35, .7) * .45)
		c.metal = np.maximum(c.metal, np.asarray(.18 * span(c.open, .2, .6), 'f4'))
		c.relief(fibre * .0016, 1.0)

	clay.skin(paint, 2200, fine=3.2, share='flank', bones=TORSO + ('upperleg.r',))


# ------------------------------------------------------------ Skarneth
class Cut:
	"""One cut in his clay: a line through places, each seen from outside along `way`; `wide` half across, `deep` how much deeper than wide"""
	def __init__(self, share, points, way, wide, deep=1.0, light=1.0, seed=0, reach=.03, sharp=False):
		self.share, self.points, self.way, self.wide, self.deep, self.light, self.seed, self.reach, self.sharp = share, points, way, wide, deep, light, seed, reach, sharp
		self.line = None

	def laid(self, clay):
		"""Where it lies on the clay as it is: followed closely, over a nose and into a hollow"""
		ways = np.array(self.way, 'f8')
		ways = np.repeat(ways[None], len(self.points), 0) if ways.ndim == 1 else ways
		points = np.array(self.points, 'f8')
		rough = points if self.sharp else np.array(curve([tuple(p) for p in points], 8))
		size = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))])
		far_ = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(rough, axis=0), axis=1))])
		many = max(int(far_[-1] / .004), 12)
		at = np.linspace(0, 1, many)
		spots = np.stack([np.interp(at, far_ / far_[-1], rough[:, i]) for i in range(3)], -1)
		self.ways = unit(np.stack([np.interp(at, size / size[-1], unit(ways)[:, i]) for i in range(3)], -1))
		steps = np.arange(.30, -.30, -.0015)
		out = []
		for spot, way in zip(spots, self.ways):
			inside = np.nonzero(clay.read(spot + steps[:, None] * way) < 0)[0]
			out.append(steps[inside[0]] if len(inside) else 0)
		# (what falls into a hole on its way is carried over it)
		out = np.array(out)
		out = np.array([np.median(out[max(i - 2, 0):i + 3]) for i in range(many)])
		self.line = spots + self.ways * out[:, None]
		self.out = unit(self.ways.mean(0))

	def pressed(self, clay):
		many = max(min(len(self.line), 22), 9)
		pick = np.linspace(0, len(self.line) - 1, many)
		at = lambda what, i: np.array([np.interp(i, np.arange(len(what)), what[:, k]) for k in range(3)])
		along = np.linspace(.0, 1, many)
		full = np.clip(1 - along, .04, 1) ** .8 if self.sharp else np.sin(np.clip(along, .03, .97) * math.pi) ** .55
		for down, size in ((.15, .92), (.75 * self.deep, .66), (1.35 * self.deep, .40)):
			clay.hollow_line([tuple(at(self.line, i) - at(self.ways, i) * self.wide * down * f) for i, f in zip(pick, full)], [max(self.wide * size * f, .0006) for f in full], self.wide * .35)


def again(m, cuts):
	"""Skarneth made once more with cuts pressed into his clay, whole and not one half twice; his paint as it was (each half as it is on him)"""
	import dreadmarrow
	was = Clay.skin

	def skin(clay, paint, triangles=6000, fine=1.0, share=None, **more):
		mine = [cut for cut in cuts if cut.share == share]
		if clay.m.dry or not mine:
			return was(clay, paint, triangles, fine, share, **more)
		clay.mirror = False
		clay.cell *= .86
		clay.solid()
		for cut in mine:
			cut.laid(clay)
		for cut in mine:
			cut.pressed(clay)

		def both(c):
			p, n = c.p, c.n
			turned = np.where(p[..., :1] < 0, -1.0, 1.0) * V(1, 0, 0) + V(0, 1, 1)
			c.p, c.n = p * turned, n * turned
			c.out = c.n.astype('f4')
			paint(c)
			c.p, c.n = p, n
			c.out = (c.out * turned).astype('f4')

		return was(clay, both, int(triangles * 1.7), fine, share, **more)

	Clay.skin = skin
	try:
		made = said_twice(dreadmarrow.people[m.name])
	finally:
		Clay.skin = was
	made.clips, made.actor = [], m.actor
	return made


def his_cuts(m, more):
	"""Where the four of them have met him. `more`: what came after the horn, too"""
	at = lambda name: np.array(m.rig[name])
	head, chest, spine, hip, knee, hock = (at(j) for j in ('head', 'chest', 'spine', 'upperleg.r', 'lowerleg.r', 'foot.r'))
	thigh = knee - hip
	cuts = dict(
		# from his left brow over the bridge of the nose to the right cheek: it goes past the eye
		face=Cut('face', [head + V(*p) for p in ((.066, -.05, .246), (.052, -.07, .214), (.033, -.09, .186), (.012, -.10, .160), (-.008, -.11, .140), (-.028, -.09, .121), (-.047, -.07, .102), (-.060, -.05, .080))], [(.45, -1, .25), (.35, -1, .15), (.2, -1, .1), (.05, -1, 0), (-.1, -1, 0), (-.35, -1, 0), (-.55, -1, 0), (-.8, -1, 0)], .0062, 1.15, 1.0, 11, .014),
		thigh=Cut('body', [hip + thigh * t + V(x, y, 0) for t, x, y in ((.34, .10, 0), (.41, .055, -.02), (.48, .0, -.02), (.55, -.05, -.01), (.62, -.10, 0))], [(.75, -1, 0), (.40, -1, 0), (.0, -1, .1), (-.55, -1, 0), (-1, -.7, 0)], .0190, .95, 1.0, 12, .045)
	)
	if more:
		cuts['back'] = Cut('body', [chest + V(*p) for p in ((-.150, 0, .235), (-.105, 0, .165), (-.050, 0, .095), (.008, 0, .030), (.062, 0, -.040), (.100, 0, -.110))], [(-.35, 1, .1), (-.2, 1, .05), (-.05, 1, 0), (0, 1, 0), (.15, 1, 0), (.4, 1, 0)], .0200, .95, 1.0, 13, .050)
		cuts['heel'] = Cut('body', [hock + V(x, 0, z) for x, z in ((-.040, .070), (-.018, .082), (.0, .088), (.020, .086), (.042, .078))], [(-1, .35, 0), (-.5, 1, 0), (0, 1, 0), (.5, 1, 0), (1, .35, 0)], .0160, 1.0, .8, 14, .030)
		# (two feet in the middle of it: his plates have burst from there)
		middle = chest + V(.050, 0, .165)
		for number, way in enumerate((((.0, .0), (.030, .034), (.050, .080), (.092, .104)), ((.0, .0), (.042, -.006), (.082, .014), (.118, -.004)), ((.0, .0), (.012, -.046), (.044, -.082), (.050, -.128)), ((.0, .0), (-.050, .018), (-.092, .052), (-.132, .046)), ((.0, .0), (-.062, -.030), (-.104, -.066), (-.146, -.070)), ((.0, .0), (-.018, .040), (-.012, .078)))):
			cuts['burst%d' % number] = Cut('body', [middle + V(x, 0, z) for x, z in way], (0, -1, .05), .0085, 1.1, 1.0, 20 + number, .018, sharp=True)
	return cuts


def great_horn(rig):
	"""The line of his left horn (as `dreadmarrow.face` draws it) and how thick it is along it"""
	head = V(*rig['head'])
	points = [head + V(*p) for p in ((.045, -.005, .245), (.095, .020, .285), (.185, .045, .340), (.245, .050, .450), (.232, .030, .580), (.165, .000, .690), (.105, -.030, .745))]
	table = [(0, .034 * .8, .034 * .8), (.12, .034, .034), (.5, .034 * .72, .034 * .74), (.82, .034 * .34, .034 * .36), (1, .034 * .03, .034 * .03)]
	return tube([tuple(p) for p in points], table, front=(0, -1, 0)), table


BROKE = .34


def horn_of(model, rig, loose, seed, triangles):
	"""His left horn as it broke a third up: what stays on him, or (`loose`) what flies. The one's break is the other's, torn along its fibres round a core of marrow"""
	line, table = great_horn(rig)
	steps = np.linspace(0, 1, 90)
	spots, ways = line.at(steps), line.way(steps)
	here, way = line.at(np.array(BROKE)), unit(line.way(np.array(BROKE)))
	side = unit(np.cross(way, V(0, -1, 0)))
	over = np.cross(side, way)
	# (never thinner than the clay can hold)
	thick = lambda v: np.maximum(rows(table, v)[0], .0040)

	def nearest(p):
		least, where = far_from(p, spots, 2.0)
		return least, where

	def torn(p):
		"""How far beyond the break a place is, along the horn"""
		q = p - here
		x, y, along = q @ side, q @ over, q @ way
		r = np.hypot(x, y) / .031
		turn = np.arctan2(y, x)
		# (long fangs on the side it bent from; it is in shreds all round)
		high = .020 * np.sin(turn + .7) + .030 * (noise(turn * .42 + 9, r * .30, .16, 5, 2) - .5) + .034 * np.maximum(noise(np.cos(turn) * .8 + 3, np.sin(turn) * .8, .20, 8, 2) - .60, 0) * 2.4
		core = span(r, .56, .40)
		high = high * (1 - core) + core * (-.004 + .010 * (noise(x, y, .009, 6, 2) - .5))
		high = high + (.012 if loose else -.012) * core
		return along - high

	def field(p):
		d, v = nearest(p)
		body = d - thick(v)
		off = torn(p) * .55
		near = np.linalg.norm(p - here, axis=-1) < .16
		if loose:
			return np.where(near, np.maximum(body, -off), np.where(v < BROKE, np.maximum(body, .02), body))
		return np.where(near, np.maximum(body, off), np.where(v > BROKE, np.maximum(body, .02), body))

	clay = Clay(model, .0034, 'horn', mirror=False)
	kept = spots[steps > BROKE - .12] if loose else spots[steps < BROKE + .14]
	clay.add(field, kept.min(0) - .045, kept.max(0) + .045, 'head' if rig else 'root', .001)

	def paint(c):
		p = c.p
		d, v = nearest(p)
		axis = np.stack([np.interp(v, steps, spots[:, i]) for i in range(3)], -1)
		along = np.stack([np.interp(v, steps, ways[:, i]) for i in range(3)], -1)
		q = unit(p - axis)
		front = unit(V(0, -1, 0) - along * (along @ V(0, -1, 0))[..., None])
		turn = np.arctan2((q * np.cross(along, front)).sum(-1), (q * front).sum(-1))
		# (painted as the whole one is, by where on it a place lies)
		mine = c.u, c.v, c.wide, c.tall, c.seed
		c.u, c.v, c.wide, c.tall, c.seed = (turn / math.tau + .5).astype('f4'), v.astype('f4'), .22, .70, seed
		horned(c)
		c.high = c.high * 0
		c.u, c.v, c.wide, c.tall, c.seed = mine
		c.flat()
		ring = .5 + .5 * np.cos((v ** .85 * 26 + .3 * clouds(p, .05, 2, 2)) * math.tau)
		gone = torn(p) * (-1 if loose else 1)
		broken = span(d, thick(v) * .955, thick(v) * .88) * span(np.linalg.norm(p - here, axis=-1), .13, .10)
		fibre = noise(turn * .031, d * .4, .0032, 9, 2)
		c.lay('#d9c9a4', broken)
		c.lay('#7a5d3e', broken * span(fibre, .48, .74) * .85)
		c.lay('#fff3d4', broken * span(c.bend, .25, .9) * .75)
		core = span(d, .0165, .0115) * broken
		c.lay('#3c0f0a', core)
		pores = clouds(p, .0062, 12, 2)
		c.lay('#a3502a', core * span(pores, .50, .70) * .85)
		burning(c, core * span(pores, .46, .24) * span(d, .013, .004) * (.55 if loose else .95))
		c.lay('#5a1c10', np.exp(-(((d - .0165) / .0022) ** 2)) * broken * .85)
		# (hairs of cracks down from the break, and what it bled over its edge)
		near = span(gone, -.090, -.004)
		c.lay('#1a1012', np.exp(-((np.abs(noise(turn * .031, v * .05, .012, 14, 2) - .5) / .030) ** 2)) * near * (1 - broken) * .85)
		if not loose:
			spill = span(noise(turn * .031, v * .018, .013, 15, 2) + .50 * span(gone, -.075, .0), .62, .72) * (1 - broken * .8)
			wet(c, spill, span(clouds(p, .012, 16, 2), .2, .7) * spill, BLACK)
		else:
			wet(c, span(clouds(p, .020, 17, 3), .56, .64) * near, clouds(p, .012, 16, 2) * near, BLACK)
		c.metal = np.maximum(np.asarray(.20 * (1 - broken), 'f4'), c.metal)
		c.relief(np.asarray(.0025 * (1 - ring) * (1 - broken) * span(v, .95, .4) + fibre * .0012 * broken, 'f8'), 1.0)

	return clay, clay.skin(paint, triangles, fine=2.6, share='broken horn', bones='head' if rig and not loose else 'root')


def his_look(state):
	more = state == 'hornless'

	def of(m):
		cuts = his_cuts(m, more)
		again_ = again(m, list(cuts.values()))
		names = {id(card): name for name, card in again_.shared.items()}
		said = lambda piece: names.get(id(piece['card']), '')
		kept = [p for p in again_.pieces if said(p) in ('body', 'greave', 'cuisse', 'talon', 'slate', 'tasset')]
		skin = Skinned([p for p in kept if said(p) != 'slate'])
		face = Skinned([p for p in again_.pieces if said(p) == 'face'])
		cut, thigh = cuts['face'].line, cuts['thigh'].line
		pick = lambda line, t: line[int(t * (len(line) - 1))]
		bleeds = [(face.run(pick(cut, t) - V(0, 0, .003), long, seed, .005, .25), w) for t, long, seed, w in ((.10, .05, 1, .0024), (.24, .030, 2, .0026), (.52, .11, 3, .0040), (.62, .13, 4, .0050), (.74, .12, 5, .0038), (.86, .13, 6, .0052), (.96, .09, 7, .0032))]
		legs = [(skin.run(pick(thigh, t) - V(0, 0, .012), long, seed + 10), w) for t, long, seed, w in ((.12, .50, 1, .009), (.26, .85, 2, .015), (.40, .62, 3, .011), (.52, .95, 4, .019), (.66, .70, 5, .012), (.80, .88, 6, .016), (.92, .45, 7, .010))]
		if more:
			back, heel = cuts['back'].line, cuts['heel'].line
			legs += [(skin.run(pick(back, t) - V(0, 0, .012), long, seed + 20), w) for t, long, seed, w in ((.08, .34, 1, .010), (.22, .42, 2, .015), (.38, .30, 3, .011), (.52, .44, 4, .017), (.68, .30, 5, .012), (.84, .36, 6, .015), (.95, .22, 7, .009))]
			legs += [(skin.run(pick(heel, t) - V(0, 0, .010), .34, seed + 30), w) for t, seed, w in ((.18, 1, .008), (.36, 2, .013), (.55, 3, .015), (.74, 4, .012), (.88, 5, .008))]
			bleeds += [(face.run(np.array(m.rig['head']) + V(*at), long, seed + 40, .005, .25), w) for at, long, seed, w in (((.072, -.050, .262), .16, 1, .0052), ((.060, -.070, .250), .06, 2, .0034), ((.082, -.020, .250), .20, 3, .0060))]
		flown = face.drops(cut[len(cut) // 2], (.035, .02, .04), 40, .0040, 21) + skin.drops(pick(thigh, .5), (.09, .06, .12), 60, .012, 22)
		splash = skin.drops((0, -.02, .70), (.24, .12, .16), 130, .017, 23)
		eye, hock = np.array(m.rig['head']) + V(0, -.074, .158), np.array(m.rig['foot.r'])

		def how(card, c):
			p, name = c.place, card.get('said', '')
			if name in ('eye', 'lid', 'tooth') or name.startswith(('halo', 'pane', 'ray')) or name.endswith(' in') and name != 'cuisse in':
				return
			if name == 'face':
				# (the light in it is at the bottom of the cut only; what runs from it leaves his eyes alone)
				gash(c, cut, .0058, BLACK, 11, light=1.0, reach=.012, lips='#6d4540', ways=cuts['face'].ways)
				clear = np.linalg.norm((np.abs(p - V(eye[0], 0, 0)) - V(.034, 0, 0))[..., [0, 2]] - np.array((0, eye[2] - .006)), axis=-1)
				hold = c.mask
				c.mask = span(clear, .010, .016) if np.ndim(clear) else hold
				runs(c, bleeds, BLACK, 12)
				dropped(c, flown, BLACK)
				c.mask = hold
				return
			muddied(c, span(p[..., 2], .86, .30), 3)
			dropped(c, splash, None)
			if name == 'body':
				for key, one in cuts.items():
					if key == 'face':
						continue
					crack = key.startswith('burst')
					gash(c, one.line, one.wide * (.95 if crack else 1.0), BLACK, one.seed, light=one.light * .92, reach=one.reach, lips='#4d4a55' if crack else '#70453f', ways=one.ways, burst=crack)
				runs(c, legs, BLACK, 14)
				dropped(c, flown, BLACK)
			elif name in ('cuisse', 'cuisse in', 'rag robe 0', 'rag robe 2', 'greave', 'talon', 'spike', 'tasset', 'rag robe 3', 'rag robe 4'):
				if name.startswith('cuisse') and p[..., 0].mean() < 0:
					notch(c, thigh + unit((thigh - np.array(m.rig['upperleg.r'])) * V(1, 1, 0) + V(0, -.02, 0)) * .030, .026, 12, '#c9c4cc', ways=cuts['thigh'].ways)
				if more and name.startswith('rag robe'):
					# (what cut his heel took the cloth before it along)
					x, z = p[..., 0] - hock[0], p[..., 2] - hock[2]
					torn = .030 * (clouds(p, .045, 31, 3, stretch=(1, 1, 2.4)) - .5) * 2
					gone = np.maximum(np.maximum(np.abs(x + .01) - .085, z - .150 - .30 * x) + torn, hock[1] - .02 - p[..., 1])
					c.lay(BLACK['dry'], span(gone, .050, .0) * .8)
					c.lay('#8a7f86', np.exp(-(((gone - .003) / .0025) ** 2)) * .6)
					c.cut(span(gone, -.0015, .0015))
				if 'in' not in name.split():
					runs(c, legs, BLACK, 14)
					dropped(c, flown, BLACK)

		made = states.over(again_, state, how, apart=lambda card: card.get('said', '') in ('cuisse', 'cuisse in', 'greave', 'spike', 'talon'))
		if more:
			horn = again_.shared['great horn']
			lost = lambda piece: piece['card'].get('said') == 'great horn' and piece['p'][:, 0].mean() > 0
			made.pieces = [piece for piece in made.pieces if not lost(piece)]
			horn_of(made, m.rig, False, horn['seed'], 1500)
			sinews(made, cuts['heel'])
		return made

	return of


def sinews(made, cut):
	"""The two ends of the tendon, sprung apart"""
	middle, out = cut.line[len(cut.line) // 2], unit(cut.out * V(0, 1, 0))

	def cord(c):
		c.flat()
		c.lay('#a99a92')
		c.lay('#4a2a28', span(noise(c.u * c.wide, c.v * c.tall * .2, .004, 3, 2), .45, .75) * .8)
		c.lay('#160a0b', span(c.v, .72, 1.0) * .85 + span(c.v, .22, .0) * .8)
		c.metal = c.metal + .15

	for number, (side, up, long) in enumerate(((.004, 1, .034), (-.007, 1, .024), (.0, -1, .030), (.009, -1, .020))):
		root = middle + V(side, 0, up * .017) - out * .010
		points = [root, root + out * .012 - V(0, 0, up * long * .35), root + out * (.020 + .004 * number) - V(side * -1.5, 0, up * long * .75), root + out * (.013 + .008 * (number % 2)) - V(side * -3, 0, up * long)]
		made.surf(tube([tuple(p) for p in points], [(0, .0052, .0052), (.6, .0040, .0040), (1, .0012, .0012)], front=(1, 0, 0)), 6, 7, cord, 'lowerleg.r' if up > 0 else 'foot.r', share='tendon', fine=1.6)


# ------------------------------------------------------------ Orsen and Sylie
def twice(m):
	"""What is drawn once and hangs on both sides of somebody: to be hurt on one side, it has to be drawn for each"""
	sides = {}
	for piece in m.pieces:
		x = piece['p'][:, 0].mean()
		if abs(x) > .005 and not piece['card'].get('plain'):
			sides.setdefault(id(piece['card']), set()).add(bool(x > 0))
	both = {card for card, on in sides.items() if len(on) == 2}
	return lambda card: id(card) in both


def thrown(m, kind, cut, side, plain_mud=1.0, brow_at=.0, thin=1.0):
	"""Whoever was thrown into the mud and got up: one side of him earth, a cut on the brow, blood from nose and mouth, one from under his arm.
	`brow_at`: how much higher the cut is, in heads; `thin`: how wide the blood on the face"""
	body = Body(m)
	flat = [p for p in m.pieces if not p['card'].get('plain') and p['p'][:, 1].max() < .24 and p['p'][:, 2].max() < 1.72]
	skin = Skinned(flat)
	face = Skinned([p for p in m.pieces if p['card'].get('plain') and len(p['f']) > 900])
	eye, h, lip = body.eye, body.head, body.mouth[2]
	on_face = lambda x, z: face.on((x * h, 0, eye[2] + z * h), (x * .8, -1, 0))
	at = lambda x, z: face.on((x * h, 0, z), (x * .4, -1, 0))
	s, nose = side, lip + .090 * h
	brow = curve([on_face(s * x, z + brow_at) for x, z in ((.060, .185), (.110, .148), (.165, .118), (.215, .080))], 6)
	bleeds = [
		(np.array([on_face(s * x, z) for x, z in ((.180, .105 + brow_at), (.225, .055 + brow_at), (.240, -.02), (.228, -.10), (.204, -.19), (.180, -.27))]), .0066),
		(np.array([on_face(s * x, z) for x, z in ((.085, .160 + brow_at), (.066, .100 + brow_at), (.048, .04), (.044, -.01), (.056, -.07), (.070, -.13))]), .0044),
		(np.array([at(s * x, z) for x, z in ((.030, nose - .006 * h), (.036, nose - .040 * h), (.046, lip + .020 * h), (.056, lip - .012 * h), (.060, lip - .070 * h), (.052, lip - .130 * h))]), .0048),
		(np.array([at(-s * x, z) for x, z in ((.095, lip + .002 * h), (.104, lip - .040 * h), (.098, lip - .100 * h))]), .0036)
	]
	bleeds = [(line, w * thin) for line, w in bleeds]
	hurts = []
	for number, (place, way, wide, long) in enumerate(cut):
		line = curve([skin.on(p, way) for p in place], 5)
		hurts.append((line, wide, [(skin.run(line[int(t * (len(line) - 1))] - V(0, 0, wide * .6), long * f, number * 9 + i), wide * w) for i, (t, f, w) in enumerate(((.18, .5, .55), (.42, 1.0, .85), (.60, .7, .6), (.84, .85, .7)))]))
	flecks = face.drops((s * .05, eye[1], eye[2] - .02 * h), (.035, .03, .05), 46, .0052, 9)
	splash = skin.drops((0, -.05, .70), (.24, .12, .26), 170, .015, 13)
	knee = m.rig['lowerleg.l'].z

	def how(card, c):
		p, name = c.place, card.get('said', '')
		if card.get('plain'):
			if any(word in name for word in EYES) or 'teeth' in name or 'amber' in name:
				return
			if any(word in name for word in HAIR) or name == 'mane':
				muddied(c, (span(p[..., 0] * s, .0, .09) * .55 + span(p[..., 2], 1.50, 1.20) * .5) * plain_mud, 4)
				if 'beard' in name or 'mous' in name:
					runs(c, bleeds, kind, 6)
				return
			x, z = p[..., 0] * s / h, (p[..., 2] - eye[2]) / h
			muddied(c, (span(x, .17, .38) * .60 + span(z, -.36, -.54) * .4) * span(np.hypot((x - .15) / .13, z / .075), 1.0, 1.7) * plain_mud, 4)
			if face.points[:, 2].min() - .1 < p[..., 2].min():
				dropped(c, flecks, None)
			gash(c, brow, .0032, kind, 5, reach=.013, lips='#8a4a40' if kind is RED else '#8fae84')
			runs(c, bleeds, kind, 6)
			return
		lay = span(p[..., 0] * s, .02, .20) * .64 + span(p[..., 2], knee + .22, knee - .20)
		muddied(c, np.clip(lay, 0, 1) * plain_mud, 2)
		dropped(c, splash, None)
		if max(c.wide, c.tall) < .13:
			return
		for number, (line, wide, blood) in enumerate(hurts):
			gash(c, line, wide, kind, 30 + number, reach=.035, lips='#8a4a40' if kind is RED else '#8fae84')
			reds = np.linalg.norm((p - line[len(line) // 2]) / V(.09, .09, .20) + V(0, 0, .7), axis=-1)
			soaked(c, span(reds, 1.3, .3) * .8, kind, 40 + number)
			runs(c, blood, kind, 50 + number)

	return how


def orsen(m):
	"""Pulled face down into the mud by his collar, and up again"""
	chest = np.array(m.rig['chest'])
	thigh = np.array(m.rig['upperleg.l'])
	how = thrown(m, RED, [
		([chest + V(x, 0, z) for x, z in ((.10, .02), (.16, -.02), (.22, -.07))], (.7, -1, 0), .011, .55),
		([thigh + V(x, 0, z) for x, z in ((-.03, -.20), (.03, -.235), (.09, -.25))], (.3, -1, 0), .010, .42),
		([np.array(m.rig['upperarm.r']) + V(x, 0, z) for x, z in ((-.10, -.10), (-.13, -.14), (-.15, -.19))], (-.3, -1, .2), .010, .25)
	], -1, brow_at=-.045, thin=1.25)
	return states.over(m, 'wounded', how, apart=twice(m))


def sylie(m):
	"""Struck out of the air: white no more on the side she came down on, a wing torn, her own pale green blood on her"""
	chest = np.array(m.rig['chest'])
	how = thrown(m, ICHOR, [
		([chest + V(x, 0, z) for x, z in ((.03, -.04), (.08, -.075), (.13, -.12))], (.5, -1, 0), .0095, .50),
		([np.array(m.rig['upperarm.l']) + V(x, 0, z) for x, z in ((.07, -.05), (.10, -.10), (.125, -.15))], (.2, -1, .2), .0080, .26)
	], 1, .92, brow_at=-.03, thin=.72)

	def torn(card, c):
		how(card, c)
		p = c.place
		if max(c.wide, c.tall) < 1.1 or p[..., 1].min() < .05 or np.abs(p[..., 0]).max() < .45:
			return
		# her wings: the edge of the left ones in shreds, a long rent in from it, their dust gone round it
		if p[..., 0].mean() < 0:
			return
		upper = p[..., 2].max() > 1.7
		rents = [([(1.0, .28, 1.62), (.80, .26, 1.66), (.60, .22, 1.69), (.44, .18, 1.70)], .030), ([(1.0, .3, 1.94), (.86, .28, 1.90), (.72, .25, 1.88)], .020)] if upper else [([(.62, .3, .62), (.44, .28, .74), (.30, .24, .82)], .026), ([(.50, .3, .30), (.38, .28, .48), (.30, .26, .58)], .022)]
		edge = np.minimum.reduce([c.u * c.wide, (1 - c.u) * c.wide, c.v * c.tall, (1 - c.v) * c.tall])
		gone = np.zeros(p.shape[:-1])
		for number, (line, wide) in enumerate(rents):
			line = curve(line, 6)
			q = p * V(1, 0, 1)
			d, t = far_from(q, line * V(1, 0, 1), .16)
			w = wide * (1 - t) ** .8 * (.55 + .9 * noise(p[..., 0], p[..., 2], .030, 60 + number, 3))
			gone = np.maximum(gone, span(d, w, w - .003))
			c.lay('#5b5160', span(d, w + .045, w) * .60)
			c.lay('#f1e9dc', np.exp(-(((d - w - .003) / .0028) ** 2)) * .55)
			wet(c, np.exp(-(((d - w - .004) / .007) ** 2)) * span(clouds(p, .05, 63, 2), .50, .60), clouds(p, .02, 64, 2), ICHOR)
		c.cut(1 - gone)

	return states.over(m, 'wounded', torn, apart=twice(m))


WOUNDED = dict(cinderhart=ashka, skarneth=his_look('wounded'), tidesworn=orsen, palewing=sylie)
states.STATES['wounded'] = lambda m: WOUNDED[m.name](m) if m.name in WOUNDED else None
states.STATES['hornless'] = lambda m: his_look('hornless')(m) if m.name == 'skarneth' else None


# ------------------------------------------------------------ made alone
def say(name, made):
	"""Which states somebody has, in `folk.json`, the rest of it left as it is"""
	import json
	path = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'folk.json')
	with open(path) as f:
		what = json.load(f)
	person = what['folk'][name]
	have = sorted({*person.get('states', []), *made})
	if have == person.get('states'):
		return
	# (where `build.py` has it: before the clips)
	clips = person.pop('clips')
	person['states'] = have
	person['clips'] = clips
	with open(path, 'w') as f:
		f.write(json.dumps(what, indent='\t', ensure_ascii=False) + '\n')


if __name__ == '__main__':
	import importlib

	import bpy

	import wounded
	asked = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
	only = next((a[5:].split(',') for a in asked if a.startswith('only=')), ['wounded', 'hornless'])
	bpy.ops.wm.read_factory_settings(use_empty=True)
	for race in ('coldforge', 'dreadmarrow', 'brinehold', 'mothveil'):
		for name, make in importlib.import_module(race).people.items():
			if name not in wounded.WOUNDED or [a for a in asked if '=' not in a] and name not in asked:
				continue
			made = states.of(said_twice(make), only)
			for one in made.values():
				one.write()
			if not os.environ.get('FOLK_OUT'):
				say(name, made)
