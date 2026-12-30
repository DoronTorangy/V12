"""The wardrobe: a body and what is worn on it, each piece a simple surface cut from the shapes of `form.py` and painted with a people's own stuffs
(`Pal`). A unit is a `Kin` and the calls that dress it"""
import math
import numpy as np
from rig import Rig
from model import Model, other, unit
from brush import curve
from form import *
from stuff import *
from face import Head, add_head, draw
from meld import blob, clear, even, grown, rope, slope, swollen

# (each unit is said twice: once to learn how big its parts are, so that each can run into the others, once for good)
KNOWN, STATE = {}, dict(dry=False)
def said_twice(make): STATE['dry'] = True; make(); STATE['dry'] = False; return make()

class Pal:
	"""A people's stuffs. `base(c, on)`: what their plates are made of; `hem(c, x, w)`: the pattern along their borders (`x` metres along it, `w` -1 to 1 across)"""
	def __init__(self, base, trim, trimdark, cloth_, ink, hide, gem, hem, edge=.013, much=1.0): self.base, self.trim, self.trimdark, self.cloth, self.ink, self.hide, self.gem, self.hem, self.edge, self.much = base, trim, trimdark, cloth_, ink, hide, gem, hem, edge, much
	def plated(self, sides='lrb', wide=None, ribs=None, stones=(), rivets=0, more=None, high=.005):
		"""A plate with its border: `stones` (x, y in shares of the card, how big), `rivets` along its foot"""
		def paint(c):
			self.base(c, None); c.flat()
			if ribs: ribs(c); c.flat()
			if more: more(c); c.flat()
			if sides: border(c, sides, wide or self.edge, self.trim, self.much, high=high)
			for x, y, r in stones: gem(c, (x - .5) * c.wide, y * c.tall, r, r * 1.1, self.gem, self.trim, r * .36)
			if rivets: studs(c, [(c.wide * (k - .5), c.tall - (wide or self.edge) * .5) for k in np.linspace(.06, .94, rivets)], (wide or self.edge) * .32, np.minimum(rgb(self.trim) * 1.25 + .08, 1), self.much)
		return paint
	def border_(self, along=None):
		"""The hem of a cloth, all pattern"""
		def paint(c):
			c.flat(); tall = c.tall > c.wide; x = c.v * c.tall if tall else c.u * c.wide; w = (c.u if tall else c.v) * 2 - 1; self.hem(c, x, w)
		return paint
	def cloth_(self, colour=None, folds=4, deep=.85, more=None, gather=None, weave=.25, shade=.6):
		def paint(c):
			b = colour or self.cloth; cloth(c, b, weave=weave, shade=shade)
			if folds: drape(c, b, folds, deep=deep, gather=gather)
			c.flat()
			if more: more(c)
		return paint
	def hide_(self, colour=None, more=None):
		def paint(c):
			leather(c, colour or self.hide); c.flat()
			if more: more(c)
		return paint

TEAM = '#b8b8b8'
FALL = np.interp(np.linspace(0, 1, 60), (0, .10, .25, .45, .65, .85, 1), (0, .20, .44, .66, .80, .91, 1.0)); FALL = np.convolve(np.pad(FALL, 6, mode='edge'), np.ones(13) / 13, 'valid'); FALL = (FALL - FALL[0]) / (FALL[-1] - FALL[0])
def LINING(c): leather(c, '#3a3138')
def knuckles(c, colour='#000000', wide=.005):
	"""The cords on the back of a hand, and the hollows between its knuckles"""
	if getattr(c, 'finger', False): return
	c.flat()
	for a in (-.105, -.035, .035, .10): c.lay(1.0, np.exp(-((c.u - .5 - a) / .014) ** 2) * span(c.v, .30, .55) * .16); c.lay((.46, .34, .44), np.exp(-((c.u - .535 - a) / .012) ** 2) * span(c.v, .45, .85) * .45, 'times')
def patch(c, *spots):
	"""Soft rounds of light and shade: (colour, x, y in shares of the card, half as wide, half as high, how strong)"""
	for a, x, y, rx, ry, p in spots: c.lay(a, bump(c.u, c.v, x, y, rx, ry) * p)
def creases(c, at, colour, wide=.016, deep=.6, slant=.02):
	"""The folds of a sleeve or a trouser leg, across it"""
	for i, k in enumerate(at): s = slant * (1 if i % 2 else -1); fold(c, [(0, k + s), (.3, k - s), (.7, k + s * .8), (1, k)], wide, deep, colour)

# how much heavier than life they are built: read from far above, a limb has to be a limb
BULK, HANDS, FEET = 1.13, 1.15, 1.14

class Kin:
	def __init__(self, name, wide=1.0, deep=1.0, woman=False, waist=1.0, chest=1.0, hips=1.0, belly=0.0, neck=1.0, size=1024, lengths=None, **rig):
		"""`lengths`: how long the parts of the trunk are, where they are not a grown person's (`waist`, `belly`, `chest` and `neck` alone are how thick)"""
		bulk = rig.pop('bulk', 1.0); self.bulk, wide, deep = 1 + (BULK - 1) * bulk, wide * (1 + .07 * bulk), deep * (1 + .15 * bulk)
		plain = dict(ankle=.10, shin=.385, thigh=.39, hipwide=.115, waist=.12, belly=.17, chest=.30, neck=.03, head=.262, shoulder=.245, collar=.09, upper=.29, fore=.265, hand=.155, foot=.21, toe=.08, arm=50) if not woman else dict(ankle=.10, shin=.39, thigh=.395, hipwide=.108, waist=.12, belly=.16, chest=.275, neck=.045, head=.255, shoulder=.205, collar=.08, upper=.275, fore=.25, hand=.138, foot=.19, toe=.07, arm=52)
		self.rig = r = Rig(**{**plain, **rig, **(lengths or {})}); self.m = Model(name, r, size); self.rows = body_rows(r, wide, deep, waist, chest, hips, belly, woman, neck); self.torso = trunk(self.rows); self.lo, self.hi = self.torso.span; self.woman, self.wide, self.deep = woman, wide, deep
		self.hp, self.sp, self.ch, self.nk = (r[k].z for k in ('hips', 'spine', 'chest', 'neck')); self.yn = self.rows[-1][4]; self.sh = V(*r['upperarm.l']); self.k = (self.nk - self.hp) / .59; self.m.dry = STATE['dry']; self.known = KNOWN.setdefault(name, {}) if STATE['dry'] else KNOWN.get(name, {}); self.muscles(woman, wide, deep)
	def note(self, key, field, big=1.0):
		if self.m.dry and big >= self.known.get(key + ' big', 0): self.known[key], self.known[key + ' big'] = field, big
	def joins(self, *keys): return [(self.known[k], w) for k, w in keys if k in self.known]
	def muscles(self, woman, wide, deep, much=1.0):
		"""What lies under the skin and gives the trunk its shape: said once, worn by all that covers it"""
		x, y, z = self.sh; r = self.rig; y1, y0 = r['chest'].y, r['hips'].y; ch, hp, nk = self.ch, self.hp, self.nk; t = (.034 if woman else .044) * (x / (.205 if woman else .245)) ** .7
		self.swell = [(rope([(.012, self.yn + .020, nk - .016), (x * .52, self.yn + .016, nk - .042), (x * .97, y + .004, z - .006)], [t * .90, t, t * .85]), .075)]
		if woman: self.swell += [(blob((.066 * wide, y1 - .088 * deep, ch + .088), (.060 * wide, .048, .056)), .05), (blob((.080 * wide, y0 + .070 * deep, hp - .05), (.090 * wide, .072, .095)), .06)]
		else: self.swell += [(blob((.088 * wide, y1 - .094 * deep, ch + .135), (.092 * wide, .040, .062)), .06), (blob((.115 * wide, y1 + .070 * deep, ch + .10), (.090 * wide, .060, .125)), .06), (blob((.074 * wide, y0 + .070 * deep, hp - .05), (.085 * wide, .068, .090)), .06)]
		raw = self.torso; self.torso = swollen(raw, self.rows, rows, [(even(f), k) for f, k in self.swell])
	def at(self, z): return (self.hi - z) / (self.hi - self.lo)
	def round_(self, z):
		"""Half as wide, to the front, to the back, at a height"""
		y = float(rows(sorted(self.rows), np.array(z))[3]); v = self.at(z); q = self.torso(np.array([0, .5, 1.]), np.array([v, v, v])); return float(q[1, 0]), float(y - q[0, 1]), float(q[2, 1] - y), y

	# ---- the trunk and what lies close on it
	def trunk(self, paint, fine=.8, v=(0, 1), lines=(0, .06, .12, .18, .25, .33, .42, .52, .62, .72, .81, .90, 1)): self.note('trunk', even(self.torso.field), 1); self.m.surf(self.m.meld(part_of(self.torso, v=v), self.joins(('arm', .085), ('leg', .06), ('head', .045)), off=(0, 0, None)), 9, list(lines), paint, TORSO, mirror=True, fine=fine, off=(0, 0, None))
	def over(self, top, bot, by, paint, us=10, vs=6, fine=1.3, rim=.012, rims='tb', bones=TORSO, share=None, u=(0, 1), team=False, both=False, inside=None, part='body'):
		"""A shell over the trunk from height `top` to `bot` (numbers, or heights by the turn: 0 the front, 1 the back), `by` metres off it"""
		f = lambda h: (lambda u: self.at(h(u))) if callable(h) else self.at(h); s = out_from(part_of(self.torso, u, (f(top), f(bot))), by); s = clear(s, [(f, .014) for f, _ in self.joins(('arm', 0))]) if both else self.m.meld(s, self.joins(('arm', .05)), off=(0, 0, None), grid=(33, 25)); self.m.surf(s, us, vs, paint, bones, mirror=True, fine=fine, off=(0, 0, None), rim=rim, rims=rims, share=share, team=team, both=both, inside=inside, part=part); return s
	def belt(self, paint, z=None, high=.07, by=.022, fine=1.4, rim=.012): z = self.hp + .05 if z is None else z; by = max(by, .028); return self.over(z + high / 2, z - high / 2, by, paint, 7, 1, fine, rim, 'tb', ('hips',))

	# ---- cloth that hangs
	def strings(self, name='skirt', top=None, low=.34, r=None, sides='fblr', stiff=.10, flare=1.4): top = self.hp + .05 if top is None else top; w, f, b, y = self.round_(self.hp + .03); self.hang = skirt_bones(self.rig, name, top, low, r or (w + .02, f + .03), sides, stiff, flare); return self.hang
	def flap(self, pal, turn, sweep, low, bones, paint=None, team=True, point=0.0, r=None, flare=1.38, folds=2.0, fold_=.014, narrow=1.0, fine=1.2, w=.10, foot=.92, hem=True, name=None, top=None, across=7, inside=None, wave=0.0, off=0.0, down=6, rip=0.0):
		"""A length of cloth from the belt, bordered in the pattern of their people. `rip`: how much of it is torn off its foot (with `hem` False)"""
		a, b, c, y = self.round_(self.hp + .03); f = skirt(self.rig, self.hp + .045 if top is None else top, low, r or (a + .018, max(b, c) + .018), flare, turn, sweep, folds, fold_, point, narrow, wave=wave, off=off); f = f if self.m.dry else clear(f, [(self.torso.field, .012 + off)] + [(g, .010 + off) for g, _ in self.joins(('leg', 0))] * (low < self.hp)); f = torn(f, rip, turn * 3) if rip else f; paint = paint or pal.cloth_(TEAM, 4); o = (0, 0, None); m = self.m
		if not hem: m.surf(f, across, down, paint, bones, both=True, team=team, fine=fine, share=name, off=o, inside=inside); return f
		m.surf(part_of(f, (w, 1 - w), (0, foot)), across, down, paint, bones, both=True, team=team, fine=fine, share=name, off=o, inside=inside)
		for p, q in ((0, w), (1 - w, 1)): m.surf(part_of(f, (p, q)), 1, down, pal.border_(), bones, both=True, fine=.7, share='hem side', off=o)
		m.surf(part_of(f, (w, 1 - w), (foot, 1)), across, 1, pal.border_(), bones, both=True, fine=.7, share='hem foot', off=o); return f
	def robe(self, pal, top, low, r1, paint, team=False, folds=5, fold_=.028, fine=1.2, foot=.93, across=15, down=9, name='robe', stiff=.12, open_=0.0, flare=1.0, y=0.0, hem=True, off=.012, r0=None, rip=0.0, till=1.0):
		"""A skirt all round, half of it its other half's mirror. `open_`: how far round it is open at the front (0 to 1); `till`: how far round it goes, for one that a cloak covers behind (1: closed)"""
		w, f, b, y0 = self.round_(top); w, f, b = r0 or (w + off, f + off, b + off); h = skirt_bones(self.rig, name, top, low, (w * .5 + r1[0] * .5, f * .5 + r1[1] * .5), 'fblr', stiff, 1.2)
		def side(k_):
			def fn(u, v):
				u, v = np.asarray(u, 'f8'), np.asarray(v, 'f8'); mid = np.sin(u * math.pi) ** 2; a = (open_ + (1 - open_) * u) * math.pi; k = np.interp(v, np.linspace(0, 1, 60), FALL ** flare)
				W, F, B = w + (r1[0] - w) * k, f + (r1[1] - f) * k, b + (r1[1] * 1.1 - b) * k; q = u + mid * (.055 * np.sin(u * 5 + 1.3 * k_) + .03 * k_); g = np.cos(q * math.pi * folds); e = fold_ * v ** .75 * (1.35 * np.sign(g) * np.abs(g) ** .8 * (1 + .45 * mid * np.sin(u * 7 + 2 * k_)) + .45 * np.cos(q * math.pi * folds * 2) * v)
				s_, c = np.sin(a), np.cos(a); return np.stack([s_ * (W + e), -np.where(c > 0, c * (F + e), c * (B + e)) + y0 + y * v, top + (low - top) * v + .016 * v ** 3 * mid * np.sin(u * 9 + 2.2 * k_)], -1)
			return fn
		bones = tuple(j for k in 'fblr' for j in h[k]) + ('hips',); m = self.m; tag = name + ' robe'
		laid = {k_: side(k_) if self.m.dry else clear(side(k_), [(self.torso.field, .011)] + [(g, .008) for g, _ in self.joins(('leg', 0))]) for k_ in (1, -1)}
		if rip: laid = {k_: torn(f, rip, 2 + k_) for k_, f in laid.items()}
		for k_, way in ((1, False), (-1, 'only')):
			fn = laid[k_]; m.surf(part_of(fn, (.07 if open_ else 0, till), (0, foot if hem else 1)), across, down, paint, bones, mirror=way, both=True, team=team, fine=fine, off=(0, y0, None), sharp=4.0, share=tag)
			if hem: m.surf(part_of(fn, (0, till), (foot, 1)), across, 1, pal.border_(), bones, mirror=way, both=True, fine=.8, off=(0, y0, None), sharp=4.0, share=tag + ' hem')
			if open_: m.surf(part_of(fn, (0, .07)), 1, down, pal.border_(), bones, mirror=way, both=True, fine=.8, off=(0, y0 + .02, None), sharp=4.0, share=tag + ' edge')
		def front(s, v): a = laid[1](np.abs(s), v); b = laid[-1](np.abs(s), v) * V(-1, 1, 1); return np.where((np.asarray(s) >= 0)[..., None], a, b)
		self.robed = front, bones, y0; return laid[1]
	def panel(self, pal, paint, wide=.17, v=(0, .93), by=.012, narrow=.8, team=True, fine=1.2, down=9, w=.12, back=False):
		"""A length of cloth that lies on the robe, down its front (or its back)"""
		f, bones, y0 = self.robed; o = (0, y0, None); m = self.m
		def g(u, q): q = np.asarray(q, 'f8'); s = (np.asarray(u, 'f8') * 2 - 1) * wide * (narrow + (1 - narrow) * q); s = np.where(s >= 0, 1 - s, -1 - s) if back else s; return f(s, v[0] + (v[1] - v[0]) * q)
		def lifted(u, q): p = g(u, q); n = p - V(0, y0, 0); n[..., 2] = 0; return p + unit(n) * by
		m.surf(part_of(lifted, (w, 1 - w), (0, .95)), 6, down, paint, bones, both=True, team=team, fine=fine, off=o, sharp=4.0)
		for a, b in ((0, w), (1 - w, 1)): m.surf(part_of(lifted, (a, b)), 1, down, pal.border_(), bones, both=True, fine=.7, share='hem side', off=o, sharp=4.0)
		m.surf(part_of(lifted, (w, 1 - w), (.95, 1)), 6, 1, pal.border_(), bones, both=True, fine=.7, share='hem foot', off=o, sharp=4.0)
	def wing(self, name, pts, chord, lead, trail, paint, inside=None, team=False, parent='chest', stiff=.10, fine=1.2, bulge=.03, down=10, share=None, across=7, thick=.05):
		"""A wing (each side): `pts` the line it hangs on, from its root, `chord` the way across it, `lead` and `trail` how far it reaches to either side of that line at even steps along it"""
		line = curve(np.array(pts, 'f8'), 10); step = np.concatenate([[0], np.linalg.norm(np.diff(line, axis=0), axis=1).cumsum()]); step /= step[-1]; get = lambda v: np.stack([np.interp(v, step, line[:, i]) for i in range(3)], -1); C = unit(np.array(chord, 'f8')); smooth_ = lambda t, v: np.interp(v, np.linspace(0, 1, len(curve([(q,) for q in t], 8))), curve([(q,) for q in t], 8)[:, 0]); W = unit(line[-1] - line[0]); O = unit(np.cross(C, W)); at = [tuple(get(t)) for t in np.linspace(0, 1, 5)]; bones = self.rig.chain(name + '.l', parent, at, stiff=stiff, thick=thick); self.rig.chain(name + '.r', parent, [(-x, y, z) for x, y, z in at], stiff=stiff, thick=thick)
		def fn(u, v): u, v = np.asarray(u, 'f8'), np.asarray(v, 'f8'); a, b = smooth_(lead, v), smooth_(trail, v); s = u * 2 - 1; return get(v) + C * (-a + (a + b) * u)[..., None] + O * (bulge * (1 - s ** 2) + .010 * np.cos(s * 9) * v)[..., None]
		self.m.surf(fn, across, down, paint, tuple(bones) + (parent,), mirror=True, both=True, inside=inside, team=team, fine=fine, share=share, off=tuple(get(.5) - O * .5), rim=.006, rims='lrb'); return fn
	def antennae(self, colour, tip, long=.62, out=.30, wide=.13, back=.0, high=.92):
		def paint(c): cloth(c, colour, weave=0, shade=.3); c.flat(); x = np.abs(c.u - .5) * 2; q = np.mod(c.v * 22 - x * .9, 1); c.lay(rgb(colour) * .35, np.exp(-((q - .5) / .16) ** 2) * span(x, .10, .3) * .9); c.lay(tip, span(c.v, .45, 1) * .7); c.lay(rgb(colour) * .5, np.exp(-(x / .10) ** 2) * .8); c.high = c.high + .003 * np.exp(-(x / .12) ** 2)
		self.lock([(.09, -.28, high), (.09 + out * .35, -.36, high + long * .45), (.09 + out * .9, -.26 + back * .5, high + long * .85), (.09 + out * 1.5, -.06 + back, high + long)], wide, paint, share='antenna', flat=.22, sides=7, lines=8, fine=1.4, tip=.25)
	def tail(self, name, parent, pts, wide, paint, stiff=.06, team=False, both=True, front=(0, -1, 0), curl=.012, fine=1.0, down=8, share=None, hem=None, heads=False, tip=1.15, mirror=False, thick=.02, drop=.9, rip=0.0, across=4):
		"""A loose length of cloth that swings by itself: the end of a sash, a scarf, a ribbon. `pts` its line (`heads`: in heads, about the head)"""
		q = [self.H(*p) for p in pts] if heads else pts; q = curve(q, 4)[::2] if len(q) > 2 else np.array(q, 'f8'); n = 4; at = curve(q, 8) if len(q) > 2 else q; step = np.concatenate([[0], np.linalg.norm(np.diff(at, axis=0), axis=1).cumsum()]); step /= step[-1]; get = lambda v: np.stack([np.interp(v, step, at[:, i]) for i in range(3)], -1); bones = self.rig.chain(name, parent, [tuple(get(t)) for t in np.linspace(0, 1, n + 1)], stiff=stiff, thick=thick, hang=float(drop > 0), drop=drop); F = np.asarray(front, 'f8')
		if mirror: self.rig.chain(other(name), other(parent), [tuple(get(t) * V(-1, 1, 1)) for t in np.linspace(0, 1, n + 1)], stiff=stiff, thick=thick, hang=float(drop > 0), drop=drop)
		def fn(u, v):
			s = np.asarray(u, 'f8') * 2 - 1; v = np.asarray(v, 'f8'); w = unit(get(np.clip(v + .02, 0, 1)) - get(np.clip(v - .02, 0, 1))); A = unit(np.cross(w, F)); O = np.cross(A, w); k = wide * (.62 + (tip - .62) * v ** .7) / 2; return get(v) + A * (s * k)[..., None] + O * (curl * np.sin(s * 3.2 + v * 5) * (.4 + v))[..., None]
		if rip: fn = torn(fn, rip, len(self.rig.chains))
		foot = .92 if hem else 1; self.m.surf(part_of(fn, v=(0, foot)), across, down, paint, tuple(bones) + (parent,), mirror=mirror, both=both, team=team, fine=fine, share=share)
		if hem: self.m.surf(part_of(fn, v=(foot, 1)), 4, 1, hem.border_(), tuple(bones) + (parent,), mirror=mirror, both=both, fine=.7, share='tail hem')
		return fn
	def cape(self, pal, low, wide=(.205, .40), back=(.125, .30), paint=None, top=None, team=True, folds=3, fold_=.022, hug=.12, high=.05, hem=None, e=.075, inside=None, foot=.94, many=5, stiff=.055, fine=1.0, down=9, bones=None, trimmed=True, across=6, rip=0.0, whole=False):
		"""`whole` (untrimmed): drawn in one piece, not as a half and its mirror: what is painted on it is there once"""
		top = self.nk - .035 if top is None else top; bones = bones or cape_bones(self.rig, top, low + .02, back, many=many, stiff=stiff); fn = cape(top, low, wide, back, folds, fold_, hug=hug, high=high, hem=hem); fn = fn if self.m.dry else clear(fn, [(self.torso.field, .046)], way=(0, 1, 0)); fn = torn(fn, rip, 4) if rip else fn; m = self.m; b = tuple(bones) + ('chest',); o = (0, -.4, None); paint = paint or pal.cloth_(TEAM, 4, .95, gather=0.0); inside = inside or pal.cloth_(pal.ink, 3)
		if not trimmed and whole: m.surf(fn, across * 2 + 2, down, paint, b, both=True, team=team, fine=fine, off=o, inside=inside); return fn
		if not trimmed: m.surf(part_of(fn, (.5, 1)), across + 1, down, paint, b, mirror=True, both=True, team=team, fine=fine, off=o, inside=inside); return fn
		m.surf(part_of(fn, (.5, 1 - e), (0, foot)), across, down, paint, b, mirror=True, both=True, team=team, fine=fine, off=o, inside=inside)
		m.surf(part_of(fn, (1 - e, 1)), 1, down, pal.border_(), b, mirror=True, both=True, fine=.8, share='hem side', off=o); m.surf(part_of(fn, (.5, 1 - e), (foot, 1)), across, 1, pal.border_(), b, mirror=True, both=True, fine=.8, share='hem foot', off=o); return fn

	# ---- arms and legs (each said for the left, mirrored)
	def arm(self, paint, size=1.0, v=(0, 1), fine=1.0, slim=1.0, bulge=1.0, by=0.0, lines=11, bones=None):
		size = size * self.bulk
		if v[0] == 0 and self.known.get('arm big', 0) > size + by * 10 + .04: v = (.16, v[1])
		whole = arm_fn(self.rig, size, slim, bulge=bulge); self.note('arm', grown(whole.field, by) if by else whole.field, size + by * 10); f = part_of(whole, v=v); f = out_from(f, by) if by else f; f = self.m.meld(f, (self.joins(('trunk', .085)) if v[0] < .2 else []) + (self.joins(('hand', .035)) if v[1] > .95 else []), loop=True); self.m.surf(f, 10, lines, paint, bones or arm(), mirror=True, fine=fine, rim=0 if v[1] > .95 else .009, rims='b')
	def cuff(self, paint, v=(.55, .97), size=1.0, slim=1.0, bulge=1.0, by=.010, flare=.016, end=.006, fine=1.4, rim=.010, lines=5, bones=None, team=False, rims='tb'):
		size = size * self.bulk
		self.m.surf(out_from(part_of(arm_fn(self.rig, size, slim, bulge=bulge), v=v), lambda u, w: by + flare * ease(1 - w / .3) + end * ease((w - .75) / .25)), 10, lines, paint, bones or arm()[2:4], mirror=True, fine=fine, rim=rim, rims=rims, team=team)
	def sleeve(self, paint, end=.19, start=.085, v=1.0, sag=.05, fine=1.0, team=False, inside=None, pal=None, by=.02):
		"""A wide sleeve that hangs open at the wrist"""
		r = self.rig; a, b, c = (V(*r[n + '.l']) for n in ('upperarm', 'lowerarm', 'hand')); q = c + (c - b) * (v - 1); d = V(0, 0, -sag); f = tube([a - (b - a) * .15, a + (b - a) * .35, b + d * .3, q + d * .55], [(0, .002, .002), (.03, start * .62, start * .66), (.13, start, start), (.5, start * 1.05, start * 1.15), (.8, end * .72, end * .85), (1, end * .78, end)], front=(0, 0, 1)); m = self.m
		h = {}
		for s, x in (('.l', 1), ('.r', -1)): p0 = V(q[0] * x, q[1], q[2]) + d; h[s] = r.chain('cuff' + s, 'lowerarm' + s, [tuple(p0 + V(-x * .02, .02, -.02)), tuple(p0 + V(-x * .02, .03, -end * .45)), tuple(p0 + V(-x * .02, .04, -end * .95))], stiff=.09, thick=.02, hang=1.0, drop=1.0)
		self.note('arm', f.field, 1.0); f = self.m.meld(f, self.joins(('trunk', .07)), loop=True); names = h['.l']; A, B = b + (c - b) * .1, q
		def bones(p):
			t = np.clip(((p - A) @ (B - A)) / ((B - A) @ (B - A)), 0, 1); low = np.clip((A[2] + (B[2] - A[2]) * t - p[:, 2]) / (end * .95), 0, 1); k = span(t, .45, 1) * span(low, .02, .75) * .9; up = np.clip(((p - a) @ (b - a)) / ((b - a) @ (b - a)), -.3, 1.3); e = span(up, .75, 1.15); s0 = 1 - span(up, -.15, .30)
			return {names[0]: k * .55, names[1]: k * .45, 'lowerarm.l': (1 - k) * e, 'upperarm.l': (1 - k) * (1 - e) * (1 - s0), 'shoulder.l': (1 - k) * (1 - e) * s0}
		m.surf(part_of(f, v=(0, .92 if pal else 1)), 11, 9, paint, bones, mirror=True, fine=fine, team=team, both=True, inside=inside)
		if pal: m.surf(part_of(f, v=(.92, 1)), 11, 1, pal.border_(), bones, mirror=True, fine=1, both=True)
		return f
	def leg(self, paint, size=1.0, v=(0, 1), baggy=0.0, slim=1.0, fine=.8, lines=10): size = size * self.bulk; whole = leg_fn(self.rig, size, slim, baggy); self.note('leg', whole.field, size); self.m.surf(self.m.meld(part_of(whole, v=v), (self.joins(('trunk', .07)) if v[0] < .2 else []) + (self.joins(('foot', .05)) if v[1] > .9 else []), loop=True), 9, lines, paint, leg(), mirror=True, fine=fine)
	def greave(self, paint, v=(.55, 1.0), size=1.0, slim=1.0, baggy=0.0, by=.014, top=.014, foot=.010, fine=1.3, rim=.012, lines=7, rims='tb', bones=('lowerleg.l',)): size = size * self.bulk; self.m.surf(self.m.meld(out_from(part_of(leg_fn(self.rig, size, slim, baggy), v=v), lambda u, w: by + top * ease(1 - w / .3) + foot * ease((w - .8) / .2)), self.joins(('foot', .045)) if v[1] > .9 else [], loop=True), 10, lines, paint, bones, mirror=True, fine=fine, rim=rim, rims=rims)
	def foot(self, paint, size=1.08, long=1.0, high=1.0, point=0.0, fine=1.0): size = size * (1 + (FEET - 1) * (self.bulk - 1) / (BULK - 1)); f = foot_fn(self.rig, size, long, high, point); self.note('foot', f.field, 1); self.m.surf(self.m.meld(f, self.joins(('leg', .06)), loop=True, off=None), 10, [0, .05, .15, .3, .45, .6, .75, .9, 1], paint, ('foot.l', 'toes.l'), mirror=True, fine=fine, off=(self.rig['foot.l'].x, None, .03))
	def fist(self, paint, size=1.0, thumb=None, **more): P = fist(self.m, paint, size * (1 + (HANDS - 1) * (self.bulk - 1) / (BULK - 1)), thumb=thumb, wrist=self.known.get('arm'), **more); self.note('hand', self.m.palm, 1); return P
	def knee(self, paint, wide=.15, high=.085, out=.115, fine=1.2, share=None):
		k = self.rig['lowerleg.l']; self.m.surf(plate([(k.x, k.y - out * .62, k.z + high), (k.x, k.y - out, k.z + .010), (k.x, k.y - out * .70, k.z - high)], [(0, -1, .5), (0, -1, 0), (0, -1, -.5)], (wide * .67, wide, wide * .67), (.035, .05, .035), low=lambda s: 1 - .15 * s ** 2, high=lambda s: .12 * s ** 2), 6, 4, paint, ('upperleg.l', 'lowerleg.l'), mirror=True, fine=fine, rim=.012, off=tuple(k), share=share)
	def hip(self, paint, turn, long, wide, low=None, by=.050, share=None, fine=1.2, lines=4, bones=None, top=None, team=False, narrow=.72):
		"""A plate that hangs from the belt over the thigh"""
		w, f, b, y = self.round_(self.hp + .03); d = V(math.sin(turn), -math.cos(turn), 0); o = V(0, y, self.hp + .05 if top is None else top) + d * V(w + .012, max(f, b) + .015, 0); fn = plate([tuple(o + d * .012), tuple(o + d * by - V(0, 0, long * .5)), tuple(o + d * by * 1.2 - V(0, 0, long))], tuple(d + V(0, 0, .15)), (wide * narrow, wide * 1.1, wide * 1.12), (.022, .034, .034), low=low, lift=lambda s, v: .012 * span(v, .8, 1) + .007 * np.exp(-(s / .16) ** 2)); self.m.surf(fn, 9, lines, paint, bones or (lambda p: {'hips': .55, 'upperleg.l': .45}), mirror=True, fine=fine, share=share, rim=.012, rims='lrb', off=(0, 0, None), team=team)
	def shoulder(self, paint, size=1.0, out=1.0, up=1.0, low=None, long=1.0, fine=1.8, vs=8, us=14, share=None, lift=None, rim=.016, wide=None, team=False, one=None, inside=LINING):
		"""The great plate of a shoulder. `one`: on that side alone"""
		x, y, z = self.sh; k = size; fn = plate([(x - .105 * k, y, z + .100 * k * up), (x + .01, y, z + .145 * k * up), (x + .105 * k * out, y, z + .080 * k), (x + .145 * k * out, y, z - .045 * k * long)], [(-.35, 0, 1), (.25, 0, 1), (1, 0, .55), (1, 0, .05)], tuple(w * k for w in (wide or (.15, .25, .285, .25))), (.045 * k, .085 * k, .110 * k, .100 * k), low=low, high=lambda s: .05 * s ** 2, lift=lift or (lambda s, v: k * (.016 * span(v, .80, 1) + .012 * np.exp(-(s / .16) ** 2) * span(v, 0, .35) * (1 - .5 * span(v, .7, 1)) + .010 * span(np.abs(s), .80, 1))))
		self.m.surf(fn, us, vs, paint, lambda p: {'shoulder.l': .5, 'upperarm.l': .5}, mirror={None: True, 'l': False, 'r': 'only'}[one], fine=fine, rim=rim, off=(x, y, z - .1), share=share, team=team, both=True, inside=inside); return fn
	def lame(self, paint, drop=0.0, size=1.0, wide=.205, long=.21, low=None, share=None, fine=1.1, team=False):
		"""A smaller plate below it, on the arm"""
		x, y, z = self.sh; k = size; fn = plate([(x + .055 * k, y, z + .06 - drop), (x + .118 * k + drop * .3, y, z + .06 - drop - long * .43), (x + .150 * k + drop * .5, y, z + .06 - drop - long)], [(1, 0, .6), (1, 0, .2), (1, 0, .1)], (wide * k, wide * 1.06 * k, wide * k), (.08 * k, .09 * k, .085 * k), low=low, lift=lambda s, v: k * (.010 * span(v, .75, 1) + .006 * np.exp(-(s / .16) ** 2))); self.m.surf(fn, 10, 4, paint, lambda p: {'shoulder.l': .12, 'upperarm.l': .88}, mirror=True, fine=fine, share=share, rim=.010, rims='lrb', off=(x, y, z - .1), team=team, both=True, inside=LINING)
	def collar(self, paint, r=.112, low=.050, high=.045, wide=1.0, fine=1.2, flare=0.0, both=False, inside=None, vs=2, dip=0.0, us=7):
		y = self.yn; g = trunk([(self.nk - low, .150 * wide, .108, .135, y + .004), (self.nk - .010, r, .098, .108, y), (self.nk + high, r + flare, r + flare, r + flare, y)])
		def fn(u, v): p = np.array(g(u, v)); u, v = np.asarray(u, 'f8'), np.asarray(v, 'f8'); p[..., 2] -= dip * (1 - u) ** 2 * (1 - v) ** 1.5; return p
		self.m.surf(fn, us, vs, paint, ('chest', 'neck'), mirror=True, fine=fine, off=(0, y, None), rim=.012, rims='t', both=both, inside=inside)

	# ---- the head
	def head(self, drawn=None, size=.250, lift=.028, fine=2.6, **shape): self.hd = Head((0, self.rig['head'].y - .004, self.nk + lift + (.012 if self.woman else 0)), size, woman=self.woman, **shape); self.note('head', self.hd.field, 1); was = len(self.m.cards); add_head(self.m, self.hd, (lambda c: draw(c, self.hd, **drawn)) if not callable(drawn) else (lambda c: drawn(c, self.hd)), ('head', 'neck'), fine); [c.update(plain=True) for c in self.m.cards[was:]]; return self.hd
	def cap(self, paint, low, by=.085, top=1.02, us=(0, .08, .15, .19, .235, .32, .42, .52, .62, .72, .81, .90, 1), vs=(0, .08, .18, .30, .43, .57, .71, .85, 1), fine=1.6, rim=.012, rims='b', bones='head', both=False, inside=None, team=False, back=0.0, lift=0.0, hug=0.0, part='body'):
		"""A helm, a hat or the hair close on the head: `low` its foot by the turn: ((turn, height), …)"""
		t = np.array(low, 'f8'); fn = round_head(self.hd, by, lambda a: np.interp(a, t[:, 0], t[:, 1]), top, back=back, lift=lift, hug=hug); self.m.surf(fn, list(us), list(vs), paint, bones, mirror=True, fine=fine, off=(0, self.hd.at.y, None), rim=rim, rims=rims, both=both, inside=inside, team=team, part=part); return fn
	def H(self, x, y, z): """A place about the head, in heads: to its left, to its back, up from the chin"""; h = self.hd; return (h.at.x + x * h.h, h.at.y + y * h.h, h.at.z + z * h.h)
	def lock(self, pts, wide, paint, bones='head', mirror=True, share='lock', flat=.5, sides=6, lines=6, front=(0, -1, 0), fine=.8, tip=.05, part='body'):
		"""A lock of hair (a horn, a feather): points in heads"""
		self.m.surf(lock([self.H(*p) for p in pts], wide * self.hd.h, flat, front, tip), sides, lines, paint, bones, mirror=mirror, share=share, fine=fine, part=part)
	def ears(self, colour, inner=None, long=.0, high=.50, size=1.0):
		"""`long`: how far they run on to a point, in heads"""
		q = size; pts = [(.300, .00, high - .06), (.335 + long * .15, .045 + long * .25, high - .005), (.350 + long * .5, .070 + long * .6, high + .07 + long * .30), (.335 + long * .95, .075 + long, high + .13 + long * .62)]
		def paint(c): skin(c, colour, '#b4523f'); c.flat(); c.lay(inner or rgb(colour) * np.array((.50, .36, .36), 'f4'), bump(c.u, c.v, .5, .45, .10, .28) * .85); c.lay(np.minimum(rgb(colour) * 1.25, 1), np.exp(-((np.abs(c.u - .5) - .17) / .05) ** 2) * .5)
		h = self.hd; self.m.surf(tube([self.H(*p) for p in pts], [(0, .045 * q * h.h, .020 * h.h), (.3, .085 * q * h.h, .022 * h.h), (.65, (.090 if not long else .070) * q * h.h, .020 * h.h), (1, .006 * h.h, .004 * h.h)], front=(1, -.55, 0)), 7, 6, paint, 'head', mirror=True, fine=1.0, share='ear')
	def beard(self, paint, long=.40, wide=.50, bones='head', out=.40, share=None, fine=1.2, tip=.35):
		y0 = .20; H = self.H; fn = plate([H(0, -out + .015, y0), H(0, -out - .03, y0 - .14), H(0, -out - .035, y0 - .14 - long * .5), H(0, -out + .03, y0 - .14 - long)], [(0, -1, .1), (0, -1, 0), (0, -1, -.1), (0, -1, -.4)], tuple(w * self.hd.h for w in (wide, wide * .98, wide * .80, wide * tip)), tuple(b * self.hd.h for b in (.26, .22, .14, .05)), high=lambda s: -.42 * np.abs(s) ** 2.2, low=lambda s: 1 - .10 * np.abs(np.cos(s * 6))); self.m.surf(fn, 8, 6, paint, bones, both=True, fine=fine, off=(0, self.hd.at.y, None), rim=.010, rims='b', share=share)
	def eyepatch(self, colour, rim, side=-1):
		"""Over one eye (the right of whoever wears it), its strap round the head"""
		hd = self.hd; ex, ey = .142 * hd.apart[2] * side, hd.mine[5] + .012; out = lambda x, y, by: (lambda p: np.array([p.x, p.y - by * hd.h, p.z]))(hd(x, y)); g = [[out(ex + side * .094 * r * math.sin(a) + side * .006, ey + .082 * r * math.cos(a) - .010 * r, .030 + .022 * (1 - r * r)) for a in np.linspace(0, math.tau, 13)] for r in (0.02, .5, .85, 1.0)] if not self.m.dry else None
		if g is None: return
		g = np.array(g); fn = lambda u, v: np.stack([(lambda i, j, s, t: (g[j, i, k] * (1 - s) + g[j, i + 1, k] * s) * (1 - t) + (g[j + 1, i, k] * (1 - s) + g[j + 1, i + 1, k] * s) * t)(*(lambda U, V: (np.minimum(U.astype(int), 11), np.minimum(V.astype(int), 2), U - np.minimum(U.astype(int), 11), V - np.minimum(V.astype(int), 2)))(np.asarray(u, 'f8') * 12, np.asarray(v, 'f8') * 3)) for k in range(3)], -1)
		self.m.surf(fn, 12, 3, lambda c: (leather(c, colour), c.flat(), border(c, 'b', .006, rim)), 'head', fine=1.6, off=(ex * hd.h, 0, hd.at.z + ey * hd.h), rim=.008, rims='b')
		def strap(u, v): a = (np.asarray(u, 'f8') * 2 - 1); x, f, _ = hd.shape(np.abs(a), .0 * a + ey + .035 + (-side * np.sign(a) * -1) * .0); s = np.sign(a); y = ey + .045 + .17 * np.where(s == side, -np.abs(a) * .2, np.minimum(np.abs(a) * 3.0, 1) * (1 - np.abs(a))) ; x, f, _ = hd.shape(np.abs(a), y); return np.stack([s * x * hd.h * 1.05, hd.at.y - f * hd.h * 1.05 + 0 * a, hd.at.z + (y + (np.asarray(v) - .5) * .034) * hd.h], -1)
		self.m.surf(strap, 26, 1, lambda c: leather(c, colour), 'head', fine=.7, off=(0, hd.at.y, None))
	def tache(self, paint, wide=.20, drop=.10, thick=.045, share='tache'): self.lock([(.004, -.385, .262), (wide * .45, -.395, .245), (wide * .85, -.345, .245 - drop * .5), (wide * 1.05, -.30, .245 - drop)], thick, paint, share=share, flat=.6)
	def solid(self):
		"""What his body keeps cloth out of, as it was really made (`Swing`): the trunk at each height, the legs along each bone"""
		if not hasattr(self, 'lo'): return
		r = self.rig; r.trunk = [(float(z), *self.round_(float(z))) for z in np.linspace(max(self.lo + .01, self.hp - .10), self.nk - .02, 14)]; r.shank = {}
		if 'leg' in self.known:
			for a, b in (('upperleg.l', 'lowerleg.l'), ('lowerleg.l', 'foot.l')): p = np.array([V(*r[a]) + (V(*r[b]) - V(*r[a])) * t for t in np.linspace(0, 1, 5)]); r.shank[a[:-2]] = [float(np.clip(-d, .07, .24)) for d in np.asarray(self.known['leg'](p)).ravel()]
	def done(self, held, way):
		import wear; wear.dressed(self); self.m.held = held; self.m.hd = getattr(self, 'hd', None); self.solid(); import idle, flinch, feats; self.m.actor, self.m.clips = way
		# (a hero has lids that blink and a jaw that talks: from his rest as it is before things happen in it)
		if 'lids' in self.rig.joints:
			from heads import alive
			speech = alive.talk(self.m.name, *way)
		idle.alive(self.m.name, *way); flinch.own(self.m.name, *way); feats.own(self.m.name, *way)
		if 'lids' in self.rig.joints:
			way[1].append(speech)
			alive.own(self.m.name, way[1])
		import nocked; nocked.fitted(self.m); return self.m

def hat(k, rows_, paint, wave=.06, both=True, fine=1.4, us=9, share=None, tip=(0, 0), hem=None):
	"""A hat with a brim: `rows_` of (along its card, how wide, how high), in heads"""
	hd = k.hd; t = np.array(rows_, 'f8')
	def fn(u, v): a, v = np.asarray(u, 'f8') * math.pi, np.asarray(v, 'f8'); R, z = np.interp(v, t[:, 0], t[:, 1]), np.interp(v, t[:, 0], t[:, 2]) + wave * np.cos(a * 2) * v ** 3; b = tip[0] * span(z, .9, 1.4); return np.stack([hd.at.x + np.sin(a) * R * hd.h * .96, hd.at.y - np.cos(a) * R * hd.h + (.02 + b) * hd.h, hd.at.z + z * hd.h], -1)
	k.m.surf(fn, us, list(t[:, 0]), paint, 'head', mirror=True, both=both, fine=fine, off=(0, hd.at.y, hd.at.z), rim=.010, rims='b', share=share); return fn
def bandolier(k, paint, wide=.075, by=.0, side=1, share='bandolier', team=False):
	"""A strap over one shoulder, before and behind"""
	y, nk, ch, hp = k.yn, k.nk, k.ch, k.hp; s = side
	for f in (-1, 1):
		q = [(-.16 * s, y + f * .015, nk - .030 + by), (-.055 * s, y + f * (.140 + by), ch + .16), (.075 * s, y + f * (.158 + by), ch + .04), (.190 * s, y + f * .070, hp + .13)]; o = [(-.4 * s, .4 * f, 1), (0, f, .5), (.2 * s, f, .1), (s, .6 * f, .1)]; k.m.surf(plate(q, o, (wide,) * 4, (.006,) * 4), 3, 9, paint, ACROSS, both=True, fine=1.3, rim=.012, off=(0, 0, ch), share=share, team=team)
