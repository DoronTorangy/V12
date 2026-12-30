"""
A model: simple, smooth surfaces, each with a card of the picture that is drawn on (`brush.py`). What is alike on both sides, or many times
over, shares its card, so the picture's texels go where they are looked at. All in metres; up is Z, the front is -Y, the left side is +X.
The cards that take the owner's colour lie along the foot of the picture (`ModelDef.team`, cells [0..7, 3]).
"""
import json, math, os, re, struct, sys, tempfile, time
import numpy as np
import bpy
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree
from brush import Card, blur, ease, mix, span
from meld import meld

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get('FOLK_OUT') or os.path.join(HERE, '..', 'public', 'models', 'folk')
TEAM_PART = 0.25
GUTTER = 3
# a place that shines is lit by its picture, not by its material's own colour, which is added to it: next to none, for the client to draw the
# picture at all. A look asks for so many times more halo (`ModelDef.glow`)
SHINE = 0.02
# (its own drawing, what gives light, what has holes, what is smoke: the client reads and draws each in its own way, so only what needs it is of the latter)
MATERIALS = ('paint', 'lit', 'torn', 'smoke')

def other(name): return re.sub(r'\.([lr])(?=\.|$)', lambda m: '.' + ('r' if m[1] == 'l' else 'l'), name)
def unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)
def gl(q): return [round(v, 6) for v in (q.x, q.z, -q.y, q.w)]
def turn4(q): return Quaternion((q.w, q.x, q.z, -q.y)).to_matrix().to_4x4()

def filled(a, holes):
	"""What is missing taken from what lies beside it"""
	a, known = a.copy(), ~holes
	if known.all() or not known.any(): return a if known.any() else a + .7
	while not known.all():
		big, k = np.pad(np.where(known, a, 0), 1), np.pad(known.astype('f4'), 1); near = sum(np.roll(big, d, (0, 1)) for d in ((0, 1), (1, 0), (0, -1), (-1, 0)))[1:-1, 1:-1]; many = sum(np.roll(k, d, (0, 1)) for d in ((0, 1), (1, 0), (0, -1), (-1, 0)))[1:-1, 1:-1]; new = ~known & (many > 0); a[new] = near[new] / many[new]; known |= new
	return a

class Model:
	def __init__(self, name, rig=None, size=1024):
		self.name, self.rig, self.size = name, rig, size
		self.pieces, self.cards, self.shared, self.held = [], [], {}, []; self.held_by_hand = rig is None and not name.endswith('_shot')
		self.tall = rig.end('head').z if rig else 0.0
		self.clips, self.actor, self.dry = [], None, False
		# (files beside it whose clips are played on it: a state of a unit has none of its own)
		self.clip_files = []

	# ---------------------------------------------------------------- surfaces
	def surf(self, fn, us, vs, paint=None, bones='chest', mirror=False, part='body', fine=1.0, many=True, wide=None, tall=None, off=None, team=False, both=False, share=None, rim=0.0, rims='lrtb', loop=False, inside=None, sharp=6.0):
		"""`fn(u, v)` (arrays, 0 to 1 each; v runs down the card) → places. `us`, `vs`: where its lines lie, or how many. `fine`: how much more
		of the picture than its size asks for. `mirror`: again on the other side. `share`: a card painted once for all that name it.
		`rim`: how thick its edges look, folded in. `both`: seen from behind too, its back `inside`'s paint (or its own)"""
		if self.dry: return fn
		us = np.linspace(0, 1, us + 1) if isinstance(us, int) else np.asarray(us, 'f8'); vs = np.linspace(0, 1, vs + 1) if isinstance(vs, int) else np.asarray(vs, 'f8')
		U, V = np.meshgrid(us, vs); P = np.asarray(fn(U, V), 'f8'); N = self.normals(fn, U, V, off)
		if mirror and (np.abs(P[..., 0]) < 1e-5).any(): N[np.abs(P[..., 0]) < 1e-5, 0] = 0; N = unit(N)
		# (cloth has a thickness: what is seen from both sides is two walls with an edge between, and a hem is a roll. Half of it stands out from where it was laid, so its inner wall does not go into the leg)
		if both and self.rig and rim == 0 and part == 'body': rim = .042 if share and 'hem' in share else .030; swells = .016
		else: swells = 0
		stands = swells + (.005 if both and self.rig and share and 'hem' in share else 0)
		if stands: P = P + N * stands
		# (which way it winds: with its normals)
		a, b = P[:, 1:] - P[:, :-1], P[1:] - P[:-1]; turned = float((np.cross(b[:, :-1], a[:-1]) * N[:-1, :-1]).sum()) < 0
		if share and share in self.shared: card = self.shared[share]
		else:
			across = np.linalg.norm(a, axis=2).sum(1); along = np.linalg.norm(b, axis=2).sum(0)
			card = dict(fn=fn, off=off, paint=paint, wide=wide or float(across.max()), tall=tall or float(along.max()), fine=fine, team=team, id=len(self.cards), seed=len(self.cards), mirror=mirror)
			self.cards.append(card)
			if share: self.shared[share] = card
		h, w = U.shape; at = np.arange(h * w).reshape(h, w)
		faces = np.stack([at[:-1, :-1], at[1:, :-1], at[1:, 1:], at[:-1, 1:]], -1).reshape(-1, 4)
		if turned: faces = faces[:, ::-1]
		pts, nrm, uv = P.reshape(-1, 3), N.reshape(-1, 3), np.stack([U, V], -1).reshape(-1, 2)
		if rim:
			more_p, more_n, more_uv, more_f = [], [], [], []; n = len(pts)
			for side, line in (('t', at[0]), ('b', at[-1]), ('l', at[:, 0]), ('r', at[:, -1])):
				if side not in rims: continue
				k = len(line); p, q = pts[line], nrm[line]; tuck = p - q * rim; away = unit(p - pts[at[{'t': 1, 'b': -2}[side]] if side in 'tb' else at[:, 1 if side == 'l' else -2]]); inn = uv[line].copy()
				inn[:, 1 if side in 'tb' else 0] += (0.02 if side in 'tl' else -0.02); m = n + sum(len(x) for x in more_p)
				more_p += [p, tuck]; more_n += [unit(away + q * 0.4)] * 2; more_uv += [inn, inn]
				for i in range(k - 1): more_f.append((m + i, m + i + 1, m + k + i + 1, m + k + i))
			new = np.array(more_f); mp, mn = np.concatenate(more_p), np.concatenate(more_n); c = np.cross(mp[new[:, 1] - n] - mp[new[:, 0] - n], mp[new[:, 3] - n] - mp[new[:, 0] - n]); bad = (c * mn[new[:, 0] - n]).sum(1) < 0; new[bad] = new[bad][:, ::-1]
			pts, nrm, uv, faces = np.concatenate([pts, mp]), np.concatenate([nrm, mn]), np.concatenate([uv, np.concatenate(more_uv)]), np.concatenate([faces, new])
		piece = dict(p=pts, n=nrm, uv=uv, f=faces, card=card, bones=bones, part=part, sharp=sharp); self.pieces.append(piece)
		if both:
			tuck = rim if self.rig and part == 'body' else 0
			if inside is not None:
				self.surf(lambda u, v: fn(u, v), us, vs, inside, bones, False, part, fine * 0.25, off='flip' if off is None else ('flip', off), team=False, share=(share + ' in') if share else None, sharp=sharp); back = self.pieces.pop()
				if tuck: back['p'] = back['p'] + back['n'] * tuck
			else: flat = h * w; back = dict(piece, p=P.reshape(-1, 3) - N.reshape(-1, 3) * tuck, n=-N.reshape(-1, 3), uv=uv[:flat], f=faces[:(h - 1) * (w - 1)][:, ::-1])
			self.pieces.append(back); self.behind = back
			if mirror: self.pieces.append(self.mirrored(back))
		if mirror == 'only': self.drop(piece, both)
		if mirror: self.pieces.append(self.mirrored(piece))
		return fn

	def drop(self, piece, both):
		"""The side it was said on is not kept"""
		self.pieces = [p for p in self.pieces if p is not piece and not (both and p is getattr(self, 'behind', None))]
	def meld(self, fn, joins=(), swells=(), off=None, loop=False, grid=(41, 49)): return fn if self.dry else meld(fn, lambda f, u, v: self.normals(f, u, v, off), joins, swells, loop, grid)
	def mirrored(self, piece):
		k = np.array((-1.0, 1, 1)); bones = piece['bones']
		if isinstance(bones, str): bones = other(bones)
		elif callable(bones): was = bones; bones = lambda p: {other(b): w for b, w in was(p * k).items()}
		else: bones = tuple(other(b) for b in bones)
		return dict(piece, p=piece['p'] * k, n=piece['n'] * k, f=piece['f'][:, ::-1], bones=bones)

	def normals(self, fn, U, V, off):
		# (a surface that knows which way it faces: a face, `heads.head`)
		if hasattr(fn, 'out'): return unit(np.asarray(fn.out(U, V), 'f8'))
		flip = 1.0
		if isinstance(off, tuple) and isinstance(off[0], str): flip, off = -1.0, off[1]
		elif isinstance(off, str): flip, off = -1.0, None
		e = 2e-3
		def slope(axis):
			a = np.clip((U if axis == 0 else V) - e, 0, 1); b = np.clip((U if axis == 0 else V) + e, 0, 1)
			return np.asarray(fn(*((b, V) if axis == 0 else (U, b))), 'f8') - np.asarray(fn(*((a, V) if axis == 0 else (U, a))), 'f8')
		n = np.cross(slope(0), slope(1)); weak = np.linalg.norm(n, axis=-1) < 1e-11
		if weak.any():
			# (where it comes to a point: from beside it)
			U2, V2 = np.clip(U, 0.02, 0.98), np.clip(V, 0.02, 0.98); was = U, V
			U, V = U2, V2; m = np.cross(slope(0), slope(1)); n[weak] = m[weak]; U, V = was
		n = unit(n); P = np.asarray(fn(U, V), 'f8')
		if off is None: c = P.reshape(-1, 3).mean(0)
		elif len(off) == 3 and any(v is None for v in off): c = np.stack([np.full(P.shape[:2], o) if o is not None else P[..., i] for i, o in enumerate(off)], -1)
		else: c = np.asarray(off, 'f8')
		s = float(((P - c) * n).sum())
		return n * (1 if s >= 0 else -1) * flip

	def poly(self, outline, thick, paint, bones=None, at=(0, 0, 0), axes=((1, 0, 0), (0, 0, 1)), ridge=0.0, edge=None, bevel=0.0, fine=1.0, part='body', mirror=False, team=False, spine=None, share=None, edgefine=0.3):
		"""A flat thing cut to `outline` (x, y in the plane of `axes`): both faces share a card, drawn on in the outline's own metres (`c.x`, `c.y`).
		Its middle stands up by `ridge` along `spine` ((x, y) points, or its centre), as a blade does"""
		if self.dry: return
		o = np.array(outline, 'f8'); X, Y = (np.asarray(a, 'f8') for a in axes); Z = np.cross(X, Y); at = np.asarray(at, 'f8'); lo, hi = o.min(0), o.max(0); size = hi - lo
		area = 0.5 * float((o[:, 0] * np.roll(o[:, 1], -1) - np.roll(o[:, 0], -1) * o[:, 1]).sum())
		if area < 0: o = o[::-1]
		n = len(o); line = np.array(spine if spine is not None else [o.mean(0)], 'f8')
		if len(line) == 1: line = np.repeat(line, 2, 0)
		# (each point of the edge goes to the nearest of the spine)
		def nearest(p):
			best = None
			for a, b in zip(line[:-1], line[1:]):
				d = b - a; t = float(np.clip(((p - a) @ d) / max(d @ d, 1e-12), 0, 1)); q = a + d * t; l = float(((p - q) ** 2).sum())
				if best is None or l < best[0]: best = l, q
			return best[1]
		inner = np.array([nearest(p) for p in o])
		if bevel: mid = o + unit(inner - o) * np.minimum(bevel, np.linalg.norm(inner - o, axis=1) * 0.8)[:, None]
		place = lambda q, z: at + q[:, :1] * X + q[:, 1:] * Y + z * Z
		lay = lambda q: np.stack([(q[:, 0] - lo[0]) / size[0], 1 - (q[:, 1] - lo[1]) / size[1]], 1)
		fn = lambda u, v: at + (lo[0] + np.asarray(u) * size[0])[..., None] * X + (hi[1] - np.asarray(v) * size[1])[..., None] * Y + Z * thick / 2
		def draw(c, inner_paint=paint):
			c.x, c.y = lo[0] + c.u * size[0], hi[1] - c.v * size[1]; c.one = 1.0; c.down = -1; c.outline = o; inner_paint(c)
		if share and share in self.shared: card = self.shared[share]
		else:
			card = dict(fn=fn, off=('flat', Z), paint=draw, wide=float(size[0]), tall=float(size[1]), fine=fine, team=team, id=len(self.cards), seed=len(self.cards), mirror=False); self.cards.append(card)
			if share: self.shared[share] = card
		for side in (1, -1):
			rings = [(o, thick / 2 if not bevel else thick / 2 * 0.25)] + ([(mid, thick / 2)] if bevel else []) + [(inner, thick / 2 + ridge)]
			P = np.concatenate([place(q, z * side) for q, z in rings]); uv = np.concatenate([lay(q) for q, _ in rings]); F = []
			for r in range(len(rings) - 1):
				for i in range(n): j = (i + 1) % n; F.append((r * n + i, r * n + j, (r + 1) * n + j, (r + 1) * n + i))
			F = np.array(F); N = np.zeros_like(P); c = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); c = np.where(np.linalg.norm(c, axis=1, keepdims=True) < 1e-12, np.cross(P[F[:, 2]] - P[F[:, 0]], P[F[:, 3]] - P[F[:, 0]]), c); c = c * np.sign((c @ Z) * side + 1e-15)[:, None]
			for k in range(4): np.add.at(N, F[:, k], c)
			F = F if side > 0 else F[:, ::-1]; piece = dict(p=P, n=unit(N), uv=uv, f=F, card=card, bones=bones, part=part, sharp=6); self.pieces.append(piece)
			if mirror: self.pieces.append(self.mirrored(piece))
		# the edge of it
		z = thick / 2 * (0.25 if bevel else 1); ring = np.concatenate([o, o[:1]]); P = np.concatenate([place(ring, z), place(ring, -z)]); m = n + 1
		mid_ = o.mean(0); N = unit(np.concatenate([place(ring, 0) - place(np.repeat(mid_[None], m, 0), 0)] * 2)); uv = np.concatenate([lay(ring * 0.985 + mid_ * 0.015)] * 2); F = np.array([(i, m + i, m + i + 1, i + 1) for i in range(n)]); c = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 3]] - P[F[:, 0]])
		if float((c * N[F[:, 0]]).sum()) < 0: F = F[:, ::-1]
		piece = dict(p=P, n=N, uv=uv, f=F, card=card, bones=bones, part=part, sharp=6); self.pieces.append(piece)
		if mirror: self.pieces.append(self.mirrored(piece))

	# ---------------------------------------------------------------- what moves it
	def weights(self, piece):
		names = self.rig.names; bones, p = piece['bones'], piece['p']; out = np.zeros((len(p), len(names)))
		if isinstance(bones, str): out[:, names.index(bones)] = 1; return out
		if hasattr(bones, 'on_card'):
			for b, w in bones.on_card(piece['uv']).items(): out[:, names.index(b)] += w
		elif callable(bones):
			for b, w in bones(p).items(): out[:, names.index(b)] += w
		else:
			for b in bones:
				a, e = np.array(self.rig[b]), np.array(self.rig.end(b)); way = e - a; t = np.clip(((p - a) @ way) / max(way @ way, 1e-9), 0, 1)
				out[:, names.index(b)] = 1 / (np.linalg.norm(p - (a + t[:, None] * way), axis=1) + 0.004) ** piece['sharp'] * (span(np.abs(p[:, 0]), 0.0, 0.10) if 'chest' in bones and 'hips' in bones and b[-2:] in ('.l', '.r') else 1)
		return out / out.sum(1, keepdims=True)

	# ---------------------------------------------------------------- the picture
	def pack(self):
		"""Every card its place: as big as they can all be"""
		size = self.size; teamed = any(c['team'] for c in self.cards); self.teamed = teamed; floor = int(size * TEAM_PART) if teamed else 0
		def lay(cards, W, H, dens):
			"""Each where it leaves the least beside it (the free rectangles, the biggest there are, kept as they are cut)"""
			free = [(0, 0, W, H)]; out = {}; boxes = []
			for c in cards: boxes.append((max(4, round(c['wide'] * dens * c['fine'] ** 0.5)) + 2 * GUTTER, max(4, round(c['tall'] * dens * c['fine'] ** 0.5)) + 2 * GUTTER, c))
			for a, b, c in sorted(boxes, key=lambda b: (-max(b[0], b[1]), -min(b[0], b[1]))):
				best = None
				for turn, w, h in ((False, a, b), (True, b, a)):
					for x, y, fw, fh in free:
						if w <= fw and h <= fh:
							k = (min(fw - w, fh - h), max(fw - w, fh - h))
							if best is None or k < best[0]: best = k, x, y, w, h, turn
				if best is None: return None
				_, x, y, w, h, turn = best; out[c['id']] = (x + GUTTER, y + GUTTER, w - 2 * GUTTER, h - 2 * GUTTER, turn); new = []
				for X, Y, fw, fh in free:
					if X >= x + w or X + fw <= x or Y >= y + h or Y + fh <= y: new.append((X, Y, fw, fh)); continue
					if x > X: new.append((X, Y, x - X, fh))
					if X + fw > x + w: new.append((x + w, Y, X + fw - x - w, fh))
					if y > Y: new.append((X, Y, fw, y - Y))
					if Y + fh > y + h: new.append((X, y + h, fw, Y + fh - y - h))
				new = list(set(new)); free = [r for r in new if not any(o != r and o[0] <= r[0] and o[1] <= r[1] and o[0] + o[2] >= r[0] + r[2] and o[1] + o[3] >= r[1] + r[3] for o in new)]
			return out
		self.spots = {}
		for cards, y0, H in (([c for c in self.cards if not c['team']], 0, size - floor), ([c for c in self.cards if c['team']], size - floor, floor - floor // 7)):
			if not cards: continue
			lo, hi = 10.0, 6000.0; best = None
			for _ in range(22):
				m = (lo * hi) ** 0.5; got = lay(cards, size, H, m)
				if got: lo, best = m, got
				else: hi = m
			assert best, 'the cards do not fit'
			self.spots.update({k: (x, y + y0, w, h, t) for k, (x, y, w, h, t) in best.items()}); self.dens = lo

	def paint(self):
		self.pack(); size = self.size; sheet = np.zeros((size, size, 3), 'f4') + 0.5; own = np.zeros((size, size), bool)
		self.shine = np.zeros((size, size, 3), 'f4')
		self.there = np.ones((size, size), 'f4')
		allp, allf, n = [], [], 0
		for p in self.pieces: allp.append(p['p']); allf += [tuple(int(i) + n for i in f) for f in p['f']]; n += len(p['p'])
		tree = BVHTree.FromPolygons([tuple(p) for p in np.concatenate(allp)], allf); r = np.random.RandomState(3); rays = []
		for i in range(26): z = 1 - (i + 0.5) / 26 * 0.94; a = i * 2.39996; s = math.sqrt(1 - z * z); rays.append((s * math.cos(a), s * math.sin(a), z))
		tall = self.tall or float(np.concatenate(allp)[:, 2].max()); reach = 0.34 * (tall / 1.8 if self.rig else 0.5)
		ways = np.array(rays)
		for c in self.cards:
			x, y, w, h, turn = self.spots[c['id']]; W, H = (h * 2, w * 2) if turn else (w * 2, h * 2)
			u, v = np.meshgrid((np.arange(W) + 0.5) / W, (np.arange(H) + 0.5) / H); place = np.asarray(c['fn'](u, v), 'f8')
			flat = isinstance(c['off'], tuple) and isinstance(c['off'][0], str) and c['off'][0] == 'flat'
			out = np.broadcast_to(unit(np.asarray(c['off'][1], 'f8')), place.shape) if flat else self.normals(c['fn'], u, v, c['off'])
			card = Card(W, H, c['wide'], c['tall'], place.astype('f4'), out.astype('f4')); card.seed = c['seed']
			# how much of the sky each place sees (a state of it, `states.py`, has the same places: they are asked once)
			known = c.get('sky')
			gw, gh = (max(3, min(24, W // 10)), max(3, min(24, H // 10))) if known is None else known.shape[::-1]; iu, iv = np.linspace(0, W - 1, gw).round().astype(int), np.linspace(0, H - 1, gh).round().astype(int); ao = np.zeros((gh, gw), 'f4'); under = c['fn'].hidden(u[np.ix_(iv, iu)], v[np.ix_(iv, iu)]) > .4 if hasattr(c['fn'], 'hidden') else np.zeros((gh, gw), bool)
			for j, b in enumerate(iv if known is None else ()):
				for i, a in enumerate(iu):
					if under[j, i]: continue
					nn = out[b, a]; o = place[b, a] + nn * (0.016 if not flat else 0.045); t = np.cross(nn, (0, 0, 1) if abs(nn[2]) < 0.9 else (1, 0, 0)); t = t / np.linalg.norm(t); q = np.cross(nn, t); hit = 0.0; o = Vector(o)
					# (all its ways at once: one by one they were most of the time a model takes)
					for d in (ways @ np.stack([t, q, nn])).tolist():
						got = tree.ray_cast(o, d, reach)[3]
						if got is not None: hit += 1 - 0.55 * got / reach
					ao[j, i] = 1 - hit / len(rays)
			ao = c['sky'] = filled(ao, under) if known is None else known
			gx, gy = np.interp(np.arange(W), iu, np.arange(gw)), np.interp(np.arange(H), iv, np.arange(gh)); i0, j0 = np.minimum(gx.astype(int), gw - 2), np.minimum(gy.astype(int), gh - 2); fx, fy = (gx - i0)[None], (gy - j0)[:, None]
			card.ao = blur(mix(mix(ao[np.ix_(j0, i0)], ao[np.ix_(j0, i0 + 1)], fx), mix(ao[np.ix_(j0 + 1, i0)], ao[np.ix_(j0 + 1, i0 + 1)], fx), fy).astype('f4'), max(W / gw, 1) * 0.4)
			c['paint'](card)
			if c.get('dyes') and not c['team'] and not c.get('plain'): import wear; wear.dyed(card, c['dyes'])
			px = card.lit(card.ao, tall, brush=3 if min(W, H) > 90 else 1); px = (px[::2, ::2] + px[1::2, ::2] + px[::2, 1::2] + px[1::2, 1::2]) / 4; assert not np.isnan(px).any(), 'nothing painted in card %d of %s: %s' % (c['id'], self.name, [k for k in ('colour', 'high', 'metal', 'ao', 'out') if np.isnan(getattr(card, k)).any()])
			self.beside(c, card)
			if turn: px = px.transpose(1, 0, 2)[:, ::-1]
			big = np.pad(px, ((GUTTER, GUTTER), (GUTTER, GUTTER), (0, 0)), mode='edge'); sheet[y - GUTTER:y + h + GUTTER, x - GUTTER:x + w + GUTTER] = big; own[y - GUTTER:y + h + GUTTER, x - GUTTER:x + w + GUTTER] = True
		if self.teamed: self.even(sheet, own)
		self.sheet = sheet

	def beside(self, c, card):
		"""What a card says beside its colours: what gives light and what is not there. What it is drawn with goes by it"""
		x, y, w, h, turn = self.spots[c['id']]
		def put(sheet, drawn):
			drawn = (drawn[::2, ::2] + drawn[1::2, ::2] + drawn[::2, 1::2] + drawn[1::2, 1::2]) / 4
			if turn:
				drawn = np.swapaxes(drawn, 0, 1)[:, ::-1]
			edges = ((GUTTER, GUTTER), (GUTTER, GUTTER)) + ((0, 0),) * (drawn.ndim - 2)
			sheet[y - GUTTER:y + h + GUTTER, x - GUTTER:x + w + GUTTER] = np.pad(drawn, edges, mode='edge')
		c['drawn'] = 'smoke' if c.get('smoke') else 'torn' if card.there is not None else 'lit' if card.shine is not None else 'paint'
		if card.shine is not None:
			put(self.shine, card.shine)
		if card.there is not None:
			put(self.there, card.there)

	def even(self, px, own):
		"""The cells of the owner's colour all of one lightness (the engine lights each against its own mean): what no card covers makes up for it"""
		size = self.size; y0 = size - size // 4; wide = size // 8; light = lambda c: c @ np.array((0.3, 0.59, 0.11), 'f4'); aim = float(light(px[y0:][own[y0:]]).mean()); ends = []
		for c in range(8):
			cell, kept = px[y0:, c * wide:(c + 1) * wide], own[y0:, c * wide:(c + 1) * wide]; total = float(light(cell[kept]).sum()); ends.append((total / kept.size, (total + (~kept).sum()) / kept.size))
		aim = min(max(aim, max(e[0] for e in ends)), min(e[1] for e in ends))
		for c in range(8):
			cell, kept = px[y0:, c * wide:(c + 1) * wide], own[y0:, c * wide:(c + 1) * wide]; free = (~kept).sum()
			if free: cell[~kept] = np.clip((aim * kept.size - light(cell[kept]).sum()) / free, 0, 1)

	def uv(self, piece):
		x, y, w, h, turn = self.spots[piece['card']['id']]; u, v = piece['uv'][:, 0], piece['uv'][:, 1]
		if turn: u, v = 1 - v, u
		return np.stack([(x + u * w) / self.size, (y + v * h) / self.size], 1)

	# ---------------------------------------------------------------- the file
	@property
	def triangles(self): return sum(self.tris(p).shape[0] for p in self.pieces)
	def tris(self, piece):
		p, f = np.round(piece['p'], 6), piece['f']; t = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]]); a, b, c = p[t[:, 0]], p[t[:, 1]], p[t[:, 2]]
		return t[np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-10]

	def webp(self, quality=90, sheet=None, there=None, name=None):
		"""A sheet as a picture (its drawing when left out), `there` its alpha"""
		sheet = self.sheet if sheet is None else sheet; name = name or self.name; seen = there is not None
		size = len(sheet); path = os.path.join(os.environ.get('FOLK_WORK') or tempfile.gettempdir(), name + '.webp'); os.makedirs(os.path.dirname(path), exist_ok=True); scene = bpy.context.scene; scene.render.image_settings.file_format = 'WEBP'; scene.render.image_settings.quality = quality; scene.render.image_settings.color_mode = 'RGBA' if seen else 'RGB'; scene.view_settings.view_transform = 'Raw'
		flat = bpy.data.images.new(name, size, size, alpha=seen); flat.colorspace_settings.name = 'Non-Color'; px = np.concatenate([sheet[::-1], there[::-1, :, None] if seen else np.ones((size, size, 1), 'f4')], 2); flat.pixels.foreach_set(px.reshape(-1).astype('f4')); flat.update(); flat.filepath_raw = path; flat.file_format = 'WEBP'; flat.save(quality=quality)
		with open(path, 'rb') as f: return f.read()

	def write(self, folder=OUT):
		os.makedirs(folder, exist_ok=True); blob, views, accessors = bytearray(), [], []
		def raw(data, **more):
			while len(blob) % 4: blob.append(0)
			views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data), **more}); blob.extend(data); return len(views) - 1
		def put(array, kind, component, target=None, normalized=False, span=False):
			more = {} if target is None else {'target': target}
			if target == 34962: more['byteStride'] = array.itemsize * array.shape[1]
			accessors.append({'bufferView': raw(array.tobytes(), **more), 'componentType': component, 'count': len(array), 'type': kind, **({'normalized': True} if normalized else {})})
			if span: accessors[-1].update(min=np.atleast_1d(array.min(0)).tolist(), max=np.atleast_1d(array.max(0)).tolist())
			return len(accessors) - 1
		nodes, meshes, rig = [], [], self.rig
		if rig:
			names = rig.names; binds = []
			for name in names:
				parent, place = rig.joints[name]; off = place - (rig[parent] if parent else Vector()); node = {'name': name, 'translation': [round(v, 5) for v in (off.x, off.z, -off.y)]}
				if name in rig.turns: node['rotation'] = gl(rig.turns[name])
				nodes.append(node)
			for i, name in enumerate(names):
				parent = rig.joints[name][0]
				if parent: nodes[names.index(parent)].setdefault('children', []).append(i)
				p = rig[name]; binds.append(np.array((Matrix.Translation(Vector((p.x, p.z, -p.y))) @ turn4(rig.turns.get(name, Quaternion()))).inverted()).T.reshape(-1))
			bind = put(np.array(binds, '<f4').reshape(-1, 16), 'MAT4', 5126)
		roots = [0] if rig else []; parts = {}; points = 0
		drawn = [k for k in MATERIALS if k == 'paint' or any(p['card'].get('drawn') == k for p in self.pieces)]
		for p in self.pieces: parts.setdefault(p['part'], {}).setdefault(p['card'].get('drawn', 'paint'), []).append(p)
		drawings = [(part, kind, pieces) for part, kinds in parts.items() for kind, pieces in kinds.items()]
		for part, kind, pieces in drawings:
			P, N, T, J, W, F, n = [], [], [], [], [], [], 0
			for p in pieces:
				f = self.tris(p); used = np.unique(f); new = np.full(len(p['p']), -1); new[used] = np.arange(len(used)); q, m = p['p'][used], p['n'][used]
				P.append(np.stack([q[:, 0], q[:, 2], -q[:, 1]], 1)); N.append(np.stack([m[:, 0], m[:, 2], -m[:, 1]], 1)); T.append(self.uv(p)[used]); F.append(new[f] + n); n += len(used)
				if rig:
					w = self.weights(p)[used]; order = np.argsort(-w, 1)[:, :4]; s = np.take_along_axis(w, order, 1); s[s < 0.03] = 0; s = np.round(s / s.sum(1, keepdims=True) * 255).astype(int); s[:, 0] += 255 - s.sum(1); order[s == 0] = 0; J.append(order); W.append(s)
			P, N, T, F = np.concatenate(P).astype('<f4'), np.concatenate(N), np.concatenate(T), np.concatenate(F); points += n
			# (the client hangs what is held mirrored across its own x, `boundTo` in lite/units/gltfSkin.ts: its file is written so, to come out as it is made here)
			if self.held_by_hand: P[:, 0] *= -1; N[:, 0] *= -1; F = F[:, ::-1]
			nn = np.zeros((n, 4), 'i1'); nn[:, :3] = np.round(N * 127)
			at = {'POSITION': put(P, 'VEC3', 5126, 34962, span=True), 'NORMAL': put(nn, 'VEC3', 5120, 34962, True), 'TEXCOORD_0': put(np.round(np.clip(T, 0, 1) * 65535).astype('<u2'), 'VEC2', 5123, 34962, True)}
			if rig: at['JOINTS_0'] = put(np.concatenate(J).astype('u1'), 'VEC4', 5121, 34962); at['WEIGHTS_0'] = put(np.concatenate(W).astype('u1'), 'VEC4', 5121, 34962, True)
			assert n < 65536, 'too many points in %s of %s' % (part, self.name)
			one = {'attributes': at, 'indices': put(F.reshape(-1).astype('<u2'), 'SCALAR', 5123, 34963), 'material': drawn.index(kind)}
			if meshes and meshes[-1]['name'] == part:
				meshes[-1]['primitives'].append(one)
				continue
			meshes.append({'name': part, 'primitives': [one]}); nodes.append({'name': part if rig or len(parts) > 1 else self.name, 'mesh': len(meshes) - 1, **({'skin': 0} if rig else {})}); roots.append(len(nodes) - 1)
		moves = [clip.written(put, names, gl) for clip in self.clips]; holes = 'torn' in drawn or 'smoke' in drawn; picture = self.webp(there=self.there if holes else None); pictures = [raw(picture)]; wants = ['KHR_mesh_quantization', 'EXT_texture_webp']
		if self.shine.any():
			# (soft light: half as fine is enough)
			small = (self.shine[::2, ::2] + self.shine[1::2, ::2] + self.shine[::2, 1::2] + self.shine[1::2, 1::2]) / 4
			pictures.append(raw(self.webp(80, small, name=self.name + '.shine')))
		materials = []
		for kind in drawn:
			look = {'name': kind, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 0.9}}
			if kind != 'paint' and len(pictures) > 1:
				look.update(emissiveTexture={'index': 1}, emissiveFactor=[SHINE] * 3)
			if kind == 'torn':
				look.update(alphaMode='MASK', alphaCutoff=0.4)
			if kind == 'smoke':
				look.update(alphaMode='BLEND')
			if kind in ('torn', 'smoke'):
				look.update(doubleSided=True)
			materials.append(look)
		head = {'asset': {'version': '2.0', 'generator': 'V12 packages/folk/art', **({'extras': {'clips': self.clip_files}} if self.clip_files else {})}, 'extensionsUsed': wants, 'extensionsRequired': wants, 'scene': 0, 'scenes': [{'nodes': roots}], 'nodes': nodes, 'meshes': meshes,
			'materials': materials,
			'textures': [{'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': i}}} for i in range(len(pictures))], 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}], 'images': [{'name': self.name + ('.shine' if i else ''), 'mimeType': 'image/webp', 'bufferView': view} for i, view in enumerate(pictures)],
			**({'skins': [{'joints': list(range(len(names))), 'inverseBindMatrices': bind, 'skeleton': 0}]} if rig else {}), **({'animations': moves} if moves else {}), 'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': 0}]}
		while len(blob) % 4: blob.append(0)
		head['buffers'][0]['byteLength'] = len(blob); said = json.dumps(head, separators=(',', ':')).encode(); said += b' ' * (-len(said) % 4); path = os.path.join(folder, self.name + '.glb')
		with open(path, 'wb') as f: f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(said) + len(blob)) + struct.pack('<I4s', len(said), b'JSON') + said + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
		print('FOLK', self.name, self.triangles, 'triangles', points, 'points', len(self.cards), 'cards', '%d texels a metre' % self.dens, os.path.getsize(path) // 1024, 'KB (picture %d)' % (len(picture) // 1024)); return path
