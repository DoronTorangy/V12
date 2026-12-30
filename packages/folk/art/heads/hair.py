"""
Hair in locks. Under it lies a close cap (`roots`), its edge along the hairline that is painted on the skin; over that lie locks, each a soft
flattened rope that starts at the parting or the hairline, follows the skull and falls. All of one head share one or two cards.

A path is said in places on the skull, (turn, height, how far off it): turn 0 the front, 1 the back, less than nothing its right side; or in
places about the head, `free(x, back, up)`. In heads.
"""
import math
import numpy as np
from brush import curve, mix, noise, rgb, span
from form import tube
from stuff import strands


class Along:
	"""
	Whose joints a ribbon of hair goes with, told by how far down it one is: `table`, rows of (v, {joint: how much}), what lies between them
	mixed. So the hairs side by side on it move as one, which joints told by their nearness do not give
	"""
	def __init__(self, table):
		self.at = np.array([v for v, _ in table]); self.names = sorted({n for _, w in table for n in w})
		self.much = np.array([[w.get(n, 0.0) for n in self.names] for _, w in table])

	def __iter__(self): return iter(self.names)

	def on_card(self, uv):
		return {n: np.interp(uv[:, 1], self.at, self.much[:, i]) for i, n in enumerate(self.names)}


class Chain:
	"""Joints a part of the hair hangs from: `names` through `line` (…, 3, in heads, from the top down, its end the last), and what holds the first"""
	def __init__(self, names, line, holds):
		self.names, self.line, self.holds = list(names), np.array(line, 'f8'), holds

	def turn(self): return math.atan2(self.line[-1][0], self.line[-1][1])

	def goes(self, height):
		"""Which of them go with a hair at `height`: a joint has the most say in the middle of its link"""
		up = self.line[::-1, 2]
		link = float(np.interp(height, up, np.arange(len(up))[::-1])) - .5
		low = int(math.floor(link)); much = {}
		for j, w in ((low, 1 - (link - low)), (low + 1, link - low)):
			name = self.holds if j < 0 else self.names[min(j, len(self.names) - 1)]
			much[name] = much.get(name, 0) + w
		return much


def wisps(base, light, many=13, glow=None, seed=0, full=.42, thin=.10):
	"""
	A ribbon of single hairs and nothing between them: one body at its root, parting from `full` of the way down, each ending where it likes.
	`glow(c, tip)`: what is laid over it, `tip` how near its own end each hair is there
	"""
	B, L = rgb(base), rgb(light)
	def paint(c):
		r = np.random.RandomState(seed * 31 + 7)
		u, v = np.broadcast_arrays(c.u, c.v)
		there, tone, high, tip = np.zeros(u.shape, 'f4'), np.tile(B * .45, u.shape + (1,)).astype('f4'), np.zeros(u.shape, 'f4'), np.zeros(u.shape, 'f4')
		# (those that lie on top last)
		for i in r.permutation(many):
			s = (i + .5) / many
			ends = r.uniform(.74, 1.0) - .16 * abs(s * 2 - 1) ** 2
			lean, wave, at = r.uniform(-.10, .10), r.uniform(.010, .035), r.uniform(0, 6.3)
			x = .5 + (s - .5) * (1 - .30 * v) + lean * np.clip(v - .25, 0, 1) + wave * np.sin(v * r.uniform(5, 9) + at) * span(v, .1, .5)
			left = np.clip((ends - v) / ends, 0, 1)
			# (thick enough at its root that no light comes between it and the next)
			half = mix(thin, 1.05 / many, span(v, full + .25, full - .25)) * r.uniform(.75, 1.15) * np.clip(left * 5, 0, 1) ** .6 * (.5 + .5 * left) * span(v, .0, .10) ** .5
			d = np.abs(u - x) / np.maximum(half, 1e-4)
			# (each comes out of the skin where it likes too: a ribbon has no edge at its root)
			starts = r.uniform(.0, .15) + .06 * abs(s * 2 - 1)
			on = span(d, 1.05, .80) * (v < ends) * span(v, starts, starts + .02)
			own = mix(B, L, r.uniform(.0, .85) ** 1.5) * r.uniform(.72, 1.1)
			shine = np.exp(-((v - r.uniform(.20, .30)) / .10) ** 2) * r.uniform(.15, .50) + np.exp(-((v - r.uniform(.52, .74)) / .08) ** 2) * r.uniform(.05, .30)
			lit = own * (1.08 - .72 * d[..., None] ** 2) + (L - own) * (shine * (1 - d ** 2).clip(0, 1))[..., None] * .8
			tone = mix(tone, np.clip(lit, 0, 1), on[..., None]); high = high * (1 - on) + on * .0022 * (1 - d ** 2).clip(0, 1); tip = tip * (1 - on) + on * (1 - left)
			there = np.maximum(there, on)
		tone = tone * (1 - .45 * span(v, .16, .0))[..., None]
		c.lay(tone, 1)
		c.high = c.high + high
		if glow: glow(c, tip)
		c.cut(there)
	return paint


def HEADS(k, p):
	"""Places in heads (…, 3) as places of the model"""
	o, x, y, z = (np.array(k.H(*e), 'f8') for e in ((0, 0, 0), (1, 0, 0), (0, 1, 0), (0, 0, 1)))
	return o + p[..., :1] * (x - o) + p[..., 1:2] * (y - o) + p[..., 2:3] * (z - o)


def undyed(k):
	"""The card made last keeps its colours, whatever its wearer's clothes are dyed (`wear.DYES`)"""
	if k.m.cards: k.m.cards[-1]['plain'] = True


def free(x, back, up): return np.array((x, back, up), 'f8')


def tress(base, light, many=5, glow=None):
	"""One lock, painted: dark where it turns under, a band of light on its shoulder, single hairs along it"""
	B, L = rgb(base), rgb(light)
	def paint(c):
		c.lay(B, 1)
		u = c.u + .035 * np.sin(c.v * 4 + c.seed)
		round_ = np.abs(u - .5) * 2
		fine = noise(u * many * 5, c.v * 1.4, 1.0, c.seed + 5, 3)
		broad = noise(u * many * 1.1, c.v * .9, 1.0, c.seed + 9, 2)
		c.lay(mix(B, L, .55), span(1 - round_, .15, .85) * .75)
		c.lay(L, span(broad, .40, .74) * (.30 + .65 * np.exp(-((c.v - .30) / .15) ** 2) + .40 * np.exp(-((c.v - .70) / .10) ** 2)) * span(round_, 1.0, .5))
		c.lay(B * np.array((.40, .36, .46), 'f4'), span(fine, .52, .80) * .48)
		c.lay(B * np.array((.34, .30, .40), 'f4'), span(round_, .62, 1.0) * .55)
		c.lay(B * np.array((.45, .40, .50), 'f4'), span(c.v, .10, .0) * .30)
		c.high = c.high - span(fine, .50, .72) * .0022
		if glow: glow(c)
	return paint


# where the lines of the close hair lie, by the turn: more of them about the ear, where the hairline climbs over it
ROOTS = (0, .08, .15, .21, .27, .33, .40, .50, .57, .65, .76, .88, 1)


class Hair:
	"""`look`: whose hairline and colours (`looks.Look.hair`). `bones`: what holds it where nothing else is said"""
	def __init__(self, k, look, name='hair', glow=None, bones='head', seed=1):
		self.k, self.line, self.base, self.light = k, look.hair[0], look.hair[1], look.hair[2]
		self.name, self.bones, self.r = name, bones, np.random.RandomState(seed)
		self.paint = tress(self.base, self.light, glow=glow)
		self.chains, self.wisped = [], None

	def roots(self, by=.040, line=None, top=1.0, fine=1.0, paint=None, lift=0.0):
		"""The close hair under the locks: no skull is seen between them"""
		self.k.cap(paint or (lambda c: strands(c, mix(rgb(self.base), rgb(self.light), .22) * .92, self.light, 22, wave=.02)), line or self.line, by,
			top=top, us=ROOTS, fine=fine, rim=.004, lift=lift, hug=.90)
		undyed(self.k)

	def strands(self, many=14, glow=None, base=None, light=None):
		"""From here on a lock is no rope but ribbons of single hairs, `many` to each, over each other. `glow(c, tip)`: as in `wisps`"""
		full, thin = (.50, .40, .34, .46), (.040, .036, .033, .037)
		self.wisped = [self.wisps(base or self.base, light or self.light, many + i % 3 * 3, glow, i, full[i], thin[i]) for i in range(4)]

	def hang(self, turns, long, start=.42, by=.06, links=3, stiff=.18, name='mane'):
		"""
		Chains for what falls, one at each of `turns`, from the height `start` to `long` (a number, or by the turn). The client swings them by
		itself (`HAIR` in `src/looks.ts`)
		"""
		for i, a in enumerate(turns):
			low = long(abs(a)) if callable(long) else long
			line = []
			for z in np.linspace(start, low, links + 1):
				at = self.place((a, max(z, -.30), by))
				line.append(at * (1, 1, 0) + (0, 0, z))
			self.along('%s%d' % (name, i), line, 'head', stiff)

	def along(self, name, line, holds, stiff=.18, thick=.02):
		"""One chain through `line` (in heads), which the locks near it go with"""
		names = self.k.rig.chain(name, holds, [self.k.H(*p) for p in line], stiff=stiff, thick=thick, hang=.35)
		self.chains.append(Chain(names, line, holds))
		return names

	def goes(self, q, holds):
		"""Which joints go with a lock along `q`: those of the two chains it hangs between, by how low each part of it is"""
		mine = [chain for chain in self.chains if chain.holds == holds]
		if not mine: return holds
		turn = math.atan2(q[-1][0], q[-1][1])
		off = lambda chain: abs((chain.turn() - turn + math.pi) % math.tau - math.pi)
		near = sorted(mine, key=off)[:2]
		share = [1.0] if len(near) == 1 else [off(near[1]) + 1e-6, off(near[0]) + 1e-6]
		table = []
		for i in np.linspace(0, len(q) - 1, 11).round().astype(int):
			much = {}
			for chain, w in zip(near, share):
				for name, part in chain.goes(q[i][2]).items(): much[name] = much.get(name, 0) + part * w / sum(share)
			table.append((i / (len(q) - 1), much))
		return Along(table)

	def place(self, spot):
		"""A place of a path, in heads: to its left, to its back, up"""
		if len(spot) == 3 and isinstance(spot, np.ndarray): return spot
		a, y, by = spot
		x, z, high = (float(q) for q in self.k.hd.shape(abs(a), y))
		k = 1 + by / .36
		return np.array((math.copysign(x * k, a) if a else 0.0, -z * k, high + by * max(0.0, (y - .60) / .40)))

	def lock(self, path, wide, flat=.42, tip=.12, lines=6, sides=5, bones=None, curl=0.0, twist=0.0, root=.75, share=None, fine=1.3, paint=None):
		"""One lock along `path`. `wide`: half its width at its widest, in heads; `curl`: how much it winds; `twist`: how far it turns over"""
		k, h = self.k, self.k.hd.h
		if k.m.dry: return
		# (a stub of a lock has no room to part)
		if self.wisped and not paint and np.linalg.norm(np.diff([self.place(p) for p in path], axis=0), axis=1).sum() > .46: return self.parted([self.place(p) for p in path], wide, bones, curl)
		q = curve([self.place(p) for p in path], 6)
		t = np.linspace(0, 1, len(q))
		if curl: q = q + np.stack([np.sin(t * 9 + wide * 90), np.cos(t * 9 + wide * 90) * .5, 0 * t], -1) * (curl * t)[:, None]
		# (it faces away from the middle of the head)
		away = q - np.array((0, .05, .55))
		away[:, 2] *= .55
		way = np.gradient(q, axis=0)
		away = away / np.maximum(np.linalg.norm(away, axis=1, keepdims=True), 1e-6)
		if twist:
			side = np.cross(way, away)
			side = side / np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-6)
			away = away * np.cos(twist * t)[:, None] + side * np.sin(twist * t)[:, None]
		pts = [k.H(*p) for p in q]
		w = wide * h
		table = [(0, w * root, w * flat * root), (.12, w * .96, w * flat), (.40, w, w * flat), (.72, w * .70, w * flat * .85),
			(.92, w * .32, w * flat * .5), (1, w * tip * .5, w * flat * tip)]
		k.m.surf(tube(pts, table, front=[tuple(p) for p in away], square=2.0), sides, lines, paint or self.paint, bones or self.bones,
			share=share or self.name, fine=fine, off=None)
		undyed(self.k)

	def wisps(self, *said, **more):
		"""`wisps`, as whoever paints pictures of them has it (`finery.py` takes its place)"""
		return wisps(*said, **more)

	def parted(self, path, wide, bones=None, curl=0.0, over=(1.45, 1.10, .95)):
		"""A lock as single hairs: a broad ribbon, and narrower ones over it that part from it towards their ends"""
		r, holds = self.r, bones if isinstance(bones, str) else self.bones
		for chain in self.chains:
			if bones and not isinstance(bones, str) and chain.names[0] in tuple(bones): holds = chain.holds
		path = np.array(path, 'f8')
		down = np.linspace(0, 1, len(path))[:, None]
		out = path - np.array((0, .05, .50)); out[:, 2] *= .3
		out = out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-6)
		beside = np.stack([-out[:, 1], out[:, 0], 0 * out[:, 0]], -1)
		for i, much in enumerate(over):
			own = path + out * (.012 * i) * (1 - .4 * down) + beside * (r.uniform(-1, 1) * wide * (.25 + .75 * down)) * (i > 0)
			own = own + r.uniform(-1, 1, 3) * (.020 + curl) * down ** 2
			own[-1] = own[-1] + (own[-1] - own[-2]) * r.uniform(-.22, .16)
			q = curve([p for p in own], 8)
			card = r.randint(len(self.wisped))
			self.ribbon(list(own), wide * much * r.uniform(.88, 1.12), self.goes(q, holds), self.wisped[card], '%s strands %d' % (self.name, card),
				lines=8, root=.75, tip=.50, roll=r.uniform(-.35, .35), fine=1.3)

	def ribbon(self, path, wide, bones, paint, share, lines=9, across=2, arch=.22, root=.9, tip=.55, roll=0.0, fine=1.6):
		"""
		A flat ribbon of hairs (`wisps`) along `path`, arched over what it lies on. `wide`: half its width, in heads; `roll`: how far it is turned
		about its own way, so that a head of them is not a wall of shingles
		"""
		k = self.k
		if k.m.dry: return
		q = curve([self.place(p) for p in path], 8)
		t = np.linspace(0, 1, len(q))
		way = np.gradient(q, axis=0); way = way / np.maximum(np.linalg.norm(way, axis=1, keepdims=True), 1e-6)
		away = q - np.array((0, .05, .50)); away[:, 2] *= .45
		away = away - way * (away * way).sum(1, keepdims=True); away = away / np.maximum(np.linalg.norm(away, axis=1, keepdims=True), 1e-6)
		side = np.cross(way, away)
		a = (roll * span(t, .15, .8))[:, None]
		away, side = away * np.cos(a) + side * np.sin(a), side * np.cos(a) - away * np.sin(a)
		half = wide * np.interp(t, (0, .18, .60, 1), (root, 1.0, .92, tip))
		def fn(u, v):
			u, v = np.broadcast_arrays(np.asarray(u, 'f8'), np.asarray(v, 'f8'))
			at = lambda table: np.stack([np.interp(v, t, table[:, i]) for i in range(3)], -1)
			x, w = u * 2 - 1, np.interp(v, t, half)
			p = at(q) + at(side) * (x * w)[..., None] + at(away) * ((1 - x * x) * w * arch)[..., None]
			return np.stack([np.asarray(each, 'f8') for each in np.moveaxis(HEADS(k, p), -1, 0)], -1)
		middle = tuple(float(e) for e in k.H(0, .05, .35))
		k.m.surf(fn, across, lines, paint, bones, share=share, fine=fine, off=middle)
		undyed(k)

	def fall(self, turns, start, ends, wide=.075, by=.055, jitter=1.0, out=.03, bones=None, **more):
		"""A row of locks that start at height `start` and fall to `ends` (numbers, or by the turn), side by side"""
		r = self.r
		for i, a in enumerate(turns):
			end = ends(abs(a)) if callable(ends) else ends
			s = start(abs(a)) if callable(start) else start
			sway = r.uniform(-1, 1) * .025 * jitter
			end = end + r.uniform(-1, 1) * .05 * jitter
			mid = (s + end) / 2
			lift = by + (i % 2) * .018
			path = [(a, s, .004), (a + sway * .5, s * .72 + end * .28, lift), (a + sway, mid * .9 + end * .1, lift)]
			path += [(a + sway * 1.4, max(end, -.35), lift + out)]
			if end < -.35: path[-1:] = [(a + sway, -.10, lift + out * .5), self.place((a + sway * 1.4, -.35, lift + out)) * (1, 1, 0) + (0, .02, end)]
			self.lock(path, wide * r.uniform(.85, 1.15), bones=bones, **{'root': .30, **more})

	def back(self, turns, wide=.080, by=.05, to=(.80, .45), high=1.0, long=None, bones=None, **more):
		"""Combed back from the hairline: up over the brow, along the crown, down behind. `long`: how low it hangs from there"""
		r = self.r
		line = np.array(self.line, 'f8')
		for i, a in enumerate(turns):
			edge = float(np.interp(abs(a), line[:, 0], line[:, 1]))
			q = 1 - min(abs(a) / .45, 1)
			lift = by + (i % 2) * .016 + r.uniform(0, .010)
			start = self.place((a, edge - .006, .0))
			end = self.place((math.copysign(to[0] - .14 * q * (1 - abs(a)), a or r.uniform(-1, 1)) * (1 if abs(a) > .02 else 1), to[1] + .12 * q, lift))
			first = self.place((a, min(edge + .10, .97), lift))
			top = (first + end) / 2
			# (the middle of the way: out on the skull, not through it)
			middle = np.array((0, .06, .66))
			d = top - middle
			far = max(np.linalg.norm(d / np.array((.315, .40, .36)) / high), .05)
			top = middle + d / far * (1 + lift / .36)
			path = [start, first, top, end]
			if long is not None:
				low = long + r.uniform(-1, 1) * .07
				path += [end * (1, 1, 0) + (0, .04, (end[2] + low) / 2), end * (1, 1, 0) + (r.uniform(-.03, .03), .07, low)]
			self.lock(path, wide * r.uniform(.85, 1.12), bones=bones, **{'root': .30, **more})

	# ------------------------------------------------------------ on the face
	def beard(self, long, bones, wide=.30, rows=3, thick=.070, point=.30, jaw=.44, start=.235, low=0.0, fine=1.3, seed=3, curl=.012, split=0.0, lip=True,
		out=0.0):
		"""
		Locks from the jaw and the chin, those under it the longest. `wide`: how far round it hangs, `point`: how narrow it ends, `split`: into two,
		that far apart. `out`: how far before the chin it lies, over a collar
		"""
		r = np.random.RandomState(seed)
		hd = self.k.hd
		chin = np.array((0, -(.268 + hd.m['chin_out'] + .075), .03 - hd.m['chin_long']))
		for row in range(rows):
			back = 1 - row / max(rows - 1, 1)
			n = 9 - row * 2
			for i in range(n):
				s = (i / (n - 1) * 2 - 1) * (.72 + .28 * back) + r.uniform(-.03, .03)
				a = s * jaw * (.62 + .38 * back)
				high = mix(low + .045 + .03 * (rows - 1 - row), start, abs(s) ** 1.5) - .02 * row
				high = high if row < rows - 1 or not lip else min(high, .115)
				root = self.place((a, high, .010))
				reach = long * (1 - .62 * abs(s) ** 1.6) * (1 - .24 * (row == rows - 1)) * r.uniform(.90, 1.06)
				x = s * wide * point + math.copysign(split, s) * (1 - abs(s) * .3)
				end = np.array((x, chin[1] - out - .02 - .03 * row + .14 * abs(s) ** 2, chin[2] - reach))
				mid = root * .35 + end * .65
				mid[0] = root[0] * .70 + end[0] * .30
				mid[1] = min(root[1], end[1]) - .035 - .012 * row
				first = root * .8 + mid * .2 + np.array((root[0] * .10, -.035, -.01))
				path = [root, first, mid, end]
				if out: path[2:3] = [np.array((mid[0], chin[1] - out * .72, min(root[2] - .06, .02))),
					np.array((mid[0], min(chin[1] - out, mid[1]) - .02, chin[2] - reach * .45))]
				own = thick * r.uniform(.85, 1.15) * (1 - .20 * abs(s))
				if self.wisped and row < rows - 1:
					# (what the hairs lie on, so that no chin is seen between them: shorter than they are)
					under = [self.place(p) for p in path]; under[-1] = under[-1] * .5 + under[-2] * .5
					self.lock(under, own * .85, flat=.60, bones=bones, share=self.name + ' beard', lines=4, root=.45, fine=1, paint=self.paint)
				self.lock(path, own, flat=.60, bones=bones, curl=curl, share=self.name + ' beard', fine=fine, lines=5, root=.45)

	def tache(self, wide=.21, drop=.12, thick=.034, bones='head', curl=0.0, many=3, out=.0):
		"""Over the lip, from under the nose out and down, `many` locks a side"""
		hd, r = self.k.hd, self.r
		foot = hd.nose_foot
		z = .345 + hd.m['mouth_out'] + .030 + out
		for side in (1, -1):
			for i in range(many):
				t = i / max(many - 1, 1)
				y = foot - .012 - .012 * t
				path = [free(side * (.004 + .022 * t), -z - .004, y), free(side * wide * (.36 + .05 * t), -z - .010, y - .004 - .010 * t),
					free(side * wide * (.74 + .06 * t), -z + .040, y - drop * .42 - .012 * t),
					free(side * wide * (1.0 - .10 * t), -z + .085 + curl * .1, y - drop * (1 - .15 * t) + curl)]
				self.lock(path, thick * (1 - .12 * i) * r.uniform(.92, 1.08), flat=.62, bones=bones, share=self.name + ' beard', root=.5, lines=5, tip=.10)
