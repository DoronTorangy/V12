"""The shapes the folk are made of: a trunk, limbs, fists, boots, plates that lie over them, hoods, hair and cloth that hangs. Each says where its
surface is (arrays in, places out) and is given to `Model.surf` with the paint that goes on it"""
import math
import numpy as np
from mathutils import Matrix, Quaternion, Vector
from brush import bump, curve, ease, mix, span
from model import unit
from meld import tube_field, trunk_field

SIDES = (('.l', 1), ('.r', -1))
V = lambda *p: np.array(p, 'f8')
def arm(s='.l'): return ('chest', 'shoulder' + s, 'upperarm' + s, 'lowerarm' + s, 'hand' + s)
def leg(s='.l'): return ('hips', 'upperleg' + s, 'lowerleg' + s, 'foot' + s, 'toes' + s)
# (the trunk bends with the limbs where they join it, as they do with it)
TORSO = ('hips', 'spine', 'chest', 'shoulder.l', 'upperarm.l', 'upperleg.l')
ACROSS = TORSO + ('shoulder.r', 'upperarm.r', 'upperleg.r')

def eased(w, z):
	"""How steep a row runs at each of its places: where one step is far shorter than its neighbour, never steeper than either (nothing bulges past what was said)"""
	m = np.gradient(w, z); h = np.diff(z); d = np.diff(w) / h
	for i in range(1, len(z) - 1):
		if max(h[i - 1], h[i]) > 5 * min(h[i - 1], h[i]): m[i] = 0 if d[i - 1] * d[i] <= 0 else math.copysign(min(abs(d[i - 1]), abs(d[i])), d[i])
	return m

def rows(table, v):
	"""A table of rows, its first number the place of each, read smoothly at `v`"""
	t = np.array(table, 'f8'); z = t[:, 0]; v = np.asarray(v, 'f8'); i = np.clip(np.searchsorted(z, v) - 1, 0, len(z) - 2); a, b = z[i], z[i + 1]; h = b - a; s = np.clip((v - a) / h, 0, 1); out = []
	for k in range(1, t.shape[1]):
		w = t[:, k]; m = eased(w, z); out.append(w[i] * (2 * s ** 3 - 3 * s ** 2 + 1) + h * m[i] * (s ** 3 - 2 * s ** 2 + s) + w[i + 1] * (3 * s ** 2 - 2 * s ** 3) + h * m[i + 1] * (s ** 3 - s ** 2))
	return out

def tube(points, table, front=(0, -1, 0), extra=None, square=2.0, sweep=1.0, straight=False):
	"""Round a line: `table` rows (along 0 to 1, half as wide, half as deep). The middle of its card looks to `front`. `extra(turn, v)`: how much further out"""
	line = np.array([tuple(p) for p in points], 'f8'); line = line if straight or len(line) < 3 else curve(line, 10); step = np.linalg.norm(np.diff(line, axis=0), axis=1); at = np.concatenate([[0], step.cumsum()]) / step.sum(); way = unit(np.gradient(line, at, axis=0)); F = np.asarray(front, 'f8')
	if F.ndim == 1: F = np.repeat(F[None], len(line), 0)
	else: F = np.stack([np.interp(at, np.linspace(0, 1, len(F)), F[:, i]) for i in range(3)], 1)
	fr = unit(F - way * (F * way).sum(1, keepdims=True)); side = np.cross(way, fr)
	get = lambda a, v: np.stack([np.interp(v, at, a[:, i]) for i in range(3)], -1)
	def fn(u, v):
		u, v = np.asarray(u, 'f8'), np.asarray(v, 'f8'); t = (u - 0.5) * math.tau * sweep; a, b = rows(table, v); c, s = np.cos(t), np.sin(t); p = 2 / square; c, s = np.sign(c) * np.abs(c) ** p, np.sign(s) * np.abs(s) ** p; e = extra(t, v) if extra else 0
		return get(line, v) + get(fr, v) * ((b + e) * c)[..., None] + get(side, v) * ((a + e) * s)[..., None]
	fn.field = tube_field(line, at, way, fr, side, table, rows, square); fn.at = lambda v: get(line, np.asarray(v, 'f8')); fn.way = lambda v: get(way, np.asarray(v, 'f8')); return fn

def trunk(table, bumps=None, power=2.3, x=0.0):
	"""Half a body about the middle line: rows (height, half as wide, to the front, to the back, where its middle is). The card runs from the front
	(u 0) to the back (u 1), top down"""
	t = sorted(table); lo, hi = t[0][0], t[-1][0]
	def fn(u, v):
		u, v = np.asarray(u, 'f8'), np.asarray(v, 'f8'); z = hi + (lo - hi) * v; w, f, b, cy = rows(t, z); a = u * math.pi; s, c = np.sin(a), np.cos(a); p = 2 / power; X = w * np.abs(s) ** p; Y = np.where(c > 0, -f * np.abs(c) ** p, b * np.abs(c) ** p) + cy; P = np.stack([X + x, Y, z], -1)
		if bumps is not None:
			d = np.stack([np.sin(a), -np.cos(a), np.zeros_like(a)], -1); P = P + d * bumps(X, z, u)[..., None]; P[..., 0] = np.where((u <= 1e-6) | (u >= 1 - 1e-6), x, P[..., 0])
		return P
	fn.span = lo, hi; fn.field = trunk_field(t, rows, power); return fn

def out_from(fn, by, e=2e-3):
	"""The surface `by` further out than another (a number, or of (u, v))"""
	def other(u, v):
		u, v = np.asarray(u, 'f8'), np.asarray(v, 'f8'); a = fn(np.clip(u + e, 0, 1), v) - fn(np.clip(u - e, 0, 1), v); b = fn(u, np.clip(v + e, 0, 1)) - fn(u, np.clip(v - e, 0, 1)); n = unit(np.cross(a, b)); P = fn(u, v); s = np.sign(((P - other.mid) * n).sum(-1).mean() + 1e-12) if n.size > 3 else 1
		return P + n * s * np.asarray(by(u, v) if callable(by) else by)[..., None] if callable(by) else P + n * s * by
	uu, vv = np.meshgrid(np.linspace(0, 1, 9), np.linspace(0, 1, 9)); other.mid = fn(uu, vv).reshape(-1, 3).mean(0); return other

def part_of(fn, u=(0, 1), v=(0, 1)):
	"""A piece of a surface, its ends numbers or lines (`v` of `u`)"""
	def g(a, b):
		a, b = np.asarray(a, 'f8'), np.asarray(b, 'f8'); U = u[0] + (u[1] - u[0]) * a; lo = v[0](U) if callable(v[0]) else v[0]; hi = v[1](U) if callable(v[1]) else v[1]; return fn(U, lo + (hi - lo) * b)
	return g

def plate(path, out, wide, bulge, low=None, high=None, across=None, lift=None):
	"""A plate that runs along `path`, looking to `out` (one way, or one at each point): `wide` across at each of its points, its sides `bulge` lower than its middle.
	`low(s)`, `high(s)`: how its ends run (s from -1 to 1 across), as shares of its length"""
	line = curve(path, 8) if len(path) > 2 else np.array([V(*path[0]) + (V(*path[-1]) - V(*path[0])) * t for t in np.linspace(0, 1, 9)]); n = len(line); step = np.linalg.norm(np.diff(line, axis=0), axis=1); at = np.concatenate([[0], step.cumsum()]) / step.sum(); way = unit(np.gradient(line, at, axis=0)); O = np.array(out, 'f8')
	if O.ndim == 1: O = np.repeat(O[None], n, 0)
	else: O = np.stack([np.interp(at, np.linspace(0, 1, len(O)), O[:, i]) for i in range(3)], 1)
	O = unit(O - way * (O * way).sum(1, keepdims=True)); A = np.cross(way, O); get = lambda a, v: np.stack([np.interp(v, at, a[:, i]) for i in range(3)], -1); W = lambda v: np.interp(v, np.linspace(0, 1, len(wide)), wide) if not callable(wide) else wide(v); B = lambda v: np.interp(v, np.linspace(0, 1, len(bulge)), bulge)
	wide = curve([(w,) for w in wide], 6)[:, 0] if len(wide) > 2 else wide
	def fn(u, v):
		u, v = np.asarray(u, 'f8'), np.asarray(v, 'f8'); s = u * 2 - 1; a = high(s) if high else 0.0; b = low(s) if low else 1.0; q = a + (b - a) * v; over_ = np.maximum(q - 1, 0) + np.minimum(q, 0); k = np.clip(q, 0, 1)
		P = get(line, k) + get(way, k) * (over_ * step.sum())[..., None]; ang = s * 1.0; return P + get(A, k) * (W(k) * np.sin(ang * 1.25) / math.sin(1.25) / 2)[..., None] + get(O, k) * (-B(k) * (1 - np.cos(ang * 1.25)) / (1 - math.cos(1.25)) + (lift(s, v) if lift else 0))[..., None]
	return fn

# ------------------------------------------------------------------ bodies
def body_rows(rig, wide=1.0, deep=1.0, waist=1.0, chest=1.0, hips=1.0, belly=0.0, woman=False, neck=1.0):
	"""The trunk of a body: rows for `trunk`, from between the legs up to the neck"""
	h, s, c, n = rig['hips'].z, rig['spine'].z, rig['chest'].z, rig['neck'].z; y0, y1, y2 = rig['hips'].y, rig['chest'].y, rig['neck'].y; sh = rig['upperarm.l'].x
	k = lambda z, w, f, b, y: (z, w * wide, f * deep, b * deep, y)
	if woman: return [k(h - .15, .060, .055, .075, y0), k(h - .09, .150 * hips, .098, .125 * hips, y0), k(h - .01, .172 * hips, .102, .130 * hips, y0), k(h + .08, .140 * hips, .092 + belly, .098, y0), k(s + .04, .106 * waist, .084 + belly, .080, y0 * .5 + y1 * .5), k(c - .02, .122 * waist, .098, .092, y1), k(c + .09, .150 * chest, .118 * chest, .112, y1), k(c + .18, sh * .74, .100, .112, y1), k(n - .055, sh * .46, .070, .090, y2 + .01), k(n - .01, .070 * neck, .056, .070, y2 + .012), k(n + .045, .053 * neck, .052, .056, y2 + .004), k(n + .085, .050 * neck, .044, .060, y2 + .000)]
	return [k(h - .15, .062, .06, .08, y0), k(h - .09, .140 * hips, .10, .115 * hips, y0), k(h - .01, .158 * hips, .108, .118 * hips, y0), k(h + .08, .146 * waist, .104 + belly, .100, y0), k(s + .05, .140 * waist, .104 + belly, .094, y0 * .5 + y1 * .5), k(c - .01, .160 * waist, .112 + belly * .6, .106, y1), k(c + .10, .196 * chest, .132 * chest, .124, y1), k(c + .19, sh * .80, .120 * chest, .128, y1), k(n - .055, sh * .52, .082, .106, y2 + .01), k(n - .01, .088 * neck, .066, .082, y2 + .012), k(n + .045, .068 * neck, .066, .068, y2 + .004), k(n + .080, .064 * neck, .056, .070, y2 + .000)]

def arm_fn(rig, size=1.0, slim=1.0, start=-0.02, end=1.0, bulge=1.0, s='.l'):
	"""Shoulder to wrist: the deltoid, the arm, the elbow, the forearm. The middle of its card is the outer side"""
	a, b, c = (V(*rig[n + s]) for n in ('upperarm', 'lowerarm', 'hand')); q = a + (b - a) * 0.5; way = unit(b - a); x = 1 if s == '.l' else -1; up = unit(np.cross(V(0, x, 0), way)); up = up if up[2] > 0 else -up; k = size
	t = [(0, .002, .002), (.012, .034 * k, .030 * k), (.07, .062 * k, .054 * k), (.19, .078 * k * bulge, .072 * k * bulge), (.33, .066 * k * bulge, .066 * k * bulge), (.47, .055 * k, .054 * k), (.54, .052 * k, .054 * k), (.66, .062 * k * slim * bulge, .056 * k * slim), (.82, .048 * k * slim, .043 * k * slim), (1.0, .036 * k * slim, .031 * k * slim)]
	r = .080 * k; return tube([a + V(-x * (.055 + r * .3), 0, -.014 - r * .60), a + V(x * .006, 0, -r * .50), a + (b - a) * .52, b, b + (c - b) * .5, c], t, front=[tuple(up), tuple(up), tuple(up)])

def leg_fn(rig, size=1.0, slim=1.0, baggy=0.0, s='.l'):
	"""Hip to ankle. The middle of its card is the front"""
	a, b, c = (V(*rig[n + s]) for n in ('upperleg', 'lowerleg', 'foot')); k = size; g = 1 + baggy
	return tube([a + V(0, 0, .05), a - V(0, 0, .06), (a + b) / 2, b, (b + c) / 2, c - V(0, 0, .02)], [(0, .070 * k, .080 * k), (.10, .092 * k, .100 * k), (.28, .086 * k * g, .094 * k * g), (.44, .066 * k * g, .070 * k * g), (.52, .060 * k * g, .064 * k), (.66, .062 * k * slim * g, .066 * k * slim), (.86, .044 * k * slim, .046 * k * slim), (1, .040 * k * slim, .044 * k * slim)])

def fist(m, paint, size=1.0, share='fist', thumb=None, fine=1.8, open_=False, part='body', grip='lr', wrist=None, tips=None, us=8):
	"""The hands: a palm, four fingers and a thumb that run into it. `grip`: which of them close on what they hold (the others hang easy)"""
	rig = m.rig; way, back = (V(*w) for w in rig.ways['.l']); h = .150 * size; o = V(*rig['hand.l']); axis = unit(np.cross(way, back)); axis = axis * (1 if axis[1] < 0 else -1); P = lambda a, b, c=0: o + way * a * h + back * b * h + axis * c * h; f = tuple(back)
	palm = tube([P(-.16, .0), P(.12, .02), P(.42, .06), P(.70, .07), P(.86, .03)], [(0, .19 * h, .15 * h), (.18, .21 * h, .155 * h), (.45, .33 * h, .165 * h), (.72, .385 * h, .160 * h), (.90, .37 * h, .135 * h), (1, .30 * h, .06 * h)], front=f, square=2.6); fingers = {}
	for s, closed in (('.l', 'l' in grip), ('.r', 'r' in grip)):
		if open_: closed = False
		F = []
		for c, l, r, d in ((.29, .90, .094, 0), (.10, 1.0, .098, .02), (-.09, .95, .095, .01), (-.275, .78, .084, -.03)):
			e = c * (1.10 if open_ else 1.0)
			pts = [P(.62, .08 + d, c), P(.80, .085 + d, c), P(.80 + .26 * l, .02 + d, e), P(.80 + .31 * l, -.24, e), P(.66 + .20 * l, -.50, e * .96), P(.60, -.50, e * .92), P(.50, -.36, e * .90)] if closed else [P(.62, .08 + d, c), P(.80, .085 + d, c), P(.80 + .30 * l, .02, e * 1.04), P(.80 + .56 * l, -.13, e * 1.02), P(.80 + .76 * l, -.33, e * .98)]
			F.append(tube(pts, [(0, r * h * .9, r * h * .9), (.18, r * h * 1.10, r * h * 1.14), (.38, r * h * .98, r * h * .98), (.52, r * h * 1.03, r * h * 1.04), (.80, r * h * .88, r * h * .86), (.95, r * h * .60, r * h * .56), (1, .002, .002)], front=[f, f, tuple(unit(back + way * .9)), tuple(unit(way - back * .5)), tuple(unit(-back + way * .1)) if closed else tuple(unit(back + way))]))
		t = [P(.04, -.02, .20), P(.30, -.10, .42), P(.60, -.32, .44), P(.84, -.56, .22), P(.92, -.62, .02)] if closed else [P(.04, -.02, .20), P(.30, -.08, .44), P(.58, -.22, .56), P(.84, -.36, .54)]
		F.append(tube(t, [(0, .12 * h, .12 * h), (.25, .150 * h, .140 * h), (.55, .112 * h, .105 * h), (.82, .105 * h, .088 * h), (.96, .06 * h, .05 * h), (1, .002, .002)], front=f)); fingers[s] = F
	m.palm = palm.field; run = lambda fn, joins: m.meld(fn, joins, off=None, loop=True)
	def digit(c): c.finger = True; paint(c); c.finger = False; c.flat(); [c.lay((.52, .40, .46), np.exp(-((c.v - q) / .022) ** 2) * span(np.abs(c.u - .5), .34, .12) * .55, 'times') for q in (.37, .39, .60)]; c.lay((.60, .50, .58), span(np.abs(c.u - .5), .16, .42) * .75, 'times'); c.lay(1.0, bump(c.u, c.v, .5, .22, .16, .07) * .16); (tips(c) if tips else None)
	m.surf(run(palm, [(q.field, .055 * h / .15) for q in fingers['.l']] + ([(wrist, .05)] if wrist else [])), us, 7, paint, 'hand.l', mirror=True, fine=fine, share=share, part=part); base = [(palm.field, .055 * h / .15)]
	for s, F in fingers.items():
		for i, q in enumerate(F): m.surf(run(q, base), 6, 6 if i < 4 else 5, thumb or digit, 'hand.l', mirror='only' if s == '.r' else False, fine=fine * .62, share=share + (' thumb' if i == 4 else ' finger'), part=part)
	return P

def foot_fn(rig, size=1.0, long=1.0, high=1.0, point=0.0, s='.l'):
	a = V(*rig['foot' + s]); t = V(*rig['toes' + s]); toe = a[1] - (a[1] - t[1]) * 1.62 * long; x = a[0]; k = size
	f = tube([(x, a[1] + .085 * k, .050 * k), (x, a[1] + .03, .058 * k), (x, a[1] - .06, .056 * k), (x + .004, (a[1] + toe) / 2 - .03, .040 * k), (x + .004, toe, .028 * k)], [(0, .002, .002), (.05, .036 * k, .048 * k), (.14, .046 * k, .066 * k * high), (.34, .050 * k, .074 * k * high), (.62, .058 * k, .052 * k * high), (.84, .052 * k * (1 - point * .5), .040 * k), (.96, .032 * k * (1 - point * .7), .028 * k), (1, .002, .002)], front=(0, 0, 1), square=2.5)
	def fn(u, v): P = np.array(f(u, v)); P[..., 2] = np.maximum(P[..., 2], .004); return P
	fn.field = f.field
	return fn

def round_head(head, by=0.06, low=None, top=1.03, power=1.0, back=0.0, lift=0.0, hug=0.0):
	"""What sits on a head, `by` heads off it: from the top (v 0) down to `low(a)` (heads over the chin; a from 0, the front, to 1, the back). `hug`: how far its edge draws in to the skin, as hair does and a hat does not"""
	low = low or (lambda a: np.full_like(a, .55))
	def fn(u, v):
		u, v = np.asarray(u, 'f8'), np.asarray(v, 'f8'); y1 = low(u); q = v ** 1.0; y = top + by * .9 + lift - (top + by * .9 + lift - y1) * (1 - np.cos(q * math.pi / 2)) ** power; yy = np.clip((y - .5) * .5 / (top + by * .9 + lift - .5) + .5, -.40, 1.0); x, f, _ = head.shape(u, np.where(y > .5, np.minimum(yy, 1.0), y)); s = 1 + by * (1 - hug * span(v, .62, 1)) / .40; keep = np.clip(v / .02, 0, 1); keep = np.where(v < .02, keep, 1.0)
		b = back * u; return np.stack([head.at.x + x * s * head.h * keep, head.at.y - (f * s - b) * head.h * keep - (1 - keep) * 0, head.at.z + y * head.h], -1)
	return fn

def lock(points, wide, flat=.5, front=(0, -1, 0), tip=.05):
	"""A lock of hair, a horn, a tongue of flame: it thins to its end"""
	return tube(points, [(0, wide * .55, wide * flat * .55), (.18, wide, wide * flat), (.55, wide * .82, wide * flat * .85), (.85, wide * .38, wide * flat * .45), (1, wide * tip, wide * flat * tip)], front=front)

# ------------------------------------------------------------------ cloth
def ragged(u, seed=0):
	"""How far a torn edge is torn, 0 to 1, along it"""
	u = np.asarray(u, 'f8')
	big = np.abs(np.mod(u * 2.7 + seed * .37, 1) - .5) * 2
	small = np.abs(np.mod(u * 5.3 + seed * .61, 1) - .5) * 2
	return .60 * big + .28 * small + .12 * np.sin(u * 11 + seed) ** 2

def torn(fn, much, seed=0):
	"""A hanging cloth, its foot in rags: `much` of its length is gone where it is torn deepest"""
	return lambda u, v: fn(u, np.asarray(v, 'f8') * (1 - much * ragged(u, seed)))

def skirt(rig, top, low, r=(0.17, 0.13), flare=1.45, turn=0.0, sweep=1.2, folds=2.0, fold=0.016, point=0.0, narrow=1.0, y=None, wave=0.0, off=0.0):
	"""A length of cloth from the belt down: `turn` which way it looks (0 the front), `sweep` how far round it goes"""
	y0 = rig['hips'].y if y is None else y
	def fn(u, v):
		s = (np.asarray(u, 'f8') - .5) * 2; v = np.asarray(v, 'f8'); a = turn + s * sweep / 2 * (1 + (narrow - 1) * v); k = 1 + (flare - 1) * v ** 1.1; w = fold * v ** .8 * np.cos(s * math.pi * folds) + off
		return np.stack([np.sin(a) * (r[0] * k + w), -np.cos(a) * (r[1] * k + w) + y0, top + (low - top) * v - point * (1 - np.abs(s)) * v ** 2 + wave * np.cos(s * math.pi * folds * 2) * v ** 3], -1)
	return fn

def skirt_bones(rig, name, top, low, r, sides='fblr', stiff=0.10, flare=1.45):
	"""The strings a skirt hangs by, one on each side of the body"""
	out = {}
	for k in sides:
		x, y = {'f': (0, -1), 'b': (0, 1), 'l': (1, 0), 'r': (-1, 0)}[k]; pts = [(x * r[0] * (1 + (flare - 1) * t), y * r[1] * (1 + (flare - 1) * t) + rig['hips'].y, top + (low - top) * t) for t in (0, .34, .67, 1)]; out[k] = rig.chain('%s.%s' % (name, k), 'hips', pts, stiff=stiff, thick=.03, hang=1.0, drop=.30)
	return out

def cape_bones(rig, top, low, back, wide=0.0, many=5, stiff=0.055, name='cape', x=0.0):
	pts = [(x, back[0] + (back[1] - back[0]) * t ** .8, top + (low - top) * t) for t in np.linspace(0, 1, many)]; return rig.chain(name, 'chest', pts, stiff=stiff, thick=.03, hang=1.0, drop=.35)

def cape(top, low, wide, back, folds=3.0, fold=.02, hem=None, hug=.10, high=0.0, x=0.0):
	"""A cloak down the back: `wide` at its top and its foot, `back` how far behind; `hug` how its sides come round to the front"""
	def fn(u, v):
		s = (np.asarray(u, 'f8') - .5) * 2; v = np.asarray(v, 'f8'); w = wide[0] + (wide[1] - wide[0]) * v ** .75; y = back[0] + (back[1] - back[0]) * v ** .8; f = fold * (.25 + v) * np.cos(s * math.pi * folds + .4); e = hem(s) if hem else 0
		return np.stack([x + np.sin(s * 1.15) / math.sin(1.15) * w, y - hug * s ** 2 * (1 - v * .75) + f, top + high * s ** 2 * (1 - v) ** 3 + (low - top) * v + e * v ** 4], -1)
	return fn
