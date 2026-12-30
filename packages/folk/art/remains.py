"""What is left of them once the flesh has gone: a file of its own (`<name>.bones.glb`), still, lying just as they fell (the end of their `Death_A`),
so the client can lay it where the body was (`DeathDef.remains`). Those with bones leave a skeleton, made from their own rig: as tall, as broad, as
many limbs, with their own horns, beak and claws. Those with a shell on the outside leave it, empty; an engine its burnt wreck"""
import math
import numpy as np
from mathutils import Quaternion, Vector
from brush import blur, noise, rgb, span
from form import lock, tube
from model import Model, unit
from stuff import bone, metres

HUSKS = ('krakenarm', 'clawtide', 'thornmantle', 'lullwing')
WRECKS = ('conchbreaker', 'kilnhurler', 'slagdrifter', 'boltwain', 'glazewarden')
# (what of a beast's own head is its skull, by where it is hung; and what of anyone does not rot)
OWN_SKULL = ('embermaw', 'cragtalon', 'stormroc', 'harborshell', 'thunderram', 'gloomstag')
LASTS = ('horn', 'flamehorn', 'tine', 'claw', 'talon', 'tusk', 'beak', 'antenna', 'tooth', 'hoof', 'spine', 'fang', 'brow', 'thorn', 'dorsal', 'shank', 'toe', 'coral', 'eye', 'spike')
BONE = '#d8ccae'

def lies(m):
	"""Where every joint is, and how it is turned, as they have fallen"""
	rig = m.rig; clip = [c for c in m.clips if c.name.startswith('Death')][0]; local, hips = clip.frames[-1]; world, place = {}, {}
	for name in rig.names:
		parent, at = rig.joints[name]; q = local[name]
		if parent is None: world[name], place[name] = q.copy(), at.copy(); continue
		world[name] = world[parent] @ q; place[name] = place[parent] + world[parent] @ (at - rig[parent])
		if name == 'hips': place[name] = rig['root'] + hips
		# (a horse and who rides it: `riding.Ride`)
		if name in getattr(clip, 'moved', {}): place[name] = place[parent] + world[parent] @ clip.moved[name][-1]
	# (the slots and what is turned in its rest: from the turn it is made in)
	return {n: world[n] @ rig.turns[n].inverted() if n in rig.turns else world[n] for n in rig.names}, place

def laid(m, piece, pose):
	world, place = pose; names = m.rig.names; w = m.weights(piece); P, N = np.zeros_like(piece['p']), np.zeros_like(piece['p'])
	for i in np.nonzero(w.max(0) > .02)[0]: R = np.array(world[names[i]].to_matrix()); P += w[:, i:i + 1] * ((piece['p'] - np.array(m.rig[names[i]])) @ R.T + np.array(place[names[i]])); N += w[:, i:i + 1] * (piece['n'] @ R.T)
	return P / np.maximum(w.sum(1, keepdims=True), 1e-6), unit(N)

def bleached(paint, much=1.0, tone=BONE, soft=0):
	"""Its own drawing gone pale as bone: what was dark in it stays dark (an eye is a hole)"""
	def draw(c):
		paint(c); l = np.clip(c.colour, 0, 1) @ np.array((.3, .59, .11), 'f4'); x, y = metres(c); l = blur(l, soft) if soft else l; k = np.clip(l * 1.5 + .12, 0, 1.08)[..., None]; pale = rgb(tone) * k; c.colour = (c.colour * (1 - much) + pale * much).astype('f4'); c.glow = c.glow * 0; c.shine = None; c.metal = c.metal * .2; c.lay('#5a4a34', span(noise(x, y, .09, c.seed + 4, 3), .52, .86) * .45)
	return draw
def charred(paint):
	def draw(c):
		paint(c); x, y = metres(c); n = noise(x, y, .22, c.seed + 7, 4); l = (np.clip(c.colour, 0, 1) @ np.array((.3, .59, .11), 'f4'))[..., None]; c.colour = (c.colour * .55 + l * np.array((.34, .32, .32), 'f4')).astype('f4'); c.glow = c.glow * 0; c.shine = None; c.metal = c.metal * .5; c.lay('#2c2628', span(n, .40, .66) * .85); c.lay('#8a8486', span(noise(x, y, .05, c.seed + 2, 3), .62, .9) * .35); e = np.exp(-((n - .44) / .022) ** 2); c.lay('#c8501c', e * .55)
	return draw
def boned(c):
	bone(c, BONE); x, y = metres(c); c.lay('#5a4a34', span(noise(x, y, .07, c.seed + 4, 3), .52, .86) * .50); c.lay('#4a3a2c', (span(c.v, .10, 0) + span(c.v, .90, 1)) * .35)

def husk(paint, seed=3):
	"""What is left of a demon: its crust, burnt out from within, with holes through it"""
	from clay import clouds
	def draw(c):
		paint(c)
		grey = (np.clip(c.colour, 0, 1) @ np.array((.3, .59, .11), 'f4'))[..., None]
		c.colour = (c.colour * .35 + grey * np.array((.66, .63, .63), 'f4')).astype('f4')
		c.glow, c.shine, c.metal = c.glow * 0, None, c.metal * .4
		if not hasattr(c, 'p'):
			return
		c.lay('#9a9490', span(clouds(c.p, .09, seed, 4, .6), .50, .74) * .55)
		hole = clouds(c.p, .15, seed + 4, 3, .55)
		c.lay('#0b090c', span(hole, .44, .36) * .9)
		c.lay('#c9c2ba', np.exp(-(((hole - .395) / .014) ** 2)) * .7)
		c.cut(span(hole, .355, .385))
	return draw

HUSK_LOSES = ('rag', 'pane', 'halo', 'eye', 'lid', 'wisp', 'smoke', 'tooth', 'barb', 'team', 'thorn', 'crown', 'cord', 'their', 'quill')

def husked(m):
	"""(its piece, how its card is painted) of a demon: all but its smoke, its rags, its eyes and the skin of its wings"""
	said = {id(card): name for name, card in m.shared.items()}
	kept = []
	for piece in m.pieces:
		card = piece['card']
		if card['team'] or card.get('smoke') or said.get(id(card), '').startswith(HUSK_LOSES):
			continue
		kept.append((piece, husk))
	return kept

def thinned(piece, share=.34):
	"""A crust lies there for seconds: a third of the triangles say it. (Its places, uvs and normals as they were at the corners that are kept)"""
	import bpy
	from mathutils.kdtree import KDTree
	places, faces = piece['p'], [tuple(int(i) for i in face) for face in piece['f']]
	mesh = bpy.data.meshes.new('crust')
	mesh.from_pydata([tuple(p) for p in places], [], faces)
	where = mesh.attributes.new('uv', 'FLOAT2', 'POINT')
	where.data.foreach_set('vector', np.asarray(piece['uv'], 'f4').reshape(-1))
	body = bpy.data.objects.new('crust', mesh)
	bpy.context.scene.collection.objects.link(body)
	thin = body.modifiers.new('thin', 'DECIMATE')
	thin.ratio = share
	thin.use_collapse_triangulate = True
	seen = body.evaluated_get(bpy.context.evaluated_depsgraph_get())
	made = seen.to_mesh()
	made.calc_loop_triangles()
	p = np.array([tuple(v.co) for v in made.vertices])
	f = np.array([(*t.vertices, t.vertices[2]) for t in made.loop_triangles])
	uv = np.empty(len(p) * 2, 'f4')
	made.attributes['uv'].data.foreach_get('vector', uv)
	seen.to_mesh_clear()
	bpy.data.objects.remove(body, do_unlink=True)
	bpy.data.meshes.remove(mesh)
	near = KDTree(len(places))
	for number, place in enumerate(places):
		near.insert(tuple(place), number)
	near.balance()
	n = piece['n'][[near.find(tuple(place))[1] for place in p]]
	return dict(piece, p=p, f=f, uv=uv.reshape(-1, 2), n=n)

class Bones:
	def __init__(self, was):
		self.was, self.rig = was, was.rig; self.m = Model(was.name + '.bones', None, 512); self.m.held_by_hand = False; self.V = lambda j: np.array(self.rig[j], 'f8')
	def rod(self, a, b, r, on, share=None, knob=1.55, sides=6, bow=(0, 0, 0)):
		"""A long bone: thin in the middle, a knuckle at either end"""
		a, b = np.array(a, 'f8'), np.array(b, 'f8'); k = r * knob; d = unit(b - a); f = (0, -1, 0) if abs(d[1]) < .8 else (0, 0, 1)
		self.m.surf(tube([tuple(a), tuple((a + b) / 2 + np.array(bow)), tuple(b)], [(0, .2 * k, .2 * k), (.04, k, k * .85), (.16, r * 1.05, r), (.5, r * .82, r * .8), (.84, r * 1.05, r), (.96, k, k * .85), (1, .2 * k, .2 * k)], front=f), sides, 8, boned, on, fine=1.0, share=share)
	def both(self, make):
		for s, x in (('.l', 1), ('.r', -1)): make(s, np.array((x, 1, 1)))
	def beads(self, pts, r, on, share='spine'):
		n = max(5, int(np.linalg.norm(np.diff(np.array(pts), axis=0), axis=1).sum() / (r * 1.7))); self.m.surf(tube([tuple(p) for p in pts], [(0, r, r), (1, r, r)], front=(0, -1, 0) if abs(pts[-1][2] - pts[0][2]) > abs(pts[-1][1] - pts[0][1]) else (0, 0, 1), extra=lambda t, v: r * (.30 * np.cos(v * n * math.tau) + .55 * np.exp(-((np.abs(t) - math.pi) / .5) ** 2) * (np.cos(v * n * math.tau) > 0))), 7, n * 3, lambda c: (boned(c), c.lay('#3a2e24', span(np.cos(c.v * n * math.tau), .1, -.8) * .75)), on, share=share, fine=1.0)
	def rib(self, spots, r, on, i):
		"""From the spine round to the front, on either side"""
		for x in (1, -1): self.m.surf(tube([(p[0] * x, p[1], p[2]) for p in spots], [(0, r * 1.2, r * 1.2), (.5, r * 1.3, r * .8), (1, r * .6, r * .5)], front=(0, 0, 1)), 5, 7, boned, on, share='rib', fine=.9)
	def skull(self, at, h, on='head', jaw='jaw'):
		"""One of ours: `at` the chin, `h` how high"""
		x, y, z = at; P = lambda a, b, c: (x + a * h, y + b * h, z + c * h); m = self.m
		def face(c):
			boned(c); X = (c.u - .5) * 2 * math.pi; s = np.abs(X); v = c.v
			for a, b, dx, dy, q in ((.46, .56, .27, .105, 1), (.0, .735, .13, .070, 1), (1.45, .60, .22, .10, .7)): c.lay('#1c1410', span(np.hypot((s - a) / dx, (v - b) / dy), 1.12, .82) * q)
			c.lay('#8a7452', np.exp(-((v - .43 - .05 * np.cos(X * 2)) / .02) ** 2) * (s < 1.1) * .5); teeth = span(v, .875, .89) * (s < .9); c.lay('#ece2c4', teeth); c.lay('#2a1e16', teeth * (np.abs(np.mod(X * 4.2, 1) - .5) > .40)); c.lay('#2a1e16', np.exp(-((v - .872) / .008) ** 2) * (s < .95) * .8); g = np.abs(noise(c.u * 3, c.v * 2, .3, 5, 2) - .5); c.lay('#4a3a2a', np.exp(-(g / .012) ** 2) * span(v, .4, .3) * .8)
		dent = lambda t, v: -.050 * h * np.exp(-((np.abs(t) - .46) / .24) ** 2 - ((v - .56) / .09) ** 2) - .035 * h * np.exp(-(t / .14) ** 2 - ((v - .735) / .06) ** 2) + .030 * h * np.exp(-((np.abs(t) - .95) / .25) ** 2 - ((v - .68) / .06) ** 2) + .022 * h * np.exp(-((v - .47) / .05) ** 2) * (np.abs(t) < 1.1)
		m.surf(tube([P(0, .06, 1.0), P(0, .03, .62), P(0, -.12, .20)], [(0, .01 * h, .01 * h), (.05, .20 * h, .22 * h), (.18, .325 * h, .39 * h), (.38, .355 * h, .43 * h), (.56, .325 * h, .40 * h), (.72, .25 * h, .31 * h), (.88, .19 * h, .22 * h), (1, .15 * h, .17 * h)], front=(0, -1, 0), extra=dent), 20, 16, face, on, fine=3.0)
		def mandible(c): boned(c); X = np.abs(c.u - .5) * math.tau; t = span(c.v, .26, .2) * (X < 1.0); c.lay('#ece2c4', t); c.lay('#2a1e16', t * (np.abs(np.mod((c.u - .5) * 26, 1) - .5) > .40))
		m.surf(tube([P(0, -.10, .17), P(0, -.12, .0)], [(0, .185 * h, .205 * h), (.6, .17 * h, .20 * h), (1, .08 * h, .12 * h)], front=(0, -1, 0)), 12, 4, mandible, jaw if jaw in self.rig.joints else on, fine=2.2)
	def person(self):
		r, V = self.rig, self.V; m = self.m; tall = self.was.tall; q = tall / 1.9; T = np.array(r.trunk); row = lambda z: [np.interp(z, T[:, 0], T[:, i]) for i in range(1, 5)]; hp, ch, nk = V('hips'), V('chest'), V('neck'); hd = self.was.hd
		back = lambda z: (lambda w: np.array((0, w[3] + w[2] * .55, z)))(row(z)); zs = np.linspace(hp[2] - .02, nk[2], 6); self.beads([back(z) for z in zs] + [np.array((0, hd.at.y + .02, hd.at.z + hd.h * .25))], .026 * q, ('hips', 'spine', 'chest', 'neck'))
		top = nk[2] - .05 * q; low = ch[2] - .06 * q
		for i, z in enumerate(np.linspace(top, low, 6)):
			w, f, b, y = row(z); k = .80 * (.80 + .20 * math.sin((i + 1) / 6 * math.pi)); dz = -.055 * q
			self.rib([(0, y + b * .55, z + .02 * q), (w * k * .62, y + b * .62, z + .015 * q), (w * k, y + b * .05, z + dz * .45), (w * k * .78, y - f * .55, z + dz), (.028 * q, y - f * .74, z + dz * (.75 if i < 4 else 1.0))][:5 if i < 5 else 4], .0125 * q, 'chest' if z > ch[2] else 'spine', i)
		w, f, b, y = row((top + low) / 2); m.surf(lock([(0, y - f * .70, top), (0, y - f * .80, (top + low) / 2), (0, y - f * .66, low + .02)], .030 * q, .4, (0, -1, 0)), 6, 5, boned, 'chest', fine=1)
		w, f, b, y = row(hp[2]); self.both(lambda s, x: m.surf(lock([tuple(x * (.02 * q, y + b * .5, hp[2] - .02)), tuple(x * (w * .55, y + b * .25, hp[2] + .07 * q)), tuple(x * (w * .72, y - f * .25, hp[2] + .015)), tuple(x * (.03, y - f * .55, hp[2] - .09 * q))], .062 * q, .35, (0, 0, 1), .35), 6, 8, boned, 'hips', share='pelvis', fine=1.0))
		def side(s, x):
			big = 1.0 + .35 * (self.was.name in ('kilnback', 'embermaw', 'shardrunner'))
			J = {k: V(k + s) for k in ('shoulder', 'upperarm', 'lowerarm', 'hand', 'upperleg', 'lowerleg', 'foot', 'toes')}; self.rod(x * (.03, back(top)[1] - .12 * q, top + .02), J['upperarm'], .013 * q, 'shoulder' + s, 'collar'); w_ = back(top); m.surf(lock([tuple(x * (.07 * q, w_[1], top)), tuple(x * (.12 * q, w_[1] + .02, top - .08 * q)), tuple(x * (.08 * q, w_[1] + .015, top - .17 * q))], .055 * q, .22, (0, 1, 0)), 6, 5, boned, 'shoulder' + s, share='blade', fine=1)
			self.rod(J['upperarm'], J['lowerarm'], .022 * q * big, 'upperarm' + s, 'arm'); d = unit(J['hand'] - J['lowerarm']); o = unit(np.cross(d, (0, 0, 1))) * .014 * q; self.rod(J['lowerarm'] + o, J['hand'] + o, .013 * q * big, 'lowerarm' + s, 'fore'); self.rod(J['lowerarm'] - o, J['hand'] - o, .011 * q * big, 'lowerarm' + s, 'fore')
			e = np.array(r.end('hand' + s), 'f8'); d = unit(e - J['hand']); l = max(np.linalg.norm(e - J['hand']), .12 * q); a = unit(np.cross(d, (1, 0, 0) if abs(d[0]) < .8 else (0, 0, 1)))
			if not any(n == 'claw' for n in self.kept): [self.rod(J['hand'] + a * i * .012 * q, J['hand'] + d * l * (1.25 - .08 * abs(i)) + a * i * .028 * q, .0085 * q * big, 'hand' + s, 'finger', 1.4, 5) for i in (-1.5, -.5, .5, 1.5)]
			if hasattr(r, 'legs'): return
			self.rod(J['upperleg'], J['lowerleg'], .029 * q * big, 'upperleg' + s, 'thigh'); d = unit(J['foot'] - J['lowerleg']); o = unit(np.cross(d, (0, 1, 0))) * .016 * q; self.rod(J['lowerleg'] + o * .6, J['foot'] + o * .6, .020 * q * big, 'lowerleg' + s, 'shin'); self.rod(J['lowerleg'] - o * 1.6, J['foot'] - o * 1.6, .010 * q * big, 'lowerleg' + s, 'thin')
			if not any(n == 'talon' for n in self.kept): t = np.array(r.end('toes' + s), 'f8'); [self.rod(J['foot'] + np.array((0, .02, -.03)) * q, t + np.array((i * .022 * q, .0, .01)), .0105 * q, 'foot' + s, 'toe bone', 1.4, 5) for i in (-1, 0, 1)]
		self.both(side)
		if self.was.name == 'herdfather':      # (and the beast below his belt)
			a, b = V('barrel'), np.array(r.end('rump'), 'f8'); up = lambda t: np.array((0, hp[1] + (b[1] - hp[1]) * t, hp[2] + .20 - .10 * (2 * t - 1) ** 2)); self.beads([up(t) for t in np.linspace(0, 1, 7)], .040, ('hips', 'barrel', 'rump'))
			for i, t in enumerate(np.linspace(.12, .74, 8)): p = up(t); w = .30 - .05 * abs(2 * t - .9); y = p[1]; self.rib([(0, y, p[2] - .02), (w * .6, y + .01, p[2] - .03), (w, y + .04, p[2] - .20), (w * .8, y + .06, p[2] - .42), (w * .2, y + .03, p[2] - .52)], .022, 'barrel' if .15 < t < .7 else 'hips' if t < .5 else 'rump', i)
			for one, two, end, _ in r.legs.values(): self.rod(V(one), V(two), .038, one, one[:-2]); self.rod(V(two), V(end), .028, two, two[:-2])
		if self.was.name not in OWN_SKULL: self.skull(tuple(hd.at + Vector((0, 0, .0))), hd.h * .97)
	def around(self, y, xs=.06):
		"""How broad the body is about a line across it: (half as wide, its foot, its top)"""
		p = np.concatenate([q['p'] for q in self.was.pieces if not q['card']['team'] and isinstance(q['bones'], tuple) and 'hips' in q['bones'] and not any(b.startswith('leg') or b.startswith('thigh') for b in q['bones'])][:1]); near = p[np.abs(p[:, 1] - y) < xs]; return (float(np.abs(near[:, 0]).max()), float(near[:, 2].min()), float(near[:, 2].max())) if len(near) else None
	def beast(self):
		"""Whose back lies along the ground: a bird, a ray, a ram, a stag"""
		r, V = self.rig, self.V; J = r.joints; size = self.was.tall / 2.6; H = V('hips'); headward = [n for n in ('chest', 'neck', 'head') if n in J]; tail = [n for n in ('rump', 'tail') if n in J]; end = np.array(r.end(tail[-1]), 'f8') if tail else H + (0, .5 * size, 0); pts = [end] + [V(n) for n in tail[::-1]] + [H] + [V(n) for n in headward]; body = p = np.array(self.was.pieces[0]['p'])
		ys = np.linspace(pts[0][1], V(headward[-1])[1], 9); got = [self.around(y) for y in ys]; line = [np.array((0, y, (g[2] - (g[2] - g[1]) * .16) if g else np.interp(-y, [-q[1] for q in pts], [q[2] for q in pts]))) for y, g in zip(ys, got)]; self.beads(line + [V('head')], .038 * size, tuple(['hips'] + headward + tail))
		if self.was.name != 'harborshell':
			a, b = V(headward[0])[1] if 'chest' not in J else V('neck')[1], H[1] + .12 * size
			for i, y in enumerate(np.linspace(a + .02, b, 7)):
				g = self.around(y)
				if not g: continue
				w, lo, hi = g; w *= .84; h = hi - lo; self.rib([(0, y, hi - h * .15), (w * .62, y + .01, hi - h * .16), (w, y + .04 * size, lo + h * .55), (w * .74, y + .05 * size, lo + h * .22), (w * .16, y + .02 * size, lo + h * .13)], .021 * size, 'chest' if 'chest' in J and y < V('chest')[1] else 'hips', i)
		def side(s, x):
			for leg in ('fore', 'hind'):
				if leg + 'u' + s in J: a, b, c = (V(leg + q + s) for q in 'udf'); self.rod(a, b, .036 * size, leg + 'u' + s, leg + 'u'); self.rod(b, c, .027 * size, leg + 'd' + s, leg + 'd'); self.rod(c, np.array(r.end(leg + 'f' + s), 'f8'), .024 * size, leg + 'f' + s, leg + 'f')
			if 'thigh' + s in J: self.rod(V('thigh' + s), V('shank' + s), .034 * size, 'thigh' + s, 'thigh')
			if 'forefinger' + s in J:
				chain = ['fore', 'foremid', 'foretip', 'forefinger']; at = [V(n + s) for n in chain] + [np.array(r.end('forefinger' + s), 'f8')]
				for i, n in enumerate(chain): self.rod(at[i], at[i + 1], (.036, .030, .022, .014)[i] * size, n + s, 'wing%d' % i)
				# (the rays that carried its feathers, or its skin)
				back = [np.array(r.end(n + s), 'f8') - V(n + s) for n in ('foretrail', 'tiptrail')]; many = 9 if self.was.name == 'brinewing' else 6
				for i in range(many):
					t = .30 + .68 * i / (many - 1); k = min(int(np.searchsorted((.30, .58, .82), t, 'right')), 3); lo = (0, .30, .58, .82)[k]; hi = (.30, .58, .82, 1.0)[k]; o = at[k] + (at[k + 1] - at[k]) * (t - lo) / (hi - lo); d = back[0] * (1 - t) + back[1] * t; out = unit(at[4] - at[3]) * np.linalg.norm(d) * (1.5 * t ** 2); self.rod(o, o + d * (1.5 if t < .8 else 1.1) + out, .0105 * size, chain[k] + s, 'ray', 1.3, 5)
			if 'hind' + s in J: a, b = V('hind' + s), np.array(r.end('hind' + s), 'f8'); [self.rod(a, a + (b - a) * (.8, 1, .9)[i] + np.array(((i - 1) * .10 * size, 0, 0)), .012 * size, 'hind' + s, 'pin bone', 1.3, 5) for i in range(3)]
		self.both(side)
	def keep(self):
		"""What of their own is left: (its piece, how its card is painted)"""
		w = self.was; name = w.name; said = {id(c): s for s, c in w.shared.items()}; out = []; chained = {j for q in w.rig.chains for j in q['joints']}; self.kept = set()
		for p in w.pieces:
			s = said.get(id(p['card']), ''); b = p['bones']; bs = (b,) if isinstance(b, str) else tuple(b) if not callable(b) else ('fn',); hung = any(j in chained for j in bs); key = s.split('#')[0].split(' ')[0]
			if p['card']['team'] or 'hem' in s: continue
			if name in WRECKS: ok = not hung and 'bag' not in bs and s != 'fin'; how = charred
			elif name in HUSKS: ok = not hung or 'limb' in s or 'leg' in s; how = bleached
			elif name == 'silkreaver': ok = any(j in ('barrel', 'rump') for j in bs) or any(j[:-3] in ('one', 'two', 'three', 'four') for j in bs); how = bleached
			elif name == 'sporelobber': ok = 'shell' in bs; how = lambda q: bleached(q, .72)
			else: ok = (key in LASTS and not hung) or (name in OWN_SKULL and not s and set(bs) <= {'head', 'jaw'}) or (name == 'harborshell' and set(bs) <= {'hips', 'chest'}); how = (lambda q: bleached(q, .60)) if name == 'harborshell' and bs != ('head',) else (lambda q: bleached(q, soft=5.0)) if not s else bleached
			if ok: out.append((p, how)); self.kept.add(key)
		return out

def of(m):
	"""The remains of `m`, whose clips are baked"""
	b = Bones(m); r = b.m; kept = husked(m) if getattr(m, 'husk', False) else b.keep()
	if not getattr(m, 'husk', False) and m.name not in WRECKS + HUSKS + ('sporelobber',): (b.person() if 'upperleg.l' in m.rig.joints else None if getattr(m, 'mount', None) else b.beast()), getattr(m, 'mount', lambda bones: None)(b)
	cards = {}
	for p, how in kept:
		if id(p['card']) not in cards: c = dict(p['card'], paint=how(p['card']['paint']), id=len(r.cards), team=False); r.cards.append(c); cards[id(p['card'])] = c
		r.pieces.append(dict(p, card=cards[id(p['card'])], part='body'))
	r.paint(); pose = lies(m); bony = m.name not in WRECKS
	r.rig = None
	for p in r.pieces:
		p['p'], p['n'] = laid(m, p, pose)
		# (with no flesh under them they lie lower)
		if bony: p['p'] = p['p'] * np.array((1, 1, .80 if m.name not in ('harborshell', 'sporelobber') else 1.0))
	if getattr(m, 'husk', False): r.pieces = [thinned(p) if len(p['f']) > 400 else p for p in r.pieces]
	low = min(float(p['p'][:, 2].min()) for p in r.pieces)
	for p in r.pieces: p['p'] = p['p'] - np.array((0, 0, low + .015))
	return r
