"""Where surfaces meet they run into one another, as flesh and cloth do: an arm out of a shoulder, a finger out of a hand. Each surface is moved to the
smooth union of itself and its neighbours (`meld`), so that both sides of a seam have one place and one way to face, in the mesh and in its paint.
A neighbour is a field: how far outside it a place is (less than nothing: inside)"""
import math
import numpy as np
from brush import curve, ease, span

def unit(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

def blob(at, r, axes=None):
	"""A round of muscle"""
	at, r = np.asarray(at, 'f8'), np.asarray(r, 'f8') * np.ones(3); A = np.eye(3) if axes is None else unit(np.asarray(axes, 'f8'))
	def field(p): q = (p - at) @ A.T; k = np.linalg.norm(q / r, axis=-1); return (k - 1) * np.linalg.norm(q, axis=-1) / np.maximum(k, 1e-6) - (k < 1e-3) * r.min()
	return field
def rope(points, radii):
	"""A muscle that runs along a line"""
	line = np.array(points, 'f8'); line = curve(line, 5) if len(line) > 2 else line; R = np.interp(np.linspace(0, 1, len(line)), np.linspace(0, 1, len(radii)), radii)
	def field(p):
		best = np.full(p.shape[:-1], 1e9)
		for a, b, r, s in zip(line[:-1], line[1:], R[:-1], R[1:]): d = b - a; t = np.clip(((p - a) @ d) / max(d @ d, 1e-12), 0, 1); best = np.minimum(best, np.linalg.norm(p - a - t[..., None] * d, axis=-1) - (r + (s - r) * t))
		return best
	return field
def even(field):
	"""The same on both sides of the body"""
	def f(p): q = np.array(p); q[..., 0] = np.abs(q[..., 0]); return field(q)
	return f
def grown(field, by): return lambda p: field(p) - by

def slope(field, p, e=1e-3):
	g = np.stack([field(p + np.eye(3)[i] * e) - field(p - np.eye(3)[i] * e) for i in range(3)], -1) / (2 * e); l = np.linalg.norm(g, axis=-1); return field(p) / np.maximum(l, .35), g / np.maximum(l, 1e-6)[..., None]

def lattice(D, loop=False):
	"""A grid of values read smoothly between its points"""
	h, w = D.shape[:2]
	def weights(t): return (-.5 * t + t * t - .5 * t ** 3, 1 - 2.5 * t * t + 1.5 * t ** 3, .5 * t + 2 * t * t - 1.5 * t ** 3, -.5 * t * t + .5 * t ** 3)
	E = np.concatenate([2 * D[:1] - D[1:2], D, 2 * D[-1:] - D[-2:-1]], 0); E = np.concatenate([E[:, -2:-1], E, E[:, 1:2]], 1) if loop else np.concatenate([2 * E[:, :1] - E[:, 1:2], E, 2 * E[:, -1:] - E[:, -2:-1]], 1)
	def read(u, v):
		x, y = np.clip(np.asarray(u, 'f8'), 0, 1) * (w - 1), np.clip(np.asarray(v, 'f8'), 0, 1) * (h - 1); i, j = np.minimum(x.astype(int), w - 2), np.minimum(y.astype(int), h - 2); a, b = weights(x - i), weights(y - j); out = 0
		for m in range(4):
			for n in range(4): k = b[m] * a[n]; out = out + E[j + m, i + n] * (k[..., None] if D.ndim == 3 else k)
		return out
	return read

def meld(fn, normals, joins=(), swells=(), loop=False, grid=(41, 49), rounds=4):
	"""`fn` run into its neighbours: `joins` (field, how wide the join is) go under one another where they cross; `swells` lie under the surface
	and push it out. `normals(fn, u, v)`: the way it faces"""
	if not joins and not swells: return fn
	U, V = np.meshgrid(np.linspace(0, 1, grid[0]), np.linspace(0, 1, grid[1])); P = np.asarray(fn(U, V), 'f8'); N = normals(fn, U, V); p = P.copy(); under = np.zeros(U.shape)
	for _ in range(rounds):
		s = ((p - P) * N).sum(-1); g = N.copy()
		for field, k in swells: d, n = slope(field, p); h = np.maximum(k - np.abs(s - d), 0) / k; t = np.where(s < d, h * .5, 1 - h * .5); s = np.minimum(s, d) - h * h * k * .25; g = g * (1 - t)[..., None] + n * t[..., None]
		for field, k in joins:
			# (inside the other it falls back to its own way little by little, and so lies under it)
			d, n = slope(field, p); h = np.maximum(k - np.abs(s - d), 0) / k; s = s - h * h * k * .25; t = h * .5; g = g * (1 - t)[..., None] + n * t[..., None]
		p = p - unit(g) * np.clip(s, -.12, .12)[..., None] * .85
	for field, k in joins: under = np.maximum(under, span(-slope(field, p)[0], .002, .010))
	D = p - P
	for _ in range(5): E = np.pad(D, ((1, 1), (1, 1), (0, 0)), mode='edge'); E[:, 0], E[:, -1] = (E[:, -3], E[:, 2]) if loop else (E[:, 0], E[:, -1]); D = D * .5 + (E[:-2, 1:-1] + E[2:, 1:-1] + E[1:-1, :-2] + E[1:-1, 2:]) * .125
	if not loop and np.abs(P[:, (0, -1), 0]).max() < 1e-6: D[:, (0, -1), 0] = 0
	D = lattice(D, loop); H = lattice(under, loop); was = getattr(fn, 'hidden', None)
	def out(u, v): return np.asarray(fn(u, v), 'f8') + D(u, v)
	out.hidden = (lambda u, v: np.maximum(H(u, v), was(u, v))) if was else H; out.loop = loop; return out

# ---- the fields of the shapes there are
def tube_field(line, at, way, fr, side, table, rows, square=2.0):
	"""`line`: the points of a tube, with where along it each is and its axes"""
	p_ = 2.0 if square == 2 else square
	def field(p):
		best = np.full(p.shape[:-1], 1e9); T = np.zeros_like(best); over = np.zeros_like(best)
		for i in range(len(line) - 1):
			a, b = line[i], line[i + 1]; d = b - a; l = max(d @ d, 1e-12); t = ((p - a) @ d) / l; k = np.clip(t, 0, 1); r = np.linalg.norm(p - a - k[..., None] * d, axis=-1); near = r < best
			best = np.where(near, r, best); T = np.where(near, at[i] + (at[i + 1] - at[i]) * k, T); o = np.where(i == 0, np.maximum(-t, 0), 0) + np.where(i == len(line) - 2, np.maximum(t - 1, 0), 0); over = np.where(near, o * math.sqrt(l), over)
		get = lambda a: np.stack([np.interp(T, at, a[:, i]) for i in range(3)], -1); q = p - get(line); y, x = (q * get(fr)).sum(-1), (q * get(side)).sum(-1); a, b = rows(table, T); a, b = np.maximum(a, 1e-4), np.maximum(b, 1e-4); rho = np.hypot(x, y); k = (np.abs(x / a) ** p_ + np.abs(y / b) ** p_) ** (1 / p_); d = np.where(k > 1e-4, rho - rho / np.maximum(k, 1e-4), -np.minimum(a, b)); return np.where(over > 1e-6, np.hypot(np.maximum(d, 0), over) + np.minimum(d, 0) * 0, d)
	return field
def trunk_field(table, rows, power=2.3):
	t = sorted(table); lo, hi = t[0][0], t[-1][0]
	def field(p):
		z = np.clip(p[..., 2], lo, hi); w, f, b, cy = rows(t, z); y = p[..., 1] - cy; x = np.abs(p[..., 0]); e = np.where(y < 0, f, b); k = ((x / w) ** power + (np.abs(y) / e) ** power) ** (1 / power); rho = np.hypot(x, y); d = np.where(k > 1e-4, rho - rho / np.maximum(k, 1e-4), -np.minimum(w, e)); o = np.abs(p[..., 2] - z); return np.where(o > 0, np.hypot(np.maximum(d, 0), o), d)
	return field

def swollen(raw, table, rows, swells, many=(49, 97)):
	"""A trunk with its muscles under it: at each height, out from the middle line to the skin of them all together. Gives the surface and its field"""
	base, lo, hi = raw.field, *raw.span
	def field(p):
		s = base(p)
		for g, k in swells: d = g(p); h = np.maximum(k - np.abs(s - d), 0) / k; s = np.minimum(s, d) - h * h * k * .25
		return s
	U, V = np.meshgrid(np.linspace(0, 1, many[0]), np.linspace(0, 1, many[1])); P = np.asarray(raw(U, V), 'f8'); mid = np.zeros_like(P); mid[..., 1] = rows(sorted(table), P[..., 2])[3]; mid[..., 2] = P[..., 2]; r0 = np.linalg.norm(P - mid, axis=-1); d = (P - mid) / np.maximum(r0, 1e-6)[..., None]; a, b = r0 * .9, r0 + .16
	# (from outside in: the first place that is inside)
	R = r0.copy(); found = np.zeros(R.shape, bool)
	for t in np.linspace(1, 0, 33): r = a + (b - a) * t; now = (field(mid + d * r[..., None]) < 0) & ~found; R = np.where(now, r, R); found |= now
	step = (b - a) / 32; lo_, hi_ = R, R + step
	for _ in range(12): m = (lo_ + hi_) / 2; s = field(mid + d * m[..., None]) < 0; lo_, hi_ = np.where(s, m, lo_), np.where(s, hi_, m)
	R = np.where(found, lo_, r0)
	for _ in range(3): E = np.pad(R, 1, mode='edge'); R = R * .5 + (E[:-2, 1:-1] + E[2:, 1:-1] + E[1:-1, :-2] + E[1:-1, 2:]) * .125
	Q = mid + d * R[..., None]; Q[:, (0, -1), 0] = 0; L = lattice(Q)
	def fn(u, v): u = np.asarray(u, 'f8'); p = L(u, v); p[..., 0] = np.where((u <= 1e-6) | (u >= 1 - 1e-6), 0, np.maximum(p[..., 0], 0)); return p
	fn.span = raw.span; fn.field = field; return fn

def clear(fn, fields, grid=(33, 41), way=None):
	"""Cloth that lies over what is under it: moved out to `gap` off each (field, gap). `way`: which way it gives (or away from it)"""
	if not fields: return fn
	U, V = np.meshgrid(np.linspace(0, 1, grid[0]), np.linspace(0, 1, grid[1])); P = np.asarray(fn(U, V), 'f8'); p = P.copy()
	for _ in range(6):
		for f, gap in fields: d, n = slope(f, p); n = n if way is None else np.broadcast_to(np.asarray(way, 'f8'), n.shape); p = p + n * (np.log1p(np.exp(np.clip((gap - d) / .006, -30, 30))) * .006)[..., None] * .7
	D = p - P
	for _ in range(2): E = np.pad(D, ((1, 1), (1, 1), (0, 0)), mode='edge'); D = D * .5 + (E[:-2, 1:-1] + E[2:, 1:-1] + E[1:-1, :-2] + E[1:-1, 2:]) * .125
	L = lattice(D); return lambda u, v: np.asarray(fn(u, v), 'f8') + L(u, v)
