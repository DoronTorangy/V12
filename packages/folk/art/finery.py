"""
One of the folk as a picture wants them (`posters.py`), not as the game does: made by the same maker as the model in `public/models`, so it is that very
person, but

- every surface laid with three times the lines, from the same function (a lock of hair is round, the edge of a plate a curve);
- the drawing kept as fine as it was painted (the model's file has a quarter of its dots), and without the light that is painted into it for the game;
- what the game has no use for kept beside it: how high each place stands, how much of the sky it sees,
  and what it is made of (metal, skin, cloth, hide, hair, wet).

`dressed(name)` makes one and keeps it in a folder of its own until the model's file changes; `posed(…)` bends it into a pose said as `motion.py` says them.
"""
import glob
import importlib
import inspect
import math
import os
import pickle
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True

import numpy as np
from mathutils import Quaternion, Vector

# (before anything else takes the painters from them: `watched`)
import face
import stuff

KEPT = os.path.join(os.environ.get('FOLK_WORK') or tempfile.gettempdir(), 'v12-folk-finery')
FINER = 3
# what a place can be made of, each a sheet of its own; metal the cards know themselves
STUFFS = ('skin', 'cloth', 'hide', 'hair', 'wet')
MADE_OF = dict(skin='skin', cloth='cloth', leather='hide', strands='hair', fur='hair', gem='wet')
GEAR_BIGGER = 1.14  # (as `build.py` has it)


# ================================================================ listening to the painters
def told(card, stuff_, much):
	"""`much` of a card is now `stuff_`, whatever it was"""
	if not hasattr(card, 'stuffs'): card.stuffs = {name: np.zeros((card.h, card.w), 'f4') for name in STUFFS}
	much = np.broadcast_to(np.clip(np.asarray(much, 'f4'), 0, 1), (card.h, card.w))
	for name in STUFFS: card.stuffs[name] = card.stuffs[name] * (1 - much) + (much if name == stuff_ else 0)


def watched(paint, stuff_):
	"""The painter, which says on the card what it has laid there"""
	takes = inspect.signature(paint)
	def painted(card, *said, **more):
		done = paint(card, *said, **more)
		on = takes.bind(card, *said, **more).arguments.get('on')
		if stuff_ == 'wet':
			told(card, 'wet', card.crisp)
		else:
			told(card, stuff_, (1.0 if on is None else on) * card.mask)
		return done
	return painted


for _name, _stuff in MADE_OF.items(): setattr(stuff, _name, watched(getattr(stuff, _name), _stuff))


def _draw(card, *said, _was=face.draw, **more):
	# (the face of an ordinary one: all of it flesh, the eyes painted on)
	done = _was(card, *said, **more)
	told(card, 'skin', 1.0)
	return done


face.draw = _draw

import acting
import clay
import dress
from brush import span
import gear
import heads.hair
import heads.head
import heads.paint
import motion
import states
import wear
from acts.player import Player
from model import Model
from rig import Rig


def _tress(*said, _was=heads.hair.tress, **more):
	paint = _was(*said, **more)
	def lock(card):
		paint(card)
		told(card, 'hair', 1.0)
	return lock


def _wisps(*said, _was=heads.hair.wisps, **more):
	paint = _was(*said, **more)
	def ribbon(card):
		paint(card)
		told(card, 'hair', 1.0)
	return ribbon


def _eyeball(card, *said, _was=heads.head.eyeball, **more):
	_was(card, *said, **more)
	told(card, 'wet', 1.0)


def _flesh(face, *said, shade=1.0, shine=1.0, _was=heads.paint.Skin.flesh, **more):
	# (a hero's face paints itself: its light and most of its shadow are left out, the lamps have their own)
	_was(face, *said, shade=shade * .30, shine=shine * .15, **more)
	told(face.c, 'skin', 1.0)


heads.hair.tress, heads.hair.wisps, heads.head.eyeball, heads.paint.Skin.flesh = _tress, _wisps, _eyeball, _flesh


# ================================================================ making one finer
def between(lines):
	"""The lines a surface is laid with, and more between them"""
	lines = np.linspace(0, 1, lines + 1) if isinstance(lines, int) else np.asarray(lines, 'f8')
	at = np.arange(len(lines))
	return np.interp(np.linspace(0, len(lines) - 1, (len(lines) - 1) * FINER + 1), at, lines)


class Finer:
	"""While it is open, models are made fine and what is painted is kept (`sheets`)"""
	def __init__(self, dyed): self.dyed = dyed

	def __enter__(self):
		self.was = Model.surf, Model.beside, wear.dyed, clay.Clay.skin
		surf, beside, dyed, skin = self.was
		within = []
		def fine(model, fn, us, vs, *said, **more):
			# (a surface with a lining lays that by this same way: once finer is enough)
			if model.dry or within: return surf(model, fn, us, vs, *said, **more)
			us, vs, first = between(us), between(vs), len(model.pieces)
			within.append(fn)
			try: laid = surf(model, fn, us, vs, *said, **more)
			finally: within.pop()
			for piece in model.pieces[first:]: piece['net'] = len(vs), len(us)
			return laid
		def keep(model, card, painted):
			beside(model, card, painted)
			self.keep(model, card, painted)
		def modelled(body, paint, triangles=6000, *said, **more):
			# (who was modelled in clay is thinned less)
			return skin(body, paint, triangles * 6, *said, **more)
		Model.surf, Model.beside, clay.Clay.skin = fine, keep, modelled
		if not self.dyed: wear.dyed = lambda card, dyes: None
		return self

	def __exit__(self, *_): Model.surf, Model.beside, wear.dyed, clay.Clay.skin = self.was

	def keep(self, model, card, painted):
		"""A card into the sheets: twice as fine as the file's, as it was painted"""
		size = model.size * 2
		if not hasattr(model, 'sheets'):
			model.sheets = {name: np.zeros((size, size), 'f4') for name in ('high', 'shine', 'metal', 'owner', *STUFFS)}
			model.sheets.update({name: np.ones((size, size), 'f4') for name in ('there', 'open')}, colour=np.zeros((size, size, 3), 'f4') + .3)
		x, y, w, h = (int(v) * 2 for v in model.spots[card['id']][:4])
		turn = model.spots[card['id']][4]
		if not hasattr(painted, 'stuffs'): told(painted, 'cloth', 0)
		drawn = dict(painted.stuffs, colour=painted.colour, high=painted.high, metal=painted.metal, open=painted.ao,
			owner=np.full(painted.u.shape, float(card['team']), 'f4'))
		if painted.shine is not None: drawn['shine'] = painted.shine.max(-1)
		if painted.there is not None: drawn['there'] = painted.there
		if card.get('smoke'):
			model.sheets.setdefault('smoke', np.zeros((size, size), 'f4'))
			drawn['smoke'] = np.ones(painted.u.shape, 'f4')
		edge = 5
		for name, what in drawn.items():
			what = np.broadcast_to(np.asarray(what, 'f4'), painted.colour.shape if name == 'colour' else painted.u.shape)
			if turn: what = np.swapaxes(what, 0, 1)[:, ::-1]
			what = np.pad(what, ((edge, edge), (edge, edge)) + ((0, 0),) * (what.ndim - 2), mode='edge')
			model.sheets[name][y - edge:y + h + edge, x - edge:x + w + edge] = what


def plain(thing):
	"""Something of somebody's bones as what can be kept in a file; what cannot (a function) is left out"""
	if isinstance(thing, (Vector, Quaternion)): return type(thing).__name__, tuple(thing)
	if isinstance(thing, dict): return 'dict', [(key, plain(value)) for key, value in thing.items()]
	if isinstance(thing, (list, tuple)): return type(thing).__name__, [plain(value) for value in thing]
	return ('left out', None) if callable(thing) else ('as it is', thing)


def again(kept_):
	kind, said = kept_
	if kind == 'as it is': return said
	if kind == 'left out': return None
	if kind == 'dict': return {key: again(value) for key, value in said}
	if kind in ('list', 'tuple'): return dict(list=list, tuple=tuple)[kind](again(value) for value in said)
	return dict(Vector=Vector, Quaternion=Quaternion)[kind](said)


def together(model, weigh):
	"""All its pieces as one: places, the ways they face, where they lie in the picture, faces, and what moves them"""
	places, ways, spots, faces, weights, nets, many = [], [], [], [], [], [], 0
	for piece in model.pieces:
		if not len(piece['f']): continue
		places.append(piece['p'])
		ways.append(piece['n'])
		spots.append(model.uv(piece))
		faces.append(piece['f'] + many)
		if 'net' in piece and len(piece['p']) >= piece['net'][0] * piece['net'][1]: nets.append((many, *piece['net']))
		if weigh: weights.append(model.weights(piece).astype('f4'))
		many += len(piece['p'])
	return dict(places=np.concatenate(places), ways=np.concatenate(ways), spots=np.concatenate(spots), faces=np.concatenate(faces), nets=nets,
		weights=np.concatenate(weights) if weigh else None,
		names=model.rig.names if weigh else [], sheets=model.sheets, **(bones(model) if weigh else {}))


def bones(model):
	"""How they are built and how they stand, kept with them: the makers go on changing"""
	mover = type(model.actor)
	return dict(rig=plain(vars(model.rig)), base=plain(model.actor.base), held=[tuple(one) for one in model.held], mover=(mover.__module__, mover.__name__))


def kept(name, dyed, make):
	"""What was made before, as long as the model's file is the same"""
	file = os.stat(os.path.join(acting.OUT, name + '.glb'))
	path = os.path.join(KEPT, '%s-%d-%d%s.pickle' % (name, file.st_size, int(file.st_mtime), '' if dyed else '-undyed'))
	if os.path.exists(path):
		with open(path, 'rb') as said: return pickle.load(said)
	with Finer(dyed): made = make()
	os.makedirs(KEPT, exist_ok=True)
	with open(path + '.new', 'wb') as out: pickle.dump(made, out, protocol=4)
	os.replace(path + '.new', path)
	# (what was made of an older file of theirs is of no more use, and it is big)
	for old in glob.glob(os.path.join(KEPT, name + '-*.pickle')):
		if old != path and old.endswith('-undyed.pickle') == path.endswith('-undyed.pickle'): os.remove(old)
	return made


def dressed(name, dyed=True):
	"""One of the folk, or a state of theirs (`shoalguard.unburied`).
	`dyed`: in the colours `wear.DYES` gives them to be told apart in a crowd, or in those of their people"""
	def make():
		who, _, state = name.partition('.')
		model = dress.said_twice(acting.people()[who][1])
		model.paint()
		if state:
			# (what became of them, `states.py`: a model of its own, painted over the first one's pieces)
			del model.sheets
			model = states.of(model, [state])[state]
		return together(model, True)
	return kept(name, dyed, make)


def held(name):
	"""What somebody holds: upright, its front to -Y, the hand at nothing"""
	def make():
		model = gear.make(name)
		model.pieces = [dict(piece, p=piece['p'] * GEAR_BIGGER) for piece in model.pieces]
		model.paint()
		return together(model, False)
	return kept(name, True, make)


# ================================================================ bending it
class Body:
	"""Somebody's bones, and how they stand"""
	def __init__(self, name, made):
		self.name, self.held = name, made['held']
		self.rig = Rig.__new__(Rig)
		vars(self.rig).update({key: value for key, value in again(made['rig']).items() if value is not None})
		base = again(made['base'])
		module, mover = made.get('mover', ('motion', 'Actor'))
		actor = getattr(importlib.import_module(module), mover)(self.rig, **base)
		# (who has no legs moves as his maker has it: the player of films would look for his feet)
		self.player = actor if module != 'motion' else Player(actor, base)

	def clip(self, name, at):
		"""A moment of one of their own clips, as their maker has it now"""
		dress.STATE['dry'] = True
		model = acting.people()[self.name.partition('.')[0]][1]()
		dress.STATE['dry'] = False
		return next(c for c in model.clips if c.name == name).fn(at)

	def stands(self, pose, clip=None, at=0.0, wind=0.0):
		"""Each bone's turn and place. `clip`, `at`: a moment of one of their own clips, which `pose` is laid over (else over how they stand).
		`pose` may give a joint that swings a turn of its own: `turns={'cape.1': (x, z, y)}`; and hold something as it was made, not as it would
		hang, turned at its root: `held_up={'cape.fore.l': (x, z, y)}`"""
		rig, pose = self.rig, dict(pose)
		more, held_up = pose.pop('turns', {}), pose.pop('held_up', {})
		if clip: pose = {**self.clip(clip, at), **pose}
		world, place = self.player.pose(pose)
		swing = motion.Swing(rig, wind)
		for _ in range(140): turns = swing.step(world, place)
		for chain, by in held_up.items():
			root = next(name for name in rig.names if name.startswith(chain))
			turns = {name: way for name, way in turns.items() if not name.startswith(chain)}
			turns[root] = motion.turn(by) @ world[rig.joints[root][0]]
		world = {**world, **turns}
		for name, by in more.items(): world[name] = motion.turn(by) @ world[name]
		at_ = {'root': place['root'], 'hips': place['hips']}
		for name in rig.names:
			parent = rig.joints[name][0]
			if name in at_: continue
			if name not in world: world[name] = world[parent].copy()
			at_[name] = at_[parent] + world[parent] @ (rig[name] - rig[parent])
		return world, at_


def sized(body, stood, sizes):
	"""How to move what hangs on a bone when some are bigger or smaller than in the game (`sizes`: joint → how much, for all that hangs on it)"""
	def move(name, places):
		while name and name not in sizes: name = body.rig.joints[name][0]
		if not name: return places
		middle_ = np.array(stood[1][name])
		return middle_ + (places - middle_) * sizes[name]
	return move


def posed(made, body, stood, sizes={}):
	"""The places and the ways they face of `made`, moved by the bones as they stand"""
	world, place = stood
	move = sized(body, stood, sizes)
	places, ways = np.zeros_like(made['places']), np.zeros_like(made['ways'])
	for i, name in enumerate(made['names']):
		weight = made['weights'][:, i:i + 1]
		if name not in world or not weight.any(): continue
		turned = np.array(world[name].to_matrix())
		moved = (made['places'] - np.array(body.rig[name])) @ turned.T + np.array(place[name])
		places += weight * move(name, moved)
		ways += weight * (made['ways'] @ turned.T)
	return places, ways / np.maximum(np.linalg.norm(ways, axis=1, keepdims=True), 1e-9)


def in_hand(made, body, stood, slot, sizes={}):
	"""The same of what is held in `slot`"""
	world, place = stood
	turned = np.array((world[slot] @ body.rig.turns[slot]).to_matrix()) if slot in body.rig.turns else np.array(world[slot].to_matrix())
	at = sized(body, stood, sizes)(slot, np.array(place[slot]))
	return made['places'] @ turned.T + at, made['ways'] @ turned.T


def middle(body, stood, joint, off=(0, 0, 0)):
	"""Where a place near a joint is, `off` in metres as the joint is turned"""
	world, place = stood
	return place[joint] + world[joint] @ Vector(off)


# ================================================================ hair and faces
def sheet_at(sheet, spots):
	"""What a sheet says at places of the picture"""
	size = len(sheet)
	at = np.clip((spots * size).astype(int), 0, size - 1)
	return sheet[at[:, 1], at[:, 0]]


def rooted(made, places):
	"""Every lock drawn together where it grows, and a little thinner than the hairs that will lie on it: it does not begin as a block"""
	places = places.copy()
	for first, high, wide in made['nets']:
		own = slice(first, first + high * wide)
		if sheet_at(made['sheets']['hair'], made['spots'][own]).mean() < .6: continue
		net = places[own].reshape(high, wide, 3)
		if np.linalg.norm(net[:, 0] - net[:, -1], axis=1).max() > .002: continue
		middle_ = net.mean(1, keepdims=True)
		by = .18 + .72 * span(np.linspace(0, 1, high), 0, .24)
		places[own] = (middle_ + (net - middle_) * by[:, None, None]).reshape(-1, 3)
	return places


def whiskers(made, places, ways, face, r, steps):
	"""Short hairs out of the chin and the jaw of who has a beard, so that its locks grow out of something"""
	names = made['names']
	if not any(name.startswith('beard') for name in names): return None
	rest, high = made['places'], face['high']
	flesh = sheet_at(made['sheets']['skin'], made['spots']) > .5
	below = face['nose'][2] - rest[:, 2]
	chin = flesh & (made['weights'][:, names.index('jaw')] > .3) & (below > .20 * high) & (rest[:, 1] < face['ears'][0][1] - .05 * high)
	own = np.nonzero(chin)[0]
	if len(own) < 20: return None
	at = own[r.randint(0, len(own), 3200)]
	many = len(at)
	t = np.linspace(0, 1, steps)
	root = places[at] + r.normal(0, .0022, (many, 3))
	way = ways[at] * .55 + np.array((0, -.12, -1.0)) + r.normal(0, .20, (many, 3))
	way = way / np.linalg.norm(way, axis=1, keepdims=True)
	long = r.uniform(.014, .040, many)
	line = root[:, None] + way[:, None] * (long[:, None] * t[None])[..., None] + ways[at][:, None] * (.004 * np.sin(t * math.pi))[None, :, None]
	return line, at


def strands(made, places, ways, face=None, thick=.00042, near=.0016, seed=4):
	"""
	Single hairs over every lock (in the game a lock is one smooth rope): each starts somewhere on it and runs down it, drawn to its neighbours the further
	it goes, and past its end; one in twenty goes its own way. `near`: how far apart they start.
	Gives a mesh like `made` (three-sided, `tone`: how light each hair is), its places and its ways
	"""
	r = np.random.RandomState(seed)
	steps = 11
	t = np.linspace(0, 1, steps)
	lines, wides, uvs, tones, rests = [], [], [], [], []
	for first, high, wide in made['nets']:
		own = slice(first, first + high * wide)
		if sheet_at(made['sheets']['hair'], made['spots'][own]).mean() < .6: continue
		p, n, uv, rest = (what[own].reshape(high, wide, -1) for what in (places, ways, made['spots'], made['places']))
		long = float(np.linalg.norm(np.diff(p, axis=0), axis=2).sum(0).mean())
		around = float(np.linalg.norm(np.diff(p, axis=1), axis=2).sum(1).max())
		many = int(min(around / near * (.35 + long / .10), 1400))
		if many < 3 or long < .012: continue
		u0, start = r.uniform(0, 1, many), r.uniform(-.25, .62, many).clip(0)
		end = (start + r.uniform(.40, 1.0, many)).clip(None, 1.0)
		past = np.where(end > .97, r.uniform(0, .16, many), 0)
		tufts = max(around / .009, 1)
		clump = np.round(u0 * tufts) / tufts
		wave = r.uniform(0, 6.28, many)
		u = u0[:, None] + (clump - u0)[:, None] * .75 * t[None] ** 1.3 + .010 * np.sin(5 * t[None] + wave[:, None])
		v = start[:, None] + (end - start)[:, None] * t[None]
		def read(net):
			a, b = np.clip(v, 0, 1) * (high - 1), np.clip(u, 0, 1) * (wide - 1)
			i, j = np.minimum(a.astype(int), high - 2), np.minimum(b.astype(int), wide - 2)
			a, b = (a - i)[..., None], (b - j)[..., None]
			return (net[i, j] * (1 - a) + net[i + 1, j] * a) * (1 - b) + (net[i, j + 1] * (1 - a) + net[i + 1, j + 1] * a) * b
		line, off = read(p), read(n)
		wild = r.uniform(0, 1, many) < .08
		stands = r.uniform(.0002, .0032, many) + wild * r.uniform(.003, .016, many)
		line = line + off * (stands[:, None] * (.25 + .75 * t[None] ** .8))[..., None]
		way = line[:, -1] - line[:, -4]
		way = way / np.maximum(np.linalg.norm(way, axis=1, keepdims=True), 1e-9) + r.normal(0, .22, (many, 3))
		line = line + way[:, None] * (past * long)[:, None, None] * (span(t, .7, 1.0) ** 1.5)[None, :, None]
		line = line + (r.normal(0, .014, (many, 3)) * wild[:, None])[:, None] * (t[None] ** 2)[..., None]
		lines.append(line)
		wides.append(np.repeat(r.uniform(.6, 1.15, many)[:, None], steps, 1) * (1 - .75 * t[None] ** 2.5) * np.minimum(.5 + t[None] * 6, 1))
		uvs.append(read(uv))
		rests.append(read(rest))
		tones.append(np.repeat(r.uniform(0, 1, many)[:, None], steps, 1))
	if not lines: return None
	short = whiskers(made, places, ways, face, r, steps) if face else None
	if short:
		line, at = short
		many = len(line)
		lines.append(line)
		wides.append(np.repeat(r.uniform(.6, 1.0, many)[:, None], steps, 1) * (1 - .8 * t[None] ** 2))
		# (their colour is that of a lock)
		uvs.append(np.repeat(uvs[-1][r.randint(0, len(uvs[-1]), many), :1], steps, 1))
		rests.append(np.repeat(made['places'][at][:, None], steps, 1))
		tones.append(np.repeat(r.uniform(0, .8, many)[:, None], steps, 1))
	line, thin, uv, rest, tone = (np.concatenate(every) for every in (lines, wides, uvs, rests, tones))
	along = np.gradient(line, axis=1)
	along = along / np.maximum(np.linalg.norm(along, axis=2, keepdims=True), 1e-9)
	side = np.cross(along, np.array((.31, .52, .79)))
	side = side / np.maximum(np.linalg.norm(side, axis=2, keepdims=True), 1e-9)
	other = np.cross(along, side)
	out = np.stack([side * math.cos(a) + other * math.sin(a) for a in (0, math.tau / 3, math.tau * 2 / 3)], 2)
	thread = line[:, :, None] + out * (thin * thick)[:, :, None, None]
	at = np.arange(line.shape[0] * steps * 3).reshape(-1, steps, 3)
	after = np.roll(at, -1, 2)
	faces = np.stack([at[:, :-1], at[:, 1:], after[:, 1:], after[:, :-1]], -1).reshape(-1, 4)
	def thrice(what): return np.repeat(what[:, :, None], 3, 2).reshape(-1, what.shape[-1] if what.ndim == 3 else 1)
	return dict(faces=faces, spots=thrice(uv), places=thrice(rest), tone=thrice(tone)[:, 0]), thread.reshape(-1, 3), out.reshape(-1, 3)


def face_of(made, body):
	"""Where the parts of a face are, as it was made: `eyes` (two), `nose`, `ears` (two), and how high the head is"""
	high = body.rig.headhigh
	about = np.array(body.rig['lids'] if 'lids' in body.rig.joints else body.rig['head'] + Vector((0, -.35 * high, .48 * high)))
	places, on_head = made['places'], made['weights'][:, made['names'].index('head')] > .3
	near = np.abs(places[:, 2] - about[2]) < .12 * high
	wet = on_head & near & (sheet_at(made['sheets']['wet'], made['spots']) > .8) & (np.abs(places[:, 0]) < .35 * high)
	apart = float(np.abs(places[wet, 0]).mean()) if wet.sum() > 20 else .14 * high
	deep = float(places[wet, 1].min()) if wet.sum() > 20 else float(about[1])
	flesh = on_head & (sheet_at(made['sheets']['skin'], made['spots']) > .5)
	def furthest(where, by, other):
		own = np.nonzero(flesh & where)[0]
		return tuple(float(q) for q in places[own[np.argmin(by[own])]]) if len(own) else other
	below = about[2] - places[:, 2]
	amid = (np.abs(places[:, 0]) < .08 * high) & (below > .02 * high) & (below < .30 * high)
	nose = furthest(amid, places[:, 1], (0.0, deep - .06 * high, about[2] - .16 * high))
	beside = (below > -.14 * high) & (below < .22 * high) & (places[:, 1] > deep + .15 * high)
	ears = [furthest(beside & (places[:, 0] * side > 0), -places[:, 0] * side, (side * .36 * high, deep + .3 * high, about[2])) for side in (1, -1)]
	return dict(eyes=[(side * apart, deep, float(about[2])) for side in (1, -1)], nose=nose, ears=ears, high=high)
